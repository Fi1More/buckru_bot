import type { State, EventItem, Currency, Account } from '../types';
import { mulberry } from './money';
import { creditRemainingTotal, MAX_SNAPSHOT_EVENTS } from './credit';

export const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const pISO = (s: string) => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c, 12); };
export const addD = (s: string, n: number) => { const d = pISO(s); d.setDate(d.getDate() + n); return iso(d); };
export const dim = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
export const TODAY = iso(new Date());
export const NOWY = new Date().getFullYear();
export const NOWM = new Date().getMonth();
export const MON = ['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'];
export const MONS = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
export const WD = ['пн','вт','ср','чт','пт','сб','вс'];

export const toB = (S: State, c: number, cur: Currency) => (c || 0) * (S.rates[cur] || 1);
export const fromB = (S: State, c: number, cur: Currency) => (c || 0) / (S.rates[cur] || 1);
export const conv = (S: State, c: number, f: Currency, t: Currency) => (c || 0) * (S.rates[f] || 1) / (S.rates[t] || 1);
// Сводные величины (free, liquid, долги, подушка) хранятся в BYN-копейках; для показа в базовой валюте пересчитываем.
export const toBase = (S: State, cByn: number) => Math.round(fromB(S, cByn, S.settings.base));
export const acc = (S: State, id: string | null | undefined) => S.accounts.find(a => a.id === id);
export const cat = (S: State, id: string | null | undefined) => S.cats.find(c => c.id === id) || { id: 'x', name: 'Прочее', icon: '🗂️', color: '#8B87A0', kind: 'exp' as const, env: 0, arch: false };
export const evBase = (S: State, e: EventItem) => toB(S, e.amt, e.cur);
export const isOut = (e: EventItem) => ['pay','exp','debt','give'].includes(e.kind) || (e.kind === 'repay' && e.dir === 'owe');

export function signOf(S: State, e: EventItem): number {
  const a = acc(S, e.acc);
  switch (e.kind) {
    case 'pay': case 'exp': return -1;
    case 'inc': case 'income': return 1;
    case 'debt': return -1;
    case 'debtin': return 1;
    case 'repay': return e.dir === 'owe' ? -1 : 1;
    case 'trf': { const t = acc(S, e.to); const fg = !!(a && a.type === 'goal'), tg = !!(t && t.type === 'goal'); return fg && tg ? 0 : fg ? 1 : tg ? -1 : 0; }
  }
  return 0;
}
// Перевод суммы из валюты события в валюту счёта (копейки, целые).
const toAcc = (S: State, amt: number, from: Currency, a: Account) => (a.cur === from ? amt : Math.round(conv(S, amt, from, a.cur)));
export function effect(S: State, e: EventItem, dir: number) {
  const a = acc(S, e.acc); if (!a) return;
  if (e.kind === 'trf') { const t = acc(S, e.to); a.bal -= dir * toAcc(S, e.amt, e.cur, a); if (t) t.bal += dir * toAcc(S, e.amt, e.cur, t); return; }
  const s = signOf(S, e); if (s !== 0) a.bal += dir * s * toAcc(S, e.amt, e.cur, a);
}
export const liquid = (S: State) => S.accounts.filter(a => !a.arch && a.type !== 'goal').reduce((s, a) => s + toB(S, a.bal, a.cur), 0);
export const goalsSum = (S: State) => S.accounts.filter(a => !a.arch && a.type === 'goal').reduce((s, a) => s + toB(S, a.bal, a.cur), 0);
// Кредиты: остаток основного долга и остаток к выплате по графику (BYN-копейки).
export const creditsBodyByn = (S: State) =>
  S.credits.reduce((s, c) => s + toB(S, Math.max(0, c.body), c.cur), 0);
export interface CurrencyTotal { cur: Currency; amt: number; }
const CUR_ORDER: Currency[] = ['BYN', 'USD', 'RUB'];
const totalsByCur = (map: Map<Currency, number>): CurrencyTotal[] => {
  const list = CUR_ORDER.filter(cur => map.has(cur)).map(cur => ({ cur, amt: map.get(cur) as number }));
  // Нулевые валюты (закрытые кредиты) не засоряют сводку, если есть ненулевые;
  // если все кредиты закрыты — оставляем валюты с нулём, чтобы показать «0 ₽», а не «—».
  const nonZero = list.filter(x => x.amt !== 0);
  return nonZero.length ? nonZero : list;
};
/** Остаток основного долга по валютам кредитов (не сводим к базовой валюте). */
export const creditsBodyByCur = (S: State): CurrencyTotal[] => {
  const map = new Map<Currency, number>();
  for (const c of S.credits) map.set(c.cur, (map.get(c.cur) || 0) + Math.max(0, c.body));
  return totalsByCur(map);
};
/** Остаток к выплате по графику по валютам кредитов; пусто, если графиков нет. */
export const creditsRemainingByCur = (S: State): CurrencyTotal[] => {
  const map = new Map<Currency, number>();
  for (const c of S.credits) {
    const r = creditRemainingTotal(c);
    if (r === null) continue;
    map.set(c.cur, (map.get(c.cur) || 0) + r);
  }
  return totalsByCur(map);
};
export const envDaily = (S: State) => S.cats.filter(c => c.env > 0 && !c.arch).reduce((s, c) => s + c.env, 0) / dim(NOWY, NOWM);

export function ensure(S: State, from: string, to: string) {
  const have = new Set(S.events.map(e => e.sch + '|' + e.date));
  for (const s of S.sch) {
    if (s.paused) continue;
    const dates: string[] = [];
    if (s.rr.t === 'o') { if (s.rr.d >= from && s.rr.d <= to) dates.push(s.rr.d); }
    else {
      let y = +from.slice(0, 4), m = +from.slice(5, 7) - 1;
      const endY = +to.slice(0, 4), endM = +to.slice(5, 7) - 1;
      const anchor = s.rr.t === 'n' ? { y: +s.rr.a.slice(0, 4), m: +s.rr.a.slice(5, 7) - 1 } : { y, m };
      let guard = 0;
      while ((y < endY || (y === endY && m <= endM)) && guard++ < 400) {
        if (s.rr.t === 'm') dates.push(y + '-' + pad(m + 1) + '-' + pad(Math.min(s.rr.d, dim(y, m))));
        else if (s.rr.t === 'y' && m === s.rr.m) dates.push(y + '-' + pad(m + 1) + '-' + pad(Math.min(s.rr.d, dim(y, m))));
        else if (s.rr.t === 'n') { const diff = (y - anchor.y) * 12 + (m - anchor.m); if (diff >= 0 && diff % s.rr.n === 0) dates.push(y + '-' + pad(m + 1) + '-' + pad(Math.min(s.rr.d, dim(y, m)))); }
        m++; if (m > 11) { m = 0; y++; }
      }
    }
    for (const d of dates) {
      if (d < from || d > to) continue;
      if (s.ex && s.ex.includes(d)) continue;
      const k = s.id + '|' + d; if (have.has(k)) continue; have.add(k);
      if (S.events.length >= MAX_SNAPSHOT_EVENTS) break;
      const past = d < TODAY;
      S.events.push({ id: Math.random().toString(36).slice(2, 10), sch: s.id, kind: s.kind === 'pay' ? 'pay' : 'inc', name: s.name, cat: s.cat, acc: s.acc, amt: s.amt, cur: s.cur, date: d, status: past ? (s.overdue ? 'pending' : 'paid') : 'pending', paidAt: past && !s.overdue ? d : null, note: '' });
    }
    if (S.events.length >= MAX_SNAPSHOT_EVENTS) break;
  }
}
export function regenFuture(S: State, sid: string) {
  S.events = S.events.filter(e => !(e.sch === sid && e.date >= TODAY && e.status === 'pending'));
  ensure(S, TODAY, addD(TODAY, 150));
}

export interface Projection { days: number; det: number[]; p10: number[]; p50: number[]; p90: number[]; marks: { i: number; up: boolean }[]; minIdx: number; minVal: number; minDate: string; gap: number; zero: number; b0: number; }
export function project(S: State, days = 45, runs = 500): Projection {
  // События серий уже материализованы (ensure при загрузке/изменении расписаний) — не мутируем state во время рендера.
  const evs = S.events.filter(e => e.status === 'pending' && e.date <= addD(TODAY, days));
  const byDay = Array.from({ length: days }, () => 0); const marks: { i: number; up: boolean }[] = [];
  for (const e of evs) {
    let i = Math.max(0, Math.round((pISO(e.date).getTime() - pISO(TODAY).getTime()) / 864e5)); if (i >= days) i = days - 1;
    byDay[i] += signOf(S, e) * evBase(S, e);
    if (Math.abs(evBase(S, e)) >= 5000) marks.push({ i, up: signOf(S, e) > 0 });
  }
  const mean = envDaily(S), sd = mean * S.settings.spread / 100, b0 = liquid(S);
  const det: number[] = []; let b = b0;
  for (let d = 0; d < days; d++) { b += byDay[d] - mean; det.push(b); }
  const rng = mulberry(42);
  const norm = () => { const u = Math.max(rng(), 1e-9), v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const per: number[][] = Array.from({ length: days }, () => []);
  let gap = 0, zero = 0;
  for (let r = 0; r < runs; r++) {
    let bb = b0, mn = Infinity;
    for (let d = 0; d < days; d++) { const spend = Math.max(0, mean + sd * norm()); bb += byDay[d] - spend; per[d].push(bb); if (bb < mn) mn = bb; }
    if (mn < S.settings.buffer) gap++; if (mn < 0) zero++;
  }
  const p10: number[] = [], p50: number[] = [], p90: number[] = [];
  for (let d = 0; d < days; d++) { const a = per[d].sort((x, y) => x - y); p10.push(a[Math.floor(runs * .1)]); p50.push(a[Math.floor(runs * .5)]); p90.push(a[Math.floor(runs * .9)]); }
  let mi = 0; det.forEach((v, i) => { if (v < det[mi]) mi = i; });
  return { days, det, p10, p50, p90, marks, minIdx: mi, minVal: det[mi], minDate: addD(TODAY, mi), gap: Math.round(gap / runs * 100), zero: Math.round(zero / runs * 100), b0 };
}
export const isAnalyticsOut = (e: EventItem) => e.kind === 'pay' || e.kind === 'exp';
export const isAnalyticsIn = (e: EventItem) => e.kind === 'inc' || e.kind === 'income';

export function monthStats(S: State) {
  const mk = NOWY + '-' + pad(NOWM + 1);
  const evs = S.events.filter(e => e.date.startsWith(mk) && e.status !== 'skipped');
  // Легаси-долги (debt/debtin/repay) в старых событиях не участвуют в аналитике.
  const inc = evs.filter(isAnalyticsIn).reduce((s, e) => s + evBase(S, e), 0);
  const pay = evs.filter(isAnalyticsOut).reduce((s, e) => s + evBase(S, e), 0);
  const env = S.cats.filter(c => c.env > 0 && !c.arch).reduce((s, c) => s + c.env, 0);
  const leftDays = dim(NOWY, NOWM) - new Date().getDate() + 1;
  // Неоплаченные платежи до конца месяца, включая просроченные pending (они всё ещё должны быть оплачены).
  const monthEnd = mk + '-' + pad(dim(NOWY, NOWM));
  const unpaid = S.events.filter(e => e.date <= monthEnd && e.status === 'pending'
    && (isAnalyticsOut(e) || e.kind === 'debt' || (e.kind === 'repay' && e.dir === 'owe')))
    .reduce((s, e) => s + evBase(S, e), 0);
  const free = liquid(S) - unpaid - env * leftDays / dim(NOWY, NOWM);
  const burn = (pay + env) / dim(NOWY, NOWM);
  const obligations = pay + env;
  return {
    inc, pay, env, free,
    load: inc ? Math.round(obligations / inc * 100) : 0,
    save: inc ? Math.round((inc - obligations) / inc * 100) : 0,
    runway: burn > 0 ? Math.max(0, Math.round(free / burn)) : 999,
    liq: obligations > 0 ? (liquid(S) / obligations).toFixed(1) : '∞',
    worth: liquid(S) + goalsSum(S) - creditsBodyByn(S),
  };
}

// История за 6 месяцев (включая текущий) из реальных событий: прошлые месяцы — только paid,
// текущий — все запланированные (кроме skipped). Долги исключены.
export function monthlyRows(S: State) {
  const env = S.cats.filter(c => c.env > 0 && !c.arch).reduce((s, c) => s + c.env, 0);
  const rows: { m: string; inc: number; out: number; env: number }[] = [];
  const cur = NOWY + '-' + pad(NOWM + 1);
  for (let i = 5; i >= 0; i--) {
    const d = new Date(NOWY, NOWM - i, 1);
    const m = d.getFullYear() + '-' + pad(d.getMonth() + 1);
    const evs = S.events.filter(e => e.date.startsWith(m) && e.status !== 'skipped' && (m === cur || e.status === 'paid'));
    rows.push({
      m,
      inc: evs.filter(isAnalyticsIn).reduce((s, e) => s + evBase(S, e), 0),
      out: evs.filter(isAnalyticsOut).reduce((s, e) => s + evBase(S, e), 0),
      env,
    });
  }
  return rows;
}
// Оценка net worth по месяцам: от текущего значения назад по чистому потоку месяцев.
export function worthSeries(S: State, rows: { inc: number; out: number; env: number }[], worth: number) {
  const vals: number[] = new Array(rows.length);
  let w = worth;
  for (let i = rows.length - 1; i >= 0; i--) {
    vals[i] = w;
    w = w - (rows[i].inc - rows[i].out - rows[i].env);
  }
  return vals;
}
