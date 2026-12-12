// Synthesised sound: no audio files, just WebAudio oscillators. A soft pad
// under everything, chimes for keys and embers, a cold shiver for wisps.

let context = null;
let muted = false;
let padNodes = null;

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  if (padNodes) padNodes.gain.gain.value = muted ? 0 : 0.035;
  return muted;
}

function ensureContext() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

export function startAmbience() {
  const ctx = ensureContext();
  if (!ctx || padNodes) return;
  const gain = ctx.createGain();
  gain.gain.value = muted ? 0 : 0.035;
  gain.connect(ctx.destination);
  // Two detuned triangles a fifth apart, breathing through a slow filter.
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 520;
  filter.connect(gain);
  const oscillators = [196, 294, 392].map((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = i === 2 ? 'sine' : 'triangle';
    osc.frequency.value = freq;
    osc.detune.value = i * 4 - 4;
    osc.connect(filter);
    osc.start();
    return osc;
  });
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 180;
  lfo.connect(lfoGain);
  lfoGain.connect(filter.frequency);
  lfo.start();
  padNodes = { gain, oscillators };
}

function tone(freq, seconds, { type = 'sine', volume = 0.16, slideTo = null, delay = 0 } = {}) {
  const ctx = ensureContext();
  if (!ctx || muted) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.05);
}

export function playEvent(name) {
  switch (name) {
    case 'ember':
      tone(1180, 0.16, { volume: 0.08 });
      tone(1560, 0.2, { volume: 0.05, delay: 0.04 });
      break;
    case 'key':
      [784, 988, 1319].forEach((f, i) => tone(f, 0.32, { type: 'triangle', volume: 0.14, delay: i * 0.09 }));
      break;
    case 'torch':
      tone(320, 0.5, { type: 'triangle', volume: 0.1, slideTo: 640 });
      break;
    case 'bump':
      tone(140, 0.09, { type: 'square', volume: 0.035 });
      break;
    case 'locked':
      tone(220, 0.18, { type: 'square', volume: 0.06 });
      tone(196, 0.26, { type: 'square', volume: 0.06, delay: 0.12 });
      break;
    case 'wispHit':
      tone(880, 0.55, { type: 'sawtooth', volume: 0.07, slideTo: 220 });
      tone(1244, 0.4, { volume: 0.06, slideTo: 311, delay: 0.05 });
      break;
    case 'hint':
      tone(1568, 0.4, { volume: 0.07, slideTo: 2093 });
      break;
    case 'win':
      [523, 659, 784, 1047, 1319].forEach((f, i) =>
        tone(f, 0.55, { type: 'triangle', volume: 0.15, delay: i * 0.13 }));
      break;
    case 'fail':
      [392, 330, 262, 196].forEach((f, i) =>
        tone(f, 0.5, { type: 'triangle', volume: 0.12, delay: i * 0.18 }));
      break;
    case 'click':
      tone(660, 0.07, { volume: 0.06 });
      break;
    default:
      break;
  }
}
