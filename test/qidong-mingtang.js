// 祁东六胡抢 名堂 and 囤 × 番. Every expected value is written out here by hand from the rule table:
//   天胡 5, 地胡 5, 黑胡 5, 大红 5, 一点红 3, 全大 3 (every card of the hand big), 全小 3 (every card small), 碰碰胡 3 (only triplets and fours besides one pair), 自摸 2; the 番 add up; no 名堂 = 1 番;
//   囤 = floor((胡息 - 3) / 3); one share = (囤 + cards matching the 醒 card) × 番; the discarder pays three shares, otherwise each other player pays one.
//   地胡: a seat that is not the dealer wins on the first card that comes out in the round (the dealer's first discard; when the dealer has two 提 and
//   discards nothing, the first card flipped from the deck), and only on that card; 天胡 and 地胡 do not stack 自摸.
// Three kinds of check: 1. the scoring function on hand-built hands; 2. Game.win, the real payment path, on a table set up by hand;
// 3. whole rounds played from a stacked deck (the shuffle is steered, nothing else is touched), which is where 天胡, 地胡 and the
// opening 3 提 / 5 坎 are decided by what really happened. The last part pins that 冷江 (放炮罚) scores exactly as before.
// Usage: node test/qidong-mingtang.js. Exits 1 on any failure.
'use strict';
const E = require('../engine.js');
const kit = require('./kit.js');
const { eq, done } = kit.check();
// card index: 0-9 = 一..十, 10-19 = 壹..拾; 二 七 十 (1, 6, 9) and 贰 柒 拾 (11, 16, 19) are the red ones
// (壹 comes second among the black cards, so that every hand made below has both big and small cards: no 全大 or 全小 unless a check builds one)
const REDS = [1, 1, 1, 6, 6, 6, 9, 9, 9, 11, 11, 11, 16, 16, 16], BLACKS = [0, 10, 0, 2, 3, 4, 5, 7, 8, 12, 13, 14, 15, 17, 18];
// a 15-card hand with exactly `reds` red cards and the 胡息 given (the scoring reads only the cards and the 胡息, so the groups are just threes)
const hand = (reds, hu) => {
  const cards = REDS.slice(0, reds).concat(BLACKS.slice(0, 15 - reds)), groups = [];
  for (let i = 0; i < 15; i += 3) groups.push({ kind: 'seq', cards: cards.slice(i, i + 3), hu: 0 });
  return { groups, hu, card: cards[14] };
};
const names = (q) => q.names.map((n) => n.name + n.fan);

// ---- 1. the scoring function
const sc = (reds, hu, ctx) => E.qidongScore(hand(reds, hu), Object.assign({ src: 'flip' }, ctx || {}));
// 囤: 6 to 8 胡 is 1, every 3 胡 more is 1 more
for (const [hu, tun] of [[6, 1], [7, 1], [8, 1], [9, 2], [10, 2], [11, 2], [12, 3], [14, 3], [15, 4], [27, 8], [30, 9]]) eq(hu + ' 胡 = ' + tun + ' 囤', sc(2, hu).tun, tun);
eq('no 名堂: 1 番, one share = the 囤', [sc(2, 9).names, sc(2, 9).fan, sc(2, 9).unit], [[], 1, 2]);
// red-card boundaries: 0 黑胡, 1 一点红, 2 to 9 nothing, 10 and more 大红
eq('[QD.hei] 0 red cards: 黑胡 5', names(sc(0, 6)), ['黑胡5']);
eq('[QD.yidianhong] 1 red card: 一点红 3', names(sc(1, 6)), ['一点红3']);
eq('2 red cards: nothing', names(sc(2, 6)), []);
eq('9 red cards: nothing', names(sc(9, 6)), []);
eq('[QD.dahong] 10 red cards: 大红 5', names(sc(10, 6)), ['大红5']);
eq('13 red cards: still 大红 5, nothing more', names(sc(13, 6)), ['大红5']);
eq('the red cards are counted: reds', [0, 1, 2, 9, 10].map((n) => sc(n, 6).reds), [0, 1, 2, 9, 10]);
eq('黑胡 one share: 6 胡 = 1 × 5', sc(0, 6).unit, 5);
// 全大 / 全小: every card of the hand (the 将 and what lies on the table too, all of h.groups) big, or every card small; 3 番 each, added to the rest
const only = (cards, hu) => { const groups = []; for (let i = 0; i < cards.length; i += 3) groups.push({ kind: cards.length - i === 2 ? 'pair' : 'seq', cards: cards.slice(i, i + 3), hu: 0 }); return { groups, hu, card: cards[cards.length - 1] }; };
const qs = (cards, hu, ctx) => E.qidongScore(only(cards, hu), Object.assign({ src: 'flip' }, ctx || {}));
const BIG15 = [10, 11, 12, 13, 14, 15, 15, 16, 17, 18, 18, 18, 19, 19, 19], SMALL15 = BIG15.map((t) => t - 10);
eq('[QD.quanda] 全大: 15 big cards, 5 of them red (贰 柒 拾拾拾): 全大 3 alone', [names(qs(BIG15, 9)), qs(BIG15, 9).unit], [['全大3'], 6]);
eq('[QD.quanxiao] 全小: the same 15 cards small: 全小 3 alone', [names(qs(SMALL15, 9)), qs(SMALL15, 9).unit], [['全小3'], 6]);
eq('one small card among 14 big (the 将 一一 counts too: here the pair is the small one) is no 全大', names(qs(BIG15.slice(0, 13).concat([0, 0]), 9)), []);
eq('one big card among 14 small is no 全小', names(qs(SMALL15.slice(0, 14).concat([19]), 9)), []);
const BLACKBIG = [10, 12, 13, 13, 14, 14, 14, 17, 17, 17, 17, 18, 18, 18, 18], BLACKSMALL = BLACKBIG.map((t) => t - 10);
eq('全大 and 黑胡 add up: 9 胡 = 2 × (5 + 3)', [names(qs(BLACKBIG, 9)), qs(BLACKBIG, 9).unit], [['黑胡5', '全大3'], 16]);
eq('全小, 黑胡 and 自摸 add up: 12 胡 = 3 × (5 + 3 + 2)', [names(qs(BLACKSMALL, 12, { src: 'self' })), qs(BLACKSMALL, 12, { src: 'self' }).unit], [['黑胡5', '全小3', '自摸2'], 30]);
const ONEREDBIG = [10, 11, 12, 13, 13, 14, 14, 14, 17, 17, 17, 17, 18, 18, 18];
eq('全大 and 一点红 add up: 6 胡 = 1 × (3 + 3)', [names(qs(ONEREDBIG, 6)), qs(ONEREDBIG, 6).unit], [['一点红3', '全大3'], 6]);
const REDBIG = [11, 11, 11, 16, 16, 16, 19, 19, 19, 11, 16, 19, 10, 12, 13];
eq('全大 and 大红 add up (12 big red cards): 9 胡 = 2 × (5 + 3)', [names(qs(REDBIG, 9)), qs(REDBIG, 9).unit], [['大红5', '全大3'], 16]);
eq('天胡, 全小, no 自摸 on top: 9 胡 = 2 × (5 + 3)', [names(qs(SMALL15, 9, { src: 'self', tian: true })), qs(SMALL15, 9, { src: 'self', tian: true }).unit], [['天胡5', '全小3'], 16]);
eq('地胡 and 全大: 6 胡 = 1 × (5 + 3)', [names(qs(BIG15, 6, { src: 'discard', di: true })), qs(BIG15, 6, { src: 'discard', di: true }).unit], [['地胡5', '全大3'], 8]);
// 碰碰胡: nothing but 坎 / 碰 / 偎 / 提 / 跑, and at most one pair
const G = (kind, t, n) => ({ kind, cards: Array(n).fill(t), hu: 0 });
const pp = (groups, hu) => E.qidongScore({ groups, hu, card: groups[groups.length - 1].cards[0] }, { src: 'flip' });
const isPP = (q) => names(q).filter((n) => n === '碰碰胡3');   // these hands may be 黑胡 too: only 碰碰胡 is looked at
const TRIP = [G('pao', 5, 4), G('pao', 16, 4), G('peng', 19, 3), G('pair', 8, 2), G('peng', 10, 3)];
eq('[QD.pengpeng] 碰碰胡: 跑, 跑, 碰, 将, 碰: 18 胡 = 5 囤 × 3', [names(pp(TRIP, 18)), pp(TRIP, 18).unit], [['碰碰胡3'], 15]);
eq('碰碰胡: 坎, 偎, 提, 碰, 坎', isPP(pp([G('kan', 2, 3), G('wei', 3, 3), G('ti', 14, 4), G('peng', 17, 3), G('pair', 0, 2)], 18)), ['碰碰胡3']);
eq('碰碰胡: five triplets, no pair', isPP(pp([G('kan', 2, 3), G('kan', 3, 3), G('peng', 14, 3), G('peng', 17, 3), G('wei', 0, 3)], 12)), ['碰碰胡3']);
for (const kind of ['seq', 'jiao', 'chi', 'loose']) eq('one ' + kind + ' group: no 碰碰胡', isPP(pp([G('kan', 2, 3), { kind, cards: [2, 3, 4], hu: 0 }, G('peng', 14, 3), G('peng', 17, 3), G('wei', 15, 3)], 12)), []);
eq('two pairs: no 碰碰胡', isPP(pp([G('ti', 2, 4), G('ti', 3, 4), G('ti', 14, 4), G('pair', 17, 2), G('pair', 15, 2)], 30)), []);
// the same through the real decomposition (checkHu on a hand and its exposed melds, openingHu on a dealt hand)
const counts = (o) => { const h = Array(20).fill(0); for (const k in o) h[k] = o[k]; return h; };
const won = (hand, melds, c) => { const h = E.checkHu({ hand: counts(hand), melds }, c, 'discard'); return h && isPP(E.qidongScore(h, { src: 'discard' })); };
eq('a discard completes a 碰 beside an exposed 碰: 碰碰胡', won({ 0: 3, 3: 3, 14: 3, 17: 2 }, [{ kind: 'peng', t: 12, cards: [12, 12, 12], hu: 3 }], 17), ['碰碰胡3']);
eq('the same with an exposed 一句话 instead: no 碰碰胡', won({ 0: 3, 3: 3, 14: 3, 17: 2 }, [{ kind: 'seq', t: 2, cards: [2, 3, 4], hu: 0 }], 17), []);
eq('opening 3 提 with a pair left: 碰碰胡', isPP(E.qidongScore(E.openingHu({ hand: counts({ 0: 4, 3: 4, 14: 4, 17: 2 }) }), { tian: true })), ['碰碰胡3']);
eq('opening 3 提 with two single cards left: no 碰碰胡', isPP(E.qidongScore(E.openingHu({ hand: counts({ 0: 4, 3: 4, 14: 4, 17: 1, 12: 1 }) }), { tian: true })), []);
eq('一点红 one share: 6 胡 = 1 × 3', sc(1, 6).unit, 3);
eq('大红 one share: 9 胡 = 2 × 5', sc(10, 9).unit, 10);
// the worked examples of the spec, as one share
eq('[QD.zimo] 9 胡, 自摸: 2 × 2 = 4', [names(sc(2, 9, { src: 'self' })), sc(2, 9, { src: 'self' }).unit], [['自摸2'], 4]);
eq('12 胡, 黑胡, 自摸: 3 × (5 + 2) = 21', [names(sc(0, 12, { src: 'self' })), sc(0, 12, { src: 'self' }).fan, sc(0, 12, { src: 'self' }).unit], [['黑胡5', '自摸2'], 7, 21]);
eq('9 胡, 一点红, 放炮, 2 醒: (2 + 2) × 3 = 12', [sc(1, 9, { src: 'discard', xing: 2 }).xingTun, sc(1, 9, { src: 'discard', xing: 2 }).unit], [2, 12]);
eq('15 胡, 大红, 1 醒: (4 + 1) × 5 = 25', sc(10, 15, { xing: 1 }).unit, 25);
eq('[QD.tian] 天胡 9 胡 黑胡: 2 × (5 + 5) = 20, 自摸 is not added', [names(sc(0, 9, { src: 'self', tian: true })), sc(0, 9, { src: 'self', tian: true }).unit], [['天胡5', '黑胡5'], 20]);
eq('[QD.di] 地胡 on the own flip, 6 胡: 1 × 5 = 5, 自摸 is not added', [names(sc(2, 6, { src: 'self', di: true })), sc(2, 6, { src: 'self', di: true }).unit], [['地胡5'], 5]);
eq('地胡 on a discard, 6 胡, 一点红: 1 × (5 + 3) = 8', [names(sc(1, 6, { src: 'discard', di: true })), sc(1, 6, { src: 'discard', di: true }).unit], [['地胡5', '一点红3'], 8]);
eq('天胡 of a player who is not the dealer (opening 3 提) is 天胡 alone, not 地胡 as well', names(sc(2, 27, { src: 'self', tian: true, di: true })), ['天胡5']);
eq('the 醒 is added before the 番: (1 + 3) × 5, not 1 × 5 + 3', sc(0, 6, { xing: 3 }).unit, 20);
eq('xingBonus is 囤 per 醒 card: 2 醒 at 2 each on 9 胡 = 2 + 4', sc(2, 9, { xing: 2, xingBonus: 2 }).unit, 6);
eq('no cap: 30 胡, 天胡 + 黑胡, 4 醒 = (9 + 4) × 10', sc(0, 30, { src: 'self', tian: true, xing: 4 }).unit, 130);

// ---- 2. Game.win: who pays what. The table is set by hand: the dealer, how many cards have come out in the round, and the next card of the deck (the 醒).
// Seat 0 is the dealer. out: the cards out so far, the winning one included (default 3; 1: the winning card is the round's first; 0: nothing is out yet, an
// opening win); a winning card that was discarded is the round's only discard, every other card out was flipped. xing: the card the 醒 turns up.
// Returns the result and every seat's change of score.
async function win(o) {
  const g = new E.Game({}, Object.assign({ mode: 'qidong' }, o.opts || {}));
  g.dealer = 0; g.deck = [o.xing == null ? 19 : o.xing];
  const out = o.out == null ? 3 : o.out; g.nDiscards = o.src === 'discard' && out ? 1 : 0; g.nFlips = out - g.nDiscards;
  g.players.forEach((p, i) => { p.score = 100 * i; });
  const r = await g.win(o.w, o.h, o.src, o.from, o.extra);
  return { r, delta: g.players.map((p, i) => p.score - 100 * i), g };
}
const sum = (a) => a.reduce((x, y) => x + y, 0);
// stacked deck: playRound shuffles with the game's rng (g.rng), so the shuffle is steered to leave the deck in the order wanted; Math.random is not touched.
// hands: one list of cards per seat (null = filled from what is left, two seats at a time so that nobody gets three of a card);
// shown: the dealer's extra card; next: the cards the deck gives out after that, in order.
function stack(g, hands, shown, next) {
  const N = g.n, left = Array(20).fill(4), take = (t) => { if (--left[t] < 0) throw new Error('more than four of card ' + t); return t; };
  hands = hands.map((h) => (h ? h.map(take) : null)); take(shown); next.forEach(take);
  const pool = []; for (let t = 0; t < 20; t++) for (let k = 0; k < left[t]; k++) pool.push(t);
  const open = hands.map((h, i) => (h ? -1 : i)).filter((i) => i >= 0); let k = 0;
  for (const i of open) hands[i] = [];
  while (open.some((i) => hands[i].length < g.deal)) { const i = open[k++ % open.length]; if (hands[i].length < g.deal) hands[i].push(pool.shift()); }
  const seq = [];
  for (let c = 0; c < g.deal; c++) for (let i = 0; i < N; i++) seq.push(hands[i][c]);
  seq.push(shown, ...next, ...pool);
  g.rng = kit.stackedDeck(seq);
  return () => {};
}
// plays one round from a stacked deck. script: hu(p, h, c) -> bool (default yes), peng(p, c) -> bool (default no), discard(p, opts) -> card (default the first).
async function play(o) {
  const log = [], s = o.script || {};
  const io = {
    askHu: async (p, h, c) => { const yes = s.hu ? s.hu(p, h, c) : true; log.push(['hu', p, c, h.opening || '', yes]); return yes; },
    askPeng: async (p, c) => (s.peng ? s.peng(p, c) : false), askPao: async () => true, askChi: async () => null,
    askDiscard: async (p, opts) => { const t = s.discard ? s.discard(p, opts, g) : opts[0]; log.push(['discard', p, t]); return t; },
    event: async () => {}
  };
  const g = new E.Game(io, Object.assign({ mode: 'qidong' }, o.opts || {}));
  g.dealer = 0; g.players.forEach((p, i) => { p.score = 100 * i; });
  const undo = stack(g, o.hands, o.shown, o.next || []);
  let r; try { r = await g.playRound(); } finally { undo(); }
  return { r, delta: g.players.map((p, i) => p.score - 100 * i), g, log };
}
// a dealer's hand that wins nothing and holds none of 一 三 四 (0 2 3), and seats nobody else's cards depend on
const JUNK = [4, 7, 8, 10, 12, 14, 17, 18, 13, 5, 15, 19, 16, 11];

(async () => {
  let x;
  // -- the worked examples through Game.win
  x = await win({ w: 1, h: hand(2, 6), src: 'flip', from: 2 });
  eq('6 胡, no 名堂, flipped by another player: one share 1, each of the three pays 1, the winner +3', [x.r.unit, x.delta], [1, [-1, 3, -1, -1]]);
  eq('the result carries the 囤, the 醒 囤, the 名堂, the 番 and one share', x.r.qd, { hu: 6, tun: 1, xingTun: 0, reds: 2, names: [], fan: 1, unit: 1 });
  eq('a 囤 × 番 win has no 放炮罚 名堂 on it', x.r.mingtang, null);
  for (const [hu, tun] of [[8, 1], [9, 2], [11, 2], [12, 3]]) { x = await win({ w: 1, h: hand(2, hu), src: 'flip', from: 2 }); eq(hu + ' 胡, flipped by another player: each pays ' + tun, x.delta, [-tun, 3 * tun, -tun, -tun]); }
  x = await win({ w: 1, h: hand(2, 9), src: 'discard', from: 3 });
  eq('9 胡, 放炮, no 名堂: 2 × 1, the discarder pays 6, the winner +6, the other two 0', [x.r.unit, x.delta], [2, [0, 6, 0, -6]]);
  x = await win({ w: 1, h: hand(2, 9), src: 'self', from: 1 });
  eq('9 胡, 自摸: 2 × 2 = 4, each of the three pays 4', [x.r.unit, x.delta, names(x.r.qd)], [4, [-4, 12, -4, -4], ['自摸2']]);
  x = await win({ w: 2, h: hand(0, 12), src: 'self', from: 2 });
  eq('12 胡, 黑胡, 自摸: 3 × 7 = 21, each of the three pays 21', [x.r.unit, x.delta, x.r.qd.fan], [21, [-21, -21, 63, -21], 7]);
  x = await win({ w: 1, h: hand(1, 9), src: 'discard', from: 0, xing: 0 }); // 一 lies twice in the hand
  eq('9 胡, 一点红, 放炮, 2 醒: (2 + 2) × 3 = 12, the discarder pays 36', [x.r.xing.count, x.r.qd.tun, x.r.qd.xingTun, x.r.unit, x.delta], [2, 2, 2, 12, [-36, 36, 0, 0]]);
  x = await win({ w: 3, h: hand(10, 15), src: 'flip', from: 1, xing: 11 }); // 贰 lies once in the hand
  eq('15 胡, 大红, flipped by another player, 1 醒: (4 + 1) × 5 = 25', [x.r.xing.count, x.r.unit, x.delta], [1, 25, [-25, -25, -25, 75]]);
  x = await win({ w: 0, h: hand(0, 9), src: 'self', from: 0, extra: { tian: true }, out: 0 });
  eq('the dealer wins the opening hand, 9 胡, 黑胡: 2 × (5 + 5) = 20, each pays 20, no 自摸 on top', [x.r.unit, x.delta, names(x.r.qd)], [20, [60, -20, -20, -20], ['天胡5', '黑胡5']]);
  x = await win({ w: 1, h: hand(2, 6), src: 'self', from: 1, out: 1 });
  eq('地胡: seat 1 wins on its own flip of the round\'s first card (the dealer had nothing to discard), 6 胡: 1 × 5 = 5, no 自摸 on top', [x.r.unit, x.delta, names(x.r.qd)], [5, [-5, 15, -5, -5], ['地胡5']]);
  x = await win({ w: 2, h: hand(1, 6), src: 'discard', from: 0, out: 1 });
  eq('地胡: seat 2 wins on the dealer\'s first discard, 6 胡, 一点红: 1 × (5 + 3) = 8, the discarder pays 24', [x.r.unit, x.delta, names(x.r.qd)], [8, [-24, 0, 24, 0], ['地胡5', '一点红3']]);
  x = await win({ w: 2, h: hand(2, 6), src: 'flip', from: 1, out: 1 });
  eq('地胡 on the round\'s first card, flipped by seat 1: 1 × 5', [x.r.unit, names(x.r.qd)], [5, ['地胡5']]);
  x = await win({ w: 2, h: hand(2, 6), src: 'discard', from: 0, out: 2 });
  eq('the round\'s second card is no 地胡 (here: the dealer\'s first discard after a flip): 1 × 1, the discarder pays 3', [x.r.unit, x.delta, names(x.r.qd)], [1, [-3, 0, 3, 0], []]);
  x = await win({ w: 2, h: hand(2, 6), src: 'self', from: 2, out: 2 });
  eq('no 地胡 on the second card although the winner has discarded nothing yet: 自摸 alone, 1 × 2', [x.r.unit, names(x.r.qd)], [2, ['自摸2']]);
  x = await win({ w: 0, h: hand(2, 6), src: 'flip', from: 1, out: 1 });
  eq('the dealer never has 地胡 (here: on the round\'s first card, flipped by seat 1)', names(x.r.qd), []);
  for (const o of [{ w: 1, h: hand(0, 12), src: 'self', from: 1 }, { w: 1, h: hand(1, 9), src: 'discard', from: 0, xing: 0 }, { w: 3, h: hand(10, 15), src: 'flip', from: 1, xing: 11 }, { w: 2, h: hand(2, 6), src: 'discard', from: 0, out: 1 }]) {
    x = await win(o); eq('the payments of a round add up to 0 (' + o.src + ')', sum(x.delta), 0); eq('pays is what the scores changed by', x.r.pays, x.delta); eq('the winner deals next', x.g.dealer, o.w);
  }
  x = await win({ w: 1, h: hand(2, 9), src: 'flip', from: 2, xing: 0, opts: { xingBonus: 2 } });
  eq('xingBonus 2 (an option; the default stays 1): 2 醒 add 4 囤', [x.r.qd.xingTun, x.r.unit], [4, 6]);
  x = await win({ w: 1, h: hand(2, 9), src: 'flip', from: 2, xing: 0, opts: { xing: false } });
  eq('翻醒 off: no 醒, one share 2', [x.r.xing, x.r.qd.xingTun, x.r.unit], [null, 0, 2]);

  // -- whole rounds from a stacked deck
  // 地胡 on the dealer's first discard. Seat 1: 壹壹壹 (6 胡), 三四五, 叁肆伍, 六七八, 四 六 waiting for 五; 七 is its only red card.
  const DI1 = [10, 10, 10, 2, 3, 4, 12, 13, 14, 5, 6, 7, 3, 5];
  x = await play({ hands: [JUNK, DI1, null, null], shown: 9, next: [18], script: { discard: () => 4 } });
  eq('played out: the dealer discards 五, the round\'s first card; seat 1 wins 6 胡 with one red card: 地胡 5 + 一点红 3, the dealer pays 24',
    [x.r.type, x.r.winner, x.r.src, x.r.h.hu, names(x.r.qd), x.r.unit, x.delta], ['win', 1, 'discard', 6, ['地胡5', '一点红3'], 8, [-24, 24, 0, 0]]);
  // only the first card: seat 1 as above with 贰叁肆 for 叁肆伍 (two red cards); the dealer discards 十 (the first card, nobody takes it), seat 1 flips 五, the second card.
  const DI2 = [10, 10, 10, 2, 3, 4, 11, 12, 13, 5, 6, 7, 3, 5];
  x = await play({ hands: [JUNK, DI2, null, null], shown: 9, next: [4, 18], script: { discard: () => 9, hu: (p) => p === 1 } });
  eq('played out: seat 1 has discarded nothing and wins on its own flip, the round\'s second card, 6 胡: no 地胡; it waits since the deal and has not discarded, so 两立直 2 + 自摸 2, each of the three pays 4',
    [x.r.type, x.r.winner, x.r.src, x.r.h.hu, names(x.r.qd), x.r.unit, x.delta, x.g.nDiscards + x.g.nFlips], ['win', 1, 'self', 6, ['两立直2', '自摸2'], 4, [-4, 12, -4, -4], 2]);
  // the dealer is dealt two 提 (九九九九 捌捌捌捌) and discards nothing: the first card of the round is the one seat 1 flips. TWO_TI wins nothing and holds none of 五.
  const TWO_TI = [8, 8, 8, 8, 17, 17, 17, 17, 0, 1, 14, 15, 18, 19];
  x = await play({ hands: [TWO_TI, DI2, null, null], shown: 16, next: [4, 18], script: { hu: (p) => p === 1 } });
  eq('played out: the dealer has two 提 and discards nothing, seat 1 wins on its own flip of the round\'s first card, 6 胡: 地胡 5, no 自摸 on top, each of the three pays 5',
    [x.r.type, x.r.winner, x.r.src, x.r.h.hu, names(x.r.qd), x.r.unit, x.delta, x.log.filter((l) => l[0] === 'discard').length, x.g.nFlips], ['win', 1, 'self', 6, ['地胡5'], 5, [-5, 15, -5, -5], 0, 1]);
  x = await play({ hands: [TWO_TI, null, DI2, null], shown: 16, next: [4, 18], script: { hu: (p) => p === 2 } });
  eq('played out: the dealer has two 提, seat 2 wins on the round\'s first card, which seat 1 flips: 地胡 5, each of the three pays 5',
    [x.r.type, x.r.winner, x.r.src, x.r.from, names(x.r.qd), x.r.unit, x.delta], ['win', 2, 'flip', 1, ['地胡5'], 5, [-5, -5, 15, -5]]);
  x = await play({ hands: [TWO_TI, null, DI2, null], shown: 16, next: [0, 4, 18], script: { hu: (p) => p === 2 } });
  eq('played out: the dealer has two 提, nobody takes the 一 seat 1 flips, seat 2 wins on its own flip, the second card: no 地胡; seat 2 waits since the deal, so 两立直 2 + 自摸 2',
    [x.r.type, x.r.winner, x.r.src, names(x.r.qd), x.r.unit, x.delta, x.g.players[1].discards, x.g.nFlips], ['win', 2, 'self', ['两立直2', '自摸2'], 4, [-4, -4, 12, -4], [0], 2]);
  // the dealer wins the first card: 九九九九 捌捌捌捌 (9 + 12) 一二三 (3) 四四 六七 waiting for 五, 24 胡, red cards 二 七
  x = await play({ hands: [[8, 8, 8, 8, 17, 17, 17, 17, 0, 1, 2, 3, 3, 5], null, null, null], shown: 6, next: [4, 18], script: { hu: (p) => p === 0 } });
  // the dealer plays no first card (two 提 leave it at its waiting size) and waits on 五 since the deal: 两立直 2, like any seat that has not discarded yet
  eq('played out: the dealer has two 提 and wins on the round\'s first card, which seat 1 flips: no 地胡 for the dealer; waiting since the deal, 两立直 2: 24 胡 = 7 囤 × 2, each pays 14',
    [x.r.type, x.r.winner, x.r.src, x.r.from, x.r.h.hu, names(x.r.qd), x.r.unit, x.delta], ['win', 0, 'flip', 1, 24, ['两立直2'], 14, [42, -14, -14, -14]]);
  // no 地胡 on a later card either: seat 1 碰 the dealer's 九, discards 捌, and wins on the 五 seat 2 flips. 7 胡 (碰 1 + 壹壹壹 6), red cards 二 and 七.
  const NODI = [8, 8, 17, 10, 10, 10, 1, 2, 3, 5, 6, 7, 3, 5];
  x = await play({ hands: [[4, 7, 8, 12, 14, 18, 13, 15, 19, 16, 11, 0, 0, 9], NODI, null, null], shown: 9, next: [4, 18], script: { discard: (p) => (p === 0 ? 8 : 17), peng: (p, c) => p === 1 && c === 8, hu: (p) => p === 1 } });
  eq('played out: seat 1 has discarded a card (after a 碰) and then wins on seat 2\'s flip, 7 胡: no 地胡, 1 × 1, each of the three pays 1',
    [x.r.type, x.r.winner, x.r.src, x.r.from, x.r.h.hu, names(x.r.qd), x.r.unit, x.delta, x.g.players[1].played], ['win', 1, 'flip', 2, 7, [], 1, [-1, 3, -1, -1], 1]);
  // the dealer wins the opening hand (the path that was there before): 壹壹壹 一一一 三四五 叁肆伍 四五六, 9 胡, all black
  x = await play({ hands: [[10, 10, 10, 0, 0, 0, 2, 3, 4, 12, 13, 14, 3, 4], null, null, null], shown: 5, next: [18] });
  eq('played out: the dealer wins the opening hand, 9 胡, 黑胡: 2 × (5 + 5) = 20, each pays 20',
    [x.r.type, x.r.winner, x.r.h.hu, x.r.h.opening, names(x.r.qd), x.r.unit, x.delta, x.log], ['win', 0, 9, undefined, ['天胡5', '黑胡5'], 20, [60, -20, -20, -20], [['hu', 0, 5, '', true]]]);
  // opening 3 提 of a seat that is not the dealer: 一一一一 三三三三 四四四四 二 七 = 27 胡 = 8 囤; the 醒 turns up 二 (one of them in the hand)
  const TI3 = [0, 0, 0, 0, 2, 2, 2, 2, 3, 3, 3, 3, 1, 6];
  x = await play({ hands: [JUNK, null, TI3, null], shown: 9, next: [1] });
  eq('played out: 3 提 dealt to seat 2 win at once: 天胡 5 番 and 全小 3 (the 14 cards are all small), 27 胡 = 8 囤, 1 醒: (8 + 1) × 8 = 72, each of the three pays 72',
    [x.r.type, x.r.winner, x.r.src, x.r.h.opening, x.r.h.hu, x.r.qd.tun, x.r.xing.count, names(x.r.qd), x.r.unit, x.delta], ['win', 2, 'self', '3ti', 27, 8, 1, ['天胡5', '全小3'], 72, [-72, -72, 216, -72]]);
  eq('3 提: the player is asked once, with no card, before anything is discarded', x.log, [['hu', 2, null, '3ti', true]]);
  eq('3 提: the hand in the result is the whole hand as dealt (14 cards), the three 提 counted at 9 each', [sum(x.r.h.groups.map((g) => g.cards.length)), x.r.h.groups.filter((g) => g.kind === 'ti').map((g) => g.hu)], [14, [9, 9, 9]]);
  // the dealer's own 3 提 that is not a formed hand
  x = await play({ hands: [TI3, null, null, null], shown: 17, next: [18] });
  eq('played out: 3 提 dealt to the dealer (15 cards, not a formed hand): 天胡, 8 × 5 = 40, each pays 40', [x.r.type, x.r.winner, x.r.h.opening, names(x.r.qd), x.r.unit, x.delta], ['win', 0, '3ti', ['天胡5'], 40, [120, -40, -40, -40]]);
  // from the dealer on, the first seat wins: seats 1 and 3 both hold 3 提
  x = await play({ hands: [JUNK, [0, 0, 0, 0, 2, 2, 2, 2, 3, 3, 3, 3, 1, 6], null, [7, 7, 7, 7, 8, 8, 8, 8, 10, 10, 10, 10, 1, 6]].map((h, i) => (i === 0 ? [4, 12, 14, 18, 13, 5, 15, 19, 16, 11, 17, 17, 9, 9] : h)), shown: 9, next: [18] });
  eq('two seats with 3 提: the one that comes first after the dealer wins', [x.r.winner, x.r.h.opening], [1, '3ti']);
  // the dealer's opening hand is a win and the dealer says no: the dealer is not asked a second time, the seat with 3 提 still is
  x = await play({ hands: [[10, 10, 10, 5, 5, 5, 12, 13, 14, 13, 14, 15, 4, 4], null, TI3, null], shown: 4, next: [18], script: { hu: (p) => p === 2 } });
  eq('the dealer declines an opening win, seat 2 holds 3 提: one question each, seat 2 wins as 天胡 (and 全小)', [x.log, x.r.winner, names(x.r.qd)], [[['hu', 0, 4, '', false], ['hu', 2, null, '3ti', true]], 2, ['天胡5', '全小3']]);
  // 5 坎 can only be the dealer's 15 cards, and those are a formed hand anyway: the old opening-hand path takes it, as 天胡
  x = await play({ hands: [[0, 0, 0, 2, 2, 2, 3, 3, 3, 4, 4, 4, 7, 7], null, null, null], shown: 7, next: [18] });
  eq('played out: 5 坎 dealt to the dealer (all small cards): 天胡 5 + 黑胡 5 + 全小 3 + 碰碰胡 3 on 15 胡 = 4 囤 × 16', [x.r.type, x.r.winner, x.r.h.hu, names(x.r.qd), x.r.unit, x.delta], ['win', 0, 15, ['天胡5', '黑胡5', '全小3', '碰碰胡3'], 64, [192, -64, -64, -64]]);
  eq('openingHu: 5 坎 in a hand', (E.openingHu({ hand: [3, 0, 3, 3, 3, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }) || {}).opening, '5kan');
  eq('openingHu: 4 坎 and a 提 is neither', E.openingHu({ hand: [3, 0, 3, 3, 3, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }), null);
  eq('openingHu: 2 提 and 2 坎 is neither', E.openingHu({ hand: [4, 0, 4, 3, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }), null);
  eq('openingHu: 3 提, big ones count 12', E.openingHu({ hand: [4, 0, 4, 0, 0, 0, 0, 0, 0, 0, 4, 0, 1, 1, 0, 0, 0, 0, 0, 0] }).hu, 30);
  // saying no: the round goes on, and the no leaves no 过胡 value
  let passed = null;
  x = await play({ hands: [JUNK, null, TI3, null], shown: 9, next: [18], script: { hu: () => false, discard: (p, opts, g) => { if (passed === null) passed = g.players[2].passedHu; return opts[0]; } } });
  eq('3 提 declined: asked once, the round is played on, and seat 2 has no 过胡 value from it', [x.log.filter((l) => l[0] === 'hu' && l[3]).length, x.log.some((l) => l[0] === 'discard'), passed], [1, true, 0]);

  // ---- 4. 冷江 (放炮罚) is what it was. The numbers are the ones test/mingtang.js has had all along, worked out again here.
  const G = (kind, cards, hu) => ({ kind, cards, hu: hu || 0 });
  const lj = (groups, hu, ctx) => { const r = E.mingtang({ groups, hu, card: groups[0].cards[0] }, Object.assign({ src: 'discard', deckLeft: 5 }, ctx || {}), 200); return [r.names.map((n) => n.name + ':' + n.kind), r.x]; };
  const BLACK = [G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('kan', [17, 17, 17], 6), G('seq', [2, 3, 4]), G('pair', [8, 8])];
  eq('冷江 乌胡 = 100 (not 黑胡, not 5 番)', lj(BLACK, 18), [['乌胡:hundred'], 100]);
  eq('冷江 红胡 (10 red cards) ×2 (not 大红)', lj([G('kan', [1, 1, 1], 3), G('kan', [6, 6, 6], 3), G('kan', [9, 9, 9], 3), G('seq', [0, 1, 2]), G('seq', [2, 3, 4]), G('pair', [7, 7])], 22), [['红胡:x2'], 44]);
  eq('冷江 十三红 = 100', lj([G('kan', [1, 1, 1], 3), G('kan', [6, 6, 6], 3), G('kan', [9, 9, 9], 3), G('pao', [11, 11, 11, 11], 9), G('seq', [2, 3, 4]), G('pair', [7, 7])], 36), [['十三红:hundred'], 100]);
  eq('冷江 一点珠 ×2 (the name stays 一点珠)', lj([G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('seq', [4, 5, 6]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('seq', [13, 14, 15]), G('pair', [8, 8])], 17), [['一点珠:x2'], 34]);
  const B3 = [G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('seq', [3, 4, 5]), G('kan', [17, 17, 17], 6)];
  eq('冷江 一块匾 · 海底胡 · 自摸: 17 × 2 × 2 × 2', lj([G('kan', [1, 1, 1], 3)].concat(B3), 17, { src: 'self', deckLeft: 0 }), [['一块匾:x2', '海底胡:x2', '自摸:x2'], 136]);
  eq('冷江 天胡 = 100, 地胡 = 100, the cap is 200', [lj([G('kan', [1, 1, 1], 3), G('kan', [16, 16, 16], 6)].concat(B3.slice(0, 5)), 17, { src: 'self', tian: true })[1], lj([G('kan', [1, 1, 1], 3), G('kan', [16, 16, 16], 6)].concat(B3.slice(0, 5)), 17, { di: true })[1], lj(BLACK, 20, { src: 'self', deckLeft: 0 })[1]], [100, 100, 200]);
  // the payment path of a 冷江 game: the winner gains, only the discarder loses, no 囤 × 番 result on it
  const ljWin = async (h, src, from) => { const g = new E.Game({}, { mode: 'lengjiang' }); g.dealer = 0; g.nDiscards = 5; g.deck = [19, 19]; g.players.forEach((p) => { p.played = 0; }); const r = await g.win(1, h, src, from); return [r.unit, r.pays, r.qd, r.xing, g.deck.length]; };
  eq('冷江 win on a discard, 乌胡: +100 / -100, nothing else, no 醒, no 囤 × 番 (and no 地胡: the winner has discarded nothing, but five cards are out already)', await ljWin({ groups: BLACK, hu: 18, card: 0 }, 'discard', 2), [100, [0, 100, -100], null, null, 2]);
  eq('冷江 自摸 17 胡 with 4 red cards: 34 for the winner, nobody pays', await ljWin({ groups: [G('kan', [1, 1, 1], 3), G('seq', [5, 6, 7])].concat(B3.slice(0, 5)), hu: 17, card: 1 }, 'self', 1), [34, [0, 34, 0], null, null, 2]);
  // 3 提 dealt in 冷江 is not a win: nobody is asked about it and the round goes on
  x = await play({ opts: { mode: 'lengjiang' }, hands: [[4, 7, 8, 10, 12, 14, 17, 18, 13, 5, 15, 19, 16, 11, 4, 7, 8, 10, 12, 14], [0, 0, 0, 0, 2, 2, 2, 2, 3, 3, 3, 3, 1, 6, 9, 11, 16, 19, 5, 15], null], shown: 9, next: [], script: { hu: () => false } });
  eq('冷江: 3 提 as dealt win nothing (no question about them; the round is played on)', [x.log.some((l) => l[0] === 'hu' && l[3]), x.log.some((l) => l[0] === 'discard'), x.r.qd === undefined || x.r.qd === null], [false, true, true]);

  process.exit(done({ name: 'qidong-mingtang' }));
})();
