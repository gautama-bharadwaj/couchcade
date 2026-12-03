// Wreckers TV: a lighthouse on a cliff at night, a quay where the sailors (the players) stand, and the
// sea with its rocks and a little pier. The five ships are a track of medallions across the top.
// Votes are hand lanterns held up over everyone's heads (lit = Aye, dark = Nay); the crew's cards
// land face down in the middle and turn over one by one, then the night's ship sails in: safe to
// the pier, or onto the rocks. Rules are in server/games/wreckers.js; the drawing is in
// public/art/wreckers.js.

import { CREAM, INK, SERIF, clamp01, darken, ease, easeBack, lighten, outlined, particles, ribbon, rng, roundRect } from '../../art/cards.js';
import { LAMP, RED, ROLE_COLOR, ROLE_LABEL, drawLantern, drawLighthouse, drawPlayCard, drawRock, drawSailor, drawSea, drawShip } from '../../art/wreckers.js';
import drawRules from './rules/wreckers.js';

const SEA_Y = 612;
const FEET = 566; // where the sailors stand on the quay
const SAILOR = 108;
const TRACK_Y = 208;
const TRAY_Y = 410;
const CARD_W = 76;
const CARD_H = 106;
const PIER_X = 660;
const ROCKS_X = 440;
const SHIP_Y = 706;
const GOLD = '#f2c14e';

const fx = particles();
let lastNow = 0;
let phaseAt = 0; // performance.now() when the current phase began
let lastSeq = -1;
let reveal = null; // { cards, safe, douses, at } for the animation
let inTray = 0; // face-down cards shown in the tray during the voyage
let lastTick = null;

const seatX = (i, n) => (n <= 1 ? 960 : 410 + (i * 1110) / (n - 1));
const nightX = (i) => 650 + i * 160;
const nameOf = (s, id) => s.players.find((p) => p.id === id)?.name ?? 'Someone';
const list = (names) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** When the reveal's cards turn over, and when the ship arrives. */
function revealTimes(n) {
  const flip = (k) => 0.5 + k * 0.45;
  const shipFrom = flip(n - 1) + 0.6;
  return { flip, shipFrom, shipTo: shipFrom + 2.6 };
}

export default {
  drawRules,

  onSnapshot(prev, s, audio) {
    const { sfx, say, pick } = audio;
    const now = performance.now();
    const name = (id) => nameOf(s, id);
    const crewNames = () => list(s.crew.map(name));

    if (s.phase === 'voyage' && s.played > inTray) {
      sfx.swish();
      inTray = s.played;
    }
    if (prev && s.phase === 'vote' && s.voted.length > prev.voted.length) sfx.click();
    if (prev && s.left !== prev.left && s.left <= 5 && s.left > 0 && ['propose', 'vote', 'voyage', 'hunt'].includes(s.phase) && lastTick !== `${s.seq}:${s.left}`) {
      lastTick = `${s.seq}:${s.left}`;
      sfx.tick();
    }
    if (s.seq === lastSeq) return;
    lastSeq = s.seq;
    phaseAt = now;
    if (!prev) fx.clear();
    audio.ambience?.(s.phase === 'end' ? null : 'night');

    switch (s.phase) {
      case 'roles':
        sfx.whoosh();
        say(pick(['Welcome to the lighthouse. Check your phone for your secret role, and keep it to yourself.', 'Wreckers! Look at your phone to see whose side you are on. Shh.']), { delay: 0.5 });
        break;
      case 'propose': {
        const x = s.nights[s.night];
        if (prev?.phase === 'reveal' || prev?.phase === 'roles' || !prev) sfx.chime();
        const opening = prev?.phase === 'tally' ? `${name(s.captain)} is the next Captain.` : `Night ${s.night + 1}. ${name(s.captain)} is Captain.`;
        say(`${opening} Pick a crew of ${x.size}.${x.needs > 1 ? ' Tonight it takes two douses to wreck the ship.' : ''}${s.turnedDown === s.storm - 1 ? ' Careful: turn this one down and the storm wins it for the Wreckers.' : ''}`, { delay: 0.6 });
        break;
      }
      case 'vote':
        sfx.jingle();
        say(`${name(s.captain)} picked ${crewNames()}. Vote on your phone: Aye or Nay?`, { delay: 0.3, interrupt: true });
        break;
      case 'tally': {
        const v = s.lastVote;
        if (v.approved) {
          sfx.chime();
          say(`${v.ayes} to ${v.nays}. Aye! The crew climbs the tower.`, { delay: 0.6, interrupt: true });
        } else {
          sfx.buzz();
          say(s.turnedDown >= s.storm ? 'Turned down, five times in a row! The storm is here.' : `${v.ayes} to ${v.nays}. Nay! ${s.turnedDown === s.storm - 1 ? 'One more and the storm wins it for the Wreckers.' : 'The next Captain picks.'}`, { delay: 0.6, interrupt: true });
        }
        break;
      }
      case 'voyage':
        inTray = 0;
        sfx.doorCreak?.();
        say(pick(['Up the tower they go. Light the lamp, or douse it.', 'The crew is in the tower. Choose in secret: light, or douse.']), { delay: 0.4 });
        break;
      case 'reveal': {
        reveal = { ...s.reveal, at: now };
        const { flip, shipFrom, shipTo } = revealTimes(reveal.cards.length);
        reveal.cards.forEach((c, k) => setTimeout(() => (c === 'douse' ? sfx.splash() : sfx.swish()), flip(k) * 1000 + 200));
        setTimeout(() => {
          if (reveal.safe) {
            sfx.fanfare();
            say(pick(['Every lamp is lit. The ship comes home safe!', 'Safe in harbor!']), { interrupt: true });
          } else {
            sfx.boom();
            say(`${reveal.douses === 1 ? 'One douse' : `${reveal.douses} douses`}. The ship is on the rocks!`, { interrupt: true });
          }
        }, (reveal.safe ? shipTo : shipTo - 0.2) * 1000);
        setTimeout(() => sfx.whoosh(), shipFrom * 1000);
        break;
      }
      case 'hunt':
        sfx.evil();
        say(`Three ships home safe! But the Wreckers get one last guess. ${name(s.hunter)}, who is the Lookout?`, { delay: 0.6, interrupt: true });
        break;
      case 'end': {
        const keepers = s.winner === 'keepers';
        keepers ? sfx.fanfare() : sfx.sadTrombone();
        const lookout = s.players.find((p) => p.role === 'lookout');
        const wreckers = list(s.players.filter((p) => p.role === 'wrecker' || p.role === 'ringleader').map((p) => p.name));
        const line = {
          ships: `Three ships safe. The Keepers win! The Wreckers were ${wreckers}.`,
          missed: `Wrong! ${lookout ? `${lookout.name} was the Lookout. ` : ''}The Keepers win!`,
          lookout: `${name(s.huntPick)} was the Lookout! The Wreckers steal the win.`,
          wrecks: `Three ships on the rocks. The Wreckers win! They were ${wreckers}.`,
          storm: `The storm wins it for the Wreckers! They were ${wreckers}.`,
        }[s.reason];
        say(line, { delay: s.reason === 'wrecks' ? 1.2 : 0.8 });
        celebrate(s.winner);
        break;
      }
    }
  },

  draw(ctx, { cur: s, arena, now }) {
    const W = arena.w;
    const H = arena.h;
    const tnow = performance.now();
    const dt = Math.min(0.05, (tnow - (lastNow || tnow)) / 1000);
    lastNow = tnow;
    const T = tnow / 1000;
    const pt = (tnow - phaseAt) / 1000; // seconds into this phase
    if (s.seq !== lastSeq) phaseAt = tnow - 1e6; // joined mid-phase: show it settled

    const wrecks = s.nights.filter((x) => x.result === 'wreck').length;
    const ships = s.nights.filter((x) => x.result === 'safe').length;
    const rv = s.phase === 'reveal' ? (reveal && reveal.cards.length === s.reveal.cards.length ? reveal : { ...s.reveal, at: phaseAt }) : null;
    const rt = rv ? (tnow - rv.at) / 1000 : 0;
    const times = rv ? revealTimes(rv.cards.length) : null;

    // Lamp: lit, flickering while the crew decides, red and out on a wreck.
    let lit = 1;
    let red = 0;
    if (s.phase === 'voyage') lit = 0.75 + 0.25 * Math.sin(T * 7) * Math.sin(T * 3.1);
    if (rv) {
      const done = rt > times.flip(rv.cards.length - 1) + 0.3;
      if (done && !rv.safe) {
        red = 1;
        lit = 0.35 + 0.15 * Math.sin(T * 9);
      }
    }
    if (s.phase === 'end' && s.winner === 'wreckers') {
      red = 1;
      lit = 0.4;
    }

    scenery(ctx, W, H, T, { waiting: !rv && s.phase !== 'end' && s.phase !== 'hunt', lit, red, wrecks: rv && !rv.safe ? wrecks - 1 : wrecks, docked: rv && rv.safe ? ships - 1 : ships, ship: rv ? () => revealShip(ctx, rv, rt, times, T, ships - 1) : null });
    header(ctx, s, W, T);
    track(ctx, s, T);
    stormMeter(ctx, s, W);
    sailors(ctx, s, T, pt);
    if (s.phase === 'voyage') tray(ctx, s, T);
    if (rv) revealCards(ctx, rv, rt, times, T);
    status(ctx, s, rv, rt, times);
    fx.draw(ctx, dt);
    if (s.phase === 'end') {
      if (s.winner === 'keepers' && Math.random() < 0.3) fx.burst(Math.random() * W, -20, 4, { colors: [GOLD, CREAM, '#4cc3ff', '#ff8c42'], kind: 'confetti', speed: [40, 160], angle: Math.PI / 2, spread: 1, life: [2.5, 4], size: [5, 9], gravity: 120, drag: 0.97 });
    }
  },
};

function celebrate(winner) {
  const colors = winner === 'keepers' ? [GOLD, CREAM, '#4cc3ff'] : [RED, '#ff2f6d', '#3a0d12'];
  for (let i = 0; i < 4; i++) fx.burst(300 + i * 330, 300, 30, { colors, kind: 'confetti', speed: [200, 520], life: [1.2, 2.2], size: [5, 9], gravity: 260, angle: -Math.PI / 2, spread: 1.6, delay: i * 0.12 });
}

// ---- Scenery ---------------------------------------------------------------------------------------

function scenery(ctx, W, H, T, { waiting, lit, red, wrecks, docked, ship }) {
  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, SEA_Y);
  sky.addColorStop(0, '#08101e');
  sky.addColorStop(0.7, '#13243d');
  sky.addColorStop(1, '#22395a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, SEA_Y + 2);
  const r = rng(11);
  for (let i = 0; i < 90; i++) {
    const x = r() * W;
    const y = r() * (SEA_Y - 80);
    const a = 0.35 + 0.45 * Math.abs(Math.sin(T * (0.4 + r()) + i));
    ctx.fillStyle = `rgba(255,255,240,${a})`;
    ctx.beginPath();
    ctx.arc(x, y, 0.8 + r() * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // far headland
  ctx.fillStyle = '#0f1c2f';
  ctx.beginPath();
  ctx.moveTo(900, SEA_Y);
  ctx.quadraticCurveTo(1200, SEA_Y - 70, 1460, SEA_Y - 40);
  ctx.quadraticCurveTo(1560, SEA_Y - 60, 1600, SEA_Y - 30);
  ctx.lineTo(1600, SEA_Y);
  ctx.closePath();
  ctx.fill();
  drawSea(ctx, 0, SEA_Y, W, H - SEA_Y, T);

  // the waiting ship on the horizon

  // rocks, with the wrecks so far piled on them
  for (let i = 0; i < Math.min(3, wrecks); i++) drawShip(ctx, ROCKS_X - 30 + i * 46, SHIP_Y + 10 - i * 8, 90, { dir: -1, tilt: -0.5 + i * 0.25, broken: 1, t: 0 });
  drawRock(ctx, ROCKS_X - 40, SHIP_Y + 30, 150, 2);
  drawRock(ctx, ROCKS_X + 60, SHIP_Y + 40, 100, 5);
  drawRock(ctx, ROCKS_X + 10, SHIP_Y + 80, 80, 8);

  // the next ship, waiting offshore
  if (waiting) drawShip(ctx, 1420 + Math.sin(T * 0.3) * 16, SHIP_Y + 10 + Math.sin(T * 1.3) * 3, 100, { dir: -1, t: T });

  // pier, with the ships that came home
  for (let i = 0; i < Math.min(3, docked); i++) drawShip(ctx, PIER_X - 30 + i * 68, SHIP_Y - 12 + Math.sin(T * 1.4 + i) * 2, 80, { dir: -1, t: T + i });
  pier(ctx, T);

  ship?.();

  // cliff and lighthouse
  ctx.fillStyle = '#1a2230';
  ctx.beginPath();
  ctx.moveTo(0, SEA_Y - 30);
  ctx.lineTo(250, SEA_Y - 28);
  ctx.quadraticCurveTo(330, SEA_Y + 10, 320, SEA_Y + 100);
  ctx.quadraticCurveTo(300, H - 80, 360, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  const cg = ctx.createLinearGradient(0, SEA_Y - 30, 0, H);
  cg.addColorStop(0, '#3a4352');
  cg.addColorStop(1, '#151a24');
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#2f5a3a';
  ctx.beginPath();
  ctx.moveTo(0, SEA_Y - 34);
  ctx.lineTo(258, SEA_Y - 32);
  ctx.quadraticCurveTo(270, SEA_Y - 22, 248, SEA_Y - 18);
  ctx.lineTo(0, SEA_Y - 16);
  ctx.closePath();
  ctx.fill();
  drawLighthouse(ctx, 160, SEA_Y - 26, 380, { lit, red, beam: lit > 0.5 ? T * 0.6 : null, t: T });

  // the quay the sailors stand on
  const qx = 330;
  ctx.fillStyle = '#5a3d26';
  ctx.fillRect(qx, FEET - 6, 1600 - qx, 44);
  ctx.fillStyle = '#7a5434';
  ctx.fillRect(qx, FEET - 6, 1600 - qx, 10);
  ctx.strokeStyle = 'rgba(0,0,0,.35)';
  ctx.lineWidth = 2;
  for (let x = qx + 40; x < 1600; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, FEET + 4);
    ctx.lineTo(x, FEET + 38);
    ctx.stroke();
  }
  ctx.fillStyle = '#3b2716';
  for (let x = qx + 20; x < 1600; x += 150) ctx.fillRect(x, FEET + 38, 16, 22);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.strokeRect(qx, FEET - 6, 1600 - qx + 4, 44);
}

function pier(ctx, T) {
  const y = SHIP_Y + 4;
  ctx.fillStyle = '#3b2716';
  for (let i = 0; i < 4; i++) ctx.fillRect(PIER_X - 60 + i * 70, y - 10, 12, 54);
  ctx.fillStyle = '#7a5434';
  roundRect(ctx, PIER_X - 74, y - 18, 260, 16, 4);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  drawLantern(ctx, PIER_X + 176, y - 44, 34, 'lit', T);
}

// ---- Header: title, timer, the five ships, the storm ---------------------------------------------

function header(ctx, s, W, T) {
  outlined(ctx, 'WRECKERS', 340, 80, { size: 56, color: GOLD, font: SERIF, align: 'left', line: 9 });
  const ships = s.nights.filter((x) => x.result === 'safe').length;
  const wrecks = s.nights.filter((x) => x.result === 'wreck').length;
  const sub = s.phase === 'roles' ? `${s.players.length} sailors · ${s.wreckerCount} secret Wreckers` : `${ships} safe · ${wrecks} wrecked · three decides it`;
  outlined(ctx, sub, 344, 120, { size: 22, color: '#c9d4e8', align: 'left', line: 5 });
  if (['roles', 'propose', 'vote', 'voyage', 'hunt'].includes(s.phase)) timer(ctx, W - 130, 92, s.left, s.limit, T);
}

function timer(ctx, x, y, left, limit, T) {
  const urgent = left <= 10;
  const r = 46;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath();
  ctx.arc(x + 3, y + 5, r + 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c9a25a';
  ctx.beginPath();
  ctx.arc(x, y, r + 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = urgent ? `rgb(255,${200 + 30 * Math.sin(T * 8)},${190 + 30 * Math.sin(T * 8)})` : '#f6ecd2';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  const frac = clamp01(left / Math.max(1, limit));
  ctx.fillStyle = urgent ? 'rgba(200,40,58,.25)' : 'rgba(36,65,106,.22)';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, r - 4, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  outlined(ctx, String(left), x, y + 2, { size: 34, color: urgent ? '#c8283a' : '#24416a', stroke: CREAM, font: SERIF, line: 4 });
}

/** The five ships: a medallion each with the crew size; finished nights show how they went. */
function track(ctx, s, T) {
  const r = 46;
  ctx.save();
  ctx.strokeStyle = 'rgba(242,193,78,.35)';
  ctx.lineWidth = 4;
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.moveTo(nightX(0), TRACK_Y);
  ctx.lineTo(nightX(4), TRACK_Y);
  ctx.stroke();
  ctx.restore();
  s.nights.forEach((x, i) => {
    const cx = nightX(i);
    const current = i === s.night && !x.result && s.phase !== 'end';
    ctx.save();
    if (current) {
      ctx.shadowColor = LAMP;
      ctx.shadowBlur = 24 + 8 * Math.sin(T * 3);
    }
    ctx.fillStyle = x.result === 'safe' ? '#1d4a6b' : x.result === 'wreck' ? '#5a1620' : '#efe2c0';
    ctx.beginPath();
    ctx.arc(cx, TRACK_Y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (x.result) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, TRACK_Y, r - 3, 0, Math.PI * 2);
      ctx.clip();
      if (x.result === 'safe') {
        drawSea(ctx, cx - r, TRACK_Y + 12, r * 2, r, T);
        drawShip(ctx, cx, TRACK_Y + 22, 68, { dir: -1, t: T });
      } else {
        drawRock(ctx, cx - 14, TRACK_Y + 34, 56, 2);
        drawShip(ctx, cx + 4, TRACK_Y + 26, 62, { dir: -1, tilt: -0.45, broken: 1 });
      }
      ctx.restore();
    } else {
      outlined(ctx, String(x.size), cx, TRACK_Y - 4, { size: 44, color: current ? '#24416a' : '#6b6050', stroke: '#efe2c0', font: SERIF, line: 2 });
      outlined(ctx, 'crew', cx, TRACK_Y + 28, { size: 16, color: '#6b6050', stroke: '#efe2c0', line: 2 });
    }
    ctx.beginPath();
    ctx.arc(cx, TRACK_Y, r, 0, Math.PI * 2);
    ctx.strokeStyle = current ? LAMP : x.result === 'wreck' ? RED : x.result ? '#7fc8ff' : '#c9a25a';
    ctx.lineWidth = current ? 6 : 4;
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, TRACK_Y, r + 3, 0, Math.PI * 2);
    ctx.stroke();
    outlined(ctx, `Ship ${i + 1}`, cx, TRACK_Y - r - 14, { size: 18, color: current ? LAMP : '#c9d4e8', line: 4 });
    if (x.needs > 1 && !x.result) {
      roundRect(ctx, cx - 52, TRACK_Y + r - 6, 104, 24, 12);
      ctx.fillStyle = '#7a1520';
      ctx.fill();
      outlined(ctx, '2 douses wreck', cx, TRACK_Y + r + 6, { size: 14, color: CREAM, line: 3 });
    }
    // who was on the crew
    if (x.result) {
      const n = x.crew.length;
      x.crew.forEach((id, k) => {
        const p = s.players.find((q) => q.id === id);
        const dx = cx + (k - (n - 1) / 2) * 17;
        ctx.fillStyle = p?.color ?? '#888';
        ctx.beginPath();
        ctx.arc(dx, TRACK_Y + r + 20, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.stroke();
      });
      if (x.result === 'wreck') {
        // how many douses, on a tag across the medallion's rim
        roundRect(ctx, cx - 38, TRACK_Y + r - 14, 76, 22, 11);
        ctx.fillStyle = '#7a1520';
        ctx.fill();
        ctx.strokeStyle = CREAM;
        ctx.lineWidth = 2;
        ctx.stroke();
        outlined(ctx, x.douses === 1 ? '1 douse' : `${x.douses} douses`, cx, TRACK_Y + r - 3, { size: 14, color: CREAM, line: 3 });
      }
    }
  });
}

/** Crews turned down in a row: five clouds; the storm comes when they're all dark. */
function stormMeter(ctx, s, W) {
  const x0 = W - 300;
  const y = 186;
  outlined(ctx, `Crews turned down: ${s.turnedDown}`, W - 130, y - 22, { size: 16, color: '#c9d4e8', line: 4 });
  for (let i = 0; i < s.storm; i++) {
    const x = x0 + 70 + i * 40;
    const on = i < s.turnedDown;
    const last = i === s.storm - 1;
    ctx.fillStyle = on ? '#c9d4e8' : 'rgba(201,212,232,.14)';
    for (const [dx, dy, r] of [[-8, 2, 9], [0, -4, 11], [9, 2, 9]]) {
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (last) {
      ctx.fillStyle = on ? LAMP : 'rgba(242,193,78,.45)';
      ctx.beginPath();
      ctx.moveTo(x + 2, y + 6);
      ctx.lineTo(x - 5, y + 20);
      ctx.lineTo(x + 1, y + 18);
      ctx.lineTo(x - 3, y + 30);
      ctx.lineTo(x + 7, y + 14);
      ctx.lineTo(x + 1, y + 16);
      ctx.closePath();
      ctx.fill();
    }
  }
}

// ---- The sailors on the quay --------------------------------------------------------------------

function sailors(ctx, s, T, pt) {
  const n = s.players.length;
  const end = s.phase === 'end';
  const showCrew = ['propose', 'vote', 'tally', 'voyage', 'reveal'].includes(s.phase);
  const votes = s.phase === 'tally' ? new Map(s.lastVote.votes.map((v) => [v.id, v])) : null;
  s.players.forEach((p, i) => {
    const x = seatX(i, n);
    const onCrew = showCrew && s.crew.includes(p.id);
    const captain = p.id === s.captain && !end && s.phase !== 'hunt' && s.phase !== 'roles';
    const evil = p.role === 'wrecker' || p.role === 'ringleader';
    const bob = Math.sin(T * 2 + i) * 1.5;
    if (onCrew) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,211,107,.35)';
      ctx.beginPath();
      ctx.ellipse(x, FEET + 2, 56, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    const hunted = s.phase === 'end' && p.id === s.huntPick;
    const mood = end ? ((s.winner === 'wreckers') === evil ? 'happy' : 'sad') : evil ? 'sly' : 'happy';
    const size = onCrew ? SAILOR * 1.08 : SAILOR;
    drawSailor(ctx, x, FEET + bob * 0.3, size, p.color, { seed: p.id, hat: evil ? 'hood' : captain ? 'captain' : 'cap', mood, dim: !p.connected });
    // name plate on the quay
    const label = p.name.length > 14 ? `${p.name.slice(0, 13)}…` : p.name;
    outlined(ctx, label, x, FEET + 22, { size: 20, color: p.connected ? CREAM : '#8a93a8', line: 5 });
    if (!p.connected) outlined(ctx, 'away', x, FEET + 44, { size: 15, color: '#8a93a8', line: 4 });

    const above = FEET - size - 36 + bob;
    if (s.phase === 'roles' && s.ready.includes(p.id)) badge(ctx, x, above + 10, '✓', '#4cd97b');
    if (captain) outlined(ctx, 'Captain', x, FEET + 50, { size: 17, color: LAMP, line: 4 });
    if (s.phase === 'vote') {
      if (s.voted.includes(p.id)) drawLantern(ctx, x, above, 44, 'unknown', T);
      else dots(ctx, x, above + 6, T);
    }
    if (votes) {
      const v = votes.get(p.id);
      const k = easeBack(clamp01((pt - 0.2 - i * 0.08) / 0.4));
      if (v && k > 0) {
        ctx.save();
        ctx.translate(x, above + 12);
        ctx.scale(k, k);
        drawLantern(ctx, 0, -12, 50, v.aye ? 'lit' : 'dark', T);
        ctx.restore();
        outlined(ctx, v.aye ? 'AYE' : 'NAY', x, above + 30, { size: 16, color: v.aye ? LAMP : '#9aa4b8', line: 4 });
      }
    }
    if (onCrew && s.phase === 'propose') rope(ctx, x, above + 8);
    if (end || (s.phase === 'hunt' && p.role)) {
      const role = p.role;
      if (role && role !== 'keeper') {
        roundRect(ctx, x - 56, FEET + 34, 112, 26, 13);
        ctx.fillStyle = darken(ROLE_COLOR[role], 0.35);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.stroke();
        outlined(ctx, ROLE_LABEL[role], x, FEET + 47, { size: 16, color: CREAM, line: 3 });
      }
      if (s.phase === 'hunt' && p.id === s.hunter) outlined(ctx, 'guessing…', x, above + 6, { size: 18, color: '#ff8c80', line: 4 });
    }
    if (hunted) {
      ctx.save();
      ctx.strokeStyle = s.reason === 'lookout' ? RED : '#9aa4b8';
      ctx.lineWidth = 5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.ellipse(x, FEET - size * 0.5, 62, size * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      outlined(ctx, s.reason === 'lookout' ? 'Found!' : 'Not the Lookout', x, above - 4, { size: 18, color: s.reason === 'lookout' ? '#ff8c80' : '#c9d4e8', line: 4 });
    }
  });
}

function badge(ctx, x, y, str, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  outlined(ctx, str, x, y + 1, { size: 20, color: CREAM, line: 3 });
}

function dots(ctx, x, y, T) {
  for (let k = 0; k < 3; k++) {
    ctx.fillStyle = `rgba(201,212,232,${0.3 + 0.5 * Math.max(0, Math.sin(T * 4 - k * 0.8))})`;
    ctx.beginPath();
    ctx.arc(x + (k - 1) * 12, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A coil of rope over the head: on the crew. */
function rope(ctx, x, y) {
  ctx.save();
  ctx.strokeStyle = '#c9a25a';
  ctx.lineWidth = 5;
  for (const r of [14, 9]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, 17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// ---- Cards and the ship -------------------------------------------------------------------------

const cardX = (k, n) => 920 + (k - (n - 1) / 2) * (CARD_W + 16);

function tray(ctx, s, T) {
  const n = s.crew.length;
  for (let k = 0; k < n; k++) {
    const x = cardX(k, n);
    if (k < s.played) drawPlayCard(ctx, 'back', x, TRAY_Y, CARD_W, CARD_H, { t: T, rot: (k % 2 ? 1 : -1) * 0.03 });
    else {
      roundRect(ctx, x - CARD_W / 2, TRAY_Y - CARD_H / 2, CARD_W, CARD_H, 10);
      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = 'rgba(201,212,232,.4)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
  }
}

function revealCards(ctx, rv, rt, times, T) {
  const n = rv.cards.length;
  rv.cards.forEach((c, k) => {
    const x = cardX(k, n);
    const q = clamp01((rt - times.flip(k)) / 0.35);
    const face = q >= 0.5;
    const pop = face && c === 'douse' ? 1 + 0.12 * Math.sin(clamp01((rt - times.flip(k) - 0.2) / 0.4) * Math.PI) : 1;
    ctx.save();
    ctx.translate(x, TRAY_Y);
    ctx.scale(pop, pop);
    drawPlayCard(ctx, face ? c : 'back', 0, 0, CARD_W, CARD_H, { t: T, flip: Math.cos(q * Math.PI), glow: face && c === 'douse' ? '#4fa3ff' : null });
    ctx.restore();
  });
}

/** The night's ship sails in from the right: to the pier, or onto the rocks. Drawn under the quay. */
function revealShip(ctx, rv, rt, times, T, slot) {
  const k = clamp01((rt - times.shipFrom) / (times.shipTo - times.shipFrom));
  if (rt < times.shipFrom - 0.2) return;
  const to = rv.safe ? PIER_X - 30 + Math.min(2, slot) * 68 : ROCKS_X + 20;
  const x = 1700 + (to - 1700) * ease(k);
  let tilt = Math.sin(T * 1.5) * 0.03;
  let broken = 0;
  let y = SHIP_Y - 12;
  if (!rv.safe && k >= 1) {
    const hit = clamp01((rt - times.shipTo) / 0.5);
    tilt = -0.5 * ease(hit);
    broken = hit;
    y += 14 * hit;
    if (hit > 0 && hit < 0.12) fx.burst(x - 20, SHIP_Y, 40, { colors: ['#e8f6ff', '#9fd8ff', '#4f7fa6'], kind: 'drop', speed: [150, 480], angle: -Math.PI / 2, spread: 2, life: [0.6, 1.2], size: [4, 8], gravity: 700 });
  }
  if (rv.safe && k >= 1 && rt - times.shipTo < 0.05) fx.burst(x, SHIP_Y - 80, 40, { colors: [GOLD, CREAM, '#7fc8ff'], kind: 'confetti', speed: [150, 420], angle: -Math.PI / 2, spread: 2, life: [1, 2], size: [5, 9], gravity: 300 });
  drawShip(ctx, x, y, rv.safe ? 80 + 50 * (1 - ease(k)) : 130, { dir: -1, tilt, broken, t: T, flag: rv.safe ? '#4cc3ff' : RED });
}

// ---- The status ribbon ---------------------------------------------------------------------------

function status(ctx, s, rv, rt, times) {
  const name = (id) => nameOf(s, id);
  const x = s.nights[s.night];
  let str = '';
  let color = '#24416a';
  switch (s.phase) {
    case 'roles':
      str = 'Check your phone for your secret role';
      break;
    case 'propose':
      str = `Captain ${name(s.captain)}: pick a crew of ${x.size}`;
      if (s.turnedDown === s.storm - 1) color = '#7a1520';
      break;
    case 'vote':
      str = `Vote on your phone: Aye or Nay? (${s.voted.length} of ${s.players.length})`;
      break;
    case 'tally':
      str = s.lastVote.approved ? `Aye, ${s.lastVote.ayes} to ${s.lastVote.nays}: the crew goes up!` : `Nay, ${s.lastVote.ayes} to ${s.lastVote.nays}: turned down`;
      color = s.lastVote.approved ? '#2f6b3f' : '#7a1520';
      break;
    case 'voyage':
      str = `In the tower: light the lamp or douse it (${s.played} of ${s.crew.length})`;
      break;
    case 'reveal': {
      const done = rt > times.shipTo;
      str = !done ? 'The ship comes in…' : rv.safe ? 'Safe in harbor!' : `On the rocks! ${rv.douses === 1 ? '1 douse' : `${rv.douses} douses`}`;
      color = !done ? '#24416a' : rv.safe ? '#2f6b3f' : '#7a1520';
      break;
    }
    case 'hunt':
      str = `Three ships safe, but ${name(s.hunter)} gets one guess: who is the Lookout?`;
      color = '#7a1520';
      break;
    case 'end':
      str = {
        ships: 'Three ships home safe: the Keepers win!',
        missed: 'Wrong guess: the Keepers win!',
        lookout: 'They found the Lookout: the Wreckers win!',
        wrecks: 'Three ships wrecked: the Wreckers win!',
        storm: 'Five crews turned down. The storm wins it for the Wreckers!',
      }[s.reason];
      color = s.winner === 'keepers' ? '#2f6b3f' : '#7a1520';
      break;
  }
  ctx.font = `900 30px ${SERIF}`;
  const w = Math.min(980, ctx.measureText(str).width + 80);
  ribbon(ctx, 920, 318, w, 54, color);
  let size = 30;
  ctx.font = `900 ${size}px ${SERIF}`;
  const tw = ctx.measureText(str).width;
  if (tw > w - 40) size = Math.floor((size * (w - 40)) / tw);
  outlined(ctx, str, 920, 320, { size, color: CREAM, font: SERIF, line: 6 });
  if (s.phase === 'propose' && s.crew.length) {
    outlined(ctx, `Picked so far: ${list(s.crew.map(name))}`, 920, 386, { size: 22, color: lighten('#c9d4e8', 0.2), line: 5 });
  }
  if (s.phase === 'vote') outlined(ctx, `Send ${list(s.crew.map(name))} up the tower?`, 920, 386, { size: 26, color: CREAM, font: SERIF, line: 6 });
  if (s.phase === 'propose' && s.turnedDown === s.storm - 1) outlined(ctx, 'Turn this crew down and the storm wins it for the Wreckers', 920, 418, { size: 20, color: '#ff8c80', line: 5 });
}
