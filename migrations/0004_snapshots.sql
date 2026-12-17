-- Снапшот фронтенд-стора целиком (истина для UI) + реляционная проекция для бота/cron.
CREATE TABLE IF NOT EXISTS snapshots (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
