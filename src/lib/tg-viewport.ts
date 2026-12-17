// Safe area Telegram Mini App v2.
// Учитывает: статус-бар iOS (env), ряд нативных кнопок Telegram поверх WebView,
// нулевые/запоздавшие инсеты SDK, fullscreen, поворот экрана.

type Insets = { top: number; bottom: number; left: number; right: number };
const ZERO: Insets = { top: 0, bottom: 0, left: 0, right: 0 };

const TG_CONTROLS_ROW = 56;  // ряд «Закрыть / ⌄ •••» поверх WebView
const OVERLAY_MIN_TOP = 112; // страховка: статус-бар + ряд кнопок, если SDK и env молчат

// env(safe-area-inset-*) нельзя прочитать из JS напрямую — меряем пробником
function envInset(name: string): number {
  const probe = document.createElement('div');
  probe.style.cssText =
    `position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-top:env(${name},0px)`;
  document.body.appendChild(probe);
  const v = parseFloat(getComputedStyle(probe).paddingTop) || 0;
  probe.remove();
  return v;
}

export function initTelegramViewport(): () => void {
  const wa = (window as any)?.Telegram?.WebApp ?? null;
  const root = document.documentElement;
  const timers: number[] = [];

  const apply = () => {
    const safe: Insets = wa?.safeAreaInsets ?? ZERO;
    const content: Insets = wa?.contentSafeAreaInsets ?? ZERO;
    const envTop = envInset('safe-area-inset-top');
    const envBottom = envInset('safe-area-inset-bottom');
    const envLeft = envInset('safe-area-inset-left');
    const envRight = envInset('safe-area-inset-right');

    // Кнопки Telegram лежат ПОВЕРХ WebView?
    const fullHeight = wa
      ? (wa.viewportHeight || 0) >= ((window.screen && window.screen.height) || 0) - 4
      : false;
    const overlay =
      !!wa &&
      (wa.isFullscreen ||
        content.top > safe.top ||
        ((wa.platform === 'ios' || wa.platform === 'android') && fullHeight));

    const controls = overlay ? TG_CONTROLS_ROW : 0;
    const top = Math.max(content.top, safe.top, envTop + controls, overlay ? OVERLAY_MIN_TOP : 0);
    const bottom = Math.max(content.bottom, safe.bottom, envBottom);
    const left = Math.max(content.left, safe.left, envLeft);
    const right = Math.max(content.right, safe.right, envRight);

    root.style.setProperty('--tg-safe-top', `${top}px`);
    root.style.setProperty('--tg-safe-bottom', `${bottom}px`);
    root.style.setProperty('--tg-safe-left', `${left}px`);
    root.style.setProperty('--tg-safe-right', `${right}px`);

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

    wa.onEvent('safeAreaChanged', apply);
    wa.onEvent('contentSafeAreaChanged', apply);
    wa.onEvent('fullscreenChanged', apply);
    wa.onEvent('viewportChanged', apply);
  }

  // инсеты могут приехать позже первого рендера — догоняем
  apply();
  [150, 500, 1200].forEach(t => timers.push(window.setTimeout(apply, t)));

  const onResize = () => apply();
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);

  return () => {
    timers.forEach(clearTimeout);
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
