// Bazaar: a two-merchant trading game. A market row of five cards sits on the TV; each hand stays
// private on its phone, and each merchant keeps a line of bullock carts in front of them.
//
// Deck (57): Saffron 6, Pearls 6, Indigo 7, Silk 8, Tea 9, Pepper 9, Bullock carts 12.
// The market starts with 3 carts and 2 cards from the deck; each merchant gets 5 cards (any
// carts among them go straight to their line of carts).
// On your turn, do one thing:
//   Take one good from the market into your hand (7 cards at most; carts don't count).
//   Take every cart in the market.
//   Swap: take 2 or more goods and give back as many cards from your hand and/or carts
//     (you can't take and give the same good).
//   Sell any number of one good from your hand (Saffron, Pearls and Indigo: 2 or more). Each sold
//     card earns the top coin of that good's stack, so early sales pay best. Selling 3, 4 or 5+ at
//     once also earns a hidden bonus coin from that size's pile.
// Gaps in the market refill from the deck. The round ends when three goods' coin stacks are empty
// or the deck can't refill the market. Whoever has more carts earns 4 more. The richest merchant
// wins the round and a trophy; two trophies win the game. The loser of a round starts the next one.
// Bots (lobby "Add bot") play from the bot section below.

// Each good has one coin fewer than it has cards.
export const GOODS = [
  { id: 'saffron', label: 'Saffron', count: 6, tokens: [8, 7, 6, 5, 4], precious: true },
  { id: 'pearl', label: 'Pearls', count: 6, tokens: [7, 6, 5, 5, 4], precious: true },
  { id: 'indigo', label: 'Indigo', count: 7, tokens: [6, 5, 5, 4, 4, 3], precious: true },
  { id: 'silk', label: 'Silk', count: 8, tokens: [5, 4, 3, 2, 2, 1, 1] },
  { id: 'tea', label: 'Tea', count: 9, tokens: [4, 4, 3, 2, 2, 1, 1, 1] },
  { id: 'pepper', label: 'Pepper', count: 9, tokens: [4, 3, 2, 2, 1, 1, 1, 1] },
];
const goodById = new Map(GOODS.map((g) => [g.id, g]));
const CARTS = 12;
const BONUS = { 3: [1, 1, 2, 2, 3, 3, 4], 4: [3, 4, 4, 5, 6, 7], 5: [7, 8, 9, 9, 11] };
const CART_BONUS = 4;
const HAND_LIMIT = 7;
const MARKET_SIZE = 5;
const START_CARTS = 3;
const START_HAND = 5;
const TROPHIES_TO_WIN = 2;
const EMPTY_STACKS_END = 3;
const TURN_SECONDS = 60;
const AWAY_TURN_SECONDS = 8;
const ROUND_END_SECONDS = 20; // the round summary stays up this long (or until both tap Next)
const GAME_END_SECONDS = 9;

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const labelOf = (type) => (type === 'cart' ? 'Bullock cart' : goodById.get(type).label);
const nameOf = (type, n) => (type === 'cart' ? plural(n, 'cart') : `${n} ${goodById.get(type).label}`);

export default {
  id: 'bazaar',
  title: 'Bazaar',
  tab: 'board',
  icon: '🐂',
  description: 'Two merchants, one market. Trade spices, sell sets, keep your bullock carts.',
  minPlayers: 2,
  maxPlayers: 2,
  controller: { type: 'screens' },
  // How to play, shown on the TV at the start (host can skip). Pictures: public/tv/games/rules/bazaar.js.
  rules: [
    { art: 'goal', title: 'Out-trade your rival', text: 'Two merchants share one market. Collect goods, sell them for coins, and win two rounds to win the bazaar.' },
    { art: 'take', title: 'Take a good, or all the carts', text: 'Take one card from the market into your hand, seven at most. Or take every bullock cart at once. New cards fill the gaps.' },
    { art: 'swap', title: 'Or make a swap', text: 'Take two or more goods, and give back the same number of cards from your hand or your bullock carts.' },
    { art: 'sell', title: 'Sell a set', text: 'Sell any number of one good. The first coins pay the most, so sell early. Saffron, pearls and indigo sell in twos or more.' },
    { art: 'bonus', title: 'Big sets earn bonus coins', text: 'Sell three, four or five at once for a bonus coin. Whoever has more bullock carts earns four more at the end of the round.' },
    { art: 'end', title: 'When the round ends', text: 'When three kinds of coins run out, or the deck can\'t refill the market, the richest merchant wins the round.' },
  ],

  create({ players }) {
    // Two seats. The platform keeps the lobby to two players; if more ever start, the rest watch.
    const order = shuffle([...players.values()].filter((p) => p.connected).map((p) => p.id)).slice(0, 2);
    const name = (id) => players.get(id)?.name ?? '?';
    const color = (id) => players.get(id)?.color ?? '#888';
    const other = (id) => order.find((o) => o !== id);
    const isBot = (id) => !!players.get(id)?.bot;

    let clock = 0;
    let seq = 0;
    let nextCard = 0;
    const trophies = new Map(order.map((id) => [id, 0]));
    const totals = new Map(order.map((id) => [id, 0])); // coins over the whole game, for the results
    const st = {
      phase: 'play', // 'play' | 'roundEnd' | 'over'
      round: 0,
      turn: 0,
      left: TURN_SECONDS,
      phaseLeft: 0,
      log: [],
      last: null, // the latest move, for the TV: { seq, by, kind, took, gave, sold, refill }
      summary: null, // the round's breakdown while phase is roundEnd/over
      winner: null,
      ready: new Set(),
    };
    let R; // this round: { deck, market, hands, carts, tokens, bonus, earned }
    const sel = { market: new Set(), hand: new Set(), carts: 0 };

    const say = (line) => {
      st.log.push(line);
      if (st.log.length > 5) st.log.shift();
    };
    const current = () => order[st.turn];
    const card = (type) => ({ id: `k${nextCard++}`, type });

    function startRound(starter) {
      st.round++;
      const deck = [];
      for (const g of GOODS) for (let i = 0; i < g.count; i++) deck.push(card(g.id));
      for (let i = 0; i < CARTS - START_CARTS; i++) deck.push(card('cart'));
      R = {
        deck: shuffle(deck),
        market: [],
        hands: new Map(order.map((id) => [id, []])),
        carts: new Map(order.map((id) => [id, []])),
        tokens: new Map(GOODS.map((g) => [g.id, [...g.tokens]])),
        bonus: Object.fromEntries(Object.entries(BONUS).map(([k, v]) => [k, shuffle(v)])),
        earned: new Map(order.map((id) => [id, { goods: [], bonus: [] }])),
        sold: 0, // cards sold this round (a stack can run out of coins before its cards do)
      };
      for (let i = 0; i < START_CARTS; i++) R.market.push(card('cart'));
      while (R.market.length < MARKET_SIZE) R.market.push(R.deck.pop());
      for (const id of order) {
        for (let i = 0; i < START_HAND; i++) {
          const c = R.deck.pop();
          (c.type === 'cart' ? R.carts : R.hands).get(id).push(c);
        }
      }
      st.phase = 'play';
      st.turn = order.indexOf(starter);
      st.left = TURN_SECONDS;
      st.summary = null;
      st.ready = new Set();
      st.last = { seq: ++seq, kind: 'deal' };
      clearSel();
      botWait = clock + rand(1.5, 2.5);
      say(`Round ${st.round}. ${name(starter)} starts.`);
    }

    function clearSel() {
      sel.market.clear();
      sel.hand.clear();
      sel.carts = 0;
    }

    const coinsOf = (id) => R.earned.get(id).goods.reduce((s, t) => s + t.value, 0);
    const bonusSum = (id) => R.earned.get(id).bonus.reduce((s, b) => s + b.value, 0);
    const emptyStacks = () => [...R.tokens.values()].filter((t) => !t.length).length;

    /** Refill the market from the deck. Returns the new cards, and whether it came up short. */
    function refill() {
      const added = [];
      while (R.market.length < MARKET_SIZE && R.deck.length) {
        const c = R.deck.pop();
        R.market.push(c);
        added.push(c.id);
      }
      return { added, short: R.market.length < MARKET_SIZE };
    }

    // ---- Moves (all validated; each returns an error string or null) -------------------------

    function validSale(id, ids) {
      const hand = R.hands.get(id);
      const cards = ids.map((cid) => hand.find((c) => c.id === cid));
      if (!cards.length || cards.some((c) => !c)) return { error: 'Pick cards from your hand to sell.' };
      const type = cards[0].type;
      if (cards.some((c) => c.type !== type)) return { error: 'You can only sell one kind of good at a time.' };
      if (goodById.get(type).precious && cards.length < 2) return { error: `${goodById.get(type).label} sells in twos or more.` };
      return { cards, type };
    }

    function validSwap(id, takeIds, giveIds, carts) {
      const hand = R.hands.get(id);
      const take = takeIds.map((cid) => R.market.find((c) => c.id === cid));
      const give = giveIds.map((cid) => hand.find((c) => c.id === cid));
      if (take.some((c) => !c || c.type === 'cart') || give.some((c) => !c)) return { error: 'Those cards moved. Pick again.' };
      if (take.length < 2) return { error: 'A swap takes at least 2 goods.' };
      if (carts > R.carts.get(id).length) return { error: 'You don\'t have that many carts.' };
      const n = give.length + carts;
      if (n !== take.length) return { error: `Give ${plural(take.length, 'card')} for the ${take.length} you take (you've picked ${n}).` };
      const takeTypes = new Set(take.map((c) => c.type));
      if (give.some((c) => takeTypes.has(c.type))) return { error: 'You can\'t take and give back the same good.' };
      if (hand.length - give.length + take.length > HAND_LIMIT) return { error: `That would leave you with more than ${HAND_LIMIT} cards.` };
      return { take, give };
    }

    function finishMove(id, move) {
      const { added, short } = refill();
      move.refill = added;
      move.seq = ++seq;
      move.by = id;
      st.last = move;
      clearSel();
      if (short || emptyStacks() >= EMPTY_STACKS_END) return endRound(short ? 'deck' : 'coins');
      st.turn = 1 - st.turn;
      st.left = TURN_SECONDS;
      botWait = clock + rand(1.6, 2.8);
    }

    function doTake(id, cid) {
      const i = R.market.findIndex((c) => c.id === cid);
      const c = R.market[i];
      if (!c || c.type === 'cart') return 'Pick a good to take.';
      if (R.hands.get(id).length >= HAND_LIMIT) return `Your hand is full (${HAND_LIMIT}). Sell or swap instead.`;
      R.market.splice(i, 1);
      R.hands.get(id).push(c);
      say(`${name(id)} took ${labelOf(c.type)}`);
      finishMove(id, { kind: 'take', took: [c] });
      return null;
    }

    function doCarts(id) {
      const carts = R.market.filter((c) => c.type === 'cart');
      if (!carts.length) return 'There are no carts in the market.';
      R.market = R.market.filter((c) => c.type !== 'cart');
      R.carts.get(id).push(...carts);
      say(`${name(id)} took ${nameOf('cart', carts.length)}`);
      finishMove(id, { kind: 'carts', took: carts });
      return null;
    }

    function doSwap(id, takeIds, giveIds, carts) {
      const v = validSwap(id, takeIds, giveIds, carts);
      if (v.error) return v.error;
      const hand = R.hands.get(id);
      const ownCarts = R.carts.get(id);
      const given = [...v.give, ...ownCarts.splice(ownCarts.length - carts, carts)];
      for (const c of v.give) hand.splice(hand.indexOf(c), 1);
      // Given cards take the places of the taken ones, so the market stays in order.
      const gaps = v.take.map((c) => R.market.indexOf(c)).sort((a, b) => a - b);
      gaps.forEach((at, k) => (R.market[at] = given[k]));
      hand.push(...v.take);
      say(`${name(id)} swapped ${plural(given.length, 'card')} for ${v.take.map((c) => labelOf(c.type)).join(', ')}`);
      finishMove(id, { kind: 'swap', took: v.take, gave: given });
      return null;
    }

    function doSell(id, ids) {
      const v = validSale(id, ids);
      if (v.error) return v.error;
      const hand = R.hands.get(id);
      for (const c of v.cards) hand.splice(hand.indexOf(c), 1);
      R.sold += v.cards.length;
      const stack = R.tokens.get(v.type);
      const coins = stack.splice(0, v.cards.length);
      const earned = R.earned.get(id);
      for (const value of coins) earned.goods.push({ good: v.type, value });
      const size = Math.min(5, v.cards.length);
      let bonus = null;
      if (size >= 3 && R.bonus[size].length) {
        bonus = { size, value: R.bonus[size].pop() };
        earned.bonus.push(bonus);
      }
      const sum = coins.reduce((s, x) => s + x, 0);
      say(`${name(id)} sold ${nameOf(v.type, v.cards.length)} for ${sum}${bonus ? ' + a bonus coin' : ''}`);
      finishMove(id, { kind: 'sell', sold: { type: v.type, cards: v.cards, coins, bonus: bonus ? bonus.size : null } });
      return null;
    }

    function endRound(why) {
      const ownCarts = order.map((id) => R.carts.get(id).length);
      const cartWinner = ownCarts[0] === ownCarts[1] ? null : order[ownCarts[0] > ownCarts[1] ? 0 : 1];
      const rows = order.map((id) => {
        const goods = coinsOf(id);
        const bonus = bonusSum(id);
        const cart = id === cartWinner ? CART_BONUS : 0;
        return { id, name: name(id), color: color(id), goods, goodsCount: R.earned.get(id).goods.length, bonus, bonusCoins: R.earned.get(id).bonus.map((b) => b.value), carts: R.carts.get(id).length, cart, total: goods + bonus + cart };
      });
      const [a, b] = rows;
      // Ties: more bonus coins, then more goods coins.
      const cmp = a.total - b.total || a.bonusCoins.length - b.bonusCoins.length || a.goodsCount - b.goodsCount;
      const winner = cmp === 0 ? null : cmp > 0 ? a.id : b.id;
      for (const r of rows) totals.set(r.id, totals.get(r.id) + r.total);
      if (winner) trophies.set(winner, trophies.get(winner) + 1);
      st.summary = { round: st.round, why, rows, winner, cartWinner };
      st.last = { seq: ++seq, kind: 'roundEnd' };
      say(winner ? `${name(winner)} wins round ${st.round}, ${Math.max(a.total, b.total)} to ${Math.min(a.total, b.total)}` : `Round ${st.round} is a dead heat`);
      const champ = order.find((id) => trophies.get(id) >= TROPHIES_TO_WIN);
      if (champ) {
        st.phase = 'over';
        st.winner = champ;
        st.phaseLeft = GAME_END_SECONDS + 6;
      } else {
        st.phase = 'roundEnd';
        st.phaseLeft = ROUND_END_SECONDS;
        st.ready = new Set(order.filter(isBot));
      }
    }

    function nextRound() {
      const s = st.summary;
      // The loser of the round starts the next one (after a tie, the other merchant starts).
      const starter = s.winner ? other(s.winner) : other(order[st.turn]);
      startRound(starter);
    }

    /** Out of time: take the carts, else the cheapest good, else sell the biggest set. */
    function autoMove(timedOut = true) {
      const id = current();
      if (timedOut) say(`${name(id)} ran out of time`);
      if (R.market.some((c) => c.type === 'cart')) return doCarts(id);
      const hand = R.hands.get(id);
      if (hand.length < HAND_LIMIT) {
        const cheapest = [...R.market].sort((x, y) => topCoin(x.type) - topCoin(y.type))[0];
        if (cheapest && !doTake(id, cheapest.id)) return;
      }
      const sales = saleOptions(id).sort((x, y) => y.ids.length - x.ids.length);
      if (sales.length) return doSell(id, sales[0].ids);
      // Nothing is legal (can't happen with 7 cards and 6 goods, but just in case): pass.
      st.turn = 1 - st.turn;
      st.left = TURN_SECONDS;
    }

    const topCoin = (type) => R.tokens.get(type)?.[0] ?? 0;

    /** Every legal sale of all your cards of one good. */
    function saleOptions(id) {
      const by = new Map();
      for (const c of R.hands.get(id)) by.set(c.type, [...(by.get(c.type) ?? []), c.id]);
      return [...by].filter(([type, ids]) => !goodById.get(type).precious || ids.length >= 2).map(([type, ids]) => ({ type, ids }));
    }

    // ---- Phone screens --------------------------------------------------------------------

    const handOrder = (hand) => [...hand].sort((x, y) => GOODS.findIndex((g) => g.id === x.type) - GOODS.findIndex((g) => g.id === y.type));
    const cardView = (c, extra = {}) => ({ id: c.id, label: labelOf(c.type), color: null, art: c.type, coin: c.type === 'cart' ? null : topCoin(c.type), ...extra });

    /** What the current selection means: the one move it makes, if any, or a hint. */
    function selectionMove(id) {
      const takeGoods = R.market.filter((c) => sel.market.has(c.id) && c.type !== 'cart');
      const takeCarts = R.market.filter((c) => sel.market.has(c.id) && c.type === 'cart');
      const give = [...sel.hand];
      const hand = R.hands.get(id);
      if (takeCarts.length) return { key: 'carts', label: `Take ${plural(takeCarts.length, 'cart')}` };
      if (takeGoods.length === 1 && !give.length && !sel.carts) {
        const full = hand.length >= HAND_LIMIT;
        return { key: 'take', label: `Take the ${labelOf(takeGoods[0].type)}`, disabled: full, why: full ? `Your hand is full (${HAND_LIMIT}). Sell or swap instead.` : null };
      }
      if (takeGoods.length) {
        const v = takeGoods.length >= 2 ? validSwap(id, takeGoods.map((c) => c.id), give, sel.carts) : { error: 'Pick one more good to swap, or give nothing to take just one.' };
        return { key: 'swap', label: `Swap ${takeGoods.length} for ${give.length + sel.carts}`, disabled: !!v.error, why: v.error ?? null };
      }
      if (give.length && !sel.carts) {
        const v = validSale(id, give);
        if (v.error) return { key: 'sell', label: 'Sell', disabled: true, why: v.error };
        const coins = R.tokens.get(v.type).slice(0, v.cards.length);
        const sum = coins.reduce((s, x) => s + x, 0);
        const size = Math.min(5, v.cards.length);
        const bonus = size >= 3 && R.bonus[size].length;
        return { key: 'sell', label: `Sell ${nameOf(v.type, v.cards.length)} for ${sum}${bonus ? ' + bonus' : ''}`, why: coins.length < v.cards.length ? `Only ${coins.length} ${goodById.get(v.type).label} coins are left.` : null };
      }
      if (sel.carts) return { key: 'swap', label: 'Swap', disabled: true, why: 'Now pick the goods you want from the market.' };
      return null;
    }

    /** Each merchant's purse as a strip tile: coins, bonus coins and trophies. */
    const purseTile = (who, viewer) => {
      const bonus = R.earned.get(who).bonus.length;
      const t = trophies.get(who);
      return {
        seat: players.get(who)?.colorIndex, seatColor: color(who), label: who === viewer ? 'You' : name(who), value: coinsOf(who),
        sub: `coins${bonus ? ` · +${bonus} bonus` : ''} · ${plural(t, 'trophy', 'trophies')}`,
      };
    };

    function screenFor(id) {
      if (!order.includes(id)) {
        const w = { title: 'Watching', art: 'bazaar', lines: ['Bazaar is for two merchants. Watch the TV, and join the next game!'] };
        if (st.phase === 'play') {
          w.strip = order.map((who) => purseTile(who, id));
          w.hands = [{ title: 'Market', note: `${plural(R.deck.length, 'card')} in the deck`, key: 'm', cols: 5, cards: R.market.map((c) => cardView(c, { playable: false, dim: false })) }];
        }
        return w;
      }
      const opp = other(id);
      const s = { art: 'bazaar', lines: [] };
      const score = `Trophies: you ${trophies.get(id)}, ${name(opp)} ${trophies.get(opp)}`;

      if (st.phase !== 'play') {
        const sum = st.summary;
        const mine = sum.rows.find((r) => r.id === id);
        const theirs = sum.rows.find((r) => r.id === opp);
        if (st.phase === 'over') s.title = st.winner === id ? 'You win the bazaar!' : `${name(st.winner)} wins the bazaar`;
        else s.title = sum.winner === id ? `You win round ${sum.round}!` : sum.winner ? `${name(sum.winner)} wins round ${sum.round}` : `Round ${sum.round}: a dead heat`;
        s.cards = [mine, theirs].map((r) => ({
          label: `${r.id === id ? 'You' : r.name}: ${r.total} coins`,
          sub: `Goods ${r.goods} · Bonus ${r.bonus}${r.bonusCoins.length ? ` (${r.bonusCoins.join(', ')})` : ''} · Carts ${r.cart ? `+${r.cart}` : '0'} (${r.carts})`,
          color: r.color,
          art: 'coin',
        }));
        s.lines.push(score);
        if (st.phase === 'roundEnd') {
          s.actions = [{ key: 'next', label: st.ready.has(id) ? `Waiting for ${name(opp)}…` : 'Next round', style: 'primary', disabled: st.ready.has(id) }];
          s.footer = `Next round in ${Math.max(0, st.phaseLeft)}s`;
        }
        return s;
      }

      const myTurn = current() === id;
      const hand = handOrder(R.hands.get(id));
      const ownCarts = R.carts.get(id).length;
      s.title = myTurn ? 'Your turn' : `${name(opp)}'s turn`;
      if (myTurn) s.timer = { left: Math.max(0, st.left), limit: TURN_SECONDS };
      const move = myTurn ? selectionMove(id) : null;
      // The new look: purses on one line, the market as one row, your hand 4 wide, a hint at the thumb.
      s.strip = [purseTile(id, id), purseTile(opp, id)];
      if (!myTurn) s.hint = 'Plan your next move while you wait.';
      else if (!move) s.hint = 'Tap a good to take it, a cart to take them all, or cards in your hand to sell. Pick goods and your own cards to swap.';
      else if (move.why) s.hint = move.why;
      s.actionsRow = true;

      s.hands = [
        {
          title: 'Market',
          note: `${plural(R.deck.length, 'card')} in the deck`,
          key: 'm',
          cols: 5,
          cards: R.market.map((c) => cardView(c, { selected: myTurn && sel.market.has(c.id), playable: myTurn, dim: false })),
        },
        {
          title: `Your hand · ${hand.length}/${HAND_LIMIT}`,
          note: "carts don't count",
          key: 'h',
          cols: 4,
          cards: [
            ...hand.map((c) => cardView(c, { selected: myTurn && sel.hand.has(c.id), playable: myTurn })),
            { id: 'carts', label: plural(ownCarts, 'cart'), art: 'carts', count: ownCarts, give: myTurn ? sel.carts : 0, selected: myTurn && sel.carts > 0, playable: myTurn && ownCarts > 0 },
          ],
        },
      ];
      if (myTurn) {
        s.actions = [];
        if (move) s.actions.push({ key: move.key, label: move.label, style: 'primary', disabled: !!move.disabled });
        if (sel.market.size || sel.hand.size || sel.carts) s.actions.push({ key: 'clear', label: 'Clear', style: 'secondary' });
      }
      return s;
    }

    // ---- Bots ---------------------------------------------------------------------------------
    // A greedy merchant: scores every move it could make (sales by coins, takes by how they build
    // sets, carts by how many it has and hand room, a few swaps) with a little noise, and makes the best one.
    let botWait = 0;

    function botMoves(id) {
      const hand = R.hands.get(id);
      const ownCarts = R.carts.get(id);
      const count = (type) => hand.filter((c) => c.type === type).length;
      const room = HAND_LIMIT - hand.length;
      const moves = [];
      for (const { type, ids } of saleOptions(id)) {
        const coins = R.tokens.get(type).slice(0, ids.length);
        if (!coins.length) continue;
        const size = Math.min(5, ids.length);
        const bonus = size >= 3 && R.bonus[size].length ? { 3: 2, 4: 5, 5: 9 }[size] : 0;
        // Wait for bigger sets unless the hand is full, the coins are slipping, or it's a precious pair.
        const patience = room <= 1 ? 0 : ids.length >= 3 || goodById.get(type).precious ? 1 : 4;
        moves.push({ score: coins.reduce((s, x) => s + x, 0) + bonus - patience, act: { key: 'sell', ids } });
      }
      const goods = R.market.filter((c) => c.type !== 'cart');
      if (room > 0) {
        for (const c of goods) {
          const have = count(c.type);
          moves.push({ score: topCoin(c.type) * 0.5 + have * 1.3 + (goodById.get(c.type).precious ? 1 : 0) - 1, act: { key: 'take', id: c.id } });
        }
      }
      const onOffer = R.market.filter((c) => c.type === 'cart').length;
      if (onOffer) moves.push({ score: onOffer * 1.1 + (ownCarts.length < 3 ? 1 : 0) + (room <= 0 ? 2 : 0) - (onOffer >= 3 ? 1.5 : 0), act: { key: 'carts' } });
      // Swaps: the two goods that best build its sets, for carts or the loneliest cards in hand.
      const wanted = [...goods].sort((x, y) => count(y.type) - count(x.type) || topCoin(y.type) - topCoin(x.type)).slice(0, 2);
      if (wanted.length === 2) {
        const takeTypes = new Set(wanted.map((c) => c.type));
        const spare = handOrder(hand).filter((c) => !takeTypes.has(c.type) && count(c.type) === 1);
        const fromCarts = Math.min(2, ownCarts.length);
        const give = spare.slice(0, 2 - fromCarts).map((c) => c.id);
        if (give.length + fromCarts === 2 && !validSwap(id, wanted.map((c) => c.id), give, fromCarts).error) {
          const gain = wanted.reduce((s, c) => s + topCoin(c.type) * 0.5 + count(c.type) * 1.3, 0);
          moves.push({ score: gain - fromCarts * 1.2 - give.length * 1.5, act: { key: 'swap', take: wanted.map((c) => c.id), give, carts: fromCarts } });
        }
      }
      return moves;
    }

    function botThink() {
      const id = current();
      if (!isBot(id) || clock < botWait) return;
      const moves = botMoves(id);
      for (const m of moves) m.score += Math.random() * 1.5;
      moves.sort((x, y) => y.score - x.score);
      for (const { act } of moves) {
        const err =
          act.key === 'sell' ? doSell(id, act.ids)
          : act.key === 'take' ? doTake(id, act.id)
          : act.key === 'carts' ? doCarts(id)
          : doSwap(id, act.take, act.give, act.carts);
        if (!err) return;
      }
      autoMove(false);
    }

    // ---- The game -----------------------------------------------------------------------------

    startRound(order[Math.floor(Math.random() * order.length)]);

    let acc = 0;
    const api = {
      update(dt) {
        clock += dt;
        acc += dt;
        let tick = false;
        while (acc >= 1) {
          acc -= 1;
          tick = true;
        }
        if (st.phase === 'play') {
          botThink();
          if (tick) st.left--;
          // A merchant whose phone dropped off the Wi-Fi, and didn't come back while the TV counted
          // down (see waitingOn), gets a short turn, so the other isn't stuck.
          if (players.get(current())?.gone) st.left = Math.min(st.left, AWAY_TURN_SECONDS);
          if (st.phase === 'play' && st.left <= 0) autoMove();
        } else if (tick) {
          st.phaseLeft--;
          if (st.phase === 'roundEnd' && (st.phaseLeft <= 0 || order.every((o) => st.ready.has(o) || !players.get(o)?.connected))) nextRound();
          else if (st.phase === 'over' && st.phaseLeft <= 0) st.over = true;
        }
      },

      onAction(id, { key, value }) {
        if (!order.includes(id)) return;
        if (st.phase === 'roundEnd') {
          if (key === 'next') st.ready.add(id);
          return;
        }
        if (st.phase !== 'play' || current() !== id) return;
        if (key === 'clear') return clearSel();
        if (key === 'm') {
          const c = R.market.find((k) => k.id === value);
          if (!c) return;
          if (c.type === 'cart') {
            // Carts come all together, and only on their own.
            const on = !sel.market.has(c.id);
            clearSel();
            if (on) for (const k of R.market) if (k.type === 'cart') sel.market.add(k.id);
            return;
          }
          for (const k of R.market) if (k.type === 'cart') sel.market.delete(k.id);
          if (sel.market.has(c.id)) sel.market.delete(c.id);
          else sel.market.add(c.id);
          return;
        }
        if (key === 'h') {
          for (const k of R.market) if (k.type === 'cart') sel.market.delete(k.id);
          if (value === 'carts') {
            // Each tap gives one more cart; past all of them it goes back to none.
            const ownCarts = R.carts.get(id).length;
            sel.carts = sel.carts >= ownCarts ? 0 : sel.carts + 1;
            return;
          }
          if (!R.hands.get(id).some((c) => c.id === value)) return;
          if (sel.hand.has(value)) sel.hand.delete(value);
          else sel.hand.add(value);
          return;
        }
        const move = selectionMove(id);
        if (!move || move.key !== key || move.disabled) return;
        const takeGoods = R.market.filter((c) => sel.market.has(c.id) && c.type !== 'cart').map((c) => c.id);
        if (key === 'take') doTake(id, takeGoods[0]);
        else if (key === 'carts') doCarts(id);
        else if (key === 'swap') doSwap(id, takeGoods, [...sel.hand], sel.carts);
        else if (key === 'sell') doSell(id, [...sel.hand]);
      },

      snapshot() {
        return {
          phase: st.phase,
          round: st.round,
          turn: st.phase === 'play' ? current() : null,
          left: st.left,
          limit: TURN_SECONDS,
          phaseLeft: st.phaseLeft,
          market: R.market,
          deck: R.deck.length,
          tokens: Object.fromEntries(R.tokens),
          bonusLeft: Object.fromEntries(Object.entries(R.bonus).map(([k, v]) => [k, v.length])),
          goods: GOODS.map(({ id, label, precious }) => ({ id, label, precious: !!precious })),
          last: st.last,
          log: st.log,
          summary: st.summary,
          winner: st.winner,
          trophiesToWin: TROPHIES_TO_WIN,
          players: order.map((id) => ({
            id, name: name(id), color: color(id), seat: players.get(id)?.colorIndex, bot: !!players.get(id)?.bot, connected: players.get(id)?.connected ?? false,
            hand: R.hands.get(id).length, carts: R.carts.get(id).length, coins: coinsOf(id),
            bonus: R.earned.get(id).bonus.map((b) => b.size), trophies: trophies.get(id), ready: st.ready.has(id),
          })),
        };
      },

      playerView(id) {
        const screen = screenFor(id);
        // The new look: your move floods the phone in your colour; the other merchant waits in night blue.
        if (order.includes(id) && st.phase === 'play') screen.mode = current() === id ? 'turn' : 'wait';
        return { status: '', screen };
      },

      waitingOn: () => (st.phase === 'play' ? [current()] : []),
      isOver: () => !!st.over,

      results() {
        const ranked = [...order].sort((a, b) => trophies.get(b) - trophies.get(a) || totals.get(b) - totals.get(a));
        return {
          title: st.winner ? `${name(st.winner)} wins the bazaar!` : 'Game ended',
          standings: ranked.map((id) => ({ id, name: name(id), color: color(id), score: `${plural(trophies.get(id), 'trophy', 'trophies')} · ${totals.get(id)} coins` })),
        };
      },

      // For tests only.
      _debug: { st, sel, get R() { return R; }, order, trophies },
    };
    return api;
  },
};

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
