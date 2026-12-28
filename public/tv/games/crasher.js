// Gatecrasher TV: a house party at night. A string of bulbs hangs across a plum room, tonight's
// theme is written under it, and the guest list is twelve cream invitation cards. The players stand
// along the bottom; each clue pops up in a tag over its giver. Rules are in server/games/crasher.js;
// the cards and envelopes are drawn by public/art/crasher.js.
//
// Moments: the cards deal in at the start of a round; each clue pops over its giver and the narrator
// reads it; in the reveal every vote flies from its voter to the suspect, a drumroll, then the
// gatecrasher's pawn is lit up with the verdict; at the end the secret card glows gold (and a wrong
// guess is crossed out).

import { drawPawn, drawBadge } from '../../kit/pawn.js';
import { CREAM, INK, SEATS } from '../../kit/palette.js';
import { label, slab, ringArc, textW, clamp, seg, ease, floatText, confetti, spotlight } from '../../kit/fx.js';
import { pawnRow, seatX, seated, turnPill } from './look.js';
import { drawInvite, drawEnvelope, WINE, GOLD } from '../../art/crasher.js';

const W = 1600;
const H = 900;
const SEAT_Y = 858;
const CARD = { w: 334, h: 92, gx: 22, gy: 16, y0: 222 };
const MID_Y = 580; // the status line between the list and the players
const VOTES_AT = 0.3; // s into the reveal when the votes start to fly
const VERDICT_AT = 3.8; // s into the reveal when the gatecrasher is shown

let bgCache = null;
let phaseKey = '';
let phaseAt = 0;
let banner = null;
let lastRoundCard = 0;
const clueAt = new Map(); // `${round}:${id}` -> when its tag first showed (ms)

const nameOf = (s, id) => seated(s.players.find((p) => p.id === id) ?? { name: 'Someone' }).name;

/** Centre of guest-list card i (4 across, 3 down). */
function cardAt(i) {
  const c = i % 4;
  const r = Math.floor(i / 4);
  return { x: 800 + (c - 1.5) * (CARD.w + CARD.gx), y: CARD.y0 + r * (CARD.h + CARD.gy) };
}

export default {
  drawRules,

  onSnapshot(prev, s, audio) {
    const { cue, say, pick } = audio;
    const changed = !prev || prev.phase !== s.phase || prev.round !== s.round;
    if (changed && s.phase === 'invite') {
      cue('card');
      say([`Round ${s.round}.`, `Tonight's party: ${s.theme}.`, pick(["One of you wasn't invited.", 'One of you is a gatecrasher.', "Somebody here wasn't on the list."])], { delay: 0.3, interrupt: true });
    }
    if (!prev) return;
    // A clue came in (or a turn ran out).
    if (s.clues.length > prev.clues.length) {
      const c = s.clues[s.clues.length - 1];
      if (c.text) {
        cue('pop');
        say(`${nameOf(s, c.id)}: ${c.text}.`, { interrupt: true });
      } else cue('fail');
    }
    if (s.phase === 'clue' && s.giver && s.giver !== prev.giver) cue('turn');
    if (changed && s.phase === 'vote') {
      cue('chime');
      say(pick(['Who crashed the party? Vote now.', "Time to vote. Who wasn't invited?", 'Vote! Who is the gatecrasher?']), { delay: 0.6 });
    }
    if (s.phase === 'vote' && s.voted.length > prev.voted.length) cue('pop');
    if (['clue', 'vote', 'guess'].includes(s.phase) && s.left !== prev.left && s.left <= 5 && s.left > 0) cue('tick');
    if (changed && s.phase === 'reveal') {
      const n = Object.keys(s.votes).length;
      for (let i = 0; i < Math.min(n, 6); i++) setTimeout(() => cue('whoosh'), (VOTES_AT + i * 0.18) * 1000);
      setTimeout(() => cue('drumroll', 1.6), (VERDICT_AT - 1.7) * 1000);
      setTimeout(() => {
        const who = nameOf(s, s.crasher);
        if (s.caught) {
          cue('slam');
          say(`${who} was the gatecrasher! Caught!`, { interrupt: true });
        } else {
          cue('reveal');
          say(`It was ${who}! And they got away with it.`, { interrupt: true });
        }
      }, VERDICT_AT * 1000);
    }
    if (changed && s.phase === 'guess') say(`${nameOf(s, s.crasher)}, one last chance. Guess the secret.`, { delay: 0.3 });
    if (changed && s.phase === 'result') {
      const right = s.caught && s.guess === s.secret;
      cue(right || !s.caught ? 'reveal' : 'success');
      const text = s.list[s.secret];
      say([s.caught && s.guess != null ? (right ? 'Right!' : 'Wrong!') : '', 'The secret was:', `${text}.`].filter(Boolean), { delay: 0.3, interrupt: true });
      setTimeout(() => cue('coin'), 1200);
    }
  },

  draw(ctx, { cur: s, now }) {
    const t = now / 1000;
    const key = `${s.round}:${s.phase}`;
    if (key !== phaseKey) {
      phaseKey = key;
      phaseAt = now;
    }
    const pt = (now - phaseAt) / 1000;
    // The round card shows once the invite clock starts (it stands still under the rules intro).
    if (s.phase === 'invite' && s.round !== lastRoundCard && s.left < s.limit) {
      lastRoundCard = s.round;
      banner = { text: `Round ${s.round}`, sub: s.round === s.rounds ? 'The last party' : 'Someone wasn’t invited…', at: now, dur: 3200 };
    }

    ctx.drawImage(background(), 0, 0, W, H);
    lights(ctx, t);
    header(ctx, s);
    guestList(ctx, s, now, pt);

    if (s.phase === 'invite') inviting(ctx, s, t, pt);
    else if (s.phase === 'clue') clueing(ctx, s, t);
    else if (s.phase === 'vote') voting(ctx, s);
    else if (s.phase === 'guess') guessing(ctx, s, t);
    else if (s.phase === 'result') result(ctx, s, t, pt);

    const revealing = s.phase === 'reveal';
    if (revealing) reveal(ctx, s, t, pt);
    else if (s.phase !== 'result') clueTags(ctx, s, now);
    seats(ctx, s, t, pt);
    if (revealing) verdict(ctx, s, t, pt);
    drawBanner(ctx, now);
  },
};

// ---- The room -----------------------------------------------------------------------------------

function background() {
  if (bgCache) return bgCache;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const wall = g.createLinearGradient(0, 0, 0, H);
  wall.addColorStop(0, '#2c0f2a');
  wall.addColorStop(0.7, '#1f0a1f');
  wall.addColorStop(1, '#120612');
  g.fillStyle = wall;
  g.fillRect(0, 0, W, H);
  // damask-ish wallpaper: faint diamonds
  g.strokeStyle = 'rgba(255,230,200,.04)';
  g.lineWidth = 2;
  for (let y = 40; y < 720; y += 70) {
    for (let x = (y / 70) % 2 ? 35 : 0; x < W; x += 70) {
      g.beginPath();
      g.moveTo(x, y - 18); g.lineTo(x + 14, y); g.lineTo(x, y + 18); g.lineTo(x - 14, y); g.closePath();
      g.stroke();
    }
  }
  // a warm glow in the middle of the room
  const glow = g.createRadialGradient(800, 360, 60, 800, 360, 900);
  glow.addColorStop(0, 'rgba(255,190,130,.16)');
  glow.addColorStop(1, 'rgba(0,0,0,.45)');
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  // the floor the players stand on
  g.fillStyle = '#1a0d14';
  g.fillRect(0, 760, W, H - 760);
  for (let x = 0; x < W; x += 120) {
    g.fillStyle = x % 240 ? 'rgba(255,255,255,.025)' : 'rgba(0,0,0,.12)';
    g.fillRect(x, 760, 120, H - 760);
  }
  g.fillStyle = 'rgba(255,220,180,.12)';
  g.fillRect(0, 760, W, 3);
  // a velvet rope by the door on the left
  rope(g, 30, 175, 640);
  bgCache = c;
  return c;
}

function rope(g, x0, x1, y) {
  for (const x of [x0, x1]) {
    g.fillStyle = GOLD.mid;
    g.fillRect(x - 5, y - 70, 10, 120);
    g.beginPath(); g.arc(x, y - 74, 11, 0, Math.PI * 2); g.fill();
    g.fillStyle = GOLD.lo;
    g.beginPath(); g.ellipse(x, y + 52, 26, 8, 0, 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = '#8e2c57';
  g.lineWidth = 12;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x0, y - 58);
  g.quadraticCurveTo((x0 + x1) / 2, y + 10, x1, y - 58);
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.15)';
  g.lineWidth = 3;
  g.stroke();
}

/** The string of party bulbs across the top, twinkling. */
function lights(ctx, t) {
  const sag = (x) => 26 + 22 * Math.sin((x / W) * Math.PI * 3) ** 2;
  ctx.strokeStyle = 'rgba(20,10,10,.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 20) (x ? ctx.lineTo(x, sag(x)) : ctx.moveTo(x, sag(x)));
  ctx.stroke();
  for (let i = 0; i < 24; i++) {
    const x = 33 + i * 67;
    const y = sag(x) + 12;
    const on = 0.65 + 0.35 * Math.sin(t * 2.2 + i * 1.7);
    const col = i % 2 ? GOLD.hi : CREAM;
    const g = ctx.createRadialGradient(x, y, 2, x, y, 28);
    g.addColorStop(0, `rgba(255,220,150,${0.5 * on})`);
    g.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 28, y - 28, 56, 56);
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.6 + 0.4 * on;
    ctx.beginPath(); ctx.ellipse(x, y, 7, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function header(ctx, s) {
  label(ctx, `TONIGHT'S PARTY  ·  ROUND ${s.round} OF ${s.rounds}`, 800, 96, { size: 20, color: GOLD.hi, weight: 700 });
  label(ctx, s.theme, 800, 140, { size: 44, font: 'display', color: CREAM, stroke: INK, lw: 8, maxW: 1150 });
  if (['clue', 'vote', 'guess'].includes(s.phase) && s.limit) {
    const x = 1470, y = 110, r = 40, low = s.left <= 5;
    ctx.fillStyle = low ? CREAM : 'rgba(20,8,16,.88)';
    ctx.beginPath(); ctx.arc(x, y, r + 8, 0, Math.PI * 2); ctx.fill();
    ringArc(ctx, x, y, r, clamp(s.left / s.limit), low ? INK : CREAM, { lw: 7, track: 'rgba(255,246,234,.18)' });
    label(ctx, String(s.left), x, y + 2, { size: 36, font: 'display', color: low ? INK : CREAM });
  }
}

function guestList(ctx, s, now, pt) {
  const done = s.phase === 'result';
  s.list.forEach((text, i) => {
    const p = cardAt(i);
    // dealt in at the start of a round
    const k = s.phase === 'invite' ? ease.back(seg(pt, i * 0.06, i * 0.06 + 0.4)) : 1;
    if (k <= 0) return;
    const secret = done && i === s.secret;
    const lift = secret ? -6 * ease.out(seg(pt, 0.3, 0.8)) : 0;
    ctx.save();
    ctx.translate(p.x, p.y + lift + (1 - k) * -60);
    ctx.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k);
    ctx.globalAlpha = clamp(k * 1.5);
    drawInvite(ctx, 0, 0, CARD.w, CARD.h, text, {
      num: i + 1,
      size: 24,
      rot: (((i * 37) % 7) - 3) * 0.004,
      glow: secret && pt > 0.3,
      dim: done && pt > 0.3 && i !== s.secret && i !== s.guess,
      cross: done && s.guess != null && i === s.guess && i !== s.secret,
    });
    ctx.restore();
  });
}

// ---- Phases -------------------------------------------------------------------------------------

function inviting(ctx, s, t, pt) {
  const bob = Math.sin(t * 3) * 5;
  const head = 'Hold the card on your phone to read your invitation';
  const w = Math.min(900, textW(ctx, head, 30, 'display'));
  const x = 800 + 60;
  drawEnvelope(ctx, x - w / 2 - 70, MID_Y + 6 + bob, 86, 56, { open: 0 });
  label(ctx, head, x, MID_Y - 12, { size: 30, font: 'display', color: CREAM, stroke: INK, lw: 7, maxW: 900 });
  label(ctx, 'Keep it secret. One of you got a blank one.', x, MID_Y + 26, { size: 24, color: 'rgba(255,246,234,.8)', maxW: 900 });
  void pt;
}

function clueing(ctx, s, t) {
  const g = s.players.find((p) => p.id === s.giver);
  if (!g) return;
  turnPill(ctx, 800, MID_Y, seated(g), `${seated(g).name}’s clue`, { t, sub: `${s.clues.length + 1} of ${s.order.length} · one word that fits the secret` });
}

function voting(ctx, s) {
  label(ctx, 'Who crashed the party?', 800, MID_Y - 8, { size: 46, font: 'display', color: CREAM, stroke: INK, lw: 8 });
  label(ctx, `${s.voted.length} of ${s.players.length} voted · vote on your phone`, 800, MID_Y + 38, { size: 24, color: 'rgba(255,246,234,.85)' });
}

function guessing(ctx, s, t) {
  const p = s.players.find((q) => q.id === s.crasher);
  if (!p) return;
  turnPill(ctx, 800, MID_Y, seated(p), `${seated(p).name} is guessing the secret…`, { t, sub: 'Caught! Right guess still scores 2' });
}

function result(ctx, s, t, pt) {
  const who = nameOf(s, s.crasher);
  const right = s.caught && s.guess === s.secret;
  const line = !s.caught ? `${who} got away with it! +3` : right ? `${who} guessed the secret! +2` : s.guess == null ? `${who} didn't guess in time` : `${who} guessed wrong!`;
  const k = ease.back(seg(pt, 0.4, 0.8));
  ctx.save();
  ctx.translate(800, MID_Y);
  ctx.scale(k, k);
  label(ctx, `The secret: “${s.list[s.secret]}”`, 0, -14, { size: 38, font: 'display', color: GOLD.hi, stroke: INK, lw: 8, maxW: 1300 });
  label(ctx, line, 0, 34, { size: 26, color: CREAM, stroke: INK, lw: 5, maxW: 1100 });
  ctx.restore();
  if (s.caught && !right) confetti(ctx, W, t, phaseAt / 1000 + 0.6, [CREAM, GOLD.hi]);
}

// ---- Players, their clues and the votes -------------------------------------------------------

/** Where a seat's clue tag sits: two staggered rows when the table is crowded. */
const tagY = (n, i) => (n > 6 && i % 2 ? 656 : 712);

function clueTags(ctx, s, now) {
  const n = s.players.length;
  s.players.forEach((p, i) => {
    const c = s.clues.find((x) => x.id === p.id);
    if (!c) return;
    const k0 = `${s.round}:${p.id}`;
    if (!clueAt.has(k0)) clueAt.set(k0, now);
    const k = ease.back(seg((now - clueAt.get(k0)) / 1000, 0, 0.35));
    const x = seatX(n, i);
    const y = tagY(n, i);
    const text = c.text ?? '…';
    const size = 26;
    const maxW = n > 6 ? 250 : 220;
    const w = Math.min(maxW, textW(ctx, text, size, 'display') + 32);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    // a little tail down to the pawn
    ctx.fillStyle = c.text ? CREAM : 'rgba(255,246,234,.4)';
    ctx.beginPath(); ctx.moveTo(-9, 20); ctx.lineTo(9, 20); ctx.lineTo(0, 34); ctx.closePath(); ctx.fill();
    slab(ctx, -w / 2, -22, w, 44, 22, c.text ? CREAM : 'rgba(255,246,234,.4)', { lip: 4, stroke: INK, lw: 3 });
    label(ctx, text, 0, 1, { size, font: 'display', color: INK, maxW: w - 20 });
    ctx.restore();
  });
}

function seats(ctx, s, t, pt) {
  const shown = s.phase === 'result';
  pawnRow(ctx, s.players, t, (p) => {
    const giving = s.phase === 'clue' && p.id === s.giver;
    const voted = s.phase === 'vote' && s.voted.includes(p.id);
    const isCrasher = s.crasher === p.id && (s.phase !== 'reveal' || pt > VERDICT_AT);
    const gained = shown ? s.gained[p.id] ?? 0 : 0;
    return {
      score: shown && pt < 1.2 ? p.score - gained : p.score,
      tick: s.phase === 'vote' ? (voted ? '✓' : '?') : giving ? '✎' : null,
      done: voted,
      pose: giving ? 'thinking' : isCrasher ? (s.caught && !(shown && s.guess === s.secret) ? 'sad' : 'cheer') : gained ? 'cheer' : 'idle',
      ring: giving ? CREAM : isCrasher ? GOLD.hi : null,
    };
  }, { y: SEAT_Y });
  if (shown) {
    const n = s.players.length;
    s.players.forEach((p, i) => {
      const g = s.gained[p.id];
      if (g) floatText(ctx, t, phaseAt / 1000 + 1.2 + i * 0.05, seatX(n, i), SEAT_Y - 110, `+${g}`);
    });
  }
}

/** The votes fly from each voter to the player they suspect, and stack up over that player. */
function reveal(ctx, s, t, pt) {
  const n = s.players.length;
  const idx = (id) => s.players.findIndex((p) => p.id === id);
  const stacks = new Map();
  Object.entries(s.votes).forEach(([voter, suspect], j) => {
    const a = idx(voter);
    const b = idx(suspect);
    if (a < 0 || b < 0) return;
    const k = stacks.get(suspect) ?? 0;
    stacks.set(suspect, k + 1);
    const q = ease.inOut(seg(pt, VOTES_AT + j * 0.18, VOTES_AT + j * 0.18 + 0.7));
    if (q <= 0) return;
    const from = { x: seatX(n, a), y: SEAT_Y - 40 };
    const to = { x: seatX(n, b) + ((k % 2) * 2 - 1) * (k ? 14 : 0), y: 728 - k * 30 };
    const x = from.x + (to.x - from.x) * q;
    const y = from.y + (to.y - from.y) * q - Math.sin(q * Math.PI) * 120;
    drawBadge(ctx, x, y, 38, seated(s.players[a]));
  });
  if (pt < VERDICT_AT) label(ctx, pt < 2 ? 'The votes are in…' : 'And the gatecrasher is…', 800, MID_Y, { size: 44, font: 'display', color: CREAM, stroke: INK, lw: 8 });
}

/** The verdict: a spotlight on the gatecrasher and a stamp over their head. */
function verdict(ctx, s, t, pt) {
  if (pt < VERDICT_AT) return;
  const n = s.players.length;
  const i = s.players.findIndex((p) => p.id === s.crasher);
  if (i < 0) return;
  const x = seatX(n, i);
  const q = seg(pt, VERDICT_AT, VERDICT_AT + 0.4);
  spotlight(ctx, W, H, x, SEAT_Y - 40, 120, 0.55 * q);
  // Redraw the gatecrasher's pawn above the spotlight's shade.
  drawPawn(ctx, x, SEAT_Y + 2, 58, seated(s.players[i]), { t, pose: s.caught ? 'sad' : 'cheer' });
  const k = ease.back(seg(pt, VERDICT_AT, VERDICT_AT + 0.35));
  const sx = clamp(x, 230, W - 230);
  ctx.save();
  ctx.translate(sx, 660);
  ctx.rotate(-0.05);
  ctx.scale(k, k);
  const word = 'GATECRASHER!';
  const w = textW(ctx, word, 42, 'display') + 50;
  slab(ctx, -w / 2, -34, w, 68, 12, WINE, { lip: 6, stroke: CREAM, lw: 4 });
  label(ctx, word, 0, 2, { size: 42, font: 'display', color: CREAM });
  ctx.restore();
  const v = ease.back(seg(pt, VERDICT_AT + 0.5, VERDICT_AT + 0.9));
  ctx.save();
  ctx.translate(800, MID_Y - 40);
  ctx.scale(v, v);
  label(ctx, s.caught ? `${nameOf(s, s.crasher)} is caught!` : `${nameOf(s, s.crasher)} got away with it!`, 0, 0, { size: 50, font: 'display', color: s.caught ? CREAM : GOLD.hi, stroke: INK, lw: 9 });
  label(ctx, s.caught ? 'One last chance: guess the secret' : 'Nobody caught them. +3', 0, 46, { size: 26, color: CREAM, stroke: INK, lw: 5 });
  ctx.restore();
}

function drawBanner(ctx, now) {
  if (!banner) return;
  const q = (now - banner.at) / banner.dur;
  if (q >= 1) return void (banner = null);
  const pop = ease.back(seg((now - banner.at) / 260, 0, 1));
  ctx.save();
  ctx.globalAlpha = q > 0.85 ? (1 - q) / 0.15 : 1;
  ctx.translate(800, 420);
  ctx.scale(pop, pop);
  const w = Math.max(420, textW(ctx, banner.text, 70, 'display') + 120);
  slab(ctx, -w / 2, -56, w, 112, 20, WINE, { lip: 8, stroke: GOLD.mid, lw: 5 });
  label(ctx, banner.text, 0, 2, { size: 70, font: 'display', color: CREAM });
  if (banner.sub) {
    const sw = textW(ctx, banner.sub, 28) + 44;
    slab(ctx, -sw / 2, 70, sw, 48, 24, 'rgba(20,8,16,.9)', { lip: 0, cast: false });
    label(ctx, banner.sub, 0, 95, { size: 28, color: CREAM });
  }
  ctx.restore();
}

// ---- How-to-play pictures ------------------------------------------------------------------------

const DEMO = {
  theme: 'Smells you’d know anywhere',
  list: ['Rain on hot pavement', 'A brand-new book', 'Cinema popcorn', 'A swimming pool', 'Burnt toast', 'A campfire'],
  secret: 2,
  clues: ['butter', 'trailer', 'salty', 'crunchy'],
};
const cast = (i) => SEATS[i];

function drawRules(ctx, art, t, box) {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();
  ctx.fillStyle = '#24091f';
  ctx.fillRect(box.x, box.y, box.w, box.h);

  if (art === 'list') {
    label(ctx, DEMO.theme, cx, box.y + 46, { size: 34, font: 'display', color: CREAM });
    DEMO.list.forEach((text, i) => {
      const x = cx + ((i % 3) - 1) * 310;
      const y = cy + Math.floor(i / 3) * 110 - 20;
      const k = ease.back(seg(t, i * 0.15, i * 0.15 + 0.4));
      if (k <= 0) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(k, k);
      drawInvite(ctx, 0, 0, 290, 88, text, { num: i + 1, size: 24, glow: t > 2 && i === DEMO.secret });
      ctx.restore();
    });
    if (t > 2.2) label(ctx, 'the secret', cardX(DEMO.secret, cx), cy - 92, { size: 24, color: GOLD.hi, weight: 700 });
  } else if (art === 'invite') {
    [0, 1, 2].forEach((i) => {
      const x = cx + (i - 1) * 300;
      const open = seg(t, 0.8 + i * 0.3, 1.4 + i * 0.3);
      drawEnvelope(ctx, x, cy + 90, 180, 100, { open });
      if (open > 0.6) {
        const k = ease.out(seg(t, 1.3 + i * 0.3, 1.8 + i * 0.3));
        drawInvite(ctx, x, cy + 40 - k * 120, 240, 84, i === 1 ? ' ' : DEMO.list[DEMO.secret], { size: 24 });
        if (i === 1 && k > 0.5) label(ctx, '?', x, cy + 40 - k * 120, { size: 52, font: 'display', color: WINE });
      }
      drawPawn(ctx, x, cy + 205, 40, cast(i * 3), { t, pose: i === 1 && t > 2.2 ? 'thinking' : 'idle' });
    });
    if (t > 2.4) label(ctx, 'the gatecrasher', cx, box.y + 30, { size: 26, color: GOLD.hi, weight: 700 });
  } else if (art === 'clue') {
    DEMO.clues.forEach((word, i) => {
      const x = cx + (i - 1.5) * 220;
      drawPawn(ctx, x, cy + 170, 70, cast(i * 2), { t, pose: i === 3 ? 'thinking' : 'idle' });
      const k = ease.back(seg(t, 0.5 + i * 0.8, 0.9 + i * 0.8));
      if (k <= 0) return;
      ctx.save();
      ctx.translate(x, cy + 10);
      ctx.scale(k, k);
      const w = textW(ctx, word, 30, 'display') + 36;
      slab(ctx, -w / 2, -26, w, 52, 26, CREAM, { lip: 4, stroke: INK, lw: 3 });
      label(ctx, word, 0, 1, { size: 30, font: 'display', color: INK });
      ctx.restore();
    });
    if (t > 3.6) label(ctx, 'crunchy? Hmm…', cx + 1.5 * 220, cy - 50, { size: 24, color: GOLD.hi, weight: 700 });
  } else if (art === 'vote') {
    const suspect = 3;
    for (let i = 0; i < 5; i++) drawPawn(ctx, cx + (i - 2) * 190, cy + 180, 64, cast(i * 2), { t, pose: i === suspect && t > 3 ? 'sad' : 'idle' });
    [0, 1, 2, 4].forEach((v, j) => {
      const q = ease.inOut(seg(t, 0.4 + j * 0.3, 1.1 + j * 0.3));
      if (q <= 0) return;
      const fx = cx + (v - 2) * 190;
      const tx = cx + (suspect - 2) * 190;
      drawBadge(ctx, fx + (tx - fx) * q, cy + 110 + (40 - j * 34 - 110) * q - Math.sin(q * Math.PI) * 80, 40, cast(v * 2));
    });
    if (t > 3) {
      const k = ease.back(seg(t, 3, 3.35));
      ctx.save();
      ctx.translate(cx + (suspect - 2) * 190, box.y + 60);
      ctx.rotate(-0.05);
      ctx.scale(k, k);
      slab(ctx, -150, -30, 300, 60, 12, WINE, { lip: 5, stroke: CREAM, lw: 4 });
      label(ctx, 'CAUGHT!', 0, 2, { size: 36, font: 'display', color: CREAM });
      ctx.restore();
    }
  } else if (art === 'score') {
    const rows = [['+1', 'Vote for the gatecrasher'], ['+3', 'Gatecrasher gets away with it'], ['+2', 'Gatecrasher caught, but guesses the secret']];
    rows.forEach(([pts, text], i) => {
      const k = ease.back(seg(t, 0.3 + i * 0.6, 0.7 + i * 0.6));
      if (k <= 0) return;
      const y = cy - 110 + i * 110;
      ctx.save();
      ctx.translate(cx - 330, y);
      ctx.scale(k, k);
      ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.fillStyle = GOLD.mid; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = GOLD.lo; ctx.stroke();
      label(ctx, pts, 0, 2, { size: 34, font: 'display', color: INK });
      ctx.restore();
      label(ctx, text, cx - 260, y, { size: 32, color: CREAM, align: 'left', alpha: k });
    });
  }
  ctx.restore();
}
const cardX = (i, cx) => cx + ((i % 3) - 1) * 310;
