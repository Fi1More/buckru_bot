import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import './styles/safe-area.css';
import { initTelegramViewport } from './lib/tg-viewport';
import { initSync } from './lib/api';
import { get } from './store';
import { TODAY, addD, ensure } from './lib/finance';

initTelegramViewport();

try {
  createRoot(document.getElementById('root')!).render(
    <React.StrictMode><App /></React.StrictMode>
  );
  (window as any).__BUCKRU_BOOTED = true;

  // Синк после рендера и после ready() из tg-viewport:
  // initData уже заполнена, стор инициализирован, listeners на месте.
  const persistable = (s: any) => {
    const { settings, accounts, cats, sch, events, credits, rates, rateUp, hist, queue, ui } = s;
    return { settings, accounts, cats, sch, events, credits, rates, rateUp, hist, queue, ui };
  };
  const setToast = (m: string) => { /* минимальный тост через стор */ };
  initSync({
    getPayload: () => persistable(get()),
    apply: (snap, _ts) => {
      // import динамики нет, используем прямое присваивание через глобальный update
      // см. ниже: импортируем update из store? Нет, будет цикл. Делаем через localStorage + reload-нежный.
      // Правильно: перезаписать localStorage и перезапустить стор — но это грубо.
      // Компактное решение: через глобал window.__buckru_apply.
      (window as any).__buckru_apply?.(snap);
    },
    notifyOffline: (m) => console.info('[buckru] offline:', m),
  });
} catch (e: any) {
  (window as any).__diagPaint && (window as any).__diagPaint('RENDER THROW: ' + (e && e.message));
}
