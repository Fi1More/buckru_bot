import { useSyncExternalStore } from 'react';
import type { State, Sheet, Draft, EventItem, Currency } from './types';
import { seed } from './lib/demoData';
import { TODAY, addD, ensure, regenFuture, effect, conv, acc } from './lib/finance';

// v2: пустой старт. Старые ключи (с демо-данными) удаляем навсегда.
const LS = 'buckru_v2';
const LEGACY_KEYS = ['buckly_react_v1', 'buckru_v1', 'buckly_v1'];

const listeners = new Set<() => void>();
let undoSnap: string | null = null;
let toastId = 1;

function persistable(S: State) {
  const { settings, accounts, cats, sch, events, debts, rates, rateUp, hist, queue, ui } = S;
  return { settings, accounts, cats, sch, events, debts, rates, rateUp, hist, queue, ui };
}

// seed() даёт только скелет: справочник категорий, курсы, настройки, ui.
// Все пользовательские массивы обнуляем — никаких предустановленных счетов.
function fresh(): State {
  const s = seed();
  s.accounts = [];
  s.sch = [];
  s.events = [];
  s.debts = [];
  s.hist = [];
  s.queue = 0;
  s.tab = 'home';
  s.sheets = [];
  s.toasts = [];
  return s;
}

function load(): State | null {
  try {
    LEGACY_KEYS.forEach(k => localStorage.removeItem(k));
    const r = localStorage.getItem(LS);
    if (r) return { ...fresh(), ...JSON.parse(r), tab: 'home', sheets: [], toasts: [] } as State;
  } catch {}
  return null;
}

let state: State = load() || fresh();
ensure(state, addD(TODAY, -40), addD(TODAY, 150));

function persist() { try { localStorage.setItem(LS, JSON.stringify(persistable(state))); } catch {} }
function emit() { listeners.forEach(l => l()); }

export function useStore(): State {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => state);
}
export function get(): State { return state; }

export function update(fn: (s: State) => void, undoable = false) {
  if (undoable) undoSnap = JSON.stringify(persistable(state));
  fn(state);
  state = { ...state };
  persist(); emit();
}

export function toast(msg: string, undo = false) {
  update(s => { s.toasts = [...s.toasts, { id: toastId++, msg, undo }]; });
  const id = toastId - 1;
  setTimeout(() => update(s => { s.toasts = s.toasts.filter(t => t.id !== id); }), 4200);
}

export function undo() {
  if (!undoSnap) return;
  const data = JSON.parse(undoSnap); undoSnap = null;
  update(s => { Object.assign(s, data); s.sheets = []; });
  toast('Отменено');
}

/* sheets */
export const pushSheet = (kind: string, data: any = {}) => update(s => { s.sheets = [...s.sheets, { kind, data }]; });
export const replaceSheet = (kind: string, data: any = {}) => update(s => { if (s.sheets.length) s.sheets = [...s.sheets.slice(0, -1), { kind, data }]; else s.sheets = [{ kind, data }]; });
export const closeSheet = () => update(s => { s.sheets = s.sheets.slice(0, -1); });
export const closeAll = () => update(s => { s.sheets = []; });
export const setTab = (t: string) => update(s => { s.tab = t; });
export const setUi = (p: Partial<State['ui']>) => update(s => { s.ui = { ...s.ui, ...p }; });
export const setSetting = (k: keyof State['settings'], v: any) => update(s => { (s.settings as any)[k] = v; });

/* domain */
function requireAccount(): boolean {
  if (state.accounts.length) return true;
  setTab('more');
  toast('Сначала добавь счёт: Ещё → Счета');
  return false;
}

export function pay(id: string) {
  const e = state.events.find(x => x.id === id); if (!e || e.status === 'paid') return;
  update(s => {
    const ev = s.events.find(x => x.id === id)!;
    effect(s, ev, 1); ev.status = 'paid'; ev.paidAt = TODAY;
    if (ev.debt) { const d = s.debts.find(x => x.id === ev.debt); if (d) { d.rem = Math.max(0, d.rem - ev.amt); d.hist.push({ date: TODAY, amt: ev.amt }); } }
    if (!navigator.onLine) s.queue++;
  }, true);
  toast('Оплачено: ' + e.name, true);
}

export function skip(id: string) { update(s => { const e = s.events.find(x => x.id === id); if (e) e.status = 'skipped'; }, true); closeAll(); toast('Пропущено в этом месяце', true); }

export function pause(sid: string) {
  update(s => { const sc = s.sch.find(x => x.id === sid); if (!sc) return; sc.paused = !sc.paused; if (sc.paused) regenFuture(s, sid); else ensure(s, TODAY, addD(TODAY, 150)); }, true);
  closeAll(); toast('Серия ' + (state.sch.find(x => x.id === sid)?.paused ? 'на паузе' : 'возобновлена'), true);
}

export function delEvent(id: string) {
  update(s => { const e = s.events.find(x => x.id === id); if (!e) return; if (e.status === 'paid') effect(s, e, -1); s.events = s.events.filter(x => x.id !== id); }, true);
  closeAll(); toast('Удалено', true);
}

export function saveDraft(d: Draft, scope: 'this' | 'future' | null) {
  if (!requireAccount()) return;
  update(s => {
    const accId = d.acc || s.accounts[0]?.id;
    if (!accId) return;
    const name = d.name || (d.type === 'trf' ? 'Перевод' : d.type === 'debt' ? 'Долг: ' + d.person : (s.cats.find(c => c.id === d.cat)?.name || 'Операция'));
    if (d.editing) {
      const ev = s.events.find(x => x.id === d.editing); if (!ev) return;
      if (scope === 'future' && ev.sch) {
        const sc = s.sch.find(x => x.id === ev.sch);
        if (sc) { Object.assign(sc, { name, amt: d.amt, cur: d.cur, cat: d.cat || sc.cat, acc: d.acc || sc.acc }); regenFuture(s, sc.id); }
      } else {
        if (ev.status === 'paid') effect(s, ev, -1);
        Object.assign(ev, { name, amt: d.amt, cur: d.cur, cat: d.cat || ev.cat, acc: d.acc || ev.acc, date: d.date, note: d.note });
        if (ev.status === 'paid') effect(s, ev, 1);
      }
      return;
    }
    const uid = Math.random().toString(36).slice(2, 10);
    if (d.type === 'pay' || d.type === 'inc') {
      const rr = d.repeat === 'o' ? { t: 'o' as const, d: d.date } : d.repeat === 'm' ? { t: 'm' as const, d: +d.date.slice(8, 10) } : d.repeat === 'y' ? { t: 'y' as const, m: +d.date.slice(5, 7) - 1, d: +d.date.slice(8, 10) } : { t: 'n' as const, n: d.n, d: +d.date.slice(8, 10), a: d.date };
      s.sch.push({ id: uid, kind: d.type === 'pay' ? 'pay' : 'inc', name, cat: d.cat || 'c19', acc: accId, amt: d.amt, cur: d.cur, rr, paused: false });
      ensure(s, TODAY, addD(TODAY, 150));
    } else if (d.type === 'exp' || d.type === 'income') {
      const e: EventItem = { id: uid, sch: null, kind: d.type, name, cat: d.cat || 'c19', acc: accId, amt: d.amt, cur: d.cur, date: d.date, status: d.date <= TODAY ? 'paid' : 'pending', paidAt: d.date <= TODAY ? TODAY : null, note: d.note };
      s.events.push(e); if (e.status === 'paid') effect(s, e, 1);
    } else if (d.type === 'trf') {
      const e: EventItem = { id: uid, sch: null, kind: 'trf', name, cat: 'c19', acc: accId, to: d.to || undefined, amt: d.amt, cur: d.cur, date: TODAY, status: 'paid', paidAt: TODAY, note: d.note };
      s.events.push(e); effect(s, e, 1);
    } else if (d.type === 'debt') {
      const debt = { id: uid, dir: d.dir, person: d.person || 'Кто-то', amt: d.amt, rem: d.amt, cur: d.cur, due: d.date, note: d.note, hist: [] };
      s.debts.push(debt);
      s.events.push({ id: uid, sch: null, kind: d.dir === 'owe' ? 'debt' : 'debtin', debt: debt.id, name: (d.dir === 'owe' ? 'Долг: ' : 'Вернут: ') + debt.person, cat: d.dir === 'owe' ? 'c19' : 'c26', acc: accId, amt: d.amt, cur: d.cur, date: d.date, status: 'pending', note: d.note });
    }
  }, true);
  closeAll(); toast('Сохранено', true);
}

export function debtRepay(id: string, cents: number) {
  if (!requireAccount()) return;
  update(s => {
    const debt = s.debts.find(x => x.id === id); if (!debt) return;
    const amt = Math.min(cents, debt.rem); if (amt <= 0) return;
    const a = s.accounts.find(x => !x.arch && x.type !== 'goal' && x.cur === debt.cur) || s.accounts[0];
    if (!a) return;
    const e: EventItem = { id: Math.random().toString(36).slice(2, 10), sch: null, kind: 'repay', dir: debt.dir, debt: debt.id, name: (debt.dir === 'owe' ? 'Погашение: ' : 'Возврат: ') + debt.person, cat: 'c19', acc: a.id, amt, cur: debt.cur, date: TODAY, status: 'paid', paidAt: TODAY, note: '' };
    s.events.push(e); effect(s, e, 1); debt.rem -= amt; debt.hist.push({ date: TODAY, amt });
    const due = s.events.find(x => x.debt === debt.id && x.status === 'pending');
    if (due) { if (debt.rem <= 0) { due.status = 'paid'; due.paidAt = TODAY; } else due.amt = debt.rem; }
  }, true);
  closeAll(); toast('Долг обновлён', true);
}

export function goalDep(id: string, cents: number) {
  update(s => {
    const g = acc(s, id); if (!g) return;
    const from = s.accounts.find(a => !a.arch && a.type !== 'goal' && a.cur === g.cur) || s.accounts.find(a => !a.arch && a.type !== 'goal');
    if (!from) return;
    const e: EventItem = { id: Math.random().toString(36).slice(2, 10), sch: null, kind: 'trf', name: 'В копилку ' + g.name, cat: 'c19', acc: from.id, to: g.id, amt: from.cur === g.cur ? cents : Math.round(conv(s, cents, 'BYN', from.cur)), cur: from.cur, date: TODAY, status: 'paid', paidAt: TODAY, note: '' };
    s.events.push(e); effect(s, e, 1);
  }, true);
  closeAll(); toast('Закинуто в копилку', true);
}

export function rateSet(cur: Currency, val: number) { update(s => { s.rates[cur] = val; s.rateUp = TODAY; }, true); toast('Курс обновлён', true); }

// Реальные курсы НБ РБ, а не рандом. RUB приходит за 100 рублей — делим на scale.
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

// «Сброс» теперь очищает всё до пустого старта, а не пересоздаёт демо.
export function reset() {
  try { localStorage.removeItem(LS); } catch {}
  state = fresh();
  ensure(state, addD(TODAY, -40), addD(TODAY, 150));
  persist(); emit();
  toast('Все данные очищены');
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
