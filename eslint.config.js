// Static checks that report real mistakes only (see docs/development.md, "静态检查").
// No formatting or style rules: files here are never reformatted as a whole.
'use strict';
const fs = require('fs');
const path = require('path');
const espree = require('espree');
const globals = require('globals');

// The page loads classic scripts in this order (index.html): engine.js, levels.js, faces.js, stacks.js, tutorial.js, view.js, saves.js, arrange.js, ting.js, fly.js, morph.js, ui.js, lizhi.js, facade.js.
// They share one global scope, so each file may use the top-level names of the others (tutorial.js uses ui.js's S and T at run time).
// The names are read from the files themselves, so a new top-level function needs no change here.
function topNames(file) {
  const src = fs.readFileSync(path.join(__dirname, file), 'utf8');
  const ast = espree.parse(src, { ecmaVersion: 'latest', sourceType: 'script' });
  const out = {};
  for (const n of ast.body) {
    if (n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') out[n.id.name] = 'readonly';
    if (n.type === 'VariableDeclaration') for (const d of n.declarations) if (d.id.type === 'Identifier') out[d.id.name] = n.kind === 'const' ? 'readonly' : 'writable';
  }
  return out;
}
// globals.browser lists a few names the page also declares at top level (AI: engine.js's computer player); the page's own declaration wins
const BROWSER = Object.fromEntries(Object.entries(globals.browser).filter(([k]) => k !== 'AI'));
const PAGE = ['engine.js', 'levels.js', 'faces.js', 'stacks.js', 'tutorial.js', 'view.js', 'saves.js', 'arrange.js', 'ting.js', 'fly.js', 'morph.js', 'ui.js', 'lizhi.js', 'facade.js'];      // facade.js: window.__app for the browser checks
const fromOthers = (file) => Object.assign({}, ...PAGE.filter((f) => f !== file).map(topNames), { TUT: 'readonly' });   // tutorial.js sets window.TUT
const allPage = Object.assign({}, ...PAGE.map(topNames), { TUT: 'readonly', __app: 'readonly' });      // facade.js sets window.__app

// Mistakes only, from eslint:recommended's "problem" rules. Every rule here is an error.
const RULES = {
  'no-undef': 'error',
  // a parameter may stay unused (callbacks keep their full signature); a name starting with _ is unused on purpose
  'no-unused-vars': ['error', { args: 'none', varsIgnorePattern: '^_', caughtErrors: 'none' }],
  'no-dupe-keys': 'error',
  'no-dupe-args': 'error',
  'no-dupe-class-members': 'error',
  'no-dupe-else-if': 'error',
  'no-duplicate-case': 'error',
  'no-redeclare': 'error',
  'no-unreachable': 'error',
  'no-self-assign': 'error',
  'no-const-assign': 'error',
  'no-func-assign': 'error',
  'no-class-assign': 'error',
  'no-import-assign': 'error',
  'use-isnan': 'error',
  'valid-typeof': 'error',
  'no-unsafe-negation': 'error',
  'no-unsafe-finally': 'error',
  'no-unsafe-optional-chaining': 'error',
  'no-compare-neg-zero': 'error',
  'no-constant-binary-expression': 'error',
  'no-obj-calls': 'error',
  'no-setter-return': 'error',
  'getter-return': 'error',
  'no-invalid-regexp': 'error',
  'no-loss-of-precision': 'error',
  'no-unexpected-multiline': 'error',
  'no-async-promise-executor': 'error',
  'no-sparse-arrays': 'error',
  'no-new-native-nonconstructor': 'error',
};

module.exports = [
  { ignores: ['node_modules/**', 'test-output/**', 'docs/**'] },
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
  // the page's scripts: browser globals and each other's top-level names; engine.js, stacks.js and tutorial.js are also require()d by the node checks
  ...PAGE.map((file) => ({
    files: [file],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'script', globals: { ...BROWSER, module: 'writable', require: 'readonly', ...fromOthers(file) } },
    rules: RULES,
  })),
  // node checks and this file
  {
    files: ['test/**/*.js', 'eslint.config.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'commonjs', globals: { ...globals.node } },
    rules: RULES,
  },
  // the browser checks pass functions to page.evaluate / waitForFunction, which run inside the page:
  // there the browser's globals and the page's top-level names (G, U, render, ...) are defined
  {
    files: ['test/ui*.js', 'test/notrim.js'],
    languageOptions: { globals: { ...BROWSER, ...allPage } },
  },
];
