import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { useStore, setTab, setSetting, closeSheet, pushSheet, undo } from '../store';
import { short } from '../lib/money';
import Mascot from './Mascot';
import TabButton from './TabButton';
import BottomSheet from './BottomSheet';
import { IHome, ICal, IChart, IMore, IEye, IEyeOff, ISound, IMute } from './icons';
import { renderSheet } from '../sheets';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const S = useStore();
  const top = S.sheets[S.sheets.length - 1];
  const mainRef = useRef<HTMLElement>(null);
  // При смене вкладки — всегда к началу экрана (общий main для всех вкладок).
  // useLayoutEffect — сброс до отрисовки, без кадра со старым scrollTop.
  useLayoutEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [S.tab]);
  // Telegram BackButton: закрывает верхнюю шторку.
  useEffect(() => {
    const bb = (window as any)?.Telegram?.WebApp?.BackButton;
    if (!bb) return;
    const onClick = () => { closeSheet(); };
    if (top) bb.show?.(); else bb.hide?.();
    bb.onClick?.(onClick);
    return () => { bb.offClick?.(onClick); };
  }, [!!top]);
  return (
    <div id="app">
      <header id="top">
        <div className="logo"><Mascot mood="happy" size={30} /><span>Buck<b>ru</b></span></div>
        <div className="sp" />
        {!navigator.onLine && <div id="offdot" className="on">⚡ офлайн{S.queue ? ' · ' + S.queue : ''}</div>}
        <button className="icobtn" title="звук" onClick={() => setSetting('sound', !S.settings.sound)}>{S.settings.sound ? <ISound size={17} /> : <IMute size={17} />}</button>
        <button className="icobtn" title="скрыть суммы" onClick={() => setSetting('privacy', !S.settings.privacy)}>{S.settings.privacy ? <IEyeOff size={17} /> : <IEye size={17} />}</button>
      </header>
      <main id="main" ref={mainRef}>{children}</main>
      <nav className="tabbar">
        <TabButton on={S.tab === 'home'} label="Главная" onClick={() => setTab('home')}><IHome /></TabButton>
        <TabButton on={S.tab === 'pay'} label="Платежи" onClick={() => setTab('pay')}><ICal /></TabButton>
        <button className="fab" onClick={() => pushSheet('fab')}>+</button>
        <TabButton on={S.tab === 'ana'} label="Аналитика" onClick={() => setTab('ana')}><IChart /></TabButton>
        <TabButton on={S.tab === 'more'} label="Ещё" onClick={() => setTab('more')}><IMore /></TabButton>
      </nav>
      <BottomSheet
        open={!!top}
        onClose={closeSheet}
        layers={S.sheets.map((sh, i) => ({ key: i + ':' + sh.kind, node: renderSheet(sh, S) }))}
      />
      <div id="toastRoot">
        {S.toasts.map(t => (
          <div className="toast" key={t.id}><span>{t.msg}</span>{t.undo && <button onClick={() => undo(t.id)}>Отменить</button>}</div>
        ))}
      </div>
    </div>
  );
}
