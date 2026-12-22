// All sound is synthesized with WebAudio: engine hum, countdown beeps, item jingles,
// a little fanfare. No audio files, nothing fetched. Audio starts on first user gesture.

let ctx = null;
let master = null;
let engineOsc = null, engineGain = null, engineFilter = null;
export let muted = false;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

function tone(freq, dur, { type = 'sine', vol = 0.2, slideTo = null, delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

export const sfx = {
  countBeep(final) { tone(final ? 880 : 440, final ? 0.5 : 0.18, { type: 'square', vol: 0.12 }); },
  pickup() { tone(660, 0.12, { type: 'triangle', vol: 0.22 }); tone(990, 0.16, { type: 'triangle', vol: 0.22, delay: 0.08 }); },
  boost() { tone(220, 0.55, { type: 'sawtooth', vol: 0.10, slideTo: 980 }); },
  shield() { tone(520, 0.3, { type: 'sine', vol: 0.2, slideTo: 780 }); },
  drop() { tone(300, 0.18, { type: 'triangle', vol: 0.16, slideTo: 140 }); },
  spin() { tone(700, 0.6, { type: 'square', vol: 0.08, slideTo: 120 }); },
  bump() { tone(90, 0.15, { type: 'sine', vol: 0.3, slideTo: 50 }); },
  lap() { [523, 659, 784].forEach((f, i) => tone(f, 0.18, { type: 'triangle', vol: 0.2, delay: i * 0.1 })); },
  fanfare() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.32, { type: 'triangle', vol: 0.24, delay: i * 0.16 })); },
  click() { tone(800, 0.06, { type: 'triangle', vol: 0.15 }); },
  pad() { tone(440, 0.28, { type: 'sawtooth', vol: 0.07, slideTo: 1180 }); },
};

// A puttering engine whose pitch follows the player's speed.
export function setEngine(speedRatio, running) {
  if (!ctx) return;
  if (running && !engineOsc) {
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(master);
    engineOsc.start();
  }
  if (!engineOsc) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(55 + Math.abs(speedRatio) * 165, t, 0.06);
  engineFilter.frequency.setTargetAtTime(320 + Math.abs(speedRatio) * 900, t, 0.08);
  engineGain.gain.setTargetAtTime(running ? 0.045 + Math.abs(speedRatio) * 0.05 : 0, t, 0.09);
}
