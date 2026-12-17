npm install && npm run dev — полные файлы, заменяют каркас целиком, контракты внутри согласованы.

package.json
```json
{
  "name": "buckly",
  "private": true,
  "version": "1.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "cf:dev": "wrangler dev",
    "deploy": "npm run build && wrangler deploy"
  },
  "dependencies": {
    "hono": "^4.6.0",
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "@cloudflare/workers-types": "^4.20241106.0",
    "@types/react": "^18.3.12",
    "@types/react-dom": "^18.3.1",
    "@vitejs/plugin-react": "^4.3.3",
    "autoprefixer": "^10.4.20",
    "postcss": "^8.4.49",
    "tailwindcss": "^3.4.14",
    "typescript": "^5.6.3",
    "vite": "^5.4.10",
    "wrangler": "^3.86.0"
  }
}
```

vite.config.ts
```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, host: true },
  build: { outDir: 'dist' }
});
```

tsconfig.json
```json
{ "files": [], "references": [{ "path": "./tsconfig.app.json" }, { "path": "./tsconfig.worker.json" }] }
```

tsconfig.app.json
```json
{
  "compilerOptions": {
    "target": "ES2020", "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext", "moduleResolution": "bundler", "jsx": "react-jsx",
    "strict": true, "skipLibCheck": true, "noEmit": true,
    "useDefineForClassFields": true, "allowImportingTsExtensions": true,
    "isolatedModules": true
  },
  "include": ["src"]
}
```

tsconfig.worker.json
```json
{
  "compilerOptions": {
    "target": "ES2022", "lib": ["ES2022"], "module": "ESNext",
    "moduleResolution": "bundler", "types": ["@cloudflare/workers-types"],
    "strict": true, "skipLibCheck": true, "noEmit": true
  },
  "include": ["worker"]
}
```

index.html
```html
<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no">
<meta name="theme-color" content="#7C3AED">
<title>Buckly — доживу до зарплаты</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Nunito:wght@500;700;800;900&display=swap" rel="stylesheet">
</head>
<body>
<div id="root"></div>
<script type="module" src="/src/main.tsx"></script>
</body>
</html>
```

postcss.config.js
```js
export default { plugins: { tailwindcss: {}, autoprefixer: {} } };
```

tailwind.config.js
```js
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#F3F1F9', surf: '#FFFFFF', ink: '#1B1430', mut: '#8B87A0', line: '#E9E4F4',
        pri: '#7C3AED', pri2: '#A855F7', mag: '#C026D3', vio: '#6D28D9',
        grn: '#16A34A', amb: '#F59E0B', red: '#EF4444', blu: '#3B82F6'
      },
      fontFamily: { sans: ['Nunito', 'system-ui', 'sans-serif'] },
      borderRadius: { card: '18px', btn: '14px' }
    }
  },
  plugins: []
};
```

wrangler.toml
```toml
name = "buckly"
main = "worker/index.ts"
compatibility_date = "2026-12-01"

[assets]
directory = "./dist"

[[d1_databases]]
binding = "DB"
database_name = "buckly"
database_id = "REPLACE_AFTER_wrangler_d1_create"
migrations_dir = "migrations"

[triggers]
crons = ["0 * * * *", "0 6 * * *"]
```

worker/app.ts
```ts
import { Hono } from 'hono';

type Bindings = { DB: D1Database; ASSETS: Fetcher; TG_TOKEN?: string; TG_SECRET?: string };
const app = new Hono<{ Bindings: Bindings }>();

app.get('/api/health', (c) => c.json({ ok: true, service: 'buckly', stage: 1 }));

// Этап 6: initData HMAC-валидация, CRUD /api/*, webhook бота, cron-пуши.
app.post('/api/telegram/webhook', async (c) => {
  const secret = c.req.header('x-telegram-bot-api-secret-token');
  if (c.env.TG_SECRET && secret !== c.env.TG_SECRET) return c.json({ ok: false }, 403);
  return c.json({ ok: true });
});

app.all('/api/*', (c) => c.json({ ok: false, error: 'not_implemented_yet' }, 501));

export default app;
```

worker/index.ts
```ts
import app from './app';

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledEvent, _env: unknown, _ctx: ExecutionContext) {
    // Этап 6: ежечасные пуши по push_time юзера + ранние напоминания + курсы NBRB.
  }
};
```

src/main.tsx
```tsx
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode><App /></React.StrictMode>
);
```

src/types.ts
```ts
export type Currency = 'BYN' | 'USD' | 'RUB';
export type AccountType = 'card' | 'cash' | 'goal';
export type EventKind = 'pay' | 'inc' | 'exp' | 'income' | 'trf' | 'debt' | 'debtin' | 'repay';
export type EventStatus = 'pending' | 'paid' | 'skipped';

export interface Account { id: string; name: string; icon: string; cur: Currency; type: AccountType; bal: number; target?: number; arch: boolean; }
export interface Category { id: string; name: string; icon: string; kind: 'exp' | 'inc'; color: string; env: number; arch: boolean; }
export type RRule = { t: 'm'; d: number } | { t: 'o'; d: string } | { t: 'y'; m: number; d: number } | { t: 'n'; n: number; d: number; a: string };
export interface Schedule { id: string; kind: 'pay' | 'inc'; name: string; cat: string; acc: string; amt: number; cur: Currency; rr: RRule; paused: boolean; overdue?: boolean; }
export interface EventItem { id: string; sch: string | null; kind: EventKind; name: string; cat: string; acc: string; to?: string; dir?: 'owe' | 'owed'; debt?: string; amt: number; cur: Currency; date: string; status: EventStatus; paidAt?: string | null; note?: string; }
export interface Debt { id: string; dir: 'owe' | 'owed'; person: string; amt: number; rem: number; cur: Currency; due: string; note: string; hist: { date: string; amt: number }[]; }
export interface Settings { base: Currency; push: string; early: boolean; view: 'cal' | 'list'; buffer: number; privacy: boolean; sound: boolean; spread: number; }
export interface HistRow { m: string; inc: number; out: number; env: number; worth: number; }
export interface UiState { filter: string; q: string; sort: string; }
export interface Sheet { kind: string; data: any; }
export interface Toast { id: number; msg: string; undo: boolean; }
export interface Draft { type: string; amt: number; cur: Currency; cat: string | null; acc: string | null; to: string | null; date: string; repeat: string; n: number; dir: 'owe' | 'owed'; person: string; name: string; note: string; editing: string | null; }
export interface State {
  settings: Settings; accounts: Account[]; cats: Category[]; sch: Schedule[]; events: EventItem[];
  debts: Debt[]; rates: Record<Currency, number>; rateUp: string; hist: HistRow[]; queue: number; ui: UiState;
  tab: string; sheets: Sheet[]; toasts: Toast[];
}
```

src/lib/money.ts
```ts
import type { Currency } from '../types';
export const CUR: Record<Currency, string> = { BYN: 'Br', USD: '$', RUB: '₽' };
const nf = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
export function money(c: number, cur: Currency = 'BYN', privacy = false): string {
  if (privacy) return '•••••';
  const v = (c || 0) / 100, s = nf.format(Math.abs(v)), sign = v < 0 ? '−' : '';
  return cur === 'USD' ? sign + '$' + s : sign + s + ' ' + CUR[cur];
}
export function short(c: number, cur: Currency = 'BYN', privacy = false): string {
  if (privacy) return '•••';
  const v = Math.abs(c || 0) / 100, s = v >= 10000 ? nf0.format(Math.round(v)) : nf0.format(v);
  return (c < 0 ? '−' : '') + (cur === 'USD' ? '$' + s : s + ' ' + CUR[cur]);
}
export function calcExpr(input: string): number {
  let s = String(input).replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/,/g, '.');
  if (!/^[0-9+\-*/.]+$/.test(s)) return NaN;
  const t = s.match(/(\d+\.?\d*|\.\d+|[+\-*/])/g); if (!t) return NaN;
  if (t[0] === '-' || t[0] === '+') { t[0] = t[0] + t[1]; t.splice(1, 1); }
  const st: string[] = [];
  for (let i = 0; i < t.length; i++) {
    const x = t[i];
    if (x === '*' || x === '/') {
      const a = parseFloat(st.pop() || ''), b = parseFloat(t[++i]);
      if (!isFinite(a) || !isFinite(b) || b === 0) return NaN;
      st.push(String(x === '*' ? a * b : a / b));
    } else st.push(x);
  }
  let r = parseFloat(st[0]); if (!isFinite(r)) return NaN;
  for (let i = 1; i < st.length; i += 2) {
    const b = parseFloat(st[i + 1]); if (!isFinite(b)) return NaN;
    r = st[i] === '+' ? r + b : r - b;
  }
  return r;
}
export function mulberry(a: number): () => number {
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
```

src/lib/finance.ts
```ts
import type { State, EventItem, Currency } from '../types';
import { mulberry } from './money';

export const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const pISO = (s: string) => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c, 12); };
export const addD = (s: string, n: number) => { const d = pISO(s); d.setDate(d.getDate() + n); return iso(d); };
export const dim = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
export const TODAY = iso(new Date());
export const NOWY = new Date().getFullYear();
export const NOWM = new Date().getMonth();
export const MON = ['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'];
export const MONS = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
export const WD = ['пн','вт','ср','чт','пт','сб','вс'];

export const toB = (S: State, c: number, cur: Currency) => (c || 0) * (S.rates[cur] || 1);
export const fromB = (S: State, c: number, cur: Currency) => (c || 0) / (S.rates[cur] || 1);
export const conv = (S: State, c: number, f: Currency, t: Currency) => (c || 0) * (S.rates[f] || 1) / (S.rates[t] || 1);
export const acc = (S: State, id: string | null | undefined) => S.accounts.find(a => a.id === id);
export const cat = (S: State, id: string | null | undefined) => S.cats.find(c => c.id === id) || { id: 'x', name: 'Прочее', icon: '🗂️', color: '#8B87A0', kind: 'exp' as const, env: 0, arch: false };
export const evBase = (S: State, e: EventItem) => toB(S, e.amt, e.cur);
export const isOut = (e: EventItem) => ['pay','exp','debt','give'].includes(e.kind) || (e.kind === 'repay' && e.dir === 'owe');

export function signOf(S: State, e: EventItem): number {
  const a = acc(S, e.acc);
  switch (e.kind) {
    case 'pay': case 'exp': return -1;
    case 'inc': case 'income': return 1;
    case 'debt': return -1;
    case 'debtin': return 1;
    case 'repay': return e.dir === 'owe' ? -1 : 1;
    case 'trf': { const t = acc(S, e.to); const fg = a && a.type === 'goal', tg = t && t.type === 'goal'; return fg ? 1 : tg ? -1 : 0; }
  }
  return 0;
}
export function effect(S: State, e: EventItem, dir: number) {
  const a = acc(S, e.acc); if (!a) return;
  if (e.kind === 'trf') { const t = acc(S, e.to); a.bal -= dir * e.amt; if (t) t.bal += dir * Math.round(conv(S, e.amt, e.cur, t.cur)); return; }
  const s = signOf(S, e); if (s !== 0) a.bal += dir * s * e.amt;
}
export const liquid = (S: State) => S.accounts.filter(a => !a.arch && a.type !== 'goal').reduce((s, a) => s + toB(S, a.bal, a.cur), 0);
export const goalsSum = (S: State) => S.accounts.filter(a => !a.arch && a.type === 'goal').reduce((s, a) => s + toB(S, a.bal, a.cur), 0);
export const oweSum = (S: State) => S.debts.filter(d => d.dir === 'owe').reduce((s, d) => s + toB(S, d.rem, d.cur), 0);
export const owedSum = (S: State) => S.debts.filter(d => d.dir === 'owed').reduce((s, d) => s + toB(S, d.rem, d.cur), 0);
export const envDaily = (S: State) => S.cats.filter(c => c.env > 0 && !c.arch).reduce((s, c) => s + c.env, 0) / dim(NOWY, NOWM);

export function ensure(S: State, from: string, to: string) {
  const have = new Set(S.events.map(e => e.sch + '|' + e.date));
  for (const s of S.sch) {
    if (s.paused) continue;
    const dates: string[] = [];
    if (s.rr.t === 'o') { if (s.rr.d >= from && s.rr.d <= to) dates.push(s.rr.d); }
    else {
      let y = +from.slice(0, 4), m = +from.slice(5, 7) - 1;
      const endY = +to.slice(0, 4), endM = +to.slice(5, 7) - 1;
      const anchor = s.rr.t === 'n' ? { y: +s.rr.a.slice(0, 4), m: +s.rr.a.slice(5, 7) - 1 } : { y, m };
      let guard = 0;
      while ((y < endY || (y === endY && m <= endM)) && guard++ < 400) {
        if (s.rr.t === 'm') dates.push(y + '-' + pad(m + 1) + '-' + pad(Math.min(s.rr.d, dim(y, m))));
        else if (s.rr.t === 'y' && m === s.rr.m) dates.push(y + '-' + pad(m + 1) + '-' + pad(Math.min(s.rr.d, dim(y, m))));
        else if (s.rr.t === 'n') { const diff = (y - anchor.y) * 12 + (m - anchor.m); if (diff >= 0 && diff % s.rr.n === 0) dates.push(y + '-' + pad(m + 1) + '-' + pad(Math.min(s.rr.d, dim(y, m)))); }
        m++; if (m > 11) { m = 0; y++; }
      }
    }
    for (const d of dates) {
      if (d < from || d > to) continue;
      const k = s.id + '|' + d; if (have.has(k)) continue; have.add(k);
      const past = d < TODAY;
      S.events.push({ id: Math.random().toString(36).slice(2, 10), sch: s.id, kind: s.kind === 'pay' ? 'pay' : 'inc', name: s.name, cat: s.cat, acc: s.acc, amt: s.amt, cur: s.cur, date: d, status: past ? (s.overdue ? 'pending' : 'paid') : 'pending', paidAt: past && !s.overdue ? d : null, note: '' });
    }
  }
}
export function regenFuture(S: State, sid: string) {
  S.events = S.events.filter(e => !(e.sch === sid && e.date >= TODAY && e.status === 'pending'));
  ensure(S, TODAY, addD(TODAY, 150));
}

export interface Projection { days: number; det: number[]; p10: number[]; p50: number[]; p90: number[]; marks: { i: number; up: boolean }[]; minIdx: number; minVal: number; minDate: string; gap: number; zero: number; b0: number; }
export function project(S: State, days = 45, runs = 500): Projection {
  ensure(S, TODAY, addD(TODAY, days + 2));
  const evs = S.events.filter(e => e.status === 'pending' && e.date <= addD(TODAY, days));
  const byDay = Array.from({ length: days }, () => 0); const marks: { i: number; up: boolean }[] = [];
  for (const e of evs) {
    let i = Math.max(0, Math.round((pISO(e.date).getTime() - pISO(TODAY).getTime()) / 864e5)); if (i >= days) i = days - 1;
    byDay[i] += signOf(S, e) * evBase(S, e);
    if (Math.abs(evBase(S, e)) >= 5000) marks.push({ i, up: signOf(S, e) > 0 });
  }
  const mean = envDaily(S), sd = mean * S.settings.spread / 100, b0 = liquid(S);
  const det: number[] = []; let b = b0;
  for (let d = 0; d < days; d++) { b += byDay[d] - mean; det.push(b); }
  const rng = mulberry(42);
  const norm = () => { const u = Math.max(rng(), 1e-9), v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const per: number[][] = Array.from({ length: days }, () => []);
  let gap = 0, zero = 0;
  for (let r = 0; r < runs; r++) {
    let bb = b0, mn = Infinity;
    for (let d = 0; d < days; d++) { const spend = Math.max(0, mean + sd * norm()); bb += byDay[d] - spend; per[d].push(bb); if (bb < mn) mn = bb; }
    if (mn < S.settings.buffer) gap++; if (mn < 0) zero++;
  }
  const p10: number[] = [], p50: number[] = [], p90: number[] = [];
  for (let d = 0; d < days; d++) { const a = per[d].sort((x, y) => x - y); p10.push(a[Math.floor(runs * .1)]); p50.push(a[Math.floor(runs * .5)]); p90.push(a[Math.floor(runs * .9)]); }
  let mi = 0; det.forEach((v, i) => { if (v < det[mi]) mi = i; });
  return { days, det, p10, p50, p90, marks, minIdx: mi, minVal: det[mi], minDate: addD(TODAY, mi), gap: Math.round(gap / runs * 100), zero: Math.round(zero / runs * 100), b0 };
}
export function monthStats(S: State) {
  const mk = NOWY + '-' + pad(NOWM + 1);
  const evs = S.events.filter(e => e.date.startsWith(mk) && e.status !== 'skipped');
  const inc = evs.filter(e => ['inc','income','debtin'].includes(e.kind)).reduce((s, e) => s + evBase(S, e), 0);
  const pay = evs.filter(e => ['pay','exp','debt'].includes(e.kind)).reduce((s, e) => s + evBase(S, e), 0);
  const env = S.cats.filter(c => c.env > 0 && !c.arch).reduce((s, c) => s + c.env, 0);
  const leftDays = dim(NOWY, NOWM) - new Date().getDate() + 1;
  const unpaid = S.events.filter(e => e.date.startsWith(mk) && e.date >= TODAY && e.status === 'pending' && ['pay','exp','debt'].includes(e.kind)).reduce((s, e) => s + evBase(S, e), 0);
  const free = liquid(S) - unpaid - env * leftDays / dim(NOWY, NOWM);
  const burn = (pay + env) / dim(NOWY, NOWM);
  return { inc, pay, env, free, load: inc ? Math.round((pay + env) / inc * 100) : 0, save: inc ? Math.round((inc - pay - env) / inc * 100) : 0, runway: burn > 0 ? Math.max(0, Math.round(free / burn)) : 999, liq: (pay + env) > 0 ? (liquid(S) / (pay + env)).toFixed(1) : '∞', worth: liquid(S) + goalsSum(S) + owedSum(S) - oweSum(S) };
}
```

src/lib/demoData.ts
```ts
import type { State } from '../types';
import { TODAY, NOWY, NOWM, pad, addD, ensure } from './finance';
import { mulberry } from './money';

const PAL = ['#7C3AED','#C026D3','#3B82F6','#06B6D4','#16A34A','#F59E0B','#EC4899','#EF4444'];
const uid = () => Math.random().toString(36).slice(2, 10);

export function seed(): State {
  const raw: [string, string, number, number?][] = [
    ['Продукты','🍔',1,70000],['Кафе и доставка','☕',1],['Топливо','⛽',1,25000],['Такси','🚕',1],
    ['Авто','🔧',1],['Коммуналка','🏠',1],['Аренда','🏘️',1],['Связь и интернет','📱',1],
    ['Подписки','🔁',1],['Одежда','🛍️',1],['Маркетплейсы','📦',1],['Здоровье','💊',1],
    ['Спорт','🏋️',1],['Развлечения','🎮',1],['Путешествия','✈️',1],['Подарки','🎁',1],
    ['Питомцы','🐾',1],['Образование','📚',1],['Комиссии и налоги','💳',1],['Прочее','🗂️',1],
    ['Зарплата','💼',0],['Фриланс','🧑‍💻',0],['Продажа','🏷️',0],['Подарок','🎀',0],
    ['Кэшбэк','🪙',0],['Проценты','🏦',0],['Возврат долга','🤝',0],['Прочее','✨',0]
  ];
  const cats = raw.map((c, i) => ({ id: 'c' + i, name: c[0], icon: c[1], kind: (c[2] ? 'exp' : 'inc') as 'exp' | 'inc', color: PAL[i % 8], env: c[3] || 0, arch: false }));
  const accounts = [
    { id: 'a1', name: 'Карта BYN', icon: '💳', cur: 'BYN' as const, type: 'card' as const, bal: 124050, arch: false },
    { id: 'a2', name: 'Наличные Br', icon: '💵', cur: 'BYN' as const, type: 'cash' as const, bal: 18000, arch: false },
    { id: 'a3', name: 'Наличные $', icon: '💵', cur: 'USD' as const, type: 'cash' as const, bal: 35000, arch: false },
    { id: 'g1', name: 'Отпуск', icon: '🏖️', cur: 'USD' as const, type: 'goal' as const, bal: 62000, target: 150000, arch: false },
    { id: 'g2', name: 'Подушка', icon: '🛟', cur: 'BYN' as const, type: 'goal' as const, bal: 40000, target: 300000, arch: false }
  ];
  const sch = [
    { id: 's1', kind: 'pay' as const, name: 'Аренда', cat: 'c6', acc: 'a1', amt: 60000, cur: 'BYN' as const, rr: { t: 'm' as const, d: 1 }, paused: false },
    { id: 's2', kind: 'pay' as const, name: 'Коммуналка', cat: 'c5', acc: 'a1', amt: 14500, cur: 'BYN' as const, rr: { t: 'm' as const, d: 25 }, paused: false },
    { id: 's3', kind: 'pay' as const, name: 'Интернет', cat: 'c7', acc: 'a1', amt: 4500, cur: 'BYN' as const, rr: { t: 'm' as const, d: 15 }, paused: false },
    { id: 's4', kind: 'pay' as const, name: 'Мобильный', cat: 'c7', acc: 'a1', amt: 2500, cur: 'BYN' as const, rr: { t: 'm' as const, d: 12 }, paused: false, overdue: true },
    { id: 's5', kind: 'pay' as const, name: 'Netflix', cat: 'c8', acc: 'a3', amt: 1599, cur: 'USD' as const, rr: { t: 'm' as const, d: 28 }, paused: false },
    { id: 's6', kind: 'pay' as const, name: 'iCloud', cat: 'c8', acc: 'a3', amt: 299, cur: 'USD' as const, rr: { t: 'm' as const, d: 5 }, paused: false },
    { id: 's7', kind: 'pay' as const, name: 'Спортзал', cat: 'c12', acc: 'a1', amt: 6000, cur: 'BYN' as const, rr: { t: 'm' as const, d: 3 }, paused: false },
    { id: 's8', kind: 'pay' as const, name: 'Страховка Yeti', cat: 'c4', acc: 'a1', amt: 24000, cur: 'BYN' as const, rr: { t: 'y' as const, m: 2, d: 10 }, paused: false },
    { id: 's9', kind: 'inc' as const, name: 'Зарплата', cat: 'c20', acc: 'a1', amt: 240000, cur: 'BYN' as const, rr: { t: 'm' as const, d: 25 }, paused: false },
    { id: 's10', kind: 'inc' as const, name: 'Аванс', cat: 'c20', acc: 'a1', amt: 110000, cur: 'BYN' as const, rr: { t: 'm' as const, d: 10 }, paused: false },
    { id: 's11', kind: 'inc' as const, name: 'Фриланс-проект', cat: 'c21', acc: 'a3', amt: 40000, cur: 'USD' as const, rr: { t: 'o' as const, d: addD(TODAY, 12) }, paused: false }
  ];
  const debts = [
    { id: 'd1', dir: 'owe' as const, person: 'Друг Вован', amt: 20000, rem: 20000, cur: 'USD' as const, due: addD(TODAY, 6), note: 'на дроне', hist: [] },
    { id: 'd2', dir: 'owed' as const, person: 'Коллега Саня', amt: 30000, rem: 30000, cur: 'BYN' as const, due: addD(TODAY, 15), note: '', hist: [] }
  ];
  const hist = [];
  for (let i = 5; i >= 1; i--) {
    const d = new Date(NOWY, NOWM - i, 1); const r = mulberry(i * 77)();
    hist.push({ m: d.getFullYear() + '-' + pad(d.getMonth() + 1), inc: 330000 + Math.round(r * 40000), out: 225000 + Math.round(r * 30000), env: 82000 + Math.round(r * 20000), worth: 150000 - i * 18000 + Math.round(r * 15000) });
  }
  const S: State = {
    settings: { base: 'BYN', push: '09:00', early: true, view: 'cal', buffer: 30000, privacy: false, sound: true, spread: 20 },
    accounts, cats, sch, events: [], debts, rates: { BYN: 1, USD: 3.28, RUB: 0.0365 }, rateUp: TODAY,
    hist, queue: 0, ui: { filter: 'all', q: '', sort: 'date' }, tab: 'home', sheets: [], toasts: []
  };
  S.events.push(
    { id: uid(), sch: null, kind: 'exp', name: 'Ремонт Йети', cat: 'c4', acc: 'a1', amt: 48000, cur: 'BYN', date: addD(TODAY, 4), status: 'pending', note: 'подвеска стучит' },
    { id: uid(), sch: null, kind: 'exp', name: 'Подарок маме', cat: 'c15', acc: 'a1', amt: 8000, cur: 'BYN', date: addD(TODAY, 9), status: 'pending', note: '' },
    { id: uid(), sch: null, kind: 'debt', debt: 'd1', name: 'Долг: Друг Вован', cat: 'c19', acc: 'a3', amt: 20000, cur: 'USD', date: addD(TODAY, 6), status: 'pending', note: '' },
    { id: uid(), sch: null, kind: 'debtin', debt: 'd2', name: 'Вернут: Коллега Саня', cat: 'c26', acc: 'a1', amt: 30000, cur: 'BYN', date: addD(TODAY, 15), status: 'pending', note: '' }
  );
  ensure(S, addD(TODAY, -40), addD(TODAY, 150));
  return S;
}
```

src/store.ts
```ts
import { useSyncExternalStore } from 'react';
import type { State, Sheet, Draft, EventItem, Currency } from './types';
import { seed } from './lib/demoData';
import { TODAY, addD, ensure, regenFuture, effect, conv, acc } from './lib/finance';

const LS = 'buckly_react_v1';
const listeners = new Set<() => void>();
let undoSnap: string | null = null;
let toastId = 1;

function persistable(S: State) {
  const { settings, accounts, cats, sch, events, debts, rates, rateUp, hist, queue, ui } = S;
  return { settings, accounts, cats, sch, events, debts, rates, rateUp, hist, queue, ui };
}
function load(): State | null {
  try { const r = localStorage.getItem(LS); if (r) return { ...seed(), ...JSON.parse(r), tab: 'home', sheets: [], toasts: [] } as State; } catch {}
  return null;
}
let state: State = load() || seed();
ensure(state, addD(TODAY, -40), addD(TODAY, 150));
function persist() { try { localStorage.setItem(LS, JSON.stringify(persistable(state))); } catch {} }
function emit() { listeners.forEach(l => l()); }
export function useStore(): State { return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => state); }
export function get(): State { return state; }
export function update(fn: (s: State) => void, undoable = false) {
  if (undoable) undoSnap = JSON.stringify(persistable(state));
  fn(state);
  state = { ...state };
  persist(); emit();
}
export function toast(msg: string, undo = false) {
  update(s => { s.toasts = [...s.toasts, { id: toastId++, msg, undo }]; });
  const id = toastId - 1;
  setTimeout(() => update(s => { s.toasts = s.toasts.filter(t => t.id !== id); }), 4200);
}
export function undo() {
  if (!undoSnap) return;
  const data = JSON.parse(undoSnap); undoSnap = null;
  update(s => { Object.assign(s, data); s.sheets = []; });
  toast('Отменено');
}
/* sheets */
export const pushSheet = (kind: string, data: any = {}) => update(s => { s.sheets = [...s.sheets, { kind, data }]; });
export const replaceSheet = (kind: string, data: any = {}) => update(s => { if (s.sheets.length) s.sheets = [...s.sheets.slice(0, -1), { kind, data }]; else s.sheets = [{ kind, data }]; });
export const closeSheet = () => update(s => { s.sheets = s.sheets.slice(0, -1); });
export const closeAll = () => update(s => { s.sheets = []; });
export const setTab = (t: string) => update(s => { s.tab = t; });
export const setUi = (p: Partial<State['ui']>) => update(s => { s.ui = { ...s.ui, ...p }; });
export const setSetting = (k: keyof State['settings'], v: any) => update(s => { (s.settings as any)[k] = v; });
/* domain */
export function pay(id: string) {
  const e = state.events.find(x => x.id === id); if (!e || e.status === 'paid') return;
  update(s => {
    const ev = s.events.find(x => x.id === id)!;
    effect(s, ev, 1); ev.status = 'paid'; ev.paidAt = TODAY;
    if (ev.debt) { const d = s.debts.find(x => x.id === ev.debt); if (d) { d.rem = Math.max(0, d.rem - ev.amt); d.hist.push({ date: TODAY, amt: ev.amt }); } }
    if (!navigator.onLine) s.queue++;
  }, true);
  toast('Оплачено: ' + e.name, true);
}
export function skip(id: string) { update(s => { const e = s.events.find(x => x.id === id); if (e) e.status = 'skipped'; }, true); closeAll(); toast('Пропущено в этом месяце', true); }
export function pause(sid: string) {
  update(s => { const sc = s.sch.find(x => x.id === sid); if (!sc) return; sc.paused = !sc.paused; if (sc.paused) regenFuture(s, sid); else ensure(s, TODAY, addD(TODAY, 150)); }, true);
  closeAll(); toast('Серия ' + (state.sch.find(x => x.id === sid)?.paused ? 'на паузе' : 'возобновлена'), true);
}
export function delEvent(id: string) {
  update(s => { const e = s.events.find(x => x.id === id); if (!e) return; if (e.status === 'paid') effect(s, e, -1); s.events = s.events.filter(x => x.id !== id); }, true);
  closeAll(); toast('Удалено', true);
}
export function saveDraft(d: Draft, scope: 'this' | 'future' | null) {
  update(s => {
    const name = d.name || (d.type === 'trf' ? 'Перевод' : d.type === 'debt' ? 'Долг: ' + d.person : (s.cats.find(c => c.id === d.cat)?.name || 'Операция'));
    if (d.editing) {
      const ev = s.events.find(x => x.id === d.editing); if (!ev) return;
      if (scope === 'future' && ev.sch) {
        const sc = s.sch.find(x => x.id === ev.sch);
        if (sc) { Object.assign(sc, { name, amt: d.amt, cur: d.cur, cat: d.cat || sc.cat, acc: d.acc || sc.acc }); regenFuture(s, sc.id); }
      } else {
        if (ev.status === 'paid') effect(s, ev, -1);
        Object.assign(ev, { name, amt: d.amt, cur: d.cur, cat: d.cat || ev.cat, acc: d.acc || ev.acc, date: d.date, note: d.note });
        if (ev.status === 'paid') effect(s, ev, 1);
      }
      return;
    }
    const uid = Math.random().toString(36).slice(2, 10);
    if (d.type === 'pay' || d.type === 'inc') {
      const rr = d.repeat === 'o' ? { t: 'o' as const, d: d.date } : d.repeat === 'm' ? { t: 'm' as const, d: +d.date.slice(8, 10) } : d.repeat === 'y' ? { t: 'y' as const, m: +d.date.slice(5, 7) - 1, d: +d.date.slice(8, 10) } : { t: 'n' as const, n: d.n, d: +d.date.slice(8, 10), a: d.date };
      s.sch.push({ id: uid, kind: d.type === 'pay' ? 'pay' : 'inc', name, cat: d.cat || 'c19', acc: d.acc || 'a1', amt: d.amt, cur: d.cur, rr, paused: false });
      ensure(s, TODAY, addD(TODAY, 150));
    } else if (d.type === 'exp' || d.type === 'income') {
      const e: EventItem = { id: uid, sch: null, kind: d.type, name, cat: d.cat || 'c19', acc: d.acc || 'a1', amt: d.amt, cur: d.cur, date: d.date, status: d.date <= TODAY ? 'paid' : 'pending', paidAt: d.date <= TODAY ? TODAY : null, note: d.note };
      s.events.push(e); if (e.status === 'paid') effect(s, e, 1);
    } else if (d.type === 'trf') {
      const e: EventItem = { id: uid, sch: null, kind: 'trf', name, cat: 'c19', acc: d.acc || 'a1', to: d.to || undefined, amt: d.amt, cur: d.cur, date: TODAY, status: 'paid', paidAt: TODAY, note: d.note };
      s.events.push(e); effect(s, e, 1);
    } else if (d.type === 'debt') {
      const debt = { id: uid, dir: d.dir, person: d.person || 'Кто-то', amt: d.amt, rem: d.amt, cur: d.cur, due: d.date, note: d.note, hist: [] };
      s.debts.push(debt);
      s.events.push({ id: uid, sch: null, kind: d.dir === 'owe' ? 'debt' : 'debtin', debt: debt.id, name: (d.dir === 'owe' ? 'Долг: ' : 'Вернут: ') + debt.person, cat: d.dir === 'owe' ? 'c19' : 'c26', acc: d.acc || 'a1', amt: d.amt, cur: d.cur, date: d.date, status: 'pending', note: d.note });
    }
  }, true);
  closeAll(); toast('Сохранено', true);
}
export function debtRepay(id: string, cents: number) {
  update(s => {
    const debt = s.debts.find(x => x.id === id); if (!debt) return;
    const amt = Math.min(cents, debt.rem); if (amt <= 0) return;
    const a = s.accounts.find(x => !x.arch && x.type !== 'goal' && x.cur === debt.cur) || s.accounts[0];
    const e: EventItem = { id: Math.random().toString(36).slice(2, 10), sch: null, kind: 'repay', dir: debt.dir, debt: debt.id, name: (debt.dir === 'owe' ? 'Погашение: ' : 'Возврат: ') + debt.person, cat: 'c19', acc: a.id, amt, cur: debt.cur, date: TODAY, status: 'paid', paidAt: TODAY, note: '' };
    s.events.push(e); effect(s, e, 1); debt.rem -= amt; debt.hist.push({ date: TODAY, amt });
    const due = s.events.find(x => x.debt === debt.id && x.status === 'pending');
    if (due) { if (debt.rem <= 0) { due.status = 'paid'; due.paidAt = TODAY; } else due.amt = debt.rem; }
  }, true);
  closeAll(); toast('Долг обновлён', true);
}
export function goalDep(id: string, cents: number) {
  update(s => {
    const g = acc(s, id); if (!g) return;
    const from = s.accounts.find(a => !a.arch && a.type !== 'goal' && a.cur === g.cur) || s.accounts.find(a => !a.arch && a.type !== 'goal');
    if (!from) return;
    const e: EventItem = { id: Math.random().toString(36).slice(2, 10), sch: null, kind: 'trf', name: 'В копилку ' + g.name, cat: 'c19', acc: from.id, to: g.id, amt: from.cur === g.cur ? cents : Math.round(conv(s, cents, 'BYN', from.cur)), cur: from.cur, date: TODAY, status: 'paid', paidAt: TODAY, note: '' };
    s.events.push(e); effect(s, e, 1);
  }, true);
  closeAll(); toast('Закинуто в копилку', true);
}
export function rateSet(cur: Currency, val: number) { update(s => { s.rates[cur] = val; s.rateUp = TODAY; }, true); toast('Курс обновлён', true); }
export function rateRefresh() {
  update(s => { const r = Math.random; s.rates.USD = +(3.28 * (1 + (r() - .5) * .01)).toFixed(4); s.rates.RUB = +(0.0365 * (1 + (r() - .5) * .01)).toFixed(5); s.rateUp = TODAY; }, true);
  toast('Курсы обновлены', true);
}
export function reset() { try { localStorage.removeItem(LS); } catch {} state = { ...seed(), tab: 'home', sheets: [], toasts: [] }; ensure(state, addD(TODAY, -40), addD(TODAY, 150)); persist(); emit(); toast('Демо-данные пересозданы'); }
export function exportCsv() {
  const rows: string[][] = [['date','kind','name','category','account','amount','currency','status']];
  state.events.forEach(e => rows.push([e.date, e.kind, e.name, (state.cats.find(c => c.id === e.cat)?.name || ''), (acc(state, e.acc)?.name || ''), (e.amt / 100).toFixed(2), e.cur, e.status]));
  const csv = rows.map(r => r.map(x => '"' + String(x).replace(/"/g, '""') + '"').join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
  a.download = 'buckly.csv'; a.click();
  toast('CSV выгружен');
}
```

src/components/icons.tsx
```tsx
import React from 'react';
type P = { size?: number; className?: string };
const S = ({ size = 22, className = '', children }: P & { children: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>{children}</svg>
);
export const IHome = (p: P) => <S {...p}><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /></S>;
export const ICal = (p: P) => <S {...p}><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></S>;
export const IChart = (p: P) => <S {...p}><path d="M4 20V10M10 20V4M16 20v-7M21 20H3" /></S>;
export const IMore = (p: P) => <S {...p}><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></S>;
export const IEye = (p: P) => <S {...p}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="3" /></S>;
export const IEyeOff = (p: P) => <S {...p}><path d="M3 3l18 18M10.5 5.2A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9M6.6 6.6A16.8 16.8 0 0 0 2 12s3.5 7 10 7a10.7 10.7 0 0 0 4.4-.9" /></S>;
export const ISound = (p: P) => <S {...p}><path d="M11 5L6 9H2v6h4l5 4V5z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></S>;
export const IMute = (p: P) => <S {...p}><path d="M11 5L6 9H2v6h4l5 4V5z" /><path d="M22 9l-6 6M16 9l6 6" /></S>;
export const ICheck = (p: P) => <S {...p}><path d="M20 6L9 17l-5-5" /></S>;
export const IBack = (p: P) => <S {...p}><path d="M15 18l-6-6 6-6" /></S>;
export const IX = (p: P) => <S {...p}><path d="M18 6L6 18M6 6l12 12" /></S>;
export const IEdit = (p: P) => <S {...p}><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" /></S>;
export const ITrash = (p: P) => <S {...p}><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" /></S>;
export const IPause = (p: P) => <S {...p}><path d="M10 4H6v16h4zM18 4h-4v16h4z" /></S>;
export const IPlay = (p: P) => <S {...p}><path d="M6 4l14 8-14 8z" /></S>;
export const ISkip = (p: P) => <S {...p}><path d="M5 4l10 8-10 8zM19 5v14" /></S>;
export const IDown = (p: P) => <S {...p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /></S>;
export const IRefresh = (p: P) => <S {...p}><path d="M23 4v6h-6M1 20v-6h6" /><path d="M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15" /></S>;
```

src/components/Mascot.tsx
```tsx
import React from 'react';
export type Mood = 'happy' | 'worried' | 'broke';
export default function Mascot({ mood = 'happy', size = 76 }: { mood?: Mood; size?: number }) {
  const gid = 'mg' + mood + size;
  const eyes = mood === 'happy'
    ? <path d="M38 46q5-7 10 0M62 46q5-7 10 0" stroke="#2A1B4A" strokeWidth="3.5" fill="none" strokeLinecap="round" />
    : mood === 'worried'
      ? <g><circle cx="43" cy="47" r="4" fill="#2A1B4A" /><circle cx="67" cy="47" r="4" fill="#2A1B4A" /><path d="M36 38l12 4M74 38l-12 4" stroke="#2A1B4A" strokeWidth="3" strokeLinecap="round" /></g>
      : <g><path d="M38 48l10 4M72 48l-10 4" stroke="#2A1B4A" strokeWidth="3.5" strokeLinecap="round" /><circle cx="45" cy="55" r="3" fill="#2A1B4A" /><circle cx="65" cy="55" r="3" fill="#2A1B4A" /><path d="M74 58q4 6 0 9q-4-3 0-9" fill="#7DD3FC" /></g>;
  const mouth = mood === 'happy'
    ? <path d="M46 62q9 8 18 0" stroke="#2A1B4A" strokeWidth="3.5" fill="none" strokeLinecap="round" />
    : mood === 'worried' ? <circle cx="55" cy="66" r="4.5" fill="#2A1B4A" />
      : <path d="M46 68q9-7 18 0" stroke="#2A1B4A" strokeWidth="3.5" fill="none" strokeLinecap="round" />;
  return (
    <svg width={size} height={size} viewBox="0 0 110 110" aria-hidden="true">
      <defs><linearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#C084FC" /><stop offset="1" stopColor="#7C3AED" /></linearGradient></defs>
      <path d="M28 62C18 34 32 12 55 12C82 12 94 34 90 60C87 82 72 96 55 96C38 96 34 82 28 62Z" fill={`url(#${gid})`} />
      <ellipse cx="42" cy="26" rx="12" ry="7" fill="#fff" opacity=".28" transform="rotate(-18 42 26)" />
      {eyes}{mouth}
      <circle cx="88" cy="88" r="14" fill="#FBBF24" stroke="#F59E0B" strokeWidth="3" />
      <text x="88" y="94" textAnchor="middle" fontSize="15" fontWeight="900" fill="#92400E">$</text>
    </svg>
  );
}
```

src/components/TabButton.tsx
```tsx
import React from 'react';
export default function TabButton({ on, label, onClick, children }: { on: boolean; label: string; onClick: () => void; children: React.ReactNode }) {
  return <button className={'tb' + (on ? ' on' : '')} onClick={onClick}>{children}<span>{label}</span></button>;
}
```

src/components/BottomSheet.tsx
```tsx
import React, { useEffect, useRef } from 'react';
export default function BottomSheet({ open, resetKey, onClose, children }: { open: boolean; resetKey: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (ref.current) ref.current.scrollTop = 0; }, [resetKey]);
  if (!open) return null;
  return (
    <div id="sheetRoot" className="open">
      <div className="scrim" onClick={onClose} />
      <div className="sheet" ref={ref}>{children}</div>
    </div>
  );
}
```

src/components/ForecastChart.tsx
```tsx
import React from 'react';
import type { State } from '../types';
import type { Projection } from '../lib/finance';
import { TODAY, addD, pISO, MONS } from '../lib/finance';
import { short } from '../lib/money';

export function ForecastChart({ S, pr }: { S: State; pr: Projection }) {
  const W = 360, H = 176, L = 8, R = 8, T = 16, B = 24, n = pr.days;
  const all = [...pr.p10, ...pr.p90, S.settings.buffer, 0];
  let mn = Math.min(...all), mx = Math.max(...all); const pd = (mx - mn) * .08 || 1000; mn -= pd; mx += pd;
  const x = (i: number) => L + (W - L - R) * i / (n - 1);
  const y = (v: number) => T + (H - T - B) * (1 - (v - mn) / (mx - mn));
  let corr = 'M' + x(0).toFixed(1) + ',' + y(pr.p90[0]).toFixed(1);
  for (let i = 1; i < n; i++) corr += 'L' + x(i).toFixed(1) + ',' + y(pr.p90[i]).toFixed(1);
  for (let i = n - 1; i >= 0; i--) corr += 'L' + x(i).toFixed(1) + ',' + y(pr.p10[i]).toFixed(1);
  corr += 'Z';
  const line = pr.p50.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1)).join('');
  const by = y(S.settings.buffer), zy = y(0), mi = pr.minIdx;
  const mxX = Math.min(Math.max(x(mi), 52), W - 64), myY = Math.max(y(pr.p50[mi]) - 12, 12);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', display: 'block' }}>
      <defs><linearGradient id="flg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#A855F7" /><stop offset="1" stopColor="#C026D3" /></linearGradient></defs>
      <path d={corr} fill="rgba(124,58,237,.14)" />
      {mn < 0 && mx > 0 && <line x1={L} x2={W - R} y1={zy} y2={zy} stroke="#EF4444" strokeWidth="1" strokeDasharray="3 4" opacity=".5" />}
      <line x1={L} x2={W - R} y1={by} y2={by} stroke="#F59E0B" strokeWidth="1.4" strokeDasharray="5 4" />
      <text x={W - R} y={by - 4} fontSize="9" fontWeight="800" fill="#B45309" textAnchor="end">подушка {short(S.settings.buffer, S.settings.base, S.settings.privacy)}</text>
      <path d={line} fill="none" stroke="url(#flg)" strokeWidth="2.6" strokeLinecap="round" />
      {pr.marks.map((m, i) => <circle key={i} cx={x(m.i)} cy={y(pr.p50[m.i])} r="3.4" fill={m.up ? '#16A34A' : '#EF4444'} stroke="#fff" strokeWidth="1.4" />)}
      <circle cx={x(mi)} cy={y(pr.p50[mi])} r="4.6" fill={pr.minVal < S.settings.buffer ? '#EF4444' : '#7C3AED'} stroke="#fff" strokeWidth="2" />
      <text x={mxX} y={myY} fontSize="10" fontWeight="900" fill={pr.minVal < S.settings.buffer ? '#B91C1C' : '#6D28D9'} textAnchor="middle">мин {short(pr.minVal, S.settings.base, S.settings.privacy)} · {pISO(pr.minDate).getDate()} {MONS[pISO(pr.minDate).getMonth()]}</text>
      {[0, Math.floor(n / 2), n - 1].map(i => { const d = pISO(addD(TODAY, i)); return <text key={i} x={x(i)} y={H - 6} fontSize="9" fontWeight="800" fill="#8B87A0" textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>{d.getDate()} {MONS[d.getMonth()]}</text>; })}
    </svg>
  );
}
export function BarsChart({ rows }: { rows: { m: string; inc: number; out: number }[] }) {
  const W = 360, H = 180, T = 14, B = 26;
  const mx = Math.max(...rows.map(r => Math.max(r.inc, r.out)), 1) * 1.12;
  const gw = W / rows.length, bw = 13;
  const y = (v: number) => T + (H - T - B) * (1 - v / mx);
  let line = '';
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', display: 'block' }}>
      <defs><linearGradient id="bg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#A855F7" /><stop offset="1" stopColor="#7C3AED" /></linearGradient></defs>
      {[.33, .66, 1].map(f => <line key={f} x1="0" x2={W} y1={y(mx * f)} y2={y(mx * f)} stroke="#E9E4F4" strokeWidth="1" />)}
      {rows.map((r, i) => {
        const cx = gw * i + gw / 2, f = Math.max(0, r.inc - r.out);
        line += (i ? 'L' : 'M') + cx.toFixed(1) + ',' + y(f).toFixed(1);
        return (
          <g key={r.m}>
            <rect x={cx - bw - 2} y={y(r.inc)} width={bw} height={H - B - y(r.inc)} rx="5" fill="url(#bg1)" />
            <rect x={cx + 2} y={y(r.out)} width={bw} height={H - B - y(r.out)} rx="5" fill="#E9D5FF" />
            <circle cx={cx} cy={y(f)} r="3" fill="#16A34A" stroke="#fff" strokeWidth="1.4" />
            <text x={cx} y={H - 8} fontSize="9" fontWeight="800" fill="#8B87A0" textAnchor="middle">{MONS[+r.m.slice(5, 7) - 1]}</text>
          </g>
        );
      })}
      <path d={line} fill="none" stroke="#16A34A" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
export function DonutChart({ parts, privacy }: { parts: { name: string; icon: string; color: string; v: number }[]; privacy: boolean }) {
  const total = parts.reduce((s, p) => s + p.v, 0) || 1, r = 52, C = 2 * Math.PI * r; let off = 0;
  return (
    <svg viewBox="0 0 140 140" style={{ width: 132, height: 132, flex: 'none' }}>
      {parts.map(p => { const f = p.v / total; const el = <circle key={p.name} r={r} cx="70" cy="70" fill="none" stroke={p.color} strokeWidth="17" strokeDasharray={`${(f * C).toFixed(2)} ${C.toFixed(2)}`} strokeDashoffset={(-off * C).toFixed(2)} transform="rotate(-90 70 70)" />; off += f; return el; })}
      <circle r="34" cx="70" cy="70" fill="#fff" />
      <text x="70" y="66" textAnchor="middle" fontSize="13" fontWeight="900" fill="#1B1430">{short(total, 'BYN', privacy)}</text>
      <text x="70" y="82" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#8B87A0">в месяц</text>
    </svg>
  );
}
export function SparkChart({ vals }: { vals: number[] }) {
  const W = 320, H = 64, mn = Math.min(...vals), mx = Math.max(...vals), pd = (mx - mn) * .15 || 1;
  const x = (i: number) => 6 + (W - 12) * i / (vals.length - 1);
  const y = (v: number) => 6 + (H - 12) * (1 - (v - mn + pd) / (mx - mn + 2 * pd));
  const p = vals.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1)).join('');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', display: 'block' }}>
      <path d={`${p}L${x(vals.length - 1)},${H}L${x(0)},${H}Z`} fill="rgba(22,163,74,.12)" />
      <path d={p} fill="none" stroke="#16A34A" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx={x(vals.length - 1)} cy={y(vals[vals.length - 1])} r="4" fill="#16A34A" stroke="#fff" strokeWidth="2" />
    </svg>
  );
}
```

src/components/Keypad.tsx
```tsx
import React, { useState } from 'react';
import type { Currency } from '../types';
import { CUR, calcExpr } from '../lib/money';
const KEYS = ['7','8','9','⌫','4','5','6','+','1','2','3','−','.','0','×','÷'];
export default function Keypad({ curs, initialCur, onDone, onError }: { curs?: Currency[]; initialCur?: Currency; onDone: (cents: number, cur: Currency) => void; onError?: () => void }) {
  const [expr, setExpr] = useState('');
  const [cur, setCur] = useState<Currency>(initialCur || 'BYN');
  const [shake, setShake] = useState(false);
  const v = calcExpr(expr);
  const press = (k: string) => {
    if (k === '⌫') setExpr(e => e.slice(0, -1));
    else if ('+-×÷−'.includes(k)) setExpr(e => { const last = e.slice(-1); if ('+-×÷−'.includes(last)) return e.slice(0, -1) + k; return e ? e + k : e; });
    else setExpr(e => e.length < 16 ? e + k : e);
  };
  const done = () => {
    const val = calcExpr(expr);
    if (!isFinite(val) || val <= 0) { setShake(true); setTimeout(() => setShake(false), 350); onError?.(); return; }
    onDone(Math.round(val * 100), cur);
  };
  return (
    <div>
      {curs && <div className="chips">{curs.map(c => <button key={c} className={'chip' + (cur === c ? ' on' : '')} onClick={() => setCur(c)}>{CUR[c]} {c}</button>)}</div>}
      <div className={'kdisp' + (shake ? ' shake' : '')}>
        <div className="ex">{expr || '0'}</div>
        <div className="rs">{isFinite(v) && expr ? '= ' + new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(v) + ' ' + CUR[cur] : ''}</div>
      </div>
      <div className="keys">
        {KEYS.map(k => <button key={k} className={'key' + ('+-×÷⌫−'.includes(k) ? ' op' : '')} onClick={() => press(k)}>{k}</button>)}
        <button className="key ok" style={{ gridColumn: '1/-1' }} onClick={done}>Далее →</button>
      </div>
    </div>
  );
}
```

src/components/EvRow.tsx
```tsx
import React from 'react';
import type { State, EventItem } from '../types';
import { cat, acc, isOut, pISO, MONS, TODAY } from '../lib/finance';
import { money } from '../lib/money';
import { pay } from '../store';
export function StatusPill({ e }: { e: EventItem }) {
  if (e.status === 'paid') return <span className="pill grn">оплачено</span>;
  if (e.status === 'skipped') return <span className="pill gry">пропущено</span>;
  if (e.date < TODAY) return <span className="pill red">просрочено</span>;
  if (e.date === TODAY) return <span className="pill amb">сегодня</span>;
  return <span className="pill pur">{pISO(e.date).getDate()} {MONS[pISO(e.date).getMonth()]}</span>;
}
export default function EvRow({ S, e, withBtn, onOpen }: { S: State; e: EventItem; withBtn?: boolean; onOpen?: (id: string) => void }) {
  const c = cat(S, e.cat), out = isOut(e);
  const amt = (out ? '−' : '+') + money(e.amt, e.cur, S.settings.privacy).replace('−', '');
  return (
    <div className="payrow" onClick={() => onOpen?.(e.id)}>
      <div className="catic" style={{ background: c.color + '1A' }}>{c.icon}</div>
      <div><div className="nm">{e.name}</div><div className="sb">{acc(S, e.acc)?.name || ''} · <StatusPill e={e} /></div></div>
      <div className="amt" style={{ color: out ? '#1B1430' : '#16A34A' }}>{amt}</div>
      {withBtn && e.status === 'pending' && <button className="paybtn" title="оплатил" onClick={ev => { ev.stopPropagation(); pay(e.id); }}>✓</button>}
    </div>
  );
}
```

src/components/AppShell.tsx
```tsx
import React from 'react';
import { useStore, setTab, setSetting, closeSheet, pushSheet, undo } from '../store';
import { short } from '../lib/money';
import Mascot from './Mascot';
import TabButton from './TabButton';
import BottomSheet from './BottomSheet';
import { IHome, ICal, IChart, IMore, IEye, IEyeOff, ISound, IMute } from './icons';
import { renderSheet } from '../sheets';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const S = useStore();
  const top = S.sheets[S.sheets.length - 1];
  return (
    <div id="app">
      <header id="top">
        <div className="logo"><Mascot mood="happy" size={30} /><span>Buck<b>ly</b></span></div>
        <div className="sp" />
        {!navigator.onLine && <div id="offdot" className="on">⚡ офлайн{S.queue ? ' · ' + S.queue : ''}</div>}
        <button className="icobtn" title="звук" onClick={() => setSetting('sound', !S.settings.sound)}>{S.settings.sound ? <ISound size={17} /> : <IMute size={17} />}</button>
        <button className="icobtn" title="скрыть суммы" onClick={() => setSetting('privacy', !S.settings.privacy)}>{S.settings.privacy ? <IEyeOff size={17} /> : <IEye size={17} />}</button>
      </header>
      <main id="main">{children}</main>
      <nav className="tabbar">
        <TabButton on={S.tab === 'home'} label="Главная" onClick={() => setTab('home')}><IHome /></TabButton>
        <TabButton on={S.tab === 'pay'} label="Платежи" onClick={() => setTab('pay')}><ICal /></TabButton>
        <button className="fab" onClick={() => pushSheet('fab')}>+</button>
        <TabButton on={S.tab === 'ana'} label="Аналитика" onClick={() => setTab('ana')}><IChart /></TabButton>
        <TabButton on={S.tab === 'more'} label="Ещё" onClick={() => setTab('more')}><IMore /></TabButton>
      </nav>
      <BottomSheet open={!!top} resetKey={top ? top.kind + ':' + S.sheets.length : ''} onClose={closeSheet}>
        {top ? renderSheet(top, S) : null}
      </BottomSheet>
      <div id="toastRoot">
        {S.toasts.map(t => (
          <div className="toast" key={t.id}><span>{t.msg}</span>{t.undo && <button onClick={undo}>Отменить</button>}</div>
        ))}
      </div>
    </div>
  );
}
```

src/pages/Home.tsx
```tsx
import React from 'react';
import { useStore, pushSheet, pay } from '../store';
import { monthStats, project, liquid, goalsSum, owedSum, oweSum, TODAY, MON, NOWM, NOWY, pISO, MONS, isOut } from '../lib/finance';
import { money, short } from '../lib/money';
import Mascot from '../components/Mascot';
import { ForecastChart } from '../components/ForecastChart';
import EvRow from '../components/EvRow';

export default function Home() {
  const S = useStore();
  const st = monthStats(S), pr = project(S, 45);
  const mood = pr.minVal < 0 ? 'broke' : pr.minVal < S.settings.buffer ? 'worried' : 'happy';
  const upcoming = S.events.filter(e => e.status === 'pending' && e.date >= TODAY && ['pay','exp','debt'].includes(e.kind)).sort((a, b) => a.date < b.date ? -1 : 1).slice(0, 5);
  const goals = S.accounts.filter(a => a.type === 'goal' && !a.arch);
  return (
    <div>
      <h1 className="pg fu">{MON[NOWM][0].toUpperCase() + MON[NOWM].slice(1)} {NOWY}<small>доживу до зарплаты — научно</small></h1>
      <div className="hero fu" style={{ '--i': 1 } as React.CSSProperties}>
        <div className="lbl">Свободные деньги после всех платежей</div>
        <div className="val">{money(Math.round(st.free), S.settings.base, S.settings.privacy)}</div>
        <div className="sub">на счетах сейчас {short(liquid(S), S.settings.base, S.settings.privacy)} · цели {short(goalsSum(S), S.settings.base, S.settings.privacy)}</div>
        <div className="masc"><Mascot mood={mood} size={74} /></div>
      </div>
      {pr.minVal < S.settings.buffer
        ? <div className="alert fu" style={{ '--i': 3 } as React.CSSProperties}>⚠️ <div>Кассовый разрыв: {pISO(pr.minDate).getDate()} {MONS[pISO(pr.minDate).getMonth()]} прогноз {short(pr.minVal, S.settings.base, S.settings.privacy)} — ниже подушки {short(S.settings.buffer, S.settings.base, S.settings.privacy)}.<div className="xs" style={{ fontWeight: 700, marginTop: 2 }}>Вероятность просесть ниже подушки: {pr.gap}% · ниже нуля: {pr.zero}%</div></div></div>
        : <div className="alert ok fu" style={{ '--i': 3 } as React.CSSProperties}>✅ <div>До зарплаты дотягиваем. Минимум {short(pr.minVal, S.settings.base, S.settings.privacy)} {pISO(pr.minDate).getDate()} {MONS[pISO(pr.minDate).getMonth()]} — подушка цела, лужа отменяется.</div></div>}
      <div className="sect fu" style={{ '--i': 4 } as React.CSSProperties}>Прогноз баланса · 45 дней<span className="sp" /><span className="pill pur">P10–P90</span></div>
      <div className="card fu" style={{ '--i': 5 } as React.CSSProperties}>
        <ForecastChart S={S} pr={pr} />
        <div className="row sm mut" style={{ marginTop: 6 }}><span>🟣 медиана</span><span>🟠 подушка</span><span>🟢 доход</span><span>🔴 платёж</span></div>
      </div>
      <div className="sect fu" style={{ '--i': 6 } as React.CSSProperties}>Ближайшие платежи<span className="sp" /><button className="linkbtn" onClick={() => pushSheet('noop') /* replaced below */} style={{ display: 'none' }}>.</button><button className="linkbtn" onClick={() => (window as any).__setTab?.('pay')}>все →</button></div>
      <div className="card fu" style={{ '--i': 7 } as React.CSSProperties}>
        {upcoming.length ? upcoming.map(e => <EvRow key={e.id} S={S} e={e} withBtn onOpen={id => pushSheet('pay', { id })} />) : <div className="empty"><i>🎉</i>Всё оплачено. Подозрительно спокойно.</div>}
      </div>
      <div className="sect fu" style={{ '--i': 8 } as React.CSSProperties}>Долги<span className="sp" /><button className="linkbtn" onClick={() => pushSheet('debts')}>подробнее →</button></div>
      <div className="grid2 fu" style={{ '--i': 9 } as React.CSSProperties}>
        <div className="card"><div className="sm mut b">Мне должны</div><div className="black" style={{ fontSize: 18, color: '#16A34A' }}>{short(owedSum(S), S.settings.base, S.settings.privacy)}</div></div>
        <div className="card"><div className="sm mut b">Я должен</div><div className="black" style={{ fontSize: 18, color: '#EF4444' }}>{short(oweSum(S), S.settings.base, S.settings.privacy)}</div></div>
      </div>
      <div className="sect fu" style={{ '--i': 10 } as React.CSSProperties}>Копилки<span className="sp" /><button className="linkbtn" onClick={() => pushSheet('goals')}>все →</button></div>
      <div className="fu" style={{ '--i': 11 } as React.CSSProperties}>
        {goals.map(g => {
          const p = Math.min(100, Math.round(g.bal / (g.target || 1) * 100));
          return (
            <div className="card" key={g.id} style={{ marginBottom: 8, cursor: 'pointer' }} onClick={() => pushSheet('goal', { id: g.id })}>
              <div className="row"><div className="catic" style={{ background: '#F1E8FE' }}>{g.icon}</div><div style={{ flex: 1 }}><div className="b">{g.name}</div><div className="xs mut">{money(g.bal, g.cur, S.settings.privacy)} из {money(g.target, g.cur, S.settings.privacy)}</div></div><div className="black" style={{ color: 'var(--vio)' }}>{p}%</div></div>
              <div className="prog" style={{ marginTop: 10 }}><i style={{ width: p + '%' }} /></div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
```

src/pages/Payments.tsx
```tsx
import React, { useState } from 'react';
import { useStore, setUi, setSetting, pushSheet } from '../store';
import { TODAY, NOWY, NOWM, MON, MONS, WD, dim, pISO, isOut, evBase } from '../lib/finance';
import EvRow from '../components/EvRow';

export default function Payments() {
  const S = useStore();
  const [calY, setCalY] = useState(NOWY);
  const [calM, setCalM] = useState(NOWM);
  const [calSel, setCalSel] = useState(TODAY);
  const f = S.ui.filter;
  const chips: [string, string][] = [['all','Все'],['pay','Платежи'],['inc','Доходы'],['over','Просрочка'],['paid','Оплачено']];
  let evs = S.events.slice();
  if (f === 'pay') evs = evs.filter(e => isOut(e));
  if (f === 'inc') evs = evs.filter(e => !isOut(e));
  if (f === 'over') evs = evs.filter(e => e.status === 'pending' && e.date < TODAY);
  if (f === 'paid') evs = evs.filter(e => e.status === 'paid');
  const q = S.ui.q.trim().toLowerCase();
  if (q) evs = evs.filter(e => (e.name + ' ' + (S.cats.find(c => c.id === e.cat)?.name || '')).toLowerCase().includes(q));
  evs.sort((a, b) => S.ui.sort === 'amt' ? evBase(S, b) - evBase(S, a) : S.ui.sort === 'dateD' ? (a.date > b.date ? -1 : 1) : (a.date < b.date ? -1 : 1));
  evs = evs.slice(0, 120);
  const first = (new Date(calY, calM, 1).getDay() + 6) % 7, n = dim(calY, calM);
  const byDate: Record<string, typeof evs> = {};
  S.events.forEach(e => { if (e.date.startsWith(calY + '-' + String(calM + 1).padStart(2, '0'))) (byDate[e.date] = byDate[e.date] || []).push(e); });
  let lastD = '';
  return (
    <div>
      <h1 className="pg fu">Платежи<small>обязательства, доходы и разовые операции</small></h1>
      <div className="row fu" style={{ marginBottom: 10 }}>
        <div className="seg" style={{ flex: 1 }}>
          <button className={S.settings.view === 'cal' ? 'on' : ''} onClick={() => setSetting('view', 'cal')}>📅 Календарь</button>
          <button className={S.settings.view === 'list' ? 'on' : ''} onClick={() => setSetting('view', 'list')}>☰ Список</button>
        </div>
      </div>
      {S.settings.view === 'cal' && (
        <div className="card fu">
          <div className="calhead">
            <button className="icobtn" onClick={() => { let m = calM - 1, y = calY; if (m < 0) { m = 11; y--; } setCalM(m); setCalY(y); }}>‹</button>
            <div className="t">{MON[calM]} {calY}</div>
            <button className="icobtn" onClick={() => { let m = calM + 1, y = calY; if (m > 11) { m = 0; y++; } setCalM(m); setCalY(y); }}>›</button>
            <button className="icobtn" title="сегодня" onClick={() => { setCalY(NOWY); setCalM(NOWM); setCalSel(TODAY); }}>◎</button>
          </div>
          <div className="cal">
            {WD.map(w => <div className="wd" key={w}>{w}</div>)}
            {Array.from({ length: 42 }, (_, i) => {
              const d = i - first + 1;
              if (d < 1 || d > n) return <div className="cd out" key={i} />;
              const ds = calY + '-' + String(calM + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
              const list = byDate[ds] || [];
              return (
                <div key={i} className={'cd' + (ds === TODAY ? ' today' : '') + (ds === calSel ? ' sel' : '')} onClick={() => { setCalSel(ds); pushSheet('day', { d: ds }); }}>
                  {d}
                  <div className="dots">{list.slice(0, 3).map((e, j) => <i key={j} style={{ background: isOut(e) ? (e.status === 'paid' ? '#16A34A' : e.date < TODAY ? '#EF4444' : '#7C3AED') : '#16A34A' }} />)}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div className="search fu">🔍<input placeholder="Поиск по названию…" value={S.ui.q} onChange={e => setUi({ q: e.target.value })} /></div>
      <div className="chips fu">
        {chips.map(c => <button key={c[0]} className={'chip' + (f === c[0] ? ' on' : '')} onClick={() => setUi({ filter: c[0] })}>{c[1]}</button>)}
        <select className="sel" style={{ width: 'auto', padding: '6px 8px', fontSize: 12 }} value={S.ui.sort} onChange={e => setUi({ sort: e.target.value })}>
          <option value="date">дата ↑</option><option value="dateD">дата ↓</option><option value="amt">сумма ↓</option>
        </select>
      </div>
      <div className="card fu">
        {!evs.length && <div className="empty"><i>🕳️</i>Пусто. Как холодильник перед зарплатой.</div>}
        {evs.map(e => {
          const head = e.date !== lastD; lastD = e.date;
          const d = pISO(e.date);
          return (
            <React.Fragment key={e.id}>
              {head && <div className="sect" style={{ margin: '12px 2px 4px', fontSize: 12, color: 'var(--mut)' }}>{d.getDate()} {MONS[d.getMonth()]} · {WD[(d.getDay() + 6) % 7]}</div>}
              <EvRow S={S} e={e} withBtn onOpen={id => pushSheet('pay', { id })} />
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
```

src/pages/Analytics.tsx
```tsx
import React, { useState } from 'react';
import { useStore } from '../store';
import type { Currency } from '../types';
import { monthStats, project, fromB, evBase, isOut, NOWY, NOWM, MON, pad, cat } from '../lib/finance';
import { money, short, CUR } from '../lib/money';
import { ForecastChart, BarsChart, DonutChart, SparkChart } from '../components/ForecastChart';

export default function Analytics() {
  const S = useStore();
  const [cur, setCur] = useState<Currency>('BYN');
  const st = monthStats(S), pr = project(S, 90, 600);
  const rows = [...S.hist.map(h => ({ m: h.m, inc: h.inc, out: h.out + h.env })), { m: NOWY + '-' + pad(NOWM + 1), inc: st.inc, out: st.pay + st.env }];
  const byCat: Record<string, number> = {};
  S.events.filter(e => e.date.startsWith(NOWY + '-' + pad(NOWM + 1)) && isOut(e) && e.status !== 'skipped').forEach(e => { byCat[e.cat] = (byCat[e.cat] || 0) + evBase(S, e); });
  S.cats.filter(c => c.env > 0 && !c.arch).forEach(c => { byCat[c.id] = (byCat[c.id] || 0) + c.env; });
  const parts = Object.keys(byCat).map(id => ({ name: cat(S, id).name, icon: cat(S, id).icon, color: cat(S, id).color, v: byCat[id] })).sort((a, b) => b.v - a.v).slice(0, 8);
  const cv = (c: number) => fromB(S, c, cur);
  const worths = [...S.hist.map(h => h.worth), st.worth];
  const M = ({ l, v, s, tone }: { l: string; v: string; s: string; tone: string }) => (
    <div className="metric fu"><div className="l">{l}</div><div className="v" style={{ color: tone }}>{v}</div><div className="s">{s}</div></div>
  );
  return (
    <div>
      <h1 className="pg fu">Аналитика<small>чтобы не сесть в лужу — цифры, а не гадание</small></h1>
      <div className="chips fu">{(['BYN','USD','RUB'] as Currency[]).map(c => <button key={c} className={'chip' + (cur === c ? ' on' : '')} onClick={() => setCur(c)}>{CUR[c]} {c}</button>)}</div>
      <div className="grid2" style={{ gap: 8 }}>
        <M l="Нагрузка" v={st.load + '%'} s="обязательства / доход" tone={st.load > 60 ? '#EF4444' : st.load > 45 ? '#F59E0B' : '#16A34A'} />
        <M l="Savings rate" v={st.save + '%'} s="остаётся после всего" tone={st.save < 10 ? '#EF4444' : '#16A34A'} />
        <M l="Runway" v={st.runway + ' дн'} s="проживёшь без дохода" tone="#7C3AED" />
        <M l="Ликвидность" v={st.liq + '×'} s="активы / мес. обязательства" tone="#3B82F6" />
      </div>
      <div className="sect fu">Доходы vs обязательства · 6 мес</div>
      <div className="card fu"><BarsChart rows={rows} /><div className="row sm mut" style={{ marginTop: 6 }}><span>🟣 доходы</span><span>🪻 обязательства</span><span>🟢 свободные</span></div></div>
      <div className="sect fu">Куда уходит зарплата · {MON[NOWM]}</div>
      <div className="card fu"><div className="row" style={{ alignItems: 'flex-start', gap: 14 }}>
        <DonutChart parts={parts} privacy={S.settings.privacy} />
        <div className="legend" style={{ flex: 1 }}>{parts.map(p => <span className="lg" key={p.name}><i style={{ background: p.color }} />{p.icon} {p.name} · {short(cv(p.v), cur, S.settings.privacy)}</span>)}</div>
      </div></div>
      <div className="sect fu">Прогноз · 90 дней</div>
      <div className="card fu"><ForecastChart S={S} pr={pr} />
        <div className="grid2" style={{ marginTop: 8 }}>
          <div className="metric"><div className="l">P(ниже подушки)</div><div className="v" style={{ color: pr.gap > 30 ? '#EF4444' : '#F59E0B' }}>{pr.gap}%</div><div className="s">600 сценариев</div></div>
          <div className="metric"><div className="l">P(ниже нуля)</div><div className="v" style={{ color: pr.zero > 10 ? '#EF4444' : '#16A34A' }}>{pr.zero}%</div><div className="s">разброс расходов ±{S.settings.spread}%</div></div>
        </div>
      </div>
      <div className="sect fu">Net worth · активы − долги</div>
      <div className="card fu"><div className="black" style={{ fontSize: 22, color: '#16A34A' }}>{money(cv(st.worth), cur, S.settings.privacy)}</div><SparkChart vals={worths} /><div className="xs mut">включая копилки и долги к возврату</div></div>
    </div>
  );
}
```

src/pages/More.tsx
```tsx
import React from 'react';
import { useStore, pushSheet, exportCsv } from '../store';
import { owedSum, oweSum } from '../lib/finance';
import { short } from '../lib/money';
import Mascot from '../components/Mascot';

export default function More() {
  const S = useStore();
  const Mi = ({ a, ic, bg, t, s, onClick }: { a?: string; ic: string; bg: string; t: string; s?: string; onClick?: () => void }) => (
    <div className="mi fu" onClick={onClick || (() => a && pushSheet(a))}>
      <div className="ic" style={{ background: bg }}>{ic}</div>
      <div className="t">{t}{s && <div className="xs mut">{s}</div>}</div>
      <div className="ch">›</div>
    </div>
  );
  return (
    <div>
      <h1 className="pg fu">Ещё<small>справочники, настройки и данные</small></h1>
      <div className="card fu row" style={{ marginBottom: 12 }}>
        <div className="catic" style={{ background: 'linear-gradient(135deg,#A855F7,#7C3AED)', color: '#fff', fontWeight: 900 }}>FM</div>
        <div><div className="black">Fi1More</div><div className="xs mut">личная бухгалтерия без бухгалтерии</div></div>
        <div className="sp" /><Mascot mood="happy" size={44} />
      </div>
      <div className="menu">
        <Mi a="accs" ic="💳" bg="#F1E8FE" t="Счета" s={S.accounts.filter(a => !a.arch).length + ' активных'} />
        <Mi a="goals" ic="🎯" bg="#FCE7F3" t="Копилки" s={S.accounts.filter(a => a.type === 'goal' && !a.arch).length + ' цели'} />
        <Mi a="cats" ic="🗂️" bg="#DBEAFE" t="Категории" s="справочник расходов и доходов" />
        <Mi a="debts" ic="🤝" bg="#FEF3C7" t="Долги" s={'мне должны ' + short(owedSum(S), S.settings.base, S.settings.privacy) + ' · я должен ' + short(oweSum(S), S.settings.base, S.settings.privacy)} />
        <Mi a="rates" ic="💱" bg="#DCFCE7" t="Курсы валют" s={'USD ' + S.rates.USD.toFixed(3) + ' · RUB ' + S.rates.RUB.toFixed(4)} />
        <Mi a="settings" ic="⚙️" bg="#EDE9FE" t="Настройки" s="пуши, подушка, модель, вид" />
        <Mi ic="📤" bg="#E0F2FE" t="Экспорт CSV" s="выгрузить операции" onClick={exportCsv} />
        <Mi a="about" ic="👾" bg="#F1F0F5" t="О приложении" s="Buckly v1.1" />
      </div>
    </div>
  );
}
```

src/sheets.tsx
```tsx
import React, { useState } from 'react';
import type { State, Sheet, Draft, Currency, AccountType } from './types';
import { pushSheet, replaceSheet, closeSheet, closeAll, pay, skip, pause, delEvent, saveDraft, debtRepay, goalDep, rateSet, rateRefresh, reset, setSetting, update, toast } from './store';
import { TODAY, addD, pISO, MONS, WD, acc, cat, isOut, pISO as pd, pISO as _p } from './lib/finance';
import { money, short, CUR } from './lib/money';
import Keypad from './components/Keypad';
import Mascot from './components/Mascot';
import EvRow, { StatusPill } from './components/EvRow';
import { IBack, IX } from './components/icons';

const Head = ({ t }: { t: string }) => (
  <><div className="grab" /><div className="shhead"><button className="xbtn" onClick={closeSheet}><IBack size={16} /></button><div className="t">{t}</div><button className="xbtn" onClick={closeAll}><IX size={14} /></button></div></>
);
const Seg = ({ opts, val, on }: { opts: [string, string][]; val: string; on: (v: string) => void }) => (
  <div className="seg">{opts.map(o => <button key={o[0]} className={val === o[0] ? 'on' : ''} onClick={() => on(o[0])}>{o[1]}</button>)}</div>
);
const Sw = ({ on, onClick }: { on: boolean; onClick: () => void }) => <button className={'sw' + (on ? ' on' : '')} onClick={onClick} />;
const TYPES: [string, string, string][] = [['pay','🔁','Платёж'],['inc','💰','Доход'],['exp','🧾','Трата'],['income','🪙','Поступление'],['trf','🔀','Перевод'],['debt','🤝','Долг']];
const newDraft = (): Draft => ({ type: 'exp', amt: 0, cur: 'BYN', cat: null, acc: null, to: null, date: TODAY, repeat: 'm', n: 2, dir: 'owe', person: '', name: '', note: '', editing: null });

function FabSheet({ S }: { S: State }) {
  return (
    <><Head t="Что добавляем?" />
      <div className="typegrid">{TYPES.map(t => <button key={t[0]} className="typecell" onClick={() => pushSheet('keypad', { title: t[2] + ' · сумма', curs: ['BYN','USD','RUB'], next: 'draft', type: t[0] })}><i>{t[1]}</i>{t[2]}</button>)}</div>
      <div className="sect" style={{ marginTop: 14 }}>Быстрые пресеты</div>
      <div className="chips">{[['☕ Кофе',450,'c1'],['⛽ Заправка',5000,'c2'],['🍔 Продукты',3500,'c0'],['🚕 Такси',1200,'c3']].map(p => (
        <button key={p[0]} className="chip" onClick={() => { const d = newDraft(); d.type = 'exp'; d.amt = p[1] as number; d.cat = p[2] as string; d.name = p[0] as string; pushSheet('draft', { draft: d }); }}>{p[0]} · {short(p[1] as number)}</button>
      ))}</div>
    </>
  );
}
function KeypadSheet({ data }: { data: any }) {
  return (
    <><Head t={data.title} />
      <Keypad curs={data.curs} initialCur={data.cur}
        onError={() => toast('Введи сумму больше нуля')}
        onDone={(cents, cur) => {
          if (data.next === 'draft') { const d = newDraft(); d.type = data.type; d.amt = cents; d.cur = cur; replaceSheet('draft', { draft: d }); }
          else if (data.next === 'debt') { const d = newDraft(); d.type = 'debt'; d.amt = cents; d.cur = cur; d.date = addD(TODAY, 14); replaceSheet('draft', { draft: d }); }
          else if (data.cb) data.cb(cents, cur);
        }} />
    </>
  );
}
function DraftSheet({ S, data }: { S: State; data: any }) {
  const [d, setD] = useState<Draft>(data.draft);
  const set = (p: Partial<Draft>) => setD(x => ({ ...x, ...p }));
  const needCat = ['pay','exp','inc','income'].includes(d.type);
  const cats = S.cats.filter(c => !c.arch && (d.type === 'pay' || d.type === 'exp' ? c.kind === 'exp' : c.kind === 'inc'));
  const accs = S.accounts.filter(a => !a.arch && (d.type === 'trf' || a.cur === d.cur));
  const curCat = d.cat || (cats[0] && cats[0].id) || null;
  const curAcc = d.acc || (accs.find(a => a.type !== 'goal') || accs[0] || {}).id || null;
  const curTo = d.to || (S.accounts.find(a => a.id !== curAcc && !a.arch) || {}).id || null;
  const toCur = curTo ? (acc(S, curTo)?.cur || d.cur) : d.cur;
  const eff: Draft = { ...d, cat: curCat, acc: curAcc, to: curTo };
  return (
    <><Head t={TYPES.find(x => x[0] === d.type)![2] + ' · ' + money(d.amt, d.cur, S.settings.privacy)} />
      {needCat && <><label className="fl">Категория</label><div className="catgrid">{cats.map(c => <button key={c.id} className={'catcell' + (curCat === c.id ? ' on' : '')} onClick={() => set({ cat: c.id })}><i>{c.icon}</i>{c.name}</button>)}</div></>}
      {d.type === 'debt' && <>
        <label className="fl">Направление</label>
        <Seg opts={[['owe','Я должен'],['owed','Мне должны']]} val={d.dir} on={v => set({ dir: v as 'owe' | 'owed' })} />
        <label className="fl">Кому / кто</label><input className="inp" placeholder="Имя" value={d.person} onChange={e => set({ person: e.target.value })} />
      </>}
      <label className="fl">{d.type === 'trf' ? 'Со счёта' : 'Счёт'}</label>
      <select className="sel" value={curAcc || ''} onChange={e => set({ acc: e.target.value, to: d.type === 'trf' && d.to === e.target.value ? null : d.to })}>
        {accs.map(a => <option key={a.id} value={a.id}>{a.icon} {a.name} · {short(a.bal, a.cur, S.settings.privacy)}</option>)}
      </select>
      {d.type === 'trf' && <>
        <label className="fl">На счёт</label>
        <select className="sel" value={curTo || ''} onChange={e => set({ to: e.target.value })}>
          {S.accounts.filter(a => !a.arch && a.id !== curAcc).map(a => <option key={a.id} value={a.id}>{a.icon} {a.name} ({a.cur})</option>)}
        </select>
        <div className="xs mut" style={{ marginTop: 6 }}>Получит: {money(Math.round(d.amt * (S.rates[d.cur] || 1) / (S.rates[toCur] || 1)), toCur, S.settings.privacy)} по текущему курсу</div>
      </>}
      <label className="fl">Название</label><input className="inp" placeholder={needCat ? cat(S, curCat).name : 'Перевод'} value={d.name} onChange={e => set({ name: e.target.value })} />
      <label className="fl">{d.type === 'debt' ? 'Вернуть до' : 'Дата'}</label><input className="inp" type="date" value={d.date} onChange={e => set({ date: e.target.value || TODAY })} />
      {['pay','inc'].includes(d.type) && <>
        <label className="fl">Повтор</label>
        <Seg opts={[['o','Разово'],['m','Ежемес.'],['n','Каждые N'],['y','Ежегод.']]} val={d.repeat} on={v => set({ repeat: v })} />
        {d.repeat === 'n' && <><label className="fl">Каждые N месяцев</label><input className="inp" type="number" min={2} max={12} value={d.n} onChange={e => set({ n: +e.target.value || 2 })} /></>}
      </>}
      <label className="fl">Заметка</label><input className="inp" placeholder="необязательно" value={d.note} onChange={e => set({ note: e.target.value })} />
      <div style={{ height: 14 }} />
      <button className="btn pri" onClick={() => {
        if (!eff.amt || eff.amt <= 0) { toast('Сумма должна быть больше нуля'); return; }
        if (eff.editing && S.events.find(x => x.id === eff.editing)?.sch) pushSheet('series', { draft: eff });
        else saveDraft(eff, null);
      }}>Сохранить</button>
    </>
  );
}
function SeriesSheet({ data }: { data: any }) {
  return (
    <><Head t="Что меняем?" />
      <div className="sm mut b" style={{ marginBottom: 12 }}>Это повторяющаяся операция. Применить изменения к…</div>
      <button className="btn sec" style={{ marginBottom: 8 }} onClick={() => saveDraft(data.draft, 'this')}>Только это событие</button>
      <button className="btn pri" onClick={() => saveDraft(data.draft, 'future')}>Все будущие</button>
    </>
  );
}
function PaySheet({ S, data }: { S: State; data: any }) {
  const e = S.events.find(x => x.id === data.id); if (!e) return <Head t="Операция" />;
  const c = cat(S, e.cat), s = e.sch ? S.sch.find(x => x.id === e.sch) : null;
  const hist = e.sch ? S.events.filter(x => x.sch === e.sch && x.date !== e.date).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 6) : [];
  const openDraft = () => {
    const d = newDraft();
    d.type = e.kind === 'inc' || e.kind === 'income' ? 'inc' : e.kind === 'trf' ? 'trf' : e.kind === 'debt' || e.kind === 'debtin' ? 'debt' : 'exp';
    Object.assign(d, { amt: e.amt, cur: e.cur, cat: e.cat, acc: e.acc, to: e.to || null, date: e.date, name: e.name, note: e.note || '', editing: e.id });
    closeAll(); pushSheet('draft', { draft: d });
  };
  return (
    <><Head t="Операция" />
      <div className="card" style={{ textAlign: 'center', padding: 18 }}>
        <div className="catic" style={{ background: c.color + '1A', margin: '0 auto 8px', width: 52, height: 52, fontSize: 26 }}>{c.icon}</div>
        <div className="black" style={{ fontSize: 26, color: isOut(e) ? '#1B1430' : '#16A34A' }}>{(isOut(e) ? '−' : '+') + money(e.amt, e.cur, S.settings.privacy).replace('−', '')}</div>
        <div className="b" style={{ marginTop: 2 }}>{e.name}</div>
        <div className="sm mut">{c.name} · {acc(S, e.acc)?.name || ''} · {pd(e.date).getDate()} {MONS[pd(e.date).getMonth()]}</div>
        <div style={{ marginTop: 8 }}><StatusPill e={e} />{s && s.paused && <span className="pill gry">пауза</span>}</div>
        {e.note && <div className="xs mut" style={{ marginTop: 6 }}>📝 {e.note}</div>}
      </div>
      {e.status === 'pending' && <>
        <button className="btn grn" style={{ marginTop: 10 }} onClick={() => { pay(e.id); closeAll(); }}>✓ Оплатил</button>
        <div className="row" style={{ marginTop: 8, gap: 8 }}>
          <button className="btn sec sm" onClick={() => skip(e.id)}>⏭ Пропустить месяц</button>
          {s && <button className="btn sec sm" onClick={() => pause(s.id)}>{s.paused ? '▶ Возобновить' : '⏸ Пауза'}</button>}
        </div>
      </>}
      <div className="row" style={{ marginTop: 8, gap: 8 }}>
        <button className="btn sec sm" onClick={openDraft}>✏️ Изменить</button>
        <button className="btn dgr sm" onClick={() => delEvent(e.id)}>🗑 Удалить</button>
      </div>
      {!!hist.length && <><div className="sect">История серии</div><div className="card">{hist.map(h => (
        <div className="payrow" key={h.id} style={{ cursor: 'default' }}><div className="sb" style={{ flex: 1 }}>{pd(h.date).getDate()} {MONS[pd(h.date).getMonth()]} {pd(h.date).getFullYear()}</div><StatusPill e={h} /><div className="amt">{money(h.amt, h.cur, S.settings.privacy)}</div></div>
      ))}</div></>}
    </>
  );
}
function DaySheet({ S, data }: { S: State; data: any }) {
  const list = S.events.filter(e => e.date === data.d).sort((a, b) => b.amt - a.amt);
  const d = pd(data.d);
  return (
    <><Head t={d.getDate() + ' ' + MONS[d.getMonth()] + ' · ' + WD[(d.getDay() + 6) % 7]} />
      {list.length ? <div className="card">{list.map(e => <EvRow key={e.id} S={S} e={e} withBtn onOpen={id => pushSheet('pay', { id })} />)}</div> : <div className="empty"><i>🌴</i>В этот день ничего не платим. Красота.</div>}
      <button className="btn pri" style={{ marginTop: 10 }} onClick={() => { const dr = newDraft(); dr.date = data.d; closeAll(); pushSheet('fab'); }}>+ Добавить на этот день</button>
    </>
  );
}
function GoalsSheet({ S }: { S: State }) {
  const gs = S.accounts.filter(a => a.type === 'goal' && !a.arch);
  return (
    <><Head t="Копилки" />
      {gs.map(g => { const p = Math.min(100, Math.round(g.bal / (g.target || 1) * 100)); return (
        <div className="card" key={g.id} style={{ marginBottom: 10, cursor: 'pointer' }} onClick={() => pushSheet('goal', { id: g.id })}>
          <div className="row"><div className="catic" style={{ background: '#F1E8FE' }}>{g.icon}</div><div style={{ flex: 1 }}><div className="b">{g.name}</div><div className="xs mut">{money(g.bal, g.cur, S.settings.privacy)} / {money(g.target, g.cur, S.settings.privacy)}</div></div>{p >= 100 ? <span className="pill grn">готово 🎉</span> : <div className="black" style={{ color: 'var(--vio)' }}>{p}%</div>}</div>
          <div className="prog" style={{ marginTop: 10 }}><i style={{ width: p + '%' }} /></div>
        </div>); })}
      <button className="btn pri" onClick={() => pushSheet('accForm', { id: null, forceType: 'goal' })}>+ Новая копилка</button>
    </>
  );
}
function GoalSheet({ S, data }: { S: State; data: any }) {
  const g = acc(S, data.id); if (!g) return <Head t="Копилка" />;
  const p = Math.min(100, g.bal / (g.target || 1) * 100), done = p >= 100;
  const mood = done ? 'happy' : p > 0 ? 'worried' : 'broke';
  const hist = S.events.filter(e => e.kind === 'trf' && e.to === g.id).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 8);
  return (
    <><Head t={'Копилка · ' + g.name} />
      <div className="card" style={{ textAlign: 'center', padding: 20 }}>
        <div style={{ animation: 'bob 3s ease-in-out infinite', display: 'inline-block' }}><Mascot mood={mood} size={96} /></div>
        <div className="black" style={{ fontSize: 32, color: 'var(--vio)', marginTop: 6 }}>{money(g.bal, g.cur, S.settings.privacy)}</div>
        <div style={{ margin: '8px 0' }}><span className={'pill ' + (done ? 'grn' : 'pur')} style={{ fontSize: 13, padding: '6px 16px' }}>{done ? 'Цель взята! 🎉' : 'В процессе · ' + Math.round(p) + '%'}</span></div>
        <div className="mile">{[25,50,75,100].map(m => <div key={m} className={'m' + (p >= m ? ' on' : '')}>{p >= m ? '✓' : '🔒'}</div>)}</div>
        <div className="sm mut b">{done ? 'Можно тратить на отпуск.' : 'Цель: ' + money(g.target, g.cur, S.settings.privacy) + ' · осталось ' + money(Math.max(0, (g.target || 0) - g.bal), g.cur, S.settings.privacy)}</div>
        <div className="prog" style={{ marginTop: 12 }}><i style={{ width: p + '%' }} /></div>
      </div>
      <button className="btn pri" style={{ marginTop: 12 }} onClick={() => pushSheet('keypad', { title: 'Закинуть в «' + g.name + '»', cb: (c: number) => goalDep(g.id, c) })}>💸 Закинуть</button>
      <button className="btn sec" style={{ marginTop: 8 }} onClick={() => pushSheet('goalHist', { id: g.id })}>История операций</button>
      {!!hist.length && <><div className="sect">Последние пополнения</div><div className="card">{hist.map(h => (
        <div className="payrow" key={h.id} style={{ cursor: 'default' }}><div className="sb" style={{ flex: 1 }}>{pd(h.date).getDate()} {MONS[pd(h.date).getMonth()]} · {acc(S, h.acc)?.name || ''}</div><div className="amt" style={{ color: '#16A34A' }}>+{money(Math.round(h.amt * (S.rates[h.cur] || 1) / (S.rates[g.cur] || 1)), g.cur, S.settings.privacy)}</div></div>
      ))}</div></>}
    </>
  );
}
function GoalHistSheet({ S, data }: { S: State; data: any }) {
  const g = acc(S, data.id); const hist = S.events.filter(e => e.kind === 'trf' && e.to === data.id);
  return (
    <><Head t={'История · ' + (g?.name || '')} />
      {hist.length ? <div className="card">{hist.map(h => <div className="payrow" key={h.id} style={{ cursor: 'default' }}><div className="sb" style={{ flex: 1 }}>{pd(h.date).getDate()} {MONS[pd(h.date).getMonth()]} · {acc(S, h.acc)?.name || ''}</div><div className="amt" style={{ color: '#16A34A' }}>+{money(h.amt, h.cur, S.settings.privacy)}</div></div>)}</div> : <div className="empty"><i>🫙</i>Пока пусто. Копилка грустит.</div>}
    </>
  );
}
function AccsSheet({ S }: { S: State }) {
  return (
    <><Head t="Счета" />
      {S.accounts.filter(a => !a.arch).map(a => (
        <div className="card" key={a.id} style={{ marginBottom: 8, cursor: 'pointer' }} onClick={() => pushSheet('accForm', { id: a.id })}>
          <div className="row"><div className="catic" style={{ background: a.type === 'goal' ? '#FCE7F3' : '#F1E8FE' }}>{a.icon}</div><div style={{ flex: 1 }}><div className="b">{a.name}</div><div className="xs mut">{a.type === 'goal' ? 'копилка' : a.type === 'card' ? 'карта' : 'наличные'} · {a.cur}</div></div><div className="black">{money(a.bal, a.cur, S.settings.privacy)}</div></div>
        </div>))}
      <button className="btn pri" onClick={() => pushSheet('accForm', { id: null })}>+ Новый счёт</button>
      {S.accounts.some(a => a.arch) && <><div className="sect">Архив</div>{S.accounts.filter(a => a.arch).map(a => (
        <div className="card" key={a.id} style={{ marginBottom: 8, opacity: .6 }}><div className="row"><div className="catic">🗄️</div><div style={{ flex: 1 }} className="b">{a.name}</div><button className="btn sec sm" style={{ width: 'auto' }} onClick={() => update(s => { const x = s.accounts.find(y => y.id === a.id); if (x) x.arch = false; }, true)}>Вернуть</button></div></div>))}</>}
    </>
  );
}
function AccFormSheet({ S, data }: { S: State; data: any }) {
  const a = data.id ? acc(S, data.id) : null;
  const [name, setName] = useState(a?.name || '');
  const [cur, setCur] = useState<Currency>(a?.cur || 'BYN');
  const [type, setType] = useState<AccountType>(data.forceType || a?.type || 'card');
  const [bal, setBal] = useState(a?.bal || 0);
  const [target, setTarget] = useState(a?.target || 0);
  return (
    <><Head t={a ? 'Счёт' : 'Новый счёт'} />
      <label className="fl">Название</label><input className="inp" value={name} placeholder="Карта Priorbank" onChange={e => setName(e.target.value)} />
      <label className="fl">Валюта</label><Seg opts={[['BYN','BYN'],['USD','USD'],['RUB','RUB']]} val={cur} on={v => setCur(v as Currency)} />
      <label className="fl">Тип</label><Seg opts={[['card','💳 Карта'],['cash','💵 Наличные'],['goal','🎯 Копилка']]} val={type} on={v => setType(v as AccountType)} />
      <label className="fl">Баланс</label><button className="btn sec" onClick={() => pushSheet('keypad', { title: 'Баланс', cb: (c: number) => setBal(c) })}>{money(bal, cur, S.settings.privacy)}</button>
      {type === 'goal' && <><label className="fl">Цель</label><button className="btn sec" onClick={() => pushSheet('keypad', { title: 'Цель копилки', cb: (c: number) => setTarget(c) })}>{money(target, cur, S.settings.privacy)}</button></>}
      <div style={{ height: 14 }} />
      <button className="btn pri" onClick={() => {
        update(s => {
          if (a) { const x = s.accounts.find(y => y.id === a.id); if (x) Object.assign(x, { name: name || 'Счёт', cur, type, bal, target: type === 'goal' ? (target || 100000) : undefined }); }
          else s.accounts.push({ id: Math.random().toString(36).slice(2, 10), name: name || 'Счёт', icon: type === 'goal' ? '🎯' : type === 'card' ? '💳' : '💵', cur, type, bal, target: type === 'goal' ? (target || 100000) : undefined, arch: false });
        }, true);
        closeAll(); toast('Счёт сохранён', true);
      }}>Сохранить</button>
      {a && <button className="btn dgr" style={{ marginTop: 8 }} onClick={() => { update(s => { const x = s.accounts.find(y => y.id === a.id); if (x) x.arch = true; }, true); closeAll(); toast('В архиве. История цела.', true); }}>🗄 В архив</button>}
    </>
  );
}
function CatsSheet({ S }: { S: State }) {
  const Row = ({ c }: { c: State['cats'][number] }) => (
    <div className="payrow" onClick={() => pushSheet('catForm', { id: c.id })}>
      <div className="catic" style={{ background: c.color + '1A' }}>{c.icon}</div>
      <div style={{ flex: 1 }}><div className="nm">{c.name}</div>{c.env > 0 && <div className="sb">конверт {short(c.env, 'BYN', S.settings.privacy)} / мес</div>}</div>
      <div className="ch mut">›</div>
    </div>
  );
  return (
    <><Head t="Категории" />
      <div className="sect" style={{ marginTop: 0 }}>Расходы</div>
      <div className="card">{S.cats.filter(c => c.kind === 'exp' && !c.arch).map(c => <Row key={c.id} c={c} />)}</div>
      <div className="sect">Доходы</div>
      <div className="card">{S.cats.filter(c => c.kind === 'inc' && !c.arch).map(c => <Row key={c.id} c={c} />)}</div>
      <button className="btn pri" style={{ marginTop: 10 }} onClick={() => pushSheet('catForm', { id: null })}>+ Категория</button>
    </>
  );
}
function CatFormSheet({ S, data }: { S: State; data: any }) {
  const c = data.id ? S.cats.find(x => x.id === data.id) : null;
  const [name, setName] = useState(c?.name || '');
  const [icon, setIcon] = useState(c?.icon || '🗂️');
  const [kind, setKind] = useState<'exp' | 'inc'>(c?.kind || 'exp');
  const [env, setEnv] = useState(c?.env || 0);
  return (
    <><Head t={c ? 'Категория' : 'Новая категория'} />
      <label className="fl">Название</label><input className="inp" value={name} onChange={e => setName(e.target.value)} />
      <label className="fl">Иконка (эмодзи)</label><input className="inp" value={icon} maxLength={4} onChange={e => setIcon(e.target.value)} />
      <label className="fl">Тип</label><Seg opts={[['exp','Расход'],['inc','Доход']]} val={kind} on={v => setKind(v as 'exp' | 'inc')} />
      <label className="fl">Конверт на месяц (0 = нет)</label><button className="btn sec" onClick={() => pushSheet('keypad', { title: 'Конверт на месяц', cb: (x: number) => setEnv(x) })}>{money(env, 'BYN', S.settings.privacy)}</button>
      <div className="xs mut" style={{ marginTop: 6 }}>Конверт — план переменной траты на месяц. В прогнозе он равномерно распределяется по дням.</div>
      <div style={{ height: 12 }} />
      <button className="btn pri" onClick={() => {
        update(s => {
          if (c) { const x = s.cats.find(y => y.id === c.id); if (x) Object.assign(x, { name: name || 'Категория', icon: icon || '🗂️', kind, env }); }
          else s.cats.push({ id: Math.random().toString(36).slice(2, 10), name: name || 'Категория', icon: icon || '🗂️', kind, env, color: ['#7C3AED','#C026D3','#3B82F6','#06B6D4','#16A34A','#F59E0B','#EC4899','#EF4444'][s.cats.length % 8], arch: false });
        }, true);
        closeAll(); toast('Категория сохранена', true);
      }}>Сохранить</button>
      {c && <button className="btn dgr" style={{ marginTop: 8 }} onClick={() => { update(s => { const x = s.cats.find(y => y.id === c.id); if (x) x.arch = true; }, true); closeAll(); toast('Категория в архиве', true); }}>🗄 В архив</button>}
    </>
  );
}
function DebtsSheet({ S }: { S: State }) {
  const Card = ({ d }: { d: State['debts'][number] }) => {
    const p = Math.round((1 - d.rem / (d.amt || 1)) * 100), over = d.due < TODAY && d.rem > 0;
    return (
      <div className="card" style={{ marginBottom: 8 }}>
        <div className="row"><div className="catic" style={{ background: d.dir === 'owe' ? '#FEE2E2' : '#DCFCE7' }}>{d.dir === 'owe' ? '😬' : '🤝'}</div>
          <div style={{ flex: 1 }}><div className="b">{d.person}</div><div className="xs mut">{d.rem > 0 ? 'осталось ' + money(d.rem, d.cur, S.settings.privacy) + ' из ' + money(d.amt, d.cur, S.settings.privacy) : 'закрыт 🎉'} · до {pd(d.due).getDate()} {MONS[pd(d.due).getMonth()]} {over && <span className="pill red">просрочен</span>}</div></div></div>
        <div className="prog" style={{ margin: '10px 0' }}><i style={{ width: p + '%' }} /></div>
        {d.rem > 0 && <button className={'btn sm ' + (d.dir === 'owe' ? 'pri' : 'grn')} onClick={() => pushSheet('keypad', { title: (d.dir === 'owe' ? 'Погасить' : 'Принять') + ' · ' + d.person, cb: (c: number) => debtRepay(d.id, c) })}>{d.dir === 'owe' ? '💸 Погасить часть' : '📥 Принять часть'}</button>}
      </div>
    );
  };
  return (
    <><Head t="Долги" />
      <div className="sect" style={{ marginTop: 0 }}>Мне должны · {short(S.debts.filter(d => d.dir === 'owed').reduce((s, d) => s + d.rem * (S.rates[d.cur] || 1), 0), S.settings.base, S.settings.privacy)}</div>
      {S.debts.filter(d => d.dir === 'owed').map(d => <Card key={d.id} d={d} />)}
      <div className="sect">Я должен · {short(S.debts.filter(d => d.dir === 'owe').reduce((s, d) => s + d.rem * (S.rates[d.cur] || 1), 0), S.settings.base, S.settings.privacy)}</div>
      {S.debts.filter(d => d.dir === 'owe').map(d => <Card key={d.id} d={d} />)}
      <button className="btn pri" onClick={() => pushSheet('keypad', { title: 'Долг · сумма', curs: ['BYN','USD','RUB'], next: 'debt' })}>+ Новый долг</button>
    </>
  );
}
function RatesSheet({ S }: { S: State }) {
  return (
    <><Head t="Курсы · к BYN" />
      {(['USD','RUB'] as Currency[]).map(c => (
        <div className="card" key={c} style={{ marginBottom: 8 }}>
          <div className="row"><div className="catic" style={{ background: '#DCFCE7' }}>{CUR[c]}</div><div style={{ flex: 1 }}><div className="b">1 {c}</div><div className="xs mut">обновлено {S.rateUp}</div></div><div className="black" style={{ fontSize: 18 }}>{S.rates[c].toFixed(4)} Br</div><button className="icobtn" onClick={() => pushSheet('keypad', { title: 'Курс 1 ' + c + ' к BYN', cb: (x: number) => rateSet(c, x / 100) })}>✏️</button></div>
        </div>))}
      <button className="btn pri" onClick={rateRefresh}>🔄 Обновить (Нацбанк)</button>
      <div className="xs mut" style={{ marginTop: 10, textAlign: 'center' }}>Курсы фиксируются на дату операции — история не пляшет.</div>
    </>
  );
}
function SettingsSheet({ S }: { S: State }) {
  const st = S.settings;
  const Row = ({ t, s, children }: { t: string; s: string; children: React.ReactNode }) => (
    <div className="setrow"><div style={{ flex: 1 }}><div className="t">{t}</div><div className="s">{s}</div></div>{children}</div>
  );
  return (
    <><Head t="Настройки" />
      <div className="card"><div className="sect" style={{ margin: '0 0 4px' }}>🔔 Уведомления</div>
        <Row t="Время пуша" s="бот пришлёт платежи дня"><input type="time" value={st.push} onChange={e => setSetting('push', e.target.value)} /></Row>
        <Row t="Раннее напоминание" s="за день: «Завтра необходимо оплатить…»"><Sw on={st.early} onClick={() => setSetting('early', !st.early)} /></Row>
        <button className="btn sec sm" style={{ marginTop: 10 }} onClick={() => pushSheet('bot')}>📨 Тест пуша бота</button>
      </div>
      <div className="card" style={{ marginTop: 10 }}><div className="sect" style={{ margin: '0 0 4px' }}>📱 Приложение</div>
        <Row t="Вид платежей" s="по умолчанию"><div className="seg" style={{ width: 150 }}><button className={st.view === 'cal' ? 'on' : ''} onClick={() => setSetting('view', 'cal')}>📅</button><button className={st.view === 'list' ? 'on' : ''} onClick={() => setSetting('view', 'list')}>☰</button></div></Row>
        <Row t="Базовая валюта" s="для сводных цифр"><select className="sel" style={{ width: 100 }} value={st.base} onChange={e => setSetting('base', e.target.value)}>{['BYN','USD','RUB'].map(c => <option key={c}>{c}</option>)}</select></Row>
        <Row t="Безопасный остаток" s="подушка — красная черта прогноза"><button className="btn sec sm" style={{ width: 'auto' }} onClick={() => pushSheet('keypad', { title: 'Безопасный остаток', cb: (c: number) => setSetting('buffer', c) })}>{short(st.buffer, st.base, st.privacy)}</button></Row>
        <Row t="Privacy-режим" s="скрывать суммы от чужих глаз"><Sw on={st.privacy} onClick={() => setSetting('privacy', !st.privacy)} /></Row>
        <Row t="Звуки" s="монетка при оплате"><Sw on={st.sound} onClick={() => setSetting('sound', !st.sound)} /></Row>
      </div>
      <div className="card" style={{ marginTop: 10 }}><div className="sect" style={{ margin: '0 0 4px' }}>🧮 Прогноз</div>
        <Row t="Разброс переменных трат" s={'±' + st.spread + '% для сценариев прогноза'}><span /></Row>
        <input type="range" min={5} max={50} value={st.spread} onChange={e => setSetting('spread', +e.target.value)} />
      </div>
      <div className="card" style={{ marginTop: 10 }}><div className="sect" style={{ margin: '0 0 4px' }}>💾 Данные</div>
        <button className="btn sec sm" onClick={() => pushSheet('reset')}>♻️ Сбросить демо-данные</button>
      </div>
    </>
  );
}
function BotSheet({ S }: { S: State }) {
  const day = S.settings.early ? addD(TODAY, 1) : TODAY;
  const list = S.events.filter(e => e.date === day && e.status === 'pending' && ['pay','exp','debt'].includes(e.kind));
  return (
    <><Head t="Пуш бота · превью" />
      <div className="xs mut b" style={{ marginBottom: 8 }}>Так выглядит сообщение в диалоге с ботом в {S.settings.push}{S.settings.early ? ' (раннее напоминание — за день)' : ''}:</div>
      <div className="tgmsg"><div className="bh"><Mascot mood="happy" size={26} /> Buckly Bot</div>
        <div className="b" style={{ fontSize: 13 }}>{S.settings.early ? '⏰ Завтра необходимо будет оплатить:' : '💸 Сегодня к оплате:'}</div>
        {list.length ? list.map(e => (
          <div className="tgrow" key={e.id}><span>{cat(S, e.cat).icon} {e.name} · <b>{money(e.amt, e.cur, S.settings.privacy)}</b></span>
            <div className="tgbtns">
              <button className="tgb y" onClick={() => pay(e.id)}>✅ Оплатил</button>
              <button className="tgb l" onClick={() => toast('⏰ Напомню вечером в 18:00')}>⏰ Позже</button>
              <button className="tgb n" onClick={() => toast('❌ Ок, завтра будет просрочка. Бот напомнит.')}>❌</button>
            </div></div>
        )) : <div className="sm mut" style={{ padding: '8px 0' }}>Платежей нет — живём спокойно 🌴</div>}
      </div>
      <div className="xs mut" style={{ marginTop: 10, textAlign: 'center' }}>Кнопки реально работают: «Оплатил» сразу записывается в приложение.</div>
    </>
  );
}
function AboutSheet() {
  return (
    <><Head t="О приложении" />
      <div className="card" style={{ textAlign: 'center', padding: 22 }}>
        <Mascot mood="happy" size={110} />
        <div className="black" style={{ fontSize: 24, color: 'var(--vio)', marginTop: 8 }}>Buckly</div>
        <div className="sm mut b">доживу до зарплаты · v1.1</div>
        <div className="sm" style={{ marginTop: 12, lineHeight: 1.7 }}>Показывает, сколько ты платишь и когда,<br />сколько получаешь и сколько останется.<br />Предупреждает, если деньги заканчиваются раньше зарплаты,<br />и напоминает об оплатах через бота.</div>
        <div className="xs mut" style={{ marginTop: 12 }}>сделано с 💜</div>
      </div>
    </>
  );
}
function ResetSheet() {
  return (
    <><Head t="Сбросить всё?" />
      <div className="sm b mut" style={{ marginBottom: 12 }}>Все данные заменятся демо-посевом. Безвозвратно.</div>
      <button className="btn dgr" onClick={() => { reset(); closeAll(); }}>Да, сбросить</button>
      <button className="btn sec" style={{ marginTop: 8 }} onClick={closeSheet}>Нет, оставить</button>
    </>
  );
}
export function renderSheet(sheet: Sheet, S: State): React.ReactNode {
  switch (sheet.kind) {
    case 'fab': return <FabSheet S={S} />;
    case 'keypad': return <KeypadSheet data={sheet.data} />;
    case 'draft': return <DraftSheet S={S} data={sheet.data} />;
    case 'series': return <SeriesSheet data={sheet.data} />;
    case 'pay': return <PaySheet S={S} data={sheet.data} />;
    case 'day': return <DaySheet S={S} data={sheet.data} />;
    case 'goals': return <GoalsSheet S={S} />;
    case 'goal': return <GoalSheet S={S} data={sheet.data} />;
    case 'goalHist': return <GoalHistSheet S={S} data={sheet.data} />;
    case 'accs': return <AccsSheet S={S} />;
    case 'accForm': return <AccFormSheet S={S} data={sheet.data} />;
    case 'cats': return <CatsSheet S={S} />;
    case 'catForm': return <CatFormSheet S={S} data={sheet.data} />;
    case 'debts': return <DebtsSheet S={S} />;
    case 'rates': return <RatesSheet S={S} />;
    case 'settings': return <SettingsSheet S={S} />;
    case 'bot': return <BotSheet S={S} />;
    case 'about': return <AboutSheet />;
    case 'reset': return <ResetSheet />;
    default: return <Head t="Buckly" />;
  }
}
```

src/App.tsx
```tsx
import React from 'react';
import { useStore, setTab } from './store';
import AppShell from './components/AppShell';
import Home from './pages/Home';
import Payments from './pages/Payments';
import Analytics from './pages/Analytics';
import More from './pages/More';

export default function App() {
  const S = useStore();
  (window as any).__setTab = setTab;
  return (
    <AppShell>
      {S.tab === 'home' ? <Home /> : S.tab === 'pay' ? <Payments /> : S.tab === 'ana' ? <Analytics /> : <More />}
    </AppShell>
  );
}
```

src/index.css
```css
:root{--bg:#F3F1F9;--surf:#FFF;--ink:#1B1430;--mut:#8B87A0;--line:#E9E4F4;--pri:#7C3AED;--pri2:#A855F7;--mag:#C026D3;--vio:#6D28D9;--grn:#16A34A;--amb:#F59E0B;--red:#EF4444;--blu:#3B82F6;--r:18px;--sh:0 6px 24px rgba(109,40,217,.10);--sh2:0 12px 40px rgba(27,20,48,.18);--tabh:74px}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body,#root{margin:0;height:100%}
body{font-family:'Nunito',-apple-system,'SF Pro Rounded','Segoe UI',Roboto,sans-serif;background:#241b3a;color:var(--ink);overflow:hidden}
#root{position:relative}
#root:before{content:"";position:fixed;inset:0;background:radial-gradient(60% 50% at 15% 10%,rgba(168,85,247,.35),transparent 60%),radial-gradient(50% 40% at 85% 20%,rgba(192,38,211,.28),transparent 60%),radial-gradient(70% 60% at 50% 100%,rgba(109,40,217,.4),transparent 65%),#241b3a;animation:bgdrift 18s ease-in-out infinite alternate}
@keyframes bgdrift{to{filter:hue-rotate(14deg)}}
#app{position:relative;margin:0 auto;height:100dvh;max-width:430px;background:var(--bg);display:flex;flex-direction:column;overflow:hidden}
@media(min-width:520px){body{display:flex;align-items:center;justify-content:center}#app{height:min(92dvh,880px);border-radius:34px;box-shadow:0 30px 90px rgba(0,0,0,.5),0 0 0 10px #171126,0 0 0 12px #3a2b58}}
::-webkit-scrollbar{width:8px;height:8px}::-webkit-scrollbar-track{background:transparent}::-webkit-scrollbar-thumb{background:linear-gradient(var(--pri2),var(--pri));border-radius:8px;border:2px solid var(--bg)}::-webkit-scrollbar-thumb:hover{background:var(--vio)}
*{scrollbar-width:thin;scrollbar-color:var(--pri2) transparent}
header#top{position:relative;z-index:5;display:flex;align-items:center;gap:10px;padding:calc(env(safe-area-inset-top) + 12px) 16px 10px;background:rgba(243,241,249,.86);backdrop-filter:blur(14px);border-bottom:1px solid var(--line)}
.logo{display:flex;align-items:center;gap:8px;font-weight:900;font-size:20px;color:var(--vio)}
.logo b{background:linear-gradient(90deg,var(--pri),var(--mag));-webkit-background-clip:text;background-clip:text;color:transparent}
.icobtn{width:36px;height:36px;border-radius:12px;border:1px solid var(--line);background:var(--surf);display:flex;align-items:center;justify-content:center;cursor:pointer;color:var(--vio);box-shadow:var(--sh);transition:transform .12s}
.icobtn:active{transform:scale(.9)}
#offdot{display:none;align-items:center;gap:5px;font-size:11px;font-weight:800;color:var(--amb);background:#FEF3C7;border:1px solid #FDE68A;padding:4px 8px;border-radius:99px}
#offdot.on{display:flex}
.sp{flex:1}
main#main{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:14px 16px calc(var(--tabh) + 26px);position:relative}
h1.pg{font-size:24px;font-weight:900;margin:2px 0 12px}
h1.pg small{display:block;font-size:12px;color:var(--mut);font-weight:700;margin-top:2px}
.card{background:var(--surf);border-radius:var(--r);box-shadow:var(--sh);padding:14px;border:1px solid rgba(233,228,244,.7)}
.row{display:flex;align-items:center;gap:10px}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.mut{color:var(--mut)}.sm{font-size:12px}.xs{font-size:11px}.b{font-weight:800}.black{font-weight:900}
.pill{display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:99px;font-size:11px;font-weight:800}
.pill.pur{background:#F1E8FE;color:var(--vio);border:1px solid #E3D3FC}.pill.grn{background:#DCFCE7;color:#15803D}.pill.red{background:#FEE2E2;color:#B91C1C}.pill.amb{background:#FEF3C7;color:#B45309}.pill.gry{background:#F1F0F5;color:var(--mut)}
.hero{background:linear-gradient(135deg,#A855F7 0%,#7C3AED 55%,#6D28D9 100%);border-radius:22px;color:#fff;padding:16px;box-shadow:0 14px 34px rgba(124,58,237,.35);position:relative;overflow:hidden}
.hero:before{content:"";position:absolute;inset:-40% -20% auto auto;width:220px;height:220px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.22),transparent 65%)}
.hero .lbl{font-size:12px;font-weight:800;opacity:.85}.hero .val{font-size:30px;font-weight:900;margin-top:2px}.hero .sub{font-size:12px;font-weight:700;opacity:.9;margin-top:4px}
.hero .masc{position:absolute;right:10px;bottom:6px;animation:bob 3.2s ease-in-out infinite}
@keyframes bob{50%{transform:translateY(-6px) rotate(-3deg)}}
.alert{display:flex;gap:10px;align-items:flex-start;background:linear-gradient(90deg,#FEE2E2,#FFF1F2);border:1px solid #FECACA;border-radius:16px;padding:12px;margin-top:10px;color:#991B1B;font-weight:800;font-size:13px;animation:fadeUp .4s both}
.alert.ok{background:linear-gradient(90deg,#DCFCE7,#F0FDF4);border-color:#BBF7D0;color:#166534}
.sect{display:flex;align-items:center;margin:18px 2px 8px;font-weight:900;font-size:15px}
.linkbtn{border:0;background:none;color:var(--pri);font-weight:800;font-size:12px;cursor:pointer;font-family:inherit}
.payrow{display:flex;align-items:center;gap:10px;padding:10px 4px;border-bottom:1px dashed var(--line);cursor:pointer}
.payrow:last-child{border-bottom:0}
.catic{width:40px;height:40px;border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:19px;flex:none;box-shadow:inset 0 0 0 1.5px rgba(27,20,48,.06)}
.payrow .nm{font-weight:800;font-size:14px}.payrow .sb{font-size:11px;color:var(--mut);font-weight:700}.payrow .amt{margin-left:auto;text-align:right;font-weight:900;font-size:14px;white-space:nowrap}
.paybtn{width:34px;height:34px;border-radius:12px;border:0;background:linear-gradient(135deg,var(--pri2),var(--pri));color:#fff;font-size:15px;font-weight:900;cursor:pointer;box-shadow:0 4px 12px rgba(124,58,237,.35);transition:transform .12s;flex:none}
.paybtn:active{transform:scale(.85)}
.btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:14px;border-radius:14px;border:0;font-family:inherit;font-weight:900;font-size:15px;cursor:pointer;transition:transform .12s}
.btn:active{transform:scale(.97)}
.btn.pri{background:linear-gradient(90deg,var(--pri),var(--vio));color:#fff;box-shadow:0 8px 20px rgba(124,58,237,.35)}
.btn.sec{background:var(--surf);color:var(--ink);border:1.5px solid var(--line);box-shadow:var(--sh)}
.btn.dgr{background:#FEE2E2;color:#B91C1C}.btn.grn{background:linear-gradient(90deg,#22C55E,#16A34A);color:#fff}
.btn.sm{padding:9px;font-size:13px;border-radius:12px}
.chips{display:flex;gap:6px;overflow-x:auto;padding:2px 0 8px;scrollbar-width:none}.chips::-webkit-scrollbar{display:none}
.chip{flex:none;padding:7px 12px;border-radius:99px;border:1.5px solid var(--line);background:var(--surf);font-weight:800;font-size:12px;color:var(--mut);cursor:pointer;font-family:inherit}
.chip.on{background:var(--pri);border-color:var(--pri);color:#fff;box-shadow:0 4px 12px rgba(124,58,237,.3)}
.cal{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}
.cal .wd{font-size:10px;font-weight:900;color:var(--mut);text-align:center;padding:4px 0}
.cd{position:relative;aspect-ratio:1;border-radius:12px;border:1.5px solid transparent;background:var(--surf);display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:800;font-size:13px;cursor:pointer;box-shadow:0 2px 8px rgba(109,40,217,.06)}
.cd.out{opacity:.32;box-shadow:none;background:transparent}.cd.today{border-color:var(--pri);color:var(--vio)}.cd.sel{background:var(--pri);color:#fff}
.cd .dots{display:flex;gap:2px;margin-top:3px;height:5px}.cd .dots i{width:5px;height:5px;border-radius:50%}
.calhead{display:flex;align-items:center;gap:8px;margin-bottom:8px}.calhead .t{flex:1;text-align:center;font-weight:900;font-size:16px;text-transform:capitalize}
.search{display:flex;align-items:center;gap:8px;background:var(--surf);border:1.5px solid var(--line);border-radius:14px;padding:10px 12px;margin-bottom:8px}
.search input{border:0;outline:0;flex:1;font-family:inherit;font-weight:700;font-size:14px;background:none;color:var(--ink)}
select.sel,input.inp{width:100%;padding:11px 12px;border-radius:12px;border:1.5px solid var(--line);background:var(--surf);font-family:inherit;font-weight:800;font-size:14px;color:var(--ink);outline:0}
input.inp:focus,select.sel:focus{border-color:var(--pri2)}
label.fl{display:block;font-size:11px;font-weight:900;color:var(--mut);margin:12px 2px 5px;text-transform:uppercase;letter-spacing:.4px}
.tabbar{position:absolute;left:0;right:0;bottom:0;height:calc(var(--tabh) + env(safe-area-inset-bottom));padding-bottom:env(safe-area-inset-bottom);background:rgba(255,255,255,.94);backdrop-filter:blur(16px);border-top:1px solid var(--line);display:grid;grid-template-columns:1fr 1fr 76px 1fr 1fr;z-index:6}
.tb{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;border:0;background:none;font-family:inherit;font-size:10px;font-weight:900;color:var(--mut);cursor:pointer}
.tb.on{color:var(--pri)}
.fab{align-self:center;justify-self:center;width:58px;height:58px;margin-top:-26px;border-radius:50%;border:0;background:linear-gradient(135deg,var(--pri2),var(--pri) 60%,var(--mag));color:#fff;font-size:30px;font-weight:900;cursor:pointer;box-shadow:0 10px 26px rgba(124,58,237,.5),0 0 0 6px var(--bg);transition:transform .15s}
.fab:active{transform:scale(.88) rotate(90deg)}
#sheetRoot{position:absolute;inset:0;z-index:20}
.scrim{position:absolute;inset:0;background:rgba(27,20,48,.45);backdrop-filter:blur(3px);animation:scrimIn .25s both}
@keyframes scrimIn{from{opacity:0}to{opacity:1}}
.sheet{position:absolute;left:0;right:0;bottom:0;max-height:92%;overflow-y:auto;background:var(--bg);border-radius:26px 26px 0 0;padding:10px 16px calc(env(safe-area-inset-bottom) + 20px);box-shadow:0 -18px 60px rgba(27,20,48,.3);animation:sheetIn .3s cubic-bezier(.32,.72,.28,1) both}
@keyframes sheetIn{from{transform:translateY(100%)}to{transform:none}}
.grab{width:44px;height:5px;border-radius:99px;background:#D9D3E8;margin:4px auto 10px}
.shhead{display:flex;align-items:center;gap:8px;margin-bottom:8px}.shhead .t{flex:1;font-weight:900;font-size:18px;text-align:center;color:var(--vio)}
.xbtn{width:32px;height:32px;border-radius:10px;border:1.5px solid var(--line);background:var(--surf);font-weight:900;color:var(--mut);cursor:pointer;display:flex;align-items:center;justify-content:center}
.kdisp{background:var(--surf);border-radius:18px;padding:14px 16px;text-align:right;box-shadow:var(--sh);margin-bottom:10px;border:1.5px solid var(--line)}
.kdisp .ex{font-size:26px;font-weight:900;min-height:34px;word-break:break-all}.kdisp .rs{font-size:14px;font-weight:800;color:var(--pri);min-height:20px}
.keys{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.key{padding:15px 0;border-radius:14px;border:0;background:var(--surf);font-family:inherit;font-size:20px;font-weight:900;color:var(--ink);cursor:pointer;box-shadow:0 3px 10px rgba(109,40,217,.08);transition:transform .1s}
.key:active{transform:scale(.92);background:#F1E8FE}.key.op{background:#F1E8FE;color:var(--vio)}.key.ok{background:linear-gradient(135deg,var(--pri2),var(--pri));color:#fff;font-size:15px}
.shake{animation:shk .3s}@keyframes shk{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}
.typegrid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.typecell{border:1.5px solid var(--line);background:var(--surf);border-radius:16px;padding:14px 6px;display:flex;flex-direction:column;align-items:center;gap:6px;font-family:inherit;font-weight:800;font-size:12px;cursor:pointer;box-shadow:var(--sh);transition:transform .12s}
.typecell:active{transform:scale(.93)}.typecell i{font-style:normal;font-size:24px}
.catgrid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;max-height:220px;overflow-y:auto;padding:2px}
.catcell{border:1.5px solid var(--line);background:var(--surf);border-radius:14px;padding:9px 4px;display:flex;flex-direction:column;align-items:center;gap:4px;font-family:inherit;font-weight:800;font-size:10px;cursor:pointer;color:var(--ink)}
.catcell.on{border-color:var(--pri);background:#F1E8FE;color:var(--vio)}.catcell i{font-style:normal;font-size:20px}
.seg{display:flex;background:#ECE8F5;border-radius:12px;padding:3px;gap:3px}
.seg button{flex:1;border:0;background:none;padding:8px;border-radius:9px;font-family:inherit;font-weight:800;font-size:12px;color:var(--mut);cursor:pointer}
.seg button.on{background:var(--surf);color:var(--vio);box-shadow:0 2px 8px rgba(109,40,217,.15)}
.sw{width:46px;height:27px;border-radius:99px;border:0;background:#D9D3E8;position:relative;cursor:pointer;transition:background .2s;flex:none}
.sw:after{content:"";position:absolute;top:3px;left:3px;width:21px;height:21px;border-radius:50%;background:#fff;transition:left .2s;box-shadow:0 2px 6px rgba(0,0,0,.2)}
.sw.on{background:linear-gradient(90deg,var(--pri2),var(--pri))}.sw.on:after{left:22px}
.setrow{display:flex;align-items:center;gap:10px;padding:12px 2px;border-bottom:1px dashed var(--line)}.setrow:last-child{border:0}
.setrow .t{flex:1;font-weight:800;font-size:14px}.setrow .s{font-size:11px;color:var(--mut);font-weight:700}
.menu{display:flex;flex-direction:column;gap:8px}
.mi{display:flex;align-items:center;gap:12px;background:var(--surf);border:1px solid rgba(233,228,244,.7);border-radius:16px;padding:13px 14px;cursor:pointer;box-shadow:var(--sh);transition:transform .12s}
.mi:active{transform:scale(.98)}.mi .ic{width:38px;height:38px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:18px;flex:none}.mi .t{flex:1;font-weight:800;font-size:14px}.mi .ch{color:#C9C3DA;font-weight:900}
.prog{height:9px;border-radius:99px;background:#ECE8F5;overflow:hidden}.prog i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,var(--pri2),var(--mag));transition:width .5s}
.mile{display:flex;gap:14px;justify-content:center;margin:12px 0 4px}
.mile .m{width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:900;border:2px solid #D9D3E8;color:#C9C3DA;background:var(--surf)}
.mile .m.on{background:linear-gradient(135deg,var(--pri2),var(--pri));border-color:transparent;color:#fff;box-shadow:0 4px 12px rgba(124,58,237,.35)}
.tgmsg{background:var(--surf);border-radius:16px 16px 16px 4px;padding:12px;box-shadow:var(--sh);border:1px solid var(--line)}
.tgmsg .bh{display:flex;gap:8px;align-items:center;font-weight:900;color:var(--vio);font-size:13px;margin-bottom:6px}
.tgrow{display:flex;align-items:center;gap:8px;padding:8px 0;border-top:1px dashed var(--line);font-weight:800;font-size:13px;flex-wrap:wrap}
.tgbtns{display:flex;gap:6px;margin-left:auto}
.tgb{border:0;border-radius:9px;padding:7px 9px;font-family:inherit;font-weight:800;font-size:11px;cursor:pointer}
.tgb.y{background:#DCFCE7;color:#15803D}.tgb.l{background:#FEF3C7;color:#B45309}.tgb.n{background:#FEE2E2;color:#B91C1C}
#toastRoot{position:absolute;left:16px;right:16px;bottom:calc(var(--tabh) + 16px);z-index:40;display:flex;flex-direction:column;gap:8px;pointer-events:none}
.toast{pointer-events:auto;display:flex;align-items:center;gap:10px;background:#241b3a;color:#fff;border-radius:14px;padding:12px 14px;font-weight:800;font-size:13px;box-shadow:var(--sh2);animation:fadeUp .25s both}
.toast button{margin-left:auto;border:0;background:var(--pri2);color:#fff;font-family:inherit;font-weight:900;border-radius:9px;padding:7px 12px;cursor:pointer}
@keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
.fu{animation:fadeUp .45s both;animation-delay:calc(var(--i,0)*.06s)}
.metric{background:var(--surf);border-radius:16px;padding:12px;box-shadow:var(--sh);border:1px solid rgba(233,228,244,.7)}
.metric .l{font-size:10px;font-weight:900;color:var(--mut);text-transform:uppercase;letter-spacing:.4px}.metric .v{font-size:20px;font-weight:900;margin-top:2px}.metric .s{font-size:10px;font-weight:700;color:var(--mut)}
.legend{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.lg{display:flex;align-items:center;gap:5px;font-size:11px;font-weight:800;background:var(--surf);border:1px solid var(--line);padding:4px 8px;border-radius:99px}.lg i{width:8px;height:8px;border-radius:50%}
.empty{padding:26px 10px;text-align:center;color:var(--mut);font-weight:800;font-size:13px}.empty i{font-style:normal;font-size:34px;display:block;margin-bottom:8px}
input[type=range]{width:100%;accent-color:var(--pri)}
input[type=time]{border:1.5px solid var(--line);border-radius:10px;padding:7px 9px;font-family:inherit;font-weight:800;background:var(--surf);color:var(--ink)}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
```
