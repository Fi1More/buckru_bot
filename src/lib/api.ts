// Синхронизация snapshot с API воркера: дебаунс PUT и pull при возврате в приложение.

export interface SyncHooks {
  getPayload(): any;
  apply(snap: any, updatedAt: string): void;
  notifyOffline(msg: string): void;
}

const API_BASE = 'https://buckru.viportbot.workers.dev';
const PENDING_KEY = 'buckru_v3_pending';

let hooks: SyncHooks | null = null;
let dirty = false;
let rev = 0;
let timer: number | null = null;
let failedNotified = false;
let pushing: Promise<boolean> | null = null;
let pullSeq = 0;

const initData = () => (window as any)?.Telegram?.WebApp?.initData || '';

function readPending(): boolean {
  try { return localStorage.getItem(PENDING_KEY) === '1'; } catch { return false; }
}
function writePending(v: boolean) {
  try {
    if (v) localStorage.setItem(PENDING_KEY, '1');
    else localStorage.removeItem(PENDING_KEY);
  } catch {}
}
dirty = typeof localStorage !== 'undefined' ? readPending() : false;

function notifyOffline(h: SyncHooks) {
  if (failedNotified) return;
  h.notifyOffline('Нет синхронизации — изменения останутся на устройстве');
  failedNotified = true;
}

async function api(path: string, opts: RequestInit = {}) {
  const id = initData();
  if (!id) throw new Error('no-initdata (не открыто как Telegram Mini App)');
  return fetch(API_BASE + path, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'tma ' + id,
      ...(opts.headers || {}),
    },
  });
}

function schedulePush(delay = 900) {
  if (timer) clearTimeout(timer);
  timer = window.setTimeout(() => {
    timer = null;
    void pushNow();
  }, delay);
}

// Отправка текущего snapshot на сервер. Пока запрос в полёте, новые правки
// не теряются: после ответа при необходимости уходит ещё один PUT.
export async function pushNow(): Promise<boolean> {
  if (!hooks) return false;
  if (pushing) return pushing;
  const h = hooks;
  const sentRev = rev;
  const run = (async () => {
    try {
      const r = await api('/api/snapshot', {
        method: 'PUT',
        body: JSON.stringify({ snapshot: h.getPayload() }),
      });
      if (!r.ok) throw new Error('http ' + r.status);
      await r.json().catch(() => null);
      failedNotified = false;
      // Инвалидируем уже летящие GET: их ответ мог быть снят до этого PUT
      // и не должен затереть только что сохранённые правки.
      pullSeq++;
      if (rev === sentRev) {
        dirty = false;
        writePending(false);
      } else {
        dirty = true;
        writePending(true);
        if (!timer) schedulePush(0);
      }
      return true;
    } catch {
      notifyOffline(h);
      return false;
    }
  })();
  pushing = run;
  try { return await run; } finally { if (pushing === run) pushing = null; }
}

// Загрузка snapshot с сервера. Не перезаписываем локальные несохранённые
// правки (dirty): сначала пытаемся отправить их, иначе локальные данные важнее.
export async function pullNow(): Promise<void> {
  if (!hooks) return;
  if (dirty) { await pushNow(); return; }
  const h = hooks;
  const seq = ++pullSeq;
  let r: Response;
  try {
    r = await api('/api/snapshot');
  } catch {
    notifyOffline(h);
    return;
  }
  if (seq !== pullSeq || dirty) return;
  if (r.status === 404) {
    // На сервере ещё нет snapshot — отправляем локальный.
    if (!dirty) await pushNow();
    return;
  }
  if (!r.ok) {
    notifyOffline(h);
    return;
  }
  const j = await r.json().catch(() => null);
  if (seq !== pullSeq || dirty || !j?.snapshot || !j?.updated_at) return;
  h.apply(j.snapshot, j.updated_at);
  failedNotified = false;
}

// Дебаунс автосохранения после мутаций стора.
export function markDirty() {
  if (!initData()) return;
  dirty = true;
  rev++;
  writePending(true);
  if (!hooks) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  schedulePush(900);
}

function syncActive() {
  if (!hooks) return;
  if (dirty || pushing) void pushNow();
  else void pullNow();
}

// Инициализация синка. Если остались несохранённые правки (например, после
// офлайна), сначала отправляем их, а не затираем серверным snapshot.
export function initSync(h: SyncHooks) {
  hooks = h;
  if (!initData()) {
    console.info('[buckru] синк выключен: нет initData (не Telegram Mini App)');
    return;
  }
  console.info('[buckru] синк включён', API_BASE);
  if (dirty) {
    if (typeof navigator === 'undefined' || navigator.onLine) void pushNow();
  } else {
    void pullNow();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncActive();
  });
  window.addEventListener('online', syncActive);
}
