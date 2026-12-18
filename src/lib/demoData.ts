import type { State } from '../types';
import { TODAY, NOWY, NOWM, pad, addD, ensure } from './finance';
import { mulberry } from './money';

const PAL = ['#7C3AED','#C026D3','#3B82F6','#06B6D4','#16A34A','#F59E0B','#EC4899','#EF4444'];
const uid = () => Math.random().toString(36).slice(2, 10);

export function seed(): State {
  const raw: [string, string, number, number?][] = [
    ['Продукты','🍔',1,70000],['Кафе','☕',1],['Топливо','⛽',1,25000],['Такси','🚕',1],
    ['Авто','🔧',1],['Коммуналка','🏠',1],['Аренда','🏘️',1],['Связь','📱',1],
    ['Подписки','🔁',1],['Одежда','🛍️',1],['Маркетплейсы','📦',1],['Здоровье','💊',1],
    ['Спорт','🏋️',1],['Развлечения','🎮',1],['Путешествия','✈️',1],['Подарки','🎁',1],
    ['Питомцы','🐾',1],['Образование','📚',1],['Комиссии','💳',1],['Прочее','🗂️',1],
    ['Зарплата','💼',0],['Фриланс','🧑‍💻',0],['Продажа','🏷️',0],['Подарок','🎀',0],
    ['Кэшбэк','🪙',0],['Проценты','🏦',0],['Возврат долга','🤝',0],['Прочее','✨',0]
  ];
  const cats = raw.map((c, i) => ({ id: 'c' + i, name: c[0], icon: c[1], kind: (c[2] ? 'exp' : 'inc') as 'exp' | 'inc', color: PAL[i % 8], env: c[3] || 0, arch: false }));
  const accounts = [
    { id: 'a1', name: 'Карта BYN', icon: '💳', cur: 'BYN' as const, type: 'card' as const, bal: 124050, arch: false },
    { id: 'a2', name: 'Наличные Br', icon: '💵', cur: 'BYN' as const, type: 'cash' as const, bal: 18000, arch: false },
    { id: 'a3', name: 'Наличные $', icon: '💵', cur: 'USD' as const, type: 'cash' as const, bal: 35000, arch: false },
    { id: 'g1', name: 'Отпуск', icon: '🏖️', cur: 'USD' as const, type: 'goal' as const, bal: 62000, target: 150000, arch: false },
    { id: 'g2', name: 'Подушка', icon: '🛟', cur: 'BYN' as const, type: 'goal' as const, bal: 40000, target: 300000, arch: false }
  ];
  const sch = [
    { id: 's1', kind: 'pay' as const, name: 'Аренда', cat: 'c6', acc: 'a1', amt: 60000, cur: 'BYN' as const, rr: { t: 'm' as const, d: 1 }, paused: false },
    { id: 's2', kind: 'pay' as const, name: 'Коммуналка', cat: 'c5', acc: 'a1', amt: 14500, cur: 'BYN' as const, rr: { t: 'm' as const, d: 25 }, paused: false },
    { id: 's3', kind: 'pay' as const, name: 'Интернет', cat: 'c7', acc: 'a1', amt: 4500, cur: 'BYN' as const, rr: { t: 'm' as const, d: 15 }, paused: false },
    { id: 's4', kind: 'pay' as const, name: 'Мобильный', cat: 'c7', acc: 'a1', amt: 2500, cur: 'BYN' as const, rr: { t: 'm' as const, d: 12 }, paused: false, overdue: true },
    { id: 's5', kind: 'pay' as const, name: 'Netflix', cat: 'c8', acc: 'a3', amt: 1599, cur: 'USD' as const, rr: { t: 'm' as const, d: 28 }, paused: false },
    { id: 's6', kind: 'pay' as const, name: 'iCloud', cat: 'c8', acc: 'a3', amt: 299, cur: 'USD' as const, rr: { t: 'm' as const, d: 5 }, paused: false },
    { id: 's7', kind: 'pay' as const, name: 'Спортзал', cat: 'c12', acc: 'a1', amt: 6000, cur: 'BYN' as const, rr: { t: 'm' as const, d: 3 }, paused: false },
    { id: 's8', kind: 'pay' as const, name: 'Страховка Yeti', cat: 'c4', acc: 'a1', amt: 24000, cur: 'BYN' as const, rr: { t: 'y' as const, m: 2, d: 10 }, paused: false },
    { id: 's9', kind: 'inc' as const, name: 'Зарплата', cat: 'c20', acc: 'a1', amt: 240000, cur: 'BYN' as const, rr: { t: 'm' as const, d: 25 }, paused: false },
    { id: 's10', kind: 'inc' as const, name: 'Аванс', cat: 'c20', acc: 'a1', amt: 110000, cur: 'BYN' as const, rr: { t: 'm' as const, d: 10 }, paused: false },
    { id: 's11', kind: 'inc' as const, name: 'Фриланс-проект', cat: 'c21', acc: 'a3', amt: 40000, cur: 'USD' as const, rr: { t: 'o' as const, d: addD(TODAY, 12) }, paused: false }
  ];
  const debts = [
    { id: 'd1', dir: 'owe' as const, person: 'Друг Вован', amt: 20000, rem: 20000, cur: 'USD' as const, due: addD(TODAY, 6), note: 'на дроне', hist: [] },
    { id: 'd2', dir: 'owed' as const, person: 'Коллега Саня', amt: 30000, rem: 30000, cur: 'BYN' as const, due: addD(TODAY, 15), note: '', hist: [] }
  ];
  const hist = [];
  for (let i = 5; i >= 1; i--) {
    const d = new Date(NOWY, NOWM - i, 1); const r = mulberry(i * 77)();
    hist.push({ m: d.getFullYear() + '-' + pad(d.getMonth() + 1), inc: 330000 + Math.round(r * 40000), out: 225000 + Math.round(r * 30000), env: 82000 + Math.round(r * 20000), worth: 150000 - i * 18000 + Math.round(r * 15000) });
  }
  const S: State = {
    settings: { base: 'BYN', push: '09:00', early: true, view: 'cal', buffer: 30000, privacy: false, sound: true, spread: 20 },
    accounts, cats, sch, events: [], debts, rates: { BYN: 1, USD: 3.28, RUB: 0.0365 }, rateUp: TODAY,
    hist, queue: 0, ui: { filter: 'all', q: '', sort: 'date' }, tab: 'home', sheets: [], toasts: []
  };
  S.events.push(
    { id: uid(), sch: null, kind: 'exp', name: 'Ремонт Йети', cat: 'c4', acc: 'a1', amt: 48000, cur: 'BYN', date: addD(TODAY, 4), status: 'pending', note: 'подвеска стучит' },
    { id: uid(), sch: null, kind: 'exp', name: 'Подарок маме', cat: 'c15', acc: 'a1', amt: 8000, cur: 'BYN', date: addD(TODAY, 9), status: 'pending', note: '' },
    { id: uid(), sch: null, kind: 'debt', debt: 'd1', name: 'Долг: Друг Вован', cat: 'c19', acc: 'a3', amt: 20000, cur: 'USD', date: addD(TODAY, 6), status: 'pending', note: '' },
    { id: uid(), sch: null, kind: 'debtin', debt: 'd2', name: 'Вернут: Коллега Саня', cat: 'c26', acc: 'a1', amt: 30000, cur: 'BYN', date: addD(TODAY, 15), status: 'pending', note: '' }
  );
  ensure(S, addD(TODAY, -200), addD(TODAY, 150));
  // Мобильный (12-е): оставляем неоплаченным только последнее прошедшее вхождение (одна просрочка), остальные — оплачены.
  const mobPast = S.events.filter(e => e.sch === 's4' && e.date < TODAY).sort((a, b) => (a.date < b.date ? 1 : -1));
  mobPast.slice(1).forEach(e => { e.status = 'paid'; e.paidAt = e.date; });
  return S;
}
