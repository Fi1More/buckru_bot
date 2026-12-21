import type { Env, Snap } from './types';
import { minskParts, minskIso, addDays } from './types';
import { readSnap } from './app';
import {
  drainPushQueue,
  queuePush,
  findQueuedPushByDate,
  isPushBlocked,
  type DrainResult,
  type QueuedPushRow,
} from './telegram';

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

type PushKind = 'today' | 'tomorrow';

interface PushReport {
  kind: PushKind;
  events: Array<{ id: string; kind: string; date: string; status: string; name: string }>;
  status: 'sent' | 'failed' | 'queued' | 'skipped_dedup' | 'blocked' | 'skipped';
  skipped_reason: string | null;
  queue_id: number | null;
  send_after: string | null;
  message_id: number | null;
  telegram_error_code: number | null;
  telegram_description: string | null;
}

export interface CronUserReport {
  user_id: number;
  push_time: string;
  early_reminder: boolean;
  date: string;
  tomorrow: string;
  now_utc: string;
  now_minsk: string;
  window: { open: boolean; now_hm: string };
  found_events: {
    today: Array<{ id: string; kind: string; date: string; status: string; name: string }>;
    tomorrow: Array<{ id: string; kind: string; date: string; status: string; name: string }>;
  };
  matched_events: number;
  sent: number;
  skipped_reason: string | null;
  telegram_error_code: number | null;
  telegram_description: string | null;
  error: string | null;
  pushes: PushReport[];
  deliveries: DrainResult[];
}

export interface CronReport {
  now_utc: string;
  now_minsk: string;
  users: number;
  matched_events: number;
  sent: number;
  user_reports: CronUserReport[];
}

interface UserContext {
  uid: number;
  pushTime: string;
  early: boolean;
  windowOpen: boolean;
  dueToday: Snap[];
  dueTomorrow: Snap[];
  candidates: Array<{ kind: PushKind; evs: Snap[] }>;
  blocked: boolean;
  sendAfter: string;
  error: string | null;
  pushes: Array<{
    kind: PushKind;
    evs: Snap[];
    sendAfter: string;
    existing: QueuedPushRow | null;
    queueId: number | null;
  }>;
}

const isDuePayment = (e: Snap) =>
  e.kind === 'pay' || e.kind === 'debt' || (e.kind === 'repay' && e.dir === 'owe');

const eventSummary = (e: Snap) => ({
  id: String(e.id),
  kind: String(e.kind),
  date: String(e.date),
  status: String(e.status),
  name: String(e.name || ''),
});

function normalizePushTime(raw: unknown): string {
  return typeof raw === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw) ? raw : '09:00';
}

export async function runCron(env: Env, now: Date, source: 'scheduled' | 'debug' = 'scheduled'): Promise<CronReport> {
  const nowIso = now.toISOString();
  const mp = minskParts(now);
  const nowMinsk = `${mp.date} ${mp.hm}`;
  const today = mp.date;
  const tomorrow = addDays(today, 1);

  // Всегда дренируем очередь: snooze/overdue и ретраи после сбоя Telegram.
  const deliveries: DrainResult[] = await drainPushQueue(env, nowIso);

  if (mp.hour === 9 && mp.minute === 0) await refreshRates(env);

  const users = await env.DB.prepare(
    'SELECT user_id, push_time, early_reminder FROM settings'
  ).all<{ user_id: number; push_time: string; early_reminder: number }>();

  const contexts: UserContext[] = [];
  let queuedAny = false;
  for (const u of users.results) {
    const uid = u.user_id;
    const pushTime = normalizePushTime(u.push_time);
    const early = !!u.early_reminder;
    const windowOpen = mp.hm >= pushTime;
    const sendAfter = minskIso(today, pushTime);
    try {
      const cur = await readSnap(env, uid);
      const evs: Snap[] = cur?.snap?.events || [];
      const dueToday = evs.filter(e => e.status === 'pending' && e.date === today && isDuePayment(e));
      const dueTomorrow = evs.filter(e => e.status === 'pending' && e.date === tomorrow && isDuePayment(e));
      const candidates: Array<{ kind: PushKind; evs: Snap[] }> = [];
      if (dueToday.length) candidates.push({ kind: 'today', evs: dueToday });
      if (early && dueTomorrow.length) candidates.push({ kind: 'tomorrow', evs: dueTomorrow });
      const blocked = await isPushBlocked(env, uid);
      const ctx: UserContext = {
        uid, pushTime, early, windowOpen, dueToday, dueTomorrow, candidates, blocked, sendAfter,
        error: null, pushes: [],
      };

      if (windowOpen && !blocked) {
        for (const c of candidates) {
          const existing = await findQueuedPushByDate(env, uid, c.kind, today);
          if (existing) {
            let effectiveSendAfter = existing.send_after;
            // Лечим строки, созданные старым кодом с минским временем как UTC
            // (09:00 Минск ошибочно превращалось в 09:00Z вместо 06:00Z).
            if (!existing.sent_at && !existing.failed_at && existing.send_after !== sendAfter) {
              try {
                const upd = await env.DB.prepare(
                  `UPDATE push_queue SET send_after=?1 WHERE id=?2 AND sent_at IS NULL AND failed_at IS NULL`
                ).bind(sendAfter, existing.id).run();
                if (upd.meta?.changes) {
                  effectiveSendAfter = sendAfter;
                  queuedAny = true;
                }
              } catch {
                /* конфликт UNIQUE — оставляем старый якорь, дедуп всё равно по дате */
              }
            }
            ctx.pushes.push({
              kind: c.kind, evs: c.evs, sendAfter: effectiveSendAfter, existing, queueId: existing.id,
            });
          } else {
            await queuePush(env, uid, sendAfter, c.evs.map(e => e.id).join(','), c.kind);
            const created = await findQueuedPushByDate(env, uid, c.kind, today);
            ctx.pushes.push({ kind: c.kind, evs: c.evs, sendAfter, existing: null, queueId: created?.id ?? null });
            queuedAny = true;
          }
        }
      } else {
        for (const c of candidates) {
          ctx.pushes.push({ kind: c.kind, evs: c.evs, sendAfter, existing: null, queueId: null });
        }
      }
      contexts.push(ctx);
    } catch (e: any) {
      const msg = e?.message || String(e);
      console.error('[buckru cron]', JSON.stringify({
        source, now_utc: nowIso, now_minsk: nowMinsk, user_id: uid, error: msg,
      }));
      contexts.push({
        uid, pushTime, early, windowOpen, dueToday: [], dueTomorrow: [], candidates: [],
        blocked: false, sendAfter, error: msg, pushes: [],
      });
    }
  }

  if (queuedAny) {
    const after = await drainPushQueue(env, nowIso);
    deliveries.push(...after);
  }

  const reports: CronUserReport[] = [];
  let totalMatched = 0;
  let totalSent = 0;

  for (const ctx of contexts) {
    const userDeliveries = deliveries.filter(d => d.user_id === ctx.uid);
    const pushDeliveries = userDeliveries.filter(d => d.kind === 'today' || d.kind === 'tomorrow');
    const pushes: PushReport[] = [];
    for (const p of ctx.pushes) {
      const matches = p.queueId != null ? userDeliveries.filter(d => d.id === p.queueId) : [];
      const delivery = matches.length ? matches[matches.length - 1] : undefined;
      const events = p.evs.map(eventSummary);
      const base: PushReport = {
        kind: p.kind,
        events,
        status: 'queued',
        skipped_reason: null,
        queue_id: p.queueId,
        send_after: p.sendAfter,
        message_id: null,
        telegram_error_code: null,
        telegram_description: null,
      };
      if (ctx.error) {
        pushes.push({ ...base, status: 'failed', skipped_reason: 'internal_error' });
      } else if (!ctx.windowOpen) {
        pushes.push({ ...base, status: 'skipped', skipped_reason: 'before_push_time' });
      } else if (ctx.blocked) {
        pushes.push({ ...base, status: 'blocked', skipped_reason: 'blocked' });
      } else if (delivery) {
        if (delivery.status === 'sent') {
          pushes.push({ ...base, status: 'sent', message_id: delivery.message_id ?? null });
        } else if (delivery.status === 'failed' || delivery.status === 'terminal_failed') {
          pushes.push({
            ...base,
            status: 'failed',
            skipped_reason: delivery.skipped_reason || 'telegram_error',
            telegram_error_code: delivery.error_code ?? null,
            telegram_description: delivery.description ?? null,
          });
        } else if (delivery.status === 'blocked') {
          pushes.push({
            ...base,
            status: 'blocked',
            skipped_reason: delivery.skipped_reason || 'blocked',
            telegram_error_code: delivery.error_code ?? null,
            telegram_description: delivery.description ?? null,
          });
        } else if (delivery.status === 'skipped_claimed') {
          pushes.push({ ...base, status: 'queued', skipped_reason: 'claimed_by_other' });
        } else {
          pushes.push({ ...base, status: 'skipped', skipped_reason: delivery.skipped_reason || delivery.status });
        }
      } else if (p.existing) {
        if (p.existing.sent_at) {
          pushes.push({ ...base, status: 'skipped_dedup', skipped_reason: 'already_sent_today' });
        } else if (p.existing.failed_at) {
          const code = p.existing.last_error_code ?? null;
          pushes.push({
            ...base,
            status: code === 403 ? 'blocked' : 'failed',
            skipped_reason: code === 403 ? 'blocked' : 'terminal_telegram_error',
            telegram_error_code: code,
            telegram_description: p.existing.last_error ?? null,
          });
        } else {
          pushes.push({ ...base, status: 'queued', skipped_reason: 'already_queued_retry_pending' });
        }
      } else {
        pushes.push({ ...base, status: 'queued', skipped_reason: 'not_drained' });
      }
    }

    const sent = pushDeliveries.filter(d => d.status === 'sent').length;
    const failed = pushes.find(p => p.telegram_error_code != null)
      || pushes.find(p => p.status === 'failed');
    const deliveryFailed = pushDeliveries.find(d => d.status === 'failed' || d.status === 'terminal_failed');
    const firstReason = pushes.find(p => p.skipped_reason)?.skipped_reason || null;
    let skippedReason: string | null = null;
    if (ctx.error) skippedReason = 'internal_error';
    else if (failed || deliveryFailed) skippedReason = failed?.skipped_reason || deliveryFailed?.skipped_reason || 'telegram_error';
    else if (sent > 0) skippedReason = null;
    else if (!ctx.windowOpen) skippedReason = 'before_push_time';
    else if (ctx.blocked) skippedReason = 'blocked';
    else if (!ctx.candidates.length) skippedReason = 'no_events';
    else skippedReason = firstReason;

    const errorCode = failed?.telegram_error_code ?? deliveryFailed?.error_code ?? null;
    const errorDescription = failed?.telegram_description ?? deliveryFailed?.description ?? null;
    const matched = ctx.dueToday.length + (ctx.early ? ctx.dueTomorrow.length : 0);
    totalMatched += matched;
    totalSent += sent;

    const report: CronUserReport = {
      user_id: ctx.uid,
      push_time: ctx.pushTime,
      early_reminder: ctx.early,
      date: today,
      tomorrow,
      now_utc: nowIso,
      now_minsk: nowMinsk,
      window: { open: ctx.windowOpen, now_hm: mp.hm },
      found_events: {
        today: ctx.dueToday.map(eventSummary),
        tomorrow: ctx.dueTomorrow.map(eventSummary),
      },
      matched_events: matched,
      sent,
      skipped_reason: skippedReason,
      telegram_error_code: errorCode,
      telegram_description: errorDescription,
      error: ctx.error,
      pushes,
      deliveries: userDeliveries,
    };
    reports.push(report);

    console.log('[buckru cron]', JSON.stringify({
      source,
      now_utc: nowIso,
      now_minsk: nowMinsk,
      users: users.results.length,
      user_id: ctx.uid,
      date: today,
      push_time: ctx.pushTime,
      early: ctx.early,
      window_open: ctx.windowOpen,
      matched_events: matched,
      sent,
      skipped_reason: skippedReason,
      telegram_error_code: errorCode,
      telegram_description: errorDescription,
    }));
  }

  return {
    now_utc: nowIso,
    now_minsk: nowMinsk,
    users: users.results.length,
    matched_events: totalMatched,
    sent: totalSent,
    user_reports: reports,
  };
}

export async function handleScheduled(event: { cron: string; scheduledTime: number }, env: Env) {
  return runCron(env, new Date(event.scheduledTime), 'scheduled');
}
