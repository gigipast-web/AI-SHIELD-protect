export type SoundProfile = 'bip' | 'siren';

let audioCtx: AudioContext | null = null;
let activeNodes: Array<{ stop: () => void }> = [];
let autoClearTimer: number | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function stopAlertSound(): void {
  if (autoClearTimer !== null) {
    window.clearTimeout(autoClearTimer);
    autoClearTimer = null;
  }
  for (const node of activeNodes) {
    try {
      node.stop();
    } catch {
      // already stopped
    }
  }
  activeNodes = [];
}

export function playAlertSound(
  profile: SoundProfile,
  volumePercent = 70,
  onEnd?: () => void
): boolean {
  stopAlertSound();
  const ctx = getAudioContext();
  if (!ctx) return false;

  const gainLevel = Math.max(0.05, Math.min(0.65, (volumePercent / 100) * 0.45));
  const now = ctx.currentTime;

  if (profile === 'bip') {
    const tones = [
      { start: 0, dur: 0.16, freq: 880 },
      { start: 0.22, dur: 0.16, freq: 1175 },
      { start: 0.46, dur: 0.24, freq: 880 },
    ];
    for (const t of tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(t.freq, now + t.start);
      gain.gain.setValueAtTime(0.0001, now + t.start);
      gain.gain.exponentialRampToValueAtTime(gainLevel, now + t.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + t.start + t.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + t.start);
      osc.stop(now + t.start + t.dur + 0.02);
      activeNodes.push(osc);
    }
    autoClearTimer = window.setTimeout(() => {
      activeNodes = [];
      onEnd?.();
    }, 850);
    return true;
  }

  // Emergency siren: smooth 3-cycle alternating frequency sweep (~3 seconds)
  const duration = 3.0;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(640, now);

  const cycle = 0.5;
  for (let i = 0; i < 6; i++) {
    const targetFreq = i % 2 === 0 ? 1060 : 640;
    osc.frequency.linearRampToValueAtTime(targetFreq, now + (i + 1) * cycle);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainLevel, now + 0.12);
  gain.gain.setValueAtTime(gainLevel, now + duration - 0.25);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.05);
  activeNodes.push(osc);

  autoClearTimer = window.setTimeout(() => {
    activeNodes = [];
    onEnd?.();
  }, duration * 1000 + 80);

  return true;
}
