// Browser tests: plays the game in real browser engines and checks the layout.
// Usage: node test/ui.js            (Chromium only)
//        BROWSERS=chromium,webkit node test/ui.js
//        DEEP_ONLY=1 DEEP_HANDS=300 node test/ui.js     (only the deep stack gates, with more random hands than the default 60)
//        HUANG_ONLY=1 node test/ui.js                   (only the 黄牌 sentence check)
//        START_ONLY=1 node test/ui.js                   (only the start page: the 放炮 / 放炮必胡 / 打明跑 switches)
// Screenshots are written to test-output/. Exits 1 on any failure.
const pw = require('playwright');
const path = require('path'), fs = require('fs');
const URL = 'file://' + path.resolve(process.env.SITE_DIR || path.join(__dirname, '..'), 'index.html');
const OUT = path.resolve(__dirname, '..', 'test-output');
const PHONES = [[390, 700], [375, 620], [360, 640], [414, 760], [430, 932]];
// the three-player rule set (20-21 cards in hand) is played at the tightest and the roomiest of these
const PHONES_3P = [[375, 620], [390, 700], [430, 932]];
const MODES_3P = ['lengjiang'];
const ROUNDS = 2;
const fails = [];
const fail = (where, what) => { fails.push(where + ': ' + what); console.log('  FAIL', where, what); };

// ---- deep stacks (4 cards, the most a stack has). stacks.js lets a loose card join a stack up to 4 cards, so a hand has stacks that reach down toward the bottom
// bar (on a phone a 4-card stack is lifted, more toward the ends of the fan: stackGeo in ui.js). Checks on every rule set, every phone size and the desktop:
//  - real random hands from a fixed seed (the dealer is written out here, so the hands never change): every enabled hand card keeps DEEP_MIN px² that a finger
//    can hit and none is fully covered, and no stack on the page has more than 4 cards. Hands are deal and deal + 1 cards, the dealer's one more: 14/15 four
//    players, 20/21 冷江. The area is counted with elementFromPoint on a grid that starts at whole pixels (so it does not depend on where the engine puts a
//    card's box to a fraction of a pixel): 4 px apart, and for the cards that come out under DEEP_REFINE the smaller of two 2 px grids, started one pixel apart
//    (one grid alone moves by up to 50 px² with where it starts).
//  - the cards of a stack stay at least DEEP_STEP apart along the stack, so no card's head character (it reaches 40.5 px down) is covered by the next one;
//    a card that is lifted by being selected is left out. The desktop keeps 42 and stackGeo answers [42, 0] there.
//  - on the full table (20 discards and 5 melds a seat), on a phone, the head character of every card of a 4-card stack, taken as the box 7..41 x 13..40.5 stage px
//    of the card, is hit-tested on a grid: at most DEEP_COVER percent of it may lie under the bottom bar (or off the screen), under a tile or label of the table,
//    or under the next card of its own stack. Cards of the neighbouring columns are not counted: the fan overlaps them everywhere, as it always did.
//  - the STRESS table with a 4-card stack in the middle (a 4-card stack beside it), at the far left and at the far right of the fan: nothing of the table may
//    overlap it or reach below the top of the fan, and no card of it is painted over a discard or meld tile. Three players have 7 more cards.
const ENGINE_MODES = require('../engine.js').MODES, { stacksOf } = require('../stacks.js'), CARD_NAMES = '一二三四五六七八九十壹贰叁肆伍陆柒捌玖拾';
const DEEP_HANDS = +process.env.DEEP_HANDS || 60, DEEP_MIN = 600, DEEP_REFINE = 760, DEEP_STEP = 40, DEEP_COVER = 12;   // 60 random hands (about 4 in 10 have a 4-card stack)
function dealHands(seed, sizes, count) {
  const rnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const hands = [];
  while (hands.length < count) {
    const deck = []; for (let t = 0; t < 20; t++) for (let j = 0; j < 4; j++) deck.push(t);
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    const hand = Array(20).fill(0); deck.slice(0, sizes[hands.length % sizes.length]).forEach((t) => hand[t]++);
    if (hand.some((n) => n >= 4)) continue;                  // four of a card is melded before it reaches the hand: deal again
    hands.push(hand);
  }
  return hands;
}
// per hand: smallest hittable area of an enabled card, cards with nothing to hit, the most cards in one stack on the page, the stack sizes left to right, and how
// far apart the cards of a stack are drawn (the smallest and the largest distance between two neighbours of one stack, in stage px along the stack; a card lifted
// by being selected is left out). The grid starts at whole pixels (x, y = 2, 6, 10 ... then both 0, 2, 4 ... and 1, 3, 5 ... for the fine pass), whatever
// fraction of a pixel the engine gives a card's box.
const TAPS = (hands) => `(()=>{const out=[];const hit=(e,x,y)=>{if(y>innerHeight-1||x<0||x>innerWidth-1||y<0)return 0;const h=document.elementFromPoint(x,y);return h&&(h===e||e.contains(h))?1:0};
const area=(e,s,o)=>{const r=e.getBoundingClientRect();let n=0;for(let x=Math.ceil(r.left/s)*s+o;x<r.right;x+=s)for(let y=Math.ceil(r.top/s)*s+o;y<r.bottom;y+=s)n+=hit(e,x,y);return n*s*s};
for(const hand of ${JSON.stringify(hands)}){const me=G.players[0];me.hand=hand.slice();U.sel=null;U.pending={type:'discard',opts:[0],resolve(){}};render();
let min=1e9,hidden=0;for(const e of document.querySelectorAll('.fan button:not([disabled])')){let a=area(e,4,2);if(a<${DEEP_REFINE})a=Math.min(area(e,2,0),area(e,2,1));if(!a)hidden++;min=Math.min(min,a)}
const by={};for(const e of document.querySelectorAll('.fan button')){(by[e.dataset.g]=by[e.dataset.g]||[]).push(e)}let smin=1e9,smax=0,maxg=0;
for(const g of Object.values(by)){maxg=Math.max(maxg,g.length);g.sort((p,q)=>p.dataset.k-q.dataset.k);for(let i=1;i<g.length;i++){if(g[i].classList.contains('hl')||g[i-1].classList.contains('hl'))continue;const a=g[i-1].getBoundingClientRect(),b=g[i].getBoundingClientRect();const d=Math.hypot((a.left+a.right-b.left-b.right)/2,(a.top+a.bottom-b.top-b.bottom)/2)/U.k;smin=Math.min(smin,d);smax=Math.max(smax,d)}}
out.push({min,hidden,smin,smax,maxg,stacks:stacksOf(me.hand).map((g)=>g.length).join('')})}return out})()`;
// the head character of each card of a 4-card stack, taken as the box 7..41 x 13..40.5 (card-local stage px): percent of it (9 x 9 points, hit-tested) under the
// bottom bar (the bar itself, the score chip and the buttons on it) or off the screen, and under a tile or label of the table; and percent of its height (13..40.5) under the next card of the stack, from where the
// browser puts that card's top edge (a hit test cannot tell a pixel: the next card answers about a pixel above its edge). The worst card of all the hands. A
// card's local points are placed on the page by zero-size probes inside it, so the browser does the rotation.
const GLYPH = (hands) => `(()=>{const st=document.getElementById('stage'),barsNow=()=>[...st.children].filter((e)=>/z-index:[56](;|$)/.test((e.getAttribute('style')||'').replace(/\\s/g,'')));
const worst={bar:0,table:0,next:0,cards:0,maxg:0};
const at=(e)=>{const mk=(u,v)=>{const p=document.createElement('i');p.style.cssText='position:absolute;display:block;width:0;height:0;left:'+u+'px;top:'+v+'px';e.appendChild(p);const r=p.getBoundingClientRect();p.remove();return [r.left,r.top]};const o=mk(0,0),a=mk(48,0),b=mk(0,200);return (u,v)=>[o[0]+(a[0]-o[0])*u/48+(b[0]-o[0])*v/200,o[1]+(a[1]-o[1])*u/48+(b[1]-o[1])*v/200]};
for(const hand of ${JSON.stringify(hands)}){const me=G.players[0];me.hand=hand.slice();U.sel=null;U.pending={type:'discard',opts:[0],resolve(){}};render();const bars=barsNow();
const by={};for(const e of document.querySelectorAll('.fan button'))(by[e.dataset.g]=by[e.dataset.g]||[]).push(e);
for(const g of Object.values(by)){worst.maxg=Math.max(worst.maxg,g.length);if(g.length!==4)continue;for(const e of g){const P=at(e),k=+e.dataset.k;let n=0,cb=0,ct=0,cn=0;
if(k<3){const nx=g.find((x)=>+x.dataset.k===k+1),o=P(0,0),d=P(0,200),m=at(nx)(0,0),bx=(d[0]-o[0])/200,by2=(d[1]-o[1])/200,vN=((m[0]-o[0])*bx+(m[1]-o[1])*by2)/(bx*bx+by2*by2);cn=100*Math.max(0,40.5-vN)/27.7}
for(let u=7;u<=41;u+=4)for(const v of [13,16.5,20,23.5,27,30.5,34,37.5,40]){n++;const [x,y]=P(u,v);if(y>innerHeight-1||x<0||x>innerWidth-1||y<0){cb++;continue}const h=document.elementFromPoint(x,y);if(!h||h===e||e.contains(h))continue;
if(bars.some((b)=>b.contains(h)))cb++;else if(!h.closest('.fan button')&&st.contains(h)&&h!==st)ct++}
worst.bar=Math.max(worst.bar,100*cb/n);worst.table=Math.max(worst.table,100*ct/n);worst.next=Math.max(worst.next,cn);worst.cards++}}}
return worst})()`;
// area (px²) of the table's small tiles and meld labels that a hand card is painted over, on a 3 px grid
const TOUCH = `(()=>{let n=0;for(const e of document.querySelectorAll('#stage .t, #stage .lab2')){const r=e.getBoundingClientRect();for(let x=r.left+1.5;x<r.right;x+=3)for(let y=r.top+1.5;y<r.bottom;y+=3)if(document.elementsFromPoint(x,y).some((o)=>o.matches('.fan button')))n++}return n*9})()`;
// the cards of the STRESS hands are named as in CARD_NAMES: [where, hand by number of players, the stack sizes the hand must have]. In the middle: 4 cards, with another
// 4-card stack beside it; at the far left and at the far right of the fan: a 4-card stack, with at least 6 (8 with three players) columns
const DEEP_EDGES = [
  ['in the middle', { 4: '一三七七八八九九十叁叁伍伍捌', 3: '一二三四四六八九十十壹贰肆肆伍伍陆柒捌玖拾' }, (l) => l.length % 2 === 1 && l[(l.length - 1) / 2] === 4 && (l[(l.length - 1) / 2 - 1] === 4 || l[(l.length + 1) / 2] === 4)],
  ['at the far left', { 4: '一一二三六六十肆伍柒柒捌玖玖', 3: '二二三三四四五五七八壹叁叁叁伍伍柒捌捌拾拾' }, (l) => l[0] === 4 && l.length >= 6],
  ['at the far right', { 4: '一三三六六九十十壹肆伍陆柒玖', 3: '一一二四四五六七八十壹壹壹贰贰陆陆捌玖玖拾' }, (l) => l[l.length - 1] === 4 && l.length >= 6]];
const toHand = (names) => { const h = Array(20).fill(0); for (const c of names) h[CARD_NAMES.indexOf(c)]++; return h; };
async function deepGate(browser, name, w, h, mode) {
  const desk = w === 1280, three = mode.n === 3, sfx = mode.id === 'qidong' ? '' : '-' + mode.id;
  const tag = name + ' ' + (desk ? 'desktop' : w + 'x' + h) + ' deep stacks' + (mode.id === 'qidong' ? '' : ' ' + mode.id);
  const ctx = await browser.newContext(desk ? { viewport: { width: w, height: h } } : { viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(300);
  if ((await pg.evaluate('U.phone')) === desk) fail(tag, desk ? 'phone layout active on a desktop window' : 'portrait layout not active');
  await pg.evaluate(`setSeats(${mode.n});U.started=true;G=new Game(io,{mode:'${mode.id}',huDiscard:true,xingBonus:1})`);
  const hands = dealHands(w * 197 + h * 11 + mode.n, [mode.deal, mode.deal + 1], DEEP_HANDS);
  const res = await pg.evaluate(TAPS(hands));
  const low = res.filter((r) => r.min < DEEP_MIN), hid = res.filter((r) => r.hidden), worst = res.reduce((a, b) => (b.min < a.min ? b : a));
  const with4 = res.filter((r) => r.stacks.indexOf('4') >= 0).length, tall = res.filter((r) => r.maxg > 4 || r.stacks.split('').some((c) => +c > 4));
  const names = (r) => { const hand = hands[res.indexOf(r)], c = []; hand.forEach((n, t) => { for (let i = 0; i < n; i++) c.push(CARD_NAMES[t]); }); return c.join('') + ' (stacks ' + r.stacks.split('').join(' ') + ')'; };
  if (low.length) fail(tag, low.length + ' of ' + res.length + ' hands leave a hand card under ' + DEEP_MIN + ' px² to hit; worst ' + worst.min + ' px²: ' + names(worst));
  if (hid.length) fail(tag, hid.length + ' hand(s) have a card nothing of which can be hit, e.g. ' + names(hid[0]));
  if (tall.length) fail(tag, tall.length + ' hand(s) have a stack of more than 4 cards on the page, e.g. ' + names(tall[0]) + ': ' + tall[0].maxg + ' cards in one stack');
  if (!with4) fail(tag, 'the ' + res.length + ' hands have no 4-card stack: the gate would not test deep stacks');
  // the head character of a card reaches 40.5 px down: the next card of the stack must start at least DEEP_STEP below. The desktop keeps 42, with no lift.
  const smin = Math.min(...res.map((r) => r.smin)), smax = Math.max(...res.map((r) => r.smax));
  if (desk ? Math.abs(smin - 42) > 0.05 || Math.abs(smax - 42) > 0.05 : smin < DEEP_STEP - 0.05) fail(tag, 'cards of a stack are ' + smin.toFixed(2) + ' to ' + smax.toFixed(2) + ' stage px apart, ' + (desk ? 'the desktop table draws them 42 apart' : 'less than ' + DEEP_STEP + ' hides the foot of a head character'));
  const geo = await pg.evaluate('[1,2,3,4].map((n)=>[0,9.5,19,28.5].map((a)=>JSON.stringify(stackGeo(n,a))).join(""))');
  if (desk && geo.some((x) => x !== '[42,0]'.repeat(4))) fail(tag, 'on the desktop stackGeo must answer [42,0] for every stack, it answers ' + geo.join(' / '));
  // the table around the stacks: the stress table, with the hands of DEEP_EDGES in turn
  await pg.evaluate(STRESS);
  const edges = DEEP_EDGES.map(([where, hs, shape]) => [where, toHand(hs[mode.n]), shape]);
  for (const [where, hand, shape] of edges) {
    const l = stacksOf(hand).map((g) => g.length);
    if (!shape(l)) fail(tag, 'the STRESS hand ' + where + ' should have its 4-card stack there; its stacks are ' + l.join(' '));
  }
  const glyph = desk ? null : await pg.evaluate(GLYPH(hands.concat(edges.map((e) => e[1]))));
  if (glyph) {
    for (const [what, label] of [['bar', 'the bottom bar'], ['table', 'a discard, meld or label above it'], ['next', 'the next card of its stack']])
      if (glyph[what] > DEEP_COVER) fail(tag, 'the head character of a card in a 4-card stack is ' + glyph[what].toFixed(0) + '% under ' + label + ' (more than ' + DEEP_COVER + '%)');
    if (glyph.maxg > 4) fail(tag, 'a stack of ' + glyph.maxg + ' cards on the full table');
    if (!glyph.cards) fail(tag, 'no card of a 4-card stack was tested for its head character');
  }
  const touch = [];
  for (const [where, hand] of edges) {
    await pg.evaluate(`(()=>{const me=G.players[0];me.hand=${JSON.stringify(hand)};U.sel=null;render()})()`);
    if (where === 'in the middle') {
      const m = await pg.evaluate(desk ? MEASURE.replace("q('.mt')", "q('.row')") : MEASURE);
      await pg.screenshot({ path: path.join(OUT, name + '-' + (desk ? 'desktop' : w + 'x' + h) + sfx + '-deep.png') });
      const ov = desk ? m.overlaps.filter((x) => x.indexOf('below fan top') < 0) : m.overlaps;   // on the desktop table the player's melds and discards sit beside the fan
      if (ov.length) fail(tag, 'with a 4-card stack in the middle of the fan, overlaps: ' + ov.join(', '));
      if (m.off.length) fail(tag, 'with a 4-card stack in the middle of the fan, outside the stage: ' + m.off.join(', '));
      // selecting a card lifts it by 28 stage px, as before; the cards that are not lifted keep their distance
      var lift = await pg.evaluate(`(()=>{const st=stacksOf(G.players[0].hand),g=(st.length-1)/2,k=st[g].length-1,at=()=>{const r=document.querySelector('.fan button[data-g="'+g+'"][data-k="'+k+'"]').getBoundingClientRect();return [(r.left+r.right)/2,(r.top+r.bottom)/2]};
        U.sel=null;render();const a=at();U.sel={g,k,t:st[g][k]};render();const b=at();U.sel=null;render();return Math.hypot(a[0]-b[0],a[1]-b[1])/U.k})()`);
      if (Math.abs(lift - 28) > 0.2) fail(tag, 'a selected card should rise 28 stage px, it rises ' + lift.toFixed(2));
    } else if (!desk) { const e = await pg.evaluate(MEASURE); if (e.off.length) fail(tag, 'with a 4-card stack ' + where + ', outside the stage: ' + e.off.join(', ')); }
    touch.push([where, await pg.evaluate(TOUCH)]);
  }
  if (!desk) touch.filter(([, a]) => a).forEach(([where, a]) => fail(tag, 'a 4-card stack ' + where + ' of the fan is painted over ' + a + ' px² of the discards or melds above it'));
  const pct = (x) => Math.round(x);
  console.log(tag, JSON.stringify({ hands: res.length, with4, minTapArea: worst.min, below: low.length, hidden: hid.length, maxStack: Math.max(...res.map((r) => r.maxg)), stepMin: +smin.toFixed(2), stepMax: +smax.toFixed(2), lift: +lift.toFixed(2), touch: touch.map((x) => x[1]).join('/'), glyph: glyph ? 'bar ' + pct(glyph.bar) + '% table ' + pct(glyph.table) + '% next ' + glyph.next.toFixed(1) + '% (' + glyph.cards + ' cards)' : '-' }));
  await ctx.close();
}
async function deepGates(browser, name) {
  for (const mode of Object.values(ENGINE_MODES)) {
    for (const [w, h] of PHONES) await deepGate(browser, name, w, h, mode);
    await deepGate(browser, name, 1280, 800, mode);
  }
}

// For every enabled hand card: how much of it can actually be hit, plus one safely tappable point on PICK
// (or on a card from the middle of the hand).
const VIS = (pick) => `(()=>{const bs=[...document.querySelectorAll('.fan button:not([disabled])')];let hidden=0,minArea=1e9;const pts=new Map();
for(const e of bs){const r=e.getBoundingClientRect();let n=0,first=null;for(let x=r.left+2;x<r.right;x+=4)for(let y=r.top+2;y<r.bottom;y+=4){if(y>innerHeight-1||x<0||x>innerWidth-1)continue;const h=document.elementFromPoint(x,y);if(h&&(h===e||e.contains(h))){n++;if(!first)first=[x,y];}}
 if(!n)hidden++;minArea=Math.min(minArea,n*16);pts.set(e,first);}
const target=PICK||bs[Math.floor(bs.length/2)];let best=null;const r=target.getBoundingClientRect();
for(let y=r.top+3;y<r.bottom&&!best;y+=3)for(let x=r.left+3;x<r.right;x+=3){const h=document.elementFromPoint(x,y);if(h&&(h===target||target.contains(h))){const h2=document.elementFromPoint(x+6,y+6);if(h2&&(h2===target||target.contains(h2))){best=[x+3,y+3];break;}}}
return {hidden,minArea,x:best[0],y:best[1],t:+target.dataset.t}})()`.replace('PICK', pick);
// Bounding-box overlaps between layout regions, anything outside the stage, and smallest action button.
const MEASURE = `(()=>{const st=document.getElementById('stage').getBoundingClientRect();const R=(e)=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom}};
const q=(s)=>[...document.querySelectorAll('#stage '+s)].map(R);
const all={disc:q('[role=group]'),melds:q('.mt'),pills:q('.pill'),msg:q('[aria-live]'),seals:q('.seal, .big'),cur:q('.s.hl:not(button)')};
const ov=(a,b)=>Math.max(0,Math.min(a.r,b.r)-Math.max(a.l,b.l))*Math.max(0,Math.min(a.b,b.b)-Math.max(a.t,b.t));
const out=[];const keys=Object.keys(all);
for(let i=0;i<keys.length;i++)for(let j=i;j<keys.length;j++)all[keys[i]].forEach((a,x)=>all[keys[j]].forEach((b,y)=>{if(i===j&&x>=y)return;const o=ov(a,b);if(o>6)out.push(keys[i]+x+'~'+keys[j]+y+':'+Math.round(o))}));
const fanTop=Math.min(...q('.fan .s').map(r=>r.t));['disc','melds','msg','cur'].forEach(k=>all[k].forEach((a,x)=>{if(a.b>fanTop+2)out.push(k+x+' below fan top')}));
const off=[];keys.forEach(k=>all[k].forEach((a,x)=>{if(a.l<st.left-1||a.r>st.right+1||a.t<st.top-1||a.b>st.bottom+1)off.push(k+x)}));
const seal=Math.min(...all.seals.map(r=>Math.min(r.r-r.l,r.b-r.t)));
const fs=(sel)=>{const e=document.querySelector(sel);return e?parseFloat(getComputedStyle(e).fontSize)*U.k:0};const glyph=fs('#stage .t'),hand=fs('.fan .s');return {tileGlyphPx:Math.round(glyph*10)/10,handGlyphPx:Math.round(hand*10)/10,stage:[Math.round(st.width),Math.round(st.height)],phone:U.phone,H:U.H,overlaps:out,off,minSealPx:Math.round(seal),fanCards:q('.fan .s').length}})()`;
const STRESS = `(()=>{U.result=null;U.chooser=false;const N=G.n,M=N===3?7:5;G.cur={p:N-1,c:12,src:'flip'};for(let i=0;i<N;i++){const pl=G.players[i];pl.discards=[];for(let k=0;k<20;k++)pl.discards.push((k*7+i)%20);pl.melds=[];for(let m=0;m<M;m++)pl.melds.push({kind:m?'chi':'pao',t:m,cards:m?[m,m+1,m+2]:[0,0,0,0],hu:m?0:6});}const me=G.players[0];me.hand=Array(20).fill(0);[1,1,2,3,5,5,6,8,11,12,14,15,17,18].concat(N===3?[0,4,7,9,10,13,16]:[]).forEach(t=>me.hand[t]++);U.msg='阿祁从牌墩翻出 <b>叁</b>';U.pending={type:'discard',opts:[1],resolve(){}};render();})()`;
// A full-screen panel (start page, result) must sit inside the stage with nothing clipped or pushed out sideways.
const PANEL = `(()=>{const st=document.getElementById('stage').getBoundingClientRect(),p=document.querySelector('#stage .panel');if(!p)return null;const r=p.getBoundingClientRect();return {top:r.top-st.top,bottom:st.bottom-r.bottom,left:r.left-st.left,right:st.right-r.right,wide:[...p.querySelectorAll('table,.res,.row')].filter(e=>e.scrollWidth>e.clientWidth+1).length}})()`;
async function checkPanel(pg, tag, what) {
  const m = await pg.evaluate(PANEL);
  if (!m) return fail(tag, what + ': no panel on screen');
  if (Math.min(m.top, m.bottom, m.left, m.right) < 6) fail(tag, what + ' is cut off by, or within 6 px of, the screen edge: ' + JSON.stringify(m));
  if (m.wide) fail(tag, what + ': ' + m.wide + ' block(s) are wider than the panel');
}
// The worst result page of a 放炮罚 match: seven 门子 including two four-card ones, four 名堂 chips, capped at 200,
// and the match settlement on top.
const RESULT_STRESS = `(()=>{const N=G.n;U.pending=null;U.chooser=false;
const groups=[{kind:'ti',cards:[11,11,11,11],hu:12},{kind:'pao',cards:[16,16,16,16],hu:9},{kind:'kan',cards:[1,1,1],hu:3},{kind:'seq',cards:[0,1,2],hu:3},{kind:'jiao',cards:[1,1,11],hu:0},{kind:'seq',cards:[12,13,14],hu:0},{kind:'pair',cards:[8,8],hu:0}];
const mingtang={names:[{id:'honghu',name:'红胡',kind:'x2'},{id:'sanshihu',name:'三十胡',kind:'hundred'},{id:'zimo',name:'自摸',kind:'x2'},{id:'haidi',name:'海底胡',kind:'x2'}],x:200};
G.players.forEach((p,i)=>{p.score=[-10,112,99][i]});
U.result={type:'win',winner:1,h:{card:16,groups,hu:30},src:'discard',from:N-1,xing:null,unit:200,pays:[0,200,-100],mingtang};
U.match={hu:[-10,112,99],a:[0,120,110],final:[-230,130,100]};render();})()`;
const state = (pg) => pg.evaluate("U.result ? 'result' : (U.pending ? U.pending.type : '')");

// The player's own 庄 is the same gold chip as on the computers' name tags, first in the score row at the lower left
// (desktop and phone); the old grey "· 庄" is gone. The chip is only there when the player is dealer, is not covered,
// does not wrap the row and does not sit on a neighbouring text.
async function dealer(browser, mode, w, h, isPhone) {
  const tag = browser.browserType().name() + ' dealer ' + (isPhone ? 'phone ' : 'desktop ') + w + 'x' + h + (mode === 'qidong' ? '' : ' ' + mode);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: isPhone, hasTouch: isPhone });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(300);
  const fp = mode === 'lengjiang';   // 冷江 is scored by 放炮罚: its score row reads "本盘 12 / 100 胡", the others' "+12 分"
  const look = (d, score, dead, ming) => pg.evaluate(({ mode, isPhone, d, score, dead, ming, fp }) => {
    setSeats(MODES[mode].n); U.started = true; G = new Game(io, { mode, xingBonus: 1 }); U.pending = null; U.result = null;
    G.dealer = d; const me = G.players[0]; me.score = score; me.dead = dead; me.mingpao = ming; render();
    const st = document.getElementById('stage'), chips = [...st.querySelectorAll('.zh')], own = chips.filter((c) => !c.closest('.pill')), c = own[0] || chips[0];
    const cs = (e) => { const s = getComputedStyle(e); return [s.backgroundColor, s.color, s.fontSize, s.fontWeight, s.borderRadius, s.padding].join(' | '); };
    const out = { chips: chips.length, own: own.length, pills: st.querySelectorAll('.pill .zh').length, oldGrey: st.textContent.indexOf('· 庄') >= 0, style: c ? cs(c) : '', text: c ? c.textContent : '' };
    if (!own.length) return out;
    // the score row: the line (phone) or the right-hand text (desktop) that carries the score and now starts with the chip
    const row = c.parentElement, block = c.closest('[style*="position:absolute"]'), R = c.getBoundingClientRect(), S = st.getBoundingClientRect();
    out.first = [...row.childNodes].find((n) => n.nodeType === 1 || n.textContent.trim()) === c;
    out.hasScore = (fp ? /本盘 -?\d+ \/ 100 胡/ : /分/).test(row.textContent) && block.contains(row);
    out.inside = R.left >= Math.max(0, S.left) - 1 && R.right <= Math.min(innerWidth, S.right) + 1 && R.top >= Math.max(0, S.top) - 1 && R.bottom <= Math.min(innerHeight, S.bottom) + 1;
    out.hidden = [[.5, .5], [.2, .25], [.8, .25], [.2, .75], [.8, .75]].filter(([a, b]) => { const e = document.elementFromPoint(R.left + R.width * a, R.top + R.height * b); return !(e && (e === c || c.contains(e))); }).length;
    // a hidden one-line copy of the row (with other text, if given), to measure it without the layout around it
    const probe = (txt) => { const e = row.cloneNode(!txt); if (txt) e.textContent = txt; e.style.cssText += ';position:absolute;visibility:hidden;white-space:nowrap'; row.parentNode.appendChild(e); const r = e.getBoundingClientRect(); e.remove(); return r; };
    let overlap = 0; const tw = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    for (let n; (n = tw.nextNode());) {
      if (c.contains(n) || !n.textContent.trim()) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      for (const q of rg.getClientRects()) overlap = Math.max(overlap, Math.max(0, Math.min(q.right, R.right) - Math.max(q.left, R.left)) * Math.max(0, Math.min(q.bottom, R.bottom) - Math.max(q.top, R.top)));
    }
    out.overlap = Math.round(overlap);
    // width of the row on one line, against what the old grey text needed for the same state
    const sc = fp ? '本盘 ' + score + ' / 100 胡' : (score > 0 ? '+' : '') + score + ' 分', old = isPhone ? sc + ' · 庄' + (dead ? ' · 死手' : '') + (ming ? ' · 明跑' : '') : '起胡 ' + G.minHu + ' · ' + sc + ' · 庄';
    const v = (x) => Math.round(x / U.k * 10) / 10; // virtual px (the stage is scaled to the screen)
    out.width = v(probe().width); out.oldWidth = v(probe(old).width); out.room = v(block.getBoundingClientRect().width);
    // one line: the text needs no more room than the row has (the row's height depends on the fonts, so it is not used)
    out.rowWidth = v(row.getBoundingClientRect().width); out.fits = probe().width <= row.getBoundingClientRect().width + 1;
    return out;
  }, { mode, isPhone, d, score, dead, ming, fp });
  const opp = await look(1, 12, false, false);
  if (opp.own || opp.chips !== 1 || opp.pills !== 1) fail(tag, 'computer is dealer: want one chip, on its name tag only; got ' + opp.chips + ' chip(s), ' + opp.own + ' of them in the player\'s own row');
  if (opp.oldGrey) fail(tag, 'the grey "· 庄" text is still there');
  for (const [name, args] of [['dealer, +12', [0, 12, false, false]], ['dealer, -999, 死手, 明跑', [0, -999, true, true]]]) {
    const x = await look(...args);
    if (x.oldGrey) fail(tag, name + ': the grey "· 庄" text is still there');
    if (x.chips !== 1 || x.own !== 1 || x.pills) { fail(tag, name + ': want exactly one 庄 chip, in the player\'s own score row; got ' + x.chips + ' chip(s), ' + x.own + ' in the own row, ' + x.pills + ' on name tags'); continue; }
    if (x.text !== '庄') fail(tag, name + ': chip text is "' + x.text + '"');
    if (x.style !== opp.style) fail(tag, name + ': chip looks different from the computers\' (' + x.style + ' vs ' + opp.style + ')');
    if (!x.first || !x.hasScore) fail(tag, name + ': the chip is not the first item of the score row (first ' + x.first + ', row has the score ' + x.hasScore + ')');
    if (!x.inside) fail(tag, name + ': the chip is outside the stage or the screen');
    if (x.hidden) fail(tag, name + ': the chip is covered by another element (' + x.hidden + ' of 5 points)');
    if (x.overlap > 1) fail(tag, name + ': the chip overlaps a neighbouring text by ' + x.overlap + ' px²');
    if (x.width > x.oldWidth + 6) fail(tag, name + ': the score row is ' + x.width + ' px wide, more than 6 px wider than the old grey text needed (' + x.oldWidth + ' px)');
    if (name.indexOf('+12') > 0 && !x.fits) fail(tag, name + ': the score row wraps (its text needs ' + x.width + ' px, the row is ' + x.rowWidth + ' px wide)');
    if (name.indexOf('+12') < 0) console.log(tag, name, 'row text ' + x.width + ' px in a ' + x.rowWidth + ' px row' + (x.fits ? '' : ', WRAPS'));
  }
  await ctx.close();
}

async function phone(browser, name, w, h, mode) {
  const sfx = mode === 'qidong' ? '' : '-' + mode, tag = name + ' ' + w + 'x' + h + (mode === 'qidong' ? '' : ' ' + mode);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(500);
  if (!(await pg.evaluate('U.phone'))) fail(tag, 'portrait layout not active');
  if (mode !== 'qidong') await pg.tap('[data-mode=' + mode + ']');
  await checkPanel(pg, tag, 'start page');
  await pg.tap('[data-act=start]'); await pg.evaluate('U.fast=true');
  if (await pg.evaluate('G.mode.id') !== mode) fail(tag, 'started the wrong rule set');
  let plays = 0, swipes = 0, rounds = 0, minArea = 1e9, shot = false;
  for (let i = 0; i < 700 && rounds < ROUNDS; i++) {
    const st = await state(pg);
    if (st === 'result') { rounds++; if (rounds === 1) { await checkPanel(pg, tag, 'result page'); await pg.screenshot({ path: path.join(OUT, name + '-' + w + 'x' + h + sfx + '-result.png') }); } if (rounds < ROUNDS) await pg.tap('[data-act=next]'); }
    else if (st === 'discard') {
      if (!shot) { shot = true; await pg.screenshot({ path: path.join(OUT, name + '-' + w + 'x' + h + sfx + '-play.png') }); }
      const pt = await pg.evaluate(VIS('null'));
      if (pt.hidden) fail(tag, pt.hidden + ' hand card(s) cannot be tapped at all');
      minArea = Math.min(minArea, pt.minArea);
      if (plays % 2 === 0) {
        await pg.touchscreen.tap(pt.x, pt.y);
        const sel = await pg.evaluate('U.sel && U.sel.t');
        if (sel !== pt.t) fail(tag, 'tapped card ' + pt.t + ' but ' + sel + ' was selected');
        await pg.tap('[data-act=play]');
      } else {
        await pg.mouse.move(pt.x, pt.y); await pg.mouse.down(); await pg.mouse.move(pt.x, pt.y - 40, { steps: 4 }); await pg.mouse.move(pt.x, pt.y - 90, { steps: 4 }); await pg.mouse.up(); swipes++;
      }
      await pg.waitForTimeout(60);
      if ((await state(pg)) === 'discard') fail(tag, 'discard by ' + (plays % 2 === 0 ? 'tap' : 'swipe') + ' did not go through');
      plays++;
    }
    else if (st === 'hu' || st === 'peng') await pg.tap('[data-act=' + st + ']');
    else if (st === 'chi') { await pg.tap('[data-act=chi]'); if (await pg.evaluate('U.chooser')) await pg.tap('[data-plan="0"]'); }
    await pg.waitForTimeout(100);
  }
  if (rounds < ROUNDS) fail(tag, 'only finished ' + rounds + ' round(s); game stuck?');
  if (minArea < 600) fail(tag, 'smallest tappable card area is ' + minArea + ' px²');
  if (mode === 'lengjiang') { await pg.evaluate(RESULT_STRESS); await checkPanel(pg, tag, 'match settlement page'); await pg.screenshot({ path: path.join(OUT, name + '-' + w + 'x' + h + sfx + '-settle.png') }); }
  await pg.evaluate(STRESS);
  const m = await pg.evaluate(MEASURE);
  await pg.screenshot({ path: path.join(OUT, name + '-' + w + 'x' + h + sfx + '-stress.png') });
  if (m.overlaps.length) fail(tag, 'overlaps: ' + m.overlaps.join(', '));
  if (m.off.length) fail(tag, 'outside the stage: ' + m.off.join(', '));
  if (m.minSealPx < 44) fail(tag, 'action button only ' + m.minSealPx + ' px');
  if (m.handGlyphPx < 20 || m.tileGlyphPx < 12) fail(tag, 'text too small: hand ' + m.handGlyphPx + ' px, tiles ' + m.tileGlyphPx + ' px');
  console.log(tag, JSON.stringify({ rounds, plays, swipes, minTapArea: minArea, handGlyphPx: m.handGlyphPx, tileGlyphPx: m.tileGlyphPx, buttonPx: m.minSealPx }));
  await ctx.close();
}

// The 黄牌 page of a 放炮罚 game names a deduction only when there is one: with huangPenalty 0 (冷江 as it ships) it says
// nothing about 扣 (it used to say "扣 0 胡息"); with a penalty it names the dealer and the number; 祁东 never names one.
async function huangSentence(browser, name) {
  const tag = name + ' huang sentence';
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, isMobile: name !== 'firefox', hasTouch: true });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(300);
  const say = (mode, penalty, dealer) => pg.evaluate(({ mode, penalty, dealer }) => {
    setSeats(MODES[mode].n); U.started = true; G = new Game(io, { mode, xingBonus: 1, huangPenalty: penalty }); U.pending = null; U.chooser = false; U.match = null;
    G.dealer = dealer; const pays = Array(G.n).fill(0); if (penalty) pays[dealer] = -penalty;
    U.result = { type: 'huang', pays }; render();
    const p = [...document.querySelectorAll('.panel p')].map((e) => e.textContent).find((t) => t.indexOf('牌墩摸完') === 0);
    return { text: p || null, dealer: NAMES[dealer] };
  }, { mode, penalty, dealer });
  const plain = '牌墩摸完没有人胡，庄家不变。';
  const cases = [
    ['冷江 with no penalty (as it ships)', 'lengjiang', 0, 0, () => plain],
    ['冷江 with a 10 胡息 penalty, dealer 0', 'lengjiang', 10, 0, (who) => '牌墩摸完没有人胡，庄家（' + who + '）扣 10 胡息，庄家不变。'],
    ['冷江 with a 10 胡息 penalty, dealer 2', 'lengjiang', 10, 2, (who) => '牌墩摸完没有人胡，庄家（' + who + '）扣 10 胡息，庄家不变。'],
    ['祁东 (scored by 几胡几分)', 'qidong', 0, 1, () => plain]
  ];
  for (const [what, mode, penalty, dealer, want] of cases) {
    const r = await say(mode, penalty, dealer);
    if (r.text !== want(r.dealer)) fail(tag, what + ': the page says ' + JSON.stringify(r.text) + ', want ' + JSON.stringify(want(r.dealer)));
  }
  console.log(tag, 'checked ' + cases.length + ' cases');
  await ctx.close();
}
// A 放炮罚 match that reaches 100 胡: the result page shows the settlement and the button says 下一盘; the click settles
// the match (scores back to zero, the settled result booked) before the next hand starts.
async function settleFlow(browser, name, w, h) {
  const tag = name + ' ' + w + 'x' + h + ' lengjiang match settlement';
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(500);
  await pg.tap('[data-mode=lengjiang]'); await pg.tap('[data-act=start]');
  await pg.evaluate('U.fast=true;G.players.forEach((p)=>{p.score=99})'); // the first win ends the match
  let done = false, hands = 0;
  for (let i = 0; i < 1500 && !done; i++) {
    const st = await state(pg);
    if (st === 'result') {
      hands++;
      const r = await pg.evaluate("({type:U.result.type,match:!!U.match,label:document.querySelector('[data-act=next]').textContent,cols:document.querySelectorAll('.panel thead th').length})");
      if (r.type === 'win') {
        if (!r.match) fail(tag, 'a player is past 100 胡 but no settlement is shown');
        if (r.label !== '下一盘') fail(tag, 'the button says ' + r.label + ' instead of 下一盘');
        if (r.cols !== 4) fail(tag, 'the settlement table has ' + r.cols + ' columns, expected 4');
        await checkPanel(pg, tag, 'settlement page');
        await pg.screenshot({ path: path.join(OUT, name + '-' + w + 'x' + h + '-lengjiang-settlement.png') });
        const fin = await pg.evaluate('U.match.final');
        if (fin.reduce((a, b) => a + b, 0) !== 0) fail(tag, 'the settlement does not add up to zero: ' + fin);
        await pg.tap('[data-act=next]');
        const after = await pg.evaluate('({matches:G.matches,scores:G.players.map((p)=>p.score),totals:G.players.map((p)=>p.total)})');
        if (after.matches !== 1 || after.scores.some((v) => v !== 0)) fail(tag, 'the next match did not start from zero: ' + JSON.stringify(after));
        if (after.totals.join() !== fin.join()) fail(tag, 'the settled result was not booked: ' + JSON.stringify(after.totals) + ' vs ' + JSON.stringify(fin));
        done = true;
      } else {
        if (r.match || r.label !== '下一局') fail(tag, 'a drawn hand must not end the match (' + JSON.stringify(r) + ')');
        await pg.tap('[data-act=next]');
      }
    }
    else if (st === 'discard') await pg.evaluate('U.pending.resolve(U.pending.opts[0])');
    else if (st === 'hu' || st === 'peng') await pg.evaluate('U.pending.resolve(' + (st === 'hu') + ')');
    else if (st === 'chi') await pg.evaluate('U.pending.resolve(null)');
    await pg.waitForTimeout(60);
  }
  if (!done) fail(tag, 'no hand ended with a win in ' + hands + ' hand(s)');
  console.log(tag, JSON.stringify({ hands, done }));
  await ctx.close();
}

// Result page wording. A win on the winner's own flip (src not 'discard', from === winner) reads 自摸, never
// 自己翻出; a win on someone else's flip stays "X 翻出", on a discard "X 放炮". 几胡几分 (祁东) names the payers, 放炮罚 (冷江)
// does not and adds （堂出） to someone else's flip. The endings are written out here, per rule set. The results come from all-computer
// rounds, one of each kind (winner is the player / a computer), so src, from and winner are what the engine produces.
const RESULT_ENDINGS = {
  qidong: (from) => ({ discard: from + ' 放炮，一人付三份', own: '自摸，三家各付一份', other: from + ' 翻出，三家各付一份' }),
  lengjiang: (from) => ({ discard: from + ' 放炮', own: '自摸', other: from + ' 翻出（堂出）' })
};
async function zimo(browser, w, h, isPhone) {
  const tag = browser.browserType().name() + ' zimo ' + (isPhone ? 'phone ' : 'desktop ') + w + 'x' + h;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: isPhone, hasTouch: isPhone });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(300);
  const seen = [];
  for (const mode of ['qidong', 'lengjiang']) {
    const got = await pg.evaluate(async (mode) => {
      const m = MODES[mode]; setSeats(m.n); U.started = true; U.result = null; U.pending = null;
      G = new Game({ askHu: async () => true, askPeng: async () => true, askChi: async (p, c, plans) => AI.chi(G.players[p], c, plans), askDiscard: async (p, opts) => AI.discard(G.players[p], opts), event: async () => {} }, { mode, xingBonus: 1 });
      const found = {}, KINDS = 6;
      for (let i = 0; i < 4000 && Object.keys(found).length < KINDS; i++) {
        const r = await G.playRound(); if (r.type !== 'win') continue;
        const k = (r.src === 'discard' ? 'discard' : r.from === r.winner ? 'own flip' : 'other flip') + (r.winner === 0 ? ' won by you' : ' won by a computer');
        if (!found[k]) found[k] = JSON.parse(JSON.stringify(r));
      }
      return found;
    }, mode);
    if (Object.keys(got).length !== 6) fail(tag, mode + ': only found ' + JSON.stringify(Object.keys(got)) + ' in 4000 all-computer rounds');
    for (const k of Object.keys(got)) {
      const r = got[k];
      const res = await pg.evaluate((r) => { U.result = r; render(); return { line: document.querySelector('.ov h2 + .mut').textContent, all: document.querySelector('.ov').textContent, from: NAMES[r.from] }; }, r);
      const E = RESULT_ENDINGS[mode](res.from), want = k.indexOf('discard') === 0 ? E.discard : k.indexOf('own flip') === 0 ? E.own : E.other;
      if (!res.line.endsWith(' · ' + want)) fail(tag, mode + ' ' + k + ': result line is "' + res.line + '", want it to end with "' + want + '"');
      if (res.all.indexOf('自己翻出') >= 0) fail(tag, mode + ' ' + k + ': the result page still says 自己翻出');
      seen.push(k.indexOf('own flip') === 0 ? '自摸' : k.indexOf('discard') === 0 ? '放炮' : '翻出');
    }
  }
  console.log(tag, 'result lines checked: ' + seen.length + ' (' + seen.filter((x) => x === '自摸').length + ' 自摸, ' + seen.filter((x) => x === '翻出').length + ' 翻出, ' + seen.filter((x) => x === '放炮').length + ' 放炮)');
  await ctx.close();
}

// Desktop table, keyboard only: focus must never be lost between prompts.
async function desktop(browser, name, mode) {
  const sfx = mode === 'qidong' ? '' : '-' + mode, tag = name + ' desktop' + (mode === 'qidong' ? '' : ' ' + mode);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(500);
  if (await pg.evaluate('U.phone')) fail(tag, 'phone layout active on a desktop window');
  if (mode !== 'qidong') {
    await pg.focus('[data-mode=' + mode + ']'); await pg.keyboard.press('Enter');
    if (await pg.evaluate('document.activeElement.dataset.mode') !== mode) fail(tag, 'keyboard focus lost after choosing the rule set');
  }
  await checkPanel(pg, tag, 'start page');
  await pg.focus('[data-act=start]'); await pg.keyboard.press('Enter'); await pg.evaluate('U.fast=true');
  if (await pg.evaluate('G.mode.id') !== mode) fail(tag, 'started the wrong rule set');
  const focused = "(()=>{const a=document.activeElement;return !!(a&&a!==document.body&&document.getElementById('stage').contains(a))})()";
  let acted = 0, rounds = 0;
  for (let i = 0; i < 900 && rounds < ROUNDS; i++) {
    const st = await state(pg);
    if (st) {
      if (acted && !(await pg.evaluate(focused))) fail(tag, 'keyboard focus lost before a ' + st + ' prompt');
      if (st === 'result') { rounds++; if (rounds === 1) await checkPanel(pg, tag, 'result page'); if (rounds < ROUNDS) { await pg.focus('[data-act=next]'); await pg.keyboard.press('Enter'); } }
      else if (st === 'discard') { await pg.focus('.fan button:not([disabled])'); await pg.keyboard.press('Enter'); await pg.keyboard.press('Enter'); if ((await state(pg)) === 'discard') fail(tag, 'keyboard discard did not go through'); }
      else if (st === 'hu' || st === 'peng') { await pg.focus('[data-act=' + st + ']'); await pg.keyboard.press('Enter'); }
      else if (st === 'chi') { await pg.focus('[data-act=chi]'); await pg.keyboard.press('Enter'); if (await pg.evaluate('U.chooser')) { await pg.focus('[data-plan="0"]'); await pg.keyboard.press('Enter'); } }
      acted++;
    }
    await pg.waitForTimeout(100);
  }
  if (rounds < ROUNDS) fail(tag, 'only finished ' + rounds + ' round(s); game stuck?');
  if (mode === 'lengjiang') { await pg.evaluate(RESULT_STRESS); await checkPanel(pg, tag, 'match settlement page'); await pg.screenshot({ path: path.join(OUT, name + '-desktop' + sfx + '-settle.png') }); }
  await pg.evaluate(STRESS);
  const m = await pg.evaluate(MEASURE.replace("q('.mt')", "q('.row')"));
  await pg.screenshot({ path: path.join(OUT, name + '-desktop' + sfx + '-stress.png') });
  // on the desktop table the player's melds and discards sit beside the fan, so that check does not apply
  const ov = m.overlaps.filter((x) => x.indexOf('below fan top') < 0);
  if (ov.length) fail(tag, 'overlaps: ' + ov.join(', '));
  if (m.off.length) fail(tag, 'outside the stage: ' + m.off.join(', '));
  console.log(tag, JSON.stringify({ rounds, actions: acted }));
  await ctx.close();
}

// Own 偎 and 提 are covered like the opponents' (偎: 2 backs + 1 face, 提: 3 backs + 1 face); 跑/碰/吃 stay face up.
// The result overlay shows every card face up.
async function melds(browser, w, h, isPhone) {
  const tag = browser.browserType().name() + ' melds ' + (isPhone ? 'phone ' : 'desktop ') + w + 'x' + h;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: isPhone, hasTouch: isPhone });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(300);
  const M = [{ kind: 'wei', t: 5, cards: [5, 5, 5], hu: 3 }, { kind: 'ti', t: 7, cards: [7, 7, 7, 7], hu: 9 }, { kind: 'pao', t: 8, cards: [8, 8, 8, 8], hu: 6 }, { kind: 'peng', t: 3, cards: [3, 3, 3], hu: 1 }, { kind: 'chi', t: -1, cards: [0, 1, 2], hu: 0 }];
  await pg.evaluate((M) => { setSeats(4); U.started = true; G = new Game(io, { mode: 'qidong', xingBonus: 1 }); G.dealer = 1; U.pending = null; U.result = null; for (const p of G.players) p.melds = JSON.parse(JSON.stringify(M)); render(); }, M);
  // [kind, tiles drawn, tiles face down] for every meld, the player's own and the three computers'
  const seen = await pg.evaluate((isPhone) => {
    const info = (m) => [m.querySelector('.lab, .lab2').textContent.split(' ')[0], m.querySelectorAll('.s, .t').length, m.querySelectorAll('.s.bk, .t.bk').length];
    if (isPhone) return { own: [...document.querySelectorAll('#stage .mt.col')].map(info), opp: [...document.querySelectorAll('#stage .mt.hz')].map(info) };
    const mine = [...document.querySelectorAll('#stage .mut')].find((e) => e.textContent === '我的亮牌').nextElementSibling, all = [...document.querySelectorAll('#stage .md')];
    return { own: all.filter((m) => mine.contains(m)).map(info), opp: all.filter((m) => !mine.contains(m)).map(info) };
  }, isPhone);
  const want = [['偎', 3, 2], ['提', 4, 3], ['跑', 4, 0], ['碰', 3, 0], ['吃', 3, 0]];
  if (JSON.stringify(seen.own) !== JSON.stringify(want)) fail(tag, 'own melds (kind, tiles, covered) ' + JSON.stringify(seen.own) + ', want ' + JSON.stringify(want));
  if (JSON.stringify(seen.opp) !== JSON.stringify([].concat(want, want, want))) fail(tag, 'opponents\' melds (kind, tiles, covered) ' + JSON.stringify(seen.opp) + ', want the same three times');
  await pg.evaluate(() => { U.result = { type: 'win', winner: 0, from: 3, src: 'discard', h: { hu: 25, card: 5, groups: [{ kind: 'wei', cards: [5, 5, 5], hu: 3 }, { kind: 'ti', cards: [7, 7, 7, 7], hu: 9 }, { kind: 'seq', cards: [0, 1, 2], hu: 3 }, { kind: 'pair', cards: [4, 4], hu: 0 }] }, xing: null, unit: 25, pays: [75, 0, 0, -75] }; render(); });
  const ov = await pg.evaluate(() => ({ covered: document.querySelectorAll('.ov .s.bk').length, groups: [...document.querySelectorAll('.ov .res .md')].map((m) => m.querySelectorAll('.s').length) }));
  if (ov.covered) fail(tag, 'result overlay hides ' + ov.covered + ' card(s)');
  if (JSON.stringify(ov.groups) !== '[3,4,3,2]') fail(tag, 'result overlay draws groups of ' + JSON.stringify(ov.groups) + ' cards, want [3,4,3,2] (偎, 提, 一句话, 将)');
  console.log(tag, JSON.stringify(seen.own), 'overlay', JSON.stringify(ov));
  await ctx.close();
}

// ---- the start page's three switches: 放炮, 放炮必胡, 打明跑 ----
// Checked on the five phones and the desktop, on both rule sets, with the first-visit hint still on the page (the tallest the start page gets):
//  - the switches, their order, roles, aria-checked and wording ("……：开/关"); 放炮必胡 is not on the page at all while 放炮 is off, and comes back with its old value;
//  - a tap flips exactly that switch, and the sentences of the page follow it (the 放炮 / 放炮必胡 sentence, the sentence on what the player decides: 吃、碰、胡 except
//    with 放炮 and 放炮必胡 both on, and the 打明跑 sentence); choosing a rule set puts all three back to that rule set's values (written out below), also when the
//    rule set is chosen again; the note under the switches (one friend's word on 放炮罚算) is on the 冷江 page and not on the 祁东 page;
//  - nothing leaves the panel or the screen, no horizontal scrollbar, the margins around the panel stay as checkPanel wants them, the switches are as
//    big as the existing 放炮 switch was (same height; wide enough), keep 4.5 px between them (side by side and between wrapped rows) and can be hit;
//    when the page is taller than the stage it scrolls inside the panel: the buttons 新手教程 / 开始 stay in view, every switch can be scrolled to and
//    tapped, the last line is not left under the buttons, a tap on a switch keeps the place the page was scrolled to, and (Chromium) a finger can really
//    scroll the panel;
//  - after starting, G.huDiscard / G.mustHuDiscard / G.mingPao are what the switches said (a flip of each switch, on both rule sets).
const flip = (st, k) => Object.assign({}, st, { [k]: !st[k] });
const SW_LABEL = { fang: '别人打出的牌也能胡（放炮）', must: '放炮必胡', ming: '打明跑' };
// per rule set: the switches as the rule set has them (放炮, 放炮必胡, 打明跑) and its 起胡 line, as shown in the sentence about 胡息
const SW_MODES = { qidong: { start: { fang: true, must: false, ming: true }, minHu: 6 }, lengjiang: { start: { fang: true, must: false, ming: false }, minHu: 15 } };
const SW_SAY = {
  fangOn: '，别人打出的牌也能胡（放炮）。', mustOn: '；别人打出的牌能胡就必须胡（放炮必胡）。', fangOff: '，只能胡牌墩翻出来的牌。',
  mingOn: '打出别人已经偎了的牌（让对方成跑）之后，本局不能再吃、碰（打明跑）。', mingOff: '不打明跑。',
  // the third sentence: with 放炮必胡 on (and so 放炮 on) a discard that wins wins without a question, so 胡 is not left to the player there
  askAll: '偎、提、跑自动进行；吃、碰、胡由你决定。', askNoHu: '偎、提、跑自动进行；吃、碰由你决定。'
};
// the note under the switches on the 冷江 page (one friend's word, not checked with anyone else): on the 冷江 page only
const SW_NOTE = ['按一位冷江朋友说的放炮罚算', '只有他一个人说过，没有和更多人核对'];
const SW_READ = `(()=>{const p=document.querySelector('#stage .panel'),one=(a)=>{const e=p.querySelector('[data-act="'+a+'"]');return e?{role:e.getAttribute('role'),checked:e.getAttribute('aria-checked'),text:e.textContent,tag:e.tagName}:null};
return {buttons:[...p.querySelectorAll('.togs button')].map((b)=>b.dataset.act),fang:one('fang'),must:one('must'),ming:one('ming'),mustCount:p.querySelectorAll('[data-act="must"]').length,
lis:[...p.querySelectorAll('ul li')].map((l)=>l.textContent),text:p.textContent,
notes:[...p.querySelectorAll('p')].filter((e)=>e.textContent.indexOf(${JSON.stringify(SW_NOTE[0])})>=0).map((e)=>({text:e.textContent,inArea:!!e.closest('.spb'),shown:e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none'})),mode:(p.querySelector('.mode.on')||{dataset:{}}).dataset.mode,u:[U.fang,U.must,U.ming]}})()`;
function swCheck(tag, where, mode, st, got) {
  const M = SW_MODES[mode], want = ['fang'].concat(st.fang ? ['must'] : [], ['ming']);
  if (JSON.stringify(got.buttons) !== JSON.stringify(want)) fail(tag, where + ': the switches on the page are ' + JSON.stringify(got.buttons) + ', want ' + JSON.stringify(want));
  for (const k of ['fang', 'must', 'ming']) {
    const g = got[k];
    if (k === 'must' && !st.fang) { if (g || got.mustCount) fail(tag, where + ': 放炮 is off but 放炮必胡 is still on the page'); continue; }
    if (!g) { fail(tag, where + ': no ' + k + ' switch'); continue; }
    if (g.tag !== 'BUTTON' || g.role !== 'switch') fail(tag, where + ': the ' + k + ' switch is a ' + g.tag + ' with role ' + g.role + ', want a button with role switch');
    if (g.checked !== String(st[k])) fail(tag, where + ': the ' + k + ' switch says aria-checked ' + g.checked + ', want ' + st[k]);
    if (g.text !== SW_LABEL[k] + '：' + (st[k] ? '开' : '关')) fail(tag, where + ': the ' + k + ' switch reads "' + g.text + '", want "' + SW_LABEL[k] + '：' + (st[k] ? '开' : '关') + '"');
  }
  if (!st.fang && got.text.indexOf('放炮必胡') >= 0) fail(tag, where + ': 放炮 is off but the page still says 放炮必胡');
  const l1 = '胡息满 ' + M.minHu + ' 且全部成牌就能胡' + (st.fang ? (st.must ? SW_SAY.mustOn : SW_SAY.fangOn) : SW_SAY.fangOff), l3 = st.ming ? SW_SAY.mingOn : SW_SAY.mingOff;
  // the sentence about what the player decides: 放炮 off, or 放炮 on and 放炮必胡 off: 吃、碰、胡; both on: 吃、碰 (放炮必胡 keeps its value while 放炮 is off, and is then no reason to drop 胡)
  const l2 = st.fang && st.must ? SW_SAY.askNoHu : SW_SAY.askAll;
  if (got.lis.length !== 6) fail(tag, where + ': the page has ' + got.lis.length + ' sentences, want 6');
  if (got.lis[1] !== l1) fail(tag, where + ': the 胡息 sentence reads "' + got.lis[1] + '", want "' + l1 + '"');
  if (got.lis[2] !== l2) fail(tag, where + ': the sentence on what the player decides reads "' + got.lis[2] + '", want "' + l2 + '" (放炮 ' + (st.fang ? 'on' : 'off') + ', 放炮必胡 ' + (st.must ? 'on' : 'off') + ')');
  if (mode === 'lengjiang') {
    if (got.notes.length !== 1) fail(tag, where + ': the 冷江 page has ' + got.notes.length + ' note(s) about the 放炮罚算 being one friend\'s word, want 1');
    else {
      const n = got.notes[0];
      if (!n.inArea || !n.shown) fail(tag, where + ': the 冷江 note is not shown in the scrolling part of the page (' + JSON.stringify({ inArea: n.inArea, shown: n.shown }) + ')');
      for (const piece of SW_NOTE) if (n.text.indexOf(piece) < 0) fail(tag, where + ': the 冷江 note does not say "' + piece + '": "' + n.text + '"');
    }
  } else if (got.notes.length || got.text.indexOf('冷江朋友') >= 0) fail(tag, where + ': the 冷江 note is on the ' + mode + ' page');
  if (got.lis[3] !== l3) fail(tag, where + ': the 打明跑 sentence reads "' + got.lis[3] + '", want "' + l3 + '"');
  if (got.mode !== mode) fail(tag, where + ': the chosen rule set is ' + got.mode + ', want ' + mode);
  if (JSON.stringify(got.u) !== JSON.stringify([st.fang, st.must, st.ming])) fail(tag, where + ': U holds ' + JSON.stringify(got.u) + ', the page shows ' + JSON.stringify([st.fang, st.must, st.ming]));
}
// The start page is a column: .spb (everything down to the last line) scrolls inside the panel, .stk (新手教程, 开始) stays under it. The buttons are NOT position:sticky:
// inside the scaled #wrap, WebKit (the Safari engine) puts a sticky bar in the wrong place, about 124 px (390x700) to 150 px (375x620) too high at every scroll position, even on a
// page with no game code on it; Chromium puts it right, so only the structure checks below (and a WebKit run, CI has one) can see it.
// Sizes and places, in screen px (checked at the first look and again after the page was scrolled to its end)
const SW_GEO = `(()=>{const p=document.querySelector('#stage .panel'),sb=p.querySelector('.spb'),R=(e)=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}},pr=R(p),sr=R(sb),doc=document.documentElement,cs=(e)=>getComputedStyle(e);
const sw=[...p.querySelectorAll('.togs button')].map((b)=>Object.assign({act:b.dataset.act},R(b))),bar=p.querySelector('.stk'),tog=p.querySelector('.togs'),wide=[...p.querySelectorAll('*')].filter((e)=>{const r=e.getBoundingClientRect();return r.width&&(r.right>pr.r+0.5||r.left<pr.l-0.5)}).length;
const ring=5*U.k,btns=[...sb.querySelectorAll('button')],lastBtn=btns[btns.length-1].getBoundingClientRect();
return {panel:pr,area:sr,sw,wide,pScrollW:[p.scrollWidth,p.clientWidth],sScrollW:[sb.scrollWidth,sb.clientWidth],docScrollW:[doc.scrollWidth,doc.clientWidth],docScrollH:[doc.scrollHeight,doc.clientHeight],scroll:{top:sb.scrollTop,max:sb.scrollHeight-sb.clientHeight},bar:R(bar),togsBox:R(tog),
 last:(()=>{const e=sb.lastElementChild;return e?R(e):null})(),hint:(()=>{const e=p.querySelector('.thint');return e?R(e):null})(),
 sticky:[...p.querySelectorAll('*')].filter((e)=>cs(e).position==='sticky').length,panelScrolls:p.scrollHeight>p.clientHeight+1,panelOverflow:cs(p).overflowY,areaOverflow:cs(sb).overflowY,
 ringSide:btns.filter((b)=>{const r=b.getBoundingClientRect();return r.left-ring<sr.l-0.5||r.right+ring>sr.r+0.5}).length,ringBelow:sr.b-(lastBtn.bottom+ring)}})()`;
const SW_MINGAP = 4.5;                    // screen px between two switches
let swMinGap = Infinity;                 // the smallest gap seen (printed with the result of each viewport)
function swGeo(tag, where, g, fangH) {
  if (g.docScrollW[0] > g.docScrollW[1]) fail(tag, where + ': the page has a horizontal scrollbar ' + JSON.stringify(g.docScrollW));
  if (g.docScrollH[0] > g.docScrollH[1]) fail(tag, where + ': the page has a vertical scrollbar ' + JSON.stringify(g.docScrollH));
  if (g.pScrollW[0] > g.pScrollW[1] + 1) fail(tag, where + ': the panel scrolls sideways ' + JSON.stringify(g.pScrollW));
  if (g.sScrollW[0] > g.sScrollW[1] + 1) fail(tag, where + ': the scrolling part scrolls sideways ' + JSON.stringify(g.sScrollW));
  if (g.sticky) fail(tag, where + ': ' + g.sticky + ' element(s) of the start page are position:sticky (WebKit puts a sticky bar in the wrong place inside the scaled stage)');
  if (g.panelScrolls || g.panelOverflow !== 'hidden') fail(tag, where + ': the panel itself must not scroll (overflow ' + g.panelOverflow + ', scrolls ' + g.panelScrolls + '): the part above the buttons scrolls');
  if (g.areaOverflow !== 'auto') fail(tag, where + ': the part above the buttons has overflow-y ' + g.areaOverflow + ', want auto');
  if (g.area.b > g.bar.t + 0.5 || g.bar.b > g.panel.b + 0.5 || g.bar.t < g.area.b - 0.5) fail(tag, where + ': the scrolling part (to ' + Math.round(g.area.b) + ') must end where the buttons start (' + Math.round(g.bar.t) + '), inside the panel (to ' + Math.round(g.panel.b) + ')');
  if (g.ringSide) fail(tag, where + ': ' + g.ringSide + ' button(s) have no room for the focus ring at the side of the scrolling part');
  // what scrolls is cut off at the edges of the scrolling part: below, where the buttons start; above, it must not reach up over the first-visit banner (its negative margin
  // for the focus rings is 6 of the 12 px the banner leaves below it)
  if (g.hint && g.area.t < g.hint.b - 0.5) fail(tag, where + ': the scrolling part (from ' + g.area.t.toFixed(1) + ') reaches up over the first-visit banner (to ' + g.hint.b.toFixed(1) + ')');
  if (g.area.t < g.panel.t - 0.5) fail(tag, where + ': the scrolling part reaches up out of the panel');
  if (g.wide) fail(tag, where + ': ' + g.wide + ' element(s) stick out of the panel sideways');
  for (const a of g.sw) {
    if (fangH != null && Math.abs(a.h - fangH) > 0.6) fail(tag, where + ': the ' + a.act + ' switch is ' + a.h.toFixed(1) + ' px high, the 放炮 switch is ' + fangH.toFixed(1));
    if (a.h < 33.5) fail(tag, where + ': the ' + a.act + ' switch is only ' + a.h.toFixed(1) + ' px high (the existing 放炮 switch is 34 px on the tightest phone)');
    if (a.w < 75) fail(tag, where + ': the ' + a.act + ' switch is only ' + a.w.toFixed(1) + ' px wide');
    if (a.l < g.panel.l - 0.5 || a.r > g.panel.r + 0.5) fail(tag, where + ': the ' + a.act + ' switch leaves the panel sideways');
  }
  for (let i = 0; i < g.sw.length; i++) for (let j = i + 1; j < g.sw.length; j++) {
    const a = g.sw[i], b = g.sw[j], o = Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
    if (o > 1) fail(tag, where + ': the ' + a.act + ' and ' + b.act + ' switches overlap by ' + Math.round(o) + ' px²');
  }
  // the space between the switches: side by side in a row, and between the rows when they wrap. The page leaves 8 stage px (5.9 screen px at the tightest phone, 8 on the desktop); 4.5 is the least that keeps two
  // switches apart for a finger, and the pills must not touch (a gap of 0 draws them as one blob)
  const rows = [];
  for (const a of g.sw.slice().sort((x, y) => x.t - y.t || x.l - y.l)) { const r = rows.find((q) => Math.abs(q[0].t - a.t) < a.h / 2); if (r) r.push(a); else rows.push([a]); }
  for (const r of rows) { r.sort((x, y) => x.l - y.l); for (let i = 1; i < r.length; i++) { const gap = r[i].l - r[i - 1].r; swMinGap = Math.min(swMinGap, gap); if (gap < SW_MINGAP) fail(tag, where + ': the ' + r[i - 1].act + ' and ' + r[i].act + ' switches side by side are ' + gap.toFixed(1) + ' px apart, want at least ' + SW_MINGAP); } }
  for (let i = 1; i < rows.length; i++) { const gap = Math.min(...rows[i].map((a) => a.t)) - Math.max(...rows[i - 1].map((a) => a.b)); swMinGap = Math.min(swMinGap, gap); if (gap < SW_MINGAP) fail(tag, where + ': the switches of row ' + (i + 1) + ' are ' + gap.toFixed(1) + ' px below row ' + i + ', want at least ' + SW_MINGAP); }
}
// is the control wholly in the part of the panel that can be seen (the scrolling part; the bar's own buttons: inside the panel), do 9 points
// spread over it (the corners of a pill are not part of it) all land on it, and how many px² of it can be hit
const SW_REACH = (sel) => `(()=>{const p=document.querySelector('#stage .panel'),sb=p.querySelector('.spb'),e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const bar=p.querySelector('.stk'),pr=p.getBoundingClientRect(),sr=sb.getBoundingClientRect(),r=e.getBoundingClientRect();
const inBar=bar.contains(e),top=inBar?pr.top:sr.top,bottom=inBar?pr.bottom:sr.bottom,on=(x,y)=>{const h=document.elementFromPoint(x,y);return !!h&&(h===e||e.contains(h))};let hit=0,inner=0;for(let x=r.left+2;x<r.right;x+=4)for(let y=r.top+2;y<r.bottom;y+=4)if(on(x,y))hit++;
for(const u of [.2,.5,.8])for(const v of [.25,.5,.75])if(on(r.left+r.width*u,r.top+r.height*v))inner++;
return {x:(r.left+r.right)/2,y:(r.top+r.bottom)/2,w:r.width,h:r.height,whole:r.top>=top-0.5&&r.bottom<=bottom+0.5,dir:r.bottom>bottom?1:-1,inner,area:hit*16,scrollTop:sb.scrollTop,max:sb.scrollHeight-sb.clientHeight}})()`;
const SW_SCROLL = (dy) => `(()=>{const sb=document.querySelector('#stage .panel .spb');sb.scrollTop+=${dy};return sb.scrollTop})()`;
const SW_TOP = "document.querySelector('#stage .panel .spb').scrollTop";
async function swReach(pg, tag, where, sel) {
  for (let i = 0; i < 20; i++) {
    const r = await pg.evaluate(SW_REACH(sel));
    if (!r) { fail(tag, where + ': ' + sel + ' is not on the page'); return null; }
    if (r.whole) {
      if (r.inner < 9) fail(tag, where + ': only ' + r.inner + ' of 9 points on ' + sel + ' can be hit (something lies over it)');
      return r;
    }
    await pg.evaluate(SW_SCROLL(r.dir * 80)); await pg.waitForTimeout(30);
  }
  fail(tag, where + ': could not scroll ' + sel + ' into view'); return null;
}
async function swPress(pg, isPhone, tag, where, sel) {
  const r = await swReach(pg, tag, where, sel); if (!r) return null;
  if (isPhone) await pg.touchscreen.tap(r.x, r.y); else await pg.mouse.click(r.x, r.y);
  await pg.waitForTimeout(40);
  return r;
}
async function startSwitches(browser, name, w, h, isPhone) {
  const tag = name + ' ' + (isPhone ? w + 'x' + h : 'desktop') + ' start switches';
  const ctx = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(400);
  if ((await pg.evaluate('U.phone')) !== isPhone) fail(tag, 'wrong layout for this window');
  const read = () => pg.evaluate(SW_READ);
  const info = { scrolls: {}, areas: [] }; swMinGap = Infinity;
  // first look, on both rule sets: the start values, the geometry, then each switch flipped once and back
  for (const mode of ['qidong', 'lengjiang']) {
    const M = SW_MODES[mode]; let st = Object.assign({}, M.start);
    await swPress(pg, isPhone, tag, mode + ' choose', '[data-mode=' + mode + ']');
    swCheck(tag, mode + ' start values', mode, st, await read());
    await checkPanel(pg, tag, mode + ' start page');
    let g = await pg.evaluate(SW_GEO); const fangH = g.sw.find((a) => a.act === 'fang').h;
    swGeo(tag, mode + ' first look', g, fangH);
    info.scrolls[mode] = Math.round(g.scroll.max);
    // taller than the stage: the panel scrolls, 开始 and 新手教程 stay in view, the last line ends above the buttons at the end of the scroll
    for (const sel of ['[data-act=start]', '[data-act=tutorial]']) { const r = await pg.evaluate(SW_REACH(sel)); if (!r || !r.whole || r.inner < 9) fail(tag, mode + ': ' + sel + ' is not in view at the top of the page: ' + JSON.stringify(r)); else if (Math.min(r.w, r.h) < 44) fail(tag, mode + ': ' + sel + ' is only ' + Math.round(Math.min(r.w, r.h)) + ' px'); }
    if (g.scroll.max > 0) {
      await pg.evaluate(SW_SCROLL(9999)); const e = await pg.evaluate(SW_GEO);
      if (e.last.b > e.bar.t + 1) fail(tag, mode + ': at the end of the scroll the last line (to ' + Math.round(e.last.b) + ') is still under the buttons (from ' + Math.round(e.bar.t) + ')');
      if (e.sw.some((a) => a.b > e.bar.t + 1)) fail(tag, mode + ': at the end of the scroll a switch is still under the buttons');
      if (e.ringBelow < -0.5) fail(tag, mode + ': at the end of the scroll the last button has no room for its focus ring below it (' + e.ringBelow.toFixed(1) + ' px)');
      swGeo(tag, mode + ' at the end of the scroll', e, fangH); await checkPanel(pg, tag, mode + ' start page, scrolled');
      await pg.evaluate(SW_SCROLL(-9999));
    } else {
      if (g.sw.some((a) => a.b > g.bar.t + 1)) fail(tag, mode + ': the page does not scroll but a switch lies under the buttons');
      if (g.ringBelow < -0.5) fail(tag, mode + ': the page does not scroll and the last button has no room for its focus ring below it (' + g.ringBelow.toFixed(1) + ' px)');
    }
    // each switch: tap, the page follows, tap again, back
    for (const k of ['fang', 'must', 'ming']) {
      const r = await swPress(pg, isPhone, tag, mode + ' ' + k, '[data-act=' + k + ']'); if (!r) continue;
      info.areas.push(Math.round(r.area));
      if (r.area < 2200) fail(tag, mode + ' ' + k + ': only ' + Math.round(r.area) + ' px² of the switch can be hit (the existing 放炮 switch is 34 px high, the smallest of the new ones 75 px wide)');
      const before = st; st = flip(st, k); swCheck(tag, mode + ' after flipping ' + k, mode, st, await read());
      if (st.fang !== before.fang && k !== 'fang') fail(tag, 'flipping ' + k + ' changed 放炮');
      await swPress(pg, isPhone, tag, mode + ' ' + k + ' back', '[data-act=' + k + ']');
      st = before; swCheck(tag, mode + ' after flipping ' + k + ' back', mode, st, await read());
    }
    // 放炮 off: 放炮必胡 leaves the page (whatever its value), and is back, with the value it had, when 放炮 is on again
    await swPress(pg, isPhone, tag, mode + ' must on', '[data-act=must]'); st = flip(st, 'must'); swCheck(tag, mode + ' must on', mode, st, await read());
    await swPress(pg, isPhone, tag, mode + ' fang off', '[data-act=fang]'); st = flip(st, 'fang'); swCheck(tag, mode + ' 放炮 off', mode, st, await read());
    swGeo(tag, mode + ' 放炮 off', await pg.evaluate(SW_GEO), fangH);
    await swPress(pg, isPhone, tag, mode + ' fang on', '[data-act=fang]'); st = flip(st, 'fang'); swCheck(tag, mode + ' 放炮 on again', mode, st, await read());
    if (!st.must) fail(tag, mode + ': test setup: 放炮必胡 should still be on');
  }
  // choosing a rule set puts the three back: every switch away from its value, then each rule set chosen (the other one, and the same one again)
  for (const [from, to] of [['qidong', 'lengjiang'], ['lengjiang', 'qidong'], ['qidong', 'qidong'], ['lengjiang', 'lengjiang']]) {
    await swPress(pg, isPhone, tag, 'reset: choose ' + from, '[data-mode=' + from + ']');
    let st = Object.assign({}, SW_MODES[from].start);
    for (const k of ['fang', 'must', 'ming']) {
      // 必胡 only exists while 放炮 is on: flip 放炮 last
      if (k === 'fang') continue;
      await swPress(pg, isPhone, tag, 'reset: ' + k, '[data-act=' + k + ']'); st = flip(st, k);
    }
    await swPress(pg, isPhone, tag, 'reset: fang', '[data-act=fang]'); st = flip(st, 'fang');
    swCheck(tag, 'all three flipped away from ' + from, from, st, await read());
    await swPress(pg, isPhone, tag, 'reset: choose ' + to, '[data-mode=' + to + ']');
    swCheck(tag, 'after choosing ' + to + ' (from ' + from + ' with all three flipped)', to, Object.assign({}, SW_MODES[to].start), await read());
  }
  // a tap on a switch keeps the place the page was scrolled to
  await swPress(pg, isPhone, tag, 'scroll place: choose lengjiang', '[data-mode=lengjiang]');
  const gg = await pg.evaluate(SW_GEO);
  if (gg.scroll.max > 10) {
    await pg.evaluate(SW_SCROLL(9999)); const top0 = await pg.evaluate(SW_TOP);
    await swPress(pg, isPhone, tag, 'scroll place', '[data-act=ming]');
    const top1 = await pg.evaluate(SW_TOP);
    if (Math.abs(top1 - top0) > 1.5) fail(tag, 'a tap on a switch moved the scrolled page from ' + top0.toFixed(1) + ' to ' + top1.toFixed(1));
    if (name === 'chromium') {                // a finger (touch scroll gesture) really scrolls the panel
      const cdp = await ctx.newCDPSession(pg), pr = gg.area, x = pr.l + pr.w / 2, y0 = pr.t + pr.h * 0.6, want = Math.min(40, gg.scroll.max);
      await pg.evaluate(SW_SCROLL(-9999));
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
      for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 - 150 * i / 12 }] }); await pg.waitForTimeout(16); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await pg.waitForTimeout(300);
      const moved = await pg.evaluate(SW_TOP);
      if (moved < want) fail(tag, 'a finger dragging up on the start page scrolled it only ' + moved.toFixed(1) + ' px (it can scroll ' + gg.scroll.max.toFixed(1) + ')');
      await cdp.detach();
    }
  } else info.scrolls.noScroll = true;
  await ctx.close();
  // starting: the game gets what the switches said. A flip of each switch on both rule sets, and two together. (The value of 放炮必胡 with 放炮 off is not pinned: the engine does not look at it then.)
  const combos = [[], ['fang'], ['must'], ['ming'], ['must', 'ming'], ['fang', 'ming'], ['must', 'fang']];
  const ctx2 = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  const pg2 = await ctx2.newPage(); pg2.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  let started = 0;
  for (const mode of ['qidong', 'lengjiang']) for (const flips of combos) {
    const what = mode + ' flipping ' + (flips.join('+') || 'nothing');
    await pg2.goto(URL); await pg2.waitForTimeout(250);
    await swPress(pg2, isPhone, tag, what, '[data-mode=' + mode + ']');
    let st = Object.assign({}, SW_MODES[mode].start);
    for (const k of flips) { await swPress(pg2, isPhone, tag, what + ' ' + k, '[data-act=' + k + ']'); st = flip(st, k); }
    swCheck(tag, what + ' before starting', mode, st, await pg2.evaluate(SW_READ));
    await swPress(pg2, isPhone, tag, what + ' start', '[data-act=start]');
    const G_ = await pg2.evaluate('({started:U.started,mode:G.mode.id,fang:G.huDiscard,must:G.mustHuDiscard,ming:G.mingPao,modeFang:G.mode.huDiscard,modeMust:G.mode.mustHuDiscard,modeMing:G.mode.mingPao,label:[...document.querySelectorAll(".chip")].map((c)=>c.textContent).filter((t)=>/放炮/.test(t)).join()})');
    started++;
    if (!G_.started || G_.mode !== mode) fail(tag, what + ': the game did not start as ' + mode + ': ' + JSON.stringify(G_));
    if (G_.fang !== st.fang || G_.modeFang !== st.fang) fail(tag, what + ': G.huDiscard is ' + G_.fang + ', the switch said ' + st.fang);
    if (st.fang && (G_.must !== st.must || G_.modeMust !== st.must)) fail(tag, what + ': G.mustHuDiscard is ' + G_.must + ', the switch said ' + st.must);
    if (G_.ming !== st.ming || G_.modeMing !== st.ming) fail(tag, what + ': G.mingPao is ' + G_.ming + ', the switch said ' + st.ming);
    if (!isPhone) { const want = st.fang ? (st.must ? '放炮必胡' : '可放炮') : '不放炮'; if (G_.label !== want) fail(tag, what + ': the table\'s tag says "' + G_.label + '", want "' + want + '"'); }
  }
  // keyboard (desktop): a switch is a button, Enter flips it, and the focus stays on it after the page is drawn again
  if (!isPhone) {
    await pg2.goto(URL); await pg2.waitForTimeout(250);
    for (const k of ['ming', 'must', 'fang']) {
      await pg2.focus('[data-act=' + k + ']'); await pg2.keyboard.press('Enter');
      const f = await pg2.evaluate('document.activeElement.dataset.act'); if (f !== k) fail(tag, 'after Enter on the ' + k + ' switch the focus is on ' + f);
    }
    const st = { fang: false, must: true, ming: false };
    swCheck(tag, 'after Enter on each switch', 'qidong', st, await pg2.evaluate(SW_READ));
    await pg2.focus('[data-act=fang]'); await pg2.keyboard.press('Space'); swCheck(tag, 'after Space on 放炮', 'qidong', { fang: true, must: true, ming: false }, await pg2.evaluate(SW_READ));
  }
  await ctx2.close();
  console.log(tag, JSON.stringify({ scrollsBy: info.scrolls, smallestHitArea: Math.min(...info.areas), smallestGap: +swMinGap.toFixed(2), startedGames: started }));
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  if (process.env.DEEP_ONLY) {            // DEEP_ONLY=1 node test/ui.js: only the deep stack gates, to try a layout change quickly
    for (const name of (process.env.BROWSERS || 'chromium').split(',')) { const browser = await pw[name].launch(); await deepGates(browser, name); await browser.close(); }
    console.log(fails.length ? '\n' + fails.length + ' failure(s):\n' + fails.join('\n') : '\ndeep stack gates passed'); process.exit(fails.length ? 1 : 0);
  }
  if (process.env.START_ONLY) {            // START_ONLY=1 node test/ui.js: only the start page switches
    for (const name of (process.env.BROWSERS || 'chromium').split(',')) { const browser = await pw[name].launch(); for (const [w, h] of PHONES) await startSwitches(browser, name, w, h, true); await startSwitches(browser, name, 1280, 800, false); await browser.close(); }
    console.log(fails.length ? '\n' + fails.length + ' failure(s):\n' + fails.join('\n') : '\nstart page checks passed'); process.exit(fails.length ? 1 : 0);
  }
  if (process.env.HUANG_ONLY) {            // HUANG_ONLY=1 node test/ui.js: only the 黄牌 sentence check
    for (const name of (process.env.BROWSERS || 'chromium').split(',')) { const browser = await pw[name].launch(); await huangSentence(browser, name); await browser.close(); }
    console.log(fails.length ? '\n' + fails.length + ' failure(s):\n' + fails.join('\n') : '\nhuang sentence check passed'); process.exit(fails.length ? 1 : 0);
  }
  for (const name of (process.env.BROWSERS || 'chromium').split(',')) {
    const browser = await pw[name].launch();
    for (const [w, h] of PHONES) await startSwitches(browser, name, w, h, true);
    await startSwitches(browser, name, 1280, 800, false);
    for (const [w, h] of PHONES) await dealer(browser, 'qidong', w, h, true);
    await dealer(browser, 'qidong', 1280, 800, false);
    for (const [w, h] of PHONES_3P) await dealer(browser, 'lengjiang', w, h, true);
    await dealer(browser, 'lengjiang', 1280, 800, false);
    for (const [w, h] of PHONES) await phone(browser, name, w, h, 'qidong');
    await deepGates(browser, name);
    await desktop(browser, name, 'qidong');
    await zimo(browser, 390, 700, true); await zimo(browser, 1280, 800, false);
    for (const mode of MODES_3P) {
      for (const [w, h] of PHONES_3P) await phone(browser, name, w, h, mode);
      await desktop(browser, name, mode);
      if (mode === 'lengjiang') { await settleFlow(browser, name, 390, 700); await huangSentence(browser, name); }
    }
    await melds(browser, 390, 700, true); await melds(browser, 1280, 800, false);
    await browser.close();
  }
  if (fails.length) { console.log('\n' + fails.length + ' failure(s):\n' + fails.join('\n')); process.exit(1); }
  console.log('\nall browser checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
