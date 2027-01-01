// The phone's drawing pad: the `sketch` field of a phone screen (see "Phone screens" in
// server/games/index.js). A square page you draw on with a finger, a row of pens, four sizes, an
// eraser, undo and clear. After every stroke (and undo or clear) the whole drawing goes to the
// server as ink text (public/art/ink.js), so time running out still hands in what's there.
//
// The drawing in progress lives here, not in the screen: when the screen is rebuilt with the same
// page id (a timer tick, the server's echo) the same pad is put back, strokes and all, and if the
// server's copy in the screen is behind (a dropped connection lost a stroke) it's sent again. A finger
// that's drawing holds back screen rebuilds until it lifts (sketchBusy).

import { ERASER, MAX_CHARS, MAX_STROKES, PAPER, PENS, SIZE, decodeInk, drawInk, encodeInk } from '../art/ink.js';

let live = null; // the editable pad on screen: { id, key, box }
let drawing = false;
const tool = { pen: 0, width: 1 }; // kept from page to page

export const sketchBusy = () => drawing;

/**
 * @param {object} spec    screen.sketch
 * @param {object} o
 * @param {Function} o.el      (tag, cls, text) → element
 * @param {Function} o.send    (key, value) sends an action
 * @param {number} o.width     space available, CSS px
 * @param {Function} o.release called when a finger lifts (to apply a held-back screen)
 */
export function buildSketch(spec, { el, send, width, release }) {
  if (!spec.locked && live && live.id === spec.id && live.key === spec.key) {
    // The screen carries the server's copy of this drawing. If it's behind (strokes drawn while
    // the phone's connection was down were lost), send the drawing again.
    if ((spec.strokes ?? '') !== live.ink()) live.save();
    return live.box;
  }
  const editable = !spec.locked && !!spec.key;
  const W = Math.round(spec.small ? Math.min(240, width * 0.62) : Math.min(420, width));
  const dpr = window.devicePixelRatio || 1;
  const box = el('div', `sketch${editable ? '' : ' view'}${spec.small ? ' small' : ''}`);
  const canvas = el('canvas');
  canvas.width = canvas.height = Math.round(W * dpr);
  canvas.style.width = canvas.style.height = `${W}px`;
  const g = canvas.getContext('2d');
  let strokes = decodeInk(spec.strokes ?? '') ?? [];
  // Strokes already down, kept on a second canvas so a new line only draws itself.
  const layer = document.createElement('canvas');
  layer.width = layer.height = canvas.width;
  const lg = layer.getContext('2d');

  function paintLayer() {
    lg.setTransform(1, 0, 0, 1, 0, 0);
    lg.fillStyle = PAPER;
    lg.fillRect(0, 0, layer.width, layer.height);
    drawInk(lg, strokes, 0, 0, layer.width);
  }
  function show(extra) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(layer, 0, 0);
    if (extra) drawInk(g, [extra], 0, 0, canvas.width);
  }
  paintLayer();
  show();
  box.append(canvas);
  if (!editable) {
    if (!strokes.length) box.append(el('div', 'empty', 'Blank page'));
    return box;
  }

  const note = el('div', 'note');
  const save = () => send(spec.key, encodeInk(strokes));
  const flash = (msg) => {
    note.textContent = msg;
    clearTimeout(note.timer);
    note.timer = setTimeout(() => (note.textContent = ''), 2500);
  };

  // ---- Drawing ----
  let cur = null;
  const at = (e) => {
    const b = canvas.getBoundingClientRect();
    return [Math.max(0, Math.min(SIZE, ((e.clientX - b.left) / b.width) * SIZE)), Math.max(0, Math.min(SIZE, ((e.clientY - b.top) / b.height) * SIZE))];
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (cur || !e.isPrimary) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    drawing = true;
    cur = { pen: tool.pen, width: tool.width, pts: at(e) };
    show(cur);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!cur || !e.isPrimary) return;
    for (const ev of e.getCoalescedEvents?.() ?? [e]) {
      const [x, y] = at(ev);
      const n = cur.pts.length;
      // Skip points closer than a few units: smoother lines, and the drawing stays small.
      if (Math.hypot(x - cur.pts[n - 2], y - cur.pts[n - 1]) >= 6) cur.pts.push(x, y);
    }
    show(cur);
  });
  const up = (e) => {
    if (!cur || !e.isPrimary) return;
    const s = cur;
    cur = null;
    drawing = false;
    if (strokes.length >= MAX_STROKES || encodeInk([...strokes, s]).length > MAX_CHARS) {
      show();
      flash('The page is full! Undo something, or you’re done.');
    } else {
      strokes.push(s);
      drawInk(lg, [s], 0, 0, layer.width);
      show();
      save();
    }
    release();
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  // ---- Tools ----
  const pens = el('div', 'pens');
  const sizes = el('div', 'sizes');
  const mark = () => {
    for (const b of pens.children) b.classList.toggle('sel', Number(b.dataset.pen) === tool.pen);
    for (const b of sizes.querySelectorAll('[data-width]')) b.classList.toggle('sel', Number(b.dataset.width) === tool.width);
    eraser.classList.toggle('sel', tool.pen === ERASER);
  };
  PENS.slice(0, ERASER).forEach((color, i) => {
    const b = el('button', 'pen');
    b.dataset.pen = i;
    b.style.background = color;
    b.setAttribute('aria-label', `Pen ${i + 1}`);
    b.addEventListener('click', () => {
      tool.pen = i;
      mark();
    });
    pens.append(b);
  });
  [10, 16, 24, 34].forEach((px, i) => {
    const b = el('button', 'size');
    b.dataset.width = i;
    b.setAttribute('aria-label', ['Fine', 'Medium', 'Thick', 'Huge'][i]);
    const dot = el('i');
    dot.style.width = dot.style.height = `${px * 0.7}px`;
    b.append(dot);
    b.addEventListener('click', () => {
      tool.width = i;
      if (tool.pen === ERASER && i < 2) tool.width = 2;
      mark();
    });
    sizes.append(b);
  });
  const eraser = el('button', 'tool', 'Erase');
  eraser.addEventListener('click', () => {
    tool.pen = tool.pen === ERASER ? 0 : ERASER;
    if (tool.pen === ERASER) tool.width = Math.max(tool.width, 2);
    mark();
  });
  const undo = el('button', 'tool', 'Undo');
  undo.addEventListener('click', () => {
    if (!strokes.length) return;
    strokes.pop();
    paintLayer();
    show();
    save();
  });
  let clearArmed = 0;
  const clear = el('button', 'tool', 'Clear');
  clear.addEventListener('click', () => {
    if (!strokes.length) return;
    if (performance.now() - clearArmed > 2500) {
      clearArmed = performance.now();
      clear.textContent = 'Sure?';
      setTimeout(() => (clear.textContent = 'Clear'), 2500);
      return;
    }
    clearArmed = 0;
    clear.textContent = 'Clear';
    strokes = [];
    paintLayer();
    show();
    save();
  });
  sizes.append(eraser, undo, clear);
  mark();
  box.append(pens, sizes, note);
  live = { id: spec.id, key: spec.key, box, save, ink: () => encodeInk(strokes) };
  return box;
}
