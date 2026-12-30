import React, { useState } from 'react';
import type { State, EventItem } from '../types';
import { useStore, setUi, setSetting, pushSheet, delEvent, delSeries } from '../store';
import { TODAY, NOWY, NOWM, MON, MONS, WD, dim, pISO, isOut, evBase } from '../lib/finance';
import EvRow from '../components/EvRow';

export interface PaymentListRow {
  key: string;
  e: EventItem;
  schId: string | null;
  seriesLabel: string | null;
  canDelete: boolean;
}

export function repeatLabel(sc: State['sch'][number] | undefined): string {
  if (!sc || sc.dead) return 'серия удалена';
  const rr = sc.rr;
  if (rr.t === 'm') return `ежемесячно · ${rr.d}-го`;
  if (rr.t === 'n') return `каждые ${rr.n} мес · ${rr.d}-го`;
  if (rr.t === 'y') return `ежегодно · ${rr.d} ${MONS[rr.m] || ''}`.trim();
  return 'разово';
}

function matchesFilter(S: State, e: EventItem, f: string, q: string): boolean {
  if (f === 'pay' && !isOut(e)) return false;
  if (f === 'inc' && (isOut(e) || e.kind === 'trf')) return false;
  if (f === 'over' && !(e.status === 'pending' && e.date < TODAY)) return false;
  if (f === 'paid' && e.status !== 'paid') return false;
  if (q) {
    const hay = (e.name + ' ' + (S.cats.find(c => c.id === e.cat)?.name || '')).toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

export function pickRepresentative(evs: EventItem[]): EventItem {
  const asc = (a: EventItem, b: EventItem) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
  const overdue = evs.filter(e => e.status === 'pending' && e.date < TODAY).sort(asc);
  if (overdue.length) return overdue[0];
  const today = evs.filter(e => e.status === 'pending' && e.date === TODAY).sort(asc);
  if (today.length) return today[0];
  const future = evs.filter(e => e.status === 'pending' && e.date > TODAY).sort(asc);
  if (future.length) return future[0];
  const paid = evs.filter(e => e.status === 'paid').sort((a, b) => asc(b, a));
  if (paid.length) return paid[0];
  return evs.slice().sort(asc)[0];
}

export function buildListRows(S: State): PaymentListRow[] {
  const f = S.ui.filter;
  const q = S.ui.q.trim().toLowerCase();
  const groups = new Map<string, EventItem[]>();
  for (const e of S.events) {
    if (!matchesFilter(S, e, f, q)) continue;
    const key = e.sch ? 's:' + e.sch : 'e:' + e.id;
    let arr = groups.get(key);
    if (!arr) { arr = []; groups.set(key, arr); }
    arr.push(e);
  }
  const rows: PaymentListRow[] = [];
  for (const [key, evs] of groups) {
    const rep = pickRepresentative(evs);
    const schId = rep.sch ?? null;
    if (schId !== null) {
      const sc = S.sch.find(x => x.id === schId);
      const hasUnpaid = S.events.some(x => x.sch === schId && x.status !== 'paid');
      rows.push({ key, e: rep, schId, seriesLabel: repeatLabel(sc), canDelete: (!!sc && !sc.dead) || hasUnpaid });
    } else {
      // Платёж по кредиту привязан к графику — удалять его свайпом нельзя (меняется в «Кредитах»).
      rows.push({ key, e: rep, schId: null, seriesLabel: null, canDelete: !rep.credit });
    }
  }
  rows.sort((a, b) => {
    if (S.ui.sort === 'amt') return evBase(S, b.e) - evBase(S, a.e);
    const cmp = a.e.date < b.e.date ? -1 : a.e.date > b.e.date ? 1 : 0;
    return S.ui.sort === 'dateD' ? -cmp : cmp;
  });
  return rows;
}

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
  const q = S.ui.q.trim().toLowerCase();
  const hasActiveFilter = f !== 'all' || q !== '';
  const listMode = S.settings.view === 'list';
  // При сортировке по сумме даты в списке не группируются — показываем дату в мете строки.
  const amtSort = S.ui.sort === 'amt';
  const chips: [string, string][] = [['all','Все'],['pay','Платежи'],['inc','Доходы'],['over','Просрочка'],['paid','Оплачено']];
  let rows: PaymentListRow[];
  if (listMode) {
    rows = buildListRows(S).slice(0, 120);
  } else {
    let evs = S.events.filter(e => matchesFilter(S, e, f, q));
    evs.sort((a, b) => S.ui.sort === 'amt' ? evBase(S, b) - evBase(S, a) : S.ui.sort === 'dateD' ? (a.date > b.date ? -1 : a.date < b.date ? 1 : 0) : (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    evs = evs.slice(0, 120);
    rows = evs.map(e => ({ key: e.id, e, schId: null, seriesLabel: null, canDelete: false }));
  }
  const first = (new Date(calY, calM, 1).getDay() + 6) % 7, n = dim(calY, calM);
  const byDate: Record<string, EventItem[]> = {};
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
      <div className="chipsrow fu">
        <div className="chips">
          {chips.map(c => <button key={c[0]} className={'chip' + (f === c[0] ? ' on' : '')} onClick={() => setUi({ filter: c[0] })}>{c[1]}</button>)}
        </div>
        <select className="sel" value={S.ui.sort} onChange={e => setUi({ sort: e.target.value })}>
          <option value="date">дата ↑</option><option value="dateD">дата ↓</option><option value="amt">сумма ↓</option>
        </select>
      </div>
      <div className="card fu">
        {!rows.length && <div className="empty">
          <i>🕳️</i>
          {hasActiveFilter ? <>
            Ничего не найдено по фильтру или поиску.
            <div><button type="button" className="btn sec sm" style={{ display: 'inline-flex', width: 'auto', marginTop: 10 }} onClick={() => setUi({ filter: 'all', q: '' })}>Сбросить фильтры</button></div>
          </> : 'Пусто. Как холодильник перед зарплатой.'}
        </div>}
        {rows.map(it => {
          const e = it.e;
          const head = !amtSort && e.date !== lastD; lastD = e.date;
          const d = pISO(e.date);
          const dateMeta = amtSort ? d.getDate() + ' ' + MONS[d.getMonth()] + (d.getFullYear() !== NOWY ? ' ' + d.getFullYear() : '') : undefined;
          const canSwipe = listMode && it.canDelete;
          return (
            <React.Fragment key={it.key}>
              {head && <div className="sect" style={{ margin: '12px 0 4px', fontSize: 12, color: 'var(--mut)' }}>{d.getDate()} {MONS[d.getMonth()]} · {WD[(d.getDay() + 6) % 7]}</div>}
              <EvRow
                S={S}
                e={e}
                withBtn
                showDate={false}
                metaPrefix={dateMeta}
                seriesLabel={listMode ? it.seriesLabel : undefined}
                swipeKey={canSwipe ? it.key : undefined}
                onDelete={canSwipe ? () => { if (it.schId !== null) delSeries(it.schId); else delEvent(e.id); } : undefined}
                onOpen={id => pushSheet('pay', { id })}
              />
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
