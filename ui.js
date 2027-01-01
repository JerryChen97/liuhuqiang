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
// The start page's switches: 放炮 (fang), 放炮必胡 (must), 打明跑 (ming), 跑牌自动进行 (pao: whether a 跑 happens by itself), 一炮多响 (multi: a discard that several
// players can win on is won by all of them). Each starts at the value the chosen rule set has in MODES, and choosing a rule set puts all of them back to that rule set's values.
// cap: 放炮封顶, 100 or 200 胡 (paoCap; only a rule set that has it, 冷江, shows the chip; 0 for the others).
const swOf = (id) => ({ fang: !!MODES[id].huDiscard, must: !!MODES[id].mustHuDiscard, ming: !!MODES[id].mingPao, pao: !!MODES[id].paoAuto, multi: !!MODES[id].multiHu, cap: MODES[id].paoCap || 0 });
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
// 电脑难度: levels.js (loaded before this file). Chosen on the start page, not a rule (choosing a rule set leaves it alone) and not part of a save: a saved game goes on with
// the level that is chosen now. Remembered in localStorage like the speed; anything there that is not a level, and a new player: LEVEL_DEFAULT.
const LEVEL_KEY = 'hnzp.level.v1';
U.level = (() => { let raw = null; try { raw = localStorage.getItem(LEVEL_KEY); } catch (e) { /* 当作没选过 */ } return levelOf(raw); })();
function setLevel(s) { U.level = levelOf(s); try { localStorage.setItem(LEVEL_KEY, U.level); } catch (e) { /* 不可用就只在本次页面里记着 */ } }
// ---- 横屏 / 竖屏: the button that lays the table sideways on a phone held upright, for a phone whose own turning is off (and for 微信, where a page cannot ask for it) ----
// U.side: what the player chose with it (on the start page or at the table), remembered in localStorage like the speed (not available: only for this page; anything else there: off).
// U.port: the screen is an upright phone's, the only one that has the button: a screen that is wide itself gives the sideways layout without it, whatever was chosen.
// U.turned: both, so the table is the sideways one (U.land) and fit() turns it. Everything that compares places on the screen with places on the table goes through ptOf and boxOf.
const SIDE_KEY = 'hnzp.side.v1';
U.side = (() => { let raw = null; try { raw = localStorage.getItem(SIDE_KEY); } catch (e) { /* 当作没选过 */ } return raw === 'on'; })();
function setSide(on) { U.side = !!on; try { localStorage.setItem(SIDE_KEY, U.side ? 'on' : 'off'); } catch (e) { /* 不可用就只在本次页面里记着 */ } fit(); }
// where a pointer event is, and the box of an element, as the table sees them (VIEW.turnPt, view.js): the screen's own numbers unless the table is turned
const ptOf = (e) => (U.turned ? VIEW.turnPt(e.clientX, e.clientY, innerHeight) : { x: e.clientX, y: e.clientY });
const boxOf = (el) => { const r = el.getBoundingClientRect(); return U.turned ? VIEW.turnBox(r, innerHeight) : r; };
const sideBtn = (style) => (!U.port ? '' : '<button class="chip sdb" data-act="side" aria-label="' + (U.side ? '竖屏：把牌桌转回来' : '横屏：把牌桌横过来，不用开手机的自动旋转') + '" style="' + style + '">' +
  '<svg aria-hidden="true" width="20" height="16" viewBox="0 0 20 16"><rect ' + (U.side ? 'x="5.5" y="1" width="9" height="14"' : 'x="2" y="3.5" width="16" height="9"') + ' rx="2"/></svg>' + (U.side ? '竖屏' : '横屏') + '</button>');
// ---- 自动理牌 / 手动理牌: arrange.js (loaded before this file). Its state on U is set up here, where U is ----
U.auto = (() => { let raw = null; try { raw = localStorage.getItem(ARR_KEY); } catch (e) { /* 当作没选过 */ } return raw !== 'manual'; })();
U.lay = null; U.mv = null; U.gone = null; U.arrNote = '';
U.flipHid = false;      // the card on the table is a forced 偎 / 提 that was never drawn (io.event)
function S(t, o) {
  o = o || {}; const back = t == null || t < 0, cls = ['s'];
  if (back) cls.push('bk'); else if (red(t)) cls.push('r');
  if (o.cls) cls.push(o.cls);
  const tag = o.btn ? 'button' : 'div';
  const attr = (o.style ? ' style="' + o.style + '"' : '') + (o.btn ? ' data-t="' + t + '" data-g="' + o.g + '" data-k="' + o.k + '" aria-label="' + cname(t) + '"' + (o.dis ? ' disabled' : '') : '');
  const inner = back ? '' : '<span>' + face(t) + '</span>' + (o.two ? '<span class="u">' + face(t) + '</span>' : '');
  return '<' + tag + ' class="' + cls.join(' ') + '"' + attr + '>' + inner + '</' + tag + '>';
}
// the card a 吃 took (t of its first group, see Game.react) wears a gold ring (.tk) on the table, so everyone sees what was taken; old saves have none
const chiTk = (m) => (m.kind === 'chi' && m.t >= 0 ? m.cards.indexOf(m.t) : -1);
function meldHtml(m, mine) {
  let show = m.cards; const tk = chiTk(m);
  if (m.kind === 'wei') show = [-1, -1, m.t];
  if (m.kind === 'ti') show = [-1, -1, -1, m.t];
  return '<div class="md">' + show.map((t, i) => S(t, i === tk ? { cls: 'tk' } : null)).join('') + '<div class="lab">' + KIND[m.kind] + (m.hu ? ' ' + m.hu + '胡' : '') + '</div></div>';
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
const scoreText = (pl, full) => SCORE_VIEW[G.scoring].score(pl, full);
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
  return groups.map((g) => '<div class="md">' + g.cards.map((t) => S(t, { cls: t === mark && left-- > 0 ? 'hl' : '' })).join('') + '<div class="lab">' + KIND[g.kind] + '</div><div class="lab ' + (g.hu ? 'gold' : '') + '" style="font-size:15px;font-weight:700;margin-top:2px">' + g.hu + '胡</div></div>').join('');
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
    '　本局 <b class="gold" style="font-size:26px">' + x.unit + '</b> 胡' + (mt.paoCapped ? '（放炮封顶）' : G.cap && x.unit >= G.cap && !mt.names.some((n) => n.id === 'di') ? '（封顶）' : '') + '</div>' +
    '<div class="mut" style="margin-top:4px;font-size:13px">' + (r.src === 'discard' ? NAMES[r.from] + ' 放炮，扣 ' + (-x.pays[r.from]) + ' 胡息' : '另外' + cn + '家不扣胡息') + '</div></div>';
}
// 祁东 囤 × 番, spelled out: 胡息 = 囤, the 醒 adds 囤, each 名堂 with its 番, then (囤 + 醒) × 番 = one share and who pays it.
// The numbers are the engine's (qd); the data- attributes carry them for test/ui.js. An opening 3 提 / 5 坎 has no winning card.
function qdPart(x, r) {
  const q = x.qd, N = G.n;
  const calc = (q.xingTun ? '(' + q.tun + ' + ' + q.xingTun + ')' : q.tun + ' 囤') + ' × ' + q.fan + ' 番 = <b class="gold" style="font-size:26px">' + q.unit + '</b>';
  return '<div><div class="row" style="position:static;gap:18px">' + groupsHtml(x.h.groups, x.h.card) + '</div>' +
    '<div class="qd" data-hu="' + q.hu + '" data-tun="' + q.tun + '" data-xing="' + q.xingTun + '" data-fan="' + q.fan + '" data-unit="' + q.unit + '" style="margin-top:18px;font-size:15px;line-height:2;max-width:560px">' +
    '<div>合计 <b class="gold" style="font-size:26px">' + q.hu + '</b> 胡息 = <b class="gold">' + q.tun + '</b> 囤' + (x.xing ? '　翻醒 <b class="xf">' + dname(x.xing.card) + '</b>，<span class="xf2">中 ' + x.xing.count + ' 张</span>' + (q.xingTun ? ' <span class="gold xf2">+' + q.xingTun + ' 囤</span>' : '') : '') + '</div>' +
    '<div>名堂 ' + (q.names.length ? q.names.map((n) => '<span class="chip mtn" style="white-space:nowrap;color:#E8B84A">' + n.name + ' ' + n.fan + ' 番</span>').join(' ') + (q.names.length > 1 ? ' 共 ' + q.fan + ' 番' : '') : '<span class="mut">没有，算 1 番</span>') + '</div>' +
    '<div class="qdc">' + calc + '　' + (r.src === 'discard' ? NAMES[r.from] + ' 付 <b class="gold">' + ((N - 1) * q.unit) + '</b> 分（' + q.unit + ' × ' + (N - 1) + '）' : '每家付 <b class="gold">' + q.unit + '</b> 分') + '</div></div></div>';
}
const qdTable = (r) => '<table style="border-collapse:collapse;min-width:260px"><thead><tr><th>玩家</th><th>本局</th><th>累计</th></tr></thead><tbody>' +
  G.players.map((_, i) => '<tr><td>' + NAMES[i] + (i === r.winner ? ' <span class="zh">下局庄</span>' : '') + (r.ting && r.ting[i] ? ' <span class="mut">听牌</span>' : '') + '</td><td' + (r.pays[i] > 0 ? ' class="gold"' : '') + '>' + (r.pays[i] > 0 ? '+' : '') + r.pays[i] + '</td><td>' + G.players[i].score + '</td></tr>').join('') + '</tbody></table>';
// 一炮多响: several players won the same discard (r.winners, in seat order from the discarder's next seat; the first is the next dealer). One table with everybody's
// change for the round on top (it is what the round comes to, so it is in view without scrolling), then every winner's hand and sum, one under the other: .mw, with the
// winner's seat, share and gain in data- attributes for test/ui.js. The hands do not all fit on a phone, so .mrb scrolls inside the panel and the button stays under it.
function multiHtml(r) {
  const v = SCORE_VIEW[G.scoring], n = r.winners.length;
  return '<div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 18px;margin-bottom:14px"><h2 style="margin:0;white-space:nowrap;font:900 56px ' + SERIF + ';color:#E8B84A;letter-spacing:6px">一炮多响</h2>' +
    '<span class="mut">' + NAMES[r.from] + ' 打出 ' + dname(r.h.card) + '，' + ['', '', '两', '三'][n] + '家同胡</span></div>' +
    '<div class="mres">' + v.table(r) + r.winners.map((x) => '<div class="mw" data-w="' + x.winner + '" data-unit="' + x.unit + '" data-gain="' + x.pays[x.winner] + '" data-loss="' + (-x.pays[r.from]) + '">' +
      '<div class="mwh"><b class="gold">' + NAMES[x.winner] + ' 胡了</b>' + (x.winner === r.winner ? ' <span class="zh">下局庄</span>' : '') + ' <span class="mut">+' + x.pays[x.winner] + v.unit + '</span></div>' + v.part(x, r) + '</div>').join('') + '</div>' + v.banner();
}
function resultHtml() {
  const r = U.result; if (!r) return '';
  const v = SCORE_VIEW[G.scoring];
  let body;
  if (r.type === 'huang') body = '<h2 style="margin:0 0 12px;font:900 56px ' + SERIF + '">黄牌</h2><p class="mut" style="margin:0 0 24px">' + v.huang(r) + '</p>' + v.huangMore(r);
  else if (r.winners) return '<div class="ov"><div class="panel mr" style="max-height:' + (U.H - (U.phone ? 64 : 100)) + 'px"><div class="mrb">' + multiHtml(r) + '</div><div class="act"><button class="big" data-act="next">' + (U.match ? '下一盘' : '下一局') + '</button></div></div></div>';
  else {
    const w = r.winner, win = '<h2 style="margin:0;white-space:nowrap;font:900 56px ' + SERIF + ';color:#E8B84A;letter-spacing:6px">' + (w === 0 ? '胡了' : NAMES[w] + ' 胡了') + '</h2>';
    body = v.win(r, win);
  }
  return '<div class="ov"><div class="panel">' + body + '<div class="act"><button class="big" data-act="next">' + (U.match ? '下一盘' : '下一局') + '</button></div></div></div>';
}
// 算分 as the page shows it, one entry per value of Game's `scoring` (engine.js SCORERS). G is the game in play; m (rules) is a rule set of MODES, before a game starts.
//   score(pl, full)  a seat's running score (full: the long form under the player's own hand)
//   unit             after a winner's gain on the 一炮多响 page
//   part(x, r) / table(r) / banner()  one winner's hand and sum / everybody's change / the end of a match (r: the result, x: it or one of its winners)
//   huang(r) / huangMore(r)  the sentence of a drawn round / what follows it
//   win(r, win)      the page of one winner under its heading
//   chip()           the chip of the top bar (desktop) that says how the game is scored, or ''
//   rules(m)         the start page's line 算分：…
const SCORE_VIEW = {
  // 囤 × 番 (祁东) shows running points
  share: {
    score: (pl) => (pl.score > 0 ? '+' : '') + pl.score + ' 分',
    unit: ' 分',
    part: (x, r) => qdPart(x, r), table: (r) => qdTable(r), banner: () => '',
    // 未听罚符 (engine.js SCORERS.share.huang): r.ting is there only when somebody paid, then the table shows who paid whom
    huang: (r) => '牌墩摸完没有人胡，庄家不变。' + (r.ting ? '未听罚符：没听牌的给每家听牌的各 1 分。' : ''), huangMore: (r) => (r.ting ? qdTable(r) : ''),
    win(r, win) {
      const w = r.winner, cn = ['', '', '两', '三'][G.n - 1], op = r.h.opening;
      const how = r.src === 'discard' ? NAMES[r.from] + ' 放炮，一人付' + cn + '份' : (op ? '' : r.from === w ? '自摸，' : NAMES[r.from] + ' 翻出，') + cn + '家各付一份';
      return '<div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 18px;margin-bottom:20px">' + win + '<span class="mut">' + (op ? '起手 ' + (op === '3ti' ? '3 提' : '5 坎') + '，直接胡' : '胡 ' + dname(r.h.card)) + ' · ' + how + '</span></div>' +
        '<div class="res" style="display:flex;gap:40px;align-items:flex-start">' + qdPart(r, r) + qdTable(r) + '</div>';
    },
    chip: () => '',
    rules: () => '囤 × 番。天胡、地胡、黑胡、大红 5 番，一点红、全大、全小、碰碰胡 3 番，两立直、自摸 2 番。黄牌时没听牌的给每家听牌的各 1 分。'
  },
  // 放炮罚 (冷江) shows the 胡息 of the running match (full: with the 100 to reach)
  fangpao: {
    score: (pl, full) => (full ? '本盘 ' + pl.score + ' / ' + G.matchTarget + ' 胡' : pl.score + ' 胡'),
    unit: ' 胡',
    part: (x, r) => fpPart(x, r), table: (r) => fpTable(r), banner: () => fpBanner(),
    huang: (r) => (r.pays[G.dealer] < 0 ? '牌墩摸完没有人胡，庄家（' + NAMES[G.dealer] + '）扣 ' + (-r.pays[G.dealer]) + ' 胡息，庄家不变。' : '牌墩摸完没有人胡，庄家不变。'),
    huangMore: (r) => fpTable(r) + fpBanner(),
    win(r, win) {
      const w = r.winner, how = r.src === 'discard' ? NAMES[r.from] + ' 放炮' : r.from === w ? '自摸' : NAMES[r.from] + ' 翻出（堂出）';
      return '<div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 18px;margin-bottom:20px">' + win + '<span class="mut">胡 ' + dname(r.h.card) + ' · ' + how + '</span></div>' +
        '<div class="res" style="display:flex;gap:40px;align-items:flex-start">' + fpPart(r, r) + fpTable(r) + '</div>' + fpBanner();
    },
    chip: () => '<span class="chip">第 ' + (G.matches + 1) + ' 盘 · 满 ' + G.matchTarget + ' 胡结算</span>',
    rules: (m) => '放炮罚，胡息累计满 ' + m.matchTarget + ' 胡结算。' + (U.fang ? '放炮一手最多 ' + U.cap + ' 胡' + (U.cap > 100 ? '，地胡带名堂也算 ' + U.cap : '，地胡也是') + '。' : '') + (m.passPenalty ? (U.fang ? (U.must ? '底牌可不胡；' : '能胡不胡罚 ' + m.passPenalty + ' 胡（底牌免罚）；') : '') + '黄牌庄家罚 ' + m.huangPenalty + ' 胡。' : '')
  }
};
// ---- 本地存档: saves.js (loaded before this file). Its state on U is set up here, where U is ----
U.sv = null; U.svNote = ''; U.svSaid = false; U.svMsg = '';
U.gid = null;
function startHtml() {
  const m = MODES[U.pick];
  const modes = Object.keys(MODES).map((id) => { const x = MODES[id]; return '<button class="mode' + (id === U.pick ? ' on' : '') + '" data-mode="' + id + '" aria-pressed="' + (id === U.pick) + '"><b>' + x.name + '</b><small>' + x.n + ' 人 · 每人 ' + x.deal + ' 张 · ' + x.minHu + ' 胡起胡</small></button>'; }).join('');
  // sp: with the four switches the page can be taller than a small phone's stage. The panel is a column (max-height: the stage less 14 above and below and the panel's padding at the top;
  // the padding at the bottom is the buttons' own): .spb, everything down to the last line, scrolls inside it, and .stk, the buttons (新手教程, 开始), stays under it and is always in view.
  // The buttons are not position:sticky: in the scaled stage WebKit puts a sticky bar in the wrong place (test/ui.js, start switches).
  // The sentences follow the switches. With 放炮必胡 on a discard that wins wins without a question, so the third one leaves 胡 out of what the player decides;
  // with 跑牌自动进行 off a 跑 is asked, so the third one moves 跑 from what happens by itself to what the player decides.
  return '<div class="ov"><div class="panel sp" style="max-width:640px;max-height:' + (U.H - (U.phone ? 46 : 64)) + 'px"><div class="spb"><h1 style="margin:0 0 6px;font:900 44px \'Noto Serif SC\',\'Songti SC\',\'STSong\',\'SimSun\',serif;letter-spacing:6px">湖南字牌</h1><p class="mut" style="margin:0 0 16px">你对电脑 · 先选一种玩法 · v0.2</p>' + sideBtn('right:8px;top:6px') + svRow() +
    '<div class="modes">' + modes + '</div>' +
    '<ul style="margin:0 0 14px;padding-left:20px;line-height:1.9;font-size:15px"><li>' + m.n + ' 人，每人 ' + m.deal + ' 张，庄家 ' + (m.deal + 1) + ' 张；牌只能打出，翻出的牌不进手。</li><li>胡息满 <b class="gold">' + m.minHu + '</b> 且全部成牌就能胡' + (U.fang ? (U.must ? '；别人打出的牌能胡就必须胡（放炮必胡）。' : '，别人打出的牌也能胡（放炮）。') + (U.fang && U.multi ? '一张打出的牌几家都能胡，就一起胡（一炮多响）。' : '') : '，只能胡牌墩翻出来的牌。') + '</li><li>' + (U.pao ? '偎、提、跑自动进行；吃、碰' : '偎、提自动进行；跑、吃、碰') + (U.fang && U.must ? '' : '、胡') + '由你决定。</li><li>' + (U.ming ? '打出别人已经偎了的牌' + (m.mingPaoOnDiscard ? '' : '（让对方成跑）') + '之后，本局不能再吃、碰（打明跑）。' : '不打明跑。') + '</li><li>打牌：' + (U.phone ? '点一张牌选中，再按「打出」，或把牌往上划。' : '点一张牌选中，再点一次打出。') + '</li><li>算分：' + SCORE_VIEW[m.scoring].rules(m) + '</li></ul>' +
    '<div class="togs"><button class="chip tog" data-act="fang" role="switch" aria-checked="' + U.fang + '">别人打出的牌也能胡（放炮）：' + (U.fang ? '开' : '关') + '</button>' +
    // 放炮必胡 means something only while 放炮 is on: with 放炮 off the switch is not drawn at all (it keeps its value for when 放炮 is turned on again)
    (U.fang ? '<button class="chip tog" data-act="must" role="switch" aria-checked="' + U.must + '">放炮必胡：' + (U.must ? '开' : '关') + '</button>' : '') +
    // 一炮多响 is about discards that are won on, so like 放炮必胡 it is drawn only while 放炮 is on (and keeps its value)
    (U.fang ? '<button class="chip tog" data-act="multi" role="switch" aria-checked="' + U.multi + '">一炮多响：' + (U.multi ? '开' : '关') + '</button>' : '') +
    // 放炮封顶 (冷江): one of two numbers, so a chip that says which one is on and changes to the other when tapped; about discards too, so drawn only while 放炮 is on
    (U.fang && U.cap ? '<button class="chip tog" data-act="cap" aria-label="放炮封顶 ' + U.cap + ' 胡，点一下换成 ' + (U.cap === 100 ? 200 : 100) + '">放炮封顶：' + U.cap + '</button>' : '') +
    '<button class="chip tog" data-act="ming" role="switch" aria-checked="' + U.ming + '">打明跑：' + (U.ming ? '开' : '关') + '</button>' +
    // 跑牌自动进行 does not depend on 放炮: it is on the page whatever the other switches say
    '<button class="chip tog" data-act="paoauto" role="switch" aria-checked="' + U.pao + '">跑牌自动进行：' + (U.pao ? '开' : '关') + '</button></div>' +
    // 电脑出牌速度: one of three, not a rule (choosing a rule set leaves it alone). Each button has its own data-act so that render() gives the focus back to the one that was pressed
    '<div class="spd" role="group" aria-label="电脑出牌速度"><span>电脑出牌速度</span>' + Object.keys(SPEEDS).map((k) => '<button class="chip tog" data-act="spd-' + k + '" data-speed="' + k + '" aria-pressed="' + (U.speed === k) + '">' + SPEED_NAME[k] + '</button>').join('') + '</div>' +
    // 电脑难度: not a rule either (levels.js)
    '<div class="spd lvl" role="group" aria-label="电脑难度"><span>电脑难度</span>' + Object.keys(LEVELS).map((k) => '<button class="chip tog" data-act="lvl-' + k + '" data-level="' + k + '" aria-pressed="' + (U.level === k) + '">' + LEVELS[k].name + '</button>').join('') + '</div>' +
    // 牌面: not a rule either (faces.js). 汉字 or 数字, the international faces: 1..10 for the small cards, I..X for the big ones
    '<div class="spd fcs" role="group" aria-label="牌面"><span>牌面</span>' + Object.keys(FACES).map((k) => '<button class="chip tog" data-act="face-' + k + '" data-face="' + k + '" aria-pressed="' + (FACE === k) + '">' + FACES[k] + (k === 'intl' ? ' <span class="fsm">' + faceSvg(0) + faceSvg(10) + '</span>' : '') + '</button>').join('') + '</div>' +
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
// ---- 听牌 hint: ting.js (loaded before this file) ----
// ---- 立直: lizhi.js (loaded after this file) ----
// ---- the card on the table lies toward the seat that flipped or played it ----
// G.cur.p is that seat. curSide: 'me', 'right' (下家), 'left' (上家) or 'top' (对家, four players only); '' with no card on the table.
// Desktop (draw): the card leaves the middle (610, 292) for 上家 at the left end of the free middle of the table, 下家 at its right end, 对家 up under its discards, the player's own
// lower, just above the hand. The middle has no room for the 牌墩, the message and a card at either end at once, so the 牌墩 steps right for 上家's card and the message steps left
// for 下家's (and 10 px right, 10 px narrower, for 对家's); with three players the message is at the top and only the 牌墩 steps.
// Phone (phoneHtml): the strip between the opponents and the player is one card high, so an opponent's card moves along it: left end under 上家's column, right end under 下家's,
// between the two boxes for 对家. The player's own leaves the strip and lies just above the player's own hand. The 听牌 box steps right for 上家's card and the message
// steps left for 下家's; neither changes size. Behind the card and its owner's part of the table lies one gold shape (laneHtml), so the card is seen to belong to that seat.
// The card slides in from its owner's side (.cin in style.css: 180 ms, 90 ms on 最快, none under prefers-reduced-motion) only on the redraw of the flip / discard event itself
// (U.curIn, set in io.event): any other redraw, and a table set up without that event, draws it at rest. The waits of the game are not changed.
const curSide = () => { const c = G.cur; return !c ? '' : c.p === 0 ? 'me' : c.p === 1 ? 'right' : c.p === G.n - 1 ? 'left' : 'top'; };
const CUR_FROM = { left: [-44, 0], right: [44, 0], top: [0, -40], me: [0, 40] };
function curHtml(x, y, size) {
  const side = curSide(), slide = U.curIn === G.cur, f = U.phone && !U.land ? [0, side === 'me' ? 40 : -40] : CUR_FROM[side];
  return S(G.cur.c, { two: true, cls: 'hl cur' + (slide ? ' cin' + (U.fast ? ' q' : '') : ''), style: 'left:' + x + 'px;top:' + y + 'px;' + size + 'transform:rotate(-4deg)' + (slide ? ';--cx:' + f[0] + 'px;--cy:' + f[1] + 'px' : '') });
}
// ---- 飞牌: fly.js (loaded before this file) ----
// ---- phone (portrait) layout: 480 wide virtual stage, height follows the screen ----
function T(t, cls, style) {
  const back = t == null || t < 0;
  return '<div class="t' + (back ? ' bk' : red(t) ? ' r' : '') + (cls ? ' ' + cls : '') + '"' + (style ? ' style="' + style + '"' : '') + '>' + (back ? '' : face(t)) + '</div>';
}
function meldT(m, mine, dir) {
  let show = m.cards; const tk = chiTk(m);
  if (m.kind === 'wei') show = [-1, -1, m.t];
  if (m.kind === 'ti') show = [-1, -1, -1, m.t];
  return '<div class="mt ' + dir + '">' + show.map((t, i) => T(t, i === tk ? 'tk' : '')).join('') + '<span class="lab2">' + KIND[m.kind] + (m.hu ? ' ' + m.hu + '胡' : '') + '</span></div>';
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
    const w = 24 * m.cards.length + 2 + 11 + (m.hu ? 3 + 7 * String(m.hu).length + 11 : 0) + 10;      // label 碰 3胡: 胡 is 11 px
    if (cur.length && used + 8 + w > W) { rows.push(cur); cur = []; used = 0; }
    used += (cur.length ? 8 : 0) + w; cur.push(m);
  }
  if (cur.length) rows.push(cur);
  return rows;
}
// The question 要跑 X 吗？ (paoAuto false) is asked on the bar of the 碰 question, in the same places and sizes: 跑 where 碰 is, 过 on, 吃 and 胡 off.
const PAO_SEALS = '<button class="seal" data-act="chi" disabled>吃</button><button class="seal" data-act="pao">跑</button><button class="seal" data-act="pass">过</button><button class="seal hu" data-act="hu" aria-label="胡" disabled>胡</button>';
// The gold shape that ties the card on the table to its owner (phone): the owner's part of the table and, out of it, a tongue as wide as the card with the card in it. x0 x1 y0 y1: the owner's
// part; cx: the middle of the card; ty: how far the tongue reaches (below the part for an opponent, above it for the player). One outline with round corners; where the tongue
// runs along the side of the part there is no corner between them. It lies behind everything but the background and takes no taps. With no card on the table it is empty: the
// svg stays, so a redraw (morph.js) finds every other node where it was.
const LANE_HALF = 32;
function laneHtml(l) {
  let d = '', pts = l && l.pts;
  if (l && !pts) {
    const up = l.ty < l.y0, a = up ? l.y1 : l.y0, b = up ? l.y0 : l.y1;      // a: the far edge of the part, b: the edge the tongue leaves
    const L = Math.max(l.x0, l.cx - LANE_HALF), R = Math.min(l.x1, l.cx + LANE_HALF);
    pts = [[l.x0, a], [l.x1, a]];
    if (R < l.x1) pts.push([l.x1, b], [R, b]);
    pts.push([R, l.ty], [L, l.ty]);
    if (L > l.x0) pts.push([L, b], [l.x0, b]);
  }
  if (pts) {
    // each corner is cut 12 short on both sides and rounded over it (less where a side is short)
    const n = pts.length, at = (p, q) => { const w = Math.hypot(q[0] - p[0], q[1] - p[1]), c = Math.min(12, w / 2) / w; return (p[0] + (q[0] - p[0]) * c).toFixed(1) + ' ' + (p[1] + (q[1] - p[1]) * c).toFixed(1); };
    d = pts.map((p, i) => (i ? 'L' : 'M') + at(p, pts[(i + n - 1) % n]) + 'Q' + p[0] + ' ' + p[1] + ' ' + at(p, pts[(i + 1) % n])).join('') + 'Z';
  }
  return '<svg class="ln" aria-hidden="true" width="' + (U.land ? U.W : 480) + '" height="' + U.H + '">' + (d ? '<path d="' + d + '"/>' : '') + '</svg>';
}
// what the player can press at the foot of the table, on the phone either way up: 打出 on the player's turn, else 吃 碰 过 胡 (or 跑, 立直)
const phoneActs = (t) => t === 'discard'
    ? '<button class="big" data-act="play" style="width:230px;height:68px"' + (U.sel ? '' : ' disabled') + '>' + (U.sel ? '打出 ' + dname(U.sel.t) : '先点一张牌') + '</button>'
    : t === 'pao' ? PAO_SEALS
    : lzSeals(t) || '<button class="seal" data-act="chi"' + (t === 'chi' ? '' : ' disabled') + '>吃</button><button class="seal" data-act="peng"' + (t === 'peng' ? '' : ' disabled') + '>碰</button><button class="seal" data-act="pass"' + (t === 'hu' || t === 'peng' || t === 'chi' ? '' : ' disabled') + '>过</button><button class="seal hu" data-act="hu" aria-label="胡"' + (t === 'hu' ? '' : ' disabled') + '>胡</button>';
// The opponents sit side by side across the top: 上家 · 对家 · 下家 with four players, 上家 · 下家 with three
// (wider columns, so two melds fit on a row). The lower half is the player's own hand.
function phoneHtml(P, me, t, hu, pct, hint) {
  const H = U.H, N = G.n, colW = N === 3 ? 228 : 152, side = curSide();
  const cols = N === 3 ? [[2, 8], [1, 244]] : [[3, 6], [2, 164], [1, 322]];
  const packed = {}; cols.forEach((c) => { packed[c[0]] = packMelds(P[c[0]].melds, colW); });
  const maxRows = Math.max(1, ...cols.map((c) => packed[c[0]].length)), dRows = maxRows >= 5 ? 1 : 2;
  const cTop = 40 + 50 + maxRows * 32 + 6 + dRows * 34 + 6;
  // the player's own card lies just above the player's discards (their top is 364 above the foot of the stage), or, with six or seven melds, which reach under it, above those (417)
  // (上家's lies 3 higher than the others: at the left end a four-card meld of the player, which is taller than the rest, can stand right under it)
  const curTop = side === 'me' ? Math.max(cTop + 3, H - (me.melds.length < 6 ? 488 : 542)) : side === 'left' ? cTop : cTop + 3, curX = side === 'left' ? 10 : side === 'right' ? 418 : 206;
  // the player's part starts above the player's melds (they reach 417 above the foot), but under the longest message box (it ends 153 below cTop)
  const own = cols.find((c) => G.cur && c[0] === G.cur.p);
  const lane = !G.cur ? null : own ? { x0: own[1] - 4, x1: own[1] + colW + 4, y0: 39, y1: cTop - 3, cx: curX + 26, ty: curTop + 126 } : { x0: 3, x1: 477, y0: me.melds.length ? Math.min(H - 370, Math.max(H - 424, cTop + 156)) : H - 370, y1: H - 96, cx: curX + 26, ty: curTop - 7 };
  const opp = (i, left) => '<div style="position:absolute;left:' + left + 'px;top:40px;width:' + colW + 'px">' + pill(i, 'position:static;margin-bottom:6px') +
    '<div style="height:' + (maxRows * 32) + 'px">' + packed[i].map((row) => '<div style="display:flex;gap:8px;align-items:center;height:30px;margin-bottom:2px">' + row.map((m) => meldT(m, false, 'hz')).join('') + '</div>').join('') + '</div>' +
    '<div style="margin-top:6px">' + discT(i, colW, false, dRows) + '</div></div>';
  const acts = phoneActs(t);
  return '<div style="position:absolute;left:0;top:0;width:480px;height:38px;box-sizing:border-box;display:flex;align-items:center;gap:8px;padding:0 10px"><h1 style="margin:0;font:900 16px \'Noto Serif SC\',\'Songti SC\',serif;letter-spacing:1px">' + G.mode.name + '</h1><span class="chip">第 ' + G.round + ' 局</span><div style="flex-grow:1"></div><span class="mut dk" style="font-size:12px;white-space:nowrap">剩 <b class="gold" style="font-size:16px">' + G.deck.length + '</b> 张</span>' + arrChip(34) + '<button class="chip" data-act="fast" aria-label="电脑出牌速度：' + speedLabel() + '，点一下换一档" style="border:0;cursor:pointer;height:34px">速度：' + speedLabel() + '</button>' + menuChip(34) + '</div>' + menuDrop(42, 10, 34) + laneHtml(lane) +
    cols.map((c) => opp(c[0], c[1])).join('') +
    tingBox('left:' + (side === 'left' ? 72 : 8) + 'px;top:' + (cTop + 3) + 'px;width:192px', 4, '<div class="dkp" aria-hidden="true" style="position:absolute;left:70px;top:' + (cTop + 44) + 'px;width:96px;height:36px">' + (G.deck.length ? '<div class="s bk" style="width:84px;height:24px;left:0;top:10px;border-radius:5px"></div><div class="s bk" style="width:84px;height:24px;left:3px;top:5px;border-radius:5px"></div><div class="s bk" style="width:84px;height:24px;left:6px;top:0;border-radius:5px"></div>' : '') + '</div>') +
    (G.cur ? curHtml(curX, curTop, 'width:52px;height:118px;font-size:34px;padding:6px 0;') : '') +
    '<div style="position:absolute;left:' + (side === 'right' ? 206 : 280) + 'px;top:' + (cTop + 8) + 'px;width:192px"><div style="background:rgba(0,0,0,.3);border-radius:12px;padding:8px 10px;font-size:13px;line-height:1.55;min-height:20px" aria-live="polite">' + U.msg + lzNote(t) + arrNote() + svNote() + (hint ? '<br>' + hint : '') + '</div></div>' +
    '<div style="position:absolute;left:8px;bottom:300px;display:flex;gap:' + (me.melds.length > 5 ? 3 : 6) + 'px;align-items:flex-end">' + me.melds.map((m) => meldT(m, true, 'col')).join('') + '</div>' +
    '<div style="position:absolute;right:8px;bottom:296px">' + discT(0, 230, true, 2) + '</div>' +
    '<div class="fan" style="top:' + (H - 293) + 'px">' + fanHtml() + '</div>' + arrBar() + sideBtn('right:4px;bottom:168px') +      // above the place of ▶ (手动理牌)
    '<div aria-hidden="true" style="position:absolute;left:0;bottom:0;width:480px;height:108px;background:#1E3B35;box-shadow:0 -1px 0 rgba(239,234,219,.15);z-index:5"></div>' +
    '<div style="position:absolute;left:10px;bottom:18px;width:160px;z-index:6;font-size:13px"><div>胡息 <b class="gold" style="font-size:20px">' + hu + '</b> ' + (lzAuto('position:absolute;right:0;top:2px;z-index:1') || '<span class="mut">/ 起胡 ' + G.minHu + '</span>') + '</div>' +
    '<div role="img" aria-label="已有胡息 ' + hu + '，起胡线 ' + G.minHu + '" style="position:relative;height:6px;border-radius:3px;background:rgba(239,234,219,.15);margin:4px 0 6px"><div style="position:absolute;left:0;top:0;height:6px;width:' + pct + '%;border-radius:3px;background:#E8B84A"></div><div style="position:absolute;left:50%;top:-3px;width:2px;height:12px;background:#EFEADB"></div></div>' +
    '<div class="mut">' + dealerTag(0).trim() + ' ' + scoreText(me, true) + (me.dead ? ' · 死手' : '') + (me.mingpao ? ' · 明跑' : '') + lzTag() + '</div></div>' +
    '<div style="position:absolute;right:8px;bottom:12px;height:84px;display:flex;align-items:center;gap:8px;z-index:6">' + acts + '</div>';
}
// A phone held sideways: a stage 900 to 1100 wide and 440 to 540 high (see fit), the seats around the table: 上家 down the left side, 下家 down the right side, 对家 (four players)
// across the top, the player's hand at the foot in the middle, the player's melds in the left corner, discards and buttons in the right one. The card on the table lies beside its owner:
// at the inner edge of 上家's or 下家's side, in the middle of 对家's, just above the player's hand; laneHtml draws the same gold shape as in portrait.
function landHtml(P, me, t, hu, pct, hint) {
  const H = U.H, W = U.W, N = G.n, side = curSide(), cx = W / 2, sw = 156, slot = 6 + sw + 8, mid = slot + 60 + 6, mw = cx - 36 - mid, bw = Math.min(200, mw);
  const row = (ms, h) => ms.map((m) => '<div style="display:flex;gap:8px;align-items:center;height:' + h + 'px">' + meldT(m, false, 'hz') + '</div>').join('');
  // the player's melds: two a row, upward from the 胡息 line; up to three rows lie 31 apart, the four rows of seven melds move together (28)
  const mr = Math.ceil(me.melds.length / 2), mh = Math.min(31, 112 / Math.max(1, mr)), mine = Array.from({ length: mr }, (_, i) => me.melds.slice(i * 2, i * 2 + 2));
  // a side seat's column ends above the player's melds (left) and discards (right); its rows of melds move together when they are many
  const foot = (right) => right ? H - 134 : H - 46 - Math.max(93, mr * mh), rowH = (i, right) => Math.min(32, (foot(right) - 38 - 44 - 42) / Math.max(1, P[i].melds.length));
  const sideSeat = (i, right) => {
    const ms = P[i].melds, h = rowH(i, right);
    return '<div style="position:absolute;' + (right ? 'right' : 'left') + ':6px;top:38px;width:' + sw + 'px">' + pill(i, 'position:static;margin-bottom:5px') + row(ms, h) + '<div style="margin-top:' + (4 + Math.max(0, 30 - h) / 2).toFixed(1) + 'px">' + discT(i, sw, false, ms.length > 3 ? 1 : 2) + '</div></div>';
  };
  const top = N === 4 ? P[2] : null, tl = top ? top.melds.slice(0, 3) : [], tr = top ? top.melds.slice(3) : [];
  const topY = top ? Math.max(130, 48 + 32 * tl.length, 38 + 32 * tr.length) : 40, boxY = topY + 8;
  const topSeat = !top ? '' : '<div>' + pill(2, 'left:' + (cx - 36 - bw) + 'px;top:4px') +
    '<div style="position:absolute;left:' + (cx - 36 - bw) + 'px;top:46px">' + row(tl, 32) + '</div><div style="position:absolute;left:' + (cx + 36) + 'px;top:4px">' + discT(2, bw, false, tr.length ? 1 : 2) + row(tr, 32) + '</div></div>';
  const at = { left: [slot + 4, 104], right: [W - slot - 56, 104], top: [cx - 26, 6], me: [cx - 26, H - 304] }[side];
  let lane = null;
  if (at) {
    const i = G.cur.p, ml = H - 41 - Math.max(93, mr * mh), y0 = 36, y1 = Math.max(242, Math.min(foot(side === 'right'), 38 + 49 + P[i].melds.length * rowH(i, side === 'right') + (P[i].melds.length > 3 ? 34 : 68) + 8)), a = at[1] - 7, b = at[1] + 126, x = 6 + sw + 5;
    lane = { pts: side === 'left' ? [[2, y0], [x, y0], [x, a], [at[0] + 58, a], [at[0] + 58, b], [x, b], [x, y1], [2, y1]]
      : side === 'right' ? [[W - 2, y0], [W - x, y0], [W - x, a], [at[0] - 6, a], [at[0] - 6, b], [W - x, b], [W - x, y1], [W - 2, y1]]
      : side === 'top' ? [[cx - 42 - bw, 2], [cx + 42 + bw, 2], [cx + 42 + bw, topY + 3], [cx - 42 - bw, topY + 3]]
      : [[3, H + 9], [3, ml], [cx - 200, ml], [cx - 200, H - 184], [cx - 32, H - 184], [cx - 32, a], [cx + 32, a], [cx + 32, H - 184], [cx + 200, H - 184], [cx + 200, H - 131], [W - 3, H - 131], [W - 3, H + 9]] };
  }
  const acts = phoneActs(t);
  const deck = '<div class="dkp" aria-hidden="true" style="position:absolute;left:' + (top ? cx - 36 - bw + 50 : cx - 48) + 'px;top:' + (top ? boxY + 14 : 4) + 'px;width:96px;height:36px">' + (G.deck.length ? '<div class="s bk" style="width:84px;height:24px;left:0;top:10px;border-radius:5px"></div><div class="s bk" style="width:84px;height:24px;left:3px;top:5px;border-radius:5px"></div><div class="s bk" style="width:84px;height:24px;left:6px;top:0;border-radius:5px"></div>' : '') + '</div>';
  return '<div style="position:absolute;left:6px;top:0;height:36px;display:flex;align-items:center;gap:8px"><h1 style="margin:0;font:900 15px \'Noto Serif SC\',\'Songti SC\',serif;white-space:nowrap">' + G.mode.name + '</h1><span class="mut" style="font-size:12px;white-space:nowrap">第 ' + G.round + ' 局</span><span class="mut dk" style="font-size:12px;white-space:nowrap">剩 <b class="gold" style="font-size:16px">' + G.deck.length + '</b> 张</span></div>' + laneHtml(lane) +
    '<div style="position:absolute;right:6px;top:2px;height:32px;display:flex;align-items:center;gap:6px">' + arrChip(32) + '<button class="chip" data-act="fast" aria-label="电脑出牌速度：' + speedLabel() + '，点一下换一档" style="border:0;cursor:pointer;height:32px">速度：' + speedLabel() + '</button>' + menuChip(32) + '</div>' + menuDrop(38, 6, 32) + sideBtn('left:' + (slot + 4) + 'px;top:40px') +      // between 上家 and 对家, above the place of 上家's card
    sideSeat(N - 1, false) + topSeat + sideSeat(1, true) +
    tingBox('left:' + (cx - 36 - bw) + 'px;top:' + boxY + 'px;width:' + bw + 'px', Math.max(2, Math.floor((bw - 12) / 45)), top ? deck : '') + (top ? '' : deck) +
    (at ? curHtml(at[0], at[1], 'width:52px;height:118px;font-size:34px;padding:6px 0;') : '') +
    '<div style="position:absolute;left:' + (cx + 36) + 'px;top:' + boxY + 'px;width:' + bw + 'px"><div style="background:rgba(0,0,0,.3);border-radius:12px;padding:6px 10px;font-size:13px;line-height:1.4;min-height:20px" aria-live="polite">' + U.msg + lzNote(t) + arrNote() + svNote() + (hint ? '<br>' + hint : '') + '</div></div>' +
    '<div class="mine" style="position:absolute;left:8px;bottom:36px;width:290px">' + mine.map((ms) => '<div style="display:flex;align-items:center;height:' + mh + 'px">' + ms.map((m) => '<div style="width:145px">' + meldT(m, true, 'hz') + '</div>').join('') + '</div>').join('') + '</div>' +
    '<div style="position:absolute;right:8px;bottom:96px">' + discT(0, 260, true, 1) + '</div>' +
    '<div class="fan" style="left:' + (cx - 300) + 'px;top:' + (H - 185) + 'px">' + fanHtml() + '</div>' + arrBar() +
    '<div style="position:absolute;left:10px;bottom:6px;width:260px;z-index:6;font-size:13px;display:flex;align-items:center;gap:8px;white-space:nowrap"><span>胡息 <b class="gold" style="font-size:18px">' + hu + '</b></span>' + (lzAuto('position:relative') || '<span class="mut">/ 起胡 ' + G.minHu + '</span>') +
    '<div role="img" aria-label="已有胡息 ' + hu + '，起胡线 ' + G.minHu + '" style="position:relative;flex:1;height:6px;border-radius:3px;background:rgba(239,234,219,.15)"><div style="position:absolute;left:0;top:0;height:6px;width:' + pct + '%;border-radius:3px;background:#E8B84A"></div><div style="position:absolute;left:50%;top:-3px;width:2px;height:12px;background:#EFEADB"></div></div>' +
    '<span class="mut">' + dealerTag(0).trim() + ' ' + scoreText(me, false) + (me.dead ? ' · 死手' : '') + (me.mingpao ? ' · 明跑' : '') + lzTag() + '</span></div>' +
    '<div style="position:absolute;right:8px;bottom:6px;height:84px;display:flex;align-items:center;gap:8px;z-index:6">' + acts + '</div>';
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
// Redraws the stage (draw: only what changed), then puts keyboard focus back on the same control. If that control is gone or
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
  else { const f = document.activeElement; if (f && f.disabled && st.contains(f)) f.blur(); }      // the redraw kept the focused button and it is off now: WebKit leaves the focus on it, which a thrown-away button lost (Chromium drops it too)
}
// Why 胡 is grey while 吃 / 碰 / 跑 is asked: the 胡息 bar counts only the melds on the table and the 坎 in hand (shownHu), so a full bar does not mean
// the card on the table wins. checkHu is asked, read-only, with the same conditions as Game.tryHu; nothing is said when the card could win (VIEW.huWhy, view.js).
function huWhy(p) {
  const me = G.players[0], cur = G.cur; if (!cur || cur.c !== p.c) return '';
  const say = VIEW.huWhy(checkHu(me, p.c, cur.p === 0 ? 'self' : cur.src), { minHu: G.minHu, huDiscard: G.huDiscard, passedHu: me.passedHu, dead: me.dead, src: cur.src, shown: shownHu(me) });
  return say ? '<br><span class="mut why" style="font-size:12px">' + say + '</span>' : '';
}
// Brings the stage up to the state of the game: the whole stage is built as one string (stageHtml) and laid over the stage in place (restage, morph.js), so a node that is
// still on the page keeps its place in the DOM; the start page gets its tutorial button and hint (TUT.decorate) on the new nodes before they are laid over.
function draw() {
  restage(document.getElementById('stage'), stageHtml(), !U.started && window.TUT ? (f) => TUT.decorate(f) : null);
}
function stageHtml() {
  if (!U.started) return U.sv ? savesHtml() : startHtml();
  const P = G.players, N = G.n, me = P[0], p = U.pending, t = p ? p.type : '';
  const hu = shownHu(me), pct = Math.min(100, hu / (2 * G.minHu) * 100); // the marker at 50% is the 起胡 line
  let cur = ''; const side = curSide();
  if (G.cur && !U.phone) { const at = { left: [N === 3 ? 436 : 404, 292], right: [N === 3 ? 770 : 820, 292], top: [630, 208], me: [610, 320] }[side]; cur = curHtml(at[0], at[1], 'width:60px;height:196px;font-size:38px;'); }
  let hint = '';
  if (t === 'hu') hint = (p.h.opening ? '起手 ' + (p.h.opening === '3ti' ? '3 提' : '5 坎') + '，直接胡（天胡），' : '可以胡，') + '<b class="gold">' + p.h.hu + ' 胡息</b>' + pfNote();
  if (t === 'hu' && p.also && p.also.length) hint += '<br><span class="cpn mhn">' + p.also.map((i) => NAMES[i]).join('、') + ' 也胡这张（一炮多响）</span>';
  else if (t === 'peng') hint = '要碰 <b class="gold">' + dname(p.c) + '</b> 吗？';
  else if (t === 'pao') hint = '要跑 <b class="gold">' + dname(p.c) + '</b> 吗？';
  else if (t === 'chi') hint = '要吃 <b class="gold">' + dname(p.c) + '</b> 吗？';
  if (t === 'chi' && p.plans.length > 1) hint += '<br><span class="cpn">有 ' + p.plans.length + ' 种吃法，点「吃」来选</span>';
  if (t === 'peng' || t === 'pao' || t === 'chi') hint += huWhy(p);
  if (t === 'chi' && p.plans.length === 1) hint += chiPlanHtml(p);
  else if (t === 'discard') hint = U.phone ? '轮到你打牌：点牌再按「打出」，或把牌往上划' : U.sel ? '再点一次打出 <b class="gold">' + dname(U.sel.t) + '</b>' : '轮到你打牌：点一张牌选中';
  if (U.land) return landHtml(P, me, t, hu, pct, hint) + chooserHtml() + resultHtml();
  if (U.phone) return phoneHtml(P, me, t, hu, pct, hint) + chooserHtml() + resultHtml();
  return (
    '<div aria-hidden="true" style="position:absolute;left:230px;top:150px;width:820px;height:400px;border-radius:50%;border:1px solid rgba(239,234,219,.12)"></div>' +
    '<div style="position:absolute;left:0;top:0;width:1280px;height:48px;box-sizing:border-box;display:flex;align-items:center;gap:10px;padding:0 20px"><h1 style="margin:0;font:900 18px \'Noto Serif SC\',\'Songti SC\',\'STSong\',\'SimSun\',serif;letter-spacing:2px">' + G.mode.name + '</h1><span class="chip">第 ' + G.round + ' 局</span>' + SCORE_VIEW[G.scoring].chip() + '<span class="chip">' + G.minHu + ' 胡起胡</span><span class="chip">' + (G.huDiscard ? (G.mustHuDiscard ? '放炮必胡' : '可放炮') : '不放炮') + '</span>' + (G.xing ? '<span class="chip">翻醒</span>' : '') + '<div style="flex-grow:1"></div>' + arrChip(32) + '<button class="chip" data-act="fast" aria-label="电脑出牌速度：' + speedLabel() + '，点一下换一档" style="border:0;cursor:pointer;height:32px">速度：' + speedLabel() + '</button>' + menuChip(32) + '</div>' + menuDrop(54, 20, 32) +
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
    chooserHtml() + resultHtml());
}
// 放炮不胡罚 (冷江): what saying no to the card on the table costs, said under the 胡 question before the answer (.pfn, data-fine for test/ui.js): 30 胡 for a card
// somebody discarded, nothing while one card is left in the deck (底牌). Nothing is said about a flipped card or in 祁东 (the engine answers 0 and false there).
const pfNote = () => (G.passFine() ? '<br><span class="cpn pfn" data-fine="' + G.passFine() + '">不胡罚 ' + G.passFine() + ' 胡</span>' : G.lastCard() && G.cur && G.cur.src === 'discard' ? '<br><span class="cpn pfn" data-fine="0">底牌，不胡不罚</span>' : '');
// U.askAt: when the last question (not a discard) was put on the table; U.lzWas: where the 立直 button was just before it, if it was there (a press that began on it: see the pointer listeners below)
function ask(pending) {
  return new Promise((res) => {
    U.pending = Object.assign(pending, { resolve: (v) => { U.pending = null; U.sel = null; U.chooser = false; res(v); } });
    if (pending.type !== 'discard') { const z = document.querySelector('#stage [data-act=lizhi]'); U.lzWas = z ? z.getBoundingClientRect() : null; U.askAt = performance.now(); }
    render();
  });
}
const io = {
  askHu: (p, h, c, also) => p ? Promise.resolve(true) : U.lizhi && U.lizhi.auto ? lzHu(c, h, also) : ask({ type: 'hu', h, c, also }),      // 立直中 with 自动胡 on: 胡, as the 胡 button answers. also: 一炮多响, the seats that already said 胡 to this card
  askPeng: (p, c) => p ? Promise.resolve(LEVELS[U.level].peng(G, p, c)) : U.lizhi ? lzPass('碰', c, false) : ask({ type: 'peng', c }),      // 立直中: 过, as the 过 button answers
  lz2: (p) => p !== 0 || !!(U.lizhi && U.lizhi.early),      // 两立直 (engine.js Game.lz2): the computers have it by their wait alone, the player also needs 立直 said in time and kept
  askPao: (p, c, kind) => p ? Promise.resolve(true) : ask({ type: 'pao', c, kind }), // only when the game has paoAuto false; the computers always 跑
  askChi: (p, c, plans) => p ? Promise.resolve(LEVELS[U.level].chi(G, p, c, plans)) : U.lizhi ? lzPass('吃', c, null) : ask({ type: 'chi', c, plans }),
  askDiscard: (p, opts) => p ? Promise.resolve(LEVELS[U.level].discard(G, p, opts)) : (svAuto({ type: 'discard', p: 0 }), ask({ type: 'discard', opts })),      // 本地存档: the game is saved each time the player is asked for a card
  event: async (type, d) => {
    const n = d.p != null ? NAMES[d.p] : '';
    // the card the player drew (起手补张): the one the hand has more of than at the event before (U.hand0). The event does not say which card it was, so that no computer's card is ever told
    const bu = type === 'buzhang' && d.p === 0 && U.hand0 ? G.players[0].hand.findIndex((k, t) => k > U.hand0[t]) : -1; U.hand0 = G.players[0].hand.slice();
    if (type === 'deal') { U.lastDrop = null; U.lay = null; U.mv = null; U.gone = null; }      // a new hand is laid out afresh (手动理牌)
    U.arrNote = ''; U.svNote = '';
    if (U.lzNote > 0) U.lzNote--;
    if (type === 'deal' || type === 'win' || type === 'huang') { U.lizhi = null; U.lzNote = 0; U.over = type !== 'deal'; } else lzCheck();
    if (type === 'deal') U.msg = '第 ' + G.round + ' 局，' + NAMES[d.dealer] + '坐庄，挡底 ' + dname(d.shown);
    else if (type === 'flip') U.msg = n + '从牌墩翻出 <b>' + dname(d.c) + '</b>';
    else if (type === 'discard') U.msg = n + '打出 <b>' + dname(d.c) + '</b>';
    else if (type === 'meld') U.msg = n + ' <b class="gold">' + KIND[d.kind] + '</b> ' + dname(d.c);
    else if (type === 'buzhang') U.msg = n + '补张' + (bu < 0 ? '' : '：<b>' + dname(bu) + '</b>');
    else if (type === 'drop') { U.lastDrop = { p: d.p }; U.msg = '没人要 <b>' + dname(d.c) + '</b>，落到' + n + '的弃牌'; }
    else if (type === 'win') U.msg = (d.winners ? d.winners.map((x) => NAMES[x.winner]).join('、') : NAMES[d.winner]) + ' <b class="gold">胡</b> ' + (d.h.opening ? (d.h.opening === '3ti' ? '起手 3 提' : '起手 5 坎') : dname(d.h.card));
    else if (type === 'huang') U.msg = '牌墩摸完，黄牌' + (d.ting ? '，未听罚符' : G.scoring === 'fangpao' && d.pays[G.dealer] < 0 ? '，庄家' + NAMES[G.dealer] + '扣 ' + (-d.pays[G.dealer]) + ' 胡' : '');
    else if (type === 'penalty') U.msg = n + '不胡 <b>' + dname(d.c) + '</b>，<b class="gold">罚 ' + d.amount + ' 胡</b>';      // the score beside the name has dropped already
    else if (type === 'dead') U.msg = n + '无牌可打，<b class="gold">死手</b>，本局不能胡';
    // a flip its own flipper must 偎 / 提 (flipForced) is not laid on the table: no redraw and no wait, the 偎 / 提 follows at once and its tile flies out of the 牌墩
    // (U.flipHid, read by flySnap). If the flipper is the player and can win on it, the 胡 question draws the card as always.
    if (type === 'flip' && G.flipForced(d.p, d.c)) { U.flipHid = true; return; }
    const wait = type === 'drop' ? 450 : type === 'win' || type === 'huang' ? 0 : 800, snap = flySnap(type, d); U.flipHid = false;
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
      U.endAt = performance.now(); render();      // when the result page came: a press that began before it does not press 下一局 (the click handler below)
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
  const g = 6 * U.k, r = boxOf(el), s = boxOf(sb);
  if (r.top - g < s.top) sb.scrollTop -= (s.top - (r.top - g)) / U.k; else if (r.bottom + g > s.bottom) sb.scrollTop += (r.bottom + g - s.bottom) / U.k;
}
document.addEventListener('focusin', (e) => { const el = e.target; ringIn(el); requestAnimationFrame(() => { if (document.activeElement === el) ringIn(el); }); });
// A press that a redraw cuts in two. Every move of the computers redraws the stage (render). The redraw keeps a button's node (draw, morph.js), but if a button pressed
// while they play (速度, 换玩法, 立直, 理牌 ...) is ever thrown away between pointerdown and pointerup, the browser sends the click to the stage, not to a button, and the
// press did nothing. So on pointerup,
// if the button that was pressed is gone, the button now under the pointer is clicked instead, if it is the same control (same data-act / data-plan / data-mode /
// data-speed / data-level / data-face) and is not disabled. The hand cards are left out: the fan has its own pointer handling below. A trusted click on the same control that the
// browser may still send right after (a tap: Chromium hit-tests the tap after the touchend, by when the click above has redrawn the stage again, so it lands on yet
// another copy of the button) is dropped (rescue, until the next pointerdown), so that one press never counts twice.
// A question that comes under the finger. A question (吃 碰 过 胡 跑, ask) redraws the buttons at the bottom right: 吃 and 碰 take the place of the 立直 button, and 过 and 胡 turn on
// where they were grey. On 最快 the computers' moves come so fast that a finger often comes down just before a question and lifts after it: the press was aimed at 立直 or at a
// grey button, but the browser sends the click to the question's button, so 立直 was lost and the question was answered without the player having seen it (a 吃 or 碰 taken).
// So the moment the finger came down is kept (tap.at, the event's own time) and compared with the moment the question came (U.askAt):
//  - a press that began on 立直 (on the button, or where it was if the question was drawn before the browser handed the touch to the page: U.lzWas) and that is let go there
//    still counts as 立直 (lzPress in lizhi.js), and 立直 answers the 吃 or 碰 question as it always does, 过;
//  - a click from a finger or mouse that came down before the question never answers it: it is dropped (only a press on 立直 counts, as above). Keyboard clicks (detail 0) are left alone.
//    "Before" includes the same moment: WebKit (Safari) gives the page its times to the millisecond only, so a press and a question a millisecond or less apart read as one
//    time, and nobody answers a question in the millisecond it appears.
let press = null, rescue = null, tap = null;
const pressKey = (b) => ['act', 'plan', 'mode', 'speed', 'level', 'face'].map((k) => (b.dataset[k] == null ? '' : k + '=' + b.dataset[k])).join(' ').trim();
const evAt = (e) => { const now = performance.now(), t = e.timeStamp; return t > 0 && t <= now ? t : now; };      // when the event happened (some browsers give no usable time: then now)
const inBox = (r, x, y) => !!r && x >= r.left - 1 && x <= r.right + 1 && y >= r.top - 1 && y <= r.bottom + 1;
const askBtn = (b) => !b.closest('.fan') && (b.dataset.plan != null || ['chi', 'peng', 'pass', 'hu', 'pao'].indexOf(b.dataset.act) >= 0);
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest ? e.target.closest('#stage button') : null, at = evAt(e); rescue = null;
  press = b && !b.disabled && !b.closest('.fan') && pressKey(b) ? { el: b, key: pressKey(b), id: e.pointerId } : null;
  const onLz = !!b && b.dataset.act === 'lizhi', wasLz = at < (U.askAt || 0) && inBox(U.lzWas, e.clientX, e.clientY);
  tap = { at, id: e.pointerId, lz: onLz || wasLz, el: onLz ? b : null, box: onLz ? b.getBoundingClientRect() : wasLz ? U.lzWas : null, done: false };
}, true);
document.addEventListener('pointerup', (e) => {
  const p = press, t = tap; press = null;
  if (p && p.id === e.pointerId && !p.el.isConnected) {
    const h = document.elementFromPoint(e.clientX, e.clientY), b = h && h.closest ? h.closest('#stage button') : null;
    if (b && !b.disabled && !b.closest('.fan') && pressKey(b) === p.key) { rescue = { key: p.key, at: Date.now() }; b.click(); return; }
  }
  // the 立直 the finger came down on has gone (a question took its place): the press counts as 立直, and the click the browser may still send is dropped
  if (t && t.lz && !t.done && t.id === e.pointerId && !(t.el && t.el.isConnected) && inBox(t.box, e.clientX, e.clientY)) { t.done = true; rescue = { any: true, at: Date.now() }; lzPress(true); }
}, true);
document.addEventListener('pointercancel', () => { press = null; tap = null; }, true);
document.addEventListener('click', (e) => {
  if (Date.now() < swallowUntil && e.target.closest('.fan')) return;
  const b = e.target.closest('button'); if (!b) return;
  if (rescue && e.isTrusted && (rescue.any || rescue.key === pressKey(b)) && Date.now() - rescue.at < 600) { rescue = null; return; }
  if (e.isTrusted && e.detail > 0 && tap && tap.at <= (U.askAt || 0) && U.pending && askBtn(b)) { const t = tap; tap = null; if (t.lz && !t.done) lzPress(true); return; }      // a press that began before the question
  if (e.isTrusted && e.detail > 0 && tap && b.dataset.act === 'next' && tap.at <= (U.endAt || 0)) { tap = null; return; }      // the same for the result page: a finger that came down on the table (胡 pressed twice, 过, a card) and lifts on 下一局 would skip the page unseen
  const act = b.dataset.act, p = U.pending;
  if (act && act.slice(0, 3) === 'sv-' && !U.started) { if (svClick(act)) return; }
  if (act === 'svquit') { svQuit(); return; }
  if (b.dataset.mode) { U.pick = b.dataset.mode; Object.assign(U, swOf(U.pick)); render(); return; }
  if (act === 'fang') { U.fang = !U.fang; render(); return; }
  if (act === 'must') { U.must = !U.must; render(); return; }
  if (act === 'ming') { U.ming = !U.ming; render(); return; }
  if (act === 'paoauto') { U.pao = !U.pao; render(); return; }
  if (act === 'multi') { U.multi = !U.multi; render(); return; }
  if (act === 'cap') { U.cap = U.cap === 100 ? 200 : 100; render(); return; }
  if (act === 'start') { U.svMsg = ''; U.over = false; setSeats(MODES[U.pick].n); U.started = true; U.gid = svGid(); G = new Game(io, { mode: U.pick, huDiscard: U.fang, mustHuDiscard: U.must, mingPao: U.ming, paoAuto: U.pao, multiHu: U.multi, paoCap: U.cap || null, xingBonus: 1 }); loop(); return; }
  if (act === 'menu') {
    if (Date.now() - U.menuArm < 3000) { location.reload(); return; }
    U.menuArm = Date.now(); render(); setTimeout(render, 3100); return;
  }
  if (act === 'next') { if (U.next) U.next(); return; }
  if (b.dataset.speed) { setSpeed(b.dataset.speed); render(); return; }
  if (b.dataset.level) { setLevel(b.dataset.level); render(); return; }
  if (b.dataset.face) { setFace(b.dataset.face); render(); return; }
  // the table's 速度 chip goes round 慢 → 中 → 快 → 最快 (U.fast) → 慢; the wait that is running ends as it began, the next one follows the new choice
  if (act === 'fast') { if (U.fast) { U.fast = false; setSpeed('slow'); } else if (U.speed === 'fast') U.fast = true; else setSpeed(U.speed === 'slow' ? 'mid' : 'fast'); render(); return; }
  if (act === 'side') { setSide(!U.side); return; }
  if (act === 'lizhi') { lzPress(false); return; }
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
// Desktop: 1280x800 stage. Portrait phone: 480 wide stage whose height follows the screen. A phone held sideways: 900 to 1100 wide, 440 to 540 high (landHtml).
// Selecting a hand card. On a phone the card is then played with the 打出 button or by swiping it up;
// with a mouse or keyboard a second click on the same card plays it.
function pickCard(b) {
  const p = U.pending, t = +b.dataset.t, g = +b.dataset.g, k = +b.dataset.k;
  if (!p || p.type !== 'discard' || p.opts.indexOf(t) < 0) return;
  if (!U.phone && U.sel && U.sel.g === g && U.sel.k === k) { U.gone = { g, k }; p.resolve(t); } else { U.sel = { g, k, t }; render(); }
}
// ---- 手动理牌, taking hold of a card and moving it: arrange.js ----
// Hand cards overlap, and phone browsers retarget an imprecise tap to a nearby button, which picks the
// wrong card. So pointer events on the fan are resolved by the exact touch point, and the browser's own
// click on the fan is ignored. Dragging a card upwards plays it straight away.
let drag = null, swallowUntil = 0;
const cardAt = (x, y) => { const h = document.elementFromPoint(x, y); return h && h.closest ? h.closest('.fan button:not(:disabled)') : null; };
document.addEventListener('pointerdown', (e) => {
  const q = ptOf(e);
  if (!U.auto && U.started) {      // 手动理牌: every hand card can be taken hold of, at any time
    const h = document.elementFromPoint(e.clientX, e.clientY), c = h && h.closest ? h.closest('#stage .fan button') : null;
    drag = c && U.lay ? { man: true, el: c, t: +c.dataset.t, g: +c.dataset.g, k: +c.dataset.k, x: q.x, y: q.y, base: c.style.transform, dx: 0, dy2: 0, mode: '', finger: e.pointerType !== 'mouse', t0: performance.now() } : null;
    return;
  }
  const b = U.pending && U.pending.type === 'discard' ? cardAt(e.clientX, e.clientY) : null;
  drag = b ? { el: b, t: +b.dataset.t, y: q.y, base: b.style.transform, dy: 0 } : null;
});
document.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const q = ptOf(e);
  if (drag.man) {
    // the card follows the finger once it has moved 8 px; what letting go will do is decided there and then (arrFate), and shown (arrShow)
    const dx = q.x - drag.x, dy = q.y - drag.y;
    if (!drag.mode) { if (Math.hypot(dx, dy) < 8) return; drag.mode = 'arr'; }
    drag.dx = dx; drag.dy2 = dy; drag.el.classList.add('drg'); drag.el.style.transform = 'translate(' + (dx / U.k) + 'px,' + (dy / U.k) + 'px) ' + drag.base;
    arrShow(drag, q.x, q.y); return;
  }
  drag.dy = Math.min(0, q.y - drag.y);
  if (drag.dy < -6) { drag.el.style.transition = 'none'; drag.el.style.transform = drag.base + ' translateY(' + (drag.dy / U.k) + 'px)'; }
});
const endDrag = (e) => {
  if (!drag) return;
  const d = drag, p = U.pending; drag = null; swallowUntil = Date.now() + 500;
  if (d.man) {
    if (e.type !== 'pointerup') { render(); return; }
    const q = ptOf(e), f = arrFate(d, q.x, q.y);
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
  const port = innerWidth < innerHeight && innerWidth < 720, turned = port && U.side;      // port: a phone held upright; turned: the 横屏 button is on, so the table is laid out for the screen as it is when the phone is held sideways
  const iw = turned ? innerHeight : innerWidth, ih = turned ? innerWidth : innerHeight, land = turned || (iw > ih && ih < 500), phone = land || port;      // land: a phone held sideways
  const W = land ? Math.max(900, Math.min(1100, Math.round(440 * iw / ih))) : phone ? 480 : 1280, H = land ? Math.max(440, Math.min(540, Math.round(W * ih / iw))) : phone ? Math.max(836, Math.min(1100, Math.round(480 * ih / iw))) : 800;
  const k = Math.min(iw / W, ih / H), w = document.getElementById('wrap'), st = document.getElementById('stage');
  w.style.width = st.style.width = W + 'px'; w.style.height = st.style.height = H + 'px';
  w.classList.toggle('trn', turned);
  // a quarter turn to the left: the hand lies along the right edge of the screen, because a swipe from the left edge, which would be the swipe that plays a card, goes back a page on iPhones
  w.style.transform = (turned ? 'rotate(-90deg) ' : '') + 'translate(' + (-W / 2 * k) + 'px,' + (-H / 2 * k) + 'px) scale(' + k + ')';
  const changed = U.phone !== phone || U.H !== H || U.land !== land || U.W !== W || U.port !== port || U.turned !== turned;
  U.k = k; U.port = port; U.turned = turned; U.phone = phone; U.land = land; U.W = W; U.H = H; st.className = land ? 'ph ld' : phone ? 'ph' : '';
  if (changed && U.fitted) render();
  U.fitted = true;
}
// Scrolling the pages over the turned table (start page, 存档, result, tutorial) with a finger. Chromium picks what a finger scrolls by the direction it moves on the screen, not on the turned
// page: a finger that moves up the page as it is seen moves sideways on the screen, the page cannot scroll sideways, and nothing moves. So while the table is turned the browser's own
// scrolling is off (.trn in style.css) and the page follows the finger here, and runs on a little when it is let go. A finger that moved that far is no tap, so the browser sends no click.
// Listens in the capture phase: the tutorial keeps its pointer events to itself.
let pan = null, panRun = 0;
const PAN_FROM = 12;      // screen px before the page moves; less is a tap (the tutorial's limit for a card, too)
document.addEventListener('pointerdown', (e) => {
  cancelAnimationFrame(panRun); pan = null; if (!U.turned || e.pointerType === 'mouse' || !e.isPrimary || !e.target.closest) return;
  let el = e.target; const wrap = document.getElementById('wrap'), can = (x) => x.scrollHeight > x.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(x).overflowY);
  while (el && el !== wrap && !can(el)) el = el.parentElement;
  if (el && el !== wrap) pan = { el, id: e.pointerId, y: ptOf(e).y, top: el.scrollTop, on: false, last: [] };
}, true);
document.addEventListener('pointermove', (e) => {
  if (!pan || e.pointerId !== pan.id) return;
  const y = ptOf(e).y; if (!pan.on) { if (Math.abs(y - pan.y) < PAN_FROM) return; pan.on = true; pan.y = y; }
  pan.el.scrollTop = pan.top - (y - pan.y) / U.k;
  pan.last.push([performance.now(), y]); if (pan.last.length > 5) pan.last.shift();
}, true);
document.addEventListener('pointerup', (e) => {
  const p = pan; if (!p || e.pointerId !== p.id) return; pan = null;
  const now = performance.now(), a = p.last[0], b = p.last[p.last.length - 1]; if (!p.on || p.last.length < 2 || now - b[0] > 60 || b[0] === a[0]) return;
  let v = -(b[1] - a[1]) / (b[0] - a[0]) / U.k, at = p.el.scrollTop, t = now;      // v: stage px a ms
  const step = (n) => { const d = Math.max(0, Math.min(50, n - t)); t = n; at += v * d; v *= Math.exp(-d / 325); p.el.scrollTop = at; if (Math.abs(v) > 0.03 && Math.abs(p.el.scrollTop - at) < 2) panRun = requestAnimationFrame(step); };
  panRun = requestAnimationFrame(step);
}, true);
document.addEventListener('pointercancel', () => { pan = null; }, true);
addEventListener('resize', fit); if (window.visualViewport) visualViewport.addEventListener('resize', fit); fit(); render();
