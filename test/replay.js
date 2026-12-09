// A game can be played again exactly: new Game(io, { seed }) takes every random number of its own from a seeded source (first dealer, shuffles), every answer io gives
// is written down in g.log, and Game.replay(log) plays the same game again from the seed and those answers. The computers' ties are the io's choice: here they come
// from the io's own seeded stream (AI.discard's third argument), so nothing at all takes a number from Math.random.
// 1. Seeded games with switches picked at random (祁东 and 冷江), at least 2000 rounds. While they run Math.random throws, so nothing may take a number from it.
//    The same seed and the same choices give the same game again; Game.replay of the log (sent through JSON first) gives every event, the state after it and every
//    result exactly as played, uses every answer and asks io nothing.
// 2. One answer changed (a 胡 / 碰 / 跑 turned around, another 吃 plan or none, another card to discard): the replay is the same game up to that answer and another one
//    from the first event after it, for every kind of question.
// 3. Without rng: a game with Math.random replaced by a seeded stream is the same game as one with { seed } of that stream. Saves have the same fields as before.
// 4. Logs changed by hand: another seat, a card that cannot be played, a yes or no that is not true or false, answers left over, a new match where none is over,
//    the log of a loaded game. None of them may give a game without saying so: the replay throws, or tells where it went off the log (with an io to go on with, at the changed answer). Seed 0 is a seed.
// Usage: node test/replay.js [rounds=2000]. SEED=n picks other games. Exits 1 on any failure.
const E = require('../engine.js');
const ROUNDS = +process.argv[2] || 2000, SEED = +process.env.SEED || 20261209;
let fails = 0, checks = 0;
const fail = (...a) => { fails++; if (fails <= 10) console.log('FAIL', ...a); };
const eq = (name, a, b) => { checks++; const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) fail(name, x.slice(0, 300), '!==', y.slice(0, 300)); };
const realRandom = Math.random;
const noRandom = () => { throw new Error('Math.random was called'); };

// switches picked by a seeded source; the rest of a rule set as it is
function pickOpts(r) {
  const mode = r() < 0.5 ? 'qidong' : 'lengjiang', o = { mode };
  if (r() < 0.3) o.multiHu = false;
  if (r() < 0.3) o.paoAuto = false;
  if (r() < 0.3) o.mustHuDiscard = true;
  if (r() < 0.3) o.mingPao = mode !== 'qidong';
  if (r() < 0.15) o.huDiscard = false;
  if (r() < 0.2) o.dealerDoubleTiDraw = true;
  if (mode === 'lengjiang' && r() < 0.3) o.huangPenalty = 10;
  return o;
}
// what the game looks like after an event: every hand, meld, discard and score, the deck and the card on the table
const state = (g) => JSON.stringify([g.deck.length, g.deck[g.deck.length - 1], g.cur, g.dealer, g.players.map((p) => [p.hand, p.melds.map((m) => m.kind + m.cards), p.discards, p.score, p.total])]);
// an io whose own choices come from dec (declines now and then, a random plan or card now and then, the computers' choice otherwise, with their ties from dec too)
function chooser(dec, gref, asked) {
  const note = (q, p, args) => { if (asked) asked.push({ q, p, args }); };
  return {
    askHu: async (p, h, c, also) => { note('askHu', p, []); return dec() > 0.15; },
    askPeng: async (p, c) => { note('askPeng', p, []); return dec() > 0.2; },
    askPao: async (p, c, k) => { note('askPao', p, []); return dec() > 0.3; },
    askChi: async (p, c, plans) => { note('askChi', p, [plans]); const x = dec(); return x < 0.2 ? null : x < 0.4 ? plans[Math.floor(dec() * plans.length)] : E.AI.chi(gref.g.players[p], c, plans); },
    askDiscard: async (p, opts) => { note('askDiscard', p, [opts]); return dec() < 0.2 ? opts[Math.floor(dec() * opts.length)] : E.AI.discard(gref.g.players[p], opts, dec); }
  };
}
// plays `rounds` rounds; trace: every event with the state after it; at: how many events had come when each answer was given
async function play(opts, rounds, decSeed, withAsked) {
  const gref = {}, trace = [], at = [], asked = withAsked ? [] : null, results = [];
  const io = chooser(E.mulberry32(decSeed), gref, asked);
  for (const q of Object.keys(io)) { const f = io[q]; io[q] = async (...a) => { const r = await f(...a); at.push(trace.length); return r; }; }
  io.event = async (t, d) => { trace.push(t + JSON.stringify(d) + state(gref.g)); };
  const g = gref.g = new E.Game(io, opts);
  for (let i = 0; i < rounds; i++) { results.push(await g.playRound()); if (g.matchOver()) g.newMatch(); }
  return { g, trace, at, asked, results };
}
// fallback(gref): an io for the questions the log does not answer (gref.g is the replayed game once its first event has come)
async function replay(log, fallback) {
  const trace = [], gref = {};
  const io = Object.assign({}, fallback ? fallback(gref) : {}, { event: async (t, d, g) => { gref.g = g; trace.push(t + JSON.stringify(d) + state(g)); } });
  const r = await E.Game.replay(log, io);
  return Object.assign(r, { trace });
}
const diffAt = (a, b) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i === a.length && i === b.length ? -1 : i; };

// ---- 1. seeded games, played again and replayed ----
async function part1() {
  const r = E.mulberry32(SEED);
  let rounds = 0, games = 0, answers = 0; const kinds = {}, modes = {};
  while (rounds < ROUNDS) {
    const opts = Object.assign(pickOpts(r), { seed: Math.floor(r() * 2 ** 32) }), n = 10 + Math.floor(r() * 40), dec = Math.floor(r() * 2 ** 32), name = JSON.stringify(opts);
    const a = await play(opts, n, dec), b = await play(opts, n, dec);
    eq(name + ': the same seed and the same choices, the same game', diffAt(a.trace, b.trace), -1);
    eq(name + ': the same results', b.results, a.results);
    eq(name + ': the log', b.g.log, a.g.log);
    const log = JSON.parse(JSON.stringify(a.g.log));
    eq(name + ': the log has the seed, the switches and the rounds', [log.seed, log.opts, log.rounds], [opts.seed, Object.assign({}, opts, { seed: undefined }), n]);
    eq(name + ': one answer per question', log.answers.length, a.at.length);
    let rp;
    rounds += n; games++;
    try { rp = await replay(log); } catch (e) { fail(name + ': replay threw', e.message); continue; }
    eq(name + ': replay, the first event that differs (-1: none)', diffAt(a.trace, rp.trace), -1);
    eq(name + ': replay, the results', rp.results, a.results);
    eq(name + ': replay used every answer', [rp.game.replayed.used, rp.game.replayed.off], [log.answers.length, null]);
    eq(name + ': replay, its own log is the log', JSON.parse(JSON.stringify(rp.game.log)), log);
    answers += log.answers.length; modes[opts.mode] = (modes[opts.mode] || 0) + n;
    for (const x of log.answers) kinds[x.q] = (kinds[x.q] || 0) + 1;
  }
  console.log('part 1:', games, 'games,', rounds, 'rounds', JSON.stringify(modes) + ',', answers, 'answers', JSON.stringify(kinds));
  for (const q of ['askHu', 'askPeng', 'askPao', 'askChi', 'askDiscard']) if (!(kinds[q] > 20)) fail('part 1: too few answers of', q, kinds[q]);
  if (!(modes.qidong > ROUNDS / 4 && modes.lengjiang > ROUNDS / 4)) fail('part 1: both rule sets must be played', JSON.stringify(modes));
}

// ---- 2. one answer changed ----
function otherAnswer(x, args, r) {
  if (x.q === 'askChi') { const plans = args[0]; if (!x.a) return plans[Math.floor(r() * plans.length)]; const o = plans.filter((p) => JSON.stringify(p) !== JSON.stringify(x.a)); return o.length && r() < 0.5 ? o[0] : null; }
  if (x.q === 'askDiscard') { const o = args[0].filter((t) => t !== x.a); return o.length ? o[Math.floor(r() * o.length)] : undefined; }
  return !x.a;
}
async function part2() {
  const r = E.mulberry32(SEED + 1), done = {}, WANT = 12;
  let tries = 0;
  while (['askHu', 'askPeng', 'askPao', 'askChi', 'askDiscard'].some((q) => !(done[q] >= WANT)) && tries < 600) {
    tries++;
    const opts = Object.assign(pickOpts(r), { seed: Math.floor(r() * 2 ** 32) }), dec = Math.floor(r() * 2 ** 32), name = JSON.stringify(opts);
    if (r() < 0.5) opts.paoAuto = false;          // so that 跑 is asked often enough
    const a = await play(opts, 3, dec, true), log = JSON.parse(JSON.stringify(a.g.log));
    // the kind of question asked least so far, at a random place
    const need = ['askHu', 'askPeng', 'askPao', 'askChi', 'askDiscard'].sort((x, y) => (done[x] || 0) - (done[y] || 0));
    let k = -1;
    for (const q of need) { const idx = log.answers.map((x, i) => (x.q === q ? i : -1)).filter((i) => i >= 0); if (idx.length) { k = idx[Math.floor(r() * idx.length)]; break; } }
    if (k < 0) continue;
    const x = log.answers[k], alt = otherAnswer(x, a.asked[k].args, r);
    if (alt === undefined) continue;
    eq(name + ': the io was asked what the log says', [a.asked[k].q, a.asked[k].p], [x.q, x.p]);
    log.answers[k] = Object.assign({}, x, { a: alt });
    // after the change the questions may not be the ones in the log any more: those go to another chooser
    let rp;
    try { rp = await replay(log, (gref) => chooser(E.mulberry32(dec + 7), gref)); } catch (e) { fail(name + ': replay with answer ' + k + ' changed threw', e.message); continue; }
    const d = diffAt(a.trace, rp.trace);
    eq(name + ': ' + x.q + ' answer ' + k + ' changed from ' + JSON.stringify(x.a) + ' to ' + JSON.stringify(alt) + ': the replay is the same game up to it and another from the event after it', d, a.at[k]);
    if (!(rp.game.replayed.used > k)) fail(name + ': the changed answer was not used', rp.game.replayed.used, k);
    done[x.q] = (done[x.q] || 0) + 1;
  }
  console.log('part 2:', tries, 'games, answers changed:', JSON.stringify(done));
  for (const q of ['askHu', 'askPeng', 'askPao', 'askChi', 'askDiscard']) if (!(done[q] >= WANT)) fail('part 2: too few changed answers of', q, done[q]);
}

// ---- 3. without rng: Math.random, in the same order ----
async function part3() {
  const r = E.mulberry32(SEED + 2); let rounds = 0;
  for (let i = 0; i < 8; i++) {
    const opts = pickOpts(r), s = Math.floor(r() * 2 ** 32), dec = Math.floor(r() * 2 ** 32), n = 15, name = JSON.stringify(opts);
    Math.random = E.mulberry32(s); let a;
    try { a = await play(opts, n, dec); } finally { Math.random = noRandom; }
    const b = await play(Object.assign({}, opts, { seed: s }), n, dec);
    eq(name + ': without rng, Math.random seeded, is the game of { seed }: the first event that differs', diffAt(a.trace, b.trace), -1);
    eq(name + ': and the results', a.results, b.results);
    eq(name + ': its log has no seed and the same answers', [a.g.log.seed, a.g.log.answers], [null, b.g.log.answers]);
    // the save format: the same fields with and without a seed, and nothing of rng or log in it
    const sa = a.g.save({ type: 'end' }), sb = b.g.save({ type: 'end' });
    eq(name + ': save fields', [Object.keys(sa.flat).sort(), Object.keys(sa.players[0]).sort(), 'rng' in sa.flat || 'log' in sa.flat], [Object.keys(sb.flat).sort(), Object.keys(sb.players[0]).sort(), false]);
    eq(name + ': the saves are the same', sa, sb);
    // a save loaded with a seed takes no number from Math.random
    const g = E.Game.load({}, sb, { seed: 5 });
    eq(name + ': loaded with a seed', [g.dealer, g.round, typeof g.rng, g.log.seed, g.log.loaded], [b.g.dealer, n, 'function', 5, true]);
    rounds += 2 * n;
  }
  // a game that has an rng of its own (not a seed) is replayed with a fresh one of the same
  const a = await play({ mode: 'lengjiang', rng: E.mulberry32(77) }, 5, 3), log = JSON.parse(JSON.stringify(a.g.log));
  eq('an rng of its own: no seed in the log', log.seed, null);
  let threw = false; try { await E.Game.replay(log, {}); } catch (e) { threw = true; }
  eq('an rng of its own: replay without one throws', threw, true);
  const trace = []; await E.Game.replay(log, { event: async (t, d, g) => { trace.push(t + JSON.stringify(d) + state(g)); } }, { rng: E.mulberry32(77) });
  eq('an rng of its own: replayed with a fresh one, the first event that differs', diffAt(a.trace, trace), -1);
  console.log('part 3:', rounds, 'rounds');
}

// ---- 4. logs changed by hand ----
async function part4() {
  const r = E.mulberry32(SEED + 3), kinds = {};
  const outcome = async (log, k) => { try { const rp = await replay(log, (gref) => chooser(E.mulberry32(1), gref)); const off = rp.game.replayed.off; return off == null ? 'quiet' : k == null || off === k ? 'off' : 'late'; } catch (e) { return 'threw'; } };
  const pick = (log, f) => { const idx = log.answers.map((x, i) => (f(x) ? i : -1)).filter((i) => i >= 0); return idx.length ? idx[Math.floor(r() * idx.length)] : -1; };
  const changes = {
    seat: (log) => { const k = pick(log, () => true); if (k < 0) return false; const x = log.answers[k]; x.p = (x.p + 1) % (log.opts.mode === 'lengjiang' ? 3 : 4); return { k }; },
    'card not to play': (log, asked) => { const k = pick(log, (x) => x.q === 'askDiscard'); if (k < 0) return false; const no = [...Array(20).keys()].filter((t) => asked[k].args[0].indexOf(t) < 0); log.answers[k].a = no[Math.floor(r() * no.length)]; return { k }; },
    'yes as a string': (log) => { const k = pick(log, (x) => x.q === 'askPeng' && x.a === false); if (k < 0) return false; log.answers[k].a = 'no'; return { k }; },
    'answer left over': (log) => { log.answers.push(Object.assign({}, log.answers[log.answers.length - 1])); return { k: log.answers.length - 1 }; },
    'one round less': (log) => { if (log.rounds < 2) return false; log.rounds--; log.newMatch = log.newMatch.filter((at) => at <= log.rounds); return true; },
    'new match where none is over': (log) => { const at = 1 + Math.floor(r() * (log.rounds - 1)); if (log.newMatch.indexOf(at) >= 0) return false; log.newMatch.push(at); log.newMatch.sort((a, b) => a - b); return true; }
  };
  for (let i = 0; i < 24; i++) {
    const opts = Object.assign(pickOpts(r), { seed: Math.floor(r() * 2 ** 32) }), dec = Math.floor(r() * 2 ** 32), name = JSON.stringify(opts);
    const a = await play(opts, 6 + Math.floor(r() * 10), dec, true), orig = JSON.stringify(a.g.log);
    for (const [what, change] of Object.entries(changes)) {
      const log = JSON.parse(orig), how = change(log, a.asked);
      if (!how) continue;
      const got = await outcome(log, how.k);
      kinds[what] = (kinds[what] || 0) + 1;
      if (got === 'quiet') fail(name + ': ' + what + ': the replay gave a game without saying it went off the log');
      if (got === 'late') fail(name + ': ' + what + ': the replay took the changed answer ' + how.k + ' and went off the log only later');
    }
  }
  // a log of a loaded game is refused
  const b = await play({ mode: 'qidong', seed: 0 }, 2, 11);
  eq('seed 0 is a seed', b.g.log.seed, 0);
  eq('seed 0: replayed', (await replay(JSON.parse(JSON.stringify(b.g.log)))).game.replayed, { used: b.g.log.answers.length, off: null });
  const g = E.Game.load({}, b.g.save({ type: 'end' }), { seed: 0 });
  let threw = false; try { await E.Game.replay(g.log, {}); } catch (e) { threw = true; }
  eq('the log of a loaded game: replay throws', threw, true);
  console.log('part 4: changed logs', JSON.stringify(kinds));
  for (const what of Object.keys(changes)) if (!(kinds[what] >= 5)) fail('part 4: too few logs changed by', what, kinds[what]);
}

(async () => {
  Math.random = noRandom;
  try { await part1(); await part2(); await part3(); await part4(); } catch (e) { fail('threw', e.stack); } finally { Math.random = realRandom; }
  console.log(checks + ' checks, ' + fails + ' failures');
  process.exit(fails ? 1 : 0);
})();
