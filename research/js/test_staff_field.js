'use strict';
/* Check of staff_field.js (0.22.0, "Staffs first") on a made-up page of music printed in two impressions: three staves of five slightly curved lines,
   notes on and between the lines, a line of text under each staff. In the other copy the paper is bent smoothly (each staff a little differently),
   and the notes and the text (the second impression) stand 2.5 px lower on the staves than in copy 1. The tile movement handed in is the worst case:
   it follows the notes everywhere (so with it the staff lines would stand 2.5 px apart). Expected: the staff movement lays the staff lines on each
   other (within 0.4 px), keeps the notes' 2.5 px out (they show doubled) and reports them (notes: 2.5 +- 0.4), takes the horizontal movement from the
   notes (within 0.5 px), and goes over smoothly between the staves; a page without staves gives no staff movement.
   Run: node research/js/test_staff_field.js */
const assert = require('assert');
const St = require('./staff_field');
const W = 1400, H = 1150, SP = 20, TOPS = [200, 520, 840], X0 = 100, X1 = 1300, NOTE = 2.5;
const curve = x => 4 * Math.sin(x / 300);                                          // the staff lines are slightly curved in both copies (as printed)
const dyL = (x, s) => 0.5 + 2 * Math.sin(x / 350 + s) + 0.3 * s;                 // the paper's bend at staff s in copy 2 (vertical)
const dxP = x => 1.5 * Math.cos(x / 500);                                          // and horizontal
// a picture: lines (antialiased, 3 px thick) and notes / text blocks (ink 1); off(x, y, kind) = displacement of the element in this copy
function draw(off) {
  const ink = new Float32Array(W * H);
  const put = (x, y, v) => { if (x >= 0 && y >= 0 && x < W && y < H) ink[y * W + x] = Math.max(ink[y * W + x], v); };
  TOPS.forEach((t, s) => {
    for (let k = 0; k < 5; k++) for (let x = X0; x < X1; x++) {
      const [ox, oy] = off(x, t, 'line', s), xx = Math.round(x + ox), yc = t + k * SP + curve(x) + oy;
      for (let y = Math.floor(yc - 3); y <= Math.ceil(yc + 3); y++) { const a = Math.max(y, yc - 1.5), b = Math.min(y + 1, yc + 1.5); if (b > a) put(xx, y, b - a); }
    }
    for (let x = X0 + 60, i = 0; x < X1 - 40; x += 37, i++) {                    // notes: 13 x 11 px, on or between the lines
      const yc = t + (i * 7 % 9) * SP / 2 + curve(x), [ox, oy] = off(x, yc, 'note', s);
      for (let y = -5; y <= 5; y++) for (let dx = -6; dx <= 6; dx++) put(Math.round(x + dx + ox), Math.round(yc + y + oy), 1);
    }
    for (let x = X0 + 30; x < X1 - 80; x += 70) {                                  // text under the staff
      const yc = t + 4 * SP + 45 + curve(x), [ox, oy] = off(x, yc, 'note', s);
      for (let y = -9; y <= 9; y++) for (let dx = 0; dx < 50; dx++) if ((dx % 9) < 6) put(Math.round(x + dx + ox), Math.round(yc + y + oy), 1);
    }
  });
  return ink;
}
const staffOf = y => { let s = 0; for (let q = 0; q < TOPS.length; q++) if (y > TOPS[q] - 60) s = q; return s; };
const ref = draw(() => [0, 0]);
const cpy = draw((x, y, kind, s) => [dxP(x), dyL(x, s) + (kind === 'note' ? NOTE : 0)]);
// the tile movement: the notes' movement everywhere (place in copy 2 for every place in copy 1)
const mx = new Float32Array(W * H), my = new Float32Array(W * H);
for (let y = 0, p = 0; y < H; y++) for (let x = 0; x < W; x++, p++) { const s = staffOf(y); mx[p] = x + dxP(x); my[p] = y + dyL(x, s) + NOTE; }
const box = [X0 - 10, TOPS[0] - 30, X1 + 10, TOPS[2] + 4 * SP + 80];
// copy 2 bent by the tiles (as the alignment hands it over): copy 2 read at the tile map's places
const bent = new Float32Array(W * H);
for (let p = 0; p < W * H; p++) { const v = St.sample(cpy, W, H, mx[p], my[p]); bent[p] = v == null ? 0 : v; }
const t0 = Date.now();
const Lr = St.lineMask(ref, W, H), Lc = St.lineMask(cpy, W, H), La = St.lineMask(bent, W, H);
const sr = St.findStaves(ref, W, H, box, { L: Lr }), sc = St.findStaves(cpy, W, H, box, { L: Lc }), sa = St.findStaves(bent, W, H, box, { L: La });
assert.strictEqual(sr.staves.length, 3, 'three staves found in copy 1: ' + sr.staves.length);
assert(Math.abs(sr.sp - SP) < 0.5, 'line spacing ' + sr.sp);
const mask = require('./smooth_field').inkWithoutLines(ref, W, H);
const sf = St.fitStaffField(sr, sa, mx, my, mask, W, H, { Lr, La, raw: sc });
assert(sf && sf.staves.length === 3, 'a staff movement for all three staves');
const map = St.staffMap(sf, null, W, H);
// 1. the staff lines lie on each other: at every line of copy 1 the map points to the same line in copy 2
let worstL = 0, worstX = 0;
TOPS.forEach((t, s) => {
  for (let x = X0 + 30; x < X1 - 30; x += 10) for (let k = 0; k < 5; k++) {
    const y = Math.round(t + k * SP + curve(x)), p = y * W + x, want = y + dyL(x, s);
    worstL = Math.max(worstL, Math.abs(map.my[p] - want));
    worstX = Math.max(worstX, Math.abs(map.mx[p] - x - dxP(x)));
  }
});
assert(worstL < 0.45, 'staff lines laid on each other: worst ' + worstL.toFixed(2) + ' px');
assert(worstX < 0.5, 'horizontal movement from the notes: worst ' + worstX.toFixed(2) + ' px');
// 2. the notes are not moved on their own: their 2.5 px stay out, and are reported for every staff
for (const s of sf.staves) assert(s.notes != null && Math.abs(s.notes - NOTE) < 0.4, 'notes stand ' + s.notes + ' px lower (expected ' + NOTE + ')');
// 3. smooth between and around the staves: no jump from one row to the next
let jump = 0;
for (let x = 50; x < W - 50; x += 25) for (let y = 60; y < H - 60; y++) { const p = y * W + x; jump = Math.max(jump, Math.abs(map.my[p + W] - map.my[p] - 1), Math.abs(map.mx[p + W] - map.mx[p])); }
assert(jump < 0.25, 'no jumps between the staves: ' + jump.toFixed(3) + ' px per row');
// 4. a page without staves (only text) gives none
const text = new Float32Array(W * H); for (let y = 200; y < 900; y += 40) for (let x = 120; x < 1250; x++) if ((x % 70) < 50 && (x % 9) < 6) for (let d = -8; d <= 8; d++) text[(y + d) * W + x] = 1;
const st = St.findStaves(text, W, H, box);
assert.strictEqual(st.staves.length, 0, 'no staves on a page of text');
assert.strictEqual(St.fitStaffField(st, st, mx, my, mask, W, H), null, 'no staff movement without staves');
// 28 Dec 2026: the printed area takes in a short last staff (a third of the width, as on f. 212r of the Liber selectarum cantionum), and nothing that is no staff
{
  const { extendBoxByShortStaff } = require('./printed_area'), w = 2000, h = 3000, edge = 2400, area = [100, 200, 1700, edge];
  const page = (rows, len = 520, thick = 7) => { const d = new Float32Array(w * h); for (const y of rows) for (let t = 0; t < thick; t++) for (let x = 120; x < 120 + len; x++) d[(y + t) * w + x] = 1; return { rows: h, cols: w, data32F: d }; };
  const low = (...a) => extendBoxByShortStaff(area, page(...a))[3], five = y => [0, 40, 80, 120, 160].map(k => y + k);
  assert(Math.abs(low(five(2500)) - 2667) <= 4, 'a short staff under the box is taken in: ' + low(five(2500)));
  assert(Math.abs(low(five(2330)) - 2497) <= 4, 'a short staff that the edge cuts through is taken whole: ' + low(five(2330)));
  assert.strictEqual(low([2500, 2540, 2580, 2620]), edge, 'four lines are no staff');
  assert.strictEqual(low([2500, 2520, 2590, 2610, 2690]), edge, 'uneven lines are no staff');
  assert.strictEqual(low(five(2500), 520, 30), edge, 'thick bands are no staff');
  assert.strictEqual(low(five(2500), 150), edge, 'short strokes are no staff');
  assert.strictEqual(low(five(2650)), edge, 'a staff far below the box is left alone');
  assert.strictEqual(low([]), edge, 'nothing below: the box stays');
}
console.log('STAFF FIELD CHECK OK (3 staves, lines within ' + worstL.toFixed(2) + ' px, horizontal within ' + worstX.toFixed(2) + ' px, notes ' +
  sf.staves.map(s => s.notes).join('/') + ' px lower, largest step ' + jump.toFixed(3) + ' px, ' + (Date.now() - t0) + ' ms)');
