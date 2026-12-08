// Turns Chromium's squeeze of full-width punctuation off, so that its text is set the way WebKit sets it (B-55).
//
// CSS text-spacing-trim: Chromium's default ("normal") takes half an em off each of two full-width punctuation marks that stand next to each other (，“ 。” （放 ...),
// WebKit leaves them at a full em. A line of Chinese with a few such pairs is 0.5 to 1.5 em shorter in Chromium than in WebKit, so a row that just fits here wraps there:
// the four switches of the start page needed 417 stage px in WebKit and had 416 (PR #16), and only CI's WebKit job could see it. With
//     *{text-spacing-trim:space-all !important}
// on the page Chromium squeezes nothing; a measurement made for PR #16 took the 冷江 start page at 375x620 that way (margin above and below -1.52 css px) and WebKit gave -1.518.
//
// Use:  NOTRIM=1 node -r ./test/notrim.js test/ui.js          every page every context of that run opens gets the rule, before its own scripts run
// The rule goes in as a constructable style sheet from an init script, so it is on every document (a page that navigates, an iframe) without the test files knowing, and
// the tutorial's test, which this change does not touch, is covered the same way. Without NOTRIM in the environment, loading this file does nothing.
//
// It only has something to turn off where Chromium squeezes: that takes a font with the half-width forms of the marks (Noto Sans CJK has them; the WenQuanYi and IPA fonts of the
// CI machines do not, and the Chromium there sets the marks like WebKit does), so on those machines it changes nothing, and test/ui-notrim.js says so.
//
// How close this is to WebKit: it is the one difference in how the two set Chinese text that is known to change a line break. It does not make Chromium WebKit: the
// widths of the fonts the machine has, position:sticky inside the scaled stage, touch scrolling, tap targets and the rest of WebKit's layout are not touched, and the WebKit
// job of CI stays the judge of what WebKit does. `npm run test:ui` runs the geometry checks of the start page and the result pages this way (test/ui-notrim.js; with
// NOTRIM_TUTORIAL=1 the whole of test/ui-tutorial.js, too, which costs two more minutes).
'use strict';
const CSS = '*{text-spacing-trim:space-all !important}';
const stats = { contexts: 0 };

function patch(pw) {
  const init = (css) => { const sheet = new CSSStyleSheet(); sheet.replaceSync(css); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; };
  const BrowserType = Object.getPrototypeOf(pw.chromium), launch = BrowserType.launch;
  BrowserType.launch = async function (...args) {
    const browser = await launch.apply(this, args);
    const newContext = browser.newContext;
    browser.newContext = async function (...a) {           // browser.newPage() goes through this one, too
      const ctx = await newContext.apply(this, a);
      await ctx.addInitScript(init, CSS);
      stats.contexts++;
      return ctx;
    };
    return browser;
  };
}

if (process.env.NOTRIM) {
  patch(require('playwright'));
  // asked for and never used would be a run that proves nothing
  process.on('exit', (code) => {
    console.log('NOTRIM: text-spacing-trim off in ' + stats.contexts + ' browser context(s)');
    if (!stats.contexts && !code) { console.log('NOTRIM was set but no browser context was opened: the rule was never applied'); process.exitCode = 1; }
  });
}
module.exports = { CSS, patch };
