import { useMemo } from 'react';
import { useApp } from '../store/app';
import { forecast, isOverdue } from '../lib/finance';
import { fmtMoney } from '../lib/money';
import Mascot from '../components/Mascot';
import ForecastChart from '../components/ForecastChart';
import { CheckIcon } from '../components/icons';

const DAY_FMT = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export default function Home() {
  const snap = useApp((s) => s.snapshot);
  const setEvents = useApp((s) => s.setEvents);
  const hide = snap.settings.privacy;
  const base = snap.settings.base_currency;

  const fc = useMemo(() => forecast(snap, 45), [snap]);
  const upcoming = useMemo(
    () =>
      snap.events
        .filter((e) => e.status === 'pending' && (e.kind === 'payment' || e.kind === 'oneoff_exp'))
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 5),
    [snap.events],
  );
  const goals = snap.accounts.filter((a) => a.type === 'goal' && !a.archived);
  const debtsOwe = snap.debts.filter((d) => d.direction === 'owe' && d.remaining > 0);
  const debtsOwed = snap.debts.filter((d) => d.direction === 'owed' && d.remaining > 0);

  const gap = fc.probNegative > 0.2 || fc.minMedian < 0;
  const mood: 'happy' | 'worried' | 'broke' = fc.minMedian < 0 ? 'broke' : gap ? 'worried' : 'happy';

  const markPaid = (id: string) => {
    const acc = snap.accounts.find((a) => a.id === (snap.events.find((e) => e.id === id)?.account_id ?? ''));
    const ev = snap.events.find((e) => e.id === id);
    if (!ev || !acc) return;
    setEvents(
      snap.events.map((e) =>
        e.id === id
          ? { ...e, status: 'paid' as const, paid_at: new Date().toISOString(), updated_at: new Date().toISOString() }
          : e,
      ),
    );
    useApp.setState((s) => ({
      snapshot: {
        ...s.snapshot,
        accounts: s.snapshot.accounts.map((a) =>
          a.id === acc.id ? { ...a, balance: a.balance - Math.round(ev.amount * (ev.currency === 'BYN' ? 1 : (snap.rates.find((r) => r.currency === ev.currency)?.rate_to_byn ?? 1))) } : a,
        ),
      },
    }));
  };

  return (
    <div className="px-4 pt-1 space-y-4 stagger">
      {/* ── Hero ── */}
      <section
        className="relative overflow-hidden rounded-card p-5 text-white shadow-pop"
        style={{ backgroundImage: 'linear-gradient(135deg,#A855F7 0%,#7C3AED 55%,#6D28D9 100%)' }}
      >
        <div className="absolute -right-6 -top-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -left-8 bottom-0 h-28 w-28 rounded-full bg-primary-magenta/30 blur-2xl" />
        <div className="relative flex items-center justify-between">
          <div>
            <p className="text-[13px] font-bold uppercase tracking-wide text-white/75">Свободные деньги</p>
            <p className="mt-1 text-[34px] leading-none font-black tabular-nums">
              {fmtMoney(fc.freeMoney, 'BYN', { hide })}
            </p>
            <p className="mt-2 text-[13px] font-semibold text-white/80">
              на счетах сейчас {fmtMoney(fc.liquidTotal, 'BYN', { hide })}
              {base !== 'BYN' && ' · BYN'}
            </p>
          </div>
          <Mascot mood={mood} size={84} />
        </div>
      </section>

      {/* ── Алерт-баннер ── */}
      {gap ? (
        <section className="card !bg-bad/5 border border-bad/25 animate-riseIn">
          <div className="flex items-start gap-3">
            <span className="text-2xl">{fc.minMedian < 0 ? '🚨' : '⚠️'}</span>
            <div>
              <p className="font-extrabold text-bad">
                {fc.minMedian < 0 ? 'Кассовый разрыв до зарплаты' : 'Тонко уходим в плюс'}
              </p>
              <p className="mt-0.5 text-[13px] font-semibold text-ink/75">
                {fc.minDay && <>Минимум прогноза — <b>{fmtMoney(fc.minMedian, 'BYN', { hide })}</b> {DAY_FMT.format(parse(fc.minDay.date))}.</>}{' '}
                Вероятность уйти в минус — <b>{Math.round(fc.probNegative * 100)}%</b>, ниже подушки — <b>{Math.round(fc.probBelowBuffer * 100)}%</b>.
              </p>
            </div>
          </div>
        </section>
      ) : (
        <section className="card !bg-ok/5 border border-ok/25">
          <p className="font-extrabold text-ok">✅ Дотягиваем до зарплаты с запасом</p>
        </section>
      )}

      {/* ── График прогноза ── */}
      <section className="card">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-extrabold">Прогноз на 45 дней</h3>
          <span className="rounded-pill bg-line px-2.5 py-1 text-[11px] font-bold text-muted">P10–P90</span>
        </div>
        <ForecastChart points={fc.points} buffer={snap.settings.safety_buffer} today={snap.today} hide={hide} />
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-bold text-muted">
          <span className="flex items-center gap-1"><i className="h-0.5 w-4 rounded bg-primary inline-block" /> медиана</span>
          <span className="flex items-center gap-1"><i className="h-2 w-4 rounded bg-primary/20 inline-block" /> коридор</span>
          <span className="flex items-center gap-1"><i className="h-0.5 w-4 rounded border-t-2 border-dashed border-warn inline-block" /> подушка</span>
        </div>
      </section>

      {/* ── Ближайшие платежи ── */}
      <section className="card">
        <div className="mb-1 flex items-center justify-between">
          <h3 className="font-extrabold">Ближайшие платежи</h3>
          <button className="text-[12px] font-bold text-primary" onClick={() => useApp.getState().setTab('payments')}>
            все →
          </button>
        </div>
        {upcoming.length === 0 && <p className="py-4 text-center text-sm text-muted">Оплатили всё 🎉</p>}
        <ul className="divide-y divide-line">
          {upcoming.map((e) => {
            const overdue = isOverdue(e.status, e.date, snap.today);
            const cat = snap.categories.find((c) => c.id === e.category_id);
            return (
              <li key={e.id} className="flex items-center gap-3 py-2.5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-lg" style={{ background: (cat?.color ?? '#7C3AED') + '1A' }}>
                  {cat?.icon ?? '💸'}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-[14px]">{e.name}</p>
                  <p className={`text-[12px] font-semibold ${overdue ? 'text-bad' : 'text-muted'}`}>
                    {overdue ? 'просрочен · ' : ''}{DAY_FMT.format(parse(e.date))}
                  </p>
                </div>
                <span className="font-extrabold tabular-nums text-[14px]">{fmtMoney(e.amount, e.currency, { hide })}</span>
                <button
                  aria-label={`Оплатить ${e.name}`}
                  onClick={() => markPaid(e.id)}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ok/10 text-ok transition-transform active:scale-90 hover:bg-ok/20"
                >
                  <CheckIcon size={18} />
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {/* ── Долги ── */}
      {(debtsOwe.length > 0 || debtsOwed.length > 0) && (
        <section className="card">
          <h3 className="mb-2 font-extrabold">Долги</h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-btn bg-info/10 p-3">
              <p className="text-[11px] font-bold uppercase text-info/80">Мне должны</p>
              <p className="mt-0.5 text-lg font-black tabular-nums text-info">
                {fmtMoney(debtsOwed.reduce((s, d) => s + d.remaining, 0), debtsOwed[0]?.currency ?? 'BYN', { hide }) || '0'}
              </p>
              <p className="text-[11px] font-semibold text-muted">{debtsOwed.map((d) => d.person).join(', ') || '—'}</p>
            </div>
            <div className="rounded-btn bg-warn/10 p-3">
              <p className="text-[11px] font-bold uppercase text-warn/90">Я должен</p>
              <p className="mt-0.5 text-lg font-black tabular-nums text-warn">
                {fmtMoney(debtsOwe.reduce((s, d) => s + d.remaining, 0), debtsOwe[0]?.currency ?? 'BYN', { hide }) || '0'}
              </p>
              <p className="text-[11px] font-semibold text-muted">{debtsOwe.map((d) => d.person).join(', ') || '—'}</p>
            </div>
          </div>
        </section>
      )}

      {/* ── Копилки ── */}
      {goals.length > 0 && (
        <section className="card">
          <h3 className="mb-2 font-extrabold">Копилки</h3>
          <div className="space-y-3">
            {goals.map((g) => {
              const pct = g.target ? Math.min(100, Math.round((g.balance / g.target) * 100)) : 0;
              return (
                <div key={g.id} className="rounded-btn border border-line p-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-bold text-[14px]">
                      <span className="text-lg">{g.icon}</span> {g.name}
                    </span>
                    <span className="text-[13px] font-extrabold tabular-nums text-primary">{pct}%</span>
                  </div>
                  <div className="mt-2 h-2.5 overflow-hidden rounded-pill bg-line">
                    <div className="h-full rounded-pill bg-hero transition-all" style={{ width: `${pct}%`, backgroundImage: 'linear-gradient(90deg,#A855F7,#6D28D9)' }} />
                  </div>
                  <p className="mt-1.5 text-[12px] font-semibold text-muted tabular-nums">
                    {fmtMoney(g.balance, g.currency, { hide })} из {fmtMoney(g.target ?? 0, g.currency, { hide })}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
