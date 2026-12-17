// Safe area для Telegram Mini App (Bot API 8.0+).
// contentSafeAreaInsets учитывает и notch, и нативные кнопки Telegram поверх WebView.

type Insets = { top: number; bottom: number; left: number; right: number };
const ZERO: Insets = { top: 0, bottom: 0, left: 0, right: 0 };

export function initTelegramViewport(): () => void {
  const wa = (window as any)?.Telegram?.WebApp ?? null;
  const root = document.documentElement;

  const apply = () => {
    const safe: Insets = wa?.safeAreaInsets ?? ZERO;
    const content: Insets = wa?.contentSafeAreaInsets ?? ZERO;
    root.style.setProperty('--tg-safe-top', `${Math.max(content.top, safe.top)}px`);
    root.style.setProperty('--tg-safe-bottom', `${Math.max(content.bottom, safe.bottom)}px`);
    root.style.setProperty('--tg-safe-left', `${Math.max(content.left, safe.left)}px`);
    root.style.setProperty('--tg-safe-right', `${Math.max(content.right, safe.right)}px`);
    const h = wa?.viewportStableHeight;
    if (h) root.style.setProperty('--tg-viewport-height', `${h}px`);
  };

  if (wa) {
    wa.ready();
    wa.expand();
    try {
      wa.disableVerticalSwipes?.();      // свайп вниз не закрывает аппу (7.7+)
      wa.setHeaderColor?.('#F3F1F9');    // нативная шапка в цвет шапки Buckly
      wa.setBackgroundColor?.('#F3F1F9');
      wa.setBottomBarColor?.('#FFFFFF'); // 8.0+
    } catch { /* старые клиенты — похер */ }
    apply();
    wa.onEvent('safeAreaChanged', apply);
    wa.onEvent('contentSafeAreaChanged', apply);
    wa.onEvent('fullscreenChanged', apply);
    wa.onEvent('viewportChanged', apply);
  } else {
    apply(); // обычный браузер — работают env() фолбэки из CSS
  }

  const onResize = () => apply();
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);

  return () => {
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
    if (wa) {
      wa.offEvent('safeAreaChanged', apply);
      wa.offEvent('contentSafeAreaChanged', apply);
      wa.offEvent('fullscreenChanged', apply);
      wa.offEvent('viewportChanged', apply);
    }
  };
}
