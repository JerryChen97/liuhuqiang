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
'use strict';
const LAND = [[844, 390], [932, 386], [740, 312], [640, 360]], LAND_TAP = 420;
// ---- in the page ----
function landTable(o) {
  const N = G.n, me = G.players[0], full = o.table === 'full', M = N === 3 ? 7 : 5;
  if (!window.__ting) window.__ting = G.ting;
  delete G.ting; G.deck = Array.from({ length: 40 }, (_, i) => i % 20);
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
  else if (o.ask) U.pending = { type: o.ask, c: 12, resolve: res };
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
  put('title', uni([q('h1')[0], q('.dk')[0]]), q('h1')[0].parentElement);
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
  const path = q('.ln path'), p = G.cur ? G.cur.p : -1;
  if (cards.length !== (p < 0 ? 0 : 1) || path.length !== cards.length) bad(cards.length + ' cards and ' + path.length + ' gold shapes on the table');
  if (c) {
    const b = box(c), [x, y] = mid(b), has = (a) => path[0].isPointInFill(new DOMPoint(a[0], a[1])), side = curSide(); out.at = [side, Math.round(x), Math.round(y)];
    if (side === 'left' ? x > W / 3 : side === 'right' ? x < W * 2 / 3 : Math.abs(x - W / 2) > 30 || (side === 'top' ? y > H / 4 : y < H * 0.4)) bad('the card of ' + side + ' lies at ' + out.at);
    if ([[b.l, b.t], [b.r, b.t], [b.l, b.b], [b.r, b.b]].some((a) => !has(a))) bad('the gold shape does not hold the card');
    const order = N === 3 ? [2, 1] : [3, 2, 1], hand = uni(q('.fan .s')); hand.b = hand.t + 60;
    order.forEach((o, i) => { if (has(mid(pills[i])) !== (o === p)) bad('the gold shape of seat ' + p + ' and the name of seat ' + o); });
    order.concat(0).forEach((o, i) => { if (G.players[o].discards.length && has(mid(uni(q('.t', discs[i])))) !== (o === p)) bad('the gold shape of seat ' + p + ' and the discards of seat ' + o); });
    let at = 0; for (const o of N === 3 ? [2, 1, 0] : [3, 2, 1, 0]) for (let m = 0; m < G.players[o].melds.length; m++) if (has(mid(uni([...melds[at++].children]))) !== (o === p)) bad('the gold shape of seat ' + p + ' and meld ' + m + ' of seat ' + o);
    if (has(mid(hand)) !== (p === 0)) bad('the gold shape of seat ' + p + ' and the hand');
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
module.exports = { LAND, LAND_TAP, landTable, landRead, landTables };
