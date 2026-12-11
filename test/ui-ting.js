// Browser checks for the 听牌 hint (tingHtml in ting.js, Game.ting in engine.js).
//  1. A hand-built position whose answer is worked out by hand: which hand card is marked, what the box says
//     before a card is picked, after picking a card that leaves a waiting hand and one that does not, and which
//     wait is ringed when a card lands on the table.
//  1b. A flip that its flipper must 偎/提 itself (a hidden pair, or a 偎 already on its table) is offered to nobody else: it must
//     not be ringed, and the real engine must not ask me to win on it; the same flip by a seat without that is ringed and asked.
//     That only holds for ANOTHER seat's FLIP: my own flip comes to me first (a hand-built case: a pair of 八 in my hand and 八 is what I wait for),
//     and a discard is offered to me whatever its owner has on its table; both are ringed and the engine asks.
//  1c. What the box says for each way a wait can win (仅自摸, 仅别家翻, 仅打出, 仅翻出, 别家翻不胡, 仅别家, no label, 差N胡, 过胡), from entries written out
//     here (Game.ting is replaced by them), so the words cannot drift from the ways without a test saying so.
//  2. Layout: the fullest box (eight cards, every one tagged) on a crowded table, in every state of the box, on
//     every phone size and on the desktop table: no overlap with anything else, nothing outside the stage.
//  3. Real games: at every discard the marks and the box agree with the engine, the box after playing a card
//     equals the preview shown before, every win offered on a card on the table was a ringed wait, and every ring on a card
//     that appears is followed by the win being offered to me, unless another seat wins first.
//  4. 冷江 (three players, scored by 放炮罚, 15 胡息 to win, 20 cards): the fullest box on its table at the tightest phone and on the desktop, and a real game
//     with the same checks as in 3; and 1, 1b and 1c again on its table (the tightest phone and the desktop), from the position POSITION_3P, worked out by hand as well.
//  5. The start-page switches: real games started with 放炮必胡 and 打明跑 flipped from the rule set's own setting by tapping them on the
//     start page (冷江: both on; 祁东: 必胡 on and 打明跑 off), with the same checks as in 3. What the page passed to the game is checked
//     first. With 放炮必胡 on a win on another seat's discard comes without a question, so a ring on a discard is then also fine when I win on
//     it, and the page must never ask me to win on such a discard.
// Usage: node test/ui-ting.js            (Chromium only)
//        BROWSERS=chromium,webkit node test/ui-ting.js
//        ONLY=position,forced,labels node test/ui-ting.js   (just these parts of the run: position, forced, labels, layout, play; in that order. A name that is not one of these
//                                                            stops the run with exit code 1 before anything is started)
//        ONLY=play TING_PLAY=plain node test/ui-ting.js     (the real games in two halves: plain, the four games on the rule sets' own settings, or switches, the eight games with
//                                                            start-page switches tapped; without TING_PLAY all twelve, as always. CI runs the halves as separate jobs: test/ui-shards.js)
// Screenshots are written to test-output/ting-*.png. Exits 1 on any failure.
const pw = require('playwright');
require('./offline.js');                   // no web fonts from the network, and a watchdog
const path = require('path'), fs = require('fs');
const URL = 'file://' + path.resolve(process.env.SITE_DIR || path.join(__dirname, '..'), 'index.html') + '?speed=fast';          // ?speed=fast: the computers' moves wait as long as they did when these tests were timed (a page nobody chose a speed on waits 1.6 times as long)
const OUT = path.resolve(__dirname, '..', 'test-output');
const PHONES = [[390, 700], [375, 620], [360, 640], [414, 760], [430, 932]];
const ROUNDS = { phone: 4, desktop: 2 };
const MODES = require('../engine.js').MODES;
const fails = [];
const fail = (where, what) => { fails.push(where + ': ' + what); console.log('  FAIL', where, what); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Card numbers: 一..十 = 0..9, 壹..拾 = 10..19.
// The position: 碰伍 and 偎三 on the table (6 胡息), in hand 二七十 四五六 捌捌 九. Only playing 九 leaves a waiting hand:
//   三 the fourth copy makes a 提 or 跑, 捌捌 is the pair                        1 left (three are in my 偎)
//   八 捌捌八                                                                   2 left (two lie in the discards)
//   伍 the fourth copy makes a 跑, but a 碰 cannot 跑 a discarded card: 仅翻出   1 left
//   捌 偎 or 碰                                                                 0 left (two in hand, two discarded)
const RESET = `(()=>{U.result=null;U.chooser=false;U.sel=null;U.pending=null;U.lastDrop=null;G.cur=null;G.round=1;G.deck=Array(30).fill(0);
for(const pl of G.players){pl.hand=Array(20).fill(0);pl.melds=[];pl.discards=[];pl.noChi=new Set();pl.noPeng=new Set();pl.passedHu=0;pl.dead=false;pl.mingpao=false;}})()`;
const POSITION = `(()=>{const P=G.players,me=P[0];[1,6,9,3,4,5,17,17,8].forEach((t)=>me.hand[t]++);
me.melds=[{kind:'peng',t:14,cards:[14,14,14],hu:3},{kind:'wei',t:2,cards:[2,2,2],hu:3}];me.discards=[5,19,10];
P[1].hand[0]=3;P[1].hand[13]=4;P[1].hand[16]=4;P[2].hand[10]=3;P[2].hand[12]=4;P[2].hand[18]=4;P[3].hand[11]=3;P[3].hand[15]=4;P[3].hand[19]=3;
P[1].discards=[7,4,17];P[2].discards=[7,1,17];P[3].discards=[0,11,3];
U.msg='轮到你';U.pending={type:'discard',opts:discardable(me),resolve(){}};render();})()`;
// The same position for 冷江 (three players, 15 胡息 to win, 20 cards a hand): the hand, 碰伍 and 偎三 are those of POSITION, and two more 吃 lie on my table, 壹贰叁 and 贰柒拾
// (6 胡息 each: 18 on the table), which makes the 20 cards and takes the hand over the 15 line. Neither 吃 holds a 三, 八, 伍 or 捌, and the discards of the fourth seat (一, 贰, 四)
// lie with the other two seats, so the waits and what is left of each are those of POSITION: 三 1, 八 2, 伍 1 (仅翻出), 捌 0. A win on 八 is 18 + 二七十 3 = 21 胡息.
const POSITION_3P = `(()=>{const P=G.players,me=P[0];[1,6,9,3,4,5,17,17,8].forEach((t)=>me.hand[t]++);
me.melds=[{kind:'peng',t:14,cards:[14,14,14],hu:3},{kind:'wei',t:2,cards:[2,2,2],hu:3},{kind:'chi',t:10,cards:[10,11,12],hu:6},{kind:'chi',t:11,cards:[11,16,19],hu:6}];me.discards=[5,19,10];
P[1].hand[0]=3;P[1].hand[13]=4;P[1].hand[15]=4;P[2].hand[12]=3;P[2].hand[16]=3;P[2].hand[18]=4;
P[1].discards=[7,4,17,0];P[2].discards=[7,1,17,11,3];
U.msg='轮到你';U.pending={type:'discard',opts:discardable(me),resolve(){}};render();})()`;
// what differs between the two tables in the checks of 1: the position, the 胡息 of a win on 八 (passing it rules 八 out), and the hand that is short of the line: 碰十 (1 胡息) with
// 四五六 叁肆伍 陆柒捌 一二 in hand completes on 三 at 4 胡息; 祁东 wants 6 (2 short), 冷江 has two more 吃 worth nothing on the table (六七八, 七八九) and wants 15 (11 short)
const TABLES = { qidong: { pos: POSITION, hu8: 9, shortMelds: "[{kind:'peng',t:9,cards:[9,9,9],hu:1}]", short: '2:4:差2胡:off' },
  lengjiang: { pos: POSITION_3P, hu8: 21, shortMelds: "[{kind:'peng',t:9,cards:[9,9,9],hu:1},{kind:'chi',t:5,cards:[5,6,7],hu:0},{kind:'chi',t:6,cards:[6,7,8],hu:0}]", short: '2:4:差11胡:off' } };
const PLAYED = (cur) => `(()=>{const me=G.players[0];if(U.pending){me.hand[8]--;me.discards.push(8);}U.pending=null;U.sel=null;const c=G.cur=${cur};
U.msg=c?(c.p?'别家':'你')+(c.src==='flip'?'从牌墩翻出':'打出')+' <b>'+cname(c.c)+'</b>':'你打出 <b>九</b>，没人要';render();})()`;
// A crowded table (five melds a seat, twenty discards) and the fullest hint the box can hold.
const CROWD = `(()=>{const P=G.players;P.forEach((pl,i)=>{pl.discards=[];for(let k=0;k<20;k++)pl.discards.push((k*7+i)%20);pl.melds=[];for(let m=0;m<5;m++)pl.melds.push({kind:m?'chi':'pao',t:m,cards:m?[m,m+1,m+2]:[0,0,0,0],hu:m?0:6});});
const me=P[0];me.hand=Array(20).fill(0);[1,1,2,3,5,5,6,8,11,12,14,15,17,18].forEach((t)=>me.hand[t]++);
const full=[3,4,7,8,12,13,16,19].map((c,i)=>({c,left:1+i%3,ways:{self:9,flip:9},ok:['self','flip'],all:false,hu:9,lack:0,passed:false}));
G.ting=()=>full;U.msg='阿祁从牌墩翻出 <b>叁</b>，没人要，落到阿祁的弃牌';})()`;
const CROWD_STATE = { wait: `(()=>{U.pending=null;U.sel=null;G.cur={p:G.players.length-1,c:12,src:'flip'};render();})()`,
  pick: `(()=>{G.cur=null;U.sel=null;U.pending={type:'discard',opts:discardable(G.players[0]),resolve(){}};render();})()`,
  sel: `(()=>{G.cur=null;U.pending={type:'discard',opts:discardable(G.players[0]),resolve(){}};render();const c=document.querySelector('.fan button:not([disabled])');U.sel={g:+c.dataset.g,k:+c.dataset.k,t:+c.dataset.t};render();})()` };
// What the box shows.
const BOX = `(()=>{const e=document.querySelector('#stage .tgp');if(!e)return null;const tx=(n)=>n?n.innerText.replace(/\\s+/g,''):'';
return {head:tx(e.querySelector('.tgh')),cells:[...e.querySelectorAll('.tgc[data-c]')].map((c)=>({c:+c.dataset.c,left:+tx(c.querySelector('b')),off:c.classList.contains('off'),now:c.classList.contains('now'),tag:tx(c.querySelector('small'))})),more:tx(e.querySelector('.tgc.more')),opts:[...e.querySelectorAll('.tgo')].map(tx),note:tx(e.querySelector('.tgn'))}})()`;
const MARKS = `[...new Set([...document.querySelectorAll('.fan .s.tg')].map((b)=>+b.dataset.t))].sort((a,b)=>a-b)`;
// the gold bar on top of a marked hand card (style.css .fan .s.tg::before): its height and colour as the browser computes them
const MARK_BAR = `(()=>{const e=document.querySelector('.fan .s.tg');if(!e)return null;const c=getComputedStyle(e,'::before');return [c.height,c.backgroundColor]})()`;
// the picture of the deck (three card backs) that the phone draws in the box's place when there is no hint; the desktop draws its deck elsewhere
const DECK_PICS = `[...document.querySelectorAll('#stage > [aria-hidden="true"]')].filter((e)=>e.querySelectorAll('.s.bk').length===3).length`;
// What the engine says: the cards that can be played to leave a waiting hand, and the hint for one of them.
const ENGINE_MARKS = `U.pending.opts.filter((t)=>(G.ting(0,t)||[]).some((w)=>w.ok.length&&w.left)).sort((a,b)=>a-b)`;
const ENGINE = (drop) => `(()=>{const ws=G.ting(0${drop == null ? '' : ',' + drop});if(!ws)return null;const cur=G.cur,forced=!!cur&&cur.src==='flip'&&cur.p!==0&&G.flipForced(cur.p,cur.c),src=cur&&!forced&&(cur.p!==0||cur.src==='flip')?(cur.p===0?'self':cur.src):null;
const row=(w)=>{const now=${drop == null}&&!!cur&&src!==null&&cur.c===w.c&&w.ok.indexOf(src)>=0;return {c:w.c,left:w.left,off:!now&&!(w.ok.length&&w.left),now,tagged:!(w.ok.length&&w.all),tag:w.ok.length?null:(w.passed?'过胡':'差'+w.lack+'胡')}};
return {legal:ws.some((w)=>w.ok.length),sum:ws.reduce((a,w)=>a+(w.ok.length?w.left:0),0),rows:ws.filter((w)=>w.ok.length).map(row).concat(ws.filter((w)=>!w.ok.length).map(row))}})()`;
// A point on hand card T that really hits that card.
const POINT = (t) => `(()=>{const e=[...document.querySelectorAll('.fan button:not([disabled])')].find((b)=>+b.dataset.t===${t});if(!e)return null;const r=e.getBoundingClientRect();
for(let y=r.top+3;y<r.bottom;y+=3)for(let x=r.left+3;x<r.right;x+=3){if(y>innerHeight-7||x<0||x>innerWidth-7)continue;const h=document.elementFromPoint(x,y),h2=document.elementFromPoint(x+6,y+6);if(h&&(h===e||e.contains(h))&&h2&&(h2===e||e.contains(h2)))return [x+3,y+3];}return null})()`;
// The box against every other region of the table.
const MEASURE = `(()=>{const st=document.getElementById('stage').getBoundingClientRect();const R=(e)=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom}};
const q=(s)=>[...document.querySelectorAll('#stage '+s)].map(R);const box=q('.tgp')[0];if(!box)return null;
const all={discards:q('[role=group]'),melds:q('.mt, .md'),pills:q('.pill'),message:q('[aria-live]:not(.tgp)'),buttons:q('.seal, .big'),tableCard:q('.s.hl:not(button)'),hand:q('.fan .s'),chips:q('.chip')};
const ov=(a,b)=>Math.max(0,Math.min(a.r,b.r)-Math.max(a.l,b.l))*Math.max(0,Math.min(a.b,b.b)-Math.max(a.t,b.t));
const hits=[];for(const k in all)all[k].forEach((r,i)=>{const o=ov(box,r);if(o>6)hits.push(k+i+':'+Math.round(o))});
const px=(sel)=>{const e=document.querySelector('#stage .tgp '+sel);return e?Math.round(parseFloat(getComputedStyle(e).fontSize)*U.k*10)/10:null};
const css=(sel)=>{const e=document.querySelector('#stage .tgp '+sel);return e?parseFloat(getComputedStyle(e).fontSize):null};
const cells=q('.tgp .tgc'),inside=cells.every((c)=>c.l>=box.l-1&&c.r<=box.r+1&&c.t>=box.t-1&&c.b<=box.b+1);
return {hits,off:box.l<st.left-1||box.r>st.right+1||box.t<st.top-1||box.b>st.bottom+1,inside,cells:cells.length,box:[box.l,box.t,box.r-box.l,box.b-box.t].map(Math.round),tilePx:px('.t'),countPx:px('.tgc b'),tagPx:px('.tgc small'),headPx:px('.tgh'),headCss:css('.tgh'),optCss:css('.tgo')}})()`;
// Another seat's flip of 八 that the flipper must 偎/提 itself, in the position of 1 with the two 八 taken off the discards (so that the
// copies add up: a hidden pair or a 偎 plus the flip is three or four). REACT lets the real engine play the flip out and says who it asked to win.
// by (default 1) puts 八 on the table the way src (default 'flip') says. The last two are NOT the forced flip of another seat and must stay ringed (and asked):
//  - a DISCARD of 八 by seat 1, whose table has a 偎 of 八 (the fourth 八 reached it as 补张): a discard is offered to the others whatever its owner holds;
//  - MY OWN flip of 八 with a pair of 八 in my hand, in the hand 二七十 四五六 八八 which waits for 八 (and 三, 伍, 捌): the engine asks me to win before it makes my 偎.
//    八 left 1 (two 八 in my hand, one on the table), 捌 left 2 (the two discarded ones), 三 and 伍 1 each; 伍 only by a flip (a 碰 cannot 跑 a discard).
const MY_PAIR = "(()=>{const me=G.players[0];me.hand=Array(20).fill(0);[1,6,9,3,4,5,7,7,8].forEach((t)=>me.hand[t]++);})();";
const FORCED = [ // what, a change to the position, who puts 八 on the table and how, the box with the card on the table, is seat 0 asked to win on it
  { what: 'seat 1 holds a pair of 八 in hand', set: 'P[1].hand[7]=2;', cells: '2:1 7:3 14:1:仅翻出 17:0:off', asked: false },
  { what: 'seat 1 has a 偎 of 八 on its table', set: "P[1].melds=[{kind:'wei',t:7,cards:[7,7,7],hu:3}];", cells: '2:1 7:0:off 14:1:仅翻出 17:0:off', asked: false },
  { what: 'seat 1 has no 八 (control)', set: '', cells: '2:1 7:3:now 14:1:仅翻出 17:0:off', asked: true },
  { what: 'seat 1 DISCARDS 八 and has a 偎 of 八 on its table', set: "P[1].melds=[{kind:'wei',t:7,cards:[7,7,7],hu:3}];", src: 'discard', cells: '2:1 7:0:now 14:1:仅翻出 17:0:off', asked: true },
  { what: 'I flip 八 myself, holding a pair of 八 and waiting for it', set: MY_PAIR, by: 0, cells: '2:1 7:1:now 14:1:仅翻出 17:2', asked: true }
];
const REACT = (by, src) => `(async()=>{const asked=[],keep=G.io;G.io={askHu:async(p)=>{asked.push(p);return false},askPeng:async()=>false,askPao:async()=>false,askChi:async()=>null,askDiscard:async(p,o)=>o[0],event:async()=>{}};
try{await G.react(${by},7,'${src}')}finally{G.io=keep}return asked})()`;
// Hooks for the real games: when a card appears (a flip, or a discard) note whether its wait is ringed in that very frame, and note every
// "win?" asked of seat 0 and every win. Checked when the games are over.
const TRACE = `(()=>{window.__tr=[];const ev=io.event,hu=io.askHu;
io.event=(type,d)=>{const r=ev(type,d);if(type==='flip'||type==='discard')__tr.push({k:'card',p:d.p,c:d.c,type,ring:!!document.querySelector('#stage .tgp .tgc.now[data-c="'+d.c+'"]')});else if(type==='win')__tr.push({k:'win',w:d.winner,src:d.src});else if(type==='deal')__tr.push({k:'deal'});return r};
io.askHu=(p,h,c)=>{if(!p)__tr.push({k:'ask',c});return hu(p,h,c)}})()`;
const state = (pg) => pg.evaluate("U.result ? 'result' : (U.pending ? U.pending.type : '')");

// sw: start-page switches to tap before 开始, by data-act ('fang', 'must', 'ming', 'paoauto'), after the rule set is chosen
const SW_FIELD = { fang: 'huDiscard', must: 'mustHuDiscard', ming: 'mingPao', paoauto: 'paoAuto' };
async function open(browser, name, w, h, phone, freeze, mode, sw) {
  const ctx = await browser.newContext(phone ? { viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  const pg = await ctx.newPage(), tag = name + ' ' + (phone ? w + 'x' + h : 'desktop') + (mode ? ' ' + mode : '') + (sw && sw.length ? ' +' + sw.join('+') : '');
  pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(400);
  if ((await pg.evaluate('U.phone')) !== phone) fail(tag, 'wrong layout for this window');
  if (mode) { if (phone) await pg.tap('[data-mode=' + mode + ']'); else await pg.click('[data-mode=' + mode + ']'); }
  for (const a of sw || []) { if (phone) await pg.tap('[data-act=' + a + ']'); else await pg.click('[data-act=' + a + ']'); }
  // freeze: the game is started through the real button but stops at its first event, so positions can be set up by hand
  if (freeze) await pg.evaluate('io.event = () => new Promise(() => {})');
  if (phone) await pg.tap('[data-act=start]'); else await pg.click('[data-act=start]');
  await pg.evaluate('U.fast = true');
  if ((await pg.evaluate('typeof G.ting')) !== 'function') fail(tag, 'Game.ting is missing');
  if (mode && (await pg.evaluate('G.mode.id')) !== mode) fail(tag, 'started the wrong rule set');
  { // every setting is the rule set's own (the engine's table gives it), the opposite for each switch tapped
    const base = MODES[mode || 'qidong'], want = { huDiscard: !!base.huDiscard, mustHuDiscard: !!base.mustHuDiscard, mingPao: !!base.mingPao, paoAuto: !!base.paoAuto };
    for (const a of sw || []) want[SW_FIELD[a]] = !want[SW_FIELD[a]];
    const got = await pg.evaluate('({huDiscard:G.huDiscard,mustHuDiscard:G.mustHuDiscard,mingPao:G.mingPao,paoAuto:G.paoAuto})');
    if (!same(got, want)) fail(tag, 'the game got ' + JSON.stringify(got) + ' from the start-page switches, expected ' + JSON.stringify(want));
  }
  return { ctx, pg, tag };
}
const hit = async (pg, phone, t) => { const pt = await pg.evaluate(POINT(t)); if (!pt) return false; if (phone) await pg.touchscreen.tap(pt[0], pt[1]); else await pg.mouse.click(pt[0], pt[1]); await pg.waitForTimeout(40); return true; };
const shot = (pg, name, w, h, what) => pg.screenshot({ path: path.join(OUT, 'ting-' + name + '-' + w + 'x' + h + '-' + what + '.png') });

// 1. the hand-built position
async function position(browser, name, w, h, phone, mode) {
  const { ctx, pg, tag } = await open(browser, name, w, h, phone, true, mode), T = TABLES[mode || 'qidong'], sfx = mode ? mode + '-' : '';
  const box = () => pg.evaluate(BOX);
  const cells = (b) => (b ? b.cells.map((c) => c.c + ':' + c.left + (c.tag ? ':' + c.tag : '') + (c.off ? ':off' : '') + (c.now ? ':now' : '')).join(' ') : 'no box');
  await pg.evaluate(RESET); await pg.evaluate(T.pos);
  let m = await pg.evaluate(MARKS); if (!same(m, [8])) fail(tag, 'marked cards should be 九 only, got ' + JSON.stringify(m));
  const bar = await pg.evaluate(MARK_BAR); if (!same(bar, ['6px', 'rgb(232, 184, 74)'])) fail(tag, 'the gold bar on the marked card should be 6px high and gold, got ' + JSON.stringify(bar));
  let b = await box();
  if (!b || b.head !== '可以听牌' || !same(b.opts, ['打九听3种4张']) || b.cells.length) fail(tag, 'box before picking: ' + JSON.stringify(b));
  if (phone && (await pg.evaluate(DECK_PICS)) !== 0) fail(tag, 'the picture of the deck is drawn although the hint box takes its place');
  await shot(pg, name, w, h, sfx + 'pick');
  if (!(await hit(pg, phone, 8))) fail(tag, 'could not hit 九');
  b = await box();
  if (!b || b.head !== '打九听牌共4张') fail(tag, 'heading after picking 九: ' + (b && b.head));
  if (cells(b) !== '2:1 7:2 14:1:仅翻出 17:0:off') fail(tag, 'waits after picking 九: ' + cells(b));
  await pg.waitForTimeout(600); await shot(pg, name, w, h, sfx + 'picked'); // let the browser's own tap highlight fade first
  if (!(await hit(pg, phone, 3))) fail(tag, 'could not hit 四');
  b = await box();
  if (!b || b.head !== '打四不听牌' || b.cells.length) fail(tag, 'box after picking 四: ' + JSON.stringify(b));
  // 九 has been played; the hand waits
  const up = (await pg.evaluate('G.players.length')) - 1;      // 上家, the last seat: 3 of four, 2 of three
  await pg.evaluate(PLAYED('null')); b = await box();
  if (!b || b.head !== '听牌共4张' || cells(b) !== '2:1 7:2 14:1:仅翻出 17:0:off') fail(tag, 'box while waiting: ' + (b && b.head) + ' / ' + cells(b));
  if ((await pg.evaluate(MARKS)).length) fail(tag, 'cards are marked when it is not my turn to play');
  await pg.evaluate(PLAYED('{p:' + up + ",c:7,src:'flip'}")); b = await box();
  if (cells(b) !== '2:1 7:1:now 14:1:仅翻出 17:0:off') fail(tag, '上家 flips 八: ' + cells(b));
  await shot(pg, name, w, h, sfx + 'waiting');
  await pg.evaluate(PLAYED('{p:' + up + ",c:14,src:'flip'}")); b = await box();
  if (cells(b) !== '2:1 7:2 14:0:仅翻出:now 17:0:off') fail(tag, '上家 flips 伍: ' + cells(b));
  await pg.evaluate(PLAYED("{p:2,c:14,src:'discard'}")); b = await box();
  if (cells(b) !== '2:1 7:2 14:0:仅翻出:off 17:0:off') fail(tag, '对家 discards 伍 (a 碰 cannot 跑 a discard): ' + cells(b));
  await pg.evaluate(PLAYED("{p:0,c:7,src:'flip'}")); b = await box();
  if (cells(b) !== '2:1 7:1:now 14:1:仅翻出 17:0:off') fail(tag, 'my own flip of 八: ' + cells(b));
  // a card I put out myself is never ringed: nobody is asked to win on my own discard (八 is a wait, and one 八 lies on the table)
  await pg.evaluate(PLAYED("{p:0,c:7,src:'discard'}")); b = await box();
  if (cells(b) !== '2:1 7:1 14:1:仅翻出 17:0:off') fail(tag, 'my own discard of 八 (it is not ringed): ' + cells(b));
  // 过胡: having passed a win of as many 胡息 as 八 makes (9 in 祁东, 21 in 冷江), 八 is ruled out
  await pg.evaluate('G.players[0].passedHu = ' + T.hu8); await pg.evaluate(PLAYED('null')); b = await box();
  if (!b || b.head !== '听牌共2张' || cells(b) !== '2:1 14:1:仅翻出 17:0:off 7:2:过胡:off') fail(tag, 'after passing a ' + T.hu8 + ' 胡息 win: ' + (b && b.head) + ' / ' + cells(b));
  // 胡息不够: 碰十 (1 胡息) with 四五六 叁肆伍 陆柒捌 一二 in hand; 三 completes the hand at 4 胡息, 2 short of the line
  await pg.evaluate("(()=>{const me=G.players[0];me.passedHu=0;me.melds=" + T.shortMelds + ";me.hand=Array(20).fill(0);[3,4,5,12,13,14,15,16,17,0,1].forEach((t)=>me.hand[t]++);G.cur=null;render();})()");
  b = await box();
  if (!b || b.head !== '胡息不够，还不能胡' || cells(b) !== T.short) fail(tag, 'short of 胡息: ' + (b && b.head) + ' / ' + cells(b));
  // no hint at all (a hand that is not at its waiting size): no box, and on the phone the picture of the deck is where the box would be; with an empty deck there is no picture
  await pg.evaluate("(()=>{const me=G.players[0];me.passedHu=0;me.melds=[];me.hand=Array(20).fill(0);[1,3,5].forEach((t)=>me.hand[t]++);G.cur=null;U.pending=null;U.sel=null;render();})()");
  if (await box()) fail(tag, 'a hand that is not waiting still has a hint box');
  if (phone && (await pg.evaluate(DECK_PICS)) !== 1) fail(tag, 'without a hint the phone should draw the picture of the deck (three card backs) in the box\'s place, found ' + (await pg.evaluate(DECK_PICS)));
  if (phone) { await pg.evaluate('G.deck=[];render()'); if ((await pg.evaluate(DECK_PICS)) !== 0) fail(tag, 'the deck is empty and the phone still draws its picture'); }
  // every copy of every wait is already seen (the position above, with the other cards of 三, 八, 伍 put on a table): nothing is worth playing, so no card is marked and there is no box;
  // picking 九 anyway still lists the waits, all grey with 0 left
  await pg.evaluate(RESET); await pg.evaluate(T.pos);
  await pg.evaluate("(()=>{G.players[G.players.length-1].discards.push(7,7,2,14);U.pending={type:'discard',opts:discardable(G.players[0]),resolve(){}};render();})()");
  m = await pg.evaluate(MARKS); if (m.length) fail(tag, 'every wait is used up but cards are marked: ' + JSON.stringify(m));
  if (await box()) fail(tag, 'every wait is used up but the box still says something: ' + JSON.stringify(await box()));
  if (!(await hit(pg, phone, 8))) fail(tag, 'could not hit 九 (waits used up)');
  b = await box();
  if (!b || b.head !== '打九听牌共0张' || cells(b) !== '2:0:off 7:0:off 14:0:仅翻出:off 17:0:off') fail(tag, 'picking 九 when every wait is used up: ' + (b && b.head) + ' / ' + cells(b));
  await ctx.close();
}

// 1b. a flip the flipper must 偎/提 itself
async function forced(browser, name, w, h, phone, sw, mode) {
  const { ctx, pg, tag } = await open(browser, name, w, h, phone, true, mode, sw);
  const cells = (b) => (b ? b.cells.map((c) => c.c + ':' + c.left + (c.tag ? ':' + c.tag : '') + (c.off ? ':off' : '') + (c.now ? ':now' : '')).join(' ') : 'no box');
  for (const s of FORCED) {
    const by = s.by == null ? 1 : s.by, src = s.src || 'flip';
    await pg.evaluate(RESET); await pg.evaluate(TABLES[mode || 'qidong'].pos);
    await pg.evaluate('(()=>{const P=G.players;P[1].discards=[4,17];P[2].discards=[1,17];' + s.set + '})()');
    await pg.evaluate(PLAYED('{p:' + by + ",c:7,src:'" + src + "'}"));
    const b = await pg.evaluate(BOX), ring = !!b && b.cells.some((c) => c.c === 7 && c.now);
    if (cells(b) !== s.cells) fail(tag, s.what + ' (' + src + ' of 八 by seat ' + by + '): box ' + cells(b) + ', expected ' + s.cells);
    const asked = (await pg.evaluate(REACT(by, src))).indexOf(0) >= 0;
    if (asked !== s.asked) fail(tag, s.what + ': the engine ' + (asked ? 'asks' : 'does not ask') + ' me to win on this 八, this test assumed the opposite');
    if (ring !== asked) fail(tag, s.what + ': 八 is ' + (ring ? '' : 'not ') + 'ringed but the engine ' + (asked ? 'asks' : 'does not ask') + ' me to win on it');
  }
  await ctx.close();
}

// 1c. the words under a wait. Game.ting is replaced by entries written out here, one for each way (or pair of ways) a wait can win by, and for the two waits that cannot win now
// (起胡 line not reached: 差 N 胡; 过胡 rules it out). `ok` lists the ways in the engine's order (自己翻 self, 别家翻 flip, 别家打出 discard). With the ways swapped between
// the words (仅自摸 and 仅打出 changed places, say) the box says something that is not true of the card, and nothing else in these checks would notice.
const entry = (c, ok, extra) => Object.assign({ c, left: 1, ways: {}, ok, all: ok.length === 3, hu: 9, lack: 0, passed: false }, extra || {});
const LABELS = [ // [the entries ting(0) answers, the words under each card: card number, colon, words]
  [[entry(0, ['self']), entry(1, ['flip']), entry(2, ['discard']), entry(3, ['self', 'flip']), entry(4, ['self', 'discard']), entry(5, ['flip', 'discard'])],
    '0:仅自摸 1:仅别家翻 2:仅打出 3:仅翻出 4:别家翻不胡 5:仅别家'],
  [[entry(6, ['self', 'flip', 'discard']), entry(7, [], { hu: 4, lack: 2 }), entry(8, [], { hu: 9, passed: true })], '6: 7:差2胡 8:过胡']
];
async function labels(browser, name, w, h, phone, mode) {
  const { ctx, pg, tag } = await open(browser, name, w, h, phone, true, mode);
  for (const [ws, want] of LABELS) {
    await pg.evaluate(RESET);
    await pg.evaluate('(()=>{G.ting=()=>' + JSON.stringify(ws) + ';U.pending=null;U.sel=null;G.cur=null;render();})()');
    const b = await pg.evaluate(BOX), got = b ? b.cells.map((c) => c.c + ':' + c.tag).join(' ') : 'no box';
    if (got !== want) fail(tag, 'the words under the waits: ' + got + ', expected ' + want);
  }
  await ctx.close();
}

// 2. layout of the fullest box. dealer: which seat is 庄, written out so that every run draws the same table (the 庄 chip sits on that seat's name tag, or on the score line at the foot
// for seat 0: a chip that makes a tag taller pushes the melds and discards under it down onto the box)
async function layout(browser, name, w, h, phone, mode, dealer) {
  const { ctx, pg, tag } = await open(browser, name, w, h, phone, true, mode);
  await pg.evaluate(RESET); await pg.evaluate('G.dealer=' + (dealer || 0)); await pg.evaluate(CROWD);
  const seen = {};
  for (const st of Object.keys(CROWD_STATE)) {
    await pg.evaluate(CROWD_STATE[st]); await pg.waitForTimeout(250);
    const m = await pg.evaluate(MEASURE);
    await shot(pg, name, w, h, (mode ? mode + '-' : '') + 'full-' + st);
    if (!m) { fail(tag, 'no hint box in state ' + st); continue; }
    if (m.hits.length) fail(tag, st + ': the hint box overlaps ' + m.hits.join(', '));
    if (m.off) fail(tag, st + ': the hint box leaves the stage');
    if (!m.inside) fail(tag, st + ': cards stick out of the hint box');
    if (st !== 'pick' && m.cells !== (phone ? 8 : 6)) fail(tag, st + ': expected ' + (phone ? 8 : 6) + ' cells, got ' + m.cells);
    // eight waits: the phone's 8 cells hold them all; the desktop's 6 show five and a last cell for the three not shown
    if (st !== 'pick') { const bx = await pg.evaluate(BOX), mw = phone ? '' : '+3'; if (!bx || bx.more !== mw) fail(tag, st + ': the cell for the waits not shown says ' + JSON.stringify(bx && bx.more) + ', want ' + JSON.stringify(mw)); }
    if (m.tilePx !== null && m.tilePx < 12) fail(tag, st + ': card text only ' + m.tilePx + ' px');
    if (m.countPx !== null && m.countPx < 11) fail(tag, st + ': count only ' + m.countPx + ' px');
    if (m.tagPx !== null && m.tagPx < 8) fail(tag, st + ': tag only ' + m.tagPx + ' px');
    // the box's own text (style.css .tgp, 13 px): the heading and the lines of the options inherit it, so a smaller box font shows here and nowhere else
    if (m.headCss !== null && m.headCss < 13) fail(tag, st + ': the box heading is ' + m.headCss + ' stage px, style.css sets .tgp to 13');
    if (m.optCss !== null && m.optCss < 13) fail(tag, st + ': the lines of the options are ' + m.optCss + ' stage px, style.css sets .tgp to 13');
    seen[st] = m.box[2] + 'x' + m.box[3];
    if (st === 'wait') Object.assign(seen, { tilePx: m.tilePx, countPx: m.countPx, tagPx: m.tagPx, headPx: m.headPx });
  }
  console.log(tag, 'layout' + (dealer ? ' dealer ' + dealer : ''), JSON.stringify(seen));
  await ctx.close();
}

// A ring on a card that has just appeared: until the next card appears I must be asked to win on it, or a seat before me wins first.
function checkRings(tag, tr, n, must) {
  tr.forEach((e, i) => {
    if (e.k !== 'card' || !e.ring) return;
    n.rings++;
    let asked = false, beaten = false, forced = false;
    for (let j = i + 1; j < tr.length && tr[j].k !== 'card' && tr[j].k !== 'deal'; j++) {
      if (tr[j].k === 'ask' && tr[j].c === e.c) asked = true;
      if (tr[j].k === 'win' && tr[j].w !== 0) beaten = true;
      if (must && tr[j].k === 'win' && tr[j].w === 0 && tr[j].src === 'discard' && e.type === 'discard' && e.p !== 0) forced = true; // 放炮必胡: I win without being asked
    }
    if (asked) n.ringsAsked++; else if (beaten) n.ringsBeaten++; else if (forced) n.ringsForced++; else fail(tag, 'card ' + e.c + ' (' + e.type + ' by seat ' + e.p + ') was ringed but I was never asked to win on it and no other seat won' + (must ? ' and I did not win on it' : ''));
  });
}

// 3. real games
async function play(browser, name, w, h, phone, mode, sw) {
  const { ctx, pg, tag } = await open(browser, name, w, h, phone, false, mode, sw);
  const must = await pg.evaluate('!!G.mustHuDiscard'), paoOff = !!sw && sw.indexOf('paoauto') >= 0;
  await pg.evaluate(TRACE); // the first event after the start is slow (800 ms), so this is in place before any card appears
  const n = { discards: 0, marked: 0, previews: 0, waitingBoxes: 0, winsOffered: 0, ringed: 0, rings: 0, ringsAsked: 0, ringsBeaten: 0, ringsForced: 0 };
  if (paoOff) n.paos = 0;          // 问跑: with the switch off the table asks 要跑 吗？; the player answers 跑 and 过 by turns
  const rowsOf = (b, max) => (b ? b.cells.map((c) => [c.c, c.left, c.off, c.now, !!c.tag]) : []).slice(0, max);
  const want = (e, max) => { const cut = e.rows.length > max ? max - 1 : e.rows.length; return e.rows.slice(0, cut).map((r) => [r.c, r.left, r.off, r.now, r.tagged]); };
  const max = phone ? 8 : 6;
  let rounds = 0; const ROUNDS_ = phone ? ROUNDS.phone : ROUNDS.desktop;
  for (let i = 0; i < 2500 && rounds < ROUNDS_; i++) {
    const st = await state(pg);
    if (st === 'result') { rounds++; if (rounds < ROUNDS_) { if (phone) await pg.tap('[data-act=next]'); else await pg.click('[data-act=next]'); } }
    else if (st === 'discard') {
      n.discards++;
      const marks = await pg.evaluate(MARKS), em = await pg.evaluate(ENGINE_MARKS);
      if (!same(marks, em)) fail(tag, 'marked cards ' + JSON.stringify(marks) + ' but the engine says ' + JSON.stringify(em));
      const b0 = await pg.evaluate(BOX);
      if (!!b0 !== marks.length > 0 || (b0 && b0.head !== '可以听牌')) fail(tag, 'box before picking does not match the marks: ' + JSON.stringify(b0));
      // play a marked card when there is one, otherwise what the computer players would play (that gets the hand to wait sooner)
      const t = marks.length ? marks[n.marked++ % marks.length] : await pg.evaluate('AI.discard(G.players[0], U.pending.opts)');
      if (!(await hit(pg, phone, t))) { fail(tag, 'could not hit card ' + t); break; }
      if ((await pg.evaluate('U.sel && U.sel.t')) !== t) fail(tag, 'hit card ' + t + ' but it was not selected');
      const b = await pg.evaluate(BOX), e = await pg.evaluate(ENGINE(t));
      if (e.rows.length) {
        n.previews++;
        if (!b || !same(rowsOf(b, max), want(e, max))) fail(tag, 'preview for card ' + t + ': box ' + JSON.stringify(b && b.cells) + ' engine ' + JSON.stringify(e.rows));
        else if (e.legal && b.head.indexOf('听牌共' + e.sum + '张') < 0) fail(tag, 'preview heading ' + b.head + ' but the engine counts ' + e.sum);
        // more waits than cells: the last cell says how many are not shown (+N)
        const moreWant = e.rows.length > max ? '+' + (e.rows.length - (max - 1)) : '';
        if (b && b.more !== moreWant) fail(tag, 'preview for card ' + t + ': the box says ' + JSON.stringify(b.more) + ' for the waits not shown, want ' + JSON.stringify(moreWant) + ' (' + e.rows.length + ' waits, ' + max + ' cells)');
        if (n.previews === 1) await shot(pg, name, w, h, (mode ? mode + '-' : '') + 'game');
      } else if (b && b.cells.length) fail(tag, 'box lists waits for card ' + t + ' but the engine has none');
      if (phone) await pg.tap('[data-act=play]'); else await hit(pg, phone, t);
      await pg.waitForTimeout(60);
      if ((await state(pg)) === 'discard') { fail(tag, 'discard did not go through'); break; }
      // straight after playing the card the box must repeat the preview (nothing else has changed yet)
      const after = await pg.evaluate("(()=>{const c=G.cur;return !U.result&&!U.pending&&!!c&&c.p===0&&c.src==='discard'})()");
      if (after && e.rows.length) { const b2 = await pg.evaluate(BOX); if (!b2 || !same(rowsOf(b2, max), rowsOf(b, max))) fail(tag, 'after playing card ' + t + ' the box differs from its preview'); else n.waitingBoxes++; }
    }
    else if (st === 'hu') {
      const info = await pg.evaluate("({c:U.pending.c,onTable:!!G.cur,src:G.cur&&G.cur.src,p:G.cur&&G.cur.p,last:G.lastCard()})");
      // 放炮不胡罚 (冷江): at the 底牌 (one card left in the deck) 放炮必胡 does not force the win, so the player is asked there (G.forcedHu)
      if (must && info.src === 'discard' && info.p !== 0 && !info.last) fail(tag, 'asked to win on seat ' + info.p + "'s discard of card " + info.c + ' while 放炮必胡 is on');
      if (info.onTable) { n.winsOffered++; const b = await pg.evaluate(BOX); if (b && b.cells.some((c) => c.c === info.c && c.now)) n.ringed++; else fail(tag, 'offered a win on card ' + info.c + ' that the box does not ring: ' + JSON.stringify(b && b.cells)); }
      if (phone) await pg.tap('[data-act=hu]'); else await pg.click('[data-act=hu]');
    }
    else if (st === 'peng') { if (phone) await pg.tap('[data-act=peng]'); else await pg.click('[data-act=peng]'); }
    else if (st === 'pao') { const b = '[data-act=' + (n.paos++ % 2 ? 'pass' : 'pao') + ']'; if (!paoOff) fail(tag, 'asked 要跑 吗？ with 跑牌自动进行 on'); if (phone) await pg.tap(b); else await pg.click(b); }
    else if (st === 'chi') { if (phone) await pg.tap('[data-act=chi]'); else await pg.click('[data-act=chi]'); if (await pg.evaluate('U.chooser')) { if (phone) await pg.tap('[data-plan="0"]'); else await pg.click('[data-plan="0"]'); } }
    await pg.waitForTimeout(100);
  }
  if (rounds < ROUNDS_) fail(tag, 'only finished ' + rounds + ' round(s); game stuck?');
  checkRings(tag, await pg.evaluate('window.__tr'), n, must);
  console.log(tag, 'games', JSON.stringify(Object.assign({ rounds }, n)));
  await ctx.close();
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const ONLY = (process.env.ONLY || '').split(',').filter(Boolean), part = (k) => !ONLY.length || ONLY.indexOf(k) >= 0;      // ONLY=position,labels: just those parts
  { // a name in ONLY that is no part of this run (a typo) would run nothing and still say "passed": stop instead. The names are read from the if (part('...')) lines below
    const PARTS = [], re = /^\s*if \(part\('([a-z]+)'\)\)/gm, src = fs.readFileSync(__filename, 'utf8'); let m; while ((m = re.exec(src))) PARTS.push(m[1]);
    const unknown = ONLY.filter((k) => PARTS.indexOf(k) < 0);
    if (unknown.length || (process.env.ONLY && !ONLY.length)) { console.error('ONLY=' + process.env.ONLY + ': ' + (unknown.length ? 'unknown part(s) ' + unknown.join(', ') : 'names no part') + '. The parts of this run: ' + PARTS.join(', ')); process.exit(1); }
  }
  // TING_PLAY=plain|switches: one half of the real games (each game opens a page of its own, so a half plays what it does in the full run). Any other value stops the run: it would play nothing and still say "passed"
  const TING_PLAYS = ['plain', 'switches'], TING_PLAY = process.env.TING_PLAY || '';
  if (TING_PLAY && TING_PLAYS.indexOf(TING_PLAY) < 0) { console.error('TING_PLAY=' + TING_PLAY + ' is no half of the games. The halves: ' + TING_PLAYS.join(', ')); process.exit(1); }
  for (const name of (process.env.BROWSERS || 'chromium').split(',')) {
    const browser = await pw[name].launch();
    if (part('position')) {
      await position(browser, name, 390, 700, true); await position(browser, name, 1280, 800, false);
      await position(browser, name, 375, 620, true, 'lengjiang'); await position(browser, name, 1280, 800, false, 'lengjiang');      // 冷江: POSITION_3P
    }
    if (part('forced')) {
      await forced(browser, name, 390, 700, true); await forced(browser, name, 1280, 800, false);
      // 跑牌自己决定 (the start page's switch off): the hint is about 胡 and 胡 is always asked before a 跑, so nothing changes
      await forced(browser, name, 390, 700, true, ['paoauto']); await forced(browser, name, 1280, 800, false, ['paoauto']);
      await forced(browser, name, 375, 620, true, undefined, 'lengjiang'); await forced(browser, name, 1280, 800, false, undefined, 'lengjiang');      // 冷江: POSITION_3P
    }
    if (part('labels')) {
      await labels(browser, name, 390, 700, true); await labels(browser, name, 1280, 800, false);
      await labels(browser, name, 375, 620, true, 'lengjiang'); await labels(browser, name, 1280, 800, false, 'lengjiang');
    }
    if (part('layout')) {
      // 庄 is written out, never drawn: it goes round the seats with the sizes (seat 0 to 3 on the five phones, 3 on the desktop), so that every seat has the 庄 chip on its name tag in some run
      for (let i = 0; i < PHONES.length; i++) await layout(browser, name, PHONES[i][0], PHONES[i][1], true, undefined, i % 4);
      await layout(browser, name, 1280, 800, false, undefined, 3);
      // 冷江: three players, 放炮罚 scoring (the hint does not depend on how a win is scored, but the table, the pills and the result page do). The tightest phone with each seat as 庄
      for (const dealer of [0, 1, 2]) await layout(browser, name, 375, 620, true, 'lengjiang', dealer);
      await layout(browser, name, 1280, 800, false, 'lengjiang', 2);
    }
    if (part('play')) {
      if (!TING_PLAY || TING_PLAY === 'plain') {
        await play(browser, name, 390, 700, true);
        await play(browser, name, 1280, 800, false);
        await play(browser, name, 390, 700, true, 'lengjiang');
        await play(browser, name, 1280, 800, false, 'lengjiang');
      }
      if (!TING_PLAY || TING_PLAY === 'switches') {
        // the start-page switches: both rule sets with 放炮必胡 and 打明跑 flipped from their own setting, through the real taps
        await play(browser, name, 390, 700, true, 'lengjiang', ['must', 'ming']);
        await play(browser, name, 1280, 800, false, 'lengjiang', ['must', 'ming']);
        await play(browser, name, 1280, 800, false, 'qidong', ['must', 'ming']);
        // 跑牌自己决定: the games must still match the engine's
        await play(browser, name, 390, 700, true, undefined, ['paoauto']);
        await play(browser, name, 1280, 800, false, undefined, ['paoauto']);
        await play(browser, name, 390, 700, true, 'lengjiang', ['paoauto']);
        // all four switches away from their own setting, through the real taps (the four switches of the start page together)
        await play(browser, name, 390, 700, true, 'lengjiang', ['must', 'ming', 'paoauto']);
        await play(browser, name, 1280, 800, false, 'qidong', ['must', 'ming', 'paoauto']);
      }
    }
    await browser.close();
  }
  if (fails.length) { console.log('\n' + fails.length + ' failure(s):\n' + fails.join('\n')); process.exit(1); }
  console.log('\nall 听牌 hint checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
