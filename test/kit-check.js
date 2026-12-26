// Checks of test/kit.js itself (a second or so). Every expected value is written out here by hand.
// This file does not use kit.check for its own checks (a broken eq would pass everything here too): eq, ok and fail below are written out on their own.
// kit.check is checked on a counter of its own whose FAIL lines are caught and not printed. Usage: node test/kit-check.js. Exits 1 on any failure.
'use strict';
const kit = require('./kit.js'), E = kit.E;
let checks = 0, fails = 0;
const fail = (...a) => { fails++; console.log('FAIL', ...a); };
const eq = (name, got, want) => { checks++; const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) fail(name + ': got ' + a + ', want ' + b); };
const ok = (name, cond, ...more) => { checks++; if (!cond) fail(name, ...more); };
const throws = (f) => { try { f(); return false; } catch (e) { return true; } };

// ---- check() with CASE: only the checks whose name contains it are run, counted and printed; the others pass without counting ----
{
  const log = console.log, lines = [], exitBefore = process.exitCode, caseBefore = process.env.CASE;
  console.log = (...a) => lines.push(a.join(' '));
  let r;
  try {
    process.env.CASE = 'QD.hei';
    const c = kit.check();
    r = { e1: c.eq('[QD.hei] wrong', 1, 2), e2: c.eq('[QD.dahong] wrong, filtered out', 1, 2), o1: c.ok('[QD.hei] right', true), o2: c.ok('other, filtered out', false) };
    r.counts = [c.checks, c.fails];
  } finally { console.log = log; process.exitCode = exitBefore; if (caseBefore === undefined) delete process.env.CASE; else process.env.CASE = caseBefore; }
  eq('check with CASE: eq and ok return whether it passed; a filtered-out check counts as passed', [r.e1, r.e2, r.o1, r.o2], [false, true, true, true]);
  eq('check with CASE: only the matching checks are counted', r.counts, [2, 1]);
  eq('check with CASE: only the matching failure is printed', lines, ['FAIL [QD.hei] wrong: got 1, want 2']);
}

// ---- check(): counts, FAIL lines, limit, width, done's lines and exit code ----
{
  const log = console.log, lines = [], exitBefore = process.exitCode;
  console.log = (...a) => lines.push(a.join(' '));
  let r;
  try {
    const c = kit.check({ limit: 2, width: 5 });
    r = { e1: c.eq('same', { a: [1, 2] }, { a: [1, 2] }), e2: c.eq('differs', [1, 2, 3, 4], [1, 2]), o1: c.ok('true', 1 === 1), o2: c.ok('false', false, 'more', 7) };
    c.fail('third, not printed'); c.eq('fourth, not printed', 1, 2);
    r.counts = [c.checks, c.fails]; r.code = c.done(); r.code2 = c.done({ name: 'x' }); r.custom = c.done((n, f) => 'n=' + n + ' f=' + f);
    const good = kit.check(); good.eq('a', 'x', 'x'); r.goodCode = good.done({ name: 'good' }); r.goodDefault = good.done();
    r.exitCode = process.exitCode;
  } finally { console.log = log; process.exitCode = exitBefore; }
  eq('check: eq and ok return whether the check passed', [r.e1, r.e2, r.o1, r.o2], [true, false, true, false]);
  eq('check: five checks (eq and ok count, fail does not), four failures', r.counts, [5, 4]);
  eq('check: FAIL lines (only the first two printed, got and want cut to 5 characters), then the summary lines', lines, [
    'FAIL differs: got [1,2,, want [1,2]', 'FAIL false more 7',
    '5 checks, 4 failures', '4 failure(s) in 5 checks', 'n=5 f=4', 'good: all 1 checks passed', '1 checks, 0 failures']);
  eq('check: done returns 1 on failures, 0 without', [r.code, r.code2, r.goodCode], [1, 1, 0]);
  eq('check: done sets process.exitCode on failures', r.exitCode, 1);
}

// ---- cards and hands: the numbering of engine.js (E.cname) ----
eq('cards: 一..十 are 0..9', kit.cards('一二三四五六七八九十'), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
eq('cards: 壹..拾 are 10..19', kit.cards('壹贰叁肆伍陆柒捌玖拾'), [10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
eq('cards: spaces are ignored, the order is kept', kit.cards(' 拾一 壹十\t二 '), [19, 0, 10, 9, 1]);
eq('cards: every card number goes back to its name', Array.from({ length: 20 }, (_, t) => kit.cards(E.cname(t))[0]), Array.from({ length: 20 }, (_, t) => t));
eq('hand: counts per card', kit.hand('一二三 壹壹'), [1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
eq('hand: empty', kit.hand(''), Array(20).fill(0));
ok('cards: an unknown character throws (also the 小写 一 written as 1, and 两)', [() => kit.cards('一1'), () => kit.cards('两'), () => kit.hand('x')].every(throws));

// ---- random numbers ----
{
  const a = kit.seeded(7), b = E.mulberry32(7), xs = [], ys = [];
  for (let i = 0; i < 5; i++) { xs.push(a()); ys.push(b()); }
  eq('seeded: the numbers of engine.js mulberry32', xs, ys);
  eq('seeded: the first number of seed 1 (written out)', kit.seeded(1)(), 0.6270739405881613);
  const real = Math.random;
  const v = kit.withRandom(() => 0.25, () => Math.random());
  eq('withRandom: Math.random is the stream inside, and the real one again after', [v, Math.random === real], [0.25, true]);
  ok('withRandom: put back when fn throws', throws(() => kit.withRandom(kit.noRandom('x'), () => Math.random())) && Math.random === real);
}

// ---- runSeed, partSeed: the seeds of the random checks ----
{
  const env = process.env.SEED, at = (v, fn) => { if (v == null) delete process.env.SEED; else process.env.SEED = v; try { return fn(); } finally { if (env == null) delete process.env.SEED; else process.env.SEED = env; } };
  eq('runSeed: SEED from the environment', [at('0', kit.runSeed), at('3001', kit.runSeed), at('4294967295', kit.runSeed)], [0, 3001, 4294967295]);
  ok('runSeed: SEED that is not a whole number from 0 to 4294967295 throws', ['abc', '-1', '1.5', '4294967296', '0x10'].every((v) => throws(() => at(v, kit.runSeed))));
  const r = at(null, kit.runSeed);
  ok('runSeed: without SEED a new whole number from 0 to 4294967295', Number.isInteger(r) && r >= 0 && r <= 4294967295, r);
  eq('partSeed: FNV-1a of the name, started from the seed (seed 0, name "a": the FNV-1a of "a", written out)', kit.partSeed(0, 'a'), 0xe40c292c);
  ok('partSeed: another name or another seed, another number', kit.partSeed(7, 'qidong') !== kit.partSeed(7, 'qidong-single') && kit.partSeed(7, 'qidong') !== kit.partSeed(8, 'qidong'));
}

// ---- stackedDeck: playRound deals the cards asked for ----
// 冷江, dealer 0: 20 cards to each seat one at a time in turn (seat 0, 1, 2), then the dealer's shown card; the rest come in card order
async function stacked() {
  ok('stackedDeck: more than four of a card throws', throws(() => kit.stackedDeck(kit.cards('拾拾拾拾拾'))));
  const deal = []; for (let k = 0; k < 20; k++) deal.push(10 + Math.floor(k / 4), k % 5, 5 + (k % 5));
  const rng = kit.stackedDeck(deal.concat(kit.cards('陆')));
  const io = kit.scriptedIo({ askHu: false, askPeng: false, askChi: null, askDiscard: (p, o) => o[0] });
  const g = io.game = new E.Game(io, { mode: 'lengjiang', seed: 1 });
  const nums = []; g.dealer = 0; g.rng = () => { const x = rng(); nums.push(x); return x; };
  let hands = null;
  io.event = async (type) => { if (type === 'deal' && !hands) hands = g.players.map((p) => p.hand.slice()); };
  await kit.withRandom(kit.noRandom(), () => g.playRound());
  eq('stackedDeck: 79 numbers, all in [0, 1)', [nums.length, nums.every((x) => x >= 0 && x < 1)], [79, true]);
  eq('stackedDeck: the dealer has 壹..伍 four times and the shown 陆', hands && hands[0], kit.hand('壹壹壹壹 贰贰贰贰 叁叁叁叁 肆肆肆肆 伍伍伍伍 陆'));
  eq('stackedDeck: seat 1 has 一..五 four times', hands && hands[1], kit.hand('一一一一 二二二二 三三三三 四四四四 五五五五'));
  eq('stackedDeck: seat 2 has 六..十 four times', hands && hands[2], kit.hand('六六六六 七七七七 八八八八 九九九九 十十十十'));
  ok('stackedDeck: asking for an 80th number throws', throws(() => rng()));
}

// ---- scriptedIo: scripts, arrays, constants, the computers for the rest, events ----
async function scripted() {
  const said = [];
  const io = kit.scriptedIo({ askHu: [false, true], askPeng: (p, c) => { said.push(['peng', p, c]); return p === 1; }, askPao: false }, { rng: kit.seeded(3) });
  const g = io.game = new E.Game(io, { mode: 'qidong', seed: 11 });
  eq('scriptedIo: an array is answered in order, then the computers say yes', [await io.askHu(0), await io.askHu(0), await io.askHu(0)], [false, true, true]);
  eq('scriptedIo: a function gets the question\'s arguments', [await io.askPeng(1, 4), await io.askPeng(2, 4), said], [true, false, [['peng', 1, 4], ['peng', 2, 4]]]);
  eq('scriptedIo: a constant', await io.askPao(3, 4, 'wei'), false);
  g.players[2].hand = kit.hand('一二三三四五五七八九十 壹壹贰');
  const opts = [0, 6, 7, 8, 9];
  eq('scriptedIo: no script: the card is AI.discard\'s, its ties from o.rng', await io.askDiscard(2, opts), E.AI.discard(g.players[2], opts, kit.seeded(3), g.tableFor(2)));
  const plans = E.chiPlans(g.players[2], 3);
  ok('scriptedIo: the position has a 吃 to choose from', plans.length > 0, plans);
  eq('scriptedIo: no script: 吃 is AI.chi\'s', await io.askChi(2, 3, plans), E.AI.chi(g.players[2], 3, plans));
  // a whole seeded round: every event is kept, and the same script with the same seeds plays the same round
  const run = async () => { const x = kit.scriptedIo({}, { rng: kit.seeded(5) }); const gg = x.game = new E.Game(x, { mode: 'qidong', seed: 21 }); const r = await kit.withRandom(kit.noRandom(), () => gg.playRound()); return [x.events.map((e) => e[0]), r.type]; };
  const a = await run(), b = await run();
  eq('scriptedIo: a whole round with the computers answering everything, the same twice, Math.random never called', [a[0].length > 20, a[0][0], JSON.stringify(a) === JSON.stringify(b)], [true, 'deal', true]);
  const bare = kit.scriptedIo({});
  let err = ''; try { await bare.askChi(1, 3, []); } catch (e) { err = e.message; }
  ok('scriptedIo: the computers without io.game say what is missing', /io\.game/.test(err), err);
}

(async () => {
  try { await stacked(); await scripted(); } catch (e) { fail('threw', e.stack); }
  console.log(fails ? fails + ' failure(s) in ' + checks + ' checks' : 'kit-check: all ' + checks + ' checks passed');
  process.exit(fails ? 1 : 0);
})();
