// Procedural sound effects made with Web Audio, so there are no audio files yet.
// Browsers keep audio silent until the first tap, so call unlock() from a
// pointer event before playing anything.

let ctx = null;
let master = null;
let noiseBuffer = null;

export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate);
    const d = noiseBuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
}

const ready = () => ctx && ctx.state === 'running';

function noise(t, dur, { type = 'bandpass', freq = 1000, q = 1, gain = 0.5, attack = 0.002, out = master } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.05);
}

function tone(t, dur, { freq = 200, endFreq = freq, type = 'sine', gain = 0.4, attack = 0.002, out = master } = {}) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
}

/**
 * A shaft to sound in: what goes in comes back again and again, darker each time, from far
 * down. Returns the node to play into. (It's let go of once the echoes have died away.)
 */
function echoShaft({ delay = 0.32, feedback = 0.62, cutoff = 900, wet = 0.8, life = 8 } = {}) {
  const input = ctx.createGain();
  const d = ctx.createDelay(2);
  d.delayTime.value = delay;
  const fb = ctx.createGain();
  fb.gain.value = feedback;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = cutoff;
  const out = ctx.createGain();
  out.gain.value = wet;
  input.connect(master); // (the sound itself)
  input.connect(d);
  d.connect(lp).connect(fb).connect(d);
  lp.connect(out).connect(master);
  setTimeout(() => {
    for (const n of [input, d, fb, lp, out]) n.disconnect();
  }, life * 1000);
  return input;
}

/** A knuckle on wood or shell. */
export function knock(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.06, { freq: 900, q: 2, gain: 0.35 * strength });
  tone(t, 0.09, { freq: 190, endFreq: 120, gain: 0.5 * strength });
}

/** Loose iron rattling. */
export function rattle(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const n = 3 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    const dt = i * (0.02 + Math.random() * 0.03);
    noise(t + dt, 0.04, { freq: 2600 + Math.random() * 1500, q: 6, gain: 0.25 * strength });
    tone(t + dt, 0.06, { freq: 900 + Math.random() * 700, type: 'triangle', gain: 0.05 * strength });
  }
}

/** The lock giving way: a dry mechanical snap as the shackle springs, no ringing. */
export function lockClick() {
  if (!ready()) return;
  const t = ctx.currentTime;
  // the catch releasing, then the shackle snapping open a moment later
  noise(t, 0.012, { freq: 3800, q: 3, gain: 0.55 });
  tone(t, 0.02, { freq: 1900, endFreq: 1200, type: 'square', gain: 0.06 });
  noise(t + 0.045, 0.018, { freq: 2600, q: 2.5, gain: 0.6 });
  tone(t + 0.045, 0.03, { freq: 260, endFreq: 140, gain: 0.25 });
  // a little rusty grit
  noise(t + 0.06, 0.06, { type: 'highpass', freq: 5000, gain: 0.08 });
}

/** A small wet squelch, for prodding something soft. strength 0–1. */
export function squelch(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const dur = 0.09 + 0.08 * strength;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 6;
  f.frequency.setValueAtTime(900 + Math.random() * 300, t);
  f.frequency.exponentialRampToValueAtTime(250, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.45 * strength, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.05);
}

/** Something landing on the ground. */
export function thud(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(t, 0.18, { freq: 90, endFreq: 45, gain: 0.6 * strength });
  noise(t, 0.12, { type: 'lowpass', freq: 500, gain: 0.3 * strength });
}

/** A small metallic tink, for iron landing. */
export function tink(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(t, 0.25, { freq: 1700 + Math.random() * 400, gain: 0.12 * strength });
  noise(t, 0.05, { freq: 4000, q: 4, gain: 0.15 * strength });
}

let lastCreak = 0;
/** Hinge creak; amount 0–1 from how fast the lid moves. Rate-limited. */
export function creak(amount = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  if (t - lastCreak < 0.18) return;
  lastCreak = t;
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  const base = 70 + Math.random() * 40;
  o.frequency.setValueAtTime(base, t);
  o.frequency.linearRampToValueAtTime(base * (1.3 + Math.random() * 0.4), t + 0.2);
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 900 + Math.random() * 600;
  f.Q.value = 8;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.25 * Math.min(1, amount), t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
  o.connect(f).connect(g).connect(master);
  o.start(t);
  o.stop(t + 0.3);
}

let lastRustle = 0;
/** Straw rustle. Rate-limited. */
export function rustle(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  if (t - lastRustle < 0.09) return;
  lastRustle = t;
  noise(t, 0.12 + Math.random() * 0.08, { type: 'highpass', freq: 2500, gain: 0.18 * strength, attack: 0.02 });
}

/** A short purr, one per change of direction while rubbing. */
export function purr(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const dur = 0.45;
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.value = 55 + Math.random() * 8;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 24;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.5;
  const amp = ctx.createGain();
  amp.gain.value = 0.5;
  lfo.connect(lfoGain).connect(amp.gain);
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 420;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.35 * strength, t + 0.08);
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  o.connect(amp).connect(f).connect(g).connect(master);
  o.start(t);
  lfo.start(t);
  o.stop(t + dur + 0.05);
  lfo.stop(t + dur + 0.05);
}

let wind = null;
/** A low, endless wind for the void. */
export function startWind() {
  if (!ready() || wind) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 300;
  f.Q.value = 0.8;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 140;
  lfo.connect(lfoGain).connect(f.frequency);
  const g = ctx.createGain();
  g.gain.value = 0.06;
  src.connect(f).connect(g).connect(master);
  src.start();
  lfo.start();
  wind = { src, lfo };
}

/** Short vibration where supported (Android). Never essential. */
export function buzz(ms = 10) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not supported */
  }
}

/** A wet splurt, for the inside of the egg giving way. strength 0–1+. */
export function splurt(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const dur = 0.25 + 0.15 * strength;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.Q.value = 9;
  f.frequency.setValueAtTime(1400, t);
  f.frequency.exponentialRampToValueAtTime(160, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.5 * strength, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.05);
  tone(t, 0.12, { freq: 160, endFreq: 70, gain: 0.3 * strength });
}

/** A shell cracking. */
export function crack(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (let i = 0; i < 3; i++) {
    noise(t + i * 0.025, 0.03, { type: 'highpass', freq: 2500 + Math.random() * 2000, gain: 0.35 * strength });
  }
  tone(t, 0.05, { freq: 420, endFreq: 300, type: 'triangle', gain: 0.15 * strength });
}

/** Frying crackle; call every frame with intensity 0–1 and the frame time. */
export function crackle(intensity, dt) {
  if (!ready() || intensity <= 0) return;
  const rate = 6 + 40 * intensity; // pops per second
  const pops = Math.random() < rate * dt ? 1 + Math.floor(Math.random() * 2) : 0;
  const t = ctx.currentTime;
  for (let i = 0; i < pops; i++) {
    noise(t + Math.random() * 0.02, 0.012 + Math.random() * 0.02, {
      type: 'highpass',
      freq: 3000 + Math.random() * 3000,
      gain: 0.08 + 0.25 * intensity * Math.random(),
    });
  }
}

let fire = null;
/** A fire's roar, rising over `seconds`. */
export function fireStart(seconds = 2) {
  if (!ready() || fire) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 700;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.45, t + seconds);
  src.connect(f).connect(g).connect(master);
  src.start();
  fire = { src, g };
}

/** Let the fire die away over `seconds`. */
export function fireStop(seconds = 2) {
  if (!fire) return;
  const t = ctx.currentTime;
  fire.g.gain.cancelScheduledValues(t);
  fire.g.gain.setValueAtTime(fire.g.gain.value, t);
  fire.g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  fire.src.stop(t + seconds + 0.1);
  fire = null;
}

/** A thin newborn chirp. */
export function chirp(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const base = 1800 + Math.random() * 500;
  const pips = 1 + Math.floor(Math.random() * 2);
  for (let i = 0; i < pips; i++) {
    tone(t + i * 0.09, 0.07, { freq: base, endFreq: base * 1.5, type: 'sine', gain: 0.12 * strength });
  }
}

/** A startled squawk. */
export function squawk(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(900 + Math.random() * 200, t);
  o.frequency.exponentialRampToValueAtTime(1500, t + 0.05);
  o.frequency.exponentialRampToValueAtTime(700, t + 0.18);
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 1700;
  f.Q.value = 3;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.22 * strength, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  o.connect(f).connect(g).connect(master);
  o.start(t);
  o.stop(t + 0.25);
}

/** Something soft bursting. */
export function pop() {
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(t, 0.08, { freq: 320, endFreq: 90, gain: 0.5 });
  noise(t, 0.05, { type: 'lowpass', freq: 1800, gain: 0.5 });
  splurt(1.2);
}

/** A small, wet, sickly cough. */
export function cough(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (let i = 0; i < 2; i++) {
    const at = t + i * 0.16;
    noise(at, 0.09, { freq: 700 + Math.random() * 200, q: 1.5, gain: 0.3 * strength, attack: 0.008 });
    tone(at, 0.07, { freq: 260, endFreq: 180, type: 'triangle', gain: 0.08 * strength });
  }
}

/** A head meeting a wooden wall. */
export function bonk(strength = 1) {
  if (!ready()) return;
  knock(0.6 * strength);
  const t = ctx.currentTime;
  tone(t, 0.12, { freq: 520, endFreq: 380, type: 'triangle', gain: 0.08 * strength });
}

/** A faint, failing peep. */
export function peep(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(t, 0.18, { freq: 1500, endFreq: 1100, type: 'sine', gain: 0.07 * strength });
}

/** The beest's last cry, far off in the dark: a falling shriek with echoes. */
export function deathCry() {
  if (!ready()) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(1300, t);
  o.frequency.exponentialRampToValueAtTime(1900, t + 0.12);
  o.frequency.exponentialRampToValueAtTime(260, t + 0.9);
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 1400; // far away
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.3, t + 0.04);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
  const echo = ctx.createDelay(1);
  echo.delayTime.value = 0.23;
  const fb = ctx.createGain();
  fb.gain.value = 0.42;
  o.connect(f).connect(g);
  g.connect(master);
  g.connect(echo);
  echo.connect(fb).connect(echo);
  echo.connect(master);
  o.start(t);
  o.stop(t + 1.05);
  setTimeout(() => {
    fb.gain.value = 0;
  }, 3000);
}

/** Something large moving in the dark. */
export function darkStir(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.5, { type: 'lowpass', freq: 220, gain: 0.35 * strength, attack: 0.15 });
}

/** A small hungry whimper: a thin, wavering, falling whine. */
export function whimper(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(1250, t);
  o.frequency.linearRampToValueAtTime(1350, t + 0.12);
  o.frequency.exponentialRampToValueAtTime(700, t + 0.55);
  const vib = ctx.createOscillator();
  vib.frequency.value = 11;
  const vibGain = ctx.createGain();
  vibGain.gain.value = 30;
  vib.connect(vibGain).connect(o.frequency);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.12 * strength, t + 0.05);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
  o.connect(g).connect(master);
  o.start(t);
  vib.start(t);
  o.stop(t + 0.65);
  vib.stop(t + 0.65);
}

/** One chew. kind changes the texture: crunchy shell, rustly straw, wet blood or poop. */
export function chew(kind = 'straw') {
  if (!ready()) return;
  const t = ctx.currentTime;
  if (kind === 'gem') {
    // crunched between its beak, glassy
    noise(t, 0.03, { type: 'highpass', freq: 3200, gain: 0.25 });
    tone(t + 0.01, 0.12, { freq: 2600 + Math.random() * 600, type: 'triangle', gain: 0.06 });
  } else if (kind === 'shell') {
    noise(t, 0.04, { type: 'highpass', freq: 2200, gain: 0.25 });
    noise(t + 0.02, 0.03, { freq: 1500, q: 3, gain: 0.2 });
  } else if (kind === 'skull' || kind === 'bone') {
    noise(t, 0.05, { type: 'highpass', freq: 1600, gain: 0.3 });
    noise(t + 0.03, 0.04, { freq: 900, q: 2, gain: 0.25 });
  } else if (kind === 'straw' || kind === 'wheat' || kind === 'bread') {
    noise(t, 0.07, { type: 'highpass', freq: 3000, gain: 0.14, attack: 0.01 });
  } else {
    squelch(kind === 'poop' ? 0.35 : 0.25);
  }
}

/** A lip-smack when it's done eating. */
export function smack() {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.015, { freq: 1800, q: 4, gain: 0.35 });
  noise(t + 0.09, 0.015, { freq: 2100, q: 4, gain: 0.3 });
}

/** A digestive gurgle: low, bubbling, wobbling in pitch. */
export function gurgle(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const n = 3 + Math.floor(Math.random() * 4);
  for (let i = 0; i < n; i++) {
    const at = t + i * (0.05 + Math.random() * 0.06);
    const f = 90 + Math.random() * 140;
    tone(at, 0.09, { freq: f, endFreq: f * (1.3 + Math.random() * 0.6), type: 'sine', gain: 0.18 * strength });
  }
}

/** Something soft landing: a plop. */
export function plop(wet = 0) {
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(t, 0.12, { freq: 220, endFreq: 90, gain: 0.35 });
  if (wet > 0.3) squelch(0.4 * wet);
}

/** The finger pricked on the sharp iron. */
export function prick() {
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(t, 0.05, { freq: 3200, endFreq: 2800, type: 'square', gain: 0.05 });
  noise(t, 0.03, { type: 'highpass', freq: 5000, gain: 0.25 });
}

/** A drop of something wet hitting the ground. */
export function drip() {
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(t, 0.06, { freq: 1400, endFreq: 600, gain: 0.12 });
}

/** A short refusal: a huffy little grunt. */
/** A small hand bell rung out in the dark: thin, sweet, a little off. */
export function handbell(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (const [f, g] of [[1720, 0.09], [1790, 0.05], [3460, 0.03]]) tone(t, 0.9, { freq: f, endFreq: f * 0.995, type: 'sine', gain: g * strength });
}

export function huff() {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.1, { type: 'lowpass', freq: 900, gain: 0.25, attack: 0.01 });
}

/** Bones giving way, out in the dark. */
export function crunch() {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (let i = 0; i < 6; i++) {
    const at = t + i * (0.03 + Math.random() * 0.05);
    noise(at, 0.05 + Math.random() * 0.04, { type: 'bandpass', freq: 600 + Math.random() * 1600, q: 2, gain: 0.45 });
  }
  tone(t, 0.25, { freq: 120, endFreq: 50, gain: 0.35 });
}

/** The beest slurping blood from a fingertip. */
export function slurp() {
  if (!ready()) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 5;
  f.frequency.setValueAtTime(400, t);
  f.frequency.exponentialRampToValueAtTime(1800, t + 0.35);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.4, t + 0.05);
  g.gain.setValueAtTime(0.4, t + 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + 0.45);
  smack();
}

let flyBuzz = null;
/** The drone of flies: louder and busier the more there are. */
export function setFlyBuzz(count, perFly = 0.012, max = 0.035) {
  if (!ready()) return;
  if (!flyBuzz && count > 0) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = 190;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 7;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 25;
    lfo.connect(lfoGain).connect(o.frequency);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 700;
    f.Q.value = 3; // a softer, narrower drone
    const g = ctx.createGain();
    g.gain.value = 0;
    o.connect(f).connect(g).connect(master);
    o.start();
    lfo.start();
    flyBuzz = { o, lfo, g };
  }
  if (flyBuzz) {
    const target = count > 0 ? Math.min(max, perFly * Math.sqrt(count)) : 0;
    flyBuzz.g.gain.setTargetAtTime(target, ctx.currentTime, 0.3);
    flyBuzz.o.frequency.setTargetAtTime(180 + 8 * Math.min(count, 10), ctx.currentTime, 0.5);
  }
}

/** A fly swatted dead: a tiny crisp squish. */
export function swat() {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.025, { freq: 3500, q: 3, gain: 0.3 });
  tone(t, 0.04, { freq: 900, endFreq: 400, type: 'triangle', gain: 0.06 });
}

/** A fly zipping off. */
export function zip() {
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(t, 0.25, { freq: 300, endFreq: 520, type: 'sawtooth', gain: 0.04 });
}

/** The beest yelping at a bite. */
export function yelp() {
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(t, 0.09, { freq: 1900, endFreq: 2600, type: 'triangle', gain: 0.08 });
}

/** Something precious found: a soft, bright little chime. */
export function chime(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  [1318, 1760, 2637].forEach((f, i) => tone(t + i * 0.08, 0.9, { freq: f, endFreq: f, gain: 0.08 * strength }));
}

/** A faint glint, when rubbing close to something hidden. */
export function glint() {
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(t, 0.25, { freq: 2900 + Math.random() * 400, gain: 0.025 });
}

/** Bones clattering: dry, hollow knocks. */
export function clatter(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const n = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    const at = t + i * (0.03 + Math.random() * 0.05);
    const f = 700 + Math.random() * 900;
    tone(at, 0.05, { freq: f, endFreq: f * 0.8, type: 'triangle', gain: 0.12 * strength });
    noise(at, 0.02, { freq: f * 2, q: 4, gain: 0.1 * strength });
  }
}

/** A skeleton's dry chattering. */
export function chatter() {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (let i = 0; i < 6; i++) noise(t + i * 0.045, 0.015, { freq: 2400, q: 5, gain: 0.12 });
}

/** The change: a low, rising, wavering drone. */
export function evolveDrone(seconds = 3) {
  seconds = Math.max(0.05, Number(seconds) || 0.05); // (a length of nothing, or less, would throw: Web Audio wants times ahead)
  if (!ready()) return;
  const t = ctx.currentTime;
  for (const [f, g] of [
    [55, 0.25],
    [82.5, 0.12],
    [110, 0.08],
  ]) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 2.2, t + seconds);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(200, t);
    lp.frequency.exponentialRampToValueAtTime(1800, t + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(g, t + seconds * 0.8);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds + 0.2);
    o.connect(lp).connect(gain).connect(master);
    o.start(t);
    o.stop(t + seconds + 0.3);
  }
}

/** A warbling song: a run of gliding, trilled notes. sweet: a blooming beest's, higher and purer. */
export function warble(sweet = false) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const scale = [0, 2, 3, 5, 7, 8, 10, 12, 14];
  const root = (sweet ? 1100 : 750) * (0.9 + Math.random() * 0.25);
  const notes = 6 + Math.floor(Math.random() * 6);
  let at = t;
  let deg = Math.floor(Math.random() * 4);
  for (let i = 0; i < notes; i++) {
    deg = Math.max(0, Math.min(scale.length - 1, deg + Math.floor(Math.random() * 5) - 2));
    const f = root * Math.pow(2, scale[deg] / 12);
    const dur = 0.08 + Math.random() * 0.12;
    const o = ctx.createOscillator();
    o.type = sweet ? 'sine' : 'triangle';
    o.frequency.setValueAtTime(f * 0.97, at);
    o.frequency.linearRampToValueAtTime(f, at + 0.03);
    const vib = ctx.createOscillator();
    vib.frequency.value = 16 + Math.random() * 6; // the trill
    const vg = ctx.createGain();
    vg.gain.value = f * 0.025;
    vib.connect(vg).connect(o.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.09, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(master);
    o.start(at);
    vib.start(at);
    o.stop(at + dur + 0.02);
    vib.stop(at + dur + 0.02);
    at += dur * (0.8 + Math.random() * 0.5);
  }
  return at - t; // how long it sings
}

/** A beak snapping shut. */
export function snap() {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.02, { freq: 2600, q: 3, gain: 0.4 });
  tone(t, 0.04, { freq: 600, endFreq: 300, type: 'triangle', gain: 0.1 });
}

/** The new form announcing itself: a deeper, rougher cry. */
export function bellow() {
  if (!ready()) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(420, t);
  o.frequency.exponentialRampToValueAtTime(260, t + 0.5);
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 900;
  f.Q.value = 2;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.3, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
  o.connect(f).connect(g).connect(master);
  o.start(t);
  o.stop(t + 0.65);
}

/** Shears through a finger: a grinding scrape, a crunch of bone, a wet click. */
export function snip() {
  if (!ready()) return;
  const t = ctx.currentTime;
  // the blades scraping together
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 8;
  f.frequency.setValueAtTime(5200, t);
  f.frequency.exponentialRampToValueAtTime(2200, t + 0.12);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.35, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + 0.16);
  // bone giving way
  noise(t + 0.09, 0.05, { type: 'bandpass', freq: 1300, q: 2, gain: 0.6 });
  noise(t + 0.11, 0.04, { type: 'bandpass', freq: 800, q: 2, gain: 0.5 });
  tone(t + 0.09, 0.12, { freq: 180, endFreq: 70, gain: 0.4 });
  // and the wet click of the blades meeting
  noise(t + 0.15, 0.015, { freq: 3500, q: 6, gain: 0.5 });
  setTimeout(() => squelch(0.5), 170);
}

/** A bell, struck. strength 0–1. */
export function bell(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const base = 1240;
  for (const [mult, g, dur] of [
    [1, 0.18, 1.6],
    [2.76, 0.07, 0.9],
    [5.4, 0.04, 0.5],
    [0.5, 0.05, 1.2],
  ]) {
    tone(t, dur * (0.5 + 0.5 * strength), { freq: base * mult, endFreq: base * mult * 0.998, gain: g * strength });
  }
}

/** The merchant flinching: a hiss and a guttural snarl. */
export function hiss() {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.5, { type: 'highpass', freq: 3000, gain: 0.25, attack: 0.02 });
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(110, t);
  o.frequency.linearRampToValueAtTime(80, t + 0.6);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 30;
  const lg = ctx.createGain();
  lg.gain.value = 0.5;
  const amp = ctx.createGain();
  amp.gain.value = 0.5;
  lfo.connect(lg).connect(amp.gain);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 600;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.35, t + 0.05);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
  o.connect(amp).connect(lp).connect(g).connect(master);
  o.start(t);
  lfo.start(t);
  o.stop(t + 0.7);
  lfo.stop(t + 0.7);
}

/** A low, wet chuckle, for a bargain struck. */
export function chuckle() {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (let i = 0; i < 4; i++) {
    const at = t + i * 0.13;
    tone(at, 0.1, { freq: 140 - i * 8, endFreq: 100 - i * 8, type: 'sawtooth', gain: 0.07 });
    noise(at, 0.08, { type: 'lowpass', freq: 500, gain: 0.12 });
  }
}

/** Brass on something hard: the thimbled finger tapping. */
export function clink() {
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(t, 0.25, { freq: 2300 + Math.random() * 300, gain: 0.1 });
  noise(t, 0.02, { freq: 4500, q: 4, gain: 0.15 });
}

/** Finality: a deep, heavy thud that echoes away and away (the last finger). */
export function finality() {
  if (!ready()) return;
  const t = ctx.currentTime;
  const out = echoShaft({ delay: 0.42, feedback: 0.7, cutoff: 600, wet: 0.9, life: 9 });
  tone(t, 0.9, { freq: 58, endFreq: 34, gain: 0.8, out });
  tone(t, 0.3, { freq: 110, endFreq: 60, gain: 0.25, out });
  noise(t, 0.12, { type: 'lowpass', freq: 300, gain: 0.5, out });
}

/** A great drum struck, slow and mournful: a deep boom with the slap of the hide. */
export function drumBeat(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(t, 0.6, { freq: 70, endFreq: 42, gain: 0.55 * strength });
  tone(t, 0.25, { freq: 140, endFreq: 90, gain: 0.15 * strength });
  noise(t, 0.08, { type: 'lowpass', freq: 600, gain: 0.25 * strength });
}

/** A knock on solid wood that does nothing to it: dull, low, muffled. */
export function thunk(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(t, 0.12, { freq: 120, endFreq: 75, gain: 0.35 * strength });
  noise(t, 0.05, { type: 'lowpass', freq: 400, gain: 0.25 * strength });
}

/** Wood splitting into splinters. */
export function splinter() {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (let i = 0; i < 5; i++) noise(t + i * 0.025, 0.04, { type: 'bandpass', freq: 900 + Math.random() * 1400, q: 2, gain: 0.45 });
  tone(t, 0.18, { freq: 160, endFreq: 70, gain: 0.35 });
}

/** A moth's soft, papery fluttering. */
export function flutter() {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (let i = 0; i < 5; i++) noise(t + i * 0.04, 0.025, { type: 'lowpass', freq: 900, gain: 0.08 });
}

/** A hungry nestling begging: quick, high, rising cheeps. eager 0–1 makes them faster and more. */
export function beg(eager = 0) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const n = 2 + Math.floor(Math.random() * 2) + Math.round(eager * 2);
  const gap = 0.11 - 0.03 * eager;
  for (let i = 0; i < n; i++) {
    const base = 2100 + Math.random() * 400 + i * 60;
    tone(t + i * gap, 0.06, { freq: base, endFreq: base * 1.35, type: 'triangle', gain: 0.1 + 0.04 * eager });
    tone(t + i * gap, 0.04, { freq: base * 2, endFreq: base * 2.6, gain: 0.025 });
  }
}

/** A full belly: a soft, throbbing little purr, longer and breathier than the egg's. */
export function contentPurr(seconds = 1.2) {
  seconds = Math.max(0.05, Number(seconds) || 0.05); // (a length of nothing, or less, would throw: Web Audio wants times ahead)
  if (!ready()) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 260;
  const amp = ctx.createGain();
  amp.gain.value = 0.5;
  // the throb: about 24 a second
  const lfo = ctx.createOscillator();
  lfo.type = 'triangle';
  lfo.frequency.value = 22 + Math.random() * 5;
  const lg = ctx.createGain();
  lg.gain.value = 0.5;
  lfo.connect(lg).connect(amp.gain);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.5, t + 0.25);
  g.gain.setValueAtTime(0.5, t + seconds - 0.3);
  g.gain.linearRampToValueAtTime(0.0001, t + seconds);
  src.connect(lp).connect(amp).connect(g).connect(master);
  // and a faint voiced hum under it
  const hum = ctx.createOscillator();
  hum.type = 'sawtooth';
  hum.frequency.value = 95;
  const hlp = ctx.createBiquadFilter();
  hlp.type = 'lowpass';
  hlp.frequency.value = 300;
  const hg = ctx.createGain();
  hg.gain.value = 0.06;
  hum.connect(hlp).connect(hg).connect(amp);
  src.start(t, Math.random() * 0.5);
  lfo.start(t);
  hum.start(t);
  for (const n of [src, lfo, hum]) n.stop(t + seconds + 0.05);
}

/** A little burp. */
export function burp(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  const f = 150 + Math.random() * 60;
  o.frequency.setValueAtTime(f * 1.3, t);
  o.frequency.exponentialRampToValueAtTime(f * 0.8, t + 0.25);
  // the rasp
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 38;
  const lg = ctx.createGain();
  lg.gain.value = 0.6;
  const amp = ctx.createGain();
  amp.gain.value = 0.5;
  lfo.connect(lg).connect(amp.gain);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 700;
  bp.Q.value = 1.5;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.45 * strength, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  o.connect(amp).connect(bp).connect(g).connect(master);
  o.start(t);
  lfo.start(t);
  o.stop(t + 0.32);
  lfo.stop(t + 0.32);
}

/** Straining to go: a tight little grunt, then another. */
export function strain(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (const at of [0, 0.32]) {
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(520, t + at);
    o.frequency.linearRampToValueAtTime(610, t + at + 0.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t + at);
    g.gain.linearRampToValueAtTime(0.1 * strength, t + at + 0.04);
    g.gain.setValueAtTime(0.1 * strength, t + at + 0.16);
    g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.24);
    o.connect(g).connect(master);
    o.start(t + at);
    o.stop(t + at + 0.26);
    noise(t + at, 0.2, { type: 'bandpass', freq: 1400, q: 3, gain: 0.04 * strength, attack: 0.04 });
  }
}

/** Wind: a dry little toot from a healthy gut, a wet sputter from a sick one. wet 0–1. */
export function fart(wet = 0) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const dur = 0.18 + 0.25 * wet;
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  const f = 110 - 40 * wet + Math.random() * 30;
  o.frequency.setValueAtTime(f, t);
  o.frequency.linearRampToValueAtTime(f * (0.8 + 0.4 * Math.random()), t + dur);
  // flapping: faster and rougher when wet
  const lfo = ctx.createOscillator();
  lfo.type = 'square';
  lfo.frequency.value = 26 + 30 * wet;
  const lg = ctx.createGain();
  lg.gain.value = 0.5;
  const amp = ctx.createGain();
  amp.gain.value = 0.5;
  lfo.connect(lg).connect(amp.gain);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 500 + 400 * wet;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.32, t + 0.02);
  g.gain.setValueAtTime(0.3, t + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(amp).connect(lp).connect(g).connect(master);
  o.start(t);
  lfo.start(t);
  o.stop(t + dur + 0.02);
  lfo.stop(t + dur + 0.02);
  if (wet > 0.4) for (let i = 0; i < 3; i++) noise(t + 0.05 + i * 0.07, 0.05, { type: 'bandpass', freq: 600 + Math.random() * 500, q: 2, gain: 0.25 * wet });
}

/** A frog's tongue flicking out: a quick wet thwip. back: the sticky smack as it snaps home. */
export function tongue(back = false) {
  if (!ready()) return;
  const t = ctx.currentTime;
  if (back) {
    noise(t, 0.03, { freq: 1600, q: 3, gain: 0.3 });
    tone(t, 0.06, { freq: 420, endFreq: 260, gain: 0.15 });
    return;
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 6;
  f.frequency.setValueAtTime(600, t);
  f.frequency.exponentialRampToValueAtTime(3200, t + 0.08);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.35, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + 0.12);
}

/** A croak from a swelling throat sac: a low, rattling double pulse. */
export function croak() {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (const at of [0, 0.22]) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(240, t + at);
    o.frequency.linearRampToValueAtTime(190, t + at + 0.16);
    const lfo = ctx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.value = 45;
    const lg = ctx.createGain();
    lg.gain.value = 0.5;
    const amp = ctx.createGain();
    amp.gain.value = 0.5;
    lfo.connect(lg).connect(amp.gain);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 650;
    bp.Q.value = 2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t + at);
    g.gain.linearRampToValueAtTime(0.3, t + at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.18);
    o.connect(amp).connect(bp).connect(g).connect(master);
    o.start(t + at);
    lfo.start(t + at);
    o.stop(t + at + 0.2);
    lfo.stop(t + at + 0.2);
  }
}

/** A smouldering spot smothered: a short hiss of steam. */
export function fizzle(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.35 * strength + 0.1, { type: 'highpass', freq: 3500, gain: 0.3 * strength, attack: 0.01 });
  noise(t, 0.12, { type: 'bandpass', freq: 1200, q: 2, gain: 0.15 * strength });
}

/** A mushroom pulled up: a soft, fibrous tug and a pop. */
export function pluck() {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.08, { type: 'bandpass', freq: 700, q: 2, gain: 0.25, attack: 0.03 });
  tone(t + 0.08, 0.06, { freq: 600, endFreq: 1100, gain: 0.2 });
}

/**
 * One sung note, answering the bell: a pure, bell-pitched tone; a long one swells and trembles.
 * choir: sung by the heavenly choir instead.
 */
export function note(long = false, choir = false) {
  if (!ready()) return;
  if (choir) return choirChord(long ? 0.8 : 0.22, 1);
  const t = ctx.currentTime;
  const dur = long ? 0.8 : 0.18;
  const f = 1240 / 2; // an octave under the bell
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(f * 0.98, t);
  o.frequency.linearRampToValueAtTime(f, t + 0.04);
  const vib = ctx.createOscillator();
  vib.frequency.value = 6;
  const vg = ctx.createGain();
  vg.gain.value = long ? f * 0.012 : 0;
  vib.connect(vg).connect(o.frequency);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.14, t + (long ? 0.12 : 0.02));
  g.gain.setValueAtTime(0.14, t + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  vib.start(t);
  o.stop(t + dur + 0.05);
  vib.stop(t + dur + 0.05);
}

function choirChord(seconds, strength) {
  const t = ctx.currentTime;
  const root = 311; // E flat
  // a major chord spread over two octaves, each voice two slightly detuned singers
  for (const semis of [0, 4, 7, 12, 16, 19]) {
    const f = root * Math.pow(2, semis / 12);
    for (const detune of [-6, 7]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = detune;
      const vib = ctx.createOscillator();
      vib.frequency.value = 4.5 + Math.random();
      const vg = ctx.createGain();
      vg.gain.value = f * 0.006;
      vib.connect(vg).connect(o.frequency);
      // an "ah" vowel: two formants
      const f1 = ctx.createBiquadFilter();
      f1.type = 'bandpass';
      f1.frequency.value = 800;
      f1.Q.value = 3;
      const f2 = ctx.createBiquadFilter();
      f2.type = 'bandpass';
      f2.frequency.value = 1150;
      f2.Q.value = 4;
      const g = ctx.createGain();
      const peak = 0.035 * strength;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + Math.min(0.4, seconds * 0.4));
      g.gain.setValueAtTime(peak, t + seconds * 0.75);
      g.gain.linearRampToValueAtTime(0.0001, t + seconds + 0.3);
      o.connect(f1).connect(g);
      o.connect(f2).connect(g);
      g.connect(master);
      o.start(t);
      vib.start(t);
      o.stop(t + seconds + 0.4);
      vib.stop(t + seconds + 0.4);
    }
  }
  // and a shimmer above it
  for (let i = 0; i < 6; i++) tone(t + i * (seconds / 6), 0.5, { freq: 2490 * (1 + (i % 3) * 0.25), gain: 0.02 });
}

/** The heavenly choir: many voices swelling into a chord. */
export function choir(seconds = 2) {
  seconds = Math.max(0.3, Number(seconds) || 0.3); // (a length of nothing, or less, would throw)
  if (!ready()) return;
  choirChord(seconds, 1.2);
}

/** Clockwork: a dry little tick. */
export function tick() {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.012, { type: 'highpass', freq: 4000, gain: 0.12 });
  tone(t, 0.02, { freq: 2600, gain: 0.03 });
}

/** A gout of flame breathed out: a roaring whoosh. */
export function flameBreath() {
  if (!ready()) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(300, t);
  f.frequency.exponentialRampToValueAtTime(1800, t + 0.15);
  f.frequency.exponentialRampToValueAtTime(400, t + 0.55);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.5, t + 0.08);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.3);
  src.stop(t + 0.65);
  crackle(1, 0.2);
}

/** A cherub's coo: a soft, sweet, rising-and-falling little voice. sad: a falling one. */
export function coo(sad = false) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const f = 1500 + Math.random() * 200;
  tone(t, 0.25, { freq: sad ? f * 1.2 : f, endFreq: sad ? f * 0.6 : f * 1.25, gain: 0.07, attack: 0.04 });
  if (!sad) tone(t + 0.22, 0.2, { freq: f * 1.25, endFreq: f, gain: 0.05, attack: 0.03 });
}

/** A startled little squeak. */
export function squeak() {
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(t, 0.08, { freq: 2200, endFreq: 3200, type: 'triangle', gain: 0.1 });
}

/** A soft pop, a puff of feathers. */
export function featherPop() {
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(t, 0.05, { freq: 500, endFreq: 1400, gain: 0.25 });
  noise(t, 0.15, { type: 'lowpass', freq: 1500, gain: 0.2 });
}

/** The hole breaks through into the abyss: a deep, hollow exhale from far below. */
export function abyss() {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 2, { type: 'lowpass', freq: 220, gain: 0.35, attack: 0.4 });
  tone(t, 2, { freq: 55, endFreq: 40, gain: 0.25, attack: 0.3 });
}

/** Something falling down the hole: a fading whistle, and long after, a faint thud. */
export function abyssFall() {
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(t, 1.2, { freq: 900, endFreq: 200, type: 'triangle', gain: 0.05, attack: 0.05 });
  tone(t + 2.2, 0.2, { freq: 90, endFreq: 50, gain: 0.08 });
}

/** A roach skittering: a fast dry patter. */
export function skitter() {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (let i = 0; i < 8; i++) noise(t + i * 0.03, 0.012, { type: 'highpass', freq: 3500 + Math.random() * 2000, gain: 0.08 });
}

/** A small, relieved sigh after. */
export function sigh() {
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(t, 0.35, { freq: 1500, endFreq: 1050, type: 'triangle', gain: 0.06, attack: 0.05 });
  noise(t, 0.35, { type: 'bandpass', freq: 2200, q: 1, gain: 0.04, attack: 0.08 });
}

/** Stone grinding up out of the ground: a long low scrape with a deep thud at the end. */
export function grind(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (let i = 0; i < 6; i++) noise(t + i * 0.18, 0.22, { freq: 140 + Math.random() * 120, q: 2, gain: 0.3 * strength, attack: 0.05 });
  noise(t, 1.2, { type: 'lowpass', freq: 90, gain: 0.4 * strength, attack: 0.3 });
  tone(t + 1.1, 0.4, { freq: 70, endFreq: 38, gain: 0.5 * strength });
}

/** Something sliding down into sludge: a thick, sucking glug. */
export function glug(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (let i = 0; i < 3; i++) {
    const f = 120 + Math.random() * 60;
    tone(t + i * 0.09, 0.12, { freq: f, endFreq: f * 0.55, gain: 0.25 * strength });
  }
  noise(t, 0.12, { type: 'lowpass', freq: 500, gain: 0.2 * strength });
}

/** A stiff old banner torn from its bearer: cloth snapping and a rattle of the pole. */
export function bannerTear() {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (let i = 0; i < 4; i++) noise(t + i * 0.035, 0.03, { type: 'highpass', freq: 2400 + i * 300, gain: 0.3 });
  noise(t + 0.15, 0.08, { freq: 700, q: 3, gain: 0.2 });
}

/** A low, rattling growl: a rough buzz under a throaty rumble. */
export function growl(strength = 1, dur = 0.9) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(62, t);
  o.frequency.linearRampToValueAtTime(74, t + dur * 0.4);
  o.frequency.linearRampToValueAtTime(58, t + dur);
  const trem = ctx.createOscillator();
  trem.frequency.value = 23;
  const tremGain = ctx.createGain();
  tremGain.gain.value = 0.5;
  const amp = ctx.createGain();
  amp.gain.value = 0.5;
  trem.connect(tremGain).connect(amp.gain);
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 420;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.32 * strength, t + 0.12);
  g.gain.setValueAtTime(0.32 * strength, t + dur - 0.2);
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  o.connect(f).connect(amp).connect(g).connect(master);
  o.start(t);
  trem.start(t);
  o.stop(t + dur + 0.05);
  trem.stop(t + dur + 0.05);
  noise(t, dur, { type: 'bandpass', freq: 300, q: 2, gain: 0.12 * strength, attack: 0.1 });
}

/** A hound's howl from far off: rising, wavering, falling away. */
export function howl(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(330, t);
  o.frequency.exponentialRampToValueAtTime(560, t + 0.6);
  o.frequency.setValueAtTime(560, t + 1.3);
  o.frequency.exponentialRampToValueAtTime(240, t + 2.2);
  const vib = ctx.createOscillator();
  vib.frequency.value = 6;
  const vibGain = ctx.createGain();
  vibGain.gain.value = 9;
  vib.connect(vibGain).connect(o.frequency);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.14 * strength, t + 0.4);
  g.gain.setValueAtTime(0.14 * strength, t + 1.4);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 2.3);
  o.connect(g).connect(master);
  o.start(t);
  vib.start(t);
  o.stop(t + 2.4);
  vib.stop(t + 2.4);
}

/** A dog's yelp, struck. */
export function dogYelp() {
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(t, 0.14, { freq: 900, endFreq: 1500, type: 'triangle', gain: 0.18 });
  tone(t + 0.12, 0.18, { freq: 1300, endFreq: 600, type: 'triangle', gain: 0.12 });
}

/** Jaws closing on something: a wet, toothy snap. */
export function chomp(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.03, { type: 'highpass', freq: 2000, gain: 0.35 * strength });
  noise(t + 0.02, 0.08, { freq: 500, q: 1.5, gain: 0.3 * strength });
  squelch(0.25 * strength);
}

/** The ground splitting open onto Hell: a deep crack and a roar of fire. */
export function riftOpen(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.12, { type: 'lowpass', freq: 500, gain: 0.6 * strength });
  tone(t, 0.8, { freq: 55, endFreq: 30, gain: 0.5 * strength });
  noise(t + 0.1, 1.6, { type: 'bandpass', freq: 700, q: 0.7, gain: 0.25 * strength, attack: 0.4 });
}

/** A sharp, breathy intake: caught. */
export function gasp(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.28, { type: 'bandpass', freq: 1500, q: 1.2, gain: 0.32 * strength, attack: 0.05 });
  noise(t + 0.02, 0.22, { type: 'bandpass', freq: 2600, q: 2, gain: 0.12 * strength, attack: 0.06 });
}

/** Wet hide sliding over bone: a soft, sucking slither. */
export function slither(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.35, { type: 'lowpass', freq: 650, gain: 0.22 * strength, attack: 0.12 });
  noise(t + 0.05, 0.25, { type: 'bandpass', freq: 1800, q: 3, gain: 0.05 * strength, attack: 0.1 });
  if (Math.random() < 0.5) squelch(0.15 * strength);
}

/** A long, low, breathy sigh, falling away: content, and not quite decent. */
export function longSigh(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const n = ctx.createBufferSource();
  const len = Math.floor(ctx.sampleRate * 1.6);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  n.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 2.5;
  f.frequency.setValueAtTime(1100, t);
  f.frequency.exponentialRampToValueAtTime(420, t + 1.5);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.28 * strength, t + 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.55);
  n.connect(f).connect(g).connect(master);
  n.start(t);
  n.stop(t + 1.6);
  tone(t + 0.1, 1.2, { freq: 190, endFreq: 120, type: 'triangle', gain: 0.05 * strength, attack: 0.2 });
}

/** A thin, high whinny, trembling down. */
export function whinny(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(1300, t);
  o.frequency.exponentialRampToValueAtTime(700, t + 0.7);
  const vib = ctx.createOscillator();
  vib.frequency.value = 24;
  const vg = ctx.createGain();
  vg.gain.value = 70;
  vib.connect(vg).connect(o.frequency);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.1 * strength, t + 0.06);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
  o.connect(g).connect(master);
  o.start(t);
  vib.start(t);
  o.stop(t + 0.8);
  vib.stop(t + 0.8);
  noise(t, 0.4, { type: 'bandpass', freq: 2400, q: 2, gain: 0.04 * strength, attack: 0.05 });
}

/** Water falling into water: a soft trickle and a plink. */
export function trickle(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.5, { type: 'bandpass', freq: 1800 + Math.random() * 800, q: 1.5, gain: 0.05 * strength, attack: 0.1 });
  const f = 900 + Math.random() * 700;
  tone(t + Math.random() * 0.2, 0.08, { freq: f, endFreq: f * 1.6, type: 'sine', gain: 0.06 * strength });
}

/** A blade cutting the air: a quick falling whoosh. */
export function swish(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 3;
  f.frequency.setValueAtTime(3200, t);
  f.frequency.exponentialRampToValueAtTime(600, t + 0.22 * strength);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.22 * Math.min(1.5, strength), t + 0.05);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25 * strength);
  src.connect(f).connect(g).connect(master);
  src.start(t);
  src.stop(t + 0.3 * strength + 0.05);
}

/** A thin, hollow low: a starved cow's moo. */
export function moo(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const dur = 1.1;
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(120, t);
  o.frequency.linearRampToValueAtTime(150, t + 0.35);
  o.frequency.exponentialRampToValueAtTime(95, t + dur);
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(400, t);
  f.frequency.linearRampToValueAtTime(900, t + 0.3);
  f.frequency.exponentialRampToValueAtTime(300, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.16 * strength, t + 0.15);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f).connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

/** A shimmer: a cluster of high, bright bells, beating softly, with a sparkle of air. */
export function shimmer(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const base = [1568, 1976, 2349, 2637, 3136];
  for (let i = 0; i < base.length; i++) {
    const at = t + i * 0.06 + Math.random() * 0.03;
    const f = base[i] * (1 + (Math.random() - 0.5) * 0.004);
    tone(at, 0.9, { freq: f, type: 'sine', gain: 0.05 * strength, attack: 0.04 });
    tone(at, 0.9, { freq: f * 1.003, type: 'sine', gain: 0.04 * strength, attack: 0.04 }); // (the beating)
  }
  noise(t, 0.8, { type: 'highpass', freq: 6000, gain: 0.05 * strength, attack: 0.2 });
}

/** A hunting horn: a long, low, brassy call, rising a little and falling away. */
export function horn(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const dur = 1.4;
  for (const [mult, gain] of [
    [1, 0.14],
    [2, 0.06],
    [3, 0.03],
  ]) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(150 * mult, t);
    o.frequency.linearRampToValueAtTime(172 * mult, t + 0.25);
    o.frequency.linearRampToValueAtTime(165 * mult, t + dur * 0.8);
    o.frequency.exponentialRampToValueAtTime(120 * mult, t + dur);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(700, t);
    f.frequency.linearRampToValueAtTime(1400, t + 0.3);
    f.frequency.linearRampToValueAtTime(600, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain * strength, t + 0.12);
    g.gain.setValueAtTime(gain * strength, t + dur * 0.75);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}


/**
 * One brassy note on a big horn, a tuba-like blat: a quick scoop up into the pitch, a fat buzzing
 * tone through a mouth that opens and closes, a short fall.
 */
function tubaNote(t, freq, dur, strength) {
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(freq * 0.94, t);
  o.frequency.exponentialRampToValueAtTime(freq, t + 0.03);
  const sub = ctx.createOscillator();
  sub.type = 'square';
  sub.frequency.setValueAtTime(freq * 0.5 * 0.94, t);
  sub.frequency.exponentialRampToValueAtTime(freq * 0.5, t + 0.03);
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.Q.value = 3;
  f.frequency.setValueAtTime(250, t);
  f.frequency.linearRampToValueAtTime(900 + freq * 2, t + 0.04);
  f.frequency.exponentialRampToValueAtTime(320, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.16 * strength, t + 0.02);
  g.gain.setValueAtTime(0.13 * strength, t + dur * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const sg = ctx.createGain();
  sg.gain.value = 0.35;
  o.connect(f);
  sub.connect(sg).connect(f);
  f.connect(g).connect(master);
  o.start(t);
  sub.start(t);
  o.stop(t + dur + 0.05);
  sub.stop(t + dur + 0.05);
}

// The tune: the creeping theme of Grieg's "In the Hall of the Mountain King" (1875, public
// domain), low on the minstrel's horn. [semitones above B1, length in eighths]
const MOUNTAIN_KING = [
  [0, 1], [2, 1], [3, 1], [5, 1], [7, 1], [3, 1], [7, 2],
  [6, 1], [2, 1], [6, 2], [5, 1], [1, 1], [5, 2],
  [0, 1], [2, 1], [3, 1], [5, 1], [7, 1], [3, 1], [7, 1], [12, 1],
  [10, 1], [7, 1], [3, 1], [7, 1], [10, 2], [-1, 2],
];

/**
 * The minstrel plays the tune once through on his horn, `eighthsPerSec` fast. Returns how long it
 * takes (seconds), and calls onBeat(i, at) for each note as it's scheduled (at: seconds from now).
 */
export function tubaRiff(eighthsPerSec = 4, strength = 1, onBeat = null) {
  eighthsPerSec = Math.max(0.5, Number(eighthsPerSec) || 4); // (no tempo at all would make its times infinite)
  if (!ready()) return (MOUNTAIN_KING.reduce((n, [, l]) => n + l, 0) / eighthsPerSec);
  const t0 = ctx.currentTime + 0.05;
  let at = 0;
  for (const [i, [step, len]] of MOUNTAIN_KING.entries()) {
    const dur = len / eighthsPerSec;
    if (step >= 0) tubaNote(t0 + at, 61.74 * 2 ** (step / 12), dur * 0.82, strength);
    onBeat?.(i, at);
    at += dur;
  }
  return at;
}

/** A short honk on the horn: one blat, and a lower one. */
export function hornHonk(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  tubaNote(t, 92.5, 0.18, strength);
  tubaNote(t + 0.2, 61.74, 0.3, strength);
}


// ------------------------------------------------------------------ the bag, the abyss, the church bell

/** Something stowed in the bag: a soft leathery flump, and the drawstring pulled. */
export function bagStow() {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.18, { type: 'lowpass', freq: 500, gain: 0.35 });
  tone(t, 0.12, { freq: 120, endFreq: 70, gain: 0.25 });
  noise(t + 0.12, 0.1, { freq: 2400, q: 3, gain: 0.08 });
}

/** The bag opened or shut: leather creaking, a rustle. */
export function bagOpen(open = true) {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.16, { freq: open ? 1400 : 900, q: 2, gain: 0.12, attack: 0.03 });
  tone(t, 0.12, { freq: open ? 180 : 140, endFreq: open ? 240 : 110, type: 'triangle', gain: 0.05 });
}

/** Dropped down the hole: a thin whistle, fading as it falls away into the dark. sec: how long. */
export function abyssDrop(sec = 3) {
  sec = Math.max(0.05, Number(sec) || 0.05); // (a length of nothing, or less, would throw: Web Audio wants times ahead)
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(t, sec, { freq: 700, endFreq: 140, type: 'triangle', gain: 0.045, attack: 0.08 });
  noise(t, sec * 0.8, { type: 'bandpass', freq: 600, q: 4, gain: 0.04, attack: 0.3 });
}

/**
 * Far, far below, it lands: faint, and echoing up the shaft. kind: 'metal' (a clink),
 * 'soft' (a little thump), or 'wood' (a clatter).
 */
export function farLanding(kind = 'soft') {
  if (!ready()) return;
  const t = ctx.currentTime;
  const out = echoShaft({ delay: 0.36, feedback: 0.55, cutoff: 700, wet: 0.9, life: 6 });
  if (kind === 'metal') {
    tone(t, 0.25, { freq: 1500, endFreq: 1480, gain: 0.035, out });
    tone(t, 0.15, { freq: 3100, gain: 0.012, out });
  } else if (kind === 'wood') {
    for (let i = 0; i < 3; i++) noise(t + i * 0.05, 0.04, { freq: 800, q: 3, gain: 0.05, out });
    tone(t, 0.1, { freq: 160, endFreq: 100, gain: 0.05, out });
  } else {
    tone(t, 0.14, { freq: 80, endFreq: 45, gain: 0.08, out });
    noise(t, 0.08, { type: 'lowpass', freq: 400, gain: 0.05, out });
  }
}

/**
 * The hand bell landing far below: it rings, and the ringing comes back up the shaft and doesn't
 * die away but swells, deeper and deeper, as if the earth were ringing with it. sec: how long.
 */
export function bellBelow(sec = 4) {
  sec = Math.max(0.05, Number(sec) || 0.05); // (a length of nothing, or less, would throw: Web Audio wants times ahead)
  if (!ready()) return;
  const t = ctx.currentTime;
  const out = echoShaft({ delay: 0.42, feedback: 0.82, cutoff: 1100, wet: 1, life: sec + 6 });
  tone(t, 1.2, { freq: 1240, endFreq: 1236, gain: 0.05, out });
  tone(t, 0.8, { freq: 1240 * 2.76, gain: 0.015, out });
  // the earth taking up the note, an octave and more below, growing
  for (const [f, g, at] of [
    [310, 0.06, 0.6],
    [155, 0.09, 1.4],
    [77.5, 0.12, 2.2],
  ]) {
    const o = ctx.createOscillator();
    o.frequency.value = f;
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(0, t + at);
    gn.gain.linearRampToValueAtTime(g, t + sec);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + sec + 3);
    o.connect(gn).connect(out);
    o.start(t + at);
    o.stop(t + sec + 3.1);
  }
}

/** The ground shaking: a deep, grinding rumble, and stones knocking. sec: how long. */
export function quake(sec = 3) {
  sec = Math.max(0.05, Number(sec) || 0.05); // (a length of nothing, or less, would throw: Web Audio wants times ahead)
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, sec, { type: 'lowpass', freq: 140, gain: 0.6, attack: 0.5 });
  tone(t, sec, { freq: 32, endFreq: 26, type: 'sawtooth', gain: 0.12, attack: 0.6 });
  for (let i = 0; i < Math.floor(sec * 4); i++) {
    noise(t + Math.random() * sec, 0.05, { freq: 300 + Math.random() * 500, q: 2, gain: 0.12 });
  }
}

/**
 * The church bell: one deep stroke, the hum below and the strike note above, with the bell's
 * minor-third tierce, ringing long.
 */
export function churchBell(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const base = 196; // the strike note (G3); the hum an octave below
  const out = echoShaft({ delay: 0.55, feedback: 0.35, cutoff: 1200, wet: 0.5, life: 12 });
  for (const [mult, g, dur] of [
    [0.5, 0.2, 9],
    [1, 0.16, 7],
    [1.2, 0.09, 5],
    [1.5, 0.05, 4],
    [2, 0.06, 3.5],
    [2.5, 0.025, 2.5],
    [3, 0.02, 2],
  ]) {
    tone(t, dur, { freq: base * mult, endFreq: base * mult * 0.997, gain: g * strength, out, attack: 0.004 });
  }
  noise(t, 0.05, { freq: 2000, q: 1, gain: 0.15 * strength, out }); // the clapper's clang
}


// ------------------------------------------------------------------ up close: a picky beest

/** Sniffing at what's held out to it: two quick, wet little intakes of breath. */
export function sniff(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (const at of [0, 0.13]) noise(t + at, 0.07, { type: 'bandpass', freq: 2600, q: 2, gain: 0.08 * strength, attack: 0.02 });
}

/** Turning food down in disgust: a spitting "pthh" and a little sour grunt. */
export function spurn() {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.12, { type: 'highpass', freq: 1800, gain: 0.18, attack: 0.004 });
  tone(t + 0.05, 0.16, { freq: 240, endFreq: 150, type: 'triangle', gain: 0.08 });
}


/** Turning down food it doesn't want: a closed-mouthed, falling "mm-mm" and a little huff. */
export function refuseFood() {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (const [at, f] of [
    [0, 330],
    [0.2, 250],
  ]) {
    tone(t + at, 0.14, { freq: f, endFreq: f * 0.85, type: 'triangle', gain: 0.09, attack: 0.02 });
    noise(t + at, 0.1, { type: 'lowpass', freq: 600, gain: 0.03, attack: 0.02 });
  }
  noise(t + 0.38, 0.12, { type: 'bandpass', freq: 1200, q: 1.5, gain: 0.06 });
}

/** A sigil spoken: a low, many-voiced intoning, rising, with a bright shimmer on top. */
export function sigil() {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (const [f, g] of [
    [146.8, 0.12],
    [220, 0.09],
    [293.7, 0.06],
  ]) {
    tone(t, 1.1, { freq: f * 0.92, endFreq: f * 1.06, type: 'sawtooth', gain: g * 0.5, attack: 0.15 });
  }
  for (let i = 0; i < 5; i++) tone(t + 0.4 + i * 0.07, 0.4, { freq: 1800 + i * 240, endFreq: 2400 + i * 300, type: 'triangle', gain: 0.03 });
}

/** A sustained, eerie tone that holds the dead still: two close pitches beating slowly. */
export function sigilTone(seconds = 10) {
  seconds = Math.max(1.5, Number(seconds) || 1.5); // (it swells in over 0.8 s and fades over 1 s: any shorter and its times would run backwards, and throw)
  if (!ready()) return;
  const t = ctx.currentTime;
  for (const f of [392, 395.5, 784.5]) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(f > 700 ? 0.03 : 0.08, t + 0.8);
    g.gain.setValueAtTime(f > 700 ? 0.03 : 0.08, t + seconds - 1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + seconds + 0.1);
  }
}

/** An explosion: a crack, a deep thump and a rumble of debris. */
export function blast(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.08, { type: 'highpass', freq: 1200, gain: 0.5 * strength });
  tone(t, 0.6, { freq: 110, endFreq: 30, type: 'sine', gain: 0.6 * strength });
  noise(t + 0.03, 0.9, { freq: 300, q: 0.7, gain: 0.35 * strength, attack: 0.02 });
}

/** A page torn out: a short, dry rip. */
export function tear() {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (let i = 0; i < 5; i++) noise(t + i * 0.025, 0.03, { type: 'highpass', freq: 2500 + Math.random() * 2000, gain: 0.18 });
}

/** A page turned: a soft papery flip. */
export function pageTurn() {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.12, { type: 'bandpass', freq: 3200, q: 0.8, gain: 0.08, attack: 0.03 });
}

/** The beest calling out, off the screen and in danger: a shrill, rising cry, from its side (−1 … 1). */
export function cry(side = 0) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (pan) {
    pan.pan.value = side;
    pan.connect(master);
  }
  const out = pan ?? master;
  for (let i = 0; i < 3; i++) {
    const t0 = t + i * 0.16;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(1100 + i * 80, t0);
    o.frequency.exponentialRampToValueAtTime(1900 + i * 120, t0 + 0.1);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.13);
    o.connect(g).connect(out);
    o.start(t0);
    o.stop(t0 + 0.15);
  }
}

/** The fruit merchant's hoot: a soft, breathy two-note owl's call (n of them, a little apart). */
export function hoot(n = 1, strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (let i = 0; i < n; i++) {
    const at = t + i * 0.5;
    tone(at, 0.16, { freq: 410, endFreq: 390, gain: 0.18 * strength, attack: 0.04 });
    tone(at + 0.22, 0.42, { freq: 380, endFreq: 330, gain: 0.22 * strength, attack: 0.06 });
    noise(at + 0.22, 0.3, { freq: 700, q: 1.5, gain: 0.04 * strength });
  }
}

/** Its excited little hoots, quick and rising (a sale). */
export function hootHoot(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (let i = 0; i < 4; i++) tone(t + i * 0.13, 0.1, { freq: 420 + i * 40, endFreq: 400 + i * 40, gain: 0.16 * strength, attack: 0.02 });
}

/** Something picked up: a small, soft "tup", like a fingertip lifting a thing off a table. */
export function tup(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(t, 0.05, { freq: 520, endFreq: 300, gain: 0.16 * strength, attack: 0.002 });
  noise(t, 0.025, { freq: 1800, q: 2, gain: 0.05 * strength });
}

// ------------------------------------------------------------------ the band (5d, the band)

// The tunes, as [semitones above its home note (null: a rest), length in units]. All three are
// long out of copyright; these are the band's own rough arrangements.
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10, 11]; // (with the raised seventh for its leading note)
// Sankta Lucia's two halves (semitones above A4, eighths): "Natten går tunga fjät…" and "Då i vårt
// mörka hus…", the second without its last two bars
// Midnatt råder's opening, which its "tipp tapp" comes back to (semitones above E♭4, sixteenths)
const MIDNATT_TIPP = [[0, 2], [4, 2], [0, 2], [4, 2], [0, 1], [-1, 1], [0, 1], [2, 1], [4, 2], [0, 2]];
const LUCIA_A = [
  [7, 2], [7, 3], [12, 1], [12, 1], [11, 1], [11, 4],
  [5, 2], [5, 3], [9, 1], [9, 1], [7, 1], [7, 4],
  [4, 2], [9, 2], [7, 2], [6, 1], [7, 1], [5, 4],
  [5, 2], [4, 2], [2, 2], [9, 2], [7, 4],
];
const LUCIA_B = [
  [16, 2], [14, 2], [12, 2], [11, 1], [9, 1], [14, 4],
  [14, 2], [12, 2], [9, 2], [6, 1], [7, 1], [12, 4],
  [16, 1], [12, 1], [12, 1], [7, 1], [7, 1], [4, 1], [5, 1], [14, 1], [14, 4],
];
export const SONGS = {
  // Grieg, "In the Hall of the Mountain King" (1875): the minstrel's, in eighths, from B1
  mountain: { home: 61.74, perBar: 8, perBeat: 2, scale: MINOR, notes: MOUNTAIN_KING.map(([s, l]) => [s < 0 ? null : s, l]) },
  // Mussorgsky, "Night on Bald Mountain" (1867): the pipes', in sixteenths, from D4. The whirling
  // figure climbing three times, the plunge, and the brass call
  bald: {
    home: 293.66,
    perBar: 16,
    perBeat: 4,
    scale: MINOR,
    notes: [
      [0, 1], [2, 1], [3, 1], [2, 1], [0, 1], [-1, 1], [0, 1], [2, 1],
      [3, 1], [5, 1], [7, 1], [5, 1], [3, 1], [2, 1], [3, 1], [5, 1],
      [7, 1], [8, 1], [10, 1], [8, 1], [7, 1], [6, 1], [7, 1], [8, 1],
      [12, 2], [10, 1], [8, 1], [7, 1], [5, 1], [3, 1], [2, 1],
      [0, 6], [3, 2], [2, 4], [-1, 4],
      [0, 1], [2, 1], [3, 1], [2, 1], [0, 1], [-1, 1], [0, 2], [-5, 4], [0, 4],
    ],
  },
  // Handel, the "Hallelujah" chorus from Messiah (1741): the harpist's, in sixteenths, from D4
  messiah: {
    home: 293.66,
    perBar: 16,
    perBeat: 4,
    scale: MAJOR,
    notes: [
      [12, 6], [7, 2], [9, 2], [7, 2], [null, 2], [12, 1], [7, 1],
      [9, 2], [7, 2], [null, 2], [12, 1], [12, 1], [12, 2], [12, 2], [null, 2], [12, 1], [12, 1],
      [12, 2], [12, 2], [null, 2], [14, 1], [14, 1], [14, 2], [14, 2], [null, 2], [16, 1], [16, 1],
      [16, 2], [14, 2], [null, 2], [7, 2], [9, 2], [11, 2], [12, 4],
    ],
  },
  // A Delightful Julafton (5.J). "Staffan var en stalledräng" (traditional Swedish), the minor tune
  // sung at Lucia, on the minstrel's tuba: in eighths, from F2. Taken down by ear (pitch-tracked)
  // from Hurumbarna's recording, both verses agreeing; it ends on the second, as sung, and then
  // comes home to F.
  staffan: {
    home: 87.31,
    perBar: 8,
    perBeat: 2,
    scale: MINOR,
    notes: [
      [0, 2], [0, 2], [0, 2], [-1, 2], [0, 2], [3, 2], [7, 2], [5, 1], [3, 1], [0, 4], [0, 4], [0, 4],
      [-1, 2], [-1, 2], [2, 2], [2, 2], [5, 2], [5, 2], [2, 2], [2, 2], [3, 2], [2, 2], [0, 2], [0, 2], [0, 4], [0, 4], [-1, 2], [null, 4],
      [0, 2], [0, 2], [-2, 2], [3, 2], [5, 2], [7, 2], [8, 2], [8, 3], [7, 1], [5, 2], [3, 2], [2, 2], [0, 2], [3, 2], [2, 2], [2, 2], [0, 4],
    ],
  },
  // "Tomtarnas julnatt" ("Midnatt råder": Vilhelm Sefve-Svensson, 1898, public domain), for the
  // tuba and the choir together: in sixteenths, 2/4, from E♭4. Taken down by ear (pitch-tracked)
  // from a recording the developer supplied: the verse's two lines (each a bar's tail after it), then
  // "tipp tapp, tipp tapp, tippe tippe tipp tapp, tipp, tipp, tapp".
  midnatt: {
    home: 311.13,
    perBar: 8,
    perBeat: 4,
    scale: MAJOR,
    notes: [
      ...MIDNATT_TIPP,
      [7, 2], [4, 2], [5, 2], [2, 2], [0, 4], [2, 2], [2, 2],
      [2, 2], [-3, 2], [2, 2], [-3, 2], [2, 1], [1, 1], [2, 1], [4, 1], [5, 2], [2, 2],
      [9, 2], [5, 2], [7, 2], [4, 2], [5, 2], [2, 2], [0, 4],
      ...MIDNATT_TIPP,
      [7, 4], [7, 4], [0, 8],
    ],
  },
  // "Sankta Lucia", as the Lucia procession sings it (Cottrau's "Santa Lucia", 1849, public domain):
  // the verse once through, its first half and then "…Sankta Lucia, Sankta Lucia" to close; slow, a
  // choir leading. In eighths, 3/4, from A4. Notes after John Chambers's transcription.
  lucia: {
    home: 440,
    perBar: 6,
    perBeat: 2,
    scale: MAJOR,
    notes: [...LUCIA_A, ...LUCIA_B, [14, 2], [16, 3], [14, 1], [14, 2], [12, 4]],
  },
};

/** How long a tune takes at `unitsPerSec`. */
export function songLength(key, unitsPerSec) {
  return SONGS[key].notes.reduce((n, [, l]) => n + l, 0) / Math.max(0.5, unitsPerSec);
}

/** A third below, in the tune's scale. */
function thirdBelow(semis, scale) {
  const oct = Math.floor(semis / 12);
  const pc = ((semis % 12) + 12) % 12;
  const degs = scale.filter((d) => d !== 11 || scale.length === 7); // (step on the natural seventh)
  let i = 0;
  for (let k = 0; k < degs.length; k++) if (Math.abs(degs[k] - pc) < Math.abs(degs[i] - pc)) i = k;
  let j = i - 2;
  let o = oct;
  if (j < 0) {
    j += degs.length;
    o--;
  }
  return o * 12 + degs[j];
}

function voiceGain(t, dur, peak, { attack = 0.01, release = 0.05, out = master } = {}) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, t + Math.max(attack, dur - release));
  g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.01);
  g.connect(out);
  return g;
}

function osc(type, freq, t, dur, into, detune = 0) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.detune.value = detune;
  o.connect(into);
  o.start(t);
  o.stop(t + dur + 0.05);
  return o;
}

/** The pipes' chanter: reedy and nasal, with a high grace note flicked in at the start. */
function chanterNote(t, f, dur, str) {
  const g = voiceGain(t, dur, 0.06 * str, { attack: 0.008, release: 0.02 });
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = f * 2.2;
  bp.Q.value = 0.9;
  bp.connect(g);
  const o = osc('sawtooth', f, t, dur, bp);
  osc('square', f, t, dur, bp, 4);
  if (dur > 0.09) {
    // the grace note: a flick up to high G before the note proper
    o.frequency.setValueAtTime(783.99, t);
    o.frequency.setValueAtTime(f, t + 0.028);
  }
}

/** The pipes' drones: the home note and its fifth, low, steady, swelling in and out. */
function droneNotes(t, f, dur, str) {
  const g = voiceGain(t, dur, 0.026 * str, { attack: 0.4, release: 0.4 });
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1100;
  lp.connect(g);
  osc('sawtooth', f, t, dur, lp, -3);
  osc('sawtooth', f * 1.5, t, dur, lp, 3);
  osc('sawtooth', f / 2, t, dur, lp);
}

/** The harp: a pluck, bright and quickly fading. */
function harpPluck(t, f, dur, str) {
  const ring = Math.min(1.6, Math.max(0.35, dur * 3));
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.09 * str, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + ring);
  g.connect(master);
  osc('triangle', f, t, ring, g);
  const h = ctx.createGain();
  h.gain.value = 0.3;
  h.connect(g);
  osc('sine', f * 2, t, ring * 0.6, h);
}

/** The hurdy-gurdy: a buzzing, rosined wheel on a string. */
function gurdyNote(t, f, dur, str) {
  const g = voiceGain(t, dur, 0.035 * str, { attack: 0.03, release: 0.04 });
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2400;
  lp.connect(g);
  osc('sawtooth', f, t, dur, lp, -6);
  osc('sawtooth', f, t, dur, lp, 6);
  noise(t, dur, { freq: f * 3, q: 6, gain: 0.025 * str, attack: 0.02 });
}

/** The drum: a deep stroke (an accented one louder, with a rattle). */
function drumHit(t, accent) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(accent ? 0.3 : 0.18, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
  g.connect(master);
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(accent ? 120 : 140, t);
  o.frequency.exponentialRampToValueAtTime(50, t + 0.25);
  o.connect(g);
  o.start(t);
  o.stop(t + 0.4);
  noise(t, 0.06, { type: 'lowpass', freq: accent ? 900 : 500, gain: accent ? 0.12 : 0.06 });
}

/** The singing backside's singers: an "ah", a little wobbly. */
function singAh(t, f, dur, str) {
  const g = voiceGain(t, dur, 0.05 * str, { attack: 0.05, release: 0.08 });
  const f1 = ctx.createBiquadFilter();
  f1.type = 'bandpass';
  f1.frequency.value = 750;
  f1.Q.value = 3;
  const f2 = ctx.createBiquadFilter();
  f2.type = 'bandpass';
  f2.frequency.value = 1150;
  f2.Q.value = 4;
  f1.connect(g);
  f2.connect(g);
  for (const d of [-7, 8]) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = f;
    o.detune.value = d;
    const vib = ctx.createOscillator();
    vib.frequency.value = 5 + Math.random();
    const vg = ctx.createGain();
    vg.gain.value = f * 0.008;
    vib.connect(vg).connect(o.frequency);
    o.connect(f1);
    o.connect(f2);
    o.start(t);
    vib.start(t);
    o.stop(t + dur + 0.1);
    vib.stop(t + dur + 0.1);
  }
}

const VOICES = { horn: tubaNote, chanter: chanterNote, drone: droneNotes, harp: harpPluck, gurdy: gurdyNote, sing: singAh };

/**
 * The band plays a tune once through, `unitsPerSec` fast. parts: [{ role, voice, strength }]:
 * role 'melody' (the tune), 'octave' (the tune an octave up), 'bass' (low, a note a half-bar),
 * 'drone' (the home note and fifth throughout), 'harmony' (a third below the tune), 'chords' (a
 * rolled chord each bar, on the harp) or 'drum' (a stroke a beat). voice: horn, chanter, drone,
 * harp, gurdy, sing. Returns how long it takes (seconds).
 */
export function playSong(key, unitsPerSec, parts) {
  const song = SONGS[key];
  const ups = Math.max(0.5, Number(unitsPerSec) || 4);
  const total = song.notes.reduce((n, [, l]) => n + l, 0) / ups;
  if (!ready()) return total;
  const t0 = ctx.currentTime + 0.05;
  const hz = (semis, shift = 0) => song.home * 2 ** ((semis + shift) / 12);
  // when each note falls, in units
  const timed = [];
  let u = 0;
  for (const [s, l] of song.notes) {
    timed.push({ s, at: u, len: l });
    u += l;
  }
  const firstIn = (from, to) => timed.find((n) => n.s !== null && n.at >= from && n.at < to) ?? timed.filter((n) => n.s !== null && n.at < to).pop();
  // (the minstrel's tune is already down low; the others sit an octave or two above the bass)
  const low = key === 'mountain' || key === 'staffan' ? 0 : -24;
  for (const part of parts) {
    const voice = VOICES[part.voice];
    const str = part.strength ?? 1;
    if (part.role === 'drum') {
      for (let b = 0; b < u; b += song.perBeat) drumHit(t0 + b / ups, b % song.perBar === 0);
      continue;
    }
    if (part.role === 'drone') {
      droneNotes(t0, hz(0, low + (key === 'mountain' ? 12 : 0)), total, str);
      continue;
    }
    if (part.role === 'bass' || part.role === 'chords') {
      const step = part.role === 'bass' ? song.perBar / 2 : song.perBar;
      for (let b = 0; b < u; b += step) {
        const n = firstIn(b, b + step);
        if (!n) continue;
        const dur = Math.min(step, u - b) / ups;
        const root = n.s + low + (part.role === 'chords' ? 12 : 0);
        if (part.role === 'bass') voice(t0 + b / ups, hz(root), dur * 0.9, str);
        else {
          const third = song.scale === MAJOR ? 4 : 3;
          [0, third, 7, 12].forEach((iv, k) => voice(t0 + b / ups + k * 0.045, hz(root + iv), dur, str * 0.7));
        }
      }
      continue;
    }
    for (const n of timed) {
      if (n.s === null) continue;
      const dur = n.len / ups;
      let s = n.s;
      s += part.shift ?? 0; // (a part an octave or two away: the tuba under the choir)
      if (part.role === 'octave') s += key === 'mountain' ? 24 : 12;
      else if (part.role === 'harmony') s = thirdBelow(n.s, song.scale) + (key === 'mountain' || key === 'staffan' ? 24 : 0);
      else if (part.role === 'melody' && key === 'mountain' && part.voice !== 'horn') s += 24;
      voice(t0 + n.at / ups, hz(s), dur * (part.voice === 'harp' ? 1 : 0.9), str);
    }
  }
  return total;
}

/** A player's note when tapped: a squeal of pipes, a harp string, a drum stroke, a wheeze… */
export function bandTap(kind) {
  if (!ready()) return;
  const t = ctx.currentTime;
  if (kind === 'pipes') chanterNote(t, 440, 0.35, 1);
  else if (kind === 'harpist') [0, 4, 7].forEach((s, k) => harpPluck(t + k * 0.06, 587.33 * 2 ** (s / 12), 0.5, 1));
  else if (kind === 'gurdy') gurdyNote(t, 220, 0.4, 1);
  else if (kind === 'drummer') drumHit(t, true);
  else if (kind === 'backside') singAh(t, 330, 0.5, 1);
  else if (kind === 'ears') {
    tone(t, 0.9, { freq: 2400, endFreq: 2300, type: 'sine', gain: 0.03 });
    tone(t, 0.6, { freq: 3610, type: 'sine', gain: 0.012 });
  }
}

/** The bagpipe, filling and wheezing (as it comes alive, or begins). */
export function bagWheeze(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.5, { freq: 900, q: 1.5, gain: 0.08 * strength, attack: 0.1 });
  tone(t + 0.15, 0.5, { freq: 220, endFreq: 330, type: 'sawtooth', gain: 0.03 * strength });
}

/**
 * One line of a chant hummed far down a shaft, very faint: a low closed-mouth voice (a soft buzz
 * through a nasal "mm"), gliding note to note, echoing up. `notes`: [Hz, beats]; `beat`: seconds.
 * Returns a function that stops it early.
 */
export function humLine(notes, { beat = 0.6, gain = 0.02 } = {}) {
  if (!ready()) return () => {};
  const t = ctx.currentTime + 0.05;
  const len = notes.reduce((a, [, b]) => a + b, 0) * beat;
  const out = echoShaft({ delay: 0.42, feedback: 0.5, cutoff: 600, wet: 0.7, life: len + 8 });
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  const o2 = ctx.createOscillator(); // (a second, a hair off, for breath)
  o2.type = 'triangle';
  const vib = ctx.createOscillator();
  vib.frequency.value = 4.6;
  const vibAmt = ctx.createGain();
  vibAmt.gain.value = 1.6;
  vib.connect(vibAmt);
  vibAmt.connect(o.frequency);
  vibAmt.connect(o2.frequency);
  // the closed mouth: little above the nose's ring
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 520;
  lp.Q.value = 0.7;
  const nasal = ctx.createBiquadFilter();
  nasal.type = 'peaking';
  nasal.frequency.value = 260;
  nasal.Q.value = 3;
  nasal.gain.value = 9;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.6);
  o.connect(lp);
  o2.connect(lp);
  lp.connect(nasal).connect(g).connect(out);
  let at = t;
  for (const [f, b] of notes) {
    o.frequency.setTargetAtTime(f, at, 0.05);
    o2.frequency.setTargetAtTime(f * 1.003, at, 0.05);
    // (each syllable leant into a little, as a chant does)
    g.gain.setTargetAtTime(gain * 1.15, at, 0.06);
    g.gain.setTargetAtTime(gain, at + 0.15, 0.1);
    at += b * beat;
  }
  g.gain.setTargetAtTime(0, at - 0.3, 0.35);
  const end = at + 1.5;
  for (const n of [o, o2, vib]) {
    n.start(t);
    n.stop(end);
  }
  return () => {
    const now = ctx.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setTargetAtTime(0, now, 0.15);
    for (const n of [o, o2, vib]) n.stop(now + 0.8);
  };
}

/** A blunderbuss going off: a flat crack, a boom and a rattle of shot. */
export function gunshot(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.05, { type: 'highpass', freq: 1800, q: 0.7, gain: 0.7 * strength });
  noise(t, 0.35, { type: 'lowpass', freq: 700, q: 0.8, gain: 0.9 * strength, attack: 0.003 });
  tone(t, 0.3, { freq: 110, endFreq: 38, gain: 0.6 * strength });
  for (let i = 0; i < 4; i++) noise(t + 0.06 + Math.random() * 0.12, 0.02, { type: 'bandpass', freq: 3000 + Math.random() * 2000, q: 3, gain: 0.12 * strength });
}

/** A little arcade jingle: a quick rising run of square-wave blips, for a nice shot. */
export function arcade(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  [988, 1319, 1568, 1976].forEach((f, i) => tone(t + i * 0.06, i === 3 ? 0.22 : 0.07, { freq: f, type: 'square', gain: 0.05 * strength }));
}

// ------------------------------------------------------------------ A Delightful Julafton (5.J)

/** The bell's echo: the same stroke coming back again and again, softer and duller each time. */
export function bellEcho(strength = 1) {
  if (!ready()) return;
  const t0 = ctx.currentTime + 0.4;
  const base = 1240;
  for (let i = 0; i < 6; i++) {
    const t = t0 + i * 0.42;
    const k = strength * 0.62 ** (i + 1);
    tone(t, 1.4, { freq: base, endFreq: base * 0.998, gain: 0.16 * k });
    tone(t, 1.0, { freq: base * 0.5, endFreq: base * 0.499, gain: 0.06 * k });
    if (i < 2) tone(t, 0.6, { freq: base * 2.76, gain: 0.04 * k });
  }
}

/** Wood and plaster giving way: a low rumble, a patter of crumbs. */
export function crumble(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 1.2, { type: 'lowpass', freq: 260, q: 0.8, gain: 0.45 * strength, attack: 0.08 });
  for (let i = 0; i < 14; i++) noise(t + Math.random() * 1.1, 0.05, { freq: 900 + Math.random() * 2400, q: 4, gain: 0.1 * strength });
}

/** Sleigh bells: a shake of little jingles. */
export function jingle(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  for (let i = 0; i < 10; i++) {
    const at = t + i * 0.06 + Math.random() * 0.03;
    const f = 3200 + Math.random() * 2600;
    tone(at, 0.18, { freq: f, endFreq: f * 0.99, type: 'triangle', gain: 0.035 * strength });
    noise(at, 0.05, { type: 'highpass', freq: 6000, q: 0.7, gain: 0.04 * strength });
  }
}

/** A snowball let fly: a soft whoosh. */
export function whoosh(strength = 1) {
  if (!ready()) return;
  noise(ctx.currentTime, 0.3, { freq: 1400, q: 1.2, gain: 0.12 * strength, attack: 0.08 });
}

/** A snowball landing: a soft, crunchy splat. */
export function splat(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  noise(t, 0.18, { type: 'lowpass', freq: 1800, q: 0.7, gain: 0.35 * strength });
  noise(t, 0.08, { freq: 4500, q: 2, gain: 0.08 * strength });
}
