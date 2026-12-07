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
   3. The places that moved on their own against this bend are outlined (localMarks): moved notes and words, without the staff lines in the way.
   All in working pixels (height 3000 px). */
const NOTES_LEVELS = [[64, 32, 14, 2.0]];      // tile, step, search (px), repair threshold: one level of 64 px tiles (about 6 mm) on the tiles' result

/* cv: OpenCV; ref: the reference's ink map (Mat CV_32F); aligned: copy 2 bent by the tiles (Mat CV_32F, same size); map: the tile map ({mx, my},
   Mats; not changed); tbox: [x0, x1, y0, y1] (the tiles' box); mask: the reference's ink without staff lines (Uint8Array); box: [x0, y0, x1, y1]
   (printed area, for the outlines). Returns { sm (the smooth bend of the notes and the text, as smooth_field.fitSmooth), marks } or null. */
function notesPhase(cv, ref, aligned, map, tbox, mask, box, o = {}) {
  const TA = require('./tile_align'), Sf = require('./smooth_field');
  const W = ref.cols, H = ref.rows, m = { mx: map.mx.clone(), my: map.my.clone() };
  try {
    const r = TA.tileAlign(cv, ref, aligned, tbox, { levels: o.levels || NOTES_LEVELS, noLines: true, map: m });
    r.aligned.delete();
    const mx = m.mx.data32F, my = m.my.data32F;                                // (no OpenCV allocation below: the views stay valid)
    const sm = Sf.fitSmooth(mx, my, W, H, mask, [tbox[0], tbox[2], tbox[1], tbox[3]]);
    if (!sm) return null;
    const marks = Sf.localMarks(mx, my, sm, mask, W, H, box);
    return { sm, marks };
  } finally { m.mx.delete(); m.my.delete(); }
}

module.exports = { notesPhase, NOTES_LEVELS };
