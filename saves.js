// 本地存档: moved here from ui.js as it was. A classic script that shares the page's global scope; index.html loads it just before ui.js, because ui.js draws the start page
// (svRow) and calls svTouch from render() while it loads. U is ui.js's, so the page's state for the saves (U.sv, U.svNote, U.svSaid, U.svMsg, U.gid) is set up there.
/* exported svTouch, svNote, svQuit, svRow, savesHtml */      // used by ui.js
// ---- 本地存档 (first step): the game is kept in this browser's localStorage, nowhere else ----
// SAVE_KEY holds { v: 1, slots: [...] }; a slot is { id, name, t (ms), data: { game, ui } }: game is Game.save(at) of engine.js, ui the few things of this page that are part of what the
// player sees (the result page of a finished round, 立直 and its 自动胡, the stacks of 手动理牌, which discard is the newest). At most SAVE_MAX slots: the one with id 'auto', which
// the running game overwrites by itself (svAuto), and the copies the player made with 保存并退出. Speed and the 自动理牌 switch keep their own keys.
// When: at the two points a game can be taken up from (Game.save): each time the player is asked which card to play, and when a round has ended. Loading the page again goes back to
// the last of them: what the computers played since is played again (a tie between two cards they like equally may fall the other way), and a round that was dealt but in which the
// player has not played yet is dealt anew. The tutorial has no Game and saves nothing.
// Nothing read from the store is trusted: Game.load checks the game, svUi the rest (every string in it is letters, digits or Chinese characters, so nothing of it is markup), names are
// escaped where they are drawn; a slot that fails is listed as 读不了 and can only be deleted; a store that is not ours reads as empty. localStorage that throws (private mode, full):
// the game goes on, nothing is saved, and the table says so once (U.svNote).
const SAVE_KEY = 'hnzp.saves.v1', SAVE_MAX = 10;
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
function svRead() {
  let o = null; try { o = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { /* 不可用或不是 JSON：当作没有存档 */ }
  if (!o || typeof o !== 'object' || o.v !== 1 || !Array.isArray(o.slots)) return { v: 1, slots: [] };
  const ids = {};
  return { v: 1, slots: o.slots.filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && /^[a-z0-9]{1,24}$/.test(x.id) && !ids[x.id] && (ids[x.id] = true)).slice(0, 3 * SAVE_MAX) };
}
function svWrite(store) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(store)); return true; } catch (e) { return false; } }
// the page's part of a slot, checked against the game g it belongs to. Throws when it cannot be used.
function svUi(raw, g) {
  const u = raw && typeof raw === 'object' ? raw : {}, seat = (p) => Number.isInteger(p) && p >= 0 && p < g.n, out = { result: null, lizhi: null, lay: null, lastDrop: null };
  if (g.at.type === 'end') {
    const r = VIEW.svClean(u.result, 0);      // view.js: a deep copy with nothing in it that could be markup or a trap
    if (!r || (r.type !== 'win' && r.type !== 'huang') || !Array.isArray(r.pays) || r.pays.length !== g.n || r.pays.some((x) => typeof x !== 'number')) throw new Error('result');
    if (r.type === 'win' && (!seat(r.winner) || !seat(r.from) || !r.h || !Array.isArray(r.h.groups) || (g.scoring === 'fangpao' ? !r.mingtang : !r.qd))) throw new Error('result');
    out.result = r;
  } else if (u.lizhi && typeof u.lizhi.sig === 'string' && /^[0-9,]{0,60}$/.test(u.lizhi.sig)) out.lizhi = { sig: u.lizhi.sig, auto: !!u.lizhi.auto, early: !!u.lizhi.early };
  // 手动理牌: any list of stacks of cards will do, layNow brings it in line with the hand (laySync)
  if (Array.isArray(u.lay) && u.lay.length >= 1 && u.lay.length <= MAXSTACKS && u.lay.every((st) => Array.isArray(st) && st.length >= 1 && st.length <= MAXLEN && st.every((t) => Number.isInteger(t) && t >= 0 && t < 20))) out.lay = u.lay.map((st) => st.slice());
  if (u.lastDrop && seat(u.lastDrop.p)) out.lastDrop = { p: u.lastDrop.p };
  return out;
}
// a slot opened: { g, ui }, or null when it cannot be read (broken, another version, changed by something else)
function svOpen(slot) { try { const g = Game.load(io, slot.data.game); return { g, ui: svUi(slot.data.ui, g) }; } catch (e) { return null; } }
const svName = (slot) => (slot.id === 'auto' ? '上次的牌局（自动保存）' : slot.id === 'prev' ? '开新局之前的牌局' : typeof slot.name === 'string' && slot.name.trim() ? slot.name.trim().slice(0, 20) : '没有名字的存档');
const svTime = (t) => { const d = new Date(typeof t === 'number' ? t : NaN), z = (n) => (n < 10 ? '0' : '') + n; return isNaN(d) ? '' : z(d.getMonth() + 1) + '-' + z(d.getDate()) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()); };
// what a slot holds, in one line: rule set, round, everybody's score (short names: 我 周 满 祁), and when it was saved
function svLine(slot, o) {
  const g = o.g, fp = g.scoring === 'fangpao', ava = g.n === 3 ? ['我', '周', '祁'] : ['我', '周', '满', '祁'], time = svTime(slot.t);
  return g.mode.name + ' 第 ' + g.round + ' 局' + (g.at.type === 'end' ? '打完' : '') + (fp ? ' 第 ' + (g.matches + 1) + ' 盘' : '') + ' · ' + g.players.map((pl, i) => ava[i] + ' ' + (!fp && pl.score > 0 ? '+' : '') + pl.score).join('　') + (fp ? ' 胡' : ' 分') + (time ? ' · ' + time : '');
}
// the 'auto' slot is about to hold another game (开始 pressed, or a saved copy taken up): the one it holds now is kept as the slot 'prev' (开新局之前的牌局), in place of an older 'prev',
// so that a tap on 开始 never loses a game. Only a game that can be read, and only when there is room for it: a full list keeps what the player chose to keep. s: the store as read, changed in place
// gid: the running game's (开始: the auto slot of that game is not one to keep), or null when another slot is taken up (the auto slot is kept whatever game it holds).
// Not kept twice: a copy made with 保存并退出 of the same moment is already on the list.
function svKeepPrev(s, gid) {
  const a = s.slots.find((x) => x.id === 'auto'); if (!a || !a.data || (gid != null && a.data.gid === gid)) return;
  if (s.slots.some((x) => x.id !== 'auto' && x.id !== 'prev' && x.data && x.data.gid === a.data.gid && x.t === a.t) || !svOpen(a)) return;      // a slot that cannot be read is not worth a place
  const rest = s.slots.filter((x) => x.id !== 'prev'); if (rest.length >= SAVE_MAX) return;
  s.slots = rest.concat([{ id: 'prev', name: '', t: a.t, data: a.data }]);
}
// the running game into the 'auto' slot. at: where the game stands (Game.save). Never throws: a game must not stop because it cannot be saved
function svAuto(at) {
  let ok = false;
  try {
    const slot = { id: 'auto', name: '', t: Date.now(), data: { gid: U.gid, game: G.save(at), ui: { result: at.type === 'end' ? U.result : null, lizhi: U.lizhi ? { sig: U.lizhi.sig, auto: !!U.lizhi.auto, early: !!U.lizhi.early } : null, lay: !U.auto && U.lay ? U.lay : null, lastDrop: U.lastDrop ? { p: U.lastDrop.p } : null } } };
    const s = svRead(); svKeepPrev(s, U.gid); s.slots = [slot].concat(s.slots.filter((x) => x.id !== 'auto')); ok = svWrite(s);
  } catch (e) { ok = false; }
  if (ok) U.svUi = svUiSig();
  if (!ok && !U.svSaid && at.type === 'discard') { U.svSaid = true;      // said where the player reads it: the result page of a finished round covers the line
    U.svNote = '这个浏览器现在存不了牌局（隐私模式，或者空间满了）。牌照常打，只是关掉页面后接不上'; }
  return ok;
}
// While the player is choosing a card the game stands still, but the page's part of the save may change (a card moved to another stack, 立直 taken off): render saves again then
const svUiSig = () => JSON.stringify([U.lizhi ? [U.lizhi.sig, !!U.lizhi.auto, !!U.lizhi.early] : null, !U.auto && U.lay ? U.lay : null]);
function svTouch() { if (U.started && !U.result && U.pending && U.pending.type === 'discard' && U.svUi != null && U.svUi !== svUiSig()) { U.svUi = svUiSig(); svAuto({ type: 'discard', p: 0 }); } }
const svNote = () => (U.svNote ? '<br><span class="mut svw" style="font-size:12px">' + U.svNote + '</span>' : '');
// 保存并退出 (the chip under the top bar once 换玩法 was tapped, menuDrop): a copy of the 'auto' slot, which is the game as it stood when the player was last asked for a card, under a name of its own
function svQuit() {
  // gid: the 'auto' slot must be this game's, not one of a game left before 开始 was pressed (a new game is at 第 1 局 too)
  const s = svRead(), a = s.slots.find((x) => x.id === 'auto'), o = a && svOpen(a);
  if (!o || !G || a.data.gid !== U.gid || o.g.round !== G.round || o.g.mode.id !== G.mode.id) { U.msg = '这一局还没有能存的进度：等轮到你打牌时再存'; render(); return; }
  if (s.slots.length >= SAVE_MAX) { U.msg = '存档已经有 ' + SAVE_MAX + ' 份，存不进新的。这一局已自动保存，可以直接换玩法；要另存，先在开局页的「存档」里删一份'; render(); return; }
  s.slots.push({ id: 's' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36), name: o.g.mode.name + ' 第 ' + o.g.round + ' 局', t: a.t, data: a.data });
  if (!svWrite(s)) { U.msg = '这个浏览器现在存不了牌局（隐私模式，或者空间满了）'; render(); return; }
  location.reload();
}
// takes up the game of a slot. false: it cannot be read, or the page could not draw it (then the start page is back and the slot is listed as 读不了)
function svResume(slot) {
  const o = svOpen(slot); if (!o) return false;
  const at = o.g.at;
  G = o.g; U.over = false; if (at.type === 'end') G.at = null; U.gid = typeof slot.data.gid === 'string' ? slot.data.gid : svGid(); setSeats(G.n); U.started = true; U.sv = null; U.pending = null; U.sel = null; U.chooser = false; U.pick = G.mode.id;
  U.result = o.ui.result; U.match = at.type === 'end' && G.matchOver() ? G.settleMatch() : null;
  U.lizhi = o.ui.lizhi; U.lzNote = 0; U.lay = U.auto ? null : o.ui.lay; U.mv = null; U.gone = null; U.lastDrop = o.ui.lastDrop; U.mc = G.players.map((pl) => pl.melds.length);
  U.msg = '接着打：第 ' + G.round + ' 局' + (at.type === 'end' ? '已经打完' : '，轮到你打牌');
  try { draw(); } catch (e) { G = undefined; U.started = false; U.result = null; U.match = null; U.lizhi = null; U.lay = null; U.lastDrop = null; svBad[slot.id + '/' + slot.t] = true; render(); return false; }
  if (slot.id !== 'auto') { const s = svRead(); if (slot.id === 'prev') s.slots = s.slots.filter((x) => x.id !== 'prev'); svKeepPrev(s, null); s.slots = [{ id: 'auto', name: '', t: Date.now(), data: slot.data }].concat(s.slots.filter((x) => x.id !== 'auto')); svWrite(s); }      // from now on this is the running game
  render(); loop(at); return true;
}
const svBad = {};
// which game a slot holds (U.gid: the running one), so that 保存并退出 never copies the 'auto' slot of a game left before this one was started
const svGid = () => Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36);
const svGood = (slot) => (svBad[slot.id + '/' + slot.t] ? null : svOpen(slot));
// the start page: 继续上次的牌局 (only with an 'auto' slot that can be read) and the way into the list (only with any slot at all). Without a slot the start page is what it was.
function svRow() {
  const s = svRead(); if (!s.slots.length) return '';
  const a = s.slots.find((x) => x.id === 'auto'), o = a && svGood(a);
  return '<div class="svr">' + (o ? '<button class="svc" data-act="sv-cont"><b>继续上次的牌局</b><small>' + esc(svLine(a, o)) + '</small></button>' : '') +
    '<button class="chip tog" data-act="sv-open" aria-label="存档，共 ' + s.slots.length + ' 份">存档（' + s.slots.length + '）</button>' + (U.svMsg ? '<small class="gold svm">' + U.svMsg + '</small>' : '') + '</div>';
}
// the list: every slot with what it holds; 继续, 改名 (not the 'auto' slot), 删除 (a second tap on the same button deletes). U.sv: { ids (as drawn), arm (id whose 删除 is armed), ren (id being renamed) }
function savesHtml() {
  const s = svRead(), v = U.sv; v.ids = s.slots.map((x) => x.id);
  const b = (act, i, txt, more) => '<button class="chip tog" data-act="sv-' + act + '-' + i + '"' + (more || '') + '>' + txt + '</button>';
  const rows = s.slots.map((x, i) => {
    const o = svGood(x), name = esc(svName(x));
    if (v.ren === x.id) return '<div class="svi"><div class="svt"><input class="svin" type="text" maxlength="20" aria-label="存档的名字" value="' + name + '"></div><div class="sva">' + b('ok', i, '确定') + b('no', i, '取消') + '</div></div>';
    return '<div class="svi' + (o ? '' : ' bad') + '"><div class="svt"><b>' + name + '</b><small>' + (o ? esc(svLine(x, o)) : '读不了：数据坏了，或者是别的版本存的。只能删除') + '</small></div><div class="sva">' +
      (o ? b('go', i, '继续') + (x.id === 'auto' ? '' : b('ren', i, '改名')) : '') + b('del', i, v.arm === x.id ? '再点一次：删除' : '删除', v.arm === x.id ? ' style="background:#C8402A;color:#fff"' : '') + '</div></div>';
  }).join('');
  return '<div class="ov"><div class="panel sp sv" style="max-width:640px;max-height:' + (U.H - (U.phone ? 46 : 64)) + 'px"><div class="spb"><h2 class="svh">存档</h2>' +
    '<p class="mut" style="margin:0 0 14px;font-size:13px;line-height:1.6">存在这台设备的这个浏览器里，最多 ' + SAVE_MAX + ' 份（现在 ' + s.slots.length + ' 份）。清掉浏览器的数据，存档也一起没了。' + (s.slots.length >= SAVE_MAX ? '<b class="gold svf">已经满了，要另存新的先删一份。</b>' : '') + '</p>' +
    (v.msg ? '<p class="gold svm" style="margin:0 0 10px;font-size:13px">' + v.msg + '</p>' : '') + (rows || '<p class="mut">还没有存档。</p>') + '</div>' +
    '<div class="stk" style="padding-top:14px;text-align:right"><button class="big" data-act="sv-close">返回</button></div></div></div>';
}
// a click in the list or on the start page's row. true: it was one of ours
function svClick(act) {
  if (act === 'sv-open') { U.sv = { arm: null, ren: null, msg: '' }; U.svMsg = ''; render(); return true; }
  if (act === 'sv-close') { U.sv = null; render(); return true; }
  if (act === 'sv-cont') { const a = svRead().slots.find((x) => x.id === 'auto'); if (!a || !svResume(a)) { U.svMsg = '上次的牌局读不了，可以在「存档」里删掉它'; render(); } return true; }
  const m = /^sv-(go|ren|del|ok|no)-(\d+)$/.exec(act || ''), v = U.sv; if (!m || !v || !v.ids) return false;
  const id = v.ids[+m[2]], s = svRead(), slot = s.slots.find((x) => x.id === id), arm = v.arm, inp = document.querySelector('#stage .svin');
  v.arm = null; v.msg = '';
  if (!slot) { v.ren = null; render(); return true; }      // gone meanwhile (another tab)
  if (m[1] === 'go') { if (!svResume(slot)) { U.sv = v; v.msg = '这份存档读不了'; render(); } return true; }
  if (m[1] === 'ren') v.ren = slot.id === 'auto' ? null : id;
  else if (m[1] === 'no') v.ren = null;
  else if (m[1] === 'ok') { const name = inp ? inp.value.trim().slice(0, 20) : ''; if (name) { slot.name = name; if (slot.id === 'prev') slot.id = 's' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); if (!svWrite(s)) v.msg = '这个浏览器现在存不了'; } v.ren = null; }
  else if (arm !== id) { v.arm = id; v.ren = null; }
  else { s.slots = s.slots.filter((x) => x.id !== id); if (!svWrite(s)) v.msg = '这个浏览器现在删不了'; v.ren = null; }
  render(); return true;
}
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && U.sv && e.target && e.target.classList && e.target.classList.contains('svin')) { const i = U.sv.ids.indexOf(U.sv.ren); if (i >= 0) { e.preventDefault(); svClick('sv-ok-' + i); } } });
