'use strict';
const SN = '一二三四五六七八九十', BN = '壹贰叁肆伍陆柒捌玖拾';
const cname = (t) => (t < 10 ? SN[t] : BN[t - 10]);
const big = (t) => (t >= 10 ? 1 : 0), num = (t) => t % 10, twin = (t) => (t < 10 ? t + 10 : t - 10);
const red = (t) => num(t) === 1 || num(t) === 6 || num(t) === 9;
const HU = { ti: [9, 12], pao: [6, 9], wei: [3, 6], peng: [1, 3], kan: [3, 6] };
// Rule sets. n = players; deal = cards dealt to each player (the dealer gets one more, shown); minHu = 起胡 line;
// huDiscard = a card discarded by another player may be won on (放炮); xing = 翻醒 after a win;
// mingPao = 打明跑 bars the discarder from 吃/碰. 冷江 values follow the 娄底放炮罚 rules published by 白金岛
// (three players, 21/20 cards, 15 胡息, discards can be won on); 冷江's own details are not confirmed.
const MODES = {
  qidong: { id: 'qidong', name: '祁东六胡抢', n: 4, deal: 14, minHu: 6, huDiscard: true, xing: true, mingPao: true },
  lengjiang: { id: 'lengjiang', name: '冷江字牌', n: 3, deal: 20, minHu: 15, huDiscard: true, xing: false, mingPao: false }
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
const discardable = (pl) => { const r = []; for (let t = 0; t < 20; t++) if (pl.hand[t] > 0 && pl.hand[t] < 3) r.push(t); return r; };
const handSize = (pl) => pl.hand.reduce((a, b) => a + b, 0);
const total = (pl) => handSize(pl) + pl.melds.reduce((a, m) => a + m.cards.length, 0);
const quads = (pl) => pl.melds.filter((m) => m.kind === 'ti' || m.kind === 'pao').length;
const target = (pl, deal) => (deal == null ? 14 : deal) + Math.max(0, quads(pl) - 1);
const shownHu = (pl) => { let h = pl.melds.reduce((a, m) => a + m.hu, 0); for (let t = 0; t < 20; t++) if (pl.hand[t] === 3) h += HU.kan[big(t)]; return h; };

const AI = {
  discard(pl, opts) {
    let best = -1e9, pick = [];
    for (const t of opts) { pl.hand[t]--; const v = arrange(pl.hand).v; pl.hand[t]++; if (v > best + 1e-9) { best = v; pick = [t]; } else if (Math.abs(v - best) < 1e-9) pick.push(t); }
    return pick[Math.floor(Math.random() * pick.length)];
  },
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

class Game {
  // opts.mode: a key of MODES (default 'qidong'). Any of huDiscard / xing / mingPao may be overridden per game.
  constructor(io, opts) {
    opts = opts || {};
    const base = MODES[opts.mode || 'qidong'];
    if (!base) throw new Error('unknown mode: ' + opts.mode);
    const pick = (k, d) => (opts[k] != null ? opts[k] : d);
    this.io = io; this.xingBonus = pick('xingBonus', 1);
    // dealer dealt two 提: false = no extra card and no discard (default); true = draw one, then discard
    this.dealerDoubleTiDraw = !!pick('dealerDoubleTiDraw', false);
    // 打明跑: discarding the fourth copy of a card someone has already 偎 bars the discarder from 吃/碰 for the round
    this.mingPao = !!pick('mingPao', base.mingPao);
    this.huDiscard = !!pick('huDiscard', base.huDiscard);
    this.xing = !!pick('xing', base.xing);
    this.mode = Object.assign({}, base, { mingPao: this.mingPao, huDiscard: this.huDiscard, xing: this.xing });
    this.n = base.n; this.deal = base.deal; this.minHu = base.minHu;
    this.players = Array.from({ length: this.n }, () => ({ score: 0, hand: Array(20).fill(0), melds: [], discards: [] }));
    this.dealer = Math.floor(Math.random() * this.n); this.round = 0; this.deck = []; this.cur = null;
  }
  async emit(type, d) { if (this.io.event) await this.io.event(type, d || {}); }
  addMeld(p, kind, t, cards) { const m = { kind, t, cards, hu: kind === 'chi' ? comboHu(cards) : HU[kind][big(t)] }; this.players[p].melds.push(m); return m; }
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
    const pl = this.players[p], minHu = this.minHu == null ? MIN_HU : this.minHu;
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
  // Would seat p's own flip of card c be forced into its own 偎 / 提? Then nobody else is asked about the card: react's flip branch
  // lets p win on it by itself, otherwise takes it into p's own meld. Same condition as there: a pair or three of c in hand,
  // or a 偎 of c already on the table. Read-only, so the 听牌 hint can ask it before the flip is played out.
  flipForced(p, c) {
    const pl = this.players[p];
    return pl.hand[c] >= 2 || pl.melds.some((m) => m.kind === 'wei' && m.t === c);
  }
  async settle(x) {
    const pl = this.players[x];
    for (;;) {
      for (let t = 0; t < 20; t++) if (pl.hand[t] === 4) { pl.hand[t] = 0; this.addMeld(x, 'ti', t, [t, t, t, t]); await this.emit('meld', { p: x, kind: 'ti', c: t }); }
      if (total(pl) < target(pl, this.deal)) { if (!this.deck.length) return 'huang'; pl.hand[this.deck.pop()]++; await this.emit('buzhang', { p: x }); continue; }
      return null;
    }
  }
  async after(x) {
    if (await this.settle(x) === 'huang') return { huang: true };
    const pl = this.players[x];
    return total(pl) > target(pl, this.deal) ? { type: 'discard', p: x } : { type: 'draw', p: (x + 1) % this.n };
  }
  async win(w, h, src, from) {
    const N = this.n;
    let xing = null;
    if (this.xing) {
      let xc, fromDeck = false;
      if (this.deck.length) { xc = this.deck.pop(); fromDeck = true; } else xc = h.card;
      let cnt = 0; for (const g of h.groups) for (const t of g.cards) if (t === xc) cnt++;
      xing = { card: xc, count: cnt, fromDeck };
    }
    const unit = h.hu + (xing ? xing.count * this.xingBonus : 0), pays = Array(N).fill(0);
    if (src === 'discard') { pays[from] -= (N - 1) * unit; pays[w] += (N - 1) * unit; }
    else for (let i = 0; i < N; i++) if (i !== w) { pays[i] -= unit; pays[w] += unit; }
    for (let i = 0; i < N; i++) this.players[i].score += pays[i];
    this.dealer = w; this.cur = null;
    const res = { type: 'win', winner: w, h, src, from, xing, unit, pays };
    await this.emit('win', res);
    return res;
  }
  async huang() { this.cur = null; const res = { type: 'huang' }; await this.emit('huang', res); return res; }
  async tryHu(p, c, src, from) {
    const pl = this.players[p];
    if (pl.dead) return null;
    const h = checkHu(pl, c, src);
    if (!h || h.hu < this.minHu || h.hu <= pl.passedHu) return null;
    if (await this.io.askHu(p, h, c)) return { win: await this.win(p, h, src, from) };
    pl.passedHu = h.hu; return null;
  }
  async react(P, c, src) {
    const P_ = this.players, N = this.n;
    const order = Array.from({ length: src === 'flip' ? N : N - 1 }, (_, k) => (P + k + (src === 'flip' ? 0 : 1)) % N);
    this.cur = { p: P, c, src };
    // once a card is claimed by someone else, its owner may never 吃 that card later (臭牌)
    const stink = (p) => { if (p !== P) P_[P].noChi.add(c); };
    if (src === 'flip') {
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
    if (src !== 'discard' || this.huDiscard) for (const p of order) { const r = await this.tryHu(p, c, p === P ? 'self' : src, P); if (r) return r; }
    for (const p of order) {
      const pl = P_[p];
      const m = pl.melds.find((m) => m.t === c && (m.kind === 'wei' || (m.kind === 'peng' && src === 'flip')));
      if (m) { if (m.kind === 'wei' && src === 'discard' && this.mingPao) P_[P].mingpao = true; m.kind = 'pao'; m.cards.push(c); m.hu = HU.pao[big(c)]; }
      else if (p !== P && pl.hand[c] === 3) { pl.hand[c] = 0; this.addMeld(p, 'pao', c, [c, c, c, c]); }
      else continue;
      stink(p); this.cur = null; await this.emit('meld', { p, kind: 'pao', c });
      return this.after(p);
    }
    for (const p of order) {
      const pl = P_[p];
      if (p === P || pl.dead || pl.mingpao || pl.hand[c] !== 2 || pl.noPeng.has(c)) continue;
      if (!discardable(pl).some((t) => t !== c)) continue;
      if (await this.io.askPeng(p, c)) {
        pl.hand[c] = 0; this.addMeld(p, 'peng', c, [c, c, c]);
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
      const plan = await this.io.askChi(p, c, plans);
      if (plan) {
        let first = true;
        for (const g of plan) { for (const t of g) pl.hand[t]--; if (first) { pl.hand[c]++; first = false; } this.addMeld(p, 'chi', -1, g.slice()); }
        stink(p); this.cur = null; await this.emit('meld', { p, kind: 'chi', c });
        return this.after(p);
      }
      pl.noChi.add(c);
    }
    P_[P].discards.push(c); P_[P].noChi.add(c); this.cur = null;
    await this.emit('drop', { p: P, c });
    return { type: 'draw', p: (P + 1) % N };
  }
  async playRound() {
    this.round++;
    const deck = []; for (let t = 0; t < 20; t++) for (let k = 0; k < 4; k++) deck.push(t);
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const x = deck[i]; deck[i] = deck[j]; deck[j] = x; }
    this.deck = deck; this.cur = null;
    const N = this.n;
    for (const pl of this.players) { pl.hand = Array(20).fill(0); pl.melds = []; pl.discards = []; pl.noChi = new Set(); pl.noPeng = new Set(); pl.passedHu = 0; pl.dead = false; pl.mingpao = false; }
    for (let k = 0; k < this.deal; k++) for (let i = 0; i < N; i++) this.players[i].hand[deck.pop()]++;
    const D = this.dealer, c0 = deck.pop(); this.players[D].hand[c0]++;
    await this.emit('deal', { dealer: D, shown: c0 });
    { const pl = this.players[D]; pl.hand[c0]--; const h = checkHu(pl, c0, 'self'); pl.hand[c0]++;
      if (h && h.hu >= this.minHu) { if (await this.io.askHu(D, h, c0)) return this.win(D, h, 'self', D); pl.passedHu = h.hu; } }
    for (let k = 0; k < N; k++) if (await this.settle((D + k) % N) === 'huang') return this.huang();
    const dp = this.players[D];
    if (this.dealerDoubleTiDraw && quads(dp) >= 2 && this.deck.length) { dp.hand[this.deck.pop()]++; await this.emit('buzhang', { p: D }); if (await this.settle(D) === 'huang') return this.huang(); }
    let turn = total(dp) > target(dp, this.deal) ? { type: 'discard', p: D } : { type: 'draw', p: (D + 1) % N };
    for (;;) {
      let r; const p = turn.p, pl = this.players[p];
      if (turn.type === 'draw') {
        if (!this.deck.length) return this.huang();
        const c = this.deck.pop(); this.cur = { p, c, src: 'flip' };
        await this.emit('flip', { p, c }); r = await this.react(p, c, 'flip');
      } else {
        const opts = discardable(pl);
        // 死手: must discard but has nothing to discard; cannot win or claim for the rest of the round
        if (!opts.length) { if (!pl.dead) { pl.dead = true; await this.emit('dead', { p }); } turn = { type: 'draw', p: (p + 1) % N }; continue; }
        const t = await this.io.askDiscard(p, opts); pl.hand[t]--; this.cur = { p, c: t, src: 'discard' };
        await this.emit('discard', { p, c: t }); r = await this.react(p, t, 'discard');
      }
      if (r.win) return r.win;
      if (r.huang) return this.huang();
      turn = r;
    }
  }
}
if (typeof module !== 'undefined') module.exports = { Game, AI, MODES, checkHu, chiPlans, arrange, discardable, total, target, handSize, shownHu, cname, red, big, HU };
