// ── Финансовая модель Buckly (см. SPEC «Финансовая модель») ──────────────
// Все суммы — целые копейки. Детерминированный дневной кэш-флоу + Монте-Карло
// с seed-RNG для стабильности между рендерами.

import type { Snapshot, Currency } from './types';

export interface DayPoint {
  date: string; // YYYY-MM-DD
  p10: number; // копейки
  p50: number;
  p90: number;
  income: number; // доходы дня (детерм.)
  expense: number; // платежи дня (детерм.)
}

export interface ForecastResult {
  points: DayPoint[];
  minDay: DayPoint | null;
  minMedian: number;
  probNegative: number; // P(минимум < 0)
  probBelowBuffer: number; // P(минимум < подушка)
  freeMoney: number; // свободные деньги сейчас, копейки в BYN
  liquidTotal: number; // ликвидные балансы, BYN
}

// ── Даты ────────────────────────────────────────────────
export const parseDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const fmtDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (s: string, n: number) => {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return fmtDate(d);
};
export const daysInMonth = (year: number, month0: number) => new Date(year, month0 + 1, 0).getDate();
export const isOverdue = (status: string, date: string, today: string) => status === 'pending' && date < today;

// ── Конвертация валют ───────────────────────────────────
export function toByn(amountMinor: number, currency: Currency, snap: Snapshot): number {
  if (currency === 'BYN') return amountMinor;
  const r = snap.rates.find((x) => x.currency === currency);
  return Math.round(amountMinor * (r ? r.rate_to_byn : 1));
}
export function convert(amountMinor: number, from: Currency, to: Currency, snap: Snapshot): number {
  if (from === to) return amountMinor;
  const byn = toByn(amountMinor, from, snap);
  if (to === 'BYN') return byn;
  const r = snap.rates.find((x) => x.currency === to);
  return Math.round(byn / (r ? r.rate_to_byn : 1));
}

/** Ликвидные счета (не goal, не архив) → BYN копейки */
export function liquidTotal(snap: Snapshot): number {
  return snap.accounts
    .filter((a) => !a.archived && a.type !== 'goal')
    .reduce((s, a) => s + toByn(a.balance, a.currency, snap), 0);
}

/** События, которые ещё НЕ учтены в балансах (pending из будущего/просрочка).
 *  Paid-события уже в балансах — в прогноз не входят (по SPEC). */
export function pendingEvents(snap: Snapshot, from: string, to: string) {
  return snap.events.filter(
    (e) => e.status === 'pending' && e.date >= from && e.date <= to && e.kind !== 'transfer',
  );
}

/** Свободные деньги = ликвидные − неоплаченные платежи до конца месяца − остаток конвертов месяца */
export function freeMoney(snap: Snapshot): number {
  const today = snap.today;
  const t = parseDate(today);
  const endMonth = fmtDate(new Date(t.getFullYear(), t.getMonth() + 1, 0));
  const liq = liquidTotal(snap);
  const pendOut = pendingEvents(snap, today, endMonth)
    .filter((e) => e.kind === 'payment' || e.kind === 'oneoff_exp')
    .reduce((s, e) => s + toByn(e.amount, e.currency, snap), 0);
  const pendIn = pendingEvents(snap, today, endMonth)
    .filter((e) => e.kind === 'income' || e.kind === 'oneoff_inc')
    .reduce((s, e) => s + toByn(e.amount, e.currency, snap), 0);
  // остаток конвертов: план × доля оставшихся дней
  const daysLeft = (parseDate(endMonth).getTime() - parseDate(today).getTime()) / 86400000 + 1;
  const dim = daysInMonth(t.getFullYear(), t.getMonth());
  const envRemain = snap.categories
    .filter((c) => !c.archived && c.kind === 'expense' && c.envelope_monthly > 0)
    .reduce((s, c) => s + (c.envelope_monthly * daysLeft) / dim, 0);
  return Math.round(liq + pendIn - pendOut - envRemain);
}

// ── Seed RNG (mulberry32) + нормальное распределение ───
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (rand: () => number) => {
  // Box-Muller
  let u = 0;
  let v = 0;
  while (u === 0) u = rand();
  while (v === 0) v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

// ── Прогноз: детерминированный кэш-флоу + коридор MC ───
export function forecast(snap: Snapshot, horizonDays = 45, runs = 600): ForecastResult {
  const today = snap.today;
  const start = addDays(today, 1); // прогноз со следующего дня (сегодняшний баланс — точка отсчёта)
  const evs = pendingEvents(snap, start, addDays(today, horizonDays));
  const liq = liquidTotal(snap);

  // Дневная норма конвертов (BYN копейки)
  const t0 = parseDate(today);
  const dim = daysInMonth(t0.getFullYear(), t0.getMonth());
  const dailyEnvelope =
    snap.categories
      .filter((c) => !c.archived && c.kind === 'expense' && c.envelope_monthly > 0)
      .reduce((s, c) => s + c.envelope_monthly, 0) / dim;

  // Карта день -> потоки
  const dayIncome = new Map<string, number>();
  const dayExpense = new Map<string, number>();
  for (const e of evs) {
    const v = toByn(e.amount, e.currency, snap);
    if (e.kind === 'income' || e.kind === 'oneoff_inc') {
      dayIncome.set(e.date, (dayIncome.get(e.date) ?? 0) + v);
    } else if (e.kind === 'payment' || e.kind === 'oneoff_exp') {
      dayExpense.set(e.date, (dayExpense.get(e.date) ?? 0) + v);
    }
    // debt_repay тоже списывает деньги:
    if (e.kind === 'debt_repay') dayExpense.set(e.date, (dayExpense.get(e.date) ?? 0) + v);
  }

  const spreadPct = Math.min(50, Math.max(5, snap.settings.mc_spread)) / 100;
  const dates: string[] = [];
  for (let i = 0; i <= horizonDays; i++) dates.push(addDays(today, i));

  // Позиционный массив детерминированных дельт
  const detDelta = dates.map((d, i) => {
    if (i === 0) return 0;
    return (dayIncome.get(d) ?? 0) - (dayExpense.get(d) ?? 0) - dailyEnvelope;
  });

  const rand = rng(hashSeed(today + '|' + snap.settings.user_id));
  const n = dates.length;
  const tracks: number[][] = [];
  for (let r = 0; r < runs; r++) {
    const track = new Array<number>(n);
    let bal = liq;
    track[0] = bal;
    for (let i = 1; i < n; i++) {
      // разброс только на переменную часть (конверты), truncated >= 0
      const noisyEnv = Math.max(0, dailyEnvelope * (1 + spreadPct * gauss(rand)));
      const inc = dayIncome.get(dates[i]) ?? 0;
      const exp = (dayExpense.get(dates[i]) ?? 0) - dailyEnvelope + noisyEnv;
      bal = bal + inc - exp;
      track[i] = bal;
    }
    tracks.push(track);
  }

  const points: DayPoint[] = dates.map((d, i) => {
    const vals = tracks.map((tr) => tr[i]).sort((a, b) => a - b);
    const q = (p: number) => vals[Math.min(vals.length - 1, Math.floor(p * vals.length))];
    return {
      date: d,
      p10: q(0.1),
      p50: q(0.5),
      p90: q(0.9),
      income: dayIncome.get(d) ?? 0,
      expense: dayExpense.get(d) ?? 0,
    };
  });

  let minIdx = 0;
  for (let i = 1; i < n; i++) if (points[i].p50 < points[minIdx].p50) minIdx = i;

  const buffer = snap.settings.safety_buffer;
  let negCount = 0;
  let bufCount = 0;
  for (const tr of tracks) {
    let mn = Infinity;
    for (let i = 1; i < n; i++) mn = Math.min(mn, tr[i]);
    if (mn < 0) negCount++;
    if (mn < buffer) bufCount++;
  }

  void detDelta;
  return {
    points,
    minDay: points[minIdx],
    minMedian: points[minIdx].p50,
    probNegative: negCount / runs,
    probBelowBuffer: bufCount / runs,
    freeMoney: freeMoney(snap),
    liquidTotal: liq,
  };
}

function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ── Метрики аналитики ───────────────────────────────────
export interface Metrics {
  loadPct: number; // нагрузка = (платежи+конверты)/доход %
  savingsRate: number; // %
  runwayDays: number; // свободные / дневной burn
  liquidityMonths: number; // ликвид / мес. обязательства
  netWorthByn: number; // активы+копилки+мне должны−я должен
}

export function monthlyMetrics(snap: Snapshot): Metrics {
  const t = parseDate(snap.today);
  const first = fmtDate(new Date(t.getFullYear(), t.getMonth(), 1));
  const last = fmtDate(new Date(t.getFullYear(), t.getMonth() + 1, 0));
  const inMonth = pendingEvents(snap, first, last);
  const incomes = inMonth
    .filter((e) => e.kind === 'income' || e.kind === 'oneoff_inc')
    .reduce((s, e) => s + toByn(e.amount, e.currency, snap), 0);
  const payments = inMonth
    .filter((e) => e.kind === 'payment' || e.kind === 'oneoff_exp' || e.kind === 'debt_repay')
    .reduce((s, e) => s + toByn(e.amount, e.currency, snap), 0);
  const envelopes = snap.categories
    .filter((c) => !c.archived && c.kind === 'expense')
    .reduce((s, c) => s + c.envelope_monthly, 0);
  const out = payments + envelopes;
  const dailyBurn = out / daysInMonth(t.getFullYear(), t.getMonth());
  const free = freeMoney(snap);
  const assets = snap.accounts
    .filter((a) => !a.archived)
    .reduce((s, a) => s + toByn(a.balance, a.currency, snap), 0);
  const owed = snap.debts
    .filter((d) => d.direction === 'owed' && d.remaining > 0)
    .reduce((s, d) => s + toByn(d.remaining, d.currency, snap), 0);
  const owe = snap.debts
    .filter((d) => d.direction === 'owe' && d.remaining > 0)
    .reduce((s, d) => s + toByn(d.remaining, d.currency, snap), 0);
  return {
    loadPct: incomes > 0 ? (out / incomes) * 100 : 0,
    savingsRate: incomes > 0 ? ((incomes - out) / incomes) * 100 : 0,
    runwayDays: dailyBurn > 0 ? free / dailyBurn : Infinity,
    liquidityMonths: out > 0 ? assets / out : Infinity,
    netWorthByn: assets + owed - owe,
  };
}
