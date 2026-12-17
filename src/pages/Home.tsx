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
              <div className="row"><div className="catic" style={{ background: '#F1E8FE' }}>{g.icon}</div><div style={{ flex: 1 }}><div className="b">{g.name}</div><div className="xs mut">{money(g.bal, g.cur, S.settings.privacy)} из {money(g.target || 0, g.cur, S.settings.privacy)}</div></div><div className="black" style={{ color: 'var(--vio)' }}>{p}%</div></div>
              <div className="prog" style={{ marginTop: 10 }}><i style={{ width: p + '%' }} /></div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
