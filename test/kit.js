// Shared helpers for the node checks in test/ (no browser, no dependencies). See docs/development.md, "测试工具 test/kit.js".
//   check(o)          counting asserts: { eq, ok, fail, done, checks, fails }; CASE=<text> in the environment counts only the checks whose name contains it
//   hand(s), cards(s) cards written as characters: 一..十 are 0..9, 壹..拾 are 10..19 (engine.js numbers them so); spaces are ignored
//   seeded(seed)      a mulberry32 stream, the same numbers as engine.js's mulberry32
//   withRandom(r, fn) Math.random is r while fn runs (also while the promise fn returns is pending), and is put back afterwards whatever happens
//   noRandom(msg)     a Math.random that throws: for games that must take every number from their own streams
//   runSeed(), partSeed(seed, name)  the seed of a random check (SEED from the environment, or a new one) and a seed of its own for each named part of it
//   scriptedIo(s, o)  an io whose questions are answered by a script, and by the computers where the script says nothing
//   stackedDeck(order) a g.rng for playRound's shuffle that deals `order` first
// ENGINE=<path> (as in test/multihu.js and test/lj-penalty.js) makes kit.E, and the computers of scriptedIo, that engine.js.
'use strict';
const path = require('path');
const E = require(process.env.ENGINE ? path.resolve(process.env.ENGINE) : '../engine.js');

// ---- counting asserts ----
// o.limit: print only the first `limit` failures (they are all counted); o.width: cut the JSON of got and want to this many characters in a FAIL line.
// eq(name, got, want): one check, equal as JSON. ok(name, cond, ...more): one check, cond must be true. fail(...what): a failure that is not a check of its own.
// done(o): prints the summary line and returns the exit code (0 or 1); it also sets process.exitCode to 1 on any failure, so a script may simply end.
//   done()                     "N checks, M failures"
//   done({ name })             "<name>: all N checks passed" or "M failure(s) in N checks" (the line most scripts here print)
//   done((checks, fails) => s) any other line
function check(o) {
  o = o || {};
  const limit = o.limit == null ? Infinity : o.limit, width = o.width == null ? Infinity : o.width;
  const s = { checks: 0, fails: 0 };
  const cut = (x) => (x === undefined ? 'undefined' : x.length > width ? x.slice(0, width) : x);
  const fail = (...what) => { s.fails++; if (s.fails <= limit) console.log('FAIL', ...what); };
  // CASE (environment): only the checks whose name contains it are counted and printed, e.g. CASE=QD.hei for one rule's cases (test/rule-ids.js); the rest pass uncounted
  const only = process.env.CASE, skip = (name) => !!only && String(name).indexOf(only) < 0;
  const eq = (name, got, want) => { if (skip(name)) return true; s.checks++; const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) fail(name + ': got ' + cut(a) + ', want ' + cut(b)); return a === b; };
  const ok = (name, cond, ...more) => { if (skip(name)) return true; s.checks++; if (!cond) fail(name, ...more); return !!cond; };
  const done = (how) => {
    const line = typeof how === 'function' ? how(s.checks, s.fails)
      : how && how.name ? (s.fails ? s.fails + ' failure(s) in ' + s.checks + ' checks' : how.name + ': all ' + s.checks + ' checks passed')
        : s.checks + ' checks, ' + s.fails + ' failures';
    console.log(line);
    if (s.fails) process.exitCode = 1;
    return s.fails ? 1 : 0;
  };
  return { eq, ok, fail, done, get checks() { return s.checks; }, get fails() { return s.fails; } };
}

// ---- cards ----
const SN = '一二三四五六七八九十', BN = '壹贰叁肆伍陆柒捌玖拾';
// '一二三 壹壹' -> [0, 1, 2, 10, 10]; an unknown character throws (a typo must not become some other card)
function cards(s) {
  const out = [];
  for (const ch of Array.from(s)) {
    if (/\s/.test(ch)) continue;
    const a = SN.indexOf(ch), b = BN.indexOf(ch);
    if (a < 0 && b < 0) throw new Error('kit.cards: not a card: ' + JSON.stringify(ch) + ' in ' + JSON.stringify(s));
    out.push(a >= 0 ? a : 10 + b);
  }
  return out;
}
// '一二三 壹壹' -> the 20 counts a player's hand is kept in (pl.hand)
function hand(s) { const h = Array(20).fill(0); for (const t of cards(s)) h[t]++; return h; }

// ---- random numbers ----
const seeded = (seed) => E.mulberry32(seed);
const noRandom = (msg) => () => { throw new Error(msg || 'Math.random was called'); };
function withRandom(rng, fn) {
  const real = Math.random;
  Math.random = rng;
  let r;
  try { r = fn(); } catch (e) { Math.random = real; throw e; }
  if (r && typeof r.then === 'function') return r.then((v) => { Math.random = real; return v; }, (e) => { Math.random = real; throw e; });
  Math.random = real;
  return r;
}

// ---- seeds of the random checks (test/sim.js, test/hucheck.js, test/flow.js) ----
// runSeed(): SEED from the environment (a whole number from 0 to 4294967295, as a check prints it), or a new random one; a SEED that is not such a number throws.
// partSeed(seed, name): a seed of its own for one part of a check (a rule set, a hand size), worked out from the run's seed and the part's name, so that a run
// of that part alone, with the same SEED, plays exactly what it played in the whole run. A check runs each part inside withRandom(seeded(partSeed(...)), ...):
// every number of that part (the shuffles, the computers' ties, the check's own answers) then comes from that stream.
function runSeed() {
  const env = process.env.SEED;
  if (env == null || env === '') return require('crypto').randomInt(0, 4294967296);
  const n = Number(env);
  if (!/^\d+$/.test(env.trim()) || !(n <= 4294967295)) throw new Error('SEED must be a whole number from 0 to 4294967295, as a check prints it; got ' + JSON.stringify(env));
  return n;
}
function partSeed(seed, name) {
  let h = (2166136261 ^ seed) >>> 0;      // FNV-1a over the name, started from the seed
  for (const ch of String(name)) { h ^= ch.codePointAt(0) || 0; h = Math.imul(h, 16777619) >>> 0; }
  return h;
}

// ---- an io from a script ----
// script: for each of askHu, askPeng, askPao, askChi, askDiscard either
//   a function (called with the question's own arguments, its answer is the answer),
//   an array (the answers in order; once it is used up the computers answer),
//   any other value (always that answer),
//   or nothing: the computers answer, as ui.js has them answer: 胡 碰 跑 yes, 吃 AI.chi, the card AI.discard with the table in view (its ties from o.rng).
// script.event: called with every event (type, d, g). Events are also kept in io.events as [type, d] unless o.keepEvents is false.
// The computers need the game: set io.game = g after new Game(io, ...) (Game.replay passes it with each event, and io.game is set from that).
// o.rng: the stream for the computers' ties (AI.discard's third argument); without it they take Math.random.
function scriptedIo(script, o) {
  script = script || {}; o = o || {};
  const io = { game: null, events: [] };
  const seat = (p) => { if (!io.game) throw new Error('kit.scriptedIo: set io.game = g before the game asks anything'); return io.game.players[p]; };
  const AI_ANSWER = {
    askHu: () => true, askPeng: () => true, askPao: () => true,
    askChi: (p, c, plans) => E.AI.chi(seat(p), c, plans),
    askDiscard: (p, opts) => E.AI.discard(seat(p), opts, o.rng, io.game.tableFor(p))
  };
  for (const q of Object.keys(AI_ANSWER)) {
    const s = script[q];
    if (typeof s === 'function') io[q] = async (...a) => s(...a);
    else if (Array.isArray(s)) { let i = 0; io[q] = async (...a) => (i < s.length ? s[i++] : AI_ANSWER[q](...a)); }
    else if (s !== undefined) io[q] = async () => s;
    else io[q] = async (...a) => AI_ANSWER[q](...a);
  }
  io.event = async (type, d, g) => {
    if (g) io.game = g;
    if (o.keepEvents !== false) io.events.push([type, d]);
    if (script.event) await script.event(type, d, g);
  };
  return io;
}

// ---- a stacked deck ----
// playRound shuffles 4 x 20 cards (in card order) from the back with g.rng (j = floor(rng() x (i + 1))) and deals with deck.pop(). The stream returned here
// steers that shuffle so that the cards come out in `order` (as dealt: seat by seat, then the dealer's shown card, then the flips), followed by the cards
// `order` leaves over in card order. Set it as g.rng just before playRound. More than four of a card throws; so does asking it for a number it does not have.
function stackedDeck(order) {
  const left = Array(20).fill(4);
  for (const t of order) if (--left[t] < 0) throw new Error('kit.stackedDeck: more than four of card ' + t);
  const full = order.slice(); for (let t = 0; t < 20; t++) for (let k = 0; k < left[t]; k++) full.push(t);
  const want = full.slice().reverse(), deck = []; for (let t = 0; t < 20; t++) for (let k = 0; k < 4; k++) deck.push(t);
  const rs = [];
  for (let i = 79; i > 0; i--) { let j = i; while (deck[j] !== want[i]) j--; rs.push((j + 0.5) / (i + 1)); const x = deck[i]; deck[i] = deck[j]; deck[j] = x; }
  return () => { if (!rs.length) throw new Error('kit.stackedDeck: the stacked deck has no more numbers'); return rs.shift(); };
}

module.exports = { E, check, cards, hand, seeded, noRandom, withRandom, runSeed, partSeed, scriptedIo, stackedDeck };
