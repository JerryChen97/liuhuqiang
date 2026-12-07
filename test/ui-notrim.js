// The geometry checks again with the squeeze of full-width punctuation off (B-55): the closest the Chromium run gets to how WebKit sets Chinese text.
// Chromium takes half an em off each of two neighbouring full-width punctuation marks (CSS text-spacing-trim), WebKit does not, so a line that just fits in Chromium can wrap in
// WebKit: the four switches of the start page (PR #16) needed 417 stage px and had 416, and only CI's WebKit job saw it. test/notrim.js is the rule that turns the squeeze off.
// This script:
//  1. a self-check. First it asks this machine whether Chromium squeezes at all (a line of full-width punctuation measured with `text-spacing-trim: normal` and with `space-all`
//     written on the line itself, so the rule under test is not part of the answer): the squeeze needs a font with the half-width forms of the marks, which Noto Sans CJK has and the
//     WenQuanYi and IPA fonts on the CI machines have not (there it is 640 px either way, as in WebKit). Where it squeezes, the rule must give the space-all width, on a bare page and
//     on a page opened through `node -r ./test/notrim.js` (its init script of every context the test opens), or this is red. Where it does not, it prints a line saying that the
//     rule changes nothing here and checks only that the pages get `text-spacing-trim: space-all`;
//  2. runs the pages with the most Chinese on them with the rule on: the start page in every state of its switches and the result pages (test/ui.js, GEOM_ONLY: the geometry and the
//     margins of those pages on the two tightest phones and the desktop, not the games on them);
//  3. with NOTRIM_TUTORIAL=1 also the tutorial: all of test/ui-tutorial.js (its checks are the geometry of its pages) with the rule on. That is about two more minutes, over what
//     `npm run test:ui` should cost, so it is not part of it: run `NOTRIM_TUTORIAL=1 node test/ui-notrim.js` when the tutorial's text changes.
// It runs when Chromium is among BROWSERS (the default); in the WebKit job of CI there is nothing to turn off and it does nothing. Usage: node test/ui-notrim.js
// What it is not: WebKit. See test/notrim.js for what stays different.
const { spawnSync } = require('child_process');
const path = require('path');
const pw = require('playwright');
require('./offline.js');                   // no web fonts from the network, and a watchdog (B-65)
const { CSS, patch } = require('./notrim.js');
if ((process.env.BROWSERS || 'chromium').split(',').indexOf('chromium') < 0) { console.log('no-trim run: only Chromium squeezes punctuation, nothing to run for ' + process.env.BROWSERS); process.exit(0); }

const FULLWIDTH = '）（。」「，）（'.repeat(4);                      // closing next to opening and the like: the pairs the squeeze shortens
// the width of a line of full-width punctuation: with `trim` written on the line itself (nothing of ours is involved), or with null and the page deciding
const WIDTH = (trim) => "(()=>{const s=document.createElement('span');s.style.cssText='font:20px sans-serif;white-space:nowrap" + (trim ? ';text-spacing-trim:' + trim : '') + "';s.textContent=" + JSON.stringify(FULLWIDTH) + ";document.body.appendChild(s);return s.getBoundingClientRect().width})()";
const COMPUTED = 'getComputedStyle(document.body).textSpacingTrim';
const BLANK = 'data:text/html,<body></body>';
const sh = { fails: 0 };
const fail = (what) => { sh.fails++; console.log('  FAIL', what); };

async function selfCheck() {
  const b0 = await pw.chromium.launch();
  const p0 = await (await b0.newContext()).newPage(); await p0.goto(BLANK);
  // 1. does this Chromium squeeze at all? Asked with the value written on the line itself, so that the rule under test is not part of the answer. It needs a font that has the
  // half-width forms of the marks (Noto Sans CJK has; the WenQuanYi and IPA fonts on the CI machines have not, and there Chromium sets the marks like WebKit does, 640 px either way)
  const squeezed = await p0.evaluate(WIDTH('normal')), flat = await p0.evaluate(WIDTH('space-all')), squeezes = flat > squeezed + 1;
  const plain = await p0.evaluate(WIDTH(null));
  // 2. the rule itself, as a style sheet on a page that has nothing else on it
  await p0.addStyleTag({ content: CSS });
  const off = await p0.evaluate(WIDTH(null)), computed1 = await p0.evaluate(COMPUTED);
  await b0.close();
  if (computed1 !== 'space-all') fail('the rule does not make text-spacing-trim space-all on a page (it is ' + computed1 + ')');
  if (squeezes) {          // where the squeeze exists the rule has to take it off: this is what the self-check is for
    if (Math.abs(plain - squeezed) > 0.01) fail('a page with nothing on it is ' + plain + ' px wide, not the ' + squeezed + ' px of text-spacing-trim: normal');
    if (Math.abs(off - flat) > 0.01) fail('the rule does not widen full-width punctuation in this Chromium: ' + squeezed + ' px with the squeeze, ' + off + ' px with the rule, ' + flat + ' px is what space-all gives');
  }
  // 3. the way the rule gets on the pages of a run: the same wiring `node -r ./test/notrim.js` does, then a page the test did not touch
  patch(pw);
  const b1 = await pw.chromium.launch();
  const p1 = await (await b1.newContext()).newPage(); await p1.goto(BLANK);
  const wired = await p1.evaluate(WIDTH(null)), computed2 = await p1.evaluate(COMPUTED);
  const p2 = await b1.newPage(); await p2.goto(BLANK);       // browser.newPage() makes its own context
  const wired2 = await p2.evaluate(WIDTH(null)), computed3 = await p2.evaluate(COMPUTED);
  await b1.close();
  if (computed2 !== 'space-all' || (squeezes && Math.abs(wired - flat) > 0.01)) fail('a page opened through the patched launch() is not squeezed-off: ' + wired + ' px, text-spacing-trim ' + computed2 + ', want space-all and ' + flat + ' px');
  if (computed3 !== 'space-all' || (squeezes && Math.abs(wired2 - flat) > 0.01)) fail('a page opened with browser.newPage() on the patched launch() is not squeezed-off: ' + wired2 + ' px, text-spacing-trim ' + computed3 + ', want space-all and ' + flat + ' px');
  if (squeezes) console.log('no-trim rule: ' + FULLWIDTH.length + ' full-width marks are ' + squeezed + ' px wide with the squeeze, ' + flat + ' px without; the patched launch gives ' + wired + ' px');
  else console.log('no-trim rule: this machine does not squeeze full-width punctuation (' + FULLWIDTH.length + ' marks are ' + flat + ' px wide with text-spacing-trim normal and with space-all, as in WebKit), so the rule changes nothing here; the pages are still opened through it and the checks below run as one more look at text that is not squeezed');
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
