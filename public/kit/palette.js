// The shared look: player seats, the colours that are never a player, fonts, and small colour helpers.
// Used by the TV (public/tv/) and the phones (public/controller/). Plain data and maths, no DOM, so tests
// can import it too.
//
// Rules (see the comments on each export):
//   - Player colours belong to players. Nothing else in a game (a suit, a team, "danger", "win", an accent)
//     may use a bright, saturated colour that could be mistaken for a player. Use SEMANTIC or cream/ink.
//   - Colour is never the only cue: every seat also has a mark (drawn on the pawn's belly, next to names)
//     and a dash pattern for anything drawn as a line in the player's colour (trails, routes, outlines).
//   - Text on a player colour is INK. Snow (seat 8) is near-white: use its `flood` for big fills.

/** Seat colours, in seat order. Must match COLORS in server/lobby.js. Picked for the largest worst-case
 *  difference (CIEDE2000) under normal, deuteranopia, protanopia and tritanopia vision, with ink text
 *  readable (at least 5.5:1) on every one. */
export const PLAYER_HEX = ['#fe4f59', '#83bcfd', '#27ddc3', '#f9dc31', '#9b76fd', '#e461b0', '#b4fc97', '#f89500', '#edeff6', '#b38f7f'];

export const INK = '#1d1020'; // outlines, text on colour, text on cards
export const CREAM = '#fff6ea'; // card stock, tokens, dialogs, the in-game accent
export const CREAM_2 = '#f1e4d3'; // card shade (lower edge, wells)

const SNOW_FLOOD = 'linear-gradient(160deg, #f6f8ff 0%, #dfe6f5 55%, #c9d3ea 100%)';

/**
 * The 10 seats. key: colour name. color: the seat colour. deep: a dark version (outlines, text on cream,
 * the waiting phone). mark: the seat's shape (drawMark in kit/pawn.js). dash: line pattern in units of the
 * line width (seatDash scales it). flood: a CSS background for big fills (only snow needs its own).
 */
export const SEATS = [
  { key: 'cherry', deep: '#8f1d27', mark: 'circle', glyph: '●', dash: [] },
  { key: 'sky', deep: '#1d4f8f', mark: 'triangle', glyph: '▲', dash: [2.2, 1.1] },
  { key: 'aqua', deep: '#0b6b5d', mark: 'square', glyph: '■', dash: [0.1, 1.5] },
  { key: 'lemon', deep: '#7a6400', mark: 'star', glyph: '★', dash: [3.2, 0.9, 0.1, 0.9] },
  { key: 'violet', deep: '#4a2a9e', mark: 'diamond', glyph: '◆', dash: [1.2, 1.2] },
  { key: 'magenta', deep: '#7d1a5a', mark: 'heart', glyph: '♥', dash: [0.1, 1.2, 1.6, 1.2] },
  { key: 'spring', deep: '#2e7a1c', mark: 'plus', glyph: '✚', dash: [4, 1] },
  { key: 'tangerine', deep: '#8a4700', mark: 'hexagon', glyph: '⬢', dash: [0.6, 0.8] },
  { key: 'snow', deep: '#4a5670', mark: 'moon', glyph: '☾', dash: [2.5, 0.8, 0.6, 0.8], flood: SNOW_FLOOD },
  { key: 'cocoa', deep: '#5a3f33', mark: 'bolt', glyph: '⚡', dash: [1.6, 0.6, 0.1, 0.6, 0.1, 0.6] },
].map((s, i) => ({ seat: i, color: PLAYER_HEX[i], flood: PLAYER_HEX[i], ...s }));

/**
 * The seat for a player from the server ({ seat } or just { color }), or for a colour string. Unknown
 * colours fall back to the nearest seat, so an old snapshot still gets a mark.
 */
export function seatOf(p) {
  if (p == null) return SEATS[0];
  if (typeof p === 'object' && Number.isInteger(p.seat) && SEATS[p.seat]) return SEATS[p.seat];
  const hex = String(typeof p === 'object' ? p.color : p).toLowerCase();
  const i = PLAYER_HEX.indexOf(hex);
  if (i >= 0) return SEATS[i];
  const rgb = hexRgb(hex);
  if (!rgb) return SEATS[0];
  let best = 0;
  let bestD = Infinity;
  PLAYER_HEX.forEach((h, j) => {
    const d = hexRgb(h).reduce((sum, v, k) => sum + (v - rgb[k]) ** 2, 0);
    if (d < bestD) [best, bestD] = [j, d];
  });
  return SEATS[best];
}

/** A player from the server with its seat filled in: { ...p, seat, mark, dash, deep, flood, glyph }. */
export const withSeat = (p) => ({ ...seatOf(p), ...p, color: p.color ?? seatOf(p).color, seat: seatOf(p).seat });

/** The seat's dash pattern for ctx.setLineDash, scaled to a line width. */
export const seatDash = (p, lineWidth) => (seatOf(p).dash || []).map((d) => d * lineWidth);

/**
 * Colours that are never a player. Every one is deep (cream text on top) or a treatment.
 *   suits: up to 6 categories (card suits, goods, sites). Always pair with the icon and pattern.
 *   vote:  yes = cream round tile with ✓, no = ink square tile with ✗. Shape first, never green vs red.
 *   danger: ash and hazard stripes; embers are small, never a red wash.
 *   gold: reward and winning, drawn as metal (gradient, rim, glint), never flat yellow.
 *   teams: crest + fabric + sash, never a player colour.
 */
export const SEMANTIC = {
  suits: [
    { id: 'tide', name: 'Tide', color: '#1f3b73', edge: '#5b7cc0', icon: 'wave', pattern: 'waves' },
    { id: 'moss', name: 'Moss', color: '#17473a', edge: '#5f9e7f', icon: 'leaf', pattern: 'dots' },
    { id: 'wine', name: 'Wine', color: '#7a1f3d', edge: '#c0607e', icon: 'drop', pattern: 'stripes' },
    { id: 'brass', name: 'Brass', color: '#6b5212', edge: '#b0923e', icon: 'sun', pattern: 'checks' },
    { id: 'slate', name: 'Slate', color: '#3f4a5c', edge: '#8794aa', icon: 'stone', pattern: 'grid' },
    { id: 'plum', name: 'Plum', color: '#55286a', edge: '#9a6db0', icon: 'moon', pattern: 'zigzag' },
  ],
  vote: {
    yes: { bg: CREAM, ink: INK, glyph: '✓', shape: 'round', word: 'Yes' },
    no: { bg: INK, ink: CREAM, glyph: '✗', shape: 'square', word: 'No' },
  },
  danger: { base: '#241a1c', ash: '#5c5257', stripeA: INK, stripeB: '#e9dcc8', ember: '#ff9a52' },
  gold: { lo: '#7a4c00', mid: '#c98f1c', hi: '#ffe7a0', rim: '#4a2e00' },
  neutral: { light: '#e9dcc8', mid: '#8c7f86', dark: '#2a2230' },
  teams: [
    { id: 'moon', name: 'Moon', crest: 'moon', fabric: 'stars', base: '#27306a', thread: '#e9dcc8' },
    { id: 'sun', name: 'Sun', crest: 'sun', fabric: 'ticking', base: '#efe2c8', thread: '#7a1f3d' },
    { id: 'anchor', name: 'Anchor', crest: 'anchor', fabric: 'sailor', base: '#1f3b73', thread: '#efe2c8' },
    { id: 'oak', name: 'Oak', crest: 'leaf', fabric: 'gingham', base: '#17473a', thread: '#efe2c8' },
  ],
};

/** World accents that can't be mistaken for a player. Use one of these, or the world's own deep/cream tone. */
export const SAFE_ACCENTS = { cream: CREAM, brass: '#8a5a00', navy: '#1f3b73', forest: '#17473a', wine: '#7a1f3d', slate: '#3f4a5c', plum: '#55286a', ink: INK };

/** The platform's own colours (lobby velvet, the waiting phone). */
export const PLATFORM = { plum950: '#150818', plum900: '#1f0c27', plum800: '#2b1235', plum700: '#45184f', plum500: '#7d4a86', plum300: '#c7a6cf', night: '#102a3d', night2: '#0a1c2b', nightText: '#b9d3e3' };

// ---- Fonts ----------------------------------------------------------------------------
// Self-hosted (public/kit/fonts/, loaded by public/kit/kit.css), so they work offline and in the packaged
// apps. Display is for names, numbers and big moments only; everything people read uses TEXT.
export const DISPLAY = "'Bagel Fat One', 'Trebuchet MS', sans-serif";
export const TEXT = "'Atkinson Hyperlegible', system-ui, sans-serif";
/** A canvas font string: canvasFont('display', 64) or canvasFont('text', 30, 400). Text defaults to bold. */
export const canvasFont = (kind, px, weight) => (kind === 'display' ? `${weight || 400} ${px}px ${DISPLAY}` : `${weight || 700} ${px}px ${TEXT}`);

/** Resolves once the kit fonts are loaded (or after 3 s), so canvas text never draws in a fallback font
 *  for good. Canvas code that draws every frame doesn't need it. */
export const fontsReady = typeof document === 'undefined' || !document.fonts
  ? Promise.resolve()
  : Promise.race([
    Promise.all([`400 40px ${DISPLAY}`, `400 20px ${TEXT}`, `700 20px ${TEXT}`].map((f) => document.fonts.load(f).catch(() => null))),
    new Promise((r) => setTimeout(r, 3000)),
  ]);

// ---- Colour helpers -------------------------------------------------------------------
export function hexRgb(h) {
  h = String(h).trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
/** Mix a hex colour toward black (a < 0) or white (a > 0); returns 'rgb(…)'. */
export function shade(h, a) {
  const [r, g, b] = hexRgb(h) ?? [128, 128, 128];
  const f = a < 0 ? 0 : 255;
  const p = Math.abs(a);
  return `rgb(${Math.round(r + (f - r) * p)},${Math.round(g + (f - g) * p)},${Math.round(b + (f - b) * p)})`;
}
export function rgba(h, a) {
  const [r, g, b] = hexRgb(h) ?? [128, 128, 128];
  return `rgba(${r},${g},${b},${a})`;
}
/** WCAG contrast ratio between two hex colours. */
export function contrast(a, b) {
  const lum = (h) => {
    const [r, g, b2] = hexRgb(h).map((v) => {
      v /= 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b2;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
