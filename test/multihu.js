// 一炮多响 (Game option multiHu: on by default in 祁东, off in 冷江, whose local rule has none) on hand-built positions, and the proof that switching it off is the game as it was.
// Every expected value below is written out by hand from the rule (nine points), none is read from the engine:
//   * Only a DISCARD: every seat but the discarder's that can win is asked, in seat order from the discarder's next seat on, also after somebody said yes
//     (the fourth argument of io.askHu lists who already did). Two or more say yes: all of them win. One: the ordinary win, and the result object has no `winners`.
//     A no leaves the 过胡 value behind as always. 放炮必胡: nobody is asked, everybody who can win wins.
//   * A FLIPPED card that several seats can win on is still won by the first in seat order only (from the flipper on).
//   * Each winner is scored on its own hand. 祁东: one 醒 card is turned, each winner counts it in its own hand; 囤 × 番 each; the discarder pays each winner
//     all three shares of that winner's win, nobody else pays. 冷江: each winner gains its own 胡息 (名堂, capped at 200), the discarder loses each of them,
//     each at most 100; 地胡 goes to every winner of the dealer's first discard. The match ends as it always did when somebody has 100: the settlement
//     formula takes everybody's 胡息, so two players over the line need nothing new.
//   * The next dealer is the winner nearest to the discarder in seat order.
//   * Switched off (冷江 as it is played): asked from the discarder's next seat on, the first yes wins, the seats after it are not asked (a seat before it that
//     said no has passed, and 冷江 fines it), and whole seeded games come out byte for byte as on main (part 2: the hashes
//     below were made with main's engine.js, commit 49592a9, by this very script: ENGINE=<main's engine.js> PRINT=1 node test/multihu.js).
// Usage: node test/multihu.js. ENGINE=<path> runs it against another engine.js (to try the checks on a broken copy). Exits 1 on any failure.
'use strict';
const crypto = require('crypto');
const kit = require('./kit.js'), E = kit.E;      // kit.E is ENGINE's engine.js when ENGINE is set
const tl = kit.cards, hand0 = kit.hand;
const { eq, done } = kit.check();
const meld = (kind, ch) => { const t = tl(ch)[0]; return { kind, t, cards: Array(kind === 'ti' || kind === 'pao' ? 4 : 3).fill(t), hu: { ti: [9, 12], pao: [6, 9], wei: [3, 6], peng: [1, 3] }[kind][t >= 10 ? 1 : 0] }; };

// The card on the table is 三 in every position; the 醒 card that is turned is 四. Red cards are 二 七 十 贰 柒 拾.
const C = tl('三')[0];
// 祁东 hands of 14 cards that win on 三 (written out: the 门子 with the 三, their 胡息, the red cards, the 四s for the 醒):
//   A  一二(三) 3 + 壹贰叁 6 = 9 胡息 = 2 囤; red 二 贰 七 = 3, no 名堂, 1 番; one 四: (2 + 1) × 1 = 3 a share
//   B  一二(三) 3 + 贰柒拾 6 + 壹贰叁 6 = 15 胡息 = 4 囤; six red cards, no 名堂, 1 番; one 四: (4 + 1) × 1 = 5 a share
//   K  一二(三) 3 + 捌捌捌 坎 6 = 9 胡息 = 2 囤; the 二 is the only red card: 一点红 3 番; two 四: (2 + 2) × 3 = 12 a share
const QD = { A: '一二壹贰叁四五六七八九肆伍陆', B: '一二贰柒拾壹贰叁四五六伍陆柒', K: '一二捌捌捌四五六四五六叁肆伍', X: '一一八八九九十十壹壹玖玖拾拾' };
// 冷江 hands that win on 三 with 20 cards:
//   L  一二(三) 3 + 壹贰叁 6 + 贰柒拾 6 = 15 胡息, seven red cards, no 名堂: 15 胡 (the dealer's first discard: 地胡, counts as 100)
//   R  碰 四, 碰 五 on the table 1 + 1, 一二(三) 3 + 贰柒拾 6 + 贰柒拾 6 + 二七十 3 = 20 胡息 (卡胡 ×2), ten red cards (红胡 ×2): 80 胡;
//      the dealer's first discard: 大炮, a fixed 100 (地胡 is not doubled)
const LJ = { L: { hand: '一二壹贰叁贰柒拾四五六七八九肆伍陆伍陆柒' }, R: { hand: '一二贰柒拾贰柒拾二七十四五六', melds: [meld('peng', '四'), meld('peng', '五')] }, X: { hand: '一一八八九九十十壹壹玖玖拾拾肆肆伍伍陆陆' } };

// o.seats: { seat: hand string | { hand, melds } }; o.say: (p) => answer to 胡 (default yes); o.act: [seat, 'discard' | 'flip']; o.dealer; o.scores;
// o.nDiscards: the round's discards so far, this card's own included (default 9: it is not the round's first card, so no 地胡; 1 with a discard: the first card);
// o.dead: a seat that is a 死手; o.passedHu: { seat: 胡息 it passed before }
async function play(o) {
  const asked = [], events = [];
  const io = {
    askHu: async (p, h, c, also) => { asked.push([p, h.hu, also === undefined ? null : also.slice()]); return o.say ? !!o.say(p) : true; },
    askPeng: async () => false, askPao: async () => true, askChi: async () => null, askDiscard: async (p, opts) => opts[0],
    event: async (type, d) => { events.push(type === 'win' ? ['win', (d.winners || [d]).map((x) => x.winner)] : [type, d.p]); }
  };
  const g = new E.Game(io, Object.assign({ mode: 'qidong' }, o.opts));
  g.deck = Array(20).fill(tl('四')[0]);       // the 醒 card (祁东) is a 四
  g.dealer = o.dealer == null ? o.act[0] : o.dealer; g.nDiscards = o.nDiscards == null ? 9 : o.nDiscards;
  for (let i = 0; i < g.n; i++) {
    const x = typeof o.seats[i] === 'string' ? { hand: o.seats[i] } : o.seats[i], pl = g.players[i];
    pl.hand = hand0(x.hand); pl.melds = (x.melds || []).map((m) => Object.assign({}, m, { cards: m.cards.slice() })); pl.discards = []; pl.noChi = new Set(); pl.noPeng = new Set(); pl.passedHu = 0; pl.dead = false; pl.mingpao = false;
    pl.score = o.scores ? o.scores[i] : 0;
  }
  if (o.dead != null) g.players[o.dead].dead = true;
  for (const k of Object.keys(o.passedHu || {})) g.players[k].passedHu = o.passedHu[k];
  const res = await g.react(o.act[0], C, o.act[1]), w = res.win || null;
  return { g, res, w, asked, events, who: w ? (w.winners || [w]).map((x) => x.winner) : [], pays: w && w.pays, scores: g.players.map((p) => p.score), passed: g.players.map((p) => p.passedHu), dealer: g.dealer,
    parts: w && w.winners ? w.winners.map((x) => [x.winner, x.h.hu, x.unit, x.pays, x.xing ? x.xing.count : null]) : null };
}

async function positions() {
  let r, n;
  // ---- 祁东: two winners with different 囤 ----
  n = '祁东, seat 0 discards 三, seats 1 (A) and 3 (B) can win';
  r = await play({ seats: [QD.X, QD.A, QD.X, QD.B], act: [0, 'discard'] });
  eq(n + ': both are asked, in seat order; the second is told that seat 1 said yes', r.asked, [[1, 9, []], [3, 15, [1]]]);
  eq(n + ': both win', r.who, [1, 3]);
  eq(n + ': each winner: [seat, 胡息, one share, its own payments, its 四s]', r.parts, [[1, 9, 3, [-9, 9, 0, 0], 1], [3, 15, 5, [-15, 0, 0, 15], 1]]);
  eq(n + ': the discarder pays 3 × 3 + 3 × 5 = 24, seat 2 pays nothing, the sum is 0', [r.pays, r.pays.reduce((a, b) => a + b, 0), r.scores], [[-24, 9, 0, 15], 0, [-24, 9, 0, 15]]);
  eq(n + ': the fields of an ordinary win are the first winner\'s', [r.w.type, r.w.winner, r.w.h.hu, r.w.unit, r.w.src, r.w.from, r.w.qd.unit, r.w.xing], ['win', 1, 9, 3, 'discard', 0, 3, { card: 3, count: 1, fromDeck: true }]);
  eq(n + ': one 醒 card was turned, not two', [r.g.deck.length, r.w.winners.map((x) => [x.xing.card, x.xing.fromDeck])], [19, [[3, true], [3, true]]]);
  eq(n + ': one win event, the next dealer is seat 1 (nearest to the discarder), no card left on the table', [r.events, r.dealer, r.g.cur], [[['win', [1, 3]]], 1, null]);
  // the seat order starts after the discarder: seat 2 discards, seats 3, 0, 1 are asked in that order
  n = '祁东, seat 2 discards, seats 0 (B) and 1 (A) can win';
  r = await play({ seats: [QD.B, QD.A, QD.X, QD.X], act: [2, 'discard'] });
  eq(n + ': asked 0 then 1; seat 0 comes first and is the next dealer', [r.asked.map((a) => a[0]), r.who, r.dealer, r.pays], [[0, 1], [0, 1], 0, [15, 9, -24, 0]]);
  // ---- three winners, one of them with a 名堂 and two 醒 ----
  n = '祁东, seat 0 discards, seats 1 (A), 2 (K) and 3 (B) can win';
  r = await play({ seats: [QD.X, QD.A, QD.K, QD.B], act: [0, 'discard'] });
  eq(n + ': all three win', [r.asked, r.who], [[[1, 9, []], [2, 9, [1]], [3, 15, [1, 2]]], [1, 2, 3]]);
  eq(n + ': each winner: K has 一点红 (3 番) and two 四: (2 + 2) × 3 = 12', r.parts, [[1, 9, 3, [-9, 9, 0, 0], 1], [2, 9, 12, [-36, 0, 36, 0], 2], [3, 15, 5, [-15, 0, 0, 15], 1]]);
  eq(n + ': 名堂 are each winner\'s own', r.w.winners.map((x) => x.qd.names.map((y) => y.id)), [[], ['yidianhong'], []]);
  eq(n + ': the discarder pays 9 + 36 + 15 = 60, the sum is 0', [r.pays, r.pays.reduce((a, b) => a + b, 0), r.dealer], [[-60, 9, 36, 15], 0, 1]);
  // 地胡: the dealer's first discard is the round's first card, and every seat that wins it has 地胡 (5 番 more each):
  // A (2 + 1) × 5 = 15, K (2 + 2) × (5 + 3) = 32, B (4 + 1) × 5 = 25; the dealer pays three shares of each
  n = '祁东, the dealer (seat 0) discards the round\'s first card, seats 1 (A), 2 (K) and 3 (B) win it';
  r = await play({ seats: [QD.X, QD.A, QD.K, QD.B], act: [0, 'discard'], dealer: 0, nDiscards: 1 });
  eq(n + ': 地胡 for each of the three', [r.w.winners.map((x) => x.qd.names.map((y) => y.id)), r.parts.map((x) => x[2]), r.pays], [[['di'], ['di', 'yidianhong'], ['di']], [15, 32, 25], [-45 - 96 - 75, 45, 96, 75]]);
  // ---- only one says yes ----
  n = '祁东, seats 1 (A) and 3 (B) can win, only seat 1 says 胡';
  r = await play({ seats: [QD.X, QD.A, QD.X, QD.B], act: [0, 'discard'], say: (p) => p === 1 });
  eq(n + ': both are asked; an ordinary win without `winners`', [r.asked.map((a) => a[0]), r.who, 'winners' in r.w, r.pays, r.dealer], [[1, 3], [1], false, [-9, 9, 0, 0], 1]);
  eq(n + ': seat 3 has passed 15 胡息 (过胡)', r.passed, [0, 0, 0, 15]);
  eq(n + ': the result object has exactly the fields of an ordinary win', Object.keys(r.w), ['type', 'winner', 'h', 'src', 'from', 'xing', 'unit', 'pays', 'mingtang', 'qd']);
  n = '祁东, seats 1 (A) and 3 (B) can win, only seat 3 says 胡';
  r = await play({ seats: [QD.X, QD.A, QD.X, QD.B], act: [0, 'discard'], say: (p) => p === 3 });
  eq(n, [r.asked, r.who, 'winners' in r.w, r.pays, r.dealer, r.passed], [[[1, 9, []], [3, 15, []]], [3], false, [-15, 0, 0, 15], 3, [0, 9, 0, 0]]);
  n = '祁东, seats 1 and 3 can win, nobody says 胡';
  r = await play({ seats: [QD.X, QD.A, QD.X, QD.B], act: [0, 'discard'], say: () => false });
  eq(n + ': both asked, no win, the card falls, both have passed', [r.asked.map((a) => a[0]), r.w, r.res.type, r.passed, r.events], [[1, 3], null, 'draw', [0, 9, 0, 15], [['drop', 0]]]);
  // ---- the person (seat 0) passes, the computers on both sides win ----
  n = '祁东, seat 2 discards, seats 3 (A), 0 (B) and 1 (K) can win, seat 0 passes';
  r = await play({ seats: [QD.B, QD.K, QD.X, QD.A], act: [2, 'discard'], say: (p) => p !== 0 });
  eq(n + ': seat 0 is asked once, after seat 3 said yes, and seat 1 is still asked after it', r.asked, [[3, 9, []], [0, 15, [3]], [1, 9, [3]]]);
  eq(n + ': seats 3 and 1 win, seat 0 gets nothing and has passed 15', [r.who, r.pays, r.passed, r.dealer], [[3, 1], [0, 36, -45, 9], [15, 0, 0, 0], 3]);
  // ---- 放炮必胡 ----
  n = '祁东 with 放炮必胡, seats 1 (A), 2 (K) and 3 (B) can win';
  r = await play({ opts: { mustHuDiscard: true }, seats: [QD.X, QD.A, QD.K, QD.B], act: [0, 'discard'], say: () => false });
  eq(n + ': nobody is asked, all three win', [r.asked, r.who, r.pays], [[], [1, 2, 3], [-60, 9, 36, 15]]);
  // ---- a dead hand (死手) cannot win, a hand that passed more cannot either ----
  n = '祁东, seat 1 (A) is a 死手, seat 3 (B) can win';
  r = await play({ seats: [QD.X, QD.A, QD.X, QD.B], act: [0, 'discard'], dead: 1 });
  eq(n + ': the 死手 is not asked, seat 3 wins alone', [r.asked.map((a) => a[0]), r.who, 'winners' in r.w, r.pays], [[3], [3], false, [-15, 0, 0, 15]]);
  n = '祁东, seat 1 (A, 9 胡息) passed a win of 9 before (过胡), seats 2 (K) and 3 (B) can win';
  r = await play({ seats: [QD.X, QD.A, QD.K, QD.B], act: [0, 'discard'], passedHu: { 1: 9 } });
  eq(n + ': seat 1 is not asked, the other two win', [r.asked.map((a) => a[0]), r.who, r.pays, r.dealer], [[2, 3], [2, 3], [-51, 0, 36, 15], 2]);
  // ---- a flipped card: the first in seat order only, as before ----
  n = '祁东, seat 0 flips 三, seats 1 (A), 2 (K) and 3 (B) can win';
  r = await play({ seats: [QD.X, QD.A, QD.K, QD.B], act: [0, 'flip'] });
  eq(n + ': only seat 1 is asked and wins; everybody pays one share (3)', [r.asked, r.who, 'winners' in r.w, r.pays], [[[1, 9, null]], [1], false, [-3, 9, -3, -3]]);
  // ---- switched off ----
  n = '祁东 with 一炮多响 off, seats 1 (A), 2 (K) and 3 (B) can win';
  r = await play({ opts: { multiHu: false }, seats: [QD.X, QD.A, QD.K, QD.B], act: [0, 'discard'] });
  eq(n + ': only seat 1 is asked (three arguments, as before) and wins', [r.asked, r.who, 'winners' in r.w, r.pays, r.passed], [[[1, 9, null]], [1], false, [-9, 9, 0, 0], [0, 0, 0, 0]]);
  n = '祁东 with 一炮多响 off and 放炮必胡';
  r = await play({ opts: { multiHu: false, mustHuDiscard: true }, seats: [QD.X, QD.A, QD.K, QD.B], act: [0, 'discard'] });
  eq(n + ': seat 1 alone wins', [r.asked, r.who, r.pays], [[], [1], [-9, 9, 0, 0]]);
  // 放炮 off: a discard cannot be won at all, whatever 一炮多响 says
  r = await play({ opts: { huDiscard: false }, seats: [QD.X, QD.A, QD.K, QD.B], act: [0, 'discard'] });
  eq('祁东 with 放炮 off: nobody is asked, nobody wins', [r.asked, r.w], [[], null]);

  // ---- 冷江 ----
  const lj = (o) => play(Object.assign({ opts: Object.assign({ mode: 'lengjiang' }, o.o) }, o));
  n = '冷江 with 一炮多响 on, seat 0 discards (not the first discard), seats 1 (L) and 2 (R) can win';
  r = await lj({ o: { multiHu: true }, seats: [LJ.X, LJ.L, LJ.R], act: [0, 'discard'] });
  eq(n + ': both win: 15 胡, and 20 胡息 × 2 (卡胡) × 2 (红胡) = 80 胡', [r.asked, r.who, r.parts], [[[1, 15, []], [2, 20, [1]]], [1, 2], [[1, 15, 15, [-15, 15, 0], null], [2, 20, 80, [-80, 0, 80], null]]]);
  eq(n + ': 名堂 are each winner\'s own; no 醒', [r.w.winners.map((x) => x.mingtang.names.map((y) => y.id)), r.w.xing, r.w.qd, r.g.deck.length], [[[], ['honghu', 'kahu']], null, null, 20]);
  eq(n + ': the discarder loses 15 + 80 = 95; nobody has 100 yet', [r.pays, r.scores, r.g.matchOver(), r.dealer], [[-95, 15, 80], [-95, 15, 80], false, 1]);
  n = '冷江 with 一炮多响 on, the dealer (seat 0) discards the first card of the round, seats 1 (L) and 2 (R) can win';
  r = await lj({ o: { multiHu: true, paoCap: 100 }, seats: [LJ.X, LJ.L, LJ.R], act: [0, 'discard'], dealer: 0, nDiscards: 1 });
  eq(n + ': 地胡 (大炮) for both: 100 each, the 红胡 and 卡胡 of seat 2 do not double it', [r.parts, r.w.winners.map((x) => x.mingtang.names.map((y) => y.id))], [[[1, 15, 100, [-100, 100, 0], null], [2, 20, 100, [-100, 0, 100], null]], [['di'], ['di', 'honghu', 'kahu']]]);
  eq(n + ': the discarder loses 100 to each winner: 200 in all', [r.pays, r.dealer], [[-200, 100, 100], 1]);
  eq(n + ': both winners are on 100: the match is over and settles by the formula it always had (tens, less the lowest, 3 × own − everybody\'s sum)', [r.g.matchOver(), r.g.settleMatch()], [true, { hu: [-200, 100, 100], a: [0, 300, 300], final: [-600, 300, 300] }]);
  // tens (half away from zero): -60, 110, 110; less the lowest: 0, 170, 170; 3 × own − 340
  n = '冷江 with 一炮多响 on, both winners cross 100 from where they stood (seat 1 at 90, seat 2 at 30, the discarder at 40)';
  r = await lj({ o: { multiHu: true }, seats: [LJ.X, LJ.L, LJ.R], act: [0, 'discard'], scores: [40, 90, 30] });
  eq(n, [r.scores, r.g.matchOver(), r.g.settleMatch().final, r.g.settleMatch().final.reduce((a, b) => a + b, 0)], [[-55, 105, 110], true, [-340, 170, 170], 0]);
  n = '冷江 with 一炮多响 on, only seat 2 says 胡';
  r = await lj({ o: { multiHu: true }, seats: [LJ.X, LJ.L, LJ.R], act: [0, 'discard'], say: (p) => p === 2 });
  eq(n, [r.asked.map((a) => a[0]), r.who, 'winners' in r.w, r.pays, r.passed, r.dealer], [[1, 2], [2], false, [-80, 0, 80], [0, 15, 0], 2]);
  // ---- 冷江 as it is played: 一炮多响 off. The discarder's next seat is asked first, the first yes wins, nobody after it is asked ----
  n = '冷江 (一炮多响 off by default), seat 0 discards, seats 1 (L) and 2 (R) can win';
  r = await lj({ seats: [LJ.X, LJ.L, LJ.R], act: [0, 'discard'] });
  eq(n + ': seat 1 (the next seat) is asked (three arguments) and wins alone; seat 2 is not asked; seat 1 is the next dealer', [r.asked, r.who, 'winners' in r.w, r.pays, r.passed, r.dealer], [[[1, 15, null]], [1], false, [-15, 15, 0], [0, 0, 0], 1]);
  eq(n + ': the same with 一炮多响 switched off by the game', (await lj({ o: { multiHu: false }, seats: [LJ.X, LJ.L, LJ.R], act: [0, 'discard'] })).asked, [[1, 15, null]]);
  n = '冷江 (一炮多响 off), seats 1 (L) and 2 (R) can win, seat 1 says no';
  r = await lj({ seats: [LJ.X, LJ.L, LJ.R], act: [0, 'discard'], say: (p) => p === 2 });
  eq(n + ': then seat 2 is asked and wins (80 胡); seat 1 has passed 15 and is fined 30', [r.asked.map((a) => a[0]), r.who, r.pays, r.passed, r.scores, r.dealer], [[1, 2], [2], [-80, 0, 80], [0, 15, 0], [-80, -30, 80], 2]);
  n = '冷江 (一炮多响 off), seat 2 discards, seats 0 (L) and 1 (R) can win';
  r = await lj({ seats: [LJ.L, LJ.R, LJ.X], act: [2, 'discard'] });
  eq(n + ': seat 0 (the next seat after seat 2) is asked and wins; seat 1 is not asked', [r.asked.map((a) => a[0]), r.who, r.pays], [[0], [0], [15, 0, -15]]);
  n = '冷江 (一炮多响 off), seat 0 discards, only seat 2 (the seat before the discarder) can win';
  r = await lj({ seats: [LJ.X, LJ.X, LJ.L], act: [0, 'discard'] });
  eq(n + ': it is asked and wins', [r.asked.map((a) => a[0]), r.who, r.pays], [[2], [2], [-15, 0, 15]]);
  n = '冷江 (一炮多响 off), the dealer (seat 0) discards the first card of the round, seats 1 (L) and 2 (R) can win';
  r = await lj({ seats: [LJ.X, LJ.L, LJ.R], act: [0, 'discard'], dealer: 0, nDiscards: 1 });
  eq(n + ': seat 1 alone wins, with 地胡 (大炮, 100); the discarder loses 100', [r.asked.map((a) => a[0]), r.who, r.w.unit, r.w.mingtang.names.map((y) => y.id), r.pays], [[1], [1], 100, ['di'], [-100, 100, 0]]);
  n = '冷江, seat 0 flips 三: the first in seat order only';
  r = await lj({ seats: [LJ.X, LJ.L, LJ.R], act: [0, 'flip'] });
  eq(n, [r.asked.map((a) => a[0]), r.who, 'winners' in r.w, r.pays], [[1], [1], false, [0, 15, 0]]);
}

// ---- 2. switched off, whole games are what they were on main ----
// 1000 rounds of 祁东 and 400 of 冷江, each as it is played and with 放炮必胡 (and what else SEEDED says). One seeded stream deals (the rng option) and decides (胡 and 碰 are declined now and then, so that 过胡 and 过张 happen); every event with everything in it, every result and the
// scores after every round go into one hash. MAIN: the hashes main's engine.js gives (it does not know the option and ignores it).
// The 祁东 hashes were taken again when 全大 and 全小 (3 番 each) came in; with those two 名堂 taken out of qidongScore the old hashes still came out.
// And again for 未听罚符 (a drawn 祁东 round costs every seat that is not waiting 1 for each seat that is): with SCORERS.share.huang doing nothing again, the
// hashes of 全大 / 全小 came out.
// And again for 两立直 (祁东 2 番: waiting since the first discard, no 吃 / 碰, the same wait until the win): with Game.lz2 always saying no, the hashes of
// 未听罚符 came out.
// And again for 碰碰胡 (祁东 3 番): with that line taken out of qidongScore the hashes of 两立直 still came out.
const MAIN = {
  qidong: '496ecca1d22c55f42ec24936769d52ff9bac9fe0e007f6d6d37170d3001d0cdc', lengjiang: '87cfe5b089a3ccfc7ea5119070f1c86d2a3ebf30c4b81cf65b1c2f136b82098d', 'qidong-must': '7721e5e12896c568ce34d38b21e9368566307b6f30341fcbd039199f163e6757', 'lengjiang-strict': '11f12a4762dc373887437f651dcd53b0b2cb021edb8f6d094ad5d416fdb1e7aa'
};
// The two 冷江 hashes were taken again when 大炮 (地胡 fixed at 100 on both sides) and rounding half away from zero came in; nothing else changed then.
// The two 祁东 hashes were taken again when 地胡 became a win on the round's first card only (before: any win of a seat that had not discarded yet); nothing else
// changed then. The 冷江 games here have no round in which that makes a difference.
// 放炮不胡罚 came after these hashes: 冷江 is compared with its two penalties taken out again (passPenalty 0, and huangPenalty 0 as it was by default), which is main's 冷江 of 49592a9.
// The same for its rules on the last card of the deck (lastTileHuOnly) and on declined flips (flipPassFree), for the opening 补张 (openingBu), and for 打明跑, off by default then
const SEEDED = { qidong: { mode: 'qidong' }, lengjiang: { mode: 'lengjiang', passPenalty: 0, huangPenalty: 0, lastTileHuOnly: false, flipPassFree: false, openingBu: false, mingPao: false }, 'qidong-must': { mode: 'qidong', mustHuDiscard: true, paoAuto: false }, 'lengjiang-strict': { mode: 'lengjiang', passPenalty: 0, mustHuDiscard: true, mingPao: true, huangPenalty: 10, lastTileHuOnly: false, flipPassFree: false, openingBu: false } };
async function games(opts, rounds, seed) {
  const rnd = kit.seeded(seed), H = crypto.createHash('sha256');
  let g, multi = 0, paoWins = 0, wins = 0;
  await kit.withRandom(kit.noRandom('Math.random was called: the game and the computers take their numbers from rnd'), async () => {
    // 吃 and the card to discard: the computers (AI.chi, AI.discard with its ties from rnd). Without the table (no 防放炮), as they played when the hashes were taken: the hashes
    // are about the rules, so a change of how the computers defend must not move them
    const io = kit.scriptedIo({
      askDiscard: (p, opts) => E.AI.discard(g.players[p], opts, rnd),
      askHu: (p, h, c) => { H.update('?hu' + p + ',' + h.hu + ',' + c); return rnd() > 0.15; }, askPeng: (p, c) => { H.update('?peng' + p + ',' + c); return rnd() > 0.15; },
      askPao: (p, c, kind) => { H.update('?pao' + p + ',' + c + kind); return rnd() > 0.3; },
      event: (type, d) => { H.update(type + JSON.stringify(d)); }
    }, { rng: rnd, keepEvents: false });
    g = io.game = new E.Game(io, Object.assign({ rng: rnd }, opts));
    for (let i = 0; i < rounds; i++) {
      const r = await g.playRound();
      if (r.type === 'win') { wins++; if (r.src === 'discard') paoWins++; if (r.winners) multi++; }
      H.update(JSON.stringify(r) + JSON.stringify(g.players.map((p) => [p.score, p.total])) + g.dealer);
      if (g.matchOver()) { H.update(JSON.stringify(g.settleMatch())); g.newMatch(); }
    }
  });
  return { hash: H.digest('hex'), multi, paoWins, wins };
}
// node test/multihu.js [size]: size is the share of these rounds to play (default 1; test/quick.js passes 0.1). A seeded game's first rounds are the same whatever
// the count, so each size has hashes of its own: MAIN_QUICK was taken by PRINT=1 node test/multihu.js 0.1 on an engine that passed MAIN, and pins the start of the same games.
// A deliberate change of these games takes both again (PRINT=1 node test/multihu.js and PRINT=1 node test/multihu.js 0.1).
const MAIN_QUICK = {
  qidong: '4c0df8c45d30297737d438de321354d402de7300902d1f00ca8e5ac6203b9a36', lengjiang: '201e5b0f515c29ee55b2c96934f019f646aaf816bd2f9b544d15b15e961605f2', 'qidong-must': '9624f9caa1cec4b7d912729f38ac697a11c7b4869ee9415991d728bdcc4cf625', 'lengjiang-strict': 'babaa541c16f941332abddcc115a7141215e123e416a4d7685575fed54769642'
};
const SIZE = process.argv[2] == null ? 1 : +process.argv[2], WANT = { 1: MAIN, 0.1: MAIN_QUICK }[SIZE];
async function sameAsMain() {
  if (!WANT) { eq('size ' + process.argv[2] + ': there are hashes for the sizes 1 and 0.1 only', false, true); return; }
  for (const name of Object.keys(SEEDED)) {
    const R = Math.round((SEEDED[name].mode === 'qidong' ? 1000 : 400) * SIZE);       // a 冷江 round takes five times as long
    const off = await games(Object.assign({ multiHu: false }, SEEDED[name]), R, 20261208);
    if (process.env.PRINT) { console.log("  '" + name + "': '" + off.hash + "',", JSON.stringify({ wins: off.wins, paoWins: off.paoWins })); continue; }
    eq(name + ' with 一炮多响 off, ' + R + ' seeded rounds: events, results and scores hash as on main', off.hash, WANT[name]);
    eq(name + ' with 一炮多响 off: no round has two winners', off.multi, 0);
    // the same seed with the switch on must not be the same game, or the comparison above would prove nothing (and a round with two winners must have come up)
    const on = await games(Object.assign({ multiHu: true }, SEEDED[name]), R, 20261208);
    eq(name + ' with 一炮多响 on: another game than on main, with rounds of two winners in it', [on.multi === 0 || on.hash !== WANT[name], SIZE < 1 || on.multi > 0], [true, true]);
    // (a tenth of the rounds may meet no round of two winners, and is then the same game: the full size must meet one)
    if (name === 'qidong') eq(name + ': the switch is on unless a game says otherwise (the default game is the game with it on)', (await games(SEEDED[name], R, 20261208)).hash, on.hash);
    if (name === 'lengjiang') eq(name + ': the switch is off unless a game says otherwise (the default game is the game with it off: the game of main)', (await games(SEEDED[name], R, 20261208)).hash, WANT[name]);
  }
}

(async () => {
  if (!process.env.PRINT) await positions();
  if (!process.env.POSITIONS_ONLY) await sameAsMain();      // POSITIONS_ONLY=1: part 1 alone
  if (process.env.PRINT) return;
  process.exit(done({ name: 'multihu' }));
})();
