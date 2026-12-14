// 立直: moved here from ui.js as it was. A classic script that shares the page's global scope; index.html loads it after ui.js (nothing here runs while the page loads:
// ui.js calls these only once a game is on).
/* exported lzCheck, lzHu, lzAuto, lzPass, lzNote, lzTag, lzSeals, lzEarly, lzPress */      // used by ui.js
// ---- 立直: a convenience of the player, not a rule. Nothing in engine.js knows about it, the computers never do it, and it is saved with the game, its 自动胡 too (saves.js) ----
// While the hand waits (the hint box says 听牌) and nothing is asked, the 吃 and 碰 buttons, which are grey then, give their place to one 立直 button of the same height.
// 立直中 (U.lizhi): a 碰 or 吃 question is answered 过 for the player (io.askPeng / io.askChi: the engine gets the same answer as from the 过 button, after a line on the table
// and with no wait of its own), a 胡 question is answered 胡 for the player while 自动胡 is on (see lzHu) and asked as always once it is turned off (the bar then has 立直中, 过 and 胡), 偎 / 提 / 跑 go on as the engine plays them, and a discard is still the player's to choose.
// U.lizhi.sig is the wait as it was when the button was pressed (tingSig). After every event of the game at which the hand is at its waiting size (so after a 偎 only once the
// discard is made) the wait is read again: the same cards, 立直 stays; other cards or none, it ends and the table says so (U.lzNote: for that event and the next two).
// tingSig: the cards that complete the hand with enough 胡息, 过胡 or not. Passing a win oneself ends 立直 at the 过 button (see the click handler), not here.
// A new deal, the end of a hand and a new game (the page is loaded again to change rule set) start without it.
// What the player reads for it: 冷江 players call it 听牌, so every word on the table for it is 听牌 there (button, mark, lines, labels); 祁东 keeps 立直. The code and its comments say 立直 throughout.
const lzName = () => (G && G.mode && G.mode.id === 'lengjiang' ? '听牌' : '立直');
const tingSig = (ws) => (ws || []).filter((w) => w.ok.length || w.passed).map((w) => w.c).sort((a, b) => a - b).join();
// 两立直 (祁东): 立直 said early enough counts toward it. Early: the player has discarded at most once and the engine still has the wait the hand had at the first
// discard (Game.lzWait; a hand dealt waiting counts before any discard). U.lizhi.early keeps that; whether the round ends in 两立直 is the engine's (Game.lz2 asks io.lz2).
const lzEarly = () => !!G.players[0] && G.players[0].played <= 1 && G.players[0].lzWait > 0;
// asked: a question is up and the press on 立直 began before it came (lzPress)
function lzCan(asked) {
  if (!U.started || U.result || U.over || (U.pending && !asked) || !G.ting) return false;      // U.over: the round has ended (胡 or 黄牌) and its result page is not up yet
  const ws = G.ting(0); return !!ws && tingOn(ws);
}
// A press on the 立直 button: 立直 on (if it can be said now) or off. cut: the press began on the button and a question took its place before the finger was lifted
// (the pointer listeners in ui.js): 立直 is said all the same, and a 吃 or 碰 question is then answered as 立直 answers it (lzPass), 过; a 胡 or 跑 question stays for the player.
function lzPress(cut) {
  const p = U.pending;
  if (U.lizhi) U.lizhi = null; else if (lzCan(cut)) U.lizhi = { sig: tingSig(G.ting(0)), auto: true, early: lzEarly() };
  U.lzNote = 0;
  if (cut && U.lizhi && p && (p.type === 'peng' || p.type === 'chi')) { U.msg = lzName() + '中，不' + (p.type === 'peng' ? '碰' : '吃') + ' <b>' + dname(p.c) + '</b>，自动过'; p.resolve(p.type === 'chi' ? null : false); }
  render();
}
function lzCheck() {
  if (!U.lizhi) return;
  const ws = G.ting(0); if (ws === null) return;      // a discard is still owed: read again once it is made
  const sig = tingSig(ws);
  if (sig !== U.lizhi.sig) { U.lizhi = null; U.lzNote = 3; U.lzWhy = (sig ? '听的牌变了，' : '不再听牌，') + lzName() + '已取消'; }
}
// 自动胡: 立直 starts with it on (U.lizhi.auto), and the 自动胡 switch beside the 立直中 mark (lzAuto) turns it off and on. While it is on a 胡 question is not put: one line on the table,
// then at once the answer of the 胡 button (io.askHu). Off, the question is asked as before. It lives and dies with U.lizhi, so every new 立直 starts with it on again.
// Where the switch is: on the desktop right of the 胡息 row; on the phone at the right end of the 胡息 line, where "/ 起胡 N" is otherwise (the tick on the bar under it still marks 起胡).
async function lzHu(c, h, also) { U.msg = lzName() + '中，自动胡' + (c != null ? ' <b>' + dname(c) + '</b>' : ''); render(); return true; }      // no wait of its own: the line stays on the table while the win is shown
const lzAuto = (style) => (U.lizhi ? '<button class="chip lza" data-act="lzauto" role="switch" aria-checked="' + !!U.lizhi.auto + '" aria-label="' + lzName() + '中自动胡牌：' + (U.lizhi.auto ? '开' : '关') + '，点一下' + (U.lizhi.auto ? '关掉' : '打开') + '" style="' + style + '">自动胡：' + (U.lizhi.auto ? '开' : '关') + '</button>' : '');
async function lzPass(word, c, answer) { U.msg = lzName() + '中，不' + word + ' <b>' + dname(c) + '</b>，自动过'; render(); return answer; }      // no wait of its own (a 立直 must not slow the game): the line stays while the game goes on
// the line under the table's message after 立直 ended by itself; not while a question is asked (its own lines need the room)
const lzNote = (t) => (U.lzNote > 0 && (!t || t === 'discard') ? '<br><b class="gold lzn">' + U.lzWhy + '</b>' : '');
const lzTag = () => (U.lizhi ? ' <span class="zh lzt">' + lzName() + '中</span>' : '');
// The bar with 立直 on offer or on: the 立直 button where 吃 and 碰 are, then 过 and 胡. '' when it is neither (and for a 吃 / 碰 question, which always has its usual four buttons).
function lzSeals(t) {
  if (t === 'chi' || t === 'peng' || t === 'pao' || !(U.lizhi || lzCan())) return '';
  return (U.lizhi ? '<button class="seal lz on" data-act="lizhi" aria-pressed="true" aria-label="' + lzName() + '中，点一下取消"><b>' + lzName() + '中</b><small>点一下取消</small></button>'
    : '<button class="seal lz" data-act="lizhi" aria-pressed="false" aria-label="' + lzName() + '：不吃不碰，只等胡"><b>' + lzName() + '</b><small>不吃不碰 只等胡</small></button>') +
    '<button class="seal" data-act="pass"' + (t === 'hu' ? '' : ' disabled') + '>过</button><button class="seal hu" data-act="hu" aria-label="胡"' + (t === 'hu' ? '' : ' disabled') + '>胡</button>';
}
