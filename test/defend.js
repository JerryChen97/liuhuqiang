// 防放炮: the computers keep an eye on what the other seats may win on when they discard (AI.discard with the table of Game.tableFor). No browser, no dependencies.
//   1. positions laid out by hand: which card is played, written down here by hand
//   2. the table holds what a player at the table can see and nothing of the hands or the deck
//   3. seeded rounds: a card that a seat let go by is a card it cannot win on while its hand stays as it is (what `past` is trusted for)
//   4. the same seeded deals played twice, the computers only building their own hands and the computers with the table: fewer rounds end in 放炮
//      The deals are fixed, so the numbers are the same on every run
// Usage: node test/defend.js [share]   share: how many of the seeded deals to play, 1 (default) all of them; with fewer, 4 only fails when 放炮 clearly goes up. Exits 1 on any failure.
'use strict';
const kit = require('./kit.js');
const { E, hand, cards, seeded, noRandom, withRandom } = kit;
const { eq, ok, fail, done } = kit.check({ limit: 20 });
const SHARE = process.argv[2] === undefined ? 1 : +process.argv[2];
if (!(SHARE > 0 && SHARE <= 1)) { console.error('share: a number above 0, at most 1'); process.exit(1); }
const has = typeof E.Game.prototype.tableFor === 'function';
const io = () => ({ askHu: async () => true, askPeng: async () => true, askPao: async () => true, askChi: async () => null, askDiscard: async (p, o) => o[0] });

// ---- 1. positions ----
// a game standing at seat 0's discard: `my` is its hand, seats: { 1: { out, melds, played, dead, hand }, ... } what lies in front of the others (hands: nothing the choice may use)
function table(mode, my, seats, opts) {
  const g = new E.Game(io(), Object.assign({ mode, seed: 1 }, opts));
  g.players.forEach((pl, p) => {
    const s = (seats || {})[p] || {};
    Object.assign(pl, { hand: p ? hand(s.hand || '') : hand(my), melds: [], discards: cards(s.out || ''), noChi: new Set(), noPeng: new Set(), passedHu: 0, dead: !!s.dead, mingpao: false, played: s.played || 0, lzWait: -1, lzOpen: false });
    for (const [kind, t] of s.melds || []) { const c = cards(t); g.addMeld(p, kind, kind === 'chi' ? -1 : c[0], c); }
  });
  return g;
}
// every card seat 0 may pick, whatever number the tie takes
function picks(g) {
  const pl = g.players[0], opts = E.discardable(pl), got = new Set(), view = has ? g.tableFor(0) : undefined;
  for (let k = 0; k < 40; k++) got.add(E.AI.discard(pl, opts, () => (k + 0.5) / 40, view));
  return Array.from(got).sort((a, b) => a - b).map(E.cname).join('');
}
// a drop as react leaves it: the card goes by every seat but the one that discarded it, and lies in front of `p`
const drop = (g, p, t, src) => { g.players[p].discards.push(t); if (has) g.wentBy(p, t, src || 'discard'); };
const ready = { played: 5, melds: [['peng', '捌捌捌'], ['peng', '伍伍伍']] };      // a seat with 6 胡 on the table that has been in the round for a while

function positions() {
  // 一二三 四五六 are complete; 八 and 陆 are loose and worth the same to the hand
  const my = '一二三 四五六 八 陆';
  eq('nothing on the table: either loose card', picks(table('qidong', my)), '八陆');
  eq('a card the dangerous seat has discarded itself goes first (八)', picks(table('qidong', my, { 2: Object.assign({ out: '八' }, ready) })), '八');
  eq('a card the dangerous seat has discarded itself goes first (陆)', picks(table('qidong', my, { 2: Object.assign({ out: '陆' }, ready) })), '陆');
  eq('冷江 too', picks(table('lengjiang', my, { 1: Object.assign({ out: '陆' }, ready) })), '陆');
  {
    const g = table('qidong', my, { 1: ready }); drop(g, 3, 7);
    eq('a card that went by the dangerous seat is safe', picks(g), '八');
    const seen = () => (has ? g.tableFor(0).map((s) => s.past) : null);
    eq('... it is on the list of the seats it went by, not of the one that discarded it', seen(), [[7], [7], []]);
    g.players[1].played++;
    eq('... until that seat changes its hand by a discard', seen(), [[], [7], []]);
    g.addMeld(2, 'peng', 3, [3, 3, 3]);
    eq('... or by a 门子', seen(), [[], [], []]);
    drop(g, 3, 9, 'flip');
    eq('a card flipped and left went by the seat that flipped it too', seen(), [[9], [9], [9]]);
  }
  {
    // seat 1 discarded 八 itself, seat 2 let 陆 go by: 陆 is certain for seat 2, 八 only likely for seat 1; the seat closer to a win decides
    const g = table('qidong', my, { 1: { played: 1, out: '八' }, 2: ready }); drop(g, 3, 15);
    eq('the seat closer to a win decides', picks(g), '陆');
  }
  eq('the fourth card of another seat\'s 偎 stays in hand', picks(table('qidong', my, { 1: { played: 5, melds: [['wei', '八八八'], ['peng', '伍伍伍']] } })), '陆');
  eq('a 死手 cannot win: nothing to fear from it', picks(table('qidong', my, { 2: Object.assign({ out: '八', dead: true }, ready) })), '八陆');
  // the hand comes first: 七八 is a start of a 一句话 and worth more than the danger of a loose 陆 to seats that have shown nothing
  eq('early on the hand is not broken up for safety', picks(table('qidong', '一二三 四五六 七八 陆', { 1: { played: 1, out: '七八' } })), '陆');
  // a pair of 八 is worth more than one safe card saves, a complete 一句话 far more
  eq('a complete 一句话 is not broken up for safety', picks(table('qidong', '一二三 陆', { 1: Object.assign({ out: '一二三' }, ready), 2: Object.assign({ out: '一二三' }, ready), 3: Object.assign({ out: '一二三' }, ready) })), '陆');
  // 三五 (one gap, worth 0.8) against 捌玖 (worth 1): without the others 三 or 五 goes; with three seats close to a win that have all thrown 捌, 捌 goes
  const near = '一二三 四六 捌玖';
  eq('two starts of a 一句话: the weaker one goes', picks(table('qidong', near)), '四六');
  const d = Object.assign({ out: '捌' }, ready, { melds: [['peng', '伍伍伍'], ['peng', '拾拾拾']] }), e = { out: '捌', played: 5, melds: [['peng', '柒柒柒'], ['peng', '陆陆陆']] };
  eq('... unless three seats are close to a win and 捌 is what they all threw', picks(table('qidong', near, { 1: d, 2: e, 3: { out: '捌', played: 5, melds: [['peng', '肆肆肆'], ['peng', '叁叁叁']] } })), '捌');
  // 放炮 off: a discard cannot be won on, so there is nothing to avoid
  const off = table('qidong', my, { 2: Object.assign({ out: '八' }, ready) }, { huDiscard: false });
  eq('放炮 off: as without the others', picks(off), '八陆');
  eq('放炮 off: no table at all', has ? off.tableFor(0) : undefined, null);
}

// ---- 2. only what can be seen ----
function visible() {
  const seats = { 1: Object.assign({ out: '八九' }, ready), 2: { out: '十', played: 3, melds: [['wei', '二二二']] }, 3: { played: 2 } };
  const a = table('qidong', '一二三 四五六 八 陆', seats), b = table('qidong', '一二三 四五六 八 陆', seats);
  b.players[1].hand = hand('陆陆 七七 十'); b.players[2].hand = hand('六七'); b.deck = cards('陆八陆'); b.players[1].passedHu = 9; b.players[2].noPeng.add(7); b.players[1].lzWait = 1 << 7;
  ok('there is a table to look at', has && a.tableFor(0) != null);
  if (!has) return;
  eq('the same table whatever the other hands, the deck and the private marks are', b.tableFor(0), a.tableFor(0));
  eq('the table, written out', a.tableFor(0), [
    { need: 0, played: 5, out: [7, 8], wei: [], past: [] },      // 碰 of big cards: 3 + 3 胡, nothing left to the line of 6
    { need: 0.5, played: 3, out: [9], wei: [1], past: [] },      // 偎 of a small card: 3 胡
    { need: 1, played: 2, out: [], wei: [], past: [] }
  ]);
  const s = JSON.stringify(a.save({ type: 'discard', p: 0 })); drop(a, 3, 4);
  eq('what went by is not in a save (the save format stays as it was)', Object.keys(a.save({ type: 'discard', p: 0 })), Object.keys(JSON.parse(s)));
  eq('... nor in the players it saves', Object.keys(a.save({ type: 'discard', p: 0 }).players[0]), Object.keys(JSON.parse(s).players[0]));
}

// ---- 3 and 4. seeded deals ----
// one round of a fresh game: guard(p) says whether seat p looks at the table. Ties take their number from the seat's own stream, so that the same position is played the same way.
async function deal(mode, seed, guard, look) {
  let g;
  const ties = Array.from({ length: E.MODES[mode].n }, (_, p) => seeded(seed * 8 + p));
  g = new E.Game({
    askHu: async () => true, askPeng: async () => true, askPao: async () => true, askChi: async (p, c, plans) => E.AI.chi(g.players[p], c, plans),
    askDiscard: async (p, opts) => { if (look) look(g); return E.AI.discard(g.players[p], opts, ties[p], guard && has ? g.tableFor(p) : null); }
  }, { mode, seed });
  return g.playRound();
}
async function past() {
  let n = 0, bad = 0;
  const look = (g) => {
    if (!has) return;
    for (let p = 0; p < g.n; p++) {
      const others = Array.from({ length: g.n - 1 }, (_, k) => g.players[(p + 1 + k) % g.n]).filter((q) => !q.dead);      // the seats tableFor lists, in its order
      g.tableFor(p).forEach((s, k) => {
        for (const t of s.past) { const h = E.checkHu(others[k], t, 'discard'); n++; if (h && h.hu >= g.minHu && h.hu > others[k].passedHu) bad++; }
      });
    }
  };
  for (let i = 0; i < 60; i++) await deal(i % 4 ? 'qidong' : 'lengjiang', 7000 + i, true, look);
  ok('a card that went by a seat is never one it can win on (' + n + ' looked at)', n > 2000 && bad === 0, { n, bad });
}
async function compare(mode, deals) {
  const c = { deals, old: { pao: 0, win: 0 }, now: { pao: 0, win: 0 } };
  for (let i = 0; i < deals; i++) for (const k of ['old', 'now']) {
    const r = await deal(mode, 90000 + i, k === 'now');
    if (r.type === 'win') { c[k].win++; if (r.src === 'discard') c[k].pao++; }
  }
  const pc = (x) => (100 * x / deals).toFixed(1);
  console.log(mode + ': ' + deals + ' deals, 放炮 ' + pc(c.old.pao) + ' -> ' + pc(c.now.pao) + ' and won ' + pc(c.old.win) + ' -> ' + pc(c.now.win) + ' in 100 rounds');
  return c;
}

// all the deals: 放炮 has to go down. A part of them (test/quick.js) is too few to tell: about 3 rounds in 100 are saved, and which deals are saved changes with any change of
// the rules. There only a clear turn for the worse fails, more than 10 rounds in 100 above the computers without the table
function fewer(name, c) {
  if (SHARE === 1) ok(name + ': fewer rounds end in 放炮', c.now.pao < c.old.pao, c);
  else ok(name + ': not clearly more rounds end in 放炮', c.now.pao - c.old.pao <= 0.1 * c.deals, c);
}

(async () => {
  try {
    positions(); visible();
    await withRandom(noRandom(), async () => {
      await past();
      const q = await compare('qidong', Math.round(2000 * SHARE)), l = await compare('lengjiang', Math.round(400 * SHARE));
      fewer('祁东', q); fewer('冷江', l);
    });
  } catch (e) { fail('threw', e.stack); }
  process.exit(done({ name: 'defend' }));
})();
