// Safe area Telegram Mini App v3.
// Статус-бар iOS + ряд нативных пилюль Telegram («Закрыть», «⌄ •••») поверх WebView.
// SDK и env() в части клиентов молчат (нули) — поэтому платформенные константы ряда.

type Insets = { top: number; bottom: number; left: number; right: number };
const ZERO: Insets = { top: 0, bottom: 0, left: 0, right: 0 };

const TG_ROW_H = 32;        // высота ряда пилюль, когда env() работает
const IOS_OVERLAY_TOP = 84; // низ ряда пилюль на iOS (notch / island), когда SDK молчит
const ANDROID_OVERLAY_TOP = 64;

// Telegram Web A/K (и старый platform='web') может открыть мини-приложение сразу
// в fullscreen (Fullscreen mode в @BotFather или mode=fullscreen в ссылке).
// expand() в веб-клиентах игнорируется, поэтому выходим из fullscreen штатным
// методом Bot API 8.0+ (web_app_exit_fullscreen).
const WEB_PLATFORMS = new Set(['weba', 'webk', 'web']);
const isTelegramWeb = (platform?: string) => WEB_PLATFORMS.has(String(platform || '').toLowerCase());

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

  // Выходим из fullscreen на вебе только при открытии (первые 3 c), чтобы
  // не мешать пользователю развернуть окно вручную позже.
  let autoExitWebFullscreen = isTelegramWeb(wa?.platform);
  const exitWebFullscreen = () => {
    if (!autoExitWebFullscreen || !wa || !wa.isFullscreen) return;
    try {
      if (typeof wa.isVersionAtLeast === 'function' && !wa.isVersionAtLeast('8.0')) {
        autoExitWebFullscreen = false;
        return;
      }
      wa.exitFullscreen?.();
    } catch {
      autoExitWebFullscreen = false;
    }
  };

  const apply = () => {
    const safe: Insets = wa?.safeAreaInsets ?? ZERO;
    const content: Insets = wa?.contentSafeAreaInsets ?? ZERO;
    const envTop = envInset('safe-area-inset-top');
    const envBottom = envInset('safe-area-inset-bottom');
    const envLeft = envInset('safe-area-inset-left');
    const envRight = envInset('safe-area-inset-right');

    const fullHeight = wa
      ? (wa.viewportHeight || 0) >= ((window.screen && window.screen.height) || 0) - 4
      : false;
    const overlay =
      !!wa &&
      (wa.isFullscreen ||
        content.top > safe.top ||
        ((wa.platform === 'ios' || wa.platform === 'android') && fullHeight));

    const platformMin = overlay
      ? (wa.platform === 'ios' ? IOS_OVERLAY_TOP : wa.platform === 'android' ? ANDROID_OVERLAY_TOP : 0)
      : 0;

    const top = Math.max(content.top, safe.top, envTop + (overlay ? TG_ROW_H : 0), platformMin);
    const bottom = Math.max(content.bottom, safe.bottom, envBottom);
    const left = Math.max(content.left, safe.left, envLeft);
    const right = Math.max(content.right, safe.right, envRight);

    root.style.setProperty('--tg-safe-top', `${top}px`);
    root.style.setProperty('--tg-safe-bottom', `${bottom}px`);
    root.style.setProperty('--tg-safe-left', `${left}px`);
    root.style.setProperty('--tg-safe-right', `${right}px`);

    const h = wa?.viewportStableHeight;
    if (h) root.style.setProperty('--tg-viewport-height', `${h}px`);

    exitWebFullscreen();
  };

  if (wa) {
    wa.ready();
    wa.expand();
    try {
      wa.disableVerticalSwipes?.();
      wa.setHeaderColor?.('#F3F1F9');
      wa.setBackgroundColor?.('#F3F1F9');
      wa.setBottomBarColor?.('#FFFFFF');
    } catch { /* старые клиенты — похер */ }

    wa.onEvent('safeAreaChanged', apply);
    wa.onEvent('contentSafeAreaChanged', apply);
    wa.onEvent('fullscreenChanged', apply);
    wa.onEvent('viewportChanged', apply);
  }

  apply();
  [150, 500, 1200].forEach(t => timers.push(window.setTimeout(apply, t)));
  timers.push(window.setTimeout(() => { autoExitWebFullscreen = false; }, 3000));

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
