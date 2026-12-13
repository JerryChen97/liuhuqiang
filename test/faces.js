// The international card faces of faces.js (牌面 数字). Every expected value is WRITTEN OUT BY HAND below.
//   1. the labels: 1..10 for the small cards 一..十 (0-9), I..X for the big cards 壹..拾 (10-19)
//   2. the glyphs: twenty paths, only the commands they are written with, every point inside the 32 × 30 box the svg shows;
//      VI VII VIII are V over one, two, three upright strokes (the approved design: stacked, so they fit the narrow card)
//   3. the choice: faceOf keeps zh and intl, anything else is the default zh
// Usage: node test/faces.js. Exits 1 on any failure.
'use strict';
const { check } = require('./kit.js');
const F = require('../faces.js');
const { eq, ok, done } = check();

// ---- 1. labels ----
eq('labels: small cards', F.FACE_LABELS.slice(0, 10), ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
eq('labels: big cards', F.FACE_LABELS.slice(10), ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']);
eq('labels: the two choices', F.FACES, { zh: '汉字', intl: '数字' });

// ---- 2. glyphs ----
eq('glyphs: one per card', F.FACE_PATHS.length, 20);
F.FACE_PATHS.forEach((d, t) => {
  ok('glyph ' + F.FACE_LABELS[t] + ': only M L H V Q C Z', /^[MLHVQCZ0-9 .]+$/.test(d) && d[0] === 'M');
  // the numbers after H are x, after V are y; elsewhere they come in x y pairs
  let x = [], y = [];
  for (const m of d.matchAll(/([MLHVQCZ])([^MLHVQCZ]*)/g)) {
    const n = m[2].trim() ? m[2].trim().split(/\s+/).map(Number) : [];
    if (m[1] === 'H') x.push(...n); else if (m[1] === 'V') y.push(...n); else n.forEach((v, i) => (i % 2 ? y : x).push(v));
  }
  ok('glyph ' + F.FACE_LABELS[t] + ': inside the 32 × 30 box', x.every((v) => v >= 0 && v <= 32) && y.every((v) => v >= 0 && v <= 30));
});
const V = 'M5 3 L16 13 L27 3';
eq('glyphs: VI VII VIII start with the small V on top', [15, 16, 17].map((t) => F.FACE_PATHS[t].startsWith(V + ' M')), [true, true, true]);
eq('glyphs: VI VII VIII have one, two, three strokes under it', [15, 16, 17].map((t) => (F.FACE_PATHS[t].match(/ V26/g) || []).length), [1, 2, 3]);
eq('glyphs: V is the full-height V', F.FACE_PATHS[14], 'M5 3 L16 26 L27 3');
eq('glyphs: twenty different paths', new Set(F.FACE_PATHS).size, 20);

// ---- 3. the choice ----
eq('faceOf: zh', F.faceOf('zh'), 'zh');
eq('faceOf: intl', F.faceOf('intl'), 'intl');
eq('faceOf: anything else is zh', ['', 'INTL', 'en', 'constructor', null, undefined, 1].map(F.faceOf), ['zh', 'zh', 'zh', 'zh', 'zh', 'zh', 'zh']);
done();
