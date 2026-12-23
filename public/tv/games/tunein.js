// Tune In TV: a late-night radio show. An indigo studio wall, one big walnut radio with an amber
// glass band (the frequency numbers 88 to 108), speakers at both ends and a knob that turns with
// the crowd. Above the glass each Listener's pawn rides their needle; the cream Crowd needle is
// their average. The HUD is the DJ's booth card, the clue card (with the clock) and the crew meter,
// and the players sit in a strip along the bottom. Drawn pieces are in public/art/tunein.js and the
// shared kit (public/kit/).
//
// Moments: the turn wave for each new DJ, the clue typing itself out, then the signal lock: static
// floods the glass, the gold zones sweep open from the station, the result lands on the clue card,
// notes (or sparks) pour out of the speakers and the points fly from each needle to its player.

import { drawGlass, drawGrille, drawKnob, drawMagicEye, drawMic, drawNeedle, drawNote, drawWood, drawZones } from '../../art/tunein.js';
import { drawPawn } from '../../kit/pawn.js';
import { withSeat, INK, CREAM, PLATFORM, canvasFont } from '../../kit/palette.js';
import { turnWave, slab, label, ringArc } from '../../kit/fx.js';

const BX0 = 250; // band 0..100 maps to BX0..BX1
const BX1 = 1350;
const GY0 = 318; // glass top / bottom
const GY1 = 456;
const CAB = { x: 80, y: 250, w: 1440, h: 372 };
const REVEAL_DELAY = 1500; // ms of static before the station shows
const LAND_AT = 2.0; // seconds after the reveal that points land
const xOf = (v) => BX0 + ((BX1 - BX0) * v) / 100;
const GOLD = '#c98f1c';
const MUTED = '#5c4a5e'; // secondary text on cream
const STRIP = { y: 664, h: 186 };
const T = { pick: 25, clue: 75, tune: 60 }; // the phase clocks in server/games/tunein.js

const plain = (name) => String(name ?? '').replace(/ \(bot\)$/, '');
const ease = (q) => 1 - (1 - q) ** 3;
const clamp01 = (q) => Math.max(0, Math.min(1, q));

let shown = 50; // crowd needle as drawn, eased toward the real one
let lastNow = 0;
let revealSeq = -1;
let revealAt = 0;
let speckle = null;
let announced = 0; // the turn whose DJ the narrator last announced
let turnAt = 0; // when this turn started (the radio warms up)
let clueAt = 0; // when the clue arrived (it types itself out)
let lastClue = null;
let wave = null; // { id, at, turn }
let waveTurn = { turn: 0, left: null }; // the turn whose wave has shown (or is waiting for the clock)
let notes = []; // things floating out of the speakers: { x, y, vx, vy, at, life, color, kind, size }
let emitted = -1; // the reveal seq that has sent its notes
let bgCache = null;
const cardLine = (card) => `From ${card[0]} to ${card[1]}.`; // the narrator's half of the clue line, made early

export default {
  drawRules, // the how-to-play pictures; the steps themselves are in server/games/tunein.js

  onSnapshot(prev, s, audio) {
    const { sfx, say, pick } = audio;
    const cue = audio.cue ?? (() => {});
    const nameOf = (id) => plain(s.players.find((p) => p.id === id)?.name ?? 'Someone');
    // The how-to-play intro pauses snapshots, so announce each DJ the first time we see their turn.
    if (s.turn < announced) announced = 0; // a new game
    if (s.phase === 'pick' && s.turn !== announced) {
      announced = s.turn;
      if (s.turn === 1) sfx.static(0.8);
      cue('turn');
      say(s.turn === 1 ? `${nameOf(s.dj)} is the first DJ.` : pick([`${nameOf(s.dj)} is the DJ.`, `Over to ${nameOf(s.dj)}.`, `${nameOf(s.dj)}, you're on the air.`]), { delay: 0.3 });
    }
    // Both cards the DJ is choosing between are made now, so the clue line plays the moment the clue comes in.
    if (s.offers && JSON.stringify(s.offers) !== JSON.stringify(prev?.offers)) for (const c of s.offers) audio.prepare(cardLine(c));
    if (!prev) return;
    if (s.clue && !prev.clue) {
      sfx.jingle();
      say([cardLine(s.card), `The clue is: ${s.clue}.`], { delay: 0.4, interrupt: true });
    }
    if (s.locked.length > prev.locked.length) cue('pop');
    if (s.phase === 'tune' && s.left !== prev.left && s.left <= 5 && s.left > 0) cue('tick');
    if (s.phase === 'reveal' && prev.phase !== 'reveal' && s.reveal) {
      sfx.static(REVEAL_DELAY / 1000);
      const r = s.reveal;
      setTimeout(() => {
        sfx.tuneIn();
        if (r.pts === 4) {
          setTimeout(() => cue('fanfare'), 500);
          say(pick(['Crystal clear!', 'Dead on. Crystal clear!', 'Perfect reception!']), { delay: 0.6 });
        } else if (r.pts > 0) {
          setTimeout(() => cue('success'), 400);
          say(`${r.zone}. ${r.pts} points.`, { delay: 0.6 });
        } else {
          setTimeout(() => cue('fail'), 500);
          say(pick(['Nothing but static.', 'Lost the signal!', 'Way off the dial.']), { delay: 0.6 });
        }
        if (r.pts || r.rows?.some((x) => x.pts)) setTimeout(() => cue('coin'), LAND_AT * 1000);
      }, REVEAL_DELAY);
    }
  },

  draw(ctx, { cur: s, arena, now }) {
    const W = arena.w;
    const H = arena.h;
    const t = now / 1000;
    const dt = Math.min(0.1, (now - (lastNow || now)) / 1000);
    lastNow = now;
    const players = s.players.map((p) => withSeat({ ...p, name: plain(p.name) }));
    const byId = new Map(players.map((p) => [p.id, p]));
    const dj = byId.get(s.dj);
    // The turn wave for each new DJ, once the turn's clock starts (it stands still under the rules).
    // Done here, not in onSnapshot, which only runs once sound is on.
    if (s.turn < waveTurn.turn) waveTurn = { turn: 0, left: null };
    if (s.phase === 'pick' && s.turn !== waveTurn.turn) {
      if (waveTurn.left == null || waveTurn.pending !== s.turn) waveTurn = { turn: waveTurn.turn, left: s.left, pending: s.turn };
      else if (s.left !== waveTurn.left) {
        waveTurn = { turn: s.turn, left: null };
        wave = dj ? { id: dj.id, at: now, turn: s.turn } : null;
        turnAt = now;
      }
    }
    if (s.clue !== lastClue) {
      lastClue = s.clue;
      clueAt = now;
    }
    if (s.phase === 'reveal' && s.seq !== revealSeq) {
      revealSeq = s.seq;
      revealAt = now;
    }
    const sinceReveal = s.phase === 'reveal' ? now - revealAt : -1;
    const revealed = s.phase === 'reveal' && s.station != null && sinceReveal > REVEAL_DELAY;
    const rt = revealed ? (sinceReveal - REVEAL_DELAY) / 1000 : 0;
    const pts = s.reveal?.pts ?? 0;

    ctx.drawImage(background(W, H), 0, 0, W, H);

    // ---- HUD: the DJ's booth, the clue card, the crew meter ----
    djBooth(ctx, s, dj, t);
    clueCard(ctx, s, dj, now, { revealed, rt, pts });
    crewMeter(ctx, s, revealed ? rt : -1);

    // ---- The radio ----
    if (s.crowd != null) shown += (s.crowd - shown) * Math.min(1, dt * 7);
    else shown = 50;
    const warm = clamp01((now - turnAt) / 1500);
    radio(ctx, s, now, { warm, sinceReveal, revealed, rt, pts });

    // Listener pawns ride their needles above the glass, in up to three lanes when they crowd together.
    const listeners = s.needles.filter((n) => n.id !== s.dj).sort((a, b) => a.value - b.value);
    const placed = [];
    const tabPos = new Map();
    for (const n of listeners) {
      const x = xOf(n.value);
      let level = 0;
      while (level < 2 && placed.some((p) => p.level === level && Math.abs(p.x - x) < 50)) level++;
      placed.push({ x, level });
      const y = GY0 - 12 - level * 46;
      const p = byId.get(n.id);
      if (!p) continue;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, GY1);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x - 2, y, 4, GY1 - y);
      drawPawn(ctx, x, y, 46, p, { t: t + x / 97, pose: revealed && rt > LAND_AT && pts ? 'cheer' : 'idle', shadow: false });
      if (s.locked.includes(n.id)) lockChip(ctx, x + 20, y - 38);
      tabPos.set(n.id, [x, y - 24]);
    }

    // The crowd needle, eased, with its tag under the glass.
    if (s.crowd != null) {
      const cx = xOf(shown);
      drawNeedle(ctx, cx, GY0, GY1 - GY0, { width: 7 });
      tag(ctx, 'Crowd', cx, GY1 + 46);
    }
    // The zone numbers and the STATION flag sit above every needle, so they always read.
    if (revealed) {
      const away = s.crowd != null ? (s.crowd >= s.station ? -1 : 1) : null;
      drawZones(ctx, xOf, s.station, GY0 + 3, GY1 - GY0 - 6, s.zones, { open: ease(clamp01(rt / 0.6)), away, layer: 'labels', chipAlpha: clamp01((rt - 0.4) * 3) });
    }

    drawNotes(ctx, now);

    // ---- Players, in seat order along the bottom ----
    const gained = new Map((s.reveal?.rows ?? []).map((r) => [r.id, r.pts]));
    if (s.reveal) gained.set(s.dj, s.reveal.pts);
    playerStrip(ctx, s, players, t, { revealed, rt, gained, tabPos });

    // ---- The turn wave ----
    if (wave) {
      const p = byId.get(wave.id);
      if (!p || !turnWave(ctx, W, H, t, wave.at / 1000, p, { title: `${p.name} is the DJ`, sub: `Turn ${wave.turn} of ${s.turns}`, drawPawn })) wave = null;
    }
  },
};

// ---- HUD ------------------------------------------------------------------------------------------

/** Top left: the DJ's booth card, flooded in their seat colour. */
function djBooth(ctx, s, dj, t) {
  const [x, y, w, h] = [80, 44, 380, 120];
  if (!dj) {
    slab(ctx, x, y, w, h, 18, 'rgba(18,10,24,.82)', { lip: 4 });
    label(ctx, 'Tune In', x + w / 2, y + h / 2, { size: 44, font: 'display', color: CREAM });
    return;
  }
  slab(ctx, x, y, w, h, 18, dj.color, { lip: 6, stroke: INK, lw: 3 });
  drawPawn(ctx, x + 62, y + h - 16, 84, dj, { t, pose: s.phase === 'clue' ? 'thinking' : 'idle', plate: true });
  label(ctx, `${dj.name} is the DJ`, x + 122, y + 46, { size: 32, font: 'display', color: INK, align: 'left', maxW: w - 140 });
  label(ctx, `Turn ${s.turn} of ${s.turns}`, x + 122, y + 88, { size: 22, color: INK, align: 'left' });
  // ON AIR chip: lit (ink) once the clue is out, an outline before.
  const lit = !!s.clue;
  ctx.save();
  ctx.font = canvasFont('text', 18, 700);
  const cw = ctx.measureText('ON AIR').width + 20;
  const cx = x + w - cw - 16;
  const cy = y + 74;
  ctx.beginPath();
  ctx.roundRect(cx, cy, cw, 28, 8);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = INK;
  if (lit) {
    ctx.fillStyle = INK;
    ctx.fill();
  }
  ctx.stroke();
  ctx.restore();
  label(ctx, 'ON AIR', cx + cw / 2, cy + 15, { size: 18, color: lit ? CREAM : INK });
}

/** Top middle: the clue (typed out), what's happening before it, the result after it, and the clock. */
function clueCard(ctx, s, dj, now, { revealed, rt, pts }) {
  const [x, y, w, h] = [480, 44, 660, 120];
  const t = now / 1000;
  const stamp = revealed ? ease(clamp01(rt / 0.35)) : 0;
  slab(ctx, x, y, w, h, 18, CREAM, { lip: 6, stroke: INK, lw: 3 });
  const name = dj?.name ?? 'The DJ';
  const textW = w - (s.phase === 'reveal' ? 48 : 140);
  if (revealed) {
    const word = s.reveal.zone;
    const big = pts ? `${word}! +${pts}` : 'Static… +0';
    label(ctx, s.clue ? `“${s.clue}”` : '', x + 24, y + 30, { size: 20, color: MUTED, align: 'left', maxW: textW });
    ctx.save();
    const k = 1.25 - 0.25 * stamp;
    ctx.translate(x + 24, y + 78);
    ctx.scale(k, k);
    ctx.globalAlpha = stamp;
    label(ctx, big, 0, 0, { size: 48, font: 'display', color: INK, align: 'left', maxW: textW / k });
    ctx.restore();
    label(ctx, 'for the crew', x + w - 24, y + 96, { size: 20, color: MUTED, align: 'right', alpha: stamp });
  } else if (s.clue) {
    label(ctx, `${name}’s clue`, x + 24, y + 30, { size: 20, color: MUTED, align: 'left' });
    const full = `“${s.clue}”`;
    const part = full.slice(0, Math.max(1, Math.floor((now - clueAt) / 45)));
    label(ctx, s.phase === 'reveal' ? 'Everyone’s in…' : part, x + 24, y + 80, { size: 52, font: 'display', color: INK, align: 'left', maxW: textW });
  } else {
    const doing = s.phase === 'pick' ? `${name} is picking a band` : `${name} is thinking of a clue`;
    label(ctx, 'Coming up', x + 24, y + 30, { size: 20, color: MUTED, align: 'left' });
    label(ctx, doing + '.'.repeat(Math.floor(now / 400) % 4), x + 24, y + 80, { size: 34, font: 'display', color: MUTED, align: 'left', maxW: textW });
  }
  // The clock: one ring, shared with the phones' timers.
  if (s.phase !== 'reveal' && T[s.phase]) {
    const f = clamp01(s.left / T[s.phase]);
    const low = s.phase === 'tune' && s.left <= 10;
    const cx = x + w - 62;
    const cy = y + h / 2;
    const pulse = low ? 1 + 0.06 * Math.sin(t * 12) : 1;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = low ? INK : 'rgba(29,16,32,.08)';
    ctx.beginPath();
    ctx.arc(0, 0, 36, 0, Math.PI * 2);
    ctx.fill();
    ringArc(ctx, 0, 0, 36, f, low ? CREAM : INK, { lw: 7, track: 'rgba(29,16,32,.15)' });
    label(ctx, String(s.left), 0, 3, { size: 34, font: 'display', color: low ? CREAM : INK });
    ctx.restore();
  }
}

/** Top right: the crew score out of the most it could be, and one slot per turn. */
function crewMeter(ctx, s, rt) {
  const [x, y, w, h] = [1160, 44, 360, 120];
  const pts = s.reveal?.pts ?? 0;
  const landed = rt >= LAND_AT || rt < 0;
  const crew = landed ? s.crew : s.crew - pts;
  const bump = rt >= LAND_AT && rt < LAND_AT + 0.3 ? 1 + 0.3 * Math.sin(((rt - LAND_AT) / 0.3) * Math.PI) : 1;
  slab(ctx, x, y, w, h, 18, 'rgba(18,10,24,.85)', { lip: 4 });
  ctx.save();
  ctx.translate(x + 22, y + 44);
  ctx.scale(bump, bump);
  label(ctx, String(crew), 0, 0, { size: 46, font: 'display', color: CREAM, align: 'left' });
  ctx.restore();
  ctx.font = canvasFont('display', 46);
  const nw = ctx.measureText(String(crew)).width;
  label(ctx, `crew score · of ${s.maxCrew}`, x + 34 + nw, y + 46, { size: 20, color: PLATFORM.plum300, align: 'left' });
  const n = Math.max(1, s.turns);
  const gap = 4;
  const sw = Math.min(32, (w - 44 - gap * (n - 1)) / n);
  const hist = s.history;
  for (let i = 0; i < n; i++) {
    const sx = x + 22 + i * (sw + gap);
    const sy = y + 76;
    const p = i < hist.length && !(i === hist.length - 1 && s.phase === 'reveal' && !landed) ? hist[i] : null;
    ctx.beginPath();
    ctx.roundRect(sx, sy, sw, 30, 5);
    if (p == null) {
      ctx.strokeStyle = i === s.turn - 1 ? CREAM : 'rgba(255,246,234,.25)';
      ctx.lineWidth = i === s.turn - 1 ? 2.5 : 1.5;
      ctx.stroke();
      continue;
    }
    const g = ctx.createLinearGradient(0, sy, 0, sy + 30);
    g.addColorStop(0, p ? '#ffe7a0' : '#5c5257');
    g.addColorStop(1, p ? GOLD : '#3a3238');
    ctx.fillStyle = g;
    ctx.fill();
    if (sw >= 18) label(ctx, String(p), sx + sw / 2, sy + 17, { size: Math.min(20, sw * 0.7), font: 'display', color: p ? INK : CREAM });
  }
}

// ---- Players ------------------------------------------------------------------------------------

function playerStrip(ctx, s, players, t, { revealed, rt, gained, tabPos }) {
  const n = players.length;
  const gap = 12;
  const cw = Math.min(200, (1440 - gap * (n - 1)) / n);
  const x0 = 800 - (n * cw + (n - 1) * gap) / 2;
  const { y, h } = STRIP;
  players.forEach((p, i) => {
    const x = x0 + i * (cw + gap);
    const isDj = p.id === s.dj;
    const g = gained.get(p.id) ?? 0;
    const land = revealed && g ? rt - LAND_AT : -1;
    const dim = p.connected ? 0 : 0.6;
    slab(ctx, x, y, cw, h, 16, isDj ? p.color : 'rgba(18,10,24,.82)', { lip: 4, stroke: isDj ? INK : null, lw: 3 });
    const pose = !p.connected ? 'away' : land >= 0 ? 'cheer' : isDj && s.phase === 'clue' ? 'thinking' : 'idle';
    drawPawn(ctx, x + cw / 2, y + 104, Math.min(78, cw * 0.55), p, { t: t + i * 0.37, pose, plate: true, dim });
    const ink = isDj ? INK : CREAM;
    label(ctx, p.name, x + cw / 2, y + 132, { size: n > 8 ? 20 : 22, font: 'display', color: ink, maxW: cw - 14 });
    let note = '';
    if (isDj) note = land >= 0 ? `DJ +${g}` : s.phase === 'pick' ? 'DJ · picking' : s.phase === 'clue' ? 'DJ · thinking' : 'DJ';
    else if (land >= 0) note = `+${g}`;
    else if (s.phase === 'tune') note = s.locked.includes(p.id) ? 'locked in' : s.needles.some((q) => q.id === p.id) ? 'tuning' : 'listening';
    else if (s.phase === 'pick' || s.phase === 'clue') note = 'listening';
    if (n > 8 && note.startsWith('DJ · ')) note = 'DJ';
    label(ctx, note, x + cw / 2, y + 162, { size: 18, color: isDj ? INK : land >= 0 ? '#ffe7a0' : PLATFORM.plum300, maxW: cw - 10 });
    if (!isDj && s.phase === 'tune' && !s.locked.includes(p.id) && s.left <= 10 && s.needles.some((q) => q.id === p.id)) {
      // hazard ring: still tuning in the last ten seconds
      ctx.save();
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -t * 30;
      ctx.strokeStyle = '#ffe7a0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x - 3, y - 3, cw + 6, h + 6, 18);
      ctx.stroke();
      ctx.restore();
    }
    // score badge (ticks up when the points land)
    const shownScore = revealed && land < 0 && g ? p.score - g : p.score;
    const bump = land >= 0 && land < 0.3 ? 1 + 0.35 * Math.sin((land / 0.3) * Math.PI) : 1;
    const bx = x + cw - 24;
    const by = y + 24;
    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(bump, bump);
    ctx.fillStyle = CREAM;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    label(ctx, String(shownScore), 0, 2, { size: 22, font: 'display', color: INK });
    ctx.restore();

    // Points fly from the needle (or the speaker, for the DJ) down to the player.
    if (revealed && g && land < 0) {
      const from = isDj ? [800, 540] : tabPos.get(p.id);
      if (from) {
        const pop = clamp01((rt - 0.7) * 5);
        const q = clamp01((rt - 1.3) / 0.7);
        const e = ease(q);
        const fx = from[0] + (bx - from[0]) * e;
        const fy = from[1] - 30 + (by - from[1] + 30) * e - Math.sin(q * Math.PI) * 90;
        if (pop > 0) pointsBadge(ctx, fx, fy, `+${g}`, p.color, 0.6 + 0.4 * pop);
      }
    }
  });
}

function pointsBadge(ctx, x, y, str, color, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = CREAM;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-36, -24, 72, 48, 24);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(-31, -19, 62, 38, 19);
  ctx.stroke();
  label(ctx, str, 0, 2, { size: 30, font: 'display', color: INK });
  ctx.restore();
}

/** A small ink padlock chip by a locked pawn. */
function lockChip(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = INK;
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = CREAM;
  ctx.fillRect(x - 5, y - 2, 10, 7);
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y - 2, 3.5, Math.PI, 0);
  ctx.stroke();
  ctx.restore();
}

/** A cream pill tag with ink text, pointing up at (x, y - h / 2). */
function tag(ctx, str, x, y) {
  ctx.save();
  ctx.font = canvasFont('text', 20, 700);
  const w = ctx.measureText(str).width + 24;
  const bx = Math.max(CAB.x + 30, Math.min(CAB.x + CAB.w - 30 - w, x - w / 2));
  ctx.fillStyle = CREAM;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(bx, y - 15, w, 30, 10);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  label(ctx, str, bx + w / 2, y + 1, { size: 20, color: INK });
}

// ---- The radio --------------------------------------------------------------------------------

function radio(ctx, s, now, { warm, sinceReveal, revealed, rt, pts }) {
  const { x, y, w, h } = CAB;
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.beginPath();
  ctx.roundRect(x + 10, y + 16, w, h, 34);
  ctx.fill();
  drawWood(ctx, x, y, w, h, 34, 17);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 34);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,231,160,.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x + 16, y + 14, w - 32, h - 28, 22);
  ctx.stroke();

  // Speakers at both ends; they breathe when the clue lands and when a good signal plays.
  const pulse = revealed && pts > 0 ? 0.5 + 0.5 * Math.sin(now / 90) : now - clueAt < 1200 && s.clue ? 0.5 + 0.5 * Math.sin(now / 70) : 0;
  drawGrille(ctx, x + 34, GY0 - 6, 100, GY1 - GY0 + 12, pulse * 0.8);
  drawGrille(ctx, x + w - 134, GY0 - 6, 100, GY1 - GY0 + 12, pulse * 0.8);

  // The glass: dim while the radio warms up, flickering in the static, bright at the reveal.
  const inStatic = s.phase === 'reveal' && !revealed;
  const glow = s.phase === 'pick' ? 0.15 + 0.45 * warm : inStatic ? 0.3 + Math.random() * 0.4 : revealed ? 0.85 + 0.15 * Math.sin(now / 120) : 0.6 + 0.05 * Math.sin(now / 700);
  drawGlass(ctx, BX0 - 26, GY0, BX1 - BX0 + 52, GY1 - GY0, xOf, { glow });

  // Reveal: static, then the gold zones sweep open from the station.
  if (s.phase === 'reveal' && s.station != null) {
    if (!revealed) staticOver(ctx, now);
    else {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(BX0 - 26, GY0, BX1 - BX0 + 52, GY1 - GY0, 12);
      ctx.clip();
      const away = s.crowd != null ? (s.crowd >= s.station ? -1 : 1) : null;
      drawZones(ctx, xOf, s.station, GY0 + 3, GY1 - GY0 - 6, s.zones, { open: ease(clamp01(rt / 0.6)), away, layer: 'fill' });
      ctx.restore();
    }
  } else if (s.phase === 'pick') staticOver(ctx, now, 0.3 * (1 - warm) + 0.08);

  // Under the glass: the two ideas at the ends, the magic eye and the tuning knob in the middle.
  const [left, right] = s.card ?? ['', ''];
  if (s.card) {
    endLabel(ctx, `◀ ${left}`, x + 40, 566, 430, 'left');
    endLabel(ctx, `${right} ▶`, x + w - 40, 566, 430, 'right');
  }
  let eyeOpen = 0.7 + 0.08 * Math.sin(now / 300);
  if (s.phase === 'pick') eyeOpen = 1 - warm * 0.3;
  if (inStatic) eyeOpen = 0.4 + Math.random() * 0.6;
  if (revealed) eyeOpen = 0.7 + (1 - pts / 4 - 0.7) * ease(clamp01(rt / 0.8));
  drawMagicEye(ctx, 730, 568, 30, eyeOpen, 0.35 + 0.65 * (s.phase === 'pick' ? warm : 1));
  const jiggle = inStatic ? (Math.random() - 0.5) * 0.3 : 0;
  drawKnob(ctx, 870, 568, 40, ((s.crowd != null ? shown : 50) / 100) * Math.PI * 3 - Math.PI * 1.5 + jiggle);

  // Notes (good reception) or sparks (none) pour out of both speakers once, kept inside the radio.
  if (revealed && emitted !== revealSeq) {
    emitted = revealSeq;
    const count = pts ? pts * 5 : 14;
    for (let i = 0; i < count; i++) {
      const sx = i % 2 ? x + 84 : x + w - 84;
      notes.push({
        x: sx + (Math.random() - 0.5) * 80,
        y: GY1 - 10 - Math.random() * 40,
        vx: (Math.random() - 0.5) * 1.6,
        vy: -(0.8 + Math.random() * 1.2),
        at: now + i * (pts ? 90 : 40),
        life: 1500 + Math.random() * 900,
        color: pts ? (i % 3 ? '#ffe7a0' : CREAM) : '#c9ced8',
        kind: pts ? 'note' : 'spark',
        size: 22 + Math.random() * 14,
      });
    }
  }
}

/** One end of the band: "◀ Bland" or "Spicy ▶", in up to two lines. */
function endLabel(ctx, str, x, y, maxW, align) {
  let size = 44;
  let lines;
  for (;;) {
    ctx.font = canvasFont('display', size);
    const words = String(str).split(' ');
    lines = [];
    let line = '';
    for (const wd of words) {
      const tt = line ? `${line} ${wd}` : wd;
      if (ctx.measureText(tt).width > maxW && line) {
        lines.push(line);
        line = wd;
      } else line = tt;
    }
    lines.push(line);
    if ((lines.length <= 2 && lines.every((l) => ctx.measureText(l).width <= maxW)) || size <= 22) break;
    size -= 2;
  }
  lines = lines.slice(0, 2);
  const lh = size + 4;
  lines.forEach((l, i) => label(ctx, l, x, y + (i - (lines.length - 1) / 2) * lh, { size, font: 'display', color: CREAM, align, maxW, stroke: INK, lw: 5 }));
}

function staticOver(ctx, now, alpha = 0.9) {
  if (!speckle) {
    speckle = document.createElement('canvas');
    speckle.width = 640;
    speckle.height = 70;
  }
  const g = speckle.getContext('2d');
  const img = g.createImageData(speckle.width, speckle.height);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = v;
    img.data[i + 1] = v * 0.92;
    img.data[i + 2] = v * 0.78;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  ctx.save();
  ctx.globalAlpha = alpha * (0.75 + 0.25 * Math.sin(now / 50));
  ctx.imageSmoothingEnabled = false;
  ctx.beginPath();
  ctx.roundRect(BX0 - 26, GY0, BX1 - BX0 + 52, GY1 - GY0, 12);
  ctx.clip();
  ctx.drawImage(speckle, BX0 - 26, GY0, BX1 - BX0 + 52, GY1 - GY0);
  ctx.restore();
}

function drawNotes(ctx, now) {
  notes = notes.filter((n) => now - n.at < n.life);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(CAB.x, CAB.y, CAB.w, CAB.h, 34);
  ctx.clip();
  for (const n of notes) {
    const age = now - n.at;
    if (age < 0) continue;
    const q = age / 16.7;
    const x = n.x + n.vx * q + Math.sin(q / 8) * 10;
    const y = n.y + n.vy * q;
    ctx.globalAlpha = clamp01(1 - age / n.life) * clamp01(age / 150);
    if (n.kind === 'note') drawNote(ctx, x, y, n.size, n.color, n.size > 30);
    else {
      ctx.strokeStyle = n.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 8, y - 8);
      ctx.lineTo(x + 2, y - 12);
      ctx.lineTo(x + 10, y - 22);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** The studio wall: deep indigo with rows of acoustic foam wedges. */
function background(W, H) {
  if (bgCache) return bgCache;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#1c1748';
  g.fillRect(0, 0, W, H);
  const s = 50;
  for (let y = 0; y < H; y += s) {
    for (let x = 0; x < W; x += s) {
      const flip = ((x + y) / s) % 2;
      g.fillStyle = flip ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.16)';
      g.beginPath();
      if (flip) {
        g.moveTo(x, y);
        g.lineTo(x + s, y);
        g.lineTo(x + s / 2, y + s / 2);
      } else {
        g.moveTo(x, y);
        g.lineTo(x, y + s);
        g.lineTo(x + s / 2, y + s / 2);
      }
      g.closePath();
      g.fill();
    }
  }
  const lamp = g.createRadialGradient(800, 420, 80, 800, 420, 950);
  lamp.addColorStop(0, 'rgba(255,231,160,.10)');
  lamp.addColorStop(1, 'rgba(8,4,20,.6)');
  g.fillStyle = lamp;
  g.fillRect(0, 0, W, H);
  bgCache = c;
  return c;
}

// ---- How-to-play pictures (the steps are in server/games/tunein.js) ---------------------
// box = { x, y, w, h } on the TV; t = seconds into the step.
const RULE_ZONES = [{ within: 3, pts: 4 }, { within: 8, pts: 3 }, { within: 13, pts: 2 }];
const RULE_CAST = [withSeat({ seat: 0, name: 'Mira' }), withSeat({ seat: 1, name: 'Theo' }), withSeat({ seat: 6, name: 'Bix' })];

function drawRules(ctx, art, t, box, now) {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const w = box.w - 120;
  const x0 = cx - w / 2;
  const at = (v) => x0 + (w * v) / 100;
  const y0 = cy - 20;
  const y1 = cy + 70;
  const STATION = 62;
  ctx.save();
  drawWood(ctx, x0 - 40, y0 - 30, w + 80, y1 - y0 + 150, 24, 4);
  drawGlass(ctx, x0 - 10, y0, w + 20, y1 - y0, at, { glow: 0.7 });
  endLabel(ctx, '◀ Bland', x0, y1 + 56, 300, 'left');
  endLabel(ctx, 'Spicy ▶', x0 + w, y1 + 56, 300, 'right');
  const zones = (open = 1) => drawZones(ctx, at, STATION, y0 + 3, y1 - y0 - 6, RULE_ZONES, { open, scale: 0.8 });

  if (art === 'band') {
    // The station and its zones, which only the DJ gets to see.
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(now / 300);
    zones();
    ctx.globalAlpha = 1;
    label(ctx, 'Only the DJ sees this', at(STATION), y0 - 50, { size: 28, font: 'display', color: CREAM, stroke: INK, lw: 6 });
  } else if (art === 'clue') {
    const p = RULE_CAST[2];
    slab(ctx, cx - 300, y0 - 150, 600, 100, 16, CREAM, { lip: 5, stroke: INK, lw: 3 });
    drawPawn(ctx, cx - 240, y0 - 62, 70, p, { t: now / 1000, pose: 'thinking', plate: true });
    const shownChars = Math.max(0, Math.floor((t - 0.4) / 0.08));
    label(ctx, '“Salsa”'.slice(0, shownChars), cx - 180, y0 - 98, { size: 50, font: 'display', color: INK, align: 'left' });
    drawMic(ctx, cx + 230, y0 - 92, 60, p.color);
  } else if (art === 'needles') {
    const ms = [40 + 22 * Math.sin(t * 1.3), 75 + 10 * Math.sin(t * 1.7 + 1), 58 + 18 * Math.sin(t * 1.1 + 2)];
    ms.forEach((v, i) => {
      const yy = y0 - 12 - i * 48;
      ctx.strokeStyle = RULE_CAST[i].color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(at(v), yy);
      ctx.lineTo(at(v), y1);
      ctx.stroke();
      drawPawn(ctx, at(v), yy, 40, RULE_CAST[i], { t: now / 1000 + i, shadow: false });
    });
    const avg = ms.reduce((a, m) => a + m, 0) / ms.length;
    drawNeedle(ctx, at(avg), y0, y1 - y0, { width: 7 });
    tag(ctx, 'Crowd = the average', at(avg), y1 + 46);
  } else if (art === 'score') {
    const slide = Math.min(1, t / 1.4);
    const v = 30 + (58.5 - 30) * (1 - (1 - slide) ** 3);
    if (t > 1.6) zones(ease(clamp01((t - 1.6) / 0.6)));
    drawNeedle(ctx, at(v), y0, y1 - y0, { width: 7 });
    if (t > 2.1) {
      label(ctx, 'Clear! +3', at(v), y0 - 46, { size: 40, font: 'display', color: CREAM, stroke: INK, lw: 6 });
      for (let i = 0; i < 4; i++) {
        const q = ((t - 2.1) * 0.6 + i * 0.25) % 1;
        ctx.globalAlpha = 1 - q;
        drawNote(ctx, cx - 120 + i * 80, y1 + 90 - q * 120, 30, '#ffe7a0', i % 2 === 0);
      }
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

