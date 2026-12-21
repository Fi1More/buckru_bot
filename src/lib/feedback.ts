/* Звук + хаптика Buckru.
   playCoin() — «динь» в духе Apple Pay: стеклянная атака, негармонические
   обертоны, короткий шум удара, хвост ~0.55 c. Синтез, не ассет Apple.
   haptic() — Telegram HapticFeedback с fallback на navigator.vibrate и
   модульной диагностикой (без записи в стор). */

export type HapticKind =
  | 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'
  | 'success' | 'warning' | 'error' | 'select';

/* Ручки звука — крути здесь, если хочешь другой оттенок. */
const CHIME = {
  grace: 1244.5,   // форшлаг, Hz (Eb6)
  main: 1661.2,    // основной тон, Hz (Ab6) — на четверть выше
  gap: 0.026,      // пауза между форшлагом и ударом, c
  tail: 0.55,      // длина хвоста основного тона, c
  vol: 0.5,        // общая громкость (0..1)
};

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let unlocked = false;

function ac(): AudioContext | null {
  try {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      ctx = new AC() as AudioContext;
      master = ctx.createGain();
      master.gain.value = CHIME.vol;
      // телефонные динамики злые на верхах — подрезаем, чтобы не резало слух
      const shelf = ctx.createBiquadFilter();
      shelf.type = 'highshelf';
      shelf.frequency.value = 6000;
      shelf.gain.value = -4;
      master.connect(shelf);
      shelf.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function partial(
  c: AudioContext,
  out: AudioNode,
  t: number,
  freq: number,
  gain: number,
  decay: number,
  detune = 0
) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(freq, t);
  o.detune.setValueAtTime(detune, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(gain, 0.0002), t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  o.connect(g);
  g.connect(out);
  o.start(t);
  o.stop(t + decay + 0.03);
}

/* Микро-шум удара: 20 мс полосового шума — та самая «стеклянная» атака. */
function strike(c: AudioContext, out: AudioNode, t: number) {
  const len = Math.max(1, Math.floor(c.sampleRate * 0.02));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const k = 1 - i / len;
    d[i] = (Math.random() * 2 - 1) * k * k;
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 3600;
  bp.Q.value = 1.2;
  const g = c.createGain();
  g.gain.value = 0.05;
  src.connect(bp);
  bp.connect(g);
  g.connect(out);
  src.start(t);
}

export function playCoin() {
  const c = ac();
  if (!c || !master) return;
  try {
    const t = c.currentTime + 0.005;
    const hit = t + CHIME.gap;

    // подводка: тихий короткий тычок на четверть ниже
    partial(c, master, t, CHIME.grace, 0.05, 0.07);

    // основной удар: стекло/металл — верхние партии гаснут быстрее
    partial(c, master, hit, CHIME.main, 0.2, CHIME.tail);
    partial(c, master, hit, CHIME.main * 2, 0.075, 0.3);
    partial(c, master, hit, CHIME.main * 2.76, 0.035, 0.18);
    partial(c, master, hit, CHIME.main * 4.07, 0.018, 0.11);
    partial(c, master, hit, CHIME.main / 2, 0.05, 0.16); // тело, чтобы не было жидко
    strike(c, master, hit);

    // 8 мс призрачная копия — ширина, читается как один удар
    partial(c, master, hit + 0.008, CHIME.main, 0.06, 0.42, 3);
  } catch {
    /* звука нет — не роняем оплату */
  }
}

/* iOS/Telegram WebView: контекст надо разбудить на первом жесте,
   иначе первый «динь» проглатывается. Слушатели одноразовые. */
if (typeof window !== 'undefined') {
  const unlock = () => {
    if (unlocked) return;
    if (ac()) unlocked = true;
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('touchend', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchend', unlock, { passive: true });
  window.addEventListener('keydown', unlock);
}

/* ─── Хаптика и диагностика ─────────────────────────────────────────────── */

export type HapticRoute = 'telegram' | 'vibrate' | 'none' | 'error';

export interface HapticAttempt {
  kind: HapticKind;
  at: number;
  ok: boolean;
  route: HapticRoute;
  message: string;
  error?: string;
}

export interface HapticEnvInfo {
  platform: string;
  version: string;
  atLeast61: boolean;
  hasWebApp: boolean;
  hasHapticFeedback: boolean;
  hasImpact: boolean;
  hasNotification: boolean;
  hasSelection: boolean;
  hasVibrate: boolean;
  vibrateType: string;
  mobile: boolean;
  userAgent: string;
}

export interface HapticStatus {
  calls: number;
  lastKind: HapticKind | null;
  lastResult: string;
  lastError: string | null;
  last: HapticAttempt | null;
  recent: HapticAttempt[];
}

const VIBRATE_PATTERN: Record<HapticKind, number | number[]> = {
  light: 10,
  medium: 20,
  heavy: 30,
  rigid: 25,
  soft: 12,
  select: 8,
  success: [12, 40, 12],
  warning: [20, 60, 20],
  error: [30, 80, 30],
};

let hapticCalls = 0;
let lastKind: HapticKind | null = null;
let lastAttempt: HapticAttempt | null = null;
let lastError: string | null = null;
const recentAttempts: HapticAttempt[] = [];
const MAX_RECENT = 20;

function getWin(): any {
  return typeof window !== 'undefined' ? window : undefined;
}

function getNav(): any {
  return typeof navigator !== 'undefined' ? navigator : undefined;
}

function getWebApp(): any {
  try {
    return getWin()?.Telegram?.WebApp;
  } catch (e) {
    console.info('[buckru haptic]', 'WebApp недоступен:', e);
    return null;
  }
}

export function getHapticEnv(): HapticEnvInfo {
  const nav = getNav();
  const wa = getWebApp();
  let platform = 'unknown';
  let version = '—';
  let atLeast61 = false;
  try { platform = String(wa?.platform || 'unknown'); } catch (e) { console.info('[buckru haptic]', 'чтение platform ошибка:', e); platform = 'unknown'; }
  try { version = wa?.version ? String(wa.version) : '—'; } catch (e) { console.info('[buckru haptic]', 'чтение version ошибка:', e); version = '—'; }
  try {
    atLeast61 = typeof wa?.isVersionAtLeast === 'function' ? !!wa.isVersionAtLeast('6.1') : false;
  } catch (e) {
    console.info('[buckru haptic]', 'isVersionAtLeast ошибка:', e);
    atLeast61 = false;
  }
  const hf = wa?.HapticFeedback;
  const ua = String(nav?.userAgent || '');
  const p = platform.toLowerCase();
  const mobilePlatform = p === 'android' || p === 'ios';
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const mobile = mobilePlatform || mobileUa;
  const vibrateType = typeof nav?.vibrate;
  return {
    platform,
    version,
    atLeast61,
    hasWebApp: !!wa,
    hasHapticFeedback: !!hf,
    hasImpact: typeof hf?.impactOccurred === 'function',
    hasNotification: typeof hf?.notificationOccurred === 'function',
    hasSelection: typeof hf?.selectionChanged === 'function',
    hasVibrate: vibrateType === 'function',
    vibrateType,
    mobile,
    userAgent: ua,
  };
}

export function getHapticStatus(): HapticStatus {
  return {
    calls: hapticCalls,
    lastKind,
    lastResult: lastAttempt ? lastAttempt.message : '—',
    lastError,
    last: lastAttempt,
    recent: recentAttempts.slice(),
  };
}

/** Диагностический отчёт для UI (алиас getHapticStatus). */
export const hapticReport = getHapticStatus;

function recordAttempt(attempt: HapticAttempt): HapticAttempt {
  lastAttempt = attempt;
  lastKind = attempt.kind;
  if (attempt.error) lastError = attempt.error;
  recentAttempts.push(attempt);
  if (recentAttempts.length > MAX_RECENT) recentAttempts.shift();
  if (attempt.route !== 'telegram' || !attempt.ok) {
    const log = attempt.ok ? console.info : console.warn;
    log('[buckru haptic]', attempt.kind, '→', attempt.message, attempt.error ? '(' + attempt.error + ')' : '');
  }
  return attempt;
}

function hapticMethod(kind: HapticKind): 'impactOccurred' | 'notificationOccurred' | 'selectionChanged' {
  if (kind === 'success' || kind === 'warning' || kind === 'error') return 'notificationOccurred';
  if (kind === 'select') return 'selectionChanged';
  return 'impactOccurred';
}

function attemptVibrate(kind: HapticKind, reason: string, error?: string): HapticAttempt {
  const nav = getNav();
  const pattern = VIBRATE_PATTERN[kind];
  if (typeof nav?.vibrate === 'function') {
    try {
      const ok = !!nav.vibrate(pattern);
      if (ok) return { kind, at: Date.now(), ok: true, route: 'vibrate', message: `navigator.vibrate(${JSON.stringify(pattern)}) — fallback: ${reason}`, error };
      return { kind, at: Date.now(), ok: false, route: 'vibrate', message: `navigator.vibrate вернул false — ${reason}`, error };
    } catch (e: any) {
      const msg = e?.message || String(e);
      return { kind, at: Date.now(), ok: false, route: 'error', message: `navigator.vibrate бросил ошибку: ${msg} — ${reason}`, error: error ? `${error}; ${msg}` : msg };
    }
  }
  return { kind, at: Date.now(), ok: false, route: 'none', message: `нет HapticFeedback и navigator.vibrate — ${reason}`, error };
}

export function haptic(kind: HapticKind = 'light'): HapticAttempt {
  const at = Date.now();
  hapticCalls++;
  lastKind = kind;
  const env = getHapticEnv();
  let attempt: HapticAttempt;

  // На десктопе/в браузере на ПК мотора нет: не дёргаем ни HapticFeedback, ни navigator.vibrate.
  if (!env.mobile) {
    attempt = { kind, at, ok: false, route: 'none', message: 'нет мотора: desktop/web (вибрация физически недоступна)' };
    return recordAttempt(attempt);
  }

  const hf = getWebApp()?.HapticFeedback;
  const method = hapticMethod(kind);
  const hasMethod = typeof hf?.[method] === 'function';

  if (!env.hasHapticFeedback || !hasMethod) {
    attempt = attemptVibrate(kind, `HapticFeedback.${method} отсутствует`);
    return recordAttempt(attempt);
  }

  if (!env.atLeast61) {
    attempt = attemptVibrate(kind, `Telegram WebApp ${env.version} < 6.1 (HapticFeedback требует 6.1+)`);
    return recordAttempt(attempt);
  }

  try {
    if (method === 'impactOccurred') {
      const style: HapticKind = kind;
      hf.impactOccurred(style);
      attempt = { kind, at, ok: true, route: 'telegram', message: `HapticFeedback.impactOccurred('${style}')` };
    } else if (method === 'notificationOccurred') {
      hf.notificationOccurred(kind);
      attempt = { kind, at, ok: true, route: 'telegram', message: `HapticFeedback.notificationOccurred('${kind}')` };
    } else {
      hf.selectionChanged();
      attempt = { kind, at, ok: true, route: 'telegram', message: 'HapticFeedback.selectionChanged()' };
    }
  } catch (e: any) {
    const msg = e?.message || String(e);
    console.warn('[buckru haptic]', 'HapticFeedback бросил исключение:', kind, msg);
    attempt = attemptVibrate(kind, `HapticFeedback.${method} бросил исключение`, msg);
  }
  return recordAttempt(attempt);
}

export function runHapticSelfTest(): HapticAttempt[] {
  const kinds: HapticKind[] = ['light', 'medium', 'success', 'select'];
  return kinds.map(k => haptic(k));
}

/** Самопроверка хаптики для кнопки «Проверить вибрацию» (алиас runHapticSelfTest). */
export const testHaptics = runHapticSelfTest;
