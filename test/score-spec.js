// The scoring of a win, written out from the rule table in docs/rules.md and NOT read from engine.js: the one independent copy that test/flow.js and
// test/sim.js both check the engine against. A deliberate change of scoring is made here once (with the hand-written cases that pin it), not in each script.
// Every function takes what the checking script itself saw happen, never the engine's own 名堂 list.
//   isRed(t)             二 七 十 贰 柒 拾
//   qidong(r, x)         祁东 囤 × 番: { units, tun, fan, ids }
//                          r: { h: the winning hand (h.hu, h.groups[].cards), src: 'self' | 'flip' | 'discard' }
//                          x: { tian, di, xing (cards of the hand that match the 醒 card), lz2 (两立直 held) }
//   fangpao(r, x)        冷江 放炮罚: { units, ids, dapao }
//                          x: { tian, di, deckLeft (cards left in the deck when the card came), paoCap (放炮封顶, g.paoCap: 100 or 200) }
'use strict';
const isRed = (t) => t % 10 === 1 || t % 10 === 6 || t % 10 === 9;
const cardsOf = (h) => h.groups.reduce((a, gr) => a.concat(gr.cards), []);
// 碰碰胡: every 门子 is three or four of one card (坎, 碰, 偎, 提, 跑), the 将 may be a pair. Told from the cards, not from the engine's kind labels.
function allSets(h) {
  const rest = h.groups.filter((gr) => !(gr.cards.length >= 3 && gr.cards.every((t) => t === gr.cards[0])));
  return rest.length === 0 || (rest.length === 1 && rest[0].cards.length === 2 && rest[0].cards[0] === rest[0].cards[1]);
}
// 祁东: 囤 = floor((胡息 - 3) / 3), + 1 囤 per card of the hand that matches the 醒 card, × the 番 of the 名堂 added up (1 without any).
// 天胡 and 地胡 are 5 番 and do not stack 自摸 or 两立直; a win can be only one of 天胡 and 地胡 (天胡 first).
function qidong(r, x) {
  const cards = cardsOf(r.h), reds = cards.filter(isRed).length, ids = [];
  let fan = 0;
  const add = (id, n) => { fan += n; ids.push(id); };
  if (x.tian) add('tian', 5); else if (x.di) add('di', 5);
  if (reds === 0) add('hei', 5);
  if (reds >= 10) add('dahong', 5);
  if (reds === 1) add('yidianhong', 3);
  if (cards.every((t) => t >= 10)) add('quanda', 3);
  if (cards.every((t) => t < 10)) add('quanxiao', 3);
  if (allSets(r.h)) add('pengpeng', 3);
  if (x.lz2 && !x.tian && !x.di) add('lianglizhi', 2);
  if (r.src === 'self' && !x.tian && !x.di) add('zimo', 2);
  const tun = Math.floor((r.h.hu - 3) / 3);
  return { units: (tun + (x.xing || 0)) * (fan || 1), tun, fan: fan || 1, ids };
}
// 冷江 放炮罚 win value: 名堂 double the 胡息 or make the win count as 100; everything stacks, at most 200. 天胡 with any other 名堂 is 200.
// A win on a discard (放炮) is worth at most paoCap, for the winner and the discarder alike.
function fangpao(r, x) {
  const cards = cardsOf(r.h), reds = cards.filter(isRed).length, ids = [];
  let hundred = false, mult = 1;
  const h100 = (id) => { hundred = true; ids.push(id); }, x2 = (id) => { mult *= 2; ids.push(id); };
  if (x.tian) h100('tian');
  if (x.di) h100('di');
  if (reds >= 13) h100('shisanhong'); else if (reds >= 10) x2('honghu');
  if (reds === 0) h100('wuhu');
  if (reds === 1) x2('yidianhong');
  // 一块匾 (冷江's local rule: 只有一注牌为红色): all the red cards lie in one 门子, that 门子 has no black card in it, and it is not the 将.
  // The 将 is told apart by its size (the only group of two cards), not by the engine's kind label, and every kind of 门子 counts
  // (一句话, 绞牌, 坎, 碰, 偎, 提, 跑, 吃). `kind` is only used for the counters.
  const homes = new Set(); r.h.groups.forEach((gr, gi) => gr.cards.forEach((c) => { if (isRed(c)) homes.add(gi); }));
  if (homes.size === 1) { const only = r.h.groups[[...homes][0]]; if (only.cards.length >= 3 && only.cards.every(isRed)) { x2('yikuaibian'); ids.push('yikuaibian:' + only.kind); } }
  if (r.h.hu === 30) h100('sanshihu');
  if (r.h.hu === 20) x2('kahu');
  if (r.src !== 'discard' && x.deckLeft === 0) x2('haidi');
  if (r.src === 'self' && !x.tian && !x.di) x2('zimo');      // 天胡 and 地胡 do not stack 自摸
  // 大炮: a win on the round's first card (地胡) is a fixed 100 (放炮封顶 200: 200 when the hand has any other 名堂), not doubled
  if (x.di) return { units: x.paoCap === 200 && ids.length > 1 ? 200 : 100, ids, dapao: true };
  if (x.tian && ids.length > 1) return { units: 200, ids };
  return { units: Math.min(r.src === 'discard' ? x.paoCap : 200, (hundred ? Math.max(r.h.hu, 100) : r.h.hu) * mult), ids };
}
module.exports = { isRed, qidong, fangpao };
