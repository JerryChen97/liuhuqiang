// 新手教程（v0.3 迭代 1）：开局页入口 + 全屏教学层（课程列表 → 一课 → 一步一步）。
// 不碰引擎，不开牌局：每一步是一张说明卡加一个用真牌渲染的小场景，部分步骤要点对的牌或按钮。
// 教学层放在 #wrap 里、和 #stage 并列（坐标系和牌桌一样：电脑 1280×800，手机竖屏 480×高，手机横屏 900 到 1100 宽、440 到 540 高），
// 不放进 #stage：ui.js 的 render() 每次都按整张牌桌的新 HTML 更新 #stage，新 HTML 里没有的节点会被去掉。ui.js 每次画开局页时，在新节点放上牌桌之前调一次 TUT.decorate()。
// 牌一律用 ui.js 的 S（电脑）和 T（手机）画；手牌的摆法照抄 ui.js 的 fanHtml（成摞、扇形）。
// 课程内容是数据（LESSONS），每一步标明用到哪几条规则断言（facts），每条断言在 FACTS 里写明出处；
// test/tutorial.js 逐条核对：引擎里的行为用引擎跑，README 的话核对原文，预期值在测试里写死。
(function () {
  'use strict';
  const NODE = typeof module !== 'undefined' && module.exports;
  // 浏览器里 engine.js 的名字是全局的；Node 里从 engine.js 取
  const EN = NODE ? require('./engine.js') : { MODES, HU, checkHu };
  const SN = '一二三四五六七八九十', BN = '壹贰叁肆伍陆柒捌玖拾';
  const t1 = (ch) => { const i = SN.indexOf(ch); return i >= 0 ? i : 10 + BN.indexOf(ch); };
  const tiles = (s) => Array.from(s.replace(/[\s|]/g, '')).map(t1);
  const stacksOf = (s) => s.split('|').map(tiles);

  // ---------------------------------------------------------------------------------------------
  // 规则断言和出处。readme：README.md 里必须有这句原文；engine：test/tutorial.js 里同名的检查；
  // rule：规则编号，只作标注；ui：界面上能看到的做法；common：常见麻将的常识。
  // ---------------------------------------------------------------------------------------------
  const FACTS = {
    deck80: { text: '一副牌 80 张：一至十的小字、壹至拾的大字，各 4 张', readme: '一至十的小字、壹至拾的大字，各四张', engine: 'deck80', rule: 'deal-dealer' },
    red: { text: '二、七、十和贰、柒、拾是红字，其余是黑字', engine: 'red', ui: '牌面颜色（engine.js 的 red）' },
    groups3: { text: '手牌要凑成三张一组的门子才能胡', engine: 'groups3', rule: 'win-threshold', ui: '开局页说明「胡息满 N 且全部成牌就能胡」' },
    seq: { text: '一句话：同一种字（都是小字或都是大字）、数字连着的三张', engine: 'seq', rule: 'melds-huxi' },
    ershi: { text: '二七十（贰柒拾）也是一句话，且必须同是小字或同是大字', engine: 'ershi', rule: 'melds-huxi' },
    jiao: { text: '绞牌：同一个数字、大小字混着的三张（两小一大或一小两大）', engine: 'jiao' },
    kan: { text: '三张一模一样的牌是坎，手里有三张一样的牌自动成坎', engine: 'kan', rule: 'melds-huxi' },
    kanlock: { text: '坎不能打出，也不能拆开去吃别的牌', readme: '坎不能拆', engine: 'kanlock', rule: 'kan-lock' },
    goal: { text: '胡牌：牌全部成门子，且胡息达到起胡线', engine: 'goal', readme: '6 胡息起胡', rule: 'win-threshold' },
    win15: { text: '祁东胡牌时是 15 张（手里 14 张加最后一张）分成 5 个门子', engine: 'win15' },
    hutable: { text: '胡息：一二三、二七十 3，壹贰叁、贰柒拾 6，其余一句话和绞牌 0，坎 小字 3 大字 6', engine: 'hutable', rule: 'melds-huxi' },
    minhu: { text: '起胡线：祁东 6 胡息，冷江 15 胡息（每人 20 张）', readme: '闲家 14 张、庄家 15 张，6 胡息起胡', engine: 'minhu', rule: 'win-threshold' },
    lj: { text: '冷江字牌：3 人，闲家 20 张、庄家 21 张，15 胡息起胡', readme: '3 人，闲家 20 张、庄家 21 张，15 胡息起胡', engine: 'minhu', rule: 'lj-shape' },
    lowhu: { text: '胡息不到起胡线就不能胡（引擎不会问胡）', engine: 'lowhu', rule: 'win-threshold' },
    hubar: { text: '左下角的胡息条是已经成型的牌（亮出来的牌和手里的坎）的胡息，白线是起胡线', engine: 'hubar', ui: 'ui.js draw() 的胡息条，标记在 50%' },
    pair: { text: '有提或跑时，胡牌还要多一对一样的牌当将', engine: 'pair' },
    deal: { text: '祁东每人 14 张，庄家 15 张；庄家多一张，先打出一张', readme: '闲家 14 张、庄家 15 张', engine: 'deal', rule: 'deal-dealer' },
    autostack: { text: '手牌自动摆成一摞一摞的', readme: '手牌自动砌牌', ui: '手牌自动砌牌（ui.js stacksOf）' },
    flip: { text: '轮到谁，谁从牌墩翻一张牌放到桌上，翻出的牌不直接进手牌', engine: 'flip', ui: '开局页说明「翻出的牌不进手」' },
    claim: { text: '翻出或打出的牌，能胡的胡，能碰、能吃的拿走；没人要就落进打牌人的弃牌，轮到下一家翻牌', readme: '吃、碰、胡可选', engine: 'claim' },
    afterclaim: { text: '吃或碰之后，要从手里打出一张牌', engine: 'afterclaim' },
    uidiscard: { text: '打牌：点一张牌选中，再按「打出」（手机）或再点一次（电脑）；手机上也可以把牌往上划直接打出', readme: '点牌选中后按“打出”，或把牌往上划直接打出', ui: '开局页说明（ui.js startHtml）；上划打出是 ui.js 的 drag/endDrag，test/ui.js 的手机局里上划和点牌各打一半' },
    forced: { text: '偎、提、跑为强制动作（引擎不问玩家，自动进行），吃、碰、胡可选（引擎问，可以不要）', readme: '偎、提、跑为强制动作；吃、碰、胡可选', engine: 'forced', rule: 'actions' },
    melds5: { text: '桌上亮出来的牌一共五种：吃、碰、偎、提、跑', engine: 'melds5', ui: 'ui.js 的 KIND 表（吃、碰、偎、提、跑）' },
    meldsum: { text: '亮出来的牌也有胡息，和手里凑成的门子的胡息加在一起算', engine: 'meldsum', rule: 'melds-huxi' },
    cover: { text: '偎和提亮在桌上时只翻开一张，其余盖着', ui: 'ui.js meldHtml / meldT：偎 [盖 盖 翻开]、提 [盖 盖 盖 翻开]；test/ui-tutorial.js 在浏览器里对照真牌桌的画法' },
    peng: { text: '手里有一对一样的牌，别人翻出或打出同一张，可以碰：三张亮在桌上；碰是可选的', readme: '吃、碰、胡可选', engine: 'peng', rule: 'actions' },
    chi: { text: '手里两张加桌上那张，凑成一句话、二七十或绞牌，可以吃：三张亮在桌上；吃是可选的', readme: '吃、碰、胡可选', engine: 'chi', rule: 'actions' },
    chiwho: { text: '翻出的牌，翻牌人自己和他的下家能吃；别人打出的牌，只有下家能吃', engine: 'chiwho' },
    wei: { text: '自己翻出的牌，手里正好有一对一样的：必须偎，三张亮在桌上，不能把这一对拆开去凑别的门子', readme: '自己翻出的牌和手里一对相同时必须偎，不能拆开用来胡', engine: ['wei', 'sharedrules'], rule: 'wei' },
    ti: { text: '四张一样的牌是提：手里三张加自己翻出的第四张，或桌上已经偎着的牌自己又翻出第四张', engine: 'ti', rule: 'actions' },
    pao: { text: '别人翻出或打出的牌，正好是你桌上偎的第四张，或你手里三张的第四张：跑，四张亮在桌上', engine: 'pao', rule: 'actions' },
    paopeng: { text: '碰过的牌，只有从牌墩翻出的第四张才能跑，别人打出的不行', readme: '碰过的牌只能跑翻出来的第四张', engine: 'paopeng' },
    pengself: { text: '桌上碰着的牌，自己翻出第四张：是跑，不是提', readme: '碰过的牌只能跑翻出来的第四张', engine: 'paopeng', rule: 'actions' },
    meldhu: { text: '胡息：碰 小字 1、大字 3；偎 3、6；跑 6、9；提 9、12；吃按它成的门子算', engine: 'meldhu', rule: 'melds-huxi' },
    doors: { text: '成牌有两处：手里凑成的门子（三张一组），和桌上亮出来的牌（吃、碰、偎、提、跑）；两处的胡息加在一起算', engine: 'meldsum', rule: 'melds-huxi' },
    xiajia: { text: '下家：按顺序下一个轮到的人（牌桌上在右手边）', readme: '右（下家）', engine: 'flip' },
    anyone: { text: '胡和碰不限座位：别人翻出或打出的牌，谁手里的牌够，谁就可以胡、可以碰', engine: 'anyone', rule: 'actions' },
    afterclaim2: { text: '吃或碰之后，那个人打一张牌，没人要就落进他的弃牌，之后从他的下家翻牌（不是原来的轮次）', engine: 'afterclaim2' },
    afterwei: { text: '偎之后要从手里打出一张牌', engine: 'afterforced', rule: 'actions' },
    quadtwo: { text: '第一个提或跑之后要打一张牌；第二个提或跑起不用打牌（过张）', readme: '第二次提或跑不用打牌（过张）', engine: 'afterforced', rule: 'double-ti' },
    ownhu: { text: '自己翻出的牌如果同时能让你胡，牌桌先问你胡不胡，不胡才自动偎、提；别人翻出或打出的牌，能胡也先问胡，不胡才自动跑', engine: 'ownhu', rule: 'actions' },
    priority: { text: '同一张牌几家都想要：先问能胡的人；没人胡，能跑的人自动跑，不问；再问能碰的人；最后才问能吃的人', engine: 'priority', rule: 'actions' },
    ownfirst: { text: '翻出的牌，翻牌的人自己必须偎或提（手里有一对或三张，或桌上已经偎着）的时候：他先看自己胡不胡，不胡就马上偎、提，别人哪怕能胡这张牌，也不被问胡（碰、吃也不问）', engine: 'ownfirst', rule: 'own-first' },
    duijia: { text: '对家：四人局里坐在你对面的人（座位隔一个）；三人局没有对家', ui: 'ui.js 的 ROLE 表：四人局 下家、对家、上家，三人局 下家、上家（对家在牌桌上方）', engine: 'duijia' },
    multihu: { text: '几家都能胡同一张牌：按座次一家一家问，翻出的牌从翻牌的人自己问起，打出的牌从打牌人的下家问起；翻出的牌，先说“胡”的人胡牌，后面的人不再问；打出的牌，能胡的每一家都问，说“胡”的几家一起胡（一炮多响：祁东默认开，冷江默认关；开局页可以开关，关着时也是先说“胡”的人胡）', engine: 'multihu', rule: ['hu-order', 'multi-hu'] },
    dealti: { text: '发牌时手里有四张一样的，自动亮成提，不用翻牌', engine: 'opening' },
    dealer2ti: { text: '庄家起手有两个提：不补牌也不打牌，直接轮到下家翻牌（祁东；冷江见 lj_bu）', readme: '庄家起手两提：不补张也不打牌，直接轮到下家翻牌', engine: 'opening', rule: 'dealer-double-ti' },
    fan2ti: { text: '闲家起手有两个提：补一张牌', readme: '闲家起手两提补一张', engine: 'opening', rule: 'double-ti' },
    firstdealer: { text: '第一局的庄家是随机的；之后谁胡了谁坐庄', engine: 'firstdealer', rule: 'deal-dealer' },
    chou: { text: '自己打出或翻出的牌，不管没人要还是被别人拿走，这一局里你都不能再吃、碰同样的牌', readme: '自己打出或翻出的牌（不论落地还是被别人拿走）之后不能再吃、碰', engine: 'chou', rule: 'chou-own' },
    chou2: { text: '按“过”放过的牌，这一局里同样的牌不能再吃；放过不碰的牌，同样的牌不能再碰（大字和小字是两种牌）', readme: '臭牌不能再吃碰', engine: 'chou', rule: 'chou-pass' },
    bipai: { text: '吃牌时手里如果还有同样的牌，也要一起吃进去（比牌）；凑不成句子，就不能吃', readme: '吃牌时手里还有同一张必须比牌', engine: 'bipai', rule: 'actions' },
    guohu: { text: '放过一次胡之后，这一局里胡息没有比放过的那次高，就不会再问你胡不胡；更高才再问', readme: '过胡后胡息不增加不能再胡', engine: 'guohu', rule: 'guohu' },
    sishou: { text: '死手：轮到打牌却没有牌可打，这一局不能胡、不能吃碰，照常翻牌，桌上的偎、提、跑仍会自动进行', readme: '死手：轮到打牌却无牌可打（例如偎完手里没牌）的一家本局不能胡、不能吃碰，照常翻牌，仍会被强制跑、提', engine: 'sishou', rule: 'sishou' },
    mingpaoptr: { text: '有的玩法开着“打明跑”，有的关着；它是什么，第二层的玩法对照里讲', engine: 'modeshape', rule: 'mingpao' },
    dealer: { text: '庄家：谁胡了，下一局谁坐庄；黄牌（没人胡）不换庄', readme: '谁胡谁坐庄，黄牌不换庄', engine: 'dealer', rule: 'deal-dealer' },
    deckdef: { text: '牌墩：发完牌剩下、还没翻的牌，翻牌从牌墩拿，每次一张', engine: 'deckdef', ui: 'ui.js 顶栏和牌桌中间的“牌墩”张数' },
    discarddef: { text: '弃牌：没人要的牌，放在翻牌人或打牌人自己面前', engine: 'discarddef', ui: 'ui.js 每家的弃牌区' },
    fangpao: { text: '放炮：别人打出的牌被胡；开局页的“放炮”开关关掉后，只能胡牌墩翻出的牌', readme: '关掉放炮开关后只能胡牌墩翻出的牌', engine: 'fangpao', rule: 'win-threshold', ui: 'ui.js 开局页的“放炮”开关' },
    musthu: { text: '放炮必胡：开着时，别人打出的牌你能胡就直接胡，不问你；牌墩翻出的牌还是问', readme: '能胡别人打出的牌时不问、直接胡', engine: 'musthu', rule: 'lj-rule-pages' },
    paochoice: { text: '开局页有个“跑牌自动进行”开关；关掉后，跑不再自动，轮到能跑时牌桌问你要不要跑（偎和提仍然自动）', readme: '只有跑不再自动，偎、提照旧', ui: 'ui.js 开局页的“跑牌自动进行”开关（startHtml 里的 data-act="paoauto"），关掉后牌桌问“要跑 X 吗？”，按钮条用 PAO_SEALS（test/tutorial.js 读 ui.js 核对）', engine: 'paochoice', rule: 'pao-choice' },
    buttons: { text: '牌桌上问你的四个按钮：吃、碰、过、胡；过是不要这张牌', engine: 'buttons', ui: 'ui.js 的按钮 吃、碰、过、胡（test/tutorial.js 读 ui.js 核对）' },
    mjsuits: { text: '常见麻将：万、条、筒三种花色，常见的还有风、箭牌', common: true },
    mj13: { text: '常见麻将：每人 13 张，庄家 14 张', common: true },
    mjdraw: { text: '麻将：摸牌进手，再打一张', common: true },
    mjact: { text: '常见麻将的动作：吃、碰、杠', common: true },
    mjhu: { text: '常见麻将：凑成几组加一对将就能胡', common: true }
  };

  // ---------------------------------------------------------------------------------------------
  // 牌例。hand 是手里的牌（14 张），c 是最后得到的那张，src 是它的来源。
  // 胡息数和分组不写在这里：画的时候用引擎的 checkHu 算，test/tutorial.js 里写死了预期值。
  // ---------------------------------------------------------------------------------------------
  const WINS = {
    A: { hand: '一二|二七十|三四五|六七八|九九玖', c: '三', src: 'flip' },        // 刚好 6 胡息
    B: { hand: '一二三|四五六|七八九|十十拾|陆柒', c: '捌', src: 'flip' },        // 全成牌，只有 3 胡息
    D: { hand: '壹贰叁|二七十|四五六|八八捌|肆伍', c: '陆', src: 'flip' }         // 9 胡息
  };
  const plOf = (hand) => { const h = Array(20).fill(0); tiles(hand).forEach((t) => h[t]++); return { hand: h, melds: [] }; };
  const winOf = (id) => { const w = WINS[id]; return EN.checkHu(plOf(w.hand), t1(w.c), w.src); };
  // 桌上亮着的牌：{kind, cards:'牌', hu?}。偎、提、跑、碰的胡息从引擎的 HU 表取；吃的胡息写在数据里（测试里另有独立的表核对）。
  const meldOf = (m) => { const cs = tiles(m.cards); return { kind: m.kind, t: m.kind === 'chi' ? -1 : cs[0], cards: cs, hu: m.hu != null ? m.hu : EN.HU[m.kind][cs[0] >= 10 ? 1 : 0] }; };
  // 还没定下来的规则，课的小结最后一段要写这一句（test/tutorial.js 里也写死了一份）
  const DISCLAIMER = '这一课按这个游戏现在的做法写，细节还没和各地的实际打法核对。';

  // ---------------------------------------------------------------------------------------------
  // 课程。step.type：say 说明 / look 看牌例 / tap 点对的牌 / press 按对的按钮 / recap 小结。
  // 文字里的 {…} 在画的时候换成引擎里的值：{minHu:qidong} {deal:qidong} {deal1:qidong} {hu:A} {mh:pengS} {lesson:melds}（第几课）{op}。
  // ---------------------------------------------------------------------------------------------
  const LESSONS = [
    {
      id: 'tiles', title: '牌和门子', blurb: '认牌，学会“三张一组”',
      steps: [
        { type: 'say', title: '一共 80 张牌', facts: ['deck80', 'red'],
          text: ['牌分小字和大字：小字 {c:一} 到 {c:十}，大字 {c:壹} 到 {c:拾}，共 20 种，每种 4 张，一共 80 张。', '{c:二}、{c:七}、{c:十} 和 {c:贰}、{c:柒}、{c:拾} 是红字，其余是黑字。'],
          scene: [{ rows: [{ label: '小字', tiles: '一二三四五六七八九十' }, { label: '大字', tiles: '壹贰叁肆伍陆柒捌玖拾' }] }] },
        { type: 'say', title: '三张一组，叫门子', facts: ['groups3', 'doors'],
          text: ['手里的牌要一组一组凑起来，每组三张，这样的一组叫门子。', '手里凑成的门子有三种：一句话、绞牌、坎。'],
          scene: [{ groups: [{ cards: '三四五', kind: 'seq' }, { cards: '三三叁', kind: 'jiao' }, { cards: '五五五', kind: 'kan' }] }] },
        { type: 'look', title: '一句话', facts: ['seq', 'ershi'],
          text: ['同一种字（都是小字，或都是大字）、数字连着的三张，是一句话。', '{c:二七十}（大字是 {c:贰柒拾}）也是一句话，虽然数字不连着。'],
          scene: [{ groups: [{ cards: '三四五', kind: 'seq' }, { cards: '陆柒捌', kind: 'seq' }, { cards: '二七十', kind: 'seq' }, { cards: '贰柒拾', kind: 'seq' }] }] },
        { type: 'look', title: '绞牌', facts: ['jiao'],
          text: ['同一个数字，大字小字混在一起的三张，是绞牌：两张小字加一张大字，或一张小字加两张大字。'],
          scene: [{ groups: [{ cards: '三三叁', kind: 'jiao' }, { cards: '三叁叁', kind: 'jiao' }, { cards: '九九玖', kind: 'jiao' }] }] },
        { type: 'look', title: '坎', facts: ['kan', 'kanlock'],
          text: ['三张一模一样的牌是坎。手里有三张一样的牌就自动成坎，不能打出去，也不能拆开去凑别的门子。'],
          scene: [{ groups: [{ cards: '五五五', kind: 'kan' }, { cards: '伍伍伍', kind: 'kan' }] }] },
        { type: 'tap', title: '考考你', facts: ['seq', 'ershi'],
          text: ['手里有 {c:柒} 和 {c:拾}（都是大字）。点出能和它们凑成一句话的那张牌。'],
          scene: [{ partial: '柒拾', label: '手里有' }, { fan: '叁|二|贰|捌', target: '贰' }],
          wrong: { 二: '{c:二} 是小字，{c:柒}、{c:拾} 是大字，一句话要同一种字。', 叁: '{c:叁} 和 {c:柒}、{c:拾} 不连着，也不是{c:二七十}。', 捌: '{c:柒捌} 是连着的，可是 {c:拾} 接不上（要 {c:玖}）。想想 {c:二七十}。' },
          hint: '再想想：{c:柒} 和 {c:拾} 是大字，数字隔着，要凑成“{c:二七十}”。',
          ok: '对！{c:贰柒拾} 是大字的{c:二七十}，是一句话。' },
        { type: 'recap', title: '这一课学了什么', facts: ['deck80', 'groups3', 'doors', 'seq', 'ershi', 'jiao', 'kan'],
          text: ['80 张牌，大字小字各 10 种，每种 4 张。', '手里凑成的门子是三张一组：一句话（连号，或{c:二七十}）、绞牌（同数字大小字混着）、坎（三张一样）。', '下一课：怎样才算胡牌。', DISCLAIMER] }
      ]
    },
    {
      id: 'goal', title: '目标：胡息和起胡', blurb: '怎样才算赢',
      steps: [
        { type: 'look', title: '目标：胡牌', facts: ['goal', 'win15', 'lowhu'],
          text: ['把手里的牌全部凑成门子，并且胡息够起胡线（胡牌至少要有的胡息数），就能胡牌。', '这手牌就胡了：{deal1:qidong} 张牌分成 5 个门子，每个门子下面的数字是它的胡息，加起来 {hu:D} 胡息。'],
          scene: [{ win: 'D' }] },
        { type: 'look', title: '门子的胡息', facts: ['hutable', 'doors'],
          text: ['每种门子有自己的胡息，大字比小字多。', '一句话里只有{c:一二三}、{c:二七十}（大字是{c:壹贰叁}、{c:贰柒拾}）有胡息，别的连号（比如{c:三四五}）是 0 胡息；绞牌也是 0 胡息。0 胡息的门子不加胡息，但一样算凑成了一组。', '碰、偎、提、跑也有胡息（它们是桌上亮出来的牌，第 {lesson:melds} 课讲）。'],
          scene: [{ groups: [
            { cards: '一二三', kind: 'seq', hu: 3 }, { cards: '壹贰叁', kind: 'seq', hu: 6 }, { cards: '二七十', kind: 'seq', hu: 3 }, { cards: '贰柒拾', kind: 'seq', hu: 6 },
            { cards: '三四五', kind: 'seq', hu: 0 }, { cards: '三三叁', kind: 'jiao', hu: 0 }, { cards: '五五五', kind: 'kan', hu: 3 }, { cards: '伍伍伍', kind: 'kan', hu: 6 }] }] },
        { type: 'look', title: '刚好够', facts: ['goal', 'minhu'],
          text: ['这手牌也全部成了门子，胡息 {hu:A}，正好等于祁东六胡抢的起胡线 {minHu:qidong}。够了，能胡。'],
          scene: [{ win: 'A' }] },
        { type: 'look', title: '全成了门子也不一定能胡', facts: ['lowhu'],
          text: ['这手牌全部成了门子，可是胡息只有 {hu:B}，不到起胡线 {minHu:qidong}，不能胡。'],
          scene: [{ win: 'B' }] },
        { type: 'say', title: '起胡线看玩法', facts: ['minhu', 'lj', 'hubar'],
          text: ['起胡线因玩法而不同：祁东六胡抢 {minHu:qidong} 胡息，冷江字牌 {minHu:lengjiang} 胡息（每人 {deal:lengjiang} 张）。开局页选玩法时能看到；教程里的例子都按祁东。', '打牌时左下角的胡息条是你已经成型的牌（亮出来的牌和手里的坎）的胡息，白线是起胡线。'] },
        { type: 'press', title: '能胡吗？', facts: ['goal', 'minhu', 'claim', 'buttons'],
          text: ['你手里 {deal:qidong} 张牌，四个门子已经成型，剩下的 {c:一二} 在等一张 {c:三}。轮到翻牌，翻出了 {c:三}。点对的按钮。', '胡是胡牌，过是不要这张牌，碰和吃第 {lesson:melds} 课讲。'],
          scene: [{ center: '三' }, { acts: true }, { fan: '一二|二七十|三四五|六七八|九九玖', still: true }],
          answer: 'hu',
          wrong: {
            chi: '吃只是把 {c:三} 凑成一句话，可是这张牌能让你直接胡牌，别吃。',
            peng: '你手里只有一张 {c:三}，碰不了。再看看哪个按钮能让你赢。',
            pass: '过 是放弃这张牌。这张牌能胡，别放过。'
          },
          ok: '对！全部成了门子，胡息 {hu:A}，够起胡线 {minHu:qidong}，按“胡”。' },
        { type: 'recap', title: '这一课学了什么', facts: ['goal', 'minhu', 'hutable', 'pair'],
          text: ['胡牌：牌全部成门子，胡息够起胡线。', '胡息看每个门子：{c:一二三}、{c:二七十}小字 3，{c:壹贰叁}、{c:贰柒拾}大字 6，坎小字 3 大字 6，其余一句话和绞牌 0。', '有提或跑的时候，还要多一对一样的牌当将，第 {lesson:melds} 课讲。', DISCLAIMER] }
      ]
    },
    {
      id: 'round', title: '一轮怎么走', blurb: '翻牌、拿牌、打牌，和麻将有什么不同',
      steps: [
        { type: 'say', title: '开局', facts: ['deal', 'lj', 'autostack', 'dealer', 'xiajia'],
          text: ['祁东六胡抢每人发 {deal:qidong} 张牌，庄家多一张，共 {deal1:qidong} 张（冷江字牌每人 {deal:lengjiang} 张，庄家 {deal1:lengjiang} 张）。', '庄家先打出一张牌，然后按顺序轮流，下一个轮到的人叫下家。谁胡了，下一局谁坐庄；黄牌（没人胡）不换庄。', '手牌会自动摆成一摞一摞的，不用自己理牌。'],
          scene: [{ fan: '一二|二七十|三四五|六七八|九九玖', still: true }] },
        { type: 'say', title: '翻牌，不是摸牌', facts: ['flip', 'deckdef'],
          text: ['轮到你，先从牌墩（还没翻的牌叠成的一摞）翻一张牌，放到桌子中间。翻出的牌不会直接进你的手牌。'],
          scene: [{ center: '九', deck: true }] },
        { type: 'say', title: '谁用得上谁拿', facts: ['claim', 'anyone', 'chiwho', 'afterclaim2', 'discarddef', 'fangpao'],
          text: ['胡和碰，谁都可以拿牌；吃有限制：翻出的牌，翻牌人自己和他的下家能吃，别人打出的牌，只有下家能吃。', '别人打出的牌被胡，叫放炮；开局页的“放炮”开关关掉，就只能胡牌墩翻出的牌。', '没人要，就落进翻牌人的弃牌（没人要的牌，放在各自面前），轮到下家翻牌。吃或碰之后，那个人打一张牌，没人要就从他的下家翻起。'] },
        { type: 'tap', title: '轮到你打牌', facts: ['afterclaim', 'afterclaim2', 'discarddef', 'uidiscard'], confirm: true, guide: true,
          text: ['你刚碰了一组，要从手里打出一张牌。{c:三四五}、{c:六七八}、{c:九九玖} 已经成了门子，{c:壹贰} 在等 {c:叁}，只有 {c:拾} 是落单的。点 {c:拾}，选中它，{op}。', '真牌局里，手机上也可以把牌往上划直接打出。'],
          scene: [{ melds: [{ cards: '柒柒柒', kind: 'peng', hu: 3 }] }, { fan: '三四五|六七八|九九玖|壹贰|拾', target: '拾' }],
          wrong: {},
          hint: '先点高亮的那张 {c:拾}。',
          ok: '打出去了！没人要它，就落进你的弃牌。' },
        { type: 'look', title: '和麻将比：牌和手牌', facts: ['mjsuits', 'deck80', 'mj13', 'deal'],
          text: ['字牌和常见麻将不一样的地方，先看这两点。'],
          scene: [{ compare: [
            { h: '牌', mj: '万、条、筒三种花色，常见的还有风、箭牌。', zp: '只有大字和小字，{c:一}到{c:十}，共 80 张。' },
            { h: '手牌', mj: '一般每人 13 张，庄家 14 张。', zp: '祁东每人 {deal:qidong} 张，庄家 {deal1:qidong} 张。' }] }] },
        { type: 'look', title: '和麻将比：摸牌、动作、胡牌', facts: ['mjdraw', 'flip', 'mjact', 'forced', 'mjhu', 'goal', 'pair'],
          text: ['再看这三点。'],
          scene: [{ compare: [
            { h: '摸牌', mj: '摸牌进手，再打一张。', zp: '翻出的牌放在桌上，谁用得上谁拿，不进手牌。' },
            { h: '动作', mj: '吃、碰、杠。', zp: '吃、碰、偎、提、跑，再加胡；偎、提、跑是强制的。' },
            { h: '胡牌', mj: '凑成几组加一对将。', zp: '牌全部成门子（有提或跑时，再多一对一样的牌），胡息还要够起胡线。' }] }] },
        { type: 'recap', title: '这一课学了什么', facts: ['deal', 'lj', 'flip', 'claim', 'afterclaim', 'seq', 'goal', 'minhu'],
          text: ['祁东每人 {deal:qidong} 张，庄家 {deal1:qidong} 张（冷江每人 {deal:lengjiang} 张，庄家 {deal1:lengjiang} 张），庄家先打。', '轮到谁谁翻牌；没人要就落进弃牌，下家翻。吃或碰之后要打出一张。', '字牌和麻将：翻牌不摸牌；一句话要同一种字（小字配小字、大字配大字）；胡牌还要胡息够起胡线。', DISCLAIMER] }
      ]
    },
    {
      id: 'melds', title: '亮出来的牌', blurb: '吃、碰、偎、提、跑',
      steps: [
        { type: 'say', title: '桌上亮出来的牌', facts: ['melds5', 'meldsum', 'cover'],
          text: ['胡牌的牌有两处：手里凑成的门子，和桌上亮出来的牌。', '桌上亮出来的有五种：吃、碰、偎、提、跑。它们也有胡息，和手里的牌加在一起算。', '偎和提亮出来时只翻开一张，其余盖着。'],
          scene: [{ table: [{ kind: 'chi', cards: '一二三', hu: 3 }, { kind: 'peng', cards: '五五五' }, { kind: 'wei', cards: '七七七' }, { kind: 'ti', cards: '九九九九' }, { kind: 'pao', cards: '十十十十' }] }] },
        { type: 'look', title: '碰：一对加一张', facts: ['peng'],
          text: ['手里有一对一样的牌，别人翻出或打出同一张，就可以碰：三张一样的牌亮在桌上。', '碰是可选的，不想碰就不碰。'],
          scene: [{ flow: [{ cards: '五五', cap: '手里' }, '＋', { cards: '五', cap: '翻出' }, '→', { meld: { kind: 'peng', cards: '五五五' } }] }] },
        { type: 'press', title: '这张牌，碰吗？', facts: ['peng'],
          text: ['别人翻出了 {c:五}，你手里有一对 {c:五}，想把它碰走。点对的按钮。'],
          scene: [{ center: '五' }, { acts: true }, { fan: '五五|一二|二十|八九|壹贰|叁肆|柒拾', still: true }],
          answer: 'peng',
          wrong: {
            chi: '吃是拿手里的牌和这张凑成一句话（或{c:二七十}、绞牌）。你手里是一对 {c:五}，要碰。',
            hu: '手里的牌还没有凑成，这张牌不能胡。想把它碰走，再看看。',
            pass: '过是不要这张牌。你想碰走它，不要过。'
          },
          ok: '对！手里的一对加上这张，三张亮在桌上，按“碰”。' },
        { type: 'look', title: '吃：两张加一张', facts: ['chi', 'chiwho'],
          text: ['手里两张牌，加上桌上这张，凑成一句话（或{c:二七十}、绞牌），就可以吃：三张亮在桌上。吃也是可选的。', '翻出的牌，翻牌人自己和他的下家能吃；别人打出的牌，只有下家能吃。'],
          scene: [{ flow: [{ cards: '四五', cap: '手里' }, '＋', { cards: '三', cap: '翻出' }, '→', { meld: { kind: 'chi', cards: '三四五', hu: 0 } }] }, { table: [{ kind: 'chi', cards: '二七十', hu: 3 }, { kind: 'chi', cards: '三三叁', hu: 0 }] }] },
        { type: 'press', title: '这张牌，吃吗？', facts: ['chi'],
          text: ['上家（排在你前面的一位）翻出了 {c:三}，你手里有 {c:四五}，想用它们凑成一句话。点对的按钮。'],
          scene: [{ center: '三' }, { acts: true }, { fan: '四五|九十|壹贰|肆陆|柒拾|捌玖|六八', still: true }],
          answer: 'chi',
          wrong: {
            peng: '碰要手里有一对一样的牌，你手里没有一对 {c:三}，碰不了。想凑成一句话，再看看。',
            hu: '手里的牌还没有凑成，这张牌不能胡。想把它吃走，再看看。',
            pass: '过是不要这张牌。你想吃它，不要过。'
          },
          ok: '对！{c:四五} 加上 {c:三}，是一句话 {c:三四五}，按“吃”。' },
        { type: 'look', title: '偎：自己翻出的一对', facts: ['wei', 'forced', 'afterwei'],
          text: ['自己翻出的牌，手里正好有一对一样的，必须偎：三张亮在桌上，自动进行，不用按按钮。', '偎是强制的，不能把这一对拆开去凑别的门子。偎之后，还要打一张牌。'],
          scene: [{ flow: [{ cards: '七七', cap: '手里' }, '＋', { cards: '七', cap: '自己翻出' }, '→', { meld: { kind: 'wei', cards: '七七七' } }] }] },
        { type: 'look', title: '提：四张一样', facts: ['ti', 'pengself', 'forced', 'quadtwo'],
          text: ['四张一样的牌是提：手里有三张，自己再翻出第四张；或者桌上已经偎着的，自己又翻出第四张。碰着的，自己翻出第四张是跑，不是提。', '提也是强制的，自动进行。第一个提或跑之后，还要打一张牌，第二个起不用。'],
          scene: [{ flow: [{ cards: '九九九', cap: '手里' }, '＋', { cards: '九', cap: '自己翻出' }, '→', { meld: { kind: 'ti', cards: '九九九九' } }] }] },
        { type: 'look', title: '跑：别人翻出第四张', facts: ['pao', 'paopeng', 'forced', 'quadtwo'],
          text: ['别人翻出的牌，是你桌上偎或碰的第四张，或是你手里三张的第四张，你就跑：四张亮在桌上，自动进行。', '别人打出的牌也能跑，只有碰过的牌不行：碰过的牌，只有从牌墩翻出的第四张才能跑。', '跑之后也要打一张牌（第二个提或跑起不用）。'],
          scene: [{ flow: [{ meld: { kind: 'wei', cards: '三三三' } }, '＋', { cards: '三', cap: '别人翻出' }, '→', { meld: { kind: 'pao', cards: '三三三三' } }] }] },
        { type: 'look', title: '亮出来的牌，几胡', facts: ['meldhu', 'hutable', 'pair'],
          text: ['碰：小字 {mh:pengS}，大字 {mh:pengB}；偎：{mh:weiS}，{mh:weiB}；跑：{mh:paoS}，{mh:paoB}；提：{mh:tiS}，{mh:tiB}。吃按它成的门子算：{c:一二三}、{c:二七十} 3，{c:壹贰叁}、{c:贰柒拾} 6，其余 0。', '有提或跑时，胡牌还要多一对一样的牌当将。'],
          scene: [{ table: [{ kind: 'peng', cards: '三三三' }, { kind: 'wei', cards: '四四四' }, { kind: 'pao', cards: '五五五五' }, { kind: 'ti', cards: '六六六六' }] }, { table: [{ kind: 'peng', cards: '叁叁叁' }, { kind: 'wei', cards: '肆肆肆' }, { kind: 'pao', cards: '伍伍伍伍' }, { kind: 'ti', cards: '陆陆陆陆' }] }] },
        { type: 'recap', title: '这一课学了什么', facts: ['melds5', 'meldsum', 'forced', 'peng', 'chi', 'wei', 'ti', 'pao', 'meldhu'],
          text: ['亮出来的牌有五种：吃、碰、偎、提、跑，胡息和手里的牌加在一起算。', '偎、提、跑是强制的，自动进行；吃、碰、胡可选，不想要就按“过”。', '碰：一对加别人的一张。吃：两张加一张凑门子。偎：自己翻出，手里有一对。提、跑：四张一样。', DISCLAIMER] }
      ]
    },
    {
      id: 'priority', title: '优先级和强制动作', blurb: '几家抢一张牌谁先，哪些动作是自动的',
      steps: [
        { type: 'say', title: '哪些自动，哪些要你按', facts: ['forced', 'paochoice'],
          text: ['偎、提、跑是强制的，条件一到就自动进行，不问你；只有一个例外，下一步讲。', '吃、碰、胡可选：牌桌会问你，要就按“吃”“碰”“胡”，不要按“过”。', '另外，开局页的“跑牌自动进行”开关关掉后，跑也由你决定（偎、提不变）。'] },
        { type: 'press', title: '能胡就先问你胡不胡', facts: ['ownhu', 'forced'],
          text: ['你自己翻出了 {c:七}，手里有一对 {c:七}，本来要偎。可是这张牌能让你胡。', '能胡就先问你胡不胡。点对的按钮。'],
          scene: [{ center: '七' }, { acts: true }, { fan: '七七|一二三|壹贰叁|四五六|肆伍陆', still: true }],
          answer: 'hu',
          wrong: {
            chi: '手里是一对 {c:七}，不是用来吃的。这张牌能让你胡，先看胡。',
            peng: '自己翻出的牌不用碰，一对加上它会自动偎。这张牌能让你胡，先看胡。',
            pass: '按“过”就是不胡，这张牌会自动偎。可是这手牌能胡，想赢就别放过。'
          },
          ok: '对！偎、提、跑也要让路：能胡，牌桌先问你胡不胡，不胡才自动进行。' },
        { type: 'say', title: '几家都想要同一张牌', facts: ['priority', 'ownfirst'],
          text: ['一张牌几家都想要，按这个先后来：先问谁能胡；没人胡，能跑的人自动跑；再问谁能碰；最后才问谁能吃。', '胡最大，其次是碰，吃排在最后。', '这个游戏里还有一条：翻牌的人自己必须偎或提时，别人哪怕能胡这张牌，也不被问胡。'] },
        { type: 'press', title: '这张牌归谁', facts: ['priority', 'duijia'],
          text: ['上家翻出了 {c:三}。你手里有 {c:四五}，能吃；下家手里有两张 {c:三}，能碰；对家（坐在你对面的一位）的牌正好能胡。', '三家都想要，这张牌归谁？'],
          scene: [{ center: '三' }, { pick: [['s0', '你'], ['s1', '下家'], ['s2', '对家']] }, { fan: '四五|九十|壹贰|肆陆|柒拾|捌玖|六八', still: true }],
          answer: 's2',
          wrong: {
            s0: '吃排在最后：有人能碰，有人能胡，先轮不到你。',
            s1: '碰比吃先，可是对家能胡，胡比碰还先。'
          },
          ok: '对！先问能胡的，对家胡了，牌就是他的。他要是不胡，才轮到下家碰，最后才是你吃。' },
        { type: 'say', title: '几家都能胡，先问谁', facts: ['multihu', 'ownfirst'],
          text: ['几家都能胡，这个游戏里按座次一家一家问：翻出的牌，先问翻牌的人，再问他的下家、下下家；打出的牌，从打牌人的下家问起。', '翻出的牌，先说“胡”的人胡，后面的不再问；打出的牌，说“胡”的都胡（一炮多响）。', '翻牌的人自己必须偎或提时除外：他能胡，就只问他，他胡就他赢；他不胡，别人就都不问了。'] },
        { type: 'say', title: '开局：起手有提', facts: ['dealti', 'dealer2ti', 'fan2ti', 'deal'],
          text: ['发完牌，手里有四张一样的，自动亮成提，不用翻牌。', '平时庄家先打一张牌；起手有两个提就不一样：庄家不补牌也不打牌，直接轮到下家翻牌；闲家（不是庄家的人）补一张牌。冷江的庄家也要补，第二层讲。'],
          scene: [{ table: [{ kind: 'ti', cards: '五五五五' }, { kind: 'ti', cards: '伍伍伍伍' }] }] },
        { type: 'say', title: '第一局谁坐庄', facts: ['firstdealer', 'dealer'],
          text: ['第一局的庄家是随机的。之后谁胡了，下一局谁坐庄；黄牌（没人胡）不换庄。'] },
        { type: 'recap', title: '这一课学了什么', facts: ['forced', 'ownhu', 'priority', 'ownfirst', 'multihu', 'dealer2ti', 'fan2ti', 'firstdealer'],
          text: ['偎、提、跑自动进行，吃、碰、胡要你按；能胡的牌，先问你胡不胡。', '几家想要同一张牌：先胡，再自动跑，再碰，最后吃；几家都能胡，按座次问；翻牌的人自己偎、提时，别人不被问胡。', '起手有两个提：庄家不补不打，闲家补一张；第一局庄家随机。', DISCLAIMER] }
      ]
    },
    {
      id: 'pitfalls', title: '容易踩的坑', blurb: '臭牌、比牌、过胡、死手',
      steps: [
        { type: 'say', title: '五个容易踩的坑', facts: [],
          text: ['有五件事，新手在牌桌上最容易踩：自己打出或翻出的牌、放过的牌（这两种叫臭牌）、吃牌时手里有同一张（比牌）、放过的胡（过胡）、没牌可打（死手）。', '每件事先讲一句规矩，再给你一个牌桌上的场景，问你会发生什么。'] },
        { type: 'press', title: '臭牌：自己打出的牌', facts: ['chou'],
          text: ['自己打出或翻出的牌，不管没人要还是被别人拿走，这一局里你都不能再吃、碰同样的牌。', '你前面打出过一张 {c:三}，没人要。现在上家又翻出一张 {c:三}，你手里有 {c:四五}。牌桌会问你吃不吃吗？'],
          scene: [{ center: '三' }, { pick: [['ask', '会问'], ['no', '不会问']] }, { fan: '四五|九十|壹贰|肆陆|柒拾|捌玖|六八', still: true }],
          answer: 'no',
          wrong: { ask: '你自己打出过 {c:三}，同样的牌这一局不能再吃，牌桌不会问你。' },
          ok: '对！自己打出或翻出的牌，这一局里你不能再吃、碰同样的牌，牌桌也就不问了。' },
        { type: 'press', title: '臭牌：你放过的牌', facts: ['chou2'],
          text: ['你按“过”放过的牌，这一局里同样的牌不能再吃；放过不碰的牌，同样的牌不能再碰。', '你放过了小字 {c:三}。后来翻出一张大字 {c:叁}，你手里有 {c:肆伍}。牌桌会问你吃不吃吗？'],
          scene: [{ center: '叁' }, { pick: [['ask', '会问'], ['no', '不会问']] }, { fan: '肆伍|一二|六七|八九|壹陆|柒捌|玖拾', still: true }],
          answer: 'ask',
          wrong: { no: '放过的是小字 {c:三}，大字 {c:叁} 是另一种牌，不受影响，牌桌会问你。' },
          ok: '对！只有同样的那种牌才不能再吃：小字 {c:三} 不能吃了，大字 {c:叁} 还能吃。' },
        { type: 'press', title: '比牌：手里还有同一张', facts: ['bipai'],
          text: ['吃牌的时候，手里如果还有同样的牌，也要一起吃进去，这叫比牌；凑不成句子，就不能吃。', '上家翻出了 {c:三}。你手里有 {c:四五} 和 {c:一二}，还有一张 {c:三}。怎么吃？'],
          scene: [{ center: '三' }, { pick: [['a', '吃 {c:三四五}'], ['b', '{c:三四五} 和 {c:一二三}'], ['c', '不能吃']] }, { fan: '四五|一二|三|九十|壹贰|肆陆|柒拾|捌', still: true }],
          answer: 'b',
          wrong: { a: '手里那张 {c:三} 也要一起吃进去，不能留着。', c: '手里还有 {c:一二}，那张 {c:三} 凑得成句子，所以能吃。' },
          ok: '对！手里的 {c:三} 和 {c:一二} 凑成{c:一二三}，和 {c:三四五} 一起吃。' },
        { type: 'press', title: '过胡：放过的胡', facts: ['guohu'],
          text: ['放过一次胡之后，这一局里胡息没有比放过的那次高，就不会再问你胡不胡。', '上家翻出 {c:三}，你能胡，你按了“过”。后来又翻出一张 {c:三}，胡息还是一样。会再问你吗？'],
          scene: [{ center: '三' }, { pick: [['ask', '会问'], ['no', '不会问']] }, { fan: '一二|二七十|三四五|六七八|九九玖', still: true }],
          answer: 'no',
          wrong: { ask: '你放过一次了，胡息一样，就不能再胡，牌桌不会问你。' },
          ok: '对！放过之后，胡息要比放过的那次高，才会再问你；一样或更少，就不能再胡了。' },
        { type: 'press', title: '死手：没牌可打', facts: ['sishou'],
          text: ['轮到你打牌，手里却没有牌可打（比如偎完手里没牌了），这叫死手：这一局不能胡、不能吃碰，但照常翻牌。', '你桌上偎着 {c:五}，这时别人翻出了第四张 {c:五}。会怎样？'],
          scene: [{ table: [{ kind: 'wei', cards: '五五五' }] }, { center: '五' }, { pick: [['hu', '问我胡不胡'], ['pao', '自动跑'], ['no', '什么也不发生']] }],
          answer: 'pao',
          wrong: { hu: '死手不能胡，牌桌不会问你。', no: '死手也照样被强制跑、提：这张牌自动跑。' },
          ok: '对！死手不能胡、不能吃碰，可桌上的偎、提、跑照样自动进行：偎着的 {c:五} 自动变成跑。' },
        { type: 'recap', title: '这一课学了什么', facts: ['chou', 'chou2', 'bipai', 'guohu', 'sishou', 'mingpaoptr'],
          text: ['臭牌：自己打出、翻出的牌不能再吃、碰；放过的牌不能再吃（放过不碰的牌也不能再碰）。', '比牌：吃的时候手里还有同样的牌，要一起吃进去。过胡：胡息没有更高，不能再胡。死手：没牌可打，不能胡、吃、碰。', '有的玩法还有“打明跑”，第二层讲。', DISCLAIMER] }
      ]
    }
  ];
  // ---------------------------------------------------------------------------------------------
  // 第二层：各地规则的差异。第一层是上面的 LESSONS，第二层的课放在 LESSONS2，每课标 layer: 2。
  // 两层各有各的完成标记，用同一份 localStorage（键名不变，done 里只多出第二层课的 id）。第二层不设门槛，不用先学完第一层；
  // “学完全部课、开始按钮高亮、全部学完页”只看第一层（layer1Done）。
  // ---------------------------------------------------------------------------------------------
  const LAYERS = [
    { n: 1, title: '第一层 · 字牌的基本规则' },
    { n: 2, title: '第二层 · 各地规则的差异', hint: '建议先学第一层；不先学也能看。' }
  ];
  const DISC_STD = '这一课按这个游戏现在的做法写，细节还没和各地的实际打法核对。';      // 还没定下来的规则（打明跑、算分、翻醒、冷江的桌型等）讲到的课，小结最后一段用它
  const DISC_LJ = '冷江字牌按当地的一种打法做，只有一个来源，没有和更多人核对。';      // 第 3 课（冷江）的第一段
  const DISC_NET = '据网上几个平台和文章的规则页整理，没有和当地的打法核对；同一个玩法各家写的也常对不上。';      // 第 4 课：每一页的页首，小结的页尾
  // 第 4 课的对照表：简报摘自调研文档（§三对照表），没有逐页核对，只用这四列。一行一个玩法：cells = [玩法, 人数·张数, 起胡线, 能不能胡别人打出的牌]
  const RESEARCH_HEAD = ['玩法', '人数·张数', '起胡线', '能不能胡别人打出的牌'];
  const RESEARCH = [
    { id: 'qh6', cells: ['祁东 / 衡阳六胡抢', '4 人·14 张', '6 胡', '能'] },
    { id: 'hy10', cells: ['衡阳十胡卡', '3 人·20 张', '10 胡', '能'] },
    { id: 'cz', cells: ['郴州字牌', '3 人·20 张', '9 胡（另有页面写 6 胡）', '能'] },
    { id: 'sy', cells: ['邵阳字牌', '3 人·20 张', '10 胡', '不能'] },
    { id: 'cdhh', cells: ['常德跑胡子、怀化红拐弯', '3 人·20 张', '15 胡', '不能'] },
    { id: 'cs', cells: ['长沙跑胡子', '3 人·20 张', '15 胡', '不能'] },
    { id: 'yz', cells: ['永州扯胡子', '3 人·20 张，另加 2 张王牌', '15 胡', '不能（手里有王只能自摸）'] },
    { id: 'ld', cells: ['娄底放炮罚', '3 人·20 张', '15 胡', '能，而且必须胡'] },
    { id: 'xx', cells: ['湘乡告胡子', '3 人·20 张', '15 胡', '能，而且必须胡'] }
  ];
  const LESSONS2 = [
    {
      id: 'modes', layer: 2, title: '玩法对照', blurb: '这个游戏里的几种玩法，各有什么不同',
      steps: [
        { type: 'say', title: '有几种玩法', facts: ['modes'],
          text: ['开局页上能选玩法，现在有 {modeCount} 种：{modeNames}。', '它们的差别在这几项：几个人、每人几张牌、几胡起胡，还有放炮、翻醒、打明跑是开还是关。下面按这个顺序看。'] },
        { type: 'look', title: '几个人，几张牌，几胡起胡', facts: ['modes'],
          text: ['每种玩法有自己的人数和张数：每人几张牌，庄家多一张。起胡线是胡息要够的数，不够不能胡。'],
          scene: [{ modes: true, show: ['n', 'deal', 'dealer', 'minHu'] }] },
        { type: 'look', title: '放炮、翻醒、打明跑', facts: ['modes', 'fangpao', 'xing', 'mingpao', 'startsw', 'musthu', 'paochoice'],
          text: ['放炮：别人打出的牌也能胡。', '翻醒：胡牌后翻一张牌，按它加分。', '打明跑：打出别人偎着的那张牌，本局不能再吃、碰。', '开局页能改的开关：放炮、放炮必胡（别人打出的牌能胡就必须胡，放炮开着才有这个开关）、一炮多响（也是）、放炮封顶（冷江）、打明跑、跑牌自动进行（关掉就先问你跑不跑）；翻醒不能改。各玩法见下面的卡。'],
          scene: [{ modes: true, show: ['fang', 'xing', 'mingPao'] }] },
        { type: 'recap', title: '这一课学了什么', facts: ['modes', 'fangpao', 'xing', 'mingpao'],
          text: ['开局页选玩法；每种玩法有自己的人数、张数和起胡线。', '放炮、翻醒、打明跑是开关，各玩法里开或关不一样。', '接下来看{name:qidong}和{name:lengjiang}，各一课。', DISC_STD] }
      ]
    },
    {
      id: 'qidong', layer: 2, title: '祁东六胡抢', blurb: '放炮、翻醒、打明跑、算分',
      steps: [
        { type: 'say', title: '桌型和起胡线', facts: ['qd_shape'],
          text: ['{name:qidong}：{n:qidong} 人，每人 {deal:qidong} 张，庄家多一张，共 {deal1:qidong} 张。', '胡息要够 {minHu:qidong}，才能胡。'],
          scene: [{ modes: ['qidong'], show: ['n', 'deal', 'dealer', 'minHu'] }] },
        { type: 'say', title: '放炮和黄牌', facts: ['fangpao', 'weiting'],
          text: ['{name:qidong}里，别人打出的牌{fang:qidong}胡，这叫放炮。', '开局页上的“放炮”开关关掉以后，只能胡牌墩翻出来的牌。', '没人胡就是黄牌。这时没听牌的人给每一家听牌的人各付 1 分，叫未听罚符；大家都听或都不听，谁也不付。听牌：再来一张牌就能胡。'] },
        { type: 'say', title: '胡牌之后翻醒', facts: ['xing'],
          text: ['{name:qidong}胡牌之后{xing:qidong}翻醒：从牌墩再翻一张牌，叫醒牌。', '胡牌的这手牌（桌上亮出的牌也算）里，和醒牌一样的牌有几张，就算几醒。每醒加 1 囤（囤是算分的单位，下一页讲）。', '胡的时候牌墩已经没有牌了，就拿胡的那张牌当醒牌。'] },
        { type: 'say', title: '打明跑', facts: ['mingpao', 'wei'],
          text: ['{name:qidong}{mingPao:qidong}打明跑：打出别人已经偎了的那张牌之后，打牌的人本局不能再吃、碰，但仍然可以胡，也仍然会被强制偎、跑、提。', '偎：自己翻出的牌，和手里的一对一样，三张一起亮在桌上。', '打明跑是这个游戏里设的做法，还没和祁东的实际打法核对。'] },
        { type: 'say', title: '算分', facts: ['score', 'weiting'],
          text: ['囤看胡息：6 到 8 胡 1 囤，每多 3 胡加 1 囤。', '番看名堂：天胡、地胡、黑胡、大红各 5 番，一点红、全大、全小、碰碰胡各 3 番，两立直、自摸 2 番；番数相加，没名堂算 1 番。', '一份 = （囤 + 醒加的囤）× 番。翻出的牌胡牌，别家各付一份；放炮的人付（人数减一）份。黄牌另算未听罚符。'] },
        { type: 'recap', title: '这一课学了什么', facts: ['qd_shape', 'fangpao', 'xing', 'mingpao', 'score', 'weiting'],
          text: ['{name:qidong}：{n:qidong} 人，每人 {deal:qidong} 张，庄家多一张，{minHu:qidong} 胡起胡。', '别人打出的牌{fang:qidong}胡；胡牌之后{xing:qidong}翻醒，每醒加 1 囤；{mingPao:qidong}打明跑。', '算分按囤乘番算：一份 = （囤 + 醒加的囤）× 番。黄牌时没听牌的付未听罚符。', DISC_STD] }
      ]
    },
    {
      id: 'lengjiang', layer: 2, title: '冷江字牌', blurb: '按当地的一种打法做，只有一个来源，没有和更多人核对',
      steps: [
        { type: 'say', title: '桌型和起胡线', facts: ['lj_shape'],
          text: [DISC_LJ, '{name:lengjiang}：{n:lengjiang} 人，每人 {deal:lengjiang} 张，庄家多一张，共 {deal1:lengjiang} 张，胡息要够 {minHu:lengjiang} 才能胡。', '张数和起胡线当地打法没说到，用的是网上规则页写的数。'],
          scene: [{ modes: ['lengjiang'], show: ['n', 'deal', 'dealer', 'minHu'] }] },
        { type: 'say', title: '放炮、翻醒、打明跑', facts: ['lj_rest', 'lj_mingpao', 'fangpao', 'xing', 'mingpao', 'startsw'],
          text: ['{name:lengjiang}里，别人打出的牌{fang:lengjiang}胡（放炮）；胡牌之后{xing:lengjiang}翻醒，{mingPao:lengjiang}打明跑。', '打明跑按当地打法：打出别人已经偎了的牌，没放炮就不受罚，但本局不能再吃、碰，只能等偎、提、跑或胡。', '放炮、翻醒当地打法没说到，是暂定的。放炮、打明跑和你们家的打法不同，就用开局页上的开关改；翻醒没有开关，改不了。'] },
        { type: 'say', title: '名堂', facts: ['lj_mt2', 'lj_mt100', 'lj_mt_net'],
          text: ['有名堂的牌，胡息翻倍，或直接算 100。', '翻倍：一点珠（红字只有一张）、一块匾（红字全在同一个门子里，这个门子全红，不是将）、红胡（红字 10 到 12 张）、自摸、海底胡。', '算 100：十三红（红字 13 张起）、乌胡（没有红字）。', '天胡、地胡是规则页写的，带别的名堂最多 200；大卡胡、卡胡当地有。'] },
        { type: 'say', title: '累计和剥皮', facts: ['lj_match', 'lj_peel', 'lj_pay'],
          text: ['胡息一局一局累计，有人满 100 胡，这一盘就结算（网上规则页这样写，当地打法也这样说）。', '结算叫“剥皮”：胡息取整到十后两两比，高的拿走差。三人胡息 100、30、40，结果 +130、−80、−50。', '放炮的人扣的和胡牌的人得的一样，最多 100 或 200（放炮封顶）；胡翻出的牌，别人不扣。'] },
        { type: 'say', title: '不胡的罚、起手两提、其余', facts: ['lj_fine', 'lj_flippass', 'lj_last', 'lj_bu', 'shared'],
          text: ['别人打出的牌能胡不胡，当场扣 30 胡息（牌墩只剩最后一张时不扣）；黄牌庄家扣 10 胡息。细则暂定。', '翻出的牌不胡，不算过胡，后面还能胡。牌墩最后一张翻出后只问胡，没人胡就黄牌。', '起手两个提，庄家也补一张（牌墩最后一张）：补到就胡，算天胡；不胡照常打牌。', '其余和第一层一样：门子、胡息表、吃碰偎提跑。'] },
        { type: 'recap', title: '这一课学了什么', facts: ['lj_shape', 'lj_rest', 'lj_mt2', 'lj_mt100', 'lj_match', 'lj_pay', 'shared'],
          text: ['{name:lengjiang}：{n:lengjiang} 人，每人 {deal:lengjiang} 张，庄家多一张，{minHu:lengjiang} 胡起胡。', '别人打出的牌{fang:lengjiang}胡；胡牌之后{xing:lengjiang}翻醒；{mingPao:lengjiang}打明跑。', '按当地打法算放炮罚：名堂翻倍或算 100；胡息累计，满 100 胡结算（剥皮）；放炮的人扣的和胡牌的人得的一样。', '其余和{name:qidong}一样。', DISC_STD] }
      ]
    },
    {
      // 第 4 课：别的地方的规则页写了什么。整课只写“规则页写的是……”，不写“某地就是这样打”；note 是页首（每一页）和小结页尾的那行小字
      id: 'elsewhere', layer: 2, title: '别的地方常见的差别', blurb: '规则页上写的差别，没有核对', note: DISC_NET,
      steps: [
        { type: 'say', title: '各地的差别集中在五处', facts: ['net_five'],
          text: ['各地的差别集中在五处：几个人几张牌、起胡线、能不能胡别人打出的牌、怎么算分、名堂（红胡、黑胡一类的加分牌型）。', '接下来三页是网上规则页写的，前三处列成了表。'] },
        { type: 'look', title: '规则页写的（一）', facts: ['r_qh6', 'r_hy10', 'r_cz'],
          text: ['一行一个玩法，是规则页上写的。'],
          scene: [{ research: ['qh6', 'hy10', 'cz'] }] },
        { type: 'look', title: '规则页写的（二）', facts: ['r_sy', 'r_cdhh', 'r_cs'],
          text: ['接着三行，也是规则页上写的。看最后一列，和上一页比比。'],
          scene: [{ research: ['sy', 'cdhh', 'cs'] }] },
        { type: 'look', title: '规则页写的（三）', facts: ['r_yz', 'r_ld', 'r_xx', 'net_extra'],
          text: ['最后三行。表外，规则页还写了两样：永州扯胡子加了王牌；娄底放炮罚、湘乡告胡子的胡息要累计到 100 才结算。别的地方有这样的规则，这里不展开。'],
          scene: [{ research: ['yz', 'ld', 'xx'] }] },
        { type: 'say', title: '算分、名堂和对不上的地方', facts: ['score', 'no_mt', 'net_conflict'],
          text: ['算分和名堂，各地的差别最大，这里不列。', '这个游戏里，祁东按囤数和名堂算、有名堂；冷江按放炮罚算、有名堂，冷江课里写着。', '同一个玩法，各家规则页写的也常对不上。例如六胡抢的桌型：一个平台写四人每人 14 张，另一个平台写二到三人；郴州字牌的起胡线：一个页面写 9 胡，另一个页面写 6 胡。'] },
        { type: 'recap', title: '这一课学了什么', facts: ['net_five', 'net_conflict', 'score', 'no_mt'],
          text: ['各地的差别集中在五处：几个人几张牌、起胡线、能不能胡别人打出的牌、怎么算分、名堂。', '表里是网上规则页写的，同一个玩法各家写的也常对不上，没有和当地的打法核对。', '这个游戏里，祁东按囤数和名堂算、有名堂；冷江按放炮罚算、有名堂，冷江课里写着。', DISC_STD] }
      ]
    }
  ];
  Object.assign(FACTS, {
    modes: { text: '开局页上选玩法；每种玩法有自己的人数、每人几张（庄家多一张）、起胡线，以及放炮、翻醒、打明跑三个开关（MODES）', readme: '| 玩法 | 人数 | 每人张数 | 起胡 | 翻醒 | 打明跑 |', engine: 'modeshape', ui: '开局页的玩法按钮「N 人 · 每人 N 张 · N 胡起胡」（ui.js startHtml）', rule: ['deal-dealer', 'win-threshold', 'lj-shape', 'lj-other'] },
    xing: { text: '翻醒：胡牌之后从牌墩翻一张牌，胡牌的这手牌里和它一样的牌有几张就是几醒；每醒加 1 囤', readme: '胡后翻醒，每醒加 1 囤', engine: 'xing', rule: ['xing', 'xing-points', 'qidong-score'] },
    mingpao: { text: '打明跑：打出别人已经偎了的那张牌之后，本局不能再吃、碰，仍可以胡，也仍会被强制偎、跑、提', readme: '打出别人已经偎了的那张牌（让对方成跑）之后，本局不能再吃、碰，仍可以胡，也仍会被强制偎、跑、提', engine: 'mingpao', rule: 'mingpao' },
    qd_shape: { text: '祁东六胡抢：4 人，闲家 14 张、庄家 15 张，6 胡息起胡', readme: '4 人，闲家 14 张、庄家 15 张，6 胡息起胡', engine: 'modeshape', rule: ['deal-dealer', 'win-threshold'] },
    score: { text: '算分：囤 × 番。6 到 8 胡 1 囤，每多 3 胡加 1 囤，每醒加 1 囤；天胡、地胡、黑胡、大红各 5 番，一点红、全大、全小、碰碰胡各 3 番，两立直、自摸各 2 番，番数相加，没有名堂 1 番；翻出的牌胡牌，其余各家各付一份；放炮由放炮者一人付（人数−1）份', readme: '算分：囤 × 番。翻出的牌胡牌，其余各家各付一份；放炮由放炮者一人付（人数−1）份。', engine: 'score', rule: ['score-pay', 'qidong-score'] },
    weiting: { text: '未听罚符（只有祁东有）：黄牌时，没听牌的人给每一家听牌的人各 1 分；都听或都不听，谁也不付。听牌：再来某一张牌就能成胡、胡息够起胡', readme: '黄牌时，没听牌的人给每一家听牌的人各 1 分', engine: 'weiting', rule: 'weiting' },
    lj_shape: { text: '冷江字牌：3 人，闲家 20 张、庄家 21 张，15 胡息起胡（当地打法的算例是三人玩；张数和起胡线来自网上的娄底放炮罚规则页，没有核对）', readme: '3 人，闲家 20 张、庄家 21 张，15 胡息起胡', engine: 'modeshape', rule: ['lj-shape', 'lj-rule-pages', 'lj-local'] },
    lj_rest: { text: '冷江字牌的其余（当地打法没说到，暂定）：别人打出的牌能胡（放炮开关能关）、不翻醒', readme: '别人打出的牌能胡（可以在开始页关掉“放炮”），不翻醒', engine: ['fangpao', 'xing'], rule: 'lj-other' },
    lj_mingpao: { text: '冷江有打明跑（当地打法）：打出别人已经偎了的牌，没放炮就不受罚，但本局不能再吃、碰，只能等偎、提、跑或胡；开局页的开关能关', readme: '打出别人已经偎了的牌，没放炮就不受罚，但本局不能再吃、碰', engine: 'mingpao', rule: 'lj-local' },
    lj_mt2: { text: '冷江的名堂，胡息翻倍的：一点珠（整副牌只有一张红字）、一块匾（红字全在同一个门子里，这个门子全是红字，不是将）、红胡（红字 10 到 12 张）、自摸、海底胡（当地打法）', readme: '| 一点珠 | 恰好 1 张红字（网上规则页叫一点红） | ×2 |', engine: 'ljmt2', rule: 'lj-local' },
    lj_mt100: { text: '冷江的名堂，直接算 100 的：十三红（红字 13 张或以上）、乌胡（全是黑字，没有红字）（当地打法）', readme: '| 十三红 | 13 张以上红字 | 算 100 |', engine: 'ljmt100', rule: 'lj-local' },
    lj_mt_net: { text: '天胡、地胡：网上的娄底放炮罚规则页写的，引擎照做，地胡算哪一张牌另外定了（本局出现的第一张）；天胡再带任何别的名堂算 200（当地打法）；地胡算 100，放炮封顶选 200 时再带任何别的名堂算 200（当地打法）；大卡胡（恰好 30 胡算 100，规则页叫三十胡）、卡胡（恰好 20 胡翻倍）：网上规则页写了，当地打法也有', readme: '| 大卡胡 | 恰好 30 胡（网上规则页叫三十胡） | 算 100 |', engine: 'ljmtnet', rule: ['lj-rule-pages', 'lj-local'] },
    lj_match: { text: '胡息一局一局累计，有人满 100 胡，这一盘就结算（满 100 才结算是网上规则页写的；当地打法也这样说：谁的累计满或超过 100 胡就结算）', readme: '胡息一局一局累计，不是每局结清；有人累计满 100 胡，这一盘结束并结算', engine: 'ljmatch', rule: ['lj-rule-pages', 'lj-local'] },
    lj_peel: { text: '结算叫“剥皮”：各家胡息先四舍五入到十，再两两比，高的从低的那里拿走差；三人胡息 100、30、40，结果 +130、−80、−50（当地打法的算例）', readme: '100 / 30 / 40 得 +130 / −80 / −50', engine: 'ljpeel', rule: 'lj-local' },
    lj_pay: { text: '放炮的人扣的胡息，和胡牌的人得的一样，一手最多 100 或 200 胡，开局页上的“放炮封顶”选（当地打法）；自摸或胡别人翻出的牌，别人不扣', readme: '放炮的人扣的数：和胡牌的人这一手所得一样，扣足（当地打法），最多到放炮封顶', engine: 'ljpay', rule: ['lj-rule-pages', 'lj-local'] },
    lj_fine: { text: '冷江：别人打出的牌能胡不胡，当场扣 30 胡息（翻出的牌不扣；牌墩只剩最后一张时不扣）；黄牌庄家扣 10 胡息（当地打法，细则是暂定的读法）', readme: '放炮不胡罚 30 胡、底牌免罚、黄牌庄家罚 10 胡：当地打法只有三条简短的说法', engine: 'ljfine', rule: 'lj-fine' },
    lj_flippass: { text: '冷江：翻出的牌（自己翻的、别人翻的）能胡不胡，不算过胡，后面同样的胡息还能胡；别人打出的牌不胡照旧算过胡（当地打法）', readme: '翻出的牌不胡不算过胡', engine: 'ljflippass', rule: 'lj-local' },
    lj_last: { text: '冷江：牌墩最后一张翻出后只问胡，不再吃、碰、偎、提、跑，也不再打牌；没人胡就黄牌（当地打法）', readme: '牌墩最后一张翻出后只问胡', engine: 'ljlast', rule: 'lj-local' },
    lj_bu: { text: '冷江：起手有两个提，庄家和闲家都补一张，补牌墩里最后一张；庄家补到的牌正好胡，算天胡，不胡就照常打第一张；闲家补了之后听牌，胡庄家打出的第一张，算地胡（当地打法）', readme: '起手两提或更多，庄家和闲家都要补牌，补牌墩里最后一张', engine: 'ljbu', rule: 'lj-local' },
    shared: { text: '门子、胡息表、吃碰偎提跑的用法：冷江字牌和祁东六胡抢用同一套（README“共同的规则”）', readme: '偎、提、跑为强制动作；吃、碰、胡可选；吃牌时手里还有同一张必须比牌', engine: 'sharedrules', rule: 'actions' },
    startsw: { text: '放炮、放炮必胡、一炮多响、放炮封顶、打明跑、跑牌自动进行六项，开局页上可以自己改（放炮必胡只在放炮开着时才有，一炮多响也是，放炮封顶也是而且只有冷江有，在 100 和 200 之间换；跑牌自动进行和放炮无关）；选玩法时六项回到该玩法的默认值', ui: 'ui.js startHtml 里的 data-act="fang"、"must"、"multi"、"cap"、"ming"、"paoauto"，放炮关着时不画必胡、一炮多响和放炮封顶；ui.js 点玩法按钮时 swOf 取 MODES 的值（六项都在里面），点开始时六项都传给 new Game', engine: ['startswitches', 'paochoice'] }
  });

  // 第 4 课的断言：research 档（网上规则页的整理，没有核对）只许在这一课用；对照表每一行一条，文字由表里的格子拼出来
  RESEARCH.forEach((r) => { FACTS['r_' + r.id] = { text: '规则页写的：' + r.cells[0] + '，' + r.cells.slice(1).join('，'), research: '调研 §三对照表：' + r.cells[0] }; });
  Object.assign(FACTS, {
    net_five: { text: '各地的差别集中在五处：几个人几张牌、起胡线、能不能胡别人打出的牌、怎么算分、名堂（红胡、黑胡一类的加分牌型）', research: '调研 §三：各地差别集中的五处（简报摘要）' },
    net_extra: { text: '规则页写的：永州扯胡子加了王牌；娄底放炮罚、湘乡告胡子的胡息累计到 100 才结算（课里只写“别的地方有这样的规则”，不展开）', research: '调研 §三对照表后一行：永州王牌，娄底、湘乡累计到 100' },
    net_conflict: { text: '同一个玩法，各家规则页写的常对不上：六胡抢的桌型，一个平台写四人每人 14 张，另一个平台写二到三人；郴州字牌的起胡线，一个页面写 9 胡，另一个页面写 6 胡', research: '调研 §三：同一个玩法名各家规则页对不上的例子' },
    no_mt: { text: '名堂（红胡、黑胡等加分牌型）：祁东六胡抢有天胡、地胡、黑胡、大红、一点红、全大、全小、碰碰胡、两立直、自摸，按番算（祁东课讲）；冷江字牌按放炮罚算，名堂是另一套（冷江课讲）', readme: '祁东六胡抢的名堂只有上面表里的十个；冷江字牌按放炮罚算', engine: ['score', 'ljmt2'], rule: ['mingtang', 'lj-local'] }
  });

  // ---- 第二层的数字和开关：全部从 MODES 取，课文里不手写 ----
  // 第 1 课一种玩法一张卡（MODES 里加了玩法，卡自动多一张）；第 2、3 课文字里的 {n:…} {fang:…} 等也走这里（fmt 先问 tok2）。
  const onOff = (v) => (v ? '开' : '关');
  const MROWS = {          // 卡片的行：[标签, 值怎么写, 开关在 MODES 里的字段（只有开关才有）]
    n: ['人数', (m) => m.n + ' 人'],
    deal: ['每人', (m) => m.deal + ' 张'],
    dealer: ['庄家', (m) => (m.deal + 1) + ' 张'],
    minHu: ['起胡线', (m) => m.minHu + ' 胡'],
    fang: ['放炮', (m) => onOff(m.huDiscard), 'huDiscard'],
    xing: ['翻醒', (m) => onOff(m.xing), 'xing'],
    mingPao: ['打明跑', (m) => onOff(m.mingPao), 'mingPao']
  };
  function modeCards(ids, show) {
    const M = EN.MODES;
    return (ids || Object.keys(M)).map((id) => ({ id: id, name: M[id].name, rows: (show || Object.keys(MROWS)).map((k) => ({ k: k, label: MROWS[k][0], value: MROWS[k][1](M[id]), sw: MROWS[k][2] ? !!M[id][MROWS[k][2]] : null })) }));
  }
  function tok2(k, a) {
    const M = EN.MODES, m = a && M[a];
    if (k === 'modeCount') return Object.keys(M).length;
    if (k === 'modeNames') return Object.keys(M).map((id) => M[id].name).join('、');
    if (!m) return undefined;
    if (k === 'name') return m.name;
    if (k === 'n') return m.n;
    if (k === 'fang') return m.huDiscard ? '能' : '不能';
    if (k === 'xing') return m.xing ? '要' : '不';
    if (k === 'mingPao') return m.mingPao ? '有' : '没有';
    return undefined;
  }
  const layerOf = (l) => l.layer || 1;
  const lessonsAll = () => LESSONS.concat(LESSONS2);
  // 课程列表分成的几段；每段的课按所在层归类（没写 layer 的是第一层）
  const sections = () => LAYERS.map((ly) => ({ layer: ly.n, title: ly.title, hint: ly.hint || '', lessons: lessonsAll().filter((l) => layerOf(l) === ly.n) }));
  // 第一层学完了没有：只看第一层的课，第二层的课学没学、有没有，都不影响
  const layer1Done = (done) => LESSONS.every((l) => !!(done && done[l.id]));
  // localStorage 里存的东西读成 { done, hint }：旧数据（只有第一层课的 id）、缺字段、坏数据都读得出来，读不出就当没学过
  function parseSaved(raw) {
    let o = null; try { o = JSON.parse(raw); } catch (e) { o = null; }
    const ok = o && typeof o === 'object', done = {};
    if (ok && o.done && typeof o.done === 'object' && !Array.isArray(o.done)) for (const k of Object.keys(o.done)) if (o.done[k]) done[k] = true;
    return { done: done, hint: !!(ok && o.hint) };
  }

  // 课程列表里还没做的条目（只是占位，不能点）
  const COMING = [];          // 第一层课程列表后面“敬请期待”的占位（课名）；六课都做完了，现在是空的，常量留着给列表代码用

  // 文字里的 {…}：换成引擎里的值。{c:二七十} 是牌名：汉字牌面原样写，数字牌面（faces.js 的 intl）写成 2 7 10、II VII X，紧挨着汉字时前后空一格
  const intl = () => typeof FACE !== 'undefined' && FACE === 'intl';
  const cardWord = (cs, i, all, len) => {
    if (!intl()) return cs;
    const han = (ch) => /[\u4e00-\u9fff]/.test(ch || '');
    return (han(all[i - 1]) ? ' ' : '') + tiles(cs).map((t) => FACE_LABELS[t]).join(' ') + (han(all[i + len]) ? ' ' : '');
  };
  function fmt(s) {
    s = s.replace(/\{c:([一二三四五六七八九十壹贰叁肆伍陆柒捌玖拾]+)\}/g, (m, cs, i, all) => cardWord(cs, i, all, m.length));
    return s.replace(/\{([A-Za-z0-9]+)(?::([A-Za-z]+))?\}/g, (m, k, a) => {
      const v2 = tok2(k, a); if (v2 !== undefined) return v2;      // 第二层的玩法名、人数、开关
      if (k === 'minHu') return EN.MODES[a].minHu;
      if (k === 'deal') return EN.MODES[a].deal;
      if (k === 'deal1') return EN.MODES[a].deal + 1;
      if (k === 'hu') return winOf(a).hu;
      if (k === 'mh') return EN.HU[a.slice(0, -1)][a.slice(-1) === 'B' ? 1 : 0];
      if (k === 'lesson') return LESSONS.findIndex((l) => l.id === a) + 1;
      if (k === 'op') return typeof U !== 'undefined' && U.phone ? '再按「打出」' : '再点一次这张牌';
      return m;
    });
  }

  if (NODE) { module.exports = { LESSONS, LESSONS2, COMING, FACTS, WINS, tiles, stacksOf, plOf, winOf, fmt, t1, meldOf, sections, layer1Done, parseSaved, layerOf, modeCards, DISC_STD, DISC_LJ, DISC_NET, RESEARCH, RESEARCH_HEAD }; return; }

  // =============================================================================================
  // 以下只在浏览器里。依赖 ui.js 的 S、T、groupsHtml、U、render 和 engine.js 的 checkHu。
  // =============================================================================================
  const KEY = 'hnzp.tutorial.v1';
  const mem = { done: {}, hint: false };          // localStorage 不可用时的内存备份
  const store = {
    load() { let raw = null; try { raw = localStorage.getItem(KEY); } catch (e) { /* 当作没看过 */ } const o = parseSaved(raw); Object.assign(mem.done, o.done); mem.hint = mem.hint || o.hint; },
    save() { try { localStorage.setItem(KEY, JSON.stringify({ done: mem.done, hint: mem.hint })); } catch (e) { /* 不可用就只在本次页面里记着 */ } }
  };
  store.load();
  const S0 = { open: false, screen: 'list', li: 0, si: 0, sel: null, wrong: 0, solved: false, msg: '', kind: '', shake: null, focus: null, ok: {}, finishedAll: false, pulseUntil: 0, from: null };
  const KINDS = { seq: '一句话', jiao: '绞牌', kan: '坎', peng: '碰', chi: '吃', wei: '偎', ti: '提', pao: '跑' };
  const ALL = LESSONS.concat(LESSONS2);                          // 两层的课排成一排，S0.li 是它在这一排里的位置
  const allDone = () => layer1Done(mem.done);                  // “全部学完”只指第一层
  const cur = () => ALL[S0.li].steps[S0.si];
  const root = () => document.getElementById('wrap');
  const stageEl = () => document.getElementById('stage');
  let stepAt = '', stepTop = [0, 0];              // 画着哪一步、说明卡和场景滚到哪儿（手机横屏）
  let el = null, listTop = 0;                    // listTop：课程列表滚到哪儿（列表比屏幕长，要能滚；重画列表时保持位置）

  // ---- 牌的画法：电脑 S，手机 T（都是 ui.js 的）----
  const grp = (cards, label, cls) => {
    const ts = typeof cards === 'string' ? tiles(cards) : cards;
    return '<div class="tg' + (cls ? ' ' + cls : '') + '">' + (U.phone ? '<div class="mt col">' + ts.map((t) => T(t)).join('') + '</div>' : '<div class="md">' + ts.map((t) => S(t)).join('') + '</div>') + (label ? '<div class="tcap">' + label + '</div>' : '') + '</div>';
  };
  const label = (g) => KINDS[g.kind] + (g.hu != null ? ' ' + g.hu + '胡' : '');
  // 手牌：和 ui.js fanHtml 同一套摆法（成摞，从同一个支点扇形展开）
  function fan(stacks, o) {
    const n = stacks.length, step = n > 1 ? Math.min(9.5, 58 / (n - 1)) : 0;
    let h = '';
    stacks.forEach((g, gi) => g.forEach((t, k) => {
      const sel = o.sel && o.sel.g === gi && o.sel.k === k, hot = o.hot && o.hot.g === gi && o.hot.k === k;
      const style = 'transform:rotate(' + ((gi - (n - 1) / 2) * step).toFixed(1) + 'deg) translateY(' + (k * 42 - (sel ? 28 : 0)) + 'px)';
      const cls = (sel ? 'hl ' : '') + (hot ? 'hl tpulse ' : '') + (o.shake && o.shake.g === gi && o.shake.k === k ? 'tshake' : '');
      h += S(t, o.btn ? { btn: true, two: true, g: gi, k: k, cls: cls, style: style } : { two: true, cls: cls, style: style });
    }));
    return '<div class="tfanbox"><div class="fan" role="group" aria-label="手牌">' + h + '</div></div>';
  }
  const rowsHtml = (rows) => '<div class="tz trows">' + rows.map((r) => '<div class="trow"><span class="tcap">' + r.label + '</span>' + (U.phone
    ? '<div class="ds2">' + tiles(r.tiles).map((t, i) => T(t, '', i ? 'margin-left:-2px' : '')).join('') + '</div>'
    : '<div class="ds" style="height:36px">' + tiles(r.tiles).map((t, i) => S(t, { style: i ? 'margin-left:-2px' : '' })).join('') + '</div>') + '</div>').join('') + '</div>';
  const centerHtml = (c, deck) => {
    const big = U.phone ? 'width:52px;height:118px;font-size:34px;padding:6px 0;' : 'width:52px;height:150px;font-size:34px;padding:6px 0;';
    const pile = deck ? '<div class="tdeck" aria-hidden="true" style="width:' + (U.phone ? 96 : 160) + 'px;height:' + (U.phone ? 40 : 62) + 'px">' + (U.phone
      ? '<div class="s bk" style="width:84px;height:24px;left:0;top:14px;border-radius:5px"></div><div class="s bk" style="width:84px;height:24px;left:3px;top:7px;border-radius:5px"></div><div class="s bk" style="width:84px;height:24px;left:6px;top:0;border-radius:5px"></div>'
      : '<div class="s bk" style="width:150px;height:46px;left:0;top:12px"></div><div class="s bk" style="width:150px;height:46px;left:5px;top:6px"></div><div class="s bk" style="width:150px;height:46px;left:10px;top:0"></div>') + '</div>' : '';
    return '<div class="tcenter">' + pile + S(c ? tiles(c)[0] : -1, { two: true, cls: 'hl', style: 'position:relative;' + big + 'transform:rotate(-4deg)' }) + '</div>';
  };
  // 几个写着字的选项按钮（第 5、6 课）：按下去和 acts 里的四个印章一样，走 press 的判断（data-v 是选项的值）
  const pickHtml = (opts) => '<div class="tacts tpick">' + opts.map((o) => '<button class="tpk" data-tact="press" data-v="' + o[0] + '">' + fmt(o[1]) + '</button>').join('') + '</div>';
  const actsHtml = () => '<div class="tacts">' + [['chi', '吃'], ['peng', '碰'], ['pass', '过']].map((a) => '<button class="seal" data-tact="press" data-v="' + a[0] + '">' + a[1] + '</button>').join('') +
    '<button class="seal hu" data-tact="press" data-v="hu" aria-label="胡">胡</button></div>';
  // 桌上亮着的牌：直接用 ui.js 画牌桌的函数（meldHtml 电脑、meldT 手机），和牌桌上一模一样（偎、提只翻开一张）
  const meldBox = (m) => '<div class="tg tm">' + (U.phone ? meldT(meldOf(m), true, 'col') : meldHtml(meldOf(m), true)) + '</div>';
  const tableHtml = (ms) => '<div class="tz tgs ttable">' + ms.map(meldBox).join('') + '</div>';
  // “手里的牌 ＋ 翻出的牌 → 亮在桌上的牌”
  const flowHtml = (items) => '<div class="tz tflow">' + items.map((it) => (typeof it === 'string' ? '<span class="top" aria-hidden="true">' + it + '</span>' : it.meld ? meldBox(it.meld) : grp(it.cards, it.cap))).join('') + '</div>';
  const cmpHtml = (rows) => '<div class="tcmp">' + rows.map((r) => '<div class="tcr"><b>' + r.h + '</b><p><span>常见麻将</span>' + fmt(r.mj) + '</p><p class="zp"><span>字牌</span>' + fmt(r.zp) + '</p></div>').join('') + '</div>';
  function winHtml(id) {
    const w = WINS[id], r = winOf(id), minHu = EN.MODES.qidong.minHu, ok = r.hu >= minHu;
    return '<div class="tz"><div class="row" style="position:static;gap:18px">' + groupsHtml(r.groups, t1(w.c)) + '</div></div>' +
      '<div class="ttot">合计 <b class="gold">' + r.hu + '</b> 胡息 · 起胡 ' + minHu + ' · <b class="' + (ok ? 'yes' : 'no') + '">' + (ok ? '够了，能胡' : '不够，不能胡') + '</b></div>';
  }

  // 一种玩法一张卡：{ modes: true | ['qidong', …], show: ['n', 'deal', …] }（行的内容见 modeCards）
  const modeCardsHtml = (s) => '<div class="tmodes">' + modeCards(Array.isArray(s.modes) ? s.modes : null, s.show).map((c) => '<div class="tmc"><h3>' + c.name + '</h3><div class="tmrs">' +
    c.rows.map((r) => '<div class="tmr"><span>' + r.label + '</span><b' + (r.sw == null ? '' : r.sw ? ' class="on"' : ' class="off"') + '>' + r.value + '</b></div>').join('') + '</div></div>').join('') + '</div>';

  // 第二层第 4 课的对照表：{ research: ['qh6', …] } 取 RESEARCH 里这几行；一页放三行，手机上放得下（不要和 { table: [亮牌…] }（一排亮着的牌）、{ compare: [一行行“常见麻将 / 字牌”] }（第一层第 3 课）混了）
  const researchHtml = (s) => '<table class="ttab"><thead><tr>' + RESEARCH_HEAD.map((h) => '<th scope="col">' + h + '</th>').join('') + '</tr></thead><tbody>' +
    s.research.map((id) => { const r = RESEARCH.find((x) => x.id === id); return '<tr><th scope="row">' + r.cells[0] + '</th>' + r.cells.slice(1).map((c) => '<td>' + c + '</td>').join('') + '</tr>'; }).join('') + '</tbody></table>';

  // ---- 一步的场景 ----
  function targetOf(step) { const f = step.scene.find((x) => x.fan && x.target); return f ? t1(f.target) : null; }
  function sceneHtml(step) {
    let top = '', bottom = '';
    (step.scene || []).forEach((s) => {
      if (s.modes) { top += modeCardsHtml(s); return; }
      if (s.research) { top += researchHtml(s); return; }
      if (s.rows) top += rowsHtml(s.rows);
      else if (s.groups) top += '<div class="tz tgs">' + s.groups.map((g) => grp(g.cards, g.hu != null ? KINDS[g.kind] + ' ' + g.hu + '胡' : KINDS[g.kind])).join('') + '</div>';
      else if (s.melds) top += '<div class="tz tgs">' + s.melds.map((g) => grp(g.cards, label(g), 'tm')).join('') + '</div>';
      else if (s.partial) top += '<div class="tz tgs">' + grp(s.partial, s.label) + '</div>';
      else if (s.table) top += tableHtml(s.table);
      else if (s.flow) top += flowHtml(s.flow);
      else if (s.win) top += winHtml(s.win);
      else if (s.center) top += centerHtml(s.center, s.deck);
      else if (s.acts) top += actsHtml();
      else if (s.pick) top += pickHtml(s.pick);
      else if (s.compare) top += cmpHtml(s.compare);
      else if (s.fan) {
        const stacks = stacksOf(s.fan), tg = s.target ? t1(s.target) : null;
        let hot = null;
        if (tg != null && (step.guide || S0.wrong >= 2 || S0.solved)) stacks.forEach((g, gi) => g.forEach((t, k) => { if (t === tg) hot = { g: gi, k: k }; }));
        if (step.type === 'tap' && step.confirm && U.phone) top += '<button class="tn pri tplay" data-tact="confirm"' + (S0.sel && !S0.solved ? '' : ' disabled') + '>' + (S0.sel ? '打出 ' + fmt('{c:' + cn(tg) + '}') : '先点一张牌') + '</button>';
        bottom = fan(stacks, { btn: step.type === 'tap', sel: S0.sel, hot: hot, shake: S0.shake });
      }
    });
    return '<div class="tsc' + (bottom ? ' hasfan' : '') + '">' + top + '</div>' + bottom;
  }
  const cn = (t) => (t < 10 ? SN[t] : BN[t - 10]);

  // ---- 三个画面：课程列表 / 一步 / 全部学完 ----
  const btn = (act, text, o) => '<button class="' + ((o && o.cls) || 'tb') + '" data-tact="' + act + '"' + ((o && o.i != null) ? ' data-i="' + o.i + '"' : '') + ((o && o.dis) ? ' disabled' : '') + '>' + text + '</button>';
  const lessonRow = (l, i, n) => '<button class="tlesson' + (mem.done[l.id] ? ' done' : '') + '" data-tact="lesson" data-i="' + i + '"><i class="tno">' + n + '</i><span class="ttl"><b>' + fmt(l.title) + '</b><small>' + fmt(l.blurb) + ' · ' + l.steps.length + ' 步</small></span><i class="tchk" aria-label="' + (mem.done[l.id] ? '已学完' : '') + '">' + (mem.done[l.id] ? '✓' : '') + '</i></button>';
  function listHtml() {
    // 分两段：第一层（后面跟还没做的占位）、第二层（有课才画）；每段的课从 1 起编号，data-i 是在 ALL 里的位置
    const body = sections().filter((sec) => sec.lessons.length).map((sec) => '<h2' + (sec.layer > 1 ? ' class="tl2"' : '') + '>' + sec.title + '</h2>' + (sec.hint ? '<p class="tsub">' + sec.hint + '</p>' : '') +
      sec.lessons.map((l, n) => lessonRow(l, ALL.indexOf(l), n + 1)).join('') +
      (sec.layer === 1 && COMING.length ? '<div class="tsoon" aria-label="还没做的课">' + COMING.map((c) => '<div>' + c + '<span>敬请期待</span></div>').join('') + '</div>' : '')).join('');
    return '<div class="tbar"><h1>新手教程</h1><div class="tfill"></div>' + btn('exit', '退出教程') + '</div>' +
      '<div class="tlist">' + body +
      '<p class="tfoot">随时可以退出，选好的玩法和“放炮”开关不会变。</p><p class="tfoot">教程讲的是这个游戏里设的规则，有些细节还没和各地的实际打法核对，以你们家的打法为准。</p></div>';
  }
  function doneHtml() {
    return '<div class="tbar"><h1>新手教程</h1><div class="tfill"></div></div><div class="tlist tdone"><h2>' + SN[LESSONS.length - 1] + '课都学完了</h2><p>回开局页，选一种玩法，点“开始”打一局吧。</p>' + btn('finish', '回开局页', { cls: 'tn pri' }) + btn('list', '再看看课程', { cls: 'tn' }) + '</div>';
  }
  function stepHtml() {
    const L = ALL[S0.li], step = cur(), last = S0.si === L.steps.length - 1;
    const interactive = step.type === 'tap' || step.type === 'press';
    const body = step.text.map((p) => '<p>' + fmt(p).replace(/\n/g, '<br>') + '</p>').join('');
    const bullets = step.type === 'recap' ? '<ul>' + step.text.filter((p) => p !== DISCLAIMER).map((p) => '<li>' + fmt(p) + '</li>').join('') + '</ul>' + (step.text.indexOf(DISCLAIMER) >= 0 ? '<p class="tnote">' + DISCLAIMER + '</p>' : '') : body;
    let fb = '';
    if (S0.msg) fb = '<p class="tfb ' + S0.kind + '" role="status">' + S0.msg + '</p>';
    else if (step.type === 'tap' && step.confirm && S0.sel) fb = '<p class="tfb" role="status">已选中，' + fmt('{op}') + '。</p>';
    const dots = L.steps.map((s, i) => '<i class="' + (i < S0.si ? 'p' : i === S0.si ? 'c' : '') + '"></i>').join('');
    const note = L.note ? '<p class="tnote tnh">' + L.note + '</p>' : '', foot = L.note && last ? '<p class="tnote tnf">' + L.note + '</p>' : '';      // 课的免责小字：每页页首，最后一页页尾再来一次
    return '<div class="tbar">' + btn('list', '课程') + '<div class="ttitle"><b>' + (layerOf(L) === 1 ? '第 ' + (S0.li + 1) + ' 课' : '第二层') + ' · ' + fmt(L.title) + '</b><span>' + (S0.si + 1) + ' / ' + L.steps.length + '<em class="tdots" aria-hidden="true">' + dots + '</em></span></div>' + btn('exit', '退出') + '</div>' + note +
      '<div class="tmain' + (note ? ' hasnote' : '') + '"><section class="tcard" aria-live="polite"><h2>' + fmt(step.title) + '</h2>' + bullets + fb + foot + '</section><div class="tscene">' + sceneHtml(step) + '</div></div>' +
      '<div class="tnav">' + btn('prev', '上一步', { dis: S0.si === 0 }) + btn('skip', '跳过本课') + btn('next', last ? '完成本课' : '下一步', { cls: 'tn pri', dis: interactive && !S0.solved }) + '</div>';
  }

  // ---- 画 ----
  function ensure() {
    if (el && el.isConnected) return el;
    el = document.createElement('div'); el.id = 'tut'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '新手教程');
    root().appendChild(el);
    el.addEventListener('click', onClick); el.addEventListener('pointerdown', onDown); el.addEventListener('pointerup', onUp);
    return el;
  }
  function keyOf(a) {
    if (!a || !el || !el.contains(a)) return null;
    const d = a.dataset;
    return d.tact ? '[data-tact="' + d.tact + '"]' + (d.i != null ? '[data-i="' + d.i + '"]' : '') + (d.v ? '[data-v="' + d.v + '"]' : '') : d.g != null ? '.fan [data-g="' + d.g + '"][data-k="' + d.k + '"]' : null;
  }
  function paint() {
    ensure();
    const a = document.activeElement, key = keyOf(a), want = S0.focus; S0.focus = null;
    el.className = 'tut' + (U.land ? ' ph ld' : U.phone ? ' ph' : '');
    const oldList = el.querySelector('.tlist:not(.tdone)'); if (oldList) listTop = oldList.scrollTop;
    if (stepAt && el.querySelector('.tcard')) stepTop = ['.tcard', '.tscene'].map((q) => el.querySelector(q).scrollTop);
    el.innerHTML = S0.screen === 'list' ? listHtml() : S0.screen === 'done' ? doneHtml() : stepHtml();
    const newList = el.querySelector('.tlist:not(.tdone)'); if (newList) newList.scrollTop = listTop;
    // 手机横屏：说明卡和场景各自能滚。同一步重画时停在原来的地方，点错、点对的那句话滚到看得见
    const at = S0.screen === 'step' ? S0.li + ':' + S0.si : '', fb = el.querySelector('.tfb');
    if (at && at === stepAt) ['.tcard', '.tscene'].forEach((q, i) => { el.querySelector(q).scrollTop = stepTop[i]; });
    if (U.land && fb) fb.scrollIntoView({ block: 'nearest' });
    stepAt = at;
    const pick = (q) => { const e = q && el.querySelector(q); return e && !e.disabled ? e : null; };
    const e = pick(want) || pick(key) || pick('[data-tact="next"]') || pick('.tlesson:not(.done)') || pick('.tlesson') || pick('.fan button') || pick('[data-tact="finish"]') || pick('[data-tact="press"]') || pick('.tb');
    if (e) e.focus({ preventScroll: true });
    if (e && newList && newList.contains(e)) { const lr = newList.getBoundingClientRect(), er = e.getBoundingClientRect(); if (er.top < lr.top || er.bottom > lr.bottom) e.scrollIntoView({ block: 'nearest' }); }      // 焦点在屏幕外的那一行时，滚到看得见
  }
  // 要点的牌在手牌里的位置（和 sceneHtml 里高亮的是同一张）
  function targetAt(step) {
    const f = step.scene.find((x) => x.fan && x.target), tg = f ? t1(f.target) : null; let at = null;
    if (f) stacksOf(f.fan).forEach((g, gi) => g.forEach((t, k) => { if (t === tg) at = { g: gi, k: k }; }));
    return at;
  }
  function resetStep() {
    S0.sel = null; S0.wrong = 0; S0.msg = ''; S0.kind = ''; S0.shake = null; S0.solved = !!S0.ok[S0.li + ':' + S0.si];
    if (S0.solved) {      // 回到已经做完的练习步：和刚做对时一样（“对了”的话、选中的牌、“打出 X”按钮）
      const step = cur(); S0.msg = fmt(step.ok || '对了！'); S0.kind = 'ok';
      if (step.confirm) S0.sel = targetAt(step);
    }
  }
  function go(li, si) { S0.li = li; S0.si = si; S0.screen = 'step'; resetStep(); paint(); }
  function solve() {
    const step = cur(); S0.solved = true; S0.ok[S0.li + ':' + S0.si] = true; S0.msg = fmt(step.ok || '对了！'); S0.kind = 'ok'; S0.focus = '[data-tact="next"]'; S0.shake = null; paint();
  }
  function wrong(msg, shake) {
    S0.wrong++; S0.msg = fmt(msg); S0.kind = 'bad'; S0.shake = shake || null; paint();
    if (shake) setTimeout(() => { if (S0.shake === shake) { S0.shake = null; const e = el && el.querySelector('.tshake'); if (e) e.classList.remove('tshake'); } }, 500);
  }
  function finishLesson() {
    const l = ALL[S0.li]; mem.done[l.id] = true; store.save();
    if (layerOf(l) === 1 && allDone()) { S0.finishedAll = true; S0.screen = 'done'; S0.focus = '[data-tact="finish"]'; paint(); } else { S0.screen = 'list'; paint(); }
  }
  function skipLesson() { const nx = ALL[S0.li + 1]; if (nx && layerOf(nx) === layerOf(ALL[S0.li])) go(S0.li + 1, 0); else { S0.screen = 'list'; paint(); } }      // 跳到同一层的下一课，没有了就回列表

  // ---- 点牌：和 ui.js 一样按实际触点坐标判定（手牌互相压叠，手机浏览器会把不准的点击吸附到旁边）----
  let down = null, swallowUntil = 0;
  const fanBtn = (x, y) => { const h = document.elementFromPoint(x, y); return h && h.closest ? h.closest('.fan button:not(:disabled)') : null; };
  function onDown(e) { e.stopPropagation(); const b = fanBtn(e.clientX, e.clientY); down = b ? { b: b, x: e.clientX, y: e.clientY } : null; }
  function onUp(e) {
    e.stopPropagation(); const d = down; down = null;
    if (!d || Math.abs(e.clientX - d.x) > 12 || Math.abs(e.clientY - d.y) > 12) return;
    swallowUntil = Date.now() + 500; tapTile(d.b);
  }
  function tapTile(b) {
    const step = cur(); if (step.type !== 'tap' || S0.solved) return;
    const g = +b.dataset.g, k = +b.dataset.k, t = +b.dataset.t, tg = targetOf(step);
    if (t === tg) {
      if (!step.confirm) return solve();
      if (S0.sel && S0.sel.g === g && S0.sel.k === k && !U.phone) return solve();
      S0.sel = { g: g, k: k }; S0.msg = ''; S0.kind = ''; S0.focus = '.fan [data-g="' + g + '"][data-k="' + k + '"]'; return paint();
    }
    wrong((step.wrong && step.wrong[cn(t)]) || step.hint || '不是这张，再看看。', { g: g, k: k });
  }

  function onClick(e) {
    e.stopPropagation();
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.closest('.fan')) { if (Date.now() < swallowUntil) return; return tapTile(b); }
    const a = b.dataset.tact, step = S0.screen === 'step' ? cur() : null;
    if (a === 'exit') return close();
    if (a === 'finish') return close();
    if (a === 'list') { S0.screen = 'list'; return paint(); }
    if (a === 'lesson') return go(+b.dataset.i, 0);
    if (a === 'prev') return go(S0.li, Math.max(0, S0.si - 1));
    if (a === 'skip') return skipLesson();
    if (a === 'next') { if (S0.si < ALL[S0.li].steps.length - 1) return go(S0.li, S0.si + 1); return finishLesson(); }
    if (a === 'confirm') { if (S0.sel) solve(); return; }
    if (a === 'press' && step && step.type === 'press' && !S0.solved) {
      const v = b.dataset.v;
      if (v === step.answer) return solve();
      return wrong(step.wrong[v] || '不是这个。', null);
    }
  }

  // ---- 打开和关闭 ----
  function open() {
    store.load(); mem.hint = true; store.save();
    S0.open = true; S0.screen = 'list'; S0.finishedAll = false; S0.ok = {}; listTop = 0;
    const st = stageEl(); st.inert = true; st.setAttribute('aria-hidden', 'true');
    paint();
  }
  function close() {
    if (el) { el.remove(); el = null; }
    S0.open = false;
    if (S0.finishedAll) S0.pulseUntil = Date.now() + 4500;
    const st = stageEl(); st.inert = false; st.removeAttribute('aria-hidden');
    render();
    const e = st.querySelector(S0.finishedAll ? '[data-act="start"]' : '[data-act="tutorial"]') || st.querySelector('[data-act="start"]');
    if (e) e.focus({ preventScroll: true });
    if (S0.finishedAll) setTimeout(() => { if (!S0.open && !U.started) render(); }, 4600);
  }

  // ---- 开局页：ui.js 画完开局页后调一次。加入口按钮、第一次打开的提示、学完后高亮“开始”----
  function decorate(st) {
    const start = st.querySelector('[data-act="start"]'), panel = st.querySelector('.panel');
    if (start && panel) {
      const row = start.parentElement; row.classList.add('tact');
      const label = allDone() ? '再看教程' : '新手教程', have = row.querySelector('[data-act="tutorial"]');      // 同一份 DOM 上再调一次：不再加第二个
      if (have) have.textContent = label; else row.insertAdjacentHTML('afterbegin', '<button class="tbtn" data-act="tutorial">' + label + '</button>');
      if (!mem.hint && !panel.querySelector('.thint')) panel.insertAdjacentHTML('afterbegin', '<div class="thint" role="note"><span>第一次玩？先看新手教程</span><button class="tb" data-act="tut-go">去看看</button><button class="tx" data-act="tut-x" aria-label="关闭提示">×</button></div>');
      if (Date.now() < S0.pulseUntil) start.classList.add('tpulse2');
    }
    if (S0.open) paint();     // 手机和电脑版面切换时，教学层跟着重画
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('button'); if (!b || (el && el.contains(b))) return;
    const a = b.dataset.act;
    if (a === 'tutorial' || a === 'tut-go') open();
    else if (a === 'tut-x') { mem.hint = true; store.save(); render(); }
    else if (a === 'start' && !mem.hint) { mem.hint = true; store.save(); }      // 直接点“开始”也算看过提示
  });
  document.addEventListener('keydown', (e) => {
    if (!S0.open) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'Tab' && el) {            // 焦点只在教学层里转
      const f = Array.from(el.querySelectorAll('button:not(:disabled)')); if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i < 0 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
    }
  });
  window.TUT = { decorate: decorate, open: open, close: close, state: () => ({ open: S0.open, screen: S0.screen, li: S0.li, si: S0.si, solved: S0.solved, wrong: S0.wrong, sel: S0.sel, done: Object.assign({}, mem.done), hint: mem.hint, pulse: Date.now() < S0.pulseUntil, finishedAll: S0.finishedAll }), lessons: ALL, reset: () => { mem.done = {}; mem.hint = false; store.save(); } };
})();
