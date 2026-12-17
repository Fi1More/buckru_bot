import React, { useState } from 'react';
import { useStore } from '../store';
import type { Currency } from '../types';
import { monthStats, project, fromB, evBase, isOut, NOWY, NOWM, MON, pad, cat } from '../lib/finance';
import { money, short, CUR } from '../lib/money';
import { ForecastChart, BarsChart, DonutChart, SparkChart } from '../components/ForecastChart';

export default function Analytics() {
  const S = useStore();
  const [cur, setCur] = useState<Currency>('BYN');
  const st = monthStats(S), pr = project(S, 90, 600);
  const rows = [...S.hist.map(h => ({ m: h.m, inc: h.inc, out: h.out + h.env })), { m: NOWY + '-' + pad(NOWM + 1), inc: st.inc, out: st.pay + st.env }];
  const byCat: Record<string, number> = {};
  S.events.filter(e => e.date.startsWith(NOWY + '-' + pad(NOWM + 1)) && isOut(e) && e.status !== 'skipped').forEach(e => { byCat[e.cat] = (byCat[e.cat] || 0) + evBase(S, e); });
  S.cats.filter(c => c.env > 0 && !c.arch).forEach(c => { byCat[c.id] = (byCat[c.id] || 0) + c.env; });
  const parts = Object.keys(byCat).map(id => ({ name: cat(S, id).name, icon: cat(S, id).icon, color: cat(S, id).color, v: byCat[id] })).sort((a, b) => b.v - a.v).slice(0, 8);
  const cv = (c: number) => fromB(S, c, cur);
  const worths = [...S.hist.map(h => h.worth), st.worth];
  const M = ({ l, v, s, tone }: { l: string; v: string; s: string; tone: string }) => (
    <div className="metric fu"><div className="l">{l}</div><div className="v" style={{ color: tone }}>{v}</div><div className="s">{s}</div></div>
  );
  return (
    <div>
      <h1 className="pg fu">Аналитика<small>чтобы не сесть в лужу — цифры, а не гадание</small></h1>
      <div className="chips fu">{(['BYN','USD','RUB'] as Currency[]).map(c => <button key={c} className={'chip' + (cur === c ? ' on' : '')} onClick={() => setCur(c)}>{CUR[c]} {c}</button>)}</div>
      <div className="grid2" style={{ gap: 8 }}>
        <M l="Нагрузка" v={st.load + '%'} s="обязательства / доход" tone={st.load > 60 ? '#EF4444' : st.load > 45 ? '#F59E0B' : '#16A34A'} />
        <M l="Savings rate" v={st.save + '%'} s="остаётся после всего" tone={st.save < 10 ? '#EF4444' : '#16A34A'} />
        <M l="Runway" v={st.runway + ' дн'} s="проживёшь без дохода" tone="#7C3AED" />
        <M l="Ликвидность" v={st.liq + '×'} s="активы / мес. обязательства" tone="#3B82F6" />
      </div>
      <div className="sect fu">Доходы vs обязательства · 6 мес</div>
      <div className="card fu"><BarsChart rows={rows} /><div className="row sm mut" style={{ marginTop: 6 }}><span>🟣 доходы</span><span>🪻 обязательства</span><span>🟢 свободные</span></div></div>
      <div className="sect fu">Куда уходит зарплата · {MON[NOWM]}</div>
      <div className="card fu"><div className="row" style={{ alignItems: 'flex-start', gap: 14 }}>
        <DonutChart parts={parts} privacy={S.settings.privacy} />
        <div className="legend" style={{ flex: 1 }}>{parts.map(p => <span className="lg" key={p.name}><i style={{ background: p.color }} />{p.icon} {p.name} · {short(cv(p.v), cur, S.settings.privacy)}</span>)}</div>
      </div></div>
      <div className="sect fu">Прогноз · 90 дней</div>
      <div className="card fu"><ForecastChart S={S} pr={pr} />
        <div className="grid2" style={{ marginTop: 8 }}>
          <div className="metric"><div className="l">P(ниже подушки)</div><div className="v" style={{ color: pr.gap > 30 ? '#EF4444' : '#F59E0B' }}>{pr.gap}%</div><div className="s">600 сценариев</div></div>
          <div className="metric"><div className="l">P(ниже нуля)</div><div className="v" style={{ color: pr.zero > 10 ? '#EF4444' : '#16A34A' }}>{pr.zero}%</div><div className="s">разброс расходов ±{S.settings.spread}%</div></div>
        </div>
      </div>
      <div className="sect fu">Net worth · активы − долги</div>
      <div className="card fu"><div className="black" style={{ fontSize: 22, color: '#16A34A' }}>{money(cv(st.worth), cur, S.settings.privacy)}</div><SparkChart vals={worths} /><div className="xs mut">включая копилки и долги к возврату</div></div>
    </div>
  );
}
