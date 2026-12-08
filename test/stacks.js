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
// ---- 3. 手动理牌 (B-73): the pure functions ui.js keeps the player's own layout with. Expected values are written out by hand or come from hucheck.js COMBOS and engine.js HU.
const { stackMeld, layMove, layStep, laySync, MAXLEN, MAXSTACKS } = require('../stacks.js');
const { HU } = require('../engine.js');
const L = (s) => s.split(' ').map((g) => [...g].map((c) => NAMES.indexOf(c)));
const str = (lay) => show(lay).join(' ');
// 3a. the note of a stack: every multiset of 2, 3 and 4 card types. Three different-looking cards are a meld exactly when COMBOS lists them, with COMBOS' 胡息; 坎 and 提 by engine.js HU; a pair is 对.
{
  const key = (g) => g.slice().sort((a, b) => a - b).join(), legal = new Map(COMBOS.map((c) => [key(c.g), c]));
  let melds = 0;
  for (let a = 0; a < 20; a++) for (let b = a; b < 20; b++) {
    const m2 = stackMeld([b, a]); if ((a === b) !== !!m2 || (m2 && (m2.name !== '对' || m2.hu != null))) fail('stackMeld pair ' + NAMES[a] + NAMES[b]);
    for (let c = b; c < 20; c++) {
      const m = stackMeld([c, a, b]), tag = 'stackMeld ' + NAMES[a] + NAMES[b] + NAMES[c] + ' = ' + JSON.stringify(m);
      if (a === c) { if (!m || m.kind !== 'kan' || m.name !== '坎' || m.hu !== HU.kan[a >= 10 ? 1 : 0]) fail(tag); continue; }
      const want = legal.get(key([a, b, c]));
      if (!want !== !m) { fail(tag + ', COMBOS says ' + (want ? 'legal' : 'no meld')); continue; }
      if (!m) continue;
      melds++;
      const jiao = (a < 10) !== (c < 10), red = [a, b, c].every((t) => [1, 6, 9].indexOf(t % 10) >= 0);
      if (m.hu !== want.hu || m.kind !== (jiao ? 'jiao' : 'seq') || m.name !== (jiao ? '绞牌' : red ? '二七十' : '一句话')) fail(tag + ', want ' + want.hu + ' 胡');
      for (let d = 0; d < 20; d++) { const m4 = stackMeld([a, b, c, d]); if (m4) fail('stackMeld: four cards that are not one card are no meld: ' + NAMES[a] + NAMES[b] + NAMES[c] + NAMES[d]); }
    }
    const m4 = stackMeld([a, a, a, a]); if (!m4 || m4.kind !== 'ti' || m4.name !== '提' || m4.hu !== HU.ti[a >= 10 ? 1 : 0]) fail('stackMeld 提 ' + NAMES[a]);
  }
  const want3 = COMBOS.filter((c) => c.g[0] !== c.g[2] || c.g[0] !== c.g[1]).length;
  if (melds !== want3) fail('stackMeld found ' + melds + ' melds of three, COMBOS has ' + want3 + ' that are not three of one card');
  if (stackMeld([3]) || JSON.stringify(stackMeld([0, 1, 2])) !== '{"kind":"seq","name":"一句话","hu":3}' || JSON.stringify(stackMeld([11, 16, 19])) !== '{"kind":"seq","name":"二七十","hu":6}' || stackMeld([3, 4, 5]).hu !== 0 || stackMeld([0, 10, 10]).hu !== 0) fail('stackMeld: the hand-written values');
}
// 3b. layMove, by hand: [layout, stack, card, to, answer]
for (const [lay, g, k, to, want] of [
  ['一二 五 七八', 0, 1, { stack: 1 }, '一 二五 七八'],                  // into another stack
  ['一二 五 七八', 1, 0, { stack: 0 }, '一二五 七八'],                   // the stack it left is gone
  ['一二 五 七八', 2, 0, { stack: 0 }, '一二七 五 八'],
  ['一二 五 七八', 0, 0, { gap: 0 }, '一 二 五 七八'],                   // out into a stack of its own: at the left end
  ['一二 五 七八', 0, 0, { gap: 1 }, '二 一 五 七八'],
  ['一二 五 七八', 0, 0, { gap: 3 }, '二 五 七八 一'],                   // at the right end
  ['一二 五 七八', 1, 0, { gap: 3 }, '一二 七八 五'],                    // a lone card changes place
  ['一二 五 七八', 1, 0, { gap: 0 }, '五 一二 七八'],
  ['一二 五 七八', 1, 0, { gap: 1 }, 'same'], ['一二 五 七八', 1, 0, { gap: 2 }, 'same'], ['一二 五 七八', 0, 0, { stack: 0 }, 'same'],
  ['一二三四 五 七八', 1, 0, { stack: 0 }, 'full'],                      // a stack never has more than 4 cards
  ['一二三 五 七八', 1, 0, { stack: 0 }, '一二三五 七八'],
  ['壹二 一', 1, 0, { stack: 0 }, '一壹二'],                             // inside a stack: by number, small before big
  ['一二 五', 0, 5, { stack: 1 }, 'bad'], ['一二 五', 0, 0, { gap: 4 }, 'bad'], ['一二 五', 0, 0, { stack: 2 }, 'bad'],
  ['一 二 三 四 五 六 七 八 九 十十', 9, 0, { gap: 0 }, 'cap'],          // 10 stacks: not one more
  ['一 二 三 四 五 六 七 八 九 十十', 9, 0, { stack: 0 }, '一十 二 三 四 五 六 七 八 九 十'],
  ['一 二 三 四 五 六 七 八 九 十十', 0, 0, { gap: 10 }, '二 三 四 五 六 七 八 九 十十 一'],          // a lone card may still change place
  ['一 二 三 四 五 六 七 八 九十十', 8, 0, { gap: 0 }, '九 一 二 三 四 五 六 七 八 十十'],            // the tenth stack can be made
  ['一 二 三 四 五 六 七 八 九 十 壹壹', 10, 0, { gap: 0 }, 'cap'],          // a hand that stacksOf laid out in more than 10 stacks: not one more either
]) {
  const before = lay, r = layMove(L(lay), g, k, to), got = r.err || str(r.lay);
  if (got !== want) fail('layMove ' + lay + ' [' + g + '][' + k + '] -> ' + JSON.stringify(to) + ': got ' + got + ', want ' + want);
  if (!r.err && r.lay[r.g][r.k] !== L(lay)[g][k]) fail('layMove ' + before + ': says the card is at [' + r.g + '][' + r.k + '], it is not');
}
if (MAXSTACKS !== 10 || MAXLEN !== 4) fail('MAXSTACKS / MAXLEN changed: the cases above are written for 10 and 4');
// 3c. layStep, by hand: one place to the left / right, over the places it cannot go to
for (const [lay, g, k, dir, want] of [
  ['一二 五 七八', 0, 0, 1, '二 一 五 七八'], ['一二 五 七八', 0, 0, -1, '一 二 五 七八'],
  ['二 一 五 七八', 1, 0, 1, '二 一五 七八'], ['二 一 五 七八', 1, 0, -1, '一二 五 七八'],
  ['一二 五 七八', 1, 0, 1, '一二 五七八'], ['一二 五 七八九十', 1, 0, 1, '一二 七八九十 五'], ['一二 五 七八九十', 2, 0, 1, '一二 五 八九十 七'],
  ['一二 五', 1, 0, 1, 'end'], ['一二 五', 0, 0, -1, '一 二 五'], ['一 二', 0, 0, -1, 'end'], ['一二三四 五', 1, 0, -1, '五 一二三四'],
  ['一 二 三 四 五 六 七 八 九 十十', 9, 0, 1, 'cap'], ['一 二 三 四 五 六 七 八 九 十十', 9, 0, -1, '一 二 三 四 五 六 七 八 九十 十'],
]) {
  const r = layStep(L(lay), g, k, dir), got = r.err || str(r.lay);
  if (got !== want) fail('layStep ' + lay + ' [' + g + '][' + k + '] ' + (dir > 0 ? 'right' : 'left') + ': got ' + got + ', want ' + want);
}
if (!layStep(L('一 二 三 四 五 六 七 八 九 十十'), 9, 0, -1).cap) fail('layStep: says nothing of the stack of its own it skipped at 10 stacks');
// 3d. laySync, by hand: [layout, hand now, the card the player played, answer]
for (const [lay, hand, gone, want] of [
  ['一二三 五五 七八', '一二三五五七八', null, '一二三 五五 七八'],            // nothing left: nothing moves
  ['一二三 五五 七八', '一二三五七八', null, '一二三 五 七八'],
  ['一二三 五 五 七八', '一二三五七八', { g: 1, k: 0 }, '一二三 五 七八'],
  ['五七 五八', '五七八', { g: 0, k: 0 }, '七 五八'], ['五七 五八', '五七八', { g: 1, k: 0 }, '五七 八'], ['五七 五八', '五七八', null, '五七 八'],
  ['一二 三 一二三', '一二三', null, '一二 三'],                               // a 吃 of 一二三 takes the three the player put together
  ['一二三 一二 三', '一二三', null, '一二 三'],
  ['一一 一 五', '一五', null, '一 五'],                                        // a 碰 / 偎 takes two
  ['一二 五', '一二五六', null, '一二 五六'], ['一二 五', '一二五九', null, '一二 五 九'],      // a card new to the hand
  ['一二三四 五', '', null, ''],
]) {
  const r = laySync(L(lay), H(hand), gone), got = str(r.lay);
  if (got !== want) fail('laySync ' + lay + ' with hand ' + hand + ': got ' + got + ', want ' + want);
  if (r.changed !== (str(L(lay)) !== want)) fail('laySync ' + lay + ': changed says ' + r.changed);
}
// which cards left (the flights of the player's own meld start there): the card played first, then the copies of the stack the 吃 takes
for (const [lay, hand, gone, want] of [['一二 三 一二三', '一二三', null, '2,2 2,1 2,0'], ['五七 五八', '五七八', { g: 0, k: 0 }, '0,0'], ['五七 五八', '五七八', null, '1,0'], ['一一 一 五', '一五', null, '0,1 1,0'], ['一二 五', '一二五六', null, ''], ['一二三 五', '五', { g: 0, k: 0 }, '0,0 0,2 0,1']]) {
  const r = laySync(L(lay), H(hand), gone), got = r.left.map((x) => x.g + ',' + x.k).join(' ');
  if (got !== want || r.left.some((x) => L(lay)[x.g][x.k] !== x.t)) fail('laySync ' + lay + ' with hand ' + hand + ': left is ' + JSON.stringify(r.left) + ', want ' + want);
}
// 3e. random hands and random moves: cards are never lost or made, no stack is empty or longer than 4, the count of stacks never grows past 10 by a move,
// and when cards leave the hand every card that stays keeps its stack mates and its order (the layout without the cards that left)
for (let it = 0; it < 2000; it++) {
  const k = [14, 15, 20, 21][it % 4], deck = []; for (let t = 0; t < 20; t++) for (let j = 0; j < 4; j++) deck.push(t);
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const h = Array(20).fill(0); deck.slice(0, k).forEach((t) => h[t]++);
  let lay = stacksOf(h);
  const okLay = (lay, hand, what) => {
    const c = Array(20).fill(0); lay.forEach((g) => g.forEach((t) => c[t]++));
    if (c.join() !== hand.join()) fail(what + ': cards lost or made: ' + str(lay));
    if (lay.some((g) => !g.length || g.length > 4)) fail(what + ': empty stack or more than 4 cards: ' + str(lay));
  };
  for (let m = 0; m < 30 && lay.length; m++) {
    const g = Math.floor(rnd() * lay.length), kk = Math.floor(rnd() * lay[g].length), was = JSON.stringify(lay), n0 = lay.length;
    const r = rnd() < 0.3 ? layStep(lay, g, kk, rnd() < 0.5 ? -1 : 1) : layMove(lay, g, kk, rnd() < 0.5 ? { stack: Math.floor(rnd() * lay.length) } : { gap: Math.floor(rnd() * (lay.length + 1)) });
    if (JSON.stringify(lay) !== was) fail('a move changed the layout it was given');
    if (r.err) continue;
    okLay(r.lay, h, 'move');
    if (r.lay.length > n0 && r.lay.length > MAXSTACKS) fail('a move made stack ' + r.lay.length);
    if (r.lay[r.g][r.k] !== lay[g][kk]) fail('a move lost track of its card');
    lay = r.lay;
    if (rnd() < 0.2) {            // some cards leave the hand
      const out = []; for (let q = 1 + Math.floor(rnd() * 3); q > 0; q--) { const left = h.map((n, t) => (n ? t : -1)).filter((t) => t >= 0); if (!left.length) break; const t = left[Math.floor(rnd() * left.length)]; h[t]--; out.push(t); }
      const s = laySync(lay, h, null); okLay(s.lay, h, 'sync');
      // left: the cards that left, each at its place in the old layout; striking exactly those out gives the new one
      { const L2 = lay.map((g2) => g2.map((t) => t)); for (const x of s.left) { if (lay[x.g][x.k] !== x.t || L2[x.g][x.k] === -1) fail('sync: left names ' + JSON.stringify(x) + ' in ' + str(lay)); L2[x.g][x.k] = -1; }
        if (s.left.map((x) => x.t).sort().join() !== out.slice().sort().join() || JSON.stringify(L2.map((g2) => g2.filter((t) => t >= 0)).filter((g2) => g2.length)) !== JSON.stringify(s.lay)) fail('sync: left is ' + JSON.stringify(s.left) + ' for ' + str(lay) + ' -> ' + str(s.lay)); }
      // what stays is the old layout with some copies of the cards that left struck out: every new stack is, in order, part of an old stack, in the old order of the stacks
      let j = 0;
      for (const g2 of s.lay) { for (; j < lay.length; j++) { let p = 0; for (const t of lay[j]) if (p < g2.length && g2[p] === t) p++; if (p === g2.length && lay[j].length - g2.length <= out.length) break; } if (j++ >= lay.length) { fail('sync moved a card that stayed: ' + str(lay) + ' -> ' + str(s.lay)); break; } }
      lay = s.lay;
      if (JSON.stringify(laySync(lay, h, null)) !== JSON.stringify({ lay, changed: false, left: [] })) fail('sync of a layout that fits the hand changed it');
    }
  }
}
console.log(bad ? bad + ' failure(s)' : 'stacks: all checks passed (' + CASES.length + ' hand-written layouts, random hands ' + N + ' x 4 sizes)');
process.exit(bad ? 1 : 0);
