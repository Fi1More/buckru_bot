import React, { useState } from 'react';
import type { Currency } from '../types';
import { CUR, calcExpr } from '../lib/money';
import { haptic } from '../lib/feedback';
const KEYS = ['7','8','9','⌫','4','5','6','+','1','2','3','−','.','0','×','÷'];
export default function Keypad({ curs, initialCur, onDone, onError, allowZero }: { curs?: Currency[]; initialCur?: Currency; onDone: (cents: number, cur: Currency) => void; onError?: () => void; allowZero?: boolean }) {
  const [expr, setExpr] = useState('');
  const [cur, setCur] = useState<Currency>(initialCur || 'BYN');
  const [shake, setShake] = useState(false);
  const v = calcExpr(expr);
  const press = (k: string) => {
    haptic('light');
    if (k === '⌫') setExpr(e => e.slice(0, -1));
    else if ('+-×÷−'.includes(k)) setExpr(e => { const last = e.slice(-1); if ('+-×÷−'.includes(last)) return e.slice(0, -1) + k; return e ? e + k : e; });
    else setExpr(e => e.length < 16 ? e + k : e);
  };
  const done = () => {
    const val = calcExpr(expr);
    const ok = isFinite(val) && (allowZero ? val >= 0 : val > 0);
    if (!ok) { setShake(true); setTimeout(() => setShake(false), 350); onError?.(); return; }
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
