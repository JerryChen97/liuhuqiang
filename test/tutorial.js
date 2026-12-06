// 新手教程的内容检查（不开浏览器）：课程数据格式；场景里每种牌不超过 4 张；牌例的胡息数、门子种类、张数；
// 每条规则断言（tutorial.js 的 FACTS）的出处：README 里要有原文，引擎里的行为用引擎跑一遍。
// 预期值都在这里写死（独立于 tutorial.js 和引擎），胡息另用 test/hucheck.js 里独立写的暴力判胡核对。
// Usage: node test/tutorial.js            Exits 1 on any failure.
//        node test/tutorial.js --table    打印“规则断言和出处”表（写 PR 描述用）
const fs = require('fs'), path = require('path');
const E = require('../engine.js');
const { specHu, COMBOS } = require('./hucheck.js');
const TU = require('../tutorial.js');
const README = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');

const SN = '一二三四五六七八九十', BN = '壹贰叁肆伍陆柒捌玖拾';          // 这里自己写一份，不用引擎的
const tl = (s) => Array.from(s.replace(/[\s|]/g, '')).map((ch) => (SN.indexOf(ch) >= 0 ? SN.indexOf(ch) : BN.indexOf(ch) >= 0 ? 10 + BN.indexOf(ch) : NaN));
const nm = (t) => (t < 10 ? SN[t] : BN[t - 10]);
const big = (t) => (t >= 10 ? 1 : 0), num = (t) => t % 10;
let bad = 0;
let quiet = false;
const fail = (where, what) => { bad++; if (!quiet) console.log('FAIL', where + ':', what); };
const eq = (where, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) fail(where, 'got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want)); };
const hand0 = (s) => { const h = Array(20).fill(0); tl(s).forEach((t) => h[t]++); return h; };
const pl0 = (s, melds) => ({ hand: hand0(s), melds: melds || [] });
const sortedStr = (cards) => cards.slice().sort((a, b) => a - b).map(nm).join('');

// 写死的预期 ------------------------------------------------------------------------------------
const MODES_WANT = { qidong: { n: 4, deal: 14, minHu: 6, huDiscard: true, xing: true, mingPao: true }, lengjiang: { n: 3, deal: 20, minHu: 15, huDiscard: true, xing: false, mingPao: false } };
const HU_WANT = { ti: [9, 12], pao: [6, 9], wei: [3, 6], peng: [1, 3], kan: [3, 6] };
// 牌例：手里 14 张 + 最后一张，用 flip（别人翻出的牌）时的胡息和分组（kind:牌:胡息，按字符串排序）
const WINS_WANT = {
  A: { hu: 6, groups: ['jiao:九九玖:0', 'seq:一二三:3', 'seq:三四五:0', 'seq:二七十:3', 'seq:六七八:0'] },
  B: { hu: 3, groups: ['jiao:十十拾:0', 'seq:一二三:3', 'seq:四五六:0', 'seq:陆柒捌:0', 'seq:七八九:0'] },
  D: { hu: 9, groups: ['jiao:八八捌:0', 'seq:壹贰叁:6', 'seq:二七十:3', 'seq:四五六:0', 'seq:肆伍陆:0'] }
};
// 门子的种类和胡息（教程里 3 张一组的牌）
function classify(cards) {
  const s = cards.slice().sort((a, b) => a - b), same = s.every((t) => big(t) === big(s[0]));
  if (s[0] === s[1] && s[1] === s[2]) return { kind: 'kan', hu: big(s[0]) ? 6 : 3 };
  if (same && num(s[1]) === num(s[0]) + 1 && num(s[2]) === num(s[1]) + 1) return { kind: 'seq', hu: num(s[0]) === 0 ? (big(s[0]) ? 6 : 3) : 0 };
  if (same && num(s[0]) === 1 && num(s[1]) === 6 && num(s[2]) === 9) return { kind: 'seq', hu: big(s[0]) ? 6 : 3 };
  if (!same && num(s[0]) === num(s[1]) && num(s[1]) === num(s[2])) return { kind: 'jiao', hu: 0 };
  return null;
}
const comboOf = (cards) => COMBOS.find((x) => x.g.join() === cards.slice().sort((a, b) => a - b).join());

// 检查函数（FACTS 里 engine 字段指向这里的名字）-------------------------------------------------
async function playOne(io, opts) { const g = new E.Game(io, opts); return g; }
const noop = { askHu: async () => false, askPeng: async () => false, askChi: async () => null, askDiscard: async (p, o) => o[0] };
async function tryHu(handStr, c, mode) {          // 用引擎自己的 tryHu：不够起胡线时不会问胡
  const asked = []; const g = new E.Game(Object.assign({}, noop, { askHu: async (p, h) => { asked.push(h.hu); return true; } }), { mode: mode || 'qidong' });
  g.deck = [0, 0, 0, 0, 0]; const p = g.players[0]; p.hand = hand0(handStr); p.melds = []; p.passedHu = 0; p.dead = false;
  const r = await g.tryHu(0, tl(c)[0], 'flip', 1);
  return { asked, won: !!(r && r.win), hu: r && r.win ? r.win.h.hu : null };
}
const CHECKS = {
  async deck80() {
    let snap = null; const STOP = new Error('stop');
    const g = new E.Game(Object.assign({}, noop, { event: async (type) => { if (type === 'deal') { snap = g.players.map((p) => p.hand.slice()).concat([g.deck.reduce((h, t) => { h[t]++; return h; }, Array(20).fill(0))]); throw STOP; } } }), { mode: 'qidong' });
    try { await g.playRound(); } catch (e) { if (e !== STOP) throw e; }
    const sum = Array(20).fill(0); snap.forEach((h) => h.forEach((v, t) => { sum[t] += v; }));
    eq('deck80', sum, Array(20).fill(4)); eq('deck80 total', sum.reduce((a, b) => a + b, 0), 80);
  },
  red() { eq('red', [...Array(20).keys()].filter((t) => E.red(t)), [1, 6, 9, 11, 16, 19]); },
  groups3() {            // 每手牌例都是 5 个 3 张的门子
    for (const id of Object.keys(WINS_WANT)) { const r = E.checkHu(pl0(TU.WINS[id].hand), tl(TU.WINS[id].c)[0], 'flip'); eq('groups3 ' + id, r.groups.map((g) => g.cards.length), [3, 3, 3, 3, 3]); }
  },
  seq() {
    for (const g of ['三四五', '陆柒捌', '一二三', '壹贰叁', '八九十']) eq('seq ' + g, comboOf(tl(g)) && comboOf(tl(g)).hu, { 一二三: 3, 壹贰叁: 6 }[g] || 0);
    for (const g of ['三四伍', '九十壹', '三五七']) eq('not a seq ' + g, !!comboOf(tl(g)), false);       // 大小字不能混成一句话，不连号也不行
  },
  ershi() {
    eq('二七十', comboOf(tl('二七十')).hu, 3); eq('贰柒拾', comboOf(tl('贰柒拾')).hu, 6);
    for (const g of ['二柒拾', '叁柒拾', '捌柒拾', '二七拾']) eq('not a group ' + g, !!comboOf(tl(g)), false);
  },
  jiao() {
    for (const g of ['三三叁', '三叁叁', '九九玖']) { const x = comboOf(tl(g)); eq('jiao ' + g, !!x, true); eq('jiao hu ' + g, x.hu, 0); eq('jiao class ' + g, classify(tl(g)).kind, 'jiao'); }
    eq('三张都一样不是绞牌', !!comboOf(tl('五五五')), false);
  },
  kan() {
    const r = E.checkHu(pl0('五五五 肆伍陆 七八九 十十拾 一二'), tl('三')[0], 'flip');        // 手里三张五：自动成坎
    eq('kan in hand', r && r.groups.filter((g) => g.kind === 'kan').map((g) => g.cards.map(nm).join('') + g.hu), ['五五五3']);
    const r2 = E.checkHu(pl0('伍伍伍 四五六 七八九 十十拾 一二'), tl('三')[0], 'flip');
    eq('kan big', r2 && r2.groups.filter((g) => g.kind === 'kan').map((g) => g.cards.map(nm).join('') + g.hu), ['伍伍伍6']);
    eq('HU.kan', E.HU.kan, [3, 6]);
  },
  kanlock() {
    eq('discardable skips a 坎', E.discardable(pl0('五五五 一')), [0]);
    eq('chi cannot use a locked 坎', E.chiPlans(pl0('三三三 四五'), tl('二')[0]).length, 0);
    eq('chi can use an unlocked 三', E.chiPlans(pl0('三 四五'), tl('二')[0]).length > 0, true);
  },
  async goal() {
    const a = await tryHu(TU.WINS.A.hand, TU.WINS.A.c);                 // 全成牌，6 胡息，起胡 6：问胡，胡了
    eq('goal A asked', a.asked, [6]); eq('goal A won', a.won, true);
    // 全成牌和起胡线的另一半：有一张接不上就不能胡
    eq('goal: one card short', E.checkHu(pl0('一二 二七十 三四五 六七八 九九玖'), tl('四')[0], 'flip'), null);
  },
  win15() {
    for (const id of Object.keys(WINS_WANT)) { const w = TU.WINS[id]; eq('win15 hand ' + id, tl(w.hand).length, 14); const r = E.checkHu(pl0(w.hand), tl(w.c)[0], w.src); eq('win15 ' + id, r.groups.reduce((a, g) => a + g.cards.length, 0), 15); eq('win15 groups ' + id, r.groups.length, 5); }
  },
  hutable() {
    eq('HU', E.HU, HU_WANT);
    for (const id of Object.keys(WINS_WANT)) {
      const w = TU.WINS[id], pl = pl0(w.hand), c = tl(w.c)[0], r = E.checkHu(pl, c, w.src);
      eq('win ' + id + ' hu', r.hu, WINS_WANT[id].hu);
      eq('win ' + id + ' groups', r.groups.map((g) => g.kind + ':' + sortedStr(g.cards) + ':' + g.hu).sort(), WINS_WANT[id].groups.slice().sort());
      for (const src of ['flip', 'discard']) eq('win ' + id + ' spec(' + src + ')', specHu(pl, c, src, true), WINS_WANT[id].hu);      // 独立的暴力判胡
    }
  },
  minhu() {
    for (const k of Object.keys(MODES_WANT)) for (const f of Object.keys(MODES_WANT[k])) eq('MODES.' + k + '.' + f, E.MODES[k][f], MODES_WANT[k][f]);
  },
  async lowhu() {
    const b = await tryHu(TU.WINS.B.hand, TU.WINS.B.c);                 // 全成牌但只有 3 胡息：引擎不会问胡
    eq('lowhu B asked', b.asked, []); eq('lowhu B won', b.won, false);
    eq('lowhu B checkHu', E.checkHu(pl0(TU.WINS.B.hand), tl(TU.WINS.B.c)[0], 'flip').hu, 3);
  },
  hubar() {
    const melds = [{ kind: 'chi', t: -1, cards: [0, 1, 2], hu: 3 }, { kind: 'peng', t: 6, cards: [6, 6, 6], hu: 1 }];
    eq('shownHu: melds + 坎 in hand, not a 一句话 in hand', E.shownHu(pl0('五五五 伍伍伍 一二三', melds)), 13);
  },
  pair() {
    const ti = [{ kind: 'ti', t: 13, cards: [13, 13, 13, 13], hu: 12 }], pao = [{ kind: 'pao', t: 13, cards: [13, 13, 13, 13], hu: 9 }];
    eq('提 + 一对将', (E.checkHu(pl0('一二 四五六 七八九 十十', ti), tl('三')[0], 'flip') || {}).hu, 15);
    eq('跑 + 一对将', (E.checkHu(pl0('一二 四五六 七八九 十十', pao), tl('三')[0], 'flip') || {}).hu, 12);
    eq('提 没有将', E.checkHu(pl0('一二 四五六 七八九 十拾', ti), tl('三')[0], 'flip'), null);
  },
  async deal() {          // 发牌：庄家 15、闲家 14；庄家先打（庄家起手两提、天胡除外）
    const N = 300; let firstDiscardByDealer = 0, other = 0;
    for (let i = 0; i < N; i++) {
      let first = null, sizes = null, D = null, g;
      const sz = (p) => p.hand.reduce((a, b) => a + b, 0);
      g = new E.Game({ askHu: async () => true, askPeng: async () => true, askChi: async (p, c, plans) => E.AI.chi(g.players[p], c, plans), askDiscard: async (p, o) => E.AI.discard(g.players[p], o),
        event: async (type, d) => {
          if (type === 'deal') { D = d.dealer; sizes = g.players.map(sz); }
          if (!first && (type === 'discard' || type === 'flip')) first = { type, p: d.p, quads: g.players[D].melds.filter((m) => m.kind === 'ti' || m.kind === 'pao').length };
        } }, { mode: 'qidong' });
      await g.playRound();
      eq('deal sizes', sizes.map((s, p) => (p === D ? s - 1 : s)), [14, 14, 14, 14]);
      eq('deal dealer extra', sizes[D], 15);
      if (first) { if (first.type === 'discard' && first.p === D) firstDiscardByDealer++; else { other++; if (first.quads < 2) fail('deal', 'first turn was not a discard by the dealer, quads ' + first.quads); } }
    }
    if (firstDiscardByDealer < N / 2) fail('deal', 'dealer discarded first in only ' + firstDiscardByDealer + ' of ' + N);
  },
  autostack() { /* 界面行为，README 原文已核对；界面测试里摆牌 */ },
  async flip() {          // 翻出的牌不进手：没人要时落进翻牌人的弃牌，手牌张数不变，下一个翻牌的是下家
    let drops = 0, g, snap = null, last = null, expect = null;
    const N = 200, sz = (p) => p.hand.reduce((a, b) => a + b, 0);
    g = new E.Game({ askHu: async () => true, askPeng: async () => false, askChi: async () => null, askDiscard: async (p, o) => E.AI.discard(g.players[p], o),
      event: async (type, d) => {
        if (type === 'flip') { if (expect != null && d.p !== expect) fail('flip', 'next flipper ' + d.p + ', want ' + expect); expect = null; snap = g.players.map(sz); last = d; }
        if (type === 'discard') last = null;
        if (type === 'drop' && last && last.p === d.p && last.c === d.c) {
          drops++; eq('flip: hands unchanged', g.players.map(sz), snap);
          eq('flip: card lands on the flipper\'s discards', g.players[d.p].discards[g.players[d.p].discards.length - 1], d.c);
        }
        if (type === 'drop') expect = (d.p + 1) % g.n;
        if (type === 'meld' || type === 'win') expect = null;
      } }, { mode: 'qidong' });
    for (let i = 0; i < N; i++) { expect = null; await g.playRound(); }
    if (drops < 100) fail('flip', 'too few drops seen: ' + drops);
  },
  async claim() {          // 没人要就落进弃牌、轮到下家（同 flip 的检查，覆盖打出的牌）；能胡的先问胡
    let g, expect = null, askedHuFirst = 0;
    g = new E.Game({ askHu: async () => { askedHuFirst++; return false; }, askPeng: async () => false, askChi: async () => null, askDiscard: async (p, o) => E.AI.discard(g.players[p], o),
      event: async (type, d) => {
        if (type === 'flip') { if (expect != null && d.p !== expect) fail('claim', 'next flipper ' + d.p + ', want ' + expect); expect = null; }
        if (type === 'drop') expect = (d.p + 1) % g.n;
        if (type === 'meld' || type === 'win') expect = null;
      } }, { mode: 'qidong' });
    for (let i = 0; i < 200; i++) { expect = null; await g.playRound(); }
    if (!askedHuFirst) fail('claim', 'never asked about 胡');
  },
  async afterclaim() {      // 吃或碰之后，下一步是这个人打出一张牌（无牌可打的死手除外）；轮到打牌时手里正好多一张
    let g, pending = null, seen = 0;
    g = new E.Game({ askHu: async () => false, askPeng: async () => true, askChi: async (p, c, plans) => plans[0], askDiscard: async (p, o) => {
      const pl = g.players[p]; if (E.total(pl) !== E.target(pl, g.deal) + 1) fail('afterclaim', 'hand size at discard: ' + E.total(pl) + ' vs target ' + E.target(pl, g.deal));
      return E.AI.discard(pl, o); },
      event: async (type, d) => {
        if (pending != null && type !== 'meld' && type !== 'buzhang') { if (!((type === 'discard' || type === 'dead') && d.p === pending)) fail('afterclaim', 'after a claim by ' + pending + ' came ' + type + ' by ' + d.p); pending = null; seen++; }
        if (type === 'meld' && (d.kind === 'chi' || d.kind === 'peng')) pending = d.p;
        if (type === 'win' || type === 'huang') pending = null;
      } }, { mode: 'qidong' });
    for (let i = 0; i < 200; i++) { pending = null; await g.playRound(); }
    if (seen < 100) fail('afterclaim', 'too few claims seen: ' + seen);
  }
};

(async () => {
  const printTable = process.argv.includes('--table');
  // 1. 课程数据格式 --------------------------------------------------------------------------------
  const L = TU.LESSONS, TYPES = ['say', 'look', 'tap', 'press', 'recap'], used = {};
  eq('lessons', L.map((l) => l.id), ['tiles', 'goal', 'round']);
  const NUMS = new Set(['80', '20', '10', '4', '5', '3', '6', '0', '13', '14']);       // 文字里允许直接写的数字：80 张、20 种、每种 4 张、一手 5 个门子、胡息 0/3/6、常见麻将 13/14 张；其余数字走 {…} 从引擎取
  for (const l of L) {
    if (!l.title || !l.blurb || !Array.isArray(l.steps) || l.steps.length < 3) fail('lesson ' + l.id, 'title/blurb/steps');
    eq('lesson ' + l.id + ' ends with a recap', l.steps[l.steps.length - 1].type, 'recap');
    l.steps.forEach((s, si) => {
      const where = l.id + '#' + (si + 1);
      if (TYPES.indexOf(s.type) < 0) fail(where, 'type ' + s.type);
      if (!s.title || s.title.length > 14) fail(where, 'title missing or longer than 14');
      if (!Array.isArray(s.text) || !s.text.length || s.text.some((p) => typeof p !== 'string' || !p)) fail(where, 'text');
      if (!Array.isArray(s.facts)) fail(where, 'facts must be an array (use [] when no rule is stated)');
      (s.facts || []).forEach((f) => { if (!TU.FACTS[f]) fail(where, 'unknown fact ' + f); used[f] = (used[f] || []).concat([l.id + '#' + (si + 1)]); });
      const raw = s.text.join(''), shown = TU.fmt(raw);
      if (/[<>]/.test(raw)) fail(where, 'markup in text');
      if (/\{|\}/.test(shown)) fail(where, 'unresolved {…} in ' + shown);
      for (const d of raw.replace(/\{[^}]*\}/g, '').match(/\d+/g) || []) if (!NUMS.has(d)) fail(where, 'raw number ' + d + ' in text: use a {…} token or add it to the whitelist with a reason');
      if (shown.length > 150) fail(where, 'text too long for the phone card: ' + shown.length);
      // 场景：牌能认出来，每种牌不超过 4 张
      const cnt = Array(20).fill(0), add = (cs) => tl(cs).forEach((t) => { if (Number.isNaN(t)) fail(where, 'unknown tile in ' + cs); else cnt[t]++; });
      (s.scene || []).forEach((sc) => {
        if (sc.rows) sc.rows.forEach((r) => add(r.tiles));
        if (sc.groups || sc.melds) (sc.groups || sc.melds).forEach((g) => {
          add(g.cards); const t = tl(g.cards), c = classify(t);
          if (!c) return fail(where, g.cards + ' is not a 门子');
          if (g.kind !== c.kind && !(g.kind === 'peng' && c.kind === 'kan')) fail(where, g.cards + ' is ' + c.kind + ', data says ' + g.kind);
          if (g.hu != null && g.kind !== 'peng' && g.hu !== c.hu) fail(where, g.cards + ' 胡息 ' + c.hu + ', data says ' + g.hu);
          if (g.kind === 'peng') eq(where + ' 碰 胡息', g.hu, HU_WANT.peng[big(t[0])]);
          if (g.kind !== 'peng') { const x = comboOf(t); if (c.kind !== 'kan' && (!x || x.hu !== c.hu)) fail(where, g.cards + ' disagrees with the independent combo table'); }
        });
        if (sc.partial) add(sc.partial);
        if (sc.win) { const w = TU.WINS[sc.win]; add(w.hand); add(w.c); }
        if (sc.center) add(sc.center);
        if (sc.fan) add(sc.fan);
      });
      cnt.forEach((v, t) => { if (v > 4) fail(where, nm(t) + ' appears ' + v + ' times in one scene'); });
      if (s.type === 'tap') { if (!s.scene.some((x) => x.fan && x.target)) fail(where, 'tap step without a target'); if (!s.hint) fail(where, 'tap step without a hint'); }
      if (s.type === 'press') { eq(where + ' answer', s.answer, 'hu'); ['chi', 'peng', 'pass'].forEach((k) => { if (!s.wrong || !s.wrong[k]) fail(where, 'no hint for the wrong button ' + k); }); }
    });
  }
  // 2. 规则断言的出处 -----------------------------------------------------------------------------
  for (const id of Object.keys(TU.FACTS)) {
    const f = TU.FACTS[id];
    if (!f.text) fail('fact ' + id, 'no text');
    if (!(f.readme || f.engine || f.ledger || f.ui || f.common)) fail('fact ' + id, 'no source');
    if (f.readme && README.indexOf(f.readme) < 0) fail('fact ' + id, 'README no longer contains: ' + f.readme);
    if (f.engine && !CHECKS[f.engine]) fail('fact ' + id, 'no engine check named ' + f.engine);
    if (!used[id]) fail('fact ' + id, 'not used by any step');
  }
  for (const name of [...new Set(Object.values(TU.FACTS).map((f) => f.engine).filter(Boolean))]) { try { await CHECKS[name](); } catch (e) { fail('check ' + name, e && e.stack || e); } }
  // 3. 例题：答案是对的，别的选项是错的 --------------------------------------------------------------
  { const s = L[0].steps[5], fanS = s.scene.find((x) => x.fan).fan, cands = tl(fanS), partial = tl(s.scene.find((x) => x.partial).partial);
    const ok = cands.filter((t) => !!comboOf(partial.concat([t])));
    eq('L1 exercise: exactly one tile completes 柒拾', ok.map(nm), ['贰']); eq('L1 exercise target', s.scene.find((x) => x.fan).target, '贰');
    eq('L1 exercise: a hint for every wrong tile', Object.keys(s.wrong).sort(), cands.filter((t) => ok.indexOf(t) < 0).map(nm).sort()); }
  { const s = L[1].steps[5], sc = s.scene, w = TU.WINS.A;
    eq('L2 press: hand is WINS.A', sc.find((x) => x.fan).fan, w.hand); eq('L2 press: card is WINS.A.c', sc.find((x) => x.center).center, w.c);
    const pl = pl0(w.hand), c = tl(w.c)[0];
    eq('L2 press: 胡 is available', (E.checkHu(pl, c, 'flip') || {}).hu >= 6, true);
    eq('L2 press: 碰 is not (only one 三 in hand)', pl.hand[c], 1); eq('L2 press: 吃 would be possible', E.chiPlans(pl, c).length > 0, true); }
  { const s = L[2].steps[3], sc = s.scene, f = sc.find((x) => x.fan), hand = tl(f.fan), meld = tl(sc.find((x) => x.melds).melds[0].cards);
    eq('L3 discard: 12 in hand + 3 melded = deal + 1', hand.length + meld.length, MODES_WANT.qidong.deal + 1);
    eq('L3 discard: one 拾 in hand', hand.filter((t) => nm(t) === f.target).length, 1);
    const stacks = f.fan.split('|').map(tl); eq('L3 discard: first three stacks are 门子', stacks.slice(0, 3).map((g) => !!classify(g)), [true, true, true]);
    eq('L3 discard: 壹贰 + 叁 would be a 门子', !!comboOf(tl('壹贰叁')), true);
    const without = hand.filter((t) => nm(t) !== f.target), tg = tl(f.target)[0];
    eq('L3 discard: 拾 fits no 门子 with the rest', COMBOS.filter((x) => x.g.indexOf(tg) >= 0).filter((x) => { const h = hand0(f.fan); return x.g.every((t) => h[t] > 0); }).length, 0);
    eq('L3 discard: rest', without.length, 11); }
  // 4. 检查本身是活的：改掉预期的一个数，检查就该报错 ---------------------------------------------------
  { const save = E.MODES.qidong.minHu; E.MODES.qidong.minHu = 7; const before = bad; quiet = true; try { CHECKS.minhu(); } catch (e) { /* */ } quiet = false; const caught = bad > before; bad = before; E.MODES.qidong.minHu = save;
    if (!caught) fail('meta', 'changing MODES.qidong.minHu was not caught'); }
  { const save = E.HU.kan[1]; E.HU.kan[1] = 5; const before = bad; quiet = true; CHECKS.hutable(); quiet = false; const caught = bad > before; bad = before; E.HU.kan[1] = save;
    if (!caught) fail('meta', 'changing HU.kan was not caught'); }
  if (printTable) {
    console.log('| 断言 | 出处 | 用在 |\n|---|---|---|');
    for (const id of Object.keys(TU.FACTS)) {
      const f = TU.FACTS[id], src = [];
      if (f.readme) src.push('README：“' + f.readme + '”');
      if (f.engine) src.push('引擎行为（test/tutorial.js 检查 ' + f.engine + '）');
      if (f.ledger) src.push('台账 ' + f.ledger);
      if (f.ui) src.push('界面：' + f.ui);
      if (f.common) src.push('常识（常见麻将，不是本游戏的规则）');
      console.log('| ' + f.text + ' | ' + src.join('；') + ' | ' + (used[id] || []).join('，') + ' |');
    }
    return;
  }
  console.log({ lessons: L.map((l) => l.id + ':' + l.steps.length), facts: Object.keys(TU.FACTS).length, engineChecks: [...new Set(Object.values(TU.FACTS).map((f) => f.engine).filter(Boolean))].length, failures: bad });
  if (bad) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
