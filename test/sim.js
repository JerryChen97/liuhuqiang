// All-computer simulation for every rule set: each step checks 80-card conservation, each win checks the
// card count, the 胡息 sum, the 起胡 line and the payments (they cancel out under 几胡几分; under 放炮罚 the winner gains,
// only the discarder pays, and every finished match settles to a total of zero).
// RUNS: the two rule sets as they are played, and 冷江 with its three unconfirmed details switched on (放炮必胡, 打明跑,
// the dealer pays 10 胡 for a drawn round), which is the old 娄底放炮罚 as a game option.
// The two '-pao-choice' runs play with paoAuto false (the computers answer yes to the question whether to 跑, as they always do); 1000 rounds each.
// Usage: node test/sim.js [rounds=3000] [run name, or the start of it, default all]. Exits 1 on any violation.
const E = require('../engine.js');
const ROUNDS0 = +process.argv[2] || 3000, ONLY = process.argv[3];
// huang: what the dealer loses on a drawn round under 放炮罚, written out here and not read from the engine
const RUNS = [
  { name: 'qidong', opts: { mode: 'qidong' }, huang: 0 },
  { name: 'lengjiang', opts: { mode: 'lengjiang' }, huang: 0 },
  { name: 'lengjiang-strict', opts: { mode: 'lengjiang', mustHuDiscard: true, mingPao: true, huangPenalty: 10 }, huang: 10 },
  // 跑牌自己决定 (paoAuto false): the computers always say yes to askPao, so these must come out as the automatic 跑 does, with the same sums
  { name: 'qidong-pao-choice', opts: { mode: 'qidong', paoAuto: false }, huang: 0, rounds: 1000 },
  { name: 'lengjiang-pao-choice', opts: { mode: 'lengjiang', paoAuto: false }, huang: 0, rounds: 1000 }
];
async function run(variant) {
  const mode = variant.name, ROUNDS = Math.min(ROUNDS0, variant.rounds || ROUNDS0);
  let wins = 0, huang = 0, sumHu = 0, pao = 0, bad = 0, maxHu = 0, kinds = {}, turnsDeck = 0, matches = 0, names = {}, g;
  const fail = (...a) => { bad++; if (bad < 5) console.log('FAIL', mode, ...a); };
  const io = {
    askHu: async () => true, askPeng: async () => true, askPao: async () => true,
    askChi: async (p, c, plans) => E.AI.chi(g.players[p], c, plans),
    askDiscard: async (p, opts) => E.AI.discard(g.players[p], opts),
    event: async (type, d) => {
      if (type === 'meld') kinds[d.kind] = (kinds[d.kind] || 0) + 1;
      // conservation check
      let n = g.deck.length + (g.cur ? 1 : 0);
      for (const pl of g.players) n += E.total(pl) + pl.discards.length;
      if (type !== 'win' && type !== 'huang' && type !== 'deal' && n !== 80) fail('conservation', type, n);
      for (const pl of g.players) for (let t = 0; t < 20; t++) if (pl.hand[t] < 0 || pl.hand[t] > 4) fail('handCount', t, pl.hand[t]);
    }
  };
  g = new E.Game(io, Object.assign({ xingBonus: 1 }, variant.opts));
  for (let i = 0; i < ROUNDS; i++) {
    const r = await g.playRound();
    if (r.type === 'huang') {
      huang++;
      const e = Array(g.n).fill(0); if (g.scoring === 'fangpao') e[g.dealer] = -variant.huang;
      if (r.pays.join() !== e.join()) fail('huang pays', r.pays);
    } else {
      wins++; sumHu += r.h.hu; maxHu = Math.max(maxHu, r.h.hu); if (r.src === 'discard') pao++;
      turnsDeck += g.deck.length;
      // validate winning hand: card count and hu sum
      const n = r.h.groups.reduce((a, x) => a + x.cards.length, 0), q = r.h.groups.filter((x) => x.kind === 'ti' || x.kind === 'pao').length;
      const hs = r.h.groups.reduce((a, x) => a + x.hu, 0);
      if (n !== g.deal + 1 + Math.max(0, q - 1) || hs !== r.h.hu || r.h.hu < g.minHu) fail('bad win', n, q, hs, r.h.hu);
      const cnt = Array(20).fill(0); for (const x of r.h.groups) for (const t of x.cards) cnt[t]++;
      if (cnt.some((v) => v > 4)) fail('more than four of a card');
      if (r.pays.length !== g.n) fail('payments', r.pays);
      else if (g.scoring === 'share') { if (r.pays.reduce((a, b) => a + b, 0) !== 0) fail('payments', r.pays); }
      else {
        const e = Array(g.n).fill(0); e[r.winner] = r.unit; if (r.src === 'discard') e[r.from] = -Math.min(r.unit, 100);
        if (!r.mingtang || r.unit !== r.mingtang.x || r.unit < r.h.hu || r.unit > 200) fail('unit', r.unit, r.h.hu);
        if (r.pays.join() !== e.join()) fail('fangpao payments', r.pays, e);
        for (const n of r.mingtang.names) names[n.id] = (names[n.id] || 0) + 1;
      }
      if (!!r.xing !== g.xing) fail('xing presence');
      if (r.src === 'discard' && !g.huDiscard) fail('won on a discard where that is off');
    }
    if (g.matchOver()) {
      const m = g.settleMatch(); matches++;
      if (m.final.reduce((a, b) => a + b, 0) !== 0) fail('match settlement does not cancel out', m.final);
      g.newMatch();
      if (g.players.some((p) => p.score !== 0)) fail('scores not reset after a match');
    }
  }
  const out = { mode, players: g.n, deal: g.deal, minHu: g.minHu, rounds: ROUNDS, wins, huang, pao, avgHu: (sumHu / wins).toFixed(2), maxHu, avgDeckLeft: (turnsDeck / wins).toFixed(1), kinds, bad };
  if (g.scoring === 'fangpao') Object.assign(out, { matches, mingtang: names, scoreSum: g.players.reduce((a, p) => a + p.total, 0) });
  else out.scoreSum = g.players.reduce((a, p) => a + p.score, 0);
  return out;
}
(async () => {
  let bad = 0;
  for (const variant of RUNS) {
    if (ONLY && !variant.name.startsWith(ONLY)) continue;
    const r = await run(variant); console.log(r); bad += r.bad + (r.scoreSum !== 0 ? 1 : 0);
  }
  // every rule set of the engine is in RUNS (a new one must be added there)
  for (const id of Object.keys(E.MODES)) if (!RUNS.some((v) => v.opts.mode === id)) { console.log('FAIL rule set ' + id + ' is not simulated: add it to RUNS'); bad++; }
  if (bad) process.exit(1);
})();
