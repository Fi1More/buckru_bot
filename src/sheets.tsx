import React, { useRef, useState } from 'react';
import type { State, Sheet, Draft, Currency, AccountType } from './types';
import { pushSheet, replaceSheet, closeSheet, closeAll, pay, skip, pause, delEvent, delSeries, saveDraft, debtRepay, goalDep, rateSet, rateRefresh, reset, loadDemo, finishOnboard, setSetting, update, get, toast } from './store';
import type { OnboardAccount, OnboardItem } from './store';
import { TODAY, addD, pISO, MONS, WD, acc, cat, isOut, toBase, toB, pISO as pd } from './lib/finance';
import { money, short, CUR } from './lib/money';
import { haptic, getHapticEnv, hapticReport, testHaptics, type HapticAttempt } from './lib/feedback';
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

const TYPES: [string, string, string][] = [['pay', '🔁', 'Платёж'], ['inc', '💰', 'Доход'], ['exp', '🧾', 'Трата'], ['income', '🪙', 'Поступление'], ['trf', '🔀', 'Перевод'], ['debt', '🤝', 'Долг']];

const newDraft = (S?: State): Draft => {
  const d: Draft = { type: 'exp', amt: 0, cur: 'BYN', cat: null, acc: null, to: null, date: TODAY, repeat: 'm', n: 2, dir: 'owe', person: '', name: '', note: '', editing: null };
  if (S) {
    const la = S.ui.lastAcc ? S.accounts.find(a => a.id === S.ui.lastAcc && !a.arch && a.type !== 'goal') : null;
    if (la) { d.acc = la.id; d.cur = la.cur; }
    const lc = S.ui.lastCat ? S.cats.find(c => c.id === S.ui.lastCat && !c.arch) : null;
    if (lc) d.cat = lc.id;
  }
  return d;
};

function FabSheet({ S, data }: { S: State; data: any }) {
  const startCur = (S.ui.lastAcc && acc(S, S.ui.lastAcc)?.cur) || S.settings.base;
  const date = data?.date as string | undefined;
  return (
    <><Head t="Что добавляем?" />
      {date && <div className="sm mut b" style={{ marginBottom: 8 }}>На {pISO(date).getDate()} {MONS[pISO(date).getMonth()]}</div>}
      <div className="typegrid">{TYPES.map(t => <button key={t[0]} className="typecell" onClick={() => pushSheet('keypad', { title: t[2] + ' · сумма', curs: ['BYN', 'USD', 'RUB'], cur: startCur, next: 'draft', type: t[0], date })}><i>{t[1]}</i>{t[2]}</button>)}</div>
      <div className="sect" style={{ marginTop: 14 }}>Быстрые пресеты</div>
      <div className="chips">{[['☕ Кофе', 450, 'c1'], ['⛽ Заправка', 5000, 'c2'], ['🍔 Продукты', 3500, 'c0'], ['🚕 Такси', 1200, 'c3']].map(p => (
        <button key={p[0]} className="chip" onClick={() => { const d = newDraft(S); d.type = 'exp'; d.amt = p[1] as number; d.cur = 'BYN'; d.cat = p[2] as string; d.name = p[0] as string; if (date) d.date = date; const a = d.acc ? acc(S, d.acc) : null; if (!a || a.cur !== 'BYN') d.acc = null; pushSheet('draft', { draft: d }); }}>{p[0]} · {money(p[1] as number, 'BYN', S.settings.privacy)}</button>
      ))}</div>
    </>
  );
}

function KeypadSheet({ S, data }: { S: State; data: any }) {
  return (
    <><Head t={data.title} />
      <Keypad curs={data.curs} initialCur={data.cur} allowZero={!!data.allowZero}
        onError={() => toast(data.allowZero ? 'Введи сумму 0 или больше' : 'Введи сумму больше нуля')}
        onDone={(cents, cur) => {
          if (data.next === 'draft') {
            const d = newDraft(S); d.type = data.type; d.amt = cents; d.cur = cur;
            const a = d.acc ? acc(S, d.acc) : null;
            if (a && a.cur !== cur) d.acc = null;
            if (data.date) d.date = data.date;
            else if (d.type === 'debt') d.date = addD(TODAY, 14);
            replaceSheet('draft', { draft: d });
          }
          else if (data.cb) {
            const beforeToastId = get().toasts.reduce((m, t) => Math.max(m, t.id), 0);
            data.cb(cents, cur);
            const sh = get().sheets;
            if (sh.length && sh[sh.length - 1].kind === 'keypad') closeSheet();
            else if (sh.some(x => x.kind === 'keypad')) {
              // cb мог открыть другую шторку (например, «Сначала добавь счёт») — убираем именно клавиатуру, не закрывая новый слой.
              update(s => { const idx = s.sheets.map(x => x.kind).lastIndexOf('keypad'); if (idx >= 0) s.sheets = s.sheets.filter((_, i) => i !== idx); }, false, false);
            }
            // Если cb сам показал тост (например, «Закинуто в копилку» / «Долг обновлён»), второй не дублируем.
            // silent: значение сразу видно в форме под клавиатурой — всплывашка не нужна.
            if (!data.silent && !get().toasts.some(t => t.id > beforeToastId)) toast(data.okToast || 'Сохранено');
          }
        }} />
    </>
  );
}

function DraftSheet({ S, data }: { S: State; data: any }) {
  const [d, setD] = useState<Draft>(data.draft);
  const set = (p: Partial<Draft>) => setD(x => ({ ...x, ...p }));
  const needCat = ['pay', 'exp', 'inc', 'income'].includes(d.type);
  const cats = S.cats.filter(c => !c.arch && (d.type === 'pay' || d.type === 'exp' ? c.kind === 'exp' : c.kind === 'inc'));
  const accs = S.accounts.filter(a => !a.arch && a.cur === d.cur && (a.type !== 'goal' || d.type === 'trf'));
  const curCat = needCat ? ((d.cat && cats.some(c => c.id === d.cat)) ? d.cat : (cats[0]?.id || null)) : null;
  const curAcc = (d.acc && accs.some(a => a.id === d.acc)) ? d.acc : ((accs.find(a => a.type !== 'goal') || accs[0])?.id || null);
  const curTo = (d.to && d.to !== curAcc && S.accounts.some(a => a.id === d.to && !a.arch)) ? d.to : ((S.accounts.find(a => a.id !== curAcc && !a.arch) || {}).id || null);
  const toCur = curTo ? (acc(S, curTo)?.cur || d.cur) : d.cur;
  const eff: Draft = { ...d, cat: curCat, acc: curAcc, to: curTo };
  const setAmt = (cents: number, cur: Currency) => set({ amt: cents, cur });
  return (
    <><Head t={TYPES.find(x => x[0] === d.type)![2] + ' · ' + money(d.amt, d.cur, S.settings.privacy)} />
      <label className="fl">Сумма</label>
      <button className="btn sec" onClick={() => pushSheet('keypad', { title: 'Сумма · ' + d.cur, curs: ['BYN', 'USD', 'RUB'], cur: d.cur, okToast: 'Сумма обновлена', cb: setAmt })}>{money(d.amt, d.cur, S.settings.privacy)}</button>
      {needCat && <><label className="fl">Категория</label><div className="catgrid">{cats.map(c => <button key={c.id} className={'catcell' + (curCat === c.id ? ' on' : '')} onClick={() => set({ cat: c.id })}><i>{c.icon}</i>{c.name}</button>)}</div></>}
      {d.type === 'debt' && <>
        <label className="fl">Направление</label>
        <Seg opts={[['owe', 'Я должен'], ['owed', 'Мне должны']]} val={d.dir} on={v => set({ dir: v as 'owe' | 'owed' })} />
        <label className="fl">Кому / кто</label><input className="inp" maxLength={200} placeholder="Имя" value={d.person} onChange={e => set({ person: e.target.value })} />
      </>}
      <label className="fl">{d.type === 'trf' ? 'Со счёта' : 'Счёт'}</label>
      <select className="sel" value={curAcc || ''} onChange={e => set({ acc: e.target.value, to: d.type === 'trf' && d.to === e.target.value ? null : d.to })}>
        {accs.map(a => <option key={a.id} value={a.id}>{a.icon} {a.name} · {short(a.bal, a.cur, S.settings.privacy)} {a.cur}</option>)}
      </select>
      {!accs.length && <div className="xs mut" style={{ marginTop: 6 }}>Нет счетов в {d.cur}. Добавь счёт в «Ещё → Счета» или выбери другую валюту на шаге суммы.</div>}
      {d.type === 'trf' && <>
        <label className="fl">На счёт</label>
        <select className="sel" value={curTo || ''} onChange={e => set({ to: e.target.value })}>
          {S.accounts.filter(a => !a.arch && a.id !== curAcc).map(a => <option key={a.id} value={a.id}>{a.icon} {a.name} · {short(a.bal, a.cur, S.settings.privacy)} {a.cur}</option>)}
        </select>
        <div className="xs mut" style={{ marginTop: 6 }}>Получит: {money(Math.round(d.amt * (S.rates[d.cur] || 1) / (S.rates[toCur] || 1)), toCur, S.settings.privacy)} по текущему курсу</div>
      </>}
      <label className="fl">Название</label><input className="inp" maxLength={200} placeholder={needCat ? cat(S, curCat).name : (d.type === 'trf' ? 'Перевод' : 'необязательно')} value={d.name} onChange={e => set({ name: e.target.value })} />
      <label className="fl">{d.type === 'debt' ? 'Вернуть до' : 'Дата'}</label><input className="inp" type="date" value={d.date} onChange={e => set({ date: e.target.value || TODAY })} />
      {['pay', 'inc'].includes(d.type) && <>
        <label className="fl">Повтор</label>
        <Seg opts={[['o', 'Разово'], ['m', 'Ежемес.'], ['n', 'Каждые N'], ['y', 'Ежегод.']]} val={d.repeat} on={v => set({ repeat: v })} />
        {d.repeat === 'n' && <><label className="fl">Каждые N месяцев</label><input className="inp" type="number" min={2} max={12} value={d.n} onChange={e => set({ n: +e.target.value || 2 })} /></>}
      </>}
      <label className="fl">Заметка</label><input className="inp" maxLength={1000} placeholder="необязательно" value={d.note} onChange={e => set({ note: e.target.value })} />
      <div style={{ height: 14 }} />
      <button className="btn pri" onClick={() => {
        if (!eff.amt || eff.amt <= 0) { toast('Сумма должна быть больше нуля'); return; }
        const srcEv = eff.editing ? S.events.find(x => x.id === eff.editing) : null;
        if (srcEv?.sch && S.sch.some(sc => sc.id === srcEv.sch && !sc.dead)) pushSheet('series', { draft: eff });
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
  const isTrf = e.kind === 'trf';
  const hist = e.sch ? S.events.filter(x => x.sch === e.sch && x.date !== e.date).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 6) : [];
  const openDraft = () => {
    const d = newDraft(S);
    d.type = e.kind === 'inc' ? 'inc' : e.kind === 'income' ? 'income' : e.kind === 'pay' ? 'pay' : e.kind === 'trf' ? 'trf' : e.kind === 'debt' || e.kind === 'debtin' ? 'debt' : 'exp';
    Object.assign(d, { amt: e.amt, cur: e.cur, cat: e.cat, acc: e.acc, to: e.to || null, date: e.date, name: e.name, note: e.note || '', editing: e.id });
    d.cat = e.kind === 'trf' || e.kind === 'debt' || e.kind === 'debtin' ? null : e.cat;
    if (s && !s.dead) {
      d.repeat = s.rr.t === 'm' ? 'm' : s.rr.t === 'y' ? 'y' : s.rr.t === 'n' ? 'n' : 'o';
      if (s.rr.t === 'n') d.n = s.rr.n;
    } else if (d.type === 'pay' || d.type === 'inc') d.repeat = 'o';
    if (e.kind === 'debt' || e.kind === 'debtin') {
      d.dir = e.kind === 'debtin' ? 'owed' : 'owe';
      const db = e.debt ? S.debts.find(x => x.id === e.debt) : null;
      if (db) d.person = db.person;
    }
    closeAll(); pushSheet('draft', { draft: d });
  };
  return (
    <><Head t="Операция" />
      <div className="card" style={{ textAlign: 'center', padding: 18 }}>
        <div className="catic" style={{ background: c.color + '1A', margin: '0 auto 8px', width: 52, height: 52, fontSize: 26 }}>{c.icon}</div>
        <div className="black" style={{ fontSize: 26, color: isOut(e) || isTrf ? '#1B1430' : '#16A34A' }}>{(isOut(e) ? '−' : isTrf ? '' : '+') + money(e.amt, e.cur, S.settings.privacy).replace('−', '')}</div>
        <div className="b" style={{ marginTop: 2 }}>{e.name}</div>
        <div className="sm mut">{c.name} · {acc(S, e.acc)?.name || ''} · {pd(e.date).getDate()} {MONS[pd(e.date).getMonth()]}</div>
        <div style={{ marginTop: 8 }}><StatusPill e={e} />{s && !s.dead && s.paused && <span className="pill gry">пауза</span>}</div>
        {e.note && <div className="xs mut" style={{ marginTop: 6 }}>📝 {e.note}</div>}
      </div>
      {e.status !== 'paid' && <>
        <button className="btn grn" style={{ marginTop: 10 }} onClick={() => { pay(e.id); closeAll(); }}>✓ Оплатил</button>
        {e.status === 'pending' && <div className="row" style={{ marginTop: 8, gap: 8 }}>
          <button className="btn sec sm" onClick={() => skip(e.id)}>⏭ Пропустить месяц</button>
          {s && !s.dead && <button className="btn sec sm" onClick={() => pause(s.id)}>{s.paused ? '▶ Возобновить' : '⏸ Пауза'}</button>}
        </div>}
      </>}
      <div className="row" style={{ marginTop: 8, gap: 8 }}>
        {e.kind !== 'debt' && e.kind !== 'debtin' && e.kind !== 'repay' && <button className="btn sec sm" onClick={openDraft}>✏️ Изменить</button>}
        <button className="btn dgr sm" onClick={() => delEvent(e.id)}>🗑 Удалить</button>
        {e.sch && ((s && !s.dead) || S.events.some(x => x.sch === e.sch && x.status !== 'paid')) && <button className="btn dgr sm" onClick={() => delSeries(e.sch!)}>🗑 Удалить серию</button>}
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
      <button className="btn pri" style={{ marginTop: 10 }} onClick={() => { closeAll(); pushSheet('fab', { date: data.d }); }}>+ Добавить на этот день</button>
    </>
  );
}

function GoalsSheet({ S }: { S: State }) {
  const gs = S.accounts.filter(a => a.type === 'goal' && !a.arch);
  return (
    <><Head t="Копилки" />
      {gs.map(g => { const p = Math.min(100, Math.round(g.bal / (g.target || 1) * 100)); return (
        <div className="card" key={g.id} style={{ marginBottom: 10, cursor: 'pointer' }} onClick={() => pushSheet('goal', { id: g.id })}>
          <div className="row"><div className="catic" style={{ background: '#F1E8FE' }}>{g.icon}</div><div style={{ flex: 1 }}><div className="b">{g.name}</div><div className="xs mut">{money(g.bal, g.cur, S.settings.privacy)} / {money(g.target || 0, g.cur, S.settings.privacy)}</div></div>{p >= 100 ? <span className="pill grn">готово 🎉</span> : <div className="black" style={{ color: 'var(--vio)' }}>{p}%</div>}</div>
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
        <div className="mile">{[25, 50, 75, 100].map(m => <div key={m} className={'m' + (p >= m ? ' on' : '')}>{p >= m ? '✓' : '🔒'}</div>)}</div>
        <div className="sm mut b">{done ? 'Можно тратить на отпуск.' : 'Цель: ' + money(g.target || 0, g.cur, S.settings.privacy) + ' · осталось ' + money(Math.max(0, (g.target || 0) - g.bal), g.cur, S.settings.privacy)}</div>
        <div className="prog" style={{ marginTop: 12 }}><i style={{ width: p + '%' }} /></div>
      </div>
      <button className="btn pri" onClick={() => pushSheet('keypad', { title: 'Закинуть в «' + g.name + '»', curs: [g.cur], cur: g.cur, cb: (c: number) => goalDep(g.id, c) })}>💸 Закинуть</button>
      <button className="btn sec" style={{ marginTop: 8 }} onClick={() => pushSheet('goalHist', { id: g.id })}>История операций</button>
      {!!hist.length && <><div className="sect">Последние пополнения</div><div className="card">{hist.map(h => (
        <div className="payrow" key={h.id} style={{ cursor: 'default' }}><div className="sb" style={{ flex: 1 }}>{pd(h.date).getDate()} {MONS[pd(h.date).getMonth()]} · {acc(S, h.acc)?.name || ''}</div><div className="amt" style={{ color: '#16A34A' }}>+{money(Math.round(h.amt * (S.rates[h.cur] || 1) / (S.rates[g.cur] || 1)), g.cur, S.settings.privacy)}</div></div>
      ))}</div></>}
    </>
  );
}

function GoalHistSheet({ S, data }: { S: State; data: any }) {
  const g = acc(S, data.id); const hist = S.events.filter(e => e.kind === 'trf' && e.to === data.id);
  const gc: Currency = g?.cur || 'BYN';
  return (
    <><Head t={'История · ' + (g?.name || '')} />
      {hist.length ? <div className="card">{hist.map(h => <div className="payrow" key={h.id} style={{ cursor: 'default' }}><div className="sb" style={{ flex: 1 }}>{pd(h.date).getDate()} {MONS[pd(h.date).getMonth()]} · {acc(S, h.acc)?.name || ''}</div><div className="amt" style={{ color: '#16A34A' }}>+{money(Math.round(h.amt * (S.rates[h.cur] || 1) / (S.rates[gc] || 1)), gc, S.settings.privacy)}</div></div>)}</div> : <div className="empty"><i>🫙</i>Пока пусто. Копилка грустит.</div>}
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
  // Правка баланса/цели существующего счёта из клавиатуры сохраняется сразу (и уходит в синк),
  // даже если форму закрыть без «Сохранить».
  const balSaved = !!a && cur === a.cur;
  const targetSaved = !!a && cur === a.cur && type === 'goal' && a.type === 'goal';
  const applyBal = (c: number) => {
    setBal(c);
    if (balSaved) update(s => { const x = s.accounts.find(y => y.id === a!.id); if (x) x.bal = c; });
  };
  const applyTarget = (c: number) => {
    setTarget(c);
    if (targetSaved) update(s => { const x = s.accounts.find(y => y.id === a!.id); if (x) x.target = c; });
  };
  return (
    <><Head t={a ? 'Счёт' : 'Новый счёт'} />
      <label className="fl">Название</label><input className="inp" maxLength={200} value={name} placeholder="Карта Priorbank" onChange={e => setName(e.target.value)} />
      <label className="fl">Валюта</label><Seg opts={[['BYN', 'BYN'], ['USD', 'USD'], ['RUB', 'RUB']]} val={cur} on={v => { const nc = v as Currency; if (nc === cur) return; const k = (S.rates[cur] || 1) / (S.rates[nc] || 1); setBal(Math.round(bal * k)); setTarget(Math.round(target * k)); setCur(nc); }} />
      <label className="fl">Тип</label><Seg opts={[['card', '💳 Карта'], ['cash', '💵 Наличные'], ['goal', '🎯 Копилка']]} val={type} on={v => setType(v as AccountType)} />
      <label className="fl">Баланс</label>
      {/* silent: без всплывающего тоста — новое значение сразу видно на этой кнопке. */}
      <button className="btn sec" onClick={() => pushSheet('keypad', { title: 'Баланс · ' + cur, curs: [cur], cur, allowZero: true, silent: true, cb: applyBal })}>{money(bal, cur, S.settings.privacy)}</button>
      {type === 'goal' && <><label className="fl">Цель</label><button className="btn sec" onClick={() => pushSheet('keypad', { title: 'Цель копилки · ' + cur, curs: [cur], cur, okToast: targetSaved ? 'Цель обновлена' : 'Цель в черновике — нажми «Сохранить»', cb: applyTarget })}>{money(target, cur, S.settings.privacy)}</button></>}
      <div style={{ height: 14 }} />
      <button className="btn pri" onClick={() => {
        const otherNonGoal = S.accounts.some(y => !y.arch && y.type !== 'goal' && y.id !== a?.id);
        if (type === 'goal' && !otherNonGoal) { toast('Нужен хотя бы один счёт для денег: карта или наличные'); return; }
        update(s => {
          if (a) { const x = s.accounts.find(y => y.id === a.id); if (x) { if (x.type !== type) x.icon = type === 'goal' ? '🎯' : type === 'card' ? '💳' : '💵'; Object.assign(x, { name: name || 'Счёт', cur, type, bal, target: type === 'goal' ? (target || 100000) : undefined }); } }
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
      {S.cats.some(c => c.arch) && <><div className="sect">Архив</div><div className="card">{S.cats.filter(c => c.arch).map(c => (
        <div className="payrow" key={c.id} style={{ cursor: 'default' }}>
          <div className="catic" style={{ background: c.color + '1A', opacity: .6 }}>{c.icon}</div>
          <div style={{ flex: 1 }}><div className="nm" style={{ opacity: .6 }}>{c.name}</div><div className="sb">{c.kind === 'exp' ? 'расход' : 'доход'}</div></div>
          <button className="btn sec sm" style={{ width: 'auto' }} onClick={() => update(s => { const x = s.cats.find(y => y.id === c.id); if (x) x.arch = false; }, true)}>Вернуть</button>
        </div>
      ))}</div></>}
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
      <label className="fl">Название</label><input className="inp" maxLength={200} value={name} onChange={e => setName(e.target.value)} />
      <label className="fl">Иконка (эмодзи)</label><input className="inp" value={icon} maxLength={4} onChange={e => setIcon(e.target.value)} />
      <label className="fl">Тип</label><Seg opts={[['exp', 'Расход'], ['inc', 'Доход']]} val={kind} on={v => setKind(v as 'exp' | 'inc')} />
      <label className="fl">Конверт на месяц (0 = нет)</label><button className="btn sec" onClick={() => pushSheet('keypad', { title: 'Конверт на месяц · BYN', curs: ['BYN'], cur: 'BYN', allowZero: true, okToast: 'Конверт обновлён', cb: (x: number) => setEnv(x) })}>{money(env, 'BYN', S.settings.privacy)}</button>
      <div className="xs mut" style={{ marginTop: 6 }}>Конверт — план переменной траты на месяц. В прогнозе он равномерно распределяется по дням.</div>
      <div style={{ height: 12 }} />
      <button className="btn pri" onClick={() => {
        update(s => {
          if (c) { const x = s.cats.find(y => y.id === c.id); if (x) Object.assign(x, { name: name || 'Категория', icon: icon || '🗂️', kind, env }); }
          else s.cats.push({ id: Math.random().toString(36).slice(2, 10), name: name || 'Категория', icon: icon || '🗂️', kind, env, color: ['#7C3AED', '#C026D3', '#3B82F6', '#06B6D4', '#16A34A', '#F59E0B', '#EC4899', '#EF4444'][s.cats.length % 8], arch: false });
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
        {d.rem > 0 && <button className={'btn sm ' + (d.dir === 'owe' ? 'pri' : 'grn')} onClick={() => pushSheet('keypad', { title: (d.dir === 'owe' ? 'Погасить' : 'Принять') + ' · ' + d.person, curs: [d.cur], cur: d.cur, cb: (c: number) => debtRepay(d.id, c) })}>{d.dir === 'owe' ? '💸 Погасить часть' : '📥 Принять часть'}</button>}
      </div>
    );
  };
  return (
    <><Head t="Долги" />
      <div className="sect" style={{ marginTop: 0 }}>Мне должны · {short(toBase(S, S.debts.filter(d => d.dir === 'owed').reduce((s, d) => s + d.rem * (S.rates[d.cur] || 1), 0)), S.settings.base, S.settings.privacy)}</div>
      {S.debts.filter(d => d.dir === 'owed').map(d => <Card key={d.id} d={d} />)}
      <div className="sect">Я должен · {short(toBase(S, S.debts.filter(d => d.dir === 'owe').reduce((s, d) => s + d.rem * (S.rates[d.cur] || 1), 0)), S.settings.base, S.settings.privacy)}</div>
      {S.debts.filter(d => d.dir === 'owe').map(d => <Card key={d.id} d={d} />)}
      <button className="btn pri" onClick={() => pushSheet('keypad', { title: 'Долг · сумма', curs: ['BYN', 'USD', 'RUB'], cur: S.settings.base, next: 'draft', type: 'debt' })}>+ Новый долг</button>
    </>
  );
}

function RatesSheet({ S }: { S: State }) {
  const [edit, setEdit] = useState<Currency | null>(null);
  const [val, setVal] = useState('');
  const save = (c: Currency) => {
    const v = parseFloat(val.replace(',', '.').replace(/\s/g, ''));
    if (!isFinite(v) || v < 0.0001 || v > 1000) { toast('Курс должен быть от 0.0001 до 1000'); return; }
    rateSet(c, v);
    setEdit(null);
  };
  return (
    <><Head t="Курсы · к BYN" />
      {(['USD', 'RUB'] as Currency[]).map(c => (
        <div className="card" key={c} style={{ marginBottom: 8 }}>
          <div className="row"><div className="catic" style={{ background: '#DCFCE7' }}>{CUR[c]}</div><div style={{ flex: 1 }}><div className="b">1 {c}</div><div className="xs mut">обновлено {S.rateUp}</div></div><div className="black" style={{ fontSize: 18 }}>{S.rates[c].toFixed(c === 'RUB' ? 5 : 4)} Br</div>{edit !== c && <button className="icobtn" title="Изменить курс" onClick={() => { setEdit(c); setVal(String(S.rates[c])); }}>✏️</button>}</div>
          {edit === c && <>
            <label className="fl">Курс 1 {c} к BYN</label>
            <div className="row">
              <input className="inp" inputMode="decimal" style={{ flex: 1, minWidth: 0 }} value={val} onChange={e => setVal(e.target.value)} placeholder={c === 'USD' ? '3.2800' : '0.03650'} />
              <button className="btn pri sm" style={{ width: 'auto', flex: 'none' }} onClick={() => save(c)}>Сохранить</button>
              <button className="btn sec sm" style={{ width: 'auto', flex: 'none' }} onClick={() => setEdit(null)}>Отмена</button>
            </div>
          </>}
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
        <Row t="Время пуша" s="бот пришлёт платежи дня"><input type="time" value={st.push} onChange={e => setSetting('push', e.target.value || '09:00')} /></Row>
        <Row t="Раннее напоминание" s="за день: «Завтра необходимо оплатить…»"><Sw on={st.early} onClick={() => setSetting('early', !st.early)} /></Row>
        <button className="btn sec sm" style={{ marginTop: 10 }} onClick={() => pushSheet('bot')}>📨 Тест пуша бота</button>
      </div>
      <div className="card" style={{ marginTop: 10 }}><div className="sect" style={{ margin: '0 0 4px' }}>📱 Приложение</div>
        <Row t="Вид платежей" s="по умолчанию"><div className="seg" style={{ width: 150 }}><button className={st.view === 'cal' ? 'on' : ''} onClick={() => setSetting('view', 'cal')}>📅</button><button className={st.view === 'list' ? 'on' : ''} onClick={() => setSetting('view', 'list')}>☰</button></div></Row>
        <Row t="Базовая валюта" s="для сводных цифр"><select className="sel" style={{ width: 100 }} value={st.base} onChange={e => setSetting('base', e.target.value)}>{['BYN', 'USD', 'RUB'].map(c => <option key={c}>{c}</option>)}</select></Row>
        <Row t="Безопасный остаток" s="подушка — красная черта прогноза"><button className="btn sec sm" style={{ width: 'auto' }} onClick={() => pushSheet('keypad', { title: 'Безопасный остаток · ' + st.base, curs: [st.base], cur: st.base, allowZero: true, cb: (c: number) => setSetting('buffer', Math.round(toB(S, c, st.base))) })}>{short(toBase(S, st.buffer), st.base, st.privacy)}</button></Row>
        <Row t="Privacy-режим" s="скрывать суммы от чужих глаз"><Sw on={st.privacy} onClick={() => setSetting('privacy', !st.privacy)} /></Row>
        <Row t="Звуки" s="монетка при оплате"><Sw on={st.sound} onClick={() => setSetting('sound', !st.sound)} /></Row>
      </div>
      <div className="card" style={{ marginTop: 10 }}><div className="sect" style={{ margin: '0 0 4px' }}>🧮 Прогноз</div>
        <Row t="Разброс переменных трат" s={'±' + st.spread + '% для сценариев прогноза'}><span /></Row>
        <input type="range" min={5} max={50} value={st.spread} onChange={e => setSetting('spread', +e.target.value)} />
      </div>
      <div className="card" style={{ marginTop: 10 }}><div className="sect" style={{ margin: '0 0 4px' }}>💾 Данные</div>
        <button className="btn sec sm" onClick={() => { loadDemo(); closeAll(); }}>🎬 Загрузить демо-пример</button>
        <button className="btn sec sm" style={{ marginTop: 8 }} onClick={() => pushSheet('reset')}>♻️ Очистить все данные</button>
      </div>
    </>
  );
}

function BotSheet({ S }: { S: State }) {
  const day = S.settings.early ? addD(TODAY, 1) : TODAY;
  const list = S.events.filter(e => e.date === day && e.status === 'pending' && ['pay', 'exp', 'debt'].includes(e.kind));
  return (
    <><Head t="Пуш бота · превью" />
      <div className="xs mut b" style={{ marginBottom: 8 }}>Так выглядит сообщение в диалоге с ботом в {S.settings.push}{S.settings.early ? ' (раннее напоминание — за день)' : ''}:</div>
      <div className="tgmsg"><div className="bh"><Mascot mood="happy" size={26} /> Buckru Bot</div>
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
  const [test, setTest] = useState<HapticAttempt[] | null>(null);
  const [debug, setDebug] = useState(false);
  const taps = useRef({ n: 0, last: 0 });
  // Секретная диагностика: 6 тапов по номеру версии (пауза между тапами > 2 c сбрасывает счётчик).
  const tapVersion = () => {
    const now = Date.now();
    taps.current = now - taps.current.last > 2000 ? { n: 1, last: now } : { n: taps.current.n + 1, last: now };
    if (taps.current.n >= 6) { setDebug(true); taps.current = { n: 0, last: 0 }; }
  };
  const env = debug ? getHapticEnv() : null;
  const st = debug ? hapticReport() : null;
  const yn = (b: boolean) => b ? 'да' : 'нет';
  const kindLabel = (k: string) => k === 'light' ? 'impact light' : k === 'medium' ? 'impact medium' : k === 'success' ? 'notification success' : k === 'select' ? 'selection' : k;
  return (
    <><Head t="О приложении" />
      <div className="card" style={{ textAlign: 'center', padding: 22 }}>
        <Mascot mood="happy" size={110} />
        <div className="black" style={{ fontSize: 24, color: 'var(--vio)', marginTop: 8 }}>Buckru</div>
        <div className="sm mut b">доживу до зарплаты · <span onClick={tapVersion} style={{ cursor: 'default', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}>v1.2</span></div>
        <div className="sm" style={{ marginTop: 12, lineHeight: 1.7 }}>Показывает, сколько ты платишь и когда, <br />сколько получаешь и сколько останется. <br />Предупреждает, если деньги заканчиваются раньше зарплаты, <br />и напоминает об оплатах через бота.</div>
        <div className="xs mut" style={{ marginTop: 12 }}>сделано с 💜</div>
      </div>
      {debug && env && st && <>
        <div className="sect">Диагностика</div>
        <div className="card" style={{ fontSize: 12, lineHeight: 1.65 }}>
          <div><span className="mut">platform:</span> <b>{env.platform}</b>{env.mobile ? '' : ' (desktop/web)'}</div>
          <div><span className="mut">version:</span> <b>{env.version}</b> · isVersionAtLeast('6.1'): <b>{yn(env.atLeast61)}</b></div>
          <div><span className="mut">HapticFeedback:</span> <b>{env.hasHapticFeedback ? 'есть' : 'нет'}</b> · impact: {yn(env.hasImpact)} · notification: {yn(env.hasNotification)} · selection: {yn(env.hasSelection)}</div>
          <div><span className="mut">navigator.vibrate:</span> <b>{env.hasVibrate ? 'есть' : 'нет'}</b></div>
          <div><span className="mut">счётчик вызовов haptic():</span> <b>{st.calls}</b> · последний kind: <b>{st.lastKind || '—'}</b></div>
          <div><span className="mut">последний вызов:</span> {st.lastResult}</div>
          <div><span className="mut">последняя ошибка:</span> {st.lastError || 'нет'}</div>
          <button className="btn sec sm" style={{ marginTop: 10 }} onClick={() => setTest(testHaptics())}>📳 Проверить вибрацию</button>
          {test && <div style={{ marginTop: 8 }}>{test.map((r, i) => (
            <div key={i} className="xs" style={{ marginTop: 4, color: r.ok ? '#15803D' : 'var(--mut)' }}>
              <b>{kindLabel(r.kind)}:</b> {r.message}{r.error ? ' · ошибка: ' + r.error : ''}
            </div>
          ))}</div>}
          <div className="xs mut" style={{ marginTop: 10, lineHeight: 1.5 }}>
            Вибрация возможна только на реальном телефоне в Telegram (iOS/Android) с включёнными системными тактильными сигналами. В Telegram Desktop и браузере на ПК мотора нет — вибрации не будет.
          </div>
        </div>
      </>}
    </>
  );
}

function ResetSheet() {
  return (
    <><Head t="Очистить все данные?" />
      <div className="sm b mut" style={{ marginBottom: 12 }}>Счета, операции, долги и настройки будут удалены безвозвратно. Категории и курсы останутся.</div>
      <button className="btn dgr" onClick={() => { reset(); closeAll(); }}>Да, очистить</button>
      <button className="btn sec" style={{ marginTop: 8 }} onClick={closeSheet}>Нет, оставить</button>
    </>
  );
}

/* Онбординг-визард: счета+балансы → доходы с датами → 3–5 платежей. Каждый шаг можно пропустить. */
interface WAcc { key: string; name: string; type: AccountType; cur: Currency; bal: string; }
interface WItem { key: string; name: string; amt: string; cur: Currency; day: string; accKey: string; }

const parseAmt = (v: string) => { const n = parseFloat(v.replace(',', '.').replace(/\s/g, '')); return isFinite(n) && n > 0 ? Math.round(n * 100) : 0; };
const parseBal = (v: string) => { const n = parseFloat(v.replace(',', '.').replace(/\s/g, '')); return isFinite(n) && n >= 0 ? Math.round(n * 100) : 0; };
const parseDay = (v: string) => { const n = parseInt(v, 10); return isFinite(n) ? Math.min(31, Math.max(1, n)) : 1; };

const INC_TPL: [string, number][] = [['Зарплата', 25], ['Аванс', 10], ['Фриланс', 20]];
const PAY_TPL: [string, number][] = [['Аренда', 1], ['Коммуналка', 25], ['Интернет', 15], ['Мобильный', 12], ['Подписки', 28], ['Спортзал', 3], ['Страховка', 10]];
const nk = () => Math.random().toString(36).slice(2, 8);
const accIcon = (t: AccountType) => t === 'goal' ? '🎯' : t === 'card' ? '💳' : '💵';
const CUR_OPTS: [string, string][] = [['BYN', 'BYN'], ['USD', 'USD'], ['RUB', 'RUB']];
const ACC_TYPE_OPTS: [string, string][] = [['card', '💳 Карта'], ['cash', '💵 Наличные'], ['goal', '🎯 Копилка']];

function OnboardSheet({ S }: { S: State }) {
  const hasAcc = S.accounts.some(a => !a.arch && a.type !== 'goal');
  const [step, setStep] = useState(hasAcc ? 2 : 1);
  const [accs, setAccs] = useState<WAcc[]>(() => hasAcc ? [] : [{ key: 'n0', name: 'Карта', type: 'card', cur: 'BYN', bal: '' }]);
  const [incs, setIncs] = useState<WItem[]>([]);
  const [pays, setPays] = useState<WItem[]>([]);

  const optAccs = [
    ...S.accounts.filter(a => !a.arch && a.type !== 'goal').map(a => ({ key: a.id, cur: a.cur, label: (a.icon || '💳') + ' ' + a.name + ' · ' + a.cur + ' · ' + short(a.bal, a.cur, S.settings.privacy) })),
    ...accs.filter(w => w.type !== 'goal' && w.name.trim()).map(w => ({ key: w.key, cur: w.cur, label: accIcon(w.type) + ' ' + w.name.trim() + ' · ' + w.cur })),
  ];
  const defAcc = (cur: Currency) => optAccs.find(o => o.cur === cur)?.key || optAccs[0]?.key || '';

  const setAcc = (key: string, p: Partial<WAcc>) => setAccs(a => a.map(w => w.key === key ? { ...w, ...p } : w));
  const addAcc = () => setAccs(a => [...a, { key: nk(), name: '', type: 'card', cur: 'BYN', bal: '' }]);
  const delAcc = (key: string) => setAccs(a => a.length > 1 ? a.filter(w => w.key !== key) : a);

  const addItem = (kind: 'inc' | 'pay', name = '', day = 1) => {
    const cur: Currency = 'BYN';
    const w: WItem = { key: nk(), name, amt: '', cur, day: String(day), accKey: defAcc(cur) };
    if (kind === 'inc') setIncs(x => [...x, w]); else setPays(x => [...x, w]);
    haptic('light');
  };
  const updItem = (kind: 'inc' | 'pay', key: string, p: Partial<WItem>) => {
    const fn = (arr: WItem[]) => arr.map(w => w.key === key ? { ...w, ...p } : w);
    if (kind === 'inc') setIncs(fn); else setPays(fn);
  };
  const delItem = (kind: 'inc' | 'pay', key: string) => {
    if (kind === 'inc') setIncs(a => a.filter(w => w.key !== key));
    else setPays(a => a.filter(w => w.key !== key));
  };
  const check = (arr: WItem[]): boolean => {
    for (const w of arr) {
      if (!w.name.trim()) { toast('Впиши название'); return false; }
      if (parseAmt(w.amt) <= 0) { toast('Укажи сумму больше нуля'); return false; }
    }
    return true;
  };
  const clean = (arr: WItem[]): OnboardItem[] => arr
    .filter(w => w.name.trim() && parseAmt(w.amt) > 0)
    .map(w => ({ name: w.name.trim(), amt: parseAmt(w.amt), cur: w.cur, day: parseDay(w.day), accKey: w.accKey || defAcc(w.cur) }));

  const finish = (skipPays = false) => {
    if (!hasAcc && !accs.some(w => w.type !== 'goal')) { toast('Нужен хотя бы один счёт для денег: карта или наличные'); setStep(1); return; }
    const payloadAccs: OnboardAccount[] = accs.map(w => ({ key: w.key, name: w.name.trim() || 'Счёт', type: w.type, cur: w.cur, bal: parseBal(w.bal) }));
    finishOnboard(payloadAccs, clean(incs), skipPays ? [] : clean(pays));
    closeAll();
    haptic('success');
    toast('Готово! Бюджет настроен', true);
  };

  const renderItem = (kind: 'inc' | 'pay', w: WItem) => (
    <div className="card" key={w.key} style={{ marginBottom: 8 }}>
      <div className="row">
        <input className="inp" maxLength={200} style={{ flex: 1, width: 'auto', minWidth: 0 }} placeholder={kind === 'inc' ? 'Название дохода' : 'Название платежа'} value={w.name} onChange={e => updItem(kind, w.key, { name: e.target.value })} />
        <button className="icobtn" title="Убрать" onClick={() => delItem(kind, w.key)}>✕</button>
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        <input className="inp" style={{ flex: 1, width: 'auto', minWidth: 0 }} inputMode="decimal" placeholder="Сумма" value={w.amt} onChange={e => updItem(kind, w.key, { amt: e.target.value })} />
        <select className="sel" style={{ width: 82, flex: 'none' }} value={w.cur} onChange={e => { const cur = e.target.value as Currency; updItem(kind, w.key, { cur, accKey: defAcc(cur) || w.accKey }); }}>
          {['BYN', 'USD', 'RUB'].map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        <span className="xs mut b" style={{ whiteSpace: 'nowrap' }}>День месяца</span>
        <input className="inp" type="number" min={1} max={31} style={{ width: 68, flex: 'none' }} value={w.day} onChange={e => updItem(kind, w.key, { day: e.target.value })} />
        <select className="sel" style={{ flex: 1, width: 'auto', minWidth: 0 }} value={w.accKey} onChange={e => updItem(kind, w.key, { accKey: e.target.value })}>
          {optAccs.length ? optAccs.map(o => <option key={o.key} value={o.key}>{o.label}</option>) : <option value="">Счёт не выбран</option>}
        </select>
      </div>
    </div>
  );

  if (step === 1) return (
    <><Head t="Настройка · 1 из 3" />
      <div className="sm mut b" style={{ marginBottom: 10 }}>Добавь счета и остатки на них. Карту, наличные, копилку — можно несколько.</div>
      {accs.map(w => (
        <div className="card" key={w.key} style={{ marginBottom: 8 }}>
          <div className="row">
            <input className="inp" maxLength={200} style={{ flex: 1, width: 'auto', minWidth: 0 }} placeholder="Название: Карта, Наличные…" value={w.name} onChange={e => setAcc(w.key, { name: e.target.value })} />
            {accs.length > 1 && <button className="icobtn" title="Убрать" onClick={() => delAcc(w.key)}>✕</button>}
          </div>
          <div style={{ height: 8 }} />
          <Seg opts={ACC_TYPE_OPTS} val={w.type} on={v => setAcc(w.key, { type: v as AccountType })} />
          <div style={{ height: 8 }} />
          <Seg opts={CUR_OPTS} val={w.cur} on={v => setAcc(w.key, { cur: v as Currency })} />
          <label className="fl">Остаток сейчас ({w.cur})</label>
          <input className="inp" inputMode="decimal" placeholder="0,00" value={w.bal} onChange={e => setAcc(w.key, { bal: e.target.value })} />
        </div>
      ))}
      <button className="btn sec sm" onClick={addAcc}>+ Ещё счёт</button>
      <div style={{ height: 12 }} />
      <button className="btn pri" onClick={() => { if (!accs.some(w => w.type !== 'goal')) { toast('Нужен хотя бы один счёт для денег: карта или наличные'); return; } haptic('light'); setStep(2); }}>Далее → доходы</button>
      <button className="btn sec" style={{ marginTop: 8 }} onClick={() => { closeAll(); toast('Можно настроить позже'); }}>Пропустить настройку</button>
    </>
  );

  if (step === 2) return (
    <><Head t="Настройка · 2 из 3" />
      <div className="sm mut b" style={{ marginBottom: 8 }}>Доходы с датами: зарплата, аванс, фриланс. Это основа прогноза до зарплаты.</div>
      <div className="chips">
        {INC_TPL.map(t => <button key={t[0]} className="chip" onClick={() => addItem('inc', t[0], t[1])}>+ {t[0]}</button>)}
      </div>
      {incs.map(w => renderItem('inc', w))}
      {!incs.length && <div className="empty"><i>💰</i>Пока доходов нет. Добавь хотя бы зарплату — или пропусти шаг.</div>}
      <button className="btn sec sm" onClick={() => addItem('inc')}>+ Добавить доход</button>
      <div style={{ height: 12 }} />
      <button className="btn pri" onClick={() => { if (!check(incs)) return; haptic('light'); setStep(3); }}>Далее → платежи</button>
      <button className="btn sec" style={{ marginTop: 8 }} onClick={() => setStep(3)}>Пропустить шаг</button>
      {!hasAcc && <button className="linkbtn" style={{ marginTop: 10, width: '100%', textAlign: 'center' }} onClick={() => setStep(1)}>← Назад к счетам</button>}
    </>
  );

  return (
    <><Head t="Настройка · 3 из 3" />
      <div className="sm mut b" style={{ marginBottom: 8 }}>Обязательные платежи с датами. Обычно 3–5: аренда, коммуналка, связь, подписки.</div>
      <div className="chips">
        {PAY_TPL.map(t => <button key={t[0]} className="chip" onClick={() => addItem('pay', t[0], t[1])}>+ {t[0]}</button>)}
      </div>
      {pays.map(w => renderItem('pay', w))}
      {!pays.length && <div className="empty"><i>🧾</i>Платежей пока нет. Добавь 3–5 обязательных — или пропусти шаг.</div>}
      <button className="btn sec sm" onClick={() => addItem('pay')}>+ Добавить платёж</button>
      <div style={{ height: 12 }} />
      <button className="btn pri" onClick={() => { if (!check(pays)) return; finish(false); }}>Готово</button>
      <button className="btn sec" style={{ marginTop: 8 }} onClick={() => finish(true)}>Пропустить шаг</button>
      <button className="linkbtn" style={{ marginTop: 10, width: '100%', textAlign: 'center' }} onClick={() => setStep(2)}>← Назад к доходам</button>
    </>
  );
}

export function renderSheet(sheet: Sheet, S: State): React.ReactNode {
  switch (sheet.kind) {
    case 'fab': return <FabSheet S={S} data={sheet.data} />;
    case 'keypad': return <KeypadSheet S={S} data={sheet.data} />;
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
    case 'onboard': return <OnboardSheet S={S} />;
    default: return <Head t="Buckru" />;
  }
}
