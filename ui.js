const NAMES = ['你', '老周', '满姐', '阿祁'], ROLE = ['', '下家', '对家', '上家'], AVA = ['我', '周', '满', '祁'];
const KIND = { ti: '提', pao: '跑', wei: '偎', peng: '碰', chi: '吃', kan: '坎', seq: '一句话', jiao: '绞牌', pair: '将' };
const U = { msg: '', pending: null, sel: null, result: null, chooser: false, started: false, fast: false };
let G;
const sleep = (ms) => new Promise((r) => setTimeout(r, U.fast ? ms / 3 : ms));
function S(t, o) {
  o = o || {}; const back = t == null || t < 0, cls = ['s'];
  if (back) cls.push('bk'); else if (red(t)) cls.push('r');
  if (o.cls) cls.push(o.cls);
  const tag = o.btn ? 'button' : 'div';
  const attr = (o.style ? ' style="' + o.style + '"' : '') + (o.btn ? ' data-t="' + t + '" data-g="' + o.g + '" data-k="' + o.k + '" aria-label="' + cname(t) + '"' + (o.dis ? ' disabled' : '') : '');
  const inner = back ? '' : '<span>' + cname(t) + '</span>' + (o.two ? '<span class="u">' + cname(t) + '</span>' : '');
  return '<' + tag + ' class="' + cls.join(' ') + '"' + attr + '>' + inner + '</' + tag + '>';
}
function meldHtml(m, mine) {
  let show = m.cards;
  if (!mine && m.kind === 'wei') show = [-1, -1, m.t];
  if (!mine && m.kind === 'ti') show = [-1, -1, -1, m.t];
  return '<div class="md">' + show.map((t) => S(t)).join('') + '<div class="lab">' + KIND[m.kind] + (m.hu ? ' ' + m.hu + ' 胡' : '') + '</div></div>';
}
// every discard stays visible: two rows of short strips, squeezed closer when a seat has many
function discHtml(i, right) {
  const d = G.players[i].discards, W = 250, per = Math.max(9, Math.ceil(d.length / 2));
  const step = Math.min(28, (W - 28) / (per - 1)), ml = (step - 28).toFixed(1);
  let h = '';
  for (let r = 0; r < 2; r++) {
    const row = d.slice(r * per, (r + 1) * per); if (!row.length && r) break;
    h += '<div class="ds" style="height:36px' + (right ? ';justify-content:flex-end' : '') + '">' + row.map((t, k) => S(t, { cls: U.lastDrop && U.lastDrop.p === i && r * per + k === d.length - 1 ? 'new' : '', style: k ? 'margin-left:' + ml + 'px' : '' })).join('') + '</div>';
  }
  return '<div style="width:' + W + 'px" role="group" aria-label="' + NAMES[i] + '的弃牌，共 ' + d.length + ' 张">' + h + '</div>';
}
function backs(n) {
  const nb = Math.ceil(n / 3); let h = '';
  for (let i = 0; i < n; i++) h += S(-1, { style: 'transform:rotate(' + ((Math.floor(i / 3) - (nb - 1) / 2) * 11).toFixed(1) + 'deg) translateY(' + ((i % 3) * 9) + 'px)' });
  return h;
}
function pill(i, style) {
  const pl = G.players[i], on = G.cur && G.cur.p === i;
  return '<div class="pill' + (on ? ' on' : '') + '" style="' + style + '"><div class="av">' + AVA[i] + '</div><div><b>' + NAMES[i] + '</b>' + (G.dealer === i ? ' <span class="zh">庄</span>' : '') +
    '<small>' + (ROLE[i] ? ROLE[i] + ' · ' : '') + (pl.dead ? '死手 · ' : '') + (pl.mingpao ? '明跑 · ' : '') + handSize(pl) + ' 张 · ' + (pl.score > 0 ? '+' : '') + pl.score + ' 分</small></div></div>';
}
function stacksOf(hand) {
  const gs = arrange(hand).groups.map((g) => g.slice().sort((a, b) => a - b));
  const multi = gs.filter((g) => g.length > 1).sort((a, b) => a[0] - b[0]);
  const singles = gs.filter((g) => g.length === 1).map((g) => g[0]).sort((a, b) => a - b);
  for (let i = 0; i < singles.length; i += 3) multi.push(singles.slice(i, i + 3));
  return multi;
}
function fanHtml() {
  const pl = G.players[0], st = stacksOf(pl.hand), n = st.length, step = n > 1 ? Math.min(9.5, 58 / (n - 1)) : 0;
  const canPick = U.pending && U.pending.type === 'discard';
  let h = '';
  st.forEach((g, gi) => {
    const ang = ((gi - (n - 1) / 2) * step).toFixed(1);
    g.forEach((t, k) => {
      const lock = pl.hand[t] >= 3, sel = U.sel && U.sel.g === gi && U.sel.k === k;
      h += S(t, { btn: true, two: true, g: gi, k: k, dis: !canPick || lock, cls: (lock ? 'lk ' : '') + (sel ? 'hl' : ''), style: 'transform:rotate(' + ang + 'deg) translateY(' + (k * 42 - (sel ? 28 : 0)) + 'px)' });
    });
  });
  return h;
}
function groupsHtml(groups, mark) {
  let left = 1;
  return groups.map((g) => '<div class="md">' + g.cards.map((t) => S(t, { cls: t === mark && left-- > 0 ? 'hl' : '' })).join('') + '<div class="lab">' + KIND[g.kind] + '</div><div class="lab ' + (g.hu ? 'gold' : '') + '" style="font-size:15px;font-weight:700;margin-top:2px">' + g.hu + '</div></div>').join('');
}
function resultHtml() {
  const r = U.result; if (!r) return '';
  let body;
  if (r.type === 'huang') body = '<h2 style="margin:0 0 12px;font:900 56px \'Noto Serif SC\',serif">黄牌</h2><p class="mut" style="margin:0 0 24px">牌墩摸完没有人胡，庄家不变。</p>';
  else {
    const w = r.winner, how = r.src === 'discard' ? NAMES[r.from] + ' 放炮，一人付三份' : (r.from === w ? '自己翻出' : NAMES[r.from] + ' 翻出') + '，三家各付一份';
    body = '<div style="display:flex;align-items:baseline;gap:18px;margin-bottom:20px"><h2 style="margin:0;font:900 56px \'Noto Serif SC\',serif;color:#E8B84A;letter-spacing:6px">' + (w === 0 ? '胡了' : NAMES[w] + ' 胡了') + '</h2><span class="mut">胡 ' + cname(r.h.card) + ' · ' + how + '</span></div>' +
      '<div style="display:flex;gap:40px;align-items:flex-start"><div><div class="row" style="position:static;gap:18px">' + groupsHtml(r.h.groups, r.h.card) + '</div>' +
      '<div style="margin-top:18px;font-size:15px">合计 <b class="gold" style="font-size:26px">' + r.h.hu + '</b> 胡息　翻醒 <b>' + cname(r.xing.card) + '</b> <span class="gold">' + r.xing.count + ' 醒</span>　' + (r.src === 'discard' ? NAMES[r.from] + ' 付 <b class="gold">' + (3 * r.unit) + '</b> 分（' + r.unit + ' × 3）' : '每家付 <b class="gold">' + r.unit + '</b> 分') + '</div></div>' +
      '<table style="border-collapse:collapse;min-width:260px"><thead><tr><th>玩家</th><th>本局</th><th>累计</th></tr></thead><tbody>' +
      [0, 1, 2, 3].map((i) => '<tr><td>' + NAMES[i] + (i === w ? ' <span class="zh">下局庄</span>' : '') + '</td><td' + (r.pays[i] > 0 ? ' class="gold"' : '') + '>' + (r.pays[i] > 0 ? '+' : '') + r.pays[i] + '</td><td>' + G.players[i].score + '</td></tr>').join('') + '</tbody></table></div>';
  }
  return '<div class="ov"><div class="panel">' + body + '<div style="margin-top:28px;text-align:right"><button class="big" data-act="next">下一局</button></div></div></div>';
}
function startHtml() {
  return '<div class="ov"><div class="panel" style="max-width:640px"><h1 style="margin:0 0 6px;font:900 44px \'Noto Serif SC\',serif;letter-spacing:6px">祁东六胡抢</h1><p class="mut" style="margin:0 0 18px">四人字牌 · 你对三个电脑</p>' +
    '<ul style="margin:0 0 22px;padding-left:20px;line-height:1.9;font-size:15px"><li>每人 14 张，庄家 15 张；牌只能打出，翻出的牌不进手。</li><li>胡息满 <b class="gold">6</b> 且全部成牌就能胡，别人打出的牌也能胡（放炮）。</li><li>偎、提、跑自动进行；吃、碰、胡由你决定。</li><li>打牌：点一张牌选中，再点一次打出。</li><li>算分：几胡几分，胡后翻醒，每醒加 1 分（暂定）。</li></ul>' +
    '<button class="big" data-act="start">开始</button></div></div>';
}
function chooserHtml() {
  const p = U.pending; if (!U.chooser || !p || p.type !== 'chi') return '';
  return '<div class="ov" style="background:rgba(10,20,17,.75)"><div class="panel"><div style="font-size:15px;margin-bottom:14px">选一种吃法（手里还有同一张时要一起比牌）</div><div style="display:flex;gap:16px;flex-wrap:wrap">' +
    p.plans.map((pl, i) => '<button class="plan" data-plan="' + i + '">' + pl.map((g) => '<div class="md">' + g.map((t) => S(t)).join('') + '</div>').join('') + '</button>').join('') +
    '</div><div style="margin-top:18px;display:flex;justify-content:flex-end;gap:14px;align-items:center"><button class="chip" data-act="back" style="border:0;cursor:pointer;height:44px;padding:0 18px;font-size:14px">返回</button><button class="seal" data-act="pass">过</button></div></div></div>';
}
// Rebuilds the stage, then puts keyboard focus back on the same control. If that control is gone or
// disabled, focus goes to the main available action; if nothing is available yet (the computers are
// playing), it is given back as soon as the next prompt appears.
function render() {
  const st = document.getElementById('stage'), a = document.activeElement;
  let key = null;
  if (a && a !== document.body && st.contains(a)) {
    U.wantFocus = true;
    key = a.dataset.act ? '[data-act="' + a.dataset.act + '"]' : a.dataset.plan != null ? '[data-plan="' + a.dataset.plan + '"]' : a.dataset.g != null ? '.fan [data-g="' + a.dataset.g + '"][data-k="' + a.dataset.k + '"]' : null;
  }
  draw();
  if (!U.wantFocus) return;
  let e = key && st.querySelector(key);
  if (e && e.disabled) e = null;
  for (const q of ['.ov .big', '.ov [data-plan]', '.seal.hu:not(:disabled)', '.seal:not(:disabled)', '.fan button:not(:disabled)']) if (!e) e = st.querySelector(q);
  if (e) e.focus({ preventScroll: true });
}
function draw() {
  const st = document.getElementById('stage');
  if (!U.started) { st.innerHTML = startHtml(); return; }
  const P = G.players, me = P[0], p = U.pending, t = p ? p.type : '';
  const hu = shownHu(me), pct = Math.min(100, hu / 12 * 100);
  let cur = '';
  if (G.cur) cur = S(G.cur.c, { two: true, cls: 'hl', style: 'left:610px;top:292px;width:60px;height:196px;font-size:38px;transform:rotate(-4deg)' });
  let hint = '';
  if (t === 'hu') hint = '可以胡，<b class="gold">' + p.h.hu + ' 胡息</b>';
  else if (t === 'peng') hint = '要碰 <b class="gold">' + cname(p.c) + '</b> 吗？';
  else if (t === 'chi') hint = '要吃 <b class="gold">' + cname(p.c) + '</b> 吗？';
  else if (t === 'discard') hint = U.sel ? '再点一次打出 <b class="gold">' + cname(U.sel.t) + '</b>' : '轮到你打牌：点一张牌选中';
  st.innerHTML =
    '<div aria-hidden="true" style="position:absolute;left:230px;top:150px;width:820px;height:400px;border-radius:50%;border:1px solid rgba(239,234,219,.12)"></div>' +
    '<div style="position:absolute;left:0;top:0;width:1280px;height:48px;box-sizing:border-box;display:flex;align-items:center;gap:10px;padding:0 20px"><h1 style="margin:0;font:900 18px \'Noto Serif SC\',serif;letter-spacing:2px">祁东六胡抢</h1><span class="chip">第 ' + G.round + ' 局</span><span class="chip">6 胡起胡</span><span class="chip">可放炮</span><span class="chip">翻醒</span><div style="flex-grow:1"></div><button class="chip" data-act="fast" style="border:0;cursor:pointer;height:32px">' + (U.fast ? '速度：快' : '速度：正常') + '</button></div>' +
    // top
    '<div class="of" style="left:560px;top:30px;transform:rotate(180deg)">' + backs(handSize(P[2])) + '</div>' + pill(2, 'left:730px;top:56px') +
    '<div class="row" style="right:660px;top:122px;flex-direction:row-reverse">' + P[2].melds.map((m) => meldHtml(m)).join('') + '</div><div style="position:absolute;left:640px;top:122px">' + discHtml(2) + '</div>' +
    // left
    '<div class="of" style="left:-34px;top:330px;transform:rotate(90deg)">' + backs(handSize(P[3])) + '</div>' + pill(3, 'left:20px;top:196px') +
    '<div class="row" style="left:130px;top:250px">' + P[3].melds.map((m) => meldHtml(m)).join('') + '</div><div style="position:absolute;left:130px;top:424px">' + discHtml(3) + '</div>' +
    // right
    '<div class="of" style="left:1154px;top:330px;transform:rotate(-90deg)">' + backs(handSize(P[1])) + '</div>' + pill(1, 'right:20px;top:196px') +
    '<div class="row" style="right:130px;top:250px;flex-direction:row-reverse">' + P[1].melds.map((m) => meldHtml(m)).join('') + '</div><div style="position:absolute;right:130px;top:424px">' + discHtml(1, true) + '</div>' +
    // center
    '<div style="position:absolute;left:400px;top:356px;width:160px;text-align:center"><div style="position:relative;height:62px">' + (G.deck.length ? '<div class="s bk" style="width:150px;height:46px;left:0;top:12px"></div><div class="s bk" style="width:150px;height:46px;left:5px;top:6px"></div><div class="s bk" style="width:150px;height:46px;left:10px;top:0"></div>' : '') + '</div><div style="font-size:13px;color:#D9E0D8;margin-top:6px">牌墩剩 <b class="gold" style="font-size:17px">' + G.deck.length + '</b> 张</div></div>' + cur +
    '<div style="position:absolute;left:690px;top:300px;width:200px"><div style="background:rgba(0,0,0,.3);border-radius:14px;padding:10px 14px;font-size:14px;line-height:1.6;min-height:22px" aria-live="polite">' + U.msg + (hint ? '<br>' + hint : '') + '</div></div>' +
    // me
    '<div style="position:absolute;left:48px;top:540px"><div class="mut" style="font-size:12px;margin-bottom:6px">我的亮牌</div><div class="row" style="position:static">' + (me.melds.map((m) => meldHtml(m, true)).join('') || '<span class="mut" style="font-size:13px">还没有</span>') + '</div></div>' +
    '<div style="position:absolute;left:48px;top:742px;width:270px"><div style="display:flex;justify-content:space-between;font-size:13px"><span>已有胡息 <b class="gold" style="font-size:18px">' + hu + '</b></span><span class="mut">起胡 6 · ' + (me.score > 0 ? '+' : '') + me.score + ' 分' + (G.dealer === 0 ? ' · 庄' : '') + '</span></div>' +
    '<div role="img" aria-label="已有胡息 ' + hu + '，起胡线 6" style="position:relative;height:8px;border-radius:4px;background:rgba(239,234,219,.15);margin-top:6px"><div style="position:absolute;left:0;top:0;height:8px;width:' + pct + '%;border-radius:4px;background:#E8B84A"></div><div style="position:absolute;left:50%;top:-4px;width:2px;height:16px;background:#EFEADB"></div></div></div>' +
    '<div style="position:absolute;right:48px;top:528px;text-align:right"><div class="mut" style="font-size:12px;margin-bottom:4px">我的弃牌</div>' + discHtml(0, true) + '</div>' +
    '<div class="fan">' + fanHtml() + '</div>' +
    '<div style="position:absolute;right:40px;bottom:36px;display:flex;align-items:center;gap:14px">' +
    '<button class="seal" data-act="chi"' + (t === 'chi' ? '' : ' disabled') + '>吃</button><button class="seal" data-act="peng"' + (t === 'peng' ? '' : ' disabled') + '>碰</button><button class="seal" data-act="pass"' + (t === 'hu' || t === 'peng' || t === 'chi' ? '' : ' disabled') + '>过</button><button class="seal hu" data-act="hu" aria-label="胡"' + (t === 'hu' ? '' : ' disabled') + '>胡</button></div>' +
    chooserHtml() + resultHtml();
}
function ask(pending) { return new Promise((res) => { U.pending = Object.assign(pending, { resolve: (v) => { U.pending = null; U.sel = null; U.chooser = false; res(v); } }); render(); }); }
const io = {
  askHu: (p, h, c) => p ? Promise.resolve(true) : ask({ type: 'hu', h, c }),
  askPeng: (p, c) => p ? Promise.resolve(true) : ask({ type: 'peng', c }),
  askChi: (p, c, plans) => p ? Promise.resolve(AI.chi(G.players[p], c, plans)) : ask({ type: 'chi', c, plans }),
  askDiscard: (p, opts) => p ? Promise.resolve(AI.discard(G.players[p], opts)) : ask({ type: 'discard', opts }),
  event: async (type, d) => {
    const n = d.p != null ? NAMES[d.p] : '';
    if (type === 'deal') U.lastDrop = null;
    if (type === 'deal') U.msg = '第 ' + G.round + ' 局，' + NAMES[d.dealer] + '坐庄，挡底 ' + cname(d.shown);
    else if (type === 'flip') U.msg = n + '从牌墩翻出 <b>' + cname(d.c) + '</b>';
    else if (type === 'discard') U.msg = n + '打出 <b>' + cname(d.c) + '</b>';
    else if (type === 'meld') U.msg = n + ' <b class="gold">' + KIND[d.kind] + '</b> ' + cname(d.c);
    else if (type === 'buzhang') U.msg = n + '补张';
    else if (type === 'drop') { U.lastDrop = { p: d.p }; U.msg = '没人要 <b>' + cname(d.c) + '</b>，落到' + n + '的弃牌'; }
    else if (type === 'win') U.msg = NAMES[d.winner] + ' <b class="gold">胡</b> ' + cname(d.h.card);
    else if (type === 'huang') U.msg = '牌墩摸完，黄牌';
    else if (type === 'dead') U.msg = n + '无牌可打，<b class="gold">死手</b>，本局不能胡';
    render();
    await sleep(type === 'drop' ? 450 : type === 'win' || type === 'huang' ? 0 : 800);
  }
};
async function loop() {
  for (;;) { U.result = await G.playRound(); render(); await new Promise((r) => { U.next = r; }); U.result = null; }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const act = b.dataset.act, p = U.pending;
  if (act === 'start') { U.started = true; G = new Game(io, { xingBonus: 1 }); loop(); return; }
  if (act === 'next') { if (U.next) U.next(); return; }
  if (act === 'fast') { U.fast = !U.fast; render(); return; }
  if (act === 'back') { U.chooser = false; render(); return; }
  if (b.dataset.plan != null && p && p.type === 'chi') { p.resolve(p.plans[+b.dataset.plan]); return; }
  if (b.dataset.t != null && p && p.type === 'discard') {
    const t = +b.dataset.t, g = +b.dataset.g, k = +b.dataset.k;
    if (p.opts.indexOf(t) < 0) return;
    if (U.sel && U.sel.g === g && U.sel.k === k) p.resolve(t); else { U.sel = { g, k, t }; render(); }
    return;
  }
  if (!p) return;
  if (act === 'hu' && p.type === 'hu') p.resolve(true);
  else if (act === 'peng' && p.type === 'peng') p.resolve(true);
  else if (act === 'chi' && p.type === 'chi') { if (p.plans.length === 1) p.resolve(p.plans[0]); else { U.chooser = true; render(); } }
  else if (act === 'pass' && p.type !== 'discard') p.resolve(p.type === 'chi' ? null : false);
});
function fit() { const k = Math.min(innerWidth / 1280, innerHeight / 800), w = document.getElementById('wrap'); w.style.transform = 'translate(' + (-640 * k) + 'px,' + (-400 * k) + 'px) scale(' + k + ')'; }
addEventListener('resize', fit); fit(); render();
