// 新手教程的内容检查（不开浏览器）：课程数据格式；场景里每种牌不超过 4 张；牌例的胡息数、门子种类、张数；
// 每条规则断言（tutorial.js 的 FACTS）的出处：README 里要有原文，引擎里的行为用引擎跑一遍。
// 预期值都在这里写死（独立于 tutorial.js 和引擎），胡息另用 test/hucheck.js 里独立写的暴力判胡核对。
// 三个练习步的正确答案都由引擎现算（不是只读课程数据里写的值）；文字说“全部成了门子”“N 个门子”时，场景里的牌必须真是那样；
// 文字里直接写的数字，必须是这一步用到的某条规则断言列出的数。
// 第 4 课（亮出来的牌）：每种亮牌（吃、碰、偎、提、跑）的生成条件、强制还是可选、谁能吃、胡息，都用脚本化的牌局让引擎真走一步（react），
// 看它问了谁、生成了什么；场景里“手里 ＋ 翻出 → 亮出来的”每一行也让引擎真走一遍，和画的对一遍；课文里“一对”“三张一样”“N 种”“翻出了 X”
// 这类说法和场景对一遍；每条规则断言配“该有”“不该有”的短语；还没定下来的规则，这一课的小结最后一段必须有免责句。
// 前三课的文字小改（术语一句话说清、谁能吃、吃碰之后从谁翻牌、四个按钮、“手里凑成的门子”）：每个说法对应一条规则断言，引擎里能验的都让引擎验，
// 界面上的做法（按钮）读 ui.js 核对；每处改动在 STEP_PHRASES 里钉在它所在的那一步，以后有人把那句话改没了就红。
// 第 5、6 课和第二层开关那一步的文字小改（PR #14、#8、#15、#16 里试过、没被检查发现的改法）：SPOTS 把句子钉在“哪一步的哪个字段”（正文、答对的话、点错的提示、对比卡），
// TERMS 查“对家”“闲家”“臭牌”第一次出现的地方有解释，checkCount 查“有 N 件事”的 N，checkSceneWords 查正文和场景对得上（“两个提”、“XY 在等 Z”、玩法名后面的数），
// checkSwitchText 把开局页（ui.js）的开关和课里列的、断言 startsw 的文字逐个对一遍，FACT_TEXT 钉住断言自己的 text；这些核对本身在 meta 自测里改课文试红。
// 新的引擎检查：ownfirst（翻牌人自己必须偎、提时别人不被问胡）、musthu（放炮必胡）、duijia（座位的叫法，读 ui.js），sishou 多测死手自己翻出第四张。
// PHRASES 的“必须说”是存在式，下面六处各按步钉住。第 6 课 #1 的五件事逐项对名字、整段只能是那两句（checkCount）；第 5 课 #1 第一句、#8 的先后次序、
// 第二层开关那一步的“放炮开着才有这个开关”（SPOTS，后一条 checkSwitchText 还读 ui.js 对）；第 5 课 #4 正文说的谁能吃、碰、胡，按先后算出牌归谁，和答案对（checkPickText）。
// Usage: node test/tutorial.js            Exits 1 on any failure.
//        node test/tutorial.js --table    打印“规则断言和出处”表（写 PR 描述用）
const fs = require('fs'), path = require('path');
const E = require('../engine.js');
const { specHu, COMBOS } = require('./hucheck.js');
const TU = require('../tutorial.js');
// the rules and the notes on the code live in docs/ (README.md is the short introduction); a FACT's readme quote may be in any of them
const README = ['README.md', 'docs/rules.md', 'docs/development.md'].map((f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n');
const UI = fs.readFileSync(path.join(__dirname, '..', 'ui.js'), 'utf8');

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
// 各条规则的状态。第二层的课讲到“不是已定”的规则，小结里必须有免责句。
const RULE_STATUS = { 'deal-dealer': '未核对', 'win-threshold': '未核对', 'melds-huxi': '未核对', 'actions': '未核对', 'chou-pass': '未核对', 'chou-own': '未核对', 'kan-lock': '未核对', 'guohu': '未核对', 'hu-order': '未核对', 'double-ti': '未核对',
  'wei': '已定', 'dealer-double-ti': '已定', 'sishou': '已定', 'weiting': '已定', 'mingpao': '开关', 'score-pay': '未核对', 'xing': '未核对', 'xing-points': '占位', 'three-ti-tianhu': '缺失', 'mingtang': '缺失', 'yi-wu-shi': '缺失', 'lj-shape': '未核对', 'lj-other': '占位', 'lj-rule-pages': '占位', 'lj-local': '单一来源',
  'pao-choice': '开关', 'own-first': '暂定', 'qidong-score': '暂定', 'multi-hu': '暂定', 'lj-fine': '暂定' };          // 祁东名堂和囤 × 番（名堂表和算法已定，含糊处是暂定的）
  //          // pao-choice 是跑牌自动进行的开关（PR #16）；own-first 是翻牌人自己必须偎或提时别人不被问胡（暂定、没开关）。FACTS 的 rule 和这里的键是同一个写法，改一处另一处要跟着改
const sortedStr = (cards) => cards.slice().sort((a, b) => a - b).map(nm).join('');

// 写死的预期 ------------------------------------------------------------------------------------
const MODES_WANT = { qidong: { n: 4, deal: 14, minHu: 6, huDiscard: true, xing: true, mingPao: true, scoring: 'share' }, lengjiang: { n: 3, deal: 20, minHu: 15, huDiscard: true, xing: false, mingPao: true, scoring: 'fangpao' } };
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
// 文字里关于门子的说法：“全部成了门子”“都成了门子”，和数场景里门子的“N 个门子”（N 写阿拉伯数字或汉字）。
// 只有这两种说法是在数：“分成/共有/有/成了/凑成 N 个门子”和“N 个门子已经成型/成了/都成”。泛指的“一个门子”“每个门子”“这个门子”不算
// （PR #8 里出过的错：第 1 课第 2 步写成“这样的一组叫一个门子”，被当成“场景里有 1 个门子”报了错）。下面的 meta 自测钉着这几种说法
const CN_NUM = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const numVal = (x) => (/^\d+$/.test(x) ? +x : CN_NUM[x]);
const NUM_RE = '\\d+|[一二两三四五六七八九十]';
const claimsOf = (shown) => ({
  all: /(都|全部|全)(凑)?成了?门子/.test(shown),
  counts: Array.from(shown.matchAll(new RegExp('(?:分成|共有?|有|成了|凑成了?)\\s*(' + NUM_RE + ')\\s*个门子|(' + NUM_RE + ')\\s*个门子\\s*(?:已经)?(?:成型|成了|都成)', 'g'))).map((m) => numVal(m[1] || m[2]))
});

// 场景里所有的牌组：手里的（hand 摞、plain 手里或翻出的牌）、亮在桌上的（meld）、桌子中间的牌（center）
function sceneGroups(s) {
  const gs = [], T = (str) => tl(str);
  for (const sc of s.scene || []) {
    if (sc.fan) sc.fan.split('|').forEach((g) => gs.push({ role: 'hand', cards: T(g) }));
    (sc.groups || []).forEach((g) => gs.push({ role: 'group', kind: g.kind, cards: T(g.cards) }));
    (sc.melds || []).forEach((g) => gs.push({ role: 'meld', kind: g.kind, cards: T(g.cards) }));
    (sc.table || []).forEach((m) => gs.push({ role: 'meld', kind: m.kind, cards: T(m.cards) }));
    (sc.flow || []).forEach((it) => { if (typeof it === 'string') return; if (it.meld) gs.push({ role: 'meld', kind: it.meld.kind, cards: T(it.meld.cards) }); else gs.push({ role: 'plain', cards: T(it.cards) }); });
    if (sc.partial) gs.push({ role: 'plain', cards: T(sc.partial) });
    if (sc.center) gs.push({ role: 'center', cards: T(sc.center) });
  }
  return gs;
}
const allSame = (cs) => cs.every((t) => t === cs[0]);
const TILE = '一二三四五六七八九十壹贰叁肆伍陆柒捌玖拾';
// 规则表里已定的四条。别的条目都不是“已定”，用到它们的课，小结最后一段要有免责句
const RULE_SETTLED = ['wei', 'dealer-double-ti', 'sishou', 'weiting'];
const DISCLAIMER = '这一课按这个游戏现在的做法写，细节还没和各地的实际打法核对。';
// 每条规则断言配“课文里该有的说法”和“不该有的说法”（短语，不是逐字比对）：用到这条断言的步骤合起来，每个 must 至少出现一次，not 一次也不能出现
const PHRASES = {
  peng: { must: [/一对/, /不想碰/], not: [/必须碰|强制碰/, /碰：三张加/] },
  chi: { must: [/凑成一句话/, /吃也是可选的/], not: [/必须吃|强制吃/] },
  chiwho: { must: [/翻牌人自己和他的下家/, /别人打出的牌，只有下家/], not: [/(每一?家|所有人|大家|谁都)[^。；]{0,4}(能|可以)吃/] },
  wei: { must: [/必须偎：三张亮在桌上，自动进行/, /不能把这一对拆开/], not: [/可以不偎|不想偎/, /偎：[二两四]张亮在桌上/] },
  ti: { must: [/四张一样的牌是提/, /手里有三张，自己再翻出第四张；或者桌上已经偎着的，自己又翻出第四张/], not: [/可以不提|不想提/, /(三张|偎着的)[^。；]{0,6}(别人|对家|上家|下家)[^。；]{0,3}翻出第四张/] },
  pao: { must: [/别人翻出的牌，是你桌上偎或碰的第四张，或是你手里三张的第四张/, /自动进行/], not: [/可以不跑|不想跑/, /自己翻出的牌，是你桌上偎或碰的第四张/] },
  paopeng: { must: [/碰过的牌，只有从牌墩翻出的第四张才能跑/], not: [/碰过的牌[^。]{0,12}打出的牌?也?能跑/] },
  meldhu: { must: [/碰：小字 1，大字 3；偎：3，6；跑：6，9；提：9，12/, /吃按它成的门子算：一二三、二七十 3，壹贰叁、贰柒拾 6，其余 0/], not: [] },
  pair: { must: [/有提或跑时，胡牌还要多一对一样的牌当将/], not: [/有(偎|碰|吃)[^。；]{0,8}(胡牌)?还要多一对/] },
  cover: { must: [/偎和提亮出来时只翻开一张，其余盖着/], not: [/偎和提[^。；]{0,8}(全部翻开|都翻开)/] },
  forced: { must: [/偎、提、跑是强制的/, /吃、碰、胡可选/], not: [/吃、碰、偎、提、跑[^。]{0,6}强制/] },
  pengself: { must: [/碰着的，自己翻出第四张是跑，不是提/], not: [/碰着的[^。]{0,12}(?<!不)是提/] },
  afterwei: { must: [/偎之后，还要打一张牌/], not: [/偎之后[^。]{0,6}(不用|不必|不要)打/] },
  quadtwo: { must: [/第一个提或跑之后，还要打一张牌，第二个起不用/, /跑之后也要打一张牌（第二个提或跑起不用）/], not: [/(提|跑)之后[^。，；]{0,4}(都|一律)不用打/] },
  ownhu: { must: [/能胡，牌桌先问你胡不胡，不胡才自动进行/], not: [/(偎|提|跑)[^。；]{0,6}(一定|总是|永远)自动/] },
  priority: { must: [/先问谁能胡；没人胡，能跑的人自动跑；再问谁能碰；最后才问谁能吃/, /胡最大，其次是碰，吃排在最后/], not: [/先问谁能(吃|碰)/, /吃(最大|优先)/] },
  multihu: { must: [/这个游戏里按座次一家一家问/, /翻出的牌，先问翻牌的人，再问他的下家、下下家；打出的牌，从打牌人的下家问起/, /翻出的牌，先说“胡”的人胡，后面的不再问；打出的牌，说“胡”的都胡（一炮多响）/], not: [/打出的牌，先问打牌的人/, /(?<!翻出的牌，)先说“胡”的人胡/, /翻出的牌[^。；]{0,12}(都胡|一起胡)/] },          // 打出的牌一炮多响（祁东默认开，课里的例子按祁东），翻出的牌仍是先说胡的人胡
  dealti: { must: [/手里有四张一样的，自动亮成提，不用翻牌/], not: [/四张一样[^。；]{0,8}(可以|要)?不提/] },
  dealer2ti: { must: [/庄家不补牌也不打牌，直接轮到下家翻牌/], not: [/(?<!不是)庄家[^。；，]{0,6}(补一张|补牌再打)/] },          // “闲家（不是庄家的人）补一张牌”里的“庄家”不算
  fan2ti: { must: [/闲家（不是庄家的人）补一张牌/], not: [/闲家[^。；]{0,6}不补/, /不是庄家的人[^。；]{0,4}不补/] },
  firstdealer: { must: [/第一局的庄家是随机的/], not: [/第一局[^。；]{0,8}(固定|一定是|总是)/, /第一局[^。；]{0,8}(是你|你来?(坐|当)庄|你是庄家)/, /第一局[^。；]{0,8}(是|由)(电脑|对手|下家|上家|对家)/] },          // 防第 5 课 #7 改成“第一局的庄家是你”
  chou: { must: [/自己打出或翻出的牌，不管没人要还是被别人拿走，这一局里你都不能再吃、碰同样的牌/], not: [/自己打出[^。；]{0,16}(?<!不)(可以|能)再?(吃|碰)/] },
  chou2: { must: [/你按“过”放过的牌，这一局里同样的牌不能再吃；放过不碰的牌，同样的牌不能再碰/, /大字 叁 还能吃/], not: [/放过的牌[^。；]{0,10}(?<!不)(可以|能)再(吃|碰)/] },
  bipai: { must: [/手里如果还有同样的牌，也要一起吃进去，这叫比牌；凑不成句子，就不能吃/], not: [/比牌[^。；]{0,8}(可以不|不用|不必)/] },
  guohu: { must: [/放过一次胡之后，这一局里胡息没有比放过的那次高，就不会再问你胡不胡/, /要比放过的那次高，才会再问你/], not: [/放过[^。；]{0,12}(随时|还能再胡)/] },
  sishou: { must: [/这叫死手：这一局不能胡、不能吃碰，但照常翻牌/, /桌上的偎、提、跑照样自动进行/], not: [/死手[^。；]{0,10}(?<!不)(能胡|可以胡|能吃|能碰)/] },
  mingpaoptr: { must: [/有的玩法还有“打明跑”，第二层讲/], not: [/打明跑[^。；]{0,8}(是|就是)/] },
  doors: { must: [/手里凑成的门子/, /桌上亮出来的牌/], not: [/(吃|碰|偎|提|跑)[^。；，]{0,4}(是|叫)门子/] },
  xiajia: { must: [/下一个轮到的人叫下家/], not: [] },
  anyone: { must: [/胡和碰，谁都可以拿牌/], not: [/(胡|碰)[^。；，]{0,6}只有[^。；，]{0,6}下家/] },
  afterclaim2: { must: [/吃或碰之后/, /没人要就从他的下家翻/], not: [/吃或碰之后[^。]{0,16}翻牌人的下家/] },
  dealer: { must: [/谁胡了，下一局谁坐庄/, /黄牌（没人胡）不换庄/], not: [/黄牌[^。；]{0,6}(?<!不)换庄/] },
  deckdef: { must: [/牌墩（还没翻的牌叠成的一摞）/], not: [] },
  discarddef: { must: [/弃牌（没人要的牌，放在各自面前）/, /落进你的弃牌/], not: [] },
  paochoice: { must: [/另外，开局页的“跑牌自动进行”开关关掉后，跑也由你决定（偎、提不变）/], not: [/(默认|平时|一开始)[^。；]{0,8}(问你|自己决定)/, /(偎|提)[^。；]{0,6}(也)?可以(改成)?自己决定/] },
  fangpao: { must: [/别人打出的牌被胡，叫放炮/, /“放炮”开关关掉，就只能胡牌墩翻出的牌/], not: [/放炮[^。；]{0,8}(翻出的牌被胡|自己打出)/] },
  buttons: { must: [/胡是胡牌/, /过是不要这张牌/, /碰和吃第 4 课讲/], not: [/过是[^。；，]{0,3}(胡牌|吃牌|碰牌)/] },
  no_mt: { must: [/祁东按囤数和名堂算、有名堂/, /冷江按放炮罚算、有名堂/], not: [/这个游戏现在按几胡几分算，没有名堂/, /祁东[^。；]{0,10}没有名堂/, /几胡几分/] },          // 第二层最后两页说“这个游戏”的做法：两种玩法各说各的
  startsw: { must: [/开局页能改的开关：/, /用开局页上的开关/], not: [/开局页[^。；]{0,12}翻醒/, /翻醒[^。；]{0,12}开局页/, /这几项在开局页可以自己改/, /把“放炮”关掉/] },          // 开局页上能改的是这四个开关，翻醒不在里面（startswitches；SW_WANT 和 checkSwitchText 把课里列的和 ui.js 里画的逐个对一遍）
  ownfirst: { must: [/这个游戏里还有一条：翻牌的人自己必须偎或提时，别人哪怕能胡这张牌，也不被问胡/, /翻牌的人自己必须偎或提时除外：他能胡，就只问他，他胡就他赢；他不胡，别人就都不问了/, /翻牌的人自己偎、提时，别人不被问胡/], not: [/别人[^。；，]{0,8}(能胡|可以胡)[^。；，]{0,8}(先|会|要)(被)?问胡/, /翻牌的人自己[^。；，]{0,10}(偎|提)[^。；]{0,12}别人[^。；，]{0,6}(先|会|要)被?问胡/] },          // 翻牌人自己必须偎、提时的例外：三处各说一遍，各钉一句
  duijia: { must: [/对家（坐在你对面的一位）/], not: [/对家[^。；，]{0,6}(下家|上家|旁边)/] },
  musthu: { must: [/放炮必胡（别人打出的牌能胡就必须胡，放炮开着才有这个开关）/], not: [/放炮必胡[^。；]{0,8}(翻出的牌|牌墩)/] },
  weiting: { must: [/没听牌的人给每一家听牌的人各付 1 分，叫未听罚符/, /大家都听或都不听，谁也不付/, /听牌：再来一张牌就能胡/, /黄牌另算未听罚符/], not: [/罚福/, /(?<!没)听牌的(人)?(给|付)/] },
  lj_mt2: { must: [/一点珠（红字只有一张）/, /一块匾（红字全在同一个门子里，这个门子全红，不是将）/], not: [/一点珠（红字只有[二两三四五六七八九十]/] },          // 汉字写的数也钉住（ljmt2：一点珠 = 恰好 1 张红字；全红的门子是将（一对）不算一块匾）
  lj_shape: { must: [/庄家多一张/], not: [/庄家多[二两三四]张/] },          // modeshape：庄家比闲家多一张
  lj_peel: { must: [/三人胡息 100、30、40，结果 \+130、−80、−50/], not: [] }          // 当地打法的算例是三人（ljpeel 用 3 个人算）
};
// 前三课的每处文字小改，钉在它所在的那一步（“课号-第几步”）：这句话被改没了就红（短语，不是整段逐字比对）
const STEP_PHRASES = {
  'tiles#2': [/手里凑成的门子有三种/],
  'tiles#7': [/手里凑成的门子是三张一组/],
  'goal#1': [/起胡线（胡牌至少要有的胡息数）/],
  'goal#2': [/碰、偎、提、跑也有胡息（它们是桌上亮出来的牌，第 4 课讲）/],
  'goal#6': [/胡是胡牌，过是不要这张牌，碰和吃第 4 课讲/],
  'goal#7': [/还要多一对一样的牌当将，第 4 课讲/],
  'melds#1': [/偎和提亮出来时只翻开一张，其余盖着/],
  'melds#5': [/上家（排在你前面的一位）翻出了 三/],
  'melds#6': [/必须偎：三张亮在桌上，自动进行/, /偎之后，还要打一张牌/],
  'melds#7': [/碰着的，自己翻出第四张是跑，不是提/, /第一个提或跑之后，还要打一张牌，第二个起不用/],
  'melds#8': [/跑之后也要打一张牌（第二个提或跑起不用）/],
  'melds#9': [/有提或跑时，胡牌还要多一对一样的牌当将/],
  'melds#10': [/碰：一对加别人的一张/, /吃：两张加一张凑门子/, /偎：自己翻出，手里有一对/, /提、跑：四张一样/],
  'priority#6': [/平时庄家先打一张牌；起手有两个提就不一样/],
  'round#1': [/下一个轮到的人叫下家/, /谁胡了，下一局谁坐庄；黄牌（没人胡）不换庄/],
  'round#2': [/牌墩（还没翻的牌叠成的一摞）/],
  'round#3': [/胡和碰，谁都可以拿牌/, /翻出的牌，翻牌人自己和他的下家能吃/, /别人打出的牌，只有下家能吃/, /叫放炮/, /弃牌（没人要的牌，放在各自面前）/, /吃或碰之后，那个人打一张牌/],
  'round#4': [/没人要它，就落进你的弃牌/]
};
// 按位置钉住的句子（PR #14、#8 里试过的许多改法以前都不红：句子只被钉在一处、答对答错的提示内容没人读、场景和正文的对应没核对）。
// 键：“课 id#第几步 字段”。字段：text（正文各段连起来）、title、ok（答对的话）、hint、compare（对比卡所有格子）、wrong.键（点错这个选项的提示）。
// must：这个位置的文字里必须有；not：一次也不能有（短语，不是整段逐字比对：换个说法不红，意思改了就红）。
// PHRASES 看“用到这条断言的所有步骤合起来”，STEP_PHRASES 看“这一步所有会显示的字”：同样的话在别处、或同一步的别的字段里还有一句，它们就红不了；SPOTS 只看这一个位置。
// 数（每人几张、起胡线、胡息表）都用上面写死的 MODES_WANT、HU_WANT 和独立的 COMBOS 拼出来，不抄课里的话。
const MQ = MODES_WANT.qidong, ML = MODES_WANT.lengjiang;
const HU_SENT = (() => { const h = (s) => comboOf(tl(s)).hu; if (h('一二三') !== h('二七十') || h('壹贰叁') !== h('贰柒拾') || h('三四五') !== 0 || h('三三叁') !== 0) throw new Error('the combo table does not fit the sentence of lesson 2'); return '一二三、二七十小字 ' + h('一二三') + '，壹贰叁、贰柒拾大字 ' + h('壹贰叁') + '，坎小字 ' + HU_WANT.kan[0] + ' 大字 ' + HU_WANT.kan[1] + '，其余一句话和绞牌 ' + h('三四五'); })();
const SPOTS = {
  // 第 1 课
  'tiles#3 text': { must: [/二七十[^。；]{0,12}也是一句话/], not: [/不是一句话/] },
  'tiles#4 text': { must: [/同一个数字，大字小字混在一起/], not: [/同一种字，大字小字/] },
  // 第 2 课
  'goal#5 text': { must: [new RegExp('祁东六胡抢[^。；]{0,4}' + MQ.minHu + ' 胡息'), new RegExp('冷江字牌[^。；]{0,4}' + ML.minHu + ' 胡息'), new RegExp('每人 ' + ML.deal + ' 张')], not: [] },
  'goal#6 wrong.peng': { must: [/只有一张 三，碰不了/], not: [/有两张|可以碰|能碰/] },
  'goal#7 text': { must: HU_SENT.split('，').map((x) => new RegExp(x)), not: [] },          // 胡息表那句，每一段的数从独立的 COMBOS 和 HU_WANT 来
  // 第 3 课
  'round#1 text': { must: [new RegExp('祁东六胡抢每人发 ' + MQ.deal + ' 张'), new RegExp('共 ' + (MQ.deal + 1) + ' 张'), new RegExp('冷江字牌每人 ' + ML.deal + ' 张，庄家 ' + (ML.deal + 1) + ' 张')], not: [] },
  'round#4 text': { must: [/手机上也可以把牌往上划/], not: [/电脑上[^。；]{0,6}(划|往上)/] },
  'round#5 compare': { must: [new RegExp('祁东每人 ' + MQ.deal + ' 张，庄家 ' + (MQ.deal + 1) + ' 张')], not: [] },
  'round#6 compare': { must: [/有提或跑时，再多一对一样的牌/], not: [/有(偎|碰|吃)[^。；）]{0,6}(再|还要)多一对/, /三张一样的牌/] },
  'round#7 text': { must: [/一句话要同一种字/], not: [/不分花色/, /大字小字不分/] },
  // 第 4 课
  'melds#6 text': { must: [/手里正好有一对一样的，必须偎/], not: [/手里[^。；]{0,6}(三|四)张[^。；]{0,8}必须偎/] },          // V03
  // 第 5 课
  'priority#1 text': { must: [/只有一个例外/, /^偎、提、跑是强制的，条件一到就自动进行，不问你；只有一个例外，下一步讲。/, /吃、碰、胡可选：牌桌会问你/], not: [/没有(什么|任何)?例外/, /无例外/, /(吃|碰|胡)是强制的/] },          // 第一句整句钉在段首（“偎、提、跑”换成别的、“强制”换成“可选”都红）          // （第三句“另外，开局页的……”由 PHRASES.paochoice 钉）
  'priority#2 text': { must: [/能胡就先问你胡不胡/], not: [] },
  'priority#2 wrong.pass': { must: [/按“过”就是不胡/], not: [/过”就是胡|过就是胡/] },          // V12
  'priority#3 text': { must: [/翻牌的人自己必须偎或提时，别人哪怕能胡这张牌，也不被问胡/], not: [] },
  'priority#4 text': { must: [/对家（坐在你对面的一位）/, /你手里有 四五，能吃/, /下家手里有两张 三，能碰/, /对家（坐在你对面的一位）的牌正好能胡/], not: [] },          // 谁能做什么（checkPickText 再按这三句算出牌归谁，和答案对）
  'priority#4 ok': { must: [/先问能胡的，对家胡了，牌就是他的/, /他要是不胡，才轮到下家碰，最后才是你吃/], not: [] },
  'priority#4 wrong.s0': { must: [/吃排在最后/], not: [/最前|吃(最大|优先)|先轮到你/] },          // V08
  'priority#4 wrong.s1': { must: [/碰比吃先/, /胡比碰还先/], not: [/吃比碰先/] },
  'priority#5 text': { must: [/翻牌的人自己必须偎或提时除外：他能胡，就只问他，他胡就他赢；他不胡，别人就都不问了/], not: [/他不胡[^。；]{0,8}(再|才|接着|就)问(别人|下家|他的下家)/, /他胡[^。；，]{0,6}(不算|别人赢|也不赢)/] },          // 例外的两半都写（引擎 react：翻牌人能胡先问他，胡了他赢；不胡就偎、提，别人不问）
  'priority#7 text': { must: [/第一局的庄家是随机的/], not: [/第一局[^。；]{0,8}(是你|你来?(坐|当)庄|你是庄家)/] },
  'priority#8 text': { must: [/能胡的牌，先问你胡不胡/, /翻牌的人自己偎、提时，别人不被问胡/, /几家想要同一张牌：先胡，再自动跑，再碰，最后吃；/], not: [/先(吃|碰|自动跑)，/, /最后(胡|碰)/] },
  // 第 6 课
  'pitfalls#2 wrong.ask': { must: [/不能再吃/], not: [/碰/] },
  'pitfalls#2 ok': { must: [/不能再吃、碰同样的牌/], not: [/(?<!不)(可以|能)再?碰/] },          // 自己打出或翻出的牌，吃、碰都不行
  'pitfalls#3 wrong.no': { must: [/大字 叁 是另一种牌/], not: [/同一种牌|同样的牌/] },          // V09
  'pitfalls#3 ok': { must: [/只有同样的那种牌才不能再吃/, /大字 叁 还能吃/], not: [/叁 也不能吃/] },
  'pitfalls#5 text': { must: [/胡息还是一样/], not: [/胡息(更高|变高|高了|增加|变多|比[^。；，]{0,4}高)/] },
  'pitfalls#6 text': { must: [/别人翻出了第四张/], not: [/自己翻出/] },          // 补：第四张是别人翻出来的（死手的人自己翻出来是提）
  'pitfalls#6 ok': { must: [/偎着的 五 自动变成跑/], not: [/变成提/] },          // V11
  'pitfalls#6 wrong.no': { must: [/这张牌自动跑/], not: [/自动提/] },
  'pitfalls#7 text': { must: [/自己打出、翻出的牌不能再吃、碰；/, /放过的牌不能再吃（放过不碰的牌也不能再碰）/], not: [/放过的牌[^。；（]{0,6}不能再吃[、，]\s*(不能再)?碰/] },          // 放过吃只禁吃，放过碰只禁碰
  // 第二层（开局页的开关）
  'lengjiang#2 text': { must: [/开局页上的开关/, /放炮、打明跑和你们家的打法不同，就用开局页上的开关改；翻醒没有开关，改不了/], not: [/把“放炮”关掉|把放炮关掉/, /翻醒[^。；]{0,10}(?<!不)(能改|可以改)/] },          // 能用开关改的是放炮、打明跑；翻醒没有开关（开局页画了哪几个开关，checkSwitchText 读 ui.js 对）
  'modes#3 text': { must: [/放炮必胡（别人打出的牌能胡就必须胡，放炮开着才有这个开关）/, /跑牌自动进行（关掉就先问你跑不跑）/], not: [/放炮必胡[^。；]{0,30}(一直|总是|随时|任何时候|什么时候都|都能改|都可以改)/, /放炮关着[^。；）]{0,6}(也|还)(有|能)/] }          // 必胡开关只在放炮开着时才画；跑牌自动进行有一句解释
};
// 术语第一次出现的地方要有一句话解释：从第一课往下，第一个用到这个词的步骤必须是 at，那一步的说明卡里有 def，而且词在说明卡里第一次出现就在 def 里面
const TERMS = [
  { term: '臭牌', at: 'pitfalls#1', def: /（这两种叫臭牌）/ },
  { term: '对家', at: 'priority#4', def: /对家（坐在你对面的一位）/ },
  { term: '闲家', at: 'priority#6', def: /闲家（不是庄家的人）/ }
];
// 开局页（ui.js startHtml）上的开关，按画的顺序：[data-act, 短名]。短名取标签里括号中的（“别人打出的牌也能胡（放炮）：开”→ 放炮），没有括号取冒号前面的
const SW_WANT = [['fang', '放炮'], ['must', '放炮必胡'], ['multi', '一炮多响'], ['cap', '放炮封顶'], ['ming', '打明跑'], ['paoauto', '跑牌自动进行']];
const MULTI_ONLY_WITH_FANG = /\(U\.fang \? '<button class="chip tog" data-act="multi"[^\n]*?<\/button>' : ''\)/.test(UI);          // 一炮多响开关也写在 (U.fang ? '<button …>' : '') 里
const MUST_ONLY_WITH_FANG = /\(U\.fang \? '<button class="chip tog" data-act="must"[^\n]*?<\/button>' : ''\)/.test(UI);          // 必胡开关写在 (U.fang ? '<button …>' : '') 里：放炮关着不画
const PIT_THINGS = [['自己打出或翻出的牌', '臭牌'], ['放过的牌（这两种叫臭牌）', '臭牌'], ['吃牌时手里有同一张（比牌）', '比牌'], ['放过的胡（过胡）', '过胡'], ['没牌可打（死手）', '死手']];          // 第 6 课第 1 步列的五件事，和它对应的练习步标题冒号前面的词
const START_SW = Array.from(UI.matchAll(/data-act="(\w+)" (?:role="switch" aria-checked="' \+ U\.\w+ \+ '"|aria-label="放炮封顶 [^>]*)>([^：']+)：/g)).map((m) => [m[1], (m[2].match(/（([^）]+)）/) || [0, m[2]])[1]]);
// FACT 自己的 text（课里不显示，是“这条断言说什么”的记录，出处的核对按它来）：关键的短语要钉住。例如把 startsw 的 text 里“放炮必胡”改成“翻醒”，以前没有任何检查读它
const FACT_TEXT = {
  startsw: { must: [new RegExp(SW_WANT.map((x) => x[1]).join('、') + '六项'), /放炮必胡只在放炮开着时才有，一炮多响也是/, /放炮封顶也是而且只有冷江有，在 100 和 200 之间换/, /跑牌自动进行和放炮无关/, /选玩法时六项回到该玩法的默认值/], not: [/三项|四项|五项/, /翻醒/] },
  ownfirst: { must: [/翻牌的人自己必须偎或提（手里有一对或三张，或桌上已经偎着）/, /他先看自己胡不胡，不胡就马上偎、提/, /别人哪怕能胡这张牌，也不被问胡（碰、吃也不问）/], not: [] },
  duijia: { must: [/四人局里坐在你对面的人（座位隔一个）/, /三人局没有对家/], not: [] },
  musthu: { must: [/开着时，别人打出的牌你能胡就直接胡，不问你/, /牌墩翻出的牌还是问/], not: [] },
  paochoice: { must: [/关掉后，跑不再自动，轮到能跑时牌桌问你要不要跑（偎和提仍然自动）/], not: [/偎和提[^。；]{0,6}(也|都)(不再)?(问|由你)/] }
};
// 一个“手里 ＋ 翻出 → 亮出来的”场景让引擎真走一遍：生成的亮牌（种类、牌、胡息）必须和画的一样；“自己翻出”只在自己翻时才写
async function flowByEngine(where, fl) {
  eq(where + ' flow shape', fl.map((x) => (typeof x === 'string' ? x : x.meld ? 'meld' : 'cards')), [fl[0].meld ? 'meld' : 'cards', '＋', 'cards', '→', 'meld']);
  const X = fl[0], B = fl[2], M = fl[4].meld, t = tl(B.cards)[0], own = /自己/.test(B.cap), want = tl(M.cards).sort((a, b) => a - b);
  eq(where + ' flow: one card is flipped', tl(B.cards).length, 1);
  const seat = X.meld ? { hand: junk(14 - KIND_N[X.meld.kind], t), melds: [mk(X.meld.kind, X.meld.cards[0])] } : { hand: X.cards + junk(14 - tl(X.cards).length, t) };
  const r = rig({ 0: seat }, { peng: () => true, chi: (p, pl) => pl[0] });
  await r.g.react(own ? 0 : 3, t, 'flip');
  const ms = r.g.players[0].melds, got = ms[ms.length - 1];
  eq(where + ' flow: what the engine makes of it', got && [got.kind, got.cards.slice().sort((a, b) => a - b), got.hu], [M.kind, want, TU.meldOf(M).hu]);
  eq(where + ' flow: 自己翻出 is written exactly when the player flips (偎, 提)', own, M.kind === 'wei' || M.kind === 'ti');
}
// 亮牌的数据：种类、牌数、胡息都对（碰和偎三张、提和跑四张，同一张牌；吃是一句话、二七十或绞牌，胡息和独立的表一致）
function meldSpec(where, m) {
  const t = tl(m.cards), n = KIND_N[m.kind];
  if (['chi', 'peng', 'wei', 'ti', 'pao'].indexOf(m.kind) < 0) return fail(where, 'meld kind ' + m.kind);
  if (m.kind === 'chi') { const c = classify(t), x = comboOf(t); if (!c || c.kind === 'kan' || !x) return fail(where, m.cards + ' is not a 吃'); eq(where + ' 吃 ' + m.cards + ' 胡息', m.hu, x.hu); eq(where + ' 吃 ' + m.cards + ' 胡息 (classify)', m.hu, c.hu); }
  else { eq(where + ' ' + m.kind + ' ' + m.cards, [t.length, allSame(t), m.hu === undefined], [n, true, true]); eq(where + ' ' + m.kind + ' ' + m.cards + ' 胡息', TU.meldOf(m).hu, HU_WANT[m.kind][big(t[0])]); }
}

// 检查函数（FACTS 里 engine 字段指向这里的名字）-------------------------------------------------
const noop = { askHu: async () => false, askPeng: async () => false, askChi: async () => null, askDiscard: async (p, o) => o[0] };
async function tryHu(handStr, c, mode) {          // 用引擎自己的 tryHu：不够起胡线时不会问胡
  const asked = []; const g = new E.Game(Object.assign({}, noop, { askHu: async (p, h) => { asked.push(h.hu); return true; } }), { mode: mode || 'qidong' });
  g.deck = [0, 0, 0, 0, 0]; const p = g.players[0]; p.hand = hand0(handStr); p.melds = []; p.passedHu = 0; p.dead = false;
  const r = await g.tryHu(0, tl(c)[0], 'flip', 1);
  return { asked, won: !!(r && r.win), hu: r && r.win ? r.win.h.hu : null };
}
// ---- 脚本化的牌局：给座位摆好手牌和亮牌，让引擎走一步（react），记录它问了谁、问了什么（回答默认都是“不要”）----
const KIND_N = { peng: 3, wei: 3, ti: 4, pao: 4 };
const mk = (kind, ch) => { const t = tl(ch)[0]; return { kind, t, cards: Array(KIND_N[kind]).fill(t), hu: HU_WANT[kind][big(t)] }; };      // 亮着的牌，胡息用上面写死的表
const NEIGH = (c) => { const r = new Set([c]); COMBOS.forEach((x) => { if (x.g.indexOf(c) >= 0) x.g.forEach((t) => r.add(t)); }); return r; };       // 能和 c 凑成门子的牌（独立的表）
const junk = (n, c) => { const bad = NEIGH(c), ok = [...Array(20).keys()].filter((t) => !bad.has(t)), out = []; if (n > ok.length * 2) throw new Error('not enough unrelated cards'); for (let i = 0; i < n; i++) out.push(nm(ok[i % ok.length])); return out.join(''); };      // n 张和 c 凑不成任何门子的牌：先每种一张，不够再每种第二张（冷江一手 20 张用得上），不会出现三张一样
function rig(seats, o) {
  o = o || {}; const asked = [];
  const io = {
    askHu: async (p, h, c) => { asked.push({ q: 'hu', p, c, hu: h.hu }); return !!(o.hu && o.hu(p)); },
    askPeng: async (p, c) => { asked.push({ q: 'peng', p, c }); return !!(o.peng && o.peng(p)); },
    askChi: async (p, c, plans) => { asked.push({ q: 'chi', p, c }); return o.chi ? o.chi(p, plans) : null; },
    askPao: async (p, c, kind) => { asked.push({ q: 'pao', p, c, kind }); return !!(o.pao && o.pao(p)); },          // 只在 paoAuto 关掉时才会被问到
    askDiscard: async (p, opts) => opts[0]
  };
  const g = new E.Game(io, { mode: o.mode || 'qidong', huDiscard: o.huDiscard, paoAuto: o.paoAuto, mustHuDiscard: o.mustHuDiscard, multiHu: o.multiHu });
  g.deck = Array(40).fill(0).map((_, i) => i % 20);          // 谁也不该补张；真补了，手牌张数的检查会看到
  for (let i = 0; i < g.n; i++) { const p = g.players[i], x = seats[i] || {}; p.hand = hand0(x.hand || ''); p.melds = (x.melds || []).map((m) => Object.assign({}, m, { cards: m.cards.slice() })); p.discards = []; p.noChi = new Set(); p.noPeng = new Set(); p.passedHu = 0; p.dead = false; p.mingpao = false; }
  return { g, asked, q: (kind) => asked.filter((a) => a.q === kind).map((a) => a.p) };
}
// 座位 0 是“你”；座位 3 是你的上家（你是他的下家）；座位 2 是对家。每个情形手牌都凑满 14 张（亮牌也算）
const SC = {
  async peng(c, src, take) { const t = tl(c)[0], r = rig({ 0: { hand: c + c + junk(12, t) } }, { peng: () => take }); return { r, t, res: await r.g.react(3, t, src) }; },
  async chi(hand, c, take) { const t = tl(c)[0]; let plans = null, r = rig({ 0: { hand: hand + junk(12, t) } }, { chi: (p, pl) => { plans = pl; return take ? pl[0] : null; } }); const res = await r.g.react(3, t, 'flip'); return { r, t, res, plans }; },
  async wei(c) { const t = tl(c)[0], r = rig({ 0: { hand: c + c + junk(12, t) } }); return { r, t, res: await r.g.react(0, t, 'flip') }; },
  async ti(c, how) { const t = tl(c)[0], r = rig({ 0: how === 'hand' ? { hand: c + c + c + junk(11, t) } : { hand: junk(11, t), melds: [mk('wei', c)] } }); return { r, t, res: await r.g.react(0, t, 'flip') }; },
  async pao(c, how, src, P) { const t = tl(c)[0], r = rig({ 0: how === 'hand' ? { hand: c + c + c + junk(11, t) } : { hand: junk(11, t), melds: [mk(how, c)] } }); return { r, t, res: await r.g.react(P == null ? 2 : P, t, src) }; }
};
// 摆好的一副牌：让 playRound 里的洗牌（从后往前，j = floor(random × (i+1))）洗出指定的牌墩，引擎真发一局。order 是先发出去的牌
// （发牌顺序：每人轮着发 deal 轮，再庄家多的那一张，之后是牌墩翻出的牌），没写满的用剩下的牌补。
function stackedRandom(order) {
  const left = Array(20).fill(4); order.forEach((t) => { if (--left[t] < 0) throw new Error('more than four of ' + nm(t)); });
  const full = order.slice(); for (let t = 0; t < 20; t++) for (let k = 0; k < left[t]; k++) full.push(t);
  const want = Array(80); full.forEach((t, m) => { want[79 - m] = t; });          // deck.pop() 从末尾取
  const deck = []; for (let t = 0; t < 20; t++) for (let k = 0; k < 4; k++) deck.push(t);
  const rs = [];
  for (let i = 79; i > 0; i--) { const j = deck.slice(0, i + 1).lastIndexOf(want[i]); rs[i] = (j + 0.5) / (i + 1); const x = deck[i]; deck[i] = deck[j]; deck[j] = x; }
  let i = 79; return () => rs[i--];
}
// 按摆好的牌发一局，记下前 n 个事件（“种类 + 座位 + :亮牌种类”）；hands 每人 deal 张，c0 是庄家多的一张
async function openingEvents(hands, c0, dealer, opts, n, flips) {
  const ev = [], STOP = new Error('stop');
  const g = new E.Game({ askHu: async () => false, askPeng: async () => false, askChi: async () => null, askDiscard: async (p, o) => o[0],
    event: async (type, d) => { ev.push(type + (d && d.p != null ? d.p : '') + (d && d.kind ? ':' + d.kind : '')); if (ev.length >= n) throw STOP; } }, Object.assign({ mode: 'qidong' }, opts || {}));
  g.dealer = dealer;
  const hs = hands.map((h) => tl(h)), order = []; hs.forEach((h) => { if (h.length !== g.deal) throw new Error('a dealt hand has ' + h.length + ' cards'); });
  for (let k = 0; k < g.deal; k++) for (let i = 0; i < g.n; i++) order.push(hs[i][k]);
  order.push(tl(c0)[0]); tl(flips || '').forEach((t) => order.push(t));          // flips：庄家多的那张之后，牌墩依次翻出的牌
  const saved = Math.random; Math.random = stackedRandom(order); let run;
  try { run = g.playRound(); } finally { Math.random = saved; }          // 洗牌在 playRound 的第一个 await 之前就做完了
  try { await run; } catch (e) { if (e !== STOP) throw e; }
  return { ev, g };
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
    const N = 300; let firstDiscardByDealer = 0;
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
      if (first) { if (first.type === 'discard' && first.p === D) firstDiscardByDealer++; else { if (first.quads < 2) fail('deal', 'first turn was not a discard by the dealer, quads ' + first.quads); } }
    }
    if (firstDiscardByDealer < N / 2) fail('deal', 'dealer discarded first in only ' + firstDiscardByDealer + ' of ' + N);
  },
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
  },
  // ---- 第 4 课：亮出来的牌 ----------------------------------------------------------------------
  async melds5() {        // 亮出来的牌就这五种：脚本化的每种情形都出现过，随机对局里也只出现这五种
    const seen = new Set(); let g;
    for (const r of [await SC.peng('五', 'flip', true), await SC.chi('四五', '三', true), await SC.wei('七'), await SC.ti('九', 'hand'), await SC.pao('三', 'hand', 'flip')]) r.r.g.players.forEach((p) => p.melds.forEach((m) => seen.add(m.kind)));
    eq('melds5 (scripted)', [...seen].sort(), ['chi', 'pao', 'peng', 'ti', 'wei']);
    const rnd = new Set();
    g = new E.Game({ askHu: async () => false, askPeng: async () => true, askChi: async (p, c, plans) => plans[0], askDiscard: async (p, o) => E.AI.discard(g.players[p], o), event: async (type, d) => { if (type === 'meld') rnd.add(d.kind); } }, { mode: 'qidong' });
    for (let i = 0; i < 300; i++) await g.playRound();
    eq('melds5 (random games: the only kinds that ever get shown)', [...rnd].sort(), ['chi', 'pao', 'peng', 'ti', 'wei']);
  },
  meldsum() {             // 亮出来的牌的胡息和手里凑成的门子的胡息加在一起：碰 七 1 + 吃 二七十 3 + 偎 伍 6 在桌上，手里 一二 四五六 等 三
    const melds = [mk('peng', '七'), { kind: 'chi', t: -1, cards: tl('二七十'), hu: 3 }, mk('wei', '伍')], pl = { hand: hand0('一二 四五六'), melds };
    eq('meldsum: the table part', E.shownHu(pl), 10);
    const r = E.checkHu(pl, tl('三')[0], 'flip');
    eq('meldsum: whole hand = table 10 + 一二三 3 + 四五六 0', r && r.hu, 13); eq('meldsum: 5 groups, 3 of them shown', r && r.groups.map((g) => g.kind).sort(), ['chi', 'peng', 'seq', 'seq', 'wei']);
  },
  async peng() {          // 碰：手里一对 + 别人翻出或打出同一张；可选；三张亮在桌上；小字 1、大字 3
    for (const [c, hu] of [['五', 1], ['伍', 3]]) for (const src of ['flip', 'discard']) {
      const w = await SC.peng(c, src, true), t = w.t, m = w.r.g.players[0].melds;
      eq('peng ' + c + ' ' + src + ': asked only seat 0, only about 碰', w.r.asked.map((a) => a.q + a.p), ['peng0']);
      eq('peng ' + c + ' ' + src + ': the meld', m.map((x) => [x.kind, x.cards.join(), x.hu]), [['peng', [t, t, t].join(), hu]]);
      eq('peng ' + c + ' ' + src + ': the pair left the hand', w.r.g.players[0].hand[t], 0); eq('peng ' + c + ' ' + src + ': then a discard is due', [w.res.type, w.res.p], ['discard', 0]);
      const n = await SC.peng(c, src, false);          // 可选：不碰就什么也不发生
      eq('peng ' + c + ' ' + src + ': declined, no meld', n.r.g.players[0].melds.length, 0); eq('peng ' + c + ' ' + src + ': declined, the pair stays', n.r.g.players[0].hand[n.t], 2);
    }
  },
  async chi() {           // 吃：手里两张 + 桌上那张，一句话、二七十、绞牌；可选；胡息按成的门子
    const cases = [['四五', '三', '三四五', 0], ['一二', '三', '一二三', 3], ['壹贰', '叁', '壹贰叁', 6], ['二十', '七', '二七十', 3], ['贰拾', '柒', '贰柒拾', 6], ['三叁', '三', '三三叁', 0]];
    for (const [hand, c, group, hu] of cases) {
      const w = await SC.chi(hand, c, true), m = w.r.g.players[0].melds, want = tl(group).sort((a, b) => a - b);
      eq('chi ' + group + ': one plan of one group (no 比牌)', w.plans.map((pl) => pl.map((g) => g.slice().sort((a, b) => a - b).join())), [[want.join()]]);
      eq('chi ' + group + ': asked only seat 0, only about 吃', w.r.asked.map((a) => a.q + a.p), ['chi0']);
      eq('chi ' + group + ': the meld', m.map((x) => [x.kind, x.cards.slice().sort((a, b) => a - b).join(), x.hu]), [['chi', want.join(), hu]]);
      eq('chi ' + group + ': then a discard is due', [w.res.type, w.res.p], ['discard', 0]);
      const n = await SC.chi(hand, c, false);
      eq('chi ' + group + ': declined, no meld', n.r.g.players[0].melds.length, 0); eq('chi ' + group + ': declined, the hand stays', n.r.g.players[0].hand.reduce((a, b) => a + b, 0), 14);
    }
  },
  async chiwho() {        // 谁能吃：翻出的牌——翻牌人自己和他的下家；打出的牌——只有下家。四人局和三人局
    for (const mode of ['qidong', 'lengjiang']) { const n = MODES_WANT[mode].n;
      for (let P = 0; P < n; P++) for (const src of ['flip', 'discard']) {
        const seats = {}; for (let i = 0; i < n; i++) seats[i] = { hand: '四五 九 十 壹 贰 叁' };      // 每个座位都有 四五，三 来了都能吃
        const r = rig(seats, { mode }); await r.g.react(P, tl('三')[0], src);
        eq('chiwho ' + mode + ' ' + src + ' by seat ' + P + ': who was asked about 吃', r.q('chi'), src === 'flip' ? [P, (P + 1) % n] : [(P + 1) % n]);
        eq('chiwho ' + mode + ' ' + src + ' by seat ' + P + ': nothing else was asked', r.asked.every((a) => a.q === 'chi'), true);
      } }
  },
  async wei() {           // 偎：自己翻出的牌，手里正好一对 → 必须偎，不问任何人；小字 3、大字 6；不能把这一对拆开去凑别的
    for (const [c, hu] of [['七', 3], ['柒', 6]]) {
      const w = await SC.wei(c), t = w.t, m = w.r.g.players[0].melds;
      eq('wei ' + c + ': nobody was asked anything', w.r.asked, []); eq('wei ' + c + ': the meld', m.map((x) => [x.kind, x.cards.join(), x.hu]), [['wei', [t, t, t].join(), hu]]);
      eq('wei ' + c + ': the pair left the hand', w.r.g.players[0].hand[t], 0); eq('wei ' + c + ': then a discard is due', [w.res.type, w.res.p], ['discard', 0]);
    }
    // 不能拆：七七 可以分别用在 六七八 和 七八九 里，别人翻出 七 就能胡（五六七 六七八 七八九 一二三 壹贰叁，9 胡息）；自己翻出 七 就不行，必须偎
    const split = '六七八 七八九 五六 一二三 壹贰叁', t = tl('七')[0];
    let r = rig({ 0: { hand: split } }, { hu: () => true }); const win = await r.g.react(1, t, 'flip');
    eq('wei: the same hand wins when ANOTHER seat flips 七', [r.asked.map((a) => a.q + a.p), win.win && win.win.type, win.win && win.win.h.hu], [['hu0'], 'win', 9]);
    r = rig({ 0: { hand: split } }, { hu: () => true }); const own = await r.g.react(0, t, 'flip');
    eq('wei: when seat 0 flips 七 itself the pair cannot be split: forced 偎, nobody asked', [r.asked, r.g.players[0].melds.map((x) => x.kind), own.type], [[], ['wei'], 'discard']);
  },
  async ti() {            // 提：四张一样；手里三张 + 自己翻出，或桌上偎着的 + 自己翻出；强制；小字 9、大字 12
    for (const [c, hu] of [['九', 9], ['玖', 12]]) for (const how of ['hand', 'wei']) {
      const w = await SC.ti(c, how), t = w.t, m = w.r.g.players[0].melds;
      eq('ti ' + c + ' ' + how + ': nobody was asked anything', w.r.asked, []);
      eq('ti ' + c + ' ' + how + ': the meld', m.map((x) => [x.kind, x.cards.join(), x.hu]), [['ti', [t, t, t, t].join(), hu]]);
      eq('ti ' + c + ' ' + how + ': none left in the hand, then a discard is due', [w.r.g.players[0].hand[t], w.res.type, w.res.p], [0, 'discard', 0]);
    }
  },
  async pao() {           // 跑：别人翻出或打出的牌，正好是你桌上偎的第四张，或你手里三张的第四张；强制；小字 6、大字 9
    for (const [c, hu] of [['七', 6], ['柒', 9]]) for (const how of ['hand', 'wei']) for (const src of ['flip', 'discard']) {
      const w = await SC.pao(c, how, src), t = w.t, m = w.r.g.players[0].melds;
      eq('pao ' + c + ' ' + how + ' ' + src + ': nobody was asked anything', w.r.asked, []);
      eq('pao ' + c + ' ' + how + ' ' + src + ': the meld', m.map((x) => [x.kind, x.cards.join(), x.hu]), [['pao', [t, t, t, t].join(), hu]]);
      eq('pao ' + c + ' ' + how + ' ' + src + ': none left in the hand, then a discard is due', [w.r.g.players[0].hand[t], w.res.type, w.res.p], [0, 'discard', 0]);
    }
  },
  async paopeng() {       // 碰过的牌：别人从牌墩翻出的第四张能跑，自己翻出的也能跑；别人打出的第四张不能跑
    for (const [c, hu] of [['七', 6], ['柒', 9]]) {
      for (const [P, label] of [[2, 'flipped by another seat'], [0, 'flipped by the player itself']]) {
        const w = await SC.pao(c, 'peng', 'flip', P);
        eq('paopeng ' + c + ' ' + label + ': nobody was asked, the 碰 became a 跑', [w.r.asked, w.r.g.players[0].melds.map((x) => [x.kind, x.cards.length, x.hu])], [[], [['pao', 4, hu]]]);
      }
      const d = await SC.pao(c, 'peng', 'discard', 2), t = d.t;
      eq('paopeng ' + c + ' discarded by another seat: still a 碰, no question, the card lands in the discarder\'s discards', [d.r.asked, d.r.g.players[0].melds.map((x) => [x.kind, x.cards.length]), d.r.g.players[2].discards], [[], [['peng', 3]], [t]]);
    }
  },
  async afterforced() {   // 偎、提、跑之后：偎总要打一张；第一个提或跑要打一张；第二个提或跑起不用打（牌数不多出来）。每个情形手牌加亮牌正好 14 张，翻出或打出的牌是第 15 张
    const c = tl('七')[0], cases = [
      // [名字, 座位 0 的牌, 谁翻出或打出, 来源, 做完之后一共几个提或跑（写死）, 引擎接着做什么（写死）]
      ['偎（自己翻出，手里一对）', { hand: '七七' + junk(12, c) }, 0, 'flip', 0, 'discard'],
      ['偎（已经有一个提）', { hand: '七七' + junk(8, c), melds: [mk('ti', '九')] }, 0, 'flip', 1, 'discard'],
      ['第一个提（手里三张）', { hand: '七七七' + junk(11, c) }, 0, 'flip', 1, 'discard'],
      ['第一个提（桌上偎着的）', { hand: junk(11, c), melds: [mk('wei', '七')] }, 0, 'flip', 1, 'discard'],
      ['第一个跑（手里三张，别人翻出）', { hand: '七七七' + junk(11, c) }, 2, 'flip', 1, 'discard'],
      ['第一个跑（桌上偎着的，别人打出）', { hand: junk(11, c), melds: [mk('wei', '七')] }, 2, 'discard', 1, 'discard'],
      ['第一个跑（桌上碰着的，别人翻出）', { hand: junk(11, c), melds: [mk('peng', '七')] }, 2, 'flip', 1, 'discard'],
      ['第二个提（手里三张，已经有一个跑）', { hand: '七七七' + junk(7, c), melds: [mk('pao', '九')] }, 0, 'flip', 2, 'draw'],
      ['第二个提（桌上偎着的，已经有一个提）', { hand: junk(7, c), melds: [mk('wei', '七'), mk('ti', '九')] }, 0, 'flip', 2, 'draw'],
      ['第二个跑（手里三张，已经有一个提）', { hand: '七七七' + junk(7, c), melds: [mk('ti', '九')] }, 2, 'flip', 2, 'draw'],
      ['第二个跑（桌上偎着的，已经有一个跑，别人打出）', { hand: junk(7, c), melds: [mk('wei', '七'), mk('pao', '九')] }, 2, 'discard', 2, 'draw'],
      ['第三个跑（已经有两个，手里本来该有 15 张）', { hand: '七七七' + junk(4, c), melds: [mk('ti', '九'), mk('pao', '十')] }, 2, 'flip', 3, 'draw']
    ];
    for (const [name, seat, P, src, quads, want] of cases) {
      const r = rig({ 0: seat }, {}), pl = r.g.players[0], w = 'afterforced ' + name, isQ = (m) => m.kind === 'ti' || m.kind === 'pao', q0 = pl.melds.filter(isQ).length, start = 14 + Math.max(0, q0 - 1);
      eq(w + ': the hand starts with the cards it should hold (14, and one more for each 提或跑 after the first)', E.total(pl), start);
      const res = await r.g.react(P, c, src);
      eq(w + ': nobody was asked', r.asked, []);
      eq(w + ': the card makes one more; the cards it should hold are 14 + (提或跑的个数 − 1, at least 0)', [E.total(pl), E.target(pl, 14), pl.melds.filter(isQ).length], [start + 1, 14 + Math.max(0, quads - 1), quads]);
      eq(w + ': what happens next (seat 0 discards, or the next seat flips)', [res.type, res.p], want === 'discard' ? ['discard', 0] : ['draw', 1]);
    }
  },
  async ownhu() {         // 能胡先问胡：自己翻出的牌能让这手牌胡，引擎先问胡，不胡才自动偎、提；别人翻出或打出的牌能胡也先问胡，不胡才自动跑
    const rest = '一二三 壹贰叁 四五六 十十', c = tl('七')[0];          // 11 张：三个门子加一对将，胡息 3 + 6 + 0 = 9
    const cases = [
      // [名字, 座位 0 的牌, 谁翻出或打出, 来源, 问胡时的胡息（手算：偎 3、提 9、跑 6，加上 3 + 6）, 不胡之后自动成的亮牌]
      ['偎（自己翻出，手里一对）', { hand: '七七 一二三 壹贰叁 四五六 肆伍陆' }, 0, 'flip', 12, 'wei'],
      ['提（自己翻出，手里三张）', { hand: '七七七 ' + rest }, 0, 'flip', 18, 'ti'],
      ['提（自己翻出，桌上偎着的）', { hand: rest, melds: [mk('wei', '七')] }, 0, 'flip', 18, 'ti'],
      ['跑（别人翻出，手里三张）', { hand: '七七七 ' + rest }, 2, 'flip', 15, 'pao'],
      ['跑（别人打出，手里三张）', { hand: '七七七 ' + rest }, 2, 'discard', 15, 'pao'],
      ['跑（别人翻出，桌上偎着的）', { hand: rest, melds: [mk('wei', '七')] }, 2, 'flip', 15, 'pao'],
      ['跑（别人打出，桌上偎着的）', { hand: rest, melds: [mk('wei', '七')] }, 2, 'discard', 15, 'pao'],
      ['跑（别人翻出，桌上碰着的）', { hand: rest, melds: [mk('peng', '七')] }, 2, 'flip', 15, 'pao'],
      ['跑（自己翻出，桌上碰着的）', { hand: rest, melds: [mk('peng', '七')] }, 0, 'flip', 15, 'pao']
    ];
    for (const [name, seat, P, src, hu, kind] of cases) {
      const w = 'ownhu ' + name;
      let r = rig({ 0: seat }, { hu: (p) => p === 0 }), res = await r.g.react(P, c, src);
      eq(w + ': says 胡 → seat 0 is asked about 胡 first and only, and wins with the 胡息 worked out by hand', [r.asked.map((a) => a.q + a.p + ':' + a.hu), res.win && [res.win.winner, res.win.h.hu]], [['hu0:' + hu], [0, hu]]);
      eq(w + ': says 胡 → no meld is made from the card', r.g.players[0].melds.length, (seat.melds || []).length);
      r = rig({ 0: seat }, { hu: () => false }); res = await r.g.react(P, c, src);
      eq(w + ': says 过 → asked only about 胡, then the forced meld happens by itself, and a discard is due', [r.asked.map((a) => a.q + a.p), r.g.players[0].melds.map((m) => m.kind).filter((k) => k === kind).length, res.win || null, res.type, res.p], [['hu0'], 1, null, 'discard', 0]);
    }
  },
  async priority() {      // 同一张牌几家都想要：胡 → 跑（自动）→ 碰 → 吃。上家（座位 3）翻出 三：座位 0 手里 四五（能吃），座位 1 手里一对 三（能碰），座位 2 手里是 WINS.A（能胡）
    const t = tl('三')[0], seats = (extra) => Object.assign({ 0: { hand: '四五' + junk(12, t) }, 1: { hand: '三三' + junk(12, t) }, 2: { hand: TU.WINS.A.hand } }, extra || {});
    const run = async (st, o) => { const r = rig(st, o), res = await r.g.react(3, t, 'flip'); return { q: r.asked.map((a) => a.q + a.p), who: res.win ? 'win' + res.win.winner : r.g.players.map((p, i) => (p.melds.length ? p.melds[0].kind + i : '')).filter(Boolean).join() }; };
    eq('priority: everybody says yes: only 胡 is asked, seat 2 wins', await run(seats(), { hu: () => true, peng: () => true, chi: (p, pl) => pl[0] }), { q: ['hu2'], who: 'win2' });
    eq('priority: 胡 declined: 碰 is asked next and takes it, 吃 is never asked', await run(seats(), { hu: () => false, peng: () => true, chi: (p, pl) => pl[0] }), { q: ['hu2', 'peng1'], who: 'peng1' });
    eq('priority: 胡 and 碰 declined: 吃 is asked last', await run(seats(), { hu: () => false, peng: () => false, chi: (p, pl) => pl[0] }), { q: ['hu2', 'peng1', 'chi0'], who: 'chi0' });
    eq('priority: nobody takes it: it lands in the flipper\'s discards', await run(seats(), { hu: () => false, peng: () => false, chi: () => null }), { q: ['hu2', 'peng1', 'chi0'], who: '' });
    // 跑是自动的，在胡之后、碰和吃之前：座位 1 手里三张 三，座位 2 一对 三（能碰），座位 0 四五（能吃）
    const three = { 0: { hand: '四五' + junk(12, t) }, 1: { hand: '三三三' + junk(11, t) }, 2: { hand: '三三' + junk(12, t) } };
    eq('priority: 跑 comes before 碰 and 吃: nobody is asked, seat 1 runs', await run(three, { hu: () => true, peng: () => true, chi: (p, pl) => pl[0] }), { q: [], who: 'pao1' });
    const three2 = { 1: { hand: '三三三' + junk(11, t) }, 2: { hand: TU.WINS.A.hand } };
    eq('priority: 胡 comes before 跑: seat 2 is asked about 胡 first and wins', await run(three2, { hu: () => true }), { q: ['hu2'], who: 'win2' });
    eq('priority: ... and when 胡 is declined seat 1 runs, still without being asked', await run(three2, { hu: () => false }), { q: ['hu2'], who: 'pao1' });
  },
  async multihu() {       // 几家都能胡同一张牌：按座次一家一家问，翻出的牌从翻牌的人自己问起，打出的牌从打牌人的下家问起；翻出的牌先说“胡”的人胡牌，后面的人不再问；打出的牌说“胡”的都胡（一炮多响），冷江默认不一炮多响，也是先说“胡”的人胡
    const c = tl(TU.WINS.A.c)[0], seats = {}; for (let i = 0; i < 4; i++) seats[i] = { hand: TU.WINS.A.hand };          // 四家手里都是 WINS.A，翻出（打出）三，每家都是 6 胡息
    for (let P = 0; P < 4; P++) for (const src of ['flip', 'discard']) {
      const first = src === 'flip' ? P : (P + 1) % 4, order = [0, 1, 2, 3].slice(0, src === 'flip' ? 4 : 3).map((k) => (first + k) % 4), w = 'multihu ' + src + ' by seat ' + P + ': ';          // 写死的座次
      let r = rig(seats, { hu: () => false }); await r.g.react(P, c, src);
      eq(w + 'everybody declines: asked about 胡 in seat order', r.q('hu'), order);
      r = rig(seats, { hu: () => true }); let res = await r.g.react(P, c, src);
      // 一炮多响（祁东默认开）只管打出的牌：三家都被问到，说“胡”的都胡，离打牌人最近的那个是第一个胡牌者，下一局坐庄。翻出的牌和关掉开关时：先说“胡”的人胡，后面的不问
      const all = (x) => x.win && (x.win.winners || [x.win]).map((y) => y.winner);
      if (src === 'flip') eq(w + 'the first one asked says 胡: he wins, the others are not asked', [r.q('hu'), res.win && res.win.winner, all(res)], [[order[0]], order[0], [order[0]]]);
      else eq(w + 'everybody says 胡 to a discard: all three are asked and all three win (一炮多响); the nearest to the discarder comes first and is the next dealer', [r.q('hu'), res.win && res.win.winner, all(res), r.g.dealer], [order, order[0], order, order[0]]);
      r = rig(seats, { hu: (p) => p === order[1] }); res = await r.g.react(P, c, src);
      if (src === 'flip') eq(w + 'the first declines, the second says 胡: the second wins, the rest are not asked', [r.q('hu'), res.win && res.win.winner, all(res)], [order.slice(0, 2), order[1], [order[1]]]);
      else eq(w + 'only the second says 胡 to a discard: everybody is asked, he alone wins', [r.q('hu'), res.win && res.win.winner, all(res)], [order, order[1], [order[1]]]);
      r = rig(seats, { hu: () => true, multiHu: false }); res = await r.g.react(P, c, src);
      eq(w + '一炮多响 switched off: the first one asked says 胡, he wins, the others are not asked', [r.q('hu'), res.win && res.win.winner, all(res)], [[order[0]], order[0], [order[0]]]);
    }
    // 冷江默认不一炮多响：打出的牌也从打牌人的下家问起，先说“胡”的人胡，后面的不问。三人局，三家手里都是能胡“三”的 20 张（15 胡息）
    const lj = { hand: '一二壹贰叁贰柒拾四五六七八九肆伍陆伍陆柒' }, ljSeats = { 0: lj, 1: lj, 2: lj }, c3 = tl('三')[0], who = (x) => x.win && (x.win.winners || [x.win]).map((y) => y.winner);
    for (let P = 0; P < 3; P++) {
      const order = [1, 2].map((k) => (P + k) % 3), w = 'multihu 冷江 discard by seat ' + P + ': ';          // 写死的座次：下家、再下一家
      let r = rig(ljSeats, { mode: 'lengjiang', hu: () => true }), res = await r.g.react(P, c3, 'discard');
      eq(w + 'by default the next seat is asked first, says 胡 and wins alone; the other is not asked', [r.q('hu'), who(res), r.g.multiHu], [[order[0]], [order[0]], false]);
      r = rig(ljSeats, { mode: 'lengjiang', hu: (p) => p === order[1] }); res = await r.g.react(P, c3, 'discard');
      eq(w + 'the next seat says no, the other is asked, says 胡 and wins', [r.q('hu'), who(res)], [order, [order[1]]]);
      r = rig(ljSeats, { mode: 'lengjiang', hu: () => true, multiHu: true }); res = await r.g.react(P, c3, 'discard');
      eq(w + '一炮多响 switched on: both are asked and both win', [r.q('hu'), who(res)], [order, order]);
    }
  },
  async opening() {       // 发完牌到第一次翻牌之前：四张一样自动成提；起手两个提，庄家不补不打、闲家补一张（用摆好的牌墩，引擎真发一局）。庄家是座位 1，座位 0、2、3 是普通的牌
    const A = '三五七九贰肆陆捌拾壹叁伍柒六', B = '三五七九贰肆陆捌拾壹叁伍柒十', C = '四六八十壹叁伍柒玖贰肆陆捌拾', TI2 = '一一一一二二二二三五七九壹叁', TI1 = '一一一一二三五七九壹叁伍柒陆', TI3 = '一一一二三五七九壹叁伍柒陆六';
    const ev = async (hands, c0, opts, n) => (await openingEvents(hands, c0, 1, opts, n)).ev;
    eq('opening: nothing special: the dealer discards first', await ev([A, C, B, A.replace('六', '十')], '玖', {}, 2), ['deal', 'discard1']);
    eq('opening: 四张一样 in the dealt hand (non-dealer, seat 2) becomes a 提 by itself, before anybody flips; the dealer then discards', await ev([A, C, TI1, B], '玖', {}, 3), ['deal', 'meld2:ti', 'discard1']);
    eq('opening: the extra card of the dealer can make the 四张一样 too', await ev([A, TI3, B, C], '一', {}, 3), ['deal', 'meld1:ti', 'discard1']);
    eq('opening: 庄家起手两个提 (default): no extra card, no discard, the next seat flips', await ev([A, TI2, B, C], '玖', {}, 4), ['deal', 'meld1:ti', 'meld1:ti', 'flip2']);
    eq('opening: 庄家起手两个提 with dealerDoubleTiDraw (the other way, off by default): one extra card, then a discard', await ev([A, TI2, B, C], '玖', { dealerDoubleTiDraw: true }, 5), ['deal', 'meld1:ti', 'meld1:ti', 'buzhang1', 'discard1']);
    eq('opening: 闲家起手两个提: draws one card, then the dealer discards first', await ev([A, C, TI2, B], '玖', {}, 5), ['deal', 'meld2:ti', 'meld2:ti', 'buzhang2', 'discard1']);
    const r = await openingEvents([A, TI2, B, C], '玖', 1, {}, 4);
    eq('opening: the dealer\'s hand after two 提: 7 cards in hand and two melds of four, none of 一 or 二 left in the hand', [r.g.players[1].hand.reduce((a, b) => a + b, 0), r.g.players[1].melds.map((m) => m.cards.length), r.g.players[1].hand[0] + r.g.players[1].hand[1]], [7, [4, 4], 0]);
  },
  async firstdealer() {   // 第一局的庄家是随机的：同一种玩法新开很多局，每个座位都当过第一局的庄家（之后谁胡谁坐庄，dealer 检查已核对）
    for (const mode of Object.keys(MODES_WANT)) {
      const n = MODES_WANT[mode].n, seen = new Set(); for (let i = 0; i < 400; i++) seen.add(new E.Game(noop, { mode }).dealer);
      eq('firstdealer ' + mode + ': every seat has been the dealer of a first round, and nobody else', [...seen].sort(), [...Array(n).keys()]);
    }
  },
  async chou() {          // 臭牌：自己打出或翻出的牌（没人要，或被别人拿走），这一局里不能再吃、碰同样的牌，仍可以胡；按“过”放过的牌，同样的牌不能再吃（放过不碰的，不能再碰）；大字和小字是两种牌
    const t3 = tl('三')[0], t5 = tl('五')[0], t3b = tl('叁')[0];
    const seat = (h) => ({ 0: { hand: h + junk(14 - tl(h).length, t3) } });          // 座位 0 手里 14 张，其余的和 三 凑不成门子
    const later = async (r, P, c, src) => { r.asked.length = 0; await r.g.react(P, c, src); return r.asked.map((a) => a.q + a.p); };          // 之后又翻出（或打出）一张：引擎问了谁什么
    eq('chou control: with no history, 上家 flips 三 and seat 0 (holding 四五) is asked about 吃', await later(rig(seat('四五')), 3, t3, 'flip'), ['chi0']);
    { const r = rig(seat('四五')); await r.g.react(0, t3, 'discard');
      eq('chou own discard that nobody wants: it lands in seat 0\'s discards', r.g.players[0].discards, [t3]);
      eq('chou own discard: a 三 flipped later by 上家: seat 0 is not asked', await later(r, 3, t3, 'flip'), []);
      eq('chou own discard: a 三 discarded later by 上家: seat 0 is not asked', await later(r, 3, t3, 'discard'), []); }
    { const r = rig(seat('')); await r.g.react(0, t3, 'flip'); r.g.players[0].hand = hand0('四五' + junk(12, t3));
      eq('chou own flip that nobody wants: 上家 flips 三 later, seat 0 now holding 四五 is not asked', await later(r, 3, t3, 'flip'), []); }
    { const r = rig({ 0: seat('四五')[0], 1: { hand: '四五' + junk(12, t3) } }, { chi: (p, pl) => pl[0] }); await r.g.react(0, t3, 'discard');
      eq('chou own discard taken by seat 1 (吃): seat 1 has the 吃', r.g.players[1].melds.map((m) => m.kind), ['chi']);
      eq('chou own discard taken by someone else: a 三 flipped later by 上家: seat 0 is not asked', await later(r, 3, t3, 'flip'), []); }
    // 自己的牌也不能再碰。真打时遇不到（打出或翻出之后，同样的牌手里最多剩一张），这里把座位 0 的手牌直接换成一对 三，只为看这条记录挡不挡碰
    const pair3 = () => hand0('三三' + junk(12, t3));
    { const r = rig(seat('四五')); await r.g.react(0, t3, 'discard'); r.g.players[0].hand = pair3();
      eq('chou own discard that nobody wants: seat 0, given a pair of 三 afterwards, is not asked about 碰 when the seat across discards a 三', await later(r, 2, t3, 'discard'), []); }
    { const r = rig(seat('')); await r.g.react(0, t3, 'flip'); r.g.players[0].hand = pair3();
      eq('chou own flip that nobody wants: seat 0, given a pair of 三 afterwards, is not asked about 碰 when 上家 flips a 三', await later(r, 3, t3, 'flip'), []); }
    { const r = rig({ 0: seat('四五')[0], 1: { hand: '四五' + junk(12, t3) } }, { chi: (p, pl) => pl[0] }); await r.g.react(0, t3, 'discard'); r.g.players[0].hand = pair3();
      eq('chou own discard taken by someone else: seat 0, given a pair of 三 afterwards, is not asked about 碰 when the seat across discards a 三', await later(r, 2, t3, 'discard'), []); }
    { const r = rig(seat('四五')); await r.g.react(0, t3, 'discard'); r.g.players[0].hand = hand0('一二壹贰叁贰柒拾四五六七八九');          // 胡照样问：一二三 壹贰叁 贰柒拾 四五六 七八九
      eq('chou own discard: seat 0 can still win on a 三 flipped later by 上家', await later(r, 3, t3, 'flip'), ['hu0']); }
    { const r = rig(seat('四五'));
      eq('chou passed 吃: the first 三 asks seat 0, who says no', await later(r, 3, t3, 'flip'), ['chi0']);
      eq('chou passed 吃: the next 三 flipped: not asked', await later(r, 3, t3, 'flip'), []);
      eq('chou passed 吃: a 三 discarded by 上家: not asked', await later(r, 3, t3, 'discard'), []);
      r.g.players[0].hand = hand0('肆伍' + junk(12, t3b));
      eq('chou passed 三: the big 叁 is another card, seat 0 (holding 肆伍) is asked about 吃', await later(r, 3, t3b, 'flip'), ['chi0']); }
    { const r = rig({ 0: { hand: '五五' + junk(12, t5) } });
      eq('chou passed 碰: the first 五 asks seat 0 about 碰, who says no', await later(r, 3, t5, 'flip'), ['peng0']);
      eq('chou passed 碰: the next 五 flipped: not asked', await later(r, 3, t5, 'flip'), []);
      eq('chou passed 碰: a 五 discarded by the seat across: not asked', await later(r, 2, t5, 'discard'), []); }
    // 放过吃和放过碰分开记：放过碰的牌照样问吃，放过吃的牌照样问碰。手里 五五四六伍：吃 五 时两张 五 都要比牌（四五六、五五伍）
    { const r = rig({ 0: { hand: '五五四六伍' + junk(9, t5) } });
      eq('chou passed 碰 only: a 五 discarded by the seat across asks seat 0 about 碰 only, who says no', await later(r, 2, t5, 'discard'), ['peng0']);
      eq('chou passed 碰 only: then 上家 flips a 五: no 碰 question, but seat 0 is still asked about 吃', await later(r, 3, t5, 'flip'), ['chi0']); }
    { const r = rig({ 0: { hand: '四六' + junk(12, t5) } });
      eq('chou passed 吃 only: 上家 flips a 五, seat 0 (holding 四六) is asked about 吃, who says no', await later(r, 3, t5, 'flip'), ['chi0']);
      r.g.players[0].hand = hand0('五五' + junk(12, t5));          // 手牌直接换成一对 五，只为看放过吃的记录挡不挡碰
      eq('chou passed 吃 only: a 五 discarded later by the seat across: seat 0, now holding a pair of 五, is still asked about 碰', await later(r, 2, t5, 'discard'), ['peng0']); }
  },
  async bipai() {         // 比牌：吃牌时手里如果还有同样的牌，也要一起吃进去（每张同样的牌各凑一个门子）；凑不成，引擎不问，不能吃
    const t3 = tl('三')[0], names = (plans) => plans && plans.map((pl) => pl.map((g) => g.map(nm).join('')).sort().join('+')).sort();
    for (const [name, hand, want, groups] of [
      // [说明, 座位 0 的牌（14 张）, 引擎问了谁（写死）, 每一种吃法的门子（写死）]
      ['手里没有同样的牌：一个门子', '四五' + junk(12, t3), ['chi0'], ['三四五']],
      ['手里还有一张 三 和 一二：两个门子一起吃', '四五一二三' + junk(9, t3), ['chi0'], ['一二三+三四五']],
      ['手里还有一张 三，凑不成句子：不能吃', '四五三' + junk(11, t3), [], null],
      ['手里还有一张 三 和 二，二三四要用的 四 已经用在 三四五 里：不能吃', '四五三二' + junk(10, t3), [], null]
    ]) {
      let plans = null; const r = rig({ 0: { hand } }, { chi: (p, pl) => { plans = pl; return pl[0]; } }), res = await r.g.react(3, t3, 'flip');
      eq('bipai ' + name + ': who is asked', r.asked.map((a) => a.q + a.p), want);
      eq('bipai ' + name + ': the ways to 吃', names(plans), groups);
      if (groups) eq('bipai ' + name + ': after 吃 the table has one 吃 per group, and seat 0 discards next', [r.g.players[0].melds.map((m) => m.kind), res.type], [groups[0].split('+').map(() => 'chi'), 'discard']);
      else eq('bipai ' + name + ': nothing was eaten, the card lands in 上家\'s discards', [r.g.players[0].melds.length, r.g.players[3].discards], [0, [t3]]);
    }
  },
  async guohu() {         // 过胡：放过一次胡之后，胡息没有比放过的那次高就不再问；更高才再问。座位 0 的牌 H 听两张：十 6 胡息，拾 9 胡息
    const H = '三三七七九壹贰叁叁柒玖玖拾拾', a = tl('十')[0], b = tl('拾')[0];
    eq('guohu: the hand\'s two winning cards, worked out by the engine and by the independent checker', [E.checkHu(pl0(H), a, 'flip').hu, specHu(pl0(H), a, 'flip', true), E.checkHu(pl0(H), b, 'flip').hu, specHu(pl0(H), b, 'flip', true)], [6, 6, 9, 9]);
    const run = async (...moves) => { const r = rig({ 0: { hand: H } }, { hu: () => false }), out = []; for (const [P, c, src] of moves) { r.asked.length = 0; await r.g.react(P, c, src); out.push(r.asked.filter((x) => x.q === 'hu').map((x) => x.q + x.p + ':' + x.hu)); } return out; };
    eq('guohu: the same 胡息 again, flipped or discarded: only the first is asked', await run([3, a, 'flip'], [3, a, 'flip'], [3, a, 'discard']), [['hu0:6'], [], []]);
    eq('guohu: a lower 胡息 than the one passed (拾 9, then 十 6): not asked', await run([3, b, 'flip'], [3, a, 'flip']), [['hu0:9'], []]);
    eq('guohu: a higher 胡息 than the one passed (十 6, then 拾 9): asked again', await run([3, a, 'flip'], [3, b, 'flip']), [['hu0:6'], ['hu0:9']]);
    { const r = rig({ 0: { hand: H } }, { hu: (p) => r.asked.filter((x) => x.q === 'hu').length > 1 }); await r.g.react(3, a, 'flip'); const res = await r.g.react(3, b, 'flip');
      eq('guohu: saying 胡 the second time wins, with 9 胡息', [res.win && res.win.winner, res.win && res.win.h.hu], [0, 9]); }
  },
  async sishou() {        // 死手：轮到打牌却无牌可打的一家，本局不能胡、不能吃碰，照常翻牌，仍会被强制跑、提
    // 真发一局：座位 1 手里 七七 加四个坎，自己翻出 七，偎完手里只剩坎，没有牌可打：引擎标出死手，座位 2 照常翻牌；之后第四张 七 翻出来，座位 1 桌上的偎自动成跑
    const hands = ['五五六六八八九九十十壹壹贰贰', '七七一一一二二二三三三四四四', '壹叁肆伍陆柒捌玖拾六八九十六', '肆伍陆柒捌玖拾壹叁肆伍陆柒捌'];
    const r6 = await openingEvents(hands, '叁', 0, {}, 6, '七拾七'), r10 = await openingEvents(hands, '叁', 0, {}, 10, '七拾七');
    eq('sishou: the events: 庄家 discards, seat 1 flips 七 and 偎 it, seat 1 is dead (nothing to discard)', r6.ev, ['deal', 'discard0', 'drop0', 'flip1', 'meld1:wei', 'dead1']);
    eq('sishou: seat 1 is dead, has 12 cards in hand and none can be discarded', [r6.g.players.map((p) => p.dead), E.discardable(r6.g.players[1]), r6.g.players[1].hand.reduce((x, y) => x + y, 0)], [[false, true, false, false], [], 12]);
    eq('sishou: the round goes on: seat 2 flips, and when the 4th 七 comes up the dead seat\'s 偎 becomes a 跑 by itself', r10.ev, ['deal', 'discard0', 'drop0', 'flip1', 'meld1:wei', 'dead1', 'flip2', 'drop2', 'flip3', 'meld1:pao']);
    const t3 = tl('三')[0], t5 = tl('五')[0];
    for (const [name, hand, c, alive] of [['胡', TU.WINS.A.hand, tl(TU.WINS.A.c)[0], ['hu0', 'chi0']], ['吃', '四五' + junk(12, t3), t3, ['chi0']], ['碰', '五五' + junk(12, t5), t5, ['peng0']]]) {
      const a = rig({ 0: { hand } }, {}), d = rig({ 0: { hand } }, {}); d.g.players[0].dead = true;
      await a.g.react(3, c, 'flip'); await d.g.react(3, c, 'flip');
      eq('sishou ' + name + ' (not dead): asked', a.asked.map((x) => x.q + x.p), alive);
      eq('sishou ' + name + ' (dead): not asked at all', d.asked.map((x) => x.q + x.p), []);
    }
    { const r = rig({ 0: { hand: '', melds: [mk('wei', '五')] } }); r.g.players[0].dead = true; await r.g.react(3, t5, 'flip');
      eq('sishou: a dead seat\'s 偎 still becomes a 跑 when ANOTHER seat flips the 4th card, nobody asked', [r.asked, r.g.players[0].melds.map((m) => m.kind)], [[], ['pao']]); }
    { const r = rig({ 0: { hand: '', melds: [mk('wei', '五')] } }); r.g.players[0].dead = true; await r.g.react(0, t5, 'flip');
      eq('sishou: ... but when the dead seat flips the 4th card ITSELF it is a 提, not a 跑, and nobody is asked either (that is why lesson 6 says 别人翻出了第四张)', [r.asked, r.g.players[0].melds.map((m) => m.kind)], [[], ['ti']]); }
    { const r = rig({ 0: { hand: '一二三壹贰叁七八九十十', melds: [mk('wei', '五')] } }, { hu: () => false }); await r.g.react(3, t5, 'flip');
      eq('sishou control: a seat that is not dead, holding a winning hand, is asked about 胡 first, then the 跑 happens by itself', [r.asked.map((x) => x.q + x.p), r.g.players[0].melds.map((m) => m.kind)], [['hu0'], ['pao']]); }
  },
  async meldhu() {        // 亮出来的牌的胡息（预期值写死）：碰 1/3，偎 3/6，跑 6/9，提 9/12；吃按成的门子：一二三、二七十 3，壹贰叁、贰柒拾 6，其余 0
    eq('meldhu: HU table', E.HU, HU_WANT);
    const got = {};
    for (const [k, w] of [['peng', await SC.peng('五', 'flip', true)], ['wei', await SC.wei('七')], ['ti', await SC.ti('九', 'hand')], ['pao', await SC.pao('三', 'hand', 'flip')]]) { got[k] = [w.r.g.players[0].melds[0].hu]; }
    for (const [k, w] of [['peng', await SC.peng('伍', 'flip', true)], ['wei', await SC.wei('柒')], ['ti', await SC.ti('玖', 'hand')], ['pao', await SC.pao('叁', 'hand', 'flip')]]) got[k].push(w.r.g.players[0].melds[0].hu);
    eq('meldhu: the melds the engine really made (小字, 大字)', got, { peng: [1, 3], wei: [3, 6], ti: [9, 12], pao: [6, 9] });
    for (const [hand, c, group, hu] of [['一二', '三', '一二三', 3], ['壹贰', '叁', '壹贰叁', 6], ['二十', '七', '二七十', 3], ['贰拾', '柒', '贰柒拾', 6], ['四五', '三', '三四五', 0], ['三叁', '三', '三三叁', 0]]) eq('meldhu: 吃 ' + group, (await SC.chi(hand, c, true)).r.g.players[0].melds[0].hu, hu);
  },
  async forced() {        // 偎、提、跑强制：发生时引擎一个人也没问；吃、碰、胡可选：引擎问了，回答“不要”就什么也不发生
    for (const [name, w] of [['偎', await SC.wei('七')], ['提', await SC.ti('九', 'hand')], ['提（桌上偎着的）', await SC.ti('九', 'wei')], ['跑（手里三张）', await SC.pao('三', 'hand', 'flip')], ['跑（桌上偎着的）', await SC.pao('三', 'wei', 'discard')], ['跑（桌上碰着的）', await SC.pao('三', 'peng', 'flip')]])
      eq('forced ' + name + ': nobody was asked', w.r.asked, []);
    const p = await SC.peng('五', 'flip', false), c = await SC.chi('四五', '三', false);
    eq('forced: 碰 is asked (and can be refused)', [p.r.asked.map((a) => a.q + a.p), p.r.g.players[0].melds.length], [['peng0'], 0]);
    eq('forced: 吃 is asked (and can be refused)', [c.r.asked.map((a) => a.q + a.p), c.r.g.players[0].melds.length], [['chi0'], 0]);
    const h = rig({ 0: { hand: TU.WINS.A.hand } }, { hu: () => false }), res = await h.g.react(1, tl(TU.WINS.A.c)[0], 'flip');
    eq('forced: 胡 is asked (and can be refused)', [h.asked.filter((a) => a.q === 'hu').map((a) => a.q + a.p), res.type === 'win'], [['hu0'], false]);
  },
  // ---- 前三课补的说法：谁都能拿、吃碰之后、庄家、牌墩、弃牌、放炮、按钮 ----------------------------------
  async anyone() {        // 胡和碰不限座位：别人翻出或打出的牌，任何一个座位（四人局、三人局）手里够，就能碰；够起胡线的牌型，就能胡
    const t = tl('五')[0];
    for (const mode of ['qidong', 'lengjiang']) { const n = MODES_WANT[mode].n;
      for (let P = 0; P < n; P++) for (let Q = 0; Q < n; Q++) for (const src of ['flip', 'discard']) {
        if (Q === P) continue;
        const r = rig({ [Q]: { hand: '五五' + junk(MODES_WANT[mode].deal - 2, t) } }, { mode, peng: (p) => p === Q }); await r.g.react(P, t, src);
        eq('anyone ' + mode + ' ' + src + ' by seat ' + P + ': seat ' + Q + ' is asked about 碰, takes it', [r.q('peng'), r.g.players[Q].melds.map((m) => m.kind)], [[Q], ['peng']]);
      } }
    const c = tl(TU.WINS.A.c)[0];
    for (let P = 0; P < 4; P++) for (let Q = 0; Q < 4; Q++) for (const src of ['flip', 'discard']) {
      if (Q === P) continue;
      const r = rig({ [Q]: { hand: TU.WINS.A.hand } }, { hu: (p) => p === Q }), res = await r.g.react(P, c, src);
      eq('anyone 胡 ' + src + ' by seat ' + P + ': seat ' + Q + ' is asked, and wins', [r.q('hu'), res.win && res.win.winner], [[Q], Q]);
    }
  },
  async afterclaim2() {   // 吃或碰之后，那个人打一张牌；没人要就落进他的弃牌，之后翻牌的是他的下家（不是翻牌人的下家）
    const c = tl('五')[0];
    for (const mode of ['qidong', 'lengjiang']) { const n = MODES_WANT[mode].n;
      for (let P = 0; P < n; P++) for (const how of ['peng', 'chi']) {
        const Q = how === 'peng' ? (P + 2) % n : (P + 1) % n;          // 碰的人：隔一家；吃的人：翻牌人的下家
        const r = rig({ [Q]: { hand: (how === 'peng' ? '五五' : '四六') + junk(MODES_WANT[mode].deal - 2, c) } }, { mode, peng: (p) => p === Q, chi: (p, pl) => (p === Q ? pl[0] : null) });
        const claimed = await r.g.react(P, c, 'flip'), pl = r.g.players[Q], where = 'afterclaim2 ' + mode + ' ' + how + ' by seat ' + Q + ' of seat ' + P + '\'s flip';
        eq(where + ': the claimer has to discard', [claimed.type, claimed.p, pl.melds.map((m) => m.kind)], ['discard', Q, [how]]);
        const d = E.discardable(pl)[0]; pl.hand[d]--;
        const next = await r.g.react(Q, d, 'discard');
        eq(where + ': nobody wants it, it lands in the claimer\'s discards, and the next to flip is the claimer\'s 下家', [next.type, next.p, pl.discards], ['draw', (Q + 1) % n, [d]]);
        eq(where + ': that is not the flipper\'s 下家', next.p !== (P + 1) % n, true);
      } }
  },
  async dealer() {        // 谁胡了，下一局谁坐庄；黄牌（没人胡）不换庄：用引擎真打整局
    for (const [mode, rounds] of [['qidong', 60], ['lengjiang', 30]]) {
      let g, wins = 0, moved = 0;
      g = new E.Game({ askHu: async () => true, askPeng: async () => true, askChi: async (p, c, plans) => E.AI.chi(g.players[p], c, plans), askDiscard: async (p, o) => E.AI.discard(g.players[p], o) }, { mode });
      for (let i = 0; i < rounds; i++) {
        const before = g.dealer, r = await g.playRound();
        if (r.type === 'win') { wins++; if (r.winner !== before) moved++; eq('dealer ' + mode + ': after a win the winner is the dealer', g.dealer, r.winner); }
        else eq('dealer ' + mode + ': after a 黄牌 the dealer stays', [r.type, g.dealer], ['huang', before]);
      }
      if (wins < rounds / 3 || moved < 5) fail('dealer ' + mode, 'too few wins that changed the dealer: ' + wins + ' wins, ' + moved + ' moved');
      g = new E.Game({ askHu: async () => false, askPeng: async () => false, askChi: async () => null, askDiscard: async (p, o) => E.AI.discard(g.players[p], o) }, { mode });      // 谁也不胡：每局都是黄牌
      const d0 = g.dealer;
      for (let i = 0; i < 15; i++) { const r = await g.playRound(); eq('dealer ' + mode + ': nobody wins, 黄牌, the dealer never changes', [r.type, g.dealer], ['huang', d0]); }
    }
  },
  async deckdef() {       // 牌墩：发完牌（每人 deal 张，庄家多一张）剩下的牌；翻牌、补张每次从牌墩顶上拿一张
    for (const mode of ['qidong', 'lengjiang']) {
      const n = MODES_WANT[mode].n, deal = MODES_WANT[mode].deal; let left = null, top = null, flips = 0, g;
      g = new E.Game({ askHu: async () => false, askPeng: async () => false, askChi: async () => null, askDiscard: async (p, o) => E.AI.discard(g.players[p], o),
        event: async (type, d) => {
          if (type === 'deal') { eq('deckdef ' + mode + ': the deck after dealing', g.deck.length, 80 - n * deal - 1); }
          else if (type === 'flip' || type === 'buzhang') { eq('deckdef ' + mode + ': a ' + type + ' takes exactly one card off the deck', g.deck.length, left - 1); if (type === 'flip') { flips++; eq('deckdef ' + mode + ': the flipped card is the one that was on top', d.c, top); } }
          else eq('deckdef ' + mode + ': ' + type + ' does not touch the deck', g.deck.length, left);
          left = g.deck.length; top = g.deck[g.deck.length - 1];
        } }, { mode });
      for (let i = 0; i < 4; i++) await g.playRound();
      if (flips < 30) fail('deckdef ' + mode, 'too few flips seen: ' + flips);
    }
    // 补张：手里有两个四张一样（两提），张数比应有的少一张，引擎从牌墩顶上补一张，不多不少（随机局里很少遇到，所以单独摆）
    const evs = [], g2 = new E.Game(Object.assign({}, noop, { event: async (type) => { evs.push(type); } }), { mode: 'qidong' });
    g2.deck = [0, 1, 2, 3, 4, 5]; const p2 = g2.players[0]; p2.hand = hand0('一一一一 二二二二 三四五六七八'); p2.melds = [];
    const res = await g2.settle(0);
    eq('deckdef: 两提少一张，补张从牌墩顶上拿一张', [res, evs, g2.deck, p2.hand[5], p2.melds.map((m) => m.kind)], [null, ['meld', 'meld', 'buzhang'], [0, 1, 2, 3, 4], 2, ['ti', 'ti']]);
  },
  async discarddef() {    // 弃牌：没人要的牌（翻出的、打出的）放在翻牌人或打牌人自己面前；有人拿走的牌不进弃牌
    const t = tl('五')[0];
    for (const mode of ['qidong', 'lengjiang']) { const n = MODES_WANT[mode].n;
      for (let P = 0; P < n; P++) for (const src of ['flip', 'discard']) {
        const r = rig({}, { mode }), res = await r.g.react(P, t, src);
        eq('discarddef ' + mode + ' ' + src + ' by seat ' + P + ': the card is in that seat\'s discards, nobody else\'s', r.g.players.map((p) => p.discards), r.g.players.map((_, i) => (i === P ? [t] : [])));
        eq('discarddef ' + mode + ' ' + src + ' by seat ' + P + ': then the next seat', [res.type, res.p], ['draw', (P + 1) % n]);
      } }
    const w = await SC.peng('五', 'flip', true);
    eq('discarddef: a card somebody takes does not go to the discards', w.r.g.players.map((p) => p.discards), [[], [], [], []]);
  },
  async fangpao() {       // 放炮：别人打出的牌被胡（打出的人是“放炮”的人）；开关关掉后只能胡牌墩翻出的牌；开关在开局页
    const c = tl(TU.WINS.A.c)[0];
    for (const fang of [true, false]) for (const src of ['discard', 'flip']) {
      const r = rig({ 0: { hand: TU.WINS.A.hand } }, { hu: (p) => p === 0, huDiscard: fang }), res = await r.g.react(1, c, src), want = src === 'flip' || fang, w = res.win;
      eq('fangpao switch ' + (fang ? 'on' : 'off') + ', card ' + src + ' by seat 1: is seat 0 asked, who wins from whom', [r.q('hu'), w ? [w.winner, w.src, w.from] : null], want ? [[0], [0, src, 1]] : [[], null]);
    }
    eq('fangpao: the start page has the 放炮 switch', /data-act="fang"[^>]*>别人打出的牌也能胡（放炮）/.test(UI), true);
  },
  async paochoice() {     // 跑牌自动进行：默认自动，不问；开局页的开关关掉后问“要不要跑”，不跑就当这一家没要这张牌，偎、提不受影响
    const t = tl('五')[0], hand3 = '五五五' + junk(11, t);
    const run = async (seat, o, src, P) => { const r = rig({ 0: seat }, o), res = await r.g.react(P, t, src); return { r, res, melds: r.g.players[0].melds.map((m) => m.kind), asked: r.asked.filter((a) => a.q === 'pao').map((a) => [a.p, a.kind]) }; };
    eq('paochoice: the game starts with the 跑 automatic (MODES)', [E.MODES.qidong.paoAuto, E.MODES.lengjiang.paoAuto], [true, true]);
    const a = await run({ hand: hand3 }, {}, 'flip', 3);
    eq('paochoice: switched on (the default), three in hand and the fourth flipped: 跑 happens without a question', [a.asked, a.melds], [[], ['pao']]);
    const y = await run({ hand: hand3 }, { paoAuto: false, pao: () => true }, 'flip', 3);
    eq('paochoice: switched off, the same: the seat is asked, and a yes is a 跑', [y.asked, y.melds], [[[0, 'kan']], ['pao']]);
    const n = await run({ hand: hand3 }, { paoAuto: false, pao: () => false }, 'discard', 3);
    eq('paochoice: switched off, a no (the card is discarded by the seat before): no 跑, the card lands in front of whoever put it out and the next seat is up',
      [n.asked, n.melds, n.r.g.players[3].discards, [n.res.type, n.res.p]], [[[0, 'kan']], [], [t], ['draw', 0]]);
    const w = await run({ hand: junk(11, t), melds: [mk('wei', '五')] }, { paoAuto: false, pao: () => false }, 'flip', 2);
    eq('paochoice: switched off, a 偎 on the table and the fourth flipped by another seat: asked, a no changes nothing', [w.asked, w.melds, w.r.g.players[2].discards], [[[0, 'wei']], ['wei'], [t]]);
    const own = await run({ hand: junk(11, t), melds: [mk('wei', '五')] }, { paoAuto: false, pao: () => false }, 'flip', 0);
    eq('paochoice: switched off, the seat flips the fourth of its own 偎: that is still a 提, not asked', [own.asked, own.melds], [[], ['ti']]);
    eq('paochoice: switched off, nobody is asked about a 偎 (自己翻出的牌和手里一对) either', (await run({ hand: '五五' + junk(12, t) }, { paoAuto: false, pao: () => false }, 'flip', 0)).asked, []);
    // 开局页和牌桌（读 ui.js）：开关、把开关交给牌局、问的那一条按钮（吃、胡灰着，跑在碰的位置，过可按）、跑回答是、过回答否
    eq('paochoice: the start page has the switch, and a game starts with it', [/data-act="paoauto" role="switch"[^>]*>跑牌自动进行：/.test(UI), /new Game\(io, \{[^}]*paoAuto: U\.pao/.test(UI)], [true, true]);
    eq('paochoice: the switch starts at the rule set\'s value (swOf reads MODES) and a tap flips it', [/const swOf = \(id\) => \(\{[^}]*\bpao: !!MODES\[id\]\.paoAuto\b[^}]*\}\);/.test(UI), /act === 'paoauto'\) \{ U\.pao = !U\.pao;/.test(UI)], [true, true]);
    eq('paochoice: the question is asked on the bar of the 碰 question (吃 and 胡 grey, 跑 where 碰 is, 过 on)',
      /const PAO_SEALS = '<button class="seal" data-act="chi" disabled>吃<\/button><button class="seal" data-act="pao">跑<\/button><button class="seal" data-act="pass">过<\/button><button class="seal hu" data-act="hu" aria-label="胡" disabled>胡<\/button>';/.test(UI), true);
    eq('paochoice: 跑 answers yes, 过 answers no, and the computers always 跑',
      [/act === 'pao' && p\.type === 'pao'\) p\.resolve\(true\)/, /askPao: \(p, c, kind\) => p \? Promise\.resolve\(true\) : ask\(\{ type: 'pao'/, /act === 'pass' && p\.type !== 'discard'\) p\.resolve\(p\.type === 'chi' \? null : false\)/].map((re) => re.test(UI)), [true, true, true]);
  },
  async buttons() {       // 牌桌上问你的四个按钮：吃、碰、过、胡；点了回答什么：胡、碰 是，吃 选一种吃法，过 是不要（吃问的回答 null，别的回答 false）
    const row = /<button class="seal" data-act="chi"[^>]*>吃<\/button><button class="seal" data-act="peng"[^>]*>碰<\/button><button class="seal" data-act="pass"[^>]*>过<\/button><button class="seal hu" data-act="hu"[^>]*>胡<\/button>/g;
    eq('buttons: 吃 碰 过 胡 in both layouts (phone and desktop)', (UI.match(row) || []).length, 2);
    eq('buttons: 过 is enabled when asked about 胡、碰、吃', UI.includes("data-act=\"pass\"' + (t === 'hu' || t === 'peng' || t === 'chi' ? '' : ' disabled')"), true);
    eq('buttons: 胡 and 碰 answer yes, 吃 answers a way to 吃, 过 answers null to 吃 and false to the rest',
      [/act === 'hu' && p\.type === 'hu'\) p\.resolve\(true\)/, /act === 'peng' && p\.type === 'peng'\) p\.resolve\(true\)/, /act === 'chi' && p\.type === 'chi'\) \{ if \(p\.plans\.length === 1\) p\.resolve\(p\.plans\[0\]\)/, /act === 'pass' && p\.type !== 'discard'\) p\.resolve\(p\.type === 'chi' \? null : false\)/].map((re) => re.test(UI)), [true, true, true, true]);
    // 引擎收到这四种回答：胡 → 胡牌；碰 → 碰；吃 → 吃；过 → 什么也不发生，牌落进弃牌
    const c = tl(TU.WINS.A.c)[0], hu = await rig({ 0: { hand: TU.WINS.A.hand } }, { hu: () => true }).g.react(1, c, 'flip');
    eq('buttons: 胡 → the hand wins', hu.win && hu.win.winner, 0);
    eq('buttons: 碰 → a 碰', (await SC.peng('五', 'flip', true)).r.g.players[0].melds.map((m) => m.kind), ['peng']);
    eq('buttons: 吃 → a 吃', (await SC.chi('四五', '三', true)).r.g.players[0].melds.map((m) => m.kind), ['chi']);
    const h = rig({ 0: { hand: TU.WINS.A.hand } }, { hu: () => false }), hp = await h.g.react(1, c, 'flip'), pp = await SC.peng('五', 'flip', false), cp = await SC.chi('四五', '三', false);
    eq('buttons: 过 → nothing is taken, the card is discarded (胡、碰、吃)', [hp.type, h.g.players[1].discards, pp.r.g.players[0].melds, pp.r.g.players[3].discards, cp.r.g.players[0].melds, cp.r.g.players[3].discards], ['draw', [c], [], [tl('五')[0]], [], [tl('三')[0]]]);
  }
};

// ---- 第 5 课补的几条（翻牌人自己偎提时别人不被问胡、对家、放炮必胡）-------------------------------------------------------------
// 这几条用到 TABLE（第二层用到的引擎检查那一段才定义），函数里用的时候已经定义好了
Object.assign(CHECKS, {
  async ownfirst() {      // 翻出的牌，翻牌的人自己必须偎或提（手里一对或三张，或桌上偎着的）：他先看自己胡不胡，不胡就马上偎、提；别人哪怕能胡这张牌也不被问（胡、碰、吃都不问）。
    // 对照：翻牌人手里只有一张（不是偎也不是提）、桌上碰着的第四张（是跑，不在这个例外里）：别人照常先被问胡。四人局和三人局各做一遍；别的座位手里都是“翻出这张牌就能胡”的牌（摆法同 multihu：每家一手，不管牌的张数合不合）。
    for (const mode of Object.keys(TABLE)) {
      const T0 = TABLE[mode], c = tl(T0.c)[0], n = MODES_WANT[mode].n, deal = MODES_WANT[mode].deal, P = 1, others = [...Array(n).keys()].filter((i) => i !== P);
      const seatsFor = (flipper) => { const st = { [P]: flipper }; others.forEach((i) => { st[i] = { hand: T0.win }; }); return st; };
      const yes = { hu: () => true, peng: () => true, chi: (p, pl) => pl[0] };
      for (const [name, flipper, kind] of [
        ['手里一对：偎', { hand: nm(c) + nm(c) + junk(deal - 2, c) }, 'wei'],
        ['手里三张：提', { hand: nm(c).repeat(3) + junk(deal - 3, c) }, 'ti'],
        ['桌上偎着的第四张：提', { hand: junk(deal - 3, c), melds: [mk('wei', nm(c))] }, 'ti']
      ]) {
        const w = 'ownfirst ' + mode + ' ' + name + ': ';
        eq(w + 'the other seats can win on the card (checked by the engine and by the independent checker)', others.map((i) => [E.checkHu(pl0(T0.win), c, 'flip').hu >= MODES_WANT[mode].minHu, specHu(pl0(T0.win), c, 'flip', true) >= MODES_WANT[mode].minHu]), others.map(() => [true, true]));
        const r = rig(seatsFor(flipper), Object.assign({ mode }, yes)), res = await r.g.react(P, c, 'flip');
        eq(w + 'everybody would say yes to everything, yet nobody was asked anything (no 胡, no 碰, no 吃)', r.asked, []);
        eq(w + 'the flipper made the meld at once and now has to discard; nobody won and nobody else has a meld', [r.g.players[P].melds.map((m) => m.kind), res.type, res.p, !!res.win, others.map((i) => r.g.players[i].melds.length)], [[kind], 'discard', P, false, others.map(() => 0)]);
      }
      // 对照一：翻牌人手里只有一张：不是偎也不是提，别人照常被问（从翻牌人的下家起，第一个说“胡”的人胡牌）
      { const r = rig(seatsFor({ hand: nm(c) + junk(deal - 1, c) }), Object.assign({ mode }, yes)), res = await r.g.react(P, c, 'flip');
        eq('ownfirst ' + mode + ' control, one card in hand: the next seat is asked about 胡 and wins', [r.q('hu'), res.win && res.win.winner], [[(P + 1) % n], (P + 1) % n]); }
      // 对照二：桌上碰着的第四张自己翻出，是跑（不是偎也不是提）：别人先被问胡；都不胡，才轮到翻牌人跑
      { const r = rig(seatsFor({ hand: junk(deal - 3, c), melds: [mk('peng', nm(c))] }), Object.assign({ mode }, { hu: () => false })), res = await r.g.react(P, c, 'flip');
        eq('ownfirst ' + mode + ' control, a 碰 on the table and the fourth flipped: every other seat is asked about 胡 first (seat order from the flipper), nobody says yes, then the flipper runs', [r.q('hu'), r.g.players[P].melds.map((m) => m.kind), res.type, res.p], [others.map((i) => i).sort((a, b) => ((a - P + n) % n) - ((b - P + n) % n)), ['pao'], 'discard', P]); }
    }
  },
  duijia() {              // 对家：四人局里坐在你对面的人（座位 0 的对面是座位 2：隔一个），三人局没有对家。ui.js 的 ROLE 表给每个座位起的名字
    const m4 = UI.match(/else \{ NAMES = \[[^\]]*\]; ROLE = (\[[^\]]*\]);/), m3 = UI.match(/n === 3\) \{ NAMES = \[[^\]]*\]; ROLE = (\[[^\]]*\]);/);
    const arr = (m) => m && JSON.parse(m[1].replace(/'/g, '"'));          // ['', '下家', '对家', '上家'] 这样的数组字面量
    const role4 = arr(m4), role3 = arr(m3);
    eq('duijia: the seat names in ui.js (four players: 你, 下家, 对家, 上家; three players: 你, 下家, 上家)', [role4, role3], [['', '下家', '对家', '上家'], ['', '下家', '上家']]);
    eq('duijia: the 对家 is seat 2 of 4, the seat across the table from seat 0 (half the table away); the 下家 is the next seat and the 上家 the one before', [role4.indexOf('对家'), MODES_WANT.qidong.n / 2, role4.indexOf('下家'), role4.indexOf('上家')], [2, 2, 1, MODES_WANT.qidong.n - 1]);
    eq('duijia: with three players there is no 对家', role3.indexOf('对家'), -1);
  },
  async musthu() {        // 放炮必胡：开着时，别人打出的牌，能胡的人不被问、直接胡（从打牌人的下家起，第一个能胡的人）；牌墩翻出的牌还是问；关着时（两个玩法的默认）打出的牌也是问
    const c = tl(TU.WINS.A.c)[0], seats = { 0: { hand: TU.WINS.A.hand }, 2: { hand: TU.WINS.A.hand } };          // 座位 0（你）和座位 2 都能胡
    const run = async (must, src, P) => { const r = rig(seats, { hu: () => false, mustHuDiscard: must }), res = await r.g.react(P, c, src); return [r.q('hu'), res.win ? res.win.winner : null]; };
    eq('musthu on, seat 3 discards: seat 0 (first from the discarder\'s next seat) wins without a question', await run(true, 'discard', 3), [[], 0]);
    eq('musthu on, seat 1 discards: seat 2 wins without a question', await run(true, 'discard', 1), [[], 2]);
    eq('musthu on, but the card is flipped from the deck by seat 3: still asked (seats 0 and 2 both say no)', await run(true, 'flip', 3), [[0, 2], null]);
    eq('musthu off (the default of both rule sets), seat 3 discards: asked, seats 0 and 2 both say no', await run(false, 'discard', 3), [[0, 2], null]);
    eq('musthu: the default of both rule sets is off', [E.MODES.qidong.mustHuDiscard, E.MODES.lengjiang.mustHuDiscard], [false, false]);
  }
});

// 冷江的放炮罚（教程冷江课里的话）：名堂、累计到 100、剥皮、放炮的人扣多少。牌例是手写的 21 张（7 个门子），预期值手写，不读课程数据；
// 门子的胡息直接给定（hu），门子只用来定红字的张数和红字在哪几个门子里。红字是二七十和贰柒拾。名堂的界限逐条测在 test/mingtang.js，这里只钉课里说的话。
const REDS = [1, 6, 9, 11, 16, 19];
const Gp = (kind, cards, hu) => ({ kind, cards: tl(cards), hu: hu || 0 });
const BLK = ['一一一', '三四五', '八八八', '叁肆伍', '四五六', '捌捌捌', '肆伍陆'].map((c) => Gp(c[0] === c[1] ? 'kan' : 'seq', c));      // 7 个黑门子，没有红字
const R4 = ['二二二', '七七七', '十十十', '贰贰贰'].map((c) => Gp('kan', c));                                                                // 4 个红坎：3、6、9、12 张红字
const mtOf = (what, groups, hu, ctx, wantReds) => {          // 一手牌：先核对牌例自己（21 张，红字张数），再问引擎
  const cards = [].concat(...groups.map((g) => g.cards)), reds = cards.filter((t) => REDS.indexOf(t) >= 0).length;
  eq('fixture ' + what + ': cards and red cards', [cards.length, reds], [21, wantReds]);
  const r = E.mingtang({ groups, hu, card: cards[0] }, Object.assign({ src: 'discard', deckLeft: 5 }, ctx || {}), 200);
  return { ids: r.names.map((n) => n.id).sort(), shown: r.names.map((n) => n.name).sort(), x: r.x };
};
const PLAIN6 = R4.slice(0, 2).concat(BLK.slice(0, 5));          // 6 张红字在两个红门子里：自己没有名堂
Object.assign(CHECKS, {
  async ljmt2() {          // 翻倍的名堂：一点珠、一块匾、红胡（10 到 12 张红字）、自摸、海底胡；每一手 17 胡，翻倍是 34
    const one = [Gp('seq', '一二三', 3)].concat(BLK.slice(0, 6));
    const cases = [
      ['一点珠: one red card', mtOf('一点珠', one, 17, null, 1), ['yidianhong'], ['一点珠'], 34],
      ['一块匾: every red card in one all-red 门子', mtOf('一块匾', [Gp('kan', '二二二', 3)].concat(BLK.slice(0, 6)), 17, null, 3), ['yikuaibian'], ['一块匾'], 34],
      ['一块匾 is not given when the all-red 门子 is the 将 (a red pair)', mtOf('red pair', [Gp('pair', '二二')].concat(BLK.slice(1, 6), [Gp('ti', '壹壹壹壹', 12)]), 17, null, 2), [], [], 17],
      ['红胡: 10 red cards', mtOf('10 red', R4.slice(0, 3).concat([Gp('seq', '一二三', 3)], BLK.slice(0, 3)), 17, null, 10), ['honghu'], ['红胡'], 34],
      ['红胡: 12 red cards', mtOf('12 red', R4.concat(BLK.slice(0, 3)), 17, null, 12), ['honghu'], ['红胡'], 34],
      ['9 red cards: no 名堂', mtOf('9 red', R4.slice(0, 3).concat(BLK.slice(0, 4)), 17, null, 9), [], [], 17],
      ['2 red cards: no 名堂', mtOf('2 red', [Gp('seq', '一二三', 3), Gp('seq', '六七八')].concat(BLK.slice(0, 5)), 17, null, 2), [], [], 17],
      ['自摸', mtOf('自摸', PLAIN6, 17, { src: 'self' }, 6), ['zimo'], ['自摸'], 34],
      ['海底胡: another player\'s flip of the last card', mtOf('海底胡', PLAIN6, 17, { src: 'flip', deckLeft: 0 }, 6), ['haidi'], ['海底胡'], 34],
      ['a discard is never 海底胡', mtOf('discard', PLAIN6, 17, { src: 'discard', deckLeft: 0 }, 6), [], [], 17]
    ];
    for (const [what, got, ids, shown, x] of cases) eq('ljmt2 ' + what, [got.ids, got.shown, got.x], [ids, shown, x]);
  },
  async ljmt100() {          // 直接算 100 的名堂：十三红（红字 13 张或以上）、乌胡（没有红字）
    const cases = [
      ['乌胡: no red card', mtOf('0 red', BLK, 17, null, 0), ['wuhu'], ['乌胡'], 100],
      ['十三红: 13 red cards', mtOf('13 red', R4.concat([Gp('seq', '陆柒捌')], BLK.slice(0, 2)), 17, null, 13), ['shisanhong'], ['十三红'], 100],
      ['十三红: 14 red cards', mtOf('14 red', R4.concat([Gp('pair', '柒柒'), Gp('ti', '一一一一', 9)], BLK.slice(0, 1)), 17, null, 14), ['shisanhong'], ['十三红'], 100],
      ['12 red cards stay 红胡, not 100', mtOf('12 red', R4.concat(BLK.slice(0, 3)), 17, null, 12), ['honghu'], ['红胡'], 34]
    ];
    for (const [what, got, ids, shown, x] of cases) eq('ljmt100 ' + what, [got.ids, got.shown, got.x], [ids, shown, x]);
  },
  async ljmtnet() {          // 网上规则页写的四个：天胡、地胡、大卡胡（30 胡算 100，规则页叫三十胡）、卡胡（×2）；后两个当地打法也有
    const cases = [
      ['天胡 = 100', mtOf('天胡', PLAIN6, 17, { src: 'self', tian: true, deckLeft: 19 }, 6), ['tian'], ['天胡'], 100],
      ['天胡 with 乌胡 = 200', mtOf('天胡', BLK, 17, { src: 'self', tian: true, deckLeft: 19 }, 0), ['tian', 'wuhu'], ['乌胡', '天胡'], 200],
      ['地胡 = 100', mtOf('地胡', PLAIN6, 17, { src: 'discard', di: true }, 6), ['di'], ['地胡'], 100],
      ['大卡胡: exactly 30 胡 counts 100', mtOf('大卡胡', PLAIN6, 30, null, 6), ['sanshihu'], ['大卡胡'], 100],
      ['卡胡: exactly 20 胡 counts double', mtOf('卡胡', PLAIN6, 20, null, 6), ['kahu'], ['卡胡'], 40]
    ];
    for (const [what, got, ids, shown, x] of cases) eq('ljmtnet ' + what, [got.ids, got.shown, got.x], [ids, shown, x]);
    eq('ljmtnet 地胡 with 乌胡: 100 with 放炮封顶 100, 200 with 200', [100, 200].map((paoCap) => mtOf('地胡', BLK, 17, { src: 'discard', di: true, paoCap }, 0).x), [100, 200]);
  },
  async ljmatch() {          // 胡息一局一局累计；有人满 100 胡就结算（99 还不结算）
    eq('ljmatch: the match target of 冷江 is 100', E.MODES.lengjiang.matchTarget, 100);
    const g = new E.Game(noop, { mode: 'lengjiang' }), one = { groups: [Gp('seq', '一二三', 3)].concat(BLK.slice(0, 6)), hu: 17, card: 0 };      // 一点珠：17 × 2 = 34 一局
    g.deck = [5, 6, 7]; g.dealer = 0; g.nDiscards = 7;
    const scores = [], over = [];
    for (let i = 0; i < 3; i++) { await g.win(1, one, 'discard', 2); scores.push(g.players.map((p) => p.score).join()); over.push(g.matchOver()); }
    eq('ljmatch: three hands of 34 add up (the winner gains, the discarder loses it)', scores, ['0,34,-34', '0,68,-68', '0,102,-102']);
    eq('ljmatch: 68 does not end the match, 102 does', over, [false, false, true]);
    const m = new E.Game(noop, { mode: 'lengjiang' });
    for (const [sc, want] of [[[99, 0, 0], false], [[100, 0, 0], true], [[40, 100, 20], true], [[0, 0, 0], false]]) { m.players.forEach((p, i) => { p.score = sc[i]; }); eq('ljmatch: a match ends when somebody has 100 (' + sc + ')', m.matchOver(), want); }
  },
  async ljpeel() {          // 剥皮：两两比胡息，高的从低的那里拿走差；当地打法的算例 100 / 30 / 40 得 +130 / −80 / −50
    const settle = (hu) => { const g = new E.Game(noop, { mode: 'lengjiang' }); g.players.forEach((p, i) => { p.score = hu[i]; }); return g.settleMatch(); };
    const PAIRS = [[0, 1, 70], [0, 2, 60], [1, 2, -10]];          // 算例写的两两输赢：[谁, 对谁, 赢多少]
    const byPairs = [0, 0, 0]; for (const [a, b, v] of PAIRS) { byPairs[a] += v; byPairs[b] -= v; }
    eq('ljpeel: the example\'s pair amounts add up to +130 / -80 / -50', byPairs, [130, -80, -50]);
    eq('ljpeel: 100 / 30 / 40 settles to +130 / -80 / -50', settle([100, 30, 40]).final, [130, -80, -50]);
    eq('ljpeel: 101 / 85 / 22 (the rule-page example) settles to +90 / +60 / -150', settle([101, 85, 22]).final, [90, 60, -150]);
    const pairwise = (v) => v.map((a, i) => v.reduce((sum, b, j) => (j === i ? sum : sum + a - b), 0));          // 每一对比一比，自己写一遍
    eq('ljpeel: comparing every pair gives the same (100 / 30 / 40)', pairwise([100, 30, 40]), [130, -80, -50]);
    eq('ljpeel: comparing every pair gives the same (100 / 90 / 20, the rule-page example rounded to tens)', pairwise([100, 90, 20]), [90, 60, -150]);
  },
  async ljfine() {          // 放炮不胡罚（暂定）：别人打出的牌能胡不胡扣 30（翻出的不扣，牌墩只剩一张时不扣）；黄牌庄家扣 10。预期写死，局面是手摆的（15 胡息的一手等 三）
    eq('ljfine: 冷江 30 and 10, 祁东 neither', [E.MODES.lengjiang.passPenalty, E.MODES.lengjiang.huangPenalty, E.MODES.qidong.passPenalty, E.MODES.qidong.huangPenalty], [30, 10, undefined, undefined]);
    const hand = (str) => { const a = Array(20).fill(0); for (const ch of str) a['一二三四五六七八九十'.indexOf(ch) >= 0 ? '一二三四五六七八九十'.indexOf(ch) : 10 + '壹贰叁肆伍陆柒捌玖拾'.indexOf(ch)]++; return a; };
    const run = async (src, deck) => {
      const g = new E.Game({ askHu: async () => false, askPeng: async () => false, askChi: async () => null, askPao: async () => true, event: async () => {} }, { mode: 'lengjiang' });
      g.deck = Array(deck).fill(3); g.dealer = 0; g.nDiscards = 7;
      g.players.forEach((pl, i) => { pl.hand = hand(i === 1 ? '一二壹贰叁贰柒拾四五六七八九肆伍陆伍陆柒' : '一一八八九九十十壹壹玖玖拾拾肆肆伍伍陆陆'); pl.melds = []; pl.discards = []; pl.noChi = new Set(); pl.noPeng = new Set(); pl.passedHu = 0; pl.dead = false; pl.mingpao = false; pl.played = 1; pl.score = 0; });
      g.cur = { p: 0, c: 2, src }; await g.react(0, 2, src); return g.players.map((p) => p.score);
    };
    eq('ljfine: saying no to a discard that wins costs 30, at once, and nobody gains it', await run('discard', 20), [0, -30, 0]);
    eq('ljfine: a flipped card costs nothing', await run('flip', 20), [0, 0, 0]);
    eq('ljfine: one card left in the deck: nothing', await run('discard', 1), [0, 0, 0]);
    const d = new E.Game(noop, { mode: 'lengjiang' }); d.dealer = 2;
    eq('ljfine: a drawn round costs the dealer 10', [(await d.huang()).pays, d.players.map((p) => p.score)], [[0, 0, -10], [0, 0, -10]]);
  },
  async ljflippass() {          // 翻出的牌不胡不算过胡，打出的牌不胡算（15 胡息的一手等 三）
    const run = async (mode, srcs) => { const { g, asked } = rig([{}, { hand: mode === 'lengjiang' ? '一二壹贰叁贰柒拾四五六七八九肆伍陆伍陆柒' : '一二壹贰叁四五六七八九肆伍陆' }], { mode }), out = [];
      for (const [p, src] of srcs) { asked.length = 0; await g.react(p, tl('三')[0], src); out.push(asked.filter((a) => a.q === 'hu').length); } return out; };
    eq('ljflippass: 冷江, no to another seat\'s flip, no to its own flip, no to a discard, then a flip again: asked three times', await run('lengjiang', [[0, 'flip'], [1, 'flip'], [0, 'discard'], [0, 'flip']]), [1, 1, 1, 0]);
    eq('ljflippass: 祁东, no to a flip: not asked again', await run('qidong', [[0, 'flip'], [0, 'flip']]), [1, 0]);
  },
  async ljlast() {          // 牌墩最后一张：只问胡，不偎，没人胡就黄牌；祁东照常偎
    for (const mode of ['lengjiang', 'qidong']) { const { g, asked } = rig([{}, { hand: '五五 一三七九 二四六八十' }], { mode }); g.deck = tl('五'); g.dealer = 0; g.nFlips = 3; const n = g.players[1].hand.reduce((a, b) => a + b, 0);
      const r = await g.turns({ type: 'draw', p: 1 }); eq('ljlast ' + mode + ': the flipper holds a pair of the last card, ' + n + ' cards', [r.type, asked.length, g.players[1].melds.map((m) => m.kind)], ['huang', 0, mode === 'lengjiang' ? [] : ['wei']]); }
  },
  async ljbu() {          // 冷江起手两提：庄家也补牌墩里最后一张，补到就胡算天胡，不胡就打牌；闲家补了听牌，胡庄家打的第一张算地胡。庄家是座位 0（牌摆好，引擎真发一局；更细的局面在 test/mingtang.js）
    const TI = '一一一一壹壹壹壹六七八陆柒捌三四五叁肆伍', TX = '二二二二贰贰贰贰三四五六七八叁肆伍陆柒捌', play = async (hands, c0, last, hu, out) => {
      const left = Array(20).fill(4), hs = hands.map(tl); [].concat(...hs, tl(c0), tl(last)).forEach((t) => { left[t]--; });
      const rest = []; left.forEach((n, t) => { for (let k = 0; k < n; k++) rest.push(t); });
      hs.forEach((h) => { for (let k = 0; h.length < 20; k = (k + 7) % rest.length) if (h.filter((x) => x === rest[k]).length < 2) h.push(rest.splice(k, 1)[0]); });
      const order = [], ev = []; for (let k = 0; k < 20; k++) for (const h of hs) order.push(h[k]);
      const STOP = new Error('stop'), g = new E.Game({ askHu: async () => hu, askPeng: async () => false, askChi: async () => null, askDiscard: async () => tl(out)[0], event: async (type, d) => { ev.push(type + (d.p == null ? '' : d.p)); if (type === 'drop') throw STOP; } }, { mode: 'lengjiang', paoCap: 100 });
      g.dealer = 0; g.rng = stackedRandom(order.concat(tl(c0), rest, tl(last))); let r = null; try { r = await g.playRound(); } catch (e) { if (e !== STOP) throw e; }
      return [ev.filter((x) => !/^(deal|meld)/.test(x)), r && r.winner, r && r.mingtang.names[0].name, r && r.pays]; };
    eq('ljbu: the dealer draws the last card of the deck and wins on it: 天胡 100', await play([TI, '', ''], '九', '九', true, '九'), [['buzhang0', 'win'], 0, '天胡', [100, 0, 0]]);
    eq('ljbu: the dealer does not win on it: it discards the first card', await play([TI, '', ''], '九', '玖', false, '玖'), [['buzhang0', 'discard0', 'drop0'], null, null, null]);
    eq('ljbu: a non-dealer draws, waits, and wins on the dealer\'s first discard: 地胡 100', await play(['玖', TX, ''], '九', '玖', true, '玖'), [['buzhang1', 'discard0', 'win'], 1, '地胡', [-100, 100, 0]]);
  },
  async ljpay() {          // 放炮的人扣的和胡牌的人得的一样，最多到放炮封顶（100 或 200，局里选）；自摸或胡别人翻出的牌，别人不扣
    const one = { groups: [Gp('seq', '一二三', 3)].concat(BLK.slice(0, 6)), hu: 17, card: 0 }, block = (hu) => ({ groups: [Gp('kan', '二二二', 3)].concat(BLK.slice(0, 6)), hu, card: 1 });
    const run = async (h, src, from, paoCap) => { const g = new E.Game(noop, { mode: 'lengjiang', paoCap: paoCap || 100 }); g.deck = [5, 6, 7]; g.dealer = 0; g.nDiscards = 7; return g.win(1, h, src, from); };
    eq('ljpay: a win on a discard, 一点珠 17 × 2 = 34: the winner gets 34, the discarder loses 34, the third seat nothing', (await run(one, 'discard', 2)).pays, [0, 34, -34]);
    eq('ljpay: 一块匾 on a discard, 17 胡: the discarder loses the doubled number', (await run(block(17), 'discard', 2)).pays, [0, 34, -34]);
    eq('ljpay: 一块匾 on a discard, 51 胡 = 102: 放炮封顶 200 leaves it, 100 cuts it to 100 for both', [(await run(block(51), 'discard', 2, 200)).pays, (await run(block(51), 'discard', 2, 100)).pays], [[0, 102, -102], [0, 100, -100]]);
    eq('ljpay: 自摸 (17 × 2 × 2 = 68): nobody pays', (await run(one, 'self', 1)).pays, [0, 68, 0]);
    eq('ljpay: a win on another player\'s flip (17 × 2 = 34): nobody pays', (await run(one, 'flip', 2)).pays, [0, 34, 0]);
  }
});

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
      fillSeats(g, mode, [1]); mkSeat(g, 1, T0.win); g.deck = [0, 0, top]; g.dealer = 0; g.nFlips = 3;          // 坐 1 号位的不是庄家，翻出的这张也不是本局出的第一张牌：没有地胡
      const h = E.checkHu(g.players[1], c, 'flip');
      return { res: await g.win(1, h, 'flip', 0), g, h };
    };
    // 祁东的牌例：一二 二七十 三四五 六七八 九九玖 加翻出的 三，一共 15 张：二 2 张、三 2 张、九 2 张、玖 1 张、十 1 张，壹 拾 没有
    for (const [top, want] of [['二', 2], ['三', 2], ['九', 2], ['玖', 1], ['十', 1], ['壹', 0], ['拾', 0]]) {
      const { res, h } = await run('qidong', {}, tl(top)[0]);
      eq('xing: flipped ' + top, [res.xing && nm(res.xing.card), res.xing && res.xing.count, res.xing && res.xing.fromDeck], [top, want, true]);
      // 这手牌 6 胡 = 1 囤，红字 5 张、别人翻出、没有名堂（1 番）：一份 = 1 囤 + 醒数 × 每醒 1 囤
      eq('xing: one share is the 囤 of the hand (6 胡 = 1) plus one 囤 per 醒 (' + top + ')', [h.hu, res.unit, res.qd.names.length], [6, 1 + want * 1, 0]);
    }
    { // 桌上亮出的牌也算：碰着的 柒柒柒，翻出的醒牌是 柒，一共 3 醒（手里没有柒）
      const g = new E.Game(noop, { mode: 'qidong' }); fillSeats(g, 'qidong', [1]);
      mkSeat(g, 1, '一二 四五六 七八九 十十拾', [{ kind: 'peng', t: tl('柒')[0], cards: tl('柒柒柒'), hu: E.HU.peng[1] }]); g.deck = [0, 0, tl('柒')[0]];
      g.dealer = 0; g.nFlips = 3;          // 不是本局出的第一张牌：没有地胡
      const h = E.checkHu(g.players[1], tl('三')[0], 'flip'), r = await g.win(1, h, 'flip', 0);
      eq('xing: cards shown on the table count (碰 柒柒柒, the 醒牌 is 柒: 3 醒 = 3 囤 on top of the 囤 of the hand)', [r.xing.count, r.qd.xingTun, r.unit], [3, 3, (Math.floor((h.hu - 3) / 3) + 3) * r.qd.fan]); }
    const lj = await run('lengjiang', {}, tl('二')[0]); eq('xing: 冷江 flips nothing; this hand has no 名堂, so the 本局胡数 is its 胡息', [lj.res.xing, lj.res.unit], [null, 15]);
    const lj0 = await run('lengjiang', { xing: true }, tl('三')[0]); eq('xing: the 放炮罚 pages have no 翻醒, so 冷江 ignores the switch', [lj0.res.xing], [null]);
    const lj2 = await run('lengjiang', { scoring: 'share', xing: true }, tl('三')[0]); eq('xing: it is a switch (冷江 scored 囤 × 番 with it on flips; its 三三三 gives 3 醒)', [lj2.res.xing && lj2.res.xing.count], [3]);
    eq('xing: one 醒 is worth 1 (囤), as the README says', new E.Game(noop, {}).xingBonus, 1);
  },
  async mingpao() {          // 打明跑：打出别人已经偎了的那张牌之后，本局不能再吃、碰，仍可以胡，也仍会被强制偎、跑、提
    for (const mode of Object.keys(TABLE)) for (const [opts, flagged] of [[{}, MODES_WANT[mode].mingPao], [{ mingPao: true }, true], [{ mingPao: false }, false]]) {
      const N = MODES_WANT[mode].n, last = N - 1, T0 = TABLE[mode], d = tl('十')[0], e = tl('五')[0], f = tl('四')[0];
      const tag = 'mingpao ' + mode + ' ' + JSON.stringify(opts) + ': ', rec = { hu: [], peng: [], chi: [] };
      const g = new E.Game(Object.assign({}, noop, { askHu: async (p) => { rec.hu.push(p); return false; }, askPeng: async (p) => { rec.peng.push(p); return false; }, askChi: async (p) => { rec.chi.push(p); return null; } }), Object.assign({ mode }, opts));
      const setHand = (i, str) => { g.players[i].hand = hand0(str); };
      const clear = () => { rec.hu.length = 0; rec.peng.length = 0; rec.chi.length = 0; };
      fillSeats(g, mode); g.deck = [0, 0, 0, 0, 0];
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
  async startswitches() {          // 开局页四个开关里的三个：放炮、放炮必胡、打明跑（第四个，跑牌自动进行，在 paochoice 里核对）。引擎按局收这三项；开局页怎么画、怎么传，读 ui.js 核对（浏览器里的点法在 test/ui.js）
    // 各玩法的默认值（写死）：点玩法按钮时三个开关回到这几个值；引擎里的 MODES 要和这里一致
    const DEF = { qidong: { fang: true, must: false, ming: true }, lengjiang: { fang: true, must: false, ming: true } };
    eq('startswitches: the rule sets this check knows', Object.keys(E.MODES).sort(), Object.keys(DEF).sort());
    for (const mode of Object.keys(DEF)) {
      const M = E.MODES[mode];
      eq('startswitches ' + mode + ': the defaults in MODES (放炮, 放炮必胡, 打明跑)', [M.huDiscard, M.mustHuDiscard, M.mingPao], [DEF[mode].fang, DEF[mode].must, DEF[mode].ming]);
      // 不传选项：用玩法的默认值；传了：局里就是传进去的值（八种组合）
      const d = new E.Game(noop, { mode });
      eq('startswitches ' + mode + ': a game without the options has the rule set\'s values', [d.huDiscard, d.mustHuDiscard, d.mingPao], [DEF[mode].fang, DEF[mode].must, DEF[mode].ming]);
      for (const fang of [true, false]) for (const must of [true, false]) for (const ming of [true, false]) {
        const g = new E.Game(noop, { mode, huDiscard: fang, mustHuDiscard: must, mingPao: ming, xingBonus: 1 });
        eq('startswitches ' + mode + ' with 放炮 ' + fang + ', 必胡 ' + must + ', 打明跑 ' + ming + ': what the game has', [g.huDiscard, g.mustHuDiscard, g.mingPao], [fang, must, ming]);
      }
    }
    // 开局页（ui.js 的源码）：三个开关各一个，文字是“……：开/关”；放炮必胡只在放炮开着时才画；点玩法按钮三项回到玩法的值；点开始把三项都传给引擎
    eq('startswitches: the 放炮 switch', /data-act="fang" role="switch" aria-checked="' \+ U\.fang \+ '">别人打出的牌也能胡（放炮）：' \+ \(U\.fang \? '开' : '关'\)/.test(UI), true);
    eq('startswitches: the 放炮必胡 switch is drawn only while 放炮 is on', /\(U\.fang \? '<button class="chip tog" data-act="must" role="switch" aria-checked="' \+ U\.must \+ '">放炮必胡：' \+ \(U\.must \? '开' : '关'\) \+ '<\/button>' : ''\)/.test(UI), true);
    eq('startswitches: the 打明跑 switch', /data-act="ming" role="switch" aria-checked="' \+ U\.ming \+ '">打明跑：' \+ \(U\.ming \? '开' : '关'\)/.test(UI), true);
    // （正则里只钉住这三项，别的项（以后别的分支加的）可以写在旁边）
    eq('startswitches: the three start at the values of the rule set (swOf reads MODES)', /const swOf = \(id\) => \(\{[^}]*\bfang: !!MODES\[id\]\.huDiscard\b[^}]*\bmust: !!MODES\[id\]\.mustHuDiscard\b[^}]*\bming: !!MODES\[id\]\.mingPao\b[^}]*\}\);\s*Object\.assign\(U, swOf\(U\.pick\)\);/.test(UI), true);
    eq('startswitches: choosing a rule set puts the three back to its values', /if \(b\.dataset\.mode\) \{[^}]*Object\.assign\(U, swOf\(U\.pick\)\)/.test(UI), true);
    eq('startswitches: each switch flips its own value', [/act === 'fang'\) \{ U\.fang = !U\.fang;/, /act === 'must'\) \{ U\.must = !U\.must;/, /act === 'ming'\) \{ U\.ming = !U\.ming;/].map((re) => re.test(UI)), [true, true, true]);
    // 一炮多响：开关画在放炮必胡后面、也只在放炮开着时画；初值取 MODES（祁东开、冷江关），点一下翻自己的值，开始时传给引擎；引擎按局收这一项
    eq('startswitches: the 一炮多响 switch: drawn only while 放炮 is on, starts at MODES, flips its own value, is handed to the engine', [/\(U\.fang \? '<button class="chip tog" data-act="multi" role="switch" aria-checked="' \+ U\.multi \+ '">一炮多响：' \+ \(U\.multi \? '开' : '关'\) \+ '<\/button>' : ''\)/, /const swOf = \(id\) => \(\{[^}]*\bmulti: !!MODES\[id\]\.multiHu\b[^}]*\}\)/, /act === 'multi'\) \{ U\.multi = !U\.multi;/, /new Game\(io, \{[^}]*\bmultiHu: U\.multi\b[^}]*\}\)/].map((re) => re.test(UI)), [true, true, true, true]);
    eq('startswitches: 一炮多响 is on in 祁东 and off in 冷江, and a game takes the option', [E.MODES.qidong.multiHu, E.MODES.lengjiang.multiHu, new E.Game({}, { mode: 'qidong' }).multiHu, new E.Game({}, { mode: 'lengjiang' }).multiHu, new E.Game({}, { mode: 'lengjiang', multiHu: true }).multiHu, new E.Game({}, { mode: 'qidong', multiHu: false }).multiHu], [true, false, true, false, true, false]);
    // 放炮封顶：画在一炮多响后面，放炮开着、玩法有这一项（冷江）时才画；初值取 MODES，点一下在 100 和 200 之间换，开始时传给引擎
    eq('startswitches: the 放炮封顶 chip: drawn only while 放炮 is on and the rule set has it, starts at MODES, changes between 100 and 200, is handed to the engine', [/\(U\.fang && U\.cap \? '<button class="chip tog" data-act="cap" [^\n]*>放炮封顶：' \+ U\.cap \+ '<\/button>' : ''\)/, /const swOf = \(id\) => \(\{[^}]*\bcap: MODES\[id\]\.paoCap \|\| 0 \}\)/, /act === 'cap'\) \{ U\.cap = U\.cap === 100 \? 200 : 100;/, /new Game\(io, \{[^}]*\bpaoCap: U\.cap \|\| null\b[^}]*\}\)/].map((re) => re.test(UI)), [true, true, true, true]);
    eq('startswitches: 放炮封顶 is 冷江\'s alone, and a game takes the option', ['paoCap' in E.MODES.qidong, [100, 200].indexOf(E.MODES.lengjiang.paoCap) >= 0, [100, 200].map((v) => new E.Game({}, { mode: 'lengjiang', paoCap: v }).paoCap)], [false, true, [100, 200]]);
    eq('startswitches: starting hands all three to the engine', /new Game\(io, \{[^}]*\bhuDiscard: U\.fang\b[^}]*\bmustHuDiscard: U\.must\b[^}]*\bmingPao: U\.ming\b[^}]*\}\)/.test(UI), true);
    // 第四个开关（FACT startsw 的文字说“跑牌自动进行和放炮无关”）：它接在打明跑后面，是页面里的一段普通字符串，不在放炮必胡那样的 (U.fang ? … : '') 里面
    eq('startswitches: the 跑牌自动进行 switch is drawn whatever 放炮 says (a plain piece of the page after 打明跑, not inside a (U.fang ? … : \'\'))', /data-act="ming" role="switch"[^\n]*<\/button>' \+\s*(?:\/\/[^\n]*\s*)*'<button class="chip tog" data-act="paoauto"/.test(UI), true);
  }
});

Object.assign(CHECKS, {
  async score() {          // 算分：囤 × 番（祁东的牌例 6 胡 = 1 囤，红字 5 张，没有名堂 1 番，自摸 2 番）；翻出的牌胡牌，其余各家各付一份；放炮由放炮者一人付（人数−1）份（祁东的算法；冷江按放炮罚算，见 ljpay 等）
    eq('score: which rule sets are scored 囤 × 番', Object.keys(MODES_WANT).filter((m) => E.MODES[m].scoring === 'share'), Object.keys(MODES_WANT).filter((m) => MODES_WANT[m].scoring === 'share'));
    for (const mode of Object.keys(TABLE).filter((m) => MODES_WANT[m].scoring === 'share')) {
      const T0 = TABLE[mode], N = MODES_WANT[mode].n, c = tl(T0.c)[0];
      for (const [src, from] of [['flip', 0], ['discard', N - 1]]) {
        const g = new E.Game(noop, { mode, xing: false }); fillSeats(g, mode, [1]); mkSeat(g, 1, T0.win); g.dealer = 0; g.nFlips = 3;          // 不是庄家，也不是本局出的第一张牌：没有地胡
        const res = await g.win(1, E.checkHu(g.players[1], c, src), src, from), want = Array(N).fill(0);
        const SHARE = { 6: 1 }[T0.hu];          // 写死：6 胡 = 1 囤，没有名堂 1 番，一份 1 分
        if (src === 'flip') { for (let i = 0; i < N; i++) if (i !== 1) { want[i] = -SHARE; want[1] += SHARE; } } else { want[from] = -(N - 1) * SHARE; want[1] = (N - 1) * SHARE; }
        eq('score ' + mode + ' ' + src + ': who pays what (the 胡息 is ' + T0.hu + ' = 1 囤, no 名堂, so a share is ' + SHARE + ' point)', res.pays, want);
        eq('score ' + mode + ' ' + src + ': the running scores', g.players.map((p) => p.score), want);
      }
    }
  },
  async weiting() {          // 未听罚符：祁东黄牌时，没听牌的给每家听牌的各 1 分；都听或都不听不动；胡息不够起胡的不算听。预期写死（手摆的听牌、差胡息、散牌三种手牌）
    const T0 = TABLE.qidong, W = T0.win, NO = FILLER.qidong, LOW = T0.low;
    const run = async (mode, hands) => { const g = new E.Game(noop, { mode }); g.dealer = 0; hands.forEach((h, i) => mkSeat(g, i, h)); const r = await g.huang(); return [r.pays, g.players.map((p) => p.score)]; };
    for (const [what, hands, want] of [['one seat waits', [NO, W, NO, NO], [-1, 3, -1, -1]], ['two seats wait', [NO, W, W, NO], [-2, 2, 2, -2]], ['everybody waits', [W, W, W, W], [0, 0, 0, 0]], ['nobody waits', [NO, NO, NO, NO], [0, 0, 0, 0]],
      ['a hand that completes under 起胡 is not waiting', [NO, W, LOW, NO], [-1, 3, -1, -1]]]) eq('weiting: ' + what, await run('qidong', hands), [want, want]);
    eq('weiting: 冷江 has none, only the dealer pays its 10', await run('lengjiang', [FILLER.lengjiang, LJ_HAND, FILLER.lengjiang]), [[-10, 0, 0], [-10, 0, 0]]);
  },
  async sharedrules() {          // 冷江和祁东用同一套：偎、提、跑自动（不问），碰、吃可选（要问）
    for (const mode of Object.keys(TABLE)) {
      const e = tl('五')[0], tag = 'sharedrules ' + mode + ': ';
      const mk = () => { const rec = { peng: [], chi: [] }; const g = new E.Game(Object.assign({}, noop, { askPeng: async (p) => { rec.peng.push(p); return false; }, askChi: async (p) => { rec.chi.push(p); return null; } }), { mode }); fillSeats(g, mode); g.deck = [0, 0, 0, 0, 0]; return { g, rec }; };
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

// ---- 课文自己的核对（PR #14、#8、#15、#16 里试过、以前不红的改法补出来的）：下面每个函数读 TU 里的课，所以后面的 meta 自测可以在内存里改课文、看它红不红 ----------------
const ALL_LESSONS = () => TU.LESSONS.concat(TU.LESSONS2);
const cmpCells = (s) => [].concat(...(s.scene || []).filter((x) => x.compare).map((x) => [].concat(...x.compare.map((r) => [r.h, r.mj, r.zp]))));
// 一个步骤里某个字段会显示的文字
const spotText = (st, field) => {
  if (field === 'text') return TU.fmt(st.text.join(''));
  if (field === 'title') return st.title;
  if (field === 'ok') return TU.fmt(st.ok || '');
  if (field === 'hint') return TU.fmt(st.hint || '');
  if (field === 'compare') return TU.fmt(cmpCells(st).join(''));
  const m = /^wrong\.(.+)$/.exec(field);
  return m ? TU.fmt((st.wrong || {})[m[1]] || '') : null;
};
const stepByKey = (k) => { const m = /^(\w+)#(\d+)$/.exec(k), l = m && ALL_LESSONS().find((x) => x.id === m[1]); return l && l.steps[+m[2] - 1]; };
// 数字牌面（faces.js 的 intl）：教程里说到牌的地方要跟着牌面写成 1..10 / I..X，不再写汉字。牌名在课文里写成 {c:二七十}，fmt 按当时的牌面换。
// 这里在 Node 里把牌面设成 intl 再 fmt 每一段会显示的文字（说明、标题、答对答错的话、提示、对比卡、按钮），要求：
//   一个大字（壹..拾）都不剩（这些字只当牌名用）；不剩两张以上连写的小字（十三红 这个名堂名除外）；不剩前后是空格或标点的单个小字（（一）这种编号除外）；
//   汉字牌面下 fmt 的结果和去掉 {c:…} 记号的原文一样（汉字牌面一个字都不变）；第一课第一步写成 小字 1 到 10，大字 I 到 X。
function checkFaceText() {
  const F = require('../faces.js'), shown = (s) => [s.title].concat(s.text, cmpCells(s), [].concat(...(s.scene || []).filter((x) => x.pick).map((x) => x.pick.map((o) => o[1]))), s.ok || [], s.hint || [], Object.values(s.wrong || {}));
  const all = []; ALL_LESSONS().forEach((l) => { all.push([l.id, l.title], [l.id, l.blurb]); l.steps.forEach((s, i) => shown(s).forEach((t) => all.push([l.id + '#' + (i + 1), t]))); });
  for (const [where, t] of all) if (TU.fmt(t) !== TU.fmt(t.replace(/\{c:([^}]*)\}/g, '$1'))) fail('faces ' + where, '汉字 faces change the text: ' + TU.fmt(t));
  global.FACE = 'intl'; global.FACE_LABELS = F.FACE_LABELS;
  try {
    for (const [where, t] of all) {
      const x = TU.fmt(t), big = x.match(/[壹贰叁肆伍陆柒捌玖拾]/), run = (x.match(/[一二三四五六七八九十]{2,}/g) || []).filter((r) => r !== '十三'),
        one = (x.match(/(?:^|[\s、：，])[一二三四五六七八九十](?=[\s，。、；）]|$)/g) || []);
      if (big || run.length || one.length) fail('faces ' + where, '数字 faces still name cards in Chinese (' + [].concat(big ? big[0] : [], run, one.map((o) => o.trim())).join(' ') + '): ' + x);
    }
    const first = TU.fmt(TU.LESSONS[0].steps[0].text[0]);
    if (first.indexOf('小字 1 到 10') < 0 || first.indexOf('大字 I 到 X') < 0) fail('faces tiles#1', '数字 faces: the first step reads ' + first);
  } finally { delete global.FACE; delete global.FACE_LABELS; }
}
function checkSpots() {
  for (const [key, sp] of Object.entries(SPOTS)) {
    const m = /^(\S+) (\S+)$/.exec(key), st = m && stepByKey(m[1]), t = st ? spotText(st, m[2]) : null;
    if (t == null) { fail('spots ' + key, 'no such step or field'); continue; }
    if (!t) { fail('spots ' + key, 'this field is empty'); continue; }
    sp.must.forEach((re) => { if (!re.test(t)) fail('spots ' + key, 'no longer says ' + re + '  (it says: ' + t + ')'); });
    sp.not.forEach((re) => { if (re.test(t)) fail('spots ' + key, 'says something it must not: ' + re + '  (it says: ' + t + ')'); });
  }
}
function checkTerms() {
  for (const T of TERMS) {
    let first = null;
    ALL_LESSONS().forEach((l) => l.steps.forEach((st, i) => {
      const seen = [st.title].concat(st.text, cmpCells(st), [].concat(...(st.scene || []).filter((x) => x.pick).map((x) => x.pick.map((o) => o[1]))), st.ok || [], st.hint || [], Object.values(st.wrong || {}));
      if (!first && TU.fmt(seen.join('\n')).indexOf(T.term) >= 0) first = l.id + '#' + (i + 1);
    }));
    if (first !== T.at) { fail('terms ' + T.term, 'the first step that uses 「' + T.term + '」 is ' + first + ', want ' + T.at + ' (where it is explained)'); continue; }
    const st = stepByKey(T.at), card = [st.title].concat(st.text.map((p) => TU.fmt(p))).join('\n'), m = T.def.exec(card), at = card.indexOf(T.term);
    if (!m) fail('terms ' + T.term, T.at + ' no longer explains it (' + T.def + ')');
    else if (!(m.index <= at && at < m.index + m[0].length)) fail('terms ' + T.term, 'in ' + T.at + ' the word is used before it is explained (first use at ' + at + ', the explanation at ' + m.index + ')');
  }
}
// 第 6 课第 1 步“有 N 件事”：N、标题里的数、冒号后面列的几件事，都等于这一课练习步（press）的个数；汉字数字和阿拉伯数字都比
function checkCount() {
  const l = TU.LESSONS.find((x) => x.id === 'pitfalls'), st = l.steps[0], presses = l.steps.filter((s) => s.type === 'press').length;
  const body = TU.fmt(st.text.join('')), m = body.match(new RegExp('有\\s*(' + NUM_RE + ')\\s*件事[^：]*：([^。]*)。')), t = st.title.match(new RegExp('^(' + NUM_RE + ')个'));
  if (!m) return fail('pitfalls#1', 'the first step must say "有 N 件事：…" and list the things');
  eq('pitfalls#1: "有 N 件事": N is the number of practice steps in the lesson', numVal(m[1]), presses);
  eq('pitfalls#1: the things listed after the colon (a thing in brackets, like （这两种叫臭牌）, is not one more) are as many as the practice steps', m[2].replace(/（[^）]*）/g, '').split('、').length, presses);
  eq('pitfalls#1: the number in the title (五个容易踩的坑)', t && numVal(t[1]), presses);
  // 所列的五件事逐项对名字（个数不变、内容换成别的也红）；每一件对应这一课的一个练习步，练习步标题冒号前面的词按顺序就是这五个
  eq('pitfalls#1: the five things it lists, by name and in order', m[2].split('、'), PIT_THINGS.map((x) => x[0]));
  eq('pitfalls#1: the practice steps of the lesson, by the word before the colon of their titles, are these five things in this order', l.steps.filter((s) => s.type === 'press').map((s) => s.title.split('：')[0]), PIT_THINGS.map((x) => x[1]));
  // 这一步不带规则断言（facts 是空的），所以整段只能是这两句：多出来的话没有任何断言管，一律红
  eq('pitfalls#1: it states no rule (facts is empty)', st.facts, []);
  if (!new RegExp('^有\\s*(' + NUM_RE + ')\\s*件事，新手在牌桌上最容易踩：[^。]*。每件事先讲一句规矩，再给你一个牌桌上的场景，问你会发生什么。$').test(body)) fail('pitfalls#1', 'the card must be exactly the list sentence and the sentence about how the lesson goes, nothing more (this step carries no rule fact): ' + body);
}
// 第 5 课第 4 步：正文说谁能吃、谁能碰、谁能胡，按“胡、碰、吃”的先后算出牌归谁，必须就是这一步的答案；三个选项的叫法和正文里的一样（正文改了、答案没改，以前不红）
function checkPickText() {
  const st = stepByKey('priority#4'), body = TU.fmt(st.text.join('')), RANK = { 胡: 3, 碰: 2, 吃: 1 }, pick = ((st.scene || []).find((x) => x.pick) || {}).pick || [];
  const said = pick.map(([key, name]) => { const m = body.match(new RegExp((name === '你' ? '你手里有' : name) + '[^；。]*?能(吃|碰|胡)')); return [key, name, m && m[1]]; });
  eq('priority#4: the options are 你, 下家, 对家', pick.map((o) => o[1]), ['你', '下家', '对家']);
  if (said.some((x) => !x[2])) return fail('priority#4', 'the text must say for each of 你, 下家, 对家 what they can do with the card (能吃 / 能碰 / 能胡): ' + JSON.stringify(said));
  eq('priority#4: the three seats can do three different things', said.map((x) => x[2]).sort(), ['吃', '碰', '胡'].sort());
  eq('priority#4: by what the text says (胡 before 碰 before 吃), the card goes to the answer of the step', said.slice().sort((a, b) => RANK[b[2]] - RANK[a[2]])[0][0], st.answer);
  eq('priority#4: the text asks who gets the card', /这张牌归谁？/.test(body), true);
}
// 玩法名后面的数：“祁东……每人 N 张，庄家 M 张”“冷江字牌 N 胡息”，和写死的 MODES_WANT 一样。返回 [玩法, 什么, 数] 的列表
const MODE_OF = { 祁东: 'qidong', 冷江: 'lengjiang' };
function modeNums(t) {
  const out = [];
  for (const m of t.matchAll(/(祁东|冷江)[^。；（）\d]{0,8}?每人(?:发)?\s*(\d+)\s*张(?:牌)?(?:，\s*庄家\s*(\d+)\s*张)?/g)) { out.push([MODE_OF[m[1]], 'deal', +m[2]]); if (m[3]) out.push([MODE_OF[m[1]], 'dealer', +m[3]]); }
  for (const m of t.matchAll(/(祁东|冷江)[^。；（）\d]{0,8}?\s(\d+)\s*胡息/g)) out.push([MODE_OF[m[1]], 'minHu', +m[2]]);
  return out;
}
const KIND_OF_ZH = { 提: 'ti', 跑: 'pao', 偎: 'wei', 碰: 'peng', 吃: 'chi' };
// 文字里关于场景的说法，和场景对一遍：（a）“N 个提/跑/偎/碰/吃”：场景的桌面上这种亮牌正好 N 个（“第二个提”这样的序数不算）；
// （b）“XY 在等 Z”：手牌里有 XY 这一摞，XY 加 Z 引擎判成一个完整的门子，步里有翻出的牌（center）时 Z 就是那张牌；（c）玩法名后面的数和 MODES_WANT 一样
function checkSceneWords() {
  for (const l of ALL_LESSONS()) l.steps.forEach((s, si) => {
    const where = l.id + '#' + (si + 1), card = TU.fmt(s.text.join('')), all = TU.fmt(s.text.concat(cmpCells(s), s.ok || [], s.hint || [], Object.values(s.wrong || {})).join(''));
    const table = [].concat(...(s.scene || []).map((sc) => sc.table || [])).map((m) => m.kind);
    if (table.length) for (const m of card.matchAll(/(?<!第)([二两三四])个(提|跑|偎|碰|吃)/g)) { const have = table.filter((k) => k === KIND_OF_ZH[m[2]]).length; if (have !== numVal(m[1])) fail(where, 'the text says ' + m[0] + ', the table in the scene shows ' + have); }
    const fan = ((s.scene || []).find((x) => x.fan) || {}).fan, ctr = ((s.scene || []).find((x) => x.center) || {}).center;
    for (const m of all.matchAll(new RegExp('([' + TILE + ']{2})\\s*在等(?:一张)?\\s*([' + TILE + '])', 'g'))) {
      if (fan && fan.split('|').indexOf(m[1]) < 0) fail(where, 'the text says ' + m[1] + ' 在等 ' + m[2] + ', but no stack of the hand is ' + m[1]);
      if (!whole(tl(m[1]).concat(tl(m[2])))) fail(where, 'the text says ' + m[1] + ' 在等 ' + m[2] + ', but ' + m[1] + m[2] + ' is not a whole 门子 (the engine says so)');
      if (ctr && m[2] !== ctr) fail(where, 'the text says ' + m[1] + ' 在等 ' + m[2] + ', the card on the table is ' + ctr);
    }
    for (const [mode, what, n] of modeNums(all)) { const want = what === 'deal' ? MODES_WANT[mode].deal : what === 'dealer' ? MODES_WANT[mode].deal + 1 : MODES_WANT[mode].minHu; if (n !== want) fail(where, 'the text gives ' + n + ' for the ' + what + ' of ' + mode + ', the rule set has ' + want); }
  });
}
// 开局页的四个开关（ui.js）、FACT startsw 的文字、第二层“放炮、翻醒、打明跑”那一步列的开关、冷江课指向的开关：不多不少，顺序也一样
function checkSwitchText() {
  const names = SW_WANT.map((x) => x[1]);
  eq('start page: the switches drawn in ui.js (data-act, short name), in the order they are drawn: exactly these six, not more and not fewer', START_SW, SW_WANT);
  eq('start page: 翻醒 is not one of the switches', names.indexOf('翻醒'), -1);
  const modes = TU.LESSONS2.find((x) => x.id === 'modes'), body = TU.fmt(modes.steps[2].text.join('')), m = body.match(new RegExp('开局页能改的开关(?:有(' + NUM_RE + ')个)?：([^；。]*)；翻醒不能改'));
  if (!m) fail('modes#3', 'it must say what the start page lets you change: "开局页能改的开关：…；翻醒不能改"');
  else {
    if (m[1] != null) eq('modes#3: if it counts the switches, N is the number of switches on the start page', numVal(m[1]), SW_WANT.length);
    eq('modes#3: the switches it lists (a bracket after one is its explanation, not one more), in the order of the page', m[2].replace(/（[^）]*）/g, '').split('、'), names);
    if (!/放炮必胡（别人打出的牌能胡就必须胡[，）]/.test(m[2])) fail('modes#3', '放炮必胡 is not explained where it is first listed: ' + m[2]);
    // 必胡开关在开局页是“放炮开着才画”（读 ui.js），课里列它的地方就得这样说；ui.js 改成一直画，这句话也得跟着改
    eq('start page: ui.js draws the 放炮必胡 switch only while 放炮 is on', MUST_ONLY_WITH_FANG, true);
    if (MUST_ONLY_WITH_FANG !== /放炮必胡（[^）]*放炮开着才有这个开关）/.test(m[2])) fail('modes#3', 'the start page draws the 放炮必胡 switch only while 放炮 is on, so where it is listed the text must say 放炮开着才有这个开关: ' + m[2]);
    if (!/跑牌自动进行（[^）]*关掉[^）]*问你[^）]*）/.test(m[2])) fail('modes#3', '跑牌自动进行 is not explained where it is listed (关掉…问你…): ' + m[2]);
    // 一炮多响也是“放炮开着才画”（读 ui.js），列它的地方要说它是什么、什么时候才有
    eq('start page: ui.js draws the 一炮多响 switch only while 放炮 is on', MULTI_ONLY_WITH_FANG, true);
    if (!/放炮必胡（[^）]*放炮开着才有这个开关）、一炮多响（也是）/.test(m[2])) fail('modes#3', 'the start page draws the 一炮多响 switch only while 放炮 is on, so it must be listed right after 放炮必胡（…放炮开着才有这个开关） as 一炮多响（也是）: ' + m[2]);
  }
  const lj = TU.LESSONS2.find((x) => x.id === 'lengjiang').steps[1], t = TU.fmt(lj.text.join(''));
  if (!/开局页上的开关/.test(t)) fail('lengjiang#2', 'it must point at the switches of the start page (not at one of them): ' + t);
  const f = TU.FACTS.startsw.text;
  eq('FACT startsw: it names the switches of the start page, in order, and how many', f.indexOf(names.join('、') + '零一二三四五六七八九十'[names.length] + '项') >= 0, true);
}
function checkFactText() {
  for (const [id, sp] of Object.entries(FACT_TEXT)) {
    const t = TU.FACTS[id] && TU.FACTS[id].text;
    if (!t) { fail('fact text ' + id, 'no such fact'); continue; }
    sp.must.forEach((re) => { if (!re.test(t)) fail('fact text ' + id, 'its text no longer says ' + re + '  (it says: ' + t + ')'); });
    sp.not.forEach((re) => { if (re.test(t)) fail('fact text ' + id, 'its text says something it must not: ' + re + '  (it says: ' + t + ')'); });
  }
}

(async () => {
  const printTable = process.argv.includes('--table');
  // 1. 课程数据格式 --------------------------------------------------------------------------------
  const L = TU.LESSONS, TYPES = ['say', 'look', 'tap', 'press', 'recap'], used = {}, stepText = {};
  eq('lessons', L.map((l) => l.id), ['tiles', 'goal', 'round', 'melds', 'priority', 'pitfalls']);
  eq('COMING: no placeholder is left on the course list (all six layer-1 lessons exist)', TU.COMING, []);
  // 文字里允许直接写的数字，按规则断言列：这一步用到的断言里有一条列了这个数才行（80 张、20 种、每种 4 张；一手 5 个门子；胡息 0/3/6；常见麻将 13/14 张）。
  // 其余数字走 {…} 从引擎取。例：第 2 课小结把“大字 6”写成“4”，这一步的断言只列了 3、6、0，就红。
  const NEW_LEN = ['melds', 'priority', 'pitfalls'];          // 第 4 课起：标题加正文（不含空白）不超过 150（第 3 课有一步是 152，老的那一步按正文 150 量）
  const FACT_NUMS = { xing: ['1'], weiting: ['1'], score: ['6', '8', '1', '3', '5', '2'],          // 祁东的囤 × 番：每醒 1 囤；6 到 8 胡 1 囤、每多 3 胡、5 / 3 / 2 番
    deck80: ['80', '20', '10', '4'], win15: ['5'], hutable: ['3', '6', '0'], mj13: ['13', '14'],
    lj_mt2: ['10', '12'], lj_mt100: ['13', '100'], lj_mt_net: ['200'], lj_pay: ['100', '200'], lj_match: ['100'], lj_peel: ['100', '30', '40', '130', '80', '50'], lj_fine: ['30', '10'] };      // 冷江的名堂和结算：红字 10 到 12 张、13 张起、算 100、当地打法的算例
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
      if (NEW_LEN.indexOf(l.id) >= 0 && (s.title + shown).replace(/\s/g, '').length > 150) fail(where, 'title + text without spaces is ' + (s.title + shown).replace(/\s/g, '').length + ' characters, the limit is 150');
      // 文字和场景要一致：说“全部成了门子”，场景里每一组都得是完整门子；说“N 个门子”，场景里完整的门子正好 N 个
      { const cl = claimsOf(shown), units = sceneUnits(s);
        if (units && cl.all && units.some((u) => !u)) fail(where, 'the text says everything is a 门子, but ' + units.filter((u) => !u).length + ' of ' + units.length + ' groups in the scene are not');
        if (units) cl.counts.forEach((n) => { const have = units.filter(Boolean).length; if (n !== have) fail(where, 'the text says ' + n + ' 个门子, the scene has ' + have); }); }
      // 文字里关于牌的说法，场景里必须有：“一对”“三张一样”“四张一样”“手里有三张”“N 种”“翻出了 X”“一对 X”“手里有 XY”
      { const gs = sceneGroups(s), has = (n, roles) => gs.some((g) => g.cards.length === n && allSame(g.cards) && (!roles || roles.indexOf(g.role) >= 0));
        stepText[where] = TU.fmt(rawAll); const shownAll = TU.fmt(rawAll);
        if (gs.length) {
          if (/手里(正好)?有一对/.test(shown) && !has(2, ['hand', 'plain'])) fail(where, 'the text says 手里有一对, but the scene has no pair in the hand');
          if (/三张一样/.test(shown) && !has(3)) fail(where, 'the text says 三张一样, but the scene has no such three');
          if (/四张一样/.test(shown) && !has(4)) fail(where, 'the text says 四张一样, but the scene has no such four');
          if (/手里有三张/.test(shown) && !has(3, ['hand', 'plain', 'group'])) fail(where, 'the text says 手里有三张, but the scene has no three in the hand');
          const kinds = new Set(gs.filter((g) => g.kind).map((g) => g.kind));
          for (const m of shown.matchAll(/([二三四五六七八九十])种/g)) if (kinds.size && SN.indexOf(m[1]) + 1 !== kinds.size) fail(where, 'the text says ' + m[1] + ' 种, the scene shows ' + kinds.size + ' kinds');
          const fanS = (s.scene.find((x) => x.fan) || {}).fan, ctr = (s.scene.find((x) => x.center) || {}).center;
          const oneAll = (re) => { const m = shownAll.match(re); return m && m[1]; }, cntIn = (ch) => tl(fanS).filter((t) => nm(t) === ch).length;
          const flipped = oneAll(new RegExp('翻出了\\s*([' + TILE + '])')), have = oneAll(new RegExp('手里有\\s*([' + TILE + ']{2})(?![' + TILE + '])'));
          if (flipped && ctr && flipped !== ctr) fail(where, 'the text says 翻出了 ' + flipped + ', the card on the table is ' + ctr);
          const allOf = (re) => Array.from(shownAll.matchAll(re)).map((m) => m[1]);
          if (fanS) allOf(new RegExp('(?<!没有)一对\\s+([' + TILE + '])', 'g')).forEach((x) => { if (cntIn(x) !== 2) fail(where, 'the text says 一对 ' + x + ', the hand has ' + cntIn(x) + ' of it'); });
          if (fanS) allOf(new RegExp('(?:手里有|还有)一张\\s+([' + TILE + '])', 'g')).forEach((x) => { if (cntIn(x) !== 1) fail(where, 'the text says 一张 ' + x + ', the hand has ' + cntIn(x) + ' of it'); });
          if (fanS) allOf(new RegExp('没有一对\\s+([' + TILE + '])', 'g')).forEach((x) => { if (cntIn(x) === 2) fail(where, 'the text says 没有一对 ' + x + ', but the hand has a pair of it'); });
          if (fanS && ctr) for (const m of shownAll.matchAll(new RegExp('([' + TILE + ']{2}) 加上 ([' + TILE + '])', 'g'))) { if (!fanS.split('|').some((st) => st.indexOf(m[1]) >= 0)) fail(where, 'the text says ' + m[1] + ' 加上 ' + m[2] + ', but no stack of the hand is ' + m[1]); if (m[2] !== ctr) fail(where, 'the text says ' + m[1] + ' 加上 ' + m[2] + ', the card on the table is ' + ctr); }
          if (have && fanS && !fanS.split('|').some((st) => st.indexOf(have) >= 0)) fail(where, 'the text says 手里有 ' + have + ', but no stack of the hand is ' + have);
        } }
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
        if (sc.table) sc.table.forEach((m) => { add(m.cards); meldSpec(where, m); });
        if (sc.flow) {            // “手里 ＋ 翻出 → 亮出来的”：箭头前面的牌才算（后面是同一批牌换了个样子），前后的牌必须一样
          const bef = [], aft = []; let side = bef;
          sc.flow.forEach((it) => { if (it === '→') side = aft; else if (typeof it !== 'string') side.push(it.cards || it.meld.cards); });
          { const mm = sc.flow.filter((it) => it.meld).pop(); for (const m of shown.matchAll(/([二三四])张亮在桌上/g)) if (mm && mm.meld.cards.length !== '二三四'.indexOf(m[1]) + 2) fail(where, 'the text says ' + m[1] + '张亮在桌上, the meld in the scene has ' + mm.meld.cards.length + ' cards'); }
          bef.forEach(add); eq(where + ' flow keeps the cards', tl(bef.join('')).sort((a, b) => a - b), tl(aft.join('')).sort((a, b) => a - b));
          sc.flow.forEach((it) => { if (it.meld) meldSpec(where, it.meld); });
        }
      });
      cnt.forEach((v, t) => { if (v > 4) fail(where, nm(t) + ' appears ' + v + ' times in one scene'); });
      if (s.type === 'tap') { if (!s.scene.some((x) => x.fan && x.target)) fail(where, 'tap step without a target'); if (!s.hint) fail(where, 'tap step without a hint'); }
      if (s.type === 'press') { const pk = (s.scene || []).find((x) => x.pick), BTN = pk ? pk.pick.map((o) => o[0]) : ['chi', 'peng', 'pass', 'hu']; if (pk && s.scene.some((x) => x.acts)) fail(where, 'a press step has either the four buttons or its own options, not both'); if (BTN.indexOf(s.answer) < 0) fail(where, 'press step with answer ' + s.answer); BTN.filter((k) => k !== s.answer).forEach((k) => { if (!s.wrong || !s.wrong[k]) fail(where, 'no hint for the wrong button ' + k); }); if (s.wrong && s.wrong[s.answer]) fail(where, 'a hint for the right button'); }
    });
  }
  // 规则状态：用到“不是已定”的规则断言的课，小结最后一段必须是免责句
  for (const l of L) {
    const unruled = [...new Set([].concat(...l.steps.map((s) => (s.facts || []).map((f) => TU.FACTS[f] && TU.FACTS[f].rule).filter((x) => x && RULE_SETTLED.indexOf(x) < 0))))];
    const recap = l.steps[l.steps.length - 1];
    if (unruled.length && recap.text[recap.text.length - 1] !== DISCLAIMER) fail('lesson ' + l.id, 'uses rules whose rule status is not 已定 (' + unruled.join(',') + '), so the last paragraph of the recap must be the disclaimer');
  }
  for (const id of Object.keys(PHRASES)) {
    const texts = (used[id] || []).map((k) => stepText[k]);
    if (!texts.length) fail('phrases ' + id, 'no step uses this fact');
    PHRASES[id].must.forEach((re) => { if (!texts.some((t) => re.test(t))) fail('phrases ' + id, 'no step that uses this fact says ' + re); });
    PHRASES[id].not.forEach((re) => { (used[id] || []).forEach((k) => { if (re.test(stepText[k])) fail('phrases ' + id, k + ' says something this fact rules out: ' + re); }); });
  }
  // 前三课的小改：每处钉在它所在的那一步
  for (const [k, res] of Object.entries(STEP_PHRASES)) res.forEach((re) => { if (!re.test(stepText[k] || '')) fail('step phrases ' + k, 'this step no longer says ' + re); });
  // 按位置钉住的句子、术语的解释、“有 N 件事”、文字和场景的对应、开局页的四个开关、断言自己的文字
  checkSpots(); checkTerms(); checkCount(); checkPickText(); checkSceneWords(); checkSwitchText(); checkFactText(); checkFaceText();
  // “第 N 课”指的是真讲碰、吃、偎、提、跑的那一课
  for (const [k, t] of Object.entries(stepText)) for (const m of t.matchAll(/第 (\d+) 课/g)) { const tgt = L[+m[1] - 1]; if (!tgt || !['peng', 'chi', 'wei', 'ti', 'pao'].every((f) => tgt.steps.some((s) => s.facts.indexOf(f) >= 0))) fail(k, '第 ' + m[1] + ' 课 is not the lesson that teaches 碰、吃、偎、提、跑'); }
  // 第 3 课副标题：写的是课文里用的词（翻牌、拿牌、打牌），不再有“抢牌”
  { const r = L.find((l) => l.id === 'round'), txt = r.steps.map((s) => s.title + s.text.join('')).join('');
    if (/抢牌/.test(L.map((l) => l.title + l.blurb + l.steps.map((s) => s.title + s.text.join('') + (s.ok || '')).join('')).join(''))) fail('blurb', '抢牌 is still in the lessons');
    for (const w of ['翻牌', '拿牌', '打牌']) { if (r.blurb.indexOf(w) < 0) fail('blurb round', 'the subtitle lost ' + w); if (txt.indexOf(w) < 0) fail('blurb round', w + ' is in the subtitle but the lesson text never uses it'); } }
  // 2. 规则断言的出处 -----------------------------------------------------------------------------
  for (const id of Object.keys(TU.FACTS)) {
    const f = TU.FACTS[id];
    if (!f.text) fail('fact ' + id, 'no text');
    if (!(f.readme || f.engine || f.rule || f.ui || f.common || f.research)) fail('fact ' + id, 'no source');
    [].concat(f.rule || []).forEach((rl) => { if (!RULE_STATUS[rl]) fail('fact ' + id, 'unknown rule id ' + rl); });
    if (f.research && !/^调研 §三/.test(f.research)) fail('fact ' + id, 'a research-tier source must start with 调研 §三 and say which row or item: ' + f.research);
    if (f.readme && README.indexOf(f.readme) < 0) fail('fact ' + id, 'README no longer contains: ' + f.readme);
    [].concat(f.engine || []).forEach((nm2) => { if (!CHECKS[nm2]) fail('fact ' + id, 'no engine check named ' + nm2); });
    if (!used[id]) fail('fact ' + id, 'not used by any step');
  }
  // FACTS 的 id 全仓库唯一：写在源文件里的每个 id 只能出现一次（对象字面量里同名的，后一条悄悄盖掉前一条，前一条的出处和引擎检查就没人跑了：B1 合并时出过事），
  // 而且写在源文件里的 id 就是 FACTS 里的 id（r_ 开头的是从调研表生成的）；每个引擎检查（CHECKS 里的名字）至少被一条断言引用，没人引用的检查永远不会跑
  { const src = fs.readFileSync(path.join(__dirname, '..', 'tutorial.js'), 'utf8'), ids = [];
    for (const re of [/const FACTS = \{\r?\n([\s\S]*?)\r?\n  \};/g, /Object\.assign\(FACTS, \{\r?\n([\s\S]*?)\r?\n  \}\);/g]) for (const m of src.matchAll(re)) for (const k of m[1].matchAll(/^ {4}([A-Za-z0-9_]+): \{/gm)) ids.push(k[1]);
    eq('FACTS source: no id is written twice', ids.filter((id, i) => ids.indexOf(id) !== i), []);
    eq('FACTS source: the ids in the source are the ids of FACTS (except the generated r_…)', ids.slice().sort(), Object.keys(TU.FACTS).filter((k) => !/^r_/.test(k)).sort());
    const refd = new Set([].concat(...Object.values(TU.FACTS).map((f) => [].concat(f.engine || []))));
    eq('CHECKS: every engine check is referenced by at least one fact (an unreferenced one never runs)', Object.keys(CHECKS).filter((n) => !refd.has(n)), []); }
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
  // 第 4 课：每一行“手里 ＋ 翻出 → 亮出来的”让引擎真走一遍；练习步的答案由引擎推（座位 0 手里是场景里的手牌，上家翻出场景里那张牌，引擎问座位 0 什么，答案就是什么）
  for (const l of L) for (let si = 0; si < l.steps.length; si++) {
    const st = l.steps[si], where = l.id + '#' + (si + 1);
    for (const sc of st.scene || []) if (sc.flow) await flowByEngine(where, sc.flow);
    if (st.type === 'press' && st.answer !== 'hu' && !st.scene.some((x) => x.pick)) {
      const f = st.scene.find((x) => x.fan).fan, c = tl(st.scene.find((x) => x.center).center)[0]; let plans = null;
      const r = rig({ 0: { hand: f } }, { chi: (p, pl) => { plans = pl; return null; } });
      const who = (st.text.join('').match(/(上家|下家|对家)[^，。]{0,12}翻出了/) || [])[1];          // 课文里写了谁翻出，就让那个座位翻（座位 0 是“你”，3 是上家，1 是下家，2 是对家）；没写“别人”，默认上家
      await r.g.react(who ? { 上家: 3, 下家: 1, 对家: 2 }[who] : 3, c, 'flip');
      eq(where + ' press: the hand has 14 cards', tl(f).length, 14);
      eq(where + ' press: the engine asks seat 0 about exactly one thing, the answer', [...new Set(r.asked.filter((a) => a.p === 0).map((a) => a.q))], [st.answer]);
      if (st.answer === 'chi') eq(where + ' press: one way to 吃, one group', plans && plans.map((pl) => pl.map((g) => g.slice().sort((a, b) => a - b).join())), [['2,3,4']]);
    }
  }
  // 第 5 课的两个练习步：答案由引擎推。座位 0 是“你”，座位 3 是上家，座位 1 是下家，座位 2 是对家
  { const l = L.find((x) => x.id === 'priority');
    { const st = l.steps[1], f = st.scene.find((x) => x.fan).fan, c = tl(st.scene.find((x) => x.center).center)[0], where = 'priority#2';
      eq(where + ' press: the hand has 14 cards, a pair of the flipped card among them', [tl(f).length, tl(f).filter((t) => t === c).length], [14, 2]);
      const r = rig({ 0: { hand: f } }, { hu: () => false }), res = await r.g.react(0, c, 'flip');          // 自己翻出
      eq(where + ' press: the engine asks seat 0 about exactly one thing, the answer (not the 偎 that would come by itself)', [[...new Set(r.asked.filter((a) => a.p === 0).map((a) => a.q))], r.asked.length], [[st.answer], 1]);
      eq(where + ' press: say 过 and the 偎 follows by itself', [r.g.players[0].melds.map((m) => m.kind), res.type], [['wei'], 'discard']);
      eq(where + ' press: the win the engine offers, and what the independent checker says about it (偎 3 + 一二三 3 + 壹贰叁 6)', [r.asked[0].hu, specHu(pl0(f), c, 'self', true)], [12, 12]);
      const y = rig({ 0: { hand: f } }, { hu: () => true }), win = await y.g.react(0, c, 'flip');
      eq(where + ' press: say 胡 and seat 0 wins, with no 偎 made', [win.win && win.win.winner, y.g.players[0].melds.length], [0, 0]); }
    { const st = l.steps[3], f = st.scene.find((x) => x.fan).fan, t = tl(st.scene.find((x) => x.center).center)[0], where = 'priority#4', keys = st.scene.find((x) => x.pick).pick.map((o) => o[0]);
      const seats = { 0: { hand: f }, 1: { hand: '三三' + junk(12, t) }, 2: { hand: TU.WINS.A.hand } };          // 你手里是场景里的牌；下家一对 三；对家是能胡的那手牌
      eq(where + ' press: the options are you, the next seat, the seat across', keys, ['s0', 's1', 's2']);
      eq(where + ' press: the card is the one the 对家 can win on, and 上家 flips it', [t, TU.WINS.A.c === nm(t)], [tl('三')[0], true]);
      const who = async (o) => { const r = rig(seats, o), res = await r.g.react(3, t, 'flip'); return { q: r.asked.map((a) => a.q + a.p), key: 's' + (res.win ? res.win.winner : r.g.players.findIndex((p, i) => i !== 3 && p.melds.length)) }; };
      const all = await who({ hu: () => true, peng: () => true, chi: (p, pl) => pl[0] });
      eq(where + ' press: everybody says yes: the engine gives the card to the answer, and asks only that one', [all.key, all.q], [st.answer, ['hu2']]);
      eq(where + ' press: 胡 declined: the card goes to 下家 (碰), which is what the hint for the 对家-less case says', (await who({ hu: () => false, peng: () => true, chi: (p, pl) => pl[0] })).key, 's1');
      eq(where + ' press: 胡 and 碰 declined: you get it (吃)', (await who({ hu: () => false, peng: () => false, chi: (p, pl) => pl[0] })).key, 's0');
      eq(where + ' press: all three really want the card (the questions, in order, when everybody declines)', (await who({ hu: () => false, peng: () => false, chi: () => null })).q, ['hu2', 'peng1', 'chi0']); }
  }
  // 第 6 课的练习步：答案由引擎推。测试自己写一份答案表（和课程数据里的 answer 分开）
  { const l = L.find((x) => x.id === 'pitfalls'), SPEC = { 2: 'no', 3: 'ask', 4: 'b', 5: 'no', 6: 'pao' };
    const stepAt = (n) => l.steps[n - 1], fanOf = (st) => st.scene.find((x) => x.fan).fan, cOf = (st) => tl(st.scene.find((x) => x.center).center)[0], keysOf = (st) => st.scene.find((x) => x.pick).pick.map((o) => o[0]);
    const asks = (r, q) => r.asked.some((a) => a.p === 0 && a.q === q);
    for (const n of [2, 3, 4, 5, 6]) { const st = stepAt(n); eq('pitfalls#' + n + ' press: the lesson\'s answer is the one this test expects', st.answer, SPEC[n]); }
    { const st = stepAt(2), f = fanOf(st), t = cOf(st), where = 'pitfalls#2';          // 臭牌：自己打出过的 三，没人要；之后上家又翻出 三
      eq(where + ' press: the hand has 14 cards, 四五 among them, and the card is 三', [tl(f).length, f.split('|').indexOf('四五') >= 0, nm(t)], [14, true, '三']);
      const r = rig({ 0: { hand: f } }); await r.g.react(0, t, 'discard'); r.asked.length = 0; await r.g.react(3, t, 'flip');
      const c = rig({ 0: { hand: f } }); await c.g.react(3, t, 'flip');
      eq(where + ' press: after seat 0 dropped a 三 itself, 上家\'s 三 is not asked about; without that it would be', [asks(r, 'chi') ? 'ask' : 'no', asks(c, 'chi') ? 'ask' : 'no'], [SPEC[2], 'ask']); }
    { const st = stepAt(3), f = fanOf(st), t = cOf(st), where = 'pitfalls#3';          // 放过 三 之后翻出 叁
      eq(where + ' press: the hand has 14 cards, 肆伍 among them, the card is the big 叁 and the text passes the small 三', [tl(f).length, f.split('|').indexOf('肆伍') >= 0, nm(t), /你放过了小字 三/.test(TU.fmt(st.text.join('')))], [14, true, '叁', true]);
      const r = rig({ 0: { hand: '四五' + junk(12, tl('三')[0]) } }); await r.g.react(3, tl('三')[0], 'flip');          // 座位 0 先对小字 三 按“过”
      eq(where + ' press: the small 三 asked seat 0 first (that is the 过)', r.asked.map((a) => a.q + a.p), ['chi0']);
      r.g.players[0].hand = hand0(f); r.asked.length = 0; await r.g.react(3, t, 'flip');
      const c = rig({ 0: { hand: f } }); await c.g.react(3, tl('三')[0], 'flip'); c.asked.length = 0; await c.g.react(3, tl('三')[0], 'flip');
      eq(where + ' press: the big 叁 is asked about; the small 三 again would not be', [asks(r, 'chi') ? 'ask' : 'no', asks(c, 'chi') ? 'ask' : 'no'], [SPEC[3], 'no']); }
    { const st = stepAt(4), f = fanOf(st), t = cOf(st), where = 'pitfalls#4', keys = keysOf(st);          // 比牌
      eq(where + ' press: the hand has 14 cards: 四五, 一二 and one 三 among them, the card is 三', [tl(f).length, ['四五', '一二', '三'].every((x) => f.split('|').indexOf(x) >= 0), nm(t)], [14, true, '三']);
      eq(where + ' press: the options are only 三四五, 三四五 and 一二三, nothing', keys, ['a', 'b', 'c']);
      let plans = null; const r = rig({ 0: { hand: f } }, { chi: (p, pl) => { plans = pl; return null; } }); await r.g.react(3, t, 'flip');
      const got = !asks(r, 'chi') ? 'c' : plans[0].length === 1 ? 'a' : 'b';
      eq(where + ' press: seat 0 is asked, and the only way to 吃 is two groups, 一二三 and 三四五', [got, plans && plans.map((pl) => pl.map((g) => g.map(nm).join('')).sort().join('+'))], [SPEC[4], ['一二三+三四五']]); }
    { const st = stepAt(5), f = fanOf(st), t = cOf(st), where = 'pitfalls#5';          // 过胡：同样的 三 又翻出
      eq(where + ' press: the hand is the 14-card winning hand of lesson 3 and the card wins on it, worth 6', [f, TU.WINS.A.hand === f, nm(t) === TU.WINS.A.c, specHu(pl0(f), t, 'flip', true)], [f, true, true, 6]);
      const r = rig({ 0: { hand: f } }, { hu: () => false }); await r.g.react(3, t, 'flip'); const first = asks(r, 'hu'); r.asked.length = 0; await r.g.react(3, t, 'flip');
      eq(where + ' press: the first 三 asked about 胡 (that is the 过), the second one is not asked about', [first, asks(r, 'hu') ? 'ask' : 'no'], [true, SPEC[5]]); }
    { const st = stepAt(6), tb = st.scene.find((x) => x.table).table, t = cOf(st), where = 'pitfalls#6';          // 死手
      eq(where + ' press: the table shows one 偎 of 五, and the card is the 4th 五', [tb.map((m) => m.kind + m.cards), nm(t)], [['wei五五五'], '五']);
      const r = rig({ 0: { hand: '', melds: [mk('wei', '五')] } }); r.g.players[0].dead = true; await r.g.react(3, t, 'flip');
      const got = r.asked.some((a) => a.p === 0 && a.q === 'hu') ? 'hu' : r.g.players[0].melds.some((m) => m.kind === 'pao') ? 'pao' : 'no';
      eq(where + ' press: a dead seat is not asked about 胡, and the 偎 becomes a 跑', [got, r.asked.length], [SPEC[6], 0]); }
  }
  // 4. 检查本身是活的：改掉预期的一个数，检查就该报错 ---------------------------------------------------
  { const save = E.MODES.qidong.minHu; E.MODES.qidong.minHu = 7; const before = bad; quiet = true; try { CHECKS.minhu(); } catch (e) { /* */ } quiet = false; const caught = bad > before; bad = before; E.MODES.qidong.minHu = save;
    if (!caught) fail('meta', 'changing MODES.qidong.minHu was not caught'); }
  { const save = E.HU.kan[1]; E.HU.kan[1] = 5; const before = bad; quiet = true; CHECKS.hutable(); quiet = false; const caught = bad > before; bad = before; E.HU.kan[1] = save;
    if (!caught) fail('meta', 'changing HU.kan was not caught'); }
  // 新加的核对本身是活的：在内存里把课文改成指定的“错的样子”（整句整段换掉，做完改回去），它们必须红；课文以后换了说法，这里也不会因为“找不到要改的那几个字”而失灵。claimsOf、modeNums 这两个小函数的说法也钉住
  { const redOf = (f) => { const before = bad; quiet = true; try { f(); } catch (e) { bad++; } quiet = false; const caught = bad > before; bad = before; return caught; };
    const setTo = (name, obj, key, to, check) => { const old = obj[key]; if (JSON.stringify(old) === JSON.stringify(to)) return fail('meta ' + name, 'the "wrong" version is what the lesson says now: the meta test has nothing to test'); obj[key] = to; let caught; try { caught = redOf(check); } finally { obj[key] = old; } if (!caught) fail('meta ' + name, 'was not caught'); };
    const sb = stepByKey, ST = (k) => sb(k).text;
    const p5 = (t) => '偎、提、跑自动进行，吃、碰、胡要你按' + t;
    setTo('SPOTS: priority#4 wrong hint says 吃排在最前 (V08)', sb('priority#4').wrong, 's0', '吃排在最前：有人能碰，有人能胡，也先轮到你。', checkSpots);
    setTo('SPOTS: priority#2 body loses 能胡就先问你胡不胡', ST('priority#2'), 1, '点对的按钮。', checkSpots);
    setTo('SPOTS: priority#8 recap loses 能胡的牌，先问你胡不胡', ST('priority#8'), 0, p5('。'), checkSpots);
    setTo('SPOTS: pitfalls#6 ok says 自动变成提 (V11)', sb('pitfalls#6'), 'ok', '对！死手不能胡、不能吃碰，可桌上的偎、提、跑照样自动进行：偎着的 五 自动变成提。', checkSpots);
    setTo('SPOTS: pitfalls#3 hint says 同一种牌 (V09)', sb('pitfalls#3').wrong, 'no', '大字 叁 和小字 三 是同一种牌，放过了就不会再问。', checkSpots);
    setTo('SPOTS: the step the spots point at has lost its text (a step moved)', sb('priority#4'), 'text', ['x'], checkSpots);
    setTo('TERMS: 臭牌 loses its explanation', ST('pitfalls#1'), 0, '有五件事，新手在牌桌上最容易踩：自己打出或翻出的牌、放过的牌、吃牌时手里有同一张（比牌）、放过的胡（过胡）、没牌可打（死手）。', checkTerms);
    setTo('TERMS: 对家 loses its explanation', ST('priority#4'), 0, '上家翻出了 三。你手里有 四五，能吃；下家手里有两张 三，能碰；对家的牌正好能胡。', checkTerms);
    setTo('TERMS: 闲家 loses its explanation', ST('priority#6'), 1, '平时庄家先打一张牌；起手有两个提就不一样：庄家不补牌也不打牌，直接轮到下家翻牌；闲家补一张牌。', checkTerms);
    setTo('TERMS: 对家 is used in an earlier step, before it is explained', ST('priority#3'), 1, '胡最大，其次是碰，吃排在最后。对家也一样。', checkTerms);
    const things = (n, list) => '有' + n + '事，新手在牌桌上最容易踩：' + list + '。';
    const five = '自己打出或翻出的牌、放过的牌（这两种叫臭牌）、吃牌时手里有同一张（比牌）、放过的胡（过胡）、没牌可打（死手）';
    setTo('COUNT: 有四件事 for five practice steps', ST('pitfalls#1'), 0, things('四件', five), checkCount);
    setTo('COUNT: 有 5 件事 is fine, 有 4 件事 (digits) is not', ST('pitfalls#1'), 0, things(' 4 件', five), checkCount);
    setTo('COUNT: one thing missing from the list', ST('pitfalls#1'), 0, things('五件', '自己打出或翻出的牌、放过的牌（这两种叫臭牌）、吃牌时手里有同一张（比牌）、没牌可打（死手）'), checkCount);
    setTo('COUNT: the title says 四个', sb('pitfalls#1'), 'title', '四个容易踩的坑', checkCount);
    setTo('SCENE: priority#6 shows one 提, the text says 两个提 (V13)', sb('priority#6').scene[0], 'table', [{ kind: 'ti', cards: '五五五五' }], checkSceneWords);
    setTo('SCENE: priority#6 says 三个提', ST('priority#6'), 1, '平时庄家先打一张牌；起手有三个提就不一样：庄家不补牌也不打牌，直接轮到下家翻牌；闲家（不是庄家的人）补一张牌。', checkSceneWords);
    setTo('SCENE: goal#6 says 在等一张 四', ST('goal#6'), 0, '你手里 {deal:qidong} 张牌，四个门子已经成型，剩下的 一二 在等一张 四。轮到翻牌，翻出了 三。点对的按钮。', checkSceneWords);
    setTo('SCENE: round#4 says 壹贰 在等 肆', ST('round#4'), 0, '你刚碰了一组，要从手里打出一张牌。三四五、六七八、九九玖 已经成了门子，壹贰 在等 肆，只有 拾 是落单的。点 拾，选中它，{op}。', checkSceneWords);
    setTo('SCENE: round#1 gives 冷江 the 祁东 number', ST('round#1'), 0, '祁东六胡抢每人发 {deal:qidong} 张牌，庄家多一张，共 {deal1:qidong} 张（冷江字牌每人 {deal:qidong} 张，庄家 {deal1:lengjiang} 张）。', checkSceneWords);
    setTo('SCENE: goal#5 gives 冷江 the 祁东 起胡线', ST('goal#5'), 0, '起胡线因玩法而不同：祁东六胡抢 {minHu:qidong} 胡息，冷江字牌 {minHu:qidong} 胡息（每人 {deal:lengjiang} 张）。开局页选玩法时能看到；教程里的例子都按祁东。', checkSceneWords);
    const sw = (list, tail, n) => '开局页能改的开关' + (n ? '有' + n + '个' : '') + '：' + list + (tail === undefined ? '；翻醒不能改。' : tail);
    const MULTI = '、一炮多响（也是）', four = '放炮、放炮必胡（别人打出的牌能胡就必须胡，放炮开着才有这个开关）' + MULTI + '、打明跑、跑牌自动进行（关掉就先问你跑不跑）';
    setTo('SWITCHES: modes#3 says 三个', ST('modes#3'), 3, sw(four, undefined, '三'), checkSwitchText);
    setTo('SWITCHES: modes#3 does not say that 翻醒 cannot be changed', ST('modes#3'), 3, sw(four, '。'), checkSwitchText);
    setTo('SWITCHES: modes#3 leaves out 跑牌自动进行', ST('modes#3'), 3, sw('放炮、放炮必胡（别人打出的牌能胡就必须胡）、一炮多响（也是）、打明跑'), checkSwitchText);
    setTo('SWITCHES: modes#3 lists 翻醒 as one of them', ST('modes#3'), 3, sw('翻醒、放炮必胡（别人打出的牌能胡就必须胡）、一炮多响（也是）、打明跑、跑牌自动进行'), checkSwitchText);
    setTo('SWITCHES: modes#3 does not explain 放炮必胡', ST('modes#3'), 3, sw('放炮、放炮必胡、一炮多响（也是）、打明跑、跑牌自动进行'), checkSwitchText);
    setTo('SWITCHES: modes#3 does not say that 放炮必胡 is only there while 放炮 is on', ST('modes#3'), 3, sw('放炮、放炮必胡（别人打出的牌能胡就必须胡）、一炮多响（也是）、打明跑、跑牌自动进行（关掉就先问你跑不跑）'), checkSwitchText);
    setTo('SWITCHES: modes#3 leaves out 一炮多响', ST('modes#3'), 3, sw(four.replace(MULTI, '')), checkSwitchText);
    setTo('SWITCHES: modes#3 gives 一炮多响 by name only', ST('modes#3'), 3, sw(four.replace(MULTI, '、一炮多响')), checkSwitchText);
    setTo('SWITCHES: modes#3 gives 跑牌自动进行 by name only', ST('modes#3'), 3, sw('放炮、放炮必胡（别人打出的牌能胡就必须胡，放炮开着才有这个开关）、一炮多响（也是）、打明跑、跑牌自动进行'), checkSwitchText);
    setTo('SPOTS: modes#3 says 放炮必胡 can always be changed', ST('modes#3'), 3, sw('放炮、放炮必胡（别人打出的牌能胡就必须胡，一直能改）、一炮多响（也是）、打明跑、跑牌自动进行（关掉就先问你跑不跑）'), checkSpots);
    setTo('SPOTS: lengjiang#2 says 这几项 (翻醒 among them) can be changed with the switches', ST('lengjiang#2'), 2, '这几项当地打法也没说到，是暂定的。和你们家的打法不同，就用开局页上的开关改。', checkSpots);
    setTo('SPOTS: priority#5 gives only half of the exception', ST('priority#5'), 2, '翻牌的人自己必须偎或提时除外：他不胡，别人就都不问了。', checkSpots);
    setTo('SPOTS: priority#1 first sentence says 吃、碰、跑', ST('priority#1'), 0, '吃、碰、跑是强制的，条件一到就自动进行，不问你；只有一个例外，下一步讲。', checkSpots);
    setTo('SPOTS: priority#1 first sentence says 可选', ST('priority#1'), 0, '偎、提、跑是可选的，条件一到牌桌会问你；只有一个例外，下一步讲。', checkSpots);
    setTo('SPOTS: priority#8 recap turns the order around', ST('priority#8'), 1, '几家想要同一张牌：先吃，再碰，再自动跑，最后胡；几家都能胡，按座次问；翻牌的人自己偎、提时，别人不被问胡。', checkSpots);
    setTo('SPOTS: priority#8 recap swaps 碰 and 自动跑', ST('priority#8'), 1, '几家想要同一张牌：先胡，再碰，再自动跑，最后吃；几家都能胡，按座次问；翻牌的人自己偎、提时，别人不被问胡。', checkSpots);
    setTo('PICK: priority#4 body gives the 胡 to 下家, the answer stays 对家', ST('priority#4'), 0, '上家翻出了 三。你手里有 四五，能吃；下家的牌正好能胡；对家（坐在你对面的一位）手里有两张 三，能碰。', checkPickText);
    setTo('PICK: priority#4 answer changed to 下家, the body still says 对家 can 胡', sb('priority#4'), 'answer', 's1', checkPickText);
    setTo('PICK: priority#4 body says two seats can 胡', ST('priority#4'), 0, '上家翻出了 三。你手里有 四五，能吃；下家手里有两张 三，能胡；对家（坐在你对面的一位）的牌正好能胡。', checkPickText);
    setTo('COUNT: pitfalls#1 lists five things, one of them is something else', ST('pitfalls#1'), 0, things('五件', '自己打出或翻出的牌、放过的牌（这两种叫臭牌）、吃牌时手里有同一张（比牌）、放过的胡（过胡）、打明跑'), checkCount);
    setTo('COUNT: pitfalls#1 lists the five things in another order', ST('pitfalls#1'), 0, things('五件', '自己打出或翻出的牌、放过的牌（这两种叫臭牌）、放过的胡（过胡）、吃牌时手里有同一张（比牌）、没牌可打（死手）'), checkCount);
    setTo('COUNT: pitfalls#1 has one more sentence, a false one', ST('pitfalls#1'), 1, '每件事先讲一句规矩，再给你一个牌桌上的场景，问你会发生什么。臭牌过一轮就能再吃。', checkCount);
    setTo('COUNT: pitfalls#1 has a false sentence in front of the list', ST('pitfalls#1'), 0, '死手还能胡。' + things('五件', five), checkCount);
    setTo('COUNT: a practice step of pitfalls is about something else than what the list says', sb('pitfalls#5'), 'title', '打明跑：放过的胡', checkCount);
    setTo('SWITCHES: modes#3 is the old sentence (这几项在开局页可以自己改)', ST('modes#3'), 3, '这几项在开局页可以自己改：放炮、放炮必胡、打明跑。', checkSwitchText);
    setTo('SWITCHES: lengjiang#2 points at 放炮 only', ST('lengjiang#2'), 2, '这几项他也没说到，是暂定的。和你们家的打法不同，就在开局页把“放炮”关掉。', checkSwitchText);
    setTo('SWITCHES: the FACT startsw says 翻醒 instead of 放炮必胡', TU.FACTS.startsw, 'text', '放炮、翻醒、打明跑、跑牌自动进行四项，开局页上可以自己开关（放炮必胡只在放炮开着时才有，跑牌自动进行和放炮无关）；选玩法时四项回到该玩法的默认值', checkSwitchText);
    setTo('FACT TEXT: the FACT startsw says 翻醒 instead of 放炮必胡', TU.FACTS.startsw, 'text', '放炮、翻醒、打明跑、跑牌自动进行四项，开局页上可以自己开关（放炮必胡只在放炮开着时才有，跑牌自动进行和放炮无关）；选玩法时四项回到该玩法的默认值', checkFactText);
    setTo('FACT TEXT: the FACT startsw says 三项', TU.FACTS.startsw, 'text', '放炮、放炮必胡、打明跑三项，开局页上可以自己开关（放炮必胡只在放炮开着时才有）；选玩法时三项回到该玩法的默认值', checkFactText);
    START_SW.push(['zz', '新开关']); { const caught = redOf(checkSwitchText); START_SW.pop(); if (!caught) fail('meta SWITCHES', 'a sixth switch on the start page was not caught'); }
    eq('claimsOf: only the sentences that count the scene count', [claimsOf('这样的一组叫一个门子。').counts, claimsOf('14 张牌分成 5 个门子，每个门子下面的数字是它的胡息').counts, claimsOf('你手里 14 张牌，四个门子已经成型，剩下的 一二 在等一张 三').counts, claimsOf('红字全在同一个门子里，这个门子全红').counts, claimsOf('手里有两个门子').counts], [[], [5], [4], [], [2]]);
    eq('claimsOf: 全部成了门子', [claimsOf('这手牌全部成了门子').all, claimsOf('这手牌也全部成了门子').all, claimsOf('一个门子').all], [true, true, false]);
    eq('modeNums: the number after the name of a rule set', [modeNums('冷江字牌每人 14 张'), modeNums('祁东六胡抢每人发 14 张牌，庄家多一张，共 15 张（冷江字牌每人 20 张，庄家 21 张）'), modeNums('祁东六胡抢 6 胡息，冷江字牌 15 胡息（每人 20 张）')],
      [[['lengjiang', 'deal', 14]], [['qidong', 'deal', 14], ['lengjiang', 'deal', 20], ['lengjiang', 'dealer', 21]], [['qidong', 'minHu', 6], ['lengjiang', 'minHu', 15]]]); }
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
    lengjiang: [['人数', '3 人'], ['每人', '20 张'], ['庄家', '21 张'], ['起胡线', '15 胡'], ['放炮', '开'], ['翻醒', '关'], ['打明跑', '开']]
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
    // (b) 冷江改成翻醒、不打明跑、不能胡打出的牌：开关的值跟着变
    withMode(() => { Object.assign(E.MODES.lengjiang, { xing: true, mingPao: false, huDiscard: false }); }, () => { Object.assign(E.MODES.lengjiang, { xing: false, mingPao: true, huDiscard: true }); }, () => {
      const rows = TU.modeCards().find((c) => c.id === 'lengjiang').rows;
      eq('MODES.lengjiang switches flipped: the cards follow', ['放炮', '翻醒', '打明跑'].map((k) => rows.find((r) => r.label === k).value), ['关', '开', '关']);
      eq('MODES.lengjiang switches flipped: the text tokens follow', [TU.fmt('{fang:lengjiang}'), TU.fmt('{xing:lengjiang}'), TU.fmt('{mingPao:lengjiang}')], ['不能', '要', '没有']);
      if (!red(checkCards)) fail('meta', 'the hard-coded card check did not go red when the MODES.lengjiang switches changed'); });
    // (c) MODES 里多一种玩法：多一张卡，名字和人数都进课文
    withMode(() => { E.MODES.zzmode = { id: 'zzmode', name: '测试玩法', n: 5, deal: 9, minHu: 2, huDiscard: false, xing: true, mingPao: false }; }, () => { delete E.MODES.zzmode; }, () => {
      const cards = TU.modeCards();
      eq('a new rule set in MODES: one more card', cards.map((c) => c.id), Object.keys(E.MODES));
      eq('a new rule set in MODES: its card', cards[cards.length - 1].rows.map((r) => r.value), ['5 人', '9 张', '10 张', '2 胡', '关', '开', '关']);
      eq('a new rule set in MODES: the count and the names in the text', [TU.fmt('{modeCount}'), TU.fmt('{modeNames}').indexOf('测试玩法') >= 0], ['3', true]);
      eq('a new rule set in MODES: its tokens', [TU.fmt('{n:zzmode}'), TU.fmt('{deal:zzmode}'), TU.fmt('{deal1:zzmode}'), TU.fmt('{minHu:zzmode}'), TU.fmt('{name:zzmode}')], ['5', '9', '10', '2', '测试玩法']); });
    eq('MODES restored: the cards and the text are what they were', [JSON.stringify(TU.modeCards()), text()], [base.cards, base.text]); }
  // 7. 第二层的免责句：讲到还没定下来的规则的课，小结最后一段必须是那句话 ------------------------------
  for (const l of TU.LESSONS2) {
    const facts = [].concat(...l.steps.map((s) => s.facts || [])), unsettled = facts.filter((f) => [].concat((TU.FACTS[f] || {}).rule || []).some((rl) => RULE_STATUS[rl] !== '已定'));
    const recap = l.steps[l.steps.length - 1], last = recap.text[recap.text.length - 1];
    if (unsettled.length && last.indexOf(TU.DISC_STD) < 0) fail('lesson ' + l.id, 'it uses rules whose rule status is not 已定 (' + [...new Set(unsettled)].join(',') + '), so the last paragraph of the recap must be: ' + TU.DISC_STD);
  }
  eq('the standard disclaimer sentence', TU.DISC_STD, '这一课按这个游戏现在的做法写，细节还没和各地的实际打法核对。');
  // 8. 第二层第 2、3 课（祁东、冷江）：数字和开关跟着 MODES；暂定的话、每醒几分、娄底放炮罚的位置 ------------------------
  { const lesson = (id) => TU.LESSONS2.find((l) => l.id === id), text = (l) => l.steps.map((s) => s.text.map((p) => TU.fmt(p)).join('')).join('\n');
    const digits = (t) => [...new Set(t.match(/\d+/g) || [])].sort();
    eq('layer 2 lessons, in order', TU.LESSONS2.map((l) => l.id), ['modes', 'qidong', 'lengjiang', 'elsewhere']);
    // 课文里出现的数字，正好是这个玩法的人数、每人张数、庄家张数、起胡线（写死的预期；课文里手写的数字另由“raw number”检查拦住）
    eq('lesson modes: the only number in the text is how many rule sets there are', digits(text(lesson('modes'))), [String(Object.keys(MODES_WANT).length)]);
    eq('lesson qidong: the numbers in the text are 4 people, 14 cards, the dealer\'s 15, the line 6, and those of the scoring (6 to 8 胡 1 囤, 3 胡 more, 5 / 3 / 2 番)', digits(text(lesson('qidong'))), ['1', '14', '15', '2', '3', '4', '5', '6', '8']);
    // 冷江：3 人、20 张、庄家 21 张、起胡线 15 来自 MODES；手写的：红字 10 到 12 张、13 张起（10、12、13），算 100（100），当地打法的算例 100 / 30 / 40 得 +130 / −80 / −50
    eq('lesson lengjiang: the numbers in the text are 3 people, 20 cards, the dealer\'s 21, the line 15, and what the local 名堂 and example say', digits(text(lesson('lengjiang'))), ['10', '100', '12', '13', '130', '15', '20', '200', '21', '3', '30', '40', '50', '80']);
    // 冷江：第一段、副标题写明这是当地的一种打法，只有一个来源
    eq('lesson lengjiang: the first paragraph says where the rules come from', lesson('lengjiang').steps[0].text[0], '冷江字牌按当地的一种打法做，只有一个来源，没有和更多人核对。');
    eq('DISC_LJ is that sentence', TU.DISC_LJ, lesson('lengjiang').steps[0].text[0]);
    eq('lesson lengjiang: the subtitle', lesson('lengjiang').blurb, '按当地的一种打法做，只有一个来源，没有和更多人核对');
    // 每醒几分是占位值：不写数字，写“还没定”
    for (const l of TU.LESSONS2) for (const st of l.steps) for (const p of st.text) { const t = TU.fmt(p);
      if (/每醒[^。；，]{0,6}[0-9一二两三四五六七八九十]\s*分|醒[^。；，]{0,4}加\s*[0-9一二两三四五六七八九十]\s*分/.test(t)) fail('lesson ' + l.id, 'a number of points per 醒 is written in the text (it is a placeholder): ' + t); }
    if (text(lesson('qidong')).indexOf('每醒加 1 囤') < 0 || /还没定/.test(text(lesson('qidong')))) fail('lesson qidong', 'it must say that a 醒 adds 1 囤, and no longer that it is not decided');
    // 祁东课的算分：名堂表的十个名字和番数、囤的算法都写在课里
    for (const re of [/6 到 8 胡 1 囤，每多 3 胡加 1 囤/, /天胡、地胡、黑胡、大红各 5 番，一点红、全大、全小、碰碰胡各 3 番，两立直、自摸 2 番/, /番数相加，没名堂算 1 番/, /一份 = （囤 \+ 醒加的囤）× 番/]) if (!re.test(text(lesson('qidong')))) fail('lesson qidong', 'the scoring page must say ' + re);
    if (/几胡几分/.test(text(lesson('qidong')))) fail('lesson qidong', 'it still says 几胡几分');
    // 娄底放炮罚不在 MODES 里，不是这个游戏的玩法：课里只有第 4 课（规则页的表）写它，别的课都不写
    for (const id of ['modes', 'qidong']) if (text(lesson(id)).indexOf('娄底') >= 0) fail('lesson ' + id, '娄底放炮罚 is not a rule set of this game (not in MODES); only layer 2 lesson 4 (the table of what the rule pages write) names it');
    if (text(lesson('lengjiang')).indexOf('娄底') >= 0) fail('lesson lengjiang', '娄底放炮罚 is not a rule set of this game, and the 冷江 lesson follows one local source, so it does not name it');
    eq('MODES has exactly the two rule sets (娄底放炮罚 is not one of them: 冷江字牌 is scored by 放炮罚)', Object.keys(E.MODES), ['qidong', 'lengjiang']);
    eq('MODES: how each rule set is scored', Object.keys(MODES_WANT).map((k) => E.MODES[k].scoring), Object.keys(MODES_WANT).map((k) => MODES_WANT[k].scoring));
    // 冷江课说的放炮罚：每个名堂的叫法和引擎里显示的一样；用的是“放炮罚”“剥皮”；不再写几胡几分；不写“冷江就是这样打”；每条规则话的出处是当地打法或网页
    { const t3 = lesson('lengjiang').steps.map((st) => st.text.map((p) => TU.fmt(p)).join('')), all = t3.join('\n');
      for (const name of ['一点珠', '一块匾', '红胡', '十三红', '乌胡', '自摸', '海底胡', '天胡', '地胡', '大卡胡', '卡胡']) if (t3[2].indexOf(name) < 0) fail('lesson lengjiang', 'the 名堂 page does not name ' + name);
      if (all.indexOf('三十胡') >= 0) fail('lesson lengjiang', 'the lesson says 三十胡: the game shows the local 冷江 word 大卡胡 (the id stays sanshihu)');
      for (const w of ['放炮罚', '剥皮', '累计', '满 100']) if (all.indexOf(w) < 0) fail('lesson lengjiang', 'the lesson never says ' + w);
      if (t3[2].indexOf('不是将') < 0 || TU.FACTS.lj_mt2.text.indexOf('不是将') < 0) fail('lesson lengjiang', 'the 一块匾 sentence and its fact must say that the all-red 门子 is not the 将 (a red pair does not make 一块匾; ljmt2 checks it)');
      for (const re of [/一点红/, /几胡几分/, /按网上公布/, /(冷江|当地)[^。；，]{0,4}(就是|都是|都)这(样|么)(打|算)/, /就是这样打|都是这样打|就是这么打|都这么打|都这样打/]) if (re.test(all)) fail('lesson lengjiang', 'the text says something it must not (' + re + ')');
      for (const id of ['lj_mt2', 'lj_mt100', 'lj_mt_net', 'lj_match', 'lj_peel', 'lj_pay']) if (![].concat(TU.FACTS[id].rule || []).some((rl) => rl === 'lj-local' || rl === 'lj-rule-pages')) fail('fact ' + id, 'a rule of the 放炮罚 must cite lj-local (the local source) or lj-rule-pages (the rule pages)');
      eq('lesson lengjiang: the rules of the local source cite lj-local', ['lj_mt2', 'lj_mt100', 'lj_peel'].map((id) => [].concat(TU.FACTS[id].rule).indexOf('lj-local') >= 0), [true, true, true]);
      eq('lesson lengjiang: the rules only the rule pages write cite lj-rule-pages (and say so)', ['lj_mt_net'].map((id) => [[].concat(TU.FACTS[id].rule).indexOf('lj-rule-pages') >= 0, /网上/.test(TU.FACTS[id].text)]), [[true, true]]);
      eq('lesson lengjiang: 满 100 才结算 is the rule pages\' word and the local source\'s too (docs/rules.md), and the lesson and its fact say so (not that the local examples only seem to)', [/网上规则页这样写，当地打法也这样说/.test(t3[3]), /当地打法也这样说/.test(TU.FACTS.lj_match.text), /像是|没有明说/.test(t3[3] + TU.FACTS.lj_match.text), ['lj-rule-pages', 'lj-local'].map((rl) => [].concat(TU.FACTS.lj_match.rule).indexOf(rl) >= 0)], [true, true, false, [true, true]]); }
    // 课文跟着 MODES：冷江的开关翻过来，话也变；祁东的打明跑关掉，话也变
    const withMode = (mutate, undo, f) => { mutate(); try { f(); } finally { undo(); } };
    withMode(() => { Object.assign(E.MODES.lengjiang, { xing: true, mingPao: false, huDiscard: false }); }, () => { Object.assign(E.MODES.lengjiang, { xing: false, mingPao: true, huDiscard: true }); }, () => {
      const t = text(lesson('lengjiang'));
      if (t.indexOf('不翻醒') >= 0 || /(?<!没)有打明跑/.test(t) || t.indexOf('能胡') >= 0 && t.indexOf('不能胡') < 0) fail('lesson lengjiang', 'the text did not follow MODES.lengjiang (xing, mingPao and huDiscard flipped): ' + t.replace(/\n/g, ' '));
      if (t.indexOf('要翻醒') < 0 || t.indexOf('没有打明跑') < 0 || t.indexOf('不能胡') < 0) fail('lesson lengjiang', 'the text should now say 要翻醒, 没有打明跑 and 不能胡'); });
    withMode(() => { E.MODES.qidong.mingPao = false; E.MODES.qidong.xing = false; }, () => { E.MODES.qidong.mingPao = true; E.MODES.qidong.xing = true; }, () => {
      const t = text(lesson('qidong'));
      if (t.indexOf('没有打明跑') < 0 || t.indexOf('不翻醒') < 0 || t.indexOf('有打明跑') >= 0 && t.indexOf('没有打明跑') < 0) fail('lesson qidong', 'the text did not follow MODES.qidong (mingPao and xing off): ' + t.replace(/\n/g, ' ')); });
    withMode(() => { E.MODES.qidong.minHu = 7; E.MODES.qidong.deal = 13; }, () => { E.MODES.qidong.minHu = 6; E.MODES.qidong.deal = 14; }, () => {
      eq('lesson qidong follows MODES.qidong.minHu = 7 and deal = 13', digits(text(lesson('qidong'))), ['1', '13', '14', '2', '3', '4', '5', '6', '7', '8']); });   // 14 = 庄家（deal + 1）
    eq('MODES restored: lesson qidong is what it was', digits(text(lesson('qidong'))), ['1', '14', '15', '2', '3', '4', '5', '6', '8']); }
  // 9. 第二层第 4 课（别的地方常见的差别）：表是简报里的表；只写“规则页写的是……”；没有倍数；王牌、累计到 100 只写“别的地方有” ------
  { const l = TU.LESSONS2.find((x) => x.id === 'elsewhere'), text = (st) => st.text.map((p) => TU.fmt(p)), all = [].concat(...l.steps.map(text));
    eq('lesson elsewhere: the small line is the one from the brief', l.note, NET_NOTE_WANT); eq('DISC_NET is that line', TU.DISC_NET, NET_NOTE_WANT);
    eq('lesson elsewhere: the table header', TU.RESEARCH_HEAD, RESEARCH_HEAD_WANT);
    eq('lesson elsewhere: the table is the brief\'s table (9 rows, the cells word for word)', TU.RESEARCH.map((r) => r.cells), RESEARCH_WANT);
    eq('lesson elsewhere: the rows have different ids', new Set(TU.RESEARCH.map((r) => r.id)).size, TU.RESEARCH.length);
    // 表放在哪几页：每一行出现一次，按原来的顺序，一页不超过三行（手机上放得下；放得下不放得下，test/ui-tutorial.js 在 360×640 和 375×620 上量）
    const pages = [].concat(...l.steps.map((st) => (st.scene || []).filter((x) => x.research).map((x) => x.research)));
    eq('lesson elsewhere: every row of the table is shown once, in order', [].concat(...pages), TU.RESEARCH.map((r) => r.id));
    if (pages.some((pg) => pg.length > 3)) fail('lesson elsewhere', 'a table page with more than 3 rows will not fit a phone: ' + JSON.stringify(pages));
    // 每一页表对应的断言：这一页的每一行都有一条 research 断言，文字里含着这一行的全部格子
    l.steps.forEach((st) => (st.scene || []).filter((x) => x.research).forEach((x) => x.research.forEach((id) => {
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
    // （累计到 100 才结算是冷江的放炮罚做的事，所以冷江课可以写；别的课不写）
    for (const o of TU.LESSONS2.filter((x) => x.id !== 'elsewhere')) o.steps.forEach((st) => text(st).forEach((p) => { if (/王牌|折囤/.test(p) || (o.id !== 'lengjiang' && /累计/.test(p))) fail('lesson ' + o.id, 'a rule this game does not have is written about outside the lesson "elsewhere": ' + p); }));
    // 研究档的断言自己的数字
    eq('fact net_conflict: its numbers', [...new Set(TU.FACTS.net_conflict.text.match(/\d+/g))].sort(), ['14', '6', '9']);
    eq('fact net_extra: its numbers', TU.FACTS.net_extra.text.match(/\d+/g), ['100']);
    // 这个游戏现在的做法出自 README：祁东按几胡几分算、没有名堂；冷江按放炮罚算、有名堂。用到这句话的页要列出 score 和 no_mt，
    // 而且两种玩法都要写到（不能再写成整个游戏“按几胡几分算，没有名堂”）
    const gamePages = l.steps.filter((st) => /囤数和名堂|有名堂/.test(text(st).join('')));
    if (gamePages.length !== 2) fail('lesson elsewhere', 'two pages of the lesson should say what this game does (祁东 囤数和名堂 有名堂, 冷江 放炮罚 有名堂), found ' + gamePages.length);
    gamePages.forEach((st) => { const t = text(st).join('');
      if ((st.facts || []).indexOf('score') < 0 || (st.facts || []).indexOf('no_mt') < 0) fail('lesson elsewhere', 'a page that says what this game does must list score and no_mt: ' + st.title);
      if (!/祁东/.test(t) || !/冷江/.test(t) || !/放炮罚/.test(t) || !/有名堂/.test(t) || /这个游戏现在按/.test(t)) fail('lesson elsewhere', 'a page that says what this game does must say it for both rule sets (祁东 没有名堂, 冷江 放炮罚 有名堂): ' + st.title); });
    eq('fact no_mt: it names both rule sets, and the engine checks behind it include the 冷江 名堂', [/祁东/.test(TU.FACTS.no_mt.text), /冷江/.test(TU.FACTS.no_mt.text), [].concat(TU.FACTS.no_mt.engine).indexOf('ljmt2') >= 0], [true, true, true]); }
  if (printTable) {
    console.log('| 断言 | 出处 | 用在 |\n|---|---|---|');
    for (const id of Object.keys(TU.FACTS)) {
      const f = TU.FACTS[id], src = [];
      if (f.readme) src.push('README：“' + f.readme + '”');
      if (f.engine) src.push('引擎行为（test/tutorial.js 检查 ' + [].concat(f.engine).join('、') + '）');
      if (f.rule) src.push('规则 ' + f.rule);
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
