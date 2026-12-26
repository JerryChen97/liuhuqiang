// 放炮不胡罚 (冷江 only, provisional: a reading of the local 冷江 rule) on hand-built positions, and the proof that 祁东 is the game it was on main.
// Every expected value below is written out by hand from the rule, none is read from the engine:
//   1. A seat that can win on a card somebody DISCARDED (起胡 line reached, not ruled out by 过胡, not a 死手) and says no loses 30 胡息 of the running match at once.
//      Nobody gains them. The score may go below zero. A card that was FLIPPED costs nothing, whoever flipped it.
//   2. 底牌: while exactly one card is left in the deck, saying no to a discard costs nothing.
//   3. 放炮必胡 (off by default, and it stays off) forces the win on a discard as before, except at the 底牌: there the seat is asked and may say no, free of charge.
//   4. A drawn round (黄牌) costs the dealer 10 胡息; nobody gains them.
//   5. The match and its settlement are what they were; they take scores below zero as they are.
//   6. Several seats can win the discard. 冷江 as it is played (一炮多响 off): they are asked from the discarder's next seat on, a no is fined, the first yes wins
//      and nobody after it is asked, so nobody after it is fined. 一炮多响 switched on: everybody who can win and says no is fined, each 30, whether or not somebody else wins the card.
//   祁东: none of this. No penalty, no 底牌 exception, nothing for a drawn round, also when a game asks for passPenalty (祁东 has no 胡息 account to take it from).
// Part 2: whole seeded games. 祁东 (as it is played, and with 放炮必胡 and 跑牌自己决定) must hash exactly as main's engine.js does (commit 240434a): 3000 rounds each, every seat
// declines a win now and then. 冷江 with both penalties set to 0 and 一炮多响 on (on by default in 冷江 then) is main's 冷江 as well; 冷江 as it is played now is another game.
// The hashes in MAIN were made by this script: ENGINE=<main's engine.js> PRINT=1 node test/lj-penalty.js.
// The two 冷江 hashes were taken again when 大炮 (地胡 fixed at 100 on both sides) and rounding half away from zero came in; nothing else changed then.
// The three 祁东 hashes were taken again when 地胡 became a win on the round's first card only (before: any win of a seat that had not discarded yet); nothing
// else changed then. The 冷江 games here have no round in which that makes a difference.
// The 冷江 games are played with 冷江's rules on the last card and on declined flips switched off, as main played them then.
// Usage: node test/lj-penalty.js. ENGINE=<path> runs it against another engine.js (to try the checks on a broken copy). Exits 1 on any failure.
'use strict';
const crypto = require('crypto');
const kit = require('./kit.js'), E = kit.E;      // kit.E is ENGINE's engine.js when ENGINE is set
const tl = kit.cards, hand0 = kit.hand;
const { eq, done } = kit.check();
const meld = (kind, ch) => { const t = tl(ch)[0]; return { kind, t, cards: Array(3).fill(t), hu: { wei: [3, 6], peng: [1, 3] }[kind][t >= 10 ? 1 : 0] }; };

// The card on the table is 三 in every position.
const C = tl('三')[0];
// 冷江 hands of 20 cards (the same as in test/multihu.js):
//   L  一二(三) 3 + 壹贰叁 6 + 贰柒拾 6 = 15 胡息, no 名堂: wins 三 for 15 胡
//   R  碰 四, 碰 五 on the table 1 + 1, 一二(三) 3 + 贰柒拾 6 + 贰柒拾 6 + 二七十 3 = 20 胡息 (卡胡 ×2), ten red cards (红胡 ×2): wins 三 for 80 胡
//   X  ten pairs: cannot win on 三, and nobody can 吃 or 碰 it from this hand
const LJ = { L: { hand: '一二壹贰叁贰柒拾四五六七八九肆伍陆伍陆柒' }, R: { hand: '一二贰柒拾贰柒拾二七十四五六', melds: [meld('peng', '四'), meld('peng', '五')] }, X: { hand: '一一八八九九十十壹壹玖玖拾拾肆肆伍伍陆陆' } };
// 祁东 hands of 14 cards: A wins 三 with 9 胡息, B with 15, X cannot
const QD = { A: '一二壹贰叁四五六七八九肆伍陆', B: '一二贰柒拾壹贰叁四五六伍陆柒', X: '一一八八九九十十壹壹玖玖拾拾' };

// o.opts: Game options; o.seats: hand string | { hand, melds } per seat; o.say: (p) => answer to 胡 (default no: these positions are about saying no); o.act: [seat, 'discard' | 'flip'];
// o.deck: cards left in the deck (default 20); o.scores; o.dead; o.passedHu: { seat: 胡息 it passed before }
async function play(o) {
  const asked = [], events = [];
  let g;
  const io = {
    // what the page is told before the answer: g.passFine() (what a no would cost) and g.lastCard() (the 底牌 moment), when the engine has them
    askHu: async (p, h) => { asked.push([p, h.hu, g.passFine ? g.passFine() : null, g.lastCard ? g.lastCard() : null]); return o.say ? !!o.say(p) : false; },
    askPeng: async () => false, askPao: async () => true, askChi: async () => null, askDiscard: async (p, opts) => opts[0],
    event: async (type, d) => { events.push(type === 'win' ? ['win', (d.winners || [d]).map((x) => x.winner)] : type === 'penalty' ? ['penalty', d.p, d.c, d.amount, g.players[d.p].score] : [type, d.p]); }
  };
  g = new E.Game(io, o.opts);
  g.deck = Array(o.deck == null ? 20 : o.deck).fill(tl('四')[0]);
  g.dealer = o.dealer == null ? o.act[0] : o.dealer; g.nDiscards = 9;
  for (let i = 0; i < g.n; i++) {
    const x = typeof o.seats[i] === 'string' ? { hand: o.seats[i] } : o.seats[i], pl = g.players[i];
    pl.hand = hand0(x.hand); pl.melds = (x.melds || []).map((m) => Object.assign({}, m, { cards: m.cards.slice() })); pl.discards = []; pl.noChi = new Set(); pl.noPeng = new Set(); pl.passedHu = 0; pl.dead = false; pl.mingpao = false;
    pl.played = 1; pl.score = o.scores ? o.scores[i] : 0;
  }
  if (o.dead != null) g.players[o.dead].dead = true;
  for (const k of Object.keys(o.passedHu || {})) g.players[k].passedHu = o.passedHu[k];
  g.cur = { p: o.act[0], c: C, src: o.act[1] };
  const res = await g.react(o.act[0], C, o.act[1]), w = res.win || null;
  return { g, res, w, asked, events, who: w ? (w.winners || [w]).map((x) => x.winner) : [], pays: w && w.pays, fines: w ? w.fines || null : null, scores: g.players.map((p) => p.score), passed: g.players.map((p) => p.passedHu),
    pen: events.filter((e) => e[0] === 'penalty'), type: res.type || (w ? 'win' : res.huang ? 'huang' : null) };
}
const lj = (o) => play(Object.assign({}, o, { opts: Object.assign({ mode: 'lengjiang' }, o.o) }));
const qd = (o) => play(Object.assign({}, o, { opts: Object.assign({ mode: 'qidong' }, o.o) }));

async function positions() {
  let r, n;
  // ---- 1. 放炮不胡罚 30 ----
  n = '冷江, seat 0 discards 三, seat 1 (L, 15 胡息) can win and says no';
  r = await lj({ seats: [LJ.X, LJ.L, LJ.X], act: [0, 'discard'] });
  eq(n + ': it is asked, and told beforehand that a no costs 30 (not the 底牌)', r.asked, [[1, 15, 30, false]]);
  eq(n + ': 30 胡息 off its score at once, nobody gains, the card falls and the game goes on', [r.scores, r.scores.reduce((a, b) => a + b, 0), r.type, r.passed], [[0, -30, 0], -30, 'draw', [0, 15, 0]]);
  eq(n + ': one penalty event [seat, card, amount, its score then], before the card falls', r.events, [['penalty', 1, C, 30, -30], ['drop', 0]]);
  eq(n + ': the round keeps the penalty for its result', r.g.fines, [0, 30, 0]);
  n = '冷江, seat 1 at 20 胡息 says no: 20 - 30 = -10, below zero';
  r = await lj({ seats: [LJ.X, LJ.L, LJ.X], act: [0, 'discard'], scores: [50, 20, 40] });
  eq(n, r.scores, [50, -10, 40]);
  n = '冷江, seat 1 says yes: an ordinary win, no penalty, no `fines` in the result';
  r = await lj({ seats: [LJ.X, LJ.L, LJ.X], act: [0, 'discard'], say: () => true });
  eq(n, [r.who, r.pays, r.scores, r.pen, r.fines, 'fines' in r.w], [[1], [-15, 15, 0], [-15, 15, 0], [], null, false]);
  n = '冷江, seat 1 (L) passed 15 胡息 before (过胡): it cannot win this 三, so it is not asked and not fined';
  r = await lj({ seats: [LJ.X, LJ.L, LJ.X], act: [0, 'discard'], passedHu: { 1: 15 } });
  eq(n, [r.asked, r.scores, r.pen], [[], [0, 0, 0], []]);
  n = '冷江, seat 1 (L) is a 死手: not asked, not fined';
  r = await lj({ seats: [LJ.X, LJ.L, LJ.X], act: [0, 'discard'], dead: 1 });
  eq(n, [r.asked, r.scores, r.pen], [[], [0, 0, 0], []]);
  n = '冷江 with 放炮 off: a discard cannot be won, nobody is asked, nobody fined';
  r = await lj({ o: { huDiscard: false }, seats: [LJ.X, LJ.L, LJ.X], act: [0, 'discard'] });
  eq(n, [r.asked, r.scores, r.pen], [[], [0, 0, 0], []]);
  // ---- a flipped card costs nothing ----
  n = '冷江, seat 0 FLIPS 三, seat 1 (L) can win and says no';
  r = await lj({ seats: [LJ.X, LJ.L, LJ.X], act: [0, 'flip'] });
  eq(n + ': asked (a no would cost 0), no penalty, no 过胡 mark', [r.asked, r.scores, r.pen, r.passed, r.g.fines], [[[1, 15, 0, false]], [0, 0, 0], [], [0, 0, 0], [0, 0, 0]]);
  // 冷江: a declined flip is no 过胡, so the same 胡息 is offered again on a later card; a declined discard is, whatever comes next
  const again = async (g, srcs) => { const out = []; let asked; g.io.askHu = async (p, h) => { asked.push([p, h.hu]); return false; };
    for (const src of srcs) { asked = []; await g.react(0, C, src); out.push(asked); } return out; };
  const fresh = async (o, seats) => (await play({ opts: o, seats, act: [0, 'flip'] })).g;
  eq('冷江, seat 1 (L) says no to a flipped 三: asked again on the next flipped one and on a discarded one; after that no to a discard, never again at 15 胡息',
    await again(await fresh({ mode: 'lengjiang' }, [LJ.X, LJ.L, LJ.X]), ['flip', 'flip', 'discard', 'flip', 'discard']), [[[1, 15]], [[1, 15]], [[1, 15]], [], []]);
  eq('冷江 with flipPassFree false: a declined flip is 过胡',
    await again(await fresh({ mode: 'lengjiang', flipPassFree: false }, [LJ.X, LJ.L, LJ.X]), ['flip', 'discard']), [[], []]);
  eq('祁东: a declined flip is 过胡 as always', await again(await fresh({ mode: 'qidong' }, [QD.X, QD.A, QD.X, QD.X]), ['flip', 'discard']), [[], []]);
  n = '冷江, seat 1 (L) flips the 三 itself and says no to the 自摸: no penalty';
  r = await lj({ seats: [LJ.X, LJ.L, LJ.X], act: [1, 'flip'] });
  eq(n, [r.asked.map((a) => [a[0], a[2]]), r.scores, r.pen], [[[1, 0]], [0, 0, 0], []]);
  // ---- 2. 底牌 ----
  n = '冷江, one card left in the deck (底牌), seat 0 discards, seat 1 (L) says no';
  r = await lj({ seats: [LJ.X, LJ.L, LJ.X], act: [0, 'discard'], deck: 1 });
  eq(n + ': asked, told that a no is free and that this is the 底牌; no penalty', [r.asked, r.scores, r.pen, r.passed, r.g.fines], [[[1, 15, 0, true]], [0, 0, 0], [], [0, 15, 0], [0, 0, 0]]);
  n = '冷江, two cards left: not the 底牌 yet, a no costs 30';
  r = await lj({ seats: [LJ.X, LJ.L, LJ.X], act: [0, 'discard'], deck: 2 });
  eq(n, [r.asked, r.scores], [[[1, 15, 30, false]], [0, -30, 0]]);
  // the exception is "one card left" and nothing else; with the deck empty nobody discards any more in 冷江 (test/huang.js), so this position is made up
  n = '冷江, the deck is empty (the 底牌 is gone): a no costs 30';
  r = await lj({ seats: [LJ.X, LJ.L, LJ.X], act: [0, 'discard'], deck: 0 });
  eq(n, [r.asked, r.scores], [[[1, 15, 30, false]], [0, -30, 0]]);
  // ---- 3. 放炮必胡 ----
  n = '冷江 with 放炮必胡, seat 0 discards, seat 1 (L) can win';
  r = await lj({ o: { mustHuDiscard: true }, seats: [LJ.X, LJ.L, LJ.X], act: [0, 'discard'] });
  eq(n + ': not asked, it wins; no penalty', [r.asked, r.who, r.scores, r.pen], [[], [1], [-15, 15, 0], []]);
  n = '冷江 with 放炮必胡 at the 底牌, seat 1 (L) says no';
  r = await lj({ o: { mustHuDiscard: true }, seats: [LJ.X, LJ.L, LJ.X], act: [0, 'discard'], deck: 1 });
  eq(n + ': it is asked after all, the no stands and is free', [r.asked, r.who, r.type, r.scores, r.pen, r.passed], [[[1, 15, 0, true]], [], 'draw', [0, 0, 0], [], [0, 15, 0]]);
  n = '冷江 with 放炮必胡 at the 底牌, seat 1 (L) says yes';
  r = await lj({ o: { mustHuDiscard: true }, seats: [LJ.X, LJ.L, LJ.X], act: [0, 'discard'], deck: 1, say: () => true });
  eq(n, [r.asked.map((a) => a[0]), r.who, r.scores], [[1], [1], [-15, 15, 0]]);
  n = '冷江 with 放炮必胡 and 一炮多响 off: forced as before, asked at the 底牌';
  r = await lj({ o: { mustHuDiscard: true, multiHu: false }, seats: [LJ.X, LJ.L, LJ.R], act: [0, 'discard'] });
  eq(n + ' (20 cards left)', [r.asked, r.who], [[], [1]]);
  r = await lj({ o: { mustHuDiscard: true, multiHu: false }, seats: [LJ.X, LJ.L, LJ.R], act: [0, 'discard'], deck: 1 });
  eq(n + ' (底牌): both asked in turn, both say no, nobody fined', [r.asked.map((a) => [a[0], a[2], a[3]]), r.who, r.scores], [[[1, 0, true], [2, 0, true]], [], [0, 0, 0]]);
  // ---- 6. 一炮多响 ----
  n = '冷江 with 一炮多响 on, seat 0 discards, seats 1 (L) and 2 (R) can win, both say no';
  r = await lj({ o: { multiHu: true }, seats: [LJ.X, LJ.L, LJ.R], act: [0, 'discard'] });
  eq(n + ': each is fined 30', [r.asked.map((a) => [a[0], a[2]]), r.scores, r.pen, r.g.fines], [[[1, 30], [2, 30]], [0, -30, -30], [['penalty', 1, C, 30, -30], ['penalty', 2, C, 30, -30]], [0, 30, 30]]);
  n = '冷江 with 一炮多响 on, seats 1 (L) and 2 (R) can win, seat 1 says no, seat 2 wins (80 胡)';
  r = await lj({ o: { multiHu: true }, seats: [LJ.X, LJ.L, LJ.R], act: [0, 'discard'], say: (p) => p === 2 });
  eq(n + ': seat 1 is fined 30 all the same; the win\'s own payments are untouched and the result lists the fine', [r.who, r.pays, r.fines, r.scores, r.pen.length], [[2], [-80, 0, 80], [0, 30, 0], [-80, -30, 80], 1]);
  n = '冷江 with 一炮多响 on, seats 1 (L) and 2 (R) can win, seat 1 wins (15 胡), seat 2 says no';
  r = await lj({ o: { multiHu: true }, seats: [LJ.X, LJ.L, LJ.R], act: [0, 'discard'], say: (p) => p === 1 });
  eq(n + ': seat 2 is fined 30', [r.who, r.pays, r.fines, r.scores], [[1], [-15, 15, 0], [0, 0, 30], [-15, 15, -30]]);
  n = '冷江 (一炮多响 off by default), seats 1 (L) and 2 (R) can win, both say no';
  r = await lj({ seats: [LJ.X, LJ.L, LJ.R], act: [0, 'discard'] });
  eq(n + ': each is asked in turn and fined', [r.asked.map((a) => a[0]), r.scores], [[1, 2], [0, -30, -30]]);
  n = '冷江 (一炮多响 off), seat 1 says no, seat 2 wins';
  r = await lj({ seats: [LJ.X, LJ.L, LJ.R], act: [0, 'discard'], say: (p) => p === 2 });
  eq(n, [r.who, r.pays, r.fines, r.scores], [[2], [-80, 0, 80], [0, 30, 0], [-80, -30, 80]]);
  n = '冷江 (一炮多响 off), seat 1 wins (15 胡): seat 2 could win too but is not asked';
  r = await lj({ seats: [LJ.X, LJ.L, LJ.R], act: [0, 'discard'], say: () => true });
  eq(n + ', so it is not fined and the result has no `fines`', [r.asked.map((a) => a[0]), r.who, r.pays, r.scores, r.pen, 'fines' in r.w], [[1], [1], [-15, 15, 0], [-15, 15, 0], [], false]);
  // ---- 5. the match takes scores below zero as they are ----
  // seat 0 at 40 pays 80: -40; seat 1 at 0 is fined: -30; seat 2 at 30 wins 80: 110. Less the lowest (-40): 0, 10, 150; 3 × own − 160: -160, -130, +290
  n = '冷江, from 40, 0, 30: seat 1 says no (fined to -30), seat 2 (R) wins 80';
  r = await lj({ seats: [LJ.X, LJ.L, LJ.R], act: [0, 'discard'], say: (p) => p === 2, scores: [40, 0, 30] });
  eq(n + ': scores, the match is over, the settlement cancels out', [r.scores, r.g.matchOver(), r.g.settleMatch().final], [[-40, -30, 110], true, [-160, -130, 290]]);
  // 胡息 -30, 110, 40: less the lowest: 0, 140, 70; 3 × own − 210: -210, +210, 0
  { const g = new E.Game({}, { mode: 'lengjiang' }); [-30, 110, 40].forEach((v, i) => { g.players[i].score = v; });
    eq('冷江 settlement of -30, 110, 40', g.settleMatch(), { hu: [-30, 110, 40], a: [0, 140, 70], final: [-210, 210, 0] }); }
  // a penalty does not end a match and does not reach 100 for anybody
  { const g = new E.Game({}, { mode: 'lengjiang' }); [-30, 99, 0].forEach((v, i) => { g.players[i].score = v; }); eq('冷江: -30, 99, 0 is not the end of a match', g.matchOver(), false); }
  // ---- 4. 黄牌 ----
  for (const [name, opts, want] of [['冷江', { mode: 'lengjiang' }, [0, -10, 0]], ['冷江 with huangPenalty 0', { mode: 'lengjiang', huangPenalty: 0 }, [0, 0, 0]], ['祁东', { mode: 'qidong' }, [0, 0, 0, 0]], ['祁东 with huangPenalty 10 (祁东 has no 胡息 account)', { mode: 'qidong', huangPenalty: 10 }, [0, 0, 0, 0]]]) {
    const ev = [], g = new E.Game({ event: async (t, d) => { ev.push([t, d.pays]); } }, opts);
    g.dealer = 1; const res = await g.huang();
    eq(name + ': a drawn round, the dealer is seat 1: [result, scores, event, the dealer stays]', [res, g.players.map((p) => p.score), ev, g.dealer], [{ type: 'huang', pays: want }, want, [['huang', want]], 1]);
  }
  // a drawn round after a fine: the result lists both, apart
  { const g = new E.Game({ event: async () => {} }, { mode: 'lengjiang' }); g.dealer = 0; g.fines = [0, 0, 30]; g.players[2].score = -30;
    eq('冷江: a drawn round in which seat 2 was fined', [await g.huang(), g.players.map((p) => p.score)], [{ type: 'huang', pays: [-10, 0, 0], fines: [0, 0, 30] }, [-10, 0, -30]]); }

  // ---- 祁东: none of it ----
  n = '祁东, seat 0 discards 三, seats 1 (A) and 3 (B) can win and say no';
  r = await qd({ seats: [QD.X, QD.A, QD.X, QD.B], act: [0, 'discard'] });
  eq(n + ': no penalty, no event, the scores stay', [r.asked.map((a) => [a[0], a[2], a[3]]), r.scores, r.events, r.passed, r.g.passPenalty], [[[1, 0, false], [3, 0, false]], [0, 0, 0, 0], [['drop', 0]], [0, 9, 0, 15], 0]);
  n = '祁东, a game that asks for passPenalty 30 and huangPenalty 10 gets neither';
  r = await qd({ o: { passPenalty: 30, huangPenalty: 10 }, seats: [QD.X, QD.A, QD.X, QD.B], act: [0, 'discard'] });
  eq(n, [r.scores, r.pen, r.g.passPenalty], [[0, 0, 0, 0], [], 0]);
  n = '祁东 with 放炮必胡 at one card left: still forced (the 底牌 exception is 冷江\'s)';
  r = await qd({ o: { mustHuDiscard: true }, seats: [QD.X, QD.A, QD.X, QD.X], act: [0, 'discard'], deck: 1 });
  eq(n, [r.asked, r.who], [[], [1]]);
  n = '祁东, seat 1 wins, seat 3 says no: no `fines` in the result';
  r = await qd({ seats: [QD.X, QD.A, QD.X, QD.B], act: [0, 'discard'], say: (p) => p === 1 });
  eq(n, [r.who, r.pays, r.scores, 'fines' in r.w], [[1], [-9, 9, 0, 0], [-9, 9, 0, 0], false]);
  // 冷江 played under 囤 × 番 (a path the engine still has): points, not 胡息, so no penalty
  n = '冷江 under 囤 × 番 scoring: no penalty';
  r = await lj({ o: { scoring: 'share' }, seats: [LJ.X, LJ.L, LJ.X], act: [0, 'discard'] });
  eq(n, [r.asked.map((a) => a[2]), r.scores, r.pen], [[0], [0, 0, 0], []]);
  // switched off by a game: 冷江 as it was
  n = '冷江 with passPenalty 0: no penalty, and 放炮必胡 forces the win at the 底牌 too';
  r = await lj({ o: { passPenalty: 0 }, seats: [LJ.X, LJ.L, LJ.X], act: [0, 'discard'] });
  eq(n, [r.scores, r.pen], [[0, 0, 0], []]);
  r = await lj({ o: { passPenalty: 0, mustHuDiscard: true }, seats: [LJ.X, LJ.L, LJ.X], act: [0, 'discard'], deck: 1 });
  eq(n + ' (放炮必胡, one card left)', [r.asked, r.who], [[], [1]]);
}

// ---- 2. whole seeded games against main ----
// One seeded stream deals (the rng option) and decides (the computers' ties too); Math.random throws meanwhile: every seat (the person's seat 0 too) declines a 胡 15 times in 100 and a 碰 as often, so 过胡 and passed discards happen all the time.
// Every question, every event with everything in it, every result and the scores after every round go into one hash.
// The 祁东 hashes were taken again when 全大 and 全小 (3 番 each) came in; with those two 名堂 taken out of qidongScore the old hashes still came out.
// And again for 未听罚符 (a drawn 祁东 round costs every seat that is not waiting 1 for each seat that is): with SCORERS.share.huang doing nothing again, the
// hashes of 全大 / 全小 came out.
// And again for 两立直 (祁东 2 番: waiting since the first discard, no 吃 / 碰, the same wait until the win): with Game.lz2 always saying no, the hashes of
// 未听罚符 came out.
// And again for 碰碰胡 (祁东 3 番): with that line taken out of qidongScore the hashes of 两立直 still came out.
const MAIN = {
  qidong: '5ecc67e43b41f2dd53a791ae8bb9524cd5ee035f71947adf88b5c0a5782d6596', 'qidong-must-pao': '1db66ea9ba7f3924c6c7378d975e92feb19c74d65f57e36a55271d9830cf273e', 'qidong-single-nofang': 'ea5da8d02087dc72505d380d8723d7394274d7e09b953a329e24dd09f544e2f8',
  'lengjiang-as-main': 'd8ebff622c67142a1a21c890c4da69c1a760a3c79a115be8197f7450dea04959', 'lengjiang-strict-as-main': '2e09a15f011c53134f9df8147eeed99aa0ff8073b81fea5ca1b351534feb61d5'
};
const SEEDED = {
  qidong: [{ mode: 'qidong' }, 3000], 'qidong-must-pao': [{ mode: 'qidong', mustHuDiscard: true, paoAuto: false }, 3000], 'qidong-single-nofang': [{ mode: 'qidong', multiHu: false, mingPao: false }, 3000],
  // 冷江 with the two numbers of 放炮不胡罚 taken out again is main's 冷江 (on main: huangPenalty 0 by default, no passPenalty at all, so main ignores that option;
  // 一炮多响 on and 打明跑 off, which were 冷江's defaults then; openingBu off: the dealer did not draw)
  'lengjiang-as-main': [{ mode: 'lengjiang', passPenalty: 0, huangPenalty: 0, multiHu: true, lastTileHuOnly: false, flipPassFree: false, openingBu: false, mingPao: false }, 600], 'lengjiang-strict-as-main': [{ mode: 'lengjiang', passPenalty: 0, mustHuDiscard: true, mingPao: true, huangPenalty: 10, multiHu: true, lastTileHuOnly: false, flipPassFree: false, openingBu: false }, 600]
};
async function games(opts, rounds, seed) {
  const rnd = kit.seeded(seed), H = crypto.createHash('sha256');
  let g; const st = { rounds: 0, wins: 0, paoWins: 0, huang: 0, passedDiscard: 0, passedBySeat0: 0, fined: 0, finedRounds: 0, lastCardFree: 0, below0: 0 };
  await kit.withRandom(kit.noRandom('Math.random was called: the game and the computers take their numbers from rnd'), async () => {
    const io = {
      askHu: async (p, h, c) => { H.update('?hu' + p + ',' + h.hu + ',' + c); const yes = rnd() > 0.15;
        if (!yes && g.cur && g.cur.src === 'discard') { st.passedDiscard++; if (p === 0) st.passedBySeat0++; if (g.deck.length === 1) st.lastCardFree++; } return yes; },
      askPeng: async (p, c) => { H.update('?peng' + p + ',' + c); return rnd() > 0.15; },
      askPao: async (p, c, kind) => { H.update('?pao' + p + ',' + c + kind); return rnd() > 0.3; },
      askChi: async (p, c, plans) => E.AI.chi(g.players[p], c, plans), askDiscard: async (p, o) => E.AI.discard(g.players[p], o, rnd),
      event: async (type, d) => { if (type === 'penalty') st.fined++; H.update(type + JSON.stringify(d)); }
    };
    g = new E.Game(io, Object.assign({ rng: rnd }, opts));
    for (let i = 0; i < rounds; i++) {
      const r = await g.playRound(); st.rounds++;
      if (r.type === 'win') { st.wins++; if (r.src === 'discard') st.paoWins++; } else st.huang++;
      if (r.fines) st.finedRounds++;
      if (g.players.some((p) => p.score < 0)) st.below0++;
      H.update(JSON.stringify(r) + JSON.stringify(g.players.map((p) => [p.score, p.total])) + g.dealer);
      if (g.matchOver()) { H.update(JSON.stringify(g.settleMatch())); g.newMatch(); }
    }
  });
  return Object.assign(st, { hash: H.digest('hex') });
}
// node test/lj-penalty.js [size]: size is the share of these rounds to play (default 1; test/quick.js passes 0.1). A seeded game's first rounds are the same whatever
// the count, so each size has hashes of its own: MAIN_QUICK was taken by PRINT=1 node test/lj-penalty.js 0.1 on an engine that passed MAIN, and pins the start of the same games.
// A deliberate change of these games takes both again (PRINT=1 node test/lj-penalty.js and PRINT=1 node test/lj-penalty.js 0.1).
const MAIN_QUICK = {
  qidong: 'ba99e105aaed8dc067456ce71ff5912f8c8adb9d5316ca28138f29418acc3057', 'qidong-must-pao': '19860f84750818373c547fb937f5ad651028886b383c440036ddd33a7ff146ea', 'qidong-single-nofang': '27264583fc95cbc2f00172f6e54b3010378d5a7e25e6c4df16aecbd92d6d18c9',
  'lengjiang-as-main': '2d1a72821a3d2a1d7e75387fd7786ea421b0ab020d13f008768273d9c56a7158', 'lengjiang-strict-as-main': 'a7f3bccc6b39f6d6cff5640cf0c25707dc78530bd618ed03f57807c2a0313999'
};
const SIZE = process.argv[2] == null ? 1 : +process.argv[2], WANT = { 1: MAIN, 0.1: MAIN_QUICK }[SIZE];
async function sameAsMain() {
  if (!WANT) { eq('size ' + process.argv[2] + ': there are hashes for the sizes 1 and 0.1 only', false, true); return; }
  for (const name of Object.keys(SEEDED)) {
    const opts = SEEDED[name][0], R = Math.round(SEEDED[name][1] * SIZE), x = await games(opts, R, 20261230);
    if (process.env.PRINT) { console.log("  '" + name + "': '" + x.hash + "',", JSON.stringify(x)); continue; }
    eq(name + ', ' + R + ' seeded rounds: questions, events, results and scores hash as on main', x.hash, WANT[name]);
    eq(name + ': no penalty anywhere', [x.fined, x.finedRounds], [0, 0]);
    // the comparison saw what 放炮不胡罚 is about: wins on discards that were declined, by the person's seat too (and, where the round can be drawn, drawn rounds)
    // (full size only: a tenth of the rounds pins the same games, but is too short to be sure to meet every situation; npm test checks that they came up)
    if (SIZE === 1) eq(name + ': declined wins on a discard came up, at seat 0 too' + (opts.mustHuDiscard ? ' (none: 放炮必胡)' : ''), [x.passedDiscard > 5, x.passedBySeat0 > 0], opts.mustHuDiscard ? [false, false] : [true, true]);
  }
  if (process.env.PRINT) return;
  // 冷江 as it is played now is not main's game: the same seed, penalties on. The fines counted here by the rule (a declined discard, not at the 底牌) are the ones the engine made.
  const now = await games({ mode: 'lengjiang' }, Math.round(600 * SIZE), 20261230);
  eq('冷江 as it is played now, ' + Math.round(600 * SIZE) + ' seeded rounds: another game than on main, with penalties and drawn rounds in it', [now.hash !== WANT['lengjiang-as-main'], SIZE < 1 || now.fined > 5, SIZE < 1 || now.huang > 0], [true, true, true]);
  eq('冷江 as it is played now: one penalty for every declined win on a discard that was not at the 底牌', now.fined, now.passedDiscard - now.lastCardFree);
}

(async () => {
  if (!process.env.PRINT) await positions();
  if (!process.env.POSITIONS_ONLY) await sameAsMain();      // POSITIONS_ONLY=1: part 1 alone (a second or so)
  if (process.env.PRINT) return;
  process.exit(done({ name: 'lj-penalty' }));
})();
