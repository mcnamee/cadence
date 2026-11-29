/** Web Audio beeps. No audio files. The context is unlocked from a user gesture (Start tap). */
type AC = typeof AudioContext;
let ctx: AudioContext | null = null;

export function unlockAudio(): void {
  try {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    // Mix with the user's music instead of pausing it (where supported).
    if (nav.audioSession) nav.audioSession.type = 'ambient';
    const Ctor: AC | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: AC }).webkitAudioContext;
    if (!Ctor) return;
    ctx ??= new Ctor();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch { /* audio is a nicety */ }
}

export function beep(freq: number, ms: number, volume = 0.18): void {
  try {
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + ms / 1000 + 0.02);
  } catch { /* ignore */ }
}
/** 3-2-1 tick. */
export const tickBeep = () => beep(880, 80);
/** End-of-interval tone. */
export const endBeep = () => beep(1320, 250);
