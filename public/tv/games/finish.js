// Let Me Finish TV: the category card along the top, whoever has the last word huge in the middle
// (their pawn and name, popping in on every tap), and everyone's score along the bottom. The buzzer
// is a surprise, so nothing on screen counts down while a round is live; a stopwatch just ticks
// faster the longer it runs. Rules are in server/games/finish.js.

import { CREAM, INK, PLATFORM, SEMANTIC, rgba } from '../../kit/palette.js';
import { drawPawn } from '../../kit/pawn.js';
import { label, slab, ringArc, ease, seg, shake, punch, burst, floatText, confetti, TAU } from '../../kit/fx.js';
import { seated, pawnRow } from './look.js';

const W = 1600;
const H = 900;
const MID = 470; // centre of the stage area

let lastHolder = null;
let holderAt = 0;
let phaseSeq = -1;
let phaseAt = 0;
let lastCount = -1;
let nextTickAt = 0;

export default {
  onSnapshot(prev, s, audio) {
    const { cue, sfx, say } = audio;
    const nameOf = (id) => s.players.find((p) => p.id === id)?.name ?? 'Someone';
    const entered = !prev || prev.seq !== s.seq;
    const now = performance.now() / 1000;
    if (entered) {
      switch (s.phase) {
        case 'ready':
          cue('card');
          say(`${s.cat.name}. Starting with ${s.cat.letter}.`, { interrupt: true, rate: 1.05 });
          break;
        case 'live':
          cue('countdown', 0);
          nextTickAt = now + 0.6;
          break;
        case 'challenge':
          sfx.buzz();
          cue('slam');
          break;
        case 'vote':
          cue('chime');
          say(`Challenge! Does ${nameOf(s.holder)}'s word count?`, { interrupt: true, rate: 1.1 });
          break;
        case 'point': {
          const v = s.verdict;
          if (v?.overturned) cue('fail');
          if (v?.winner) {
            cue('coin');
            say(`Point to ${nameOf(v.winner)}!`, { delay: v.overturned ? 0.5 : 0.1 });
          } else if (!v?.overturned) cue('fail');
          break;
        }
      }
    }
    if (s.phase === 'ready') {
      const n = countdownNumber(s.since);
      if (n !== lastCount && n > 0) cue('countdown', n);
      lastCount = n;
    }
    if (s.phase === 'live') {
      if (prev && prev.phase === 'live' && s.taps > prev.taps) cue('pop');
      // A ticking clock that speeds up with time gone, never with time left (that's the secret).
      if (now >= nextTickAt) {
        cue('tick');
        nextTickAt = now + Math.max(0.22, 0.6 - s.since * 0.009);
      }
    }
    if ((s.phase === 'challenge' || s.phase === 'vote') && prev && s.left !== prev.left && s.left <= 3 && s.left > 0) cue('tick');
  },

  draw(ctx, { cur: s, now }) {
    const t = now / 1000;
    if (s.seq !== phaseSeq) {
      phaseSeq = s.seq;
      phaseAt = t;
    }
    if (s.holder !== lastHolder) {
      lastHolder = s.holder;
      holderAt = t;
    }
    const pt = t - phaseAt;
    const players = s.players.map(seated);
    const byId = new Map(players.map((p) => [p.id, p]));
    const holder = byId.get(s.holder);

    ctx.save();
    if (s.phase === 'challenge') {
      const [dx, dy] = shake(t, phaseAt, 0.5, 16);
      ctx.translate(dx, dy);
    }
    backdrop(ctx, s.phase === 'live' || s.phase === 'challenge' ? holder : null, t);
    if (s.cat) categoryCard(ctx, s, t);
    if (s.phase === 'live') stopwatch(ctx, 1380, 110, s.since, t);

    if (s.phase === 'ready') drawReady(ctx, s, pt);
    else if (s.phase === 'live') drawLive(ctx, s, holder, byId.get(s.prev), t);
    else if (s.phase === 'challenge') drawChallenge(ctx, s, holder, t, pt);
    else if (s.phase === 'vote') drawVote(ctx, s, holder, byId.get(s.challenger), t);
    else if (s.phase === 'point') drawPoint(ctx, s, byId, t, pt);

    const winner = s.phase === 'point' ? s.verdict?.winner : null;
    pawnRow(ctx, s.players, t, (p) => ({
      score: `${p.score}/${s.target}`,
      ring: p.id === s.holder && (s.phase === 'live' || s.phase === 'challenge') ? p.color : null,
      pose: p.id === winner ? 'cheer' : p.id === s.holder && s.phase === 'live' ? 'hop' : 'idle',
    }));
    ctx.restore();
  },
};

/** 3, 2, 1 during the last three seconds of the 4-second ready phase (0 before and after). */
function countdownNumber(since) {
  const left = 4 - since;
  return left > 3 || left <= 0 ? 0 : Math.ceil(left);
}

function backdrop(c, p, t) {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, PLATFORM.plum800);
  g.addColorStop(1, PLATFORM.plum950);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // A soft glow in the holder's colour behind the middle of the stage.
  if (p) {
    const r = c.createRadialGradient(W / 2, MID, 40, W / 2, MID, 620);
    r.addColorStop(0, rgba(p.color, 0.34 + 0.05 * Math.sin(t * 5)));
    r.addColorStop(1, rgba(p.color, 0));
    c.fillStyle = r;
    c.fillRect(0, 0, W, H);
  }
  // The stage floor the pawns stand on.
  c.fillStyle = 'rgba(0,0,0,.28)';
  c.fillRect(0, 790, W, H - 790);
}

function categoryCard(c, s, t) {
  const x = 140;
  const y = 52;
  const w = 1120;
  const h = 128;
  slab(c, x, y, w, h, 24, CREAM, { lip: 7, stroke: INK, lw: 4 });
  // The letter tile.
  const k = s.phase === 'ready' ? ease.back(seg(t - phaseAt, 0.1, 0.5)) : 1;
  c.save();
  c.translate(x + 74, y + h / 2);
  c.scale(k, k);
  slab(c, -54, -54, 108, 108, 20, INK, { lip: 5, cast: false });
  label(c, s.cat.letter, 0, 4, { size: 84, font: 'display', color: CREAM });
  c.restore();
  label(c, s.cat.name, x + 160, y + 52, { size: 46, font: 'display', color: INK, align: 'left', maxW: w - 190 });
  label(c, `Starts with ${s.cat.letter}  ·  Round ${s.round}  ·  first to ${s.target}`, x + 162, y + 98, { size: 24, color: rgba(INK, 0.7), align: 'left', maxW: w - 190 });
}

/** A stopwatch whose hand spins faster the longer the round runs (it shows nothing about the end). */
function stopwatch(c, x, y, since, t) {
  const r = 52;
  const wob = Math.sin(t * (6 + since * 0.4)) * Math.min(0.12, since * 0.004);
  c.save();
  c.translate(x, y + 10);
  c.rotate(wob);
  c.fillStyle = INK;
  c.fillRect(-12, -r - 22, 24, 16);
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.fillStyle = CREAM;
  c.fill();
  c.lineWidth = 7;
  c.strokeStyle = INK;
  c.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    c.beginPath();
    c.moveTo(Math.sin(a) * r * 0.72, -Math.cos(a) * r * 0.72);
    c.lineTo(Math.sin(a) * r * 0.86, -Math.cos(a) * r * 0.86);
    c.lineWidth = 4;
    c.stroke();
  }
  const a = since * (1.5 + since * 0.08);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(Math.sin(a) * r * 0.7, -Math.cos(a) * r * 0.7);
  c.lineWidth = 6;
  c.lineCap = 'round';
  c.strokeStyle = SEMANTIC.danger.ember;
  c.stroke();
  c.beginPath();
  c.arc(0, 0, 7, 0, TAU);
  c.fillStyle = INK;
  c.fill();
  c.restore();
}

function drawReady(c, s, pt) {
  const n = countdownNumber(s.since);
  if (!n) {
    label(c, 'Get ready to shout!', W / 2, MID, { size: 72, font: 'display', color: CREAM, stroke: INK, lw: 10 });
    return;
  }
  const q = s.since % 1;
  const k = 1 + 0.5 * (1 - ease.out(Math.min(1, q * 2.5)));
  c.save();
  c.translate(W / 2, MID);
  c.scale(k, k);
  label(c, String(n), 0, 0, { size: 220, font: 'display', color: CREAM, stroke: INK, lw: 14 });
  c.restore();
  label(c, 'Shout a word, then tap', W / 2, MID + 170, { size: 34, color: 'rgba(255,246,234,.8)' });
}

function drawLive(c, s, holder, prev, t) {
  if (!holder) {
    const k = 1 + 0.04 * Math.sin(t * 6);
    c.save();
    c.translate(W / 2, MID);
    c.scale(k, k);
    label(c, 'Who\u2019s first?', 0, 0, { size: 110, font: 'display', color: CREAM, stroke: INK, lw: 12 });
    c.restore();
    label(c, 'Shout a word that fits, then tap your phone', W / 2, MID + 110, { size: 32, color: 'rgba(255,246,234,.8)' });
    return;
  }
  const since = t - holderAt;
  const k = punch(t, holderAt, 0.18, 0.3);
  const slide = (1 - ease.out(seg(since, 0, 0.18))) * 120;
  c.save();
  c.translate(W / 2 + slide, MID);
  c.scale(k, k);
  drawPawn(c, -380, 150, 250, holder, { t, pose: 'cheer', shadow: false });
  label(c, holder.name, -210, -30, { size: 130, font: 'display', color: holder.color, stroke: INK, lw: 14, align: 'left', maxW: 760 });
  label(c, 'has the last word', -206, 70, { size: 44, color: CREAM, align: 'left' });
  c.restore();
  burst(c, t, holderAt, W / 2 - 380, MID + 20, { n: 18, colors: [holder.color, CREAM], speed: [200, 480], life: [0.3, 0.6], size: [5, 10], grav: 300, seed: s.taps });
  // The moment everyone's buttons rest after a tap, as a bar that drains under the name.
  if (s.locked) {
    const q = Math.max(0, 1 - since / 0.6);
    slab(c, W / 2 - 4, MID + 120, 440, 14, 7, 'rgba(255,246,234,.18)', { lip: 0, cast: false });
    slab(c, W / 2 - 4, MID + 120, 440 * q, 14, 7, CREAM, { lip: 0, cast: false });
  }
  if (prev) label(c, `took it from ${prev.name}`, W / 2 - 4, MID + 168, { size: 26, color: 'rgba(255,246,234,.6)', align: 'left' });
}

function drawChallenge(c, s, holder, t, pt) {
  // BZZZT! slams in, then the holder and the challenge window.
  const k = ease.back(seg(pt, 0, 0.25));
  c.save();
  c.translate(W / 2, MID - 60);
  c.rotate(-0.06);
  c.scale(k, k);
  slab(c, -330, -80, 660, 160, 30, SEMANTIC.danger.base, { lip: 8, stroke: CREAM, lw: 6 });
  label(c, 'BZZZT!', 0, 6, { size: 120, font: 'display', color: CREAM, stroke: INK, lw: 10 });
  c.restore();
  if (!holder) return;
  label(c, `${holder.name} has the last word`, W / 2, MID + 90, { size: 54, font: 'display', color: holder.color, stroke: INK, lw: 10, maxW: 1200 });
  const cx = W / 2;
  const cy = MID + 190;
  slab(c, cx - 300, cy - 36, 600, 72, 36, 'rgba(22,16,26,.86)', { lip: 0, cast: false });
  label(c, 'Bad word? Tap Challenge!', cx - 40, cy + 2, { size: 30, color: CREAM });
  c.beginPath();
  c.arc(cx + 240, cy, 26, 0, TAU);
  c.fillStyle = CREAM;
  c.fill();
  ringArc(c, cx + 240, cy, 26, Math.max(0, s.left) / (s.limit || 1), INK, { lw: 5, track: 'rgba(0,0,0,.18)' });
  label(c, String(s.left), cx + 240, cy + 2, { size: 24, font: 'display', color: INK });
}

function drawVote(c, s, holder, challenger, t) {
  label(c, 'Challenge!', W / 2, MID - 150, { size: 96, font: 'display', color: CREAM, stroke: INK, lw: 12 });
  if (holder) label(c, `Does ${holder.name}\u2019s word count?`, W / 2, MID - 60, { size: 44, color: CREAM, maxW: 1200 });
  if (challenger) label(c, `${challenger.name} says no`, W / 2, MID - 10, { size: 28, color: 'rgba(255,246,234,.7)' });
  // The kit's vote tiles: yes is a cream round tile with a tick, no an ink square one with a cross.
  const { yes, no } = SEMANTIC.vote;
  const bars = [
    { label: 'It counts', n: s.votes.yes, v: yes, r: 55 },
    { label: 'Doesn\u2019t count', n: s.votes.no, v: no, r: 12 },
  ];
  bars.forEach((b, i) => {
    const x = W / 2 - 430 + i * 460;
    const y = MID + 50;
    slab(c, x, y, 400, 110, b.r, b.v.bg, { lip: 5, stroke: b.v.bg === INK ? CREAM : INK, lw: 4 });
    label(c, b.v.glyph, x + 50, y + 57, { size: 52, color: b.v.ink });
    label(c, b.label, x + 90, y + 55, { size: 34, font: 'display', color: b.v.ink, align: 'left', maxW: 220 });
    label(c, String(b.n), x + 370, y + 57, { size: 60, font: 'display', color: b.v.ink, align: 'right' });
  });
  label(c, `${s.votes.yes + s.votes.no} of ${s.votes.of} voted  ·  ${s.left}s`, W / 2, MID + 210, { size: 26, color: 'rgba(255,246,234,.7)' });
}

function drawPoint(c, s, byId, t, pt) {
  const v = s.verdict;
  const winner = byId.get(v?.winner);
  if (v?.overturned) label(c, `${byId.get(v.holder)?.name ?? 'That'}\u2019s word didn\u2019t count`, W / 2, MID - 150, { size: 38, color: 'rgba(255,246,234,.8)', maxW: 1200 });
  if (!winner) {
    label(c, 'Nobody scores', W / 2, MID, { size: 100, font: 'display', color: CREAM, stroke: INK, lw: 12 });
    if (!v?.holder) label(c, 'Nobody tapped in time', W / 2, MID + 90, { size: 32, color: 'rgba(255,246,234,.75)' });
    return;
  }
  const k = ease.back(seg(pt, 0, 0.35));
  c.save();
  c.translate(W / 2, MID);
  c.scale(k, k);
  drawPawn(c, -330, 150, 230, winner, { t, pose: 'cheer', shadow: false });
  label(c, `Point to`, -170, -50, { size: 44, color: CREAM, align: 'left' });
  label(c, winner.name, -172, 30, { size: 120, font: 'display', color: winner.color, stroke: INK, lw: 14, align: 'left', maxW: 700 });
  c.restore();
  floatText(c, t, phaseAt + 0.3, W / 2 - 330, MID - 130, '+1', { size: 70 });
  confetti(c, W, t, phaseAt, [winner.color, CREAM], { n: 70, dur: 2.5 });
}
