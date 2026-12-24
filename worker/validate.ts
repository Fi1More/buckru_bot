// Runtime-валидация snapshot перед записью в D1.
// Лимиты согласованы со структурой фронтенд-стора (src/types.ts) и не меняют формат snapshot.

export const SNAPSHOT_MAX_BYTES = 256 * 1024;

const LIMITS = {
  accounts: 100,
  cats: 200,
  sch: 200,
  events: 500,
  debts: 100,
  credits: 100,
  creditPayments: 360,
  hist: 120,
  ex: 500,
  debtHist: 100,
} as const;

// 10 млрд в копейках — разумный потолок для личных финансов.
const MAX_AMT = 1_000_000_000_000;
const MIN_AMT = -MAX_AMT;
const MAX_ID = 64;
const MAX_NAME = 200;
const MAX_NOTE = 1000;
const MAX_ICON = 32;
const MAX_COLOR = 32;
const MAX_Q = 200;

const CURRENCIES = new Set(['BYN', 'USD', 'RUB']);
const ACCOUNT_TYPES = new Set(['card', 'cash', 'goal']);
const CAT_KINDS = new Set(['exp', 'inc']);
const SCH_KINDS = new Set(['pay', 'inc']);
const EVENT_KINDS = new Set(['pay', 'inc', 'exp', 'income', 'trf', 'debt', 'debtin', 'repay']);
const EVENT_STATUSES = new Set(['pending', 'paid', 'skipped']);
const DEBT_DIRS = new Set(['owe', 'owed']);
const DIRECTIONS = new Set(['owe', 'owed']);
const CREDIT_KINDS = new Set(['annuity', 'diff', 'manual', 'none']);
const CREDIT_RATE_KINDS = new Set(['contract', 'calc']);
const CREDIT_MAX_RATE_PCT = 100000;
const VIEWS = new Set(['cal', 'list']);
const RR_TYPES = new Set(['m', 'o', 'y', 'n']);

type Obj = Record<string, unknown>;
export type ValidationResult = { ok: true; value: Obj } | { ok: false; error: string };

const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const isStr = (v: unknown, max: number, min = 0): v is string =>
  typeof v === 'string' && v.length >= min && v.length <= max;
const isId = (v: unknown): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= MAX_ID && /^[A-Za-z0-9_-]+$/.test(v);
const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isCur = (v: unknown): v is string => typeof v === 'string' && CURRENCIES.has(v);
const isRate = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0.0001 && v <= 1000;

function isDate(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const y = Number(v.slice(0, 4));
  const m = Number(v.slice(5, 7));
  const d = Number(v.slice(8, 10));
  if (y < 1970 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function isMonth(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}$/.test(v)) return false;
  const y = Number(v.slice(0, 4));
  const m = Number(v.slice(5, 7));
  return y >= 1970 && y <= 2100 && m >= 1 && m <= 12;
}

function isTime(v: unknown): v is string {
  return typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
}

function checkUnique(ids: string[], field: string): string | null {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) return `${field}: duplicate id`;
    seen.add(id);
  }
  return null;
}

export function validateSnapshot(input: unknown): ValidationResult {
  const fail = (error: string): ValidationResult => ({ ok: false, error });
  if (!isObj(input)) return fail('snapshot: object required');

  const requiredArrays = ['accounts', 'cats', 'sch', 'events', 'hist'] as const;
  for (const k of requiredArrays) {
    if (!Array.isArray(input[k])) return fail(`snapshot.${k}: array required`);
  }
  if (input.debts !== undefined && input.debts !== null && !Array.isArray(input.debts)) {
    return fail('snapshot.debts: array required');
  }
  if (input.credits !== undefined && input.credits !== null && !Array.isArray(input.credits)) {
    return fail('snapshot.credits: array required');
  }
  if (!isObj(input.settings)) return fail('snapshot.settings: object required');
  if (!isObj(input.rates)) return fail('snapshot.rates: object required');
  if (!isObj(input.ui)) return fail('snapshot.ui: object required');

  const accounts = input.accounts as unknown[];
  const cats = input.cats as unknown[];
  const sch = input.sch as unknown[];
  const events = input.events as unknown[];
  // Легаси-снапшоты могут не содержать debts/credits — оба поля опциональны.
  const debts = (input.debts ?? []) as unknown[];
  const credits = (input.credits ?? []) as unknown[];
  const hist = input.hist as unknown[];

  if (accounts.length > LIMITS.accounts) return fail('snapshot.accounts: too many items');
  if (cats.length > LIMITS.cats) return fail('snapshot.cats: too many items');
  if (sch.length > LIMITS.sch) return fail('snapshot.sch: too many items');
  if (events.length > LIMITS.events) return fail('snapshot.events: too many items');
  if (debts.length > LIMITS.debts) return fail('snapshot.debts: too many items');
  if (credits.length > LIMITS.credits) return fail('snapshot.credits: too many items');
  if (hist.length > LIMITS.hist) return fail('snapshot.hist: too many items');

  // ---------- accounts ----------
  const accountIds = new Set<string>();
  const accountIdList: string[] = [];
  for (let i = 0; i < accounts.length; i++) {
    const a = accounts[i];
    const p = `accounts[${i}]`;
    if (!isObj(a)) return fail(`${p}: object required`);
    if (!isId(a.id)) return fail(`${p}.id: invalid id`);
    accountIds.add(a.id);
    accountIdList.push(a.id);
    if (!isStr(a.name, MAX_NAME)) return fail(`${p}.name: invalid string`);
    if (!isStr(a.icon, MAX_ICON)) return fail(`${p}.icon: invalid string`);
    if (!isCur(a.cur)) return fail(`${p}.cur: invalid currency`);
    if (typeof a.type !== 'string' || !ACCOUNT_TYPES.has(a.type)) return fail(`${p}.type: invalid account type`);
    if (!isInt(a.bal, MIN_AMT, MAX_AMT)) return fail(`${p}.bal: invalid amount`);
    if (a.target !== undefined && a.target !== null && !isInt(a.target, 0, MAX_AMT)) {
      return fail(`${p}.target: invalid amount`);
    }
    if (!isBool(a.arch)) return fail(`${p}.arch: boolean required`);
  }
  const dupAcc = checkUnique(accountIdList, 'accounts');
  if (dupAcc) return fail(dupAcc);

  // ---------- categories ----------
  const catIds = new Set<string>();
  const catIdList: string[] = [];
  for (let i = 0; i < cats.length; i++) {
    const c = cats[i];
    const p = `cats[${i}]`;
    if (!isObj(c)) return fail(`${p}: object required`);
    if (!isId(c.id)) return fail(`${p}.id: invalid id`);
    catIds.add(c.id);
    catIdList.push(c.id);
    if (!isStr(c.name, MAX_NAME)) return fail(`${p}.name: invalid string`);
    if (!isStr(c.icon, MAX_ICON)) return fail(`${p}.icon: invalid string`);
    if (typeof c.kind !== 'string' || !CAT_KINDS.has(c.kind)) return fail(`${p}.kind: invalid kind`);
    if (!isStr(c.color, MAX_COLOR)) return fail(`${p}.color: invalid string`);
    if (!isInt(c.env, 0, MAX_AMT)) return fail(`${p}.env: invalid amount`);
    if (!isBool(c.arch)) return fail(`${p}.arch: boolean required`);
  }
  const dupCat = checkUnique(catIdList, 'cats');
  if (dupCat) return fail(dupCat);

  // ---------- debts (до events, т.к. events ссылаются на debt_id) ----------
  const debtIds = new Set<string>();
  const debtIdList: string[] = [];
  for (let i = 0; i < debts.length; i++) {
    const d = debts[i];
    const p = `debts[${i}]`;
    if (!isObj(d)) return fail(`${p}: object required`);
    if (!isId(d.id)) return fail(`${p}.id: invalid id`);
    debtIds.add(d.id);
    debtIdList.push(d.id);
    if (typeof d.dir !== 'string' || !DEBT_DIRS.has(d.dir)) return fail(`${p}.dir: invalid direction`);
    if (!isStr(d.person, MAX_NAME)) return fail(`${p}.person: invalid string`);
    if (!isInt(d.amt, 1, MAX_AMT)) return fail(`${p}.amt: invalid amount`);
    if (!isInt(d.rem, 0, MAX_AMT)) return fail(`${p}.rem: invalid amount`);
    if (d.rem > d.amt) return fail(`${p}.rem: greater than amount`);
    if (!isCur(d.cur)) return fail(`${p}.cur: invalid currency`);
    if (!isDate(d.due)) return fail(`${p}.due: invalid date`);
    if (d.note !== null && !isStr(d.note, MAX_NOTE)) return fail(`${p}.note: invalid string`);
    if (!Array.isArray(d.hist)) return fail(`${p}.hist: array required`);
    if (d.hist.length > LIMITS.debtHist) return fail(`${p}.hist: too many items`);
    for (let j = 0; j < d.hist.length; j++) {
      const h = d.hist[j];
      const hp = `${p}.hist[${j}]`;
      if (!isObj(h)) return fail(`${hp}: object required`);
      if (!isDate(h.date)) return fail(`${hp}.date: invalid date`);
      if (!isInt(h.amt, 1, MAX_AMT)) return fail(`${hp}.amt: invalid amount`);
    }
  }
  const dupDebt = checkUnique(debtIdList, 'debts');
  if (dupDebt) return fail(dupDebt);

  // ---------- credits (до events, т.к. события-платежи ссылаются на credit/ci) ----------
  const creditIds = new Set<string>();
  const creditIdList: string[] = [];
  const creditPaymentCount = new Map<string, number>();
  for (let i = 0; i < credits.length; i++) {
    const c = credits[i];
    const p = `credits[${i}]`;
    if (!isObj(c)) return fail(`${p}: object required`);
    if (!isId(c.id)) return fail(`${p}.id: invalid id`);
    creditIds.add(c.id);
    creditIdList.push(c.id);
    if (!isStr(c.bank, MAX_NAME, 1)) return fail(`${p}.bank: invalid string`);
    if (!isStr(c.name, MAX_NAME)) return fail(`${p}.name: invalid string`);
    if (!isCur(c.cur)) return fail(`${p}.cur: invalid currency`);
    if (typeof c.acc !== 'string' || !accountIds.has(c.acc)) return fail(`${p}.acc: unknown account`);
    if (typeof c.cat !== 'string' || !catIds.has(c.cat)) return fail(`${p}.cat: unknown category`);
    if (c.amount !== undefined && c.amount !== null && !isInt(c.amount, 1, MAX_AMT)) {
      return fail(`${p}.amount: invalid amount`);
    }
    if (!isInt(c.body, 0, MAX_AMT)) return fail(`${p}.body: invalid amount`);
    if (c.amount !== undefined && c.amount !== null && c.body > c.amount) {
      return fail(`${p}.body: greater than amount`);
    }
    if (c.ratePct !== undefined && c.ratePct !== null) {
      if (
        typeof c.ratePct !== 'number' ||
        !Number.isFinite(c.ratePct) ||
        c.ratePct < 0 ||
        c.ratePct > CREDIT_MAX_RATE_PCT
      ) {
        return fail(`${p}.ratePct: invalid rate`);
      }
    }
    if (c.rateKind !== undefined && (typeof c.rateKind !== 'string' || !CREDIT_RATE_KINDS.has(c.rateKind))) {
      return fail(`${p}.rateKind: invalid rate kind`);
    }
    if (typeof c.kind !== 'string' || !CREDIT_KINDS.has(c.kind)) return fail(`${p}.kind: invalid schedule kind`);
    if (!isDate(c.firstDate)) return fail(`${p}.firstDate: invalid date`);
    if (c.term !== undefined && c.term !== null && !isInt(c.term, 1, 360)) return fail(`${p}.term: invalid term`);
    if (c.note !== undefined && c.note !== null && !isStr(c.note, MAX_NOTE)) return fail(`${p}.note: invalid string`);
    if (!Array.isArray(c.payments)) return fail(`${p}.payments: array required`);
    if (c.payments.length > LIMITS.creditPayments) return fail(`${p}.payments: too many items`);
    for (let j = 0; j < c.payments.length; j++) {
      const pay = c.payments[j];
      const pp = `${p}.payments[${j}]`;
      if (!isObj(pay)) return fail(`${pp}: object required`);
      if (!isDate(pay.date)) return fail(`${pp}.date: invalid date`);
      if (!isInt(pay.amt, 1, MAX_AMT)) return fail(`${pp}.amt: invalid amount`);
      if (!isInt(pay.body, 0, MAX_AMT)) return fail(`${pp}.body: invalid amount`);
      if (pay.body > pay.amt) return fail(`${pp}.body: greater than amount`);
      if (pay.paid !== undefined && !isBool(pay.paid)) return fail(`${pp}.paid: boolean required`);
    }
    creditPaymentCount.set(c.id, c.payments.length);
  }
  const dupCredit = checkUnique(creditIdList, 'credits');
  if (dupCredit) return fail(dupCredit);

  // ---------- schedules ----------
  const schIds = new Set<string>();
  const schIdList: string[] = [];
  for (let i = 0; i < sch.length; i++) {
    const s = sch[i];
    const p = `sch[${i}]`;
    if (!isObj(s)) return fail(`${p}: object required`);
    if (!isId(s.id)) return fail(`${p}.id: invalid id`);
    schIds.add(s.id);
    schIdList.push(s.id);
    if (typeof s.kind !== 'string' || !SCH_KINDS.has(s.kind)) return fail(`${p}.kind: invalid kind`);
    if (!isStr(s.name, MAX_NAME)) return fail(`${p}.name: invalid string`);
    // Ссылки должны существовать внутри принимаемого snapshot (т.е. принадлежать этому пользователю).
    if (typeof s.cat !== 'string' || !catIds.has(s.cat)) return fail(`${p}.cat: unknown category`);
    if (typeof s.acc !== 'string' || !accountIds.has(s.acc)) return fail(`${p}.acc: unknown account`);
    if (!isInt(s.amt, 1, MAX_AMT)) return fail(`${p}.amt: invalid amount`);
    if (!isCur(s.cur)) return fail(`${p}.cur: invalid currency`);
    if (!isBool(s.paused)) return fail(`${p}.paused: boolean required`);
    if (s.overdue !== undefined && !isBool(s.overdue)) return fail(`${p}.overdue: boolean required`);
    if (s.ex !== undefined) {
      if (!Array.isArray(s.ex)) return fail(`${p}.ex: array required`);
      if (s.ex.length > LIMITS.ex) return fail(`${p}.ex: too many items`);
      for (let j = 0; j < s.ex.length; j++) {
        if (!isDate(s.ex[j])) return fail(`${p}.ex[${j}]: invalid date`);
      }
    }
    const rr = s.rr;
    if (!isObj(rr)) return fail(`${p}.rr: object required`);
    if (typeof rr.t !== 'string' || !RR_TYPES.has(rr.t)) return fail(`${p}.rr.t: invalid repeat type`);
    if (rr.t === 'o') {
      if (!isDate(rr.d)) return fail(`${p}.rr.d: invalid date`);
    } else if (rr.t === 'y') {
      if (!isInt(rr.m, 0, 11)) return fail(`${p}.rr.m: invalid month`);
      if (!isInt(rr.d, 1, 31)) return fail(`${p}.rr.d: invalid day`);
    } else if (rr.t === 'n') {
      if (!isInt(rr.n, 1, 120)) return fail(`${p}.rr.n: invalid interval`);
      if (!isInt(rr.d, 1, 31)) return fail(`${p}.rr.d: invalid day`);
      if (!isDate(rr.a)) return fail(`${p}.rr.a: invalid date`);
    } else {
      if (!isInt(rr.d, 1, 31)) return fail(`${p}.rr.d: invalid day`);
    }
  }
  const dupSch = checkUnique(schIdList, 'sch');
  if (dupSch) return fail(dupSch);

  // ---------- events ----------
  const eventIds = new Set<string>();
  const eventIdList: string[] = [];
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    const p = `events[${i}]`;
    if (!isObj(e)) return fail(`${p}: object required`);
    if (!isId(e.id)) return fail(`${p}.id: invalid id`);
    eventIds.add(e.id);
    eventIdList.push(e.id);
    if (e.sch !== null && e.sch !== undefined) {
      if (typeof e.sch !== 'string' || !schIds.has(e.sch)) return fail(`${p}.sch: unknown schedule`);
    }
    if (typeof e.kind !== 'string' || !EVENT_KINDS.has(e.kind)) return fail(`${p}.kind: invalid kind`);
    if (!isStr(e.name, MAX_NAME)) return fail(`${p}.name: invalid string`);
    if (e.cat !== null && e.cat !== undefined) {
      if (typeof e.cat !== 'string' || !catIds.has(e.cat)) return fail(`${p}.cat: unknown category`);
    }
    if (typeof e.acc !== 'string' || !accountIds.has(e.acc)) return fail(`${p}.acc: unknown account`);
    if (e.to !== null && e.to !== undefined) {
      if (typeof e.to !== 'string' || !accountIds.has(e.to)) return fail(`${p}.to: unknown account`);
      if (e.to === e.acc) return fail(`${p}.to: same as account`);
    }
    if (e.kind === 'trf' && (typeof e.to !== 'string' || !accountIds.has(e.to))) {
      return fail(`${p}.to: transfer requires target account`);
    }
    if (e.dir !== undefined && (typeof e.dir !== 'string' || !DIRECTIONS.has(e.dir))) {
      return fail(`${p}.dir: invalid direction`);
    }
    if (e.debt !== null && e.debt !== undefined) {
      if (typeof e.debt !== 'string' || !debtIds.has(e.debt)) return fail(`${p}.debt: unknown debt`);
    }
    if (e.credit !== null && e.credit !== undefined) {
      if (typeof e.credit !== 'string' || !creditIds.has(e.credit)) return fail(`${p}.credit: unknown credit`);
      if (!isInt(e.ci, 0, LIMITS.creditPayments - 1)) return fail(`${p}.ci: invalid payment index`);
      if ((e.ci as number) >= (creditPaymentCount.get(e.credit) || 0)) {
        return fail(`${p}.ci: invalid payment index`);
      }
    } else if (e.ci !== null && e.ci !== undefined) {
      return fail(`${p}.ci: credit required`);
    }
    if (!isInt(e.amt, 1, MAX_AMT)) return fail(`${p}.amt: invalid amount`);
    if (!isCur(e.cur)) return fail(`${p}.cur: invalid currency`);
    if (!isDate(e.date)) return fail(`${p}.date: invalid date`);
    if (typeof e.status !== 'string' || !EVENT_STATUSES.has(e.status)) return fail(`${p}.status: invalid status`);
    if (e.paidAt !== null && e.paidAt !== undefined && !isDate(e.paidAt)) {
      return fail(`${p}.paidAt: invalid date`);
    }
    if (e.note !== undefined && e.note !== null && !isStr(e.note, MAX_NOTE)) return fail(`${p}.note: invalid string`);
  }
  const dupEvent = checkUnique(eventIdList, 'events');
  if (dupEvent) return fail(dupEvent);

  // ---------- settings ----------
  // Совместимость с легаси-снапшотами: недостающие поля получают дефолты стора,
  // старые push_time/calendar нормализуются, чтобы синк не блокировался навсегда.
  const st = input.settings;
  const base = st.base === undefined ? 'BYN' : st.base;
  if (!isCur(base)) return fail('settings.base: invalid currency');
  const rawPush = st.push !== undefined ? st.push : st.push_time;
  const push = rawPush === undefined || rawPush === '' ? '09:00' : rawPush;
  if (!isTime(push)) return fail('settings.push: invalid time');
  const early = st.early === undefined ? true : st.early;
  if (!isBool(early)) return fail('settings.early: boolean required');
  const rawView = st.view === undefined ? 'cal' : st.view;
  const view = rawView === 'calendar' ? 'cal' : rawView;
  if (typeof view !== 'string' || !VIEWS.has(view)) return fail('settings.view: invalid view');
  const buffer = st.buffer === undefined ? 0 : st.buffer;
  if (!isInt(buffer, 0, MAX_AMT)) return fail('settings.buffer: invalid amount');
  const privacy = st.privacy === undefined ? false : st.privacy;
  if (!isBool(privacy)) return fail('settings.privacy: boolean required');
  const sound = st.sound === undefined ? true : st.sound;
  if (!isBool(sound)) return fail('settings.sound: boolean required');
  const spread = st.spread === undefined ? 20 : st.spread;
  if (!isInt(spread, 0, 100)) return fail('settings.spread: invalid spread');
  const settings: Obj = {
    base,
    push,
    early,
    view,
    buffer,
    privacy,
    sound,
    spread,
  };

  // ---------- rates ----------
  const rates = input.rates;
  if (rates.BYN !== 1) return fail('rates.BYN: must be 1');
  if (!isRate(rates.USD)) return fail('rates.USD: invalid rate');
  if (!isRate(rates.RUB)) return fail('rates.RUB: invalid rate');

  // ---------- meta ----------
  if (!isStr(input.rateUp, 32)) return fail('rateUp: invalid string');
  if (input.rateUp !== '' && !isDate(input.rateUp)) return fail('rateUp: invalid date');
  if (!isInt(input.queue, 0, 1_000_000)) return fail('queue: invalid number');

  // ---------- hist ----------
  for (let i = 0; i < hist.length; i++) {
    const h = hist[i];
    const p = `hist[${i}]`;
    if (!isObj(h)) return fail(`${p}: object required`);
    if (!isMonth(h.m)) return fail(`${p}.m: invalid month`);
    if (!isInt(h.inc, 0, MAX_AMT)) return fail(`${p}.inc: invalid amount`);
    if (!isInt(h.out, 0, MAX_AMT)) return fail(`${p}.out: invalid amount`);
    if (!isInt(h.env, 0, MAX_AMT)) return fail(`${p}.env: invalid amount`);
    if (!isInt(h.worth, MIN_AMT, MAX_AMT)) return fail(`${p}.worth: invalid amount`);
  }

  // ---------- ui ----------
  const ui = input.ui;
  if (!isStr(ui.filter, 32)) return fail('ui.filter: invalid string');
  if (!isStr(ui.q, MAX_Q)) return fail('ui.q: invalid string');
  if (!isStr(ui.sort, 32)) return fail('ui.sort: invalid string');
  for (const k of ['lastAcc', 'lastCat'] as const) {
    const v = ui[k];
    if (v !== undefined && v !== null && !isId(v)) return fail(`ui.${k}: invalid id`);
  }

  // Возвращаем только известные поля верхнего уровня snapshot; вложенные
  // массивы/объекты прошли проверку по обязательным полям и типам.
  const value: Obj = {
    settings,
    accounts,
    cats,
    sch,
    events,
    rates,
    rateUp: input.rateUp,
    hist,
    queue: input.queue,
    ui,
  };
  // debts/credits — опциональные поля: старые снапшоты без них проходят как раньше
  // и не получают лишних полей при чтении. Новый клиент всегда шлёт credits.
  if (input.credits !== undefined && input.credits !== null) value.credits = credits;
  if (input.debts !== undefined && input.debts !== null) value.debts = debts;
  return { ok: true, value };
}
