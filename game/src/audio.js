// Tiny synthesised sound kit: no audio files, just oscillators shaped into
// plucks, chimes and soft thuds. Created lazily on the first user gesture so
// browsers never block it, and silently absent where WebAudio is missing.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch { return null; }
  return ctx;
}

function tone(freq, { type = 'sine', dur = 0.18, gain = 0.12, slide = 0, delay = 0 } = {}) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  if (ac.state === 'suspended') ac.resume();
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise({ dur = 0.15, gain = 0.08, delay = 0, low = 900 } = {}) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = low;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

// A pentatonic-ish palette keeps every effect in the same musical family.
export const sfx = {
  select() { tone(660, { type: 'triangle', dur: 0.09, gain: 0.06 }); },
  play() { tone(392, { type: 'triangle', dur: 0.16, gain: 0.1 }); tone(587, { type: 'triangle', dur: 0.2, gain: 0.09, delay: 0.06 }); noise({ dur: 0.08, gain: 0.03, low: 2400 }); },
  draw() { noise({ dur: 0.09, gain: 0.035, low: 3200 }); },
  attack() { tone(220, { type: 'sawtooth', dur: 0.14, gain: 0.05, slide: -120 }); noise({ dur: 0.12, gain: 0.07, low: 1200 }); },
  hit() { tone(140, { type: 'sine', dur: 0.2, gain: 0.14, slide: -60 }); noise({ dur: 0.1, gain: 0.06, low: 700 }); },
  spell() { tone(880, { type: 'sine', dur: 0.3, gain: 0.08, slide: 440 }); tone(1320, { type: 'sine', dur: 0.34, gain: 0.05, delay: 0.08 }); },
  heal() { tone(523, { type: 'sine', dur: 0.26, gain: 0.08 }); tone(784, { type: 'sine', dur: 0.32, gain: 0.07, delay: 0.1 }); },
  death() { tone(330, { type: 'triangle', dur: 0.3, gain: 0.09, slide: -220 }); noise({ dur: 0.22, gain: 0.05, low: 500 }); },
  turn() { tone(494, { type: 'triangle', dur: 0.14, gain: 0.07 }); tone(740, { type: 'triangle', dur: 0.18, gain: 0.06, delay: 0.07 }); },
  error() { tone(196, { type: 'square', dur: 0.12, gain: 0.04 }); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.42, gain: 0.1, delay: i * 0.13 })); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.42, gain: 0.09, delay: i * 0.15 })); },
};
