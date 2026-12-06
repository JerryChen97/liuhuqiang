// Full-game checker: plays rounds with random passes and verifies turn order, claim priority,
// forced actions, 臭牌, 过胡, hand sizes, scoring and dealer succession against an independent spec.
// Usage: node test/flow.js [passProbability=0.4] [rounds=5000]. Exits 1 on any violation.
const E = require('../engine.js');
const { specHu } = require('./hucheck.js');
const V = {}; const viol = (k, d) => { V[k] = (V[k] || 0) + 1; if (V[k] <= 2) console.log('VIOL', k, JSON.stringify(d)); };
const stat = {};
const inc = k => stat[k] = (stat[k] || 0) + 1;
let g, T; // T: per-round trackers
const PASS = +process.argv[2] || 0.4;
const io = {
  askHu: async (p, h, c) => {
    inc('askHu');
    if (h.hu < 6) viol('hu<6', { p, hu: h.hu });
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
    const P = g.cur.p, ok = g.cur.src === 'flip' ? (p === P || p === (P + 1) % 4) : p === (P + 1) % 4;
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
    if (E.total(pl) !== E.target(pl) + 1) viol('discardSize', { p, tot: E.total(pl), tg: E.target(pl) });
    for (const t of opts) if (pl.hand[t] >= 3 || pl.hand[t] <= 0) viol('discardKan', {});
    T.expectDiscarder = null;
    return Math.random() < 0.5 ? opts[Math.floor(Math.random() * opts.length)] : E.AI.discard(pl, opts);
  },
  event: async (type, d) => {
    inc('ev:' + type);
    let n = g.deck.length + (g.cur ? 1 : 0);
    for (const pl of g.players) n += E.total(pl) + pl.discards.length;
    if (type !== 'win' && type !== 'huang' && type !== 'deal' && n !== 80) viol('conservation', { type, n });
    if (type === 'deal') { T = { passedHu: [0, 0, 0, 0], noPeng: [0, 1, 2, 3].map(() => new Set()), noChi: [0, 1, 2, 3].map(() => new Set()), dropped: [0, 1, 2, 3].map(() => new Set()), everOut: [0, 1, 2, 3].map(() => new Set()), mingpao: [false, false, false, false], next: null, expectHu: null, dealDone: false, dealer: d.dealer };
      if (g.players[d.dealer].hand.reduce((a, b) => a + b, 0) !== 15) viol('dealer15', {});
      for (let i = 0; i < 4; i++) if (i !== d.dealer && g.players[i].hand.reduce((a, b) => a + b, 0) !== 14) viol('other14', {}); }
    if (type === 'flip' || type === 'discard') {
      if (type === 'flip') { if (T.next != null && T.next !== d.p) viol('turnOrder', { exp: T.next, got: d.p }); for (let i = 0; i < 4; i++) { const pl = g.players[i]; if (E.total(pl) !== E.target(pl)) { if (E.discardable(pl).length) viol('sizeAtFlip', { i, tot: E.total(pl), tg: E.target(pl) }); else inc('stuckOverfullNoDiscard'); } } }
      if (type === 'discard' && !T.firstDiscard) { T.firstDiscard = true; if (d.p !== T.dealer) inc('firstDiscardNotDealer'); }
      // expected hu askers
      const P = d.p, c = d.c, exp = [];
      const plP = g.players[P];
      const forcedSelf = type === 'flip' && (plP.hand[c] >= 2 || plP.melds.some(m => m.kind === 'wei' && m.t === c));
      const order = type === 'flip' ? (forcedSelf ? [P] : [0, 1, 2, 3].map(k => (P + k) % 4)) : [1, 2, 3].map(k => (P + k) % 4);
      for (const p of order) { if (g.players[p].dead) continue; const h = specHu(g.players[p], c, p === P ? 'self' : type, true); if (h != null && h >= 6 && h > T.passedHu[p]) exp.push(p); }
      T.expectHu = exp; T.huTaken = false; T.lastOut = { P, c, type };
      // forced-claim expectations
      T.expClaim = null;
      T.weiBefore = g.players.some((pl) => pl.melds.some((m) => m.kind === 'wei' && m.t === c));
      if (forcedSelf) T.expClaim = { p: P, kind: (plP.hand[c] === 3 || plP.melds.some(m => m.kind === 'wei' && m.t === c)) ? 'ti' : 'wei' };
      else for (const p of (type === 'flip' ? [0, 1, 2, 3] : [1, 2, 3]).map(k => (P + k) % 4)) {
        const pl = g.players[p];
        if (pl.melds.some(m => m.t === c && (m.kind === 'wei' || (m.kind === 'peng' && type === 'flip'))) || (p !== P && pl.hand[c] === 3)) { T.expClaim = { p, kind: 'pao' }; break; }
      }
    }
    if (type === 'meld' && T.lastOut && g.cur === null && T.dealDone) {
      if (T.expectHu && T.expectHu.length && !T.huTaken) viol('meldBeforeHuAsk', { left: T.expectHu, d });
      if (T.expClaim && (T.expClaim.p !== d.p || T.expClaim.kind !== d.kind)) viol('forcedClaimSkipped', { exp: T.expClaim, d });
      if (!T.expClaim && (d.kind === 'ti' || d.kind === 'pao' || d.kind === 'wei')) viol('unexpectedForced', { d });
      inc('meld:' + d.kind);
      if (d.p !== T.lastOut.P) T.everOut[T.lastOut.P].add(T.lastOut.c);
      if (d.kind === 'pao' && T.lastOut.type === 'discard' && T.weiBefore) { T.mingpao[T.lastOut.P] = true; inc('mingpao'); }
      const pl = g.players[d.p]; T.next = (d.p + 1) % 4; T.expectHu = null;
    }
    if (type === 'drop') {
      if (T.expectHu && T.expectHu.length) viol('dropBeforeHuAsk', { left: T.expectHu });
      if (T.expClaim) viol('dropDespiteForced', { exp: T.expClaim });
      T.dropped[d.p].add(d.c); T.everOut[d.p].add(d.c); T.next = (d.p + 1) % 4; T.expectHu = null;
      const dd = g.players[d.p].discards; if (dd[dd.length - 1] !== d.c) viol('dropPile', {});
    }
    if (type === 'flip') T.dealDone = true; if (type === 'discard') T.dealDone = true;
  }
};
(async () => {
  g = new E.Game(io, { xingBonus: 1 });
  const R = +process.argv[3] || 5000; let prevDealer;
  for (let i = 0; i < R; i++) {
    prevDealer = g.dealer;
    const before = g.players.map(p => p.score);
    const r = await g.playRound();
    inc('res:' + r.type);
    if (r.type === 'huang') { if (g.dealer !== prevDealer) viol('huangDealer', {}); if (g.deck.length) viol('huangDeckNotEmpty', {}); }
    else {
      if (g.dealer !== r.winner) viol('winnerDealer', {});
      const s = specHu; // validate groups form the full hand
      const n = r.h.groups.reduce((a, x) => a + x.cards.length, 0), q = r.h.groups.filter(x => x.kind === 'ti' || x.kind === 'pao').length;
      if (n !== 15 + Math.max(0, q - 1)) viol('winSize', { n, q });
      const pairs = r.h.groups.filter(x => x.kind === 'pair').length; if (pairs !== (q >= 1 ? 1 : 0)) viol('pairRule', { pairs, q });
      const delta = g.players.map((p, k) => p.score - before[k]);
      let cnt = 0; for (const x of r.h.groups) for (const t of x.cards) if (t === r.xing.card) cnt++;
      const unit = r.h.hu + cnt;
      const exp = [0, 0, 0, 0]; if (r.src === 'discard') { exp[r.from] -= 3 * unit; exp[r.winner] += 3 * unit; } else for (let k = 0; k < 4; k++) if (k !== r.winner) { exp[k] -= unit; exp[r.winner] += unit; }
      if (exp.join() !== delta.join()) viol('score', { exp, delta });
      if (r.src === 'discard' && r.from === r.winner) viol('paoSelf', {});
      inc('src:' + r.src);
    }
  }
  console.log('PASS prob', PASS, 'rounds', R); console.log(stat); console.log('violations', V);
  if (Object.keys(V).length) process.exit(1);
})();
