// @ts-check   (checked by `npm run lint`: tsc, see tsconfig.json)
'use strict';
const SN = '一二三四五六七八九十', BN = '壹贰叁肆伍陆柒捌玖拾';
const cname = (t) => (t < 10 ? SN[t] : BN[t - 10]);
const big = (t) => (t >= 10 ? 1 : 0), num = (t) => t % 10, twin = (t) => (t < 10 ? t + 10 : t - 10);
const red = (t) => num(t) === 1 || num(t) === 6 || num(t) === 9;
const HU = { ti: [9, 12], pao: [6, 9], wei: [3, 6], peng: [1, 3], kan: [3, 6] };
// Rule sets. n = players; deal = cards dealt to each player (the dealer gets one more, shown); minHu = 起胡 line;
// huDiscard = a card discarded by another player may be won on (放炮); mustHuDiscard = then the player must win;
// xing = 翻醒 after a win; mingPao = 打明跑 (禁张) bars the discarder from 吃/碰;
// paoAuto = a 跑 happens by itself, as the 偎 and the 提 always do (true); false: io.askPao asks the seat whether to 跑, and a no leaves
// the card as if that seat had not wanted it (the rule pages disagree on whether a 跑 is forced; Game's option of the same name overrides it).
// scoring 'share': 囤 × 番 (see qidongScore below), every other player pays one share (the discarder pays all of them).
// scoring 'fangpao': 放炮罚 — 胡息 accumulate over the rounds of a match (名堂 double or fix a win at 100, capped at
// 200), the discarder loses what the winner gains, a drawn round costs the dealer `huangPenalty`,
// and the match is settled once somebody reaches `matchTarget`.
// 冷江 plays 放炮罚 as one local source describes it (名堂, 胡息 added up to 100, 剥皮 settlement; single source, provisional). What it does not mention
// follows the 娄底放炮罚 rule pages (see docs/rules.md): 天胡, 地胡, 三十胡, 卡胡, the 200 cap.
// multiHu = 一炮多响: a discard that several players can win on is won by every one of them who says yes (true); false: by the first in seat order only
// (asked from the discarder's next seat on). 祁东 true; 冷江 false, since the local 冷江 rule has no 一炮多响. Game's option of the same name (the start page's switch) overrides it.
// mustHuDiscard false in 冷江: a discard that can win is offered, not forced (saying no is fined, see below). mingPao true in both, in 冷江 as the local rule has it.
// Game's options of the same names override them per game.
// mingPaoOnDiscard (冷江, no option): the local rule bars whoever puts out a card somebody has already 偎, so with 打明跑 on the discarder is barred also when the
// owner says no to the 跑 (paoAuto false). 祁东 does not have it: there only a 跑 that happened bars.
// 放炮不胡罚 (冷江 only, from the same local source; a provisional reading): passPenalty 30 = a seat that can win on a card somebody DISCARDED and says no
// loses 30 胡息 of the running match at once (nobody gains them; a flipped card costs nothing), except while one card is left in the deck (底牌: no penalty, and
// 放炮必胡 does not force the win then either); huangPenalty 10 = a drawn round costs the dealer 10. Both only under 放炮罚 scoring; 祁东 has neither.
// paoCap (冷江, 放炮封顶, the start page's switch): 100 or 200, the most a win on a discard is worth, to the winner and to the discarder alike.
// 大炮 (冷江): a win on the first card of the round (地胡, see diHu) is settled at a fixed amount on both sides, the winner gains it and the dealer, who discarded
// that card, loses it (a first card flipped from the deck was nobody's discard: nobody loses anything), whatever else the hand has.
// It follows the same switch. paoCap 100: always 100. paoCap 200: 200 when the winning hand has any other 名堂, else 100.
// cap: the most one winner gains in a round (200; 0 = no cap). Game's options of the same names override them.
// lastTileHuOnly (冷江): once the last card of the deck is out nobody takes it (no 偎, 提, 跑, 碰, 吃) and nobody discards any more: every seat that can win on it is
// asked, and when nobody does the round is drawn. false (祁东): the last card is played like any other.
// openingBu (冷江): a dealer dealt two or more 提 draws like the others do (one card for every 提 after the first), may win on the card it draws (天胡) and otherwise
// discards the round's first card; every 补张 comes off the far end of the deck, the card that would have been flipped last. false (祁东): such a dealer neither draws nor
// discards (see dealerDoubleTiDraw), and a 补张 is the next card of the deck.
// flipPassFree (冷江): saying no to a flipped card, one's own or another player's, leaves no 过胡 mark, nor does the dealer's no to an opening hand that wins. false (祁东): it does, as saying no to a discard always does.
const MODES = {
  qidong: { id: 'qidong', name: '祁东六胡抢', n: 4, deal: 14, minHu: 6, huDiscard: true, mustHuDiscard: false, xing: true, mingPao: true, paoAuto: true, multiHu: true, scoring: 'share' },
  lengjiang: { id: 'lengjiang', name: '冷江字牌', n: 3, deal: 20, minHu: 15, huDiscard: true, mustHuDiscard: false, xing: false, mingPao: true, mingPaoOnDiscard: true, paoAuto: true, multiHu: false, scoring: 'fangpao', matchTarget: 100, cap: 200, huangPenalty: 10, passPenalty: 30, paoCap: 100, lastTileHuOnly: true, flipPassFree: true, openingBu: true }
};

function comboHu(g) {
  if (big(g[0]) !== big(g[2])) return 0;
  const n = num(g[0]) + ',' + num(g[1]) + ',' + num(g[2]);
  return n === '0,1,2' || n === '1,6,9' ? (big(g[0]) ? 6 : 3) : 0;
}
const srt = (g) => g.slice().sort((a, b) => a - b);
function combosWith(t) {
  const b = big(t) * 10, n = num(t), r = [];
  for (let s = n - 2; s <= n; s++) if (s >= 0 && s + 2 <= 9) r.push([b + s, b + s + 1, b + s + 2]);
  if (n === 1 || n === 6 || n === 9) r.push([b + 1, b + 6, b + 9]);
  const w = twin(t);
  r.push(srt([t, t, w])); r.push(srt([t, w, w]));
  return r;
}
// combos in which i is the lowest card index
function combosLow(i) {
  const r = [], n = num(i);
  if (n <= 7) r.push([i, i + 1, i + 2]);
  if (n === 1) r.push([i, i + 5, i + 8]);
  if (i < 10) { r.push([i, i, i + 10]); r.push([i, i + 10, i + 10]); }
  return r;
}
function has(cnt, g) {
  for (let k = 0; k < g.length; k++) { let m = 0; for (let j = 0; j < g.length; j++) if (g[j] === g[k]) m++; if (cnt[g[k]] < m) return false; }
  return true;
}
// best full decomposition of a hand into melds; returns {hu, groups} or null
function bestDecomp(cnt, needPair, trip) {
  let i = 0; while (i < 20 && !cnt[i]) i++;
  if (i === 20) return needPair ? null : { hu: 0, groups: [] };
  let best = null;
  const take = (res, g) => { if (res) { const v = res.hu + g.hu; if (!best || v > best.hu) best = { hu: v, groups: [g].concat(res.groups) }; } };
  if (trip && trip.t === i && cnt[i] >= 3) { cnt[i] -= 3; take(bestDecomp(cnt, needPair, null), { kind: trip.kind, cards: [i, i, i], hu: trip.hu }); cnt[i] += 3; }
  if (needPair && cnt[i] >= 2) { cnt[i] -= 2; take(bestDecomp(cnt, false, trip), { kind: 'pair', cards: [i, i], hu: 0 }); cnt[i] += 2; }
  for (const g of combosLow(i)) {
    if (!has(cnt, g)) continue;
    for (const t of g) cnt[t]--;
    take(bestDecomp(cnt, needPair, trip), { kind: big(g[0]) !== big(g[2]) ? 'jiao' : 'seq', cards: g, hu: comboHu(g) });
    for (const t of g) cnt[t]++;
  }
  return best;
}
// can player pl win on card c? src: 'self' (own flip) | 'flip' (someone else's flip) | 'discard'
function checkHu(pl, c, src) {
  const cnt = pl.hand.slice(), groups = [];
  let used = false, q = 0, hu = 0;
  for (const m of pl.melds) {
    let g = { kind: m.kind, cards: m.cards.slice(), hu: m.hu };
    if (!used && m.t === c && (m.kind === 'wei' || (m.kind === 'peng' && src !== 'discard'))) {
      const k = m.kind === 'wei' && src === 'self' ? 'ti' : 'pao';
      g = { kind: k, cards: [c, c, c, c], hu: HU[k][big(c)] }; used = true;
    }
    if (g.kind === 'ti' || g.kind === 'pao') q++;
    hu += g.hu; groups.push(g);
  }
  if (!used && cnt[c] === 3) {
    const k = src === 'self' ? 'ti' : 'pao';
    cnt[c] = 0; q++; hu += HU[k][big(c)]; groups.push({ kind: k, cards: [c, c, c, c], hu: HU[k][big(c)] }); used = true;
  }
  let trip = null;
  if (!used) {
    cnt[c]++;
    if (cnt[c] === 3) {
      // own flip onto a pair is a forced 偎: the three cards cannot be split up to win
      if (src === 'self') { cnt[c] = 0; hu += HU.wei[big(c)]; groups.push({ kind: 'wei', cards: [c, c, c], hu: HU.wei[big(c)] }); }
      else trip = { t: c, kind: 'peng', hu: HU.peng[big(c)] };
    }
  }
  for (let t = 0; t < 20; t++) {
    if (cnt[t] === 4) { cnt[t] = 0; q++; hu += HU.ti[big(t)]; groups.push({ kind: 'ti', cards: [t, t, t, t], hu: HU.ti[big(t)] }); }
    else if (cnt[t] === 3 && !(trip && trip.t === t)) { cnt[t] = 0; hu += HU.kan[big(t)]; groups.push({ kind: 'kan', cards: [t, t, t], hu: HU.kan[big(t)] }); }
  }
  let R = 0; for (let t = 0; t < 20; t++) R += cnt[t];
  if (R % 3 === 1) return null;
  const needPair = R % 3 === 2;
  if (needPair !== (q >= 1)) return null;
  const d = bestDecomp(cnt, needPair, trip);
  if (!d) return null;
  return { hu: hu + d.hu, groups: groups.concat(d.groups), card: c };
}
// ways to chi card c: each plan is a list of 3-card groups (first uses the incoming card, the rest are forced 比牌)
function chiPlans(pl, c) {
  const res = [], seen = new Set(), h = pl.hand.slice();
  const lock = (t) => pl.hand[t] >= 3;
  if (lock(c)) return res;
  (function rec(groups, first) {
    if (!first && h[c] === 0) {
      let ok = false; for (let t = 0; t < 20; t++) if (h[t] > 0 && !lock(t)) ok = true;
      if (!ok) return;
      const key = groups.map((g) => g.join('.')).sort().join('|');
      if (!seen.has(key)) { seen.add(key); res.push(groups.map((g) => g.slice())); }
      return;
    }
    for (const g of combosWith(c)) {
      const need = {}; for (const t of g) need[t] = (need[t] || 0) + 1;
      if (first) need[c]--;
      let ok = true; for (const t in need) if (need[t] > 0 && (lock(+t) || h[t] < need[t])) ok = false;
      if (!ok) continue;
      for (const t in need) h[t] -= need[t];
      rec(groups.concat([g]), false);
      for (const t in need) h[t] += need[t];
    }
  })([], true);
  return res;
}
// heuristic grouping of a hand: used by the AI and to stack the player's hand
function arrange(hand) {
  const cnt = hand.slice(), fixed = []; let base = 0;
  for (let t = 0; t < 20; t++) if (cnt[t] >= 3) { fixed.push(Array(cnt[t]).fill(t)); base += 3; cnt[t] = 0; }
  const memo = new Map();
  const f = () => {
    let i = 0; while (i < 20 && !cnt[i]) i++;
    if (i === 20) return { v: 0, g: [] };
    const key = cnt.join('');
    if (memo.has(key)) return memo.get(key);
    let best = null;
    const tryG = (g, val) => {
      if (!has(cnt, g)) return;
      for (const t of g) cnt[t]--;
      const r = f(); const v = r.v + val;
      if (!best || v > best.v) best = { v, g: [g].concat(r.g) };
      for (const t of g) cnt[t]++;
    };
    tryG([i], 0);
    for (const g of combosLow(i)) tryG(g, 3 + (comboHu(g) ? 0.6 : 0));
    tryG([i, i], 1.5);
    const n = num(i);
    if (n <= 8) tryG([i, i + 1], 1);
    if (n <= 7) tryG([i, i + 2], 0.8);
    if (n === 1) { tryG([i, i + 5], 0.8); tryG([i, i + 8], 0.8); }
    if (n === 6) tryG([i, i + 3], 0.8);
    if (i < 10) tryG([i, i + 10], 1);
    memo.set(key, best);
    return best;
  };
  const r = f();
  return { v: r.v + base, groups: fixed.concat(r.g) };
}
// 名堂 of a winning hand h (as returned by checkHu) under 放炮罚. ctx: src of the winning card, deckLeft (cards left
// in the deck after it), tian (the dealer's opening hand), di (地胡: the round's first card, see diHu), paoCap (放炮封顶, see MODES; not given: a discard has no cap of its own, 地胡 is 100).
// 'x2' names double the 胡息; 'hundred' names make the win count as 100; 天胡 with any other name counts at least 200. cap 0 = no cap. Returns { names, reds, base, x },
// and paoCapped: true when 放炮封顶 cut the win.
function mingtang(h, ctx, cap) {
  const reds = h.groups.reduce((a, g) => a + g.cards.filter(red).length, 0), names = [];
  const add = (id, name, kind) => names.push({ id, name, kind });
  if (ctx.tian) add('tian', '天胡', 'hundred');
  if (ctx.di) add('di', '地胡', 'hundred');
  if (reds >= 13) add('shisanhong', '十三红', 'hundred'); else if (reds >= 10) add('honghu', '红胡', 'x2');
  if (reds === 0) add('wuhu', '乌胡', 'hundred');
  if (reds === 1) add('yidianhong', '一点珠', 'x2'); // 冷江 say 一点珠, the rule pages 一点红; the id stays yidianhong
  // 一块匾: every red card sits in one 门子, and that 门子 is red from end to end
  const rg = h.groups.filter((g) => g.cards.some(red));
  if (rg.length === 1 && rg[0].kind !== 'pair' && rg[0].cards.every(red)) add('yikuaibian', '一块匾', 'x2');
  if (h.hu === 30) add('sanshihu', '大卡胡', 'hundred'); // 冷江 say 大卡胡, the rule pages 三十胡; the id stays sanshihu
  if (h.hu === 20) add('kahu', '卡胡', 'x2');
  if (ctx.src !== 'discard' && ctx.deckLeft === 0) add('haidi', '海底胡', 'x2');
  if (ctx.src === 'self' && !ctx.tian && !ctx.di) add('zimo', '自摸', 'x2');      // 天胡 and 地胡 do not stack 自摸
  // 大炮: 地胡 is a fixed amount, not 100 to be doubled
  if (ctx.di) return { names, reds, base: h.hu, x: ctx.paoCap >= 200 && names.length > 1 ? 200 : 100 };
  let x = h.hu; if (names.some((n) => n.kind === 'hundred')) x = Math.max(x, 100);
  for (const n of names) if (n.kind === 'x2') x *= 2;
  if (ctx.tian && names.length > 1) x = Math.max(x, 200);      // also with another 'hundred' name (乌胡, 十三红, 大卡胡), which would leave it at 100
  if (cap) x = Math.min(x, cap);
  if (ctx.src === 'discard' && ctx.paoCap && x > ctx.paoCap) return { names, reds, base: h.hu, x: ctx.paoCap, paoCapped: true };
  return { names, reds, base: h.hu, x };
}
// 祁东 (scoring 'share') 名堂 and 囤 × 番. h: a winning hand as checkHu returns it. ctx: src of the winning card, tian (an opening
// win: the dealer's opening hand, or 3 提 / 5 坎 dealt to anybody), di (地胡: the round's first card, see diHu),
// xing (cards of the hand that match the 醒 card), xingBonus (囤 added per such card).
// 囤 = floor((胡息 - 3) / 3); 番 add up (1 without any 名堂); one share = (囤 + 醒 囤) × 番. Red cards are counted over the whole hand, as mingtang does;
// so are big and small ones (全大: every card of the hand is big, 全小: every card is small).
// 碰碰胡: every group is 坎 / 碰 / 偎 / 提 / 跑, apart from at most one pair (the 将).
// Returns { hu, tun, xingTun, reds, names: [{ id, name, fan }], fan, unit }.
const TRIPLES = { kan: true, peng: true, wei: true, ti: true, pao: true };
const QD_FAN = { tian: 5, di: 5, hei: 5, dahong: 5, yidianhong: 3, quanda: 3, quanxiao: 3, pengpeng: 3, lianglizhi: 2, zimo: 2 };
function qidongScore(h, ctx) {
  ctx = ctx || {};
  const reds = h.groups.reduce((a, g) => a + g.cards.filter(red).length, 0), names = [];
  const add = (id, name) => names.push({ id, name, fan: QD_FAN[id] });
  if (ctx.tian) add('tian', '天胡'); else if (ctx.di) add('di', '地胡');
  if (reds === 0) add('hei', '黑胡');
  if (reds >= 10) add('dahong', '大红');
  if (reds === 1) add('yidianhong', '一点红');
  const cards = h.groups.reduce((a, g) => a.concat(g.cards), []), bigs = cards.filter(big).length;
  if (cards.length && bigs === cards.length) add('quanda', '全大');
  if (cards.length && bigs === 0) add('quanxiao', '全小');
  if (h.groups.every((g) => TRIPLES[g.kind] || g.kind === 'pair') && h.groups.filter((g) => g.kind === 'pair').length <= 1) add('pengpeng', '碰碰胡');
  if (ctx.lz2 && !ctx.tian && !ctx.di) add('lianglizhi', '两立直');      // ctx.lz2: Game.lz2 said yes for this winner; 天胡 and 地胡 already pay for being ready that early
  if (ctx.src === 'self' && !ctx.tian && !ctx.di) add('zimo', '自摸');      // 天胡 and 地胡 do not stack 自摸
  const tun = Math.floor((h.hu - 3) / 3), xingTun = (ctx.xing || 0) * (ctx.xingBonus == null ? 1 : ctx.xingBonus);
  const fan = names.reduce((a, n) => a + n.fan, 0) || 1;
  return { hu: h.hu, tun, xingTun, reds, names, fan, unit: (tun + xingTun) * fan };
}
// 祁东: 3 提 or 5 坎 in the hand as dealt wins on the spot (天胡), whatever the rest of the hand looks like. 提 = four of a card in hand,
// 坎 = three (four count as a 提, not as a 坎). Returns null, or the hand laid out the way arrange groups it, in checkHu's shape:
// { hu, groups, card: null, opening: '3ti' | '5kan' }; hu counts the 提, the 坎 and whatever 一二三 / 二七十 arrange found among the rest.
function openingHu(pl) {
  let ti = 0, kan = 0;
  for (let t = 0; t < 20; t++) { if (pl.hand[t] === 4) ti++; else if (pl.hand[t] === 3) kan++; }
  if (ti < 3 && kan < 5) return null;
  const groups = arrange(pl.hand).groups.map((g) => {
    const t = g[0], same = g.every((x) => x === t);
    if (g.length === 4) return { kind: 'ti', cards: g.slice(), hu: HU.ti[big(t)] };
    if (g.length === 3 && same) return { kind: 'kan', cards: g.slice(), hu: HU.kan[big(t)] };
    if (g.length === 3) return { kind: big(g[0]) !== big(g[2]) ? 'jiao' : 'seq', cards: g.slice(), hu: comboHu(g) };
    return { kind: g.length === 2 && same ? 'pair' : 'loose', cards: g.slice(), hu: 0 };
  });
  return { hu: groups.reduce((a, g) => a + g.hu, 0), groups, card: null, opening: ti >= 3 ? '3ti' : '5kan' };
}
const discardable = (pl) => { const r = []; for (let t = 0; t < 20; t++) if (pl.hand[t] > 0 && pl.hand[t] < 3) r.push(t); return r; };
const handSize = (pl) => pl.hand.reduce((a, b) => a + b, 0);
const total = (pl) => handSize(pl) + pl.melds.reduce((a, m) => a + m.cards.length, 0);
const quads = (pl) => pl.melds.filter((m) => m.kind === 'ti' || m.kind === 'pao').length;
const target = (pl, deal) => (deal == null ? 14 : deal) + Math.max(0, quads(pl) - 1);
const shownHu = (pl) => { let h = pl.melds.reduce((a, m) => a + m.hu, 0); for (let t = 0; t < 20; t++) if (pl.hand[t] === 3) h += HU.kan[big(t)]; return h; };

// mulberry32: a small seeded source of numbers in [0, 1), the way Math.random gives them. new Game(io, { seed }) uses it; tests use it for their own choices.
function mulberry32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const AI = {
  // rng: where a tie between equally good cards takes its number from (Math.random when not given). Give it a stream of the io's own, not the game's g.rng:
  // the choice is an answer, which Game.replay takes from the log without asking the computers, so a number taken from g.rng here would move every later shuffle.
  // table: what the seat sees of the others (Game.tableFor); a card one of them may win on then counts for less. Without it, or with 放炮 off (null), only the hand counts.
  discard(pl, opts, rng, table) {
    let best = -1e9, pick = [];
    for (const t of opts) { pl.hand[t]--; let v = arrange(pl.hand).v; pl.hand[t]++; if (table) v -= AI.CARE * AI.danger(table, t); if (v > best + 1e-9) { best = v; pick = [t]; } else if (Math.abs(v - best) < 1e-9) pick.push(t); }
    return pick[Math.floor((rng || Math.random)() * pick.length)];
  },
  // 防放炮: about how many of the other seats (0 to 3, mostly well below 1) win on card t if it is discarded now. The chance for one seat is a logistic curve through
  // what can be seen of it: the 胡息 still missing on the table, how many cards it has discarded (the longer in the round, the closer to a win), whether it has
  // discarded t itself, whether t is the fourth card of its 偎. A card that went by it since its hand last changed counts as safe:
  // it cannot win on that one, unless it said no to a flipped card under flipPassFree (冷江), which the table does not show and a computer never does.
  // The numbers are a fit over the discards of 6000 祁东 and 2000 冷江 rounds between computers, one curve for both rule sets.
  danger(table, t) {
    let sum = 0;
    for (const s of table) {
      if (s.past.indexOf(t) >= 0) continue;
      const z = -4.5 - 1.4 * s.need + 0.6 * Math.min(s.played, 5) - (s.out.indexOf(t) >= 0 ? 2 : 0) + (s.wei.indexOf(t) >= 0 ? 1.2 : 0);
      sum += 1 / (1 + Math.exp(-z));
    }
    return sum;
  },
  // what danger 1 is worth in arrange's points (3 = a complete 门子). Played out on the same deals: from 3 to 7 the points won hardly differ, from about 15 on
  // the hands given up cost more than the 放炮 avoided.
  CARE: 5,
  chi(pl, c, plans) {
    const before = arrange(pl.hand).v; let best = null, bv = before + 1;
    for (const plan of plans) {
      const h = pl.hand.slice(); let first = true, bonus = 0;
      for (const g of plan) { for (const t of g) h[t]--; if (first) { h[c]++; first = false; } bonus += comboHu(g) * 0.3; }
      let v = -1e9;
      for (let t = 0; t < 20; t++) if (h[t] > 0 && h[t] < 3) { h[t]--; v = Math.max(v, arrange(h).v); h[t]++; }
      v += 3 * plan.length + bonus;
      if (v >= bv) { bv = v; best = plan; }
    }
    return best;
  }
};

// 地胡 (both rule sets): seat w is not the dealer and wins on the first card that came out in the round, which is the dealer's first discard, or, when the
// dealer has nothing to discard at the start (祁东: two 提), the first card flipped from the deck. Only that card: the card on the table is the round's first one
// while one card has been discarded or flipped. Several seats that win it at once (一炮多响) have 地胡 each; the dealer never has it.
const diHu = (game, w) => w !== game.dealer && game.nDiscards + game.nFlips === 1;
// How a game scores, one object per value of Game's `scoring` option (MODES.*.scoring; Game sets this.scorer = SCORERS[this.scoring]). Each has:
//   xing           false: the game has no 翻醒 whatever the options say
//   passPenalty    true: 放炮不胡罚 can apply (the game keeps 胡息 of a running match to take it from); false: passPenalty is 0 whatever the options say
//   openingHu      true: 3 提 or 5 坎 as dealt wins at once (起手胡, see openingHu and playRound)
//   scoreWin(game, w, h, ctx)  one winner w of hand h, before anything of the win is applied. ctx: { src, from, tian, deckLeft, xing } (xing: that winner's
//                  { card, count, fromDeck } or null). Returns { unit, own, mingtang, qd }: own = every seat's change from this win, mingtang / qd = the breakdown
//                  of the one scoring that has it (null for the other). game.dealer is still the round's dealer here.
//   huang(game, pays)  a drawn round: changes pays and the players' scores (囤 × 番: 未听罚符; 放炮罚: the dealer's huangPenalty). May return { ting } for the result
//   matchOver(game)    a match is over and is to be settled (never under 囤 × 番)
const SCORERS = {
  // 囤 × 番 (祁东): every other player pays one share, the discarder pays all of them
  share: {
    xing: true, passPenalty: false, openingHu: true,
    scoreWin(game, w, h, ctx) {
      const N = game.n, own = Array(N).fill(0);
      const qd = qidongScore(h, { src: ctx.src, tian: ctx.tian, di: diHu(game, w), lz2: !h.opening && game.lz2(w), xing: ctx.xing ? ctx.xing.count : 0, xingBonus: game.xingBonus });
      const unit = qd.unit;
      if (ctx.src === 'discard') { own[ctx.from] -= (N - 1) * unit; own[w] += (N - 1) * unit; }
      else for (let i = 0; i < N; i++) if (i !== w) { own[i] -= unit; own[w] += unit; }
      return { unit, own, mingtang: null, qd };
    },
    // 未听罚符: a drawn round costs every seat that is not waiting 1 分 for each seat that is (each not-waiting seat pays each waiting seat 1). Waiting is what
    // the 听牌 hint (ting) and 立直 call waiting: some card completes the hand with enough 胡息, 过胡 or not. A hand that is not at its waiting size (a seat that
    // still owes a discard, or is short of cards because the deck ran out during its 补张) and a 死手 are not waiting. Nobody or everybody waiting: nothing moves.
    // Returns { ting } (who was waiting) when something moved, for the result page.
    huang(game, pays) {
      const ting = game.players.map((_, p) => { const ws = game.ting(p); return !!ws && ws.some((w) => w.ok.length > 0 || w.passed); });
      for (let i = 0; i < game.n; i++) if (!ting[i]) for (let j = 0; j < game.n; j++) if (ting[j]) { pays[i]--; pays[j]++; }
      if (!pays.some((v) => v)) return null;
      for (let i = 0; i < game.n; i++) game.players[i].score += pays[i];
      return { ting };
    },
    matchOver() { return false; }
  },
  // 放炮罚 (冷江): the winner gains its 胡息 with 名堂 (on a discard at most `paoCap`), the discarder loses the same,
  // a drawn round costs the dealer `huangPenalty`, and a match ends once somebody reaches `matchTarget`
  fangpao: {
    xing: false, passPenalty: true, openingHu: false,
    scoreWin(game, w, h, ctx) {
      const own = Array(game.n).fill(0), src = ctx.src, from = ctx.from;
      const di = diHu(game, w);
      const mt = mingtang(h, { src, deckLeft: ctx.deckLeft, tian: ctx.tian, di, paoCap: game.paoCap }, game.cap);
      const unit = mt.x; own[w] += unit;
      if (src === 'discard') own[from] -= unit;
      return { unit, own, mingtang: mt, qd: null };
    },
    huang(game, pays) { if (game.huangPenalty) { pays[game.dealer] -= game.huangPenalty; game.players[game.dealer].score += pays[game.dealer]; } },
    matchOver(game) { return game.players.some((p) => p.score >= game.matchTarget); }
  }
};

/**
 * A seat. The fields after `discards` are set when a round starts (playRound).
 * @typedef {{ score: number, total: number, hand: number[], melds: any[], discards: number[],
 *   noChi?: Set<number>, noPeng?: Set<number>, passedHu?: number, dead?: boolean, mingpao?: boolean, played?: number, lzWait?: number, lzOpen?: boolean }} Player
 * `played` (cards this seat discarded in the round) is still counted, saved and checked on load, but no rule reads it any
 * more: 地胡 looks at the first card of the round (diHu). It stays so the save format does not change.
 */
class Game {
  // opts.mode: a key of MODES (default 'qidong'). huDiscard / mustHuDiscard / xing / mingPao / paoAuto / multiHu / scoring / huangPenalty / passPenalty / paoCap / lastTileHuOnly / flipPassFree / openingBu may be overridden per game.
  // opts.rng: where every random number of the game comes from (first dealer, every shuffle), a function like Math.random, which is the default; opts.seed (a number)
  // is short for rng: mulberry32(seed). Without either the game takes its numbers from Math.random (whatever Math.random is at the time) in the same order as it always has.
  // Every answer io gives the game is written down in this.log (see ask); Game.replay plays a game again from a log.
  constructor(io, opts) {
    opts = opts || {};
    const base = MODES[opts.mode || 'qidong'];
    if (!base) throw new Error('unknown mode: ' + opts.mode);
    const pick = (k, d) => (opts[k] != null ? opts[k] : d);
    this.io = io; this.xingBonus = pick('xingBonus', 1);
    // rng and log are not numbers, strings or booleans, so save() leaves them out and the save format is what it was
    this.rng = typeof opts.rng === 'function' ? opts.rng : opts.seed != null ? mulberry32(opts.seed) : () => Math.random();
    const given = {}; for (const k of Object.keys(opts)) if (k !== 'rng' && k !== 'seed') given[k] = opts[k];
    this.log = { seed: opts.rng == null && opts.seed != null ? opts.seed : null, opts: given, answers: [], rounds: 0, newMatch: [] };
    // dealer dealt two 提, in a game without openingBu: false = no extra card and no discard (default); true = draw one, then discard
    this.dealerDoubleTiDraw = !!pick('dealerDoubleTiDraw', false);
    // 打明跑: discarding the fourth copy of a card someone has already 偎 bars the discarder from 吃/碰 for the round (mingPaoOnDiscard, see MODES: also when the 跑 is declined)
    this.mingPao = !!pick('mingPao', base.mingPao);
    // 跑: true = automatic (the way main has always played); false = ask the seat through io.askPao(p, c, kind), kind 'wei' | 'peng' | 'kan', true = 跑
    this.paoAuto = !!pick('paoAuto', base.paoAuto !== false);
    // 一炮多响: everybody who can win on a discard is asked, and all who say yes win it (see react and winAll). false = only the first in seat order, as before
    this.multiHu = !!pick('multiHu', base.multiHu);
    this.huDiscard = !!pick('huDiscard', base.huDiscard);
    this.mustHuDiscard = !!pick('mustHuDiscard', base.mustHuDiscard);
    this.scoring = pick('scoring', base.scoring || 'share');
    if (!Object.prototype.hasOwnProperty.call(SCORERS, this.scoring)) throw new Error('unknown scoring: ' + this.scoring);
    this.scorer = SCORERS[this.scoring];   // an object, so save() leaves it out: a save keeps `scoring` and the game that comes back looks it up again
    this.xing = this.scorer.xing === false ? false : !!pick('xing', base.xing); // the 放炮罚 pages have no 翻醒
    this.mode = Object.assign({}, base, { mingPao: this.mingPao, paoAuto: this.paoAuto, huDiscard: this.huDiscard, xing: this.xing, mustHuDiscard: this.mustHuDiscard, multiHu: this.multiHu, scoring: this.scoring });
    this.n = base.n; this.deal = base.deal; this.minHu = base.minHu;
    this.matchTarget = base.matchTarget || 100; this.cap = pick('cap', base.cap || 200); this.paoCap = pick('paoCap', base.paoCap || 100); this.huangPenalty = pick('huangPenalty', base.huangPenalty || 0);
    // what saying no to a discard that wins costs (0 = nothing, and no 底牌 exception to 放炮必胡). Only 放炮罚 keeps 胡息 to take it from.
    this.passPenalty = this.scorer.passPenalty ? pick('passPenalty', base.passPenalty || 0) : 0;
    this.lastTileHuOnly = !!pick('lastTileHuOnly', base.lastTileHuOnly); this.flipPassFree = !!pick('flipPassFree', base.flipPassFree); this.openingBu = !!pick('openingBu', base.openingBu);      // see MODES
    this.fines = Array(base.n).fill(0);      // this round's penalties per seat (positive numbers); results carry them as `fines` when there are any
    // score: 胡息 of the running match under 'fangpao' (running points under 'share'); total: settled results of finished matches
    this.players = Array.from({ length: this.n }, () => /** @type {Player} */ ({ score: 0, total: 0, hand: Array(20).fill(0), melds: [], discards: [] }));
    // nDiscards / nFlips: the cards discarded / flipped from the deck in this round so far (地胡 is won on the first of them, see diHu)
    this.dealer = Math.floor(this.rng() * this.n); this.round = 0; this.matches = 0; this.nDiscards = 0; this.nFlips = 0; this.deck = []; this.cur = null;
    // for tableFor: per seat, the cards that went by it since its hand last changed. An array, so save() leaves it out: a game that comes back starts with none
    this.past = this.players.map(() => ({ at: '', cards: [] }));
  }
  // every question to io goes through here: the answer is written down in this.log.answers as { q, p, c, a }: the question, the seat, the card asked about (null for
  // askDiscard and for a 起手 win) and the answer (copied, so that a later change to it is not in the log; a yes or no as true or false, which is how the game reads it)
  async ask(q, p, ...rest) {
    const a = await this.io[q](p, ...rest), c = q === 'askHu' ? rest[1] : q === 'askDiscard' ? null : rest[0];
    const yn = q === 'askHu' || q === 'askPeng' || q === 'askPao';
    this.log.answers.push({ q, p, c: c == null ? null : c, a: yn ? !!a : Array.isArray(a) ? a.map((g) => (Array.isArray(g) ? g.slice() : g)) : a });
    return a;
  }
  async emit(type, d) { if (this.io.event) await this.io.event(type, d || {}); }
  addMeld(p, kind, t, cards) { const m = { kind, t, cards, hu: kind === 'chi' ? comboHu(cards) : HU[kind][big(t)] }; this.players[p].melds.push(m); return m; }
  // A card came out and nobody took it: every seat that could have won on it has let it go. P: who put it out; its own discard says nothing about its own hand.
  // at: a hand changes only with a discard of its own or with a new or grown 门子 (补张 comes with one), so the same `at` means the same hand.
  handMark(p) { const pl = this.players[p]; return pl.played + ' ' + pl.melds.map((m) => m.kind).join(); }
  wentBy(P, c, src) {
    for (let p = 0; p < this.n; p++) {
      const at = this.handMark(p); if (this.past[p].at !== at) this.past[p] = { at, cards: [] };
      if (p !== P || src === 'flip') this.past[p].cards.push(c);
    }
  }
  // What seat p can see of the others when it has to discard, for AI.discard: one entry per seat that can still win on a discard, from the next seat on. Only what lies
  // open on the table goes in, never a hand, the deck or a private mark (臭牌, 过胡). null when a discard cannot be won on (放炮 off).
  //   need    the 胡息 its open 门子 are short of the 起胡 line, as a part of that line (0 .. 1)
  //   played  how many cards it has discarded;  out  the cards lying in front of it;  wei  the cards of its 偎;  past  the cards that went by it (see wentBy)
  tableFor(p) {
    if (!this.huDiscard) return null;
    const r = [];
    for (let k = 1; k < this.n; k++) {
      const q = (p + k) % this.n, pl = this.players[q]; if (pl.dead) continue;
      const hu = pl.melds.reduce((a, m) => a + m.hu, 0);
      r.push({ need: Math.max(this.minHu - hu, 0) / this.minHu, played: pl.played || 0, out: pl.discards.slice(), wei: pl.melds.filter((m) => m.kind === 'wei').map((m) => m.t),
        past: this.past[q].at === this.handMark(q) ? this.past[q].cards.slice() : [] });
    }
    return r;
  }
  // 听牌 hint for seat p: every card that would complete p's hand, and what tryHu would say to it right now.
  // drop: a hand card p is about to discard, to preview the hand without it. Returns null unless the hand (without
  // drop) is at its waiting size, [] for a 死手, otherwise one entry per card that completes the hand in some way:
  //   ways[src]  胡息 of the win when the card arrives by src ('self' own flip | 'flip' another player's flip | 'discard')
  //   ok         the srcs by which the win would be offered now: 起胡 line reached and not ruled out by 过胡
  //   all        ok covers every src; hu: the best 胡息 among ok (among all ways when ok is empty)
  //   lack       when ok is empty because no way reaches the 起胡 line: the 胡息 still missing
  //   passed     when ok is empty although some way reaches the line: 过胡 rules it out
  //   left       copies p has not seen. Seen: own hand, every meld, every discard, the card on the table and the card
  //              being dropped. The table shows which card another player's 偎 or 提 is, so those count as seen.
  // Cards of which p holds all four copies are left out. The rule-set fields (minHu, huDiscard, deal) are used when
  // the game has them, so the hint follows the rule set in play.
  ting(p, drop) {
    const pl = this.players[p], minHu = this.minHu;
    const srcs = this.huDiscard === false ? ['self', 'flip'] : ['self', 'flip', 'discard'], out = [];
    if (drop != null) pl.hand[drop]--;
    if (total(pl) === target(pl, this.deal) && !pl.dead) {
      const seen = pl.hand.slice(), own = pl.hand.slice();
      for (const q of this.players) { for (const m of q.melds) for (const t of m.cards) { seen[t]++; if (q === pl) own[t]++; } for (const t of q.discards) seen[t]++; }
      if (this.cur) seen[this.cur.c]++;
      if (drop != null) seen[drop]++;
      for (let c = 0; c < 20; c++) {
        if (own[c] >= 4) continue;
        const w = { c, left: Math.max(0, 4 - seen[c]), ways: {}, ok: [], all: false, hu: 0, lack: 0, passed: false };
        let any = false, top = 0;
        for (const src of srcs) {
          const h = checkHu(pl, c, src); if (!h) continue;
          any = true; w.ways[src] = h.hu; top = Math.max(top, h.hu);
          if (h.hu >= minHu && h.hu > pl.passedHu) { w.ok.push(src); w.hu = Math.max(w.hu, h.hu); }
        }
        if (!any) continue;
        w.all = w.ok.length === srcs.length;
        if (!w.ok.length) { w.hu = top; if (top < minHu) w.lack = minHu - top; else w.passed = true; }
        out.push(w);
      }
    }
    if (drop != null) pl.hand[drop]++;
    return total(pl) - (drop != null ? 1 : 0) === target(pl, this.deal) ? out : null;
  }
  // 两立直 (祁东): seat p was waiting at its first discard (or, before it has discarded, is waiting now), has not 吃'd or 碰'd, and its wait has stayed the same since.
  // Kept for every seat on every change of its own cards (a seat's wait changes only with its own hand and melds): lzWait is the wait as a bit mask of the cards that
  // complete the hand with enough 胡息, 过胡 or not (the cards of tingSig in lizhi.js), -1 once 两立直 is out of reach for the round; lzOpen: the seat has not discarded
  // yet and has not 吃'd or 碰'd, so its wait is still being taken. waitMask: that mask for seat p now, null when the hand is not at its waiting size.
  waitMask(p) { const ws = this.ting(p); return ws === null ? null : ws.reduce((m, w) => (w.ok.length || w.passed ? m | (1 << w.c) : m), 0); }
  lzTrack(p) {
    const pl = this.players[p];
    if (!pl.lzOpen && pl.lzWait < 0) return;
    const m = this.waitMask(p); if (m === null) return;
    if (pl.lzOpen) { pl.lzWait = m || -1; if (pl.played > 0) pl.lzOpen = false; }
    else if (m !== pl.lzWait) pl.lzWait = -1;
  }
  // does winner w have 两立直? Its wait (above), and for a seat the page plays io.lz2(w): whether the player said 立直 in time and kept it (a game without io.lz2: every seat)
  lz2(w) { return this.players[w].lzWait > 0 && (!this.io || typeof this.io.lz2 !== 'function' || !!this.io.lz2(w)); }
  // Would seat p's own flip of card c be forced into its own 偎 / 提? Then nobody else is asked about the card: react's flip branch
  // lets p win on it by itself, otherwise takes it into p's own meld. Same condition as there: a pair or three of c in hand,
  // or a 偎 of c already on the table. Read-only, so the 听牌 hint can ask it before the flip is played out.
  flipForced(p, c) {
    if (this.huOnly()) return false;      // the last card is only asked about, nobody takes it
    const pl = this.players[p];
    return pl.hand[c] >= 2 || pl.melds.some((m) => m.kind === 'wei' && m.t === c);
  }
  // lastTileHuOnly: the deck is empty, so the card that was just flipped is the last one: it can be won on, not taken, and the round is over after it
  huOnly() { return this.lastTileHuOnly && !this.deck.length; }
  // one 补张 for seat x; returns the card. See openingBu in MODES for the end of the deck it comes from
  async drawBu(x) {
    const c = this.openingBu ? this.deck.shift() : this.deck.pop();
    this.players[x].hand[c]++; await this.emit('buzhang', { p: x }); return c;
  }
  async settle(x) {
    const pl = this.players[x];
    for (;;) {
      for (let t = 0; t < 20; t++) if (pl.hand[t] === 4) { pl.hand[t] = 0; this.addMeld(x, 'ti', t, [t, t, t, t]); await this.emit('meld', { p: x, kind: 'ti', c: t }); }
      if (total(pl) < target(pl, this.deal)) { if (!this.deck.length) return 'huang'; await this.drawBu(x); continue; }
      return null;
    }
  }
  // openingBu: dealer D has its cards, nothing has been discarded or flipped. With two or more 提 it draws until it owes a discard again, and is asked about every card
  // that wins. (settle has already drawn for a third and fourth 提; the hand can only be complete once the last card is there.) A card that is the fourth of a 坎 makes
  // one more 提, so one more card is drawn. Returns the round's result when the round ends here, otherwise null.
  async dealerBu(D) {
    const pl = this.players[D];
    for (;;) {
      if (await this.settle(D) === 'huang') return this.huang();
      if (quads(pl) < 2 || total(pl) > target(pl, this.deal)) return null;
      if (!this.deck.length) return this.huang();
      const c = await this.drawBu(D); pl.hand[c]--; const h = checkHu(pl, c, 'self'); pl.hand[c]++;
      if (!h || h.hu < this.minHu || h.hu <= pl.passedHu) continue;
      if (await this.ask('askHu', D, h, c)) return this.win(D, h, 'self', D, { tian: true });
      if (!this.flipPassFree) pl.passedHu = h.hu;
    }
  }
  async after(x) {
    if (await this.settle(x) === 'huang') return { huang: true };
    const pl = this.players[x]; this.lzTrack(x);
    return total(pl) > target(pl, this.deal) ? { type: 'discard', p: x } : { type: 'draw', p: (x + 1) % this.n };
  }
  win(w, h, src, from, extra) { return this.winAll([{ p: w, h }], src, from, extra); }
  // ws: [{ p, h }], the winners of one card. More than one only for 一炮多响 (a discard, multiHu on), in seat order from the discarder's next seat on.
  // Every winner is scored on its own hand: its own 名堂, 囤 and 番, its own count of the one 醒 card that is turned. Under 囤 × 番 the discarder pays each winner
  // all N - 1 shares of that winner's win; under 放炮罚 each winner gains its own 胡息 and the discarder loses each of them.
  // The next dealer is the first of them. The result of one winner is what it always was; with several, winner / h / xing / unit / mingtang / qd are the first
  // winner's, pays is everybody's change added up, and winners lists each one: { winner, h, xing, unit, pays (that win's own payments), mingtang, qd }.
  async winAll(ws, src, from, extra) {
    const N = this.n, deckLeft = this.deck.length, pays = Array(N).fill(0), parts = [];
    let xc = null, fromDeck = false;
    if (this.xing) { if (this.deck.length) { xc = this.deck.pop(); fromDeck = true; } else xc = ws[0].h.card; }
    for (const { p: w, h } of ws) {
      let xing = null;
      if (this.xing) {
        let cnt = 0; for (const g of h.groups) for (const t of g.cards) if (t === xc) cnt++;
        xing = { card: xc, count: cnt, fromDeck };
      }
      // what this winner gains and the others lose: see SCORERS (this.dealer is still the round's dealer here)
      const { unit, own, mingtang: mt, qd } = this.scorer.scoreWin(this, w, h, { src, from, tian: !!(extra && extra.tian), deckLeft, xing });
      for (let i = 0; i < N; i++) pays[i] += own[i];
      parts.push({ winner: w, h, xing, unit, pays: own, mingtang: mt, qd });
    }
    for (let i = 0; i < N; i++) this.players[i].score += pays[i];
    const f = parts[0];
    this.dealer = f.winner; this.cur = null;
    const res = { type: 'win', winner: f.winner, h: f.h, src, from, xing: f.xing, unit: f.unit, pays, mingtang: f.mingtang, qd: f.qd };
    if (parts.length > 1) res.winners = parts;
    if (this.fines.some((v) => v)) res.fines = this.fines.slice();
    await this.emit('win', res);
    return res;
  }
  async huang() {
    this.cur = null;
    const pays = Array(this.n).fill(0);
    const more = this.scorer.huang(this, pays);
    const res = { type: 'huang', pays }; if (more && more.ting) res.ting = more.ting; if (this.fines.some((v) => v)) res.fines = this.fines.slice();
    await this.emit('huang', res); return res;
  }
  // 满100胡 ends a match under 'fangpao'
  matchOver() { return this.scorer.matchOver(this); }
  // Settlement (the method of the 娄底放炮罚 rule pages): every player's 胡息 rounded to tens (half away from zero: 14 -> 10, 15 -> 20, -14 -> -10, -15 -> -20), minus the lowest one, then
  // result = players x own - everybody's sum, so the results cancel out.
  settleMatch() {
    const N = this.n, r10 = (v) => (v < 0 ? -1 : 1) * Math.floor(Math.abs(v) / 10 + 0.5) * 10 + 0, hu = this.players.map((p) => p.score);
    const base = Math.min(...hu.map(r10)), a = hu.map((v) => r10(v) - base), sum = a.reduce((x, y) => x + y, 0);
    return { hu, a, final: a.map((v) => N * v - sum) };
  }
  newMatch() { this.log.newMatch.push(this.log.rounds); const m = this.settleMatch(); this.players.forEach((p, i) => { p.total += m.final[i]; p.score = 0; }); this.matches++; return m; }
  // 放炮不胡罚. lastCard: the 底牌 moment, one card left in the deck, in a game that has the penalty. passFine: what saying no to the card on the table would cost a seat
  // that can win on it right now (0: nothing; a page reads it to tell the player before the answer). forcedHu: 放炮必胡 takes the answer away, but not at the 底牌.
  lastCard() { return this.passPenalty > 0 && this.deck.length === 1; }
  passFine() { return this.passPenalty > 0 && !!this.cur && this.cur.src === 'discard' && !this.lastCard() ? this.passPenalty : 0; }
  forcedHu() { return this.mustHuDiscard && !this.lastCard(); }
  // seat p said no to the discard c it could have won on: the penalty comes off its 胡息 at once and is nobody's gain. Results of the round list it in `fines`.
  async fine(p, c) {
    const amount = this.passFine(); if (!amount) return;
    this.players[p].score -= amount; this.fines[p] += amount;
    await this.emit('penalty', { p, c, amount });
  }
  async tryHu(p, c, src, from) {
    const pl = this.players[p];
    if (pl.dead) return null;
    const h = checkHu(pl, c, src);
    if (!h || h.hu < this.minHu || h.hu <= pl.passedHu) return null;
    if (src === 'discard' && this.forcedHu()) return { win: await this.win(p, h, src, from) };
    if (await this.ask('askHu', p, h, c)) return { win: await this.win(p, h, src, from) };
    if (src === 'discard' || !this.flipPassFree) pl.passedHu = h.hu;
    if (src === 'discard') await this.fine(p, c); return null;
  }
  // 一炮多响: does seat p win on the discard c? The same conditions and the same 过胡 mark as tryHu, but the win is not played here: react collects every yes.
  // also: the seats that have already said yes to this card (io.askHu's fourth argument; a page may tell the player).
  async wantsHu(p, c, also) {
    const pl = this.players[p];
    if (pl.dead) return null;
    const h = checkHu(pl, c, 'discard');
    if (!h || h.hu < this.minHu || h.hu <= pl.passedHu) return null;
    if (this.forcedHu() || await this.ask('askHu', p, h, c, also)) return h;
    pl.passedHu = h.hu; await this.fine(p, c); return null;
  }
  async react(P, c, src) {
    const P_ = this.players, N = this.n;
    const order = Array.from({ length: src === 'flip' ? N : N - 1 }, (_, k) => (P + k + (src === 'flip' ? 0 : 1)) % N);
    this.cur = { p: P, c, src };
    // once a card is claimed by someone else, its owner may never 吃 or 碰 that card later (臭牌; winning on it stays allowed). The same when it falls in
    // front of its owner (the end of react). In play the 碰 cannot come up anyway: the owner holds at most one more of the card (two in hand make its own
    // flip a 偎, three cannot be discarded), and once the opening 补张 is over no hand gains a card
    const stink = (p) => { if (p !== P) { P_[P].noChi.add(c); P_[P].noPeng.add(c); } };
    const last = src === 'flip' && this.huOnly();
    if (src === 'flip' && !last) {
      const pl = P_[P], wei = pl.melds.find((m) => m.kind === 'wei' && m.t === c);
      if (pl.hand[c] >= 2 || wei) {
        const r = await this.tryHu(P, c, 'self', P); if (r) return r;
        let kind;
        if (wei) { wei.kind = 'ti'; wei.cards.push(c); wei.hu = HU.ti[big(c)]; kind = 'ti'; }
        else if (pl.hand[c] === 3) { pl.hand[c] = 0; this.addMeld(P, 'ti', c, [c, c, c, c]); kind = 'ti'; }
        else { pl.hand[c] = 0; this.addMeld(P, 'wei', c, [c, c, c]); kind = 'wei'; }
        this.cur = null; await this.emit('meld', { p: P, kind, c });
        return this.after(P);
      }
    }
    if (src === 'discard' && this.huDiscard && this.multiHu) {
      // 一炮多响: every seat but the discarder's is asked, in seat order from the next seat on, also after somebody has said yes; all who say yes win
      const ws = [];
      for (const p of order) { const h = await this.wantsHu(p, c, ws.map((x) => x.p)); if (h) ws.push({ p, h }); }
      if (ws.length) return { win: await this.winAll(ws, src, P) };
    } else if (src !== 'discard' || this.huDiscard) for (const p of order) { const r = await this.tryHu(p, c, p === P ? 'self' : src, P); if (r) return r; }
    // the last card of the deck, and nobody won: it falls in front of whoever flipped it and the round is drawn (turns)
    if (last) { P_[P].discards.push(c); this.cur = null; await this.emit('drop', { p: P, c }); return { huang: true }; }
    for (const p of order) {
      const pl = P_[p];
      const m = pl.melds.find((m) => m.t === c && (m.kind === 'wei' || (m.kind === 'peng' && src === 'flip')));
      if (!m && !(p !== P && pl.hand[c] === 3)) continue;
      // paoAuto false: the seat is asked first (a 死手 is not: its 跑 stays automatic). A no changes nothing: no 臭牌, no 过张, no 打明跑 mark (冷江 has
      // one, mingPaoOnDiscard), and the card goes on as if this seat had not wanted it (nobody can 碰 it, the 吃 is still asked, and unclaimed it lands in front of whoever put it out)
      const bars = !!m && m.kind === 'wei' && src === 'discard' && this.mingPao;
      if (!this.paoAuto && !pl.dead && !(await this.ask('askPao', p, c, m ? m.kind : 'kan'))) { if (bars && this.mode.mingPaoOnDiscard) P_[P].mingpao = true; continue; }
      if (m) { if (bars) P_[P].mingpao = true; m.kind = 'pao'; m.cards.push(c); m.hu = HU.pao[big(c)]; }
      else { pl.hand[c] = 0; this.addMeld(p, 'pao', c, [c, c, c, c]); }
      stink(p); this.cur = null; await this.emit('meld', { p, kind: 'pao', c });
      return this.after(p);
    }
    for (const p of order) {
      const pl = P_[p];
      if (p === P || pl.dead || pl.mingpao || pl.hand[c] !== 2 || pl.noPeng.has(c)) continue;
      if (!discardable(pl).some((t) => t !== c)) continue;
      if (await this.ask('askPeng', p, c)) {
        pl.hand[c] = 0; this.addMeld(p, 'peng', c, [c, c, c]); pl.lzWait = -1; pl.lzOpen = false;
        stink(p); this.cur = null; await this.emit('meld', { p, kind: 'peng', c });
        return this.after(p);
      }
      pl.noPeng.add(c);
    }
    for (const p of (src === 'flip' ? [P, (P + 1) % N] : [(P + 1) % N])) {
      const pl = P_[p];
      if (pl.dead || pl.mingpao || pl.noChi.has(c)) continue;
      const plans = chiPlans(pl, c);
      if (!plans.length) continue;
      const plan = await this.ask('askChi', p, c, plans);
      if (plan) {
        let first = true;
        // t of a 吃 meld is -1, but the first group keeps the card that was taken in t, so the table can mark it (the groups 比牌 adds have none)
        for (const g of plan) { for (const t of g) pl.hand[t]--; this.addMeld(p, 'chi', first ? c : -1, g.slice()); if (first) { pl.hand[c]++; first = false; } }
        pl.lzWait = -1; pl.lzOpen = false;      // 两立直 is over for a seat that 吃s or 碰s
        stink(p); this.cur = null; await this.emit('meld', { p, kind: 'chi', c });
        return this.after(p);
      }
      pl.noChi.add(c);
    }
    P_[P].discards.push(c); P_[P].noChi.add(c); P_[P].noPeng.add(c); this.cur = null; this.wentBy(P, c, src);
    await this.emit('drop', { p: P, c });
    return { type: 'draw', p: (P + 1) % N };
  }
  async playRound() {
    this.round++; this.log.rounds++;
    const deck = []; for (let t = 0; t < 20; t++) for (let k = 0; k < 4; k++) deck.push(t);
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); const x = deck[i]; deck[i] = deck[j]; deck[j] = x; }
    this.deck = deck; this.cur = null; this.nDiscards = 0; this.nFlips = 0; this.fines = Array(this.n).fill(0); this.past = this.players.map(() => ({ at: '', cards: [] }));
    const N = this.n;
    for (const pl of this.players) { pl.hand = Array(20).fill(0); pl.melds = []; pl.discards = []; pl.noChi = new Set(); pl.noPeng = new Set(); pl.passedHu = 0; pl.dead = false; pl.mingpao = false; pl.played = 0; pl.lzWait = -1; pl.lzOpen = true; }
    for (let k = 0; k < this.deal; k++) for (let i = 0; i < N; i++) this.players[i].hand[deck.pop()]++;
    const D = this.dealer, c0 = deck.pop(); this.players[D].hand[c0]++;
    await this.emit('deal', { dealer: D, shown: c0 });
    { const pl = this.players[D]; pl.hand[c0]--; const h = checkHu(pl, c0, 'self'); pl.hand[c0]++;
      if (h && h.hu >= this.minHu) { if (await this.ask('askHu', D, h, c0)) return this.win(D, h, 'self', D, { tian: true }); if (!this.flipPassFree) pl.passedHu = h.hu; }
      // 祁东 only: 3 提 or 5 坎 as dealt wins at once as 天胡, for any seat, asked in turn from the dealer on (the dealer only when the
      // opening hand was not a win anyway: then the question above was the one question). Paid like a win on a flipped card. Saying no costs nothing: no 过胡 mark.
      if (this.scorer.openingHu) for (let k = h && h.hu >= this.minHu ? 1 : 0; k < N; k++) { const p = (D + k) % N, oh = openingHu(this.players[p]);
        if (oh && oh.hu >= this.minHu && await this.ask('askHu', p, oh, null)) return this.win(p, oh, 'self', p, { tian: true }); } }
    if (this.openingBu) { const r = await this.dealerBu(D); if (r) return r; }
    for (let k = 0; k < N; k++) if (await this.settle((D + k) % N) === 'huang') return this.huang();
    // 两立直: a seat dealt a waiting hand is waiting before its first discard. The dealer too, when two 提 leave it at its waiting size with no first card to play
    // (a dealer that owes a card is not at that size: lzTrack takes nothing, and its first discard takes the wait)
    for (let k = 0; k < N; k++) this.lzTrack((D + k) % N);
    const dp = this.players[D];
    if (this.dealerDoubleTiDraw && !this.openingBu && quads(dp) >= 2 && this.deck.length) { await this.drawBu(D); if (await this.settle(D) === 'huang') return this.huang(); }
    let turn = total(dp) > target(dp, this.deal) ? { type: 'discard', p: D } : { type: 'draw', p: (D + 1) % N };
    return this.turns(turn);
  }
  // The turns of a round from `turn` on, until the round ends. playRound comes here once the cards are dealt; resumeRound (本地存档) comes here with a saved game.
  async turns(turn) {
    const N = this.n;
    for (;;) {
      let r; const p = turn.p, pl = this.players[p];
      if (turn.type === 'draw') {
        if (!this.deck.length) return this.huang();
        const c = this.deck.pop(); this.cur = { p, c, src: 'flip' }; this.nFlips++;
        await this.emit('flip', { p, c }); r = await this.react(p, c, 'flip');
      } else {
        const opts = discardable(pl);
        // 死手: must discard but has nothing to discard; cannot win or claim for the rest of the round
        if (!opts.length) { if (!pl.dead) { pl.dead = true; await this.emit('dead', { p }); } turn = { type: 'draw', p: (p + 1) % N }; continue; }
        const t = await this.ask('askDiscard', p, opts); pl.hand[t]--; pl.played++; this.cur = { p, c: t, src: 'discard' }; this.nDiscards++; this.lzTrack(p);
        await this.emit('discard', { p, c: t }); r = await this.react(p, t, 'discard');
      }
      if (r.win) return r.win;
      if (r.huang) return this.huang();
      turn = r;
    }
  }
  // ---- 本地存档: a game as plain data and back. No rule is here, and a game that is never saved plays exactly as before ----
  // save(at): everything the game knows, as JSON-able data. at says where the game stands, which only the caller knows, and it must be one of the two points a game can be
  // taken up from:  { type: 'discard', p }  seat p has just been asked which card to play (io.askDiscard is waiting; nothing lies on the table), or
  //                 { type: 'end' }         playRound has returned and the next round has not begun.
  // Every own field of the game that is a number, a string or a boolean is saved by name (so a rule switch added later is saved without a line here), then the deck in its
  // order, the card on the table, and every field of every player (the 臭牌 / 不碰 sets as lists).
  save(at) {
    const flat = {}, enc = (v) => (v instanceof Set ? { set: Array.from(v) } : v);
    for (const k of Object.keys(this)) { const v = this[k]; if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') flat[k] = v; }
    const players = this.players.map((pl) => { const o = {}; for (const k of Object.keys(pl)) o[k] = enc(pl[k]); return o; });
    return JSON.parse(JSON.stringify({ v: Game.SAVE_VERSION, mode: this.mode.id, at: { type: at.type, p: at.p }, flat, deck: this.deck, cur: this.cur, fines: this.fines, players }));
  }
  // Game.load(io, data): a new game that stands where the saved one stood. Throws on anything that is not a save this engine wrote and can go on from (another version, an unknown
  // rule set, wrong shapes, cards that do not add up to four of each, a point the game cannot be taken up from): the caller shows such a save as unreadable. Nothing of data is
  // trusted or kept: every value is checked and copied. Then:  at 'discard':  await game.resumeRound()  plays the round to its end, as playRound would have;  at 'end':  playRound().
  // extra.rng / extra.seed: the random source of the game that comes back (as for new Game); without them it is Math.random, as before.
  static load(io, data, extra) {
    const bad = (why) => { throw new Error('存档读不了：' + why); };
    const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi, cards = (a, max) => Array.isArray(a) && a.length <= max && a.every((t) => int(t, 0, 19));
    if (!data || typeof data !== 'object' || data.v !== Game.SAVE_VERSION) bad('版本不对');
    if (typeof data.mode !== 'string' || !Object.prototype.hasOwnProperty.call(MODES, data.mode)) bad('没有这种玩法');
    const flat = data.flat, opts = { mode: data.mode };
    if (!flat || typeof flat !== 'object' || Array.isArray(flat)) bad('flat');
    const own = extra && (extra.rng || extra.seed != null) ? { rng: extra.rng, seed: extra.seed } : {};
    const g0 = new Game(io, { mode: data.mode, rng: own.rng || own.seed != null ? () => 0 : undefined }), keys = Object.keys(g0).filter((k) => ['number', 'string', 'boolean'].indexOf(typeof g0[k]) >= 0);
    // only the fields this engine has, each of the type it has here; a field the save does not have (it was written before the field existed) keeps the rule set's value
    for (const k of keys) if (Object.prototype.hasOwnProperty.call(flat, k)) { if (typeof flat[k] !== typeof g0[k] || (typeof flat[k] === 'number' && !Number.isFinite(flat[k]))) bad(k); opts[k] = flat[k]; }
    // written before 放炮封顶 was a switch: the match goes on with 100, which is how it was played until then, whatever the rule set's value is now
    if (!('paoCap' in opts)) opts.paoCap = 100;
    if (flat.n !== g0.n || flat.deal !== g0.deal || flat.minHu !== g0.minHu) bad('玩法的人数或张数变了');
    if (typeof opts.scoring !== 'string' || !Object.prototype.hasOwnProperty.call(SCORERS, opts.scoring)) bad('scoring');
    const g = new Game(io, Object.assign({}, opts, own));            // the constructor reads the switches as options, so g.mode is put together as it was
    for (const k of keys) if (k in opts) g[k] = opts[k];
    if (!int(g.dealer, 0, g.n - 1) || !int(g.round, 0, 1e9) || !int(g.matches, 0, 1e9) || !int(g.nDiscards, 0, 1e9) || !int(g.nFlips, 0, 1e9)) bad('庄或局数');
    const at = data.at; if (!at || (at.type !== 'discard' && at.type !== 'end') || (at.type === 'discard' && !int(at.p, 0, g.n - 1))) bad('at');
    if (!cards(data.deck, 80)) bad('牌墩');
    g.deck = data.deck.slice();
    const c = data.cur; if (c != null && !(typeof c === 'object' && int(c.p, 0, g.n - 1) && int(c.c, 0, 19) && ['flip', 'discard'].indexOf(c.src) >= 0)) bad('桌上的牌');
    g.cur = c == null ? null : { p: c.p, c: c.c, src: c.src };
    // this round's penalties per seat (a save written before they existed has none: nobody was fined)
    if (data.fines != null && !(Array.isArray(data.fines) && data.fines.length === g.n && data.fines.every((v) => int(v, 0, 1e6)))) bad('罚分');
    g.fines = data.fines == null ? Array(g.n).fill(0) : data.fines.slice();
    if (!Array.isArray(data.players) || data.players.length !== g.n) bad('人数');
    const KINDS = ['ti', 'pao', 'wei', 'peng', 'chi'], seen = Array(20).fill(0);
    g.players = data.players.map((s) => {
      if (!s || typeof s !== 'object') bad('玩家');
      const pl = {};
      for (const k of Object.keys(s)) {
        const v = s[k];
        if (k === 'hand') { if (!Array.isArray(v) || v.length !== 20 || !v.every((x) => int(x, 0, 4))) bad('手牌'); pl.hand = v.slice(); v.forEach((x, t) => { seen[t] += x; }); }
        else if (k === 'discards') { if (!cards(v, 80)) bad('弃牌'); pl.discards = v.slice(); v.forEach((t) => seen[t]++); }
        else if (k === 'melds') {
          if (!Array.isArray(v) || v.length > 20) bad('门子');
          pl.melds = v.map((m) => {
            if (!m || KINDS.indexOf(m.kind) < 0 || !cards(m.cards, 4) || m.cards.length < 3 || !int(m.t, -1, 19) || !int(m.hu, 0, 12)) bad('门子');
            if (m.kind === 'chi' ? m.cards.length !== 3 || (m.t >= 0 && m.cards.indexOf(m.t) < 0) : m.t < 0 || m.cards.length !== (m.kind === 'ti' || m.kind === 'pao' ? 4 : 3) || m.cards.some((t) => t !== m.t)) bad('门子');
            if (m.hu !== (m.kind === 'chi' ? comboHu(m.cards) : HU[m.kind][big(m.t)])) bad('门子的胡息');
            m.cards.forEach((t) => seen[t]++);
            return { kind: m.kind, t: m.t, cards: m.cards.slice(), hu: m.hu };
          });
        } else if (v && typeof v === 'object') { if (Object.keys(v).join() !== 'set' || !cards(v.set, 20)) bad(k); pl[k] = new Set(v.set); }
        else if ((typeof v === 'number' && Number.isFinite(v)) || typeof v === 'boolean') pl[k] = v;
        else bad(k);
      }
      for (const k of ['score', 'total']) if (typeof pl[k] !== 'number') bad(k);
      for (const k of ['hand', 'melds', 'discards']) if (!pl[k]) bad(k);
      // the fields a round gives a player: a save taken in a round has them all; one taken before the first round has none, and playRound makes them
      if (at.type === 'discard' || g.round > 0) { if (!(pl.noChi instanceof Set) || !(pl.noPeng instanceof Set) || typeof pl.passedHu !== 'number' || typeof pl.dead !== 'boolean' || typeof pl.mingpao !== 'boolean' || !int(pl.played, 0, 80)) bad('本局的记录');
        // 两立直 came later: a save without it loads with 两立直 out of reach for the rest of that round
        if (pl.lzWait === undefined && pl.lzOpen === undefined) { pl.lzWait = -1; pl.lzOpen = false; } else if (!int(pl.lzWait, -1, (1 << 20) - 1) || pl.lzWait === 0 || typeof pl.lzOpen !== 'boolean') bad('两立直'); }
      return pl;
    });
    g.deck.forEach((t) => seen[t]++); if (g.cur) seen[g.cur.c]++;
    if (at.type === 'discard') {
      // the point a round is taken up from: all 80 cards are there, nothing lies on the table, and seat p owes a card it can play
      const pl = g.players[at.p];
      if (seen.some((x) => x !== 4) || g.cur || g.round < 1) bad('牌不齐');
      if (total(pl) <= target(pl, g.deal) || !discardable(pl).length) bad('没有轮到这一家打牌');
      for (let i = 0; i < g.n; i++) if (total(g.players[i]) < target(g.players[i], g.deal)) bad('别家的张数不对');      // a 死手 keeps one card more than the others
    } else if (seen.some((x) => x > 4)) bad('牌不齐');
    // a save written before nFlips existed has none (0). 地胡 only asks whether a card has come out yet: with nothing discarded, one has (a flip) exactly when
    // the seat that owes a card is not the dealer, or a card lies in front of somebody or in a meld other than a 提 (the deal makes no other); then count it as 1
    if (!Object.prototype.hasOwnProperty.call(flat, 'nFlips') && at.type === 'discard' && !g.nDiscards &&
      (at.p !== g.dealer || g.players.some((pl) => pl.discards.length || pl.melds.some((m) => m.kind !== 'ti')))) g.nFlips = 1;
    g.at = { type: at.type, p: at.type === 'discard' ? at.p : null };
    g.log.loaded = true;                                              // its log starts in the middle of a round: Game.replay will not take it
    return g;
  }
  // plays on a game that load gave back at 'discard': the seat is asked again which card to play, and the round runs to its end exactly as it would have without the save
  async resumeRound() {
    const at = this.at; if (!at || at.type !== 'discard') throw new Error('resumeRound: 这个牌局不是停在打牌的地方');
    this.at = null;
    return this.turns({ type: 'discard', p: at.p });
  }
}
Game.SAVE_VERSION = 1;
// Game.replay(log, io, extra): plays the game of a log (a game's g.log, or the same as JSON) again and gives back { game, results }: one result per round, as playRound
// returned it. The game gets log.opts and the random source of log.seed (a game that had an rng of its own instead: pass a fresh one as extra.rng); every question is
// answered from log.answers in order, and newMatch is called where it was. io is optional: its event gets every event of the replay (and the game as a third argument); a question that is not the one
// written down next (another kind, seat or card, or an answer it cannot take: a card that is not among the ones to discard, a 吃 plan not among the plans), or that
// comes after the last answer, goes to io's own ask function, and from then on every question does
// (without one the replay throws). game.replayed tells how it went: used (answers taken from the log) and off (the index of the first answer not used, or null; also
// set when the replay ends with answers of the log left over). A log of a game that Game.load gave back, or one that has a new match where no match is over, throws.
Game.replay = async function (log, io, extra) {
  io = io || {};
  if (log.loaded) throw new Error('replay: the log is of a game taken up from a save, it does not start at the deal');
  const rng = extra && extra.rng ? { rng: extra.rng } : log.seed != null ? { seed: log.seed } : null;
  if (!rng) throw new Error('replay: the log has no seed; pass extra.rng');
  const rec = { used: 0, off: null }, ans = log.answers, rio = { event: io.event ? (t, d) => io.event(t, d, game) : undefined };
  for (const q of ['askHu', 'askPeng', 'askPao', 'askChi', 'askDiscard']) {
    rio[q] = async (p, ...rest) => {
      const x = rec.off == null ? ans[rec.used] : null;
      const c = q === 'askHu' ? rest[1] : q === 'askDiscard' ? null : rest[0], key = (v) => JSON.stringify(v);
      const fits = x && x.q === q && x.p === p && x.c === (c == null ? null : c) &&
        (q === 'askDiscard' ? rest[0].indexOf(x.a) >= 0 : q === 'askChi' ? x.a == null || rest[1].some((pl) => key(pl) === key(x.a)) : typeof x.a === 'boolean');
      if (fits) { rec.used++; return Array.isArray(x.a) ? x.a.map((g) => (Array.isArray(g) ? g.slice() : g)) : x.a; }
      if (rec.off == null) rec.off = rec.used;
      if (!io[q]) throw new Error('replay: answer ' + rec.used + ' of the log is not for this question (' + q + ', seat ' + p + ', card ' + c + ')');
      return io[q](p, ...rest);
    };
  }
  let game = null;
  game = new Game(rio, Object.assign({}, log.opts, rng));
  game.replayed = rec;
  const results = [];
  // between rounds: a new match where the log has one (none is over there: the log is wrong); once the replay has gone off the log, wherever a match is over
  const between = (r) => {
    if (rec.off != null) { if (game.matchOver()) game.newMatch(); return; }
    for (const at of log.newMatch) if (at === r) { if (!game.matchOver()) throw new Error('replay: the log starts a new match where none is over'); game.newMatch(); }
  };
  for (let r = 0; r < log.rounds; r++) {
    between(r);
    results.push(await game.playRound());
  }
  between(log.rounds);
  if (rec.off == null && rec.used < ans.length) rec.off = rec.used;
  return { game, results };
};
if (typeof module !== 'undefined') module.exports = { Game, AI, MODES, SCORERS, mulberry32, mingtang, qidongScore, openingHu, checkHu, chiPlans, arrange, discardable, total, target, handSize, shownHu, cname, red, big, HU };
