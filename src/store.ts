import { useSyncExternalStore } from 'react';
import type { State, Draft, EventItem, Currency, AccountType } from './types';
import { seed } from './lib/demoData';
import { TODAY, addD, ensure, regenFuture, effect, conv, acc } from './lib/finance';
import { playCoin, haptic } from './lib/feedback';
import { initSync, markDirty } from './lib/api'; // СИНК

// v3: пустой старт. Старые ключи (с демо-данными) удаляем навсегда.
const LS = 'buckru_v3';
const LEGACY_KEYS = ['buckly_react_v1', 'buckru_v1', 'buckru_v2', 'buckly_v1'];

const listeners = new Set<() => void>();
let lastUndo: string | null = null;
let toastId = 1;

function persistable(S: State) {
  const { settings, accounts, cats, sch, events, debts, rates, rateUp, hist, queue, ui } = S;
  return { settings, accounts, cats, sch, events, debts, rates, rateUp, hist, queue, ui };
}
// Undo восстанавливает только доменные данные; настройки/UI, изменённые после действия, не откатываются.
function domainSnap(S: State): string {
  const { accounts, cats, sch, events, debts, rates, rateUp, hist, queue } = S;
  return JSON.stringify({ accounts, cats, sch, events, debts, rates, rateUp, hist, queue });
}

function fresh(): State {
  const s = seed();
  s.accounts = [];
  s.sch = [];
  s.events = [];
  s.debts = [];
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
    return {
      ...b, ...p,
      settings: obj(p.settings, b.settings),
      ui: obj(p.ui, b.ui),
      rates: obj(p.rates, b.rates),
      accounts: arr(p.accounts, b.accounts),
      cats: arr(p.cats, b.cats),
      sch: arr(p.sch, b.sch),
      events: arr(p.events, b.events),
      debts: arr(p.debts, b.debts),
      hist: arr(p.hist, b.hist),
      queue: typeof p.queue === 'number' ? p.queue : 0,
      tab: 'home', sheets: [], toasts: [],
    } as State;
  } catch { return null; }
}

let state: State = load() || fresh();
ensure(state, addD(TODAY, -40), addD(TODAY, 150));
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
  state = { ...state };
  persist(); notify();
  if (sync) markDirty(); // СИНК: изменения домена уезжают на сервер (дебаунс внутри)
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
    if (ev.debt) { const d = s.debts.find(x => x.id === ev.debt); if (d) { d.rem = Math.max(0, d.rem - ev.amt); d.hist.push({ date: TODAY, amt: ev.amt }); } }
    if (!navigator.onLine) s.queue++;
  }, true);
  if (state.settings.sound) playCoin();
  haptic('success');
  toast('Оплачено: ' + e.name, true);
}

export function skip(id: string) {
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
  update(s => {
    const e = s.events.find(x => x.id === id); if (!e) return;
    // Удаление события-долга убирает сам долг и все связанные события. Балансы не откатываем.
    if (e.debt && (e.kind === 'debt' || e.kind === 'debtin')) {
      const debtId = e.debt;
      s.events = s.events.filter(x => x.debt !== debtId);
      s.debts = s.debts.filter(d => d.id !== debtId);
      return;
    }
    // Удаление записи о погашении возвращает остаток долга (балансы не откатываем).
    if (e.kind === 'repay' && e.debt) {
      const debt = s.debts.find(d => d.id === e.debt);
      if (debt) {
        const back = e.cur === debt.cur ? e.amt : Math.round(conv(s, e.amt, e.cur, debt.cur));
        debt.rem = Math.min(debt.amt, debt.rem + back);
        for (let i = debt.hist.length - 1; i >= 0; i--) {
          const h = debt.hist[i];
          if (h.date === e.date && Math.abs(h.amt - back) <= 1) { debt.hist.splice(i, 1); break; }
        }
        const due = s.events.find(x => x.debt === debt.id && x.kind !== 'repay' && x.status === 'pending' && x.id !== e.id);
        if (due) due.amt = debt.rem;
        else {
          const accs = s.accounts.filter(a => !a.arch && a.type !== 'goal');
          const a = s.accounts.find(x => x.id === e.acc) || accs.find(x => x.cur === debt.cur) || accs[0];
          if (a) s.events.push({ id: Math.random().toString(36).slice(2, 10), sch: null, kind: debt.dir === 'owe' ? 'debt' : 'debtin', debt: debt.id, name: (debt.dir === 'owe' ? 'Долг: ' : 'Вернут: ') + debt.person, cat: debt.dir === 'owe' ? 'c19' : 'c26', acc: a.id, amt: debt.rem, cur: debt.cur, date: debt.due, status: 'pending', note: debt.note || '' });
        }
      }
      s.events = s.events.filter(x => x.id !== id);
      return;
    }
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
    const name = d.name || (d.type === 'trf' ? 'Перевод' : d.type === 'debt' ? 'Долг: ' + (d.person || 'Кто-то') : (s.cats.find(c => c.id === catId)?.name || 'Операция'));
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
      if (ev.debt && ev.status === 'pending') {
        const debt = s.debts.find(x => x.id === ev.debt);
        if (debt && !debt.hist.length) { debt.amt = d.amt; debt.rem = d.amt; debt.cur = d.cur; debt.due = d.date; }
      }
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
    } else if (d.type === 'debt') {
      const debt = { id: uid, dir: d.dir, person: d.person || 'Кто-то', amt: d.amt, rem: d.amt, cur: d.cur, due: d.date, note: d.note, hist: [] };
      s.debts.push(debt);
      s.events.push({ id: uid, sch: null, kind: d.dir === 'owe' ? 'debt' : 'debtin', debt: debt.id, name: (d.dir === 'owe' ? 'Долг: ' : 'Вернут: ') + debt.person, cat: d.dir === 'owe' ? 'c19' : 'c26', acc: accId, amt: d.amt, cur: d.cur, date: d.date, status: 'pending', note: d.note });
    }
    ok = true;
  }, true);
  if (!ok) { toast(reason); return; }
  haptic('success');
  closeAll(); toast('Сохранено', true);
}

export function debtRepay(id: string, cents: number) {
  if (!requireAccount()) return;
  update(s => {
    const debt = s.debts.find(x => x.id === id); if (!debt) return;
    const amt = Math.min(cents, debt.rem); if (amt <= 0) return;
    const accs = s.accounts.filter(a => !a.arch && a.type !== 'goal');
    const a = accs.find(x => x.cur === debt.cur) || accs[0];
    if (!a) return;
    const moved = a.cur === debt.cur ? amt : Math.round(conv(s, amt, debt.cur, a.cur));
    const e: EventItem = { id: Math.random().toString(36).slice(2, 10), sch: null, kind: 'repay', dir: debt.dir, debt: debt.id, name: (debt.dir === 'owe' ? 'Погашение: ' : 'Возврат: ') + debt.person, cat: debt.dir === 'owed' ? 'c26' : 'c19', acc: a.id, amt: moved, cur: a.cur, date: TODAY, status: 'paid', paidAt: TODAY, note: '' };
    s.events.push(e); effect(s, e, 1); debt.rem -= amt; debt.hist.push({ date: TODAY, amt });
    const due = s.events.find(x => x.debt === debt.id && x.kind !== 'repay' && x.status === 'pending' && x.id !== e.id);
    if (due) { if (debt.rem <= 0) s.events = s.events.filter(x => x.id !== due.id); else due.amt = debt.rem; }
  }, true);
  if (get().settings.sound) playCoin();
  haptic('success');
  closeAll(); toast('Долг обновлён', true);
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

// «Сброс» очищает счета/операции/долги/настройки до пустого старта; справочник категорий и курсы остаются.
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
    state = { ...state, ...snap, ui: state.ui, tab: state.tab, sheets: state.sheets, toasts: state.toasts } as State;
    ensure(state, TODAY, addD(TODAY, 150));
    persist(); notify();
  };
}
