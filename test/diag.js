// DIAGNOSTIC ONLY (a throwaway pull request, never merged): how does the start page's scroll panel behave in this engine?
// BROWSERS=webkit node test/diag.js        prints "DIAG <tag> <json>" lines; exits 0.
const pw = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html');
const names = (process.env.BROWSERS || 'chromium').split(',');
const SIZES = [[390, 700], [375, 620]];
const out = (tag, o) => console.log('DIAG ' + tag + ' ' + JSON.stringify(o));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// measure: the scroller (default the panel) and the bar. SC is the scroller's selector.
const M = (SC) => `(()=>{const p=document.querySelector('#stage .panel'),sc=document.querySelector(${JSON.stringify(SC)}),bar=p&&p.querySelector('.stk'),last=bar&&bar.previousElementSibling,
R=(e)=>{if(!e)return null;const r=e.getBoundingClientRect();return [Math.round(r.top*10)/10,Math.round(r.bottom*10)/10]};
const cs=p?getComputedStyle(p):null,bs=bar?getComputedStyle(bar):null,vv=window.visualViewport;
return {p:R(p),sc:R(sc),bar:R(bar),last:R(last),st:sc&&Math.round(sc.scrollTop*10)/10,sh:sc&&sc.scrollHeight,ch:sc&&sc.clientHeight,oy:cs&&cs.overflowY+'/'+cs.overflowX,mh:cs&&cs.maxHeight,h:cs&&cs.height,
disp:cs&&cs.display,barPos:bs&&bs.position,barBottom:bs&&bs.bottom,U:typeof U!=='undefined'?{phone:U.phone,H:U.H,k:+(+U.k).toFixed(4),pick:U.pick}:null,
w:[innerWidth,innerHeight],vv:vv?[vv.width,vv.height,vv.scale,vv.offsetTop]:null,ev:window.__ev||null,stage:R(document.getElementById('stage')),tf:getComputedStyle(document.getElementById('wrap')).transform,ov:R(document.querySelector('#stage .ov'))}})()`;

const VARIANTS = {
  base: {},
  nosticky: { css: '.stk{position:static!important}' },
  scrollY: { css: '.panel.sp{overflow-y:scroll!important}' },
  noOverscroll: { css: '.panel.sp{overscroll-behavior:auto!important}' },
  layer: { css: '.panel.sp{will-change:transform}' },
  flex: {
    sc: '#stage .panel .spbody',
    js: `(()=>{const p=document.querySelector('#stage .panel'),bar=p.querySelector('.stk');const b=document.createElement('div');b.className='spbody';
while(p.firstChild&&p.firstChild!==bar)b.appendChild(p.firstChild);p.insertBefore(b,bar);p.style.display='flex';p.style.flexDirection='column';p.style.overflow='hidden';
b.style.cssText='flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain';bar.style.position='static';bar.style.flex='none'})()`
  },
  flexSticky: {
    sc: '#stage .panel .spbody',
    js: `(()=>{const p=document.querySelector('#stage .panel'),bar=p.querySelector('.stk');const b=document.createElement('div');b.className='spbody';
while(p.firstChild&&p.firstChild!==bar)b.appendChild(p.firstChild);p.insertBefore(b,bar);p.style.display='flex';p.style.flexDirection='column';p.style.overflow='hidden';
b.style.cssText='flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain';bar.style.position='static';bar.style.flex='none'})()`
  }
};
delete VARIANTS.flexSticky;

async function measureVariant(browser, bname, w, h, vname, v) {
  const tag = bname + ' ' + w + 'x' + h + ' ' + vname;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => out(tag, { pageerror: e.message }));
  await pg.goto(URL); await pg.waitForTimeout(500);
  await pg.evaluate(`(()=>{window.__ev={resize:0,vvresize:0,scroll:0};addEventListener('resize',()=>window.__ev.resize++);if(visualViewport)visualViewport.addEventListener('resize',()=>window.__ev.vvresize++);document.addEventListener('scroll',()=>window.__ev.scroll++,true)})()`);
  if (v.css) await pg.addStyleTag({ content: v.css });
  if (v.js) await pg.evaluate(v.js);
  await pg.waitForTimeout(150);
  const SC = v.sc || '#stage .panel', m = () => pg.evaluate(M(SC));
  const rec = { m0: await m() };
  // 1. set scrollTop in one evaluate and read the geometry in the same breath, then after 100 ms, then after two animation frames
  rec.m1 = await pg.evaluate(`(()=>{const sc=document.querySelector(${JSON.stringify(SC)});sc.scrollTop=99999;return ${M(SC)}})()`);
  await sleep(150); rec.m2 = await m();
  await pg.evaluate(`new Promise((r)=>requestAnimationFrame(()=>requestAnimationFrame(r)))`); rec.m3 = await m();
  // 2. back to the top
  await pg.evaluate(`document.querySelector(${JSON.stringify(SC)}).scrollTop=0`); await sleep(100); rec.top = await m();
  // 3. += 80 three times (what the test does) and scrollBy / scrollTo
  rec.steps = [];
  for (let i = 0; i < 3; i++) { rec.steps.push(await pg.evaluate(`(()=>{const sc=document.querySelector(${JSON.stringify(SC)});sc.scrollTop+=80;return sc.scrollTop})()`)); }
  rec.by = await pg.evaluate(`(()=>{const sc=document.querySelector(${JSON.stringify(SC)});sc.scrollTop=0;sc.scrollBy(0,50);const a=sc.scrollTop;sc.scrollTo({top:120,behavior:'instant'});return [a,sc.scrollTop]})()`);
  // 4. a wheel and a touch drag from Playwright
  try {
    const r = m0rect(rec.m0); await pg.evaluate(`document.querySelector(${JSON.stringify(SC)}).scrollTop=0`);
    await pg.mouse.move(r.x, r.y); await pg.mouse.wheel(0, 200); await sleep(400);
    rec.wheel = (await m()).st;
  } catch (e) { rec.wheel = 'err ' + e.message.slice(0, 80); }
  try {
    await pg.evaluate(`document.querySelector(${JSON.stringify(SC)}).scrollTop=0`);
    const r = m0rect(rec.m0); await pg.touchscreen.tap(r.x, r.y); await sleep(100);
    rec.tapOk = true;
  } catch (e) { rec.tapOk = 'err ' + e.message.slice(0, 80); }
  out(tag, rec);
  await ctx.close();
}
function m0rect(m0) { const p = m0.p, x = 195; return { x, y: (p[0] + p[1]) / 2 }; }

// an isolated page: the same shape of boxes, without any of the game's code
const ISO = (scale, sticky, fixedWrap) => `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden}
#wrap{position:${fixedWrap ? 'fixed' : 'absolute'};left:50%;top:50%;width:480px;height:861px;transform-origin:0 0;transform:translate(${-240 * scale}px,${-430.5 * scale}px) scale(${scale})}
#stage{position:relative;width:480px;height:861px;overflow:hidden;background:#123}.ov{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
.panel{background:#345;border-radius:20px;padding:18px;padding-bottom:0;margin:0 14px;max-width:none;max-height:815px;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain}
.item{height:60px;margin:8px 0;background:#789}.stk{position:${sticky ? 'sticky' : 'static'};bottom:0;z-index:1;padding-top:20px;padding-bottom:18px;background:#345}</style>
<div id=wrap><div id=stage><div class=ov><div class=panel id=p>${'<div class=item></div>'.repeat(14)}<div class=stk><button>go</button></div></div></div></div></div>`;
async function isoVariant(browser, bname, w, h, name, scale, sticky, fixedWrap) {
  const tag = bname + ' ' + w + 'x' + h + ' iso:' + name;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const pg = await ctx.newPage(); await pg.setContent(ISO(scale, sticky, fixedWrap)); await pg.waitForTimeout(200);
  const G = `(()=>{const p=document.getElementById('p'),bar=p.querySelector('.stk'),last=bar.previousElementSibling,R=(e)=>{const r=e.getBoundingClientRect();return [Math.round(r.top*10)/10,Math.round(r.bottom*10)/10]};return {p:R(p),bar:R(bar),last:R(last),st:p.scrollTop,sh:p.scrollHeight,ch:p.clientHeight}})()`;
  const rec = { m0: await pg.evaluate(G) };
  rec.m1 = await pg.evaluate(`(()=>{document.getElementById('p').scrollTop=99999;return ${G}})()`);
  await sleep(150); rec.m2 = await pg.evaluate(G);
  out(tag, rec); await ctx.close();
}

(async () => {
  for (const b of names) {
    const browser = await pw[b].launch();
    out(b, { version: browser.version() });
    try { const c = await browser.newContext(); const p = await c.newPage(); out(b, { ua: await p.evaluate('navigator.userAgent'), sticky: await p.evaluate("CSS.supports('position','sticky')") }); await c.close(); } catch (e) { out(b, { uaerr: e.message }); }
    for (const [w, h] of SIZES) {
      const scale = Math.min(w / 480, h / Math.max(836, Math.min(1100, Math.round(480 * h / w))));
      for (const [name, sc, st, fx] of [['scaled-sticky-fixed', scale, true, true], ['scaled-sticky-abs', scale, true, false], ['scaled-static-fixed', scale, false, true], ['unscaled-sticky', 1, true, false]]) {
        try { await isoVariant(browser, b, w, h, name, sc, st, fx); } catch (e) { out(b + ' ' + w + 'x' + h + ' iso:' + name, { err: e.message.slice(0, 200) }); }
      }
      for (const [vn, v] of Object.entries(VARIANTS)) {
        try { await measureVariant(browser, b, w, h, vn, v); } catch (e) { out(b + ' ' + w + 'x' + h + ' ' + vn, { err: e.message.slice(0, 300) }); }
      }
    }
    await browser.close();
  }
  console.log('DIAG done');
})().catch((e) => { console.log('DIAG fatal ' + e.message); process.exit(0); });
