// Синхронизация фронтенда Buckru с Cloudflare Worker.

const RAW_API_BASE = 'buckru.viportbot.workers.dev';
const API_BASE = RAW_API_BASE.startsWith('http')
? RAW_API_BASE
: https://${RAW_API_BASE};

const META = 'buckru_v3_sync';

export interface SyncHooks {
getPayload(): any;
apply(snap: any, updatedAt: string): void;
notifyOffline(msg: string): void;
}

let hooks: SyncHooks | null = null;
let dirty = false;
let timer: number | null = null;

// Получаем initData непосредственно перед каждым запросом.
// Не сохраняем значение при загрузке модуля: Telegram WebApp
// может быть инициализирован позже.
const initData = (): string => {
if (typeof window === 'undefined') return '';

const telegram = (window as any).Telegram?.WebApp;
const data = telegram?.initData;

return typeof data === 'string' ? data : '';
};

const meta = (): { updated_at: string } | null => {
try {
return JSON.parse(localStorage.getItem(META) || 'null');
} catch {
return null;
}
};

const saveMeta = (ts: string) => {
try {
localStorage.setItem(META, JSON.stringify({ updated_at: ts }));
} catch {
// localStorage может быть недоступен
}
};

const hasData = (p: any) =>
!!(
p &&
(
(p.accounts  []).length 
(p.events  []).length 
(p.sch  []).length 
(p.debts || []).length
)
);

// Универсальный запрос к API.
async function api(path: string, opts: RequestInit = {}): Promise<Response> {
const id = initData();

if (!id) {
throw new Error('no-initdata (не удалось получить Telegram WebApp initData)');
}

const headers = new Headers(opts.headers);

// Content-Type нужен только при отправке тела запроса.
if (opts.body != null && !headers.has('Content-Type')) {
headers.set('Content-Type', 'application/json');
}

// Устанавливаем Authorization ПОСЛЕДНИМ.
// Это гарантирует, что другие заголовки его не перезапишут.
headers.set('Authorization', tma ${id});

const url = ${API_BASE}${path};

// Диагностика без вывода секретного initData.
console.debug('[buckru] API request', {
method: opts.method || 'GET',
url,
initDataLength: id.length,
authorizationPresent: headers.has('Authorization'),
});

const response = await fetch(url, {
...opts,
headers,
mode: 'cors',
credentials: 'omit',
});

if (response.status === 401) {
console.error('[buckru] API authorization failed (401)');
}

return response;
}

// Отправка локальных данных на сервер.
export async function pushNow(): Promise<boolean> {
if (!hooks) return false;

try {
const r = await api('/api/snapshot', {
method: 'PUT',
body: JSON.stringify({
snapshot: hooks.getPayload(),
}),
});

if (!r.ok) {
  const text = await r.text().catch(() => '');
  console.warn('[buckru] push failed', r.status, text);
  return false;
}

const j = await r.json();

if (j.updated_at) {
  saveMeta(j.updated_at);
}

dirty = false;
return true;
} catch (e) {
console.warn('[buckru] push error', e);
return false;
}
}

// Получение серверных данных.
export async function pullNow(): Promise<void> {
if (!hooks) return;

let r: Response;

try {
r = await api('/api/snapshot');
} catch (e) {
console.warn('[buckru] pull fetch error', e);
return;
}

if (r.status === 404) {
if (hasData(hooks.getPayload())) {
await pushNow();
}
return;
}

if (!r.ok) {
const text = await r.text().catch(() => '');
console.warn('[buckru] pull failed', r.status, text);
return;
}

const j = await r.json();

const localTs = meta()?.updated_at || '';
const srvTs: string = j.updated_at || '';

if (srvTs && srvTs > localTs) {
hooks.apply(j.snapshot, srvTs);
saveMeta(srvTs);
} else if (localTs > srvTs) {
await pushNow();
}
}

// Отметка изменений локальных данных.
export function markDirty() {
dirty = true;

if (!initData() || !navigator.onLine) return;

if (timer !== null) {
clearTimeout(timer);
}

timer = window.setTimeout(() => {
timer = null;
void pushNow();
}, 900);
}

// Инициализация синхронизации.
// Вызывать после Telegram.WebApp.ready().
export function initSync(h: SyncHooks) {
hooks = h;

const id = initData();

if (!id) {
console.info(
'[buckru] синхронизация отключена: Telegram initData отсутствует'
);
return;
}

console.info('[buckru] синхронизация включена →', API_BASE);
window.setTimeout(() => {
void pullNow();
}, 0);

document.addEventListener('visibilitychange', () => {
if (document.visibilityState === 'visible') {
void pullNow();
}
});

window.addEventListener('online', () => {
void pullNow().then(() => {
if (dirty) void pushNow();
});
});
}
