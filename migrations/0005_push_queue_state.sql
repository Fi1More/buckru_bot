-- Состояние доставки push_queue: атомарный claim, ретраи с backoff и терминальные ошибки.
ALTER TABLE push_queue ADD COLUMN claimed_at TEXT;
ALTER TABLE push_queue ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE push_queue ADD COLUMN next_attempt_at TEXT;
ALTER TABLE push_queue ADD COLUMN failed_at TEXT;
ALTER TABLE push_queue ADD COLUMN last_error_code INTEGER;
ALTER TABLE push_queue ADD COLUMN last_error TEXT;
CREATE INDEX IF NOT EXISTS idx_push_queue_due ON push_queue(sent_at, failed_at, send_after);
