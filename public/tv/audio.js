// TV sound: synthesized effects (Web Audio) and a narrator.
// The narrator is a natural neural voice (Kokoro, see voice/) that the TV downloads once, in the background;
// the browser's own speech synthesis reads the lines only when it is off, can't run, or is still on its first download.
// No audio files ship with Couchcade.
//
// Browsers only allow sound after a user gesture, so tv.js calls unlock() on the first key or click.
// Games use this through their renderer's optional onSnapshot(prev, cur, audio) hook.
//   audio.cue(name, arg)  the shared sound vocabulary (see CUES below); same meaning in every game
//   audio.sfx.<name>(…)   older one-shot effects (see sfx below)
//   audio.say(text, opts)  narrator line, or a list of pieces (see prepare); opts { rate, pitch, interrupt, delay,
//                          wait (s it may be late, default 4) }
//   audio.ambience('night' | null)
//   audio.prepare(text, opts) make a line ahead of time (a player's name, the next rules step) so it plays at once
//   audio.newScene()       the lobby or a game is starting: the narrator picks its voice for it (see narratorVoice)

import * as kokoro from './voice/kokoro.js';

let ctx = null;
let master = null;
let fxBus = null; // effects and ambience; dips while the narrator speaks so lines stay clear
let muted = false;
let narratorOn = true;
let naturalOn = true; // the Kokoro voice; V switches back to the system voice
let unlocked = false;
let amb = null; // { name, nodes, gain }

const prefs = (() => {
  try {
    return JSON.parse(localStorage.getItem('cc.audio') ?? '{}');
  } catch {
    return {};
  }
})();
muted = !!prefs.muted;
narratorOn = prefs.narrator !== false;
naturalOn = prefs.natural !== false;

function savePrefs() {
  try {
    localStorage.setItem('cc.audio', JSON.stringify({ muted, narrator: narratorOn, natural: naturalOn }));
  } catch {}
}

export function unlock() {
  if (unlocked) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.8;
  // A gentle limiter so stacked effects don't clip on TV speakers.
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.ratio.value = 6;
  master.connect(comp).connect(ctx.destination);
  fxBus = ctx.createGain();
  fxBus.connect(master);
  ctx.resume?.();
  unlocked = true;
  pickVoice();
  if (narratorOn && naturalOn) kokoro.start();
}

export const isUnlocked = () => unlocked;
export const isMuted = () => muted;
export const narratorEnabled = () => narratorOn;

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.05);
  if (muted) hush();
  savePrefs();
  return muted;
}

export function toggleNarrator() {
  narratorOn = !narratorOn;
  if (!narratorOn) hush();
  else if (unlocked && naturalOn) kokoro.start();
  savePrefs();
  return narratorOn;
}

/** Switch between the natural voice and the system voice. */
export function toggleNatural() {
  naturalOn = !naturalOn;
  hush();
  if (naturalOn && unlocked && narratorOn) kokoro.start();
  if (!naturalOn) kokoro.stop();
  newScene(); // a choice made by hand takes effect at once
  savePrefs();
  return naturalOn;
}

/** 'off' | 'loading' | 'ready' | 'failed', and the download progress (0..1). */
export const naturalVoice = () => kokoro.status();
export const onNaturalVoice = (fn) => kokoro.onStatus(fn);

// ---- Building blocks --------------------------------------------------------------
const ready = () => unlocked && ctx && !muted;

function env(gainNode, t, attack, hold, release, peak) {
  const g = gainNode.gain;
  g.setValueAtTime(0.0001, t);
  g.exponentialRampToValueAtTime(peak, t + attack);
  g.setValueAtTime(peak, t + attack + hold);
  g.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
}

function tone(freq, dur, { type = 'sine', gain = 0.3, slideTo = null, at = 0, attack = 0.005, dest = fxBus } = {}) {
  if (!ready()) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  env(g, t, attack, Math.max(0, dur - attack - 0.05), 0.08, gain);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + dur + 0.1);
}

let noiseBuf = null;
function noiseBuffer() {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

function noise(dur, { type = 'bandpass', freq = 1000, slideTo = null, q = 1, gain = 0.3, at = 0, attack = 0.01 } = {}) {
  if (!ready()) return;
  const t = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer();
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  const g = ctx.createGain();
  env(g, t, attack, Math.max(0, dur - attack - 0.06), 0.06, gain);
  src.connect(f).connect(g).connect(fxBus);
  src.start(t);
  src.stop(t + dur + 0.1);
}

function notes(seq, { type = 'triangle', gain = 0.22, step = 0.12, len = 0.16 } = {}) {
  seq.forEach((f, i) => f && tone(f, len, { type, gain, at: i * step }));
}

// ---- Effects ----------------------------------------------------------------------
const N = { C4: 262, D4: 294, E4: 330, F4: 349, G4: 392, A4: 440, Bb4: 466, B4: 494, C5: 523, D5: 587, E5: 659, G5: 784, C6: 1047 };

export const sfx = {
  click: () => tone(1200, 0.04, { type: 'square', gain: 0.08 }),
  tick: () => tone(1800, 0.03, { type: 'square', gain: 0.07 }),
  beep: (high = false) => tone(high ? 1320 : 660, high ? 0.35 : 0.14, { type: 'square', gain: 0.12 }),
  swish: () => noise(0.18, { type: 'bandpass', freq: 600, slideTo: 3500, q: 0.8, gain: 0.35 }),
  shuffle: (n = 1) => {
    for (let i = 0; i < Math.min(n, 6); i++) noise(0.07, { type: 'highpass', freq: 2500, gain: 0.18, at: i * 0.09 });
  },
  whoosh: () => noise(0.4, { type: 'bandpass', freq: 300, slideTo: 1800, q: 1.5, gain: 0.4 }),
  thud: (power = 0.5) => {
    const p = Math.max(0.15, Math.min(1, power));
    tone(140, 0.18, { type: 'sine', slideTo: 50, gain: 0.5 * p });
    noise(0.08, { type: 'lowpass', freq: 900, gain: 0.35 * p });
  },
  buzz: () => {
    tone(110, 0.28, { type: 'sawtooth', gain: 0.18 });
    tone(116, 0.28, { type: 'sawtooth', gain: 0.18 });
  },
  chime: () => notes([N.E5, N.G5, N.C6], { type: 'sine', gain: 0.18, step: 0.08, len: 0.5 }),
  whisper: () => {
    noise(0.9, { type: 'bandpass', freq: 5000, q: 3, gain: 0.12, attack: 0.3 });
    tone(N.E5 * 2, 0.6, { type: 'sine', gain: 0.05, attack: 0.2 });
  },
  danger: (level = 1) => {
    // Rises with the size of a draw stack.
    const base = 180 * Math.pow(1.12, Math.min(level, 12));
    tone(base, 0.22, { type: 'sawtooth', gain: 0.16 });
    tone(base * 1.5, 0.22, { type: 'sawtooth', gain: 0.1, at: 0.11 });
    tone(base * 2, 0.3, { type: 'square', gain: 0.08, at: 0.22 });
  },
  alarm: () => {
    for (let i = 0; i < 4; i++) tone(i % 2 ? 700 : 950, 0.12, { type: 'square', gain: 0.12, at: i * 0.13 });
  },
  fanfare: () => notes([N.C5, N.C5, N.C5, N.G4, null, N.C5, N.E5, N.G5], { type: 'square', gain: 0.12, step: 0.13, len: 0.2 }),
  jingle: () => notes([N.C5, N.E5, N.G5, N.C6], { type: 'triangle', gain: 0.2, step: 0.1, len: 0.18 }),
  sadTrombone: () => {
    [N.D4, N.C4 * 1.03, N.C4, N.B4 / 2].forEach((f, i) => tone(f, i === 3 ? 0.9 : 0.35, { type: 'sawtooth', gain: 0.12, at: i * 0.38, slideTo: i === 3 ? f * 0.94 : null }));
  },
  sting: () => {
    // Ominous low chord hit.
    [98, 116.5, 146.8].forEach((f) => tone(f, 1.4, { type: 'sawtooth', gain: 0.1 }));
    noise(0.5, { type: 'lowpass', freq: 400, gain: 0.25 });
  },
  evil: () => {
    [N.A4 / 2, N.Bb4 / 2, N.A4 / 2, N.E4 / 2].forEach((f, i) => tone(f, 0.45, { type: 'sawtooth', gain: 0.14, at: i * 0.4 }));
    tone(55, 1.8, { type: 'sine', gain: 0.3, at: 1.2 });
  },
  drumroll: (secs = 2) => {
    const hits = Math.round(secs * 22);
    for (let i = 0; i < hits; i++) noise(0.05, { type: 'bandpass', freq: 180, q: 0.7, gain: 0.12 + (0.25 * i) / hits, at: i / 22 });
    noise(0.4, { type: 'lowpass', freq: 600, gain: 0.5, at: secs });
    tone(70, 0.4, { type: 'sine', slideTo: 40, gain: 0.5, at: secs });
  },
  heartbeat: (intensity = 0.5) => {
    tone(60, 0.12, { type: 'sine', gain: 0.35 + 0.3 * intensity });
    tone(55, 0.12, { type: 'sine', gain: 0.25 + 0.25 * intensity, at: 0.18 });
  },
  fall: () => tone(1400, 0.9, { type: 'sine', slideTo: 180, gain: 0.16 }),
  doorCreak: () => tone(160, 0.8, { type: 'sawtooth', slideTo: 230, gain: 0.05 }),
  // Radio: a burst of static, and static that sweeps into a clear tone (finding the station).
  static: (secs = 1) => noise(secs, { type: 'bandpass', freq: 2400, slideTo: 900, q: 0.4, gain: 0.22, attack: 0.05 }),
  tuneIn: () => {
    noise(0.7, { type: 'bandpass', freq: 600, slideTo: 3200, q: 2, gain: 0.25 });
    tone(880, 0.5, { type: 'sine', slideTo: 660, gain: 0.12, at: 0.55 });
  },
  clockChime: () => [0, 1, 2].forEach((i) => tone(N.G4 / 2, 1.1, { type: 'sine', gain: 0.2, at: i * 0.9 })),

  // Stickup
  punch: (heavy = false) => {
    noise(heavy ? 0.12 : 0.07, { type: 'lowpass', freq: heavy ? 700 : 1200, gain: heavy ? 0.45 : 0.3 });
    tone(heavy ? 120 : 180, 0.1, { type: 'sine', slideTo: 60, gain: heavy ? 0.4 : 0.25 });
  },
  swing: () => noise(0.12, { type: 'bandpass', freq: 900, slideTo: 2600, q: 1.2, gain: 0.12 }),
  pistol: () => {
    noise(0.09, { type: 'highpass', freq: 1500, gain: 0.32 });
    tone(320, 0.08, { type: 'square', slideTo: 90, gain: 0.12 });
  },
  shotgun: () => {
    noise(0.28, { type: 'lowpass', freq: 2400, slideTo: 300, gain: 0.55 });
    tone(90, 0.22, { type: 'sine', slideTo: 40, gain: 0.45 });
  },
  toss: () => noise(0.2, { type: 'bandpass', freq: 500, slideTo: 1400, q: 2, gain: 0.15 }),
  charge: () => tone(200, 0.55, { type: 'sawtooth', slideTo: 1600, gain: 0.07 }),
  zap: () => {
    tone(2200, 0.35, { type: 'sawtooth', slideTo: 180, gain: 0.16 });
    noise(0.3, { type: 'highpass', freq: 4000, gain: 0.2 });
  },
  boom: () => {
    noise(0.9, { type: 'lowpass', freq: 1800, slideTo: 120, gain: 0.7, attack: 0.005 });
    tone(70, 0.7, { type: 'sine', slideTo: 30, gain: 0.6 });
  },
  ding: () => tone(1760, 0.25, { type: 'triangle', gain: 0.16 }),
  pickup: () => notes([N.G4, N.D5], { type: 'square', gain: 0.1, step: 0.06, len: 0.08 }),
  hop: () => tone(300, 0.1, { type: 'triangle', slideTo: 600, gain: 0.08 }),
  slam: () => {
    noise(0.35, { type: 'lowpass', freq: 500, gain: 0.6 });
    tone(55, 0.4, { type: 'square', slideTo: 35, gain: 0.25 });
  },
  sizzle: () => noise(0.35, { type: 'highpass', freq: 2500, gain: 0.18 }),
  drop: () => tone(900, 0.5, { type: 'sine', slideTo: 500, gain: 0.08 }),

  // Live Wire
  snip: () => {
    noise(0.04, { type: 'highpass', freq: 5000, gain: 0.35 });
    tone(2600, 0.05, { type: 'square', slideTo: 1800, gain: 0.08 });
  },
  splash: () => {
    noise(0.6, { type: 'bandpass', freq: 1800, slideTo: 400, q: 0.6, gain: 0.35, attack: 0.01 });
    noise(0.9, { type: 'highpass', freq: 3500, gain: 0.12, at: 0.25, attack: 0.1 }); // steam hiss
  },
  fizzle: () => {
    noise(0.05, { type: 'bandpass', freq: 1500, gain: 0.4 });
    tone(900, 0.6, { type: 'triangle', slideTo: 120, gain: 0.12, at: 0.05 });
    noise(0.7, { type: 'highpass', freq: 3000, slideTo: 1200, gain: 0.08, at: 0.05 });
  },
  quack: () => {
    tone(520, 0.12, { type: 'sawtooth', slideTo: 380, gain: 0.12 });
    tone(500, 0.14, { type: 'sawtooth', slideTo: 340, gain: 0.12, at: 0.16 });
  },
  fuseHiss: (level = 0.5) => noise(0.3, { type: 'highpass', freq: 3500 + 2500 * level, gain: 0.04 + 0.06 * level }),
};

// ---- Cues: the shared sound vocabulary ------------------------------------------------
// One meaning per cue, in every game, so players learn them (public/kit/STYLE.md):
//   turn      someone's go (with the turn wave)        tick      a timer second, or a selection moving
//   success   you did it / deal done / correct         fail      wrong / declined / lost something
//   card      a card dealt, played or flipped          coin      points or resources gained
//   whoosh    something flies across the screen        countdown short beep, higher on 1; arg 0 = "go" chord
//   reveal    a hidden thing is shown                  join      a player arrives (arg = seat, pitched by seat)
//   pop       a tap landing on the TV                  thunk     a piece placed on the board
//   dice      a roll                                   rumble    disaster / big bad event
//   chime     an offer or request arrives              clink     a deal or agreement
//   hi        a pawn waves                             fanfare   the winner
//   drumroll  build-up before a reveal (arg = seconds) applause  the room cheers someone (arg = seconds)
//   slam      a stamp hits                             fall      a pawn is out
//   boom      an explosion                             heartbeat tension in the last seconds
const kt = (f, { at = 0, dur = 0.2, type = 'sine', vol = 0.3, attack = 0.005, slide = 0 } = {}) =>
  tone(f, dur, { type, gain: vol * 0.7, slideTo: slide ? Math.max(20, f * slide) : null, at, attack });
const kn = ({ at = 0, dur = 0.3, vol = 0.2, from = 800, to = 3000, q = 1, type = 'bandpass' } = {}) =>
  noise(dur, { type, freq: from, slideTo: to, q, gain: vol * 0.7, at, attack: dur * 0.25 });
const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1568, 1760];
const CUES = {
  turn() { kn({ dur: 0.55, vol: 0.22, from: 300, to: 2600, q: 0.8 }); kt(1046.5, { at: 0.32, dur: 0.9, type: 'triangle', vol: 0.22 }); kt(1568, { at: 0.32, dur: 0.7, vol: 0.08 }); },
  tick() { kt(1800, { dur: 0.04, type: 'square', vol: 0.05 }); kn({ dur: 0.03, vol: 0.05, from: 3000, to: 3000, q: 4 }); },
  success() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => kt(f, { at: i * 0.07, dur: 0.35, type: 'triangle', vol: 0.18 })); },
  fail() { kt(392, { dur: 0.22, type: 'triangle', vol: 0.2 }); kt(311.1, { at: 0.18, dur: 0.4, type: 'triangle', vol: 0.2, slide: 0.94 }); },
  card() { kn({ dur: 0.09, vol: 0.18, from: 2500, to: 6000, q: 0.7, type: 'highpass' }); kt(220, { dur: 0.05, vol: 0.05 }); },
  coin() { kt(1318.5, { dur: 0.12, type: 'square', vol: 0.05 }); kt(1975.5, { at: 0.07, dur: 0.3, type: 'square', vol: 0.05 }); },
  whoosh() { kn({ dur: 0.45, vol: 0.2, from: 400, to: 3500, q: 1.2 }); },
  countdown(n = 3) {
    if (n <= 0) return [523.25, 659.25, 783.99].forEach((f) => kt(f, { dur: 0.7, type: 'triangle', vol: 0.16 }));
    kt(n === 1 ? 880 : 660, { dur: 0.18, type: 'square', vol: 0.07 });
  },
  reveal() { for (let i = 0; i < 6; i++) kt(1200 + i * 180, { at: i * 0.035, dur: 0.25, vol: 0.04 }); kt(110, { at: 0.2, dur: 0.5, type: 'triangle', vol: 0.3, slide: 0.7 }); },
  join(seat = 0) { const f = PENTA[seat % PENTA.length]; kt(f, { dur: 0.35, type: 'triangle', vol: 0.2 }); kt(f * 1.5, { at: 0.08, dur: 0.4, vol: 0.08 }); kt(90, { at: 0.02, dur: 0.18, vol: 0.25, slide: 0.6 }); },
  pop() { kt(600, { dur: 0.08, vol: 0.18, slide: 1.8 }); },
  thunk() { kt(140, { dur: 0.22, type: 'triangle', vol: 0.4, slide: 0.55 }); kn({ dur: 0.12, vol: 0.12, from: 500, to: 200, q: 1 }); },
  dice() { for (let i = 0; i < 7; i++) kn({ at: i * 0.045, dur: 0.04, vol: 0.12, from: 2500, to: 2500, q: 6 }); kt(700, { at: 0.42, dur: 0.05, type: 'square', vol: 0.06 }); kt(560, { at: 0.55, dur: 0.05, type: 'square', vol: 0.06 }); },
  rumble() { kt(45, { dur: 1.4, type: 'sawtooth', vol: 0.18, attack: 0.15, slide: 0.7 }); for (let i = 0; i < 10; i++) kn({ at: 0.1 + i * 0.09, dur: 0.06, vol: 0.06, from: 1500 + Math.random() * 2000, to: 800, q: 3 }); },
  chime() { kt(784, { dur: 0.3, type: 'triangle', vol: 0.18 }); kt(1046.5, { at: 0.16, dur: 0.45, type: 'triangle', vol: 0.18 }); },
  clink() { kt(2093, { dur: 0.5, vol: 0.1 }); kt(2637, { at: 0.015, dur: 0.45, vol: 0.06 }); },
  hi() { kt(659.25, { dur: 0.14, type: 'triangle', vol: 0.18 }); kt(880, { at: 0.13, dur: 0.24, type: 'triangle', vol: 0.18, slide: 1.06 }); },
  fanfare() { [[523.25, 0], [659.25, 0.12], [783.99, 0.24], [1046.5, 0.4]].forEach(([f, a]) => { kt(f, { at: a, dur: a > 0.3 ? 0.9 : 0.16, type: 'square', vol: 0.06 }); kt(f / 2, { at: a, dur: a > 0.3 ? 0.9 : 0.16, type: 'triangle', vol: 0.14 }); }); },
  drumroll(len = 1.4) { for (let i = 0; i < len * 22; i++) kn({ at: i / 22, dur: 0.05, vol: 0.05 + 0.08 * (i / (len * 22)), from: 1200, to: 900, q: 1 }); },
  applause(len = 1.6) { for (let i = 0; i < len * 30; i++) kn({ at: i / 30 + Math.random() * 0.03, dur: 0.035, vol: 0.12 * (0.5 + Math.random() * 0.5) * Math.sin(Math.PI * (i / (len * 30))), from: 1800 + Math.random() * 2400, to: 1500, q: 2 }); },
  slam() { kt(90, { dur: 0.25, type: 'triangle', vol: 0.45, slide: 0.5 }); kn({ dur: 0.1, vol: 0.25, from: 900, to: 200, q: 0.8 }); },
  fall() { kt(700, { dur: 0.9, type: 'triangle', vol: 0.14, slide: 0.25 }); kn({ at: 0.1, dur: 0.6, vol: 0.08, from: 2000, to: 300, q: 1 }); },
  boom() { kt(60, { dur: 1.1, type: 'sawtooth', vol: 0.25, attack: 0.01, slide: 0.4 }); kn({ dur: 0.9, vol: 0.35, from: 2400, to: 120, q: 0.5, type: 'lowpass' }); },
  heartbeat() { kt(60, { dur: 0.12, vol: 0.35 }); kt(55, { at: 0.18, dur: 0.14, vol: 0.28 }); },
};
export const CUE_NAMES = Object.keys(CUES);

/** Play a shared cue (see CUES above). Silent until sound is unlocked, and while muted. */
export function cue(name, arg) {
  if (!ready()) return;
  const f = CUES[name];
  if (!f) return console.warn('audio: unknown cue', name);
  try {
    f(arg);
  } catch {} // sound is best-effort
}

// ---- Ambience ---------------------------------------------------------------------
export function ambience(name) {
  if (amb?.name === name) return;
  if (amb) {
    const old = amb;
    old.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.6);
    setTimeout(() => old.nodes.forEach((n) => n.stop?.()), 3000);
    amb = null;
  }
  if (!name || !unlocked) return;
  const gain = ctx.createGain();
  gain.gain.value = 0.0001;
  gain.connect(fxBus);
  const nodes = [];
  if (name === 'night') {
    // Low drone with slow wobble + soft rain.
    for (const f of [55, 82.4, 110.5]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.07 + Math.random() * 0.05;
      lfoGain.gain.value = f * 0.01;
      lfo.connect(lfoGain).connect(o.frequency);
      const g = ctx.createGain();
      g.gain.value = 0.09;
      o.connect(g).connect(gain);
      o.start();
      lfo.start();
      nodes.push(o, lfo);
    }
    const rain = ctx.createBufferSource();
    rain.buffer = noiseBuffer();
    rain.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 3000;
    const g = ctx.createGain();
    g.gain.value = 0.05;
    rain.connect(f).connect(g).connect(gain);
    rain.start();
    nodes.push(rain);
  }
  gain.gain.setTargetAtTime(1, ctx.currentTime, 1.2);
  amb = { name, nodes, gain };
}

// ---- Narrator ---------------------------------------------------------------------
let voice = null;
function pickVoice() {
  const synth = window.speechSynthesis;
  if (!synth) return;
  const choose = () => {
    const voices = synth.getVoices().filter((v) => v.lang?.startsWith('en'));
    // Prefer characterful, natural voices where available (macOS / Chrome names).
    const wanted = ['Daniel', 'Google UK English Male', 'Arthur', 'Oliver', 'Samantha', 'Google US English', 'Alex'];
    voice = wanted.map((w) => voices.find((v) => v.name.includes(w))).find(Boolean) ?? voices[0] ?? null;
  };
  choose();
  synth.onvoiceschanged = choose;
}

// One voice per game: which voice reads the lines is picked when the lobby or a game starts and kept until the
// next one, so the narrator never switches voices mid-game. The natural voice is used whenever it can be:
// when it's ready, and while it loads from the browser's cache (a few seconds; lines wait for it). The system
// voice reads only when the natural voice is off, can't run, or is still on its first download.
// Lines play one after another, like the browser's speech queue. When a natural line's turn comes and it
// still isn't made, it may wait `wait` seconds (counted from when it was said, its turn came, or the voice
// finished loading, whichever is last); after that it is skipped, so the narrator doesn't describe a move
// long after it happened. It is never read by the other voice instead.
const WAIT_S = 4;
const lines = []; // waiting: { text, rate, pitch, pcm: Promise | null, at (when it should start), wait (ms) }
let readyAt = 0; // when the natural voice finished loading
let speaking = null; // { source?, gen, wake? }
let gen = 0; // bumped by hush(), so lines made before it are dropped
let sceneVoice = null; // 'natural' | 'system' for this game; null: pick at the next line
let sceneSpoke = false; // the natural voice has read a line in this game

function voiceNow() {
  if (!naturalOn) return 'system';
  const { state, downloading } = kokoro.status();
  if (state === 'ready' || (state === 'loading' && !downloading)) return 'natural';
  return 'system';
}

/** A new game (or the lobby) is starting: pick its narrator voice at the next line. */
export function newScene() {
  sceneVoice = null;
  sceneSpoke = false;
}

/** The voice reading this game: 'natural' or 'system'. */
export const narratorVoice = () => (sceneVoice ??= voiceNow());

// The natural voice can still drop out mid-game: if it fails, or turns out to need its first download
// before it has said anything, the rest of the game is read by the system voice.
kokoro.onStatus(({ state, downloading }) => {
  if (state === 'ready' && !readyAt) readyAt = performance.now();
  if (state !== 'ready' && state !== 'loading') readyAt = 0;
  if (sceneVoice !== 'natural') return;
  if (state === 'failed' || state === 'off' || (downloading && !sceneSpoke)) {
    sceneVoice = 'system';
    for (const l of lines) l.pcm = null;
    speaking?.wake?.();
  }
});

const speedFor = (rate) => Math.min(1.4, Math.max(0.7, rate / 0.95)); // the system voice's 0.95 is Kokoro's 1
const clean = (text) => text.replace(/ \(bot\)/g, ''); // "Ada (bot)" is read as "Ada"

// Long lines (the rules) are made a sentence at a time, so the first sentence plays while the rest are made.
// Very short sentences ride with the next one ("Seven! The volcano erupts!").
function sentences(text) {
  const out = [];
  let cur = '';
  for (const s of text.split(/(?<=[.!?]["”')]*)\s+/)) {
    cur += (cur ? ' ' : '') + s;
    if (cur.trim().length >= 24) {
      out.push(cur.trim());
      cur = '';
    }
  }
  if (cur.trim()) {
    if (out.length) out[out.length - 1] += ' ' + cur.trim();
    else out.push(cur.trim());
  }
  return out;
}

/**
 * Speak a line. interrupt: cut off whatever is being said. delay: seconds before speaking.
 * wait: how many seconds late the natural voice may be before the line is skipped.
 */
export function say(text, { rate = 0.95, pitch = 0.9, interrupt = false, delay = 0, wait = WAIT_S } = {}) {
  if (!unlocked || muted || !narratorOn) return;
  const pieces = pieceList(text);
  const natural = narratorVoice() === 'natural';
  if (!natural && !window.speechSynthesis) return;
  // Start making the line now, so the delay counts toward the time it takes.
  const at = performance.now() + delay * 1000;
  const parts = natural
    ? pieces.flatMap(sentences).map((t) => ({ text: t, rate, pitch, at, wait: wait * 1000, pcm: kokoro.make(t, { speed: speedFor(rate) }) }))
    : [{ text: pieces.join(' '), rate, pitch, pcm: null }];
  const g = gen;
  const go = () => {
    if (muted || !narratorOn || g !== gen) return;
    if (interrupt) hush();
    lines.push(...parts);
    next();
  };
  if (delay > 0) setTimeout(go, delay * 1000);
  else go();
}

// A line can be a list of pieces: each piece is made on its own, never merged with its neighbours, so a piece
// known early (a typed answer, a card) can be made ahead with prepare() and the line still plays at once.
const pieceList = (text) => (Array.isArray(text) ? text : [text]).map((t) => clean(String(t)).trim()).filter(Boolean);

/** Make a line (or pieces of one) ahead of time so say() can play it at once (same text and rate). */
export function prepare(text, { rate = 0.95 } = {}) {
  if (!narratorOn || !naturalOn) return;
  for (const t of pieceList(text).flatMap(sentences)) kokoro.make(t, { speed: speedFor(rate), urgent: false });
}

// Effects dip to about 40% while a line plays, and come back when the narrator is done.
function duck(on) {
  if (fxBus) fxBus.gain.setTargetAtTime(on ? 0.4 : 1, ctx.currentTime, on ? 0.06 : 0.25);
}

async function next() {
  if (speaking || !lines.length) return duck(!!speaking);
  duck(true);
  const line = lines.shift();
  const me = (speaking = { gen });
  const done = () => {
    if (speaking !== me) return;
    speaking = null;
    next();
  };
  let pcm = null;
  if (line.pcm) {
    // Wait for the natural voice (it stays the voice); give up only once the line is too late to be useful.
    const turn = performance.now();
    const stale = Symbol('stale');
    let timer = 0;
    const overdue = new Promise((r) => {
      timer = setInterval(() => {
        if (kokoro.isReady() && performance.now() > Math.max(line.at, turn, readyAt) + line.wait) r(stale);
      }, 100);
    });
    pcm = await Promise.race([line.pcm, new Promise((r) => (me.wake = () => r(null))), overdue]);
    clearInterval(timer);
    if (speaking !== me) return; // hushed while it was being made
    if (pcm === stale || (!pcm && sceneVoice === 'natural')) {
      console.warn('Narrator skipped a line it could not make in time:', line.text);
      return done();
    }
  }
  if (pcm && ctx && !muted) {
    sceneSpoke = true;
    const buf = ctx.createBuffer(1, pcm.length, kokoro.SAMPLE_RATE);
    buf.copyToChannel(pcm, 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(master);
    src.onended = done;
    me.source = src;
    src.start();
  } else if (window.speechSynthesis) {
    const u = new SpeechSynthesisUtterance(line.text);
    if (voice) u.voice = voice;
    u.rate = line.rate;
    u.pitch = line.pitch;
    u.volume = 1;
    u.onend = u.onerror = done;
    // Some browsers never say when an utterance ends; don't let that stall the narrator.
    setTimeout(done, 3000 + (line.text.length * 90) / line.rate);
    speechSynthesis.speak(u);
  } else done();
}

export function hush() {
  gen++;
  lines.length = 0;
  try {
    speaking?.source?.stop();
  } catch {}
  speaking = null;
  window.speechSynthesis?.cancel();
  duck(false);
}

/** Pick a random line from a list. */
export const pick = (lines) => lines[Math.floor(Math.random() * lines.length)];

export default { unlock, isUnlocked, isMuted, narratorEnabled, toggleMute, toggleNarrator, toggleNatural, naturalVoice, onNaturalVoice, narratorVoice, newScene, sfx, cue, ambience, say, prepare, hush, pick };
