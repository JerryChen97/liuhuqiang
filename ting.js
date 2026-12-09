// 听牌 hint: moved here from ui.js as it was. A classic script that shares the page's global scope; index.html loads it before ui.js. Nothing here runs while the page loads
// (ui.js and lizhi.js call these once a game is on), so either place would do; before ui.js they are defined before its first render(), as they were.
/* exported tingBox */      // used by ui.js
// ---- 听牌 hint (Game.ting): which cards complete the hand and how many copies of each are still unseen ----
// While a discard is being chosen, U.pending.ting[t] is the hint for the hand without card t.
// Which cells, in which order, with which tags: VIEW.tingCells (view.js).
function tingOpts() {
  const p = U.pending; if (!p || p.type !== 'discard' || !G.ting) return null;
  if (!p.ting) { p.ting = {}; for (const t of p.opts) p.ting[t] = G.ting(0, t) || []; }
  return p.ting;
}
const tingOn = (ws) => ws.some((w) => w.ok.length);
const tingLeft = (ws) => ws.reduce((a, w) => a + (w.ok.length ? w.left : 0), 0);
const tingKinds = (ws) => ws.filter((w) => w.ok.length && w.left).length;
// hot: the card on the table and the way it arrived, when the hand is waiting; the wait it completes is ringed
function tingCells(ws, max, hot) {
  const v = VIEW.tingCells(ws, max, hot);
  return '<div class="tgw">' + v.cells.map((w) => '<div class="tgc' + (w.look === 'on' ? '' : ' ' + w.look) + '" data-c="' + w.c + '">' + T(w.c) + '<b>' + w.left + '</b>' + (w.tag ? '<small>' + w.tag + '</small>' : '') + '</div>').join('') + (v.more ? '<div class="tgc more">+' + v.more + '</div>' : '') + '</div>';
}
// What the hint box says: the waits of the hand as it stands; or, while choosing a discard, the waits after
// playing the selected card (with nothing selected: which cards can be played to leave a waiting hand).
function tingHtml(cols) {
  if (!U.started || U.result || !G.ting) return '';
  const me = G.players[0], opts = tingOpts(), max = cols * 2;
  const why = (ws) => (ws.some((w) => w.passed) ? '过胡，须超过 <b>' + me.passedHu + '</b> 胡' : '胡息不够');
  if (!opts) {
    const ws = G.ting(0), cur = G.cur; if (!ws || !ws.length) return '';
    // another seat's flip that its flipper must 偎/提 itself (a hidden pair, or a 偎 of it on its table) is offered to nobody else: no ring
    const forced = cur && cur.src === 'flip' && cur.p !== 0 && G.flipForced(cur.p, cur.c);
    const hot = cur && !forced && (cur.p !== 0 || cur.src === 'flip') ? { c: cur.c, src: cur.p === 0 ? 'self' : cur.src } : null;
    return '<div class="tgh">' + (tingOn(ws) ? '<b class="gold">听牌</b> 共 <b>' + tingLeft(ws) + '</b> 张' : why(ws) + '，还不能胡') + '</div>' + tingCells(ws, max, hot);
  }
  const good = U.pending.opts.filter((t) => tingLeft(opts[t])); // worth playing: something it waits for can still turn up
  if (U.sel) {
    const ws = opts[U.sel.t] || [], c = '打 <b>' + cname(U.sel.t) + '</b>';
    if (tingOn(ws)) return '<div class="tgh">' + c + ' <b class="gold">听牌</b> 共 <b>' + tingLeft(ws) + '</b> 张</div>' + tingCells(ws, max);
    if (ws.length) return '<div class="tgh">' + c + '：' + why(ws) + '</div>' + tingCells(ws, max);
    return good.length ? '<div class="tgh">' + c + ' 不听牌</div>' : '';
  }
  if (!good.length) return '';
  good.sort((a, b) => tingLeft(opts[b]) - tingLeft(opts[a]) || a - b);
  return '<div class="tgh"><b class="gold">可以听牌</b></div>' + good.slice(0, 2).map((t) => '<div class="tgo">打' + T(t) + '听 ' + tingKinds(opts[t]) + ' 种 <b class="gold">' + tingLeft(opts[t]) + '</b> 张</div>').join('') + '<div class="tgn">' + (good.length > 2 ? '另有 ' + (good.length - 2) + ' 张能听 · ' : '') + '点牌看听哪几张</div>';
}
// The hint box at the given place, or `other` when there is nothing to say.
function tingBox(style, cols, other) {
  const h = tingHtml(cols);
  return h ? '<div class="tgp" style="' + style + '" aria-live="polite">' + h + '</div>' : other;
}
