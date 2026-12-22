// Dive Log TV: the dive sites as five columns of water getting darker toward the bottom. The
// discard pile of each site floats at the top of its column; under it, the left diver's dive goes
// down the left half and the right diver's down the right half, one card deeper each time. Each
// dive's score so far sits at the bottom. Names, totals and whose turn it is are along the top,
// with the sea (the draw pile) between them. Hands stay on the phones. Rules are in
// server/games/deepdive.js; the cards are drawn by public/art/deepdive.js.
//
// Played cards fly from the diver's name plate down to their dive (a first card makes a splash),
// discards fly to the pile, draws fly back, and the end of a round tallies up on a ribbon.

import { drawBack, drawFace, drawSlot, siteIcon } from '../../art/deepdive.js';
import { CREAM, INK, SERIF, clamp01, darken, ease, easeBack, lighten, outlined, particles, ribbon, rng, roundRect } from '../../art/cards.js';
import { INK as K_INK, CREAM as K_CREAM } from '../../kit/palette.js';
import { slab, label, ringArc } from '../../kit/fx.js';
import { drawPawn, drawMark } from '../../kit/pawn.js';
import { waveBand, seated, plain } from './look.js';

let wave = null; // the turn wave in progress

const LEFT = 80;
const COL_W = 288;
const CW = 118; // a card in a dive
const CH = 166;
const PW = 96; // a pile card
const PH = 135;
const PILE_Y = 268;
const LANE_TOP = 360; // top edge of the first card in a dive
const LANE_BOTTOM = 790; // bottom edge of the last
const SCORE_Y = 826;
const DECK = { x: 945, y: 92 };
const PLATE_W = 420;

const fx = particles(700);
let flights = []; // { card?, from, to, at, dur, spin, hide?, w, h, onLand? }
let hidden = new Set(); // card ids drawn by a flight until it lands
let banner = null;
let lastSeq = -1;
let lastNow = 0;
let seen = null;
let bgCache = null;
let endAt = -1e9;
let scorePop = new Map(); // `${player}:${zone}` -> when its score last changed

const rnd = (a, b) => a + Math.random() * (b - a);
const colX = (i) => LEFT + i * COL_W;
const zoneIndex = (s, z) => s.zones.findIndex((q) => q.id === z);
const hexOf = (s, z) => s.zones.find((q) => q.id === z)?.hex ?? '#888888';
const laneX = (s, pi, z) => colX(zoneIndex(s, z)) + (pi === 0 ? 76 : COL_W - 76);
const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** Where card k of n sits in a dive (its centre). */
function slotY(k, n) {
  const step = n <= 1 ? 0 : Math.min(48, (LANE_BOTTOM - LANE_TOP - CH) / (n - 1));
  return LANE_TOP + CH / 2 + k * step;
}
const plateX = (pi) => (pi === 0 ? LEFT + PLATE_W / 2 : 1600 - LEFT - PLATE_W / 2);
const plateAt = (pi) => ({ x: plateX(pi), y: 92 });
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

    background(ctx, arena.w, arena.h, now);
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

function background(ctx, W, H, now) {
  if (!bgCache) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#1d86a6');
    grd.addColorStop(0.35, '#0b4a6b');
    grd.addColorStop(0.75, '#05223a');
    grd.addColorStop(1, '#020b16');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    const R = rng(21);
    for (let i = 0; i < 2500; i++) {
      g.fillStyle = `rgba(255,255,255,${0.015 + R() * 0.03})`;
      g.fillRect(R() * W, R() * H, 1 + R() * 2, 1 + R() * 2);
    }
    // Sand and rocks along the bottom.
    g.fillStyle = '#0e1a22';
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 40) g.lineTo(x, H - 26 - Math.sin(x / 130) * 10 - R() * 8);
    g.lineTo(W, H);
    g.closePath();
    g.fill();
    bgCache = c;
  }
  ctx.drawImage(bgCache, 0, 0, W, H);
  // Light rays swaying down from the surface.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const x = 120 + i * 230 + Math.sin(now / 3000 + i * 1.7) * 60;
    const grd = ctx.createLinearGradient(0, 0, 0, 640);
    grd.addColorStop(0, 'rgba(160,230,255,.09)');
    grd.addColorStop(1, 'rgba(160,230,255,0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.moveTo(x - 30, 0);
    ctx.lineTo(x + 40, 0);
    ctx.lineTo(x + 140, 640);
    ctx.lineTo(x - 10, 640);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Depth marks down the left edge.
  for (let k = 1; k <= 4; k++) {
    const y = LANE_TOP + ((LANE_BOTTOM - LANE_TOP) * k) / 5;
    outlined(ctx, `${k * 20} m`, 44, y, { size: 15, color: 'rgba(200,235,255,.45)', stroke: 'rgba(0,0,0,0)', weight: 700, line: 0 });
  }
}

function column(ctx, s, z, i, now) {
  const x = colX(i);
  const hex = z.hex;
  // The column: a tinted panel of water.
  ctx.save();
  const grd = ctx.createLinearGradient(0, 150, 0, 860);
  grd.addColorStop(0, hex + '38');
  grd.addColorStop(0.5, hex + '14');
  grd.addColorStop(1, hex + '08');
  ctx.fillStyle = grd;
  roundRect(ctx, x + 6, 150, COL_W - 12, 705, 22);
  ctx.fill();
  ctx.strokeStyle = hex + '55';
  ctx.lineWidth = 2;
  ctx.stroke();
  // A faint divider between the two dives.
  ctx.strokeStyle = 'rgba(255,255,255,.08)';
  ctx.setLineDash([6, 10]);
  ctx.beginPath();
  ctx.moveTo(x + COL_W / 2, LANE_TOP - 10);
  ctx.lineTo(x + COL_W / 2, LANE_BOTTOM + 8);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Name, with the emblem.
  // The site's sign: its deep colour with the icon and name in cream.
  slab(ctx, x + 14, 160, COL_W - 28, 46, 23, hex, { lip: 4, stroke: lighten(hex, 0.35), lw: 2, cast: false });
  siteIcon(ctx, z.id, x + 40, 183, 30, K_CREAM, { t: now / 1000 + i });
  label(ctx, z.label, x + 62, 184, { size: 24, font: 'display', color: K_CREAM, align: 'left', maxW: COL_W - 90 });

  // The discard pile.
  const pile = s.piles[z.id];
  const shown = pile.top.filter((c) => !hidden.has(c.id));
  const px = x + COL_W / 2;
  if (!shown.length) drawSlot(ctx, z.id, px, PILE_Y, PW, PH, { hex });
  shown.forEach((c, k) => {
    const r = rng(c.id.length * 97 + c.value * 13 + k)();
    drawFace(ctx, c, px + (r - 0.5) * 10, PILE_Y + (k - shown.length + 1) * 2, PW, PH, { hex, rot: (r - 0.5) * 0.16, t: now / 1000 });
  });
  if (pile.count > 1) {
    ctx.save();
    ctx.fillStyle = 'rgba(4,16,28,.85)';
    roundRect(ctx, px + PW / 2 - 6, PILE_Y - PH / 2 - 10, 40, 30, 15);
    ctx.fill();
    ctx.restore();
    outlined(ctx, `${pile.count}`, px + PW / 2 + 14, PILE_Y - PH / 2 + 6, { size: 18, color: CREAM, stroke: 'rgba(0,0,0,0)', line: 0 });
  }
  if (s.justDiscarded && pile.top.at(-1)?.id === s.justDiscarded && s.step === 'draw') {
    // A small lock: can't be taken straight back.
    outlined(ctx, 'just discarded', px, PILE_Y + PH / 2 + 14, { size: 14, color: '#bcd6e6', stroke: INK, weight: 700, line: 3 });
  }

  // The two dives.
  s.players.forEach((p, pi) => {
    const cards = p.dives[z.id];
    const lx = laneX(s, pi, z.id);
    // A little chip in the diver's colour at the top of their half.
    ctx.beginPath();
    ctx.arc(lx, LANE_TOP - 18, 7, 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 2;
    ctx.stroke();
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
      const P = seated(p);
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

// A diver's name plate: crest, name, total, their hand as a fan of backs, and the turn clock.
function plate(ctx, s, p, pi, now) {
  const P = seated(p);
  const x = pi === 0 ? LEFT : 1600 - LEFT - PLATE_W;
  const y = 40;
  const h = 100;
  const turn = s.turn === p.id && s.phase === 'playing';
  const won = s.phase === 'final' && s.leader === p.id;
  const lit = turn || won;
  ctx.save();
  ctx.globalAlpha = p.connected ? 1 : 0.55;
  slab(ctx, x, y + (lit ? -6 : 0), PLATE_W, h, 24, lit ? P.flood || P.color : 'rgba(3,14,26,.86)', { lip: 6, stroke: lit ? K_INK : P.color, lw: lit ? 4 : 3 });
  const yy = y + (lit ? -6 : 0);
  const mirror = pi === 1;
  const ink = lit ? K_INK : K_CREAM;
  const cx = mirror ? x + PLATE_W - 52 : x + 52;
  drawPawn(ctx, cx, yy + h - 8, 80, P, { t: now / 1000 + pi, pose: won ? 'cheer' : turn ? 'thinking' : 'idle', plate: true, shadow: false });
  const tx = mirror ? cx - 52 : cx + 52;
  const align = mirror ? 'right' : 'left';
  drawMark(ctx, P.mark, mirror ? tx - 9 : tx + 9, yy + 34, 9, lit ? K_INK : P.color, lit ? null : K_INK);
  label(ctx, P.name, mirror ? tx - 24 : tx + 24, yy + 35, { size: 32, font: 'display', color: ink, align, maxW: 190 });
  const status = s.phase !== 'playing' ? (p.ready ? 'Ready' : '') : turn ? (s.step === 'play' ? 'Playing a card…' : 'Drawing a card…') : `${p.hand} cards in hand`;
  label(ctx, status, tx, yy + 72, { size: 21, color: ink, align, alpha: lit ? 1 : 0.8 });
  // The total on a cream token, with the turn clock ring round it.
  const sx = mirror ? x + 58 : x + PLATE_W - 58;
  const sy = yy + h / 2;
  ctx.beginPath();
  ctx.arc(sx, sy, 38, 0, Math.PI * 2);
  ctx.fillStyle = K_CREAM;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = K_INK;
  ctx.stroke();
  if (turn) ringArc(ctx, sx, sy, 44, s.left / Math.max(s.limit, s.left), s.left <= 5 ? K_CREAM : K_INK, { lw: 6, track: 'rgba(0,0,0,.2)' });
  label(ctx, String(p.total), sx, sy - 4, { size: 32, font: 'display', color: K_INK, maxW: 64 });
  label(ctx, turn ? `${Math.max(0, s.left)}s` : 'pts', sx, sy + 22, { size: 15, color: K_INK });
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

// Between the plates: the title, the round and the sea (draw pile).
function centre(ctx, s, now) {
  ctx.save();
  ctx.translate(735, 76);
  ctx.rotate(-0.03);
  label(ctx, 'Dive Log', 0, 0, { size: 48, font: 'display', color: K_CREAM, stroke: K_INK, lw: 8 });
  ctx.restore();
  label(ctx, s.phase === 'playing' ? `Round ${s.round} of ${s.rounds}` : s.phase === 'final' ? 'Final round' : `Round ${s.round} done`, 735, 120, { size: 22, color: K_CREAM, stroke: K_INK, lw: 5 });
  // The sea: a stack of backs that gets thinner.
  const layers = Math.min(6, Math.ceil(s.deck / 8));
  const low = s.deck <= 5 && s.phase === 'playing';
  const bob = Math.sin(now / 700) * 3;
  for (let i = layers; i >= 0; i--) drawBack(ctx, DECK.x + i * 2, DECK.y - i * 2 + bob, 60, 84, { shadow: i === layers });
  if (low) {
    const k = 1 + 0.08 * Math.abs(Math.sin(now / 300));
    ctx.beginPath();
    ctx.arc(DECK.x + 74, DECK.y - 8, 26 * k, 0, Math.PI * 2);
    ctx.fillStyle = K_INK;
    ctx.fill();
  }
  label(ctx, `${s.deck}`, DECK.x + 74, DECK.y - 6, { size: 36, font: 'display', color: K_CREAM, stroke: low ? null : K_INK, lw: 6 });
  label(ctx, 'in the sea', DECK.x + 74, DECK.y + 26, { size: 17, color: K_CREAM, stroke: K_INK, lw: 4 });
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
