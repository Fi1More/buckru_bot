// Синк фронта с воркером Buckru.
// ШАГ 0: вставь домен воркера в API_BASE (Workers & Pages → buckru → URL в шапке).
const API_BASE = 'buckru.viportbot.workers.dev';

const META = 'buckru_v3_sync';

export interface SyncHooks {
  getPayload(): any;
  apply(snap: any, updatedAt: string): void;
  notifyOffline(msg: string): void;
}

let hooks: SyncHooks | null = null;
let dirty = false;
let timer: number | null = null;
let failedNotified = false;

const initData = () => (window as any)?.Telegram?.WebApp?.initData || '';
const meta = (): { updated_at: string } | null => {
  try { return JSON.parse(localStorage.getItem(META) || 'null'); } catch { return null; }
};
const saveMeta = (ts: string) => { try { localStorage.setItem(META, JSON.stringify({ updated_at: ts })); } catch {} };
const hasData = (p: any) => !!(p && ((p.accounts || []).length || (p.events || []).length || (p.sch || []).length || (p.debts || []).length));

async function api(path: string, opts: RequestInit = {}) {
  const id = initData();
  if (!id) throw new Error('no-initdata'); // в обычном браузере синк выключен намеренно
  return fetch(API_BASE + path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', Authorization: 'tma ' + id, ...(opts.headers || {}) },
  });
}

// Отправка локального снапшота на сервер.
export async function pushNow(): Promise<boolean> {
  if (!hooks) return false;
  try {
    const r = await api('/api/snapshot', { method: 'PUT', body: JSON.stringify({ snapshot: hooks.getPayload() }) });
    if (!r.ok) throw new Error('http ' + r.status);
    const j = await r.json();
    saveMeta(j.updated_at);
    dirty = false;
    failedNotified = false;
    return true;
  } catch {
    if (!failedNotified && hooks) { hooks.notifyOffline('Синк недоступен — повторю при сети'); failedNotified = true; }
    return false;
  }
}

// Загрузка с сервера. Правило: чей updated_at новее, тот и прав.
export async function pullNow(): Promise<void> {
  if (!hooks) return;
  let r: Response;
  try { r = await api('/api/snapshot'); } catch { return; }
  if (r.status === 404) {
    // на сервере пусто: если локально есть данные — заливаем их
    if (hasData(hooks.getPayload())) await pushNow();
    return;
  }
  if (!r.ok) {
    if (!failedNotified && hooks) { hooks.notifyOffline('Синк недоступен — повтор при сети'); failedNotified = true; }
    return;
  }
  const j = await r.json();
  const localTs = meta()?.updated_at || '';
  const srvTs: string = j.updated_at || '';
  if (srvTs && srvTs > localTs) {
    hooks.apply(j.snapshot, srvTs);
    saveMeta(srvTs);
    failedNotified = false;
  } else if (localTs > srvTs) {
    await pushNow();
  }
}

// Вызывается стором после каждой мутации: дебаунс 0.9 c и push.
export function markDirty() {
  dirty = true;
  if (!initData() || !navigator.onLine) return;
  if (timer) clearTimeout(timer);
  timer = window.setTimeout(() => { timer = null; pushNow(); }, 900);
}

// Старт синка: pull при загрузке, при возврате в аппу, при появлении сети.
export function initSync(h: SyncHooks) {
  hooks = h;
  if (!initData()) return; // браузер без Telegram = локальный режим, D1 не трогаем
  window.setTimeout(() => { pullNow(); }, 0);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pullNow(); });
  window.addEventListener('online', () => { pullNow().then(() => { if (dirty) pushNow(); }); });
}
