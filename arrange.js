// 自动理牌 / 手动理牌: moved here from ui.js as it was. A classic script that shares the page's global scope; index.html loads it before ui.js, because ui.js reads ARR_KEY
// while it loads (U.auto). U is ui.js's, so the page's state for it (U.auto, U.lay, U.mv, U.gone, U.arrNote) is set up there. The keydown handler below stays the only one of
// ui.js and this file, so the order of the page's keydown handlers is what it was.
/* exported setAuto, arrChip, arrNote, arrBar, arrTap, arrRebind */      // used by ui.js
// ---- 自动理牌: on (the default) the hand is laid out by stacksOf, as it always was. Off, the player decides which card lies in which stack ----
// The choice is made on the start page (the 自动理牌 switch under the speed row) or with the 理牌 chip on the table, and is remembered in localStorage like the speed
// (not available: only for this page; anything else stored there: on). Nothing in engine.js knows about it: the hand there is counts per card, the stacks are only here.
// Off: U.lay is the layout (a list of stacks, left to right, each 1 to 4 cards: stacks.js). It starts as what stacksOf gives, on every deal and whenever the switch is turned off;
// 整理一下 makes it that again. Cards that leave the hand leave their stacks and nothing else moves (laySync). The layout is saved with the game while the switch is off (saves.js,
// the page's part of a slot) and comes back when that game is continued with the switch off (svResume; layNow brings it in line with the hand). It is drawn exactly like the automatic one
// (stacks, fanned out from one pivot); a stack that is one legal meld has a small note above its first card (stackMeld: 坎 3, 一句话 0, 对 ...), which changes no rule.
// Moving a card: drag it onto another stack or between two stacks: where the finger lets go decides (arrFate), and the card shows it while it is dragged (a gold ring or bar where it
// would land; 打出 on the card once it is past the upper edge of the fan, which plays it: the old swipe, only longer); anywhere else it goes back and nothing is played;
// or tap / click it (U.mv, the card held: it is lifted like a selected card) and press ◀ ▶; or focus it and press the left / right arrow key. Tapping also selects the card
// for 打出 as before when it can be played, and a second click on the desktop still plays it.
const ARR_KEY = 'hnzp.arrange.v1';
function setAuto(on) { U.auto = !!on; arrReset(); try { localStorage.setItem(ARR_KEY, U.auto ? 'auto' : 'manual'); } catch (e) { /* 不可用就只在本次页面里记着 */ } }
// back to what stacksOf gives (the next draw builds it); a card selected for 打出 stays selected, at its new place
function arrReset() {
  U.lay = null; U.mv = null; U.gone = null; U.arrNote = '';
  if (U.sel && G) { const t = U.sel.t; U.sel = null; if (!U.auto) layNow(); (U.auto ? stacksOf(G.players[0].hand) : U.lay).some((g, gi) => g.some((x, k) => x === t && (U.sel = { g: gi, k, t }))); if (!U.auto && U.sel) U.mv = { g: U.sel.g, k: U.sel.k }; }
}
function layNow() {
  const hand = G.players[0].hand;
  if (!U.lay) { U.lay = stacksOf(hand); U.mv = null; }
  else { const r = laySync(U.lay, hand, U.gone); if (r.changed) { U.lay = r.lay; U.mv = null; } }
  U.gone = null;
  return U.lay;
}
const fanStep = (n) => (n > 1 ? Math.min(9.5, 58 / (n - 1)) : 0);
// the chip of the top bar. The phone's bar is full: the chip is shorter there (自动理牌 / 手动理牌)
const arrChip = (h) => ('<button class="chip" data-act="autoarr" role="switch" aria-checked="' + U.auto + '" aria-label="自动理牌：' + (U.auto ? '开，点一下改成自己理牌' : '关，点一下改回自动') + '" style="border:0;cursor:pointer;height:' + h + 'px">' + (U.phone ? (U.auto ? '自动理牌' : '手动理牌') : '理牌：' + (U.auto ? '自动' : '手动')) + '</button>');
const ARR_ERR = { full: '这一摞已经有 4 张了', end: '这一边没有地方可放了' };
const arrErr = (err) => (err === 'cap' ? '已经有 ' + U.lay.length + ' 摞，不能再新开一摞' : ARR_ERR[err] || '');
const arrNote = () => (!U.auto && U.arrNote ? '<br><span class="mut arn" style="font-size:12px">' + U.arrNote + '</span>' : '');
// the buttons of 手动理牌: 整理一下, and ◀ ▶ which move the held card one place. Desktop: a row left of the foot of the fan. Phone: in the two corners beside the fan, above the bottom bar.
function arrBar() {
  if (U.auto) return '';
  const mv = U.mv ? '' : ' disabled', b = (act, label, txt, dis) => '<button class="chip" data-act="' + act + '" aria-label="' + label + '"' + dis + '>' + txt + '</button>';
  const tidy = b('tidy', '整理一下：按自动理牌的摆法重新摆一次', '整理一下', ''), l = b('arr-l', '把选中的牌往左挪一步', '◀', mv), r = b('arr-r', '把选中的牌往右挪一步', '▶', mv);
  if (U.land) return '<div class="arb" style="left:172px;top:236px">' + tidy + l + '</div><div class="arb" style="right:172px;top:236px">' + r + '</div>';      // beside the fan, under the place of 上家's and 下家's card
  return U.phone ? '<div class="arb" style="left:4px;bottom:114px">' + tidy + l + '</div><div class="arb" style="right:4px;bottom:114px">' + r + '</div>'
    : '<div class="arb" style="left:336px;top:676px">' + tidy + l + r + '</div>';
}
// ---- 手动理牌: taking hold of a card and moving it (see 自动理牌 above) ----
// A tap or click takes hold of the card (and selects it for 打出 when it can be played now, exactly as with 自动理牌 on); on a card that is held and cannot be played it lets go.
function arrTap(b) {
  const p = U.pending, t = +b.dataset.t, g = +b.dataset.g, k = +b.dataset.k, can = p && p.type === 'discard' && p.opts.indexOf(t) >= 0;
  const had = U.mv && U.mv.g === g && U.mv.k === k;
  U.arrNote = '';
  if (can) { U.mv = { g, k }; pickCard(b); return; }
  U.sel = null; U.mv = had ? null : { g, k }; render();
}
// what a move did: the layout, the held card (and the selected one, if it is the same card) at its new place, or the reason it was not done
function arrDone(r, hold) {
  if (r.err) { U.arrNote = arrErr(r.err); return false; }
  const same = U.sel && U.mv && U.sel.g === U.mv.g && U.sel.k === U.mv.k;
  U.lay = r.lay; U.arrNote = r.cap ? arrErr('cap') : '';
  if (hold) { U.mv = { g: r.g, k: r.k }; U.sel = same ? { g: r.g, k: r.k, t: U.sel.t } : null; } else { U.mv = null; U.sel = null; }
  return true;
}
// The table is redrawn while the others play. A card that is being dragged then goes on with the new button of the same card; if the hand changed under it, the drag is over.
function arrRebind(st) {
  const d = drag, b = st.querySelector('.fan [data-g="' + d.g + '"][data-k="' + d.k + '"]');
  if (!b || +b.dataset.t !== d.t || !U.lay) { drag = null; return; }
  d.el = b; d.base = b.style.transform;
  if (d.mode === 'arr') { b.classList.add('drg'); b.style.transform = 'translate(' + (d.dx / U.k) + 'px,' + (d.dy2 / U.k) + 'px) ' + d.base; arrShow(d, d.x + d.dx, d.y + d.dy2); }
}
function arrStep(dir) {
  if (U.auto || !U.mv || !U.lay) return;
  arrDone(layStep(U.lay, U.mv.g, U.mv.k, dir), true); render();
}
// where a card dragged to (x, y) would go: { stack: j }, { gap: j }, { out: true } (clearly past the upper edge of the fan: the swipe that plays a card) or null (nowhere: under the fan, in
// its pivot, or in the 12 px between the edge and "past the edge"). The fan is read as angles about its pivot: within 0.3 of a stack's place is that stack, the rest is the gap between two.
// The cards' heads are 320 from the pivot (a lifted stack of 4 on the phone: higher by its lift), and a card can be dropped up to 12 px above them.
function arrDropAt(x, y) {
  const fan = document.querySelector('#stage .fan'); if (!fan || !U.lay) return null;
  const r = fan.getBoundingClientRect(), n = U.lay.length, step = fanStep(n) || 9.5;
  const vx = (x - r.left) / U.k - 300, vy = (U.phone ? 330 : 364) - (y - r.top) / U.k, rad = Math.hypot(vx, vy);
  if (vy <= 0 || rad < 110) return null;
  const f = Math.atan2(vx, vy) * 180 / Math.PI / step + (n - 1) / 2, j = Math.round(f), on = j >= 0 && j < n && Math.abs(f - j) < 0.3;
  const edge = 332 + (on ? stackGeo(U.lay[j].length, Math.abs((j - (n - 1) / 2) * step))[1] : 0);
  if (rad > edge) return rad >= edge + 12 ? { out: true } : null;
  return on ? { stack: j } : { gap: Math.max(0, Math.min(n, Math.ceil(f))) };
}
// What letting go of the dragged card d at (x, y) does. 'tap': it hardly moved, so it is a tap, as with 自动理牌 on (and as there, nothing if it went up more than 6 px). Hardly: under 8 px
// with a mouse; a finger slips, so under ARR_DRAG stage px for a finger that is lifted within 300 ms (held longer it is a slow, short drag: into the gap beside the card's stack, say);
// 'move': it lies on another stack or in a gap (r: what layMove says, which may be that there is no room); 'play': it can be played now, lies past the upper edge of the fan and went
// up 40 stage px or more; '': nothing (on its own place, between the edge and past it, off the fan). When in doubt nothing is played.
const ARR_DRAG = 40;
function arrFate(d, x, y) {
  const dx = x - d.x, dy = y - d.y, p = U.pending;
  if (Math.hypot(dx, dy) < (d.finger && performance.now() - d.t0 < 300 ? ARR_DRAG * U.k : 8)) return { act: dy < -6 ? '' : 'tap' };
  const to = arrDropAt(x, y);
  if (!to) return { act: '' };
  if (to.out) return { act: -dy >= 40 * U.k && p && p.type === 'discard' && p.opts.indexOf(d.t) >= 0 ? 'play' : '' };
  const r = layMove(U.lay, d.g, d.k, to);
  return r.err === 'bad' || r.err === 'same' ? { act: '' } : { act: 'move', to, r };
}
// while a card is dragged it shows what letting go would do: the mark where it would land, or 打出 on the card itself (.ply)
function arrShow(d, x, y) {
  const f = arrFate(d, x, y);
  d.el.classList.toggle('ply', f.act === 'play');
  arrMark(d, f.act === 'move' ? f.to : null);
}
// the mark that shows, while a card is dragged, where it would land: a ring on the stack, or a bar between two stacks; red when it cannot go there
function arrMark(d, to) {
  const m = document.querySelector('#stage .fan .arm'); if (!m) return;
  const r = to ? layMove(U.lay, d.g, d.k, to) : { err: 'bad' };
  if (r.err === 'bad' || r.err === 'same') { m.className = 'arm'; return; }
  const n = U.lay.length, step = fanStep(n), at = to.stack != null ? to.stack : to.gap - 0.5;
  m.className = 'arm ' + (to.stack != null ? 'j' : 'g') + (r.err ? ' no' : '');
  m.style.transform = 'rotate(' + ((at - (n - 1) / 2) * (step || 9.5)).toFixed(1) + 'deg)' + (to.stack != null ? ' translateY(' + (-stackGeo(U.lay[to.stack].length, Math.abs((at - (n - 1) / 2) * step))[1]) + 'px)' : '');
}
document.addEventListener('keydown', (e) => {
  if (U.auto || !U.started || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.altKey || e.ctrlKey || e.metaKey) return;
  const a = document.activeElement; if (!a || !a.dataset || a.dataset.g == null || !a.closest('#stage .fan') || !U.lay) return;
  e.preventDefault();
  const g = +a.dataset.g, k = +a.dataset.k;
  if (!(U.sel && U.sel.g === g && U.sel.k === k)) U.sel = null;
  U.mv = { g, k }; arrStep(e.key === 'ArrowLeft' ? -1 : 1);
  const b = U.mv && document.querySelector('#stage .fan [data-g="' + U.mv.g + '"][data-k="' + U.mv.k + '"]'); if (b) b.focus({ preventScroll: true });
});
