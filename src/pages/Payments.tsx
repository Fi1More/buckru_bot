import React, { useState } from 'react';
import { useStore, setUi, setSetting, pushSheet } from '../store';
import { TODAY, NOWY, NOWM, MON, MONS, WD, dim, pISO, isOut, evBase } from '../lib/finance';
import EvRow from '../components/EvRow';

export default function Payments() {
  const S = useStore();
  const [calY, setCalY] = useState(NOWY);
  const [calM, setCalM] = useState(NOWM);
  const [calSel, setCalSel] = useState(TODAY);
  const hasAcc = S.accounts.some(a => !a.arch && a.type !== 'goal');
  if (!S.events.length) return (
    <div>
      <h1 className="pg fu">Платежи<small>обязательства, доходы и разовые операции</small></h1>
      <div className="card fu" style={{ textAlign: 'center', padding: '24px 16px' }}>
        <div style={{ fontSize: 40, marginBottom: 6 }}>🗓️</div>
        <div className="b" style={{ fontSize: 15 }}>Платежей пока нет</div>
        <div className="sm mut" style={{ marginTop: 6, lineHeight: 1.6 }}>Добавь доходы и обязательные платежи — они появятся в календаре и списке, а Buckru построит прогноз.</div>
        {!hasAcc && <button className="btn pri" style={{ marginTop: 14 }} onClick={() => pushSheet('onboard')}>🚀 Настроить за минуту</button>}
        <button className={'btn ' + (hasAcc ? 'pri' : 'sec')} style={{ marginTop: 8 }} onClick={() => pushSheet('fab')}>+ Добавить операцию</button>
      </div>
    </div>
  );
  const f = S.ui.filter;
  const chips: [string, string][] = [['all','Все'],['pay','Платежи'],['inc','Доходы'],['over','Просрочка'],['paid','Оплачено']];
  let evs = S.events.slice();
  if (f === 'pay') evs = evs.filter(e => isOut(e));
  if (f === 'inc') evs = evs.filter(e => !isOut(e) && e.kind !== 'trf');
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
                  <div className="dots">{list.slice(0, 3).map((e, j) => <i key={j} style={{ background: e.kind === 'trf' ? '#3B82F6' : isOut(e) ? (e.status === 'paid' ? '#16A34A' : e.date < TODAY ? '#EF4444' : '#7C3AED') : '#16A34A' }} />)}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div className="search fu">🔍<input maxLength={200} placeholder="Поиск по названию…" value={S.ui.q} onChange={e => setUi({ q: e.target.value })} /></div>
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
