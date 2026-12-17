// Доменные типы Buckly. Все суммы — целые копейки (integer minor units).

export type Currency = 'BYN' | 'USD' | 'RUB';
export type AccountType = 'card' | 'cash' | 'goal';
export type CategoryKind = 'expense' | 'income';
export type EventKind =
  | 'payment'
  | 'income'
  | 'oneoff_exp'
  | 'oneoff_inc'
  | 'transfer'
  | 'debt_repay';
export type EventStatus = 'pending' | 'paid' | 'skipped';
export type DebtDirection = 'owe' | 'owed';

export type RRule =
  | { t: 'monthly'; day: number }
  | { t: 'once'; date: string }
  | { t: 'everyN'; n: number; anchor: string }
  | { t: 'yearly'; month: number; day: number };

export interface Account {
  id: string;
  user_id: number;
  name: string;
  icon: string;
  currency: Currency;
  type: AccountType;
  balance: number; // копейки
  target: number | null;
  archived: boolean;
}

export interface Category {
  id: string;
  user_id: number;
  name: string;
  icon: string;
  kind: CategoryKind;
  color: string;
  envelope_monthly: number; // копейки/месяц, 0 = нет конверта
  archived: boolean;
}

export interface Schedule {
  id: string;
  user_id: number;
  kind: 'payment' | 'income';
  name: string;
  category_id: string | null;
  account_id: string | null;
  amount: number;
  currency: Currency;
  rrule: RRule;
  paused: boolean;
}

export interface FinEvent {
  id: string;
  user_id: number;
  schedule_id: string | null;
  kind: EventKind;
  name: string;
  category_id: string | null;
  account_id: string | null;
  to_account_id: string | null;
  amount: number;
  currency: Currency;
  date: string; // YYYY-MM-DD
  status: EventStatus;
  paid_at: string | null;
  debt_id: string | null;
  note: string | null;
  updated_at: string;
}

export interface Debt {
  id: string;
  user_id: number;
  direction: DebtDirection;
  person: string;
  amount: number;
  remaining: number;
  currency: Currency;
  due_date: string | null;
  note: string | null;
}

export interface Rate {
  currency: Currency;
  rate_to_byn: number;
  updated_at: string;
}

export interface Settings {
  user_id: number;
  base_currency: Currency;
  push_time: string;
  early_reminder: boolean;
  payments_view: 'calendar' | 'list';
  safety_buffer: number; // копейки
  privacy: boolean;
  sound: boolean;
  mc_spread: number; // 5..50 %
}

export interface Snapshot {
  accounts: Account[];
  categories: Category[];
  schedules: Schedule[];
  events: FinEvent[];
  debts: Debt[];
  rates: Rate[];
  settings: Settings;
  today: string; // YYYY-MM-DD по Europe/Minsk
}

export const isExpenseKind = (k: EventKind) =>
  k === 'payment' || k === 'oneoff_exp';
export const isIncomeKind = (k: EventKind) =>
  k === 'income' || k === 'oneoff_inc';
