// Full-game checker: plays rounds with random passes and verifies turn order, claim priority,
// forced actions, 臭牌, 过胡, hand sizes, scoring and dealer succession against an independent spec.
// It runs every rule set listed in VARIANTS (player count, deal size, 起胡 line and the optional switches).
// Under 放炮罚 (冷江) it also checks the 名堂 scoring (re-derived here from the winning hand), the dealer's loss for a drawn round
// (`huang`, written out per variant), every match settlement (written out again in this file), and, in the variants that
// switch 放炮必胡 on, the forced win on a discard. 'lengjiang-strict' is 冷江 with the three unconfirmed details switched
// on (放炮必胡, 打明跑, 10 胡 for a drawn round): what the 娄底放炮罚 rule pages describe.
// Usage: node test/flow.js [passProbability=0.4] [rounds per variant=2000] [variant name]. Exits 1 on any violation.
const E = require('../engine.js');
const { specHu } = require('./hucheck.js');
const VARIANTS = [
  { name: 'qidong', opts: { mode: 'qidong' } },
  { name: 'qidong-no-fangpao', opts: { mode: 'qidong', huDiscard: false } },
  { name: 'lengjiang', opts: { mode: 'lengjiang' }, huang: 0 },
  { name: 'lengjiang-no-fangpao', opts: { mode: 'lengjiang', huDiscard: false }, huang: 0 },
  { name: 'lengjiang-mingpao', opts: { mode: 'lengjiang', mingPao: true }, huang: 0 },
  { name: 'lengjiang-strict', opts: { mode: 'lengjiang', mustHuDiscard: true, mingPao: true, huangPenalty: 10 }, huang: 10 },
  { name: 'lengjiang-strict-no-fangpao', opts: { mode: 'lengjiang', mustHuDiscard: true, mingPao: true, huangPenalty: 10, huDiscard: false }, huang: 10 },
  // the start page has a switch for each of 放炮, 放炮必胡 and 打明跑 (放炮必胡 only while 放炮 is on): with the variants above, every combination of the
  // three is played on both rule sets, 打明跑 on and off each time (the combinations with 放炮 off are one each: 放炮必胡 does nothing then)
  { name: 'qidong-no-mingpao', opts: { mode: 'qidong', mingPao: false } },
  { name: 'qidong-must', opts: { mode: 'qidong', mustHuDiscard: true } },
  { name: 'qidong-must-no-mingpao', opts: { mode: 'qidong', mustHuDiscard: true, mingPao: false } },
  { name: 'qidong-no-fangpao-no-mingpao', opts: { mode: 'qidong', huDiscard: false, mingPao: false } },
  { name: 'lengjiang-must', opts: { mode: 'lengjiang', mustHuDiscard: true }, huang: 0 },
  { name: 'lengjiang-no-fangpao-mingpao', opts: { mode: 'lengjiang', huDiscard: false, mingPao: true }, huang: 0 },
  // three players under 几胡几分 with 打明跑 and 翻醒: nobody plays this now, but the engine still has the path and it stays checked
  { name: 'lengjiang-share-mingpao-xing', opts: { mode: 'lengjiang', scoring: 'share', mingPao: true, xing: true } }
];
const isRed = (t) => t % 10 === 1 || t % 10 === 6 || t % 10 === 9;
// 放炮罚 win value: 名堂 double the 胡息 or make the win count as 100; everything stacks, at most 200
function specFangpao(r, x) {
  const cards = r.h.groups.reduce((a, gr) => a.concat(gr.cards), []), reds = cards.filter(isRed).length, ids = [];
  let hundred = false, mult = 1;
  const h100 = (id) => { hundred = true; ids.push(id); }, x2 = (id) => { mult *= 2; ids.push(id); };
  if (x.tian) h100('tian');
  if (x.di) h100('di');
  if (reds >= 13) h100('shisanhong'); else if (reds >= 10) x2('honghu');
  if (reds === 0) h100('wuhu');
  if (reds === 1) x2('yidianhong');
  // 一块匾 (the 冷江 friend: 只有一注牌为红色): all the red cards lie in one 门子, that 门子 has no black card in it, and it is not the 将.
  // Written from that sentence and not from engine.js: the 将 is told apart by its size (the only group of two cards), not by the
  // engine's kind label, and every kind of 门子 counts (一句话, 绞牌, 坎, 碰, 偎, 提, 跑, 吃). `kind` is only used for the counters.
  const homes = new Set(); r.h.groups.forEach((gr, gi) => gr.cards.forEach((c) => { if (isRed(c)) homes.add(gi); }));
  if (homes.size === 1) { const only = r.h.groups[[...homes][0]]; if (only.cards.length >= 3 && only.cards.every(isRed)) { x2('yikuaibian'); ids.push('yikuaibian:' + only.kind); } }
  if (r.h.hu === 30) h100('sanshihu');
  if (r.h.hu === 20) x2('kahu');
  if (r.src !== 'discard' && x.deckLeft === 0) x2('haidi');
  if (r.src === 'self' && !x.tian) x2('zimo');
  return { units: Math.min(200, (hundred ? Math.max(r.h.hu, 100) : r.h.hu) * mult), ids };
}
let V, stat, g, T; // V: violations, stat: counters, T: per-round trackers
const viol = (k, d) => { V[k] = (V[k] || 0) + 1; if (V[k] <= 2) console.log('VIOL', k, JSON.stringify(d)); };
const inc = k => stat[k] = (stat[k] || 0) + 1;
const PASS = +process.argv[2] || 0.4;
const seatsAfter = (P, count, from) => Array.from({ length: count }, (_, k) => (P + from + k) % g.n); // `count` seats starting `from` places after P
const io = {
  askHu: async (p, h, c) => {
    inc('askHu');
    if (g.cur && g.cur.src === 'discard' && g.mustHuDiscard) viol('askedHuOnForcedDiscard', { p });
    if (h.hu < g.minHu) viol('hu<min', { p, hu: h.hu, min: g.minHu });
    if (g.players[p].dead) viol('deadAskedHu', { p });
    if (h.hu <= T.passedHu[p]) viol('guohu', { p, hu: h.hu, passed: T.passedHu[p] });
    if (T.expectHu) { const e = T.expectHu.shift(); if (e !== p) viol('huOrder', { got: p, exp: e }); }
    else if (g.cur) viol('unexpectedHuAsk', { p });
    const yes = Math.random() > PASS; if (!yes) T.passedHu[p] = h.hu; else T.huTaken = true; return yes;
  },
  askPeng: async (p, c) => {
    inc('askPeng');
    if (T.expectHu && T.expectHu.length) viol('pengBeforeHu', { p, left: T.expectHu });
    if (T.noPeng[p].has(c)) viol('choupai-peng', { p, c });
    if (g.players[p].dead) viol('deadAskedPeng', { p });
    if (T.mingpao[p]) viol('mingpaoAskedPeng', { p });
    if (g.cur.p === p) viol('pengOwn', {});
    if (g.players[p].hand[c] !== 2) viol('pengNoPair', {});
    const yes = Math.random() > PASS; if (!yes) T.noPeng[p].add(c); return yes;
  },
  askChi: async (p, c, plans) => {
    inc('askChi');
    if (T.expectHu && T.expectHu.length) viol('chiBeforeHu', { p });
    if (T.noChi[p].has(c)) viol('choupai-chi-passed', { p, c });
    if (T.dropped[p].has(c)) viol('choupai-chi-ownDropped', { p, c });
    if (T.everOut[p].has(c)) viol('choupai-chi-ownEarlier', { p, c });
    if (g.players[p].dead) viol('deadAskedChi', { p });
    if (T.mingpao[p]) viol('mingpaoAskedChi', { p });
    const P = g.cur.p, ok = g.cur.src === 'flip' ? (p === P || p === (P + 1) % g.n) : p === (P + 1) % g.n;
    if (!ok) viol('chiSeat', { p, P, src: g.cur.src });
    const pl = g.players[p];
    for (const plan of plans) {
      const h = pl.hand.slice(); h[c]++;
      for (const gr of plan) for (const t of gr) { if (pl.hand[t] >= 3) viol('chiSplitsKan', {}); h[t]--; }
      if (h.some(v => v < 0)) viol('chiPlanNeg', { plan });
      if (h[c] !== 0) viol('bipaiIncomplete', { plan, c });
      if (!plan[0].includes(c)) viol('chiFirstNoC', {});
    }
    let r = Math.random() > PASS ? E.AI.chi(pl, c, plans) : null;
    if (Math.random() < 0.3) r = plans[Math.floor(Math.random() * plans.length)];
    if (!r) T.noChi[p].add(c); return r;
  },
  askDiscard: async (p, opts) => {
    inc('askDiscard');
    const pl = g.players[p];
    if (E.total(pl) !== E.target(pl, g.deal) + 1) viol('discardSize', { p, tot: E.total(pl), tg: E.target(pl, g.deal) });
    for (const t of opts) if (pl.hand[t] >= 3 || pl.hand[t] <= 0) viol('discardKan', {});
    T.expectDiscarder = null;
    return Math.random() < 0.5 ? opts[Math.floor(Math.random() * opts.length)] : E.AI.discard(pl, opts);
  },
  event: async (type, d) => {
    inc('ev:' + type);
    const N = g.n;
    let n = g.deck.length + (g.cur ? 1 : 0);
    for (const pl of g.players) n += E.total(pl) + pl.discards.length;
    if (type !== 'win' && type !== 'huang' && type !== 'deal' && n !== 80) viol('conservation', { type, n });
    if (type === 'deal') {
      const seats = () => Array.from({ length: N }, (_, i) => i);
      T = { passedHu: Array(N).fill(0), noPeng: seats().map(() => new Set()), noChi: seats().map(() => new Set()), dropped: seats().map(() => new Set()), everOut: seats().map(() => new Set()), mingpao: Array(N).fill(false), next: null, expectHu: null, dealDone: false, dealer: d.dealer, nDisc: 0 };
      const size = (i) => g.players[i].hand.reduce((a, b) => a + b, 0);
      if (size(d.dealer) !== g.deal + 1) viol('dealerSize', { got: size(d.dealer), want: g.deal + 1 });
      for (let i = 0; i < N; i++) if (i !== d.dealer && size(i) !== g.deal) viol('otherSize', { i, got: size(i), want: g.deal });
      if (g.deck.length !== 80 - N * g.deal - 1) viol('deckAfterDeal', { got: g.deck.length });
    }
    if (type === 'flip' || type === 'discard') {
      if (type === 'discard') T.nDisc++;
      if (type === 'flip') { if (T.next != null && T.next !== d.p) viol('turnOrder', { exp: T.next, got: d.p }); for (let i = 0; i < N; i++) { const pl = g.players[i]; if (E.total(pl) !== E.target(pl, g.deal)) { if (E.discardable(pl).length) viol('sizeAtFlip', { i, tot: E.total(pl), tg: E.target(pl, g.deal) }); else inc('stuckOverfullNoDiscard'); } } }
      if (type === 'discard' && !T.firstDiscard) { T.firstDiscard = true; if (d.p !== T.dealer) inc('firstDiscardNotDealer'); }
      // expected hu askers
      const P = d.p, c = d.c, exp = [];
      const plP = g.players[P];
      const forcedSelf = type === 'flip' && (plP.hand[c] >= 2 || plP.melds.some(m => m.kind === 'wei' && m.t === c));
      const order = type === 'flip' ? (forcedSelf ? [P] : seatsAfter(P, N, 0)) : (g.huDiscard ? seatsAfter(P, N - 1, 1) : []);
      for (const p of order) { if (g.players[p].dead) continue; const h = specHu(g.players[p], c, p === P ? 'self' : type, true); if (h != null && h >= g.minHu && h > T.passedHu[p]) exp.push(p); }
      T.expectHu = exp; T.huTaken = false; T.lastOut = { P, c, type };
      // 放炮必胡: no prompt; the first player in seat order who can win on the discard wins at once
      // (undefined: not a forced situation, null: forced but nobody can win)
      T.forced = type === 'discard' && g.mustHuDiscard ? (exp.length ? exp[0] : null) : undefined;
      if (T.forced !== undefined) T.expectHu = [];
      // forced-claim expectations
      T.expClaim = null;
      T.weiBefore = g.players.some((pl) => pl.melds.some((m) => m.kind === 'wei' && m.t === c));
      if (forcedSelf) T.expClaim = { p: P, kind: (plP.hand[c] === 3 || plP.melds.some(m => m.kind === 'wei' && m.t === c)) ? 'ti' : 'wei' };
      else for (const p of (type === 'flip' ? seatsAfter(P, N, 0) : seatsAfter(P, N - 1, 1))) {
        const pl = g.players[p];
        if (pl.melds.some(m => m.t === c && (m.kind === 'wei' || (m.kind === 'peng' && type === 'flip'))) || (p !== P && pl.hand[c] === 3)) { T.expClaim = { p, kind: 'pao' }; break; }
      }
    }
    if (type === 'win' && T && T.forced !== undefined && T.lastOut && T.lastOut.type === 'discard') {
      if (T.forced === null) viol('forcedWinUnexpected', { winner: d.winner });
      else if (d.winner !== T.forced) viol('forcedWinner', { exp: T.forced, got: d.winner });
    }
    if (type === 'meld' && T.lastOut && g.cur === null && T.dealDone) {
      if (typeof T.forced === 'number') viol('forcedWinSkipped', { exp: T.forced, d });
      if (T.expectHu && T.expectHu.length && !T.huTaken) viol('meldBeforeHuAsk', { left: T.expectHu, d });
      if (T.expClaim && (T.expClaim.p !== d.p || T.expClaim.kind !== d.kind)) viol('forcedClaimSkipped', { exp: T.expClaim, d });
      if (!T.expClaim && (d.kind === 'ti' || d.kind === 'pao' || d.kind === 'wei')) viol('unexpectedForced', { d });
      inc('meld:' + d.kind);
      if (d.p !== T.lastOut.P) T.everOut[T.lastOut.P].add(T.lastOut.c);
      if (g.mingPao && d.kind === 'pao' && T.lastOut.type === 'discard' && T.weiBefore) { T.mingpao[T.lastOut.P] = true; inc('mingpao'); }
      T.next = (d.p + 1) % N; T.expectHu = null;
    }
    if (type === 'drop') {
      if (typeof T.forced === 'number') viol('forcedWinSkipped', { exp: T.forced, d });
      if (T.expectHu && T.expectHu.length) viol('dropBeforeHuAsk', { left: T.expectHu });
      if (T.expClaim) viol('dropDespiteForced', { exp: T.expClaim });
      T.dropped[d.p].add(d.c); T.everOut[d.p].add(d.c); T.next = (d.p + 1) % N; T.expectHu = null;
      const dd = g.players[d.p].discards; if (dd[dd.length - 1] !== d.c) viol('dropPile', {});
    }
    if (type === 'flip') T.dealDone = true; if (type === 'discard') T.dealDone = true;
  }
};
async function run(variant, R) {
  V = {}; stat = {}; T = null;
  g = new E.Game(io, Object.assign({ xingBonus: 1 }, variant.opts));
  let prevDealer; const N = g.n;
  for (let i = 0; i < R; i++) {
    prevDealer = g.dealer;
    const before = g.players.map(p => p.score);
    const r = await g.playRound();
    inc('res:' + r.type);
    if (r.type === 'huang') {
      if (g.dealer !== prevDealer) viol('huangDealer', {}); if (g.deck.length) viol('huangDeckNotEmpty', {});
      const d = g.players.map((p, k) => p.score - before[k]), e = Array(N).fill(0); if (g.scoring === 'fangpao') e[prevDealer] = -variant.huang;
      if (d.join() !== e.join()) viol('huangPenalty', { d, e });
    }
    else {
      if (g.dealer !== r.winner) viol('winnerDealer', {});
      const n = r.h.groups.reduce((a, x) => a + x.cards.length, 0), q = r.h.groups.filter(x => x.kind === 'ti' || x.kind === 'pao').length;
      if (n !== g.deal + 1 + Math.max(0, q - 1)) viol('winSize', { n, q });
      const pairs = r.h.groups.filter(x => x.kind === 'pair').length; if (pairs !== (q >= 1 ? 1 : 0)) viol('pairRule', { pairs, q });
      const delta = g.players.map((p, k) => p.score - before[k]);
      let cnt = 0;
      if (!!r.xing !== g.xing) viol('xingPresence', { has: !!r.xing, want: g.xing });
      if (r.xing) { for (const x of r.h.groups) for (const t of x.cards) if (t === r.xing.card) cnt++; if (cnt !== r.xing.count) viol('xingCount', { cnt, got: r.xing.count }); }
      const unit = r.h.hu + cnt;
      const exp = Array(N).fill(0);
      if (g.scoring === 'fangpao') {
        const sp = specFangpao(r, { tian: r.src === 'self' && !T.dealDone, di: r.src === 'discard' && r.from === T.dealer && T.nDisc === 1, deckLeft: g.deck.length });
        if (r.unit !== sp.units) viol('fangpaoUnit', { got: r.unit, want: sp.units, ids: sp.ids, got2: r.mingtang && r.mingtang.names.map((n) => n.id) });
        exp[r.winner] = sp.units; if (r.src === 'discard') exp[r.from] = -Math.min(sp.units, 100);
        for (const id of sp.ids) inc('mt:' + id);
      } else if (r.src === 'discard') { exp[r.from] -= (N - 1) * unit; exp[r.winner] += (N - 1) * unit; }
      else for (let k = 0; k < N; k++) if (k !== r.winner) { exp[k] -= unit; exp[r.winner] += unit; }
      if (exp.join() !== delta.join()) viol('score', { exp, delta });
      if (r.src === 'discard' && r.from === r.winner) viol('paoSelf', {});
      if (r.src === 'discard' && !g.huDiscard) viol('discardWinWhereOff', {});
      inc('src:' + r.src);
    }
    // 满 100 胡 ends a match: settle it by the written-out formula and start the next one
    if (g.scoring === 'fangpao') {
      const over = g.players.some((p) => p.score >= 100);
      if (over !== g.matchOver()) viol('matchOver', { over });
      if (over) {
        const rd = g.players.map((p) => Math.round(p.score / 10) * 10), lo = Math.min(...rd), a = rd.map((v) => v - lo), sum = a.reduce((x, y) => x + y, 0);
        const fin = a.map((v) => (N - 1) * v - (sum - v)), m = g.settleMatch();
        if (m.final.join() !== fin.join() || m.a.join() !== a.join()) viol('settlement', { m, fin });
        if (fin.reduce((x, y) => x + y, 0) !== 0) viol('settlementSum', { fin });
        const tot = g.players.map((p, k) => p.total + fin[k]);
        g.newMatch();
        if (g.players.some((p, k) => p.total !== tot[k] || p.score !== 0)) viol('newMatch', {});
        inc('matches');
      }
    }
  }
  if (g.scoring === 'fangpao' && g.players.reduce((x, p) => x + p.total, 0) !== 0) viol('totalsNotZero', {});
  console.log('==', variant.name, '| players', g.n, 'deal', g.deal, 'minHu', g.minHu, 'pass prob', PASS, 'rounds', R);
  console.log(stat); console.log('violations', V);
  return Object.keys(V).length;
}
(async () => {
  const R = +process.argv[3] || 2000, only = process.argv[4]; let bad = 0;
  for (const v of VARIANTS) if (!only || only === v.name) bad += await run(v, R);
  if (bad) process.exit(1);
})();
