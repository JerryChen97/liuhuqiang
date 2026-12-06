// 听牌 hint checker: plays rounds with random passes and compares Game.ting with what the engine really does.
//  1. offers: whenever a card appears (flip, discard, the dealer's opening card), the seats the hint says can win
//     on it by that route are exactly the seats the engine then offers the win to, in order, with the same 胡息;
//  2. preview: the hint for "hand without the card I am about to discard" equals the hint after discarding it;
//  3. left: the copies a seat has not seen are exactly the copies in the deck and in the other hands;
//  4. on a sample of positions, every entry is rebuilt from the independent checker in hucheck.js (specHu) and
//     from 过胡 values tracked here, not read from the engine.
// Usage: node test/ting.js [rounds=600] [passProbability=0.5] [specSample=0.05]. Runs every rule set the engine has,
// with and without 放炮 where the engine has that switch. Exits 1 on any violation.
const E = require('../engine.js');
const { specHu } = require('./hucheck.js');
const ROUNDS = +process.argv[2] || 600, PASS = process.argv[3] != null ? +process.argv[3] : 0.5, SAMPLE = process.argv[4] != null ? +process.argv[4] : 0.05;
const V = {}, stat = {};
const viol = (k, d) => { V[k] = (V[k] || 0) + 1; if (V[k] <= 2) console.log('VIOL', k, JSON.stringify(d)); };
const inc = (k, n) => { stat[k] = (stat[k] || 0) + (n == null ? 1 : n); };
const SRCS = ['self', 'flip', 'discard'];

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
    T.exp = exp; T.card = c; T.asked = null; inc('cards'); inc('predictedOffers', exp.length);
  }
  const leftover = (where) => { if (T && T.exp && T.exp.length) viol('inHintButNotOffered', { label, where, card: T.card, left: T.exp }); if (T) T.exp = null; };
  const io = {
    askHu: async (p, h, c) => {
      inc('askHu');
      const e = T.exp && T.exp.length ? T.exp.shift() : null;
      if (!e || T.card !== c) viol('offeredButNotInHint', { label, p, c, hu: h.hu, passed: T.passedHu[p] });
      else if (e.p !== p) viol('offerOrder', { label, got: p, exp: e.p, c });
      else if (e.hu !== h.hu) viol('offerHu', { label, p, c, hint: e.hu, engine: h.hu });
      const yes = Math.random() > PASS; if (!yes) T.passedHu[p] = h.hu; T.asked = { p, yes }; return yes;
    },
    askPeng: async () => Math.random() > PASS,
    askChi: async (p, c, plans) => (Math.random() > PASS ? E.AI.chi(g.players[p], c, plans) : null),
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
      if (type === 'deal') {
        T = { passedHu: Array(N()).fill(0), exp: null, card: null, preview: null, asked: null };
        // the dealer may win on the opening card: the hint for "hand without that card" must say so
        const list = g.ting(d.dealer, d.shown);
        if (list === null) viol('dealNull', { label });
        expectOffers([d.dealer], d.shown, () => 'self', { [d.dealer]: list });
        return;
      }
      if (type === 'win') {
        // a win without a question (a rule set that forces the win) must still be the first one the hint predicted
        if (!(T.asked && T.asked.yes && T.asked.p === d.winner)) { const e = T.exp && T.exp.length ? T.exp.shift() : null; if (!e || e.p !== d.winner || e.hu !== d.h.hu) viol('winNotInHint', { label, winner: d.winner, e }); inc('winWithoutAsk'); }
        T.exp = null; return;
      }
      if (type === 'flip' || type === 'discard') {
        leftover(type);
        const P = d.p, c = d.c, n = N(), plP = g.players[P];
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
        const forcedSelf = type === 'flip' && (plP.hand[c] >= 2 || plP.melds.some((m) => m.kind === 'wei' && m.t === c));
        const order = type === 'flip' ? (forcedSelf ? [P] : Array.from({ length: n }, (_, k) => (P + k) % n)) : Array.from({ length: n - 1 }, (_, k) => (P + k + 1) % n);
        expectOffers(order, c, (p) => (p === P ? 'self' : type), hints);
        return;
      }
      if (type === 'meld' || type === 'drop' || type === 'huang') leftover(type);
    }
  };
  g = new E.Game(io, Object.assign({ xingBonus: 1 }, opts));
  if (opts.huDiscard === false && g.huDiscard !== false) return false; // this engine has no such switch
  for (let i = 0; i < ROUNDS; i++) { await g.playRound(); leftover('roundEnd'); inc('rounds'); }
  return true;
}

(async () => {
  const t0 = Date.now(), ran = [];
  for (const mode of (E.MODES ? Object.keys(E.MODES) : [null])) for (const huDiscard of [null, false]) {
    const opts = {}; if (mode) opts.mode = mode; if (huDiscard === false) opts.huDiscard = false;
    const label = (mode || 'default') + (huDiscard === false ? ' / no 放炮' : '');
    if (await run(label, opts)) ran.push(label);
  }
  console.log('ting.js', { variants: ran, roundsEach: ROUNDS, passProb: PASS, specSample: SAMPLE, seconds: ((Date.now() - t0) / 1000).toFixed(1) });
  console.log(stat); console.log('violations', V);
  for (const k of ['predictedOffers', 'askHu', 'previewCompared', 'leftChecked', 'specEntries', 'specLegal', 'specPassed', 'specShort']) if (!stat[k]) { console.log('nothing was checked for', k); process.exit(1); }
  if (Object.keys(V).length) process.exit(1);
})();
