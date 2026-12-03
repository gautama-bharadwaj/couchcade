// Doodle Post bots: a small sketchbook of doodles they know how to draw, and how they guess.
//
// A bot draws the first doodle whose tags match a word of its prompt ("shark in a bathtub" →
// a fish), else whatever it likes best. Each drawing is a little wobbly and placed a little
// differently, so it looks hand drawn. A bot recognises another bot's doodle most of the time
// (the server remembers what a bot drew); a person's drawing it can only guess at wildly.

import { encodeInk, SIZE } from '../../public/art/ink.js';

const P = { ink: 0, red: 1, orange: 2, yellow: 3, green: 4, blue: 5, purple: 6, brown: 7, pink: 8, grey: 9 };

// ---- Shapes (points in a 1000 x 1000 page) -----------------------------------------------
const ring = (cx, cy, rx, ry = rx, a0 = 0, a1 = Math.PI * 2, n = 28) => {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
  }
  return pts;
};
const poly = (...xy) => xy;
const S = (pen, width, pts) => ({ pen: P[pen], width, pts });

const DOODLES = [
  { name: 'sun', tags: ['sun', 'sunburn', 'heatwave', 'summer', 'desert', 'beach'], draw: () => [
    S('orange', 2, ring(500, 500, 170)),
    ...Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2;
      return S('yellow', 2, poly(500 + Math.cos(a) * 230, 500 + Math.sin(a) * 230, 500 + Math.cos(a) * 330, 500 + Math.sin(a) * 330));
    }),
    S('ink', 1, [440, 460]), S('ink', 1, [560, 460]), S('ink', 1, ring(500, 520, 70, 50, 0.3, Math.PI - 0.3, 10)),
  ] },
  { name: 'moon', tags: ['moon', 'night', 'eclipse', 'werewolf'], draw: () => [
    S('yellow', 2, [...ring(500, 500, 280, 280, -1.9, 1.9, 24), ...ring(590, 500, 200, 230, 1.75, -1.75, 20)]),
    S('ink', 1, [180, 220]), S('ink', 1, [820, 300]), S('ink', 1, [760, 820]),
  ] },
  { name: 'star', tags: ['star', 'comet', 'medal', 'trophy', 'shooting', 'magic', 'fairy', 'wizard'], draw: () => {
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 ? 140 : 340;
      pts.push(500 + Math.cos(a) * r, 520 + Math.sin(a) * r);
    }
    return [S('yellow', 2, pts), S('orange', 1, pts)];
  } },
  { name: 'heart', tags: ['heart', 'love', 'hug', 'wedding', 'date', 'valentine'], draw: () => {
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const t = (i / 40) * Math.PI * 2;
      pts.push(500 + 16 * Math.sin(t) ** 3 * 20, 480 - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 20);
    }
    return [S('red', 3, pts)];
  } },
  { name: 'house', tags: ['house', 'home', 'barn', 'castle', 'cabin', 'school', 'building', 'skyscraper'], draw: () => [
    S('ink', 1, poly(250, 480, 250, 800, 750, 800, 750, 480)),
    S('red', 2, poly(200, 500, 500, 220, 800, 500)),
    S('brown', 1, poly(450, 800, 450, 640, 550, 640, 550, 800)),
    S('blue', 1, poly(300, 540, 400, 540, 400, 620, 300, 620, 300, 540)),
    S('blue', 1, poly(600, 540, 700, 540, 700, 620, 600, 620, 600, 540)),
  ] },
  { name: 'tree', tags: ['tree', 'forest', 'palm', 'jungle', 'leaf', 'garden', 'gardening', 'lumberjack'], draw: () => [
    S('brown', 2, poly(470, 850, 480, 560, 520, 560, 530, 850)),
    S('green', 2, [...ring(400, 450, 120, 110), ...ring(600, 450, 120, 110)]),
    S('green', 2, ring(500, 330, 150, 130)),
  ] },
  { name: 'flower', tags: ['flower', 'rose', 'daisy', 'garden', 'bee', 'butterfly', 'spring'], draw: () => [
    S('green', 1, poly(500, 880, 500, 520)),
    S('green', 1, ring(560, 720, 60, 30)),
    ...Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2;
      return S('pink', 2, ring(500 + Math.cos(a) * 110, 420 + Math.sin(a) * 110, 70));
    }),
    S('yellow', 3, [500, 420]),
  ] },
  { name: 'cat', tags: ['cat', 'kitten', 'lion', 'tiger', 'burglar', 'whisker', 'pet'], draw: () => [
    S('orange', 1, ring(500, 540, 230, 200)),
    S('orange', 1, poly(320, 420, 330, 230, 440, 350)),
    S('orange', 1, poly(560, 350, 670, 230, 680, 420)),
    S('ink', 2, [420, 500]), S('ink', 2, [580, 500]),
    S('pink', 1, poly(480, 570, 520, 570, 500, 600, 480, 570)),
    S('ink', 0, poly(470, 600, 180, 560)), S('ink', 0, poly(470, 620, 180, 650)),
    S('ink', 0, poly(530, 600, 820, 560)), S('ink', 0, poly(530, 620, 820, 650)),
  ] },
  { name: 'fish', tags: ['fish', 'shark', 'goldfish', 'whale', 'fishing', 'sushi', 'ocean', 'sea', 'aquarium', 'bathtub'], draw: () => [
    S('blue', 1, ring(450, 500, 260, 150)),
    S('blue', 1, poly(700, 500, 860, 380, 860, 620, 700, 500)),
    S('ink', 2, [320, 470]),
    S('blue', 0, ring(150, 380, 30)), S('blue', 0, ring(110, 280, 22)),
  ] },
  { name: 'car', tags: ['car', 'taxi', 'traffic', 'road', 'trip', 'drive', 'race', 'bus', 'truck', 'ambulance'], draw: () => [
    S('red', 2, poly(150, 650, 150, 520, 300, 520, 380, 400, 640, 400, 720, 520, 850, 540, 850, 650, 150, 650)),
    S('ink', 2, ring(300, 670, 70)), S('ink', 2, ring(700, 670, 70)),
    S('blue', 1, poly(410, 430, 500, 430, 500, 510, 350, 510, 410, 430)),
  ] },
  { name: 'boat', tags: ['boat', 'sailboat', 'ship', 'pirate', 'canoe', 'sail', 'island', 'anchor', 'bottle'], draw: () => [
    S('brown', 2, poly(180, 620, 820, 620, 720, 760, 280, 760, 180, 620)),
    S('ink', 1, poly(500, 620, 500, 200)),
    S('red', 1, poly(510, 220, 760, 560, 510, 560, 510, 220)),
    S('blue', 1, poly(80, 820, 200, 790, 320, 820, 440, 790, 560, 820, 680, 790, 800, 820, 920, 790)),
  ] },
  { name: 'cloud', tags: ['cloud', 'rain', 'storm', 'thunderstorm', 'weather', 'sky', 'angry', 'umbrella', 'puddle', 'lightning'], draw: () => [
    S('grey', 2, [...ring(330, 450, 110, 100, Math.PI * 0.5, Math.PI * 1.6, 12), ...ring(480, 350, 150, 130, Math.PI, Math.PI * 2, 14), ...ring(660, 430, 120, 110, Math.PI * 1.4, Math.PI * 2.5, 12), 330, 550]),
    S('blue', 1, poly(330, 650, 310, 720)), S('blue', 1, poly(470, 650, 450, 720)), S('blue', 1, poly(610, 650, 590, 720)),
    S('yellow', 2, poly(520, 600, 460, 730, 540, 730, 480, 870)),
  ] },
  { name: 'rainbow', tags: ['rainbow', 'unicorn', 'colors', 'happy'], draw: () => ['red', 'orange', 'yellow', 'green', 'blue', 'purple'].map((c, i) => S(c, 2, ring(500, 720, 400 - i * 34, 400 - i * 34, Math.PI, Math.PI * 2, 30))) },
  { name: 'mountain', tags: ['mountain', 'volcano', 'hill', 'skiing', 'avalanche', 'climb', 'yeti', 'snow'], draw: () => [
    S('ink', 2, poly(80, 820, 380, 300, 560, 600, 680, 420, 920, 820)),
    S('grey', 1, poly(300, 440, 380, 300, 460, 440)),
    S('red', 3, poly(380, 290, 360, 180)), S('orange', 2, poly(390, 280, 440, 160)),
  ] },
  { name: 'snowman', tags: ['snowman', 'snowflake', 'winter', 'igloo', 'cold', 'freeze', 'frozen'], draw: () => [
    S('ink', 1, ring(500, 720, 170)), S('ink', 1, ring(500, 450, 120)), S('ink', 1, ring(500, 260, 85)),
    S('orange', 2, poly(500, 270, 600, 290)),
    S('ink', 2, [470, 240]), S('ink', 2, [530, 240]),
    S('brown', 1, poly(390, 450, 230, 360)), S('brown', 1, poly(610, 450, 770, 360)),
  ] },
  { name: 'ghost', tags: ['ghost', 'haunted', 'spooky', 'boo', 'mummy', 'vampire', 'zombie', 'monster'], draw: () => [
    S('grey', 2, [300, 820, ...ring(500, 400, 200, 230, Math.PI, Math.PI * 2, 20), 700, 820, 640, 760, 580, 820, 500, 760, 420, 820, 360, 760, 300, 820]),
    S('ink', 3, [430, 400]), S('ink', 3, [570, 400]), S('ink', 2, ring(500, 520, 40, 50)),
  ] },
  { name: 'rocket', tags: ['rocket', 'spaceship', 'astronaut', 'space', 'launch', 'alien', 'planet', 'saucer'], draw: () => [
    S('grey', 2, poly(500, 120, 600, 300, 600, 680, 400, 680, 400, 300, 500, 120)),
    S('blue', 1, ring(500, 380, 50)),
    S('red', 1, poly(400, 540, 300, 720, 400, 680)), S('red', 1, poly(600, 540, 700, 720, 600, 680)),
    S('orange', 3, poly(440, 720, 500, 880, 560, 720)),
  ] },
  { name: 'apple', tags: ['apple', 'fruit', 'cherry', 'tomato', 'teacher'], draw: () => [
    S('red', 3, [...ring(420, 550, 180, 210, -1.4, 1.6, 16), ...ring(580, 550, 180, 210, 1.5, 4.6, 16)]),
    S('brown', 2, poly(500, 360, 520, 240)),
    S('green', 1, ring(580, 270, 60, 30)),
  ] },
  { name: 'balloon', tags: ['balloon', 'party', 'birthday', 'gift', 'celebration', 'hot air'], draw: () => [
    S('red', 2, ring(500, 360, 180, 220)),
    S('red', 1, poly(480, 590, 520, 590, 500, 570, 480, 590)),
    S('ink', 0, poly(500, 590, 470, 680, 530, 760, 480, 880)),
  ] },
  { name: 'smiley', tags: ['smiley', 'face', 'happy', 'smile', 'laugh', 'wink', 'selfie', 'yawn', 'sneeze'], draw: () => [
    S('yellow', 2, ring(500, 500, 300)),
    S('ink', 3, [400, 420]), S('ink', 3, [600, 420]),
    S('ink', 2, ring(500, 520, 160, 130, 0.35, Math.PI - 0.35, 14)),
  ] },
  { name: 'umbrella', tags: ['umbrella', 'rain', 'raincoat', 'parasol'], draw: () => [
    S('purple', 2, [...ring(500, 460, 330, 260, Math.PI, Math.PI * 2, 20), 720, 460, 610, 420, 500, 460, 390, 420, 280, 460, 170, 460]),
    S('ink', 2, poly(500, 460, 500, 780, 540, 820, 590, 780)),
  ] },
  { name: 'pizza', tags: ['pizza', 'slice', 'delivery', 'cheese', 'food', 'lunch'], draw: () => [
    S('orange', 2, poly(500, 850, 230, 250, 770, 250, 500, 850)),
    S('brown', 3, poly(230, 250, 500, 200, 770, 250)),
    S('red', 3, [430, 380]), S('red', 3, [570, 400]), S('red', 3, [500, 560]),
  ] },
  { name: 'ice cream', tags: ['ice cream', 'cream', 'cone', 'dessert', 'milkshake', 'freeze', 'brain freeze'], draw: () => [
    S('brown', 1, poly(370, 480, 500, 880, 630, 480)),
    S('brown', 0, poly(400, 560, 590, 600)), S('brown', 0, poly(430, 660, 560, 680)),
    S('pink', 2, ring(500, 400, 150, 120)),
    S('red', 3, [500, 260]),
  ] },
  { name: 'robot', tags: ['robot', 'machine', 'computer', 'android', 'cyborg'], draw: () => [
    S('grey', 2, poly(360, 200, 640, 200, 640, 420, 360, 420, 360, 200)),
    S('blue', 3, [440, 300]), S('blue', 3, [560, 300]),
    S('ink', 1, poly(500, 200, 500, 120)), S('red', 3, [500, 110]),
    S('grey', 2, poly(320, 460, 680, 460, 680, 760, 320, 760, 320, 460)),
    S('grey', 1, poly(320, 520, 200, 640)), S('grey', 1, poly(680, 520, 800, 640)),
    S('grey', 1, poly(400, 760, 400, 880)), S('grey', 1, poly(600, 760, 600, 880)),
  ] },
  { name: 'snake', tags: ['snake', 'worm', 'hook', 'dragon', 'eel'], draw: () => {
    const pts = [];
    for (let i = 0; i <= 30; i++) pts.push(120 + i * 25, 500 + Math.sin(i / 3) * 140);
    return [S('green', 3, pts), S('ink', 2, [pts.at(-2) - 10, pts.at(-1) - 20]), S('red', 1, poly(pts.at(-2) + 20, pts.at(-1), pts.at(-2) + 80, pts.at(-1) + 10))];
  } },
  { name: 'spider', tags: ['spider', 'bug', 'web', 'insect', 'ant'], draw: () => [
    S('ink', 3, ring(500, 520, 110, 90)), S('ink', 3, ring(500, 380, 60)),
    ...[-1, 1].flatMap((s) => [0, 1, 2, 3].map((i) => S('ink', 1, poly(500 + s * 90, 480 + i * 30, 500 + s * 260, 380 + i * 90, 500 + s * 320, 500 + i * 110)))),
  ] },
  { name: 'clock', tags: ['clock', 'alarm', 'time', 'late', 'watch', 'early'], draw: () => [
    S('ink', 2, ring(500, 500, 300)),
    S('ink', 2, poly(500, 500, 500, 290)), S('red', 2, poly(500, 500, 640, 560)),
    ...Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      return S('ink', 1, [500 + Math.cos(a) * 260, 500 + Math.sin(a) * 260]);
    }),
  ] },
  { name: 'crown', tags: ['crown', 'king', 'queen', 'prince', 'princess', 'royal', 'castle'], draw: () => [
    S('yellow', 3, poly(250, 700, 220, 340, 380, 500, 500, 280, 620, 500, 780, 340, 750, 700, 250, 700)),
    S('red', 3, [500, 600]), S('blue', 2, [360, 620]), S('blue', 2, [640, 620]),
  ] },
  { name: 'mushroom', tags: ['mushroom', 'fungus', 'forest', 'toad'], draw: () => [
    S('red', 3, [...ring(500, 470, 300, 220, Math.PI, Math.PI * 2, 20), 200, 470]),
    S('ink', 1, poly(420, 470, 400, 800, 600, 800, 580, 470)),
    S('pink', 3, [400, 380]), S('pink', 3, [580, 340]), S('pink', 3, [660, 430]),
  ] },
  { name: 'cactus', tags: ['cactus', 'desert', 'dancing', 'western', 'cowboy'], draw: () => [
    S('green', 3, poly(500, 850, 500, 230)),
    S('green', 2, poly(500, 560, 360, 560, 360, 400)), S('green', 2, poly(500, 480, 640, 480, 640, 330)),
    S('brown', 1, poly(300, 860, 700, 860)),
  ] },
  { name: 'planet', tags: ['planet', 'saturn', 'space', 'world', 'globe', 'earth', 'black hole'], draw: () => [
    S('orange', 3, ring(500, 500, 200)),
    S('purple', 2, ring(500, 500, 380, 90, -0.2, Math.PI + 0.2, 24)),
    S('ink', 1, [160, 200]), S('ink', 1, [820, 220]), S('ink', 1, [780, 820]),
  ] },
  { name: 'wave', tags: ['wave', 'surfing', 'ocean', 'beach', 'swim', 'lifeguard', 'water', 'tsunami'], draw: () => {
    const pts = [];
    for (let i = 0; i <= 32; i++) pts.push(60 + i * 28, 640 + Math.sin(i / 2.4) * 70);
    return [S('blue', 3, pts), S('blue', 2, [...ring(560, 480, 190, 190, Math.PI * 1.05, Math.PI * 2.1, 18), ...ring(690, 520, 70, 70, 0, Math.PI, 8)]), S('yellow', 2, ring(160, 200, 70))];
  } },
  { name: 'egg', tags: ['egg', 'breakfast', 'chicken', 'bird', 'pancakes', 'nest'], draw: () => [
    S('ink', 1, [260, 500, 300, 320, 470, 250, 650, 290, 760, 420, 720, 620, 560, 740, 380, 720, 270, 640, 260, 500]),
    S('yellow', 3, ring(510, 500, 90)), S('orange', 2, ring(510, 500, 70)),
  ] },
  { name: 'eye', tags: ['eye', 'look', 'detective', 'spy', 'glasses', 'wink'], draw: () => [
    S('ink', 2, [...ring(500, 640, 350, 260, Math.PI * 1.2, Math.PI * 1.8, 16), ...ring(500, 360, 350, 260, Math.PI * 0.2, Math.PI * 0.8, 16), 220, 500]),
    S('blue', 3, ring(500, 500, 80)), S('ink', 3, [500, 500]),
  ] },
];

const byName = new Map(DOODLES.map((d) => [d.name, d]));
export const DOODLE_NAMES = DOODLES.map((d) => d.name);

const stem = (w) => w.replace(/(ies)$/, 'y').replace(/(?<=[^s])s$/, '');

/** The doodle a bot would draw for a prompt: a tag match if it knows one, else a favourite. */
export function doodleFor(prompt, rand = Math.random) {
  const text = String(prompt ?? '').toLowerCase();
  const words = text.split(/[^a-z]+/).filter(Boolean).map(stem);
  const hits = DOODLES.filter((d) => d.tags.some((t) => (t.includes(' ') ? text.includes(t) : words.some((w) => w === t || (t.length >= 3 && w.startsWith(t))))));
  const list = hits.length ? hits : DOODLES;
  return list[Math.floor(rand() * list.length)].name;
}

/** A bot's drawing of a doodle: wobbly, a little rotated and scaled, as ink text. */
export function drawDoodle(name, rand = Math.random) {
  const d = byName.get(name) ?? DOODLES[0];
  const rot = (rand() - 0.5) * 0.2;
  const scale = 0.82 + rand() * 0.14;
  const dx = (rand() - 0.5) * 80;
  const dy = (rand() - 0.5) * 80;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const strokes = d.draw().map((st) => {
    const pts = [];
    for (let i = 0; i + 1 < st.pts.length; i += 2) {
      const x = (st.pts[i] - SIZE / 2) * scale;
      const y = (st.pts[i + 1] - SIZE / 2) * scale;
      const wob = st.pts.length > 2 ? 7 : 0;
      pts.push(SIZE / 2 + dx + x * c - y * s + (rand() - 0.5) * wob, SIZE / 2 + dy + x * s + y * c + (rand() - 0.5) * wob);
    }
    return { ...st, pts };
  });
  return encodeInk(strokes);
}

// What a bot says a doodle looks like when it recognises it (sometimes a near miss).
const NEAR = {
  sun: ['sun', 'sunflower', 'lion'], moon: ['moon', 'banana', 'croissant'], star: ['star', 'starfish'], heart: ['heart', 'love'],
  house: ['house', 'barn', 'home'], tree: ['tree', 'broccoli'], flower: ['flower', 'daisy'], cat: ['cat', 'tiger', 'fox'],
  fish: ['fish', 'shark', 'goldfish'], car: ['car', 'taxi', 'race car'], boat: ['sailboat', 'pirate ship', 'boat'], cloud: ['thunderstorm', 'rain cloud', 'storm'],
  rainbow: ['rainbow', 'unicorn'], mountain: ['volcano', 'mountain', 'avalanche'], snowman: ['snowman', 'winter'], ghost: ['ghost', 'haunted house', 'boo'],
  rocket: ['rocket', 'spaceship', 'astronaut'], apple: ['apple', 'tomato', 'cherry'], balloon: ['balloon', 'birthday party'], smiley: ['smiley face', 'happy', 'sun'],
  umbrella: ['umbrella', 'rain'], pizza: ['pizza', 'cheese'], 'ice cream': ['ice cream', 'cone'], robot: ['robot', 'computer'],
  snake: ['snake', 'worm', 'dragon'], spider: ['spider', 'bug', 'octopus'], clock: ['clock', 'alarm clock', 'time'], crown: ['crown', 'king', 'queen'],
  mushroom: ['mushroom', 'toadstool'], cactus: ['cactus', 'desert'], planet: ['planet', 'saturn'], wave: ['wave', 'surfing', 'ocean'],
  egg: ['fried egg', 'egg', 'breakfast'], eye: ['eye', 'eyeball', 'detective'],
};
const WILD = ['potato', 'my uncle', 'a hat?', 'spaghetti', 'chaos', 'modern art', 'a dog', 'a bird', 'the ocean', 'feet', 'soup', 'a car', 'abstract cat', 'no idea', 'a lamp', 'cheese', 'a map', 'scribbles', 'a monster', 'dance party'];

/** A bot's guess at a drawing: `meant` is the doodle a bot drew it as (null for a person's drawing). */
export function botGuess(meant, prompt, rand = Math.random) {
  const pick = (a) => a[Math.floor(rand() * a.length)];
  if (meant && NEAR[meant]) {
    const r = rand();
    // When the doodle really was the prompt, it sometimes reads it exactly.
    if (r < 0.35 && prompt && String(prompt).toLowerCase().includes(meant)) return String(prompt).toLowerCase();
    if (r < 0.85) return pick(NEAR[meant]);
  }
  return pick(WILD);
}
