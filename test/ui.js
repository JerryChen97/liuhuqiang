// Browser tests: plays the game in real browser engines and checks the layout.
// Usage: node test/ui.js            (Chromium only)
//        BROWSERS=chromium,webkit node test/ui.js
//        DEEP_ONLY=1 DEEP_HANDS=300 node test/ui.js     (only the deep stack gates, with more random hands than the default 60)
//        HUANG_ONLY=1 node test/ui.js                   (only the 黄牌 sentence check)
//        PAO_ONLY=1 node test/ui.js                     (only the 跑牌自己决定 checks: start page switch, the question 要跑 X 吗？, whole games with the switch off)
//        START_ONLY=1 node test/ui.js                   (only the start page: the 放炮 / 放炮必胡 / 打明跑 switches)
//        HUWHY_ONLY=1 node test/ui.js                   (only the reason line under the 吃 / 碰 question when the card cannot be won)
//        RING_ONLY=1 node test/ui.js                    (only the focus rings of the start page under Tab / Shift+Tab)
//        ONLY=dealer,melds node test/ui.js              (only these parts of the full run, in their usual order: start, dealer, phone, deep, desktop, zimo, results, lengjiang, melds, pao, speed, huwhy, chi, facade, lizhi, curside, fly, land, turned, arrange, multi, saves, ring; any other name stops the run with exit code 1)
//        ONLY=deep DEEP_MODE=lengjiang node test/ui.js  (the deep stack gates of one rule set only: qidong or lengjiang; without DEEP_MODE both, as always)
//        ONLY=arrange ARR_MODE=qidong node test/ui.js   (the 理牌 checks of one rule set only, with the whole game played on that rule set: qidong or lengjiang; without ARR_MODE both, as always.
//                                                        CI runs the two halves of deep and of arrange as separate jobs: test/ui-shards.js)
//        GEOM_ONLY=1 node test/ui.js                    (only the geometry of the start page and the result pages, on the two tightest phones and the desktop; test/ui-notrim.js runs this with the squeeze of full-width punctuation off)
// Screenshots are written to test-output/. Exits 1 on any failure.
const pw = require('playwright');
require('./offline.js');                   // no web fonts from the network, and a watchdog
const path = require('path'), fs = require('fs');
const URL_PLAIN = 'file://' + path.resolve(process.env.SITE_DIR || path.join(__dirname, '..'), 'index.html');          // the page as a player opens it (the speed checks)
const URL = URL_PLAIN + '?speed=fast';          // ?speed=fast: the computers' moves wait as long as they did when these tests were timed (a page nobody chose a speed on waits 1.6 times as long)
const OUT = path.resolve(__dirname, '..', 'test-output');
const PHONES = [[390, 700], [375, 620], [360, 640], [414, 760], [430, 932]];
// GEOM_ONLY (test/ui-notrim.js) runs only these two: the stage of a phone is always 480 wide and 836 to 1100 high (fit() in ui.js), so lines wrap the same on every phone and only the height
// of the stage changes what is left over below them: 375x620 is the shortest stage (836), 360x640 the narrowest phone and the next shortest (853)
const GEOM_PHONES = [[375, 620], [360, 640]];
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
//  - the cards of a stack are drawn exactly DEEP_STEP = 42 stage px apart along the stack, on the phone as on the desktop (a card's head character reaches 40.5 px down, so
//    less would let the next card cover it; more is a different layout than the docs describe); a card that is lifted by being selected is left out.
//    stackGeo answers step 42 for every stack, and a lift of 0 for the stacks of 1 to 3 cards everywhere and for every stack on the desktop; only a 4-card stack on the phone is lifted.
//  - on the full table (20 discards and 5 melds a seat), on the phone sizes and on the desktop, the head character of every card of a 4-card stack, taken as the box 7..41 x 13..40.5
//    stage px of the card, is hit-tested on a grid: at most DEEP_COVER percent of it may lie under the bottom bar (or off the screen), under a tile or label of the table,
//    or under the next card of its own stack. The cards of the neighbouring columns are the cover the fan has always had (it overlaps its columns everywhere): they are not held
//    to DEEP_COVER, only to the ceiling DEEP_SIDE, set above what the fan does on these hands today (53% of the box; the PR #9 review counted ink and found 28% in the middle, 40% at the most).
//    This is still a box and not the ink of the character: how much of a glyph is hidden depends on the font of the machine, and the box does not.
//  - the STRESS table with a 4-card stack in the middle (a 4-card stack beside it), at the far left and at the far right of the fan: nothing of the table may
//    overlap it or reach below the top of the fan, and no card of it is painted over a discard or meld tile. Three players have 7 more cards.
const ENGINE_MODES = require('../engine.js').MODES, { stacksOf } = require('../stacks.js'), CARD_NAMES = '一二三四五六七八九十壹贰叁肆伍陆柒捌玖拾';
const DEEP_HANDS = +process.env.DEEP_HANDS || 60, DEEP_MIN = 600, DEEP_REFINE = 760, DEEP_STEP = 42, DEEP_COVER = 12, DEEP_SIDE = 60, DEEP_SIDE_FEW = 46;   // 60 random hands (about 4 in 10 have a 4-card stack)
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
const worst={bar:0,table:0,next:0,side:0,cards:0,maxg:0,sideFew:0,cardsFew:0};
const at=(e)=>{const mk=(u,v)=>{const p=document.createElement('i');p.style.cssText='position:absolute;display:block;width:0;height:0;left:'+u+'px;top:'+v+'px';e.appendChild(p);const r=p.getBoundingClientRect();p.remove();return [r.left,r.top]};const o=mk(0,0),a=mk(48,0),b=mk(0,200);return (u,v)=>[o[0]+(a[0]-o[0])*u/48+(b[0]-o[0])*v/200,o[1]+(a[1]-o[1])*u/48+(b[1]-o[1])*v/200]};
for(const hand of ${JSON.stringify(hands)}){const me=G.players[0];me.hand=hand.slice();U.sel=null;U.pending={type:'discard',opts:[0],resolve(){}};render();const bars=barsNow();
const by={};for(const e of document.querySelectorAll('.fan button'))(by[e.dataset.g]=by[e.dataset.g]||[]).push(e);
for(const g of Object.values(by)){worst.maxg=Math.max(worst.maxg,g.length);if(g.length!==4)continue;for(const e of g){const P=at(e),k=+e.dataset.k;let n=0,cb=0,ct=0,cn=0,cs=0;
if(k<3){const nx=g.find((x)=>+x.dataset.k===k+1),o=P(0,0),d=P(0,200),m=at(nx)(0,0),bx=(d[0]-o[0])/200,by2=(d[1]-o[1])/200,vN=((m[0]-o[0])*bx+(m[1]-o[1])*by2)/(bx*bx+by2*by2);cn=100*Math.max(0,40.5-vN)/27.7}
for(let u=7;u<=41;u+=4)for(const v of [13,16.5,20,23.5,27,30.5,34,37.5,40]){n++;const [x,y]=P(u,v);if(y>innerHeight-1||x<0||x>innerWidth-1||y<0){cb++;continue}const h=document.elementFromPoint(x,y);if(!h||h===e||e.contains(h))continue;
if(bars.some((b)=>b.contains(h)))cb++;else if(!h.closest('.fan button')&&st.contains(h)&&h!==st)ct++;else{const o=h.closest('.fan button');if(o&&o.dataset.g!==e.dataset.g)cs++}}
worst.bar=Math.max(worst.bar,100*cb/n);worst.table=Math.max(worst.table,100*ct/n);worst.next=Math.max(worst.next,cn);worst.side=Math.max(worst.side,100*cs/n);worst.cards++;if(Object.keys(by).length<=7){worst.sideFew=Math.max(worst.sideFew,100*cs/n);worst.cardsFew++}}}}
return worst})()`;
// area (px²) of the table's small tiles and meld labels that a hand card is painted over, on a 3 px grid
const TOUCH = `(()=>{let n=0;for(const e of document.querySelectorAll('#stage .t, #stage .lab2')){const r=e.getBoundingClientRect();for(let x=r.left+1.5;x<r.right;x+=3)for(let y=r.top+1.5;y<r.bottom;y+=3)if(document.elementsFromPoint(x,y).some((o)=>o.matches('.fan button')))n++}return n*9})()`;
// the desktop table: area (px², 3 px grid) of everything that lies round the fan that a hand card is painted over, by kind (TOUCH_DESK_SEL): the tiles of the melds and of the
// discards (every seat's; the player's own lie left and right of the fan), the meld labels, the card in the middle of the table (the one just flipped or played, which ends 5 px
// above the fan), the message, the deck, the hint box of the waits (听牌) and its small tiles, the round buttons, the small grey words and the gold numbers. With no card picked,
// and with the top card of each stack picked in turn (a picked card rises 28 px); the most of these. It also counts what each selector matches (with no card picked): a selector
// that matches nothing checks nothing, so deepGate fails when one of the kinds it expects on the table is not there (the deck needs cards in G.deck; the hint box needs a hand
// that waits, DEEP_TING below).
const TOUCH_DESK_SEL = { meld: '#stage .md .s', discard: '#stage .ds .s', label: '#stage .lab', cur: '#stage .s.hl:not(button)', message: '#stage [aria-live]:not(.tgp)', deck: '#stage .s.bk', ting: '#stage .tgp', tingTile: '#stage .tgp .t', button: '#stage .seal', words: '#stage .mut', gold: '#stage b.gold' };
const TOUCH_DESK = `(()=>{const SEL=${JSON.stringify(TOUCH_DESK_SEL)},by={},n={};
const area=(first)=>{let all=0;for(const k in SEL){const es=document.querySelectorAll(SEL[k]);if(first)n[k]=es.length;let c=0;for(const e of es){const r=e.getBoundingClientRect();for(let x=r.left+1.5;x<r.right;x+=3)for(let y=r.top+1.5;y<r.bottom;y+=3)if(document.elementsFromPoint(x,y).some((o)=>o.matches('.fan button')))c++}by[k]=Math.max(by[k]||0,c*9);all+=c*9}return all};
const st=stacksOf(G.players[0].hand);U.sel=null;render();let most=area(true);st.forEach((g,gi)=>{U.sel={g:gi,k:0,t:g[0]};render();most=Math.max(most,area())});U.sel=null;render();
return {most,by,n,cur:n.cur,stacks:st.length}})()`;
// a hand that waits on the STRESS table (desktop), so that the hint box is drawn beside the fan: 二七十 四五六 壹贰 捌捌 九 (and 肆伍陆 拾拾拾 with three players); playing 九
// leaves 壹贰 waiting for 叁 with 捌捌 as the pair the 跑 on the table asks for. The engine answers about waits only for a hand with the right number of cards (Game.ting), so
// the player keeps the first meld of STRESS alone (the 跑, given the 起胡 line): 4 + 11 cards, 4 + 17 with three players. The other seats keep their full rows, and 叁 is taken
// out of the discards so that some are left to come.
const DEEP_TING = { 4: '二七十四五六壹贰捌捌九', 3: '二七十四五六壹贰捌捌九肆伍陆拾拾拾' };
const DEEP_TING_SET = (hand) => `(()=>{const me=G.players[0];me.hand=${JSON.stringify(hand)};me.melds=[me.melds[0]];me.melds[0].hu=G.minHu;me.passedHu=0;for(const pl of G.players)pl.discards=pl.discards.filter((t)=>t!==12);U.sel=null;U.pending={type:'discard',opts:me.hand.map((c,t)=>c?t:-1).filter((t)=>t>=0),resolve(){}};render();return document.querySelector('#stage .tgp')?document.querySelector('#stage .tgp').textContent:null})()`;
// the cards of the STRESS hands are named as in CARD_NAMES: [where, hand by number of players, the stack sizes the hand must have]. In the middle: 4 cards, with another
// 4-card stack beside it; at the far left and at the far right of the fan: a 4-card stack, with at least 6 (8 with three players) columns
const DEEP_EDGES = [
  ['in the middle', { 4: '一三七七八八九九十叁叁伍伍捌', 3: '一二三四四六八九十十壹贰肆肆伍伍陆柒捌玖拾' }, (l) => l.length % 2 === 1 && l[(l.length - 1) / 2] === 4 && (l[(l.length - 1) / 2 - 1] === 4 || l[(l.length + 1) / 2] === 4)],
  ['at the far left', { 4: '一一二三六六十肆伍柒柒捌玖玖', 3: '二二三三四四五五七八壹叁叁叁伍伍柒捌捌拾拾' }, (l) => l[0] === 4 && l.length >= 6],
  ['at the far right', { 4: '一三三六六九十十壹肆伍陆柒玖', 3: '一一二四四五六七八十壹壹壹贰贰陆陆捌玖玖拾' }, (l) => l[l.length - 1] === 4 && l.length >= 6]];
const toHand = (names) => { const h = Array(20).fill(0); for (const c of names) h[CARD_NAMES.indexOf(c)]++; return h; };
async function deepGate(browser, name, w, h, mode) {
  const desk = w === 1280, sfx = mode.id === 'qidong' ? '' : '-' + mode.id;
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
  // the head character of a card reaches 40.5 px down: the next card of the stack starts exactly DEEP_STEP below (the phone as well as the desktop; 40 would put the next card
  // over the foot of the character, 44 would move the stacks apart from what the gates below were measured on). Tolerance 0.05 stage px on the desktop, 0.1 on the scaled phone stage.
  const smin = Math.min(...res.map((r) => r.smin)), smax = Math.max(...res.map((r) => r.smax)), tol = desk ? 0.05 : 0.1;
  if (Math.abs(smin - DEEP_STEP) > tol || Math.abs(smax - DEEP_STEP) > tol) fail(tag, 'cards of a stack are ' + smin.toFixed(2) + ' to ' + smax.toFixed(2) + ' stage px apart, want exactly ' + DEEP_STEP + (smin < DEEP_STEP ? ' (less hides the foot of a head character)' : ''));
  // stackGeo, asked directly: [step, lift] of a stack of n cards standing a degrees off the middle of the fan. The step is 42 for every stack. The lift is 0 for 1, 2 and 3 cards,
  // everywhere, and for every stack on the desktop; a 4-card stack on the phone is lifted (written as "more than 5 and less than 60 stage px": the numbers themselves are set by the
  // gates below)
  const geo = await pg.evaluate('[1,2,3,4].map((n)=>[0,9.5,19,28.5].map((a)=>stackGeo(n,a)))');
  geo.forEach((row, i) => row.forEach(([step, lift], j) => {
    const what = 'stackGeo(' + (i + 1) + ', ' + [0, 9.5, 19, 28.5][j] + ') answers [' + step + ', ' + lift + ']';
    if (step !== DEEP_STEP) fail(tag, what + ': the step must be ' + DEEP_STEP);
    if (desk || i < 3) { if (lift !== 0) fail(tag, what + ': a stack of ' + (i + 1) + ' card(s) ' + (desk ? 'on the desktop' : 'on the phone') + ' is not lifted'); }
    else if (!(lift > 5 && lift < 60)) fail(tag, what + ': a 4-card stack on the phone is lifted by more than 5 and less than 60 stage px');
  }));
  // the table around the stacks: the stress table, with the hands of DEEP_EDGES in turn
  await pg.evaluate(STRESS);
  const edges = DEEP_EDGES.map(([where, hs, shape]) => [where, toHand(hs[mode.n]), shape]);
  for (const [where, hand, shape] of edges) {
    const l = stacksOf(hand).map((g) => g.length);
    if (!shape(l)) fail(tag, 'the STRESS hand ' + where + ' should have its 4-card stack there; its stacks are ' + l.join(' '));
  }
  const glyph = await pg.evaluate(GLYPH(hands.concat(edges.map((e) => e[1]))));
  if (glyph) {
    for (const [what, label] of [['bar', 'the bottom bar'], ['table', 'a discard, meld or label above it'], ['next', 'the next card of its stack']])
      if (glyph[what] > DEEP_COVER) fail(tag, 'the head character of a card in a 4-card stack is ' + glyph[what].toFixed(0) + '% under ' + label + ' (more than ' + DEEP_COVER + '%)');
    // the neighbouring column is the one cover this file lets happen (the fan overlaps its columns everywhere, as it always did), so it only has a ceiling: the most the fan does on these
    // hands today is 53% of the head box (the box is the glyph's whole box, so that is far more than the ink: the PR #9 review counted ink and found 28% in the middle, 40% at the most),
    // and the ceiling leaves a few points to spare. A fan that stands its columns closer together goes through it.
    if (glyph.side > DEEP_SIDE) fail(tag, 'the head character of a card in a 4-card stack is ' + glyph.side.toFixed(0) + '% under a card of the neighbouring column (more than ' + DEEP_SIDE + '%)');
    // a fan of at most 7 columns stands them at its widest step (ui.js fanHtml: 9.5 degrees; with more columns the step is 58 / (columns - 1), under 9.5), and there the most
    // is 37% on the phones and 41% on the desktop (both rule sets; 祁东 the same with 300 hands). The ceiling above is set by the fans of more columns (冷江: 53%) and lets a
    // widest step of 7.5 through (then 52 to 57% on every size); this one does not.
    if (glyph.sideFew > DEEP_SIDE_FEW) fail(tag, 'in a fan of at most 7 columns the head character of a card in a 4-card stack is ' + glyph.sideFew.toFixed(0) + '% under a card of the neighbouring column (more than ' + DEEP_SIDE_FEW + '%: the columns stand closer than 9.5 degrees)');
    if (!glyph.cardsFew) fail(tag, 'no 4-card stack in a fan of at most 7 columns was tested for its head character');
    if (glyph.maxg > 4) fail(tag, 'a stack of ' + glyph.maxg + ' cards on the full table');
    if (!glyph.cards) fail(tag, 'no card of a 4-card stack was tested for its head character');
  }
  const touch = [], touchDesk = [];
  // the desktop table, TOUCH_DESK: every kind in `kinds` must be on the table (a selector that matches nothing checks nothing), and no hand card may be painted over any of it
  const deskCheck = async (what, kinds) => {
    const d = await pg.evaluate(TOUCH_DESK); touchDesk.push(d.most);
    if (d.cur !== 1) fail(tag, 'the STRESS table should have one card in the middle of the table, found ' + d.cur);
    for (const k of kinds) if (!d.n[k]) fail(tag, what + ': nothing on the table matches ' + TOUCH_DESK_SEL[k] + ' (' + k + '), so the check that no hand card is painted over it checks nothing');
    const hit = Object.keys(d.by).filter((k) => d.by[k]);
    if (d.most || hit.length) fail(tag, 'a hand card (' + what + '; no card picked, or the top card of a stack picked) is painted over ' + hit.map((k) => d.by[k] + ' px² of ' + k + ' (' + TOUCH_DESK_SEL[k] + ')').join(', '));
    return d;
  };
  const DESK_KINDS = ['meld', 'discard', 'label', 'cur', 'message', 'deck', 'button', 'words', 'gold'];
  for (const [where, hand] of edges) {
    await pg.evaluate(`(()=>{const me=G.players[0];me.hand=${JSON.stringify(hand)};U.sel=null;${desk ? 'if(!G.deck.length)G.deck=[0,1,2];' : ''}render()})()`);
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
    if (desk) await deskCheck('a 4-card stack ' + where + ' of the fan', DESK_KINDS);          // the desktop table as well: there the fan stands in the middle, with the player's melds and discards left and right of it; nothing of the table is covered today (0 px²)
  }
  if (desk) { // once more with a hand that waits: the hint box of the waits is drawn right of the fan, and must be there to be checked
    const box = await pg.evaluate(DEEP_TING_SET(toHand(DEEP_TING[mode.n])));
    if (!box || box.indexOf('听') < 0) fail(tag, 'the hand of DEEP_TING should wait and have the hint box drawn; the box reads ' + JSON.stringify(box));
    const d = await deskCheck('a hand that waits, with the hint box', DESK_KINDS.concat(['ting', 'tingTile']));
    if (d.stacks < 5) fail(tag, 'the hand of DEEP_TING stands in ' + d.stacks + ' stacks, want 5 or more (a fan too narrow to reach the hint box would test nothing)');
    await pg.screenshot({ path: path.join(OUT, name + '-desktop' + sfx + '-deep-ting.png') });
  }
  touch.filter(([, a]) => a).forEach(([where, a]) => fail(tag, 'a 4-card stack ' + where + ' of the fan is painted over ' + a + ' px² of the discards or melds above it'));
  const pct = (x) => Math.round(x);
  console.log(tag, JSON.stringify({ hands: res.length, with4, minTapArea: worst.min, below: low.length, hidden: hid.length, maxStack: Math.max(...res.map((r) => r.maxg)), stepMin: +smin.toFixed(2), stepMax: +smax.toFixed(2), lift: +lift.toFixed(2), touch: touch.map((x) => x[1]).join('/'), glyph: 'bar ' + pct(glyph.bar) + '% table ' + pct(glyph.table) + '% next ' + glyph.next.toFixed(1) + '% side ' + glyph.side.toFixed(1) + '% (' + glyph.cards + ' cards), at most 7 columns ' + glyph.sideFew.toFixed(1) + '% (' + glyph.cardsFew + ' cards)', touchDesk: touchDesk.join('/') }));
  await ctx.close();
}
// DEEP_MODE=qidong|lengjiang: only that rule set's pass. Every call of deepGate deals its hands from a seed of its own (the window and the number of players), so a pass alone
// tests the same hands as in the full run. Any other value stops the run: it would run nothing and still say "passed".
const DEEP_MODE = process.env.DEEP_MODE || '';
if (DEEP_MODE && !Object.prototype.hasOwnProperty.call(ENGINE_MODES, DEEP_MODE)) { console.error('DEEP_MODE=' + DEEP_MODE + ' is no rule set. The rule sets: ' + Object.keys(ENGINE_MODES).join(', ')); process.exit(1); }
async function deepGates(browser, name) {
  for (const mode of Object.values(ENGINE_MODES)) {
    if (DEEP_MODE && mode.id !== DEEP_MODE) continue;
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
const mingtang={names:[{id:'honghu',name:'红胡',kind:'x2'},{id:'sanshihu',name:'大卡胡',kind:'hundred'},{id:'zimo',name:'自摸',kind:'x2'},{id:'haidi',name:'海底胡',kind:'x2'}],x:200};
G.players.forEach((p,i)=>{p.score=[-10,112,99][i]});
U.result={type:'win',winner:1,h:{card:16,groups,hu:30},src:'discard',from:N-1,xing:null,unit:200,pays:[0,200,-100],mingtang};
U.match={hu:[-10,112,99],a:[0,120,110],final:[-230,130,100]};render();})()`;
// 'result' on the result page, else the type of the question the player is being asked ('' when none): read through window.__app (facade.js), as new checks do
const state = (pg) => pg.evaluate("(({ screen, ask }) => screen === 'result' ? 'result' : (ask ? ask.type : ''))(__app.state())");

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
    // one line: the text needs no more room than the row has, give or take half a screen pixel (the desktop row is exactly as wide as its text, the phone rows have 10 px and more to spare,
    // so anything the half pixel lets through is under half a pixel too wide, and with a whole pixel of give a row that wraps by 0.9 px passed). The row's height depends on the fonts, so it
    // is not used for this; it only tells how many lines a row that does wrap takes (the row's height over the height of the one-line copy)
    out.rowWidth = v(row.getBoundingClientRect().width); out.fits = probe().width <= row.getBoundingClientRect().width + 0.5;
    out.lines = Math.round(row.getBoundingClientRect().height / probe().height);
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
    // Both rows stay on one line, the worst one too (a column that is 20 px too narrow wraps it). Except 冷江 on the phone: its worst row (-999, 死手, 明跑: a state the test builds
    // by hand) is 209 px of text in the 160 px column and goes on to a second line today; that is taken as it is, with a ceiling of two lines.
    const maxLines = name.indexOf('+12') < 0 && fp && isPhone ? 2 : 1;
    if (maxLines === 1 && !x.fits) fail(tag, name + ': the score row wraps (its text needs ' + x.width + ' px, the row is ' + x.rowWidth + ' px wide)');
    if (x.lines > maxLines) fail(tag, name + ': the score row takes ' + x.lines + ' lines, at most ' + maxLines + ' (its text needs ' + x.width + ' px, the row is ' + x.rowWidth + ' px wide)');
    console.log(tag, name, 'row text ' + x.width + ' px in a ' + x.rowWidth + ' px row, ' + x.lines + ' line' + (x.lines > 1 ? 's' : ''));
  }
  await ctx.close();
}

async function phone(browser, name, w, h, mode, pao) {         // pao === false: the whole game with 跑牌自动进行 switched off on the start page
  const sfx = (mode === 'qidong' ? '' : '-' + mode) + (pao === false ? '-paooff' : ''), tag = name + ' ' + w + 'x' + h + (mode === 'qidong' ? '' : ' ' + mode) + (pao === false ? ' 跑牌自己决定' : '');
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(500);
  if (!(await pg.evaluate('U.phone'))) fail(tag, 'portrait layout not active');
  if (mode !== 'qidong') await pg.tap('[data-mode=' + mode + ']');
  await checkPanel(pg, tag, 'start page');
  if (pao === false) await pg.tap('[data-act=paoauto]');
  await pg.tap('[data-act=start]'); await pg.evaluate('U.fast=true');
  if (await pg.evaluate('G.mode.id') !== mode) fail(tag, 'started the wrong rule set');
  if ((await pg.evaluate('G.paoAuto')) !== (pao !== false)) fail(tag, 'the game has paoAuto ' + (await pg.evaluate('G.paoAuto')) + ' after starting with the switch ' + (pao === false ? 'off' : 'on'));
  let plays = 0, swipes = 0, rounds = 0, minArea = 1e9, shot = false, paos = 0;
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
    else if (st === 'pao') { if (pao !== false) fail(tag, 'asked 要跑 吗？ with 跑牌自动进行 on'); await pg.tap(paos++ % 2 ? '[data-act=pass]' : '[data-act=pao]'); }          // 跑 and 过 by turns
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
  console.log(tag, JSON.stringify({ rounds, plays, swipes, minTapArea: minArea, handGlyphPx: m.handGlyphPx, tileGlyphPx: m.tileGlyphPx, buttonPx: m.minSealPx }) + (pao === false ? ' 问跑 ' + paos + ' 次' : ''));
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
    ['祁东 (scored by 囤 × 番)', 'qidong', 0, 1, () => plain]
  ];
  for (const [what, mode, penalty, dealer, want] of cases) {
    const r = await say(mode, penalty, dealer);
    if (r.text !== want(r.dealer)) fail(tag, what + ': the page says ' + JSON.stringify(r.text) + ', want ' + JSON.stringify(want(r.dealer)));
  }
  // 未听罚符 (祁东): seat 1 was waiting, the other three were not. The sentence names the rule, the table marks who was waiting and has everybody's change.
  const t = await pg.evaluate(() => {
    setSeats(4); U.started = true; G = new Game(io, { mode: 'qidong', xingBonus: 1 }); U.pending = null; U.chooser = false; U.match = null; G.dealer = 0;
    U.result = { type: 'huang', pays: [-1, 3, -1, -1], ting: [false, true, false, false] }; render();
    const p = [...document.querySelectorAll('.panel p')].map((e) => e.textContent).find((x) => x.indexOf('牌墩摸完') === 0);
    return { text: p || null, rows: [...document.querySelectorAll('.panel tbody tr')].map((tr) => [...tr.children].map((td) => td.textContent)), names: NAMES.slice(0, 4) };
  });
  const tText = plain + '未听罚符：没听牌的给每家听牌的各 1 分。', tRows = t.names.map((n, i) => [n + (i === 1 ? ' 听牌' : ''), i === 1 ? '+3' : '-1', '0']);
  if (t.text !== tText) fail(tag, '祁东 未听罚符: the page says ' + JSON.stringify(t.text) + ', want ' + JSON.stringify(tText));
  if (JSON.stringify(t.rows) !== JSON.stringify(tRows)) fail(tag, '祁东 未听罚符: the table is ' + JSON.stringify(t.rows) + ', want ' + JSON.stringify(tRows));
  console.log(tag, 'checked ' + (cases.length + 1) + ' cases');
  await ctx.close();
}
// A 放炮罚 match that reaches 100 胡: the result page shows the settlement and the button says 下一盘; the click settles
// the match (scores back to zero, the settled result booked) before the next hand starts.
// The page's random numbers (the first dealer, every shuffle, the computers' ties) come from SETTLE_SEED, written out on the last line: the same hands every run. Unseeded, a
// run whose first six or so hands were all drawn (a 冷江 hand is drawn about 3 times in 10 with these answers) ran out of steps before any win (the daily run of Dec 20),
// when the steps were counted for the whole run.
// SETTLE_SEED=5261 deals seven drawn hands before the first win.
const SETTLE_SEED = process.env.SETTLE_SEED ? +process.env.SETTLE_SEED : 20261208;
async function settleFlow(browser, name, w, h) {
  const tag = name + ' ' + w + 'x' + h + ' lengjiang match settlement';
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.addInitScript(`(()=>{let s=${SETTLE_SEED};Math.random=()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296}})()`);
  await pg.goto(URL); await pg.waitForTimeout(500);
  await pg.tap('[data-mode=lengjiang]'); await pg.tap('[data-act=start]');
  await pg.evaluate('U.fast=true;G.players.forEach((p)=>{p.score=99})'); // the first win ends the match
  // the steps are counted per hand (a drawn hand plays the whole deck: about 250 steps here), so a few drawn hands before the first win no longer use up the budget of the run
  let done = false, hands = 0, steps = 0;
  for (; !done && hands < 12 && steps < 600; steps++) {
    const st = await state(pg);
    if (st === 'result') {
      hands++; steps = -1;
      const r = await pg.evaluate("(({result})=>({type:result.type,match:result.match,label:document.querySelector('[data-act=next]').textContent,cols:document.querySelectorAll('.panel thead th').length}))(__app.state())");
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
        // a drawn hand costs the dealer 10 胡息, and a dealer who drew twice could win the next hand with too little to reach 100: back to 99 for the next hand
        await pg.evaluate('G.players.forEach((p)=>{p.score=99})');
        await pg.tap('[data-act=next]');
      }
    }
    else if (st === 'discard') await pg.evaluate('__app.answer(__app.state().ask.options[0])');      // the same answers as before, now through the page's buttons
    else if (st === 'hu' || st === 'peng') await pg.evaluate('__app.answer(' + (st === 'hu') + ')');
    else if (st === 'chi') await pg.evaluate('__app.answer(null)');
    await pg.waitForTimeout(60);
  }
  if (!done) fail(tag, (steps >= 600 ? 'hand ' + (hands + 1) + ' did not end within 600 steps' : 'no hand ended with a win in ' + hands + ' hand(s)') + ' (SETTLE_SEED=' + SETTLE_SEED + ' plays these hands again)');
  console.log(tag, JSON.stringify({ hands, done, seed: SETTLE_SEED }));
  await ctx.close();
}

// Result page wording. A win on the winner's own flip (src not 'discard', from === winner) reads 自摸, never
// 自己翻出; a win on someone else's flip stays "X 翻出", on a discard "X 放炮". 囤 × 番 (祁东) names the payers, 放炮罚 (冷江)
// does not and adds （堂出） to someone else's flip. The endings are written out here, per rule set. The results come from all-computer
// rounds, one of each kind (winner is the player / a computer), so src, from and winner are what the engine produces.
const RESULT_ENDINGS = {
  qidong: (from) => ({ discard: from + ' 放炮，一人付三份', own: '自摸，三家各付一份', other: from + ' 翻出，三家各付一份' }),
  lengjiang: (from) => ({ discard: from + ' 放炮', own: '自摸', other: from + ' 翻出（堂出）' })
};
// One result of each kind of win a rule set has (own flip / another's flip / a discard, won by the player / by a computer), taken from all-computer rounds of the page's own engine;
// run in the page. Leaves a game of that rule set as G.
const COLLECT_WINS = async (mode) => {
  const m = MODES[mode]; setSeats(m.n); U.started = true; U.result = null; U.pending = null;
  G = new Game({ askHu: async () => true, askPeng: async () => true, askChi: async (p, c, plans) => AI.chi(G.players[p], c, plans), askDiscard: async (p, opts) => AI.discard(G.players[p], opts), event: async () => {} }, { mode, xingBonus: 1 });
  const found = {}, KINDS = 6;
  for (let i = 0; i < 4000 && Object.keys(found).length < KINDS; i++) {
    const r = await G.playRound(); if (r.type !== 'win' || r.h.opening || r.winners) continue;      // an opening 3 提 (祁东) has its own line and its own check (qidongScorePages); so has a discard that several win (一炮多响: multiPages)
    const k = (r.src === 'discard' ? 'discard' : r.from === r.winner ? 'own flip' : 'other flip') + (r.winner === 0 ? ' won by you' : ' won by a computer');
    if (!found[k]) found[k] = JSON.parse(JSON.stringify(r));
  }
  return found;
};
async function zimo(browser, w, h, isPhone) {
  const tag = browser.browserType().name() + ' zimo ' + (isPhone ? 'phone ' : 'desktop ') + w + 'x' + h;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: isPhone, hasTouch: isPhone });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(300);
  const seen = [];
  for (const mode of ['qidong', 'lengjiang']) {
    const got = await pg.evaluate(COLLECT_WINS, mode);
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

// 祁东 囤 × 番 on the result page. 1. Every win COLLECT_WINS found: the page spells the sum out (胡息 = 囤, the 醒, each 名堂 with its 番, (囤 + 醒) × 番 = one share,
// who pays how much), and its numbers are worked out here again from the hand (囤 from the 胡息, the 醒 from the cards, the 番 from the 名堂 table written out below), not read
// from the result. 2. A page with everything on it at once (seven 门子, two 名堂, a 醒 that counts, a discard): the three lines word for word, the numbers from the page's own
// engine. 3. An opening 3 提 played through the real question: the player is asked, presses 胡, and the result page has no winning card to name. Returns the pages looked at.
const QD_FAN = { 天胡: 5, 地胡: 5, 黑胡: 5, 大红: 5, 一点红: 3, 全大: 3, 全小: 3, 碰碰胡: 3, 两立直: 2, 自摸: 2 };
const QD_READ = () => { const d = document.querySelector('.ov .qd'), ov = document.querySelector('.ov'); if (!d) return null; const rows = [...ov.querySelectorAll('tbody tr')].map((tr) => +tr.children[1].textContent);
  return { data: [+d.dataset.hu, +d.dataset.tun, +d.dataset.xing, +d.dataset.fan, +d.dataset.unit], chips: [...d.querySelectorAll('.mtn')].map((e) => e.textContent), lines: [...d.children].map((e) => e.textContent), rows, line: ov.querySelector('h2 + .mut').textContent, all: ov.textContent, names: NAMES.slice() }; };
async function qidongScorePages(pg, tag, got) {
  let pages = 0;
  for (const k of Object.keys(got)) {
    const r = got[k], v = await pg.evaluate((r) => { U.result = r; U.match = null; U.chooser = false; render(); }, r).then(() => pg.evaluate(QD_READ)), what = '祁东 ' + k;
    if (!v) { fail(tag, what + ': the result page has no 囤 × 番 block'); continue; }
    const cards = [].concat(...r.h.groups.map((g) => g.cards)), reds = cards.filter((t) => [1, 6, 9].indexOf(t % 10) >= 0).length;
    const tun = Math.floor((r.h.hu - 3) / 3), xing = cards.filter((t) => t === r.xing.card).length;
    const fan = v.chips.reduce((a, c) => { const m = /^(\S+) (\d+) 番$/.exec(c); if (!m || QD_FAN[m[1]] !== +m[2]) fail(tag, what + ': 名堂 chip "' + c + '" is not a 名堂 of the table with its 番'); return a + (m ? +m[2] : 0); }, 0) || 1;
    const unit = (tun + xing) * fan;
    const wantChips = [].concat(reds === 0 ? ['黑胡 5 番'] : [], reds >= 10 ? ['大红 5 番'] : [], reds === 1 ? ['一点红 3 番'] : [], cards.every((t) => t >= 10) ? ['全大 3 番'] : [], cards.every((t) => t < 10) ? ['全小 3 番'] : [], r.h.groups.filter((g) => !(g.cards.length >= 3 && g.cards.every((t) => t === g.cards[0]))).every((g, i) => i === 0 && g.cards.length === 2 && g.cards[0] === g.cards[1]) ? ['碰碰胡 3 番'] : [], r.src === 'self' && !v.chips.some((c) => c.indexOf('天胡') === 0 || c.indexOf('地胡') === 0) ? ['自摸 2 番'] : []), di = v.chips.filter((c) => c.indexOf('天胡') === 0 || c.indexOf('地胡') === 0 || c.indexOf('两立直') === 0);      // these three depend on the round, not on the hand
    if (JSON.stringify(v.chips.filter((c) => di.indexOf(c) < 0)) !== JSON.stringify(wantChips)) fail(tag, what + ': the page lists ' + JSON.stringify(v.chips) + ', the hand (' + reds + ' red cards, ' + r.src + ') has ' + JSON.stringify(wantChips) + ' besides 天胡 / 地胡 / 两立直');
    if (JSON.stringify(v.data) !== JSON.stringify([r.h.hu, tun, xing, fan, unit])) fail(tag, what + ': the page works with [胡息, 囤, 醒, 番, 一份] ' + JSON.stringify(v.data) + ', worked out here ' + JSON.stringify([r.h.hu, tun, xing, fan, unit]));
    if (r.unit !== unit) fail(tag, what + ': the engine says one share is ' + r.unit + ', worked out here ' + unit);
    const calc = (xing ? '(' + tun + ' + ' + xing + ')' : tun + ' 囤') + ' × ' + fan + ' 番 = ' + unit + '　' + (r.src === 'discard' ? v.names[r.from] + ' 付 ' + 3 * unit + ' 分（' + unit + ' × 3）' : '每家付 ' + unit + ' 分');
    if (v.lines[2] !== calc) fail(tag, what + ': the sum reads "' + v.lines[2] + '", want "' + calc + '"');
    if (v.lines[0].indexOf('合计 ' + r.h.hu + ' 胡息 = ' + tun + ' 囤') !== 0 || v.lines[0].indexOf('中 ' + xing + ' 张' + (xing ? ' +' + xing + ' 囤' : '')) < 0) fail(tag, what + ': the first line reads "' + v.lines[0] + '"');
    if (!v.chips.length && v.lines[1] !== '名堂 没有，算 1 番') fail(tag, what + ': without a 名堂 the second line reads "' + v.lines[1] + '"');
    const rows = v.rows.map((x, i) => (r.src === 'discard' ? (i === r.winner ? 3 * unit : i === r.from ? -3 * unit : 0) : i === r.winner ? 3 * unit : -unit));
    if (JSON.stringify(v.rows) !== JSON.stringify(rows) || v.rows.reduce((a, b) => a + b, 0) !== 0) fail(tag, what + ': the table shows ' + JSON.stringify(v.rows) + ' for this round, want ' + JSON.stringify(rows));
    pages++;
  }
  // everything at once. The numbers come from the engine in the page (qidongScore), the sentences are written out here: 9 胡 = 2 囤, 一 twice in the hand, 地胡 + 一点红 = 8 番
  const v = await pg.evaluate(() => {
    const groups = [{ kind: 'ti', cards: [12, 12, 12, 12], hu: 12 }, { kind: 'pao', cards: [13, 13, 13, 13], hu: 9 }, { kind: 'seq', cards: [0, 1, 2], hu: 3 }, { kind: 'jiao', cards: [0, 10, 10], hu: 0 }, { kind: 'seq', cards: [2, 3, 4], hu: 0 }, { kind: 'seq', cards: [3, 4, 5], hu: 0 }, { kind: 'pair', cards: [7, 7], hu: 0 }];
    const h = { card: 2, groups, hu: 9 }, qd = qidongScore(h, { src: 'discard', di: true, xing: 2, xingBonus: 1 });
    G = new Game(io, { mode: 'qidong', xingBonus: 1 }); G.players.forEach((p, i) => { p.score = [1234, -567, 890, -1557][i]; });
    U.pending = null; U.chooser = false; U.match = null;
    U.result = { type: 'win', winner: 0, h, src: 'discard', from: 3, xing: { card: 0, count: 2, fromDeck: true }, unit: qd.unit, pays: [3 * qd.unit, 0, 0, -3 * qd.unit], mingtang: null, qd }; render();
  }).then(() => pg.evaluate(QD_READ));
  const want = ['合计 9 胡息 = 2 囤　翻醒 一，中 2 张 +2 囤', '名堂 地胡 5 番 一点红 3 番 共 8 番', '(2 + 2) × 8 番 = 32　' + (v ? v.names[3] : '') + ' 付 96 分（32 × 3）'];
  if (!v || JSON.stringify(v.lines) !== JSON.stringify(want)) fail(tag, '祁东 full page: the three lines read ' + JSON.stringify(v && v.lines) + ', want ' + JSON.stringify(want));
  if (v && JSON.stringify(v.rows) !== '[96,0,0,-96]') fail(tag, '祁东 full page: the table shows ' + JSON.stringify(v.rows) + ', want [96,0,0,-96]');
  await checkPanel(pg, tag, '祁东 full 囤 × 番 page'); pages++;
  // opening 3 提, through the real question: the engine's check is given the player's seat a hand of 一一一一 三三三三 四四四四 二 七 (the cards on the table stay as dealt).
  // The deal is seeded: on a random deal the dealer (a computer) can hold a 天胡, or a computer before the player a 3 提 / 5 坎 of its own, and win before the player is asked.
  // With this seed nobody else can win at the deal; Math.random is the real one again afterwards.
  await pg.evaluate(() => {
    window.__realRandom = Math.random; let seed = 20261209;
    Math.random = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    setSeats(4); U.started = true; U.result = null; U.pending = null; U.match = null; G = new Game(io, { mode: 'qidong', xingBonus: 1 }); G.dealer = 1;
    const real = openingHu; window.__realOpeningHu = real;
    openingHu = (pl) => (pl === G.players[0] ? real({ hand: [4, 1, 4, 4, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }) : real(pl));
    loop();
  });
  const asked = await pg.waitForFunction("U.pending && U.pending.type === 'hu' && U.pending.h.opening === '3ti'", null, { timeout: 15000 }).then(() => true, () => false);
  if (!asked) fail(tag, '祁东 opening 3 提: the player was not asked whether to win (state: ' + await state(pg) + ', ' + await pg.evaluate("U.result ? 'seat ' + U.result.winner + ' won, ' + (U.result.h && U.result.h.opening || 'on a card') : ''") + ')');
  else {
    const q = await pg.evaluate(() => ({ text: document.getElementById('stage').textContent, hu: !!document.querySelector('[data-act="hu"]:not([disabled])'), pass: !!document.querySelector('[data-act="pass"]:not([disabled])') }));
    if (q.text.indexOf('起手 3 提，直接胡（天胡），27 胡息') < 0 || !q.hu || !q.pass) fail(tag, '祁东 opening 3 提: the question does not read 起手 3 提，直接胡（天胡），27 胡息 with 胡 and 过 to press: ' + JSON.stringify({ hu: q.hu, pass: q.pass }));
    if (q.text.indexOf('undefined') >= 0) fail(tag, '祁东 opening 3 提: the table says "undefined" while the question is up');
    await checkPanel0(pg, tag);
    await pg.evaluate(() => document.querySelector('[data-act="hu"]').click());
    await pg.waitForFunction('U.result', null, { timeout: 15000 }).catch(() => {});
    // the table's line for the win (the top bar on the phone) names the opening hand, not a card: no card was played or flipped
    const said = await pg.evaluate(() => U.msg.replace(/<[^>]*>/g, ''));
    if (said !== '你 胡 起手 3 提') fail(tag, '祁东 opening 3 提: the table says "' + said + '" for the win, want "你 胡 起手 3 提"');
    const o = await pg.evaluate(QD_READ);
    if (!o) fail(tag, '祁东 opening 3 提: no result page after pressing 胡');
    else {
      if (o.line !== '起手 3 提，直接胡 · 三家各付一份') fail(tag, '祁东 opening 3 提: the result line reads "' + o.line + '"');
      if (o.chips.indexOf('天胡 5 番') !== 0 || o.chips.some((c) => c.indexOf('地胡') === 0 || c.indexOf('自摸') === 0)) fail(tag, '祁东 opening 3 提: the 名堂 are ' + JSON.stringify(o.chips) + ', want 天胡 5 番 first and neither 地胡 nor 自摸');
      if (o.data[0] !== 27 || o.data[1] !== 8 || o.data[4] !== (8 + o.data[2]) * o.data[3] || JSON.stringify(o.rows) !== JSON.stringify([3 * o.data[4], -o.data[4], -o.data[4], -o.data[4]])) fail(tag, '祁东 opening 3 提: numbers ' + JSON.stringify(o.data) + ', table ' + JSON.stringify(o.rows));
      if (o.all.indexOf('undefined') >= 0 || o.all.indexOf('NaN') >= 0) fail(tag, '祁东 opening 3 提: the result page says undefined or NaN');
      await checkPanel(pg, tag, '祁东 opening 3 提 result page'); pages++;
    }
  }
  await pg.evaluate(() => { openingHu = window.__realOpeningHu; Math.random = window.__realRandom; });
  return pages;
}
// while the question is up there is no panel: the box that asks it lies inside the stage and its text is not cut off
async function checkPanel0(pg, tag) {
  const m = await pg.evaluate(() => { const st = document.getElementById('stage').getBoundingClientRect(); let e = [...document.querySelectorAll('#stage div')].filter((d) => d.textContent.indexOf('起手 3 提') >= 0).pop(); if (!e) return null;
    const r = e.getBoundingClientRect(); return { out: r.left < st.left - 1 || r.right > st.right + 1 || r.top < st.top - 1 || r.bottom > st.bottom + 1, cut: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 }; });
  if (!m || m.out || m.cut) fail(tag, '祁东 opening 3 提: the box with the question is outside the stage or its text is cut off: ' + JSON.stringify(m));
}

// Every result page a rule set has: one of each kind of win (from COLLECT_WINS), the drawn hand (冷江 with and without a 扣 for the dealer) and, for 冷江, the match settlement page.
// Each sits inside the stage with the margin checkPanel wants and has nothing wider than its panel. These are the pages with the most Chinese punctuation on them, so
// test/ui-notrim.js runs this again with the squeeze of full-width punctuation off (WebKit does not squeeze).
// seat 1 wins on seat 2's discard with 30 胡, 大卡胡 and 红胡 (11 red cards); the text of the result page
const CAP_WIN = async (cap) => {
  const g = (kind, cards, hu) => ({ kind, cards, hu: hu || 0 }), h = { groups: [g('kan', [1, 1, 1], 3), g('kan', [6, 6, 6], 3), g('kan', [9, 9, 9], 3), g('pao', [17, 17, 17, 17], 9), g('wei', [13, 13, 13], 6), g('kan', [14, 14, 14], 6), g('pair', [11, 11])], hu: 30, card: 1 };
  G = new Game({ event: async () => {} }, { mode: 'lengjiang', paoCap: cap }); G.deck = [5, 6, 7]; G.dealer = 0; G.nDiscards = 7;
  U.result = await G.win(1, h, 'discard', 2); U.match = null; U.pending = null; U.chooser = false; render(); return document.querySelector('#stage .panel').textContent;
};
async function resultPages(browser, name, w, h, isPhone) {
  const tag = name + ' ' + (isPhone ? w + 'x' + h : 'desktop') + ' result pages';
  const ctx = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(300);
  let pages = 0;
  for (const mode of ['qidong', 'lengjiang']) {
    const got = await pg.evaluate(COLLECT_WINS, mode);
    if (Object.keys(got).length !== 6) fail(tag, mode + ': only found ' + JSON.stringify(Object.keys(got)) + ' in 4000 all-computer rounds');
    for (const k of Object.keys(got)) { await pg.evaluate((r) => { U.result = r; U.match = null; U.chooser = false; render(); }, got[k]); await checkPanel(pg, tag, mode + ' ' + k); pages++; }
    if (mode === 'qidong') pages += await qidongScorePages(pg, tag, got);
    for (const penalty of mode === 'lengjiang' ? [0, 10] : [0, 'ting']) {      // 'ting': 祁东's 未听罚符, two seats waiting, with its table
      await pg.evaluate(({ mode, penalty }) => { G = new Game(io, { mode, xingBonus: 1, huangPenalty: penalty === 'ting' ? 0 : penalty }); G.dealer = 2; const pays = Array(G.n).fill(0); if (penalty && penalty !== 'ting') pays[G.dealer] = -penalty; U.pending = null; U.chooser = false; U.match = null; U.result = penalty === 'ting' ? { type: 'huang', pays: [-2, 2, -2, 2], ting: [false, true, false, true] } : { type: 'huang', pays }; render(); }, { mode, penalty });
      await checkPanel(pg, tag, mode + ' drawn hand' + (penalty === 'ting' ? ' with 未听罚符' : penalty ? ' with a 扣' : '')); pages++;
    }
    if (mode === 'lengjiang') for (const cap of [100, 200]) {      // 放炮封顶: 大卡胡 with 红胡 on a discard is 200, or 100 for both sides when it is cut, and the page says which cap it was
      const text = await pg.evaluate(CAP_WIN, cap), want = cap === 100 ? ['本局 100 胡（放炮封顶）', '放炮，扣 100 胡息'] : ['本局 200 胡（封顶）', '放炮，扣 200 胡息'];
      for (const piece of want) if (text.indexOf(piece) < 0) fail(tag, '放炮封顶 ' + cap + ': the result page does not say "' + piece + '": ' + text);
      await checkPanel(pg, tag, 'a win on a discard, 放炮封顶 ' + cap); pages++;
    }
    if (mode === 'lengjiang') { await pg.evaluate(RESULT_STRESS); await checkPanel(pg, tag, 'match settlement page'); pages++; }
  }
  console.log(tag, JSON.stringify({ pages }));
  await ctx.close();
}

// Desktop table, keyboard only: focus must never be lost between prompts.
async function desktop(browser, name, mode, pao) {          // pao === false: 跑牌自动进行 switched off on the start page (with the keyboard)
  const sfx = (mode === 'qidong' ? '' : '-' + mode) + (pao === false ? '-paooff' : ''), tag = name + ' desktop' + (mode === 'qidong' ? '' : ' ' + mode) + (pao === false ? ' 跑牌自己决定' : '');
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
  if (pao === false) {
    await pg.focus('[data-act=paoauto]'); await pg.keyboard.press('Enter');
    if (await pg.evaluate('document.activeElement.dataset.act') !== 'paoauto') fail(tag, 'keyboard focus lost after switching 跑牌自动进行');
  }
  await pg.focus('[data-act=start]'); await pg.keyboard.press('Enter'); await pg.evaluate('U.fast=true');
  if (await pg.evaluate('G.mode.id') !== mode) fail(tag, 'started the wrong rule set');
  if ((await pg.evaluate('G.paoAuto')) !== (pao !== false)) fail(tag, 'the game has paoAuto ' + (await pg.evaluate('G.paoAuto')) + ' after starting with the switch ' + (pao === false ? 'off' : 'on'));
  const focused = "(()=>{const a=document.activeElement;return !!(a&&a!==document.body&&document.getElementById('stage').contains(a))})()";
  let acted = 0, rounds = 0, paos = 0;
  for (let i = 0; i < 900 && rounds < ROUNDS; i++) {
    const st = await state(pg);
    if (st) {
      if (acted && !(await pg.evaluate(focused))) fail(tag, 'keyboard focus lost before a ' + st + ' prompt');
      if (st === 'result') { rounds++; if (rounds === 1) await checkPanel(pg, tag, 'result page'); if (rounds < ROUNDS) { await pg.focus('[data-act=next]'); await pg.keyboard.press('Enter'); } }
      else if (st === 'discard') { await pg.focus('.fan button:not([disabled])'); await pg.keyboard.press('Enter'); await pg.keyboard.press('Enter'); if ((await state(pg)) === 'discard') fail(tag, 'keyboard discard did not go through'); }
      else if (st === 'hu' || st === 'peng') { await pg.focus('[data-act=' + st + ']'); await pg.keyboard.press('Enter'); }
      else if (st === 'pao') { if (pao !== false) fail(tag, 'asked 要跑 吗？ with 跑牌自动进行 on'); await pg.focus('[data-act=' + (paos++ % 2 ? 'pass' : 'pao') + ']'); await pg.keyboard.press('Enter'); }          // 跑 and 过 by turns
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
  console.log(tag, JSON.stringify({ rounds, actions: acted }) + (pao === false ? ' 问跑 ' + paos + ' 次' : ''));
  await ctx.close();
}

// Own 偎 and 提 are covered like the opponents' (偎: 2 backs + 1 face, 提: 3 backs + 1 face); 跑/碰/吃 stay face up. The card a 吃 took wears a gold ring (.tk), on every seat.
// Which card shows, and where it sits, is checked too, tile by tile (· is a back): the one face-up tile of a 偎 or 提 is that meld's own card and comes last. The result
// overlay shows every card face up.
async function melds(browser, w, h, isPhone) {
  const tag = browser.browserType().name() + ' melds ' + (isPhone ? 'phone ' : 'desktop ') + w + 'x' + h;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: isPhone, hasTouch: isPhone });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(300);
  const M = [{ kind: 'wei', t: 5, cards: [5, 5, 5], hu: 3 }, { kind: 'ti', t: 7, cards: [7, 7, 7, 7], hu: 9 }, { kind: 'pao', t: 8, cards: [8, 8, 8, 8], hu: 6 }, { kind: 'peng', t: 3, cards: [3, 3, 3], hu: 1 }, { kind: 'chi', t: -1, cards: [0, 1, 2], hu: 0 }, { kind: 'chi', t: 13, cards: [12, 13, 14], hu: 0 }];
  await pg.evaluate((M) => { setSeats(4); U.started = true; G = new Game(io, { mode: 'qidong', xingBonus: 1 }); G.dealer = 1; U.pending = null; U.result = null; for (const p of G.players) p.melds = JSON.parse(JSON.stringify(M)); render(); }, M);
  // [kind, tiles drawn, tiles face down, the tiles from first to last] for every meld, the player's own and the three computers'
  const seen = await pg.evaluate((isPhone) => {
    const info = (m) => [m.querySelector('.lab, .lab2').textContent.split(' ')[0], m.querySelectorAll('.s, .t').length, m.querySelectorAll('.s.bk, .t.bk').length, [...m.querySelectorAll('.s, .t')].map((e) => (e.classList.contains('bk') ? '·' : e.textContent)).join(''),
      [...m.querySelectorAll('.s, .t')].map((e, i) => (e.classList.contains('tk') && getComputedStyle(e).boxShadow.indexOf('232, 184, 74') >= 0 ? i : -1)).filter((i) => i >= 0).join() || '-'];
    if (isPhone) return { own: [...document.querySelectorAll('#stage .mt.col')].map(info), opp: [...document.querySelectorAll('#stage .mt.hz')].map(info) };
    const mine = [...document.querySelectorAll('#stage .mut')].find((e) => e.textContent === '我的亮牌').nextElementSibling, all = [...document.querySelectorAll('#stage .md')];
    return { own: all.filter((m) => mine.contains(m)).map(info), opp: all.filter((m) => !mine.contains(m)).map(info) };
  }, isPhone);
  // M above: 偎 of 六 (card 5), 提 of 八 (7), 跑 of 九 (8), 碰 of 四 (3), 吃 一二三 as an old save has it (no taken card), 吃 叁肆伍 that took 肆.
  // The last entry: which tile wears the gold ring of the card a 吃 took (- for none)
  const want = [['偎', 3, 2, '··六', '-'], ['提', 4, 3, '···八', '-'], ['跑', 4, 0, '九九九九', '-'], ['碰', 3, 0, '四四四', '-'], ['吃', 3, 0, '一二三', '-'], ['吃', 3, 0, '叁肆伍', '1']];
  if (JSON.stringify(seen.own) !== JSON.stringify(want)) fail(tag, 'own melds (kind, tiles, covered, faces) ' + JSON.stringify(seen.own) + ', want ' + JSON.stringify(want));
  if (JSON.stringify(seen.opp) !== JSON.stringify([].concat(want, want, want))) fail(tag, 'opponents\' melds (kind, tiles, covered, faces) ' + JSON.stringify(seen.opp) + ', want the same three times');
  await pg.evaluate(() => { U.result = { type: 'win', winner: 0, from: 3, src: 'discard', h: { hu: 25, card: 5, groups: [{ kind: 'wei', cards: [5, 5, 5], hu: 3 }, { kind: 'ti', cards: [7, 7, 7, 7], hu: 9 }, { kind: 'seq', cards: [0, 1, 2], hu: 3 }, { kind: 'pair', cards: [4, 4], hu: 0 }] }, xing: null, unit: 7, pays: [21, 0, 0, -21], qd: { hu: 25, tun: 7, xingTun: 0, reds: 1, names: [], fan: 1, unit: 7 } }; render(); });
  const ov = await pg.evaluate(() => ({ covered: document.querySelectorAll('.ov .s.bk').length, groups: [...document.querySelectorAll('.ov .res .md')].map((m) => m.querySelectorAll('.s').length) }));
  if (ov.covered) fail(tag, 'result overlay hides ' + ov.covered + ' card(s)');
  if (JSON.stringify(ov.groups) !== '[3,4,3,2]') fail(tag, 'result overlay draws groups of ' + JSON.stringify(ov.groups) + ' cards, want [3,4,3,2] (偎, 提, 一句话, 将)');
  console.log(tag, JSON.stringify(seen.own), 'overlay', JSON.stringify(ov));
  await ctx.close();
}

// ---- the start page's four switches: 放炮, 放炮必胡, 打明跑, 跑牌自动进行 ----
// Checked on the five phones and the desktop, on both rule sets, with the first-visit hint still on the page (the tallest the start page gets):
//  - the switches, their order, roles, aria-checked and wording ("……：开/关"); 放炮必胡 is not on the page at all while 放炮 is off, and comes back with its old value;
//    跑牌自动进行 does not depend on 放炮 and is on the page whatever the others say;
//  - a tap flips exactly that switch, and the sentences of the page follow it (the 放炮 / 放炮必胡 sentence; the sentence on what the player decides, in four wordings: 跑 by
//    itself or asked, and 胡 left out only with 放炮 and 放炮必胡 both on; and the 打明跑 sentence); choosing a rule set puts all four back to that rule set's values (written
//    out below), also when the rule set is chosen again; the note under the switches (放炮罚 from a single local source) is on the 冷江 page and not on the 祁东 page;
//  - nothing leaves the panel or the screen, no horizontal scrollbar, the margins around the panel stay as checkPanel wants them, the switches are as
//    big as the existing 放炮 switch was (same height; wide enough), keep 4.5 px between them (side by side and between wrapped rows) and can be hit;
//    when the page is taller than the stage it scrolls inside the panel: the buttons 新手教程 / 开始 stay in view, every switch can be scrolled to and
//    tapped, the last line is not left under the buttons, a tap on a switch keeps the place the page was scrolled to, and (Chromium) a finger can really
//    scroll the panel;
//  - 放炮封顶 (cap): on the 冷江 page only, after 一炮多响 and like it only while 放炮 is on; not a switch but a chip that says 100 or 200 and changes to the other number at a tap;
//  - after starting, G.huDiscard / G.mustHuDiscard / G.mingPao / G.paoAuto / G.paoCap are what the switches said (a flip of each switch, and several together, on both rule sets).
const flip = (st, k) => Object.assign({}, st, { [k]: k === 'cap' ? { 100: 200, 200: 100 }[st.cap] : !st[k] });
const SW_LABEL = { fang: '别人打出的牌也能胡（放炮）', must: '放炮必胡', multi: '一炮多响', ming: '打明跑', pao: '跑牌自动进行' };
const SW_KEYS = ['fang', 'must', 'multi', 'ming', 'pao'];                                     // in the order they are on the page
const SW_KEYS_OF = (mode) => (mode === 'lengjiang' ? ['fang', 'must', 'multi', 'cap', 'ming', 'pao'] : SW_KEYS);      // 冷江 has 放炮封顶 too
const SW_ACT = { fang: 'fang', must: 'must', multi: 'multi', cap: 'cap', ming: 'ming', pao: 'paoauto' };           // the data-act of each
// per rule set: the switches as the rule set has them (放炮, 放炮必胡, 打明跑, 跑牌自动进行) and its 起胡 line, as shown in the sentence about 胡息
// multi: 一炮多响, on in 祁东 and off in 冷江; like 放炮必胡 its switch is on the page only while 放炮 is on, and its sentence follows the 放炮 sentence
const SW_MODES = { qidong: { start: { fang: true, must: false, ming: true, pao: true, multi: true, cap: 0 }, minHu: 6 }, lengjiang: { start: { fang: true, must: false, ming: true, pao: true, multi: false, cap: 100 }, minHu: 15 } };
const SW_SAY = {
  multiOn: '一张打出的牌几家都能胡，就一起胡（一炮多响）。',
  fangOn: '，别人打出的牌也能胡（放炮）。', mustOn: '；别人打出的牌能胡就必须胡（放炮必胡）。', fangOff: '，只能胡牌墩翻出来的牌。',
  mingOn: '打出别人已经偎了的牌（让对方成跑）之后，本局不能再吃、碰（打明跑）。', mingOnLj: '打出别人已经偎了的牌之后，本局不能再吃、碰（打明跑）。', mingOff: '不打明跑。',
  // the third sentence, four ways. 跑牌自动进行 on: 偎、提、跑 happen by itself; off: only 偎、提, and 跑 is asked. With 放炮必胡 on (and so 放炮 on) a discard that wins wins
  // without a question, so 胡 is not left to the player there (whatever 跑牌自动进行 says)
  askAuto: '偎、提、跑自动进行；吃、碰、胡由你决定。', askAutoNoHu: '偎、提、跑自动进行；吃、碰由你决定。',
  askPao: '偎、提自动进行；跑、吃、碰、胡由你决定。', askPaoNoHu: '偎、提自动进行；跑、吃、碰由你决定。'
};
// the note under the switches on the 冷江 page (a single local source, not checked with anyone else): on the 冷江 page only
const SW_NOTE = ['按当地的一种打法算放炮罚', '只有一个来源，没有和更多人核对'];
const SW_READ = `(()=>{const p=document.querySelector('#stage .panel'),one=(a)=>{const e=p.querySelector('[data-act="'+a+'"]');return e?{role:e.getAttribute('role'),checked:e.getAttribute('aria-checked'),label:e.getAttribute('aria-label'),text:e.textContent,tag:e.tagName}:null};
return {buttons:[...p.querySelectorAll('.togs button')].map((b)=>b.dataset.act),fang:one('fang'),must:one('must'),multi:one('multi'),cap:one('cap'),ming:one('ming'),pao:one('paoauto'),mustCount:p.querySelectorAll('[data-act="must"]').length,
lis:[...p.querySelectorAll('ul li')].map((l)=>l.textContent),text:p.textContent,
notes:[...p.querySelectorAll('p')].filter((e)=>e.textContent.indexOf(${JSON.stringify(SW_NOTE[0])})>=0).map((e)=>({text:e.textContent,inArea:!!e.closest('.spb'),shown:e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none'})),mode:(p.querySelector('.mode.on')||{dataset:{}}).dataset.mode,u:[U.fang,U.must,U.ming,U.pao,U.multi,U.cap]}})()`;
function swCheck(tag, where, mode, st, got) {
  const M = SW_MODES[mode], want = ['fang'].concat(st.fang ? ['must', 'multi'] : [], st.fang && st.cap ? ['cap'] : [], ['ming', 'paoauto']);
  if (JSON.stringify(got.buttons) !== JSON.stringify(want)) fail(tag, where + ': the switches on the page are ' + JSON.stringify(got.buttons) + ', want ' + JSON.stringify(want));
  for (const k of SW_KEYS) {
    const g = got[k];
    if (k === 'must' && !st.fang) { if (g || got.mustCount) fail(tag, where + ': 放炮 is off but 放炮必胡 is still on the page'); continue; }
    if (k === 'multi' && !st.fang) { if (g) fail(tag, where + ': 放炮 is off but 一炮多响 is still on the page'); continue; }
    if (!g) { fail(tag, where + ': no ' + k + ' switch'); continue; }
    if (g.tag !== 'BUTTON' || g.role !== 'switch') fail(tag, where + ': the ' + k + ' switch is a ' + g.tag + ' with role ' + g.role + ', want a button with role switch');
    if (g.checked !== String(st[k])) fail(tag, where + ': the ' + k + ' switch says aria-checked ' + g.checked + ', want ' + st[k]);
    if (g.text !== SW_LABEL[k] + '：' + (st[k] ? '开' : '关')) fail(tag, where + ': the ' + k + ' switch reads "' + g.text + '", want "' + SW_LABEL[k] + '：' + (st[k] ? '开' : '关') + '"');
  }
  if (!(st.fang && st.cap)) { if (got.cap || got.text.indexOf('放炮封顶') >= 0) fail(tag, where + ': 放炮封顶 is on the page (' + mode + ', 放炮 ' + (st.fang ? 'on' : 'off') + ')'); }
  else if (!got.cap || got.cap.tag !== 'BUTTON' || got.cap.role !== null || got.cap.checked !== null || got.cap.text !== '放炮封顶：' + st.cap || got.cap.label !== '放炮封顶 ' + st.cap + ' 胡，点一下换成 ' + { 100: 200, 200: 100 }[st.cap]) fail(tag, where + ': the 放炮封顶 chip is ' + JSON.stringify(got.cap) + ', want ' + st.cap);
  if (!st.fang && got.text.indexOf('放炮必胡') >= 0) fail(tag, where + ': 放炮 is off but the page still says 放炮必胡');
  if (!st.fang && got.text.indexOf('一炮多响') >= 0) fail(tag, where + ': 放炮 is off but the page still says 一炮多响');
  const l1 = '胡息满 ' + M.minHu + ' 且全部成牌就能胡' + (st.fang ? (st.must ? SW_SAY.mustOn : SW_SAY.fangOn) + (st.multi ? SW_SAY.multiOn : '') : SW_SAY.fangOff), l3 = st.ming ? (mode === 'lengjiang' ? SW_SAY.mingOnLj : SW_SAY.mingOn) : SW_SAY.mingOff;
  // the sentence about what the player decides: 跑牌自动进行 on: 偎、提、跑 by itself, off: 偎、提 by itself and 跑 asked; and 吃、碰、胡 (放炮 off, or 放炮 on and 放炮必胡 off) or
  // 吃、碰 (both on; 放炮必胡 keeps its value while 放炮 is off, and is then no reason to drop 胡)
  const noHu = st.fang && st.must, l2 = st.pao ? (noHu ? SW_SAY.askAutoNoHu : SW_SAY.askAuto) : (noHu ? SW_SAY.askPaoNoHu : SW_SAY.askPao);
  if (got.lis.length !== 6) fail(tag, where + ': the page has ' + got.lis.length + ' sentences, want 6');
  if (got.lis[1] !== l1) fail(tag, where + ': the 胡息 sentence reads "' + got.lis[1] + '", want "' + l1 + '"');
  if (got.lis[2] !== l2) fail(tag, where + ': the sentence on what the player decides reads "' + got.lis[2] + '", want "' + l2 + '" (放炮 ' + (st.fang ? 'on' : 'off') + ', 放炮必胡 ' + (st.must ? 'on' : 'off') + ')');
  if (mode === 'lengjiang') {
    if (got.notes.length !== 1) fail(tag, where + ': the 冷江 page has ' + got.notes.length + ' note(s) about the 放炮罚 coming from a single local source, want 1');
    else {
      const n = got.notes[0];
      if (!n.inArea || !n.shown) fail(tag, where + ': the 冷江 note is not shown in the scrolling part of the page (' + JSON.stringify({ inArea: n.inArea, shown: n.shown }) + ')');
      for (const piece of SW_NOTE) if (n.text.indexOf(piece) < 0) fail(tag, where + ': the 冷江 note does not say "' + piece + '": "' + n.text + '"');
    }
  } else if (got.notes.length || got.text.indexOf('当地的一种打法') >= 0) fail(tag, where + ': the 冷江 note is on the ' + mode + ' page');
  if (got.lis[3] !== l3) fail(tag, where + ': the 打明跑 sentence reads "' + got.lis[3] + '", want "' + l3 + '"');
  // the last sentence, on how a round is scored: 祁东 囤 × 番 with its 番; 冷江 放炮罚 to 100, the fine for a win let go (not at the last card; with 放炮必胡 only the last card may be let go), the dealer's 黄牌 fine
  const l5 = '算分：' + (mode === 'qidong' ? '囤 × 番。天胡、地胡、黑胡、大红 5 番，一点红、全大、全小、碰碰胡 3 番，两立直、自摸 2 番。黄牌时没听牌的给每家听牌的各 1 分。' : '放炮罚，胡息累计满 100 胡结算。' + (st.fang ? { 100: '放炮一手最多 100 胡，地胡也是。', 200: '放炮一手最多 200 胡，地胡带名堂也算 200。' }[st.cap] : '') + (st.fang ? (st.must ? '底牌可不胡；' : '能胡不胡罚 30 胡（底牌免罚）；') : '') + '黄牌庄家罚 10 胡。');
  if (got.lis[5] !== l5) fail(tag, where + ': the sentence on scoring reads "' + got.lis[5] + '", want "' + l5 + '"');
  if (got.mode !== mode) fail(tag, where + ': the chosen rule set is ' + got.mode + ', want ' + mode);
  if (JSON.stringify(got.u) !== JSON.stringify([st.fang, st.must, st.ming, st.pao, st.multi, st.cap])) fail(tag, where + ': U holds ' + JSON.stringify(got.u) + ', the page shows ' + JSON.stringify([st.fang, st.must, st.ming, st.pao, st.multi, st.cap]));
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
async function startSwitches(browser, name, w, h, isPhone, geomOnly) {          // geomOnly: the geometry of the page in every state, without starting the games
  const tag = name + ' ' + (isPhone ? w + 'x' + h : 'desktop') + ' start switches';
  const ctx = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(400);
  if ((await pg.evaluate('U.phone')) !== isPhone) fail(tag, 'wrong layout for this window');
  const read = () => pg.evaluate(SW_READ);
  const info = { scrolls: {}, areas: [] }; swMinGap = Infinity;
  // the first look, before anything is tapped: the page opens on 祁东 with that rule set's own four switches, as SW_MODES writes them out. (Tapping a rule set puts
  // the four back to the rule set's values, so everything below would hide a wrong initial U.) swOf is what a tap on a rule set copies into U: it must say the same for both.
  swCheck(tag, 'first look, nothing tapped', 'qidong', Object.assign({}, SW_MODES.qidong.start), await read());
  const own = await pg.evaluate("({qidong:swOf('qidong'),lengjiang:swOf('lengjiang')})");
  for (const mode of ['qidong', 'lengjiang']) if (JSON.stringify(own[mode]) !== JSON.stringify(SW_MODES[mode].start)) fail(tag, 'swOf(' + mode + ') is ' + JSON.stringify(own[mode]) + ', want ' + JSON.stringify(SW_MODES[mode].start));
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
    for (const k of SW_KEYS_OF(mode)) {
      const r = await swPress(pg, isPhone, tag, mode + ' ' + k, '[data-act=' + SW_ACT[k] + ']'); if (!r) continue;
      info.areas.push(Math.round(r.area));
      if (r.area < 2200) fail(tag, mode + ' ' + k + ': only ' + Math.round(r.area) + ' px² of the switch can be hit (the existing 放炮 switch is 34 px high, the smallest of the others 75 px wide)');
      const before = st; st = flip(st, k); swCheck(tag, mode + ' after flipping ' + k, mode, st, await read());
      if (st.fang !== before.fang && k !== 'fang') fail(tag, 'flipping ' + k + ' changed 放炮');
      await swPress(pg, isPhone, tag, mode + ' ' + k + ' back', '[data-act=' + SW_ACT[k] + ']');
      st = before; swCheck(tag, mode + ' after flipping ' + k + ' back', mode, st, await read());
    }
    // 放炮 off: 放炮必胡 leaves the page (whatever its value), and is back, with the value it had, when 放炮 is on again
    await swPress(pg, isPhone, tag, mode + ' must on', '[data-act=must]'); st = flip(st, 'must'); swCheck(tag, mode + ' must on', mode, st, await read());
    await swPress(pg, isPhone, tag, mode + ' fang off', '[data-act=fang]'); st = flip(st, 'fang'); swCheck(tag, mode + ' 放炮 off', mode, st, await read());
    swGeo(tag, mode + ' 放炮 off', await pg.evaluate(SW_GEO), fangH);
    await swPress(pg, isPhone, tag, mode + ' fang on', '[data-act=fang]'); st = flip(st, 'fang'); swCheck(tag, mode + ' 放炮 on again', mode, st, await read());
    if (!st.must) fail(tag, mode + ': test setup: 放炮必胡 should still be on');
  }
  // choosing a rule set puts the four back: every switch away from its value, then each rule set chosen (the other one, and the same one again)
  for (const [from, to] of [['qidong', 'lengjiang'], ['lengjiang', 'qidong'], ['qidong', 'qidong'], ['lengjiang', 'lengjiang']]) {
    await swPress(pg, isPhone, tag, 'reset: choose ' + from, '[data-mode=' + from + ']');
    let st = Object.assign({}, SW_MODES[from].start);
    for (const k of SW_KEYS_OF(from)) {
      // 必胡 only exists while 放炮 is on: flip 放炮 last
      if (k === 'fang') continue;
      await swPress(pg, isPhone, tag, 'reset: ' + k, '[data-act=' + SW_ACT[k] + ']'); st = flip(st, k);
    }
    await swPress(pg, isPhone, tag, 'reset: fang', '[data-act=fang]'); st = flip(st, 'fang');
    swCheck(tag, 'all four flipped away from ' + from, from, st, await read());
    await swPress(pg, isPhone, tag, 'reset: choose ' + to, '[data-mode=' + to + ']');
    swCheck(tag, 'after choosing ' + to + ' (from ' + from + ' with all four flipped)', to, Object.assign({}, SW_MODES[to].start), await read());
  }
  // a tap on a switch keeps the place the page was scrolled to
  await swPress(pg, isPhone, tag, 'scroll place: choose lengjiang', '[data-mode=lengjiang]');
  const gg = await pg.evaluate(SW_GEO);
  if (gg.scroll.max > 10) {
    await pg.evaluate(SW_SCROLL(9999)); const top0 = await pg.evaluate(SW_TOP);
    await swPress(pg, isPhone, tag, 'scroll place', '[data-act=paoauto]');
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
  if (geomOnly) { console.log(tag, JSON.stringify({ geometry: true, scrollsBy: info.scrolls, smallestGap: +swMinGap.toFixed(2) })); return; }
  // starting: the game gets what the switches said. A flip of each switch on both rule sets, and two together. (The value of 放炮必胡 with 放炮 off is not pinned: the engine does not look at it then.)
  const combos = [[], ['fang'], ['must'], ['ming'], ['pao'], ['multi'], ['multi', 'must'], ['multi', 'fang'], ['must', 'ming'], ['fang', 'ming'], ['must', 'fang'], ['pao', 'must'], ['pao', 'fang'], ['must', 'ming', 'pao'], ['cap'], ['cap', 'must', 'ming']];
  const ctx2 = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  const pg2 = await ctx2.newPage(); pg2.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  let started = 0;
  for (const mode of ['qidong', 'lengjiang']) for (const flips of combos) {
    if (mode === 'qidong' && flips.includes('cap')) continue;      // 祁东 has no 放炮封顶
    const what = mode + ' flipping ' + (flips.join('+') || 'nothing');
    await pg2.goto(URL); await pg2.waitForTimeout(250);
    await swPress(pg2, isPhone, tag, what, '[data-mode=' + mode + ']');
    let st = Object.assign({}, SW_MODES[mode].start);
    for (const k of flips) { await swPress(pg2, isPhone, tag, what + ' ' + k, '[data-act=' + SW_ACT[k] + ']'); st = flip(st, k); }
    swCheck(tag, what + ' before starting', mode, st, await pg2.evaluate(SW_READ));
    await swPress(pg2, isPhone, tag, what + ' start', '[data-act=start]');
    const G_ = await pg2.evaluate('({started:U.started,mode:G.mode.id,fang:G.huDiscard,must:G.mustHuDiscard,ming:G.mingPao,pao:G.paoAuto,multi:G.multiHu,cap:G.paoCap,modeMulti:G.mode.multiHu,modeFang:G.mode.huDiscard,modeMust:G.mode.mustHuDiscard,modeMing:G.mode.mingPao,modePao:G.mode.paoAuto,label:[...document.querySelectorAll(".chip")].map((c)=>c.textContent).filter((t)=>/放炮/.test(t)).join()})');
    started++;
    if (!G_.started || G_.mode !== mode) fail(tag, what + ': the game did not start as ' + mode + ': ' + JSON.stringify(G_));
    if (G_.fang !== st.fang || G_.modeFang !== st.fang) fail(tag, what + ': G.huDiscard is ' + G_.fang + ', the switch said ' + st.fang);
    if (st.fang && (G_.must !== st.must || G_.modeMust !== st.must)) fail(tag, what + ': G.mustHuDiscard is ' + G_.must + ', the switch said ' + st.must);
    if (G_.ming !== st.ming || G_.modeMing !== st.ming) fail(tag, what + ': G.mingPao is ' + G_.ming + ', the switch said ' + st.ming);
    if (G_.pao !== st.pao || G_.modePao !== st.pao) fail(tag, what + ': G.paoAuto is ' + G_.pao + ', the switch said ' + st.pao);
    if (st.cap && G_.cap !== st.cap) fail(tag, what + ': G.paoCap is ' + G_.cap + ', the chip said ' + st.cap);
    if (G_.multi !== st.multi || G_.modeMulti !== st.multi) fail(tag, what + ': G.multiHu is ' + G_.multi + ', the switch said ' + st.multi);
    if (!isPhone) { const want = st.fang ? (st.must ? '放炮必胡' : '可放炮') : '不放炮'; if (G_.label !== want) fail(tag, what + ': the table\'s tag says "' + G_.label + '", want "' + want + '"'); }
  }
  // keyboard (desktop): a switch is a button, Enter flips it, and the focus stays on it after the page is drawn again
  if (!isPhone) {
    await pg2.goto(URL); await pg2.waitForTimeout(250);
    for (const k of ['paoauto', 'ming', 'must', 'fang']) {
      await pg2.focus('[data-act=' + k + ']'); await pg2.keyboard.press('Enter');
      const f = await pg2.evaluate('document.activeElement.dataset.act'); if (f !== k) fail(tag, 'after Enter on the ' + k + ' switch the focus is on ' + f);
    }
    const st = { fang: false, must: true, ming: false, pao: false, multi: true, cap: 0 };
    swCheck(tag, 'after Enter on each switch', 'qidong', st, await pg2.evaluate(SW_READ));
    await pg2.focus('[data-act=fang]'); await pg2.keyboard.press('Space'); swCheck(tag, 'after Space on 放炮', 'qidong', { fang: true, must: true, ming: false, pao: false, multi: true, cap: 0 }, await pg2.evaluate(SW_READ));
  }
  await ctx2.close();
  console.log(tag, JSON.stringify({ scrollsBy: info.scrolls, smallestHitArea: Math.min(...info.areas), smallestGap: +swMinGap.toFixed(2), startedGames: started }));
}

// ---- 跑牌自己决定 ------------------------------------------------------------------------------------------------
// The start page has a second switch, 跑牌自动进行. It is on by default and back on whenever a rule set is picked. With it off the table asks
// 要跑 X 吗？ when the player's 跑 comes up, instead of 跑ing by itself; the bar of that question is the bar of the 碰 question (吃 and 胡 grey,
// 跑 where 碰 is, 过 on). 偎 and 提 stay automatic.
const START_SENTENCE = { on: '偎、提、跑自动进行；吃、碰、胡由你决定。', off: '偎、提自动进行；跑、吃、碰、胡由你决定。' };
const PAO_SWITCH = `(()=>{const st=document.getElementById('stage'),b=st.querySelector('[data-act=paoauto]'),f=st.querySelector('[data-act=fang]'),p=st.querySelector('.panel');if(!b||!f||!p)return null;
b.scrollIntoView({block:'nearest'});          // the page scrolls inside the panel: the switch may lie below the fold, and what is under a point can only be asked of what is on the screen
const R=(e)=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}},rb=R(b),rf=R(f),rp=R(p);
const ov=Math.max(0,Math.min(rb.r,rf.r)-Math.max(rb.l,rf.l))*Math.max(0,Math.min(rb.b,rf.b)-Math.max(rb.t,rf.t));
const li=[...p.querySelectorAll('li')].map((e)=>e.textContent).find((t)=>t.indexOf('自动进行')>=0);
return {role:b.getAttribute('role'),checked:b.getAttribute('aria-checked'),text:b.textContent,pao:U.pao,fang:U.fang,fangChecked:f.getAttribute('aria-checked'),sentence:li||null,
 inside:rb.l>=rp.l-1&&rb.r<=rp.r+1&&rb.t>=rp.t-1&&rb.b<=rp.b+1,overlap:Math.round(ov),sameHeight:Math.abs(rb.h-rf.h)<=1,sameFont:getComputedStyle(b).fontSize===getComputedStyle(f).fontSize,
 hidden:[[.5,.5],[.15,.3],[.85,.3],[.15,.7],[.85,.7]].filter(([a,c])=>{const e=document.elementFromPoint(rb.l+rb.w*a,rb.t+rb.h*c);return !(e&&(e===b||b.contains(e)))}).length}})()`;
async function startSwitch(browser, w, h, isPhone) {
  const tag = browser.browserType().name() + ' start switch ' + (isPhone ? 'phone ' + w + 'x' + h : 'desktop');
  const ctx = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h } });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  const press = (sel) => (isPhone ? pg.tap(sel) : pg.click(sel));
  const load = async () => { await pg.goto(URL); await pg.waitForTimeout(300); };
  // the switch, its words, the sentence under the rule set, and where it sits: inside the panel, beside the 放炮 switch and not on it, as high and as big as it
  const want = async (what, on, fang) => {
    const x = await pg.evaluate(PAO_SWITCH);
    if (!x) return fail(tag, what + ': there is no 跑牌自动进行 switch (or no panel) on the start page');
    if (x.role !== 'switch' || x.checked !== String(on) || x.text !== '跑牌自动进行：' + (on ? '开' : '关') || x.pao !== on) fail(tag, what + ': the switch should read ' + (on ? '开' : '关') + ' (role switch, aria-checked ' + on + '): ' + JSON.stringify(x));
    if (x.sentence !== START_SENTENCE[on ? 'on' : 'off']) fail(tag, what + ': the start page says ' + JSON.stringify(x.sentence) + ', want ' + JSON.stringify(START_SENTENCE[on ? 'on' : 'off']));
    if (x.fang !== fang || x.fangChecked !== String(fang)) fail(tag, what + ': the 放炮 switch should be ' + (fang ? 'on' : 'off') + ' but is ' + x.fangChecked + ' (U.fang ' + x.fang + ')');
    if (!x.inside || x.overlap || x.hidden || !x.sameHeight || !x.sameFont) fail(tag, what + ': the switch sits wrong (inside the panel ' + x.inside + ', overlap with the 放炮 switch ' + x.overlap + ' px², covered at ' + x.hidden + ' of 5 points, same height as the 放炮 switch ' + x.sameHeight + ', same font ' + x.sameFont + ')');
    await checkPanel(pg, tag, what);
  };
  await load();
  for (const mode of ['qidong', 'lengjiang']) {
    const name = mode === 'qidong' ? '祁东' : '冷江';
    if (mode !== 'qidong') await press('[data-mode=' + mode + ']');
    await want(name + ', opened or the rule set just picked (the switch is back on)', true, true);
    await press('[data-act=paoauto]');
    await want(name + ', switched off', false, true);
    await press('[data-act=fang]');
    await want(name + ', 放炮 switched off too (the two do not move each other)', false, false);
    await press('[data-act=fang]'); await press('[data-act=paoauto]');
    await want(name + ', both back on', true, true);
    await press('[data-act=paoauto]');       // left off: the next rule set picked must turn it on again
    await want(name + ', switched off again', false, true);
  }
  await press('[data-mode=qidong]');
  await want('after picking a rule set with the switch off (it is on again)', true, true);
  if (!isPhone) {          // keyboard: Enter on the switch toggles it and the focus stays on it
    await pg.focus('[data-act=paoauto]'); await pg.keyboard.press('Enter');
    const f = await pg.evaluate("({on:U.pao,focus:document.activeElement&&document.activeElement.dataset.act})");
    if (f.on !== false || f.focus !== 'paoauto') fail(tag, 'Enter on the switch: ' + JSON.stringify(f) + ', want the switch off and the focus still on it');
    await pg.keyboard.press('Enter');
    if ((await pg.evaluate('U.pao')) !== true) fail(tag, 'Enter on the switch a second time did not turn it back on');
  }
  // the game that starts gets the setting (every combination of rule set and switch); the game is stopped at its first event, nothing is played
  for (const mode of ['qidong', 'lengjiang']) for (const on of [true, false]) {
    await load();
    await pg.evaluate('io.event = () => new Promise(() => {})');
    if (mode !== 'qidong') await press('[data-mode=' + mode + ']');
    if (!on) await press('[data-act=paoauto]');
    await press('[data-act=start]');
    const g = await pg.evaluate('({auto:G.paoAuto,inMode:G.mode.paoAuto,mode:G.mode.id,started:U.started})');
    if (!g.started || g.mode !== mode || g.auto !== on || g.inMode !== on) fail(tag, mode + ' started with the switch ' + (on ? 'on' : 'off') + ': the game has ' + JSON.stringify(g));
  }
  console.log(tag, 'checked');
  await ctx.close();
}

// The position of each case is built by hand around 五 (card 4); no other hand holds a card that makes a 吃, a 碰 or a win with it, so the
// player's 跑 is the only thing that can happen. The real engine and the real page do the rest: the question, the buttons, the answer.
const PAO_CASES = [
  { name: '碰 on the table, the fourth flipped by seat 1: 跑', own: 'peng', src: 'flip', by: 1, kind: 'peng', yes: true },
  { name: '偎 on the table, the fourth discarded by seat 2: 过', own: 'wei', src: 'discard', by: 2, kind: 'wei', yes: false },
  { name: 'three in hand, the fourth flipped by the seat before: 跑', own: 'kan', src: 'flip', by: -1, kind: 'kan', yes: true },
  { name: 'three in hand, the fourth discarded by seat 1: 过', own: 'kan', src: 'discard', by: 1, kind: 'kan', yes: false },
  { name: 'a computer (seat 2) holds the 偎 and seat 1 flips the fourth: it 跑es by itself, nobody is asked', own: 'wei', holder: 2, src: 'flip', by: 1, computer: true }
];
function paoSetup({ own, holder, src, by }) {
  const N = G.n, ALLOWED = [0, 1, 7, 8, 9, 10, 11, 12, 13, 15, 16, 17, 18, 19];
  let k = 0; const junk = (n) => Array.from({ length: n }, () => ALLOWED[k++ % ALLOWED.length]);
  G.io = Object.assign({}, io, { event: window.__ev });          // the real events again (the start froze the global ones)
  G.deck = Array.from({ length: 40 }, (_, i) => i % 20); G.cur = null;
  for (const pl of G.players) { pl.hand = Array(20).fill(0); pl.melds = []; pl.discards = []; pl.noChi = new Set(); pl.noPeng = new Set(); pl.passedHu = 0; pl.dead = false; pl.mingpao = false; }
  const H = holder || 0;          // the seat that has the 偎、碰 or the three: the player, or a computer
  if (own === 'kan') G.players[H].hand[4] = 3; else G.players[H].melds = [{ kind: own, t: 4, cards: [4, 4, 4], hu: own === 'wei' ? 3 : 1 }];
  junk(G.deal - 3).forEach((t) => G.players[H].hand[t]++);
  for (let i = 0; i < N; i++) if (i !== H) junk(G.deal).forEach((t) => G.players[i].hand[t]++);
  U.result = null; U.match = null; U.pending = null; U.chooser = false; U.sel = null; U.msg = '';
  window.__r = G.react(by < 0 ? N + by : by, 4, src);
}
// What the question looks like: the four buttons (label, disabled, where, how big), whether there is a 碰 button, the words, who has the focus.
const SEALS = `[...document.querySelectorAll('#stage .seal')].map((b)=>{const r=b.getBoundingClientRect();return [b.dataset.act,b.textContent,b.disabled,Math.round(r.left*10)/10,Math.round(r.top*10)/10,Math.round(r.width*10)/10,Math.round(r.height*10)/10]})`;
const PAO_ASKED = `(()=>({type:U.pending&&U.pending.type,c:U.pending&&U.pending.c,kind:U.pending&&U.pending.kind,seals:${SEALS},hint:[...document.querySelectorAll('#stage [aria-live]')].map((e)=>e.textContent).join(' | '),focus:document.activeElement&&document.activeElement.dataset&&document.activeElement.dataset.act}))()`;
// the bar of the 碰 question for the same card, to compare with (the question is swapped for a moment and put back)
const PENG_BAR = `(()=>{const keep=U.pending;U.pending={type:'peng',c:keep.c,resolve(){}};render();const r=${SEALS};U.pending=keep;render();return r})()`;
// the player's own melds as the page draws them: [label, tiles drawn, tiles face down] (the same reading as the melds() check)
const OWN_MELDS = `(()=>{const info=(m)=>[m.querySelector('.lab, .lab2').textContent.split(' ')[0],m.querySelectorAll('.s, .t').length,m.querySelectorAll('.s.bk, .t.bk').length];
if(U.phone)return [...document.querySelectorAll('#stage .mt.col')].map(info);
const mine=[...document.querySelectorAll('#stage .mut')].find((e)=>e.textContent==='我的亮牌').nextElementSibling;return [...document.querySelectorAll('#stage .md')].filter((m)=>mine.contains(m)).map(info)})()`;
const PAO_RESULT = `(async()=>{const r=await window.__r,me=G.players[0];return {res:[r.type,r.p],drawn:${OWN_MELDS},melds:me.melds.map((m)=>[m.kind,m.cards.length,m.hu]),five:me.hand[4],discards:G.players.map((p)=>p.discards.slice()),mingpao:G.players.map((p)=>p.mingpao),noChi:[...me.noChi],noPeng:[...me.noPeng],passedHu:me.passedHu,pending:U.pending&&U.pending.type,msg:U.msg}})()`;
async function paoStep(browser, w, h, isPhone, mode) {
  const tag = browser.browserType().name() + ' 问跑 ' + (isPhone ? 'phone ' + w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : ' ' + mode);
  const ctx = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(300);
  const press = (sel) => (isPhone ? pg.tap(sel) : pg.click(sel));
  if (mode !== 'qidong') await press('[data-mode=' + mode + ']');
  // started through the real page with the switch off (on the desktop with the keyboard); the game stops at its first event and the position is set up by hand
  await pg.evaluate("window.__ev = io.event; io.event = () => new Promise(() => {}); U.fast = true");
  if (isPhone) { await pg.tap('[data-act=paoauto]'); await pg.tap('[data-act=start]'); }
  else { await pg.focus('[data-act=paoauto]'); await pg.keyboard.press('Enter'); await pg.focus('[data-act=start]'); await pg.keyboard.press('Enter'); }
  const g = await pg.evaluate('({auto:G.paoAuto,mode:G.mode.id})');
  if (g.auto !== false || g.mode !== mode) { fail(tag, 'the game did not start with 跑牌自动进行 off: ' + JSON.stringify(g)); await ctx.close(); return; }
  const shape = [['chi', '吃', true], ['pao', '跑', false], ['pass', '过', false], ['hu', '胡', true]];
  let asked = 0;
  for (const cs of PAO_CASES) {
    const what = cs.name;
    await pg.evaluate(paoSetup, cs);
    if (cs.computer) {          // a computer always 跑es: the engine asks io.askPao, the page answers yes for it, and the player is not asked anything
      const c = await pg.evaluate("Promise.race([window.__r.then((r)=>({res:[r.type,r.p],melds:G.players[" + cs.holder + "].melds.map((m)=>[m.kind,m.cards.length,m.hu]),pending:U.pending&&U.pending.type})),new Promise((ok)=>setTimeout(()=>ok({stuck:U.pending&&U.pending.type||'nothing'}),4000))])");
      if (c.stuck) fail(tag, what + ': the game waits for ' + c.stuck + ' instead of letting the computer 跑');
      else if (JSON.stringify([c.res, c.melds, c.pending]) !== JSON.stringify([['discard', cs.holder], [['pao', 4, 6]], null])) fail(tag, what + ': got ' + JSON.stringify(c) + ', want the computer\'s 跑 (a 跑 with four cards, 6 胡息) and then its discard');
      continue;
    }
    try { await pg.waitForFunction("U.pending && U.pending.type === 'pao'", null, { timeout: 5000 }); } catch (e) { fail(tag, what + ': the table never asked 要跑 吗？'); continue; }
    const q = await pg.evaluate(PAO_ASKED), peng = await pg.evaluate(PENG_BAR);
    asked++;
    if (q.c !== 4 || q.kind !== cs.kind) fail(tag, what + ': the question is about card ' + q.c + ' of kind ' + q.kind + ', want card 4 (五) of kind ' + cs.kind);
    if (JSON.stringify(q.seals.map((s) => [s[0], s[1], s[2]])) !== JSON.stringify(shape)) fail(tag, what + ': the buttons are ' + JSON.stringify(q.seals.map((s) => [s[0], s[1], s[2]])) + ', want 吃 (grey), 跑, 过, 胡 (grey)');
    if (q.hint.indexOf('要跑 五 吗？') < 0) fail(tag, what + ': the words 要跑 五 吗？ are not on the table: ' + JSON.stringify(q.hint));
    if (JSON.stringify(peng.map((s) => s.slice(0, 3))) !== JSON.stringify([['chi', '吃', true], ['peng', '碰', false], ['pass', '过', false], ['hu', '胡', true]])) fail(tag, what + ': the 碰 question (to compare with) has the buttons ' + JSON.stringify(peng));
    if (JSON.stringify(peng.map((s) => s.slice(3))) !== JSON.stringify(q.seals.map((s) => s.slice(3)))) fail(tag, what + ': the buttons of the question are not where, or as big as, the buttons of the 碰 question: ' + JSON.stringify(q.seals.map((s) => s.slice(3))) + ' vs ' + JSON.stringify(peng.map((s) => s.slice(3))));
    if (!isPhone && q.focus !== 'pao') fail(tag, what + ': keyboard focus is on ' + q.focus + ', want it on 跑');
    const m = await pg.evaluate(isPhone ? MEASURE : MEASURE.replace("q('.mt')", "q('.row')")), ov = m.overlaps.filter((x) => x.indexOf('below fan top') < 0 || isPhone);
    if (ov.length) fail(tag, what + ': overlaps ' + ov.join(', '));
    if (m.off.length) fail(tag, what + ': outside the stage ' + m.off.join(', '));
    if (asked === 1) await pg.screenshot({ path: path.join(OUT, 'pao-' + (isPhone ? w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : '-' + mode) + '-ask.png') });
    // the answer, on the real button (the keyboard on the desktop)
    if (isPhone) await pg.tap(cs.yes ? '[data-act=pao]' : '[data-act=pass]');
    else { if (!cs.yes) await pg.focus('[data-act=pass]'); await pg.keyboard.press('Enter'); }
    const r = await pg.evaluate(PAO_RESULT), N = MODE_N[mode], by = cs.by < 0 ? N + cs.by : cs.by;
    // 跑: the table shows a 跑 of four open cards in place of the 碰 or 偎 (or in the 碰、偎 place, if it was three in hand); 过: the table keeps what it had and the card lands in front of the one who put it out
    const want = cs.yes
      ? { res: ['discard', 0], drawn: [['跑', 4, 0]], melds: [['pao', 4, 6]], five: 0, discards: Array(N).fill([]) }
      : { res: ['draw', (by + 1) % N], drawn: cs.own === 'kan' ? [] : [[cs.own === 'wei' ? '偎' : '碰', 3, cs.own === 'wei' ? 2 : 0]], melds: cs.own === 'kan' ? [] : [[cs.own, 3, cs.own === 'wei' ? 3 : 1]], five: cs.own === 'kan' ? 3 : 0, discards: Array.from({ length: N }, (_, i) => (i === by ? [4] : [])) };
    for (const k of Object.keys(want)) if (JSON.stringify(r[k]) !== JSON.stringify(want[k])) fail(tag, what + ': after the answer ' + k + ' is ' + JSON.stringify(r[k]) + ', want ' + JSON.stringify(want[k]));
    if (r.pending) fail(tag, what + ': a ' + r.pending + ' question is still open after the answer');
    // 打明跑: in 冷江 the seat that put out the 偎'd card is barred even when the player says no to the 跑 (the discard bars); nothing else in these cases bars anybody
    const barred = Array.from({ length: N }, (_, i) => mode === 'lengjiang' && cs.own === 'wei' && cs.src === 'discard' && i === by);
    if (JSON.stringify(r.mingpao) !== JSON.stringify(barred) || r.noChi.length || r.noPeng.length || r.passedHu) fail(tag, what + ': the marks after the answer are not the ones wanted (打明跑 ' + JSON.stringify(r.mingpao) + ', want ' + JSON.stringify(barred) + ', 臭牌 ' + JSON.stringify(r.noChi) + ' ' + JSON.stringify(r.noPeng) + ', 过胡 ' + r.passedHu + ')');
    if (r.msg.indexOf(cs.yes ? '跑' : '没人要') < 0) fail(tag, what + ': the table says ' + JSON.stringify(r.msg));
  }
  // the worst board (every meld row full, 20 discards each, a full hand) with the question on it
  await pg.evaluate(STRESS.replace("U.pending={type:'discard',opts:[1],resolve(){}}", "U.pending={type:'pao',c:12,kind:'wei',resolve(){}}"));
  const m = await pg.evaluate(isPhone ? MEASURE : MEASURE.replace("q('.mt')", "q('.row')")), q = await pg.evaluate(PAO_ASKED);
  const ov = m.overlaps.filter((x) => x.indexOf('below fan top') < 0 || isPhone);
  if (ov.length) fail(tag, 'the fullest board with the question: overlaps ' + ov.join(', '));
  if (m.off.length) fail(tag, 'the fullest board with the question: outside the stage ' + m.off.join(', '));
  if (q.hint.indexOf('要跑 叁 吗？') < 0) fail(tag, 'the fullest board with the question: the words are missing: ' + JSON.stringify(q.hint));
  await pg.screenshot({ path: path.join(OUT, 'pao-' + (isPhone ? w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : '-' + mode) + '-stress.png') });
  console.log(tag, JSON.stringify({ asked, cases: PAO_CASES.length }));
  if (asked !== PAO_CASES.filter((c) => !c.computer).length) fail(tag, 'the table asked ' + asked + ' time(s), want once for each case in which the player holds the 跑');
  await ctx.close();
}
const MODE_N = { qidong: 4, lengjiang: 3 };
// the start page's switch (five phones and the desktop); the question 要跑 X 吗？ on the five phones and the desktop table (祁东) and the three-player table (冷江);
// whole games with the switch off (a phone and the desktop table with 祁东, a phone with 冷江), where the player answers 跑 and 过 by turns if the question comes up
async function paoChecks(browser, name) {
  for (const [w, h] of PHONES) await startSwitch(browser, w, h, true);
  await startSwitch(browser, 1280, 800, false);
  for (const [w, h] of PHONES) await paoStep(browser, w, h, true, 'qidong');
  await paoStep(browser, 1280, 800, false, 'qidong');
  for (const [w, h] of PHONES_3P) await paoStep(browser, w, h, true, 'lengjiang');
  await paoStep(browser, 1280, 800, false, 'lengjiang');
  await phone(browser, name, 390, 700, 'qidong', false); await phone(browser, name, 375, 620, 'lengjiang', false);
  await desktop(browser, name, 'qidong', false);
}

// ---- 立直 (ONLY=lizhi): the button that answers 过 to every 吃 and 碰 for the player while the hand waits ------------------------------------------
// A convenience of the page, not a rule: engine.js is not touched, so what is checked is what the page does and that the engine gets the answers the 过 button gives.
// The positions are set by hand on a game started through the real page (as the 跑 and 吃 checks do): the player holds 一二三 四五六 捌捌八 壹贰 and a 碰 (or 偎) of 拾 worth
// the 起胡 line (冷江: also 肆伍陆 九九九), which waits for 叁 only. 捌 can be 碰ed, 七 can be 吃n (two ways), 叁 wins and could also be 吃n; a 跑 or 提 of 拾 or a 偎 of 捌
// leaves a discard to make: 八 keeps the wait (叁), 壹 changes it (after the 跑 or 提: 贰) or ends it (after the 偎).
//  1. no button while the hand does not wait, and none while a question is asked; the bar is then the usual 吃 碰 过 胡;
//  2. the hand waits and nothing is asked: one 立直 button exactly where 吃 and 碰 were (from the left edge of 吃 to the right edge of 碰, as high as they are), 过 and 胡 where
//     they were, its two lines inside it, nothing on the table overlapping or outside the stage; a tap turns it on (立直中, the mark beside the player's 胡息), a tap turns it off;
//  3. 立直中, a card the player could 碰 or 吃: no question is ever put, the table says 立直中…自动过 with the card, the answer comes at once (no wait of its own), and the game is
//     left exactly as the 过 button leaves it (the same position is played again without 立直 and answered with 过: result, 臭牌, 过张, discards, hand, melds);
//  4. 立直中, a card that wins: 立直 starts with 自动胡 on, and the switch 自动胡：开 stands by the player's 胡息 (one line, inside the stage and on the phone the bottom bar, as high to the finger as the
//     速度 chip of the top bar, on top over its whole height, clear of the buttons, the mark, the words around it and the hand (on the phone: of what the bottom bar leaves to see of the hand), also on the fullest board and with a discard owed). On: no question is put, the table says
//     立直中，自动胡 with the card, the answer comes at once (no wait of its own), the player wins. A tap turns it off (自动胡：关) and on again; pressing 立直 anew starts with it on. Off: the 胡 question is asked, the bar has 立直中, 过 and 胡 and no 吃 or 碰, keyboard focus is on 胡; 过 goes on without asking the 吃 the card also
//     allows and leaves 立直 on; 胡 wins and 立直 is over;
//  5. a forced 偎 / 提 / 跑: 立直 stays through the meld (a discard is owed), the player chooses the discard; after the discard the same wait keeps it and says nothing,
//     another wait or none ends it with one line that says which (the line goes after three events, or when 立直 is pressed again); if the hand still waits the button is on offer again;
//  6. a new deal starts without it; tingSig (which waits count as the same) on hand-written lists; the fullest board with 立直 on.
const LZ_HAND = { qidong: '一二三四五六捌捌八壹贰', lengjiang: '一二三四五六捌捌八壹贰肆伍陆九九九' }, LZ_IDLE = { qidong: '一二三四五六捌捌八壹柒', lengjiang: '一二三四五六捌捌八壹柒肆伍陆九九九' };
function lzSetup({ hand, own, names, keep }) {
  const N = G.n;
  G.io = Object.assign({}, io, { event: window.__ev });          // the real events again (the start froze the global ones)
  G.deck = Array.from({ length: 40 }, (_, i) => i % 20); G.cur = null;
  for (const pl of G.players) { pl.hand = Array(20).fill(0); pl.melds = []; pl.discards = []; pl.noChi = new Set(); pl.noPeng = new Set(); pl.passedHu = 0; pl.dead = false; pl.mingpao = false; }
  for (const ch of hand) G.players[0].hand[names.indexOf(ch)]++;
  G.players[0].melds = [{ kind: own || 'peng', t: 19, cards: [19, 19, 19], hu: G.minHu }];
  for (let i = 1; i < N; i++) for (const t of [8, 8, 9, 9, 11, 11]) G.players[i].hand[t]++;          // 九九 十十 贰贰: none of the cards put on the table below can be claimed by a computer
  U.result = null; U.match = null; U.over = false; U.pending = null; U.chooser = false; U.sel = null; U.msg = ''; if (!keep) { U.lizhi = null; U.lzNote = 0; }
  window.__seen = [];
  if (!window.__render0) { window.__render0 = render; render = function () { window.__render0(); window.__seen.push([U.msg, U.pending ? U.pending.type : null]); }; }          // every redraw: what the table said and what it asked
  render();
}
const LZ_READ = `(()=>{const st=document.getElementById('stage').getBoundingClientRect(),R=(e)=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom}};
const inside=(a,b)=>a.l>=b.l-0.6&&a.r<=b.r+0.6&&a.t>=b.t-0.6&&a.b<=b.b+0.6,at=(e)=>{const r=e.getBoundingClientRect(),h=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);return !!h&&(h===e||e.contains(h))};
const pill=document.querySelector('#stage [data-act=lizhi]'),tag=document.querySelector('#stage .lzt'),bar=[...document.getElementById('stage').children].find((e)=>/z-index:5/.test((e.getAttribute('style')||'').replace(/\\s/g,'')));
const a=document.activeElement,seals=[...document.querySelectorAll('#stage .seal, #stage .big')];
return {lizhi:U.lizhi?U.lizhi.sig:null,pending:U.pending?U.pending.type:null,seals:${SEALS},n:document.querySelectorAll('#stage [data-act=lizhi]').length,
pill:pill&&{b:pill.querySelector('b').textContent,small:pill.querySelector('small').textContent,pressed:pill.getAttribute('aria-pressed'),label:pill.getAttribute('aria-label'),on:pill.classList.contains('on'),disabled:pill.disabled,
fits:[...pill.children].every((c)=>inside(R(c),R(pill))),hit:at(pill),inStage:inside(R(pill),R(document.getElementById('stage')))},
tag:tag&&{text:tag.textContent,n:document.querySelectorAll('#stage .lzt').length,inStage:inside(R(tag),R(document.getElementById('stage'))),seen:at(tag),inBar:!bar||inside(R(tag.parentElement),R(bar)),
clear:seals.every((s)=>{const x=R(s),y=R(tag);return Math.min(x.r,y.r)-Math.max(x.l,y.l)<=0||Math.min(x.b,y.b)-Math.max(x.t,y.t)<=0})},
note:[...document.querySelectorAll('#stage .lzn')].map((e)=>e.textContent),noteIn:[...document.querySelectorAll('#stage .lzn')].every((e)=>inside(R(e),R(e.closest('[aria-live]')))),
msg:U.msg,play:!!document.querySelector('#stage [data-act=play]'),focus:a&&a.dataset?a.dataset.act||null:null}})()`;
// the 自动胡 switch: what it says, where it is, and how high the part is that a finger gets (walked up and down from its middle, at the middle and where the round ends begin; want the height of the top bar's 速度 chip)
const LZ_CHIP = `(()=>{const e=document.querySelector('#stage [data-act=lzauto]');if(!e)return null;const R=(x)=>{const r=x.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom}},r=R(e),st=R(document.getElementById('stage'));
const cut=(a,b)=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>0.6&&Math.min(a.b,b.b)-Math.max(a.t,b.t)>0.6,inside=(a,b)=>a.l>=b.l-0.6&&a.r<=b.r+0.6&&a.t>=b.t-0.6&&a.b<=b.b+0.6;
const fh=document.querySelector('#stage [data-act=fast]').getBoundingClientRect().height,cx=(r.l+r.r)/2,cy=(r.t+r.b)/2,hit=(x,y)=>{const h=document.elementFromPoint(x,y);return h===e};
const bar=[...document.getElementById('stage').children].find((x)=>/z-index:5/.test((x.getAttribute('style')||'').replace(/\\s/g,'')));
return {n:document.querySelectorAll('#stage [data-act=lzauto]').length,text:e.textContent,checked:e.getAttribute('aria-checked'),role:e.getAttribute('role'),label:e.getAttribute('aria-label'),auto:U.lizhi?U.lizhi.auto:null,
inStage:inside(r,st),inBar:!bar||inside(r,R(bar)),oneLine:(()=>{const g=document.createRange();g.selectNodeContents(e.firstChild);const q=[...g.getClientRects()];return q.length===1&&inside({l:q[0].left,t:q[0].top,r:q[0].right,b:q[0].bottom},r)})(),
tall:[cx,r.l+(r.b-r.t)/2,r.r-(r.b-r.t)/2].map((x)=>{let u=0,d=0;while(u<99&&hit(x,cy-u-0.25))u+=0.25;while(d<99&&hit(x,cy+d+0.25))d+=0.25;return u+d}),fh,wide:r.r-r.l>=fh,
over:[...document.querySelectorAll('#stage .seal, #stage .big, #stage .lzt, #stage .fan button, #stage .tgp, #stage .s')].filter((x)=>{const q=R(x);if(bar&&x.closest('.fan'))q.b=Math.min(q.b,R(bar).t);return cut(q,r)}).map((x)=>(x.className||x.tagName)+' '+x.textContent.slice(0,6))
.concat((()=>{const out=[],w=document.createTreeWalker(e.offsetParent,NodeFilter.SHOW_TEXT);for(let n=w.nextNode();n;n=w.nextNode()){if(e.contains(n)||!n.textContent.trim())continue;const g=document.createRange();g.selectNodeContents(n);if([...g.getClientRects()].some((q)=>cut({l:q.left,t:q.top,r:q.right,b:q.bottom},r)))out.push('the words '+n.textContent.trim().slice(0,8))}return out})())}})()`;
// the position after the card on the table has been dealt with, as far as the engine keeps it
const LZ_AFTER = `(async()=>{const t0=performance.now(),r=await window.__r,me=G.players[0];return {ms:performance.now()-t0,state:{res:r.win?['win',r.win.winner]:[r.type,r.p],noChi:[...me.noChi].sort(),noPeng:[...me.noPeng].sort(),discards:G.players.map((p)=>p.discards.slice()),hand:me.hand.slice(),melds:me.melds.map((m)=>[m.kind,m.cards.length]),passedHu:me.passedHu,noChiAll:G.players.map((p)=>[...p.noChi].sort())},
lizhi:U.lizhi?U.lizhi.sig:null,pending:U.pending?U.pending.type:null,seen:window.__seen.slice()}})()`;
// 立直 adds no wait of its own: how long the engine's question (G.io.askPeng / askChi / askHu) took to get its answer, in window.__askMs. The old wait was 150 ms at 最快,
// the answer now comes after one redraw only; LZ_NO_WAIT is the bound, well under the old wait and well over a slow redraw
const LZ_TIME = (fn) => `window.__askMs=null;{const f=G.io.${fn};G.io.${fn}=async(...a)=>{const t=performance.now(),r=await f(...a);window.__askMs=performance.now()-t;return r}};`;
const LZ_NO_WAIT = 100;
// the discard the player owes after a forced meld, played as Game.playRound plays it, up to the event (the table's reaction to the discard is not part of the check)
const LZ_DISCARD = (t) => `(async()=>{const me=G.players[0];if(!U.pending||U.pending.type!=='discard')return 'no discard is asked';U.pending=null;U.sel=null;me.hand[${t}]--;G.cur={p:0,c:${t},src:'discard'};G.nDiscards++;await G.emit('discard',{p:0,c:${t}});return null})()`;
const LZ_FORCED = [
  { name: '碰 of 拾, seat 1 flips 拾: 跑, then 八 is discarded', by: 1, c: 19, meld: 'pao', drop: 7, stays: true },
  { name: '碰 of 拾, seat 1 flips 拾: 跑, then 壹 is discarded', by: 1, c: 19, meld: 'pao', drop: 10, stays: false, say: '听的牌变了，立直已取消', again: '11' },
  { name: 'the player flips 捌: 偎, then 八 is discarded', by: 0, c: 17, meld: 'wei', drop: 7, stays: true },
  { name: 'the player flips 捌: 偎, then 壹 is discarded', by: 0, c: 17, meld: 'wei', drop: 10, stays: false, say: '不再听牌，立直已取消' },
  { name: '偎 of 拾, the player flips 拾: 提, then 八 is discarded', own: 'wei', by: 0, c: 19, meld: 'ti', drop: 7, stays: true }
];
const LZ_SIG = `[tingSig([{c:5,ok:['self']},{c:2,ok:[],passed:true},{c:9,ok:[],lack:2}]),tingSig([{c:2,ok:['flip','discard']},{c:5,ok:[],passed:true}]),tingSig([{c:5,ok:['self']}]),tingSig([{c:9,ok:[],lack:2}]),tingSig([]),tingSig(null),tingSig([{c:12,ok:['self']},{c:3,ok:['self']}])]`;
async function lizhiStep(browser, w, h, isPhone, mode) {
  const tag = browser.browserType().name() + ' 立直 ' + (isPhone ? 'phone ' + w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : ' ' + mode);
  const ctx = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(300);
  const press = (sel) => (isPhone ? pg.tap(sel) : pg.click(sel));
  if (mode !== 'qidong') await press('[data-mode=' + mode + ']');
  await pg.evaluate("window.__ev = io.event; io.event = () => new Promise(() => {}); U.fast = true");
  await press('[data-act=start]');
  const N = MODE_N[mode], hand = LZ_HAND[mode], set = (o) => pg.evaluate(lzSetup, Object.assign({ hand, names: CARD_NAMES }, o)), read = () => pg.evaluate(LZ_READ);
  const acts = (r) => r.seals.map((s) => [s[0], s[2]]), near = (a, b) => Math.abs(a - b) <= 0.6;
  const measure = async (what) => {
    const m = await pg.evaluate(isPhone ? MEASURE : MEASURE.replace("q('.mt')", "q('.row')")), ov = m.overlaps.filter((x) => x.indexOf('below fan top') < 0 || isPhone);
    if (ov.length) fail(tag, what + ': overlaps ' + ov.join(', '));
    if (m.off.length) fail(tag, what + ': outside the stage ' + m.off.join(', '));
  };
  const FOUR = [['chi', true], ['peng', true], ['pass', true], ['hu', true]];
  // what the player reads for it is 听牌 on 冷江 and 立直 on 祁东 (lzName in lizhi.js). LZ is the word of this rule set; the other rule set's word must be nowhere on the table
  // (立直 on 冷江; 听牌中 / 听牌已取消 / a 听牌 button or label on 祁东, where the word 听牌 alone is the title of the hint box of the waits).
  const LZ = mode === 'lengjiang' ? '听牌' : '立直';
  const words = async (what) => {
    const bad = await pg.evaluate((lj) => { const st = document.getElementById('stage'), all = st.innerText + ' ' + [...st.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join(' ') + ' ' + [...st.querySelectorAll('[data-act=lizhi], .lzt, .lzn, [data-act=lzauto]')].map((e) => e.textContent).join(' '); return ((lj ? /立直/g : /听牌(中|已取消|：不吃)/g).exec(all) || [null])[0] && all.replace(/\s+/g, ' ').slice(0, 400); }, mode === 'lengjiang');
    if (bad) fail(tag, what + ': the table has the other rule set\'s word for it (want ' + LZ + ' only): ' + JSON.stringify(bad));
  };
  // 1. the hand does not wait: the usual four grey buttons and no 立直; nor while a question is asked of a hand that waits
  await set({ hand: LZ_IDLE[mode] });
  const idle = await read();
  if (idle.n || JSON.stringify(acts(idle)) !== JSON.stringify(FOUR)) fail(tag, 'a hand that does not wait: the bar is ' + JSON.stringify(acts(idle)) + ' with ' + idle.n + ' 立直 button(s), want 吃 碰 过 胡 (grey) and none');
  await set({});
  await pg.evaluate("U.pending={type:'peng',c:17,resolve(){}};render()");
  const asked = await read();
  if (asked.n || JSON.stringify(acts(asked)) !== JSON.stringify([['chi', true], ['peng', false], ['pass', false], ['hu', true]])) fail(tag, 'a 碰 question to a hand that waits: the bar is ' + JSON.stringify(acts(asked)) + ' with ' + asked.n + ' 立直 button(s), want the usual question and none');
  // 2. the hand waits and nothing is asked: the button, where 吃 and 碰 were
  await set({});
  const off = await read(), chi = idle.seals[0], peng = idle.seals[1];
  if (JSON.stringify(acts(off)) !== JSON.stringify([['lizhi', false], ['pass', true], ['hu', true]])) fail(tag, 'a hand that waits: the bar is ' + JSON.stringify(acts(off)) + ', want 立直, 过 (grey), 胡 (grey)');
  else {
    const z = off.seals[0];
    if (!near(z[3], chi[3]) || !near(z[3] + z[5], peng[3] + peng[5]) || !near(z[4], chi[4]) || !near(z[6], chi[6])) fail(tag, 'the 立直 button is at ' + JSON.stringify(z.slice(3)) + ' [left, top, width, height], want it from the left edge of 吃 ' + JSON.stringify(chi.slice(3)) + ' to the right edge of 碰 ' + JSON.stringify(peng.slice(3)) + ' and as high');
    if (JSON.stringify(off.seals.slice(1).map((s) => s.slice(3))) !== JSON.stringify(idle.seals.slice(2).map((s) => s.slice(3)))) fail(tag, '过 and 胡 moved when the 立直 button came: ' + JSON.stringify(off.seals.slice(1)) + ' vs ' + JSON.stringify(idle.seals.slice(2)));
    if (off.pill.b !== LZ || off.pill.small !== '不吃不碰 只等胡' || off.pill.label !== LZ + '：不吃不碰，只等胡' || off.pill.pressed !== 'false' || off.pill.on) fail(tag, 'the 立直 button on offer reads ' + JSON.stringify(off.pill));
    if (!off.pill.fits || !off.pill.hit || !off.pill.inStage) fail(tag, 'the 立直 button: its lines inside it ' + off.pill.fits + ', on top at its middle ' + off.pill.hit + ', inside the stage ' + off.pill.inStage);
  }
  if (await pg.evaluate(LZ_CHIP)) fail(tag, 'the 自动胡 switch is drawn while 立直 is off');
  if (off.lizhi !== null || off.tag) fail(tag, '立直 is on, or its mark is drawn, before the button was pressed: ' + JSON.stringify([off.lizhi, off.tag]));
  await measure('立直 on offer'); await words('立直 on offer');
  await pg.screenshot({ path: path.join(OUT, 'lizhi-' + (isPhone ? w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : '-' + mode) + '-offer.png') });
  if (isPhone) await pg.tap('[data-act=lizhi]'); else { await pg.focus('[data-act=lizhi]'); await pg.keyboard.press('Enter'); }
  const on = await read();
  if (on.lizhi !== '12') fail(tag, 'after the button was pressed 立直 remembers the wait ' + JSON.stringify(on.lizhi) + ', want "12" (叁)');
  if (JSON.stringify(acts(on)) !== JSON.stringify([['lizhi', false], ['pass', true], ['hu', true]]) || !on.pill || on.pill.b !== LZ + '中' || on.pill.small !== '点一下取消' || on.pill.label !== LZ + '中，点一下取消' || on.pill.pressed !== 'true' || !on.pill.on) fail(tag, '立直中: the bar is ' + JSON.stringify(acts(on)) + ' and the button reads ' + JSON.stringify(on.pill));
  else if (JSON.stringify(on.seals.map((s) => s.slice(3))) !== JSON.stringify(off.seals.map((s) => s.slice(3))) || !on.pill.fits || !on.pill.hit) fail(tag, '立直中: the buttons moved or the words do not fit: ' + JSON.stringify(on.seals) + ' ' + JSON.stringify(on.pill));
  const chipCheck = async (what, want) => {
    const c = await pg.evaluate(LZ_CHIP);
    if (!c) { fail(tag, what + ': there is no 自动胡 switch'); return; }
    if (c.n !== 1 || c.text !== '自动胡：' + (want ? '开' : '关') || c.checked !== String(want) || c.role !== 'switch' || c.auto !== want) fail(tag, what + ': the 自动胡 switch is ' + JSON.stringify([c.n, c.text, c.checked, c.role, c.auto]) + ', want one switch 自动胡：' + (want ? '开' : '关'));
    if (!c.inStage || !c.inBar || !c.oneLine || !(Math.min(...c.tall) >= c.fh - 1) || !c.wide || c.over.length) fail(tag, what + ': the 自动胡 switch: inside the stage ' + c.inStage + (isPhone ? ', inside the bottom bar ' + c.inBar : '') + ', on one line ' + c.oneLine + ', a finger gets ' + JSON.stringify(c.tall) + ' px of height at its middle and ends (the 速度 chip is ' + c.fh.toFixed(1) + ' high)' + ', at least as wide ' + c.wide + ', over ' + JSON.stringify(c.over));
  };
  await chipCheck('立直中', true);
  if (!on.tag || on.tag.text !== LZ + '中' || on.tag.n !== 1 || !on.tag.inStage || !on.tag.seen || !on.tag.inBar || !on.tag.clear) fail(tag, '立直中: the mark beside the 胡息 is ' + JSON.stringify(on.tag) + ', want one ' + LZ + '中, inside the stage' + (isPhone ? ' and the bottom bar' : '') + ', not covered, clear of the buttons');
  await measure('立直中'); await words('立直中');
  { const lab = await pg.evaluate("document.querySelector('#stage [data-act=lzauto]').getAttribute('aria-label')"); if (lab !== LZ + '中自动胡牌：开，点一下关掉') fail(tag, 'the 自动胡 switch is labelled ' + JSON.stringify(lab) + ', want ' + LZ + '中自动胡牌：开，点一下关掉'); }
  await pg.screenshot({ path: path.join(OUT, 'lizhi-' + (isPhone ? w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : '-' + mode) + '-on.png') });
  await press('[data-act=lizhi]');
  const back = await read();
  // the switch: a tap turns 自动胡 off, a tap turns it on; turned off, 立直 pressed off and on again starts with it on
  await press('[data-act=lizhi]'); await press('[data-act=lzauto]'); await chipCheck('自动胡 tapped once', false);
  if ((await read()).lizhi !== '12') fail(tag, 'a tap on the 自动胡 switch took 立直 off');
  if (!isPhone) { await pg.focus('[data-act=lzauto]'); await pg.keyboard.press('Enter'); } else await press('[data-act=lzauto]');
  await chipCheck('自动胡 tapped twice', true);
  await press('[data-act=lzauto]'); await press('[data-act=lizhi]'); await press('[data-act=lizhi]'); await chipCheck('立直 pressed anew after 自动胡 was turned off', true);
  await press('[data-act=lizhi]');
  if (await pg.evaluate(LZ_CHIP)) fail(tag, 'the 自动胡 switch stays after 立直 was taken back');
  if (back.lizhi !== null || back.tag || !back.pill || back.pill.b !== LZ || back.pill.on) fail(tag, 'a second press does not take 立直 back: ' + JSON.stringify([back.lizhi, back.tag, back.pill]));
  // 3. a card to 碰, a card to 吃: answered 过 for the player, and the game is where the 过 button leaves it
  for (const cs of [{ word: '碰', type: 'peng', by: 1, c: 17 }, { word: '吃', type: 'chi', by: N - 1, c: 6 }]) {
    const what = '立直中, seat ' + cs.by + ' discards ' + CARD_NAMES[cs.c] + ' (' + cs.word + ')';
    await set({}); await press('[data-act=lizhi]');
    await pg.evaluate(LZ_TIME('askPeng') + LZ_TIME('askChi') + 'window.__seen=[];window.__r=G.react(' + cs.by + ',' + cs.c + ",'discard');0");
    const auto = await pg.evaluate("Promise.race([" + LZ_AFTER + ",new Promise((ok)=>setTimeout(()=>ok({stuck:U.pending?U.pending.type:'nothing'}),5000))])");
    if (auto.stuck) { fail(tag, what + ': the game waits for ' + auto.stuck); continue; }
    const said = auto.seen.filter((x) => x[0] === LZ + '中，不' + cs.word + ' <b>' + CARD_NAMES[cs.c] + '</b>，自动过');
    if (auto.seen.some((x) => x[1])) fail(tag, what + ': a question was put: ' + JSON.stringify(auto.seen.filter((x) => x[1])));
    if (!said.length) fail(tag, what + ': the table never said ' + LZ + '中，不' + cs.word + ' ' + CARD_NAMES[cs.c] + '，自动过: ' + JSON.stringify(auto.seen.map((x) => x[0])));
    { const ask = await pg.evaluate('window.__askMs'); if (!(ask < LZ_NO_WAIT)) fail(tag, what + ': the 过 reached the game ' + (ask == null ? 'never' : ask.toFixed(0) + ' ms') + ' after the question, want it at once (no wait of its own, under ' + LZ_NO_WAIT + ' ms)'); }
    if (auto.lizhi !== '12' || auto.pending) fail(tag, what + ': afterwards 立直 is ' + JSON.stringify(auto.lizhi) + ' and the table asks ' + auto.pending + ', want it still on and nothing asked');
    if (auto.state.res[0] !== 'draw' || auto.state.res[1] !== (cs.by + 1) % N || auto.state.discards[cs.by].join() !== String(cs.c)) fail(tag, what + ': the game did not go on (' + JSON.stringify(auto.state.res) + ', discards ' + JSON.stringify(auto.state.discards) + '), want the card in front of seat ' + cs.by + ' and the next seat to draw');
    // the same position without 立直, answered with the 过 button
    await set({});
    await pg.evaluate('window.__r=G.react(' + cs.by + ',' + cs.c + ",'discard');0");
    try { await pg.waitForFunction("U.pending && U.pending.type === '" + cs.type + "'", null, { timeout: 5000 }); } catch (e) { fail(tag, what + ': without 立直 the table does not ask to ' + cs.word + ' (the position is not what the check needs)'); continue; }
    await press('[data-act=pass]');
    const hand2 = await pg.evaluate(LZ_AFTER);
    if (JSON.stringify(hand2.state) !== JSON.stringify(auto.state)) fail(tag, what + ': the game is not where the 过 button leaves it: ' + JSON.stringify(auto.state) + ' vs ' + JSON.stringify(hand2.state));
    if ((cs.type === 'peng' ? auto.state.noPeng : auto.state.noChi).join() !== String(cs.c)) fail(tag, what + ': the pass left no mark on ' + CARD_NAMES[cs.c] + ' (' + JSON.stringify([auto.state.noPeng, auto.state.noChi]) + ')');
  }
  // 4. a card that wins, 自动胡 on (as 立直 starts): not asked, one line, no wait of its own, the player's win. 上家 discards 叁 (a 放炮), and the player flips 叁 (自摸)
  for (const by of [N - 1, 0]) {
    const what = '立直中 with 自动胡 on, ' + (by ? 'seat ' + by + ' discards' : 'the player flips') + ' 叁 (胡)';
    await set({}); await press('[data-act=lizhi]');
    await pg.evaluate(LZ_TIME('askHu') + 'window.__seen=[];window.__r=G.react(' + by + ",12,'" + (by ? 'discard' : 'flip') + "');0");
    const auto = await pg.evaluate("Promise.race([" + LZ_AFTER + ",new Promise((ok)=>setTimeout(()=>ok({stuck:U.pending?U.pending.type:'nothing'}),5000))])");
    if (auto.stuck) { fail(tag, what + ': the game waits for ' + auto.stuck); continue; }
    if (auto.seen.some((x) => x[1])) fail(tag, what + ': a question was put: ' + JSON.stringify(auto.seen.filter((x) => x[1])));
    if (!auto.seen.some((x) => x[0] === LZ + '中，自动胡 <b>叁</b>')) fail(tag, what + ': the table never said ' + LZ + '中，自动胡 叁: ' + JSON.stringify(auto.seen.map((x) => x[0])));
    { const ask = await pg.evaluate('window.__askMs'); if (!(ask < LZ_NO_WAIT)) fail(tag, what + ': the 胡 reached the game ' + (ask == null ? 'never' : ask.toFixed(0) + ' ms') + ' after the question, want it at once (no wait of its own, under ' + LZ_NO_WAIT + ' ms)'); }
    if (auto.state.res.join() !== 'win,0' || auto.lizhi !== null || auto.state.passedHu) fail(tag, what + ': got ' + JSON.stringify(auto.state.res) + ' with 立直 ' + JSON.stringify(auto.lizhi) + ' and 过胡 ' + auto.state.passedHu + ', want the player\'s win, 立直 over and no 过胡');
  }
  // 自动胡 turned off: asked as always, with 立直中, 过 and 胡 only. 上家 discards 叁, which the player could also 吃
  for (const yes of [false, true]) {
    const what = '立直中 with 自动胡 off, seat ' + (N - 1) + ' discards 叁 (胡), answered ' + (yes ? '胡' : '过');
    await set({});
    if (isPhone) { await pg.tap('[data-act=lizhi]'); await pg.tap('[data-act=lzauto]'); } else { await pg.focus('[data-act=lizhi]'); await pg.keyboard.press('Enter'); await pg.focus('[data-act=lzauto]'); await pg.keyboard.press('Enter'); }
    await pg.evaluate('window.__seen=[];window.__r=G.react(' + (N - 1) + ",12,'discard');0");
    try { await pg.waitForFunction("U.pending && U.pending.type === 'hu'", null, { timeout: 5000 }); } catch (e) { fail(tag, what + ': the table does not ask 胡'); continue; }
    const q = await read();
    if (JSON.stringify(acts(q)) !== JSON.stringify([['lizhi', false], ['pass', false], ['hu', false]]) || !q.pill.on) fail(tag, what + ': the bar of the question is ' + JSON.stringify(acts(q)) + ', want 立直中, 过, 胡');
    if (!isPhone && q.focus !== 'hu') fail(tag, what + ': keyboard focus is on ' + q.focus + ', want it on 胡 (it was on the 自动胡 switch)');
    if (!yes) await chipCheck(what + ', the question', false);
    if (!yes) { await measure('the 胡 question in 立直'); await pg.screenshot({ path: path.join(OUT, 'lizhi-' + (isPhone ? w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : '-' + mode) + '-hu.png') }); }
    if (isPhone) await pg.tap(yes ? '[data-act=hu]' : '[data-act=pass]'); else if (yes) await pg.keyboard.press('Enter'); else await pg.click('[data-act=pass]');
    if (!yes) {      // a passed win ends 立直 (the hand cannot win for now, so passing 吃 and 碰 would be for nothing): the 吃 of the same card is asked as always
      try { await pg.waitForFunction("U.pending && U.pending.type === 'chi'", null, { timeout: 5000 }); } catch (e) { fail(tag, what + ': the 吃 of 叁 is not asked after the passed win (立直 should be over)'); continue; }
      const st = await pg.evaluate("({lz:U.lizhi,why:U.lzWhy,note:U.lzNote,passed:!!G.players[0].passedHu,pill:!!document.querySelector('#stage [data-act=lizhi]'),tag:!!document.querySelector('#stage .lzt')})");
      if (st.lz !== null || st.why !== '放过了胡，' + LZ + '已取消' || !st.note || !st.passed || st.pill || st.tag) fail(tag, what + ': after the 过 ' + JSON.stringify(st) + ', want 立直 over with its reason, 过胡 marked, no 立直 button or mark in the 吃 question');
      if (isPhone) await pg.tap('[data-act=pass]'); else await pg.click('[data-act=pass]');
      const r2 = await pg.evaluate("Promise.race([" + LZ_AFTER + ",new Promise((ok)=>setTimeout(()=>ok({stuck:U.pending?U.pending.type:'nothing'}),5000))])");
      if (r2.stuck) fail(tag, what + ': the game waits for ' + r2.stuck);
      else if (r2.state.res.join() !== 'draw,0' || r2.state.noChi.join() !== '12' || r2.lizhi !== null) fail(tag, what + ': afterwards ' + JSON.stringify([r2.state.res, r2.state.noChi, r2.lizhi]) + ', want the next seat to draw, 臭牌 marked and 立直 off');
      continue;
    }
    const r = await pg.evaluate("Promise.race([" + LZ_AFTER + ",new Promise((ok)=>setTimeout(()=>ok({stuck:U.pending?U.pending.type:'nothing'}),5000))])");
    if (r.stuck) { fail(tag, what + ': the game waits for ' + r.stuck); continue; }
    if (yes) { if (r.state.res.join() !== 'win,0' || r.lizhi !== null) fail(tag, what + ': got ' + JSON.stringify(r.state.res) + ' with 立直 ' + JSON.stringify(r.lizhi) + ', want the player\'s win and 立直 over'); continue; }
  }
  // 5. a forced 偎 / 提 / 跑 and the discard after it
  for (const cs of LZ_FORCED) {
    const what = cs.name;
    await set({ own: cs.own }); await press('[data-act=lizhi]');
    await pg.evaluate('window.__r=G.react(' + cs.by + ',' + cs.c + ",'flip');0");
    try { await pg.waitForFunction("window.__r && G.players[0].melds.length === 2 || G.players[0].melds[0].cards.length === 4", null, { timeout: 5000 }); } catch (e) { fail(tag, what + ': the meld was not made'); continue; }
    const res = await pg.evaluate("window.__r.then((r)=>[r.type,r.p,G.players[0].melds.map((m)=>m.kind).join()])");
    if (res[0] !== 'discard' || res[1] !== 0 || res[2].split(',').indexOf(cs.meld) < 0) { fail(tag, what + ': got ' + JSON.stringify(res) + ', want the ' + cs.meld + ' and a discard by the player'); continue; }
    await pg.evaluate("U.pending={type:'discard',opts:discardable(G.players[0]),resolve(){}};render()");          // the question Game.playRound puts next
    const mid = await read();
    if (mid.lizhi !== '12' || mid.note.length || !mid.tag || !mid.tag.inStage || !mid.tag.inBar || !mid.tag.clear) fail(tag, what + ': with the discard still owed 立直 is ' + JSON.stringify(mid.lizhi) + ', the mark ' + JSON.stringify(mid.tag) + ', the line ' + JSON.stringify(mid.note) + '; want it on, marked, nothing said');
    if (!isPhone && !(mid.pill && mid.pill.on && !mid.pill.disabled)) fail(tag, what + ': with the discard still owed the 立直中 button is not on the bar: ' + JSON.stringify(mid.pill));
    if (mid.pending !== 'discard' || mid.play !== isPhone) fail(tag, what + ': the discard is not the player\'s to choose (asked: ' + mid.pending + ', 打出 button: ' + mid.play + ')');
    if (cs === LZ_FORCED[0]) { await measure('choosing a discard in 立直'); await chipCheck('choosing a discard in 立直', true); }
    const err = await pg.evaluate(LZ_DISCARD(cs.drop));
    if (err) { fail(tag, what + ': ' + err); continue; }
    // the card played flies to the table from its place in the fan (fly.js: 100 ms on 最快, well inside the event's wait), but WebKit can start the flight late and the card
    // still be by the fan when the wait is over: wait until nothing flies before the table is read and measured (polled on a timer, as WebKit's frames are what run late; at most 2 s)
    await pg.waitForFunction(() => !document.querySelector('#stage .fly'), null, { polling: 25, timeout: 2000 }).catch(() => {});
    const end = await read();
    if (cs.stays) { if (end.lizhi !== '12' || end.note.length || !end.tag) fail(tag, what + ': the wait is the same (叁), but 立直 is ' + JSON.stringify(end.lizhi) + ', the mark ' + JSON.stringify(end.tag) + ', the line ' + JSON.stringify(end.note)); continue; }
    if (end.lizhi !== null || end.tag || JSON.stringify(end.note) !== JSON.stringify([cs.say.replace('立直', LZ)]) || !end.noteIn) fail(tag, what + ': the wait is not the same, but 立直 is ' + JSON.stringify(end.lizhi) + ', the mark ' + JSON.stringify(end.tag) + ', the line ' + JSON.stringify(end.note) + ' (inside its box: ' + end.noteIn + '); want it off and one line ' + cs.say.replace('立直', LZ));
    await measure('the line that 立直 ended'); await words('the line that 立直 ended');
    if (cs === LZ_FORCED[1]) await pg.screenshot({ path: path.join(OUT, 'lizhi-' + (isPhone ? w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : '-' + mode) + '-ended.png') });
    if ((end.pill ? end.pill.b : null) !== (cs.again ? LZ : null)) fail(tag, what + ': afterwards the button is ' + JSON.stringify(end.pill && end.pill.b) + ', want ' + (cs.again ? '立直 on offer again (the hand waits for 贰)' : 'none (the hand does not wait)'));
    if (cs.again) { await press('[data-act=lizhi]'); const re = await read(); if (re.lizhi !== cs.again || re.note.length) fail(tag, what + ': 立直 again remembers ' + JSON.stringify(re.lizhi) + ' and the line is ' + JSON.stringify(re.note) + ', want the new wait ' + cs.again + ' and the line gone'); continue; }
    const lines = [];
    for (let k = 0; k < 3; k++) { await pg.evaluate("G.emit('flip',{p:1,c:0})"); lines.push((await read()).note.length); }
    if (lines.join() !== '1,1,0') fail(tag, what + ': over the next three events the line is there ' + lines.join() + ' time(s), want 1,1,0');
  }
  // 6. which waits count as the same
  const sig = await pg.evaluate(LZ_SIG);
  if (JSON.stringify(sig) !== JSON.stringify(['2,5', '2,5', '5', '', '', '', '3,12'])) fail(tag, 'tingSig gives ' + JSON.stringify(sig) + ', want the cards that reach the 起胡 line (过胡 or not), in order, whatever the way they may arrive');
  // the fullest board with 立直 on, and with it on offer
  await set({}); await press('[data-act=lizhi]');
  await pg.evaluate(STRESS.replace("U.pending={type:'discard',opts:[1],resolve(){}}", 'U.pending=null;G.players[0].dead=true;G.players[0].mingpao=true'));
  const full = await read();
  if (!full.pill || !full.pill.on || !full.pill.fits || !full.pill.hit || !full.tag || !full.tag.inStage || !full.tag.inBar || !full.tag.clear) fail(tag, 'the fullest board in 立直: the button ' + JSON.stringify(full.pill) + ', the mark ' + JSON.stringify(full.tag));
  await measure('the fullest board in 立直'); await chipCheck('the fullest board in 立直', true);
  await pg.screenshot({ path: path.join(OUT, 'lizhi-' + (isPhone ? w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : '-' + mode) + '-stress.png') });
  // a new deal starts without it (the deal of a real round, with 立直 left on by hand)
  await set({}); await press('[data-act=lizhi]');
  const before = (await read()).lizhi;
  await pg.evaluate("U.msg='';G.playRound();0");
  try { await pg.waitForFunction("U.msg.indexOf('坐庄') >= 0", null, { timeout: 5000 }); } catch (e) { fail(tag, 'the new round was not dealt'); }
  const dealt = await read();
  if (before !== '12' || dealt.lizhi !== null || dealt.tag || (dealt.pill && dealt.pill.on)) fail(tag, 'a new deal: 立直 was ' + JSON.stringify(before) + ' before and is ' + JSON.stringify(dealt.lizhi) + ' after (mark ' + JSON.stringify(dealt.tag) + '), want it on before and gone after');
  // a round that has just ended (黄牌 here; a win is the same): while its message is up and before the result page, 立直 is not on offer although the hand still waits and nothing is asked
  await set({});
  const ended = await pg.evaluate(async () => { const n0 = document.querySelectorAll('#stage [data-act=lizhi]').length, p = G.emit('huang', { pays: G.players.map(() => 0) });
    await new Promise((r) => setTimeout(r, 30)); const n1 = document.querySelectorAll('#stage [data-act=lizhi]').length; await p; return { n0, n1, n2: document.querySelectorAll('#stage [data-act=lizhi]').length }; });
  if (ended.n0 !== 1 || ended.n1 || ended.n2) fail(tag, 'a round that has ended must not offer 立直 until the next deal: buttons before / during / after the 黄牌 message ' + JSON.stringify(ended));
  console.log(tag, JSON.stringify({ pill: off.seals[0] && off.seals[0].slice(3), seal: chi.slice(5), forced: LZ_FORCED.length }));
  await ctx.close();
}
const LZ_PHONES = PHONES.concat([[320, 568], [390, 844]]);
const LZ_PHONES_3P = PHONES_3P.concat([[320, 568]]);          // 冷江 on the smallest phone too
// how many cards are left is written as 剩 N 张, on both rule sets: in the phone's top bar (which said 牌墩 N) and under the desktop's deck (牌墩剩 N 张). With 9, 19 and 39 cards left:
// the words, one line, inside the stage; in the phone's top bar it is no wider than 52 stage px with two digits (牌墩 19 was 45: the bar is to get one more chip), over no other
// chip of the bar and the title is not cut.
const DECK_READ = `(()=>{const st=document.getElementById('stage'),R=(e)=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom}},k=480/st.getBoundingClientRect().width;
const e=st.querySelector('.dk'),bar=e&&e.parentElement,sib=bar?[...bar.children].filter((x)=>x!==e&&x.getBoundingClientRect().width>0):[],r=e&&R(e),s=R(st),h1=st.querySelector('h1');
const desk=[...st.querySelectorAll('div')].filter((d)=>!d.children.length||[...d.children].every((c)=>c.tagName==='B')).map((d)=>d.textContent).filter((t)=>/剩/.test(t));
return {phone:e&&{text:e.textContent,w:(r.r-r.l)*k,h:(r.b-r.t)*k,in:r.l>=s.l-0.6&&r.r<=s.r+0.6&&r.t>=s.t-0.6,over:sib.filter((x)=>{const y=R(x);return Math.min(r.r,y.r)-Math.max(r.l,y.l)>0.6&&Math.min(r.b,y.b)-Math.max(r.t,y.t)>0.6}).map((x)=>x.textContent),cut:!!h1&&h1.scrollWidth>h1.clientWidth+1},desk,all:st.innerText}})()`;
async function deckWords(browser, w, h, isPhone, mode) {
  const tag = browser.browserType().name() + ' 剩 N 张 ' + (isPhone ? 'phone ' + w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : ' ' + mode);
  const ctx = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(300);
  const press = (sel) => (isPhone ? pg.tap(sel) : pg.click(sel));
  if (mode !== 'qidong') await press('[data-mode=' + mode + ']');
  await pg.evaluate("io.event = () => new Promise(() => {}); U.fast = true");
  await press('[data-act=start]'); await pg.waitForTimeout(200);
  for (const n of [9, 19, 39]) {
    await pg.evaluate("G.deck.length = " + n + "; while (G.deck.length < " + n + ") G.deck.push(0); render()");
    const r = await pg.evaluate(DECK_READ), what = n + ' cards left';
    if (isPhone) {
      if (!r.phone) { fail(tag, what + ': the top bar has no count of the cards left (.dk)'); continue; }
      if (r.phone.text !== '剩 ' + n + ' 张') fail(tag, what + ': the top bar says ' + JSON.stringify(r.phone.text) + ', want 剩 ' + n + ' 张');
      if (/牌墩\s*\d/.test(r.all)) fail(tag, what + ': the table still says 牌墩 N');
      if (r.phone.h > 26 || !r.phone.in || r.phone.over.length || r.phone.cut) fail(tag, what + ': the count in the top bar is ' + JSON.stringify(r.phone) + ', want one line inside the stage, over no other chip, the title whole');
      if (n < 100 && r.phone.w > 52) fail(tag, what + ': the count in the top bar is ' + r.phone.w.toFixed(1) + ' stage px wide, want at most 52');
    } else if (r.phone || r.desk.length !== 1 || r.desk[0] !== '牌墩剩 ' + n + ' 张') fail(tag, what + ': under the deck ' + JSON.stringify(r.desk) + (r.phone ? ' and a phone count' : '') + ', want one line 牌墩剩 ' + n + ' 张');
  }
  await ctx.close();
}
// ---- a press that a question cuts in two (ui.js: "A question that comes under the finger"; lzPress in lizhi.js) -------------------------------------------------
// On 最快 a computer's discard puts the question 吃 碰 过 胡 up a third of a second after the 立直 button showed, often while a finger is on its way down or already down.
// The position of the 立直 checks above (the hand waits for 叁); seat 1 discards 捌, which the player can 碰. The finger (Chromium: touch, through CDP as the other touch
// checks) or the mouse comes down, the question comes while it is held (the bar turns into 吃 碰 过 胡 under it), then it is let go where it came down:
//  - down on 立直: 立直 is on (it remembers 叁) and the 碰 question is answered as 立直 answers it, 过 (no 碰 taken); the table says so;
//  - down on the grey 过 or the grey 胡: nothing is answered, the question stays up, 立直 stays off;
//    also when the press and the question fall in the same millisecond: WebKit (Safari) gives the page its times to the millisecond only, and a question a few ms after the press
//    (as here) then often reads as asked at the very moment the press came down (the clock is held still here, so that this happens on every run and in every browser);
//  - a press that begins after the question came answers it as always: 碰 on 碰 takes the 碰;
//  - the result page: a press that came down before it was drawn and is let go on 下一局 does not take the page away, a press that begins after it does.
// Not checked here: a touch that the phone took before the question was drawn but handed to the page after (it then comes down on 碰 itself, inside the place 立直 had: U.lzWas).
async function lizhiCut(browser) {
  const name = browser.browserType().name();
  for (const phone of name === 'chromium' ? [false, true] : [false]) {
    const tag = name + ' 立直 cut by a question ' + (phone ? 'phone 390x844 (touch)' : 'desktop (mouse)');
    const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
    const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
    await pg.goto(URL); await pg.waitForTimeout(300);
    await pg.evaluate("window.__ev = io.event; io.event = () => new Promise(() => {}); U.fast = true");
    if (phone) await pg.tap('[data-act=start]'); else await pg.click('[data-act=start]');
    await pg.waitForTimeout(200);
    const cdp = phone ? await ctx.newCDPSession(pg) : null;
    const down = async (p) => { if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] }); else { await pg.mouse.move(p.x, p.y); await pg.mouse.down(); } };
    const up = async () => { if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await pg.mouse.up(); await pg.waitForTimeout(150); };
    const at = (sel) => pg.evaluate((s) => { const e = document.querySelector('#stage ' + s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; }, sel);
    const set = () => pg.evaluate(lzSetup, { hand: LZ_HAND.qidong, names: CARD_NAMES });
    const ask = async (what) => {
      await pg.evaluate("window.__r = G.react(1, 17, 'discard'); 0");
      try { await pg.waitForFunction("U.pending && U.pending.type === 'peng'", null, { timeout: 3000 }); } catch (e) { fail(tag, what + ': the 碰 question was not asked'); return false; }
      const bar = await pg.evaluate("({ lz: !!document.querySelector('#stage [data-act=lizhi]'), peng: !!document.querySelector('#stage [data-act=peng]') })");
      if (bar.lz || !bar.peng) { fail(tag, what + ': with the question up the bar still has 立直 or has no 碰 (' + JSON.stringify(bar) + '): the check tests nothing'); return false; }
      return true;
    };
    const state = () => pg.evaluate("({ lizhi: U.lizhi ? U.lizhi.sig : null, pending: U.pending ? U.pending.type : null, msg: U.msg.replace(/<[^>]*>/g, '') })");
    const after = () => pg.evaluate("(async () => { const r = await Promise.race([window.__r, new Promise((res) => setTimeout(() => res('hung'), 4000))]); return { r: r === 'hung' ? r : 'done', melds: G.players[0].melds.map((m) => m.kind) }; })()");
    for (const what of ['lizhi', 'pass', 'hu', 'pass0']) {
      const say = { lizhi: '立直', pass: '过 (grey)', hu: '胡 (grey)', pass0: '过 (grey), in the same millisecond as the question,' }[what] + ' pressed before the 碰 question and let go after it';
      await set();
      const p = await at('[data-act=' + what.replace('0', '') + ']');
      if (!p) { fail(tag, say + ': there is no such button before the question'); continue; }
      if (what === 'pass0') await pg.evaluate('window.__now = performance.now; const t = performance.now(); performance.now = () => t; 0');          // the page's clock held still from the press to the question
      await down(p);
      const ok = await ask(say);
      if (what === 'pass0') await pg.evaluate('performance.now = window.__now; 0');
      await up();
      if (!ok) continue;
      const s = await state();
      if (what === 'lizhi') {
        const said = await pg.evaluate("window.__seen.map((x) => x[0].replace(/<[^>]*>/g, '')).filter((m) => m.indexOf('立直中，不碰') >= 0)");          // every redraw since the position was set (lzSetup): the game goes on at once, so the line may be gone already
        if (s.lizhi !== '12' || s.pending === 'peng' || said.join() !== '立直中，不碰 捌，自动过') fail(tag, say + ': 立直 is ' + JSON.stringify(s.lizhi) + ', the question ' + s.pending + ', the table said ' + JSON.stringify(said) + '; want 立直 on (12), the 碰 question answered 过, 立直中，不碰 捌，自动过 said');
        const a = await after();
        if (a.r !== 'done' || a.melds.join() !== 'peng') fail(tag, say + ': the player\'s melds are ' + a.melds.join() + ' (' + a.r + '), want only the 碰 of 拾 they had');
      } else if (s.pending !== 'peng' || s.lizhi) fail(tag, say + ': the question is ' + s.pending + ' and 立直 ' + JSON.stringify(s.lizhi) + ', want the 碰 question still up, unanswered, and 立直 off');
    }
    // a press that begins after the question answers it
    await set();
    if (await ask('碰 pressed after the question came')) {
      const p = await at('[data-act=peng]'); await down(p); await up();
      let taken = true; try { await pg.waitForFunction("G.players[0].melds.length === 2", null, { timeout: 3000 }); } catch (e) { taken = false; }          // the 碰 is taken and a discard is owed (not made here)
      const m = await pg.evaluate("G.players[0].melds.map((m) => m.kind).join()");
      if (!taken || m !== 'peng,peng') fail(tag, '碰 pressed after the question came: the player\'s melds are ' + m + ', want the 碰 of 捌 taken');
    }
    // the result page, the same way: a press that came down on the table before the page was drawn, right where 下一局 then is, does not press it (the page would be gone unseen);
    // a press that begins after it does. The round ends when the check says so (window.__end), through the page's own loop
    await set();
    await pg.evaluate("G.playRound = () => new Promise((r) => { window.__end = () => r({ type: 'huang', pays: G.players.map(() => 0) }); }); loop(); 0");
    const ends = async () => { await pg.evaluate('window.__end(); 0'); await pg.waitForFunction("U.result && document.querySelector('#stage [data-act=next]')", null, { timeout: 3000 }); };
    await ends();
    const nx = await at('[data-act=next]');
    await pg.evaluate("(async () => { U.next(); await new Promise((r) => setTimeout(r, 0)); render(); })()");
    if (await pg.evaluate("!!U.result || !!document.querySelector('#stage [data-act=next]')")) fail(tag, 'the result page is still up after U.next(): the check of a press before it tests nothing');
    else {
      await down(nx); await ends(); await up();
      if (!(await pg.evaluate('!!U.result'))) fail(tag, 'a press that came down before the result page and was let go on 下一局 skipped the page');
      else { await down(nx); await up(); if (await pg.evaluate('!!U.result')) fail(tag, 'a press on 下一局 that began after the result page came did nothing'); }
    }
    await ctx.close();
  }
}
// ---- every button at 最快, pressed as a finger presses it -------------------------------------------------------------------------------------------------
// Real rounds at 最快 (the computers play, nothing is frozen), with presses at random moments on whatever the table offers: the hand's cards and every button on the stage
// but 换玩法 (it leaves the table), 保存并退出 and the 速度 chip (it would leave 最快; its press across a redraw is the speed part's). Each press is held 20 to 140 ms, as a tap is.
// Wrong: a page error; a question (吃 碰 过 胡 跑) answered by a press that came down before it was asked, unless that press began on 立直 (which answers 吃 and 碰 with 过);
// a press that came down on 立直 and was let go there, counted as anything but exactly one press of 立直 (lzPress), whatever came between.
const TAP_SPY = `(() => {
  window.__bad = []; window.__lz = 0; window.__asked = 0; window.__last = null;
  const evAt = (e) => { const now = performance.now(), t = e.timeStamp; return t > 0 && t <= now ? t : now; };
  const inBox = (r, x, y) => !!r && x >= r.left - 1 && x <= r.right + 1 && y >= r.top - 1 && y <= r.bottom + 1;
  window.addEventListener('pointerdown', (e) => { const at = evAt(e), b = e.target.closest ? e.target.closest('#stage button') : null;
    window.__down = window.__last = { at, lz: (!!b && b.dataset.act === 'lizhi') || (at < (U.askAt || 0) && inBox(U.lzWas, e.clientX, e.clientY)), on: b ? b.dataset.act || b.dataset.plan || '' : '' }; }, true);
  const p0 = lzPress; lzPress = function (cut) { window.__lz++; return p0(cut); };
  const a0 = ask; ask = function (pending) {
    const pr = a0(pending);
    if (pending.type !== 'discard') { window.__asked++; const q = { type: pending.type, at: U.askAt }, r0 = pending.resolve;
      pending.resolve = (v) => { const d = window.__last; if (d && d.at < q.at && !d.lz) window.__bad.push(q.type + ' answered ' + JSON.stringify(v) + ' by a press on ' + d.on + ' that came down ' + (q.at - d.at).toFixed(0) + ' ms before it was asked'); r0(v); }; }
    return pr;
  };
})()`;
const TAP_PICK = `(() => { const st = document.getElementById('stage');
  const all = [...st.querySelectorAll('button, .fan .s')].filter((e) => { const a = e.dataset.act; if (a === 'menu' || a === 'svquit' || a === 'fast' || e.dataset.speed || e.dataset.mode || e.dataset.face) return false;
    const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return false; const h = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); return !!h && (h === e || e.contains(h)); });
  const lz = all.filter((e) => e.dataset.act === 'lizhi'), q = all.filter((e) => ['chi', 'peng', 'pass', 'hu', 'pao', 'play'].indexOf(e.dataset.act) >= 0 || e.dataset.plan != null);
  const from = lz.length && Math.random() < 0.5 ? lz : q.length && Math.random() < 0.5 ? q : all; if (!from.length) return null;
  const e = from[Math.floor(Math.random() * from.length)], r = e.getBoundingClientRect();
  return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, lz: e.dataset.act === 'lizhi', what: e.dataset.act || e.dataset.plan || 'card' }; })()`;
async function fastTaps(browser) {
  const name = browser.browserType().name();
  for (const phone of name === 'chromium' ? [true, false] : [false]) {
    const tag = name + ' every button at 最快 ' + (phone ? 'phone 390x844 (touch)' : 'desktop (mouse)');
    const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
    const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
    await pg.goto(URL); await pg.waitForTimeout(300);
    if (phone) await pg.tap('[data-act=start]'); else await pg.click('[data-act=start]');
    await pg.evaluate('U.fast = true; ' + TAP_SPY);
    const cdp = phone ? await ctx.newCDPSession(pg) : null;
    const seen = {}; let lzTaps = 0, lzGone = 0, rounds = 0;
    const t0 = Date.now();
    while (Date.now() - t0 < 45000) {
      if (await pg.evaluate("!!document.querySelector('#stage [data-act=start]')")) { rounds++; await pg.evaluate("document.querySelector('#stage [data-act=start]').click()"); await pg.evaluate('U.fast = true'); continue; }
      const p = await pg.evaluate(TAP_PICK);
      if (!p) { await pg.waitForTimeout(50); continue; }
      seen[p.what] = (seen[p.what] || 0) + 1;
      const lz0 = await pg.evaluate('window.__down = null, window.__lz');
      if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] }); else { await pg.mouse.move(p.x, p.y); await pg.mouse.down(); }
      await pg.waitForTimeout(20 + Math.floor(Math.random() * 120));
      if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await pg.mouse.up();
      await pg.waitForTimeout(80 + Math.floor(Math.random() * 300));
      // the game plays on between TAP_PICK and the press, and a redraw there (the round ends, the wait changes) can take 立直 away: then the press never came down on it.
      // So whether it did is what the page saw at pointerdown (__down), not what was picked
      const [n, onLz] = await pg.evaluate(`[window.__lz - ${lz0}, !!window.__down && window.__down.lz]`);
      if (p.lz && !onLz) lzGone++;
      if (onLz) { lzTaps++; if (n !== 1) fail(tag, 'a press that came down on 立直 and was let go there counted as ' + n + ' presses of 立直, want 1'); }
    }
    const r = await pg.evaluate('({ bad: window.__bad.slice(0, 5), n: window.__bad.length, asked: window.__asked })');
    if (r.n) fail(tag, r.n + ' question(s) answered by a press that came down before they were asked: ' + r.bad.join('; '));
    console.log(tag, JSON.stringify({ questions: r.asked, lzTaps, lzGone, rounds, presses: seen }));
    await ctx.close();
  }
}
async function lizhiChecks(browser) {
  for (const mode of ['qidong', 'lengjiang']) { for (const [w, h] of [[320, 568], [390, 844]]) await deckWords(browser, w, h, true, mode); await deckWords(browser, 1280, 800, false, mode); }
  for (const [w, h] of LZ_PHONES) await lizhiStep(browser, w, h, true, 'qidong');
  await lizhiStep(browser, 1280, 800, false, 'qidong');
  for (const [w, h] of LZ_PHONES_3P) await lizhiStep(browser, w, h, true, 'lengjiang');
  await lizhiStep(browser, 1280, 800, false, 'lengjiang');
  await lizhiCut(browser);
  await fastTaps(browser);
}

// ---- 电脑出牌速度: 慢 / 中 / 快 (ONLY=speed) ------------------------------------------------------------------------------
// The waits after a computer's move (sleep in ui.js) are the old ones on 快, 1.6 times as long on 中 and 2.5 times on 慢; a page nobody chose a speed on opens on 中; the choice is
// made on the start page (a row of three under the switches) or with the 速度 chip on the table (慢 → 中 → 快 → 最快, which is U.fast: a third of the 快 waits), and is kept in localStorage.
// Every other test of this file opens the page with ?speed=fast (URL), which is 快 whatever is stored and stores nothing; the pages here are opened without it (URL_PLAIN), as a player gets them.
//  - a new player's page: 中, the row says so, nothing is stored yet; a page of the other tests: 快; ?speed= wins over what is stored, is not stored itself, and rubbish there is ignored;
//  - the row on the five phones, on 320×568 and on the desktop, on both rule sets: three buttons 慢 中 快 after the words 电脑出牌速度, inside the panel, as high as the switches, not over each other,
//    the words or the switches, each can be scrolled to and hit (at least the 2200 px² the switches must have); a tap chooses, choosing a rule set leaves the speed alone;
//  - the waits themselves, timed in the page: sleep(200) on each speed, sleep(900) on U.fast under each speed (300 ms, held under 390: see there), and io.event after a flip (800 ms on 快) and after a drop (450 ms on 快);
//  - the choice survives loading the page again and a new page; rubbish in localStorage reads as 中; without localStorage the page works and keeps the choice while it is open;
//  - the chip on the table goes round its four states, says which one is on, stores the speed, the next wait follows it, and it stays inside the top bar clear of its neighbours.
const SPD_KEY = 'hnzp.speed.v1';          // SPEED_KEY in ui.js
const SPD_MULT = { slow: 2.5, mid: 1.6, fast: 1 }, SPD_NAME = { slow: '慢', mid: '中', fast: '快' }, SPD_KEYS = ['slow', 'mid', 'fast'], SPD_DEFAULT = 'mid';
const SPD_READ = `(()=>{const row=document.querySelector('#stage .panel .spd');let stored='(threw)';try{stored=localStorage.getItem(${JSON.stringify(SPD_KEY)})}catch(e){}
return {speed:U.speed,fast:U.fast,mult:SPEEDS[U.speed],stored,row:!!row,role:row&&row.getAttribute('role'),label:row&&row.getAttribute('aria-label'),words:row&&row.firstElementChild.textContent,inArea:!!(row&&row.closest('.spb')),afterTogs:!!(row&&row.previousElementSibling&&row.previousElementSibling.classList.contains('togs')),
btns:row?[...row.querySelectorAll('button')].map((b)=>({k:b.dataset.speed,text:b.textContent,pressed:b.getAttribute('aria-pressed')})):[]}})()`;
function spdCheck(tag, where, got, want, stored) {
  if (got.speed !== want) fail(tag, where + ': U.speed is ' + got.speed + ', want ' + want);
  if (got.mult !== SPD_MULT[want]) fail(tag, where + ': the waits are multiplied by ' + got.mult + ', want ' + SPD_MULT[want]);
  if (stored !== undefined && got.stored !== stored) fail(tag, where + ': localStorage holds ' + JSON.stringify(got.stored) + ', want ' + JSON.stringify(stored));
  if (!got.row) return;          // on the table: no row
  if (!got.inArea || !got.afterTogs) fail(tag, where + ': the speed row must be in the scrolling part, right under the switches');
  if (got.role !== 'group' || got.label !== '电脑出牌速度' || got.words !== '电脑出牌速度') fail(tag, where + ': the speed row is role ' + got.role + ', labelled "' + got.label + '", reads "' + got.words + '"');
  if (got.btns.map((b) => b.k).join() !== SPD_KEYS.join() || got.btns.map((b) => b.text).join('') !== SPD_KEYS.map((k) => SPD_NAME[k]).join('')) fail(tag, where + ': the speed buttons are ' + JSON.stringify(got.btns) + ', want 慢 中 快');
  for (const b of got.btns) if (b.pressed !== String(b.k === want)) fail(tag, where + ': the ' + b.k + ' button has aria-pressed ' + b.pressed + ' while the speed is ' + want);
}
// the row's boxes (screen px): the words, the three buttons, the switches above it, the panel and the scrolling part
const SPD_GEO = `(()=>{const p=document.querySelector('#stage .panel'),sb=p.querySelector('.spb'),row=p.querySelector('.spd'),R=(e)=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}};
return {panel:R(p),area:R(sb),row:R(row),words:R(row.firstElementChild),btns:[...row.querySelectorAll('button')].map((b)=>Object.assign({k:b.dataset.speed},R(b))),sw:[...p.querySelectorAll('.togs button')].map((b)=>Object.assign({k:b.dataset.act},R(b))),
note:(()=>{const e=row.nextElementSibling;return e?R(e):null})(),sideways:sb.scrollWidth>sb.clientWidth+1,wraps:row.scrollWidth>row.clientWidth+1}})()`;
function spdGeo(tag, where, g) {
  const fangH = g.sw.find((a) => a.k === 'fang').h, boxes = [Object.assign({ k: 'words' }, g.words)].concat(g.btns);
  if (g.sideways || g.wraps) fail(tag, where + ': the speed row does not fit its line (the scrolling part scrolls sideways: ' + g.sideways + ', the row overflows: ' + g.wraps + ')');
  for (const a of boxes) {
    if (a.l < g.panel.l - 0.5 || a.r > g.panel.r + 0.5 || a.l < g.area.l - 0.5 || a.r > g.area.r + 0.5) fail(tag, where + ': ' + a.k + ' of the speed row leaves the panel sideways (' + a.l.toFixed(1) + ' to ' + a.r.toFixed(1) + ', panel ' + g.panel.l.toFixed(1) + ' to ' + g.panel.r.toFixed(1) + ')');
    if (a.l < -0.5 || a.r > g.vw + 0.5) fail(tag, where + ': ' + a.k + ' of the speed row leaves the screen');
  }
  for (const a of g.btns) {
    if (Math.abs(a.h - fangH) > 0.6) fail(tag, where + ': the ' + a.k + ' speed button is ' + a.h.toFixed(1) + ' px high, the 放炮 switch is ' + fangH.toFixed(1));
    if (a.h < g.min.h || a.w < g.min.w) fail(tag, where + ': the ' + a.k + ' speed button is only ' + a.w.toFixed(1) + ' x ' + a.h.toFixed(1) + ' px');
  }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j], gap = b.l - a.r;
    if (Math.abs(a.t + a.b - b.t - b.b) > 2) fail(tag, where + ': ' + a.k + ' and ' + b.k + ' of the speed row are not on one line');
    if (j === i + 1 && gap < SW_MINGAP) fail(tag, where + ': ' + a.k + ' and ' + b.k + ' of the speed row are ' + gap.toFixed(1) + ' px apart, want at least ' + SW_MINGAP);
  }
  const swBottom = Math.max(...g.sw.map((a) => a.b)), top = Math.min(...boxes.map((a) => a.t)), bottom = Math.max(...boxes.map((a) => a.b));
  if (top - swBottom < SW_MINGAP) fail(tag, where + ': the speed row starts ' + (top - swBottom).toFixed(1) + ' px below the switches, want at least ' + SW_MINGAP);
  if (g.note && g.note.t < bottom - 0.5) fail(tag, where + ': the line under the speed row starts ' + (bottom - g.note.t).toFixed(1) + ' px inside it');
}
const SPD_TIME = (expr) => `(async()=>{const t=performance.now();await ${expr};return performance.now()-t})()`;
// a wait that should take `want` ms: a timer never fires early, and a busy page fires it late (150 ms or a fifth are allowed: the factors themselves are compared exactly in spdCheck)
const spdNear = (tag, where, got, want) => { if (got < want - 3 || got > want + Math.max(150, want * 0.2)) fail(tag, where + ': waited ' + got.toFixed(0) + ' ms, want ' + want.toFixed(0)); };
// The smallest sizes, in screen px. The stage is 480 wide and scaled to the screen, so on 320×568 everything on it is two thirds of its drawn size, less than on the phones of
// PHONES (360 wide at the least): there the three buttons are 67.1 × 30.7 px with 1968 px² to hit, the 打明跑 switch has 2112 px² and the chip is 22.7 px high (as measured),
// all under what the other phones are held to. The row's layout is held to the same rules on 320×568 (one line, inside the panel, SW_MINGAP apart, reachable); the sizes are held to just
// under what they are today, so that they do not get smaller unnoticed. Whether 320 wide has to meet the 2200 px² of the other phones is a product question.
const SPD_MIN = { h: 33.5, w: 70, hit: 2200, chipH: 23.5 }, SPD_MIN_320 = { h: 30, w: 66, hit: 1900, chipH: 22 };
const SPD_FAST_MS = 300, SPD_FAST_MAX = SPD_FAST_MS + (SPD_FAST_MS * SPD_MULT.mid - SPD_FAST_MS) / 2, SPD_FAST_TRIES = 5;          // the U.fast wait that is timed, the most it may measure (390), and how often it is tried
const SPD_CHIP = `(()=>{const c=document.querySelector('#stage [data-act=fast]'),bar=c.parentElement,R=(e)=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height,text:e.textContent.slice(0,12)}},st=R(document.getElementById('stage'));
const kids=[...bar.children].filter((e)=>e.getBoundingClientRect().width>0).map(R),me=R(c);let over=[];for(let i=0;i<kids.length;i++)for(let j=i+1;j<kids.length;j++){const a=kids[i],b=kids[j];if(Math.min(a.r,b.r)-Math.max(a.l,b.l)>0.5&&Math.min(a.b,b.b)-Math.max(a.t,b.t)>0.5)over.push(a.text+' / '+b.text)}
let hit=0;for(const u of [.2,.5,.8])for(const v of [.25,.5,.75]){const h=document.elementFromPoint(me.l+me.w*u,me.t+me.h*v);if(h&&(h===c||c.contains(h)))hit++}
return {text:c.textContent,aria:c.getAttribute('aria-label'),me,over,out:kids.filter((a)=>a.l<st.l-0.5||a.r>st.r+0.5||a.l<-0.5||a.r>innerWidth+0.5).map((a)=>a.text),barW:[bar.scrollWidth,bar.clientWidth],cut:[...bar.children].filter((e)=>e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1||e.getBoundingClientRect().height>bar.getBoundingClientRect().height+0.5).map((e)=>e.textContent.slice(0,12)),hit,speed:U.speed,fast:U.fast,stored:localStorage.getItem(${JSON.stringify(SPD_KEY)})}})()`;
async function speedPage(browser, name, w, h, isPhone, full) {          // full: also the waits, the stored choice and rubbish (one phone and the desktop); otherwise the row and the chip only
  const tag = name + ' ' + (isPhone ? w + 'x' + h : 'desktop') + ' speed';
  const opts = isPhone ? { viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } };
  const ctx = await browser.newContext(opts);
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL_PLAIN); await pg.waitForTimeout(400);
  const min = isPhone && w < 360 ? SPD_MIN_320 : SPD_MIN;
  const read = () => pg.evaluate(SPD_READ), geo = async () => Object.assign(await pg.evaluate(SPD_GEO), { vw: w, min });
  const info = { areas: [] };
  // a new player's page
  spdCheck(tag, 'first look, nothing chosen', await read(), SPD_DEFAULT, null);
  // the row, on both rule sets (冷江 has a line under it), at the top of the page and scrolled to its end; then every button
  for (const mode of ['qidong', 'lengjiang']) {
    await swPress(pg, isPhone, tag, mode + ' choose', '[data-mode=' + mode + ']');
    spdCheck(tag, mode + ' chosen', await read(), SPD_DEFAULT, mode === 'qidong' ? null : 'mid');          // the first round ended by choosing 中
    spdGeo(tag, mode + ' first look', await geo());
    await pg.evaluate(SW_SCROLL(9999)); spdGeo(tag, mode + ' at the end of the scroll', await geo()); await checkPanel(pg, tag, mode + ' start page with the speed row, scrolled');
    await pg.evaluate(SW_SCROLL(-9999));
    for (const k of ['slow', 'fast', 'mid']) {
      const r = await swPress(pg, isPhone, tag, mode + ' speed ' + k, '[data-speed=' + k + ']'); if (!r) continue;
      info.areas.push(Math.round(r.area));
      if (r.area < min.hit) fail(tag, mode + ' speed ' + k + ': only ' + Math.round(r.area) + ' px² of the button can be hit (a switch must have ' + min.hit + ')');
      spdCheck(tag, mode + ' after choosing ' + k, await read(), k, k);
      spdGeo(tag, mode + ' with ' + k + ' chosen', await geo());
    }
    // the four switches and the buttons can still be reached with the row on the page
    for (const sel of ['[data-act=fang]', '[data-act=must]', '[data-act=ming]', '[data-act=paoauto]', '[data-act=start]', '[data-act=tutorial]']) { const r = await swReach(pg, tag, mode + ' with the speed row', sel); if (r && sel.indexOf('start') < 0 && sel.indexOf('tutorial') < 0 && r.area < min.hit) fail(tag, mode + ': with the speed row only ' + Math.round(r.area) + ' px² of ' + sel + ' can be hit'); }
  }
  // not a rule: choosing a rule set leaves the speed alone
  await swPress(pg, isPhone, tag, 'choose slow', '[data-speed=slow]');
  await swPress(pg, isPhone, tag, 'choose qidong', '[data-mode=qidong]'); spdCheck(tag, 'after choosing a rule set with 慢 on', await read(), 'slow', 'slow');
  const sw = await pg.evaluate('JSON.stringify([U.fang,U.must,U.ming,U.pao])'); if (sw !== JSON.stringify([true, false, true, true])) fail(tag, 'choosing a speed changed the switches: ' + sw);
  if (!isPhone) {          // keyboard: Enter chooses and the focus stays on the button
    await pg.focus('[data-speed=fast]'); await pg.keyboard.press('Enter');
    const f = await pg.evaluate('document.activeElement.dataset.speed'); if (f !== 'fast') fail(tag, 'after Enter on 快 the focus is on ' + f);
    spdCheck(tag, 'after Enter on 快', await read(), 'fast', 'fast');
    await swPress(pg, isPhone, tag, 'back to slow', '[data-speed=slow]');
  }
  if (full) {
    // the choice survives loading the page again, and a new page
    await pg.reload(); await pg.waitForTimeout(300); spdCheck(tag, 'after loading the page again with 慢 chosen', await read(), 'slow', 'slow');
    const pgB = await ctx.newPage(); await pgB.goto(URL_PLAIN); await pgB.waitForTimeout(300); spdCheck(tag, 'a new page with 慢 chosen', await pgB.evaluate(SPD_READ), 'slow', 'slow'); await pgB.close();
    await swPress(pg, isPhone, tag, 'choose fast', '[data-speed=fast]'); await pg.reload(); await pg.waitForTimeout(300); spdCheck(tag, 'after loading the page again with 快 chosen', await read(), 'fast', 'fast');
    // rubbish in localStorage: 中, and the page works
    for (const raw of ['turbo', '', 'FAST', ' fast', '2.5', '{"speed":"slow"}', 'null', 'constructor', '__proto__', 'toString']) {
      await pg.evaluate(([k, v]) => localStorage.setItem(k, v), [SPD_KEY, raw]); await pg.reload(); await pg.waitForTimeout(250);
      spdCheck(tag, 'with ' + JSON.stringify(raw) + ' stored', await read(), SPD_DEFAULT, raw);
    }
    await swPress(pg, isPhone, tag, 'choose slow over rubbish', '[data-speed=slow]'); spdCheck(tag, 'choosing 慢 over rubbish', await read(), 'slow', 'slow');
    await pg.evaluate((k) => localStorage.removeItem(k), SPD_KEY); await pg.reload(); await pg.waitForTimeout(250); spdCheck(tag, 'with the stored choice removed', await read(), SPD_DEFAULT, null);
    // the waits. sleep(200): 500 / 320 / 200, and 67 with U.fast whatever the speed
    const waits = {};
    for (const k of SPD_KEYS) { await pg.evaluate('setSpeed("' + k + '")'); waits[k] = await pg.evaluate(SPD_TIME('sleep(200)')); spdNear(tag, 'sleep(200) on ' + k, waits[k], 200 * SPD_MULT[k]); }
    // U.fast is a third of the 快 wait whatever the speed: sleep(900) takes 300 ms. The mistake to catch is the speed's factor on top of it: 480 ms on 中, 750 on 慢 (on 快 the
    // factor is 1 and nothing can tell). The bound is 390, halfway between 300 and the 480 of the mistake on 中 (spdNear above lets a wait be 150 ms late, which with the
    // sleep(300) this line used to time let the 160 ms of the mistake through). A timer never fires early, so the mistake can never measure under 480; it can fire late on a busy
    // machine, so the wait is timed up to SPD_FAST_TRIES times and one measurement inside the bound is enough: a machine fails this only if it is 90 ms late five times running.
    for (const k of SPD_KEYS) {
      await pg.evaluate('setSpeed("' + k + '");U.fast=true');
      const got = []; do got.push(await pg.evaluate(SPD_TIME('sleep(' + SPD_FAST_MS * 3 + ')'))); while (got[got.length - 1] > SPD_FAST_MAX && got.length < SPD_FAST_TRIES);
      const best = Math.min(...got); waits['U.fast on ' + k] = best;
      if (best < SPD_FAST_MS - 3 || best > SPD_FAST_MAX) fail(tag, 'sleep(' + SPD_FAST_MS * 3 + ') with U.fast on ' + k + ': waited ' + got.map((t) => t.toFixed(0)).join(', ') + ' ms, want ' + SPD_FAST_MS + ' (at most ' + SPD_FAST_MAX + ': with the factor of ' + k + ' on top it would be ' + Math.round(SPD_FAST_MS * SPD_MULT[k]) + ')');
      await pg.evaluate('U.fast=false');
    }
    // on the table: after a flip 800 ms on 快, after a card drops 450 ms, and both times the speed's factor
    await pg.evaluate("setSeats(4);U.started=true;G=new Game(io,{mode:'qidong',huDiscard:true,xingBonus:1});render()");
    for (const k of SPD_KEYS) {
      await pg.evaluate('setSpeed("' + k + '")');
      waits[k + ' flip'] = await pg.evaluate(SPD_TIME("io.event('flip',{p:1,c:3})")); spdNear(tag, 'the wait after a flip on ' + k, waits[k + ' flip'], 800 * SPD_MULT[k]);
      waits[k + ' discard'] = await pg.evaluate(SPD_TIME("io.event('discard',{p:1,c:3})")); spdNear(tag, 'the wait after a discard on ' + k, waits[k + ' discard'], 800 * SPD_MULT[k]);
      waits[k + ' drop'] = await pg.evaluate(SPD_TIME("io.event('drop',{p:1,c:3})")); spdNear(tag, 'the wait after a drop on ' + k, waits[k + ' drop'], 450 * SPD_MULT[k]);
    }
    info.waits = Object.keys(waits).map((k) => k + ' ' + Math.round(waits[k])).join(', ');
    await pg.evaluate((k) => localStorage.removeItem(k), SPD_KEY); await pg.reload(); await pg.waitForTimeout(250);
  } else { await pg.evaluate((k) => localStorage.removeItem(k), SPD_KEY); await pg.reload(); await pg.waitForTimeout(250); }
  // the chip on the table: starts on what the start page said (中 for a new player), then 快 → 最快 → 慢 → 中
  spdCheck(tag, 'before starting', await read(), SPD_DEFAULT, null);
  // the round is dealt the same every time and stands still from the start: the player is the dealer, has no opening win and owes the first card. Left to chance, a round that is
  // over within the seconds below (a computer that wins as dealt) puts the result page over the chip, and the tap goes to that page
  await pg.evaluate('{const play=Game.prototype.playRound;Game.prototype.playRound=function(){this.dealer=0;this.rng=mulberry32(1);return play.call(this)}}');
  await swPress(pg, isPhone, tag, 'start', '[data-act=start]'); await pg.waitForTimeout(200);
  const chipCheck = async (where, speed, fast, stored) => {
    const c = await pg.evaluate(SPD_CHIP), word = fast ? '最快' : SPD_NAME[speed];
    if (c.text !== '速度：' + word) fail(tag, where + ': the chip reads "' + c.text + '", want "速度：' + word + '"');
    if (!c.aria || c.aria.indexOf('电脑出牌速度：' + word) !== 0) fail(tag, where + ': the chip is labelled "' + c.aria + '"');
    if (c.speed !== speed || c.fast !== fast) fail(tag, where + ': U.speed ' + c.speed + ', U.fast ' + c.fast + ', want ' + speed + ', ' + fast);
    if (c.stored !== stored) fail(tag, where + ': localStorage holds ' + JSON.stringify(c.stored) + ', want ' + JSON.stringify(stored));
    if (c.over.length) fail(tag, where + ': in the top bar ' + c.over.join(', ') + ' overlap');
    if (c.out.length) fail(tag, where + ': ' + c.out.join(', ') + ' of the top bar leave the stage');
    if (c.cut.length) fail(tag, where + ': ' + c.cut.join(', ') + ' of the top bar do not fit their box (the text wraps or is cut)');
    if (c.barW[0] > c.barW[1] + 1) fail(tag, where + ': the top bar is ' + c.barW[0] + ' px of content in ' + c.barW[1]);
    if (c.hit < 9) fail(tag, where + ': only ' + c.hit + ' of 9 points on the chip can be hit');
    if (c.me.h < min.chipH || c.me.w < 44) fail(tag, where + ': the chip is only ' + c.me.w.toFixed(1) + ' x ' + c.me.h.toFixed(1) + ' px');
    return c;
  };
  const press = async () => { const c = await pg.evaluate(SPD_CHIP), x = c.me.l + c.me.w / 2, y = c.me.t + c.me.h / 2; if (isPhone) await pg.touchscreen.tap(x, y); else await pg.mouse.click(x, y); await pg.waitForTimeout(60); };
  const still = await pg.waitForFunction("!!G&&!U.result&&!!U.pending&&U.pending.type==='discard'&&!document.querySelector('#stage .ov')", null, { timeout: 10000 }).then(() => true, () => false);
  if (!still) fail(tag, 'the round does not come to the player\'s first card: the checks of the chip need a table that stands still');
  await chipCheck('the chip at the start', SPD_DEFAULT, false, null);
  const round = [['fast', false, 'fast', 400], ['fast', true, 'fast', 400 / 3], ['slow', false, 'slow', 1000], ['mid', false, 'mid', 640]];
  for (const [speed, fast, stored, ms] of round) {
    await press(); await chipCheck('the chip after a tap (' + speed + (fast ? ', U.fast' : '') + ')', speed, fast, stored);
    spdNear(tag, 'the next wait after the chip went to ' + speed + (fast ? ' + U.fast' : ''), await pg.evaluate(SPD_TIME('sleep(400)')), ms);          // the next wait follows the chip
  }
  await pg.screenshot({ path: path.join(OUT, name + '-' + (isPhone ? w + 'x' + h : 'desktop') + '-speed-table.png') });
  await ctx.close();
  console.log(tag, JSON.stringify(Object.assign({ smallestHitArea: Math.min(...info.areas) }, info.waits ? { waits: info.waits } : {})));
}
// ---- 电脑难度: 简单 / 普通 / 困难 (levels.js), the row under the speed row; part of ONLY=speed --------------------------------
// On 320×568, two phones and the desktop: a new player has 普通 and nothing is stored; the row is one line inside the panel, as high as the speed buttons, and every button can be hit as well as
// they can; a tap chooses and stores; a rule set, the speed and loading the page again leave the choice alone; rubbish in the storage reads as 普通; and at the table the computers
// (and only they) are asked on the level that is chosen.
const LVL_KEY = 'hnzp.level.v1', LVL_WANT = 'easy 简单,normal 普通,hard 困难';          // LEVEL_KEY in ui.js
const LVL_READ = `(()=>{const row=document.querySelector('#stage .panel .lvl'),sb=row.closest('.spb'),R=(e)=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,h:r.height}},bs=[...row.querySelectorAll('button')];
return {level:U.level,state:__app.state().level,stored:localStorage.getItem(${JSON.stringify(LVL_KEY)}),label:row.getAttribute('aria-label'),words:row.firstElementChild.textContent,list:bs.map((b)=>b.dataset.level+' '+b.textContent).join(),on:bs.filter((b)=>b.getAttribute('aria-pressed')==='true').map((b)=>b.dataset.level).join(),
area:R(sb),boxes:[R(row.firstElementChild)].concat(bs.map(R)),spd:R(document.querySelector('#stage .panel [data-speed]')).h,wraps:row.scrollWidth>row.clientWidth+1||sb.scrollWidth>sb.clientWidth+1,above:R(row.previousElementSibling).b,below:R(row.nextElementSibling).t}})()`;
async function levelRow(browser, name, w, h, isPhone) {
  const tag = name + ' ' + (isPhone ? w + 'x' + h : 'desktop') + ' level';
  const ctx = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } }), pg = await ctx.newPage();
  pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL_PLAIN); await pg.waitForTimeout(300);
  const check = async (where, want, stored) => {
    const r = await pg.evaluate(LVL_READ), bad = [];
    if (r.level !== want || r.state !== want || r.on !== want || r.stored !== stored) bad.push('level ' + r.level + ', __app ' + r.state + ', pressed ' + r.on + ', stored ' + JSON.stringify(r.stored) + ', want ' + want + ' and ' + JSON.stringify(stored));
    if (r.label !== '电脑难度' || r.words !== '电脑难度' || r.list !== LVL_WANT) bad.push('the row reads ' + r.label + ' / ' + r.words + ' / ' + r.list);
    if (r.wraps) bad.push('the row does not fit its line');
    r.boxes.forEach((a, i) => {
      if (a.l < r.area.l - 0.5 || a.r > r.area.r + 0.5 || a.l < -0.5 || a.r > w + 0.5) bad.push('box ' + i + ' leaves the panel sideways');
      if (a.t < r.above - 0.5 || a.b > r.below + 0.5) bad.push('box ' + i + ' lies over the row above or below');
      if (i && a.l - r.boxes[i - 1].r < SW_MINGAP) bad.push('boxes ' + (i - 1) + ' and ' + i + ' are ' + (a.l - r.boxes[i - 1].r).toFixed(1) + ' px apart');
      if (i && Math.abs(a.h - r.spd) > 0.6) bad.push('button ' + i + ' is ' + a.h.toFixed(1) + ' px high, the speed buttons ' + r.spd.toFixed(1));
    });
    for (const b of bad) fail(tag, where + ': ' + b);
  };
  const min = isPhone && w < 360 ? SPD_MIN_320 : SPD_MIN;
  const choose = async (k) => { const r = await swPress(pg, isPhone, tag, 'choose ' + k, '[data-level=' + k + ']'); if (r && r.area < min.hit) fail(tag, k + ': only ' + Math.round(r.area) + ' px² of the button can be hit, want ' + min.hit); };
  await check('first look, nothing chosen', 'normal', null);
  for (const k of ['easy', 'normal', 'hard']) { await choose(k); await check('after choosing ' + k, k, k); }
  await swPress(pg, isPhone, tag, 'choose lengjiang', '[data-mode=lengjiang]'); await check('冷江 chosen', 'hard', 'hard');
  await swPress(pg, isPhone, tag, 'choose fast', '[data-speed=fast]'); await check('another speed chosen', 'hard', 'hard');
  await pg.evaluate(() => document.querySelector('#stage .panel .lvl').scrollIntoView({ block: 'center' }));
  await pg.screenshot({ path: path.join(OUT, name + '-' + (isPhone ? w + 'x' + h : 'desktop') + '-level-row.png') });
  await pg.reload(); await pg.waitForTimeout(300); await check('after loading the page again', 'hard', 'hard');
  for (const raw of ['HARD', '', 'constructor', '__proto__']) { await pg.evaluate(([k, v]) => localStorage.setItem(k, v), [LVL_KEY, raw]); await pg.reload(); await pg.waitForTimeout(200); await check('with ' + JSON.stringify(raw) + ' stored', 'normal', raw); }
  // at the table: who answers for a computer. Every level is given a mark of its own; the player (seat 0) is never answered for
  await choose('hard'); await swPress(pg, isPhone, tag, 'start', '[data-act=start]');
  const asked = await pg.evaluate(async () => {
    const out = [], real = {};
    for (const k of Object.keys(LEVELS)) { real[k] = Object.assign({}, LEVELS[k]); for (const q of ['discard', 'chi', 'peng']) LEVELS[k][q] = (g, p) => k + ' ' + q + ' ' + p; }
    const was = U.level;
    for (const k of Object.keys(LEVELS)) { U.level = k; out.push(await io.askDiscard(1, [0]), await io.askChi(2, 0, []), await io.askPeng(1, 0)); }
    U.level = was; for (const k of Object.keys(LEVELS)) Object.assign(LEVELS[k], real[k]);
    return { out: out.join(), was };
  });
  const want = ['easy', 'normal', 'hard'].map((k) => k + ' discard 1,' + k + ' chi 2,' + k + ' peng 1').join();
  if (asked.was !== 'hard') fail(tag, 'at the table the level is ' + asked.was + ', want hard');
  if (asked.out !== want) fail(tag, 'the computers were asked ' + asked.out + ', want ' + want);
  await ctx.close();
}
async function speedChecks(browser, name) {
  for (const [w, h] of [[320, 568], [360, 640], [390, 700]]) await levelRow(browser, name, w, h, true);
  await levelRow(browser, name, 1280, 800, false);
  // the other tests' pages (URL, with ?speed=fast): 快, nothing stored, and the wait is the one they were timed on
  const c0 = await browser.newContext({ viewport: { width: 390, height: 700 }, isMobile: name !== 'firefox', hasTouch: true }), p0 = await c0.newPage(), tag0 = name + ' speed (address)';
  p0.on('pageerror', (e) => fail(tag0, 'page error: ' + e.message));
  await p0.goto(URL); await p0.waitForTimeout(300);
  spdCheck(tag0, 'a page of the other tests (?speed=fast)', await p0.evaluate(SPD_READ), 'fast', null);
  spdNear(tag0, 'sleep(300) on a page of the other tests', await p0.evaluate(SPD_TIME('sleep(300)')), 300);
  // ?speed= wins over what is stored and leaves it alone; a choice made on such a page is stored as always; rubbish in the address is ignored
  await p0.evaluate((k) => localStorage.setItem(k, 'slow'), SPD_KEY);
  await p0.goto(URL); await p0.waitForTimeout(250); spdCheck(tag0, '?speed=fast with 慢 stored', await p0.evaluate(SPD_READ), 'fast', 'slow');
  await p0.goto(URL_PLAIN + '?speed=mid'); await p0.waitForTimeout(250); spdCheck(tag0, '?speed=mid with 慢 stored', await p0.evaluate(SPD_READ), 'mid', 'slow');
  await swPress(p0, true, tag0, 'choose fast on a ?speed=mid page', '[data-speed=fast]'); spdCheck(tag0, 'after choosing 快 on a ?speed=mid page', await p0.evaluate(SPD_READ), 'fast', 'fast');
  await p0.evaluate((k) => localStorage.setItem(k, 'slow'), SPD_KEY);
  for (const q of ['?speed=turbo', '?speed=', '?speed=FAST', '?speed=constructor', '?fast', '?speed']) { await p0.goto(URL_PLAIN + q); await p0.waitForTimeout(250); spdCheck(tag0, q + ' with 慢 stored', await p0.evaluate(SPD_READ), 'slow', 'slow'); }
  await p0.evaluate((k) => localStorage.removeItem(k), SPD_KEY);
  await p0.goto(URL_PLAIN + '?speed=turbo'); await p0.waitForTimeout(250); spdCheck(tag0, '?speed=turbo with nothing stored', await p0.evaluate(SPD_READ), SPD_DEFAULT, null);
  await p0.goto(URL_PLAIN + '?speed=slow'); await p0.waitForTimeout(250); spdCheck(tag0, '?speed=slow with nothing stored', await p0.evaluate(SPD_READ), 'slow', null);
  await c0.close();
  // without localStorage: the page opens on 中, a choice holds while the page is open
  const c1 = await browser.newContext({ viewport: { width: 390, height: 700 }, isMobile: name !== 'firefox', hasTouch: true });
  await c1.addInitScript(() => { const bad = () => { throw new Error('storage disabled'); }; Object.defineProperty(window, 'localStorage', { get: bad }); });
  const p1 = await c1.newPage(), tag1 = name + ' speed (no storage)'; p1.on('pageerror', (e) => fail(tag1, 'page error: ' + e.message));
  await p1.goto(URL_PLAIN); await p1.waitForTimeout(300);
  spdCheck(tag1, 'first look', await p1.evaluate(SPD_READ), SPD_DEFAULT, '(threw)');
  await swPress(p1, true, tag1, 'choose slow', '[data-speed=slow]'); spdCheck(tag1, 'after choosing 慢', await p1.evaluate(SPD_READ), 'slow', '(threw)');
  await swPress(p1, true, tag1, 'start', '[data-act=start]'); await p1.waitForTimeout(200);
  const t1 = await p1.evaluate("document.querySelector('#stage [data-act=fast]').textContent"); if (t1 !== '速度：慢') fail(tag1, 'the chip on the table reads "' + t1 + '", want "速度：慢"');
  await c1.close();
  await speedPage(browser, name, 390, 700, true, true);
  for (const [w, h] of PHONES) if (!(w === 390 && h === 700)) await speedPage(browser, name, w, h, true, false);
  await speedPage(browser, name, 320, 568, true, false);          // the smallest phone still in use (not in PHONES): the row of three and the chip must fit there too
  await speedPage(browser, name, 1280, 800, false, true);
  await pressAcrossRedraw(browser, name);
  await redrawInPlace(browser, name, 1280, 800, false, 'qidong');
  await redrawInPlace(browser, name, 390, 700, true, 'lengjiang');
}
// A press that a redraw falls into. Every computer move redraws the stage; the redraw keeps the button's node (局部重画, morph.js), and if a button is ever replaced
// while it is held, ui.js (the pointerdown / pointerup listeners above the click handler) clicks the new one. Either way the press must count, once, as long as it is let go
// on the same control. Here the redraw is a render() between the down and the up, on the 速度 chip of the table (?speed=fast: 快, so one step is 最快); the chip must be the
// same node after it:
//  - mouse: down, redraw, up on the same place: one step (not none, not two); down, redraw, up somewhere else: nothing; a plain click: one step;
//  - touch (Chromium only, through CDP as the other touch checks): touchstart, redraw, touchend: one step.
async function pressAcrossRedraw(browser, name) {
  const read = "({ label: speedLabel(), at: (() => { const r = document.querySelector('#stage [data-act=fast]').getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; })() })";
  const redraw = "(() => { const old = document.querySelector('#stage [data-act=fast]'); render(); return old.isConnected && document.querySelector('#stage [data-act=fast]') === old; })()";
  const steps = { '快': '最快', '最快': '慢', '慢': '中', '中': '快' };
  const desk = await browser.newContext({ viewport: { width: 1280, height: 800 } }), pg = await desk.newPage(), tag = name + ' desktop press across a redraw';
  pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(300); await swPress(pg, false, tag, 'start', '[data-act=start]'); await pg.waitForTimeout(300);
  let r = await pg.evaluate(read);
  await pg.mouse.move(r.at.x, r.at.y); await pg.mouse.down();
  if (!(await pg.evaluate(redraw))) fail(tag, 'render() replaced the 速度 chip: a redraw must keep its node');
  await pg.mouse.up(); await pg.waitForTimeout(80);
  let now = (await pg.evaluate(read)).label;
  if (now !== steps[r.label]) fail(tag, 'held across a redraw and let go on the chip: 速度 went from ' + r.label + ' to ' + now + ', want ' + steps[r.label]);
  r = await pg.evaluate(read);
  await pg.mouse.move(r.at.x, r.at.y); await pg.mouse.down(); await pg.evaluate(redraw);
  await pg.mouse.move(r.at.x - 400, r.at.y + 300); await pg.mouse.up(); await pg.waitForTimeout(80);
  now = (await pg.evaluate(read)).label;
  if (now !== r.label) fail(tag, 'held across a redraw and let go off the chip: 速度 went from ' + r.label + ' to ' + now + ', want no change');
  r = await pg.evaluate(read); await pg.mouse.click(r.at.x, r.at.y); await pg.waitForTimeout(80);
  now = (await pg.evaluate(read)).label;
  if (now !== steps[r.label]) fail(tag, 'a plain click: 速度 went from ' + r.label + ' to ' + now + ', want ' + steps[r.label]);
  await desk.close();
  if (name !== 'chromium') return;
  const ph = await browser.newContext({ viewport: { width: 390, height: 700 }, isMobile: true, hasTouch: true }), pp = await ph.newPage(), tg = name + ' 390x700 press across a redraw';
  pp.on('pageerror', (e) => fail(tg, 'page error: ' + e.message));
  await pp.goto(URL); await pp.waitForTimeout(300); await swPress(pp, true, tg, 'start', '[data-act=start]'); await pp.waitForTimeout(300);
  const cdp = await ph.newCDPSession(pp);
  r = await pp.evaluate(read);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.at.x, y: r.at.y }] });
  if (!(await pp.evaluate(redraw))) fail(tg, 'render() replaced the 速度 chip: a redraw must keep its node');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await pp.waitForTimeout(120);
  now = (await pp.evaluate(read)).label;
  if (now !== steps[r.label]) fail(tg, 'a tap held across a redraw: 速度 went from ' + r.label + ' to ' + now + ', want ' + steps[r.label]);
  await ph.close();
}
// 局部重画 (morph.js): every redraw brings the stage up to date in place. On the desktop (祁东) and a phone (冷江), from the start page through two rounds, with ?anim=off and 最快
// (U.fast), the player's questions answered by pressing the page's own buttons at random (a third of the time also 速度, 立直, 自动胡 or 理牌, which redraw too), after every render():
//  - the stage is exactly what innerHTML would make of the same HTML (stageHtml, with the start page's tutorial button: TUT.decorate): the same markup, attribute for attribute;
//  - a button that is on the page before and after (the same data-act, in the fan or not, on an overlay or not) is the same node: the 速度 chip and the 吃 碰 过 胡 / 立直 bar are
//    never replaced while the computers play, so a press that a redraw falls into is not lost;
//  - at least 60 redraws, at least 40 of them with nothing asked of the player (the computers playing).
async function redrawInPlace(browser, name, w, h, isPhone, mode) {
  const tag = name + ' redraw in place ' + (isPhone ? 'phone ' + w + 'x' + h : 'desktop') + ' ' + mode;
  const ctx = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true } : { viewport: { width: w, height: h } }), pg = await ctx.newPage();
  pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL_PLAIN + '?speed=fast&anim=off'); await pg.waitForTimeout(300);
  await pg.evaluate(() => {
    const R = window.__rip = { n: 0, idle: 0, kept: 0, bad: [], prev: null };
    const real = render;
    render = function () {
      real();
      const st = document.getElementById('stage'), t = document.createElement('template'); R.n++; if (!U.pending) R.idle++;
      t.innerHTML = stageHtml(); if (!U.started && window.TUT) TUT.decorate(t.content);
      // the 换玩法 chip turns back by the clock (3 s): a fresh build read right at that moment can differ by that alone
      const arm = Date.now() - U.menuArm;
      if (!(arm > 2900 && arm < 3200) && st.innerHTML !== t.innerHTML && R.bad.length < 5) { const a = st.innerHTML, b = t.innerHTML; let i = 0; while (a[i] === b[i]) i++; R.bad.push('redraw ' + R.n + ' differs from innerHTML at ' + i + ': ' + JSON.stringify(a.slice(Math.max(0, i - 60), i + 60)) + ' / ' + JSON.stringify(b.slice(Math.max(0, i - 60), i + 60))); }
      const now = {}; for (const e of st.querySelectorAll('button[data-act]')) now[e.dataset.act + (e.closest('.fan') ? ' fan' : '') + (e.closest('.ov') ? ' ov' : '')] = e;
      if (R.prev) for (const k in now) if (R.prev[k]) { if (R.prev[k] === now[k]) R.kept++; else if (R.bad.length < 5) R.bad.push('redraw ' + R.n + ': the button ' + k + ' is a new node'); }
      R.prev = now;
    };
  });
  const press = (sel) => (isPhone ? pg.tap(sel) : pg.click(sel));
  if (mode !== 'qidong') await press('[data-mode=' + mode + ']');
  await press('[data-act=start]');
  await pg.evaluate(() => { U.fast = true; });
  // the player: answers what is asked by clicking the page's buttons, now and then one of the buttons that only redraw
  await pg.evaluate(() => new Promise((done) => {
    let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const st = document.getElementById('stage'), click = (sel) => { const b = st.querySelector(sel); if (b && !b.disabled) b.click(); };
    const id = setInterval(() => {
      if (G.round > 2 || window.__rip.n > 800) { clearInterval(id); done(); return; }
      const p = U.pending, r = rnd();
      if (r < 0.1) click('[data-act=fast]'); else if (r < 0.2) click('[data-act=lizhi]'); else if (r < 0.25) click('[data-act=lzauto]'); else if (r < 0.3) click('[data-act=autoarr]');
      if (!U.fast && rnd() < 0.5) U.fast = true;      // 速度 goes round: back to 最快, so the run stays short
      if (U.result) click('[data-act=next]');
      else if (p && p.type === 'discard') { const b = [...st.querySelectorAll('.fan button[data-t]')].find((e) => p.opts.indexOf(+e.dataset.t) >= 0); if (b) { U.sel = { g: +b.dataset.g, k: +b.dataset.k, t: +b.dataset.t }; U.gone = { g: U.sel.g, k: U.sel.k }; p.resolve(U.sel.t); } }
      else if (p && U.chooser) click('[data-plan="0"]');
      else if (p) { const bs = ['hu', 'peng', 'chi', 'pao', 'pass'].map((a) => st.querySelector('[data-act=' + a + ']')).filter((b) => b && !b.disabled); if (bs.length) bs[Math.floor(rnd() * bs.length)].click(); }
    }, 30);
  }));
  const r = await pg.evaluate(() => window.__rip);
  for (const b of r.bad) fail(tag, b);
  if (r.n < 60 || r.idle < 40) fail(tag, 'only ' + r.n + ' redraws (' + r.idle + ' while the computers played): the check tests too little');
  console.log('  ' + tag + ': ' + r.n + ' redraws, ' + r.idle + ' while the computers played, ' + r.kept + ' buttons kept');
  await ctx.close();
}
// ---- 牌面 数字 (faces.js): the international faces ----
// A new player's page shows 汉字 faces; 数字 on the start page draws every card face as its glyph (1..10, I..X) in the hand, on the table and on the phone, keeps the
// cards' Chinese aria-labels, colours 二 七 十 / 贰 柒 拾 red, is remembered, and ?faces=zh / ?faces=intl in the address win over what is stored without storing anything.
const FACE_READ = "({ stored: localStorage.getItem('hnzp.faces.v1'), face: FACE, pressed: [...document.querySelectorAll('#stage [data-face]')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.face) })";
const FACE_TILES = `(() => {
  const st = document.querySelector('#stage'), tiles = [...st.querySelectorAll('.s:not(.bk), .t:not(.bk)')];
  const glyph = tiles.filter((x) => x.querySelector('svg.g')), text = tiles.filter((x) => !x.querySelector('svg.g') && /[一二三四五六七八九十壹贰叁肆伍陆柒捌玖拾]/.test(x.textContent));
  const bad = glyph.filter((x) => { const r = x.querySelector('svg.g').getBoundingClientRect(), b = x.getBoundingClientRect(); return !(r.width > 4 && r.height > 4 && r.left >= b.left - 1 && r.right <= b.right + 1 && r.top >= b.top - 1 && r.bottom <= b.bottom + 1); }).length;
  const red = glyph.filter((x) => x.classList.contains('r')).map((x) => getComputedStyle(x.querySelector('svg.g')).stroke), black = glyph.filter((x) => !x.classList.contains('r')).map((x) => getComputedStyle(x.querySelector('svg.g')).stroke);
  const labels = [...st.querySelectorAll('.fan .s[aria-label]')].map((x) => x.getAttribute('aria-label'));
  return { glyph: glyph.length, text: text.length, bad, red: [...new Set(red)], black: [...new Set(black)], labels };
})()`;
async function facesPage(browser, name, w, h, isPhone) {
  const tag = name + ' ' + (isPhone ? w + 'x' + h : 'desktop') + ' faces';
  const ctx = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(300);
  let r = await pg.evaluate(FACE_READ);
  if (r.face !== 'zh' || r.stored !== null || r.pressed.join() !== 'zh') fail(tag, 'a new player\'s page: want 汉字 pressed and nothing stored, got ' + JSON.stringify(r));
  // 汉字: the table has characters and no glyph
  await swPress(pg, isPhone, tag, 'start with 汉字', '[data-act=start]'); await pg.waitForTimeout(400);
  let t = await pg.evaluate(FACE_TILES);
  if (t.glyph || !t.text) fail(tag, '汉字 table: ' + t.glyph + ' glyph faces and ' + t.text + ' character faces');
  // 数字, chosen on the start page
  await pg.goto(URL); await pg.waitForTimeout(300);
  await swPress(pg, isPhone, tag, 'choose 数字', '[data-face=intl]');
  r = await pg.evaluate(FACE_READ);
  if (r.face !== 'intl' || r.stored !== 'intl' || r.pressed.join() !== 'intl') fail(tag, 'after choosing 数字: ' + JSON.stringify(r));
  await swPress(pg, isPhone, tag, 'start with 数字', '[data-act=start]'); await pg.waitForTimeout(400);
  t = await pg.evaluate(FACE_TILES);
  if (!t.glyph || t.text) fail(tag, '数字 table: ' + t.glyph + ' glyph faces and ' + t.text + ' character faces (want glyphs only)');
  if (t.bad) fail(tag, '数字 table: ' + t.bad + ' glyphs empty or outside their card');
  if (t.red.length && t.red.join() !== 'rgb(194, 49, 31)') fail(tag, 'red cards draw their glyph in ' + t.red.join(' / '));
  if (t.black.some((c) => c === 'rgb(194, 49, 31)')) fail(tag, 'a black card draws its glyph red');
  if (t.labels.some((l) => !/^[一二三四五六七八九十壹贰叁肆伍陆柒捌玖拾]$/.test(l))) fail(tag, 'hand cards lost their Chinese labels: ' + t.labels.join(' '));
  // the label of a meld says 胡 after its 胡息 (碰 3胡), so that with 数字 faces the number is not read as a card; a meld worth nothing has no number
  const labs = await pg.evaluate(() => { const lab = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d.querySelector('.lab, .lab2').textContent; };
    const peng = { kind: 'peng', t: 15, cards: [15, 15, 15], hu: 3 }, chi = { kind: 'chi', t: -1, cards: [0, 1, 2], hu: 0 };
    return [peng, chi].map((m) => [lab(meldHtml(m)), lab(meldT(m, false, 'hz')), lab(meldT(m, true, 'col'))].join('|')); });
  if (labs.join(' / ') !== '碰 3胡|碰 3胡|碰 3胡 / 吃|吃|吃') fail(tag, 'meld labels read ' + labs.join(' / ') + ', want 碰 3胡 on the desktop and the phone, and 吃 alone for a 吃 worth 0');
  // remembered; the address wins and stores nothing
  await pg.goto(URL); await pg.waitForTimeout(300); r = await pg.evaluate(FACE_READ);
  if (r.face !== 'intl') fail(tag, 'reload with 数字 stored opens on ' + r.face);
  await pg.goto(URL + '&faces=zh'); await pg.waitForTimeout(300); r = await pg.evaluate(FACE_READ);
  if (r.face !== 'zh' || r.stored !== 'intl') fail(tag, '?faces=zh with 数字 stored: ' + JSON.stringify(r));
  await pg.evaluate("localStorage.removeItem('hnzp.faces.v1')");
  for (const q of ['&faces=INTL', '&faces=', '&faces=en']) { await pg.goto(URL + q); await pg.waitForTimeout(250); r = await pg.evaluate(FACE_READ); if (r.face !== 'zh' || r.stored !== null) fail(tag, q + ' with nothing stored: ' + JSON.stringify(r)); }
  await pg.goto(URL + '&faces=intl'); await pg.waitForTimeout(250); r = await pg.evaluate(FACE_READ);
  if (r.face !== 'intl' || r.stored !== null) fail(tag, '?faces=intl with nothing stored: ' + JSON.stringify(r));
  await checkPanel(pg, tag, 'start page with the 牌面 row');
  // the tutorial follows the faces: with 数字 its words name the cards 1..10 / I..X (test/tutorial.js checks every step; here the page itself)
  const tut = await pg.evaluate(async () => {
    const w = (ms) => new Promise((r) => setTimeout(r, ms)); TUT.open(); await w(150);
    document.querySelector('#tut [data-tact=lesson][data-i="0"]').click(); await w(150);
    const card = document.querySelector('#tut .tcard'); return card ? card.textContent : null; });
  if (!tut || tut.indexOf('小字 1 到 10') < 0 || tut.indexOf('大字 I 到 X') < 0 || /[壹贰叁肆伍陆柒捌玖拾]/.test(tut)) fail(tag, 'tutorial with 数字 faces, lesson 1 step 1 reads ' + JSON.stringify(tut));
  await ctx.close();
}
async function facesChecks(browser, name) {
  await facesPage(browser, name, 390, 700, true);
  await facesPage(browser, name, 320, 568, true);
  await facesPage(browser, name, 1280, 800, false);
}
// ---- why 胡 is grey ----
// While 吃 / 碰 is asked the 胡 button is grey. The 胡息 bar counts only the melds on the table and the 坎 in hand, so a full bar does not mean the card wins:
// the question gets one more small line that says why (.why, written by huWhy in ui.js from the engine's read-only checkHu). The positions are built by hand around
// 四 (card 3) and played by the real engine and the real page:
//  - full: the bar is full (祁东 9 / 6, 冷江 15 / 15: the hand of the 胡-reason check) and 四 makes a 碰 but no hand: 胡息够了，但这张凑不成牌
//  - can: the same with 玖玖九 for 陆柒玖, so 四 wins: the engine asks 胡, and no reason is on the page (nor on the 碰 question for that card, swapped in for a moment);
//    after 过 the engine asks the 碰, and the line says 过胡了，这张胡不了
//  - low: the bar is not full and 四 makes a 碰: 这张胡不了
//  - chi: the bar is not full and the seat before flips 四, which the player can 吃: 这张胡不了
//  - fangoff: the hand of "can" with 放炮 switched off (G.huDiscard false) and 四 played by another seat: the engine does not ask 胡, it asks the 碰; the bar is full and the
//    card would make the hand, so the line is the plain 这张胡不了 (not 凑不成牌, which would be false)
//  - ownflip: the player's own flip (seat 0 flips 四), bar full, 二三 in hand: the engine asks the 吃, and the card makes no hand: 胡息够了，但这张凑不成牌
//  - pao: 跑牌自动进行 off (G.paoAuto false), 四四四 in hand and another seat plays 四: the engine asks 要跑 四 吗？ (io.askPao), the bar is not full: 这张胡不了
//  - passed: the hand of "can" after a 过胡 on an earlier card (passedHu above what 四 would make): the engine does not ask 胡 again, it asks the 碰, bar full: 过胡了，这张胡不了
//    ("can" gets the same sentence by pressing 过 on this card; here the 过胡 is older and no 胡 question comes first)
// On every question the line is one line, inside its box, and the table has no overlap and nothing outside the stage; and once more on the fullest board.
const WHY_FULL = '胡息够了，但这张凑不成牌', WHY_NO = '这张胡不了', WHY_PASSED = '过胡了，这张胡不了';
const WHY_SINGLES = '一二七九十壹贰伍陆捌玖';
const WHY_CASES = {
  qidong: [
    { name: 'full', hand: '五五五拾拾拾四四贰叁肆陆柒玖', src: 'discard', by: 1, ask: 'peng', bar: 9, want: WHY_FULL },
    { name: 'can', hand: '五五五拾拾拾四四贰叁肆玖玖九', src: 'discard', by: 1, ask: 'hu', bar: 9, want: null, then: WHY_PASSED },
    { name: 'low', hand: '四四' + WHY_SINGLES + '拾', src: 'discard', by: 1, ask: 'peng', bar: 0, want: WHY_NO },
    { name: 'chi', hand: '三五' + WHY_SINGLES + '拾', src: 'flip', by: -1, ask: 'chi', bar: 0, want: WHY_NO },
    { name: 'fangoff', hand: '五五五拾拾拾四四贰叁肆玖玖九', src: 'discard', by: 1, huDiscard: false, ask: 'peng', bar: 9, full: true, want: WHY_NO },
    { name: 'ownflip', hand: '五五五拾拾拾二三贰叁肆陆柒玖', src: 'flip', by: 0, ask: 'chi', bar: 9, want: WHY_FULL },
    { name: 'pao', hand: '四四四' + WHY_SINGLES, src: 'discard', by: 1, paoAuto: false, ask: 'pao', bar: 3, want: WHY_NO },
    { name: 'passed', hand: '五五五拾拾拾四四贰叁肆玖玖九', src: 'discard', by: 1, passedHu: 99, ask: 'peng', bar: 9, full: true, want: WHY_PASSED }
  ],
  lengjiang: [
    { name: 'full', hand: '五五五六六六八八八拾拾拾贰叁肆四四陆柒玖', src: 'discard', by: 1, ask: 'peng', bar: 15, want: WHY_FULL },
    { name: 'can', hand: '五五五六六六八八八拾拾拾贰叁肆四四玖玖九', src: 'discard', by: 1, ask: 'hu', bar: 15, want: null, then: WHY_PASSED },
    { name: 'low', hand: '五五五六六六四四' + WHY_SINGLES + '拾', src: 'discard', by: 1, ask: 'peng', bar: 6, want: WHY_NO },
    { name: 'chi', hand: '八八八拾拾拾三五' + WHY_SINGLES + '柒', src: 'flip', by: -1, ask: 'chi', bar: 9, want: WHY_NO },
    { name: 'fangoff', hand: '五五五六六六八八八拾拾拾贰叁肆四四玖玖九', src: 'discard', by: 1, huDiscard: false, ask: 'peng', bar: 15, full: true, want: WHY_NO },
    { name: 'ownflip', hand: '五五五六六六八八八拾拾拾贰叁肆二三陆柒玖', src: 'flip', by: 0, ask: 'chi', bar: 15, want: WHY_FULL },
    { name: 'pao', hand: '五五五六六六四四四' + WHY_SINGLES, src: 'discard', by: 1, paoAuto: false, ask: 'pao', bar: 9, want: WHY_NO },
    { name: 'passed', hand: '五五五六六六八八八拾拾拾贰叁肆四四玖玖九', src: 'discard', by: 1, passedHu: 99, ask: 'peng', bar: 15, full: true, want: WHY_PASSED }
  ]
};
// the computers hold nothing that makes a 吃, a 碰 or a win with 四
function whySetup({ hand, src, by, names, huDiscard, paoAuto, passedHu }) {
  const N = G.n, POOL = [0, 1, 7, 8, 9, 10, 11, 12, 15, 16, 17, 18, 19];
  let k = 0;
  G.io = Object.assign({}, io, { event: window.__ev });          // the real events again (the start froze the global ones)
  G.deck = Array.from({ length: 40 }, (_, i) => i % 20); G.cur = null;
  for (const pl of G.players) { pl.hand = Array(20).fill(0); pl.melds = []; pl.discards = []; pl.noChi = new Set(); pl.noPeng = new Set(); pl.passedHu = 0; pl.dead = false; pl.mingpao = false; }
  for (const ch of hand) G.players[0].hand[names.indexOf(ch)]++;
  for (let i = 1; i < N; i++) for (let n = 0; n < G.deal; n++) G.players[i].hand[POOL[k++ % POOL.length]]++;
  U.result = null; U.match = null; U.pending = null; U.chooser = false; U.sel = null; U.msg = '';
  G.huDiscard = huDiscard !== false; G.paoAuto = paoAuto !== false; G.players[0].passedHu = passedHu || 0;          // both switches are on in both rule sets unless the case turns one off
  window.__r = G.react(by < 0 ? N + by : by, 3, src);
  return G.players[0].hand.reduce((a, b) => a + b, 0) === G.deal;
}
// the question as the page shows it: the words, the reason line (its text, how many lines it takes, whether it lies inside its box), the 胡 button, the bar
const WHY_READ = `(()=>{const box=[...document.querySelectorAll('#stage [aria-live]')].find((e)=>!e.closest('.tgp')),ys=[...box.querySelectorAll('.why')],y=ys[0],b=box.getBoundingClientRect(),r=y&&y.getBoundingClientRect(),hu=document.querySelector('#stage .seal.hu');
return {type:U.pending&&U.pending.type,text:box.textContent,count:ys.length,why:y?y.textContent:null,lines:y?y.getClientRects().length:0,inside:y?r.left>=b.left-0.5&&r.right<=b.right+0.5&&r.top>=b.top-0.5&&r.bottom<=b.bottom+0.5:true,sideways:box.scrollWidth>box.clientWidth,huOff:hu.disabled,bar:shownHu(G.players[0]),minHu:G.minHu}})()`;
// the 碰 question for the card that is on the table, swapped in for a moment and put back
const WHY_AS_PENG = `(()=>{const keep=U.pending;U.pending={type:'peng',c:keep.c,resolve(){}};render();const r=${WHY_READ};U.pending=keep;render();return r})()`;
async function huWhyStep(browser, w, h, isPhone, mode) {
  const tag = browser.browserType().name() + ' 胡不了的理由 ' + (isPhone ? 'phone ' + w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : ' ' + mode);
  const ctx = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(300);
  const press = (sel) => (isPhone ? pg.tap(sel) : pg.click(sel));
  if (mode !== 'qidong') await press('[data-mode=' + mode + ']');
  await pg.evaluate("window.__ev = io.event; io.event = () => new Promise(() => {}); U.fast = true");
  await press('[data-act=start]');
  const shot = (what) => pg.screenshot({ path: path.join(OUT, 'huwhy-' + (isPhone ? w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : '-' + mode) + '-' + what + '.png') });
  const layout = async (what) => {
    const m = await pg.evaluate(isPhone ? MEASURE : MEASURE.replace("q('.mt')", "q('.row')")), ov = m.overlaps.filter((x) => x.indexOf('below fan top') < 0 || isPhone);
    if (ov.length) fail(tag, what + ': overlaps ' + ov.join(', '));
    if (m.off.length) fail(tag, what + ': outside the stage ' + m.off.join(', '));
  };
  const line = (what, q, want) => {
    if (!q.huOff) fail(tag, what + ': the 胡 button is not grey');
    if (q.count !== 1 || q.why !== want) fail(tag, what + ': the reason line is ' + JSON.stringify(q.why) + ' (' + q.count + ' on the page), want ' + JSON.stringify(want));
    if (q.lines !== 1) fail(tag, what + ': the reason line takes ' + q.lines + ' lines, want one');
    if (!q.inside || q.sideways) fail(tag, what + ': the reason line leaves its box');
  };
  let asked = 0;
  for (const cs of WHY_CASES[mode]) {
    const what = cs.name;
    if (!(await pg.evaluate(whySetup, Object.assign({ names: CARD_NAMES }, cs)))) { fail(tag, what + ': the hand of the case is not a full hand'); continue; }
    try { await pg.waitForFunction("U.pending && U.pending.type === '" + cs.ask + "'", null, { timeout: 5000 }); } catch (e) { fail(tag, what + ': the table never asked ' + cs.ask + ' (it has ' + (await state(pg)) + ')'); continue; }
    asked++;
    const q = await pg.evaluate(WHY_READ);
    if (q.bar !== cs.bar) fail(tag, what + ': the 胡息 bar counts ' + q.bar + ', the case wants ' + cs.bar);
    if ((q.bar >= q.minHu) !== (cs.full != null ? cs.full : cs.want === WHY_FULL || cs.ask === 'hu')) fail(tag, what + ': the bar is ' + q.bar + ' / ' + q.minHu + ', which is not what the case is about');
    if (cs.ask === 'hu') {          // the card wins: 胡 is lit and nothing says it cannot be won, on the 胡 question and on a 碰 question for the same card
      if (q.huOff) fail(tag, what + ': the 胡 button is grey although the card wins');
      if (q.count || /胡不了|凑不成牌/.test(q.text)) fail(tag, what + ': the card wins but the page gives a reason against it: ' + JSON.stringify(q.text));
      const f = await pg.evaluate(WHY_AS_PENG);
      if (f.text.indexOf('要碰 四 吗？') < 0) fail(tag, what + ': the 碰 question (swapped in) does not show: ' + JSON.stringify(f.text));
      if (f.count || /胡不了|凑不成牌/.test(f.text)) fail(tag, what + ': the card wins but the 碰 question gives a reason against it: ' + JSON.stringify(f.text));
      await layout(what);
      await press('[data-act=pass]');          // 过胡: now the 碰 is asked, and the card cannot be won any more
      try { await pg.waitForFunction("U.pending && U.pending.type === 'peng'", null, { timeout: 5000 }); } catch (e) { fail(tag, what + ': after 过 the table never asked the 碰'); continue; }
      const q2 = await pg.evaluate(WHY_READ);
      line(what + ' after 过', q2, cs.then); await layout(what + ' after 过');
      continue;
    }
    if (q.text.indexOf({ chi: '要吃', peng: '要碰', pao: '要跑' }[cs.ask] + ' 四 吗？') < 0) fail(tag, what + ': the question is not on the table: ' + JSON.stringify(q.text));
    const sw = await pg.evaluate("({hd:G.huDiscard,pa:G.paoAuto,ph:G.players[0].passedHu,cur:G.cur&&[G.cur.p,G.cur.src].join()})"), wantCur = cs.by + ',' + cs.src;
    if (sw.hd !== (cs.huDiscard !== false) || sw.pa !== (cs.paoAuto !== false) || sw.ph !== (cs.passedHu || 0)) fail(tag, what + ': the game has 放炮 ' + sw.hd + ', 跑牌自动进行 ' + sw.pa + ', 过胡 ' + sw.ph + ', which is not the case');
    if (cs.by >= 0 && sw.cur !== wantCur) fail(tag, what + ': the card on the table is from ' + sw.cur + ', want ' + wantCur);
    line(what, q, cs.want); await layout(what);
    if (cs.name === 'full') await shot('full');
  }
  // the fullest board (every meld row full, 20 discards each, a full hand) with a 碰 question, the bar full and the longer line
  await pg.evaluate(STRESS.replace("U.pending={type:'discard',opts:[1],resolve(){}}", "me.melds[0].hu=G.minHu;U.pending={type:'peng',c:12,resolve(){}}"));
  line('the fullest board', await pg.evaluate(WHY_READ), WHY_FULL); await layout('the fullest board'); await shot('stress');
  console.log(tag, JSON.stringify({ asked, cases: WHY_CASES[mode].length }));
  if (asked !== WHY_CASES[mode].length) fail(tag, 'the table asked in ' + asked + ' of ' + WHY_CASES[mode].length + ' cases');
  await ctx.close();
}
async function huWhyChecks(browser) {
  for (const [w, h] of PHONES) await huWhyStep(browser, w, h, true, 'qidong');
  await huWhyStep(browser, 1280, 800, false, 'qidong');
  for (const [w, h] of PHONES_3P) await huWhyStep(browser, w, h, true, 'lengjiang');
  await huWhyStep(browser, 1280, 800, false, 'lengjiang');
}

// ---- the 吃 question shows what the 吃 takes (ONLY=chi) ----
// 吃 with one way to do it is done at one press, so the question has to show what it takes: the groups of the plan under the question (吃 for the one with the card
// from the table, that card ringed; 比 for each further group) and a ring on every hand card the plan uses. With several ways the question says how many and draws nothing.
// The hands are set by hand (whySetup above), the card is 四 and the real engine asks on the real page:
//  - one: 三五 in hand, one way: 吃 三四五, 四 ringed, 三 and 五 ringed in the hand and nothing else
//  - spare: 三三五 in hand, the same one way, which takes one 三: one 三 and the 五 are ringed, the other 三 is not (the hand holds more of a card than the 吃 takes)
//  - bi: 三三五五四: one way, 三四五 and a 比 三四五; all five hand cards ringed. Pressing 吃 here does the 吃: two melds, no ring or plan left
//  - bi2: 二三三四四五五六: the 碰 is asked first (no plan, no ring; nor on a 跑 question swapped in for a moment); after 过 the one way has three groups, the most a 吃 can take
//  - multi: 二三五六: three ways: 有 3 种吃法，点「吃」来选, no plan, no ring; 吃 opens the chooser with three plans; after 返回 and 过 nothing is left
// A ringed hand card must be drawn ringed, not only carry the class: its computed box-shadow is not none and is not the shadow of a hand card without the ring.
// While the player is to play a card (the discard question, swapped in on each 吃 question for a moment, and on the fullest board) no hand card is ringed.
// On every question the table has no overlap and nothing outside the stage, the plan lies inside its box and the box does not touch the hand; and once more on the fullest board.
const CHI_CASES = {
  qidong: [
    { name: 'one', hand: '三五一七九十壹贰伍陆捌玖拾柒', groups: [['吃', '三四五']], eat: '三五' },
    { name: 'spare', hand: '三三五一七九十壹贰伍陆捌玖拾', groups: [['吃', '三四五']], eat: '三五', held: '三三五' },
    { name: 'bi', hand: '三三五五四一七九十壹贰陆玖拾', groups: [['吃', '三四五'], ['比', '三四五']], eat: '三三四五五', take: true },
    { name: 'bi2', hand: '二三三四四五五六一九十壹玖拾', peng: true, groups: [['吃', '二三四'], ['比', '三四五'], ['比', '四五六']], eat: '二三三四四五五六' },
    { name: 'multi', hand: '二三五六一七九十壹贰伍陆捌玖', ways: 3 }
  ],
  lengjiang: [
    { name: 'one', hand: '八八八拾拾拾三五一七九十壹贰伍陆捌玖柒柒', groups: [['吃', '三四五']], eat: '三五' },
    { name: 'spare', hand: '八八八拾拾拾三三五一七九十壹贰伍陆捌玖柒', groups: [['吃', '三四五']], eat: '三五', held: '三三五' },
    { name: 'bi', hand: '八八八拾拾拾三三五五四一七九十壹贰陆玖柒', groups: [['吃', '三四五'], ['比', '三四五']], eat: '三三四五五', take: true },
    { name: 'bi2', hand: '八八八拾拾拾二三三四四五五六一九十壹玖柒', peng: true, groups: [['吃', '二三四'], ['比', '三四五'], ['比', '四五六']], eat: '二三三四四五五六' },
    { name: 'multi', hand: '八八八拾拾拾二三五六一七九十壹贰伍陆捌玖', ways: 3 }
  ]
};
// what the question shows: its words, the plan (label and cards of each group, the ringed tile), the sentence about several ways, the ringed hand cards; whether the plan lies
// inside its box, and how much of the box and of the fan lie on each other (px², sampled every 3 px)
const CHI_READ = `(()=>{const box=[...document.querySelectorAll('#stage [aria-live]')].find((e)=>!e.closest('.tgp')),cps=[...box.querySelectorAll('.cp')],cp=cps[0],b=box.getBoundingClientRect(),n=box.querySelector('.cpn');
const inside=(e)=>{const r=e.getBoundingClientRect();return r.left>=b.left-0.5&&r.right<=b.right+0.5&&r.top>=b.top-0.5&&r.bottom<=b.bottom+0.5};
let touch=0;for(let x=b.left+1.5;x<b.right;x+=3)for(let y=b.top+1.5;y<b.bottom;y+=3)if(document.elementsFromPoint(x,y).some((o)=>o.matches('.fan button')))touch++;
const tiles=cp?[...cp.querySelectorAll('.t')]:[];let over=0;for(let i=0;i<tiles.length;i++)for(let j=i+1;j<tiles.length;j++){const p=tiles[i].getBoundingClientRect(),q=tiles[j].getBoundingClientRect();if(Math.min(p.right,q.right)-Math.max(p.left,q.left)>0.5&&Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top)>0.5)over++}
return {type:U.pending&&U.pending.type,text:box.textContent,plans:cps.length+document.querySelectorAll('#stage .cp').length-cps.length,groups:cp?[...cp.querySelectorAll('.cpg')].map((g)=>[g.querySelector('.lab2').textContent,[...g.querySelectorAll('.t')].map((t)=>t.textContent).join('')]):[],
ringed:cp?[...cp.querySelectorAll('.t.in')].map((t)=>t.textContent+'@'+[...cp.querySelectorAll('.cpg')].indexOf(t.closest('.cpg'))).join():'',in:cp?tiles.every(inside)&&inside(cp):true,over,sideways:box.scrollWidth>box.clientWidth,touch:touch*9,glyph:tiles.length?parseFloat(getComputedStyle(tiles[0]).fontSize)*U.k:null,
ways:n?n.textContent:null,waysIn:n?inside(n):true,held:[...document.querySelectorAll('.fan button')].filter((e)=>[2,4].indexOf(+e.dataset.t)>=0).map((e)=>+e.dataset.t).sort((x,y)=>x-y).map((t)=>cname(t)).join(''),
shadow:(()=>{const sh=(e)=>getComputedStyle(e).boxShadow,plain=[...new Set([...document.querySelectorAll('.fan button:not(.eat)')].map(sh))];return {plain,eat:[...document.querySelectorAll('.fan button.eat')].map(sh)}})(),eat:[...document.querySelectorAll('.fan button.eat')].map((e)=>+e.dataset.t).sort((x,y)=>x-y).map((t)=>cname(t)).join(''),eatAnywhere:document.querySelectorAll('#stage .eat').length,
moved:[...document.querySelectorAll('.fan button')].map((e)=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map((v)=>v.toFixed(1)).join()}).join('|'),chooser:document.querySelectorAll('#stage .plan').length}})()`;
// the same question with the rings and the plan taken away (what main drew): the hand must stand exactly where it stood
const CHI_BARE = `(()=>{const keep=U.pending.plans;U.pending.plans=keep.concat([keep[0]]);render();const r=[...document.querySelectorAll('.fan button')].map((e)=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map((v)=>v.toFixed(1)).join()}).join('|');U.pending.plans=keep;render();return r})()`;
// the same table with the player to play a card (what the round asks after a 吃), swapped in for a moment: how many ringed things, and whether the question is the discard's
const CHI_AS_DISCARD = `(()=>{const keep=U.pending;U.pending={type:'discard',opts:G.players[0].hand.map((n,t)=>n?t:-1).filter((t)=>t>=0),resolve(){}};U.sel=null;render();const r={eat:document.querySelectorAll('#stage .eat').length,cards:document.querySelectorAll('.fan button:not([disabled])').length,text:[...document.querySelectorAll('#stage [aria-live]')].find((e)=>!e.closest('.tgp')).textContent,plans:document.querySelectorAll('#stage .cp').length};U.pending=keep;render();return r})()`;
const CHI_AS_PAO = `(()=>{const keep=U.pending;U.pending={type:'pao',c:keep.c,kind:'kan',resolve(){}};render();const r=${CHI_READ};U.pending=keep;render();return r})()`;
async function chiStep(browser, w, h, isPhone, mode) {
  const tag = browser.browserType().name() + ' 吃法 ' + (isPhone ? 'phone ' + w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : ' ' + mode);
  const ctx = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(300);
  const press = (sel) => (isPhone ? pg.tap(sel) : pg.click(sel));
  if (mode !== 'qidong') await press('[data-mode=' + mode + ']');
  await pg.evaluate("window.__ev = io.event; io.event = () => new Promise(() => {}); U.fast = true");
  await press('[data-act=start]');
  const shot = (what) => pg.screenshot({ path: path.join(OUT, 'chi-' + (isPhone ? w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : '-' + mode) + '-' + what + '.png') });
  const layout = async (what, q) => {
    const m = await pg.evaluate(isPhone ? MEASURE : MEASURE.replace("q('.mt')", "q('.row')")), ov = m.overlaps.filter((x) => x.indexOf('below fan top') < 0 || isPhone);
    if (ov.length) fail(tag, what + ': overlaps ' + ov.join(', '));
    if (m.off.length) fail(tag, what + ': outside the stage ' + m.off.join(', '));
    if (!q.in || !q.waysIn || q.sideways) fail(tag, what + ': the plan or the sentence leaves its box');
    if (q.over) fail(tag, what + ': ' + q.over + ' pair(s) of tiles of the plan lie on each other');
    if (q.touch) fail(tag, what + ': the box lies on the hand (' + q.touch + ' px²)');
    if (q.glyph != null && q.glyph < 12) fail(tag, what + ': the tiles of the plan are ' + q.glyph.toFixed(1) + ' px on the screen, want 12 or more');
  };
  const none = (what, q) => {          // nothing of a 吃 on the page
    if (q.plans || q.groups.length) fail(tag, what + ': a plan is drawn: ' + JSON.stringify(q.groups));
    if (q.eat || q.eatAnywhere) fail(tag, what + ': hand cards are ringed: ' + JSON.stringify(q.eat) + ' (' + q.eatAnywhere + ')');
    if (q.ways != null || /种吃法/.test(q.text)) fail(tag, what + ': the sentence about several ways is on the page: ' + JSON.stringify(q.text));
  };
  const waitFor = async (what, expr) => { try { await pg.waitForFunction(expr, null, { timeout: 5000 }); return true; } catch (e) { fail(tag, what + ': never got to ' + expr + ' (the table has ' + (await state(pg)) + ')'); return false; } };
  let asked = 0, discards = 0;
  for (const cs of CHI_CASES[mode]) {
    const what = cs.name;
    if (!(await pg.evaluate(whySetup, { hand: cs.hand, src: 'flip', by: -1, names: CARD_NAMES }))) { fail(tag, what + ': the hand of the case is not a full hand'); continue; }
    if (cs.peng) {          // the 碰 comes first: nothing of a 吃 on it, nor on a 跑 question for the same card
      if (!(await waitFor(what, "U.pending && U.pending.type === 'peng'"))) continue;
      const q0 = await pg.evaluate(CHI_READ);
      if (q0.text.indexOf('要碰 四 吗？') < 0) fail(tag, what + ': the 碰 question is not on the table: ' + JSON.stringify(q0.text));
      none(what + ' 碰', q0);
      const q1 = await pg.evaluate(CHI_AS_PAO);
      if (q1.text.indexOf('要跑 四 吗？') < 0) fail(tag, what + ': the 跑 question (swapped in) does not show: ' + JSON.stringify(q1.text));
      none(what + ' 跑', q1);
      await press('[data-act=pass]');
    }
    if (!(await waitFor(what, "U.pending && U.pending.type === 'chi'"))) continue;
    asked++;
    const q = await pg.evaluate(CHI_READ);
    if (q.text.indexOf('要吃 四 吗？') < 0) fail(tag, what + ': the question is not on the table: ' + JSON.stringify(q.text));
    if (cs.ways) {          // several ways: the sentence, no plan, no ring; 吃 opens the chooser
      const want = '有 ' + cs.ways + ' 种吃法，点「吃」来选';
      if (q.ways !== want) fail(tag, what + ': the sentence is ' + JSON.stringify(q.ways) + ', want ' + JSON.stringify(want));
      if (q.plans || q.groups.length) fail(tag, what + ': a plan is drawn although there are ' + cs.ways + ' ways: ' + JSON.stringify(q.groups));
      if (q.eat || q.eatAnywhere) fail(tag, what + ': hand cards are ringed although there are ' + cs.ways + ' ways: ' + JSON.stringify(q.eat));
      await layout(what, q); if (isPhone ? w === 375 : mode === 'qidong') await shot(what);
      await press('[data-act=chi]');
      const c = await pg.evaluate(CHI_READ);
      if (c.type !== 'chi' || c.chooser !== cs.ways) fail(tag, what + ': 吃 did not open the chooser with ' + cs.ways + ' plans (' + c.type + ', ' + c.chooser + ')');
      await press('[data-act=back]'); await press('[data-act=pass]');
      if (!(await waitFor(what + ' after 过', "!U.pending || U.pending.type !== 'chi'"))) continue;
      none(what + ' after 过', await pg.evaluate(CHI_READ));
      continue;
    }
    if (q.ways != null || /种吃法/.test(q.text)) fail(tag, what + ': one way, but the page talks of several: ' + JSON.stringify(q.text));
    if (q.plans !== 1 || JSON.stringify(q.groups) !== JSON.stringify(cs.groups)) fail(tag, what + ': the plan is ' + JSON.stringify(q.groups) + ' (' + q.plans + ' on the page), want ' + JSON.stringify(cs.groups));
    if (q.ringed !== '四@0') fail(tag, what + ': the ringed tile of the plan is ' + JSON.stringify(q.ringed) + ', want the 四 of the first group');
    if (q.eat !== cs.eat || q.eatAnywhere !== cs.eat.length) fail(tag, what + ': the ringed hand cards are ' + JSON.stringify(q.eat) + ' (' + q.eatAnywhere + ' ringed things on the page), want ' + JSON.stringify(cs.eat));
    if (cs.held && q.held !== cs.held) fail(tag, what + ': the hand shows ' + JSON.stringify(q.held) + ' of 三 and 五, the case wants ' + JSON.stringify(cs.held) + ' (more than the 吃 takes)');
    // the ring is painted: every ringed card has a box-shadow, and not the one the other hand cards have
    if (q.shadow.eat.length !== cs.eat.length) fail(tag, what + ': ' + q.shadow.eat.length + ' ringed hand cards were measured, want ' + cs.eat.length);
    if (!q.shadow.plain.length) fail(tag, what + ': no hand card without a ring to compare with');
    for (const sh of q.shadow.eat) if (!sh || sh === 'none' || q.shadow.plain.indexOf(sh) >= 0) fail(tag, what + ': a ringed hand card is drawn with box-shadow ' + JSON.stringify(sh) + ', which is ' + (sh === 'none' ? 'no ring' : 'what a card without the ring has'));
    { // the player to play a card on this very table: no ring anywhere, no plan
      const d = await pg.evaluate(CHI_AS_DISCARD);
      if (d.text.indexOf('轮到你打牌') < 0 || !d.cards) fail(tag, what + ': the discard question (swapped in) does not show: ' + JSON.stringify(d.text) + ', ' + d.cards + ' cards to play');
      if (d.eat || d.plans) fail(tag, what + ': while the player is to play a card ' + d.eat + ' thing(s) are ringed and ' + d.plans + ' plan(s) drawn');
      discards++;
    }
    if ((await pg.evaluate(CHI_BARE)) !== q.moved) fail(tag, what + ': the hand does not stand where it stands without the rings');
    await layout(what, q); if (isPhone ? w === 375 || w === 360 : true) await shot(what);
    if (cs.take) {          // one press of 吃 does it, as before; nothing of it is left on the page
      await press('[data-act=chi]');
      if (!(await waitFor(what + ' after 吃', "!U.pending && G.players[0].melds.length > 0"))) continue;          // G.react has done the 吃 (the discard is asked by the round, which is not running here)
      const a = await pg.evaluate(CHI_READ), melds = await pg.evaluate("G.players[0].melds.map((m)=>m.kind+':'+m.cards.map((t)=>cname(t)).join(''))");
      if (melds.join() !== cs.groups.map((g) => 'chi:' + g[1]).join()) fail(tag, what + ': after 吃 the melds are ' + JSON.stringify(melds));
      none(what + ' after 吃', a);
    } else {
      await press('[data-act=pass]');
      if (!(await waitFor(what + ' after 过', "!U.pending || U.pending.type !== 'chi'"))) continue;
      none(what + ' after 过', await pg.evaluate(CHI_READ));
    }
  }
  // the fullest board (every meld row full, 20 discards each, a full hand, the bar full so that the reason line is there too) with a 吃 of three groups
  await pg.evaluate(STRESS.replace("U.pending={type:'discard',opts:[1],resolve(){}}", "me.melds[0].hu=G.minHu;U.pending={type:'chi',c:12,plans:[[[11,12,13],[2,12,12],[12,13,14]]],resolve(){}}"));
  const s = await pg.evaluate(CHI_READ), sw = await pg.evaluate(WHY_READ);
  if (s.groups.length !== 3 || s.plans !== 1) fail(tag, 'the fullest board: the plan of three groups is not drawn: ' + JSON.stringify(s.groups));
  if (sw.count !== 1 || sw.lines !== 1 || !sw.inside) fail(tag, 'the fullest board: the reason line is not there with the plan, on one line, inside the box (' + JSON.stringify(sw.why) + ')');
  await layout('the fullest board', s); await shot('stress');
  { // the fullest board with the player to play a card (STRESS as it is): no ring
    await pg.evaluate(STRESS);
    const d = await pg.evaluate("({type:U.pending&&U.pending.type,eat:document.querySelectorAll('#stage .eat').length,cards:document.querySelectorAll('.fan button').length})");
    if (d.type !== 'discard' || !d.cards) fail(tag, 'the fullest board: the discard question is not on the table (' + d.type + ', ' + d.cards + ' cards)');
    if (d.eat) fail(tag, 'the fullest board, the player to play a card: ' + d.eat + ' thing(s) are ringed');
    discards++;
  }
  const wantDiscards = CHI_CASES[mode].filter((c) => !c.ways).length + 1;
  if (discards !== wantDiscards) fail(tag, 'the discard question was looked at ' + discards + ' times, want ' + wantDiscards);
  console.log(tag, JSON.stringify({ asked, cases: CHI_CASES[mode].length, discards, planGlyphPx: s.glyph && Math.round(s.glyph * 10) / 10 }));
  if (asked !== CHI_CASES[mode].length) fail(tag, 'the table asked the 吃 in ' + asked + ' of ' + CHI_CASES[mode].length + ' cases');
  await ctx.close();
}
async function chiChecks(browser) {
  for (const [w, h] of PHONES) await chiStep(browser, w, h, true, 'qidong');
  await chiStep(browser, 1280, 800, false, 'qidong');
  for (const [w, h] of PHONES_3P) await chiStep(browser, w, h, true, 'lengjiang');
  await chiStep(browser, 1280, 800, false, 'lengjiang');
}

// ---- the card on the table lies toward the seat that flipped or played it (ONLY=curside) ----
// The card that was just flipped or played (G.cur) used to lie in the middle whoever it came from. Now its place follows G.cur.p (curSide / curHtml in ui.js). On a game started
// through the real page, with the events frozen, three tables are set by hand and the card is put on each of them for every seat in turn:
//  - bare: no melds, no discards, nothing asked;
//  - ask: the fullest table (20 discards and 5 melds a seat, 7 with three players, a four-card 跑 with a 胡息 label first), with the question a card of that seat can bring:
//    吃 with a three-group plan and its reason line for 上家's card and the player's own flip, 碰 with its reason line for the others;
//  - ting: the fullest table for the others, the player waits (the 听牌 box is drawn), 立直中 is on (its button on the bar, its mark, the 自动过 line and the 立直已取消 line).
// For every table and seat: one card, of the size it always had, ringed, tilted 4 degrees; whole inside the stage; seen (five points of it hit it, or the box of the fan, which
// is drawn after it, has nothing in it but the hand cards and reaches 44 px above them); its box (the bounding box of the
// tilted card, which is larger than the card) overlaps nothing: 牌墩, message, 听牌 box, hand, buttons, name pills, melds and their labels, discards, the opponents' card backs,
// the chips of the top bar, the 胡息 bar. The 牌墩, the message and the 听牌 box, which step aside for the card, keep their size (the desktop message is 10 px narrower for 对家's
// card, as written in ui.js), nothing in them is cut, and they overlap nothing either.
// For every table, across the seats: 上家's card is left of everyone's and 下家's right of everyone's by at least CS_SIDE stage px, the player's own is the lowest, on the desktop
// 对家's is the highest, on the phone each opponent's card lies under that opponent's column, and any two places are at least CS_APART apart.
// On the phone the gold shape behind the card (.ln, laneHtml) says whose it is without reading a name: one shape, there only with a card on the table, inside the stage, and it holds
// the whole card, its owner's name pill and discards (the player: the discards and the middle of the hand) and no pill, discards or hand of anybody else, nor the 听牌 box or the message
// (their middles); and the player's own card lies nearer to the player's hand than to any opponent's name pill, below every opponent's card by CS_OWN where the table has the room.
// The slide: the redraw of a real flip or discard event gives the card one animation of 180 ms (90 ms on 最快) that starts on the owner's side of the place the card rests at
// (the phone: above it for an opponent, below it for the player) and ends exactly there; the next redraw has none; a table drawn without the event has none; and with
// prefers-reduced-motion the event's redraw has none and the card is at rest at once.
// A forced flip (the flipper holds a pair of the card, so it must 偎 it): the flip event draws nothing and waits nothing (under CS_HID_MS), and the 偎 that follows
// flies the flipped tile out of the 牌墩 (one flight starts within 12 px of the 牌墩's middle).
const CS_HIDDEN = (p) => `(async()=>{const st=document.getElementById('stage'),at=(e)=>{const r=e.getBoundingClientRect();return [(r.left+r.right)/2,(r.top+r.bottom)/2]};
const pl=G.players[${p}],had=pl.hand[12];pl.hand[12]=2;G.cur=null;U.pending=null;U.fast=false;render();U.mc=G.players.map((x)=>x.melds.length);
const before=st.innerHTML,dk=flyDeck(st),deck=dk?at(dk):null;
G.cur={p:${p},c:12,src:'flip'};const t=performance.now();await window.__ev('flip',{p:${p},c:12});
const out={ms:performance.now()-t,same:st.innerHTML===before,hid:U.flipHid};
pl.hand[12]=0;pl.melds.push({kind:'wei',t:12,cards:[12,12,12],hu:6});G.cur=null;
window.__ev('meld',{p:${p},kind:'wei',c:12});
const starts=[...st.querySelectorAll('.fly')].map((e)=>{const a=e.getAnimations()[0];if(!a)return [-999,-999];a.pause();a.currentTime=0;const s=at(e);a.finish();return s});
out.n=starts.length;out.fromDeck=!!deck&&starts.some((s)=>Math.hypot(s[0]-deck[0],s[1]-deck[1])<12);out.hidAfter=U.flipHid;
pl.melds.pop();pl.hand[12]=had;render();return out})()`;
const CS_HID_MS = 60;
const CS_PHONES = [[320, 568], [375, 620], [390, 844], [430, 932]], CS_SIDE = 120, CS_APART = { phone: 40, desktop: 100 }, CS_DROP = 40, CS_OWN = 118;
function csSetup({ table, p, names, ting }) {
  const N = G.n, M = N === 3 ? 7 : 5, full = table !== 'bare', me = G.players[0];
  G.deck = Array.from({ length: 40 }, (_, i) => i % 20);
  U.result = null; U.match = null; U.chooser = false; U.sel = null; U.lizhi = null; U.lzNote = 0; U.pending = null; U.lastDrop = null;
  for (let i = 0; i < N; i++) {
    const pl = G.players[i]; pl.hand = Array(20).fill(0); pl.melds = []; pl.discards = []; pl.noChi = new Set(); pl.noPeng = new Set(); pl.passedHu = 0; pl.dead = false; pl.mingpao = false;
    if (i) for (let k = 0; k < (N === 3 ? 20 : 14); k++) pl.hand[k % 20]++;
    if (!full && table !== 'mid') continue;
    const nd = full ? 20 : 9, nm = full ? M : 3;
    for (let k = 0; k < nd; k++) if (table !== 'ting' || (k * 7 + i) % 20 !== 12) pl.discards.push((k * 7 + i) % 20);
    for (let m = 0; m < nm; m++) pl.melds.push(m ? { kind: m === 1 ? 'peng' : 'chi', t: m, cards: m === 1 ? [m, m, m] : [m, m + 1, m + 2], hu: m === 1 ? 3 : 0 } : { kind: 'pao', t: 0, cards: [0, 0, 0, 0], hu: 9 });
  }
  if (table === 'ting') { for (const ch of ting) me.hand[names.indexOf(ch)]++; me.melds = [me.melds[0]]; me.melds[0].hu = G.minHu; }
  else [1, 1, 2, 3, 5, 5, 6, 8, 11, 12, 14, 15, 17, 18].concat(N === 3 ? [0, 4, 7, 9, 10, 13, 16] : []).forEach((t) => me.hand[t]++);
  G.cur = p == null ? null : { p, c: 12, src: 'flip' };
  U.msg = p == null ? '' : NAMES[p] + '从牌墩翻出 <b>叁</b>';
  if (table === 'ask' && p != null) U.pending = p === 0 || p === N - 1 ? { type: 'chi', c: 12, plans: [[[11, 12, 13], [11, 12, 13], [12, 13, 14]]], resolve() {} } : { type: 'peng', c: 12, resolve() {} };
  if (table === 'ting') { U.lizhi = { sig: '12' }; U.msg = '立直中，不碰 <b>叁</b>，自动过'; U.lzNote = 3; U.lzWhy = '听的牌变了，立直已取消'; }
  render();
}
// everything in stage px. box: the bounding box of the tilted card
const CS_READ = `(()=>{const st=document.getElementById('stage'),s0=st.getBoundingClientRect(),k=U.k,R=(e)=>{const r=e.getBoundingClientRect();return {l:(r.left-s0.left)/k,t:(r.top-s0.top)/k,r:(r.right-s0.left)/k,b:(r.bottom-s0.top)/k}};
const q=(s)=>[...st.querySelectorAll(s)],cards=q('.s.hl:not(button)'),c=cards[0];
const deckEl=q('.s.bk').filter((e)=>!e.closest('.of,.md,.fan,.plan,.ov')).map((e)=>U.phone?e.parentElement:e.parentElement.parentElement).filter((e,i,a)=>a.indexOf(e)===i);
const msgEl=q('[aria-live]').filter((e)=>!e.classList.contains('tgp')),tingEl=q('.tgp');
const sets={deck:deckEl,msg:msgEl,ting:tingEl,hand:q('.fan .s'),button:q('.seal, .big'),pill:q('.pill'),meld:q('.md, .mt'),label:q('.lab, .lab2').filter((e)=>!e.closest('[aria-live]')),discards:q('[role=group]'),backs:q('.of .s'),chip:q('.chip'),hubar:q('[role=img]'),mark:q('.lzt')};
const hits=(a,b)=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>0.5&&Math.min(a.b,b.b)-Math.max(a.t,b.t)>0.5;
const over=(el,skip)=>{const a=R(el),out=[];for(const key of Object.keys(sets))if(key!==skip)sets[key].forEach((e,i)=>{if(e!==el&&!el.contains(e)&&!e.contains(el)&&hits(a,R(e)))out.push(key+i)});return out};
const cut=(box)=>[...box.querySelectorAll('*')].filter((e)=>{const a=R(e),b=R(box);return a.l<b.l-0.6||a.r>b.r+0.6||a.t<b.t-0.6||a.b>b.b+0.6}).length+(box.scrollWidth>box.clientWidth+1?1:0);
const inStage=(e)=>{const a=R(e);return a.l>=-0.5&&a.t>=-0.5&&a.r<=s0.width/k+0.5&&a.b<=s0.height/k+0.5};
const out={n:cards.length,W:s0.width/k,H:s0.height/k,side:curSide(),myMelds:G.players[0].melds.length,
deck:deckEl.map((e)=>({w:e.offsetWidth,h:e.offsetHeight,in:inStage(e),over:over(e,'deck')})),
msg:msgEl.map((e)=>({w:e.offsetWidth,text:e.textContent,in:inStage(e),cut:cut(e),over:over(e,'msg')})),
ting:tingEl.map((e)=>({w:e.offsetWidth,in:inStage(e),cut:cut(e),over:over(e,'ting')})),
lane:(()=>{const p=st.querySelector('.ln path'),n=q('.ln path').length;if(!p)return {n};
const has=(x,y)=>p.isPointInFill(new DOMPoint(x,y)),mid=(r)=>has((r.l+r.r)/2,(r.t+r.b)/2),all=(r)=>[[r.l,r.t],[r.r,r.t],[r.l,r.b],[r.r,r.b]].every(([x,y])=>has(x,y)),pills=q('.pill').map(R),dis=q('[role=group]').map(R),fan=q('.fan .s').map(R),b=R(p);
const hand={l:Math.min(...fan.map((r)=>r.l)),r:Math.max(...fan.map((r)=>r.r)),t:Math.min(...fan.map((r)=>r.t))};hand.b=hand.t+60;
return {n,card:!!c&&all(R(c)),pills:pills.map(mid),discards:dis.map(mid),hand:mid(hand),boxes:msgEl.concat(tingEl).filter((e)=>mid(R(e))).length,in:b.l>=0&&b.t>=0&&b.r<=s0.width/k&&b.b<=s0.height/k,
toHand:c?hand.t-R(c).b:0,toPill:c?R(c).t-Math.max(...pills.map((r)=>r.b)):0,taps:getComputedStyle(q('.ln')[0]).pointerEvents}})(),
lz:q('[data-act=lizhi]').length,asked:U.pending?U.pending.type:null,plan:q('.cp .cpg').length,why:q('.why').length};
if(c){const b=R(c),r=c.getBoundingClientRect(),cs=getComputedStyle(c),own=q('.pill.on')[0];
const pts=[[.5,.5],[.5,.12],[.5,.88],[.3,.5],[.7,.5]].map(([fx,fy])=>{const h=document.elementFromPoint(r.left+r.width*fx,r.top+r.height*fy);return !!h&&(h===c||c.contains(h)||h.classList.contains('fan'))});
out.card={box:b,cx:(b.l+b.r)/2,cy:(b.t+b.b)/2,w:c.offsetWidth,h:c.offsetHeight,font:cs.fontSize,tf:c.style.transform,ring:cs.boxShadow.indexOf('232, 184, 74')>=0,text:c.textContent,in:inStage(c),seen:pts.filter(Boolean).length,over:over(c,''),
anim:c.getAnimations().length,cin:c.classList.contains('cin'),col:own&&U.phone?R(own.parentElement):null,pill:own?R(own):null}}
return out})()`;
// the redraw of a real event: the card's animation at its first moment and at its end, and the redraw after it
const CS_SLIDE = (p, type, quick) => `(async()=>{const k=U.k,s0=document.getElementById('stage').getBoundingClientRect(),at=(e)=>{const r=e.getBoundingClientRect();return [((r.left+r.right)/2-s0.left)/k,((r.top+r.bottom)/2-s0.top)/k]};
G.cur={p:${p},c:12,src:'${type}'};U.pending=null;render();const rest=at(document.querySelector('#stage .s.hl:not(button)')),bare=document.querySelector('#stage .s.hl:not(button)').getAnimations().length;
U.fast=${quick};G.cur={p:${p},c:12,src:'${type}'};window.__ev('${type}',{p:${p},c:12});U.fast=false;
const c=document.querySelector('#stage .s.hl:not(button)'),an=c.getAnimations(),out={rest,bare,n:an.length,cin:c.classList.contains('cin'),first:at(c),msg:U.msg,flyMs:FLY_MS[U.speed]};
if(an.length){const a=an[0];out.ms=a.effect.getTiming().duration;out.name=a.animationName;a.pause();a.currentTime=0;out.start=at(c);out.opacity=+getComputedStyle(c).opacity;a.finish();out.end=at(c);out.endOpacity=+getComputedStyle(c).opacity}
render();const d=document.querySelector('#stage .s.hl:not(button)');out.again={n:d.getAnimations().length,cin:d.classList.contains('cin'),at:at(d)};return out})()`;
async function cursideStep(browser, w, h, isPhone, mode) {
  const tag = browser.browserType().name() + ' 桌上的牌 ' + (isPhone ? 'phone ' + w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : ' ' + mode);
  const N = MODE_N[mode], seats = Array.from({ length: N }, (_, i) => i), sideOf = (p) => (p === 0 ? 'me' : p === 1 ? 'right' : p === N - 1 ? 'left' : 'top');
  const open = async (extra) => {
    const ctx = await browser.newContext(Object.assign(isPhone ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h }, deviceScaleFactor: 2 }, extra || {}));
    const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
    await pg.goto(URL); await pg.waitForTimeout(300);
    const press = (sel) => (isPhone ? pg.tap(sel) : pg.click(sel));
    if (mode !== 'qidong') await press('[data-mode=' + mode + ']');
    await pg.evaluate("window.__ev = io.event; io.event = () => new Promise(() => {})");
    await press('[data-act=start]');
    return { ctx, pg, set: (table, p) => pg.evaluate(csSetup, { table, p, names: CARD_NAMES, ting: DEEP_TING[N].replace('九', '') }) };
  };
  const { ctx, pg, set } = await open(), near = (a, b) => Math.abs(a - b) <= 0.6, dist = (a, b) => Math.hypot(a.cx - b.cx, a.cy - b.cy);
  const size = isPhone ? [52, 118, '34px'] : [60, 196, '38px'], spots = {};
  for (const table of ['bare', 'ask', 'ting']) {
    await set(table, null);
    const idle = await pg.evaluate(CS_READ), at = {};
    if (idle.n) fail(tag, table + ': a card is drawn with nothing on the table');
    if (idle.lane.n) fail(tag, table + ': the shape that marks a card\'s owner is drawn with nothing on the table');
    for (const p of seats) {
      const what = table + ', the card of seat ' + p + ' (' + sideOf(p) + ')';
      await set(table, p);
      const r = await pg.evaluate(CS_READ), c = r.card;
      if (r.n !== 1 || !c) { fail(tag, what + ': ' + r.n + ' cards on the table, want 1'); continue; }
      at[p] = c;
      if (r.side !== sideOf(p)) fail(tag, what + ': curSide says ' + r.side);
      if (c.w !== size[0] || c.h !== size[1] || c.font !== size[2] || c.tf !== 'rotate(-4deg)' || !c.ring || c.text !== '叁叁') fail(tag, what + ': the card is not the card it was (' + [c.w, c.h, c.font, c.tf, c.ring, c.text].join(' ') + ')');
      if (!c.in) fail(tag, what + ': the card is not whole inside the stage ' + JSON.stringify(c.box));
      if (c.seen !== 5) fail(tag, what + ': the card is covered at ' + (5 - c.seen) + ' of 5 points');
      if (c.over.length) fail(tag, what + ': the card overlaps ' + c.over.join(', '));
      if (c.anim || c.cin) fail(tag, what + ': a table drawn without the event slides the card');
      // what steps aside keeps its size, is whole and overlaps nothing
      if (r.deck.length !== idle.deck.length || r.msg.length !== 1 || r.ting.length !== idle.ting.length) fail(tag, what + ': 牌墩 ' + r.deck.length + ', message ' + r.msg.length + ', 听牌 box ' + r.ting.length + '; without the card ' + idle.deck.length + ', ' + idle.msg.length + ', ' + idle.ting.length);
      r.deck.forEach((d, i) => { if (d.w !== idle.deck[i].w || d.h !== idle.deck[i].h || !d.in || d.over.length) fail(tag, what + ': the 牌墩 ' + JSON.stringify(d) + ', without the card ' + JSON.stringify(idle.deck[i])); });
      r.ting.forEach((d, i) => { if (d.w !== idle.ting[i].w || !d.in || d.cut || d.over.length) fail(tag, what + ': the 听牌 box ' + JSON.stringify(d) + ', without the card ' + JSON.stringify(idle.ting[i])); });
      for (const m of r.msg) {
        const wantW = !isPhone && N === 4 && sideOf(p) === 'top' ? idle.msg[0].w - 10 : idle.msg[0].w;
        if (m.w !== wantW || !m.in || m.cut || m.over.length) fail(tag, what + ': the message ' + JSON.stringify(m) + ', want it ' + wantW + ' wide');
      }
      // the table is the one meant
      if (table === 'ask') { const chi = p === 0 || p === N - 1; if (r.asked !== (chi ? 'chi' : 'peng') || r.plan !== (chi ? 3 : 0) || r.why !== 1) fail(tag, what + ': the question is ' + r.asked + ' with ' + r.plan + ' groups and ' + r.why + ' reason lines'); }
      if (table === 'ting' && (r.ting.length !== 1 || r.lz !== 1 || r.msg[0].text.indexOf('立直已取消') < 0)) fail(tag, what + ': the table should have the 听牌 box, the 立直中 button and both lines: ' + JSON.stringify([r.ting.length, r.lz, r.msg[0].text]));
      if (table !== 'bare' && r.myMelds !== (table === 'ting' ? 1 : N === 3 ? 7 : 5)) fail(tag, what + ': the player has ' + r.myMelds + ' melds');
      if (isPhone && p && (!c.col || c.cx < c.col.l || c.cx > c.col.r)) fail(tag, what + ': the card (middle at ' + c.cx.toFixed(1) + ') is not under its owner\'s column ' + JSON.stringify(c.col));
      // the gold shape: the seats are drawn 上家 · (对家) · 下家, seat N - 1 first, the player's discards last
      if (isPhone) {
        const l = r.lane, mine = seats.slice(1).reverse().map((o) => o === p), want = { n: 1, card: true, pills: mine, discards: mine.concat(p === 0), hand: p === 0, boxes: 0, in: true, taps: 'none' };
        const got = {}; for (const k of Object.keys(want)) got[k] = l[k];
        if (JSON.stringify(got) !== JSON.stringify(want)) fail(tag, what + ': the shape behind the card holds ' + JSON.stringify(got) + ', want ' + JSON.stringify(want));
        if (p === 0 && !(l.toHand < l.toPill || r.myMelds >= 6)) fail(tag, what + ': the player\'s own card is ' + l.toHand.toFixed(0) + ' above the hand and only ' + l.toPill.toFixed(0) + ' below the name pills');
      } else if (r.lane.n) fail(tag, what + ': the desktop has the phone\'s shape');
    }
    if (Object.keys(at).length !== N) continue;
    const L = at[N - 1], Rt = at[1], me = at[0], T = N === 4 ? at[2] : null, others = seats.filter((p) => p);
    for (const p of seats) {
      if (p !== N - 1 && L.cx > at[p].cx - CS_SIDE) fail(tag, table + ': 上家\'s card (' + L.cx.toFixed(0) + ') is not ' + CS_SIDE + ' left of seat ' + p + '\'s (' + at[p].cx.toFixed(0) + ')');
      if (p !== 1 && Rt.cx < at[p].cx + CS_SIDE) fail(tag, table + ': 下家\'s card (' + Rt.cx.toFixed(0) + ') is not ' + CS_SIDE + ' right of seat ' + p + '\'s (' + at[p].cx.toFixed(0) + ')');
      for (const o of seats) if (o > p && dist(at[p], at[o]) < CS_APART[isPhone ? 'phone' : 'desktop']) fail(tag, table + ': the cards of seats ' + p + ' and ' + o + ' lie ' + dist(at[p], at[o]).toFixed(0) + ' apart');
    }
    // the player's own is the lowest: by CS_DROP on the phone (CS_OWN on the bare table) unless six or seven melds of the player lie under it (three players only), by 20 on the desktop
    // on the bare table there is room for the player's own to leave the strip of the opponents' cards altogether
    const drop = !isPhone ? 20 : table === 'bare' ? CS_OWN : idleMelds(table, N) >= 6 ? 0 : CS_DROP;
    for (const p of others) if (me.cy < at[p].cy + drop) fail(tag, table + ': the player\'s own card (' + me.cy.toFixed(0) + ') is not below seat ' + p + '\'s (' + at[p].cy.toFixed(0) + ')');
    if (T && !isPhone) for (const p of seats) if (p !== 2 && T.cy > at[p].cy - 60) fail(tag, table + ': 对家\'s card (' + T.cy.toFixed(0) + ') is not above seat ' + p + '\'s (' + at[p].cy.toFixed(0) + ')');
    spots[table] = seats.map((p) => sideOf(p) + ' ' + at[p].cx.toFixed(0) + ',' + at[p].cy.toFixed(0)).join(' · ');
  }
  // the slide
  await set('bare', null);
  for (const p of seats) for (const [type, quick] of [['flip', false], ['discard', false], ['flip', true]]) {
    const what = 'the slide of seat ' + p + '\'s ' + type + (quick ? ' on 最快' : ''), s = await pg.evaluate(CS_SLIDE(p, type, quick));
    if (s.bare) fail(tag, what + ': a redraw without the event has ' + s.bare + ' animation(s)');
    // with 飞牌 on, the card on the table flies in (from the 牌墩, from the player's fan, from a computer's hand) instead of the slide of the card on the table; the slide is drawn only when
    // nothing flies (prefers-reduced-motion, ?anim=off; the reduced-motion part below checks the card is still marked .cin). Here: one flight, of the 飞牌 length, no .cin.
    if (s.n !== 1 || s.cin || s.name || s.ms !== (quick ? 100 : s.flyMs)) { fail(tag, what + ': want one flight of ' + (quick ? 100 : s.flyMs) + ' ms and no slide, got ' + JSON.stringify([s.n, s.cin, s.name, s.ms])); continue; }
    if (Math.hypot(s.start[0] - s.rest[0], s.start[1] - s.rest[1]) < 30) fail(tag, what + ': the flight starts ' + JSON.stringify(s.start) + ', not 30 or more from where the card rests ' + JSON.stringify(s.rest));
    if (s.endOpacity !== 1 || !near(s.end[0], s.rest[0]) || !near(s.end[1], s.rest[1])) fail(tag, what + ': it ends at ' + s.end.map((v) => v.toFixed(1)) + ' (opacity ' + s.endOpacity + '), the card rests at ' + s.rest.map((v) => v.toFixed(1)));
    if (s.again.n || s.again.cin || !near(s.again.at[0], s.rest[0]) || !near(s.again.at[1], s.rest[1])) fail(tag, what + ': the next redraw moves the card again: ' + JSON.stringify(s.again));
    if (s.msg.indexOf(type === 'flip' ? '翻出' : '打出') < 0) fail(tag, what + ': the event did not say its line: ' + s.msg);
  }
  // a flip its flipper must 偎: not laid on the table, no wait, the 偎's tile comes out of the 牌墩
  await set('bare', null);
  for (const p of seats) {
    const what = 'seat ' + p + ' flips a card it must 偎', s = await pg.evaluate(CS_HIDDEN(p));
    if (!(s.ms < CS_HID_MS) || !s.same || !s.hid) fail(tag, what + ': the flip took ' + s.ms.toFixed(0) + ' ms, ' + (s.same ? 'drew nothing' : 'redrew the table') + ', marked ' + s.hid + '; want no wait (under ' + CS_HID_MS + ' ms), no redraw and the mark');
    if (!s.n || !s.fromDeck || s.hidAfter) fail(tag, what + ': the 偎 has ' + s.n + ' flight(s), ' + (s.fromDeck ? 'one' : 'none') + ' from the 牌墩, mark after it ' + s.hidAfter + '; want its tile to fly out of the 牌墩 and the mark gone');
  }
  // the screenshots: a table in the middle of a game, 上家's card on the desktop and 下家's on the phone
  await set('mid', isPhone ? 1 : N - 1);
  await pg.screenshot({ path: path.join(OUT, 'curside-' + (isPhone ? w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : '-' + mode) + '.png') });
  await ctx.close();
  // prefers-reduced-motion: the event's redraw has no animation and the card is at rest at once
  const calm = await open({ reducedMotion: 'reduce' });
  await calm.set('bare', null);
  for (const p of seats) {
    const s = await calm.pg.evaluate(CS_SLIDE(p, 'flip', false));
    if (s.n || !near(s.first[0], s.rest[0]) || !near(s.first[1], s.rest[1])) fail(tag, 'prefers-reduced-motion, seat ' + p + ': ' + s.n + ' animation(s), the card at ' + s.first.map((v) => v.toFixed(1)) + ', at rest ' + s.rest.map((v) => v.toFixed(1)));
    if (!s.cin) fail(tag, 'prefers-reduced-motion, seat ' + p + ': the event\'s redraw should still mark the card (.cin); the style sheet is what stops the slide');
  }
  await calm.ctx.close();
  console.log(tag, JSON.stringify(spots));
}
const idleMelds = (table, N) => (table === 'ask' ? (N === 3 ? 7 : 5) : table === 'ting' ? 1 : 0);
async function cursideChecks(browser) {
  for (const [w, h] of CS_PHONES) await cursideStep(browser, w, h, true, 'qidong');
  await cursideStep(browser, 1280, 800, false, 'qidong');
  for (const [w, h] of CS_PHONES) await cursideStep(browser, w, h, true, 'lengjiang');
  await cursideStep(browser, 1280, 800, false, 'lengjiang');
}

// ---- 飞牌 (ONLY=fly): 吃 碰 偎 提 跑, a card nobody wanted and the winning card fly to their places ----
// fly.js (flySnap / flyGo) animates, on the redraw of a meld, drop or win event, the tiles of the page as it is after the redraw. Three kinds of page, on both rule sets, three
// phones and the desktop:
// 1. flyStep: a game started through the real page with the events frozen; the table 'mid' of the curside checks with a card on it; then, for every seat and every kind of
//    event (FLY_KINDS: 吃, 吃 with a 比, 碰, 偎, 提, 偎 that becomes 提, 跑, 碰 that becomes 跑, drop, a win on another seat's card, a win on one's own flip), the state is
//    changed as engine.js changes it and the real io.event is called. On each speed (慢 中 快 最快):
//    (a) the tiles that fly are exactly the tiles the page did not have before (told by place, class and text, not by ui.js's own lookup; for a meld that grows: one of them);
//        one starts on the card on the table, the others on that seat's hand (the player's own: on a card of the old fan that the meld takes, each on another one; a
//        computer's: the middle of its card backs, on the phone of its name pill, found here by side and by name); each ends where the tile lies at rest;
//        the winning card's copy starts on the card on the table and ends on the winner's hand;
//    (b) when the flights are over the page is the page a plain redraw gives: the same markup and the same box for every element; and the same as the page of a browser
//        with prefers-reduced-motion, which never flew anything (a hash of markup and boxes);
//    (c) the flight is FLY_T ms of the speed (420 / 300 / 200 / 100), never 0, never longer than the wait the event asks setTimeout for, and that wait is main's
//        (800 or 450 ms times the speed; the win: flight + 30 instead of 0); only transform and opacity are animated; a flying tile takes no taps;
//    (d) with prefers-reduced-motion: no animation, no .fly, no copy, the win waits 0;
//    (e) a redraw in the middle of the flights: no page error, no animation, class or copy left, and the page is the plain page.
// 2. flyWin: (f) the real loop with a round that is one flip and a win (Game.prototype.playRound replaced; the win is the engine's own Game.win), on real timers: when the
//    win event has drawn, the copy flies and no result page is there; the result page comes flight + 30 ms after the event, the flight is over by then and the copy is gone.
// 3. flyGames: (g) three rounds with Math.random seeded, the player's answers given by the computer's AI and every timer run at once (so every redraw lands in the middle
//    of the flights before it): the events and the waits they ask for, with flights and with prefers-reduced-motion, are the same list but for the wins; every wait is main's,
//    but for a card flipped that its seat must 偎 or 提, which waits for nothing and is followed by that 偎 or 提; every meld and drop event flew something,
//    and nothing flew under prefers-reduced-motion. FLY_MAIN=<dir of a checkout of main> plays the same rounds on main's page too and wants the same list (not in CI: it
//    needs that checkout; a card that must be 偎ed or 提ed waits 800 ms there).
const FLY_PHONES = [[320, 568], [375, 620], [430, 932]], FLY_T = { slow: 420, mid: 300, fast: 200, fastest: 100 }, FLY_LAND = 30;
const FLY_KINDS = ['chi', 'chi2', 'peng', 'wei', 'ti', 'tiup', 'pao', 'paoup', 'drop', 'win', 'winself'];
const FLY_COUNT = { chi: 3, chi2: 6, peng: 3, wei: 3, ti: 4, tiup: 1, pao: 4, paoup: 1, drop: 1, win: 1, winself: 1 };
const FLY_CARDS = { chi: [11, 13], chi2: [11, 12, 13, 14] };          // the hand cards a 吃 takes; every other meld takes 叁 (12)
const flyFrom = (kind, p, N) => (kind === 'chi' || kind === 'chi2' ? (p + N - 1) % N : kind === 'peng' || kind === 'pao' || kind === 'win' ? (p + 1) % N : kind === 'paoup' ? (p + 2) % N : p);
async function flyEvent({ p, kind, speed, quick, halfway, manual }) {
  const st = document.getElementById('stage'), k = U.k, pl = G.players[p], TILES = '.md .s, .mt .t, .ds .s, .ds2 .t';
  const R = (e) => { const r = e.getBoundingClientRect(), s = st.getBoundingClientRect(); return [(r.left - s.left) / k, (r.top - s.top) / k, r.width / k, r.height / k]; };
  const ctr = (e) => { const r = R(e); return [r[0] + r[2] / 2, r[1] + r[3] / 2]; };
  const key = (e) => R(e).map((v) => v.toFixed(1)).join() + ' ' + e.className.replace(/ ?fly/, '') + ' ' + e.textContent;
  const snap = () => st.innerHTML + '\n' + [...st.querySelectorAll('*')].map((e) => R(e).map((v) => v.toFixed(2)).join()).join(';');
  const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h + ':' + s.length; };
  const live = () => document.getAnimations().filter((a) => a.effect && a.effect.target && st.contains(a.effect.target));
  // the table before the event
  if (kind === 'chi' || kind === 'chi2') { pl.hand[11]++; pl.hand[13]++; if (kind === 'chi2') { pl.hand[12]++; pl.hand[13]++; pl.hand[14]++; } }
  else if (kind === 'peng' || kind === 'wei') pl.hand[12] = 2;
  else if (kind === 'ti' || kind === 'pao') pl.hand[12] = 3;
  else if (kind === 'tiup') { pl.hand[12] = 0; pl.melds.push({ kind: 'wei', t: 12, cards: [12, 12, 12], hu: 6 }); }
  else if (kind === 'paoup') { pl.hand[12] = 0; pl.melds.push({ kind: 'peng', t: 12, cards: [12, 12, 12], hu: 3 }); }
  // 手动理牌 (manual, the player's 吃 of 贰叁肆): a second 肆 alone at the left end of the fan, 贰肆 put together at the right end, everything else between them
  if (manual) { pl.hand[13]++; const rest = pl.hand.slice(); rest[11]--; rest[13] -= 2; U.auto = false; U.lay = [[13]].concat(stacksOf(rest), [[11, 13]]); }
  G.dealer = 0; U.speed = speed; U.fast = quick; render(); U.mc = G.players.map((x) => x.melds.length);          // the dealer is drawn by lot: the same one on every page, for the hash
  const cur0 = ctr(st.querySelector('.s.cur')), old = new Set([...st.querySelectorAll(TILES)].map(key));
  const fan = [...st.querySelectorAll('.fan [data-t]')].map((b) => [+b.dataset.t].concat(ctr(b)));
  const fanGK = [...st.querySelectorAll('.fan [data-t]')].map((b) => [+b.dataset.t].concat(ctr(b), +b.dataset.g, +b.dataset.k));
  const side = p === 0 ? 'me' : p === 1 ? 'right' : p === G.n - 1 ? 'left' : 'top';
  let home;
  if (p === 0) home = R(st.querySelector('.fan'));
  else if (U.phone) { const pill = [...st.querySelectorAll('.pill')].find((e) => e.querySelector('b').textContent === NAMES[p]); home = ctr(pill); }
  else home = [...st.querySelectorAll('.of')].map(ctr).sort(side === 'top' ? (a, b) => a[1] - b[1] : side === 'left' ? (a, b) => a[0] - b[0] : (a, b) => b[0] - a[0])[0];
  // the event, as engine.js makes it
  const push = (kd, cards, hu) => pl.melds.push({ kind: kd, t: kd === 'chi' ? -1 : 12, cards, hu });
  let type = 'meld', d = { p, kind: kind.replace('up', '').replace('2', ''), c: 12 };
  if (kind === 'chi' || kind === 'chi2') { pl.hand[11]--; pl.hand[13]--; push('chi', [11, 12, 13], 0); if (kind === 'chi2') { pl.hand[12]--; pl.hand[13]--; pl.hand[14]--; push('chi', [12, 13, 14], 0); } }
  else if (kind === 'peng') { pl.hand[12] = 0; push('peng', [12, 12, 12], 3); }
  else if (kind === 'wei') { pl.hand[12] = 0; push('wei', [12, 12, 12], 6); }
  else if (kind === 'ti') { pl.hand[12] = 0; push('ti', [12, 12, 12, 12], 12); }
  else if (kind === 'pao') { pl.hand[12] = 0; push('pao', [12, 12, 12, 12], 9); }
  else if (kind === 'tiup' || kind === 'paoup') { const m = pl.melds[pl.melds.length - 1]; m.kind = d.kind; m.cards.push(12); m.hu = 9; }
  else if (kind === 'drop') { pl.discards.push(12); type = 'drop'; d = { p, c: 12 }; }
  else { type = 'win'; d = { winner: p, h: { card: 12, hu: 15 } }; }
  G.cur = null;
  const delays = [], oST = window.setTimeout; window.setTimeout = (f, ms) => { delays.push(ms); return oST(f, ms); };
  window.__ev(type, d); window.setTimeout = oST;
  const all = live(), out = { delays, cur0, home, fan, fanGK, anims: [], flyNow: st.querySelectorAll('.fly').length, fwNow: st.querySelectorAll('.fw').length, msg: U.msg };
  for (const a of all) {
    const e = a.effect.target, t = a.effect.getTiming(), o = { dur: t.duration, fill: t.fill, fly: e.classList.contains('fly'), fw: e.classList.contains('fw'), ring: e.classList.contains('new'), tile: e.matches(TILES), text: e.textContent,
      props: [...new Set(a.effect.getKeyframes().flatMap((f) => Object.keys(f)))].filter((x) => !/^(offset|easing|composite|computedOffset)$/.test(x)).sort().join() };
    a.pause(); a.currentTime = 0; o.start = ctr(e);
    const r = e.getBoundingClientRect(), h = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); o.hit = !!h && (h === e || e.contains(h)); o.z = getComputedStyle(e).zIndex;
    if (halfway) { a.currentTime = o.dur / 2; a.play(); } else { a.currentTime = o.dur - 0.01; o.end = ctr(e); a.finish(); if (!o.fw) { o.rest = ctr(e); o.isNew = !old.has(key(e)); } else o.end = ctr(e); }
    out.anims.push(o);
  }
  if (halfway) { render(); out.left = [live().length, st.querySelectorAll('.fly').length, st.querySelectorAll('.fw').length]; }
  else {
    await new Promise((ok) => oST(ok, 40)); for (let i = 0; i < 40 && st.querySelector('.fly'); i++) await new Promise((ok) => oST(ok, 25));          // the finish events (WebKit: late) take the .fly class off
    out.left = [live().filter((a) => a.playState !== 'finished').length, st.querySelectorAll('.fly').length, 0];
    const fw = st.querySelector('.fw'); out.fwLast = !!fw && fw === st.lastElementChild && fw.getAttribute('aria-hidden') === 'true'; if (fw) fw.remove();
  }
  // a slice of the web fonts (by unicode-range) loads when its first character is drawn: the new line of the table can be the first, and a page measured before that slice
  // arrives is set in another font (CI, WebKit and Chromium: "seat 0 chi on fast", the first event of a page, hashes of the same length that differ). Wait for the fonts
  // before the snapshots; the redraw in the middle has already happened by now, so this does not move it. Reading a size lays the page out, which is what starts a
  // slice's load, so status says right away whether one is on its way; only then are frames waited for (waiting two frames on every flight made WebKit's run far longer)
  void st.offsetHeight;
  for (let i = 0; i < 20 && document.fonts.status !== 'loaded'; i++) { await document.fonts.ready; await new Promise((ok) => requestAnimationFrame(() => ok())); void st.offsetHeight; }
  out.newTiles = [...st.querySelectorAll(TILES)].filter((e) => !old.has(key(e))).length;
  if (U.phone && p) out.col = R([...st.querySelectorAll('.pill')].find((e) => e.querySelector('b').textContent === NAMES[p]).parentElement);
  const A = snap(); render(); const B = snap(); out.same = A === B; out.hash = hash(B);
  if (manual) { out.layAfter = JSON.stringify(U.lay); U.auto = true; U.lay = null; U.mv = null; U.gone = null; }
  return out;
}
async function flyStep(browser, w, h, isPhone, mode) {
  const tag = browser.browserType().name() + ' 飞牌 ' + (isPhone ? 'phone ' + w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : ' ' + mode);
  const N = MODE_N[mode], seats = Array.from({ length: N }, (_, i) => i), near = (a, b, tol) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= (tol || 1.5);
  const open = async (extra) => {
    const ctx = await browser.newContext(Object.assign(isPhone ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h }, deviceScaleFactor: 2 }, extra || {}));
    const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
    await pg.goto(URL); await pg.waitForTimeout(300);
    const press = (sel) => (isPhone ? pg.tap(sel) : pg.click(sel));
    if (mode !== 'qidong') await press('[data-mode=' + mode + ']');
    await pg.evaluate("window.__ev = io.event; io.event = () => new Promise(() => {})");
    await press('[data-act=start]');
    return { ctx, pg, run: async (p, kind, speed, quick, halfway, manual) => { await pg.evaluate(csSetup, { table: 'mid', p: flyFrom(kind, p, N), names: CARD_NAMES, ting: '' }); return pg.evaluate(flyEvent, { p, kind, speed, quick, halfway, manual }); } };
  };
  const fly = await open(), calm = await open({ reducedMotion: 'reduce' });
  let flights = 0;
  for (const [speed, quick] of [['fast', false], ['slow', false], ['mid', false], ['fast', true]]) for (const p of seats) for (const kind of FLY_KINDS) {
    const what = 'seat ' + p + ' ' + kind + ' on ' + (quick ? '最快' : speed), isWin = kind === 'win' || kind === 'winself';
    const T = FLY_T[quick ? 'fastest' : speed], base = (kind === 'drop' ? 450 : 800) * (quick ? 1 / 3 : SPD_MULT[speed]), wait = isWin ? T + FLY_LAND : base;
    const r = await fly.run(p, kind, speed, quick, false);
    const tiles = r.anims.filter((a) => a.tile), rows = r.anims.filter((a) => !a.tile && !a.fw), fws = r.anims.filter((a) => a.fw);
    // (a) what flies, from where, to where
    if (isWin) {
      if (fws.length !== 1 || r.anims.length !== 1 || r.fwNow !== 1 || !r.fwLast) { fail(tag, what + ': want one copy of the winning card, last in the stage and aria-hidden, and nothing else flying: ' + JSON.stringify([fws.length, r.anims.length, r.fwNow, r.fwLast])); continue; }
      const a = fws[0], hm = p === 0 ? [r.home[0] + r.home[2] / 2, r.home[1] + 110] : r.home;
      if (!near(a.start, r.cur0)) fail(tag, what + ': the copy starts at ' + a.start.map((v) => v.toFixed(1)) + ', the card on the table was at ' + r.cur0.map((v) => v.toFixed(1)));
      if (!near(a.end, hm) || Math.hypot(a.start[0] - hm[0], a.start[1] - hm[1]) < 40) fail(tag, what + ': the copy ends at ' + a.end.map((v) => v.toFixed(1)) + ', the winner\'s hand is at ' + hm.map((v) => v.toFixed(1)) + ' (it started at ' + a.start.map((v) => v.toFixed(1)) + ')');
      if (a.fill !== 'forwards' || a.props !== 'transform' || a.text !== '叁叁') fail(tag, what + ': the copy ' + JSON.stringify([a.fill, a.props, a.text]));
    } else {
      const up = kind.indexOf('up') > 0;          // a meld that grows: the tile that flies is the card from the table, which on the phone lies where the last tile lay before
      if (tiles.length !== FLY_COUNT[kind] || tiles.some((a) => !a.fly || (!up && !a.isNew)) || fws.length || rows.length !== (kind === 'drop' ? 1 : 0)) { fail(tag, what + ': want ' + FLY_COUNT[kind] + ' flying tiles, all of them new on the page: ' + JSON.stringify(r.anims.map((a) => [a.tile, a.fly, a.isNew, a.fw]))); continue; }
      if (r.flyNow !== tiles.length) fail(tag, what + ': ' + r.flyNow + ' elements have the class .fly, ' + tiles.length + ' fly');
      // (the phone moves whole columns when a seat's melds need another row, so there the new tiles cannot be counted by place: each must lie in its seat's column instead; a seat's discards are spread anew with every card, so of them the one that flies must be the ringed one)
      if (kind === 'drop' ? !tiles[0].ring : !isPhone && !up && r.newTiles !== tiles.length) fail(tag, what + ': the page has ' + r.newTiles + ' new tiles and ' + tiles.length + ' of them fly');
      if (r.col) for (const a of tiles) if (a.rest[0] < r.col[0] || a.rest[0] > r.col[0] + r.col[2] || a.rest[1] < r.col[1] || a.rest[1] > r.col[1] + r.col[3]) fail(tag, what + ': a flying tile rests at ' + a.rest.map((v) => v.toFixed(1)) + ', outside the column of its seat ' + JSON.stringify(r.col));
      if (up && tiles[0].text !== '叁') fail(tag, what + ': the tile that flies is ' + JSON.stringify(tiles[0].text) + ', want the card from the table');
      const fromTable = tiles.filter((a) => near(a.start, r.cur0)), rest = tiles.filter((a) => !near(a.start, r.cur0));
      if (fromTable.length !== 1) fail(tag, what + ': ' + fromTable.length + ' tiles start on the card on the table (' + r.cur0.map((v) => v.toFixed(1)) + '), want 1: ' + JSON.stringify(tiles.map((a) => a.start.map((v) => +v.toFixed(1)))));
      else if (kind !== 'wei' && kind !== 'ti' && kind !== 'tiup' && fromTable[0].text !== '叁') fail(tag, what + ': the tile from the table is ' + fromTable[0].text);
      if (p) { for (const a of rest) if (!near(a.start, r.home)) fail(tag, what + ': a tile starts at ' + a.start.map((v) => v.toFixed(1)) + ', the seat\'s hand is at ' + r.home.map((v) => v.toFixed(1))); }
      else {
        const cards = FLY_CARDS[kind] || [12], used = [];
        for (const a of rest) { const i = r.fan.findIndex((f, j) => used.indexOf(j) < 0 && cards.indexOf(f[0]) >= 0 && near(a.start, f.slice(1))); if (i < 0) fail(tag, what + ': a tile starts at ' + a.start.map((v) => v.toFixed(1)) + ', which is no hand card the meld takes (or one that another tile started on)'); used.push(i); }
      }
      for (const a of tiles) {
        if (!near(a.end, a.rest, 0.6)) fail(tag, what + ': a tile ends at ' + a.end.map((v) => v.toFixed(1)) + ' and rests at ' + a.rest.map((v) => v.toFixed(1)));
        if (near(a.start, a.rest, 20)) fail(tag, what + ': a tile starts ' + Math.hypot(a.start[0] - a.rest[0], a.start[1] - a.rest[1]).toFixed(1) + ' from where it rests: that is no flight');
        if (a.props !== 'opacity,transform' || (a.fill !== 'none' && a.fill !== 'auto')) fail(tag, what + ': a tile animates ' + a.props + ' with fill ' + a.fill);
      }
      for (const a of rows) if (a.props !== 'opacity') fail(tag, what + ': the row of discards animates ' + a.props);
    }
    // (c) how long, and the wait
    for (const a of r.anims) {
      if (a.dur !== T || !(a.dur > 0)) fail(tag, what + ': a flight of ' + a.dur + ' ms, want ' + T);
      if (a.dur > r.delays[0]) fail(tag, what + ': a flight of ' + a.dur + ' ms in a wait of ' + r.delays[0]);
      if ((a.fly || a.fw) && (a.hit || a.z !== '40')) fail(tag, what + ': a flying tile ' + (a.hit ? 'takes taps' : 'has z-index ' + a.z));
    }
    if (r.delays.length !== 1 || Math.abs(r.delays[0] - wait) > 1e-6) fail(tag, what + ': the event waits ' + r.delays + ' ms, want ' + wait);
    // (b) afterwards the page is the plain page
    if (r.left[0] || r.left[1]) fail(tag, what + ': after the flights ' + r.left[0] + ' animations still run and ' + r.left[1] + ' elements keep .fly');
    if (!r.same) fail(tag, what + ': after the flights the page is not the page a plain redraw gives');
    flights += r.anims.length;
    if (speed !== 'fast' || quick) continue;
    // (d) prefers-reduced-motion, and (b) again: the same page as there
    const c = await calm.run(p, kind, speed, quick, false);
    if (c.anims.length || c.flyNow || c.fwNow || c.left[1]) fail(tag, what + ', prefers-reduced-motion: ' + JSON.stringify([c.anims.length, c.flyNow, c.fwNow]) + ' animations, .fly, copies');
    if (c.delays.length !== 1 || Math.abs(c.delays[0] - (isWin ? 0 : base)) > 1e-6) fail(tag, what + ', prefers-reduced-motion: the event waits ' + c.delays + ' ms, want ' + (isWin ? 0 : base));
    if (!c.same) fail(tag, what + ', prefers-reduced-motion: the page of the event is not the page a plain redraw gives');
    if (c.hash !== r.hash || c.msg !== r.msg) fail(tag, what + ': the page after the flights (' + r.hash + ') is not the page without them (' + c.hash + ')');
    // (e) a redraw in the middle
    const m = await fly.run(p, kind, speed, quick, true);
    if (!m.anims.length) fail(tag, what + ': nothing flew before the redraw in the middle');
    if (m.left.some((n) => n) || !m.same || m.hash !== c.hash) fail(tag, what + ': a redraw in the middle of the flights leaves ' + JSON.stringify(m.left) + ' animations, .fly, copies; plain page ' + m.same + ', ' + m.hash + ' / ' + c.hash);
  }
  // 手动理牌: the player's own 吃 of 贰叁肆 with two 肆 in the hand, one alone at the left end of the fan and one put beside the 贰 at the right end. The 贰 and the 肆 beside it
  // are the cards that leave (laySync), so those two are where the tiles start, not the first 肆 of the fan; afterwards the lone 肆 is still the first stack
  { const r = await fly.run(0, 'chi', 'fast', false, false, true), tiles = r.anims.filter((a) => a.tile), rest = tiles.filter((a) => !near(a.start, r.cur0)), last = Math.max.apply(null, r.fanGK.map((f) => f[3]));
    const want = r.fanGK.filter((f) => f[3] === last), lone = r.fanGK.filter((f) => f[3] === 0);
    if (want.map((f) => f[0]).join() !== '11,13' || lone.map((f) => f[0]).join() !== '13') fail(tag, '手动理牌, own 吃: the fan was not set up as wanted: ' + JSON.stringify(r.fanGK.map((f) => [f[0], f[3], f[4]])));
    else if (tiles.length !== 3 || rest.length !== 2 || !want.every((f) => rest.some((a) => near(a.start, f.slice(1, 3)))) || rest.some((a) => near(a.start, lone[0].slice(1, 3), 20))) fail(tag, '手动理牌, own 吃 of 贰叁肆: the tiles start at ' + JSON.stringify(rest.map((a) => a.start.map((v) => +v.toFixed(1)))) + ', the 贰 and 肆 that leave were at ' + JSON.stringify(want.map((f) => f.slice(1, 3).map((v) => +v.toFixed(1)))) + ', the 肆 that stays at ' + JSON.stringify(lone[0].slice(1, 3).map((v) => +v.toFixed(1))));
    if (!r.layAfter || JSON.parse(r.layAfter)[0].join() !== '13' || JSON.parse(r.layAfter).some((g) => g.join() === '11,13') || !r.same || r.left[0] || r.left[1]) fail(tag, '手动理牌, own 吃: afterwards the layout is ' + r.layAfter + ' (want the lone 肆 first and the stack 贰肆 gone), plain page ' + r.same + ', left ' + JSON.stringify(r.left));
    flights += r.anims.length; }
  // the default page flies; ?anim=off (for tests only) does not
  const off = await (async () => { const o = await open(); await o.pg.goto(URL + '&anim=off'); await o.pg.waitForTimeout(200); const press = (sel) => (isPhone ? o.pg.tap(sel) : o.pg.click(sel)); if (mode !== 'qidong') await press('[data-mode=' + mode + ']'); await o.pg.evaluate("window.__ev = io.event; io.event = () => new Promise(() => {})"); await press('[data-act=start]'); const r = await o.run(1, 'peng', 'fast', false, false); await o.ctx.close(); return r; })();
  if (off.anims.length || off.flyNow) fail(tag, '?anim=off: ' + off.anims.length + ' animations');
  console.log(tag, 'flights checked: ' + flights + ' on ' + N + ' seats, ' + FLY_KINDS.length + ' kinds of event, 4 speeds');
  await fly.ctx.close(); await calm.ctx.close();
}
// (f) the result page comes after the flight: the real loop, real timers
const FLY_WIN_PATCH = () => {
  Game.prototype.playRound = async function () {
    const W = window.__win; this.round++;
    this.deck = Array.from({ length: 30 }, (_, i) => i % 20); this.cur = null; this.nDiscards = 0;
    for (const pl of this.players) { pl.hand = Array(20).fill(0); pl.melds = []; pl.discards = []; pl.noChi = new Set(); pl.noPeng = new Set(); pl.passedHu = 0; pl.dead = false; pl.mingpao = false; pl.played = 1; for (const t of [0, 1, 2, 4, 5, 6, 7]) pl.hand[t]++; }
    const pl = this.players[W.p]; pl.hand = Array(20).fill(0); [10, 11, 15, 15].forEach((t) => pl.hand[t]++); this.addMeld(W.p, 'pao', 13, [13, 13, 13, 13]);
    U.fast = true; await this.emit('deal', { dealer: this.dealer, shown: 0 });
    this.cur = { p: W.q, c: 12, src: 'flip' }; await this.emit('flip', { p: W.q, c: 12 });
    const h = checkHu(pl, 12, W.p === W.q ? 'self' : 'flip'); window.__t = { hu: h ? h.hu : null };
    U.fast = W.quick; U.speed = W.speed;
    return this.win(W.p, h, 'flip', W.q);
  };
  const ev = io.event, st = document.getElementById('stage');
  io.event = (type, d) => {
    if (type !== 'win') return ev(type, d);
    const T = window.__t; T.ev = performance.now(); const pr = ev(type, d), fw = st.querySelector('.fw'), a = fw ? fw.getAnimations()[0] : null;
    T.fw = !!fw; T.dur = a ? a.effect.getTiming().duration : 0; T.ovAtEvent = !!st.querySelector('.ov'); T.who = d.winner;
    new MutationObserver((_, mo) => { if (!st.querySelector('.ov')) return; mo.disconnect(); T.ov = performance.now() - T.ev; T.fwAtOv = !!st.querySelector('.fw'); T.flown = a ? a.currentTime : null; T.done = true; }).observe(st, { childList: true });
    return pr;
  };
};
async function flyWin(browser, w, h, isPhone, mode, calm) {
  const tag = browser.browserType().name() + ' 飞牌 胡 ' + (isPhone ? 'phone ' + w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : ' ' + mode) + (calm ? ' reduced motion' : '');
  const N = MODE_N[mode];
  const ctx = await browser.newContext(Object.assign(isPhone ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h } }, calm ? { reducedMotion: 'reduce' } : {}));
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(300);
  const press = (sel) => (isPhone ? pg.tap(sel) : pg.click(sel));
  if (mode !== 'qidong') await press('[data-mode=' + mode + ']');
  await pg.evaluate(FLY_WIN_PATCH);
  const rounds = []; for (let p = 0; p < N; p++) rounds.push({ p, q: (p + 1) % N, speed: 'fast', quick: p % 2 === 1 }); rounds.push({ p: 1, q: 1, speed: 'mid', quick: false });
  const gaps = [];
  for (let i = 0; i < (calm ? 2 : rounds.length); i++) {
    const W = rounds[i], what = 'seat ' + W.p + ' wins on seat ' + W.q + '\'s card, ' + (W.quick ? '最快' : W.speed), T = calm ? 0 : FLY_T[W.quick ? 'fastest' : W.speed];
    await pg.evaluate((W) => { window.__win = W; if (U.next) { const n = U.next; U.next = null; n(); } }, W);
    if (!i) await press('[data-act=start]');
    try { await pg.waitForFunction('window.__t && window.__t.done && window.__t.who === ' + W.p, null, { timeout: 8000 }); } catch (e) { fail(tag, what + ': no result page within 8 s: ' + JSON.stringify(await pg.evaluate('window.__t'))); break; }
    const t = await pg.evaluate("Object.assign({ page: !!document.querySelector('.ov [data-act=next]'), title: (document.querySelector('.ov h2') || {}).textContent }, window.__t)");
    if (t.hu == null || !t.page || t.title.indexOf('胡了') < 0) { fail(tag, what + ': the round did not end in a win: ' + JSON.stringify(t)); continue; }
    if (t.ovAtEvent) fail(tag, what + ': the result page is there when the win event has drawn');
    if (t.fw !== !calm || t.dur !== T) fail(tag, what + ': the copy of the winning card: ' + t.fw + ', its flight ' + t.dur + ' ms, want ' + !calm + ' and ' + T);
    if (calm ? t.ov > 150 : t.ov < T + FLY_LAND - 3 || t.ov > T + FLY_LAND + 300) fail(tag, what + ': the result page came ' + t.ov.toFixed(0) + ' ms after the win event, want ' + (calm ? 'at once' : 'the ' + T + ' ms of the flight and ' + FLY_LAND + ' more'));
    if (!calm && !(t.flown >= T - 1)) fail(tag, what + ': the result page came ' + t.flown + ' ms into a flight of ' + T);
    if (t.fwAtOv) fail(tag, what + ': the copy of the winning card is still on the page under the result page');
    gaps.push(t.ov.toFixed(0));
  }
  console.log(tag, 'result page after the win event (ms): ' + gaps.join(' '));
  await ctx.close();
}
// (g) whole rounds: the same events and the same waits as without the flights
const FLY_SEED = () => {
  let seed = 20261208; Math.random = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const real = window.setTimeout; window.__d = null; window.setTimeout = (f, ms, ...a) => { if (window.__d) window.__d.push(ms); return real(f, window.__instant ? 0 : ms, ...a); };
};
const FLY_AUTO = () => {
  io.askHu = () => Promise.resolve(true); io.askPeng = () => Promise.resolve(true); io.askPao = () => Promise.resolve(true);
  io.askChi = (p, c, plans) => Promise.resolve(AI.chi(G.players[p], c, plans)); io.askDiscard = (p, opts) => Promise.resolve(AI.discard(G.players[p], opts));
  const ev = io.event, st = document.getElementById('stage'); window.__log = [];
  io.event = (type, d) => { const hid = type === 'flip' && G.flipForced(d.p, d.c); window.__d = []; const pr = ev(type, d), w = window.__d; window.__d = null;
    // the deal: how far from the 牌墩 the farthest flying tile starts (stage px; each flight looked at where it starts, then put back)
    let far = null;
    if (type === 'deal') { const dk = st.querySelector('.dkp'), k = U.k, c = (e) => { const r = e.getBoundingClientRect(); return [(r.left + r.right) / 2, (r.top + r.bottom) / 2]; };
      if (dk) { const o = c(dk); far = 0; for (const e of st.querySelectorAll('.fly')) for (const a of e.getAnimations()) { const t = a.currentTime; a.currentTime = a.effect.getTiming().delay || 0; const q = c(e); far = Math.max(far, Math.hypot(q[0] - o[0], q[1] - o[1]) / k); a.currentTime = t; } } }
    window.__log.push([type, d.p != null ? d.p : d.winner != null ? d.winner : '', d.kind || '', d.c != null ? d.c : d.h && d.h.card != null ? d.h.card : '', w.join('/'), st.querySelectorAll('.fly, .fw').length, far, hid]); return pr; };
  window.__instant = true;
};
async function flyGame(browser, w, h, isPhone, mode, calm, url, tag) {
  const ctx = await browser.newContext(Object.assign(isPhone ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h } }, calm ? { reducedMotion: 'reduce' } : {}));
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.addInitScript(FLY_SEED); await pg.goto(url); await pg.waitForTimeout(300);
  const press = (sel) => (isPhone ? pg.tap(sel) : pg.click(sel));
  if (mode !== 'qidong') await press('[data-mode=' + mode + ']');
  await pg.evaluate(FLY_AUTO); await press('[data-act=start]');
  for (let r = 1; r <= 3; r++) {
    try { await pg.waitForFunction('G.round === ' + r + ' && !!U.result && !!document.querySelector(".ov [data-act=next]")', null, { timeout: 20000 }); } catch (e) { fail(tag, 'round ' + r + ' did not end: ' + JSON.stringify(await pg.evaluate('[G.round, U.pending && U.pending.type, window.__log.length]'))); break; }
    if (r < 3) await pg.evaluate('U.next()');
  }
  const log = await pg.evaluate('window.__log'); await ctx.close(); return log;
}
async function flyGames(browser, w, h, isPhone, mode) {
  const tag = browser.browserType().name() + ' 飞牌 整局 ' + (isPhone ? 'phone ' + w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : ' ' + mode);
  const A = await flyGame(browser, w, h, isPhone, mode, false, URL, tag), C = await flyGame(browser, w, h, isPhone, mode, true, URL, tag + ' reduced motion');
  const M = process.env.FLY_MAIN ? await flyGame(browser, w, h, isPhone, mode, false, 'file://' + path.resolve(process.env.FLY_MAIN, 'index.html') + '?speed=fast', tag + ' main') : null;
  const what = (e) => e.slice(0, 4).join(' '), n = { meld: 0, drop: 0, win: 0, discard: 0, flip: 0, deal: 0 };
  if (A.length < 30 || A.filter((e) => e[0] === 'deal').length !== 3) fail(tag, 'three rounds have ' + A.length + ' events and ' + A.filter((e) => e[0] === 'deal').length + ' deals');
  for (const [name, L] of [['prefers-reduced-motion', C]].concat(M ? [['main', M]] : [])) {
    if (L.length !== A.length) fail(tag, A.length + ' events with the flights, ' + L.length + ' on ' + name);
    for (let i = 0; i < Math.min(A.length, L.length); i++) {
      if (what(A[i]) !== what(L[i])) { fail(tag, 'event ' + i + ' is ' + what(A[i]) + ' with the flights and ' + what(L[i]) + ' on ' + name); break; }
      if (A[i][0] !== 'win' && A[i][4] !== L[i][4]) fail(tag, 'event ' + i + ' (' + what(A[i]) + ') waits ' + A[i][4] + ' with the flights and ' + L[i][4] + ' on ' + name);
      if (L[i][5]) fail(tag, 'event ' + i + ' (' + what(L[i]) + ') flew ' + L[i][5] + ' tiles on ' + name);
      if (L[i][0] === 'win' && L[i][4] !== '0') fail(tag, 'event ' + i + ': the win waits ' + L[i][4] + ' on ' + name);
    }
  }
  let hidden = 0;
  for (let i = 0; i < A.length; i++) {
    const e = A[i];
    // a card flipped that its seat must 偎 or 提 (G.flipForced) is not put on the table: no wait (and no redraw, so no flight of its own: test curside; the tiles counted
    // here can be the last event's, still in the air); the next event is that seat's 偎 or 提 of it (the card flies from the 牌墩 there, test curside) or a win
    if (e[7]) {
      hidden++;
      if (e[4] !== '') fail(tag, 'the event ' + what(e) + ' (a card its seat must 偎 or 提) waits ' + e[4] + ' ms, want nothing');
      const nx = A[i + 1];
      if (!nx || !(nx[0] === 'win' || (nx[0] === 'meld' && nx[1] === e[1] && (nx[2] === 'wei' || nx[2] === 'ti')))) fail(tag, 'the event ' + what(e) + ' (a card its seat must 偎 or 提) is followed by ' + (nx ? what(nx) : 'nothing') + ', want its 偎 or 提');
      continue;
    }
    const want = e[0] === 'drop' ? '450' : e[0] === 'huang' ? '0' : e[0] === 'win' ? (e[3] === '' ? '0' : String(FLY_T.fast + FLY_LAND)) : '800';
    if (e[4] !== want) fail(tag, 'the event ' + what(e) + ' waits ' + e[4] + ' ms, want ' + want);
    // the card played, the card flipped and the deal fly, too (a discard or a flip: the one card on the table; the deal: the player's hand and, on the desktop, the computers' backs)
    if (e[0] === 'meld' || e[0] === 'drop' || (e[0] === 'win' && e[3] !== '') || e[0] === 'discard' || e[0] === 'flip' || e[0] === 'deal') { n[e[0]]++; if (!e[5]) fail(tag, 'the event ' + what(e) + ' flew nothing'); }
    else if (e[5]) fail(tag, 'the event ' + what(e) + ' flew ' + e[5] + ' tiles');
    if ((e[0] === 'discard' || e[0] === 'flip') && e[5] !== 1) fail(tag, 'the event ' + what(e) + ' flew ' + e[5] + ' tiles, want the one card on the table');
    if (e[0] === 'deal' && e[5] < (mode === 'qidong' ? 14 : 20)) fail(tag, 'the deal flew ' + e[5] + ' tiles, fewer than a hand');
    if (e[0] === 'deal' && !(e[6] != null && e[6] <= 12)) fail(tag, 'a tile of the deal starts ' + e[6] + ' stage px from the 牌墩, want 12 at most (PR #43 review: the fan\'s transform-origin moved the start)');
  }
  if (!n.meld || !n.drop || !n.discard || !n.flip) fail(tag, 'the rounds have ' + JSON.stringify(n) + ': nothing to compare');
  console.log(tag, A.length + ' events in 3 rounds (' + n.meld + ' melds, ' + n.drop + ' drops, ' + n.win + ' wins on a card, ' + hidden + ' cards flipped straight into a 偎 or 提): same events and waits with the flights, with prefers-reduced-motion' + (M ? ' and on main' : ''));
}
async function flyChecks(browser) {
  const quick = !!process.env.FLY_QUICK;          // FLY_QUICK=1 ONLY=fly: one phone and the desktop on 祁东 only (to try a change; the full run is the gate)
  for (const mode of quick ? ['qidong'] : ['qidong', 'lengjiang']) {
    for (const [w, h] of quick ? [[375, 620]] : FLY_PHONES) await flyStep(browser, w, h, true, mode);
    await flyStep(browser, 1280, 800, false, mode);
    await flyWin(browser, 375, 620, true, mode, false); await flyWin(browser, 1280, 800, false, mode, false); await flyWin(browser, 375, 620, true, mode, true);
    await flyGames(browser, 375, 620, true, mode); await flyGames(browser, 1280, 800, false, mode);
  }
}

// ---- 起手补张 on the page (ONLY=lengjiang): the table says which card the player drew, and never which one a computer drew ----
// Real rounds from a stacked deck (test/kit.js stackedDeck; its numbers are worked out here and handed to the page's game), each stopped where the check looks at it. A round is
// { mode, dealer, hands (short ones are filled up), shown, last: the cards at the far end of the deck, the last one first (冷江 draws there), top: the next cards of the deck (祁东 draws there) }.
// With 汉字 and with 数字 faces, whose longest name is VIII; the message box, with the question under it, is whole on the stage and touches no card.
const BU_DP = '一一一一壹壹壹壹六七八陆柒捌三四五叁肆伍', BU_ROUNDS = [
  { what: '冷江, the player is the dealer and can win on the drawn card', mode: 'lengjiang', dealer: 0, hands: [BU_DP, '', ''], shown: '九', last: '九', until: 'hu', names: ['九'], hint: '可以胡，21 胡息' },
  { what: '冷江, the player is the dealer and cannot win', mode: 'lengjiang', dealer: 0, hands: [BU_DP, '', ''], shown: '九', last: '捌', until: 'discard', names: ['捌'], hint: '轮到你打牌' },
  { what: '冷江, three 提: two cards, each named', mode: 'lengjiang', dealer: 0, hands: ['一一一一壹壹壹壹九九九九三四五叁肆伍陆柒', '', ''], shown: '六', last: '捌拾', until: 'discard', names: ['捌', '拾'], hint: '轮到你打牌' },
  { what: '冷江, a computer is the dealer', mode: 'lengjiang', dealer: 1, hands: ['', BU_DP, ''], shown: '九', last: '玖', until: 'bu', names: [null] },
  { what: '祁东, the player is no dealer: the next card of the deck', mode: 'qidong', dealer: 1, hands: ['三三三三叁叁叁叁五六七伍陆柒', '', '', ''], shown: '玖', top: '捌', until: 'bu', names: ['捌'] }
];
function buDeal(r) {
  const kit = require('./kit.js'), n = ENGINE_MODES[r.mode].n, deal = ENGINE_MODES[r.mode].deal, left = Array(20).fill(4), hs = r.hands.map(kit.cards), shown = kit.cards(r.shown), top = kit.cards(r.top || ''), last = kit.cards(r.last || '');
  [].concat(...hs, shown, top, last).forEach((t) => { left[t]--; });
  // the other hands: no card three times, so nobody else has a 提 or a 坎
  hs.forEach((h) => { for (let t = 0; h.length < deal; t = (t + 7) % 20) if (left[t] && h.filter((x) => x === t).length < 2) { h.push(t); left[t]--; } });
  const order = []; for (let k = 0; k < deal; k++) for (let i = 0; i < n; i++) order.push(hs[i][k]);
  const mid = []; left.forEach((k, t) => { for (let j = 0; j < k; j++) mid.push(t); });
  const rng = kit.stackedDeck(order.concat(shown, top, mid, last.slice().reverse())); return Array.from({ length: 79 }, () => rng());
}
const BU_PLAY = ({ mode, dealer, rs, stop }) => {
  setSeats(MODES[mode].n); U.started = true; U.result = null; U.match = null; U.pending = null; U.chooser = false; U.sel = null; U.lizhi = null; U.msg = ''; U.fast = true;
  G = new Game(io, { mode }); G.dealer = dealer; G.rng = () => rs.shift(); window.__bu = [];
  const ev = window.__buEv = window.__buEv || io.event;
  io.event = async (type, d) => { await ev(type, d); if (type === 'buzhang') { window.__bu.push(U.msg.replace(/<[^>]*>/g, '')); if (stop) await new Promise(() => {}); } };
  G.playRound();
};
// (.tgp is the 听牌 box, which is announced too)
const BU_READ = () => { const st = document.getElementById('stage').getBoundingClientRect(), box = document.querySelector('#stage [aria-live=polite]:not(.tgp)'), b = box.getBoundingClientRect(), at = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && (e === box || box.contains(e)); };
  return { said: window.__bu, text: box.textContent, names: NAMES.slice(), whole: b.left >= st.left - 1 && b.right <= st.right + 1 && b.top >= st.top - 1 && b.bottom <= st.bottom + 1, cut: box.scrollWidth > box.clientWidth + 1 || box.scrollHeight > box.clientHeight + 1,
    free: [[b.left + 12, b.top + 4], [b.right - 12, b.top + 4], [b.left + 12, b.bottom - 4], [b.right - 12, b.bottom - 4]].every(([x, y]) => at(x, y)),
    on: [...document.querySelectorAll('#stage .s')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && Math.min(r.right, b.right) - Math.max(r.left, b.left) > 1 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 1; }).length }; };
async function buPages(browser, name, w, h, isPhone) {
  const tag = name + ' ' + (isPhone ? w + 'x' + h : 'desktop') + ' 补张', { FACE_LABELS } = require('../faces.js');
  const ctx = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  for (const face of ['zh', 'intl']) for (const r of BU_ROUNDS) {
    const what = r.what + (face === 'intl' ? ', 数字' : ''), pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, what + ': page error: ' + e.message));
    await pg.goto(URL + '&faces=' + face); await pg.waitForTimeout(200);
    await pg.evaluate(BU_PLAY, { mode: r.mode, dealer: r.dealer, rs: buDeal(r), stop: r.until === 'bu' });
    const came = await pg.waitForFunction((u) => (u === 'bu' ? window.__bu.length > 0 : !!U.pending && U.pending.type === u), r.until, { timeout: 8000 }).then(() => true, () => false);
    if (!came) { fail(tag, what + ': the round did not get to "' + r.until + '"'); await pg.close(); continue; }
    const v = await pg.evaluate(BU_READ), who = v.names[r.names[0] === null ? r.dealer : 0], nm = (c) => (face === 'intl' ? FACE_LABELS[CARD_NAMES.indexOf(c)] : c);
    const want = r.names.map((c) => who + '补张' + (c === null ? '' : '：' + nm(c)));
    if (JSON.stringify(v.said) !== JSON.stringify(want)) fail(tag, what + ': the table says ' + JSON.stringify(v.said) + ', want ' + JSON.stringify(want));
    if (v.text.indexOf(want[want.length - 1] + (r.hint || '')) !== 0) fail(tag, what + ': the message box reads ' + JSON.stringify(v.text) + ', want it to start with ' + JSON.stringify(want[want.length - 1] + (r.hint || '')));
    if (!v.whole || v.cut || !v.free || v.on) fail(tag, what + ': the message box is not whole and free on the stage: ' + JSON.stringify({ whole: v.whole, cut: v.cut, free: v.free, cardsTouched: v.on }));
    if (r.until !== 'bu' && face === 'intl') await pg.screenshot({ path: path.join(OUT, name + '-' + (isPhone ? w + 'x' + h : 'desktop') + '-buzhang-' + r.until + '-' + r.names.length + '.png') });
    await pg.close();
  }
  await ctx.close();
}
// ---- 一炮多响 (ONLY=multi): the question, the table's line and the result page of a discard that several seats win ----
// The positions are test/multihu.js's (the card is 三, the 醒 card 四; hands A 9 胡息, K 9 胡息 with 一点红 and two 四, B 15 胡息; 冷江 L 15 胡息, R 20 胡息 红胡 卡胡), played by the
// page's own engine through its own io: G.react(discarder, 三, 'discard'), so the computers answer as they do in a game and the person is asked on the page.
// Every number wanted below is written out by hand (the same sums as in test/multihu.js) and is also compared with the result object of the page's engine.
//  1. 祁东, the person discards, the three computers win: the page is headed 一炮多响, names the discarder and the card, has one table (本局 -60 / +9 / +36 / +15, sum 0, 下局庄 at
//     the first winner) and one block per winner, in seat order, each with its name, its hand (15 cards), its three lines (胡息 = 囤, 醒, 名堂, (囤 + 醒) × 番 = a share,
//     who pays 3 shares) and its gain.
//  2. 祁东, 满姐 discards, 阿祁 says 胡 first: the person is asked once, and the question says 阿祁 也胡这张（一炮多响）. 胡: three winners, the person second. 过: two
//     winners, the person gets nothing.
//  3. 冷江 with 一炮多响 switched on (it is off there by default), the dealer's first discard: 地胡 for both, a fixed 100 each (大炮, not doubled), the discarder loses
//     100 to each; both winners are over 100, so the match ends on this page: 结算 column and the 本盘结束 line with both names.
//  4. With 一炮多响 off the same position 1 is an ordinary result page of the first winner (no .mw block); so is 冷江's later discard as 冷江 is played: 老周, the
//     discarder's next seat, wins it alone.
// On every page: the panel keeps checkPanel's margins, nothing in it is wider than it, the button 下一局 is whole inside the panel and the stage, and every winner's block
// can be scrolled to and is then whole inside the scrolling part (.mrb); no "undefined" or "NaN".
const MH = (() => { const SN = '一二三四五六七八九十', BN = '壹贰叁肆伍陆柒捌玖拾', h = (str) => { const a = Array(20).fill(0); for (const ch of str) a[SN.indexOf(ch) >= 0 ? SN.indexOf(ch) : 10 + BN.indexOf(ch)]++; return a; };
  return { A: h('一二壹贰叁四五六七八九肆伍陆'), B: h('一二贰柒拾壹贰叁四五六伍陆柒'), K: h('一二捌捌捌四五六四五六叁肆伍'), X: h('一一八八九九十十壹壹玖玖拾拾'),
    L: h('一二壹贰叁贰柒拾四五六七八九肆伍陆伍陆柒'), R: h('一二贰柒拾贰柒拾二七十四五六'), X3: h('一一八八九九十十壹壹玖玖拾拾肆肆伍伍陆陆') }; })();
// sets the table and lets the page's engine play the discard; the promise of the result is kept in window.__mh
const MH_PLAY = ({ mode, hands, melds, from, opts, dealer, nDiscards, deck }) => {
  setSeats(MODES[mode].n); U.started = true; U.result = null; U.match = null; U.pending = null; U.chooser = false; U.sel = null; U.lizhi = null; U.msg = '';
  G = new Game(io, Object.assign({ mode, xingBonus: 1 }, opts)); G.round = 1; G.deck = Array(deck == null ? 20 : deck).fill(3); G.dealer = dealer == null ? from : dealer; G.nDiscards = nDiscards == null ? 9 : nDiscards;
  G.players.forEach((pl, i) => { pl.hand = hands[i].slice(); pl.melds = (melds && melds[i] || []).map((t) => ({ kind: 'peng', t, cards: [t, t, t], hu: 1 })); pl.discards = []; pl.noChi = new Set(); pl.noPeng = new Set(); pl.passedHu = 0; pl.dead = false; pl.mingpao = false; pl.played = 1; pl.score = 0; });
  G.cur = { p: from, c: 2, src: 'discard' }; render(); window.__mhMsg = null;
  const ev = io.event; io.event = async (type, d) => { await ev(type, d); if (type === 'win') window.__mhMsg = U.msg; };
  window.__mh = G.react(from, 2, 'discard').then((r) => { io.event = ev; U.result = r.win; U.match = G.matchOver() ? G.settleMatch() : null; render(); return JSON.parse(JSON.stringify(r.win || null)); });
};
const MH_READ = () => { const ov = document.querySelector('#stage .ov'), p = ov && ov.querySelector('.panel'); if (!p) return null;
  const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }, st = document.getElementById('stage'), sb = p.querySelector('.mrb'), btn = p.querySelector('[data-act=next]');
  const inside = (a, b) => a.l >= b.l - 1 && a.r <= b.r + 1 && a.t >= b.t - 1 && a.b <= b.b + 1;
  const blocks = [...p.querySelectorAll('.mw')].map((e) => { if (sb) sb.scrollTop = 0; e.scrollIntoView({ block: 'nearest' }); const q = e.querySelector('.qd');
    return { w: +e.dataset.w, unit: +e.dataset.unit, gain: +e.dataset.gain, loss: +e.dataset.loss, head: e.querySelector('.mwh').textContent, cards: e.querySelectorAll('.row .s').length, qd: q ? [+q.dataset.hu, +q.dataset.tun, +q.dataset.xing, +q.dataset.fan, +q.dataset.unit] : null,
      lines: q ? [...q.children].map((x) => x.textContent) : [...e.querySelectorAll(':scope > div:last-child > div')].slice(1).map((x) => x.textContent), text: e.textContent,
      whole: sb ? box(e).t >= box(sb).t - 1 && box(e).b <= box(sb).b + 1 : false, tall: sb ? box(e).b - box(e).t > box(sb).b - box(sb).t : false, wide: e.scrollWidth > e.clientWidth + 1 || box(e).r > box(p).r + 1 }; });
  if (sb) sb.scrollTop = 0;
  return { h2: (p.querySelector('h2') || {}).textContent, sub: (p.querySelector('h2 + .mut') || {}).textContent, blocks, all: p.textContent, names: NAMES.slice(),
    rows: [...p.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((td) => td.textContent)), scrolls: sb ? sb.scrollHeight - sb.clientHeight : 0, sbWide: sb ? sb.scrollWidth > sb.clientWidth + 1 : false,
    btn: btn ? { text: btn.textContent, inPanel: inside(box(btn), box(p)), inStage: inside(box(btn), box(st)), hit: (() => { const b = box(btn), e = document.elementFromPoint((b.l + b.r) / 2, (b.t + b.b) / 2); return e === btn; })() } : null, scores: G.players.map((x) => x.score), dealer: G.dealer }; };
async function multiPages(browser, name, w, h, isPhone) {
  const tag = name + ' ' + (isPhone ? w + 'x' + h : 'desktop') + ' 一炮多响';
  const ctx = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(300);
  const J = JSON.stringify; let pages = 0;
  // the page against the numbers written out here (want) and against the page's engine (r)
  const page = async (what, r, want) => {
    const v = await pg.evaluate(MH_READ); pages++;
    if (!v) return fail(tag, what + ': no result page');
    if (!r || !r.winners) return fail(tag, what + ': the engine\'s result has no winners: ' + J(r));
    if (v.h2 !== '一炮多响' || v.sub !== want.sub) fail(tag, what + ': the page is headed "' + v.h2 + '" / "' + v.sub + '", want "一炮多响" / "' + want.sub + '"');
    if (J(v.blocks.map((b) => b.w)) !== J(want.who) || J(r.winners.map((x) => x.winner)) !== J(want.who)) fail(tag, what + ': the page has blocks for seats ' + J(v.blocks.map((b) => b.w)) + ', the engine says ' + J(r.winners.map((x) => x.winner)) + ', want ' + J(want.who));
    v.blocks.forEach((b, k) => {
      const x = r.winners[k], wn = want.parts[k], nm = v.names[b.w]; if (!x || !wn) return;
      if (b.head.indexOf(nm + ' 胡了') !== 0 || b.head.indexOf('+' + wn.gain + ' ' + want.word) < 0 || (b.head.indexOf('下局庄') >= 0) !== (k === 0)) fail(tag, what + ': the block of ' + nm + ' is headed "' + b.head + '", want "' + nm + ' 胡了' + (k ? '' : ' 下局庄') + ' +' + wn.gain + ' ' + want.word + '"');
      if (b.unit !== wn.unit || b.gain !== wn.gain || b.loss !== wn.loss || x.unit !== wn.unit || x.pays[x.winner] !== wn.gain || -x.pays[r.from] !== wn.loss) fail(tag, what + ': ' + nm + ': the page has [share, gain, the discarder\'s loss] ' + J([b.unit, b.gain, b.loss]) + ', the engine ' + J([x.unit, x.pays[x.winner], -x.pays[r.from]]) + ', want ' + J([wn.unit, wn.gain, wn.loss]));
      if (b.cards !== wn.cards) fail(tag, what + ': ' + nm + ': the block shows ' + b.cards + ' cards, want ' + wn.cards);
      if (wn.qd && (J(b.qd) !== J(wn.qd) || J([x.qd.hu, x.qd.tun, x.qd.xingTun, x.qd.fan, x.qd.unit]) !== J(wn.qd))) fail(tag, what + ': ' + nm + ': [胡息, 囤, 醒, 番, 一份] on the page ' + J(b.qd) + ', the engine ' + J([x.qd.hu, x.qd.tun, x.qd.xingTun, x.qd.fan, x.qd.unit]) + ', want ' + J(wn.qd));
      if (J(b.lines) !== J(wn.lines)) fail(tag, what + ': ' + nm + ': the lines read ' + J(b.lines) + ', want ' + J(wn.lines));
      if (!b.whole && !b.tall) fail(tag, what + ': the block of ' + nm + ' cannot be scrolled whole into view');
      if (b.wide) fail(tag, what + ': the block of ' + nm + ' is wider than the panel');
    });
    if (J(v.rows) !== J(want.rows)) fail(tag, what + ': the table reads ' + J(v.rows) + ', want ' + J(want.rows));
    if (J(r.pays) !== J(want.pays) || J(v.scores) !== J(want.pays) || r.pays.reduce((a, b) => a + b, 0) !== want.sum) fail(tag, what + ': the engine\'s changes ' + J(r.pays) + ' and scores ' + J(v.scores) + ', want ' + J(want.pays) + ' (sum ' + want.sum + ')');
    if (v.dealer !== want.who[0]) fail(tag, what + ': the next dealer is seat ' + v.dealer + ', want ' + want.who[0]);
    if (!v.btn || !v.btn.inPanel || !v.btn.inStage || !v.btn.hit || v.btn.text !== want.next) fail(tag, what + ': the button ' + want.next + ' is not whole in the panel and the stage, or something lies over it: ' + J(v.btn));
    if (v.sbWide) fail(tag, what + ': the scrolling part is wider than the panel (it would scroll sideways)');
    if (/undefined|NaN/.test(v.all)) fail(tag, what + ': the page says undefined or NaN');
    for (const t of want.has || []) if (v.all.indexOf(t) < 0) fail(tag, what + ': the page does not say "' + t + '"');
    await checkPanel(pg, tag, what);
    await pg.screenshot({ path: path.join(OUT, name + '-' + (isPhone ? w + 'x' + h : 'desktop') + '-multihu-' + pages + '.png') });
    return v;
  };
  const qdA = (who) => ({ unit: 3, gain: 9, loss: 9, cards: 15, qd: [9, 2, 1, 1, 3], lines: ['合计 9 胡息 = 2 囤　翻醒 四，中 1 张 +1 囤', '名堂 没有，算 1 番', '(2 + 1) × 1 番 = 3　' + who + ' 付 9 分（3 × 3）'] });
  const qdK = (who) => ({ unit: 12, gain: 36, loss: 36, cards: 15, qd: [9, 2, 2, 3, 12], lines: ['合计 9 胡息 = 2 囤　翻醒 四，中 2 张 +2 囤', '名堂 一点红 3 番', '(2 + 2) × 3 番 = 12　' + who + ' 付 36 分（12 × 3）'] });
  const qdB = (who) => ({ unit: 5, gain: 15, loss: 15, cards: 15, qd: [15, 4, 1, 1, 5], lines: ['合计 15 胡息 = 4 囤　翻醒 四，中 1 张 +1 囤', '名堂 没有，算 1 番', '(4 + 1) × 1 番 = 5　' + who + ' 付 15 分（5 × 3）'] });
  // 1. the person discards, the three computers win
  await pg.evaluate(MH_PLAY, { mode: 'qidong', hands: [MH.X, MH.A, MH.K, MH.B], from: 0 });
  let r = await pg.evaluate('window.__mh');
  const msg = await pg.evaluate('window.__mhMsg');
  if (msg !== '老周、满姐、阿祁 <b class="gold">胡</b> 三') fail(tag, '祁东 three winners: the table\'s line at the win reads "' + msg + '"');
  await page('祁东, three computers win the person\'s discard', r, { sub: '你 打出 三，三家同胡', who: [1, 2, 3], word: '分', parts: [qdA('你'), qdK('你'), qdB('你')], pays: [-60, 9, 36, 15], sum: 0, next: '下一局',
    rows: [['你', '-60', '-60'], ['老周 下局庄', '+9', '9'], ['满姐', '+36', '36'], ['阿祁', '+15', '15']] });
  // 2. 满姐 discards; 阿祁 (A) says 胡, then the person (B) is asked, then 老周 (K)
  for (const yes of [true, false]) {
    const what = '祁东, 满姐 discards, 阿祁 and 老周 win, the person says ' + (yes ? '胡' : '过');
    await pg.evaluate(MH_PLAY, { mode: 'qidong', hands: [MH.B, MH.K, MH.X, MH.A], from: 2 });
    const asked = await pg.waitForFunction("U.pending && U.pending.type === 'hu'", null, { timeout: 8000 }).then(() => true, () => false);
    if (!asked) { fail(tag, what + ': the person was not asked'); continue; }
    const q = await pg.evaluate(() => { const n = document.querySelector('#stage .mhn'), st = document.getElementById('stage').getBoundingClientRect(), r = n && n.getBoundingClientRect(), box = n && n.parentElement;
      return { note: n && n.textContent, also: U.pending.also, text: document.getElementById('stage').textContent, hu: !!document.querySelector('[data-act="hu"]:not([disabled])'), pass: !!document.querySelector('[data-act="pass"]:not([disabled])'),
        inside: !!r && r.left >= st.left - 1 && r.right <= st.right + 1 && r.top >= st.top - 1 && r.bottom <= st.bottom + 1 && r.width > 0, cut: !!box && (box.scrollWidth > box.clientWidth + 1 || box.scrollHeight > box.clientHeight + 1) }; });
    if (q.note !== '阿祁 也胡这张（一炮多响）' || J(q.also) !== '[3]' || q.text.indexOf('可以胡，15 胡息') < 0 || !q.hu || !q.pass) fail(tag, what + ': the question does not read 可以胡，15 胡息 / 阿祁 也胡这张（一炮多响） with 胡 and 过 to press: ' + J({ note: q.note, also: q.also, hu: q.hu, pass: q.pass }));
    if (!q.inside || q.cut) fail(tag, what + ': the line 阿祁 也胡这张 is outside the stage or cut off: ' + J({ inside: q.inside, cut: q.cut }));
    await pg.evaluate((a) => document.querySelector('[data-act="' + a + '"]').click(), yes ? 'hu' : 'pass');
    r = await pg.evaluate('window.__mh');
    if (await pg.evaluate('!!U.pending')) fail(tag, what + ': the person is asked a second time');
    if (yes) await page(what, r, { sub: '满姐 打出 三，三家同胡', who: [3, 0, 1], word: '分', parts: [qdA('满姐'), qdB('满姐'), qdK('满姐')], pays: [15, 36, -60, 9], sum: 0, next: '下一局',
      rows: [['你', '+15', '15'], ['老周', '+36', '36'], ['满姐', '-60', '-60'], ['阿祁 下局庄', '+9', '9']] });
    else await page(what, r, { sub: '满姐 打出 三，两家同胡', who: [3, 1], word: '分', parts: [qdA('满姐'), qdK('满姐')], pays: [0, 36, -45, 9], sum: 0, next: '下一局',
      rows: [['你', '0', '0'], ['老周', '+36', '36'], ['满姐', '-45', '-45'], ['阿祁 下局庄', '+9', '9']] });
  }
  // 4. switched off: the ordinary page of the first winner
  await pg.evaluate(MH_PLAY, { mode: 'qidong', hands: [MH.X, MH.A, MH.K, MH.B], from: 0, opts: { multiHu: false } });
  r = await pg.evaluate('window.__mh');
  { const v = await pg.evaluate(() => ({ mw: document.querySelectorAll('#stage .mw, #stage .mr').length, h2: document.querySelector('#stage .ov h2').textContent, rows: [...document.querySelectorAll('#stage .ov tbody tr')].map((tr) => tr.children[1].textContent) }));
    if (r.winners || v.mw || v.h2 !== '老周 胡了' || J(v.rows) !== J(['-9', '+9', '0', '0'])) fail(tag, '祁东 with 一炮多响 off: want the ordinary page of 老周 alone (-9 / +9 / 0 / 0), got ' + J({ winners: !!r.winners, v })); await checkPanel(pg, tag, '祁东 with 一炮多响 off'); pages++; }
  // 3. 冷江 with 一炮多响 on: the dealer's first discard, 地胡 (大炮) for both, 100 each, the match ends
  await pg.evaluate(MH_PLAY, { mode: 'lengjiang', hands: [MH.X3, MH.L, MH.R], melds: { 2: [3, 4] }, from: 0, dealer: 0, nDiscards: 1, opts: { multiHu: true } });
  r = await pg.evaluate('window.__mh');
  await page('冷江, both computers win the dealer\'s first discard', r, { sub: '你 打出 三，两家同胡', who: [1, 2], word: '胡', next: '下一盘', pays: [-200, 100, 100], sum: 0,
    parts: [{ unit: 100, gain: 100, loss: 100, cards: 21, lines: ['合计 15 胡息　名堂 地胡 大炮　本局 100 胡', '你 放炮，扣 100 胡息'] }, { unit: 100, gain: 100, loss: 100, cards: 21, lines: ['合计 20 胡息　名堂 地胡 大炮 红胡 ×2 卡胡 ×2　本局 100 胡', '你 放炮，扣 100 胡息'] }],
    rows: [['你', '-200', '-200', '-600差 0'], ['老周 下局庄', '+100', '100', '+300差 300'], ['阿祁', '+100', '100', '+300差 300']], has: ['本盘结束', '老周、阿祁 满 100 胡'] });
  // ... and not the first discard: 15 and 80, nobody at 100, the match goes on
  await pg.evaluate(MH_PLAY, { mode: 'lengjiang', hands: [MH.X3, MH.L, MH.R], melds: { 2: [3, 4] }, from: 0, opts: { multiHu: true } });
  r = await pg.evaluate('window.__mh');
  await page('冷江, both computers win a later discard', r, { sub: '你 打出 三，两家同胡', who: [1, 2], word: '胡', next: '下一局', pays: [-95, 15, 80], sum: 0,
    parts: [{ unit: 15, gain: 15, loss: 15, cards: 21, lines: ['合计 15 胡息　本局 15 胡', '你 放炮，扣 15 胡息'] }, { unit: 80, gain: 80, loss: 80, cards: 21, lines: ['合计 20 胡息　名堂 红胡 ×2 卡胡 ×2　本局 80 胡', '你 放炮，扣 80 胡息'] }],
    rows: [['你', '-95', '-95'], ['老周 下局庄', '+15', '15'], ['阿祁', '+80', '80']] });
  // 4. (冷江) the same discard as 冷江 is played, 一炮多响 off: 老周 (the next seat) wins alone, 阿祁 is not asked: the ordinary page
  await pg.evaluate(MH_PLAY, { mode: 'lengjiang', hands: [MH.X3, MH.L, MH.R], melds: { 2: [3, 4] }, from: 0 });
  r = await pg.evaluate('window.__mh');
  { const v = await pg.evaluate(() => ({ mw: document.querySelectorAll('#stage .mw, #stage .mr').length, h2: document.querySelector('#stage .ov h2').textContent, rows: [...document.querySelectorAll('#stage .ov tbody tr')].map((tr) => tr.children[1].textContent) }));
    if (r.winners || v.mw || v.h2 !== '老周 胡了' || J(v.rows) !== J(['-15', '+15', '0'])) fail(tag, '冷江 as it is played (一炮多响 off): want the ordinary page of 老周 alone (-15 / +15 / 0), got ' + J({ winners: !!r.winners, v })); await checkPanel(pg, tag, '冷江 with 一炮多响 off'); pages++; }
  // ---- 放炮不胡罚 (冷江, provisional): what a no to a discard costs is said under the 胡 question before the answer; the fine shows at once and on the result page ----
  // 老周 discards 三; the person holds L (15 胡息) and is asked. want: the line under the question, what the engine says a no costs, the person's score after 过.
  const pfAsk = async (what, play, want) => {
    await pg.evaluate(MH_PLAY, play);
    const asked = await pg.waitForFunction("U.pending && U.pending.type === 'hu'", null, { timeout: 8000 }).then(() => true, () => false);
    if (!asked) { fail(tag, what + ': the person was not asked'); return null; }
    const q = await pg.evaluate(() => { const n = document.querySelector('#stage .pfn'), st = document.getElementById('stage').getBoundingClientRect(), r = n && n.getBoundingClientRect(), box = n && n.parentElement;
      return { note: n ? n.textContent : null, fine: n ? n.dataset.fine : null, cost: G.passFine(), text: document.getElementById('stage').textContent, hu: !!document.querySelector('[data-act="hu"]:not([disabled])'), pass: !!document.querySelector('[data-act="pass"]:not([disabled])'),
        inside: !!r && r.left >= st.left - 1 && r.right <= st.right + 1 && r.top >= st.top - 1 && r.bottom <= st.bottom + 1 && r.width > 0, cut: !!box && (box.scrollWidth > box.clientWidth + 1 || box.scrollHeight > box.clientHeight + 1) }; });
    if (q.note !== want.note || q.cost !== want.cost || !q.hu || !q.pass) fail(tag, what + ': under the question the page says ' + J(q.note) + ' (the engine: a no costs ' + q.cost + '), want ' + J(want.note) + ' (' + want.cost + '), with 胡 and 过 to press');
    if (want.note && (!q.inside || q.cut)) fail(tag, what + ': the line "' + want.note + '" is outside the stage or cut off: ' + J({ inside: q.inside, cut: q.cut }));
    if (want.note) await pg.screenshot({ path: path.join(OUT, name + '-' + (isPhone ? w + 'x' + h : 'desktop') + '-rl30-' + (want.cost ? 'fine' : 'dipai') + '.png') });
    // the table's line while the fine is shown (the event's own redraw), caught as the engine sends it
    await pg.evaluate(() => { window.__pf = null; const ev = io.event; io.event = async (type, d) => { const pr = ev(type, d); if (type === 'penalty') window.__pf = { msg: U.msg, score: G.players[0].score, shown: document.getElementById('stage').textContent.indexOf('罚 30 胡') >= 0 }; await pr; io.event = ev; }; });
    await pg.evaluate(() => document.querySelector('[data-act="pass"]').click());
    const r2 = await pg.evaluate('window.__mh');
    const a = await pg.evaluate(() => ({ pf: window.__pf, scores: G.players.map((x) => x.score), fines: G.fines.slice(), rows: [...document.querySelectorAll('#stage .ov tbody tr')].map((tr) => [...tr.children].map((td) => td.textContent)), pfl: (document.querySelector('#stage .ov .pfl') || {}).textContent || null, all: (document.querySelector('#stage .ov') || {}).textContent || '' }));
    if (J(a.scores) !== J(want.scores) || J(a.fines) !== J(want.fines)) fail(tag, what + ': after 过 the scores are ' + J(a.scores) + ' and the fines ' + J(a.fines) + ', want ' + J(want.scores) + ' and ' + J(want.fines));
    if (want.cost ? !a.pf || a.pf.msg !== '你不胡 <b>三</b>，<b class="gold">罚 30 胡</b>' || a.pf.score !== -30 || !a.pf.shown : !!a.pf) fail(tag, what + ': the table\'s line about the fine: ' + J(a.pf) + (want.cost ? ', want 你不胡 三，罚 30 胡 with the score at -30' : ', want none'));
    if (want.rows && (J(a.rows) !== J(want.rows) || a.pfl !== want.pfl || /undefined|NaN/.test(a.all))) fail(tag, what + ': the result page reads ' + J(a.rows) + ' / ' + J(a.pfl) + ', want ' + J(want.rows) + ' / ' + J(want.pfl));
    if (want.rows) { await checkPanel(pg, tag, what); pages++; await pg.screenshot({ path: path.join(OUT, name + '-' + (isPhone ? w + 'x' + h : 'desktop') + '-rl30-result.png') }); }
    return r2;
  };
  // a no costs 30: said beforehand, taken at once, and nobody else wins, so the card falls and there is no result page
  await pfAsk('冷江, 老周 discards, the person can win and passes', { mode: 'lengjiang', hands: [MH.L, MH.X3, MH.X3], from: 1 }, { note: '不胡罚 30 胡', cost: 30, scores: [-30, 0, 0], fines: [30, 0, 0] });
  // 阿祁 discards; the person (the next seat) is asked first and passes, then 老周 (R, 80 胡) wins the card: the result page counts the fine in 本局 and names it under the table
  await pfAsk('冷江, 阿祁 discards, the person passes, 老周 wins', { mode: 'lengjiang', hands: [MH.L, MH.R, MH.X3], melds: { 1: [3, 4] }, from: 2 }, { note: '不胡罚 30 胡', cost: 30, scores: [-30, 80, -80], fines: [30, 0, 0],
    rows: [['你', '-30', '-30'], ['老周 下局庄', '+80', '80'], ['阿祁', '-80', '-80']], pfl: '你 能胡不胡，罚 30 胡' });
  // 底牌: one card left in the deck, a no is free, and the page says so
  await pfAsk('冷江, one card left, 老周 discards, the person passes', { mode: 'lengjiang', hands: [MH.L, MH.X3, MH.X3], from: 1, deck: 1 }, { note: '底牌，不胡不罚', cost: 0, scores: [0, 0, 0], fines: [0, 0, 0] });
  // 放炮必胡 on: at the 底牌 the person is asked all the same
  await pfAsk('冷江 with 放炮必胡, one card left, 老周 discards, the person passes', { mode: 'lengjiang', hands: [MH.L, MH.X3, MH.X3], from: 1, deck: 1, opts: { mustHuDiscard: true } }, { note: '底牌，不胡不罚', cost: 0, scores: [0, 0, 0], fines: [0, 0, 0] });
  // 祁东: nothing is said and nothing is taken
  await pfAsk('祁东, 老周 discards, the person can win and passes', { mode: 'qidong', hands: [MH.B, MH.X, MH.X, MH.X], from: 1 }, { note: null, cost: 0, scores: [0, 0, 0, 0], fines: [0, 0, 0, 0] });
  // 黄牌: the dealer's 10 on the result page and in the table's line
  { await pg.evaluate(() => { setSeats(3); U.started = true; U.result = null; U.match = null; U.pending = null; G = new Game(io, { mode: 'lengjiang' }); G.round = 1; G.dealer = 1; G.players.forEach((pl) => { pl.hand = Array(20).fill(0); pl.melds = []; pl.discards = []; pl.score = 0; }); G.deck = []; return G.huang().then((r) => { U.result = r; render(); }); });
    const v = await pg.evaluate(() => ({ msg: U.msg, h2: document.querySelector('#stage .ov h2').textContent, p: document.querySelector('#stage .ov h2 + p').textContent, rows: [...document.querySelectorAll('#stage .ov tbody tr')].map((tr) => [...tr.children].map((td) => td.textContent)), scores: G.players.map((x) => x.score) }));
    if (v.h2 !== '黄牌' || v.p !== '牌墩摸完没有人胡，庄家（老周）扣 10 胡息，庄家不变。' || v.msg !== '牌墩摸完，黄牌，庄家老周扣 10 胡' || J(v.rows) !== J([['你', '0', '0'], ['老周', '-10', '-10'], ['阿祁', '0', '0']]) || J(v.scores) !== '[0,-10,0]') fail(tag, '冷江 黄牌: the page reads ' + J(v) + ', want 庄家（老周）扣 10 胡息 and -10 in his row');
    await checkPanel(pg, tag, '冷江 黄牌'); pages++; }
  console.log(tag, J({ pages }));
  await ctx.close();
}

// ---- the focus ring on the start page ----
// The start page scrolls inside the panel (.spb) on a small phone, and a scroll box cuts off what is outside it. Tab brings a button into view, but only just: without
// scroll-padding on .spb the ring (3 px outline, 2 px off the button: 5 stage px) of a button at the edge was cut. Tab goes forward through every button of the page and
// Shift+Tab back again, on both rule sets, with the switches as they start and with 放炮必胡 on the page; at every stop inside .spb the whole ring must lie inside .spb.
const RING_AT = `(()=>{const a=document.activeElement,sb=document.querySelector('#stage .spb');if(!a||a===document.body||!document.getElementById('stage').contains(a))return null;
const r=a.getBoundingClientRect(),s=sb.getBoundingClientRect(),g=5*U.k,cs=getComputedStyle(a);
return {who:a.dataset.act||a.dataset.mode||a.className,inside:sb.contains(a),ringed:a.matches(':focus-visible')&&cs.outlineStyle!=='none',cut:{top:s.top-(r.top-g),bottom:(r.bottom+g)-s.bottom,left:s.left-(r.left-g),right:(r.right+g)-s.right},scrolls:sb.scrollHeight-sb.clientHeight}})()`;
async function tabRings(browser, name, w, h, isPhone) {
  const tag = name + ' ' + (isPhone ? w + 'x' + h : 'desktop') + ' start page focus rings';
  const ctx = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(400);
  let stops = 0, cut = 0, scrolls = 0;
  for (const mode of ['qidong', 'lengjiang']) for (const must of [false, true]) {
    await pg.evaluate("U.pick='" + mode + "';Object.assign(U,swOf(U.pick));U.must=" + must + ";if(document.activeElement)document.activeElement.blur();render();document.querySelector('#stage .spb').scrollTop=0");
    const want = await pg.evaluate("document.querySelectorAll('#stage button').length");
    for (const key of ['Tab', 'Shift+Tab']) {
      const seen = [];
      for (let i = 0; i < want + 4; i++) {
        await pg.keyboard.press(key);
        const at = await pg.evaluate(RING_AT); if (!at) break;          // the focus left the page: the walk is over
        if (seen.indexOf(at.who) >= 0) break;
        seen.push(at.who); stops++; scrolls = Math.max(scrolls, Math.round(at.scrolls));
        const where = mode + (must ? ' 放炮必胡 on' : '') + ', ' + key + ' to ' + at.who;
        if (!at.ringed) fail(tag, where + ': the button shows no focus ring');
        if (!at.inside) continue;
        const worst = Math.max(at.cut.top, at.cut.bottom, at.cut.left, at.cut.right);
        if (worst > 0.5) { cut++; fail(tag, where + ': the focus ring is cut off by the scrolling part (px past its edge: ' + JSON.stringify(at.cut) + ')'); }
      }
      if (seen.length !== want) fail(tag, mode + (must ? ' 放炮必胡 on' : '') + ': ' + key + ' stopped at ' + seen.length + ' buttons (' + seen.join(', ') + '), the page has ' + want);
    }
  }
  console.log(tag, JSON.stringify({ stops, cut, scrolls }));
  await ctx.close();
}

// ---- 自动理牌 and 手动理牌 (ONLY=arrange) ------------------------------------------------------------------------------
// 自动理牌 is a switch (start page, and the 理牌 chip of the table's top bar), on by default and kept in localStorage. On: the hand is laid out by stacksOf, as before. Off: the player
// moves the cards between the stacks; ui.js keeps the layout (U.lay) with the pure functions of stacks.js (layMove, layStep, laySync, stackMeld), which test/stacks.js checks by hand.
// Here, on four phones and the desktop, 祁东 (14 and 15 cards) and 冷江 (20 and 21):
//  - a new player's page has the switch on: no button, note or mark of 手动理牌 is on the table, and the fan is the buttons of stacksOf, disabled as before;
//  - the switch: start page and chip say the same, a tap flips it, it is stored and survives loading the page again; the top bar keeps every chip inside the stage and clear of the
//    others in every state (自动 / 手动, 最快, 换玩法 armed);
//  - off: the fan starts as stacksOf; a card goes to another stack and out into a stack of its own by tap + ◀ ▶, by dragging (mouse, and a real touch in Chromium) and with the arrow
//    keys; a stack of 4 takes no more and 10 stacks (MAXSTACKS) cannot become 11 (each with its line of words); an emptied stack is gone; after every step the table is the model's layout;
//  - where a dragged card is let go decides what happens, never the direction the drag began in: on another stack or in a gap it moves; only past the upper edge of the fan is it
//    played, and the card says 打出 before; between the two, nothing. A finger's tap that slips 25 px is still a tap (4b and the real finger);
//  - a card played by 打出 / second click / swipe is the one that leaves, a 吃 takes its cards, and every other card stays where it was; 整理一下 gives stacksOf again with the switch
//    still off; a new deal starts from stacksOf;
//  - the notes: a stack that is one meld has its name and 胡息 above it, as COMBOS (test/hucheck.js) and engine.js HU say, nothing else has one; notes stay inside the stage, off the
//    tiles of the table and off each other; on the desktop the notes of the middle stacks step aside for the player's own card on the table, on the phone a lifted stack of 4 has none;
//  - 听牌 marks, the 吃 rings and the 立直 button are the same with the switch on and off;
//  - any layout (random hands, random moves, up to the fullest): the fan is stacks fanned out about one pivot (one angle a stack, the angles a constant step apart, cards 42 apart
//    along a stack), every card can be hit: 600 px², the bar of the deep stack gate, on the phones that gate knows (360 px wide and more); on 320x568, which it does not know, 440 px²
//    (464 was measured on the fullest fan, 10 stacks with one of 4 cards; 600 scaled to that screen would be 474), the buttons of 手动理牌 lie on no card, on no other button and inside the stage;
//  - whole games from a fixed seed with random moves between the plays: the cards on the table are always the cards of the hand, nothing throws.
const ARR_KEY = 'hnzp.arrange.v1';          // ARR_KEY in arrange.js
const STK = require('../stacks.js'), ENG = require('../engine.js'), ARR_COMBOS = require('./hucheck.js').COMBOS;
const ARR_LAY = { 14: '一二三 五五 七 八 九九九 壹贰 肆 陆', 15: '一二三 五五 七 八 九九九 壹贰 肆 陆 拾', 20: '一二三 五五 七 八 九九九 壹贰 肆陆 柒柒捌 拾拾玖', 21: '一二三 五五 七 八 九九九 壹贰 肆陆 柒柒捌 玖拾拾四' };
const arrL = (s) => s.split(' ').map((g) => [...g].map((c) => CARD_NAMES.indexOf(c))), arrS = (lay) => lay.map((g) => g.map((t) => CARD_NAMES[t]).join('')).join(' ');
// what the note of a stack must say, from COMBOS and HU (not from stacks.js): [the full note, the short one a crowded fan may show instead]
function arrWant(cards) {
  const n = cards.length, same = cards.every((t) => t === cards[0]), big = cards[0] >= 10 ? 1 : 0, s = cards.slice().sort((a, b) => a - b);
  if (n === 2) return same ? ['对', '对'] : null;
  if (n === 4) return same ? ['提 ' + ENG.HU.ti[big], '' + ENG.HU.ti[big]] : null;
  if (n !== 3) return null;
  if (same) return ['坎 ' + ENG.HU.kan[big], '' + ENG.HU.kan[big]];
  const c = ARR_COMBOS.find((x) => x.g.slice().sort((a, b) => a - b).join() === s.join()); if (!c) return null;
  return [((s[0] < 10) !== (s[2] < 10) ? '绞牌' : s.every((t) => [1, 6, 9].indexOf(t % 10) >= 0) ? '二七十' : '一句话') + ' ' + c.hu, '' + c.hu];
}
// the table set up for a check: the player's hand, nothing on the table, the computers out of the way; pend: a discard is asked (played cards go to window.__played)
function arrSetup({ hand, pend, lay }) {
  G.deck = Array.from({ length: 40 }, (_, i) => i % 20); G.cur = null;
  for (const pl of G.players) { pl.hand = Array(20).fill(0); pl.melds = []; pl.discards = []; pl.noChi = new Set(); pl.noPeng = new Set(); pl.passedHu = 0; pl.dead = false; pl.mingpao = false; }
  const me = G.players[0]; for (const t of hand) me.hand[t]++;
  U.result = null; U.match = null; U.chooser = false; U.sel = null; U.msg = ''; U.lizhi = null; U.lzNote = 0; U.lay = lay ? lay.map((g) => g.slice()) : null; U.mv = null; U.gone = null; U.arrNote = '';
  window.__played = [];
  U.pending = pend ? { type: 'discard', opts: discardable(me), resolve(t) { window.__played.push(t); me.hand[t]--; me.discards.push(t); U.sel = null; this.opts = discardable(me); this.ting = null; render(); } } : null;
  render();
}
// cur: the player's own card on the table (desktop), where it comes to rest. While it still flies in from the fan (飞牌) or slides in (.cin), its box is somewhere on the way,
// and the page leaves out the notes under its resting place (snHtml): a copy without the flight, hidden, is measured and taken away again
const ARR_READ = `(()=>{const st=document.getElementById('stage'),sb=st.getBoundingClientRect(),R=(e)=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom}};
let stored='(threw)';try{stored=localStorage.getItem(${JSON.stringify(ARR_KEY)})}catch(e){}
const top=(e)=>{const r=e.getBoundingClientRect();let n=0,all=0,card=0;for(let x=r.left+2;x<r.right;x+=5)for(let y=r.top+2;y<r.bottom;y+=5){all++;const hs=document.elementsFromPoint(x,y);if(hs[0]&&(hs[0]===e||e.contains(hs[0])||hs[0].contains(e)))n++;if(hs.some((h)=>h.closest&&h.closest('.fan .s')))card++}return {all,n,card}};
const btn=[...document.querySelectorAll('#stage .fan button')].map((b)=>({g:+b.dataset.g,k:+b.dataset.k,t:+b.dataset.t,cls:b.className,dis:b.disabled,tf:b.style.transform,box:R(b)}));
const lay=[];btn.forEach((b)=>{(lay[b.g]=lay[b.g]||[])[b.k]=b.t});
const chip=document.querySelector('#stage [data-act=autoarr]'),sw=chip&&chip.closest('.panel')?chip:null,a=document.activeElement,arn=document.querySelector('#stage .arn');
const bar=st.firstElementChild,ownCur=(!U.phone&&G&&G.cur&&G.cur.p===0&&document.querySelector('#stage .s.cur'))||null,fanR=document.querySelector('#stage .fan')?document.querySelector('#stage .fan').getBoundingClientRect():null,
rest=(e)=>{if(!e.getAnimations().length)return R(e);const c=e.cloneNode(true);c.className=c.className.replace(/\\b(fly|cin|q)\\b/g,'');c.style.visibility='hidden';e.parentElement.appendChild(c);const r=R(c);c.remove();return r},
tiles=[...document.querySelectorAll('#stage .t, #stage .md .s, #stage .ds .s, #stage .s.cur')].filter((e)=>!e.classList.contains('fly')).map((e)=>Object.assign(R(e),{what:e.className+' '+e.textContent.slice(0,1)}));
return {scroll:[st.scrollLeft,st.scrollTop],flipHid:U.flipHid,cur:ownCur&&rest(ownCur),piv:fanR&&{x:fanR.left+300*U.k,y:fanR.top+(U.phone?330:364)*U.k},ov:!!document.querySelector('#stage .ov'),auto:U.auto,stored,started:U.started,phone:U.phone,k:U.k,stage:R(st),n:G?G.n:0,hand:G?G.players[0].hand.slice():null,layU:U.lay,lay,btn,mv:U.mv,sel:U.sel,pending:U.pending?U.pending.type:null,played:window.__played||[],
chip:chip&&{text:chip.textContent,checked:chip.getAttribute('aria-checked'),role:chip.getAttribute('role'),label:chip.getAttribute('aria-label'),start:!!sw,tag:chip.tagName,box:R(chip),hit:top(chip)},
topbar:U.started?[...bar.children].filter((e)=>e.getBoundingClientRect().width>0&&e.textContent).map((e)=>({text:e.textContent,box:R(e)})):[],
notes:[...document.querySelectorAll('#stage .sn')].map((e)=>({sg:+e.dataset.sg,text:e.textContent,w:e.offsetWidth,fs:parseFloat(getComputedStyle(e).fontSize),box:R(e),tf:e.style.transform})),
tiles,arm:document.querySelectorAll('#stage .arm').length,armOn:[...document.querySelectorAll('#stage .arm')].filter((e)=>getComputedStyle(e).display!=='none').map((e)=>e.className),
tools:[...document.querySelectorAll('#stage .arb button')].map((e)=>({act:e.dataset.act,text:e.textContent,label:e.getAttribute('aria-label'),dis:e.disabled,box:R(e),hit:top(e)})),
others:[...document.querySelectorAll('#stage .seal, #stage .big, #stage [role=img], #stage .tgp, #stage [role=group]')].map(R),
tg:btn.filter((b)=>/\\btg\\b/.test(b.cls)).map((b)=>b.t).sort(),eat:btn.filter((b)=>/\\beat\\b/.test(b.cls)).map((b)=>b.t).sort(),lz:document.querySelectorAll('#stage [data-act=lizhi]').length,
arn:arn?arn.textContent:'',arnIn:!arn||(()=>{const x=R(arn),y=R(arn.closest('[aria-live]'));return x.l>=y.l-0.6&&x.r<=y.r+0.6&&x.t>=y.t-0.6&&x.b<=y.b+0.6})(),
focus:a&&a.dataset?(a.dataset.g!=null?{g:+a.dataset.g,k:+a.dataset.k,t:+a.dataset.t}:a.dataset.act||null):null}})()`;
const arrOv = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
const arrIn = (a, b) => a.l >= b.l - 0.6 && a.r <= b.r + 0.6 && a.t >= b.t - 0.6 && a.b <= b.b + 0.6;
// everything that must hold of the table whatever was done; want: the layout the model has (手动理牌), or null
function arrCheck(tag, what, r, want) {
  const say = (x) => fail(tag, what + ': ' + x);
  const cnt = Array(20).fill(0); r.lay.forEach((g) => g.forEach((t) => cnt[t]++));
  if (cnt.join() !== r.hand.join()) say('the cards of the fan are not the cards of the hand: ' + arrS(r.lay));
  if (r.lay.some((g) => !g || !g.length || g.length > 4 || g.some((t) => t == null))) say('an empty stack or one of more than 4 cards: ' + JSON.stringify(r.lay));
  if (r.auto) {
    if (JSON.stringify(r.lay) !== JSON.stringify(stacksOf(r.hand))) say('自动理牌 on, but the fan is ' + arrS(r.lay) + ', stacksOf says ' + arrS(stacksOf(r.hand)));
    if (r.notes.length || r.tools.length || r.arm || r.arn || r.btn.some((b) => /\bnp\b|\bdrg\b/.test(b.cls))) say('自动理牌 on, but the table has ' + r.notes.length + ' note(s), ' + r.tools.length + ' button(s), ' + r.arm + ' mark(s) of 手动理牌');
    for (const b of r.btn) if (b.dis !== !(r.pending === 'discard' && r.hand[b.t] < 3)) say('自动理牌 on: card ' + CARD_NAMES[b.t] + ' is ' + (b.dis ? 'disabled' : 'enabled'));
  } else {
    if (JSON.stringify(r.lay) !== JSON.stringify(r.layU)) say('the fan is ' + arrS(r.lay) + ' but the layout kept is ' + arrS(r.layU || []));
    if (want && JSON.stringify(r.lay) !== JSON.stringify(want)) say('the fan is ' + arrS(r.lay) + ', want ' + arrS(want));
    if (r.btn.some((b) => b.dis)) say('手动理牌: a card is disabled, so it cannot be taken hold of');
    if (r.tools.map((t) => t.act).join() !== 'tidy,arr-l,arr-r') say('the buttons are ' + r.tools.map((t) => t.act).join() + ', want 整理一下 ◀ ▶');
    for (const t of r.tools) {
      if (t.dis !== (t.act !== 'tidy' && !r.mv)) say('button ' + t.text + ' is ' + (t.dis ? 'off' : 'on') + ' with ' + (r.mv ? 'a' : 'no') + ' card held');
      if (!arrIn(t.box, r.stage)) say('button ' + t.text + ' is outside the stage: ' + JSON.stringify({ box: t.box, stage: r.stage, scroll: r.scroll }));
      if (t.hit.n < t.hit.all) say('button ' + t.text + ': only ' + t.hit.n + ' of ' + t.hit.all + ' points of it can be hit');
      if (t.hit.card) say('button ' + t.text + ' lies over a hand card (' + t.hit.card + ' of ' + t.hit.all + ' points)');
      if ((t.box.r - t.box.l) < 30 || (t.box.b - t.box.t) < (r.phone ? 30 : 24)) say('button ' + t.text + ' is only ' + Math.round(t.box.r - t.box.l) + ' x ' + Math.round(t.box.b - t.box.t) + ' px');
      for (const o of r.others) if (arrOv(t.box, o) > 1) say('button ' + t.text + ' overlaps another control or the 胡息 bar');
      for (const o of r.tiles) if (arrOv(t.box, o) > 1) say('button ' + t.text + ' overlaps a tile of the table');
    }
    r.tools.forEach((a, i) => r.tools.forEach((b, j) => { if (i < j && arrOv(a.box, b.box) > 1) say('buttons ' + a.text + ' and ' + b.text + ' overlap'); }));
    // the notes
    const n = r.lay.length, step = n > 1 ? Math.min(9.5, 58 / (n - 1)) : 0, up = [r.sel, r.mv].filter((x) => x && x.k === 0).map((x) => x.g);
    const by = {}; for (const x of r.notes) { if (by[x.sg]) say('two notes on stack ' + x.sg); by[x.sg] = x; }
    r.lay.forEach((g, gi) => {
      const w = arrWant(g), got = by[gi], hidden = up.some((u) => Math.abs(u - gi) <= 1) || (r.phone && g.length === 4);
      if (!w || hidden) { if (got) say('stack ' + arrS([g]) + ' has the note ' + got.text + ', want none'); return; }
      // desktop: the card the player has just played lies on the foot of the notes of the middle stacks. A note may be left out when, written in full, it would come within 8 px of that card
      // (the page leaves it out within 3); one that is shown must not touch the card (the tiles below)
      if (!got) { const a = (gi - (n - 1) / 2) * step * Math.PI / 180, wd = [...w[0]].reduce((x, c) => x + (c === ' ' ? 0.35 : /\d/.test(c) ? 0.62 : 1), 0) * 12 + 6, cx = r.piv.x + 328.5 * Math.sin(a) * r.k, half = (wd / 2 * Math.cos(a) + 6.5 * Math.abs(Math.sin(a)) + 8) * r.k;
        if (r.cur && cx - half < r.cur.r && cx + half > r.cur.l) return; return say('stack ' + arrS([g]) + ' has no note, want ' + w[0]); }
      const crowded = (by[gi - 1] || by[gi + 1]) && n >= 4;
      if (got.text !== w[0] && !(crowded && got.text === w[1])) say('stack ' + arrS([g]) + ' has the note ' + got.text + ', want ' + w[0] + (crowded ? ' (or ' + w[1] + ')' : ''));
      if (got.fs < 10 || got.fs > 12) say('the note ' + got.text + ' is written ' + got.fs + ' px high');
      if (!arrIn(got.box, r.stage)) say('the note ' + got.text + ' is outside the stage: ' + JSON.stringify({ box: got.box, stage: r.stage, scroll: r.scroll }));
      for (const o of r.tiles) if (arrOv(got.box, o) > 1) say('the note ' + got.text + ' lies over a tile of the table (' + o.what + ')');
      const nx = by[gi + 1]; if (nx && (got.w + nx.w) / 2 > 2 * 322 * Math.sin(step * Math.PI / 360)) say('the notes ' + got.text + ' and ' + nx.text + ' touch (' + got.w + ' and ' + nx.w + ' px wide, the stacks ' + (2 * 322 * Math.sin(step * Math.PI / 360)).toFixed(1) + ' apart)');
      if (Math.abs(parseFloat(got.tf.slice(7)) - (gi - (n - 1) / 2) * step) > 0.051 || got.tf.indexOf('rotate(') !== 0) say('the note ' + got.text + ' is not turned with its stack: ' + got.tf);
    });
  }
  // stacks, fanned out about one pivot: not a grid, not a row
  const n = r.lay.length, step = n > 1 ? Math.min(9.5, 58 / (n - 1)) : 0, held = (b) => [r.sel, r.auto ? null : r.mv].some((x) => x && x.g === b.g && x.k === b.k);
  const y0 = {};
  for (const b of r.btn) {
    const m = /^rotate\((-?[\d.]+)deg\) translateY\((-?[\d.]+)px\)$/.exec(b.tf);
    if (!m) { say('card ' + CARD_NAMES[b.t] + ' is not placed as a card of the fan: ' + b.tf); continue; }
    if (Math.abs(m[1] - (b.g - (n - 1) / 2) * step) > 0.051) say('card ' + CARD_NAMES[b.t] + ' of stack ' + b.g + ' stands at ' + m[1] + ' degrees, want ' + ((b.g - (n - 1) / 2) * step).toFixed(1));
    const y = +m[2] + (held(b) ? 28 : 0) - b.k * 42; if (y0[b.g] == null) y0[b.g] = y;
    if (Math.abs(y - y0[b.g]) > 0.01 || y > 0.01 || (y < -0.01 && !(r.phone && r.lay[b.g].length === 4))) say('card ' + CARD_NAMES[b.t] + ' (stack ' + b.g + ', card ' + b.k + ') is not 42 px under the card before it: ' + b.tf);
    if (!held(b) && !/\bdrg\b/.test(b.cls) && Math.abs((b.box.r - b.box.l) / r.k - (48 * Math.cos(m[1] * Math.PI / 180) + 200 * Math.abs(Math.sin(m[1] * Math.PI / 180)))) > 1.5) say('card ' + CARD_NAMES[b.t] + ' is not drawn as a 48 x 200 strip turned ' + m[1] + ' degrees');
  }
  if (n > 1 && !(step >= 58 / (n - 1) - 1e-9 || step === 9.5)) say('the fan is not spread');
  if (r.arnIn === false) say('the line of words about 理牌 leaves the message box');
}
// a point rad stage px from the pivot of the fan, straight out through p (the heads of the cards are 320 out; a card is played from 344 on, higher above a lifted stack of 4)
const arrOut = (pg, p, rad) => pg.evaluate(`(()=>{const f=document.querySelector('#stage .fan').getBoundingClientRect(),px=f.left+300*U.k,py=f.top+(U.phone?330:364)*U.k,vx=${p.x}-px,vy=py-${p.y},h=Math.hypot(vx,vy);return {x:px+vx/h*${rad}*U.k,y:py-vy/h*${rad}*U.k}})()`);
const arrTopCheck = (tag, what, r) => {
  r.topbar.forEach((a, i) => { if (!arrIn(a.box, r.stage)) fail(tag, what + ': "' + a.text + '" of the top bar is outside the stage'); r.topbar.forEach((b, j) => { if (i < j && arrOv(a.box, b.box) > 0.5) fail(tag, what + ': "' + a.text + '" and "' + b.text + '" of the top bar overlap'); }); });
  if (!r.chip || r.chip.tag !== 'BUTTON' || r.chip.role !== 'switch' || r.chip.text !== (r.phone ? (r.auto ? '自动理牌' : '手动理牌') : '理牌：' + (r.auto ? '自动' : '手动')) || r.chip.checked !== String(r.auto) || r.chip.hit.n < r.chip.hit.all) fail(tag, what + ': the 理牌 chip is ' + JSON.stringify(r.chip) + ' with 自动理牌 ' + (r.auto ? 'on' : 'off'));
};
async function arrangeStep(browser, w, h, isPhone, mode) {
  const name = browser.browserType().name(), tag = name + ' 理牌 ' + (isPhone ? 'phone ' + w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : ' ' + mode);
  const ctx = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  const press = (sel) => (isPhone ? pg.tap(sel) : pg.click(sel)), read = () => pg.evaluate(ARR_READ), sizes = mode === 'qidong' ? [14, 15] : [20, 21], ARR_MIN = w >= 360 ? 600 : 440;
  const open = async () => { await pg.goto(URL); await pg.waitForTimeout(300); if (mode !== 'qidong') await press('[data-mode=' + mode + ']'); };
  const start = async () => { await pg.evaluate("window.__ev = io.event; io.event = () => new Promise(() => {}); U.fast = true"); await press('[data-act=start]'); await pg.evaluate('render()'); };
  const set = (o) => pg.evaluate(arrSetup, o), handOf = (lay) => [].concat(...lay);
  // a point of a card that is the card's own (not under another card)
  const ptOf = (g, k) => pg.evaluate(VIS(`document.querySelector('#stage .fan [data-g="${g}"][data-k="${k}"]')`));
  const tapCard = async (g, k) => { const p = await ptOf(g, k); if (isPhone) await pg.touchscreen.tap(p.x, p.y); else await pg.mouse.click(p.x, p.y); await pg.waitForTimeout(20); };
  const dragTo = async (g, k, x, y, from) => { const p = from || await ptOf(g, k); await pg.mouse.move(p.x, p.y); await pg.mouse.down(); await pg.mouse.move((p.x + x) / 2, (p.y + y) / 2 + 6, { steps: 4 }); await pg.mouse.move(x, y, { steps: 4 }); const mid = await read(); await pg.mouse.up(); await pg.waitForTimeout(20); return mid; };
  // where a stack / the gap in front of stack j is, on the screen: 300 px out from the pivot of the fan
  const spot = (at) => pg.evaluate(`(()=>{const f=document.querySelector('#stage .fan').getBoundingClientRect(),n=U.lay.length,a=(${at}-(n-1)/2)*(fanStep(n)||9.5)*Math.PI/180;return {x:f.left+(300+300*Math.sin(a))*U.k,y:f.top+((U.phone?330:364)-300*Math.cos(a))*U.k}})()`);

  // 1. a new player's page: the switch is on, on the start page and on the table
  await open();
  let r = await read();
  if (r.auto !== true || r.stored !== null || !r.chip || !r.chip.start || r.chip.text !== '自动理牌：开' || r.chip.checked !== 'true' || r.chip.role !== 'switch') fail(tag, 'a new page: 自动理牌 is ' + r.auto + ', stored ' + r.stored + ', the switch ' + JSON.stringify(r.chip));
  await start();
  for (const size of sizes) { await set({ hand: handOf(arrL(ARR_LAY[size])) }); r = await read(); arrCheck(tag, 'switch on, ' + size + ' cards', r); arrTopCheck(tag, 'switch on', r); if (r.btn.length !== size) fail(tag, size + ' cards dealt, ' + r.btn.length + ' drawn'); }
  await set({ hand: handOf(arrL(ARR_LAY[sizes[0]])), pend: true }); arrCheck(tag, 'switch on, a discard asked', await read());
  const names = await pg.evaluate('[KIND.ti,KIND.kan,KIND.seq,KIND.jiao].join()'); if (names !== '提,坎,一句话,绞牌') fail(tag, 'the names of the melds in ui.js are ' + names + ': the notes are written for 提,坎,一句话,绞牌');
  // 听牌 marks, 吃 rings and the 立直 button with the switch on, to compare with below
  const ASKS = { tg: `U.pending={type:'discard',opts:discardable(G.players[0]),resolve(){}};render()`, eat: `U.pending={type:'chi',c:3,plans:[[[3,4,5]]],resolve(){}};render()`, lz: `U.pending=null;render()` };
  const LZ = mode === 'qidong' ? [0, 1, 2, 4, 4, 4, 10, 11, 12, 16, 16, 16, 7, 17] : [0, 1, 2, 4, 4, 4, 10, 11, 12, 16, 16, 16, 13, 13, 13, 5, 5, 5, 7, 17];
  const hint = async () => { const o = {}; await set({ hand: LZ.concat([9]), pend: false }); await pg.evaluate(ASKS.tg); o.tg = (await read()).tg; await set({ hand: [3, 4, 5, 4, 5, 8, 8, 9, 12, 12, 14, 15, 17, 18], pend: false }); await pg.evaluate(ASKS.eat); o.eat = (await read()).eat; await set({ hand: LZ, pend: false }); o.lz = (await read()).lz; return o; };
  const on = await hint();
  if (!on.tg.length || on.eat.join() !== '4,5' || on.lz !== 1) fail(tag, 'switch on: the hands of the hint check show ' + JSON.stringify(on) + ', want some 听牌 marks, 吃 rings on 五 六 and the 立直 button');

  // 2. the chip turns it off; the top bar holds in every state; the choice is stored and survives loading the page again
  await set({ hand: handOf(arrL(ARR_LAY[sizes[1]])) });
  await press('#stage [data-act=autoarr]'); r = await read();
  if (r.auto !== false || r.stored !== 'manual') fail(tag, 'the chip was pressed: 自动理牌 is ' + r.auto + ', stored ' + r.stored);
  arrTopCheck(tag, 'switch off', r); arrCheck(tag, 'switch just turned off', r, stacksOf(r.hand));
  // (with 换玩法 armed the bar holds still: the chip only turns red, 保存并退出 is under the bar)
  for (const auto of [false, true]) {
    await pg.evaluate("U.auto=" + auto + ";U.fast=true;U.speed='fast';G.round=128;G.deck.length=80;U.menuArm=0;render()"); arrTopCheck(tag, (auto ? 'on' : 'off') + ', 最快, 第 128 局', await read());
    await pg.evaluate("U.menuArm=Date.now();render()"); r = await read();
    arrTopCheck(tag, (auto ? 'on' : 'off') + ', 最快, 第 128 局, 换玩法 armed', r);
  }
  await pg.evaluate("U.auto=false;U.menuArm=0;G.round=1;G.deck.length=40;render()");
  const off = await hint();
  if (JSON.stringify(off) !== JSON.stringify(on)) fail(tag, '听牌 marks / 吃 rings / 立直 with the switch off are ' + JSON.stringify(off) + ', with it on ' + JSON.stringify(on));
  await open(); r = await read();
  if (r.auto !== false || !r.chip || r.chip.text !== '自动理牌：关（自己理）' || r.chip.checked !== 'false') fail(tag, 'loaded again after turning it off: 自动理牌 is ' + r.auto + ', the switch ' + JSON.stringify(r.chip));
  await press('[data-act=autoarr]'); r = await read(); if (r.auto !== true || r.stored !== 'auto' || r.chip.text !== '自动理牌：开') fail(tag, 'the switch of the start page turned it on: ' + r.auto + ', stored ' + r.stored + ', says ' + r.chip.text);
  await checkPanel(pg, tag, 'start page with the 自动理牌 switch');
  await press('[data-act=autoarr]'); r = await read(); if (r.auto !== false || r.stored !== 'manual' || r.chip.hit.n < r.chip.hit.all) fail(tag, 'the switch of the start page turned it off: ' + r.auto + ', stored ' + r.stored + ', hit ' + JSON.stringify(r.chip.hit));
  await pg.evaluate("localStorage.setItem('hnzp.arrange.v1','rubbish')"); await open(); if ((await read()).auto !== true) fail(tag, 'rubbish stored: 自动理牌 must be on');
  await pg.evaluate("localStorage.setItem('hnzp.arrange.v1','manual')"); await open(); await start();
  r = await read(); if (r.auto !== false || !r.chip || r.chip.text !== (isPhone ? '手动理牌' : '理牌：手动')) fail(tag, 'started with the switch off: the chip says ' + (r.chip && r.chip.text));

  // 3. moving cards. The model is stacks.js (checked by hand in test/stacks.js); the table must show it after every step
  for (const size of sizes) {
    let lay = arrL(ARR_LAY[size]); const what = (x) => size + ' cards, ' + x;
    const step = async (x, m, opts) => { r = await read(); if (!m.err) lay = m.lay; arrCheck(tag, what(x), r, lay); if (opts && opts.say !== undefined && r.arn !== opts.say) fail(tag, what(x) + ': the table says "' + r.arn + '", want "' + opts.say + '"'); return r; };
    await set({ hand: handOf(lay), lay }); await step('set up', { lay });
    if (r.notes.map((x) => x.sg + x.text).join() !== (size < 20 ? '0一句话 3,1对,4坎 3' : '0一句话 3,1对,4坎 3')) fail(tag, what('the notes are ' + r.notes.map((x) => x.sg + x.text).join()));
    // tap + ▶ ◀: 七 joins 八, comes out again, goes left past and into the stacks
    await tapCard(2, 0); r = await read(); if (!r.mv || r.mv.g !== 2 || r.mv.k !== 0 || !/\bhl\b/.test(r.btn.find((b) => b.g === 2).cls)) fail(tag, what('七 was tapped: held is ' + JSON.stringify(r.mv)));
    arrCheck(tag, what('七 held'), r, lay);
    let at = { g: 2, k: 0 };
    for (const dir of [1, -1, -1, -1, -1, -1, -1, 1, 1]) {
      const m = STK.layStep(lay, at.g, at.k, dir); await press('#stage [data-act=arr-' + (dir > 0 ? 'r' : 'l') + ']'); await step('七 one place ' + (dir > 0 ? 'right' : 'left'), m, { say: m.err === 'end' ? '这一边没有地方可放了' : '' });
      if (!m.err) at = { g: m.g, k: m.k };
      if (!r.mv || r.mv.g !== at.g || r.mv.k !== at.k || r.lay[at.g][at.k] !== 6) fail(tag, what('七 moved: held is ' + JSON.stringify(r.mv) + ', 七 is at ' + JSON.stringify(at)));
      if (r.focus !== 'arr-' + (dir > 0 ? 'r' : 'l') && !isPhone) fail(tag, what('the focus left the button: ' + JSON.stringify(r.focus)));
    }
    if (arrS(lay).indexOf('七 一二三') !== 0 && arrS(lay).indexOf('一 七') < 0 && arrS(lay).indexOf('七') < 0) fail(tag, 'model');
    // a tap on the held card that cannot be played lets go
    await tapCard(at.g, at.k); r = await read(); if (r.mv) fail(tag, what('a second tap on the held card: still held'));
    // dragging: 八 onto 一二三 (now a stack of 4), then 肆 onto that full stack: refused with words; out into the gap at the far right; a lone card to the far left
    await set({ hand: handOf(lay = arrL(ARR_LAY[size])), lay });
    let s = await spot(0), m = STK.layMove(lay, 3, 0, { stack: 0 }), mid = await dragTo(3, 0, s.x, s.y);
    if (mid.armOn.join() !== 'arm j' || !mid.btn.some((b) => /\bdrg\b/.test(b.cls))) fail(tag, what('八 dragged over 一二三: the mark is ' + JSON.stringify(mid.armOn)));
    await step('八 dragged onto 一二三', m, { say: '' }); if (r.mv || r.sel) fail(tag, what('after a drag a card is held'));
    const i4 = lay.findIndex((g) => g.indexOf(13) >= 0); m = STK.layMove(lay, i4, lay[i4].indexOf(13), { stack: 0 });
    mid = await dragTo(i4, lay[i4].indexOf(13), s.x, s.y); if (mid.armOn.join() !== 'arm j no') fail(tag, what('肆 dragged over a stack of 4: the mark is ' + JSON.stringify(mid.armOn) + ', want the red ring'));
    if (m.err !== 'full') fail(tag, 'model: ' + JSON.stringify(m)); await step('肆 dragged onto a stack of 4', m, { say: '这一摞已经有 4 张了' });
    s = await spot('U.lay.length-0.4'); m = STK.layMove(lay, 0, 1, { gap: lay.length }); mid = await dragTo(0, 1, s.x, s.y);
    if (m.err ? mid.armOn.join() !== 'arm g no' : mid.armOn.join() !== 'arm g') fail(tag, what('二 dragged past the right end: the mark is ' + JSON.stringify(mid.armOn)));
    await step('二 dragged out to the right end', m, { say: m.err === 'cap' ? '已经有 ' + STK.MAXSTACKS + ' 摞，不能再新开一摞' : '' });
    s = await spot(-0.6); const last = lay.length - 1; m = STK.layMove(lay, last, 0, { gap: 0 }); await dragTo(last, 0, s.x, s.y); await step('the last card dragged to the left end', m);
    // up to 10 stacks, and not one more: cards come out of the stacks one by one
    for (let guard = 0; guard < 12; guard++) {
      const gi = lay.findIndex((g) => g.length > 1); if (gi < 0) break;
      m = STK.layMove(lay, gi, 0, { gap: gi + 1 }); s = await spot(gi + 0.5); await dragTo(gi, 0, s.x, s.y);
      await step('a card of stack ' + gi + ' dragged out, ' + lay.length + ' stacks', m, { say: m.err === 'cap' ? '已经有 ' + STK.MAXSTACKS + ' 摞，不能再新开一摞' : '' });
      if (m.err) { if (m.err !== 'cap' || lay.length !== STK.MAXSTACKS) fail(tag, 'model: ' + JSON.stringify(m)); break; }
    }
    if (lay.length !== STK.MAXSTACKS) fail(tag, what('wanted to reach ' + STK.MAXSTACKS + ' stacks, reached ' + lay.length));
    { const gi = lay.findIndex((g) => g.length > 1), m2 = STK.layStep(lay, gi, 0, 1); await tapCard(gi, 0); await press('#stage [data-act=arr-r]'); await step('▶ at the most stacks', m2, { say: m2.cap || m2.err === 'cap' ? '已经有 ' + STK.MAXSTACKS + ' 摞，不能再新开一摞' : '' }); }
    await pg.evaluate('U.mv=null;render()'); const v = await pg.evaluate(VIS('null')); if (v.hidden || v.minArea < ARR_MIN) fail(tag, what(STK.MAXSTACKS + ' stacks: ' + v.hidden + ' card(s) cannot be hit, the smallest has ' + v.minArea + ' px² (want ' + ARR_MIN + ')'));
    // the arrow keys (also on the phone: a keyboard can be attached)
    await set({ hand: handOf(lay = arrL(ARR_LAY[size])), lay }); at = { g: 5, k: 1 };
    await pg.focus('#stage .fan [data-g="5"][data-k="1"]');
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft']) {
      const m3 = STK.layStep(lay, at.g, at.k, key === 'ArrowRight' ? 1 : -1); await pg.keyboard.press(key); await step('贰 with ' + key, m3); if (!m3.err) at = { g: m3.g, k: m3.k };
      if (!r.focus || r.focus.g !== at.g || r.focus.k !== at.k || r.focus.t !== 11) fail(tag, what(key + ': the focus is on ' + JSON.stringify(r.focus) + ', 贰 is at ' + JSON.stringify(at)));
    }
    // 4. playing after arranging: the card chosen leaves, nothing else moves
    await set({ hand: handOf(lay = arrL(ARR_LAY[size])), lay: lay = STK.layMove(STK.layMove(STK.layMove(lay, 6, 0, { stack: 1 }).lay, 0, 2, { gap: 3 }).lay, 1, 1, { stack: 2 }).lay, pend: true });      // 一二 肆五 五七 三 …: the two 五 in two stacks
    await step('before playing', { lay });
    const gone = (g, k) => { const L2 = lay.map((x) => x.slice()); L2[g].splice(k, 1); return L2.filter((x) => x.length); };
    const play = async (g, k, how) => {
      const t = lay[g][k], p = await ptOf(g, k), n0 = (await read()).played.length;
      if (how === 'swipe') { const o = await arrOut(pg, p, 400), mid = await dragTo(g, k, o.x, o.y, p); if (!mid.btn.some((b) => b.g === g && b.k === k && /\bply\b/.test(b.cls)) || mid.armOn.length) fail(tag, what(CARD_NAMES[t] + ' dragged past the upper edge of the fan does not show 打出 (or a landing mark is shown: ' + JSON.stringify(mid.armOn) + ')')); }
      else if (isPhone) { await pg.touchscreen.tap(p.x, p.y); const q = await read(); if (!q.sel || q.sel.t !== t || !q.mv) fail(tag, what('tapped ' + CARD_NAMES[t] + ': selected ' + JSON.stringify(q.sel))); arrCheck(tag, what('a card selected'), q, lay); await pg.tap('[data-act=play]'); }
      else { await pg.mouse.click(p.x, p.y); await pg.waitForTimeout(550); const p2 = await ptOf(g, k); await pg.mouse.click(p2.x, p2.y); }
      await pg.waitForTimeout(30);
      await step(CARD_NAMES[t] + ' played by ' + (how || (isPhone ? 'tap and 打出' : 'two clicks')), { lay: gone(g, k) });
      if (r.played.length !== n0 + 1 || r.played[n0] !== t) fail(tag, what('played ' + CARD_NAMES[t] + ': the game was given ' + r.played.slice(n0).map((x) => CARD_NAMES[x])));
    };
    await play(1, 1); await play(2, 0, 'swipe'); await play(lay.length - 1, 0);            // the 五 of 肆五 (not the one beside 七), then the other 五 by swipe, then the lone card at the right end
    // a locked card (坎) cannot be played but can be moved; a 吃 takes 一二 and the lone 三 … every other card stays
    { const gi = lay.findIndex((g) => g.join() === '8,8,8'), p = await ptOf(gi, 0), o = await arrOut(pg, p, 400), mid = await dragTo(gi, 0, o.x, o.y, p);
      r = await read(); if (r.played.length !== 3) fail(tag, what('a card of a 坎 swiped up was played')); if (mid.btn.some((b) => /\bply\b/.test(b.cls)) || JSON.stringify(r.layU) !== JSON.stringify(lay)) fail(tag, what('a card of a 坎 dragged past the upper edge: it says 打出, or the layout changed to ' + arrS(r.layU))); lay = r.layU; arrCheck(tag, what('a 坎 card swiped up'), r); }
    { const before = lay.map((g) => g.slice()); await pg.evaluate("(()=>{const h=G.players[0].hand;h[0]--;h[1]--;h[2]--;U.pending=null;U.sel=null;render()})()");
      const wantL = before.map((g) => g.slice()); for (const t of [0, 1, 2]) { let done = false; for (let i = wantL.length - 1; i >= 0 && !done; i--) { const j = wantL[i].indexOf(t); if (j >= 0 && (wantL[i].length <= 2 || t === 2 && wantL[i].length === 1 || i === 0)) { wantL[i].splice(j, 1); done = true; } } }
      r = await read(); arrCheck(tag, what('一二三 left the hand (吃)'), r);
      const rest = (L3) => arrS(L3.map((g) => g.filter((t) => t > 2)).filter((g) => g.length)); if (rest(r.lay) !== rest(before)) fail(tag, what('一二三 left the hand: the other cards moved, ' + arrS(before) + ' -> ' + arrS(r.lay)));
      lay = r.lay; }
    // 整理一下: stacksOf again, the switch still off; a new deal starts from stacksOf
    await press('#stage [data-act=tidy]'); r = await read(); arrCheck(tag, what('整理一下'), r, stacksOf(r.hand)); if (r.auto || r.stored !== 'manual') fail(tag, what('整理一下 turned the switch on'));
    await set({ hand: handOf(lay = arrL(ARR_LAY[size])), lay: STK.layMove(lay, 0, 0, { gap: 4 }).lay });
    await pg.evaluate(`(()=>{const h=G.players[0].hand;h.fill(0);for(const t of ${JSON.stringify(handOf(arrL(ARR_LAY[size])).map((t) => (t + 3) % 20))})h[t]++;window.__ev('deal',{dealer:0,shown:3});document.getAnimations().forEach((a)=>a.finish())})()`); await pg.waitForTimeout(30);      // the deal flies: the layout is read where the cards come to rest
    r = await read(); arrCheck(tag, what('a new deal'), r, stacksOf(r.hand));
  }
  // 4b. where the card is let go decides, never where the drag began (review of #37): with a card to play,
  //  - every card dragged to the head of another stack (375x620 祁东: of every other stack; elsewhere of one: the stack beside it or the far end of the fan), as a player aims
  //    (the middle of the stack's first card, 20 px under its top): nothing is played;
  //  - dragged to where the ring is drawn (300 px out on the stack's own line): it joins that stack (or the red ring says the stack is full), and the ring shows it before;
  //  - 七 let go between the upper edge and "past the edge" (338 px out): nothing at all; past it (360): 打出 is shown on the card and it is played; with nothing to play: nothing;
  //  - (a real finger, below) a tap that slips 25 px sideways or down is still a tap (the card is selected, as with 自动理牌 on), and one that slips 25 px up does nothing (as there);
  //    the same 25 px with the finger held down for longer than 300 ms is a drag.
  {
    const lay = arrL(ARR_LAY[sizes[0]]), hand = handOf(lay), all = w === 375 && mode === 'qidong', same = (a, b) => JSON.stringify(a) === JSON.stringify(b), nm = (g, k) => CARD_NAMES[lay[g][k]] + ' (stack ' + g + ')';
    const headOf = (j) => pg.evaluate(`(()=>{const r=document.querySelector('#stage .fan [data-g="${j}"][data-k="0"]').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+20*U.k}})()`);
    let aimed = 0, rings = 0;
    for (let g = 0; g < lay.length; g++) for (let k = 0; k < lay[g].length; k++) {
      for (let j = 0; j < lay.length; j++) { if (j === g || (!all && j !== (g < lay.length / 2 ? (k % 2 ? g + 1 : lay.length - 1) : (k % 2 ? g - 1 : 0)))) continue;
        await set({ hand, lay, pend: true }); let q = await headOf(j); await dragTo(g, k, q.x, q.y); let r2 = await read(); aimed++;
        if (r2.played.length) fail(tag, nm(g, k) + ' dragged to the head of stack ' + j + ' was played');
        await set({ hand, lay, pend: true }); q = await spot(j); const m = STK.layMove(lay, g, k, { stack: j }), mid = await dragTo(g, k, q.x, q.y); r2 = await read(); rings++;
        if (r2.played.length || !same(r2.lay, m.err ? lay : m.lay)) fail(tag, nm(g, k) + ' dragged onto the ring of stack ' + j + ': played ' + JSON.stringify(r2.played) + ', the fan is ' + arrS(r2.lay) + ', want ' + arrS(m.err ? lay : m.lay));
        if (mid.armOn.join() !== (m.err ? 'arm j no' : 'arm j') || mid.btn.some((b) => /\bply\b/.test(b.cls))) fail(tag, nm(g, k) + ' held over stack ' + j + ': the mark is ' + JSON.stringify(mid.armOn) + (mid.btn.some((b) => /\bply\b/.test(b.cls)) ? ' and the card says 打出' : ''));
      }
    }
    if (aimed < (all ? hand.length * (lay.length - 1) : hand.length) || rings !== aimed) fail(tag, 'only ' + aimed + ' drags to the head of another stack were tried');
    // 七: a lone card that can be played, taken 80 px under its head
    await set({ hand, lay, pend: true }); const top7 = await ptOf(2, 0), k7 = (await read()).k, p7 = { x: top7.x, y: top7.y + 80 * k7 };
    if (!(await pg.evaluate(`(()=>{const h=document.elementFromPoint(${p7.x},${p7.y}),b=h&&h.closest('.fan button');return !!b&&b.dataset.g==='2'})()`))) fail(tag, 'the point 80 px under the head of 七 is not on 七');
    for (const [rad, pend, want] of [[338, true, ''], [360, true, 'play'], [360, false, ''], [400, false, '']]) {
      await set({ hand, lay, pend }); const o = await arrOut(pg, p7, rad), mid = await dragTo(2, 0, o.x, o.y, p7), r2 = await read(), ply = mid.btn.some((b) => /\bply\b/.test(b.cls)), x = '七 let go ' + rad + ' px out' + (pend ? '' : ', nothing to play');
      if (mid.armOn.length || !mid.btn.some((b) => b.t === 6 && /\bdrg\b/.test(b.cls))) fail(tag, x + ': while held, the mark is ' + JSON.stringify(mid.armOn) + ' / the card does not follow');
      if (want === 'play') { if (r2.played.join() !== '6' || !ply || !same(r2.lay, lay.filter((g, i) => i !== 2))) fail(tag, x + ': played ' + JSON.stringify(r2.played) + ', 打出 shown: ' + ply + ', the fan is ' + arrS(r2.lay)); }
      else if (r2.played.length || ply || !same(r2.lay, lay) || r2.sel || r2.mv) fail(tag, x + ': want nothing at all; played ' + JSON.stringify(r2.played) + ', 打出 shown: ' + ply + ', the fan is ' + arrS(r2.lay) + ', selected ' + JSON.stringify(r2.sel) + ', held ' + JSON.stringify(r2.mv));
      arrCheck(tag, x, r2);
    }
    // the notes. A stack of four alike (提): the desktop names it; on the phone that stack is lifted and has no note (arrCheck knows both)
    { const L4 = [[8, 8, 8, 8], [0, 1, 2], [4, 4], [6], [10, 11]]; await set({ hand: handOf(L4), lay: L4 }); const r2 = await read(); arrCheck(tag, 'a 提 in one stack', r2, L4);
      const n4 = r2.notes.find((x) => x.sg === 0); if (isPhone ? n4 : !n4 || n4.text !== '提 ' + ENG.HU.ti[0]) fail(tag, 'a stack of 九九九九: its note is ' + JSON.stringify(n4 && n4.text) + ', want ' + (isPhone ? 'none (the stack is lifted)' : '提 ' + ENG.HU.ti[0]));
      if (!r2.notes.some((x) => x.sg === 1)) fail(tag, 'beside a stack of 九九九九: 一二三 has no note (the notes: ' + JSON.stringify(r2.notes.map((x) => [x.sg, x.text])) + ')'); }
    // desktop: the player's own card on the table lies on the foot of the notes of the middle stacks: those are not shown while it lies there, the others are
    if (!isPhone) { await set({ hand, lay }); await pg.evaluate('G.cur={p:0,c:5,src:"discard"};render()'); const r2 = await read(); arrCheck(tag, 'the own card on the table', r2, lay);
      const i9 = lay.findIndex((g) => g.join() === '8,8,8'), i5 = lay.findIndex((g) => g.join() === '4,4');
      if (!r2.cur || r2.notes.some((x) => x.sg === i9) || !r2.notes.some((x) => x.sg === i5) || !r2.notes.some((x) => x.sg === 0)) fail(tag, 'the own card on the table: the notes are on stacks ' + r2.notes.map((x) => x.sg) + ', want none on 九九九 (' + i9 + ', under the card) and one on 五五 and 一二三');
      // the same card while it still flies in from the fan (飞牌: 100 ms on 最快, longer when the browser is slow to start it): the page leaves out the same notes, and arrCheck must
      // weigh them against the place where the card comes to rest, not the place the flight has it at that moment (the daily run of Dec 19 read a whole game in WebKit mid-flight
      // and wanted a note the page rightly left out). Here the flight is held still at its start, 260 px left and 120 px down, as flyGo2 starts it (a translate before the card's turn)
      await pg.evaluate('(()=>{const e=document.querySelector("#stage .s.cur"),a=e.animate([{transform:"translate(-260px,120px) "+e.style.transform},{transform:"translate(0px,0px) "+e.style.transform}],{duration:10000});a.pause();e.classList.add("fly")})()');
      const r4 = await read(); arrCheck(tag, 'the own card on the table, still flying in', r4, lay);
      if (r4.notes.some((x) => x.sg === i9) || !r4.notes.some((x) => x.sg === i5)) fail(tag, 'the own card on the table, still flying in: the notes are on stacks ' + r4.notes.map((x) => x.sg) + ', want none on 九九九 (' + i9 + ') and one on 五五');
      await pg.evaluate('document.getAnimations().forEach((a)=>a.cancel());G.cur=null;render()'); const r3 = await read(); if (!r3.notes.some((x) => x.sg === i9)) fail(tag, 'the own card gone from the table: 九九九 has no note'); }
  }
  // a real finger (Chromium): a sideways drag moves the card and plays nothing; an upward swipe plays
  if (isPhone && name === 'chromium') {
    let lay = arrL(ARR_LAY[sizes[0]]); await set({ hand: handOf(lay), lay, pend: true });
    const cdp = await ctx.newCDPSession(pg), touch = async (pts, hold) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts[0]] }); for (const p of pts.slice(1)) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] }); await pg.waitForTimeout(16); } if (hold) { await pg.waitForTimeout(hold); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pts[pts.length - 1]] }); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await pg.waitForTimeout(80); };
    const a = await ptOf(2, 0), b = await spot(3), line = (p, q, n) => Array.from({ length: n + 1 }, (_, i) => ({ x: p.x + (q.x - p.x) * i / n, y: p.y + (q.y - p.y) * i / n }));
    await touch(line(a, b, 10)); r = await read(); arrCheck(tag, 'a finger dragged 七 onto 八', r, STK.layMove(lay, 2, 0, { stack: 3 }).lay); if (r.played.length) fail(tag, 'a sideways drag played a card');
    lay = r.layU;
    // 五 (the first of 五五, taken 60 px under its head): slips of 25 px
    { const top5 = await ptOf(1, 0), p5 = { x: top5.x, y: top5.y + 60 * r.k }, same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
      for (const [dx, dy, hold, want] of [[25, 0, 0, 'sel'], [-25, 0, 0, 'sel'], [0, 25, 0, 'sel'], [18, 18, 0, 'sel'], [0, -25, 0, ''], [18, -18, 0, ''], [25, 0, 380, 'move']]) {
        await set({ hand: handOf(lay), lay, pend: true }); await touch(line(p5, { x: p5.x + dx, y: p5.y + dy }, 2), hold); r = await read(); const x = 'a finger on 五 that slipped ' + dx + ', ' + dy + ' px' + (hold ? ' and stayed down ' + hold + ' ms' : '');
        if (r.played.length) fail(tag, x + ': played ' + JSON.stringify(r.played));
        if (want === 'move' ? same(r.lay, lay) || r.sel : !same(r.lay, lay) || (want === 'sel' ? !(r.sel && r.sel.t === 4 && r.sel.g === 1 && r.mv) : !!(r.sel || r.mv))) fail(tag, x + ': the fan is ' + arrS(r.lay) + ', selected ' + JSON.stringify(r.sel) + ', held ' + JSON.stringify(r.mv) + ', want ' + (want === 'move' ? 'the card moved' : want ? 'the card selected, nothing moved' : 'nothing'));
      }
      await set({ hand: handOf(lay), lay, pend: true }); }
    const c = await ptOf(0, 0); await touch(line(c, { x: c.x, y: c.y - 150 }, 12)); r = await read();
    if (r.played.join() !== '0') fail(tag, 'a finger swiped 一 up: played ' + JSON.stringify(r.played)); arrCheck(tag, 'a finger swiped 一 up', r, STK.layMove(lay, 0, 0, { gap: 0 }).err ? lay.map((g, i) => (i ? g : g.slice(1))) : null);
  }
  // 5. any layout: random hands (the dealer of the deep stack gate) and random moves, read after every few
  let seed = 20261208 + w; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  let worst = 1e9, seen = 0, most = 0;
  for (const hand of dealHands(7331 + w, sizes, isPhone ? 8 : 12)) {
    let lay = stacksOf(hand); const cards = []; hand.forEach((n, t) => { for (let i = 0; i < n; i++) cards.push(t); });
    for (let round = 0; round < 3; round++) {
      for (let i = 0; i < 12; i++) { const g = Math.floor(rnd() * lay.length), k = Math.floor(rnd() * lay[g].length), m = rnd() < 0.5 ? STK.layMove(lay, g, k, { stack: Math.floor(rnd() * lay.length) }) : STK.layMove(lay, g, k, { gap: Math.floor(rnd() * (lay.length + 1)) }); if (!m.err) lay = m.lay; }
      await set({ hand: cards, lay, pend: round === 1 });
      const v = await pg.evaluate(VIS('null')); worst = Math.min(worst, v.minArea);
      if (v.hidden || v.minArea < ARR_MIN) fail(tag, 'random layout ' + arrS(lay) + ': ' + v.hidden + ' card(s) cannot be hit, the smallest has ' + v.minArea + ' px² (want ' + ARR_MIN + ')');
      if (round === 2) { const g = Math.floor(rnd() * lay.length); await pg.evaluate(`U.mv={g:${g},k:0};render()`); }          // a card held: its note and the notes beside it are gone
      r = await read(); arrCheck(tag, 'random layout ' + arrS(lay), r, lay); seen++; most = Math.max(most, lay.length);
    }
  }
  console.log(tag, JSON.stringify({ layouts: seen, mostStacks: most, minTapArea: worst }));
  await ctx.close();
}
// whole games with 自动理牌 off: before each play, and now and then while the others play, some random moves with the buttons, the mouse and the keys
// Not while U.flipHid: a seat has just flipped a card it must 偎 / 提, the page did not redraw for it (io.event), so G.cur is that flip while the table still shows the
// last drawing, where the player's own discard may lie on the foot of the notes and hide some. arrCheck reads G.cur and would want those notes. The 偎 / 提 redraws at once.
async function arrangeGames(browser, w, h, isPhone, mode, seed0, ARR_ROUNDS) {
  const name = browser.browserType().name(), tag = name + ' 理牌 games ' + (isPhone ? 'phone ' + w + 'x' + h : 'desktop') + (mode === 'qidong' ? '' : ' ' + mode);
  const ctx = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.addInitScript(`(()=>{let s=${seed0};Math.random=()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296};try{localStorage.setItem('hnzp.arrange.v1','manual')}catch(e){}})()`);
  await pg.goto(URL); await pg.waitForTimeout(300);
  const press = (sel) => (isPhone ? pg.tap(sel) : pg.click(sel)), read = () => pg.evaluate(ARR_READ);
  if (mode !== 'qidong') await press('[data-mode=' + mode + ']');
  await press('[data-act=start]'); await pg.evaluate('U.fast=true');
  let seed = seed0 * 7 + w; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  let rounds = 0, plays = 0, moves = 0, tried = 0, idle = 0;
  const ptOf = (g, k) => pg.evaluate(VIS(`document.querySelector('#stage .fan [data-g="${g}"][data-k="${k}"]')`));
  const ptTry = (g, k) => ptOf(g, k).catch(() => null);          // a random move while the others play: the table may be redrawn or a tile may fly over the card just now
  const sub = (a, b) => { let j = 0; for (const g of a) { for (; j < b.length; j++) { let p = 0; for (const t of b[j]) if (p < g.length && g[p] === t) p++; if (p === g.length) break; } if (j++ >= b.length) return false; } return true; };          // a is b with cards struck out
  const move = async () => {
    const r = await read(); if (r.auto || !r.lay.length || r.pending === null && rnd() < 0.5) return;
    const g = Math.floor(rnd() * r.lay.length), k = Math.floor(rnd() * r.lay[g].length), how = rnd(); tried++;
    if (how < 0.4) { const p = await ptTry(g, k); if (!p) return; if (isPhone) await pg.touchscreen.tap(p.x, p.y); else if (!(r.sel && r.sel.g === g && r.sel.k === k)) await pg.mouse.click(p.x, p.y); await pg.waitForTimeout(isPhone ? 20 : 520); if ((await pg.evaluate('!!U.mv'))) { const sel = '#stage [data-act=arr-' + (rnd() < 0.5 ? 'l' : 'r') + ']'; await (isPhone ? pg.tap(sel, { timeout: 1000 }) : pg.click(sel, { timeout: 1000 })).catch(() => {}); } }          // (the table may have moved on: then the button is off or under the result page)
    else if (how < 0.8) { const p = await ptTry(g, k); if (!p) return; const at = rnd() * (r.lay.length + 0.6) - 0.8, s = await pg.evaluate(`(()=>{const f=document.querySelector('#stage .fan').getBoundingClientRect(),n=U.lay.length,a=(${at}-(n-1)/2)*(fanStep(n)||9.5)*Math.PI/180;return {x:f.left+(300+290*Math.sin(a))*U.k,y:f.top+((U.phone?330:364)-290*Math.cos(a))*U.k}})()`);
      await pg.mouse.move(p.x, p.y); await pg.mouse.down(); await pg.mouse.move(p.x + (s.x >= p.x ? 14 : -14), p.y + 3, { steps: 2 }); await pg.mouse.move(s.x, s.y, { steps: 3 }); await pg.mouse.up(); }
    else { await pg.focus('#stage .fan [data-g="' + g + '"][data-k="' + k + '"]').catch(() => {}); await pg.keyboard.press(rnd() < 0.5 ? 'ArrowLeft' : 'ArrowRight'); }
    await pg.waitForTimeout(20);
    const q = await read(); if (JSON.stringify(q.lay) !== JSON.stringify(r.lay)) moves++;
  };
  for (let i = 0; i < 900 && rounds < ARR_ROUNDS; i++) {
    const st = await state(pg);
    if (st === 'result') { rounds++; if (rounds < ARR_ROUNDS) await press('[data-act=next]'); }
    else if (st === 'discard') {
      for (let j = 0; j < 3; j++) await move();
      const r = await read(); if ((await state(pg)) !== 'discard' || r.ov) continue;
      arrCheck(tag, 'play ' + plays, r);
      const can = r.btn.filter((b) => !/\bnp\b/.test(b.cls)), b = can[Math.floor(rnd() * can.length)], p = await ptOf(b.g, b.k), L0 = r.lay.map((g) => g.slice()); L0[b.g].splice(b.k, 1);
      if (plays % 3 === 1) { const o = await arrOut(pg, p, 400); await pg.mouse.move(p.x, p.y); await pg.mouse.down(); await pg.mouse.move((p.x + o.x) / 2, (p.y + o.y) / 2, { steps: 4 }); await pg.mouse.move(o.x, o.y, { steps: 4 }); await pg.mouse.up(); }
      else if (isPhone) { await pg.touchscreen.tap(p.x, p.y); await pg.tap('[data-act=play]'); }
      else { if (!(r.sel && r.sel.g === b.g && r.sel.k === b.k)) { await pg.mouse.click(p.x, p.y); await pg.waitForTimeout(520); } const p2 = await ptOf(b.g, b.k); await pg.mouse.click(p2.x, p2.y); }
      await pg.waitForTimeout(60);
      if ((await state(pg)) === 'discard') fail(tag, 'play ' + plays + ' (' + CARD_NAMES[b.t] + ') did not go through');
      else { const q = await read(); if (q.started && !sub(q.lay, L0.filter((g) => g.length)) && q.btn.length < r.btn.length) fail(tag, 'play ' + plays + ' of ' + CARD_NAMES[b.t] + ': cards that stayed moved, ' + arrS(r.lay) + ' -> ' + arrS(q.lay)); }
      plays++;
    }
    else if (st === 'hu' || st === 'peng') { if (rnd() < 0.5) await move(); await press('[data-act=' + st + ']'); }
    else if (st === 'pao') await press('[data-act=pao]');
    else if (st === 'chi') { await move(); await press('[data-act=chi]'); if (await pg.evaluate('U.chooser')) await press('[data-plan="0"]'); }
    else if (idle++ % 4 === 0) { await move(); const r = await read(); if (r.started && !r.auto && !r.ov && !r.flipHid) arrCheck(tag, 'while the others play', r); }          // (not under the result page)
    await pg.waitForTimeout(80);
  }
  if (rounds < ARR_ROUNDS) fail(tag, 'only finished ' + rounds + ' round(s); game stuck?');
  if (moves < 5 * ARR_ROUNDS) fail(tag, 'only ' + moves + ' of ' + tried + ' random moves changed the layout');
  console.log(tag, JSON.stringify({ rounds, plays, movesTried: tried, movesDone: moves }));
  await ctx.close();
}
const ARR_PHONES = [[320, 568], [375, 620], [390, 844], [430, 932]];
// ARR_MODE=qidong|lengjiang: only that rule set's pass and the whole game played on it (the seeds are written out per window and per game, so each half tests what it does in the full run).
// ARR_QUICK does not look at it. Any other value stops the run: it would run nothing and still say "passed".
const ARR_MODES = ['qidong', 'lengjiang'];
const ARR_MODE = process.env.ARR_MODE || '';
if (ARR_MODE && ARR_MODES.indexOf(ARR_MODE) < 0) { console.error('ARR_MODE=' + ARR_MODE + ' is no rule set of the 理牌 checks. The rule sets: ' + ARR_MODES.join(', ')); process.exit(1); }
async function arrangeChecks(browser) {
  if (process.env.ARR_QUICK) { await arrangeStep(browser, 375, 620, true, 'qidong'); await arrangeStep(browser, 1280, 800, false, 'lengjiang'); return; }          // ARR_QUICK=1 ONLY=arrange: one phone and the desktop, to try a change quickly
  if (!process.env.ARR_GAMES) for (const mode of ARR_MODES) { if (ARR_MODE && mode !== ARR_MODE) continue; for (const [w, h] of ARR_PHONES) await arrangeStep(browser, w, h, true, mode); await arrangeStep(browser, 1280, 800, false, mode); }
  // whole games: one round of 祁东 on a phone and two of 冷江 on the desktop (the desktop is where a note lay on the player's own card). Four games of two rounds each made this
  // part 6 minutes of the CI's ui job; ARR_GAMES=1 ONLY=arrange runs only these
  if (!ARR_MODE || ARR_MODE === 'qidong') await arrangeGames(browser, 375, 620, true, 'qidong', 11, 1);
  if (!ARR_MODE || ARR_MODE === 'lengjiang') await arrangeGames(browser, 1280, 800, false, 'lengjiang', 14, 2);
}
// ---- window.__app (ONLY=facade): the way browser checks read the page and press its buttons (facade.js) --------------------------------------
// state() agrees with the page (the screen, the rule set and switches on the start page, the hand on the table, the question's buttons, the result page), is plain JSON,
// and answer() / act() / pick() play a whole hand to the result page and on into the next through the page's own buttons. One phone and the desktop, each rule set on both.
// A question is answered so that every kind of answer is used: 胡 / 碰 / 跑 yes, 吃 the last way (through the box when there are several), the last card that may be played.
const FACADE_DOM = `(()=>{const s=__app.state(),st=document.getElementById('stage'),on=(sel)=>[...st.querySelectorAll(sel)].filter((b)=>!b.disabled);
const pure=(v)=>v===null||typeof v==='string'||typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v))||(Array.isArray(v)?v.every(pure):!!v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype&&Object.values(v).every(pure));
return {s,json:pure(s),start:!!st.querySelector('[data-act=start]'),saves:!!st.querySelector('[data-act=sv-close]'),
next:!!st.querySelector('.ov [data-act=next]'),mode:(st.querySelector('[data-mode][aria-pressed=true]')||{}).dataset,
cap:(st.querySelector('[data-act=cap]')||{textContent:''}).textContent.replace(/\\D/g,''),sw:Object.fromEntries(['fang','must','ming','paoauto','multi'].map((k)=>[k,(st.querySelector('[data-act='+k+']')||{getAttribute:()=>null}).getAttribute('aria-checked')])),
fan:st.querySelectorAll('.fan button').length,cards:on('.fan button').map((b)=>+b.dataset.t),acts:on('[data-act]').map((b)=>b.dataset.act),plans:st.querySelectorAll('[data-plan]').length,deck:(st.textContent.match(/剩\\s*(\\d+)\\s*张/)||[])[1]}})()`;
async function facadeOne(browser, mode, w, h, isPhone) {
  const tag = browser.browserType().name() + ' facade ' + (isPhone ? 'phone ' : 'desktop ') + w + 'x' + h + ' ' + mode;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: isPhone, hasTouch: isPhone });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(300);
  const look = () => pg.evaluate(FACADE_DOM);
  let d = await look();
  if (!d.json) fail(tag, 'state() is not plain JSON');
  if (d.s.screen !== 'start' || !d.start) fail(tag, 'start page: state says ' + d.s.screen + ', the 开始 button is ' + (d.start ? '' : 'not ') + 'there');
  if (d.s.phone !== isPhone) fail(tag, 'state().phone is ' + d.s.phone);
  if (d.s.ask || d.s.hand || d.s.players.length || d.s.result) fail(tag, 'start page: state has table fields ' + JSON.stringify(d.s));
  // the rule set and its switches
  await pg.evaluate((m) => __app.pick(m), mode); d = await look();
  if (d.s.mode !== mode || !d.mode || d.mode.mode !== mode) fail(tag, 'pick: state says ' + d.s.mode + ', the page ' + (d.mode && d.mode.mode));
  if (d.s.seats !== ENGINE_MODES[mode].n) fail(tag, 'seats: ' + d.s.seats);
  const swDom = (x) => ({ fang: x.sw.fang, must: x.sw.must, ming: x.sw.ming, pao: x.sw.paoauto, multi: x.sw.multi });
  for (const flip of [null, 'ming']) {
    if (flip) { await pg.evaluate((a) => __app.act(a), flip); d = await look(); }
    const dom = swDom(d);
    if (d.cap !== (d.s.switches.cap ? String(d.s.switches.cap) : '')) fail(tag, '放炮封顶: state ' + d.s.switches.cap + ', page ' + d.cap);
    for (const k of Object.keys(dom)) if (dom[k] !== null && dom[k] !== String(d.s.switches[k])) fail(tag, 'switch ' + k + (flip ? ' after ' + flip : '') + ': state ' + d.s.switches[k] + ', page ' + dom[k]);
  }
  await pg.evaluate("__app.act('ming')");          // back to the rule set's own 打明跑
  let threw = await pg.evaluate("(()=>{try{__app.act('no-such-button');return false}catch(e){return true}})()");
  if (!threw) fail(tag, 'act() of a button that is not there did not throw');
  threw = await pg.evaluate("(()=>{try{__app.answer(0);return false}catch(e){return true}})()");
  if (!threw) fail(tag, 'answer() with nothing asked did not throw');
  await pg.evaluate("__app.act('start')"); await pg.evaluate("__app.act('fast')");          // 快 (the address) → 最快
  d = await look();
  if (d.s.screen !== 'table' || d.s.mode !== mode || !d.s.rules || d.s.round !== 1 || !d.s.fastest) fail(tag, 'after start: ' + JSON.stringify({ screen: d.s.screen, mode: d.s.mode, round: d.s.round, fastest: d.s.fastest }));
  const SEAL = { hu: 'hu', peng: 'peng', pao: 'pao', chi: 'chi' }, asked = {}, bad = {};
  const once = (k, what) => { if (!bad[k]) fail(tag, what); bad[k] = 1; };
  let results = 0, chooser = 0, last = null, deckSeen = 0;
  // at least two hands, and on until the player has played a card and the page has shown 剩 N 张 (a hand can end before the player is asked anything:
  // a win at the deal, or a computer winning on the first cards), at most 8
  const enough = () => results >= 2 && asked.discard && deckSeen;
  for (let i = 0; i < 16000 && !enough() && results < 8; i++) {
    d = await look(); const s = d.s;
    if (!d.json) once('json', 'state() is not plain JSON at the table');
    if (s.screen === 'result') {
      if (!d.next) once('next', 'state says result but the page has no 下一局 button');
      if (!s.result || (s.result.type === 'win' && !s.result.winners.length)) once('res', 'result page: ' + JSON.stringify(s.result));
      if (s.ask) once('resask', 'result page: a question in state');
      results++; last = s.result;
      if (!enough() && results < 8) {
        await pg.evaluate("__app.act('next')"); await pg.waitForTimeout(100);
        const n = (await look()).s; if (n.screen !== 'table' || n.round === s.round) fail(tag, 'next: ' + n.screen + ', round ' + n.round + ' after round ' + s.round);
      }
      continue;
    }
    if (s.screen !== 'table') { once('scr', 'state says ' + s.screen + ' during a hand'); break; }
    if (d.next) once('nonext', 'state says table but the result page is shown');
    const inHand = s.hand.reduce((a, b) => a + b, 0);
    if (d.fan !== inHand || s.players[0].cards !== inHand) once('fan', 'the hand: state ' + inHand + ' cards (' + s.players[0].cards + '), the page ' + d.fan);
    if (d.deck != null && +d.deck !== s.deck) once('deck', 'the deck: state ' + s.deck + ', the page ' + d.deck);
    const a = s.ask;
    if (!a) { await pg.waitForTimeout(30); continue; }
    if (s.flying) await pg.waitForTimeout(30);
    asked[a.type] = (asked[a.type] || 0) + 1;
    // what reaches the game: the answer is caught on its way (U.pending.resolve) and compared with what answer() was given
    await pg.evaluate("(()=>{const p=U.pending;window.__got=undefined;if(!p)return;const r=p.resolve;p.resolve=(v)=>{window.__got=JSON.stringify(v===undefined?null:v);r(v)}})()");
    const k = asked[a.type];
    let want;
    if (a.type === 'discard') {
      const may = a.options.slice().sort((x, y) => x - y).join(), on = [...new Set(d.cards)].sort((x, y) => x - y).join();
      if (s.autoArrange && may !== on) once('opts', 'the cards that may be played: state ' + may + ', enabled on the page ' + on);
      const t = a.options[k % a.options.length]; want = t;
      await pg.evaluate((x) => __app.answer(x), t);
    } else {
      if (d.acts.indexOf(SEAL[a.type]) < 0 && !(a.type === 'hu' && s.lizhi)) once('seal' + a.type, 'asked ' + a.type + ' but its button is not enabled (' + d.acts.join() + ')');
      if (a.type === 'chi') {
        if (!a.options.length) once('plans', 'asked 吃 with no ways in state');
        if (a.options.length > 1) chooser++;
        const x = k % 3 === 0 && a.options.length === 1 ? null : a.options.length - 1; want = x === null ? null : a.options[x];
        await pg.evaluate((y) => __app.answer(y), x);
      } else { const y = a.type === 'hu' || k % 3 !== 0; want = y; await pg.evaluate((z) => __app.answer(z), y); }   // 胡 always (a hand must end), 碰 跑 now and then 过
    }
    const got = await pg.evaluate('window.__got');
    if (got !== undefined && got !== JSON.stringify(want)) once('got' + a.type, 'answer(' + a.type + ') gave the game ' + got + ', not ' + JSON.stringify(want));
    if (got === undefined && !s.lizhi) once('gotnone' + a.type, 'answer(' + a.type + ') did not answer the question that was asked');
    if (d.deck != null) deckSeen++;
    const after = (await look()).s.ask;
    if (after && JSON.stringify(after) === JSON.stringify(a) && a.type !== 'discard') once('ans' + a.type, 'answer(' + a.type + ') left the same question');
  }
  if (results < 2) fail(tag, 'the facade did not play two hands to the result page (' + results + ', asked ' + JSON.stringify(asked) + ')');
  if (!asked.discard) fail(tag, 'no card was played through answer()');
  if (!deckSeen) fail(tag, 'the page never showed 剩 N 张: the deck was not compared');
  // the hands were saved (本地存档): opened again, the start page has the way into the list of saved games, and back
  await pg.reload(); await pg.waitForTimeout(300);
  d = await look();
  if (d.s.screen !== 'start' || !d.start) fail(tag, 'opened again: state says ' + d.s.screen);
  await pg.evaluate("__app.act('sv-open')"); d = await look();
  if (d.s.screen !== 'saves' || !d.saves) fail(tag, 'saves: state says ' + d.s.screen + ', the list is ' + (d.saves ? '' : 'not ') + 'there');
  await pg.evaluate("__app.act('sv-close')"); d = await look();
  if (d.s.screen !== 'start' || !d.start || d.saves) fail(tag, 'back from the saves: state says ' + d.s.screen);
  console.log(tag, JSON.stringify({ results, asked, chooser, last: last && { type: last.type, winners: last.winners } }));
  await ctx.close();
}
async function facadeChecks(browser) {
  for (const mode of ['qidong', 'lengjiang']) { await facadeOne(browser, mode, 390, 700, true); await facadeOne(browser, mode, 1280, 800, false); }
}

// ---- 本地存档 (ONLY=saves) ---------------------------------------------------------------------------------------------
// The game is saved by itself into localStorage (hnzp.saves.v1) each time the player is asked for a card and when a round has ended; the start page then has 继续上次的牌局 and 存档.
// On 320×568, 375×620 and the desktop, 祁东 and 冷江 (one of them with 手动理牌):
//  - nothing saved: the start page has no row and no key is written by opening it;
//  - in the middle of a round, with a card moved to another stack and 立直 on: the page is loaded again → the row is there, says the rule set and the round, lies inside the panel clear of the
//    title, the rule sets and the buttons, can be hit, and the page scrolls no further than SV_MORE stage px more than without a save (desktop: no more at all) → 继续 → the game is
//    what it was (every hand, meld, discard, the deck in its order, dealer, round, scores, 过胡 / 臭牌 marks, whose turn, the cards that can be played, 立直 and 自动胡, the stacks as the player
//    laid them, the cards of the fan as drawn) → a card is played and the game goes on;
//  - on the result page: loaded again → 继续 → the same result page, word for word → 下一局 deals the next round;
//  - the list: ten slots (one broken, one with markup for a name): ten rows, the full note, the broken one says 读不了 and has only 删除, the markup is drawn as text; 删除 asks for a second tap
//    (a tap elsewhere takes the question back), 改名 with the button and with Enter, 继续 from a copy; nothing is wider than the panel, 返回 is in view;
//  - 保存并退出: with ten slots it says so and stays; with nine it makes the tenth and goes back to the start page; the armed bar of the phone stays inside its 480;
//  - broken stores (not JSON, another version, wrong shapes, a slot whose cards do not add up, a result with markup in it): the page opens without an error and a game can be started;
//  - localStorage that throws, and one that is full: the game is played, nothing is saved, the table says so once.
const SV_KEY = 'hnzp.saves.v1', SV_MORE = 100;
const SV_STATE = `(()=>{const P=G.players;return JSON.stringify({mode:G.mode.id,sw:[G.huDiscard,G.mustHuDiscard,G.mingPao,G.paoAuto,G.multiHu,G.xing,G.scoring],dealer:G.dealer,round:G.round,matches:G.matches,nDiscards:G.nDiscards,deck:G.deck,cur:G.cur,
players:P.map((p)=>({score:p.score,total:p.total,hand:p.hand,melds:p.melds,discards:p.discards,noChi:[...p.noChi].sort(),noPeng:[...p.noPeng].sort(),passedHu:p.passedHu,dead:p.dead,mingpao:p.mingpao,played:p.played})),
pending:U.pending&&[U.pending.type,U.pending.opts],lizhi:U.lizhi&&[U.lizhi.sig,U.lizhi.auto],auto:U.auto,lay:U.auto?null:U.lay,result:U.result&&U.result.type,
fan:[...document.querySelectorAll('#stage .fan button')].map((b)=>b.dataset.g+'.'+b.dataset.k+'.'+b.dataset.t).join(' '),pills:[...document.querySelectorAll('#stage .pill')].map((e)=>e.textContent).join('|')})})()`;
const SV_ROW = `(()=>{const p=document.querySelector('#stage .panel'),sb=p.querySelector('.spb'),row=p.querySelector('.svr'),R=(e)=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}};
const max=sb.scrollHeight-sb.clientHeight;if(!row)return {row:false,max:max/1,k:U.k};const c=row.querySelector('.svc'),o=row.querySelector('[data-act=sv-open]'),start=p.querySelector('[data-act=start]');
const hits=(a,b)=>a&&b&&a.l<b.r-0.5&&b.l<a.r-0.5&&a.t<b.b-0.5&&b.t<a.b-0.5;const rr=R(row),T=(e)=>{const g=document.createRange();g.selectNodeContents(e);return R(g)},others=[T(p.querySelector('h1')),T(p.querySelector('h1+p')),R(p.querySelector('.modes'))];      // the words of the title and of the line under it (their boxes are as wide as the panel), the box of the rule sets
const hit=(e)=>{if(!e)return false;const r=e.getBoundingClientRect(),h=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);return !!h&&(h===e||e.contains(h))};
return {row:true,max,k:U.k,cont:c?c.textContent:null,open:o?o.textContent:null,inPanel:rr.l>=R(sb).l-0.5&&rr.r<=R(sb).r+0.5,over:others.filter((x)=>hits(rr,x)).length,kidsOver:hits(c&&R(c),o&&R(o)),area:[c?R(c).w*R(c).h:null,o?R(o).w*R(o).h:null],hit:[hit(c),hit(o)],
start:(()=>{const r=R(start);return r.t>=0&&r.b<=innerHeight+0.5&&hit(start)})(),wide:[sb.scrollWidth,sb.clientWidth],doc:[document.documentElement.scrollWidth,innerWidth]}})()`;
const SV_LIST = `(()=>{const p=document.querySelector('#stage .panel.sv');if(!p)return null;const pr=p.getBoundingClientRect(),back=p.querySelector('[data-act=sv-close]').getBoundingClientRect();
return {rows:[...p.querySelectorAll('.svi')].map((e)=>({bad:e.classList.contains('bad'),name:(e.querySelector('.svt b')||{}).textContent,line:(e.querySelector('.svt small')||{}).textContent,acts:[...e.querySelectorAll('button')].map((b)=>b.dataset.act.replace(/-\\d+$/,'')+':'+b.textContent).join(' '),input:!!e.querySelector('input')})),
full:!!p.querySelector('.svf'),msg:(p.querySelector('.svm')||{}).textContent||'',wide:[...p.querySelectorAll('*')].filter((e)=>{const r=e.getBoundingClientRect();return r.width&&(r.right>pr.right+0.5||r.left<pr.left-0.5)}).length,
small:[...p.querySelectorAll('button')].filter((b)=>{const r=b.getBoundingClientRect();return r.width*r.height<1400}).length,imgs:document.querySelectorAll('#stage img, #stage script').length,xss:!!window.__xss,
back:back.top>=0&&back.bottom<=innerHeight+0.5,inStage:pr.left>=-0.5&&pr.right<=innerWidth+0.5&&pr.top>=-0.5&&pr.bottom<=innerHeight+0.5,stored:(()=>{try{return JSON.parse(localStorage.getItem(${JSON.stringify(SV_KEY)})).slots.map((x)=>x.id+'='+x.name)}catch(e){return null}})()}})()`;
async function savesStep(browser, w, h, isPhone, mode, manual) {
  const name = browser.browserType().name(), tag = name + ' saves ' + (isPhone ? 'phone ' + w + 'x' + h : 'desktop') + ' ' + mode + (manual ? ' 手动理牌' : '');
  const ctx = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  const press = (sel) => (isPhone ? pg.tap(sel) : pg.click(sel)), load = async () => { await pg.reload(); await pg.waitForTimeout(250); };
  const stored = () => pg.evaluate((k) => localStorage.getItem(k), SV_KEY), pickMode = async () => { if (mode !== 'qidong') { await press('[data-mode=' + mode + ']'); await pg.waitForTimeout(40); } };
  // plays for the player until `until` says stop: 吃, 碰 and 跑 whenever asked (a card is only played after one of them, or as the dealer), 过 to a win, the first card that can be played; on a result page: 下一局
  // (the computers' waits are cut to a thirtieth for it: SPEEDS is the page's own table of waits, and nothing is stored by changing it here)
  const play = async (until) => {
    await pg.evaluate(`U.fast=false;U.speed='fast';SPEEDS.fast=0.03`);
    for (const t0 = Date.now(); Date.now() - t0 < 90000;) {
      const s = await pg.evaluate(`(()=>{const p=U.pending;return {t:U.result?'result':p?p.type:'',round:G.round,played:G.players[0].played||0,melds:G.players[0].melds.length}})()`);
      if (until(s)) return s;
      if (s.t === 'result') await pg.evaluate('U.next()'); else if (s.t === 'discard') await pg.evaluate('U.pending.resolve(U.pending.opts[0])'); else if (s.t) await pg.evaluate(`U.pending.resolve(U.pending.type==='chi'?U.pending.plans[0]:U.pending.type!=='hu')`);
      await pg.waitForTimeout(15);
    }
    fail(tag, 'the game did not get where the check wanted it'); return null;
  };
  await pg.goto(URL); await pg.waitForTimeout(300);
  const row0 = await pg.evaluate(SV_ROW);
  if (row0.row || (await stored()) !== null) fail(tag, 'a page nobody played on has the row of saves, or wrote the key: ' + JSON.stringify([row0.row, await stored()]));
  if (manual) await pg.evaluate(`setAuto(false)`);
  await pickMode(); await press('[data-act=start]');
  if ((await stored()) !== null && !(await pg.evaluate(`!!(U.pending&&U.pending.type==='discard')`))) fail(tag, 'something was saved before the player was asked for a card');
  await play((s) => s.t === 'discard' && s.melds >= 1 && s.played >= 1);
  // the player's own doing while the card is chosen: a card into another stack (手动理牌), 立直 on with 自动胡 off
  // (the first move that leaves the hand other than the automatic stacks: one that happens to give them back would check nothing, and the deal is random)
  if (manual) await pg.evaluate(`(()=>{const a=JSON.stringify(stacksOf(G.players[0].hand));for(let g=0;g<U.lay.length;g++)for(let i=0;i<U.lay[g].length;i++)for(const to of [{gap:0},{stack:U.lay.length-1},{gap:U.lay.length},{stack:0}]){const r=layMove(U.lay,g,i,to);if(!r.err&&JSON.stringify(r.lay)!==a){U.lay=r.lay;render();return}}})()`);
  await pg.evaluate(`(()=>{U.lizhi={sig:'3,13',auto:false};render()})()`);
  const before = await pg.evaluate(SV_STATE), b0 = JSON.parse(before);
  if (manual && JSON.stringify(b0.lay) === JSON.stringify(await pg.evaluate('stacksOf(G.players[0].hand)'))) fail(tag, 'the check did not move a card to another stack');
  // ---- loaded again in the middle of a round
  await load();
  const row = await pg.evaluate(SV_ROW);
  await pg.screenshot({ path: path.join(OUT, name + '-saves-start-' + w + 'x' + h + '-' + mode + '.png') });
  if (!row.row || !row.cont || row.cont.indexOf('继续上次的牌局') !== 0) fail(tag, 'after loading the page again the start page has no 继续上次的牌局: ' + JSON.stringify(row));
  else {
    const want = ENGINE_MODES[mode].name + ' 第 ' + b0.round + ' 局';
    if (row.cont.indexOf(want) < 0 || !/\d\d-\d\d \d\d:\d\d/.test(row.cont) || row.cont.indexOf('我 ' + (mode === 'qidong' && b0.players[0].score > 0 ? '+' : '') + b0.players[0].score) < 0) fail(tag, '继续上次的牌局 must say the rule set, the round, the scores and the time: "' + row.cont + '", want "' + want + '"');
    if (row.open !== '存档（1）') fail(tag, 'the way into the list reads "' + row.open + '", want 存档（1）');
    if (!row.inPanel || row.over || row.kidsOver) fail(tag, 'the row of saves leaves the panel or lies on the title, the rule sets or itself: ' + JSON.stringify([row.inPanel, row.over, row.kidsOver]));
    if (!row.hit[0] || !row.hit[1] || row.area.some((a) => a < 2200)) fail(tag, '继续 and 存档 must be hit and at least 2200 px² each: ' + JSON.stringify([row.hit, row.area.map(Math.round)]));
    if (!row.start) fail(tag, 'with the row of saves the 开始 button is out of view or covered');
    if (row.wide[0] > row.wide[1] || row.doc[0] > row.doc[1]) fail(tag, 'the start page with the row of saves scrolls sideways: ' + JSON.stringify([row.wide, row.doc]));
    // how much further the page scrolls than without a save (same page, same hint state, the store taken away and put back)
    await pickMode(); const withRow = (await pg.evaluate(SV_ROW)).max, keep = await stored();
    await pg.evaluate((k2) => localStorage.removeItem(k2), SV_KEY); await load(); await pickMode(); const bare = (await pg.evaluate(SV_ROW)).max;
    await pg.evaluate(([k2, v]) => localStorage.setItem(k2, v), [SV_KEY, keep]); await load();
    console.log('    ' + tag + ': the start page scrolls ' + bare + ' px without a save, ' + withRow + ' px with one (stage px)');
    if (withRow - bare > (isPhone ? SV_MORE : 0)) fail(tag, 'the row of saves makes the start page scroll ' + (withRow - bare) + ' stage px further (' + bare + ' → ' + withRow + '), limit ' + (isPhone ? SV_MORE : 0));
  }
  await press('[data-act=sv-cont]'); await pg.waitForTimeout(300);
  const after = await pg.evaluate(SV_STATE);
  if (after !== before) { const a = JSON.parse(after), diff = Object.keys(b0).filter((key) => JSON.stringify(a[key]) !== JSON.stringify(b0[key])); fail(tag, 'after 继续 the game is not what it was: ' + diff.map((key) => key + ' ' + JSON.stringify(b0[key]).slice(0, 160) + ' → ' + JSON.stringify(a[key]).slice(0, 160)).join('; ')); }
  await pg.screenshot({ path: path.join(OUT, name + '-saves-resumed-' + w + 'x' + h + '-' + mode + '.png') });
  await pg.evaluate('U.lizhi=null');
  // ---- 保存并退出: the armed bar, a copy is made, the start page is back
  // the first tap on 换玩法: every chip of the top bar stays where it was (a second tap meant for one of them lands on it), the chip turns red, and the line under the bar says
  // 再点一次「换玩法」就换 and offers 保存并退出, inside the stage and clear of every chip that was there before
  // where each chip is laid out: the 1 px press offset of a chip still :active (button.chip:active, style.css) left out; the redraw keeps the tapped chip (morph.js), and Chromium's
  // touch emulation leaves it :active after the tap
  const CHIPS = `[...document.querySelectorAll('#stage button.chip')].filter((e)=>['autoarr','fast','menu'].indexOf(e.dataset.act)>=0).map((e)=>{const t=e.style.cssText;e.style.transition='none';e.style.transform='none';const r=e.getBoundingClientRect();e.style.cssText=t;return [e.dataset.act,e.textContent,Math.round(r.left*2)/2,Math.round(r.top*2)/2,Math.round(r.right*2)/2,Math.round(r.bottom*2)/2]})`;
  const chips0 = await pg.evaluate(CHIPS);
  await press('[data-act=menu]'); await pg.waitForTimeout(60);
  const bar = await pg.evaluate(`(()=>{const q=document.querySelector('#stage [data-act=svquit]');if(!q)return null;const d=q.closest('.mdrop'),st=document.getElementById('stage').getBoundingClientRect(),r=q.getBoundingClientRect(),m=document.querySelector('#stage [data-act=menu]');
const before=${JSON.stringify(chips0)},hit=before.filter((c)=>Math.min(r.right,c[4])-Math.max(r.left,c[2])>0.5&&Math.min(r.bottom,c[5])-Math.max(r.top,c[3])>0.5).map((c)=>c[0]);
return {text:q.textContent,say:d?d.textContent.replace(q.textContent,''):null,inStage:r.left>=st.left-0.5&&r.right<=st.right+0.5&&r.top>=st.top-0.5&&r.bottom<=st.bottom+0.5,hit,area:r.width*r.height,menu:m.textContent,red:getComputedStyle(m).backgroundColor,chips:${CHIPS}}})()`);
  if (!bar || bar.text !== '保存并退出' || bar.say !== '再点一次「换玩法」就换' || bar.menu !== '换玩法' || bar.red !== 'rgb(200, 64, 42)') fail(tag, 'after one tap on 换玩法 the line under the bar must say 再点一次「换玩法」就换 and offer 保存并退出, the chip turned red: ' + JSON.stringify(bar));
  else {
    const fa = chips0.filter((c) => c[0] === 'fast').map((c) => (c[4] - c[2]) * (c[5] - c[3]))[0];
    if (!bar.inStage || bar.hit.length || !(bar.area >= fa - 1)) fail(tag, '保存并退出 must be inside the stage, no smaller than the 速度 chip (' + fa + ' px²), and on no chip that was in the bar before: ' + JSON.stringify([bar.inStage, bar.hit, bar.area]));
    if (JSON.stringify(bar.chips.map((c) => [c[0]].concat(c.slice(2)))) !== JSON.stringify(chips0.map((c) => [c[0]].concat(c.slice(2))))) fail(tag, 'the chips of the top bar moved when 换玩法 was tapped once: ' + JSON.stringify(chips0) + ' → ' + JSON.stringify(bar.chips));
  }
  if (bar) { await press('[data-act=svquit]'); await pg.waitForTimeout(350); }
  const st1 = await pg.evaluate(`({started:U.started,row:${SV_ROW}})`), ids1 = JSON.parse(await stored()).slots.map((x) => x.name);
  if (st1.started || st1.row.open !== '存档（2）' || ids1.length !== 2 || ids1[1] !== ENGINE_MODES[mode].name + ' 第 ' + b0.round + ' 局') fail(tag, '保存并退出 must make a named copy and go back to the start page: ' + JSON.stringify([st1.started, st1.row.open, ids1]));
  // ---- a new game at 第 1 局 that has not asked the player for a card yet: 保存并退出 must not copy the 'auto' slot, which is still the game left before (PR #42 review)
  { const fresh = await pg.evaluate((k2) => { const n0 = JSON.parse(localStorage.getItem(k2)).slots.length; document.querySelector('#stage [data-act=start]').click(); const asked = !!(U.pending && U.pending.type === 'discard'); svQuit();
      return { asked, n0, n1: JSON.parse(localStorage.getItem(k2)).slots.length, msg: U.msg, started: U.started }; }, SV_KEY);
    if (!fresh.asked && (fresh.n1 !== fresh.n0 || !fresh.started || fresh.msg !== '这一局还没有能存的进度：等轮到你打牌时再存')) fail(tag, '保存并退出 right after 开始 copied the game left before, or said nothing: ' + JSON.stringify(fresh));
    await load(); }
  // ---- 开始 while the 'auto' slot holds a game: that game is kept as the slot 'prev' (开新局之前的牌局), one such slot only, not when a copy of it is on the list already,
  // not when the list is full; taking it up swaps it with the running game; a renamed 'prev' is a slot of its own; taking up any other slot keeps the running game as 'prev'
  { const before = await stored(), autoA = JSON.parse(before).slots.find((x) => x.id === 'auto');
    const ids = () => stored().then((t) => JSON.parse(t).slots), gidOf = (sl, id) => { const x = sl.find((y) => y.id === id); return x ? x.data.gid : null; };
    const fresh = async () => { await load(); await pickMode(); await press('[data-act=start]'); await play((q) => q.t === 'discard'); };
    const goList = async (name) => { await load(); await press('[data-act=sv-open]'); await pg.waitForTimeout(60); const L = await pg.evaluate(SV_LIST), i = L ? L.rows.findIndex((x) => x.name === name) : -1;
      if (i < 0) { fail(tag, 'the list must show ' + name + ': ' + JSON.stringify(L && L.rows.map((x) => x.name))); return false; } await press('[data-act=sv-go-' + i + ']'); await pg.waitForTimeout(300); return true; };
    await pg.evaluate(([k2, g]) => localStorage.setItem(k2, JSON.stringify({ v: 1, slots: [g, { id: 'sdup', name: '同一刻的副本', t: g.t, data: g.data }] })), [SV_KEY, autoA]);
    await fresh(); const s1 = await ids(), gB = gidOf(s1, 'auto');
    if (s1.length !== 2 || s1.some((x) => x.id === 'prev') || gB === autoA.data.gid) fail(tag, '开始 must not keep a game whose copy of the same moment is on the list: ' + JSON.stringify(s1.map((x) => x.id)));
    await fresh(); const s2 = await ids(), p2 = s2.filter((x) => x.id === 'prev'), gC = gidOf(s2, 'auto');
    if (p2.length !== 1 || p2[0].data.gid !== gB || gC === gB) fail(tag, '开始 must keep the game left as 开新局之前的牌局: ' + JSON.stringify(s2.map((x) => x.id + ':' + x.data.gid)));
    await fresh(); const s3 = await ids(), p3 = s3.filter((x) => x.id === 'prev'), gD = gidOf(s3, 'auto');
    if (p3.length !== 1 || p3[0].data.gid !== gC || s3.length !== s2.length) fail(tag, 'a second 开始 must put the game just left in place of the older 开新局之前的牌局: ' + JSON.stringify(s3.map((x) => x.id + ':' + x.data.gid)));
    if (await goList('开新局之前的牌局')) {
      const s4 = await ids(), on = await pg.evaluate('({started:U.started,gid:U.gid})');
      if (!on.started || on.gid !== gC || gidOf(s4, 'auto') !== gC || gidOf(s4, 'prev') !== gD || s4.length !== s3.length) fail(tag, '继续 on 开新局之前的牌局 must swap it with the running game: ' + JSON.stringify([on, s4.map((x) => x.id + ':' + x.data.gid)]));
    }
    // 改名 makes it a slot of its own: the next 开始 leaves it alone
    await load(); await press('[data-act=sv-open]'); await pg.waitForTimeout(60);
    { const L = await pg.evaluate(SV_LIST), i = L ? L.rows.findIndex((x) => x.name === '开新局之前的牌局') : -1;
      if (i < 0) fail(tag, 'after 继续 on it, the game that was running must be 开新局之前的牌局 in the list'); else await press('[data-act=sv-ren-' + i + ']'); await pg.waitForTimeout(40); await pg.fill('#stage .svin', '留着的那局'); await press('[data-act=sv-ok-' + i + ']'); await pg.waitForTimeout(60); }
    await fresh(); const s5 = await ids(), kept = s5.find((x) => x.name === '留着的那局'), gE = gidOf(s5, 'auto');
    if (!kept || kept.id === 'prev' || kept.data.gid !== gD || gidOf(s5, 'prev') !== gC) fail(tag, 'a renamed 开新局之前的牌局 must stay, and the game left goes into a new one: ' + JSON.stringify(s5.map((x) => x.id + ':' + x.name + ':' + x.data.gid)));
    // 继续 on another slot keeps the running game
    if (await goList('留着的那局')) { const s6 = await ids(); if (gidOf(s6, 'auto') !== gD || gidOf(s6, 'prev') !== gE) fail(tag, '继续 on a saved copy must keep the running game as 开新局之前的牌局: ' + JSON.stringify(s6.map((x) => x.id + ':' + x.data.gid))); }
    // 继续 on an older copy of the running game itself keeps the later moment of it
    if (await goList('同一刻的副本')) {
      const p0 = await pg.evaluate('G.players[0].played||0'); await pg.evaluate('U.pending.resolve(U.pending.opts[0])'); await play((q) => q.t === 'discard' && q.played > p0);
      const later = (await ids()).find((x) => x.id === 'auto');
      if (await goList('同一刻的副本')) { const s8 = await ids(), pv = s8.find((x) => x.id === 'prev');
        if (!pv || pv.data.gid !== autoA.data.gid || pv.t !== later.t) fail(tag, '继续 on an older copy of the running game must keep its later moment as 开新局之前的牌局: ' + JSON.stringify(s8.map((x) => x.id + ':' + x.t))); }
    }
    // a full list: 开始 keeps nothing more
    await pg.evaluate(([k2, g]) => { const st = JSON.parse(localStorage.getItem(k2)); st.slots = st.slots.filter((x) => x.id !== 'prev'); let i = 0; while (st.slots.length < 10) { const c = JSON.parse(JSON.stringify(g)); c.id = 'full' + i++; c.name = '满' + i; c.data.gid = 'z' + i; st.slots.push(c); } localStorage.setItem(k2, JSON.stringify(st)); }, [SV_KEY, autoA]);
    const g0 = gidOf(await ids(), 'auto'); await fresh(); const s7 = await ids();
    if (s7.length !== 10 || s7.some((x) => x.id === 'prev') || gidOf(s7, 'auto') === g0) fail(tag, 'with ten slots 开始 must keep no 开新局之前的牌局 and still save the new game: ' + JSON.stringify(s7.map((x) => x.id)));
    await pg.evaluate(([k2, v]) => localStorage.setItem(k2, v), [SV_KEY, before]); await load();
    // a slot the page cannot draw: 继续 on the start page and in the list say so where the player looks
    await pg.evaluate(([k2, v]) => localStorage.setItem(k2, v), [SV_KEY, before]); await load();
    const fl = await pg.evaluate(() => { const d0 = draw; draw = () => { draw = d0; throw new Error('test'); }; document.querySelector('#stage [data-act=sv-cont]').click(); const m = document.querySelector('#stage .svr .svm'); return { started: U.started, line: m ? m.textContent : null }; });
    if (fl.started || !fl.line || fl.line.indexOf('读不了') < 0) fail(tag, '继续 that fails must say so under the row of saves: ' + JSON.stringify(fl));
    await pg.evaluate(([k2, v]) => localStorage.setItem(k2, v), [SV_KEY, before]); await load(); await press('[data-act=sv-open]'); await pg.waitForTimeout(60);
    const fg = await pg.evaluate(() => { const d0 = draw; draw = () => { draw = d0; throw new Error('test'); }; document.querySelector('#stage [data-act=sv-go-1]').click(); const m = document.querySelector('#stage .svm'); return { list: !!U.sv, line: m ? m.textContent : null }; });
    if (!fg.list || fg.line !== '这份存档读不了') fail(tag, '继续 in the list that fails must keep the list open and say so: ' + JSON.stringify(fg));
    await pg.evaluate(([k2, v]) => localStorage.setItem(k2, v), [SV_KEY, before]); await load(); }
  // ---- the copy is taken up from the list, a card is played, the round is played out; on the result page the page is loaded again
  await press('[data-act=sv-open]'); await pg.waitForTimeout(60); await press('[data-act=sv-go-1]'); await pg.waitForTimeout(300);
  const again = JSON.parse(await pg.evaluate(SV_STATE));
  for (const key of ['deck', 'players', 'pending', 'dealer', 'round', 'fan']) if (key !== 'fan' || !manual) if (JSON.stringify(again[key]) !== JSON.stringify(b0[key])) fail(tag, 'the copy taken up from the list differs in ' + key);
  await play((s) => s.t === 'result');
  const res0 = await pg.evaluate(`({text:document.querySelector('#stage .ov .panel').innerText,state:${SV_STATE}})`), endSlot = JSON.parse(await stored()).slots.find((x) => x.id === 'auto');
  await load();
  const rowEnd = await pg.evaluate(SV_ROW);
  if (!rowEnd.cont || rowEnd.cont.indexOf('局打完') < 0) fail(tag, 'a save taken on the result page must say the round is over: ' + JSON.stringify(rowEnd.cont));
  await press('[data-act=sv-cont]'); await pg.waitForTimeout(300);
  const res1 = await pg.evaluate(`({text:(document.querySelector('#stage .ov .panel')||{}).innerText,state:${SV_STATE}})`);
  if (res1.text !== res0.text) fail(tag, 'after 继续 the result page is not the one that was there:\n' + res0.text + '\n→\n' + res1.text);
  if (res1.state !== res0.state) fail(tag, 'after 继续 on the result page the game is not what it was');
  await pg.screenshot({ path: path.join(OUT, name + '-saves-result-' + w + 'x' + h + '-' + mode + '.png') });
  const r0 = JSON.parse(res0.state).round;
  await press('[data-act=next]'); const nx = await play((s) => s.round > r0 && (s.t === 'discard' || s.t === 'result'));
  if (!nx) fail(tag, '下一局 after 继续 on the result page did not deal the next round');
  // ---- the list with ten slots: one broken, one with markup for a name
  const good = JSON.parse(await stored()).slots.find((x) => x.id === 'auto');
  const ten = await pg.evaluate(([k2, g]) => {
    const slots = [g]; for (let i = 1; i < 10; i++) { const c = JSON.parse(JSON.stringify(g)); c.id = 's' + i; c.name = i === 3 ? '<img src=x onerror="window.__xss=1">' : '第' + i + '份'; c.t = g.t - i * 3600000; slots.push(c); }
    slots[5].data.game.players[0].hand[0] = 4; slots[5].data.game.players[0].hand[1] = 4; slots[5].data.game.players[0].hand[2] = 4;
    localStorage.setItem(k2, JSON.stringify({ v: 1, slots })); return slots.length;
  }, [SV_KEY, good]);
  await load(); await pg.waitForTimeout(100);
  if ((await pg.evaluate(SV_ROW)).open !== '存档（' + ten + '）') fail(tag, 'ten slots: the start page does not say 存档（10）');
  await press('[data-act=sv-open]'); await pg.waitForTimeout(80);
  let L = await pg.evaluate(SV_LIST);
  await pg.screenshot({ path: path.join(OUT, name + '-saves-list-' + w + 'x' + h + '-' + mode + '.png') });
  if (!L || L.rows.length !== 10) fail(tag, 'the list must have ten rows: ' + JSON.stringify(L && L.rows.length));
  else {
    if (!L.full) fail(tag, 'with ten slots the list must say it is full');
    if (!L.rows[5].bad || L.rows[5].line.indexOf('读不了') < 0 || L.rows[5].acts !== 'sv-del:删除') fail(tag, 'a slot whose cards do not add up must read 读不了 and have only 删除: ' + JSON.stringify(L.rows[5]));
    if (L.rows.filter((x) => x.bad).length !== 1) fail(tag, 'only the broken slot may read 读不了: ' + JSON.stringify(L.rows.map((x) => x.bad)));
    if (L.rows[0].acts !== 'sv-go:继续 sv-del:删除' || L.rows[1].acts !== 'sv-go:继续 sv-ren:改名 sv-del:删除') fail(tag, 'the buttons of a slot: ' + JSON.stringify([L.rows[0].acts, L.rows[1].acts]));
    if (L.rows[3].name !== '<img src=x onerror="' || L.imgs || L.xss) fail(tag, 'a name with markup must be drawn as text (20 characters of it): ' + JSON.stringify([L.rows[3].name, L.imgs, L.xss]));
    if (L.wide || !L.back || !L.inStage || L.small) fail(tag, 'the list: ' + L.wide + ' element(s) wider than the panel, 返回 in view: ' + L.back + ', panel inside the screen: ' + L.inStage + ', buttons under 1400 px²: ' + L.small);
    // 删除: the first tap asks, a tap on another button takes the question back, the second tap deletes
    await press('[data-act=sv-del-5]'); await pg.waitForTimeout(40); L = await pg.evaluate(SV_LIST);
    if (L.rows.length !== 10 || L.rows[5].acts !== 'sv-del:再点一次：删除' || L.stored.length !== 10) fail(tag, 'the first tap on 删除 must only ask: ' + JSON.stringify(L.rows[5]));
    await press('[data-act=sv-ren-2]'); await pg.waitForTimeout(40); await press('[data-act=sv-no-2]'); await pg.waitForTimeout(40); L = await pg.evaluate(SV_LIST);
    if (L.rows[5].acts !== 'sv-del:删除' || L.rows.length !== 10) fail(tag, 'a tap elsewhere must take the 删除 question back');
    await press('[data-act=sv-del-5]'); await pg.waitForTimeout(40); await press('[data-act=sv-del-5]'); await pg.waitForTimeout(60); L = await pg.evaluate(SV_LIST);
    if (L.rows.length !== 9 || L.stored.length !== 9 || L.stored.some((x) => x.indexOf('s5=') === 0) || L.full) fail(tag, 'the second tap on 删除 must delete that slot and no other: ' + JSON.stringify(L.stored));
    // 改名: with the button, and with Enter; an empty name changes nothing
    await press('[data-act=sv-ren-1]'); await pg.waitForTimeout(40); await pg.fill('#stage .svin', '周末那一局'); await press('[data-act=sv-ok-1]'); await pg.waitForTimeout(60);
    await press('[data-act=sv-ren-2]'); await pg.waitForTimeout(40); await pg.fill('#stage .svin', '回车改的名'); await pg.press('#stage .svin', 'Enter'); await pg.waitForTimeout(60);
    await press('[data-act=sv-ren-4]'); await pg.waitForTimeout(40); await pg.fill('#stage .svin', '   '); await press('[data-act=sv-ok-4]'); await pg.waitForTimeout(60);
    L = await pg.evaluate(SV_LIST);
    if (L.rows[1].name !== '周末那一局' || L.rows[2].name !== '回车改的名' || L.stored[1] !== 's1=周末那一局' || L.stored[2] !== 's2=回车改的名' || L.stored[4] !== 's4=第4份' || L.rows.some((x) => x.input)) fail(tag, '改名: ' + JSON.stringify([L.rows.map((x) => x.name), L.stored]));
    await press('[data-act=sv-close]'); await pg.waitForTimeout(40);
    if (!(await pg.evaluate(SV_ROW)).row || await pg.evaluate('!!U.sv')) fail(tag, '返回 must bring the start page back');
  }
  // ---- ten slots: 保存并退出 says so and stays; the game goes on
  await pg.evaluate(([k2, g]) => { const s = JSON.parse(localStorage.getItem(k2)); while (s.slots.length < 10) { const c = JSON.parse(JSON.stringify(g)); c.id = 'x' + s.slots.length; s.slots.push(c); } localStorage.setItem(k2, JSON.stringify(s)); }, [SV_KEY, good]);
  await load(); await press('[data-act=sv-cont]'); await pg.waitForTimeout(250); await play((s) => s.t === 'discard');
  await press('[data-act=menu]'); await pg.waitForTimeout(40); await press('[data-act=svquit]'); await pg.waitForTimeout(300);
  const fullMsg = await pg.evaluate(`({started:U.started,msg:U.msg,n:JSON.parse(localStorage.getItem(${JSON.stringify(SV_KEY)})).slots.length,box:[...document.querySelectorAll('#stage [aria-live]')].some((e)=>e.textContent.indexOf('10 份')>=0)})`);
  if (!fullMsg.started || fullMsg.n !== 10 || !fullMsg.box) fail(tag, 'with ten slots 保存并退出 must say so on the table, save nothing more and stay in the game: ' + JSON.stringify(fullMsg));
  // ---- broken stores: the page opens, says nothing, a game can be played and is saved over them
  const BADS = ['not json', '{"v":2,"slots":[]}', '{"v":1,"slots":"x"}', '[]', 'null', '{"v":1,"slots":[null,3,{"id":"auto"},{"id":"<b>"},{"id":"auto","data":{"game":{"v":1}}}]}',
    // a result page with markup where the name of a meld is looked up
    (() => { const x = JSON.parse(JSON.stringify(endSlot)), r = x.data.ui.result; if (r.type === 'win') r.h.groups[0].kind = '<img src=x onerror="window.__xss=1">'; else r.type = '<img src=x onerror="window.__xss=1">'; return JSON.stringify({ v: 1, slots: [x] }); })(),
    (() => { const x = JSON.parse(JSON.stringify(endSlot)); x.data.ui.result = null; return JSON.stringify({ v: 1, slots: [x] }); })()];
  // (the slot those two are made from is a good one: it is the one the result page was taken up from above)
  for (const raw of BADS) {
    await pg.evaluate(([k2, v]) => localStorage.setItem(k2, v), [SV_KEY, raw]); await load();
    const r = await pg.evaluate(`({row:${SV_ROW},panel:!!document.querySelector('#stage .panel.sp [data-act=start]'),xss:!!window.__xss})`);
    if (!r.panel || r.row.cont || r.xss) fail(tag, 'a broken store (' + raw.slice(0, 40) + ') must leave the start page as it is, without 继续: ' + JSON.stringify(r.row.cont));
    if (r.row.row) { await press('[data-act=sv-open]'); await pg.waitForTimeout(40); const l = await pg.evaluate(SV_LIST); if (!l || l.rows.some((x) => !x.bad) || l.xss || l.imgs) fail(tag, 'a broken store (' + raw.slice(0, 40) + '): every slot must read 读不了: ' + JSON.stringify(l && l.rows)); await press('[data-act=sv-close]'); }
  }
  await pickMode(); await press('[data-act=start]'); await play((s) => s.t === 'discard' && s.played >= 1);
  const healed = await pg.evaluate(`(()=>{const s=JSON.parse(localStorage.getItem(${JSON.stringify(SV_KEY)}));return [s.v,s.slots.length,s.slots[0].id,!!svOpen(s.slots[0])]})()`);
  if (healed.join() !== '1,1,auto,true') fail(tag, 'a game played over a broken store must save itself as the one good slot: ' + healed.join());
  const keys = await pg.evaluate('Object.keys(localStorage).sort().join()');
  if (keys.split(',').some((key) => [SV_KEY, 'hnzp.speed.v1', 'hnzp.arrange.v1', 'hnzp.tutorial.v1'].indexOf(key) < 0)) fail(tag, 'the page wrote a key nobody knows: ' + keys);
  await ctx.close();
  console.log('  ' + tag + ': checked');
}
// localStorage that throws (private mode) and one that takes nothing (full): the game is played, nothing is saved, the table says so once
async function savesNoStore(browser, w, h, isPhone, how) {
  const name = browser.browserType().name(), tag = name + ' saves ' + (isPhone ? 'phone ' + w + 'x' + h : 'desktop') + ' ' + how;
  const ctx = await browser.newContext(isPhone ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  await ctx.addInitScript(how === 'no localStorage' ? () => { const bad = () => { throw new Error('storage disabled'); }; Object.defineProperty(window, 'localStorage', { get: bad }); }
    : () => { Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); }; });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(300);
  if ((await pg.evaluate(SV_ROW)).row) fail(tag, 'the start page has the row of saves');
  await (isPhone ? pg.tap('[data-act=start]') : pg.click('[data-act=start]')); await pg.evaluate(`U.speed='fast';SPEEDS.fast=0.03`);
  const notes = [];
  for (let i = 0, turns = 0; i < 2500 && turns < 3; i++) {
    const t = await pg.evaluate(`U.result?'result':U.pending?U.pending.type:''`);
    if (t === 'discard') { turns++; notes.push(await pg.evaluate(`(()=>{const e=document.querySelector('#stage .svw');return e?e.textContent:''})()`)); await pg.evaluate('U.pending.resolve(U.pending.opts[0])'); }
    else if (t === 'result') await pg.evaluate('U.next()'); else if (t) await pg.evaluate(`U.pending.resolve(U.pending.type==='chi'?null:false)`);
    await pg.waitForTimeout(15);
  }
  if (notes.length !== 3 || notes[0].indexOf('存不了') < 0 || notes[1] || notes[2]) fail(tag, 'the table must say once, at the first card the player is asked for, that the game cannot be saved: ' + JSON.stringify(notes));
  await pg.reload(); await pg.waitForTimeout(250);
  if ((await pg.evaluate(SV_ROW)).row || !(await pg.evaluate(`!!document.querySelector('#stage [data-act=start]')`))) fail(tag, 'after loading again the start page must be there, without a save');
  await ctx.close();
  console.log('  ' + tag + ': checked');
}
async function savesChecks(browser) {
  await savesStep(browser, 320, 568, true, 'qidong', true);
  if (process.env.SAVES_QUICK) { await savesNoStore(browser, 375, 620, true, 'no localStorage'); return; }          // SAVES_QUICK=1: one phone only, for calibrating the checks against a broken copy of the page
  await savesStep(browser, 375, 620, true, 'lengjiang', false);
  await savesStep(browser, 1280, 800, false, 'lengjiang', true);
  await savesStep(browser, 1280, 800, false, 'qidong', false);
  await savesNoStore(browser, 375, 620, true, 'no localStorage');
  await savesNoStore(browser, 1280, 800, false, 'a full localStorage');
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
  if (process.env.PAO_ONLY) {            // PAO_ONLY=1 node test/ui.js: only the 跑牌自己决定 checks
    for (const name of (process.env.BROWSERS || 'chromium').split(',')) { const browser = await pw[name].launch(); await paoChecks(browser, name); await browser.close(); }
    console.log(fails.length ? '\n' + fails.length + ' failure(s):\n' + fails.join('\n') : '\n跑牌自己决定 checks passed'); process.exit(fails.length ? 1 : 0);
  }
  if (process.env.HUWHY_ONLY) {            // HUWHY_ONLY=1 node test/ui.js: only the reason line under the 吃 / 碰 question
    for (const name of (process.env.BROWSERS || 'chromium').split(',')) { const browser = await pw[name].launch(); await huWhyChecks(browser); await browser.close(); }
    console.log(fails.length ? '\n' + fails.length + ' failure(s):\n' + fails.join('\n') : '\n胡不了的理由 checks passed'); process.exit(fails.length ? 1 : 0);
  }
  if (process.env.RING_ONLY) {            // RING_ONLY=1 node test/ui.js: only the focus rings of the start page
    for (const name of (process.env.BROWSERS || 'chromium').split(',')) { const browser = await pw[name].launch(); for (const [w, h] of PHONES) await tabRings(browser, name, w, h, true); await tabRings(browser, name, 1280, 800, false); await browser.close(); }
    console.log(fails.length ? '\n' + fails.length + ' failure(s):\n' + fails.join('\n') : '\nstart page focus ring checks passed'); process.exit(fails.length ? 1 : 0);
  }
  if (process.env.GEOM_ONLY) {            // GEOM_ONLY=1 node test/ui.js: only the geometry of the pages with the most Chinese on them (the start page in every state, the result pages); test/ui-notrim.js runs it with the squeeze of punctuation off
    for (const name of (process.env.BROWSERS || 'chromium').split(',')) { const browser = await pw[name].launch(); for (const [w, h] of GEOM_PHONES) { await startSwitches(browser, name, w, h, true, true); await resultPages(browser, name, w, h, true); } await startSwitches(browser, name, 1280, 800, false, true); await resultPages(browser, name, 1280, 800, false); await browser.close(); }
    console.log(fails.length ? '\n' + fails.length + ' failure(s):\n' + fails.join('\n') : '\ngeometry checks passed'); process.exit(fails.length ? 1 : 0);
  }
  const ONLY = (process.env.ONLY || '').split(',').filter(Boolean), SHARD = process.env.SHARD || '', LATE = ['pao', 'speed', 'huwhy', 'chi', 'facade', 'lizhi', 'curside', 'fly', 'arrange', 'multi', 'ring', 'saves'], LAST = ['arrange', 'multi', 'ring', 'saves'],
    shardOf = (k) => (k === 'land' || k === 'turned' ? '4' : LAST.indexOf(k) >= 0 ? '3' : LATE.indexOf(k) >= 0 ? '2' : '1'), part = (k) => (!ONLY.length || ONLY.indexOf(k) >= 0) && (!SHARD || SHARD === shardOf(k));      // SHARD: test/ui-1.js to ui-4.js (CI jobs)      // ONLY=dealer,melds: just those parts
  { // a name in ONLY that is no part of this run (a typo) would run nothing and still say "passed": stop instead. The names are read from the if (part('...')) lines below
    const PARTS = [], re = /^\s*if \(part\('([a-z]+)'\)\)/gm, src = fs.readFileSync(__filename, 'utf8'); let m; while ((m = re.exec(src))) PARTS.push(m[1]);
    const unknown = ONLY.filter((k) => PARTS.indexOf(k) < 0);
    if (unknown.length || (process.env.ONLY && !ONLY.length)) { console.error('ONLY=' + process.env.ONLY + ': ' + (unknown.length ? 'unknown part(s) ' + unknown.join(', ') : 'names no part') + '. The parts of this run: ' + PARTS.join(', ')); process.exit(1); }
  }
  for (const name of (process.env.BROWSERS || 'chromium').split(',')) {
    const browser = await pw[name].launch();
    if (part('start')) { for (const [w, h] of PHONES) await startSwitches(browser, name, w, h, true); await startSwitches(browser, name, 1280, 800, false); }
    if (part('dealer')) {
      for (const [w, h] of PHONES) await dealer(browser, 'qidong', w, h, true);
      await dealer(browser, 'qidong', 1280, 800, false);
      for (const [w, h] of PHONES_3P) await dealer(browser, 'lengjiang', w, h, true);
      await dealer(browser, 'lengjiang', 1280, 800, false);
    }
    if (part('phone')) for (const [w, h] of PHONES) await phone(browser, name, w, h, 'qidong');
    if (part('deep')) await deepGates(browser, name);
    if (part('desktop')) await desktop(browser, name, 'qidong');
    if (part('zimo')) { await zimo(browser, 390, 700, true); await zimo(browser, 1280, 800, false); }
    if (part('results')) { for (const [w, h] of PHONES) await resultPages(browser, name, w, h, true); await resultPages(browser, name, 1280, 800, false); }
    if (part('lengjiang')) for (const mode of MODES_3P) {
      if (mode === 'lengjiang') { for (const [w, h] of [[320, 568], [360, 640], [375, 620], [430, 932]]) await buPages(browser, name, w, h, true); await buPages(browser, name, 1280, 800, false); }
      for (const [w, h] of PHONES_3P) await phone(browser, name, w, h, mode);
      await desktop(browser, name, mode);
      if (mode === 'lengjiang') { await settleFlow(browser, name, 390, 700); await huangSentence(browser, name); }
    }
    if (part('melds')) { await melds(browser, 390, 700, true); await melds(browser, 1280, 800, false); }
    if (part('pao')) await paoChecks(browser, name);
    if (part('speed')) await speedChecks(browser, name);
    if (part('faces')) await facesChecks(browser, name);
    if (part('huwhy')) await huWhyChecks(browser);
    if (part('chi')) await chiChecks(browser);
    if (part('facade')) await facadeChecks(browser);
    if (part('lizhi')) await lizhiChecks(browser);
    if (part('curside')) await cursideChecks(browser);
    if (part('fly')) await flyChecks(browser);
    if (part('land')) await require('./ui-land.js').land(browser, name, { URL, OUT, fail, COLLECT_WINS, MH, MH_PLAY, RESULT_STRESS });      // a phone held sideways: test/ui-land.js
    if (part('turned')) await require('./ui-land.js').land(browser, name, { URL, OUT, fail, COLLECT_WINS, MH, MH_PLAY, RESULT_STRESS }, true);      // the same on an upright phone, the table turned by the 横屏 button
    if (part('arrange')) await arrangeChecks(browser);
    if (part('multi')) { for (const [w, h] of [[320, 568], [375, 620], [430, 932]]) await multiPages(browser, name, w, h, true); await multiPages(browser, name, 1280, 800, false); }
    if (part('saves')) await savesChecks(browser);
    if (part('ring')) { for (const [w, h] of PHONES) await tabRings(browser, name, w, h, true); await tabRings(browser, name, 1280, 800, false); }
    await browser.close();
  }
  if (fails.length) { console.log('\n' + fails.length + ' failure(s):\n' + fails.join('\n')); process.exit(1); }
  console.log('\nall browser checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
