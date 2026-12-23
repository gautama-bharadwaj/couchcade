// Dive Log: a card game for exactly 2 divers. Hands are private on each phone; the TV shows
// both players' dives, the five discard piles and the cards left in the sea (the draw pile).
//
// Deck (60): five dive sites (Coral Reef, Kelp Forest, Shipwreck, Ice Caves, The Abyss), each
// with the numbers 2–10 and three Treasure Maps. Everyone starts with 8.
// On your turn:
//   1. Play a card on your own dive at its site, or discard it face up on that site's pile.
//      A dive only goes deeper: each number must be higher than the last one on it. Treasure Maps
//      go on a dive before any of its numbers.
//   2. Draw one: from the sea, or the top card of any pile (not the card you just discarded).
// The round ends the moment the sea runs out. Each dive you started scores its numbers added up,
// minus 20 (the cost of the trip), times 1 + its maps; 8 or more cards on it earn 20 more.
// Dives you never started score nothing. Three rounds; the highest total wins.
// Bots (lobby "Add bot") play from the bot section below, with small human-like delays.

const ZONES = [
  { id: 'reef', label: 'Coral Reef', short: 'Reef', hex: '#8c2747' },
  { id: 'kelp', label: 'Kelp Forest', short: 'Kelp', hex: '#1f5c49' },
  { id: 'wreck', label: 'Shipwreck', short: 'Wreck', hex: '#7d6218' },
  { id: 'ice', label: 'Ice Caves', short: 'Ice', hex: '#4a5770' },
  { id: 'abyss', label: 'The Abyss', short: 'Abyss', hex: '#663585' },
];
const zoneById = new Map(ZONES.map((z) => [z.id, z]));

const HAND_SIZE = 8;
const ROUNDS = 3;
const COST = 20; // what a dive costs to start
const BONUS_CARDS = 8; // a dive this long earns BONUS
const BONUS = 20;
const TURN_SECONDS = 60;
const DRAW_SECONDS = 20; // at least this long to pick where to draw from
const AWAY_TURN_SECONDS = 5; // turn length for a player whose phone dropped and didn't come back in time
const ROUND_END_SECONDS = 25; // the round's scores stay up this long unless both tap Next
const FINAL_SECONDS = 14;

export default {
  id: 'deepdive',
  title: 'Dive Log',
  tab: 'board',
  icon: '🤿',
  description: 'Two divers, five dive sites. Play rising numbers and only start the dives you can finish.',
  minPlayers: 2,
  maxPlayers: 2,
  controller: { type: 'screens' },
  // How to play, shown on the TV at the start (host can skip). Pictures: public/tv/games/rules/deepdive.js.
  rules: [
    { art: 'deeper', title: 'Five dives, always deeper', text: 'Each color is a dive site. Lay its cards on your side in rising order: every card must be higher than the last. Gaps are fine.' },
    { art: 'cost', title: 'Every dive costs 20', text: 'A dive scores its numbers added up, minus 20. Only start the dives you can finish, or you lose points.' },
    { art: 'maps', title: 'Treasure Maps', text: 'Play maps on a dive before its numbers. One map doubles that dive, two triple it. Losses too!' },
    { art: 'turn', title: 'Play one, then draw one', text: 'Play a card on your dive, or discard it on its pile. Then draw from the sea, or take the top card of any pile.' },
    { art: 'end', title: 'When the sea runs out', text: 'The round ends with the last card from the sea. Eight cards on one dive earn 20 more. Three rounds: highest total wins.' },
  ],

  create({ players }) {
    const seated = [...players.values()].filter((p) => p.connected).map((p) => p.id).slice(0, 2);
    const order = Math.random() < 0.5 ? seated : [...seated].reverse();
    const totals = new Map(order.map((id) => [id, 0]));
    const history = new Map(order.map((id) => [id, []])); // round scores
    let hands = new Map();
    let dives = new Map();
    let piles = {};
    let deck = [];

    let clock = 0;
    const st = {
      round: 0,
      phase: 'playing', // 'playing' | 'roundEnd' | 'final'
      turn: 0, // index into order
      starter: 0, // who started this round
      step: 'play', // 'play' | 'draw'
      left: TURN_SECONDS,
      selected: null, // card id the current player has picked up
      justDiscarded: null, // card id that can't be drawn straight back
      ready: new Set(),
      endLeft: 0,
      breakdown: null, // per player: { zone: { cards, score } } at the end of a round
      log: [],
      last: null, // { seq, by, kind: 'dive' | 'discard' | 'draw', card, zone, from }
      seq: 0,
      over: false,
    };

    const name = (id) => players.get(id)?.name ?? '?';
    const current = () => order[st.turn];
    const other = (id) => order.find((o) => o !== id);
    const say = (line) => {
      st.log.push(line);
      if (st.log.length > 5) st.log.shift();
    };

    function deal() {
      deck = shuffle(makeDeck());
      hands = new Map(order.map((id) => [id, deck.splice(-HAND_SIZE)]));
      dives = new Map(order.map((id) => [id, Object.fromEntries(ZONES.map((z) => [z.id, []]))]));
      piles = Object.fromEntries(ZONES.map((z) => [z.id, []]));
      st.round++;
      st.phase = 'playing';
      st.starter = st.round === 1 ? 0 : 1 - st.starter;
      st.turn = st.starter;
      st.step = 'play';
      st.left = TURN_SECONDS;
      st.selected = null;
      st.justDiscarded = null;
      st.ready = new Set();
      st.breakdown = null;
      say(`Round ${st.round}: ${name(current())} goes first`);
      botWait = clock + rand(1.5, 2.5);
    }

    /** The highest number on a dive (0 if only maps, or empty). */
    const topOf = (cards) => cards.reduce((m, c) => Math.max(m, c.value), 0);
    function canDive(id, card) {
      const cards = dives.get(id)[card.zone];
      if (card.value === 0) return cards.every((c) => c.value === 0);
      return card.value > topOf(cards);
    }

    function play(id, card, how) {
      const hand = hands.get(id);
      hand.splice(hand.indexOf(card), 1);
      st.selected = null;
      const z = zoneById.get(card.zone);
      if (how === 'dive') {
        const fresh = !dives.get(id)[card.zone].length;
        dives.get(id)[card.zone].push(card);
        say(`${name(id)} ${fresh ? 'starts a dive at' : 'goes deeper at'} ${z.label}: ${cardName(card)}`);
        st.justDiscarded = null;
      } else {
        piles[card.zone].push(card);
        say(`${name(id)} discards ${cardName(card)}`);
        st.justDiscarded = card.id;
      }
      st.last = { seq: ++st.seq, by: id, kind: how, card, zone: card.zone, fresh: how === 'dive' && dives.get(id)[card.zone].length === 1 };
      st.step = 'draw';
      st.left = Math.max(st.left, DRAW_SECONDS);
      botWait = clock + rand(0.8, 1.5);
    }

    function take(id, from) {
      let card;
      if (from === 'deck') card = deck.pop();
      else {
        card = piles[from].pop();
        say(`${name(id)} takes ${cardName(card)} from the pile`);
      }
      hands.get(id).push(card);
      st.last = { seq: ++st.seq, by: id, kind: 'draw', from, card: from === 'deck' ? null : card, zone: card.zone };
      st.justDiscarded = null;
      if (!deck.length) return endRound();
      st.turn = 1 - st.turn;
      st.step = 'play';
      st.left = TURN_SECONDS;
      botWait = clock + rand(1.2, 2.2);
    }

    function canTake(from) {
      if (from === 'deck') return deck.length > 0;
      const pile = piles[from];
      return !!pile?.length && pile.at(-1).id !== st.justDiscarded;
    }

    function endRound() {
      st.breakdown = {};
      for (const id of order) {
        const per = {};
        let sum = 0;
        for (const z of ZONES) {
          const cards = dives.get(id)[z.id];
          const score = scoreDive(cards);
          per[z.id] = { cards: cards.length, score };
          sum += score;
        }
        st.breakdown[id] = { zones: per, total: sum };
        totals.set(id, totals.get(id) + sum);
        history.get(id).push(sum);
      }
      const [a, b] = order;
      say(`The sea is empty! Round ${st.round}: ${name(a)} ${signed(st.breakdown[a].total)}, ${name(b)} ${signed(st.breakdown[b].total)}`);
      st.phase = st.round >= ROUNDS ? 'final' : 'roundEnd';
      st.endLeft = st.phase === 'final' ? FINAL_SECONDS : ROUND_END_SECONDS;
      st.ready = new Set();
      st.selected = null;
      st.last = { seq: ++st.seq, kind: 'end' };
    }

    function leader() {
      const [a, b] = order;
      const d = totals.get(a) - totals.get(b);
      return d > 0 ? a : d < 0 ? b : null;
    }

    // Time ran out: the bot's choice for this step, so a slow turn doesn't throw the game away.
    function autoMove() {
      const id = current();
      if (st.step === 'play') {
        const { card, how } = botChoosePlay(id);
        say(`${name(id)} ran out of time`);
        play(id, card, how);
      } else take(id, botChooseDraw(id));
    }

    // ---- Phone screens --------------------------------------------------------
    function cardView(c, id, { selectable = true } = {}) {
      const z = zoneById.get(c.zone);
      const ok = canDive(id, c);
      return {
        id: c.id, label: c.value ? `${z.short} ${c.value}` : `${z.short} map`, color: z.hex, art: `${c.zone}:${c.value}`,
        selected: st.selected === c.id && current() === id, dim: selectable && current() === id && st.step === 'play' && !ok && st.selected !== c.id,
      };
    }

    /** Your five dives as a strip of small tiles (the new look): site, score so far, the number to beat. */
    function diveStrip(id) {
      return ZONES.map((z) => {
        const cards = dives.get(id)[z.id];
        if (!cards.length) return { label: z.short, art: `site:${z.id}`, artColor: '#fff6ea', color: z.hex, value: '—', sub: 'no dive', dim: true };
        const top = topOf(cards);
        const maps = cards.filter((c) => !c.value).length;
        return {
          label: z.short, art: `site:${z.id}`, artColor: '#fff6ea', color: z.hex, value: signed(scoreDive(cards)),
          sub: `${top ? `at ${top}` : 'maps'}${maps ? ` ×${maps + 1}` : ''}${cards.length >= BONUS_CARDS ? ' +20' : ''}`,
        };
      });
    }

    function screenFor(id) {
      if (!hands.has(id)) return { title: 'Game in progress', lines: ['Dive Log is for two. Watch the TV, and play the winner next!'] };
      const hand = sortHand(hands.get(id));
      const s = { title: '', lines: [], art: 'deepdive' };

      if (st.phase !== 'playing') {
        const mine = st.breakdown[id];
        const theirs = st.breakdown[other(id)];
        const final = st.phase === 'final';
        const lead = leader();
        s.title = final ? (lead === id ? 'You win!' : lead ? `${name(lead)} wins` : "It's a tie!") : `Round ${st.round} over`;
        s.lines = [`This round: you ${signed(mine.total)}, ${name(other(id))} ${signed(theirs.total)}.`, `Total: you ${totals.get(id)}, ${name(other(id))} ${totals.get(other(id))}.`];
        s.cards = ZONES.filter((z) => mine.zones[z.id].cards).map((z) => ({
          label: `${z.label}: ${signed(mine.zones[z.id].score)}`, sub: `${mine.zones[z.id].cards} card${mine.zones[z.id].cards === 1 ? '' : 's'}`,
          color: z.hex, icons: dives.get(id)[z.id].map((c) => `${c.zone}:${c.value}`), art: `site:${z.id}`, artColor: z.hex,
        }));
        if (!final) {
          if (st.ready.has(id)) s.footer = `Waiting for ${name(other(id))}… (${Math.max(0, st.endLeft)}s)`;
          else {
            s.actions = [{ key: 'ready', label: `Start round ${st.round + 1}`, style: 'primary' }];
            s.footer = `Next round in ${Math.max(0, st.endLeft)}s`;
          }
        }
        return s;
      }

      const myTurn = current() === id;
      const timer = { left: Math.max(0, st.left), limit: st.step === 'draw' ? Math.max(DRAW_SECONDS, st.left) : TURN_SECONDS };
      s.strip = diveStrip(id);
      const sea = `${deck.length} card${deck.length === 1 ? '' : 's'} left in the sea · round ${st.round} of ${ROUNDS}`;
      s.footer = sea;

      if (myTurn && st.step === 'play') {
        s.timer = timer;
        const card = hands.get(id).find((c) => c.id === st.selected);
        s.hand = { key: 'card', title: 'Your hand', note: 'tap a card', cols: 4, cards: hand.map((c) => cardView(c, id)) };
        if (!card) {
          s.title = 'Your turn';
          s.hint = 'Tap a card to play it on your dive or discard it. Dimmed cards are too low for your dive.';
          return s;
        }
        const z = zoneById.get(card.zone);
        const ok = canDive(id, card);
        const fresh = !dives.get(id)[card.zone].length;
        s.title = 'Your turn';
        s.hint = `${cardName(card)}: ` + (ok ? (fresh ? `Starting a ${z.label} dive costs ${COST}: you'll want to add up to more than that.` : `Adds to your ${z.label} dive.`) : card.value ? `Too low for your ${z.label} dive (it's at ${topOf(dives.get(id)[card.zone])}). You can still discard it.` : `Your ${z.label} dive already has numbers, so maps can't go on it now.`);
        s.actions = [
          { key: 'dive', label: fresh ? `Start a ${z.label} dive` : `Dive: add to ${z.label}`, style: 'primary', disabled: !ok },
          { key: 'discard', label: `Discard on the ${z.short} pile`, style: 'secondary' },
        ];
        return s;
      }

      if (myTurn && st.step === 'draw') {
        s.timer = timer;
        s.title = 'Now draw a card';
        s.choose = {
          key: 'take',
          options: [
            { id: 'deck', label: 'Draw from the sea', sub: deck.length === 1 ? 'The last card: the round ends!' : `${deck.length} left`, art: 'deck' },
            ...ZONES.filter((z) => piles[z.id].length).map((z) => {
              const c = piles[z.id].at(-1);
              const back = c.id === st.justDiscarded;
              const fits = canDive(id, c);
              return { id: z.id, label: `Take ${cardName(c)}`, sub: back ? 'You just discarded it' : `From the ${z.short} pile${fits && dives.get(id)[z.id].length ? ' · fits your dive' : ''}`, art: `${c.zone}:${c.value}`, artColor: z.hex, disabled: back };
            }),
          ],
        };
        s.hand = { key: 'card', title: 'Your hand', note: 'after you draw', cols: 8, cards: hand.map((c) => cardView(c, id, { selectable: false })) };
        return s;
      }

      s.title = `${name(current())}'s turn`;
      s.lines = [st.step === 'play' ? `${name(current())} is choosing a card. Plan your next move!` : `${name(current())} is drawing.`];
      s.hand = { key: 'card', title: 'Your hand', note: 'plan your next move', cols: 4, cards: hand.map((c) => cardView(c, id, { selectable: false })) };
      return s;
    }

    // ---- Bots ---------------------------------------------------------------
    let botWait = 0;
    const isBot = (id) => !!players.get(id)?.bot;

    /** How much a card in hand is worth to `id` if kept: roughly its value toward a dive. */
    function keepValue(id, c) {
      const cards = dives.get(id)[c.zone];
      if (!canDive(id, c)) return -1; // dead for us
      const started = cards.length > 0;
      if (c.value === 0) return started ? 6 : 3;
      return started ? c.value : c.value * 0.5;
    }

    /** Would the opponent be glad to get this card? */
    function giftValue(id, c) {
      const opp = other(id);
      const cards = dives.get(opp)[c.zone];
      if (!canDive(opp, c)) return 0;
      if (!cards.length) return c.value >= 7 ? 2 : 0.5;
      return c.value === 0 ? 6 : 3 + c.value * 0.6;
    }

    function botChoosePlay(id) {
      const hand = hands.get(id);
      const late = deck.length;
      let best = null;
      const consider = (card, how, u) => {
        if (!best || u > best.u) best = { card, how, u };
      };
      for (const c of hand) {
        const cards = dives.get(id)[c.zone];
        const same = hand.filter((h) => h.zone === c.zone);
        if (canDive(id, c)) {
          if (cards.length) {
            // Going deeper on a started dive: small steps are good; skipping our own cards is bad.
            const top = topOf(cards);
            const skipped = same.filter((h) => h.value > top && h.value < c.value).reduce((s, h) => s + h.value, 0);
            const gap = c.value ? c.value - top : 0;
            let u = c.value ? 10 - (gap - 1) * (0.6 + (late / 44) * 2.4) - skipped * 1.2 : cards.every((k) => k.value === 0) && same.reduce((s, h) => s + h.value, 0) + topOf(cards) >= 18 ? 8 : -5;
            if (late < 8) u += 4; // the sea is running out: get cards down
            consider(c, 'dive', u);
          } else {
            // Starting a dive: only with enough of that site in hand, early enough to finish it.
            const handSum = same.reduce((s, h) => s + h.value, 0);
            const lowest = same.filter((h) => h.value).reduce((m, h) => Math.min(m, h.value), 99);
            const room = late / 8; // cards we might still add
            const expected = handSum + room * 3 - COST;
            const maps = same.filter((h) => h.value === 0).length;
            let u = -99;
            if (c.value === 0) u = handSum >= 15 && late > 16 ? 2 + expected / 3 : -99;
            else if (c.value === lowest && same.length >= 2) u = expected > 12 ? 1 + expected / 3 - (c.value - 2) * 0.5 + (maps ? -3 : 0) : -99;
            consider(c, 'dive', u);
          }
        }
        // Discarding: lose what we'd keep, worse if it helps the other diver.
        consider(c, 'discard', 1 - Math.max(0, keepValue(id, c)) * 0.6 - giftValue(id, c) - Math.random() * 0.3);
      }
      return best;
    }

    function botChooseDraw(id) {
      let best = 'deck';
      let bestU = 2.5;
      for (const z of ZONES) {
        if (!canTake(z.id)) continue;
        const c = piles[z.id].at(-1);
        const cards = dives.get(id)[z.id];
        let u = -1;
        if (canDive(id, c) && cards.length) u = c.value ? 8 - (c.value - topOf(cards)) : 5;
        // Deny the other diver a card they want.
        u = Math.max(u, giftValue(id, c) - 2);
        // Ahead with the sea nearly empty? Taking from a pile keeps the round going for us.
        if (deck.length <= 3 && leader() !== id) u += 2;
        if (u > bestU) {
          bestU = u;
          best = z.id;
        }
      }
      return best;
    }

    function botThink() {
      const id = current();
      if (!isBot(id) || clock < botWait) return;
      if (st.step === 'play') {
        const { card, how } = botChoosePlay(id);
        // Pick the card up first (the TV shows nothing of it), then play it a moment later.
        if (st.selected !== card.id) {
          st.selected = card.id;
          botWait = clock + rand(0.5, 1);
          return;
        }
        api.onAction(id, { key: how });
      } else api.onAction(id, { key: 'take', value: botChooseDraw(id) });
    }

    function readyBots() {
      for (const id of order) if (isBot(id) || !players.get(id)?.connected) st.ready.add(id);
    }

    deal();

    let acc = 0;
    const api = {
      update(dt) {
        clock += dt;
        if (st.phase === 'playing') botThink();
        else if (st.endLeft < (st.phase === 'final' ? FINAL_SECONDS : ROUND_END_SECONDS) - 3) readyBots();
        acc += dt;
        while (acc >= 1) {
          acc -= 1;
          if (st.phase === 'playing') st.left--;
          else st.endLeft--;
        }
        if (st.phase === 'final') {
          if (st.endLeft <= 0) st.over = true;
          return;
        }
        if (st.phase === 'roundEnd') {
          if (st.endLeft <= 0 || order.every((id) => st.ready.has(id))) deal();
          return;
        }
        // Whoever's turn it is dropped off the Wi-Fi and didn't come back while the TV counted down
        // (see waitingOn): don't make the table wait.
        if (players.get(current())?.gone) st.left = Math.min(st.left, AWAY_TURN_SECONDS);
        if (st.left <= 0) autoMove();
      },

      onAction(id, { key, value }) {
        if (!hands.has(id)) return;
        if (key === 'ready') {
          if (st.phase === 'roundEnd') st.ready.add(id);
          return;
        }
        if (st.phase !== 'playing' || current() !== id) return;
        const hand = hands.get(id);
        if (st.step === 'play') {
          if (key === 'card') {
            const c = hand.find((h) => h.id === value);
            if (c) st.selected = st.selected === c.id ? null : c.id;
            return;
          }
          const card = hand.find((h) => h.id === st.selected);
          if (!card) return;
          if (key === 'dive' && canDive(id, card)) return play(id, card, 'dive');
          if (key === 'discard') return play(id, card, 'discard');
          return;
        }
        if (st.step === 'draw' && key === 'take' && canTake(value)) take(id, value);
      },

      snapshot() {
        return {
          zones: ZONES,
          round: st.round,
          rounds: ROUNDS,
          phase: st.phase,
          deck: deck.length,
          turn: st.phase === 'playing' ? current() : null,
          step: st.step,
          left: st.left,
          endLeft: st.endLeft,
          limit: st.step === 'draw' ? DRAW_SECONDS : TURN_SECONDS,
          justDiscarded: st.justDiscarded,
          piles: Object.fromEntries(ZONES.map((z) => [z.id, { count: piles[z.id].length, top: piles[z.id].slice(-3) }])),
          log: st.log,
          last: st.last,
          breakdown: st.breakdown,
          leader: st.phase === 'final' ? leader() : null,
          players: order.map((id) => ({
            id, name: name(id), color: players.get(id)?.color ?? '#888', seat: players.get(id)?.colorIndex, bot: !!players.get(id)?.bot, connected: players.get(id)?.connected ?? false,
            hand: hands.get(id).length, total: totals.get(id), history: history.get(id), ready: st.ready.has(id),
            dives: Object.fromEntries(ZONES.map((z) => [z.id, dives.get(id)[z.id]])),
            scores: Object.fromEntries(ZONES.map((z) => [z.id, scoreDive(dives.get(id)[z.id])])),
          })),
        };
      },

      playerView(id) {
        const screen = screenFor(id);
        // The new look: your move floods the phone in your colour; the other merchant waits in night blue.
        if (order.includes(id) && st.phase === 'playing') screen.mode = current() === id ? 'turn' : 'wait';
        return { status: '', screen };
      },

      waitingOn: () => (st.phase === 'playing' ? [current()] : []),
      isOver: () => st.over,

      results() {
        const standings = order
          .map((id) => ({ id, name: name(id), color: players.get(id)?.color ?? '#888', score: `${totals.get(id)} pts` }))
          .sort((a, b) => totals.get(b.id) - totals.get(a.id));
        const lead = leader();
        const done = st.phase === 'final';
        return { title: lead ? `${name(lead)} ${done ? 'wins' : 'leads'}!` : done ? "It's a tie!" : 'Game ended', standings };
      },

      // For tests only.
      _debug: { st, hands: () => hands, dives: () => dives, piles: () => piles, deck: () => deck, order, totals },
    };
    return api;
  },
};

function makeDeck() {
  const deck = [];
  for (const z of ZONES) {
    for (let k = 0; k < 3; k++) deck.push({ id: `${z.id}-m${k}`, zone: z.id, value: 0 });
    for (let v = 2; v <= 10; v++) deck.push({ id: `${z.id}-${v}`, zone: z.id, value: v });
  }
  return deck; // 60
}

/** A dive's score: numbers added up, minus the cost, times 1 + maps, plus the long-dive bonus. */
export function scoreDive(cards) {
  if (!cards.length) return 0;
  const sum = cards.reduce((s, c) => s + c.value, 0);
  const maps = cards.filter((c) => c.value === 0).length;
  return (sum - COST) * (1 + maps) + (cards.length >= BONUS_CARDS ? BONUS : 0);
}

function cardName(c) {
  const z = zoneById.get(c.zone);
  return c.value ? `${z.short} ${c.value}` : `${z.short} Treasure Map`;
}

const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

function sortHand(hand) {
  const zi = (c) => ZONES.findIndex((z) => z.id === c.zone);
  return [...hand].sort((a, b) => zi(a) - zi(b) || a.value - b.value);
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function shuffle(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
