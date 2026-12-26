// Hand-stacked 冷江 deals for looking at a rule in the browser (qa.html). Only on a test branch, not part of the game.
const QA = (() => {
  const N = '一二三四五六七八九十壹贰叁肆伍陆柒捌玖拾', T = (s) => [...s].map((x) => N.indexOf(x));
  // seats: the 20 cards dealt to each seat (shorter: filled up with single cards); shown: the dealer's 21st card; top: the cards flipped first; end: the far end of the deck, last card first
  function order(o) {
    const left = Array(20).fill(4), hs = o.seats.map(T), tail = T(o.end || ''), top = T(o.top || ''), keep = T(o.keep || ''), take = (t) => { if (--left[t] < 0) throw new Error('more than four of ' + N[t]); return t; };
    [].concat(...hs, T(o.shown), tail, top, keep).forEach(take);
    for (const h of hs) for (let t = 0; h.length < 20; t = (t + 7) % 20) if (left[t] && h.filter((x) => x === t).length < 2) h.push(take(t));
    keep.forEach((t) => left[t]++);
    const out = []; for (let k = 0; k < 20; k++) for (const h of hs) out.push(h[k]);
    const mid = []; for (let t = 0; t < 20; t++) for (let k = 0; k < left[t]; k++) mid.push(t);
    return out.concat(T(o.shown), top, mid, tail.slice().reverse());
  }
  function stream(ord) {
    const want = ord.slice().reverse(), deck = [], rs = []; for (let t = 0; t < 20; t++) for (let k = 0; k < 4; k++) deck.push(t);
    for (let i = 79; i > 0; i--) { let j = i; while (deck[j] !== want[i]) j--; rs.push((j + 0.5) / (i + 1)); const x = deck[i]; deck[i] = deck[j]; deck[j] = x; }
    return () => (rs.length ? rs.shift() : Math.random());
  }
  const DP = '一一一一壹壹壹壹六七八陆柒捌三四五叁肆伍';
  const BIG = '一一一一壹壹壹壹玖玖玖五五五叁肆伍陆陆八';      // two 提, draws 九, then waits for 七: 大卡胡 with 一点珠
  const S = {
    // the player is the dealer (seat 0). say: the answers given by the page, in order; then it waits for a person
    bu: { seats: [DP, '', ''], shown: '九', end: '玖', say: [] },                                        // 庄家两提补牌: draws 玖, then discards
    tian: { seats: [DP, '', ''], shown: '九', end: '九', say: [] },                                      // 补牌天胡: draws 九
    tian3: { seats: ['一一一一壹壹壹壹九九九三四五叁肆伍陆柒八', '', ''], shown: '六', end: '九拾', say: [] },  // the drawn card makes a third 提, another card is drawn
    cap: { seats: ['七捌捌二二十十三四贰柒叁肆伍陆八六七柒玖', BIG, ''], shown: '拾', end: '九', top: '捌', say: ['拾', true, '七'] },   // 放炮: 大卡胡 with 一点珠 (200) on the player's 七
    // seat 1 偎 四, the player then plays its own 四: 明跑
    ming: { seats: ['四捌捌贰贰柒柒一一二三五六八九叁肆伍陆拾', '四四七七玖玖十十壹壹叁肆伍陆柒八九二三五', ''], shown: '拾', top: '四捌贰', say: ['拾', true, '四'] }
  };
  return { N, T, order, stream, S };
})();
if (typeof module !== 'undefined') module.exports = QA;
