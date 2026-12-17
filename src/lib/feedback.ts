// Звук «монетка» на оплату (WebAudio synth) и тактильный отклик Telegram.
let ctx: AudioContext | null = null;

export function playCoin() {
  try {
    const AC: typeof AudioContext | undefined = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') void ctx.resume();
    const t0 = ctx.currentTime;
    const notes: [number, number][] = [[988, 0], [1319, 0.075]];
    notes.forEach(([freq, at], i) => {
      const o = ctx!.createOscillator();
      const g = ctx!.createGain();
      o.type = i ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(freq, t0 + at);
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(i ? 0.16 : 0.11, t0 + at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.24);
      o.connect(g);
      g.connect(ctx!.destination);
      o.start(t0 + at);
      o.stop(t0 + at + 0.26);
    });
  } catch { /* звук не критичен */ }
}

export type HapticKind = 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error' | 'select';

export function haptic(kind: HapticKind = 'light') {
  try {
    const hf = (window as any)?.Telegram?.WebApp?.HapticFeedback;
    if (!hf) return;
    if (kind === 'success' || kind === 'warning' || kind === 'error') hf.notificationOccurred?.(kind);
    else if (kind === 'select') hf.selectionChanged?.();
    else hf.impactOccurred?.(kind);
  } catch { /* haptics опциональны */ }
}
