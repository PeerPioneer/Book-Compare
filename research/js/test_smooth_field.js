'use strict';
/* Check of smooth_field.js (0.20.0) on a made-up page: rows of "words" (ink blocks) on a page whose paper is bent smoothly (a gentle wave over the
   whole page), and ONE word moved on its own by 6 px to the right, as "te duce gesserit" on Melopoiae p. 8. The movement the tiles would find is the
   bend everywhere plus the 6 px on that word. Expected: the smooth bend follows the paper (within 0.5 px away from the word) but not the word (it
   keeps at least 4.5 of the 6 px out), and localMarks finds exactly that one place.
   Run: node research/js/test_smooth_field.js */
const assert = require('assert');
const SF = require('./smooth_field');
const W = 1600, H = 2200, box = [100, 100, 1500, 2100];
const ink = new Float32Array(W * H), mx = new Float32Array(W * H), my = new Float32Array(W * H);
// words: 30 px high, 60-160 px wide, 18 px apart, lines every 70 px
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const words = [];
for (let y = 130; y < 2050; y += 70) for (let x = 130; x < 1450;) { const w = 60 + Math.floor(rnd() * 100); if (x + w > 1470) break; words.push([x, y, x + w, y + 30]); x += w + 18; }
for (const [x0, y0, x1, y1] of words) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if ((x + y) % 3) ink[y * W + x] = 1;
const moved = words[Math.floor(words.length / 2)];            // the word that moved on its own
const bend = (x, y) => [3 * Math.sin(x / 400) + 2 * Math.cos(y / 500), 2.5 * Math.sin(y / 450 + x / 900)];
for (let y = 0, p = 0; y < H; y++) for (let x = 0; x < W; x++, p++) {
  const [bx, by] = bend(x, y), on = x >= moved[0] - 6 && x < moved[2] + 6 && y >= moved[1] - 6 && y < moved[3] + 6;
  mx[p] = x + bx + (on ? 6 : 0); my[p] = y + by;
}
const t0 = Date.now(), mask = SF.inkWithoutLines(ink, W, H), sm = SF.fitSmooth(mx, my, W, H, mask, box);
assert(sm, 'a smooth bend is found');
const s = SF.smoothMap(sm, W, H);
let worst = 0;
for (const [x0, y0, x1, y1] of words) {
  if (x0 > moved[0] - 250 && x0 < moved[2] + 250 && y0 > moved[1] - 160 && y0 < moved[3] + 160) continue;   // (the neighbourhood of the moved word)
  const x = (x0 + x1) >> 1, y = (y0 + y1) >> 1, p = y * W + x, [bx, by] = bend(x, y);
  worst = Math.max(worst, Math.hypot(s.mx[p] - x - bx, s.my[p] - y - by));
}
assert(worst < 0.5, 'the smooth bend follows the paper away from the moved word: worst ' + worst.toFixed(2) + ' px');
const cx = (moved[0] + moved[2]) >> 1, cy = (moved[1] + moved[3]) >> 1, p = cy * W + cx, kept = mx[p] - s.mx[p];
assert(kept > 4.5, 'the moved word is not absorbed by the smooth bend: ' + kept.toFixed(2) + ' of 6 px stay');
const marks = SF.localMarks(mx, my, sm, mask, W, H, box);
assert.strictEqual(marks.length, 1, 'one place moved on its own: ' + JSON.stringify(marks));
const m = marks[0];
assert(m[0] <= moved[0] + 12 && m[2] >= moved[2] - 12 && m[1] <= moved[1] + 12 && m[3] >= moved[3] - 12 && m[4] > 4, 'the mark lies on the moved word: ' + JSON.stringify(m) + ' / ' + JSON.stringify(moved));
console.log('SMOOTH FIELD CHECK OK (' + words.length + ' words, worst bend error ' + worst.toFixed(2) + ' px, ' + kept.toFixed(1) + ' of 6 px kept, mark ' + JSON.stringify(m) + ', ' + (Date.now() - t0) + ' ms)');
