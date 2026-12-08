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
// ---- 手动理牌 (B-73): with 自动理牌 switched off the player decides which card lies in which stack. The functions below are pure (ui.js keeps the layout and calls them);
// a layout is a list of stacks from left to right, each a list of 1 to MAXLEN cards. Nothing here is a rule: 胡, 听 and 吃 look at the cards of the hand, never at the stacks.
const MAXSTACKS = 10;   // the most stacks the player may make: with more, the next stack covers the head character of a stack's first card (the fan is 58 degrees wide at most)
const _E = typeof HU === 'object' && typeof comboHu === 'function' ? { HU, big, comboHu }
  : (() => { const e = require('./engine.js'); return { HU: e.HU, big: e.big, comboHu: (g) => e.Game.prototype.addMeld.call({ players: [{ melds: [] }] }, 0, 'chi', g[0], g).hu }; })();
const _byNum = (a, b) => a % 10 - b % 10 || a - b;   // inside a stack: by number, the small form before the big one (as stacksOf draws them)
const MELD_NAME = { ti: '提', kan: '坎', seq: '一句话', erqishi: '二七十', jiao: '绞牌', pair: '对' };
// What a stack is, for the small note under it: null, or { kind, name, hu } when its cards are exactly one legal meld of the hand (提, 坎, 一句话, 二七十, 绞牌) or a pair (对, no 胡息).
// Whether three cards are a meld is asked of engine.js arrange (three cards that come back as one group), and the 胡息 are the engine's own (HU, comboHu).
function stackMeld(cards) {
  const n = cards.length, t = cards[0], same = cards.every((x) => x === t);
  if (n === 2) return same ? { kind: 'pair', name: MELD_NAME.pair, hu: null } : null;
  if (n === 4) return same ? { kind: 'ti', name: MELD_NAME.ti, hu: _E.HU.ti[_E.big(t)] } : null;
  if (n !== 3) return null;
  if (same) return { kind: 'kan', name: MELD_NAME.kan, hu: _E.HU.kan[_E.big(t)] };
  const hand = Array(20).fill(0); cards.forEach((x) => hand[x]++);
  const gs = _arrange(hand).groups; if (gs.length !== 1 || gs[0].length !== 3) return null;
  const g = cards.slice().sort((a, b) => a - b), jiao = (g[0] < 10) !== (g[2] < 10), red = !jiao && g.every(_isRed);
  return { kind: jiao ? 'jiao' : 'seq', name: MELD_NAME[jiao ? 'jiao' : red ? 'erqishi' : 'seq'], hu: _E.comboHu(g) };
}
// Moves card k of stack g. to = { stack: j }: into stack j;  to = { gap: j }: out into a stack of its own in front of stack j (j = lay.length: after the last one).
// Returns { lay, g, k } (a new layout and where the card is now), or { err } when it cannot be done: 'same' (it would change nothing), 'full' (stack j has MAXLEN cards),
// 'cap' (there are MAXSTACKS stacks and this would make one more), 'bad'. A stack left empty is gone.
function layMove(lay, g, k, to) {
  if (!lay[g] || lay[g][k] == null || !to) return { err: 'bad' };
  const t = lay[g][k], n = lay.length, alone = lay[g].length === 1;
  const L = lay.map((s) => s.slice()); let at;
  if (to.stack != null) {
    const j = to.stack; if (!lay[j]) return { err: 'bad' };
    if (j === g) return { err: 'same' };
    if (lay[j].length >= MAXLEN) return { err: 'full' };
    L[g].splice(k, 1); L[j].push(t); L[j].sort(_byNum); at = L[j];
  } else {
    const j = to.gap; if (!(j >= 0 && j <= n)) return { err: 'bad' };
    if (alone && (j === g || j === g + 1)) return { err: 'same' };
    if (!alone && n >= MAXSTACKS) return { err: 'cap' };
    L[g].splice(k, 1); at = [t]; L.splice(j, 0, at);
  }
  const out = L.filter((s) => s.length);
  return { lay: out, g: out.indexOf(at), k: at.indexOf(t) };
}
// One step to the left (dir -1) or right (dir 1) for the buttons and the arrow keys. The places from left to right are: a stack of its own before the first stack, the first stack,
// a stack of its own between the first and the second, the second stack, ... The card goes to the nearest place on that side it can go to. Returns layMove's answer for it
// (with cap: true when a stack of its own was skipped because there are MAXSTACKS stacks), or { err: 'end' | 'cap' } with no place on that side.
function layStep(lay, g, k, dir) {
  let cap = false;
  for (let pos = 2 * g + 1 + dir; pos >= 0 && pos <= 2 * lay.length; pos += dir) {
    const r = layMove(lay, g, k, pos % 2 ? { stack: (pos - 1) / 2 } : { gap: pos / 2 });
    if (!r.err) { if (cap) r.cap = true; return r; }
    if (r.err === 'cap') cap = true;
  }
  return { err: cap ? 'cap' : 'end' };
}
// Brings a layout in line with the hand (counts per card type), moving nothing that need not move. Cards that left the hand leave their stacks: first the one the player
// played (gone = { g, k }), then, of several copies, the one whose stack holds more of the cards leaving with it (a 吃 takes the 一二三 the player put together), then the later stack.
// A card new to the hand (补张) joins a stack it works with and that has room, else makes a stack at the right end (past MAXSTACKS: joins any stack with room). Empty stacks are gone.
// Returns { lay, changed, left }: left lists the cards that left, each as { g, k, t }, its place in the layout that was given.
function laySync(lay, hand, gone) {
  const L = lay.map((s) => s.slice()), over = Array(20).fill(0), at = lay.map((s) => s.map((t, k) => k)), went = []; let changed = false, left = 0;
  const take = (g, k) => { went.push({ g, k: at[g][k], t: L[g][k] }); at[g].splice(k, 1); L[g].splice(k, 1); };
  L.forEach((s) => s.forEach((t) => over[t]++));
  for (let t = 0; t < 20; t++) { over[t] -= hand[t]; if (over[t] > 0) left += over[t]; }
  if (gone && L[gone.g] && L[gone.g][gone.k] != null && over[L[gone.g][gone.k]] > 0) { over[L[gone.g][gone.k]]--; left--; take(gone.g, gone.k); changed = true; }
  while (left > 0) {
    let best = null;
    L.forEach((s, gi) => {
      const need = over.slice(); let score = 0; s.forEach((t) => { if (need[t] > 0) { need[t]--; score++; } });
      s.forEach((t, k) => { if (over[t] > 0 && (!best || score > best.score || (score === best.score && gi >= best.g))) best = { g: gi, k, score }; });
    });
    over[L[best.g][best.k]]--; left--; take(best.g, best.k); changed = true;
  }
  let out = L.filter((s) => s.length);
  for (let t = 0; t < 20; t++) for (; over[t] < 0; over[t]++) {
    let to = null, v = 0;
    out.forEach((s) => { if (s.length >= MAXLEN) return; const w = Math.max.apply(null, s.map((x) => linkOf(t, x))); if (w > v || (w && w === v && s.length < to.length)) { v = w; to = s; } });
    if (!to && out.length >= MAXSTACKS) to = out.filter((s) => s.length < MAXLEN).pop();
    if (to) { to.push(t); to.sort(_byNum); } else out.push([t]);
    changed = true;
  }
  return { lay: out, changed, left: went };
}
if (typeof module !== 'undefined') module.exports = { stacksOf, linkOf, fitsDone, MAXLEN, MAXSTACKS, MELD_NAME, stackMeld, layMove, layStep, laySync };
