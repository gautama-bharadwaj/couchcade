// Tall Tales TV: a newsroom corkboard. The fact is a newspaper clipping pinned at the top; the
// answers go up as typed paper slips; players stand on the shelf along the bottom. Rules are in
// server/games/tales.js; the pieces are drawn by public/art/tales.js.
//
// Things that happen get a little show: slips pin up face down as fakes come in, then turn into the
// answers for the pick. In the reveal each fake people fell for flies to the middle, the players who
// picked it gather round, and a red FAKE stamp slams down with whose fake it was. The truth comes
// last: a green TRUE stamp, the answer inked into the clipping, and confetti for whoever found it.

import { pawn, phone } from './rules/kit.js';
import { CREAM, INK, SANS, SERIF, clamp01, ease, easeBack, outlined, particles, ribbon, roundRect } from '../../art/cards.js';
import { GREEN_INK, RED_INK, TYPE, drawClipping, drawCork, drawMagnifier, drawPencil, drawPin, drawSlip, drawStamp, paperSheet, wrap } from '../../art/tales.js';

const CLIP = { x: 800, y: 262, w: 1140, h: 300 };
const FOCUS = { x: 800, y: 570, w: 660, h: 138 };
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
    if (phaseChanged && s.phase === 'write' && s.fact) {
      sfx.swish();
      say(`${s.fact.replace('___', 'blank')} Write a fake answer.`, { delay: 0.4, interrupt: true });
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
        say(`The truth is: ${st.text}!`, { delay: 0.5, interrupt: true });
        setTimeout(() => {
          sfx.slam();
          sfx.fanfare();
        }, STAMP_AT * 1000);
      } else {
        const fooled = st.pickers.length;
        say(`${st.text}. ${fooled === 1 ? `${nameOf(st.pickers[0])} fell for it.` : `${fooled} people fell for it.`}`, { delay: 0.2, interrupt: true });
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
      drawClipping(ctx, CLIP.x, CLIP.y, CLIP.w, CLIP.h, s.fact, { answer: truthShown ? s.answer : null, fill: s.phase === 'scores' ? 1 : (rt - STAMP_AT) / 0.6, kicker: s.mult === 1 ? 'STRANGE BUT TRUE' : s.mult === 2 ? 'STRANGE BUT TRUE · DOUBLE POINTS' : 'THE FINAL FACT · TRIPLE POINTS' });
      drawPin(ctx, CLIP.x - CLIP.w / 2 + 40, CLIP.y - CLIP.h / 2 + 18, 13, '#2f6fb3');
      drawPin(ctx, CLIP.x + CLIP.w / 2 - 40, CLIP.y - CLIP.h / 2 + 18, 13, '#2f6fb3');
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
    g.fillStyle = '#3b2414';
    g.fillRect(0, 0, W, H);
    drawCork(g, 24, 24, W - 48, SHELF_Y - 24, 9);
    // Wooden frame
    g.strokeStyle = '#5b3518';
    g.lineWidth = 24;
    g.strokeRect(12, 12, W - 24, H - 24);
    g.strokeStyle = 'rgba(255,220,170,.15)';
    g.lineWidth = 2;
    g.strokeRect(24, 24, W - 48, H - 48);
    // The shelf the players stand on.
    const sg = g.createLinearGradient(0, SHELF_Y, 0, H);
    sg.addColorStop(0, '#7a4a24');
    sg.addColorStop(0.12, '#5f3819');
    sg.addColorStop(1, '#2c180a');
    g.fillStyle = sg;
    g.fillRect(24, SHELF_Y, W - 48, H - SHELF_Y - 24);
    g.fillStyle = 'rgba(255,220,170,.25)';
    g.fillRect(24, SHELF_Y, W - 48, 3);
    g.fillStyle = 'rgba(0,0,0,.35)';
    g.fillRect(24, SHELF_Y - 8, W - 48, 8);
    bgCache = c;
  }
  return bgCache;
}

// ---- Header ---------------------------------------------------------------------------------------

function header(ctx, s, now) {
  // The game's name on a strip of paper, top left.
  ctx.save();
  ctx.translate(250, 62);
  ctx.rotate(-0.025);
  paperSheet(ctx, 330, 66, { color: '#f6ecd2', seed: 4 });
  ctx.fillStyle = INK;
  ctx.font = `italic 900 44px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Tall Tales', 0, 3);
  ctx.restore();
  drawPin(ctx, 250, 36, 10, RED_INK);

  if (s.q > 0 && s.phase !== 'round') {
    const label = s.mult === 3 ? 'Final fact' : `Fact ${s.q} of ${s.qs}`;
    outlined(ctx, label, 1268, 64, { size: 30, color: CREAM, font: SERIF, line: 6, align: 'right' });
    if (s.mult > 1) outlined(ctx, `×${s.mult} points`, 1268, 98, { size: 24, color: '#ffd166', line: 5, align: 'right' });
  }
  if ((s.phase === 'write' || s.phase === 'pick') && s.limit) clock(ctx, 1440, 74, 44, s.left, s.limit, now);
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
  // Up to 9 slips in 3 columns; 10 or 11 (9–10 players) in 4, so three rows still fit.
  const cols = n <= 4 ? 2 : n <= 9 ? 3 : 4;
  const rows = Math.ceil(n / cols);
  const w = cols === 2 ? 560 : cols === 3 ? 440 : 330;
  const h = rows <= 2 ? 96 : 78;
  const gx = 36;
  const gy = rows <= 2 ? 30 : 14;
  const y0 = 446 + (282 - (rows * h + (rows - 1) * gy)) / 2 + h / 2;
  return Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / cols);
    const inRow = Math.min(cols, n - r * cols);
    const c = i % cols;
    const x = 800 + (c - (inRow - 1) / 2) * (w + gx);
    return { x, y: y0 + r * (h + gy), w, h, rot: (((i * 37) % 7) - 3) * 0.006 };
  });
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
    drawSlip(ctx, 0, 0, p.w, p.h, '?  ?  ?', { rot: p.rot * 3, pin: PIN_COLORS[i % PIN_COLORS.length], size: 36, ink: '#8a7a66', seed: i + 3 });
    ctx.restore();
  }
  if (!n) {
    const bob = Math.sin(now / 260) * 6;
    drawPencil(ctx, 610, 590 + bob, 120, -0.5);
    outlined(ctx, 'Write a fake answer on your phone', 840, 590, { size: 40, color: CREAM, font: SERIF, line: 7 });
    outlined(ctx, 'Make it sound true!', 840, 640, { size: 28, color: '#ffd166', line: 5 });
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
    drawSlip(ctx, 0, 0, p.w, p.h, o.text, { rot: p.rot, pin: PIN_COLORS[i % PIN_COLORS.length], size: p.h > 90 ? 40 : 34, seed: i + 11 });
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
      drawSlip(ctx, p.x, p.y, p.w, p.h, o.text, { rot: p.rot, pin: PIN_COLORS[i % PIN_COLORS.length], size: p.h > 90 ? 40 : 34, seed: i + 11 });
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
  who.forEach((p, j) => {
    const side = j % 2 ? 1 : -1;
    const row = Math.floor(j / 2);
    const px = FOCUS.x + side * (FOCUS.w / 2 + 70 + (row % 2) * 120);
    const py = FOCUS.y - 40 + Math.floor(row / 2) * 90 + (row % 2) * 40;
    const a = easeBack(clamp01((rt - 0.5 - j * 0.12) / 0.3));
    if (a <= 0) return;
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(a, a);
    pawn(ctx, 0, 0, p.color, { r: 28, sad: !cur.truth && rt > STAMP_AT });
    outlined(ctx, p.name, 0, 46, { size: 20, color: CREAM, line: 4 });
    ctx.restore();
  });
  const stamped = rt > STAMP_AT;
  drawSlip(ctx, x, y, w, h, cur.text, { rot: -0.01, pin: cur.truth ? GREEN_INK : RED_INK, size: 56, seed: 41, glow: stamped ? (cur.truth ? 'rgba(90,220,130,.8)' : 'rgba(230,70,70,.55)') : null });
  const sk = clamp01((rt - STAMP_AT) / 0.18);
  if (cur.truth) {
    drawStamp(ctx, FOCUS.x + FOCUS.w / 2 - 60, FOCUS.y - FOCUS.h / 2 + 4, 'TRUE', GREEN_INK, { size: 48, rot: 0.18, k: sk });
    const key = `${s.q}:truth`;
    if (stamped && burstDone !== key) {
      burstDone = key;
      fx.burst(FOCUS.x, FOCUS.y, 90, { kind: 'confetti', colors: ['#4cd97b', '#ffd166', '#3fa7ff', '#ff5a5f', '#f6ecd2'], speed: [250, 750], life: [1.2, 2.4], size: [5, 10], angle: -Math.PI / 2, spread: Math.PI * 1.2, gravity: 500 });
    }
    if (stamped) {
      const line = who.length ? `${who.length === 1 ? who[0].name : `${who.length} players`} found it · +${fmt(cur.pts)}` : 'Nobody found it!';
      outlined(ctx, line, FOCUS.x, FOCUS.y + FOCUS.h / 2 + 44, { size: 32, color: who.length ? '#9ff0b8' : '#ffd166', line: 6 });
    }
  } else {
    drawStamp(ctx, FOCUS.x + FOCUS.w / 2 - 60, FOCUS.y - FOCUS.h / 2 + 4, 'FAKE', RED_INK, { size: 48, rot: 0.18, k: sk });
    if (stamped) {
      const authors = cur.authors.map((id) => s.players.find((p) => p.id === id)).filter(Boolean);
      const line = cur.house || !authors.length ? 'Our own fake! No points for anyone.' : `${authors.map((a) => a.name).join(' & ')} wrote it · +${fmt(cur.pts)}${authors.length > 1 ? ' each' : ''}`;
      const a = easeBack(clamp01((rt - STAMP_AT - 0.15) / 0.3));
      ctx.save();
      ctx.translate(FOCUS.x, FOCUS.y + FOCUS.h / 2 + 44);
      ctx.scale(a, a);
      outlined(ctx, line, 0, 0, { size: 32, color: authors[0]?.color ?? '#ffd166', line: 7 });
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
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(-330, y, rh * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = `800 ${rh * 0.66}px ${TYPE}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${i + 1}. ${p.name}`, -300, y + 1);
    const g = s.gained[p.id] ?? 0;
    if (g) {
      ctx.fillStyle = GREEN_INK;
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
  const n = s.players.length;
  const gap = Math.min(190, 1400 / Math.max(1, n));
  s.players.forEach((p, i) => {
    const x = 800 + (i - (n - 1) / 2) * gap;
    const done = s.phase === 'write' ? s.written.includes(p.id) : s.phase === 'pick' ? s.picked.includes(p.id) : false;
    const busy = (s.phase === 'write' || s.phase === 'pick') && !done && p.connected;
    const hop = done ? Math.max(0, Math.sin(((now - (doneAt.get(p.id + s.phase + s.q) ?? (doneAt.set(p.id + s.phase + s.q, now), now))) / 1000) * 10)) * 10 * (1 - clamp01((now - doneAt.get(p.id + s.phase + s.q)) / 600)) : 0;
    const wrote = cur && !cur.truth && cur.authors.includes(p.id) && rt > STAMP_AT;
    const found = cur?.truth && cur.pickers.includes(p.id) && rt > STAMP_AT;
    pawn(ctx, x, PAWN_Y + 20 - hop, p.color, { r: 30, out: !p.connected, crown: false, ring: wrote || found ? '#ffd166' : null });
    outlined(ctx, clipName(ctx, p.name, gap - 14), x, PAWN_Y + 64, { size: 22, color: CREAM, line: 5 });
    outlined(ctx, fmt(shownScore(s, p, rt)), x, PAWN_Y + 88, { size: 20, color: '#ffd166', line: 4 });
    if (busy) {
      if (s.phase === 'write') drawPencil(ctx, x + 18, PAWN_Y - 12 + Math.sin(now / 120 + i) * 4, 44, -0.9 + Math.sin(now / 160 + i) * 0.15);
      else drawMagnifier(ctx, x + 22 + Math.sin(now / 300 + i) * 6, PAWN_Y - 22, 11);
    } else if (done) {
      ctx.save();
      ctx.translate(x + 30, PAWN_Y - 16);
      ctx.rotate(0.12);
      paperSheet(ctx, 34, 24, { seed: i + 2, shadow: false });
      ctx.restore();
      drawPin(ctx, x + 30, PAWN_Y - 24, 5, PIN_COLORS[i % PIN_COLORS.length]);
    }
  });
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
  ribbon(ctx, 0, 0, w, 96, RED_INK);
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
