import type { Env, Ctx, Snap, SqlStmt, TgUpdate } from './types';
import { todayMinsk } from './types';
import { handleUpdate } from './telegram';

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,PUT,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Init-Data',
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS },
  });

// ---------- initData HMAC (Web Crypto, без зависимостей) ----------
// ВАЖНО: Telegram подписывает СыРУЮ query-строку (percent-encoded).
// Декодировать значения до подсчёта HMAC нельзя — подпись не сойдётся.
export async function validateInitData(initData: string, botToken: string): Promise<number | null> {
  try {
    if (!initData) return null;
    
    // Парсим сырые пары через split, НЕ через URLSearchParams
    const pairs = initData.split('&');
    const rawPairs: Record<string, string> = {};
    let hash: string | null = null;
    
    for (const pair of pairs) {
      const eqIndex = pair.indexOf('=');
      if (eqIndex === -1) continue;
      
      const key = pair.slice(0, eqIndex);
      const value = pair.slice(eqIndex + 1);
      
      if (key === 'hash') {
        hash = value;
      } else if (key !== 'signature') {
        rawPairs[key] = value; // сырое значение, не декодированное
      }
    }
    
    if (!hash) {
      console.warn('[buckru auth] no hash in initData');
      return null;
    }
    
    // Строим data-check-string из сырых значений
    const checkPairs = Object.entries(rawPairs)
      .map(([k, v]) => `${k}=${v}`)
      .sort();
    const dataCheckString = checkPairs.join('\n');
    
    // Считаем HMAC
    const encoder = new TextEncoder();
    
    // 1. secret_key = HMAC-SHA256("WebAppData", bot_token)
    const webAppDataKey = await crypto.subtle.importKey(
      'raw',
      encoder.encode('WebAppData'),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const secretKey = await crypto.subtle.sign(
      'HMAC',
      webAppDataKey,
      encoder.encode(botToken)
    );
    
    // 2. hash = HMAC-SHA256(dataCheckString, secret_key)
    const hmacKey = await crypto.subtle.importKey(
      'raw',
      secretKey,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const signature = await crypto.subtle.sign(
      'HMAC',
      hmacKey,
      encoder.encode(dataCheckString)
    );
    
    const hex = Array.from(new Uint8Array(signature))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
    
    if (hex !== hash) {
      console.warn('[buckru auth] HMAC mismatch', {
        expected: hash,
        got: hex,
        dataCheckString: dataCheckString.slice(0, 100)
      });
      return null;
    }
    
    // Получаем user_id (теперь декодируем user)
    const userRaw = rawPairs['user'];
    if (!userRaw) {
      console.warn('[buckru auth] no user in initData');
      return null;
    }
    
    const user = JSON.parse(decodeURIComponent(userRaw));
    const userId = user.id;
    
    // Проверяем auth_date
    const authDateRaw = rawPairs['auth_date'];
    const authDate = Number(authDateRaw);
    if (!authDate || Date.now() / 1000 - authDate > 86400) {
      console.warn('[buckru auth] auth_date too old or missing');
      return null;
    }
    
    return Number(userId) || null;
  } catch (e) {
    console.warn('[buckru auth] parse error', e);
    return null;
  }
}

async function auth(req: Request, env: Env): Promise<number | null> {
  const h = req.headers.get('Authorization') || '';
  const raw = h.startsWith('tma ') ? h.slice(4) : (req.headers.get('X-Init-Data') || '');
  if (!raw) {
    console.warn('[buckru auth] no initData in headers');
    return null;
  }
  const uid = await validateInitData(raw, env.BOT_TOKEN);
  if (!uid) return null;
  return uid;
}

// ---------- D1 helpers ----------

export async function ensureUser(env: Env, uid: number, first = '', last = '', username: string | null = null) {
  await env.DB.prepare(
    `INSERT INTO users (id, first_name, last_name, username) VALUES (?1,?2,?3,?4)
     ON CONFLICT(id) DO UPDATE SET first_name=?2, last_name=?3, username=?4`
  ).bind(uid, first, last, username).run();
}

export async function readSnap(env: Env, uid: number): Promise<{ snap: Snap; updated_at: string } | null> {
  const row = await env.DB.prepare('SELECT json, updated_at FROM snapshots WHERE user_id=?1').bind(uid).first<{ json: string; updated_at: string }>();
  if (!row) return null;
  try {
    return { snap: JSON.parse(row.json), updated_at: row.updated_at };
  } catch {
    return null;
  }
}

const KIND_TO_DB: Record<string, string> = {
  pay: 'payment', inc: 'income', exp: 'oneoff_exp', income: 'oneoff_inc',
  trf: 'transfer', debt: 'debt_repay', debtin: 'debt_repay', repay: 'debt_repay',
};
const CUR_OK = (c: string) => (c === 'USD' || c === 'RUB' ? c : 'BYN');

export async function writeSnap(env: Env, uid: number, snap: Snap): Promise<string> {
  const now = new Date().toISOString();
  const st: SqlStmt[] = [];
  
  st.push(env.DB.prepare(
    `INSERT INTO snapshots (user_id, json, updated_at) VALUES (?1,?2,?3)
     ON CONFLICT(user_id) DO UPDATE SET json=?2, updated_at=?3`
  ).bind(uid, JSON.stringify(snap), now));
  
  st.push(env.DB.prepare('DELETE FROM accounts WHERE user_id=?1').bind(uid));
  for (const a of snap.accounts || []) {
    st.push(env.DB.prepare(
      `INSERT INTO accounts (id,user_id,name,icon,currency,type,balance,target,archived) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)`
    ).bind(a.id, uid, a.name || 'Счёт', a.icon || '💳', CUR_OK(a.cur), a.type || 'card',
      Math.round(a.bal || 0), a.target ?? null, a.arch ? 1 : 0));
  }
  
  st.push(env.DB.prepare('DELETE FROM categories WHERE user_id=?1').bind(uid));
  for (const c of snap.cats || []) {
    st.push(env.DB.prepare(
      `INSERT INTO categories (id,user_id,name,icon,kind,color,envelope_monthly,archived) VALUES (?1,?2,?3,?4,?5,?6,?7,?8)`
    ).bind(c.id, uid, c.name || 'Категория', c.icon || '🗂️', c.kind === 'inc' ? 'income' : 'expense',
      c.color || '#7C3AED', Math.round(c.env || 0), c.arch ? 1 : 0));
  }
  
  st.push(env.DB.prepare('DELETE FROM schedules WHERE user_id=?1').bind(uid));
  for (const s of snap.sch || []) {
    const rr = s.rr || {};
    const rrule = rr.t === 'o' ? { t: 'once', date: rr.d }
      : rr.t === 'y' ? { t: 'yearly', month: (rr.m || 0) + 1, day: rr.d }
      : rr.t === 'n' ? { t: 'everyN', n: rr.n, anchor: rr.a }
      : { t: 'monthly', day: rr.d };
    st.push(env.DB.prepare(
      `INSERT INTO schedules (id,user_id,kind,name,category_id,account_id,amount,currency,rrule,paused) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)`
    ).bind(s.id, uid, s.kind === 'inc' ? 'income' : 'payment', s.name || '', s.cat || null, s.acc || null,
      Math.round(s.amt || 0), CUR_OK(s.cur), JSON.stringify(rrule), s.paused ? 1 : 0));
  }
  
  st.push(env.DB.prepare('DELETE FROM events WHERE user_id=?1').bind(uid));
  for (const e of snap.events || []) {
    st.push(env.DB.prepare(
      `INSERT INTO events (id,user_id,schedule_id,kind,name,category_id,account_id,to_account_id,amount,currency,date,status,paid_at,debt_id,note,updated_at)
       VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16)`
    ).bind(e.id, uid, e.sch || null, KIND_TO_DB[e.kind] || 'oneoff_exp', e.name || '', e.cat || null,
      e.acc || null, e.to || null, Math.round(e.amt || 0), CUR_OK(e.cur), e.date,
      e.status || 'pending', e.paidAt || null, e.debt || null, e.note || '', now));
  }
  
  st.push(env.DB.prepare('DELETE FROM debts WHERE user_id=?1').bind(uid));
  for (const d of snap.debts || []) {
    st.push(env.DB.prepare(
      `INSERT INTO debts (id,user_id,direction,person,amount,remaining,currency,due_date,note) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)`
    ).bind(d.id, uid, d.dir === 'owed' ? 'owed' : 'owe', d.person || '',
      Math.round(d.amt || 0), Math.round(d.rem || 0), CUR_OK(d.cur), d.due || null, d.note || ''));
  }
  
  const s = snap.settings || {};
  st.push(env.DB.prepare(
    `INSERT INTO settings (user_id,base_currency,push_time,early_reminder,payments_view,safety_buffer,privacy,sound,mc_spread)
     VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)
     ON CONFLICT(user_id) DO UPDATE SET base_currency=?2,push_time=?3,early_reminder=?4,payments_view=?5,safety_buffer=?6,privacy=?7,sound=?8,mc_spread=?9`
  ).bind(uid, CUR_OK(s.base || 'BYN'), s.push_time || '09:00', s.early ? 1 : 0,
    s.view === 'calendar' ? 'calendar' : 'list', Math.round(s.buffer || 0),
    s.privacy ? 1 : 0, s.sound === false ? 0 : 1, Math.round(s.spread || 20)));
  
  for (const cur of ['USD', 'RUB'] as const) {
    const r = Number((snap.rates || {})[cur]);
    if (r > 0) {
      st.push(env.DB.prepare(
        `INSERT INTO rates (currency,rate_to_byn,updated_at) VALUES (?1,?2,?3)
         ON CONFLICT(currency) DO UPDATE SET rate_to_byn=?2, updated_at=?3`
      ).bind(cur, r, now));
    }
  }
  
  await env.DB.batch(st);
  return now;
}

// ---------- баланс в снапшоте (зеркало finance.effect) ----------

export function applyEvent(snap: Snap, e: Snap, dir: number) {
  const rates: Record<string, number> = { BYN: 1, ...(snap.rates || {}) };
  const conv = (amt: number, f: string, t: string) => Math.round(amt * (rates[f] || 1) / (rates[t] || 1));
  const accs: Snap[] = snap.accounts || [];
  const a = accs.find(x => x.id === e.acc);
  if (!a) return;
  if (e.kind === 'trf') {
    const t = accs.find(x => x.id === e.to);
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

export async function markEvent(env: Env, uid: number, eid: string, status: 'paid' | 'skipped'): Promise<Snap | null> {
  const cur = await readSnap(env, uid);
  if (!cur) return null;
  const snap = cur.snap;
  const e = (snap.events || []).find((x: Snap) => x.id === eid);
  if (!e) return snap;
  if (status === 'paid' && e.status !== 'paid') {
    applyEvent(snap, e, 1);
    e.status = 'paid';
    e.paidAt = todayMinsk();
    if (e.debt) {
      const d = (snap.debts || []).find((x: Snap) => x.id === e.debt);
      if (d) {
        d.rem = Math.max(0, d.rem - e.amt);
        (d.hist = d.hist || []).push({ date: todayMinsk(), amt: e.amt });
      }
    }
  } else if (status === 'skipped') {
    e.status = 'skipped';
  }
  await writeSnap(env, uid, snap);
  return snap;
}

// ---------- router ----------

export async function handleFetch(req: Request, env: Env, ctx: Ctx): Promise<Response> {
  const url = new URL(req.url);
  const p = url.pathname;

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS });
  }

  if (p === '/api/health') {
    return json({ ok: true, service: 'buckru-worker', today: todayMinsk() });
  }

  if (p === '/api/telegram/webhook' && req.method === 'POST') {
    const secret = req.headers.get('X-Telegram-Bot-Api-Secret-Token') || '';
    if (!env.WEBHOOK_SECRET || secret !== env.WEBHOOK_SECRET) return json({ ok: false }, 403);
    const update = (await req.json().catch(() => null)) as TgUpdate | null;
    if (update) ctx.waitUntil(handleUpdate(env, update));
    return json({ ok: true });
  }

  if (p.startsWith('/api/')) {
    const uid = await auth(req, env);
    if (!uid) return json({ error: 'unauthorized' }, 401);
    await ensureUser(env, uid);

    if (p === '/api/snapshot' && req.method === 'GET') {
      const cur = await readSnap(env, uid);
      return cur ? json({ snapshot: cur.snap, updated_at: cur.updated_at }) : json({ empty: true }, 404);
    }
    
    if (p === '/api/snapshot' && req.method === 'PUT') {
      const body = (await req.json().catch(() => null)) as { snapshot?: Snap } | null;
      if (!body || !body.snapshot) return json({ error: 'bad body' }, 400);
      const updated_at = await writeSnap(env, uid, body.snapshot);
      return json({ ok: true, updated_at });
    }
    
    const m = p.match(/^\/api\/events\/([^/]+)\/(pay|skip)$/);
    if (m && req.method === 'POST') {
      const snap = await markEvent(env, uid, m[1], m[2] === 'pay' ? 'paid' : 'skipped');
      return snap ? json({ ok: true, snapshot: snap }) : json({ error: 'not found' }, 404);
    }
    
    if (p === '/api/rates' && req.method === 'GET') {
      const cached = await env.KV.get('rates');
      if (cached) return json(JSON.parse(cached));
      const rows = await env.DB.prepare('SELECT currency, rate_to_byn, updated_at FROM rates').all();
      return json({ rates: rows.results });
    }
    
    return json({ error: 'not implemented' }, 501);
  }

  return json({ error: 'not found' }, 404);
}
