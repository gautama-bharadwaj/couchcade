// Open Mic TV: a basement comedy club. Brick wall, velvet curtains, a marquee sign with chasing
// bulbs for the prompt, and the two answers on index cue cards under a spotlight. All the drawn
// pieces are in public/art/openmic.js; the rules live in server/games/openmic.js.
//
// The show: while people write, the mic waits in the spotlight and each player's stool shows a
// pencil or a tick. For each duel the prompt lights up, the two cards slide in one after the
// other (the narrator reads them), the room votes, then the vote chips fly onto the cards, the
// writers' names drop in, the winner glows and the points float up. Mic Drop and Echo get stamps.

import { text } from './util.js';
import {
  CREAM, GOLD, INK, LETTERS, LETTER_COLORS, SANS, SERIF, VELVET,
  boxText, drawBrickWall, drawCheck, drawCueCard, drawCurtain, drawMarquee, drawMic, drawPencil, drawSpotlight, drawStage, drawStamp, drawToken, roundRect,
} from '../../art/openmic.js';
import { phone, button, seg, lerp, label } from './rules/kit.js';

const W = 1600;
const H = 900;
const STAGE_Y = 742;
const TILE_Y = 790;
const CARD = { w: 560, h: 250, y: 478, xs: [470, 1130] };
const SHOW_B = 2.6; // seconds into a duel before the second card arrives

let bgCache = null;
let lastNow = 0;
let phaseKey = '';
let phaseAt = 0;
let floats = []; // rising "+300"s: { x, y, text, color, at }
let floatedFor = '';

const clamp01 = (q) => Math.max(0, Math.min(1, q));
const easeOut = (q) => 1 - (1 - clamp01(q)) ** 3;
const easeBack = (q) => {
  const c = 1.7;
  const x = clamp01(q) - 1;
  return 1 + (c + 1) * x ** 3 + c * x ** 2;
};

export default {
  drawRules,

  onSnapshot(prev, s, audio) {
    const { sfx, say, pick } = audio;
    const nameOf = (id) => s.players.find((p) => p.id === id)?.name ?? 'Someone';
    const entered = !prev || prev.seq !== s.seq;
    if (!entered) {
      if ((s.phase === 'vote' || s.phase === 'finalVote' || s.phase === 'write' || s.phase === 'finalWrite') && s.left !== prev.left && s.left <= 5 && s.left > 0) sfx.tick();
      if (s.voted.length > prev.voted.length || s.done.length > prev.done.length) sfx.click();
      return;
    }
    switch (s.phase) {
      case 'write':
        sfx.chime();
        say(s.round === 1 ? 'Welcome to Open Mic! Check your phones and write something funny.' : 'Round two. Everything is worth double now. Back to your phones!', { delay: 0.3 });
        break;
      case 'finalWrite':
        sfx.fanfare();
        say(`The encore! Everyone answers the same prompt: ${s.final.prompt}`, { delay: 0.6, interrupt: true });
        break;
      case 'show': {
        const d = s.duel;
        sfx.jingle();
        const [a, b] = d.answers;
        if (a && b && d.noVote) say(`${d.prompt}. Oh no.`, { delay: 0.2, interrupt: true });
        else if (a && b) say(`${d.prompt}. ${a.text}. Or. ${b.text}.`, { delay: 0.2, interrupt: true });
        else if (a || b) say(`${d.prompt}. ${(a ?? b).text}. And, the other one is blank.`, { delay: 0.2, interrupt: true });
        else say(`${d.prompt}. Nobody answered this one.`, { delay: 0.2, interrupt: true });
        break;
      }
      case 'vote':
        sfx.ding();
        break;
      case 'reveal': {
        const d = s.duel;
        const r = d.result;
        if (!r) break;
        sfx.drumroll(0.8);
        setTimeout(() => {
          if (r.type === 'echo') {
            sfx.sadTrombone();
            say(`Echo! ${nameOf(d.by[0])} and ${nameOf(d.by[1])} wrote the same thing. No points.`, { interrupt: true });
          } else if (r.type === 'crickets') {
            sfx.sadTrombone();
            say('Crickets.', { interrupt: true });
          } else if (r.type === 'forfeit') {
            sfx.ding();
            say(`${nameOf(d.by[r.winner])} wins that one by forfeit.`, { interrupt: true });
          } else if (r.micDrop) {
            sfx.fanfare();
            say(pick([`Mic drop! ${nameOf(d.by[r.winner])} takes every vote!`, `Every single vote! Mic drop for ${nameOf(d.by[r.winner])}!`]), { interrupt: true });
          } else if (r.winner == null) {
            sfx.thud(0.4);
            say(`A tie between ${nameOf(d.by[0])} and ${nameOf(d.by[1])}.`, { interrupt: true });
          } else {
            sfx.jingle();
            const n = r.votes[r.winner].length;
            say(`${nameOf(d.by[r.winner])} wins it with ${n} vote${n === 1 ? '' : 's'}, over ${nameOf(d.by[1 - r.winner])}.`, { interrupt: true });
          }
        }, 900);
        break;
      }
      case 'scores': {
        const top = [...s.players].sort((a, b) => b.score - a.score)[0];
        sfx.chime();
        say(s.round === 1 ? `End of round one. ${top.name} is in the lead.` : `End of round two. ${top.name} leads going into the encore.`, { delay: 0.3 });
        break;
      }
      case 'finalVote': {
        sfx.jingle();
        const list = s.final.answers.map((a, i) => `${LETTERS[i]}: ${a.text}.`).join(' ');
        say(`Here's what you wrote. ${list} Vote for your favorite!`, { delay: 0.3, interrupt: true });
        break;
      }
      case 'finalReveal': {
        const rows = s.final.result ?? [];
        const top = rows.filter((r) => r.top);
        sfx.drumroll(1);
        setTimeout(() => {
          sfx.fanfare();
          if (!top.length) say('Nobody voted. Tough crowd!', { interrupt: true });
          else if (top.some((r) => r.micDrop)) say(`Mic drop! ${nameOf(top[0].id)} gets every vote and wins the encore!`, { interrupt: true });
          else say(`The encore goes to ${top.map((r) => nameOf(r.id)).join(' and ')}!`, { interrupt: true });
        }, 1100);
        break;
      }
    }
  },

  draw(ctx, { cur: s, now }) {
    const dt = Math.min(0.1, (now - (lastNow || now)) / 1000);
    lastNow = now;
    const key = `${s.round}:${s.seq}`;
    if (key !== phaseKey) {
      phaseKey = key;
      phaseAt = now;
    }
    const t = (now - phaseAt) / 1000;
    ctx.drawImage(background(), 0, 0, W, H);

    if (s.phase === 'write' || s.phase === 'finalWrite') drawWriting(ctx, s, t, now);
    else if (s.phase === 'scores') drawScores(ctx, s, t, now);
    else if (s.phase === 'finalVote' || s.phase === 'finalReveal') drawFinal(ctx, s, t, now);
    else if (s.duel) drawDuel(ctx, s, t, now);

    header(ctx, s, now);
    playerStrip(ctx, s, t);
    drawFloats(ctx, s, now, dt);
  },
};

// ---- Pieces -------------------------------------------------------------------------

function background() {
  if (bgCache) return bgCache;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  drawBrickWall(g, W, H, 11);
  drawStage(g, STAGE_Y, W, H - STAGE_Y);
  drawCurtain(g, 0, 150, STAGE_Y + 6, -1);
  drawCurtain(g, W - 150, 150, STAGE_Y + 6, 1);
  // A scalloped valance along the top.
  g.fillStyle = VELVET;
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(W, 0);
  g.lineTo(W, 26);
  for (let x = W; x > 0; x -= 80) g.quadraticCurveTo(x - 40, 58, x - 80, 26);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = GOLD;
  for (let x = 40; x < W; x += 80) {
    g.beginPath();
    g.arc(x, 44, 5, 0, Math.PI * 2);
    g.fill();
  }
  bgCache = c;
  return c;
}

function serif(ctx, str, x, y, size, color, align = 'left') {
  ctx.font = `900 ${size}px ${SERIF}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function header(ctx, s, now) {
  drawMic(ctx, 108, 104, 46, { tilt: -0.35, color: GOLD });
  serif(ctx, 'OPEN MIC', 140, 118, 42, GOLD);
  const sub = s.round === s.rounds ? 'The Encore · x3' : s.round === 2 ? 'Round 2 · double points' : 'Round 1';
  text(ctx, sub, 142, 150, { size: 22, weight: 800, align: 'left', color: '#e9c9a3' });
  if (s.duel && ['show', 'vote', 'reveal'].includes(s.phase)) text(ctx, `Prompt ${s.duel.n} of ${s.duel.of}`, 1500, 108, { size: 22, weight: 800, align: 'right', color: '#e9c9a3' });
  const timed = ['write', 'finalWrite', 'vote', 'finalVote'].includes(s.phase);
  if (timed && s.limit) timerRing(ctx, 1480, 152, 26, s.left, s.limit, now);
}

function timerRing(ctx, x, y, r, left, total, now) {
  const low = left <= 5;
  ctx.save();
  ctx.fillStyle = 'rgba(20,8,6,.8)';
  ctx.beginPath();
  ctx.arc(x, y, r + 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.15)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = low ? '#ff5a5f' : GOLD;
  ctx.beginPath();
  ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, left / total));
  ctx.stroke();
  const pulse = low ? 1 + 0.12 * Math.sin(now / 90) : 1;
  text(ctx, String(left), x, y + 8 * pulse, { size: Math.round(22 * pulse), weight: 900, color: low ? '#ff8a8d' : '#fff3d6' });
  ctx.restore();
}

/** The marquee with text on it. */
function marquee(ctx, str, x, y, w, h, now, { size = 52, lit = 1 } = {}) {
  drawMarquee(ctx, x, y, w, h, now / 1000, { lit });
  ctx.save();
  ctx.shadowColor = 'rgba(255,200,120,.45)';
  ctx.shadowBlur = 16;
  boxText(ctx, str, x + w / 2, y + h / 2 + 2, w - 110, h - 60, { maxSize: size, minSize: 24, color: CREAM, font: SERIF, weight: 900, maxLines: 3 });
  ctx.restore();
}

function drawWriting(ctx, s, t, now) {
  const final = s.phase === 'finalWrite';
  if (final) {
    text(ctx, 'EVERYONE ANSWERS', W / 2, 196, { size: 26, weight: 900, color: GOLD });
    marquee(ctx, s.final.prompt, 250, 214, 1100, 200, now, { size: 56 });
  } else {
    marquee(ctx, s.round === 1 ? 'Write your punchlines!' : 'Round 2: double the laughs!', 300, 190, 1000, 170, now, { size: 64 });
  }
  // The mic waits in the spotlight.
  const breathe = Math.sin(now / 700) * 0.02;
  drawSpotlight(ctx, W / 2, 60, STAGE_Y + 8, 520, 0.9);
  drawMic(ctx, W / 2, 530, 70, { stand: 212, tilt: breathe });
  const done = s.done.length;
  const lines = final ? 'Triple points! Answers stay secret until the vote.' : 'Two prompts each, on your phone. No names until the votes are in.';
  text(ctx, lines, W / 2, final ? 452 : 404, { size: 28, weight: 700, color: '#f3dfc4' });
  text(ctx, `${done} of ${s.players.length} done`, W / 2, final ? 490 : 446, { size: 26, weight: 900, color: GOLD });
}

function drawDuel(ctx, s, t, now) {
  const d = s.duel;
  const reveal = s.phase === 'reveal';
  const r = d.result;
  marquee(ctx, d.prompt, 300, 168, 1000, 180, now, { size: 52 });
  drawSpotlight(ctx, CARD.xs[0], 60, STAGE_Y, 640, 0.55);
  drawSpotlight(ctx, CARD.xs[1], 60, STAGE_Y, 640, 0.55);

  // Cards slide in: A first, then B (unless we're already past the show).
  const since = s.phase === 'show' ? t : 99;
  const echo = reveal && r?.type === 'echo';
  [0, 1].forEach((i) => {
    const arrive = easeBack((since - (i === 0 ? 0.4 : SHOW_B)) / 0.6);
    if (arrive <= 0) return;
    const fromX = i === 0 ? -400 : W + 400;
    const x = lerp(fromX, CARD.xs[i], arrive);
    const a = d.answers[i];
    const rt = reveal ? t : -1;
    const winner = reveal && r && r.winner === i && rt > 1.2;
    const loser = reveal && r && r.winner != null && r.winner !== i && rt > 1.2;
    const bob = winner ? Math.sin(now / 300) * 4 : 0;
    drawCueCard(ctx, x, CARD.y + bob, CARD.w, CARD.h, { tilt: (i ? 0.035 : -0.035) * (winner ? 0.3 : 1), glow: winner ? GOLD : null, dim: loser ? clamp01((rt - 1.2) * 2) * 0.6 : 0, letter: LETTERS[i], letterColor: LETTER_COLORS[i] });
    ctx.save();
    ctx.translate(x, CARD.y + bob);
    ctx.rotate((i ? 0.035 : -0.035) * (winner ? 0.3 : 1));
    if (a) boxText(ctx, a.text, 0, 16, CARD.w - 80, CARD.h - 70, { maxSize: 50, minSize: 22, color: INK, maxLines: 4 });
    else boxText(ctx, '…crickets…', 0, 16, CARD.w - 80, CARD.h - 70, { maxSize: 44, color: '#9b8b78', font: SERIF });
    if (a?.spare) text(ctx, 'spare joke · half points', 0, CARD.h / 2 - 16, { size: 18, weight: 800, color: '#a08668' });
    ctx.restore();
  });
  if (since > SHOW_B + 0.3 && !echo) {
    drawToken(ctx, W / 2, CARD.y, 38, VELVET, '');
    text(ctx, 'VS', W / 2, CARD.y + 12, { size: 32, weight: 900, color: CREAM });
  }

  if (s.phase === 'show') {
    if (since > SHOW_B + 0.8) text(ctx, d.noVote ? (d.answers[0] && d.answers[1] ? 'Uh oh… those look familiar.' : 'Only one answer came in…') : 'Get ready to vote…', W / 2, 690, { size: 30, weight: 800, color: GOLD });
    return;
  }
  if (s.phase === 'vote') {
    const n = d.voters.length;
    text(ctx, 'Vote on your phone! Which one is funnier?', W / 2, 668, { size: 32, weight: 900, color: GOLD });
    // A chip for each voter, filled in once they've voted (not where).
    const gap = 46;
    d.voters.forEach((id, k) => {
      const p = s.players.find((q) => q.id === id);
      const x = W / 2 + (k - (n - 1) / 2) * gap;
      const v = s.voted.includes(id);
      ctx.globalAlpha = v ? 1 : 0.3;
      drawToken(ctx, x, 712, 17, p?.color ?? '#888', initial(p?.name));
      ctx.globalAlpha = 1;
    });
    return;
  }

  // Reveal: chips fly to the cards, names drop in, points rise, stamps land.
  if (!r) return;
  [0, 1].forEach((i) => {
    const cx = CARD.xs[i];
    const vs = r.votes[i];
    vs.forEach((id, k) => {
      const p = s.players.find((q) => q.id === id);
      const at = 0.2 + k * 0.12 + i * 0.05;
      const e = easeOut((t - at) / 0.45);
      if (e <= 0) return;
      const tx = cx - ((vs.length - 1) * 40) / 2 + k * 40;
      const ty = CARD.y + CARD.h / 2 + 4;
      drawToken(ctx, lerp(W / 2, tx, e), lerp(720, ty, e) - Math.sin(e * Math.PI) * 80, 19, p?.color ?? '#888', initial(p?.name));
    });
    // The writer's name ribbon.
    const ne = easeBack((t - 0.9) / 0.5);
    if (ne > 0) {
      const p = s.players.find((q) => q.id === d.by[i]);
      const y = CARD.y + CARD.h / 2 + 58;
      ctx.save();
      ctx.translate(cx, y);
      ctx.scale(Math.max(0.01, ne), Math.max(0.01, ne));
      ctx.font = `900 30px ${SANS}`;
      const tw = ctx.measureText(p?.name ?? '?').width + 60;
      ctx.fillStyle = p?.color ?? '#888';
      roundRect(ctx, -tw / 2, -24, tw, 48, 24);
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeText(p?.name ?? '?', 0, 1);
      ctx.fillText(p?.name ?? '?', 0, 1);
      ctx.restore();
      const pts = r.pts[i];
      if (r.type !== 'echo' && r.type !== 'crickets') text(ctx, `${vs.length} vote${vs.length === 1 ? '' : 's'}  ·  +${pts}`, cx, y + 56, { size: 24, weight: 800, color: pts ? GOLD : '#b8a08a' });
    }
  });
  queueFloats(s, d.by, `${s.round}:${d.n}`, t);
  const sk = (t - 1.3) / 0.35;
  if (r.type === 'echo') drawStamp(ctx, 'ECHO!', W / 2, CARD.y - CARD.h / 2 - 10, 90, '#ff5a5f', -0.1, sk);
  else if (r.micDrop) drawStamp(ctx, 'MIC DROP!', CARD.xs[r.winner] + (r.winner ? -60 : 60), CARD.y - CARD.h / 2 + 22, 60, '#ffd23f', -0.1, sk);
  else if (r.type === 'forfeit') drawStamp(ctx, 'NO ANSWER', CARD.xs[1 - r.winner], CARD.y - CARD.h / 2 - 8, 56, '#ff5a5f', 0.1, sk);
  else if (r.type === 'duel' && r.winner == null) drawStamp(ctx, 'TIE', W / 2, CARD.y - 100, 70, '#9fd3ff', -0.1, sk);
}

function drawScores(ctx, s, t, now) {
  marquee(ctx, s.round === 1 ? 'End of Round 1' : 'End of Round 2', 420, 120, 760, 130, now, { size: 54 });
  const rows = [...s.players].sort((a, b) => b.score - a.score);
  const top = Math.max(1, rows[0]?.score ?? 1);
  const rowH = Math.min(56, 440 / rows.length);
  rows.forEach((p, k) => {
    const y = 290 + k * rowH;
    const e = easeOut((t - 0.2 - k * 0.12) / 0.6);
    if (e <= 0) return;
    drawToken(ctx, 360, y + rowH / 2 - 4, Math.min(20, rowH * 0.38), p.color, initial(p.name));
    text(ctx, p.name, 400, y + rowH / 2 + 5, { size: Math.min(28, rowH * 0.5), weight: 800, align: 'left', color: CREAM });
    const bw = 600 * (p.score / top) * e;
    ctx.fillStyle = p.color;
    roundRect(ctx, 700, y + 8, Math.max(8, bw), rowH - 20, 8);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.stroke();
    text(ctx, String(Math.round(p.score * e)), 720 + Math.max(8, bw), y + rowH / 2 + 5, { size: Math.min(26, rowH * 0.48), weight: 900, align: 'left', color: GOLD });
  });
  text(ctx, s.round === 1 ? 'Next: Round 2, double points!' : 'Next: The Encore. Everyone answers the same prompt, x3!', W / 2, 720, { size: 26, weight: 800, color: GOLD });
}

/** Card spots for the final's answers: one row up to 4, else two rows. */
function finalSlots(n) {
  const cols = n <= 4 ? n : Math.ceil(n / 2);
  const rows = n <= 4 ? 1 : 2;
  const w = Math.min(330, 1260 / cols - 24);
  const h = rows === 1 ? 220 : 130;
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols);
    const inRow = r === rows - 1 ? n - cols * (rows - 1) : cols;
    const c = i - r * cols;
    out.push({ x: W / 2 + (c - (inRow - 1) / 2) * (w + 24), y: rows === 1 ? 490 : 392 + r * 240, w, h });
  }
  return out;
}

function drawFinal(ctx, s, t, now) {
  const f = s.final;
  const reveal = s.phase === 'finalReveal';
  marquee(ctx, f.prompt, 400, 100, 800, 170, now, { size: 44 });
  const slots = finalSlots(f.answers.length);
  const rows = f.result ?? [];
  f.answers.forEach((a, i) => {
    const sl = slots[i];
    const e = reveal ? 1 : easeBack((t - 0.2 - i * 0.15) / 0.5);
    if (e <= 0) return;
    const row = rows[i];
    const glow = reveal && row?.top && t > 1.6 ? GOLD : null;
    const dim = reveal && !row?.top && t > 1.6 ? 0.5 : 0;
    const tilt = ((i * 37) % 7 - 3) * 0.008;
    ctx.save();
    ctx.translate(sl.x, sl.y);
    ctx.scale(e, e);
    drawCueCard(ctx, 0, 0, sl.w, sl.h, { tilt, glow, dim, letter: LETTERS[i], letterColor: LETTER_COLORS[i % LETTER_COLORS.length] });
    ctx.rotate(tilt);
    boxText(ctx, a.text, 0, 10, sl.w - 50, sl.h - 50, { maxSize: 36, minSize: 16, color: INK, maxLines: 4 });
    if (a.spare) text(ctx, 'spare joke · half', 0, sl.h / 2 - 10, { size: 14, weight: 800, color: '#a08668' });
    ctx.restore();
    if (!reveal || !row) return;
    // Chips, then the name and points.
    row.votes.forEach((id, k) => {
      const p = s.players.find((q) => q.id === id);
      const ce = easeOut((t - 0.2 - k * 0.1) / 0.4);
      if (ce <= 0) return;
      const tx = sl.x - ((row.votes.length - 1) * 30) / 2 + k * 30;
      drawToken(ctx, tx, lerp(sl.y + 200, sl.y + sl.h / 2 - 2, ce), 14, p?.color ?? '#888', initial(p?.name));
    });
    const ne = easeOut((t - 1.0) / 0.4);
    if (ne > 0) {
      const p = s.players.find((q) => q.id === row.id);
      ctx.globalAlpha = ne;
      ctx.font = `900 24px ${SANS}`;
      const nw = ctx.measureText(p?.name ?? '?').width;
      ctx.font = `800 22px ${SANS}`;
      const pw = ctx.measureText(`  +${row.pts}`).width;
      const lx = sl.x - (nw + pw) / 2;
      text(ctx, p?.name ?? '?', lx, sl.y + sl.h / 2 + 42, { size: 24, weight: 900, align: 'left', color: p?.color ?? '#fff' });
      text(ctx, `  +${row.pts}`, lx + nw, sl.y + sl.h / 2 + 42, { size: 22, weight: 800, align: 'left', color: row.pts ? GOLD : '#b8a08a' });
      ctx.globalAlpha = 1;
    }
    if (row.micDrop) drawStamp(ctx, 'MIC DROP!', sl.x, sl.y - 10, 50, '#ffd23f', -0.16, (t - 1.8) / 0.35);
  });
  if (!reveal) {
    const n = s.players.length;
    text(ctx, `Vote for your favorite on your phone  ·  ${s.voted.length} of ${n} voted`, W / 2, f.answers.length > 4 ? 306 : 712, { size: 26, weight: 800, color: GOLD });
  } else queueFloats(s, rows.map((r) => r.id), `final:${s.seq}`, t);
}

function playerStrip(ctx, s, t) {
  const n = s.players.length;
  const gap = 12;
  const tw = Math.min(200, (1440 - gap * (n - 1)) / n);
  const x0 = W / 2 - (n * tw + (n - 1) * gap) / 2;
  const writing = s.phase === 'write' || s.phase === 'finalWrite';
  s.players.forEach((p, i) => {
    const x = x0 + i * (tw + gap);
    ctx.save();
    ctx.globalAlpha = p.connected ? 1 : 0.45;
    ctx.fillStyle = 'rgba(25,10,6,.78)';
    roundRect(ctx, x, TILE_Y, tw, 66, 12);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,210,122,.35)';
    ctx.stroke();
    drawToken(ctx, x + 26, TILE_Y + 33, 17, p.color, initial(p.name));
    // 9 or 10 tiles are narrow: the name gets the whole top line and the score drops below it.
    const narrow = tw < 160;
    ctx.font = `800 21px ${SANS}`;
    let nm = p.name;
    while (ctx.measureText(nm).width > tw - (narrow ? 60 : 110) && nm.length > 3) nm = nm.slice(0, -1);
    if (nm !== p.name) nm += '…';
    text(ctx, nm, x + 50, TILE_Y + 30, { size: 21, weight: 800, align: 'left', color: CREAM });
    text(ctx, String(p.score), x + tw - 12, TILE_Y + (narrow ? 57 : 46), { size: narrow ? 22 : 26, weight: 900, align: 'right', color: GOLD });
    let status = '';
    if (writing) {
      if (s.done.includes(p.id)) drawCheck(ctx, x + 62, TILE_Y + 48, 18);
      else drawPencil(ctx, x + 62, TILE_Y + 50, 26, -0.6 + Math.sin(t * 8 + i) * 0.2);
      status = s.done.includes(p.id) ? 'done' : 'writing…';
    } else if ((s.phase === 'vote' || s.phase === 'finalVote') && s.voted.includes(p.id)) {
      drawCheck(ctx, x + 62, TILE_Y + 48, 18);
      status = 'voted';
    } else if (!p.connected) status = 'away';
    if (!narrow) text(ctx, status, x + 76, TILE_Y + 55, { size: 15, weight: 700, align: 'left', color: '#c9ae8f' });
    ctx.restore();
  });
}

function queueFloats(s, ids, key, t) {
  if (floatedFor === key || t < 1.2) return;
  floatedFor = key;
  const n = s.players.length;
  const gap = 12;
  const tw = Math.min(200, (1440 - gap * (n - 1)) / n);
  const x0 = W / 2 - (n * tw + (n - 1) * gap) / 2;
  for (const id of ids) {
    const pts = s.last?.[id];
    if (!pts) continue;
    const i = s.players.findIndex((p) => p.id === id);
    if (i < 0) continue;
    floats.push({ x: x0 + i * (tw + gap) + tw / 2, y: TILE_Y + 30, text: `+${pts}`, color: s.players[i].color, at: performance.now() });
  }
}

function drawFloats(ctx, s, now) {
  floats = floats.filter((f) => now - f.at < 1800);
  for (const f of floats) {
    const k = (now - f.at) / 1800;
    ctx.save();
    ctx.globalAlpha = 1 - k * k;
    ctx.font = `900 ${Math.round(34 + 10 * Math.sin(Math.min(1, k * 4) * Math.PI))}px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 6;
    ctx.strokeStyle = INK;
    ctx.strokeText(f.text, f.x, f.y - k * 40);
    ctx.fillStyle = GOLD;
    ctx.fillText(f.text, f.x, f.y - k * 40);
    ctx.restore();
  }
}

const initial = (name) => (name ?? '?').trim().charAt(0).toUpperCase() || '?';

// ---- How to play (steps in server/games/openmic.js) ----------------------------------

const COLORS = ['#ff5a5f', '#3fa7ff', '#4cd97b', '#ffc93c', '#b36bff'];

function drawRules(ctx, art, t, box) {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  ctx.save();
  ({ write: rWrite, duel: rDuel, vote: rVote, spare: rSpare, final: rFinal }[art] ?? (() => {}))(ctx, t, cx, cy);
  ctx.restore();
}

function miniMarquee(ctx, str, x, y, w, h, t, size = 30) {
  drawMarquee(ctx, x - w / 2, y - h / 2, w, h, t);
  boxText(ctx, str, x, y + 2, w - 90, h - 46, { maxSize: size, minSize: 16, color: CREAM, font: SERIF, maxLines: 2 });
}

function rWrite(ctx, t, cx, cy) {
  const full = 'Big Fern Energy';
  const typed = full.slice(0, Math.max(0, Math.floor((t - 0.8) * 9)));
  phone(ctx, cx - 220, cy + 10, 1.35, (g, w, h) => {
    g.fillStyle = '#1b1220';
    g.fillRect(0, 0, w, h);
    text(g, 'Prompt 1 of 2', w / 2, 34, { size: 16, weight: 800, color: '#ffd27a' });
    drawCueCard(g, w / 2, 110, w - 24, 92, {});
    boxText(g, 'A terrible name for a hair salon', w / 2, 116, w - 50, 70, { maxSize: 20, minSize: 12 });
    g.fillStyle = '#fff';
    roundRect(g, 12, 180, w - 24, 40, 8);
    g.fill();
    text(g, typed + (Math.floor(t * 2) % 2 ? '|' : ''), 22, 207, { size: 16, weight: 700, align: 'left', color: INK });
    button(g, 'Send', w / 2, 250, w - 24, 36, { size: 16, glow: typed === full ? 1 : 0 });
  });
  drawSpotlight(ctx, cx + 230, cy - 210, cy + 190, 300, 0.8);
  drawMic(ctx, cx + 230, cy - 40, 60, { stand: 220 });
  label(ctx, 'Short, weird, yours.', cx + 230, cy + 210, seg(t, 2.5, 3.2));
}

function rDuel(ctx, t, cx, cy) {
  miniMarquee(ctx, 'A terrible name for a hair salon', cx, cy - 150, 640, 110, t);
  const answers = ['Big Fern Energy', 'Curl Up and Dye'];
  answers.forEach((a, i) => {
    const e = easeBack((t - 0.4 - i * 1.1) / 0.6);
    if (e <= 0) return;
    const x = lerp(i ? cx + 900 : cx - 900, cx + (i ? 230 : -230), Math.min(1, e));
    drawCueCard(ctx, x, cy + 50, 380, 170, { tilt: i ? 0.04 : -0.04, letter: LETTERS[i], letterColor: LETTER_COLORS[i] });
    boxText(ctx, a, x, cy + 60, 320, 110, { maxSize: 38 });
  });
  if (t > 1.8) {
    drawToken(ctx, cx, cy + 50, 30, VELVET);
    text(ctx, 'VS', cx, cy + 60, { size: 26, weight: 900, color: CREAM });
  }
  label(ctx, 'No names until the votes are in', cx, cy + 190, seg(t, 2.2, 2.8));
}

function rVote(ctx, t, cx, cy) {
  drawCueCard(ctx, cx - 230, cy - 20, 380, 170, { tilt: -0.04, glow: t > 2.6 ? GOLD : null, letter: 'A', letterColor: LETTER_COLORS[0] });
  boxText(ctx, 'Big Fern Energy', cx - 230, cy - 10, 320, 110, { maxSize: 38 });
  drawCueCard(ctx, cx + 230, cy - 20, 380, 170, { tilt: 0.04, dim: t > 2.6 ? 0.5 : 0, letter: 'B', letterColor: LETTER_COLORS[1] });
  boxText(ctx, 'Curl Up and Dye', cx + 230, cy - 10, 320, 110, { maxSize: 38 });
  COLORS.slice(0, 4).forEach((c, k) => {
    const e = easeOut((t - 0.4 - k * 0.3) / 0.5);
    if (e <= 0) return;
    const tx = cx - 230 - 60 + k * 40;
    drawToken(ctx, lerp(cx, tx, e), lerp(cy + 200, cy + 64, e) - Math.sin(e * Math.PI) * 60, 18, c);
  });
  drawStamp(ctx, 'MIC DROP!', cx - 200, cy - 118, 52, '#ffd23f', -0.12, (t - 2.6) / 0.35);
  label(ctx, '100 a vote · +100 to win · +200 for a Mic Drop', cx, cy + 170, seg(t, 3, 3.6));
}

function rSpare(ctx, t, cx, cy) {
  phone(ctx, cx - 340, cy + 10, 1.2, (g, w, h) => {
    g.fillStyle = '#1b1220';
    g.fillRect(0, 0, w, h);
    drawCueCard(g, w / 2, 70, w - 24, 80, {});
    boxText(g, 'What pigeons are really planning', w / 2, 76, w - 50, 60, { maxSize: 18, minSize: 11 });
    g.fillStyle = '#fff';
    roundRect(g, 12, 128, w - 24, 34, 8);
    g.fill();
    button(g, '🎲 Spare joke', w / 2, 200, w - 24, 34, { size: 14, color: '#c9a3ff', glow: seg(t, 0.6, 1) * (t < 1.4 ? 1 : 0) });
    if (t > 1.4) text(g, '½ points', w / 2, 240, { size: 14, weight: 800, color: '#ffd27a' });
  });
  const e = easeBack((t - 1.4) / 0.5);
  if (e > 0) {
    ctx.save();
    ctx.translate(cx - 20, cy - 110);
    ctx.scale(e, e);
    drawCueCard(ctx, 0, 0, 280, 120, { tilt: -0.05 });
    boxText(ctx, 'A motivational pigeon', 0, 6, 240, 80, { maxSize: 28 });
    ctx.restore();
  }
  // Echo: the same answer twice.
  const je = easeOut((t - 2.6) / 0.5);
  if (je > 0) {
    ctx.globalAlpha = je;
    drawCueCard(ctx, cx + 150, cy + 90, 220, 100, { tilt: -0.05 });
    boxText(ctx, 'Pizza', cx + 150, cy + 96, 180, 70, { maxSize: 32 });
    drawCueCard(ctx, cx + 390, cy + 90, 220, 100, { tilt: 0.06 });
    boxText(ctx, 'Pizza', cx + 390, cy + 96, 180, 70, { maxSize: 32 });
    ctx.globalAlpha = 1;
    drawStamp(ctx, 'ECHO!', cx + 270, cy + 10, 60, '#ff5a5f', -0.1, (t - 3.3) / 0.35);
  }
}

function rFinal(ctx, t, cx, cy) {
  miniMarquee(ctx, 'The worst thing to find in a treasure chest', cx, cy - 150, 700, 110, t, 28);
  const answers = ['A smaller chest', 'Your own diary', 'Taxes', 'Another map', 'One sad grape'];
  answers.forEach((a, i) => {
    const e = easeBack((t - 0.3 - i * 0.25) / 0.5);
    if (e <= 0) return;
    const x = cx + (i - 2) * 190;
    const win = i === 4 && t > 2.8;
    ctx.save();
    ctx.translate(x, cy + 40);
    ctx.scale(e, e);
    drawCueCard(ctx, 0, 0, 170, 120, { tilt: ((i * 37) % 7 - 3) * 0.01, glow: win ? GOLD : null, dim: t > 2.8 && !win ? 0.4 : 0, letter: LETTERS[i], letterColor: LETTER_COLORS[i] });
    boxText(ctx, a, 0, 8, 140, 80, { maxSize: 24, minSize: 14 });
    ctx.restore();
  });
  drawStamp(ctx, 'x3', cx + 380, cy - 40, 60, '#ffd23f', 0.2, (t - 2.8) / 0.35);
  label(ctx, 'Everyone answers · everyone votes · triple points', cx, cy + 180, seg(t, 1.8, 2.4));
}

