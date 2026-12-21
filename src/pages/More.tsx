import React from 'react';
import { useStore, pushSheet, exportCsv } from '../store';
import { owedSum, oweSum, fromB } from '../lib/finance';
import { short } from '../lib/money';
import Mascot from '../components/Mascot';

export default function More() {
  const S = useStore();
  const tgUser = (typeof window !== 'undefined' ? (window as any)?.Telegram?.WebApp?.initDataUnsafe?.user : null) || null;
  const profName = tgUser ? ([tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ') || tgUser.username || 'Профиль') : 'Мой профиль';
  const profSub = tgUser?.username ? '@' + tgUser.username : 'личная бухгалтерия без бухгалтерии';
  const profInitial = tgUser ? ((tgUser.first_name || tgUser.username || 'B')[0] || 'B').toUpperCase() : 'B';
  const Mi = ({ a, ic, bg, t, s, onClick }: { a?: string; ic: string; bg: string; t: string; s?: string; onClick?: () => void }) => (
    <div className="mi fu" onClick={onClick || (() => a && pushSheet(a))}>
      <div className="ic" style={{ background: bg }}>{ic}</div>
      <div className="t">{t}{s && <div className="xs mut">{s}</div>}</div>
      <div className="ch">›</div>
    </div>
  );
  return (
    <div>
      <h1 className="pg fu">Ещё<small>справочники, настройки и данные</small></h1>
      <div className="card fu row" style={{ marginBottom: 12 }}>
        <div className="catic" style={{ background: 'linear-gradient(135deg,#A855F7,#7C3AED)', color: '#fff', fontWeight: 900 }}>{profInitial}</div>
        <div><div className="black">{profName}</div><div className="xs mut">{profSub}</div></div>
        <div className="sp" /><Mascot mood="happy" size={44} />
      </div>
      <div className="menu">
        <Mi a="accs" ic="💳" bg="#F1E8FE" t="Счета" s={S.accounts.filter(a => !a.arch).length + ' активных'} />
        <Mi a="goals" ic="🎯" bg="#FCE7F3" t="Копилки" s={S.accounts.filter(a => a.type === 'goal' && !a.arch).length + ' цели'} />
        <Mi a="cats" ic="🗂️" bg="#DBEAFE" t="Категории" s="справочник расходов и доходов" />
        <Mi a="debts" ic="🤝" bg="#FEF3C7" t="Долги" s={'мне должны ' + short(Math.round(fromB(S, owedSum(S), S.settings.base)), S.settings.base, S.settings.privacy) + ' · я должен ' + short(Math.round(fromB(S, oweSum(S), S.settings.base)), S.settings.base, S.settings.privacy)} />
        <Mi a="rates" ic="💱" bg="#DCFCE7" t="Курсы валют" s={'USD ' + S.rates.USD.toFixed(3) + ' · RUB ' + S.rates.RUB.toFixed(4)} />
        <Mi a="settings" ic="⚙️" bg="#EDE9FE" t="Настройки" s="пуши, подушка, модель, вид" />
        <Mi ic="📤" bg="#E0F2FE" t="Экспорт CSV" s="выгрузить операции" onClick={exportCsv} />
        <Mi a="about" ic="👾" bg="#F1F0F5" t="О приложении" s="Buckru v1.2" />
      </div>
    </div>
  );
}
