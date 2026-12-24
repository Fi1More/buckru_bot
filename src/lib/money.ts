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
/** Сумма по валютам кредита: «12 500 ₽» или «12 500 ₽ · 300 $»; пусто → «—». */
export function shortTotals(items: { cur: Currency; amt: number }[], privacy = false): string {
  if (!items.length) return '—';
  if (privacy) return '•••';
  return items.map(x => short(x.amt, x.cur)).join(' · ');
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
