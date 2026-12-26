// 跑牌自己决定 (paoAuto false) on hand-built positions. Every expected value below is written out by hand from the rule, none is read
// from the engine: who is asked, in which order, what the table looks like afterwards, and which marks a "no" must leave alone.
//   * Only the 跑 becomes a question: a 偎 (own flip onto a pair) and a 提 (own flip onto three, or onto a 偎 on the table) are never asked.
//   * Asked (askPao(p, c, kind), true = 跑): a 偎 on the table whose fourth card is flipped or discarded by somebody else, a 碰 on the table whose
//     fourth card is FLIPPED (by anybody, the owner too), three of a kind in hand whose fourth card is flipped or discarded by somebody else.
//     A 碰's fourth card discarded by another seat is not asked: it could never be a 跑.
//   * Order: everybody who can win first, then the 跑, then the 吃. (The 碰 question sits between the two in the engine, but it is never asked for such a
//     card: a 碰 needs exactly two of it in a hand, and the other three are with the seat that can 跑.) A "yes" ends the card; a "no" changes nothing at
//     all (no 臭牌, no 过张, no 过胡 value, no 打明跑 mark) and the card goes on to the 吃 question, or falls in front of whoever put it out.
//   * 打明跑 (the discarder of a 偎'd card may not 吃 or 碰 any more): in 祁东 for a 跑 that happened only; in 冷江 (on there by default) the discard is what bars,
//     so the owner's no to the 跑 leaves the mark all the same (the one thing a "no" does there).
//   * A 死手 is not asked: its 跑 stays automatic. The computers are not asked either way (they always say yes, in ui.js).
//   * paoAuto true (the default of both rule sets) never calls askPao.
// Usage: node test/pao.js. Exits 1 on any failure.
const E = require('../engine.js'), kit = require('./kit.js');
const nm = E.cname, tl = kit.cards;
const K = kit.check(), eq = K.eq;

// Card 五 (4) is the card on the table in every position. JUNK cannot make a group with 五 (no 三 四 六 七 伍) and never forms three of a kind.
const C = 4, JUNK = '一二八九十壹贰叁陆柒捌玖拾';
const junk = (n, skip) => { const pool = Array.from(JUNK).filter((ch) => !(skip || '').includes(ch)); if (n > pool.length * 2) throw new Error('not enough junk'); return Array.from({ length: n }, (_, i) => pool[i % pool.length]).join(''); };
const meld = (kind, ch) => { const t = tl(ch)[0]; return { kind, t, cards: Array(kind === 'ti' || kind === 'pao' ? 4 : 3).fill(t), hu: { ti: [9, 12], pao: [6, 9], wei: [3, 6], peng: [1, 3] }[kind][t >= 10 ? 1 : 0] }; };
const hand0 = kit.hand;

// o.opts: Game options. o.seats: { seat: { hand: 'string of cards', melds: [...], dead: true } }. o.say: who says yes to what (hu, pao: seat → bool, chi: seat → plan index or -1).
// o.act: [seat, card, 'flip' | 'discard']. Returns what the engine asked, did and left behind.
async function play(o) {
  const asked = [], events = [], say = o.say || {};
  const io = {
    askHu: async (p, h, c) => { asked.push(['hu', p, h.hu]); return !!(say.hu && say.hu[p]); },
    askPeng: async (p, c) => { asked.push(['peng', p]); return false; },
    askChi: async (p, c, plans) => { asked.push(['chi', p]); const k = say.chi && say.chi[p] != null ? say.chi[p] : -1; return k >= 0 ? plans[k] : null; },
    askDiscard: async (p, opts) => opts[0],
    event: async (type, d) => { events.push([type, d.p, d.kind, d.c]); }
  };
  if (!o.noAskPao) io.askPao = async (p, c, kind) => { asked.push(['pao', p, c, kind]); return !!(say.pao && say.pao[p]); };
  const g = new E.Game(io, Object.assign({ mode: 'qidong' }, o.opts));
  g.deck = Array(40).fill(0).map((_, i) => i % 20);
  const [P, c, src] = o.act;
  for (let i = 0; i < g.n; i++) {
    const x = (o.seats || {})[i] || {}, pl = g.players[i];
    pl.hand = hand0(x.hand || ''); pl.melds = (x.melds || []).map((m) => Object.assign({}, m, { cards: m.cards.slice() })); pl.discards = []; pl.noChi = new Set(); pl.noPeng = new Set(); pl.passedHu = 0; pl.dead = !!x.dead; pl.mingpao = false;
  }
  // the position must not hide a win or a chance to 碰 behind the question being tested (the one position that wants a win says so)
  for (let i = 0; i < g.n; i++) { const h = E.checkHu(g.players[i], c, i === P ? 'self' : src); if (h && h.hu >= g.minHu && !(o.winner === i)) throw new Error('position of ' + o.name + ': seat ' + i + ' could win on ' + nm(c)); }
  const res = await g.react(P, c, src);
  const T = [...Array(g.n).keys()];
  return { g, res, asked, events, melds: T.map((i) => g.players[i].melds.map((m) => [m.kind, m.cards.slice(), m.hu])), hand: T.map((i) => g.players[i].hand.slice()),
    discards: T.map((i) => g.players[i].discards.slice()), noChi: T.map((i) => [...g.players[i].noChi].sort((a, b) => a - b)), noPeng: T.map((i) => [...g.players[i].noPeng].sort((a, b) => a - b)),
    passedHu: T.map((i) => g.players[i].passedHu), mingpao: T.map((i) => g.players[i].mingpao), dead: T.map((i) => g.players[i].dead) };
}
const J11 = junk(11), NONE = [[], [], [], []];
const PAO4 = ['pao', [C, C, C, C], 6], WEI3 = ['wei', [C, C, C], 3], PENG3 = ['peng', [C, C, C], 1];
const R = { auto: {}, ask: { paoAuto: false } };
const one = (seat, v, n) => { const a = Array(n || 4).fill(null).map(() => []); a[seat] = v; return a; };

(async () => {
  // ---- 偎 on the table, the fourth card flipped by another seat ----
  for (const yes of [true, false]) {
    const name = '偎 + another seat flips 五, ' + (yes ? '跑' : '不跑'), r = await play({ name, opts: R.ask, seats: { 0: { hand: J11, melds: [meld('wei', '五')] } }, act: [1, C, 'flip'], say: { pao: { 0: yes } } });
    eq(name + ': the only question', r.asked, [['pao', 0, C, 'wei']]);
    if (yes) {
      eq(name + ': the 偎 becomes a 跑 (六 胡息 for a small card), nothing else on the table', r.melds, [[PAO4], [], [], []]);
      eq(name + ': then seat 0 has to discard', [r.res.type, r.res.p], ['discard', 0]);
      eq(name + ': the flipper may not 吃 or 碰 that card later (臭牌), nobody else is marked', [r.noChi, r.noPeng], [one(1, [C]), one(1, [C])]);
      eq(name + ': discards', r.discards, NONE); eq(name + ': events', r.events, [['meld', 0, 'pao', C]]);
    } else {
      eq(name + ': the 偎 stays', r.melds, [[WEI3], [], [], []]);
      eq(name + ': the card falls in front of the flipper, next seat 2 flips', [r.res.type, r.res.p, r.discards], ['draw', 2, one(1, [C])]);
      eq(name + ': marks: only the flipper got the card as its own 臭牌 (吃 and 碰), nothing for seat 0', [r.noChi, r.noPeng, r.passedHu, r.mingpao], [one(1, [C]), one(1, [C]), [0, 0, 0, 0], [false, false, false, false]]);
      eq(name + ': events: the card dropped, no meld', r.events, [['drop', 1, undefined, C]]);
    }
  }
  // ---- 偎 on the table, the fourth card DISCARDED by another seat: 打明跑 only if the 跑 happens ----
  for (const yes of [true, false]) for (const ming of [true, false]) {
    const name = '偎 + seat 2 discards 五, ' + (yes ? '跑' : '不跑') + ', 打明跑 ' + (ming ? '开' : '关');
    const seats = { 0: { hand: J11, melds: [meld('wei', '五')] }, 2: { hand: '九十' + junk(10, '八九十') }, 1: { hand: junk(11, '八九十') } };
    const r = await play({ name, opts: Object.assign({ mingPao: ming }, R.ask), seats, act: [2, C, 'discard'], say: { pao: { 0: yes } } });
    eq(name + ': the only question', r.asked, [['pao', 0, C, 'wei']]);
    eq(name + ': marks of seat 0 (the one asked) are untouched', [r.noChi[0], r.noPeng[0], r.passedHu[0], r.mingpao[0], r.dead[0]], [[], [], 0, false, false]);
    eq(name + ': 打明跑 mark on the discarder: only after a 跑, only when the switch is on', r.mingpao, [false, false, yes && ming, false]);
    if (yes) eq(name + ': 跑', [r.melds[0], r.res.type, r.res.p, r.discards], [[PAO4], 'discard', 0, NONE]);
    else eq(name + ': 不跑', [r.melds[0], r.res.type, r.res.p, r.discards], [[WEI3], 'draw', 3, one(2, [C])]);
    // what the mark does: seat 1 flips 八, seat 2 holds 九十 and could 吃 it (八九十) unless it is barred
    const again = await (async () => {
      const asked = [], io = { askHu: async () => false, askPeng: async () => false, askChi: async (p) => { asked.push(p); return null; }, askPao: async () => false, askDiscard: async (p, o) => o[0], event: async () => {} };
      r.g.io = io; r.g.deck = Array(20).fill(0); await r.g.react(1, 7, 'flip'); return asked;
    })();
    eq(name + ': then seat 2 is asked to 吃 八 (with 九十) unless 打明跑 barred it', again, yes && ming ? [] : [2]);
  }
  // ---- the same in 冷江: the local rule is about the card that was put out, so the discarder is barred whether or not the owner 跑s; 打明跑 is on unless the game says otherwise ----
  for (const yes of [true, false]) for (const ming of [null, true, false]) {
    const name = '冷江 偎 + seat 2 discards 五, ' + (yes ? '跑' : '不跑') + ', 打明跑 ' + (ming == null ? 'as the rule set has it' : ming ? '开' : '关'), barred = ming !== false;
    const seats = { 0: { hand: junk(17), melds: [meld('wei', '五')] }, 1: { hand: junk(17, '八九十') }, 2: { hand: '九十' + junk(15, '八九十') } };
    const r = await play({ name, opts: Object.assign({ mode: 'lengjiang', paoAuto: false }, ming == null ? {} : { mingPao: ming }), seats, act: [2, C, 'discard'], say: { pao: { 0: yes } } });
    eq(name + ': the only question', r.asked, [['pao', 0, C, 'wei']]);
    eq(name + ': 打明跑 mark on the discarder only', r.mingpao, [false, false, barred]);
    if (yes) eq(name + ': 跑', [r.melds[0], r.res.type, r.res.p, r.discards], [[PAO4], 'discard', 0, [[], [], []]]);
    else eq(name + ': 不跑', [r.melds[0], r.res.type, r.res.p, r.discards], [[WEI3], 'draw', 0, [[], [], [C]]]);
    eq(name + ': nobody loses 胡息 for it (不受罚)', r.g.players.map((pl) => pl.score), [0, 0, 0]);
    const asked = []; r.g.io = { askHu: async () => false, askPeng: async () => false, askChi: async (p) => { asked.push(p); return null; }, askPao: async () => false, askDiscard: async (p, o) => o[0], event: async () => {} };
    r.g.deck = Array(20).fill(0); await r.g.react(1, 7, 'flip');
    eq(name + ': then seat 2 is asked to 吃 八 (with 九十) unless 打明跑 barred it', asked, barred ? [] : [2]);
  }
  for (const src of ['flip', 'discard']) {          // not a 打明跑: the fourth card was flipped, or the other three are in a hand (nobody could see them)
    const name = '冷江 ' + (src === 'flip' ? '偎 + seat 2 flips 五' : 'three 五 in hand + seat 2 discards 五') + ', 不跑: nobody is barred';
    const r = await play({ name, opts: { mode: 'lengjiang', paoAuto: false }, seats: { 0: src === 'flip' ? { hand: junk(17), melds: [meld('wei', '五')] } : { hand: '五五五' + junk(17) } }, act: [2, C, src] });
    eq(name, [r.asked, r.mingpao], [[['pao', 0, C, src === 'flip' ? 'wei' : 'kan']], [false, false, false]]);
  }
  // ---- 碰 on the table ----
  for (const yes of [true, false]) {
    const name = '碰 + another seat flips 五, ' + (yes ? '跑' : '不跑'), r = await play({ name, opts: R.ask, seats: { 0: { hand: J11, melds: [meld('peng', '五')] } }, act: [3, C, 'flip'], say: { pao: { 0: yes } } });
    eq(name + ': the only question (kind peng)', r.asked, [['pao', 0, C, 'peng']]);
    if (yes) eq(name + ': 碰 becomes 跑', [r.melds[0], r.res.type, r.res.p, r.noChi], [[PAO4], 'discard', 0, one(3, [C])]);
    else eq(name + ': 碰 stays, card falls in front of seat 3, then seat 0 flips', [r.melds[0], r.res.type, r.res.p, r.discards, r.noChi, r.noPeng], [[PENG3], 'draw', 0, one(3, [C]), one(3, [C]), one(3, [C])]);
  }
  for (const yes of [true, false]) {
    const name = '碰 + its owner flips 五 himself, ' + (yes ? '跑' : '不跑'), r = await play({ name, opts: R.ask, seats: { 0: { hand: J11, melds: [meld('peng', '五')] } }, act: [0, C, 'flip'], say: { pao: { 0: yes } } });
    eq(name + ': the only question (it is a 跑, not a 提)', r.asked, [['pao', 0, C, 'peng']]);
    if (yes) eq(name + ': 跑, no mark on anybody (nobody else took it)', [r.melds[0], r.res.type, r.res.p, r.noChi, r.noPeng], [[PAO4], 'discard', 0, NONE, NONE]);
    else eq(name + ': 碰 stays, the card falls in front of seat 0 and is his own 臭牌', [r.melds[0], r.res.type, r.res.p, r.discards, r.noChi, r.noPeng], [[PENG3], 'draw', 1, one(0, [C]), one(0, [C]), one(0, [C])]);
  }
  for (const auto of [false, true]) {
    const name = '碰 + seat 2 discards 五 (' + (auto ? 'paoAuto' : 'paoAuto false') + '): never a 跑, never a question', r = await play({ name, opts: auto ? {} : R.ask, noAskPao: auto, seats: { 0: { hand: J11, melds: [meld('peng', '五')] } }, act: [2, C, 'discard'] });
    eq(name, [r.asked, r.melds[0], r.res.type, r.res.p, r.discards], [[], [PENG3], 'draw', 3, one(2, [C])]);
  }
  // ---- three of a kind in hand ----
  for (const src of ['discard', 'flip']) for (const yes of [true, false]) {
    const name = 'three 五 in hand + seat 1 ' + (src === 'flip' ? 'flips' : 'discards') + ' 五, ' + (yes ? '跑' : '不跑'), r = await play({ name, opts: R.ask, seats: { 0: { hand: '五五五' + J11 } }, act: [1, C, src], say: { pao: { 0: yes } } });
    eq(name + ': the only question (kind kan)', r.asked, [['pao', 0, C, 'kan']]);
    if (yes) eq(name + ': 跑, the three leave the hand', [r.melds[0], r.hand[0][C], r.res.type, r.res.p, r.noChi], [[PAO4], 0, 'discard', 0, one(1, [C])]);
    else eq(name + ': 不跑, the three stay in the hand, the card falls in front of seat 1', [r.melds[0], r.hand[0][C], r.res.type, r.res.p, r.discards, r.noChi, r.noPeng, r.passedHu[0], r.mingpao], [[], 3, 'draw', 2, one(1, [C]), one(1, [C]), one(1, [C]), 0, NONE.map(() => false)]);
  }
  // ---- the seat that can 跑 is not seat 0: the question names the right seat, the marks and the next seat follow from it ----
  for (const yes of [true, false]) {
    const name = '偎 of seat 2 + seat 3 flips 五, ' + (yes ? '跑' : '不跑'), r = await play({ name, opts: R.ask, seats: { 2: { hand: J11, melds: [meld('wei', '五')] } }, act: [3, C, 'flip'], say: { pao: { 2: yes } } });
    eq(name + ': the only question, to seat 2', r.asked, [['pao', 2, C, 'wei']]);
    if (yes) eq(name + ': seat 2 跑, then seat 2 discards; the flipper (seat 3) got the 臭牌', [r.melds, r.res.type, r.res.p, r.noChi, r.noPeng, r.discards], [[[], [], [PAO4], []], 'discard', 2, one(3, [C]), one(3, [C]), NONE]);
    else eq(name + ': seat 2 不跑, the card falls in front of seat 3, then seat 0 flips', [r.melds, r.res.type, r.res.p, r.noChi, r.noPeng, r.discards], [[[], [], [WEI3], []], 'draw', 0, one(3, [C]), one(3, [C]), one(3, [C])]);
  }
  for (const yes of [true, false]) {
    const name = 'three 五 in the hand of seat 3 + seat 1 discards 五, ' + (yes ? '跑' : '不跑'), r = await play({ name, opts: R.ask, seats: { 3: { hand: '五五五' + J11 } }, act: [1, C, 'discard'], say: { pao: { 3: yes } } });
    eq(name + ': the only question, to seat 3 (kind kan)', r.asked, [['pao', 3, C, 'kan']]);
    if (yes) eq(name + ': seat 3 跑, the three leave its hand, it discards; the discarder (seat 1) got the 臭牌', [r.melds, r.hand[3][C], r.res.type, r.res.p, r.noChi, r.noPeng], [[[], [], [], [PAO4]], 0, 'discard', 3, one(1, [C]), one(1, [C])]);
    else eq(name + ': seat 3 不跑, the three stay, the card falls in front of seat 1, then seat 2 flips', [r.melds, r.hand[3][C], r.res.type, r.res.p, r.discards, r.noChi, r.noPeng], [NONE, 3, 'draw', 2, one(1, [C]), one(1, [C]), one(1, [C])]);
  }
  for (const yes of [true, false]) {          // three players: seat 2's 碰, seat 0 flips the fourth (the next seat after seat 2 is seat 0)
    const name = '冷江 碰 of seat 2 + seat 0 flips 五, ' + (yes ? '跑' : '不跑'), r = await play({ name, opts: { mode: 'lengjiang', paoAuto: false }, seats: { 2: { hand: junk(17), melds: [meld('peng', '五')] } }, act: [0, C, 'flip'], say: { pao: { 2: yes } } });
    eq(name + ': the only question, to seat 2 (kind peng)', r.asked, [['pao', 2, C, 'peng']]);
    if (yes) eq(name + ': seat 2 跑, then seat 2 discards; the flipper (seat 0) got the 臭牌', [r.melds, r.res.type, r.res.p, r.noChi, r.noPeng], [[[], [], [PAO4]], 'discard', 2, [[C], [], []], [[C], [], []]]);
    else eq(name + ': seat 2 不跑, the 碰 stays, the card falls in front of seat 0, then seat 1 flips', [r.melds, r.res.type, r.res.p, r.discards, r.noChi, r.noPeng], [[[], [], [PENG3]], 'draw', 1, [[C], [], []], [[C], [], []], [[C], [], []]]);
  }
  // ---- a 死手 is not asked ----
  const LOCKED = '一一一二二二八八八九九九';
  for (const [what, seat] of [['偎', { hand: LOCKED, melds: [meld('wei', '五')], dead: true }], ['three in hand', { hand: '五五五' + LOCKED, dead: true }]]) {
    const name = '死手 with ' + what + ', another seat flips 五: no question, 跑 anyway', r = await play({ name, opts: R.ask, seats: { 0: seat }, act: [1, C, 'flip'], say: { pao: { 0: false } } });
    eq(name, [r.asked, r.melds[0].map((m) => m[0]), r.dead[0], r.events], [[], ['pao'], true, [['meld', 0, 'pao', C]]]);
  }
  // ---- 偎 and 提 are never asked ----
  for (const [what, seats, kind, hu] of [['偎 (a pair in hand, own flip)', { 0: { hand: '五五' + junk(12) } }, 'wei', 3], ['提 (three in hand, own flip)', { 0: { hand: '五五五' + J11 } }, 'ti', 9], ['提 (a 偎 on the table, own flip)', { 0: { hand: J11, melds: [meld('wei', '五')] } }, 'ti', 9]]) {
    const name = what + ' with paoAuto false', r = await play({ name, opts: R.ask, seats, act: [0, C, 'flip'], say: { pao: { 0: false } } });
    eq(name + ': nobody is asked anything', r.asked, []);
    eq(name + ': the meld', r.melds[0].map((m) => [m[0], m[2]]), [[kind, hu]]);
  }
  // ---- a "no" and what comes after it ----
  for (const yes of [true, false]) {
    const name = '偎, seat 1 flips 五, seat 2 could 吃 it (三四), ' + (yes ? 'seat 0 says 跑' : 'seat 0 says 不跑'), r = await play({ name, opts: R.ask, seats: { 0: { hand: J11, melds: [meld('wei', '五')] }, 2: { hand: '三四' + junk(12) } }, act: [1, C, 'flip'], say: { pao: { 0: yes }, chi: { 2: 0 } } });
    if (yes) eq(name + ': the 跑 ends the card, nobody is asked to 吃', [r.asked, r.melds[0], r.melds[2], r.res.type, r.res.p], [[['pao', 0, C, 'wei']], [PAO4], [], 'discard', 0]);
    else eq(name + ': 不跑, then seat 2 is asked to 吃 and does: 三四五', [r.asked, r.melds[0], r.melds[2], r.res.type, r.res.p, r.noChi, r.discards], [[['pao', 0, C, 'wei'], ['chi', 2]], [WEI3], [['chi', [2, 3, 4], 0]], 'discard', 2, one(1, [C]), NONE]);
  }
  // ---- winning comes first ----
  // 偎 五 + 一二三 壹贰叁 二七十 八八: seat 0 wins on the fourth 五 (跑 六 + 3 + 6 + 3 = 18 胡息). The win is asked before the 跑.
  const WINNER = { 0: { hand: '一二三壹贰叁二七十八八', melds: [meld('wei', '五')] } };
  for (const [what, say, want] of [['seat 0 says 过 to the win, 不跑', { hu: { 0: false }, pao: { 0: false } }, [[['hu', 0, 18], ['pao', 0, C, 'wei']], [WEI3], 'draw', 2, [18, 0, 0, 0]]],
    ['seat 0 says 过 to the win, 跑', { hu: { 0: false }, pao: { 0: true } }, [[['hu', 0, 18], ['pao', 0, C, 'wei']], [PAO4], 'discard', 0, [18, 0, 0, 0]]]]) {
    const name = '能胡时先问胡: ' + what, r = await play({ name, opts: R.ask, seats: WINNER, act: [1, C, 'flip'], say, winner: 0 });
    eq(name, [r.asked, r.melds[0], r.res.type, r.res.p, r.passedHu], want);
  }
  { const name = '能胡时先问胡: seat 0 says 胡', r = await play({ name, opts: R.ask, seats: WINNER, act: [1, C, 'flip'], say: { hu: { 0: true }, pao: { 0: false } }, winner: 0 });
    eq(name, [r.asked, r.res.win && r.res.win.winner, r.res.win && r.res.win.h.hu, r.melds[0]], [[['hu', 0, 18]], 0, 18, [WEI3]]); }
  // ---- three players (冷江: 20 cards a hand) ----
  for (const yes of [true, false]) {
    const name = '冷江 three in hand + seat 1 discards 五, ' + (yes ? '跑' : '不跑'), r = await play({ name, opts: { mode: 'lengjiang', paoAuto: false }, seats: { 0: { hand: '五五五' + junk(17) } }, act: [1, C, 'discard'], say: { pao: { 0: yes } } });
    eq(name + ': the only question', r.asked, [['pao', 0, C, 'kan']]);
    if (yes) eq(name, [r.melds[0], r.res.type, r.res.p], [[PAO4], 'discard', 0]);
    else eq(name, [r.melds[0], r.hand[0][C], r.res.type, r.res.p, r.discards], [[], 3, 'draw', 2, [[], [C], []]]);
  }
  // ---- the default: a 跑 is automatic and askPao is never called (the io here has no askPao at all) ----
  for (const [what, seats, act] of [['偎, flipped', { 0: { hand: J11, melds: [meld('wei', '五')] } }, [1, C, 'flip']], ['偎, discarded', { 0: { hand: J11, melds: [meld('wei', '五')] } }, [2, C, 'discard']], ['碰, flipped', { 0: { hand: J11, melds: [meld('peng', '五')] } }, [3, C, 'flip']], ['碰, own flip', { 0: { hand: J11, melds: [meld('peng', '五')] } }, [0, C, 'flip']], ['three in hand, discarded', { 0: { hand: '五五五' + J11 } }, [1, C, 'discard']]]) {
    const name = 'paoAuto (default): ' + what, r = await play({ name, noAskPao: true, seats, act });
    eq(name + ': no question, automatic 跑', [r.asked, r.melds[0].map((m) => m[0]), r.res.type, r.res.p], [[], ['pao'], 'discard', 0]);
  }
  // ---- the option ----
  { const mk = (opts) => new E.Game({}, opts);
    eq('option: both rule sets have paoAuto true in MODES', Object.keys(E.MODES).map((k) => [k, E.MODES[k].paoAuto]), [['qidong', true], ['lengjiang', true]]);
    eq('option: default is automatic, for both rule sets', [mk({}).paoAuto, mk({ mode: 'lengjiang' }).paoAuto, mk({ mode: 'lengjiang' }).mode.paoAuto], [true, true, true]);
    eq('option: paoAuto false is taken, and shows in game.mode', [mk({ paoAuto: false }).paoAuto, mk({ mode: 'lengjiang', paoAuto: false }).paoAuto, mk({ paoAuto: false }).mode.paoAuto], [false, false, false]);
    eq('option: paoAuto true given explicitly', [mk({ paoAuto: true }).paoAuto, mk({ mode: 'lengjiang', paoAuto: true }).mode.paoAuto], [true, true]);
    eq('option: it does not touch the other switches', [mk({ paoAuto: false }).mingPao, mk({ paoAuto: false }).huDiscard, mk({ paoAuto: false }).mustHuDiscard], [true, true, false]); }
  console.log('pao.js', { checks: K.checks, failures: K.fails });
  if (K.fails) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
