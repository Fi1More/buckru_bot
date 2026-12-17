import { create } from 'zustand';
import type { Snapshot, Settings, Account, Category, FinEvent, Debt, Rate } from '../lib/types';
import { DEMO_SNAPSHOT } from '../lib/demoData';

export type Tab = 'home' | 'payments' | 'analytics' | 'more';

interface AppState {
  snapshot: Snapshot;
  tab: Tab;
  sheet: string | null; // id открытой шторки (модалки)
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
  snapshot: clone(DEMO_SNAPSHOT),
  tab: 'home',
  sheet: null,
  setTab: (tab) => set({ tab }),
  openSheet: (sheet) => set({ sheet }),
  patchSettings: (p) =>
    set((s) => ({ snapshot: { ...s.snapshot, settings: { ...s.snapshot.settings, ...p } } })),
  setAccounts: (accounts) => set((s) => ({ snapshot: { ...s.snapshot, accounts } })),
  setCategories: (categories) => set((s) => ({ snapshot: { ...s.snapshot, categories } })),
  setEvents: (events) => set((s) => ({ snapshot: { ...s.snapshot, events } })),
  setDebts: (debts) => set((s) => ({ snapshot: { ...s.snapshot, debts } })),
  setRates: (rates) => set((s) => ({ snapshot: { ...s.snapshot, rates } })),
  resetDemo: () => set({ snapshot: clone(DEMO_SNAPSHOT) }),
}));

// Селекторы-хелперы
export const useSettings = () => useApp((s) => s.snapshot.settings);
export const useToday = () => useApp((s) => s.snapshot.today);
