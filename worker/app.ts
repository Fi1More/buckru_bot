import type { Env, Ctx, Snap, SqlStmt, TgUpdate } from './types';
import { todayMinsk } from './types';
import { handleUpdate } from './telegram';
import { validateSnapshot, SNAPSHOT_MAX_BYTES } from './validate';

export { validateSnapshot, SNAPSHOT_MAX_BYTES };

/* ---------- CORS: только разрешённые origin, без wildcard ---------- */

const PROD_ORIGIN = 'https://fi1more.github.io';
const DEV_ORIGIN = 'http://localhost:5173';
const PAGES_ORIGIN = 'https://buckru.pages.dev';
// Preview-деплои Pages: https://<hash>.buckru.pages.dev
const PAGES_PREVIEW = /^https:\/\/[a-z0-9-]+\.buckru\.pages\.dev$/;

type CorsHeaders = Record<string, string>;

function isDevMode(env: Env, url: URL): boolean {
  if (env.ENVIRONMENT === 'development') return true;
  if (env.ENVIRONMENT === 'production') return false;
  // wrangler dev поднимается на localhost; production-worker так не отвечает.
  return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
}

function allowedOrigin(req: Request, env: Env, url: URL): string | null {
  const origin = req.headers.get('Origin');
  if (!origin) return null;
  if (origin === PROD_ORIGIN) return origin;
  if (origin === PAGES_ORIGIN) return origin;
  if (PAGES_PREVIEW.test(origin)) return origin;
  if (origin === DEV_ORIGIN && isDevMode(env, url)) return origin;
  return null;
}

function corsHeaders(req: Request, env: Env, url: URL): CorsHeaders {
  const h: CorsHeaders = { Vary: 'Origin' };
  const origin = allowedOrigin(req, env, url);
  if (origin) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Methods'] = 'GET, PUT, POST';
    h['Access-Control-Allow-Headers'] = 'Content-Type, Authorization';
  }
  return h;
}

const json = (
  data: unknown,
  status = 200,
  cors: CorsHeaders = {},
  extra: Record<string, string> = {}
) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'X-Content-Type-Options': 'nosniff',
      ...cors,
      ...extra,
    },
  });

/* ---------- initData HMAC (Web Crypto, официальный алгоритм Telegram) ---------- */

const enc = new TextEncoder();
const MAX_INIT_DATA_LEN = 16 * 1024;
const MAX_AUTH_AGE_SEC = 24 * 60 * 60;
const MAX_FUTURE_SKEW_SEC = 60;

async function webAppSecret(botToken: string): Promise<ArrayBuffer> {
  const mk = await crypto.subtle.importKey(
    'raw',
    enc.encode('WebAppData'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return crypto.subtle.sign('HMAC', mk, enc.encode(botToken));
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) return null;
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

// Возвращает Telegram user.id или null. Только официальный data-check-string
// (все поля кроме hash, включая signature), сортировка по ключу,
// проверка через crypto.subtle.verify (constant-time).
export async function validateInitData(
  initData: string,
  botToken: string
): Promise<number | null> {
  try {
    if (
      typeof initData !== 'string' ||
      !initData ||
      initData.length > MAX_INIT_DATA_LEN ||
      typeof botToken !== 'string' ||
      !botToken
    ) {
      return null;
    }

    const params = new URLSearchParams(initData);
    const seen = new Set<string>();
    const entries: [string, string][] = [];
    for (const [k, v] of params.entries()) {
      if (seen.has(k)) return null; // дубли параметров (включая hash) запрещены
      seen.add(k);
      entries.push([k, v]);
    }
    if (!seen.has('hash') || !seen.has('auth_date') || !seen.has('user')) return null;

    const hash = params.get('hash') || '';
    const sig = hexToBytes(hash);
    if (!sig) return null;

    const dataCheck = entries
      .filter(([k]) => k !== 'hash')
      .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
      .map(([k, v]) => `${k}=${v}`)
      .join('\n');

    const secret = await webAppSecret(botToken);
    const verifyKey = await crypto.subtle.importKey(
      'raw',
      secret,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const valid = await crypto.subtle.verify('HMAC', verifyKey, sig, enc.encode(dataCheck));
    if (!valid) return null;

    const authRaw = params.get('auth_date') || '';
    if (!/^\d{1,12}$/.test(authRaw)) return null;
    const authDate = Number(authRaw);
    if (!Number.isSafeInteger(authDate) || authDate <= 0) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (nowSec - authDate > MAX_AUTH_AGE_SEC) return null;
    if (authDate - nowSec > MAX_FUTURE_SKEW_SEC) return null;

    const userRaw = params.get('user');
    if (!userRaw) return null;
    let user: unknown;
    try {
      user = JSON.parse(userRaw);
    } catch {
      return null;
    }
    if (!user || typeof user !== 'object' || Array.isArray(user)) return null;
    const userId = (user as Record<string, unknown>).id;
    if (typeof userId !== 'number' || !Number.isSafeInteger(userId) || userId <= 0) {
      return null;
    }
    return userId;
  } catch {
    return null;
  }
}

// Профиль из уже проверенного initData (для users.first_name/username).
export function initDataProfile(raw: string): {
  first_name: string;
  last_name: string;
  username: string | null;
} {
  try {
    const u = JSON.parse(new URLSearchParams(raw).get('user') || '{}');
    return {
      first_name: String(u.first_name || ''),
      last_name: String(u.last_name || ''),
      username: u.username ? String(u.username) : null,
    };
  } catch {
    return { first_name: '', last_name: '', username: null };
  }
}

function rawInitData(req: Request): string {
  const h = req.headers.get('Authorization') || '';
  if (!h.startsWith('tma ')) return '';
  return h.slice(4).trim();
}

async function auth(req: Request, env: Env): Promise<number | null> {
  const raw = rawInitData(req);
  if (!raw) return null;
  return validateInitData(raw, env.BOT_TOKEN);
}

function safeEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
}

/* ---------- ограничение размера тела и rate limiting ---------- */

class BodyTooLargeError extends Error {}

async function readBodyText(req: Request, maxBytes: number): Promise<string> {
  // Content-Length — лишь быстрый предварительный фильтр (заголовок не доверенный).
  const cl = req.headers.get('Content-Length');
  if (cl) {
    const n = Number(cl);
    if (Number.isFinite(n) && n > maxBytes) throw new BodyTooLargeError();
  }
  if (!req.body) return '';

  const reader = req.body.getReader();
  let total = 0;
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          /* ignore */
        }
        throw new BodyTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      /* ignore */
    }
  }

  const buf = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    buf.set(c, off);
    off += c.byteLength;
  }
  return new TextDecoder().decode(buf);
}

type ParsedBody = { ok: true; value: unknown } | { ok: false; tooLarge: boolean };

async function readJsonLimited(req: Request, maxBytes: number): Promise<ParsedBody> {
  try {
    const text = await readBodyText(req, maxBytes);
    if (!text) return { ok: false, tooLarge: false };
    try {
      return { ok: true, value: JSON.parse(text) };
    } catch {
      return { ok: false, tooLarge: false };
    }
  } catch (e) {
    return { ok: false, tooLarge: e instanceof BodyTooLargeError };
  }
}

interface RateRule {
  name: string;
  limit: number;
  periodMs: number;
}

const RATE: Record<string, RateRule> = {
  health: { name: 'health', limit: 120, periodMs: 60_000 },
  apiIp: { name: 'api-ip', limit: 600, periodMs: 60_000 },
  authFail: { name: 'auth-fail', limit: 25, periodMs: 60_000 },
  snapshotPut: { name: 'snap-put', limit: 60, periodMs: 60_000 },
  snapshotGet: { name: 'snap-get', limit: 120, periodMs: 60_000 },
  events: { name: 'events', limit: 120, periodMs: 60_000 },
  rates: { name: 'rates', limit: 60, periodMs: 60_000 },
  // Telegram шлёт вебхуки с общего пула IP; лимит на IP должен быть выше
  // ожидаемого потока апдейтов, иначе Telegram начнёт ретраить 429.
  webhook: { name: 'webhook', limit: 600, periodMs: 60_000 },
};

interface MemBucket {
  count: number;
  resetAt: number;
}

const memBuckets = new Map<string, MemBucket>();

function memoryAllow(fullKey: string, limit: number, periodMs: number): boolean {
  const now = Date.now();
  if (memBuckets.size > 5000) {
    for (const [k, b] of memBuckets) if (now >= b.resetAt) memBuckets.delete(k);
    if (memBuckets.size > 5000) memBuckets.clear();
  }
  let b = memBuckets.get(fullKey);
  if (!b || now >= b.resetAt) {
    b = { count: 0, resetAt: now + periodMs };
    memBuckets.set(fullKey, b);
  }
  b.count++;
  return b.count <= limit;
}

// Штатный Cloudflare Rate Limiting binding, если он настроен на аккаунте.
// Без binding используется изолированный in-memory fallback.
async function allowRequest(env: Env, rule: RateRule, subject: string): Promise<boolean> {
  const key = `${rule.name}:${subject}`;
  if (env.RATE_LIMITER) {
    try {
      const res = await env.RATE_LIMITER.limit({ key });
      if (res && typeof res.success === 'boolean') return res.success;
    } catch {
      /* fallback ниже */
    }
  }
  return memoryAllow(key, rule.limit, rule.periodMs);
}

function clientIp(req: Request): string {
  return req.headers.get('CF-Connecting-IP') || 'unknown';
}

const TG_OTHER_UPDATE_KEYS = [
  'edited_message',
  'channel_post',
  'edited_channel_post',
  'business_connection',
  'business_message',
  'edited_business_message',
  'deleted_business_messages',
  'message_reaction',
  'message_reaction_count',
  'inline_query',
  'chosen_inline_result',
  'shipping_query',
  'pre_checkout_query',
  'purchased_paid_media',
  'poll',
  'poll_answer',
  'my_chat_member',
  'chat_member',
  'chat_join_request',
  'chat_boost',
  'removed_chat_boost',
] as const;

export function validateTgUpdate(update: unknown): update is TgUpdate {
  if (!update || typeof update !== 'object' || Array.isArray(update)) return false;
  const u = update as Record<string, unknown>;
  if (
    typeof u.update_id !== 'number' ||
    !Number.isSafeInteger(u.update_id) ||
    u.update_id < 0
  ) {
    return false;
  }

  let hasPayload = false;

  if (u.message !== undefined) {
    hasPayload = true;
    const m = u.message;
    if (!m || typeof m !== 'object' || Array.isArray(m)) return false;
    const mo = m as Record<string, unknown>;
    if (typeof mo.message_id !== 'number' || !Number.isSafeInteger(mo.message_id)) return false;
    if (!mo.from || typeof mo.from !== 'object' || Array.isArray(mo.from)) return false;
    const fid = (mo.from as Record<string, unknown>).id;
    if (typeof fid !== 'number' || !Number.isSafeInteger(fid) || fid <= 0) return false;
    if (mo.text !== undefined && (typeof mo.text !== 'string' || mo.text.length > 4096)) return false;
    if (!mo.chat || typeof mo.chat !== 'object' || Array.isArray(mo.chat)) return false;
    const cid = (mo.chat as Record<string, unknown>).id;
    if (typeof cid !== 'number' || !Number.isSafeInteger(cid)) return false;
  }

  if (u.callback_query !== undefined) {
    hasPayload = true;
    const cq = u.callback_query;
    if (!cq || typeof cq !== 'object' || Array.isArray(cq)) return false;
    const c = cq as Record<string, unknown>;
    if (typeof c.id !== 'string' || !c.id || c.id.length > 256) return false;
    if (!c.from || typeof c.from !== 'object' || Array.isArray(c.from)) return false;
    const fid = (c.from as Record<string, unknown>).id;
    if (typeof fid !== 'number' || !Number.isSafeInteger(fid) || fid <= 0) return false;
    if (c.data !== undefined && (typeof c.data !== 'string' || c.data.length > 256)) return false;
    if (!c.message || typeof c.message !== 'object' || Array.isArray(c.message)) return false;
    const msg = c.message as Record<string, unknown>;
    if (typeof msg.message_id !== 'number' || !Number.isSafeInteger(msg.message_id)) return false;
    if (!msg.chat || typeof msg.chat !== 'object' || Array.isArray(msg.chat)) return false;
    const cid = (msg.chat as Record<string, unknown>).id;
    if (typeof cid !== 'number' || !Number.isSafeInteger(cid)) return false;
  }

  // Валидные, но не обрабатываемые ботом типы апдейтов подтверждаем 200,
  // чтобы Telegram не ретраил их бесконечно.
  for (const k of TG_OTHER_UPDATE_KEYS) {
    if (u[k] !== undefined) {
      hasPayload = true;
      break;
    }
  }

  return hasPayload;
}

/* ---------- D1 helpers ---------- */

// Неразрушающий upsert: пустыми значениями не затираем уже заполненные имена.
export async function ensureUser(
  env: Env,
  uid: number,
  first = '',
  last = '',
  username: string | null = null
) {
  await env.DB.prepare(
    `INSERT INTO users (id, first_name, last_name, username) VALUES (?1,?2,?3,?4)
     ON CONFLICT(id) DO UPDATE SET
       first_name = CASE WHEN ?2 <> '' THEN ?2 ELSE first_name END,
       last_name  = CASE WHEN ?3 <> '' THEN ?3 ELSE last_name END,
       username   = COALESCE(?4, username)`
  )
    .bind(uid, first, last, username)
    .run();
}

export async function readSnap(
  env: Env,
  uid: number
): Promise<{ snap: Snap; updated_at: string } | null> {
  const row = await env.DB.prepare(
    'SELECT json, updated_at FROM snapshots WHERE user_id=?1'
  )
    .bind(uid)
    .first<{ json: string; updated_at: string }>();
  if (!row) return null;
  try {
    return { snap: JSON.parse(row.json), updated_at: row.updated_at };
  } catch {
    return null;
  }
}

const KIND_TO_DB: Record<string, string> = {
  pay: 'payment',
  inc: 'income',
  exp: 'oneoff_exp',
  income: 'oneoff_inc',
  trf: 'transfer',
  debt: 'debt_repay',
  debtin: 'debt_repay',
  repay: 'debt_repay',
};

const CUR_OK = (c: string) => (c === 'USD' || c === 'RUB' ? c : 'BYN');

// Реляционная проекция хранит id с префиксом пользователя: PK в 0001 общие
// на всю таблицу, а id категорий (c0..c27) и короткие id событий могут
// совпадать у разных пользователей. JSON-снимок и callback_data остаются
// с исходными id.
const dbId = (uid: number, id: string) => `${uid}:${id}`;

export async function writeSnap(env: Env, uid: number, snap: Snap): Promise<string> {
  const now = new Date().toISOString();
  const st: SqlStmt[] = [];

  // 1. JSON-снимок (истина для UI).
  st.push(
    env.DB.prepare(
      `INSERT INTO snapshots (user_id, json, updated_at) VALUES (?1,?2,?3)
       ON CONFLICT(user_id) DO UPDATE SET json=?2, updated_at=?3`
    ).bind(uid, JSON.stringify(snap), now)
  );

  // 2. Удаляем ДОЧЕРНИЕ записи перед родительскими, иначе FOREIGN KEY constraint.
  //    events → schedules → debts → accounts → categories.
  //    Таблицу debts не чистим, если новый snapshot её не содержит (легаси-клиент шлёт debts сам).
  st.push(env.DB.prepare('DELETE FROM events WHERE user_id = ?1').bind(uid));
  st.push(env.DB.prepare('DELETE FROM schedules WHERE user_id = ?1').bind(uid));
  if (Array.isArray(snap.debts)) {
    st.push(env.DB.prepare('DELETE FROM debts WHERE user_id = ?1').bind(uid));
  }
  st.push(env.DB.prepare('DELETE FROM accounts WHERE user_id = ?1').bind(uid));
  st.push(env.DB.prepare('DELETE FROM categories WHERE user_id = ?1').bind(uid));

  // 3. Родительские таблицы: счета.
  for (const a of snap.accounts || []) {
    st.push(
      env.DB.prepare(
        `INSERT INTO accounts (id, user_id, name, icon, currency, type, balance, target, archived)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)`
      ).bind(
        dbId(uid, a.id),
        uid,
        a.name || 'Счёт',
        a.icon || '💳',
        CUR_OK(a.cur),
        a.type || 'card',
        Math.round(a.bal || 0),
        a.target ?? null,
        a.arch ? 1 : 0
      )
    );
  }

  // Категории.
  for (const c of snap.cats || []) {
    st.push(
      env.DB.prepare(
        `INSERT INTO categories (id, user_id, name, icon, kind, color, envelope_monthly, archived)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8)`
      ).bind(
        dbId(uid, c.id),
        uid,
        c.name || 'Категория',
        c.icon || '🗂️',
        c.kind === 'inc' ? 'income' : 'expense',
        c.color || '#7C3AED',
        Math.round(c.env || 0),
        c.arch ? 1 : 0
      )
    );
  }

  // Долги (легаси): пишем только если старый клиент прислал массив debts.
  if (Array.isArray(snap.debts)) for (const d of snap.debts) {
    st.push(
      env.DB.prepare(
        `INSERT INTO debts (id, user_id, direction, person, amount, remaining, currency, due_date, note)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)`
      ).bind(
        dbId(uid, d.id),
        uid,
        d.dir === 'owed' ? 'owed' : 'owe',
        d.person || '',
        Math.round(d.amt || 0),
        Math.round(d.rem || 0),
        CUR_OK(d.cur),
        d.due || null,
        d.note || ''
      )
    );
  }

  // 4. Расписания: счета и категории уже существуют.
  for (const s of snap.sch || []) {
    const rr = s.rr || {};
    const rrule =
      rr.t === 'o'
        ? { t: 'once', date: rr.d }
        : rr.t === 'y'
          ? { t: 'yearly', month: (rr.m || 0) + 1, day: rr.d }
          : rr.t === 'n'
            ? { t: 'everyN', n: rr.n, anchor: rr.a }
            : { t: 'monthly', day: rr.d };

    st.push(
      env.DB.prepare(
        `INSERT INTO schedules
         (id, user_id, kind, name, category_id, account_id, amount, currency, rrule, paused)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)`
      ).bind(
        dbId(uid, s.id),
        uid,
        s.kind === 'inc' ? 'income' : 'payment',
        s.name || '',
        s.cat ? dbId(uid, s.cat) : null,
        s.acc ? dbId(uid, s.acc) : null,
        Math.round(s.amt || 0),
        CUR_OK(s.cur),
        JSON.stringify(rrule),
        s.paused ? 1 : 0
      )
    );
  }

  // 5. События: все связанные записи уже существуют.
  for (const e of snap.events || []) {
    st.push(
      env.DB.prepare(
        `INSERT INTO events
         (id, user_id, schedule_id, kind, name, category_id, account_id, to_account_id,
          amount, currency, date, status, paid_at, debt_id, note, updated_at)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16)`
      ).bind(
        dbId(uid, e.id),
        uid,
        e.sch ? dbId(uid, e.sch) : null,
        KIND_TO_DB[e.kind] || 'oneoff_exp',
        e.name || '',
        e.cat ? dbId(uid, e.cat) : null,
        e.acc ? dbId(uid, e.acc) : null,
        e.to ? dbId(uid, e.to) : null,
        Math.round(e.amt || 0),
        CUR_OK(e.cur),
        e.date,
        e.status || 'pending',
        e.paidAt || null,
        e.debt ? dbId(uid, e.debt) : null,
        e.note || '',
        now
      )
    );
  }

  // 6. Настройки пользователя.
  const s = snap.settings || {};
  st.push(
    env.DB.prepare(
      `INSERT INTO settings
       (user_id, base_currency, push_time, early_reminder, payments_view, safety_buffer, privacy, sound, mc_spread)
       VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)
       ON CONFLICT(user_id) DO UPDATE SET
         base_currency=?2, push_time=?3, early_reminder=?4, payments_view=?5,
         safety_buffer=?6, privacy=?7, sound=?8, mc_spread=?9`
    ).bind(
      uid,
      CUR_OK(s.base || 'BYN'),
      s.push || '09:00',
      s.early ? 1 : 0,
      s.view === 'list' ? 'list' : 'calendar',
      Math.round(s.buffer || 0),
      s.privacy ? 1 : 0,
      s.sound === false ? 0 : 1,
      Math.round(s.spread ?? 20)
    )
  );

  // 7. Курсы валют в snapshot — персональные (хранятся в JSON). Глобальную
  // таблицу rates обновляет только cron по данным НБ РБ, чтобы снапшот одного
  // пользователя не мог перезаписать курсы для всех.

  // D1 batch выполняет пакет атомарно.
  await env.DB.batch(st);
  return now;
}

/* ---------- баланс в снапшоте (зеркало finance.effect) ---------- */

// Должно совпадать с creditEventName в src/lib/credit.ts (имя события ≤ 200).
function creditEventName(c: Snap): string {
  const extra = c.name ? ` «${c.name}»` : '';
  const full = `Кредит · ${c.bank}${extra}`;
  return full.length > 200 ? full.slice(0, 200) : full;
}

export function applyEvent(snap: Snap, e: Snap, dir: number) {
  const rates: Record<string, number> = { BYN: 1, ...(snap.rates || {}) };
  const conv = (amt: number, f: string, t: string) =>
    f === t ? amt : Math.round((amt * (rates[f] || 1)) / (rates[t] || 1));

  const accs: Snap[] = snap.accounts || [];
  const a = accs.find((x: Snap) => x.id === e.acc);
  if (!a) return;

  if (e.kind === 'trf') {
    const t = accs.find((x: Snap) => x.id === e.to);
    a.bal -= dir * conv(e.amt, e.cur, a.cur);
    if (t) t.bal += dir * conv(e.amt, e.cur, t.cur);
    return;
  }

  let s = 0;
  if (e.kind === 'pay' || e.kind === 'exp' || e.kind === 'debt') s = -1;
  else if (e.kind === 'inc' || e.kind === 'income' || e.kind === 'debtin') s = 1;
  else if (e.kind === 'repay') s = e.dir === 'owe' ? -1 : 1;

  if (s) a.bal += dir * s * conv(e.amt, e.cur, a.cur);
}

export async function markEvent(
  env: Env,
  uid: number,
  eid: string,
  status: 'paid' | 'skipped'
): Promise<Snap | null> {
  const cur = await readSnap(env, uid);
  if (!cur) return null;

  const snap = cur.snap;
  const e = (snap.events || []).find((x: Snap) => x.id === eid);
  if (!e) return snap;

  if (status === 'paid' && e.status !== 'paid') {
    applyEvent(snap, e, 1);
    e.status = 'paid';
    e.paidAt = todayMinsk();

    // Платёж по кредиту уменьшает остаток тела только на долю тела в платеже.
    if (e.credit && Number.isInteger(e.ci)) {
      const c = (snap.credits || []).find((x: Snap) => x.id === e.credit);
      const p = c && Array.isArray(c.payments) ? c.payments[e.ci] : null;
      if (c && p && !p.paid) {
        p.paid = true;
        const bodyPart = Math.max(0, Number(p.body) || 0);
        c.body = Math.max(0, (Number(c.body) || 0) - Math.min(bodyPart, Number(c.body) || 0));
      }
    }

    if (e.debt) {
      const d = (snap.debts || []).find((x: Snap) => x.id === e.debt);
      if (d) {
        // Сумма события — в валюте счёта (e.cur), остаток долга — в валюте долга (d.cur).
        const rates: Record<string, number> = { BYN: 1, ...(snap.rates || {}) };
        const amt =
          e.cur === d.cur
            ? e.amt
            : Math.round((e.amt * (rates[e.cur] || 1)) / (rates[d.cur] || 1));
        d.rem = Math.max(0, d.rem - amt);
        if (amt > 0) (d.hist = d.hist || []).push({ date: todayMinsk(), amt });
      }
    }
  } else if (status === 'skipped') {
    // Платежи по кредиту не пропускаем: они меняются только оплатой или правкой графика.
    if (!e.credit) e.status = 'skipped';
  }

  await writeSnap(env, uid, snap);
  return snap;
}

/* ---------- router ---------- */

export async function handleFetch(req: Request, env: Env, ctx: Ctx): Promise<Response> {
  const url = new URL(req.url);
  const p = url.pathname;
  const cors = corsHeaders(req, env, url);
  const reply = (data: unknown, status = 200, extra: Record<string, string> = {}) =>
    json(data, status, cors, extra);
  const tooMany = () => reply({ error: 'too many requests' }, 429, { 'Retry-After': '60' });

  try {
    if (req.method === 'OPTIONS') {
      const origin = req.headers.get('Origin');
      if (origin && !allowedOrigin(req, env, url)) {
        return new Response(null, { status: 403, headers: { Vary: 'Origin' } });
      }
      const h = { ...cors };
      if (origin) h['Access-Control-Max-Age'] = '600';
      return new Response(null, { status: 204, headers: h });
    }

    if (p === '/api/health') {
      if (!(await allowRequest(env, RATE.health, clientIp(req)))) return tooMany();
      return reply({ ok: true, service: 'buckru-worker', today: todayMinsk() });
    }

    if (p === '/api/telegram/webhook' && req.method === 'POST') {
      if (!(await allowRequest(env, RATE.webhook, clientIp(req)))) return tooMany();
      const secret = req.headers.get('X-Telegram-Bot-Api-Secret-Token') || '';
      if (!env.WEBHOOK_SECRET || !safeEqual(secret, env.WEBHOOK_SECRET)) {
        console.warn('[buckru telegram]', JSON.stringify({
          where: 'webhook', reason: 'bad_secret',
          has_header: !!secret, has_env: !!env.WEBHOOK_SECRET,
        }));
        return reply({ ok: false }, 403);
      }
      const parsed = await readJsonLimited(req, 64 * 1024);
      if (!parsed.ok && parsed.tooLarge) return reply({ ok: false, error: 'payload too large' }, 413);
      if (!parsed.ok || !validateTgUpdate(parsed.value)) {
        return reply({ ok: false, error: 'invalid update' }, 400);
      }
      ctx.waitUntil(handleUpdate(env, parsed.value).catch((e: any) => {
        console.error('[buckru telegram]', JSON.stringify({
          where: 'handleUpdate',
          name: e?.name || null,
          error: String(e?.message || e).slice(0, 300),
        }));
      }));
      return reply({ ok: true });
    }

    if (p.startsWith('/api/')) {
      const ip = clientIp(req);
      if (!(await allowRequest(env, RATE.apiIp, ip))) return tooMany();

      const uid = await auth(req, env);
      if (!uid) {
        if (!(await allowRequest(env, RATE.authFail, ip))) return tooMany();
        return reply({ error: 'unauthorized' }, 401);
      }

      const prof = initDataProfile(rawInitData(req));
      await ensureUser(env, uid, prof.first_name, prof.last_name, prof.username);

      if (p === '/api/snapshot' && req.method === 'GET') {
        if (!(await allowRequest(env, RATE.snapshotGet, String(uid)))) return tooMany();
        const cur = await readSnap(env, uid);
        return cur
          ? reply({ snapshot: cur.snap, updated_at: cur.updated_at })
          : reply({ empty: true }, 404);
      }

      if (p === '/api/snapshot' && req.method === 'PUT') {
        if (!(await allowRequest(env, RATE.snapshotPut, String(uid)))) return tooMany();
        const parsed = await readJsonLimited(req, SNAPSHOT_MAX_BYTES);
        if (!parsed.ok && parsed.tooLarge) return reply({ error: 'payload too large' }, 413);
        if (!parsed.ok) return reply({ error: 'invalid json' }, 400);
        const body = parsed.value;
        if (!body || typeof body !== 'object' || Array.isArray(body) || !('snapshot' in body)) {
          return reply({ error: 'bad body' }, 400);
        }
        let snapshotInput = (body as Record<string, unknown>).snapshot;
        // Старый закэшированный клиент не знает поле credits и шлёт PUT без него.
        // Переносим кредиты из последнего снапшота, только если их счёт/категория
        // ещё есть во входящем снапшоте (иначе «Сброс» старого клиента не сохранится).
        // Заодно сверяем статусы связанных событий: старый клиент мог оплатить или
        // пропустить кредитный платёж, не обновив credit.body/payments[ci].
        if (
          snapshotInput && typeof snapshotInput === 'object' && !Array.isArray(snapshotInput)
          && !('credits' in (snapshotInput as Record<string, unknown>))
        ) {
          const snapObj = snapshotInput as Record<string, unknown>;
          const cur = await readSnap(env, uid);
          const oldCredits = cur && (cur.snap as Record<string, unknown>).credits;
          if (Array.isArray(oldCredits)) {
            const accountIds = new Set<string>();
            if (Array.isArray(snapObj.accounts)) {
              for (const a of snapObj.accounts) {
                if (a && typeof a === 'object' && typeof (a as Record<string, unknown>).id === 'string') {
                  accountIds.add((a as Record<string, unknown>).id as string);
                }
              }
            }
            const categoryIds = new Set<string>();
            if (Array.isArray(snapObj.cats)) {
              for (const c of snapObj.cats) {
                if (c && typeof c === 'object' && typeof (c as Record<string, unknown>).id === 'string') {
                  categoryIds.add((c as Record<string, unknown>).id as string);
                }
              }
            }
            const injected: Record<string, unknown>[] = [];
            for (const raw of oldCredits) {
              if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
              const c = raw as Record<string, unknown>;
              if (typeof c.acc !== 'string' || !accountIds.has(c.acc)) continue;
              if (typeof c.cat !== 'string' || !categoryIds.has(c.cat)) continue;
              const copy: Record<string, unknown> = { ...c };
              if (Array.isArray(c.payments)) {
                copy.payments = c.payments.map(p =>
                  p && typeof p === 'object' && !Array.isArray(p)
                    ? { ...(p as Record<string, unknown>) }
                    : p
                );
              }
              injected.push(copy);
            }
            if (Array.isArray(snapObj.events)) {
              for (const raw of snapObj.events) {
                if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
                const e = raw as Record<string, unknown>;
                if (typeof e.credit !== 'string') continue;
                const credit = injected.find(c => c.id === e.credit);
                if (!credit) { delete e.credit; delete e.ci; continue; }
                const payments = Array.isArray(credit.payments) ? (credit.payments as Record<string, unknown>[]) : [];
                if (!Number.isInteger(e.ci) || (e.ci as number) < 0 || (e.ci as number) >= payments.length) {
                  delete e.credit; delete e.ci; continue;
                }
                const pay = payments[e.ci as number];
                if (!pay || typeof pay !== 'object') { delete e.credit; delete e.ci; continue; }
                // Старый клиент мог править сумму/дату/название кредитного события —
                // источник истины график кредита, как в ensureCreditEvents.
                e.sch = null;
                e.kind = 'pay';
                e.amt = pay.amt;
                e.date = pay.date;
                e.cur = credit.cur;
                e.name = creditEventName(credit);
                e.cat = credit.cat;
                e.acc = credit.acc;
                if (pay.paid === true) {
                  // Кредит из D1 уже учитывает оплату этого платежа: старый кэш мог
                  // прислать событие pending/skipped и баланс без списания — досчитываем один раз.
                  if (e.status !== 'paid') {
                    e.status = 'paid';
                    e.paidAt = todayMinsk();
                    applyEvent(snapObj as Snap, e as Snap, 1);
                  }
                } else if (e.status === 'paid') {
                  pay.paid = true;
                  const prevBody = typeof credit.body === 'number' ? credit.body : 0;
                  const pBody = typeof pay.body === 'number' ? pay.body : 0;
                  credit.body = Math.max(0, prevBody - Math.min(pBody, prevBody));
                } else if (e.status === 'skipped') {
                  e.status = 'pending';
                  e.paidAt = null;
                }
              }
            }
            // Старый кэш мог быть снят до появления кредита/платежа: в присланных
            // событиях нет ссылки credit/ci, но в D1 платёж уже оплачен. Восстанавливаем
            // событие и однократно списываем сумму с присланного баланса.
            if (Array.isArray(snapObj.events)) {
              const linked = new Set<string>();
              const usedEventIds = new Set<string>();
              for (const raw of snapObj.events) {
                if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
                const e = raw as Record<string, unknown>;
                if (typeof e.id === 'string') usedEventIds.add(e.id);
                if (typeof e.credit === 'string' && Number.isInteger(e.ci)) {
                  linked.add(`${e.credit}|${e.ci}`);
                }
              }
              const nextEventId = (): string => {
                let eid = 'cp' + Math.random().toString(36).slice(2, 10);
                while (usedEventIds.has(eid)) eid = 'cp' + Math.random().toString(36).slice(2, 10);
                usedEventIds.add(eid);
                return eid;
              };
              for (const credit of injected) {
                if (typeof credit.id !== 'string' || !Array.isArray(credit.payments)) continue;
                for (let i = 0; i < credit.payments.length; i++) {
                  const rawPay = credit.payments[i];
                  if (!rawPay || typeof rawPay !== 'object' || Array.isArray(rawPay)) continue;
                  const pay = rawPay as Record<string, unknown>;
                  if (pay.paid !== true) continue;
                  const key = `${credit.id}|${i}`;
                  if (linked.has(key)) continue;
                  const ev: Record<string, unknown> = {
                    id: nextEventId(),
                    sch: null,
                    kind: 'pay',
                    name: creditEventName(credit),
                    cat: credit.cat,
                    acc: credit.acc,
                    amt: pay.amt,
                    cur: credit.cur,
                    date: pay.date,
                    status: 'paid',
                    paidAt: todayMinsk(),
                    note: typeof credit.note === 'string' ? credit.note : '',
                    credit: credit.id,
                    ci: i,
                  };
                  (snapObj.events as Record<string, unknown>[]).push(ev);
                  linked.add(key);
                  applyEvent(snapObj as Snap, ev as Snap, 1);
                }
              }
            }
            snapshotInput = { ...snapObj, credits: injected };
          }
        }
        const checked = validateSnapshot(snapshotInput);
        if (!checked.ok) return reply({ error: 'invalid snapshot', field: checked.error }, 400);
        const updated_at = await writeSnap(env, uid, checked.value);
        return reply({ ok: true, updated_at });
      }

      const m = p.match(/^\/api\/events\/([^/]+)\/(pay|skip)$/);
      if (m && req.method === 'POST') {
        if (!(await allowRequest(env, RATE.events, String(uid)))) return tooMany();
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(m[1])) return reply({ error: 'not found' }, 404);
        const snap = await markEvent(env, uid, m[1], m[2] === 'pay' ? 'paid' : 'skipped');
        return snap ? reply({ ok: true, snapshot: snap }) : reply({ error: 'not found' }, 404);
      }

      if (p === '/api/rates' && req.method === 'GET') {
        if (!(await allowRequest(env, RATE.rates, String(uid)))) return tooMany();
        const cached = await env.KV.get('rates');
        if (cached) {
          try {
            return reply(JSON.parse(cached));
          } catch {
            /* ignore broken cache */
          }
        }
        const rows = await env.DB.prepare(
          'SELECT currency, rate_to_byn, updated_at FROM rates'
        ).all();
        return reply({ rates: rows.results });
      }

      return reply({ error: 'not found' }, 404);
    }

    return reply({ error: 'not found' }, 404);
  } catch {
    // Не раскрываем SQL-ошибки, stack trace или внутренние данные Worker.
    console.error('[buckru] request failed');
    return reply({ error: 'internal error' }, 500);
  }
}
