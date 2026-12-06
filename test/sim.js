const E = require('../engine.js');
(async () => {
  let wins = 0, huang = 0, sumHu = 0, pao = 0, rounds = 3000, bad = 0, maxHu = 0, kinds = {}, turnsDeck = 0;
  const io = {
    askHu: async () => true, askPeng: async () => true,
    askChi: async (p, c, plans) => E.AI.chi(g.players[p], c, plans),
    askDiscard: async (p, opts) => E.AI.discard(g.players[p], opts),
    event: async (type, d) => {
      if (type === 'meld') kinds[d.kind] = (kinds[d.kind] || 0) + 1;
      // conservation check
      let n = g.deck.length + (g.cur ? 1 : 0);
      for (const pl of g.players) n += E.total(pl) + pl.discards.length;
      if (type !== 'win' && type !== 'huang' && type !== 'deal' && n !== 80) { bad++; if (bad < 5) console.log('conservation', type, n); }
      for (const pl of g.players) for (let t = 0; t < 20; t++) if (pl.hand[t] < 0 || pl.hand[t] > 4) bad++;
    }
  };
  const g = new E.Game(io, { xingBonus: 1 });
  for (let i = 0; i < rounds; i++) {
    const r = await g.playRound();
    if (r.type === 'huang') huang++;
    else {
      wins++; sumHu += r.h.hu; maxHu = Math.max(maxHu, r.h.hu); if (r.src === 'discard') pao++;
      turnsDeck += g.deck.length;
      // validate winning hand: card count and hu sum
      const n = r.h.groups.reduce((a, x) => a + x.cards.length, 0), q = r.h.groups.filter((x) => x.kind === 'ti' || x.kind === 'pao').length;
      const hs = r.h.groups.reduce((a, x) => a + x.hu, 0);
      if (n !== 15 + Math.max(0, q - 1) || hs !== r.h.hu || r.h.hu < 6) { bad++; if (bad < 5) console.log('bad win', n, q, hs, r.h.hu); }
      const cnt = Array(20).fill(0); for (const x of r.h.groups) for (const t of x.cards) cnt[t]++;
      if (cnt.some((v) => v > 4)) bad++;
      if (r.pays.reduce((a, b) => a + b, 0) !== 0) bad++;
    }
  }
  console.log({ rounds, wins, huang, pao, avgHu: (sumHu / wins).toFixed(2), maxHu, avgDeckLeft: (turnsDeck / wins).toFixed(1), kinds, bad, scoreSum: g.players.reduce((a, p) => a + p.score, 0) });
  if (bad) process.exit(1);
})();
