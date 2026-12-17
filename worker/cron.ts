import type { Env, Snap } from './types';
import { minskParts, addDays, todayMinsk } from './types';
import { readSnap } from './app';
import { drainPushQueue, queuePush, sendDue } from './telegram';

async function refreshRates(env: Env) {
  try {
    const r = await fetch('https://api.nbrb.by/exrates/rates?periodicity=0');
    if (!r.ok) return;
    const list: any[] = await r.json();
    const out: Record<string, number> = {};
    for (const it of list) {
      if (it.Cur_Abbreviation === 'USD') out.USD = +(it.Cur_OfficialRate / it.Cur_Scale).toFixed(4);
      if (it.Cur_Abbreviation === 'RUB') out.RUB = +(it.Cur_OfficialRate / it.Cur_Scale).toFixed(5);
    }
    const now = new Date().toISOString();
    for (const cur of ['USD', 'RUB'] as const) {
      if (out[cur]) await env.DB.prepare(
        `INSERT INTO rates (currency,rate_to_byn,updated_at) VALUES (?1,?2,?3)
         ON CONFLICT(currency) DO UPDATE SET rate_to_byn=?2, updated_at=?3`).bind(cur, out[cur], now).run();
    }
    await env.KV.put('rates', JSON.stringify({ rates: out, updated_at: now }));
  } catch { /* НБ РБ лёг — переживём, курсы останутся прежние */ }
}

export async function handleScheduled(event: { cron: string; scheduledTime: number }, env: Env) {
  const now = new Date(event.scheduledTime);
  const mp = minskParts(now);
  const nowIso = now.toISOString();
  await drainPushQueue(env, nowIso);

  if (mp.hour === 9 && mp.minute === 0) await refreshRates(env);

  const users = await env.DB.prepare('SELECT user_id, push_time, early_reminder FROM settings').all<{ user_id: number; push_time: string; early_reminder: number }>();
  const today = todayMinsk();
  const tomorrow = addDays(today, 1);
  for (const u of users.results) {
    if ((u.push_time || '09:00') !== mp.hm) continue;
    const cur = await readSnap(env, u.user_id);
    if (!cur) continue;
    const evs: Snap[] = cur.snap.events || [];
    const dueToday = evs.filter(e => e.status === 'pending' && e.date === today && (e.kind === 'pay' || e.kind === 'debt' || (e.kind === 'repay' && e.dir === 'owe')));
    const dueTomorrow = evs.filter(e => e.status === 'pending' && e.date === tomorrow && (e.kind === 'pay' || e.kind === 'debt'));
    const stamp = `${mp.date}T${mp.hm}:00.000Z`;
    if (dueToday.length) {
      await queuePush(env, u.user_id, stamp, dueToday.map(e => e.id).join(','), 'today');
    }
    if (u.early_reminder && dueTomorrow.length) {
      await queuePush(env, u.user_id, stamp, dueTomorrow.map(e => e.id).join(','), 'tomorrow');
    }
    await drainPushQueue(env, nowIso);
  }
}
