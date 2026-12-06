'use strict';
// 砌牌: how the player's hand is laid out into stacks. A pure function of the hand (counts per card type 0..19):
// it reads nothing else, so the same hand always gives the same layout. It only decides the DISPLAY; engine.js arrange()
// (which the computer players also use to judge a hand) is not touched.
//   1. arrange() splits the hand into melds, pairs/搭子 and lone cards.
//   2. A lone card joins the stack it still works with. A stack never grows past 4 cards (so a 2-card stack takes at most 2, a finished 3-card
//      stack at most 1) and a 坎 takes none; a card that finds no room in the stack it prefers goes to the next one it works with, or stays alone:
//        十拾 + 七 -> 七十拾;   一二三 + 一 + 贰 -> 一一二三 and 贰 alone.
//      A finished 3-card stack only takes a card of a number it already holds, or one that lengthens its run (一二三 takes 四, not 五).
//   3. A lone card that works with nothing stays alone, one column each.
// Two cards "work together" when some legal 3-card meld holds both: the same number (either size), neighbours,
// one apart, or two of 二七十.
const _arrange = typeof arrange === 'function' ? arrange : require('./engine.js').arrange;
const _isRed = (t) => t % 10 === 1 || t % 10 === 6 || t % 10 === 9;   // 二 七 十 (and the big forms)
const MAXLEN = 4;   // the longest stack drawn: a deeper one cannot keep every head character clear of the bottom bar and of the next card
// strength of the tie between two cards: 1 = same number or neighbours, 0.8 = one apart or two of 二七十, 0 = none
function linkOf(a, b) {
  if (a % 10 === b % 10) return 1;
  if ((a < 10) !== (b < 10)) return 0;
  const d = Math.abs(a - b);
  return d === 1 ? 1 : d === 2 || (_isRed(a) && _isRed(b)) ? 0.8 : 0;
}
// can loose card s join a finished 3-card stack g? only a card of a number g already holds, or one that lengthens its run
function fitsDone(s, g) {
  if (g.some((t) => t % 10 === s % 10)) return 1;
  const run = g[1] === g[0] + 1 && g[2] === g[1] + 1;
  return run && (s < 10) === (g[0] < 10) && (s === g[0] - 1 || s === g[2] + 1) ? 1 : 0;
}
function stacksOf(hand) {
  const gs = _arrange(hand).groups.map((g) => g.slice().sort((a, b) => a - b));
  const multi = gs.filter((g) => g.length > 1).sort((a, b) => a[0] - b[0]);
  const singles = gs.filter((g) => g.length === 1).map((g) => g[0]).sort((a, b) => a - b);
  // a 坎 (three of one card) is locked and takes nothing; every other stack takes loose cards up to MAXLEN cards in all, and no more than two
  const room = multi.map((g) => (g.length >= 3 && g[0] === g[g.length - 1] ? 0 : Math.max(0, Math.min(2, MAXLEN - g.length)))), cand = [];
  singles.forEach((s, si) => multi.forEach((g, gi) => {
    const v = !room[gi] ? 0 : g.length > 2 ? fitsDone(s, g) : Math.max.apply(null, g.map((t) => linkOf(s, t)));
    if (v) cand.push({ s, si, gi, v });
  }));
  // strongest tie first; then the stack with fewer cards; then lower card, lower stack (all ties are broken by position, so the result is deterministic)
  cand.sort((a, b) => b.v - a.v || multi[a.gi].length - multi[b.gi].length || a.s - b.s || a.si - b.si || a.gi - b.gi);
  const used = new Set();
  for (const c of cand) {
    if (!room[c.gi] || used.has(c.si)) continue;
    room[c.gi]--; used.add(c.si); multi[c.gi].push(c.s);
  }
  multi.forEach((g) => g.sort((a, b) => a % 10 - b % 10 || a - b));   // drawn by number, the small form before the big one
  multi.sort((a, b) => Math.min.apply(null, a) - Math.min.apply(null, b));   // same order as before: small-case stacks first, then big
  singles.forEach((s, si) => { if (!used.has(si)) multi.push([s]); });
  return multi;
}
if (typeof module !== 'undefined') module.exports = { stacksOf, linkOf, fitsDone, MAXLEN };
