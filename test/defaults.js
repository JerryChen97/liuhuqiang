// The defaults the game ships with, pinned by value. Every expected value is WRITTEN OUT BELOW; nothing here is read from
// engine.js and compared with itself. Other checks (flow.js, ting.js, ui.js ...) take the settings of a game from the engine
// (g.mingPao, g.minHu, g.n, MODES[id].huDiscard ...), so when somebody changes a default by accident they follow it and stay green:
// this file is what goes red. Changing a default on purpose means changing the number here in the same commit, and it should be a decision of the maintainer's:
// CLAUDE.md names mingPao (打明跑, on in both) and dealerDoubleTiDraw (off) as switches whose defaults nobody changes on their own.
//  1. MODES.qidong and MODES.lengjiang, field by field, and no field that is not listed here (a new option has to be pinned before it can go in).
//  2. What `new Game(io)` and `new Game(io, { mode })` make of them: the same numbers on the game itself, plus the game's own defaults: xingBonus 1,
//     dealerDoubleTiDraw false, the 放炮罚 numbers a rule set without them falls back to.
//  3. The default rule set is 祁东, and a game that is given nothing but a mode takes every setting from that mode.
// The start page's own initial values (U.pick, U.fang, U.must, U.ming, U.pao, U.multi) need a browser: test/ui.js, "start switches" (first look, nothing tapped).
// Usage: node test/defaults.js. Exits 1 on any failure.
'use strict';
const E = require('../engine.js');
const { eq, done } = require('./kit.js').check();

// ---- 1. the table of rule sets
const MODE_WANT = {
  qidong: { n: 4, deal: 14, minHu: 6, huDiscard: true, mustHuDiscard: false, xing: true, mingPao: true, paoAuto: true, multiHu: true, scoring: 'share' },
  lengjiang: { n: 3, deal: 20, minHu: 15, huDiscard: true, mustHuDiscard: false, xing: false, mingPao: true, mingPaoOnDiscard: true, paoAuto: true, multiHu: false, scoring: 'fangpao', matchTarget: 100, cap: 200, huangPenalty: 10, passPenalty: 30, paoCap: 100, lastTileHuOnly: true, flipPassFree: true, openingBu: true }      // 放炮不胡罚 (provisional): a drawn round costs the dealer 10, saying no to a discard that wins costs 30
};
eq('the rule sets, in the order the start page lists them', Object.keys(E.MODES), ['qidong', 'lengjiang']);
for (const id of Object.keys(MODE_WANT)) {
  const m = E.MODES[id] || {}, want = MODE_WANT[id];
  eq('MODES.' + id + '.id', m.id, id);
  eq('MODES.' + id + ' has a name', typeof m.name === 'string' && m.name.length > 0, true);
  for (const k of Object.keys(want)) eq('MODES.' + id + '.' + k, m[k], want[k]);
  eq('MODES.' + id + ' has no field this file does not pin', Object.keys(m).filter((k) => k !== 'id' && k !== 'name' && !(k in want)), []);
}

// ---- 2. the game that is made from each of them. io is not used until a round is played.
const GAME_WANT = {
  qidong: { n: 4, deal: 14, minHu: 6, huDiscard: true, mustHuDiscard: false, xing: true, mingPao: true, paoAuto: true, multiHu: true, scoring: 'share', matchTarget: 100, cap: 200, huangPenalty: 0, passPenalty: 0, paoCap: 100, lastTileHuOnly: false, flipPassFree: false, openingBu: false, xingBonus: 1, dealerDoubleTiDraw: false },
  lengjiang: { n: 3, deal: 20, minHu: 15, huDiscard: true, mustHuDiscard: false, xing: false, mingPao: true, paoAuto: true, multiHu: false, scoring: 'fangpao', matchTarget: 100, cap: 200, huangPenalty: 10, passPenalty: 30, paoCap: 100, lastTileHuOnly: true, flipPassFree: true, openingBu: true, xingBonus: 1, dealerDoubleTiDraw: false }
};
for (const id of Object.keys(GAME_WANT)) {
  const g = new E.Game({}, { mode: id });
  for (const k of Object.keys(GAME_WANT[id])) eq('new Game(io, { mode: ' + id + ' }).' + k, g[k], GAME_WANT[id][k]);
  eq('new Game(io, { mode: ' + id + ' }) seats ' + GAME_WANT[id].n + ' players', g.players.length, GAME_WANT[id].n);
  eq('new Game(io, { mode: ' + id + ' }).mode.id', g.mode.id, id);
  // the copy of the settings kept in g.mode (the page reads G.mode.huDiscard, .mingPao, .paoAuto ...) says the same as the game
  for (const k of ['huDiscard', 'mustHuDiscard', 'xing', 'mingPao', 'paoAuto', 'multiHu', 'scoring']) eq('new Game(io, { mode: ' + id + ' }).mode.' + k, g.mode[k], GAME_WANT[id][k]);
}

// ---- 3. no options at all: the default rule set is 祁东, and the game's own two switches are off / one
const g0 = new E.Game({});
eq('new Game(io) is 祁东', g0.mode.id, 'qidong');
for (const k of Object.keys(GAME_WANT.qidong)) eq('new Game(io).' + k, g0[k], GAME_WANT.qidong[k]);
eq('new Game(io).dealerDoubleTiDraw is off (CLAUDE.md: nobody changes it on their own)', g0.dealerDoubleTiDraw, false);
eq('new Game(io).xingBonus is 1', g0.xingBonus, 1);
eq('new Game(io).mingPao is on in 祁东 (CLAUDE.md: nobody changes it on their own)', g0.mingPao, true);
// an option that is given wins over the rule set, and only for that game
const g1 = new E.Game({}, { mode: 'qidong', mingPao: false, dealerDoubleTiDraw: true, xingBonus: 2, paoAuto: false });
eq('options given to one game: mingPao, dealerDoubleTiDraw, xingBonus, paoAuto', [g1.mingPao, g1.dealerDoubleTiDraw, g1.xingBonus, g1.paoAuto], [false, true, 2, false]);
eq('options given to one game do not change MODES', [E.MODES.qidong.mingPao, E.MODES.qidong.paoAuto], [true, true]);
eq('冷江 has no 翻醒 even when a game asks for it (放炮罚 has none)', new E.Game({}, { mode: 'lengjiang', xing: true }).xing, false);
// 一炮多响: on in 祁东, off in 冷江 (the local rule there has none), and a game may switch it either way
eq('new Game(io).multiHu is on, off in 冷江; a game that says false has it off, a 冷江 game that says true has it on', [g0.multiHu, new E.Game({}, { mode: 'lengjiang' }).multiHu, new E.Game({}, { multiHu: false }).multiHu, new E.Game({}, { multiHu: false }).mode.multiHu, new E.Game({}, { mode: 'lengjiang', multiHu: true }).multiHu, new E.Game({}, { mode: 'lengjiang', multiHu: true }).mode.multiHu], [true, false, false, false, true, true]);
eq('options given to one game do not change MODES: 一炮多响', [E.MODES.qidong.multiHu, E.MODES.lengjiang.multiHu], [true, false]);
// 放炮不胡罚 is 冷江's: 祁东 has no penalty for a declined discard, also when a game asks for one; a 冷江 game may switch both off
eq('passPenalty: 祁东 0 whatever is asked, 冷江 30, a 冷江 game that says 0 has 0; huangPenalty of such a game 0', [new E.Game({}, { passPenalty: 30 }).passPenalty, new E.Game({}, { mode: 'lengjiang' }).passPenalty, new E.Game({}, { mode: 'lengjiang', passPenalty: 0, huangPenalty: 0 }).passPenalty, new E.Game({}, { mode: 'lengjiang', passPenalty: 0, huangPenalty: 0 }).huangPenalty, 'passPenalty' in E.MODES.qidong], [0, 30, 0, 0, false]);
eq('a game made afterwards starts from the defaults again', [new E.Game({}).mingPao, new E.Game({}).dealerDoubleTiDraw, new E.Game({}).xingBonus, new E.Game({}).paoAuto], [true, false, 1, true]);
// the last card of the deck and a declined flip: 冷江's own two rules, and a game may switch them
eq('lastTileHuOnly and flipPassFree switched for one game', [E.MODES.qidong, E.MODES.lengjiang].map((m) => { const g = new E.Game({}, { mode: m.id, lastTileHuOnly: !m.lastTileHuOnly, flipPassFree: !m.flipPassFree }); return [g.lastTileHuOnly, g.flipPassFree]; }), [[true, true], [false, false]]);

// 放炮封顶: 100 or 200 for one game, and nothing else of the rule set moves
eq('paoCap given to one 冷江 game', [100, 200].map((v) => { const g = new E.Game({}, { mode: 'lengjiang', paoCap: v }); return [g.paoCap, g.cap]; }), [[100, 200], [200, 200]]);

process.exit(done({ name: 'defaults' }));
