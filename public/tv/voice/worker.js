// The natural narrator voice: Kokoro-82M, a small neural text-to-speech model, run in this Web Worker
// so the TV's animations don't stutter while a line is made.
//
// Nothing here is bundled with Couchcade. The first time a TV uses the voice it downloads, at pinned versions:
//   - onnxruntime-web (MIT) from jsDelivr: runs the model with WebAssembly
//   - HeadTTS's English phonemizer and pronouncing dictionary (MIT; dictionary from CMUdict, BSD) from jsDelivr:
//     turns spelling into sounds, with no GPL espeak-ng
//   - the Kokoro model (Apache-2.0, ~92 MB, 8-bit) from Hugging Face, kept in IndexedDB so later games skip it
//   - the voice file (Apache-2.0, 0.5 MB) from the kokoro-js npm package on jsDelivr
// If anything fails, the main thread keeps using the browser's own voice.
//
// Messages in:  { t: 'load' }  { t: 'say', id, text, speed, urgent }  { t: 'promote', id } (now needed soon)
// Messages out: { t: 'source', cached } (the model is in IndexedDB, or must be downloaded)  { t: 'progress', loaded, total }  { t: 'ready', backend }  { t: 'failed', error }
//               { t: 'audio', id, pcm (Float32Array, 24 kHz mono) }  { t: 'error', id, error }

import { NAMES } from './names.js';
import { VOCAB } from './vocab.js';

const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
const HEADTTS = 'https://cdn.jsdelivr.net/npm/@met4citizen/headtts@1.4.0/';
const MODEL = 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/onnx/model_quantized.onnx';
const VOICE = 'https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/voices/am_michael.bin';
const MODEL_BYTES = 92361055; // for the progress bar if the server doesn't say

const VOWELS = new Set([...'aeiouæɑɐɒɔəɚɛɜɪʊʌAIOWYᵊ']);
const VOICELESS = new Set([...'ptkfθsʃʧ']);

let ort, session, voice, g2p, inputName;
const queue = { urgent: [], later: [] };
let busy = false;
let lastUrgent = 0; // when a line about to be spoken last came in or was finished
const QUIET_MS = 1500; // lines made in advance wait for this long a lull, so they don't hold up lines needed now

self.onmessage = (e) => {
  const m = e.data;
  if (m.t === 'load') load().catch((err) => self.postMessage({ t: 'failed', error: String(err?.message ?? err) }));
  if (m.t === 'say') {
    if (m.urgent) lastUrgent = performance.now();
    (m.urgent ? queue.urgent : queue.later).push(m);
    pump();
  }
  if (m.t === 'promote') {
    const i = queue.later.findIndex((q) => q.id === m.id);
    if (i >= 0) queue.urgent.push(...queue.later.splice(i, 1));
    pump();
  }
};

async function load() {
  const modelP = fetchModel(); // first, so the TV soon knows whether this is the first download
  modelP.catch(() => {});
  const [ortMod, { Language }] = await Promise.all([import(ORT + 'ort.wasm.min.mjs'), import(HEADTTS + 'modules/language-en-us.mjs')]);
  ort = ortMod;
  ort.env.wasm.wasmPaths = ORT;
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  ort.env.logLevel = 'error';
  g2p = makeG2p(Language);
  const [model, voiceBuf] = await Promise.all([modelP, fetch(VOICE).then(ok).then((r) => r.arrayBuffer()), g2p.dict]);
  voice = new Float32Array(voiceBuf);
  session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  inputName = session.inputNames.includes('input_ids') ? 'input_ids' : session.inputNames[0];
  // The first runs are slow (WebAssembly warming up, memory growing to fit a sentence): do them before the game
  // needs a line, with a sentence of a typical length, so the first real lines come as fast as later ones.
  await infer('hˈɛlO.', 1);
  await infer(phonemes(g2p, 'Welcome to the couch. Grab a phone, pick a seat, and get ready for the first round.'), 1);
  self.postMessage({ t: 'ready', backend: `wasm x${ort.env.wasm.numThreads}` });
  pump();
}

const ok = (r) => {
  if (!r.ok) throw new Error(`${r.url}: HTTP ${r.status}`);
  return r;
};

// --- The model, cached in IndexedDB ------------------------------------------------
// The browser's HTTP cache can't be trusted to keep 92 MB (and Hugging Face redirects to short-lived URLs),
// and the Cache API needs https, which a TV on home WiFi doesn't have. IndexedDB works on plain http too.
function db() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('couchcade-voice', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('files');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idb(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction('files', mode);
    const req = fn(tx.objectStore('files'));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

async function fetchModel() {
  try {
    const hit = await idb('readonly', (s) => s.get(MODEL));
    if (hit) {
      self.postMessage({ t: 'source', cached: true });
      return new Uint8Array(hit);
    }
  } catch {} // private windows may refuse IndexedDB: just download each time
  self.postMessage({ t: 'source', cached: false });
  const res = ok(await fetch(MODEL));
  const total = Number(res.headers.get('content-length')) || MODEL_BYTES;
  const out = new Uint8Array(total);
  let loaded = 0;
  let last = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (loaded + value.length > out.length) throw new Error('model is bigger than expected');
    out.set(value, loaded);
    loaded += value.length;
    if (loaded - last > 2e6) {
      last = loaded;
      self.postMessage({ t: 'progress', loaded, total });
    }
  }
  const bytes = loaded === out.length ? out : out.slice(0, loaded);
  try {
    // Drop older model versions, then keep this one.
    await idb('readwrite', (s) => {
      s.clear();
      return s.put(bytes.buffer, MODEL);
    });
  } catch {}
  return bytes;
}

// --- Spelling to sounds ------------------------------------------------------------
// HeadTTS's dictionary + letter-to-sound rules, plus: names it doesn't know (names.js), possessives ("Priya's"),
// abbreviations read letter by letter ("DJ", "GB"), and a stress mark on words the rules guessed, which
// otherwise come out flat.
function makeG2p(Language) {
  class Narrator extends Language {
    phonemizeWord(s) {
      if (NAMES[s]) return [...NAMES[s]];
      if (this.spell?.has(s)) return [...this.spell.get(s)];
      const own = /^(.+)'S$/.exec(s);
      if (own && !this.dictionary?.[s]) {
        const base = this.phonemizeWord(own[1]);
        const end = base.filter((p) => !'ˈˌ'.includes(p)).at(-1);
        return [...base, ...(VOICELESS.has(end) ? 's' : 'z')];
      }
      const ph = super.phonemizeWord(s);
      if (!ph.some((p) => p === 'ˈ' || p === 'ˌ')) {
        const v = ph.findIndex((p) => VOWELS.has(p));
        if (v >= 0 && ph.filter((p) => VOWELS.has(p)).length > 1) ph.splice(v, 0, 'ˈ');
      }
      return ph;
    }
  }
  const lang = new Narrator();
  lang.dict = lang.loadDictionary(HEADTTS + 'dictionaries/en-us.txt');
  return lang;
}

function phonemes(lang, text) {
  return lang.generate(text).phonemes.join('');
}

// Abbreviations. The phonemizer only sees words in capitals, so which words were written in capitals is
// worked out here, per line: a short capitalised word it has no entry for (DJ, GB, HP, JRR) is read as
// letters, and so is "US" inside an ordinary sentence ("a US state"). Capitalised words it knows
// (TV, PIN, OK, KABOOM) keep their dictionary sound. A label letter ("A:") is read as its name. Roman numerals
// become words ("World War II").
const LETTERS = { A: 'ˈA', B: 'bˈi', C: 'sˈi', D: 'dˈi', E: 'ˈi', F: 'ˈɛf', G: 'ʤˈi', H: 'ˈAʧ', I: 'ˈI', J: 'ʤˈA', K: 'kˈA', L: 'ˈɛl', M: 'ˈɛm', N: 'ˈɛn', O: 'ˈO', P: 'pˈi', Q: 'kjˈu', R: 'ˈɑɹ', S: 'ˈɛs', T: 'tˈi', U: 'jˈu', V: 'vˈi', W: 'dˈʌbəlju', X: 'ˈɛks', Y: 'wˈI', Z: 'zˈi' };
const LETTER_WORDS = new Set(['US']); // in the dictionary as a word, but in capitals mid-sentence it's letters

function spellOut(letters, plural) {
  const last = letters.length - 1;
  return [...letters].map((c, i) => (i < last ? LETTERS[c].replace('ˈ', 'ˌ') : LETTERS[c])).join('') + (plural ? 'z' : '');
}

const ROMAN = { I: 1, V: 5, X: 10, L: 50, C: 100 };
const CARDINAL = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const ORDINAL = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth'];
function roman(r) {
  let n = 0;
  for (let i = 0; i < r.length; i++) {
    const v = ROMAN[r[i]];
    n += v < (ROMAN[r[i + 1]] ?? 0) ? -v : v;
  }
  return n;
}

/** Ready a line for the phonemizer; notes on lang which words to read as letters. */
function speakable(lang, text) {
  // "World War II" -> "World War two"; "Louis XIV" -> "Louis the fourteenth" (after a capitalised word only).
  text = text.replace(/\b([A-Z][a-z]+) ([IVXLC]{2,6})\b/g, (m, word, r) => {
    const n = roman(r);
    if (!(n > 1 && n <= 20)) return m;
    return /^(War|Part|Chapter|Act|Volume|Rocky|Super)$/.test(word) ? `${word} ${CARDINAL[n]}` : `${word} the ${ORDINAL[n]}`;
  });
  text = text.replace(/([A-Za-z])-(\d)/g, '$1 $2'); // "AK-47", "WD-40": not "minus"
  const mixed = /[a-z]/.test(text);
  lang.spell = new Map(); // the word as the phonemizer sees it -> its sounds
  for (const [w, base, end] of text.matchAll(/\b([A-Z]{2,5})(s|'s)?\b/g)) {
    const known = lang.dictionary?.[base] || NAMES[base];
    const short = base.length <= 3 || !/[AEIOU]/.test(base);
    if ((!known && short) || (mixed && LETTER_WORDS.has(base))) lang.spell.set(w.toUpperCase(), spellOut(base, !!end));
  }
  // A letter labelling an answer ("A: a cat.") is the letter's name, not the word "a".
  for (const [, c] of text.matchAll(/(?:^|\s)([A-Z]):/g)) lang.spell.set(c, spellOut(c, false));
  return text;
}

// --- Making a line -----------------------------------------------------------------
async function pump() {
  if (busy || !session) return;
  busy = true;
  try {
    // A line can't be stopped once the model is making it, so a long line made in advance would hold up a
    // line the game needs now: those only start after a short lull.
    for (;;) {
      let job = queue.urgent.shift();
      if (!job && queue.later.length) {
        const wait = lastUrgent + QUIET_MS - performance.now();
        if (wait > 0) {
          setTimeout(pump, wait);
          break;
        }
        job = queue.later.shift();
      }
      if (!job) break;
      try {
        const pcm = await speak(job.text, job.speed ?? 1);
        self.postMessage({ t: 'audio', id: job.id, pcm }, [pcm.buffer]);
      } catch (err) {
        self.postMessage({ t: 'error', id: job.id, error: String(err?.message ?? err) });
      }
      if (job.urgent) lastUrgent = performance.now();
    }
  } finally {
    busy = false;
  }
}

// The model takes at most 510 sounds at a time, so long lines go sentence by sentence.
async function speak(text, speed) {
  text = speakable(g2p, text);
  const chunks = [];
  let cur = '';
  for (const p of text.split(/(?<=[.!?]["”')]*)\s+/)) {
    if (cur && phonemes(g2p, cur + ' ' + p).length > 400) {
      chunks.push(cur);
      cur = '';
    }
    cur += (cur ? ' ' : '') + p;
  }
  if (cur.trim()) chunks.push(cur);
  const pieces = [];
  for (const c of chunks) pieces.push(await infer(phonemes(g2p, c.trim()), speed));
  const gap = 0.12 * 24000;
  const out = new Float32Array(pieces.reduce((n, p) => n + p.length, 0) + gap * (pieces.length - 1));
  let at = 0;
  for (const p of pieces) {
    out.set(p, at);
    at += p.length + gap;
  }
  return out;
}

async function infer(ph, speed) {
  const ids = [0];
  for (const c of ph) if (VOCAB[c] != null) ids.push(VOCAB[c]);
  if (ids.length > 509) ids.length = 509;
  ids.push(0);
  const n = Math.min(Math.max(ids.length - 2, 1), 510) - 1; // the voice's style for a line this long
  const style = voice.slice(n * 256, n * 256 + 256);
  const out = await session.run({
    [inputName]: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]),
    style: new ort.Tensor('float32', style, [1, 256]),
    speed: new ort.Tensor('float32', [speed], [1]),
  });
  return trim(out[session.outputNames[0]].data);
}

// Kokoro leaves a little silence at each end; trim it so lines follow each other naturally.
function trim(a) {
  let s = 0;
  let e = a.length;
  while (s < e && Math.abs(a[s]) < 0.004) s++;
  while (e > s && Math.abs(a[e - 1]) < 0.004) e--;
  return a.slice(Math.max(0, s - 480), Math.min(a.length, e + 2400));
}
