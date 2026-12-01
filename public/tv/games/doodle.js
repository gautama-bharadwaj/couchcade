// Doodle Post TV: a post room. While the books go round, everyone's sketchbook sits in an
// envelope at their seat around the table and slides on to the next seat each page; a pencil
// wiggles while someone draws, a question mark bobs while they guess, and a wax seal goes on when
// they're done. Nothing in the books shows until the mail is opened.
//
// Opening the mail: one book at a time, page by page, the newest page sliding in beside the one
// before it. Drawings draw themselves line by line; a guess that matches gets a SPOT ON stamp, and
// a book whose last guess is its first word made it home (confetti). Then every page of the book
// is laid out for the vote and gold stars land on the winners.
// Rules are in server/games/doodle.js; the pictures are in public/art/doodle.js, and the
// how-to-play pictures in public/tv/games/rules/doodle.js.

import { decodeInk, inkPoints } from '../../art/ink.js';
import {
  GOLD, INK, SERIF, drawEnvelope, drawGoldStar, drawPencil, drawPostage, drawSketch, drawStamp, drawWall,
  drawWritten, fitSize, outlined,
} from '../../art/doodle.js';
import { ease, easeBack, particles, ribbon, seg } from '../../art/cards.js';

const W = 1600;
const H = 900;
const MOVE_MS = 900; // a book sliding to its next seat
const SLIDE_MS = 520; // a new page sliding in
const DRAW_MS = 2400; // a drawing drawing itself
const SANS = 'system-ui, -apple-system, sans-serif';

// Animation state (TV only).
let bg = null;
const fx = particles();
let lastFrame = 0;
let moves = { step: null, at: 0, from: new Map() }; // owner -> seat index the book came from
let lastHolder = new Map();
let pageKey = '';
let pageAt = 0;
let homeKey = '';
let voteKey = '';
let voteAt = 0;
const inkCache = new Map();

function strokesOf(ink) {
  if (!ink) return [];
  let s = inkCache.get(ink);
  if (!s) {
    s = decodeInk(ink) ?? [];
    if (inkCache.size > 200) inkCache.clear();
    inkCache.set(ink, s);
  }
  return s;
}

const seatXY = (i, n) => {
  const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
  return [800 + Math.cos(a) * 560, 470 + Math.sin(a) * 255];
};

export default {
  onSnapshot(prev, s, audio) {
    const { sfx, say, pick } = audio;
    const nameOf = (id) => s.players.find((p) => p.id === id)?.name ?? 'Someone';
    if (!prev || prev.seq !== s.seq) {
      if (s.phase === 'pick' && prev?.phase !== 'pick') {
        sfx.chime();
        say(pick(['Doodle Post! Everyone, pick a secret word for your sketchbook.', 'Welcome to Doodle Post. Pick a secret word on your phone.']), { delay: 0.3 });
      } else if (s.phase === 'draw' && prev?.phase !== 'draw') {
        sfx.shuffle(4);
        say(s.step === 1 ? 'Draw your word! No letters, no numbers.' : pick(['Now draw what you read.', 'Draw it!', 'Pens out. Draw the guess.']), { delay: 0.4 });
      } else if (s.phase === 'guess' && prev?.phase !== 'guess') {
        sfx.shuffle(4);
        say(pick(['What is it? Write your guess.', 'Guess the drawing.', 'What on earth is that? Write it down.']), { delay: 0.4 });
      } else if (s.phase === 'vote' && prev?.phase !== 'vote') {
        sfx.jingle();
        say(pick(['Vote for the best page.', 'Which page gets a gold star?']), { delay: 0.3 });
      } else if (s.phase === 'tally' && s.show) {
        const pages = s.show.pages;
        const best = Math.max(0, ...pages.map((p) => p.stars));
        if (best > 0) {
          sfx.chime();
          const top = pages.filter((p) => p.stars === best);
          say(top.length === 1 ? `A gold star for ${nameOf(top[0].by)}!` : 'Gold stars all round!', { delay: 0.2 });
        }
      }
    }
    if (s.phase === 'show' && s.show) {
      const sh = s.show;
      const newBook = !prev?.show || prev.show.book !== sh.book || prev.phase !== 'show';
      const newPage = newBook || prev.show.page !== sh.page;
      if (newBook && sh.page === 0) {
        sfx.chime();
        say(`${pick(['Opening', 'Here comes', "Let's look at"])} ${nameOf(sh.owner)}'s book. The word was: ${sh.pages[0]?.text}.`, { delay: 0.3, interrupt: true });
      } else if (newPage) {
        const p = sh.pages[sh.page];
        const last = sh.page === sh.total - 1;
        if (p.kind === 'draw') {
          sfx.swish();
          if (!p.ink) say(`${nameOf(p.by)} ran out of ink!`, { delay: 0.3 });
        } else {
          sfx.whoosh();
          say(p.text ? `${nameOf(p.by)} ${pick(['guessed', 'wrote', 'says'])}: ${p.text}.` : `${nameOf(p.by)} didn't guess.`, { delay: 0.3, interrupt: true });
          if (p.match && !last) setTimeout(() => sfx.jingle(), 900);
          if (last) {
            setTimeout(() => {
              if (sh.home) {
                sfx.fanfare();
                say(pick(['It made it all the way home!', 'Spot on! It made it home.']));
              } else {
                sfx.sadTrombone();
                say(`From ${sh.pages[0]?.text}, to ${p.text ?? 'nothing at all'}!`);
              }
            }, 1400);
          }
        }
      }
    }
    if (prev && s.players.filter((p) => p.done).length > prev.players.filter((p) => p.done).length) sfx.click();
    if (prev && s.limit && s.left !== prev.left && s.left <= 5 && s.left > 0 && (s.phase === 'draw' || s.phase === 'guess')) sfx.tick();
  },

  draw(ctx, { cur: s, now }) {
    const dt = Math.min(0.1, lastFrame ? (now - lastFrame) / 1000 : 0);
    lastFrame = now;
    if (!bg) {
      bg = document.createElement('canvas');
      bg.width = W;
      bg.height = H;
      drawWall(bg.getContext('2d'), W, H);
    }
    ctx.drawImage(bg, 0, 0);
    if (s.phase === 'pick' || s.phase === 'draw' || s.phase === 'guess') drawRound(ctx, s, now);
    else if (s.phase === 'show') drawShow(ctx, s, now);
    else drawVote(ctx, s, now);
    fx.draw(ctx, dt);
  },
};

// ---- Header ---------------------------------------------------------------------------------
function header(ctx, s, sub) {
  drawPostage(ctx, 118, 92, 70, '#e0413b');
  outlined(ctx, 'DOODLE POST', 172, 82, { size: 46, color: GOLD, font: SERIF, align: 'left', line: 8 });
  if (sub) {
    ctx.font = `700 24px ${SANS}`;
    ctx.fillStyle = '#c9d3d8';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(sub, 174, 124);
  }
}

function timerRing(ctx, x, y, left, limit, r = 40) {
  if (!limit) return;
  const k = Math.max(0, Math.min(1, left / limit));
  const hot = left <= 5;
  ctx.save();
  ctx.fillStyle = 'rgba(10,16,20,.7)';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.12)';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = hot ? '#ff5a5f' : GOLD;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  outlined(ctx, String(left), x, y + 2, { size: r * 0.8, color: hot ? '#ffb3b5' : '#fff' });
}

function token(ctx, p, x, y, r = 34) {
  ctx.save();
  ctx.globalAlpha *= p.connected ? 1 : 0.4;
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.9, r * 0.9, r * 0.25, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.color;
  ctx.beginPath();
  ctx.arc(x, y, r - 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.25)';
  ctx.beginPath();
  ctx.arc(x - r * 0.3, y - r * 0.35, r * 0.32, 0, Math.PI * 2);
  ctx.fill();
  outlined(ctx, p.name.charAt(0).toUpperCase(), x, y + 2, { size: r * 0.95, color: '#fff' });
  ctx.restore();
}

function nameTag(ctx, str, x, y, size = 24, color = '#f2f4f8') {
  ctx.font = `800 ${fitSize(ctx, str, 220, size, 14, 800, SANS)}px ${SANS}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

/** "Ada's book" on the ribbon ("(bot)" left off: it reads badly with an apostrophe). */
function bookTitle(ctx, owner) {
  const str = `${short(owner?.name ?? '?')}'s book`;
  outlined(ctx, str, 800, 70, { size: fitSize(ctx, str, 440, 40, 18), color: '#fff', font: SERIF, line: 7 });
}
const short = (name) => name.replace(/ \(bot\)$/, '');

// ---- Passing round: books at the seats ---------------------------------------------------------
function drawRound(ctx, s, now) {
  const n = s.players.length;
  const seatOf = new Map(s.players.map((p, i) => [p.id, i]));
  const byId = new Map(s.players.map((p) => [p.id, p]));
  // When the page changes, every book slides from where it was to its new holder.
  if (moves.step !== s.step) {
    moves = { step: s.step, at: now, from: new Map(lastHolder) };
  }
  lastHolder = new Map(s.books.map((b) => [b.owner, b.holder]));

  const sub = s.phase === 'pick' ? 'Pick a secret word' : `Page ${s.step} of ${s.steps}`;
  header(ctx, s, sub);
  timerRing(ctx, 1500, 96, s.left, s.limit);

  // The table: a dashed oval with arrows showing which way the books go.
  ctx.save();
  ctx.strokeStyle = 'rgba(255,230,190,.18)';
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 14]);
  ctx.lineDashOffset = -now / 60;
  ctx.beginPath();
  ctx.ellipse(800, 470, 560, 255, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Middle sign: what everyone is doing.
  const done = s.players.filter((p) => p.done).length;
  const [title, line] = s.phase === 'pick' ? ['Pick a secret word', 'Your phone has three to choose from']
    : s.phase === 'draw' ? ['Draw!', s.step === 1 ? 'Draw the word in your sketchbook' : 'Draw what the page before says']
    : ['What is it?', 'Write what you think the drawing shows'];
  ctx.save();
  ctx.fillStyle = 'rgba(8,14,18,.55)';
  ctx.beginPath();
  ctx.roundRect(800 - 290, 470 - 92, 580, 184, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,122,.35)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
  outlined(ctx, title, 800, 436, { size: 60, color: GOLD, font: SERIF, line: 9 });
  ctx.font = `600 26px ${SANS}`;
  ctx.fillStyle = '#d8e0e4';
  ctx.textAlign = 'center';
  ctx.fillText(line, 800, 488);
  ctx.font = `800 24px ${SANS}`;
  ctx.fillStyle = '#9fb1b8';
  ctx.fillText(`${done} of ${n} done`, 800, 526);
  if (s.phase === 'draw') drawPencil(ctx, 800 + 225, 404, 110, -0.6 + Math.sin(now / 160) * 0.12, '#ffd23f');

  // Seats and books.
  const k = ease(Math.min(1, (now - moves.at) / MOVE_MS));
  s.players.forEach((p, i) => {
    const [x, y] = seatXY(i, n);
    token(ctx, p, x, y + 8, 30);
    // Names go on the outside of the table, clear of the books.
    nameTag(ctx, p.name, x, y < 400 ? y - 44 : y + 62, 22, p.connected ? '#f2f4f8' : '#7d8a90');
  });
  for (const b of s.books) {
    const to = seatOf.get(b.holder) ?? 0;
    const fromId = moves.from.get(b.owner) ?? b.holder;
    const from = seatOf.get(fromId) ?? to;
    const [x1, y1] = seatXY(from, n);
    const [x2, y2] = seatXY(to, n);
    const hop = Math.sin(k * Math.PI) * 60;
    // Books sit in front of the seat, towards the middle of the table.
    const inward = ([sx, sy]) => {
      const d = Math.hypot(800 - sx, 470 - sy) || 1;
      return [sx + ((800 - sx) / d) * 108, sy + ((470 - sy) / d) * 108];
    };
    const [ax, ay] = inward([x1, y1]);
    const [bx, by] = inward([x2, y2]);
    const x = ax + (bx - ax) * k;
    const y = ay + (by - ay) * k - hop;
    const holder = byId.get(b.holder);
    const owner = byId.get(b.owner);
    const wob = holder && !holder.done && k >= 1 ? Math.sin(now / 200 + to) * 0.05 : 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(wob);
    drawEnvelope(ctx, 0, 0, 96, owner?.color ?? '#888', { seal: !!holder?.done && s.phase !== 'pick', open: s.phase === 'pick' || holder?.done ? 0 : 0.6, letter: owner?.name.charAt(0).toUpperCase() });
    ctx.restore();
    if (k < 1 || !holder) continue;
    if (holder.done) {
      if (s.phase === 'pick') drawStamp(ctx, x + 40, y - 22, 46, '✓', '#4cd97b', -0.2);
    } else if (s.phase === 'draw') {
      drawPencil(ctx, x + 36, y - 30 + Math.sin(now / 90 + to) * 5, 64, -0.9 + Math.sin(now / 130 + to) * 0.25, holder.color);
    } else if (s.phase === 'guess') {
      outlined(ctx, '?', x + 44, y - 36 + Math.sin(now / 260 + to) * 6, { size: 46, color: '#fff', font: SERIF, line: 7 });
    }
  }
}

// ---- Opening the mail --------------------------------------------------------------------------
const PS = 440; // big page size
const SLOT_L = 300;
const SLOT_R = 860;
const PY = 158;

function drawPageAt(ctx, s, p, x, y, size, { anim = Infinity, tilt = 0, glow = null, solo = false } = {}) {
  const who = s.players.find((q) => q.id === p.by);
  if (p.kind === 'draw') {
    const strokes = strokesOf(p.ink);
    const upTo = anim === Infinity ? Infinity : Math.ceil(inkPoints(strokes) * Math.min(1, anim));
    drawSketch(ctx, strokes, x, y, size, { tilt, upTo, glow });
    if (!strokes.length) {
      ctx.font = `italic 700 ${Math.round(size * 0.07)}px ${SERIF}`;
      ctx.fillStyle = '#9a8f7a';
      ctx.textAlign = 'center';
      ctx.fillText('(blank page)', x + size / 2, y + size / 2);
    }
  } else {
    drawWritten(ctx, p.text, x, y, size, { tilt, glow, word: p.kind === 'word', color: who?.color ?? INK, caption: solo ? 'The secret word' : '' });
  }
  return who;
}

function caption(ctx, str, x, y, color, size = 26) {
  ctx.font = `800 ${size}px ${SANS}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function drawShow(ctx, s, now) {
  const sh = s.show;
  const byId = new Map(s.players.map((p) => [p.id, p]));
  const owner = byId.get(sh.owner);
  const key = `${sh.book}:${sh.page}`;
  if (key !== pageKey) {
    pageKey = key;
    pageAt = now;
  }
  const t = now - pageAt;
  header(ctx, s, `Book ${sh.book + 1} of ${sh.books}`);
  ribbon(ctx, 800, 66, 480, 64, owner?.color ?? '#888');
  bookTitle(ctx, owner);

  const cur = sh.pages[sh.page];
  const prev = sh.pages[sh.page - 1];
  const slide = easeBack(Math.min(1, t / SLIDE_MS));
  if (sh.page === 0) {
    const x = 800 - PS / 2;
    drawPageAt(ctx, s, cur, x, PY + (1 - slide) * 300, PS, { tilt: -0.02, solo: true });
  } else {
    // The page before moves over to the left; the new one slides in on the right.
    const lx = SLOT_R + (SLOT_L - SLOT_R) * ease(Math.min(1, t / SLIDE_MS));
    const prevWho = drawPageAt(ctx, s, prev, lx, PY, PS, { tilt: -0.025 });
    const rx = SLOT_R + (1 - slide) * 700;
    const curWho = drawPageAt(ctx, s, cur, rx, PY, PS, { tilt: 0.02, anim: cur.kind === 'draw' ? Math.max(0, (t - SLIDE_MS * 0.6) / DRAW_MS) : Infinity, glow: 'rgba(255,210,122,.35)' });
    // Who made each page.
    const label = (p, who) => (p.kind === 'word' ? 'The secret word' : p.kind === 'draw' ? `${short(who?.name ?? '?')} drew` : `${short(who?.name ?? '?')} guessed`);
    caption(ctx, label(prev, prevWho), lx + PS / 2, PY + PS + 28, prevWho?.color ?? '#ddd');
    if (slide > 0.9) caption(ctx, label(cur, curWho), rx + PS / 2, PY + PS + 28, curWho?.color ?? '#ddd');
    // An arrow between them.
    if (t > SLIDE_MS) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (t - SLIDE_MS) / 300);
      outlined(ctx, '➜', (SLOT_L + PS + SLOT_R) / 2, PY + PS / 2, { size: 64, color: GOLD });
      ctx.restore();
    }
    // A matching guess gets stamped.
    if (cur.kind === 'guess' && cur.match && t > 900) {
      const k = easeBack(Math.min(1, (t - 900) / 260));
      drawStamp(ctx, SLOT_R + PS - 70, PY + PS - 90, 150 * (2 - k), 'SPOT ON', '#2f9e57', -0.25, Math.min(1, k * 1.2));
    }
    // The last page: home, or how far it wandered.
    if (sh.page === sh.total - 1 && t > 1400) {
      const hk = `${sh.book}`;
      if (sh.home && homeKey !== hk) {
        homeKey = hk;
        fx.burst(800, 300, 160, { kind: 'confetti', colors: ['#ffd23f', '#ff5a5f', '#3fa7ff', '#4cd97b', '#b36bff'], speed: [300, 900], size: [5, 10], gravity: 600, life: [1.2, 2.4], angle: -Math.PI / 2, spread: Math.PI * 1.2 });
      }
      const a = Math.min(1, (t - 1400) / 400);
      ctx.save();
      ctx.globalAlpha = a;
      const msg = sh.home ? 'Made it home!' : `From “${sh.pages[0]?.text}” to “${cur.text ?? '…'}”`;
      ctx.fillStyle = 'rgba(8,14,18,.75)';
      const size = fitSize(ctx, msg, 1100, 40, 22, 900, SERIF);
      ctx.font = `900 ${size}px ${SERIF}`;
      const w = ctx.measureText(msg).width + 80;
      ctx.beginPath();
      ctx.roundRect(800 - w / 2, 664, w, 60, 20);
      ctx.fill();
      outlined(ctx, msg, 800, 696, { size, color: sh.home ? GOLD : '#fff', font: SERIF, line: 7 });
      ctx.restore();
    }
  }
  // Filmstrip: every page of the book, the ones still to come face down.
  filmstrip(ctx, s, sh, now);
  scores(ctx, s);
  const hint = owner?.connected && !owner.bot ? `${owner.name} turns the pages` : '';
  if (hint) caption(ctx, hint, 1440, 140, '#9fb1b8', 20);
}

function filmstrip(ctx, s, sh, now) {
  const size = 64;
  const gap = 14;
  const total = sh.total;
  const x0 = 800 - (total * size + (total - 1) * gap) / 2;
  const y = 742;
  for (let i = 0; i < total; i++) {
    const x = x0 + i * (size + gap);
    const p = sh.pages[i];
    if (!p) {
      ctx.fillStyle = 'rgba(251,245,230,.18)';
      ctx.beginPath();
      ctx.roundRect(x, y, size, size, 6);
      ctx.fill();
      outlined(ctx, '?', x + size / 2, y + size / 2 + 2, { size: 28, color: 'rgba(255,255,255,.5)', font: SERIF, line: 0 });
      continue;
    }
    drawPageAt(ctx, s, p, x, y, size, { glow: i === sh.page ? 'rgba(255,210,122,.9)' : null });
  }
}

function scores(ctx, s) {
  const list = s.players;
  const w = Math.min(190, 1400 / list.length);
  const x0 = 800 - (list.length * w) / 2;
  list.forEach((p, i) => {
    const x = x0 + i * w + w / 2;
    const y = 850;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(x - w / 2 + 22, y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `800 20px ${SANS}`;
    ctx.fillStyle = '#f2ead8';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const nm = short(p.name);
    ctx.fillText(nm.length > 9 ? `${nm.slice(0, 8)}…` : nm, x - w / 2 + 38, y);
    ctx.textAlign = 'right';
    ctx.font = `900 22px ${SERIF}`;
    ctx.fillStyle = GOLD;
    ctx.fillText(String(p.score), x + w / 2 - 14, y);
  });
}

// ---- Vote and stars ------------------------------------------------------------------------------
function drawVote(ctx, s, now) {
  const sh = s.show;
  if (!sh) return;
  const byId = new Map(s.players.map((p) => [p.id, p]));
  const owner = byId.get(sh.owner);
  const key = `${sh.book}:${s.phase}`;
  if (key !== voteKey) {
    voteKey = key;
    voteAt = now;
  }
  const t = now - voteAt;
  header(ctx, s, `Book ${sh.book + 1} of ${sh.books}`);
  ribbon(ctx, 800, 66, 480, 64, owner?.color ?? '#888');
  bookTitle(ctx, owner);
  if (s.phase === 'vote') timerRing(ctx, 1500, 96, s.left, s.limit);
  caption(ctx, s.phase === 'vote' ? 'Vote on your phone for the best page' : 'Gold stars!', 800, 150, s.phase === 'vote' ? '#d8e0e4' : GOLD, 30);

  const pages = sh.pages;
  const c = pages.length;
  const cols = c <= 5 ? c : Math.ceil(c / 2);
  const rows = Math.ceil(c / cols);
  const gap = 34;
  const size = Math.min(rows === 1 ? 270 : 232, (1460 - (cols - 1) * gap) / cols);
  const totalW = cols * size + (cols - 1) * gap;
  const y0 = rows === 1 ? 250 : 192;
  pages.forEach((p, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, c - row * cols);
    const rowW = inRow * size + (inRow - 1) * gap;
    const x = 800 - rowW / 2 + col * (size + gap);
    const y = y0 + row * (size + 70);
    const k = easeBack(seg(t, i * 70, i * 70 + 380));
    ctx.save();
    ctx.globalAlpha = Math.min(1, k * 1.5);
    ctx.translate(x + size / 2, y + size / 2);
    ctx.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k);
    ctx.translate(-(x + size / 2), -(y + size / 2));
    const who = drawPageAt(ctx, s, p, x, y, size, { tilt: ((i % 3) - 1) * 0.02 });
    ctx.restore();
    if (k <= 0) return;
    const by = p.kind === 'word' ? 'The word' : `${i}. ${short(who?.name ?? '?')}`;
    caption(ctx, by, x + size / 2, y + size + 24, who?.color ?? '#ddd', 22);
    if (p.match) drawStamp(ctx, x + size - 34, y + size - 40, 64, 'SPOT ON', '#2f9e57', -0.25, 0.9);
    if (s.phase === 'tally' && p.stars) {
      const sk = easeBack(seg(t, 300 + i * 120, 700 + i * 120));
      if (sk > 0) drawGoldStar(ctx, x + size - 20, y + 12, 36 * sk, p.stars);
    }
  });
  if (s.phase === 'vote') {
    // Who has voted.
    const voted = new Set(sh.voted);
    const list = s.players;
    const w = Math.min(190, 1400 / list.length);
    const x0 = 800 - (list.length * w) / 2;
    list.forEach((p, i) => {
      const x = x0 + i * w + w / 2;
      token(ctx, p, x - 40, 846, 18);
      ctx.font = `800 20px ${SANS}`;
      ctx.fillStyle = voted.has(p.id) ? '#4cd97b' : '#7d8a90';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(voted.has(p.id) ? 'voted' : '…', x - 14, 846);
    });
  } else scores(ctx, s);
}
