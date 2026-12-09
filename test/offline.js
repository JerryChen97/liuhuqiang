// What the four browser scripts share so that a run does not depend on the network and cannot hang without a word. One line in each: require('./offline.js').
//
// 1. No web fonts. index.html asks fonts.googleapis.com for Noto Sans SC and Noto Serif SC, and every browser context of a run fetched the style sheet and some twenty font files
//    from fonts.gstatic.com again (a context has its own cache; a run opens a few hundred). The pages are opened as file://, so a font answer without its CORS header is a console
//    error, and test/ui-tutorial.js counts console errors: one bad answer from Google made a red run on main (99cfa6f) with nothing wrong in the code. With `display=swap` the
//    text is also set in the font of the machine first and in Noto when it arrives, so what a check measured 300 ms after the page opened depended on how fast Google answered.
//    Simply answering the two hosts with nothing is not an option: the readings of the checks are those of the pages set in Noto (375x620: the start page scrolls by 38 px in
//    Noto and by 29 px in the WenQuanYi Zen Hei of the CI machines), so that would be another layout than the one players get and the one the limits were set on.
//    Here every request to the two hosts is answered from test/fonts/: the style sheet Google sends and the font files (slices of the two families, by unicode-range) the
//    pages of the checks ask for, each under the first 16 hex digits of the SHA-1 of its URL. Nothing leaves the machine, the fonts are there within milliseconds, and the
//    readings are those of Noto every time. A request for a file that is not in test/fonts/ (new text on a page can need a slice no page needed before) goes to the network as
//    it did before, and the run says so at its end and names the command that records it. The fonts are under the SIL Open Font License (test/fonts/OFL-NotoSansSC.txt, OFL-NotoSerifSC.txt).
//    WEBFONTS=record saves what is missing (run the scripts with it after changing the text of a page, and commit the new files); WEBFONTS=live leaves the requests alone;
//    WEBFONTS=fail aborts them all, which is what a dead network did to the page before this file, and is how its calibration is run.
// 2. A watchdog. A script that stops printing (a page operation that never comes back: page.evaluate has no timeout of its own) or runs too long used to sit until the 30 minutes
//    of the CI job ran out and showed as "cancelled" with no line saying where. Now it prints where it was (the last line the script printed, the page opened last, the time) and
//    exits with 1. UI_TIMEOUT_MIN is the limit for the whole script (25 minutes; the longest, test/ui.js, takes about 10 on CI), UI_STALL_MIN the limit for the time between two
//    lines of output (5 minutes; the longest gap in the CI logs is 44 seconds). 0 turns either off.
// test/ui-notrim.js runs test/ui.js as a child process: the child has its own watchdog and its own routes, and the parent's clock does not run while it waits for the child
// (a tick that comes late is taken as "this process was not running", not as a stall).
'use strict';
const FONT_HOSTS = /^https?:\/\/fonts\.(googleapis|gstatic)\.com\//;
const MODE = process.env.WEBFONTS || 'local';
const fs = require('fs'), path = require('path'), DIR = path.join(__dirname, 'fonts');
const stats = { contexts: 0, local: 0, network: [], recorded: 0, dropped: 0, lastPage: 'no page opened yet' };
const fileOf = (url) => path.join(DIR, require('crypto').createHash('sha1').update(url).digest('hex').slice(0, 16) + (/\.woff2(\?|$)/.test(url) ? '.woff2' : /\/css2?\?/.test(url) ? '.css' : '.bin'));
const TYPE = { '.woff2': 'font/woff2', '.css': 'text/css; charset=utf-8', '.bin': 'application/octet-stream' };

async function answer(route) {
  if (process.env.FONT_DELAY) await new Promise((ok) => setTimeout(ok, +process.env.FONT_DELAY));          // FONT_DELAY=<ms>: every font answer comes that much later, as on a slow CI machine (how the wait for the fonts in test/ui.js 飞牌 was calibrated)
  const url = route.request().url(), file = fileOf(url), headers = { 'access-control-allow-origin': '*' };      // the pages are file://: a font needs the CORS header
  if (fs.existsSync(file)) { stats.local++; return route.fulfill({ status: 200, contentType: TYPE[path.extname(file)], headers, body: fs.readFileSync(file) }); }
  if (stats.network.indexOf(url) < 0) stats.network.push(url);
  if (MODE !== 'record') return route.continue();
  const res = await route.fetch();
  if (res.ok()) { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(file, await res.body()); stats.recorded++; }
  return route.fulfill({ response: res });
}

function patch(pw) {
  // on the prototype the browser types share, as test/notrim.js does: its patch is put on top of this one, and a `launch` set on pw.chromium itself would hide it
  const BrowserType = Object.getPrototypeOf(pw.chromium), launch = BrowserType.launch;
  BrowserType.launch = async function (...args) {
    const browser = await launch.apply(this, args), name = this.name();
    const newContext = browser.newContext;
    browser.newContext = async function (...a) {           // browser.newPage() goes through this one, too
      const ctx = await newContext.apply(this, a);
      stats.contexts++;
      const vp = a[0] && a[0].viewport;
      ctx.on('page', () => { stats.lastPage = name + ' context ' + stats.contexts + (vp ? ' (' + vp.width + 'x' + vp.height + ')' : ''); });
      if (MODE === 'fail') await ctx.route(FONT_HOSTS, (route) => route.abort('internetdisconnected'));
      // a context that closes while one of its requests is being answered makes the answer throw: nobody is waiting for that font any more
      else if (MODE !== 'live') await ctx.route(FONT_HOSTS, (route) => answer(route).catch(() => { stats.dropped++; }));
      return ctx;
    };
    return browser;
  };
}

function watchdog() {
  const minutes = (name, dflt) => { const v = process.env[name]; return v === undefined || v === '' || isNaN(+v) ? dflt : +v; };
  const total = minutes('UI_TIMEOUT_MIN', 25) * 60000, stall = minutes('UI_STALL_MIN', 5) * 60000, TICK = 1000;
  const t0 = Date.now(), script = require('path').basename(process.argv[1] || 'script');
  let last = '(nothing printed yet)', lastAt = t0, tickAt = t0;
  const log = console.log;
  console.log = function (...a) { last = a.map(String).join(' ').replace(/\s+/g, ' ').trim().slice(0, 300) || last; lastAt = Date.now(); return log.apply(this, a); };
  const mins = (ms) => (ms / 60000).toFixed(1) + ' min';
  const stop = (why) => {
    log('\nWATCHDOG ' + script + ': ' + why + '\n  running for ' + mins(Date.now() - t0) + '; the check that hangs is the one after this line, the last one printed (' + mins(Date.now() - lastAt) + ' ago):\n    ' + last +
      '\n  page opened last: ' + stats.lastPage + '\n  limits: UI_TIMEOUT_MIN=' + total / 60000 + ', UI_STALL_MIN=' + stall / 60000 + ' (minutes; 0 turns one off)');
    process.exit(1);
  };
  setInterval(() => {
    const now = Date.now();
    if (now - tickAt > 5 * TICK) lastAt += now - tickAt - TICK;          // this process was not running (waiting in spawnSync, or the machine stopped it): not a stall
    tickAt = now;
    if (total && now - t0 > total) stop('the whole script took longer than ' + mins(total));
    if (stall && now - lastAt > stall) stop('nothing printed for ' + mins(stall));
  }, TICK).unref();
}

patch(require('playwright'));
watchdog();
if (['local', 'record', 'live', 'fail'].indexOf(MODE) < 0) { console.error('WEBFONTS=' + MODE + ': unknown value. local (the default), record, live or fail'); process.exit(2); }
if (MODE !== 'local') console.log('WEBFONTS=' + MODE + ': ' + { live: 'the pages fetch their web fonts from Google', fail: 'every request for a web font is aborted', record: 'web font files that are not in test/fonts/ are fetched and saved there' }[MODE]);
// said at the end, so that a log shows the routes were in place and whether anything went over the network
process.on('exit', () => {
  if (!stats.contexts || MODE === 'live' || MODE === 'fail') return;
  console.log('web fonts: ' + stats.local + ' request(s) answered from test/fonts/ in ' + stats.contexts + ' browser context(s), ' + stats.network.length + ' file(s) not there' + (MODE === 'record' ? ' (' + stats.recorded + ' saved now: commit them)' : ''));
  if (stats.network.length && MODE !== 'record') console.log('  these went to the network, as all of them did before test/offline.js; `WEBFONTS=record node ' + path.relative(process.cwd(), process.argv[1] || 'test/ui.js') + '` saves them into test/fonts/:\n' + stats.network.map((u) => '    ' + u).join('\n'));
});
module.exports = { FONT_HOSTS, patch, stats, fileOf };
