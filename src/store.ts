import { useSyncExternalStore } from 'react';
import type { State, Draft, EventItem, Currency, AccountType, Credit, CreditInput, CreditPayment } from './types';
import { seed } from './lib/demoData';
import { TODAY, addD, ensure, regenFuture, effect, conv, acc } from './lib/finance';
import { ensureCreditEvents, migrateLegacyEvents, makeSchedule, isValidIsoDate, anchorDatesBefore, addMonthsClamped, manualMonthIndex, compressManualRows, expandManualChanges, manualDueDates } from './lib/credit';
import { playCoin, haptic } from './lib/feedback';
import { initSync, markDirty } from './lib/api'; // СИНК

// v3: пустой старт. Старые ключи (с демо-данными) удаляем навсегда.
const LS = 'buckru_v3';
const LEGACY_KEYS = ['buckly_react_v1', 'buckru_v1', 'buckru_v2', 'buckly_v1'];

const listeners = new Set<() => void>();
let lastUndo: string | null = null;
let toastId = 1;

function persistable(S: State) {
  const { settings, accounts, cats, sch, events, credits, rates, rateUp, hist, queue, ui } = S;
  return { settings, accounts, cats, sch, events, credits, rates, rateUp, hist, queue, ui };
}
// Undo восстанавливает только доменные данные; настройки/UI, изменённые после действия, не откатываются.
function domainSnap(S: State): string {
  const { accounts, cats, sch, events, credits, rates, rateUp, hist, queue } = S;
  return JSON.stringify({ accounts, cats, sch, events, credits, rates, rateUp, hist, queue });
}

function fresh(): State {
  const s = seed();
  s.accounts = [];
  s.sch = [];
  s.events = [];
  s.credits = [];
  s.hist = [];
  s.queue = 0;
  s.settings.buffer = 0;
  s.cats.forEach(c => { c.env = 0; });
  s.tab = 'home';
  s.sheets = [];
  s.toasts = [];
  return s;
}

function load(): State | null {
  try {
    LEGACY_KEYS.forEach(k => localStorage.removeItem(k));
    const r = localStorage.getItem(LS);
    if (!r) return null;
    const p = JSON.parse(r) as Partial<State> | null;
    if (!p || typeof p !== 'object') return null;
    const b = fresh();
    const arr = <T,>(v: unknown, d: T[]): T[] => Array.isArray(v) ? v as T[] : d;
    const obj = <T extends object>(v: unknown, d: T): T => (v && typeof v === 'object' ? { ...d, ...(v as Partial<T>) } : d);
    const events = migrateLegacyEvents(arr(p.events, b.events)).events;
    return {
      settings: obj(p.settings, b.settings),
      ui: obj(p.ui, b.ui),
      rates: obj(p.rates, b.rates),
      accounts: arr(p.accounts, b.accounts),
      cats: arr(p.cats, b.cats),
      sch: arr(p.sch, b.sch),
      events,
      credits: arr(p.credits, b.credits),
      rateUp: typeof p.rateUp === 'string' ? p.rateUp : b.rateUp,
      hist: arr(p.hist, b.hist),
      queue: typeof p.queue === 'number' ? p.queue : 0,
      tab: 'home', sheets: [], toasts: [],
    } as State;
  } catch { return null; }
}

let state: State = load() || fresh();
ensure(state, addD(TODAY, -40), addD(TODAY, 150));
ensureCreditEvents(state, TODAY, addD(TODAY, 150));
if (typeof window !== 'undefined') { try { persist(); } catch {} }

function persist() { try { localStorage.setItem(LS, JSON.stringify(persistable(state))); } catch {} }
function notify() { listeners.forEach(l => l()); }

export function useStore(): State {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => state);
}
export function get(): State { return state; }

export function update(fn: (s: State) => void, undoable = false, sync = true) {
  if (undoable) lastUndo = domainSnap(state);
  fn(state);
  // UI-only обновления (поиск, шторки, тосты) не проходят полный пересчёт
  // кредитных событий; доменные мутации (sync=true) — проходят и уходят на сервер.
  if (sync) {
    ensureCreditEvents(state, TODAY, addD(TODAY, 150));
    markDirty(); // СИНК: изменения домена уезжают на сервер (дебаунс внутри)
  }
  state = { ...state };
  persist(); notify();
}

export function toast(msg: string, undoable = false) {
  const snap = undoable && lastUndo ? lastUndo : null;
  if (undoable) lastUndo = null;
  update(s => {
    // Отменить можно только последнее действие: старые кнопки «Отменить» убираем.
    const keep = snap ? s.toasts.filter(t => !t.undo) : s.toasts;
    s.toasts = [...keep, { id: toastId++, msg, undo: !!snap, snap: snap || undefined }];
  }, false, false);
  const id = toastId - 1;
  setTimeout(() => update(s => { s.toasts = s.toasts.filter(t => t.id !== id); }, false, false), 4200);
}

export function undo(id?: number) {
  const t = id != null ? state.toasts.find(x => x.id === id) : null;
  const raw = (t ? t.snap : lastUndo) || null;
  if (!raw) return;
  const data = JSON.parse(raw);
  lastUndo = null;
  update(s => { Object.assign(s, data); s.sheets = []; s.toasts = []; });
  toast('Отменено');
}

/* sheets */
export const pushSheet = (kind: string, data: any = {}) => update(s => { s.sheets = [...s.sheets, { kind, data }]; }, false, false);
export const replaceSheet = (kind: string, data: any = {}) => update(s => { if (s.sheets.length) s.sheets = [...s.sheets.slice(0, -1), { kind, data }]; else s.sheets = [{ kind, data }]; }, false, false);
export const closeSheet = () => update(s => { s.sheets = s.sheets.slice(0, -1); }, false, false);
export const closeAll = () => update(s => { s.sheets = []; }, false, false);
export const setTab = (t: string) => update(s => { s.tab = t; }, false, false);
export const setUi = (p: Partial<State['ui']>) => update(s => { s.ui = { ...s.ui, ...p }; }, false, false);
export const setSetting = (k: keyof State['settings'], v: any) => update(s => { (s.settings as any)[k] = v; });

/* domain */
function requireAccount(): boolean {
  if (state.accounts.some(a => !a.arch && a.type !== 'goal')) return true;
  pushSheet('accForm', { id: null });
  toast('Сначала добавь счёт: карту или наличные');
  return false;
}

const defaultCat = (s: State, type: string) => {
  const inc = type === 'inc' || type === 'income';
  return s.cats.find(c => c.id === (inc ? 'c27' : 'c19'))?.id
    || s.cats.find(c => c.kind === (inc ? 'inc' : 'exp'))?.id
    || (inc ? 'c27' : 'c19');
};

export function pay(id: string) {
  const e = state.events.find(x => x.id === id); if (!e || e.status === 'paid') return;
  update(s => {
    const ev = s.events.find(x => x.id === id)!;
    effect(s, ev, 1); ev.status = 'paid'; ev.paidAt = TODAY;
    // Платёж по кредиту уменьшает остаток основного долга только на свою долю тела.
    if (ev.credit && Number.isInteger(ev.ci)) {
      const c = s.credits.find(x => x.id === ev.credit);
      const p = c?.payments[ev.ci as number];
      if (c && p && !p.paid) {
        p.paid = true;
        c.body = Math.max(0, c.body - Math.min(p.body, c.body));
      }
    }
    if (!navigator.onLine) s.queue++;
  }, true);
  if (state.settings.sound) playCoin();
  haptic('success');
  toast('Оплачено: ' + e.name, true);
}

export function skip(id: string) {
  const cur = state.events.find(x => x.id === id);
  if (cur?.credit) { toast('Платёж кредита можно только оплатить или изменить график'); return; }
  update(s => { const e = s.events.find(x => x.id === id); if (e) e.status = 'skipped'; }, true);
  haptic('light');
  closeAll(); toast('Пропущено в этом месяце', true);
}

export function pause(sid: string) {
  const cur = state.sch.find(x => x.id === sid);
  if (!cur || cur.dead) return;
  update(s => { const sc = s.sch.find(x => x.id === sid); if (!sc || sc.dead) return; sc.paused = !sc.paused; if (sc.paused) regenFuture(s, sid); else ensure(s, TODAY, addD(TODAY, 150)); }, true);
  haptic('light');
  closeAll(); toast('Серия ' + (state.sch.find(x => x.id === sid)?.paused ? 'на паузе' : 'возобновлена'), true);
}

export function delEvent(id: string) {
  const cur = state.events.find(x => x.id === id);
  if (cur?.credit) { toast('Платёж кредита меняется в разделе «Кредиты»'); return; }
  update(s => {
    const e = s.events.find(x => x.id === id); if (!e || e.credit) return;
    const sid = e.sch;
    s.events = s.events.filter(x => x.id !== id);
    if (sid) {
      const sc = s.sch.find(x => x.id === sid);
      if (sc) {
        if (!sc.dead) {
          // Удалённое вхождение активной серии запоминаем, чтобы ensure не воскресил его при следующем пересчёте.
          sc.ex = sc.ex || [];
          if (!sc.ex.includes(e.date)) sc.ex.push(e.date);
        } else if (!s.events.some(x => x.sch === sid)) {
          // Оплаченная история удалённой серии закончилась — tombstone больше не нужен.
          s.sch = s.sch.filter(x => x.id !== sid);
        }
      }
    }
  }, true);
  haptic('warning');
  closeAll(); toast('Удалено', true);
}

// Удаление серии: гасим расписание и удаляем все неоплаченные вхождения. Оплаченная история и балансы не трогаются.
// Если на историю ссылаются оплаченные события, расписание остаётся tombstone (dead, paused) — иначе snapshot-валидатор
// отвергнет dangling e.sch. Tombstone пропускается ensure(), в UI строка показывает «серия удалена».
export function delSeries(sid: string) {
  if (!sid) return;
  const hasWork = state.sch.some(sc => sc.id === sid && !sc.dead) || state.events.some(e => e.sch === sid && e.status !== 'paid');
  if (!hasWork) return;
  let removed = 0;
  update(s => {
    const hasPaidRefs = s.events.some(e => e.sch === sid && e.status === 'paid');
    const keep: EventItem[] = [];
    for (const e of s.events) {
      if (e.sch === sid && e.status !== 'paid') { removed++; continue; }
      keep.push(e);
    }
    s.events = keep;
    if (hasPaidRefs) {
      const sc = s.sch.find(x => x.id === sid);
      if (sc) { sc.dead = true; sc.paused = true; sc.ex = []; }
    } else {
      s.sch = s.sch.filter(sc => sc.id !== sid);
    }
  }, true);
  haptic('warning');
  closeAll();
  toast(removed > 0 ? 'Серия удалена · ' + removed + ' платежей' : 'Серия удалена', true);
}

export function saveDraft(d: Draft, scope: 'this' | 'future' | null) {
  if (!requireAccount()) return;
  let ok = false, reason = 'Проверь счёт и сумму';
  update(s => {
    const validAcc = d.acc ? s.accounts.find(a => a.id === d.acc && !a.arch && a.cur === d.cur && (d.type === 'trf' || a.type !== 'goal')) : null;
    const sameCur = s.accounts.find(a => !a.arch && a.type !== 'goal' && a.cur === d.cur);
    const accId = validAcc?.id || sameCur?.id;
    if (!accId) {
      if (!sameCur) reason = 'Нет счёта в ' + d.cur + ' — добавь его или выбери другую валюту';
      return;
    }
    if (d.type === 'trf' && (!d.to || d.to === accId || !s.accounts.some(a => a.id === d.to && !a.arch))) { reason = 'Выбери другой счёт для перевода'; return; }
    const catId = d.cat || defaultCat(s, d.type);
    const name = d.name || (d.type === 'trf' ? 'Перевод' : (s.cats.find(c => c.id === catId)?.name || 'Операция'));
    if (['exp', 'income', 'pay', 'inc'].includes(d.type)) { s.ui.lastAcc = accId; s.ui.lastCat = catId; }
    if (d.editing) {
      const ev = s.events.find(x => x.id === d.editing); if (!ev) return;
      const scFuture = scope === 'future' && ev.sch ? s.sch.find(x => x.id === ev.sch) : null;
      if (scFuture && !scFuture.dead) {
        const kind = d.type === 'pay' || d.type === 'inc' ? d.type : scFuture.kind;
        const day = +d.date.slice(8, 10) || 1;
        const rr = d.repeat === 'o' ? { t: 'o' as const, d: d.date }
          : d.repeat === 'y' ? { t: 'y' as const, m: +d.date.slice(5, 7) - 1, d: day }
          : d.repeat === 'n' ? { t: 'n' as const, n: Math.max(2, d.n), d: day, a: d.date }
          : { t: 'm' as const, d: day };
        const rrChanged = JSON.stringify(scFuture.rr) !== JSON.stringify(rr);
        Object.assign(scFuture, { kind, name, amt: d.amt, cur: d.cur, cat: catId, acc: accId, rr });
        if (rrChanged) scFuture.ex = [];
        // Просроченное pending-вхождение не попадает под regenFuture — обновляем его отдельно.
        if (ev.date < TODAY && ev.status === 'pending') Object.assign(ev, { kind: kind === 'pay' ? 'pay' : 'inc', name, amt: d.amt, cur: d.cur, cat: catId, acc: accId, note: d.note });
        regenFuture(s, scFuture.id);
        ok = true; return;
      }
      if (ev.status === 'paid') effect(s, ev, -1);
      // Перенос даты вхождения активной серии: старую дату помечаем исключённой, иначе ensure() воскресит дубль.
      if (ev.sch && ev.date !== d.date) {
        const sc = s.sch.find(x => x.id === ev.sch);
        if (sc && !sc.dead) { sc.ex = sc.ex || []; if (!sc.ex.includes(ev.date)) sc.ex.push(ev.date); }
      }
      Object.assign(ev, { name, amt: d.amt, cur: d.cur, cat: catId, acc: accId, date: d.date, note: d.note });
      if (ev.kind === 'trf') ev.to = d.to || undefined;
      if (ev.status === 'paid') effect(s, ev, 1);
      ok = true; return;
    }
    const uid = Math.random().toString(36).slice(2, 10);
    if (d.type === 'pay' || d.type === 'inc') {
      if (d.repeat === 'o') {
        const e: EventItem = { id: uid, sch: null, kind: d.type, name, cat: catId, acc: accId, amt: d.amt, cur: d.cur, date: d.date, status: d.date <= TODAY ? 'paid' : 'pending', paidAt: d.date <= TODAY ? TODAY : null, note: d.note };
        s.events.push(e); if (e.status === 'paid') effect(s, e, 1);
      } else {
        const rr = d.repeat === 'm' ? { t: 'm' as const, d: +d.date.slice(8, 10) } : d.repeat === 'y' ? { t: 'y' as const, m: +d.date.slice(5, 7) - 1, d: +d.date.slice(8, 10) } : { t: 'n' as const, n: Math.max(2, d.n), d: +d.date.slice(8, 10), a: d.date };
        s.sch.push({ id: uid, kind: d.type, name, cat: catId, acc: accId, amt: d.amt, cur: d.cur, rr, paused: false });
        ensure(s, TODAY, addD(TODAY, 150));
      }
    } else if (d.type === 'exp' || d.type === 'income') {
      const e: EventItem = { id: uid, sch: null, kind: d.type, name, cat: catId, acc: accId, amt: d.amt, cur: d.cur, date: d.date, status: d.date <= TODAY ? 'paid' : 'pending', paidAt: d.date <= TODAY ? TODAY : null, note: d.note };
      s.events.push(e); if (e.status === 'paid') effect(s, e, 1);
    } else if (d.type === 'trf') {
      const e: EventItem = { id: uid, sch: null, kind: 'trf', name, cat: catId, acc: accId, to: d.to || undefined, amt: d.amt, cur: d.cur, date: d.date, status: d.date <= TODAY ? 'paid' : 'pending', paidAt: d.date <= TODAY ? TODAY : null, note: d.note };
      s.events.push(e); if (e.status === 'paid') effect(s, e, 1);
    }
    ok = true;
  }, true);
  if (!ok) { toast(reason); return; }
  haptic('success');
  closeAll(); toast('Сохранено', true);
}

export function goalDep(id: string, cents: number) {
  const g0 = acc(state, id);
  if (!g0) return;
  let moved = false;
  update(s => {
    const g = acc(s, id); if (!g) return;
    const srcs = s.accounts.filter(a => !a.arch && a.type !== 'goal' && a.id !== g.id);
    const from = srcs.find(a => a.cur === g.cur) || srcs[0];
    if (!from) return;
    const debit = from.cur === g.cur ? cents : Math.round(conv(s, cents, g.cur, from.cur));
    const e: EventItem = { id: Math.random().toString(36).slice(2, 10), sch: null, kind: 'trf', name: 'В копилку ' + g.name, cat: 'c19', acc: from.id, to: g.id, amt: debit, cur: from.cur, date: TODAY, status: 'paid', paidAt: TODAY, note: '' };
    s.events.push(e); effect(s, e, 1); moved = true;
  }, true);
  if (!moved) { toast('Нужен счёт, с которого переводить'); return; }
  if (state.settings.sound) playCoin();
  haptic('success');
  closeAll(); toast('Закинуто в копилку', true);
}

export function saveCredit(input: CreditInput) {
  const bank = (input.bank || '').trim().slice(0, 200);
  const name = (input.name || '').trim().slice(0, 200);
  if (!bank) { toast('Укажи банк'); return; }
  if (!['BYN', 'USD', 'RUB'].includes(input.cur)) { toast('Неизвестная валюта'); return; }
  const acc = state.accounts.find(a => a.id === input.acc && !a.arch && a.cur === input.cur && a.type !== 'goal');
  if (!acc) { toast('Нужен счёт в ' + input.cur + ' — добавь карту или наличные'); return; }
  const catId = state.cats.some(c => c.id === input.cat && !c.arch && c.kind === 'exp') ? input.cat : defaultCat(state, 'exp');
  const MAX_AMT = 1_000_000_000_000; // как в worker/validate.ts: 10 млрд BYN в копейках
  const kindSet = ['annuity', 'diff', 'manual', 'none'];
  if (!kindSet.includes(input.kind)) { toast('Неизвестный тип графика'); return; }
  const existingBefore = input.id ? state.credits.find(c => c.id === input.id) || null : null;
  if (existingBefore && existingBefore.cur !== input.cur && (
    existingBefore.payments.some(p => p.paid)
    || state.events.some(e => e.credit === existingBefore.id && e.status === 'paid')
  )) {
    toast('Нельзя сменить валюту кредита после оплат'); return;
  }
  const existingUnpaidBefore = existingBefore ? existingBefore.payments.filter(p => !p.paid) : [];
  const paidBefore = existingBefore ? existingBefore.payments.length - existingUnpaidBefore.length : 0;
  const closedBefore = !!existingBefore && existingBefore.body === 0
    && existingUnpaidBefore.every(p => p.body === 0);
  if (closedBefore) {
    if (!Number.isSafeInteger(input.body) || input.body !== 0) {
      toast('Кредит уже погашен — остаток основного долга 0'); return;
    }
  } else if (!Number.isSafeInteger(input.body) || input.body <= 0 || input.body > MAX_AMT) {
    toast('Остаток основного долга должен быть больше нуля'); return;
  }
  if (input.amount !== undefined && input.amount !== null) {
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0 || input.amount > MAX_AMT) { toast('Общая сумма долга должна быть больше нуля'); return; }
  }

  const id = input.id || newId();
  const note = (input.note || '').trim().slice(0, 1000);

  // Полностью погашенный кредит: график и история остаются как есть, меняем только реквизиты.
  if (closedBefore) {
    if (input.kind !== existingBefore!.kind) { toast('Кредит погашен — график изменить нельзя'); return; }
    update(s => {
      const idx = s.credits.findIndex(c => c.id === id);
      if (idx < 0) return;
      const prev = s.credits[idx];
      // Открытые платежи (например, проценты после погашения тела) пересоздаст
      // ensureCreditEvents уже с новыми счётом/категорией/названием; оплаченные не трогаем.
      s.events = s.events.filter(e => !(e.credit === id && e.status !== 'paid'));
      const next: Credit = {
        ...prev,
        bank, name, cur: input.cur, acc: acc.id, cat: catId, note,
        payments: prev.payments.map(p => ({ ...p })),
      };
      if (input.amount !== undefined && input.amount !== null) next.amount = input.amount;
      else delete next.amount;
      s.credits[idx] = next;
    }, true);
    haptic('success');
    closeAll(); toast('Кредит обновлён', true);
    return;
  }

  const manualRows = input.kind === 'manual' && Array.isArray(input.manual)
    ? input.manual.map(r => ({ date: r.date, amt: r.amt }))
    : [];
  const rate = input.ratePct;
  const rateOk = typeof rate === 'number' && Number.isFinite(rate) && rate >= 0 && rate <= 1000;
  const rowCmp = (a: { date: string; amt: number }, b: { date: string; amt: number }) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : a.amt - b.amt;

  // «Изменить → Сохранить» без правок графика не должен пересобирать платежи:
  // иначе просроченный платёж или досрочно оплаченный будущий платёж меняют график.
  let unchanged = false;
  if (existingBefore && input.kind === existingBefore.kind && input.body === existingBefore.body) {
    if (input.kind === 'annuity' || input.kind === 'diff') {
      // Якорь графика — исходная дата первого платежа: от неё считаются 29–31 числа
      // с клампом к концу короткого месяца, и только с ней совпадают skipDates оплаченных.
      unchanged = rateOk && rate === existingBefore.ratePct
        && input.term === existingUnpaidBefore.length
        && input.firstDate === existingBefore.firstDate;
    } else if (input.kind === 'manual') {
      const a = compressManualRows(existingUnpaidBefore);
      const b = manualRows.slice().sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
      unchanged = typeof input.term === 'number' && input.term === existingUnpaidBefore.length
        && a.length > 0 && a.length === b.length
        && a.every((r, i) => r.date === b[i].date && r.amt === b[i].amt);
    } else if (input.kind === 'none') {
      unchanged = input.firstDate === existingBefore.firstDate;
    }
  }

  let built: ReturnType<typeof makeSchedule> | null = null;
  let firstDate = input.firstDate;
  if (!unchanged) {
    if (input.kind === 'none') {
      if (!isValidIsoDate(input.firstDate)) { toast('Укажи корректную дату платежа'); return; }
      built = { payments: [] };
    } else if (input.kind === 'manual') {
      if (!manualRows.length) { toast('Добавь хотя бы один платёж в график'); return; }
      const term = input.term;
      if (typeof term !== 'number' || !Number.isSafeInteger(term) || term < 1 || term > 360) {
        toast('Срок — от 1 до 360 месяцев'); return;
      }
      if (paidBefore + term > 360) { toast('С учётом оплаченных платежей срок не может превышать 360 месяцев'); return; }
      for (let i = 0; i < manualRows.length; i++) {
        const r = manualRows[i];
        if (!isValidIsoDate(r.date)) { toast(`Платёж №${i + 1}: проверь дату (1970–2100)`); return; }
        if (!Number.isSafeInteger(r.amt) || r.amt <= 0) { toast(`Платёж №${i + 1}: сумма должна быть больше нуля`); return; }
        if (r.date < TODAY) { toast(`Платёж №${i + 1}: дата не может быть в прошлом — перенеси его`); return; }
      }
      const indexed = manualRows.map((r, idx) => ({ ...r, idx }))
        .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.idx - b.idx));
      for (let i = 1; i < indexed.length; i++) {
        if (indexed[i].date === indexed[i - 1].date) {
          toast(`Платёж №${indexed[i].idx + 1}: дата уже указана`); return;
        }
      }
      let anchor = indexed[0].date;
      let startMonth = 0;
      const paidDates = existingBefore ? existingBefore.payments.filter(p => p.paid).map(p => p.date) : [];
      // Для существующего своего графика сохраняем исходный якорь (важно для 29–31 чисел):
      // первая оставшаяся строка может быть уже сдвинутой датой после списания клампа.
      if (existingBefore && existingBefore.kind === 'manual'
        && isValidIsoDate(existingBefore.firstDate) && existingBefore.firstDate <= anchor) {
        for (let k = 0; k < 360; k++) {
          const d = addMonthsClamped(existingBefore.firstDate, k);
          if (!isValidIsoDate(d)) break;
          if (d === anchor) { anchor = existingBefore.firstDate; startMonth = k; break; }
          if (d > anchor) break;
        }
      }
      if (startMonth + term > 360) {
        toast('Срок с учётом уже прошедших месяцев не может превышать 360'); return;
      }
      const dueDates = manualDueDates(anchor, startMonth, term, paidDates);
      if (!dueDates) {
        toast('Срок с учётом уже прошедших/оплаченных месяцев не может превышать 360'); return;
      }
      for (let i = 0; i < indexed.length; i++) {
        const r = indexed[i];
        if (!dueDates.includes(r.date)) {
          if (paidDates.includes(r.date)) {
            toast(`Платёж №${r.idx + 1}: эта дата уже оплачена — укажи другую`);
          } else if (r.date > dueDates[dueDates.length - 1]) {
            toast(`Платёж №${r.idx + 1}: дата позже окончания срока (${term} мес.)`);
          } else {
            const nearest = dueDates.find(d => d >= r.date) || null;
            toast(`Платёж №${r.idx + 1}: дата должна быть на ежемесячной сетке от ${anchor}${nearest ? ` (например, ${nearest})` : ''}`);
          }
          return;
        }
      }
      const expanded = expandManualChanges(anchor, term, indexed.map(r => ({ date: r.date, amt: r.amt })), startMonth, paidDates);
      if (!expanded) { toast('Не удалось развернуть график — проверь даты, суммы и срок'); return; }
      const total = expanded.reduce((sum, r) => sum + r.amt, 0);
      if (!Number.isSafeInteger(total) || total > MAX_AMT) { toast('Слишком большая сумма графика'); return; }
      if (total < input.body) { toast('Сумма платежей меньше остатка основного долга'); return; }
      built = makeSchedule('manual', input.body, 0, 0, anchor, expanded, TODAY);
      if (!built) { toast('Не удалось посчитать ставку по графику — проверь даты, суммы и остаток'); return; }
      firstDate = anchor;
    } else {
      if (!isValidIsoDate(input.firstDate)) { toast('Дата первого платежа должна быть в диапазоне 1970–2100'); return; }
      // Новый кредит может стартовать в прошлом (часть платежей уже внесена).
      // Для существующего в прошлом допустим только исходный якорь или дата его неоплаченного платежа.
      const pastAllowed = !existingBefore || (
        input.firstDate === existingBefore.firstDate
        || existingUnpaidBefore.some(p => p.date === input.firstDate)
      );
      if (input.firstDate < TODAY && !pastAllowed) { toast('Дата первого платежа не может быть в прошлом'); return; }
      if (existingBefore && paidBefore > 0 && input.firstDate !== existingBefore.firstDate) {
        toast('В кредите уже есть оплаченные платежи — дата первого платежа закреплена'); return;
      }
      if (!rateOk) { toast('Укажи годовую ставку от 0 до 1000%'); return; }
      const term = input.term;
      if (typeof term !== 'number' || !Number.isSafeInteger(term) || term < 1 || term > 360) {
        toast('Срок — от 1 до 360 месяцев'); return;
      }
      if (paidBefore + term > 360) { toast('С учётом оплаченных платежей срок не может превышать 360 месяцев'); return; }
      const paidDates = existingBefore ? existingBefore.payments.filter(p => p.paid).map(p => p.date) : [];
      let prefixSkip: string[] = [];
      if (existingBefore) {
        // Сохраняем ранее пропущенный префикс: даты якоря до первого платежа графика.
        // Если платежей ещё не было (например, был режим «без графика»), а якорь в прошлом,
        // пропускаем прошедшие месяцы так же, как для нового кредита.
        const earliest = existingBefore.payments.reduce<string | null>(
          (m, p) => (m === null || p.date < m ? p.date : m), null
        );
        if (earliest) prefixSkip = anchorDatesBefore(input.firstDate, earliest);
        else if (input.firstDate < TODAY) prefixSkip = anchorDatesBefore(input.firstDate, TODAY);
      } else {
        // Кредит оформлен в прошлом: уже прошедшие месяцы считаем внесёнными,
        // график из оставшегося тела и числа платежей стартует с ближайшей даты якоря.
        prefixSkip = anchorDatesBefore(input.firstDate, TODAY);
      }
      const skipDates = Array.from(new Set([...paidDates, ...prefixSkip]));
      built = makeSchedule(input.kind, input.body, rate as number, term, input.firstDate, [], TODAY, skipDates);
      if (!built) { toast('Не удалось построить график — проверь сумму, ставку, срок и дату'); return; }
    }
    if (built.payments.some(p => !isValidIsoDate(p.date))) {
      toast('Даты графика выходят за допустимый диапазон (до 2100 года)'); return;
    }
    if (built.payments.some(p => !Number.isSafeInteger(p.amt) || !Number.isSafeInteger(p.body)
      || p.amt <= 0 || p.amt > MAX_AMT || p.body < 0 || p.body > p.amt)) {
      toast('Не удалось построить график — проверь сумму и параметры'); return;
    }
  }

  update(s => {
    const existing = s.credits.find(c => c.id === id) || null;
    if (existing && unchanged) {
      // График не менялся: сохраняем неоплаченные платежи (включая просроченные),
      // обновляем реквизиты; открытые события пересоздаст ensureCreditEvents.
      s.events = s.events.filter(e => !(e.credit === id && e.status !== 'paid'));
      const next: Credit = {
        ...existing,
        bank, name, cur: input.cur, acc: acc.id, cat: catId, note,
        payments: existing.payments.map(p => ({ ...p })),
      };
      if (input.amount !== undefined && input.amount !== null) next.amount = input.amount;
      else delete next.amount;
      const idx = s.credits.findIndex(c => c.id === id);
      if (idx >= 0) s.credits[idx] = next;
      return;
    }
    let paidPrefix: CreditPayment[] = [];
    if (existing) {
      const oldPaid = existing.payments
        .map((p, idx) => ({ p, idx }))
        .filter(x => x.p.paid);
      const oldToNew = new Map<number, number>();
      oldPaid.forEach((x, newIdx) => oldToNew.set(x.idx, newIdx));
      for (const e of s.events) {
        if (e.credit !== id || e.status !== 'paid') continue;
        if (typeof e.ci === 'number' && oldToNew.has(e.ci)) e.ci = oldToNew.get(e.ci)!;
        else { delete e.credit; delete e.ci; }
      }
      // Старые неоплаченные вхождения графика убираем — новые создаст ensureCreditEvents.
      s.events = s.events.filter(e => !(e.credit === id && e.status !== 'paid'));
      paidPrefix = oldPaid.map(x => ({ ...x.p, paid: true }));
    }

    const payments: CreditPayment[] = [...paidPrefix, ...((built?.payments) || [])];
    const next: Credit = {
      id, bank, name, cur: input.cur, acc: acc.id, cat: catId,
      body: input.body, kind: input.kind, firstDate, payments, note,
    };
    if (input.amount !== undefined && input.amount !== null) next.amount = input.amount;
    if (built?.ratePct !== undefined) next.ratePct = built.ratePct;
    if (built?.rateKind) next.rateKind = built.rateKind;
    if ((input.kind === 'annuity' || input.kind === 'diff' || input.kind === 'manual') && typeof input.term === 'number') next.term = input.term;

    if (existing) {
      const idx = s.credits.findIndex(c => c.id === id);
      if (idx >= 0) s.credits[idx] = next; else s.credits.push(next);
    } else {
      s.credits.push(next);
    }
  }, true);
  haptic('success');
  closeAll(); toast(input.id ? 'Кредит обновлён' : 'Кредит добавлен', true);
}

export function delCredit(id: string) {
  const c = state.credits.find(x => x.id === id); if (!c) return;
  update(s => {
    // Оплаченная история остаётся обычными расходами, неоплаченные платежи графика уходят.
    s.events = s.events.filter(e => {
      if (e.credit !== id) return true;
      if (e.status === 'paid') { delete e.credit; delete e.ci; return true; }
      return false;
    });
    s.credits = s.credits.filter(x => x.id !== id);
  }, true);
  haptic('warning');
  closeAll(); toast('Кредит удалён', true);
}

export function rateSet(cur: Currency, val: number) { update(s => { s.rates[cur] = val; s.rateUp = TODAY; }, true); haptic('select'); toast('Курс обновлён', true); }

export async function rateRefresh() {
  try {
    const r = await fetch('https://api.nbrb.by/exrates/rates?periodicity=0');
    if (!r.ok) throw new Error('http ' + r.status);
    const list: any[] = await r.json();
    update(s => {
      for (const it of list) {
        if (it.Cur_Abbreviation === 'USD') s.rates.USD = +(it.Cur_OfficialRate / it.Cur_Scale).toFixed(4);
        if (it.Cur_Abbreviation === 'RUB') s.rates.RUB = +(it.Cur_OfficialRate / it.Cur_Scale).toFixed(5);
      }
      s.rateUp = TODAY;
    }, true);
    toast('Курсы НБ РБ обновлены', true);
  } catch {
    toast('НБ РБ недоступен — впиши курс вручную');
  }
}

// «Сброс» очищает счета/операции/кредиты/настройки до пустого старта; справочник категорий и курсы остаются.
export function reset() {
  try { localStorage.removeItem(LS); } catch {}
  lastUndo = null;
  const prev = state;
  const s = fresh();
  s.cats = prev.cats.map(c => ({ ...c, env: 0 }));
  s.rates = { ...prev.rates };
  s.rateUp = prev.rateUp;
  state = s;
  persist(); notify();
  markDirty(); // СИНК: очистка тоже уезжает на сервер
  toast('Все данные очищены');
}

export function loadDemo() {
  lastUndo = null;
  const d = seed();
  d.settings.buffer = 150000;
  state = { ...d, tab: 'home', sheets: [], toasts: [], settings: { ...d.settings } };
  persist(); notify();
  markDirty(); // СИНК
  toast('Демо-данные загружены');
}

export interface OnboardAccount { key: string; name: string; type: AccountType; cur: Currency; bal: number; }
export interface OnboardItem { name: string; amt: number; cur: Currency; day: number; accKey: string; }

const newId = () => Math.random().toString(36).slice(2, 10);

function catForDraft(s: State, kind: 'inc' | 'pay', name: string): string {
  const n = name.toLowerCase();
  if (kind === 'inc') {
    const inc = s.cats.filter(c => c.kind === 'inc' && !c.arch);
    const hit = /зарплат|зп|оклад|аванс/.test(n) ? 'Зарплата'
      : /фриланс|проект|подработ/.test(n) ? 'Фриланс'
      : /продаж/.test(n) ? 'Продажа'
      : /подар/.test(n) ? 'Подарок'
      : /кэшбэк|кешбэк/.test(n) ? 'Кэшбэк'
      : /процент|вклад|депозит/.test(n) ? 'Проценты'
      : /долг|верн/.test(n) ? 'Возврат долга' : '';
    return inc.find(c => c.name === hit)?.id || inc.find(c => c.name === 'Прочее')?.id || inc[0]?.id || 'c27';
  }
  const exp = s.cats.filter(c => c.kind === 'exp' && !c.arch);
  const rules: [RegExp, string][] = [
    [/аренд|квартир|жиль/, 'Аренда'], [/коммунал|жкх|свет|вода/, 'Коммуналка'],
    [/интернет|мобиль|связ|телефон|симк/, 'Связь'], [/netflix|icloud|подписк|spotify|яндекс/, 'Подписки'],
    [/спорт|зал|фитнес/, 'Спорт'], [/страхов|авто|ремонт|машин/, 'Авто'],
    [/кафе|кофе|ресторан|доставк/, 'Кафе'], [/продукт|магазин|пятёроч/, 'Продукты'],
    [/такси/, 'Такси'], [/топлив|бензин|заправк|азс/, 'Топливо'],
    [/одежд|обув/, 'Одежда'], [/маркетплейс|ozon|wildberries|wb/, 'Маркетплейсы'],
    [/здоров|аптек|врач|медиц/, 'Здоровье'], [/развлеч|кино|игр|концерт/, 'Развлечения'],
    [/путеш|отпуск|билет|отел/, 'Путешествия'], [/подар/, 'Подарки'],
    [/питом|кот|пёс|собак/, 'Питомцы'], [/образов|курс|учёб|книг/, 'Образование'],
    [/комисс|налог|банк/, 'Комиссии'],
  ];
  for (const [re, nm] of rules) if (re.test(n)) { const c = exp.find(x => x.name === nm); if (c) return c.id; }
  return exp.find(c => c.name === 'Прочее')?.id || exp[0]?.id || 'c19';
}

export function finishOnboard(accs: OnboardAccount[], incomes: OnboardItem[], pays: OnboardItem[]) {
  update(s => {
    const map: Record<string, string> = {};
    for (const a of accs) {
      const id = newId(); map[a.key] = id;
      s.accounts.push({
        id, name: a.name || 'Счёт', icon: a.type === 'goal' ? '🎯' : a.type === 'card' ? '💳' : '💵',
        cur: a.cur, type: a.type, bal: Math.round(a.bal), target: a.type === 'goal' ? Math.max(a.bal, 100000) : undefined, arch: false,
      });
    }
    const localNonGoal = accs.find(a => a.type !== 'goal')?.key;
    const resolveAcc = (key: string): string | null => {
      if (map[key] && accs.some(a => a.key === key && a.type !== 'goal')) return map[key];
      const ex = s.accounts.find(a => a.id === key && !a.arch && a.type !== 'goal');
      if (ex) return ex.id;
      if (localNonGoal && map[localNonGoal]) return map[localNonGoal];
      return s.accounts.find(a => !a.arch && a.type !== 'goal')?.id || null;
    };
    const add = (kind: 'inc' | 'pay', list: OnboardItem[]) => {
      for (const it of list) {
        if (!(it.amt > 0) || !it.name.trim()) continue;
        const accId = resolveAcc(it.accKey); if (!accId) continue;
        s.sch.push({
          id: newId(), kind, name: it.name.trim(), cat: catForDraft(s, kind, it.name), acc: accId,
          amt: Math.round(it.amt), cur: it.cur, rr: { t: 'm', d: Math.min(31, Math.max(1, Math.round(it.day) || 1)) }, paused: false,
        });
      }
    };
    add('inc', incomes); add('pay', pays);
    ensure(s, TODAY, addD(TODAY, 150));
  }, true);
}

export function exportCsv() {
  const rows: string[][] = [['date', 'kind', 'name', 'category', 'account', 'amount', 'currency', 'status']];
  state.events.forEach(e => rows.push([e.date, e.kind, e.name, (state.cats.find(c => c.id === e.cat)?.name || ''), (acc(state, e.acc)?.name || ''), (e.amt / 100).toFixed(2), e.cur, e.status]));
  const csv = rows.map(r => r.map(x => '"' + String(x).replace(/"/g, '""') + '"').join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
  a.download = 'buckru.csv'; a.click();
  toast('CSV выгружен');
}

if (typeof window !== 'undefined') {
  const wake = () => { state = { ...state }; notify(); };
  window.addEventListener('online', wake);
  window.addEventListener('offline', wake);
}
if (typeof window !== 'undefined') {
  (window as any).__buckru_apply = (snap: any) => {
    if (!snap || typeof snap !== 'object') return;
    const { debts: _legacyDebts, ...rest } = snap;
    const migrated = migrateLegacyEvents(rest.events);
    const credits = Array.isArray(rest.credits) ? rest.credits : [];
    const creditIds = new Set(credits.map((c: any) => c?.id));
    const events = migrated.events.map(e => {
      if (e.credit && !creditIds.has(e.credit)) {
        const { credit: _c, ci: _ci, ...clean } = e;
        return clean as EventItem;
      }
      return e;
    });
    const hadLegacy = migrated.changed
      || (Array.isArray(snap.debts) && snap.debts.length > 0)
      || !Array.isArray(rest.credits);
    const beforeEvents = events.length;
    state = {
      ...state, ...rest, events, credits,
      ui: state.ui, tab: state.tab, sheets: state.sheets, toasts: state.toasts,
    } as State;
    ensure(state, TODAY, addD(TODAY, 150));
    ensureCreditEvents(state, TODAY, addD(TODAY, 150));
    persist(); notify();
    if (hadLegacy || state.events.length !== beforeEvents) markDirty();
  };
}
