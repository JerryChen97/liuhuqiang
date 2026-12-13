// ---- 牌面: 汉字 (zh, the default) or 数字 (intl, the international faces) ----
// intl draws the small cards 一..十 as 1..10 and the big cards 壹..拾 as I..X. The strokes are the approved rounded glyphs (v0.2 of the art folder's
// 国际版字牌_圆角字形): one stroke width, round ends, VI VII VIII written as V over I, II, III so that they fit the narrow card. 二 七 十 / 贰 柒 拾 stay red
// (the card's .r class colours the stroke, currentColor). Each path is drawn in a 32 × 30 box.
// Only the face changes: the cards, the rules and every aria-label keep the Chinese names (cname), so nothing a check or a screen reader reads moves.
// The choice is made on the start page (牌面 row) and remembered in localStorage; ?faces=zh or ?faces=intl in the address opens the page on that one
// whatever is stored, and stores nothing (anything else there is ignored).
/* exported setFace, dname, face */      // used by ui.js, ting.js, lizhi.js
const FACE_PATHS = [
  'M10 8 L16 3 V25 M9 25 H23', 'M7 8 Q8 3 16 3 Q25 3 25 10 Q25 14 18 18 L7 25 H25', 'M8 5 Q16 1 22 5 Q28 11 17 14 Q28 15 25 21 Q22 29 7 24',
  'M21 25 V3 L6 18 H27', 'M25 3 H9 L8 13 Q16 10 22 14 Q29 20 21 25 Q14 29 7 23',
  'M24 5 Q17 0 11 7 Q6 12 7 20 Q9 27 17 26 Q25 25 25 18 Q25 11 17 11 Q11 11 7 16', 'M6 3 H26 L13 26',
  'M16 14 C3 11 6 2 16 3 C26 2 29 11 16 14 C2 17 5 27 16 26 C27 27 30 17 16 14', 'M8 24 Q15 29 22 21 Q26 15 25 9 Q23 2 15 3 Q7 3 7 10 Q7 17 15 17 Q22 17 25 12',
  'M2 8 L7 3 V25 M17 9 Q17 3 23 3 Q29 3 29 9 V20 Q29 26 23 26 Q17 26 17 20 Z',
  'M11 3 H21 M16 3 V26 M11 26 H21', 'M10 3 V26 M22 3 V26', 'M6 3 V26 M16 3 V26 M26 3 V26', 'M5 3 V26 M13 3 L21 26 L29 3', 'M5 3 L16 26 L27 3',
  'M5 3 L16 13 L27 3 M16 17 V26', 'M5 3 L16 13 L27 3 M11 17 V26 M21 17 V26', 'M5 3 L16 13 L27 3 M7 17 V26 M16 17 V26 M25 17 V26',
  'M4 3 V26 M12 3 L28 26 M28 3 L12 26', 'M6 3 L26 26 M26 3 L6 26'
];
const FACE_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const FACES = { zh: '汉字', intl: '数字' }, FACE_KEY = 'hnzp.faces.v1', FACE_DEFAULT = 'zh';
const faceOf = (raw) => (typeof raw === 'string' && Object.prototype.hasOwnProperty.call(FACES, raw) ? raw : FACE_DEFAULT);
let FACE = (() => {
  if (typeof location === 'undefined') return FACE_DEFAULT;
  let asked = null; try { asked = new URLSearchParams(location.search).get('faces'); } catch (e) { /* 当作地址里没写 */ }
  if (asked != null && faceOf(asked) === asked) return asked;
  let raw = null; try { raw = localStorage.getItem(FACE_KEY); } catch (e) { /* 当作没选过 */ } return faceOf(raw);
})();
function setFace(f) { FACE = faceOf(f); try { localStorage.setItem(FACE_KEY, FACE); } catch (e) { /* 不可用就只在本次页面里记着 */ } }
// the name of a card in running text (messages, questions): the Chinese name, or 1..10 / I..X with intl
const dname = (t) => (FACE === 'intl' ? FACE_LABELS[t] : cname(t));
// what is written on a card's face: the Chinese character, or with intl the glyph (an inline svg, hidden from screen readers: the card's own label names it)
const faceSvg = (t) => '<svg class="g" viewBox="0 0 32 30" aria-hidden="true" focusable="false"><path d="' + FACE_PATHS[t] + '"/></svg>';
const face = (t) => (FACE === 'intl' ? faceSvg(t) : cname(t));
if (typeof module !== 'undefined') module.exports = { FACE_PATHS, FACE_LABELS, FACES, faceOf };
