// Browser tests: plays the game in real browser engines and checks the layout.
// Usage: node test/ui.js            (Chromium only)
//        BROWSERS=chromium,webkit node test/ui.js
// Screenshots are written to test-output/. Exits 1 on any failure.
const pw = require('playwright');
const path = require('path'), fs = require('fs');
const URL = 'file://' + path.resolve(process.env.SITE_DIR || path.join(__dirname, '..'), 'index.html');
const OUT = path.resolve(__dirname, '..', 'test-output');
const PHONES = [[390, 700], [375, 620], [360, 640], [414, 760], [430, 932]];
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
const STRESS = `(()=>{U.result=null;U.chooser=false;G.cur={p:3,c:12,src:'flip'};for(let i=0;i<4;i++){const pl=G.players[i];pl.discards=[];for(let k=0;k<20;k++)pl.discards.push((k*7+i)%20);pl.melds=[];for(let m=0;m<5;m++)pl.melds.push({kind:m?'chi':'pao',t:m,cards:m?[m,m+1,m+2]:[0,0,0,0],hu:m?0:6});}const me=G.players[0];me.hand=Array(20).fill(0);[1,1,2,3,5,5,6,8,11,12,14,15,17,18].forEach(t=>me.hand[t]++);U.msg='阿祁从牌墩翻出 <b>叁</b>';U.pending={type:'discard',opts:[1],resolve(){}};render();})()`;
const state = (pg) => pg.evaluate("U.result ? 'result' : (U.pending ? U.pending.type : '')");

async function phone(browser, name, w, h) {
  const tag = name + ' ' + w + 'x' + h;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: name !== 'firefox', hasTouch: true, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(500);
  if (!(await pg.evaluate('U.phone'))) fail(tag, 'portrait layout not active');
  await pg.tap('[data-act=start]'); await pg.evaluate('U.fast=true');
  let plays = 0, swipes = 0, rounds = 0, minArea = 1e9, shot = false;
  for (let i = 0; i < 700 && rounds < ROUNDS; i++) {
    const st = await state(pg);
    if (st === 'result') { rounds++; if (rounds === 1) await pg.screenshot({ path: path.join(OUT, name + '-' + w + 'x' + h + '-result.png') }); if (rounds < ROUNDS) await pg.tap('[data-act=next]'); }
    else if (st === 'discard') {
      if (!shot) { shot = true; await pg.screenshot({ path: path.join(OUT, name + '-' + w + 'x' + h + '-play.png') }); }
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
  await pg.evaluate(STRESS);
  const m = await pg.evaluate(MEASURE);
  await pg.screenshot({ path: path.join(OUT, name + '-' + w + 'x' + h + '-stress.png') });
  if (m.overlaps.length) fail(tag, 'overlaps: ' + m.overlaps.join(', '));
  if (m.off.length) fail(tag, 'outside the stage: ' + m.off.join(', '));
  if (m.minSealPx < 44) fail(tag, 'action button only ' + m.minSealPx + ' px');
  if (m.handGlyphPx < 20 || m.tileGlyphPx < 12) fail(tag, 'text too small: hand ' + m.handGlyphPx + ' px, tiles ' + m.tileGlyphPx + ' px');
  console.log(tag, JSON.stringify({ rounds, plays, swipes, minTapArea: minArea, handGlyphPx: m.handGlyphPx, tileGlyphPx: m.tileGlyphPx, buttonPx: m.minSealPx }));
  await ctx.close();
}

// Desktop table, keyboard only: focus must never be lost between prompts.
async function desktop(browser, name) {
  const tag = name + ' desktop';
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => fail(tag, 'page error: ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(500);
  if (await pg.evaluate('U.phone')) fail(tag, 'phone layout active on a desktop window');
  await pg.focus('[data-act=start]'); await pg.keyboard.press('Enter'); await pg.evaluate('U.fast=true');
  const focused = "(()=>{const a=document.activeElement;return !!(a&&a!==document.body&&document.getElementById('stage').contains(a))})()";
  let acted = 0, rounds = 0;
  for (let i = 0; i < 900 && rounds < ROUNDS; i++) {
    const st = await state(pg);
    if (st) {
      if (acted && !(await pg.evaluate(focused))) fail(tag, 'keyboard focus lost before a ' + st + ' prompt');
      if (st === 'result') { rounds++; if (rounds < ROUNDS) { await pg.focus('[data-act=next]'); await pg.keyboard.press('Enter'); } }
      else if (st === 'discard') { await pg.focus('.fan button:not([disabled])'); await pg.keyboard.press('Enter'); await pg.keyboard.press('Enter'); if ((await state(pg)) === 'discard') fail(tag, 'keyboard discard did not go through'); }
      else if (st === 'hu' || st === 'peng') { await pg.focus('[data-act=' + st + ']'); await pg.keyboard.press('Enter'); }
      else if (st === 'chi') { await pg.focus('[data-act=chi]'); await pg.keyboard.press('Enter'); if (await pg.evaluate('U.chooser')) { await pg.focus('[data-plan="0"]'); await pg.keyboard.press('Enter'); } }
      acted++;
    }
    await pg.waitForTimeout(100);
  }
  if (rounds < ROUNDS) fail(tag, 'only finished ' + rounds + ' round(s); game stuck?');
  await pg.evaluate(STRESS);
  const m = await pg.evaluate(MEASURE.replace("q('.mt')", "q('.row')"));
  await pg.screenshot({ path: path.join(OUT, name + '-desktop-stress.png') });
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
    for (const [w, h] of PHONES) await phone(browser, name, w, h);
    await desktop(browser, name);
    await browser.close();
  }
  if (fails.length) { console.log('\n' + fails.length + ' failure(s):\n' + fails.join('\n')); process.exit(1); }
  console.log('\nall browser checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
