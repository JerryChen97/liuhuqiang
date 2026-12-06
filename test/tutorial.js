// 新手教程的内容检查（不开浏览器）：课程数据格式；场景里每种牌不超过 4 张；牌例的胡息数、门子种类、张数；
// 每条规则断言（tutorial.js 的 FACTS）的出处：README 里要有原文，引擎里的行为用引擎跑一遍。
// 预期值都在这里写死（独立于 tutorial.js 和引擎），胡息另用 test/hucheck.js 里独立写的暴力判胡核对。
// 三个练习步的正确答案都由引擎现算（不是只读课程数据里写的值）；文字说“全部成了门子”“N 个门子”时，场景里的牌必须真是那样；
// 文字里直接写的数字，必须是这一步用到的某条规则断言列出的数。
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
// 规则台账（SPM/RULES_LEDGER.md，不在仓库里）的状态，2026-12-06 抄的。第二层的课讲到“不是已裁定”的规则，小结里必须有免责句。
const LEDGER_STATUS = { 'RL-01': '出处未核对', 'RL-02': '出处未核对', 'RL-03': '出处未核对', 'RL-04': '出处未核对', 'RL-05': '出处未核对', 'RL-06': '待补出处', 'RL-07': '出处未核对', 'RL-08': '出处未核对', 'RL-09': '待补出处', 'RL-10': '出处未核对',
  'RL-11': '已裁定', 'RL-12': '已裁定', 'RL-13': '已裁定', 'RL-14': '开关', 'RL-15': '出处未核对', 'RL-16': '出处未核对', 'RL-17': '占位', 'RL-18': '缺失', 'RL-19': '缺失', 'RL-20': '缺失', 'RL-21': '出处未核对', 'RL-22': '占位', 'RL-23': '占位' };
const sortedStr = (cards) => cards.slice().sort((a, b) => a - b).map(nm).join('');

// 写死的预期 ------------------------------------------------------------------------------------
const MODES_WANT = { qidong: { n: 4, deal: 14, minHu: 6, huDiscard: true, xing: true, mingPao: true }, lengjiang: { n: 3, deal: 20, minHu: 15, huDiscard: true, xing: false, mingPao: false } };
const HU_WANT = { ti: [9, 12], pao: [6, 9], wei: [3, 6], peng: [1, 3], kan: [3, 6] };
// 第 4 课（简报里的调研表，没有逐页核对）：表和免责小字在测试里写死一份；课里的表和小字必须和它一样
const NET_NOTE_WANT = '据网上几个平台和文章的规则页整理，没有和当地的打法核对；同一个玩法各家写的也常对不上。';
const RESEARCH_HEAD_WANT = ['玩法', '人数·张数', '起胡线', '能不能胡别人打出的牌'];
const RESEARCH_WANT = [
  ['祁东 / 衡阳六胡抢', '4 人·14 张', '6 胡', '能'], ['衡阳十胡卡', '3 人·20 张', '10 胡', '能'], ['郴州字牌', '3 人·20 张', '9 胡（另有页面写 6 胡）', '能'],
  ['邵阳字牌', '3 人·20 张', '10 胡', '不能'], ['常德跑胡子、怀化红拐弯', '3 人·20 张', '15 胡', '不能'], ['长沙跑胡子', '3 人·20 张', '15 胡', '不能'],
  ['永州扯胡子', '3 人·20 张，另加 2 张王牌', '15 胡', '不能（手里有王只能自摸）'], ['娄底放炮罚', '3 人·20 张', '15 胡', '能，而且必须胡'], ['湘乡告胡子', '3 人·20 张', '15 胡', '能，而且必须胡']
];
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
const handOf = (ts) => { const h = Array(20).fill(0); ts.forEach((t) => h[t]++); return h; };
// 三张牌是不是引擎认的完整门子：手里两张加翻出的一张，引擎判得成牌
const whole = (cards) => cards.length === 3 && !!E.checkHu({ hand: handOf(cards.slice(0, 2)), melds: [] }, cards[2], 'flip');
// 场景里“一手牌”的各组是不是完整门子：fan 的每一摞、groups 的每一组、win 牌例由引擎分出的每一组；没有这样的场景返回 null
function sceneUnits(s) {
  for (const sc of s.scene || []) {
    if (sc.fan) return sc.fan.split('|').map((g) => whole(tl(g)));
    if (sc.groups) return sc.groups.map((g) => whole(tl(g.cards)));
    if (sc.win) { const w = TU.WINS[sc.win], r = E.checkHu(pl0(w.hand), tl(w.c)[0], w.src); return r ? r.groups.map((g) => g.cards.length === 3) : [false]; }
  }
  return null;
}
// 文字里关于门子的说法：“全部成了门子”“都成了门子”，和“N 个门子”（N 写阿拉伯数字或汉字）
const claimsOf = (shown) => ({ all: /(都|全部|全)(凑)?成了?门子/.test(shown), counts: Array.from(shown.matchAll(/(\d+|[一二三四五六七八九十])\s*个门子/g)).map((m) => (/\d/.test(m[1]) ? +m[1] : SN.indexOf(m[1]) + 1)) });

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

// 第二层用到的引擎检查 ---------------------------------------------------------------------------
// 每个玩法：一手刚好在起胡线上胡的牌，一手差一点的牌（手里 14 / 20 张，加上最后那张）。冷江的两手：20 张里 壹壹壹 贰贰贰 三三三 三个坎 = 6 + 6 + 3 = 15 胡息，
// 把 三三三 换成 五六七 就只有 12 胡息。
const LJ_HAND = '壹壹壹 贰贰贰 三三三 四五六 七八九 肆伍陆 柒捌', LJ_LOW = '壹壹壹 贰贰贰 五六七 四五六 七八九 肆伍陆 柒捌', LJ_C = '玖';
const TABLE = {
  qidong: { win: TU.WINS.A.hand, c: TU.WINS.A.c, hu: 6, low: TU.WINS.B.hand, lowC: TU.WINS.B.c, lowHu: 3 },
  lengjiang: { win: LJ_HAND, c: LJ_C, hu: 15, low: LJ_LOW, lowC: LJ_C, lowHu: 12 }
};
const FILLER = { qidong: '一三五七九 贰肆陆捌拾 壹叁伍柒', lengjiang: '一三五七九 二四六八十 壹叁伍柒玖 贰肆陆捌拾' };      // 谁也胡不了的散牌（14 / 20 张）
const mkSeat = (g, i, hand, melds) => { const p = g.players[i]; p.hand = hand0(hand); p.melds = melds || []; p.discards = []; p.noChi = new Set(); p.noPeng = new Set(); p.passedHu = 0; p.dead = false; p.mingpao = false; return p; };
const fillSeats = (g, mode, except) => g.players.forEach((_, i) => { if (!except || except.indexOf(i) < 0) mkSeat(g, i, FILLER[mode]); });
Object.assign(CHECKS, {
  async modeshape() {          // 每个玩法的人数、每人几张（庄家多一张）、起胡线：引擎真是这样做的
    for (const mode of Object.keys(MODES_WANT)) {
      const W = MODES_WANT[mode], T0 = TABLE[mode], c = tl(T0.c)[0];
      let snap = null, D = null; const STOP = new Error('stop');
      const g = new E.Game(Object.assign({}, noop, { event: async (type, d) => { if (type === 'deal') { D = d.dealer; snap = g.players.map((p) => p.hand.reduce((a, b) => a + b, 0)); throw STOP; } } }), { mode });
      try { await g.playRound(); } catch (e) { if (e !== STOP) throw e; }
      eq('modeshape ' + mode + ': seats', g.players.length, W.n);
      eq('modeshape ' + mode + ': every hand at the deal (the dealer holds one more)', snap.map((v, p) => (p === D ? v - 1 : v)), Array(W.n).fill(W.deal));
      eq('modeshape ' + mode + ': the dealer\'s hand', snap[D], W.deal + 1);
      // 起胡线：刚好在线上的牌，引擎会问胡；差一点的，不问
      eq('modeshape ' + mode + ': the test hands are worth ' + T0.hu + ' and ' + T0.lowHu, [E.checkHu(pl0(T0.win), c, 'flip').hu, specHu(pl0(T0.win), c, 'flip', true), E.checkHu(pl0(T0.low), tl(T0.lowC)[0], 'flip').hu, specHu(pl0(T0.low), tl(T0.lowC)[0], 'flip', true)], [T0.hu, T0.hu, T0.lowHu, T0.lowHu]);
      eq('modeshape ' + mode + ': the hand at the line is the line', T0.hu, W.minHu);
      const hi = await tryHu(T0.win, T0.c, mode), lo = await tryHu(T0.low, T0.lowC, mode);
      eq('modeshape ' + mode + ': at the line the engine asks and the hand wins', [hi.asked, hi.won], [[T0.hu], true]);
      eq('modeshape ' + mode + ': under the line the engine does not ask', [lo.asked, lo.won], [[], false]);
    }
  },
  async fangpao() {          // 放炮：别人打出的牌，开关开着就问能胡的人，关着就不问；牌墩翻出的牌，开着关着都问
    for (const mode of Object.keys(TABLE)) {
      const T0 = TABLE[mode], c = tl(T0.c)[0];
      eq('fangpao ' + mode + ': the filler hands cannot win on the test card', [E.checkHu(pl0(FILLER[mode]), c, 'flip'), E.checkHu(pl0(FILLER[mode]), c, 'discard')], [null, null]);
      for (const on of [true, false]) for (const src of ['discard', 'flip']) {
        const asked = [], g = new E.Game(Object.assign({}, noop, { askHu: async (p) => { asked.push(p); return false; } }), { mode, huDiscard: on });
        fillSeats(g, mode, [1]); mkSeat(g, 1, T0.win);
        await g.react(0, c, src);
        eq('fangpao ' + mode + ' switch ' + (on ? 'on' : 'off') + ', card from the ' + src + ': who is asked about 胡', asked, src === 'discard' && !on ? [] : [1]);
      }
    }
  },
  async xing() {          // 翻醒：胡牌之后翻牌墩顶上的一张；胡牌的这手牌里和它一样的牌有几张就是几醒；不翻醒的玩法不翻
    const run = async (mode, opts, top) => {
      const T0 = TABLE[mode], g = new E.Game(noop, Object.assign({ mode }, opts || {})), c = tl(T0.c)[0];
      fillSeats(g, mode, [1]); mkSeat(g, 1, T0.win); g.deck = [0, 0, top];
      const h = E.checkHu(g.players[1], c, 'flip');
      return { res: await g.win(1, h, 'flip', 0), g, h };
    };
    // 祁东的牌例：一二 二七十 三四五 六七八 九九玖 加翻出的 三，一共 15 张：二 2 张、三 2 张、九 2 张、玖 1 张、十 1 张，壹 拾 没有
    for (const [top, want] of [['二', 2], ['三', 2], ['九', 2], ['玖', 1], ['十', 1], ['壹', 0], ['拾', 0]]) {
      const { res, g, h } = await run('qidong', {}, tl(top)[0]);
      eq('xing: flipped ' + top, [res.xing && nm(res.xing.card), res.xing && res.xing.count, res.xing && res.xing.fromDeck], [top, want, true]);
      eq('xing: the amount paid per person is the 胡息 plus 醒数 times what one 醒 is worth (' + top + ')', res.unit, h.hu + want * g.xingBonus);
    }
    { // 桌上亮出的牌也算：碰着的 柒柒柒，翻出的醒牌是 柒，一共 3 醒（手里没有柒）
      const g = new E.Game(noop, { mode: 'qidong' }); fillSeats(g, 'qidong', [1]);
      mkSeat(g, 1, '一二 四五六 七八九 十十拾', [{ kind: 'peng', t: tl('柒')[0], cards: tl('柒柒柒'), hu: E.HU.peng[1] }]); g.deck = [0, 0, tl('柒')[0]];
      const h = E.checkHu(g.players[1], tl('三')[0], 'flip'), r = await g.win(1, h, 'flip', 0);
      eq('xing: cards shown on the table count (碰 柒柒柒, the 醒牌 is 柒: 3 醒)', [r.xing.count, r.unit], [3, h.hu + 3 * g.xingBonus]); }
    const lj = await run('lengjiang', {}, tl('二')[0]); eq('xing: 冷江 flips nothing and pays the 胡息 alone', [lj.res.xing, lj.res.unit], [null, 15]);
    const lj2 = await run('lengjiang', { xing: true }, tl('三')[0]); eq('xing: it is a switch (冷江 with it on flips; its 三三三 gives 3 醒)', [lj2.res.xing && lj2.res.xing.count], [3]);
    eq('xing: what one 醒 is worth is still the placeholder the README names', new E.Game(noop, {}).xingBonus, 1);
  },
  async mingpao() {          // 打明跑：打出别人已经偎了的那张牌之后，本局不能再吃、碰，仍可以胡，也仍会被强制偎、跑、提
    for (const mode of Object.keys(TABLE)) for (const [opts, flagged] of [[{}, MODES_WANT[mode].mingPao], [{ mingPao: true }, true], [{ mingPao: false }, false]]) {
      const N = MODES_WANT[mode].n, last = N - 1, T0 = TABLE[mode], d = tl('十')[0], e = tl('五')[0], f = tl('四')[0];
      const tag = 'mingpao ' + mode + ' ' + JSON.stringify(opts) + ': ', rec = { hu: [], peng: [], chi: [] };
      const g = new E.Game(Object.assign({}, noop, { askHu: async (p) => { rec.hu.push(p); return false; }, askPeng: async (p) => { rec.peng.push(p); return false; }, askChi: async (p) => { rec.chi.push(p); return null; } }), Object.assign({ mode }, opts));
      const setHand = (i, str) => { g.players[i].hand = hand0(str); };
      const clear = () => { rec.hu.length = 0; rec.peng.length = 0; rec.chi.length = 0; };
      fillSeats(g, mode);
      // 座 1 偎着一张 十，座 0 打出第四张
      mkSeat(g, 1, FILLER[mode], [{ kind: 'wei', t: d, cards: [d, d, d], hu: E.HU.wei[0] }]);
      await g.react(0, d, 'discard');
      eq(tag + 'the discarder is barred (flag), and the 偎 became a 跑', [g.players[0].mingpao, g.players[1].melds[0].kind], [flagged, 'pao']);
      // 吃、碰：座 0 手里有一对 五，座 last 打出 五：开关开着，座 0 不会被问碰；关着就会
      clear(); setHand(0, '五五 一三七九 二四六八十 贰肆陆捌拾 壹叁伍柒'); await g.react(last, e, 'discard');
      eq(tag + 'asked about 碰 after a pair of 五 is discarded', rec.peng.indexOf(0) >= 0, !flagged);
      clear(); setHand(0, '二三 五七九 一六八十 贰肆陆捌拾 壹叁伍柒'); await g.react(last, f, 'discard');
      eq(tag + 'asked about 吃 (二三 + 四)', rec.chi.indexOf(0) >= 0, !flagged);
      // 仍可以胡
      clear(); setHand(0, T0.win); await g.react(last, tl(T0.c)[0], 'discard');
      eq(tag + 'still asked about 胡', rec.hu.indexOf(0) >= 0, true);
      // 仍会被强制偎：自己翻出的牌和手里一对一样的，不问就偎
      clear(); setHand(0, '五五 一三七九 二四六八十 贰肆陆捌拾 壹叁伍柒'); g.players[0].melds = [];
      await g.react(0, e, 'flip');
      eq(tag + 'still forced to 偎 on its own flip, without being asked', [g.players[0].melds.map((m) => m.kind).join(), rec.peng.indexOf(0) >= 0], ['wei', false]);
    }
  }
});

Object.assign(CHECKS, {
  async score() {          // 算分：几胡几分；翻出的牌胡牌，其余各家各付一份；放炮由放炮者一人付（人数−1）份
    for (const mode of Object.keys(TABLE)) {
      const T0 = TABLE[mode], N = MODES_WANT[mode].n, c = tl(T0.c)[0];
      for (const [src, from] of [['flip', 0], ['discard', N - 1]]) {
        const g = new E.Game(noop, { mode, xing: false }); fillSeats(g, mode, [1]); mkSeat(g, 1, T0.win);
        const res = await g.win(1, E.checkHu(g.players[1], c, src), src, from), want = Array(N).fill(0);
        if (src === 'flip') { for (let i = 0; i < N; i++) if (i !== 1) { want[i] = -T0.hu; want[1] += T0.hu; } } else { want[from] = -(N - 1) * T0.hu; want[1] = (N - 1) * T0.hu; }
        eq('score ' + mode + ' ' + src + ': who pays what (the 胡息 is ' + T0.hu + ', so a share is ' + T0.hu + ' points)', res.pays, want);
        eq('score ' + mode + ' ' + src + ': the running scores', g.players.map((p) => p.score), want);
      }
    }
  },
  async sharedrules() {          // 冷江和祁东用同一套：偎、提、跑自动（不问），碰、吃可选（要问）
    for (const mode of Object.keys(TABLE)) {
      const e = tl('五')[0], tag = 'sharedrules ' + mode + ': ';
      const mk = () => { const rec = { peng: [], chi: [] }; const g = new E.Game(Object.assign({}, noop, { askPeng: async (p) => { rec.peng.push(p); return false; }, askChi: async (p) => { rec.chi.push(p); return null; } }), { mode }); fillSeats(g, mode); return { g, rec }; };
      const kinds = (g, i) => g.players[i].melds.map((m) => m.kind + m.cards.length);
      { const { g, rec } = mk(); g.players[0].hand = hand0('五五 一三七九 二四六八十 贰肆陆捌拾 壹叁伍柒'); await g.react(0, e, 'flip');
        eq(tag + 'own flip onto a pair: 偎 (three cards on the table), nobody asked', [kinds(g, 0), rec.peng, rec.chi], [['wei3'], [], []]); }
      { const { g, rec } = mk(); g.players[0].hand = hand0('五五五 一三七九 二四六八十 贰肆陆捌拾 壹叁伍柒'); await g.react(0, e, 'flip');
        eq(tag + 'own flip with three in hand: 提 (four cards), nobody asked', [kinds(g, 0), rec.peng, rec.chi], [['ti4'], [], []]); }
      { const { g, rec } = mk(); g.players[1].hand = hand0('五五五 一三七九 二四六八十 贰肆陆捌拾 壹叁伍柒'); await g.react(0, e, 'discard');
        eq(tag + 'a discard with three of it in hand: 跑 (four cards), nobody asked', [kinds(g, 1), rec.peng, rec.chi], [['pao4'], [], []]); }
      { const { g, rec } = mk(); g.players[1].hand = hand0('五五 一三七九 二四六八十 贰肆陆捌拾 壹叁伍柒'); await g.react(0, e, 'discard');
        eq(tag + 'a discard with a pair in hand: 碰 is asked (optional); declined, nothing is taken', [rec.peng, kinds(g, 1)], [[1], []]); }
      { const { g, rec } = mk(); g.players[1].hand = hand0('三四 一七九 二六八十 贰肆陆捌拾 壹叁伍柒'); await g.react(0, e, 'discard');
        eq(tag + 'a discard that the next seat can 吃: 吃 is asked (optional); declined, nothing is taken', [rec.chi, kinds(g, 1)], [[1], []]); }
    }
    eq('sharedrules: one 胡息 table for every rule set', E.HU, HU_WANT);
  }
});

(async () => {
  const printTable = process.argv.includes('--table');
  // 1. 课程数据格式 --------------------------------------------------------------------------------
  const L = TU.LESSONS, TYPES = ['say', 'look', 'tap', 'press', 'recap'], used = {};
  eq('lessons', L.map((l) => l.id), ['tiles', 'goal', 'round']);
  // 文字里允许直接写的数字，按规则断言列：这一步用到的断言里有一条列了这个数才行（80 张、20 种、每种 4 张；一手 5 个门子；胡息 0/3/6；常见麻将 13/14 张）。
  // 其余数字走 {…} 从引擎取。例：第 2 课小结把“大字 6”写成“4”，这一步的断言只列了 3、6、0，就红。
  const FACT_NUMS = { deck80: ['80', '20', '10', '4'], win15: ['5'], hutable: ['3', '6', '0'], mj13: ['13', '14'] };
  for (const l of L.concat(TU.LESSONS2)) {
    if (!l.title || !l.blurb || !Array.isArray(l.steps) || l.steps.length < 3) fail('lesson ' + l.id, 'title/blurb/steps');
    if (l.layer === 2 && l.steps.length > 6) fail('lesson ' + l.id, 'a layer-2 lesson has at most 6 steps, this one has ' + l.steps.length);
    eq('lesson ' + l.id + ' ends with a recap', l.steps[l.steps.length - 1].type, 'recap');
    // 用到调研档（网上规则页，没有核对）的课：每一页页首、小结页尾都有那行小字（页面怎么摆在 test/ui-tutorial.js 里查），课里存的就是简报里那句
    if (l.steps.some((st) => (st.facts || []).some((f) => TU.FACTS[f] && TU.FACTS[f].research)) && l.note !== NET_NOTE_WANT) fail('lesson ' + l.id, 'it uses research-tier rules, so it must carry the small disclaimer line (lesson.note = ' + NET_NOTE_WANT + '), got ' + JSON.stringify(l.note));
    l.steps.forEach((s, si) => {
      const where = l.id + '#' + (si + 1);
      if (TYPES.indexOf(s.type) < 0) fail(where, 'type ' + s.type);
      if (!s.title || s.title.length > 14) fail(where, 'title missing or longer than 14');
      if (!Array.isArray(s.text) || !s.text.length || s.text.some((p) => typeof p !== 'string' || !p)) fail(where, 'text');
      if (!Array.isArray(s.facts)) fail(where, 'facts must be an array (use [] when no rule is stated)');
      (s.facts || []).forEach((f) => { if (!TU.FACTS[f]) fail(where, 'unknown fact ' + f); used[f] = (used[f] || []).concat([l.id + '#' + (si + 1)]); });
      (s.facts || []).forEach((f) => { if (TU.FACTS[f] && TU.FACTS[f].research && l.id !== 'elsewhere') fail(where, 'the research-tier fact ' + f + ' (rule pages found on the web, not checked) may only be used in the lesson "elsewhere"'); });
      // 一步里所有会显示的文字：说明卡、对比卡、点错的提示、答对的话
      const cmp = [].concat(...(s.scene || []).filter((x) => x.compare).map((x) => [].concat(...x.compare.map((r) => [r.h, r.mj, r.zp]))));
      const raw = s.text.join(''), rawAll = s.text.concat(cmp, s.ok || [], s.hint || [], Object.values(s.wrong || {})).join(''), shown = TU.fmt(raw);
      if (/[<>]/.test(rawAll)) fail(where, 'markup in text');
      if (/\{|\}/.test(TU.fmt(rawAll))) fail(where, 'unresolved {…} in ' + TU.fmt(rawAll));
      const okNums = new Set([].concat(...(s.facts || []).map((f) => FACT_NUMS[f] || (TU.FACTS[f] && TU.FACTS[f].research ? TU.FACTS[f].text.match(/\d+/g) || [] : []))));   // 调研档的断言自己写着数字
      for (const d of rawAll.replace(/\{[^}]*\}/g, '').match(/\d+/g) || []) if (!okNums.has(d)) fail(where, 'raw number ' + d + ' in text, and none of the rules this step uses (' + (s.facts || []).join(',') + ') lists it: use a {…} token, or wire the right rule into facts');
      if (shown.length > 150) fail(where, 'text too long for the phone card: ' + shown.length);
      // 文字和场景要一致：说“全部成了门子”，场景里每一组都得是完整门子；说“N 个门子”，场景里完整的门子正好 N 个
      { const cl = claimsOf(shown), units = sceneUnits(s);
        if (units && cl.all && units.some((u) => !u)) fail(where, 'the text says everything is a 门子, but ' + units.filter((u) => !u).length + ' of ' + units.length + ' groups in the scene are not');
        if (units) cl.counts.forEach((n) => { const have = units.filter(Boolean).length; if (n !== have) fail(where, 'the text says ' + n + ' 个门子, the scene has ' + have); }); }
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
    if (!(f.readme || f.engine || f.ledger || f.ui || f.common || f.research)) fail('fact ' + id, 'no source');
    [].concat(f.ledger || []).forEach((rl) => { if (!LEDGER_STATUS[rl]) fail('fact ' + id, 'unknown ledger id ' + rl); });
    if (f.research && !/^调研 §三/.test(f.research)) fail('fact ' + id, 'a research-tier source must start with 调研 §三 and say which row or item: ' + f.research);
    if (f.readme && README.indexOf(f.readme) < 0) fail('fact ' + id, 'README no longer contains: ' + f.readme);
    [].concat(f.engine || []).forEach((nm2) => { if (!CHECKS[nm2]) fail('fact ' + id, 'no engine check named ' + nm2); });
    if (!used[id]) fail('fact ' + id, 'not used by any step');
  }
  for (const name of [...new Set([].concat(...Object.values(TU.FACTS).map((f) => [].concat(f.engine || []))))]) { try { await CHECKS[name](); } catch (e) { fail('check ' + name, e && e.stack || e); } }
  // 3. 例题：答案是对的，别的选项是错的 --------------------------------------------------------------
  { const s = L[0].steps[5], fanS = s.scene.find((x) => x.fan).fan, cands = tl(fanS), partialS = s.scene.find((x) => x.partial).partial, partial = tl(partialS);
    const ok = cands.filter((t) => !!comboOf(partial.concat([t])));
    eq('L1 exercise: exactly one tile completes 柒拾', ok.map(nm), ['贰']); eq('L1 exercise target', s.scene.find((x) => x.fan).target, '贰');
    eq('L1 exercise: a hint for every wrong tile', Object.keys(s.wrong).sort(), cands.filter((t) => ok.indexOf(t) < 0).map(nm).sort());
    // 答案由引擎推：20 种牌各试一遍。手里是 柒拾 加四个和它们无关的门子，翻出（或别人打出）x，引擎只有对一种 x 判得成牌
    const scaffold = partialS + ' 一二三 四五六 一二三 四五六', all20 = [...Array(20).keys()];
    const byEngine = all20.filter((x) => !!E.checkHu({ hand: hand0(scaffold), melds: [] }, x, 'flip')), bySpec = all20.filter((x) => !!comboOf(partial.concat([x])));
    eq('L1 exercise (engine, all 20 tiles): the only tile that completes 柒拾', byEngine.map(nm), ['贰']);
    eq('L1 exercise (independent table, all 20 tiles): the only tile that completes 柒拾', bySpec.map(nm), ['贰']);
    eq('L1 exercise: the target is the tile the engine accepts', s.scene.find((x) => x.fan).target, nm(byEngine[0])); }
  { const s = L[1].steps[5], sc = s.scene, w = TU.WINS.A;
    eq('L2 press: hand is WINS.A', sc.find((x) => x.fan).fan, w.hand); eq('L2 press: card is WINS.A.c', sc.find((x) => x.center).center, w.c);
    const pl = pl0(w.hand), c = tl(w.c)[0], minHu = E.MODES.qidong.minHu;
    eq('L2 press: 胡 is available', (E.checkHu(pl, c, 'flip') || {}).hu >= minHu, true);
    eq('L2 press: 碰 is not (only one 三 in hand)', pl.hand[c], 1); eq('L2 press: 吃 would be possible', E.chiPlans(pl, c).length > 0, true);
    // 答案由引擎推：引擎自己的流程（够起胡线才会问胡）问了胡，就该按“胡”；否则看能不能碰、能不能吃
    const a = await tryHu(w.hand, w.c), right = a.won ? 'hu' : pl.hand[c] >= 2 ? 'peng' : E.chiPlans(pl, c).length ? 'chi' : 'pass';
    eq('L2 press: the engine asks about 胡, once, at or above the line', [a.asked.length, a.asked[0] >= minHu, a.won], [1, true, true]);
    eq('L2 press: the right button, worked out from the engine', right, s.answer);
    // 说明里的“四个门子成型，剩下的 一二 在等 三”：手牌里整摞的门子正好 4 摞，剩一摞，它加上翻出的牌是一句话
    const st = sc.find((x) => x.fan).fan.split('|').map(tl), full = st.filter(whole), rest = st.filter((g) => !whole(g));
    eq('L2 press: 4 whole 门子 in the hand, one stack waiting', [full.length, rest.length], [4, 1]);
    eq('L2 press: the waiting stack is 一二', rest[0].map(nm).join(''), '一二'); eq('L2 press: 一二 + the flipped card is a 门子', whole(rest[0].concat([c])), true); }
  { const s = L[2].steps[3], sc = s.scene, f = sc.find((x) => x.fan), hand = tl(f.fan), meld = tl(sc.find((x) => x.melds).melds[0].cards);
    eq('L3 discard: 12 in hand + 3 melded = deal + 1', hand.length + meld.length, MODES_WANT.qidong.deal + 1);
    eq('L3 discard: one 拾 in hand', hand.filter((t) => nm(t) === f.target).length, 1);
    const stacks = f.fan.split('|').map(tl); eq('L3 discard: first three stacks are 门子', stacks.slice(0, 3).map((g) => !!classify(g)), [true, true, true]);
    eq('L3 discard: 壹贰 + 叁 would be a 门子', !!comboOf(tl('壹贰叁')), true);
    const without = hand.filter((t) => nm(t) !== f.target), tg = tl(f.target)[0];
    eq('L3 discard: 拾 fits no 门子 with the rest', COMBOS.filter((x) => x.g.indexOf(tg) >= 0).filter((x) => { const h = hand0(f.fan); return x.g.every((t) => h[t] > 0); }).length, 0);
    eq('L3 discard: rest', without.length, 11);
    // 答案由引擎推：碰了之后手里多一张，要打；可打的牌里，打掉之后还有一张牌能让引擎判胡（够起胡线）的，只有 拾
    const peng = { kind: 'peng', t: meld[0], cards: meld, hu: E.HU.peng[big(meld[0])] }, plD = { hand: hand0(f.fan), melds: [peng] }, minHu = E.MODES.qidong.minHu;
    eq('L3 discard: after the 碰 the hand is one card over, so a discard is due', E.total(plD), E.target(plD, E.MODES.qidong.deal) + 1);
    const keepsWin = E.discardable(plD).filter((t) => { const h2 = plD.hand.slice(); h2[t]--; return [...Array(20).keys()].some((c) => h2[c] <= 3 && ((E.checkHu({ hand: h2.slice(), melds: [peng] }, c, 'flip') || {}).hu >= minHu)); });
    eq('L3 discard: the only discard that leaves a winning hand, worked out from the engine', keepsWin.map(nm), ['拾']);
    eq('L3 discard: the target is that discard', f.target, nm(keepsWin[0])); }
  // 4. 检查本身是活的：改掉预期的一个数，检查就该报错 ---------------------------------------------------
  { const save = E.MODES.qidong.minHu; E.MODES.qidong.minHu = 7; const before = bad; quiet = true; try { CHECKS.minhu(); } catch (e) { /* */ } quiet = false; const caught = bad > before; bad = before; E.MODES.qidong.minHu = save;
    if (!caught) fail('meta', 'changing MODES.qidong.minHu was not caught'); }
  { const save = E.HU.kan[1]; E.HU.kan[1] = 5; const before = bad; quiet = true; CHECKS.hutable(); quiet = false; const caught = bad > before; bad = before; E.HU.kan[1] = save;
    if (!caught) fail('meta', 'changing HU.kan was not caught'); }
  // 5. 两层：第一层的课在第一层、第二层的课在第二层；第一层的完成只看第一层的课；旧的存档照样读得出来 ----------------
  { const l1 = TU.LESSONS, l2 = TU.LESSONS2, sec = TU.sections(), ids1 = l1.map((l) => l.id);
    eq('layers: two sections, in order', sec.map((x) => x.layer), [1, 2]);
    eq('layers: section 1 is exactly LESSONS', sec[0].lessons.map((l) => l.id), ids1);
    eq('layers: section 2 is exactly LESSONS2', sec[1].lessons.map((l) => l.id), l2.map((l) => l.id));
    l1.forEach((l) => { if (TU.layerOf(l) !== 1) fail('layers', 'the layer-1 lesson ' + l.id + ' is marked layer ' + l.layer + ' (layer-2 lessons belong in LESSONS2)'); });
    l2.forEach((l) => { if (l.layer !== 2) fail('layers', 'the layer-2 lesson ' + l.id + ' is not marked layer: 2'); });
    const everyId = ids1.concat(l2.map((l) => l.id)); eq('layers: lesson ids are unique (they are the keys of the saved progress)', new Set(everyId).size, everyId.length);
    // 第一层的完成判断：只看第一层的课
    const all1 = {}; ids1.forEach((id) => { all1[id] = true; });
    eq('layer1Done: every layer-1 lesson done', TU.layer1Done(all1), true);
    eq('layer1Done: nothing done', TU.layer1Done({}), false);
    const miss = Object.assign({}, all1); delete miss[ids1[0]]; eq('layer1Done: one layer-1 lesson missing', TU.layer1Done(miss), false);
    const only2 = {}; l2.forEach((l) => { only2[l.id] = true; }); eq('layer1Done: layer 2 done and layer 1 not is not "layer 1 done"', TU.layer1Done(only2), false);
    const fake = { id: 'zz-fake-layer2', layer: 2, title: 'x', blurb: 'x', steps: [] }; l2.push(fake);
    try { eq('layer1Done: a layer-2 lesson that has not been done does not unfinish layer 1', TU.layer1Done(all1), true);
      const s2 = TU.sections(); eq('layers: a new layer-2 lesson shows up in section 2 only', [s2[0].lessons.indexOf(fake), s2[1].lessons.indexOf(fake)], [-1, s2[1].lessons.length - 1]); }
    finally { l2.pop(); }
    // 旧存档（PR-A 存的格式，原样）：读得出来，第二层的课没学过，第一层的完成判断只看第一层的课
    const old = TU.parseSaved('{"done":{"tiles":true,"goal":true,"round":true},"hint":true}');
    eq('old saved data is read', old, { done: { tiles: true, goal: true, round: true }, hint: true });
    eq('old saved data: no layer-2 lesson counts as done', l2.filter((l) => old.done[l.id]).length, 0);
    eq('old saved data: layer 1 is judged by the layer-1 lessons alone', TU.layer1Done(old.done), ids1.every((id) => ['tiles', 'goal', 'round'].indexOf(id) >= 0));
    eq('old saved data, only part of it', TU.parseSaved('{"done":{"tiles":true},"hint":false}'), { done: { tiles: true }, hint: false });
    eq('saved data with a new layer-2 id next to the old ones', TU.parseSaved('{"done":{"tiles":true,"zz-new":true},"hint":true}'), { done: { tiles: true, 'zz-new': true }, hint: true });
    for (const bad of [null, undefined, '', 'not json', '[]', '5', 'null', '"x"', '{"done":5}', '{"done":"x"}', '{"done":["tiles"]}', '{"hint":"yes"}', '{"done":{"tiles":0,"goal":false}}']) {
      let r = null; try { r = TU.parseSaved(bad); } catch (e) { fail('parseSaved(' + JSON.stringify(bad) + ')', 'threw ' + e.message); }
      if (r) { eq('parseSaved(' + JSON.stringify(bad) + ') has the shape', [typeof r.done, Array.isArray(r.done), typeof r.hint], ['object', false, 'boolean']); eq('parseSaved(' + JSON.stringify(bad) + '): nothing is done', Object.keys(r.done).length, 0); }
    }
    eq('parseSaved: hint is read from a bad done', TU.parseSaved('{"done":5,"hint":true}').hint, true); }
  // 6. 第二层第 1 课（玩法对照）：每个数字和开关都从 MODES 来 ----------------------------------------------
  // 写死的预期：一种玩法一张卡的每一行 [标签, 值]
  const CARDS_WANT = {
    qidong: [['人数', '4 人'], ['每人', '14 张'], ['庄家', '15 张'], ['起胡线', '6 胡'], ['放炮', '开'], ['翻醒', '开'], ['打明跑', '开']],
    lengjiang: [['人数', '3 人'], ['每人', '20 张'], ['庄家', '21 张'], ['起胡线', '15 胡'], ['放炮', '开'], ['翻醒', '关'], ['打明跑', '关']]
  };
  const checkCards = () => {          // 卡片必须和写死的预期一样；MODES 里有几种玩法就有几张卡
    const cards = TU.modeCards();
    eq('cards: one per rule set in MODES', cards.map((c) => c.id), Object.keys(E.MODES));
    for (const c of cards) { eq('cards: name of ' + c.id, c.name, E.MODES[c.id].name); if (CARDS_WANT[c.id]) eq('cards: rows of ' + c.id, c.rows.map((r) => [r.label, r.value]), CARDS_WANT[c.id]); }
  };
  checkCards();
  { const l = TU.LESSONS2.find((x) => x.id === 'modes'), scenes = [].concat(...l.steps.map((s) => (s.scene || []).filter((x) => x.modes)));
    if (!scenes.length) fail('lesson modes', 'no mode cards in the lesson');
    scenes.forEach((x) => { if (x.modes !== true) fail('lesson modes', 'a mode-card scene must be { modes: true }, so that every rule set in MODES gets a card (got ' + JSON.stringify(x.modes) + ')'); });
    eq('lesson modes: the cards show all of 人数、每人、庄家、起胡线、放炮、翻醒、打明跑', [...new Set([].concat(...scenes.map((x) => x.show || [])))].sort(), ['dealer', 'deal', 'fang', 'minHu', 'mingPao', 'n', 'xing'].sort());
    eq('lesson modes: a card row is only asked for by a known name', [].concat(...scenes.map((x) => x.show || [])).filter((k) => !TU.modeCards(null, [k])[0].rows[0].label).length, 0);
    eq('lesson modes: the number of rule sets in the text is the number in MODES', TU.fmt('{modeCount}'), String(Object.keys(MODES_WANT).length));
    eq('lesson modes: the names in the text are the names in MODES', TU.fmt('{modeNames}'), Object.keys(E.MODES).map((k) => MODES_WANT[k] ? { qidong: '祁东六胡抢', lengjiang: '冷江字牌' }[k] : E.MODES[k].name).join('、')); }
  // 改 MODES：课文和卡片必须跟着变，写死预期的检查必须变红（这就是“从 MODES 生成”的证明）
  { const text = () => JSON.stringify(TU.LESSONS2.map((l) => l.steps.map((s) => s.text.map((p) => TU.fmt(p)))));
    const base = { cards: JSON.stringify(TU.modeCards()), text: text() };
    const red = (f) => { const before = bad; quiet = true; try { f(); } catch (e) { /* */ } quiet = false; const caught = bad > before; bad = before; return caught; };
    const withMode = (mutate, undo, f) => { mutate(); try { f(); } finally { undo(); } };
    // (a) 祁东的起胡线改成 7
    withMode(() => { E.MODES.qidong.minHu = 7; }, () => { E.MODES.qidong.minHu = 6; }, () => {
      eq('MODES.qidong.minHu = 7: the card says 7 胡', TU.modeCards().find((c) => c.id === 'qidong').rows.find((r) => r.label === '起胡线').value, '7 胡');
      eq('MODES.qidong.minHu = 7: the text token follows', TU.fmt('{minHu:qidong}'), '7');
      if (JSON.stringify(TU.modeCards()) === base.cards) fail('MODES', 'the cards did not change when MODES.qidong.minHu changed');
      if (!red(checkCards)) fail('meta', 'the hard-coded card check did not go red when MODES.qidong.minHu changed to 7'); });
    // (b) 冷江改成翻醒、打明跑、不能胡打出的牌：开关的值跟着变
    withMode(() => { Object.assign(E.MODES.lengjiang, { xing: true, mingPao: true, huDiscard: false }); }, () => { Object.assign(E.MODES.lengjiang, { xing: false, mingPao: false, huDiscard: true }); }, () => {
      const rows = TU.modeCards().find((c) => c.id === 'lengjiang').rows;
      eq('MODES.lengjiang switches flipped: the cards follow', ['放炮', '翻醒', '打明跑'].map((k) => rows.find((r) => r.label === k).value), ['关', '开', '开']);
      eq('MODES.lengjiang switches flipped: the text tokens follow', [TU.fmt('{fang:lengjiang}'), TU.fmt('{xing:lengjiang}'), TU.fmt('{mingPao:lengjiang}')], ['不能', '要', '有']);
      if (!red(checkCards)) fail('meta', 'the hard-coded card check did not go red when the MODES.lengjiang switches changed'); });
    // (c) MODES 里多一种玩法：多一张卡，名字和人数都进课文
    withMode(() => { E.MODES.zzmode = { id: 'zzmode', name: '测试玩法', n: 5, deal: 9, minHu: 2, huDiscard: false, xing: true, mingPao: false }; }, () => { delete E.MODES.zzmode; }, () => {
      const cards = TU.modeCards();
      eq('a new rule set in MODES: one more card', cards.map((c) => c.id), Object.keys(E.MODES));
      eq('a new rule set in MODES: its card', cards[cards.length - 1].rows.map((r) => r.value), ['5 人', '9 张', '10 张', '2 胡', '关', '开', '关']);
      eq('a new rule set in MODES: the count and the names in the text', [TU.fmt('{modeCount}'), TU.fmt('{modeNames}').indexOf('测试玩法') >= 0], ['3', true]);
      eq('a new rule set in MODES: its tokens', [TU.fmt('{n:zzmode}'), TU.fmt('{deal:zzmode}'), TU.fmt('{deal1:zzmode}'), TU.fmt('{minHu:zzmode}'), TU.fmt('{name:zzmode}')], ['5', '9', '10', '2', '测试玩法']); });
    eq('MODES restored: the cards and the text are what they were', [JSON.stringify(TU.modeCards()), text()], [base.cards, base.text]); }
  // 7. 第二层的免责句：讲到台账里不是“已裁定”的规则的课，小结最后一段必须是那句话 ------------------------------
  for (const l of TU.LESSONS2) {
    const facts = [].concat(...l.steps.map((s) => s.facts || [])), unsettled = facts.filter((f) => [].concat((TU.FACTS[f] || {}).ledger || []).some((rl) => LEDGER_STATUS[rl] !== '已裁定'));
    const recap = l.steps[l.steps.length - 1], last = recap.text[recap.text.length - 1];
    if (unsettled.length && last.indexOf(TU.DISC_STD) < 0) fail('lesson ' + l.id, 'it uses rules whose ledger status is not 已裁定 (' + [...new Set(unsettled)].join(',') + '), so the last paragraph of the recap must be: ' + TU.DISC_STD);
  }
  eq('the standard disclaimer sentence', TU.DISC_STD, '这一课按这个游戏现在的做法写，细节还没和各地的实际打法核对。');
  // 8. 第二层第 2、3 课（祁东、冷江）：数字和开关跟着 MODES；暂定的话、每醒几分、娄底放炮罚的位置 ------------------------
  { const lesson = (id) => TU.LESSONS2.find((l) => l.id === id), text = (l) => l.steps.map((s) => s.text.map((p) => TU.fmt(p)).join('')).join('\n');
    const digits = (t) => [...new Set(t.match(/\d+/g) || [])].sort();
    eq('layer 2 lessons, in order', TU.LESSONS2.map((l) => l.id), ['modes', 'qidong', 'lengjiang', 'elsewhere']);
    // 课文里出现的数字，正好是这个玩法的人数、每人张数、庄家张数、起胡线（写死的预期；课文里手写的数字另由“raw number”检查拦住）
    eq('lesson modes: the only number in the text is how many rule sets there are', digits(text(lesson('modes'))), [String(Object.keys(MODES_WANT).length)]);
    eq('lesson qidong: the numbers in the text are 4 people, 14 cards, the dealer\'s 15, the line 6', digits(text(lesson('qidong'))), ['14', '15', '4', '6']);
    eq('lesson lengjiang: the numbers in the text are 3 people, 20 cards, the dealer\'s 21, the line 15', digits(text(lesson('lengjiang'))), ['15', '20', '21', '3']);
    // 冷江：第一段写明暂定
    eq('lesson lengjiang: the first paragraph says it is provisional', lesson('lengjiang').steps[0].text[0], '这个玩法的规则按网上公布的娄底放炮罚暂定，还没和冷江的实际打法核对。');
    eq('DISC_LJ is that sentence', TU.DISC_LJ, lesson('lengjiang').steps[0].text[0]);
    // 每醒几分是占位值：不写数字，写“还没定”
    for (const l of TU.LESSONS2) for (const st of l.steps) for (const p of st.text) { const t = TU.fmt(p);
      if (/每醒[^。；，]{0,6}[0-9一二两三四五六七八九十]\s*分|醒[^。；，]{0,4}加\s*[0-9一二两三四五六七八九十]\s*分/.test(t)) fail('lesson ' + l.id, 'a number of points per 醒 is written in the text (it is a placeholder, RL-17): ' + t); }
    if (text(lesson('qidong')).indexOf('每醒加几分，现在还没定') < 0) fail('lesson qidong', 'it must say that the points per 醒 are not decided');
    // 娄底放炮罚不在 MODES 里，不是这个游戏的玩法：只出现在冷江课第一段和第 4 课
    for (const id of ['modes', 'qidong']) if (text(lesson(id)).indexOf('娄底') >= 0) fail('lesson ' + id, '娄底放炮罚 is not a rule set of this game (not in MODES); it may only be named in the provisional sentence of the 冷江 lesson and in layer 2 lesson 4');
    if (text(lesson('lengjiang')).split(TU.DISC_LJ).join('').indexOf('娄底') >= 0) fail('lesson lengjiang', '娄底放炮罚 may only be named in the provisional first paragraph');
    // 课文跟着 MODES：冷江的开关翻过来，话也变；祁东的打明跑关掉，话也变
    const withMode = (mutate, undo, f) => { mutate(); try { f(); } finally { undo(); } };
    withMode(() => { Object.assign(E.MODES.lengjiang, { xing: true, mingPao: true, huDiscard: false }); }, () => { Object.assign(E.MODES.lengjiang, { xing: false, mingPao: false, huDiscard: true }); }, () => {
      const t = text(lesson('lengjiang'));
      if (t.indexOf('不翻醒') >= 0 || t.indexOf('没有打明跑') >= 0 || t.indexOf('能胡') >= 0 && t.indexOf('不能胡') < 0) fail('lesson lengjiang', 'the text did not follow MODES.lengjiang (xing, mingPao and huDiscard flipped): ' + t.replace(/\n/g, ' '));
      if (t.indexOf('要翻醒') < 0 || t.indexOf('有打明跑') < 0 || t.indexOf('不能胡') < 0) fail('lesson lengjiang', 'the text should now say 要翻醒, 有打明跑 and 不能胡'); });
    withMode(() => { E.MODES.qidong.mingPao = false; E.MODES.qidong.xing = false; }, () => { E.MODES.qidong.mingPao = true; E.MODES.qidong.xing = true; }, () => {
      const t = text(lesson('qidong'));
      if (t.indexOf('没有打明跑') < 0 || t.indexOf('不翻醒') < 0 || t.indexOf('有打明跑') >= 0 && t.indexOf('没有打明跑') < 0) fail('lesson qidong', 'the text did not follow MODES.qidong (mingPao and xing off): ' + t.replace(/\n/g, ' ')); });
    withMode(() => { E.MODES.qidong.minHu = 7; E.MODES.qidong.deal = 13; }, () => { E.MODES.qidong.minHu = 6; E.MODES.qidong.deal = 14; }, () => {
      eq('lesson qidong follows MODES.qidong.minHu = 7 and deal = 13', digits(text(lesson('qidong'))), ['13', '14', '4', '7']); });   // 14 = 庄家（deal + 1）
    eq('MODES restored: lesson qidong is what it was', digits(text(lesson('qidong'))), ['14', '15', '4', '6']); }
  // 9. 第二层第 4 课（别的地方常见的差别）：表是简报里的表；只写“规则页写的是……”；没有倍数；王牌、累计到 100 只写“别的地方有” ------
  { const l = TU.LESSONS2.find((x) => x.id === 'elsewhere'), text = (st) => st.text.map((p) => TU.fmt(p)), all = [].concat(...l.steps.map(text));
    eq('lesson elsewhere: the small line is the one from the brief', l.note, NET_NOTE_WANT); eq('DISC_NET is that line', TU.DISC_NET, NET_NOTE_WANT);
    eq('lesson elsewhere: the table header', TU.RESEARCH_HEAD, RESEARCH_HEAD_WANT);
    eq('lesson elsewhere: the table is the brief\'s table (9 rows, the cells word for word)', TU.RESEARCH.map((r) => r.cells), RESEARCH_WANT);
    eq('lesson elsewhere: the rows have different ids', new Set(TU.RESEARCH.map((r) => r.id)).size, TU.RESEARCH.length);
    // 表放在哪几页：每一行出现一次，按原来的顺序，一页不超过三行（手机上放得下；放得下不放得下，test/ui-tutorial.js 在 360×640 和 375×620 上量）
    const pages = [].concat(...l.steps.map((st) => (st.scene || []).filter((x) => x.table).map((x) => x.table)));
    eq('lesson elsewhere: every row of the table is shown once, in order', [].concat(...pages), TU.RESEARCH.map((r) => r.id));
    if (pages.some((pg) => pg.length > 3)) fail('lesson elsewhere', 'a table page with more than 3 rows will not fit a phone: ' + JSON.stringify(pages));
    // 每一页表对应的断言：这一页的每一行都有一条 research 断言，文字里含着这一行的全部格子
    l.steps.forEach((st) => (st.scene || []).filter((x) => x.table).forEach((x) => x.table.forEach((id) => {
      const row = TU.RESEARCH.find((r) => r.id === id), f = TU.FACTS['r_' + id];
      if (!row || !f) return fail('lesson elsewhere', 'no table row or no fact for ' + id);
      if ((st.facts || []).indexOf('r_' + id) < 0) fail('lesson elsewhere', 'the page that shows ' + row.cells[0] + ' does not list its fact r_' + id);
      row.cells.forEach((c) => { if (f.text.indexOf(c) < 0) fail('fact r_' + id, 'its text does not carry the cell ' + c); }); })));
    // 这一课所有会显示的文字：数字、倍数、“就是这样打”、地名
    eq('lesson elsewhere: the numbers in the text (the table is not text)', [...new Set(all.join('').match(/\d+/g) || [])].sort(), ['100', '14', '6', '9']);
    all.forEach((p) => {
      if (/倍|番|×/.test(p)) fail('lesson elsewhere', 'no multipliers in this lesson: ' + p);
      if (/就是这样打|都是这样打|就是这么打|都这么打|都这样打|当地就是|就按这个打/.test(p)) fail('lesson elsewhere', 'a statement that a place plays this way (only "规则页写的是……" is allowed): ' + p);
      if (/祁东|衡阳|郴州|邵阳|常德|怀化|长沙|永州|娄底|湘乡/.test(p) && !/写/.test(p)) fail('lesson elsewhere', 'a paragraph names a place without saying that it is what the rule pages write: ' + p);
      if (/王牌|累计/.test(p) && !/别的地方/.test(p)) fail('lesson elsewhere', '王牌 and 累计到 100 may only be written as "别的地方有这样的规则": ' + p); });
    // 这个游戏没有的东西不能写成有：王牌、累计到 100、折囤只在这一课、而且只作“别的地方有”
    for (const o of TU.LESSONS2.filter((x) => x.id !== 'elsewhere')) o.steps.forEach((st) => text(st).forEach((p) => { if (/王牌|累计|折囤/.test(p)) fail('lesson ' + o.id, 'a rule this game does not have is written about outside the lesson "elsewhere": ' + p); }));
    // 研究档的断言自己的数字
    eq('fact net_conflict: its numbers', [...new Set(TU.FACTS.net_conflict.text.match(/\d+/g))].sort(), ['14', '6', '9']);
    eq('fact net_extra: its numbers', TU.FACTS.net_extra.text.match(/\d+/g), ['100']);
    // 这个游戏现在的做法（几胡几分、没有名堂）出自 README：用到它们的页要列出 score 和 no_mt
    const gamePages = l.steps.filter((st) => /几胡几分|没有名堂/.test(text(st).join('')));
    if (!gamePages.length) fail('lesson elsewhere', 'the lesson should say what this game does (几胡几分, 没有名堂)');
    gamePages.forEach((st) => { if ((st.facts || []).indexOf('score') < 0 || (st.facts || []).indexOf('no_mt') < 0) fail('lesson elsewhere', 'a page that says what this game does must list score and no_mt: ' + st.title); }); }
  if (printTable) {
    console.log('| 断言 | 出处 | 用在 |\n|---|---|---|');
    for (const id of Object.keys(TU.FACTS)) {
      const f = TU.FACTS[id], src = [];
      if (f.readme) src.push('README：“' + f.readme + '”');
      if (f.engine) src.push('引擎行为（test/tutorial.js 检查 ' + [].concat(f.engine).join('、') + '）');
      if (f.ledger) src.push('台账 ' + f.ledger);
      if (f.ui) src.push('界面：' + f.ui);
      if (f.common) src.push('常识（常见麻将，不是本游戏的规则）');
      if (f.research) src.push('网上规则页的整理，没有核对（' + f.research + '）');
      console.log('| ' + f.text + ' | ' + src.join('；') + ' | ' + (used[id] || []).join('，') + ' |');
    }
    return;
  }
  console.log({ lessons: L.concat(TU.LESSONS2).map((l) => l.id + ':' + l.steps.length), facts: Object.keys(TU.FACTS).length, engineChecks: [...new Set([].concat(...Object.values(TU.FACTS).map((f) => [].concat(f.engine || []))))].length, failures: bad });
  if (bad) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
