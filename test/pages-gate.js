// What .github/pages-gate.sh says for a few histories of main (no browser, no dependencies; needs `sh` and `git`). Every expected line is written out by hand.
// The script decides whether .github/workflows/pages.yml publishes a commit whose full CI run has passed: publish it when it is still main's newest commit,
// or when only documentation and pictures changed after it (ci.yml does not run for those); otherwise a newer run decides.
// Usage: node test/pages-gate.js. Exits 1 on any failure.
'use strict';
const { spawnSync, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const kit = require('./kit.js');
const { eq, done } = kit.check();
const ROOT = path.join(__dirname, '..');
const SCRIPT = path.join(ROOT, '.github', 'pages-gate.sh');
// a small history of main in a new repository: each commit changes the files given
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pages-gate-'));
const git = (...a) => execFileSync('git', ['-c', 'user.name=check', '-c', 'user.email=check@example.invalid', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, encoding: 'utf8' }).trim();
git('init', '-q');
const commit = (files) => { for (const f of files) { fs.mkdirSync(path.join(dir, path.dirname(f)), { recursive: true }); fs.appendFileSync(path.join(dir, f), 'x\n'); } git('add', '-A'); git('commit', '-q', '-m', files.join(' ')); return git('rev-parse', 'HEAD'); };
const code = commit(['index.html', 'ui.js']);
const docs = commit(['docs/rules.md', 'README.md', 'LICENSE', 'docs/shot.png']);
const page = commit(['style.css']);
const pic = commit(['shots/table.jpg', 'notes.md']);
git('checkout', '-q', '-b', 'side', code); const side = commit(['engine.js']);
const gate = (tested, tip) => { const r = spawnSync('sh', [SCRIPT, tested, tip], { cwd: dir, encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : 'exit ' + r.status + ': ' + r.stderr; };
eq('the newest commit of main', gate(page, page), 'publish');
eq('only documentation changed after it', gate(code, docs), 'publish');
eq('only a picture and a note changed after it', gate(page, pic), 'publish');
eq('a page file changed after it: the newer run decides', gate(code, page), 'skip style.css changed after it');
eq('a commit that is not on main', gate(side, pic), 'skip ' + side + ' is not on main');
fs.rmSync(dir, { recursive: true, force: true });
// the script's list of documentation is ci.yml's paths-ignore: a file ci.yml does not run for is a file after which nothing newer will be tested
const ci = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8').match(/paths-ignore: &docs \[([^\]]*)\]/);
const sh = fs.readFileSync(SCRIPT, 'utf8').match(/^\s*([^\s)]+)\) ;;\s+# the paths-ignore list of ci\.yml/m);
eq('the same list as paths-ignore in ci.yml', sh && sh[1].split('|'), ci && ci[1].split(',').map((s) => s.trim().replace(/^'|'$/g, '').replace(/^\*\*/, '*').replace(/\*\*$/, '*')));
process.exit(done({ name: 'pages-gate' }));
