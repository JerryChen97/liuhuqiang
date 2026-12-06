// Browser tests: plays the game in real browser engines and checks the layout.
// Usage: node test/ui.js            (Chromium only)
//        BROWSERS=chromium,webkit node test/ui.js
// Screenshots are written to test-output/. Exits 1 on any failure.
const pw = require('playwright');
const path = require('path'), fs = require('fs');
const URL = 'file://' + path.resolve(process.env.SITE_DIR || path.join(__dirname, '..'), 'index.html');
const OUT = path.resolve(__dirname, '..', 'test-output');
const PHONES = [[390, 700], [375, 620], [360, 640], [414, 760], [430, 932]];
// the three-player rule sets (20-21 cards in hand) are played at the tightest and the roomiest of these
const PHONES_3P = [[375, 620], [390, 700], [430, 932]];
const MODES_3P = ['lengjiang', 'loudi'];
const ROUNDS = 2;
const fails = [];
const fail = (where, what) => { fails.push(where + ': ' + what); console.log('  FAIL', where, what); };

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
  if (mode === 'loudi') { await pg.evaluate(RESULT_STRESS); await checkPanel(pg, tag, 'match settlement page'); await pg.screenshot({ path: path.join(OUT, name + '-' + w + 'x' + h + sfx + '-settle.png') }); }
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

// A 放炮罚 match that reaches 100 胡: the result page shows the settlement and the button says 下一盘; the click settles
// the match (scores back to zero, the settled result booked) before the next hand starts.
async function settleFlow(browser, name, w, h) {
  const tag = name + ' ' + w + 'x' + h + ' loudi match settlement';
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(500);
  await pg.tap('[data-mode=loudi]'); await pg.tap('[data-act=start]');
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
        await pg.screenshot({ path: path.join(OUT, name + '-' + w + 'x' + h + '-loudi-settlement.png') });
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
  if (mode === 'loudi') { await pg.evaluate(RESULT_STRESS); await checkPanel(pg, tag, 'match settlement page'); await pg.screenshot({ path: path.join(OUT, name + '-desktop' + sfx + '-settle.png') }); }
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

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const name of (process.env.BROWSERS || 'chromium').split(',')) {
    const browser = await pw[name].launch();
    for (const [w, h] of PHONES) await phone(browser, name, w, h, 'qidong');
    await desktop(browser, name, 'qidong');
    for (const mode of MODES_3P) {
      for (const [w, h] of PHONES_3P) await phone(browser, name, w, h, mode);
      await desktop(browser, name, mode);
      if (mode === 'loudi') await settleFlow(browser, name, 390, 700);
    }
    await browser.close();
  }
  if (fails.length) { console.log('\n' + fails.length + ' failure(s):\n' + fails.join('\n')); process.exit(1); }
  console.log('\nall browser checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
