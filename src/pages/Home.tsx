import React from 'react';
import { useStore, pushSheet, setTab, loadDemo } from '../store';
import { monthStats, project, liquid, goalsSum, conv, toBase, MON, NOWM, NOWY, pISO, MONS, creditsBodyByCur, creditsRemainingByCur } from '../lib/finance';
import { money, short, shortTotals } from '../lib/money';
import Mascot from '../components/Mascot';
import { ForecastChart } from '../components/ForecastChart';
import EvRow from '../components/EvRow';

function StartHome({ S }: { S: ReturnType<typeof useStore> }) {
  const anim = (i: number, extra: React.CSSProperties = {}): React.CSSProperties => ({ ['--i' as any]: i, ...extra });
  return (
    <div>
      <h1 className="pg fu">{MON[NOWM][0].toUpperCase() + MON[NOWM].slice(1)} {NOWY}<small>доживу до зарплаты — научно</small></h1>
      <div className="hero fu" style={anim(1)}>
        <div className="lbl">Добро пожаловать в Buckru</div>
        <div className="val" style={{ fontSize: 'clamp(18px, 5.6vw, 24px)' }}>Начнём с одного счёта</div>
        <div className="sub">Добавь карту, наличные или копилку — остальное посчитаем сами.</div>
        <div className="masc"><Mascot mood="happy" size={74} /></div>
      </div>
      <div className="card fu" style={anim(3, { marginTop: 12 })}>
        <div className="b" style={{ fontSize: 15, marginBottom: 6 }}>Что умеет Buckru</div>
        <div className="sm" style={{ lineHeight: 1.75, color: 'var(--ink)' }}>
          🔁 Хранит обязательные платежи и доходы по расписанию<br />
          📅 Показывает, сколько останется до зарплаты и когда<br />
          ⚠️ Предупреждает, если деньги кончаются раньше зарплаты<br />
          🔔 Напоминает об оплате через Telegram-бота
        </div>
      </div>
      <button className="btn pri fu" style={anim(5, { marginTop: 14 })} onClick={() => pushSheet('onboard')}>🚀 Настроить за минуту</button>
      <button className="btn sec fu" style={anim(6, { marginTop: 8 })} onClick={() => pushSheet('accForm', { id: null })}>+ Добавить один счёт</button>
      <div className="fu" style={anim(7, { marginTop: 12, textAlign: 'center' })}>
        <button className="linkbtn" onClick={loadDemo}>🎬 Посмотреть на демо-примере</button>
        <div className="xs mut" style={{ marginTop: 6 }}>Мастер: счета и остатки → доходы с датами → 3–5 платежей. Любой шаг можно пропустить.</div>
      </div>
    </div>
  );
}

function HomeNoPlan({ S }: { S: ReturnType<typeof useStore> }) {
  return (
    <div>
      <h1 className="pg fu">{MON[NOWM][0].toUpperCase() + MON[NOWM].slice(1)} {NOWY}<small>доживу до зарплаты — научно</small></h1>
      <div className="hero fu">
        <div className="lbl">На счетах сейчас</div>
        <div className="val">{money(toBase(S, liquid(S)), S.settings.base, S.settings.privacy)}</div>
        <div className="sub">прогноз появится после первых доходов и платежей</div>
        <div className="masc"><Mascot mood="happy" size={74} /></div>
      </div>
      <div className="card fu" style={{ marginTop: 12 }}>
        <div className="b" style={{ fontSize: 15, marginBottom: 6 }}>Что дальше?</div>
        <div className="sm mut" style={{ lineHeight: 1.65 }}>Добавь доходы с датами и обязательные платежи — Buckru посчитает, сколько останется до зарплаты и когда.</div>
        <button className="btn pri" style={{ marginTop: 12 }} onClick={() => pushSheet('onboard')}>🚀 Настроить доходы и платежи</button>
        <button className="btn sec" style={{ marginTop: 8 }} onClick={() => pushSheet('fab')}>+ Добавить операцию</button>
      </div>
      <div className="xs mut fu" style={{ marginTop: 10, textAlign: 'center' }}>Пока нет операций — поэтому нет и прогноза. Никаких выдуманных цифр.</div>
    </div>
  );
}

export default function Home() {
  const S = useStore();
  if (!S.accounts.some(a => !a.arch && a.type !== 'goal')) return <StartHome S={S} />;
  if (!S.events.length && !S.sch.length && !S.credits.length) return <HomeNoPlan S={S} />;
  const st = monthStats(S), pr = project(S, 45);
  const buf = S.settings.buffer, base = S.settings.base;
  const gapNow = pr.minVal < 0 || pr.minVal < buf;
  const mood = pr.minVal < 0 ? 'broke' : (buf > 0 && pr.minVal < buf) ? 'worried' : 'happy';
  // Просроченные pending-платежи важнее будущих: показываем их первыми (дата меньше TODAY).
  const upcoming = S.events.filter(e => e.status === 'pending' && ['pay','exp'].includes(e.kind)).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0).slice(0, 5);
  const goals = S.accounts.filter(a => a.type === 'goal' && !a.arch);
  const creditBodyTotals = creditsBodyByCur(S);
  const creditRemTotals = creditsRemainingByCur(S);
  const creditTotalsMulti = creditBodyTotals.length > 1;
  return (
    <div>
      <h1 className="pg fu">{MON[NOWM][0].toUpperCase() + MON[NOWM].slice(1)} {NOWY}<small>доживу до зарплаты — научно</small></h1>
      <div className="hero fu" style={{ '--i': 1 } as React.CSSProperties}>
        <div className="lbl">Свободные деньги после всех платежей</div>
        <div className="val">{money(toBase(S, st.free), base, S.settings.privacy)}</div>
        <div className="sub">на счетах сейчас {short(toBase(S, liquid(S)), base, S.settings.privacy)} · цели {short(toBase(S, goalsSum(S)), base, S.settings.privacy)}</div>
        <div className="masc"><Mascot mood={mood} size={74} /></div>
      </div>
      {gapNow
        ? <div className="alert fu" style={{ '--i': 3 } as React.CSSProperties}>⚠️ <div>Кассовый разрыв: {pISO(pr.minDate).getDate()} {MONS[pISO(pr.minDate).getMonth()]} прогноз {short(toBase(S, pr.minVal), base, S.settings.privacy)} — {buf > 0 ? 'ниже подушки ' + short(toBase(S, buf), base, S.settings.privacy) : 'баланс уходит в минус'}.<div className="xs" style={{ fontWeight: 700, marginTop: 2 }}>{buf > 0 ? 'Вероятность просесть ниже подушки: ' + pr.gap + '% · ниже нуля: ' + pr.zero + '%' : 'Вероятность уйти в минус: ' + pr.zero + '%'}</div></div></div>
        : <div className="alert ok fu" style={{ '--i': 3 } as React.CSSProperties}>✅ <div>До зарплаты дотягиваем. Минимум {short(toBase(S, pr.minVal), base, S.settings.privacy)} {pISO(pr.minDate).getDate()} {MONS[pISO(pr.minDate).getMonth()]} — {buf > 0 ? 'подушка цела, лужа отменяется' : 'денег хватает'}.</div></div>}
      <div className="sect fu" style={{ '--i': 4 } as React.CSSProperties}>Прогноз баланса · 45 дней<span className="sp" /><span className="pill pur">P10–P90</span></div>
      <div className="card fu" style={{ '--i': 5 } as React.CSSProperties}>
        <ForecastChart S={S} pr={pr} />
        <div className="row sm mut" style={{ marginTop: 6 }}>
          <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 9, background: '#7C3AED', marginRight: 4 }} />медиана</span>
          <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 9, background: '#F59E0B', marginRight: 4 }} />подушка</span>
          <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 9, background: '#16A34A', marginRight: 4 }} />доход</span>
          <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 9, background: '#EF4444', marginRight: 4 }} />платёж</span>
        </div>
      </div>
      <div className="sect fu" style={{ '--i': 6 } as React.CSSProperties}>Ближайшие платежи<span className="sp" /><button className="linkbtn" onClick={() => setTab('pay')}>все →</button></div>
      <div className="card fu" style={{ '--i': 7 } as React.CSSProperties}>
        {upcoming.length ? upcoming.map(e => <EvRow key={e.id} S={S} e={e} withBtn onOpen={id => pushSheet('pay', { id })} />) : <div className="empty"><i>🎉</i>Всё оплачено. Подозрительно спокойно.</div>}
      </div>
      {S.credits.length > 0 && <>
        <div className="sect fu" style={{ '--i': 8 } as React.CSSProperties}>Кредиты<span className="sp" /><button className="linkbtn" onClick={() => pushSheet('credits')}>подробнее →</button></div>
        <div className="grid2 fu" style={{ '--i': 9 } as React.CSSProperties}>
          <div className="card"><div className="sm mut b">Остаток основного долга</div><div className="black" style={{ fontSize: creditTotalsMulti ? 14 : 18, color: '#7C3AED' }}>{shortTotals(creditBodyTotals, S.settings.privacy)}</div></div>
          <div className="card"><div className="sm mut b">К выплате по графику</div><div className="black" style={{ fontSize: creditTotalsMulti ? 14 : 18, color: '#EF4444' }}>{shortTotals(creditRemTotals, S.settings.privacy)}</div></div>
        </div>
      </>}
      {goals.length > 0 && <>
        <div className="sect fu" style={{ '--i': 10 } as React.CSSProperties}>Копилки<span className="sp" /><button className="linkbtn" onClick={() => pushSheet('goals')}>все →</button></div>
        <div className="fu" style={{ '--i': 11 } as React.CSSProperties}>
          {goals.map(g => {
            const p = Math.min(100, Math.round(g.bal / (g.target || 1) * 100));
            const balBase = Math.round(conv(S, g.bal, g.cur, base));
            const targetBase = Math.round(conv(S, g.target || 0, g.cur, base));
            return (
              <div className="card" key={g.id} style={{ marginBottom: 8, cursor: 'pointer' }} onClick={() => pushSheet('goal', { id: g.id })}>
                <div className="row"><div className="catic" style={{ background: '#F1E8FE' }}>{g.icon}</div><div style={{ flex: 1 }}><div className="b">{g.name}</div><div className="xs mut">{money(balBase, base, S.settings.privacy)} из {money(targetBase, base, S.settings.privacy)}</div></div><div className="black" style={{ color: 'var(--vio)' }}>{p}%</div></div>
                <div className="prog" style={{ marginTop: 10 }}><i style={{ width: p + '%' }} /></div>
              </div>
            );
          })}
        </div>
      </>}
    </div>
  );
}
