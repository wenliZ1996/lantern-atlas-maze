// Tiny generated sound effects (WebAudio oscillators, no audio files).
// Everything is optional: if the browser refuses an AudioContext, play on mute.

let context = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function ensureContext() {
  if (context || typeof window === "undefined") return context;
  try {
    context = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    context = null;
  }
  return context;
}

function tone(freq, seconds, type, gain, slideTo) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  if (ctx.state === "suspended") ctx.resume();
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const now = ctx.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + seconds);
}

export const sounds = {
  step() { tone(190 + Math.random() * 40, 0.05, "triangle", 0.03); },
  bump() { tone(90, 0.09, "square", 0.05, 60); },
  shard() { tone(880, 0.16, "sine", 0.09, 1320); setTimeout(() => tone(1320, 0.2, "sine", 0.07, 1760), 70); },
  gate() { tone(520, 0.35, "sine", 0.09, 1040); },
  compass() { tone(660, 0.25, "sine", 0.08, 990); },
  chalk() { tone(340, 0.07, "triangle", 0.06, 260); },
  bramble() { tone(140, 0.18, "sawtooth", 0.05, 80); },
  wisp() { tone(1200, 0.4, "sine", 0.08, 300); },
  unlock() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.22, "sine", 0.09), i * 90)); },
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => tone(f, 0.3, "triangle", 0.1), i * 110)); },
};
