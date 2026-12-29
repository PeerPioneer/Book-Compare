/* Entry of the browser worker: the alignment chain (printed area, rough step, tiles) on scans, off the page's main thread.
   Messages in:  { id, cmd: 'init' }  |  { id, cmd: 'reference', file }  |  { id, cmd: 'align', file, measure }  |  { id, cmd: 'alignColor', file, tiles, store }
                 { id, cmd: 'alignStore', refFile, refKey, file, tiles, quad }  (background alignment, V8-V10: only the movement comes back, packed for storing)
                 (quad, also for 'reference': the printed area set by hand for the reference scan, V2b)
                 { id, cmd: 'warpStored', file, bin, bend }               (a stored movement applied to the copy: no aligning)
                 { id, cmd: 'place', bin, u, v, half, back }                (where one place of the page lies in the other copy: no picture, no OpenCV)
                 bend (alignColor, warpStored; 0.20.0): 'tiles' (standard), 'smooth' (smooth bend only), 'staffs' (0.22.0: staves first), 'notes' (0.23.0: notes and text first) or 'page' (whole-page step only)
   (tiles: { main, sub }, the tile settings of this copy on this page, V15; left out = standard)
   Messages out: { id, ok: true, result } or { id, ok: false, error }
   OpenCV.js (about 13 MB) is loaded once, by 'init'. */
var OPENCV_URL = '../deps/opencv/opencv.js';
var cvReady = null, refState = null, lastJob = null;          // lastJob: the copy of the last alignColor / warpStored and its rough step (V16 rough view)

function loadOpenCv() {
  if (cvReady) return cvReady;
  cvReady = (async function () {
    var t0 = performance.now();
    importScripts(OPENCV_URL);
    var c = self.cv;
    if (c instanceof Promise) c = await c;
    else if (c && typeof c.then === 'function') c = await new Promise(function (r) { c.then(function (x) { delete x.then; r(x); }); });
    else if (!c.Mat) await new Promise(function (r) { c.onRuntimeInitialized = r; });
    self.cv = c;
    return { cv: c, load_s: (performance.now() - t0) / 1000 };
  })();
  return cvReady;
}

/* a scan -> red channel at the working height of 3000 px (32-bit float Mat); keep = true also keeps the opened picture (bmp) for the caller */
async function decodeRed(cv, file, keep, wantDark) {
  var P = require('./printed_area');
  var t0 = performance.now(), bmp;
  try { bmp = await createImageBitmap(file); }
  catch (e) { throw new Error('The browser could not open the scan "' + (file.name || 'picture') + '" (' + (file.size / 1e6).toFixed(1) + ' MB).'); }
  var w0 = bmp.width, h0 = bmp.height, w = Math.round(w0 * P.H0 / h0);
  var oc = new OffscreenCanvas(w, P.H0), ctx = oc.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, P.H0); if (!keep) bmp.close();
  var id = ctx.getImageData(0, 0, w, P.H0);
  var red = P.redScaled(cv, id.data, w, P.H0);
  var dark = wantDark ? P.darkScaled(cv, id.data, w, P.H0) : null;                    // (0.15.0: the reference only - headlines, folio numbers in any colour)
  return { red: red, dark: dark, w0: w0, h0: h0, bmp: keep ? bmp : null, decode_s: (performance.now() - t0) / 1000 };
}

/* The other copy in colour, bent onto the reference at the reference's full size (Compare tab, V3).
   The movement found at working size (rough step W, then the tile map) is read for every pixel of the full-size result and applied to the
   full-size colour scan, in strips, so only one strip of the maps exists at a time. Pixels from outside the scan stay transparent. */
function warpColour(cv, bmp, r, ref, refW0, refH0) {
  var Tl = require('./tile_align');
  var mw = bmp.width, mh = bmp.height, oc = new OffscreenCanvas(mw, mh), ctx = oc.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0); bmp.close();
  var src = cv.matFromImageData(ctx.getImageData(0, 0, mw, mh)); oc.width = oc.height = 1;
  var Wr = ref.cols, Hr = ref.rows, Wm = Math.round(mw * 3000 / mh), Hm = 3000;          // working sizes (reference and other copy)
  var W = r.W, P = W.length === 9, mxA = r.map ? (r.mapOwned ? r.map.mx.data32F : r.map.mx.data32F.slice()) : null, myA = r.map ? (r.mapOwned ? r.map.my.data32F : r.map.my.data32F.slice()) : null;
  var out = new Uint8ClampedArray(refW0 * refH0 * 4), STRIP = 256;
  // for every column / row of the result: the two neighbouring working pixels and the weight
  function axis(n0, n) { var i0 = new Int32Array(n0), wt = new Float32Array(n0), f = n / n0; for (var k = 0; k < n0; k++) { var v = Math.min(Math.max((k + 0.5) * f - 0.5, 0), n - 1.001); i0[k] = Math.floor(v); wt[k] = v - i0[k]; } return { i: i0, w: wt }; }
  var cx = axis(refW0, Wr), cy = axis(refH0, Hr), sx = mw / Wm, sy = mh / Hm, OUT = -1e5;
  try {
    for (var y0 = 0; y0 < refH0; y0 += STRIP) {
      var h = Math.min(STRIP, refH0 - y0), mapx = new cv.Mat(h, refW0, cv.CV_32F), mapy = new cv.Mat(h, refW0, cv.CV_32F), dst = new cv.Mat();
      try {
        var ax = mapx.data32F, ay = mapy.data32F;
        for (var yy = 0; yy < h; yy++) {
          var j = cy.i[y0 + yy], wy = cy.w[y0 + yy], o = yy * refW0;
          for (var x = 0; x < refW0; x++) {
            var i = cx.i[x], wx = cx.w[x], px, py;
            if (mxA) {
              var p00 = j * Wr + i, p01 = p00 + 1, p10 = p00 + Wr, p11 = p10 + 1;
              var a00 = mxA[p00], a01 = mxA[p01], a10 = mxA[p10], a11 = mxA[p11];
              if (a00 < -1e4 || a01 < -1e4 || a10 < -1e4 || a11 < -1e4) { ax[o + x] = OUT; ay[o + x] = OUT; continue; }
              px = (a00 * (1 - wx) + a01 * wx) * (1 - wy) + (a10 * (1 - wx) + a11 * wx) * wy;
              py = (myA[p00] * (1 - wx) + myA[p01] * wx) * (1 - wy) + (myA[p10] * (1 - wx) + myA[p11] * wx) * wy;
            } else { px = i + wx; py = j + wy; }
            var u = W[0] * px + W[1] * py + W[2], v = W[3] * px + W[4] * py + W[5];           // working place in the other copy
            if (P) { var dn = W[6] * px + W[7] * py + W[8]; u /= dn; v /= dn; }                 // (B1: a perspective rough step)
            ax[o + x] = (u + 0.5) * sx - 0.5; ay[o + x] = (v + 0.5) * sy - 0.5;               // its full-size place
          }
        }
        cv.remap(src, dst, mapx, mapy, cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(0, 0, 0, 0));
        out.set(dst.data.subarray(0, h * refW0 * 4), y0 * refW0 * 4);
      } finally { mapx.delete(); mapy.delete(); dst.delete(); }
    }
  } finally { src.delete(); }
  return out;
}

// quad (V2b): the printed area set by hand for this scan (four corners, fractions of the picture), or nothing = the automatic box
async function setReference(cv, file, key, quad) {
  var Pl = require('./pipeline');
  if (refState) { refState.ref.delete(); refState = null; } lastJob = null;
  var d = await decodeRed(cv, file, false, true);
  try { refState = Pl.prepareReference(cv, d.red, d.dark); } finally { d.red.delete(); if (d.dark) d.dark.delete(); }     // a page that fails keeps no memory (A5)
  refState.w0 = d.w0; refState.h0 = d.h0; refState.key = key || null;
  var Wr = refState.ref.cols, Hr = refState.ref.rows, b = refState.box;
  refState.autoBoxF = [b[0] / Wr, b[1] / Hr, b[2] / Wr, b[3] / Hr];                   // the automatic box, as fractions (shown in the Compare tab)
  if (quad) Pl.applyQuad(refState, quad);
  return d;
}
/* 0.20.0: the smooth bend of an alignment and the places its tiles moved on their own (research/js/smooth_field.js). The reference's ink without
   staff lines is made once per reference page. Returns { sm, marks } or null (near-empty page, or too little ink to fit). */
function smoothOf(r) {
  var Sf = require('./smooth_field');
  if (!r.map || r.sparse) return null;
  var W = refState.ref.cols, H = refState.ref.rows, tb = r.tbox;
  if (!refState.noLines) refState.noLines = Sf.inkWithoutLines(refState.ref.data32F, W, H);
  var sm = Sf.fitSmooth(r.map.mx.data32F, r.map.my.data32F, W, H, refState.noLines, [tb[0], tb[2], tb[1], tb[3]]);
  if (!sm) return null;
  return { sm: sm, marks: Sf.localMarks(r.map.mx.data32F, r.map.my.data32F, sm, refState.noLines, W, H, refState.box) };
}
/* 0.22.0 "Staffs first" (research/js/staff_field.js): the staves of the reference (once per reference page), the copy's lines where the tiles laid
   them (r.aligned) and as found in the roughly aligned copy (r.rough, for the check), and from them the staff movement. Returns the field, or null
   (no staves found, a near-empty page). */
function refStaves() {          // the staves of the reference page (once per page)
  var St = require('./staff_field'), W = refState.ref.cols, H = refState.ref.rows;
  if (!refState.staves) { refState.lines = St.lineMask(refState.ref.data32F, W, H); refState.staves = St.findStaves(refState.ref.data32F, W, H, refState.box, { L: refState.lines }); }
  return refState.staves;
}
function staffsOf(r) {
  var St = require('./staff_field'), Sf = require('./smooth_field');
  if (!r.map || r.sparse || !r.rough || !r.aligned) return null;
  var W = refState.ref.cols, H = refState.ref.rows;
  if (!refStaves().staves.length) return null;
  if (!refState.noLines) refState.noLines = Sf.inkWithoutLines(refState.ref.data32F, W, H);
  var La = St.lineMask(r.aligned.data32F, W, H), sa = St.findStaves(r.aligned.data32F, W, H, refState.box, { L: La });
  var sc = St.findStaves(r.rough.data32F, W, H, refState.box);
  return St.fitStaffField(refState.staves, sa, r.map.mx.data32F, r.map.my.data32F, refState.noLines, W, H, { Lr: refState.lines, La: La, raw: sc, sm: r.smooth ? r.smooth.sm : null, bent: r.aligned.data32F });   // (0.24.0: bent: thin, faint or broken lines of copy 2)
}
/* 0.23.0 "Notes and text first" (research/js/notes_field.js): the tiles' result measured once more without the staff lines, and the smooth bend of the
   notes and the text through it, with the places that moved on their own against it. Only on pages with staves (elsewhere there are no staff lines
   to leave out, and it would be the smooth bend again: 2-3 s saved per page). Returns { sm, marks } or null. */
function notesOf(cv, r) {
  if (!r.map || r.sparse || !r.aligned || !refStaves().staves.length) return null;
  var Sf = require('./smooth_field');
  if (!refState.noLines) refState.noLines = Sf.inkWithoutLines(refState.ref.data32F, refState.ref.cols, refState.ref.rows);
  // 0.24.0: with the staff movement, the empty stretches of the staves follow the staff lines plus how the notes' impression stands against them
  var St = require('./staff_field'), W = refState.ref.cols, H = refState.ref.rows;
  var smap = r.staffs ? St.staffMap(r.staffs, r.smooth ? r.smooth.sm : null, W, H) : null;
  var n = require('./notes_field').notesPhase(cv, refState.ref, r.aligned, r.map, r.tbox, refState.noLines, refState.box, { staffs: r.staffs, staffMap: smap });
  if (n && r.staffs) St.notesOffsets(r.staffs, refState.noLines, W, H, n.sm);           // (how far the notes stand on the staves, from the notes' own bend)
  return n;
}
/* 0.20.0: how copy 2 is laid onto copy 1 for the picture (the owner's choice in the Compare tab): 'tiles' (the whole alignment), 'smooth' (the
   smooth bend only: what moved on its own stands doubled), 'staffs' (0.22.0: the staves lead, see staffsOf; where no staves were found, the smooth
   bend), 'notes' (0.23.0: the smooth bend of the notes and the text, measured without the staff lines, see notesOf) or 'page' (the whole-page step
   only, perspective where it was found: as the old Perspective view). W: the rough step; Wp: its perspective candidate; map: the tile map ({mx, my}
   with data32F) or null; sm: the smooth bend; sf: the staff movement; nsm: the notes' smooth bend. Returns { W, map, used } for warpColour. */
function bendFor(bend, W, Wp, map, sm, Wr, Hr, sf, nsm) {
  if (bend === 'page') return { W: Wp || W, map: null, used: 'page' };
  if (bend === 'notes' && nsm) { var n = require('./smooth_field').smoothMap(nsm, Wr, Hr); return { W: W, map: { mx: { data32F: n.mx }, my: { data32F: n.my } }, mapOwned: true, used: 'notes' }; }
  if (bend === 'staffs' && sf) { var f = require('./staff_field').staffMap(sf, sm, Wr, Hr); return { W: W, map: { mx: { data32F: f.mx }, my: { data32F: f.my } }, mapOwned: true, used: 'staffs' }; }
  if ((bend === 'smooth' || bend === 'staffs' || bend === 'notes') && sm) { var s = require('./smooth_field').smoothMap(sm, Wr, Hr); return { W: W, map: { mx: { data32F: s.mx }, my: { data32F: s.my } }, mapOwned: true, used: 'smooth' }; }
  return { W: W, map: map, used: map ? 'tiles' : 'page' };
}
/* 0.25.0 (owner, 12 Dec 2026: "include the movement of whichever mode was chosen"): the movement map of the way copy 2 is laid on copy 1 -
   the tiles' map as before, or the same kind of picture made from the bend that is used (smooth bending, staff lines first, notes and text
   first: how far each part was bent beyond the whole-page step); whole page only bends nothing beyond that step (an empty map). of: the way. */
function movementOf(b, mvTiles, tbox, Wr, Hr, boxPx) {
  if (b.used === 'tiles') { if (mvTiles) mvTiles.of = 'tiles'; return mvTiles; }
  var mv = require('./movement').movementMap({ map: b.map, tbox: tbox }, Wr, Hr, boxPx);
  mv.of = b.used; return mv;
}
// the tile area of a stored page (tbox, pipeline.js) when it was not stored (before 0.25.0): from the printed area as the pipeline makes it
function tboxOf(meta) {
  if (meta.tbox) return meta.tbox;
  var b = boxPxOf(meta); if (!b) return null;
  var w = meta.Wr, h = meta.Hr, m = Math.max(60, Math.floor(0.02 * Math.max(b[2] - b[0], b[3] - b[1]))), e = 60;
  return [Math.max(e, b[0] - m), Math.min(w - e, b[2] + m), Math.max(e, b[1] - m), Math.min(h - e, b[3] + m)];
}
function boxPxOf(meta) {
  var q = meta.quad, f = meta.box;
  if (q && q.length === 8) f = [Math.min(q[0], q[6]), Math.min(q[1], q[3]), Math.max(q[2], q[4]), Math.max(q[5], q[7])];
  return f ? [f[0] * meta.Wr, f[1] * meta.Hr, f[2] * meta.Wr, f[3] * meta.Hr] : null;
}
// the movement of one aligned page, packed for storing (V10, stored_movement.js): compressed bytes
async function packMovement(r, mv, extra) {
  var Sm = require('./stored_movement'), Wr = refState.ref.cols, Hr = refState.ref.rows;
  var s = r.map ? Sm.downsample(r.map.mx.data32F, r.map.my.data32F, Wr, Hr) : null;
  var meta = Object.assign({ W: Array.prototype.slice.call(r.W), Wr: Wr, Hr: Hr, refW0: refState.w0, refH0: refState.h0, mvw: mv.w, mvh: mv.h, max: mv.max, hint: mv.hint,
    box: refState.autoBoxF, quad: refState.quad || null, tbox: r.tbox ? Array.prototype.slice.call(r.tbox) : null,          // (tbox: 0.25.0, for the movement map of the other ways)
    unmatched_tiles: r.unmatched ? r.unmatched.tiles : null, unmatched_rough: r.unmatched ? r.unmatched.rough : null, sparse: !!r.sparse, ink_density: r.density,
    Wp: r.Wp ? Array.prototype.slice.call(r.Wp) : null, sm: r.smooth ? r.smooth.sm : null, marks: r.smooth ? r.smooth.marks : null,      // 0.20.0: whole page only, smooth bend, places moved on their own
    sf: r.staffs || null, sfv: 2,                                                                                                       // 0.22.0: the staff movement (sfv: it was looked for; 2: 0.24.0's)
    nsm: r.notes ? r.notes.sm : null, nmarks: r.notes ? r.notes.marks : null, nv: 2 }, extra || {});                                   // 0.23.0: the notes' smooth bend and their outlines (nv: looked for; 2: 0.24.0's)
  return (await Sm.compress(Sm.pack(meta, s, mv.pixels))).buffer;
}

var handlers = {
  init: async function () { var o = await loadOpenCv(); return { load_s: o.load_s }; },
  reference: async function (m) {
    var cv = (await loadOpenCv()).cv;
    var d = await setReference(cv, m.file, null, m.quad);
    return { w: d.w0, h: d.h0, decode_s: d.decode_s, box: refState.box, auto_box: refState.autoBoxF, quad: refState.quad || null, box_which: refState.boxInfo.which, box_why: refState.boxInfo.why, box_s: refState.times.box_s, ink_s: refState.times.ink_ref_s };
  },
  // background alignment (V8-V10): the copy onto the reference page (prepared again only when it is another page), only the movement comes back
  alignStore: async function (m) {
    var cv = (await loadOpenCv()).cv, Pl = require('./pipeline'), t0 = performance.now();
    if (!refState || !m.refKey || refState.key !== m.refKey) await setReference(cv, m.refFile, m.refKey, m.quad);
    var d = await decodeRed(cv, m.file), r = null;
    try {
      try { r = Pl.alignCopy(cv, refState, d.red, { measure: true, composeMap: true, keepRough: true, levels: m.tiles ? require('./tile_align').levelsFor(m.tiles.main, m.tiles.sub) : undefined }); } finally { d.red.delete(); }
      r.smooth = smoothOf(r);
      try { r.staffs = staffsOf(r); } catch (e) { r.staffs = null; }                    // (never a reason for the alignment to fail)
      try { r.notes = notesOf(cv, r); } catch (e) { r.notes = null; }
      r.rough.delete(); r.rough = null; r.aligned.delete(); r.aligned = null;
      var mv = require('./movement').movementMap(r, refState.ref.cols, refState.ref.rows, refState.box);
      var bin = await packMovement(r, mv, { w0: d.w0, h0: d.h0 });
      return { bin: bin, unmatched_tiles: r.unmatched.tiles, unmatched_rough: r.unmatched.rough, sparse: !!r.sparse, max: mv.max, hint: mv.hint, total_s: (performance.now() - t0) / 1000, transfer: [bin] };
    } finally { if (r && r.map) { r.map.mx.delete(); r.map.my.delete(); } if (r && r.rough) r.rough.delete(); if (r && r.aligned) r.aligned.delete(); }
  },
  // a stored movement applied to the copy: the same colour picture as alignColor, without aligning again
  warpStored: async function (m) {
    var cv = (await loadOpenCv()).cv, Sm = require('./stored_movement'), t0 = performance.now();
    var st = Sm.unpack(await Sm.decompress(new Uint8Array(m.bin))), meta = st.meta, map = null;
    var up = null;
    var wantTiles = !m.bend || m.bend === 'tiles' || ((m.bend === 'smooth' || m.bend === 'staffs' || m.bend === 'notes') && !meta.sm && !(m.bend === 'staffs' && meta.sf) && !(m.bend === 'notes' && meta.nsm));      // (the full map is needed only for the tiles)
    if (st.map && wantTiles) { up = Sm.upsample(st.map, meta.Wr, meta.Hr); map = { mx: { data32F: up.mx }, my: { data32F: up.my } }; }
    var bmp;
    try { bmp = await createImageBitmap(m.file); }
    catch (e) { throw new Error('The browser could not open the scan "' + (m.file.name || 'picture') + '" (' + (m.file.size / 1e6).toFixed(1) + ' MB).'); }
    var b = bendFor(m.bend, meta.W, meta.Wp, map, meta.sm, meta.Wr, meta.Hr, meta.sf, meta.nsm);
    var px = warpColour(cv, bmp, b, { cols: meta.Wr, rows: meta.Hr }, meta.refW0, meta.refH0);
    lastJob = { file: m.file, W: meta.W, Wr: meta.Wr, Hr: meta.Hr, w0: meta.refW0, h0: meta.refH0 };
    var res = { w: meta.refW0, h: meta.refH0, pixels: px.buffer, stored: true, colour_s: (performance.now() - t0) / 1000,
      unmatched_tiles: meta.unmatched_tiles, unmatched_rough: meta.unmatched_rough, sparse: meta.sparse, ink_density: meta.ink_density, margin_moved: 0, movement: null,
      box: meta.box || null, quad: meta.quad || null, bend: b.used, marks: (b.used === 'notes' ? meta.nmarks : meta.marks) || null, Wr: meta.Wr, Hr: meta.Hr,
      // 0.23.0: the notes' bend (0: could not be made; null: aligned before 0.24.0, whose staves and notes' bend are better: aligned again once
      // when one of the two music ways is chosen, compare-tab.js storedTooOld)
      notes: (meta.nv || 0) < 2 ? null : meta.nsm ? 1 : 0,
      staffs: (meta.sfv || 0) < 2 ? null : meta.sf ? meta.sf.staves.length : 0, staffNotes: meta.sf ? meta.sf.staves.map(function (s) { return s.notes; }) : null };   // 0.22.0: staves matched (0: none found), how much lower the notes stand on each
    res.transfer = [px.buffer];
    if (st.mv && b.used === 'tiles') {
      var mvpx = new Uint8ClampedArray(st.mv), mw = meta.mvw, Mv = require('./movement');
      // the arrows again from the stored map: only where the movement picture is coloured (moved by 2 px or more, inside the tile area)
      var arrows = up ? Mv.movementArrows(up.mx, up.my, meta.Wr, meta.Hr, function (x, y) { return mvpx[(Math.floor(y / 4) * mw + Math.floor(x / 4)) * 4 + 3] > 0; }) : [];
      res.movement = { w: mw, h: meta.mvh, pixels: mvpx.buffer, max: meta.max, hint: meta.hint, arrows: arrows, W: meta.Wr, H: meta.Hr, of: 'tiles' }; res.transfer.push(mvpx.buffer);
    } else if (b.used !== 'tiles') {                                                        // 0.25.0: the movement of the way that is used
      var mo = movementOf(b, null, tboxOf(meta), meta.Wr, meta.Hr, boxPxOf(meta) || [0, 0, meta.Wr, meta.Hr]);
      res.movement = { w: mo.w, h: mo.h, pixels: mo.pixels, max: mo.max, hint: mo.hint, arrows: mo.arrows, W: mo.W, H: mo.H, of: mo.of }; res.transfer.push(mo.pixels);
    }
    return res;
  },
  // a place of the reference page in the other copy (or, back = true, a place of the other copy on the reference page): positions only (js/findings.js)
  place: async function (m) {
    var Sm = require('./stored_movement'), st = Sm.unpack(await Sm.decompress(new Uint8Array(m.bin))), M = st.meta;
    var r = m.back ? Sm.placeBack(st, m.u, m.v) : Sm.placeIn(st, m.u, m.v, m.half);
    return Object.assign(r, { w: m.back ? M.refW0 : M.w0, h: m.back ? M.refH0 : M.h0, refW: M.refW0, refH: M.refH0, unmatched: M.sparse ? null : M.unmatched_tiles });
  },
  // "Mark differences" (differences.js): the ink of one copy laid on the reference page, as packed bits; without bin: of the reference copy itself
  ink: async function (m) {
    var cv = (await loadOpenCv()).cv, P = require('./printed_area'), D = require('./differences'), Sm = require('./stored_movement'), d = await decodeRed(cv, m.file), mov = null, mx = null, my = null, out = null;
    try {
      mov = P.inkMap(cv, d.red);
      if (!m.bin) { var b0 = D.pack(mov.data32F, mov.cols, mov.rows); return { W: mov.cols, H: mov.rows, bits: b0, weight: D.strokeWeight(b0, mov.cols, mov.rows) }; }
      var st = Sm.unpack(await Sm.decompress(new Uint8Array(m.bin))), M = st.meta, W = M.Wr, H = M.Hr, up = st.map ? Sm.upsample(st.map, W, H) : null, w = M.W, n = W * H;
      mx = new cv.Mat(H, W, cv.CV_32F); my = new cv.Mat(H, W, cv.CV_32F); out = new cv.Mat();
      for (var y = 0, i = 0, a = mx.data32F, b = my.data32F; y < H; y++) for (var x = 0; x < W; x++, i++) {
        var u = up ? up.mx[i] : x, v = up ? up.my[i] : y; if (u < -1e4) { a[i] = b[i] = -1e5; continue; }
        var q = w.length === 9 ? w[6] * u + w[7] * v + w[8] : 1; a[i] = (w[0] * u + w[1] * v + w[2]) / q; b[i] = (w[3] * u + w[4] * v + w[5]) / q;
      }
      cv.remap(mov, out, mx, my, cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(0, 0, 0, 0));
      var b1 = D.pack(out.data32F, W, H);
      return { W: W, H: H, bits: b1, weight: D.strokeWeight(b1, W, H), shift: D.shiftField(st.map, M.sm, W, H, require('./smooth_field').smoothAt), box: boxPxOf(M) || [0, 0, W, H] };
    } finally { d.red.delete(); [mov, mx, my, out].forEach(function (z) { if (z) z.delete(); }); }
  },
  // all copies of a page together: the places where they split into two groups (copies[0] = the reference copy)
  differences: async function (m) {
    var D = require('./differences');
    return { places: D.pagePlaces(m.copies, m.W, m.H, m.box, require('./smooth_field').inkWithoutLines(D.unpack(m.copies[0].bits, m.W, m.H), m.W, m.H)) };
  },
  // the outlines for the two copies on screen (a, b: their numbers), or for two copies alone (pair: their bits); as fractions of copy 1's scan
  // (bin: how copy 1 lies on the reference page; left out when copy 1 is the reference copy)
  outlines: async function (m) {
    var D = require('./differences'), l = m.pair ? D.pairOnly(m.pair[0], m.pair[1], m.W, m.H, m.box) : D.pairOutlines(m.places, m.a, m.b);
    var Sm = require('./stored_movement'), st = m.bin ? Sm.unpack(await Sm.decompress(new Uint8Array(m.bin))) : null;
    return { list: l.map(function (o) {
      var b = o.b, c = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(function (p) { var u = p[0] / m.W, v = p[1] / m.H, q = st ? Sm.placeIn(st, u, v) : { x: u, y: v }; return [q.x, q.y]; });
      var X = c.map(function (p) { return p[0]; }), Y = c.map(function (p) { return p[1]; });
      return [Math.min.apply(0, X), Math.min.apply(0, Y), Math.max.apply(0, X), Math.max.apply(0, Y), o.clear ? 1 : 0, o.score || 0, o.key == null ? null : [o.key, o.open], o.b];
    }) };
  },
  // one place of the page (box: px on the reference page): which copies look alike there (sortPlace); with groups: which copies do not fit theirs (checkPlace)
  sort: async function (m) {
    var D = require('./differences');
    return m.groups ? { odd: D.checkPlace(m.copies, m.W, m.H, m.box, m.groups) } : D.sortPlace(m.copies, m.W, m.H, m.box, null, false, m.quick);
  },
  // one place in several copies laid on top of each other, and how far the type in the frame stands from the others (stack.js)
  stack: async function (m) { return require('./stack').onTop(m.pieces, m.w, m.h, m.place, m.frame || null, m.ink || null); },
  align: async function (m) {
    var cv = (await loadOpenCv()).cv, Pl = require('./pipeline');
    if (!refState) throw new Error('no reference copy has been set');
    var d = await decodeRed(cv, m.file);
    var r; try { r = Pl.alignCopy(cv, refState, d.red, { measure: !!m.measure }); } finally { d.red.delete(); }
    r.aligned.delete();
    var t = r.times;
    return { w: d.w0, h: d.h0, decode_s: d.decode_s, ink_s: t.ink_s, rough_s: t.rough_s, tiles_s: t.tiles_s + t.warp_s,
      total_s: d.decode_s + t.total_s, unmatched_rough: r.unmatched && r.unmatched.rough, unmatched_tiles: r.unmatched && r.unmatched.tiles,
      scale: r.scale, ecc: r.ecc, sparse: r.sparse, ink_density: r.density };
  },
  // Compare tab (V16): the copy of the last alignColor job again, bent by the rough (whole-page) step only - "what the fine alignment changed"
  roughColor: async function () {
    var cv = (await loadOpenCv()).cv;
    if (!lastJob) throw new Error('nothing has been aligned yet');
    var d = await decodeRed(cv, lastJob.file, true);
    d.red.delete();
    var px = warpColour(cv, d.bmp, { W: lastJob.W, map: null }, { cols: lastJob.Wr, rows: lastJob.Hr }, lastJob.w0, lastJob.h0);
    return { w: lastJob.w0, h: lastJob.h0, pixels: px.buffer, transfer: [px.buffer] };
  },
  // Compare tab: the other copy bent onto the reference, in colour, as big as the reference scan (RGBA, sent back without copying)
  alignColor: async function (m) {
    var cv = (await loadOpenCv()).cv, Pl = require('./pipeline');
    if (!refState) throw new Error('no reference copy has been set');
    var d = await decodeRed(cv, m.file, true), r = null;
    try {
      try { r = Pl.alignCopy(cv, refState, d.red, { measure: true, composeMap: true, keepRough: true, levels: m.tiles ? require('./tile_align').levelsFor(m.tiles.main, m.tiles.sub) : undefined }); } finally { d.red.delete(); }
      r.smooth = smoothOf(r);
      try { r.staffs = staffsOf(r); } catch (e) { r.staffs = null; }                    // (never a reason for the alignment to fail)
      try { r.notes = notesOf(cv, r); } catch (e) { r.notes = null; }
      r.rough.delete(); r.rough = null; r.aligned.delete(); r.aligned = null;
      var t0 = performance.now(), b = bendFor(m.bend, r.W, r.Wp, r.map, r.smooth && r.smooth.sm, refState.ref.cols, refState.ref.rows, r.staffs, r.notes && r.notes.sm);
      var px = warpColour(cv, d.bmp, b, refState.ref, refState.w0, refState.h0); d.bmp = null;
      var t = r.times, mv = require('./movement').movementMap(r, refState.ref.cols, refState.ref.rows, refState.box);
      lastJob = { file: m.file, W: Array.prototype.slice.call(r.W), Wr: refState.ref.cols, Hr: refState.ref.rows, w0: refState.w0, h0: refState.h0 };   // for the rough view (roughColor)
      var bin = m.store ? await packMovement(r, mv, { w0: d.w0, h0: d.h0 }) : null;          // (kept by the page when this pair is one with the reference, V10)
      var mvS = movementOf(b, mv, r.tbox, refState.ref.cols, refState.ref.rows, refState.box);   // 0.25.0: the movement of the way that is used
      var res = { w: refState.w0, h: refState.h0, pixels: px.buffer, decode_s: d.decode_s, rough_s: t.rough_s, tiles_s: t.tiles_s + t.warp_s, colour_s: (performance.now() - t0) / 1000,
        unmatched_rough: r.unmatched.rough, unmatched_tiles: r.unmatched.tiles, sparse: r.sparse, ink_density: r.density, margin_moved: r.margin ? r.margin.moved.length : 0,
        box: refState.autoBoxF, quad: refState.quad || null, bend: b.used, marks: b.used === 'notes' ? r.notes.marks : (r.smooth ? r.smooth.marks : null), Wr: refState.ref.cols, Hr: refState.ref.rows, notes: r.notes ? 1 : 0, staffs: r.staffs ? r.staffs.staves.length : 0, staffNotes: r.staffs ? r.staffs.staves.map(function (s) { return s.notes; }) : null,
        movement: { w: mvS.w, h: mvS.h, pixels: mvS.pixels, max: mvS.max, hint: mvS.hint, arrows: mvS.arrows, W: mvS.W, H: mvS.H, of: mvS.of } };
      res.transfer = [px.buffer, mvS.pixels];
      if (bin) { res.bin = bin; res.transfer.push(bin); }
      return res;
    } finally {
      if (d.bmp) d.bmp.close();
      if (r && r.map) { r.map.mx.delete(); r.map.my.delete(); }
      if (r && r.rough) r.rough.delete();
      if (r && r.aligned) r.aligned.delete();
    }
  }
};

self.onmessage = function (ev) {
  var m = ev.data;
  handlers[m.cmd](m).then(function (res) { var tr = (res && res.transfer) || []; if (res) delete res.transfer; self.postMessage({ id: m.id, ok: true, result: res }, tr); },
    function (e) { self.postMessage({ id: m.id, ok: false, error: (typeof e === 'number' && self.cv && self.cv.exceptionFromPtr) ? self.cv.exceptionFromPtr(e).msg : ((e && e.message) || String(e)) }); });
};
