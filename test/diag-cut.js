// Diagnostic only (scratch branch): where does a mouse press that a question cuts in two go, browser by browser.
'use strict';
const pw = require('playwright');
require('./offline.js');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html') + '?speed=fast';
const CARD_NAMES = '一二三四五六七八九十壹贰叁肆伍陆柒捌玖拾';
const HAND = '一二三四五六捌捌八壹贰';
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
const SPY = `(() => { window.__log = []; const rec = (e) => { const b = e.target && e.target.closest ? e.target.closest('#stage button') : null;
  window.__log.push({ type: e.type, ts: +e.timeStamp.toFixed(1), now: +performance.now().toFixed(1), act: b ? b.dataset.act || '' : (e.target && e.target.tagName) || '', dis: b ? b.disabled : null, conn: b ? b.isConnected : null, detail: e.detail }); };
  for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'pointercancel']) window.addEventListener(t, rec, true);
  const a0 = ask; ask = function (p) { const r = a0(p); if (p.type !== 'discard') window.__log.push({ type: 'ASK ' + p.type, now: +performance.now().toFixed(1), askAt: +U.askAt.toFixed(1) }); return r; }; })()`;
(async () => {
  const N = +process.env.TRIALS || 30;
  for (const name of (process.env.BROWSERS || 'chromium,webkit').split(',')) {
    const browser = await pw[name].launch();
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pg = await ctx.newPage(); pg.on('pageerror', (e) => console.log(name, 'page error', e.message));
    await pg.goto(URL); await pg.waitForTimeout(300);
    await pg.evaluate("window.__ev = io.event; io.event = () => new Promise(() => {}); U.fast = true");
    await pg.click('[data-act=start]'); await pg.waitForTimeout(200);
    await pg.evaluate(SPY);
    const at = (sel) => pg.evaluate((s) => { const e = document.querySelector('#stage ' + s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; }, sel);
    const tally = {};
    for (let i = 0; i < N; i++) {
      const what = ['lizhi', 'pass', 'hu'][i % 3];
      await pg.evaluate(lzSetup, { hand: HAND, names: CARD_NAMES });
      await pg.evaluate('window.__log = []');
      const p = await at('[data-act=' + what + ']');
      await pg.mouse.move(p.x, p.y); await pg.mouse.down();
      const seenAtDown = await pg.evaluate("window.__log.filter((x) => x.type === 'pointerdown').length");
      await pg.evaluate("window.__r = G.react(1, 17, 'discard'); 0");
      let asked = true; try { await pg.waitForFunction("U.pending && U.pending.type === 'peng'", null, { timeout: 3000 }); } catch (e) { asked = false; }
      await pg.mouse.up(); await pg.waitForTimeout(150);
      const s = await pg.evaluate("({ lizhi: U.lizhi ? U.lizhi.sig : null, pending: U.pending ? U.pending.type : null, log: window.__log })");
      await pg.evaluate("Promise.race([window.__r, new Promise((r) => setTimeout(r, 3000))])");
      const ok = !asked ? 'notasked' : what === 'lizhi' ? (s.lizhi === '12' && s.pending !== 'peng' ? 'ok' : 'BAD') : (s.pending === 'peng' && !s.lizhi ? 'ok' : 'BAD');
      const k = what + ' ' + ok + ' downSeenBeforeEvaluate=' + seenAtDown; tally[k] = (tally[k] || 0) + 1;
      if (ok !== 'ok' || i < 3 || process.env.VERBOSE) console.log(name, i, what, ok, 'downSeen', seenAtDown, JSON.stringify(s.log));
      await pg.evaluate("if (U.pending && U.pending.type === 'peng') U.pending.resolve(false); 0");
      await pg.waitForTimeout(100);
    }
    console.log(name, 'TALLY', JSON.stringify(tally));
    await browser.close();
  }
  process.exit(0);
})();
