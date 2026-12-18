/* Звук + хаптика Buckru.
   playCoin() — «динь» в духе Apple Pay: стеклянная атака, негармонические
   обертоны, короткий шум удара, хвост ~0.55 c. Синтез, не ассет Apple.
   Экспорты прежние (playCoin, haptic) — стор и шторки менять не нужно. */

type HapticKind =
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

export function haptic(kind: HapticKind = 'light') {
  try {
    const h = (window as any)?.Telegram?.WebApp?.HapticFeedback;
    if (!h) return;
    if (kind === 'success' || kind === 'warning' || kind === 'error') {
      h.notificationOccurred?.(kind);
    } else if (kind === 'select') {
      h.selectionChanged?.();
    } else {
      h.impactOccurred?.(kind);
    }
  } catch {
    /* нет хаптики — окей */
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
