import type { Env, Snap, TgUpdate } from './types';
import { addDays, minskIso, minskParts, money, todayMinsk } from './types';
import { readSnap, markEvent, ensureUser } from './app';

export interface TgResponse {
  ok: boolean;
  result?: any;
  error_code?: number | null;
  description?: string;
  http_status?: number;
  parameters?: { retry_after?: number };
}

export async function tg(env: Env, method: string, body: Record<string, unknown>): Promise<TgResponse> {
  if (!env.BOT_TOKEN) {
    return { ok: false, error_code: 401, description: 'BOT_TOKEN is empty' };
  }
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const data = await r.json().catch(() => null);
    if (!data || typeof data !== 'object') {
      return {
        ok: false,
        error_code: 0,
        http_status: r.status,
        description: `HTTP ${r.status}: non-JSON response`,
      };
    }
    return data as TgResponse;
  } catch (e: any) {
    return { ok: false, error_code: 0, description: `network error: ${e?.message || String(e)}` };
  }
}

export const pushBlockedKey = (uid: number) => `push_blocked:${uid}`;

export async function isPushBlocked(env: Env, uid: number): Promise<boolean> {
  try {
    return !!(await env.KV.get(pushBlockedKey(uid)));
  } catch {
    return false;
  }
}

export async function clearPushBlocked(env: Env, uid: number): Promise<void> {
  try {
    if (typeof env.KV.delete === 'function') await env.KV.delete(pushBlockedKey(uid));
    else await env.KV.put(pushBlockedKey(uid), '', { expirationTtl: 60 });
  } catch {
    /* KV недоступен — не роняем /start */
  }
}

// /start подтверждает, что чат снова доступен: снимаем терминальный статус
// с сегодняшних неотправленных пушей, чтобы напоминание за сегодня могло дойти
// (вчерашние/старые строки не воскрешаем).
export async function resetFailedPushes(env: Env, uid: number): Promise<void> {
  try {
    const dayStart = minskIso(todayMinsk(), '00:00');
    await env.DB.prepare(
      `UPDATE push_queue SET failed_at=NULL, claimed_at=NULL, next_attempt_at=NULL,
         attempts=0, last_error_code=NULL, last_error=NULL
       WHERE user_id=?1 AND sent_at IS NULL AND failed_at IS NOT NULL AND send_after >= ?2`
    ).bind(uid, dayStart).run();
  } catch {
    /* не роняем /start */
  }
}

export async function queuePush(env: Env, uid: number, sendAfter: string, eventIds: string, kind: string) {
  await env.DB.prepare(
    `INSERT OR IGNORE INTO push_queue (user_id, chat_id, payload, event_ids, send_after) VALUES (?1,?1,?2,?3,?4)`)
    .bind(uid, JSON.stringify({ kind }), eventIds, sendAfter).run();
}

export interface QueuedPushRow {
  id: number;
  sent_at: string | null;
  send_after: string;
  claimed_at: string | null;
  failed_at: string | null;
  attempts: number;
  next_attempt_at: string | null;
  last_error_code: number | null;
  last_error: string | null;
}

// Дедуп по дате доставки в Минске и виду пуша (today/tomorrow): смена push_time
// или состава событий в течение дня не должна присылать второе сообщение.
export async function findQueuedPushByDate(
  env: Env,
  uid: number,
  kind: 'today' | 'tomorrow',
  dateMinsk: string
): Promise<QueuedPushRow | null> {
  const rows = await env.DB.prepare(
    `SELECT id, sent_at, send_after, claimed_at, failed_at, attempts, next_attempt_at, last_error_code, last_error
     FROM push_queue WHERE user_id=?1 AND payload=?2 ORDER BY id DESC LIMIT 100`
  )
    .bind(uid, JSON.stringify({ kind }))
    .all<QueuedPushRow>();
  for (const row of rows.results) {
    try {
      if (minskParts(new Date(row.send_after)).date === dateMinsk) return row;
    } catch {
      /* битую строку очереди игнорируем */
    }
  }
  return null;
}

export interface DrainResult {
  id: number;
  user_id: number;
  kind: string;
  event_ids: string;
  status: 'sent' | 'skipped_no_snapshot' | 'skipped_empty' | 'blocked' | 'terminal_failed' | 'failed' | 'skipped_claimed';
  message_id?: number | null;
  error_code?: number | null;
  description?: string | null;
  skipped_reason?: string | null;
}

const RETRY_BASE_MIN = 15;
const RETRY_MAX_MIN = 180;
const MAX_ATTEMPTS = 8;
const CLAIM_STALE_MS = 10 * 60 * 1000;

export async function drainPushQueue(env: Env, nowIso: string): Promise<DrainResult[]> {
  const staleIso = new Date(Date.parse(nowIso) - CLAIM_STALE_MS).toISOString();
  const rows = await env.DB.prepare(
    `SELECT id, user_id, payload, event_ids, attempts FROM push_queue
     WHERE sent_at IS NULL AND failed_at IS NULL
       AND (claimed_at IS NULL OR claimed_at < ?1)
       AND (next_attempt_at IS NULL OR next_attempt_at <= ?2)
       AND send_after <= ?2
     ORDER BY send_after, id LIMIT 50`)
    .bind(staleIso, nowIso)
    .all<{ id: number; user_id: number; payload: string; event_ids: string; attempts: number }>();
  const results: DrainResult[] = [];
  for (const row of rows.results) {
    const kind = (JSON.parse(row.payload || '{}') as { kind?: string }).kind || 'today';
    const base = { id: row.id, user_id: row.user_id, kind, event_ids: row.event_ids };
    // Атомарный claim: при параллельном drain отправит только один воркер.
    const claim = await env.DB.prepare(
      `UPDATE push_queue SET claimed_at=?1
       WHERE id=?2 AND sent_at IS NULL AND failed_at IS NULL
         AND (claimed_at IS NULL OR claimed_at < ?3)`
    ).bind(nowIso, row.id, staleIso).run();
    if (!claim.meta?.changes) {
      results.push({
        ...base,
        status: 'skipped_claimed', skipped_reason: 'claimed_by_other',
      });
      continue;
    }
    if (await isPushBlocked(env, row.user_id)) {
      await env.DB.prepare(
        `UPDATE push_queue SET failed_at=?1, claimed_at=NULL, next_attempt_at=NULL,
           attempts=attempts+1, last_error_code=403, last_error=?2 WHERE id=?3`
      ).bind(nowIso, 'blocked', row.id).run();
      results.push({ ...base, status: 'blocked', error_code: 403, description: 'blocked', skipped_reason: 'blocked' });
      continue;
    }
    const cur = await readSnap(env, row.user_id);
    if (!cur) {
      await env.DB.prepare(
        `UPDATE push_queue SET sent_at=?1, claimed_at=NULL, next_attempt_at=NULL WHERE id=?2`
      ).bind(nowIso, row.id).run();
      results.push({ ...base, status: 'skipped_no_snapshot', skipped_reason: 'no_snapshot' });
      continue;
    }
    const ids = (row.event_ids || '').split(',').filter(Boolean);
    const evs = (cur.snap.events || []).filter((e: Snap) => ids.includes(e.id) && e.status === 'pending');
    if (!evs.length) {
      await env.DB.prepare(
        `UPDATE push_queue SET sent_at=?1, claimed_at=NULL, next_attempt_at=NULL WHERE id=?2`
      ).bind(nowIso, row.id).run();
      results.push({ ...base, status: 'skipped_empty', skipped_reason: 'no_pending_events' });
      continue;
    }
    const res = await sendDue(env, row.user_id, evs, kind);
    if (res.ok) {
      // Отметку «отправлено» ставим только после успешного ответа Telegram.
      await env.DB.prepare(
        `UPDATE push_queue SET sent_at=?1, claimed_at=NULL, next_attempt_at=NULL,
           attempts=attempts+1, last_error_code=NULL, last_error=NULL WHERE id=?2`
      ).bind(nowIso, row.id).run();
      results.push({ ...base, status: 'sent', message_id: res.result?.message_id ?? null });
    } else {
      const code = res.error_code ?? 0;
      const desc = res.description ?? null;
      // 403 — бот заблокирован/диалог не начат; 400 (chat not found, bad payload и т.п.) —
      // повтор того же запроса не поможет. Оба случая терминальны.
      const terminal = code === 403 || res.http_status === 403 || code === 400 || res.http_status === 400;
      const attempts = (row.attempts || 0) + 1;
      if (terminal || attempts >= MAX_ATTEMPTS) {
        const block = code === 403 || res.http_status === 403;
        if (block) {
          try { await env.KV.put(pushBlockedKey(row.user_id), '1'); } catch { /* ignore KV errors */ }
        }
        await env.DB.prepare(
          `UPDATE push_queue SET failed_at=?1, claimed_at=NULL, next_attempt_at=NULL,
             attempts=attempts+1, last_error_code=?2, last_error=?3 WHERE id=?4`
        ).bind(nowIso, code, desc, row.id).run();
        results.push({
          ...base,
          status: block ? 'blocked' : 'terminal_failed',
          error_code: code,
          description: desc,
          skipped_reason: block ? 'blocked_403' : terminal ? 'terminal_telegram_error' : 'max_attempts_exceeded',
        });
      } else {
        const retryAfter = code === 429 ? Number(res.parameters?.retry_after || 0) : 0;
        const delayMin = retryAfter > 0
          ? Math.min(RETRY_MAX_MIN, Math.max(1, Math.ceil(retryAfter / 60)))
          : Math.min(RETRY_MAX_MIN, RETRY_BASE_MIN * Math.pow(2, Math.max(0, attempts - 1)));
        const nextAt = new Date(Date.parse(nowIso) + delayMin * 60 * 1000).toISOString();
        await env.DB.prepare(
          `UPDATE push_queue SET claimed_at=NULL, attempts=?1, next_attempt_at=?2,
             last_error_code=?3, last_error=?4 WHERE id=?5`
        ).bind(attempts, nextAt, code, desc, row.id).run();
        results.push({
          ...base,
          status: 'failed',
          error_code: code,
          description: desc,
          skipped_reason: 'telegram_error',
        });
      }
    }
  }
  return results;
}

export async function sendDue(env: Env, uid: number, evs: Snap[], kind: string): Promise<TgResponse> {
  const head = kind === 'tomorrow' ? '🔔 Завтра нужно оплатить:'
    : kind === 'snooze' ? '⏰ Напоминание (позже):'
    : kind === 'overdue' ? '❗ Просрочено, оплати:'
    : '💸 Сегодня платежи:';
  const lines = evs.map((e: Snap) => `• ${e.name} — ${money(e.amt, e.cur)}`);
  const keyboard = kind === 'tomorrow' ? undefined : {
    inline_keyboard: evs.slice(0, 8).map((e: Snap) => ([
      { text: `✅ ${e.name}`.slice(0, 24), callback_data: `p:${e.id}` },
      { text: '⏰ Позже', callback_data: `l:${e.id}` },
      { text: '❌', callback_data: `n:${e.id}` },
    ])),
  };
  const res = await tg(env, 'sendMessage', {
    chat_id: uid, text: `${head}\n${lines.join('\n')}`,
    reply_markup: keyboard, disable_web_page_preview: true,
  });
  if (!res.ok) {
    console.warn('[buckru telegram]', JSON.stringify({
      uid, method: 'sendMessage', ok: false,
      error_code: res.error_code ?? null, description: res.description ?? null,
    }));
  }
  return res;
}

export async function handleUpdate(env: Env, u: TgUpdate) {
  if (u.message && typeof u.message.text === 'string' && u.message.text.startsWith('/start')) {
    const f = u.message.from || {};
    await ensureUser(env, f.id, f.first_name || '', f.last_name || '', f.username || null);
    if (f.id) {
      await clearPushBlocked(env, f.id);
      await resetFailedPushes(env, f.id);
    }
    await tg(env, 'sendMessage', {
      chat_id: f.id,
      text: 'Buckru на связи. Открой приложение, настрой счета и платежи — буду напоминать в день оплаты и за день.',
      reply_markup: { inline_keyboard: [[{ text: 'Открыть Buckru', web_app: { url: env.APP_URL } }]] },
    });
    return;
  }
  const cq = u.callback_query;
  if (!cq || !cq.data) return;
  const [act, eid] = String(cq.data).split(':');
  const uid = Number(cq.from?.id || 0);
  if (!uid || !eid) { await tg(env, 'answerCallbackQuery', { callback_query_id: cq.id, text: 'Некорректная кнопка' }); return; }
  const snapshot = await readSnap(env, uid);
  const eventsList = snapshot?.snap?.events;
  const mine = Array.isArray(eventsList) && eventsList.some((e: any) => e?.id === eid);
  if (!mine) {
    await tg(env, 'answerCallbackQuery', { callback_query_id: cq.id, text: 'Это не твой платёж' });
    return;
  }
  const now = new Date();
  const mp = minskParts(now);
  if (act === 'p') {
    await markEvent(env, uid, eid, 'paid');
    await tg(env, 'answerCallbackQuery', { callback_query_id: cq.id, text: 'Записано: оплачено ✅' });
  } else if (act === 'l') {
    const later = new Date(now.getTime() + 3 * 3600 * 1000).toISOString();
    await queuePush(env, uid, later, eid, 'snooze');
    await tg(env, 'answerCallbackQuery', { callback_query_id: cq.id, text: 'Напомню через 3 часа ⏰' });
  } else if (act === 'n') {
    const evening = minskIso(mp.date, '18:00');
    const tomorrow = minskIso(addDays(mp.date, 1), '06:00');
    await queuePush(env, uid, evening, eid, 'overdue');
    await queuePush(env, uid, tomorrow, eid, 'overdue');
    await tg(env, 'answerCallbackQuery', { callback_query_id: cq.id, text: 'Отмечено как неоплаченное, напомню вечером' });
  } else {
    await tg(env, 'answerCallbackQuery', { callback_query_id: cq.id, text: 'Неизвестное действие' });
    return;
  }
  // снятие кнопок = защита от даблтапа
  if (cq.message) {
    await tg(env, 'editMessageReplyMarkup', { chat_id: cq.message.chat.id, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } });
  }
}
