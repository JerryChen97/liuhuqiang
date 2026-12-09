let NAMES = ['你', '老周', '满姐', '阿祁'], ROLE = ['', '下家', '对家', '上家'], AVA = ['我', '周', '满', '祁'];
// With three players there is no 对家: the seats are 你 / 下家 (player 1, on the right) / 上家 (player 2, on the left).
function setSeats(n) {
  if (n === 3) { NAMES = ['你', '老周', '阿祁']; ROLE = ['', '下家', '上家']; AVA = ['我', '周', '祁']; }
  else { NAMES = ['你', '老周', '满姐', '阿祁']; ROLE = ['', '下家', '对家', '上家']; AVA = ['我', '周', '满', '祁']; }
}
const KIND = { ti: '提', pao: '跑', wei: '偎', peng: '碰', chi: '吃', kan: '坎', seq: '一句话', jiao: '绞牌', pair: '将', loose: '散牌' };
// pick / fang: the rule set chosen on the start page and whether a discard may be won on (放炮)
// match: the settlement of a finished 放炮罚 match, shown with the result of the hand that ended it
const U = { msg: '', pending: null, sel: null, result: null, match: null, chooser: false, started: false, fast: false, pick: 'qidong', fang: true, menuArm: 0, lizhi: null, lzNote: 0, lzWhy: '' };
// The start page's five switches: 放炮 (fang), 放炮必胡 (must), 打明跑 (ming), 跑牌自动进行 (pao: whether a 跑 happens by itself), 一炮多响 (multi: a discard that several
// players can win on is won by all of them). Each starts at the value the chosen rule set has in MODES, and choosing a rule set puts all five back to that rule set's values.
const swOf = (id) => ({ fang: !!MODES[id].huDiscard, must: !!MODES[id].mustHuDiscard, ming: !!MODES[id].mingPao, pao: !!MODES[id].paoAuto, multi: !!MODES[id].multiHu });
Object.assign(U, swOf(U.pick));
let G;
// How long a computer's move stays on the table before the next one. The waits in io.event are written for 快 (800 ms after a flip, a discard or a meld, 450 ms after a card nobody
// wanted drops); 中 waits 1.6 times and 慢 2.5 times as long. 中 is the default: players said 快, which was the only speed, is too fast to see who played and took what.
// The choice is made on the start page or with the 速度 chip on the table, and is remembered in localStorage (not available: only for this page; anything else stored there: 中).
// ?speed=slow, mid or fast in the address opens the page on that speed whatever is stored, and stores nothing (anything else there is ignored). The browser tests open the page
// with ?speed=fast, so that they run on the waits they were timed on.
// U.fast is what it always was, a third of the 快 waits whatever the choice (the chip calls it 最快); it is not remembered.
const SPEEDS = { slow: 2.5, mid: 1.6, fast: 1 }, SPEED_NAME = { slow: '慢', mid: '中', fast: '快' }, SPEED_KEY = 'hnzp.speed.v1', SPEED_DEFAULT = 'mid';
const speedOf = (raw) => (typeof raw === 'string' && Object.prototype.hasOwnProperty.call(SPEEDS, raw) ? raw : SPEED_DEFAULT);
U.speed = (() => {
  let asked = null; try { asked = new URLSearchParams(location.search).get('speed'); } catch (e) { /* 当作地址里没写 */ }
  if (asked != null && speedOf(asked) === asked) return asked;
  let raw = null; try { raw = localStorage.getItem(SPEED_KEY); } catch (e) { /* 当作没选过 */ } return speedOf(raw);
})();
function setSpeed(s) { U.speed = speedOf(s); try { localStorage.setItem(SPEED_KEY, U.speed); } catch (e) { /* 不可用就只在本次页面里记着 */ } }
const speedLabel = () => (U.fast ? '最快' : SPEED_NAME[U.speed]);
const sleep = (ms) => new Promise((r) => setTimeout(r, U.fast ? ms / 3 : ms * SPEEDS[U.speed]));
// ---- 自动理牌: on (the default) the hand is laid out by stacksOf, as it always was. Off, the player decides which card lies in which stack ----
// The choice is made on the start page (the 自动理牌 switch under the speed row) or with the 理牌 chip on the table, and is remembered in localStorage like the speed
// (not available: only for this page; anything else stored there: on). Nothing in engine.js knows about it: the hand there is counts per card, the stacks are only here.
// Off: U.lay is the layout (a list of stacks, left to right, each 1 to 4 cards: stacks.js). It starts as what stacksOf gives, on every deal and whenever the switch is turned off;
// 整理一下 makes it that again. Cards that leave the hand leave their stacks and nothing else moves (laySync). The layout is not stored. It is drawn exactly like the automatic one
// (stacks, fanned out from one pivot); a stack that is one legal meld has a small note above its first card (stackMeld: 坎 3, 一句话 0, 对 ...), which changes no rule.
// Moving a card: drag it onto another stack or between two stacks: where the finger lets go decides (arrFate), and the card shows it while it is dragged (a gold ring or bar where it
// would land; 打出 on the card once it is past the upper edge of the fan, which plays it: the old swipe, only longer); anywhere else it goes back and nothing is played;
// or tap / click it (U.mv, the card held: it is lifted like a selected card) and press ◀ ▶; or focus it and press the left / right arrow key. Tapping also selects the card
// for 打出 as before when it can be played, and a second click on the desktop still plays it.
const ARR_KEY = 'hnzp.arrange.v1';
U.auto = (() => { let raw = null; try { raw = localStorage.getItem(ARR_KEY); } catch (e) { /* 当作没选过 */ } return raw !== 'manual'; })();
U.lay = null; U.mv = null; U.gone = null; U.arrNote = '';
function setAuto(on) { U.auto = !!on; arrReset(); try { localStorage.setItem(ARR_KEY, U.auto ? 'auto' : 'manual'); } catch (e) { /* 不可用就只在本次页面里记着 */ } }
// back to what stacksOf gives (the next draw builds it); a card selected for 打出 stays selected, at its new place
function arrReset() {
  U.lay = null; U.mv = null; U.gone = null; U.arrNote = '';
  if (U.sel && G) { const t = U.sel.t; U.sel = null; if (!U.auto) layNow(); (U.auto ? stacksOf(G.players[0].hand) : U.lay).some((g, gi) => g.some((x, k) => x === t && (U.sel = { g: gi, k, t }))); if (!U.auto && U.sel) U.mv = { g: U.sel.g, k: U.sel.k }; }
}
function layNow() {
  const hand = G.players[0].hand;
  if (!U.lay) { U.lay = stacksOf(hand); U.mv = null; }
  else { const r = laySync(U.lay, hand, U.gone); if (r.changed) { U.lay = r.lay; U.mv = null; } }
  U.gone = null;
  return U.lay;
}
const fanStep = (n) => (n > 1 ? Math.min(9.5, 58 / (n - 1)) : 0);
// the chip of the top bar. The phone's bar is full: the chip is shorter there (自动理牌 / 手动理牌)
const arrChip = (h) => ('<button class="chip" data-act="autoarr" role="switch" aria-checked="' + U.auto + '" aria-label="自动理牌：' + (U.auto ? '开，点一下改成自己理牌' : '关，点一下改回自动') + '" style="border:0;cursor:pointer;height:' + h + 'px">' + (U.phone ? (U.auto ? '自动理牌' : '手动理牌') : '理牌：' + (U.auto ? '自动' : '手动')) + '</button>');
const ARR_ERR = { full: '这一摞已经有 4 张了', end: '这一边没有地方可放了' };
const arrErr = (err) => (err === 'cap' ? '已经有 ' + U.lay.length + ' 摞，不能再新开一摞' : ARR_ERR[err] || '');
const arrNote = () => (!U.auto && U.arrNote ? '<br><span class="mut arn" style="font-size:12px">' + U.arrNote + '</span>' : '');
// the buttons of 手动理牌: 整理一下, and ◀ ▶ which move the held card one place. Desktop: a row left of the foot of the fan. Phone: in the two corners beside the fan, above the bottom bar.
function arrBar() {
  if (U.auto) return '';
  const mv = U.mv ? '' : ' disabled', b = (act, label, txt, dis) => '<button class="chip" data-act="' + act + '" aria-label="' + label + '"' + dis + '>' + txt + '</button>';
  const tidy = b('tidy', '整理一下：按自动理牌的摆法重新摆一次', '整理一下', ''), l = b('arr-l', '把选中的牌往左挪一步', '◀', mv), r = b('arr-r', '把选中的牌往右挪一步', '▶', mv);
  return U.phone ? '<div class="arb" style="left:4px;bottom:114px">' + tidy + l + '</div><div class="arb" style="right:4px;bottom:114px">' + r + '</div>'
    : '<div class="arb" style="left:336px;top:676px">' + tidy + l + r + '</div>';
}
function S(t, o) {
  o = o || {}; const back = t == null || t < 0, cls = ['s'];
  if (back) cls.push('bk'); else if (red(t)) cls.push('r');
  if (o.cls) cls.push(o.cls);
  const tag = o.btn ? 'button' : 'div';
  const attr = (o.style ? ' style="' + o.style + '"' : '') + (o.btn ? ' data-t="' + t + '" data-g="' + o.g + '" data-k="' + o.k + '" aria-label="' + cname(t) + '"' + (o.dis ? ' disabled' : '') : '');
  const inner = back ? '' : '<span>' + cname(t) + '</span>' + (o.two ? '<span class="u">' + cname(t) + '</span>' : '');
  return '<' + tag + ' class="' + cls.join(' ') + '"' + attr + '>' + inner + '</' + tag + '>';
}
function meldHtml(m, mine) {
  let show = m.cards;
  if (m.kind === 'wei') show = [-1, -1, m.t];
  if (m.kind === 'ti') show = [-1, -1, -1, m.t];
  return '<div class="md">' + show.map((t) => S(t)).join('') + '<div class="lab">' + KIND[m.kind] + (m.hu ? ' ' + m.hu + ' 胡' : '') + '</div></div>';
}
// every discard stays visible: two rows of short strips, squeezed closer when a seat has many
function discHtml(i, right) {
  const d = G.players[i].discards, W = 250, per = Math.max(9, Math.ceil(d.length / 2));
  const step = Math.min(28, (W - 28) / (per - 1)), ml = (step - 28).toFixed(1);
  let h = '';
  for (let r = 0; r < 2; r++) {
    const row = d.slice(r * per, (r + 1) * per); if (!row.length && r) break;
    h += '<div class="ds" style="height:36px' + (right ? ';justify-content:flex-end' : '') + '">' + row.map((t, k) => S(t, { cls: U.lastDrop && U.lastDrop.p === i && r * per + k === d.length - 1 ? 'new' : '', style: k ? 'margin-left:' + ml + 'px' : '' })).join('') + '</div>';
  }
  return '<div style="width:' + W + 'px" role="group" aria-label="' + NAMES[i] + '的弃牌，共 ' + d.length + ' 张">' + h + '</div>';
}
function backs(n) {
  const nb = Math.ceil(n / 3); let h = '';
  for (let i = 0; i < n; i++) h += S(-1, { style: 'transform:rotate(' + ((Math.floor(i / 3) - (nb - 1) / 2) * 11).toFixed(1) + 'deg) translateY(' + ((i % 3) * 9) + 'px)' });
  return h;
}
// 囤 × 番 (祁东) shows running points; 放炮罚 shows the 胡息 of the running match (full: with the 100 to reach)
const scoreText = (pl, full) => G.scoring !== 'fangpao' ? (pl.score > 0 ? '+' : '') + pl.score + ' 分' : full ? '本盘 ' + pl.score + ' / ' + G.matchTarget + ' 胡' : pl.score + ' 胡';
// the 庄 mark: one helper for every seat, so the human seat gets the same gold chip as the three computers
const dealerTag = (i) => (G.dealer === i ? ' <span class="zh">庄</span>' : '');
function pill(i, style) {
  const pl = G.players[i], on = G.cur && G.cur.p === i;
  return '<div class="pill' + (on ? ' on' : '') + '" style="' + style + '"><div class="av">' + AVA[i] + '</div><div><b>' + NAMES[i] + '</b>' + dealerTag(i) +
    '<small>' + (ROLE[i] ? ROLE[i] + ' · ' : '') + (pl.dead ? '死手 · ' : '') + (pl.mingpao ? '明跑 · ' : '') + handSize(pl) + ' 张 · ' + scoreText(pl) + '</small></div></div>';
}
// How far apart the cards of one stack are drawn and how far the whole stack starts higher: [step, lift] in stage px, from the number of cards n (a stack has
// at most 4: stacks.js) and a = how many degrees the stack stands off the middle of the fan. Every stack is drawn 42 apart, as on main: a card's head character
// reaches 40.5 px below its top, so no card reaches into the character above it. On a phone the bottom bar would hide the foot of the last card of a 4-card
// stack toward the ends of the fan, so such a stack starts higher, as high as it can go without touching the discards and melds above the fan: those end 13 px
// above the card tops, and the fan bends away from them by 320 (1 - cos a) while the top corner of a tilted card rises 24 sin a. The numbers are set by the
// deep stack gate in test/ui.js; the desktop table and the stacks of 1-3 cards have no lift.
const stackGeo = (n, a) => {
  if (!U.phone || n < 4) return [42, 0];
  const t = a * Math.PI / 180;
  return [42, (320 * (1 - Math.cos(t)) - 24 * Math.sin(t) + 12.5) / Math.cos(t)];
};
function fanHtml() {
  const pl = G.players[0], man = !U.auto, st = man ? layNow() : stacksOf(pl.hand), n = st.length, step = n > 1 ? Math.min(9.5, 58 / (n - 1)) : 0;
  const canPick = U.pending && U.pending.type === 'discard', tg = tingOpts(), eat = chiUses(U.pending);
  let h = ''; const marks = [];
  st.forEach((g, gi) => {
    const ang = ((gi - (n - 1) / 2) * step).toFixed(1), geo = stackGeo(g.length, Math.abs(ang));
    g.forEach((t, k) => {
      const lock = pl.hand[t] >= 3, sel = (U.sel && U.sel.g === gi && U.sel.k === k) || (man && U.mv && U.mv.g === gi && U.mv.k === k);
      // 手动理牌: every card can be taken hold of, so none is disabled; .np marks the ones that cannot be played now
      h += S(t, { btn: true, two: true, g: gi, k: k, dis: !man && (!canPick || lock), cls: (lock ? 'lk ' : '') + (sel ? 'hl' : '') + (tg && tg[t] && tingLeft(tg[t]) ? ' tg' : '') + (eat && eat[t] > 0 && eat[t]-- ? ' eat' : '') + (man && (!canPick || U.pending.opts.indexOf(t) < 0) ? ' np' : ''), style: 'transform:rotate(' + ang + 'deg) translateY(' + (k * geo[0] - geo[1] - (sel ? 28 : 0)) + 'px)' });
    });
    if (man) { const m = stackMeld(g); if (m && !geo[1]) marks.push({ gi, ang, m }); }
  });
  return h + (man ? snHtml(marks, n, step) + '<div class="arm" aria-hidden="true"></div>' : '');
}
// 手动理牌: the note of a stack that is one meld (stackMeld), just above its first card and turned with the stack: 坎 3, 一句话 0, 对. Not above a card that is lifted (held or selected) nor above
// the stacks beside it, and not above a lifted 4-card stack of the phone (no room there). Two notes side by side must not touch: where they would, both get smaller letters
// (12, then 11, then 10 px), and if that is not enough the wider one (the right one of two alike) says only its 胡息. Widths are reckoned (a character 1 em, a digit 0.62) at the foot of the note,
// 322 px from the pivot of the fan; test/ui.js measures the real ones. Desktop: the card the player has just played lies just above the middle of the fan (610-670 wide, turned 4 degrees: 603 to 677,
// down to 518) and the notes of the middle stacks would lie on its foot: a note that would come within 3 px of it is not shown while that card is there.
function snHtml(marks, n, step) {
  const up = [U.sel, U.mv].filter((x) => x && x.k === 0).map((x) => x.g), pitch = n > 1 ? step * Math.PI / 180 * 322 : 999;
  const own = !U.phone && G.cur && curSide() === 'me';
  const w = (x) => (x.short ? 0.62 * String(x.m.hu).length : x.m.name.length + (x.m.hu == null ? 0 : 0.35 + 0.62 * String(x.m.hu).length)) * x.fs + 6;
  const hit = (a, b) => b.gi === a.gi + 1 && (w(a) + w(b)) / 2 + 2 > pitch;
  marks.forEach((x) => { x.fs = 12; x.short = false; });
  const ms = marks.filter((x) => { const a = Math.abs(x.ang) * Math.PI / 180; return !up.some((g) => Math.abs(g - x.gi) <= 1) && !(own && 328.5 * Math.sin(a) - w(x) / 2 * Math.cos(a) - 6.5 * Math.sin(a) < 40); });
  for (const fs of [11, 10]) for (let i = 0; i + 1 < ms.length; i++) if (hit(ms[i], ms[i + 1])) ms[i].fs = ms[i + 1].fs = fs;
  for (let i = 0; i + 1 < ms.length; i++) if (hit(ms[i], ms[i + 1])) { const x = ms[i + 1].m.hu != null && (ms[i].m.hu == null || w(ms[i + 1]) >= w(ms[i])) ? ms[i + 1] : ms[i]; if (x.m.hu != null) x.short = true; }
  return ms.map((x) => '<div class="sn" data-sg="' + x.gi + '" data-kind="' + x.m.kind + '"' + (x.m.hu == null ? '' : ' data-hu="' + x.m.hu + '"') + ' title="' + x.m.name + (x.m.hu == null ? '' : ' ' + x.m.hu + ' 胡息') + '" style="font-size:' + x.fs + 'px;transform:rotate(' + x.ang + 'deg) translate(-50%,-15px)">' +
    (x.short ? '' : x.m.name + (x.m.hu == null ? '' : ' ')) + (x.m.hu == null ? '' : '<b>' + x.m.hu + '</b>') + '</div>').join('');
}
// ---- the 吃 question shows what the 吃 takes ----
// A plan (chiPlans in engine.js) is a list of groups of three: the first one takes the card on the table, every further one is a 比牌 made of hand cards only.
// With one way to 吃, the 吃 button takes it at once, so the question itself shows it: chiPlanHtml draws the groups as columns of small tiles under the question
// (吃 beside the first, the card from the table ringed; 比 beside each further one), and chiUses says how many of each hand card it takes, which fanHtml rings
// in the fan (.eat: a ring only, no card moves). With several ways nothing is drawn or ringed: the question says how many there are, and 吃 opens the chooser.
function chiUses(p) {
  if (!p || p.type !== 'chi' || p.plans.length !== 1) return null;
  const need = {}; for (const g of p.plans[0]) for (const t of g) need[t] = (need[t] || 0) + 1;
  need[p.c]--;
  return need;
}
function chiPlanHtml(p) {
  let left = 1;
  return '<div class="cp">' + p.plans[0].map((g, i) => '<div class="cpg" data-kind="' + (i ? 'bi' : 'chi') + '"><span class="lab2">' + (i ? '比' : '吃') + '</span><div>' + g.map((t) => T(t, !i && t === p.c && left-- > 0 ? 'in' : '')).join('') + '</div></div>').join('') + '</div>';
}
function groupsHtml(groups, mark) {
  let left = 1;
  return groups.map((g) => '<div class="md">' + g.cards.map((t) => S(t, { cls: t === mark && left-- > 0 ? 'hl' : '' })).join('') + '<div class="lab">' + KIND[g.kind] + '</div><div class="lab ' + (g.hu ? 'gold' : '') + '" style="font-size:15px;font-weight:700;margin-top:2px">' + g.hu + '</div></div>').join('');
}
const SERIF = "'Noto Serif SC','Songti SC','STSong','SimSun',serif";
// 放炮罚: the hands of one match add up; this table is the running 胡息 and, once somebody reaches 100, the settlement
// a round in which somebody was fined (r.fines) shows each seat's whole change of the round in 本局 (the win's payments less the fine) and says under the table who was fined (.pfl)
function fpTable(r) {
  const m = U.match, w = r.type === 'win' ? r.winner : -1;
  if (r.fines) { const pays = r.pays.map((v, i) => v - r.fines[i]);
    return '<div>' + fpTable(Object.assign({}, r, { pays, fines: null })) + '<p class="mut pfl" style="margin:8px 0 0;font-size:13px">' + r.fines.map((v, i) => (v ? NAMES[i] + ' 能胡不胡，罚 ' + v + ' 胡' : '')).filter(Boolean).join('；') + '</p></div>'; }
  return '<table style="border-collapse:collapse;min-width:260px"><thead><tr><th>玩家</th><th>本局</th><th>本盘胡息</th>' + (m ? '<th>结算</th>' : '') + '</tr></thead><tbody>' +
    G.players.map((pl, i) => '<tr><td>' + NAMES[i] + (i === w ? ' <span class="zh">下局庄</span>' : '') + '</td><td' + (r.pays[i] > 0 ? ' class="gold"' : '') + '>' + (r.pays[i] > 0 ? '+' : '') + r.pays[i] + '</td><td>' + pl.score + '</td>' +
      (m ? '<td><b' + (m.final[i] > 0 ? ' class="gold"' : '') + '>' + (m.final[i] > 0 ? '+' : '') + m.final[i] + '</b><div class="mut" style="font-size:11px">差 ' + m.a[i] + '</div></td>' : '') + '</tr>').join('') + '</tbody></table>';
}
function fpBanner() {
  const m = U.match; if (!m) return '';
  const who = G.players.map((p, i) => (p.score >= G.matchTarget ? NAMES[i] : null)).filter(Boolean).join('、');
  return '<div style="margin:14px 0 6px;padding:10px 14px;border-radius:12px;background:rgba(232,184,74,.14);font-size:14px;line-height:1.7"><b class="gold">本盘结束</b>：' + who + ' 满 ' + G.matchTarget + ' 胡。胡息取整到十，减去最低的一家，再按「自己 × ' + (G.n - 1) + ' − 另外' + ['', '', '两', '三'][G.n - 1] + '家」结算。</div>';
}
// One winner's hand and sum, the left column of the result page. x: the result itself, or one entry of its winners (一炮多响); r: the result (src, from).
function fpPart(x, r) {
  const mt = x.mingtang, cn = ['', '', '两', '三'][G.n - 1];
  return '<div><div class="row" style="position:static;gap:18px">' + groupsHtml(x.h.groups, x.h.card) + '</div>' +
    '<div style="margin-top:18px;font-size:15px;line-height:2">合计 <b class="gold" style="font-size:26px">' + x.h.hu + '</b> 胡息' + (mt.names.length ? '　名堂 ' + mt.names.map((n) => '<span class="chip" style="white-space:nowrap;color:#E8B84A">' + n.name + (n.id === 'di' ? ' 大炮' : n.kind === 'x2' ? ' ×2' : ' 算 100') + '</span>').join(' ') : '') +
    '　本局 <b class="gold" style="font-size:26px">' + x.unit + '</b> 胡' + (G.cap && x.unit >= G.cap && !mt.names.some((n) => n.id === 'di') ? '（封顶）' : '') + '</div>' +
    '<div class="mut" style="margin-top:4px;font-size:13px">' + (r.src === 'discard' ? NAMES[r.from] + ' 放炮，扣 ' + (-x.pays[r.from]) + ' 胡息' : '另外' + cn + '家不扣胡息') + '</div></div>';
}
// 祁东 囤 × 番, spelled out: 胡息 = 囤, the 醒 adds 囤, each 名堂 with its 番, then (囤 + 醒) × 番 = one share and who pays it.
// The numbers are the engine's (qd); the data- attributes carry them for test/ui.js. An opening 3 提 / 5 坎 has no winning card.
function qdPart(x, r) {
  const q = x.qd, N = G.n;
  const calc = (q.xingTun ? '(' + q.tun + ' + ' + q.xingTun + ')' : q.tun + ' 囤') + ' × ' + q.fan + ' 番 = <b class="gold" style="font-size:26px">' + q.unit + '</b>';
  return '<div><div class="row" style="position:static;gap:18px">' + groupsHtml(x.h.groups, x.h.card) + '</div>' +
    '<div class="qd" data-hu="' + q.hu + '" data-tun="' + q.tun + '" data-xing="' + q.xingTun + '" data-fan="' + q.fan + '" data-unit="' + q.unit + '" style="margin-top:18px;font-size:15px;line-height:2;max-width:560px">' +
    '<div>合计 <b class="gold" style="font-size:26px">' + q.hu + '</b> 胡息 = <b class="gold">' + q.tun + '</b> 囤' + (x.xing ? '　翻醒 <b class="xf">' + cname(x.xing.card) + '</b>，<span class="xf2">中 ' + x.xing.count + ' 张</span>' + (q.xingTun ? ' <span class="gold xf2">+' + q.xingTun + ' 囤</span>' : '') : '') + '</div>' +
    '<div>名堂 ' + (q.names.length ? q.names.map((n) => '<span class="chip mtn" style="white-space:nowrap;color:#E8B84A">' + n.name + ' ' + n.fan + ' 番</span>').join(' ') + (q.names.length > 1 ? ' 共 ' + q.fan + ' 番' : '') : '<span class="mut">没有，算 1 番</span>') + '</div>' +
    '<div class="qdc">' + calc + '　' + (r.src === 'discard' ? NAMES[r.from] + ' 付 <b class="gold">' + ((N - 1) * q.unit) + '</b> 分（' + q.unit + ' × ' + (N - 1) + '）' : '每家付 <b class="gold">' + q.unit + '</b> 分') + '</div></div></div>';
}
const qdTable = (r) => '<table style="border-collapse:collapse;min-width:260px"><thead><tr><th>玩家</th><th>本局</th><th>累计</th></tr></thead><tbody>' +
  G.players.map((_, i) => '<tr><td>' + NAMES[i] + (i === r.winner ? ' <span class="zh">下局庄</span>' : '') + '</td><td' + (r.pays[i] > 0 ? ' class="gold"' : '') + '>' + (r.pays[i] > 0 ? '+' : '') + r.pays[i] + '</td><td>' + G.players[i].score + '</td></tr>').join('') + '</tbody></table>';
// 一炮多响: several players won the same discard (r.winners, in seat order from the discarder's next seat; the first is the next dealer). One table with everybody's
// change for the round on top (it is what the round comes to, so it is in view without scrolling), then every winner's hand and sum, one under the other: .mw, with the
// winner's seat, share and gain in data- attributes for test/ui.js. The hands do not all fit on a phone, so .mrb scrolls inside the panel and the button stays under it.
function multiHtml(r) {
  const fp = G.scoring === 'fangpao', n = r.winners.length;
  return '<div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 18px;margin-bottom:14px"><h2 style="margin:0;white-space:nowrap;font:900 56px ' + SERIF + ';color:#E8B84A;letter-spacing:6px">一炮多响</h2>' +
    '<span class="mut">' + NAMES[r.from] + ' 打出 ' + cname(r.h.card) + '，' + ['', '', '两', '三'][n] + '家同胡</span></div>' +
    '<div class="mres">' + (fp ? fpTable(r) : qdTable(r)) + r.winners.map((x) => '<div class="mw" data-w="' + x.winner + '" data-unit="' + x.unit + '" data-gain="' + x.pays[x.winner] + '" data-loss="' + (-x.pays[r.from]) + '">' +
      '<div class="mwh"><b class="gold">' + NAMES[x.winner] + ' 胡了</b>' + (x.winner === r.winner ? ' <span class="zh">下局庄</span>' : '') + ' <span class="mut">+' + x.pays[x.winner] + (fp ? ' 胡' : ' 分') + '</span></div>' + (fp ? fpPart(x, r) : qdPart(x, r)) + '</div>').join('') + '</div>' + (fp ? fpBanner() : '');
}
function resultHtml() {
  const r = U.result; if (!r) return '';
  const fp = G.scoring === 'fangpao', N = G.n, cn = ['', '', '两', '三'][N - 1];
  let body;
  if (r.type === 'huang') body = '<h2 style="margin:0 0 12px;font:900 56px ' + SERIF + '">黄牌</h2><p class="mut" style="margin:0 0 24px">' + (fp && r.pays[G.dealer] < 0 ? '牌墩摸完没有人胡，庄家（' + NAMES[G.dealer] + '）扣 ' + (-r.pays[G.dealer]) + ' 胡息，庄家不变。' : '牌墩摸完没有人胡，庄家不变。') + '</p>' + (fp ? fpTable(r) + fpBanner() : '');
  else if (r.winners) return '<div class="ov"><div class="panel mr" style="max-height:' + (U.H - (U.phone ? 64 : 100)) + 'px"><div class="mrb">' + multiHtml(r) + '</div><div class="act"><button class="big" data-act="next">' + (U.match ? '下一盘' : '下一局') + '</button></div></div></div>';
  else {
    const w = r.winner, win = '<h2 style="margin:0;white-space:nowrap;font:900 56px ' + SERIF + ';color:#E8B84A;letter-spacing:6px">' + (w === 0 ? '胡了' : NAMES[w] + ' 胡了') + '</h2>';
    if (fp) {
      const how = r.src === 'discard' ? NAMES[r.from] + ' 放炮' : r.from === w ? '自摸' : NAMES[r.from] + ' 翻出（堂出）';
      body = '<div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 18px;margin-bottom:20px">' + win + '<span class="mut">胡 ' + cname(r.h.card) + ' · ' + how + '</span></div>' +
        '<div class="res" style="display:flex;gap:40px;align-items:flex-start">' + fpPart(r, r) + fpTable(r) + '</div>' + fpBanner();
    } else {
      const op = r.h.opening;
      const how = r.src === 'discard' ? NAMES[r.from] + ' 放炮，一人付' + cn + '份' : (op ? '' : r.from === w ? '自摸，' : NAMES[r.from] + ' 翻出，') + cn + '家各付一份';
      body = '<div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 18px;margin-bottom:20px">' + win + '<span class="mut">' + (op ? '起手 ' + (op === '3ti' ? '3 提' : '5 坎') + '，直接胡' : '胡 ' + cname(r.h.card)) + ' · ' + how + '</span></div>' +
        '<div class="res" style="display:flex;gap:40px;align-items:flex-start">' + qdPart(r, r) + qdTable(r) + '</div>';
    }
  }
  return '<div class="ov"><div class="panel">' + body + '<div class="act"><button class="big" data-act="next">' + (U.match ? '下一盘' : '下一局') + '</button></div></div></div>';
}
// ---- 本地存档 (first step): the game is kept in this browser's localStorage, nowhere else ----
// SAVE_KEY holds { v: 1, slots: [...] }; a slot is { id, name, t (ms), data: { game, ui } }: game is Game.save(at) of engine.js, ui the few things of this page that are part of what the
// player sees (the result page of a finished round, 立直 and its 自动胡, the stacks of 手动理牌, which discard is the newest). At most SAVE_MAX slots: the one with id 'auto', which
// the running game overwrites by itself (svAuto), and the copies the player made with 保存并退出. Speed and the 自动理牌 switch keep their own keys.
// When: at the two points a game can be taken up from (Game.save): each time the player is asked which card to play, and when a round has ended. Loading the page again goes back to
// the last of them: what the computers played since is played again (a tie between two cards they like equally may fall the other way), and a round that was dealt but in which the
// player has not played yet is dealt anew. The tutorial has no Game and saves nothing.
// Nothing read from the store is trusted: Game.load checks the game, svUi the rest (every string in it is letters, digits or Chinese characters, so nothing of it is markup), names are
// escaped where they are drawn; a slot that fails is listed as 读不了 and can only be deleted; a store that is not ours reads as empty. localStorage that throws (private mode, full):
// the game goes on, nothing is saved, and the table says so once (U.svNote).
const SAVE_KEY = 'hnzp.saves.v1', SAVE_MAX = 10;
U.sv = null; U.svNote = ''; U.svSaid = false; U.svMsg = '';
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
function svRead() {
  let o = null; try { o = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { /* 不可用或不是 JSON：当作没有存档 */ }
  if (!o || typeof o !== 'object' || o.v !== 1 || !Array.isArray(o.slots)) return { v: 1, slots: [] };
  const ids = {};
  return { v: 1, slots: o.slots.filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && /^[a-z0-9]{1,24}$/.test(x.id) && !ids[x.id] && (ids[x.id] = true)).slice(0, 3 * SAVE_MAX) };
}
function svWrite(store) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(store)); return true; } catch (e) { return false; } }
// a deep copy of v with nothing in it that could be markup or a trap: numbers, booleans, null, short plain strings, lists and plain objects
function svClean(v, depth) {
  if (v == null || typeof v === 'boolean') return v == null ? null : v;
  if (typeof v === 'number') { if (!Number.isFinite(v)) throw new Error('number'); return v; }
  if (typeof v === 'string') { if (!/^[0-9A-Za-z_一-鿿]{0,16}$/.test(v)) throw new Error('string'); return v; }
  if (typeof v !== 'object' || depth > 8) throw new Error('shape');
  if (Array.isArray(v)) { if (v.length > 120) throw new Error('long'); return v.map((x) => svClean(x, depth + 1)); }
  const o = {}, ks = Object.keys(v); if (ks.length > 40) throw new Error('wide');
  for (const k of ks) { if (!/^[A-Za-z]\w{0,19}$/.test(k)) throw new Error('key'); o[k] = svClean(v[k], depth + 1); }
  return o;
}
// the page's part of a slot, checked against the game g it belongs to. Throws when it cannot be used.
function svUi(raw, g) {
  const u = raw && typeof raw === 'object' ? raw : {}, seat = (p) => Number.isInteger(p) && p >= 0 && p < g.n, out = { result: null, lizhi: null, lay: null, lastDrop: null };
  if (g.at.type === 'end') {
    const r = svClean(u.result, 0);
    if (!r || (r.type !== 'win' && r.type !== 'huang') || !Array.isArray(r.pays) || r.pays.length !== g.n || r.pays.some((x) => typeof x !== 'number')) throw new Error('result');
    if (r.type === 'win' && (!seat(r.winner) || !seat(r.from) || !r.h || !Array.isArray(r.h.groups) || (g.scoring === 'fangpao' ? !r.mingtang : !r.qd))) throw new Error('result');
    out.result = r;
  } else if (u.lizhi && typeof u.lizhi.sig === 'string' && /^[0-9,]{0,60}$/.test(u.lizhi.sig)) out.lizhi = { sig: u.lizhi.sig, auto: !!u.lizhi.auto };
  // 手动理牌: any list of stacks of cards will do, layNow brings it in line with the hand (laySync)
  if (Array.isArray(u.lay) && u.lay.length >= 1 && u.lay.length <= MAXSTACKS && u.lay.every((st) => Array.isArray(st) && st.length >= 1 && st.length <= MAXLEN && st.every((t) => Number.isInteger(t) && t >= 0 && t < 20))) out.lay = u.lay.map((st) => st.slice());
  if (u.lastDrop && seat(u.lastDrop.p)) out.lastDrop = { p: u.lastDrop.p };
  return out;
}
// a slot opened: { g, ui }, or null when it cannot be read (broken, another version, changed by something else)
function svOpen(slot) { try { const g = Game.load(io, slot.data.game); return { g, ui: svUi(slot.data.ui, g) }; } catch (e) { return null; } }
const svName = (slot) => (slot.id === 'auto' ? '上次的牌局（自动保存）' : slot.id === 'prev' ? '开新局之前的牌局' : typeof slot.name === 'string' && slot.name.trim() ? slot.name.trim().slice(0, 20) : '没有名字的存档');
const svTime = (t) => { const d = new Date(typeof t === 'number' ? t : NaN), z = (n) => (n < 10 ? '0' : '') + n; return isNaN(d) ? '' : z(d.getMonth() + 1) + '-' + z(d.getDate()) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()); };
// what a slot holds, in one line: rule set, round, everybody's score (short names: 我 周 满 祁), and when it was saved
function svLine(slot, o) {
  const g = o.g, fp = g.scoring === 'fangpao', ava = g.n === 3 ? ['我', '周', '祁'] : ['我', '周', '满', '祁'], time = svTime(slot.t);
  return g.mode.name + ' 第 ' + g.round + ' 局' + (g.at.type === 'end' ? '打完' : '') + (fp ? ' 第 ' + (g.matches + 1) + ' 盘' : '') + ' · ' + g.players.map((pl, i) => ava[i] + ' ' + (!fp && pl.score > 0 ? '+' : '') + pl.score).join('　') + (fp ? ' 胡' : ' 分') + (time ? ' · ' + time : '');
}
// the 'auto' slot is about to hold another game (开始 pressed, or a saved copy taken up): the one it holds now is kept as the slot 'prev' (开新局之前的牌局), in place of an older 'prev',
// so that a tap on 开始 never loses a game. Only a game that can be read, and only when there is room for it: a full list keeps what the player chose to keep. s: the store as read, changed in place
// gid: the running game's (开始: the auto slot of that game is not one to keep), or null when another slot is taken up (the auto slot is kept whatever game it holds).
// Not kept twice: a copy made with 保存并退出 of the same moment is already on the list.
function svKeepPrev(s, gid) {
  const a = s.slots.find((x) => x.id === 'auto'); if (!a || !a.data || (gid != null && a.data.gid === gid)) return;
  if (s.slots.some((x) => x.id !== 'auto' && x.id !== 'prev' && x.data && x.data.gid === a.data.gid && x.t === a.t) || !svOpen(a)) return;      // a slot that cannot be read is not worth a place
  const rest = s.slots.filter((x) => x.id !== 'prev'); if (rest.length >= SAVE_MAX) return;
  s.slots = rest.concat([{ id: 'prev', name: '', t: a.t, data: a.data }]);
}
// the running game into the 'auto' slot. at: where the game stands (Game.save). Never throws: a game must not stop because it cannot be saved
function svAuto(at) {
  let ok = false;
  try {
    const slot = { id: 'auto', name: '', t: Date.now(), data: { gid: U.gid, game: G.save(at), ui: { result: at.type === 'end' ? U.result : null, lizhi: U.lizhi ? { sig: U.lizhi.sig, auto: !!U.lizhi.auto } : null, lay: !U.auto && U.lay ? U.lay : null, lastDrop: U.lastDrop ? { p: U.lastDrop.p } : null } } };
    const s = svRead(); svKeepPrev(s, U.gid); s.slots = [slot].concat(s.slots.filter((x) => x.id !== 'auto')); ok = svWrite(s);
  } catch (e) { ok = false; }
  if (ok) U.svUi = svUiSig();
  if (!ok && !U.svSaid && at.type === 'discard') { U.svSaid = true;      // said where the player reads it: the result page of a finished round covers the line
    U.svNote = '这个浏览器现在存不了牌局（隐私模式，或者空间满了）。牌照常打，只是关掉页面后接不上'; }
  return ok;
}
// While the player is choosing a card the game stands still, but the page's part of the save may change (a card moved to another stack, 立直 taken off): render saves again then
const svUiSig = () => JSON.stringify([U.lizhi ? [U.lizhi.sig, !!U.lizhi.auto] : null, !U.auto && U.lay ? U.lay : null]);
function svTouch() { if (U.started && !U.result && U.pending && U.pending.type === 'discard' && U.svUi != null && U.svUi !== svUiSig()) { U.svUi = svUiSig(); svAuto({ type: 'discard', p: 0 }); } }
const svNote = () => (U.svNote ? '<br><span class="mut svw" style="font-size:12px">' + U.svNote + '</span>' : '');
// 保存并退出 (the chip under the top bar once 换玩法 was tapped, menuDrop): a copy of the 'auto' slot, which is the game as it stood when the player was last asked for a card, under a name of its own
function svQuit() {
  // gid: the 'auto' slot must be this game's, not one of a game left before 开始 was pressed (a new game is at 第 1 局 too)
  const s = svRead(), a = s.slots.find((x) => x.id === 'auto'), o = a && svOpen(a);
  if (!o || !G || a.data.gid !== U.gid || o.g.round !== G.round || o.g.mode.id !== G.mode.id) { U.msg = '这一局还没有能存的进度：等轮到你打牌时再存'; render(); return; }
  if (s.slots.length >= SAVE_MAX) { U.msg = '存档已经有 ' + SAVE_MAX + ' 份，存不进新的。这一局已自动保存，可以直接换玩法；要另存，先在开局页的「存档」里删一份'; render(); return; }
  s.slots.push({ id: 's' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36), name: o.g.mode.name + ' 第 ' + o.g.round + ' 局', t: a.t, data: a.data });
  if (!svWrite(s)) { U.msg = '这个浏览器现在存不了牌局（隐私模式，或者空间满了）'; render(); return; }
  location.reload();
}
// takes up the game of a slot. false: it cannot be read, or the page could not draw it (then the start page is back and the slot is listed as 读不了)
function svResume(slot) {
  const o = svOpen(slot); if (!o) return false;
  const at = o.g.at;
  G = o.g; U.over = false; if (at.type === 'end') G.at = null; U.gid = typeof slot.data.gid === 'string' ? slot.data.gid : svGid(); setSeats(G.n); U.started = true; U.sv = null; U.pending = null; U.sel = null; U.chooser = false; U.pick = G.mode.id;
  U.result = o.ui.result; U.match = at.type === 'end' && G.matchOver() ? G.settleMatch() : null;
  U.lizhi = o.ui.lizhi; U.lzNote = 0; U.lay = U.auto ? null : o.ui.lay; U.mv = null; U.gone = null; U.lastDrop = o.ui.lastDrop; U.mc = G.players.map((pl) => pl.melds.length);
  U.msg = '接着打：第 ' + G.round + ' 局' + (at.type === 'end' ? '已经打完' : '，轮到你打牌');
  try { draw(); } catch (e) { G = undefined; U.started = false; U.result = null; U.match = null; U.lizhi = null; U.lay = null; U.lastDrop = null; svBad[slot.id + '/' + slot.t] = true; render(); return false; }
  if (slot.id !== 'auto') { const s = svRead(); if (slot.id === 'prev') s.slots = s.slots.filter((x) => x.id !== 'prev'); svKeepPrev(s, null); s.slots = [{ id: 'auto', name: '', t: Date.now(), data: slot.data }].concat(s.slots.filter((x) => x.id !== 'auto')); svWrite(s); }      // from now on this is the running game
  render(); loop(at); return true;
}
const svBad = {};
// which game a slot holds (U.gid: the running one), so that 保存并退出 never copies the 'auto' slot of a game left before this one was started
const svGid = () => Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36);
U.gid = null;
const svGood = (slot) => (svBad[slot.id + '/' + slot.t] ? null : svOpen(slot));
// the start page: 继续上次的牌局 (only with an 'auto' slot that can be read) and the way into the list (only with any slot at all). Without a slot the start page is what it was.
function svRow() {
  const s = svRead(); if (!s.slots.length) return '';
  const a = s.slots.find((x) => x.id === 'auto'), o = a && svGood(a);
  return '<div class="svr">' + (o ? '<button class="svc" data-act="sv-cont"><b>继续上次的牌局</b><small>' + esc(svLine(a, o)) + '</small></button>' : '') +
    '<button class="chip tog" data-act="sv-open" aria-label="存档，共 ' + s.slots.length + ' 份">存档（' + s.slots.length + '）</button>' + (U.svMsg ? '<small class="gold svm">' + U.svMsg + '</small>' : '') + '</div>';
}
// the list: every slot with what it holds; 继续, 改名 (not the 'auto' slot), 删除 (a second tap on the same button deletes). U.sv: { ids (as drawn), arm (id whose 删除 is armed), ren (id being renamed) }
function savesHtml() {
  const s = svRead(), v = U.sv; v.ids = s.slots.map((x) => x.id);
  const b = (act, i, txt, more) => '<button class="chip tog" data-act="sv-' + act + '-' + i + '"' + (more || '') + '>' + txt + '</button>';
  const rows = s.slots.map((x, i) => {
    const o = svGood(x), name = esc(svName(x));
    if (v.ren === x.id) return '<div class="svi"><div class="svt"><input class="svin" type="text" maxlength="20" aria-label="存档的名字" value="' + name + '"></div><div class="sva">' + b('ok', i, '确定') + b('no', i, '取消') + '</div></div>';
    return '<div class="svi' + (o ? '' : ' bad') + '"><div class="svt"><b>' + name + '</b><small>' + (o ? esc(svLine(x, o)) : '读不了：数据坏了，或者是别的版本存的。只能删除') + '</small></div><div class="sva">' +
      (o ? b('go', i, '继续') + (x.id === 'auto' ? '' : b('ren', i, '改名')) : '') + b('del', i, v.arm === x.id ? '再点一次：删除' : '删除', v.arm === x.id ? ' style="background:#C8402A;color:#fff"' : '') + '</div></div>';
  }).join('');
  return '<div class="ov"><div class="panel sp sv" style="max-width:640px;max-height:' + (U.H - (U.phone ? 46 : 64)) + 'px"><div class="spb"><h2 class="svh">存档</h2>' +
    '<p class="mut" style="margin:0 0 14px;font-size:13px;line-height:1.6">存在这台设备的这个浏览器里，最多 ' + SAVE_MAX + ' 份（现在 ' + s.slots.length + ' 份）。清掉浏览器的数据，存档也一起没了。' + (s.slots.length >= SAVE_MAX ? '<b class="gold svf">已经满了，要另存新的先删一份。</b>' : '') + '</p>' +
    (v.msg ? '<p class="gold svm" style="margin:0 0 10px;font-size:13px">' + v.msg + '</p>' : '') + (rows || '<p class="mut">还没有存档。</p>') + '</div>' +
    '<div class="stk" style="padding-top:14px;text-align:right"><button class="big" data-act="sv-close">返回</button></div></div></div>';
}
// a click in the list or on the start page's row. true: it was one of ours
function svClick(act) {
  if (act === 'sv-open') { U.sv = { arm: null, ren: null, msg: '' }; U.svMsg = ''; render(); return true; }
  if (act === 'sv-close') { U.sv = null; render(); return true; }
  if (act === 'sv-cont') { const a = svRead().slots.find((x) => x.id === 'auto'); if (!a || !svResume(a)) { U.svMsg = '上次的牌局读不了，可以在「存档」里删掉它'; render(); } return true; }
  const m = /^sv-(go|ren|del|ok|no)-(\d+)$/.exec(act || ''), v = U.sv; if (!m || !v || !v.ids) return false;
  const id = v.ids[+m[2]], s = svRead(), slot = s.slots.find((x) => x.id === id), arm = v.arm, inp = document.querySelector('#stage .svin');
  v.arm = null; v.msg = '';
  if (!slot) { v.ren = null; render(); return true; }      // gone meanwhile (another tab)
  if (m[1] === 'go') { if (!svResume(slot)) { U.sv = v; v.msg = '这份存档读不了'; render(); } return true; }
  if (m[1] === 'ren') v.ren = slot.id === 'auto' ? null : id;
  else if (m[1] === 'no') v.ren = null;
  else if (m[1] === 'ok') { const name = inp ? inp.value.trim().slice(0, 20) : ''; if (name) { slot.name = name; if (slot.id === 'prev') slot.id = 's' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); if (!svWrite(s)) v.msg = '这个浏览器现在存不了'; } v.ren = null; }
  else if (arm !== id) { v.arm = id; v.ren = null; }
  else { s.slots = s.slots.filter((x) => x.id !== id); if (!svWrite(s)) v.msg = '这个浏览器现在删不了'; v.ren = null; }
  render(); return true;
}
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && U.sv && e.target && e.target.classList && e.target.classList.contains('svin')) { const i = U.sv.ids.indexOf(U.sv.ren); if (i >= 0) { e.preventDefault(); svClick('sv-ok-' + i); } } });
function startHtml() {
  const m = MODES[U.pick];
  const modes = Object.keys(MODES).map((id) => { const x = MODES[id]; return '<button class="mode' + (id === U.pick ? ' on' : '') + '" data-mode="' + id + '" aria-pressed="' + (id === U.pick) + '"><b>' + x.name + '</b><small>' + x.n + ' 人 · 每人 ' + x.deal + ' 张 · ' + x.minHu + ' 胡起胡</small></button>'; }).join('');
  // sp: with the four switches the page can be taller than a small phone's stage. The panel is a column (max-height: the stage less 14 above and below and the panel's padding at the top;
  // the padding at the bottom is the buttons' own): .spb, everything down to the last line, scrolls inside it, and .stk, the buttons (新手教程, 开始), stays under it and is always in view.
  // The buttons are not position:sticky: in the scaled stage WebKit puts a sticky bar in the wrong place (test/ui.js, start switches).
  // The sentences follow the switches. With 放炮必胡 on a discard that wins wins without a question, so the third one leaves 胡 out of what the player decides;
  // with 跑牌自动进行 off a 跑 is asked, so the third one moves 跑 from what happens by itself to what the player decides.
  return '<div class="ov"><div class="panel sp" style="max-width:640px;max-height:' + (U.H - (U.phone ? 46 : 64)) + 'px"><div class="spb"><h1 style="margin:0 0 6px;font:900 44px \'Noto Serif SC\',\'Songti SC\',\'STSong\',\'SimSun\',serif;letter-spacing:6px">湖南字牌</h1><p class="mut" style="margin:0 0 16px">你对电脑 · 先选一种玩法 · v0.2</p>' + svRow() +
    '<div class="modes">' + modes + '</div>' +
    '<ul style="margin:0 0 14px;padding-left:20px;line-height:1.9;font-size:15px"><li>' + m.n + ' 人，每人 ' + m.deal + ' 张，庄家 ' + (m.deal + 1) + ' 张；牌只能打出，翻出的牌不进手。</li><li>胡息满 <b class="gold">' + m.minHu + '</b> 且全部成牌就能胡' + (U.fang ? (U.must ? '；别人打出的牌能胡就必须胡（放炮必胡）。' : '，别人打出的牌也能胡（放炮）。') + (U.fang && U.multi ? '一张打出的牌几家都能胡，就一起胡（一炮多响）。' : '') : '，只能胡牌墩翻出来的牌。') + '</li><li>' + (U.pao ? '偎、提、跑自动进行；吃、碰' : '偎、提自动进行；跑、吃、碰') + (U.fang && U.must ? '' : '、胡') + '由你决定。</li><li>' + (U.ming ? '打出别人已经偎了的牌（让对方成跑）之后，本局不能再吃、碰（打明跑）。' : '不打明跑。') + '</li><li>打牌：' + (U.phone ? '点一张牌选中，再按「打出」，或把牌往上划。' : '点一张牌选中，再点一次打出。') + '</li><li>算分：' + (m.scoring === 'fangpao' ? '放炮罚，胡息累计满 ' + m.matchTarget + ' 胡结算（暂定）。' + (m.passPenalty ? (U.fang ? (U.must ? '底牌可不胡；' : '能胡不胡罚 ' + m.passPenalty + ' 胡（底牌免罚）；') : '') + '黄牌庄家罚 ' + m.huangPenalty + ' 胡。' : '') : '囤 × 番。天胡、地胡、黑胡、大红 5 番，一点红 3 番，自摸 2 番。') + '</li></ul>' +
    '<div class="togs"><button class="chip tog" data-act="fang" role="switch" aria-checked="' + U.fang + '">别人打出的牌也能胡（放炮）：' + (U.fang ? '开' : '关') + '</button>' +
    // 放炮必胡 means something only while 放炮 is on: with 放炮 off the switch is not drawn at all (it keeps its value for when 放炮 is turned on again)
    (U.fang ? '<button class="chip tog" data-act="must" role="switch" aria-checked="' + U.must + '">放炮必胡：' + (U.must ? '开' : '关') + '</button>' : '') +
    // 一炮多响 is about discards that are won on, so like 放炮必胡 it is drawn only while 放炮 is on (and keeps its value)
    (U.fang ? '<button class="chip tog" data-act="multi" role="switch" aria-checked="' + U.multi + '">一炮多响：' + (U.multi ? '开' : '关') + '</button>' : '') +
    '<button class="chip tog" data-act="ming" role="switch" aria-checked="' + U.ming + '">打明跑：' + (U.ming ? '开' : '关') + '</button>' +
    // 跑牌自动进行 does not depend on 放炮: it is on the page whatever the other switches say
    '<button class="chip tog" data-act="paoauto" role="switch" aria-checked="' + U.pao + '">跑牌自动进行：' + (U.pao ? '开' : '关') + '</button></div>' +
    // 电脑出牌速度: one of three, not a rule (choosing a rule set leaves it alone). Each button has its own data-act so that render() gives the focus back to the one that was pressed
    '<div class="spd" role="group" aria-label="电脑出牌速度"><span>电脑出牌速度</span>' + Object.keys(SPEEDS).map((k) => '<button class="chip tog" data-act="spd-' + k + '" data-speed="' + k + '" aria-pressed="' + (U.speed === k) + '">' + SPEED_NAME[k] + '</button>').join('') + '</div>' +
    // 自动理牌: not a rule either. Off: the player moves the hand cards between the stacks
    '<div class="arw"><span>手牌</span><button class="chip tog" data-act="autoarr" role="switch" aria-checked="' + U.auto + '" aria-label="自动理牌：' + (U.auto ? '开' : '关，自己理牌') + '">自动理牌：' + (U.auto ? '开' : '关（自己理）') + '</button></div>' +
    (m.id === 'lengjiang' ? '<p class="mut" style="margin:10px 0 0;font-size:13px;line-height:1.6">按当地的一种打法算放炮罚，只有一个来源，没有和更多人核对；没说到的先按暂定的做。</p>' : '') + '</div>' +
    '<div class="stk" style="padding-top:14px;text-align:right"><button class="big" data-act="start">开始</button></div></div></div>';
}
function chooserHtml() {
  const p = U.pending; if (!U.chooser || !p || p.type !== 'chi') return '';
  return '<div class="ov" style="background:rgba(10,20,17,.75)"><div class="panel"><div style="font-size:15px;margin-bottom:14px">选一种吃法（手里还有同一张时要一起比牌）</div><div style="display:flex;gap:16px;flex-wrap:wrap">' +
    p.plans.map((pl, i) => '<button class="plan" data-plan="' + i + '">' + pl.map((g) => '<div class="md">' + g.map((t) => S(t)).join('') + '</div>').join('') + '</button>').join('') +
    '</div><div style="margin-top:18px;display:flex;justify-content:flex-end;gap:14px;align-items:center"><button class="chip" data-act="back" style="border:0;cursor:pointer;height:44px;padding:0 18px;font-size:14px">返回</button><button class="seal" data-act="pass">过</button></div></div></div>';
}
// ---- 听牌 hint (Game.ting): which cards complete the hand and how many copies of each are still unseen ----
// While a discard is being chosen, U.pending.ting[t] is the hint for the hand without card t.
// A card that wins only by some of the ways it can arrive gets a tag: 自摸 = own flip, 翻出 = flipped from the deck by anyone,
// 打出 = discarded by another player, 别家 = another player's flip or discard.
const WAYS = { self: '仅自摸', flip: '仅别家翻', discard: '仅打出', 'self,flip': '仅翻出', 'self,discard': '别家翻不胡', 'flip,discard': '仅别家' };
function tingOpts() {
  const p = U.pending; if (!p || p.type !== 'discard' || !G.ting) return null;
  if (!p.ting) { p.ting = {}; for (const t of p.opts) p.ting[t] = G.ting(0, t) || []; }
  return p.ting;
}
const tingOn = (ws) => ws.some((w) => w.ok.length);
const tingLeft = (ws) => ws.reduce((a, w) => a + (w.ok.length ? w.left : 0), 0);
const tingKinds = (ws) => ws.filter((w) => w.ok.length && w.left).length;
// hot: the card on the table and the way it arrived, when the hand is waiting; the wait it completes is ringed
function tingCells(ws, max, hot) {
  const list = ws.filter((w) => w.ok.length).concat(ws.filter((w) => !w.ok.length)), cut = list.length > max ? max - 1 : list.length;
  return '<div class="tgw">' + list.slice(0, cut).map((w) => {
    const tag = w.ok.length ? (w.all ? '' : WAYS[w.ok.join()]) : w.passed ? '过胡' : '差 ' + w.lack + ' 胡';
    const now = hot && hot.c === w.c && w.ok.indexOf(hot.src) >= 0;
    return '<div class="tgc' + (now ? ' now' : w.ok.length && w.left ? '' : ' off') + '" data-c="' + w.c + '">' + T(w.c) + '<b>' + w.left + '</b>' + (tag ? '<small>' + tag + '</small>' : '') + '</div>';
  }).join('') + (cut < list.length ? '<div class="tgc more">+' + (list.length - cut) + '</div>' : '') + '</div>';
}
// What the hint box says: the waits of the hand as it stands; or, while choosing a discard, the waits after
// playing the selected card (with nothing selected: which cards can be played to leave a waiting hand).
function tingHtml(cols) {
  if (!U.started || U.result || !G.ting) return '';
  const me = G.players[0], opts = tingOpts(), max = cols * 2;
  const why = (ws) => (ws.some((w) => w.passed) ? '过胡，须超过 <b>' + me.passedHu + '</b> 胡' : '胡息不够');
  if (!opts) {
    const ws = G.ting(0), cur = G.cur; if (!ws || !ws.length) return '';
    // another seat's flip that its flipper must 偎/提 itself (a hidden pair, or a 偎 of it on its table) is offered to nobody else: no ring
    const forced = cur && cur.src === 'flip' && cur.p !== 0 && G.flipForced(cur.p, cur.c);
    const hot = cur && !forced && (cur.p !== 0 || cur.src === 'flip') ? { c: cur.c, src: cur.p === 0 ? 'self' : cur.src } : null;
    return '<div class="tgh">' + (tingOn(ws) ? '<b class="gold">听牌</b> 共 <b>' + tingLeft(ws) + '</b> 张' : why(ws) + '，还不能胡') + '</div>' + tingCells(ws, max, hot);
  }
  const good = U.pending.opts.filter((t) => tingLeft(opts[t])); // worth playing: something it waits for can still turn up
  if (U.sel) {
    const ws = opts[U.sel.t] || [], c = '打 <b>' + cname(U.sel.t) + '</b>';
    if (tingOn(ws)) return '<div class="tgh">' + c + ' <b class="gold">听牌</b> 共 <b>' + tingLeft(ws) + '</b> 张</div>' + tingCells(ws, max);
    if (ws.length) return '<div class="tgh">' + c + '：' + why(ws) + '</div>' + tingCells(ws, max);
    return good.length ? '<div class="tgh">' + c + ' 不听牌</div>' : '';
  }
  if (!good.length) return '';
  good.sort((a, b) => tingLeft(opts[b]) - tingLeft(opts[a]) || a - b);
  return '<div class="tgh"><b class="gold">可以听牌</b></div>' + good.slice(0, 2).map((t) => '<div class="tgo">打' + T(t) + '听 ' + tingKinds(opts[t]) + ' 种 <b class="gold">' + tingLeft(opts[t]) + '</b> 张</div>').join('') + '<div class="tgn">' + (good.length > 2 ? '另有 ' + (good.length - 2) + ' 张能听 · ' : '') + '点牌看听哪几张</div>';
}
// The hint box at the given place, or `other` when there is nothing to say.
function tingBox(style, cols, other) {
  const h = tingHtml(cols);
  return h ? '<div class="tgp" style="' + style + '" aria-live="polite">' + h + '</div>' : other;
}
// ---- 立直: a convenience of the player, not a rule. Nothing in engine.js knows about it, the computers never do it, and it is not stored ----
// While the hand waits (the hint box says 听牌) and nothing is asked, the 吃 and 碰 buttons, which are grey then, give their place to one 立直 button of the same height.
// 立直中 (U.lizhi): a 碰 or 吃 question is answered 过 for the player (io.askPeng / io.askChi: the engine gets the same answer as from the 过 button, after a line on the table
// and a short wait), a 胡 question is answered 胡 for the player while 自动胡 is on (see lzHu) and asked as always once it is turned off (the bar then has 立直中, 过 and 胡), 偎 / 提 / 跑 go on as the engine plays them, and a discard is still the player's to choose.
// U.lizhi.sig is the wait as it was when the button was pressed (tingSig). After every event of the game at which the hand is at its waiting size (so after a 偎 only once the
// discard is made) the wait is read again: the same cards, 立直 stays; other cards or none, it ends and the table says so (U.lzNote: for that event and the next two).
// tingSig: the cards that complete the hand with enough 胡息, 过胡 or not. Passing a win oneself ends 立直 at the 过 button (see the click handler), not here.
// A new deal, the end of a hand and a new game (the page is loaded again to change rule set) start without it.
// What the player reads for it: 冷江 players call it 听牌, so every word on the table for it is 听牌 there (button, mark, lines, labels); 祁东 keeps 立直. The code and its comments say 立直 throughout.
const lzName = () => (G && G.mode && G.mode.id === 'lengjiang' ? '听牌' : '立直');
const tingSig = (ws) => (ws || []).filter((w) => w.ok.length || w.passed).map((w) => w.c).sort((a, b) => a - b).join();
function lzCan() {
  if (!U.started || U.result || U.over || U.pending || !G.ting) return false;      // U.over: the round has ended (胡 or 黄牌) and its result page is not up yet
  const ws = G.ting(0); return !!ws && tingOn(ws);
}
function lzCheck() {
  if (!U.lizhi) return;
  const ws = G.ting(0); if (ws === null) return;      // a discard is still owed: read again once it is made
  const sig = tingSig(ws);
  if (sig !== U.lizhi.sig) { U.lizhi = null; U.lzNote = 3; U.lzWhy = (sig ? '听的牌变了，' : '不再听牌，') + lzName() + '已取消'; }
}
// 自动胡: 立直 starts with it on (U.lizhi.auto), and the 自动胡 switch beside the 立直中 mark (lzAuto) turns it off and on. While it is on a 胡 question is not put: one line on the table,
// the wait of lzPass, then the answer of the 胡 button (io.askHu). Off, the question is asked as before. It lives and dies with U.lizhi, so every new 立直 starts with it on again.
// Where the switch is: on the desktop right of the 胡息 row; on the phone at the right end of the 胡息 line, where "/ 起胡 N" is otherwise (the tick on the bar under it still marks 起胡).
async function lzHu(c, h, also) { U.msg = lzName() + '中，自动胡' + (c != null ? ' <b>' + cname(c) + '</b>' : ''); render(); await sleep(450); return U.lizhi && U.lizhi.auto ? true : ask({ type: 'hu', h, c, also }); }      // 自动胡 or 立直 taken off during the wait: asked as always
const lzAuto = (style) => (U.lizhi ? '<button class="chip lza" data-act="lzauto" role="switch" aria-checked="' + !!U.lizhi.auto + '" aria-label="' + lzName() + '中自动胡牌：' + (U.lizhi.auto ? '开' : '关') + '，点一下' + (U.lizhi.auto ? '关掉' : '打开') + '" style="' + style + '">自动胡：' + (U.lizhi.auto ? '开' : '关') + '</button>' : '');
async function lzPass(word, c, answer) { U.msg = lzName() + '中，不' + word + ' <b>' + cname(c) + '</b>，自动过'; render(); await sleep(450); return answer; }
// the line under the table's message after 立直 ended by itself; not while a question is asked (its own lines need the room)
const lzNote = (t) => (U.lzNote > 0 && (!t || t === 'discard') ? '<br><b class="gold lzn">' + U.lzWhy + '</b>' : '');
const lzTag = () => (U.lizhi ? ' <span class="zh lzt">' + lzName() + '中</span>' : '');
// The bar with 立直 on offer or on: the 立直 button where 吃 and 碰 are, then 过 and 胡. '' when it is neither (and for a 吃 / 碰 question, which always has its usual four buttons).
function lzSeals(t) {
  if (t === 'chi' || t === 'peng' || t === 'pao' || !(U.lizhi || lzCan())) return '';
  return (U.lizhi ? '<button class="seal lz on" data-act="lizhi" aria-pressed="true" aria-label="' + lzName() + '中，点一下取消"><b>' + lzName() + '中</b><small>点一下取消</small></button>'
    : '<button class="seal lz" data-act="lizhi" aria-pressed="false" aria-label="' + lzName() + '：不吃不碰，只等胡"><b>' + lzName() + '</b><small>不吃不碰 只等胡</small></button>') +
    '<button class="seal" data-act="pass"' + (t === 'hu' ? '' : ' disabled') + '>过</button><button class="seal hu" data-act="hu" aria-label="胡"' + (t === 'hu' ? '' : ' disabled') + '>胡</button>';
}
// ---- the card on the table lies toward the seat that flipped or played it ----
// G.cur.p is that seat. curSide: 'me', 'right' (下家), 'left' (上家) or 'top' (对家, four players only); '' with no card on the table.
// Desktop (draw): the card leaves the middle (610, 292) for 上家 at the left end of the free middle of the table, 下家 at its right end, 对家 up under its discards, the player's own
// lower, just above the hand. The middle has no room for the 牌墩, the message and a card at either end at once, so the 牌墩 steps right for 上家's card and the message steps left
// for 下家's (and 10 px right, 10 px narrower, for 对家's); with three players the message is at the top and only the 牌墩 steps.
// Phone (phoneHtml): the strip between the opponents and the player is one card high, so the card moves along it: left end under 上家's column, right end under 下家's,
// between the two boxes for 对家 and for the player's own, which is drawn lower as far as the player's discards allow. The 听牌 box steps right for 上家's card and the message
// steps left for 下家's; neither changes size.
// The card slides in from its owner's side (.cin in style.css: 180 ms, 90 ms on 最快, none under prefers-reduced-motion) only on the redraw of the flip / discard event itself
// (U.curIn, set in io.event): any other redraw, and a table set up without that event, draws it at rest. The waits of the game are not changed.
const curSide = () => { const c = G.cur; return !c ? '' : c.p === 0 ? 'me' : c.p === 1 ? 'right' : c.p === G.n - 1 ? 'left' : 'top'; };
const CUR_FROM = { left: [-44, 0], right: [44, 0], top: [0, -40], me: [0, 40] };
function curHtml(x, y, size) {
  const side = curSide(), slide = U.curIn === G.cur, f = U.phone ? [0, side === 'me' ? 40 : -40] : CUR_FROM[side];
  return S(G.cur.c, { two: true, cls: 'hl cur' + (slide ? ' cin' + (U.fast ? ' q' : '') : ''), style: 'left:' + x + 'px;top:' + y + 'px;' + size + 'transform:rotate(-4deg)' + (slide ? ';--cx:' + f[0] + 'px;--cy:' + f[1] + 'px' : '') });
}
// ---- 飞牌 (first step): 吃 碰 偎 提 跑, a card nobody wanted, and the card that wins ----
// Every event redraws the whole stage, so a card used to be at its new place at once. Now, on the redraw of a meld, drop or win event (io.event):
//  - meld: the tiles of the meld(s) just shown start where they came from and fly to where they lie. The card on the table (the .cur card of the page before the redraw)
//    becomes the tile it is in the meld (吃: the first tile of that card in the first group; 碰 偎 提 跑: the last tile); every other new tile comes from that seat's hand:
//    the player's own from where that card was in the fan before the redraw (found by data-t; not found: the upper middle of the fan), a computer's from its fan of card
//    backs (phone: from its name pill). A 偎 that becomes a 提 and a 偎 / 碰 that becomes a 跑 fly only the added tile; the tiles that lay there stay.
//  - drop: the card on the table flies to the tile it is in that seat's discards (the ringed one).
//  - win: a copy of the card on the table flies to the winner's hand and stays there until the result page covers the table; the result page waits for it (the wait of a win
//    was 0 and is now the flight and FLY_LAND = 30 ms more, two frames, so that the page never comes a frame before the card lands; a win with no card on the table, 起手 3 提 / 5 坎 or 天胡, has no flight and waits 0 as before).
// Done with element.animate on the tiles of the page as it is after the redraw (FLIP): the markup of the page is what it was without the flight, and only transform and
// opacity are animated. While it flies a tile has the class .fly (above the table, and it takes no taps); the class goes when the flight ends. A redraw in the middle of a
// flight throws the tiles away with their animations, so the page is at its end state at once. The win's copy is the one node added to the stage (.fw, aria-hidden),
// and the redraw that brings the result page removes it.
// How long: 慢 420 ms, 中 300, 快 200, 最快 100, and never longer than the wait of the event (flyGo is given that wait); the waits themselves are not changed, but for the win.
// None under prefers-reduced-motion, and none with ?anim=off in the address (for tests that read places right after an event; nothing on the page sets it).
const FLY_MS = { slow: 420, mid: 300, fast: 200 }, FLY_FASTEST = 100, FLY_LAND = 30, FLY_EASE = 'cubic-bezier(.2,.7,.3,1)';
const flyMs = () => (U.fast ? FLY_FASTEST : FLY_MS[U.speed]);
const FLY_OFF = (() => { try { return new URLSearchParams(location.search).get('anim') === 'off'; } catch (e) { return false; } })();
if (FLY_OFF) document.documentElement.classList.add('anim-off');
const flyCalm = () => FLY_OFF || !!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches);
const flyAt = (e) => { const r = e.getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, w: e.offsetWidth }; };
// before the redraw: where the card on the table is, and (the player's own meld) where each hand card is
function flySnap(type, d) {
  const st = document.getElementById('stage');
  if (['meld', 'drop', 'win', 'discard', 'flip', 'deal'].indexOf(type) < 0 || !st.animate || flyCalm()) return null;
  const cur = st.querySelector('.s.cur'), hand = {}, dk = flyDeck(st);
  if (type === 'discard' || type === 'flip' || type === 'deal') {
    // the player's own card leaves from where it was in the fan (the one played: U.gone; not found: a card of that kind; then the fan's upper middle); a flip from the 牌墩
    const own = type === 'discard' && d.p === 0 ? (U.gone && st.querySelector('.fan [data-g="' + U.gone.g + '"][data-k="' + U.gone.k + '"]')) || st.querySelector('.fan [data-t="' + d.c + '"]') : null;
    return { step2: true, own: own ? flyAt(own) : null, dk: dk ? flyAt(dk) : null };
  }
  if (type === 'meld' && d.p === 0) {
    // 手动理牌: of several copies of a card, the one that leaves its stack (laySync) is the one that flies
    const bs = !U.auto && U.lay ? laySync(U.lay, G.players[0].hand, U.gone).left.map((x) => st.querySelector('.fan [data-g="' + x.g + '"][data-k="' + x.k + '"]')).filter(Boolean) : st.querySelectorAll('.fan [data-t]');
    for (const b of bs) (hand[b.dataset.t] = hand[b.dataset.t] || []).push(flyAt(b));
  }
  return { cur: cur ? flyAt(cur) : null, node: cur, hand, had: U.mc ? U.mc[d.p] : null };
}
// after the redraw: starts the flights, answers how long they take (0: nothing flies). wait: the wait of this event in real ms
function flyGo(type, d, snap, wait) {
  if (!snap) return 0;
  if (snap.step2) return flyGo2(type, d, snap, wait);
  const st = document.getElementById('stage'), k = U.k, N = G.n, ms = type === 'win' ? flyMs() : Math.min(flyMs(), wait);
  const seats = U.phone ? (N === 3 ? [2, 1] : [3, 2, 1]) : (N === 3 ? [2, 1] : [2, 3, 1]);      // the computers in the order they are drawn in
  // the hand of seat p: the upper middle of the player's fan, a computer's card backs (phone: its name pill)
  const home = (p) => {
    const e = p === 0 ? st.querySelector('.fan') : st.querySelectorAll(U.phone ? '.pill' : '.of')[seats.indexOf(p)]; if (!e) return null;
    const at = flyAt(e); if (p === 0) at.y = e.getBoundingClientRect().top + 110 * k; at.w = 0; return at;
  };
  let n = 0;
  const fly = (el, from) => {
    if (!el || !from) return;
    const to = flyAt(el), s = from.w ? from.w / to.w : 0.5;
    const a = el.animate([{ transform: 'translate(' + ((from.x - to.x) / k).toFixed(1) + 'px,' + ((from.y - to.y) / k).toFixed(1) + 'px) scale(' + s.toFixed(2) + ')', opacity: from.w ? 1 : 0.4 }, { transform: 'none', opacity: 1 }], { duration: ms, easing: FLY_EASE });
    el.classList.add('fly'); a.onfinish = a.oncancel = () => el.classList.remove('fly'); if (a.finished) a.finished.then(a.onfinish, a.onfinish); n++;      // the promise too: WebKit can be late with the finish event
  };
  if (type === 'meld') {
    const pl = G.players[d.p], len = pl.melds.length, add = Math.max(0, Math.min(3, len, len - (snap.had == null ? len - 1 : snap.had)));
    const cols = d.p === 0 ? (U.phone ? st.querySelectorAll('.mt.col') : (st.querySelectorAll('.row')[seats.length] || st).querySelectorAll('.md'))
      : U.phone ? ((st.querySelectorAll('.pill')[seats.indexOf(d.p)] || st).parentElement || st).querySelectorAll('.mt') : (st.querySelectorAll('.row')[seats.indexOf(d.p)] || st).querySelectorAll('.md');
    const tiles = (j) => (cols.length === len && cols[j] ? [...cols[j].querySelectorAll(U.phone ? '.t' : '.s')] : []), hm = home(d.p);
    const fromHand = (t) => (snap.hand[t] && snap.hand[t].length ? snap.hand[t].shift() : hm);
    if (!add) { const j = pl.melds.findIndex((m) => m.t === d.c && (m.kind === 'ti' || m.kind === 'pao')); fly(tiles(j < 0 ? len - 1 : j).pop(), snap.cur || hm); }
    else for (let g = 0; g < add; g++) {
      const m = pl.melds[len - add + g], els = tiles(len - add + g), tab = g || !snap.cur ? -1 : m.kind === 'chi' ? m.cards.indexOf(d.c) : els.length - 1;
      els.forEach((el, i) => fly(el, i === tab ? snap.cur : fromHand(m.cards[i])));
    }
  } else if (type === 'drop') {
    const el = st.querySelector('.ds .new, .ds2 .new');
    if (el && snap.cur) { el.parentElement.animate([{ opacity: 1 }, { opacity: 1 }], { duration: ms }); fly(el, snap.cur); }      // the row is drawn at opacity .9, which would keep the tile under the table
  } else if (snap.node && !d.h.opening) {
    const c = snap.node.cloneNode(true), hm = home(d.winner); if (!hm) return 0;
    c.className = c.className.replace(/\b(hl|cur|cin|q)\b/g, '').trim() + ' fw'; c.setAttribute('aria-hidden', 'true'); st.appendChild(c);
    const at = flyAt(c);
    c.animate([{ transform: 'rotate(-4deg)' }, { transform: 'translate(' + ((hm.x - at.x) / k).toFixed(1) + 'px,' + ((hm.y - at.y) / k).toFixed(1) + 'px) rotate(-4deg) scale(.55)' }], { duration: ms, easing: FLY_EASE, fill: 'forwards' }); n++;
  }
  return n ? ms : 0;
}
// ---- 飞牌, second step: the card that is played, the card that is flipped, the deal; 翻醒 on the result page ----
//  - discard: the card on the table (.cur) flies from where it left: the player's own from its place in the fan (dragged: from where it was let go), a computer's from its
//    fan of card backs (phone: its name pill). It replaces the short slide of the card on the table (.cin), which is drawn only when nothing flies.
//  - flip: the card on the table flies out of the 牌墩 (.dkp; on the phone while the 听牌 box takes its place, out of 剩 N 张 in the top bar).
//  - deal: every card of the player's fan flies out of the 牌墩, one after another; on the desktop each computer's fan of card backs comes out of it, too (the phone has none).
//    The whole deal is over within the wait of the event: the last card starts at most DEAL_SPREAD ms after the first, and less when the wait is short.
//  - 翻醒 (祁东, result page): the 醒 card turns over (.xf), then 中 N 张 shows (.xf2): CSS; none under prefers-reduced-motion or ?anim=off (html.anim-off).
// As in the first step: FLIP on the page as it is after the redraw, only transform and opacity, .fly while flying, the waits of the game are not changed. A tile keeps its own
// transform (the fan's turn, the card's tilt): the flight is a translate and a scale put in front of it.
const DEAL_SPREAD = 360;
// the 牌墩: its stack of backs; on the phone, while the 听牌 box has its place, the 剩 N 张 of the top bar
const flyDeck = (st) => st.querySelector('.dkp') || (U.phone ? st.querySelector('.dk') : null);
function flyGo2(type, d, snap, wait) {
  const st = document.getElementById('stage'), k = U.k, N = G.n, ms = Math.min(flyMs(), wait);
  const seats = U.phone ? (N === 3 ? [2, 1] : [3, 2, 1]) : (N === 3 ? [2, 1] : [2, 3, 1]);
  const dkNow = () => { const e = flyDeck(st); return e ? flyAt(e) : null; };
  const home = (p) => {
    const e = p === 0 ? st.querySelector('.fan') : st.querySelectorAll(U.phone ? '.pill' : '.of')[seats.indexOf(p)]; if (!e) return null;
    const at = flyAt(e); if (p === 0) at.y = e.getBoundingClientRect().top + 110 * k; at.w = 0; return at;
  };
  let n = 0, end = 0;
  // a tile of the fan turns about a point far below it (transform-origin in style.css), where a scale would also move it: tiles of the fan fly at their own size
  const fly = (el, from, delay) => {
    if (!el || !from) return;
    const fan = !!el.closest('.fan'), to = flyAt(el), sc = fan ? 1 : from.w ? Math.min(1.6, Math.max(0.4, from.w / to.w)) : 0.5, base = el.style.transform || '';
    const a = el.animate([{ transform: 'translate(' + ((from.x - to.x) / k).toFixed(1) + 'px,' + ((from.y - to.y) / k).toFixed(1) + 'px) ' + base + ' scale(' + sc.toFixed(2) + ')', opacity: from.w ? 1 : 0.4 },
      { transform: 'translate(0px,0px) ' + base + ' scale(1)', opacity: 1 }], { duration: ms, delay: delay || 0, easing: FLY_EASE, fill: delay ? 'backwards' : 'none' });
    el.classList.add('fly'); a.onfinish = a.oncancel = () => el.classList.remove('fly'); if (a.finished) a.finished.then(a.onfinish, a.onfinish); n++; end = Math.max(end, (delay || 0) + ms);
  };
  if (type === 'discard' || type === 'flip') {
    const el = st.querySelector('.s.cur'); if (!el) return 0;
    fly(el, type === 'flip' ? dkNow() || snap.dk : d.p === 0 ? snap.own || home(0) : home(d.p));      // the desktop's 牌墩 steps right for 上家's card: where it is drawn now
  } else if (type === 'deal') {
    const from = dkNow(); if (!from) return 0;
    const deck = { x: from.x, y: from.y, w: 0 }, tiles = [...st.querySelectorAll('.fan [data-t]')], backs = U.phone ? [] : [...st.querySelectorAll('.of')];
    const all = backs.concat(tiles), spread = Math.max(0, Math.min(DEAL_SPREAD, wait - ms)), step = all.length > 1 ? spread / (all.length - 1) : 0;
    all.forEach((el, i) => fly(el, deck, Math.round(i * step)));
  }
  return n ? end : 0;
}
// ---- phone (portrait) layout: 480 wide virtual stage, height follows the screen ----
function T(t, cls, style) {
  const back = t == null || t < 0;
  return '<div class="t' + (back ? ' bk' : red(t) ? ' r' : '') + (cls ? ' ' + cls : '') + '"' + (style ? ' style="' + style + '"' : '') + '>' + (back ? '' : cname(t)) + '</div>';
}
function meldT(m, mine, dir) {
  let show = m.cards;
  if (m.kind === 'wei') show = [-1, -1, m.t];
  if (m.kind === 'ti') show = [-1, -1, -1, m.t];
  return '<div class="mt ' + dir + '">' + show.map((t) => T(t)).join('') + '<span class="lab2">' + KIND[m.kind] + (m.hu ? ' ' + m.hu : '') + '</span></div>';
}
function discT(i, W, right, rows) {
  const d = G.players[i].discards, per = Math.max(Math.floor(W / 26), Math.ceil(d.length / rows));
  const step = Math.min(26, (W - 26) / (per - 1)), ml = (step - 26).toFixed(1);
  let h = '';
  for (let r = 0; r < rows; r++) {
    const row = d.slice(r * per, (r + 1) * per);
    h += '<div class="ds2"' + (right ? ' style="justify-content:flex-end"' : '') + '>' + row.map((t, k) => T(t, U.lastDrop && U.lastDrop.p === i && r * per + k === d.length - 1 ? 'new' : '', k ? 'margin-left:' + ml + 'px' : '')).join('') + '</div>';
  }
  return '<div style="width:' + W + 'px" role="group" aria-label="' + NAMES[i] + '的弃牌，共 ' + d.length + ' 张">' + h + '</div>';
}
// Splits an opponent's melds into rows that fit a column W wide. Widths are estimated from the tile size
// (24 per tile) and the label, so the height of the melds area is known before anything is drawn.
function packMelds(melds, W) {
  const rows = []; let cur = [], used = 0;
  for (const m of melds) {
    const w = 24 * m.cards.length + 2 + 11 + (m.hu ? 3 + 7 * String(m.hu).length : 0) + 10;
    if (cur.length && used + 8 + w > W) { rows.push(cur); cur = []; used = 0; }
    used += (cur.length ? 8 : 0) + w; cur.push(m);
  }
  if (cur.length) rows.push(cur);
  return rows;
}
// The question 要跑 X 吗？ (paoAuto false) is asked on the bar of the 碰 question, in the same places and sizes: 跑 where 碰 is, 过 on, 吃 and 胡 off.
const PAO_SEALS = '<button class="seal" data-act="chi" disabled>吃</button><button class="seal" data-act="pao">跑</button><button class="seal" data-act="pass">过</button><button class="seal hu" data-act="hu" aria-label="胡" disabled>胡</button>';
// The opponents sit side by side across the top: 上家 · 对家 · 下家 with four players, 上家 · 下家 with three
// (wider columns, so two melds fit on a row). The lower half is the player's own hand.
function phoneHtml(P, me, t, hu, pct, hint) {
  const H = U.H, N = G.n, colW = N === 3 ? 228 : 152, side = curSide();
  const cols = N === 3 ? [[2, 8], [1, 244]] : [[3, 6], [2, 164], [1, 322]];
  const packed = {}; cols.forEach((c) => { packed[c[0]] = packMelds(P[c[0]].melds, colW); });
  const maxRows = Math.max(1, ...cols.map((c) => packed[c[0]].length)), dRows = maxRows >= 5 ? 1 : 2;
  const cTop = 40 + 50 + maxRows * 32 + 6 + dRows * 34 + 6;
  // the player's own card lies 44 lower, or as low as the player's discards (their top is 364 above the foot of the stage) let it; not at all beside six or seven melds of the player, which reach under it
  // (上家's lies 3 higher than the others: at the left end a four-card meld of the player, which is taller than the rest, can stand right under it)
  const curTop = side === 'me' && me.melds.length < 6 ? Math.max(cTop + 3, Math.min(cTop + 47, H - 488)) : side === 'left' ? cTop : cTop + 3;
  const opp = (i, left) => '<div style="position:absolute;left:' + left + 'px;top:40px;width:' + colW + 'px">' + pill(i, 'position:static;margin-bottom:6px') +
    '<div style="height:' + (maxRows * 32) + 'px">' + packed[i].map((row) => '<div style="display:flex;gap:8px;align-items:center;height:30px;margin-bottom:2px">' + row.map((m) => meldT(m, false, 'hz')).join('') + '</div>').join('') + '</div>' +
    '<div style="margin-top:6px">' + discT(i, colW, false, dRows) + '</div></div>';
  const acts = t === 'discard'
    ? '<button class="big" data-act="play" style="width:230px;height:68px"' + (U.sel ? '' : ' disabled') + '>' + (U.sel ? '打出 ' + cname(U.sel.t) : '先点一张牌') + '</button>'
    : t === 'pao' ? PAO_SEALS
    : lzSeals(t) || '<button class="seal" data-act="chi"' + (t === 'chi' ? '' : ' disabled') + '>吃</button><button class="seal" data-act="peng"' + (t === 'peng' ? '' : ' disabled') + '>碰</button><button class="seal" data-act="pass"' + (t === 'hu' || t === 'peng' || t === 'chi' ? '' : ' disabled') + '>过</button><button class="seal hu" data-act="hu" aria-label="胡"' + (t === 'hu' ? '' : ' disabled') + '>胡</button>';
  return '<div style="position:absolute;left:0;top:0;width:480px;height:38px;box-sizing:border-box;display:flex;align-items:center;gap:8px;padding:0 10px"><h1 style="margin:0;font:900 16px \'Noto Serif SC\',\'Songti SC\',serif;letter-spacing:1px">' + G.mode.name + '</h1><span class="chip">第 ' + G.round + ' 局</span><div style="flex-grow:1"></div><span class="mut dk" style="font-size:12px;white-space:nowrap">剩 <b class="gold" style="font-size:16px">' + G.deck.length + '</b> 张</span>' + arrChip(34) + '<button class="chip" data-act="fast" aria-label="电脑出牌速度：' + speedLabel() + '，点一下换一档" style="border:0;cursor:pointer;height:34px">速度：' + speedLabel() + '</button>' + menuChip(34) + '</div>' + menuDrop(42, 10, 34) +
    cols.map((c) => opp(c[0], c[1])).join('') +
    tingBox('left:' + (side === 'left' ? 72 : 8) + 'px;top:' + (cTop + 3) + 'px;width:192px', 4, '<div class="dkp" aria-hidden="true" style="position:absolute;left:70px;top:' + (cTop + 44) + 'px;width:96px;height:36px">' + (G.deck.length ? '<div class="s bk" style="width:84px;height:24px;left:0;top:10px;border-radius:5px"></div><div class="s bk" style="width:84px;height:24px;left:3px;top:5px;border-radius:5px"></div><div class="s bk" style="width:84px;height:24px;left:6px;top:0;border-radius:5px"></div>' : '') + '</div>') +
    (G.cur ? curHtml(side === 'left' ? 10 : side === 'right' ? 418 : 206, curTop, 'width:52px;height:118px;font-size:34px;padding:6px 0;') : '') +
    '<div style="position:absolute;left:' + (side === 'right' ? 206 : 280) + 'px;top:' + (cTop + 8) + 'px;width:192px"><div style="background:rgba(0,0,0,.3);border-radius:12px;padding:8px 10px;font-size:13px;line-height:1.55;min-height:20px" aria-live="polite">' + U.msg + lzNote(t) + arrNote() + svNote() + (hint ? '<br>' + hint : '') + '</div></div>' +
    '<div style="position:absolute;left:8px;bottom:300px;display:flex;gap:' + (me.melds.length > 5 ? 3 : 6) + 'px;align-items:flex-end">' + me.melds.map((m) => meldT(m, true, 'col')).join('') + '</div>' +
    '<div style="position:absolute;right:8px;bottom:296px">' + discT(0, 230, true, 2) + '</div>' +
    '<div class="fan" style="top:' + (H - 293) + 'px">' + fanHtml() + '</div>' + arrBar() +
    '<div aria-hidden="true" style="position:absolute;left:0;bottom:0;width:480px;height:108px;background:#1E3B35;box-shadow:0 -1px 0 rgba(239,234,219,.15);z-index:5"></div>' +
    '<div style="position:absolute;left:10px;bottom:18px;width:160px;z-index:6;font-size:13px"><div>胡息 <b class="gold" style="font-size:20px">' + hu + '</b> ' + (lzAuto('position:absolute;right:0;top:2px;z-index:1') || '<span class="mut">/ 起胡 ' + G.minHu + '</span>') + '</div>' +
    '<div role="img" aria-label="已有胡息 ' + hu + '，起胡线 ' + G.minHu + '" style="position:relative;height:6px;border-radius:3px;background:rgba(239,234,219,.15);margin:4px 0 6px"><div style="position:absolute;left:0;top:0;height:6px;width:' + pct + '%;border-radius:3px;background:#E8B84A"></div><div style="position:absolute;left:50%;top:-3px;width:2px;height:12px;background:#EFEADB"></div></div>' +
    '<div class="mut">' + dealerTag(0).trim() + ' ' + scoreText(me, true) + (me.dead ? ' · 死手' : '') + (me.mingpao ? ' · 明跑' : '') + lzTag() + '</div></div>' +
    '<div style="position:absolute;right:8px;bottom:12px;height:84px;display:flex;align-items:center;gap:8px;z-index:6">' + acts + '</div>';
}
// Switching rule set restarts the page (scores start from zero again), so the chip needs a second tap within 3 s.
// 换玩法 takes two taps within 3 s. After the first the chip turns red and keeps its place and size, so that nothing else in the top bar moves; the line under the bar says so and
// offers 保存并退出 (menuDrop), below the bar, where no chip of the bar was: a second tap meant for 速度 or 理牌 cannot land on it
function menuChip(h) {
  const armed = Date.now() - U.menuArm < 3000;
  return '<button class="chip" data-act="menu"' + (armed ? ' aria-label="再点一次换玩法"' : '') + ' style="border:0;cursor:pointer;height:' + h + 'px' + (armed ? ';background:#C8402A;color:#fff' : '') + '">换玩法</button>';
}
function menuDrop(top, right, h) {
  if (!(Date.now() - U.menuArm < 3000)) return '';
  return '<div class="mdrop" style="position:absolute;right:' + right + 'px;top:' + top + 'px;z-index:30;display:flex;align-items:center;gap:8px;padding:4px 4px 4px 10px;border-radius:10px;background:rgba(15,24,21,.88)">' +
    '<span style="font-size:13px;color:#EFEADB;white-space:nowrap">再点一次「换玩法」就换</span><button class="chip" data-act="svquit" aria-label="保存并退出：把这一局另存一份，回到开局页" style="border:0;cursor:pointer;height:' + h + 'px">保存并退出</button></div>';
}
// Desktop seats around the table: 对家 on top (four players only), 上家 or 对家's neighbour on the left, 下家 on the right.
function seatTop(i) {
  const pl = G.players[i];
  return '<div class="of" style="left:560px;top:30px;transform:rotate(180deg)">' + backs(handSize(pl)) + '</div>' + pill(i, 'left:730px;top:56px') +
    '<div class="row" style="right:660px;top:122px;flex-direction:row-reverse">' + pl.melds.map((m) => meldHtml(m)).join('') + '</div><div style="position:absolute;left:640px;top:122px">' + discHtml(i) + '</div>';
}
function seatLeft(i) {
  const pl = G.players[i], x = G.n === 3 ? 95 : 130;
  return '<div class="of" style="left:-34px;top:330px;transform:rotate(90deg)">' + backs(handSize(pl)) + '</div>' + pill(i, 'left:20px;top:196px') +
    '<div class="row" style="left:' + x + 'px;top:250px">' + pl.melds.map((m) => meldHtml(m)).join('') + '</div><div style="position:absolute;left:' + x + 'px;top:424px">' + discHtml(i) + '</div>';
}
function seatRight(i) {
  const pl = G.players[i], x = G.n === 3 ? 95 : 130;
  return '<div class="of" style="left:1154px;top:330px;transform:rotate(-90deg)">' + backs(handSize(pl)) + '</div>' + pill(i, 'right:20px;top:196px') +
    '<div class="row" style="right:' + x + 'px;top:250px;flex-direction:row-reverse">' + pl.melds.map((m) => meldHtml(m)).join('') + '</div><div style="position:absolute;right:' + x + 'px;top:424px">' + discHtml(i, true) + '</div>';
}
// Rebuilds the stage, then puts keyboard focus back on the same control. If that control is gone or
// disabled, focus goes to the main available action; if nothing is available yet (the computers are
// playing), it is given back as soon as the next prompt appears.
function render() {
  const st = document.getElementById('stage'), a = document.activeElement;
  let key = null;
  if (a && a !== document.body && st.contains(a)) {
    U.wantFocus = true;
    key = a.dataset.act ? '[data-act="' + a.dataset.act + '"]' : a.dataset.plan != null ? '[data-plan="' + a.dataset.plan + '"]' : a.dataset.mode ? '[data-mode="' + a.dataset.mode + '"]' : a.dataset.g != null ? '.fan [data-g="' + a.dataset.g + '"][data-k="' + a.dataset.k + '"]' : null;
  }
  const sp = st.querySelector('.panel.sp .spb'), spTop = sp ? sp.scrollTop : 0;   // the start page scrolls on a small phone: a tap on a switch redraws it, so keep the place
  draw(); svTouch();
  if (drag && drag.man) arrRebind(st);
  if (spTop) { const q = st.querySelector('.panel.sp .spb'); if (q) q.scrollTop = spTop; }
  if (!U.wantFocus) return;
  let e = key && st.querySelector(key);
  if (e && (e.disabled || (U.pending && (e.dataset.act === 'lizhi' || (e.dataset.act === 'lzauto' && a.getAttribute('aria-checked') === e.getAttribute('aria-checked')))))) e = null;      // a question has come: the focus leaves the 立直 button (or the 自动胡 switch, unless it was just pressed) for the question's main button
  for (const q of ['.ov .big', '.ov [data-plan]', '.seal.hu:not(:disabled)', '.seal:not(:disabled):not(.lz)', '.fan button:not(:disabled)']) if (!e) e = st.querySelector(q);
  if (e) e.focus({ preventScroll: true });
}
// Why 胡 is grey while 吃 / 碰 / 跑 is asked: the 胡息 bar counts only the melds on the table and the 坎 in hand (shownHu), so a full bar does not mean
// the card on the table wins. checkHu is asked, read-only, with the same conditions as Game.tryHu; nothing is said when the card could win.
function huWhy(p) {
  const me = G.players[0], cur = G.cur; if (!cur || cur.c !== p.c) return '';
  const h = checkHu(me, p.c, cur.p === 0 ? 'self' : cur.src), reach = h && h.hu >= G.minHu;
  if (reach && h.hu > me.passedHu && !me.dead && (cur.src !== 'discard' || G.huDiscard)) return '';
  const say = reach && h.hu <= me.passedHu ? '过胡了，这张胡不了' : !h && shownHu(me) >= G.minHu ? '胡息够了，但这张凑不成牌' : '这张胡不了';
  return '<br><span class="mut why" style="font-size:12px">' + say + '</span>';
}
function draw() {
  const st = document.getElementById('stage');
  if (!U.started) { st.innerHTML = U.sv ? savesHtml() : startHtml(); if (window.TUT) TUT.decorate(st); return; }
  const P = G.players, N = G.n, me = P[0], p = U.pending, t = p ? p.type : '';
  const hu = shownHu(me), pct = Math.min(100, hu / (2 * G.minHu) * 100); // the marker at 50% is the 起胡 line
  let cur = ''; const side = curSide();
  if (G.cur && !U.phone) { const at = { left: [N === 3 ? 436 : 404, 292], right: [N === 3 ? 770 : 820, 292], top: [630, 208], me: [610, 320] }[side]; cur = curHtml(at[0], at[1], 'width:60px;height:196px;font-size:38px;'); }
  let hint = '';
  if (t === 'hu') hint = (p.h.opening ? '起手 ' + (p.h.opening === '3ti' ? '3 提' : '5 坎') + '，直接胡（天胡），' : '可以胡，') + '<b class="gold">' + p.h.hu + ' 胡息</b>' + pfNote();
  if (t === 'hu' && p.also && p.also.length) hint += '<br><span class="cpn mhn">' + p.also.map((i) => NAMES[i]).join('、') + ' 也胡这张（一炮多响）</span>';
  else if (t === 'peng') hint = '要碰 <b class="gold">' + cname(p.c) + '</b> 吗？';
  else if (t === 'pao') hint = '要跑 <b class="gold">' + cname(p.c) + '</b> 吗？';
  else if (t === 'chi') hint = '要吃 <b class="gold">' + cname(p.c) + '</b> 吗？';
  if (t === 'chi' && p.plans.length > 1) hint += '<br><span class="cpn">有 ' + p.plans.length + ' 种吃法，点「吃」来选</span>';
  if (t === 'peng' || t === 'pao' || t === 'chi') hint += huWhy(p);
  if (t === 'chi' && p.plans.length === 1) hint += chiPlanHtml(p);
  else if (t === 'discard') hint = U.phone ? '轮到你打牌：点牌再按「打出」，或把牌往上划' : U.sel ? '再点一次打出 <b class="gold">' + cname(U.sel.t) + '</b>' : '轮到你打牌：点一张牌选中';
  if (U.phone) { st.innerHTML = phoneHtml(P, me, t, hu, pct, hint) + chooserHtml() + resultHtml(); return; }
  st.innerHTML =
    '<div aria-hidden="true" style="position:absolute;left:230px;top:150px;width:820px;height:400px;border-radius:50%;border:1px solid rgba(239,234,219,.12)"></div>' +
    '<div style="position:absolute;left:0;top:0;width:1280px;height:48px;box-sizing:border-box;display:flex;align-items:center;gap:10px;padding:0 20px"><h1 style="margin:0;font:900 18px \'Noto Serif SC\',\'Songti SC\',\'STSong\',\'SimSun\',serif;letter-spacing:2px">' + G.mode.name + '</h1><span class="chip">第 ' + G.round + ' 局</span>' + (G.scoring === 'fangpao' ? '<span class="chip">第 ' + (G.matches + 1) + ' 盘 · 满 ' + G.matchTarget + ' 胡结算</span>' : '') + '<span class="chip">' + G.minHu + ' 胡起胡</span><span class="chip">' + (G.huDiscard ? (G.mustHuDiscard ? '放炮必胡' : '可放炮') : '不放炮') + '</span>' + (G.xing ? '<span class="chip">翻醒</span>' : '') + '<div style="flex-grow:1"></div>' + arrChip(32) + '<button class="chip" data-act="fast" aria-label="电脑出牌速度：' + speedLabel() + '，点一下换一档" style="border:0;cursor:pointer;height:32px">速度：' + speedLabel() + '</button>' + menuChip(32) + '</div>' + menuDrop(54, 20, 32) +
    (N === 3 ? '' : seatTop(2)) + seatLeft(N === 3 ? 2 : 3) + seatRight(1) +
    // center
    '<div style="position:absolute;left:' + ((N === 3 ? 430 : 400) + (side === 'left' ? 80 : 0)) + 'px;top:356px;width:160px;text-align:center"><div class="dkp" style="position:relative;height:62px">' + (G.deck.length ? '<div class="s bk" style="width:150px;height:46px;left:0;top:12px"></div><div class="s bk" style="width:150px;height:46px;left:5px;top:6px"></div><div class="s bk" style="width:150px;height:46px;left:10px;top:0"></div>' : '') + '</div><div style="font-size:13px;color:#D9E0D8;margin-top:6px">牌墩剩 <b class="gold" style="font-size:17px">' + G.deck.length + '</b> 张</div></div>' + cur +
    '<div style="position:absolute;' + (N === 3 ? 'left:500px;top:110px;width:280px' : side === 'right' ? 'left:606px;top:300px;width:200px' : side === 'top' ? 'left:700px;top:300px;width:190px' : 'left:690px;top:300px;width:200px') + '"><div style="background:rgba(0,0,0,.3);border-radius:14px;padding:10px 14px;font-size:14px;line-height:1.6;min-height:22px" aria-live="polite">' + U.msg + lzNote(t) + arrNote() + svNote() + (hint ? '<br>' + hint : '') + '</div></div>' +
    // me
    '<div style="position:absolute;left:48px;top:540px"><div class="mut" style="font-size:12px;margin-bottom:6px">我的亮牌</div><div class="row" style="position:static">' + (me.melds.map((m) => meldHtml(m, true)).join('') || '<span class="mut" style="font-size:13px">还没有</span>') + '</div></div>' +
    '<div style="position:absolute;left:48px;top:742px;width:270px"><div style="display:flex;justify-content:space-between;font-size:13px"><span>已有胡息 <b class="gold" style="font-size:18px">' + hu + '</b></span>' + lzTag().replace('lzt"', 'lzt" style="position:absolute;left:0;top:-20px;font-size:13px"') + lzAuto('position:absolute;left:284px;top:-4px;z-index:6') + '<span class="mut">' + dealerTag(0).trim() + ' 起胡 ' + G.minHu + ' · ' + scoreText(me, true) + '</span></div>' +
    '<div role="img" aria-label="已有胡息 ' + hu + '，起胡线 ' + G.minHu + '" style="position:relative;height:8px;border-radius:4px;background:rgba(239,234,219,.15);margin-top:6px"><div style="position:absolute;left:0;top:0;height:8px;width:' + pct + '%;border-radius:4px;background:#E8B84A"></div><div style="position:absolute;left:50%;top:-4px;width:2px;height:16px;background:#EFEADB"></div></div></div>' +
    '<div style="position:absolute;right:48px;top:528px;text-align:right"><div class="mut" style="font-size:12px;margin-bottom:4px">我的弃牌</div>' + discHtml(0, true) + '</div>' +
    '<div class="fan">' + fanHtml() + '</div>' + arrBar() +
    tingBox('left:836px;top:504px;width:142px', 3, '') +
    '<div style="position:absolute;right:40px;bottom:36px;display:flex;align-items:center;gap:14px">' +
    (t === 'pao' ? PAO_SEALS : lzSeals(t) || '<button class="seal" data-act="chi"' + (t === 'chi' ? '' : ' disabled') + '>吃</button><button class="seal" data-act="peng"' + (t === 'peng' ? '' : ' disabled') + '>碰</button><button class="seal" data-act="pass"' + (t === 'hu' || t === 'peng' || t === 'chi' ? '' : ' disabled') + '>过</button><button class="seal hu" data-act="hu" aria-label="胡"' + (t === 'hu' ? '' : ' disabled') + '>胡</button>') + '</div>' +
    chooserHtml() + resultHtml();
}
// 放炮不胡罚 (冷江): what saying no to the card on the table costs, said under the 胡 question before the answer (.pfn, data-fine for test/ui.js): 30 胡 for a card
// somebody discarded, nothing while one card is left in the deck (底牌). Nothing is said about a flipped card or in 祁东 (the engine answers 0 and false there).
const pfNote = () => (G.passFine() ? '<br><span class="cpn pfn" data-fine="' + G.passFine() + '">不胡罚 ' + G.passFine() + ' 胡</span>' : G.lastCard() && G.cur && G.cur.src === 'discard' ? '<br><span class="cpn pfn" data-fine="0">底牌，不胡不罚</span>' : '');
function ask(pending) { return new Promise((res) => { U.pending = Object.assign(pending, { resolve: (v) => { U.pending = null; U.sel = null; U.chooser = false; res(v); } }); render(); }); }
const io = {
  askHu: (p, h, c, also) => p ? Promise.resolve(true) : U.lizhi && U.lizhi.auto ? lzHu(c, h, also) : ask({ type: 'hu', h, c, also }),      // 立直中 with 自动胡 on: 胡, as the 胡 button answers. also: 一炮多响, the seats that already said 胡 to this card
  askPeng: (p, c) => p ? Promise.resolve(true) : U.lizhi ? lzPass('碰', c, false) : ask({ type: 'peng', c }),      // 立直中: 过, as the 过 button answers
  askPao: (p, c, kind) => p ? Promise.resolve(true) : ask({ type: 'pao', c, kind }), // only when the game has paoAuto false; the computers always 跑
  askChi: (p, c, plans) => p ? Promise.resolve(AI.chi(G.players[p], c, plans)) : U.lizhi ? lzPass('吃', c, null) : ask({ type: 'chi', c, plans }),
  askDiscard: (p, opts) => p ? Promise.resolve(AI.discard(G.players[p], opts)) : (svAuto({ type: 'discard', p: 0 }), ask({ type: 'discard', opts })),      // 本地存档: the game is saved each time the player is asked for a card
  event: async (type, d) => {
    const n = d.p != null ? NAMES[d.p] : '';
    if (type === 'deal') { U.lastDrop = null; U.lay = null; U.mv = null; U.gone = null; }      // a new hand is laid out afresh (手动理牌)
    U.arrNote = ''; U.svNote = '';
    if (U.lzNote > 0) U.lzNote--;
    if (type === 'deal' || type === 'win' || type === 'huang') { U.lizhi = null; U.lzNote = 0; U.over = type !== 'deal'; } else lzCheck();
    if (type === 'deal') U.msg = '第 ' + G.round + ' 局，' + NAMES[d.dealer] + '坐庄，挡底 ' + cname(d.shown);
    else if (type === 'flip') U.msg = n + '从牌墩翻出 <b>' + cname(d.c) + '</b>';
    else if (type === 'discard') U.msg = n + '打出 <b>' + cname(d.c) + '</b>';
    else if (type === 'meld') U.msg = n + ' <b class="gold">' + KIND[d.kind] + '</b> ' + cname(d.c);
    else if (type === 'buzhang') U.msg = n + '补张';
    else if (type === 'drop') { U.lastDrop = { p: d.p }; U.msg = '没人要 <b>' + cname(d.c) + '</b>，落到' + n + '的弃牌'; }
    else if (type === 'win') U.msg = (d.winners ? d.winners.map((x) => NAMES[x.winner]).join('、') : NAMES[d.winner]) + ' <b class="gold">胡</b> ' + (d.h.opening ? (d.h.opening === '3ti' ? '起手 3 提' : '起手 5 坎') : cname(d.h.card));
    else if (type === 'huang') U.msg = '牌墩摸完，黄牌' + (d.pays[G.dealer] < 0 ? '，庄家' + NAMES[G.dealer] + '扣 ' + (-d.pays[G.dealer]) + ' 胡' : '');
    else if (type === 'penalty') U.msg = n + '不胡 <b>' + cname(d.c) + '</b>，<b class="gold">罚 ' + d.amount + ' 胡</b>';      // the score beside the name has dropped already
    else if (type === 'dead') U.msg = n + '无牌可打，<b class="gold">死手</b>，本局不能胡';
    const wait = type === 'drop' ? 450 : type === 'win' || type === 'huang' ? 0 : 800, snap = flySnap(type, d);
    if ((type === 'flip' || type === 'discard') && !snap) U.curIn = G.cur;      // this redraw slides the card in from its owner's side; with 飞牌 on, the card flies instead
    render(); U.curIn = null;
    const flown = flyGo(type, d, snap, U.fast ? wait / 3 : wait * SPEEDS[U.speed]); U.mc = G.players.map((pl) => pl.melds.length);
    // the result page comes when the winning card has flown: the one wait that is not main's. It is the flight's own length, so sleep, which scales, is not used
    // WebKit can start the animation a frame or two after animate() and moves it on the page's frames, so the timer can end before the copy has landed by its own
    // clock: then wait for the copy to land (at most one more flight's length) and FLY_LAND after that
    if (type === 'win' && flown) { const fw = document.querySelector('#stage .fw'), a = fw && fw.getAnimations()[0];
      await new Promise((r) => setTimeout(r, flown + FLY_LAND));
      if (a && a.playState === 'running') await Promise.race([a.finished.then(() => new Promise((r) => setTimeout(r, FLY_LAND)), () => 0), new Promise((r) => setTimeout(r, flown))]);
    } else await sleep(wait);
  }
};
// at: where a saved game stands that is being taken up (svResume): { type: 'discard' } in the middle of a round, { type: 'end' } on the result page of a finished one
async function loop(at) {
  for (;;) {
    if (!at || at.type !== 'end') {
      U.result = at ? await G.resumeRound() : await G.playRound();
      U.match = G.matchOver() ? G.settleMatch() : null;
      svAuto({ type: 'end' });
      render();
    }
    at = null;
    await new Promise((r) => { U.next = r; });
    if (U.match) { G.newMatch(); U.match = null; }
    U.result = null;
  }
}
// Tab / Shift+Tab on the start page: the button that takes the focus is brought fully into the scrolling part, its focus ring (3 px outline 2 px off: 5 stage px) and
// 1 px more included. scroll-padding asks the same of the browser, but WebKit scrolls only a button that is out of view altogether and leaves one cut at the edge (CI, 414×760
// and 375×620, Shift+Tab back to a rule set at the top). Done at once and again on the next frame, after the browser's own scroll.
function ringIn(el) {
  const sb = el && el.closest && el.closest('#stage .spb'); if (!sb) return;
  try { if (!el.matches(':focus-visible')) return; } catch (e) { /* 不认 :focus-visible 的浏览器：照样处理 */ }      // keyboard only: a tap or click does not scroll
  const g = 6 * U.k, r = el.getBoundingClientRect(), s = sb.getBoundingClientRect();
  if (r.top - g < s.top) sb.scrollTop -= (s.top - (r.top - g)) / U.k; else if (r.bottom + g > s.bottom) sb.scrollTop += (r.bottom + g - s.bottom) / U.k;
}
document.addEventListener('focusin', (e) => { const el = e.target; ringIn(el); requestAnimationFrame(() => { if (document.activeElement === el) ringIn(el); }); });
document.addEventListener('click', (e) => {
  if (Date.now() < swallowUntil && e.target.closest('.fan')) return;
  const b = e.target.closest('button'); if (!b) return;
  const act = b.dataset.act, p = U.pending;
  if (act && act.slice(0, 3) === 'sv-' && !U.started) { if (svClick(act)) return; }
  if (act === 'svquit') { svQuit(); return; }
  if (b.dataset.mode) { U.pick = b.dataset.mode; Object.assign(U, swOf(U.pick)); render(); return; }
  if (act === 'fang') { U.fang = !U.fang; render(); return; }
  if (act === 'must') { U.must = !U.must; render(); return; }
  if (act === 'ming') { U.ming = !U.ming; render(); return; }
  if (act === 'paoauto') { U.pao = !U.pao; render(); return; }
  if (act === 'multi') { U.multi = !U.multi; render(); return; }
  if (act === 'start') { U.svMsg = ''; U.over = false; setSeats(MODES[U.pick].n); U.started = true; U.gid = svGid(); G = new Game(io, { mode: U.pick, huDiscard: U.fang, mustHuDiscard: U.must, mingPao: U.ming, paoAuto: U.pao, multiHu: U.multi, xingBonus: 1 }); loop(); return; }
  if (act === 'menu') {
    if (Date.now() - U.menuArm < 3000) { location.reload(); return; }
    U.menuArm = Date.now(); render(); setTimeout(render, 3100); return;
  }
  if (act === 'next') { if (U.next) U.next(); return; }
  if (b.dataset.speed) { setSpeed(b.dataset.speed); render(); return; }
  // the table's 速度 chip goes round 慢 → 中 → 快 → 最快 (U.fast) → 慢; the wait that is running ends as it began, the next one follows the new choice
  if (act === 'fast') { if (U.fast) { U.fast = false; setSpeed('slow'); } else if (U.speed === 'fast') U.fast = true; else setSpeed(U.speed === 'slow' ? 'mid' : 'fast'); render(); return; }
  if (act === 'lizhi') { if (U.lizhi) U.lizhi = null; else if (lzCan()) U.lizhi = { sig: tingSig(G.ting(0)), auto: true }; U.lzNote = 0; render(); return; }
  if (act === 'lzauto') { if (U.lizhi) U.lizhi.auto = !U.lizhi.auto; render(); return; }
  if (act === 'back') { U.chooser = false; render(); return; }
  if (act === 'autoarr') { setAuto(!U.auto); render(); return; }
  if (act === 'tidy') { arrReset(); render(); return; }
  if (act === 'arr-l' || act === 'arr-r') { arrStep(act === 'arr-l' ? -1 : 1); return; }
  if (act === 'play') { if (p && p.type === 'discard' && U.sel) { U.gone = { g: U.sel.g, k: U.sel.k }; p.resolve(U.sel.t); } return; }
  if (b.dataset.g != null && !U.auto && U.started && b.closest('.fan')) { arrTap(b); return; }      // 手动理牌, a click that came without a pointer (keyboard)
  if (b.dataset.plan != null && p && p.type === 'chi') { p.resolve(p.plans[+b.dataset.plan]); return; }
  if (b.dataset.t != null && p && p.type === 'discard') { pickCard(b); return; }
  if (!p) return;
  if (act === 'pass' && p.type === 'hu' && U.lizhi) { U.lizhi = null; U.lzNote = 3; U.lzWhy = '放过了胡，' + lzName() + '已取消'; }      // a passed win cannot be won again for now: 立直 would only pass 吃 and 碰 for nothing
  if (act === 'hu' && p.type === 'hu') p.resolve(true);
  else if (act === 'peng' && p.type === 'peng') p.resolve(true);
  else if (act === 'pao' && p.type === 'pao') p.resolve(true);
  else if (act === 'chi' && p.type === 'chi') { if (p.plans.length === 1) p.resolve(p.plans[0]); else { U.chooser = true; render(); } }
  else if (act === 'pass' && p.type !== 'discard') p.resolve(p.type === 'chi' ? null : false);
});
// Desktop and landscape: 1280x800 stage. Portrait phone: 480 wide stage whose height follows the screen.
// Selecting a hand card. On a phone the card is then played with the 打出 button or by swiping it up;
// with a mouse or keyboard a second click on the same card plays it.
function pickCard(b) {
  const p = U.pending, t = +b.dataset.t, g = +b.dataset.g, k = +b.dataset.k;
  if (!p || p.type !== 'discard' || p.opts.indexOf(t) < 0) return;
  if (!U.phone && U.sel && U.sel.g === g && U.sel.k === k) { U.gone = { g, k }; p.resolve(t); } else { U.sel = { g, k, t }; render(); }
}
// ---- 手动理牌: taking hold of a card and moving it (see 自动理牌 above) ----
// A tap or click takes hold of the card (and selects it for 打出 when it can be played now, exactly as with 自动理牌 on); on a card that is held and cannot be played it lets go.
function arrTap(b) {
  const p = U.pending, t = +b.dataset.t, g = +b.dataset.g, k = +b.dataset.k, can = p && p.type === 'discard' && p.opts.indexOf(t) >= 0;
  const had = U.mv && U.mv.g === g && U.mv.k === k;
  U.arrNote = '';
  if (can) { U.mv = { g, k }; pickCard(b); return; }
  U.sel = null; U.mv = had ? null : { g, k }; render();
}
// what a move did: the layout, the held card (and the selected one, if it is the same card) at its new place, or the reason it was not done
function arrDone(r, hold) {
  if (r.err) { U.arrNote = arrErr(r.err); return false; }
  const same = U.sel && U.mv && U.sel.g === U.mv.g && U.sel.k === U.mv.k;
  U.lay = r.lay; U.arrNote = r.cap ? arrErr('cap') : '';
  if (hold) { U.mv = { g: r.g, k: r.k }; U.sel = same ? { g: r.g, k: r.k, t: U.sel.t } : null; } else { U.mv = null; U.sel = null; }
  return true;
}
// The table is redrawn while the others play. A card that is being dragged then goes on with the new button of the same card; if the hand changed under it, the drag is over.
function arrRebind(st) {
  const d = drag, b = st.querySelector('.fan [data-g="' + d.g + '"][data-k="' + d.k + '"]');
  if (!b || +b.dataset.t !== d.t || !U.lay) { drag = null; return; }
  d.el = b; d.base = b.style.transform;
  if (d.mode === 'arr') { b.classList.add('drg'); b.style.transform = 'translate(' + (d.dx / U.k) + 'px,' + (d.dy2 / U.k) + 'px) ' + d.base; arrShow(d, d.x + d.dx, d.y + d.dy2); }
}
function arrStep(dir) {
  if (U.auto || !U.mv || !U.lay) return;
  arrDone(layStep(U.lay, U.mv.g, U.mv.k, dir), true); render();
}
// where a card dragged to (x, y) would go: { stack: j }, { gap: j }, { out: true } (clearly past the upper edge of the fan: the swipe that plays a card) or null (nowhere: under the fan, in
// its pivot, or in the 12 px between the edge and "past the edge"). The fan is read as angles about its pivot: within 0.3 of a stack's place is that stack, the rest is the gap between two.
// The cards' heads are 320 from the pivot (a lifted stack of 4 on the phone: higher by its lift), and a card can be dropped up to 12 px above them.
function arrDropAt(x, y) {
  const fan = document.querySelector('#stage .fan'); if (!fan || !U.lay) return null;
  const r = fan.getBoundingClientRect(), n = U.lay.length, step = fanStep(n) || 9.5;
  const vx = (x - r.left) / U.k - 300, vy = (U.phone ? 330 : 364) - (y - r.top) / U.k, rad = Math.hypot(vx, vy);
  if (vy <= 0 || rad < 110) return null;
  const f = Math.atan2(vx, vy) * 180 / Math.PI / step + (n - 1) / 2, j = Math.round(f), on = j >= 0 && j < n && Math.abs(f - j) < 0.3;
  const edge = 332 + (on ? stackGeo(U.lay[j].length, Math.abs((j - (n - 1) / 2) * step))[1] : 0);
  if (rad > edge) return rad >= edge + 12 ? { out: true } : null;
  return on ? { stack: j } : { gap: Math.max(0, Math.min(n, Math.ceil(f))) };
}
// What letting go of the dragged card d at (x, y) does. 'tap': it hardly moved, so it is a tap, as with 自动理牌 on (and as there, nothing if it went up more than 6 px). Hardly: under 8 px
// with a mouse; a finger slips, so under ARR_DRAG stage px for a finger that is lifted within 300 ms (held longer it is a slow, short drag: into the gap beside the card's stack, say);
// 'move': it lies on another stack or in a gap (r: what layMove says, which may be that there is no room); 'play': it can be played now, lies past the upper edge of the fan and went
// up 40 stage px or more; '': nothing (on its own place, between the edge and past it, off the fan). When in doubt nothing is played.
const ARR_DRAG = 40;
function arrFate(d, x, y) {
  const dx = x - d.x, dy = y - d.y, p = U.pending;
  if (Math.hypot(dx, dy) < (d.finger && performance.now() - d.t0 < 300 ? ARR_DRAG * U.k : 8)) return { act: dy < -6 ? '' : 'tap' };
  const to = arrDropAt(x, y);
  if (!to) return { act: '' };
  if (to.out) return { act: -dy >= 40 * U.k && p && p.type === 'discard' && p.opts.indexOf(d.t) >= 0 ? 'play' : '' };
  const r = layMove(U.lay, d.g, d.k, to);
  return r.err === 'bad' || r.err === 'same' ? { act: '' } : { act: 'move', to, r };
}
// while a card is dragged it shows what letting go would do: the mark where it would land, or 打出 on the card itself (.ply)
function arrShow(d, x, y) {
  const f = arrFate(d, x, y);
  d.el.classList.toggle('ply', f.act === 'play');
  arrMark(d, f.act === 'move' ? f.to : null);
}
// the mark that shows, while a card is dragged, where it would land: a ring on the stack, or a bar between two stacks; red when it cannot go there
function arrMark(d, to) {
  const m = document.querySelector('#stage .fan .arm'); if (!m) return;
  const r = to ? layMove(U.lay, d.g, d.k, to) : { err: 'bad' };
  if (r.err === 'bad' || r.err === 'same') { m.className = 'arm'; return; }
  const n = U.lay.length, step = fanStep(n), at = to.stack != null ? to.stack : to.gap - 0.5;
  m.className = 'arm ' + (to.stack != null ? 'j' : 'g') + (r.err ? ' no' : '');
  m.style.transform = 'rotate(' + ((at - (n - 1) / 2) * (step || 9.5)).toFixed(1) + 'deg)' + (to.stack != null ? ' translateY(' + (-stackGeo(U.lay[to.stack].length, Math.abs((at - (n - 1) / 2) * step))[1]) + 'px)' : '');
}
document.addEventListener('keydown', (e) => {
  if (U.auto || !U.started || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.altKey || e.ctrlKey || e.metaKey) return;
  const a = document.activeElement; if (!a || !a.dataset || a.dataset.g == null || !a.closest('#stage .fan') || !U.lay) return;
  e.preventDefault();
  const g = +a.dataset.g, k = +a.dataset.k;
  if (!(U.sel && U.sel.g === g && U.sel.k === k)) U.sel = null;
  U.mv = { g, k }; arrStep(e.key === 'ArrowLeft' ? -1 : 1);
  const b = U.mv && document.querySelector('#stage .fan [data-g="' + U.mv.g + '"][data-k="' + U.mv.k + '"]'); if (b) b.focus({ preventScroll: true });
});
// Hand cards overlap, and phone browsers retarget an imprecise tap to a nearby button, which picks the
// wrong card. So pointer events on the fan are resolved by the exact touch point, and the browser's own
// click on the fan is ignored. Dragging a card upwards plays it straight away.
let drag = null, swallowUntil = 0;
const cardAt = (x, y) => { const h = document.elementFromPoint(x, y); return h && h.closest ? h.closest('.fan button:not(:disabled)') : null; };
document.addEventListener('pointerdown', (e) => {
  if (!U.auto && U.started) {      // 手动理牌: every hand card can be taken hold of, at any time
    const h = document.elementFromPoint(e.clientX, e.clientY), c = h && h.closest ? h.closest('#stage .fan button') : null;
    drag = c && U.lay ? { man: true, el: c, t: +c.dataset.t, g: +c.dataset.g, k: +c.dataset.k, x: e.clientX, y: e.clientY, base: c.style.transform, dx: 0, dy2: 0, mode: '', finger: e.pointerType !== 'mouse', t0: performance.now() } : null;
    return;
  }
  const b = U.pending && U.pending.type === 'discard' ? cardAt(e.clientX, e.clientY) : null;
  drag = b ? { el: b, t: +b.dataset.t, y: e.clientY, base: b.style.transform, dy: 0 } : null;
});
document.addEventListener('pointermove', (e) => {
  if (!drag) return;
  if (drag.man) {
    // the card follows the finger once it has moved 8 px; what letting go will do is decided there and then (arrFate), and shown (arrShow)
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.mode) { if (Math.hypot(dx, dy) < 8) return; drag.mode = 'arr'; }
    drag.dx = dx; drag.dy2 = dy; drag.el.classList.add('drg'); drag.el.style.transform = 'translate(' + (dx / U.k) + 'px,' + (dy / U.k) + 'px) ' + drag.base;
    arrShow(drag, e.clientX, e.clientY); return;
  }
  drag.dy = Math.min(0, e.clientY - drag.y);
  if (drag.dy < -6) { drag.el.style.transition = 'none'; drag.el.style.transform = drag.base + ' translateY(' + (drag.dy / U.k) + 'px)'; }
});
const endDrag = (e) => {
  if (!drag) return;
  const d = drag, p = U.pending; drag = null; swallowUntil = Date.now() + 500;
  if (d.man) {
    if (e.type !== 'pointerup') { render(); return; }
    const f = arrFate(d, e.clientX, e.clientY);
    if (f.act === 'tap') { if (d.mode) { d.el.classList.remove('drg'); d.el.style.transform = d.base; } arrTap(d.el); return; }
    if (f.act === 'play') { U.gone = { g: d.g, k: d.k }; p.resolve(d.t); return; }
    if (f.act === 'move') arrDone(f.r, false);
    render(); return;
  }
  if (e.type !== 'pointerup' || !p || p.type !== 'discard') { d.el.style.transform = d.base; return; }
  if (d.dy < -40 * U.k) { if (p.opts.indexOf(d.t) >= 0) { U.gone = { g: +d.el.dataset.g, k: +d.el.dataset.k }; p.resolve(d.t); } }      // U.gone: the card that flies to the table leaves from here
  else if (d.dy < -6) d.el.style.transform = d.base;
  else pickCard(d.el);
};
document.addEventListener('pointerup', endDrag); document.addEventListener('pointercancel', endDrag);
function fit() {
  const iw = innerWidth, ih = innerHeight, phone = iw < ih && iw < 720;
  const W = phone ? 480 : 1280, H = phone ? Math.max(836, Math.min(1100, Math.round(480 * ih / iw))) : 800;
  const k = Math.min(iw / W, ih / H), w = document.getElementById('wrap'), st = document.getElementById('stage');
  w.style.width = st.style.width = W + 'px'; w.style.height = st.style.height = H + 'px';
  w.style.transform = 'translate(' + (-W / 2 * k) + 'px,' + (-H / 2 * k) + 'px) scale(' + k + ')';
  const changed = U.phone !== phone || U.H !== H;
  U.k = k; U.phone = phone; U.H = H; st.className = phone ? 'ph' : '';
  if (changed && U.fitted) render();
  U.fitted = true;
}
addEventListener('resize', fit); if (window.visualViewport) visualViewport.addEventListener('resize', fit); fit(); render();
