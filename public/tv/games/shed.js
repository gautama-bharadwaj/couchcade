// Shed! TV: a potting shed at night. A hessian card table with the draw pile and a messy discard
// pile in the middle (the direction of play circling them), the suit to match beside the pile,
// and everyone on a plate round the table (pawn, name, cards left) with a little fan of card
// backs. The turn pill with its clock and the last move sit at the top of the table, and the
// lantern's warm pool slides to whoever's turn it is. Hands stay on the phones. Rules are in
// server/games/shed.js; the cards are drawn by public/art/shed.js, plates and pills by ./look.js.
//
// Things that happen get a little show: played cards fly from the player's seat onto the pile,
// drawn cards fly from the deck, a Skip stamps the skipped seat, a Reverse whirls the ring,
// a Swap stamps both seats that traded hands, a Draw stack gathers a storm cloud over the deck
// with a "+N" badge, and the winner gets confetti.

import { WILD, drawBack, drawFace, drawSymbol, suitIcon } from '../../art/shed.js';
import { CREAM, clamp01, ease, easeBack, lighten, particles, rng } from '../../art/cards.js';
import { INK as K_INK, CREAM as K_CREAM, SEMANTIC, canvasFont } from '../../kit/palette.js';
import { slab, label } from '../../kit/fx.js';
import { plate, turnPill, waveBand, seated, bubble as lookBubble } from './look.js';

const CW = 150; // card size on the table
const CH = 214;
const TABLE = { x: 800, y: 470, rx: 470, ry: 250 };
const DECK = { x: 680, y: 490 };
const PILE = { x: 890, y: 490 };
const RING = { x: 790, y: 490, rx: 300, ry: 165 };
const PW = 250; // a player plate
const PH = 76;
// Seats round the table, clockwise from top left: three along the top, one on the right, three along
// the bottom (right to left), one on the left. Fewer players use a spread-out subset.
const SLOTS = [
  { x: 420, y: 140, side: 'top' }, { x: 800, y: 140, side: 'top' }, { x: 1180, y: 140, side: 'top' },
  { x: 1395, y: 560, side: 'right' },
  { x: 1180, y: 812, side: 'bottom' }, { x: 800, y: 812, side: 'bottom' }, { x: 420, y: 812, side: 'bottom' },
  { x: 205, y: 560, side: 'left' },
];
const PICK = { 1: [5], 2: [5, 1], 3: [5, 0, 2], 4: [5, 7, 1, 3], 5: [5, 6, 0, 2, 4], 6: [5, 6, 0, 1, 2, 4], 7: [5, 6, 7, 0, 2, 3, 4], 8: [5, 6, 7, 0, 1, 2, 3, 4] };
let wave = null; // { id, at } the turn wave in progress

// ---- Effects state (TV-local) -------------------------------------------------------
const fx = particles();
let pile = []; // the discard pile as drawn: { card, chosen, rot, dx, dy }
let flights = []; // { card?, chosen?, from, to, at, dur, spin, onLand? }
let stamps = []; // { kind, x, y, at, color }
let bubbles = new Map(); // player id -> when they called "Shed!"
let banner = null; // { text, sub, color, at, dur }
let lastSeq = -1;
let lastNow = 0;
let shakeUntil = 0;
let shakeMag = 0;
let spinBoostAt = -1e9;
let stackBumpAt = -1e9;
let winAt = -1e9;
let feltCache = null;
let seen = null; // the last snapshot shown, to compare the next one with

const rnd = (a, b) => a + Math.random() * (b - a);
const hexOf = (s, id) => s.colors.find((c) => c.id === id)?.hex ?? null;

function seatPos(s, id) {
  const n = Math.min(8, s.players.length);
  const i = Math.max(0, s.players.findIndex((p) => p.id === id));
  return SLOTS[(PICK[n] ?? PICK[8])[i % 8]];
}

function pushPile(card, chosen) {
  let h = 7;
  for (const ch of String(card.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const r = rng(h * 2654435761);
  r();
  pile.push({ card, chosen, rot: (r() - 0.5) * 0.5, dx: (r() - 0.5) * 26, dy: (r() - 0.5) * 18 });
  if (pile.length > 7) pile.shift();
}

function say(text, color, sub, dur = 1900) {
  banner = { text, sub, color, at: performance.now(), dur };
}

// What changed between snapshots, as shows on the table.
function onChange(prev, s, now) {
  const prevById = new Map(prev.players.map((p) => [p.id, p]));
  const played = s.lastPlayed && s.lastPlayed.seq !== prev.lastPlayed?.seq ? s.lastPlayed : null;
  if (played) {
    const from = seatPos(s, played.by);
    const card = played.card;
    const wild = !card.color;
    const chosen = wild ? hexOf(s, s.color) : null;
    const ink = hexOf(s, card.color) ?? chosen ?? CREAM;
    flights.push({
      card, chosen, from: { x: from.x, y: from.y - 70 }, to: PILE, at: now, dur: 420, spin: rnd(-1, 1) * 3,
      onLand: () => {
        pushPile(card, chosen);
        fx.burst(PILE.x, PILE.y, 22, { colors: [ink, lighten(ink, 0.4), CREAM], speed: [120, 420], life: [0.4, 0.8], size: [3, 7], gravity: 400 });
        if (wild) {
          fx.burst(PILE.x, PILE.y, 46, { colors: [chosen ?? CREAM, lighten(chosen ?? CREAM, 0.3)], kind: 'drop', speed: [200, 700], life: [0.5, 1], size: [6, 12], gravity: 900 });
          spinBoostAt = now + 420;
        }
        if (card.kind === 'draw2' || card.kind === 'storm') {
          stackBumpAt = performance.now();
          stamps.push({ kind: card.kind, x: PILE.x, y: PILE.y, at: performance.now(), color: ink });
        }
      },
    });
    if (card.kind === 'reverse') spinBoostAt = now + 300;
    if (card.kind === 'skip' || (card.kind === 'reverse' && s.players.length === 2)) {
      // The player after the one who played lost their turn.
      const i = s.players.findIndex((p) => p.id === played.by);
      const n = s.players.length;
      const skipped = s.players[(((i + s.dir) % n) + n) % n];
      if (skipped) {
        const at = seatPos(s, skipped.id);
        stamps.push({ kind: 'skip', x: at.x, y: at.y - 40, at: now + 380, color: ink });
      }
    }
    if (card.kind === 'swap' && played.swapWith) {
      for (const id of [played.by, played.swapWith]) {
        const at = seatPos(s, id);
        stamps.push({ kind: 'swap', x: at.x, y: at.y - 40, at: now + 380, color: ink });
      }
      const other = s.players.find((p) => p.id === played.swapWith);
      const me = s.players.find((p) => p.id === played.by);
      if (me && other) say('Swap!', ink, `${me.name} ⇆ ${other.name}`);
    }
  }

  // Cards drawn: backs fly from the deck to whoever drew (not hands that a Swap traded).
  const swapped = played?.card.kind === 'swap' && played.swapWith ? new Set([played.by, played.swapWith]) : new Set();
  for (const p of s.players) {
    if (swapped.has(p.id)) continue;
    const before = prevById.get(p.id)?.cards ?? p.cards;
    const gained = p.cards - before;
    if (gained <= 0) continue;
    const to = seatPos(s, p.id);
    for (let k = 0; k < Math.min(gained, 12); k++) flights.push({ from: DECK, to: { x: to.x + rnd(-20, 20), y: to.y - 80 }, at: now + k * 90, dur: 460, spin: rnd(-1, 1) * 2 });
    if (gained >= 4) {
      shakeUntil = now + 500 + gained * 60;
      shakeMag = Math.min(24, 6 + gained * 2);
      say(`${p.name.replace(/ \(bot\)$/, '')} takes ${gained}!`, SEMANTIC.suits[2].color, gained >= 8 ? 'Brutal.' : null);
      setTimeout(() => fx.burst(to.x, to.y - 60, 30, { colors: [SEMANTIC.danger.ember, SEMANTIC.gold.hi, CREAM], speed: [150, 500], life: [0.4, 0.9], gravity: 500 }), 400);
    }
  }

  // "Shed!" calls and catches.
  for (const p of s.players) if (p.called && !prevById.get(p.id)?.called) bubbles.set(p.id, now);
  const line = s.log.at(-1) !== prev.log.at(-1) ? s.log.at(-1) : null;
  if (line?.includes(' caught ')) say('Caught!', K_INK, line.split(' caught ')[1]?.replace(/, who draws (\d+)/, ' draws $1'));

  if (s.pending > (prev.pending ?? 0) && s.pending >= 4) stackBumpAt = now + 420;

  if (s.winner && !prev.winner) {
    winAt = now + 500;
    const at = seatPos(s, s.winner);
    for (let k = 0; k < 4; k++) fx.burst(at.x, at.y - 40, 50, { colors: [...WILD, CREAM], kind: 'confetti', speed: [250, 800], angle: -Math.PI / 2, spread: 1.6, life: [1.4, 2.6], size: [5, 9], gravity: 500, drag: 0.94, delay: 0.5 + k * 0.25 });
  }
}

export default {
  // Sounds and narration for state changes (see public/tv/audio.js).
  onSnapshot(prev, s, audio) {
    const { sfx, say: speak, pick } = audio;
    if (!prev) {
      sfx.shuffle(6);
      speak(pick(['Shuffle up and deal!', "Cards are dealt. Let's shed!", 'Seven cards each. First to empty their hand wins.']), { delay: 0.8 });
      return;
    }
    const byId = new Map(s.players.map((p) => [p.id, p]));
    const prevById = new Map(prev.players.map((p) => [p.id, p]));

    // A card was played.
    const played = s.lastPlayed && s.lastPlayed.seq !== prev.lastPlayed?.seq ? s.lastPlayed.card : null;
    if (played) {
      sfx.swish();
      if (played.kind === 'skip') setTimeout(sfx.buzz, 120);
      if (played.kind === 'reverse') setTimeout(sfx.whoosh, 120);
      if (played.kind === 'wild') setTimeout(sfx.chime, 120);
      if (played.kind === 'swap' && s.lastPlayed.swapWith) {
        setTimeout(sfx.whoosh, 120);
        const me = byId.get(s.lastPlayed.by)?.name ?? 'Someone';
        const other = byId.get(s.lastPlayed.swapWith)?.name ?? 'someone';
        speak(pick([`${me} swaps hands with ${other}!`, `Swap! ${me} and ${other} trade hands.`]), { interrupt: true });
      }
      if (played.kind === 'draw2' || played.kind === 'storm') {
        setTimeout(() => sfx.danger(s.pending / 2), 120);
        if (s.pending >= 6 && s.pending > (prev.pending ?? 0)) speak(s.pending >= 10 ? `Plus ${s.pending}! This is getting ugly.` : `The stack is at ${s.pending}!`, { interrupt: true });
      }
    }

    // Cards drawn (anyone's hand grew without a play); a big stack landing gets a thud.
    let drawn = 0;
    const traded = played?.kind === 'swap' ? new Set([s.lastPlayed.by, s.lastPlayed.swapWith]) : new Set();
    for (const p of s.players) if (!traded.has(p.id)) drawn += Math.max(0, p.cards - (prevById.get(p.id)?.cards ?? p.cards));
    if (drawn) {
      sfx.shuffle(drawn);
      if (drawn >= 4) {
        sfx.thud(Math.min(1, drawn / 8));
        const victim = s.players.find((p) => p.cards - (prevById.get(p.id)?.cards ?? 0) === drawn);
        if (victim && !s.log.at(-1)?.includes('caught')) speak(`${victim.name} takes ${drawn}. Ouch.`);
      }
    }

    // "Shed!" calls and catches.
    for (const p of s.players) {
      if (p.called && !prevById.get(p.id)?.called) {
        sfx.beep(true);
        speak(`${p.name}: Shed!`, { rate: 1.1, pitch: 1.1 });
      }
    }
    const newLine = s.log.at(-1) !== prev.log.at(-1) ? s.log.at(-1) : null;
    if (newLine?.includes(' caught ')) {
      sfx.alarm();
      speak(`Caught! ${newLine.split(' caught ')[1].replace(/, who draws (\d+)/, ' draws $1')}.`, { interrupt: true });
    }

    // Turn changes and the clock.
    if (s.turn && s.turn !== prev.turn) sfx.click();
    if (s.turn && s.left !== prev.left && s.left <= 5 && s.left > 0) sfx.tick();
    if (s.dir !== prev.dir && !played) sfx.whoosh();

    if (s.winner && !prev.winner) {
      sfx.fanfare();
      speak(`${byId.get(s.winner)?.name ?? 'Someone'} is out of cards and wins!`, { interrupt: true, delay: 0.4 });
    }
  },

  draw(ctx, { cur: s, arena, now }) {
    const W = arena.w;
    const H = arena.h;
    const dt = Math.min(0.05, (now - (lastNow || now)) / 1000);
    lastNow = now;

    // Catch up with the game: a new game resets the table, then each snapshot's changes play out.
    const seq = s.lastPlayed?.seq ?? 0;
    if (lastSeq < 0 || seq < lastSeq || !pile.length) {
      pile = [];
      flights = [];
      stamps = [];
      bubbles = new Map();
      banner = null;
      fx.clear();
      if (s.top) pushPile(s.top, !s.top.color ? hexOf(s, s.color) : null);
      winAt = s.winner ? now : -1e9;
    } else if (seen && seen !== s) onChange(seen, s, now);
    seen = s;
    lastSeq = seq;

    ctx.save();
    if (now < shakeUntil) {
      const k = (shakeUntil - now) / 700;
      ctx.translate(rnd(-1, 1) * shakeMag * Math.min(1, k), rnd(-1, 1) * shakeMag * Math.min(1, k));
    }
    felt(ctx, W, H, hexOf(s, s.color), now, s);
    directionRing(ctx, s, now);
    deck(ctx, s);
    discard(ctx, s, now);
    activeColor(ctx, s);
    stack(ctx, s, now);
    s.players.forEach((p) => seat(ctx, s, p, seatPos(s, p.id), now));
    drawStamps(ctx, now);
    drawFlights(ctx, s, now);
    turnPanel(ctx, s, now);
    sidePanel(ctx, s, now);
    fx.draw(ctx, dt);
    drawBanner(ctx, W, now);
    if (s.winner) winner(ctx, s, W, now);
    ctx.restore();

    // The turn wave, in the new player's colour, across the middle of the table (people only: bots
    // play too fast for it).
    const tp = s.players.find((p) => p.id === s.turn);
    if (tp && !tp.bot && wave?.id !== `${s.turn}:${seq}`) wave = { id: `${s.turn}:${seq}`, at: now, p: seated(tp) };
    if (!tp) wave = null;
    if (wave && wave.at != null && !waveBand(ctx, W, 300, 300, now / 1000, wave.at / 1000, wave.p, { dur: 1.3 })) wave.at = null;
  },
};

// ---- The table ----------------------------------------------------------------------------------

// The potting shed: dark green planks, seed trays and pots at the edges, and a hessian card table
// lit by a lantern whose warm pool slides to whoever's turn it is.
function felt(ctx, W, H, hex, now, s) {
  if (!feltCache) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#16261d';
    g.fillRect(0, 0, W, H);
    const R = rng(7);
    // Planks.
    for (let y = 0; y < H; y += 56) {
      g.fillStyle = R() < 0.5 ? '#1a2d22' : '#173023';
      g.fillRect(0, y, W, 54);
      g.fillStyle = 'rgba(0,0,0,.35)';
      g.fillRect(0, y + 54, W, 2);
      for (let k = 0; k < 6; k++) {
        g.fillStyle = `rgba(255,255,255,${0.015 + R() * 0.02})`;
        g.fillRect(R() * W, y + 8 + R() * 40, 60 + R() * 200, 2);
      }
    }
    // Pots with leafy plants in the corners, a twine ball by each side.
    for (const [x, y, k] of [[110, 330, 1], [1490, 330, 1], [120, 820, 1.2], [1480, 820, 1.2]]) pot(g, x, y, k, R);
    for (const [x, y] of [[90, 620], [1510, 620]]) twine(g, x, y);
    // The hessian table.
    const T = TABLE;
    g.save();
    g.shadowColor = 'rgba(0,0,0,.6)';
    g.shadowBlur = 40;
    g.shadowOffsetY = 18;
    g.beginPath();
    g.ellipse(T.x, T.y, T.rx + 26, T.ry + 26, 0, 0, Math.PI * 2);
    g.fillStyle = '#6b4424';
    g.fill();
    g.restore();
    g.beginPath();
    g.ellipse(T.x, T.y, T.rx + 26, T.ry + 26, 0, 0, Math.PI * 2);
    g.strokeStyle = '#3d2410';
    g.lineWidth = 4;
    g.stroke();
    g.beginPath();
    g.ellipse(T.x, T.y, T.rx, T.ry, 0, 0, Math.PI * 2);
    const grd = g.createRadialGradient(T.x, T.y, 40, T.x, T.y, T.rx);
    grd.addColorStop(0, '#7d6747');
    grd.addColorStop(1, '#52412b');
    g.fillStyle = grd;
    g.fill();
    g.save();
    g.clip();
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = R() < 0.5 ? 'rgba(0,0,0,.08)' : 'rgba(255,240,200,.06)';
      const x = T.x - T.rx + R() * T.rx * 2;
      const y = T.y - T.ry + R() * T.ry * 2;
      if (R() < 0.5) g.fillRect(x, y, 3, 1);
      else g.fillRect(x, y, 1, 3);
    }
    g.restore();
    feltCache = c;
  }
  ctx.drawImage(feltCache, 0, 0);
  // The lantern's warm pool, sliding to the active seat.
  const at = s.turn ? seatPos(s, s.turn) : { x: TABLE.x, y: TABLE.y };
  const k = 1 - Math.exp(-0.006 * Math.max(16, now - (lamp.at || now)));
  lamp.x += (at.x - lamp.x) * k;
  lamp.y += (at.y - lamp.y) * k;
  lamp.at = now;
  const grd = ctx.createRadialGradient(lamp.x, lamp.y, 30, lamp.x, lamp.y, 420);
  grd.addColorStop(0, 'rgba(255,214,150,.22)');
  grd.addColorStop(1, 'rgba(255,214,150,0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, W, H);
  // The suit in play tints the middle of the table a little.
  if (hex) {
    const g2 = ctx.createRadialGradient(PILE.x, PILE.y, 40, PILE.x, PILE.y, 300);
    g2.addColorStop(0, hex + '55');
    g2.addColorStop(1, hex + '00');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);
  }
}
const lamp = { x: 800, y: 470, at: 0 };

function pot(g, x, y, k, R) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.fillStyle = '#1f4a2c';
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i - 3) * 0.42;
    g.save();
    g.rotate(a + Math.PI / 2);
    g.beginPath();
    g.ellipse(0, -46, 12, 40, 0, 0, Math.PI * 2);
    g.fillStyle = i % 2 ? '#2c6b3e' : '#245a34';
    g.fill();
    g.restore();
  }
  g.beginPath();
  g.moveTo(-34, -8);
  g.lineTo(34, -8);
  g.lineTo(26, 40);
  g.lineTo(-26, 40);
  g.closePath();
  g.fillStyle = '#8a4b2c';
  g.fill();
  g.fillStyle = '#9c5a36';
  g.fillRect(-38, -14, 76, 14);
  g.restore();
  void R;
}

function twine(g, x, y) {
  g.beginPath();
  g.arc(x, y, 18, 0, Math.PI * 2);
  g.fillStyle = '#b08a52';
  g.fill();
  g.strokeStyle = '#7d5f33';
  g.lineWidth = 2;
  for (let i = -2; i <= 2; i++) {
    g.beginPath();
    g.ellipse(x, y, 18, 6 + Math.abs(i) * 2, i * 0.6, 0, Math.PI * 2);
    g.stroke();
  }
}

function directionRing(ctx, s, now) {
  const { x, y, rx, ry } = RING;
  const boost = Math.max(0, 1 - (now - spinBoostAt) / 1200);
  const base = (now / 2600) * s.dir;
  const phase = base + s.dir * ease(1 - boost) * Math.PI * 2 * (boost > 0 ? 1 : 0);
  ctx.save();
  ctx.strokeStyle = `rgba(255,246,234,${0.16 + boost * 0.4})`;
  ctx.lineWidth = 5 + boost * 4;
  ctx.setLineDash([2, 18]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 0; i < 4; i++) {
    const a = phase + (i * Math.PI) / 2;
    const px = x + Math.cos(a) * rx;
    const py = y + Math.sin(a) * ry;
    const tx = -Math.sin(a) * rx * s.dir;
    const ty = Math.cos(a) * ry * s.dir;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.atan2(ty, tx));
    ctx.globalAlpha = 0.45 + boost * 0.55;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-10, -14);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-10, 14);
    ctx.closePath();
    ctx.fillStyle = CREAM;
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function deck(ctx, s) {
  const layers = Math.min(6, Math.ceil(s.drawPile / 15));
  for (let i = layers; i >= 0; i--) drawBack(ctx, DECK.x + i * 2.5, DECK.y - i * 2.5, CW, CH, { shadow: i === layers });
  label(ctx, `${s.drawPile} left`, DECK.x, DECK.y + CH / 2 + 30, { size: 30, font: 'display', color: K_CREAM, stroke: K_INK, lw: 6 });
}

function discard(ctx, s, now) {
  pile.forEach((p, i) => {
    const top = i === pile.length - 1;
    const t = (now % 4000) / 4000;
    drawFace(ctx, p.card, hexOf(s, p.card.color), PILE.x + p.dx, PILE.y + p.dy, CW, CH, {
      rot: p.rot, chosen: p.chosen, t: top && !p.card.color ? t * Math.PI * 2 * 0.25 : 0, shadow: true,
    });
  });
}

// The suit to match: a cream tag with the suit's icon, beside the pile.
function activeColor(ctx, s) {
  const c = s.colors.find((k) => k.id === s.color);
  if (!c) return;
  const x = PILE.x + CW / 2 + 30;
  const y = PILE.y - 40;
  slab(ctx, x, y, 130, 120, 18, K_CREAM, { lip: 5, stroke: K_INK, lw: 3 });
  ctx.beginPath();
  ctx.arc(x + 65, y + 44, 30, 0, Math.PI * 2);
  ctx.fillStyle = c.hex;
  ctx.fill();
  suitIcon(ctx, c.id, x + 65, y + 44, 36, K_CREAM);
  label(ctx, c.label, x + 65, y + 96, { size: 26, font: 'display', color: K_INK });
  label(ctx, 'to match', x + 65, y + 146, { size: 22, color: K_CREAM, stroke: K_INK, lw: 5 });
}

// A storm cloud gathers over the draw pile while a Draw stack waits for someone; the running +N sits
// in an ink badge beside it.
function stack(ctx, s, now) {
  if (!s.pending) return;
  const x = DECK.x - 10;
  const y = DECK.y - CH / 2 - 40;
  const bump = Math.max(0, 1 - (now - stackBumpAt) / 500);
  const k = 1 + 0.3 * bump + 0.03 * Math.sin(now / 200);
  const heat = Math.min(1, s.pending / 12);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k * (0.8 + heat * 0.3), k * (0.8 + heat * 0.3));
  ctx.fillStyle = '#4a4a5c';
  ctx.strokeStyle = K_INK;
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (const [cx, cy, r] of [[-60, 8, 34], [-20, -18, 44], [30, -10, 40], [66, 10, 30], [0, 16, 38]]) {
    ctx.moveTo(cx + r, cy);
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.12)';
  ctx.beginPath();
  ctx.arc(-24, -28, 26, 0, Math.PI * 2);
  ctx.fill();
  // A flicker of lightning now and then.
  if ((now / 90) % 17 < 1.2 || bump > 0.5) {
    ctx.strokeStyle = K_CREAM;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(6, 30);
    ctx.lineTo(-8, 62);
    ctx.lineTo(8, 62);
    ctx.lineTo(-6, 96);
    ctx.stroke();
  }
  ctx.restore();
  const bx = x + 130;
  const by = y - 10;
  ctx.save();
  ctx.translate(bx, by);
  ctx.scale(k, k);
  slab(ctx, -58, -36, 116, 72, 20, K_INK, { lip: 5, stroke: K_CREAM, lw: 3 });
  label(ctx, `+${s.pending}`, 0, 2, { size: 46, font: 'display', color: K_CREAM, maxW: 100 });
  ctx.restore();
  label(ctx, 'to draw', bx, by + 56, { size: 22, color: K_CREAM, stroke: K_INK, lw: 5 });
}

// Each player: a plate with their pawn, name and card count, and a little fan of card backs
// toward the table.
function seat(ctx, s, p, { x, y, side }, now) {
  const P = seated(p);
  const isTurn = s.turn === p.id;
  const won = s.winner === p.id;
  const n = Math.min(p.cards, 12);
  const spread = Math.min(0.2, 1.4 / Math.max(1, n));
  const fy = side === 'top' ? y + PH / 2 + 34 : side === 'bottom' ? y - PH / 2 - 34 : y - PH / 2 - 30;
  for (let i = 0; i < n; i++) {
    const a = (i - (n - 1) / 2) * spread;
    ctx.save();
    ctx.translate(x, fy + (side === 'top' ? -20 : 20));
    ctx.rotate(side === 'top' ? Math.PI + a : a);
    drawBack(ctx, 0, -22, 36, 52, { shadow: i === 0 });
    ctx.restore();
  }
  const dim = !p.connected || (s.winner && !won);
  const head = plate(ctx, x - PW / 2, y - PH / 2, PW, PH, P, { active: isTurn || won, dim, t: now / 1000 + x / 300, num: p.cards, won });
  if (won) crown(ctx, head.x, head.y - 34);

  // Down to one card: a speech bubble ("Shed!" if they called it).
  if (p.cards === 1 && !s.winner) {
    const since = bubbles.get(p.id);
    const pop = since ? easeBack(clamp01((now - since) / 300)) : 1;
    lookBubble(ctx, x + PW / 2 - 70, y - PH / 2 - 6, p.called ? 'Shed!' : 'one card…', { k: pop, fill: p.called ? K_CREAM : '#3a3340', ink: p.called ? K_INK : K_CREAM });
  }
}

function crown(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(-20, 8);
  ctx.lineTo(-22, -12);
  ctx.lineTo(-10, -2);
  ctx.lineTo(0, -16);
  ctx.lineTo(10, -2);
  ctx.lineTo(22, -12);
  ctx.lineTo(20, 8);
  ctx.closePath();
  ctx.fillStyle = SEMANTIC.gold.mid;
  ctx.fill();
  ctx.strokeStyle = K_INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

// Top middle of the table: whose turn, with the clock ring, and the last move under it.
function turnPanel(ctx, s, now) {
  const p = s.players.find((q) => q.id === s.turn);
  const last = s.log.at(-1);
  if (p) {
    const P = seated(p);
    const msg = s.choosing ? `${P.name} picks a suit` : s.choosingSwap ? `${P.name} picks a swap` : s.pending ? `${P.name}: stack or draw` : `${P.name}\u2019s turn`;
    turnPill(ctx, TABLE.x, TABLE.y - TABLE.ry + 64, P, msg, { left: s.left, limit: 30, t: now / 1000, sub: last ? plainLine(last) : null });
  } else if (s.winner) {
    const w = s.players.find((q) => q.id === s.winner);
    if (last) turnPill(ctx, TABLE.x, TABLE.y - TABLE.ry + 64, seated(w ?? s.players[0]), 'Out of cards!', { t: now / 1000 });
  }
}

const plainLine = (line) => String(line).replace(/ \(bot\)/g, '');

// Top corners: the title, and which way play goes.
function sidePanel(ctx, s, now) {
  slab(ctx, 80, 40, 200, 78, 18, 'rgba(22,16,26,.9)', { lip: 5 });
  label(ctx, 'Shed!', 180, 80, { size: 46, font: 'display', color: K_CREAM });
  // Clear of the top-right player's plate (which ends at x 1305).
  slab(ctx, 1326, 40, 194, 78, 18, 'rgba(22,16,26,.9)', { lip: 5 });
  ctx.save();
  ctx.translate(1362, 79);
  ctx.rotate((now / 1600) * s.dir);
  ctx.strokeStyle = K_CREAM;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0.4, Math.PI * 2 - 0.4);
  ctx.stroke();
  ctx.restore();
  label(ctx, 'Play goes', 1394, 64, { size: 22, color: K_CREAM, align: 'left' });
  label(ctx, s.dir > 0 ? 'clockwise' : 'anticlockwise', 1394, 94, { size: 22, color: K_CREAM, align: 'left', maxW: 116 });
}

// ---- Shows ------------------------------------------------------------------------------------

function drawFlights(ctx, s, now) {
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
    const y = f.from.y + (f.to.y - f.from.y) * e - Math.sin(t * Math.PI) * 120;
    const rot = (1 - e) * f.spin;
    if (f.card) {
      const k = 0.55 + 0.45 * e;
      drawFace(ctx, f.card, hexOf(s, f.card.color), x, y, CW * k, CH * k, { rot, chosen: f.chosen });
    } else {
      const k = 1 - 0.7 * e;
      drawBack(ctx, x, y, CW * k, CH * k, { rot });
    }
  }
  for (const f of done) f.onLand?.();
  flights = flights.filter((f) => !done.includes(f));
}

// Big symbols that slam down and fade: a Skip over the skipped seat, a +2 / +4 by the pile.
function drawStamps(ctx, now) {
  stamps = stamps.filter((st) => now - st.at < 1500);
  for (const st of stamps) {
    const t = (now - st.at) / 1500;
    if (t < 0) continue;
    const k = t < 0.15 ? 2.2 - 1.2 * easeBack(t / 0.15) : 1;
    ctx.save();
    ctx.globalAlpha = t > 0.7 ? (1 - t) / 0.3 : 1;
    ctx.translate(st.x, st.y);
    ctx.rotate(-0.15);
    ctx.scale(k, k);
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fillStyle = CREAM;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = K_INK;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, Math.PI * 2);
    ctx.fillStyle = st.color;
    ctx.fill();
    drawSymbol(ctx, st.kind, null, 0, 0, 80, CREAM);
    ctx.restore();
    if (t < 0.16 && t > 0.1 && !st.dusted) {
      st.dusted = true;
      fx.burst(st.x, st.y + 30, 16, { colors: [CREAM], kind: 'smoke', speed: [60, 200], gravity: -30, size: [8, 16], life: [0.4, 0.8] });
    }
  }
}

function drawBanner(ctx, W, now) {
  if (!banner) return;
  const t = (now - banner.at) / banner.dur;
  if (t >= 1) return void (banner = null);
  const pop = easeBack(clamp01((now - banner.at) / 260));
  ctx.save();
  ctx.globalAlpha = t > 0.85 ? (1 - t) / 0.15 : 1;
  ctx.translate(TABLE.x, TABLE.y - 40);
  ctx.scale(pop, pop);
  ctx.rotate(-0.04);
  ctx.font = canvasFont('display', 60);
  const w = Math.max(340, ctx.measureText(banner.text).width + 90);
  slab(ctx, -w / 2, -46, w, 92, 22, banner.color, { lip: 7, stroke: K_CREAM, lw: 4 });
  label(ctx, banner.text, 0, 2, { size: 60, font: 'display', color: K_CREAM, maxW: w - 40 });
  if (banner.sub) label(ctx, banner.sub.replace(/ \(bot\)/g, ''), 0, 78, { size: 28, color: K_CREAM, stroke: K_INK, lw: 6 });
  ctx.restore();
  void W;
}

function winner(ctx, s, W, now) {
  const p = s.players.find((q) => q.id === s.winner);
  if (!p || now < winAt) return;
  const P = seated(p);
  const t = (now - winAt) / 1000;
  const k = easeBack(clamp01(t / 0.4));
  if (Math.random() < 0.3) fx.burst(rnd(100, 1500), -20, 6, { colors: [...WILD, CREAM, SEMANTIC.gold.hi], kind: 'confetti', speed: [40, 160], angle: Math.PI / 2, spread: 1, life: [2.5, 4], size: [5, 9], gravity: 120, drag: 0.97 });
  ctx.save();
  ctx.translate(TABLE.x, TABLE.y - 30);
  ctx.scale(k, k);
  const text = `${P.name} wins!`;
  ctx.font = canvasFont('display', 70);
  const w = Math.max(460, ctx.measureText(text).width + 120);
  slab(ctx, -w / 2, -56, w, 112, 26, P.flood || P.color, { lip: 8, stroke: K_INK, lw: 5 });
  label(ctx, text, 0, 4, { size: 70, font: 'display', color: K_INK, maxW: w - 40 });
  label(ctx, 'Out of cards!', 0, 94, { size: 30, color: K_CREAM, stroke: K_INK, lw: 6 });
  ctx.restore();
  void W;
}
