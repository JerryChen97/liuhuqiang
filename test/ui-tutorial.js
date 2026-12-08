// Browser tests for the 新手教程: walks every lesson on the five phone sizes and on the desktop table.
// Checks: the entry on the start page; every step (text card never covers a target, nothing overlaps or leaves the
// screen, buttons >= 44 px, every hand tile has >= 600 px² to tap, no horizontal scrollbar, no console errors);
// wrong taps get a hint and block progress, right taps move on; back / skip / list / exit / Esc; exiting leaves the
// chosen rule set and the 放炮 switch alone; finishing everything highlights 开始; the first-visit hint and progress
// survive a reload; the layer follows a window resize between the phone and desktop layouts; the whole tutorial can be done
// with the keyboard alone. Also: the entry button and the first-visit hint are really visible (not faded out, not covered);
// pressing 开始 counts as having seen the hint; decorate() can run again on the same page without a second button; coming
// back to a finished exercise step shows the same finished state as right after solving it. Text on every screen of the layer:
// sentences not under 12 px and short labels not under 10 px as seen on the screen; the smallest sizes are printed.
// Lesson 4 (亮出来的牌): every exercise step is tried with each wrong button (each gives its own hint, none lets the step through) and then
// the right one (it advances); every drawn meld (the row of five, the 手里 ＋ 翻出 → 亮出来的 rows, 4-card 提 and 跑) has the right number of
// tiles, face-down tiles and label (expected values written down here: 吃 3/0, 碰 3/0, 偎 3/2, 提 4/3, 跑 4/0), matches what the real table's
// meldHtml / meldT draw for the same meld, and sits inside its row without overlapping the next one, on every phone size and on the desktop.
// Layer 2 (各地规则的差异): the course list in two sections; the four lessons are walked too, the 4th with its comparison table (every cell
// there, not cut off, inside the layer) and its small disclaimer line (at the head of every page, again at the foot of the last page);
// saved progress in the old format (layer-1 ids only) and in garbage formats; a layer-2 lesson can be done first; a third rule set in MODES
// still fits lesson 1 on the smallest phones.
// Usage: node test/ui-tutorial.js            (Chromium only)
//        BROWSERS=chromium,webkit node test/ui-tutorial.js
const pw = require('playwright');
require('./offline.js');                   // no web fonts from the network, and a watchdog
const path = require('path'), fs = require('fs');
const TU = require('../tutorial.js');          // only for RESEARCH (what the table on the page must show); the page itself is what is tested
const URL = 'file://' + path.resolve(process.env.SITE_DIR || path.join(__dirname, '..'), 'index.html') + '?speed=fast';          // ?speed=fast: the computers' moves wait as long as they did when these tests were timed (a page nobody chose a speed on waits 1.6 times as long)
const OUT = path.resolve(__dirname, '..', 'test-output');
const PHONES = [[390, 700], [375, 620], [360, 640], [414, 760], [430, 932]];
const SN = '一二三四五六七八九十', BN = '壹贰叁肆伍陆柒捌玖拾';
const tid = (ch) => (SN.indexOf(ch) >= 0 ? SN.indexOf(ch) : 10 + BN.indexOf(ch));
// 亮出来的牌：几张、盖着几张、牌桌上的标签（写死在这里；偎盖两张、提盖三张，和 ui.js 的牌桌一样）
const MELD_N = { chi: 3, peng: 3, wei: 3, ti: 4, pao: 4 }, MELD_BACK = { chi: 0, peng: 0, wei: 2, ti: 3, pao: 0 }, MELD_LAB = { chi: '吃', peng: '碰', wei: '偎', ti: '提', pao: '跑' };
const HU_WANT = { peng: [1, 3], wei: [3, 6], ti: [9, 12], pao: [6, 9] };          // 小字、大字的胡息（写死；吃的胡息写在场景数据里，和独立的表在 test/tutorial.js 里对过）
const fails = [];
const MINS = {};          // smallest text on screen per page, over every screen that was checked
const SCENE_MIN = {};          // smallest scene tile per kind and page, over every screen that was checked (see TILE_FLOOR)
const minsOf = (tag) => { const m = MINS[tag], t = SCENE_MIN[tag]; return m ? ' (smallest text on screen: sentences ' + (Math.round(m.sentence * 10) / 10) + ' px, labels ' + (Math.round(m.label * 10) / 10) + ' px' + (t ? '; smallest scene tiles: ' + Object.keys(t).sort().map((k) => k + ' ' + t[k] + ' px').join(', ') : '') + ')' : ''; };
// The lowest screen height a tile in the scene may have (the hand is checked by tap area instead). Basis: the smallest heights measured over every step
// of the six lessons and the second layer when this was written (printed at the end of each page's run), minus about 10% for rounding and small layout changes.
// A scene whose tiles are scaled to 0.7 (review PR #13, U06) falls under every one of these. Tiles are one size on a page, so each kind has one floor per page.
// smallest measured (center, group, meld) in px -> floor = 90% of it, rounded down:
//   390x700: 98.5, 35.3, 35.3   375x620: 90, 32.3, 32.3   360x640: 91, 32.6, 32.6   414x760: 104.7, 37.5, 37.5   430x932: 108.7, 39, 39   desktop: 153.3, 57.6, 112
const TILE_FLOOR = {
  '390x700': { center: 88, group: 31, meld: 31 }, '375x620': { center: 81, group: 29, meld: 29 }, '360x640': { center: 81, group: 29, meld: 29 },
  '414x760': { center: 94, group: 33, meld: 33 }, '430x932': { center: 97, group: 35, meld: 35 }, desktop: { center: 137, group: 51, meld: 100 }
};
const fail = (where, what) => { fails.push(where + ': ' + what); console.log('  FAIL', where, what); };
const eq = (tag, what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) fail(tag, what + ': got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want)); };

// Everything about the layout of the current screen, in screen pixels.
const MEASURE = `(()=>{const R=(e)=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}};
const tut=document.getElementById('tut');if(!tut)return {none:true};const T=R(tut),out={off:[],overlap:[],small:[],covered:[],clipped:[],tiles:[]};
const vis=(e)=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0};
const ov=(a,b)=>Math.max(0,Math.min(a.r,b.r)-Math.max(a.l,b.l))*Math.max(0,Math.min(a.b,b.b)-Math.max(a.t,b.t));
// 1. nothing but the hand fan leaves the screen sideways, nothing at all leaves it at the top
for(const e of tut.querySelectorAll('*')){if(!vis(e)||e.closest('.fan')&&!e.classList.contains('s'))continue;const r=R(e);const fanTile=e.classList.contains('s')&&e.closest('.fan');
 const inList=!!e.closest('.tlist:not(.tdone)')&&!e.classList.contains('tlist');          // the course list scrolls: its rows are checked one by one in checkList
 if(r.l<T.l-1||r.r>T.r+1||(!inList&&(r.t<T.t-1||(!fanTile&&r.b>T.b+1))))out.off.push((e.className&&e.className.baseVal===undefined?e.className:e.tagName)+':'+Math.round(r.l)+','+Math.round(r.t)+','+Math.round(r.r)+','+Math.round(r.b));}
// 2. text blocks do not overflow their boxes
for(const e of tut.querySelectorAll('.tcard,.tcr,.tmc,.tmr,.tlesson,.ttitle b,.tsoon div,.tnav button,.tbar button,.tcap,.ttab th,.ttab td,.tnote'))if(vis(e)&&e.scrollWidth>e.clientWidth+1)out.clipped.push(e.className+':'+e.scrollWidth+'>'+e.clientWidth);
// 3. regions: card, scene content (not the fan), bars
const card=tut.querySelector('.tcard'),nav=tut.querySelector('.tnav'),bar=tut.querySelector('.tbar');
const items=[...tut.querySelectorAll('.tsc > *')].filter(vis);
const named=[];if(card)named.push(['card',card]);items.forEach((e,i)=>named.push(['item'+i,e]));[...tut.querySelectorAll('.tnh')].filter(vis).forEach((e,i)=>named.push(['note'+i,e]));
for(let i=0;i<named.length;i++)for(let j=i+1;j<named.length;j++){const o=ov(R(named[i][1]),R(named[j][1]));if(o>6)out.overlap.push(named[i][0]+'~'+named[j][0]+':'+Math.round(o));}
if(nav&&getComputedStyle(nav).position==='absolute')for(const [n,e] of named){const o=ov(R(e),R(nav));if(o>6)out.overlap.push(n+'~nav:'+Math.round(o));}
if(bar)for(const [n,e] of named){const o=ov(R(e),R(bar));if(o>6)out.overlap.push(n+'~bar:'+Math.round(o));}
// 4. buttons are at least 44 px both ways (the hand tiles are checked by area, below)
for(const b of tut.querySelectorAll('button:not(.s)'))if(vis(b)){const r=R(b);if(Math.min(r.w,r.h)<44)out.small.push((b.dataset.tact||b.className)+':'+Math.round(r.w)+'x'+Math.round(r.h));}
// 5. what covers a target: sample points on every hand tile and scene button, ask who is on top
const targets=[...tut.querySelectorAll('.fan button, .tsc button, .tsc .s.hl')].filter(vis);
const sampleCover=(e)=>{const r=R(e);let n=0,c=0,tapArea=0;for(let x=r.l+2;x<r.r;x+=4)for(let y=r.t+2;y<r.b;y+=4){if(y>innerHeight-1||x<0||x>innerWidth-1)continue;n++;const h=document.elementFromPoint(x,y);if(h&&(h===e||e.contains(h)))tapArea+=16;else if(card&&h&&card.contains(h))c++;}return {n,c,tapArea}};
for(const e of targets){const s=sampleCover(e);if(s.c>0)out.covered.push((e.dataset.tact||e.dataset.t||e.className)+':'+s.c);if(e.closest('.fan')&&!e.disabled)out.tiles.push(s.tapArea);}
const glyph=(sel)=>{const e=tut.querySelector(sel);return e?Math.round(parseFloat(getComputedStyle(e).fontSize)*U.k*10)/10:null};
// 6. every piece of text in the layer, in screen pixels (font size x the stage scale): running text (8 or more characters in one element)
// is read as sentences, anything shorter as a label. The card faces are not text to read: the hand, the tile faces and the enlarged
// scene blocks (.tz, enlarged with CSS zoom, so already well above these limits) are left out.
const textPx={sentence:1e9,label:1e9},tooSmall=[];
for(const e of tut.querySelectorAll('*')){if(!vis(e)||e.closest('.tz,.fan,.s,.t'))continue;
 const own=[...e.childNodes].filter((n)=>n.nodeType===3).map((n)=>n.textContent).join('').replace(/\s/g,'');if(!own)continue;
 const px=parseFloat(getComputedStyle(e).fontSize)*U.k,sentence=own.length>=8,key=sentence?'sentence':'label';textPx[key]=Math.min(textPx[key],px);
 if(px<(sentence?12:10)-0.05)tooSmall.push((e.className&&e.className.baseVal===undefined?e.tagName.toLowerCase()+'.'+e.className:e.tagName.toLowerCase())+' "'+own.slice(0,8)+'" '+Math.round(px*10)/10+' px')}
// 7. the tiles drawn in the scene (the centre card, the rows of 亮牌, the groups; not the hand, not the card backs): their height on the screen, smallest per kind
const sceneTiles={};for(const e of tut.querySelectorAll('.tsc .s, .tsc .t')){if(!vis(e)||e.classList.contains('bk'))continue;
 const k=e.closest('.tcenter')?'center':e.closest('.tm')?'meld':e.closest('.tz')?'group':'other:'+(e.parentElement&&e.parentElement.className);const h=Math.round(R(e).h*10)/10;if(!(k in sceneTiles)||h<sceneTiles[k])sceneTiles[k]=h;}
return {off:out.off,overlap:out.overlap,small:out.small,covered:out.covered,clipped:out.clipped,sceneTiles:sceneTiles,minTile:out.tiles.length?Math.min(...out.tiles):null,
 cardPx:glyph('.tcard p, .tcard li'),handPx:glyph('.fan .s'),textPx:textPx,tooSmall:tooSmall,hscroll:document.documentElement.scrollWidth>innerWidth+1||document.body.scrollWidth>innerWidth+1,k:U.k}})()`;
// 教程里画出来的亮牌（.ttable 和 .tflow 里的 .tm），和牌桌上真用的 meldHtml（电脑）/ meldT（手机）对同一张亮牌画出来的比：张数、盖着几张、标签；
// 再看每排里的亮牌有没有被挤出这一排、有没有互相压住。melds 是这一步场景数据里的亮牌（按画出来的先后）。
const MELD_PROBE = (melds, HUW) => {
  const R = (e) => e.getBoundingClientRect(), vis = (e) => { const r = R(e); return r.width > 0 && r.height > 0; };
  const SNn = '一二三四五六七八九十', BNn = '壹贰叁肆伍陆柒捌玖拾', id = (ch) => (SNn.indexOf(ch) >= 0 ? SNn.indexOf(ch) : 10 + BNn.indexOf(ch));
  const boxes = [...document.querySelectorAll('#tut .ttable .tm, #tut .tflow .tm')], ph = U.phone, out = { n: boxes.length, items: [], overlap: [], clipped: [] };
  boxes.forEach((b, i) => {
    const m = melds[i]; if (!m) return;
    const tiles = [...b.querySelectorAll(ph ? '.t' : '.s')], cards = [...m.cards].map(id), real = document.createElement('div');
    const rm = { kind: m.kind, t: m.kind === 'chi' ? -1 : cards[0], cards: cards, hu: m.hu != null ? m.hu : HUW[m.kind][cards[0] >= 10 ? 1 : 0] };
    real.innerHTML = ph ? meldT(rm, true, 'col') : meldHtml(rm, true);
    const lab = b.querySelector(ph ? '.lab2' : '.lab'), rlab = real.querySelector(ph ? '.lab2' : '.lab');
    out.items.push({ kind: m.kind, cards: m.cards, tiles: tiles.length, back: tiles.filter((e) => e.classList.contains('bk')).length, hidden: tiles.filter((e) => !vis(e)).length,
      up: tiles.filter((e) => !e.classList.contains('bk')).map((e) => e.textContent.trim()).join(''), lab: lab ? lab.textContent.trim() : null,
      realTiles: real.querySelectorAll(ph ? '.t' : '.s').length, realBack: real.querySelectorAll('.bk').length, realLab: rlab ? rlab.textContent.trim() : null });
  });
  for (const row of document.querySelectorAll('#tut .ttable, #tut .tflow')) {
    const rr = R(row), kids = [...row.children].filter(vis);
    if (row.scrollWidth > row.clientWidth + 1) out.clipped.push('row ' + row.scrollWidth + '>' + row.clientWidth);
    kids.forEach((k, i) => {
      const r = R(k); if (r.left < rr.left - 1 || r.right > rr.right + 1 || r.top < rr.top - 1 || r.bottom > rr.bottom + 1) out.clipped.push((k.className || k.tagName) + ' leaves its row');
      for (let j = i + 1; j < kids.length; j++) { const q = R(kids[j]), o = Math.max(0, Math.min(r.right, q.right) - Math.max(r.left, q.left)) * Math.max(0, Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top)); if (o > 6) out.overlap.push(i + '~' + j + ':' + Math.round(o)); }
    });
  }
  return out;
};
let COV = null;          // what walk() has really measured on this page: four-card 提/跑 melds, exercise steps, wrong buttons tried (compared with what the lesson data has)
async function meldChecks(pg, tag, where, melds) {
  const r = await pg.evaluate(`(${MELD_PROBE.toString()})(${JSON.stringify(melds)}, ${JSON.stringify(HU_WANT)})`);
  if (r.n !== melds.length) return fail(tag, where + ': ' + melds.length + ' melds in the data, ' + r.n + ' drawn');
  if (COV) r.items.forEach((it) => { if (it.kind === 'ti' || it.kind === 'pao') COV[it.kind]++; });
  r.items.forEach((it, i) => {
    const w = where + ' meld ' + (i + 1) + ' (' + it.kind + ' ' + it.cards + ')';
    if (it.tiles !== MELD_N[it.kind] || it.tiles !== [...it.cards].length) fail(tag, w + ': ' + it.tiles + ' tiles drawn, want ' + MELD_N[it.kind]);
    if (it.back !== MELD_BACK[it.kind]) fail(tag, w + ': ' + it.back + ' face-down tiles, want ' + MELD_BACK[it.kind]);
    if (it.tiles !== it.realTiles || it.back !== it.realBack) fail(tag, w + ': draws ' + it.tiles + ' tiles / ' + it.back + ' face-down, the real table draws ' + it.realTiles + ' / ' + it.realBack);
    const up = MELD_BACK[it.kind] ? it.cards[0] : it.cards;
    if (it.up !== up) fail(tag, w + ': face-up tiles read ' + it.up + ', want ' + up);
    if (it.hidden) fail(tag, w + ': ' + it.hidden + ' tiles have no size on the screen');
    if (!it.lab || it.lab.indexOf(MELD_LAB[it.kind]) !== 0 || it.lab !== it.realLab) fail(tag, w + ': label ' + JSON.stringify(it.lab) + ', want it to start with ' + MELD_LAB[it.kind] + ' and equal the real table\'s ' + JSON.stringify(it.realLab));
  });
  if (r.overlap.length) fail(tag, where + ': melds overlap each other: ' + r.overlap.join(', '));
  if (r.clipped.length) fail(tag, where + ': melds do not fit their row: ' + r.clipped.join(', '));
}
// The course list is longer than the screen on a phone (two layers and the placeholders), so it scrolls. Every row, heading and line
// must be reachable: scrolled into view it lies inside the list, nothing overlaps, a lesson row is what you hit at its centre, no sideways scroll.
const LISTCHECK = `(()=>{const tut=document.getElementById('tut'),list=tut&&tut.querySelector('.tlist:not(.tdone)');if(!list)return {none:true};
const Lr=list.getBoundingClientRect(),T=tut.getBoundingClientRect(),out={n:0,hidden:[],covered:[],overlap:[],sideways:list.scrollWidth>list.clientWidth+1,scrolls:list.scrollHeight>list.clientHeight+1,inTut:Lr.left>=T.left-1&&Lr.right<=T.right+1&&Lr.top>=T.top-1&&Lr.bottom<=T.bottom+1,heads:[...list.querySelectorAll('h2')].map(e=>e.textContent)};
const items=[...list.querySelectorAll('h2,.tsub,.tlesson,.tsoon div,.tfoot')],boxes=[];
for(const e of items){e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();out.n++;
 if(r.left<Lr.left-1||r.right>Lr.right+1||r.top<Lr.top-1||r.bottom>Lr.bottom+1)out.hidden.push((e.className||e.tagName)+':'+Math.round(r.top)+'-'+Math.round(r.bottom));
 if(e.matches('.tlesson')){const h=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);if(!h||!(h===e||e.contains(h)))out.covered.push('lesson '+e.dataset.i)}
 boxes.push([e.className||e.tagName,e.offsetTop,e.offsetTop+e.offsetHeight])}
const secs=[];for(const c of list.children){if(c.matches('h2'))secs.push([]);else if(c.matches('.tlesson')&&secs.length)secs[secs.length-1].push(+c.dataset.i)}out.secs=secs;out.subs=[...list.querySelectorAll('.tsub')].map(e=>e.textContent);
boxes.sort((a,b)=>a[1]-b[1]);for(let i=1;i<boxes.length;i++)if(boxes[i][1]<boxes[i-1][2]-1)out.overlap.push(boxes[i-1][0]+'~'+boxes[i][0]);
out.soon=list.querySelectorAll('.tsoon').length;list.scrollTop=0;return out})()`;
// Layer-2 page furniture. The lesson's small disclaimer line: one copy at the head of every page (between the title bar and the card),
// one more at the foot of the last page (inside the card, under the text). The comparison table: every header and cell on the page,
// nothing cut off, inside the layer.
const PAGECHECK = `(()=>{const q=(s)=>document.querySelector(s),R=(e)=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom}};
const card=q('.tcard'),bar=q('.tbar'),heads=[...document.querySelectorAll('.tnh')],foots=[...document.querySelectorAll('.tnf')],tab=q('.ttab'),T=R(document.getElementById('tut')),out={heads:heads.map(e=>e.textContent),foots:foots.map(e=>e.textContent)};
if(heads[0]&&card&&bar){const h=R(heads[0]);out.headOk=h.t>=R(bar).b-2&&h.b<=R(card).t+2}
if(foots[0]&&card){const f=R(foots[0]),c=R(card),last=[...card.querySelectorAll('li,p:not(.tnf)')].pop();out.footOk=f.t>=c.t&&f.b<=c.b+1&&f.l>=c.l&&f.r<=c.r+1&&(!last||R(last).b<=f.t+1)}
if(tab){const t=R(tab);out.tab={head:[...tab.tHead.rows[0].cells].map(c=>c.textContent),rows:[...tab.tBodies[0].rows].map(tr=>[...tr.cells].map(c=>c.textContent)),inside:t.l>=T.l-1&&t.r<=T.r+1&&t.t>=T.t-1&&t.b<=T.b+1,
 cut:[...tab.querySelectorAll('th,td')].filter(c=>{const r=R(c);return c.scrollWidth>c.clientWidth+1||c.scrollHeight>c.clientHeight+1||r.l<t.l-1||r.r>t.r+1||r.b>t.b+1}).map(c=>c.textContent.slice(0,8)),
 border:getComputedStyle(tab.tBodies[0].rows[0].cells[1]).borderBottomWidth}}
return out})()`;
async function pageCheck(pg, tag, what, note, table, last) {
  const m = await pg.evaluate(PAGECHECK);
  if (note) {
    if (m.heads.length !== 1 || m.heads[0] !== note) fail(tag, what + ': the small disclaimer line is not at the head of the page (want exactly one): ' + JSON.stringify(m.heads));
    else if (!m.headOk) fail(tag, what + ': the small disclaimer line is not between the title bar and the card');
    if (last) {
      if (m.foots.length !== 1 || m.foots[0] !== note) fail(tag, what + ': the last page has no copy of the small disclaimer line at its foot: ' + JSON.stringify(m.foots));
      else if (!m.footOk) fail(tag, what + ': the foot copy of the small line is not inside the card, under the text');
    } else if (m.foots.length) fail(tag, what + ': the foot copy of the small line belongs on the last page only');
  } else if (m.heads.length || m.foots.length) fail(tag, what + ': a lesson without a disclaimer line shows one');
  if (table) {
    if (!m.tab) return fail(tag, what + ': the table is not on the page');
    eq(tag, what + ': table header', m.tab.head, TU.RESEARCH_HEAD);
    eq(tag, what + ': table rows', m.tab.rows, table.map((id) => TU.RESEARCH.find((r) => r.id === id).cells));
    if (!m.tab.inside) fail(tag, what + ': the table is not inside the layer');
    if (m.tab.cut.length) fail(tag, what + ': table cells cut off: ' + m.tab.cut.join(', '));
    if (m.tab.border !== '0px') fail(tag, what + ': a cell has the page\'s global bottom border (style.css th/td leaking into the table): ' + m.tab.border);
  } else if (m.tab) fail(tag, what + ': a table on a page that should not have one');
}
const safePoint = (sel) => `(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();
for(let y=r.top+3;y<r.bottom&&y<innerHeight-2;y+=3)for(let x=r.left+3;x<r.right;x+=3){const h=document.elementFromPoint(x,y),h2=document.elementFromPoint(x+5,y+5);if(h&&(h===e||e.contains(h))&&h2&&(h2===e||e.contains(h2)))return [x+2,y+2];}return null})()`;

async function press(pg, phone, sel) {          // activate a button the way a finger or a mouse would
  if (phone) await pg.tap(sel); else await pg.click(sel);
  await pg.waitForTimeout(50);
}
async function tapTile(pg, phone, t) {
  const sel = '.fan button[data-t="' + t + '"]', pt = await pg.evaluate(safePoint(sel));
  if (!pt) throw new Error('no tappable point on tile ' + t);
  if (phone) await pg.touchscreen.tap(pt[0], pt[1]); else await pg.mouse.click(pt[0], pt[1]);
  await pg.waitForTimeout(50);
  return pt;
}
const stateOf = (pg) => pg.evaluate('TUT.state()');
// Everything an exercise step shows about being finished: the feedback line, the 打出 button, the raised / highlighted tile, 下一步.
const FINISHED = `(()=>{const q=(s)=>document.querySelector(s),fb=q('.tfb'),pl=q('.tplay');return JSON.stringify({fb:fb?fb.className+'|'+fb.textContent:null,play:pl?pl.textContent+'|'+pl.disabled:null,
  hl:[...document.querySelectorAll('.fan .hl')].map((e)=>e.dataset.g+','+e.dataset.k+','+e.style.transform+','+e.classList.contains('tpulse')),next:q('[data-tact=next]').disabled,solved:TUT.state().solved})})()`;
async function check(pg, tag, what, shot) {
  const m = await pg.evaluate(MEASURE);
  if (m.none) return fail(tag, what + ': no tutorial layer');
  if (m.off.length) fail(tag, what + ': outside the screen: ' + m.off.slice(0, 4).join(' '));
  if (m.overlap.length) fail(tag, what + ': overlaps: ' + m.overlap.join(', '));
  if (m.small.length) fail(tag, what + ': buttons under 44 px: ' + m.small.join(', '));
  if (m.covered.length) fail(tag, what + ': the text card covers a target: ' + m.covered.join(', '));
  if (m.clipped.length) fail(tag, what + ': text does not fit: ' + m.clipped.join(', '));
  if (m.hscroll) fail(tag, what + ': horizontal scrollbar');
  if (m.minTile != null && m.minTile < 600) fail(tag, what + ': a hand tile has only ' + m.minTile + ' px² to tap');
  if (m.cardPx != null && m.cardPx < 12) fail(tag, what + ': card text only ' + m.cardPx + ' px');
  if (m.tooSmall.length) fail(tag, what + ': text under the limit (sentences 12 px, labels 10 px): ' + m.tooSmall.slice(0, 4).join('; '));
  const mins = (MINS[tag] = MINS[tag] || { sentence: 1e9, label: 1e9 }); mins.sentence = Math.min(mins.sentence, m.textPx.sentence); mins.label = Math.min(mins.label, m.textPx.label);
  if (m.handPx != null && m.handPx < 20) fail(tag, what + ': hand glyph only ' + m.handPx + ' px');
  { const sm = (SCENE_MIN[tag] = SCENE_MIN[tag] || {}), vp = (/^\w+ (\d+x\d+|desktop)$/.exec(tag) || [])[1], fl = vp && TILE_FLOOR[vp];
    for (const [k, h] of Object.entries(m.sceneTiles || {})) {
      sm[k] = Math.min(sm[k] == null ? 1e9 : sm[k], h);
      if (fl && fl[k] == null) fail(tag, what + ': a scene tile of a kind the floor table does not know: ' + k);
      else if (fl && h < fl[k]) fail(tag, what + ': scene tiles of kind "' + k + '" are only ' + h + ' px high, the floor is ' + fl[k] + ' px'); } }
  if (shot) await pg.screenshot({ path: path.join(OUT, shot + '.png') });
  return m;
}

async function checkList(pg, tag, what) {
  const m = await pg.evaluate(LISTCHECK);
  if (m.none) return fail(tag, what + ': no course list');
  if (m.hidden.length) fail(tag, what + ': rows that cannot be scrolled into view: ' + m.hidden.slice(0, 4).join(' '));
  if (m.covered.length) fail(tag, what + ': a lesson row is covered at its centre: ' + m.covered.join(', '));
  if (m.overlap.length) fail(tag, what + ': rows overlap: ' + m.overlap.slice(0, 4).join(', '));
  if (m.sideways) fail(tag, what + ': the list scrolls sideways');
  if (m.soon) fail(tag, what + ': ' + m.soon + ' "敬请期待" placeholder(s) are still on the list (all six layer-1 lessons exist)');
  // two sections: layer 1, then layer 2 with its hint line; each lesson under its own heading (data-i is the place in TUT.lessons, layer 1 first)
  eq(tag, what + ': section headings', m.heads, ['第一层 · 字牌的基本规则', '第二层 · 各地规则的差异']);
  if (m.subs.length !== 1 || m.subs[0].indexOf('建议先学第一层') < 0) fail(tag, what + ': the layer-2 section needs the line "建议先学第一层": ' + JSON.stringify(m.subs));
  const layers = await pg.evaluate('TUT.lessons.map((l)=>l.layer||1)');
  eq(tag, what + ': lessons under each heading', m.secs, [1, 2].map((ly) => layers.map((x, i) => (x === ly ? i : -1)).filter((i) => i >= 0)));
  if (!m.inTut) fail(tag, what + ': the list box is outside the layer');
  return m;
}

async function newPage(browser, name, w, h, phone, tag) {
  const ctx = await browser.newContext(phone ? { viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  pg.on('console', (m) => { if (m.type() === 'error') fail(tag, 'console error: ' + m.text()); });
  await pg.goto(URL); await pg.waitForTimeout(400);
  return { ctx, pg };
}

// The start page: entry button, first-visit hint, nothing clipped; both rule sets (冷江 has the longest page).
async function startPage(pg, tag, phone) {
  for (const mode of ['qidong', 'lengjiang']) {
    await press(pg, phone, '[data-mode=' + mode + ']');
    const m = await pg.evaluate(`(()=>{const st=document.getElementById('stage').getBoundingClientRect(),R=(s)=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}};
      // what a person can actually see: shown, visible, not faded out (own opacity times every ancestor's), and on top at its centre
      const seen=(s)=>{const e=document.querySelector(s);if(!e)return null;const cs=getComputedStyle(e);let op=1;for(let a=e;a&&a.nodeType===1;a=a.parentElement)op*=parseFloat(getComputedStyle(a).opacity);const r=e.getBoundingClientRect(),h=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);return {display:cs.display,visibility:cs.visibility,opacity:op,onTop:!!h&&(h===e||e.contains(h))}};
      return {st:{l:st.left,t:st.top,r:st.right,b:st.bottom},panel:R('#stage .panel'),tut:R('[data-act=tutorial]'),start:R('[data-act=start]'),hint:R('.thint'),hintGo:R('[data-act=tut-go]'),hintX:R('[data-act=tut-x]'),
        seen:{tut:seen('[data-act=tutorial]'),hint:seen('.thint'),hintGo:seen('[data-act=tut-go]'),hintX:seen('[data-act=tut-x]'),start:seen('[data-act=start]')},
        hintPx:(()=>{const e=document.querySelector('.thint span');return e?parseFloat(getComputedStyle(e).fontSize)*U.k:null})()}})()`);
    const inside = (n, r) => { if (!r) fail(tag, mode + ': missing ' + n); else if (r.l < m.st.l - 1 || r.r > m.st.r + 1 || r.t < m.st.t - 1 || r.b > m.st.b + 1) fail(tag, mode + ': ' + n + ' outside the stage'); };
    ['panel', 'tut', 'start', 'hint', 'hintGo', 'hintX'].forEach((n) => inside(n, m[n]));
    for (const n of ['tut', 'start', 'hintGo', 'hintX']) if (m[n] && Math.min(m[n].w, m[n].h) < 44) fail(tag, mode + ': ' + n + ' only ' + Math.round(Math.min(m[n].w, m[n].h)) + ' px');
    for (const n of ['tut', 'hint', 'hintGo', 'hintX', 'start']) {
      const v = m.seen[n]; if (!v) continue;          // a missing element was reported above
      if (v.display === 'none') fail(tag, mode + ': ' + n + ' has display:none');
      if (v.visibility !== 'visible') fail(tag, mode + ': ' + n + ' is ' + v.visibility);
      if (!(v.opacity >= 0.9)) fail(tag, mode + ': ' + n + ' is faded out (opacity ' + v.opacity.toFixed(2) + '), a tap would still land on it');
      if (!v.onTop) fail(tag, mode + ': ' + n + ' is covered at its centre by something else');
    }
    if (m.hintPx != null && m.hintPx < 12) fail(tag, mode + ': the first-visit hint text is only ' + (Math.round(m.hintPx * 10) / 10) + ' px on the screen');
    const ov = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
    if (m.tut && m.start && ov(m.tut, m.start) > 0) fail(tag, mode + ': the tutorial button overlaps 开始');
    if (m.hint && m.start && ov(m.hint, m.start) > 0) fail(tag, mode + ': the hint covers 开始');
    if (m.tut && m.start && !(m.tut.r <= m.start.l + 1 || m.tut.l >= m.start.r - 1)) fail(tag, mode + ': the tutorial button is not beside 开始');
  }
  await press(pg, phone, '[data-mode=qidong]');
}

// Walk every lesson of one layer (1 or 2) from the course list. TUT.lessons holds both layers in one row; data-i is the place in that row.
// Layer 1: finishing the last lesson leads to the "all done" page; any other lesson (and every layer-2 lesson) leads back to the list.
async function walk(pg, tag, phone, name, w, h, layer) {
  layer = layer || 1;
  const sfx = name + '-' + w + 'x' + h + (layer > 1 ? '-layer2' : '');
  const meta = await pg.evaluate('TUT.lessons.map((l)=>({id:l.id,layer:l.layer||1}))');
  const mine = meta.map((m, i) => Object.assign({ i: i }, m)).filter((m) => m.layer === layer);
  COV = { ti: 0, pao: 0, press: 0, wrong: 0 }; const EXP = { ti: 0, pao: 0, press: 0, wrong: 0 };
  if (!mine.length) fail(tag, 'no lessons in layer ' + layer);
  await check(pg, tag, 'list', sfx + '-tutorial-list');
  await checkList(pg, tag, 'list (layer ' + layer + ')');
  for (const [k, m] of mine.entries()) {
    const li = m.i;
    await press(pg, phone, '[data-tact=lesson][data-i="' + li + '"]');
    const note = await pg.evaluate('TUT.lessons[' + li + '].note||null');
    const steps = await pg.evaluate('TUT.lessons[' + li + '].steps.map(s=>({research:(s.scene||[]).filter(x=>x.research).map(x=>x.research)[0]||null,type:s.type,target:(s.scene||[]).filter(x=>x.fan&&x.target).map(x=>x.target)[0]||null,confirm:!!s.confirm,answer:s.answer||null,btns:(s.scene||[]).filter(x=>x.pick).map(x=>x.pick.map(o=>o[0]))[0]||null,guide:!!s.guide,wrong:Object.keys(s.wrong||{}),wrongText:s.wrong||{},melds:[].concat(...(s.scene||[]).map(x=>x.table?x.table:x.flow?x.flow.filter(i=>i.meld).map(i=>i.meld):[]))}))');
    for (let si = 0; si < steps.length; si++) {
      const s = steps[si], where = 'L' + (li + 1) + 'S' + (si + 1) + ' ' + s.type;
      s.melds.forEach((mm) => { if (mm.kind === 'ti' || mm.kind === 'pao') EXP[mm.kind]++; });
      if (s.type === 'press') { EXP.press++; EXP.wrong += (s.btns || ['chi', 'peng', 'pass', 'hu']).length - 1; }
      const st0 = await stateOf(pg);
      if (st0.li !== li || st0.si !== si) fail(tag, where + ': expected to be here, state is ' + JSON.stringify(st0));
      await check(pg, tag, where, (s.type === 'tap' || s.type === 'press' || si === 0 || s.research) ? sfx + '-L' + (li + 1) + 'S' + (si + 1) : null);
      if (s.melds.length) await meldChecks(pg, tag, where, s.melds);
      await pageCheck(pg, tag, where, note, s.research, si === steps.length - 1);
      const nextDisabled = () => pg.evaluate('document.querySelector("[data-tact=next]").disabled');
      if (s.type === 'tap') {
        if (!(await nextDisabled())) fail(tag, where + ': 下一步 is enabled before the exercise is done');
        const wrongTile = await pg.evaluate('[...document.querySelectorAll(".fan button")].map(b=>+b.dataset.t).find(t=>t!==' + tid(s.target) + ')');
        if (wrongTile != null) {
          await tapTile(pg, phone, wrongTile);
          const a = await stateOf(pg);
          if (a.solved || a.wrong !== 1) fail(tag, where + ': a wrong tile was accepted: ' + JSON.stringify(a));
          if (!(await pg.evaluate('!!document.querySelector(".tfb.bad") && document.querySelector(".tfb.bad").textContent.length>4'))) fail(tag, where + ': no hint after a wrong tap');
          if (!(await nextDisabled())) fail(tag, where + ': 下一步 enabled after a wrong tap');
          await check(pg, tag, where + ' after a wrong tap', null);
          const wt2 = await pg.evaluate('[...document.querySelectorAll(".fan button")].map(b=>+b.dataset.t).filter(t=>t!==' + tid(s.target) + ')[1]');
          if (wt2 != null) { await tapTile(pg, phone, wt2); if (!(await pg.evaluate('!!document.querySelector(".fan .tpulse")'))) fail(tag, where + ': the target is not highlighted after two wrong taps'); }
        }
        await tapTile(pg, phone, tid(s.target));
        if (s.confirm) {
          const a = await stateOf(pg);
          if (a.solved || !a.sel) fail(tag, where + ': selecting the right tile should not finish the step yet: ' + JSON.stringify(a));
          await check(pg, tag, where + ' selected', sfx + '-L' + (li + 1) + 'S' + (si + 1) + '-selected');
          if (phone) await press(pg, phone, '[data-tact=confirm]'); else await tapTile(pg, phone, tid(s.target));
        }
      } else if (s.type === 'press') {
        if (!(await nextDisabled())) fail(tag, where + ': 下一步 is enabled before the exercise is done');
        // 每一个不是答案的按钮都试一遍：各有自己写好的提示，都不能让这一步过关；然后按对的
        const wrongBtns = (s.btns || ['chi', 'peng', 'pass', 'hu']).filter((b) => b !== s.answer);          // the four seals, or the step's own options (a { pick } scene)
        for (const [wi, wrongBtn] of wrongBtns.entries()) {
          await press(pg, phone, '[data-tact=press][data-v=' + wrongBtn + ']');
          const a = await stateOf(pg), hint = await pg.evaluate('(()=>{const e=document.querySelector(".tfb.bad");return e?e.textContent:null})()'), wantHint = s.wrongText[wrongBtn];
          if (a.solved) fail(tag, where + ': the wrong button ' + wrongBtn + ' was accepted');
          if (a.wrong !== wi + 1) fail(tag, where + ': after the wrong button ' + wrongBtn + ' the wrong count is ' + a.wrong + ', want ' + (wi + 1));
          if (!hint) fail(tag, where + ': no hint after the wrong button ' + wrongBtn);
          else if (!wantHint || (!/[{}]/.test(wantHint) && hint.indexOf(wantHint) < 0)) fail(tag, where + ': after the wrong button ' + wrongBtn + ' the hint is ' + JSON.stringify(hint) + ', not the one written for it ' + JSON.stringify(wantHint));
          if (!(await nextDisabled())) fail(tag, where + ': 下一步 is enabled after the wrong button ' + wrongBtn);
          await check(pg, tag, where + ' after the wrong button ' + wrongBtn, null);
        }
        COV.press++; COV.wrong += wrongBtns.length;
        await press(pg, phone, '[data-tact=press][data-v=' + s.answer + ']');
      }
      if (s.type === 'tap' || s.type === 'press') {
        const a = await stateOf(pg);
        if (!a.solved) fail(tag, where + ': not solved after the right answer: ' + JSON.stringify(a));
        if (await nextDisabled()) fail(tag, where + ': 下一步 still disabled after the right answer');
        await check(pg, tag, where + ' solved', null);
        // leave the finished step and come back: it must look the same as right after solving it (not a grey 先点一张牌)
        const done0 = await pg.evaluate(FINISHED);
        await press(pg, phone, '[data-tact=prev]'); await press(pg, phone, '[data-tact=next]');
        const done1 = await pg.evaluate(FINISHED);
        if (done1 !== done0) fail(tag, where + ': back on a finished step it shows ' + done1 + ', right after solving it showed ' + done0);
        if (await pg.evaluate('(()=>{const b=document.querySelector(".tplay");return !!b&&b.textContent==="先点一张牌"})()')) fail(tag, where + ': back on a finished step the button still says 先点一张牌');
        if (await nextDisabled()) fail(tag, where + ': back on a finished step 下一步 is disabled');
      }
      await press(pg, phone, '[data-tact=next]');
    }
    const a = await stateOf(pg), lastOfLayer1 = layer === 1 && k === mine.length - 1;
    if (lastOfLayer1) { if (a.screen !== 'done' || !a.finishedAll || !a.done[m.id]) fail(tag, 'the last layer-1 lesson ' + m.id + ' finished but the state is ' + JSON.stringify(a)); }
    else if (a.screen !== 'list' || !a.done[m.id] || a.finishedAll) fail(tag, 'lesson ' + m.id + ' (layer ' + layer + ') finished: want the list with it marked done, the state is ' + JSON.stringify(a));
    if (!lastOfLayer1) await checkList(pg, tag, 'list after ' + m.id);
  }
  // coverage: every four-card 提 and 跑 on the lesson pages was measured (they are the widest rows: no overflow, no overlap), every exercise step was walked and every wrong button of it tried
  eq(tag, 'layer ' + layer + ' coverage: the four-card 提 and 跑 melds measured, the exercise steps walked and the wrong buttons tried are all of them in the lesson data', COV, EXP);
  if (layer === 1 && !(COV.ti > 0 && COV.pao > 0 && COV.press >= 6 && COV.wrong >= 6)) fail(tag, 'layer 1 coverage is too thin to mean anything: ' + JSON.stringify(COV));
}

async function runOne(browser, name, w, h, phone) {
  const tag = name + ' ' + (phone ? w + 'x' + h : 'desktop'), sfx = name + '-' + w + 'x' + h;
  const { ctx, pg } = await newPage(browser, name, w, h, phone, tag);
  if ((await pg.evaluate('U.phone')) !== phone) fail(tag, 'wrong layout for the viewport');
  { const labs = await pg.evaluate("['chi','peng','wei','ti','pao'].map((k)=>KIND[k]).join('')"); if (labs !== '吃碰偎提跑') fail(tag, 'the table\'s labels for 吃 碰 偎 提 跑 read ' + labs); }
  await startPage(pg, tag, phone);
  await pg.screenshot({ path: path.join(OUT, sfx + '-tutorial-start.png') });
  // choose 冷江 and switch 放炮 off, so that we can check they survive leaving the tutorial
  await press(pg, phone, '[data-mode=lengjiang]'); await press(pg, phone, '[data-act=fang]');
  const before = await pg.evaluate('[U.pick,U.fang,U.started]');
  // back / skip / list / exit
  await press(pg, phone, '[data-act=tutorial]');
  let a = await stateOf(pg);
  if (!a.open || a.screen !== 'list') fail(tag, 'the entry button did not open the list: ' + JSON.stringify(a));
  if (!a.hint) fail(tag, 'opening the tutorial should count as having seen the hint');
  await press(pg, phone, '[data-tact=lesson][data-i="0"]');
  if (!(await pg.evaluate('document.querySelector("[data-tact=prev]").disabled'))) fail(tag, '上一步 should be disabled on the first step');
  await press(pg, phone, '[data-tact=next]'); await press(pg, phone, '[data-tact=next]');
  await press(pg, phone, '[data-tact=prev]'); a = await stateOf(pg);
  if (a.si !== 1) fail(tag, '上一步 did not go back one step: ' + JSON.stringify(a));
  await press(pg, phone, '[data-tact=skip]'); a = await stateOf(pg);
  if (a.li !== 1 || a.si !== 0) fail(tag, '跳过本课 did not go to the next lesson: ' + JSON.stringify(a));
  await press(pg, phone, '[data-tact=list]'); a = await stateOf(pg);
  if (a.screen !== 'list' || a.done.tiles) fail(tag, '课程 should lead back to the list, and a skipped lesson is not done: ' + JSON.stringify(a));
  await press(pg, phone, '[data-tact=exit]'); a = await stateOf(pg);
  const after = await pg.evaluate('[U.pick,U.fang,U.started]');
  if (a.open || JSON.stringify(before) !== JSON.stringify(after)) fail(tag, 'leaving the tutorial changed the start page: ' + JSON.stringify(before) + ' -> ' + JSON.stringify(after));
  if (await pg.evaluate('!!document.getElementById("tut")') || await pg.evaluate('document.getElementById("stage").inert')) fail(tag, 'the tutorial layer was not removed');
  if (await pg.evaluate('!!document.querySelector(".thint")')) fail(tag, 'the first-visit hint is still there after opening the tutorial');
  // Esc leaves too
  await press(pg, phone, '[data-act=tutorial]'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(50); a = await stateOf(pg);
  if (a.open) fail(tag, 'Esc did not close the tutorial');
  if ((await pg.evaluate('document.activeElement.dataset.act')) !== 'tutorial') fail(tag, 'focus did not return to the tutorial button');
  if (JSON.stringify(await pg.evaluate('[U.pick,U.fang,U.started]')) !== JSON.stringify(before)) fail(tag, 'Esc changed the start page');
  // all layer-1 lessons, then the "all done" page (it is about layer 1 only)
  await press(pg, phone, '[data-act=tutorial]');
  await walk(pg, tag, phone, name, w, h, 1);
  a = await stateOf(pg);
  if (a.screen !== 'done' || !a.finishedAll) fail(tag, 'after the last layer-1 lesson the state is ' + JSON.stringify(a));
  { const head = await pg.evaluate('(()=>{const h=document.querySelector(".tdone h2");return h?h.textContent:null})()'), n1 = await pg.evaluate('TUT.lessons.filter((l)=>(l.layer||1)===1).length');
    eq(tag, 'the "all done" page counts the layer-1 lessons: six of them, and the heading says so', [n1, head], [6, '六课都学完了']); }
  await pg.screenshot({ path: path.join(OUT, sfx + '-tutorial-done.png') });
  await press(pg, phone, '[data-tact=finish]');
  a = await stateOf(pg);
  if (a.open || !a.pulse || !(await pg.evaluate('document.querySelector("[data-act=start]").classList.contains("tpulse2")'))) fail(tag, 'finishing everything should highlight 开始: ' + JSON.stringify(a));
  if (JSON.stringify(await pg.evaluate('[U.pick,U.fang,U.started]')) !== JSON.stringify(before)) fail(tag, 'finishing changed the start page');
  // layer 2: no gate; every lesson is walked from the list, finishing one leads back to the list (never to the "all done" page)
  await press(pg, phone, '[data-act=tutorial]');
  await walk(pg, tag, phone, name, w, h, 2);
  await press(pg, phone, '[data-tact=exit]'); a = await stateOf(pg);
  if (a.open || a.finishedAll || JSON.stringify(await pg.evaluate('[U.pick,U.fang,U.started]')) !== JSON.stringify(before)) fail(tag, 'leaving after layer 2 changed the start page, or counted as finishing everything again: ' + JSON.stringify(a));
  // progress and the hint survive a reload
  await pg.reload(); await pg.waitForTimeout(300);
  const persisted = await pg.evaluate('({done:TUT.state().done,ids:TUT.lessons.map((l)=>l.id),hint:TUT.state().hint,hintShown:!!document.querySelector(".thint"),label:document.querySelector("[data-act=tutorial]").textContent})');
  if (persisted.ids.some((id) => !persisted.done[id]) || !persisted.hint || persisted.hintShown) fail(tag, 'progress was not kept across a reload: ' + JSON.stringify(persisted));
  // the game still starts, and the tutorial button is gone from the table
  await press(pg, phone, '[data-act=start]');
  if (await pg.evaluate('!!document.querySelector("[data-act=tutorial]")') || !(await pg.evaluate('U.started'))) fail(tag, 'starting a game after the tutorial did not work');
  console.log(tag, 'ok' + minsOf(tag));
  await ctx.close();
}

// First visit: the hint can be closed, and "去看看" opens the tutorial. localStorage unavailable: nothing breaks.
async function hintFlows(browser, name) {
  const tag = name + ' hint', { ctx, pg } = await newPage(browser, name, 390, 700, true, tag);
  if (!(await pg.evaluate('!!document.querySelector(".thint")'))) fail(tag, 'no first-visit hint');
  // decorate() run again on the same page (it is called once per draw of the start page) must not add a second button or hint
  const again = await pg.evaluate('(()=>{const st=document.getElementById("stage");TUT.decorate(st);TUT.decorate(st);TUT.decorate(st);return [st.querySelectorAll("[data-act=tutorial]").length,st.querySelectorAll(".thint").length,st.querySelectorAll("[data-act=tut-go]").length]})()');
  if (JSON.stringify(again) !== '[1,1,1]') fail(tag, 'decorate() called again on the same page gives [entry buttons, hints, 去看看 buttons] = ' + JSON.stringify(again) + ', want [1,1,1]');
  await pg.tap('[data-act=tut-x]'); await pg.waitForTimeout(80);
  if (await pg.evaluate('!!document.querySelector(".thint")')) fail(tag, 'the hint did not close');
  await pg.evaluate('document.querySelector("[data-act=start]")'); // still there
  if (!(await pg.evaluate('!!document.querySelector("[data-act=start]")'))) fail(tag, '开始 went missing');
  await pg.reload(); await pg.waitForTimeout(300);
  if (await pg.evaluate('!!document.querySelector(".thint")')) fail(tag, 'a closed hint came back after a reload');
  await ctx.close();
  const c2 = await newPage(browser, name, 390, 700, true, tag + ' (go)');
  await c2.pg.tap('[data-act=tut-go]'); await c2.pg.waitForTimeout(80);
  if (!(await c2.pg.evaluate('TUT.state().open'))) fail(tag, '去看看 did not open the tutorial');
  await c2.ctx.close();
  // pressing 开始 counts as having seen the hint: it does not come back on the next visit
  const c4 = await newPage(browser, name, 390, 700, true, tag + ' (start)');
  if (!(await c4.pg.evaluate('!!document.querySelector(".thint")'))) fail(tag, 'no first-visit hint (start case)');
  await c4.pg.tap('[data-act=start]'); await c4.pg.waitForTimeout(150);
  if (!(await c4.pg.evaluate('U.started'))) fail(tag, '开始 did not start a game');
  await c4.pg.reload(); await c4.pg.waitForTimeout(300);
  if (await c4.pg.evaluate('!!document.querySelector(".thint")')) fail(tag, 'the hint came back after a reload, although 开始 had been pressed');
  await c4.ctx.close();
  // storage that throws
  const ctx3 = await browser.newContext({ viewport: { width: 390, height: 700 }, isMobile: true, hasTouch: true });
  await ctx3.addInitScript(() => { const bad = () => { throw new Error('storage disabled'); }; Object.defineProperty(window, 'localStorage', { get: bad }); });
  const p3 = await ctx3.newPage(); p3.on('pageerror', (e) => fail(tag + ' (no storage)', 'page error: ' + e.message));
  await p3.goto(URL); await p3.waitForTimeout(300);
  if (!(await p3.evaluate('!!document.querySelector(".thint")'))) fail(tag + ' (no storage)', 'the hint should show when storage is unavailable');
  await p3.tap('[data-act=tutorial]'); await p3.waitForTimeout(80);
  await p3.tap('[data-tact=exit]'); await p3.waitForTimeout(80);
  if (await p3.evaluate('TUT.state().open') || (await p3.evaluate('!!document.querySelector(".thint")'))) fail(tag + ' (no storage)', 'tutorial/hint state wrong without storage');
  await ctx3.close();
}

// Resizing the window with a lesson open: the layer switches between the phone and the desktop layout, keeps its place
// and its focus, stays alone on the page, and the page behind stays shut (inert) until the layer is left.
async function resize(browser, name) {
  const tag = name + ' resize', { ctx, pg } = await newPage(browser, name, 390, 700, true, tag);
  await pg.tap('[data-act=tutorial]'); await pg.waitForTimeout(60);
  await pg.tap('[data-tact=lesson][data-i="0"]'); await pg.waitForTimeout(60);
  for (let i = 0; i < 2; i++) { await pg.tap('[data-tact=next]'); await pg.waitForTimeout(60); }
  const look = () => pg.evaluate('({n:document.querySelectorAll("#tut").length,ph:document.getElementById("tut").classList.contains("ph"),inert:document.getElementById("stage").inert,li:TUT.state().li,si:TUT.state().si,focusIn:document.getElementById("tut").contains(document.activeElement)})');
  for (const [w, h, ph] of [[1280, 800, false], [360, 640, true], [430, 932, true], [390, 700, true]]) {
    await pg.setViewportSize({ width: w, height: h }); await pg.waitForTimeout(400);
    const a = await look();
    if (a.n !== 1 || a.ph !== ph || !a.inert || a.li !== 0 || a.si !== 2 || !a.focusIn) fail(tag, 'after resizing to ' + w + 'x' + h + ': ' + JSON.stringify(a));
    await check(pg, tag, 'after resizing to ' + w + 'x' + h, null);
  }
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(60);
  if (await pg.evaluate('TUT.state().open || document.getElementById("stage").inert || !document.querySelector("[data-act=start]")')) fail(tag, 'could not leave the tutorial after resizing');
  console.log(tag, 'ok');
  await ctx.close();
}

// Keyboard only, desktop: every step can be done and focus never leaves the tutorial.
async function keyboard(browser, name) {
  const tag = name + ' keyboard', { ctx, pg } = await newPage(browser, name, 1280, 800, false, tag);
  const inTut = () => pg.evaluate('(()=>{const a=document.activeElement,t=document.getElementById("tut");return !!(t&&a&&t.contains(a))})()');
  await pg.focus('[data-act=tutorial]'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(60);
  if (!(await inTut())) fail(tag, 'focus did not move into the tutorial');
  const nL = await pg.evaluate('TUT.lessons.length');
  for (let li = 0; li < nL; li++) {
    await pg.focus('[data-tact=lesson][data-i="' + li + '"]'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(40);
    const steps = await pg.evaluate('TUT.lessons[' + li + '].steps.map(s=>({type:s.type,target:(s.scene||[]).filter(x=>x.fan&&x.target).map(x=>x.target)[0]||null,confirm:!!s.confirm,answer:s.answer||null}))');
    for (let si = 0; si < steps.length; si++) {
      const s = steps[si];
      if (!(await inTut())) fail(tag, 'focus lost before L' + (li + 1) + 'S' + (si + 1));
      if (s.type === 'tap') {
        await pg.focus('.fan button[data-t="' + tid(s.target) + '"]'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(40);
        if (s.confirm) { if (!(await inTut())) fail(tag, 'focus lost after selecting a tile'); await pg.focus('.fan button[data-t="' + tid(s.target) + '"]'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(40); }
      } else if (s.type === 'press') { await pg.focus('[data-tact=press][data-v=' + s.answer + ']'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(40); }
      if (s.type === 'tap' || s.type === 'press') {
        if (!(await pg.evaluate('TUT.state().solved'))) fail(tag, 'L' + (li + 1) + 'S' + (si + 1) + ' not solved with the keyboard');
        if ((await pg.evaluate('document.activeElement.dataset.tact')) !== 'next') fail(tag, 'after solving, focus should be on 下一步');
      }
      await pg.focus('[data-tact=next]'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(40);
    }
    if ((await pg.evaluate('TUT.state().screen')) === 'done') {          // the last layer-1 lesson ends on the "all done" page: back to the list to go on with layer 2
      await pg.focus('[data-tact=list]'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(40);
    }
  }
  if ((await pg.evaluate('TUT.state().screen')) !== 'list' || (await pg.evaluate('TUT.lessons.some((l)=>!TUT.state().done[l.id])'))) fail(tag, 'the keyboard walk did not reach the end: ' + JSON.stringify(await pg.evaluate('TUT.state()')));
  // Tab stays inside the layer
  for (let i = 0; i < 6; i++) { await pg.keyboard.press('Tab'); if (!(await inTut())) { fail(tag, 'Tab left the tutorial'); break; } }
  await pg.keyboard.press('Shift+Tab'); if (!(await inTut())) fail(tag, 'Shift+Tab left the tutorial');
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(60);
  if (await pg.evaluate('TUT.state().open')) fail(tag, 'Esc did not leave');
  console.log(tag, 'ok');
  await ctx.close();
}

// ---- Layer 2: saved progress, doing a layer-2 lesson first, a third rule set in MODES ----
const SAVE_KEY = 'hnzp.tutorial.v1';
const OLD_L1 = ['tiles', 'goal', 'round'];          // the layer-1 lessons that existed when PR-A wrote its save format; a save with only these is a finished player who has not seen the later lessons
async function openSaved(browser, name, w, h, phone, tag, raw) {          // a fresh page whose saved progress is `raw` (null: nothing saved)
  const { ctx, pg } = await newPage(browser, name, w, h, phone, tag);
  await pg.evaluate(([k, v]) => { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); }, [SAVE_KEY, raw]);
  await pg.reload(); await pg.waitForTimeout(400);
  return { ctx, pg };
}
async function clickThrough(pg, phone, li) {          // open lesson li from the list and press 下一步 / 完成本课 to the end (layer-2 lessons have no exercise)
  await press(pg, phone, '[data-tact=lesson][data-i="' + li + '"]');
  const n = await pg.evaluate('TUT.lessons[' + li + '].steps.length');
  for (let i = 0; i < n; i++) await press(pg, phone, '[data-tact=next]');
}
const rowMarks = (pg) => pg.evaluate('[...document.querySelectorAll(".tlesson")].map((e)=>e.classList.contains("done"))');
async function savedFlows(browser, name, w, h, phone) {
  const tag = name + ' saved ' + (phone ? w + 'x' + h : 'desktop');
  // (1) the format PR-A wrote: only the three layer-1 ids that existed then. Those three stay done; a layer-1 lesson added since (lesson 4) and all of layer 2 are not done;
  //     a layer-2 lesson finished from here goes back to the list (never the "all done" page: layer 1 is not complete)
  { const { ctx, pg } = await openSaved(browser, name, w, h, phone, tag, '{"done":{"tiles":true,"goal":true,"round":true},"hint":true}');
    await press(pg, phone, '[data-act=tutorial]');
    const layers = await pg.evaluate('TUT.lessons.map((l)=>l.layer||1)'), ids = await pg.evaluate('TUT.lessons.map((l)=>l.id)'), first2 = layers.indexOf(2);
    const oldDone = (i) => layers[i] === 1 && OLD_L1.indexOf(ids[i]) >= 0;
    eq(tag, 'old save: the three old layer-1 rows are done, the lessons added since and layer 2 are not', await rowMarks(pg), layers.map((x, i) => oldDone(i)));
    await clickThrough(pg, phone, first2);
    let a = await stateOf(pg);
    if (a.screen !== 'list' || a.finishedAll || !a.done.tiles || !a.done.goal || !a.done.round || !a.done[await pg.evaluate('TUT.lessons[' + first2 + '].id')]) fail(tag, 'old save: finishing a layer-2 lesson should lead back to the list with the old marks kept: ' + JSON.stringify(a));
    await check(pg, tag, 'list after a layer-2 lesson, old save', null); await checkList(pg, tag, 'list after a layer-2 lesson, old save');
    await press(pg, phone, '[data-tact=exit]'); a = await stateOf(pg);
    if (a.pulse) fail(tag, 'old save: leaving after a layer-2 lesson pulsed 开始, which is for finishing layer 1 only');
    const saved = JSON.parse(await pg.evaluate((k) => localStorage.getItem(k), SAVE_KEY));
    eq(tag, 'old save: what is written back (the old ids and the new one, hint kept)', [Object.keys(saved.done).sort(), saved.hint], [['goal', 'modes', 'round', 'tiles'], true]);
    await pg.reload(); await pg.waitForTimeout(400); await press(pg, phone, '[data-act=tutorial]');
    eq(tag, 'old save, after a reload: the marks', await rowMarks(pg), layers.map((x, i) => oldDone(i) || i === first2));
    await ctx.close(); }
  // (2) nothing saved: a layer-2 lesson can be done first; layer 1 is not marked done by it
  { const { ctx, pg } = await openSaved(browser, name, w, h, phone, tag, null);
    await press(pg, phone, '[data-act=tutorial]');
    const layers = await pg.evaluate('TUT.lessons.map((l)=>l.layer||1)'), first2 = layers.indexOf(2);
    await clickThrough(pg, phone, first2);
    const a = await stateOf(pg);
    eq(tag, 'layer 2 first: back on the list, only that lesson is done, no "all done" page', [a.screen, Object.keys(a.done), a.finishedAll], ['list', ['modes'], false]);
    eq(tag, 'layer 2 first: the marks', await rowMarks(pg), layers.map((x, i) => i === first2));
    await ctx.close(); }
}
async function garbageSaves(browser, name) {          // whatever is in localStorage, the tutorial opens and nothing is done
  for (const raw of ['not json', '[]', 'null', '{"done":[1,2],"hint":1}', '{"done":"tiles"}', '{"done":{"tiles":0,"goal":null,"x":false}}', '{"done":{"tiles":"yes"}}']) {
    const tag = name + ' garbage save ' + raw.slice(0, 24), { ctx, pg } = await openSaved(browser, name, 1280, 800, false, tag, raw);
    await press(pg, false, '[data-act=tutorial]');
    const a = await stateOf(pg), want = raw === '{"done":{"tiles":"yes"}}' ? ['tiles'] : [];
    eq(tag, 'which lessons are done', Object.keys(a.done).sort(), want);
    await checkList(pg, tag, 'list');
    await ctx.close();
  }
}
async function thirdMode(browser, name, w, h, phone) {          // MODES gets a third rule set: lesson 1 grows a card, and still fits
  const tag = name + ' third rule set ' + (phone ? w + 'x' + h : 'desktop'), { ctx, pg } = await newPage(browser, name, w, h, phone, tag);
  await pg.evaluate("MODES.zzmode={id:'zzmode',name:'测试玩法',n:5,deal:9,minHu:2,huDiscard:false,xing:true,mingPao:false}");
  await press(pg, phone, '[data-act=tutorial]');
  const li = await pg.evaluate('TUT.lessons.findIndex((l)=>l.id==="modes")'), n = await pg.evaluate('TUT.lessons[' + li + '].steps.length');
  await press(pg, phone, '[data-tact=lesson][data-i="' + li + '"]');
  for (let si = 0; si < n; si++) {
    const what = 'lesson 1 step ' + (si + 1) + ' with three rule sets';
    await check(pg, tag, what, si === 1 ? name + '-' + w + 'x' + h + '-tutorial-three-modes' : null);
    const got = await pg.evaluate('[...document.querySelectorAll(".tmc h3")].map((e)=>e.textContent)'), has = await pg.evaluate('(TUT.lessons[' + li + '].steps[' + si + '].scene||[]).some((x)=>x.modes)');
    eq(tag, what + ': one card per rule set', got, has ? await pg.evaluate('Object.keys(MODES).map((k)=>MODES[k].name)') : []);
    await press(pg, phone, '[data-tact=next]');
  }
  await ctx.close();
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const name of (process.env.BROWSERS || 'chromium').split(',')) {
    const browser = await pw[name].launch();
    for (const [w, h] of PHONES) await runOne(browser, name, w, h, true);
    await runOne(browser, name, 1280, 800, false);
    await hintFlows(browser, name);
    await resize(browser, name);
    await keyboard(browser, name);
    await savedFlows(browser, name, 360, 640, true); await savedFlows(browser, name, 1280, 800, false); await garbageSaves(browser, name);
    for (const [w, h] of [[360, 640], [375, 620]]) await thirdMode(browser, name, w, h, true);
    await thirdMode(browser, name, 1280, 800, false);
    await browser.close();
  }
  if (fails.length) { console.log('\n' + fails.length + ' failure(s):\n' + fails.join('\n')); process.exit(1); }
  console.log('\nall tutorial browser checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
