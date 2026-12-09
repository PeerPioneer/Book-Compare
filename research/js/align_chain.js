'use strict';
/* The whole alignment chain for one pair of scans (printed area -> ink maps -> rough -> tiles), shared by the run and check scripts. */
const fs = require('fs'), jpeg = require('jpeg-js');
const { redScaled } = require('./printed_area');
const { prepareReference, alignCopy, unmatchedShare } = require('./pipeline');

async function loadCv() {
  let cv = require('@techstark/opencv-js');
  if (cv instanceof Promise) cv = await cv;
  else if (typeof cv.then === 'function') cv = await new Promise(r => cv.then(x => { delete x.then; r(x); }));
  else if (!cv.Mat) await new Promise(r => { cv.onRuntimeInitialized = r; });
  return cv;
}

function loadRed(cv, p) {
  const i = jpeg.decode(fs.readFileSync(p), { useTArray: true, maxMemoryUsageInMB: 2048 });
  return redScaled(cv, i.data, i.width, i.height);
}

/* ref and other: paths to scans. Returns {ref, rough, aligned (ink maps), box, tbox, W, stats, times} */
function alignPair(cv, refPath, movPath, refCache, opts = {}) {
  const T = () => Date.now(), tm = {}; let t = T();
  const cache = refCache || {};
  if (!cache.state) {
    const rr = loadRed(cv, refPath); tm.decode_ref_s = (T() - t) / 1000;
    cache.state = prepareReference(cv, rr); rr.delete(); Object.assign(tm, cache.state.times);
  }
  t = T();
  const rm = loadRed(cv, movPath); tm.decode_s = (T() - t) / 1000;
  const bendEnv = typeof process !== 'undefined' && process.env && process.env.BC_BEND;              // research (0.22.0): 'smooth' or 'staffs' instead of the tiles
  const r = alignCopy(cv, cache.state, rm, { keepRough: true, trackField: opts.trackField, composeMap: !!bendEnv }); rm.delete(); Object.assign(tm, r.times);
  if (bendEnv && r.map && !r.sparse) { r.bend = rebend(cv, cache.state, r, bendEnv); }
  if (r.map) { r.map.mx.delete(); r.map.my.delete(); r.map = null; }
  return { field: r.field, ref: cache.state.ref, rough: r.rough, aligned: r.aligned, box: cache.state.box, tbox: r.tbox, W: r.W, stats: r.stats, times: tm, cache, sparse: r.sparse, density: r.density, margin: r.margin, bend: r.bend || 'tiles', staffs: r.staffs || null };
}

/* research (0.22.0, BC_BEND): the copy bent by the smooth bend, the staff movement (staffs) or the notes' bend (notes, 0.23.0) instead of the tiles,
   as the Compare tab does (worker_main.js bendFor); replaces r.aligned. Returns what was used ('smooth', 'staffs', 'notes' or 'tiles' when none
   could be made). */
function rebend(cv, st, r, bend) {
  const Sf = require('./smooth_field'), St = require('./staff_field');
  const W = st.ref.cols, H = st.ref.rows, ref = Float32Array.from(st.ref.data32F), rough = Float32Array.from(r.rough.data32F);
  const mx = Float32Array.from(r.map.mx.data32F), my = Float32Array.from(r.map.my.data32F), tb = r.tbox;
  if (!st.noLines) st.noLines = Sf.inkWithoutLines(ref, W, H);
  const sm = Sf.fitSmooth(mx, my, W, H, st.noLines, [tb[0], tb[2], tb[1], tb[3]]);
  let map = null, used = 'tiles';
  if (bend === 'staffs') {
    if (!st.staves) { st.lines = St.lineMask(ref, W, H); st.staves = St.findStaves(ref, W, H, st.box, { L: st.lines }); }
    const al = Float32Array.from(r.aligned.data32F), La = St.lineMask(al, W, H), sa = St.findStaves(al, W, H, st.box, { L: La }), sc = St.findStaves(rough, W, H, st.box);
    const sf = St.fitStaffField(st.staves, sa, mx, my, st.noLines, W, H, { Lr: st.lines, La, raw: sc, sm, bent: al });
    if (sf) { map = St.staffMap(sf, sm, W, H); used = 'staffs'; r.staffs = sf; }
  }
  if (bend === 'notes') {                                                      // 0.23.0: the notes and the text, measured without the staff lines
    let sfN = null;                                                              // (0.24.0: the staff movement for the empty stretches)
    if (!st.staves) { st.lines = St.lineMask(ref, W, H); st.staves = St.findStaves(ref, W, H, st.box, { L: st.lines }); }
    if (st.staves.staves.length) { const al = Float32Array.from(r.aligned.data32F), La = St.lineMask(al, W, H); sfN = St.fitStaffField(st.staves, St.findStaves(al, W, H, st.box, { L: La }), mx, my, st.noLines, W, H, { Lr: st.lines, La, raw: St.findStaves(rough, W, H, st.box), sm, bent: al }); }
    const n = require('./notes_field').notesPhase(cv, st.ref, r.aligned, r.map, r.tbox, st.noLines, st.box, { staffs: sfN, staffMap: sfN ? St.staffMap(sfN, sm, W, H) : null });
    if (n) { map = Sf.smoothMap(n.sm, W, H); used = 'notes'; r.notesMarks = n.marks; }
  }
  if (!map && sm) { map = Sf.smoothMap(sm, W, H); used = 'smooth'; }
  if (!map) return used;
  const a = cv.matFromArray(H, W, cv.CV_32F, map.mx), b = cv.matFromArray(H, W, cv.CV_32F, map.my), o = new cv.Mat();
  cv.remap(r.rough, o, a, b, cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(0)); a.delete(); b.delete();
  r.aligned.delete(); r.aligned = o;
  return used;
}

function overlayJpeg(cv, ref, aligned, path, scale = 0.3, crop = null) {
  const w = ref.cols, h = ref.rows, r = ref.data32F, g = aligned.data32F, rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { const a = Math.min(1, Math.max(0, r[i])), b = Math.min(1, Math.max(0, g[i])); rgba[4 * i] = 255 - 255 * b; rgba[4 * i + 1] = 255 - 255 * Math.max(a, b); rgba[4 * i + 2] = 255 - 255 * a; rgba[4 * i + 3] = 255; }
  let big = new cv.Mat(h, w, cv.CV_8UC4); big.data.set(rgba); const sm = new cv.Mat();
  if (crop) { const c = big.roi(new cv.Rect(crop[0], crop[1], crop[2] - crop[0], crop[3] - crop[1])); big = c.clone(); c.delete(); }
  cv.resize(big, sm, new cv.Size(Math.round(big.cols * scale), Math.round(big.rows * scale)), 0, 0, cv.INTER_AREA);
  fs.writeFileSync(path, jpeg.encode({ data: Buffer.from(sm.data), width: sm.cols, height: sm.rows }, 88).data);
  big.delete(); sm.delete();
}

module.exports = { loadCv, loadRed, alignPair, unmatchedShare, overlayJpeg };
