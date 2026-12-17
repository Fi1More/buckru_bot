import { create } from 'zustand';
import type { Snapshot, Settings, Account, Category, FinEvent, Debt, Rate } from '../lib/types';

export type Tab = 'home' | 'payments' | 'analytics' | 'more';

const todayMinsk = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Minsk', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

// Справочник категорий — это словарь, не демо-данные. Он остаётся.
const CATS: Category[] = [
  ['c1', 'Продукты', '🍔', 'expense', '#F59E0B'],
  ['c2', 'Кафе и доставка', '☕', 'expense', '#B45309'],
  ['c3', 'Топливо', '⛽', 'expense', '#EF4444'],
  ['c4', 'Такси и транспорт', '🚕', 'expense', '#F97316'],
  ['c5', 'Авто: обслуживание', '🔧', 'expense', '#64748B'],
  ['c6', 'Коммуналка', '🏠', 'expense', '#3B82F6'],
  ['c7', 'Аренда и ипотека', '🏘', 'expense', '#6366F1'],
  ['c8', 'Связь и интернет', '📱', 'expense', '#0EA5E9'],
  ['c9', 'Подписки', '🔁', 'expense', '#A855F7'],
  ['c10', 'Одежда и обувь', '🛍', 'expense', '#EC4899'],
  ['c11', 'Маркетплейсы и техника', '📦', 'expense', '#C026D3'],
  ['c12', 'Аптека и здоровье', '💊', 'expense', '#16A34A'],
  ['c13', 'Спорт', '🏋', 'expense', '#22C55E'],
  ['c14', 'Развлечения', '🎮', 'expense', '#8B5CF6'],
  ['c15', 'Путешествия', '✈️', 'expense', '#06B6D4'],
  ['c16', 'Подарки', '🎁', 'expense', '#F472B6'],
  ['c17', 'Питомцы', '🐾', 'expense', '#84CC16'],
  ['c18', 'Образование', '📚', 'expense', '#14B8A6'],
  ['c19', 'Прочее', '🗂', 'expense', '#8B87A0'],
  ['c20', 'Комиссии и налоги', '💳', 'expense', '#B91C1C'],
  ['c21', 'Зарплата', '💼', 'income', '#16A34A'],
  ['c22', 'Фриланс', '🧑‍💻', 'income', '#22C55E'],
  ['c23', 'Продажа', '🏷', 'income', '#84CC16'],
  ['c24', 'Подарок', '🎁', 'income', '#F472B6'],
  ['c25', 'Кэшбэк', '🪙', 'income', '#F59E0B'],
  ['c26', 'Возврат долга', '🤝', 'income', '#3B82F6'],
  ['c27', 'Проценты', '🏦', 'income', '#0EA5E9'],
  ['c28', 'Прочее', '🗂', 'income', '#8B87A0'],
].map(([id, name, icon, kind, color]) => ({
  id: id as string, user_id: 0, name: name as string, icon: icon as string,
  kind: kind as 'expense' | 'income', color: color as string,
  envelope_monthly: 0, archived: false,
}));

const DEFAULT_SETTINGS: Settings = {
  user_id: 0,
  base_currency: 'BYN',
  push_time: '09:00',
  early_reminder: true,
  payments_view: 'list',
  safety_buffer: 30000, // 300 Br подушка
  privacy: false,
  sound: true,
  mc_spread: 20,
};

const FALLBACK_RATES = (): Rate[] => [
  { currency: 'BYN', rate_to_byn: 1, updated_at: todayMinsk() },
  { currency: 'USD', rate_to_byn: 3.28, updated_at: todayMinsk() },
  { currency: 'RUB', rate_to_byn: 0.0365, updated_at: todayMinsk() },
];

export function emptySnapshot(): Snapshot {
  return {
    accounts: [],
    categories: CATS.map(c => ({ ...c })),
    schedules: [],
    events: [],
    debts: [],
    rates: FALLBACK_RATES(),
    settings: { ...DEFAULT_SETTINGS },
    today: todayMinsk(),
  };
}

interface AppState {
  snapshot: Snapshot;
  tab: Tab;
  sheet: string | null;
  setTab: (t: Tab) => void;
  openSheet: (id: string | null) => void;
  patchSettings: (p: Partial<Settings>) => void;
  setAccounts: (a: Account[]) => void;
  setCategories: (c: Category[]) => void;
  setEvents: (e: FinEvent[]) => void;
  setDebts: (d: Debt[]) => void;
  setRates: (r: Rate[]) => void;
  resetDemo: () => void;
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

export const useApp = create<AppState>((set) => ({
  snapshot: emptySnapshot(),
  tab: 'home',
  sheet: null,
  setTab: (tab) => set({ tab }),
  openSheet: (sheet) => set({ sheet }),
  patchSettings: (p) => set((s) => ({ snapshot: { ...s.snapshot, settings: { ...s.snapshot.settings, ...p } } })),
  setAccounts: (accounts) => set((s) => ({ snapshot: { ...s.snapshot, accounts } })),
  setCategories: (categories) => set((s) => ({ snapshot: { ...s.snapshot, categories } })),
  setEvents: (events) => set((s) => ({ snapshot: { ...s.snapshot, events } })),
  setDebts: (debts) => set((s) => ({ snapshot: { ...s.snapshot, debts } })),
  setRates: (rates) => set((s) => ({ snapshot: { ...s.snapshot, rates } })),
  // имя сохранено для совместимости, семантика — полная очистка
  resetDemo: () => set({ snapshot: emptySnapshot() }),
}));

export const useSettings = () => useApp((s) => s.snapshot.settings);
export const useToday = () => useApp((s) => s.snapshot.today);
