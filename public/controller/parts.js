// The shared phone parts of the new look. Games ask for them through their screen JSON (see "Phone screens"
// in server/games/index.js); controller.js calls these while it draws a screen. Styles are in
// public/kit/kit.css (classes k-*).
//
//   holdButton   an action with hold: true (or a number of seconds): press and keep holding to confirm
//   buildTray    screen.tray: the things you can do this turn, as cards; one you can't do says why
//   buildFan     screen.fan: your hand, fanned along the bottom; tap a card to play or pick it
//   buildSteppers  screen.tally with look: 'steppers': tap a card to add one, − to take one back

const mk = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

/**
 * A big button that only fires after being held for `seconds` (default 0.8). Letting go early cancels.
 * Shows a fill as it goes, so it's clear something is happening. Returns the <button>.
 */
export function holdButton(label, { sub = '', seconds = 0.8, disabled = false, onConfirm, buzz } = {}) {
  const b = mk('button', 'k-act');
  b.type = 'button';
  const fill = mk('span', 'fill');
  b.append(fill, mk('span', '', label));
  if (sub) b.append(mk('small', '', sub));
  b.disabled = !!disabled;
  let start = 0;
  let raf = 0;
  const set = (q) => b.style.setProperty('--fill', `${Math.round(q * 100)}%`);
  const stop = () => {
    cancelAnimationFrame(raf);
    start = 0;
    b.classList.remove('pressed');
    set(0);
  };
  const step = () => {
    if (!start) return;
    const q = Math.min(1, (performance.now() - start) / (seconds * 1000));
    set(q);
    if (q >= 1) {
      stop();
      buzz?.();
      onConfirm?.();
      return;
    }
    raf = requestAnimationFrame(step);
  };
  b.addEventListener('pointerdown', (e) => {
    if (b.disabled) return;
    e.preventDefault();
    b.setPointerCapture?.(e.pointerId);
    b.classList.add('pressed');
    start = performance.now();
    raf = requestAnimationFrame(step);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, stop);
  // Keyboard (desktop testing, accessibility): Enter or Space held works the same way.
  b.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && !start && !e.repeat) {
      e.preventDefault();
      b.classList.add('pressed');
      start = performance.now();
      raf = requestAnimationFrame(step);
    }
  });
  b.addEventListener('keyup', stop);
  b.setAttribute('aria-label', `${label} (press and hold)`);
  return b;
}

/**
 * screen.tray = { key, cards: [{ id, label, sub?, art?, ok?, why?, selected? }] }
 * ok: false = greyed, not tappable, with `why` in words ("Need 1 more wood").
 */
export function buildTray(tray, { act, art, artCanvas }) {
  const box = mk('div', 'k-tray');
  for (const c of tray.cards ?? []) {
    const ok = c.ok !== false;
    const b = mk('button', `k-tcard ${ok ? 'yes' : 'no'}${c.selected ? ' sel' : ''}`);
    b.type = 'button';
    const top = mk('div', 'top');
    const txt = mk('div');
    txt.append(mk('b', '', c.label));
    if (c.sub) txt.append(mk('small', '', c.sub));
    top.append(txt);
    if (c.art && art?.drawNamed) top.append(artCanvas(36, 36, (g) => art.drawNamed(g, c.art, 18, 18, 34, c.artColor)));
    b.append(top);
    if (!ok && c.why) b.append(mk('div', 'why', c.why));
    b.disabled = !ok;
    if (ok && tray.key) b.addEventListener('click', () => act(tray.key, c.id));
    box.append(b);
  }
  return box;
}

/**
 * screen.fan = { key?, cards: [{ id, label?, count?, art?, playable?, selected? }] }
 * Without key it's just a look at your hand. With art and an art module with drawNamed, the card shows the
 * picture; count is the big number (how many you hold).
 */
export function buildFan(fan, { act, art, artCanvas, width }) {
  const box = mk('div', 'k-fan');
  const cards = fan.cards ?? [];
  const n = cards.length;
  const w = Math.max(280, width || 360);
  const step = Math.min(72, (w - 110) / Math.max(1, n - 1));
  const spread = n > 6 ? 4 : 6;
  cards.forEach((c, i) => {
    const off = i - (n - 1) / 2;
    const b = mk('button', `k-card${c.count === 0 ? ' zero' : ''}${c.selected ? ' sel' : ''}`);
    b.type = 'button';
    b.style.left = `${w / 2 + off * step}px`;
    b.style.transform = `rotate(${off * spread}deg) translateY(${Math.abs(off) * 4}px)`;
    if (c.art && art?.drawNamed) b.append(artCanvas(48, 48, (g) => art.drawNamed(g, c.art, 24, 24, 44, c.artColor)));
    if (c.count != null) b.append(mk('b', '', String(c.count)));
    if (c.label) b.append(mk('span', 'lbl', c.label));
    b.setAttribute('aria-label', [c.label, c.count].filter((v) => v != null).join(' '));
    b.disabled = c.playable === false;
    if (fan.key && c.playable !== false) b.addEventListener('click', () => act(fan.key, c.id));
    box.append(b);
  });
  return box;
}

/**
 * screen.tally with look: 'steppers'. Same JSON and the same actions as the classic tally
 * ({ key, value: 'group:row:+' } or '-'), drawn as cards you tap to add, with a − under each.
 * A group may have a hint (default "tap to add · − to remove").
 */
export function buildSteppers(t, { act, art, artCanvas }) {
  const box = mk('div');
  box.style.cssText = 'display:grid;gap:10px';
  for (const g of t.groups ?? []) {
    const row = mk('div', 'k-steprow');
    const h = mk('h5');
    h.append(mk('span', '', g.title ?? ''), mk('span', '', t.locked ? '' : g.hint ?? 'tap to add · − to remove'));
    if (g.title || !t.locked) row.append(h);
    const grid = mk('div', 'k-stepgrid');
    grid.style.setProperty('--n', Math.max(1, (g.rows ?? []).length));
    for (const r of g.rows ?? []) {
      const v = r.value ?? 0;
      const full = r.max != null && v >= r.max;
      const cell = mk('div', `k-stepper${v > 0 ? ' has' : ''}${full ? ' full' : ''}`);
      const card = mk('button', 'st-card');
      card.type = 'button';
      if (r.art && art?.drawNamed) card.append(artCanvas(32, 32, (c) => art.drawNamed(c, r.art, 16, 16, 30, r.artColor)));
      else card.append(mk('i', '', r.label));
      if (r.art && r.label) card.append(mk('span', '', r.label));
      card.append(mk('b', 'n', String(v)));
      card.setAttribute('aria-label', `${r.label ?? r.id}: ${v}${t.locked ? '' : ', tap for one more'}`);
      card.disabled = !!t.locked || full;
      if (!t.locked) card.addEventListener('click', () => act(t.key, `${g.id}:${r.id}:+`));
      cell.append(card);
      if (!t.locked) {
        const minus = mk('button', 'st-minus', '−');
        minus.type = 'button';
        minus.setAttribute('aria-label', `one less ${r.label ?? r.id}`);
        minus.disabled = v <= 0;
        minus.addEventListener('click', () => act(t.key, `${g.id}:${r.id}:-`));
        cell.append(minus);
      }
      if (r.sub) cell.append(mk('div', 'sub', r.sub));
      grid.append(cell);
    }
    row.append(grid);
    box.append(row);
  }
  return box;
}
