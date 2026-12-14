// 局部重画: the stage is brought up to date in place instead of being thrown away. A classic script that shares the page's global scope; index.html loads it before ui.js.
/* exported restage */      // used by ui.js
// ui.js still builds the whole stage as one string of HTML on every change (draw). That string is parsed apart from the page and then laid over the stage node by node:
// a node that is still there is kept and only its attributes and text are brought up to date, a node that is gone is removed and a new one is put in. The stage then reads
// exactly as if it had been set with innerHTML (the same nodes, attributes in the same order, the same text), but a button that is still on the page stays the same node,
// so a press that a redraw falls into (every move of the computers redraws) is not lost, and the keyboard focus stays where it was.
// Which old node becomes which new one, child by child in order:
//  - a button by what it does: data-act, data-plan or data-mode; a hand card (a button with data-g and data-k) by its place in the fan, stack g, card k.
//    A button is never made into another one: 吃 stays 吃 and 立直 stays 立直, so a press can never land on a button it was not meant for.
//  - any other element by its tag and its first class, but an element that holds buttons only with one that holds at least one of the same buttons, and an element without
//    buttons only with another one without. So the bar of 吃 碰 过 胡 stays the same bar when 立直 takes the place of 吃 and 碰, and a box that comes or goes in front of it does not pull the
//    bar into another place's node.
//  - text by its place.
// When the next new node fits an old one further on (any distance for a button or an element holding one, at most MORPH_AHEAD for the rest), the old nodes skipped are removed,
// as long as none of them holds a button that a later new node still needs; otherwise the new node is put in as it is and the old one waits.
// Two things a thrown-away node used to take with it are done by hand: the flights of fly.js still running on the stage (element.animate) are cancelled first, so a redraw in
// the middle of a flight leaves the page at its end state as before; and CSS transitions are off while the nodes are brought up to date (.mrp in style.css), so that a hand
// card that keeps its node does not slide to its new place (.fan .s has a transition for the drag).
const mKey = (n) => {
  if (n.nodeType !== 1 || n.tagName !== 'BUTTON') return null;
  const d = n.dataset;
  return d.g != null && d.k != null ? 'g' + d.g + ',' + d.k : d.act != null ? 'a' + d.act : d.plan != null ? 'p' + d.plan : d.mode != null ? 'm' + d.mode : null;
};
// the buttons inside an element (not the element itself), by key; kept for the old nodes while one restage runs
function mHeld(n, memo) {
  if (n.nodeType !== 1) return null;
  if (memo.has(n)) return memo.get(n);
  let s = null;
  for (const b of n.querySelectorAll('button')) { const k = mKey(b); if (k) (s = s || new Set()).add(k); }
  memo.set(n, s); return s;
}
const MORPH_AHEAD = 3;
const mCls = (n) => (n.getAttribute('class') || '').trim().split(/\s+/)[0];
const mMeet = (a, b) => { for (const k of a) if (b.has(k)) return true; return false; };
function mFits(o, n, memo) {
  if (o.nodeType !== n.nodeType) return false;
  if (n.nodeType !== 1) return true;
  if (o.tagName !== n.tagName || mKey(o) !== mKey(n) || (mKey(n) == null && mCls(o) !== mCls(n))) return false;
  const a = mHeld(o, memo), b = mHeld(n, memo);
  return a && b ? mMeet(a, b) : !a && !b;
}
// does the old node o hold (or is it) a button of the set need
const mNeeded = (o, need, memo) => { const k = mKey(o), h = mHeld(o, memo); return (k != null && need.has(k)) || (!!h && mMeet(h, need)); };
function mAttrs(o, n) {
  const a = o.attributes, b = n.attributes;
  let same = a.length === b.length;
  for (let i = 0; same && i < b.length; i++) same = a[i].name === b[i].name;
  if (same) { for (let i = 0; i < b.length; i++) if (a[i].value !== b[i].value) o.setAttribute(b[i].name, b[i].value); return; }
  // other attributes, or the same in another order: set them all again, so that the node reads as the new markup does
  while (a.length) o.removeAttribute(a[0].name);
  for (let i = 0; i < b.length; i++) o.setAttribute(b[i].name, b[i].value);
}
function mNode(o, n, memo) {
  if (n.nodeType !== 1) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; return; }
  mAttrs(o, n); mKids(o, n, memo);
}
function mKids(o, n, memo) {
  const olds = [...o.childNodes], news = [...n.childNodes];
  // need[j]: the buttons the new nodes after the j-th one hold
  const need = new Array(news.length); let acc = new Set();
  for (let j = news.length - 1; j >= 0; j--) {
    need[j] = acc; const c = news[j], k = mKey(c), h = mHeld(c, memo);
    if (k != null || h) { acc = new Set(acc); if (k != null) acc.add(k); if (h) for (const x of h) acc.add(x); }
  }
  let i = 0;
  news.forEach((c, j) => {
    let at = -1; const far = mKey(c) != null || !!mHeld(c, memo) ? olds.length : Math.min(olds.length, i + 1 + MORPH_AHEAD);
    for (let s = i; s < far; s++) {
      if (mFits(olds[s], c, memo)) { at = s; break; }
      if (mNeeded(olds[s], need[j], memo) || (mKey(c) != null && mKey(olds[s]) === mKey(c))) break;      // skipping it would lose a button still to come
    }
    if (at < 0) { o.insertBefore(c, olds[i] || null); return; }
    for (; i < at; i++) olds[i].remove();
    mNode(olds[at], c, memo); i = at + 1;
  });
  for (; i < olds.length; i++) olds[i].remove();
}
// Lays html over the element st. dress(fragment), if given, may change the new nodes before they are laid over the stage (the start page's tutorial button, tutorial.js).
function restage(st, html, dress) {
  if (document.getAnimations) for (const a of document.getAnimations()) if (!('animationName' in a) && !('transitionProperty' in a) && a.playState !== 'finished' && a.effect && a.effect.target && st.contains(a.effect.target)) a.cancel();      // the flights still on: not the CSS animations, not a flight that has landed
  const tpl = document.createElement('template'); tpl.innerHTML = html;
  if (dress) dress(tpl.content);
  st.classList.add('mrp');
  try { mKids(st, tpl.content, new Map()); void st.offsetWidth; } finally { st.classList.remove('mrp'); }      // offsetWidth: the new places are taken while transitions are off
  // The stage is overflow:hidden and fitted to the screen, so it never scrolls on its own; a browser can still scroll it to bring a node that sticks out into view (a tap or a focus:
  // hand cards of a full fan reach past its edges). The stage stays in place now, so it is put back where a fresh stage is, or the whole table would stay shifted.
  if (st.scrollLeft || st.scrollTop) st.scrollLeft = st.scrollTop = 0;
}
