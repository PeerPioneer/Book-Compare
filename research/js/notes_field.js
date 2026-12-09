'use strict';
/* 0.23.0 "Notes and text first" (PLAN.md 11.1o; owner, 5 Dec 2026: "two special alignment modes that focus on either of these two phases"). Music
   printed in two impressions: the staff lines in one, the notes, the text and everything else in the other (in either order). "Staff lines first"
   (staff_field.js) lays the staff impression on each other; this is the mirror image, for the impression of the notes and the text.
   1. The tile alignment's result (copy 2 bent by the tiles, and its map) is measured once more, in tiles of NOTES_LEVELS, with the long thin
      horizontal lines left out of the measuring in both copies (tile_align.js noLines): the tiles now follow only the notes and the text, not
      the staff lines, which in such prints can stand a few pixels apart from them, differently in every sheet.
   2. Through that movement, at the notes and the text only (smooth_field.js inkWithoutLines), the paper's smooth bending is fitted (fitSmooth,
      robust: what moved on its own is left out of it). Copy 2 is bent with this smooth bend only, so the notes and the text lie on each other as a
      whole, while a note or a word that moved on its own (a correction, loose type) still shows doubled, as does a staff line where the staff
      impression sits differently (as with the owner's choice (a) for the staves).
   3. 0.24.0 (owner, 9 Dec 2026, Melopoiae p. 16: on long stretches of staff without notes the staff lines were laid on each other again): where
      there are no notes and no text, nothing tells the bend where the notes' impression is, and it went its own way. Now, on pages with staves,
      the staff movement (staff_field.js, the paper's bending as the staff lines show it) plus how the notes' impression stands against the staff
      impression (a straight-line model over the page: shifted, turned and stretched a little, fitted where there are notes) gives the bend there:
      weak extra samples (MODEL_W) on the empty stretches of the staves.
   4. The places that moved on their own against this bend are outlined (localMarks): moved notes and words, without the staff lines in the way.
   All in working pixels (height 3000 px). */
const NOTES_LEVELS = [[64, 32, 14, 2.0]];     // tile, step, search (px), repair threshold: one level of 64 px tiles (about 6 mm) on the tiles' result
const MODEL_STEP = 24, MODEL_W = 0.3, EMPTY = 12;   // extra samples every MODEL_STEP px where no note or text ink lies within EMPTY px

/* cv: OpenCV; ref: the reference's ink map (Mat CV_32F); aligned: copy 2 bent by the tiles (Mat CV_32F, same size); map: the tile map ({mx, my},
   Mats; not changed); tbox: [x0, x1, y0, y1] (the tiles' box); mask: the reference's ink without staff lines (Uint8Array); box: [x0, y0, x1, y1]
   (printed area, for the outlines). o.staffs: the staff movement (staff_field fitStaffField) and o.staffMap: its map ({mx, my} Float32Arrays,
   staff_field staffMap), for the empty stretches (step 3). Returns { sm (the smooth bend of the notes and the text, as smooth_field.fitSmooth),
   marks, model (the notes' impression against the staves: { dx: [a, b, c], dy: [a, b, c] }, value = a + b x + c y) } or null. */
function notesPhase(cv, ref, aligned, map, tbox, mask, box, o = {}) {
  const TA = require('./tile_align'), Sf = require('./smooth_field');
  const W = ref.cols, H = ref.rows, m = { mx: map.mx.clone(), my: map.my.clone() };
  try {
    const r = TA.tileAlign(cv, ref, aligned, tbox, { levels: o.levels || NOTES_LEVELS, noLines: true, map: m });
    r.aligned.delete();
    const mx = m.mx.data32F, my = m.my.data32F;                                // (no OpenCV allocation below: the views stay valid)
    const fbox = [tbox[0], tbox[2], tbox[1], tbox[3]];
    let sm = Sf.fitSmooth(mx, my, W, H, mask, fbox);
    if (!sm) return null;
    let model = null;
    if (o.staffs && o.staffMap) {
      const ex = staffModel(sm, o.staffs, o.staffMap, mask, W, H);
      if (ex) { model = ex.model; const sm2 = Sf.fitSmooth(mx, my, W, H, mask, fbox, { extra: ex.extra }); if (sm2) sm = sm2; }
    }
    const marks = Sf.localMarks(mx, my, sm, mask, W, H, box);
    return { sm, marks, model };
  } finally { m.mx.delete(); m.my.delete(); }
}

/* 0.24.0 (step 3): how the notes' impression stands against the staff impression, as a straight-line model over the page (fitted twice, the
   second time without the places more than 3 px off the first), from the notes' bend against the staff movement at the notes and the text on and
   around the staves; and the extra samples (staff movement + model) on the stretches of the staves where there is no note and no text.
   Returns { model, extra: { px, py, fx, fy, w } } or null. */
function staffModel(sm, sf, smap, mask, W, H) {
  const Sa = require('./smooth_field').smoothAt, St = require('./staff_field');
  if (!sf || !sf.staves.length) return null;
  const sp = sf.sp, SW = W + 1, I = new Int32Array(SW * (H + 1));
  for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += mask[y * W + x]; I[(y + 1) * SW + x + 1] = I[y * SW + x + 1] + row; } }
  const inkNear = (x, y, h) => { const xa = Math.max(0, x - h), xb = Math.min(W, x + h + 1), ya = Math.max(0, y - h), yb = Math.min(H, y + h + 1); return I[yb * SW + xb] - I[ya * SW + xb] - I[yb * SW + xa] + I[ya * SW + xa]; };
  // the stretch the staves cover: from 2 line spaces above each staff to 2 below it, over its length
  const xa = Math.min(...sf.staves.map(s => s.top.a)), xb = Math.max(...sf.staves.map(s => s.top.b));
  const inStaves = (x, y) => { for (const s of sf.staves) { if (x < s.top.a - sp || x > s.top.b + sp) continue; if (y >= St.at(s.top, x) - 2 * sp && y <= St.at(s.bot, x) + 2 * sp) return true; } return false; };
  const P = [], Dx = [], Dy = [];
  for (let y = 0; y < H; y += MODEL_STEP) for (let x = Math.ceil(xa); x <= xb; x += MODEL_STEP) {
    if (!inStaves(x, y) || inkNear(x, y, EMPTY) < 20) continue;
    const p = y * W + x, s = Sa(sm, x, y);
    if (!(smap.mx[p] > -1e4)) continue;
    P.push([x, y]); Dx.push(s[0] - (smap.mx[p] - x)); Dy.push(s[1] - (smap.my[p] - y));
  }
  if (P.length < 30) return null;
  const fit = (D) => {
    let keep = D.map(() => true), c = [0, 0, 0];
    for (let it = 0; it < 2; it++) {
      const A = new Float64Array(9), b = new Float64Array(3);
      for (let k = 0; k < P.length; k++) { if (!keep[k]) continue; const v = [1, P[k][0] / 1000, P[k][1] / 1000]; for (let i = 0; i < 3; i++) { b[i] += v[i] * D[k]; for (let j = 0; j < 3; j++) A[i * 3 + j] += v[i] * v[j]; } }
      c = solve3(A, b);
      keep = D.map((d, k) => Math.abs(d - c[0] - c[1] * P[k][0] / 1000 - c[2] * P[k][1] / 1000) < 3);
    }
    return [c[0], c[1] / 1000, c[2] / 1000];
  };
  const mdx = fit(Dx), mdy = fit(Dy), ev = (c, x, y) => c[0] + c[1] * x + c[2] * y;
  const extra = { px: [], py: [], fx: [], fy: [], w: MODEL_W };
  for (let y = 0; y < H; y += MODEL_STEP) for (let x = Math.ceil(xa); x <= xb; x += MODEL_STEP) {
    if (!inStaves(x, y) || inkNear(x, y, EMPTY) > 0) continue;
    const p = y * W + x; if (!(smap.mx[p] > -1e4)) continue;
    extra.px.push(x); extra.py.push(y); extra.fx.push(smap.mx[p] - x + ev(mdx, x, y)); extra.fy.push(smap.my[p] - y + ev(mdy, x, y));
  }
  const r = v => Math.round(v * 1e6) / 1e6;
  return { model: { dx: mdx.map(r), dy: mdy.map(r) }, extra };
}
function solve3(A, b) {                         // 3 x 3 linear system (Cramer); zero if singular
  const d = (m) => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
  const D = d(A); if (Math.abs(D) < 1e-12) return [0, 0, 0];
  const out = [];
  for (let c = 0; c < 3; c++) { const M = Float64Array.from(A); for (let r = 0; r < 3; r++) M[r * 3 + c] = b[r]; out.push(d(M) / D); }
  return out;
}

module.exports = { notesPhase, staffModel, NOTES_LEVELS };
