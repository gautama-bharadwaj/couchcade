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
import { CREAM as KCREAM, INK as KINK, SEMANTIC, canvasFont } from '../../kit/palette.js';
import { drawPawn, drawBadge } from '../../kit/pawn.js';
import { label as klabel, slab, ringArc } from '../../kit/fx.js';
import { seated } from './look.js';

const W = 1600;
const H = 900;
const STAGE_Y = 742;
const TILE_Y = 790;
const CARD = { w: 420, h: 210, y: 430, xs: [530, 1070] };
const SEAT_Y = 858; // pawns stand at the club tables along the front of the stage
const SHOW_B = 2.6; // seconds into a duel before the second card arrives

let bgCache = null;
let lastNow = 0;
let phaseKey = '';
// Narrator pieces built from typed or dealt text, kept in one place so they can be made ahead with audio.prepare.
const line = (text) => `${text}.`;
const ENCORE = 'The encore! Everyone answers the same prompt:';
let soonMade = ''; // what was last handed to audio.prepare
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
    // Make what the narrator will read before it's needed: prompts and answers as they come in (each is its
    // own piece of the line that reads it), and the encore's prompt a round early.
    const soonKey = JSON.stringify(s.soon);
    if (soonKey !== soonMade) {
      soonMade = soonKey;
      for (const t of [...(s.soon?.prompts ?? []), ...(s.soon?.answers ?? [])]) audio.prepare(line(t));
      if (s.soon?.encore) audio.prepare([ENCORE, line(s.soon.encore)]);
    }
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
        say([ENCORE, line(s.final.prompt)], { delay: 0.6, interrupt: true });
        break;
      case 'show': {
        const d = s.duel;
        sfx.jingle();
        const [a, b] = d.answers;
        const p = line(d.prompt);
        if (a && b && d.noVote) say([p, 'Oh no.'], { delay: 0.2, interrupt: true });
        else if (a && b) say([p, line(a.text), 'Or.', line(b.text)], { delay: 0.2, interrupt: true });
        else if (a || b) say([p, line((a ?? b).text), 'And, the other one is blank.'], { delay: 0.2, interrupt: true });
        else say([p, 'Nobody answered this one.'], { delay: 0.2, interrupt: true });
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
        const list = s.final.answers.flatMap((a, i) => [`${LETTERS[i]}:`, line(a.text)]);
        say(["Here's what you wrote.", ...list, 'Vote for your favorite!'], { delay: 0.3, interrupt: true });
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
  const sub = s.round === s.rounds ? 'The Encore · ×3' : `Round ${s.round} of ${s.rounds}${s.round === 2 ? ' · ×2' : ''}`;
  ctx.font = canvasFont('text', 22, 700);
  goldPill(ctx, 80, 52, ctx.measureText(sub).width + 36, 36, sub);
  const timed = ['vote', 'finalVote'].includes(s.phase) || (s.phase === 'finalWrite');
  if (timed && s.limit) timerRing(ctx, 1490, 112, 40, s.left, s.limit, now);
}

function timerRing(ctx, x, y, r, left, total, now) {
  const low = left <= 5;
  ctx.save();
  ctx.fillStyle = low ? KCREAM : 'rgba(20,8,6,.85)';
  ctx.beginPath(); ctx.arc(x, y, r + 8, 0, Math.PI * 2); ctx.fill();
  ringArc(ctx, x, y, r, Math.max(0, left / total), low ? KINK : KCREAM, { lw: 7, track: 'rgba(255,246,234,.18)' });
  klabel(ctx, String(left), x, y + 2, { size: r * 0.9, font: 'display', color: low ? KINK : KCREAM });
  klabel(ctx, 'seconds', x, y + r + 24, { size: 17, color: KCREAM, weight: 700 });
  ctx.restore();
  return;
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
  const done = s.done.length;
  if (final) {
    // The Encore: everyone answers the prompt on the marquee, the curtain still open.
    marquee(ctx, s.final.prompt, 300, 120, 1000, 190, now, { size: 50 });
    goldPill(ctx, 640, 100, 320, 36, 'THE ENCORE · EVERYONE ANSWERS', 18);
    drawSpotlight(ctx, W / 2, 60, STAGE_Y + 8, 520, 0.9);
    drawMic(ctx, W / 2, 560, 64, { stand: 180, tilt: Math.sin(now / 700) * 0.02 });
    klabel(ctx, 'Triple points! Answers stay secret until the vote.', W / 2, 360, { size: 28, color: KCREAM, weight: 700 });
    klabel(ctx, `${done} of ${s.players.length} done`, W / 2, 402, { size: 30, font: 'display', color: KCREAM });
    return;
  }
  // The curtain stays shut while everyone writes.
  ctx.fillStyle = '#7a1424';
  ctx.fillRect(0, 0, W, STAGE_Y + 6);
  drawCurtain(ctx, 0, W / 2, STAGE_Y + 6, -1, Math.sin(now / 900) * 0.01);
  drawCurtain(ctx, W / 2, W / 2, STAGE_Y + 6, 1, Math.sin(now / 900 + 1) * 0.01);
  const px = 470, py = 250, pw = 660, ph = 300;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.beginPath(); ctx.roundRect(px + 6, py + 12, pw, ph, 30); ctx.fill();
  ctx.fillStyle = '#3a0f18';
  ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 30); ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = SEMANTIC.gold.mid; ctx.stroke();
  ctx.restore();
  klabel(ctx, s.round === 1 ? 'Writers\u2019 room' : 'Round 2: double points', W / 2, py + 62, { size: 50, font: 'display', color: KCREAM });
  klabel(ctx, `Round ${s.round} · Answer your two prompts on your phone`, W / 2, py + 112, { size: 24, color: KCREAM, weight: 700, alpha: 0.9 });
  if (s.limit) {
    const cx = px + 120, cy = py + 205;
    ringArc(ctx, cx, cy, 52, Math.max(0, s.left / s.limit), s.left <= 10 ? KCREAM : KCREAM, { lw: 8, track: 'rgba(255,246,234,.18)' });
    klabel(ctx, String(s.left), cx, cy + 2, { size: 44, font: 'display', color: KCREAM });
  }
  klabel(ctx, `${done} of ${s.players.length}`, px + 210, py + 192, { size: 64, font: 'display', color: KCREAM, align: 'left' });
  klabel(ctx, 'players done', px + 214, py + 245, { size: 26, color: KCREAM, align: 'left', weight: 700 });
}

function drawDuel(ctx, s, t, now) {
  const d = s.duel;
  const reveal = s.phase === 'reveal';
  const r = d.result;
  marquee(ctx, d.prompt, 330, 96, 940, 170, now, { size: 50 });
  goldPill(ctx, 680, 78, 240, 34, `PROMPT ${d.n} OF ${d.of}`, 18);
  drawSpotlight(ctx, CARD.xs[0], 60, STAGE_Y, 560, 0.5);
  drawSpotlight(ctx, CARD.xs[1], 60, STAGE_Y, 560, 0.5);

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
    drawCueCard(ctx, x, CARD.y + bob, CARD.w, CARD.h, { tilt: (i ? 0.035 : -0.035) * (winner ? 0.3 : 1), glow: winner ? GOLD : null, dim: loser ? clamp01((rt - 1.2) * 2) * 0.6 : 0, letter: LETTERS[i], letterColor: KINK });
    ctx.save();
    ctx.translate(x, CARD.y + bob);
    ctx.rotate((i ? 0.035 : -0.035) * (winner ? 0.3 : 1));
    if (a) boxText(ctx, a.text, 0, 12, CARD.w - 70, CARD.h - 60, { maxSize: 42, minSize: 20, color: INK, maxLines: 4 });
    else boxText(ctx, '…crickets…', 0, 16, CARD.w - 80, CARD.h - 70, { maxSize: 44, color: '#9b8b78', font: SERIF });
    if (a?.spare) text(ctx, 'spare joke · half points', 0, CARD.h / 2 - 16, { size: 18, weight: 800, color: '#a08668' });
    ctx.restore();
  });
  if (since > SHOW_B + 0.3 && !echo) drawMic(ctx, W / 2, CARD.y - 20, 40, { stand: 300, tilt: Math.sin(now / 700) * 0.02 });

  if (s.phase === 'show') {
    if (since > SHOW_B + 0.8) stagePill(ctx, d.noVote ? (d.answers[0] && d.answers[1] ? 'Uh oh… those look familiar.' : 'Only one answer came in…') : 'Get ready to vote…');
    return;
  }
  if (s.phase === 'vote') {
    const n = d.voters.length;
    const v = d.voters.filter((id) => s.voted.includes(id)).length;
    klabel(ctx, 'Vote on your phone! Which one is funnier?', W / 2, 588, { size: 28, color: KCREAM, stroke: KINK, lw: 6, weight: 700 });
    stagePill(ctx, `${v} of ${n} votes in`);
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
      const tx = cx - ((vs.length - 1) * 38) / 2 + k * 38;
      const ty = CARD.y + CARD.h / 2 + 4;
      const si = s.players.findIndex((q) => q.id === id);
      const sx = si >= 0 ? seatX(s.players.length, si) : W / 2;
      if (p) drawBadge(ctx, lerp(sx, tx, e), lerp(SEAT_Y - 30, ty, e) - Math.sin(e * Math.PI) * 120, 36, seated(p));
    });
    // The writer's name ribbon.
    const ne = easeBack((t - 0.9) / 0.5);
    if (ne > 0) {
      const p0 = s.players.find((q) => q.id === d.by[i]);
      const p = p0 && seated(p0);
      const y = CARD.y + CARD.h / 2 + 58;
      ctx.save();
      ctx.translate(cx, y);
      ctx.scale(Math.max(0.01, ne), Math.max(0.01, ne));
      ctx.font = `900 30px ${SANS}`;
      const tw = ctx.measureText(p?.name ?? '?').width + 60;
      ctx.fillStyle = p ? seated(p).color : '#888';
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
      if (r.type !== 'echo' && r.type !== 'crickets') {
        klabel(ctx, `+${pts}`, cx, y + 52, { size: 28, font: 'display', color: KCREAM, stroke: KINK, lw: 6 });
        // the vote count stamps onto the card's corner
        const bx = cx + CARD.w / 2 - 20, by = CARD.y - CARD.h / 2 + 6;
        ctx.fillStyle = KINK; ctx.beginPath(); ctx.arc(bx, by, 30, 0, Math.PI * 2); ctx.fill();
        klabel(ctx, String(vs.length), bx, by + 2, { size: 36, font: 'display', color: KCREAM });
      }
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
  // The curtain closes and the house board comes down in front of it.
  ctx.fillStyle = '#7a1424';
  ctx.fillRect(0, 0, W, STAGE_Y + 6);
  drawCurtain(ctx, 0, W / 2, STAGE_Y + 6, -1);
  drawCurtain(ctx, W / 2, W / 2, STAGE_Y + 6, 1);
  const px = 230, py = 140, pw = 1140, ph = 560;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.beginPath(); ctx.roundRect(px + 8, py + 14, pw, ph, 34); ctx.fill();
  ctx.fillStyle = '#3a0f18';
  ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 34); ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = SEMANTIC.gold.mid; ctx.stroke();
  ctx.restore();
  goldPill(ctx, px + 40, py + 36, 150, 36, `Round ${s.round} of ${s.rounds}`, 18);
  klabel(ctx, `End of Round ${s.round}`, px + 210, py + 56, { size: 50, font: 'display', color: KCREAM, align: 'left' });
  const rows = [...s.players].sort((a, b) => b.score - a.score);
  const top = Math.max(1, rows[0]?.score ?? 1);
  const half = Math.ceil(rows.length / 2);
  const rowH = 74;
  rows.forEach((p0, k) => {
    const p = seated(p0);
    const col = k < half ? 0 : 1;
    const x = px + 40 + col * 550;
    const y = py + 110 + (col ? k - half : k) * rowH;
    const e = easeOut((t - 0.2 - k * 0.1) / 0.6);
    if (e <= 0) return;
    ctx.fillStyle = k === 0 ? 'rgba(201,143,28,.35)' : 'rgba(0,0,0,.3)';
    ctx.beginPath(); ctx.roundRect(x, y, 510, rowH - 12, 16); ctx.fill();
    klabel(ctx, String(k + 1), x + 26, y + (rowH - 12) / 2 + 2, { size: 28, font: 'display', color: KCREAM });
    drawBadge(ctx, x + 74, y + (rowH - 12) / 2, 44, p);
    klabel(ctx, p.name, x + 106, y + 20, { size: 24, font: 'display', color: KCREAM, align: 'left', maxW: 230 });
    const bw = 250 * (p.score / top) * e;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.roundRect(x + 106, y + 38, Math.max(8, bw), 12, 6); ctx.fill();
    klabel(ctx, String(Math.round(p.score * e)), x + 490, y + (rowH - 12) / 2 + 2, { size: 32, font: 'display', color: KCREAM, align: 'right' });
  });
  klabel(ctx, s.round === 1 ? 'Next: Round 2, double points!' : 'Next: The Encore. Everyone answers the same prompt, ×3!', W / 2, py + ph - 36, { size: 26, color: SEMANTIC.gold.hi, weight: 700 });
}

/** A dark pill on the stage boards. */
function stagePill(ctx, str) {
  ctx.font = canvasFont('display', 30);
  const w = ctx.measureText(str).width + 60;
  ctx.fillStyle = 'rgba(20,8,6,.86)';
  ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, 640, w, 54, 27); ctx.fill();
  klabel(ctx, str, W / 2, 668, { size: 30, font: 'display', color: KCREAM });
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
    drawCueCard(ctx, 0, 0, sl.w, sl.h, { tilt, glow, dim, letter: LETTERS[i], letterColor: KINK });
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
      if (p) drawBadge(ctx, tx, lerp(sl.y + 200, sl.y + sl.h / 2 - 2, ce), 28, seated(p));
    });
    const ne = easeOut((t - 1.0) / 0.4);
    if (ne > 0) {
      const p0 = s.players.find((q) => q.id === row.id);
      const p = p0 && seated(p0);
      ctx.globalAlpha = ne;
      ctx.font = `900 24px ${SANS}`;
      const nw = ctx.measureText(p?.name ?? '?').width;
      ctx.font = `800 22px ${SANS}`;
      const pw = ctx.measureText(`  +${row.pts}`).width;
      const lx = sl.x - (nw + pw) / 2;
      text(ctx, p?.name ?? '?', lx, sl.y + sl.h / 2 + 42, { size: 24, weight: 900, align: 'left', color: KCREAM });
      text(ctx, `  +${row.pts}`, lx + nw, sl.y + sl.h / 2 + 42, { size: 22, weight: 800, align: 'left', color: row.pts ? GOLD : '#b8a08a' });
      ctx.globalAlpha = 1;
    }
    if (row.micDrop) drawStamp(ctx, 'MIC DROP!', sl.x, sl.y - 10, 50, '#ffd23f', -0.16, (t - 1.8) / 0.35);
  });
  if (!reveal) {
    const n = s.players.length;
    klabel(ctx, `Vote for your favourite on your phone  ·  ${s.voted.length} of ${n} voted`, W / 2, f.answers.length > 4 ? 300 : 700, { size: 26, color: KCREAM, stroke: KINK, lw: 6, weight: 700 });
  } else queueFloats(s, rows.map((r) => r.id), `final:${s.seq}`, t);
}

function playerStrip(ctx, s, t) {
  const n = s.players.length;
  const writing = s.phase === 'write' || s.phase === 'finalWrite';
  const voting = s.phase === 'vote' || s.phase === 'finalVote';
  const T = performance.now() / 1000;
  // club tables along the front of the stage
  ctx.fillStyle = 'rgba(20,8,6,.55)';
  ctx.fillRect(0, 806, W, 94);
  s.players.forEach((p0, i) => {
    const p = seated(p0);
    const x = seatX(n, i);
    ctx.save();
    ctx.globalAlpha = p.connected ? 1 : 0.45;
    ctx.fillStyle = '#2a1410';
    ctx.beginPath(); ctx.ellipse(x, SEAT_Y + 8, 58, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4a2a1c';
    ctx.beginPath(); ctx.ellipse(x, SEAT_Y + 4, 58, 13, 0, 0, Math.PI * 2); ctx.fill();
    const done = writing && s.done.includes(p.id);
    const voted = voting && s.voted.includes(p.id);
    drawPawn(ctx, x, SEAT_Y + 2, 58, p, { t: T, pose: writing && !done ? 'thinking' : 'idle', dim: !p.connected });
    // score badge above the head
    const str = String(p.score);
    ctx.font = canvasFont('display', 22);
    const w = Math.max(44, ctx.measureText(str).width + 22);
    ctx.fillStyle = KCREAM;
    ctx.beginPath(); ctx.roundRect(x + 4, SEAT_Y - 88, w, 30, 15); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = KINK; ctx.stroke();
    klabel(ctx, str, x + 4 + w / 2, SEAT_Y - 72, { size: 22, font: 'display', color: KINK });
    klabel(ctx, p.name, x, SEAT_Y + 26, { size: 20, font: 'display', color: KCREAM, stroke: KINK, lw: 5, maxW: Math.min(140, 1320 / n - 6) });
    const status = writing ? (done ? '✓' : '✎') : voted ? '✓' : '';
    if (status) {
      ctx.fillStyle = done || voted ? KCREAM : 'rgba(20,8,6,.9)';
      ctx.beginPath(); ctx.arc(x - 16, SEAT_Y - 73, 15, 0, Math.PI * 2); ctx.fill();
      klabel(ctx, status, x - 16, SEAT_Y - 72, { size: 18, color: done || voted ? KINK : KCREAM, weight: 700 });
    }
    ctx.restore();
  });
}

function seatX(n, i) {
  const span = Math.min(1320, n * 150);
  return W / 2 - span / 2 + (span / n) * (i + 0.5);
}

/** A metal-leaf gold pill (round number, plaques). */
function goldPill(ctx, x, y, w, h, str, size = 22) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, SEMANTIC.gold.hi); g.addColorStop(0.5, SEMANTIC.gold.mid); g.addColorStop(1, SEMANTIC.gold.lo);
  slab(ctx, x, y, w, h, h / 2, g, { lip: 4, stroke: SEMANTIC.gold.rim, lw: 2 });
  klabel(ctx, str, x + w / 2, y + h / 2 + 1, { size, color: KINK, weight: 700 });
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
    floats.push({ x: seatX(n, i), y: SEAT_Y - 110, text: `+${pts}`, color: s.players[i].color, at: performance.now() });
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

