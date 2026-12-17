import { useSyncExternalStore } from 'react';
import type { State, Draft, EventItem, Currency, AccountType } from './types';
import { seed } from './lib/demoData';
import { TODAY, addD, ensure, regenFuture, effect, conv, acc } from './lib/finance';
import { playCoin, haptic } from './lib/feedback';

// v3: пустой старт. Старые ключи (с демо-данными) удаляем навсегда.
const LS = 'buckru_v3';
const LEGACY_KEYS = ['buckly_react_v1', 'buckru_v1', 'buckru_v2', 'buckly_v1'];

const listeners = new Set<() => void>();
let undoSnap: string | null = null;
let toastId = 1;

function persistable(S: State) {
  const { settings, accounts, cats, sch, events, debts, rates, rateUp, hist, queue, ui } = S;
  return { settings, accounts, cats, sch, events, debts, rates, rateUp, hist, queue, ui };
}

// seed() даёт только скелет: справочник категорий, курсы, настройки, ui.
// Все пользовательские массивы обнуляем — никаких предустановленных счетов.
// Конверты и подушка = 0 до ввода пользователя (HANDOFF).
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
    if (r) return { ...fresh(), ...JSON.parse(r), tab: 'home', sheets: [], toasts: [] } as State;
  } catch {}
  return null;
}

let state: State = load() || fresh();
ensure(state, addD(TODAY, -40), addD(TODAY, 150));

function persist() { try { localStorage.setItem(LS, JSON.stringify(persistable(state))); } catch {} }
function notify() { listeners.forEach(l => l()); }

export function useStore(): State {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => state);
}
export function get(): State { return state; }

export function update(fn: (s: State) => void, undoable = false) {
  if (undoable) undoSnap = JSON.stringify(persistable(state));
  fn(state);
  state = { ...state };
  persist(); notify();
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
  update(s => { const sc = s.sch.find(x => x.id === sid); if (!sc) return; sc.paused = !sc.paused; if (sc.paused) regenFuture(s, sid); else ensure(s, TODAY, addD(TODAY, 150)); }, true);
  haptic('light');
  closeAll(); toast('Серия ' + (state.sch.find(x => x.id === sid)?.paused ? 'на паузе' : 'возобновлена'), true);
}

export function delEvent(id: string) {
  update(s => { const e = s.events.find(x => x.id === id); if (!e) return; if (e.status === 'paid') effect(s, e, -1); s.events = s.events.filter(x => x.id !== id); }, true);
  haptic('warning');
  closeAll(); toast('Удалено', true);
}

export function saveDraft(d: Draft, scope: 'this' | 'future' | null) {
  if (!requireAccount()) return;
  let ok = false;
  update(s => {
    const accId = (d.acc && s.accounts.find(a => a.id === d.acc && !a.arch) ? d.acc : null)
      || s.accounts.find(a => !a.arch && a.type !== 'goal' && a.cur === d.cur)?.id
      || s.accounts.find(a => !a.arch && a.type !== 'goal')?.id;
    if (!accId) return;
    if (d.type === 'trf' && (!d.to || d.to === accId)) { ok = false; return; }
    const catId = d.cat || defaultCat(s, d.type);
    const name = d.name || (d.type === 'trf' ? 'Перевод' : d.type === 'debt' ? 'Долг: ' + (d.person || 'Кто-то') : (s.cats.find(c => c.id === catId)?.name || 'Операция'));
    if (['exp', 'income', 'pay', 'inc'].includes(d.type)) { s.ui.lastAcc = accId; s.ui.lastCat = catId; }
    if (d.editing) {
      const ev = s.events.find(x => x.id === d.editing); if (!ev) return;
      if (scope === 'future' && ev.sch) {
        const sc = s.sch.find(x => x.id === ev.sch);
        if (sc) { Object.assign(sc, { name, amt: d.amt, cur: d.cur, cat: catId, acc: accId }); regenFuture(s, sc.id); }
      } else {
        if (ev.status === 'paid') effect(s, ev, -1);
        Object.assign(ev, { name, amt: d.amt, cur: d.cur, cat: catId, acc: accId, date: d.date, note: d.note });
        if (ev.debt && ev.status === 'pending') {
          const debt = s.debts.find(x => x.id === ev.debt);
          if (debt && !debt.hist.length) { debt.amt = d.amt; debt.rem = d.amt; debt.cur = d.cur; debt.due = d.date; }
        }
        if (ev.status === 'paid') effect(s, ev, 1);
      }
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
  if (!ok) { toast('Проверь счёт и сумму'); return; }
  haptic('success');
  closeAll(); toast('Сохранено', true);
}

export function debtRepay(id: string, cents: number) {
  if (!requireAccount()) return;
  update(s => {
    const debt = s.debts.find(x => x.id === id); if (!debt) return;
    const amt = Math.min(cents, debt.rem); if (amt <= 0) return; // в валюте долга
    const accs = s.accounts.filter(a => !a.arch && a.type !== 'goal');
    const a = accs.find(x => x.cur === debt.cur) || accs[0];
    if (!a) return;
    const moved = a.cur === debt.cur ? amt : Math.round(conv(s, amt, debt.cur, a.cur));
    const e: EventItem = { id: Math.random().toString(36).slice(2, 10), sch: null, kind: 'repay', dir: debt.dir, debt: debt.id, name: (debt.dir === 'owe' ? 'Погашение: ' : 'Возврат: ') + debt.person, cat: debt.dir === 'owed' ? 'c26' : 'c19', acc: a.id, amt: moved, cur: a.cur, date: TODAY, status: 'paid', paidAt: TODAY, note: '' };
    s.events.push(e); effect(s, e, 1); debt.rem -= amt; debt.hist.push({ date: TODAY, amt });
    const due = s.events.find(x => x.debt === debt.id && x.status === 'pending' && x.id !== e.id);
    if (due) { if (debt.rem <= 0) { due.status = 'paid'; due.paidAt = TODAY; } else due.amt = debt.rem; }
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

// «Сброс» очищает всё до пустого старта (демо — отдельной кнопкой).
export function reset() {
  try { localStorage.removeItem(LS); } catch {}
  undoSnap = null;
  state = fresh();
  persist(); notify();
  toast('Все данные очищены');
}

// Демо-сценарий из SPEC: показывает кассовый разрыв до зарплаты.
export function loadDemo() {
  const d = seed();
  d.settings.buffer = 150000; // подушка 1500 Br: минимум прогноза (~1137 Br) ниже неё
  state = { ...d, tab: 'home', sheets: [], toasts: [], settings: { ...d.settings } };
  persist(); notify();
  toast('Демо-данные загружены');
}

export interface OnboardAccount { key: string; name: string; type: AccountType; cur: Currency; bal: number; }
export interface OnboardItem { name: string; amt: number; cur: Currency; day: number; accKey: string; }

const newId = () => Math.random().toString(36).slice(2, 10);

// Подбор категории по названию для мастера настройки (пользователь может поменять позже).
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

// Завершение онбординг-визарда: счета → доходы по расписанию → платежи по расписанию.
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
