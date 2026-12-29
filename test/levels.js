// 电脑难度 (levels.js): what each level does, and that the levels are of different strength. No browser, no dependencies.
//   1. the list: the three levels, their names, the default, and what is made of anything else that is stored
//   2. positions laid out by hand: what each level plays, 吃s and 碰s, written down here by hand
//   3. seeded rounds: 困难 leaves the hand and the 门子 as they were, answers only with what was offered, and answers the same whatever the other hands and the deck are
//   4. the same seeded deals played with one seat on another level: 困难 wins more rounds and more points than 普通. The deals are fixed, so the numbers are the same on every run
// The row on the start page and the stored choice need a browser: test/ui.js, "speed" (level row).
// Usage: node test/levels.js [share]   share: how many of the seeded deals of 4 to play, 1 (default) all of them; with fewer, 4 only fails when 困难 is clearly worse. Exits 1 on any failure.
'use strict';
const kit = require('./kit.js');
const { E, hand, cards, seeded, noRandom, withRandom } = kit;
const { eq, ok, fail, done } = kit.check({ limit: 20 });
const { LEVELS, LEVEL_DEFAULT, levelOf } = require('../levels.js');
const SHARE = process.argv[2] === undefined ? 1 : +process.argv[2];
if (!(SHARE > 0 && SHARE <= 1)) { console.error('share: a number above 0, at most 1'); process.exit(1); }

// ---- 1. the list ----
eq('the levels, in the order the start page lists them', Object.keys(LEVELS).map((k) => k + ' ' + LEVELS[k].name), ['easy 简单', 'normal 普通', 'hard 困难']);
eq('a new player plays 普通', LEVEL_DEFAULT, 'normal');
eq('a stored level is kept', ['easy', 'normal', 'hard'].map(levelOf), ['easy', 'normal', 'hard']);
eq('anything else is 普通', [null, undefined, '', 'HARD', ' easy', 'expert', 'constructor', '__proto__', 2].map(levelOf), Array(9).fill('normal'));

// ---- 2. positions ----
// a game with seat 0 to answer: `my` its hand, `melds` its 门子, seats: what lies in front of the others
function table(mode, my, melds, seats) {
  const g = new E.Game({}, { mode, seed: 1 });
  g.players.forEach((pl, p) => {
    const s = p ? (seats || {})[p] || {} : { melds };
    Object.assign(pl, { hand: p ? hand('') : hand(my), melds: [], discards: cards(s.out || ''), noChi: new Set(), noPeng: new Set(), passedHu: 0, dead: false, mingpao: false, played: s.played || 0, lzWait: -1, lzOpen: false });
    for (const [kind, t] of s.melds || []) { const c = cards(t); g.addMeld(p, kind, kind === 'chi' ? -1 : c[0], c); }
  });
  return g;
}
// every card the level may play, whatever number the tie takes
function picks(level, g) {
  const opts = E.discardable(g.players[0]), got = new Set();
  for (let k = 0; k < 40; k++) got.add(LEVELS[level].discard(g, 0, opts, () => (k + 0.5) / 40));
  return Array.from(got).sort((a, b) => a - b).map(E.cname).join('');
}
const SIX = [['peng', '捌捌捌'], ['peng', '伍伍伍']];      // 6 胡 on the table: enough for a win
const say = (plan) => (plan ? plan.map((g) => g.map(E.cname).join('')).join(' ') : null);
const chi = (level, g, c) => say(LEVELS[level].chi(g, 0, cards(c)[0], E.chiPlans(g.players[0], cards(c)[0])));
const each = (f) => Object.keys(LEVELS).map(f);      // 简单, 普通, 困难
{
  // 一二三 四五六 are complete, 八 and 陆 are loose and worth the same to the hand; seat 2 is close to a win and has thrown 八 itself
  const near = { 2: { played: 5, out: '八', melds: [['peng', '捌捌捌'], ['peng', '伍伍伍']] } };
  eq('八 is the safe one of two loose cards: 简单 does not look', picks('easy', table('qidong', '一二三 四五六 八 陆', [], near)), '八陆');
  eq('... 普通 plays it', picks('normal', table('qidong', '一二三 四五六 八 陆', [], near)), '八');
}
{
  // without 十 the hand waits for 三 (3 unseen), without 一 for 七 (4 unseen). 一二 are neighbours and look better than 二十, which is all that 简单 and 普通 go by
  eq('一二三 四五六 一二十: 困难 keeps the wait with more cards left', each((k) => picks(k, table('qidong', '一二三 四五六 一二十', SIX))), ['十', '十', '一']);
  // ... but with two 七 lying on the table 三 has more left, 3 to 2
  eq('... which are counted from what lies open on the table', picks('hard', table('qidong', '一二三 四五六 一二十', SIX, { 1: { out: '七七' } })), '十');
  // it waits for 三 六 九 (七八 or 四五六 longer): 11 cards. 二七十 would leave 四五六 八 拾拾, which waits for nothing like as many
  eq('四五六 七八 十拾拾, 二 comes: 困难 does not 吃 a good wait away', each((k) => chi(k, table('qidong', '四五六 七八 十拾拾', SIX), '二')), ['二七十', '二七十', null]);
  // it waits for 七 only (二十). 二三四 leaves 五六 十拾 and a 十 or 拾 to discard, which waits for 四 and 七
  eq('四五六 二十 十拾拾, 三 comes: 困难 吃s for a better wait', each((k) => chi(k, table('qidong', '四五六 二十 十拾拾', SIX), '三')), [null, null, '二三四']);
  // it waits for 五 and 八: 7 cards. After 碰 七 it is 一二三 with two of 六八九, at best 十, 4 cards, or the last 七
  eq('一二三 六七七八九, 七 comes: 困难 does not 碰 a good wait away', each((k) => LEVELS[k].peng(table('qidong', '一二三 六七七八九', SIX), 0, 6)), [true, true, false]);
  eq('no wait yet: 困难 碰s as the others do', each((k) => LEVELS[k].peng(table('qidong', '七七 一二 四六 壹 肆', SIX), 0, 6)), [true, true, true]);
  // 一二三 or 二七十 would make 3 胡, short of the 6 of 起胡: such a hand waits for nothing, and 困难 goes by how well it is put together
  eq('三四五 四五六 一二十 with no 胡 on the table: as 普通', each((k) => picks(k, table('qidong', '三四五 四五六 一二十', [['chi', '肆伍陆'], ['chi', '柒捌玖']]))), ['十', '十', '十']);
}

// ---- 3 and 4. seeded deals ----
// one round: level(p) is the level seat p plays on. Ties take their number from the seat's own stream, so that the same position is played the same way
async function deal(mode, seed, level, look) {
  let g;
  const ties = Array.from({ length: E.MODES[mode].n }, (_, p) => seeded(seed * 8 + p)), seen = look || ((_g, _p, f) => f());
  g = new E.Game({
    askHu: async () => true, askPao: async () => true,
    askPeng: async (p, c) => seen(g, p, () => LEVELS[level(p)].peng(g, p, c)),
    askChi: async (p, c, plans) => seen(g, p, () => LEVELS[level(p)].chi(g, p, c, plans), plans),
    askDiscard: async (p, opts) => { const x = ties[p](); return seen(g, p, () => LEVELS[level(p)].discard(g, p, opts, () => x), opts); }
  }, { mode, seed });
  const r = await g.playRound();
  return { win: r.type === 'win' && (r.winners || [r]).some((w) => w.winner === 0) ? 1 : 0, points: g.players[0].score };
}
async function honest() {
  let n = 0; const bad = { moved: 0, peeked: 0, other: 0 };
  const look = (g, p, f, offered) => {
    const own = () => JSON.stringify([g.players, g.deck, g.past, g.cur], (k, v) => (v instanceof Set ? [...v] : v)), before = own(), a = f(); n++;
    if (own() !== before) bad.moved++;
    if (offered && a !== null && offered.indexOf(a) < 0) bad.other++;
    // the same question with every other hand and the deck turned into something else
    const hands = g.players.map((pl) => pl.hand), deck = g.deck;
    g.players.forEach((pl, q) => { if (q !== p) pl.hand = pl.hand.slice().reverse(); }); g.deck = deck.map((t) => 19 - t);
    const b = f(); g.players.forEach((pl, q) => { pl.hand = hands[q]; }); g.deck = deck;
    if (JSON.stringify(a) !== JSON.stringify(b)) bad.peeked++;
    return a;
  };
  for (let i = 0; i < 40; i++) await deal(i % 4 ? 'qidong' : 'lengjiang', 7000 + i, () => 'hard', look);
  ok('困难 leaves the game as it was, answers with what was offered and does not look at a hand or the deck (' + n + ' questions)', n > 500 && !bad.moved && !bad.peeked && !bad.other, { n, bad });
}
async function stronger(name, mode, deals) {
  const c = { deals, normal: { win: 0, points: 0 }, hard: { win: 0, points: 0 } };
  for (let i = 0; i < deals; i++) for (const k of ['normal', 'hard']) { const r = await deal(mode, 90000 + i, (p) => (p ? 'normal' : k)); c[k].win += r.win; c[k].points += r.points; }
  console.log(mode + ': ' + deals + ' deals against 普通, 普通 -> 困难: won ' + (100 * c.normal.win / deals).toFixed(1) + ' -> ' + (100 * c.hard.win / deals).toFixed(1) + ' in 100 rounds, points a round ' + (c.normal.points / deals).toFixed(2) + ' -> ' + (c.hard.points / deals).toFixed(2));
  // a part of the deals (test/quick.js) is too few to tell: only a clear turn for the worse fails there, more than 10 rounds in 100
  if (SHARE === 1) ok(name + ': 困难 wins more rounds and more points than 普通', c.hard.win > c.normal.win && c.hard.points > c.normal.points, c);
  else ok(name + ': 困难 does not win clearly fewer rounds than 普通', c.normal.win - c.hard.win <= 0.1 * deals, c);
}

(async () => {
  try {
    await withRandom(noRandom(), async () => {
      await honest();
      await stronger('祁东', 'qidong', Math.round(2000 * SHARE)); await stronger('冷江', 'lengjiang', Math.round(600 * SHARE));
    });
  } catch (e) { fail('threw', e.stack); }
  process.exit(done({ name: 'levels' }));
})();
