// 本地存档: Game.save / Game.load / resumeRound of engine.js, and the store of saves.js is not here (test/ui.js, part saves).
// 1. Same continuation. A seeded game (all seats played by the computers' own choices, with seeded yes / no answers so that 过胡 and 不碰 marks come up) is played for a few rounds
//    and everything that happens is written down: every question with its answer, every event, the table after each of them, every result and every settlement. At random stable
//    points (a seat is asked which card to play; a round has ended) the game is saved, sent through JSON.stringify / JSON.parse, loaded into a NEW Game and played on from there with
//    the same random stream (the stream's state is taken with the save: the page has no such state, there the deck's order is what is saved). What the new game writes down must be,
//    line for line, what the first game wrote from that point on. The rule switches are drawn per game, so every combination comes up; 祁东 and 冷江 each as many games (of 1 to 4 and 1 to 8
//    rounds) as it takes to play ROUNDS rounds, 2000 by default; up to two saves of each game are played on.
// 2. Round trip: load(save(g)) saves to the same data again, load keeps nothing of the data it was given, and a save is not changed by playing on.
// 3. Bad data: every broken save in BAD must throw (the page shows such a save as unreadable), and none may change the data.
// 4. A save written before a rule switch existed (the field is missing) loads with the rule set's value; one written before nFlips (the cards flipped in the
//    round, for 地胡) gets it from the table.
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
const table = (g) => g.dealer + '/' + g.round + '/' + g.matches + '/' + g.nDiscards + '/' + g.nFlips + '/' + (g.fines || []).join('.') + '/' + g.deck.join('') + '/' + (g.cur ? g.cur.p + '.' + g.cur.c + g.cur.src : '-') + '/' +
  g.players.map((pl) => [pl.score, pl.total, pl.hand.join(''), pl.melds.map((m) => m.kind + m.t + ':' + m.cards.join('.') + ':' + m.hu).join(','), pl.discards.join('.'),
    pl.noChi ? Array.from(pl.noChi).sort((a, b) => a - b).join('.') : '', pl.noPeng ? Array.from(pl.noPeng).sort((a, b) => a - b).join('.') : '', pl.passedHu, pl.dead, pl.mingpao, pl.played].join(';')).join('|');
const SW = ['huDiscard', 'mustHuDiscard', 'mingPao', 'paoAuto', 'multiHu', 'dealerDoubleTiDraw'];
function drawOpts(mode) {
  const o = { mode };
  for (const k of SW) if (rnd() < 0.6) o[k] = rnd() < 0.5;            // 40%: the rule set's own value
  if (mode === 'lengjiang' && rnd() < 0.4) o.huangPenalty = 10;
  if (mode === 'lengjiang' && rnd() < 0.6) o.paoCap = rnd() < 0.5 ? 100 : 200;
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
    for (const k of Object.keys(g)) if (typeof g[k] !== 'object' && typeof g[k] !== 'function' && ['dealer', 'round', 'matches', 'nDiscards', 'nFlips'].indexOf(k) < 0 && g2[k] !== g[k]) fail(where, 'field ' + k, g2[k], g[k]);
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
// the same for a save at a discard, with the reason load must give (the text after 存档读不了：). The broken melds pass the first meld check (a known kind, three or four
// cards, t and 胡息 in range) and break only the second (cards that fit the kind); 21 good melds break only the length of the list.
const BAD_WHY = {
  'a card on the table that is a number': [(d) => { d.cur = 5; }, '桌上的牌'], 'a card on the table that is no card': [(d) => { d.cur = { p: 0, c: 20, src: 'flip' }; }, '桌上的牌'],
  'a card on the table from no seat': [(d) => { d.cur = { p: 9, c: 1, src: 'flip' }; }, '桌上的牌'], 'a card on the table from another source': [(d) => { d.cur = { p: 0, c: 1, src: 'chi' }; }, '桌上的牌'],
  'melds that are no list': [(d) => { d.players[0].melds = {}; }, '门子'], '21 melds': [(d) => { d.players[0].melds = Array(21).fill({ kind: 'peng', t: 0, cards: [0, 0, 0], hu: 1 }); }, '门子'],
  'a meld of two cards': [(d) => { d.players[0].melds.push({ kind: 'chi', t: -1, cards: [0, 1], hu: 0 }); }, '门子'],
  'a 吃 of four cards': [(d) => { d.players[0].melds.push({ kind: 'chi', t: -1, cards: [0, 1, 2, 2], hu: 0 }); }, '门子'],
  'a 吃 whose taken card is not in it': [(d) => { d.players[0].melds.push({ kind: 'chi', t: 5, cards: [0, 1, 2], hu: 0 }); }, '门子'],
  'a 碰 of four cards': [(d) => { d.players[0].melds.push({ kind: 'peng', t: 3, cards: [3, 3, 3, 3], hu: 1 }); }, '门子'],
  'a 提 of three cards': [(d) => { d.players[0].melds.push({ kind: 'ti', t: 3, cards: [3, 3, 3], hu: 9 }); }, '门子'],
  'a 跑 of three cards': [(d) => { d.players[0].melds.push({ kind: 'pao', t: 3, cards: [3, 3, 3], hu: 6 }); }, '门子'],
  'a 偎 of four cards': [(d) => { d.players[0].melds.push({ kind: 'wei', t: 3, cards: [3, 3, 3, 3], hu: 3 }); }, '门子'],
  'a 偎 without its card': [(d) => { d.players[0].melds.push({ kind: 'wei', t: -1, cards: [3, 3, 3], hu: 3 }); }, '门子'],
  'a 碰 of another card': [(d) => { d.players[0].melds.push({ kind: 'peng', t: 3, cards: [3, 3, 4], hu: 1 }); }, '门子'],
  'a count of flipped cards below 0': [(d) => { d.flat.nFlips = -1; }, '庄或局数'], 'a count of flipped cards that is no whole number': [(d) => { d.flat.nFlips = 0.5; }, '庄或局数'],
  'no score': [(d) => { delete d.players[1].score; }, 'score'], 'a score that is true': [(d) => { d.players[1].score = true; }, 'score'],
  'no total': [(d) => { delete d.players[2].total; }, 'total'], 'a total that is false': [(d) => { d.players[2].total = false; }, 'total'], 'a total that is a string': [(d) => { d.players[2].total = '0'; }, 'total'],
  'another seat a card short (the card in the deck)': [(d) => { const q = d.players[(d.at.p + 1) % d.players.length], t = q.hand.findIndex((x) => x > 0); q.hand[t]--; d.deck.push(t); }, '别家的张数不对'],
  'another seat a card short (the card among its discards)': [(d) => { const q = d.players[(d.at.p + 2) % d.players.length], t = q.hand.findIndex((x) => x > 0); q.hand[t]--; q.discards.push(t); }, '别家的张数不对']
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
  // the same, and the message says which check refused it (a save broken in one way is refused by that check, not by another one before it)
  for (const name of Object.keys(BAD_WHY)) {
    const [fn, why] = BAD_WHY[name], d = JSON.parse(good.json); fn(d);
    let msg = null; try { E.Game.load({}, d); } catch (e) { msg = e.message; }
    if (msg !== '存档读不了：' + why) fail('bad data: ' + name + ': want 存档读不了：' + why + ', got ' + (msg == null ? 'no error' : msg));
    n++;
  }
  // a save taken at the end of a round may have fewer than four of a card (the 醒 card turned after a win is gone), never more
  { const end = snaps.find((s) => s.at.type === 'end'), cnt = (d) => { const c = Array(20).fill(0); d.deck.forEach((t) => c[t]++); for (const p of d.players) { p.hand.forEach((x, t) => { c[t] += x; }); p.discards.forEach((t) => c[t]++); p.melds.forEach((m) => m.cards.forEach((t) => c[t]++)); } return c; };
    const four = (d) => cnt(d).indexOf(4);
    for (const [name, fn] of [['a fifth card in the deck', (d) => { d.deck.push(four(d)); }], ['a fifth card among the discards', (d) => { d.players[1].discards.push(four(d)); }]]) {
      const d = JSON.parse(end.json); fn(d); let msg = null; try { E.Game.load({}, d); } catch (e) { msg = e.message; }
      if (msg !== '存档读不了：牌不齐') fail('bad data at the end of a round: ' + name + ': want 存档读不了：牌不齐, got ' + (msg == null ? 'no error' : msg)); n++;
    }
    { const d = JSON.parse(end.json); d.players[0].discards.length ? d.players[0].discards.pop() : d.deck.pop(); try { E.Game.load({}, d); } catch (e) { fail('a save at the end of a round with a card fewer is refused: ' + e.message); } n++; } }
  // a meld whose 胡息 was changed, in a save that has one
  { const d = JSON.parse(good.json), m = d.players.find((p) => p.melds.length).melds[0]; m.hu += 1; let threw = false; try { E.Game.load({}, d); } catch (e) { threw = true; } if (!threw) fail('bad data: a meld with another 胡息 loaded'); n++; }
  // written before a switch existed: the field is missing, the rule set's value is used; fields this engine does not know are not taken
  { const d = JSON.parse(good.json); delete d.flat.multiHu; d.flat.someLaterSwitch = true; d.flat.playRound = 'x'; const g2 = E.Game.load({}, d);
    if (g2.multiHu !== E.MODES.qidong.multiHu) fail('a save without multiHu does not load with the rule set\'s value'); if ('someLaterSwitch' in g2 || typeof g2.playRound !== 'function') fail('load took a field this engine does not have'); n++; }
  // written before 放炮封顶 was a switch: such a match goes on with 100 on a discard and on 地胡, as it was played until then, whatever the rule set's value is now (and whatever dapao / loss the save has)
  { const M = E.MODES.lengjiang, was = M.paoCap, lj = new E.Game({}, { mode: 'lengjiang', paoCap: 200 }), end = JSON.stringify(lj.save({ type: 'end' }));
    if (JSON.parse(end).flat.paoCap !== 200 || E.Game.load({}, JSON.parse(end)).paoCap !== 200) fail('a save does not keep 放炮封顶 200');
    for (const v of [100, 200]) { M.paoCap = v; const d = JSON.parse(end); delete d.flat.paoCap; d.flat.dapao = 100; d.flat.loss = 100; const g2 = E.Game.load({}, d);
      if (g2.paoCap !== 100 || 'dapao' in g2 || 'loss' in g2) fail('a save without paoCap does not go on with 100 (the rule set has ' + v + '): ' + g2.paoCap); n++; }
    M.paoCap = was; }
  // written before 放炮不胡罚: no fines, nobody fined
  { const d = JSON.parse(good.json); delete d.fines; const g2 = E.Game.load({}, d); if (JSON.stringify(g2.fines) !== JSON.stringify(Array(g2.n).fill(0))) fail('a save without fines does not load with nobody fined: ' + JSON.stringify(g2.fines)); n++; }
  // written before nFlips (地胡 is a win on the round's first card): 0 cards flipped, unless the table shows that a card has come out although nothing was discarded,
  // that is, the seat that owes a card is not the dealer, or a meld other than a 提 lies on the table. Three rounds of 祁东 from a stacked deck, each saved where a seat is
  // first asked which card to play: the dealer's first discard, nothing out yet (0); the dealer has two 提 and discards nothing, seat 1 flips 五 and the dealer 碰 it (1);
  // the dealer has two 提, seat 1 flips 五 onto its own 五五五 and 提 it, so it owes a card and the only meld it made is a 提 (1).
  { const kit = require('./kit.js');
    const first = async (hands, shown, next, pengBy) => {
      const left = Array(20).fill(4); for (const t of [].concat(...hands.filter(Boolean), [shown], next)) left[t]--;
      const pool = []; for (let t = 0; t < 20; t++) for (let k = 0; k < left[t]; k++) pool.push(t);
      const full = hands.map((h) => (h ? h.slice() : [])), open = hands.map((h, i) => (h ? -1 : i)).filter((i) => i >= 0);
      for (let k = 0; open.some((i) => full[i].length < 14); k++) { const i = open[k % open.length]; if (full[i].length < 14) full[i].push(pool.shift()); }      // the open seats in turn: two of a card at most
      const order = []; for (let c = 0; c < 14; c++) for (const h of full) order.push(h[c]);
      let json = null;
      const g = new E.Game({ askHu: async () => false, askPeng: async (p) => p === pengBy, askPao: async () => true, askChi: async () => null,
        askDiscard: async (p, o) => { if (!json) json = JSON.stringify(g.save({ type: 'discard', p })); return o[0]; } }, { mode: 'qidong' });
      g.dealer = 0; g.rng = kit.stackedDeck(order.concat([shown], next)); await g.playRound();
      const d = JSON.parse(json), saved = d.flat.nFlips; delete d.flat.nFlips;
      return [d.at.p, d.flat.nDiscards, saved, E.Game.load({}, d).nFlips];
    };
    const TWO_TI = [8, 8, 8, 8, 17, 17, 17, 17, 14, 15, 18, 19];          // 九九九九 捌捌捌捌 and four more; the dealer discards nothing
    const got = [await first([[4, 7, 8, 10, 12, 14, 17, 18, 13, 5, 15, 19, 16, 11], null, null, null], 9, []), await first([TWO_TI.concat([4, 4]), null, null, null], 16, [4], 0),
      await first([TWO_TI.concat([0, 1]), [4, 4, 4, 0, 2, 3, 5, 6, 7, 10, 11, 12, 13, 9], null, null], 16, [4])];
    if (JSON.stringify(got) !== JSON.stringify([[0, 0, 0, 0], [0, 0, 1, 1], [1, 0, 1, 1]])) fail('a save without nFlips: [seat that owes a card, discards, nFlips saved, nFlips loaded without it] ' + JSON.stringify(got)); n++; }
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
