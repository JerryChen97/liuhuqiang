// What .github/ci-tiers.sh tells ci.yml to run, for a few lists of changed files (no browser, no dependencies; needs `sh`). Every expected line is written out by hand.
// Usage: node test/ci-tiers.js. Exits 1 on any failure.
'use strict';
const { spawnSync } = require('child_process');
const path = require('path');
const kit = require('./kit.js');
const { eq, done } = kit.check();
const SCRIPT = path.join(__dirname, '..', '.github', 'ci-tiers.sh');
// changed files (a pull request) or 'full' -> the key=value lines as an object
function tiers(files) {
  const r = files === 'full' ? spawnSync('sh', [SCRIPT, 'full'], { encoding: 'utf8' }) : spawnSync('sh', [SCRIPT], { input: files.join('\n') + '\n', encoding: 'utf8' });
  if (r.status !== 0) return { error: r.stderr || String(r.status) };
  const out = {};
  for (const line of r.stdout.split('\n')) { const i = line.indexOf('='); if (i > 0) out[line.slice(0, i)] = line.slice(i + 1); }
  return out;
}
const NONE = { lint: 'false', parts: '[]', browsers: '[]', webkit_geom: 'false' };
const ENGINE = { lint: 'true', parts: '["quick"]', browsers: '[]', webkit_geom: 'false' };
const PAGE = { lint: 'true', parts: '[]', browsers: '["chromium"]', webkit_geom: 'true' };
const BOTH = { lint: 'true', parts: '["quick"]', browsers: '["chromium"]', webkit_geom: 'true' };
const FULL = { lint: 'true', parts: '["engine-1","engine-2","engine-3"]', browsers: '["chromium","webkit"]', webkit_geom: 'false' };
// the full suite: main, nightly, manual, `full` label. WebKit runs whole there, so no extra WebKit job
eq('full', tiers('full'), FULL);
eq('the CI itself runs what main runs', tiers(['.github/workflows/ci.yml']), FULL);
eq('a new Playwright runs what main runs', tiers(['package-lock.json']), FULL);
// documentation: nothing
eq('documentation only', tiers(['docs/rules.md', 'README.md']), NONE);
// a check without a browser: lint and the quick engine checks, no browser
eq('a node check', tiers(['test/flow.js']), ENGINE);
// page files: Chromium, and WebKit's short geometry check (GEOM_ONLY=1 node test/ui.js), which sees the line breaks that only WebKit makes
eq('style.css', tiers(['style.css']), PAGE);
eq('index.html', tiers(['index.html']), PAGE);
eq('lizhi.js (a page file at the top level)', tiers(['lizhi.js']), PAGE);
eq('ui.js (also read by test/tutorial.js)', tiers(['ui.js']), BOTH);
eq('engine.js (rules, and the page shows them)', tiers(['engine.js']), BOTH);
eq('levels.js (the computers, also played without a browser)', tiers(['levels.js']), BOTH);
eq('tutorial.js', tiers(['tutorial.js']), BOTH);
// a browser check of its own: Chromium runs it; the geometry check is the page's, not the test's
eq('test/ui.js', tiers(['test/ui.js']), { lint: 'true', parts: '[]', browsers: '["chromium"]', webkit_geom: 'false' });
process.exit(done({ name: 'ci-tiers' }));
