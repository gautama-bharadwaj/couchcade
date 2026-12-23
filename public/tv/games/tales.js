// Tall Tales TV: the night desk of a small paper, seen from above: walnut boards under a warm lamp.
// The fact is a torn clipping from The Tall Tales Gazette; answers are pinned newsprint slips;
// the players stand in a pawn row along the bottom with their scores. Rules are in
// server/games/tales.js; the pieces are drawn by public/art/tales.js.
//
// Things that happen get a little show: slips pin up face down as fakes come in, then turn into the
// answers for the pick. In the reveal each fake people fell for flies to the middle, the players who
// picked it fly in from their seats, and an ink FAKE stamp slams down with whose fake it was. The truth
// comes last: a gold TRUE stamp, the answer inked into the clipping, and confetti for whoever found it.

import { pawn, phone } from './rules/kit.js';
import { CREAM, INK, SANS, SERIF, clamp01, ease, easeBack, outlined, particles, ribbon, roundRect } from '../../art/cards.js';
import { GREEN_INK, RED_INK, TYPE, drawClipping, drawCork, drawMagnifier, drawPencil, drawPin, drawSlip, drawStamp, paperSheet, wrap } from '../../art/tales.js';
import { CREAM as KCREAM, INK as KINK, SEMANTIC, canvasFont } from '../../kit/palette.js';
import { drawBadge } from '../../kit/pawn.js';
import { label as klabel, ringArc } from '../../kit/fx.js';
import { seated, pawnRow, seatX } from './look.js';
const BRASS = '#b0923e';
const TRUE_INK = SEMANTIC.gold.lo;

const CLIP = { x: 700, y: 150, w: 1160, h: 220 };
const FOCUS = { x: 800, y: 500, w: 620, h: 150 };
const SEAT_Y = 858;
const SHELF_Y = 742;
const PAWN_Y = 752;
const STAMP_AT = 1.5; // s into a reveal step when the stamp comes down
const PIN_COLORS = ['#c8323a', '#2f6fb3', '#2f8f4e', '#d99a1e', '#7a46b8', '#d0602a', '#1f8a8a', '#b8487a', '#555c66'];

const fx = particles();
let bgCache = null;
let lastNow = 0;
let phaseKey = '';
let phaseAt = 0;
let stepKey = '';
let stepAt = 0;
let banner = null;
let lastRoundCard = -1;
let burstDone = '';

const lerp = (a, b, k) => a + (b - a) * k;
const fmt = (n) => Number(n).toLocaleString('en-US');
// Narrator lines built from typed or dealt text, kept in one place so they can be made ahead with audio.prepare.
const factLine = (fact) => [fact.replace('___', 'blank'), 'Write a fake answer.'];
const answerLine = (text) => `${text}.`;
const truthLine = (text) => ['The truth is:', answerLine(text)]; // the answer piece is the same one a fake uses
let soonMade = ''; // what was last handed to audio.prepare

export default {
  drawRules,

  onSnapshot(prev, s, audio) {
    const { sfx, say, pick } = audio;
    const nameOf = (id) => s.players.find((p) => p.id === id)?.name ?? 'Someone';
    const list = (ids) => {
      const names = ids.map(nameOf);
      return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    };
    const phaseChanged = !prev || prev.phase !== s.phase || prev.q !== s.q;
    if (phaseChanged && s.phase === 'round') {
      sfx.chime();
      say(s.round === 1 ? 'Round one. Get ready to fib.' : s.round === 2 ? 'Round two. Everything is worth double!' : 'The final fact. Triple points!', { delay: 0.2 });
    }
    // Make what the narrator will read before it's needed: the next fact, each fake as it's written, and
    // every answer on the board, and the words that announce the truth.
    const soonKey = JSON.stringify([s.soon, s.phase === 'pick' && s.options]);
    if (soonKey !== soonMade) {
      soonMade = soonKey;
      if (s.soon?.fact) audio.prepare(factLine(s.soon.fact));
      for (const t of s.soon?.fakes ?? []) audio.prepare(answerLine(t));
      if (s.phase === 'pick') for (const o of s.options) audio.prepare(truthLine(o.text));
    }
    if (phaseChanged && s.phase === 'write' && s.fact) {
      sfx.swish();
      say(factLine(s.fact), { delay: 0.4, interrupt: true });
    }
    if (!prev) return;
    if (s.phase === 'write' && s.written.length > prev.written.length) sfx.click();
    if (phaseChanged && s.phase === 'pick') {
      sfx.shuffle();
      say(pick(['Now, find the truth.', 'Which one is true?', 'One of these is real. Which one?']), { delay: 0.3 });
    }
    if (s.phase === 'pick' && s.picked.length > prev.picked.length) sfx.click();
    if ((s.phase === 'write' || s.phase === 'pick') && s.left !== prev.left && s.left <= 5 && s.left > 0) sfx.tick();
    if (s.phase === 'reveal' && (phaseChanged || s.step !== prev.step)) {
      const st = s.reveal[s.step];
      if (!st) return;
      sfx.whoosh();
      if (st.truth) {
        sfx.drumroll?.();
        say(truthLine(st.text), { delay: 0.5, interrupt: true });
        setTimeout(() => {
          sfx.slam();
          sfx.fanfare();
        }, STAMP_AT * 1000);
      } else {
        const fooled = st.pickers.length;
        say([answerLine(st.text), fooled === 1 ? `${nameOf(st.pickers[0])} fell for it.` : `${fooled} people fell for it.`], { delay: 0.2, interrupt: true });
        setTimeout(() => {
          sfx.slam();
          if (st.house) sfx.sadTrombone();
          say(st.house ? 'That was our fake!' : `${list(st.authors)} wrote that!`, { delay: 0.1 });
        }, STAMP_AT * 1000);
      }
    }
    if (phaseChanged && s.phase === 'scores') sfx.jingle();
  },

  draw(ctx, { cur: s, arena, now }) {
    const W = arena.w;
    const H = arena.h;
    const dt = Math.min(0.1, (now - (lastNow || now)) / 1000);
    lastNow = now;
    const key = `${s.q}:${s.phase}`;
    if (key !== phaseKey) {
      phaseKey = key;
      phaseAt = now;
    }
    const sk = `${s.q}:${s.phase}:${s.step}`;
    if (sk !== stepKey) {
      stepKey = sk;
      stepAt = now;
    }
    // The round card shows once its clock starts (it stands still under the rules intro).
    if (s.phase === 'round' && s.q !== lastRoundCard && s.left < s.limit) {
      lastRoundCard = s.q;
      banner = { text: s.round === 3 ? 'The final fact' : `Round ${s.round}`, sub: s.round === 1 ? 'Write fakes, find the truth' : s.round === 2 ? 'Double points' : 'Triple points', at: now, dur: 3600 };
    }
    const pt = (now - phaseAt) / 1000;
    const rt = (now - stepAt) / 1000;

    ctx.drawImage(background(W, H), 0, 0, W, H);
    header(ctx, s, now);

    const cur = s.phase === 'reveal' ? s.reveal[s.step] : null;
    if (s.fact) {
      const truthShown = (cur?.truth && rt > STAMP_AT) || s.phase === 'scores';
      const drop = s.phase === 'write' ? easeBack(clamp01(pt / 0.6)) : 1;
      ctx.save();
      ctx.translate(0, (1 - drop) * -420);
      const where = s.mult === 3 ? 'THE FINAL FACT · ×3' : `FACT ${s.q} OF ${s.qs} · ROUND ${s.round}${s.mult > 1 ? ` · ×${s.mult}` : ''}`;
      drawClipping(ctx, CLIP.x, CLIP.y, CLIP.w, CLIP.h, s.fact, { answer: truthShown ? s.answer : null, fill: s.phase === 'scores' ? 1 : (rt - STAMP_AT) / 0.6, kicker: `THE TALL TALES GAZETTE  ·  ${where}` });
      drawPin(ctx, CLIP.x - CLIP.w / 2 + 40, CLIP.y - CLIP.h / 2 + 18, 13, BRASS);
      drawPin(ctx, CLIP.x + CLIP.w / 2 - 40, CLIP.y - CLIP.h / 2 + 18, 13, BRASS);
      ctx.restore();
    }

    if (s.phase === 'write') writing(ctx, s, now, pt);
    else if (s.phase === 'pick') picking(ctx, s, now, pt);
    else if (s.phase === 'reveal') revealing(ctx, s, now, rt);
    else if (s.phase === 'scores') scores(ctx, s, now, pt);

    shelf(ctx, s, now, cur, rt);
    fx.draw(ctx, dt);
    drawBanner(ctx, now);
  },
};

// ---- Background -----------------------------------------------------------------------------

function background(W, H) {
  if (!bgCache) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    // walnut boards
    g.fillStyle = '#3a2416';
    g.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 200) {
      const wg = g.createLinearGradient(x, 0, x + 200, 0);
      wg.addColorStop(0, '#4a2e1b'); wg.addColorStop(0.5, '#563621'); wg.addColorStop(1, '#45291a');
      g.fillStyle = wg; g.fillRect(x, 0, 198, H);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + 198, 0, 2, H);
      g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = 1.5;
      for (let k = 0; k < 6; k++) { const xx = x + 18 + k * 30; g.beginPath(); g.moveTo(xx, 0); g.bezierCurveTo(xx + 10, H * 0.3, xx - 10, H * 0.6, xx + 4, H); g.stroke(); }
    }
    // the warm lamp pool
    const lg = g.createRadialGradient(800, 420, 80, 800, 420, 900);
    lg.addColorStop(0, 'rgba(255,214,150,.28)'); lg.addColorStop(0.5, 'rgba(255,190,120,.08)'); lg.addColorStop(1, 'rgba(0,0,0,.55)');
    g.fillStyle = lg; g.fillRect(0, 0, W, H);
    // a coffee ring, a paper clip and a pencil
    g.strokeStyle = 'rgba(40,20,8,.35)'; g.lineWidth = 6;
    g.beginPath(); g.arc(1460, 640, 46, 0.3, Math.PI * 1.9); g.stroke();
    g.save(); g.translate(1490, 300); g.rotate(0.5); g.strokeStyle = '#b8b2a8'; g.lineWidth = 4; g.beginPath(); g.roundRect(-12, -36, 24, 72, 12); g.moveTo(-5, -26); g.lineTo(-5, 22); g.stroke(); g.restore();
    drawPencil(g, 150, 700, 150, -0.5);
    // the shadow under the seat row
    const sg = g.createLinearGradient(0, 760, 0, H);
    sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(1, 'rgba(0,0,0,.45)');
    g.fillStyle = sg; g.fillRect(0, 760, W, H - 760);
    bgCache = c;
  }
  return bgCache;
}

// ---- Header ---------------------------------------------------------------------------------------

function header(ctx, s, now) {
  if ((s.phase === 'write' || s.phase === 'pick') && s.limit) {
    const x = 1440, y = 112, r = 46, left = s.left, low = left <= 5;
    ctx.fillStyle = low ? KCREAM : 'rgba(20,12,8,.88)';
    ctx.beginPath(); ctx.arc(x, y, r + 8, 0, Math.PI * 2); ctx.fill();
    ringArc(ctx, x, y, r, clamp01(left / s.limit), low ? KINK : KCREAM, { lw: 7, track: 'rgba(255,246,234,.18)' });
    klabel(ctx, String(left), x, y + 2, { size: 42, font: 'display', color: low ? KINK : KCREAM });
    const n = s.players.length;
    const got = s.phase === 'write' ? s.written.length : s.picked.length;
    const str = s.phase === 'write' ? `${got} of ${n} in` : `${got} of ${n} picked`;
    ctx.font = canvasFont('text', 22, 700);
    const w = ctx.measureText(str).width + 32;
    ctx.fillStyle = 'rgba(20,12,8,.88)';
    ctx.beginPath(); ctx.roundRect(x - w / 2, y + r + 18, w, 36, 18); ctx.fill();
    klabel(ctx, str, x, y + r + 37, { size: 22, color: KCREAM, weight: 700 });
  }
}

function clock(ctx, x, y, r, left, limit, now) {
  const k = clamp01(left / limit);
  const low = left <= 5;
  const col = low ? '#e0444c' : left <= 10 ? '#f0a020' : '#3f8a5a';
  ctx.save();
  if (low) {
    const p = 1 + 0.06 * Math.sin(now / 90);
    ctx.translate(x, y);
    ctx.scale(p, p);
    ctx.translate(-x, -y);
  }
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath();
  ctx.arc(x + 3, y + 5, r + 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.arc(x, y, r + 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = `900 ${r * 0.72}px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(left), x, y + 2);
  ctx.restore();
}

// ---- Phases ---------------------------------------------------------------------------------------

/** Where each answer slip sits on the board. */
function grid(n) {
  // Five slips to a row (two rows for up to 10, three for 11), pinned under the clipping.
  const cols = n <= 4 ? n : n <= 10 ? Math.ceil(n / 2) : 4;
  const rows = Math.ceil(n / cols);
  const w = cols <= 3 ? 340 : cols === 4 ? 290 : 250;
  const h = rows <= 2 ? 118 : 88;
  const gx = 26;
  const gy = rows <= 2 ? 34 : 16;
  const y0 = 300 + (410 - (rows * h + (rows - 1) * gy)) / 2 + h / 2;
  return Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / cols);
    const inRow = Math.min(cols, n - r * cols);
    const c = i % cols;
    const x = 800 + (c - (inRow - 1) / 2) * (w + gx);
    return { x, y: y0 + r * (h + gy), w, h, rot: (((i * 37) % 7) - 3) * 0.006 };
  });
}

/** A slip face down: a navy back with the paper's name. */
function slipBack(ctx, x, y, w, h, rot, seed) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = 'rgba(0,0,0,.4)';
  ctx.fillRect(-w / 2 + 5, -h / 2 + 7, w, h);
  ctx.fillStyle = SEMANTIC.suits[0].color;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = 'rgba(255,246,234,.12)'; ctx.lineWidth = 2;
  for (let k = -h; k < w; k += 14) { ctx.beginPath(); ctx.moveTo(-w / 2 + k, -h / 2); ctx.lineTo(-w / 2 + k + h, h / 2); ctx.stroke(); }
  klabel(ctx, 'Tall Tales', 0, 6, { size: Math.min(30, h * 0.3), font: 'display', color: KCREAM });
  drawPin(ctx, 0, -h / 2 + 12, 9, BRASS);
  ctx.restore();
  void seed;
}

function writing(ctx, s, now, pt) {
  const n = s.written.length;
  // Face-down slips pin up as the fakes come in.
  const spots = grid(Math.max(n, 1));
  for (let i = 0; i < n; i++) {
    const p = spots[i];
    const k = easeBack(clamp01((now - (slipIn.get(`${s.q}:${s.written[i]}`) ?? (slipIn.set(`${s.q}:${s.written[i]}`, now), now))) / 350));
    ctx.save();
    ctx.globalAlpha = clamp01(k * 2);
    ctx.translate(p.x, p.y);
    ctx.scale(lerp(1.4, 1, k), lerp(1.4, 1, k));
    slipBack(ctx, 0, 0, p.w, p.h, p.rot * 3, i);
    ctx.restore();
  }
  if (!n) {
    const bob = Math.sin(now / 260) * 6;
    drawPencil(ctx, 560, 500 + bob, 120, -0.5);
    klabel(ctx, 'Write a fake answer on your phone', 840, 490, { size: 40, font: 'display', color: KCREAM, stroke: KINK, lw: 7 });
    klabel(ctx, 'Make it sound true!', 840, 544, { size: 28, color: KCREAM, weight: 700 });
  }
}
const slipIn = new Map();

function picking(ctx, s, now, pt) {
  const spots = grid(s.options.length);
  s.options.forEach((o, i) => {
    const p = spots[i];
    const k = easeBack(clamp01((pt - i * 0.08) / 0.4));
    if (k <= 0) return;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(k, k);
    drawSlip(ctx, 0, 0, p.w, p.h, o.text, { rot: p.rot, pin: BRASS, size: p.h > 90 ? 38 : 32, seed: i + 11 });
    ctx.restore();
  });
}

function revealing(ctx, s, now, rt) {
  const spots = grid(s.options.length);
  const cur = s.reveal[s.step];
  // The other slips fade away while this one has the floor.
  const fade = 1 - clamp01(rt / 0.35);
  if (s.step === 0 && fade > 0) {
    ctx.save();
    ctx.globalAlpha = fade;
    s.options.forEach((o, i) => {
      if (o.id === cur?.id) return;
      const p = spots[i];
      drawSlip(ctx, p.x, p.y, p.w, p.h, o.text, { rot: p.rot, pin: BRASS, size: p.h > 90 ? 38 : 32, seed: i + 11 });
    });
    ctx.restore();
  }
  if (!cur) return;
  const i = s.options.findIndex((o) => o.id === cur.id);
  // The first slip flies in from its spot on the board; later ones drop in from above.
  const from = s.step === 0 ? spots[Math.max(0, i)] : { x: FOCUS.x, y: -120, w: FOCUS.w, h: FOCUS.h };
  const k = ease(clamp01(rt / 0.5));
  const x = lerp(from.x, FOCUS.x, k);
  const y = lerp(from.y, FOCUS.y, k);
  const w = lerp(from.w, FOCUS.w, k);
  const h = lerp(from.h, FOCUS.h, k);
  // Who fell for it (or found it), gathered round the slip.
  const who = cur.pickers.map((id) => s.players.find((p) => p.id === id)).filter(Boolean);
  const stamped = rt > STAMP_AT;
  drawSlip(ctx, x, y, w, h, cur.text, { rot: -0.01, pin: BRASS, size: 56, seed: 41, glow: stamped && cur.truth ? 'rgba(255,214,120,.8)' : null });
  who.forEach((p, j) => {
    // their badges fly in from their seats and settle on the slip's lower edge
    const tx = FOCUS.x - ((who.length - 1) * 46) / 2 + j * 46;
    const ty = FOCUS.y + FOCUS.h / 2 + 4;
    const si = s.players.findIndex((q) => q.id === p.id);
    const sx = seatX(s.players.length, si);
    const a = ease(clamp01((rt - 0.5 - j * 0.12) / 0.45));
    if (a <= 0) return;
    drawBadge(ctx, lerp(sx, tx, a), lerp(SEAT_Y - 40, ty, a) - Math.sin(a * Math.PI) * 140, 42, seated(p));
  });
  if (who.length && rt > 1) klabel(ctx, cur.truth ? `${who.length} found it` : `${who.length} fell for it`, FOCUS.x, FOCUS.y + FOCUS.h / 2 + 46, { size: 22, color: KCREAM, weight: 700, stroke: KINK, lw: 5 });
  const sk = clamp01((rt - STAMP_AT) / 0.18);
  if (cur.truth) {
    drawStamp(ctx, FOCUS.x + FOCUS.w / 2 - 60, FOCUS.y - FOCUS.h / 2 + 4, '✓ TRUE', TRUE_INK, { size: 48, rot: 0.18, k: sk });
    const key = `${s.q}:truth`;
    if (stamped && burstDone !== key) {
      burstDone = key;
      fx.burst(FOCUS.x, FOCUS.y, 90, { kind: 'confetti', colors: [SEMANTIC.gold.hi, SEMANTIC.gold.mid, '#fff6ea', '#e9dcc8'], speed: [250, 750], life: [1.2, 2.4], size: [5, 10], angle: -Math.PI / 2, spread: Math.PI * 1.2, gravity: 500 });
    }
    if (stamped) {
      const line = who.length ? `${who.length === 1 ? who[0].name : `${who.length} players`} found it · +${fmt(cur.pts)}` : 'Nobody found it!';
      klabel(ctx, line, FOCUS.x, FOCUS.y - FOCUS.h / 2 - 34, { size: 34, font: 'display', color: KCREAM, stroke: KINK, lw: 7 });
    }
  } else {
    drawStamp(ctx, FOCUS.x + FOCUS.w / 2 - 60, FOCUS.y - FOCUS.h / 2 + 4, '✗ FAKE', KINK, { size: 48, rot: 0.18, k: sk });
    if (stamped) {
      const authors = cur.authors.map((id) => s.players.find((p) => p.id === id)).filter(Boolean).map(seated);
      const line = cur.house || !authors.length ? 'Our own fake! No points for anyone.' : `${authors.map((a) => a.name).join(' & ')} wrote it · +${fmt(cur.pts)}${authors.length > 1 ? ' each' : ''}`;
      const a = easeBack(clamp01((rt - STAMP_AT - 0.15) / 0.3));
      ctx.save();
      ctx.translate(FOCUS.x, FOCUS.y - FOCUS.h / 2 - 34);
      ctx.scale(a, a);
      klabel(ctx, line, 0, 0, { size: 34, font: 'display', color: KCREAM, stroke: KINK, lw: 7 });
      ctx.restore();
    }
  }
}

function scores(ctx, s, now, pt) {
  const ranked = [...s.players].sort((a, b) => b.score - a.score);
  const rows = ranked.length;
  const rh = Math.min(36, 270 / rows);
  const h = rows * rh + 30;
  ctx.save();
  ctx.translate(800, 438 + h / 2);
  ctx.rotate(0.006);
  paperSheet(ctx, 760, h, { color: '#f6ecd2', seed: 21, lines: false });
  ranked.forEach((p, i) => {
    const k = ease(clamp01((pt - i * 0.1) / 0.4));
    const y = -h / 2 + 15 + rh * i + rh / 2;
    ctx.globalAlpha = k;
    drawBadge(ctx, -330, y, rh * 0.8, seated(p));
    ctx.fillStyle = INK;
    ctx.font = `800 ${rh * 0.66}px ${TYPE}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${i + 1}. ${seated(p).name}`, -300, y + 1);
    const g = s.gained[p.id] ?? 0;
    if (g) {
      ctx.fillStyle = TRUE_INK;
      ctx.textAlign = 'right';
      ctx.fillText(`+${fmt(g)}`, 170, y + 1);
    }
    ctx.fillStyle = INK;
    ctx.textAlign = 'right';
    ctx.font = `900 ${rh * 0.7}px ${SERIF}`;
    ctx.fillText(fmt(p.score), 350, y + 1);
  });
  ctx.restore();
  drawPin(ctx, 800, 446, 12, RED_INK);
}

// ---- The players on the shelf --------------------------------------------------------------------

/** Scores as the TV shows them: in the reveal, points arrive when their stamp comes down. */
function shownScore(s, p, rt) {
  if (s.phase !== 'reveal') return p.score;
  let hidden = 0;
  s.reveal.forEach((st, i) => {
    if (i < s.step || (i === s.step && rt > STAMP_AT)) return;
    if ((st.truth ? st.pickers : st.authors).includes(p.id)) hidden += st.pts;
  });
  return p.score - hidden;
}

function shelf(ctx, s, now, cur, rt) {
  pawnRow(ctx, s.players, now / 1000, (p) => {
    const done = s.phase === 'write' ? s.written.includes(p.id) : s.phase === 'pick' ? s.picked.includes(p.id) : false;
    const busy = (s.phase === 'write' || s.phase === 'pick') && !done && p.connected;
    const wrote = cur && !cur.truth && cur.authors.includes(p.id) && rt > STAMP_AT;
    const found = cur?.truth && cur.pickers.includes(p.id) && rt > STAMP_AT;
    const fooled = cur && !cur.truth && cur.pickers.includes(p.id) && rt > STAMP_AT;
    return { score: fmt(shownScore(s, p, rt)), tick: done ? '✓' : busy ? (s.phase === 'write' ? '✎' : '?') : null, done, pose: wrote || found ? 'cheer' : fooled ? 'sad' : busy ? 'thinking' : 'idle', ring: wrote || found ? SEMANTIC.gold.hi : null };
  }, { y: SEAT_Y });
}
const doneAt = new Map();

/** A name cut to fit its spot on the shelf (9 or 10 players sit closer together). */
function clipName(ctx, name, w) {
  ctx.font = `900 22px ${SANS}`;
  if (ctx.measureText(name).width <= w) return name;
  let t = name;
  while (t.length > 3 && ctx.measureText(`${t}…`).width > w) t = t.slice(0, -1);
  return `${t}…`;
}

function drawBanner(ctx, now) {
  if (!banner) return;
  const t = (now - banner.at) / banner.dur;
  if (t >= 1) return void (banner = null);
  const pop = easeBack(clamp01((now - banner.at) / 260));
  ctx.save();
  ctx.globalAlpha = t > 0.85 ? (1 - t) / 0.15 : 1;
  ctx.translate(800, 420);
  ctx.scale(pop, pop);
  ctx.font = `900 64px ${SERIF}`;
  const w = Math.max(380, ctx.measureText(banner.text).width + 100);
  ribbon(ctx, 0, 0, w, 96, '#7a1f3d');
  outlined(ctx, banner.text, 0, 2, { size: 64, color: CREAM, stroke: INK, font: SERIF, line: 9 });
  if (banner.sub) {
    ctx.font = '800 30px system-ui, -apple-system, sans-serif';
    const sw = ctx.measureText(banner.sub).width + 44;
    ctx.fillStyle = 'rgba(26,10,8,.85)';
    roundRect(ctx, -sw / 2, 64, sw, 48, 24);
    ctx.fill();
    outlined(ctx, banner.sub, 0, 89, { size: 30, color: '#ffffff', stroke: INK, weight: 800, line: 5 });
  }
  ctx.restore();
}

// ---- How-to-play pictures ------------------------------------------------------------------------

const DEMO = { fact: 'A group of flamingos is called a ___.', answer: 'flamboyance', fakes: ['parade', 'blush', 'pinkery'] };

function drawRules(ctx, art, t, box) {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();
  drawCork(ctx, box.x + 20, box.y + 10, box.w - 40, box.h - 20, 3);

  if (art === 'fact') {
    const k = easeBack(clamp01(t / 0.6));
    ctx.save();
    ctx.translate(0, (1 - k) * -300);
    drawClipping(ctx, cx, cy - 10, 820, 250, DEMO.fact, {});
    ctx.restore();
  } else if (art === 'fake') {
    const typed = 'parade'.slice(0, Math.floor(clamp01((t - 0.8) / 1.4) * 6));
    phone(ctx, cx - 250, cy, 1.25, (g, w, h) => {
      g.fillStyle = '#e8e2d4';
      g.font = '700 15px system-ui';
      g.textAlign = 'center';
      wrap(g, DEMO.fact.replace('___', '_____'), w - 20).forEach((l, i) => g.fillText(l, w / 2, 40 + i * 20));
      g.fillStyle = '#fff';
      roundRect(g, 12, 120, w - 24, 44, 10);
      g.fill();
      g.fillStyle = INK;
      g.font = '700 20px system-ui';
      g.textAlign = 'left';
      g.fillText(typed + (Math.floor(t * 2) % 2 ? '|' : ''), 24, 149);
      g.fillStyle = '#ffc93c';
      roundRect(g, 40, 180, w - 80, 40, 18);
      g.fill();
      g.fillStyle = INK;
      g.textAlign = 'center';
      g.font = '900 18px system-ui';
      g.fillText('Send', w / 2, 206);
    });
    const k = easeBack(clamp01((t - 2.6) / 0.4));
    if (k > 0) {
      ctx.save();
      ctx.translate(cx + 200, cy - 60);
      ctx.scale(k, k);
      drawSlip(ctx, 0, 0, 340, 90, 'parade', { pin: RED_INK, size: 40, rot: -0.03 });
      ctx.restore();
    }
    const n = clamp01((t - 3.6) / 0.4);
    if (n > 0) {
      ctx.globalAlpha = n;
      drawSlip(ctx, cx + 200, cy + 80, 340, 90, 'flamboyance', { pin: GREEN_INK, size: 40, rot: 0.02 });
      drawStamp(ctx, cx + 200 + 120, cy + 80 - 44, 'TRUE!', GREEN_INK, { size: 26, rot: 0.18 });
      outlined(ctx, 'try another', cx + 200, cy + 160, { size: 24, color: CREAM, line: 5 });
      ctx.globalAlpha = 1;
    }
  } else if (art === 'pick') {
    const opts = ['parade', 'flamboyance', 'blush', 'pinkery'];
    opts.forEach((o, i) => {
      const x = cx + ((i % 2) - 0.5) * 420;
      const y = cy - 70 + Math.floor(i / 2) * 130;
      const k = easeBack(clamp01((t - i * 0.15) / 0.4));
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(k, k);
      drawSlip(ctx, 0, 0, 380, 96, o, { pin: PIN_COLORS[i], size: 40, rot: (i - 1.5) * 0.01, seed: i + 5, glow: t > 3 && i === 1 ? 'rgba(90,220,130,.8)' : null });
      ctx.restore();
    });
    // The magnifier wanders, then settles on the truth.
    const path = [[0, 0], [1, 0], [0, 1], [1, 1], [1, 0]];
    const seg = Math.min(path.length - 1, Math.floor(t / 0.7));
    const f = ease(clamp01((t - seg * 0.7) / 0.6));
    const [a, b] = [path[seg], path[Math.min(path.length - 1, seg + 1)]];
    const mx = cx + (lerp(a[0], b[0], f) - 0.5) * 420 + 120;
    const my = cy - 70 + lerp(a[1], b[1], f) * 130 + 10;
    drawMagnifier(ctx, mx, my, 34);
    if (t > 3.2) drawStamp(ctx, cx + 210 + 150, cy - 70 - 46, 'TRUE', GREEN_INK, { size: 30, rot: 0.18, k: clamp01((t - 3.2) / 0.2) });
  } else if (art === 'score') {
    drawSlip(ctx, cx - 240, cy - 60, 360, 96, 'flamboyance', { pin: GREEN_INK, size: 40 });
    drawStamp(ctx, cx - 240 + 150, cy - 60 - 46, 'TRUE', GREEN_INK, { size: 30, rot: 0.18, k: clamp01((t - 0.4) / 0.2) });
    pawn(ctx, cx - 240, cy + 70, '#3fa7ff', { r: 30 });
    if (t > 0.8) outlined(ctx, '+1,000', cx - 240, cy + 140, { size: 36, color: '#9ff0b8', font: SERIF, line: 7 });
    drawSlip(ctx, cx + 240, cy - 60, 360, 96, 'parade', { pin: RED_INK, size: 40 });
    drawStamp(ctx, cx + 240 + 150, cy - 60 - 46, 'FAKE', RED_INK, { size: 30, rot: 0.18, k: clamp01((t - 1.6) / 0.2) });
    pawn(ctx, cx + 240, cy + 70, '#ff5a5f', { r: 30, ring: t > 2 ? '#ffd166' : null });
    pawn(ctx, cx + 150, cy + 60, '#4cd97b', { r: 22, sad: t > 2 });
    pawn(ctx, cx + 330, cy + 60, '#ffc93c', { r: 22, sad: t > 2 });
    if (t > 2) outlined(ctx, '+500 for each fooled', cx + 240, cy + 140, { size: 30, color: '#ffd166', font: SERIF, line: 6 });
  }
  ctx.restore();
}
