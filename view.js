// What the page shows, worked out from the state of the game: pure functions, no DOM and no page state (no G, no U).
// Every value they need is passed in; ui.js reads the game and the page, calls these, and turns the answers into markup.
// A classic script like the others (index.html loads it before ui.js); node checks require() it (test/view.js).
const VIEW = {
  // ---- 听牌 hint ----
  // A card that wins only by some of the ways it can arrive gets a tag: 自摸 = own flip, 翻出 = flipped from the deck by anyone,
  // 打出 = discarded by another player, 别家 = another player's flip or discard. Keyed by w.ok.join() of Game.ting.
  WAYS: { self: '仅自摸', flip: '仅别家翻', discard: '仅打出', 'self,flip': '仅翻出', 'self,discard': '别家翻不胡', 'flip,discard': '仅别家' },
  // The cells of the hint box for the waits ws (Game.ting), at most max of them: the cards that win first, then the ones that do not (过胡 or 胡息 short),
  // each in the order of ws. When they do not all fit, the last place says how many more there are (more), so max - 1 cells are shown.
  // hot: { c, src } the card on the table and the way it arrived (src as in w.ok), or null; the wait it completes is ringed. If that wait comes after
  // the cells that fit, it takes the last of them instead, so the ring is not cut off (the order is kept; the wait it pushes out counts in more).
  // Each cell: c, left (copies not seen), tag ('' for none), look: 'now' (ringed), 'on' (wins and a copy can still turn up) or 'off' (greyed).
  tingCells(ws, max, hot) {
    const list = ws.filter((w) => w.ok.length).concat(ws.filter((w) => !w.ok.length)), cut = list.length > max ? max - 1 : list.length;
    const now = (w) => !!hot && hot.c === w.c && w.ok.indexOf(hot.src) >= 0, k = list.findIndex(now);
    const shown = k >= cut && cut > 0 ? list.slice(0, cut - 1).concat([list[k]]) : list.slice(0, cut);
    const cells = shown.map((w) => {
      const tag = w.ok.length ? (w.all ? '' : VIEW.WAYS[w.ok.join()] || '') : w.passed ? '过胡' : '差 ' + w.lack + ' 胡';
      return { c: w.c, left: w.left, tag, look: now(w) ? 'now' : w.ok.length && w.left ? 'on' : 'off' };
    });
    return { cells, more: list.length - cut };
  },

  // ---- why 胡 is grey while 吃 / 碰 / 跑 is asked about the card on the table ----
  // h: checkHu(me, c, src) for that card (null when it makes no complete hand). s: { minHu, huDiscard, passedHu, dead, src, shown }:
  // the rule set's 起胡 line and whether a discard may be won on, the player's 过胡 value and 死手, the way the card arrived (G.cur.src) and the 胡息 the bar shows (shownHu).
  // '' when the card could win (then the 胡 question comes instead), otherwise the short reason.
  huWhy(h, s) {
    const reach = !!h && h.hu >= s.minHu;
    if (reach && h.hu > s.passedHu && !s.dead && (s.src !== 'discard' || s.huDiscard)) return '';
    return reach && h.hu <= s.passedHu ? '过胡了，这张胡不了' : !h && s.shown >= s.minHu ? '胡息够了，但这张凑不成牌' : '这张胡不了';
  },

  // ---- the table turned by the 横屏 button (ui.js, fit) ----
  // The table lies a quarter turn to the left on an upright screen: its top is the left edge of the screen, its left end the bottom. A point or a box of the screen (clientX / clientY,
  // getBoundingClientRect), as the table sees it: x to the right and y down for somebody who holds the phone sideways. h: the height of the screen.
  turnPt: (x, y, h) => ({ x: h - y, y: x }),
  turnBox: (r, h) => ({ left: h - r.bottom, top: r.left, right: h - r.top, bottom: r.right }),

  // ---- saved games ----
  // A deep copy of v with nothing in it that could be markup or a trap: numbers, booleans, null, short plain strings, lists and plain objects.
  // undefined becomes null. Throws when v holds anything else, or is too deep, too long or too wide. depth: 0 at the top.
  svClean(v, depth) {
    if (v == null || typeof v === 'boolean') return v == null ? null : v;
    if (typeof v === 'number') { if (!Number.isFinite(v)) throw new Error('number'); return v; }
    if (typeof v === 'string') { if (!/^[0-9A-Za-z_一-鿿]{0,16}$/.test(v)) throw new Error('string'); return v; }
    if (typeof v !== 'object' || depth > 8) throw new Error('shape');
    if (Array.isArray(v)) { if (v.length > 120) throw new Error('long'); return v.map((x) => VIEW.svClean(x, depth + 1)); }
    const o = {}, ks = Object.keys(v); if (ks.length > 40) throw new Error('wide');
    for (const k of ks) { if (!/^[A-Za-z]\w{0,19}$/.test(k)) throw new Error('key'); o[k] = VIEW.svClean(v[k], depth + 1); }
    return o;
  },
};
if (typeof module !== 'undefined') module.exports = VIEW;
