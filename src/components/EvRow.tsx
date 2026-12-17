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
  const c = cat(S, e.cat), out = isOut(e), trf = e.kind === 'trf';
  const amt = (trf ? '' : out ? '−' : '+') + money(e.amt, e.cur, S.settings.privacy).replace('−', '');
  return (
    <div className="payrow" onClick={() => onOpen?.(e.id)}>
      <div className="catic" style={{ background: c.color + '1A' }}>{c.icon}</div>
      <div><div className="nm">{e.name}</div><div className="sb">{acc(S, e.acc)?.name || ''} · <StatusPill e={e} /></div></div>
      <div className="amt" style={{ color: out || trf ? '#1B1430' : '#16A34A' }}>{amt}</div>
      {withBtn && e.status === 'pending' && <button className="paybtn" title="оплатил" onClick={ev => { ev.stopPropagation(); pay(e.id); }}>✓</button>}
    </div>
  );
}
