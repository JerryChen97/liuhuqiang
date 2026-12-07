// All-computer simulation for every rule set: each step checks 80-card conservation, each win checks the
// card count, the 胡息 sum, the 起胡 line and the payments (under 囤 × 番 they cancel out and are worked out again here from the hand; under 放炮罚 the winner gains,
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
// 祁东 囤 × 番 (RL-28), worked out here from the winning hand and from what this file saw happen (not read from the engine's own result):
// 囤 = floor((胡息 - 3) / 3), + 1 囤 per card of the hand that matches the 醒 card, × the 番 of the 名堂 added up (1 without any).
// seen: tian (nothing was flipped or discarded before the win), di (the winner is not the dealer and has not discarded yet).
const isRed = (t) => t % 10 === 1 || t % 10 === 6 || t % 10 === 9;
function qidongShare(r, seen) {
  const cards = [].concat(...r.h.groups.map((x) => x.cards)), reds = cards.filter(isRed).length, ids = [];
  if (seen.tian) ids.push(['tian', 5]); else if (seen.di) ids.push(['di', 5]);
  if (reds === 0) ids.push(['hei', 5]);
  if (reds >= 10) ids.push(['dahong', 5]);
  if (reds === 1) ids.push(['yidianhong', 3]);
  if (r.src === 'self' && !seen.tian) ids.push(['zimo', 2]);
  const xing = r.xing ? cards.filter((t) => t === r.xing.card).length : 0;
  return { unit: (Math.floor((r.h.hu - 3) / 3) + xing) * (ids.reduce((a, x) => a + x[1], 0) || 1), ids: ids.map((x) => x[0]) };
}
async function run(variant) {
  const mode = variant.name, ROUNDS = Math.min(ROUNDS0, variant.rounds || ROUNDS0);
  let wins = 0, huang = 0, sumHu = 0, pao = 0, bad = 0, maxHu = 0, kinds = {}, turnsDeck = 0, matches = 0, names = {}, g, seen, opening = 0;
  const fail = (...a) => { bad++; if (bad < 5) console.log('FAIL', mode, ...a); };
  const io = {
    askHu: async () => true, askPeng: async () => true, askPao: async () => true,
    askChi: async (p, c, plans) => E.AI.chi(g.players[p], c, plans),
    askDiscard: async (p, opts) => E.AI.discard(g.players[p], opts),
    event: async (type, d) => {
      if (type === 'meld') kinds[d.kind] = (kinds[d.kind] || 0) + 1;
      if (type === 'deal') seen = { dealer: d.dealer, moved: false, discBy: Array(g.n).fill(0) };
      if (type === 'flip') seen.moved = true;
      if (type === 'discard') { seen.moved = true; seen.discBy[d.p]++; }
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
      // 祁东 起手 3 提 / 5 坎 wins with the hand as dealt (the dealer's has one card more): any other win is a formed hand
      if (r.h.opening) { opening++; const cc = Array(20).fill(0); for (const x of r.h.groups) for (const t of x.cards) cc[t]++;
        if (g.scoring !== 'share' || seen.moved || (cc.filter((v) => v === 4).length < 3 && cc.filter((v) => v === 3).length < 5) || n !== g.deal + (r.winner === seen.dealer ? 1 : 0) || hs !== r.h.hu || r.h.hu < g.minHu) fail('bad opening win', n, hs, r.h.hu); }
      else if (n !== g.deal + 1 + Math.max(0, q - 1) || hs !== r.h.hu || r.h.hu < g.minHu) fail('bad win', n, q, hs, r.h.hu);
      const cnt = Array(20).fill(0); for (const x of r.h.groups) for (const t of x.cards) cnt[t]++;
      if (cnt.some((v) => v > 4)) fail('more than four of a card');
      if (r.pays.length !== g.n) fail('payments', r.pays);
      else if (g.scoring === 'share') {
        if (r.pays.reduce((a, b) => a + b, 0) !== 0) fail('payments', r.pays);
        // 囤 × 番, worked out again: one share, who pays it, and the 名堂 the engine names
        const q = qidongShare(r, { tian: !seen.moved, di: r.winner !== seen.dealer && seen.discBy[r.winner] === 0 }), e = Array(g.n).fill(0);
        if (r.src === 'discard') { e[r.from] = -(g.n - 1) * q.unit; e[r.winner] = (g.n - 1) * q.unit; } else for (let k = 0; k < g.n; k++) e[k] = k === r.winner ? (g.n - 1) * q.unit : -q.unit;
        if (r.unit !== q.unit || r.pays.join() !== e.join()) fail('qidong share', r.unit, q.unit, r.pays, e);
        if (!r.qd || r.qd.names.map((x) => x.id).join() !== q.ids.join()) fail('qidong mingtang', r.qd && r.qd.names, q.ids);
        if (r.mingtang) fail('放炮罚 名堂 on a 囤 × 番 win');
        for (const id of q.ids) names[id] = (names[id] || 0) + 1;
      }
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
  else Object.assign(out, { mingtang: names, opening, scoreSum: g.players.reduce((a, p) => a + p.score, 0) });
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
