'use strict';
// 电脑难度: how the computers answer, one entry per level. Each level stands on its own: a level can be changed, or taken out of LEVELS, without touching the others, the
// engine or the rules. The page asks LEVELS[U.level] (ui.js, io); the row on the start page shows whatever is listed here, in this order.
//   name                     the word on the button
//   discard(g, p, opts, rng) the card seat p plays, one of opts; rng: where a tie takes its number from (Math.random when not given)
//   chi(g, p, c, plans)      the way to 吃 card c, one of plans, or null
//   peng(g, p, c)            whether seat p 碰s card c
// 胡 and 跑 are the same on every level: always yes. No level looks at another hand or at the deck: only at its own cards and at what lies open on the table
// (Game.tableFor, Game.ting). A classic script that shares the page's global scope (index.html: after engine.js, before ui.js); test/levels.js require()s it.
const _lvEngine = typeof AI === 'object' ? { AI, arrange } : require('./engine.js');

// ---- 困难: 普通, and it also counts what it waits for ----
// arrange's points (3 = a complete 门子) judge a hand by how well it is put together, not by whether it can win. On this level a hand that waits (听牌, with enough 胡息)
// is worth up to WAIT points more, the more unseen cards win it the better; a card that wins only by some ways of arriving counts for SOME of a card.
// Played out on the same deals, 2 and 4 for WAIT did about equally well.
const HARD = {
  WAIT: 4, SOME: 0.6, FULL: 8,
  // ws: what Game.ting says of the hand (null: not at its waiting size)
  wait(ws) {
    let n = 0; for (const w of ws || []) if (w.ok.length) n += w.left * (w.all ? 1 : HARD.SOME);
    return n > 0 ? HARD.WAIT * (0.5 + Math.min(n, HARD.FULL) / HARD.FULL) : 0;
  },
  // what the hand of seat p is worth without card t
  without(g, p, t) {
    const pl = g.players[p];
    pl.hand[t]--; const v = _lvEngine.arrange(pl.hand).v; pl.hand[t]++;
    return v + HARD.wait(g.ting(p, t));
  },
  // The best hand seat p can be left with once `take` has moved cards from its hand to the table and one card has been discarded. Worked out on copies: the seat gets its own hand and 门子 back.
  after(g, p, take) {
    const pl = g.players[p], hand = pl.hand, melds = pl.melds; let v = -1e9;
    pl.hand = hand.slice(); pl.melds = melds.slice();
    try { take(pl); for (let t = 0; t < 20; t++) if (pl.hand[t] > 0 && pl.hand[t] < 3) v = Math.max(v, HARD.without(g, p, t)); } finally { pl.hand = hand; pl.melds = melds; }
    return v;
  },
  discard(g, p, opts, rng) {
    const table = g.tableFor(p); let best = -1e9, pick = [];
    for (const t of opts) {
      const v = HARD.without(g, p, t) - (table ? _lvEngine.AI.CARE * _lvEngine.AI.danger(table, t) : 0);
      if (v > best + 1e-9) { best = v; pick = [t]; } else if (Math.abs(v - best) < 1e-9) pick.push(t);
    }
    return pick[Math.floor((rng || Math.random)() * pick.length)];
  },
  // as AI.chi weighs a 吃 (3 a group, 0.3 a 胡, and it has to be worth 1 more than the hand as it is), with the waits before and after counted in
  chi(g, p, c, plans) {
    let bv = _lvEngine.arrange(g.players[p].hand).v + HARD.wait(g.ting(p)) + 1, best = null;
    for (const plan of plans) {
      let bonus = 0;
      const v = HARD.after(g, p, (pl) => { pl.hand[c]++; for (const s of plan) { for (const t of s) pl.hand[t]--; bonus += g.addMeld(p, 'chi', -1, s).hu * 0.3; } }) + 3 * plan.length + bonus;
      if (v >= bv) { bv = v; best = plan; }
    }
    return best;
  },
  // 碰 as the other levels do, unless the hand waits already and would wait for less after it
  peng(g, p, c) {
    const now = HARD.wait(g.ting(p)); if (!now) return true;
    return HARD.after(g, p, (pl) => { pl.hand[c] -= 2; g.addMeld(p, 'peng', c, [c, c, c]); }) + 3 >= _lvEngine.arrange(g.players[p].hand).v + now;
  }
};

const LEVELS = {
  // the first computers this game had: only their own hand counts
  easy: { name: '简单', discard: (g, p, opts, rng) => _lvEngine.AI.discard(g.players[p], opts, rng), chi: (g, p, c, plans) => _lvEngine.AI.chi(g.players[p], c, plans), peng: () => true },
  // 防放炮 as well: between cards that are worth about the same, the one the others are less likely to win on
  normal: { name: '普通', discard: (g, p, opts, rng) => _lvEngine.AI.discard(g.players[p], opts, rng, g.tableFor(p)), chi: (g, p, c, plans) => _lvEngine.AI.chi(g.players[p], c, plans), peng: () => true },
  hard: { name: '困难', discard: HARD.discard, chi: HARD.chi, peng: HARD.peng }
};
const LEVEL_DEFAULT = 'normal';
// anything that is not the name of a level (a level that was taken out, rubbish in the storage): the default
const levelOf = (raw) => (typeof raw === 'string' && Object.prototype.hasOwnProperty.call(LEVELS, raw) ? raw : LEVEL_DEFAULT);
if (typeof module !== 'undefined') module.exports = { LEVELS, LEVEL_DEFAULT, levelOf, HARD };
