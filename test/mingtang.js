// Unit checks of the 放炮罚 pieces that 冷江字牌 plays by: each 名堂 on a hand-built winning hand, how they stack, the 200 cap,
// the boundaries of the red-card counts, the 冷江 local rule's worked example and the rule pages' one for the match settlement,
// and who pays what. Every expected value is written out here by hand. Exits 1 on any failure.
const E = require('../engine.js'), kit = require('./kit.js');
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
eq('[LJ.wuhu] 乌胡', ids(r), ['wuhu']); eq('乌胡 = 100', r.x, 100);
r = mt(pad([G('kan', [1, 1, 1], 3), G('kan', [6, 6, 6], 3), G('kan', [9, 9, 9], 3), G('pao', [11, 11, 11, 11], 9), G('seq', [2, 3, 4]), G('pair', [7, 7])], 36));
eq('[LJ.shisanhong] 十三红 (13 red cards)', ids(r), ['shisanhong']); eq('十三红 = 100', r.x, 100);
r = mt(pad([G('kan', [1, 1, 1], 3), G('kan', [6, 6, 6], 3), G('kan', [9, 9, 9], 3), G('seq', [0, 1, 2]), G('seq', [2, 3, 4]), G('pair', [7, 7])], 22));
eq('[LJ.honghu] 红胡 (10 red cards)', ids(r), ['honghu']); eq('红胡 ×2', r.x, 44);
r = mt(pad([G('kan', [1, 1, 1], 3), G('kan', [6, 6, 6], 3), G('kan', [9, 9, 9], 3), G('kan', [11, 11, 11], 6), G('pair', [7, 7])], 22));
eq('12 red cards is still 红胡', ids(r).includes('honghu') && !ids(r).includes('shisanhong'), true);
r = mt(pad([G('kan', [1, 1, 1], 3), G('kan', [6, 6, 6], 3), G('kan', [9, 9, 9], 3), G('kan', [11, 11, 11], 6), G('seq', [16, 17, 18]), G('pair', [7, 7])], 22));
eq('13 red cards (4 red melds + one red card) is 十三红', ids(r).includes('shisanhong'), true);
r = mt(pad([G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('seq', [4, 5, 6]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('seq', [13, 14, 15]), G('pair', [8, 8])], 17));
eq('[LJ.yidianzhu] 一点珠 (exactly one red card)', ids(r), ['yidianhong']); eq('一点珠 ×2', r.x, 34);
r = mt(pad([G('seq', [1, 6, 9], 3), G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('seq', [3, 4, 5]), G('pair', [8, 8])], 17));
eq('[LJ.yikuaibian] 一块匾 (one all-red 门子)', ids(r), ['yikuaibian']); eq('一块匾 ×2', r.x, 34);
r = mt(pad([G('kan', [1, 1, 1], 3), G('pair', [11, 11]), G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('seq', [13, 14, 15])], 17));
eq('two red 门子 is not 一块匾', ids(r).includes('yikuaibian'), false);
r = mt(pad([G('pair', [1, 1]), G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('seq', [3, 4, 5]), G('kan', [17, 17, 17], 6)], 17));
eq('a red pair alone is not 一块匾 (sources disagree; see README)', ids(r).includes('yikuaibian'), false);
r = mt(pad([G('seq', [0, 1, 2], 3), G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('seq', [3, 4, 5]), G('pair', [8, 8])], 17));
eq('a mixed 门子 (一二三) is 一点珠, not 一块匾', ids(r), ['yidianhong']);
// 一块匾, which 门子 count. The local 冷江 rule says "只有一注牌为红色" and names no kind. So: every red card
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
eq('[LJ.dakahu] 大卡胡 (30 胡) = 100', ids(r).includes('sanshihu') && r.x >= 100, true);
r = mt(pad([G('kan', [1, 1, 1], 3), G('kan', [11, 11, 11], 6), G('seq', [2, 3, 4]), G('kan', [0, 0, 0], 3), G('seq', [3, 4, 5]), G('seq', [12, 13, 14]), G('pair', [7, 7])], 20));
eq('[LJ.kahu] 卡胡 (20 胡) ×2', ids(r).includes('kahu') && r.x === 40, true);
// the 胡息 line must be exact: 21 or 29 胡 is not a 名堂
r = mt(pad([G('kan', [1, 1, 1], 3), G('kan', [11, 11, 11], 6), G('seq', [2, 3, 4]), G('kan', [0, 0, 0], 3), G('seq', [3, 4, 5]), G('seq', [12, 13, 14]), G('pair', [7, 7])], 21));
eq('21 胡 has no 卡胡', ids(r).includes('kahu'), false);

// how the context changes things
const plain = pad([G('kan', [1, 1, 1], 3), G('kan', [11, 11, 11], 6), G('kan', [16, 16, 16], 6), G('seq', [2, 3, 4]), G('seq', [3, 4, 5]), G('seq', [12, 13, 14]), G('pair', [7, 7])], 17);
eq('plain win on a discard has no 名堂 beyond the reds', ids(mt(plain)).filter((x) => x !== 'honghu').length, 0);
eq('[LJ.zimo] 自摸 doubles', ids(mt(plain, { src: 'self' })).includes('zimo'), true);
eq('堂出 (another player\'s flip) is not 自摸', ids(mt(plain, { src: 'flip' })).includes('zimo'), false);
eq('[LJ.haidi] 海底 on a flip', ids(mt(plain, { src: 'flip', deckLeft: 0 })).includes('haidi'), true);
eq('海底 on an own flip', ids(mt(plain, { src: 'self', deckLeft: 0 })).includes('haidi'), true);
eq('no 海底 on a discard', ids(mt(plain, { src: 'discard', deckLeft: 0 })).includes('haidi'), false);
r = mt(plain, { src: 'self', tian: true, deckLeft: 19 });
eq('[LJ.tian] 天胡 = 100, and no 自摸 on top', [ids(r).includes('tian'), ids(r).includes('zimo'), r.x], [true, false, 100]);
r = mt(plain, { src: 'discard', di: true });
eq('地胡 = 100', [ids(r).includes('di'), r.x], [true, 100]);
r = mt(plain, { src: 'self', di: true });
eq('地胡 on the own flip = 100, and no 自摸 on top', [ids(r).includes('di'), ids(r).includes('zimo'), r.x], [true, false, 100]);
// stacking and the cap
r = mt(pad(BLACK(), 18), { src: 'self', deckLeft: 0 });
eq('乌胡 + 自摸 + 海底 is capped at 200', [ids(r), r.x], [['haidi', 'wuhu', 'zimo'], 200]);
r = mt(pad([G('kan', [1, 1, 1], 3), G('kan', [11, 11, 11], 6), G('seq', [2, 3, 4]), G('kan', [0, 0, 0], 3), G('seq', [3, 4, 5]), G('seq', [12, 13, 14]), G('pair', [7, 7])], 20), { src: 'self' });
eq('卡胡 ×2 · 自摸 ×2 = 4 times 20', r.x, 80);

// the engine's own settings
eq('the rule sets are 祁东 and 冷江 only (放炮罚 is a way of scoring, not a third rule set)', Object.keys(E.MODES), ['qidong', 'lengjiang']);
const gl = new E.Game({}, { mode: 'lengjiang' });
eq('冷江 settings', [gl.n, gl.deal, gl.minHu, gl.huDiscard, gl.mustHuDiscard, gl.mingPao, gl.xing, gl.scoring, gl.matchTarget, gl.cap, gl.huangPenalty, gl.passPenalty],
  [3, 20, 15, true, false, true, false, 'fangpao', 100, 200, 10, 30]);      // 黄牌 10, 放炮不胡 30
// 放炮必胡, 打明跑 and the penalty for a drawn round can be set per game (the old 娄底放炮罚 was exactly these three on 冷江)
const g3 = new E.Game({}, { mode: 'lengjiang', mustHuDiscard: true, mingPao: true, huangPenalty: 10, xing: true });
eq('冷江 with the three set by the game (and xing asked for, which 放炮罚 ignores)', [g3.n, g3.deal, g3.minHu, g3.huDiscard, g3.mustHuDiscard, g3.mingPao, g3.xing, g3.scoring, g3.huangPenalty], [3, 20, 15, true, true, true, false, 'fangpao', 10]);
eq('the switches of one game do not touch MODES', [E.MODES.lengjiang.mustHuDiscard, E.MODES.lengjiang.mingPao, E.MODES.lengjiang.huangPenalty], [false, true, 10]);
const gq = new E.Game({}, { mode: 'qidong' });
eq('qidong is unchanged', [gq.n, gq.deal, gq.minHu, gq.scoring, gq.mustHuDiscard, gq.mingPao, gq.xing, gq.huangPenalty], [4, 14, 6, 'share', false, true, true, 0]);
gq.players[0].score = 500; eq('only 放炮罚 ends a match on 100', gq.matchOver(), false);

// 名堂 as the local 冷江 rule names them, boundary by boundary. Every hand is 21 cards; red cards are 二 七 十 贰 柒 拾 (1 6 9 11 16 19).
// 红字 1 -> 一点珠 ×2 · 10, 11, 12 -> 红胡 ×2 · 13, 14 -> 十三红 = 100 · 0 -> 乌胡 = 100 · 自摸 ×2 · 海底 ×2 · 一块匾 ×2
const R3 = (n) => [G('kan', [1, 1, 1], 3), G('kan', [6, 6, 6], 3), G('kan', [9, 9, 9], 3), G('kan', [11, 11, 11], 6)].slice(0, n);     // n red 坎: 3 red cards each
const seen = {};                                  // seen: 名堂 id -> the name the engine shows, collected from the hands below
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
// 天胡 with any other 名堂 is 200, whether that one doubles or counts 100 itself
const TIAN = { src: 'self', tian: true, deckLeft: 19 };
bounds('[LJ.tian] 天胡 · 乌胡 = 200', B3(6).concat([G('seq', [13, 14, 15])]), 17, TIAN, 0, ['tian', 'wuhu'], 200);
bounds('天胡 · 十三红 = 200', R3(4).concat([G('seq', [15, 16, 17])], B3(2)), 17, TIAN, 13, ['shisanhong', 'tian'], 200);
bounds('天胡 · 大卡胡 = 200', PLAIN6, 30, TIAN, 6, ['sanshihu', 'tian'], 200);
bounds('天胡 · 一点珠 = 200', [G('seq', [0, 1, 2], 3)].concat(B3(6)), 17, TIAN, 1, ['tian', 'yidianhong'], 200);
bounds('天胡 · 卡胡 = 200', PLAIN6, 20, TIAN, 6, ['kahu', 'tian'], 200);
bounds('地胡 = 100', PLAIN6, 17, { src: 'discard', di: true, deckLeft: 5 }, 6, ['di'], 100);
bounds('大卡胡: 30 胡 counts 100', PLAIN6, 30, D, 6, ['sanshihu'], 100);
bounds('卡胡: 20 胡 counts ×2', PLAIN6, 20, D, 6, ['kahu'], 40);
// the names the screen shows, written out by hand (the local 冷江 words are 一点珠 and 大卡胡; the rule pages write 一点红 and 三十胡)
eq('名堂 names', Object.entries(seen).sort(), Object.entries({ yidianhong: '一点珠', honghu: '红胡', shisanhong: '十三红', wuhu: '乌胡', haidi: '海底胡', zimo: '自摸', yikuaibian: '一块匾', tian: '天胡', di: '地胡', sanshihu: '大卡胡', kahu: '卡胡' }).sort());

// 满 100 胡 ends the match
gl.players.forEach((p, i) => { p.score = [99, 0, 0][i]; }); eq('99 does not end a match', gl.matchOver(), false);
gl.players[0].score = 100; eq('100 ends a match', gl.matchOver(), true);
gl.players.forEach((p, i) => { p.score = [40, 100, 20][i]; }); eq('any player on 100 ends it, not only the first', gl.matchOver(), true);

// settlement ("剥皮"): round every 胡息 to ten, take the lowest as 0, result = own x (players - 1) - the others
// The worked example of the local 冷江 rule: 甲 100 胡，乙 30 胡，丙 40 胡。甲赢乙 70、赢丙 60，共 +130；乙输甲 70、输丙 10，共 -80；
// 丙赢乙 10、输甲 60，共 -50. Written out as the pair amounts it names; the totals are added up here, not read from the engine.
const PAIRS = [[0, 1, 70], [0, 2, 60], [1, 2, -10]];   // [a, b, what a wins from b]
const want = [0, 0, 0]; for (const [a, b, v] of PAIRS) { want[a] += v; want[b] -= v; }
eq('the example\'s pair amounts add up to +130 / -80 / -50', want, [130, -80, -50]);
gl.players.forEach((p, i) => { p.score = [100, 30, 40][i]; });
let m = gl.settleMatch();
eq('冷江 example: 100 / 30 / 40 -> +130 / -80 / -50', [m.hu, m.a, m.final], [[100, 30, 40], [70, 0, 10], [130, -80, -50]]);
gl.players.forEach((p, i) => { p.score = [101, 85, 22][i]; });
m = gl.settleMatch();
eq('rule-page example: 101 / 85 / 22 -> 100 / 90 / 20 -> +90 / +60 / -150', [m.a, m.final], [[80, 70, 0], [90, 60, -150]]);
gl.players.forEach((p, i) => { p.score = [83, 66, 4][i]; });
m = gl.settleMatch();
eq('rule-page example: 80 / 70 / 0 -> +90 / +60 / -150', [m.a, m.final], [[80, 70, 0], [90, 60, -150]]);
gl.players.forEach((p, i) => { p.score = [105, -10, 40][i]; });
m = gl.settleMatch(); eq('rounds half up, negatives allowed', [m.a, m.final], [[120, 0, 50], [190, -170, -20]]);
eq('results cancel out', m.final.reduce((a, b) => a + b, 0), 0);
// rounding to tens is half away from zero on both sides: 14 -> 10, 15 -> 20, -14 -> -10, -15 -> -20, -25 -> -30
gl.players.forEach((p, i) => { p.score = [-14, -15, 15][i]; });
m = gl.settleMatch(); eq('-14 -> -10, -15 -> -20, 15 -> 20', [m.a, m.final], [[10, 0, 40], [-20, -50, 70]]);
gl.players.forEach((p, i) => { p.score = [-25, 24, 5][i]; });
m = gl.settleMatch(); eq('-25 -> -30, 24 -> 20, 5 -> 10', [m.a, m.final], [[0, 50, 40], [-90, 60, 30]]);
gl.players.forEach((p, i) => { p.score = [-4, -5, 0][i]; });
m = gl.settleMatch(); eq('-4 -> 0, -5 -> -10', [m.a, m.final], [[10, 0, 10], [10, -20, 10]]);
gl.players.forEach((p, i) => { p.score = [50, 50, 50][i]; });
eq('all equal settles to zero', gl.settleMatch().final, [0, 0, 0]);
gl.players.forEach((p, i) => { p.score = [100, 30, 40][i]; });
gl.newMatch(); eq('newMatch books the result and resets the match', [gl.players.map((p) => p.total), gl.players.map((p) => p.score), gl.matches], [[130, -80, -50], [0, 0, 0], 1]);

// who pays what: Game.win on hand-built hands
(async () => {
  const w = new E.Game({}, { mode: 'lengjiang', mustHuDiscard: true, mingPao: true, huangPenalty: 10, paoCap: 200 });      // 放炮封顶 200; the two settings side by side are further down
  w.deck = [5, 6, 7]; w.dealer = 0; w.nDiscards = 7;
  // 11 red cards and exactly 30 胡: 红胡 ×2 on top of 大卡胡 = 200 (the cap)
  const big = pad([G('kan', [1, 1, 1], 3), G('kan', [6, 6, 6], 3), G('kan', [9, 9, 9], 3), G('seq', [0, 1, 2]), G('seq', [5, 6, 7]), G('seq', [2, 3, 4]), G('pair', [8, 8])], 30);
  const small = pad([G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('seq', [4, 5, 6]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('seq', [13, 14, 15]), G('pair', [8, 8])], 17); // 一点珠, 34
  let res = await w.win(1, big, 'discard', 2);
  eq('放炮, 放炮封顶 200: the winner gets 200, the discarder loses all of it', [res.unit, res.pays, w.dealer], [200, [0, 200, -200], 1]);
  res = await w.win(1, big, 'self', 1); eq('自摸: the others pay nothing', res.pays, [0, 200, 0]);
  res = await w.win(1, big, 'flip', 2); eq('堂出 (win on another player\'s flip): the others pay nothing', res.pays, [0, 200, 0]);
  res = await w.win(1, small, 'discard', 2); eq('放炮, a smaller win: the discarder loses what the winner gains', [res.unit, res.pays], [34, [0, 34, -34]]);
  // `plain` (9 red cards, 17 胡) has no 名堂 of its own, so only the 地胡 / 天胡 value shows. 地胡 is a win on the round's first card: nDiscards + nFlips is 1 then.
  w.dealer = 2; w.nDiscards = 1; res = await w.win(1, plain, 'discard', 2);
  eq('地胡: win on the dealer\'s first discard = 100', [res.unit, res.pays], [100, [0, 100, -100]]);
  w.dealer = 2; w.nDiscards = 2; res = await w.win(1, plain, 'discard', 2); eq('the second discard is no 地胡', res.unit, 17);
  w.dealer = 1; w.nDiscards = 1; res = await w.win(1, plain, 'discard', 2); eq('the dealer never has 地胡 (here the winner is the dealer)', res.unit, 17);
  w.nDiscards = 0; res = await w.win(0, plain, 'self', 0, { tian: true }); eq('天胡 = 100, paid by nobody', [res.unit, res.pays], [100, [100, 0, 0]]);
  const w1 = new E.Game({}, { mode: 'lengjiang', paoCap: 100 }); w1.deck = [5, 6, 7];
  w1.dealer = 2; w1.nDiscards = 1; res = await w1.win(1, small, 'discard', 2); eq('[LJ.di] 大炮: 地胡 with 一点珠 is still 100 on both sides (放炮封顶 100)', [res.unit, res.pays], [100, [0, 100, -100]]);
  // the dealer had two 提 and discarded nothing: the round's first card is flipped from the deck. Nobody discarded it, so the winner gains the fixed 100 and nobody loses
  w.dealer = 0; w.nDiscards = 0; w.nFlips = 1; res = await w.win(2, plain, 'flip', 1);
  eq('地胡 on the round\'s first card, which seat 1 flipped: 100, nobody pays', [res.unit, res.pays, res.mingtang.names.map((n) => n.id)], [100, [0, 0, 100], ['di']]);
  w1.dealer = 0; w1.nDiscards = 0; w1.nFlips = 1; res = await w1.win(1, small, 'self', 1);
  eq('地胡 on the own flip of the round\'s first card, 一点珠, 放炮封顶 100: 100, no 自摸 on top, nobody pays', [res.unit, res.pays, ids(res.mingtang)], [100, [0, 100, 0], ['di', 'yidianhong']]);
  w.dealer = 0; w.nDiscards = 0; w.nFlips = 2; res = await w.win(2, small, 'flip', 1); eq('the second flipped card is no 地胡: 一点珠 34', res.unit, 34);
  w.dealer = 0; w.nDiscards = 0; w.nFlips = 1; res = await w.win(0, plain, 'flip', 1); eq('the dealer never has 地胡 (here: the round\'s first card, which seat 1 flipped)', res.unit, 17);
  w.nFlips = 0;
  w.deck = []; w.nDiscards = 9; res = await w.win(1, small, 'flip', 2); eq('海底 on a flip: 34 × 2', res.unit, 68);
  // 一块匾 doubles, and the discarder loses the doubled number (what the winner gains): 17 胡 -> 34 -> loses 34; 51 胡 -> 102 -> loses 102
  const blockRed = (hu) => pad([G('kan', [1, 1, 1], 3)].concat(B3(6)), hu);
  w.dealer = 0; w.nDiscards = 7; w.deck = [5, 6, 7];
  res = await w.win(1, blockRed(17), 'discard', 2); eq('一块匾 on a discard: winner +34, the discarder -34 (twice the 17 胡)', [res.unit, res.pays], [34, [0, 34, -34]]);
  res = await w.win(1, blockRed(51), 'discard', 2); eq('一块匾 on a discard, 51 胡: winner +102, the discarder -102', [res.unit, res.pays], [102, [0, 102, -102]]);
  res = await w.win(1, blockRed(17), 'self', 1); eq('一块匾 · 自摸: 17 × 2 × 2 = 68, the others pay nothing', [res.unit, res.pays], [68, [0, 68, 0]]);
  w.players.forEach((p) => { p.score = 0; }); w.dealer = 1;
  res = await w.huang(); eq('黄庄: the dealer loses 10, nobody else', [res.pays, w.players.map((p) => p.score)], [[0, -10, 0], [0, -10, 0]]);
  const d = new E.Game({}, { mode: 'lengjiang' }); d.dealer = 1;
  res = await d.huang(); eq('黄庄 in 冷江 as it is played now: the dealer loses 10, nobody else', [res.pays, d.players.map((p) => p.score)], [[0, -10, 0], [0, -10, 0]]);
  // 放炮封顶 (paoCap), the two settings of the start page side by side. [what, hand, src, from, dealer, [discarded, flipped], pays at 100, pays at 200]. Seat 1 wins, or seat 0 with 天胡.
  // A win on a discard is worth at most paoCap, to the winner and to the discarder alike; 地胡 is a fixed 100, and 200 with any other 名堂 where paoCap is 200; wins on flipped cards and 天胡 know only the 200 of `cap`.
  const kahu = pad(PLAIN6, 20), CAPS = [
    ['放炮, 17 胡', plain, 'discard', 2, 0, [7, 7], [0, 17, -17], [0, 17, -17]],
    ['放炮, 一点珠 17 × 2', small, 'discard', 2, 0, [7, 7], [0, 34, -34], [0, 34, -34]],
    ['放炮, 大卡胡 30 胡 = exactly 100', pad(PLAIN6, 30), 'discard', 2, 0, [7, 7], [0, 100, -100], [0, 100, -100]],
    ['放炮, 一块匾 51 × 2 = 102', pad([G('kan', [1, 1, 1], 3)].concat(B3(6)), 51), 'discard', 2, 0, [7, 7], [0, 100, -100], [0, 102, -102]],
    ['放炮, 大卡胡 and 红胡 = 200', big, 'discard', 2, 0, [7, 7], [0, 100, -100], [0, 200, -200]],
    ['地胡, no other 名堂', plain, 'discard', 2, 2, [1, 0], [0, 100, -100], [0, 100, -100]],
    ['地胡 with 一点珠', small, 'discard', 2, 2, [1, 0], [0, 100, -100], [0, 200, -200]],
    ['地胡 with 红胡 and 大卡胡', big, 'discard', 2, 2, [1, 0], [0, 100, -100], [0, 200, -200]],
    ['地胡 with 一块匾', pad([G('kan', [1, 1, 1], 3)].concat(B3(6)), 17), 'discard', 2, 2, [1, 0], [0, 100, -100], [0, 200, -200]],
    ['地胡 with 乌胡', pad(BLACK(), 17), 'discard', 2, 2, [1, 0], [0, 100, -100], [0, 200, -200]],
    ['地胡 with 卡胡 only', kahu, 'discard', 2, 2, [1, 0], [0, 100, -100], [0, 200, -200]],
    ['地胡 with 一点珠 on a flipped first card', small, 'flip', 2, 0, [0, 1], [0, 100, 0], [0, 200, 0]],
    ['自摸, 大卡胡 and 红胡', big, 'self', 1, 0, [7, 7], [0, 200, 0], [0, 200, 0]],
    ['another seat\'s flip, 大卡胡 and 红胡', big, 'flip', 2, 0, [7, 7], [0, 200, 0], [0, 200, 0]]
  ];
  for (const [what, hand, src, from, dealer, [nd, nf], at100, at200] of CAPS) for (const [cap, want] of [[100, at100], [200, at200]]) {
    const g = new E.Game({}, { mode: 'lengjiang', paoCap: cap }); g.deck = [5, 6, 7]; g.dealer = dealer; g.nDiscards = nd; g.nFlips = nf;
    res = await g.win(1, hand, src, from); eq('放炮封顶 ' + cap + ': ' + what, [res.pays, res.unit, g.players.map((p) => p.score)], [want, want[1], want]);
    eq('放炮封顶 ' + cap + ': ' + what + ': the result says whether the 放炮 cap cut it', !!res.mingtang.paoCapped, what.indexOf('放炮') === 0 && at100[1] !== at200[1] && cap === 100);
  }
  for (const cap of [100, 200]) { const g = new E.Game({}, { mode: 'lengjiang', paoCap: cap }); g.deck = [5, 6, 7]; g.dealer = 0; g.nDiscards = 0;
    res = await g.win(0, small, 'self', 0, { tian: true }); eq('放炮封顶 ' + cap + ': 天胡 with 一点珠 is 200, paid by nobody', res.pays, [200, 0, 0]); }
  // 大炮, 放炮封顶 200: 地胡 on a hand with another 名堂 is 200 on both sides (the dealer loses all of it, not 100); any other hand 100
  const d2 = new E.Game({}, { mode: 'lengjiang', paoCap: 200 }); d2.deck = [5, 6, 7];
  d2.dealer = 2; d2.nDiscards = 1; res = await d2.win(1, small, 'discard', 2); eq('放炮封顶 200: 地胡 with 一点珠 is 200, the dealer loses 200', [res.unit, res.pays], [200, [0, 200, -200]]);
  d2.dealer = 2; d2.nDiscards = 1; res = await d2.win(1, big, 'discard', 2); eq('放炮封顶 200: 地胡 with 红胡 is 200', [res.unit, res.pays], [200, [0, 200, -200]]);
  d2.dealer = 2; d2.nDiscards = 1; res = await d2.win(1, plain, 'discard', 2); eq('放炮封顶 200: 地胡 with no such 名堂 is 100', [res.unit, res.pays], [100, [0, 100, -100]]);
  d2.dealer = 2; d2.nDiscards = 1; res = await d2.win(1, blockRed(17), 'discard', 2); eq('放炮封顶 200: 地胡 with 一块匾 is 200', res.unit, 200);
  d2.dealer = 2; d2.nDiscards = 0; d2.nFlips = 1; res = await d2.win(1, small, 'flip', 0); eq('放炮封顶 200: 地胡 with 一点珠 on a flipped first card is 200, nobody pays', [res.unit, res.pays], [200, [0, 200, 0]]);
  // cap 0: no cap on what a winner gains from a flipped card; 放炮封顶 is a switch of its own and stays
  const nc = new E.Game({}, { mode: 'lengjiang', cap: 0, paoCap: 200 }); nc.deck = [5, 6, 7]; nc.dealer = 0; nc.nDiscards = 7;
  res = await nc.win(1, big, 'self', 1); eq('cap 0: 30 胡 红胡 自摸 = 100 × 2 × 2 = 400', [res.unit, res.pays], [400, [0, 400, 0]]);
  res = await nc.win(1, big, 'discard', 2); eq('cap 0: 30 胡 红胡 on a discard = 200, the discarder loses 200', [res.unit, res.pays], [200, [0, 200, -200]]);
  nc.deck = []; res = await nc.win(1, pad(BLACK(), 30), 'self', 1); eq('cap 0: 30 胡 乌胡 海底自摸 = 100 × 2 × 2 = 400', res.unit, 400);
  nc.deck = [5, 6, 7]; nc.dealer = 2; nc.nDiscards = 1; res = await nc.win(1, small, 'discard', 2); eq('cap 0: 大炮 with 一点珠 is 200 as with the cap (放炮封顶 200), not more', [res.unit, res.pays], [200, [0, 200, -200]]);
  // 天胡 through playRound, not just through Game.win: a stacked deck gives the dealer a winning opening hand (21 cards, all in
  // 门子, 27 胡, only 4 red cards, so no 名堂 of its own); when he says 胡 the round ends at once, as a 天胡 = 100 paid by nobody
  // (not as a 自摸, which would be 27 × 2 = 54). Without the `tian` flag at that call the test would see 54.
  const dealerHand = [10, 10, 10, 11, 11, 11, 12, 12, 12, 0, 1, 2, 3, 4, 5, 13, 14, 15, 17, 17], c0 = 17;          // 壹壹壹 贰贰贰 叁叁叁 一二三 四五六 肆伍陆 捌捌 + 捌
  const others = []; { const left = Array(20).fill(4); dealerHand.concat([c0]).forEach((t) => { left[t]--; }); for (let t = 0; t < 20; t++) for (let k = 0; k < left[t]; k++) others.push(t); }
  const order = []; for (let k = 0; k < 20; k++) { order.push(dealerHand[k]); order.push(others[k]); order.push(others[20 + k]); } order.push(c0);          // dealer 0, then 1 and 2
  const tianRound = async (sayHu) => {
    const asked = []; const g = new E.Game({ askHu: async (p, h, c) => { asked.push([p, h.hu, c]); return sayHu; }, askPeng: async () => false, askChi: async () => null, askDiscard: async (p, o) => o[0], event: async () => {} }, { mode: 'lengjiang' });
    g.dealer = 0; g.rng = kit.stackedDeck(order); const run = g.playRound();
    return { asked, res: await run, g };
  };
  { const t = await tianRound(true);
    eq('天胡 through playRound: the dealer is asked about his opening hand (27 胡)', t.asked[0], [0, 27, c0]);
    eq('天胡 through playRound: the round ends with the dealer\'s win, 天胡 = 100, paid by nobody', [t.res.type, t.res.winner, t.res.src, t.res.unit, t.res.pays], ['win', 0, 'self', 100, [100, 0, 0]]);
    eq('天胡 through playRound: the 名堂 shown are 天胡 only (no 自摸 on top)', t.res.mingtang.names.map((n) => n.name), ['天胡']); }
  // The ten worked examples of the local 冷江 rule, each on a real hand: seat 1 holds 20 cards (hand and 碰 on the table), the
  // 21st arrives through Game.react (a discard of seat 2, a flip of seat 2, or seat 1's own flip), checkHu recognises the win and
  // Game.win books it. Nothing here hands mingtang a made-up hand. Red cards are 二 七 十 贰 柒 拾 (1 6 9 11 16 19).
  //   A  15 胡 一点珠: 一二三 (3) 壹壹壹 (6) 叁叁叁 (6) 四五+六 肆伍陆 八八捌 九九玖: the only red card is the 二
  //   B  20 胡 卡胡: 壹壹壹 叁叁叁 肆肆肆 (6 + 6 + 6), 碰 四四四 and 碰 五五五 (1 + 1), 六七八, 陆柒+捌: two red cards in two mixed 门子
  //   C  30 胡 大卡胡: 壹壹壹 叁叁叁 肆肆肆 伍伍伍 (24) 四四四 (3) 一二三 (3) 六七+八: two red cards in two mixed 门子
  //   D  28 胡 一块匾: 二二二 (3) 壹壹壹 叁叁叁 肆肆肆 伍伍伍 (24) 碰 八八八 (1) 三四+五: the 二二二 is the only red 门子. (Until an earlier fix the 碰 was 四四四 with a
  //      fourth 四 in the hand, which no game gets to: three 四 in hand are a 坎, which cannot 碰, and a card never joins the hand after the deal.)
  //   D0 27 胡 一块匾 with nothing on the table: 二二二 壹壹壹 叁叁叁 肆肆肆 伍伍伍 (27) 三四+五 四五六. Only for the win on the dealer's first discard below, where
  //      nobody can have a 碰 yet. It is none of the ten examples.
  const cnt = (cards) => { const h = Array(20).fill(0); cards.forEach((t) => { h[t]++; }); return h; };
  const three = (...ts) => [].concat(...ts.map((t) => [t, t, t]));
  const peng = (t) => ({ kind: 'peng', t, cards: [t, t, t], hu: E.HU.peng[E.big(t)] });
  const LJ = {
    A: { hu: 15, card: 5, hand: [0, 1, 2].concat(three(10, 12), [3, 4, 13, 14, 15, 7, 7, 17, 8, 8, 18]), melds: [] },
    B: { hu: 20, card: 17, hand: three(10, 12, 13).concat([5, 6, 7, 15, 16]), melds: [3, 4] },
    C: { hu: 30, card: 7, hand: three(10, 12, 13, 14, 3).concat([0, 1, 2, 5, 6]), melds: [] },
    D: { hu: 28, card: 4, hand: three(1, 10, 12, 13, 14).concat([2, 3]), melds: [7] }
  };
  const D0 = { hu: 27, card: 4, hand: three(1, 10, 12, 13, 14).concat([2, 3, 3, 4, 5]), melds: [] };
  // every hand is one a game can get to: 20 cards with the 碰, at most four of a card counting the one that arrives, and no card of a 碰 left in the hand
  for (const [k, x] of Object.entries(LJ).concat([['D0', D0]])) {
    const all = cnt(x.hand.concat([x.card], ...x.melds.map((t) => [t, t, t])));
    eq('冷江 hand ' + k + ' can be reached: 20 cards, no card five times, no card of a 碰 still in the hand or arriving', [x.hand.length + 3 * x.melds.length, all.some((n) => n > 4), x.melds.some((t) => x.hand.indexOf(t) >= 0 || x.card === t)], [20, false, false]);
  }
  // how: 'discard' = seat 2 discards the card (放炮), 'flip' = seat 2 flips it from the deck, 'self' = seat 1 flips it; last = it was the last card of the deck
  const play = async (k, how, last, start) => {
    const asked = [], g = new E.Game({ askHu: async (p, h) => { asked.push([p, h.hu]); return true; }, askPeng: async () => false, askChi: async () => null, askPao: async () => true, event: async () => {} }, { mode: 'lengjiang', paoCap: 100 });
    g.dealer = 0; g.nDiscards = 7; g.deck = last ? [] : [0, 0, 0, 0, 0];          // the deck as it is after the card has left it
    g.players.forEach((p, i) => { p.passedHu = 0; p.noChi = new Set(); p.noPeng = new Set(); p.score = start ? start[i] : 0; });
    const pl = g.players[1]; pl.hand = cnt(LJ[k].hand); pl.melds = LJ[k].melds.map(peng);
    const size = LJ[k].hand.length + pl.melds.length * 3;
    const out = await g.react(how === 'self' ? 1 : 2, LJ[k].card, how === 'discard' ? 'discard' : 'flip'), res = out && out.win;
    return { g, res, size, asked, row: res ? [size, res.winner, res.h.hu, res.mingtang.names.map((n) => n.name), res.unit, res.pays] : [size, null] };
  };
  // [hand, how the card arrives, last card of the deck, 名堂 shown, 胡 of the round, what each seat gets]; the numbers are the examples'
  const TEN = [
    ['15 胡的一点珠，接炮：30 胡', 'A', 'discard', false, ['一点珠'], 30, [0, 30, -30]],
    ['15 胡的一点珠，没自摸（别人翻出的牌）：30 胡', 'A', 'flip', false, ['一点珠'], 30, [0, 30, 0]],
    ['15 胡的一点珠，自摸：60 胡', 'A', 'self', false, ['一点珠', '自摸'], 60, [0, 60, 0]],
    ['15 胡的一点珠，海底自摸：15 × 8 = 120 胡', 'A', 'self', true, ['一点珠', '海底胡', '自摸'], 120, [0, 120, 0]],
    ['20 胡卡胡：40 胡', 'B', 'discard', false, ['卡胡'], 40, [0, 40, -40]],
    ['20 胡卡胡，自摸：80 胡', 'B', 'self', false, ['卡胡', '自摸'], 80, [0, 80, 0]],
    ['30 胡大卡胡：100 胡', 'C', 'discard', false, ['大卡胡'], 100, [0, 100, -100]],
    ['30 胡大卡胡，自摸：200 胡', 'C', 'self', false, ['大卡胡', '自摸'], 200, [0, 200, 0]],
    ['30 胡大卡胡，海底自摸：400 胡，封顶 200', 'C', 'self', true, ['大卡胡', '海底胡', '自摸'], 200, [0, 200, 0]],
    ['28 胡的一块匾，海底自摸：28 × 8 = 224 胡，封顶 200', 'D', 'self', true, ['一块匾', '海底胡', '自摸'], 200, [0, 200, 0]]
  ];
  for (const [what, k, how, last, names, unit, pays] of TEN) {
    const t = await play(k, how, last);
    eq('冷江 example ' + what, t.row, [20, 1, LJ[k].hu, names, unit, pays]);
    eq('冷江 example ' + what + ': the scores after the round', t.g.players.map((p) => p.score), pays);
  }
  // 胡最后一张底牌 when another seat flips it (the provisional reading: 牌墩最后一张被翻出来胡，不论谁翻，都算海底 ×2; 别人打出的最后一张不算), through Game.react and
  // Game.win like the ten above. These are a provisional reading, not the examples' numbers (they have 海底 only with 自摸): no 自摸 on top, and nobody pays.
  const HAIDI = [
    ['15 胡的一点珠，别人翻出最后一张：15 × 2 × 2 = 60 胡', 'A', 'flip', true, ['一点珠', '海底胡'], 60, [0, 60, 0]],
    ['20 胡卡胡，别人翻出最后一张：20 × 2 × 2 = 80 胡', 'B', 'flip', true, ['卡胡', '海底胡'], 80, [0, 80, 0]],
    ['30 胡大卡胡，别人翻出最后一张：100 × 2 = 200 胡', 'C', 'flip', true, ['大卡胡', '海底胡'], 200, [0, 200, 0]],
    ['28 胡的一块匾，别人翻出最后一张：28 × 2 × 2 = 112 胡', 'D', 'flip', true, ['一块匾', '海底胡'], 112, [0, 112, 0]],
    ['15 胡的一点珠，别人翻出的不是最后一张：30 胡（没有海底）', 'A', 'flip', false, ['一点珠'], 30, [0, 30, 0]],
    ['15 胡的一点珠，牌墩空了以后别人打出的牌：30 胡（打出的牌不算海底）', 'A', 'discard', true, ['一点珠'], 30, [0, 30, -30]],
    ['28 胡的一块匾，牌墩空了以后别人打出的牌：56 胡（打出的牌不算海底）', 'D', 'discard', true, ['一块匾'], 56, [0, 56, -56]]
  ];
  for (const [what, k, how, last, names, unit, pays] of HAIDI) {
    const t = await play(k, how, last);
    eq('冷江 海底 ' + what, [t.row[0], t.row[1], t.row[2], t.row[3].slice().sort(), t.row[4], t.row[5]], [20, 1, LJ[k].hu, names.slice().sort(), unit, pays]);
    eq('冷江 海底 ' + what + ': the scores after the round', t.g.players.map((p) => p.score), pays);
  }
  // 只有放炮的人记负数: on a discard the third seat (neither winner nor discarder) gets exactly 0; on a flip or an own flip no seat is below 0
  for (const k of Object.keys(LJ)) {
    let t = await play(k, 'discard', false);
    eq('冷江 ' + k + ' 放炮: the seat that did not discard gets 0, the discarder is the only one below 0', [t.res.pays[0], t.res.pays.map((v) => v < 0)], [0, [false, false, true]]);
    for (const [how, last] of [['self', false], ['self', true], ['flip', false], ['flip', true]]) {
      t = await play(k, how, last);
      eq('冷江 ' + k + ' ' + how + (last ? ' 海底' : '') + ': nobody is below 0, the two others get exactly 0', [t.res.pays.filter((v) => v < 0).length, t.res.pays[0], t.res.pays[2], t.g.players.map((p) => p.score < 0)], [0, 0, 0, [false, false, false]]);
    }
  }
  // 放炮的人扣的是胡牌的人这一手所得，最多 100 (kept): 30 -> -30, 40 -> -40, 100 -> -100, and 200 -> -100
  { const got = []; for (const k of ['A', 'B', 'C']) { const t = await play(k, 'discard', false); got.push([t.res.unit, t.res.pays[2]]); }
    eq('冷江 放炮: the discarder loses what the winner gets (30, 40, 100)', got, [[30, -30], [40, -40], [100, -100]]);
    // above 100 on a discard: a discard is never 海底 nor 自摸, so none of the ten examples gets there; D0 (一块匾 with nothing on the table) on the dealer's first discard does
    // (大炮: 地胡 is fixed at 100 on both sides, the 一块匾 does not double it)
    const g = new E.Game({ askHu: async () => true, askPeng: async () => false, askChi: async () => null, event: async () => {} }, { mode: 'lengjiang', paoCap: 100 });
    g.dealer = 2; g.nDiscards = 1; g.deck = [0, 0, 0, 0, 0]; g.players.forEach((p) => { p.passedHu = 0; p.noChi = new Set(); p.noPeng = new Set(); p.score = 0; });
    g.players[1].hand = cnt(D0.hand); g.players[1].melds = [];
    const res = (await g.react(2, D0.card, 'discard')).win;
    eq('冷江 大炮 (D0 on the dealer\'s first discard, with 一块匾): 100 on both sides', [res.h.hu, res.mingtang.names.map((n) => n.name).sort(), res.unit, res.pays], [27, ['一块匾', '地胡'].sort(), 100, [0, 100, -100]]); }
  // 地胡 through playRound: the dealer (seat 0) is dealt two 提 (十十十十 拾拾拾拾) and discards nothing, so the round's first card is the 六 that seat 1 flips. A wins on it
  // as seat 1 (its own flip) or as seat 2 (seat 1's flip): 地胡 (大炮) 100, no 自摸 on top, and nobody loses anything, since nobody discarded the card.
  // Only with openingBu off: as 冷江 is played the dealer draws and discards, see the next block.
  { const TWO_TI = [9, 9, 9, 9, 19, 19, 19, 19, 6, 6, 11, 11, 16, 16, 0, 2, 3, 4, 13, 14], JUNK = [0, 0, 1, 1, 2, 2, 7, 7, 10, 11, 12, 13, 14, 15, 16, 17, 17, 18, 18, 6];
    const diRound = async (seats, yes) => {
      const discards = [], g = new E.Game({ askHu: async (p) => p === yes, askPeng: async () => false, askChi: async () => null, askPao: async () => true, askDiscard: async (p, o) => { discards.push(p); return o[0]; }, event: async () => {} }, { mode: 'lengjiang', paoCap: 100, openingBu: false });
      const order = []; for (let k = 0; k < 20; k++) for (const h of seats) order.push(h[k]);
      order.push(15, 5);          // the dealer's 21st card (陆), then the 六 seat 1 flips
      g.dealer = 0; g.rng = kit.stackedDeck(order);
      return { res: await g.playRound(), discards, g };
    };
    let t = await diRound([TWO_TI, LJ.A.hand, JUNK], 1);
    eq('冷江 地胡 through playRound: the dealer has two 提 and discards nothing, seat 1 wins on its own flip of the round\'s first card: 100, no 自摸, nobody pays',
      [t.discards, t.res.winner, t.res.src, t.res.h.hu, t.res.mingtang.names.map((n) => n.name), t.res.unit, t.res.pays, t.g.nFlips], [[], 1, 'self', 15, ['地胡', '一点珠'], 100, [0, 100, 0], 1]);
    t = await diRound([TWO_TI, JUNK, LJ.A.hand], 2);
    eq('冷江 地胡 through playRound: seat 2 wins on the round\'s first card, which seat 1 flips: 100, nobody pays',
      [t.discards, t.res.winner, t.res.src, t.res.from, t.res.mingtang.names.map((n) => n.name), t.res.unit, t.res.pays], [[], 2, 'flip', 1, ['地胡', '一点珠'], 100, [0, 0, 100]]); }
  // 起手补牌 (openingBu, 冷江 only), through playRound with a stacked deck. The rule, written out by hand: a seat dealt k 提 (k >= 2) draws k - 1 cards, the dealer too; the cards come
  // off the far end of the deck (the card that would have been flipped last), the dealer draws first, then the others in seat order; the dealer may win on the card it draws, as 天胡
  // (100, or 200 with any other 名堂), and otherwise discards the round's first card; a seat that is waiting after its draw wins on that card as 地胡 (100, the dealer loses 100; 放炮封顶 200 with another 名堂: 200 and 200).
  //   DP 一一一一 壹壹壹壹 (9 + 12 = 21 胡) 六七八 陆柒捌 三四五 叁肆伍 九, waiting for 九; two red cards in two mixed 门子: no 名堂
  //   D1 the same with 肆伍陆 for 陆柒捌: 七 is the only red card (一点珠)
  //   S  二二二二 贰贰贰贰 (21 胡) 三四五 六七八 叁肆伍 陆柒捌: twelve cards beside the 提, one short; with a 玖 it waits for 玖
  { const T = kit.cards, NINE = T('九')[0], NINEB = T('玖')[0];
    const DP = '一一一一壹壹壹壹六七八陆柒捌三四五叁肆伍', D1 = '一一一一壹壹壹壹六七八肆伍陆三四五叁肆伍', S = '二二二二贰贰贰贰三四五六七八叁肆伍陆柒捌';
    // seats: the hands dealt (20 cards; a shorter one is filled up with cards nobody else needs), shown: the dealer's 21st card, end: the far end of the deck, the last card first.
    // Seat 0 is the dealer. o.hu(p, card): the answer to 胡; o.discard: what the dealer discards first; o.top: the cards flipped first; o.on: play on after the first card (otherwise it stops there); o.opts; o.empty: the deck is empty after the deal
    const open = async (seats, shown, end, o) => {
      o = o || {};
      const left = Array(20).fill(4), hs = seats.map(T), tail = T(end), top = T(o.top || ''), take = (t) => { if (--left[t] < 0) throw new Error('more than four of card ' + t); return t; };
      [].concat(...hs, T(shown), tail, top).forEach(take);
      for (const h of hs) for (let t = 0; h.length < 20; t = (t + 7) % 20) if (left[t] && h.filter((x) => x === t).length < 2) h.push(take(t));
      const order = []; for (let k = 0; k < 20; k++) for (const h of hs) order.push(h[k]);
      const mid = []; for (let t = 0; t < 20; t++) for (let k = 0; k < left[t]; k++) mid.push(t);
      order.push(T(shown)[0], ...top, ...mid, ...tail.slice().reverse());
      const STOP = new Error('stop'), ev = [], asked = []; let g, first = null, res = null;
      const io = { askHu: async (p, h, c) => { asked.push([p, h.hu, c]); return o.hu ? o.hu(p, c) : true; }, askPeng: async () => false, askChi: async () => null, askPao: async () => true,
        askDiscard: async (p, c) => { if (first === null) { first = { p, size: E.total(g.players[p]), deck: g.deck.slice(), hands: g.players.map((x) => x.hand.slice()), passed: g.players.map((x) => x.passedHu) }; if (o.discard) return T(o.discard)[0]; } return c[c.length - 1]; },
        event: async (type, d) => { if (type === 'deal' && o.empty) g.deck.length = 0; ev.push(type + (d.p == null ? '' : d.p) + (d.kind ? ':' + d.kind : '')); if (!o.on && (type === 'flip' || type === 'drop')) throw STOP; } };
      g = new E.Game(io, Object.assign({ mode: 'lengjiang', paoCap: 100 }, o.opts)); g.dealer = 0; g.rng = kit.stackedDeck(order);
      try { res = await g.playRound(); } catch (e) { if (e !== STOP) throw e; }
      return { g, res, ev, asked, first, order };
    };
    const won = (t) => t.res && [t.res.type, t.res.winner, t.res.src, t.res.from, t.res.h.hu, t.res.mingtang.names.map((n) => n.name), t.res.unit, t.res.pays];
    const TI2 = ['deal', 'meld0:ti', 'meld0:ti', 'buzhang0'], n = '冷江 起手补牌: ';
    let t = await open([DP, '', ''], '九', '九');
    eq(n + 'the dealer has two 提, the last card of the deck completes the hand: asked once, 天胡 100, nobody pays', [t.ev, t.asked, won(t)], [TI2.concat('win'), [[0, 21, NINE]], ['win', 0, 'self', 0, 21, ['天胡'], 100, [100, 0, 0]]]);
    eq(n + 'that win took one card off the deck and leaves 18', t.g.deck.length, 18);
    t = await open([D1, '', ''], '九', '九');
    eq(n + '天胡 on the drawn card with 一点珠: 200', won(t), ['win', 0, 'self', 0, 21, ['天胡', '一点珠'], 200, [200, 0, 0]]);
    t = await open([DP, '', ''], '九', '玖', { top: '九', discard: '玖' });
    eq(n + 'the card comes off the far end, not the top (九 is on top, 玖 is last): no win, the dealer discards first', [t.ev, t.asked], [TI2.concat('discard0', 'drop0'), []]);
    eq(n + 'the dealer has 22 cards when it is asked for its discard, 玖 among them; 18 are left, 九 still on top', [t.first.p, t.first.size, t.first.hands[0][NINEB], t.first.deck.length, t.first.deck[17]], [0, 22, 1, 18, NINE]);
    t = await open([DP, '', ''], '九', '九', { hu: () => false });
    eq(n + 'the dealer says no to the 天胡: it discards and play goes on; no 过胡 mark, no penalty', [t.ev, t.asked, t.first.passed, t.g.players.map((p) => p.score)], [TI2.concat('discard0', 'drop0'), [[0, 21, NINE]], [0, 0, 0], [0, 0, 0]]);
    // three 提: two cards. 一一一一 壹壹壹壹 九九九九 (30 胡: 大卡胡) 三四五 叁肆伍 陆柒 六: 捌 makes 陆柒捌, the second 六 the pair; 柒 is the only red card
    t = await open(['一一一一壹壹壹壹九九九九三四五叁肆伍陆柒', '', ''], '六', '捌六');
    eq(n + 'three 提: two cards are drawn, the second completes the hand; 天胡 with 大卡胡 and 一点珠 200', [t.ev, t.asked, won(t)], [['deal', 'meld0:ti', 'meld0:ti', 'meld0:ti', 'buzhang0', 'buzhang0', 'win'], [[0, 30, T('六')[0]]], ['win', 0, 'self', 0, 30, ['天胡', '一点珠', '大卡胡'], 200, [200, 0, 0]]]);
    t = await open(['一一一一壹壹壹壹九九九九三四五叁肆伍陆柒', '', ''], '六', '捌拾', { discard: '拾' });
    eq(n + 'three 提 and no win: 23 cards at the first discard', [t.ev, t.first.size, t.first.deck.length], [['deal', 'meld0:ti', 'meld0:ti', 'meld0:ti', 'buzhang0', 'buzhang0', 'discard0', 'drop0'], 23, 17]);
    // the drawn card is the fourth of a 坎: a third 提, so one more card is drawn, and the dealer still owes its discard
    t = await open(['一一一一壹壹壹壹九九九三四五叁肆伍陆柒八', '', ''], '六', '九拾', { discard: '拾' });
    eq(n + 'the drawn card makes a third 提: another card is drawn, then the discard', [t.ev, t.first.size, t.first.hands[0][NINE], t.first.deck.length], [TI2.concat('meld0:ti', 'buzhang0', 'discard0', 'drop0'), 23, 0, 17]);
    // 闲家
    t = await open(['玖三四五', S, ''], '五', '玖', { discard: '玖' });
    eq(n + 'a non-dealer with two 提 draws the last card, waits, and wins on the dealer\'s first discard: 地胡 100, the dealer loses 100',
      [t.ev, won(t).slice(0, 5), t.res.mingtang.names[0].name, t.res.unit, t.res.pays], [['deal', 'meld1:ti', 'meld1:ti', 'buzhang1', 'discard0', 'win'], ['win', 1, 'discard', 0, 21], '地胡', 100, [-100, 100, 0]]);
    t = await open([DP, S, ''], '九', '拾玖', { hu: (p) => p === 1, discard: '拾' });
    eq(n + 'dealer and non-dealer have two 提 each: the dealer draws first (the last card, 拾), then seat 1 (the one before it, 玖)', [t.ev.slice(0, 9), t.first.hands[0][T('拾')[0]], t.first.hands[1][NINEB], t.first.deck.length], [['deal', 'meld0:ti', 'meld0:ti', 'buzhang0', 'meld1:ti', 'meld1:ti', 'buzhang1', 'discard0', 'drop0'], 1, 1, 17]);
    t = await open([DP.replace('捌', '玖'), S, ''], '九', '拾玖', { discard: '玖' });
    eq(n + 'both drew, the dealer\'s first discard is the card seat 1 waits for: 地胡 100, the dealer loses 100', [won(t).slice(0, 5), t.res.mingtang.names[0].name, t.res.unit, t.res.pays], [['win', 1, 'discard', 0, 21], '地胡', 100, [-100, 100, 0]]);
    // the dealer's hand wins as dealt (15 胡) and the dealer says no: no discard was declined, so 冷江 leaves no 过胡 mark, and the dealer is asked again when it flips the same card later
    { const WAIT9 = '一一一一壹壹壹二三四五六七叁肆伍陆柒捌九', later = (opts) => { let k = 0; return open([WAIT9, '', ''], '九', '玖', { hu: () => k++ > 0, discard: '九', top: '拾十九', on: true, opts }); };
      t = await later();
      eq(n + '天胡 declined, then the dealer flips the card it waits for at the same 15 胡: asked again, wins', [t.first.passed[0], t.asked, t.ev.filter((x) => /^(flip|win)/.test(x)), t.res.winner, t.res.src], [0, [[0, 15, NINE], [0, 15, NINE]], ['flip1', 'flip2', 'flip0', 'win'], 0, 'self']);
      t = await later({ flipPassFree: false });
      eq(n + 'with flipPassFree off (as in 祁东) a declined 天胡 is a 过胡: not asked at 15 胡 again', [t.first.passed[0], t.asked.filter((x) => x[1] === 15).length], [15, 1]); }
    // is the card the dealer draws the round's first card? No: it goes into the hand and nobody sees it. The first card is the dealer's first discard, and only that one is 地胡
    // (our own reading, see docs/rules.md). A2 is a 15 胡 一点珠 hand that waits for 六 as dealt; the dealer has 十十十十 拾拾拾拾 and draws.
    const D2 = '十十十十拾拾拾拾六六贰贰柒柒一三四五肆伍', A2 = '一二三壹壹壹叁叁叁四五肆伍陆八八捌九九玖';
    t = await open([D2, A2, ''], '陆', '六', { discard: '六' });
    eq(n + 'after the dealer\'s draw its first discard is still the round\'s first card: the next seat wins it as 地胡 100, the dealer loses 100', [t.ev, won(t)], [TI2.concat('discard0', 'win'), ['win', 1, 'discard', 0, 15, ['地胡', '一点珠'], 100, [-100, 100, 0]]]);
    t = await open([D2, A2, ''], '陆', '六', { discard: '六', opts: { paoCap: 200 } });
    eq(n + 'the same with 放炮封顶 200: 地胡 with 一点珠 is 200, the dealer loses 200', won(t), ['win', 1, 'discard', 0, 15, ['地胡', '一点珠'], 200, [-200, 200, 0]]);
    t = await open([D2, '', A2], '陆', '六', { discard: '六' });
    eq(n + 'the same for the seat after that', won(t), ['win', 2, 'discard', 0, 15, ['地胡', '一点珠'], 100, [-100, 0, 100]]);
    t = await open([D2, A2, ''], '陆', '玖', { discard: '玖', top: '六', on: true });
    eq(n + 'nobody wants that discard, the next seat wins on its own flip, the second card: no 地胡, 15 × 2 × 2', [t.ev, won(t)], [TI2.concat('discard0', 'drop0', 'flip1', 'win'), ['win', 1, 'self', 1, 15, ['一点珠', '自摸'], 60, [0, 60, 0]]]);
    t = await open([DP, S, ''], '九', '九玖');
    eq(n + 'the dealer wins on its card before anybody else draws', [t.ev, t.res.winner, t.g.players[1].melds.length], [TI2.concat('win'), 0, 0]);
    t = await open([DP, '', ''], '九', '九', { empty: true });
    eq(n + 'no card left to draw: a drawn round, the dealer loses 10', [t.ev, t.res], [['deal', 'meld0:ti', 'meld0:ti', 'huang'], { type: 'huang', pays: [-10, 0, 0] }]);
    t = await open(['一一一一三四五六七八', '', ''], '九', '玖', { discard: '九' });
    eq(n + 'one 提: nobody draws', [t.ev.slice(0, 3), t.first.size, t.first.deck.length], [['deal', 'meld0:ti', 'discard0'], 21, 19]);
    t = await open([DP, '', ''], '九', '九', { opts: { openingBu: false } });
    eq(n + 'switched off for a game: the dealer neither draws nor discards, seat 1 flips', [t.ev, t.asked], [['deal', 'meld0:ti', 'meld0:ti', 'flip1'], []]);
    { const old = new E.Game({}, { mode: 'lengjiang' }).save({ type: 'end' }); delete old.flat.openingBu; const oq = new E.Game({}, { mode: 'qidong' }).save({ type: 'end' }); delete oq.flat.openingBu;
      eq(n + 'a save written before the rule existed takes it up in 冷江, and not in 祁东', [E.Game.load({}, old).openingBu, E.Game.load({}, oq).openingBu], [true, false]); } }
  // 谁的累计满或超过 100，这一局结算: the 胡息 add up over real rounds; 99 is not enough, 100 is, above 100 is
  { let t = await play('A', 'self', false, [0, 39, 0]);
    eq('冷江 累计: 39 + 60 = 99 does not end the match', [t.g.players.map((p) => p.score), t.g.matchOver()], [[0, 99, 0], false]);
    t = await play('A', 'self', false, [0, 40, 0]);
    eq('冷江 累计: 40 + 60 = 100 ends the match', [t.g.players.map((p) => p.score), t.g.matchOver()], [[0, 100, 0], true]);
    t = await play('B', 'discard', false, [0, 70, 0]);
    eq('冷江 累计: 70 + 40 = 110 ends the match (the discarder is at -40)', [t.g.players.map((p) => p.score), t.g.matchOver()], [[0, 110, -40], true]);
    t = await play('A', 'discard', false, [99, 20, 99]);
    eq('冷江 累计: the others on 99 and 99 - 30, the winner on 20 + 30: nobody has 100, no settlement', [t.g.players.map((p) => p.score), t.g.matchOver()], [[99, 50, 69], false]);
    t = await play('C', 'discard', false, [0, 0, 0]);
    eq('冷江 累计: one 大卡胡 from 0 ends the match at once', [t.g.players.map((p) => p.score), t.g.matchOver()], [[0, 100, -100], true]); }
  console.log(bad ? bad + ' failure(s)' : 'mingtang: all checks passed');
  if (bad) process.exit(1);
})();
