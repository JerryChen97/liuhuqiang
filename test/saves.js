// 本地存档 (B-76): Game.save / Game.load / resumeRound of engine.js, and the store of ui.js is not here (test/ui.js, part saves).
// 1. Same continuation. A seeded game (all seats played by the computers' own choices, with seeded yes / no answers so that 过胡 and 不碰 marks come up) is played for a few rounds
//    and everything that happens is written down: every question with its answer, every event, the table after each of them, every result and every settlement. At random stable
//    points (a seat is asked which card to play; a round has ended) the game is saved, sent through JSON.stringify / JSON.parse, loaded into a NEW Game and played on from there with
//    the same random stream (the stream's state is taken with the save: the page has no such state, there the deck's order is what is saved). What the new game writes down must be,
//    line for line, what the first game wrote from that point on. The rule switches are drawn per game, so every combination comes up; 祁东 and 冷江 each as many games (of 1 to 4 and 1 to 8
//    rounds) as it takes to play ROUNDS rounds, 2000 by default; up to two saves of each game are played on.
// 2. Round trip: load(save(g)) saves to the same data again, load keeps nothing of the data it was given, and a save is not changed by playing on.
// 3. Bad data: every broken save in BAD must throw (the page shows such a save as unreadable), and none may change the data.
// 4. A save written before a rule switch existed (the field is missing) loads with the rule set's value.
// The things that must have come up (a save with a 过胡 mark, a settled 冷江 match after a load, ...) are counted over all games of the run, not per rule set, and only those that come up
// dozens of times in a run of the default size are asked for: the rare ones (a 死手, 打明跑, 一炮多响 after a load) are printed and not asked for, since a change of a rule moves every game.
// Usage: node test/saves.js [rounds per rule set = 2000] [seed = 20261208]
//        SAVES_ENGINE=/path/to/engine.js SAVES_DIGEST=1 node test/saves.js   plays only the first 300 games of each rule set, without a save, on that engine and prints the digest of what happened:
//        the same number on main's engine.js and on this one says a game that is never saved plays as it did (the run without SAVES_ENGINE prints its digest, too).
'use strict';
const path = require('path');
const E = require(process.env.SAVES_ENGINE ? path.resolve(process.env.SAVES_ENGINE) : '../engine.js');
const ROUNDS_MIN = +process.argv[2] || 2000, SEED = +process.argv[3] || 20261208, DIGEST_ONLY = !!process.env.SAVES_DIGEST;
let bad = 0;
const fail = (...a) => { bad++; if (bad <= 12) console.log('FAIL', ...a); };
// one random stream for the game (it stands in for Math.random, which the engine and the computers use), with a state that can be read and put back
let rs = 1;
const rnd = () => { rs = (rs + 0x6D2B79F5) >>> 0; let t = rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
Math.random = rnd;
// a second stream decides where saves are taken, so that taking one does not move the game's stream
let ps = 7;
const prnd = () => { ps = (ps + 0x6D2B79F5) >>> 0; let t = ps; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (str, h) => { h = h == null ? 2166136261 : h; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
// the table as a line: everything a player or the engine could tell two games apart by
const table = (g) => g.dealer + '/' + g.round + '/' + g.matches + '/' + g.nDiscards + '/' + (g.fines || []).join('.') + '/' + g.deck.join('') + '/' + (g.cur ? g.cur.p + '.' + g.cur.c + g.cur.src : '-') + '/' +
  g.players.map((pl) => [pl.score, pl.total, pl.hand.join(''), pl.melds.map((m) => m.kind + m.t + ':' + m.cards.join('.') + ':' + m.hu).join(','), pl.discards.join('.'),
    pl.noChi ? Array.from(pl.noChi).sort((a, b) => a - b).join('.') : '', pl.noPeng ? Array.from(pl.noPeng).sort((a, b) => a - b).join('.') : '', pl.passedHu, pl.dead, pl.mingpao, pl.played].join(';')).join('|');
const SW = ['huDiscard', 'mustHuDiscard', 'mingPao', 'paoAuto', 'multiHu', 'dealerDoubleTiDraw'];
function drawOpts(mode) {
  const o = { mode };
  for (const k of SW) if (rnd() < 0.6) o[k] = rnd() < 0.5;            // 40%: the rule set's own value
  if (mode === 'lengjiang' && rnd() < 0.4) o.huangPenalty = 10;
  if (mode === 'qidong' && rnd() < 0.2) o.xing = false;
  return o;
}
// Plays g on. from: null (a new game), or the at of the save g was loaded from. log gets a line for everything that happens; snaps (may be null) gets the saves.
async function drive(g, rounds, log, snaps, from, seen) {
  const io = g.io;
  io.askHu = async (p, h, c, also) => { const a = rnd() < 0.85; log.push('askHu ' + p + ' ' + h.hu + ' ' + c + ' ' + (also || []).join('.') + ' ' + a); return a; };
  io.askPeng = async (p, c) => { const a = rnd() < 0.7; log.push('askPeng ' + p + ' ' + c + ' ' + a); return a; };
  io.askPao = async (p, c, kind) => { const a = rnd() < 0.8; log.push('askPao ' + p + ' ' + c + ' ' + kind + ' ' + a); return a; };
  io.askChi = async (p, c, plans) => { const a = rnd() < 0.8 ? E.AI.chi(g.players[p], c, plans) : null; log.push('askChi ' + p + ' ' + c + ' ' + plans.length + ' ' + JSON.stringify(a)); return a; };
  io.askDiscard = async (p, opts) => {
    if (snaps && prnd() < 0.06) snaps.push({ at: { type: 'discard', p }, json: JSON.stringify(g.save({ type: 'discard', p })), rs, i: log.length, table: table(g) });
    const a = rnd() < 0.15 ? opts[Math.floor(rnd() * opts.length)] : E.AI.discard(g.players[p], opts);
    log.push('askDiscard ' + p + ' ' + opts.join('.') + ' ' + a); return a;
  };
  io.event = async (type, d) => { log.push(type + ' ' + JSON.stringify(d) + ' ' + table(g)); };
  let r = null, resumed = from && from.type === 'discard';
  for (;;) {
    if (!from || resumed) {
      r = resumed ? await g.resumeRound() : await g.playRound(); resumed = false;
      log.push('result ' + JSON.stringify(r) + ' ' + table(g));
      if (seen) { if (r.type === 'huang') seen.huang++; if (r.winners) seen.multi++; }
      if (snaps && prnd() < 0.25) snaps.push({ at: { type: 'end' }, json: JSON.stringify(g.save({ type: 'end' })), rs, i: log.length, table: table(g) });
    }
    from = null;
    if (g.round >= rounds) return;
    if (g.matchOver()) { log.push('match ' + JSON.stringify(g.newMatch()) + ' ' + table(g)); if (seen) seen.match++; }
  }
}
const SEEN = { discard: 0, end: 0, passedHu: 0, noPeng: 0, noChi: 0, dead: 0, mingpao: 0, round2: 0, melds: 0, total: 0, matches: 0, huang: 0, multi: 0, match: 0, played0: 0 };
async function one(mode, seed, ROUNDS) {
  rs = seed >>> 0; ps = (seed * 31 + 5) >>> 0;
  const opts = drawOpts(mode), rounds = 1 + Math.floor(rnd() * ROUNDS), log = [], snaps = [];
  const g = new E.Game({}, opts);
  await drive(g, rounds, log, DIGEST_ONLY ? null : snaps, null, null);
  let h = hash(JSON.stringify(opts)); for (const l of log) h = hash(l, h);
  if (DIGEST_ONLY) return { h, rounds: g.round };
  // at most two of the saves of a game are played on (the first and the last would both be near an end: any two)
  const pick = snaps.length <= 2 ? snaps : [snaps[Math.floor(prnd() * snaps.length)], snaps[Math.floor(prnd() * snaps.length)]];
  for (const s of pick) {
    const data = JSON.parse(s.json), where = mode + ' seed ' + seed + ' ' + JSON.stringify(opts) + ' save at line ' + s.i + ' (' + s.at.type + ')';
    let g2;
    try { g2 = E.Game.load({}, data); } catch (e) { fail(where, 'load threw', e.message); continue; }
    if (JSON.stringify(data) !== s.json) fail(where, 'load changed the data it was given');
    if (table(g2) !== s.table) fail(where, 'the loaded table is not the saved one');
    if (JSON.stringify(g2.save(s.at)) !== s.json) fail(where, 'save(load(save)) is not the same data');
    for (const k of Object.keys(g)) if (typeof g[k] !== 'object' && typeof g[k] !== 'function' && ['dealer', 'round', 'matches', 'nDiscards'].indexOf(k) < 0 && g2[k] !== g[k]) fail(where, 'field ' + k, g2[k], g[k]);
    if (JSON.stringify(g2.mode) !== JSON.stringify(g.mode)) fail(where, 'mode', JSON.stringify(g2.mode));
    const P = g2.players;
    SEEN[s.at.type]++; if (P.some((pl) => pl.passedHu > 0)) SEEN.passedHu++; if (P.some((pl) => pl.noPeng && pl.noPeng.size)) SEEN.noPeng++; if (P.some((pl) => pl.noChi && pl.noChi.size)) SEEN.noChi++;
    if (P.some((pl) => pl.dead)) SEEN.dead++; if (P.some((pl) => pl.mingpao)) SEEN.mingpao++; if (g2.round > 1) SEEN.round2++; if (P.some((pl) => pl.melds.length)) SEEN.melds++;
    if (P.some((pl) => pl.total)) SEEN.total++; if (g2.matches) SEEN.matches++; if (s.at.type === 'discard' && P.some((pl) => !pl.played)) SEEN.played0++;
    const log2 = [], rest = log.slice(s.i);
    rs = s.rs;
    try { await drive(g2, rounds, log2, null, s.at, SEEN); } catch (e) { fail(where, 'playing on threw', e.stack); continue; }
    if (log2.length !== rest.length) fail(where, 'played on for ' + log2.length + ' lines, the game without a save for ' + rest.length);
    for (let i = 0; i < Math.min(log2.length, rest.length); i++) if (log2[i] !== rest[i]) { fail(where, 'line ' + i + ' after the save differs\n   saved: ' + log2[i].slice(0, 300) + '\n  direct: ' + rest[i].slice(0, 300)); break; }
    if (JSON.stringify(data) !== s.json) fail(where, 'playing on changed the save');
  }
  return { h, rounds: g.round };
}
// ---- bad data: each entry breaks a good save in one way; load must throw ----
const BAD = {
  'null': () => null, 'a string': () => 'x', 'a list': () => [], 'a number': () => 3,
  'another version': (d) => { d.v = 2; }, 'no version': (d) => { delete d.v; }, 'an unknown rule set': (d) => { d.mode = 'changsha'; }, 'a rule set that is an object key': (d) => { d.mode = 'constructor'; },
  'no flat': (d) => { delete d.flat; }, 'a switch that is a string': (d) => { d.flat.mingPao = 'yes'; }, 'a dealer that is no seat': (d) => { d.flat.dealer = 9; }, 'a round that is NaN': (d) => { d.flat.round = null; },
  'another scoring': (d) => { d.flat.scoring = 'x'; }, 'another number of players': (d) => { d.flat.n = 5; }, 'a score that is a string': (d) => { d.players[0].score = '1'; },
  'one player less': (d) => { d.players.pop(); }, 'a hand of 19 kinds': (d) => { d.players[0].hand.pop(); }, 'five of a card in hand': (d) => { d.players[0].hand[3] = 5; },
  'a card missing from the deck': (d) => { d.deck.pop(); }, 'a card too many in the deck': (d) => { d.deck.push(d.deck[0]); }, 'a deck card that is no card': (d) => { d.deck[0] = 20; }, 'a deck that is no list': (d) => { d.deck = 'abc'; },
  'a card on the table at a discard': (d) => { d.cur = { p: 0, c: d.deck.pop(), src: 'flip' }; }, 'a seat that is no seat': (d) => { d.at.p = 7; }, 'a seat that owes no card': (d) => { d.at.p = (d.at.p + 1) % d.players.length; },
  'no at': (d) => { delete d.at; }, 'an at of another kind': (d) => { d.at.type = 'chi'; }, 'a 臭牌 list that is a string': (d) => { d.players[1].noChi = 'x'; }, 'a player field that is an object': (d) => { d.players[1].passedHu = { a: 1 }; },
  'no 过胡 mark': (d) => { delete d.players[2].passedHu; }, 'a meld of an unknown kind': (d) => { d.players[0].melds.push({ kind: 'gang', t: 0, cards: [0, 0, 0], hu: 0 }); },
  'a discard that is no card': (d) => { d.players[0].discards.push(-1); }, 'a player that is null': (d) => { d.players[1] = null; }, 'no hand': (d) => { delete d.players[0].hand; },
  'fines that are no list': (d) => { d.fines = 'x'; }, 'fines of one seat less': (d) => { d.fines.pop(); }, 'a fine below 0': (d) => { d.fines[0] = -30; }
};
async function badData() {
  rs = 99; ps = 99;
  let good = null;
  const g = new E.Game({}, { mode: 'qidong' }), log = [], snaps = [];
  for (let k = 0; k < 50 && !good; k++) { await drive(g, g.round + 1, log, snaps, null, null); good = snaps.find((s) => s.at.type === 'discard' && JSON.parse(s.json).players.some((p) => p.melds.length)); }
  if (!good) { fail('bad data: no save to break'); return 0; }
  E.Game.load({}, JSON.parse(good.json));
  let n = 0;
  for (const name of Object.keys(BAD)) {
    const d = JSON.parse(good.json), r = BAD[name](d), data = r === undefined ? d : r, before = JSON.stringify(data);
    let threw = false; try { E.Game.load({}, data); } catch (e) { threw = /存档读不了/.test(e.message); if (!threw) fail('bad data: ' + name + ': threw something else: ' + e.message); threw = true; }
    if (!threw) fail('bad data: ' + name + ': loaded without a word');
    if (JSON.stringify(data) !== before) fail('bad data: ' + name + ': load changed the data');
    n++;
  }
  // a meld whose 胡息 was changed, in a save that has one
  { const d = JSON.parse(good.json), m = d.players.find((p) => p.melds.length).melds[0]; m.hu += 1; let threw = false; try { E.Game.load({}, d); } catch (e) { threw = true; } if (!threw) fail('bad data: a meld with another 胡息 loaded'); n++; }
  // written before a switch existed: the field is missing, the rule set's value is used; fields this engine does not know are not taken
  { const d = JSON.parse(good.json); delete d.flat.multiHu; d.flat.someLaterSwitch = true; d.flat.playRound = 'x'; const g2 = E.Game.load({}, d);
    if (g2.multiHu !== E.MODES.qidong.multiHu) fail('a save without multiHu does not load with the rule set\'s value'); if ('someLaterSwitch' in g2 || typeof g2.playRound !== 'function') fail('load took a field this engine does not have'); n++; }
  // written before RL-30: no fines, nobody fined
  { const d = JSON.parse(good.json); delete d.fines; const g2 = E.Game.load({}, d); if (JSON.stringify(g2.fines) !== JSON.stringify(Array(g2.n).fill(0))) fail('a save without fines does not load with nobody fined: ' + JSON.stringify(g2.fines)); n++; }
  // load keeps nothing of the data: changing the data afterwards does not change the game
  { const d = JSON.parse(good.json), g2 = E.Game.load({}, d), t = table(g2); d.deck.length = 0; d.players[0].hand[0] = 4; d.players[0].discards.push(1); d.players[0].melds.length = 0; if (table(g2) !== t) fail('the loaded game shares lists with the data'); n++; }
  // resumeRound only where a round can be taken up
  { const g2 = E.Game.load({}, JSON.parse(snaps.find((s) => s.at.type === 'end').json)); let threw = false; try { await g2.resumeRound(); } catch (e) { threw = true; } if (!threw) fail('resumeRound played on from the end of a round'); n++; }
  return n;
}
(async () => {
  const t0 = Date.now();
  for (const [mode, ROUNDS] of [['qidong', 4], ['lengjiang', 8]]) {
    let h = 0, rounds = 0, N = 0;
    for (let i = 0; DIGEST_ONLY ? i < 300 : rounds < ROUNDS_MIN; i++, N++) { const r = await one(mode, SEED + i * 7919 + (mode === 'qidong' ? 0 : 1e6), ROUNDS); h = hash(String(r.h), h || undefined); rounds += r.rounds; }
    console.log(mode + ': ' + N + ' games, ' + rounds + ' rounds, digest of the games as played without a load: ' + h);
  }
  if (DIGEST_ONLY) return;
  const n = await badData();
  console.log('saves played on: ' + (SEEN.discard + SEEN.end) + ' (' + SEEN.discard + ' at a discard, ' + SEEN.end + ' at the end of a round); bad saves refused and other checks: ' + n);
  console.log('seen in a save or after a load: ' + JSON.stringify(SEEN));
  // counted over both rule sets and every switch; each of these comes up dozens of times or more in a run of the default size
  if (ROUNDS_MIN >= 2000) for (const k of ['discard', 'end', 'passedHu', 'noPeng', 'noChi', 'round2', 'melds', 'total', 'matches', 'huang', 'match', 'played0']) if (SEEN[k] < 10) fail('came up only ' + SEEN[k] + ' times in this run: ' + k);
  console.log('bad: ' + bad + '  (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
