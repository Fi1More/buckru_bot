import type { Env, Snap, TgUpdate } from './types';
import { todayMinsk, addDays, minskParts, money } from './types';
import { readSnap, markEvent, ensureUser } from './app';

export async function tg(env: Env, method: string, body: Record<string, unknown>): Promise<any> {
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  return r.json().catch(() => null);
}

export async function queuePush(env: Env, uid: number, sendAfter: string, eventIds: string, kind: string) {
  await env.DB.prepare(
    `INSERT OR IGNORE INTO push_queue (user_id, chat_id, payload, event_ids, send_after) VALUES (?1,?1,?2,?3,?4)`)
    .bind(uid, JSON.stringify({ kind }), eventIds, sendAfter).run();
}

export async function drainPushQueue(env: Env, nowIso: string) {
  const rows = await env.DB.prepare(
    `SELECT id, user_id, payload, event_ids FROM push_queue WHERE sent_at IS NULL AND send_after <= ?1 ORDER BY send_after LIMIT 50`)
    .bind(nowIso).all<{ id: number; user_id: number; payload: string; event_ids: string }>();
  for (const row of rows.results) {
    const kind = (JSON.parse(row.payload || '{}') as { kind?: string }).kind || 'today';
    const cur = await readSnap(env, row.user_id);
    if (!cur) { await env.DB.prepare('UPDATE push_queue SET sent_at=?1 WHERE id=?2').bind(nowIso, row.id).run(); continue; }
    const ids = (row.event_ids || '').split(',').filter(Boolean);
    const evs = (cur.snap.events || []).filter((e: Snap) => ids.includes(e.id) && e.status === 'pending');
    if (evs.length) await sendDue(env, row.user_id, evs, kind);
    await env.DB.prepare('UPDATE push_queue SET sent_at=?1 WHERE id=?2').bind(nowIso, row.id).run();
  }
}

export async function sendDue(env: Env, uid: number, evs: Snap[], kind: string) {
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
  await tg(env, 'sendMessage', {
    chat_id: uid, text: `${head}\n${lines.join('\n')}`,
    reply_markup: keyboard, disable_web_page_preview: true,
  });
}

export async function handleUpdate(env: Env, u: TgUpdate) {
  if (u.message && typeof u.message.text === 'string' && u.message.text.startsWith('/start')) {
    const f = u.message.from || {};
    await ensureUser(env, f.id, f.first_name || '', f.last_name || '', f.username || null);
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
  const owner = await env.DB.prepare('SELECT user_id FROM events WHERE id=?1').bind(eid).first<{ user_id: number }>();
  if (!owner || owner.user_id !== uid) {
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
    const evening = `${mp.date}T18:00:00.000Z`;
    const tomorrow = `${addDays(mp.date, 1)}T06:00:00.000Z`;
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
