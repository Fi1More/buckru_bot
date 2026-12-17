// Синк фронта с воркером Buckru.
// Протокол добавляется автоматически — можно вставлять домен голой строкой.
const RAW_API_BASE = 'buckru.viportbot.workers.dev';
const API_BASE = RAW_API_BASE.startsWith('http') ? RAW_API_BASE : 'https://' + RAW_API_BASE;

const META = 'buckru_v3_sync';

export interface SyncHooks {
  getPayload(): any;
  apply(snap: any, updatedAt: string): void;
  notifyOffline(msg: string): void;
}

let hooks: SyncHooks | null = null;
let dirty = false;
let timer: number | null = null;

const initData = () => (window as any)?.Telegram?.WebApp?.initData || '';
const meta = (): { updated_at: string } | null => {
  try { return JSON.parse(localStorage.getItem(META) || 'null'); } catch { return null; }
};
const saveMeta = (ts: string) => { try { localStorage.setItem(META, JSON.stringify({ updated_at: ts })); } catch {} };
const hasData = (p: any) => !!(p && ((p.accounts || []).length || (p.events || []).length || (p.sch || []).length || (p.debts || []).length));

async function api(path: string, opts: RequestInit = {}) {
  const id = initData();
  if (!id) throw new Error('no-initdata (не внутри Telegram Mini App)');
  const url = API_BASE + path;
  const r = await fetch(url, {
    ...opts,
    headers: { 'Content-Type': 'application/json', Authorization: 'tma ' + id, ...(opts.headers || {}) },
  });
  return r;
}

export async function pushNow(): Promise<boolean> {
  if (!hooks) return false;
  try {
    const r = await api('/api/snapshot', { method: 'PUT', body: JSON.stringify({ snapshot: hooks.getPayload() }) });
    if (!r.ok) {
      const text = await r.text().catch(() => '');
      console.warn('[buckru] push failed', r.status, text);
      return false;
    }
    const j = await r.json();
    saveMeta(j.updated_at);
    dirty = false;
    return true;
  } catch (e) {
    console.warn('[buckru] push error', e);
    return false;
  }
}

export async function pullNow(): Promise<void> {
  if (!hooks) return;
  let r: Response;
  try { r = await api('/api/snapshot'); } catch (e) { console.warn('[buckru] pull fetch error', e); return; }
  if (r.status === 404) {
    if (hasData(hooks.getPayload())) await pushNow();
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

export function markDirty() {
  dirty = true;
  if (!initData() || !navigator.onLine) return;
  if (timer) clearTimeout(timer);
  timer = window.setTimeout(() => { timer = null; pushNow(); }, 900);
}

// ВАЖНО: вызывать после initTelegramViewport() и WebApp.ready() — см. main.tsx.
export function initSync(h: SyncHooks) {
  hooks = h;
  const id = initData();
  if (!id) { console.info('[buckru] синк выключен: нет initData (не Telegram Mini App)'); return; }
  console.info('[buckru] синк включён →', API_BASE);
  window.setTimeout(() => { pullNow(); }, 0);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pullNow(); });
  window.addEventListener('online', () => { pullNow().then(() => { if (dirty) pushNow(); }); });
}
