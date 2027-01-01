// The pure display functions of view.js (what ui.js shows, worked out from the state of the game). Every expected value is WRITTEN OUT BY HAND below;
// nothing is computed by the function under test. The waits (ws) are written in the shape Game.ting gives them (see engine.js, ting).
//   1. VIEW.tingCells: which cells the 听牌 box shows, in which order, with which tag and look, and the "+N" place when they do not fit
//   2. VIEW.huWhy: the short reason under a 吃 / 碰 / 跑 question why the card on the table does not win (祁东 起胡 6, 冷江 起胡 15)
//   3. VIEW.svClean: what a saved result may hold (numbers, booleans, null, short plain strings, lists and plain objects; limits on depth, length, width, keys)
//   4. VIEW.turnPt, VIEW.turnBox: a place on the screen as the table sees it while the 横屏 button has turned it
// Usage: node test/view.js. Exits 1 on any failure.
'use strict';
const { check } = require('./kit.js');
const VIEW = require('../view.js');
const { eq, ok, done } = check();

// ---- 4. the turned table ----
// an upright screen 390 wide and 700 high; the phone is then held with its left edge up: the table's top left corner is the screen's bottom left one
{
  eq('turn: the corner at the bottom left is the table\'s top left', VIEW.turnPt(0, 700, 700), { x: 0, y: 0 });
  eq('turn: the corner at the top left is the table\'s top right', VIEW.turnPt(0, 0, 700), { x: 700, y: 0 });
  eq('turn: the corner at the bottom right is the table\'s bottom left', VIEW.turnPt(390, 700, 700), { x: 0, y: 390 });
  eq('turn: a point', VIEW.turnPt(300, 200, 700), { x: 500, y: 300 });
  eq('turn: a box, 40 wide and 90 high on the screen, is 90 wide and 40 high on the table', VIEW.turnBox({ left: 300, top: 200, right: 340, bottom: 290 }, 700), { left: 410, top: 300, right: 500, bottom: 340 });
}

// ---- 1. tingCells ----
// a wait: card c, copies left, the ways that win (ok), all: ok covers every way the rule set has; lack / passed when ok is empty
const W = (c, left, ok, more) => Object.assign({ c, left, ways: {}, ok, all: false, hu: 0, lack: 0, passed: false }, more || {});
{
  eq('ting: no waits', VIEW.tingCells([], 4, null), { cells: [], more: 0 });
  eq('ting: no waits, hot card', VIEW.tingCells([], 4, { c: 3, src: 'self' }), { cells: [], more: 0 });
  // every tag: all ways → none; each combination of WAYS; 过胡; 胡息 short
  const tags = [
    W(0, 2, ['self', 'flip', 'discard'], { all: true }),
    W(1, 2, ['self']), W(2, 2, ['flip']), W(3, 2, ['discard']),
    W(4, 2, ['self', 'flip']), W(5, 2, ['self', 'discard']), W(6, 2, ['flip', 'discard']),
  ];
  eq('ting: tags', VIEW.tingCells(tags, 30, null).cells.map((x) => x.tag), ['', '仅自摸', '仅别家翻', '仅打出', '仅翻出', '别家翻不胡', '仅别家']);
  // 冷江 with 放炮 off (huDiscard false): the ways are only self and flip, so self+flip is every way and has no tag
  eq('ting: self+flip with all (no 放炮)', VIEW.tingCells([W(7, 1, ['self', 'flip'], { all: true })], 6, null).cells, [{ c: 7, left: 1, tag: '', look: 'on' }]);
  // a combination WAYS does not know (all three ways without all) gets no tag, not "undefined"
  eq('ting: unknown combination', VIEW.tingCells([W(8, 1, ['self', 'flip', 'discard'])], 6, null).cells[0].tag, '');
  // not winning: 过胡, else the 胡息 missing
  eq('ting: 过胡 and short', VIEW.tingCells([W(9, 3, [], { passed: true, hu: 12 }), W(10, 1, [], { lack: 3 })], 6, null).cells,
    [{ c: 9, left: 3, tag: '过胡', look: 'off' }, { c: 10, left: 1, tag: '差 3 胡', look: 'off' }]);
  // order: winning waits first, each group keeping the order of ws
  const mixed = [W(1, 2, [], { lack: 2 }), W(4, 1, ['self'], { all: false }), W(2, 0, [], { passed: true }), W(11, 3, ['self', 'flip', 'discard'], { all: true }), W(15, 0, ['flip'])];
  eq('ting: order', VIEW.tingCells(mixed, 30, null).cells.map((x) => x.c), [4, 11, 15, 1, 2]);
  // look: a winning wait with no copy left is grey
  eq('ting: looks', VIEW.tingCells(mixed, 30, null).cells.map((x) => x.look), ['on', 'on', 'off', 'off', 'off']);
  // hot: ringed only when the card on the table is that wait and arrived by a way that wins
  eq('ting: hot by a winning way', VIEW.tingCells(mixed, 30, { c: 4, src: 'self' }).cells.map((x) => x.look), ['now', 'on', 'off', 'off', 'off']);
  eq('ting: hot by a way that does not win', VIEW.tingCells(mixed, 30, { c: 4, src: 'discard' }).cells.map((x) => x.look), ['on', 'on', 'off', 'off', 'off']);
  eq('ting: hot with no copy left is still ringed', VIEW.tingCells(mixed, 30, { c: 15, src: 'flip' }).cells.map((x) => x.look), ['on', 'on', 'now', 'off', 'off']);
  eq('ting: hot on a wait that does not win', VIEW.tingCells(mixed, 30, { c: 1, src: 'self' }).cells.map((x) => x.look), ['on', 'on', 'off', 'off', 'off']);
  eq('ting: hot on a card not waited for', VIEW.tingCells(mixed, 30, { c: 19, src: 'self' }).cells.map((x) => x.look), ['on', 'on', 'off', 'off', 'off']);
  // max: all fit (exactly max) → no "+N"; one too many → max - 1 cells and "+2"
  eq('ting: exactly max', VIEW.tingCells(mixed, 5, null).more, 0);
  eq('ting: exactly max, cells', VIEW.tingCells(mixed, 5, null).cells.length, 5);
  eq('ting: one over max', [VIEW.tingCells(mixed, 4, null).cells.map((x) => x.c), VIEW.tingCells(mixed, 4, null).more], [[4, 11, 15], 2]);
  eq('ting: max 2', [VIEW.tingCells(mixed, 2, null).cells.map((x) => x.c), VIEW.tingCells(mixed, 2, null).more], [[4], 4]);
  eq('ting: max 1', [VIEW.tingCells(mixed, 1, null).cells, VIEW.tingCells(mixed, 1, null).more], [[], 5]);
  // the ringed wait is not cut off: coming after the cells that fit, it takes the last of them and the wait it pushes out counts in "+N";
  // only a ringed wait moves, and with max 1 there is no cell for it
  eq('ting: ringed after the cut', VIEW.tingCells(mixed, 3, { c: 15, src: 'flip' }),
    { cells: [{ c: 4, left: 1, tag: '仅自摸', look: 'on' }, { c: 15, left: 0, tag: '仅别家翻', look: 'now' }], more: 3 });
  eq('ting: ringed after the cut, max 2', VIEW.tingCells(mixed, 2, { c: 15, src: 'flip' }), { cells: [{ c: 15, left: 0, tag: '仅别家翻', look: 'now' }], more: 4 });
  eq('ting: after the cut by a way that does not win', VIEW.tingCells(mixed, 3, { c: 15, src: 'self' }),
    { cells: [{ c: 4, left: 1, tag: '仅自摸', look: 'on' }, { c: 11, left: 3, tag: '', look: 'on' }], more: 3 });
  eq('ting: ringed after the cut, max 1', [VIEW.tingCells(mixed, 1, { c: 15, src: 'flip' }).cells, VIEW.tingCells(mixed, 1, { c: 15, src: 'flip' }).more], [[], 5]);
  // the desktop box (6 places) with 8 waits: five cells and "+3", the ringed wait among the five wherever it comes in ws
  const eight = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => W(c, 1, ['self', 'flip', 'discard'], { all: true }));
  const ring = (c) => { const v = VIEW.tingCells(eight, 6, { c, src: 'discard' }); return [v.cells.map((x) => x.c), v.cells.map((x) => x.look), v.more]; };
  eq('ting: 8 in 6, ringed in the last cell that fits', ring(4), [[0, 1, 2, 3, 4], ['on', 'on', 'on', 'on', 'now'], 3]);
  eq('ting: 8 in 6, ringed just after the cut', ring(5), [[0, 1, 2, 3, 5], ['on', 'on', 'on', 'on', 'now'], 3]);
  eq('ting: 8 in 6, ringed last of all', ring(7), [[0, 1, 2, 3, 7], ['on', 'on', 'on', 'on', 'now'], 3]);
  const before8 = JSON.stringify(eight); ring(7); eq('ting: input unchanged when the ringed wait moves', JSON.stringify(eight), before8);
  // the waits given are not changed
  const before = JSON.stringify(mixed); VIEW.tingCells(mixed, 2, { c: 4, src: 'self' }); eq('ting: input unchanged', JSON.stringify(mixed), before);
}

// ---- 2. huWhy ----
{
  // 祁东: 起胡 6, a discard may be won on
  const QD = { minHu: 6, huDiscard: true, passedHu: 0, dead: false, src: 'flip', shown: 0 };
  const q = (h, more) => VIEW.huWhy(h, Object.assign({}, QD, more));
  eq('hu: wins on a flip', q({ hu: 8 }), '');
  eq('hu: wins exactly at the line', q({ hu: 6 }), '');
  eq('hu: wins on a discard', q({ hu: 8 }, { src: 'discard' }), '');
  eq('hu: a discard with 放炮 off', q({ hu: 8 }, { src: 'discard', huDiscard: false }), '这张胡不了');
  eq('hu: a flip with 放炮 off still wins', q({ hu: 8 }, { huDiscard: false }), '');
  eq('hu: one short of the line', q({ hu: 5 }), '这张胡不了');
  eq('hu: short although the bar is full (a hand, but not enough)', q({ hu: 5 }, { shown: 9 }), '这张胡不了');
  eq('hu: no hand, bar full', q(null, { shown: 6 }), '胡息够了，但这张凑不成牌');
  eq('hu: no hand, bar one short', q(null, { shown: 5 }), '这张胡不了');
  eq('hu: no hand, empty bar', q(null), '这张胡不了');
  eq('hu: 过胡 at the same 胡息', q({ hu: 8 }, { passedHu: 8 }), '过胡了，这张胡不了');
  eq('hu: 过胡 above', q({ hu: 8 }, { passedHu: 12 }), '过胡了，这张胡不了');
  eq('hu: more than the 过胡 value', q({ hu: 9 }, { passedHu: 8 }), '');
  eq('hu: 死手', q({ hu: 8 }, { dead: true }), '这张胡不了');
  eq('hu: 死手 and 过胡', q({ hu: 8 }, { dead: true, passedHu: 8 }), '过胡了，这张胡不了');
  eq('hu: 死手, no hand, bar full', q(null, { dead: true, shown: 7 }), '胡息够了，但这张凑不成牌');
  eq('hu: short and 过胡 (the line comes first)', q({ hu: 4 }, { passedHu: 10 }), '这张胡不了');
  // 冷江 (three players): 起胡 15
  const LJ = { minHu: 15, huDiscard: true, passedHu: 0, dead: false, src: 'discard', shown: 0 };
  const l = (h, more) => VIEW.huWhy(h, Object.assign({}, LJ, more));
  eq('hu 冷江: at the line', l({ hu: 15 }), '');
  eq('hu 冷江: one short', l({ hu: 14 }), '这张胡不了');
  eq('hu 冷江: 6 胡息 is not enough there', l({ hu: 6 }, { src: 'flip' }), '这张胡不了');
  eq('hu 冷江: no hand, bar at the line', l(null, { shown: 15 }), '胡息够了，但这张凑不成牌');
  eq('hu 冷江: no hand, bar at the 祁东 line only', l(null, { shown: 6 }), '这张胡不了');
  eq('hu 冷江: 放炮 off', l({ hu: 20 }, { huDiscard: false }), '这张胡不了');
}

// ---- 3. svClean ----
{
  const c = (v) => { try { return VIEW.svClean(v, 0); } catch (e) { return 'throws ' + e.message; } };
  eq('clean: null', c(null), null);
  ok('clean: undefined becomes null', c(undefined) === null);
  eq('clean: booleans', [c(true), c(false)], [true, false]);
  eq('clean: numbers', [c(0), c(-3), c(2.5), c(1e9)], [0, -3, 2.5, 1e9]);
  eq('clean: NaN', c(NaN), 'throws number');
  eq('clean: Infinity', c(-Infinity), 'throws number');
  eq('clean: plain strings', [c(''), c('win'), c('qd_2'), c('祁东六胡抢'), c('abcdefghijklmnop')], ['', 'win', 'qd_2', '祁东六胡抢', 'abcdefghijklmnop']);
  eq('clean: 17 characters', c('abcdefghijklmnopq'), 'throws string');
  eq('clean: markup', c('<b>'), 'throws string');
  eq('clean: a space', c('a b'), 'throws string');
  eq('clean: a minus sign', c('-1'), 'throws string');
  eq('clean: a quote', c('a"'), 'throws string');
  eq('clean: a function', c(() => 1), 'throws shape');
  eq('clean: a bigint', c(BigInt(1)), 'throws shape');
  // depth: the top is 0; a list or object deeper than 8 throws, a plain value at depth 9 is fine
  const nest = (k) => { let v = 1; for (let i = 0; i < k; i++) v = [v]; return v; };
  eq('clean: 9 lists deep', JSON.stringify(c(nest(9))), JSON.stringify(nest(9)));
  eq('clean: 10 lists deep', c(nest(10)), 'throws shape');
  eq('clean: 10 objects deep', c(JSON.parse('{"a":'.repeat(10) + '1' + '}'.repeat(10))), 'throws shape');
  eq('clean: 120 long', c(Array(120).fill(1)).length, 120);
  eq('clean: 121 long', c(Array(121).fill(1)), 'throws long');
  const wide = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => ['k' + i, i]));
  eq('clean: 40 keys', Object.keys(c(wide(40))).length, 40);
  eq('clean: 41 keys', c(wide(41)), 'throws wide');
  eq('clean: keys', c({ a: 1, a_1: 2, ['b'.repeat(20)]: 3 }), { a: 1, a_1: 2, ['b'.repeat(20)]: 3 });
  eq('clean: a key of 21', c({ ['b'.repeat(21)]: 1 }), 'throws key');
  eq('clean: a key starting with a digit', c({ '1a': 1 }), 'throws key');
  eq('clean: a key starting with _', c({ _a: 1 }), 'throws key');
  eq('clean: __proto__ as a key', c(JSON.parse('{"__proto__":{"x":1}}')), 'throws key');
  eq('clean: a key with a dash', c({ 'a-b': 1 }), 'throws key');
  eq('clean: undefined inside', c({ a: undefined, b: [undefined] }), { a: null, b: [null] });
  eq('clean: a bad value deep inside', c({ a: [{ b: [1, '<'] }] }), 'throws string');
  // a saved result as the page keeps it comes back the same, and as a copy
  const res = { type: 'win', winner: 0, from: 2, pays: [30, -10, -10, -10], h: { hu: 12, groups: [{ kind: 'kan', cards: [3, 3, 3], hu: 3 }] }, qd: { fan: 2, names: ['红胡'] }, also: [] };
  const got = c(res);
  eq('clean: a result', got, res);
  ok('clean: a copy, not the same object', got !== res && got.h !== res.h && got.pays !== res.pays);
  res.pays[0] = 99; eq('clean: the copy does not follow the original', got.pays[0], 30);
}

done({ name: 'view.js' });
