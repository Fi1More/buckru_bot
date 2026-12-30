import React from 'react';
import type { Currency } from '../types';
import type { State } from '../types';
import type { Projection } from '../lib/finance';
import { TODAY, addD, pISO, MONS, fromB } from '../lib/finance';
import { short } from '../lib/money';

export function ForecastChart({ S, pr, cur = S.settings.base }: { S: State; pr: Projection; cur?: Currency }) {
  const fmt = (cByn: number) => short(Math.round(fromB(S, cByn, cur)), cur, S.settings.privacy);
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
      <text x={W - R} y={by - 4} fontSize="9" fontWeight="800" fill="#B45309" textAnchor="end">подушка {fmt(S.settings.buffer)}</text>
      <path d={line} fill="none" stroke="url(#flg)" strokeWidth="2.6" strokeLinecap="round" />
      {pr.marks.map((m, i) => <circle key={i} cx={x(m.i)} cy={y(pr.p50[m.i])} r="3.4" fill={m.up ? '#16A34A' : '#EF4444'} stroke="#fff" strokeWidth="1.4" />)}
      <circle cx={x(mi)} cy={y(pr.p50[mi])} r="4.6" fill={pr.minVal < S.settings.buffer ? '#EF4444' : '#7C3AED'} stroke="#fff" strokeWidth="2" />
      <text x={mxX} y={myY} fontSize="10" fontWeight="900" fill={pr.minVal < S.settings.buffer ? '#B91C1C' : '#6D28D9'} textAnchor="middle">мин {fmt(pr.minVal)} · {pISO(pr.minDate).getDate()} {MONS[pISO(pr.minDate).getMonth()]}</text>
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
export function DonutChart({ parts, privacy, cur = 'BYN' }: { parts: { name: string; icon: string; color: string; v: number }[]; privacy: boolean; cur?: Currency }) {
  const total = parts.reduce((s, p) => s + p.v, 0) || 1, r = 52, C = 2 * Math.PI * r; let off = 0;
  return (
    <svg viewBox="0 0 140 140" style={{ width: 132, height: 132, flex: 'none' }}>
      {parts.map((p, i) => { const f = p.v / total; const el = <circle key={p.name + ':' + i} r={r} cx="70" cy="70" fill="none" stroke={p.color} strokeWidth="17" strokeDasharray={`${(f * C).toFixed(2)} ${C.toFixed(2)}`} strokeDashoffset={(-off * C).toFixed(2)} transform="rotate(-90 70 70)" />; off += f; return el; })}
      <circle r="34" cx="70" cy="70" fill="#fff" />
      <text x="70" y="66" textAnchor="middle" fontSize="13" fontWeight="900" fill="#1B1430">{short(total, cur, privacy)}</text>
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
