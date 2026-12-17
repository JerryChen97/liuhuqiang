// Full-game checker: plays rounds with random passes and verifies turn order, claim priority,
// forced actions, 臭牌, 过胡, hand sizes, scoring and dealer succession against an independent spec.
// It runs every rule set listed in VARIANTS (player count, deal size, 起胡 line and the optional switches).
// Under 放炮罚 (冷江) it also checks the 名堂 scoring (re-derived here from the winning hand), the dealer's loss for a drawn round
// (`huang`, written out per variant), every match settlement (written out again in this file), and, in the variants that
// switch 放炮必胡 on, the forced win on a discard. 'lengjiang-strict' is 冷江 with the three unconfirmed details switched
// on (放炮必胡, 打明跑, 10 胡 for a drawn round): what the 娄底放炮罚 rule pages describe.
// 未听罚符 (祁东, 囤 × 番): a drawn round costs every seat that is not waiting 1 for each seat that is; waiting is written out again here (see the 黄牌 check).
// The '-pao-choice' variants play with paoAuto false (跑牌自己决定): the seat that can 跑 is asked (askPao answers yes or no at random)
// after everybody who can win and before the 碰 and the 吃; a 死手 is not asked and 跑s anyway; a no leaves the whole game state as it was (no
// 臭牌, no 过张, no 过胡 value, no 打明跑 mark) until the card is 吃'd or falls in front of whoever put it out.
// 一炮多响 (on by default in 祁东, off in 冷江): everybody who can win a discard is asked, the winners are exactly those who said yes (放炮必胡: all who can win), each is scored
// on its own and the changes of the round are their sum. Off (the '-single' variants of 祁东, and 冷江 as it is played): one winner, the first who says yes, nobody asked
// after him. 'lengjiang-multi' switches it on in 冷江.
// 放炮不胡罚 (冷江 under 放炮罚 only, provisional; `fine` and `huang` are written out per variant): a seat that says no to a DISCARD it can win on loses 30 胡息 at once, except while
// exactly one card is left in the deck (底牌); at that moment 放炮必胡 does not force the win either, the seat is asked. A drawn round costs the dealer 10. The scores of a round
// change by the win's payments (or the dealer's 10) less the fines this file counted from its own answers, so they may fall; the settlement must still cancel out.
// Usage: node test/flow.js [passProbability=0.4] [rounds per variant=2000] [variant name]. Exits 1 on any violation.
// Every random number of a variant (the shuffles, the computers' ties, this file's passes and answers) comes from one stream with a seed of its own, worked out from
// the run's seed (test/kit.js runSeed: SEED from the environment, or a new one each run) and the variant's name. The first line says the seed; a variant with a
// violation is named at the end with the command that plays its games again (SEED=... node test/flow.js 0.4 2000 <variant>).
// (A variant with `rounds` set plays at most that many: the 冷江 hands are twice as long, so their runs are the slow ones.)
const E = require('../engine.js');
const kit = require('./kit.js');
const { specHu } = require('./hucheck.js');
const SEED = kit.runSeed();
const VARIANTS = [
  { name: 'qidong', opts: { mode: 'qidong' } },
  { name: 'qidong-no-fangpao', opts: { mode: 'qidong', huDiscard: false } },
  // 一炮多响 switched off in 祁东: the first who says 胡 to a discard wins alone, as on main (and as in 冷江 by default); switched on in 冷江
  { name: 'qidong-single', opts: { mode: 'qidong', multiHu: false } },
  { name: 'qidong-must-single', opts: { mode: 'qidong', multiHu: false, mustHuDiscard: true } },
  { name: 'lengjiang-multi', opts: { mode: 'lengjiang', multiHu: true }, huang: 10, fine: 30 },
  { name: 'qidong-pao-choice', opts: { mode: 'qidong', paoAuto: false } },
  { name: 'qidong-pao-choice-no-fangpao', opts: { mode: 'qidong', paoAuto: false, huDiscard: false } },
  { name: 'lengjiang-pao-choice', opts: { mode: 'lengjiang', paoAuto: false }, huang: 10, fine: 30, rounds: 1000 },
  { name: 'lengjiang-strict-pao-choice', opts: { mode: 'lengjiang', paoAuto: false, mustHuDiscard: true, mingPao: true, huangPenalty: 10 }, huang: 10, fine: 30, rounds: 1000 },
  { name: 'lengjiang', opts: { mode: 'lengjiang' }, huang: 10, fine: 30 },
  { name: 'lengjiang-dapao200', opts: { mode: 'lengjiang', dapao: 200 }, huang: 10, fine: 30, rounds: 1000 },
  { name: 'lengjiang-no-fangpao', opts: { mode: 'lengjiang', huDiscard: false }, huang: 10, fine: 30 },
  { name: 'lengjiang-mingpao', opts: { mode: 'lengjiang', mingPao: true }, huang: 10, fine: 30 },
  { name: 'lengjiang-strict', opts: { mode: 'lengjiang', mustHuDiscard: true, mingPao: true, huangPenalty: 10 }, huang: 10, fine: 30 },
  { name: 'lengjiang-strict-no-fangpao', opts: { mode: 'lengjiang', mustHuDiscard: true, mingPao: true, huangPenalty: 10, huDiscard: false }, huang: 10, fine: 30 },
  // the start page has a switch for each of 放炮, 放炮必胡 and 打明跑 (放炮必胡 only while 放炮 is on): with the variants above, every combination of the
  // three is played on both rule sets, 打明跑 on and off each time (the combinations with 放炮 off are one each: 放炮必胡 does nothing then)
  { name: 'qidong-no-mingpao', opts: { mode: 'qidong', mingPao: false } },
  { name: 'qidong-must', opts: { mode: 'qidong', mustHuDiscard: true } },
  { name: 'qidong-must-no-mingpao', opts: { mode: 'qidong', mustHuDiscard: true, mingPao: false } },
  { name: 'qidong-no-fangpao-no-mingpao', opts: { mode: 'qidong', huDiscard: false, mingPao: false } },
  { name: 'lengjiang-must', opts: { mode: 'lengjiang', mustHuDiscard: true }, huang: 10, fine: 30 },
  { name: 'lengjiang-no-fangpao-mingpao', opts: { mode: 'lengjiang', huDiscard: false, mingPao: true }, huang: 10, fine: 30 },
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
  // 一块匾 (冷江's local rule: 只有一注牌为红色): all the red cards lie in one 门子, that 门子 has no black card in it, and it is not the 将.
  // Written from that sentence and not from engine.js: the 将 is told apart by its size (the only group of two cards), not by the
  // engine's kind label, and every kind of 门子 counts (一句话, 绞牌, 坎, 碰, 偎, 提, 跑, 吃). `kind` is only used for the counters.
  const homes = new Set(); r.h.groups.forEach((gr, gi) => gr.cards.forEach((c) => { if (isRed(c)) homes.add(gi); }));
  if (homes.size === 1) { const only = r.h.groups[[...homes][0]]; if (only.cards.length >= 3 && only.cards.every(isRed)) { x2('yikuaibian'); ids.push('yikuaibian:' + only.kind); } }
  if (r.h.hu === 30) h100('sanshihu');
  if (r.h.hu === 20) x2('kahu');
  if (r.src !== 'discard' && x.deckLeft === 0) x2('haidi');
  if (r.src === 'self' && !x.tian && !x.di) x2('zimo');      // 天胡 and 地胡 do not stack 自摸
  // 大炮: a win on the round's first card (地胡) is a fixed 100 (dapao 200: 200 when the hand has 红胡, 十三红, 一点珠, 一块匾 or 乌胡), not doubled
  if (x.di) return { units: x.dapao >= 200 && ['honghu', 'shisanhong', 'yidianhong', 'yikuaibian', 'wuhu'].some((id) => ids.includes(id)) ? 200 : 100, ids, dapao: true };
  return { units: Math.min(200, (hundred ? Math.max(r.h.hu, 100) : r.h.hu) * mult), ids };
}
// 祁东 囤 × 番, written from the rule table and not from engine.js. x: tian (the win came before any card was flipped or discarded),
// di (地胡: the winner is not the dealer and wins on the first card that came out in the round), xing (cards of the hand that match the 醒 card).
// the wait of a seat, written out here with test/hucheck.js: null when the hand is not at its waiting size, otherwise a bit mask of the cards that complete it by some way
// with at least minHu 胡息, 过胡 or not (a card the seat holds four of cannot come; a 死手 waits on nothing). The engine's own is Game.waitMask.
function specMask(pl) {
  if (E.total(pl) !== E.target(pl, g.deal)) return null;
  if (pl.dead) return 0;
  const srcs = g.huDiscard === false ? ['self', 'flip'] : ['self', 'flip', 'discard'];
  let m = 0;
  for (let c = 0; c < 20; c++) {
    const own = pl.hand[c] + pl.melds.reduce((a, x) => a + x.cards.filter((t) => t === c).length, 0);
    if (own < 4 && srcs.some((s) => { const h = specHu(pl, c, s, true); return h != null && h >= g.minHu; })) m |= 1 << c;
  }
  return m;
}
// 两立直 (祁东, 2 番), from the rule: the seat was waiting at its first discard (a seat that has not discarded yet: is waiting now), has not 吃'd or 碰'd, and its wait
// has stayed the same since. T.lz[p]: { open: no discard and no 吃 / 碰 yet, wait: the mask, or -1 once it is out of reach }. Looked at whenever the seat's own cards change.
function lzSpec(p, discarded) {
  const z = T.lz[p], m = specMask(g.players[p]);
  if (!z.open && z.wait < 0) return;
  if (m === null) { if (discarded) viol('lzDiscardSize', { p }); return; }
  if (z.open) { z.wait = m || -1; if (discarded) z.open = false; } else if (m !== z.wait) z.wait = -1;
}
function specQidong(r, x) {
  const reds = r.h.groups.reduce((a, gr) => a.concat(gr.cards), []).filter(isRed).length, ids = [];
  let fan = 0;
  if (x.tian) { fan += 5; ids.push('tian'); }
  if (x.di && !x.tian) { fan += 5; ids.push('di'); }
  if (reds === 0) { fan += 5; ids.push('hei'); }
  if (reds >= 10) { fan += 5; ids.push('dahong'); }
  if (reds === 1) { fan += 3; ids.push('yidianhong'); }
  const cards = r.h.groups.reduce((a, gr) => a.concat(gr.cards), []), bigs = cards.filter((t) => t >= 10).length;
  if (bigs === cards.length) { fan += 3; ids.push('quanda'); }
  if (bigs === 0) { fan += 3; ids.push('quanxiao'); }
  const seqs = r.h.groups.filter((gr) => !['kan', 'peng', 'wei', 'ti', 'pao'].includes(gr.kind));
  if (seqs.length === 0 || (seqs.length === 1 && seqs[0].cards.length === 2 && seqs[0].cards[0] === seqs[0].cards[1])) { fan += 3; ids.push('pengpeng'); }
  if (x.lz2 && !x.tian && !x.di) { fan += 2; ids.push('lianglizhi'); }
  if (r.src === 'self' && !x.tian && !x.di) { fan += 2; ids.push('zimo'); }
  const tun = Math.floor((r.h.hu - 3) / 3);
  return { units: (tun + x.xing) * (fan || 1), tun, fan: fan || 1, ids };
}
let VAR;      // the variant being played (its `fine`)
// 放炮不胡罚, from the rule: the 底牌 moment of a variant that has the fine
const lastCard = () => !!VAR.fine && g.deck.length === 1;
let V, stat, g, T; // V: violations, stat: counters, T: per-round trackers
const viol = (k, d) => { V[k] = (V[k] || 0) + 1; if (V[k] <= 2) console.log('VIOL', k, JSON.stringify(d)); };
const inc = k => stat[k] = (stat[k] || 0) + 1;
const PASS = +process.argv[2] || 0.4;
const seatsAfter = (P, count, from) => Array.from({ length: count }, (_, k) => (P + from + k) % g.n); // `count` seats starting `from` places after P
// Everything about the table that a declined 跑 must leave alone, as plain data
const tableSnap = () => g.players.map((pl) => ({ hand: pl.hand.join(','), melds: JSON.stringify(pl.melds), discards: pl.discards.slice(), noChi: [...pl.noChi].sort((a, b) => a - b), noPeng: [...pl.noPeng].sort((a, b) => a - b), passedHu: pl.passedHu, dead: pl.dead, mingpao: pl.mingpao, score: pl.score }));
// The first thing that happens after a 跑 was declined (a 碰 or 吃 question, or the card falling in front of whoever put it out) must find the table exactly
// as it was when the question was asked, except for what the fall itself does: the card in P's discards and in P's 臭牌 for 吃 and for 碰.
function declinedCheck(where) {
  const d = T && T.declined; if (!d) return; T.declined = null;
  const exp = d.snap, mark = (s) => [...new Set(s.concat([d.c]))].sort((a, b) => a - b);
  if (where === 'drop') { exp[d.P].discards = exp[d.P].discards.concat([d.c]); exp[d.P].noChi = mark(exp[d.P].noChi); exp[d.P].noPeng = mark(exp[d.P].noPeng); }
  const got = tableSnap();
  if (JSON.stringify(exp) !== JSON.stringify(got)) {
    const i = exp.findIndex((e, k) => JSON.stringify(e) !== JSON.stringify(got[k]));
    viol('declinedPaoChangedTable', { where, seat: i, field: Object.keys(exp[i]).filter((f) => JSON.stringify(exp[i][f]) !== JSON.stringify(got[i][f])), p: d.p, c: d.c });
  }
  inc('paoNoThen:' + where);
}
const io = {
  askHu: async (p, h, c) => {
    inc('askHu');
    if (g.cur && g.cur.src === 'discard' && g.mustHuDiscard) { if (lastCard()) inc('askedHuAtLastCardDespiteMust'); else viol('askedHuOnForcedDiscard', { p }); }
    // somebody has said yes to this card already: only 一炮多响 (a discard, the switch on) goes on asking
    if (T.huTaken && !(g.multiHu && g.cur && g.cur.src === 'discard')) viol('askedHuAfterAYes', { p });
    if (h.hu < g.minHu) viol('hu<min', { p, hu: h.hu, min: g.minHu });
    if (g.players[p].dead) viol('deadAskedHu', { p });
    if (h.hu <= T.passedHu[p]) viol('guohu', { p, hu: h.hu, passed: T.passedHu[p] });
    if (T.expectHu) { const e = T.expectHu.shift(); if (e !== p) viol('huOrder', { got: p, exp: e }); }
    else if (g.cur) viol('unexpectedHuAsk', { p });
    // 祁东 起手 3 提 / 5 坎: asked before anything is flipped or discarded, and a no leaves no 过胡 value behind
    if (h.opening) { inc('askOpeningHu'); if (T.dealDone || g.scoring !== 'share') viol('openingHuAsk', { p, dealDone: T.dealDone, scoring: g.scoring }); return Math.random() > PASS; }
    const yes = Math.random() > PASS;
    // a no to a discard is fined, unless this is the 底牌 moment
    if (!yes && g.cur && g.cur.src === 'discard') { if (VAR.fine && !lastCard()) { T.fine[p] += VAR.fine; inc('fine'); } else if (VAR.fine) inc('lastCardNoFine'); }
    if (!yes) T.passedHu[p] = h.hu; else { T.huTaken = true; if (T.huYes) T.huYes.push(p); } return yes;      // T.huYes: who said yes to the card on the table (not yet there for the dealer's opening hand)
  },
  // 跑牌自己决定: who may be asked, about what, and when. The answer is remembered with a copy of the whole table so that the next thing that
  // happens to the card can be compared with it (declinedCheck): a no must not have changed anything.
  askPao: async (p, c, kind) => {
    inc('askPao');
    const pl = g.players[p];
    if (g.paoAuto) viol('askedPaoWhenAuto', { p });
    if (pl.dead) viol('deadAskedPao', { p });
    if (!g.cur || g.cur.c !== c) viol('paoWrongCard', { c, cur: g.cur });
    if (T.expectHu && T.expectHu.length) viol('paoBeforeHu', { p, left: T.expectHu });
    if (T.paoAnswer !== null) viol('paoAskedTwice', { p });
    if (!T.expPao) viol('paoNotExpected', { p, c, kind });
    else { if (T.expPao.p !== p) viol('paoWrongSeat', { got: p, exp: T.expPao.p }); if (T.expPao.kind !== kind) viol('paoWrongKind', { got: kind, exp: T.expPao.kind }); }
    const yes = Math.random() < 0.5; T.paoAnswer = yes ? 'yes' : 'no'; inc(yes ? 'paoYes' : 'paoNo');
    if (!yes) T.declined = { p, c, P: g.cur.p, snap: tableSnap() };
    return yes;
  },
  askPeng: async (p, c) => {
    inc('askPeng');
    declinedCheck('askPeng');
    if (T.expPao && T.paoAnswer === null) viol('pengBeforePao', { p, exp: T.expPao });
    if (T.expectHu && T.expectHu.length) viol('pengBeforeHu', { p, left: T.expectHu });
    if (T.noPeng[p].has(c)) viol('choupai-peng', { p, c });
    // a card p put out itself (fell in front of p, or was taken by someone else) is p's 臭牌 for 碰 too. In play this cannot come up (p holds at most
    // one more of it, and once the opening 补张 is over no hand gains a card), so the line only watches for a change elsewhere that would make it reachable
    if (T.everOut[p].has(c)) viol('choupai-peng-own', { p, c });
    if (g.players[p].dead) viol('deadAskedPeng', { p });
    if (T.mingpao[p]) viol('mingpaoAskedPeng', { p });
    if (g.cur.p === p) viol('pengOwn', {});
    if (g.players[p].hand[c] !== 2) viol('pengNoPair', {});
    const yes = Math.random() > PASS; if (!yes) T.noPeng[p].add(c); return yes;
  },
  askChi: async (p, c, plans) => {
    inc('askChi');
    declinedCheck('askChi');
    if (T.expPao && T.paoAnswer === null) viol('chiBeforePao', { p, exp: T.expPao });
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
    if (!r) T.noChi[p].add(c); T.chiPlan = r; return r;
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
      T = { lz: Array.from({ length: N }, () => ({ open: true, wait: -1 })), passedHu: Array(N).fill(0), noPeng: seats().map(() => new Set()), noChi: seats().map(() => new Set()), dropped: seats().map(() => new Set()), everOut: seats().map(() => new Set()), mingpao: Array(N).fill(false), next: null, expectHu: null, dealDone: false, dealer: d.dealer, nOut: 0, fine: Array(N).fill(0), fineEv: Array(N).fill(0) };
      const size = (i) => g.players[i].hand.reduce((a, b) => a + b, 0);
      if (size(d.dealer) !== g.deal + 1) viol('dealerSize', { got: size(d.dealer), want: g.deal + 1 });
      for (let i = 0; i < N; i++) if (i !== d.dealer && size(i) !== g.deal) viol('otherSize', { i, got: size(i), want: g.deal });
      if (g.deck.length !== 80 - N * g.deal - 1) viol('deckAfterDeal', { got: g.deck.length });
    }
    if ((type === 'flip' || type === 'discard') && !T.dealDone) for (let i = 0; i < N; i++) if (i !== T.dealer) lzSpec(i);      // the hands as dealt and settled
    if (type === 'discard') lzSpec(d.p, true);
    if (type === 'meld') { if (d.kind === 'chi' || d.kind === 'peng') T.lz[d.p] = { open: false, wait: -1 }; else lzSpec(d.p); }
    if (type === 'buzhang') lzSpec(d.p);
    if (type === 'flip' || type === 'discard') {
      T.nOut++;          // the cards that have come out in the round, discarded or flipped (地胡 is a win on the first of them)
      if (type === 'flip') { if (T.next != null && T.next !== d.p) viol('turnOrder', { exp: T.next, got: d.p }); for (let i = 0; i < N; i++) { const pl = g.players[i]; if (E.total(pl) !== E.target(pl, g.deal)) { if (E.discardable(pl).length) viol('sizeAtFlip', { i, tot: E.total(pl), tg: E.target(pl, g.deal) }); else inc('stuckOverfullNoDiscard'); } } }
      if (type === 'discard' && !T.firstDiscard) { T.firstDiscard = true; if (d.p !== T.dealer) inc('firstDiscardNotDealer'); }
      // expected hu askers
      const P = d.p, c = d.c, exp = [];
      const plP = g.players[P];
      const forcedSelf = type === 'flip' && (plP.hand[c] >= 2 || plP.melds.some(m => m.kind === 'wei' && m.t === c));
      const order = type === 'flip' ? (forcedSelf ? [P] : seatsAfter(P, N, 0)) : (g.huDiscard ? seatsAfter(P, N - 1, 1) : []);
      for (const p of order) { if (g.players[p].dead) continue; const h = specHu(g.players[p], c, p === P ? 'self' : type, true); if (h != null && h >= g.minHu && h > T.passedHu[p]) exp.push(p); }
      T.expectHu = exp; T.huTaken = false; T.huYes = []; T.canHu = exp.slice(); T.lastOut = { P, c, type }; T.deckAt = g.deck.length;
      // 放炮必胡: no prompt; the first player in seat order who can win on the discard wins at once
      // (undefined: not a forced situation, null: forced but nobody can win)
      T.forced = type === 'discard' && g.mustHuDiscard && !lastCard() ? (exp.length ? exp[0] : null) : undefined;      // not at the 底牌, there everybody who can win is asked
      if (T.forced !== undefined) T.expectHu = [];
      // forced-claim expectations. A 跑 is forced when paoAuto is on or the seat is a 死手; otherwise the seat is expected to be asked (T.expPao)
      T.expClaim = null; T.expPao = null; T.paoAnswer = null; T.declined = null;
      T.weiBefore = g.players.some((pl) => pl.melds.some((m) => m.kind === 'wei' && m.t === c));
      if (forcedSelf) T.expClaim = { p: P, kind: (plP.hand[c] === 3 || plP.melds.some(m => m.kind === 'wei' && m.t === c)) ? 'ti' : 'wei' };
      else for (const p of (type === 'flip' ? seatsAfter(P, N, 0) : seatsAfter(P, N - 1, 1))) {
        const pl = g.players[p];
        const how = pl.melds.some(m => m.t === c && m.kind === 'wei') ? 'wei' : pl.melds.some(m => m.t === c && m.kind === 'peng' && type === 'flip') ? 'peng' : (p !== P && pl.hand[c] === 3) ? 'kan' : null;
        if (how) { if (g.paoAuto || pl.dead) T.expClaim = { p, kind: 'pao' }; else T.expPao = { p, kind: how }; break; }
      }
    }
    // 一炮多响. On: a discard is won by everybody who said yes, and nobody who could win was left unasked (放炮必胡: by everybody who can win, unasked).
    // Off, or a flipped card: one winner, the first who said yes (the asking stops there, which huOrder and the checks at the next event see).
    if (type === 'win' && T && T.lastOut && T.dealDone) {
      const got = (d.winners || [d]).map((x) => x.winner), multi = g.multiHu && T.lastOut.type === 'discard';
      if (d.winners) { inc('multiWin:' + d.winners.length); if (!multi || d.winners.length < 2) viol('multiWinWhereNone', { got, src: T.lastOut.type, on: g.multiHu }); }
      if (multi && T.forced === undefined) { if (T.expectHu.length) viol('multiWinBeforeAllAsked', { left: T.expectHu }); if (got.join() !== T.huYes.join()) viol('multiWinners', { got, said: T.huYes }); }
      if (multi && T.forced !== undefined && got.join() !== T.canHu.join()) viol('forcedMultiWinners', { got, can: T.canHu });
      if (!multi && T.forced === undefined && got.join() !== T.huYes.slice(0, 1).join()) viol('singleWinner', { got, said: T.huYes });
      if (!multi && T.forced === undefined && T.huYes.length > 1) viol('askedAfterAWin', { said: T.huYes });
    }
    if (type === 'win' && T && T.forced !== undefined && T.lastOut && T.lastOut.type === 'discard') {
      if (T.forced === null) viol('forcedWinUnexpected', { winner: d.winner });
      else if (d.winner !== T.forced) viol('forcedWinner', { exp: T.forced, got: d.winner });
    }
    if (type === 'meld' && T.lastOut && g.cur === null && T.dealDone) {
      if (typeof T.forced === 'number') viol('forcedWinSkipped', { exp: T.forced, d });
      if (T.expectHu && T.expectHu.length && !T.huTaken) viol('meldBeforeHuAsk', { left: T.expectHu, d });
      if (T.expClaim && (T.expClaim.p !== d.p || T.expClaim.kind !== d.kind)) viol('forcedClaimSkipped', { exp: T.expClaim, d });
      if (T.expPao) {
        if (T.paoAnswer === null) viol('paoNotAsked', { exp: T.expPao, d });
        else if (T.paoAnswer === 'yes' && (d.p !== T.expPao.p || d.kind !== 'pao')) viol('paoYesIgnored', { exp: T.expPao, d });
        else if (T.paoAnswer === 'no' && d.kind === 'pao') viol('paoNoButPao', { exp: T.expPao, d });
      }
      if (!T.expClaim && !(T.expPao && T.paoAnswer === 'yes' && d.kind === 'pao') && (d.kind === 'ti' || d.kind === 'pao' || d.kind === 'wei')) viol('unexpectedForced', { d });
      if (T.expClaim && !g.paoAuto && d.kind === 'pao') inc('paoOfADeadSeatNotAsked');
      declinedCheck('meld');
      inc('meld:' + d.kind);
      // the 吃 melds are the plan that was chosen, in its order; the first keeps the card that was taken in t (the table rings it), the groups 比牌 adds have t -1
      if (d.kind === 'chi') { const n = T.chiPlan ? T.chiPlan.length : 1, ms = g.players[d.p].melds.slice(-n); if (!T.chiPlan || ms.some((m, i) => m.kind !== 'chi' || m.t !== (i ? -1 : d.c) || m.cards.join() !== T.chiPlan[i].join())) viol('chiTakenCard', { d, ms, plan: T.chiPlan }); }
      if (d.p !== T.lastOut.P) T.everOut[T.lastOut.P].add(T.lastOut.c);
      if (g.mingPao && d.kind === 'pao' && T.lastOut.type === 'discard' && T.weiBefore) { T.mingpao[T.lastOut.P] = true; inc('mingpao'); }
      // the 打明跑 mark is the engine's, the tracker above is written from the rule: only a 跑 that happened marks, and only the discarder
      for (let i = 0; i < N; i++) if (g.players[i].mingpao !== T.mingpao[i]) viol('mingpaoMark', { i, engine: g.players[i].mingpao, tracker: T.mingpao[i] });
      T.next = (d.p + 1) % N; T.expectHu = null;
    }
    if (type === 'drop') {
      if (typeof T.forced === 'number') viol('forcedWinSkipped', { exp: T.forced, d });
      if (T.expectHu && T.expectHu.length) viol('dropBeforeHuAsk', { left: T.expectHu });
      if (T.expClaim) viol('dropDespiteForced', { exp: T.expClaim });
      if (T.expPao && T.paoAnswer === null) viol('paoNotAsked', { exp: T.expPao, d });
      if (T.expPao && T.paoAnswer === 'yes') viol('paoYesButDropped', { exp: T.expPao, d });
      declinedCheck('drop');
      for (let i = 0; i < N; i++) if (g.players[i].mingpao !== T.mingpao[i]) viol('mingpaoMark', { i, engine: g.players[i].mingpao, tracker: T.mingpao[i] });
      T.dropped[d.p].add(d.c); T.everOut[d.p].add(d.c); T.next = (d.p + 1) % N; T.expectHu = null;
      const dd = g.players[d.p].discards; if (dd[dd.length - 1] !== d.c) viol('dropPile', {});
    }
    // the engine announces a fine when it takes it: only where the rule has one, for the card on the table, a discard, of the right amount, and the score has moved already
    if (type === 'penalty') { T.fineEv[d.p] += d.amount; if (!VAR.fine || d.amount !== VAR.fine || !g.cur || g.cur.src !== 'discard' || g.cur.c !== d.c || g.cur.p === d.p || lastCard() || T.fineEv[d.p] !== T.fine[d.p]) viol('penaltyEvent', { d, fine: VAR.fine, cur: g.cur, deck: g.deck.length }); }
    if (type === 'flip') T.dealDone = true; if (type === 'discard') T.dealDone = true;
  }
};
async function run(variant, R) {
  R = Math.min(R, variant.rounds || R); VAR = variant;
  V = {}; stat = {}; T = null;
  g = new E.Game(io, Object.assign({ xingBonus: 1 }, variant.opts));
  let prevDealer; const N = g.n;
  for (let i = 0; i < R; i++) {
    prevDealer = g.dealer;
    const before = g.players.map(p => p.score);
    const r = await g.playRound();
    inc('res:' + r.type);
    // the fines of the round, as this file counted them; the engine's events and the result's `fines` say the same, and a round without any has no `fines`
    const fine = T.fine;
    if (fine.join() !== T.fineEv.join() || (fine.some((v) => v) ? !r.fines || r.fines.join() !== fine.join() : 'fines' in r)) viol('fines', { fine, ev: T.fineEv, res: r.fines });
    if (g.players.some((p) => p.score < 0) && g.scoring === 'fangpao') inc('scoreBelowZero');
    if (r.type === 'huang') {
      if (g.dealer !== prevDealer) viol('huangDealer', {}); if (g.deck.length) viol('huangDeckNotEmpty', {});
      const d = g.players.map((p, k) => p.score - before[k]), e = Array(N).fill(0); if (g.scoring === 'fangpao') e[prevDealer] = -variant.huang;
      if (g.scoring === 'share') {
        // 未听罚符 (囤 × 番): every seat that is not waiting pays every seat that is 1. Waiting, written out here: not a 死手, the hand at its waiting size, and some card
        // it could still get (it holds fewer than four) completes it by some way with at least minHu 胡息 (a win 过胡 rules out still counts)
        const srcs = g.huDiscard === false ? ['self', 'flip'] : ['self', 'flip', 'discard'];
        const waits = g.players.map((pl) => !pl.dead && E.total(pl) === E.target(pl, g.deal) && Array.from({ length: 20 }, (_, c) => c).some((c) => {
          const own = pl.hand[c] + pl.melds.reduce((a, m) => a + m.cards.filter((t) => t === c).length, 0);
          return own < 4 && srcs.some((s) => { const h = specHu(pl, c, s, true); return h != null && h >= g.minHu; });      // 过胡 or not
        }));
        for (let i = 0; i < N; i++) if (!waits[i]) for (let j = 0; j < N; j++) if (waits[j]) { e[i]--; e[j]++; }
        inc('huangWaiting:' + waits.filter(Boolean).length);
        if (e.some((v) => v) ? !r.ting || r.ting.join() !== waits.join() : 'ting' in r) viol('huangTing', { ting: r.ting, waits });
      }
      if (r.pays.join() !== e.join()) viol('huangPays', { pays: r.pays, e });
      for (let k = 0; k < N; k++) e[k] -= fine[k];
      if (d.join() !== e.join()) viol('huangPenalty', { d, e });
    }
    else {
      if (g.dealer !== r.winner) viol('winnerDealer', {});
      const n = r.h.groups.reduce((a, x) => a + x.cards.length, 0), q = r.h.groups.filter(x => x.kind === 'ti' || x.kind === 'pao').length;
      if (r.h.opening) {
        // 祁东 起手 3 提 / 5 坎: the hand as dealt (the dealer's has one card more), not a formed hand; counted again here from the cards
        inc('opening:' + r.h.opening);
        const cc = Array(20).fill(0); for (const x of r.h.groups) for (const t of x.cards) cc[t]++;
        const ti = cc.filter((v) => v === 4).length, kan = cc.filter((v) => v === 3).length;
        if (g.scoring !== 'share' || T.dealDone || r.src !== 'self' || (ti < 3 && kan < 5) || n !== g.deal + (r.winner === prevDealer ? 1 : 0)) viol('openingWin', { ti, kan, n, dealDone: T.dealDone, src: r.src });
        let hs = 0; for (let t = 0; t < 20; t++) { if (cc[t] === 4) hs += t >= 10 ? 12 : 9; if (cc[t] === 3) hs += t >= 10 ? 6 : 3; }
        if (r.h.hu < hs || r.h.hu !== r.h.groups.reduce((a, x) => a + x.hu, 0)) viol('openingHu', { hu: r.h.hu, hs });
      } else {
      if (n !== g.deal + 1 + Math.max(0, q - 1)) viol('winSize', { n, q });
      const pairs = r.h.groups.filter(x => x.kind === 'pair').length; if (pairs !== (q >= 1 ? 1 : 0)) viol('pairRule', { pairs, q });
      }
      const delta = g.players.map((p, k) => p.score - before[k]);
      // every winner on its own (一炮多响: several winners of one discard; otherwise the result is its own part): 醒, 囤 × 番 or 放炮罚, and what it is paid; the changes of the round are their sum
      const exp = Array(N).fill(0), parts = r.winners || [r];
      if (r.winners && (r.winner !== r.winners[0].winner || r.h !== r.winners[0].h || r.unit !== r.winners[0].unit || r.winners.some((w) => w.xing && (w.xing.card !== r.xing.card)))) viol('multiWinFirst', {});
      if (r.winners && r.pays.join() !== delta.map((v, k) => v + fine[k]).join()) viol('multiWinPays', { pays: r.pays, delta, fine });
      if (r.winners && r.winners.map((w) => (w.winner - r.from + N) % N).some((dd, k, a) => dd < 1 || (k && dd <= a[k - 1]))) viol('multiWinOrder', { from: r.from, who: r.winners.map((w) => w.winner) });
      // one 醒 card is turned for a win, however many win (none without 翻醒, and none from an empty 牌墩: then the winning card is the 醒)
      if (T.dealDone && g.deck.length !== T.deckAt - (g.xing && T.deckAt > 0 ? 1 : 0)) viol('xingDeck', { before: T.deckAt, after: g.deck.length, winners: parts.length });
      for (const w of parts) {
        let cnt = 0;
        if (!!w.xing !== g.xing) viol('xingPresence', { has: !!w.xing, want: g.xing });
        if (w.xing) { for (const x of w.h.groups) for (const t of x.cards) if (t === w.xing.card) cnt++; if (cnt !== w.xing.count) viol('xingCount', { cnt, got: w.xing.count }); }
        // 天胡 (囤 × 番) = the win came before anything was flipped or discarded; 地胡 (both scorings) = the winner is not the dealer and the card is the first
        // that came out in the round: the dealer's first discard, or the first flip when the dealer had nothing to discard. Only that card.
        const di = w.winner !== T.dealer && T.nOut === 1; if (di) inc('diOn:' + r.src);
        const sq = g.scoring === 'fangpao' ? null : specQidong({ h: w.h, src: r.src }, { tian: !T.dealDone, di, xing: cnt, lz2: !w.h.opening && T.lz[w.winner].wait > 0 });
        const unit = sq ? sq.units : 0;
        if (sq) {
          if (w.unit !== sq.units || !w.qd || w.qd.unit !== sq.units || w.qd.tun !== sq.tun || w.qd.fan !== sq.fan || w.qd.xingTun !== cnt || w.qd.names.map((n) => n.id).join() !== sq.ids.join()) viol('qidongUnit', { got: w.unit, qd: w.qd, want: sq });
          for (const id of sq.ids) inc('qd:' + id);
        } else if (w.qd) viol('qidongScoreUnderFangpao', {});
        if (g.scoring === 'fangpao') {
          const sp = specFangpao({ h: w.h, src: r.src }, { tian: r.src === 'self' && !T.dealDone, di, deckLeft: g.deck.length, dapao: g.dapao });
          if (w.unit !== sp.units) viol('fangpaoUnit', { got: w.unit, want: sp.units, ids: sp.ids, got2: w.mingtang && w.mingtang.names.map((n) => n.id) });
          exp[w.winner] = sp.units; if (r.src === 'discard') exp[r.from] -= sp.dapao ? sp.units : Math.min(sp.units, 100);
          for (const id of sp.ids) inc('mt:' + id);
        } else if (r.src === 'discard') { exp[r.from] -= (N - 1) * unit; exp[w.winner] += (N - 1) * unit; }
        else for (let k = 0; k < N; k++) if (k !== w.winner) { exp[k] -= unit; exp[w.winner] += unit; }
      }
      if (r.pays.join() !== exp.join()) viol('winPays', { pays: r.pays, exp });
      for (let k = 0; k < N; k++) exp[k] -= fine[k];      // 放炮不胡罚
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
        // tens, half away from zero: -15 -> -20
        const rd = g.players.map((p) => (p.score < 0 ? -1 : 1) * Math.round(Math.abs(p.score) / 10) * 10 + 0), lo = Math.min(...rd), a = rd.map((v) => v - lo), sum = a.reduce((x, y) => x + y, 0);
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
  // a check that never saw its situation checks nothing: the pao-choice variants must have asked, been told yes and no, and seen a no go on to a 吃 question and to the card falling
  if (!g.paoAuto && R >= 300) for (const k of ['askPao', 'paoYes', 'paoNo', 'paoNoThen:askChi', 'paoNoThen:drop']) if (!stat[k]) viol('noCoverage:' + k, {});
  if (g.paoAuto && stat.askPao) viol('askPaoWhenAuto', { n: stat.askPao });
  // 一炮多响: the runs without it (or without 放炮) must see no round with several winners; that the runs with it saw some is checked over all of them together at the end (one run of 2000 rounds may well see none: about 1 in 70 wins on a discard in 冷江)
  if (!VAR.fine && (stat.fine || stat['ev:penalty'] || stat.lastCardNoFine || stat.askedHuAtLastCardDespiteMust)) viol('fineWhereNone', {});
  FINE += stat.fine || 0; LAST += stat.lastCardNoFine || 0; LASTMUST += stat.askedHuAtLastCardDespiteMust || 0;
  MULTI += (stat['multiWin:2'] || 0) + (stat['multiWin:3'] || 0);
  if ((!g.multiHu || !g.huDiscard) && (stat['multiWin:2'] || stat['multiWin:3'])) viol('multiWinWhereOff', {});
  console.log('==', variant.name, '| players', g.n, 'deal', g.deal, 'minHu', g.minHu, 'pass prob', PASS, 'rounds', R);
  console.log(stat); console.log('violations', V);
  return Object.keys(V).length;
}
let FINE = 0, LAST = 0, LASTMUST = 0;      // 放炮不胡罚 over all runs: fines, declined discards at the 底牌 (free), questions at the 底牌 under 放炮必胡
let MULTI = 0;      // rounds with several winners, over all runs
(async () => {
  const R = +process.argv[3] || 2000, only = process.argv[4], again = []; let bad = 0;
  console.log('flow.js seed', SEED);
  for (const v of VARIANTS) {
    if (only && only !== v.name) continue;
    const n = await kit.withRandom(kit.seeded(kit.partSeed(SEED, v.name)), () => run(v, R));
    if (n) again.push('SEED=' + SEED + ' node test/flow.js ' + PASS + ' ' + R + ' ' + v.name);
    bad += n;
  }
  if (!only && R >= 2000 && !MULTI) { console.log('VIOL noCoverage:multiWin: no round with several winners in any run'); bad++; }
  // over all runs together (the 底牌 moment is rare in one run; built positions pin it in test/lj-penalty.js)
  if (!only) console.log('放炮不胡罚 over all runs: fines', FINE, '| free at the 底牌', LAST, '| asked at the 底牌 under 放炮必胡', LASTMUST);
  if (!only && R >= 2000 && !(FINE && LAST && LASTMUST)) { console.log('VIOL noCoverage:fine', JSON.stringify({ FINE, LAST, LASTMUST })); bad++; }
  // last, so that test/quick.js (which shows the end of a failed check's output) shows them: the variants with a violation, each as the command that plays it again
  for (const cmd of again) console.log('to play these games again: ' + cmd);
  if (bad) process.exit(1);
})();
