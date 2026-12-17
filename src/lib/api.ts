// Фронтенд API клиент для синхронизации с бэкендом через fetch
import type { State } from '../types';

const API_BASE = 'https://buckru.viportbot.workers.dev';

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

async function api(path: string, opts: RequestInit = {}) {
  const id = initData();
  if (!id) throw new Error('no-initdata (не внутри Telegram Mini App)');
  return fetch(API_BASE + path, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'tma ' + id,
      ...(opts.headers || {}),
    },
  });
}

// Отправка локального снапшота на сервер
export async function pushNow(): Promise<boolean> {
  if (!hooks) return false;
  try {
    const r = await api('/api/snapshot', {
      method: 'PUT',
      body: JSON.stringify({ snapshot: hooks.getPayload() }),
    });
    if (!r.ok) throw new Error('http ' + r.status);
    const j = await r.json();
    dirty = false;
    failedNotified = false;
    return true;
  } catch (e) {
    if (!failedNotified && hooks) {
      hooks.notifyOffline('Синк недоступен — повторю при сети');
      failedNotified = true;
    }
    return false;
  }
}

// Загрузка с сервера
export async function pullNow(): Promise<void> {
  if (!hooks) return;
  let r: Response;
  try {
    r = await api('/api/snapshot');
  } catch (e) {
    return;
  }
  if (r.status === 404) {
    // На сервере пусто — если локально есть данные, заливаем их
    if (hooks.getPayload()) await pushNow();
    return;
  }
  if (!r.ok) {
    if (!failedNotified && hooks) {
      hooks.notifyOffline('Синк недоступен — повторю при сети');
      failedNotified = true;
    }
    return;
  }
  const j = await r.json();
  if (j.snapshot && j.updated_at) {
    hooks.apply(j.snapshot, j.updated_at);
    failedNotified = false;
  }
}

// Вызывается стором после каждой мутации
export function markDirty() {
  dirty = true;
  if (!initData() || !navigator.onLine) return;
  if (timer) clearTimeout(timer);
  timer = window.setTimeout(() => {
    timer = null;
    pushNow();
  }, 900);
}

// Инициализация синка
export function initSync(h: SyncHooks) {
  hooks = h;
  if (!initData()) {
    console.info('[buckru] синк выключен: нет initData (не Telegram Mini App)');
    return;
  }
  console.info('[buckru] синк включён →', API_BASE);
  window.setTimeout(() => {
    pullNow();
  }, 0);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') pullNow();
  });
  window.addEventListener('online', () => {
    pullNow().then(() => {
      if (dirty) pushNow();
    });
  });
}
