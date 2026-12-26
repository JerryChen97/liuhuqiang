// The quick check, to run before opening a pull request: every check of `npm test` once, the random ones at about a tenth of their usual size
// (the numbers are in CHECKS below; a check without numbers runs as it always does). One after another it took 7 minutes on a laptop where
// `npm test`, the full sizes, takes about half an hour; CI runs that.
// It prints one line per check (passed or FAILED, the seconds it took, the command) and, under a failed check, the first lines of its output
// that name a failure and its last lines. Exits 1 if any check failed.
// Usage: node test/quick.js [--jobs N] [name ...]
//   --jobs N   run up to N checks at the same time (CI: its runners have 4 cores). Default 1: one after another.
//   name ...   only the checks whose script name starts with one of these, e.g. node test/quick.js sim flow
const { spawn } = require('child_process');
const path = require('path');
const CHECKS = [
  ['kit-check.js'],
  ['defaults.js'],
  ['sim.js', '300'],             // rounds per run; `npm test`: 3000
  ['hucheck.js', '3000'],        // hands per hand size; `npm test`: 30000
  ['mingtang.js'],
  ['qidong-mingtang.js'],
  ['flow.js', '0.4', '200'],     // rounds per variant; `npm test`: 2000
  ['pao.js'],
  ['multihu.js', '0.1'],         // share of its seeded rounds; `npm test`: 1 (the full 1000 and 400)
  ['lj-penalty.js', '0.1'],      // share of its seeded rounds; `npm test`: 1 (3000 and 600)
  ['huang.js'],
  ['lianglizhi.js'],
  ['ting.js', '60'],             // rounds per variant; `npm test`: 600
  ['stacks.js', '300'],          // random hands per size; `npm test`: 3000
  ['view.js'],
  ['faces.js'],
  ['saves.js', '200'],           // rounds per rule set; `npm test`: 2000
  ['replay.js', '200'],          // rounds; `npm test`: 2000
  ['defend.js', '0.1'],          // share of its seeded deals; `npm test`: 1 (2000 and 400, each played twice)
  ['scorer-same.js'],
  ['tutorial.js'],
  ['ui-shards.js'],          // no browser: every browser check is in exactly one CI job
  ['rule-ids.js'],           // no browser: every rule id in docs/rules.md has a test case
  ['ci-tiers.js'],           // no browser: what .github/ci-tiers.sh tells ci.yml to run, for a few lists of changed files
  ['pages-gate.js']          // no browser: whether .github/pages-gate.sh lets pages.yml publish a tested commit of main
];
// Every check of `npm test` must be in CHECKS, and nothing else: a check added to package.json is added here as well.
{
  const scripts = require('../package.json').scripts, inNpm = [];
  for (const [, k] of scripts.test.matchAll(/npm run (test:engine-\d+)/g)) for (const m of scripts[k].matchAll(/node test\/([\w.-]+\.js)/g)) inNpm.push(m[1]);
  const here = CHECKS.map((c) => c[0]), missing = inNpm.filter((s) => !here.includes(s)), extra = here.filter((s) => !inNpm.includes(s));
  if (missing.length || extra.length) {
    console.error('test/quick.js and `npm test` (package.json) do not list the same checks. Only in npm test: ' + (missing.join(', ') || 'none') + '. Only in test/quick.js: ' + (extra.join(', ') || 'none') + '.');
    process.exit(1);
  }
}
const argv = process.argv.slice(2), only = [];
let JOBS = 1;
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--jobs') { JOBS = Math.floor(+argv[++i]); if (!(JOBS >= 1)) { console.error('--jobs needs a number, 1 or more'); process.exit(1); } }
  else only.push(argv[i]);
}
const todo = CHECKS.filter((c) => !only.length || only.some((n) => c[0].startsWith(n)));
const unknown = only.filter((n) => !CHECKS.some((c) => c[0].startsWith(n)));
if (unknown.length) { console.error('no check starts with: ' + unknown.join(', ') + '. The checks: ' + CHECKS.map((c) => c[0]).join(', ')); process.exit(1); }
function run(check) {
  return new Promise((resolve) => {
    const t0 = Date.now(), out = [];
    const child = spawn(process.execPath, [path.join(__dirname, check[0]), ...check.slice(1)], { stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => out.push(d));
    child.stderr.on('data', (d) => out.push(d));
    child.on('error', (e) => resolve({ cmd: 'node test/' + check.join(' '), ok: false, s: (Date.now() - t0) / 1000, out: String(e) }));
    child.on('close', (code) => resolve({ cmd: 'node test/' + check.join(' '), ok: code === 0, s: (Date.now() - t0) / 1000, out: Buffer.concat(out).toString('utf8') }));
  });
}
(async () => {
  const t0 = Date.now();
  let next = 0, failed = 0;
  const worker = async () => {
    while (next < todo.length) {
      const r = await run(todo[next++]);
      let text = (r.ok ? 'passed' : 'FAILED') + '  ' + r.s.toFixed(1).padStart(6) + ' s  ' + r.cmd;
      if (!r.ok) {
        failed++;
        // of what the check printed: the first lines that name a failure, then the end. Enough to see what failed without the whole output.
        const lines = r.out.split(/\r?\n/).filter((l) => l.trim()), named = lines.filter((l) => /FAIL|VIOL|Error/.test(l)).slice(0, 8);
        const shown = named.concat(lines.slice(-6).filter((l) => !named.includes(l)));
        text += '\n' + shown.map((l) => '        ' + l.trim().slice(0, 200)).join('\n');
      }
      console.log(text);
    }
  };
  await Promise.all(Array.from({ length: Math.min(JOBS, todo.length) }, worker));
  const secs = Math.round((Date.now() - t0) / 1000);
  if (failed) { console.log('quick: ' + failed + ' of ' + todo.length + ' checks FAILED (' + secs + ' s)'); process.exit(1); }
  console.log('quick: all ' + todo.length + ' checks passed (' + secs + ' s)' + (only.length ? ', of the ' + CHECKS.length + ' in all' : '') + '. Full sizes: npm test (CI runs it).');
})();
