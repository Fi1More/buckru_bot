import React, { useState } from 'react';
import { useStore, pushSheet } from '../store';
import type { Currency } from '../types';
import { monthStats, project, fromB, evBase, isAnalyticsIn, isAnalyticsOut, NOWY, NOWM, MON, pad, cat, monthlyRows, worthSeries } from '../lib/finance';
import { money, short, CUR } from '../lib/money';
import { ForecastChart, BarsChart, DonutChart, SparkChart } from '../components/ForecastChart';

export default function Analytics() {
  const S = useStore();
  const [picked, setPicked] = useState<Currency | null>(null);
  const cur = picked ?? S.settings.base;
  const hasData = S.events.some(e => isAnalyticsIn(e) || isAnalyticsOut(e));
  const hasAcc = S.accounts.some(a => !a.arch && a.type !== 'goal');
  if (!hasData) {
    return (
      <div>
        <h1 className="pg fu">Аналитика<small>чтобы не сесть в лужу — цифры, а не гадание</small></h1>
        <div className="card fu" style={{ textAlign: 'center', padding: '24px 16px' }}>
          <div style={{ fontSize: 40, marginBottom: 6 }}>📊</div>
          <div className="b" style={{ fontSize: 15 }}>Пока нечего считать</div>
          <div className="sm mut" style={{ marginTop: 6, lineHeight: 1.6 }}>Аналитика появится после первых доходов и расходов. Никаких выдуманных цифр — только твои операции.</div>
          {!hasAcc && <button className="btn pri" style={{ marginTop: 14 }} onClick={() => pushSheet('onboard')}>🚀 Настроить за минуту</button>}
          <button className={'btn ' + (hasAcc ? 'pri' : 'sec')} style={{ marginTop: 8 }} onClick={() => pushSheet('fab')}>+ Добавить операцию</button>
        </div>
      </div>
    );
  }
  const st = monthStats(S), pr = project(S, 90, 600);
  const rows = monthlyRows(S);
  const bars = rows.map(r => ({ m: r.m, inc: r.inc, out: r.out + r.env }));
  const worths = worthSeries(S, rows, st.worth);
  type DonutPart = { name: string; icon: string; color: string; v: number; plan?: 'plan' | 'part' };
  const byCat: Record<string, number> = {};
  S.events.filter(e => e.date.startsWith(NOWY + '-' + pad(NOWM + 1)) && isAnalyticsOut(e) && e.status !== 'skipped').forEach(e => { byCat[e.cat] = (byCat[e.cat] || 0) + evBase(S, e); });
  const allParts: DonutPart[] = [];
  Object.keys(byCat).filter(id => byCat[id] > 0).forEach(id => {
    const c = cat(S, id);
    allParts.push({ name: c.name, icon: c.icon, color: c.color, v: byCat[id] });
  });
  // Конверты показываем планом только для категорий без фактических трат в этом месяце.
  S.cats.filter(c => c.env > 0 && !c.arch && !(byCat[c.id] > 0)).forEach(c => {
    allParts.push({ name: c.name, icon: c.icon, color: c.color, v: c.env, plan: 'plan' });
  });
  allParts.sort((a, b) => b.v - a.v);
  const parts = allParts.slice(0, 8);
  const tail = allParts.slice(8);
  if (tail.length) {
    const tailHasPlan = tail.some(p => p.plan === 'plan');
    const tailAllPlan = tail.every(p => p.plan === 'plan');
    parts.push({
      name: 'Другое', icon: '📦', color: '#94A3B8',
      v: tail.reduce((s, p) => s + p.v, 0),
      plan: tailAllPlan ? 'plan' : tailHasPlan ? 'part' : undefined,
    });
  }
  const cv = (c: number) => fromB(S, c, cur);
  const M = ({ l, v, s, tone }: { l: string; v: string; s: string; tone: string }) => (
    <div className="metric fu"><div className="l">{l}</div><div className="v" style={{ color: tone }}>{v}</div><div className="s">{s}</div></div>
  );
  return (
    <div>
      <h1 className="pg fu">Аналитика<small>чтобы не сесть в лужу — цифры, а не гадание</small></h1>
      <div className="chips fu">{(['BYN','USD','RUB'] as Currency[]).map(c => <button key={c} className={'chip' + (cur === c ? ' on' : '')} onClick={() => setPicked(c)}>{CUR[c]} {c}</button>)}</div>
      <div className="grid2" style={{ gap: 8 }}>
        <M l="Нагрузка" v={st.load + '%'} s="обязательства / доход" tone={st.load > 60 ? '#EF4444' : st.load > 45 ? '#F59E0B' : '#16A34A'} />
        <M l="Норма сбережений" v={st.save + '%'} s="остаётся после всего" tone={st.save < 10 ? '#EF4444' : '#16A34A'} />
        <M l="Запас хода" v={st.runway >= 999 ? '∞' : st.runway + ' дн'} s="проживёшь без дохода" tone="#7C3AED" />
        <M l="Ликвидность" v={st.liq + '×'} s="активы / мес. обязательства" tone="#3B82F6" />
      </div>
      <div className="sect fu">Доходы vs обязательства · 6 мес</div>
      <div className="card fu"><BarsChart rows={bars} /><div className="row sm mut" style={{ marginTop: 6 }}>
        <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 9, background: '#7C3AED', marginRight: 4 }} />доходы</span>
        <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 9, background: '#D8B4FE', marginRight: 4 }} />обязательства</span>
        <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 9, background: '#16A34A', marginRight: 4 }} />свободные</span>
      </div></div>
      <div className="sect fu">Куда уходит зарплата · {MON[NOWM]}</div>
      <div className="card fu">
        {parts.length ? (() => { const partsCur = parts.map(p => ({ ...p, v: cv(p.v) })); return <div className="row" style={{ alignItems: 'flex-start', gap: 14 }}>
          <DonutChart parts={partsCur} privacy={S.settings.privacy} cur={cur} />
          <div className="legend" style={{ flex: 1 }}>{partsCur.map((p, i) => <span className="lg" key={p.name + ':' + i}><i style={{ background: p.color }} />{p.icon} {p.name} · {short(p.v, cur, S.settings.privacy)}{p.plan === 'plan' ? ' · план' : p.plan === 'part' ? ' · вкл. план' : ''}</span>)}</div>
        </div>; })() : <div className="empty"><i>🫙</i>Расходов в этом месяце пока нет.</div>}
      </div>
      <div className="sect fu">Прогноз · 90 дней</div>
      <div className="card fu"><ForecastChart S={S} pr={pr} cur={cur} />
        <div className="grid2" style={{ marginTop: 8 }}>
          <div className="metric"><div className="l">P(ниже подушки)</div><div className="v" style={{ color: pr.gap > 30 ? '#EF4444' : '#F59E0B' }}>{pr.gap}%</div><div className="s">600 сценариев</div></div>
          <div className="metric"><div className="l">P(ниже нуля)</div><div className="v" style={{ color: pr.zero > 10 ? '#EF4444' : '#16A34A' }}>{pr.zero}%</div><div className="s">разброс расходов ±{S.settings.spread}%</div></div>
        </div>
      </div>
      <div className="sect fu">Чистые активы · активы − кредиты</div>
      <div className="card fu"><div className="black" style={{ fontSize: 22, color: '#16A34A' }}>{money(cv(st.worth), cur, S.settings.privacy)}</div><SparkChart vals={worths} /><div className="xs mut">включая копилки и остаток основного долга по кредитам</div></div>
    </div>
  );
}
