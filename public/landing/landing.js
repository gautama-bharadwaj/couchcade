// The landing page of an online Couchcade (see index.html): the room-code box, a phone's way back into
// the room it was in, a few animated game boxes on the shelf and the cast on the couch.
import { SEATS, shade } from '../kit/palette.js';
import { drawPawn } from '../kit/pawn.js';
import { drawCover } from '../kit/covers.js';
import { reducedMotion } from '../kit/fx.js';

const $ = (id) => document.getElementById(id);

// ---- Join a game -------------------------------------------------------------------------
// Room codes are 4 letters with no vowels (server/rooms.js CODE_LETTERS). The phone page takes it from
// there: /?room=CODE asks for a name and joins.
const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
const code = $('code'), msg = $('codeMsg');
const clean = (s) => String(s).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const isCode = (s) => s.length === 4 && [...s].every((ch) => CODE_LETTERS.includes(ch));
const say = (text, bad = false) => { msg.textContent = text; msg.classList.toggle('bad', bad); code.setAttribute('aria-invalid', String(bad)); };

// A phone that was in a room (controller.js keeps cc.room and cc.token) gets that room offered back.
const lastRoom = clean(localStorage.getItem('cc.room') ?? '');
if (localStorage.getItem('cc.token') && isCode(lastRoom)) {
  code.value = lastRoom;
  $('joinBtn').textContent = 'Rejoin';
  say(`You were in room ${lastRoom}. Rejoin it, or type another code.`);
}

code.addEventListener('input', () => {
  code.value = clean(code.value);
  $('joinBtn').textContent = code.value === lastRoom && lastRoom ? 'Rejoin' : 'Join';
  if (msg.classList.contains('bad')) say('');
});
$('joinForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const c = clean(code.value);
  if (!c) return say('Type the 4-letter code shown on the shared screen.', true), code.focus();
  if (!isCode(c)) return say(`${c} isn't a room code. Codes are 4 letters with no vowels, like BKTW.`, true), code.focus();
  location.href = `/?room=${c}`;
});

// ---- Host on this screen, from a phone ----------------------------------------------------------
// The host page is a 1600x900 board scaled to fit, made for a screen everyone watches. On a phone it is
// tiny, so a phone gets asked first: join instead, or host anyway. Phones are told apart by the shorter
// side of the screen (not the window, so a small laptop window still hosts straight away): the biggest
// phones are about 440 CSS px across, the smallest iPad 744.
const isPhone = () => Math.min(screen.width, screen.height) < 600;
const dlg = $('phoneHost');
$('hostBtn').addEventListener('click', (e) => {
  if (!isPhone() || typeof dlg.showModal !== 'function') return;
  e.preventDefault();
  dlg.showModal();
});
$('phoneJoin').addEventListener('click', () => {
  dlg.close();
  code.focus();
  code.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
});
// A tap on the backdrop closes it (the dialog's own padding is the dialog too, so check where it landed).
dlg.addEventListener('click', (e) => {
  const r = dlg.getBoundingClientRect();
  if (e.target === dlg && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dlg.close();
});

// ---- The shelf: a few game boxes, idling ---------------------------------------------------
// Ids and titles from server/games/. One of each kind of evening: board, cards, words, drawing, hidden roles.
const SHELF = [['tidewake', 'Tidewake'], ['shed', 'Shed!'], ['tunein', 'Tune In'], ['doodle', 'Doodle Post'], ['henhouse', 'Fox in the Henhouse'], ['bazaar', 'Bazaar']];
const boxes = SHELF.map(([id, title]) => {
  const fig = document.createElement('figure');
  fig.className = 'box';
  const cv = document.createElement('canvas');
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', `${title} box`);
  const cap = document.createElement('figcaption');
  cap.textContent = title;
  fig.append(cv, cap);
  $('boxes').append(fig);
  return { id, cv, c: cv.getContext('2d') };
});

// ---- The couch: five of the cast, sitting; tap one and they hop -------------------------------
const couch = $('couch'), cc = couch.getContext('2d');
const CW = 1200, CH = 300;
const SOFA = '#d99a3a';
const CAST = [0, 1, 2, 3, 4].map((seat) => ({ ...SEATS[seat], host: seat === 0 }));
const POSES = ['idle', 'wave', 'idle', 'idle', 'idle'];
const hopUntil = new Array(5).fill(0);
const COUCH = { x: 250, w: 700, top: 120, seatY: 214, arm: 40 };
const SEAT_W = (COUCH.w - COUCH.arm * 2) / 5;
const seatX = (i) => COUCH.x + COUCH.arm + SEAT_W * (i + 0.5);

function round(c, x, y, w, h, r, fill) { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); }

function drawCouch(c, t) {
  const { x, w, top, seatY, arm } = COUCH;
  c.clearRect(0, 0, CW, CH);
  // rug
  c.save(); c.beginPath(); c.ellipse(600, 268, 560, 46, 0, 0, Math.PI * 2); c.fillStyle = '#2b1235'; c.fill();
  c.setLineDash([14, 10]); c.lineWidth = 3; c.strokeStyle = 'rgba(199,166,207,.35)'; c.beginPath(); c.ellipse(600, 268, 525, 36, 0, 0, Math.PI * 2); c.stroke(); c.restore();
  c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(x + w / 2, seatY + 62, w / 2 + 16, 14, 0, 0, Math.PI * 2); c.fill();
  round(c, x + arm - 8, top, w - arm * 2 + 16, seatY - top + 16, 22, shade(SOFA, -0.12));
  for (let i = 0; i < 5; i++) {
    round(c, x + arm + SEAT_W * i + 5, top + 8, SEAT_W - 10, seatY - top - 4, 18, SOFA);
    round(c, x + arm + SEAT_W * i + 12, top + 14, SEAT_W - 24, 10, 5, 'rgba(255,255,255,.12)');
  }
  // the cast sit on the seat cushion, in front of the back
  CAST.forEach((p, i) => {
    const pose = t < hopUntil[i] ? 'cheer' : POSES[i];
    drawPawn(c, seatX(i), seatY + 8, 104, p, { pose, t: t + i * 0.7, host: p.host, bot: false });
  });
  round(c, x + arm - 4, seatY, w - arm * 2 + 8, 36, 12, shade(SOFA, 0.08));
  round(c, x + arm - 4, seatY + 32, w - arm * 2 + 8, 26, 9, shade(SOFA, -0.25));
  for (const ax of [x, x + w - arm]) {
    round(c, ax, seatY - 42, arm, 100, 16, shade(SOFA, -0.05));
    round(c, ax + 6, seatY - 36, arm - 12, 10, 5, 'rgba(255,255,255,.14)');
  }
}

couch.addEventListener('pointerdown', (e) => {
  const r = couch.getBoundingClientRect();
  const x = ((e.clientX - r.left) / r.width) * CW;
  const i = CAST.findIndex((_, k) => Math.abs(seatX(k) - x) < SEAT_W / 2);
  if (i >= 0) hopUntil[i] = performance.now() / 1000 + 1.86;
});

// ---- Drawing ---------------------------------------------------------------------------------
// Canvases are sized to their CSS box times the pixel ratio, and redrawn when that changes.
function fit(cv, w, h) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const r = cv.getBoundingClientRect();
  const pw = Math.max(1, Math.round(r.width * dpr)), ph = Math.max(1, Math.round((h ? (r.width * h) / w : r.height) * dpr));
  if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  return { pw, ph };
}

const still = reducedMotion();
function frame(now) {
  const t = now / 1000;
  for (const b of boxes) {
    if (!b.cv.offsetParent) continue; // hidden on small phones
    const { pw } = fit(b.cv, 1, 1);
    b.c.setTransform(1, 0, 0, 1, 0, 0);
    drawCover(b.c, b.id, pw, pw, still ? 0.6 : t, { radius: pw * 0.16, scene: true });
  }
  const { pw } = fit(couch, CW, CH);
  cc.setTransform(pw / CW, 0, 0, pw / CW, 0, 0);
  drawCouch(cc, still ? 0 : t);
  if (!still) requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
if (still) addEventListener('resize', () => requestAnimationFrame(frame));
