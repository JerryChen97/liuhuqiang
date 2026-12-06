// 新手教程（v0.3 迭代 1）：开局页入口 + 全屏教学层（课程列表 → 一课 → 一步一步）。
// 不碰引擎，不开牌局：每一步是一张说明卡加一个用真牌渲染的小场景，部分步骤要点对的牌或按钮。
// 教学层放在 #wrap 里、和 #stage 并列（坐标系和牌桌一样：电脑 1280×800，手机竖屏 480×高），
// 不放进 #stage：ui.js 的 render() 会整个重画 #stage。ui.js 只在开局页画完后调一次 TUT.decorate()。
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
  // ledger：规则台账（SPM/RULES_LEDGER.md）的编号，台账不在仓库里，只作标注；ui：界面上能看到的做法；common：常见麻将的常识。
  // ---------------------------------------------------------------------------------------------
  const FACTS = {
    deck80: { text: '一副牌 80 张：一至十的小字、壹至拾的大字，各 4 张', readme: '一至十的小字、壹至拾的大字，各四张', engine: 'deck80', ledger: 'RL-01' },
    red: { text: '二、七、十和贰、柒、拾是红字，其余是黑字', engine: 'red', ui: '牌面颜色（engine.js 的 red）' },
    groups3: { text: '手牌要凑成三张一组的门子才能胡', engine: 'groups3', ledger: 'RL-02', ui: '开局页说明「胡息满 N 且全部成牌就能胡」' },
    seq: { text: '一句话：同一种字（都是小字或都是大字）、数字连着的三张', engine: 'seq', ledger: 'RL-03' },
    ershi: { text: '二七十（贰柒拾）也是一句话，且必须同是小字或同是大字', engine: 'ershi', ledger: 'RL-03' },
    jiao: { text: '绞牌：同一个数字、大小字混着的三张（两小一大或一小两大）', engine: 'jiao' },
    kan: { text: '三张一模一样的牌是坎，手里有三张一样的牌自动成坎', engine: 'kan', ledger: 'RL-03' },
    kanlock: { text: '坎不能打出，也不能拆开去吃别的牌', readme: '坎不能拆', engine: 'kanlock', ledger: 'RL-07' },
    goal: { text: '胡牌：牌全部成门子，且胡息达到起胡线', engine: 'goal', readme: '6 胡息起胡', ledger: 'RL-02' },
    win15: { text: '祁东胡牌时是 15 张（手里 14 张加最后一张）分成 5 个门子', engine: 'win15' },
    hutable: { text: '胡息：一二三、二七十 3，壹贰叁、贰柒拾 6，其余一句话和绞牌 0，坎 小字 3 大字 6', engine: 'hutable', ledger: 'RL-03' },
    minhu: { text: '起胡线：祁东 6 胡息，冷江 15 胡息（每人 20 张）', readme: '闲家 14 张、庄家 15 张，6 胡息起胡', engine: 'minhu', ledger: 'RL-02' },
    lj: { text: '冷江字牌：3 人，闲家 20 张、庄家 21 张，15 胡息起胡', readme: '3 人，闲家 20 张、庄家 21 张，15 胡息起胡', engine: 'minhu', ledger: 'RL-21' },
    lowhu: { text: '胡息不到起胡线就不能胡（引擎不会问胡）', engine: 'lowhu', ledger: 'RL-02' },
    hubar: { text: '左下角的胡息条是已经成型的牌（亮出来的牌和手里的坎）的胡息，白线是起胡线', engine: 'hubar', ui: 'ui.js draw() 的胡息条，标记在 50%' },
    pair: { text: '有提或跑时，胡牌还要多一对一样的牌当将', engine: 'pair' },
    deal: { text: '祁东每人 14 张，庄家 15 张；庄家多一张，先打出一张', readme: '闲家 14 张、庄家 15 张', engine: 'deal', ledger: 'RL-01' },
    autostack: { text: '手牌自动摆成一摞一摞的', readme: '手牌自动砌牌', ui: '手牌自动砌牌（ui.js stacksOf）' },
    flip: { text: '轮到谁，谁从牌墩翻一张牌放到桌上，翻出的牌不直接进手牌', engine: 'flip', ui: '开局页说明「翻出的牌不进手」' },
    claim: { text: '翻出或打出的牌，能胡的胡，能碰、能吃的拿走；没人要就落进打牌人的弃牌，轮到下一家翻牌', readme: '吃、碰、胡可选', engine: 'claim' },
    afterclaim: { text: '吃或碰之后，要从手里打出一张牌', engine: 'afterclaim' },
    uidiscard: { text: '打牌：点一张牌选中，再按「打出」（手机）或再点一次（电脑）；手机上也可以把牌往上划直接打出', readme: '点牌选中后按“打出”，或把牌往上划直接打出', ui: '开局页说明（ui.js startHtml）；上划打出是 ui.js 的 drag/endDrag，test/ui.js 的手机局里上划和点牌各打一半' },
    forced: { text: '偎、提、跑为强制动作（引擎不问玩家，自动进行），吃、碰、胡可选（引擎问，可以不要）', readme: '偎、提、跑为强制动作；吃、碰、胡可选', engine: 'forced', ledger: 'RL-04' },
    melds5: { text: '桌上亮出来的牌一共五种：吃、碰、偎、提、跑', engine: 'melds5', ui: 'ui.js 的 KIND 表（吃、碰、偎、提、跑）' },
    meldsum: { text: '亮出来的牌也有胡息，和手里凑成的门子的胡息加在一起算', engine: 'meldsum', ledger: 'RL-03' },
    cover: { text: '偎和提亮在桌上时只翻开一张，其余盖着', ui: 'ui.js meldHtml / meldT：偎 [盖 盖 翻开]、提 [盖 盖 盖 翻开]；test/ui-tutorial.js 在浏览器里对照真牌桌的画法' },
    peng: { text: '手里有一对一样的牌，别人翻出或打出同一张，可以碰：三张亮在桌上；碰是可选的', readme: '吃、碰、胡可选', engine: 'peng', ledger: 'RL-04' },
    chi: { text: '手里两张加桌上那张，凑成一句话、二七十或绞牌，可以吃：三张亮在桌上；吃是可选的', readme: '吃、碰、胡可选', engine: 'chi', ledger: 'RL-04' },
    chiwho: { text: '翻出的牌，翻牌人自己和他的下家能吃；别人打出的牌，只有下家能吃', engine: 'chiwho' },
    wei: { text: '自己翻出的牌，手里正好有一对一样的：必须偎，三张亮在桌上，不能把这一对拆开去凑别的门子', readme: '自己翻出的牌和手里一对相同时必须偎，不能拆开用来胡', engine: 'wei', ledger: 'RL-11' },
    ti: { text: '四张一样的牌是提：手里三张加自己翻出的第四张，或桌上已经偎着的牌自己又翻出第四张', engine: 'ti', ledger: 'RL-04' },
    pao: { text: '别人翻出或打出的牌，正好是你桌上偎的第四张，或你手里三张的第四张：跑，四张亮在桌上', engine: 'pao', ledger: 'RL-04' },
    paopeng: { text: '碰过的牌，只有从牌墩翻出的第四张才能跑，别人打出的不行', readme: '碰过的牌只能跑翻出来的第四张', engine: 'paopeng' },
    meldhu: { text: '胡息：碰 小字 1、大字 3；偎 3、6；跑 6、9；提 9、12；吃按它成的门子算', engine: 'meldhu', ledger: 'RL-03' },
    doors: { text: '成牌有两处：手里凑成的门子（三张一组），和桌上亮出来的牌（吃、碰、偎、提、跑）；两处的胡息加在一起算', engine: 'meldsum', ledger: 'RL-03' },
    xiajia: { text: '下家：按顺序下一个轮到的人（牌桌上在右手边）', readme: '右（下家）', engine: 'flip' },
    anyone: { text: '胡和碰不限座位：别人翻出或打出的牌，谁手里的牌够，谁就可以胡、可以碰', engine: 'anyone', ledger: 'RL-04' },
    afterclaim2: { text: '吃或碰之后，那个人打一张牌，没人要就落进他的弃牌，之后从他的下家翻牌（不是原来的轮次）', engine: 'afterclaim2' },
    dealer: { text: '庄家：谁胡了，下一局谁坐庄；黄牌（没人胡）不换庄', readme: '谁胡谁坐庄，黄牌不换庄', engine: 'dealer', ledger: 'RL-01' },
    deckdef: { text: '牌墩：发完牌剩下、还没翻的牌，翻牌从牌墩拿，每次一张', engine: 'deckdef', ui: 'ui.js 顶栏和牌桌中间的“牌墩”张数' },
    discarddef: { text: '弃牌：没人要的牌，放在翻牌人或打牌人自己面前', engine: 'discarddef', ui: 'ui.js 每家的弃牌区' },
    fangpao: { text: '放炮：别人打出的牌被胡；开局页的“放炮”开关关掉后，只能胡牌墩翻出的牌', readme: '关掉放炮开关后只能胡牌墩翻出的牌', engine: 'fangpao', ledger: 'RL-02', ui: 'ui.js 开局页的“放炮”开关' },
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
  // 台账里不是“已裁定”的规则，课的小结最后一段要写这一句（test/tutorial.js 里也写死了一份）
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
          text: ['牌分小字和大字：小字 一 到 十，大字 壹 到 拾，共 20 种，每种 4 张，一共 80 张。', '二、七、十 和 贰、柒、拾 是红字，其余是黑字。'],
          scene: [{ rows: [{ label: '小字', tiles: '一二三四五六七八九十' }, { label: '大字', tiles: '壹贰叁肆伍陆柒捌玖拾' }] }] },
        { type: 'say', title: '三张一组，叫门子', facts: ['groups3', 'doors'],
          text: ['手里的牌要一组一组凑起来，每组三张，这样的一组叫门子。', '手里凑成的门子有三种：一句话、绞牌、坎。'],
          scene: [{ groups: [{ cards: '三四五', kind: 'seq' }, { cards: '三三叁', kind: 'jiao' }, { cards: '五五五', kind: 'kan' }] }] },
        { type: 'look', title: '一句话', facts: ['seq', 'ershi'],
          text: ['同一种字（都是小字，或都是大字）、数字连着的三张，是一句话。', '二七十（大字是 贰柒拾）也是一句话，虽然数字不连着。'],
          scene: [{ groups: [{ cards: '三四五', kind: 'seq' }, { cards: '陆柒捌', kind: 'seq' }, { cards: '二七十', kind: 'seq' }, { cards: '贰柒拾', kind: 'seq' }] }] },
        { type: 'look', title: '绞牌', facts: ['jiao'],
          text: ['同一个数字，大字小字混在一起的三张，是绞牌：两张小字加一张大字，或一张小字加两张大字。'],
          scene: [{ groups: [{ cards: '三三叁', kind: 'jiao' }, { cards: '三叁叁', kind: 'jiao' }, { cards: '九九玖', kind: 'jiao' }] }] },
        { type: 'look', title: '坎', facts: ['kan', 'kanlock'],
          text: ['三张一模一样的牌是坎。手里有三张一样的牌就自动成坎，不能打出去，也不能拆开去凑别的门子。'],
          scene: [{ groups: [{ cards: '五五五', kind: 'kan' }, { cards: '伍伍伍', kind: 'kan' }] }] },
        { type: 'tap', title: '考考你', facts: ['seq', 'ershi'],
          text: ['手里有 柒 和 拾（都是大字）。点出能和它们凑成一句话的那张牌。'],
          scene: [{ partial: '柒拾', label: '手里有' }, { fan: '叁|二|贰|捌', target: '贰' }],
          wrong: { 二: '二 是小字，柒、拾 是大字，一句话要同一种字。', 叁: '叁 和 柒、拾 不连着，也不是二七十。', 捌: '柒捌 是连着的，可是 拾 接不上（要 玖）。想想 二七十。' },
          hint: '再想想：柒 和 拾 是大字，数字隔着，要凑成“二七十”。',
          ok: '对！贰柒拾 是大字的二七十，是一句话。' },
        { type: 'recap', title: '这一课学了什么', facts: ['deck80', 'groups3', 'doors', 'seq', 'ershi', 'jiao', 'kan'],
          text: ['80 张牌，大字小字各 10 种，每种 4 张。', '手里凑成的门子是三张一组：一句话（连号，或二七十）、绞牌（同数字大小字混着）、坎（三张一样）。', '下一课：怎样才算胡牌。', DISCLAIMER] }
      ]
    },
    {
      id: 'goal', title: '目标：胡息和起胡', blurb: '怎样才算赢',
      steps: [
        { type: 'look', title: '目标：胡牌', facts: ['goal', 'win15', 'lowhu'],
          text: ['把手里的牌全部凑成门子，并且胡息够起胡线（胡牌至少要有的胡息数），就能胡牌。', '这手牌就胡了：{deal1:qidong} 张牌分成 5 个门子，每个门子下面的数字是它的胡息，加起来 {hu:D} 胡息。'],
          scene: [{ win: 'D' }] },
        { type: 'look', title: '门子的胡息', facts: ['hutable', 'doors'],
          text: ['每种门子有自己的胡息：大字比小字多。没写数字的是 0 胡息。碰、偎、提、跑也有胡息（它们是桌上亮出来的牌，第 {lesson:melds} 课讲）。'],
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
          text: ['你手里 {deal:qidong} 张牌，四个门子已经成型，剩下的 一二 在等一张 三。轮到翻牌，翻出了 三。点对的按钮。', '胡是胡牌，过是不要这张牌，碰和吃第 {lesson:melds} 课讲。'],
          scene: [{ center: '三' }, { acts: true }, { fan: '一二|二七十|三四五|六七八|九九玖', still: true }],
          answer: 'hu',
          wrong: {
            chi: '吃只是把 三 凑成一句话，可是这张牌能让你直接胡牌，别吃。',
            peng: '你手里只有一张 三，碰不了。再看看哪个按钮能让你赢。',
            pass: '过 是放弃这张牌。这张牌能胡，别放过。'
          },
          ok: '对！全部成了门子，胡息 {hu:A}，够起胡线 {minHu:qidong}，按“胡”。' },
        { type: 'recap', title: '这一课学了什么', facts: ['goal', 'minhu', 'hutable', 'pair'],
          text: ['胡牌：牌全部成门子，胡息够起胡线。', '胡息看每个门子：一二三、二七十小字 3，壹贰叁、贰柒拾大字 6，坎小字 3 大字 6，其余一句话和绞牌 0。', '有提或跑的时候，还要多一对一样的牌当将，学到提和跑再讲。', DISCLAIMER] }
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
          text: ['你刚碰了一组，要从手里打出一张牌。三四五、六七八、九九玖 已经成了门子，壹贰 在等 叁，只有 拾 是落单的。点 拾，选中它，{op}。', '真牌局里，手机上也可以把牌往上划直接打出。'],
          scene: [{ melds: [{ cards: '柒柒柒', kind: 'peng', hu: 3 }] }, { fan: '三四五|六七八|九九玖|壹贰|拾', target: '拾' }],
          wrong: {},
          hint: '先点高亮的那张 拾。',
          ok: '打出去了！没人要它，就落进你的弃牌。' },
        { type: 'look', title: '和麻将比：牌和手牌', facts: ['mjsuits', 'deck80', 'mj13', 'deal'],
          text: ['字牌和常见麻将不一样的地方，先看这两点。'],
          scene: [{ compare: [
            { h: '牌', mj: '万、条、筒三种花色，常见的还有风、箭牌。', zp: '只有大字和小字，一到十，共 80 张。' },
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
          text: ['别人翻出了 五，你手里有一对 五，想把它碰走。点对的按钮。'],
          scene: [{ center: '五' }, { acts: true }, { fan: '五五|一二|二十|八九|壹贰|叁肆|柒拾', still: true }],
          answer: 'peng',
          wrong: {
            chi: '吃是拿手里的牌和这张凑成一句话（或二七十、绞牌）。你手里是一对 五，要碰。',
            hu: '手里的牌还没有凑成，这张牌不能胡。想把它碰走，再看看。',
            pass: '过是不要这张牌。你想碰走它，不要过。'
          },
          ok: '对！手里的一对加上这张，三张亮在桌上，按“碰”。' },
        { type: 'look', title: '吃：两张加一张', facts: ['chi', 'chiwho'],
          text: ['手里两张牌，加上桌上这张，凑成一句话（或二七十、绞牌），就可以吃：三张亮在桌上。吃也是可选的。', '翻出的牌，翻牌人自己和他的下家能吃；别人打出的牌，只有下家能吃。'],
          scene: [{ flow: [{ cards: '四五', cap: '手里' }, '＋', { cards: '三', cap: '翻出' }, '→', { meld: { kind: 'chi', cards: '三四五', hu: 0 } }] }, { table: [{ kind: 'chi', cards: '二七十', hu: 3 }, { kind: 'chi', cards: '三三叁', hu: 0 }] }] },
        { type: 'press', title: '这张牌，吃吗？', facts: ['chi'],
          text: ['上家（排在你前面的一位）翻出了 三，你手里有 四五，想用它们凑成一句话。点对的按钮。'],
          scene: [{ center: '三' }, { acts: true }, { fan: '四五|九十|壹贰|肆陆|柒拾|捌玖|六八', still: true }],
          answer: 'chi',
          wrong: {
            peng: '碰要手里有一对一样的牌，你手里没有一对 三，碰不了。想凑成一句话，再看看。',
            hu: '手里的牌还没有凑成，这张牌不能胡。想把它吃走，再看看。',
            pass: '过是不要这张牌。你想吃它，不要过。'
          },
          ok: '对！四五 加上 三，是一句话 三四五，按“吃”。' },
        { type: 'look', title: '偎：自己翻出的一对', facts: ['wei', 'forced'],
          text: ['自己翻出的牌，手里正好有一对一样的，必须偎：三张亮在桌上，自动进行，不用按按钮。', '偎是强制的，不能把这一对拆开去凑别的门子。'],
          scene: [{ flow: [{ cards: '七七', cap: '手里' }, '＋', { cards: '七', cap: '自己翻出' }, '→', { meld: { kind: 'wei', cards: '七七七' } }] }] },
        { type: 'look', title: '提：四张一样', facts: ['ti', 'forced'],
          text: ['四张一样的牌是提：手里有三张，自己再翻出第四张；或者桌上已经偎着的，自己又翻出第四张。', '提也是强制的，自动进行。'],
          scene: [{ flow: [{ cards: '九九九', cap: '手里' }, '＋', { cards: '九', cap: '自己翻出' }, '→', { meld: { kind: 'ti', cards: '九九九九' } }] }] },
        { type: 'look', title: '跑：别人翻出第四张', facts: ['pao', 'paopeng', 'forced'],
          text: ['别人翻出的牌，是你桌上偎或碰的第四张，或是你手里三张的第四张，你就跑：四张亮在桌上，自动进行。', '别人打出的牌也能跑，只有碰过的牌不行：碰过的牌，只有从牌墩翻出的第四张才能跑。'],
          scene: [{ flow: [{ meld: { kind: 'wei', cards: '三三三' } }, '＋', { cards: '三', cap: '别人翻出' }, '→', { meld: { kind: 'pao', cards: '三三三三' } }] }] },
        { type: 'look', title: '亮出来的牌，几胡', facts: ['meldhu', 'hutable', 'pair'],
          text: ['碰：小字 {mh:pengS}，大字 {mh:pengB}；偎：{mh:weiS}，{mh:weiB}；跑：{mh:paoS}，{mh:paoB}；提：{mh:tiS}，{mh:tiB}。吃按它成的门子算：一二三、二七十 3，壹贰叁、贰柒拾 6，其余 0。', '有提或跑时，胡牌还要多一对一样的牌当将。'],
          scene: [{ table: [{ kind: 'peng', cards: '三三三' }, { kind: 'wei', cards: '四四四' }, { kind: 'pao', cards: '五五五五' }, { kind: 'ti', cards: '六六六六' }] }, { table: [{ kind: 'peng', cards: '叁叁叁' }, { kind: 'wei', cards: '肆肆肆' }, { kind: 'pao', cards: '伍伍伍伍' }, { kind: 'ti', cards: '陆陆陆陆' }] }] },
        { type: 'recap', title: '这一课学了什么', facts: ['melds5', 'meldsum', 'forced', 'peng', 'chi', 'wei', 'ti', 'pao', 'meldhu'],
          text: ['亮出来的牌有五种：吃、碰、偎、提、跑，胡息和手里的牌加在一起算。', '偎、提、跑是强制的，自动进行；吃、碰、胡可选，不想要就按“过”。', '碰：一对加别人的一张。吃：两张加一张凑门子。偎：自己翻出，手里有一对。提、跑：四张一样。', DISCLAIMER] }
      ]
    }
  ];
  // 课程列表里还没做的条目（只是占位，不能点）
  const COMING = ['优先级和强制动作', '容易踩的坑：臭牌、比牌、过胡', '第二层：各地规则的差异'];

  // 文字里的 {…}：换成引擎里的值
  function fmt(s) {
    return s.replace(/\{([A-Za-z0-9]+)(?::([A-Za-z]+))?\}/g, (m, k, a) => {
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

  if (NODE) { module.exports = { LESSONS, COMING, FACTS, WINS, tiles, stacksOf, plOf, winOf, fmt, t1, meldOf }; return; }

  // =============================================================================================
  // 以下只在浏览器里。依赖 ui.js 的 S、T、groupsHtml、U、render 和 engine.js 的 checkHu。
  // =============================================================================================
  const KEY = 'hnzp.tutorial.v1';
  const mem = { done: {}, hint: false };          // localStorage 不可用时的内存备份
  const store = {
    load() { try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && typeof o === 'object') { Object.assign(mem.done, o.done || {}); mem.hint = mem.hint || !!o.hint; } } catch (e) { /* 当作没看过 */ } },
    save() { try { localStorage.setItem(KEY, JSON.stringify({ done: mem.done, hint: mem.hint })); } catch (e) { /* 不可用就只在本次页面里记着 */ } }
  };
  store.load();
  const S0 = { open: false, screen: 'list', li: 0, si: 0, sel: null, wrong: 0, solved: false, msg: '', kind: '', shake: null, focus: null, ok: {}, finishedAll: false, pulseUntil: 0, from: null };
  const KINDS = { seq: '一句话', jiao: '绞牌', kan: '坎', peng: '碰', chi: '吃', wei: '偎', ti: '提', pao: '跑' };
  const allDone = () => LESSONS.every((l) => mem.done[l.id]);
  const cur = () => LESSONS[S0.li].steps[S0.si];
  const root = () => document.getElementById('wrap');
  const stageEl = () => document.getElementById('stage');
  let el = null;

  // ---- 牌的画法：电脑 S，手机 T（都是 ui.js 的）----
  const tile = (t, cls, style) => (U.phone ? T(t, cls, style) : S(t, { cls: cls, style: style }));
  const grp = (cards, label, cls) => {
    const ts = typeof cards === 'string' ? tiles(cards) : cards;
    return '<div class="tg' + (cls ? ' ' + cls : '') + '">' + (U.phone ? '<div class="mt col">' + ts.map((t) => T(t)).join('') + '</div>' : '<div class="md">' + ts.map((t) => S(t)).join('') + '</div>') + (label ? '<div class="tcap">' + label + '</div>' : '') + '</div>';
  };
  const label = (g) => KINDS[g.kind] + (g.hu ? ' ' + g.hu + ' 胡' : '');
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

  // ---- 一步的场景 ----
  function targetOf(step) { const f = step.scene.find((x) => x.fan && x.target); return f ? t1(f.target) : null; }
  function sceneHtml(step) {
    let top = '', bottom = '';
    (step.scene || []).forEach((s) => {
      if (s.rows) top += rowsHtml(s.rows);
      else if (s.groups) top += '<div class="tz tgs">' + s.groups.map((g) => grp(g.cards, g.hu != null ? KINDS[g.kind] + (g.hu ? ' ' + g.hu : '') : KINDS[g.kind])).join('') + '</div>';
      else if (s.melds) top += '<div class="tz tgs">' + s.melds.map((g) => grp(g.cards, label(g), 'tm')).join('') + '</div>';
      else if (s.partial) top += '<div class="tz tgs">' + grp(s.partial, s.label) + '</div>';
      else if (s.table) top += tableHtml(s.table);
      else if (s.flow) top += flowHtml(s.flow);
      else if (s.win) top += winHtml(s.win);
      else if (s.center) top += centerHtml(s.center, s.deck);
      else if (s.acts) top += actsHtml();
      else if (s.compare) top += cmpHtml(s.compare);
      else if (s.fan) {
        const stacks = stacksOf(s.fan), tg = s.target ? t1(s.target) : null;
        let hot = null;
        if (tg != null && (step.guide || S0.wrong >= 2 || S0.solved)) stacks.forEach((g, gi) => g.forEach((t, k) => { if (t === tg) hot = { g: gi, k: k }; }));
        if (step.type === 'tap' && step.confirm && U.phone) top += '<button class="tn pri tplay" data-tact="confirm"' + (S0.sel && !S0.solved ? '' : ' disabled') + '>' + (S0.sel ? '打出 ' + cn(tg) : '先点一张牌') + '</button>';
        bottom = fan(stacks, { btn: step.type === 'tap', sel: S0.sel, hot: hot, shake: S0.shake });
      }
    });
    return '<div class="tsc' + (bottom ? ' hasfan' : '') + '">' + top + '</div>' + bottom;
  }
  const cn = (t) => (t < 10 ? SN[t] : BN[t - 10]);

  // ---- 三个画面：课程列表 / 一步 / 全部学完 ----
  const btn = (act, text, o) => '<button class="' + ((o && o.cls) || 'tb') + '" data-tact="' + act + '"' + ((o && o.i != null) ? ' data-i="' + o.i + '"' : '') + ((o && o.dis) ? ' disabled' : '') + '>' + text + '</button>';
  function listHtml() {
    const rows = LESSONS.map((l, i) => '<button class="tlesson' + (mem.done[l.id] ? ' done' : '') + '" data-tact="lesson" data-i="' + i + '"><i class="tno">' + (i + 1) + '</i><span class="ttl"><b>' + l.title + '</b><small>' + l.blurb + ' · ' + l.steps.length + ' 步</small></span><i class="tchk" aria-label="' + (mem.done[l.id] ? '已学完' : '') + '">' + (mem.done[l.id] ? '✓' : '') + '</i></button>').join('');
    return '<div class="tbar"><h1>新手教程</h1><div class="tfill"></div>' + btn('exit', '退出教程') + '</div>' +
      '<div class="tlist"><h2>第一层 · 字牌的基本规则</h2>' + rows + '<div class="tsoon" aria-label="还没做的课">' + COMING.map((c) => '<div>' + c + '<span>敬请期待</span></div>').join('') + '</div>' +
      '<p class="tfoot">随时可以退出，选好的玩法和“放炮”开关不会变。</p><p class="tfoot">教程讲的是这个游戏里设的规则，有些细节还没和各地的实际打法核对，以你们家的打法为准。</p></div>';
  }
  function doneHtml() {
    return '<div class="tbar"><h1>新手教程</h1><div class="tfill"></div></div><div class="tlist tdone"><h2>' + SN[LESSONS.length - 1] + '课都学完了</h2><p>回开局页，选一种玩法，点“开始”打一局吧。</p>' + btn('finish', '回开局页', { cls: 'tn pri' }) + btn('list', '再看看课程', { cls: 'tn' }) + '</div>';
  }
  function stepHtml() {
    const L = LESSONS[S0.li], step = cur(), last = S0.si === L.steps.length - 1;
    const interactive = step.type === 'tap' || step.type === 'press';
    const body = step.text.map((p) => '<p>' + fmt(p).replace(/\n/g, '<br>') + '</p>').join('');
    const bullets = step.type === 'recap' ? '<ul>' + step.text.filter((p) => p !== DISCLAIMER).map((p) => '<li>' + fmt(p) + '</li>').join('') + '</ul>' + (step.text.indexOf(DISCLAIMER) >= 0 ? '<p class="tnote">' + DISCLAIMER + '</p>' : '') : body;
    let fb = '';
    if (S0.msg) fb = '<p class="tfb ' + S0.kind + '" role="status">' + S0.msg + '</p>';
    else if (step.type === 'tap' && step.confirm && S0.sel) fb = '<p class="tfb" role="status">已选中，' + fmt('{op}') + '。</p>';
    const dots = L.steps.map((s, i) => '<i class="' + (i < S0.si ? 'p' : i === S0.si ? 'c' : '') + '"></i>').join('');
    return '<div class="tbar">' + btn('list', '课程') + '<div class="ttitle"><b>第 ' + (S0.li + 1) + ' 课 · ' + L.title + '</b><span>' + (S0.si + 1) + ' / ' + L.steps.length + '<em class="tdots" aria-hidden="true">' + dots + '</em></span></div>' + btn('exit', '退出') + '</div>' +
      '<div class="tmain"><section class="tcard" aria-live="polite"><h2>' + step.title + '</h2>' + bullets + fb + '</section><div class="tscene">' + sceneHtml(step) + '</div></div>' +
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
    el.className = 'tut' + (U.phone ? ' ph' : '');
    el.innerHTML = S0.screen === 'list' ? listHtml() : S0.screen === 'done' ? doneHtml() : stepHtml();
    const pick = (q) => { const e = q && el.querySelector(q); return e && !e.disabled ? e : null; };
    const e = pick(want) || pick(key) || pick('[data-tact="next"]') || pick('.tlesson:not(.done)') || pick('.tlesson') || pick('.fan button') || pick('[data-tact="finish"]') || pick('[data-tact="press"]') || pick('.tb');
    if (e) e.focus({ preventScroll: true });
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
    S0.wrong++; S0.msg = msg; S0.kind = 'bad'; S0.shake = shake || null; paint();
    if (shake) setTimeout(() => { if (S0.shake === shake) { S0.shake = null; const e = el && el.querySelector('.tshake'); if (e) e.classList.remove('tshake'); } }, 500);
  }
  function finishLesson() {
    mem.done[LESSONS[S0.li].id] = true; store.save();
    if (allDone()) { S0.finishedAll = true; S0.screen = 'done'; S0.focus = '[data-tact="finish"]'; paint(); } else { S0.screen = 'list'; paint(); }
  }
  function skipLesson() { if (S0.li < LESSONS.length - 1) go(S0.li + 1, 0); else { S0.screen = 'list'; paint(); } }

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
    if (a === 'next') { if (S0.si < LESSONS[S0.li].steps.length - 1) return go(S0.li, S0.si + 1); return finishLesson(); }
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
    S0.open = true; S0.screen = 'list'; S0.finishedAll = false; S0.ok = {};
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
  window.TUT = { decorate: decorate, open: open, close: close, state: () => ({ open: S0.open, screen: S0.screen, li: S0.li, si: S0.si, solved: S0.solved, wrong: S0.wrong, sel: S0.sel, done: Object.assign({}, mem.done), hint: mem.hint, pulse: Date.now() < S0.pulseUntil, finishedAll: S0.finishedAll }), lessons: LESSONS, reset: () => { mem.done = {}; mem.hint = false; store.save(); } };
})();
