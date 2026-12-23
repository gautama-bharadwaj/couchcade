// Dive Log TV: a sunny sea seen side-on. Two dive boats float on the surface (the left diver's on
// the left, the right diver's on the right) with the diver on deck and their name and total on the
// hull; the sea (the draw pile) is a crate floating between them, under whose-turn pill. Below the
// surface the five sites are columns, each with a floating sign, its discard pile just under the
// sign, the left diver's dive down the left half and the right diver's down the right half, and its
// own sea floor. Each dive's score so far sits at the bottom. Hands stay on the phones. Rules are in
// server/games/deepdive.js; the cards are drawn by public/art/deepdive.js, the sea and boats by
// public/art/divesea.js.
//
// Played cards fly from the diver's boat down to their dive (a first card makes a splash),
// discards fly to the pile, draws fly back, and the end of a round tallies up on a ribbon.

import { drawBack, drawFace, drawSlot, siteIcon } from '../../art/deepdive.js';
import { CREAM, INK, SERIF, clamp01, darken, ease, easeBack, lighten, outlined, particles, ribbon, rng, roundRect } from '../../art/cards.js';
import { INK as K_INK, CREAM as K_CREAM } from '../../kit/palette.js';
import { slab, label, ringArc, textW } from '../../kit/fx.js';
import { drawMark } from '../../kit/pawn.js';
import { rgba as rgbaOf } from '../../kit/palette.js';
import { waveBand, seated, turnPill } from './look.js';
import { drawSea, drawBoat, drawSeaPile, BOAT_X, SEA, SEA_AT } from '../../art/divesea.js';

let wave = null; // the turn wave in progress

const LEFT = 80;
const COL_W = 288;
const CW = 104; // a card in a dive
const CH = 144;
const PW = 92; // a pile card
const PH = 128;
const PILE_Y = 294;
const LANE_TOP = 372; // top edge of the first card in a dive
const LANE_BOTTOM = 790; // bottom edge of the last
const SCORE_Y = 822;
const DECK = SEA_AT;

const fx = particles(700);
let flights = []; // { card?, from, to, at, dur, spin, hide?, w, h, onLand? }
let hidden = new Set(); // card ids drawn by a flight until it lands
let banner = null;
let lastSeq = -1;
let lastNow = 0;
let seen = null;
let endAt = -1e9;
let scorePop = new Map(); // `${player}:${zone}` -> when its score last changed

const rnd = (a, b) => a + Math.random() * (b - a);
const colX = (i) => LEFT + i * COL_W;
const zoneIndex = (s, z) => s.zones.findIndex((q) => q.id === z);
const hexOf = (s, z) => s.zones.find((q) => q.id === z)?.hex ?? '#888888';
const laneX = (s, pi, z) => colX(zoneIndex(s, z)) + (pi === 0 ? 74 : COL_W - 74);
const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** Where card k of n sits in a dive (its centre). */
function slotY(k, n) {
  const step = n <= 1 ? 0 : Math.min(48, (LANE_BOTTOM - LANE_TOP - CH) / (n - 1));
  return LANE_TOP + CH / 2 + k * step;
}
const plateAt = (pi) => ({ x: BOAT_X[pi], y: 100 });
const pileAt = (s, z) => ({ x: colX(zoneIndex(s, z)) + COL_W / 2, y: PILE_Y });

function say(text, color, sub, dur = 2200) {
  banner = { text, sub, color, at: performance.now(), dur };
}

function onChange(prev, s, now) {
  const last = s.last && s.last.seq !== prev.last?.seq ? s.last : null;
  // Scores that changed get a little pop.
  s.players.forEach((p) => {
    const before = prev.players.find((q) => q.id === p.id);
    for (const z of s.zones) if (before && before.scores[z.id] !== p.scores[z.id]) scorePop.set(`${p.id}:${z.id}`, now + 450);
  });
  if (!last) return;
  const pi = s.players.findIndex((p) => p.id === last.by);
  if (last.kind === 'dive') {
    const cards = s.players[pi].dives[last.zone];
    const k = cards.length - 1;
    const to = { x: laneX(s, pi, last.zone), y: slotY(k, cards.length) };
    hidden.add(last.card.id);
    flights.push({
      card: last.card, from: plateAt(pi), to, at: now, dur: 650, spin: rnd(-1, 1) * 2, w: CW, h: CH,
      onLand: () => {
        hidden.delete(last.card.id);
        const hex = hexOf(s, last.zone);
        fx.burst(to.x, to.y - CH / 2, last.fresh ? 40 : 14, { colors: [CREAM, lighten(hex, 0.4), '#bfefff'], kind: last.fresh ? 'drop' : 'dot', speed: [80, last.fresh ? 420 : 220], life: [0.4, 0.9], size: [3, 8], gravity: 300 });
        bubbles(to.x, to.y, last.fresh ? 14 : 6);
      },
    });
  } else if (last.kind === 'discard') {
    hidden.add(last.card.id);
    const to = pileAt(s, last.zone);
    flights.push({
      card: last.card, from: plateAt(pi), to, at: now, dur: 600, spin: rnd(-1, 1) * 3, w: PW, h: PH,
      onLand: () => {
        hidden.delete(last.card.id);
        fx.burst(to.x, to.y, 12, { colors: [CREAM, '#bfefff'], speed: [60, 200], life: [0.3, 0.7], size: [2, 5], gravity: 200 });
      },
    });
  } else if (last.kind === 'draw') {
    const from = last.from === 'deck' ? DECK : pileAt(s, last.from);
    flights.push({ card: last.card, from, to: plateAt(pi), at: now, dur: 520, spin: rnd(-1, 1), w: last.card ? PW : 60, h: last.card ? PH : 84, back: !last.card, shrink: true });
  } else if (last.kind === 'end') {
    endAt = now + 400;
    for (let k = 0; k < 3; k++) bubbles(rnd(200, 1400), 860, 20);
    if (s.phase === 'final' && s.leader) {
      const at = plateAt(s.players.findIndex((p) => p.id === s.leader));
      for (let k = 0; k < 4; k++) fx.burst(at.x, at.y, 50, { colors: ['#ff6f61', '#3fbf6f', '#e0a840', '#5cc8ec', '#a06bff', CREAM], kind: 'confetti', speed: [250, 750], angle: Math.PI / 2, spread: 1.8, life: [1.6, 2.8], size: [5, 9], gravity: 400, drag: 0.94, delay: 0.5 + k * 0.25 });
    }
  }
}

function bubbles(x, y, n) {
  fx.burst(x, y, n, { colors: ['rgba(220,248,255,.85)'], kind: 'dot', speed: [20, 80], angle: -Math.PI / 2, spread: 1.2, gravity: -160, drag: 0.97, life: [1.2, 2.4], size: [3, 7] });
}

export default {
  onSnapshot(prev, s, audio) {
    const { sfx, say: speak, pick } = audio;
    const nameOf = (id) => s.players.find((p) => p.id === id)?.name ?? 'Someone';
    if (!prev || prev.round !== s.round) {
      sfx.shuffle(6);
      const first = nameOf(s.turn);
      speak(s.round === 1 ? pick([`Dive Log! ${first} goes first.`, `Suit up, divers. ${first} goes first.`]) : `Round ${s.round}. ${first} dives first.`, { delay: 0.8 });
      return;
    }
    const last = s.last && s.last.seq !== prev.last?.seq ? s.last : null;
    if (last) {
      const site = s.zones.find((z) => z.id === last.zone)?.label ?? '';
      if (last.kind === 'dive') {
        sfx.swish();
        if (last.fresh) {
          setTimeout(() => sfx.whoosh(), 300);
          if (last.card.value === 0) speak(`${nameOf(last.by)} bets a treasure map on ${site}.`);
          else speak(pick([`${nameOf(last.by)} starts a dive at ${site}.`, `${nameOf(last.by)} heads down to ${site}.`]));
        } else if (last.card.value === 0) {
          setTimeout(sfx.chime, 200);
          speak(`Another map on ${site}!`);
        } else if (s.players.find((p) => p.id === last.by)?.dives[last.zone].length === 8) {
          setTimeout(sfx.jingle, 300);
          speak(`Eight cards at ${site}! That's the 20 point bonus.`);
        }
      } else if (last.kind === 'discard') sfx.swish();
      else if (last.kind === 'draw') {
        sfx.shuffle(1);
        if (last.from !== 'deck' && last.card) speak(`${nameOf(last.by)} grabs the ${last.card.value ? last.card.value : 'map'} from the ${site} pile.`);
        if (last.from === 'deck' && [10, 5, 2].includes(s.deck)) speak(s.deck === 2 ? 'Two cards left in the sea!' : `${s.deck} cards left in the sea.`);
        if (last.from === 'deck' && s.deck === 1) speak('One card left!', { interrupt: true });
      } else if (last.kind === 'end') {
        const [a, b] = s.players;
        const ra = s.breakdown[a.id].total;
        const rb = s.breakdown[b.id].total;
        sfx.thud(0.6);
        if (s.phase === 'final') {
          sfx.fanfare();
          speak(s.leader ? `The sea is empty. ${nameOf(s.leader)} wins, ${Math.max(a.total, b.total)} to ${Math.min(a.total, b.total)}!` : `The sea is empty, and it's a tie at ${a.total}!`, { interrupt: true, delay: 0.4 });
        } else {
          setTimeout(sfx.jingle, 500);
          speak(`The sea is empty! ${a.name} scores ${ra}, ${b.name} scores ${rb}.`, { interrupt: true, delay: 0.4 });
        }
      }
    }
    if (s.turn && s.turn !== prev.turn) sfx.click();
    if (s.turn && s.left !== prev.left && s.left <= 5 && s.left > 0) sfx.tick();
  },

  draw(ctx, { cur: s, arena, now }) {
    const dt = Math.min(0.05, (now - (lastNow || now)) / 1000);
    lastNow = now;
    const seq = s.last?.seq ?? 0;
    if (lastSeq < 0 || seq < lastSeq || (seen && seen.round !== s.round)) {
      flights = [];
      hidden = new Set();
      banner = null;
      scorePop = new Map();
      endAt = s.phase === 'playing' ? -1e9 : now;
      if (lastSeq >= 0 && seen && seen.round !== s.round) say(`Round ${s.round}`, '#1f6f8b', `of ${s.rounds}`);
    } else if (seen && seen !== s) onChange(seen, s, now);
    seen = s;
    lastSeq = seq;

    background(ctx, s, now);
    s.zones.forEach((z, i) => column(ctx, s, z, i, now));
    s.players.forEach((p, pi) => plate(ctx, s, p, pi, now));
    centre(ctx, s, now);
    if (Math.random() < 0.06) bubbles(rnd(100, 1500), 900, 1);
    drawFlights(ctx, now);
    fx.draw(ctx, dt);
    drawBanner(ctx, now);
    // The turn wave in the diver's colour, a band over the sea, when the turn passes to a person.
    const tp = s.phase === 'playing' ? s.players.find((p) => p.id === s.turn) : null;
    if (tp && wave?.turn !== s.turn) wave = { turn: s.turn, at: tp.bot ? null : now, p: seated(tp) };
    if (!tp) wave = null;
    if (wave && wave.at != null && !waveBand(ctx, arena.w, 330, 280, now / 1000, wave.at / 1000, wave.p, { dur: 1.3 })) wave.at = null;
    if (s.phase !== 'playing') roundEnd(ctx, s, now);
  },
};

// ---- The sea --------------------------------------------------------------------------------

function background(ctx, s, now) {
  drawSea(ctx, s.zones, now / 1000, { calm: s.phase !== 'playing' });
}

function column(ctx, s, z, i, now) {
  const x = colX(i);
  const hex = z.hex;
  // A faint divider between the two dives.
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,.12)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 10]);
  ctx.beginPath();
  ctx.moveTo(x + COL_W / 2, PILE_Y + PH / 2 + 24);
  ctx.lineTo(x + COL_W / 2, LANE_BOTTOM);
  ctx.stroke();
  ctx.restore();

  // The site's sign floats just under the surface: its deep colour with the icon and name in cream.
  const sy = SEA.SURF + 20 + Math.sin(now / 700 + i) * 2;
  const sw = Math.min(COL_W - 24, textW(ctx, z.label, 24, 'display') + 70);
  slab(ctx, x + COL_W / 2 - sw / 2, sy, sw, 42, 21, hex, { lip: 4, stroke: K_INK, lw: 3 });
  siteIcon(ctx, z.id, x + COL_W / 2 - sw / 2 + 24, sy + 21, 24, K_CREAM, { t: now / 1000 + i });
  label(ctx, z.label, x + COL_W / 2 - sw / 2 + 44, sy + 22, { size: 24, font: 'display', color: K_CREAM, align: 'left', maxW: sw - 54 });

  // The discard pile.
  const pile = s.piles[z.id];
  const shown = pile.top.filter((c) => !hidden.has(c.id));
  const px = x + COL_W / 2;
  if (!shown.length) drawSlot(ctx, z.id, px, PILE_Y, PW, PH, { hex });
  shown.forEach((c, k) => {
    const r = rng(c.id.length * 97 + c.value * 13 + k)();
    drawFace(ctx, c, px + (r - 0.5) * 10, PILE_Y + (k - shown.length + 1) * 2, PW, PH, { hex, rot: (r - 0.5) * 0.16, t: now / 1000 });
  });
  // A tag under the pile: "pile" (with how many when it's more than one), or a note that the
  // card on top was just discarded and can't be taken straight back.
  const locked = s.justDiscarded && pile.top.at(-1)?.id === s.justDiscarded && s.step === 'draw';
  const tag = locked ? 'just discarded' : pile.count > 1 ? `pile · ${pile.count}` : 'pile';
  const tw = textW(ctx, tag, 17) + 22;
  slab(ctx, px - tw / 2, PILE_Y + PH / 2 - 8, tw, 26, 13, locked ? K_INK : K_CREAM, { lip: 0, cast: false, stroke: K_INK, lw: 2 });
  label(ctx, tag, px, PILE_Y + PH / 2 + 6, { size: 17, color: locked ? K_CREAM : K_INK });

  // The two dives.
  s.players.forEach((p, pi) => {
    const cards = p.dives[z.id];
    const lx = laneX(s, pi, z.id);
    // The diver's chip (colour and mark) beside the pile, with a dive line down to their half.
    const P = seated(p);
    const cy = PILE_Y - 30;
    ctx.save();
    ctx.strokeStyle = rgbaOf(P.color, cards.length ? 0.7 : 0.35);
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(lx, cy + 14);
    ctx.lineTo(lx, LANE_TOP);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(lx, cy, 13, 0, Math.PI * 2);
    ctx.fillStyle = P.color;
    ctx.fill();
    ctx.strokeStyle = K_INK;
    ctx.lineWidth = 3;
    ctx.stroke();
    drawMark(ctx, P.mark, lx, cy, 7, K_INK, K_INK);
    if (!cards.length) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      drawSlot(ctx, z.id, lx, LANE_TOP + CH / 2, CW * 0.8, CH * 0.8, { hex });
      ctx.restore();
    }
    cards.forEach((c, k) => {
      if (hidden.has(c.id)) return;
      drawFace(ctx, c, lx, slotY(k, cards.length), CW, CH, { hex, t: now / 1000, shadow: true });
    });
    // The score so far.
    if (cards.length) {
      const sc = p.scores[z.id];
      const pop = scorePop.get(`${p.id}:${z.id}`);
      const k = pop && now < pop + 400 ? 1 + 0.3 * Math.sin(clamp01((now - pop) / 400) * Math.PI) : 1;
      if (pop && now < pop) return; // wait for the card to land
      ctx.save();
      ctx.translate(lx, SCORE_Y);
      ctx.scale(k, k);
      // Gains on cream, losses on ink; the ring and mark say whose dive it is.
      const gain = sc >= 0;
      ctx.fillStyle = gain ? K_CREAM : K_INK;
      roundRect(ctx, -52, -21, 104, 42, 21);
      ctx.fill();
      ctx.strokeStyle = P.color;
      ctx.lineWidth = 4;
      ctx.stroke();
      drawMark(ctx, P.mark, -32, 0, 9, P.color, gain ? K_INK : K_CREAM);
      label(ctx, signed(sc), 10, 2, { size: 28, font: 'display', color: gain ? K_INK : K_CREAM, maxW: 64 });
      ctx.restore();
    }
  });
}

// A diver's boat: the pawn on deck, the name painted on the hull, the total on a cream token at
// the bow with the turn clock round it. The active boat is lit; the other one sits low and grey.
function plate(ctx, s, p, pi, now) {
  const P = seated(p);
  const turn = s.turn === p.id && s.phase === 'playing';
  const won = s.phase === 'final' && s.leader === p.id;
  ctx.save();
  ctx.globalAlpha = p.connected ? 1 : 0.55;
  const idle = s.phase === 'playing' && !turn;
  const hull = drawBoat(ctx, pi, P, now / 1000, { active: turn || won, idle, pose: won ? 'cheer' : turn ? 'thinking' : 'idle' });
  const mirror = pi === 1;
  const hy = hull.y - 16;
  // Name on the hull, towards the stern; the total on a token at the bow.
  const nx = hull.x + (mirror ? 40 : -40);
  drawMark(ctx, P.mark, nx + (mirror ? 96 : -96), hy, 8, K_CREAM, K_INK);
  label(ctx, P.name, nx + (mirror ? 6 : -6), hy + 1, { size: 26, font: 'display', color: K_CREAM, stroke: K_INK, lw: 5, maxW: 160 });
  const sx = hull.x + (mirror ? -128 : 128);
  const sy = hy - 4;
  ctx.beginPath();
  ctx.arc(sx, sy, 30, 0, Math.PI * 2);
  ctx.fillStyle = K_CREAM;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = K_INK;
  ctx.stroke();
  if (turn) ringArc(ctx, sx, sy, 36, s.left / Math.max(s.limit, s.left), s.left <= 5 ? K_CREAM : K_INK, { lw: 6, track: 'rgba(0,0,0,.2)' });
  label(ctx, String(p.total), sx, sy - 5, { size: 26, font: 'display', color: K_INK, maxW: 50 });
  label(ctx, 'pts', sx, sy + 15, { size: 13, color: K_INK });
  if (s.phase !== 'playing' && p.ready) label(ctx, 'Ready', hull.x, hull.y + 30, { size: 20, font: 'display', color: K_CREAM, stroke: K_INK, lw: 5 });
  ctx.restore();
}

function helmet(ctx, x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  const grd = ctx.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r * 1.1);
  grd.addColorStop(0, lighten(color, 0.35));
  grd.addColorStop(1, darken(color, 0.3));
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = grd;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = CREAM;
  ctx.stroke();
  // The faceplate.
  ctx.beginPath();
  ctx.arc(0, r * 0.05, r * 0.52, 0, Math.PI * 2);
  ctx.fillStyle = '#c8963e';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, r * 0.05, r * 0.38, 0, Math.PI * 2);
  const glass = ctx.createRadialGradient(-r * 0.12, -r * 0.1, 1, 0, 0, r * 0.4);
  glass.addColorStop(0, '#bff1ff');
  glass.addColorStop(1, '#0d3d5c');
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// Between the boats: whose turn it is (and the clock) on top, then the sea, a floating crate of
// face-down cards with its count and the round on a tag.
function centre(ctx, s, now) {
  const tp = s.phase === 'playing' ? s.players.find((p) => p.id === s.turn) : null;
  if (tp) {
    const P = seated(tp);
    turnPill(ctx, 800, 46, P, `${P.name}\u2019s turn \u00b7 ${s.step === 'draw' ? 'draw a card' : 'play a card'}`, { left: s.left <= 15 ? s.left : null, limit: 15, t: now / 1000 });
  } else {
    label(ctx, 'Dive Log', 800, 46, { size: 46, font: 'display', color: K_CREAM, stroke: K_INK, lw: 8 });
  }
  const low = s.deck <= 5 && s.phase === 'playing';
  drawSeaPile(ctx, s.deck, now / 1000, { alarm: low && s.deck <= 3 });
  // The count tag across the crate.
  const text = s.phase === 'playing' ? `in the sea \u00b7 round ${s.round} of ${s.rounds}` : s.phase === 'final' ? 'The sea is empty \u00b7 final round' : `The sea is empty \u00b7 round ${s.round} of ${s.rounds}`;
  const tw = textW(ctx, text, 20) + 90;
  const tx = DECK.x - tw / 2;
  const ty = DECK.y + 2;
  slab(ctx, tx, ty, tw, 36, 10, '#f1d7a6', { lip: 3, stroke: K_INK, lw: 3 });
  const k = low ? 1 + 0.08 * Math.abs(Math.sin(now / 300)) : 1;
  ctx.beginPath();
  ctx.arc(tx + 30, ty + 18, 25 * k, 0, Math.PI * 2);
  ctx.fillStyle = low ? K_INK : K_CREAM;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = K_INK;
  ctx.stroke();
  label(ctx, `${s.deck}`, tx + 30, ty + 20, { size: 26, font: 'display', color: low ? K_CREAM : K_INK, maxW: 44 });
  label(ctx, text, tx + 62, ty + 19, { size: 20, color: K_INK, align: 'left' });
}

// ---- Shows ----------------------------------------------------------------------------------

function drawFlights(ctx, now) {
  const done = [];
  for (const f of flights) {
    const t = (now - f.at) / f.dur;
    if (t < 0) continue;
    if (t >= 1) {
      done.push(f);
      continue;
    }
    const e = ease(t);
    const x = f.from.x + (f.to.x - f.from.x) * e;
    const y = f.from.y + (f.to.y - f.from.y) * e - Math.sin(t * Math.PI) * 60;
    const rot = (1 - e) * f.spin;
    const k = f.shrink ? 1 - 0.5 * e : 0.7 + 0.3 * e;
    if (f.back || !f.card) drawBack(ctx, x, y, f.w * k, f.h * k, { rot });
    else drawFace(ctx, f.card, x, y, f.w * k, f.h * k, { rot, glow: 'rgba(190,240,255,.5)' });
  }
  for (const f of done) f.onLand?.();
  flights = flights.filter((f) => !done.includes(f));
}

function drawBanner(ctx, now) {
  if (!banner) return;
  const t = (now - banner.at) / banner.dur;
  if (t >= 1) return void (banner = null);
  const pop = easeBack(clamp01((now - banner.at) / 260));
  ctx.save();
  ctx.globalAlpha = t > 0.85 ? (1 - t) / 0.15 : 1;
  ctx.translate(800, 470);
  ctx.scale(pop, pop);
  ctx.font = `900 54px ${SERIF}`;
  const w = Math.max(360, ctx.measureText(banner.text).width + 90);
  ribbon(ctx, 0, 0, w, 84, banner.color);
  outlined(ctx, banner.text, 0, 2, { size: 54, color: CREAM, stroke: INK, font: SERIF, line: 8 });
  if (banner.sub) outlined(ctx, banner.sub, 0, 74, { size: 26, color: '#ffffff', stroke: INK, weight: 800, line: 6 });
  ctx.restore();
}

// The end of a round: a ribbon with each diver's score for the round and their total.
function roundEnd(ctx, s, now) {
  if (!s.breakdown || now < endAt) return;
  const t = (now - endAt) / 1000;
  const k = easeBack(clamp01(t / 0.45));
  const final = s.phase === 'final';
  const lead = s.players.find((p) => p.id === s.leader);
  ctx.save();
  ctx.fillStyle = `rgba(2,10,20,${0.55 * clamp01(t / 0.4)})`;
  ctx.fillRect(0, 0, 1600, 900);
  ctx.translate(800, 420);
  ctx.scale(k, k);
  ctx.fillStyle = 'rgba(4,22,38,.95)';
  roundRect(ctx, -430, -40, 860, 300, 30);
  ctx.fill();
  ctx.strokeStyle = 'rgba(246,236,210,.5)';
  ctx.lineWidth = 3;
  ctx.stroke();
  const title = final ? (lead ? `${lead.name} wins!` : "It's a tie!") : `Round ${s.round} scores`;
  ctx.font = `900 56px ${SERIF}`;
  ribbon(ctx, 0, -40, Math.max(440, ctx.measureText(title).width + 100), 92, final ? '#b07a12' : '#1f6f8b');
  outlined(ctx, title, 0, -38, { size: 56, color: CREAM, stroke: INK, font: SERIF, line: 8 });
  outlined(ctx, 'this round', 90, 50, { size: 18, color: '#a9c4d6', stroke: 'rgba(0,0,0,0)', weight: 800, line: 0 });
  outlined(ctx, 'total', 290, 50, { size: 18, color: '#a9c4d6', stroke: 'rgba(0,0,0,0)', weight: 800, line: 0 });
  s.players.forEach((p, i) => {
    const y = 110 + i * 78;
    const r = s.breakdown[p.id].total;
    helmet(ctx, -340, y, 26, p.color);
    outlined(ctx, p.name, -296, y, { size: 34, color: '#ffffff', stroke: INK, weight: 900, align: 'left', line: 5 });
    // Count the round's score up.
    const shown = Math.round(r * ease(clamp01((t - 0.4 - i * 0.3) / 1.2)));
    outlined(ctx, signed(shown), 90, y, { size: 40, color: r > 0 ? '#5be08a' : r < 0 ? '#ff7a6e' : '#d8e4ec', stroke: INK, weight: 900, line: 6 });
    outlined(ctx, String(p.total - r + shown), 290, y, { size: 44, color: final && s.leader === p.id ? '#ffd23f' : CREAM, stroke: INK, font: SERIF, line: 6 });
  });
  const foot = final ? `Three rounds played.` : `Next round in ${Math.max(0, s.endLeft)}s, or when you both tap Start on your phones`;
  outlined(ctx, foot, 0, 232, { size: 20, color: '#a9c4d6', stroke: 'rgba(0,0,0,0)', weight: 700, line: 0 });
  ctx.restore();
}
