-- Одноразовая очистка демо/тестовых данных. users и rates не трогаем.
DELETE FROM push_queue;
DELETE FROM gen_marks;
DELETE FROM events;
DELETE FROM schedules;
DELETE FROM debts;
DELETE FROM accounts;
DELETE FROM categories;
DELETE FROM settings;
DELETE FROM snapshots;
