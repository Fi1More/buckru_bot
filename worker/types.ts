export interface SqlStmt {
  bind(...v: unknown[]): SqlStmt;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
}
export interface SqlDB {
  prepare(q: string): SqlStmt;
  batch(s: SqlStmt[]): Promise<unknown[]>;
}
export interface KVStore {
  get(k: string): Promise<string | null>;
  put(k: string, v: string, o?: { expirationTtl?: number }): Promise<void>;
  delete?(k: string): Promise<void>;
}
export interface RateLimitBinding {
  limit(input: { key: string }): Promise<{ success: boolean }>;
}
export interface Env {
  DB: SqlDB;
  KV: KVStore;
  BOT_TOKEN: string;
  WEBHOOK_SECRET: string;
  APP_URL: string;
  // Опционально: штатный Cloudflare Rate Limiting binding и признак окружения.
  RATE_LIMITER?: RateLimitBinding;
  ENVIRONMENT?: string;
}
export interface Ctx { waitUntil(p: Promise<unknown>): void; }
export type Snap = any;
export type TgUpdate = any;

export const MINSK = 'Europe/Minsk';
export function minskParts(d: Date) {
  const f = new Intl.DateTimeFormat('en-GB', {
    timeZone: MINSK, hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  });
  const p: Record<string, string> = {};
  for (const x of f.formatToParts(d)) p[x.type] = x.value;
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    hm: `${p.hour === '24' ? '00' : p.hour}:${p.minute}`,
    hour: Number(p.hour === '24' ? '00' : p.hour),
    minute: Number(p.minute),
  };
}
export const minskIso = (date: string, hm: string): string => {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = hm.split(':').map(Number);
  const wallAsUtc = Date.UTC(y, m - 1, d, hh, mm, 0, 0);
  const p = minskParts(new Date(wallAsUtc));
  const [py, pm, pd] = p.date.split('-').map(Number);
  const localAsUtc = Date.UTC(py, pm - 1, pd, p.hour, Number(p.hm.slice(3, 5)), 0, 0);
  const offset = localAsUtc - wallAsUtc;
  return new Date(wallAsUtc - offset).toISOString();
};
export const todayMinsk = () => minskParts(new Date()).date;
export const addDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
};
export const money = (cents: number, cur: string) =>
  (cents / 100).toFixed(2).replace('.', ',') + (cur === 'BYN' ? ' Br' : cur === 'USD' ? ' $' : ' ₽');
