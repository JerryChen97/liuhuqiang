// 听牌 hint checker: plays rounds with random passes and compares Game.ting with what the engine really does.
//  1. offers: whenever a card appears (flip, discard, the dealer's opening card), the seats the hint says can win
//     on it by that route are exactly the seats the engine then offers the win to, in order, with the same 胡息;
//  2. preview: the hint for "hand without the card I am about to discard" equals the hint after discarding it;
//  3. left: the copies a seat has not seen are exactly the copies in the deck and in the other hands;
//  4. on a sample of positions, every entry is rebuilt from the independent checker in hucheck.js (specHu) and
//     from 过胡 values tracked here, not read from the engine;
//  5. flipForced (what the hint box asks to know whether a flip by another seat can be offered to me at all): hand-written
//     cases with literal answers, and on every flip the answer given before the engine reacts must match what the engine then
//     does with the card: forced means the flipper wins on it or 偎/提s it itself and nobody else is asked, not forced means
//     the flipper does not 偎/提 it.
//  6. 放炮必胡 (the engine's mustHuDiscard, off in both rule sets as they are played, switched on per game below): a win on another
//     seat's discard is then made without asking, and the hint must still name exactly those seats; without it the engine asks
//     before every win on a discard. Checked on every win, so a hint that promised a win the engine does not make (or the other way round) is a violation.
//  7. 打明跑 (the engine's mingPao, on in 祁东 and off in 冷江 as they are played, the other setting played per game below): a discard that turns
//     someone's 偎 into a 跑 bars the discarder from 吃/碰 for the rest of the round when the switch is on and bars nobody when it is off, and a
//     barred seat is never asked. The bar changes who holds what, never who may win on a card, so every check above has to hold in both settings.
//  8. 跑牌自己决定 (paoAuto false): the question whether to 跑 comes after every question about winning, so the hint is not
//     touched by it; the variants below play with it on, with askPao answering yes or no at random, and every check above must hold as before.
//     A flip that its flipper must 偎/提 itself is never put to anybody (not even as a 跑 question): that is checked on every such flip.
//  9. Game.ting itself: hand-written positions with every entry written out (the left counts, the 胡息 of each way, which ways are offered, 过胡, the 起胡 line, a wait with no copy left, a 死手,
//     a hand that is not at its waiting size), and on every call of the games below the hint must not take a number from Math.random (a hint that draws one moves the game on).
// Usage: node test/ting.js [rounds=600] [passProbability=0.5] [specSample=0.05]. Runs every rule set the engine has,
// with and without 放炮 where the engine has that switch, each rule set with 打明跑 on and off, and 放炮必胡 switched on in both, and three variants with paoAuto false.
// Every random choice (the engine's shuffles, the seats' answers and passes) comes from one generator with a fixed seed, so every run plays the same games (the first line of the
// output says the seed); SEED=7 node test/ting.js plays others. Exits 1 on any violation.
let draws = 0;      // numbers taken from Math.random so far
{
  const SEED0 = process.env.SEED != null ? +process.env.SEED : 20261207; let a = SEED0 >>> 0;
  Math.random = () => { draws++; a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  console.log('ting.js seed', SEED0);
}
const E = require('../engine.js');
const { specHu } = require('./hucheck.js');
const ROUNDS = +process.argv[2] || 600, PASS = process.argv[3] != null ? +process.argv[3] : 0.5, SAMPLE = process.argv[4] != null ? +process.argv[4] : 0.05;
const V = {}, stat = {};
const viol = (k, d) => { V[k] = (V[k] || 0) + 1; if (V[k] <= 2) console.log('VIOL', k, JSON.stringify(d)); };
const inc = (k, n) => { stat[k] = (stat[k] || 0) + (n == null ? 1 : n); };
const SRCS = ['self', 'flip', 'discard'];

// flipForced on hand-written positions; the expected answers are literals. Seat 1 is about to flip 八 (card 7; 捌 = 17 is its twin).
const meld = (kind, t) => ({ kind, t, cards: Array(kind === 'ti' || kind === 'pao' ? 4 : 3).fill(t), hu: 0 });
const FORCED_CASES = [ // what, seat 1's hand cards, seat 1's melds, expected
  ['a pair in hand', [7, 7], [], true],
  ['three in hand', [7, 7, 7], [], true],
  ['a 偎 of it on the table', [], [meld('wei', 7)], true],
  ['one in hand', [7], [], false],
  ['nothing at all', [], [], false],
  ['a 提 of it on the table (all four)', [], [meld('ti', 7)], false],
  ['a 碰 of it on the table (the fourth card makes a 跑, not a forced 偎)', [], [meld('peng', 7)], false],
  ['a 偎 of another card', [], [meld('wei', 3)], false],
  ['a pair of another card', [3, 3], [], false],
  ['a pair of its twin 捌', [17, 17], [], false]
];
function flipForcedExamples() {
  const snap = (g) => JSON.stringify(g, (k, v) => (v instanceof Set ? [...v] : v));
  const rnd = Math.random; let randoms = 0; Math.random = () => { randoms++; return rnd(); };
  try {
    const ask = (what, g, p) => { const before = snap(g), r0 = randoms, got = g.flipForced(p, 7); inc('flipForcedExamples'); if (randoms !== r0) viol('flipForcedRandom', { what }); if (snap(g) !== before) viol('flipForcedChangedState', { what }); return got; };
    for (const [what, hand, melds, want] of FORCED_CASES) {
      const g = new E.Game({}, {}), pl = g.players[1];
      for (const t of hand) pl.hand[t]++;
      pl.melds = melds;
      const got = ask(what, g, 1); if (got !== want) viol('flipForcedExample', { what, want, got });
    }
    const g = new E.Game({}, {}); g.players[2].hand[7] = 2; // the answer is about the seat asked, not the others
    const got = [0, 1, 2, 3].map((p) => ask('seat ' + p, g, p)); if (JSON.stringify(got) !== '[false,false,true,false]') viol('flipForcedSeat', { got });
  } finally { Math.random = rnd; }
}

// Game.ting on a hand-written position; every expected entry is written out. The position (the one test/ui-ting.js shows): 碰伍 and 偎三 on the table (3 + 3 胡息), in hand
// 二七十 四五六 捌捌 and 九 to play. Cards: 一..十 = 0..9, 壹..拾 = 10..19; 小 and 大 are the two kinds of one number (八 = 7, 捌 = 17). 胡息: 提 9/12, 跑 6/9, 偎 3/6, 碰 1/3, 坎 3/6 (小/大),
// 二七十 3 (大 6), the other 门子 0. Without 九 the hand waits for four cards:
//   三  the fourth one makes the 偎 a 提 (own flip: 3 + 9 + 3 = 15) or a 跑 (6 + 3 + 3 = 12), 捌捌 is the pair; 1 left (the 偎 is three of them)
//   八  八 捌捌 is a 绞 (0): 3 + 3 + 3 = 9 whatever way the card comes; 2 left (two are in the discards)
//   伍  the 碰 becomes a 跑 (9): 3 + 9 + 3 = 15, by a flip but not by a discard (a 碰 cannot 跑 a discarded card); 1 left
//   捌  捌捌捌 is a forced 偎 (6) by my own flip: 6 + 3 + 6 = 15, a 碰 (3) by another's flip or a discard: 12; 0 left (two in hand, two in the discards)
// Each row is [card, left, 胡息 of the way by own flip / another's flip / a discard (null: no such way), ways offered now, all of them, hu, lack, passed].
const ALL3 = ['self', 'flip', 'discard'];
const BASE_ROWS = [
  [2, 1, [15, 12, 12], ALL3, true, 15, 0, false],
  [7, 2, [9, 9, 9], ALL3, true, 9, 0, false],
  [14, 1, [15, 15, null], ['self', 'flip'], false, 15, 0, false],
  [17, 0, [15, 12, 12], ALL3, true, 15, 0, false]
];
const rowOf = (w) => [w.c, w.left, ALL3.map((s) => (w.ways[s] == null ? null : w.ways[s])), w.ok, w.all, w.hu, w.lack, w.passed];
const upd = (rows, c, f) => rows.map((r) => (r[0] === c ? f(r.slice()) : r));
const EXAMPLES = [ // what, a change to the position, how it is asked ([drop], or [] for the hand as it is), the expected rows (null / [] as they are)
  ['without 九: four waits, one of them with no copy left', (g) => {}, [8], BASE_ROWS],
  ['another seat flips 八: one fewer left', (g) => { g.cur = { p: 3, c: 7, src: 'flip' }; }, [8], upd(BASE_ROWS, 7, (r) => { r[1] = 1; return r; })],
  ['the 起胡 line is 9: 八 (9) still reaches it', (g) => { g.minHu = 9; }, [8], BASE_ROWS],
  ['the 起胡 line is 13: the 12s no longer count, 八 is 4 short', (g) => { g.minHu = 13; },
    [8], [[2, 1, [15, 12, 12], ['self'], false, 15, 0, false], [7, 2, [9, 9, 9], [], false, 9, 4, false], [14, 1, [15, 15, null], ['self', 'flip'], false, 15, 0, false], [17, 0, [15, 12, 12], ['self'], false, 15, 0, false]]],
  ['having passed a 9 胡息 win: 八 (9) is ruled out', (g) => { g.players[0].passedHu = 9; }, [8], upd(BASE_ROWS, 7, (r) => { r[3] = []; r[4] = false; r[7] = true; return r; })],
  ['having passed a 12 胡息 win: only wins above 12 count', (g) => { g.players[0].passedHu = 12; },
    [8], [[2, 1, [15, 12, 12], ['self'], false, 15, 0, false], [7, 2, [9, 9, 9], [], false, 9, 0, true], [14, 1, [15, 15, null], ['self', 'flip'], false, 15, 0, false], [17, 0, [15, 12, 12], ['self'], false, 15, 0, false]]],
  ['no 放炮: a discard cannot win', (g) => { g.huDiscard = false; },
    [8], [[2, 1, [15, 12, null], ['self', 'flip'], true, 15, 0, false], [7, 2, [9, 9, null], ['self', 'flip'], true, 9, 0, false], [14, 1, [15, 15, null], ['self', 'flip'], true, 15, 0, false], [17, 0, [15, 12, null], ['self', 'flip'], true, 15, 0, false]]],
  ['without 四: the hand does not wait', (g) => {}, [3], []],
  ['a 死手 has no waits (an empty list, not none)', (g) => { g.players[0].dead = true; }, [8], []],
  ['a 死手 holding the card it is to play is not at its waiting size', (g) => { g.players[0].dead = true; }, [], null],
  ['a hand holding the card it is to play is not at its waiting size', (g) => {}, [], null],
  ['a hand short of a card is not at its waiting size', (g) => { g.players[0].hand[8]--; }, [3], null]
];
function tingExamples() {
  for (const [what, set, args, want] of EXAMPLES) {
    const g = new E.Game({}, {}), P = g.players, me = P[0];
    for (const pl of P) pl.passedHu = 0;
    [1, 6, 9, 3, 4, 5, 17, 17, 8].forEach((t) => me.hand[t]++);
    me.melds = [{ kind: 'peng', t: 14, cards: [14, 14, 14], hu: 3 }, { kind: 'wei', t: 2, cards: [2, 2, 2], hu: 3 }];
    me.discards = [5, 19, 10]; P[1].discards = [7, 4, 17]; P[2].discards = [7, 1, 17]; P[3].discards = [0, 11, 3];
    set(g);
    const list = g.ting(0, ...args), got = list === null ? null : list.map(rowOf); inc('tingExamples');
    if (JSON.stringify(got) !== JSON.stringify(want)) viol('tingExample', { what, want, got });
    else if (want && want.length) inc('tingExampleRows', want.length);
  }
}

async function run(label, opts) {
  let g, T;
  const N = () => g.players.length, minHu = () => (g.minHu != null ? g.minHu : 6), srcsOf = () => (g.huDiscard === false ? ['self', 'flip'] : SRCS);
  const entry = (list, c) => (list ? list.find((w) => w.c === c) : null);
  // what a seat cannot see: the deck and the other hands
  const hidden = (p) => { const h = Array(20).fill(0); for (const t of g.deck) h[t]++; g.players.forEach((q, i) => { if (i !== p) for (let t = 0; t < 20; t++) h[t] += q.hand[t]; }); return h; };
  function checkLeft(p, list, where) {
    if (!list) return;
    const h = hidden(p);
    for (const w of list) { inc('leftChecked'); if (w.left !== h[w.c]) viol('left', { label, where, p, c: w.c, left: w.left, hidden: h[w.c] }); }
  }
  // rebuild the whole hint for seat p from specHu and the 过胡 value tracked by this script
  function checkSpec(p, list, drop, where) {
    const pl = g.players[p];
    if (drop != null) pl.hand[drop]--;
    const waiting = E.total(pl) === E.target(pl, g.deal);
    if (!waiting || pl.dead) { if (waiting ? (list === null || list.length) : list !== null) viol('specShape', { label, where, p, waiting, dead: pl.dead, got: list }); }
    else {
      inc('specPositions');
      const own = pl.hand.slice(); for (const m of pl.melds) for (const t of m.cards) own[t]++;
      for (let c = 0; c < 20; c++) {
        const w = entry(list, c), ways = {}, ok = []; let any = false, top = 0;
        for (const src of srcsOf()) { const h = specHu(pl, c, src, true); if (h == null) continue; any = true; ways[src] = h; top = Math.max(top, h); if (h >= minHu() && h > T.passedHu[p]) ok.push(src); }
        if (!any || own[c] >= 4) { if (w) viol('specExtra', { label, where, p, c, w }); continue; }
        if (!w) { viol('specMissing', { label, where, p, c, ways }); continue; }
        inc('specEntries');
        const best = ok.length ? Math.max(...ok.map((s) => ways[s])) : top;
        const exp = { ways, ok, all: ok.length === srcsOf().length, hu: best, lack: !ok.length && top < minHu() ? minHu() - top : 0, passed: !ok.length && top >= minHu() };
        const got = { ways: w.ways, ok: w.ok, all: w.all, hu: w.hu, lack: w.lack, passed: w.passed };
        if (JSON.stringify(exp) !== JSON.stringify(got)) viol('specEntry', { label, where, p, c, exp, got });
        if (ok.length) inc('specLegal'); else if (exp.passed) inc('specPassed'); else inc('specShort');
      }
    }
    if (drop != null) pl.hand[drop]++;
  }
  // a card has appeared: who does the hint say can win on it, in the engine's asking order
  function expectOffers(order, c, srcOf, hints) {
    const exp = [];
    for (const p of order) { const w = entry(hints[p], c), src = srcOf(p); if (w && w.ok.indexOf(src) >= 0) exp.push({ p, src, hu: w.ways[src] }); }
    T.exp = exp; T.card = c; T.asked = null; T.said = []; inc('cards'); inc('predictedOffers', exp.length);
  }
  const leftover = (where) => { if (T && T.exp && T.exp.length) viol('inHintButNotOffered', { label, where, card: T.card, left: T.exp }); if (T) T.exp = null; };
  // flipForced is asked just before the engine reacts to a flip, then compared with the first thing that happens to the card
  function flipStart(P, c) {
    const forced = g.flipForced(P, c);
    T.flip = { P, c, forced, asked: [] }; inc('flipForcedFlips'); if (forced) { inc('flipForcedTrue'); if (P !== 0) inc('flipForcedOther'); }
  }
  function flipEnd(type, d) {
    const f = T.flip; T.flip = null;
    const selfMeld = type === 'meld' && d.p === f.P && d.c === f.c && (d.kind === 'wei' || d.kind === 'ti'), selfWin = type === 'win' && d.winner === f.P;
    if (f.forced) {
      if (!selfMeld && !selfWin) viol('forcedButNotSelfMeld', { label, f, type, p: d.p != null ? d.p : d.winner, kind: d.kind });
      if (f.asked.some((a) => a.q !== 'hu' || a.p !== f.P)) viol('forcedButOthersAsked', { label, f });
      inc(selfMeld ? 'flipForcedSelfMeld' : 'flipForcedSelfWin');
    } else if (selfMeld) viol('selfMeldButNotForced', { label, f });
    else inc('flipNotForced');
  }
  const io = {
    askHu: async (p, h, c) => {
      inc('askHu'); if (T.flip) T.flip.asked.push({ q: 'hu', p });
      const e = T.exp && T.exp.length ? T.exp.shift() : null;
      if (!e || T.card !== c) viol('offeredButNotInHint', { label, p, c, hu: h.hu, passed: T.passedHu[p] });
      else if (e.p !== p) viol('offerOrder', { label, got: p, exp: e.p, c });
      else if (e.hu !== h.hu) viol('offerHu', { label, p, c, hint: e.hu, engine: h.hu });
      const yes = Math.random() > PASS; if (!yes && !(g.mode.id === 'lengjiang' && g.cur && g.cur.src === 'flip')) T.passedHu[p] = h.hu; T.asked = { p, yes }; if (yes && T.said) T.said.push(p); return yes;
    },
    askPeng: async (p) => { if (T.flip) T.flip.asked.push({ q: 'peng', p }); if (g.players[p].mingpao) viol('barredSeatAsked', { label, p, q: 'peng' }); return Math.random() > PASS; },
    askPao: async (p) => { inc('askPao'); if (g.paoAuto) viol('askedPaoWhenAuto', { label, p }); if (T.flip) T.flip.asked.push({ q: 'pao', p }); return Math.random() > PASS; },
    askChi: async (p, c, plans) => { if (T.flip) T.flip.asked.push({ q: 'chi', p }); if (g.players[p].mingpao) viol('barredSeatAsked', { label, p, q: 'chi' }); return Math.random() > PASS ? E.AI.chi(g.players[p], c, plans) : null; },
    askDiscard: async (p, opts) => {
      const pl = g.players[p], before = pl.hand.join('');
      const t = Math.random() < 0.5 ? opts[Math.floor(Math.random() * opts.length)] : E.AI.discard(pl, opts);
      for (const d of opts) {
        const list = g.ting(p, d);
        if (list === null) viol('previewNull', { label, p, d });
        checkLeft(p, list, 'preview');
        if (Math.random() < SAMPLE) checkSpec(p, list, d, 'preview');
        if (d === t) T.preview = { p, t, json: JSON.stringify(list) };
      }
      if (g.ting(p) !== null) viol('holdingExtraButNotNull', { label, p });
      if (pl.hand.join('') !== before) viol('previewChangedHand', { label, p });
      inc('previews', opts.length);
      return t;
    },
    event: async (type, d) => {
      if (T && T.flip && (type === 'win' || type === 'meld' || type === 'drop')) flipEnd(type, d);
      if (type === 'deal') {
        T = { passedHu: Array(N()).fill(0), exp: null, card: null, preview: null, asked: null, flip: null };
        // the dealer may win on the opening card: the hint for "hand without that card" must say so
        const list = g.ting(d.dealer, d.shown);
        if (list === null) viol('dealNull', { label });
        expectOffers([d.dealer], d.shown, () => 'self', { [d.dealer]: list });
        return;
      }
      if (type === 'win') {
        // a win without a question (a rule set that forces the win) must still be the first one the hint predicted
        // 一炮多响: a discard may have several winners (d.winners), and seats are still asked after the first yes, so the winner is whoever said yes
        // (T.said), not the last one asked; with several winners they are exactly the seats that said yes, in the order they were asked
        const asked = !!(T.asked && T.said.indexOf(d.winner) >= 0);
        if (d.winners) { inc('multiWin'); if (d.src !== 'discard' || !g.multiHu || (asked && d.winners.map((x) => x.winner).join() !== T.said.join())) viol('multiWinNotThoseWhoSaidYes', { label, winners: d.winners.map((x) => x.winner), said: T.said }); }
        else if (asked && T.said.length !== 1) viol('oneWinnerButSeveralSaidYes', { label, winner: d.winner, said: T.said });
        if (d.src === 'discard') { inc(g.mustHuDiscard ? 'discardWinForced' : 'discardWinAsked');
          // 放炮不胡罚 (冷江 under 放炮罚): while one card is left in the deck (底牌) 放炮必胡 does not force the win, the seat is asked (no 翻醒 there, so the deck is as it was when the card was discarded)
          const dipai = g.mode.id === 'lengjiang' && g.scoring === 'fangpao' && g.deck.length === 1; if (dipai && g.mustHuDiscard) inc('discardWinAskedAtDipai');
          if (asked !== (!g.mustHuDiscard || dipai)) viol('discardWinAskedWrong', { label, mustHuDiscard: !!g.mustHuDiscard, asked, deck: g.deck.length }); }
        if (!asked) { const e = T.exp && T.exp.length ? T.exp.shift() : null; if (!e || e.p !== d.winner || e.hu !== d.h.hu) viol('winNotInHint', { label, winner: d.winner, e }); inc('winWithoutAsk'); }
        // 放炮必胡 with 一炮多响: everybody the hint predicted wins, in that order
        if (!asked && d.winners && d.winners.slice(1).map((x) => x.winner + ':' + x.h.hu).join() !== (T.exp || []).map((e) => e.p + ':' + e.hu).join()) viol('forcedMultiWinNotInHint', { label, winners: d.winners.map((x) => x.winner), exp: T.exp });
        T.exp = null; return;
      }
      if (type === 'flip' || type === 'discard') {
        leftover(type);
        const P = d.p, c = d.c, n = N(), plP = g.players[P];
        T.by = P; T.cardSrc = type; T.wei = new Set(type === 'discard' ? g.players.map((q, i) => i).filter((i) => i !== P && g.players[i].melds.some((m) => m.kind === 'wei' && m.t === c)) : []);
        if (type === 'flip') flipStart(P, c);
        const hints = g.players.map((_, p) => g.ting(p));
        if (type === 'discard') {
          if (!T.preview || T.preview.p !== P || T.preview.t !== c) viol('noPreviewForDiscard', { label, P, c });
          else if (T.preview.json !== JSON.stringify(hints[P])) viol('previewDiffers', { label, P, c, preview: T.preview.json, after: JSON.stringify(hints[P]) });
          T.preview = null; inc('previewCompared');
        }
        for (let p = 0; p < n; p++) {
          checkLeft(p, hints[p], type);
          if (Math.random() < SAMPLE) checkSpec(p, hints[p], null, type);
          if (hints[p]) { inc('seatPositions'); if (hints[p].some((w) => w.ok.length)) inc('seatPositionsTing'); }
        }
        const forcedSelf = type === 'flip' && !(g.mode.id === 'lengjiang' && !g.deck.length) && (plP.hand[c] >= 2 || plP.melds.some((m) => m.kind === 'wei' && m.t === c));
        const order = type === 'flip' ? (forcedSelf ? [P] : Array.from({ length: n }, (_, k) => (P + k) % n)) : Array.from({ length: n - 1 }, (_, k) => (P + k + 1) % n);
        expectOffers(order, c, (p) => (p === P ? 'self' : type), hints);
        return;
      }
      if (type === 'meld' && d.kind === 'pao' && T.cardSrc === 'discard' && T.wei.has(d.p)) { // the discard turned a 偎 into a 跑
        const barred = !!g.players[T.by].mingpao;
        if (g.mingPao) { inc('mingPaoBarred'); if (!barred) viol('mingPaoNotBarred', { label, by: T.by, c: d.c }); }
        else { inc('mingPaoOffNoBar'); if (barred) viol('mingPaoBarredWhileOff', { label, by: T.by, c: d.c }); }
      }
      if (type === 'meld' || type === 'drop' || type === 'huang') leftover(type);
    }
  };
  g = new E.Game(io, Object.assign({ xingBonus: 1 }, opts));
  // the hint is read-only and takes no number from Math.random: a hint that does moves every game on from where it would have gone
  const ting0 = g.ting; g.ting = function (p, drop) { const d0 = draws, r = ting0.call(this, p, drop); inc('tingCalls'); if (draws !== d0) viol('tingRandom', { label, p, drop, draws: draws - d0 }); return r; };
  if (opts.huDiscard === false && g.huDiscard !== false) return false; // this engine has no such switch
  if (opts.mingPao != null && g.mingPao !== opts.mingPao) return false;
  for (let i = 0; i < ROUNDS; i++) { await g.playRound(); leftover('roundEnd'); inc('rounds'); }
  return true;
}

(async () => {
  const t0 = Date.now(), ran = [];
  flipForcedExamples();
  tingExamples();
  const variants = [];
  for (const mode of (E.MODES ? Object.keys(E.MODES) : [null])) for (const huDiscard of [null, false]) {
    const opts = {}; if (mode) opts.mode = mode; if (huDiscard === false) opts.huDiscard = false;
    variants.push([(mode || 'default') + (huDiscard === false ? ' / no 放炮' : ''), opts]);
  }
  // 放炮必胡 and 打明跑 are game options (the start page switches them per game), so the rule sets are also played with them switched. 冷江 (放炮罚 scoring) as the
  // pages that call it 放炮罚 describe it has a discard that can win must win. 打明跑 is played with the setting each rule set is not played with (祁东 on, 冷江 off),
  // alone, with 放炮必胡 and without 放炮, so every rule set runs with it on and with it off.
  if (E.MODES) for (const mode of Object.keys(E.MODES)) {
    const ming = !E.MODES[mode].mingPao, name = ming ? '打明跑' : 'no 打明跑';
    variants.push([mode + ' / 放炮必胡', { mode, mustHuDiscard: true }]);
    variants.push([mode + ' / ' + name, { mode, mingPao: ming }]);
    variants.push([mode + ' / 放炮必胡 / ' + name, { mode, mustHuDiscard: true, mingPao: ming }]);
    variants.push([mode + ' / no 放炮 / ' + name, { mode, huDiscard: false, mingPao: ming }]);
  }
  // 跑牌自己决定: the engine asks askPao (answered at random) instead of 跑ing by itself
  for (const [label, opts] of [['qidong / 跑牌自己决定', { mode: 'qidong', paoAuto: false }], ['qidong / no 放炮 / 跑牌自己决定', { mode: 'qidong', paoAuto: false, huDiscard: false }], ['lengjiang / 放炮必胡 / 跑牌自己决定', { mode: 'lengjiang', mustHuDiscard: true, paoAuto: false }]]) variants.push([label, opts]);
  for (const [label, opts] of variants) if (await run(label, opts)) ran.push(label);
  console.log('ting.js', { variants: ran, roundsEach: ROUNDS, passProb: PASS, specSample: SAMPLE, randomDraws: draws, seconds: ((Date.now() - t0) / 1000).toFixed(1) });
  console.log(stat); console.log('violations', V);
  for (const k of ['askPao', 'discardWinAsked', 'discardWinForced', 'predictedOffers', 'askHu', 'previewCompared', 'leftChecked', 'specEntries', 'specLegal', 'specPassed', 'specShort', 'flipForcedExamples', 'flipForcedFlips', 'flipForcedTrue', 'flipForcedOther', 'flipForcedSelfMeld', 'mingPaoBarred', 'mingPaoOffNoBar', 'tingExamples', 'tingExampleRows', 'tingCalls']) if (!stat[k]) { console.log('nothing was checked for', k); process.exit(1); }
  if (Object.keys(V).length) process.exit(1);
})();
