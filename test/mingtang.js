// Unit checks of the 放炮罚 pieces that 冷江字牌 plays by: each 名堂 on a hand-built winning hand, how they stack, the 200 cap,
// the boundaries of the red-card counts, the 冷江 friend's worked example (RL-24) and the Zhihu one for the match settlement,
// and who pays what. Every expected value is written out here by hand. Exits 1 on any failure.
const E = require('../engine.js');
let bad = 0;
const eq = (name, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) { bad++; console.log('FAIL', name, 'got', a, 'want', b); } };
// card index: 0-9 = 一..十, 10-19 = 壹..拾; 二 七 十 (1, 6, 9) and 贰 柒 拾 (11, 16, 19) are the red ones
const G = (kind, cards, hu) => ({ kind, cards, hu: hu || 0 });
const hand = (groups) => ({ groups, hu: groups.reduce((a, g) => a + g.hu, 0), card: groups[0].cards[0] });
const mt = (h, ctx) => E.mingtang(h, Object.assign({ src: 'discard', deckLeft: 5 }, ctx || {}), 200);
const ids = (r) => r.names.map((n) => n.id).sort();
const pad = (gs, hu) => { const h = hand(gs); h.hu = hu; return h; }; // set the 胡息 directly when the groups do not matter

// one hand per 名堂 (black filler: 一 三 四 五 八 九 are 0 2 3 4 7 8)
const BLACK = () => [G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('kan', [17, 17, 17], 6), G('seq', [2, 3, 4]), G('pair', [8, 8])];
let r = mt(pad(BLACK(), 18));
eq('乌胡', ids(r), ['wuhu']); eq('乌胡 = 100', r.x, 100);
r = mt(pad([G('kan', [1, 1, 1], 3), G('kan', [6, 6, 6], 3), G('kan', [9, 9, 9], 3), G('pao', [11, 11, 11, 11], 9), G('seq', [2, 3, 4]), G('pair', [7, 7])], 36));
eq('十三红 (13 red cards)', ids(r), ['shisanhong']); eq('十三红 = 100', r.x, 100);
r = mt(pad([G('kan', [1, 1, 1], 3), G('kan', [6, 6, 6], 3), G('kan', [9, 9, 9], 3), G('seq', [0, 1, 2]), G('seq', [2, 3, 4]), G('pair', [7, 7])], 22));
eq('红胡 (10 red cards)', ids(r), ['honghu']); eq('红胡 ×2', r.x, 44);
r = mt(pad([G('kan', [1, 1, 1], 3), G('kan', [6, 6, 6], 3), G('kan', [9, 9, 9], 3), G('kan', [11, 11, 11], 6), G('pair', [7, 7])], 22));
eq('12 red cards is still 红胡', ids(r).includes('honghu') && !ids(r).includes('shisanhong'), true);
r = mt(pad([G('kan', [1, 1, 1], 3), G('kan', [6, 6, 6], 3), G('kan', [9, 9, 9], 3), G('kan', [11, 11, 11], 6), G('seq', [16, 17, 18]), G('pair', [7, 7])], 22));
eq('13 red cards (4 red melds + one red card) is 十三红', ids(r).includes('shisanhong'), true);
r = mt(pad([G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('seq', [4, 5, 6]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('seq', [13, 14, 15]), G('pair', [8, 8])], 17));
eq('一点珠 (exactly one red card)', ids(r), ['yidianhong']); eq('一点珠 ×2', r.x, 34);
r = mt(pad([G('seq', [1, 6, 9], 3), G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('seq', [3, 4, 5]), G('pair', [8, 8])], 17));
eq('一块匾 (one all-red 门子)', ids(r), ['yikuaibian']); eq('一块匾 ×2', r.x, 34);
r = mt(pad([G('kan', [1, 1, 1], 3), G('pair', [11, 11]), G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('seq', [13, 14, 15])], 17));
eq('two red 门子 is not 一块匾', ids(r).includes('yikuaibian'), false);
r = mt(pad([G('pair', [1, 1]), G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('seq', [3, 4, 5]), G('kan', [17, 17, 17], 6)], 17));
eq('a red pair alone is not 一块匾 (sources disagree; see README)', ids(r).includes('yikuaibian'), false);
r = mt(pad([G('seq', [0, 1, 2], 3), G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('seq', [3, 4, 5]), G('pair', [8, 8])], 17));
eq('a mixed 门子 (一二三) is 一点珠, not 一块匾', ids(r), ['yidianhong']);
// 一块匾, which 门子 count. The rule as the 冷江 friend put it: "只有一注牌为红色" (RL-24), and he named no kind. So: every red card
// sits in one 门子, that 门子 is red from end to end, and it is not the 将; its kind does not matter (一句话 二七十 / 贰柒拾, 绞牌,
// 坎, 碰, 偎, 提, 跑, and a 吃 of 二七十 all count). One hand per kind, written out by hand: the other groups are black
// (一 三 四 五 八 九 and the big ones: card 0 2 3 4 7 8 and 10 12 13 14 17 18). A hand has 21 cards, one more for every 提 or 跑 after
// the first, and a 将 (a pair) exactly when it has a 提 or 跑.
const B3 = (n) => [G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('seq', [3, 4, 5]), G('kan', [17, 17, 17], 6)].slice(0, n); // n black 门子 of three
const BP = () => G('pair', [8, 8]); // a black 将
const KB = [['一句话 二七十', G('seq', [1, 6, 9], 3), 6], ['一句话 贰柒拾', G('seq', [11, 16, 19], 6), 6], ['绞牌 二二贰', G('jiao', [1, 1, 11]), 6], ['坎 二二二', G('kan', [1, 1, 1], 3), 6],
  ['碰 柒柒柒', G('peng', [6, 6, 6], 1), 6], ['偎 十十十', G('wei', [9, 9, 9], 3), 6], ['吃 二七十', G('chi', [1, 6, 9], 3), 6], ['提 贰贰贰贰', G('ti', [11, 11, 11, 11], 12), 5], ['跑 拾拾拾拾', G('pao', [19, 19, 19, 19], 9), 5]];
for (const [what, g, nBlack] of KB) {
  const four = g.cards.length === 4, groups = [g].concat(four ? [BP()] : [], B3(nBlack));
  eq('the sample hand with ' + what + ' has 21 cards', groups.reduce((a, x) => a + x.cards.length, 0), 21);
  r = mt(pad(groups, 17)); eq('一块匾: the only red 门子 is a ' + what, [ids(r), r.x], [['yikuaibian'], 34]);
}
// what does not count
r = mt(pad([G('pair', [1, 1]), G('ti', [0, 0, 0, 0], 9)].concat(B3(5)), 17));
eq('一块匾: a red 将 is not one (二二 are the only red cards)', [ids(r), r.x], [[], 17]);
r = mt(pad([G('pair', [11, 11]), G('pao', [7, 7, 7, 7], 6)].concat(B3(5)), 17));
eq('一块匾: a red 将 is not one (贰贰 are the only red cards, next to a black 跑)', [ids(r), r.x], [[], 17]);
r = mt(pad([G('kan', [1, 1, 1], 3), G('kan', [16, 16, 16], 6)].concat(B3(5)), 17));
eq('一块匾: two red 门子 are not one (二二二 and 柒柒柒)', [ids(r), r.x], [[], 17]);
r = mt(pad([G('seq', [1, 6, 9], 3), G('jiao', [19, 19, 9])].concat(B3(5)), 17));
eq('一块匾: two red 门子 are not one (二七十 and 十拾拾)', [ids(r), r.x], [[], 17]);
r = mt(pad([G('seq', [0, 1, 2], 3)].concat(B3(6)), 17));
eq('一块匾: a 门子 with a black card in it (一二三: only 二 is red) is no 一块匾, it is 一点珠', [ids(r), r.x], [['yidianhong'], 34]);
r = mt(pad([G('seq', [5, 6, 7])].concat(B3(6)), 17));
eq('一块匾: the red card in the middle of 六七八 is no 一块匾 either', [ids(r), r.x], [['yidianhong'], 34]);
r = mt(pad([G('kan', [1, 1, 1], 3), G('seq', [5, 6, 7])].concat(B3(5)), 17));
eq('一块匾: an all-red 门子 and one more red card in a black 门子 (4 red cards) is not one', [ids(r), r.x], [[], 17]);
r = mt(pad([G('kan', [1, 1, 1], 3), G('pair', [16, 16]), G('ti', [0, 0, 0, 0], 9)].concat(B3(4)), 17));
eq('一块匾: an all-red 门子 and a red 将 (5 red cards) is not one', [ids(r), r.x], [[], 17]);
// it stacks like the others: ×2 for 一块匾, ×2 for 自摸, ×2 for 海底
r = mt(pad([G('kan', [1, 1, 1], 3)].concat(B3(6)), 17), { src: 'self', deckLeft: 0 });
eq('一块匾 · 自摸 · 海底: 17 × 2 × 2 × 2', [ids(r), r.x], [['haidi', 'yikuaibian', 'zimo'], 136]);
r = mt(pad([G('kan', [1, 1, 1], 3), G('kan', [11, 11, 11], 6), G('seq', [2, 3, 4]), G('kan', [0, 0, 0], 3), G('seq', [3, 4, 5]), G('seq', [12, 13, 14]), G('pair', [7, 7])], 30));
eq('三十胡 = 100', ids(r).includes('sanshihu') && r.x >= 100, true);
r = mt(pad([G('kan', [1, 1, 1], 3), G('kan', [11, 11, 11], 6), G('seq', [2, 3, 4]), G('kan', [0, 0, 0], 3), G('seq', [3, 4, 5]), G('seq', [12, 13, 14]), G('pair', [7, 7])], 20));
eq('卡胡 (20 胡) ×2', ids(r).includes('kahu') && r.x === 40, true);
// the 胡息 line must be exact: 21 or 29 胡 is not a 名堂
r = mt(pad([G('kan', [1, 1, 1], 3), G('kan', [11, 11, 11], 6), G('seq', [2, 3, 4]), G('kan', [0, 0, 0], 3), G('seq', [3, 4, 5]), G('seq', [12, 13, 14]), G('pair', [7, 7])], 21));
eq('21 胡 has no 卡胡', ids(r).includes('kahu'), false);

// how the context changes things
const plain = pad([G('kan', [1, 1, 1], 3), G('kan', [11, 11, 11], 6), G('kan', [16, 16, 16], 6), G('seq', [2, 3, 4]), G('seq', [3, 4, 5]), G('seq', [12, 13, 14]), G('pair', [7, 7])], 17);
eq('plain win on a discard has no 名堂 beyond the reds', ids(mt(plain)).filter((x) => x !== 'honghu').length, 0);
eq('自摸 doubles', ids(mt(plain, { src: 'self' })).includes('zimo'), true);
eq('堂出 (another player\'s flip) is not 自摸', ids(mt(plain, { src: 'flip' })).includes('zimo'), false);
eq('海底 on a flip', ids(mt(plain, { src: 'flip', deckLeft: 0 })).includes('haidi'), true);
eq('海底 on an own flip', ids(mt(plain, { src: 'self', deckLeft: 0 })).includes('haidi'), true);
eq('no 海底 on a discard', ids(mt(plain, { src: 'discard', deckLeft: 0 })).includes('haidi'), false);
r = mt(plain, { src: 'self', tian: true, deckLeft: 19 });
eq('天胡 = 100, and no 自摸 on top', [ids(r).includes('tian'), ids(r).includes('zimo'), r.x], [true, false, 100]);
r = mt(plain, { src: 'discard', di: true });
eq('地胡 = 100', [ids(r).includes('di'), r.x], [true, 100]);
// stacking and the cap
r = mt(pad(BLACK(), 18), { src: 'self', deckLeft: 0 });
eq('乌胡 + 自摸 + 海底 is capped at 200', [ids(r), r.x], [['haidi', 'wuhu', 'zimo'], 200]);
r = mt(pad([G('kan', [1, 1, 1], 3), G('kan', [11, 11, 11], 6), G('seq', [2, 3, 4]), G('kan', [0, 0, 0], 3), G('seq', [3, 4, 5]), G('seq', [12, 13, 14]), G('pair', [7, 7])], 20), { src: 'self' });
eq('卡胡 ×2 · 自摸 ×2 = 4 times 20', r.x, 80);

// the engine's own settings
eq('the rule sets are 祁东 and 冷江 only (放炮罚 is a way of scoring, not a third rule set)', Object.keys(E.MODES), ['qidong', 'lengjiang']);
const gl = new E.Game({}, { mode: 'lengjiang' });
eq('冷江 settings', [gl.n, gl.deal, gl.minHu, gl.huDiscard, gl.mustHuDiscard, gl.mingPao, gl.xing, gl.scoring, gl.matchTarget, gl.cap, gl.loss, gl.huangPenalty],
  [3, 20, 15, true, false, false, false, 'fangpao', 100, 200, 100, 0]);
// the three unconfirmed details can be switched per game (the old 娄底放炮罚 was exactly these three on 冷江)
const g3 = new E.Game({}, { mode: 'lengjiang', mustHuDiscard: true, mingPao: true, huangPenalty: 10, xing: true });
eq('冷江 with the three details switched (and xing asked for, which 放炮罚 ignores)', [g3.n, g3.deal, g3.minHu, g3.huDiscard, g3.mustHuDiscard, g3.mingPao, g3.xing, g3.scoring, g3.huangPenalty], [3, 20, 15, true, true, true, false, 'fangpao', 10]);
eq('the switches of one game do not touch MODES', [E.MODES.lengjiang.mustHuDiscard, E.MODES.lengjiang.mingPao, E.MODES.lengjiang.huangPenalty], [false, false, 0]);
const gq = new E.Game({}, { mode: 'qidong' });
eq('qidong is unchanged', [gq.n, gq.deal, gq.minHu, gq.scoring, gq.mustHuDiscard, gq.mingPao, gq.xing, gq.huangPenalty], [4, 14, 6, 'share', false, true, true, 0]);
gq.players[0].score = 500; eq('only 放炮罚 ends a match on 100', gq.matchOver(), false);

// 名堂 as the 冷江 friend names them (RL-24), boundary by boundary. Every hand is 21 cards; red cards are 二 七 十 贰 柒 拾 (1 6 9 11 16 19).
// 红字 1 -> 一点珠 ×2 · 10, 11, 12 -> 红胡 ×2 · 13, 14 -> 十三红 = 100 · 0 -> 乌胡 = 100 · 自摸 ×2 · 海底 ×2 · 一块匾 ×2
const R3 = (n) => [G('kan', [1, 1, 1], 3), G('kan', [6, 6, 6], 3), G('kan', [9, 9, 9], 3), G('kan', [11, 11, 11], 6)].slice(0, n);     // n red 坎: 3 red cards each
const REDS = [1, 6, 9, 11, 16, 19], seen = {};                                  // seen: 名堂 id -> the name the engine shows, collected from the hands below
const bounds = (what, groups, hu, ctx, wantReds, wantIds, wantX) => {
  const size = groups.reduce((a, g) => a + g.cards.length, 0), r = mt(pad(groups, hu), ctx);
  r.names.forEach((n) => { seen[n.id] = n.name; });
  eq(what + ' (' + size + ' cards)', [size, r.reds, ids(r), r.x], [21, wantReds, wantIds, wantX]);
};
const D = { src: 'discard', deckLeft: 5 };
bounds('0 red cards: 乌胡 = 100', B3(6).concat([G('seq', [13, 14, 15])]), 17, D, 0, ['wuhu'], 100);
bounds('1 red card: 一点珠 ×2', [G('seq', [0, 1, 2], 3)].concat(B3(6)), 17, D, 1, ['yidianhong'], 34);
bounds('2 red cards: nothing', [G('seq', [0, 1, 2], 3), G('seq', [5, 6, 7])].concat(B3(5)), 17, D, 2, [], 17);
bounds('9 red cards: nothing', R3(3).concat(B3(4)), 17, D, 9, [], 17);
bounds('10 red cards: 红胡 ×2', R3(3).concat([G('seq', [0, 1, 2], 3)], B3(3)), 17, D, 10, ['honghu'], 34);
bounds('11 red cards: 红胡 ×2', R3(3).concat([G('pair', [16, 16]), G('ti', [0, 0, 0, 0], 9)], B3(2)), 17, D, 11, ['honghu'], 34);
bounds('12 red cards: 红胡 ×2', R3(4).concat(B3(3)), 17, D, 12, ['honghu'], 34);
bounds('13 red cards: 十三红 = 100', R3(4).concat([G('seq', [15, 16, 17])], B3(2)), 17, D, 13, ['shisanhong'], 100);
bounds('14 red cards: 十三红 = 100', R3(4).concat([G('pair', [16, 16]), G('ti', [0, 0, 0, 0], 9)], B3(1)), 17, D, 14, ['shisanhong'], 100);
// 乌胡 and 十三红 are worth 100 whatever the 胡息: a hand above 100 keeps its own value, capped at 200
bounds('乌胡 with 130 胡 counts 130', B3(6).concat([G('seq', [13, 14, 15])]), 130, D, 0, ['wuhu'], 130);
bounds('乌胡 with 130 胡 and 自摸: 130 × 2 is capped at 200', B3(6).concat([G('seq', [13, 14, 15])]), 130, { src: 'self', deckLeft: 5 }, 0, ['wuhu', 'zimo'], 200);
const PLAIN6 = R3(2).concat(B3(5));                                              // 6 red cards in two red 门子: no 名堂 of its own
bounds('plain win on a discard: no 名堂', PLAIN6, 17, D, 6, [], 17);
bounds('自摸 ×2', PLAIN6, 17, { src: 'self', deckLeft: 5 }, 6, ['zimo'], 34);
bounds('海底 ×2 (another player\'s flip of the last card)', PLAIN6, 17, { src: 'flip', deckLeft: 0 }, 6, ['haidi'], 34);
bounds('海底 · 自摸: ×2 ×2', PLAIN6, 17, { src: 'self', deckLeft: 0 }, 6, ['haidi', 'zimo'], 68);
bounds('a discard is never 海底', PLAIN6, 17, { src: 'discard', deckLeft: 0 }, 6, [], 17);
bounds('一块匾 ×2', [G('kan', [1, 1, 1], 3)].concat(B3(6)), 17, D, 3, ['yikuaibian'], 34);
bounds('天胡 = 100', PLAIN6, 17, { src: 'self', tian: true, deckLeft: 19 }, 6, ['tian'], 100);
bounds('地胡 = 100', PLAIN6, 17, { src: 'discard', di: true, deckLeft: 5 }, 6, ['di'], 100);
bounds('三十胡: 30 胡 counts 100', PLAIN6, 30, D, 6, ['sanshihu'], 100);
bounds('卡胡: 20 胡 counts ×2', PLAIN6, 20, D, 6, ['kahu'], 40);
// the names the screen shows, written out by hand (the 冷江 friend's word is 一点珠; the rule pages write 一点红)
eq('名堂 names', Object.entries(seen).sort(), Object.entries({ yidianhong: '一点珠', honghu: '红胡', shisanhong: '十三红', wuhu: '乌胡', haidi: '海底胡', zimo: '自摸', yikuaibian: '一块匾', tian: '天胡', di: '地胡', sanshihu: '三十胡', kahu: '卡胡' }).sort());

// 满 100 胡 ends the match
gl.players.forEach((p, i) => { p.score = [99, 0, 0][i]; }); eq('99 does not end a match', gl.matchOver(), false);
gl.players[0].score = 100; eq('100 ends a match', gl.matchOver(), true);
gl.players.forEach((p, i) => { p.score = [40, 100, 20][i]; }); eq('any player on 100 ends it, not only the first', gl.matchOver(), true);

// settlement ("剥皮"): round every 胡息 to ten, take the lowest as 0, result = own x (players - 1) - the others
// The 冷江 friend's example (RL-24): "我 100 胡，李 30 胡，王 40 胡。我赢李 70、赢王 60，共 +130；李输我 70、输王 10，共 -80；
// 王赢李 10、输我 60，共 -50". Written out as the pair amounts he names; the totals are added up here, not read from the engine.
const PAIRS = [[0, 1, 70], [0, 2, 60], [1, 2, -10]];   // [a, b, what a wins from b]
const want = [0, 0, 0]; for (const [a, b, v] of PAIRS) { want[a] += v; want[b] -= v; }
eq('the friend\'s pair amounts add up to +130 / -80 / -50', want, [130, -80, -50]);
gl.players.forEach((p, i) => { p.score = [100, 30, 40][i]; });
let m = gl.settleMatch();
eq('冷江 friend\'s example: 100 / 30 / 40 -> +130 / -80 / -50', [m.hu, m.a, m.final], [[100, 30, 40], [70, 0, 10], [130, -80, -50]]);
gl.players.forEach((p, i) => { p.score = [101, 85, 22][i]; });
m = gl.settleMatch();
eq('Zhihu example: 101 / 85 / 22 -> 100 / 90 / 20 -> +90 / +60 / -150', [m.a, m.final], [[80, 70, 0], [90, 60, -150]]);
gl.players.forEach((p, i) => { p.score = [83, 66, 4][i]; });
m = gl.settleMatch();
eq('Zhihu example: 80 / 70 / 0 -> +90 / +60 / -150', [m.a, m.final], [[80, 70, 0], [90, 60, -150]]);
gl.players.forEach((p, i) => { p.score = [105, -10, 40][i]; });
m = gl.settleMatch(); eq('rounds half up, negatives allowed', [m.a, m.final], [[120, 0, 50], [190, -170, -20]]);
eq('results cancel out', m.final.reduce((a, b) => a + b, 0), 0);
gl.players.forEach((p, i) => { p.score = [50, 50, 50][i]; });
eq('all equal settles to zero', gl.settleMatch().final, [0, 0, 0]);
gl.players.forEach((p, i) => { p.score = [100, 30, 40][i]; });
gl.newMatch(); eq('newMatch books the result and resets the match', [gl.players.map((p) => p.total), gl.players.map((p) => p.score), gl.matches], [[130, -80, -50], [0, 0, 0], 1]);

// who pays what: Game.win on hand-built hands
(async () => {
  const w = new E.Game({}, { mode: 'lengjiang', mustHuDiscard: true, mingPao: true, huangPenalty: 10 });
  w.deck = [5, 6, 7]; w.dealer = 0; w.nDiscards = 7;
  // 11 red cards and exactly 30 胡: 红胡 ×2 on top of 三十胡 = 200 (the cap)
  const big = pad([G('kan', [1, 1, 1], 3), G('kan', [6, 6, 6], 3), G('kan', [9, 9, 9], 3), G('seq', [0, 1, 2]), G('seq', [5, 6, 7]), G('seq', [2, 3, 4]), G('pair', [8, 8])], 30);
  const small = pad([G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('seq', [4, 5, 6]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('seq', [13, 14, 15]), G('pair', [8, 8])], 17); // 一点珠, 34
  let res = await w.win(1, big, 'discard', 2);
  eq('放炮: the winner gets 200, the discarder loses at most 100', [res.unit, res.pays, w.dealer], [200, [0, 200, -100], 1]);
  res = await w.win(1, big, 'self', 1); eq('自摸: the others pay nothing', res.pays, [0, 200, 0]);
  res = await w.win(1, big, 'flip', 2); eq('堂出 (win on another player\'s flip): the others pay nothing', res.pays, [0, 200, 0]);
  res = await w.win(1, small, 'discard', 2); eq('放炮 below 100: the discarder loses what the winner gains', [res.unit, res.pays], [34, [0, 34, -34]]);
  // `plain` (9 red cards, 17 胡) has no 名堂 of its own, so only the 地胡 / 天胡 value shows
  w.dealer = 2; w.nDiscards = 1; res = await w.win(1, plain, 'discard', 2);
  eq('地胡: win on the dealer\'s first discard = 100', [res.unit, res.pays], [100, [0, 100, -100]]);
  w.dealer = 2; w.nDiscards = 2; res = await w.win(1, plain, 'discard', 2); eq('the second discard is no 地胡', res.unit, 17);
  w.dealer = 1; w.nDiscards = 1; res = await w.win(1, plain, 'discard', 2); eq('地胡 needs the dealer to be the one who discards', res.unit, 17);
  res = await w.win(0, plain, 'self', 0, { tian: true }); eq('天胡 = 100, paid by nobody', [res.unit, res.pays], [100, [100, 0, 0]]);
  w.dealer = 2; w.nDiscards = 1; res = await w.win(1, small, 'discard', 2); eq('地胡 and 一点珠 stack: 100 × 2, capped at 200', res.unit, 200);
  w.deck = []; w.nDiscards = 9; res = await w.win(1, small, 'flip', 2); eq('海底 on a flip: 34 × 2', res.unit, 68);
  // 一块匾 doubles, and the discarder loses the doubled number (what the winner gains), at most 100: 17 胡 -> 34 -> loses 34; 51 胡 -> 102 -> loses 100
  const blockRed = (hu) => pad([G('kan', [1, 1, 1], 3)].concat(B3(6)), hu);
  w.dealer = 0; w.nDiscards = 7; w.deck = [5, 6, 7];
  res = await w.win(1, blockRed(17), 'discard', 2); eq('一块匾 on a discard: winner +34, the discarder -34 (twice the 17 胡)', [res.unit, res.pays], [34, [0, 34, -34]]);
  res = await w.win(1, blockRed(51), 'discard', 2); eq('一块匾 on a discard, 51 胡: winner +102, the discarder loses 100 at most', [res.unit, res.pays], [102, [0, 102, -100]]);
  res = await w.win(1, blockRed(17), 'self', 1); eq('一块匾 · 自摸: 17 × 2 × 2 = 68, the others pay nothing', [res.unit, res.pays], [68, [0, 68, 0]]);
  w.players.forEach((p) => { p.score = 0; }); w.dealer = 1;
  res = await w.huang(); eq('黄庄: the dealer loses 10, nobody else', [res.pays, w.players.map((p) => p.score)], [[0, -10, 0], [0, -10, 0]]);
  const d = new E.Game({}, { mode: 'lengjiang' }); d.dealer = 1;
  res = await d.huang(); eq('黄庄 in 冷江 as it is played now: nobody loses anything', [res.pays, d.players.map((p) => p.score)], [[0, 0, 0], [0, 0, 0]]);
  // 天胡 through playRound, not just through Game.win: a stacked deck gives the dealer a winning opening hand (21 cards, all in
  // 门子, 27 胡, only 4 red cards, so no 名堂 of its own); when he says 胡 the round ends at once, as a 天胡 = 100 paid by nobody
  // (not as a 自摸, which would be 27 × 2 = 54). Without the `tian` flag at that call the test would see 54.
  const stackedDeck = (order) => {          // Math.random for playRound's shuffle (from the back, j = floor(random x (i + 1))) that deals `order` first
    const left = Array(20).fill(4); order.forEach((t) => { if (--left[t] < 0) throw new Error('more than four of ' + t); });
    const full = order.slice(); for (let t = 0; t < 20; t++) for (let k = 0; k < left[t]; k++) full.push(t);
    const want = Array(80); full.forEach((t, m) => { want[79 - m] = t; });          // deck.pop() takes from the end
    const deck = []; for (let t = 0; t < 20; t++) for (let k = 0; k < 4; k++) deck.push(t);
    const rs = []; for (let i = 79; i > 0; i--) { const j = deck.slice(0, i + 1).lastIndexOf(want[i]); rs[i] = (j + 0.5) / (i + 1); const x = deck[i]; deck[i] = deck[j]; deck[j] = x; }
    let i = 79; return () => rs[i--];
  };
  const dealerHand = [10, 10, 10, 11, 11, 11, 12, 12, 12, 0, 1, 2, 3, 4, 5, 13, 14, 15, 17, 17], c0 = 17;          // 壹壹壹 贰贰贰 叁叁叁 一二三 四五六 肆伍陆 捌捌 + 捌
  const others = []; { const left = Array(20).fill(4); dealerHand.concat([c0]).forEach((t) => { left[t]--; }); for (let t = 0; t < 20; t++) for (let k = 0; k < left[t]; k++) others.push(t); }
  const order = []; for (let k = 0; k < 20; k++) { order.push(dealerHand[k]); order.push(others[k]); order.push(others[20 + k]); } order.push(c0);          // dealer 0, then 1 and 2
  const tianRound = async (sayHu) => {
    const asked = []; const g = new E.Game({ askHu: async (p, h, c) => { asked.push([p, h.hu, c]); return sayHu; }, askPeng: async () => false, askChi: async () => null, askDiscard: async (p, o) => o[0], event: async () => {} }, { mode: 'lengjiang' });
    g.dealer = 0; const saved = Math.random; Math.random = stackedDeck(order); let run; try { run = g.playRound(); } finally { Math.random = saved; }
    return { asked, res: await run, g };
  };
  { const t = await tianRound(true);
    eq('天胡 through playRound: the dealer is asked about his opening hand (27 胡)', t.asked[0], [0, 27, c0]);
    eq('天胡 through playRound: the round ends with the dealer\'s win, 天胡 = 100, paid by nobody', [t.res.type, t.res.winner, t.res.src, t.res.unit, t.res.pays], ['win', 0, 'self', 100, [100, 0, 0]]);
    eq('天胡 through playRound: the 名堂 shown are 天胡 only (no 自摸 on top)', t.res.mingtang.names.map((n) => n.name), ['天胡']); }
  console.log(bad ? bad + ' failure(s)' : 'mingtang: all checks passed');
  if (bad) process.exit(1);
})();
