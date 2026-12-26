// Scoring behaves as it did: a fixed batch of seeded all-computer games, compared round by round with test/fixtures/scorer-same.json.
// Each round's digest covers the result playRound returned (pays, mingtang, qd, winners, fines, ...), every seat's score and total after it, matchOver,
// and settleMatch / newMatch where a match ends. The end of each run also digests g.log and g.save({ type: 'end' }), so the log and save formats are pinned too.
// The fixture was written by this script on the engine before scoring became a table of strategy objects (SCORERS), and written again when 冷江's default of
// 一炮多响 became off (only the 冷江 runs changed), and when 祁东's 未听罚符 came in (a drawn round under 囤 × 番 moves points now: the runs scored that
// way changed), and when 祁东's 碰碰胡 (3 番) came in (only the runs scored by 囤 × 番 changed), and when 冷江's rules on the last card of the deck, on declined flips, on
// what a discarder loses and on 天胡 came in (only the 冷江 runs changed, and the settings g.save() writes), and when 冷江 got 打明跑 by default (only the 冷江 runs
// that do not set it changed; with it off again they are what they were), and when 冷江's openingBu came in (the same: only the 冷江 runs, and the settings g.save() writes); a run must also meet every situation it
// is there for (一炮多响, 黄牌, 黄牌罚, 放炮不胡罚, 满 100 结算, ...) at least once, so a batch that stopped reaching one of them does not pass quietly.
// A deliberate change of scoring changes the digests: write the fixture again with UPDATE=1 node test/scorer-same.js and say so where the change is described.
// The digests cover whole games, so a change that leaves scoring alone can still fail this check: the computers' play (AI.discard, AI.chi), dealing and flipping,
// g.log or the save format. The batch never reaches a 起手胡 (3 提 or 5 坎 as dealt) or a 放炮罚 win on a discard worth more than 100, or a 天胡 with another 名堂 under 放炮罚 (capped
// counts wins cut to g.cap); those are left to test/qidong-mingtang.js and test/mingtang.js.
// ENGINE=<path> runs another engine.js (as test/kit.js does), e.g. to compare two checkouts directly.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const E = require(process.env.ENGINE ? path.resolve(process.env.ENGINE) : '../engine.js');
const FIX = path.join(__dirname, 'fixtures', 'scorer-same.json');

// pass: how often a seat says no to a win it is offered (the computers never do); paoCap / multiHu / scoring: per-game options (放炮封顶 is written out for every 冷江 run, so that a change of its default leaves the fixture alone), as the start page or a test may give them
const RUNS = [
  { name: 'qidong', opts: { mode: 'qidong' }, rounds: 300, seed: 352 },
  { name: 'qidong-decline', opts: { mode: 'qidong' }, pass: 0.3, rounds: 200, seed: 12 },
  { name: 'qidong-xing2-single', opts: { mode: 'qidong', xingBonus: 2, multiHu: false }, rounds: 150, seed: 13 },
  { name: 'lengjiang', opts: { mode: 'lengjiang', paoCap: 100 }, rounds: 300, seed: 106 },
  { name: 'lengjiang-decline', opts: { mode: 'lengjiang', paoCap: 100 }, pass: 0.3, rounds: 300, seed: 22 },
  { name: 'lengjiang-strict-paocap200', opts: { mode: 'lengjiang', mustHuDiscard: true, mingPao: true, paoCap: 200 }, pass: 0.3, rounds: 200, seed: 23 },
  { name: 'lengjiang-share', opts: { mode: 'lengjiang', scoring: 'share', xing: true, paoCap: 100 }, pass: 0.2, rounds: 150, seed: 24 },
  { name: 'qidong-fangpao', opts: { mode: 'qidong', scoring: 'fangpao' }, pass: 0.2, rounds: 150, seed: 25 }
];
const KEYS = ['multi', 'multi3', 'huang', 'huangPaid', 'fines', 'matchOver', 'tian', 'di', 'dapao', 'hundred', 'capped', 'selfWin', 'flipWin', 'discardWin', 'xing', 'lianglizhi'];
// situations each rule set must meet in its runs taken together (a 祁东-scored run has no fines or matches, and what its drawn rounds pay is 未听罚符; a 放炮罚 run has no 醒)
const NEED = {
  share: ['multi', 'huang', 'huangPaid', 'tian', 'di', 'selfWin', 'flipWin', 'discardWin', 'xing', 'lianglizhi'],
  fangpao: ['multi', 'huang', 'huangPaid', 'fines', 'matchOver', 'di', 'dapao', 'hundred', 'capped', 'selfWin', 'flipWin', 'discardWin']
};
const dig = (o) => crypto.createHash('sha1').update(JSON.stringify(o)).digest('hex').slice(0, 8);

async function run(v) {
  const ai = E.mulberry32(v.seed * 7919), no = E.mulberry32(v.seed * 104729), cnt = Object.fromEntries(KEYS.map((k) => [k, 0]));
  let g = null;
  const io = {
    askHu: async () => !(v.pass && no() < v.pass),
    askPeng: async () => true, askPao: async () => true,
    askChi: async (p, c, plans) => E.AI.chi(g.players[p], c, plans),
    askDiscard: async (p, opts) => E.AI.discard(g.players[p], opts, ai)
  };
  g = new E.Game(io, Object.assign({ seed: v.seed }, v.opts));
  const out = [];
  for (let i = 0; i < v.rounds; i++) {
    let settle = null;
    if (g.matchOver()) { cnt.matchOver++; settle = { s: g.settleMatch(), n: g.newMatch() }; }
    const res = await g.playRound();
    const over = g.matchOver();
    out.push(dig({ res, score: g.players.map((p) => p.score), total: g.players.map((p) => p.total), over, settle }));
    if (res.type === 'huang') { cnt.huang++; if (res.pays.some((x) => x)) cnt.huangPaid++; }
    if (res.fines) cnt.fines++;
    if (res.type !== 'win') continue;
    const parts = res.winners || [res];
    if (res.winners) { cnt.multi++; if (res.winners.length > 2) cnt.multi3++; }
    cnt[res.src === 'self' ? 'selfWin' : res.src === 'flip' ? 'flipWin' : 'discardWin']++;
    for (const w of parts) {
      if (w.qd && w.qd.names.some((n) => n.id === 'tian')) cnt.tian++;
      if (w.qd && w.qd.names.some((n) => n.id === 'di')) cnt.di++;
      if (w.qd && w.xing && w.xing.count) cnt.xing++;
      if (w.qd && w.qd.names.some((n) => n.id === 'lianglizhi')) cnt.lianglizhi++;
      if (w.mingtang && w.mingtang.names.some((n) => n.id === 'tian')) cnt.tian++;
      if (w.mingtang && w.mingtang.names.some((n) => n.id === 'di')) { cnt.di++; cnt.dapao++; }
      if (w.mingtang && w.mingtang.names.some((n) => n.kind === 'hundred')) cnt.hundred++;
      if (w.mingtang && g.cap && w.unit === g.cap) cnt.capped++;
    }
  }
  return { rounds: out.join(' '), log: dig(g.log), save: dig(g.save({ type: 'end' })), counts: cnt };
}

(async () => {
  const got = {};
  for (const v of RUNS) got[v.name] = await run(v);
  if (process.env.UPDATE) {
    fs.mkdirSync(path.dirname(FIX), { recursive: true });
    fs.writeFileSync(FIX, JSON.stringify(got, null, 1) + '\n');
    console.log('scorer-same: wrote ' + path.relative(process.cwd(), FIX));
  }
  const want = JSON.parse(fs.readFileSync(FIX, 'utf8'));
  let bad = 0, n = 0;
  const fail = (...a) => { bad++; if (bad <= 10) console.log('FAIL', ...a); };
  for (const v of RUNS) {
    const a = got[v.name], b = want[v.name];
    if (!b) { fail(v.name + ': not in the fixture'); continue; }
    const ra = a.rounds.split(' '), rb = b.rounds.split(' ');
    if (ra.length !== rb.length) fail(v.name + ': ' + ra.length + ' rounds, the fixture has ' + rb.length);
    for (let i = 0; i < Math.min(ra.length, rb.length); i++) { n++; if (ra[i] !== rb[i]) fail(v.name + ': round ' + (i + 1) + ' differs'); }
    if (a.log !== b.log) fail(v.name + ': g.log differs');
    if (a.save !== b.save) fail(v.name + ': g.save() differs');
    if (JSON.stringify(a.counts) !== JSON.stringify(b.counts)) fail(v.name + ': counts ' + JSON.stringify(a.counts) + ', fixture ' + JSON.stringify(b.counts));
  }
  for (const s of Object.keys(NEED)) {
    const sum = Object.fromEntries(KEYS.map((k) => [k, 0]));
    for (const v of RUNS) if ((v.opts.scoring || E.MODES[v.opts.mode].scoring) === s) for (const k of KEYS) sum[k] += got[v.name].counts[k];
    console.log('scorer-same ' + s + ': ' + KEYS.filter((k) => sum[k]).map((k) => k + ' ' + sum[k]).join(', '));
    for (const k of NEED[s]) if (!sum[k]) fail(s + ': no round with ' + k);
  }
  console.log(bad ? 'scorer-same: ' + bad + ' failure(s) in ' + n + ' rounds' : 'scorer-same: all ' + n + ' rounds as in the fixture');
  if (bad) process.exitCode = 1;
})();
