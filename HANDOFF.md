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
  Удаление `repay` откатывает погашение, удаление события долга удаляет долг
  целиком (покрыто Undo).
- Долги/копилки/счета: архивирование и возврат счетов/категорий, защита
  последнего non-goal счёта, конвертация баланса/цели при смене валюты,
  конверты категорий (0 = нет).
- Telegram/UX: звук монетки WebAudio, haptics, BackButton, индикатор офлайна
  «⚡ офлайн · N», favicon, профиль из initDataUnsafe. Демо-сид даёт ровно
  одну просрочку (Мобильный), график генерируется с TODAY.
- Синк: `markDirty()` в `update()`, `reset()`, `loadDemo()`, `initSync` в
  `src/main.tsx`; `src/lib/api.ts` (формат запросов не менялся).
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
  id категорий детерминированы (`c0..c27`) и ID счетов/событий могут
  совпадать у разных пользователей → UNIQUE-конфликт в batch и 500 для
  второго пользователя; плюс оракул существования чужих id. Нужна отдельная
  задача: составной PK `(user_id, id)`/составные FK или префикс id с
  ручной миграцией (НЕ запускать автоматически; 0001 не редактировать,
  данные не удалять, FOREIGN KEY не отключать).
- `events ≤ 500` — принятое требование задания; при 200 сериях × горизонт
  150 дней или длинной оплаченной истории событий может стать больше 500 и
  PUT начнёт получать 400. Риск зафиксирован; при необходимости согласовать
  лимит/чистку истории отдельной задачей.
- Rate limiting: в Cloudflare нужно включить распределённый лимит (binding
  `RATE_LIMITER` через `[[ratelimits]]` в wrangler v4+ или WAF Rate Limiting
  rules в dashboard). Сейчас без binding работает in-memory fallback на
  инстанс; для продакшена рекомендуется настроить binding/правила.
- Composite FK-миграция не создавалась (автозапуск миграций в workflow).
- `ForecastChart` внутри «Аналитики» подписывает подушку/минимум в
  `settings.base`, игнорируя выбранный чип валюты. Не трогали.
- Удаление события долга сносит долг целиком и историю погашений (Undo
  возвращает); отдельного подтверждения нет.
- Бэкенд/синк: боевой цикл Telegram-бота (initData HMAC, D1/KV, webhook
  callback_query, cron-пуши, NBRB) требует доступов Cloudflare/бота и
  проверки деплоя; офлайн IndexedDB-кэш и очередь мутаций не реализованы.
- В рабочей среде нет системных Node/Git; портативные лежат в
  `%LOCALAPPDATA%\opencode-tools\` (node-v22.24.0-win-x64, git\cmd, gh\bin) —
  добавлять их в `$env:PATH` в каждом shell-вызове; npm запускать как `npm.cmd`.

## Next
1. Ручные действия по безопасности в Cloudflare/GitHub: проверить, что
   `BOT_TOKEN`/`WEBHOOK_SECRET` не светились (gitleaks чист); при желании
   ротировать через BotFather; включить Cloudflare WAF Rate Limiting rules
   или `RATE_LIMITER` binding (wrangler v4+/dashboard) на `/api/snapshot`,
   `/api/telegram/webhook`, `/api/*`; проверить CORS origin в проде.
2. Деплой: push в main запускает Deploy Worker (миграций нет — безопасно) и
   Build & Deploy фронта. После деплоя проверить `/api/health`, `/api/snapshot`
   (401 без initData, 200 с Telegram), debug-роуты → 404, webhook с секретом.
3. Задача про глобальные PK/составные FK (см. выше) — только с ручной
   миграцией и предварительным объяснением изменений таблиц.
4. Офлайн-режим по SPEC: IndexedDB-кэш + очередь мутаций с temp-id.
5. UI-прогон в Telegram/браузере после последних правок.
6. Финмодель фаза 2 (сглаживание/сезонность/стресс-сценарии).

## Конвенции
Файлы возвращать целиком, не фрагментами. Даты YYYY-MM-DD, таймзона Europe/Minsk.
Суммы только integer minor units. Не плодить демо-данные ни в каком виде
(исключение — явный демо-сценарий SPEC по кнопке). Не менять worker/,
src/lib/api.ts, LS-ключи, пустой старт и демо-кнопку без явной задачи.
