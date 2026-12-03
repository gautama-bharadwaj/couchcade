// "Waiting for <name> to reconnect" over the board. The server pauses a game when the player it
// needs (whose turn it is, say) has a phone that dropped off, and tells the TV who and for how
// long (phase.waiting). This draws a card with a countdown; when it runs out the server plays on
// (the game moves them along) unless they're back. Nothing here is game-specific.

import { text, circle } from './games/util.js';

/**
 * @param {object} o
 * @param {Array<{name, color}>} o.players  who the game is waiting for
 * @param {number} o.msLeft                  until the game plays on without them
 * @param {string} [o.hostName]
 */
export function drawWaitOverlay(ctx, { players, msLeft, hostName, now, arena }) {
  if (!players.length) return;
  const W = arena.w;
  const H = arena.h;
  ctx.save();
  ctx.fillStyle = 'rgba(9, 8, 13, 0.62)';
  ctx.fillRect(0, 0, W, H);

  const cw = 860;
  const ch = 330;
  const x = (W - cw) / 2;
  const y = (H - ch) / 2;
  ctx.fillStyle = '#161a24';
  ctx.strokeStyle = players[0].color ?? '#ffc93c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(x, y, cw, ch, 24);
  ctx.fill();
  ctx.stroke();

  // A pulsing dot per player, then the names.
  const pulse = 0.75 + 0.25 * Math.sin(now / 260);
  const names = players.map((p) => p.name);
  const who = names.length < 2 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  const dotsW = players.length * 34;
  players.forEach((p, i) => circle(ctx, W / 2 - dotsW / 2 + 17 + i * 34, y + 62, 12 * pulse, p.color ?? '#888'));
  text(ctx, `Waiting for ${who}`, W / 2, y + 128, { size: names.length > 1 ? 40 : 50, weight: 900 });
  text(ctx, 'to reconnect…', W / 2, y + 172, { size: 30, weight: 600, color: '#d5d9e4' });

  const s = Math.max(0, Math.ceil(msLeft / 1000));
  const clock = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  text(ctx, clock, W / 2, y + 248, { size: 64, weight: 900, color: s <= 10 ? '#ff5a5f' : '#ffc93c' });

  const helper = hostName ? `${hostName} can play on without them  ·  S` : 'S plays on without them';
  text(ctx, `Open the game page again to rejoin  ·  ${helper}`, W / 2, y + ch - 24, { size: 20, weight: 600, color: '#8b93a8' });
  ctx.restore();
}
