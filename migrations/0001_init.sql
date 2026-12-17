-- Buckly D1 schema (все суммы — целые копейки/центы)

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,            -- telegram user id
  first_name TEXT NOT NULL DEFAULT '',
  last_name TEXT NOT NULL DEFAULT '',
  username TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT '💳',
  currency TEXT NOT NULL CHECK (currency IN ('BYN','USD','RUB')),
  type TEXT NOT NULL CHECK (type IN ('card','cash','goal')),
  balance INTEGER NOT NULL DEFAULT 0,   -- копейки
  target INTEGER,                       -- копейки, для type=goal
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_accounts_user ON accounts(user_id, archived);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT '🗂️',
  kind TEXT NOT NULL CHECK (kind IN ('expense','income')),
  color TEXT NOT NULL DEFAULT '#7C3AED',
  envelope_monthly INTEGER NOT NULL DEFAULT 0, -- копейки/месяц, 0 = нет конверта
  archived INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_categories_user ON categories(user_id, archived);

CREATE TABLE IF NOT EXISTS schedules (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK (kind IN ('payment','income')),
  name TEXT NOT NULL,
  category_id TEXT REFERENCES categories(id),
  account_id TEXT REFERENCES accounts(id),
  amount INTEGER NOT NULL,               -- копейки
  currency TEXT NOT NULL DEFAULT 'BYN',
  rrule TEXT NOT NULL,                   -- JSON: {t:'monthly',day} | {t:'once',date} | {t:'everyN',n,anchor} | {t:'yearly',month,day}
  paused INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_schedules_user ON schedules(user_id);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  schedule_id TEXT REFERENCES schedules(id),  -- NULL => разовая операция
  kind TEXT NOT NULL CHECK (kind IN ('payment','income','oneoff_exp','oneoff_inc','transfer','debt_repay')),
  name TEXT NOT NULL,
  category_id TEXT REFERENCES categories(id),
  account_id TEXT REFERENCES accounts(id),
  to_account_id TEXT REFERENCES accounts(id),
  amount INTEGER NOT NULL,               -- копейки, всегда > 0
  currency TEXT NOT NULL DEFAULT 'BYN',
  date TEXT NOT NULL,                    -- YYYY-MM-DD (локальная дата Europe/Minsk)
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','skipped')),
  paid_at TEXT,
  debt_id TEXT,
  note TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_events_user_date ON events(user_id, date);
CREATE INDEX IF NOT EXISTS idx_events_schedule ON events(schedule_id);
CREATE INDEX IF NOT EXISTS idx_events_status ON events(user_id, status);

CREATE TABLE IF NOT EXISTS debts (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  direction TEXT NOT NULL CHECK (direction IN ('owe','owed')),
  person TEXT NOT NULL,
  amount INTEGER NOT NULL,               -- исходная сумма, копейки
  remaining INTEGER NOT NULL,            -- остаток, копейки
  currency TEXT NOT NULL DEFAULT 'BYN',
  due_date TEXT,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_debts_user ON debts(user_id, direction);

CREATE TABLE IF NOT EXISTS rates (
  currency TEXT PRIMARY KEY,             -- 'USD' | 'RUB'
  rate_to_byn REAL NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  base_currency TEXT NOT NULL DEFAULT 'BYN',
  push_time TEXT NOT NULL DEFAULT '09:00',
  early_reminder INTEGER NOT NULL DEFAULT 1,
  payments_view TEXT NOT NULL DEFAULT 'calendar' CHECK (payments_view IN ('calendar','list')),
  safety_buffer INTEGER NOT NULL DEFAULT 20000, -- копейки
  privacy INTEGER NOT NULL DEFAULT 0,
  sound INTEGER NOT NULL DEFAULT 1,
  mc_spread INTEGER NOT NULL DEFAULT 25           -- 5..50 %
);

-- До какой даты сгенерированы будущие occurrences для серии
CREATE TABLE IF NOT EXISTS gen_marks (
  user_id INTEGER NOT NULL REFERENCES users(id),
  schedule_id TEXT NOT NULL,
  until_date TEXT NOT NULL,
  PRIMARY KEY (user_id, schedule_id)
);

-- Очередь пушей бота (cron забирает и отправляет)
CREATE TABLE IF NOT EXISTS push_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  chat_id INTEGER NOT NULL,
  payload TEXT NOT NULL,                 -- JSON сообщения + inline-кнопки
  event_ids TEXT,                        -- через запятую, для callback
  send_after TEXT NOT NULL,              -- ISO datetime
  sent_at TEXT,
  UNIQUE(user_id, send_after, event_ids)
);
