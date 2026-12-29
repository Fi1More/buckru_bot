import type { Credit, CreditPayment, CreditScheduleKind, EventItem, State } from '../types';

/* Даты и деньги кредита: только целые копейки/центы, даты YYYY-MM-DD. */

const pad2 = (n: number) => String(n).padStart(2, '0');

export function dim(y: number, m0: number): number {
  return new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
}

export function dateParts(s: string): [number, number, number] {
  const [y, m, d] = s.split('-').map(Number);
  return [y, m, d];
}

export function isValidIsoDate(s: string): boolean {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = dateParts(s);
  // Тот же диапазон, что и в worker/validate.ts (isDate): 1970..2100.
  if (y < 1970 || y > 2100) return false;
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= dim(y, m - 1);
}

/** Прибавляет k месяцев к дате-якорю: 29–31 в коротком месяце сжимается к последнему дню. */
export function addMonthsClamped(anchor: string, k: number): string {
  const [y, m, d] = dateParts(anchor);
  const total = y * 12 + (m - 1) + k;
  const yy = Math.floor(total / 12);
  const mm = ((total % 12) + 12) % 12;
  const dd = Math.min(d, dim(yy, mm));
  return `${String(yy).padStart(4, '0')}-${pad2(mm + 1)}-${pad2(dd)}`;
}

export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = dateParts(a);
  const [by, bm, bd] = dateParts(b);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

/**
 * Даты месячного якоря (тот же кламп 29–31), которые строго раньше before.
 * Нужны для кредита, оформленного в прошлом: прошедшие месяцы пропускаются,
 * а оставшийся график стартует с ближайшей даты якоря.
 */
export function anchorDatesBefore(anchor: string, before: string): string[] {
  const out: string[] = [];
  if (!isValidIsoDate(anchor) || !isValidIsoDate(before)) return out;
  for (let k = 0; k < 2000; k++) {
    const d = addMonthsClamped(anchor, k);
    if (!isValidIsoDate(d)) break;
    if (d >= before) break;
    out.push(d);
  }
  return out;
}

/** Первая дата месячного якоря не раньше from (или null, если вышла за 2100). */
export function anchorFirstOnOrAfter(anchor: string, from: string): string | null {
  if (!isValidIsoDate(anchor) || !isValidIsoDate(from)) return null;
  for (let k = 0; k < 2000; k++) {
    const d = addMonthsClamped(anchor, k);
    if (!isValidIsoDate(d)) return null;
    if (d >= from) return d;
  }
  return null;
}

export interface ManualScheduleRow {
  date: string;
  amt: number;
}

/**
 * Индекс месяца на ежемесячной сетке от anchor (0..term-1), либо null.
 * Даты сетки считаются с тем же клампом 29–31, что и у аннуитета.
 */
export function manualMonthIndex(anchor: string, date: string, term: number): number | null {
  if (!isValidIsoDate(anchor) || !isValidIsoDate(date)) return null;
  if (!Number.isSafeInteger(term) || term < 1 || term > 360) return null;
  for (let k = 0; k < term; k++) {
    if (addMonthsClamped(anchor, k) === date) return k;
  }
  return null;
}

/** Оставляет только точки смены суммы: первая строка + строки, где сумма отличается от предыдущей. */
export function compressManualRows(rows: ManualScheduleRow[]): ManualScheduleRow[] {
  const sorted = rows
    .map((r, idx) => ({ r, idx }))
    .sort((a, b) => (a.r.date < b.r.date ? -1 : a.r.date > b.r.date ? 1 : a.idx - b.idx))
    .map(x => ({ date: x.r.date, amt: x.r.amt }));
  const out: ManualScheduleRow[] = [];
  for (const r of sorted) {
    if (!out.length || out[out.length - 1].amt !== r.amt) out.push({ date: r.date, amt: r.amt });
  }
  return out;
}

/**
 * Даты term оставшихся ежемесячных платежей от anchor начиная с месяца startMonth.
 * Даты из skipDates (оплаченные, включая досрочный будущий платёж) пропускаются
 * без расхода счётчика платежей — как в buildAnnuity/buildDifferentiated.
 */
export function manualDueDates(
  anchor: string,
  startMonth: number,
  term: number,
  skipDates: string[] = []
): string[] | null {
  if (!isValidIsoDate(anchor) || !Number.isSafeInteger(term) || term < 1 || term > 360) return null;
  if (!Number.isSafeInteger(startMonth) || startMonth < 0 || startMonth >= 360) return null;
  const skip = new Set(Array.isArray(skipDates) ? skipDates : []);
  const out: string[] = [];
  for (let k = startMonth; k < 360 && out.length < term; k++) {
    const d = addMonthsClamped(anchor, k);
    if (!isValidIsoDate(d)) return null;
    if (skip.has(d)) continue;
    out.push(d);
  }
  return out.length === term ? out : null;
}

/**
 * Разворачивает точки смены суммы в term ежемесячных платежей от anchor.
 * changes[0].date — первый платёж; остальные даты должны быть среди dueDates
 * (сетка anchor с пропуском оплаченных) и идти строго по возрастанию.
 */
export function expandManualChanges(
  anchor: string,
  term: number,
  changes: ManualScheduleRow[],
  startMonth = 0,
  skipDates: string[] = []
): ManualScheduleRow[] | null {
  if (!Array.isArray(changes) || !changes.length || changes.length > term) return null;
  for (const r of changes) {
    if (!r || !isValidIsoDate(r.date) || !Number.isSafeInteger(r.amt) || r.amt <= 0) return null;
  }
  const due = manualDueDates(anchor, startMonth, term, skipDates);
  if (!due || changes[0].date !== due[0]) return null;
  const pos = new Map<string, number>();
  due.forEach((d, i) => pos.set(d, i));
  let prev = -1;
  const points: { pos: number; amt: number }[] = [];
  for (const r of changes) {
    const p = pos.get(r.date);
    if (p === undefined || p <= prev) return null;
    prev = p;
    points.push({ pos: p, amt: r.amt });
  }
  const out: ManualScheduleRow[] = [];
  let ch = 0;
  let amt = points[0].amt;
  for (let i = 0; i < term; i++) {
    if (ch + 1 < points.length && points[ch + 1].pos === i) {
      ch++;
      amt = points[ch].amt;
    }
    out.push({ date: due[i], amt });
  }
  return out;
}

export interface BuiltSchedule {
  payments: CreditPayment[];
  /** Годовая ставка в процентах: договорная для annuity/diff, расчётная XIRR для manual. */
  ratePct?: number;
  rateKind?: 'contract' | 'calc';
}

/**
 * Годовой XIRR по фактическим датам: body (остаток сегодня) = Σ amt / (1+r)^(дни/365).
 * Возвращает годовую эффективную ставку в долях (0.2 = 20%) или null, если корня нет.
 */
export function xirrRate(body: number, rows: ManualScheduleRow[], valuationDate: string): number | null {
  if (!Number.isSafeInteger(body) || body <= 0) return null;
  if (!Array.isArray(rows) || !rows.length) return null;
  if (!isValidIsoDate(valuationDate)) return null;

  const flows: { t: number; amt: number }[] = [];
  let total = 0;
  for (const r of rows) {
    if (!r || !isValidIsoDate(r.date) || !Number.isSafeInteger(r.amt) || r.amt <= 0) return null;
    const days = daysBetween(valuationDate, r.date);
    if (days < 0) return null;
    flows.push({ t: days / 365, amt: r.amt });
    total += r.amt;
  }
  if (total < body) return null;

  const f = (r: number): number => {
    let pv = 0;
    const lp = Math.log1p(r);
    for (const c of flows) {
      pv += c.amt * Math.exp(-c.t * lp);
    }
    return pv - body;
  };

  const f0 = f(0);
  if (Math.abs(f0) < 1e-9) return 0;
  if (f0 < 0) return null;

  let hi = 1;
  let fhi = f(hi);
  let guard = 0;
  while (fhi > 0 && hi < 1e7 && guard++ < 80) {
    hi *= 2;
    fhi = f(hi);
  }
  if (!(fhi < 0)) {
    // Все платежи в дату оценки и их сумма больше остатка — ставка не определена.
    return null;
  }
  let lo = 0;
  for (let i = 0; i < 160; i++) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if (fm > 0) lo = mid;
    else hi = mid;
  }
  const r = (lo + hi) / 2;
  return Number.isFinite(r) && r >= 0 ? r : null;
}

export function buildAnnuity(
  body: number,
  ratePct: number,
  term: number,
  firstDate: string,
  skipDates: string[] = []
): CreditPayment[] | null {
  if (!Number.isSafeInteger(body) || body <= 0) return null;
  if (!Number.isFinite(ratePct) || ratePct < 0) return null;
  const n = Math.floor(term);
  if (!Number.isSafeInteger(n) || n < 1 || n > 360) return null;
  if (!isValidIsoDate(firstDate)) return null;
  if (body < n) return null;

  const i = ratePct / 100 / 12;
  let pay: number;
  if (i === 0) pay = Math.floor(body / n);
  else {
    const raw = (body * i) / (1 - Math.pow(1 + i, -n));
    pay = Math.round(raw);
  }
  if (!Number.isFinite(pay) || pay <= 0) return null;

  const skip = new Set(skipDates);
  const out: CreditPayment[] = [];
  let bal = body;
  let month = 0;
  for (let k = 0; k < n;) {
    // Даты уже оплаченных платежей не занимаем: досрочный платёж в середине
    // графика не должен давать дубль месяца и сдвигать последний платёж.
    const date = addMonthsClamped(firstDate, month++);
    if (!isValidIsoDate(date)) return null;
    if (skip.has(date)) continue;
    const interest = Math.round(bal * i);
    if (k === n - 1) {
      if (bal <= 0) return null;
      out.push({ date, amt: bal + interest, body: bal });
      bal = 0;
    } else {
      const principal = pay - interest;
      if (principal <= 0 || principal > bal) return null;
      out.push({ date, amt: principal + interest, body: principal });
      bal -= principal;
    }
    k++;
  }
  if (bal !== 0) return null;
  return out;
}

export function buildDifferentiated(
  body: number,
  ratePct: number,
  term: number,
  firstDate: string,
  skipDates: string[] = []
): CreditPayment[] | null {
  if (!Number.isSafeInteger(body) || body <= 0) return null;
  if (!Number.isFinite(ratePct) || ratePct < 0) return null;
  const n = Math.floor(term);
  if (!Number.isSafeInteger(n) || n < 1 || n > 360) return null;
  if (!isValidIsoDate(firstDate)) return null;
  if (body < n) return null;

  const i = ratePct / 100 / 12;
  const base = Math.floor(body / n);
  if (base <= 0) return null;

  const skip = new Set(skipDates);
  const out: CreditPayment[] = [];
  let bal = body;
  let month = 0;
  for (let k = 0; k < n;) {
    const date = addMonthsClamped(firstDate, month++);
    if (!isValidIsoDate(date)) return null;
    if (skip.has(date)) continue;
    const interest = Math.round(bal * i);
    const principal = k === n - 1 ? bal : base;
    out.push({ date, amt: principal + interest, body: principal });
    bal -= principal;
    k++;
  }
  if (bal !== 0) return null;
  return out;
}

export function buildManual(
  body: number,
  rows: ManualScheduleRow[],
  valuationDate: string
): BuiltSchedule | null {
  if (!Number.isSafeInteger(body) || body <= 0) return null;
  if (!Array.isArray(rows) || !rows.length || rows.length > 360) return null;
  if (!isValidIsoDate(valuationDate)) return null;
  const sorted = rows
    .map((r, idx) => ({ r, idx }))
    .sort((a, b) => (a.r.date < b.r.date ? -1 : a.r.date > b.r.date ? 1 : a.idx - b.idx))
    .map(x => x.r);
  for (const r of sorted) {
    if (!r || !isValidIsoDate(r.date) || r.date < valuationDate) return null;
    if (!Number.isSafeInteger(r.amt) || r.amt <= 0) return null;
  }
  const total = sorted.reduce((s, r) => s + r.amt, 0);
  if (total < body) return null;
  const rate = xirrRate(body, sorted, valuationDate);
  if (rate === null || !Number.isFinite(rate) || rate < 0) return null;
  const ratePct = Math.round(rate * 100 * 1e6) / 1e6;
  if (!Number.isFinite(ratePct) || ratePct > 100000) return null;

  const payments: CreditPayment[] = [];
  let balance = body;
  let prevDate = valuationDate;
  for (let i = 0; i < sorted.length; i++) {
    const row = sorted[i];
    const days = Math.max(0, daysBetween(prevDate, row.date));
    const growth = Math.pow(1 + rate, days / 365);
    const interest = Math.max(0, Math.round(balance * (growth - 1)));
    let principal: number;
    if (i === sorted.length - 1) {
      principal = balance;
      if (principal > row.amt) return null;
    } else {
      principal = row.amt - interest;
      if (principal < 0) principal = 0;
      if (principal > balance) principal = balance;
    }
    payments.push({ date: row.date, amt: row.amt, body: principal });
    balance -= principal;
    prevDate = row.date;
  }
  if (balance !== 0) return null;
  return { payments, ratePct, rateKind: 'calc' };
}

export function makeSchedule(
  kind: CreditScheduleKind,
  body: number,
  ratePct: number,
  term: number,
  firstDate: string,
  manual: ManualScheduleRow[] = [],
  valuationDate?: string,
  skipDates: string[] = []
): BuiltSchedule | null {
  if (kind === 'none') return { payments: [] };
  if (kind === 'manual') {
    return buildManual(body, manual, valuationDate || '');
  }
  const payments = kind === 'diff'
    ? buildDifferentiated(body, ratePct, term, firstDate, skipDates)
    : buildAnnuity(body, ratePct, term, firstDate, skipDates);
  if (!payments) return null;
  return { payments, ratePct, rateKind: 'contract' };
}

export const creditHasSchedule = (c: Credit): boolean =>
  c.kind !== 'none' && Array.isArray(c.payments) && c.payments.length > 0;

export const unpaidPayments = (c: Credit): CreditPayment[] =>
  (c.payments || []).filter(p => !p.paid);

export const paidPayments = (c: Credit): CreditPayment[] =>
  (c.payments || []).filter(p => p.paid);

/** Остаток к выплате по графику с процентами (только неоплаченные платежи). */
export const creditRemainingTotal = (c: Credit): number | null =>
  creditHasSchedule(c) ? unpaidPayments(c).reduce((s, p) => s + p.amt, 0) : null;

/** Проценты к выплате в будущем: неоплаченные платежи минус остаток тела. */
export const creditRemainingInterest = (c: Credit): number | null => {
  const total = creditRemainingTotal(c);
  return total === null ? null : total - c.body;
};

export const creditPaidBody = (c: Credit): number =>
  paidPayments(c).reduce((s, p) => s + p.body, 0);

/** Проценты, уже уплаченные в составе оплаченных платежей. */
export const creditPaidInterest = (c: Credit): number =>
  paidPayments(c).reduce((s, p) => s + Math.max(0, p.amt - p.body), 0);

/** Переплата по всему кредиту (уплаченные + предстоящие проценты); null — если графика нет. */
export const creditTotalOverpay = (c: Credit): number | null => {
  const rem = creditRemainingInterest(c);
  return rem === null ? null : Math.max(0, rem) + creditPaidInterest(c);
};

/** Переплата по оставшемуся графику (для совместимости с расчётами). */
export const creditOverpay = (c: Credit): number | null => creditRemainingInterest(c);

export const creditNextPayment = (c: Credit): CreditPayment | null => {
  const list = unpaidPayments(c).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return list[0] || null;
};

export const creditProgressPct = (c: Credit): number => {
  const paid = creditPaidBody(c);
  const initial = c.body + paid;
  if (initial <= 0) return 100;
  return Math.max(0, Math.min(100, Math.round(paid / initial * 100)));
};

/** Материализует платежи по кредитам в обычные события-расходы (kind='pay'), без переписывания финмодели. */
export const MAX_OPEN_CREDIT_EVENTS = 18;
export const MAX_OPEN_CREDIT_EVENTS_TOTAL = 150;
export const MAX_PAID_CREDIT_EVENTS = 60;
export const MAX_PAID_CREDIT_EVENTS_TOTAL = 180;
/** Общий предел событий в snapshot (должен совпадать с worker/validate.ts LIMITS.events). */
export const MAX_SNAPSHOT_EVENTS = 500;
/** Бюджет кредитных событий (открытые + оплаченная история), оставляем место обычным событиям. */
export const MAX_TOTAL_CREDIT_EVENTS = 240;

const evKey = (credit: string, ci: number) => `${credit}|${ci}`;

export function creditEventName(c: Credit): string {
  const extra = c.name ? ` «${c.name}»` : '';
  const full = `Кредит · ${c.bank}${extra}`;
  // Имя события ограничено 200 символами в worker/validate.ts.
  return full.length > 200 ? full.slice(0, 200) : full;
}

function newEventId(existing: Set<string>): string {
  for (let i = 0; i < 20; i++) {
    const id = Math.random().toString(36).slice(2, 10);
    if (id.length >= 6 && !existing.has(id)) {
      existing.add(id);
      return id;
    }
  }
  let id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  while (existing.has(id)) id += Math.random().toString(36).slice(2, 4);
  existing.add(id);
  return id;
}

/** Начало окна хранения оплаченной истории кредитов: 6 календарных месяцев (как аналитика). */
function creditHistoryCutoff(today: string): string {
  const [y, m] = dateParts(today);
  let total = y * 12 + (m - 1) - 5;
  if (total < 0) total = 0;
  const yy = Math.floor(total / 12);
  const mm = total - yy * 12;
  return `${String(yy).padStart(4, '0')}-${pad2(mm + 1)}-01`;
}

/**
 * Создаёт/дополняет события по графику кредитов в пределах горизонта, чистит старую
 * оплаченную историю кредитов (не трогая остальные события). Идемпотентна.
 * Лимиты (на кредит и общие) не дают кредитным событиям раздуть snapshot.events ≤ 500.
 */
export function ensureCreditEvents(S: State, today: string, horizonTo: string): void {
  // Битая ссылка на кредит/платёж (например, из старого локального кэша) не должна
  // оставлять событие «привязанным» к несуществующему графику: сохраняем сумму
  // и дату как обычное событие, снимая только ссылку.
  const creditsById = new Map<string, Credit>();
  if (Array.isArray(S.credits)) for (const c of S.credits) creditsById.set(c.id, c);
  for (const e of S.events) {
    if (!e.credit) continue;
    const c = creditsById.get(e.credit);
    const p = c && Array.isArray(c.payments) && Number.isInteger(e.ci)
      ? c.payments[e.ci as number]
      : null;
    if (!c || !p || !Number.isInteger(e.ci)) {
      delete e.credit; delete e.ci;
    }
  }
  if (!Array.isArray(S.credits) || !S.credits.length) return;

  // 1. Чистим только оплаченные события кредитов: вне 6-месячного окна или сверх лимитов.
  const cutoff = creditHistoryCutoff(today);
  const paid: EventItem[] = [];
  for (const e of S.events) {
    if (e.credit && e.status === 'paid') paid.push(e);
  }
  const drop = new Set<string>();
  const byCredit = new Map<string, EventItem[]>();
  for (const e of paid) {
    if (e.date < cutoff) { drop.add(e.id); continue; }
    const arr = byCredit.get(e.credit!) || [];
    arr.push(e);
    byCredit.set(e.credit!, arr);
  }
  const perCreditKeep = new Set<string>();
  for (const arr of byCredit.values()) {
    arr.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    for (const e of arr.slice(-MAX_PAID_CREDIT_EVENTS)) perCreditKeep.add(e.id);
  }
  for (const e of paid) {
    if (!perCreditKeep.has(e.id)) drop.add(e.id);
  }
  const candidates = paid.filter(e => perCreditKeep.has(e.id) && !drop.has(e.id));
  if (candidates.length > MAX_PAID_CREDIT_EVENTS_TOTAL) {
    candidates.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const keepGlobal = new Set(candidates.slice(-MAX_PAID_CREDIT_EVENTS_TOTAL).map(e => e.id));
    for (const e of candidates) if (!keepGlobal.has(e.id)) drop.add(e.id);
  }
  if (drop.size) S.events = S.events.filter(e => !drop.has(e.id));

  // 2. Бюджет под лимит snapshot.events ≤ 500: считаем все обычные события и
  //    обрезаем самую старую оплаченную историю кредитов, если она не помещается.
  const nonCredit = S.events.filter(e => !e.credit).length;
  const room = Math.min(MAX_TOTAL_CREDIT_EVENTS, Math.max(0, MAX_SNAPSHOT_EVENTS - nonCredit));
  const paidLeft = S.events.filter(e => e.credit && e.status === 'paid')
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const openLeftCount = S.events.filter(e => e.credit && e.status !== 'paid').length;
  const paidRoom = Math.max(0, room - openLeftCount);
  if (paidLeft.length > paidRoom) {
    const dropPaid = new Set(paidLeft.slice(0, paidLeft.length - paidRoom).map(e => e.id));
    if (dropPaid.size) S.events = S.events.filter(e => !dropPaid.has(e.id));
  }

  // 3. Бюджет открытых кредитных событий и чистка уже существующих.
  //    Если обычных событий стало больше или лимиты изменились, лишние открытые
  //    кредитные события (самые дальние по дате) убираем — ensureCreditEvents
  //    пересоздаст их, когда появится место/приблизится горизонт.
  const paidNow = S.events.filter(e => e.credit && e.status === 'paid').length;
  const openCap = Math.max(0, Math.min(MAX_OPEN_CREDIT_EVENTS_TOTAL, room - paidNow));
  const openCredit = S.events.filter(e => e.credit && e.status !== 'paid');
  const keepOpen = new Set<string>();
  const openByCredit = new Map<string, number>();
  let openTotal = 0;
  const openSorted = openCredit.slice().sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  for (const e of openSorted) {
    if (e.date > horizonTo) continue;
    const c = S.credits.find(x => x.id === e.credit);
    const p = c && Number.isInteger(e.ci) ? c.payments[e.ci as number] : null;
    if (!c || !p || p.paid) continue;
    const used = openByCredit.get(c.id) || 0;
    if (openTotal >= openCap || used >= MAX_OPEN_CREDIT_EVENTS) continue;
    keepOpen.add(e.id);
    openByCredit.set(c.id, used + 1);
    openTotal++;
  }
  if (keepOpen.size !== openCredit.length) {
    const dropOpen = new Set(openCredit.filter(e => !keepOpen.has(e.id)).map(e => e.id));
    S.events = S.events.filter(e => !dropOpen.has(e.id));
  }

  // Уже существующие открытые кредитные события занимают бюджет.
  const existing = new Set(S.events.map(e => e.id));
  const have = new Set<string>();
  for (const e of S.events) {
    if (e.credit && Number.isInteger(e.ci)) have.add(evKey(e.credit, e.ci as number));
  }

  // 4. Собираем все будущие неоплаченные платежи в пределах горизонта и сортируем по дате:
  //    при нехватке бюджета важнее ближайшие платежи по всем кредитам.
  const entries: { c: Credit; ci: number; p: CreditPayment }[] = [];
  for (const c of S.credits) {
    if (!c.payments || !c.payments.length) continue;
    for (let i = 0; i < c.payments.length; i++) {
      const p = c.payments[i];
      if (p.paid) continue;
      if (p.date > horizonTo) continue;
      entries.push({ c, ci: i, p });
    }
  }
  entries.sort((a, b) => {
    if (a.p.date !== b.p.date) return a.p.date < b.p.date ? -1 : 1;
    if (a.c.id !== b.c.id) return a.c.id < b.c.id ? -1 : 1;
    return a.ci - b.ci;
  });

  for (const { c, ci, p } of entries) {
    const key = evKey(c.id, ci);
    if (have.has(key)) continue;
    if (openTotal >= openCap) break;
    const used = openByCredit.get(c.id) || 0;
    if (used >= MAX_OPEN_CREDIT_EVENTS) continue;
    have.add(key);
    openTotal++;
    openByCredit.set(c.id, used + 1);
    S.events.push({
      id: newEventId(existing),
      sch: null,
      kind: 'pay',
      name: creditEventName(c),
      cat: c.cat || 'c19',
      acc: c.acc,
      amt: p.amt,
      cur: c.cur,
      date: p.date,
      status: 'pending',
      paidAt: null,
      note: c.note || '',
      credit: c.id,
      ci,
    });
  }
}

/** Нормализует старые долги в обычные расходы/доходы, не пересчитывая балансы. */
export function migrateLegacyEvents(events: unknown): { events: EventItem[]; changed: boolean } {
  if (!Array.isArray(events)) return { events: [], changed: false };
  let changed = false;
  const out: EventItem[] = [];
  for (const raw of events) {
    if (!raw || typeof raw !== 'object') continue;
    const e = { ...(raw as EventItem & { debt?: string; dir?: string }) };
    const isLegacy = e.kind === 'debt' || e.kind === 'debtin' || e.kind === 'repay' || !!e.debt;
    if (isLegacy) {
      changed = true;
      if (e.kind === 'debt') e.kind = 'exp';
      else if (e.kind === 'debtin') e.kind = 'income';
      else if (e.kind === 'repay') e.kind = e.dir === 'owed' ? 'income' : 'exp';
      else e.kind = e.dir === 'owed' ? 'income' : 'exp';
      delete e.debt;
      delete e.dir;
    }
    out.push(e);
  }
  return { events: out, changed };
}
