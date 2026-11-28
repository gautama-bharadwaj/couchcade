// Deep Dive art, drawn in code: card faces for the five dive sites, Treasure Map cards, the card
// back and the little site emblems. Shared by the TV renderer (public/tv/games/deepdive.js), the
// rules pictures (public/tv/games/rules/deepdive.js) and the phones (screens with art: 'deepdive';
// see "Drawn art" in server/games/index.js). Cards use the drawn look of public/art/cards.js: a
// cream edge, a face that darkens toward the bottom like water getting deeper, an outlined number.

import { CREAM, INK, SERIF, cardBody, darken, lighten, outlined, rng, roundRect, star } from './cards.js';

/** The five dive sites. Keep in step with ZONES in server/games/deepdive.js. */
export const SITES = {
  reef: { label: 'Coral Reef', hex: '#ff6f61' },
  kelp: { label: 'Kelp Forest', hex: '#3fbf6f' },
  wreck: { label: 'Shipwreck', hex: '#e0a840' },
  ice: { label: 'Ice Caves', hex: '#5cc8ec' },
  abyss: { label: 'The Abyss', hex: '#a06bff' },
};
const hexOf = (zone, hex) => hex ?? SITES[zone]?.hex ?? '#7a8aa0';

/** A site's emblem, about s across, centred on (x, y), in `ink` with a dark outline. */
export function siteIcon(g, zone, x, y, s, ink = CREAM, { t = 0 } = {}) {
  g.save();
  g.translate(x, y);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const line = Math.max(1, s * 0.07);
  const twice = (path, width) => {
    // Every stroke twice: a dark outline, then the colour on top.
    g.strokeStyle = INK;
    g.lineWidth = width + line * 1.4;
    path();
    g.stroke();
    g.strokeStyle = ink;
    g.lineWidth = width;
    path();
    g.stroke();
  };
  if (zone === 'reef') {
    // A branching coral fan.
    const branch = () => {
      g.beginPath();
      g.moveTo(0, s * 0.45);
      g.lineTo(0, s * 0.05);
      g.lineTo(-s * 0.22, -s * 0.2);
      g.lineTo(-s * 0.26, -s * 0.42);
      g.moveTo(-s * 0.22, -s * 0.2);
      g.lineTo(-s * 0.4, -s * 0.18);
      g.moveTo(0, s * 0.05);
      g.lineTo(s * 0.2, -s * 0.12);
      g.lineTo(s * 0.18, -s * 0.44);
      g.moveTo(s * 0.2, -s * 0.12);
      g.lineTo(s * 0.4, -s * 0.26);
      g.moveTo(0, s * 0.18);
      g.lineTo(s * 0.32, s * 0.12);
      g.moveTo(0, s * 0.05);
      g.lineTo(-s * 0.02, -s * 0.3);
    };
    twice(branch, s * 0.1);
  } else if (zone === 'kelp') {
    // Three swaying kelp strands with leaves.
    for (const [dx, hgt, ph] of [[-0.2, 0.85, 0], [0.02, 0.95, 1.7], [0.24, 0.75, 3.1]]) {
      const sway = Math.sin(t * 1.6 + ph) * s * 0.05;
      const strand = () => {
        g.beginPath();
        g.moveTo(dx * s, s * 0.46);
        g.bezierCurveTo(dx * s + s * 0.12, s * 0.15, dx * s - s * 0.12 + sway, -s * 0.15, dx * s + sway, (0.46 - hgt) * s);
      };
      twice(strand, s * 0.07);
      g.fillStyle = ink;
      g.strokeStyle = INK;
      g.lineWidth = line * 0.8;
      for (let k = 0; k < 2; k++) {
        const ly = s * (0.2 - k * 0.3);
        g.beginPath();
        g.ellipse(dx * s + (k ? -1 : 1) * s * 0.07 + sway * 0.5, ly, s * 0.08, s * 0.035, (k ? 1 : -1) * 0.7, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
    }
  } else if (zone === 'wreck') {
    // An anchor.
    const anchor = () => {
      g.beginPath();
      g.moveTo(0, -s * 0.3);
      g.lineTo(0, s * 0.4);
      g.moveTo(-s * 0.2, -s * 0.16);
      g.lineTo(s * 0.2, -s * 0.16);
      g.moveTo(-s * 0.36, s * 0.12);
      g.quadraticCurveTo(-s * 0.3, s * 0.42, 0, s * 0.42);
      g.quadraticCurveTo(s * 0.3, s * 0.42, s * 0.36, s * 0.12);
    };
    twice(anchor, s * 0.09);
    g.beginPath();
    g.arc(0, -s * 0.38, s * 0.09, 0, Math.PI * 2);
    g.strokeStyle = INK;
    g.lineWidth = s * 0.09 + line * 1.4;
    g.stroke();
    g.strokeStyle = ink;
    g.lineWidth = s * 0.08;
    g.stroke();
    for (const sx of [-1, 1]) {
      g.beginPath();
      g.moveTo(sx * s * 0.42, s * 0.04);
      g.lineTo(sx * s * 0.32, s * 0.2);
      g.lineTo(sx * s * 0.26, s * 0.06);
      g.closePath();
      g.fillStyle = ink;
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = line;
      g.stroke();
    }
  } else if (zone === 'ice') {
    // An ice crystal.
    const flake = () => {
      g.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3 + Math.PI / 2;
        g.moveTo(Math.cos(a) * s * 0.42, Math.sin(a) * s * 0.42);
        g.lineTo(-Math.cos(a) * s * 0.42, -Math.sin(a) * s * 0.42);
      }
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + Math.PI / 2;
        const bx = Math.cos(a) * s * 0.26;
        const by = Math.sin(a) * s * 0.26;
        for (const k of [-1, 1]) {
          g.moveTo(bx, by);
          g.lineTo(bx + Math.cos(a + k * 0.8) * s * 0.13, by + Math.sin(a + k * 0.8) * s * 0.13);
        }
      }
    };
    twice(flake, s * 0.075);
  } else if (zone === 'abyss') {
    // A glowing jellyfish.
    g.save();
    g.shadowColor = ink;
    g.shadowBlur = s * 0.3;
    g.beginPath();
    g.moveTo(-s * 0.34, -s * 0.02);
    g.bezierCurveTo(-s * 0.34, -s * 0.48, s * 0.34, -s * 0.48, s * 0.34, -s * 0.02);
    for (let i = 3; i >= -3; i--) g.quadraticCurveTo(i * s * 0.1 + s * 0.05, s * 0.06, i * s * 0.1, -s * 0.02);
    g.closePath();
    g.fillStyle = ink;
    g.fill();
    g.restore();
    g.strokeStyle = INK;
    g.lineWidth = line;
    g.stroke();
    for (let i = -2; i <= 2; i++) {
      const tent = () => {
        g.beginPath();
        g.moveTo(i * s * 0.12, s * 0.02);
        g.bezierCurveTo(i * s * 0.12 + s * 0.08, s * 0.15, i * s * 0.12 - s * 0.08 + Math.sin(t * 2 + i) * s * 0.04, s * 0.3, i * s * 0.12, s * 0.45);
      };
      twice(tent, s * 0.04);
    }
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.beginPath();
    g.ellipse(-s * 0.13, -s * 0.22, s * 0.08, s * 0.04, -0.5, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/** A Treasure Map: a curled parchment with a dotted trail to a red X, about s across. */
export function mapIcon(g, x, y, s, { seed = 3 } = {}) {
  g.save();
  g.translate(x, y);
  g.rotate(-0.08);
  const w = s;
  const h = s * 0.72;
  // Parchment with wavy edges.
  g.beginPath();
  g.moveTo(-w / 2, -h / 2);
  for (let i = 0; i <= 8; i++) g.lineTo(-w / 2 + (w * i) / 8, -h / 2 + (i % 2 ? h * 0.04 : 0));
  g.lineTo(w / 2, h / 2);
  for (let i = 8; i >= 0; i--) g.lineTo(-w / 2 + (w * i) / 8, h / 2 - (i % 2 ? h * 0.04 : 0));
  g.closePath();
  const grd = g.createLinearGradient(0, -h / 2, 0, h / 2);
  grd.addColorStop(0, '#f8e7bd');
  grd.addColorStop(1, '#d9b778');
  g.fillStyle = grd;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1, s * 0.035);
  g.stroke();
  // Rolled ends.
  for (const sx of [-1, 1]) {
    g.beginPath();
    g.ellipse(sx * w / 2, 0, w * 0.06, h * 0.54, 0, 0, Math.PI * 2);
    g.fillStyle = '#c99d58';
    g.fill();
    g.stroke();
  }
  // An island and a dotted trail to the X.
  g.beginPath();
  g.ellipse(-w * 0.12, h * 0.05, w * 0.22, h * 0.24, 0.3, 0, Math.PI * 2);
  g.fillStyle = 'rgba(80,140,90,.5)';
  g.fill();
  const r = rng(seed);
  g.setLineDash([Math.max(1, s * 0.05), Math.max(1, s * 0.05)]);
  g.strokeStyle = '#7a4a1e';
  g.lineWidth = Math.max(1, s * 0.035);
  g.beginPath();
  g.moveTo(-w * 0.34, h * 0.26);
  g.bezierCurveTo(-w * 0.2, -h * (0.2 + r() * 0.1), w * 0.02, h * 0.3, w * 0.2, -h * 0.1);
  g.stroke();
  g.setLineDash([]);
  g.strokeStyle = '#d2342b';
  g.lineWidth = Math.max(1.5, s * 0.07);
  g.lineCap = 'round';
  const xx = w * 0.24;
  const xy = -h * 0.14;
  const k = s * 0.09;
  g.beginPath();
  g.moveTo(xx - k, xy - k);
  g.lineTo(xx + k, xy + k);
  g.moveTo(xx + k, xy - k);
  g.lineTo(xx - k, xy + k);
  g.stroke();
  g.restore();
}

/**
 * A Deep Dive card face, w x h, centred on (x, y). card = { zone, value }: value 2–10, or 0 for a
 * Treasure Map. The top strip (corner number and emblem) stays readable when cards overlap.
 */
export function drawFace(g, card, x, y, w, h, { hex = null, rot = 0, glow = null, shadow = true, t = 0, dim = false } = {}) {
  const zone = card?.zone;
  const ink = hexOf(zone, hex);
  const isMap = !card?.value;
  g.save();
  g.translate(x, y);
  if (rot) g.rotate(rot);
  if (dim) g.globalAlpha *= 0.45;
  cardBody(g, w, h, {
    top: lighten(ink, 0.18),
    bottom: darken(ink, 0.62),
    shadow,
    glow,
    inside(g2, iw, ih) {
      // Light ripples near the top and a few rising bubbles.
      g2.strokeStyle = 'rgba(255,255,255,.16)';
      g2.lineWidth = Math.max(1, iw * 0.025);
      for (let k = 0; k < 3; k++) {
        const yy = -ih / 2 + ih * (0.3 + k * 0.08);
        g2.beginPath();
        for (let i = 0; i <= 12; i++) {
          const xx = -iw / 2 + (iw * i) / 12;
          g2.lineTo(xx, yy + Math.sin(i * 1.3 + k * 2) * ih * 0.012);
        }
        g2.stroke();
      }
      let seed = 11;
      for (const ch of `${zone}${card?.value ?? 0}`) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
      const r = rng(seed);
      g2.strokeStyle = 'rgba(255,255,255,.3)';
      g2.lineWidth = Math.max(1, iw * 0.015);
      for (let i = 0; i < 6; i++) {
        g2.beginPath();
        g2.arc((r() - 0.5) * iw * 0.9, ih * (0.05 + r() * 0.42), iw * (0.02 + r() * 0.035), 0, Math.PI * 2);
        g2.stroke();
      }
      // Sand at the bottom.
      g2.fillStyle = 'rgba(0,0,0,.25)';
      g2.beginPath();
      g2.moveTo(-iw / 2, ih / 2);
      g2.quadraticCurveTo(-iw * 0.1, ih / 2 - ih * 0.12, iw / 2, ih / 2 - ih * 0.04);
      g2.lineTo(iw / 2, ih / 2);
      g2.closePath();
      g2.fill();
    },
  });
  // Top strip: the number (or a map mark) at top left, the site's emblem at top right.
  const cx = -w / 2 + w * 0.2;
  const cy = -h / 2 + w * 0.2;
  if (isMap) mapIcon(g, cx + w * 0.02, cy, w * 0.28, { seed: 5 });
  else outlined(g, String(card.value), cx, cy + w * 0.01, { size: w * 0.3, color: CREAM, stroke: INK, font: SERIF, line: Math.max(2, w * 0.05) });
  siteIcon(g, zone, w / 2 - w * 0.2, cy, w * 0.24, lighten(ink, 0.35), { t });
  // Middle: a big number with the emblem behind it, or a big map.
  if (isMap) {
    mapIcon(g, 0, h * 0.06, w * 0.72, { seed: 9 });
    outlined(g, 'MAP', 0, h * 0.33, { size: w * 0.17, color: '#ffe08a', stroke: INK, weight: 900, line: Math.max(2, w * 0.035) });
  } else {
    g.save();
    g.globalAlpha *= 0.32;
    siteIcon(g, zone, 0, h * 0.08, w * 0.78, lighten(ink, 0.5), { t });
    g.restore();
    outlined(g, String(card.value), 0, h * 0.1, { size: w * 0.56, color: CREAM, stroke: INK, font: SERIF, line: Math.max(3, w * 0.07) });
  }
  g.restore();
}

/** The back of a card: deep water, a brass porthole and the name. */
export function drawBack(g, x, y, w, h, { rot = 0, shadow = true } = {}) {
  g.save();
  g.translate(x, y);
  if (rot) g.rotate(rot);
  cardBody(g, w, h, {
    top: '#1f6f8b',
    bottom: '#071a2c',
    shadow,
    inside(g2, iw, ih) {
      // Light rays from the surface.
      g2.fillStyle = 'rgba(255,255,255,.06)';
      for (let i = 0; i < 5; i++) {
        g2.beginPath();
        g2.moveTo(-iw * 0.5 + i * iw * 0.25, -ih / 2);
        g2.lineTo(-iw * 0.38 + i * iw * 0.25, -ih / 2);
        g2.lineTo(-iw * 0.1 + i * iw * 0.2, ih / 2);
        g2.lineTo(-iw * 0.3 + i * iw * 0.2, ih / 2);
        g2.closePath();
        g2.fill();
      }
      g2.strokeStyle = 'rgba(246,236,210,.22)';
      g2.lineWidth = Math.max(1, iw * 0.015);
      roundRect(g2, -iw / 2 + iw * 0.08, -ih / 2 + iw * 0.08, iw * 0.84, ih - iw * 0.16, iw * 0.06);
      g2.stroke();
    },
  });
  // The porthole.
  const r = w * 0.3;
  g.beginPath();
  g.arc(0, -h * 0.04, r, 0, Math.PI * 2);
  g.fillStyle = '#c8963e';
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1, w * 0.02);
  g.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.beginPath();
    g.arc(Math.cos(a) * r * 0.86, -h * 0.04 + Math.sin(a) * r * 0.86, Math.max(1, w * 0.022), 0, Math.PI * 2);
    g.fillStyle = '#7a5520';
    g.fill();
  }
  const glass = g.createRadialGradient(-r * 0.3, -h * 0.04 - r * 0.3, r * 0.05, 0, -h * 0.04, r * 0.72);
  glass.addColorStop(0, '#9fe6f5');
  glass.addColorStop(1, '#0d3d5c');
  g.beginPath();
  g.arc(0, -h * 0.04, r * 0.7, 0, Math.PI * 2);
  g.fillStyle = glass;
  g.fill();
  g.stroke();
  // A little fish in the porthole.
  g.save();
  g.translate(0, -h * 0.04);
  g.fillStyle = '#ffb347';
  g.beginPath();
  g.ellipse(-r * 0.05, 0, r * 0.26, r * 0.14, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(r * 0.18, 0);
  g.lineTo(r * 0.36, -r * 0.13);
  g.lineTo(r * 0.36, r * 0.13);
  g.closePath();
  g.fill();
  g.fillStyle = INK;
  g.beginPath();
  g.arc(-r * 0.18, -r * 0.03, Math.max(1, r * 0.04), 0, Math.PI * 2);
  g.fill();
  g.restore();
  outlined(g, 'DEEP', 0, h * 0.27, { size: w * 0.17, color: CREAM, stroke: INK, font: SERIF, line: Math.max(2, w * 0.03) });
  outlined(g, 'DIVE', 0, h * 0.39, { size: w * 0.17, color: CREAM, stroke: INK, font: SERIF, line: Math.max(2, w * 0.03) });
  star(g, -w * 0.3, -h * 0.36, w * 0.04, '#ffd23f');
  star(g, w * 0.3, -h * 0.36, w * 0.04, '#ffd23f');
  g.restore();
}

/** An empty spot where a dive can start: a dashed outline with the site's emblem. */
export function drawSlot(g, zone, x, y, w, h, { hex = null } = {}) {
  const ink = hexOf(zone, hex);
  g.save();
  g.translate(x, y);
  g.strokeStyle = ink + '88';
  g.lineWidth = Math.max(2, w * 0.03);
  g.setLineDash([w * 0.08, w * 0.06]);
  roundRect(g, -w / 2, -h / 2, w, h, w * 0.11);
  g.stroke();
  g.setLineDash([]);
  g.globalAlpha *= 0.4;
  siteIcon(g, zone, 0, 0, w * 0.5, ink);
  g.restore();
}

// ---- For the phone's generic `art` support (see "Drawn art" in server/games/index.js) ----------

const parse = (name) => {
  const [zone, v] = String(name).split(':');
  return { zone, value: Number(v) || 0 };
};

/** Phone hand card: c = { art: 'zone:value', color } from server/games/deepdive.js. */
export function drawHandCard(g, c, w, h) {
  drawFace(g, parse(c.art), w / 2, h / 2, w - 4, h - 6, { hex: c.color, shadow: false });
}

/**
 * 'deck' (a card back), 'site:<zone>' (an emblem), 'map', or 'zone:value' (a mini card).
 */
export function drawNamed(g, name, x, y, s, c) {
  if (name === 'deck') return drawBack(g, x, y, s * 0.68, s * 0.97, { shadow: false });
  if (name === 'map') return mapIcon(g, x, y, s * 0.9);
  if (name.startsWith('site:')) return siteIcon(g, name.slice(5), x, y, s * 0.9, c ?? SITES[name.slice(5)]?.hex);
  if (name.startsWith('slot:')) return drawSlot(g, name.slice(5), x, y, s * 0.68, s * 0.97, { hex: c });
  drawFace(g, parse(name), x, y, s * 0.68, s * 0.97, { hex: c, shadow: false });
}
