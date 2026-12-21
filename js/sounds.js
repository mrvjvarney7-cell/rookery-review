// sounds.js - move sounds, synthesised with the Web Audio API (no audio files to download).
//
//   playMoveSound(san, { gameOver })   picks move / capture / check / castle / promote / end
//   playSound('brilliant' | 'great' | 'mistake' | 'blunder')   reaction stings
//   isSoundOn(), setSoundOn(bool)      remembered in localStorage

const KEY = 'rookery-review-sound';
let on = (() => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } })();
let ctx = null;
let noiseBuf = null;

export function isSoundOn() { return on; }
export function setSoundOn(v) {
  on = !!v;
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* private mode */ }
}

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// A wooden "tock": a filtered noise click plus a short low thump.
function tock(t, { freq = 1700, q = 2.2, thump = 170, gain = 0.55, len = 0.07 } = {}) {
  const n = ctx.createBufferSource();
  n.buffer = noiseBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  n.connect(bp).connect(g).connect(ctx.destination);
  n.start(t); n.stop(t + len + 0.02);

  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(thump, t);
  o.frequency.exponentialRampToValueAtTime(thump * 0.6, t + len + 0.03);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0, t);
  og.gain.linearRampToValueAtTime(gain * 0.7, t + 0.004);
  og.gain.exponentialRampToValueAtTime(0.001, t + len + 0.04);
  o.connect(og).connect(ctx.destination);
  o.start(t); o.stop(t + len + 0.06);
}

function tone(t, freq, len, gain = 0.12, type = 'triangle', toFreq = null) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (toFreq) o.frequency.exponentialRampToValueAtTime(toFreq, t + len);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + len + 0.02);
}

const SOUNDS = {
  move: (t) => tock(t),
  capture: (t) => { tock(t, { freq: 2600, q: 1.4, thump: 210, gain: 0.7, len: 0.06 }); tock(t + 0.045, { freq: 1500, thump: 150, gain: 0.45, len: 0.06 }); },
  castle: (t) => { tock(t); tock(t + 0.11, { freq: 1500, thump: 150 }); },
  check: (t) => { tock(t); tone(t + 0.03, 880, 0.16, 0.1); tone(t + 0.03, 1320, 0.12, 0.05); },
  promote: (t) => { tock(t); tone(t + 0.04, 523, 0.22, 0.09, 'triangle', 1046); },
  brilliant: (t) => { [784, 988, 1175, 1568].forEach((f, i) => tone(t + i * 0.07, f, 0.35, 0.07, 'sine')); tone(t + 0.3, 2093, 0.5, 0.04, 'sine'); },
  great: (t) => { tone(t, 659, 0.22, 0.08, 'sine'); tone(t + 0.09, 988, 0.3, 0.07, 'sine'); },
  mistake: (t) => { tone(t, 494, 0.2, 0.07, 'triangle'); tone(t + 0.12, 415, 0.3, 0.06, 'triangle'); },
  blunder: (t) => { tone(t, 330, 0.5, 0.1, 'sawtooth', 150); tone(t + 0.02, 165, 0.55, 0.08, 'sine', 80); },
  end: (t) => { tone(t, 392, 0.7, 0.09); tone(t + 0.06, 494, 0.7, 0.08); tone(t + 0.12, 587, 0.8, 0.08); },
};

export function playSound(kind) {
  if (!on || !SOUNDS[kind]) return;
  const a = audio();
  if (!a) return;
  try { SOUNDS[kind](a.currentTime + 0.01); } catch { /* audio unavailable */ }
}

export function playMoveSound(san, { gameOver = false } = {}) {
  if (!on || !san) return;
  const s = String(san);
  let kind = 'move';
  if (s.includes('=')) kind = 'promote';
  else if (s.startsWith('O-O') || s.startsWith('0-0')) kind = 'castle';
  else if (s.includes('x')) kind = 'capture';
  if (s.includes('+') || s.includes('#')) kind = 'check';
  playSound(kind);
  if (gameOver || s.includes('#')) setTimeout(() => playSound('end'), 220);
}
