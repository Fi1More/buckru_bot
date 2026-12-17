// Демонстрационные данные — зеркало migrations/0002_seed_demo.sql.
// На проде (этап 6) приходят из D1 через /api/snapshot; здесь фронт автономен.

import type { Snapshot } from '../lib/types';

export const DEMO_SNAPSHOT: Snapshot = {
  today: '2026-12-17',
  rates: [
    { currency: 'USD', rate_to_byn: 3.285, updated_at: '2026-12-17 09:00' },
    { currency: 'RUB', rate_to_byn: 0.0355, updated_at: '2026-12-17 09:00' },
  ],
  settings: {
    user_id: 1,
    base_currency: 'BYN',
    push_time: '09:00',
    early_reminder: true,
    payments_view: 'calendar',
    safety_buffer: 15000,
    privacy: false,
    sound: true,
    mc_spread: 25,
  },
  accounts: [
    { id: 'a_card', user_id: 1, name: 'Карта', icon: '💳', currency: 'BYN', type: 'card', balance: 124050, target: null, archived: false },
    { id: 'a_cash', user_id: 1, name: 'Наличные Br', icon: '💵', currency: 'BYN', type: 'cash', balance: 18000, target: null, archived: false },
    { id: 'a_usd', user_id: 1, name: 'Наличные $', icon: '💵', currency: 'USD', type: 'cash', balance: 35000, target: null, archived: false },
    { id: 'a_vac', user_id: 1, name: 'Отпуск', icon: '🏝️', currency: 'USD', type: 'goal', balance: 62000, target: 150000, archived: false },
    { id: 'a_buf', user_id: 1, name: 'Подушка', icon: '🛟', currency: 'BYN', type: 'goal', balance: 40000, target: 300000, archived: false },
  ],
  categories: [
    { id: 'c_food', user_id: 1, name: 'Продукты', icon: '🍔', kind: 'expense', color: '#7C3AED', envelope_monthly: 70000, archived: false },
    { id: 'c_cafe', user_id: 1, name: 'Кафе', icon: '☕', kind: 'expense', color: '#C026D3', envelope_monthly: 0, archived: false },
    { id: 'c_fuel', user_id: 1, name: 'Топливо', icon: '⛽', kind: 'expense', color: '#F59E0B', envelope_monthly: 25000, archived: false },
    { id: 'c_taxi', user_id: 1, name: 'Такси', icon: '🚕', kind: 'expense', color: '#EF4444', envelope_monthly: 0, archived: false },
    { id: 'c_car', user_id: 1, name: 'Авто', icon: '🔧', kind: 'expense', color: '#3B82F6', envelope_monthly: 0, archived: false },
    { id: 'c_utils', user_id: 1, name: 'Коммуналка', icon: '🏠', kind: 'expense', color: '#16A34A', envelope_monthly: 0, archived: false },
    { id: 'c_rent', user_id: 1, name: 'Аренда', icon: '🏘️', kind: 'expense', color: '#6D28D9', envelope_monthly: 0, archived: false },
    { id: 'c_mobile', user_id: 1, name: 'Связь', icon: '📱', kind: 'expense', color: '#8B5CF6', envelope_monthly: 0, archived: false },
    { id: 'c_subs', user_id: 1, name: 'Подписки', icon: '🔁', kind: 'expense', color: '#EC4899', envelope_monthly: 0, archived: false },
    { id: 'c_clothes', user_id: 1, name: 'Одежда', icon: '🛍️', kind: 'expense', color: '#F472B6', envelope_monthly: 0, archived: false },
    { id: 'c_market', user_id: 1, name: 'Маркетплейсы', icon: '📦', kind: 'expense', color: '#FB923C', envelope_monthly: 0, archived: false },
    { id: 'c_health', user_id: 1, name: 'Здоровье', icon: '💊', kind: 'expense', color: '#14B8A6', envelope_monthly: 0, archived: false },
    { id: 'c_sport', user_id: 1, name: 'Спорт', icon: '🏋️', kind: 'expense', color: '#22C55E', envelope_monthly: 0, archived: false },
    { id: 'c_fun', user_id: 1, name: 'Развлечения', icon: '🎮', kind: 'expense', color: '#A855F7', envelope_monthly: 0, archived: false },
    { id: 'c_travel', user_id: 1, name: 'Путешествия', icon: '✈️', kind: 'expense', color: '#0EA5E9', envelope_monthly: 0, archived: false },
    { id: 'c_gifts', user_id: 1, name: 'Подарки', icon: '🎁', kind: 'expense', color: '#E11D48', envelope_monthly: 0, archived: false },
    { id: 'c_pets', user_id: 1, name: 'Питомцы', icon: '🐾', kind: 'expense', color: '#84CC16', envelope_monthly: 0, archived: false },
    { id: 'c_edu', user_id: 1, name: 'Образование', icon: '📚', kind: 'expense', color: '#6366F1', envelope_monthly: 0, archived: false },
    { id: 'c_fee', user_id: 1, name: 'Комиссии', icon: '💳', kind: 'expense', color: '#94A3B8', envelope_monthly: 0, archived: false },
    { id: 'c_other', user_id: 1, name: 'Прочее', icon: '🗂️', kind: 'expense', color: '#8B87A0', envelope_monthly: 0, archived: false },
    { id: 'c_salary', user_id: 1, name: 'Зарплата', icon: '💼', kind: 'income', color: '#16A34A', envelope_monthly: 0, archived: false },
    { id: 'c_freelance', user_id: 1, name: 'Фриланс', icon: '🧑‍💻', kind: 'income', color: '#0EA5E9', envelope_monthly: 0, archived: false },
    { id: 'c_sale', user_id: 1, name: 'Продажа', icon: '🏷️', kind: 'income', color: '#F59E0B', envelope_monthly: 0, archived: false },
    { id: 'c_present', user_id: 1, name: 'Подарок', icon: '🎀', kind: 'income', color: '#EC4899', envelope_monthly: 0, archived: false },
    { id: 'c_cashback', user_id: 1, name: 'Кэшбэк', icon: '🪙', kind: 'income', color: '#EAB308', envelope_monthly: 0, archived: false },
    { id: 'c_interest', user_id: 1, name: 'Проценты', icon: '🏦', kind: 'income', color: '#3B82F6', envelope_monthly: 0, archived: false },
    { id: 'c_debtback', user_id: 1, name: 'Возврат долга', icon: '🤝', kind: 'income', color: '#22C55E', envelope_monthly: 0, archived: false },
    { id: 'c_incother', user_id: 1, name: 'Прочее', icon: '✨', kind: 'income', color: '#8B87A0', envelope_monthly: 0, archived: false },
  ],
  schedules: [
    { id: 's_salary', user_id: 1, kind: 'income', name: 'Зарплата', category_id: 'c_salary', account_id: 'a_card', amount: 240000, currency: 'BYN', rrule: { t: 'monthly', day: 25 }, paused: false },
    { id: 's_advance', user_id: 1, kind: 'income', name: 'Аванс', category_id: 'c_salary', account_id: 'a_card', amount: 110000, currency: 'BYN', rrule: { t: 'monthly', day: 10 }, paused: false },
    { id: 's_rent', user_id: 1, kind: 'payment', name: 'Аренда', category_id: 'c_rent', account_id: 'a_card', amount: 60000, currency: 'BYN', rrule: { t: 'monthly', day: 1 }, paused: false },
    { id: 's_utils', user_id: 1, kind: 'payment', name: 'Коммуналка', category_id: 'c_utils', account_id: 'a_card', amount: 14500, currency: 'BYN', rrule: { t: 'monthly', day: 25 }, paused: false },
    { id: 's_net', user_id: 1, kind: 'payment', name: 'Интернет', category_id: 'c_mobile', account_id: 'a_card', amount: 4500, currency: 'BYN', rrule: { t: 'monthly', day: 15 }, paused: false },
    { id: 's_mobile', user_id: 1, kind: 'payment', name: 'Мобильный', category_id: 'c_mobile', account_id: 'a_card', amount: 2500, currency: 'BYN', rrule: { t: 'monthly', day: 12 }, paused: false },
    { id: 's_nflx', user_id: 1, kind: 'payment', name: 'Netflix', category_id: 'c_subs', account_id: 'a_usd', amount: 1599, currency: 'USD', rrule: { t: 'monthly', day: 28 }, paused: false },
    { id: 's_icloud', user_id: 1, kind: 'payment', name: 'iCloud', category_id: 'c_subs', account_id: 'a_card', amount: 299, currency: 'USD', rrule: { t: 'monthly', day: 5 }, paused: false },
    { id: 's_gym', user_id: 1, kind: 'payment', name: 'Спортзал', category_id: 'c_sport', account_id: 'a_card', amount: 6000, currency: 'BYN', rrule: { t: 'monthly', day: 3 }, paused: false },
    { id: 's_ins', user_id: 1, kind: 'payment', name: 'Страховка авто', category_id: 'c_car', account_id: 'a_card', amount: 24000, currency: 'BYN', rrule: { t: 'yearly', month: 3, day: 15 }, paused: false },
  ],
  events: [
    // ── История (paid) ──
    ...hist('2026-06', [['e_jun_rent', 's_rent', 'payment', 'Аренда', 'c_rent', 60000, 'BYN', '2026-06-01'], ['e_jun_sal', 's_salary', 'income', 'Зарплата', 'c_salary', 225000, 'BYN', '2026-06-25'], ['e_jun_var', null, 'oneoff_exp', 'Переменные траты', 'c_food', 58900, 'BYN', '2026-06-20']]),
    ...hist('2026-07', [['e_jul_rent', 's_rent', 'payment', 'Аренда', 'c_rent', 60000, 'BYN', '2026-07-01'], ['e_jul_adv', 's_advance', 'income', 'Аванс', 'c_salary', 105000, 'BYN', '2026-07-10'], ['e_jul_sal', 's_salary', 'income', 'Зарплата', 'c_salary', 228000, 'BYN', '2026-07-25'], ['e_jul_util', 's_utils', 'payment', 'Коммуналка', 'c_utils', 14500, 'BYN', '2026-07-25'], ['e_jul_var', null, 'oneoff_exp', 'Переменные траты', 'c_food', 62100, 'BYN', '2026-07-20']]),
    ...hist('2026-08', [['e_aug_rent', 's_rent', 'payment', 'Аренда', 'c_rent', 60000, 'BYN', '2026-08-01'], ['e_aug_adv', 's_advance', 'income', 'Аванс', 'c_salary', 110000, 'BYN', '2026-08-10'], ['e_aug_sal', 's_salary', 'income', 'Зарплата', 'c_salary', 230000, 'BYN', '2026-08-25'], ['e_aug_util', 's_utils', 'payment', 'Коммуналка', 'c_utils', 14500, 'BYN', '2026-08-25'], ['e_aug_var', null, 'oneoff_exp', 'Переменные траты', 'c_food', 69300, 'BYN', '2026-08-20']]),
    ...hist('2026-09', [['e_sep_rent', 's_rent', 'payment', 'Аренда', 'c_rent', 60000, 'BYN', '2026-09-01'], ['e_sep_adv', 's_advance', 'income', 'Аванс', 'c_salary', 110000, 'BYN', '2026-09-10'], ['e_sep_sal', 's_salary', 'income', 'Зарплата', 'c_salary', 235000, 'BYN', '2026-09-25'], ['e_sep_util', 's_utils', 'payment', 'Коммуналка', 'c_utils', 14500, 'BYN', '2026-09-25'], ['e_sep_net', 's_net', 'payment', 'Интернет', 'c_mobile', 4500, 'BYN', '2026-09-15'], ['e_sep_var', null, 'oneoff_exp', 'Переменные траты', 'c_food', 64800, 'BYN', '2026-09-20']]),
    ...hist('2026-10', [['e_oct_rent', 's_rent', 'payment', 'Аренда', 'c_rent', 60000, 'BYN', '2026-10-01'], ['e_oct_gym', 's_gym', 'payment', 'Спортзал', 'c_sport', 6000, 'BYN', '2026-10-03'], ['e_oct_adv', 's_advance', 'income', 'Аванс', 'c_salary', 110000, 'BYN', '2026-10-10'], ['e_oct_mob', 's_mobile', 'payment', 'Мобильный', 'c_mobile', 2500, 'BYN', '2026-10-12'], ['e_oct_net', 's_net', 'payment', 'Интернет', 'c_mobile', 4500, 'BYN', '2026-10-15'], ['e_oct_sal', 's_salary', 'income', 'Зарплата', 'c_salary', 240000, 'BYN', '2026-10-25'], ['e_oct_util', 's_utils', 'payment', 'Коммуналка', 'c_utils', 14500, 'BYN', '2026-10-25'], ['e_oct_var', null, 'oneoff_exp', 'Переменные траты', 'c_food', 71200, 'BYN', '2026-10-20']]),
    ...hist('2026-11', [['e_nov_rent', 's_rent', 'payment', 'Аренда', 'c_rent', 60000, 'BYN', '2026-11-01'], ['e_nov_gym', 's_gym', 'payment', 'Спортзал', 'c_sport', 6000, 'BYN', '2026-11-03'], ['e_nov_icld', 's_icloud', 'payment', 'iCloud', 'c_subs', 299, 'USD', '2026-11-05'], ['e_nov_adv', 's_advance', 'income', 'Аванс', 'c_salary', 110000, 'BYN', '2026-11-10'], ['e_nov_mob', 's_mobile', 'payment', 'Мобильный', 'c_mobile', 2500, 'BYN', '2026-11-12'], ['e_nov_net', 's_net', 'payment', 'Интернет', 'c_mobile', 4500, 'BYN', '2026-11-15'], ['e_nov_sal', 's_salary', 'income', 'Зарплата', 'c_salary', 240000, 'BYN', '2026-11-25'], ['e_nov_util', 's_utils', 'payment', 'Коммуналка', 'c_utils', 14500, 'BYN', '2026-11-25'], ['e_nov_nflx', 's_nflx', 'payment', 'Netflix', 'c_subs', 1599, 'USD', '2026-11-28'], ['e_nov_var', null, 'oneoff_exp', 'Переменные траты', 'c_food', 68500, 'BYN', '2026-11-20']]),
    // ── Декабрь: оплачено в этом месяце ──
    ...hist('2026-12', [['e_dec_rent', 's_rent', 'payment', 'Аренда', 'c_rent', 60000, 'BYN', '2026-12-01'], ['e_dec_gym', 's_gym', 'payment', 'Спортзал', 'c_sport', 6000, 'BYN', '2026-12-03'], ['e_dec_icld', 's_icloud', 'payment', 'iCloud', 'c_subs', 299, 'USD', '2026-12-05'], ['e_dec_adv', 's_advance', 'income', 'Аванс', 'c_salary', 110000, 'BYN', '2026-12-10']]),
    // ── Pending (будущее + просрочка «Мобильный» 12.12) ──
    pend('e_p_mob', 's_mobile', 'payment', 'Мобильный', 'c_mobile', 'a_card', 2500, 'BYN', '2026-12-12'),
    pend('e_p_net', 's_net', 'payment', 'Интернет', 'c_mobile', 'a_card', 4500, 'BYN', '2026-12-15'),
    pend('e_p_repair', null, 'oneoff_exp', 'Ремонт авто', 'c_car', 'a_card', 48000, 'BYN', '2026-12-21'),
    pend('e_p_sal', 's_salary', 'income', 'Зарплата', 'c_salary', 'a_card', 240000, 'BYN', '2026-12-25'),
    pend('e_p_util', 's_utils', 'payment', 'Коммуналка', 'c_utils', 'a_card', 14500, 'BYN', '2026-12-25'),
    pend('e_p_nflx', 's_nflx', 'payment', 'Netflix', 'c_subs', 'a_usd', 1599, 'USD', '2026-12-28'),
    pend('e_p_gift', null, 'oneoff_exp', 'Подарок к Новому году', 'c_gifts', 'a_card', 8000, 'BYN', '2026-12-26'),
    pend('e_jan_rent', 's_rent', 'payment', 'Аренда', 'c_rent', 'a_card', 60000, 'BYN', '2027-01-01'),
    pend('e_jan_gym', 's_gym', 'payment', 'Спортзал', 'c_sport', 'a_card', 6000, 'BYN', '2027-01-03'),
    pend('e_jan_icld', 's_icloud', 'payment', 'iCloud', 'c_subs', 'a_card', 299, 'USD', '2027-01-05'),
    pend('e_jan_adv', 's_advance', 'income', 'Аванс', 'c_salary', 'a_card', 110000, 'BYN', '2027-01-10'),
    pend('e_jan_mob', 's_mobile', 'payment', 'Мобильный', 'c_mobile', 'a_card', 2500, 'BYN', '2027-01-12'),
    pend('e_jan_net', 's_net', 'payment', 'Интернет', 'c_mobile', 'a_card', 4500, 'BYN', '2027-01-15'),
    pend('e_jan_sal', 's_salary', 'income', 'Зарплата', 'c_salary', 'a_card', 240000, 'BYN', '2027-01-25'),
    pend('e_jan_util', 's_utils', 'payment', 'Коммуналка', 'c_utils', 'a_card', 14500, 'BYN', '2027-01-25'),
    pend('e_mar_ins', 's_ins', 'payment', 'Страховка авто', 'c_car', 'a_card', 24000, 'BYN', '2027-03-15'),
  ],
  debts: [
    { id: 'd_owe_friend', user_id: 1, direction: 'owe', person: 'Друг Денис', amount: 20000, remaining: 20000, currency: 'USD', due_date: '2026-12-23', note: 'Занял на ремонт телефона' },
    { id: 'd_owed_colle', user_id: 1, direction: 'owed', person: 'Коллега Марина', amount: 30000, remaining: 30000, currency: 'BYN', due_date: '2027-01-01', note: 'За совместную поездку' },
  ],
};

type HistRow = [string, string | null, 'payment' | 'income' | 'oneoff_exp', string, string, number, CurrencyAlias, string];
type CurrencyAlias = import('../lib/types').Currency;

function hist(_month: string, rows: HistRow[]) {
  return rows.map(([id, sid, kind, name, cat, amount, currency, date]) => ({
    id,
    user_id: 1,
    schedule_id: sid,
    kind,
    name,
    category_id: cat,
    account_id: 'a_card',
    to_account_id: null,
    amount,
    currency,
    date,
    status: 'paid' as const,
    paid_at: date + 'T09:00:00Z',
    debt_id: null,
    note: null,
    updated_at: date + 'T09:00:00Z',
  }));
}

function pend(id: string, sid: string | null, kind: 'payment' | 'income' | 'oneoff_exp', name: string, cat: string, acc: string, amount: number, currency: CurrencyAlias, date: string) {
  return {
    id,
    user_id: 1,
    schedule_id: sid,
    kind,
    name,
    category_id: cat,
    account_id: acc,
    to_account_id: null,
    amount,
    currency,
    date,
    status: 'pending' as const,
    paid_at: null,
    debt_id: null,
    note: null,
    updated_at: '2026-12-17T09:00:00Z',
  };
}
