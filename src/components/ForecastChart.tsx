import { useMemo, useState } from 'react';
import type { DayPoint } from '../lib/finance';
import { fmtMoney } from '../lib/money';

interface Props {
  points: DayPoint[];
  buffer: number;
  today: string;
  hide?: boolean;
}

const W = 380;
const H = 150;
const PAD = { l: 6, r: 6, t: 10, b: 18 };

/** SVG-график прогноза: коридор P10–P90, медиана, пунктир подушки,
 *  точка минимума с подписью, точки доходов/платежей. Тап по дню — тултип. */
export default function ForecastChart({ points, buffer, hide }: Props) {
  const [sel, setSel] = useState<number | null>(null);

  const geom = useMemo(() => {
    const n = points.length;
    if (n < 2) return null;
    let lo = Math.min(...points.map((p) => p.p10), 0, buffer);
    let hi = Math.max(...points.map((p) => p.p90, ...points.map((p) => p.p50)));
    if (hi - lo < 10000) hi = lo + 10000; // не даём графику схлопнуться
    const x = (i: number) => PAD.l + (i / (n - 1)) * (W - PAD.l - PAD.r);
    const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);

    const band =
      points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.p90).toFixed(1)}`).join(' ') +
      ' ' +
      points
        .map((p, i) => `L${x(n - 1 - i).toFixed(1)},${y(points[n - 1 - i].p10).toFixed(1)}`)
        .reverse()
        .join(' ') +
      ' Z';
    const median = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.p50).toFixed(1)}`).join(' ');

    let minIdx = 0;
    for (let i = 1; i < n; i++) if (points[i].p50 < points[minIdx].p50) minIdx = i;

    const incomePts = points.map((p, i) => ({ i, v: p.income })).filter((d) => d.v > 0);
    const expensePts = points.map((p, i) => ({ i, v: p.expense })).filter((d) => d.v > 0);

    return { x, y, band, median, minIdx, incomePts, expensePts, n };
  }, [points, buffer]);

  if (!geom) return null;
  const { x, y, band, median, minIdx, incomePts, expensePts, n } = geom;

  const monthFmt = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
  const dateOf = (iso: string) => {
    const [yy, mm, dd] = iso.split('-').map(Number);
    return new Date(yy, mm - 1, dd);
  };

  return (
    <div className="relative select-none">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        onClick={(e) => {
          const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - rect.left) / rect.width) * W;
          const i = Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (n - 1));
          setSel(Math.max(0, Math.min(n - 1, i)));
        }}
      >
        <defs>
          <linearGradient id="bandG" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#A855F7" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#7C3AED" stopOpacity="0.12" />
          </linearGradient>
        </defs>

        {/* нулевая линия */}
        <line x1={PAD.l} x2={W - PAD.r} y1={y(0)} y2={y(0)} stroke="#E9E4F4" strokeWidth="1.4" />
        {/* подушка */}
        <line
          x1={PAD.l}
          x2={W - PAD.r}
          y1={y(buffer)}
          y2={y(buffer)}
          stroke="#F59E0B"
          strokeWidth="1.4"
          strokeDasharray="5 4"
        />
        {/* коридор */}
        <path d={band} fill="url(#bandG)" stroke="none" />
        {/* медиана */}
        <path d={median} fill="none" stroke="#7C3AED" strokeWidth="2.4" strokeLinecap="round" />

        {/* точки доходов/платежей у оси X */}
        {incomePts.map((d) => (
          <circle key={'i' + d.i} cx={x(d.i)} cy={H - PAD.b + 6} r={3.2} fill="#16A34A" opacity="0.85" />
        ))}
        {expensePts.map((d) => (
          <circle key={'e' + d.i} cx={x(d.i)} cy={H - PAD.b + 6} r={3.2} fill="#EF4444" opacity="0.85" />
        ))}

        {/* минимум */}
        <circle cx={x(minIdx)} cy={y(points[minIdx].p50)} r="4.6" fill={points[minIdx].p50 < 0 ? '#EF4444' : '#7C3AED'} stroke="#fff" strokeWidth="1.8" />
        <text
          x={Math.min(W - 60, Math.max(24, x(minIdx)))}
          y={Math.min(H - 24, y(points[minIdx].p50) + 16)}
          textAnchor="middle"
          fontSize="10"
          fontWeight="800"
          fill={points[minIdx].p50 < 0 ? '#EF4444' : '#6D28D9'}
        >
          {fmtMoney(points[minIdx].p50, 'BYN', { hide, compact: true })}
        </text>

        {/* выбранный день */}
        {sel !== null && (
          <g>
            <line x1={x(sel)} x2={x(sel)} y1={PAD.t} y2={H - PAD.b} stroke="#1B1430" strokeWidth="1" opacity="0.25" />
            <circle cx={x(sel)} cy={y(points[sel].p50)} r="4" fill="#1B1430" />
          </g>
        )}

        {/* подписи дат */}
        {[0, Math.floor(n / 3), Math.floor((2 * n) / 3), n - 1].map((i) => (
          <text key={i} x={x(i)} y={H - 4} textAnchor="middle" fontSize="9" fontWeight="700" fill="#8B87A0">
            {monthFmt.format(dateOf(points[i].date))}
          </text>
        ))}
      </svg>

      {sel !== null && (
        <div className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 rounded-btn bg-ink/90 px-3 py-1.5 text-[11px] font-bold text-white shadow-pop">
          {monthFmt.format(dateOf(points[sel].date))}: медиана {fmtMoney(points[sel].p50, 'BYN', { hide })} ·{' '}
          {fmtMoney(points[sel].p10, 'BYN', { hide })}…{fmtMoney(points[sel].p90, 'BYN', { hide })}
        </div>
      )}
    </div>
  );
}
