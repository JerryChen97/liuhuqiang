// 两立直 (祁东, 2 番) on hand-built positions. Every expected value below is written out by hand, none is read from the engine:
//   * A seat has it when it was waiting at its first discard (a seat that has not discarded yet: when it is waiting now; a hand dealt waiting counts), has not 吃'd or
//     碰'd, its wait (the cards that complete the hand with enough 胡息, 过胡 or not) has stayed the same since, and it wins. The page's own seat also needs 立直
//     said in time and kept: the game asks io.lz2(p); a game without io.lz2 (the computers, every test) counts every seat.
//   * Not on an opening win (3 提 / 5 坎), not in 冷江 (放炮罚 has its own 名堂), and it stacks with the other 名堂.
// The engine keeps it per seat as lzWait (the wait as a bit mask of cards, -1 when out of reach) and lzOpen (no discard and no 吃 / 碰 yet); both are saved.
// The hand used throughout, 14 cards (祁东's waiting size): 壹贰叁 一二三 四五六 七八九 + 十 拾, 9 胡息, waiting on 十 and on 拾 (bits 9 and 19).
// test/flow.js works 两立直 out again over whole random rounds.
// Usage: node test/lianglizhi.js. ENGINE=<path> runs it against another engine.js. Exits 1 on any failure.
'use strict';
const kit = require('./kit.js'), E = kit.E;
const tl = kit.cards;
const { eq, done } = kit.check();
const WAIT = '壹贰叁一二三四五六七八九十拾', W_MASK = (1 << 9) | (1 << 19), [SHI] = tl('十'), [WU] = tl('五');

// seats[i]: { hand, melds: [[kind, card]], played, lzWait, lzOpen }; the dealer is seat 0; deck: the cards left, the last one comes first
function table(opts, seats, deck, ans) {
  ans = ans || {};
  const io = { asked: [], events: [] };
  io.askHu = async (p) => { io.asked.push(['askHu', p]); return true; };
  io.askPeng = async (p) => { io.asked.push(['askPeng', p]); return !!ans.peng; };
  io.askPao = async () => true;
  io.askChi = async (p) => { io.asked.push(['askChi', p]); return null; };
  io.askDiscard = async (p, o) => { io.asked.push(['askDiscard', p]); const want = (ans.discard || {})[p]; return want != null && o.indexOf(want) >= 0 ? want : o[0]; };
  io.event = async (t, d) => { io.events.push([t, d]); };
  if (ans.lz2) io.lz2 = ans.lz2;
  const g = new E.Game(io, Object.assign({ mode: 'qidong', seed: 1, xingBonus: 0 }, opts));
  g.dealer = 0; g.round = 1; g.deck = tl(deck || ''); g.nDiscards = 5; g.nFlips = 5;      // well past the first card of the round: no 地胡
  g.players.forEach((pl, i) => {
    const s = seats[i] || {};
    pl.hand = kit.hand(s.hand || ''); pl.discards = []; pl.noChi = new Set(); pl.noPeng = new Set(); pl.passedHu = 0; pl.dead = false; pl.mingpao = false; pl.score = 0;
    pl.played = s.played || 0; pl.lzWait = s.lzWait == null ? -1 : s.lzWait; pl.lzOpen = s.lzOpen == null ? true : s.lzOpen;
    pl.melds = []; for (const [kind, ch] of s.melds || []) { const t = tl(ch)[0]; g.addMeld(i, kind, t, Array(kind === 'ti' || kind === 'pao' ? 4 : 3).fill(t)); }
  });
  return { g, io };
}
const names = (r) => (r && r.qd ? r.qd.names.map((n) => n.name) : null);

(async () => {
  // ---- the wait as the engine takes it ----
  { const { g } = table({}, [{}, { hand: WAIT }]);
    eq('waitMask of the hand: 十 and 拾', g.waitMask(1), W_MASK);
    eq('waitMask of a hand not at its waiting size (one card too many): null', (g.players[1].hand[WU]++, g.waitMask(1)), null); }
  { const { g } = table({}, [{}, { hand: WAIT }]);
    g.lzTrack(1); eq('a hand dealt waiting, nothing discarded yet: the wait is taken, still open', [g.players[1].lzWait, g.players[1].lzOpen], [W_MASK, true]); }
  { const { g } = table({}, [{}, { hand: '一三五七九壹叁伍柒玖二四六八' }]);
    g.lzTrack(1); eq('a hand dealt not waiting: nothing taken, still open', [g.players[1].lzWait, g.players[1].lzOpen], [-1, true]); }
  { const { g } = table({}, [{}, { hand: WAIT, lzWait: 1 << 3, lzOpen: false }]);
    g.lzTrack(1); eq('after the first discard the wait changed (it was on 四): out of reach', [g.players[1].lzWait, g.players[1].lzOpen], [-1, false]); }
  { const { g } = table({}, [{}, { hand: WAIT, lzWait: W_MASK, lzOpen: false }]);
    g.lzTrack(1); eq('after the first discard the wait is the same: kept', [g.players[1].lzWait, g.players[1].lzOpen], [W_MASK, false]); }

  // ---- the first discard: seat 1 holds the waiting hand and 五 more (15 cards: it owes a card); it plays 五, nobody wants it, then the deck is empty (黄牌) ----
  { const { g, io } = table({}, [{ hand: '' }, { hand: WAIT + '五' }, {}, {}], '', { discard: { 1: WU } });
    const r = await g.turns({ type: 'discard', p: 1 });
    eq('the first discard: the wait after it is taken and the seat is closed', [r.type, g.players[1].played, g.players[1].lzWait, g.players[1].lzOpen], ['huang', 1, W_MASK, false]);
    eq('the first discard: questions', io.asked, [['askDiscard', 1]]); }
  { const { g } = table({}, [{ hand: '' }, { hand: '一三五七九壹叁伍柒玖二四六八五' }, {}, {}], '', { discard: { 1: WU } });
    await g.turns({ type: 'discard', p: 1 });
    eq('a first discard that leaves the hand not waiting: out of reach for the round', [g.players[1].lzWait, g.players[1].lzOpen], [-1, false]); }

  // ---- the win: seat 2 owes a card and discards 十, seat 1 wins on it ----
  // 9 胡息 + 十: 一二三 (3) 壹贰叁 (6) ... the hand 十十拾 is a 大小三搭 (0): 9 胡息, 2 囤. Reds 二 七 十 十 贰: no red 名堂, not all big nor all small, a discard: no 自摸.
  const winOn = async (name, s1, ans, want) => {
    const { g } = table({}, [{ hand: '' }, Object.assign({ hand: WAIT }, s1), { hand: '十' + '一三五七九壹叁伍柒玖二四六八' }, {}], '', Object.assign({ discard: { 2: SHI } }, ans));
    const r = await g.turns({ type: 'discard', p: 2 });
    eq(name, [r.type, r.winner, names(r), r.unit, r.pays], want);
  };
  await winOn('waiting since before its first discard, wins on 十: 两立直 2 番, 2 囤 x 2, the discarder pays three shares', { lzWait: W_MASK, lzOpen: true }, {},
    ['win', 1, ['两立直'], 4, [0, 12, -12, 0]]);
  await winOn('the same after its first discard (closed, the wait kept)', { lzWait: W_MASK, lzOpen: false, played: 1 }, {}, ['win', 1, ['两立直'], 4, [0, 12, -12, 0]]);
  await winOn('the wait was not kept (out of reach): no 名堂, 1 番', { lzWait: -1, lzOpen: false, played: 1 }, {}, ['win', 1, [], 2, [0, 6, -6, 0]]);
  await winOn('a seat the page plays without 立直 said in time (io.lz2 says no)', { lzWait: W_MASK, lzOpen: false, played: 1 }, { lz2: (p) => p !== 1 }, ['win', 1, [], 2, [0, 6, -6, 0]]);
  await winOn('the page says yes for that seat', { lzWait: W_MASK, lzOpen: false, played: 1 }, { lz2: () => true }, ['win', 1, ['两立直'], 4, [0, 12, -12, 0]]);
  // 冷江 is scored by 放炮罚: no 两立直 whatever the wait (its 名堂 are another set; the hand there is 20 cards, so the seat is set up as waiting by hand)
  { const { g } = table({ mode: 'lengjiang' }, [{}, { hand: WAIT, lzWait: W_MASK }]);
    const qd = E.qidongScore({ hu: 9, groups: [{ cards: tl('壹贰叁一二三四五六七八九十十拾') }] }, { src: 'discard', lz2: true });
    eq('[QD.lianglizhi] qidongScore with lz2: the 名堂 is 两立直, 2 番', [qd.names.map((n) => [n.id, n.fan]), qd.fan], [[['lianglizhi', 2]], 2]);
    const di = E.qidongScore({ hu: 9, groups: [{ cards: tl('壹贰叁一二三四五六七八九十十拾') }] }, { src: 'discard', lz2: true, di: true });
    eq('qidongScore with lz2 on 地胡: only 地胡 (it already pays for being ready that early)', di.names.map((n) => n.id), ['di']);
    eq('a 冷江 game: the win names no 两立直 (scored by 放炮罚)', g.scorer === E.SCORERS.fangpao, true); }

  // ---- the dealer dealt two 提 owes no first card: like a seat that has not discarded yet, its wait is the one it has now ----
  // A whole round (playRound on a stacked deck). The dealer, seat 0, is dealt 一 x4 二 x4 壹贰叁 四五 十 and shows 六: 15 cards, two 提, so its waiting size is 15 and
  // it plays no first card; it waits on 十 alone (the pair). Seat 1 flips 十 first and the dealer wins on it (the only yes to 胡).
  // 胡息: 提一 9, 提二 9, 壹贰叁 6, 四五六 0, 十十 pair: 24, 7 囤. Reds 二 x4 贰 十 x2: 7, no red 名堂; not 天胡 (a card was flipped), not 地胡 (the dealer),
  // not 自摸 (seat 1's flip). 两立直 2 番: 14 a share, every other seat pays one.
  { const deal = ['一一一一二二二二壹贰叁四五十', '三四七八壹肆伍柒玖叁陆捌拾九', '三五七八贰肆伍柒玖叁陆捌拾九', '三六七九贰肆伍柒陆捌拾玖壹四'].map(tl);
    const order = []; for (let k = 0; k < 14; k++) for (const h of deal) order.push(h[k]);
    order.push(...tl('六十'));
    const io = { askHu: async (p) => p === 0, askPeng: async () => false, askPao: async () => true, askChi: async () => null, askDiscard: async (p, o) => o[0], event: async () => {} };
    const g = new E.Game(io, { mode: 'qidong', seed: 1, xingBonus: 0 });
    g.dealer = 0; g.rng = kit.stackedDeck(order);
    const r = await g.playRound();
    eq('the dealer dealt two 提 and waiting, no card played, wins on a flip: 两立直, 7 囤 x 2, every seat pays a share',
      [r.type, r.winner, r.src, r.h && r.h.hu, names(r), r.unit, r.pays], ['win', 0, 'flip', 24, ['两立直'], 14, [42, -14, -14, -14]]); }

  // ---- 碰 ends it: seat 1, 两立直 still in reach, holds 五五; seat 2 discards 五, seat 1 碰s it (askPeng yes) and then owes a card ----
  { const hand = '壹贰叁一二三四六七八九十拾五五';      // made up: one card over the size, only to put a pair of 五 beside the wait (it cannot win on 五)
    const { g } = table({}, [{ hand: '' }, { hand, lzWait: 1 << 4, lzOpen: true }, { hand: '五' + '一三七九壹叁伍柒玖二' }, {}], '', { peng: true, discard: { 2: WU } });
    let stop = null; const ask0 = g.io.askDiscard; g.io.askDiscard = async (p, o) => { if (p !== 1) return ask0(p, o); stop = p; throw new Error('stop'); };
    try { await g.turns({ type: 'discard', p: 2 }); } catch (e) { if (e.message !== 'stop') throw e; }
    eq('a 碰: out of reach for the round, and the seat owes a card', [g.players[1].melds.map((m) => m.kind), g.players[1].lzWait, g.players[1].lzOpen, stop], [['peng'], -1, false, 1]); }

  // ---- saves: both fields are saved and checked; a save from before 两立直 loads with it out of reach ----
  { // a seeded round of computers, stopped where the dealer is asked for its first card (a point a game can be saved at); seat 1's fields are then set by hand
    let data = null; const STOP = new Error('stop'), g = new E.Game({ askHu: async () => true, askPeng: async () => true, askPao: async () => true, askChi: async () => null,
      askDiscard: async (p) => { data = g.save({ type: 'discard', p }); throw STOP; } }, { mode: 'qidong', seed: 7 });
    try { await g.playRound(); } catch (e) { if (e !== STOP) throw e; }
    Object.assign(data.players[1], { lzWait: W_MASK, lzOpen: false }); Object.assign(data.players[0], { lzWait: -1, lzOpen: true });
    const back = E.Game.load({}, data);
    eq('save and load: lzWait and lzOpen come back', [back.players[1].lzWait, back.players[1].lzOpen, back.players[0].lzWait, back.players[0].lzOpen], [W_MASK, false, -1, true]);
    const old = JSON.parse(JSON.stringify(data)); for (const pl of old.players) { delete pl.lzWait; delete pl.lzOpen; }
    const ob = E.Game.load({}, old);
    eq('a save without them: out of reach for that round', [ob.players[1].lzWait, ob.players[1].lzOpen], [-1, false]);
    for (const [what, v] of [['lzWait 0', { lzWait: 0 }], ['lzWait a string', { lzWait: '512' }], ['lzWait past 20 bits', { lzWait: 1 << 20 }], ['lzOpen a number', { lzOpen: 1 }]]) {
      const bad = JSON.parse(JSON.stringify(data)); Object.assign(bad.players[1], v);
      let threw = false; try { E.Game.load({}, bad); } catch (e) { threw = true; }
      eq('a save with ' + what + ' is refused', threw, true);
    }
  }
  process.exit(done({ name: 'lianglizhi' }));
})().catch((e) => { console.error(e); process.exit(1); });
