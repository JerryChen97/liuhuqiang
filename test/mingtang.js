// Unit checks of the 娄底放炮罚 pieces: each 名堂 on a hand-built winning hand, how they stack, the 200 cap, and the
// match settlement (the worked example from the Zhihu write-up). Exits 1 on any failure.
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
eq('一点红 (exactly one red card)', ids(r), ['yidianhong']); eq('一点红 ×2', r.x, 34);
r = mt(pad([G('seq', [1, 6, 9], 3), G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('seq', [3, 4, 5]), G('pair', [8, 8])], 17));
eq('一块匾 (one all-red 门子)', ids(r), ['yikuaibian']); eq('一块匾 ×2', r.x, 34);
r = mt(pad([G('kan', [1, 1, 1], 3), G('pair', [11, 11]), G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('seq', [13, 14, 15])], 17));
eq('two red 门子 is not 一块匾', ids(r).includes('yikuaibian'), false);
r = mt(pad([G('pair', [1, 1]), G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('seq', [3, 4, 5]), G('kan', [17, 17, 17], 6)], 17));
eq('a red pair alone is not 一块匾 (sources disagree; see README)', ids(r).includes('yikuaibian'), false);
r = mt(pad([G('seq', [0, 1, 2], 3), G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('seq', [3, 4, 5]), G('pair', [8, 8])], 17));
eq('a mixed 门子 (一二三) is 一点红, not 一块匾', ids(r), ['yidianhong']);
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
const g3 = new E.Game({}, { mode: 'loudi', xing: true });
eq('loudi settings', [g3.n, g3.deal, g3.minHu, g3.huDiscard, g3.mustHuDiscard, g3.mingPao, g3.xing, g3.scoring], [3, 20, 15, true, true, true, false, 'fangpao']);
const gl = new E.Game({}, { mode: 'lengjiang' });
eq('lengjiang is unchanged', [gl.scoring, gl.mustHuDiscard, gl.mingPao, gl.xing, gl.matchOver()], ['share', false, false, false, false]);
const gq = new E.Game({}, { mode: 'qidong' });
eq('qidong is unchanged', [gq.n, gq.scoring, gq.mustHuDiscard, gq.mingPao, gq.xing], [4, 'share', false, true, true]);
gq.players[0].score = 500; eq('只有放炮罚 ends a match on 100', gq.matchOver(), false);

// 100 胡 ends the match
g3.players.forEach((p, i) => { p.score = [99, 0, 0][i]; }); eq('99 does not end a match', g3.matchOver(), false);
g3.players[0].score = 100; eq('100 ends a match', g3.matchOver(), true);

// settlement: round every 胡息 to ten, take the lowest as 0, result = own x (players - 1) - the others
g3.players.forEach((p, i) => { p.score = [83, 66, 4][i]; });
let m = g3.settleMatch();
eq('Zhihu example: 80 / 70 / 0 -> +90 / +60 / -150', [m.a, m.final], [[80, 70, 0], [90, 60, -150]]);
g3.players.forEach((p, i) => { p.score = [105, -10, 40][i]; });
m = g3.settleMatch(); eq('rounds half up, negatives allowed', [m.a, m.final], [[120, 0, 50], [190, -170, -20]]);
eq('results cancel out', m.final.reduce((a, b) => a + b, 0), 0);
g3.players.forEach((p, i) => { p.score = [50, 50, 50][i]; });
eq('all equal settles to zero', g3.settleMatch().final, [0, 0, 0]);
g3.players.forEach((p, i) => { p.score = [83, 66, 4][i]; });
g3.newMatch(); eq('newMatch books the result and resets the match', [g3.players.map((p) => p.total), g3.players.map((p) => p.score), g3.matches], [[90, 60, -150], [0, 0, 0], 1]);

// who pays what: Game.win on hand-built hands
(async () => {
  const w = new E.Game({}, { mode: 'loudi' });
  w.deck = [5, 6, 7]; w.dealer = 0; w.nDiscards = 7;
  // 11 red cards and exactly 30 胡: 红胡 ×2 on top of 三十胡 = 200 (the cap)
  const big = pad([G('kan', [1, 1, 1], 3), G('kan', [6, 6, 6], 3), G('kan', [9, 9, 9], 3), G('seq', [0, 1, 2]), G('seq', [5, 6, 7]), G('seq', [2, 3, 4]), G('pair', [8, 8])], 30);
  const small = pad([G('kan', [0, 0, 0], 3), G('seq', [2, 3, 4]), G('seq', [4, 5, 6]), G('kan', [7, 7, 7], 3), G('seq', [12, 13, 14]), G('seq', [13, 14, 15]), G('pair', [8, 8])], 17); // 一点红, 34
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
  w.dealer = 2; w.nDiscards = 1; res = await w.win(1, small, 'discard', 2); eq('地胡 and 一点红 stack: 100 × 2, capped at 200', res.unit, 200);
  w.deck = []; w.nDiscards = 9; res = await w.win(1, small, 'flip', 2); eq('海底 on a flip: 34 × 2', res.unit, 68);
  w.players.forEach((p) => { p.score = 0; }); w.dealer = 1;
  res = await w.huang(); eq('黄庄: the dealer loses 10, nobody else', [res.pays, w.players.map((p) => p.score)], [[0, -10, 0], [0, -10, 0]]);
  console.log(bad ? bad + ' failure(s)' : 'mingtang: all checks passed');
  if (bad) process.exit(1);
})();
