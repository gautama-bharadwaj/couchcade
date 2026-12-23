// Dragon Hoard TV: a torch-lit cave seen flat from above. 25 word cards (the v0.6.0 cards) lie in a grid
// between the two team halls (Ember left, Frost right: crest, gems found, Keeper and Seekers), the
// clue hangs on a cream plaque over the board, and the dragon sleeps on its gold along the bottom.
// Rules are in server/games/hoard.js. The cave, gems and dragon are drawn by
// public/art/cave.js; the word cards, how-to-play pictures and team brief use public/art/hoard.js.
//
// Words turn over when a team agrees: a gem lifts off and flies to the team's hall, dust heaps up,
// or the dragon wakes, lifts its head and breathes fire across the stones. Outcomes land on the
// plaque, never over the board.

import { text } from './util.js';
import { drawCrest as oldCrest, drawCoins as oldCoins, drawDragonHead, drawDust, drawGem as oldGem, drawLantern, drawSleepingDragon, drawTile, sparkle, TEAM_COLOR } from '../../art/hoard.js';
import { TEAM, drawFloor, drawCoins, drawGem, drawGemSlot, drawCrest, drawTorch, drawDragon, drawSmoke, drawFire } from '../../art/cave.js';
import { CREAM, INK, canvasFont } from '../../kit/palette.js';
import { drawBadge } from '../../kit/pawn.js';
import { label, slab, ringArc, rng, ease as kease, seg, clamp, punch, burst, TAU } from '../../kit/fx.js';
import { seated, plain } from './look.js';

const FLIP_MS = 560;
const SERIF = 'Georgia, "Times New Roman", serif';
const INK0 = '#2b2418';
// Board: a 5x5 grid of word cards between the halls (the v0.6.0 cards, drawTile in art/hoard.js).
const BX = 350, BY = 194, PITCH = 180, ROWH = 107, TH = 95;
const LAY = Array.from({ length: 25 }, () => ({ w: 170, dx: 0, dy: 0 }));
const tileXY = (i) => { const L = LAY[i]; return [BX + (i % 5) * PITCH + (PITCH - L.w) / 2 + L.dx, BY + Math.floor(i / 5) * ROWH + L.dy]; };
const tileC = (i) => { const [x, y] = tileXY(i); return [x + LAY[i].w / 2, y + TH / 2]; };
const HALL = { y: 45, w: 250, h: 810, l: 80, r: 1270 };
const PLAQUE = { x: 350, y: 45, w: 900, h: 128 };
const PLAQUE_HOLD = 2.4; // seconds an outcome stays on the plaque

// Animation state (TV only).
const flips = new Map(); // tile index -> when it started turning over (performance.now)
let lastSeen = null;
let wakeAt = null; // when the dragon woke (performance.now), or null
let flights = []; // gems flying to a hall: { team, from: [x, y], slot, at }
let parts = []; // { x, y, vx, vy, at, life, color, size, kind: 'spark' | 'puff' | 'fire', grav }
let outcome = null; // { text, sub, kind: 'win' | 'dust' | 'bad' | 'gem', at }
let wave = null; // { key, at } team turn wave
let lastTurnKey = null;
let lastNow = 0;

const ease = (q) => 1 - (1 - q) ** 3;
const clamp01 = (q) => Math.max(0, Math.min(1, q));
const hallX = (s, key) => (s.mode === 'coop' || key === 'ember' ? HALL.l : HALL.r);

// Where gem n of a team sits in its hall (5 per row).
function slotXY(s, key, i) {
  const x = hallX(s, key);
  return [x + 38 + (i % 5) * 43.5, HALL.y + 132 + Math.floor(i / 5) * 46];
}

function emit(x, y, n, color, o = {}) {
  const now = lastNow + (o.delay ?? 0);
  for (let i = 0; i < n; i++) {
    const a = o.angle != null ? o.angle + (Math.random() - 0.5) * (o.spread ?? 1) : Math.random() * Math.PI * 2;
    const sp = (o.speed ?? 4) * (0.4 + Math.random() * 0.8);
    parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (o.up ?? 0), at: now, life: (o.life ?? 900) * (0.6 + Math.random() * 0.6), color, size: (o.size ?? 5) * (0.6 + Math.random() * 0.8), kind: o.kind ?? 'spark', grav: o.grav ?? 0.08 });
  }
}

function serif(ctx, str, x, y, size, color, align = 'center') {
  ctx.font = `700 ${size}px ${SERIF}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

// One word card (the v0.6.0 look): cream stone face down with the word in capitals; turned over
// it shows its team colour and gem, dust or the dragon. flip 0..1 turns it over; hot = votes on it.
function drawCard(ctx, tile, i, x, y, w, h, flip, key, hot, T) {
  const cx = x + w / 2, cy = y + h / 2;
  const showFace = tile.revealed && flip >= 0.5;
  const sx = tile.revealed && flip < 1 ? Math.abs(Math.cos(flip * Math.PI)) : 1;
  const lift = tile.revealed && flip < 1 ? Math.sin(flip * Math.PI) * 14 : 0;
  ctx.save();
  ctx.translate(cx, cy - lift);
  ctx.scale(Math.max(0.02, sx), 1 + lift / 200);
  const word = String(tile.word).toUpperCase();
  if (showFace) {
    drawTile(ctx, tile.owner, 0, 0, w, h, { seed: i, t: T });
    const dust = tile.owner === 'dust';
    text(ctx, word, 0, h / 2 - 12, { size: fit(ctx, word, dust ? 22 : 18, w - (dust ? 80 : 20)), weight: 900, color: dust ? '#c8bca2' : '#fff6e0' });
  } else {
    drawTile(ctx, 'hidden', 0, 0, w, h, { seed: i, t: T, key });
    text(ctx, word, 0, 12, { size: fit(ctx, word, 30, w - 30), weight: 900, color: key === 'dragon' ? '#ffd2d2' : INK0 });
  }
  ctx.restore();
  if (hot) {
    ctx.save();
    ctx.globalAlpha = hot;
    ctx.lineWidth = 5;
    ctx.strokeStyle = CREAM;
    ctx.beginPath();
    ctx.roundRect(x - 4, y - 4, w + 8, h + 8, 16);
    ctx.stroke();
    ctx.restore();
  }
}

function fit(ctx, str, size, maxW, font = 'system-ui, -apple-system, sans-serif') {
  ctx.font = `900 ${size}px ${font}`;
  const w = ctx.measureText(str).width;
  return w > maxW ? Math.max(12, Math.floor((size * maxW) / w)) : size;
}
const cap = (w) => String(w).charAt(0).toUpperCase() + String(w).slice(1);
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export default {
  drawRules,

  onSnapshot(prev, s, audio) {
    const { sfx, say, pick } = audio;
    const team = (k) => s.teams.find((t) => t.key === k);
    const nameOf = (id) => plain(s.players.find((p) => p.id === id)?.name ?? 'Someone');
    if (!prev) {
      flips.clear();
      flights = [];
      parts = [];
      outcome = null;
      lastSeen = s.last?.seq ?? null;
      wakeAt = s.tiles.some((t) => t.revealed && t.owner === 'dragon') ? -1e9 : null;
      sfx.whoosh();
      say(
        s.mode === 'coop'
          ? `Dragon Hoard! ${nameOf(s.teams[0].keeper)} is the Keeper. Find every gem, and don't wake the dragon.`
          : pick([`Dragon Hoard! Keepers, check your phones. ${team(s.turnTeam).name} goes first.`, `Welcome to the dragon's cave. ${team(s.turnTeam).name} starts.`]),
        { delay: 0.4 },
      );
      return;
    }
    if (s.phase === 'clue' && prev.phase !== 'clue' && prev.phase !== 'brief' && s.mode === 'teams') say(`${team(s.turnTeam).name}'s turn.`, { delay: 0.6 });
    if (s.clue && s.phase === 'guess' && prev.phase !== 'guess') {
      audio.cue?.('slam');
      say(`${s.mode === 'coop' ? 'The' : team(s.clue.team).name} clue is: ${s.clue.word}, ${s.clue.n}.`, { delay: 0.3, interrupt: true });
    }
    if (s.votes.length > prev.votes.length) audio.cue?.('pop');
    if (s.last && s.last.seq !== lastSeen) {
      lastSeen = s.last.seq;
      const now = performance.now();
      flips.set(s.last.tile, now);
      const { owner, team: by, tile } = s.last;
      const [x, y] = tileC(tile);
      const word = s.tiles[tile]?.word ?? '';
      const at = now / 1000 + FLIP_MS / 2000;
      if (owner === 'ember' || owner === 'frost') {
        const t = team(owner);
        flights.push({ team: owner, from: [x, y - 10], slot: Math.max(0, (t?.found ?? 1) - 1), at: now + FLIP_MS / 2 + 250 });
      }
      const ended = s.phase !== 'guess' || s.turnTeam !== prev.turnTeam;
      if (owner === 'dragon') outcome = { text: 'The dragon woke up!', sub: `${word} was the dragon`, kind: 'bad', at };
      else if (owner === 'dust') outcome = { text: ended ? 'Dust! Turn over' : 'Dust!', sub: `${word} was dust`, kind: 'dust', at };
      else if (owner === by) outcome = { text: `${s.mode === 'coop' ? 'A' : team(owner).name} gem!`, sub: `${word} · ${s.guessesLeft > 0 && !ended ? `${s.guessesLeft} guess${s.guessesLeft === 1 ? '' : 'es'} left` : 'turn over'}`, kind: 'gem', at };
      else outcome = { text: `${team(owner)?.name ?? 'Their'} gem! Turn over`, sub: `${word} was theirs`, kind: 'dust', at };
      setTimeout(() => {
        if (owner === 'dragon') {
          wakeAt = performance.now();
          audio.cue?.('boom');
          sfx.evil();
          say(pick(['The dragon wakes!', 'Roar! The dragon is awake!']), { interrupt: true, delay: 0.3 });
        } else if (owner === 'dust') {
          audio.cue?.('thunk');
          emit(x, y + 20, 26, '#b9ab8c', { speed: 2.5, up: 1.2, life: 1200, size: 10, kind: 'puff', grav: -0.01 });
          say(pick(['Just dust.', 'Dust.', 'Nothing but dust.']), { delay: 0.2 });
        } else if (owner === by) {
          audio.cue?.('success');
          emit(x, y - 10, 30, TEAM[owner].glow, { speed: 6, size: 5 });
          if (s.phase !== 'end' && Math.random() < 0.5) say(pick(['A gem!', 'Shiny!', 'Got one!']), { delay: 0.2 });
        } else {
          audio.cue?.('fail');
          emit(x, y - 10, 20, TEAM[owner]?.glow ?? '#fff', { speed: 4, size: 4 });
          say(`Oops, that's ${team(owner)?.name ?? 'their'} gem.`, { delay: 0.2 });
        }
      }, FLIP_MS / 2);
    }
    if (s.phase === 'end' && prev.phase !== 'end') {
      setTimeout(() => {
        if (s.mode === 'coop') {
          if (s.reason === 'gems') {
            audio.cue?.('fanfare');
            celebrate('ember');
            say('You found the whole hoard!');
          } else if (s.reason === 'clues') {
            sfx.sadTrombone();
            say('Out of clues. The dragon keeps its gold.');
          }
        } else {
          audio.cue?.('fanfare');
          celebrate(s.winner);
          say(`${team(s.winner).name} wins!`, { delay: s.reason === 'dragon' ? 1.5 : 0.2 });
        }
      }, 900);
    }
    if ((s.phase === 'guess' || s.phase === 'clue') && s.left !== prev.left && s.left <= 10 && s.left > 0) audio.cue?.('tick');
  },

  draw(ctx, { cur: s, arena }) {
    const W = arena.w;
    const H = arena.h;
    const tnow = performance.now();
    lastNow = tnow;
    const T = tnow / 1000;
    const woke = s.tiles.some((t) => t.revealed && t.owner === 'dragon');
    if (woke && wakeAt == null) wakeAt = -1e9;
    if (!woke) wakeAt = null;
    const since = wakeAt == null ? -1 : (tnow - wakeAt) / 1000;
    // The wake: floor goes ash-red, the head lifts toward the board, eye opens, fire sweeps, then it settles back down.
    const wake = since < 0 ? 0 : since < 0.7 ? kease.out(since / 0.7) : since < 3.2 ? 1 : Math.max(0, 1 - (since - 3.2) / 0.8);
    const eye = since < 0 ? 0 : clamp(since / 0.5);
    const fire = since < 0.7 || since > 3.2 ? 0 : Math.sin(clamp((since - 0.7) / 2.5) * Math.PI);
    const sweep = clamp((since - 0.7) / 2.5);
    const red = since < 0 ? 0 : since > 1e5 ? 0.25 : Math.max(0.25, 1 - since / 4);

    // A new team's turn: the team-coloured wave sweeps the room.
    const turnKey = s.mode === 'teams' && (s.phase === 'clue' || s.phase === 'guess') ? `${s.turnTeam}:${s.history?.length ?? 0}` : null;
    if (turnKey && turnKey !== lastTurnKey && s.phase === 'clue' && s.players.some((p) => p.team === s.turnTeam && !p.bot)) wave = { key: s.turnTeam, at: T };
    lastTurnKey = turnKey ?? lastTurnKey;

    ctx.save();
    const pk = since >= 0 && since < 0.5 ? punch(T, wakeAt / 1000, 0.03, 0.4) : 0;
    if (pk) { ctx.translate(W / 2, H / 2); ctx.scale(1 + pk, 1 + pk); ctx.translate(-W / 2, -H / 2); }
    drawFloor(ctx, W, H, T, { red });
    drawCoins(ctx, T);

    const byId = new Map(s.players.map((p) => [p.id, seated(p)]));
    const team = (k) => s.teams.find((t) => t.key === k);

    // ---- Stones ----
    const votes = new Map();
    for (const v of s.votes) if (v.tile >= 0) votes.set(v.tile, [...(votes.get(v.tile) ?? []), v.id]);
    s.tiles.forEach((tile, i) => {
      const [x, y] = tileXY(i);
      const started = flips.get(i);
      let flip = tile.revealed ? 1 : 0;
      if (tile.revealed && started != null) flip = clamp01((tnow - started) / FLIP_MS);
      const jit = red && !tile.revealed && since < 1.5 ? Math.sin(T * 50 + i) * 2 * (1 - wake) : 0;
      const v = votes.get(i);
      const hot = v && !tile.revealed ? 0.6 + 0.4 * Math.sin(T * 5) : 0;
      drawCard(ctx, tile, i, x + jit, y, LAY[i].w, TH, flip, s.phase === 'end' && !tile.revealed ? tile.owner : null, hot, T);
      if (v && !tile.revealed) {
        v.forEach((id, k) => {
          const p = byId.get(id);
          if (p) drawBadge(ctx, x + LAY[i].w - 22 - k * 30, y - 4, 40, p);
        });
        const need = s.need || 1;
        label(ctx, `${v.length}/${need}`, x + 26, y + TH - 6, { size: 20, font: 'display', color: CREAM, stroke: INK, lw: 5 });
      }
    });

    // ---- The dragon ----
    const head = drawDragon(ctx, T, { wake, eye: s.phase === 'end' && woke ? 1 : eye * (since < 4 ? 1 : 1) });
    if (!woke) drawSmoke(ctx, head.hx + 70, head.hy - 20, T, 1);
    for (const [tx, ty, ph] of [[338, 186, 0], [1262, 186, 1.7]]) drawTorch(ctx, tx, ty, T, ph);
    if (fire > 0) drawFire(ctx, head.mouth[0], head.mouth[1], sweep, T, fire);

    // ---- Halls ----
    if (s.mode === 'coop') {
      hall(ctx, s, s.teams[0], HALL.l, byId, true, tnow, T);
      lanternHall(ctx, s, HALL.r, T);
    } else for (const t of s.teams) hall(ctx, s, t, hallX(s, t.key), byId, t.key === s.turnTeam, tnow, T);

    // ---- The clue plaque ----
    plaque(ctx, s, byId, T);

    drawFlights(ctx, s, tnow);
    drawParts(ctx, tnow);
    ctx.restore();

    if (wave) {
      if (!teamWave(ctx, W, H, T, wave.at, team(wave.key), byId)) wave = null;
    }
    if (s.phase === 'brief') drawBrief(ctx, s, byId, W, H, T);
  },
};

function celebrate(teamKey) {
  const c = TEAM[teamKey]?.glow ?? '#ffe7a0';
  for (let i = 0; i < 6; i++) emit(400 + Math.random() * 800, 260 + Math.random() * 300, 24, i % 2 ? c : '#ffe7a0', { speed: 6, size: 6, life: 1400, delay: i * 250 });
}

// ---- Halls ---------------------------------------------------------------------------------------

/** A team hall: dark carved stone, a trim in the team's deep colour, crest, gems, Keeper and Seekers. */
function hall(ctx, s, t, x, byId, active, tnow, T) {
  const tm = TEAM[t.key];
  const coop = s.mode === 'coop';
  const live = active && (s.phase === 'clue' || s.phase === 'guess') && !coop;
  const lost = s.phase === 'end' && !coop && s.winner && s.winner !== t.key;
  const won = s.phase === 'end' && s.winner === t.key;
  const { y, w, h } = HALL;
  const dx = live ? (x < 800 ? 10 : -10) : 0;
  ctx.save();
  ctx.translate(dx, 0);
  if (lost) ctx.globalAlpha = 0.6;
  if (live) { // the active hall glows: warm Ember, cold Frost
    ctx.save();
    ctx.shadowColor = t.key === 'ember' ? 'rgba(255,176,138,.7)' : 'rgba(190,214,255,.65)';
    ctx.shadowBlur = 60;
    ctx.fillStyle = CREAM;
    ctx.beginPath(); ctx.roundRect(x - 4, y - 4, w + 8, h + 8, 34); ctx.fill();
    ctx.restore();
  }
  const g = ctx.createLinearGradient(x, y, x + w * 0.4, y + h);
  g.addColorStop(0, live ? '#45403e' : '#36302f'); g.addColorStop(0.7, live ? '#262222' : '#1e1a1a');
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.beginPath(); ctx.roundRect(x + 4, y + 10, w, h, 30); ctx.fill();
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 30); ctx.fill();
  // fabric band across the top in the team's deep colour
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 30); ctx.clip();
  ctx.globalAlpha *= 0.55;
  ctx.fillStyle = tm.trim;
  ctx.fillRect(x, y, w, 104);
  ctx.strokeStyle = 'rgba(239,226,200,.35)'; ctx.lineWidth = 3;
  if (tm.fabric === 'zigzag') { ctx.beginPath(); for (let k = 0; k <= 13; k++) ctx.lineTo(x + k * 20, y + 86 + (k % 2 ? -10 : 0)); ctx.stroke(); }
  else for (let k = 0; k < 9; k++) star(ctx, x + 18 + k * 28, y + 88 + (k % 2) * 6, 5);
  ctx.restore();
  ctx.lineWidth = 6; ctx.strokeStyle = tm.trim;
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 28); ctx.stroke();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,246,234,.25)';
  ctx.beginPath(); ctx.roundRect(x + 7, y + 7, w - 14, h - 14, 25); ctx.stroke();

  // head: crest, name, gems to find
  drawCrest(ctx, x + 50, y + 54, 66, t.key);
  label(ctx, coop ? 'Your team' : t.name, x + 92, y + 44, { size: coop ? 32 : 42, font: 'display', align: 'left', maxW: w - 100 });
  label(ctx, `${t.total} gems`, x + 94, y + 78, { size: 22, align: 'left', alpha: 0.9 });
  if (live) { // turn flag
    const txt = `${t.name}\u2019s turn`;
    ctx.font = canvasFont('text', 22, 700);
    const tw = ctx.measureText(txt).width + 28;
    slab(ctx, x + w - 14 - tw, y - 20, tw, 34, 17, CREAM, { lip: 4 });
    label(ctx, txt, x + w - 14 - tw / 2, y - 3, { size: 22, color: INK });
  }

  // gems found (flights still in the air don't count yet)
  const rows = Math.ceil(t.total / 5);
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.roundRect(x + 14, y + 108, w - 28, rows * 46 + 6, 18); ctx.fill();
  const flying = flights.filter((f) => f.team === t.key && tnow < f.at + 900).length;
  const found = t.found - flying;
  for (let i = 0; i < t.total; i++) {
    const [gx, gy] = slotXY(s, t.key, i);
    if (i < found) drawGem(ctx, gx + dx * 0, gy, 17, t.key, { glow: 0.4 });
    else drawGemSlot(ctx, gx, gy, 15, t.key);
  }
  const cy = y + 108 + rows * 46 + 40;
  ctx.font = canvasFont('display', 38);
  const n = String(t.found);
  const nw = ctx.measureText(n).width;
  ctx.font = canvasFont('text', 24, 700);
  const rest = ` of ${t.total} found`;
  const rw = ctx.measureText(rest).width;
  label(ctx, n, x + w / 2 - (nw + rw) / 2, cy, { size: 38, font: 'display', align: 'left' });
  label(ctx, rest, x + w / 2 - (nw + rw) / 2 + nw, cy + 3, { size: 24, align: 'left' });

  // members: Keeper first, then Seekers
  const ids = [t.keeper, ...t.members.filter((id) => id !== t.keeper)];
  const top = cy + 34;
  const step = ids.length > 5 ? 50 : 58;
  ids.forEach((id, k) => {
    const p = byId.get(id);
    if (!p) return;
    const yy = top + k * step;
    const keeper = id === t.keeper;
    ctx.fillStyle = won ? 'rgba(201,143,28,.55)' : 'rgba(0,0,0,.42)';
    ctx.beginPath(); ctx.roundRect(x + 16, yy, w - 32, step - 8, 16); ctx.fill();
    if (keeper) { ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,246,234,.5)'; ctx.stroke(); }
    drawBadge(ctx, x + 42, yy + (step - 8) / 2, step - 16, p, { dim: p.connected === false });
    label(ctx, p.name, x + 68, yy + (step - 8) / 2 - 9, { size: 22, align: 'left', maxW: w - 100, weight: 700 });
    const role = keeper ? (s.phase === 'clue' && active ? 'Keeper · thinking' : 'Keeper') : p.bot ? 'bot' : 'Seeker';
    label(ctx, p.connected === false ? 'away' : role, x + 68, yy + (step - 8) / 2 + 13, { size: 17, align: 'left', alpha: 0.75, weight: 700 });
  });
  ctx.restore();
}

function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU - Math.PI / 2; const rr = k % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fillStyle = 'rgba(239,226,200,.45)'; ctx.fill();
}

/** Co-op: the right hall holds the lanterns, one per clue left. */
function lanternHall(ctx, s, x, T) {
  const { y, w, h } = HALL;
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.beginPath(); ctx.roundRect(x + 4, y + 10, w, h, 30); ctx.fill();
  const g = ctx.createLinearGradient(x, y, x + w * 0.4, y + h);
  g.addColorStop(0, '#36302f'); g.addColorStop(0.7, '#1e1a1a');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 30); ctx.fill();
  label(ctx, 'Lanterns', x + w / 2, y + 50, { size: 40, font: 'display' });
  label(ctx, 'One goes out each turn', x + w / 2, y + 86, { size: 20, alpha: 0.85 });
  const n = s.cluesTotal;
  for (let i = 0; i < n; i++) drawLantern(ctx, x + 62 + (i % 3) * 64, y + 150 + Math.floor(i / 3) * 96, 44, i < s.cluesLeft, T + i);
  label(ctx, `${s.cluesLeft} of ${n} left`, x + w / 2, y + 170 + Math.ceil(n / 3) * 96, { size: 30, font: 'display' });
}

// ---- The plaque ----------------------------------------------------------------------------------

function plaque(ctx, s, byId, T) {
  const { x, y, w, h } = PLAQUE;
  const team = (k) => s.teams.find((t) => t.key === k);
  const at = team(s.turnTeam);
  const coop = s.mode === 'coop';
  const fresh = outcome && T >= outcome.at && T < outcome.at + PLAQUE_HOLD;
  let kind = 'plain';
  if (s.phase === 'end') kind = s.winner || s.reason === 'gems' ? 'win' : 'dust';
  else if (fresh) kind = outcome.kind === 'gem' ? 'win' : outcome.kind === 'bad' ? 'dust' : 'dust';
  const face = { plain: ['#f6ead0', '#e1cda4', '#8b7550'], win: ['#fff3d0', '#e9c873', '#7a4c00'], dust: ['#d9d3c6', '#b3ab9c', '#5d5c55'] }[kind];
  const land = fresh ? 1 + 0.2 * (1 - kease.back(clamp((T - outcome.at) / 0.5))) : 1;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(land, land);
  ctx.translate(-w / 2, -h / 2);
  ctx.fillStyle = 'rgba(0,0,0,.4)';
  ctx.beginPath(); ctx.roundRect(4, 14, w, h, 28); ctx.fill();
  ctx.fillStyle = face[2];
  ctx.beginPath(); ctx.roundRect(0, 7, w, h, 28); ctx.fill();
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, face[0]); g.addColorStop(1, face[1]);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(0, 0, w, h, 28); ctx.fill();
  const brown = '#6b4f2c';
  const clock = (left, limit) => {
    if (left == null) return;
    const cx = w - 70, cy = h / 2;
    ctx.fillStyle = left <= 10 ? INK : 'rgba(29,16,32,.1)';
    ctx.beginPath(); ctx.arc(cx, cy, 44, 0, TAU); ctx.fill();
    ringArc(ctx, cx, cy, 38, clamp(left / limit), left <= 10 ? CREAM : INK, { lw: 7, track: left <= 10 ? 'rgba(255,246,234,.25)' : 'rgba(29,16,32,.15)' });
    label(ctx, String(left), cx, cy + 2, { size: 34, font: 'display', color: left <= 10 ? CREAM : INK });
  };
  if (s.phase === 'end') {
    const title = coop ? (s.reason === 'gems' ? 'The hoard is yours!' : s.reason === 'dragon' ? 'The dragon woke up!' : 'Out of clues!') : `${team(s.winner).name} wins!`;
    const loser = s.teams.find((t) => t.key !== s.winner)?.name;
    const why = { gems: coop ? 'Every gem found' : 'Every gem found', 'gems-other': 'Their last gem was found for them', dragon: coop ? 'Somebody poked the dragon' : `${loser} woke the dragon`, clues: `${s.teams[0].found} of ${s.teams[0].total} gems found` }[s.reason] ?? '';
    if (s.winner) drawCrest(ctx, 64, h / 2, 76, s.winner);
    label(ctx, title, s.winner ? 120 : w / 2, h / 2 - 16, { size: 56, font: 'display', color: INK, align: s.winner ? 'left' : 'center', maxW: w - 160 });
    label(ctx, `${why} · here's the whole key`, s.winner ? 122 : w / 2, h / 2 + 32, { size: 24, color: brown, align: s.winner ? 'left' : 'center' });
  } else if (fresh) {
    label(ctx, outcome.text, 40, h / 2 - 14, { size: 52, font: 'display', color: INK, align: 'left', maxW: w - 200 });
    label(ctx, outcome.sub, 42, h / 2 + 32, { size: 24, color: brown, align: 'left', maxW: w - 200 });
    if (s.phase === 'guess' && s.clue) clock(s.left, 150);
  } else if (s.phase === 'guess' && s.clue) {
    const c = team(s.clue.team);
    drawCrest(ctx, 58, h / 2, 64, c.key);
    label(ctx, `${coop ? 'The' : c.name + '\u2019s'} clue`, 104, 30, { size: 22, color: brown, align: 'left' });
    const word = s.clue.word.toUpperCase();
    ctx.font = canvasFont('display', 68);
    const ww = Math.min(ctx.measureText(word).width, 440);
    label(ctx, word, 104, h / 2 + 14, { size: 68, font: 'display', color: INK, align: 'left', maxW: 440 });
    const nx = 104 + ww + 20;
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.roundRect(nx, h / 2 - 32, 72, 72, 20); ctx.fill();
    label(ctx, String(s.clue.n), nx + 36, h / 2 + 6, { size: 50, font: 'display', color: CREAM });
    // guesses left as lanterns, and how many votes turn a stone
    const total = (s.clue.n || 0) + 1;
    const sx = w - 150;
    const lw = Math.min(30, 200 / total);
    for (let i = 0; i < total; i++) drawLantern(ctx, sx - (total - 1 - i) * lw, 40, 24, i < s.guessesLeft, T + i);
    const stops = s.votes.filter((v) => v.tile === -1).length;
    label(ctx, `${s.guessesLeft} guess${s.guessesLeft === 1 ? '' : 'es'} left`, sx + 10, 78, { size: 21, color: brown, align: 'right' });
    label(ctx, stops ? `${stops} want to stop` : `${s.need === 1 ? '1 vote turns' : `${s.need} votes turn`} a word`, sx + 10, 104, { size: 21, color: brown, align: 'right' });
    clock(s.left, 150);
  } else if (s.phase === 'clue') {
    const keeper = byId.get(at.keeper);
    const dots = '.'.repeat(Math.floor(T * 2.5) % 4);
    if (keeper) drawBadge(ctx, 60, h / 2, 64, keeper, {});
    label(ctx, `${keeper?.name ?? 'The Keeper'} is thinking${dots}`, 108, h / 2 - 14, { size: 42, font: 'display', color: INK, align: 'left', maxW: w - 260 });
    label(ctx, `${coop ? 'The' : at.name + '\u2019s'} Keeper is choosing a clue. Seekers: hands off the phones.`, 110, h / 2 + 30, { size: 22, color: brown, align: 'left', maxW: w - 260 });
    clock(s.left, 120);
  } else {
    label(ctx, 'Dragon Hoard', w / 2, h / 2, { size: 56, font: 'display', color: INK });
  }
  ctx.restore();
}

/** The team's turn: a wave in the team's deep colour with its crest (players keep their own colours). */
function teamWave(ctx, W, H, T, t0, t, byId) {
  if (!t) return false;
  const dur = 1.6;
  const q = (T - t0) / dur;
  if (q < 0 || q >= 1) return q < 0;
  const inQ = seg(q, 0, 0.28);
  const outQ = seg(q, 0.78, 1);
  const x0 = -W * 0.2 + W * 1.2 * kease.out(inQ);
  const x1 = W * 1.2 * kease.in(outQ) - W * 0.2;
  const left = Math.min(x1, x0);
  const right = x0;
  ctx.save();
  ctx.fillStyle = TEAM[t.key].color;
  ctx.beginPath(); ctx.moveTo(left, 0); ctx.lineTo(right + 120, 0); ctx.lineTo(right, H); ctx.lineTo(left - 120, H); ctx.closePath(); ctx.fill();
  const show = Math.min(seg(q, 0.12, 0.3), 1 - outQ);
  if (show > 0) {
    ctx.globalAlpha = show;
    drawCrest(ctx, W / 2 - 260, H * 0.5, 170, t.key);
    label(ctx, `${t.name}\u2019s turn`, W / 2 - 140, H * 0.5 - 10, { size: 84, font: 'display', color: CREAM, align: 'left' });
    label(ctx, `${byId.get(t.keeper)?.name ?? 'The Keeper'} gives the clue`, W / 2 - 140, H * 0.5 + 60, { size: 34, color: CREAM, align: 'left' });
  }
  ctx.restore();
  return true;
}

// ---- Flying things -------------------------------------------------------------------------------

function drawFlights(ctx, s, tnow) {
  flights = flights.filter((f) => tnow < f.at + 1100);
  for (const f of flights) {
    const q = clamp01((tnow - f.at) / 900);
    if (q <= 0) continue;
    const [sx, sy] = f.from;
    const [ex, ey] = slotXY(s, f.team, f.slot);
    if (q >= 1) {
      if (!f.landed) {
        f.landed = true;
        emit(ex, ey, 16, TEAM[f.team].glow, { speed: 3, size: 3 });
      }
      continue;
    }
    const k = ease(q);
    const x = sx + (ex - sx) * k;
    const y = sy + (ey - sy) * k - Math.sin(k * Math.PI) * 160;
    drawGem(ctx, x, y, 30 - 13 * k, f.team, { glow: 1 });
    if (Math.random() < 0.6) parts.push({ x, y, vx: (Math.random() - 0.5) * 2, vy: Math.random(), at: tnow, life: 400, color: TEAM[f.team].glow, size: 3, kind: 'spark', grav: 0.05 });
  }
}

function drawParts(ctx, tnow) {
  parts = parts.filter((p) => tnow - p.at < p.life);
  for (const p of parts) {
    if (tnow < p.at) continue;
    const q = (tnow - p.at) / p.life;
    const age = (tnow - p.at) / 16.7;
    const x = p.x + p.vx * age;
    const y = p.y + p.vy * age + p.grav * age * age;
    ctx.globalAlpha = 1 - q;
    if (p.kind === 'puff') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(x, y, p.size * (0.6 + q * 1.4), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'fire') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (1 - q) * 0.7;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(x, y, p.size * (0.5 + q * 1.6), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    } else sparkle(ctx, x, y, p.size * 1.6, p.color);
  }
  ctx.globalAlpha = 1;
}

// ---- Teams overlay before the first clue ------------------------------------------------------

function drawBrief(ctx, s, byId, W, H, T) {
  ctx.fillStyle = 'rgba(15,12,11,.8)';
  ctx.fillRect(0, 0, W, H);
  const x = 280;
  const w = W - 2 * x;
  const top = 130;
  const h = 620;
  // a parchment scroll
  const pg = ctx.createLinearGradient(0, top, 0, top + h);
  pg.addColorStop(0, '#f2e6c8');
  pg.addColorStop(1, '#d8c49a');
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.fillRect(x + 8, top + 12, w, h);
  ctx.fillStyle = pg;
  ctx.fillRect(x, top, w, h);
  for (const yy of [top, top + h]) {
    ctx.fillStyle = '#8a5a30';
    ctx.beginPath();
    ctx.roundRect(x - 24, yy - 16, w + 48, 32, 16);
    ctx.fill();
    ctx.strokeStyle = '#3a2410';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  drawDragonHead(ctx, W / 2 - 250, top + 82, 90, 0, T);
  serif(ctx, 'Dragon Hoard', W / 2 + 40, top + 100, 60, '#3a2418');
  const coop = s.mode === 'coop';
  const lines = coop
    ? [`Find all ${s.teams[0].total} gems in ${s.cluesTotal} clues.`, 'Dust ends the clue. The dragon ends the game!']
    : ['Each team finds its own gems. Dust or their gem ends your turn.', 'Whoever turns over the dragon loses!'];
  lines.forEach((l, i) => text(ctx, l, W / 2, top + 170 + i * 40, { size: 26, weight: 700, color: '#4a3420' }));
  const ty = top + 300;
  s.teams.forEach((t, i) => {
    const cx = coop ? W / 2 : W / 2 + (i === 0 ? -250 : 250);
    oldCrest(ctx, t.key, cx, ty, 90);
    serif(ctx, coop ? 'Your team' : `${t.name}${i === 0 ? ' · goes first' : ''}`, cx, ty + 90, 32, coop ? '#3a2418' : t.key === 'ember' ? '#b8501a' : '#1f6fa8');
    text(ctx, `Keeper: ${byId.get(t.keeper)?.name ?? '?'}`, cx, ty + 128, { size: 24, weight: 800, color: '#3a2418' });
    const seekers = t.members.filter((id) => id !== t.keeper).map((id) => byId.get(id)?.name ?? '?');
    text(ctx, clip(seekers.join(', '), 40), cx, ty + 160, { size: 20, weight: 600, color: '#6a5034' });
  });
  const waiting = s.players.filter((p) => !p.bot && p.connected && !s.ready.includes(p.id)).length;
  text(ctx, `Tap "Got it" on your phone · ${waiting} still reading · ${s.left}s`, W / 2, top + h - 30, { size: 22, weight: 800, color: '#8a5a30' });
}

// ---- How-to-play pictures (art keys in server/games/hoard.js rules) ---------------------------
// These win over public/tv/games/rules/hoard.js, so the intro matches the drawn cave.

function drawRules(ctx, art, t, box, now) {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const T = now / 1000;
  ctx.save();
  const tile = (x, y, kind, word, key, w = 220, h = 96) => {
    drawTile(ctx, kind, x, y, w, h, { seed: Math.round(x + y), t: T, key });
    if (kind === 'hidden') text(ctx, word, x, y + 11, { size: fit(ctx, word, 32, w - 40), weight: 900, color: key === 'dragon' ? '#ffd2d2' : INK });
    else text(ctx, word, x, y + h / 2 - 12, { size: 20, weight: 900, color: kind === 'dust' ? '#c8bca2' : '#fff6e0' });
  };
  if (art === 'board') {
    // stones turning over one after another
    const kinds = ['ember', 'frost', 'dust', 'dragon'];
    const words = ['ANCHOR', 'COMET', 'SOCK', 'TOWER'];
    kinds.forEach((k, i) => {
      const x = cx + (i - 1.5) * 245;
      const q = clamp01((t - 0.4 - i * 0.6) / 0.5);
      ctx.save();
      ctx.translate(x, cy - 30);
      ctx.scale(Math.max(0.02, Math.abs(Math.cos(q * Math.PI))), 1);
      if (q < 0.5) tile(0, 0, 'hidden', words[i]);
      else tile(0, 0, k, words[i]);
      ctx.restore();
      const label = ['Ember gem', 'Frost gem', 'Dust', 'The dragon!'][i];
      if (q >= 1) text(ctx, label, x, cy + 60, { size: 26, weight: 800, color: k === 'dragon' ? '#ff8f8f' : k === 'dust' ? '#c8bca2' : TEAM_COLOR[k] });
    });
    oldCoins(ctx, cx, cy + 200, 300, 5, T);
  } else if (art === 'keeper') {
    // the Keeper's phone shows the key; the clue goes on the sign
    ctx.fillStyle = '#1b1f2a';
    ctx.beginPath();
    ctx.roundRect(cx - 420, cy - 190, 260, 400, 30);
    ctx.fill();
    ctx.strokeStyle = '#5a6278';
    ctx.lineWidth = 4;
    ctx.stroke();
    const keys = ['ember', 'dust', 'frost', 'ember', 'dragon', 'ember', 'frost', 'dust', 'ember', 'frost', 'dust', 'ember'];
    keys.forEach((k, i) => drawTile(ctx, 'hidden', cx - 372 + (i % 3) * 76, cy - 130 + Math.floor(i / 3) * 70, 70, 60, { key: k, seed: i }));
    clueSign(ctx, 'OCEAN', 3, TEAM_COLOR.ember, cx + 160, cy - 20, T);
    text(ctx, 'One word and a number', cx + 160, cy + 80, { size: 28, weight: 800, color: '#e8d8b8' });
  } else if (art === 'vote' || art === 'seekers') {
    tile(cx - 240, cy - 40, 'hidden', 'WHALE');
    tile(cx + 0, cy - 40, 'hidden', 'SAND');
    tile(cx + 240, cy - 40, 'hidden', 'PIANO');
    ctx.strokeStyle = TEAM_COLOR.ember;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(cx - 354, cy - 92, 228, 104, 16);
    ctx.stroke();
    const n = Math.min(3, Math.floor(t * 1.2));
    ['#ff5a5f', '#4cd97b', '#ffc93c'].slice(0, n).forEach((c, j) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(cx - 330 + j * 30, cy - 4, 12, 0, Math.PI * 2);
      ctx.fill();
    });
    text(ctx, `${n}/3`, cx - 140, cy + 2, { size: 20, weight: 900, align: 'right', color: '#6b5a3e' });
    text(ctx, 'Most of the team agrees, and it turns over', cx, cy + 110, { size: 28, weight: 800, color: '#e8d8b8' });
  } else if (art === 'turn') {
    tile(cx - 260, cy - 30, 'ember', 'WHALE');
    tile(cx, cy - 30, 'ember', 'TIDE');
    tile(cx + 260, cy - 30, 'dust', 'PIANO');
    text(ctx, 'Keep going', cx - 130, cy + 70, { size: 26, weight: 800, color: TEAM_COLOR.ember });
    text(ctx, 'Turn over', cx + 260, cy + 70, { size: 26, weight: 800, color: '#c8bca2' });
    oldGem(ctx, cx - 130, cy - 120 + Math.sin(T * 3) * 6, 50, 'ember', 1);
  } else if (art === 'dragon') {
    const q = clamp01(((t % 4) - 0.8) / 0.8);
    drawSleepingDragon(ctx, cx - 300, cy + 140, cx + 420, 170, T, q, 160);
    if (q > 0.6) {
      const hs = 170 * 0.9;
      const headY = cy + 140 - 160 * q;
      for (let i = 0; i < 3; i++) emit(cx - 300 + hs * 0.62, headY + hs * 0.12, 1, ['#ff6a2a', '#ffb040', '#fff1b0'][i], { angle: -0.2, spread: 0.3, speed: 12, life: 700, size: 12, kind: 'fire', grav: -0.02 });
    }
    drawParts(ctx, performance.now());
  } else if (art === 'coop') {
    tile(cx - 150, cy - 40, 'ember', 'MOON');
    drawDust(ctx, cx + 120, cy - 30, 100, 2);
    for (let i = 0; i < 8; i++) drawLantern(ctx, cx - 210 + i * 60, cy + 120, 44, i < 5, T + i);
  }
  ctx.restore();
}
