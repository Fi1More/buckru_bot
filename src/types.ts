export type Currency = 'BYN' | 'USD' | 'RUB';
export type AccountType = 'card' | 'cash' | 'goal';
export type EventKind = 'pay' | 'inc' | 'exp' | 'income' | 'trf' | 'debt' | 'debtin' | 'repay';
export type EventStatus = 'pending' | 'paid' | 'skipped';

export interface Account { id: string; name: string; icon: string; cur: Currency; type: AccountType; bal: number; target?: number; arch: boolean; }
export interface Category { id: string; name: string; icon: string; kind: 'exp' | 'inc'; color: string; env: number; arch: boolean; }
export type RRule = { t: 'm'; d: number } | { t: 'o'; d: string } | { t: 'y'; m: number; d: number } | { t: 'n'; n: number; d: number; a: string };
export interface Schedule { id: string; kind: 'pay' | 'inc'; name: string; cat: string; acc: string; amt: number; cur: Currency; rr: RRule; paused: boolean; overdue?: boolean; ex?: string[]; dead?: boolean; }
export interface EventItem { id: string; sch: string | null; kind: EventKind; name: string; cat: string; acc: string; to?: string; dir?: 'owe' | 'owed'; debt?: string; amt: number; cur: Currency; date: string; status: EventStatus; paidAt?: string | null; note?: string; }
export interface Debt { id: string; dir: 'owe' | 'owed'; person: string; amt: number; rem: number; cur: Currency; due: string; note: string; hist: { date: string; amt: number }[]; }
export interface Settings { base: Currency; push: string; early: boolean; view: 'cal' | 'list'; buffer: number; privacy: boolean; sound: boolean; spread: number; }
export interface HistRow { m: string; inc: number; out: number; env: number; worth: number; }
export interface UiState { filter: string; q: string; sort: string; lastAcc?: string | null; lastCat?: string | null; }
export interface Sheet { kind: string; data: any; }
export interface Toast { id: number; msg: string; undo: boolean; snap?: string; }
export interface Draft { type: string; amt: number; cur: Currency; cat: string | null; acc: string | null; to: string | null; date: string; repeat: string; n: number; dir: 'owe' | 'owed'; person: string; name: string; note: string; editing: string | null; }
export interface State {
  settings: Settings; accounts: Account[]; cats: Category[]; sch: Schedule[]; events: EventItem[];
  debts: Debt[]; rates: Record<Currency, number>; rateUp: string; hist: HistRow[]; queue: number; ui: UiState;
  tab: string; sheets: Sheet[]; toasts: Toast[];
}
