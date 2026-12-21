// Every rule that docs/rules.md gives an id (written `QD.xxx` for 祁东, `LJ.xxx` for 冷江, in the 编号 column of the 名堂 tables) has at least one
// hand-written test case whose name starts with that id in brackets, e.g. eq('[QD.hei] 0 red cards: 黑胡 5', ...); and every id a test names is in the rules.
// A new rule is written as: an id in docs/rules.md, a case with that id (red), then the engine (green). CASE=QD.hei node test/<script>.js runs and prints
// only that rule's cases (test/kit.js check()). No browser, no engine. Usage: node test/rule-ids.js [--table]. Exits 1 on any failure.
'use strict';
const fs = require('fs'), path = require('path');
const { eq, ok, done } = require('./kit.js').check();
const ROOT = path.join(__dirname, '..'), ID = /^(QD|LJ)\.[a-z0-9]+$/;
const rules = fs.readFileSync(path.join(ROOT, 'docs', 'rules.md'), 'utf8');
const docIds = [...rules.matchAll(/`((?:QD|LJ)\.[a-z0-9]+)`/g)].map((m) => m[1]);
const dup = docIds.filter((x, i) => docIds.indexOf(x) !== i);
ok('docs/rules.md has rule ids (none found: the 编号 column is gone or its format changed)', docIds.length >= 20, docIds.length);
eq('docs/rules.md gives every id once', dup, []);
// the ids the tests name: [QD.xxx] inside a string, in every script of test/ but this one and test/kit-check.js (which uses two as sample names)
const inTests = {};
for (const f of fs.readdirSync(__dirname).filter((f) => f.endsWith('.js') && f !== 'rule-ids.js' && f !== 'kit-check.js')) {
  for (const m of fs.readFileSync(path.join(__dirname, f), 'utf8').matchAll(/\[((?:QD|LJ)\.[a-z0-9]+)\]/g)) (inTests[m[1]] = inTests[m[1]] || new Set()).add(f);
}
for (const id of Object.keys(inTests)) ok('the id ' + id + ' is well formed', ID.test(id));
eq('ids in docs/rules.md with no test case (add a case named "[ID] ..." that checks the rule)', docIds.filter((x) => !inTests[x]), []);
eq('ids the tests name that docs/rules.md does not have (a typo, or a rule taken out of the docs)', Object.keys(inTests).filter((x) => docIds.indexOf(x) < 0).sort(), []);
if (process.argv.includes('--table')) for (const id of docIds) console.log(id.padEnd(16) + (inTests[id] ? [...inTests[id]].join(', ') : '(no case)'));
process.exit(done({ name: 'rule-ids' }));
