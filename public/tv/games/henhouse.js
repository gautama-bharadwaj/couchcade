// Fox in the Henhouse TV: inside the barn. The Nest (eggs) and the Fence (tunnels, with the powers
// under them) along the top, the Squabble meter between them, the feed sack and a record of every
// round (who served, what was played, and what each of them claimed) across the middle, and the
// whole coop on a perch along the bottom: the Rooster wears the crown, the Keeper holds the key,
// votes go up on signs. Roles stay on the phones until the end, when the foxes drop their
// disguises. Rules are in server/games/henhouse.js; the drawings in public/art/henhouse.js.
//
// The changes between snapshots drive the show (cards dealt from the sack to the Rooster, passed to
// the Keeper, flipped big and dropped on the board), in draw(), so the TV animates even before
// sound is unlocked; onSnapshot only plays sounds and narration.

import {
  STRAW, drawBack, drawCard, drawCrown, drawEgg, drawFeather, drawFox, drawHen, drawKey, drawNest, drawPaw, drawPower, drawTunnel, drawVoteSign,
} from '../../art/henhouse.js';
import { CREAM, INK, SERIF, clamp01, darken, ease, easeBack, lighten, outlined, particles, ribbon, rng, roundRect } from '../../art/cards.js';
import { SEMANTIC } from '../../kit/palette.js';
import { label as klabel, slab } from '../../kit/fx.js';
import { hudCard, lineup, lineupPos, lineupSize, stamp, landTitle, chipTag, badge, voteCount, plain } from './hidden.js';

const CW = 150;
const CH = 213;
// The new look: the barn wall is the board (Nest shelf on top, Fence below), the feed sack and the
// Tossed bucket stand in the yard, the Squabble meter is a perch post with three feathers, the coop
// record runs down the right, and the whole coop stands on the roost along the bottom as pawns.
const BARN = { x: 440, y: 150, w: 720, h: 470 };
const NEST = { x: 470, y: 176, w: 660, h: 150 };
const FENCE = { x: 470, y: 352, w: 660, h: 230 };
const SQ = { x: 1440, y: 470 };
const SACK = { x: 330, y: 590 };
const TOSS = { x: 1250, y: 600 };
const REC = { x: 1190, y: 40, w: 350, h: 92 };
const PERCH_Y = 836;
const HEN = 128;
const CENTER = { x: 800, y: 420 };
const TALLY_Y = 640;
const POWER_TEXT = { peek: 'Peek in the feed sack', sniff: 'Sniff test', pick: 'Pick the next Rooster', chase: 'Chase someone off' };
const POWER_SHORT = { peek: 'Peek', sniff: 'Sniff', pick: 'Pick', chase: 'Chase' };

const nestSlot = (i) => ({ x: NEST.x + 90 + i * 120, y: NEST.y + 82 });
const fenceSlot = (i) => ({ x: FENCE.x + 70 + i * 104, y: FENCE.y + 140 });

// ---- Effects state (TV-local) -------------------------------------------------------------
const fx = particles();
let flights = []; // { kind: 'back' | 'face', card?, from, to, at, dur, k0, k1, spin?, onLand? }
let banner = null;
let seen = null;
let lastNow = 0;
let bgCache = null;
let flip = null; // the played card, big in the middle: { card, at, to, chaos }
let bubbles = new Map(); // player id -> { value, of, at }
let shownEggs = 0;
let shownTunnels = 0;
let chaseAnim = null; // { id, at, x }
let revealAt = -1e9;
let roosterAt = -1e9;
let sniffAnim = null;
let tallyAt = -1e9;

const rnd = (a, b) => a + Math.random() * (b - a);
const nameIn = (s, id) => s.players.find((p) => p.id === id)?.name ?? '?';

function seatX(s, i) {
  return lineupPos(s.players.length, i, { y: PERCH_Y }).x;
}
const seatOf = (s, id) => {
  const i = Math.max(0, s.players.findIndex((p) => p.id === id));
  return { x: seatX(s, i), y: PERCH_Y - lineupSize(s.players.length) * 0.6 };
};
const above = (s, id, dy = 150) => {
  const p = seatOf(s, id);
  return { x: p.x, y: p.y - dy * 0.75 };
};

function say(text, color, sub, dur = 2400) {
  banner = { text, sub, color, at: performance.now(), dur };
}

function fly(kind, from, to, at, dur, o = {}) {
  flights.push({ kind, from, to, at, dur, k0: 1, k1: 1, ...o });
}

function onChange(prev, s, now) {
  // Cards to the Rooster.
  if (s.phase === 'rooster' && prev.phase !== 'rooster') {
    for (let i = 0; i < 3; i++) fly('back', SACK, { x: above(s, s.rooster, 160).x + (i - 1) * 34, y: above(s, s.rooster, 160).y }, now + i * 160, 520, { k0: 0.5, k1: 0.42, hop: 120 });
  }
  // One tossed, two passed to the Keeper.
  if (s.phase === 'keeper' && prev.phase === 'rooster') {
    const r = above(s, s.rooster, 160);
    fly('back', r, TOSS, now, 520, { k0: 0.42, k1: 0.36, hop: 80, spin: 0.4 });
    for (let i = 0; i < 2; i++) fly('back', r, { x: above(s, s.keeper, 160).x + (i - 0.5) * 34, y: above(s, s.keeper, 160).y }, now + 200 + i * 120, 560, { k0: 0.42, k1: 0.42, hop: 120 });
  }
  const rec = s.history.at(-1);
  const prevLen = prev.history.length;
  if (s.history.length > prevLen && rec) {
    if (rec.result === 'egg' || rec.result === 'tunnel') {
      const from = above(s, rec.keeper, 160);
      fly('back', from, TOSS, now, 480, { k0: 0.42, k1: 0.36, hop: 60, spin: -0.3 });
      flip = { card: rec.result, from, at: now, chaos: false };
    } else if (rec.result === 'chaos') {
      flip = { card: rec.card, from: SACK, at: now + 200, chaos: true };
    } else if (rec.result === 'buried') {
      const from = above(s, rec.keeper, 160);
      for (let i = 0; i < 2; i++) fly('back', from, TOSS, now + i * 120, 520, { k0: 0.42, k1: 0.36, hop: 70 });
      say('Buried!', '#6b4226', 'Nothing played. The Squabble meter goes up', 2400);
    }
  }
  if (s.phase === 'tally' && prev.phase !== 'tally' && s.votes) {
    const v = s.votes;
    tallyAt = now;
  }
  if (s.squabble > prev.squabble) {
    const i = s.squabble - 1;
    const to = { x: SQ.x - 52 + i * 52, y: SQ.y + 40 };
    fx.burst(to.x, to.y, 14, { colors: ['#fffaf0', '#efe2c4'], kind: 'confetti', speed: [80, 260], life: [0.6, 1.2], size: [4, 7], gravity: 160 });
  }
  if (s.phase === 'power' && prev.phase !== 'power' && s.power) say(POWER_TEXT[s.power], '#8a5a12', `${nameIn(s, s.rooster)} uses a fox power`, 2600);
  if (s.phase === 'view' && prev.phase !== 'view' && s.view?.kind === 'peek') say(POWER_TEXT.peek, '#8a5a12', `Only ${nameIn(s, s.rooster)} sees the next three cards`, 2600);
  if (s.phase === 'view' && prev.phase !== 'view' && s.view?.kind === 'sniff') sniffAnim = { id: s.view.target, at: now };
  if (s.phase === 'bury' && prev.phase !== 'bury') say('Bury both?', '#6b4226', `${nameIn(s, s.keeper)} asks. ${nameIn(s, s.rooster)} decides`, 2600);
  if (s.last?.kind === 'buryNo' && prev.last?.seq !== s.last.seq) say('No burying!', '#b8323a', `${nameIn(s, s.rooster)} says play a card`, 2200);
  if (s.last?.kind === 'pick' && prev.last?.seq !== s.last.seq) say('A picked Rooster', '#8a5a12', `${nameIn(s, s.last.rooster)} picks ${nameIn(s, s.last.target)}`, 2400);
  for (const p of s.players) {
    const was = prev.players.find((q) => q.id === p.id);
    if (was?.alive && !p.alive) {
      const at = seatOf(s, p.id);
      chaseAnim = { id: p.id, at: now, x: at.x };
      fx.burst(at.x, at.y, 40, { colors: ['#fffaf0', '#efe2c4'], kind: 'confetti', speed: [120, 420], life: [0.8, 1.6], size: [5, 9], gravity: 260 });
      say(`${plain(p.name)} is chased off!`, '#6b4226', 'Out of the coop for good', 2800);
    }
  }
  if (s.rooster && s.rooster !== prev.rooster) roosterAt = now;
  // Claims: a speech bubble with what they said.
  if (rec) {
    const prevRec = prev.history.find((h) => h.n === rec.n);
    for (const [id, v] of Object.entries(rec.claims ?? {})) {
      if (prevRec?.claims?.[id] === undefined && v !== 'quiet') bubbles.set(id, { value: v, of: id === rec.rooster ? 3 : 2, at: now });
    }
  }
  if (s.phase === 'over' && prev.phase !== 'over') {
    revealAt = now + 600;
  }
}

export default {
  onSnapshot(prev, s, audio) {
    const { sfx, say: speak, pick } = audio;
    if (!prev) {
      sfx.chime();
      speak(pick([
        'Welcome to the henhouse. Look at your phone for your secret card, and keep it to yourself. Some of you are foxes.',
        'Evening, chickens. Check your secret card. There are foxes in this coop.',
      ]), { delay: 0.8 });
      return;
    }
    const nm = (id) => nameIn(s, id);
    const changed = s.last && s.last.seq !== prev.last?.seq ? s.last : null;
    if (s.phase === 'nominate' && prev.phase !== 'nominate' && s.rooster) {
      sfx.click();
      const crowd = s.squabble === s.squabbleMax - 1 ? ' One more failed vote and the coop panics.' : '';
      speak(`${nm(s.rooster)} is the Rooster. Pick a Keeper.${crowd}`, { delay: 0.3 });
    }
    if (s.phase === 'vote' && prev.phase !== 'vote') {
      sfx.swish();
      speak(pick([`${nm(s.rooster)} picks ${nm(s.nominee)}. Everybody vote!`, `Rooster ${nm(s.rooster)}, Keeper ${nm(s.nominee)}. Yes or no?`]));
    }
    if (s.phase === 'vote' && s.voted.length > prev.voted.length) sfx.tick();
    if (s.phase === 'tally' && prev.phase !== 'tally' && s.votes) {
      const v = s.votes;
      sfx.drumroll(0.8);
      setTimeout(() => (v.passed ? sfx.jingle() : sfx.buzz()), 900);
      speak(v.passed ? `Voted in, ${v.yes.length} to ${v.no.length}.` : `Voted down, ${v.no.length} to ${v.yes.length}.${s.squabble >= 1 && s.squabble < s.squabbleMax ? ' The coop is squabbling.' : ''}`, { delay: 1 });
    }
    if (s.phase === 'rooster' && prev.phase !== 'rooster') sfx.shuffle(3);
    if (s.phase === 'keeper' && prev.phase === 'rooster') sfx.whoosh();
    const rec = s.history.at(-1);
    if (s.history.length > prev.history.length && rec) {
      if (rec.result === 'chaos') {
        sfx.alarm();
        speak(`Three failed votes! Coop chaos! The top card is ${rec.card === 'egg' ? 'an egg' : 'a tunnel'}.`, { interrupt: true });
      } else if (rec.result === 'buried') {
        sfx.thud(0.6);
        speak('Both cards buried. Nothing is played.');
      } else {
        sfx.drumroll(0.9);
        setTimeout(() => (rec.result === 'egg' ? sfx.chime() : sfx.evil()), 1000);
        const lines = rec.result === 'egg'
          ? [`An egg for the nest!`, `${nm(rec.keeper)} lays an egg.`, 'An egg! Lovely.']
          : [`A tunnel under the fence!`, `${nm(rec.keeper)} plays a tunnel. Hmm.`, 'A tunnel! Something smells foxy.'];
        speak(pick(lines), { delay: 1.1 });
      }
      if (rec.result === 'tunnel' || rec.result === 'chaos') {
        if (s.tunnels === s.bossLock) speak('Three tunnels dug. From now on, if the Boss Fox is voted in as Keeper, the foxes win!', { delay: 3.2 });
        if (s.tunnels === s.buryFrom) speak('Five tunnels. The Keeper may now ask to bury both cards.', { delay: 3.2 });
      }
    }
    if (s.phase === 'power' && prev.phase !== 'power' && s.power) {
      sfx.sting();
      const what = { sniff: 'a sniff test. Pick someone, and see their team.', pick: 'to pick the next Rooster.', chase: 'to chase someone out of the coop. Choose carefully!' }[s.power];
      speak(`${nm(s.rooster)} gets ${what}`, { delay: 0.4 });
    }
    if (s.phase === 'view' && prev.phase !== 'view' && s.view) {
      sfx.whisper();
      speak(s.view.kind === 'peek' ? `${nm(s.rooster)} peeks at the next three cards.` : `${nm(s.rooster)} sniffs ${nm(s.view.target)}.`);
    }
    if (changed?.kind === 'pick') speak(`${nm(changed.rooster)} picks ${nm(changed.target)} as the next Rooster.`);
    for (const p of s.players) {
      const was = prev.players.find((q) => q.id === p.id);
      if (was?.alive && !p.alive) {
        sfx.slam();
        speak(`${nm(s.rooster)} chases ${p.name} out of the coop!`, { interrupt: true });
      }
    }
    if (s.phase === 'bury' && prev.phase !== 'bury') {
      sfx.doorCreak();
      speak(`${nm(s.keeper)} wants to bury both cards. ${nm(s.rooster)}, what do you say?`);
    }
    if (changed?.kind === 'buryNo') speak(`${nm(changed.rooster)} says no. Play a card.`);
    if (changed?.kind === 'claim' && changed.value !== 'quiet') {
      sfx.quack?.();
      const of = changed.role === 'rooster' ? 3 : 2;
      const eggs = changed.value;
      const t = of - eggs;
      const what = !t ? `all eggs` : !eggs ? `all tunnels` : `${eggs} egg${eggs > 1 ? 's' : ''} and ${t} tunnel${t > 1 ? 's' : ''}`;
      speak(`${nm(changed.id)} says ${changed.role === 'rooster' ? 'they drew' : 'they got'} ${what}.`);
    }
    if (s.squabble > prev.squabble && s.squabble < s.squabbleMax) sfx.quack?.();
    if (s.phase === 'over' && prev.phase !== 'over') {
      sfx.drumroll(1.2);
      setTimeout(() => (s.winner === 'hens' ? sfx.fanfare() : sfx.evil()), 1300);
      const boss = s.players.find((p) => p.role === 'boss');
      speak(`${s.winner === 'hens' ? 'The hens win!' : 'The foxes win!'} ${s.why} ${boss && !s.why.includes(boss.name) ? `The Boss Fox was ${boss.name}.` : ''}`, { delay: 1.4, interrupt: true });
    }
    const timed = ['nominate', 'vote', 'rooster', 'keeper', 'bury', 'power'].includes(s.phase);
    if (timed && s.left !== prev.left && s.left <= 5 && s.left > 0) sfx.tick();
  },

  draw(ctx, { cur: s, arena, now }) {
    const W = arena.w;
    const H = arena.h;
    const dt = Math.min(0.05, (now - (lastNow || now)) / 1000);
    lastNow = now;

    if (!seen || (seen.last?.seq ?? 0) > (s.last?.seq ?? 0) || s.round < (seen.round ?? 0)) {
      flights = [];
      banner = null;
      flip = null;
      bubbles = new Map();
      chaseAnim = null;
      sniffAnim = null;
      fx.clear();
      shownEggs = s.eggs;
      shownTunnels = s.tunnels;
      revealAt = s.phase === 'over' ? now : -1e9;
    } else if (seen !== s) {
      onChange(seen, s, now);
    }
    seen = s;

    background(ctx, W, H);
    nestBoard(ctx, s, now);
    squabble(ctx, s, now);
    fenceBoard(ctx, s, now);
    sack(ctx, s, now);
    record(ctx, s, now);
    perch(ctx, s, now);
    drawFlights(ctx, s, now);
    drawFlip(ctx, s, now);
    fx.draw(ctx, dt);
    drawBubbles(ctx, s, now);
    if (s.phase === 'roles') rolesSign(ctx, s, now);
    drawBanner(ctx, now);
    if (s.phase === 'over') winner(ctx, s, now);
    else header(ctx, s, now);
  },
};

// ---- The barn ---------------------------------------------------------------------------------

function background(ctx, W, H) {
  if (!bgCache) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    const R = rng(7);
    // Dusk sky and hills.
    const sky = g.createLinearGradient(0, 0, 0, 620);
    sky.addColorStop(0, '#2a1838');
    sky.addColorStop(0.6, '#5a3050');
    sky.addColorStop(1, '#b0645a');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, 640);
    g.fillStyle = '#3a2440';
    g.beginPath();
    g.moveTo(0, 560);
    g.quadraticCurveTo(300, 470, 620, 540);
    g.quadraticCurveTo(1000, 480, 1300, 530);
    g.quadraticCurveTo(1480, 500, W, 520);
    g.lineTo(W, 640);
    g.lineTo(0, 640);
    g.fill();
    // Poplars.
    g.fillStyle = '#2a1a30';
    for (const [x, h] of [[150, 190], [210, 150], [1330, 170], [1540, 200]]) {
      g.beginPath();
      g.ellipse(x, 600 - h / 2, 26, h / 2, 0, 0, Math.PI * 2);
      g.fill();
    }
    // The yard: packed earth with straw.
    const yg = g.createLinearGradient(0, 600, 0, H);
    yg.addColorStop(0, '#8a6430');
    yg.addColorStop(1, '#5a3e1c');
    g.fillStyle = yg;
    g.fillRect(0, 610, W, H - 610);
    g.strokeStyle = 'rgba(255,235,170,.3)';
    g.lineWidth = 2;
    for (let i = 0; i < 360; i++) {
      const x = R() * W;
      const y = 620 + R() * (H - 620);
      const a = R() * Math.PI;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * 14, y + Math.sin(a) * 4);
      g.stroke();
    }
    // The barn: red planks, white trim, a pitched roof.
    const B = BARN;
    g.fillStyle = '#4a1e1e';
    g.beginPath();
    g.moveTo(B.x - 50, B.y + 20);
    g.lineTo(B.x + B.w / 2, B.y - 70);
    g.lineTo(B.x + B.w + 50, B.y + 20);
    g.closePath();
    g.fill();
    g.strokeStyle = '#efe2c8';
    g.lineWidth = 8;
    g.stroke();
    for (let x = B.x; x < B.x + B.w; x += 40) {
      const tone = 0.85 + R() * 0.2;
      g.fillStyle = mixc('#8a2a24', tone);
      g.fillRect(x, B.y, 40, B.h);
      g.fillStyle = 'rgba(0,0,0,.25)';
      g.fillRect(x, B.y, 3, B.h);
    }
    g.strokeStyle = '#efe2c8';
    g.lineWidth = 8;
    g.strokeRect(B.x, B.y, B.w, B.h);
    // Shelf under the nests.
    g.fillStyle = '#5e3c20';
    roundRect(g, NEST.x, NEST.y + 112, NEST.w, 16, 6);
    g.fill();
    // The roost beam behind the pawns.
    g.fillStyle = 'rgba(0,0,0,.3)';
    roundRect(g, 90, PERCH_Y + 6, W - 180, 18, 8);
    g.fill();
    g.fillStyle = '#6e4a26';
    roundRect(g, 90, PERCH_Y - 4, W - 180, 16, 8);
    g.fill();
    // The squabble perch post.
    g.fillStyle = '#5e3c20';
    g.fillRect(SQ.x - 8, SQ.y, 16, 170);
    roundRect(g, SQ.x - 80, SQ.y - 6, 160, 16, 6);
    g.fill();
    bgCache = c;
  }
  ctx.drawImage(bgCache, 0, 0);
}

function mixc(hex, k) {
  const v = [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)));
  return `rgb(${v.join(',')})`;
}

function board(ctx, b, fill = '#e9d6ac') {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  roundRect(ctx, b.x + 6, b.y + 10, b.w, b.h, 18);
  ctx.fill();
  const grd = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  grd.addColorStop(0, lighten(fill, 0.1));
  grd.addColorStop(1, darken(fill, 0.12));
  ctx.fillStyle = grd;
  roundRect(ctx, b.x, b.y, b.w, b.h, 18);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.35)';
  ctx.lineWidth = 2;
  roundRect(ctx, b.x + 8, b.y + 8, b.w - 16, b.h - 16, 12);
  ctx.stroke();
  ctx.restore();
}

function fit(ctx, str, w) {
  if (ctx.measureText(str).width <= w) return str;
  let t = str;
  while (t.length > 3 && ctx.measureText(`${t}…`).width > w) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

const PHASE_LINE = {
  roles: () => 'Look at your secret card',
  nominate: (s) => `${nameIn(s, s.rooster)} is the Rooster: pick a Keeper`,
  vote: (s) => `Vote: ${nameIn(s, s.rooster)} + ${nameIn(s, s.nominee)}?`,
  tally: (s) => (s.votes?.passed ? 'Voted in!' : 'Voted down'),
  rooster: (s) => `${nameIn(s, s.rooster)} is tossing a card`,
  keeper: (s) => `${nameIn(s, s.keeper)} is playing a card`,
  bury: (s) => `Bury both? ${nameIn(s, s.rooster)} decides`,
  enact: (s) => (s.history.at(-1)?.result === 'buried' ? 'Both cards buried' : s.history.at(-1)?.result === 'egg' ? 'An egg for the nest!' : 'A tunnel under the fence!'),
  chaos: () => 'Coop chaos!',
  power: (s) => `${nameIn(s, s.rooster)}: ${POWER_TEXT[s.power] ?? 'a power'}`,
  view: (s) => (s.view?.kind === 'peek' ? `${nameIn(s, s.rooster)} peeks in the feed sack` : `${nameIn(s, s.rooster)} sniffs ${nameIn(s, s.view?.target)}`),
  chased: (s) => `${nameIn(s, s.chased)} is chased off`,
  over: (s) => (s.winner === 'hens' ? 'The hens win!' : 'The foxes win!'),
};
const TIMED = new Set(['roles', 'nominate', 'vote', 'rooster', 'keeper', 'bury', 'power']);

const HUD_TITLE = {
  roles: () => 'What hatched?',
  nominate: (s) => `${plain(nameIn(s, s.rooster))} picks a Keeper`,
  vote: (s) => `${plain(nameIn(s, s.rooster))} + ${plain(nameIn(s, s.nominee))}?`,
  tally: (s) => `${plain(nameIn(s, s.rooster))} + ${plain(nameIn(s, s.nominee))}?`,
  rooster: (s) => `${plain(nameIn(s, s.rooster))} tosses one`,
  keeper: (s) => `${plain(nameIn(s, s.keeper))} plays one`,
  bury: () => 'Bury both?',
  enact: (s) => (s.history.at(-1)?.result === 'buried' ? 'Both buried' : s.history.at(-1)?.result === 'egg' ? 'An egg!' : 'A tunnel!'),
  chaos: () => 'Coop chaos!',
  power: (s) => POWER_TEXT[s.power] ?? 'A power',
  view: (s) => (s.view?.kind === 'peek' ? 'Peek in the sack' : 'Sniff test'),
  chased: (s) => `${plain(nameIn(s, s.chased))} is chased off`,
};
const KICKER = { roles: 'Secret cards', nominate: 'Rooster picks', vote: 'votes', tally: 'votes', rooster: 'Pass the cards', keeper: 'Pass the cards', bury: 'Pass the cards', enact: 'Played', chaos: 'Squabble 3 of 3', power: 'Fox power', view: 'Fox power', chased: 'Chased off' };

function header(ctx, s, now) {
  let sub = (PHASE_LINE[s.phase] ?? (() => ''))(s);
  if (s.phase === 'vote') sub = `${s.voted.length} of ${s.players.filter((p) => p.alive).length} voted · Squabble ${s.squabble} of ${s.squabbleMax}`;
  else if (s.phase === 'roles') sub = `${s.players.filter((p) => p.ready).length} of ${s.players.length} ready · ${s.foxes + 1} foxes in the coop`;
  else if (s.phase === 'tally') sub = s.votes?.passed ? 'Voted in!' : 'Voted down';
  else if (s.phase === 'chaos') sub = 'The top card of the feed sack gets played';
  else if (s.phase === 'nominate' || s.phase === 'rooster' || s.phase === 'keeper') sub = s.log.at(-1) ?? '';
  hudCard(ctx, {
    kicker: `Round ${Math.max(1, s.round ?? 1)} · ${KICKER[s.phase] ?? ''}`,
    title: (HUD_TITLE[s.phase] ?? (() => ''))(s),
    sub,
    left: TIMED.has(s.phase) ? s.left : null,
    limit: s.limit || 60,
    w: 380,
  });
}

// "FOX IN THE HENHOUSE" painted on a plank, with a fox peeking over it.

function nestBoard(ctx, s, now) {
  wallChip(ctx, 'Nest', `${s.eggs} of ${s.eggsToWin} eggs`, NEST.x + 10, NEST.y + 4);
  const landing = flip?.card === 'egg' ? flip : null;
  for (let i = 0; i < s.eggsToWin; i++) {
    const p = nestSlot(i);
    drawNest(ctx, p.x, p.y + 30, 92, i + 2);
    const filled = i < s.eggs && !(landing && i === s.eggs - 1 && now < landing.at + 1900);
    if (filled) {
      const wob = i === s.eggs - 1 ? Math.sin(now / 220) * 0.04 * clamp01(1 - (now - (landing?.at ?? 0) - 1900) / 1500) : 0;
      ctx.save();
      ctx.translate(p.x, p.y + 4);
      ctx.rotate(wob);
      drawEgg(ctx, 0, 0, 62);
      ctx.restore();
    } else {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = '#6b4a2b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 4, 22, 30, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      if (i === s.eggsToWin - 1) outlined(ctx, 'WIN', p.x, p.y + 6, { size: 20, color: CREAM, stroke: INK, weight: 900, line: 4 });
    }
  }
}

function squabble(ctx, s, now) {
  // Three feathers hang on hooks from the perch post; each failed vote lights one (ember edge).
  for (let i = 0; i < s.squabbleMax; i++) {
    const x = SQ.x - 52 + i * 52;
    const y = SQ.y + 34;
    const on = i < s.squabble;
    ctx.save();
    ctx.strokeStyle = '#2a1a10';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, SQ.y + 8);
    ctx.lineTo(x, y - 14);
    ctx.stroke();
    if (on) {
      ctx.shadowColor = SEMANTIC.danger.ember;
      ctx.shadowBlur = 16;
    }
    ctx.globalAlpha = on ? 1 : 0.35;
    drawFeather(ctx, x, y + 6, 40, on ? '#fffaf0' : '#d8c8b0', Math.PI / 2 + Math.sin(now / 400 + i) * 0.12);
    ctx.restore();
  }
  klabel(ctx, `Squabble ${s.squabble} of ${s.squabbleMax}`, SQ.x, SQ.y + 100, { size: 20, font: 'display', color: CREAM, stroke: INK, lw: 6 });
  if (s.squabble === s.squabbleMax - 1) klabel(ctx, 'one more and the coop panics', SQ.x, SQ.y + 128, { size: 16, color: CREAM, stroke: INK, lw: 5, alpha: 0.6 + 0.4 * Math.sin(now / 200) });
}

function wallChip(ctx, title, sub, x, y) {
  const tw = 8 + klabelW(ctx, title, 24, true) + 12 + klabelW(ctx, sub, 18, false) + 20;
  slab(ctx, x, y, tw, 38, 19, 'rgba(16,10,22,.88)', { lip: 0, cast: false });
  klabel(ctx, title, x + 16, y + 20, { size: 24, font: 'display', color: CREAM, align: 'left' });
  klabel(ctx, sub, x + 20 + klabelW(ctx, title, 24, true) + 6, y + 20, { size: 18, color: CREAM, align: 'left' });
}

function klabelW(ctx, str, size, display) {
  ctx.save();
  ctx.font = display ? `400 ${size}px "Bagel Fat One", sans-serif` : `700 ${size}px "Atkinson Hyperlegible", sans-serif`;
  const w = ctx.measureText(str).width;
  ctx.restore();
  return w;
}

function fenceBoard(ctx, s, now) {
  wallChip(ctx, 'Fence', `${s.tunnels} of ${s.tunnelsToWin} tunnels`, FENCE.x + 10, FENCE.y + 4);
  // Pickets.
  ctx.save();
  for (let x = FENCE.x + 22; x < FENCE.x + FENCE.w - 20; x += 29) {
    ctx.fillStyle = '#f3ead6';
    ctx.beginPath();
    ctx.moveTo(x, FENCE.y + 112);
    ctx.lineTo(x, FENCE.y + 62);
    ctx.lineTo(x + 10, FENCE.y + 52);
    ctx.lineTo(x + 20, FENCE.y + 62);
    ctx.lineTo(x + 20, FENCE.y + 112);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(26,20,32,.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.fillStyle = '#e6dcc4';
  ctx.fillRect(FENCE.x + 16, FENCE.y + 72, FENCE.w - 32, 9);
  ctx.fillRect(FENCE.x + 16, FENCE.y + 96, FENCE.w - 32, 9);
  // Soil.
  const sg = ctx.createLinearGradient(0, FENCE.y + 110, 0, FENCE.y + FENCE.h - 10);
  sg.addColorStop(0, '#7a4a2a');
  sg.addColorStop(1, '#4a2a16');
  ctx.fillStyle = sg;
  roundRect(ctx, FENCE.x + 12, FENCE.y + 110, FENCE.w - 24, FENCE.h - 122, 10);
  ctx.fill();
  ctx.restore();
  const landing = flip?.card === 'tunnel' ? flip : null;
  // The Boss Fox danger zone: from the third tunnel on.
  const lockX = (fenceSlot(s.bossLock - 1).x + fenceSlot(s.bossLock).x) / 2;
  ctx.save();
  // The Boss line: a cream/ink hazard dash that glows ember once it's live.
  if (s.tunnels >= s.bossLock) {
    ctx.shadowColor = SEMANTIC.danger.ember;
    ctx.shadowBlur = 14;
  }
  ctx.strokeStyle = CREAM;
  ctx.setLineDash([10, 8]);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(lockX, FENCE.y + 46);
  ctx.lineTo(lockX, FENCE.y + FENCE.h - 14);
  ctx.stroke();
  ctx.restore();
  drawPower(ctx, 'boss', lockX, FENCE.y + 52, 34);
  for (let i = 0; i < s.tunnelsToWin; i++) {
    const p = fenceSlot(i);
    const filled = i < s.tunnels && !(landing && i === s.tunnels - 1 && now < landing.at + 1900);
    if (filled) {
      const fresh = i === s.tunnels - 1 ? 0.5 + 0.5 * Math.sin(now / 500) : 0.6;
      drawTunnel(ctx, p.x, p.y + 4, 98, { fresh });
      drawPaw(ctx, p.x - 30, p.y + 52, 14, 'rgba(20,10,5,.6)', -0.4);
      drawPaw(ctx, p.x + 26, p.y + 48, 14, 'rgba(20,10,5,.6)', 0.3);
    } else {
      const power = s.track[i];
      if (power) {
        drawPower(ctx, power, p.x, p.y + 10, 58);
        outlined(ctx, POWER_SHORT[power], p.x, p.y + 56, { size: 16, color: '#ffe8c2', stroke: INK, weight: 900, line: 4 });
      } else if (i === s.tunnelsToWin - 1) {
        drawFox(ctx, p.x, p.y + 6, 70, '#b8323a', { grin: true });
        outlined(ctx, 'WIN', p.x, p.y + 56, { size: 18, color: CREAM, stroke: INK, weight: 900, line: 4 });
      } else {
        ctx.save();
        ctx.globalAlpha = 0.3;
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = '#e9d6ac';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + 12, 34, 18, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }
  // The bury mark, on the fifth slot.
  const b = fenceSlot(s.buryFrom - 1);
  drawPower(ctx, 'bury', b.x + 44, b.y - 48, 30);
}

function sack(ctx, s, now) {
  // The feed sack (the draw pile), and the tossed cards beside it.
  ctx.save();
  ctx.translate(SACK.x, SACK.y);
  const sway = Math.sin(now / 900) * 0.02;
  ctx.rotate(sway);
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath();
  ctx.ellipse(4, 54, 58, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-42, -30);
  ctx.quadraticCurveTo(-64, 50, 0, 54);
  ctx.quadraticCurveTo(64, 50, 42, -30);
  ctx.quadraticCurveTo(0, -18, -42, -30);
  const grd = ctx.createLinearGradient(0, -40, 0, 54);
  grd.addColorStop(0, '#d8b77c');
  grd.addColorStop(1, '#9a7442');
  ctx.fillStyle = grd;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-40, -30);
  ctx.lineTo(-26, -52);
  ctx.lineTo(0, -40);
  ctx.lineTo(26, -52);
  ctx.lineTo(40, -30);
  ctx.fillStyle = '#c9a66b';
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#7a5a22';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-36, -28);
  ctx.quadraticCurveTo(0, -18, 36, -28);
  ctx.stroke();
  outlined(ctx, String(s.deck), 0, 14, { size: 30, color: CREAM, stroke: INK, font: SERIF, line: 6 });
  ctx.restore();
  outlined(ctx, 'feed sack', SACK.x, SACK.y + 72, { size: 15, color: '#ecc9a0', stroke: 'rgba(0,0,0,.6)', weight: 800 });
  const n = Math.min(4, s.discard);
  for (let i = 0; i < n; i++) drawBack(ctx, TOSS.x + i * 2, TOSS.y - i * 2, 48, 68, { rot: (i % 2 ? 0.12 : -0.1) });
  if (!n) {
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = 'rgba(236,201,160,.4)';
    ctx.lineWidth = 2;
    roundRect(ctx, TOSS.x - 24, TOSS.y - 34, 48, 68, 8);
    ctx.stroke();
    ctx.restore();
  }
  outlined(ctx, `tossed ${s.discard}`, TOSS.x, SACK.y + 72, { size: 15, color: '#ecc9a0', stroke: 'rgba(0,0,0,.6)', weight: 800 });
}

// The record: one ticket per round that played (or buried) a card, newest on the right.
function record(ctx, s, now) {
  ctx.save();
  const list = s.history.slice(-4);
  if (!list.length) {
    slab(ctx, REC.x, REC.y, REC.w, 64, 16, 'rgba(16,10,22,.82)', { lip: 0, cast: false });
    klabel(ctx, 'Coop record: each round shows here', REC.x + REC.w / 2, REC.y + 32, { size: 18, color: CREAM, maxW: REC.w - 20 });
    ctx.restore();
    return;
  }
  const tw = REC.w;
  const over = s.phase === 'over';
  list.forEach((h, k) => {
    const x = REC.x;
    const y = REC.y + k * (REC.h + 8);
    const fresh = clamp01((now - (flip && h === s.history.at(-1) ? flip.at + 1900 : -1e9)) / 400);
    ctx.save();
    ctx.globalAlpha = h === s.history.at(-1) && flip ? fresh : 1;
    ctx.fillStyle = '#f3e3bd';
    roundRect(ctx, x, y, tw, REC.h, 10);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    outlined(ctx, `#${h.n}`, x + 10, y + 18, { size: 16, color: '#6b4a2b', stroke: 'rgba(0,0,0,0)', align: 'left', weight: 900, line: 0 });
    // Result.
    const rx = x + tw - 40;
    const ry = y + REC.h / 2;
    if (h.result === 'egg') drawEgg(ctx, rx, ry, 40);
    else if (h.result === 'tunnel') drawTunnel(ctx, rx, ry, 52);
    else if (h.result === 'chaos') {
      if (h.card === 'egg') drawEgg(ctx, rx, ry, 34);
      else drawTunnel(ctx, rx, ry, 44);
    } else drawPower(ctx, 'bury', rx, ry, 40);
    if (h.result === 'chaos') {
      klabel(ctx, 'Chaos', x + 130, y + 36, { size: 28, font: 'display', color: INK });
      klabel(ctx, 'top card played', x + 130, y + 66, { size: 15, color: '#6b4a2b' });
    } else {
      line(ctx, s, h, 'rooster', h.rooster, x + 40, y + 28, over);
      line(ctx, s, h, 'keeper', h.keeper, x + 40, y + 64, over);
    }
    ctx.restore();
  });
  ctx.restore();
}

function line(ctx, s, h, role, id, x, y, over) {
  const p = s.players.find((q) => q.id === id);
  if (role === 'rooster') drawCrown(ctx, x + 10, y, 20);
  else drawKey(ctx, x + 10, y, 22, -0.4);
  ctx.font = '800 15px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(fit(ctx, plain(p?.name ?? '?'), 96), x + 24, y);
  const c = h.claims?.[id];
  const of = role === 'rooster' ? 3 : 2;
  const cx = x + 128;
  if (c === undefined) {
    outlined(ctx, '…', cx + 20, y - 2, { size: 16, color: '#9a7a5a', stroke: 'rgba(0,0,0,0)', weight: 900, line: 0 });
  } else if (c === 'quiet') {
    outlined(ctx, 'quiet', cx + 4, y, { size: 13, color: '#9a7a5a', stroke: 'rgba(0,0,0,0)', weight: 800, align: 'left', line: 0 });
  } else {
    for (let i = 0; i < of; i++) {
      if (i < c) drawEgg(ctx, cx + 6 + i * 20, y, 19);
      else drawTunnel(ctx, cx + 6 + i * 20, y + 1, 24);
    }
  }
  // At the end, the truth: a tick for an honest claim, a cross for a fib.
  if (over && h.truth && typeof c === 'number') {
    const cards = role === 'rooster' ? h.truth.drew : h.truth.passed;
    const real = (cards ?? []).filter((k) => k === 'egg').length;
    const honest = real === c;
    outlined(ctx, honest ? '✓' : '✗', x + 204, y, { size: 18, color: INK, stroke: CREAM, weight: 900, line: 3 });
  }
}

// ---- The coop -------------------------------------------------------------------------------

function perch(ctx, s, now) {
  const revealing = s.phase === 'over' && now >= revealAt;
  const t = now / 1000;
  const pos = lineup(ctx, s.players, t, (p, i) => {
    const isRooster = s.rooster === p.id && s.phase !== 'roles' && s.phase !== 'over';
    const isKeeper = (s.keeper ?? s.nominee) === p.id && !['nominate', 'roles', 'over'].includes(s.phase);
    const nominee = (s.phase === 'vote' || s.phase === 'tally') && s.nominee === p.id;
    let badgeKind = null;
    if (s.phase === 'vote' && s.voted.includes(p.id)) badgeKind = 'sealed';
    if (s.phase === 'tally' && s.votes && now - tallyAt > 150 + i * 160) badgeKind = s.votes.yes.includes(p.id) ? 'yes' : s.votes.no.includes(p.id) ? 'no' : null;
    if (s.phase === 'roles' && p.ready) badgeKind = 'done';
    let tag = null;
    if (!p.alive) tag = revealing && p.role ? roleNote(p) : 'chased off';
    else if (revealing && p.role) tag = roleNote(p);
    else if (isRooster) tag = s.phase === 'nominate' ? 'Rooster · picking' : 'Rooster';
    else if (nominee && s.phase === 'vote') tag = 'Keeper?';
    else if (isKeeper || nominee) tag = 'Keeper';
    else if (p.cleared) tag = 'not the Boss';
    else if (!p.connected) tag = 'away';
    const fox = revealing && p.role && p.role !== 'hen';
    return {
      badge: badgeKind,
      tag,
      tagInk: fox || (!p.alive),
      dim: !p.alive || !p.connected,
      lift: isRooster || isKeeper ? 8 : 0,
      ring: isRooster || isKeeper || nominee,
      pose: revealing ? ((p.role === 'hen') === (s.winner === 'hens') ? 'cheer' : 'sad') : p.id === s.view?.target && s.phase === 'view' ? 'thinking' : 'idle',
      hat: isRooster ? (c, x, y, k) => drawCrown(c, x, y + 4 + Math.sin(now / 400) * 2, 40 * k) : isKeeper && !isRooster ? (c, x, y, k) => drawKey(c, x + 26 * k, y + 18, 40 * k, -0.35) : fox ? (c, x, y, k) => drawFox(c, x, y - 6, 52 * k, '#e8732e', { boss: p.role === 'boss', grin: true }) : null,
    };
  }, { y: PERCH_Y, band: false });
  // Running off stage when chased.
  if (chaseAnim && now - chaseAnim.at < 1400) {
    const q = pos.find((x) => x.id === chaseAnim.id);
    if (q) {
      const k = (now - chaseAnim.at) / 1400;
      for (let j = 0; j < 3; j++) drawFeather(ctx, q.x - ease(k) * 300 + j * 30, q.head - Math.abs(Math.sin(k * 20 + j)) * 40, 30, '#fffaf0', k * 6 + j);
    }
  }
  if (sniffAnim && s.phase === 'view') {
    const q = pos.find((x) => x.id === sniffAnim.id);
    if (q) drawPower(ctx, 'sniff', q.x + Math.sin(((now - sniffAnim.at) / 1000) * 6) * 26, q.head - 110, 54);
  }
  // Live counters in the yard while the votes turn over.
  if (s.phase === 'tally' && s.votes) {
    const shown = s.players.filter((p, i) => now - tallyAt > 150 + i * 160);
    const yes = s.votes.yes.filter((id) => shown.some((p) => p.id === id)).length;
    const no = s.votes.no.filter((id) => shown.some((p) => p.id === id)).length;
    const done = shown.length === s.players.length && now - tallyAt > 400 + s.players.length * 160;
    if (!done) {
      voteCount(ctx, 700, TALLY_Y, yes, true);
      voteCount(ctx, 900, TALLY_Y, no, false);
    } else stamp(ctx, s.votes.passed ? 'Voted in!' : 'Voted down', 800, TALLY_Y, now / 1000, (tallyAt + 400 + s.players.length * 160) / 1000, { size: 46, dark: !s.votes.passed });
  }
}

const roleNote = (p) => (p.role === 'boss' ? 'BOSS FOX' : p.role === 'fox' ? 'fox' : 'hen');

function nameTag() {}

// ---- Shows -------------------------------------------------------------------------------------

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
    const y = f.from.y + (f.to.y - f.from.y) * e - Math.sin(t * Math.PI) * (f.hop ?? 100);
    const k = f.k0 + (f.k1 - f.k0) * e;
    drawBack(ctx, x, y, CW * k, CH * k, { rot: (1 - e) * (f.spin ?? 0.25) });
  }
  for (const f of done) f.onLand?.();
  flights = flights.filter((f) => !done.includes(f));
  // Cards held above the Rooster or Keeper while they decide.
  if (s.cardsWith && !flights.length) {
    const who = s.cardsWith === 'rooster' ? s.rooster : s.keeper;
    const at = above(s, who, 160);
    const n = s.cardsHeld;
    for (let i = 0; i < n; i++) drawBack(ctx, at.x + (i - (n - 1) / 2) * 34, at.y + Math.sin(now / 400 + i) * 3, CW * 0.42, CH * 0.42, { rot: (i - (n - 1) / 2) * 0.12 });
  }
}

// The played card: flies to the middle, turns over big, then drops onto its board.
function drawFlip(ctx, s, now) {
  if (!flip) return;
  const t = (now - flip.at) / 1000;
  if (t < 0) return;
  if (t > 2.4) {
    flip = null;
    return;
  }
  const egg = flip.card === 'egg';
  const slot = egg ? nestSlot(Math.max(0, s.eggs - 1)) : fenceSlot(Math.max(0, s.tunnels - 1));
  let x;
  let y;
  let k;
  if (t < 0.5) {
    const e = ease(t / 0.5);
    x = flip.from.x + (CENTER.x - flip.from.x) * e;
    y = flip.from.y + (CENTER.y - flip.from.y) * e - Math.sin(e * Math.PI) * 80;
    k = 0.42 + 0.78 * e;
  } else if (t < 1.6) {
    x = CENTER.x;
    y = CENTER.y;
    k = 1.2;
  } else {
    const e = ease((t - 1.6) / 0.3);
    x = CENTER.x + (slot.x - CENTER.x) * e;
    y = CENTER.y + (slot.y - CENTER.y) * e;
    k = 1.2 - 0.85 * e;
    if (t >= 1.9) {
      if (!flip.landed) {
        flip.landed = true;
        fx.burst(slot.x, slot.y, 26, egg
          ? { colors: ['#fff1b8', '#ffd23f', CREAM], kind: 'spark', speed: [120, 360], life: [0.4, 0.8], size: [3, 6] }
          : { colors: ['#7a4a2a', '#5a361d', '#9a6a3e'], kind: 'dot', speed: [120, 380], life: [0.5, 1], size: [3, 7], gravity: 600 });
      }
      return;
    }
  }
  // Turn over at 0.5–0.8 s.
  const turn = clamp01((t - 0.5) / 0.3);
  const sx = Math.abs(Math.cos(turn * Math.PI));
  ctx.save();
  if (t >= 0.5 && t < 1.6) {
    ctx.fillStyle = `rgba(10,4,2,${0.45 * clamp01((t - 0.5) * 4) * clamp01((1.6 - t) * 4)})`;
    ctx.fillRect(0, 0, 1600, 900);
  }
  ctx.translate(x, y);
  ctx.scale(Math.max(0.02, sx), 1);
  if (turn < 0.5) drawBack(ctx, 0, 0, CW * k, CH * k);
  else drawCard(ctx, flip.card, 0, 0, CW * k, CH * k, { glow: t > 0.8 && t < 1.6 ? (egg ? '#ffe08a' : '#ff8a5a') : null });
  ctx.restore();
  if (turn >= 1 && t < 1.6 && !flip.burst) {
    flip.burst = true;
    fx.burst(CENTER.x, CENTER.y, 30, { colors: egg ? ['#fff1b8', '#ffd23f', CREAM] : ['#ff8a5a', '#7a4a2a', '#ffd23f'], kind: egg ? 'confetti' : 'spark', speed: [150, 450], life: [0.5, 1], size: [4, 8] });
  }
}

function drawBubbles(ctx, s, now) {
  for (const [id, b] of bubbles) {
    const t = (now - b.at) / 1000;
    if (t > 5) {
      bubbles.delete(id);
      continue;
    }
    const p = seatOf(s, id);
    const k = easeBack(clamp01(t / 0.3)) * (t > 4.6 ? (5 - t) / 0.4 : 1);
    const w = 40 + b.of * 30;
    ctx.save();
    ctx.translate(p.x, p.y - 150);
    ctx.scale(k, k);
    ctx.fillStyle = '#fffaf0';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    roundRect(ctx, -w / 2, -30, w, 56, 18);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-8, 25);
    ctx.lineTo(0, 44);
    ctx.lineTo(10, 25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(-10, 22, 22, 5);
    for (let i = 0; i < b.of; i++) {
      const ix = (i - (b.of - 1) / 2) * 30;
      if (i < b.value) drawEgg(ctx, ix, -2, 30);
      else drawTunnel(ctx, ix, 0, 36);
    }
    ctx.restore();
  }
}

function rolesSign(ctx, s, now) {
  stamp(ctx, 'Peek at your secret card!', 800, TALLY_Y, now / 1000, 0, { size: 40 });
}

function drawBanner(ctx, now) {
  if (!banner) return;
  const t = (now - banner.at) / banner.dur;
  if (t >= 1) return void (banner = null);
  ctx.save();
  ctx.globalAlpha = t > 0.85 ? (1 - t) / 0.15 : 1;
  stamp(ctx, banner.text, 800, TALLY_Y - 20, now / 1000, banner.at / 1000, { size: 46, dark: banner.dark });
  if (banner.sub) {
    ctx.font = '700 22px "Atkinson Hyperlegible", sans-serif';
    const sw = Math.min(1100, ctx.measureText(banner.sub).width + 40);
    slab(ctx, 800 - sw / 2, TALLY_Y + 24, sw, 38, 19, 'rgba(16,10,22,.92)', { lip: 0, cast: false });
    klabel(ctx, banner.sub, 800, TALLY_Y + 44, { size: 22, color: CREAM, maxW: sw - 30 });
  }
  ctx.restore();
}

function winner(ctx, s, now) {
  const t = (now - revealAt) / 1000;
  if (t < 3.2) return;
  const hens = s.winner === 'hens';
  if (Math.random() < 0.3) fx.burst(rnd(100, 1500), -20, 6, { colors: hens ? ['#fff1b8', SEMANTIC.gold.hi, CREAM] : ['#e8732e', '#3a2418', CREAM], kind: 'confetti', speed: [40, 160], angle: Math.PI / 2, spread: 1, life: [2.5, 4], size: [5, 9], gravity: 120, drag: 0.97 });
  ctx.save();
  ctx.fillStyle = 'rgba(10,4,2,.45)';
  ctx.fillRect(0, 0, 1600, 640);
  ctx.restore();
  stamp(ctx, hens ? 'The hens win!' : 'The foxes win!', 800, 250, t, 3.2, { size: 72, dark: !hens });
  slab(ctx, 330, 320, 940, 50, 16, 'rgba(16,10,22,.92)', { lip: 0, cast: false });
  klabel(ctx, s.why, 800, 346, { size: 24, color: CREAM, maxW: 900 });
  if (hens) for (let i = 0; i < 3; i++) drawEgg(ctx, 560 + i * 36, 170, 40, { gold: true });
  else drawFox(ctx, 1080, 180, 110, '#e8732e', { boss: true, grin: true });
}
