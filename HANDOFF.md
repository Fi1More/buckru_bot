# HANDOFF — Buckru (Fi1More/buckru_bot)

Протокол новой сессии: прочитай этот файл (и `AGENTS.md`), затем
`git log --oneline -15` и `git status`. Продолжай с раздела «Next».
После каждой задачи: ревьюер → коммит → обнови этот файл (целиком).

## Проект
Telegram Mini App «дожить до зарплаты»: прогноз баланса по расписаниям платежей
и доходов, мультивалютность BYN/USD/RUB (все суммы — integer копейки), конверты
на переменные траты, долги (owe/owed), подушка безопасности. React + Vite,
кастомный CSS в src/index.css, стор src/store.ts (useSyncExternalStore).
LS-ключ `buckru_v3`; legacy-ключи (`buckly_react_v1`, `buckru_v1/v2`, `buckly_v1`)
удаляются при старте. Пустой старт: счетов/платежей/долгов нет, конверты и
подушка = 0 до ввода пользователя, курсы и справочник категорий остаются.
Бренд Buckru везде (UI, package.json, wrangler.toml, worker health).
Курсы: https://api.nbrb.by/exrates/rates?periodicity=0 (RUB приходит за 100 —
делить на Cur_Scale; кнопка обновления в шторке «Курсы» уже ходит в NBRB).
Safe area: src/lib/tg-viewport.ts + src/styles/safe-area.css, CSS-переменные
--tg-safe-*. Деплой фронта: .github/workflows/deploy.yml (npm ci → npm audit
prod → typecheck → build → GitHub Pages). Деплой воркера:
.github/workflows/deploy-worker.yml (при push в main при изменении worker/**,
wrangler.toml, migrations/**; применяет D1-миграции и деплоит worker).

## Решения (не переобсуждать)
- Пустой старт без демо; справочник категорий остаётся (это словарь, не данные).
  Демо-сценарий доступен только по явной кнопке «Посмотреть на демо-примере» /
  «Загрузить демо-пример» (loadDemo в store.ts); по умолчанию не грузится.
- «Сброс» = полная очистка, не пересоздание демо. CSV = buckru.csv.
- Оплата: бот шлёт в день платежа кнопки Оплатил / Позже / Не оплачено;
  время пуша настраивается; тумблер «раннее напоминание» за день.
- Аналитика с переключением валюты; офлайн-кэш + очередь мутаций (фаза бэкенда).
- Финмодель: детерминированный платёжный календарь + конверты + сглаживание
  по истории + Монте-Карло P10/P50/P90 (фаза 2). Никакого ML на трёх точках.
- Сводные величины (`free`, `liquid`, `goalsSum`, `owedSum`, `oweSum`,
  `pr.minVal`, `buffer`) хранятся в BYN-копейках; показ в `settings.base`
  только через `toBase(S, cByn)` (= `Math.round(fromB(S, cByn, base))`),
  ввод в базовой валюте — через `toB`; виджеты копилок — через `conv`.
  Суммы конкретных счетов/событий показываются в их собственной валюте.
- Безопасность (новое): Telegram initData проверяется только из
  `Authorization: tma ...` по официальному алгоритму (Web Crypto, constant-time);
  `X-Init-Data` и debug-роуты удалены. API пишет только валидированные snapshots
  (schema/refs/limits). CORS только для prod/dev origin, без wildcard.
  Webhook проверяет `X-Telegram-Bot-Api-Secret-Token`, размер и структуру Update.
  Rate limiting: опциональный binding `RATE_LIMITER` + in-memory fallback.
  Временный `/api/debug-cron` добавлялся только на время диагностики cron и
  удалён (2026-12-22) после проверки; в проде его нет.

## Сделано (фронтенд + бэкенд, main)
- Валюта: `effect()` конвертирует сумму события в валюту счёта через `conv()`
  (в т.ч. trf), `debtRepay()`/`goalDep()` — с конвертацией; клавиатуры
  долгов/копилок получают валюту долга/цели. Главная и ForecastChart
  показывают сводные агрегаты в базовой валюте через `toBase`, копилки —
  через `conv`. Аналитика считает разбивки в выбранной валюте.
- Клавиатура (`src/components/Keypad.tsx`, `KeypadSheet`): `allowZero` для
  buffer/баланса счёта/конверта категории (0 сохраняется), для платежей,
  доходов и цели копилки — строго > 0. Для flow с `cb`: вызов cb → закрытие
  именно слоя keypad (не закрывает новый слой, открытый cb) → тост
  подтверждения; для локальных полей формы `okToast` («Сумма обновлена»,
  «Баланс обновлён», «Цель обновлена», «Конверт обновлён»), для buffer —
  «Сохранено». Дубль тоста подавляется по монотонному `toast.id`.
  Баланс/цель существующего счёта из клавиатуры сохраняются в стор сразу
  (`update` + `markDirty`) при совпадении валюты и типа копилки; для нового
  счёта/смены валюты тост честный — «… в черновике — нажми «Сохранить»»
  (Undo последующего «Сохранить» не откатывает уже сохранённый из клавиатуры
  баланс — принятый NIT).
- Онбординг-визард `OnboardSheet` + `finishOnboard()`: шаг 1 счета+остатки
  (можно несколько, card/cash/goal, BYN/USD/RUB), шаг 2 доходы с датами
  (шаблоны Зарплата/Аванс/Фриланс), шаг 3 платежи 3–5 с датами (шаблоны).
  Каждый шаг можно пропустить; при существующем счёте старт с шага 2.
- Слоистые шторки: `BottomSheet` рендерит все `S.sheets` как `.sheetlayer`,
  активен только верхний слой, один `.scrim`, `closeSheet`/BackButton
  закрывают верхний слой. Empty-state: Главная (StartHome/HomeNoPlan),
  Платежи, Аналитика. CSV-экспорт `buckru.csv`. Reset сохраняет категории
  (env=0) и курсы.
- Серии платежей: `Schedule.ex` — удалённые/перенесённые вхождения не
  воскресают; редактирование «Только это событие» и «Все будущие» (смена
  repeat, даты, суммы), Undo со снимком домена (`Toast.snap`, `domainSnap`).
- **Платежи → Список (схлопывание серий + свайп-удаление + хаптика, коммит
  `0030cca`)**:
  - В режиме `list` одна строка на серию по `e.sch`, разовые (`e.sch == null`)
    — отдельно; группировка работает и без записи в `S.sch`. Представитель:
    просрочка → сегодня → ближайшее будущее; если все оплачены — последнее
    оплаченное. Подписи: «ежемесячно · N-го», «каждые N мес · N-го»,
    «ежегодно · D MMM», «разово», без расписания/удалённая — «серия удалена».
    Поиск/чипсы (`all/pay/inc/over/paid`) и сортировка (`date/dateD/amt`)
    применяются к схлопнутому списку: серия проходит, если подходит хотя бы
    одно событие, представитель выбирается среди подходящих. Календарь не
    менялся; `EvRow` на Главной/DaySheet остаётся без свайпа (свайп — только
    по opt-in пропам `swipeKey`/`onDelete`/`seriesLabel`).
  - Свайп влево пальцем/мышью (pointer events, `touch-action: pan-y`,
    блокировка оси: вертикаль отменяет жест и не перехватывает скролл),
    красная кнопка «Удалить» 90px, порог — половина ширины, снап 220ms
    `cubic-bezier`, без анимации при `prefers-reduced-motion`; открыта только
    одна строка; закрытие — тап по пустому месту/вертикальный скролл/другой
    свайп. Тап без свайпа открывает шторку; ✓ работает и не запускает свайп;
    удаление — только тапом по красной кнопке (скрытая кнопка недоступна
    фокусу/клику). Хаптик: `light` на открытие, `warning` на удаление.
  - Удаление серии (`delSeries` рядом с `delEvent`, через `update(..., true)`)
    удаляет все неоплаченные вхождения; оплаченная история сохраняется и
    схлопывается в «серия удалена». **Балансы при удалении больше не
    откатываются** — `effect(s, e, -1)` из `delEvent`/`delSeries` убран.
    Чтобы не нарушать ссылочную целостность snapshot (`e.sch` → `S.sch`),
    при наличии оплаченных ссылок расписание остаётся tombstone'ом
    (`Schedule.dead: true, paused: true`; `ensure()` его пропускает, UI
    скрывает паузу/удаление серии), а при удалении последнего оплаченного
    события tombstone удаляется. Разовое событие удаляется только само.
    Тосты «Серия удалена · N платежей» / «Удалено» с «Отменить» (Undo
    восстанавливает домен). В `PaySheet` — «🗑 Удалить серию» с той же
    семантикой. Удаление события долга по-прежнему сносит долг целиком
    (Undo возвращает).
  - Хаптика и диагностика (`src/lib/feedback.ts`): пустой `catch` убран,
    логи `[buckru haptic]` с причиной; модульное состояние (счётчик,
    последний kind/результат/ошибка, recent) — не в сторе; fallback на
    `navigator.vibrate` (light 10, select 8, success [12,40,12], warning
    [20,60,20], error [30,80,30]); на десктопе/в ПК-браузере ничего не
    дёргается, причина «нет мотора». В «Ещё → О приложении» обычный блок
    «Хаптика» убран; диагностика скрыта за секретным жестом — 6 тапов по
    номеру версии `v1.2` (пауза > 2 c сбрасывает счётчик), после чего
    появляется блок «Диагностика»: platform, version,
    `isVersionAtLeast('6.1')`, наличие `HapticFeedback`/методов и
    `navigator.vibrate`, счётчик вызовов, последний вызов/ошибка, кнопка
    «Проверить вибрацию» (`impact light/medium` + `notification success` +
    `selection`) с результатом каждого вызова. Версия приложения обновлена
    до 1.2 (`v1.2` в UI, `package.json`/`package-lock.json` — 1.2.0).
    Факты по Telegram SDK: `HapticFeedback` доступен с Bot API 6.1;
    `telegram-web-app.js` по умолчанию `webAppVersion = '6.0'`, а
    `triggerFeedback` без `versionAtLeast('6.1')` пишет warn и молчит; при
    поддерживаемой версии вызывает `WebView.postEvent('web_app_trigger_haptic_feedback')`.
    Системные настройки вибрации из WebView не читаются. В среде разработки
    нет реального телефона с Telegram — **проверка вибрации на живом
    устройстве обязательна** (см. Next).
  - `playCoin()` (стеклянный синтез) и unlock-слушатели из `origin/main`
    сохранены при разрешении конфликта.
- **Cron-пуши: диагностика и починка (коммит `e459dbe`, 2026-12-21..22)**:
  - Подтверждённые гипотезы по фактам D1/кода/прод-логов:
    - H1: cron-триггер есть — Cloudflare API вернул `*/15 * * * *`;
      воркер деплоился (`d9c560d` от 2026-12-18); `wrangler.toml` `[triggers]`
      уже был корректен.
    - H2: `worker/index.ts` экспортирует `scheduled` и вызывает
      `ctx.waitUntil(handleScheduled(event, env))` — не проблема.
    - H3: было строгое `(u.push_time || '09:00') !== mp.hm` — при произвольном
      времени пуш бы терялся. Сейчас окно `now_hm >= push_time`, дедуп по дате
      Europe/Minsk и виду пуша (`today`/`tomorrow`), а не по точному равенству.
    - H4 (главная причина сбоя 21.12): `send_after` строили из минского
      `push_time` как UTC (`09:00` Минск → `2026-12-21T09:00:00.000Z` = 12:00
      Минска), поэтому пуш ушёл на 3 часа позже; `todayMinsk()` брался от
      `new Date()`, а не от `event.scheduledTime`. Сейчас `minskIso(date, hm)`
      в `worker/types.ts` переводит Europe/Minsk → UTC (`09:00` → `06:00Z`);
      `runCron` считает `now`/`today`/`hm` от переданного момента; старые
      неотправленные строки очереди с кривым `send_after` автоматически
      лечатся при совпадении даты. Callback `n` (overdue) также переведён на
      `minskIso` (18:00 и 06:00 Минска), snooze остался `+3h` ISO.
    - H5: snapshot хранит `kind: 'pay'` (в SQL `events.kind = 'payment'` через
      `writeSnap`), поэтому фильтр cron по snapshot: `pay`, `debt`,
      `repay + dir === 'owe'`; `inc` не попадает. В D1 у `1337226150` было
      `push_time="09:00"`, `early_reminder=0`, pending `ksow61j3` (`pay`,
      Apple One, 2026-12-21, 1695 USD).
    - H6/H7: `tg()` возвращал JSON без проверки `ok`; `drainPushQueue`
      игнорировал результат и безусловно ставил `sent_at` (при пустом
      `BOT_TOKEN` и ошибках Telegram строка становилась ложно отправленной,
      ошибки не логировались). Сейчас `tg()` возвращает `ok/error_code/
      description/http_status`, `sendDue` логирует `[buckru telegram]`,
      `sent_at` пишется только после успешного ответа Telegram; 403/400
      терминальны (403 дополнительно помечает пользователя в KV
      `push_blocked:<uid>`), транзиентные ошибки — backoff `15..180` мин,
      `attempts` и максимум 8 попыток, 429 учитывает `parameters.retry_after`.
      `/start` снимает KV-блок и сбрасывает терминальный статус сегодняшних
      (по Минску) неотправленных пушей, чтобы сегодняшнее напоминание могло дойти.
    - H8/H9: `early_reminder=0` — ветка «завтра» не применялась; при `early=1`
      раннее напоминание уходит отдельным пухом `tomorrow` (без кнопок) с
      независимым дедупом. `push_queue` id=1 (`today`, `ksow61j3`,
      `send_after=2026-12-21T09:00:00.000Z`) на момент диагностики был
      `sent_at=null`, но в 12:00:56 Минска (09:00:56Z) старый воркер его
      отправил/пометил `sent_at=2026-12-21T09:00:56.000Z`.
  - Что изменено:
    - `worker/types.ts`: `minskIso`, `KVStore.delete?` (и `put` с `expirationTtl` как fallback для очистки KV-блока).
    - `worker/cron.ts`: `runCron` (окно `>=`, дедуп по дате+kind, лечение
      stale `send_after`, per-user `try/catch` + `error` в отчёте, отчёт
      `CronReport`/`CronUserReport`), структурные логи `[buckru cron]` с
      `now_utc, now_minsk, users, user_id, date, push_time, early,
      window_open, matched_events, sent, skipped_reason, telegram_error_code,
      telegram_description`; `report.sent` считает только доставки
      `today`/`tomorrow` (snooze/overdue не учитываются).
    - `worker/telegram.ts`: проверка ответа Telegram, `sendDue`,
      `drainPushQueue` с атомарным claim (`claimed_at`, stale 10 мин),
      терминальными `failed_at`, ретраями (`attempts`, `next_attempt_at`,
      `last_error_code`, `last_error`), `findQueuedPushByDate` с расширенными
      полями, `resetFailedPushes` для `/start`, `clearPushBlocked` через
      `KV.delete`, обновлённые overdue-времена.
    - `migrations/0005_push_queue_state.sql`: аддитивные колонки
      `claimed_at, attempts, next_attempt_at, failed_at, last_error_code,
      last_error` + индекс `idx_push_queue_due`; применена на проде
      автоматически Deploy Worker (run `50768845157`, success) до деплоя
      воркера.
    - `worker/app.ts`: временный `POST /api/debug-cron` (проверка
      `X-Telegram-Bot-Api-Secret-Token` через `safeEqual` + `WEBHOOK_SECRET`,
      отчёт по каждому пользователю, без дублей при дедупе) — **удалён**
      после ручной проверки; временный `.github/workflows/_diag-cron.yml`
      также **удалён** из репозитория.
  - Проверки:
    - Локальный харнесс (14 сценариев: TZ, отправка в 09:00 Минска,
      дедуп в тот же день, ошибка 401 не оставляет `sent_at` + backoff-ретрай,
      окно `>=` для 09:07, лечение старой строки `09:00Z`, 403 + `/start`,
      терминальные строки не блокируют очередь, snooze не в `sent`,
      конкурентный claim = 1 отправка, early reminder, смена `push_time`,
      фильтр `pay` vs `inc`, изоляция ошибки пользователя) — PASS.
    - `npm run typecheck` и `npm run build` зелёные. Ревьюер: первый раунд
      `REQUEST_CHANGES` (head-of-line очередь, stale anchor, счёт `sent`,
      гонки drain, per-user catch, HANDOFF) → все BLOCKER/WARN исправлены →
      повторный `APPROVE`; после `APPROVE` исправлен WARN про `/start`
      (сброс `failed_at` для неотправленных строк) и NIT (400 терминален,
      лимит попыток, `retry_after` 429, индекс).
    - Прод: Deploy Worker `50768845157` success (миграция 0005 + деплой).
      Ручной прогон `POST /api/debug-cron` 2026-12-21 (run `50768957217`) в
      12:22 Минска: `already_sent_today` (строка id=1 уже была отправлена
      старым воркером в 12:00:56 Минска; дубля нет), без секрета `403`.
      Ручной прогон 2026-12-22 (run `50990086499`) в 09:25 Минска:
      `now_minsk=2026-12-22 09:25`, `window.open=true`, `matched_events=0`,
      `skipped_reason=no_events` (платёж был 21 декабря), без секрета `403`.
      Старая тестовая строка дедупа id=1 за 21.12 точным DELETE удалена;
      данные пользователя не трогались.
    - Кнопки `✅ / ⏰ Позже / ❌` не срабатывали (22.12): `getWebhookInfo`
      показал `Wrong response from the webhook: 403 Forbidden` — Telegram
      присылал callback_update без актуального `secret_token`, worker отвечал
      403 на webhook. Исправлено: `setWebhook` заново с
      `secret_token = WEBHOOK_SECRET` и `allowed_updates=["message","callback_query"]`;
      `getWebhookInfo` без `last_error`, `pending_update_count=0`.
      В `worker/app.ts` добавлены логи `[buckru telegram]` для `bad_secret`
      и ошибок `handleUpdate` (раньше `catch(() => {})` их глотал).
- **Полировка/оптимизация (22.12)**:
  - Мультипользовательский D1: реляционная проекция в `writeSnap` пишет id
    с префиксом пользователя (`${uid}:${id}`) для accounts/categories/debts/
    schedules/events и всех FK. Это устраняет UNIQUE-конфликт глобальных PK
    (`c0..c27` и короткие id) у второго пользователя без опасной миграции
    схемы; JSON-snapshot и `callback_data` остаются с исходными id.
    Проверка владельца кнопки в `handleUpdate` читает snapshot пользователя
    (`readSnap`) вместо глобальной таблицы `events`. Старые строки
    пользователя заменяются при следующем PUT (DELETE по `user_id`).
  - Синк (`src/lib/api.ts`): pending-флаг `buckru_v3_pending` в localStorage,
    `rev` и очередь PUT — правки во время in-flight не теряются; `pullNow`
    при dirty сначала пушит локальное и не перезаписывает несохранённые
    изменения; успешный PUT инвалидирует летящие GET (`pullSeq++`), чтобы
    старый серверный ответ не затёр свежую правку; `online`/`visibility`
    пушат при dirty; `initSync` при pending пушит до pull.
  - `src/store.ts`: `update(fn, undoable, sync=true)`; открытие/закрытие
    шторок, смена таба, поиск/фильтры (`ui`) и тосты идут с `sync=false` и
    больше не шлют лишние PUT snapshot; `__buckru_apply` сохраняет локальный
    `ui` при pull.
  - Аналитика: `ForecastChart` принимает выбранную валюту `cur` (по
    умолчанию `settings.base`) и подписи подушки/минимума конвертирует
    через `fromB` в валюту чипа; Home не менялся.
  - Проверки: `typecheck`/`build` PASS; cron-харнесс 14/14; security-тест
    31 PASS; новый node:sqlite тест двух пользователей с одинаковыми id
    (FK ON, миграции 0001+0004+0005) PASS; новый sync-харнесс (7 сценариев:
    стартовый pull, debounce PUT, pending после офлайна, dirty vs pull,
    stale pull, retry после ошибки, PUT раньше старого GET) PASS.
- Долги/копилки/счета: архивирование и возврат счетов/категорий, защита
  последнего non-goal счёта, конвертация баланса/цели при смене валюты,
  конверты категорий (0 = нет).
- Telegram/UX: звук монетки WebAudio, haptics, BackButton, индикатор офлайна
  «⚡ офлайн · N», favicon, профиль из initDataUnsafe. Демо-сид даёт ровно
  одну просрочку (Мобильный), график генерируется с TODAY.
- Синк: `markDirty()` в `update()` (только для синхронизируемых мутаций),
  `reset()`, `loadDemo()`, `initSync` в `src/main.tsx`; `src/lib/api.ts`
  (формат запросов не менялся; добавлен `buckru_v3_pending` для офлайна).
- **Аудит безопасности (10 файлов, коммит `security: harden auth, snapshot
  validation, CORS and CI`)**:
  - `worker/app.ts`: удалены `/api/debug-token`, `/api/debug-auth`, `botIdentity`;
    строгий `validateInitData` (официальный data-check-string включая
    `signature`, запрет дублей и неверного hash, auth_date ≤86400с и не >60с
    в будущем, user.id > 0 safe int); только `Authorization: tma ...`; удалены
    логи HMAC; CORS без wildcard (prod/dev, `Vary: Origin`, preflight);
    `readJsonLimited` с фактическим лимитом тела (256KB snapshot / 64KB
    webhook) и 413; webhook: secret через safeEqual, структура Update,
    валидные необрабатываемые типы → 200; rate limiting binding/fallback для
    health/API/snapshot/webhook/auth-fail; безопасный generic 500;
    `applyEvent`/`markEvent` держат integer-копейки и конвертируют долг;
    `writeSnap` больше не пишет персональные rates в глобальную таблицу
    (обновляет только cron НБ РБ).
  - `worker/validate.ts` (новый): runtime-валидация snapshot (`settings`,
    `accounts`, `cats`, `sch`, `events`, `debts`, `rates`, `rateUp`, `hist`,
    `queue`, `ui`), типы/валюты/даты/суммы/лимиты (accounts≤100, cats≤200,
    sch≤200, events≤500, debts≤100), проверка всех ссылок внутри snapshot
    (schedule → cat/acc, event → acc/to/cat/sch/debt), дубли id; нормализация
    легаси `push_time`/`calendar`/пустого push/дефолтов settings.
  - `worker/types.ts`: `RATE_LIMITER?`, `ENVIRONMENT?`.
  - `index.html`: `__diagPaint` через `createElement`/`textContent`/
    `createTextNode` (без innerHTML).
  - `src/sheets.tsx`, `src/pages/Payments.tsx`: maxLength 200/1000, непустое
    время пуша, кламп ручного курса 0.0001..1000 (чтобы UI не сохранял
    заведомо невалидный snapshot).
  - `.github/workflows/*.yml`: actions закреплены по SHA; в deploy.yml
    добавлен `npm audit --omit=dev --audit-level=high` (полный аудит —
    informational, continue-on-error), в deploy-worker.yml убран вывод
    CLOUDFLARE_ACCOUNT_ID, wrangler закреплён 3.114.17.
  - `.gitignore`: `.dev.vars.*`.
  - `wrangler.toml`: комментарии по ENVIRONMENT и RATE_LIMITER.
- Проверка: `npm run typecheck` (app + worker) и `npm run build` зелёные;
  security-тесты (31 кейс: auth initData, snapshot validation/refs/limits,
  API 401/400/413/404/200, webhook, CORS, rate limit, integer-балансы,
  legacy-нормализация) — PASS; `seed()`/пустой snapshot проходят валидатор;
  diag XSS-тест — PASS. Ревьюер: APPROVE (BLOCKER снят).
- Секреты: gitleaks v8.30.1 по всей истории (69 коммитов) — 0 находок;
  `.gitignore` покрывает `.env*`, `.dev.vars*`; секреты только в GitHub
  Secrets (`BOT_TOKEN`, `WEBHOOK_SECRET`, `CLOUDFLARE_API_TOKEN`,
  `CLOUDFLARE_ACCOUNT_ID`). `npm audit --omit=dev` — 0 уязвимостей;
  dev-дерево имеет известные уязвимости (vite 5/wrangler 3 и транзитивные) —
  массовый апгрейд не делался осознанно.

## Известные ограничения / что осталось
- **Глобальные PK в `migrations/0001_init.sql` (`id TEXT PRIMARY KEY`)**:
  конфликт устранён на уровне записи — реляционные id и FK в `writeSnap`
  префиксуются `${uid}:` (см. «Полировка/оптимизация»), миграция схемы не
  требовалась. Составные PK/FK остаются желательными в будущем только для
  чистоты БД; `0001` не редактировать, данные не удалять, FOREIGN KEY не
  отключать.
- `events ≤ 500` — принятое требование задания; при 200 сериях × горизонт
  150 дней или длинной оплаченной истории событий может стать больше 500 и
  PUT начнёт получать 400. Риск зафиксирован; при необходимости согласовать
  лимит/чистку истории отдельной задачей.
- Tombstone-расписания удалённых серий (`Schedule.dead`) занимают слот в
  `sch ≤ 200`, пока у серии есть оплаченные события; автоочистка происходит
  при удалении последнего оплаченного вхождения. Для активного пользователя
  запас большой, но при массовом удалении серий с историей стоит предусмотреть
  чистку в отдельной задаче.
- Свайп-удаление и хаптика проверены юнит-харнессами (10 feedback + 13
  list/store, включая `validateSnapshot` после `delSeries`), `typecheck` и
  `build` зелёные; в браузере/на реальном телефоне в Telegram не проверялись
  (среда без устройства). Вибрацию и свайп нужно прогнать вручную в Telegram
  iOS/Android.
- Rate limiting: в Cloudflare нужно включить распределённый лимит (binding
  `RATE_LIMITER` через `[[ratelimits]]` в wrangler v4+ или WAF Rate Limiting
  rules в dashboard). Сейчас без binding работает in-memory fallback на
  инстанс; для продакшена рекомендуется настроить binding/правила.
- Composite FK-миграция не создавалась (автозапуск миграций в workflow).
- Удаление события долга сносит долг целиком и историю погашений (Undo
  возвращает); отдельного подтверждения нет.
- Cron-пуши: реальная доставка нового `sendMessage` с кнопками
  `✅ / ⏰ Позже / ❌` в Telegram не наблюдалась в ручном прогоне 21–22.12
  (21.12 строка уже была отправлена старым воркером в 12:00:56 Минска,
  дедуп вернул `already_sent_today`; 22.12 у пользователя нет платежей,
  `no_events`). Проверено локальным харнессом (payload/клавиатура/дедуп/
  ошибки) и прод-отчётом; нужно подтвердить на ближайшем реальном платеже.
- Локальная разработка воркера: после `0005` нужен
  `npx wrangler d1 migrations apply buckru --local` (иначе cron упадёт на
  `no such column: failed_at`); прод-миграции применяет Deploy Worker.
- Краевой случай `push_time` 23:45–23:59: тик `*/15` до полуночи может не
  попасть в окно того же дня; UI сейчас не ограничивает время. Отдельно не
  менялось (кандидат на ограничение/утренний catch-up).
- Терминальные строки `push_queue` и старые `sent_at`-строки не чистятся
  автоматически (1–2 строки/день/пользователь); при необходимости добавить
  purge старше 30 дней в утренний cron.
- Бэкенд/синк: боевой цикл Telegram-бота (initData HMAC, D1/KV, webhook
  callback_query, cron-пуши, NBRB) требует доступов Cloudflare/бота и
  проверки деплоя; офлайн IndexedDB-кэш и очередь мутаций не реализованы.
- В рабочей среде нет системных Node/Git; портативные лежат в
  `%LOCALAPPDATA%\opencode-tools\` (node-v22.24.0-win-x64, git\cmd, gh\bin) —
  добавлять их в `$env:PATH` в каждом shell-вызове; npm запускать как `npm.cmd`.
- Cloudflare MCP в OpenCode настроен (`~/.config/opencode/opencode.jsonc`,
  `mcp.servers.cloudflare`, URL `https://mcp.cloudflare.com/mcp`, OAuth);
  Skills установлены глобально. Опциональный `cf` CLI не устанавливался.

## Next
1. После деплоя воркера — прод-смоук: `/api/health` (`ok:true`, `today` по
   Минску), `/api/snapshot` без initData → 401, с Telegram initData → 200,
   `/api/telegram/webhook` с секретом → 200, POST `/api/debug-cron` без
   секрета/initData → 401/404 (роут удалён), `/api/health` не сломан;
   проверить, что в Cloudflare не осталось старого cron-расписания дублей.
2. Проверить cron-пуш на ближайшем реальном платеже: в окно `>= push_time`
   по Минску должно прийти сообщение с кнопками `✅ <платёж> / ⏰ Позже / ❌`;
   повторный тик в тот же день — `skipped_reason=already_sent_today` без
   дубля; при ошибке Telegram — `sent_at=null`, `telegram_error_code` в
   логах `[buckru cron]`/`[buckru telegram]`, ретрай по backoff; `Позже` —
   snooze +3ч, `Не оплачено` — 18:00/06:00 Минска; `Оплатил` — `paid`.
   После любых перевыпусков/смены `WEBHOOK_SECRET` или повторного `setWebhook`
   проверять `getWebhookInfo` (нет `last_error`, `pending_update_count=0`) и
   что webhook зарегистрирован с `secret_token`; признак дрейфа в логах —
   `[buckru telegram] {"where":"webhook","reason":"bad_secret"}`.
3. Ручные действия по безопасности в Cloudflare/GitHub: проверить, что
   `BOT_TOKEN`/`WEBHOOK_SECRET` не светились (gitleaks чист); при желании
   ротировать через BotFather; включить Cloudflare WAF Rate Limiting rules
   или `RATE_LIMITER` binding (wrangler v4+/dashboard) на `/api/snapshot`,
   `/api/telegram/webhook`, `/api/*`; проверить CORS origin в проде.
4. При желании — составные PK/FK в D1 отдельной ручной миграцией (сейчас
   коллизии уже исключены префиксом `${uid}:` в `writeSnap`).
5. Офлайн-режим по SPEC: IndexedDB-кэш + очередь мутаций с temp-id.
6. UI-прогон в Telegram/браузере после последних правок: свайп-удаление в
   «Платежи → Список», Undo, удаление серии из `PaySheet`, секретная
   диагностика (6 тапов по `v1.2` в «Ещё → О приложении») и кнопка
   «Проверить вибрацию» на реальном телефоне (iOS/Android) внутри Telegram;
   если вибрации нет — смотреть консоль `[buckru haptic]` и отчёт диагностики
   (версия WebApp, `HapticFeedback`, `navigator.vibrate`).
7. Финмодель фаза 2 (сглаживание/сезонность/стресс-сценарии).

## Конвенции
Файлы возвращать целиком, не фрагментами. Даты YYYY-MM-DD, таймзона Europe/Minsk.
Суммы только integer minor units. Не плодить демо-данные ни в каком виде
(исключение — явный демо-сценарий SPEC по кнопке). Не менять worker/,
src/lib/api.ts, LS-ключи, пустой старт и демо-кнопку без явной задачи.
