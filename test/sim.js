// All-computer simulation for every rule set: each step checks 80-card conservation, each win checks the
// card count, the 胡息 sum, the 起胡 line and the payments (under 囤 × 番 they cancel out and are worked out again here from the hand; under 放炮罚 the winner gains,
// only the discarder pays, and every finished match settles to a total of zero).
// RUNS: the two rule sets as they are played, and 冷江 with its three unconfirmed details switched on (放炮必胡, 打明跑,
// the dealer pays 10 胡 for a drawn round), which is the old 娄底放炮罚 as a game option.
// The two '-pao-choice' runs play with paoAuto false (the computers answer yes to the question whether to 跑, as they always do); 1000 rounds each.
// 一炮多响 (on by default in 祁东, off in 冷江): a discard may have several winners; each is checked as a win of its own and the payments must add up (multi: such rounds,
// multi3: with three winners). A run whose game has it off must have no round of two winners ('qidong-single' switches it off; 冷江 as it is played has it off);
// a run of 3000 rounds whose game has it on must have some ('lengjiang-multi' switches it on in 冷江).
// 未听罚符 (祁东, 囤 × 番): a drawn round costs every seat that is not waiting 1 for each seat that is; waiting is written out again here (huangPaid: such rounds).
// 放炮不胡罚 (冷江, provisional): a drawn round costs the dealer 10; a seat that says no to a DISCARD it can win on loses 30 胡息 at once, except while one card is left in the deck.
// `fine` is that number, written out per run (0: the run has no such rule, which is every 祁东 run). The computers never say no, so the '-decline' runs make every seat decline
// a win 3 times in 10. In every run every round is checked: each seat's score changes by the round's payments less the fines this file counted by the rule, and by nothing else
// (under 放炮罚 the scores are no longer a sum that only the winner raises: they may fall below zero, and the settlement of a match must still cancel out).
// Usage: node test/sim.js [rounds=3000] [run name, or the start of it, default all]. Exits 1 on any violation.
// Every random number of a run comes from one stream with a seed of its own, worked out from the seed of the whole check (test/kit.js runSeed: SEED from the
// environment, or a new one each time) and the run's name. The first line says the seed; the output ends with the command that plays each run with a violation again.
const E = require('../engine.js');
const kit = require('./kit.js'), SEED = kit.runSeed();
const { specHu } = require('./hucheck.js');
const ROUNDS0 = +process.argv[2] || 3000, ONLY = process.argv[3];
// huang: what the dealer loses on a drawn round under 放炮罚, written out here and not read from the engine
const RUNS = [
  { name: 'qidong', opts: { mode: 'qidong' }, huang: 0 },
  { name: 'lengjiang', opts: { mode: 'lengjiang' }, huang: 10, fine: 30 },
  { name: 'lengjiang-strict', opts: { mode: 'lengjiang', mustHuDiscard: true, mingPao: true, huangPenalty: 10 }, huang: 10, fine: 30 },
  // 跑牌自己决定 (paoAuto false): the computers always say yes to askPao, so these must come out as the automatic 跑 does, with the same sums
  // 一炮多响 switched off in 祁东: no round may have two winners; switched on in 冷江 (off there by default): 3000 rounds, so that rounds of two winners come up
  { name: 'qidong-single', opts: { mode: 'qidong', multiHu: false }, huang: 0, rounds: 1000 },
  { name: 'lengjiang-multi', opts: { mode: 'lengjiang', multiHu: true }, huang: 10, fine: 30 },
  { name: 'qidong-pao-choice', opts: { mode: 'qidong', paoAuto: false }, huang: 0, rounds: 1000 },
  { name: 'lengjiang-pao-choice', opts: { mode: 'lengjiang', paoAuto: false }, huang: 10, fine: 30, rounds: 1000 },
  // every seat declines a win now and then (pass: how often). 冷江 fines the declined discards, 祁东 never does; 放炮必胡 leaves a choice at the 底牌 only
  { name: 'lengjiang-decline', opts: { mode: 'lengjiang' }, huang: 10, fine: 30, pass: 0.3, rounds: 1000 },
  { name: 'lengjiang-strict-decline', opts: { mode: 'lengjiang', mustHuDiscard: true, mingPao: true, huangPenalty: 10 }, huang: 10, fine: 30, pass: 0.3, rounds: 1000 },
  { name: 'qidong-decline', opts: { mode: 'qidong' }, huang: 0, fine: 0, pass: 0.3, rounds: 1000 }
];
// 祁东 囤 × 番, worked out here from the winning hand and from what this file saw happen (not read from the engine's own result):
// 囤 = floor((胡息 - 3) / 3), + 1 囤 per card of the hand that matches the 醒 card, × the 番 of the 名堂 added up (1 without any).
// seen: tian (nothing was flipped or discarded before the win), di (地胡: the winner is not the dealer and wins on the first card that came out in the round).
const isRed = (t) => t % 10 === 1 || t % 10 === 6 || t % 10 === 9;
function qidongShare(r, seen) {
  const cards = [].concat(...r.h.groups.map((x) => x.cards)), reds = cards.filter(isRed).length, ids = [];
  if (seen.tian) ids.push(['tian', 5]); else if (seen.di) ids.push(['di', 5]);
  if (reds === 0) ids.push(['hei', 5]);
  if (reds >= 10) ids.push(['dahong', 5]);
  if (reds === 1) ids.push(['yidianhong', 3]);
  if (cards.every((t) => t >= 10)) ids.push(['quanda', 3]);
  if (cards.every((t) => t < 10)) ids.push(['quanxiao', 3]);
  const rest = r.h.groups.filter((x) => !(x.cards.length >= 3 && x.cards.every((t) => t === x.cards[0])));
  if (rest.length === 0 || (rest.length === 1 && rest[0].cards.length === 2 && rest[0].cards[0] === rest[0].cards[1])) ids.push(['pengpeng', 3]);
  if (seen.lz2) ids.push(['lianglizhi', 2]);
  if (r.src === 'self' && !seen.tian && !seen.di) ids.push(['zimo', 2]);      // 天胡 and 地胡 do not stack 自摸
  const xing = r.xing ? cards.filter((t) => t === r.xing.card).length : 0;
  return { unit: (Math.floor((r.h.hu - 3) / 3) + xing) * (ids.reduce((a, x) => a + x[1], 0) || 1), ids: ids.map((x) => x[0]) };
}
async function run(variant) {
  const mode = variant.name, ROUNDS = Math.min(ROUNDS0, variant.rounds || ROUNDS0);
  let wins = 0, huang = 0, huangPaid = 0, sumHu = 0, pao = 0, bad = 0, maxHu = 0, kinds = {}, turnsDeck = 0, matches = 0, names = {}, g, seen, opening = 0, multi = 0, multi3 = 0, fineBy = [], fines = 0, lastCardFree = 0, below0 = 0, askedForced = 0;
  const fail = (...a) => { bad++; if (bad < 5) console.log('FAIL', mode, ...a); };
  const io = {
    // 放炮不胡罚, counted here by the rule and not read from the engine: a no to a discard costs `fine`, unless exactly one card is left in the deck.
    // 放炮必胡: nobody is asked about a discard, except (a run with the fine) at that one moment.
    askHu: async () => {
      const disc = !!g.cur && g.cur.src === 'discard', last = g.deck.length === 1;
      if (disc && g.mustHuDiscard) { if (variant.fine && last) askedForced++; else fail('asked about a discard under 放炮必胡', g.deck.length); }
      if (!variant.pass || Math.random() >= variant.pass) return true;
      if (disc) { const p = askSeat(); if (variant.fine && !last) { fineBy[p] += variant.fine; fines++; } else if (variant.fine) lastCardFree++; }
      return false;
    },
    askPeng: async () => true, askPao: async () => true,
    askChi: async (p, c, plans) => E.AI.chi(g.players[p], c, plans),
    askDiscard: async (p, opts) => E.AI.discard(g.players[p], opts),
    event: async (type, d) => {
      if (type === 'meld') kinds[d.kind] = (kinds[d.kind] || 0) + 1;
      if (type === 'deal') seen = { dealer: d.dealer, moved: false, out: 0 };
      if (type === 'flip' || type === 'discard') { seen.moved = true; seen.out++; }      // out: the cards that came out in the round, flipped or discarded
      // conservation check
      let n = g.deck.length + (g.cur ? 1 : 0);
      for (const pl of g.players) n += E.total(pl) + pl.discards.length;
      if (type !== 'win' && type !== 'huang' && type !== 'deal' && n !== 80) fail('conservation', type, n);
      for (const pl of g.players) for (let t = 0; t < 20; t++) if (pl.hand[t] < 0 || pl.hand[t] > 4) fail('handCount', t, pl.hand[t]);
    }
  };
  g = new E.Game(io, Object.assign({ xingBonus: 1 }, variant.opts));
  // who is being asked: the engine hands the seat to askHu as its first argument; kept apart so that the io above stays readable
  let asking = -1; const askSeat = () => asking, hu0 = io.askHu; io.askHu = async (p) => { asking = p; return hu0(); };
  for (let i = 0; i < ROUNDS; i++) {
    fineBy = Array(g.n).fill(0);
    const before = g.players.map((p) => p.score);
    const r = await g.playRound();
    // every seat's score moved by the round's payments less its fines, and by nothing else; the result lists the fines exactly when there were any
    const want = before.map((v, k) => v + r.pays[k] - fineBy[k]);
    if (g.players.map((p) => p.score).join() !== want.join()) fail('scores after the round', g.players.map((p) => p.score), want, fineBy);
    if (fineBy.some((v) => v) ? !r.fines || r.fines.join() !== fineBy.join() : 'fines' in r) fail('the fines of the round', r.fines, fineBy);
    if (g.players.some((p) => p.score < 0)) below0++;
    if (r.type === 'huang') {
      huang++;
      const e = Array(g.n).fill(0); if (g.scoring === 'fangpao') e[g.dealer] = -variant.huang;
      else {
        // 未听罚符 (囤 × 番): every seat not waiting pays every waiting seat 1. Waiting, written out here with test/hucheck.js: not a 死手, the hand at its waiting
        // size, and some card it holds fewer than four of completes it with at least minHu 胡息 by some way (过胡 does not matter)
        const srcs = g.huDiscard === false ? ['self', 'flip'] : ['self', 'flip', 'discard'];
        const waits = g.players.map((pl) => !pl.dead && E.total(pl) === E.target(pl, g.deal) && Array.from({ length: 20 }, (_, c) => c).some((c) =>
          pl.hand[c] + pl.melds.reduce((a, m) => a + m.cards.filter((t) => t === c).length, 0) < 4 && srcs.some((s) => { const h = specHu(pl, c, s, true); return h != null && h >= g.minHu; })));
        for (let i = 0; i < g.n; i++) if (!waits[i]) for (let j = 0; j < g.n; j++) if (waits[j]) { e[i]--; e[j]++; }
        if (e.some((v) => v)) huangPaid++;
      }
      if (r.pays.join() !== e.join()) fail('huang pays', r.pays, e);
    } else {
      wins++; sumHu += r.h.hu; maxHu = Math.max(maxHu, r.h.hu); if (r.src === 'discard') pao++;
      turnsDeck += g.deck.length;
      // 一炮多响: several winners of one discard, each checked as a win of its own below; their payments add up to the round's, the seats come in order from
      // the discarder's next seat on, the first of them is the result's winner and the next dealer. One winner: the result is its own part.
      const parts = r.winners || [r];
      if (r.winners) {
        multi++; if (r.winners.length > 2) multi3++;
        const dist = r.winners.map((x) => (x.winner - r.from + g.n) % g.n);
        if (!g.multiHu || r.src !== 'discard' || r.winners.length < 2 || dist.some((d, k) => d < 1 || (k && d <= dist[k - 1])) || r.winner !== r.winners[0].winner || r.h !== r.winners[0].h || r.unit !== r.winners[0].unit) fail('multi win', r.src, r.from, r.winners.map((x) => x.winner));
        if (r.pays.join() !== r.pays.map((_, k) => r.winners.reduce((a, x) => a + x.pays[k], 0)).join()) fail('multi win payments do not add up', r.pays);
        if (r.winners.some((x) => !!x.xing !== g.xing || (x.xing && (x.xing.card !== r.xing.card || x.xing.fromDeck !== r.xing.fromDeck)))) fail('multi win: more than one 醒 card');
      }
      if (g.dealer !== r.winner) fail('the winner is not the next dealer', g.dealer, r.winner);
      for (const w of parts) {
        // validate winning hand: card count and hu sum
        const n = w.h.groups.reduce((a, x) => a + x.cards.length, 0), q = w.h.groups.filter((x) => x.kind === 'ti' || x.kind === 'pao').length;
        const hs = w.h.groups.reduce((a, x) => a + x.hu, 0);
        // 祁东 起手 3 提 / 5 坎 wins with the hand as dealt (the dealer's has one card more): any other win is a formed hand
        if (w.h.opening) { opening++; const cc = Array(20).fill(0); for (const x of w.h.groups) for (const t of x.cards) cc[t]++;
          if (g.scoring !== 'share' || seen.moved || (cc.filter((v) => v === 4).length < 3 && cc.filter((v) => v === 3).length < 5) || n !== g.deal + (w.winner === seen.dealer ? 1 : 0) || hs !== w.h.hu || w.h.hu < g.minHu) fail('bad opening win', n, hs, w.h.hu); }
        else if (n !== g.deal + 1 + Math.max(0, q - 1) || hs !== w.h.hu || w.h.hu < g.minHu) fail('bad win', n, q, hs, w.h.hu);
        const cnt = Array(20).fill(0); for (const x of w.h.groups) for (const t of x.cards) cnt[t]++;
        if (cnt.some((v) => v > 4)) fail('more than four of a card');
        if (w.pays.length !== g.n) fail('payments', w.pays);
        else if (g.scoring === 'share') {
          if (w.pays.reduce((a, b) => a + b, 0) !== 0) fail('payments', w.pays);
          // 囤 × 番, worked out again: one share, who pays it, and the 名堂 the engine names
          // 两立直 depends on the whole round, which test/flow.js follows and works out again; here it is taken from the engine, and only checked against what rules it
          // out for sure: an opening win, or a winner that has 吃'd or 碰'd
          const lz2 = !!w.qd && w.qd.names.some((x) => x.id === 'lianglizhi');
          if (lz2 && (w.h.opening || !seen.moved || (w.winner !== seen.dealer && seen.out === 1) || g.players[w.winner].melds.some((m) => m.kind === 'chi' || m.kind === 'peng'))) fail('两立直 after a 吃 or 碰, or with 天胡 / 地胡 / an opening win');
          const q = qidongShare({ h: w.h, src: r.src, xing: w.xing }, { tian: !seen.moved, di: w.winner !== seen.dealer && seen.out === 1, lz2 }), e = Array(g.n).fill(0);
          if (r.src === 'discard') { e[r.from] = -(g.n - 1) * q.unit; e[w.winner] = (g.n - 1) * q.unit; } else for (let k = 0; k < g.n; k++) e[k] = k === w.winner ? (g.n - 1) * q.unit : -q.unit;
          if (w.unit !== q.unit || w.pays.join() !== e.join()) fail('qidong share', w.unit, q.unit, w.pays, e);
          if (!w.qd || w.qd.names.map((x) => x.id).join() !== q.ids.join()) fail('qidong mingtang', w.qd && w.qd.names, q.ids);
          if (w.mingtang) fail('放炮罚 名堂 on a 囤 × 番 win');
          for (const id of q.ids) names[id] = (names[id] || 0) + 1;
        }
        else {
          const e = Array(g.n).fill(0); e[w.winner] = w.unit; if (r.src === 'discard') e[r.from] = -Math.min(w.unit, 100);
          if (!w.mingtang || w.unit !== w.mingtang.x || w.unit < w.h.hu || w.unit > 200) fail('unit', w.unit, w.h.hu);
          if (w.pays.join() !== e.join()) fail('fangpao payments', w.pays, e);
          for (const n of w.mingtang.names) names[n.id] = (names[n.id] || 0) + 1;
        }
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
  const out = { mode, players: g.n, deal: g.deal, minHu: g.minHu, multiHu: g.multiHu, rounds: ROUNDS, wins, huang, huangPaid, pao, avgHu: (sumHu / wins).toFixed(2), maxHu, avgDeckLeft: (turnsDeck / wins).toFixed(1), kinds, multi, multi3, fines, lastCardFree, askedForced, below0, bad };
  if (g.scoring === 'fangpao') Object.assign(out, { matches, mingtang: names, scoreSum: g.players.reduce((a, p) => a + p.total, 0) });
  else Object.assign(out, { mingtang: names, opening, scoreSum: g.players.reduce((a, p) => a + p.score, 0) });
  return out;
}
let FINES = 0, FREE = 0;
(async () => {
  let bad = 0; const again = [];
  console.log('sim.js seed', SEED);
  for (const variant of RUNS) {
    if (ONLY && !variant.name.startsWith(ONLY)) continue;
    const r = await kit.withRandom(kit.seeded(kit.partSeed(SEED, variant.name)), () => run(variant)); console.log(r); bad += r.bad + (r.scoreSum !== 0 ? 1 : 0);
    if (r.bad || r.scoreSum !== 0) again.push('SEED=' + SEED + ' node test/sim.js ' + ROUNDS0 + ' ' + variant.name);
    if (!r.multiHu && r.multi) { console.log('FAIL ' + variant.name + ': ' + r.multi + ' rounds with several winners although 一炮多响 is off'); bad++; }
    if (!variant.fine && r.fines) { console.log('FAIL ' + variant.name + ': ' + r.fines + ' fines in a run without the rule'); bad++; }
    if (variant.fine && variant.pass) { FINES += r.fines; FREE += r.lastCardFree + r.askedForced; }
    if (r.multiHu && r.rounds >= 3000 && !r.multi) { console.log('FAIL ' + variant.name + ': no round with several winners in ' + r.rounds + ' rounds: the 一炮多响 checks saw nothing'); bad++; }
  }
  // the 放炮不胡罚 checks must have seen fines; counted over the '-decline' runs together (a single run may see few, and the 底牌 moment is rare: it is pinned on built positions in test/lj-penalty.js)
  if (!ONLY && ROUNDS0 >= 1000 && !FINES) { console.log('FAIL no fine in any run: the 放炮不胡罚 checks saw nothing'); bad++; }
  if (!ONLY) console.log('放炮不胡罚 over the -decline runs: fines', FINES, '| declined or asked at the 底牌 without a fine', FREE);
  // every rule set of the engine is in RUNS (a new one must be added there)
  for (const id of Object.keys(E.MODES)) if (!RUNS.some((v) => v.opts.mode === id)) { console.log('FAIL rule set ' + id + ' is not simulated: add it to RUNS'); bad++; }
  // last, so that test/quick.js (which shows the end of a failed check's output) shows them: the runs with a violation, each as the command that plays it again
  for (const cmd of again) console.log('to play this run again: ' + cmd);
  if (bad) process.exit(1);
})();
