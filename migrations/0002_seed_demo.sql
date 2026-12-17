-- Buckly: сид демо-данных для пользователя 1 (Demo User)
-- Сценарий: до зарплаты (25 дек) — кассовый разрыв (~ -30 BYN на 20 декабря),
-- маскот worried, алерт на Главной. Все суммы в копейках.

INSERT OR REPLACE INTO users (id, first_name, last_name, username, created_at)
VALUES (1, 'Демо', 'Пользователь', 'demo', '2026-06-01 10:00:00');

-- ── Курсы ───────────────────────────────────────────────
INSERT OR REPLACE INTO rates (currency, rate_to_byn, updated_at) VALUES
  ('USD', 3.2850, '2026-12-17 09:00:00'),
  ('RUB', 0.0355, '2026-12-17 09:00:00');

-- ── Настройки ───────────────────────────────────────────
INSERT OR REPLACE INTO settings (user_id, base_currency, push_time, early_reminder,
  payments_view, safety_buffer, privacy, sound, mc_spread)
VALUES (1, 'BYN', '09:00', 1, 'calendar', 15000, 0, 1, 25);

-- ── Счета ───────────────────────────────────────────────
INSERT OR REPLACE INTO accounts (id, user_id, name, icon, currency, type, balance, target, archived) VALUES
  ('a_card',  1, 'Карта',      '💳', 'BYN', 'card', 124050, NULL,   0),
  ('a_cash',  1, 'Наличные Br','💵', 'BYN', 'cash',  18000, NULL,   0),
  ('a_usd',   1, 'Наличные $', '💵', 'USD', 'cash',  35000, NULL,   0),
  ('a_vac',   1, 'Отпуск',     '🏝️', 'USD', 'goal',  62000, 150000, 0),
  ('a_buf',   1, 'Подушка',    '🛟', 'BYN', 'goal',  40000, 300000, 0);

-- ── Категории: расходы ──────────────────────────────────
INSERT OR REPLACE INTO categories (id, user_id, name, icon, kind, color, envelope_monthly, archived) VALUES
  ('c_food',    1, 'Продукты',      '🍔', 'expense', '#7C3AED', 70000, 0),
  ('c_cafe',    1, 'Кафе',          '☕', 'expense', '#C026D3', 0, 0),
  ('c_fuel',    1, 'Топливо',       '⛽', 'expense', '#F59E0B', 25000, 0),
  ('c_taxi',    1, 'Такси',         '🚕', 'expense', '#EF4444', 0, 0),
  ('c_car',     1, 'Авто',          '🔧', 'expense', '#3B82F6', 0, 0),
  ('c_utils',   1, 'Коммуналка',    '🏠', 'expense', '#16A34A', 0, 0),
  ('c_rent',    1, 'Аренда',        '🏘️', 'expense', '#6D28D9', 0, 0),
  ('c_mobile',  1, 'Связь',         '📱', 'expense', '#8B5CF6', 0, 0),
  ('c_subs',    1, 'Подписки',      '🔁', 'expense', '#EC4899', 0, 0),
  ('c_clothes', 1, 'Одежда',        '🛍️', 'expense', '#F472B6', 0, 0),
  ('c_market',  1, 'Маркетплейсы',  '📦', 'expense', '#FB923C', 0, 0),
  ('c_health',  1, 'Здоровье',      '💊', 'expense', '#14B8A6', 0, 0),
  ('c_sport',   1, 'Спорт',         '🏋️', 'expense', '#22C55E', 0, 0),
  ('c_fun',     1, 'Развлечения',   '🎮', 'expense', '#A855F7', 0, 0),
  ('c_travel',  1, 'Путешествия',   '✈️', 'expense', '#0EA5E9', 0, 0),
  ('c_gifts',   1, 'Подарки',       '🎁', 'expense', '#E11D48', 0, 0),
  ('c_pets',    1, 'Питомцы',       '🐾', 'expense', '#84CC16', 0, 0),
  ('c_edu',     1, 'Образование',   '📚', 'expense', '#6366F1', 0, 0),
  ('c_fee',     1, 'Комиссии',      '💳', 'expense', '#94A3B8', 0, 0),
  ('c_other',   1, 'Прочее',        '🗂️', 'expense', '#8B87A0', 0, 0);

-- ── Категории: доходы ───────────────────────────────────
INSERT OR REPLACE INTO categories (id, user_id, name, icon, kind, color, envelope_monthly, archived) VALUES
  ('c_salary',  1, 'Зарплата',      '💼', 'income', '#16A34A', 0, 0),
  ('c_freelance',1,'Фриланс',       '🧑‍💻', 'income', '#0EA5E9', 0, 0),
  ('c_sale',    1, 'Продажа',       '🏷️', 'income', '#F59E0B', 0, 0),
  ('c_present', 1, 'Подарок',       '🎀', 'income', '#EC4899', 0, 0),
  ('c_cashback',1, 'Кэшбэк',        '🪙', 'income', '#EAB308', 0, 0),
  ('c_interest',1, 'Проценты',      '🏦', 'income', '#3B82F6', 0, 0),
  ('c_debtback',1, 'Возврат долга', '🤝', 'income', '#22C55E', 0, 0),
  ('c_incother',1, 'Прочее',        '✨', 'income', '#8B87A0', 0, 0);

-- ── Расписания (серии) ──────────────────────────────────
INSERT OR REPLACE INTO schedules (id, user_id, kind, name, category_id, account_id, amount, currency, rrule, paused) VALUES
  ('s_salary', 1, 'income',  'Зарплата',   'c_salary', 'a_card', 240000, 'BYN', '{"t":"monthly","day":25}', 0),
  ('s_advance',1, 'income',  'Аванс',      'c_salary', 'a_card', 110000, 'BYN', '{"t":"monthly","day":10}', 0),
  ('s_rent',   1, 'payment', 'Аренда',     'c_rent',   'a_card',  60000, 'BYN', '{"t":"monthly","day":1}',  0),
  ('s_utils',  1, 'payment', 'Коммуналка', 'c_utils',  'a_card',  14500, 'BYN', '{"t":"monthly","day":25}', 0),
  ('s_net',    1, 'payment', 'Интернет',   'c_mobile', 'a_card',   4500, 'BYN', '{"t":"monthly","day":15}', 0),
  ('s_mobile', 1, 'payment', 'Мобильный',  'c_mobile', 'a_card',   2500, 'BYN', '{"t":"monthly","day":12}', 0),
  ('s_nflx',   1, 'payment', 'Netflix',    'c_subs',   'a_usd',    1599, 'USD', '{"t":"monthly","day":28}', 0),
  ('s_icloud', 1, 'payment', 'iCloud',     'c_subs',   'a_card',    299, 'USD', '{"t":"monthly","day":5}',  0),
  ('s_gym',    1, 'payment', 'Спортзал',   'c_sport',  'a_card',   6000, 'BYN', '{"t":"monthly","day":3}',  0),
  ('s_ins',    1, 'payment', 'Страховка авто','c_car', 'a_card',  24000, 'BYN', '{"t":"yearly","month":3,"day":15}', 0);

-- ── События: история ноября/декабря (paid) + будущие pending ──
-- Ноябрь (история для аналитики)
INSERT OR REPLACE INTO events (id, user_id, schedule_id, kind, name, category_id, account_id, amount, currency, date, status, paid_at) VALUES
  ('e_nov_rent',   1, 's_rent',    'payment', 'Аренда',      'c_rent',   'a_card', 60000, 'BYN', '2026-11-01', 'paid', '2026-11-01T09:12:00Z'),
  ('e_nov_gym',    1, 's_gym',     'payment', 'Спортзал',    'c_sport',  'a_card',  6000, 'BYN', '2026-11-03', 'paid', '2026-11-03T08:30:00Z'),
  ('e_nov_icloud', 1, 's_icloud',  'payment', 'iCloud',      'c_subs',   'a_card',   299, 'USD', '2026-11-05', 'paid', '2026-11-05T00:05:00Z'),
  ('e_nov_net',    1, 's_net',     'payment', 'Интернет',    'c_mobile', 'a_card',  4500, 'BYN', '2026-11-15', 'paid', '2026-11-15T10:00:00Z'),
  ('e_nov_mob',    1, 's_mobile',  'payment', 'Мобильный',   'c_mobile', 'a_card',  2500, 'BYN', '2026-11-12', 'paid', '2026-11-12T12:00:00Z'),
  ('e_nov_adv',    1, 's_advance', 'income',  'Аванс',       'c_salary', 'a_card', 110000,'BYN', '2026-11-10', 'paid', '2026-11-10T09:00:00Z'),
  ('e_nov_sal',    1, 's_salary',  'income',  'Зарплата',    'c_salary', 'a_card', 240000,'BYN', '2026-11-25', 'paid', '2026-11-25T09:00:00Z'),
  ('e_nov_utils',  1, 's_utils',   'payment', 'Коммуналка',  'c_utils',  'a_card', 14500, 'BYN', '2026-11-25', 'paid', '2026-11-25T11:00:00Z'),
  ('e_nov_nflx',   1, 's_nflx',    'payment', 'Netflix',     'c_subs',   'a_usd',   1599, 'USD', '2026-11-28', 'paid', '2026-11-28T00:10:00Z'),
  ('e_nov_var',    1, NULL,        'oneoff_exp','Переменные траты','c_food','a_card', 68500, 'BYN', '2026-11-20', 'paid', '2026-11-20T18:00:00Z'),
  -- Октябрь
  ('e_oct_rent',   1, 's_rent',    'payment', 'Аренда',      'c_rent',   'a_card', 60000, 'BYN', '2026-10-01', 'paid', '2026-10-01T09:00:00Z'),
  ('e_oct_gym',    1, 's_gym',     'payment', 'Спортзал',    'c_sport',  'a_card',  6000, 'BYN', '2026-10-03', 'paid', '2026-10-03T09:00:00Z'),
  ('e_oct_net',    1, 's_net',     'payment', 'Интернет',    'c_mobile', 'a_card',  4500, 'BYN', '2026-10-15', 'paid', '2026-10-15T09:00:00Z'),
  ('e_oct_mob',    1, 's_mobile',  'payment', 'Мобильный',   'c_mobile', 'a_card',  2500, 'BYN', '2026-10-12', 'paid', '2026-10-12T09:00:00Z'),
  ('e_oct_adv',    1, 's_advance', 'income',  'Аванс',       'c_salary', 'a_card', 110000,'BYN', '2026-10-10', 'paid', '2026-10-10T09:00:00Z'),
  ('e_oct_sal',    1, 's_salary',  'income',  'Зарплата',    'c_salary', 'a_card', 240000,'BYN', '2026-10-25', 'paid', '2026-10-25T09:00:00Z'),
  ('e_oct_utils',  1, 's_utils',   'payment', 'Коммуналка',  'c_utils',  'a_card', 14500, 'BYN', '2026-10-25', 'paid', '2026-10-25T09:00:00Z'),
  ('e_oct_var',    1, NULL,        'oneoff_exp','Переменные траты','c_food','a_card', 71200, 'BYN', '2026-10-20', 'paid', '2026-10-20T18:00:00Z'),
  -- Сентябрь
  ('e_sep_rent',   1, 's_rent',    'payment', 'Аренда',      'c_rent',   'a_card', 60000, 'BYN', '2026-09-01', 'paid', '2026-09-01T09:00:00Z'),
  ('e_sep_net',    1, 's_net',     'payment', 'Интернет',    'c_mobile', 'a_card',  4500, 'BYN', '2026-09-15', 'paid', '2026-09-15T09:00:00Z'),
  ('e_sep_adv',    1, 's_advance', 'income',  'Аванс',       'c_salary', 'a_card', 110000,'BYN', '2026-09-10', 'paid', '2026-09-10T09:00:00Z'),
  ('e_sep_sal',    1, 's_salary',  'income',  'Зарплата',    'c_salary', 'a_card', 235000,'BYN', '2026-09-25', 'paid', '2026-09-25T09:00:00Z'),
  ('e_sep_utils',  1, 's_utils',   'payment', 'Коммуналка',  'c_utils',  'a_card', 14500, 'BYN', '2026-09-25', 'paid', '2026-09-25T09:00:00Z'),
  ('e_sep_var',    1, NULL,        'oneoff_exp','Переменные траты','c_food','a_card', 64800, 'BYN', '2026-09-20', 'paid', '2026-09-20T18:00:00Z'),
  -- Август
  ('e_aug_rent',   1, 's_rent',    'payment', 'Аренда',      'c_rent',   'a_card', 60000, 'BYN', '2026-08-01', 'paid', '2026-08-01T09:00:00Z'),
  ('e_aug_adv',    1, 's_advance', 'income',  'Аванс',       'c_salary', 'a_card', 110000,'BYN', '2026-08-10', 'paid', '2026-08-10T09:00:00Z'),
  ('e_aug_sal',    1, 's_salary',  'income',  'Зарплата',    'c_salary', 'a_card', 230000,'BYN', '2026-08-25', 'paid', '2026-08-25T09:00:00Z'),
  ('e_aug_utils',  1, 's_utils',   'payment', 'Коммуналка',  'c_utils',  'a_card', 14500, 'BYN', '2026-08-25', 'paid', '2026-08-25T09:00:00Z'),
  ('e_aug_var',    1, NULL,        'oneoff_exp','Переменные траты','c_food','a_card', 69300, 'BYN', '2026-08-20', 'paid', '2026-08-20T18:00:00Z'),
  -- Июль
  ('e_jul_rent',   1, 's_rent',    'payment', 'Аренда',      'c_rent',   'a_card', 60000, 'BYN', '2026-07-01', 'paid', '2026-07-01T09:00:00Z'),
  ('e_jul_adv',    1, 's_advance', 'income',  'Аванс',       'c_salary', 'a_card', 105000,'BYN', '2026-07-10', 'paid', '2026-07-10T09:00:00Z'),
  ('e_jul_sal',    1, 's_salary',  'income',  'Зарплата',    'c_salary', 'a_card', 228000,'BYN', '2026-07-25', 'paid', '2026-07-25T09:00:00Z'),
  ('e_jul_utils',  1, 's_utils',   'payment', 'Коммуналка',  'c_utils',  'a_card', 14500, 'BYN', '2026-07-25', 'paid', '2026-07-25T09:00:00Z'),
  ('e_jul_var',    1, NULL,        'oneoff_exp','Переменные траты','c_food','a_card', 62100, 'BYN', '2026-07-20', 'paid', '2026-07-20T18:00:00Z'),
  -- Июнь
  ('e_jun_rent',   1, 's_rent',    'payment', 'Аренда',      'c_rent',   'a_card', 60000, 'BYN', '2026-06-01', 'paid', '2026-06-01T09:00:00Z'),
  ('e_jun_sal',    1, 's_salary',  'income',  'Зарплата',    'c_salary', 'a_card', 225000,'BYN', '2026-06-25', 'paid', '2026-06-25T09:00:00Z'),
  ('e_jun_var',    1, NULL,        'oneoff_exp','Переменные траты','c_food','a_card', 58900, 'BYN', '2026-06-20', 'paid', '2026-06-20T18:00:00Z');

-- Декабрь: оплаченные события месяца (балансы уже учитывают их)
INSERT OR REPLACE INTO events (id, user_id, schedule_id, kind, name, category_id, account_id, amount, currency, date, status, paid_at) VALUES
  ('e_dec_rent',   1, 's_rent',    'payment', 'Аренда',      'c_rent',   'a_card', 60000, 'BYN', '2026-12-01', 'paid', '2026-12-01T09:00:00Z'),
  ('e_dec_gym',    1, 's_gym',     'payment', 'Спортзал',    'c_sport',  'a_card',  6000, 'BYN', '2026-12-03', 'paid', '2026-12-03T09:00:00Z'),
  ('e_dec_icloud', 1, 's_icloud',  'payment', 'iCloud',      'c_subs',   'a_card',   299, 'USD', '2026-12-05', 'paid', '2026-12-05T00:05:00Z'),
  ('e_dec_adv',    1, 's_advance', 'income',  'Аванс',       'c_salary', 'a_card', 110000,'BYN', '2026-12-10', 'paid', '2026-12-10T09:00:00Z');

-- Декабрь/январь: pending (будущее + просрочка)
INSERT OR REPLACE INTO events (id, user_id, schedule_id, kind, name, category_id, account_id, amount, currency, date, status) VALUES
  ('e_p_mob',    1, 's_mobile',  'payment', 'Мобильный',  'c_mobile', 'a_card',  2500, 'BYN', '2026-12-12', 'pending'), -- ПРОСРОЧЕН
  ('e_p_net',    1, 's_net',     'payment', 'Интернет',   'c_mobile', 'a_card',  4500, 'BYN', '2026-12-15', 'pending'),
  ('e_p_repair', 1, NULL,        'oneoff_exp','Ремонт авто','c_car',  'a_card', 48000, 'BYN', '2026-12-21', 'pending'),
  ('e_p_sal',    1, 's_salary',  'income',  'Зарплата',   'c_salary', 'a_card', 240000,'BYN','2026-12-25', 'pending'),
  ('e_p_utils',  1, 's_utils',   'payment', 'Коммуналка', 'c_utils',  'a_card', 14500, 'BYN', '2026-12-25', 'pending'),
  ('e_p_nflx',   1, 's_nflx',    'payment', 'Netflix',    'c_subs',   'a_usd',   1599, 'USD', '2026-12-28', 'pending'),
  ('e_p_gift',   1, NULL,        'oneoff_exp','Подарок к Новому году','c_gifts','a_card', 8000, 'BYN', '2026-12-26', 'pending'),
  ('e_jan_rent', 1, 's_rent',    'payment', 'Аренда',     'c_rent',   'a_card', 60000, 'BYN', '2027-01-01', 'pending'),
  ('e_jan_gym',  1, 's_gym',     'payment', 'Спортзал',   'c_sport',  'a_card',  6000, 'BYN', '2027-01-03', 'pending'),
  ('e_jan_icld', 1, 's_icloud',  'payment', 'iCloud',     'c_subs',   'a_card',   299, 'USD', '2027-01-05', 'pending'),
  ('e_jan_adv',  1, 's_advance', 'income',  'Аванс',      'c_salary', 'a_card', 110000,'BYN','2027-01-10', 'pending'),
  ('e_jan_mob',  1, 's_mobile',  'payment', 'Мобильный',  'c_mobile', 'a_card',  2500, 'BYN', '2027-01-12', 'pending'),
  ('e_jan_net',  1, 's_net',     'payment', 'Интернет',   'c_mobile', 'a_card',  4500, 'BYN', '2027-01-15', 'pending'),
  ('e_jan_sal',  1, 's_salary',  'income',  'Зарплата',   'c_salary', 'a_card', 240000,'BYN','2027-01-25', 'pending'),
  ('e_jan_util', 1, 's_utils',   'payment', 'Коммуналка', 'c_utils',  'a_card', 14500, 'BYN', '2027-01-25', 'pending'),
  ('e_mar_ins',  1, 's_ins',     'payment', 'Страховка авто','c_car', 'a_card', 24000, 'BYN', '2027-03-15', 'pending');

-- ── Долги ───────────────────────────────────────────────
INSERT OR REPLACE INTO debts (id, user_id, direction, person, amount, remaining, currency, due_date, note) VALUES
  ('d_owe_friend', 1, 'owe',  'Друг Денис',      20000, 20000, 'USD', '2026-12-23', 'Занял на ремонт телефона'),
  ('d_owed_colle', 1, 'owed', 'Коллега Марина',  30000, 30000, 'BYN', '2027-01-01', 'За совместную поездку');

-- ── Marks: серии сгенерированы до конца марта 2027 ──────
INSERT OR REPLACE INTO gen_marks (user_id, schedule_id, until_date) VALUES
  (1,'s_salary','2027-03-31'),(1,'s_advance','2027-03-31'),(1,'s_rent','2027-03-31'),
  (1,'s_utils','2027-03-31'),(1,'s_net','2027-03-31'),(1,'s_mobile','2027-03-31'),
  (1,'s_nflx','2027-03-31'),(1,'s_icloud','2027-03-31'),(1,'s_gym','2027-03-31'),(1,'s_ins','2027-03-31');
