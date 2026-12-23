// Main-thread side of the natural narrator voice (see worker.js for what it downloads and why).
// audio.js asks for lines with make(); finished lines are kept, so "Priya's turn." is only made once.

const MAX_KEPT = 150; // lines kept in memory (about 150 KB each)

let worker = null;
let state = 'off'; // off | loading | ready | failed
let backend = '';
let progress = 0; // 0..1 while the model downloads
let downloading = false; // the model isn't in the browser's cache, so loading takes a while
const jobs = new Map(); // id -> { resolve }
const kept = new Map(); // key -> Promise<Float32Array | null>, oldest first
const pending = new Map(); // key -> job id, while the worker hasn't made it yet
let nextId = 1;
const listeners = new Set();

export const status = () => ({ state, backend, progress, downloading });
export const isReady = () => state === 'ready';
export function onStatus(fn) {
  listeners.add(fn);
}
function setState(s) {
  state = s;
  for (const fn of listeners) fn(status());
}

/** Start downloading and loading the voice (once). */
export function start() {
  if (worker || state === 'failed') return;
  if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') return setState('failed');
  try {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  } catch {
    return setState('failed');
  }
  worker.onmessage = (e) => {
    const m = e.data;
    if (m.t === 'source') {
      downloading = !m.cached;
      for (const fn of listeners) fn(status());
    } else if (m.t === 'progress') {
      progress = m.loaded / m.total;
      for (const fn of listeners) fn(status());
    } else if (m.t === 'ready') {
      backend = m.backend;
      progress = 1;
      downloading = false;
      setState('ready');
    } else if (m.t === 'failed') {
      console.warn('Natural voice unavailable, using the system voice:', m.error);
      stop('failed');
    } else if (m.t === 'audio' || m.t === 'error') {
      if (m.t === 'error') console.warn('Natural voice could not say a line:', m.error);
      jobs.get(m.id)?.resolve(m.t === 'audio' ? m.pcm : null);
      jobs.delete(m.id);
    }
  };
  worker.onerror = (e) => {
    console.warn('Natural voice worker failed:', e.message);
    stop('failed');
  };
  setState('loading');
  worker.postMessage({ t: 'load' });
}

/** Turn the voice off (or note that it failed); waiting lines resolve to null. */
export function stop(to = 'off') {
  worker?.terminate();
  worker = null;
  for (const j of jobs.values()) j.resolve(null);
  jobs.clear();
  kept.clear();
  pending.clear();
  downloading = false;
  setState(to);
}

/**
 * The audio for a line: a Float32Array at 24 kHz, or null if it couldn't be made.
 * urgent lines (about to be spoken) go ahead of lines being prepared in advance.
 */
export function make(text, { speed = 1, urgent = true } = {}) {
  if (!worker) return Promise.resolve(null);
  const key = `${speed}|${text}`;
  const hit = kept.get(key);
  if (hit) {
    kept.delete(key); // move to the newest end
    kept.set(key, hit);
    if (urgent && pending.has(key)) worker.postMessage({ t: 'promote', id: pending.get(key) });
    return hit;
  }
  const id = nextId++;
  const p = new Promise((resolve) => jobs.set(id, { resolve }));
  kept.set(key, p);
  pending.set(key, id);
  p.then((pcm) => {
    if (pending.get(key) === id) pending.delete(key);
    if (!pcm && kept.get(key) === p) kept.delete(key); // don't keep failures
  });
  while (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value);
  worker.postMessage({ t: 'say', id, text, speed, urgent });
  return p;
}

/** True if the line is already made (so it can play with no wait). */
export function has(text, { speed = 1 } = {}) {
  return kept.has(`${speed}|${text}`);
}

export const SAMPLE_RATE = 24000;
