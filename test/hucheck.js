// Independent brute-force 胡 checker, compared against engine.checkHu on random states.
// Usage: node test/hucheck.js [iterations per hand size=30000] [deal=both 14 and 20]. Exits 1 on any mismatch.
// The random states come from a seed (test/kit.js runSeed: SEED from the environment, or a new one each run), one stream per hand size; the first line says the seed,
// and a run with a mismatch ends with the command that checks the same states again.
const E = require('../engine.js');
const big = t => t >= 10 ? 1 : 0, num = t => t % 10;
const HU = { ti: [9, 12], pao: [6, 9], wei: [3, 6], peng: [1, 3], kan: [3, 6] };
// all valid 3-card combos (as sorted type arrays)
const COMBOS = [];
for (let a = 0; a < 20; a++) for (let b = a; b < 20; b++) for (let c = b; c < 20; c++) {
  const g = [a, b, c]; let ok = false, hu = 0;
  const sameCase = big(a) === big(b) && big(b) === big(c);
  if (sameCase && b === a + 1 && c === b + 1) { ok = true; if (num(a) === 0) hu = big(a) ? 6 : 3; }
  if (sameCase && num(a) === 1 && num(b) === 6 && num(c) === 9) { ok = true; hu = big(a) ? 6 : 3; }
  if (num(a) === num(b) && num(b) === num(c) && !sameCase && !(a === b && b === c)) ok = true; // jiao
  if (ok) COMBOS.push({ g, hu });
}
function specHu(pl, c, src, strictWei) {
  const cnt = pl.hand.slice(); let hu = 0, q = 0, used = false;
  for (const m of pl.melds) {
    let h = m.hu, kind = m.kind;
    if (!used && m.t === c && (m.kind === 'wei' || (m.kind === 'peng' && src !== 'discard'))) {
      kind = (m.kind === 'wei' && src === 'self') ? 'ti' : 'pao'; h = HU[kind][big(c)]; used = true;
    }
    if (kind === 'ti' || kind === 'pao') q++;
    hu += h;
  }
  const forced = []; // types that must be whole triple/quad
  for (let t = 0; t < 20; t++) if (pl.hand[t] >= 3) forced.push(t);
  let tripKind = null;
  if (!used) {
    if (cnt[c] === 3) { const k = src === 'self' ? 'ti' : 'pao'; cnt[c] = 0; q++; hu += HU[k][big(c)]; }
    else { cnt[c]++; if (cnt[c] === 3) tripKind = src === 'self' ? 'wei' : 'peng'; }
  }
  // strict reading: an own flip onto a pair is a forced 偎 and cannot be split
  if (strictWei && tripKind === 'wei') { cnt[c] = 0; hu += HU.wei[big(c)]; tripKind = null; }
  for (const t of forced) {
    if (cnt[t] === 4) { cnt[t] = 0; q++; hu += HU.ti[big(t)]; }
    else if (cnt[t] === 3) { cnt[t] = 0; hu += HU.kan[big(t)]; }
  }
  let best = -1;
  const needPair = q >= 1;
  (function rec(acc, pairUsed) {
    let i = 0; while (i < 20 && !cnt[i]) i++;
    if (i === 20) { if (pairUsed === needPair && acc > best) best = acc; return; }
    if (cnt[i] >= 3 && i === c && tripKind) { cnt[i] -= 3; rec(acc + HU[tripKind][big(i)], pairUsed); cnt[i] += 3; if (strictWei && tripKind === 'wei') return; }
    if (needPair && !pairUsed && cnt[i] >= 2) { cnt[i] -= 2; rec(acc, true); cnt[i] += 2; }
    for (const { g, hu: h } of COMBOS) {
      if (!g.includes(i)) continue;
      const need = {}; for (const t of g) need[t] = (need[t] || 0) + 1;
      let ok = true; for (const t in need) if (cnt[t] < need[t]) ok = false;
      if (!ok) continue;
      for (const t of g) cnt[t]--; rec(acc + h, pairUsed); for (const t of g) cnt[t]++;
    }
  })(0, false);
  return best < 0 ? null : hu + best;
}
module.exports = { specHu, COMBOS };
if (require.main === module) {
  const kit = require('./kit.js'), SEED = kit.runSeed();
  const rnd = n => Math.floor(Math.random() * n);
  let N = 0, mism = 0, wins = 0, strictDiff = 0, exA = [], exB = [];
  const ITER = +process.argv[2] || 30000, DEALS = process.argv[3] ? [+process.argv[3]] : [14, 20], bad = [];
  console.log('hucheck.js seed', SEED);
  for (const DEAL of DEALS) kit.withRandom(kit.seeded(kit.partSeed(SEED, 'deal ' + DEAL)), () => { const mism0 = mism; for (let it = 0; it < ITER; it++) {
    // random state: draw from a shuffled deck
    const avail = Array(20).fill(4);
    const pl = { hand: Array(20).fill(0), melds: [] };
    const nm = rnd(DEAL === 20 ? 7 : 5); let quads = 0;
    for (let k = 0; k < nm; k++) {
      const r = rnd(10);
      if (r < 4) { const cb = COMBOS[rnd(COMBOS.length)]; const need = {}; for (const t of cb.g) need[t] = (need[t] || 0) + 1; let ok = true; for (const t in need) if (avail[t] < need[t]) ok = false; if (!ok) continue; for (const t of cb.g) avail[t]--; pl.melds.push({ kind: 'chi', t: -1, cards: cb.g.slice(), hu: cb.hu }); }
      else { const t = rnd(20); const kind = ['peng', 'peng', 'wei', 'wei', 'pao', 'ti'][r - 4]; const n = (kind === 'pao' || kind === 'ti') ? 4 : 3; if (avail[t] < 4) continue; avail[t] -= n; if (n === 4) quads++; pl.melds.push({ kind, t, cards: Array(n).fill(t), hu: HU[kind][big(t)] }); }
    }
    const mc = pl.melds.reduce((a, m) => a + m.cards.length, 0);
    const target = DEAL + Math.max(0, quads - 1);
    let hs = target - mc; if (hs < 1) continue;
    // biased hand generation: mostly build from groups
    const mode = rnd(3);
    const add = t => { if (avail[t] > 0 && hs > 0) { avail[t]--; pl.hand[t]++; hs--; return true; } return false; };
    let guard = 0;
    while (hs > 0 && guard++ < 200) {
      if (mode === 0) add(rnd(20));
      else { const r = rnd(10);
        if (r < 6 && hs >= 3) { const cb = COMBOS[rnd(COMBOS.length)]; const need = {}; for (const t of cb.g) need[t] = (need[t] || 0) + 1; let ok = true; for (const t in need) if (avail[t] < need[t]) ok = false; if (ok) for (const t of cb.g) add(t); }
        else if (r < 8 && hs >= 3) { const t = rnd(20); if (avail[t] >= 3) { add(t); add(t); add(t); } }
        else if (r < 9 && hs >= 2) { const t = rnd(20); if (avail[t] >= 2) { add(t); add(t); } }
        else add(rnd(20)); }
    }
    if (hs > 0) continue;
    if (pl.hand.some(v => v > 3)) continue;
    // incoming card
    const cands = []; for (let t = 0; t < 20; t++) if (avail[t] > 0) cands.push(t);
    for (const c of cands) for (const src of ['self', 'flip', 'discard']) {
      const a = E.checkHu(pl, c, src), b = specHu(pl, c, src, true), s = specHu(pl, c, src, false);
      N++;
      const av = a ? a.hu : null;
      if (av !== b) { mism++; if (exA.length < 5) exA.push({ hand: pl.hand.join(''), melds: pl.melds.map(m => m.kind + ':' + m.cards.join('.')), c, src, engine: av, mine: b }); }
      if (b !== null) wins++;
      if (b !== s) { strictDiff++; if (exB.length < 5 && (s === null || s < 6) && b >= 6) exB.push({ hand: pl.hand.join(''), melds: pl.melds.map(m => m.kind + ':' + m.cards.join('.')), c, src, loose: b, strict: s }); }
      if (a) { // structural validation of engine groups
        const n = a.groups.reduce((x, g) => x + g.cards.length, 0), hsum = a.groups.reduce((x, g) => x + g.hu, 0);
        const tot = pl.hand.reduce((x, y) => x + y, 0) + mc + 1;
        if (n !== tot || hsum !== a.hu) { mism++; if (exA.length < 5) exA.push({ struct: true, n, tot, hsum, hu: a.hu }); }
      }
    }
  } if (mism > mism0) bad.push(DEAL); });
  console.log({ deals: DEALS, cases: N, winnable: wins, mismatches: mism, winsOnlyBySplittingForcedWei: strictDiff });
  if (mism) {
    console.log(JSON.stringify(exA, null, 1));
    for (const DEAL of bad) console.log('to check the same states again: SEED=' + SEED + ' node test/hucheck.js ' + ITER + ' ' + DEAL);
    process.exit(1);
  }
}
