// How the player's hand is laid out into stacks (stacks.js). Expected values are WRITTEN OUT BY HAND below (from the rule "related cards
// together, unrelated cards alone"); nothing is computed by the function under test. The relation used by the checks comes from
// hucheck.js COMBOS (an independent list of legal 3-card melds), not from stacks.js.
// Usage: node test/stacks.js [random hands per size=3000]. Exits 1 on any failure.
const { stacksOf, linkOf } = require('../stacks.js');
const { arrange } = require('../engine.js');
const { COMBOS } = require('./hucheck.js');
const NAMES = '一二三四五六七八九十壹贰叁肆伍陆柒捌玖拾';
const H = (s) => { const h = Array(20).fill(0); for (const c of s) { if (NAMES.indexOf(c) < 0) throw new Error('bad card ' + c); h[NAMES.indexOf(c)]++; } return h; };
const show = (st) => st.map((g) => g.map((t) => NAMES[t]).join(''));
let bad = 0; const fail = (what) => { bad++; if (bad <= 12) console.log('FAIL', what); };
// ---- 1. hand-written layouts. Each stack is listed in the order it is drawn (by number, small before big); stacks left to right: smallest card first, lone cards last.
const CASES = [
  // Jerry, item 1: 七 lone beside 十拾 belongs with them (二七十 needs 七十, a 绞 needs 十拾)
  ['十拾七', ['七十拾']],
  // Jerry, item 2: the cards of 11223 belong together and 八 stays a loose card on its own. A stack is never longer than 4 cards, so of the two
  // lone cards beside a finished 3-card stack the lower one joins it (both are the same number as a card of the stack, equally strong) and the other
  // stays alone, after 八 in the order of the loose cards. Every reading where a lone card of the 11223 group exists:
  ['一一二三贰八', ['一一二三', '八', '贰']],       // 一二三 + 一 + 贰
  ['一二二三壹八', ['一二二三', '八', '壹']],       // 一二三 + 二 + 壹
  ['一壹贰贰叁八', ['一壹贰叁', '八', '贰']],       // 壹贰叁 + 一 + 贰
  ['二壹壹贰叁八', ['壹二贰叁', '八', '壹']],       // 壹贰叁 + 壹 + 二
  ['一一二三贰捌', ['一一二三', '贰', '捌']],       // 八 as a big card
  // readings where nothing is lone inside the group: the stacks arrange() already makes stay as they are, 八 is never put into one of them
  ['一一二二三八', ['一二三', '一二', '八']],
  ['壹壹贰贰叁八', ['壹贰叁', '壹贰', '八']],
  // unrelated cards each stand alone (no "three loose cards in one stack")
  ['一一二二叁八', ['一一', '二二', '八', '叁']],
  ['四八壹陆', ['四', '八', '壹', '陆']],
  // a 坎 is locked and takes nothing; a finished 一二三 takes a card of a number it holds or the next in its run, not a card one further away
  ['三三三四', ['三三三', '四']],
  ['一二三四', ['一二三四']],
  ['一二三五', ['一二三', '五']],
  // a lone card that could join two stacks: the stronger tie wins, whatever the position or length of the stack (strongest first, then the stack with fewer cards)
  ['一一三四四', ['一一', '三四四']],             // 三 is one apart from 一一 and a neighbour of 四四: the neighbour wins, though 一一 stands first
  ['一一三贰叁', ['一一', '贰三叁']],             // 三 is one apart from 一一 and the same number as 叁: the same number wins, though 一一 stands first
  ['一一二三壹贰', ['一二三', '一壹贰']],         // 一 is the same number in 一二三 and in 壹贰, equally strong: it goes to 壹贰, the stack with fewer cards, though 一二三 stands first
  // no stack grows past 4 cards: a finished 3-card stack takes one card, the next one that works with it looks for another stack, else stays alone
  ['三三四五贰贰肆', ['三三四五', '贰贰肆']],     // 三 and 肆 are both the same number as a card of 三四五 and it has room for one: 三 (the lower) takes it, 肆 goes on to 贰贰 (one apart)
  ['四叁肆伍伍柒柒', ['叁四肆伍', '伍柒柒']],     // 四 (the same number as 肆) and 伍 (the same number as 伍) both fit 叁肆伍 and it has room for one: 四, the lower, takes it, 伍 goes on to 柒柒 (one apart)
];
for (const [hand, want] of CASES) {
  const got = show(stacksOf(H(hand)));
  if (got.join('|') !== want.join('|')) fail('layout of ' + hand + ': got ' + got.join(' | ') + ', want ' + want.join(' | '));
}
// ---- 2. properties on random hands (14/15/20/21 cards, fixed seed)
let seed = 20261206; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const LINK = Array.from({ length: 20 }, () => Array(20).fill(false));
for (const { g } of COMBOS) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== j) LINK[g[i]][g[j]] = true;
// the module's own notion of "works together" must be the legal-meld relation, for every ordered pair of card types
for (let a = 0; a < 20; a++) for (let b = 0; b < 20; b++) if ((linkOf(a, b) > 0) !== LINK[a][b]) fail('linkOf(' + NAMES[a] + ', ' + NAMES[b] + ') disagrees with the legal melds');
const N = +process.argv[2] || 3000;
for (const k of [14, 15, 20, 21]) for (let it = 0; it < N;) {
  const deck = []; for (let t = 0; t < 20; t++) for (let j = 0; j < 4; j++) deck.push(t);
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const h = Array(20).fill(0); deck.slice(0, k).forEach((t) => h[t]++);
  if ([...h].some((n) => n >= 4)) continue;                       // four of a card is melded before it ever reaches the hand: deal again
  it++;
  const copy = h.slice(), st = stacksOf(h), tag = k + ' cards ' + show(st).join('|');
  if (h.join() !== copy.join()) fail('input hand was modified');
  const c = Array(20).fill(0); st.forEach((g) => g.forEach((t) => c[t]++));
  if (c.join() !== h.join()) fail('cards lost, duplicated or invented: ' + tag);
  if (st.some((g) => !g.length || g.length > 4)) fail('empty stack or more than 4 cards: ' + tag);
  if (JSON.stringify(st) !== JSON.stringify(stacksOf(h))) fail('not deterministic: ' + tag);
  for (const g of st) if (g.length >= 3 && g.filter((t) => t === g[0]).length >= 3 && g.length !== g.filter((t) => t === g[0]).length) fail('a 坎 took another card: ' + tag);
  // only loose cards move: every pair/meld arrange() made sits whole in its own stack, and no other multi-card stack appears
  const made = arrange(h).groups.filter((g) => g.length > 1), left = st.filter((g) => g.length > 1);
  if (made.length !== left.length) fail('arrange() made ' + made.length + ' multi-card groups but ' + left.length + ' stacks: ' + tag);
  const holds = (s, g) => { const r = s.slice(); return g.every((t) => { const p = r.indexOf(t); if (p < 0) return false; r.splice(p, 1); return true; }); };
  const place = (i, used) => {                                     // every group gets a stack of its own that holds it whole
    if (i === made.length) return true;
    for (let j = 0; j < left.length; j++) if (!used[j] && holds(left[j], made[i])) { used[j] = true; if (place(i + 1, used)) return true; used[j] = false; }
    return false;
  };
  if (made.length === left.length && !place(0, [])) fail('a group of arrange() was split or merged: ' + made.map((g) => g.map((t) => NAMES[t]).join('')).join(' ') + ' in ' + tag);
  // a loose card is never left beside a stack it could still join: it must not be linked to any 2-card stack, nor to another loose card
  const lone = st.filter((g) => g.length === 1).map((g) => g[0]), two = st.filter((g) => g.length === 2);
  for (const a of lone) { for (const g of two) if (g.some((t) => LINK[a][t])) fail('loose ' + NAMES[a] + ' is linked to the stack ' + g.map((t) => NAMES[t]).join('') + ': ' + tag); }
  for (let i = 0; i < lone.length; i++) for (let j = i + 1; j < lone.length; j++) if (LINK[lone[i]][lone[j]]) fail('two linked loose cards ' + NAMES[lone[i]] + NAMES[lone[j]] + ': ' + tag);
  // nor beside a finished 3-card stack that took nothing and could (a card of a number it holds, or the next in its run): 坎 excluded, they take nothing
  const sorted = (g) => g.slice().sort((x, y) => x - y).join(), madeKeys = made.map(sorted);
  const takes = (a, g) => g.some((t) => t % 10 === a % 10) || (g[1] === g[0] + 1 && g[2] === g[1] + 1 && (a < 10) === (g[0] < 10) && (a === g[0] - 1 || a === g[2] + 1));
  for (const a of lone) for (const g of st) if (g.length === 3 && !(g[0] === g[1] && g[1] === g[2]) && madeKeys.indexOf(sorted(g)) >= 0 && takes(a, g)) fail('loose ' + NAMES[a] + ' is left beside the finished stack ' + g.map((t) => NAMES[t]).join('') + ' that has room: ' + tag);
  // order, as before: stacks start with a non-decreasing card (small-case stacks first, then big), then the loose cards, lowest first
  const firsts = left.map((g) => Math.min(...g)); for (let i = 1; i < firsts.length; i++) if (firsts[i] < firsts[i - 1]) fail('stack order: ' + tag);
  if (st.findIndex((g) => g.length === 1) >= 0 && st.slice(st.findIndex((g) => g.length === 1)).some((g) => g.length > 1)) fail('a loose card is not last: ' + tag);
  for (let i = 1; i < lone.length; i++) if (lone[i] < lone[i - 1]) fail('loose cards out of order: ' + tag);
}
console.log(bad ? bad + ' failure(s)' : 'stacks: all checks passed (' + CASES.length + ' hand-written layouts, random hands ' + N + ' x 4 sizes)');
process.exit(bad ? 1 : 0);
