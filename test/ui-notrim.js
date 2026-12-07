// The geometry checks again with the squeeze of full-width punctuation off (B-55): the closest the Chromium run gets to how WebKit sets Chinese text.
// Chromium takes half an em off each of two neighbouring full-width punctuation marks (CSS text-spacing-trim), WebKit does not, so a line that just fits in Chromium can wrap in
// WebKit: the four switches of the start page (PR #16) needed 417 stage px and had 416, and only CI's WebKit job saw it. test/notrim.js is the rule that turns the squeeze off.
// This script:
//  1. checks that the rule does what it says (a line of full-width punctuation is wider with it than without) and that the way it is put on every page (an init script of every context
//     the test opens: `node -r ./test/notrim.js`) works;
//  2. runs the pages with the most Chinese on them with the rule on: the start page in every state of its switches and the result pages (test/ui.js, GEOM_ONLY: the geometry and the
//     margins of those pages on the two tightest phones and the desktop, not the games on them);
//  3. with NOTRIM_TUTORIAL=1 also the tutorial: all of test/ui-tutorial.js (its checks are the geometry of its pages) with the rule on. That is about two more minutes, over what
//     `npm run test:ui` should cost, so it is not part of it: run `NOTRIM_TUTORIAL=1 node test/ui-notrim.js` when the tutorial's text changes.
// It runs when Chromium is among BROWSERS (the default); in the WebKit job of CI there is nothing to turn off and it does nothing. Usage: node test/ui-notrim.js
// What it is not: WebKit. See test/notrim.js for what stays different.
const { spawnSync } = require('child_process');
const path = require('path');
const pw = require('playwright');
const { CSS, patch } = require('./notrim.js');
if ((process.env.BROWSERS || 'chromium').split(',').indexOf('chromium') < 0) { console.log('no-trim run: only Chromium squeezes punctuation, nothing to run for ' + process.env.BROWSERS); process.exit(0); }

const FULLWIDTH = '）（。」「，）（'.repeat(4);                      // closing next to opening and the like: the pairs the squeeze shortens
const WIDTH = "(()=>{const s=document.createElement('span');s.style.cssText='font:20px sans-serif;white-space:nowrap';s.textContent=" + JSON.stringify(FULLWIDTH) + ";document.body.appendChild(s);return s.getBoundingClientRect().width})()";
const BLANK = 'data:text/html,<body></body>';
const sh = { fails: 0 };
const fail = (what) => { sh.fails++; console.log('  FAIL', what); };

async function selfCheck() {
  const b0 = await pw.chromium.launch();
  const p0 = await (await b0.newContext()).newPage(); await p0.goto(BLANK);
  const plain = await p0.evaluate(WIDTH), computed0 = await p0.evaluate("getComputedStyle(document.body).textSpacingTrim");
  await p0.addStyleTag({ content: CSS });
  const off = await p0.evaluate(WIDTH), computed1 = await p0.evaluate("getComputedStyle(document.body).textSpacingTrim");
  await b0.close();
  if (!(off > plain + 1)) fail('the rule does not widen full-width punctuation in this Chromium: ' + plain + ' px with the squeeze, ' + off + ' px without (text-spacing-trim ' + computed0 + ' -> ' + computed1 + ')');
  // the way the rule gets on the pages of a run: the same wiring `node -r ./test/notrim.js` does, then a page the test did not touch
  patch(pw);
  const b1 = await pw.chromium.launch();
  const p1 = await (await b1.newContext()).newPage(); await p1.goto(BLANK);
  const wired = await p1.evaluate(WIDTH), computed2 = await p1.evaluate("getComputedStyle(document.body).textSpacingTrim");
  const p2 = await b1.newPage(); await p2.goto(BLANK);       // browser.newPage() makes its own context
  const wired2 = await p2.evaluate(WIDTH);
  await b1.close();
  if (Math.abs(wired - off) > 0.01 || computed2 !== 'space-all') fail('a page opened through the patched launch() is not squeezed-off: ' + wired + ' px, text-spacing-trim ' + computed2 + ', want ' + off + ' px');
  if (Math.abs(wired2 - off) > 0.01) fail('a page opened with browser.newPage() on the patched launch() is not squeezed-off: ' + wired2 + ' px, want ' + off + ' px');
  console.log('no-trim rule: ' + FULLWIDTH.length + ' full-width marks are ' + plain + ' px wide with the squeeze, ' + off + ' px without; the patched launch gives ' + wired + ' px');
}

(async () => {
  await selfCheck();
  const RUNS = [['the start page and the result pages', 'test/ui.js', { GEOM_ONLY: '1' }]];
  if (process.env.NOTRIM_TUTORIAL) RUNS.push(['the tutorial', 'test/ui-tutorial.js', {}]);
  else console.log('\nthe tutorial is not run with the squeeze off (NOTRIM_TUTORIAL=1 does it: about two minutes)');
  for (const [what, script, env] of RUNS) {
    console.log('\n== no-trim run: ' + what + ' (' + script + ', text-spacing-trim off)');
    const r = spawnSync(process.execPath, ['-r', path.join(__dirname, 'notrim.js'), path.join(__dirname, '..', script)], { stdio: 'inherit', env: Object.assign({}, process.env, env, { NOTRIM: '1', BROWSERS: 'chromium' }) });
    if (r.status !== 0) fail('no-trim run of ' + what + ' exited with ' + r.status);
  }
  if (sh.fails) { console.log('\n' + sh.fails + ' failure(s) in the no-trim run'); process.exit(1); }
  console.log('\nno-trim geometry checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
