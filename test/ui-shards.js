// The browser checks of `npm run test:ui` cut into the jobs CI runs on Chromium, and the check that the cut leaves nothing out.
// A pull request waits for the longest browser job. test/ui.js in three jobs (test/ui-1.js to ui-3.js) took 10 to 12 minutes each and test/ui-ting.js 7; the jobs
// here are cut so that none is much longer than the others. WebKit still runs test/ui-1.js, ui-2.js, ui-3.js, ui-4.js, ui-ting.js and ui-tutorial.js (it does not run on a pull request).
// Usage: node test/ui-shards.js            the check, without a browser (part of `npm test` and of test/quick.js): prints what is wrong and exits 1, or one line per job
//        node test/ui-shards.js <job>      the check, then that job's commands one after another (BROWSERS is passed on); exits 1 if the check or any command failed
// A job is a list of commands: [script, environment]. The environment may only choose what runs (SWITCHES below), never how much of it (no DEEP_HANDS, ARR_QUICK, FLY_QUICK here).
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');
const SHARDS = {
  'start': [['ui.js', { ONLY: 'start,dealer,phone,zimo,results,melds,ring' }]],
  'deep-qidong': [['ui.js', { ONLY: 'deep,desktop,lengjiang', DEEP_MODE: 'qidong' }]],
  'deep-lengjiang': [['ui.js', { ONLY: 'deep,speed,chi', DEEP_MODE: 'lengjiang' }]],
  'pao': [['ui.js', { ONLY: 'pao,lizhi,curside' }]],
  'fly': [['ui.js', { ONLY: 'huwhy,facade,fly,faces' }]],
  'arrange-qidong': [['ui.js', { ONLY: 'arrange,multi', ARR_MODE: 'qidong' }]],
  'arrange-lengjiang': [['ui.js', { ONLY: 'arrange', ARR_MODE: 'lengjiang' }]],
  'saves': [['ui.js', { ONLY: 'saves' }], ['ui-ting.js', { ONLY: 'play', TING_PLAY: 'plain' }]],
  'ting-switches': [['ui-ting.js', { ONLY: 'play', TING_PLAY: 'switches' }]],
  'land': [['ui.js', { ONLY: 'land,turned' }]],
  'tutorial': [['ui-tutorial.js', {}], ['ui-ting.js', { ONLY: 'position,forced,labels,layout' }], ['ui-notrim.js', {}]]
};
// What the environment of a command may hold, per script: ONLY (parts, read from the script's own `if (part('...'))` lines) and the switches that cut one part into
// halves: [the part, the halves]. The halves are read from where the script itself keeps them, so a third rule set or a third half is missing here until a job runs it.
const src = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const listIn = (f, name) => { const m = new RegExp('const ' + name + " = \\[('[a-z]+'(?:, '[a-z]+')*)\\]").exec(src(f)); return m ? m[1].split(', ').map((s) => s.slice(1, -1)) : null; };
const partsOf = (f) => { const out = [], re = /^\s*if \(part\('([a-z]+)'\)\)/gm, s = src(f); let m; while ((m = re.exec(s))) out.push(m[1]); return out; };
const SWITCHES = {
  'ui.js': { DEEP_MODE: ['deep', () => Object.keys(require('../engine.js').MODES)], ARR_MODE: ['arrange', () => listIn('ui.js', 'ARR_MODES')] },
  'ui-ting.js': { TING_PLAY: ['play', () => listIn('ui-ting.js', 'TING_PLAYS')] },
  'ui-tutorial.js': null,          // null: a script that only runs whole
  'ui-notrim.js': null
};
// Everything that has to run exactly once: 'script' for a whole script, 'script part' for a part, 'script part half' for a half of a part that a switch cuts.
function units() {
  const all = [], bad = [];
  const inNpm = [...require('../package.json').scripts['test:ui'].matchAll(/node test\/([\w.-]+\.js)/g)].map((m) => m[1]);
  for (const f of inNpm) if (!(f in SWITCHES)) bad.push(f + ' is in `npm run test:ui` (package.json) and test/ui-shards.js does not know it: add it to SWITCHES and to a job');
  for (const f of Object.keys(SWITCHES)) {
    if (inNpm.indexOf(f) < 0) bad.push(f + ' is in test/ui-shards.js and not in `npm run test:ui` (package.json)');
    if (!SWITCHES[f]) { all.push(f); continue; }
    const parts = partsOf(f), cut = {};
    if (!parts.length) bad.push('test/' + f + ' has no `if (part(\'...\'))` line: its parts cannot be read');
    for (const [key, [p, halves]] of Object.entries(SWITCHES[f])) {
      const h = halves();
      if (parts.indexOf(p) < 0) bad.push(key + ' cuts the part ' + p + ', which test/' + f + ' does not have');
      if (!h || !h.length) bad.push('the halves of ' + key + ' cannot be read from the source'); else cut[p] = h;
    }
    for (const p of parts) for (const u of cut[p] ? cut[p].map((h) => f + ' ' + p + ' ' + h) : [f + ' ' + p]) all.push(u);
  }
  return { all, bad };
}
// The units one command runs; anything in its environment that is not a known switch with a known value is a problem.
function unitsOf(job, [f, env]) {
  const where = 'job ' + job + ', test/' + f, bad = [], sw = SWITCHES[f];
  if (!(f in SWITCHES)) return { run: [], bad: [where + ': not a script of `npm run test:ui`'] };
  for (const k of Object.keys(env)) if (k !== 'ONLY' && !(sw && k in sw) || !sw) bad.push(where + ': ' + k + ' may not be set here (a job chooses parts, it does not change their size)');
  if (!sw) return { run: [f], bad };
  const parts = partsOf(f), only = 'ONLY' in env ? env.ONLY.split(',') : parts, run = [];
  for (const p of only) if (parts.indexOf(p) < 0) bad.push(where + ': ONLY names ' + JSON.stringify(p) + ', which is no part of the script');
  const cut = {};
  for (const [key, [p, halves]] of Object.entries(sw)) {
    const all = halves() || [];
    if (!(key in env)) { cut[p] = all; continue; }
    if (all.indexOf(env[key]) < 0) bad.push(where + ': ' + key + '=' + env[key] + ' is not one of ' + all.join(', '));
    if (only.indexOf(p) < 0) bad.push(where + ': ' + key + ' is set and the part ' + p + ' is not among the parts of this command');
    cut[p] = [env[key]];
  }
  for (const p of only) for (const u of cut[p] ? cut[p].map((h) => f + ' ' + p + ' ' + h) : [f + ' ' + p]) run.push(u);
  return { run, bad };
}
// The jobs of ci.yml: Chromium must run exactly the jobs of SHARDS (the matrix line and its exclude list are read as text).
function ciJobs() {
  const yml = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'ci.yml'), 'utf8'), m = /^\s*script: \[([^\]]*)\]\s*$/m.exec(yml);
  if (!m) return null;
  const out = new Set(m[1].split(',').map((s) => s.trim()).filter(Boolean));
  for (const x of yml.matchAll(/^\s*- browser: chromium\n\s*script: ([\w-]+)\s*$/gm)) out.delete(x[1]);
  return [...out];
}
function problems() {
  const { all, bad } = units(), seen = {};
  for (const [job, cmds] of Object.entries(SHARDS)) {
    if (!/^[a-z][a-z0-9-]*$/.test(job)) bad.push('job name ' + JSON.stringify(job) + ': small letters, digits and - only');
    if (/^ui-/.test(job)) bad.push('job ' + job + ': the names ui-... are the scripts WebKit runs in ci.yml');
    if (!cmds.length) bad.push('job ' + job + ' runs nothing');
    for (const cmd of cmds) { const r = unitsOf(job, cmd); bad.push(...r.bad); for (const u of r.run) (seen[u] = seen[u] || []).push(job); }
  }
  for (const u of all) {
    if (!seen[u]) bad.push('no job runs: ' + u);
    else if (seen[u].length > 1) bad.push('run ' + seen[u].length + ' times (jobs ' + seen[u].join(', ') + '): ' + u);
  }
  const ci = ciJobs(), mine = Object.keys(SHARDS);
  if (!ci) bad.push('.github/workflows/ci.yml: no `script: [...]` line to read the browser jobs from');
  else {
    for (const j of mine) if (ci.indexOf(j) < 0) bad.push('.github/workflows/ci.yml does not run the job ' + j + ' on Chromium');
    for (const j of ci) if (mine.indexOf(j) < 0) bad.push('.github/workflows/ci.yml runs ' + j + ' on Chromium, which is no job of test/ui-shards.js');
  }
  return { bad, all };
}
module.exports = { SHARDS, problems };
if (require.main === module) {
  const { bad, all } = problems(), name = process.argv[2];
  if (bad.length) { console.error('test/ui-shards.js: the jobs do not run every browser check exactly once.\n  ' + bad.join('\n  ')); process.exit(1); }
  if (!name) {
    for (const [job, cmds] of Object.entries(SHARDS)) console.log(job.padEnd(18) + cmds.map(([f, env]) => Object.entries(env).map(([k, v]) => k + '=' + v + ' ').join('') + 'node test/' + f).join(' ; '));
    console.log('ui-shards: ' + all.length + ' parts of the browser checks, each in exactly one of the ' + Object.keys(SHARDS).length + ' jobs');
    process.exit(0);
  }
  if (!Object.prototype.hasOwnProperty.call(SHARDS, name)) { console.error('no job is called ' + name + '. The jobs: ' + Object.keys(SHARDS).join(', ')); process.exit(1); }
  let failed = 0;
  for (const [f, env] of SHARDS[name]) {
    console.log('\n== ' + Object.entries(env).map(([k, v]) => k + '=' + v + ' ').join('') + 'node test/' + f);
    // -r and friends given to this process (process.execArgv) go on to the script
    const r = spawnSync(process.execPath, [...process.execArgv, path.join(__dirname, f)], { stdio: 'inherit', env: Object.assign({}, process.env, env) });
    if (r.status !== 0) { failed++; console.log('== node test/' + f + ' exited with ' + (r.status === null ? 'signal ' + r.signal : r.status)); }
  }
  if (failed) { console.log('\njob ' + name + ': ' + failed + ' of ' + SHARDS[name].length + ' command(s) FAILED'); process.exit(1); }
  console.log('\njob ' + name + ': passed');
}
