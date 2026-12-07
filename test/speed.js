// Keeps the browser tests at the speed they were written for.
//
// The page has three speeds for the computers' moves (ui.js, SPEEDS): 快 is the waits the page always had (800 ms after a flip, a discard or a meld, 450 ms after a card drops),
// 中 waits 1.6 times and 慢 2.5 times as long, and a page nobody has chosen a speed on opens on 中. The browser tests play hundreds of hands and were timed on the old waits:
// on 中 every one of them would take 1.6 times as long (test/ui.js alone runs about 10 minutes in CI).
//
// So every browser context a test opens gets an init script that stores the choice 快 before the page's own scripts run, the way a player who chose 快 on an earlier visit has it
// stored. Only a context that has no choice stored gets it: a test that stores something itself (a choice, rubbish) and loads the page again keeps what it stored.
// The speed checks of test/ui.js need pages as a new player gets them: plain(browser, options) opens a context without the init script.
//
// Use: require('./speed.js') in a browser test, after require('playwright'). test/ui-notrim.js runs test/ui.js, which has it.
'use strict';
const KEY = 'hnzp.speed.v1';          // SPEED_KEY in ui.js
const state = { keep: true, contexts: 0 };
function patch(pw) {
  const init = (key) => { try { if (localStorage.getItem(key) == null) localStorage.setItem(key, 'fast'); } catch (e) { /* no storage on this document: the page falls back to its default */ } };
  const BrowserType = Object.getPrototypeOf(pw.chromium), launch = BrowserType.launch;
  BrowserType.launch = async function (...args) {
    const browser = await launch.apply(this, args);
    const newContext = browser.newContext;
    browser.newContext = async function (...a) {           // browser.newPage() goes through this one, too
      const ctx = await newContext.apply(this, a);
      if (state.keep) { await ctx.addInitScript(init, KEY); state.contexts++; }
      return ctx;
    };
    return browser;
  };
}
// a context as a new player has it: nothing stored, the page opens on its default speed
async function plain(browser, options) { state.keep = false; try { return await browser.newContext(options); } finally { state.keep = true; } }
patch(require('playwright'));
module.exports = { KEY, plain, state };
