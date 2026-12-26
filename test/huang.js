// 黄牌 while a seat is owed cards (补张) and the deck is empty, on hand-built positions. Every expected value below is written out by hand, none is read from the engine:
//   * A seat whose cards are short of its size after a 提 or 跑 (a second 提 or 跑 makes its size one larger) draws from the deck at once (补张, event 'buzhang').
//     With the deck empty there is nothing to draw: the round ends as a drawn round (黄牌), right there, and nobody plays on.
//   * That drawn round is an ordinary one: result { type: 'huang', pays }, an event 'huang' with the same result, the dealer stays the dealer,
//     祁东 pays only 未听罚符 (section 3; in these positions one dealt hand is waiting), 冷江 takes huangPenalty (10 by default; 0 when the game says 0) from the dealer and gives it to nobody.
// The positions:
//   1. 起手补张 (playRound): a non-dealer is dealt two sets of four. Each becomes a 提 and the seat is owed one card. The deck is cut to nothing right after the deal
//      (the 'deal' event), which no real deal can do (23 cards are left in 祁东, 19 in 冷江): this is the only way to reach the empty deck there.
//      Control: the same deal with its deck left alone gives the 补张.
//   2. During the round (turns, react, after): a seat that is already one card short of its size takes a 提 (祁东, its own flip onto three in hand) or a 跑
//      (冷江, three in hand and another seat discards the fourth), so it is owed a card after the meld, and the deck is empty.
//      A seat cannot be short in a real round (every 提 and 跑 adds a card and, from the second on, one to the size): the position is made up, to reach the check.
//      Control: the same position with one card left in the deck: the 补张 takes it, the next seat finds the deck empty, and the round is a drawn round the usual way,
//      with the same result.
//   4. The last card of the deck in 冷江 (lastTileHuOnly): it can be won on and nothing else. No 偎, 提, 跑, 碰, 吃, no discard after it; every seat that can win on it is asked,
//      also when the flipper would have to 偎 it, and when nobody wins it falls in front of the flipper and the round is drawn. 祁东 plays it like any other card.
// Usage: node test/huang.js. ENGINE=<path> runs it against another engine.js (to try the checks on a broken copy). Exits 1 on any failure.
'use strict';
const kit = require('./kit.js'), E = kit.E;
const tl = kit.cards;
const { eq, done } = kit.check();
const STOP = new Error('stop');

// a deal for kit.stackedDeck: seats[i] is seat i's hand (deal cards each), handed out one card per seat per pass as playRound does, then the dealer's shown card
function dealOrder(seats, shown) {
  const h = seats.map(tl), n = h[0].length, out = [];
  for (const x of h) if (x.length !== n) throw new Error('dealOrder: hands of different sizes');
  for (let k = 0; k < n; k++) for (let i = 0; i < h.length; i++) out.push(h[i][k]);
  return out.concat(tl(shown));
}
// an io that records every question (none is expected in these positions: no seat can win, claim or choose) and every event
function recIo(o) {
  o = o || {};
  const io = { asked: [], events: [] };
  for (const q of ['askHu', 'askPeng', 'askPao', 'askChi']) io[q] = async (p, ...a) => { io.asked.push([q, p]); return q === 'askChi' ? null : q === 'askHu' && !!o.hu && o.hu(p); };
  io.askDiscard = async (p, opts) => { io.asked.push(['askDiscard', p]); return o.discard != null && opts.indexOf(o.discard) >= 0 ? o.discard : opts[0]; };
  io.event = async (type, d) => { io.events.push([type, d]); if (o.event) await o.event(type, d, io); };
  return io;
}
const ev = (io) => io.events.map(([t, d]) => (t === 'huang' ? [t, d.pays] : t === 'meld' ? [t, d.p, d.kind, d.c] : t === 'deal' ? [t, d.dealer, d.shown] : [t, d.p, d.c]));
const [YI, ER, SAN, WU] = tl('一二三五');

// ---- 1. 起手补张 ----
// 祁东 (4 seats of 14): seat 1 is dealt 一 x4 and 二 x4; the dealer is seat 0. Nobody else has four of a card, three 提, five 坎, or a winning hand.
const QD_DEAL = dealOrder(['三四六七八十壹贰肆伍柒玖三四', '一一一一二二二二五九叁陆捌拾', '五六七八十壹贰肆伍柒玖叁陆捌', '九十壹贰肆伍柒玖叁陆捌拾三四'], '六');
// 冷江 (3 seats of 20): seat 1 is dealt 一 x4 and 二 x4; the dealer is seat 0
const LJ_DEAL = dealOrder(['三四五六七八九十壹贰叁肆伍陆柒捌玖拾三四', '一一一一二二二二五六七八九十壹贰叁肆伍陆', '三四五六七八九十柒捌玖拾壹贰叁肆伍陆柒捌'], '玖');
async function opening(name, opts, order, scores, keepDeck, want) {
  const io = recIo({ event: async (t, d, io) => { if (t === 'deal' && !keepDeck) g.deck.length = 0; if (t === 'buzhang' && keepDeck) throw STOP; } });
  const g = new E.Game(io, Object.assign({ seed: 1 }, opts));
  g.dealer = 0; scores.forEach((s, i) => { g.players[i].score = s; });
  g.rng = kit.stackedDeck(order);
  let res = null;
  try { res = await g.playRound(); } catch (e) { if (e !== STOP) throw e; }
  eq(name + ': no question was asked', io.asked, []);
  eq(name + ': seat 1 has 提 一 and 提 二 and 12 cards in hand', [g.players[1].melds.map((m) => [m.kind, m.t]), g.players[1].hand.reduce((a, b) => a + b, 0)], [[['ti', YI], ['ti', ER]], (g.deal - 8) + (keepDeck ? 1 : 0)]);
  if (keepDeck) { eq(name + ' (control, the deck as dealt): events up to the 补张', ev(io), [['deal', 0, order[order.length - 1]], ['meld', 1, 'ti', YI], ['meld', 1, 'ti', ER], ['buzhang', 1, undefined]]); return; }
  eq(name + ': result', res, want.ting ? { type: 'huang', pays: want.pays, ting: want.ting } : { type: 'huang', pays: want.pays });
  eq(name + ': events: the deal, the two 提, the drawn round; no 补张, no flip, no discard', ev(io), [['deal', 0, order[order.length - 1]], ['meld', 1, 'ti', YI], ['meld', 1, 'ti', ER], ['huang', want.pays]]);
  eq(name + ': scores, the dealer stays, the round is counted, nothing on the table', [g.players.map((p) => p.score), g.dealer, g.round, g.cur], [want.scores, 0, 1, null]);
}

// ---- 2. during the round ----
// a game whose seats are set up by hand (the fields playRound gives a seat, then seats[i]: { hand, melds: [[kind, card]], score })
function table(opts, dealer, seats, deck) {
  const io = recIo({ discard: opts.discard, hu: opts.hu });
  const g = new E.Game(io, Object.assign({ seed: 1 }, opts.game));
  g.dealer = dealer; g.round = 1; g.deck = tl(deck);
  g.players.forEach((pl, i) => {
    const s = seats[i] || {};
    pl.hand = kit.hand(s.hand || ''); pl.discards = []; pl.noChi = new Set(); pl.noPeng = new Set(); pl.passedHu = 0; pl.dead = false; pl.mingpao = false; pl.played = 0; pl.score = s.score || 0;
    pl.melds = []; for (const [kind, ch] of s.melds || []) { const t = tl(ch)[0]; g.addMeld(i, kind, t, Array(kind === 'ti' || kind === 'pao' ? 4 : 3).fill(t)); }
  });
  return { g, io };
}
const size = (pl) => pl.hand.reduce((a, b) => a + b, 0) + pl.melds.reduce((a, m) => a + m.cards.length, 0);

// 祁东: seat 1 has 提 壹 on the table and 三三三 + six odd cards in hand: 13 cards, one short of 14. It flips 三 (the last card): 提 三, now two 提 and a size of 15, 14 cards.
const QD_MID = { 1: { hand: '三三三一五九贰陆拾', melds: [['ti', '壹']] } };
// 冷江: seat 2 has 提 壹 and 五五五 + twelve odd cards: 19 cards, one short of 20. Seat 0 discards 五 (seat 1 cannot use it): 跑 五, two sets of four, size 21, 20 cards.
const LJ_MID = { 0: { hand: '五一九陆拾', score: 20 }, 1: { hand: '一二八九十壹贰叁捌玖拾陆', score: 7 }, 2: { hand: '五五五一二七八九十贰叁柒捌玖拾', melds: [['ti', '壹']], score: 3 } };
async function midRound(name, mode, game, deck, want) {
  const qd = mode === 'qidong';
  const { g, io } = qd ? table({ game: Object.assign({ mode }, game) }, 2, QD_MID, deck) : table({ game: Object.assign({ mode }, game), discard: WU }, 1, LJ_MID, deck);
  const P = qd ? 1 : 2, before = size(g.players[P]), spare = deck.length - (qd ? 1 : 0) > 0;   // spare: a card is left for the 补张
  eq(name + ': the seat is one card short before', [before, g.players[P].melds.length], [qd ? 13 : 19, 1]);
  const res = await g.turns(qd ? { type: 'draw', p: 1 } : { type: 'discard', p: 0 });
  eq(name + ': questions', io.asked, qd ? [] : [['askDiscard', 0]]);
  eq(name + ': result', res, { type: 'huang', pays: want.pays });
  const head = qd ? [['flip', 1, SAN], ['meld', 1, 'ti', SAN]] : [['discard', 0, WU], ['meld', 2, 'pao', WU]];
  eq(name + ': events', ev(io), head.concat(spare ? [['buzhang', P, undefined]] : []).concat([['huang', want.pays]]));
  eq(name + ': the seat after the meld: two sets of four, ' + (spare ? 'the 补张 card in hand' : 'still one card short'), [g.players[P].melds.map((m) => m.kind), size(g.players[P])],
    [['ti', qd ? 'ti' : 'pao'], (qd ? 15 : 21) - (spare ? 0 : 1)]);
  eq(name + ': scores, the dealer stays, the deck is empty, nothing on the table', [g.players.map((p) => p.score), g.dealer, g.deck.length, g.cur], [want.scores, qd ? 2 : 1, 0, null]);
}

// ---- 3. 未听罚符 (祁东, 囤 × 番) ----
// A drawn round costs every seat that is not waiting 1 分 for each seat that is. The hands (14 cards, 祁东's waiting size), each checked by hand:
//   WAIT  壹贰叁 一二三 四五六 七八九 + 十 拾: 9 胡息, waits on 十 (大小三搭 十十拾) or 拾 (十拾拾); 起胡 is 6, so it is waiting
//   NONE  odd cards that make no set at all: not waiting
//   LOW   二三四 五六七 八九十 十拾拾 + 一 壹: 一 or 壹 completes it (一一壹 / 一壹壹) with 0 胡息, under 起胡: not waiting
// Waiting also when the win would be ruled out by 过胡 (passedHu); not waiting as a 死手, nor with a card too many (a seat that owes a discard).
const WAIT = '壹贰叁一二三四五六七八九十拾', NONE = '一三五七九壹叁伍柒玖二四六八', LOW = '二三四五六七八九十十拾拾一壹';
async function weiting(name, mode, seats, want, setup) {
  const { g, io } = table({ game: { mode } }, 0, seats.map((h, i) => ({ hand: h, score: 10 * i })), '');
  if (setup) setup(g);
  const res = await g.huang(), base = seats.map((_, i) => 10 * i);
  const exp = want.ting ? { type: 'huang', pays: want.pays, ting: want.ting } : { type: 'huang', pays: want.pays };
  eq(name + ': result', res, exp);
  eq(name + ': the event says the same', io.events.map(([t, d]) => [t, d]), [['huang', exp]]);
  eq(name + ': scores, the dealer stays', [g.players.map((p) => p.score), g.dealer], [base.map((v, i) => v + want.pays[i]), 0]);
}
async function weitingAll() {
  await weiting('未听罚符: seat 1 waits, three do not', 'qidong', [NONE, WAIT, NONE, NONE], { pays: [-1, 3, -1, -1], ting: [false, true, false, false] });
  await weiting('未听罚符: seats 1 and 2 wait', 'qidong', [NONE, WAIT, WAIT, NONE], { pays: [-2, 2, 2, -2], ting: [false, true, true, false] });
  await weiting('未听罚符: three wait, the dealer does not', 'qidong', [NONE, WAIT, WAIT, WAIT], { pays: [-3, 1, 1, 1], ting: [false, true, true, true] });
  await weiting('未听罚符: everybody waits, nothing moves', 'qidong', [WAIT, WAIT, WAIT, WAIT], { pays: [0, 0, 0, 0] });
  await weiting('未听罚符: nobody waits, nothing moves', 'qidong', [NONE, NONE, NONE, NONE], { pays: [0, 0, 0, 0] });
  await weiting('未听罚符: a hand that completes under 起胡 is not waiting', 'qidong', [NONE, WAIT, LOW, NONE], { pays: [-1, 3, -1, -1], ting: [false, true, false, false] });
  await weiting('未听罚符: a win ruled out by 过胡 still counts as waiting', 'qidong', [NONE, WAIT, WAIT, NONE], { pays: [-2, 2, 2, -2], ting: [false, true, true, false] }, (g) => { g.players[2].passedHu = 20; });
  await weiting('未听罚符: a 死手 is not waiting', 'qidong', [NONE, WAIT, WAIT, NONE], { pays: [-1, 3, -1, -1], ting: [false, true, false, false] }, (g) => { g.players[2].dead = true; });
  await weiting('未听罚符: a seat with a card too many is not waiting', 'qidong', [NONE, WAIT, WAIT + '肆', NONE], { pays: [-1, 3, -1, -1], ting: [false, true, false, false] });
  await weiting('未听罚符: 祁东 without 放炮 still has it', 'qidong', [NONE, WAIT, NONE, NONE], { pays: [-1, 3, -1, -1], ting: [false, true, false, false] }, (g) => { g.huDiscard = false; });
  // 冷江 has no 未听罚符: only the dealer's huangPenalty (20-card hands there; a waiting 冷江 seat changes nothing either way)
  await weiting('冷江: no 未听罚符, only the dealer pays its 10', 'lengjiang', ['', '', ''], { pays: [-10, 0, 0] });
}

// ---- 4. the last card of the deck ----
// WIN3 wins 三 with 15 胡息 (一二三 3 + 壹贰叁 6 + 贰柒拾 6); PAIR3 has two 三 (its own flip would be a 偎), KAN3 three (a 跑 or 提), CHI3 can 吃 it; none of the three wins on it
const WIN3 = '一二壹贰叁贰柒拾四五六七八九肆伍陆伍陆柒', PAIR3 = '三三一八八九九十十壹壹玖玖拾肆肆伍伍陆陆', KAN3 = '三三三一八八九九十十壹壹玖玖肆肆伍伍陆陆', CHI3 = '一二五八八九九十十壹壹玖玖拾肆肆伍伍陆陆', NO3 = '一八八九九十十壹壹玖玖拾拾肆肆伍伍陆陆柒';
async function lastCard() {
  // seat 0 is the dealer, seat 1 flips 三; deck: what is under it
  const go = async (seats, o) => {
    o = o || {};
    const { g, io } = table({ game: Object.assign({ mode: 'lengjiang' }, o.game), hu: o.hu }, 0, seats.map((hand) => ({ hand })), (o.deck || '') + '三'); g.nFlips = 5;
    const res = await g.turns({ type: 'draw', p: 1 });
    return { g, asked: io.asked.map(([q, p]) => q + p), ev: ev(io).map((e) => (e[0] === 'win' ? ['win', res.winner] : e)), res };
  };
  const DRAWN = [['flip', 1, SAN], ['drop', 1, SAN], ['huang', [-10, 0, 0]]];
  let r = await go([NO3, PAIR3, NO3]);
  eq('冷江 last card, the flipper holds a pair of it: no 偎, it falls, 黄牌, the dealer pays 10', [r.asked, r.ev, r.g.players[1].melds.length, r.g.players[1].discards, r.g.dealer], [[], DRAWN, 0, [SAN], 0]);
  r = await go([NO3, KAN3, NO3]); eq('冷江 last card, the flipper holds three of it: no 提', [r.asked, r.ev], [[], DRAWN]);
  r = await go([NO3, NO3, KAN3]); eq('冷江 last card, the next seat holds three of it: no 跑', [r.asked, r.ev], [[], DRAWN]);
  r = await go([NO3, NO3, KAN3], { game: { paoAuto: false } }); eq('冷江 last card, 跑牌自己决定: 跑 is not asked either', [r.asked, r.ev], [[], DRAWN]);
  r = await go([NO3, NO3, PAIR3]); eq('冷江 last card, another seat holds a pair of it: 碰 is not asked', [r.asked, r.ev], [[], DRAWN]);
  r = await go([NO3, CHI3, CHI3]); eq('冷江 last card, the flipper and the next seat could 吃 it: neither is asked', [r.asked, r.ev], [[], DRAWN]);
  r = await go([NO3, PAIR3, WIN3], { hu: () => true });
  eq('冷江 last card, the flipper holds a pair of it and seat 2 can win: seat 2 is asked and wins, 海底胡 15 × 2', [r.asked, r.ev, r.res.unit, r.res.mingtang.names.map((n) => n.id), r.res.pays], [['askHu2'], [['flip', 1, SAN], ['win', 2]], 30, ['haidi'], [0, 0, 30]]);
  r = await go([WIN3, NO3, WIN3]); eq('冷江 last card, two seats can win and say no: both asked, from the flipper on, no fine, 黄牌', [r.asked, r.ev, r.res], [['askHu2', 'askHu0'], DRAWN, { type: 'huang', pays: [-10, 0, 0] }]);
  // controls: one card more in the deck, the switch off, and 祁东: the card is taken as ever
  r = await go([NO3, PAIR3, WIN3], { deck: '七', hu: () => true, game: { huDiscard: false } }); eq('冷江, one card left after it: the flipper 偎s, nobody else is asked about it', [r.asked.filter((a) => a[0] !== 'a' || a === 'askHu2'), r.ev.slice(0, 2)], [[], [['flip', 1, SAN], ['meld', 1, 'wei', SAN]]]);
  r = await go([NO3, PAIR3, WIN3], { hu: () => true, game: { lastTileHuOnly: false, huDiscard: false } }); eq('冷江 with lastTileHuOnly false: the flipper 偎s the last card and plays on', r.ev.slice(0, 3).map((e) => e[0]), ['flip', 'meld', 'discard']);
  { const { g, io } = table({ game: { mode: 'qidong' } }, 0, [{ hand: NONE }, { hand: '三三一八九十壹玖拾肆伍陆柒捌' }, { hand: NONE }, { hand: NONE }], '三'); g.nFlips = 5; await g.turns({ type: 'draw', p: 1 });
    eq('祁东: the last card is 偎\'d and a card is discarded after it', ev(io).slice(0, 3).map((e) => e[0]), ['flip', 'meld', 'discard']); }
}

(async () => {
  await weitingAll();
  await lastCard();
  // 未听罚符 there: seat 2's dealt hand 五六七 八十 壹贰叁 肆伍陆 柒捌玖 is waiting on 九 (八九十; 壹贰叁 alone is 6 胡息, 起胡), the dealer
  // still owes its first discard (15 cards) and seat 1 is a card short, so neither of them is, nor is seat 3: three seats pay seat 2 1 each
  await opening('祁东 起手补张, deck empty', { mode: 'qidong' }, QD_DEAL, [5, 0, 0, 0], false, { pays: [-1, -1, 3, -1], scores: [4, -1, 3, -1], ting: [false, false, true, false] });
  await opening('祁东 起手补张', { mode: 'qidong' }, QD_DEAL, [0, 0, 0, 0], true);
  await opening('冷江 起手补张, deck empty', { mode: 'lengjiang' }, LJ_DEAL, [12, 0, 4], false, { pays: [-10, 0, 0], scores: [2, 0, 4] });
  await opening('冷江 起手补张, deck empty, huangPenalty 0', { mode: 'lengjiang', huangPenalty: 0 }, LJ_DEAL, [12, 0, 4], false, { pays: [0, 0, 0], scores: [12, 0, 4] });
  await opening('冷江 起手补张', { mode: 'lengjiang' }, LJ_DEAL, [0, 0, 0], true);

  // deck '三': the flip takes it; deck '七三': the flip takes 三, the 补张 takes 七 (cards come off the end of the deck)
  await midRound('祁东 提 then 补张, deck empty', 'qidong', {}, '三', { pays: [0, 0, 0, 0], scores: [0, 0, 0, 0] });
  await midRound('祁东 提 then 补张, one card left (control: 黄牌 at the next flip)', 'qidong', {}, '七三', { pays: [0, 0, 0, 0], scores: [0, 0, 0, 0] });
  await midRound('冷江 跑 then 补张, deck empty', 'lengjiang', {}, '', { pays: [0, -10, 0], scores: [20, -3, 3] });
  await midRound('冷江 跑 then 补张, deck empty, huangPenalty 0', 'lengjiang', { huangPenalty: 0 }, '', { pays: [0, 0, 0], scores: [20, 7, 3] });
  await midRound('冷江 跑 then 补张, one card left (control: 黄牌 at the next flip)', 'lengjiang', {}, '七', { pays: [0, -10, 0], scores: [20, -3, 3] });
  done({ name: 'huang' });
})().catch((e) => { console.error(e); process.exit(1); });
