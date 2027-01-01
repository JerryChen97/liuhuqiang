// The part `land` of test/ui.js (ONLY=land node test/ui.js): the game on a phone held sideways (landHtml in ui.js, .ld in style.css, .tut.ld in tutorial.css).
// Everything here is told from the drawn page. Both rule sets, the four sizes of LAND.
//  1. The table (tables): bare, in the middle of a round, and full (20 discards a seat; 5 melds a seat in 祁东, 7 in 冷江), the player with 0 melds up to all of them and the cards a
//     hand still has then; a card on the table for every seat and for none; the question 吃 (three groups to lay down) or 碰, the turn to play, the fullest 听牌 box, 立直中, 手动理牌.
//     On each: nothing leaves the stage, nothing lies on anything else (the hand included), no text is cut, every button that can be pressed is on top at its middle, every card of the
//     hand has LAND_TAP px² to tap; 上家 sits on the left, 下家 on the right, 对家 above the middle, and the card on the table lies in its owner's third; the gold shape holds the card,
//     its owner's name, melds and discards (the player: the hand), and nobody else's.
//  2. Real taps (taps): 胡 碰 过 跑 吃 (one way and several), picking and playing a card, swiping it up, 整理一下 ◀ ▶, 速度.
//  3. The pages over the table (pages): start page, 存档, result pages: inside the screen, the button in view or one scroll away.
//  4. 飞牌 (flights): a meld of every seat flies to that seat's own melds and ends where they lie.
//  5. Turning the phone (turn): portrait, landscape and back in the middle of a question: the same question, hand and table, the right stage each time.
//  6. The tutorial (lessons): every step of every lesson: the text and the scene can be read whole (each scrolls by itself when it is too tall), the buttons never move out of view.
//  7. Whole rounds through real taps (rounds).
// The part `turned` (ONLY=turned node test/ui.js) is all of this on an upright phone whose table the 横屏 button has turned (TURNED), and the button itself (turnedButton).
'use strict';
const LAND = [[844, 390], [932, 386], [740, 312], [640, 360]], LAND_TAP = 600;          // LAND_TAP: the bar of the deep stack gate (DEEP_MIN in test/ui.js)
const TURNED = [[640, 360], [700, 390]];          // the part `turned`: the phone is 360x640 or 390x700 and upright, the table turned by the 横屏 button
// A check of this file reads the page as somebody who holds the phone sideways sees it. On the turned table the page's own numbers are those of the upright screen, so the same check runs
// with these in their place (inTurned): __r a box, __at and __ats what lies at a point, __vw and __vh the size. Written out here, not taken from ui.js. The table's top is the screen's left
// edge, its left end the screen's bottom.
const TURN_INIT = () => {
  Element.prototype.__r = function () { const r = this.getBoundingClientRect(), h = innerHeight; return { left: h - r.bottom, right: h - r.top, top: r.left, bottom: r.right, width: r.height, height: r.width }; };
  window.__at = (x, y) => document.elementFromPoint(y, innerHeight - x); window.__ats = (x, y) => document.elementsFromPoint(y, innerHeight - x);
  window.__vw = () => innerHeight; window.__vh = () => innerWidth;
};
const turnSrc = (s) => s.replace(/\.getBoundingClientRect\(\)/g, '.__r()').replace(/document\.elementFromPoint\(/g, '__at(').replace(/document\.elementsFromPoint\(/g, '__ats(').replace(/\binnerWidth\b/g, '__vw()').replace(/\binnerHeight\b/g, '__vh()');
const inTurned = (f) => (typeof f === 'string' ? turnSrc(f) : new Function('return (' + turnSrc(f.toString()) + ')')());
// ---- in the page ----
function landTable(o) {
  const N = G.n, me = G.players[0], full = o.table === 'full', M = N === 3 ? 7 : 5;
  if (!window.__ting) window.__ting = G.ting;
  delete G.ting; G.round = 12; G.deck = Array.from({ length: 40 }, (_, i) => i % 20);
  Object.assign(U, { result: null, match: null, chooser: false, sel: null, lizhi: null, lzNote: 0, pending: null, lastDrop: null, lay: null, mv: null, auto: !o.manual, msg: '' });
  for (let i = 0; i < N; i++) {
    const pl = G.players[i], nm = i ? (full ? M : o.table === 'mid' ? 2 : 0) : o.own, nd = full ? 20 : o.table === 'mid' ? 7 : 0;
    Object.assign(pl, { hand: Array(20).fill(0), melds: [], discards: [], noChi: new Set(), noPeng: new Set(), passedHu: 0, dead: full && i === 1, mingpao: false });
    for (let k = 0; k < nd; k++) pl.discards.push((k * 7 + i) % 20);
    for (let m = 0; m < nm; m++) pl.melds.push(m ? { kind: m === 1 ? 'peng' : 'chi', t: m, cards: m === 1 ? [m, m, m] : [m, m + 1, m + 2], hu: m === 1 ? 3 : 6 } : { kind: 'pao', t: 0, cards: [0, 0, 0, 0], hu: 9 });
    if (i) for (let k = 0; k < Math.max(1, G.mode.deal - 3 * nm); k++) pl.hand[k % 20]++;
  }
  const left = Math.max(2, G.mode.deal + 1 - 3 * o.own);
  for (let k = 0; k < left; k++) me.hand[(k * 7 + 1) % 20]++;
  G.dealer = o.p == null ? 1 : o.p; G.cur = o.p == null ? null : { p: o.p, c: 12, src: 'flip' };
  if (o.p != null) U.msg = NAMES[o.p] + '从牌墩翻出 <b>叁</b>' + (o.ask ? '' : '，没人要，落到' + NAMES[o.p] + '的弃牌');
  const res = (v) => { window.__got = v; };
  if (o.ask === 'chi') U.pending = { type: 'chi', c: 12, plans: [[[11, 12, 13], [11, 12, 13], [12, 13, 14]]], resolve: res };
  else if (o.ask === 'discard') U.pending = { type: 'discard', opts: discardable(me), resolve: res };
  else if (o.ask) U.pending = { type: o.ask, c: 12, h: { hu: 21, card: 12, groups: [] }, resolve: res };
  if (o.hint) { const w = [3, 4, 7, 8, 12, 13, 16, 19].map((c, i) => ({ c, left: 1 + i % 3, ways: { self: 9, flip: 9 }, ok: ['self', 'flip'], all: false, hu: 9, lack: 0, passed: false })); G.ting = () => w; }
  if (o.lizhi) { U.lizhi = { sig: '12' }; U.msg = '立直中，不碰 <b>叁</b>，自动过'; U.lzNote = 3; U.lzWhy = '听的牌变了，立直已取消'; }
  render();
}
function landRead(tap) {
  const st = document.getElementById('stage'), s0 = st.getBoundingClientRect(), k = U.k, q = (s, r) => [...(r || st).querySelectorAll(s)];
  const box = (e) => { const r = e.getBoundingClientRect(); return { l: (r.left - s0.left) / k, t: (r.top - s0.top) / k, r: (r.right - s0.left) / k, b: (r.bottom - s0.top) / k }; };
  const uni = (es) => es.map(box).reduce((a, b) => ({ l: Math.min(a.l, b.l), t: Math.min(a.t, b.t), r: Math.max(a.r, b.r), b: Math.max(a.b, b.b) }));
  const W = s0.width / k, H = s0.height / k, items = [], put = (what, r, e) => items.push({ what, r, e }), out = { bad: [], cls: st.className, W, H, n: {} };
  const melds = q('.mt').filter((m) => m.children.length), discs = q('[role=group]').filter((e) => !e.matches('.fan'));
  melds.forEach((m) => put('meld', uni([...m.children]), m));
  discs.forEach((d) => { if (q('.t', d).length) put('discards', uni(q('.t', d)), d); });
  q('.pill').forEach((e) => put('name', box(e), e));
  const msg = q('[aria-live]').filter((e) => !e.matches('.tgp')), ting = q('.tgp');
  msg.forEach((e) => put('message', box(e), e)); ting.forEach((e) => put('听牌', box(e), e));
  q('.dkp').filter((e) => e.children.length).forEach((e) => put('牌墩', uni([...e.children]), e));
  const cards = q('.s.hl:not(button)'), c = cards[0]; if (c) put('card', box(c), c);
  q('.seal, .big, .arb button, button.chip').forEach((e) => put('button ' + (e.dataset.act || ''), box(e), e));
  const bar = q('[role=img]')[0].parentElement; put('胡息', uni([...bar.children]), bar);
  put('title', uni([...q('h1')[0].parentElement.children]), q('h1')[0].parentElement);
  const bad = (m) => out.bad.push(m), say = (r) => [r.l, r.t, r.r, r.b].map(Math.round).join(',');
  for (const i of items) out.n[i.what.split(' ')[0]] = (out.n[i.what.split(' ')[0]] || 0) + 1;
  // two melds of one seat may lie up to 8 on each other, as in portrait: the cards of a full column move together
  items.forEach((a, i) => {
    if (a.r.l < -0.5 || a.r.t < -0.5 || a.r.r > W + 0.5 || a.r.b > H + 0.5) bad(a.what + ' leaves the stage: ' + say(a.r));
    for (const b of items.slice(i + 1)) {
      if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
      const x = Math.min(a.r.r, b.r.r) - Math.max(a.r.l, b.r.l), y = Math.min(a.r.b, b.r.b) - Math.max(a.r.t, b.r.t);
      if (x > 0.5 && y > (a.what === 'meld' && b.what === 'meld' ? 8 : 0.5)) bad(a.what + ' ' + say(a.r) + ' lies on ' + b.what + ' ' + say(b.r));
    }
    let hid = 0; for (let u = 1; u < 12; u++) for (let v = 1; v < 6; v++) if (document.elementsFromPoint(s0.left + (a.r.l + (a.r.r - a.r.l) * u / 12) * k, s0.top + (a.r.t + (a.r.b - a.r.t) * v / 6) * k).some((e) => e.closest('.fan .s'))) hid++;
    if (hid) bad(a.what + ' ' + say(a.r) + ' and the hand lie on each other at ' + hid + ' of 55 points');
  });
  for (const e of msg.concat(ting)) { const b = box(e); if (e.scrollWidth > e.clientWidth + 1 || q('*', e).some((x) => { const r = box(x); return r.l < b.l - 0.6 || r.r > b.r + 0.6 || r.t < b.t - 0.6 || r.b > b.b + 0.6; })) bad('text is cut in ' + e.textContent.slice(0, 12)); }
  for (const e of q('button:not(:disabled)').filter((x) => !x.closest('.fan'))) { const r = e.getBoundingClientRect(), h = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); if (!h || !(h === e || e.contains(h))) bad('button ' + e.dataset.act + ' is covered'); }
  out.tap = Infinity; for (const e of q('.fan button:not(:disabled)')) {
    const r = e.getBoundingClientRect(); let n = 0;
    for (let x = Math.ceil(r.left); x < r.right; x += 4) for (let y = Math.ceil(r.top); y < r.bottom; y += 4) if (x >= 0 && y >= 0 && x < innerWidth && y < innerHeight) { const h = document.elementFromPoint(x, y); if (h && (h === e || e.contains(h))) n += 16; }
    out.tap = Math.min(out.tap, n);
  }
  if (out.tap < tap) bad('a card of the hand has only ' + out.tap + ' px² to tap');
  // the seats: 上家's name is drawn first, then 对家's, 下家's last; the player's discards are the last group
  const pills = q('.pill').map(box), N = G.n, L = pills[0], R = pills[pills.length - 1], mid = (r) => [(r.l + r.r) / 2, (r.t + r.b) / 2];
  if (pills.length !== N - 1) bad(pills.length + ' names');
  if (mid(L)[0] > W * 0.2 || mid(R)[0] < W * 0.8) bad('上家 and 下家 do not sit left and right: ' + say(L) + ' / ' + say(R));
  if (N === 4 && (Math.abs(mid(pills[1])[0] - W / 2) > W * 0.25 || pills[1].t > 40)) bad('对家 does not sit at the top: ' + say(pills[1]));
  const path = q('.ln path'), p = G.cur && !U.flipHid ? G.cur.p : -1;
  if (cards.length !== (p < 0 ? 0 : 1) || path.length !== cards.length) bad(cards.length + ' cards and ' + path.length + ' gold shapes on the table');
  if (c) {
    const b = box(c), [x, y] = mid(b), has = (a) => path[0].isPointInFill(new DOMPoint(a[0], a[1])), side = curSide(); out.at = [side, Math.round(x), Math.round(y)];
    if (side === 'left' ? x > W / 3 : side === 'right' ? x < W * 2 / 3 : Math.abs(x - W / 2) > 30 || (side === 'top' ? y > H / 4 : y < H * 0.4)) bad('the card of ' + side + ' lies at ' + out.at);
    if ([[b.l, b.t], [b.r, b.t], [b.l, b.b], [b.r, b.b]].some((a) => !has(a))) bad('the gold shape does not hold the card');
    const order = N === 3 ? [2, 1] : [3, 2, 1], fan = q('.fan .s'), hand = fan.length ? uni(fan) : null; if (hand) hand.b = hand.t + 60;
    order.forEach((o, i) => { if (has(mid(pills[i])) !== (o === p)) bad('the gold shape of seat ' + p + ' and the name of seat ' + o); });
    order.concat(0).forEach((o, i) => { if (G.players[o].discards.length && has(mid(uni(q('.t', discs[i])))) !== (o === p)) bad('the gold shape of seat ' + p + ' and the discards of seat ' + o); });
    let at = 0; for (const o of N === 3 ? [2, 1, 0] : [3, 2, 1, 0]) for (let m = 0; m < G.players[o].melds.length; m++) if (has(mid(uni([...melds[at++].children]))) !== (o === p)) bad('the gold shape of seat ' + p + ' and meld ' + m + ' of seat ' + o);
    if (hand && has(mid(hand)) !== (p === 0)) bad('the gold shape of seat ' + p + ' and the hand');
    if (msg.concat(ting).some((e) => has(mid(box(e))))) bad('the gold shape holds the message');
  }
  return out;
}
// every table of 1 for the rule set in play. ev(fn, arg) runs a function in the page
async function landTables(ev, fail, tag, N) {
  const seats = Array.from({ length: N }, (_, i) => i), M = N === 3 ? 7 : 5, list = [], sum = { tables: 0, tap: Infinity, at: {} };
  for (const [table, own] of [['bare', 0], ['mid', 2]].concat(Array.from({ length: M + 1 }, (_, i) => ['full', i]))) {
    for (const p of [null].concat(seats)) {
      list.push({ table, own, p });
      if (p != null) list.push({ table, own, p, ask: p === 0 || p === N - 1 ? 'chi' : 'peng' }, { table, own, p, hint: true }, { table, own, p, hint: true, lizhi: true });
    }
    list.push({ table, own, p: null, ask: 'discard' }, { table, own, p: null, ask: 'discard', hint: true }, { table, own, p: null, ask: 'discard', manual: true });
  }
  for (const o of list) {
    await ev(landTable, o); const r = await ev(landRead, LAND_TAP), what = JSON.stringify(o);
    if (r.cls !== 'ph ld') fail(tag, what + ': the stage is "' + r.cls + '"');
    for (const b of r.bad.slice(0, 4)) fail(tag, what + ': ' + b);
    if (!r.n.message || !r.n['胡息'] || r.n.name !== N - 1 || (o.table === 'full' && (r.n.meld !== (N - 1) * M + o.own || r.n.discards !== N)) || !!o.hint !== !!r.n['听牌']) fail(tag, what + ': the table drawn is not the one meant: ' + JSON.stringify(r.n));
    sum.tables++; sum.tap = Math.min(sum.tap, r.tap); if (r.at) sum.at[r.at[0]] = r.at.slice(1).join();
  }
  await ev(function () { U.auto = true; delete G.ting; });
  return sum;
}
// ---- in the page: a page over the table (start page, 存档, result) ----
function landPanel(sel) {
  const p = document.querySelector('#stage .ov .panel'), out = []; if (!p) return ['there is no page'];
  const R = (e) => e.getBoundingClientRect(), r = R(p), sb = p.querySelector('.spb, .mrb') || p, btn = p.querySelector(sel);
  if (r.left < 4 || r.top < 4 || r.right > innerWidth - 4 || r.bottom > innerHeight - 4) out.push('the page leaves the screen: ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
  if (p.scrollWidth > p.clientWidth + 1 || sb.scrollWidth > sb.clientWidth + 1) out.push('the page scrolls sideways');
  for (const e of p.querySelectorAll('*')) { const a = R(e); if (a.width && (a.left < r.left - 1 || a.right > r.right + 1)) { out.push('"' + e.textContent.slice(0, 10) + '" is wider than the page'); break; } }
  sb.scrollTop = 0; if (R(sb.firstElementChild).top < R(sb).top - 1) out.push('the top of the page cannot be reached');
  sb.scrollTop = 1e5; if (R(sb.lastElementChild).bottom > R(sb).bottom + 1) out.push('the foot of the page cannot be reached');
  if (!btn) out.push('no button ' + sel); else { btn.scrollIntoView({ block: 'nearest' }); const b = R(btn), h = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2); if (b.top < r.top || b.bottom > r.bottom + 1 || !h || !(h === btn || btn.contains(h))) out.push('the button ' + sel + ' cannot be reached'); }
  return out;
}
// ---- in the page: one step of a lesson, or the list of lessons ----
function landLesson() {
  const tut = document.getElementById('tut'), out = [], R = (e) => e.getBoundingClientRect(), q = (s) => [...tut.querySelectorAll(s)].filter((e) => R(e).width), hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  if (tut.className !== 'tut ph ld') out.push('the layer is "' + tut.className + '"');
  // text and buttons in screen pixels, the limits of test/ui-tutorial.js
  for (const e of q('*')) { if (e.closest('.tz, .fan, .s, .t')) continue; const own = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').replace(/\s/g, ''); if (!own) continue; const px = parseFloat(getComputedStyle(e).fontSize) * U.k; if (px < (own.length >= 8 ? 12 : 10) - 0.05) out.push('"' + own.slice(0, 8) + '" is only ' + px.toFixed(1) + ' px'); }
  for (const b of q('button:not(.s)')) { const r = R(b); if (Math.min(r.width, r.height) < 40) out.push('the button ' + b.textContent + ' is only ' + Math.round(r.width) + 'x' + Math.round(r.height)); }
  const seen = (e, box, what) => { e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = R(e), b = R(box); if (r.left < b.left - 1 || r.right > b.right + 1 || (r.height <= b.height && (r.top < b.top - 1 || r.bottom > b.bottom + 1))) out.push(what + ' cannot be brought into view: ' + [r.left, r.top, r.right, r.bottom].map(Math.round) + ' in ' + [b.left, b.top, b.right, b.bottom].map(Math.round)); };
  const whole = (box, what) => { const k = [...box.children].filter((e) => R(e).width); box.scrollTop = 0; if (k.length && R(k[0]).top < R(box).top - 1) out.push('the top of the ' + what + ' cannot be reached'); box.scrollTop = 1e5; if (k.length && R(k[k.length - 1]).bottom > R(box).bottom + 1) out.push('the foot of the ' + what + ' cannot be reached'); if (box.scrollWidth > box.clientWidth + 1 && what !== 'scene') out.push('the ' + what + ' scrolls sideways'); box.scrollTop = 0; };
  const list = q('.tlist')[0]; if (list) { whole(list, 'list'); for (const e of list.children) seen(e, list, 'the row "' + e.textContent.slice(0, 8) + '"'); list.scrollTop = 0; return out; }
  const card = q('.tcard')[0], scene = q('.tscene')[0], bars = q('.tbar').concat(q('.tnav'), q('.tnh'));
  [card, scene].concat(bars).forEach((a, i, all) => { const r = R(a); if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(a.className + ' leaves the screen'); all.slice(i + 1).forEach((b) => { if (hit(r, R(b))) out.push(a.className + ' lies on ' + b.className); }); });
  for (const b of q('.tbar button, .tnav button')) { const r = R(b), h = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); if (!b.disabled && !(h && (h === b || b.contains(h)))) out.push('the button ' + b.textContent + ' is covered'); }
  whole(card, 'text'); whole(scene, 'scene');
  const items = q('.tsc > *'), parts = items.concat(q('.tacts button, .tplay, .tg, .tcr, .tmc, .ttab td, .ttab th'));
  parts.forEach((e) => seen(e, scene, 'the part "' + (e.textContent.slice(0, 8) || e.className) + '" of the scene'));
  items.concat(q('.fan .s')).forEach((a, i, all) => { if (i < items.length) all.slice(i + 1).forEach((b) => { if (hit(R(a), R(b)) && !(b.matches('.s') && R(b).top + 8 > R(a).bottom)) out.push('"' + a.textContent.slice(0, 8) + '" lies on "' + b.textContent.slice(0, 8) + '"'); }); });
  for (const e of q('.fan .s')) { const r = R(e), b = R(scene); if (r.left < b.left - 1 || r.right > b.right + 1) out.push('a card of the hand is cut at the side'); }
  scene.scrollTop = 0; return out;
}
// a point where a tap really lands on the element (the cards of a hand lie on each other), after scrolling it into view
function landPoint(sel) {
  const e = document.querySelector(sel); if (!e) return null; if (e.closest('#tut, .ov')) (e.closest('.tfanbox') || e).scrollIntoView({ block: 'nearest' });
  const r = e.getBoundingClientRect(), on = (x, y) => { const h = document.elementFromPoint(x, y); return h && (h === e || e.contains(h)); };
  for (let y = r.top + 3; y < Math.min(r.bottom, innerHeight - 6); y += 3) for (let x = Math.max(3, r.left + 3); x < r.right; x += 3) if (on(x, y) && on(x + 5, y + 5)) return [x + 2, y + 2];
  return null;
}
// The 横屏 button, in the middle of a question. An upright phone w high and h wide, its table turned, for raw (pg.evaluate as it is, without inTurned). The heading is read for how the table lies:
// 'up' upright, 'side' turned. The question, the hand and the table are the same all the way; the button is there only while the screen is upright.
async function turnedButton(pg, raw, fail, tag, w, h, N) {
  await raw(landTable, { table: 'mid', own: 2, p: N - 1, ask: 'chi' });
  const read = () => raw(() => { const s = __app.state(), r = document.querySelector('#stage h1').getBoundingClientRect(), b = document.querySelector('#stage [data-act=side]'), q = b && b.getBoundingClientRect(); delete s.phone; delete s.flying;
    return { game: JSON.stringify(s), cls: document.getElementById('stage').className, lies: r.width > r.height ? 'up' : 'side', says: b ? b.textContent : '', at: q && [(q.left + q.right) / 2, (q.top + q.bottom) / 2], kept: localStorage.getItem('hnzp.side.v1'), scrolled: scrollX + scrollY }; });
  const first = await read();
  const want = async (what, cls, lies, says, kept) => {
    const off = (s) => s.cls !== cls || s.lies !== lies || s.says !== says || s.kept !== kept || s.scrolled;      // the page has a second to follow, as in part 5 of land
    let s = await read(); for (let ms = 0; ms < 1000 && off(s); ms += 100) { await pg.waitForTimeout(100); s = await read(); }
    if (off(s)) fail(tag, what + ': want the stage "' + cls + '" ' + lies + ', the button "' + says + '", ' + kept + ' kept, nothing scrolled: ' + JSON.stringify(Object.assign({}, s, { game: undefined })));
    if (s.game !== first.game) fail(tag, what + ': the game changed');
    return s;
  };
  const size = (a, b) => pg.setViewportSize({ width: a, height: b }), press = async () => { const s = await read(); if (!s.at) return fail(tag, 'there is no button to press'); await pg.touchscreen.tap(s.at[0], s.at[1]); await pg.waitForTimeout(60); };
  await want('the table turned by the button', 'ph ld', 'side', '竖屏', 'on');
  await size(w, h); await want('on, the phone itself turned', 'ph ld', 'up', '', 'on');
  await size(h, w); await want('on, the phone turned back', 'ph ld', 'side', '竖屏', 'on');
  await press(); await want('竖屏 pressed', 'ph', 'up', '横屏', 'off');
  await size(w, h); await want('off, the phone itself turned', 'ph ld', 'up', '', 'off');
  await size(h, w); await want('off, the phone turned back', 'ph', 'up', '横屏', 'off');
  await press(); await want('横屏 pressed', 'ph ld', 'side', '竖屏', 'on');
}
const SEED = '(()=>{let s=20261226;Math.random=()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296}})()';
// t: { URL, OUT, fail, COLLECT_WINS, MH, MH_PLAY, RESULT_STRESS } of test/ui.js
async function land(browser, name, t, turned) {
  const SIZES = turned ? TURNED : LAND, kind = turned ? ' turned ' : ' landscape ', { fail } = t, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const open = async (w, h, tag, mode, frozen) => {
    const ctx = await browser.newContext({ viewport: turned ? { width: h, height: w } : { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true, deviceScaleFactor: 2 }), pg = await ctx.newPage();
    pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message)); await pg.addInitScript(SEED); if (turned) await pg.addInitScript(TURN_INIT); await pg.goto(t.URL); await pg.waitForTimeout(300);
    // pt: the point of the screen that lies at (x, y) of the table as it is seen
    const raw = pg.evaluate.bind(pg), pt = (x, y) => (turned ? [y, w - x] : [x, y]);
    if (turned) { const b = await raw("(()=>{const b=document.querySelector('#stage [data-act=side]');if(!b)return null;const r=b.getBoundingClientRect();return [(r.left+r.right)/2,(r.top+r.bottom)/2]})()"); if (!b) fail(tag, 'there is no 横屏 button on the start page'); else await pg.touchscreen.tap(b[0], b[1]); await pg.waitForTimeout(60); pg.evaluate = (f, a) => raw(inTurned(f), a); }
    const tapAt = async (sel) => { const at = await pg.evaluate(landPoint, sel); if (!at) return fail(tag, 'nothing to tap at ' + sel); await pg.touchscreen.tap(...pt(at[0], at[1])); await pg.waitForTimeout(40); };
    if (mode) { await tapAt('[data-mode=' + mode + ']'); if (frozen) await pg.evaluate('window.__ev = io.event; io.event = () => new Promise(() => {})'); await tapAt('[data-act=start]'); }
    return { ctx, pg, tapAt, raw, pt, shot: (what) => pg.screenshot({ path: t.OUT + '/' + name + (turned ? '-turned-' : '-land-') + w + 'x' + h + '-' + what + '.png' }) };
  };
  for (const [w, h] of SIZES) for (const mode of ['qidong', 'lengjiang']) {
    const N = mode === 'qidong' ? 4 : 3, tag = name + kind + w + 'x' + h + ' ' + mode, { ctx, pg, tapAt, raw, pt, shot } = await open(w, h, tag, mode, true);
    // 1. the table
    const sum = await landTables((f, a) => pg.evaluate(f, a), fail, tag, N);
    await pg.evaluate(landTable, { table: 'mid', own: 2, p: N - 1, hint: true }); await shot(mode + '-table');
    // 4. the flights
    for (let p = 0; p < N; p++) {
      await pg.evaluate(landTable, { table: 'mid', own: 2, p: (p + 1) % N });
      const f = await pg.evaluate((p) => { const pl = G.players[p], st = document.getElementById('stage'); pl.hand[12] = 2; render(); U.mc = G.players.map((x) => x.melds.length); pl.hand[12] = 0; pl.melds.push({ kind: 'peng', t: 12, cards: [12, 12, 12], hu: 3 }); G.cur = null; window.__ev('meld', { p, kind: 'peng', c: 12 });
        const order = G.n === 3 ? [2, 1, 0] : [3, 2, 1, 0]; let at = -1; for (const o of order) { at += G.players[o].melds.length; if (o === p) break; }
        const want = [...st.querySelectorAll('.mt')].filter((m) => m.children.length)[at], fly = [...st.querySelectorAll('.t')].filter((e) => e.getAnimations().length), box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top].map(Math.round); };
        const own = fly.every((e) => want.contains(e)); fly.forEach((e) => e.getAnimations().forEach((a) => a.finish())); const end = fly.map(box); render(); const rest = [...st.querySelectorAll('.mt')].filter((m) => m.children.length)[at]; return { n: fly.length, own, end, rest: [...rest.querySelectorAll('.t')].map(box) }; }, p);
      if (f.n !== 3 || !f.own || !same(f.end, f.rest)) fail(tag, 'a 碰 of seat ' + p + ': want its three tiles to fly to the seat\'s last meld: ' + JSON.stringify(f));
    }
    // 2. the buttons
    const got = async (what, o, taps, want) => {
      await pg.evaluate((x) => { window.__got = 'nothing'; void x; }); await pg.evaluate(landTable, Object.assign({ table: 'mid', own: 2 }, o)); if (o.plans) await pg.evaluate((n) => { U.pending.plans = Array.from({ length: n }, (_, i) => [[12, 13 + i, 14 + i]]); render(); }, o.plans);
      for (const s of taps) { if (s === 'wait') await shot(mode + '-choose'); else await tapAt(s); } const g = await pg.evaluate('window.__got'); if (!same(g, want)) fail(tag, what + ': the answer is ' + JSON.stringify(g) + ', want ' + JSON.stringify(want));
    };
    for (const q of ['hu', 'peng', 'pao']) { await got(q, { p: 1, ask: q }, ['[data-act=' + q + ']'], true); await got(q + ', 过', { p: 1, ask: q }, ['[data-act=pass]'], false); }
    await got('吃 one way', { p: N - 1, ask: 'chi' }, ['[data-act=chi]'], [[11, 12, 13], [11, 12, 13], [12, 13, 14]]);
    await got('吃, 过', { p: N - 1, ask: 'chi' }, ['[data-act=pass]'], null);
    await got('吃 the last of four ways', { p: N - 1, ask: 'chi', plans: 4 }, ['[data-act=chi]', 'wait', '[data-plan="3"]'], [[12, 16, 17]]);
    await pg.evaluate(landTable, { table: 'mid', own: 2, p: null, ask: 'discard' });
    const card = await pg.evaluate("(()=>{const b=[...document.querySelectorAll('.fan button:not(:disabled)')],e=b[Math.floor(b.length/2)];return {sel:'.fan button[data-g=\"'+e.dataset.g+'\"][data-k=\"'+e.dataset.k+'\"]',t:+e.dataset.t}})()");
    await got('a card, then 打出', { p: null, ask: 'discard' }, [card.sel, '[data-act=play]'], card.t);
    await got('a card only', { p: null, ask: 'discard' }, [card.sel], 'nothing');
    await pg.evaluate(landTable, { table: 'mid', own: 2, p: null, ask: 'discard' }); await pg.evaluate("window.__got='nothing'");
    { const at = await pg.evaluate(landPoint, card.sel); await pg.mouse.move(...pt(at[0], at[1])); await pg.mouse.down(); await pg.mouse.move(...pt(at[0], at[1] - 30), { steps: 3 }); await pg.mouse.move(...pt(at[0], at[1] - 60), { steps: 3 }); await pg.mouse.up(); if (await pg.evaluate('window.__got') !== card.t) fail(tag, 'a card swiped up is not played'); }
    { await pg.evaluate(landTable, { table: 'mid', own: 2, p: null, ask: 'discard', manual: true }); const lay = () => pg.evaluate('JSON.stringify([...document.querySelectorAll(".fan .s")].map((b)=>[b.dataset.g,b.dataset.t]))'), l0 = await lay();
      await tapAt(card.sel); await tapAt('[data-act=arr-r]'); const l1 = await lay(); await tapAt('[data-act=arr-l]'); const l2 = await lay(); await tapAt('[data-act=tidy]'); const l3 = await lay();
      if (l1 === l0 || l2 === l1 || l3 !== l0) fail(tag, '手动理牌: ▶ ' + (l1 !== l0) + ', ◀ ' + (l2 !== l1) + ', 整理一下 back to the first layout ' + (l3 === l0)); await pg.evaluate('setAuto(true); render()'); }
    // the same with a finger (Chromium)
    if (name === 'chromium') {
      await pg.evaluate(landTable, { table: 'mid', own: 2, p: null, ask: 'discard' }); await pg.evaluate("window.__got='nothing'"); const at = await pg.evaluate(landPoint, card.sel), cdp = await ctx.newCDPSession(pg);
      const touch = (type, up) => { const p = pt(at[0], at[1] - up); return cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: p[0], y: p[1] }] }); };
      await touch('touchStart', 0); for (let up = 10; up <= 60; up += 10) await touch('touchMove', up); await touch('touchEnd'); await pg.waitForTimeout(40);
      if (await pg.evaluate('window.__got') !== card.t) fail(tag, 'a card swiped up with a finger is not played');
    }
    // a swipe along the screen's other direction plays nothing
    { await pg.evaluate(landTable, { table: 'mid', own: 2, p: null, ask: 'discard' }); await pg.evaluate("window.__got='nothing'"); const at = await pg.evaluate(landPoint, card.sel);
      await pg.mouse.move(...pt(at[0], at[1])); await pg.mouse.down(); await pg.mouse.move(...pt(at[0] + 60, at[1]), { steps: 4 }); await pg.mouse.up(); if (await pg.evaluate('window.__got') !== 'nothing') fail(tag, 'a card moved sideways is played'); }
    // 手动理牌: a card dragged onto another stack follows the finger and lands there
    { await pg.evaluate(landTable, { table: 'mid', own: 2, p: null, ask: 'discard', manual: true });
      const to = await pg.evaluate("(()=>{const i=U.lay.findIndex((g,i)=>g.length<3&&i>0&&i<U.lay.length-1),j=U.lay.length-1;return {from:'.fan button[data-g=\"'+j+'\"][data-k=\"0\"]',on:'.fan button[data-g=\"'+i+'\"][data-k=\"0\"]',t:U.lay[j][0],s:U.lay[i][0],n:U.lay[i].length,i}})()");
      const mid = (s) => pg.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [(r.left + r.right) / 2, (r.top + r.bottom) / 2]; }, s), a = await pg.evaluate(landPoint, to.from), b = to.i < 0 ? null : await mid(to.on);      // the middle of the card is on the line of its stack
      if (to.i < 0 || !a || !b) fail(tag, '手动理牌: no stack to drag a card to ' + JSON.stringify(to)); else {
        const m0 = await mid(to.from); await pg.mouse.move(...pt(a[0], a[1])); await pg.mouse.down(); await pg.mouse.move(...pt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), { steps: 4 }); await pg.mouse.move(...pt(b[0], b[1]), { steps: 4 });
        const m1 = await mid(to.from), off = [m1[0] - m0[0] - b[0] + a[0], m1[1] - m0[1] - b[1] + a[1]]; if (Math.hypot(...off) > 2) fail(tag, '手动理牌: the dragged card is off the finger by ' + off.map(Math.round));
        await pg.mouse.up(); const lay = await pg.evaluate('U.lay'); if (!lay.some((g) => g.length === to.n + 1 && g.includes(to.t) && g.includes(to.s))) fail(tag, '手动理牌: the card ' + to.t + ' dragged onto the stack of ' + to.s + ' is not there: ' + JSON.stringify(lay)); }
      await pg.evaluate('setAuto(true); render()'); }
    // the card on the table flies to the discards from where it lay
    { await pg.evaluate(landTable, { table: 'mid', own: 2, p: 1 });
      const d = await pg.evaluate("(()=>{const at=(e)=>{const r=e.getBoundingClientRect();return [(r.left+r.right)/2,(r.top+r.bottom)/2]},a=at(document.querySelector('#stage .s.cur'));G.players[1].discards.push(12);G.cur=null;window.__ev('drop',{p:1,c:12});const e=document.querySelector('#stage .ds2 .new'),f=e&&e.getAnimations()[0];if(!f)return null;f.pause();f.currentTime=0;const b=at(e);f.finish();return [b[0]-a[0],b[1]-a[1]]})()");
      if (!d || Math.hypot(...d) > 3) fail(tag, 'the card nobody wanted does not fly from where it lay, but from ' + JSON.stringify(d) + ' beside it'); }
    { const say = () => pg.evaluate("document.querySelector('[data-act=fast]').textContent"), a = await say(); await tapAt('[data-act=fast]'); if (a === await say()) fail(tag, 'the chip 速度 does not answer'); }
    // 5. turning the phone in the middle of a question
    const turns = [];
    if (turned) await turnedButton(pg, raw, fail, tag, w, h, N); else {
    await pg.evaluate(landTable, { table: 'mid', own: 2, p: N - 1, ask: 'chi' });
    // the page has a second to follow: the browser tells it about the new size in its own time. Every size event is kept, with the size the page read at it, and the fail line has them
    await pg.evaluate("window.__sz=[];for(const o of [window,window.visualViewport])if(o)o.addEventListener('resize',()=>__sz.push([Math.round(performance.now()-window.__turn),innerWidth,innerHeight]))");
    const st = async (cw, ch, cls) => {
      const read = () => pg.evaluate('(()=>{const s=__app.state();delete s.phone;delete s.flying;return [JSON.stringify(s),document.getElementById("stage").className,scrollX+scrollY,innerWidth+"x"+innerHeight,JSON.stringify(__sz)]})()');
      await pg.evaluate('__sz=[];window.__turn=performance.now()'); await pg.setViewportSize({ width: cw, height: ch }); await pg.waitForTimeout(100);
      let s = await read(), ms = 100; for (; ms < 1000 && s[1] !== cls; ms += 100) { await pg.waitForTimeout(100); s = await read(); }
      turns.push(ms); if (s[1] !== cls || s[2]) fail(tag, 'turned to ' + cw + 'x' + ch + ': after ' + ms + ' ms the stage is "' + s[1] + '", scrolled by ' + s[2] + ', the window ' + s[3] + ', the size events [ms, width, height] ' + s[4]);
      return s[0];
    };
    const s1 = await st(w, h, 'ph ld'), s2 = await st(h, w, 'ph'), s3 = await st(w, h, 'ph ld'); if (s1 !== s2 || s1 !== s3) fail(tag, 'turning the phone changed the game');
    }
    { const r = await pg.evaluate(landRead, LAND_TAP); for (const b of r.bad.slice(0, 4)) fail(tag, 'after turning back: ' + b); }
    // 3. the pages over the table
    const panel = async (what, sel) => { for (const b of await pg.evaluate(landPanel, sel)) fail(tag, what + ': ' + b); };
    const wins = await pg.evaluate(t.COLLECT_WINS, mode);
    for (const k of Object.keys(wins)) { await pg.evaluate((r) => { U.result = r; U.match = null; U.chooser = false; render(); }, wins[k]); await panel('result, ' + k, '[data-act=next]'); }
    await shot(mode + '-result');
    if (N === 3) { await pg.evaluate("setSeats(3);G=new Game(io,{mode:'lengjiang',xingBonus:1})"); await pg.evaluate(t.RESULT_STRESS); await panel('the fullest 冷江 result', '[data-act=next]'); await shot('lengjiang-settle'); }
    await pg.evaluate("U.match=null;U.result={type:'huang',pays:Array(G.n).fill(0)};render()"); await panel('黄牌', '[data-act=next]');
    await pg.evaluate('io.event = window.__ev');      // the engine plays this one
    await pg.evaluate(t.MH_PLAY, N === 4 ? { mode, hands: [t.MH.X, t.MH.A, t.MH.K, t.MH.B], from: 0 } : { mode, hands: [t.MH.X3, t.MH.L, t.MH.R], melds: { 2: [3, 4] }, from: 0, opts: { multiHu: true } }); await pg.evaluate('window.__mh'); await panel('一炮多响', '[data-act=next]');
    await ctx.close();
    console.log(tag, JSON.stringify(Object.assign(sum, { turns })));
  }
  for (const [w, h] of SIZES) {
    const tag = name + kind + w + 'x' + h, { ctx, pg, tapAt, pt, shot } = await open(w, h, tag);
    const panel = async (what, sel) => { for (const b of await pg.evaluate(landPanel, sel)) fail(tag, what + ': ' + b); };
    for (const mode of ['qidong', 'lengjiang']) { await tapAt('[data-mode=' + mode + ']'); await panel('the start page, ' + mode, '[data-act=start]'); await panel('the start page, ' + mode, '[data-act=tutorial]'); }
    await pg.evaluate("document.querySelector('#stage .spb').scrollTop=0"); await shot('start');
    // a finger that moves up the page, as it is seen, scrolls it down (Chromium: only there can a test make a touch that scrolls)
    if (name === 'chromium') {
      const cdp = await ctx.newCDPSession(pg), touch = (type, up) => { const p = pt(w / 2, h * 0.6 - up); return cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: p[0], y: p[1] }] }); };
      const state = () => pg.evaluate('JSON.stringify(__app.state())'), was = await state();
      await touch('touchStart', 0); for (let up = 10; up <= 120; up += 10) { await touch('touchMove', up); await pg.waitForTimeout(16); } await touch('touchEnd');
      let s = null; for (let ms = 0; ms < 1000 && !(s && s[0] >= 30); ms += 100) { await pg.waitForTimeout(100); s = await pg.evaluate("(()=>{const e=document.querySelector('#stage .spb');return [e.scrollTop,e.clientHeight,e.scrollHeight]})()"); }
      if (s[0] < 30) fail(tag, 'the start page does not scroll under a finger that moves up: [scrollTop, clientHeight, scrollHeight] ' + s); if (await state() !== was) fail(tag, 'a finger that scrolls the start page also presses something on it');
      await pg.evaluate("document.querySelector('#stage .spb').scrollTop=0");
    }
    // a new browser has no saved game: one is started and saved at the player's first turn, then the list is filled up with copies of it
    await tapAt('[data-act=start]'); await pg.evaluate('U.fast = true');
    for (let i = 0; i < 300 && !(await pg.evaluate('svRead().slots.length')); i++) { await pg.evaluate("(()=>{const a=__app.state().ask;if(a&&a.type!=='discard')__app.answer(a.type==='chi'?null:false)})()"); await pg.waitForTimeout(50); }
    await pg.evaluate("(()=>{const s=svRead(),a=s.slots[0];if(a)for(let i=0;s.slots.length<SAVE_MAX;i++)s.slots.push({id:'c'+i,name:'第 '+(i+1)+' 份存档',t:a.t,data:a.data});svWrite(s)})()");
    await pg.goto(t.URL); await pg.waitForTimeout(300); await panel('the start page with saved games', '[data-act=start]'); await panel('the start page with saved games', '[data-act=sv-cont]');
    await tapAt('[data-act=sv-open]'); await panel('存档', '[data-act=sv-close]'); await tapAt('[data-act=sv-close]');
    // 6. the tutorial
    await tapAt('[data-act=tutorial]'); const look = async (what) => { for (const b of (await pg.evaluate(landLesson)).slice(0, 3)) fail(tag, 'tutorial, ' + what + ': ' + b); };
    await look('the list'); await shot('lessons');
    const n = await pg.evaluate('TUT.lessons.map((l)=>l.steps.map((s)=>({type:s.type,confirm:!!s.confirm,answer:s.answer,target:((s.scene||[]).find((x)=>x.target)||{}).target})))'); let steps = 0;
    const SN = '一二三四五六七八九十壹贰叁肆伍陆柒捌玖拾';
    for (let i = 0; i < n.length; i++) {
      await tapAt('#tut [data-tact=lesson][data-i="' + i + '"]');
      for (let j = 0; j < n[i].length; j++) {
        const s = n[i][j], what = 'lesson ' + (i + 1) + ' step ' + (j + 1), at = await pg.evaluate('TUT.state()'); if (at.li !== i || at.si !== j) { fail(tag, 'tutorial, want ' + what + ', the page is at ' + (at.li + 1) + '/' + (at.si + 1)); break; }
        await look(what); steps++; if ((i === 0 && j === 5) || (i === 1 && j === 5) || (i === n.length - 1 && j === 1)) await shot('lesson' + (i + 1) + '-' + (j + 1));
        if (s.type === 'press' || s.type === 'tap') {
          const said = async (w2) => { const v = await pg.evaluate("(()=>{const f=document.querySelector('#tut .tfb'),c=document.querySelector('#tut .tcard');if(!f)return false;const r=f.getBoundingClientRect(),b=c.getBoundingClientRect();return r.top>=b.top-1&&r.bottom<=b.bottom+1})()"); if (!v) fail(tag, 'tutorial, ' + what + ': the words after ' + w2 + ' are not in view'); };
          if (s.type === 'press') { const wrong = await pg.evaluate("[...document.querySelectorAll('#tut [data-tact=press]')].map((b)=>b.dataset.v)"); await tapAt('#tut [data-tact=press][data-v="' + wrong.find((v) => v !== s.answer) + '"]'); await said('a wrong button'); await tapAt('#tut [data-tact=press][data-v="' + s.answer + '"]'); }
          else { await tapAt('#tut .fan button[data-t="' + SN.indexOf(s.target) + '"]'); if (s.confirm) await tapAt('#tut [data-tact=confirm]'); }
          await said('the right answer'); if (!(await pg.evaluate('TUT.state().solved'))) { fail(tag, 'tutorial, ' + what + ': the right answer did not solve it'); break; }
          await look(what + ' solved');
        }
        await tapAt('#tut [data-tact=next]');
      }
      const done = await pg.evaluate('TUT.state().screen'); if (done === 'done') { await look('the last page'); await tapAt('#tut [data-tact=list]'); } else if (done !== 'list') await tapAt('#tut [data-tact=list]');
    }
    await tapAt('#tut [data-tact=exit]'); if (await pg.evaluate("!!document.getElementById('tut')")) fail(tag, 'tutorial: 退出 does not close it');
    await ctx.close(); console.log(tag, 'tutorial steps', steps);
  }
  // 7. whole rounds: every question is answered with a tap, and the table is read each time the player is asked
  for (const [w, h, mode] of turned ? [[700, 390, 'qidong'], [640, 360, 'lengjiang']] : [[844, 390, 'lengjiang'], [640, 360, 'qidong'], [740, 312, 'lengjiang'], [932, 386, 'qidong']]) {
    const tag = name + kind + w + 'x' + h + ' ' + mode + ' round', { ctx, pg, tapAt } = await open(w, h, tag, mode, false); let rounds = 0, asks = 0, steps = 0; await pg.evaluate('U.fast = true');
    for (; steps < 1500 && rounds < 2; steps++) {
      const s = await pg.evaluate('__app.state()');
      if (s.screen === 'result') { for (const b of await pg.evaluate(landPanel, '[data-act=next]')) fail(tag, 'the result page: ' + b); rounds++; await tapAt('[data-act=next]'); }
      else if (s.ask && !s.flying) {
        asks++; const r = await pg.evaluate(landRead, LAND_TAP); for (const b of r.bad.slice(0, 3)) fail(tag, 'round ' + (rounds + 1) + ', ' + s.ask.type + ': ' + b);
        if (s.ask.type === 'discard') { const c = s.ask.options[asks % s.ask.options.length]; await tapAt('.fan button[data-t="' + c + '"]:not(:disabled)'); await tapAt('[data-act=play]'); }
        else { await tapAt('[data-act=' + (s.ask.type === 'peng' && asks % 3 === 0 ? 'pass' : s.ask.type) + ']'); if (await pg.evaluate('!!U.chooser')) await tapAt('[data-plan="0"]'); }
      }
      await pg.waitForTimeout(40);
    }
    if (rounds < 2) fail(tag, 'only ' + rounds + ' round(s) in ' + steps + ' steps');
    await ctx.close(); console.log(tag, JSON.stringify({ rounds, asks, steps }));
  }
}
module.exports = { land, LAND, TURNED, LAND_TAP, landTable, landRead, landTables, landLesson, landPanel };
