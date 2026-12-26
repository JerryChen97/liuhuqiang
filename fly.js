// 飞牌: moved here from ui.js as it was. A classic script that shares the page's global scope; index.html loads it before ui.js, as it stood there: FLY_OFF and the anim-off
// class of the page are set while the page loads, before ui.js draws the first page.
/* exported FLY_LAND, flySnap, flyGo */      // used by ui.js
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
// flight cancels the flights (restage in morph.js), so the page is at its end state at once. The win's copy is the one node added to the stage (.fw, aria-hidden),
// and the redraw that brings the result page removes it.
// How long: 慢 420 ms, 中 300, 快 200, 最快 100, and never longer than the wait of the event (flyGo is given that wait); the waits themselves are not changed, but for the win.
// None under prefers-reduced-motion, and none with ?anim=off in the address (for tests that read places right after an event; nothing on the page sets it).
const FLY_MS = { slow: 420, mid: 300, fast: 200 }, FLY_FASTEST = 100, FLY_LAND = 30, FLY_EASE = 'cubic-bezier(.2,.7,.3,1)';
const flyMs = () => (U.fast ? FLY_FASTEST : FLY_MS[U.speed]);
const FLY_OFF = (() => { try { return new URLSearchParams(location.search).get('anim') === 'off'; } catch (e) { return false; } })();
if (FLY_OFF) document.documentElement.classList.add('anim-off');
const flyCalm = () => FLY_OFF || !!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches);
// .fly comes off once the tile has landed, unless a newer flight of the same tile is on (a redraw keeps a tile's node, morph.js, and cancels its flight: the redraw's own
// flight may start on that node before the cancelled one has said so)
const flyLand = (el, a) => { if (!el.getAnimations().some((x) => x !== a && !('animationName' in x) && x.playState === 'running')) el.classList.remove('fly'); };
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
  return { cur: cur ? flyAt(cur) : U.flipHid && dk ? flyAt(dk) : null, node: cur, hand, had: U.mc ? U.mc[d.p] : null };      // a forced 偎 / 提 never drawn on the table: from the 牌墩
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
    el.classList.add('fly'); a.onfinish = a.oncancel = () => flyLand(el, a); if (a.finished) a.finished.then(a.onfinish, a.onfinish); n++;      // the promise too: WebKit can be late with the finish event
  };
  if (type === 'meld') {
    const pl = G.players[d.p], len = pl.melds.length, add = Math.max(0, Math.min(3, len, len - (snap.had == null ? len - 1 : snap.had)));
    const cols = d.p === 0 ? (U.land ? st.querySelectorAll('.mine .mt') : U.phone ? st.querySelectorAll('.mt.col') : (st.querySelectorAll('.row')[seats.length] || st).querySelectorAll('.md'))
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
    el.classList.add('fly'); a.onfinish = a.oncancel = () => flyLand(el, a); if (a.finished) a.finished.then(a.onfinish, a.onfinish); n++; end = Math.max(end, (delay || 0) + ms);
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
