'use strict';
/* 0.22.0 "Staffs first" (PLAN.md N49 and 11.1n, owner's choice (a) of 1 Dec 2026). Music printed in two impressions (staff lines in one, notes and text in the
   other) sits differently on the staves from copy to copy. The tile alignment bends copy 2 in pieces of about 5 mm and lays every note onto its
   partner, so the staff lines have to give way and turn wavy (Melopoiae pp. 4, 6, 13), and a note that stands higher or lower on the staff in one
   copy is simply moved back into place. Here the staves lead:
   1. findStaves: the staff lines of a picture (long thin horizontal lines, 5 to a staff, about equally spaced, slightly curved), measured in strips
      of SW px across the page: for every staff and strip the height of each of its five lines (to a tenth of a pixel).
   2. Vertical movement from the staves only (fitStaffField): the other copy's lines are measured where the tiles laid them and taken back through
      the tile map; for every staff of the reference the difference of its five lines in each strip, and through these a gentle curve along the
      staff (a spline with knots SPX px apart, with a penalty on bending; strips that jump or disagree with the rest are left out or get less and
      less weight). The whole staff moves and bends as one: its five lines stay straight, and a difference of the line spacing is taken along (g:
      change per line step, again a gentle curve along the staff).
   3. Horizontal movement from the notes and the text on and around each staff (the movement the tiles found, without the staff lines: the median of
      each strip), and from the beginning and end of the staff lines, again as a gentle curve along the staff.
   4. Between two staves both movements go over in a straight line from the one to the other; above the first and below the last staff they go
      over into the smooth bend of the page (smooth_field.js) within FADE px. A note is never moved on its own: one that stands differently on the
      staff in the other copy shows as a coloured fringe.
   All in working pixels (height 3000 px). */
const { openRect } = require('./rectmorph');
const LINE = 61, SW = 48, FILL = 0.45, THICK = 10, TUKEY = 4.0, ITERS = 5, FADE = 150, MINSTRIPS = 4, MAXG = 2.0, JUMP = 0.12, SURE = 0.4, WEAK = 0.05;
/* 0.24.0: measuring a line where it is expected (measureLine): ink at least MINK, the dark run no taller than THINRUN px, in at least MINCOL of the
   columns of a strip; a staff is followed on into strips where only some of its lines show (EXTEND_MISS strips without any end it) */
const MINK = 0.2, THINRUN = 9, MINCOL = 0.2, EXTEND_MISS = 3;
/* the stiffness of the curves along a staff: knots every SPX px, bending penalty LAM (per strip of SW px); the horizontal movement is stiffer
   (SPX_X, LAM_X: notes stand irregularly, so a strip's median is less sure than a line's height) */
const P = { SPX: 100, LAM: 0.05, SPX_X: 200, LAM_X: 0.3, GSPX: 1, GLAM: 1 };

/* centres of the line rows in one strip [xa, xb) of the line mask L (Uint8Array, W x H) between y0 and y1: [y, ...] (subpixel). With the ink map
   (ink, 0-1) the centre is taken from the ink of the line's rows and of the row above and below, in the columns where nothing else touches the
   line (two rows above and below it are paper): a note sitting on the line does not pull it. */
function stripLines(L, W, xa, xb, y0, y1, ink) {
  const need = FILL * (xb - xa), out = [];
  let run = null;
  for (let y = y0; y <= y1; y++) {
    let n = 0;
    if (y < y1) { const o = y * W; for (let x = xa; x < xb; x++) n += L[o + x]; }
    if (n >= need) { if (!run) run = { a: y, s: 0, sy: 0 }; run.s += n; run.sy += n * y; }
    else if (run) {
      const b = y - 1;
      if (b - run.a < THICK) {
        let c = run.sy / run.s;
        if (ink && run.a >= 2 && (b + 2) * W + xb <= ink.length) {
          let sw = 0, swy = 0, cols = 0;
          for (let x = xa; x < xb; x++) {
            if (ink[(run.a - 2) * W + x] > 0.5 || ink[(b + 2) * W + x] > 0.5 || !L[((run.a + b) >> 1) * W + x]) continue;
            cols++; for (let yy = run.a - 1; yy <= b + 1; yy++) { const v = ink[yy * W + x]; sw += v; swy += v * yy; }
          }
          if (cols >= 0.25 * (xb - xa) && sw > 0) c = swy / sw;
        }
        out.push(c);
      }
      run = null;
    }
  }
  return out;
}

/* 0.24.0: one staff line measured where it is expected, also when it is thin, faint or broken (owner, 9 Dec 2026, Melopoiae p. 17: the staff
   lines of B-Br and A-Z at the right ends were not found, so those parts of the staves were laid by the notes). In each column of the strip
   [xa, xb) the darkest place within win px of yc, if it is ink (MINK) and thin (the dark run around it no taller than THINRUN px: not a note head
   or a stem); its centre from the ink of the run. Returns the median of the columns' centres, or null when fewer than MINCOL of them have one. */
function measureLine(ink, W, H, xa, xb, yc, win) {
  const c = [], ya = Math.max(1, Math.round(yc - win)), yb = Math.min(H - 2, Math.round(yc + win));
  if (yb <= ya) return null;
  for (let x = Math.max(0, xa); x < Math.min(W, xb); x++) {
    let best = -1, by = -1;
    for (let y = ya; y <= yb; y++) { const v = ink[y * W + x]; if (v > best) { best = v; by = y; } }
    if (best < MINK) continue;
    const half = 0.5 * best; let t = by, b = by;
    while (t > 0 && ink[(t - 1) * W + x] > half && by - t <= THINRUN) t--;
    while (b < H - 1 && ink[(b + 1) * W + x] > half && b - by <= THINRUN) b++;
    if (b - t + 1 > THINRUN) continue;
    let sw = 0, swy = 0; for (let y = t; y <= b; y++) { const v = ink[y * W + x]; sw += v; swy += v * y; }
    c.push(swy / sw);
  }
  if (c.length < MINCOL * (xb - xa)) return null;
  c.sort((p, q) => p - q);
  return c[c.length >> 1];
}

/* 0.24.0: a staff followed on from its five-line strips into the strips where only some of its lines show (faint or broken lines, many notes):
   the five lines expected from the nearest found strips (a straight line through up to six of them for each line), measured there
   (measureLine); at least three found that agree (within 1.5 px of one shift) -> the strip belongs to the staff (lines not found: expected +
   shift). Gaps inside the staff are filled the same way; outwards it goes on until EXTEND_MISS strips in a row give nothing. */
function extendStaff(s, ink, W, H, x0, sw, ns, sp) {
  const known = new Map(); s.ys.forEach((f, j) => { if (f) known.set(s.i0 + j, f); });
  const predict = (i) => {
    const near = [...known.keys()].sort((a, b) => Math.abs(a - i) - Math.abs(b - i)).slice(0, 6);
    if (!near.length) return null;
    const out = [];
    for (let k = 0; k < 5; k++) {
      let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (const q of near) { const y = known.get(q)[k]; n++; sx += q; sy += y; sxx += q * q; sxy += q * y; }
      const d = n * sxx - sx * sx, b = Math.abs(d) > 1e-9 ? (n * sxy - sx * sy) / d : 0, a = (sy - b * sx) / n;
      out.push(a + b * i);
    }
    return out;
  };
  const tryStrip = (i) => {
    const pr = predict(i); if (!pr) return null;
    const xa = x0 + i * sw, xb = xa + sw, d = [];
    for (let k = 0; k < 5; k++) { const y = measureLine(ink, W, H, xa, xb, pr[k], 0.3 * sp); d.push(y == null ? null : y - pr[k]); }
    const ks = [0, 1, 2, 3, 4].filter(k => d[k] != null);
    if (ks.length < 3) return null;
    const m = ks.map(k => d[k]).sort((p, q) => p - q)[ks.length >> 1], ok = ks.filter(k => Math.abs(d[k] - m) <= 1.5);
    if (ok.length < 3) return null;
    return pr.map((y, k) => ok.indexOf(k) >= 0 ? y + d[k] : y + m);
  };
  for (let i = s.i0 + 1; i < s.i1; i++) if (!known.has(i)) { const f = tryStrip(i); if (f) known.set(i, f); }     // gaps inside
  for (const dir of [1, -1]) {                                                                                       // outwards
    let i = dir > 0 ? s.i1 + 1 : s.i0 - 1, miss = 0;
    while (i >= 0 && i < ns && miss < EXTEND_MISS) {
      const f = tryStrip(i);
      if (f) { known.set(i, f); miss = 0; } else miss++;
      i += dir;
    }
  }
  const keys = [...known.keys()], i0 = Math.min(...keys), i1 = Math.max(...keys), ys = [];
  for (let i = i0; i <= i1; i++) ys.push(known.get(i) || null);
  return { i0, i1, ys };
}

/* chains of five lines with about equal spacing in one strip: [[y0..y4], ...] (sp: the spacing to expect, or 0 = any from 8 to 90 px) */
function fives(ys, sp) {
  const out = [];
  for (let i = 0; i + 4 < ys.length; i++) {
    const gaps = []; for (let k = 0; k < 4; k++) gaps.push(ys[i + k + 1] - ys[i + k]);
    const m = gaps.slice().sort((a, b) => a - b)[2];
    if (m < 8 || m > 90 || (sp && Math.abs(m - sp) > 0.2 * sp)) continue;
    if (gaps.every(g => Math.abs(g - m) <= 0.2 * m)) { out.push(ys.slice(i, i + 5)); i += 4; }
  }
  return out;
}

/* the staves of a picture. ink: Float32Array (0-1) or Uint8Array (0/1), W x H (o.L: its line mask, if made already). box = [x0, y0, x1, y1] (the printed area).
   Returns { sp (line spacing), sw (strip width), x0 (left edge of strip 0), staves: [{ i0, i1 (first and last strip), ys: [[y0..y4] or null per strip] }],
   lines: [[y, ...] per strip] (every line found in a strip, staff or not) } */
function findStaves(ink, W, H, box, o = {}) {
  const L = o.L || lineMask(ink, W, H, o.thr);
  const sw = o.sw || SW, pad = Math.round(0.03 * W);
  const x0 = Math.max(0, Math.round(box[0]) - pad), x1 = Math.min(W, Math.round(box[2]) + pad), y0 = Math.max(0, Math.round(box[1]) - 40), y1 = Math.min(H, Math.round(box[3]) + 40);
  const ns = Math.floor((x1 - x0) / sw);
  const lines = []; for (let i = 0; i < ns; i++) lines.push(stripLines(L, W, x0 + i * sw, x0 + (i + 1) * sw, y0, y1, ink));
  // the line spacing of the page: the median gap of all five-line chains found with any spacing
  const gaps = []; for (const ys of lines) for (const f of fives(ys, 0)) gaps.push((f[4] - f[0]) / 4);
  if (gaps.length < MINSTRIPS) return { sp: 0, sw, x0, staves: [], lines };
  gaps.sort((a, b) => a - b);
  const sp = gaps[gaps.length >> 1];
  // follow each staff from strip to strip (its top line may drift a little: a curved page)
  const tracks = [];
  for (let i = 0; i < ns; i++) for (const f of fives(lines[i], sp)) {
    let best = null;
    for (const t of tracks) {
      if (i - t.last > 4 || t.last === i) continue;
      const d = Math.abs(f[0] - t.ys[t.last][0]);
      if (d < 1.2 * sp && (!best || d < best.d)) best = { t, d };
    }
    const t = best ? best.t : (tracks.push({ i0: i, last: i, ys: {} }), tracks[tracks.length - 1]);
    t.ys[i] = f; t.last = i;
  }
  let staves = tracks.filter(t => Object.keys(t.ys).length >= MINSTRIPS).map(t => {
    const ys = []; for (let i = t.i0; i <= t.last; i++) ys.push(t.ys[i] || null);
    return { i0: t.i0, i1: t.last, ys };
  });
  // two pieces of the same staff (a gap of more than 4 strips: a woodcut initial, a long note) are joined; of two staves that overlap, the longer stays
  staves.sort((a, b) => mid(a) - mid(b));
  const out = [];
  for (const s of staves) {
    const p = out[out.length - 1];
    if (p && Math.abs(mid(p) - mid(s)) < 2 * sp) {
      if (s.i0 > p.i1 || p.i0 > s.i1) { const [a, c] = s.i0 > p.i1 ? [p, s] : [s, p]; const ys = a.ys.concat(new Array(c.i0 - a.i1 - 1).fill(null), c.ys); out[out.length - 1] = { i0: a.i0, i1: c.i1, ys }; }
      else if (count(s) > count(p)) out[out.length - 1] = s;
    } else out.push(s);
  }
  const ext = o.extend === false ? out : out.map(s => extendStaff(s, ink, W, H, x0, sw, ns, sp));    // (0.24.0)
  return { sp, sw, x0, staves: ext, lines };
}
function count(s) { return s.ys.filter(Boolean).length; }
function mid(s) { let n = 0, v = 0; for (const f of s.ys) if (f) { n++; v += (f[0] + f[4]) / 2; } return v / Math.max(1, n); }

/* ---- a gentle curve along x: cubic B-spline with knots sp px apart, penalty on bending, robust (Tukey) ---- */
function basis(t) { const t2 = t * t, t3 = t2 * t; return [(1 - t) * (1 - t) * (1 - t) / 6, (3 * t3 - 6 * t2 + 4) / 6, (-3 * t3 + 3 * t2 + 3 * t + 1) / 6, t3 / 6]; }
/* xs, vs, ws: samples (weights 0..). xa, xb: the range the curve is fitted over (outside it the end value is kept). Returns { a, b, k, sp, c: [...] } or null */
function curve(xs, vs, ws, xa, xb, o = {}) {
  const sp = o.sp || P.SPX, lam = o.lam != null ? o.lam : P.LAM;
  if (xs.length < 2) return null;
  const nseg = Math.max(1, Math.ceil((xb - xa) / sp)), k = (xb - xa) / nseg, n = nseg + 3;
  const N = xs.length, w = Float64Array.from(ws);
  let c = null;
  for (let it = 0; it < ITERS; it++) {
    const M = new Float64Array(n * n), r = new Float64Array(n);
    for (let j = 1; j < n - 1; j++) { const v = [j - 1, j, j + 1], d = [1, -2, 1]; for (let a = 0; a < 3; a++) for (let q = 0; q < 3; q++) M[v[a] * n + v[q]] += lam * d[a] * d[q]; }
    for (let j = 0; j < n; j++) M[j * n + j] += 1e-6;
    for (let s = 0; s < N; s++) {
      if (!w[s]) continue;
      const g = Math.min(nseg - 1e-9, Math.max(0, (xs[s] - xa) / k)), i = Math.floor(g), B = basis(g - i);
      for (let a = 0; a < 4; a++) { r[i + a] += w[s] * B[a] * vs[s]; for (let q = 0; q < 4; q++) M[(i + a) * n + i + q] += w[s] * B[a] * B[q]; }
    }
    c = solve(M, r, n);
    if (o.robust === false) break;
    const e = []; for (let s = 0; s < N; s++) if (ws[s]) e.push(Math.abs(vs[s] - at({ a: xa, b: xb, k, c }, xs[s])));
    e.sort((p, q) => p - q);
    const sig = Math.max(o.minSig || 0.25, 1.4826 * e[e.length >> 1]);
    for (let s = 0; s < N; s++) { const u = Math.abs(vs[s] - at({ a: xa, b: xb, k, c }, xs[s])) / (TUKEY * sig); w[s] = u < 1 ? ws[s] * (1 - u * u) * (1 - u * u) : 0; }
  }
  return { a: Math.round(xa * 10) / 10, b: Math.round(xb * 10) / 10, k: Math.round(k * 1e4) / 1e4, c: Array.from(c, v => Math.round(v * 1000) / 1000) };
}
function at(f, x) {
  const nseg = f.c.length - 3, g = Math.min(nseg - 1e-9, Math.max(0, (x - f.a) / f.k)), i = Math.floor(g), B = basis(g - i);
  return B[0] * f.c[i] + B[1] * f.c[i + 1] + B[2] * f.c[i + 2] + B[3] * f.c[i + 3];
}
function solve(M, r, n) {            // Cholesky (M symmetric positive definite, small)
  for (let j = 0; j < n; j++) {
    let s = M[j * n + j]; for (let q = 0; q < j; q++) s -= M[j * n + q] * M[j * n + q];
    const d = Math.sqrt(Math.max(s, 1e-12)); M[j * n + j] = d;
    for (let i = j + 1; i < n; i++) { let v = M[i * n + j]; for (let q = 0; q < j; q++) v -= M[i * n + q] * M[j * n + q]; M[i * n + j] = v / d; }
  }
  const y = new Float64Array(n), x = new Float64Array(n);
  for (let i = 0; i < n; i++) { let v = r[i]; for (let q = 0; q < i; q++) v -= M[i * n + q] * y[q]; y[i] = v / M[i * n + i]; }
  for (let i = n - 1; i >= 0; i--) { let v = y[i]; for (let q = i + 1; q < n; q++) v -= M[q * n + i] * x[q]; x[i] = v / M[i * n + i]; }
  return x;
}

/* where the lines of a staff begin and end (x), from the line mask: the first and last column, coming from outside, at which at least three of the
   five lines carry ink for 16 px on end. ys: the staff ({ i0, ys }) in its picture, st: findStaves(...). Returns [xBegin, xEnd] (either may be null) */
function staffEnds(L, W, H, st, s) {
  const lineAt = (k, x) => {                                   // the height of line k at column x (from the nearest strips that have it)
    const g = (x - st.x0) / st.sw - 0.5; let best = null;
    for (let i = 0; i < s.ys.length; i++) if (s.ys[i]) { const d = Math.abs(s.i0 + i - g); if (!best || d < best.d) best = { d, y: s.ys[i][k] }; }
    return best ? best.y : null;
  };
  const on = (x) => { let n = 0; for (let k = 0; k < 5; k++) { const y = Math.round(lineAt(k, x)); if (y == null) continue; for (let d = -2; d <= 2; d++) if (y + d >= 0 && y + d < H && L[(y + d) * W + x]) { n++; break; } } return n >= 3; };
  const xa = Math.max(0, st.x0 + s.i0 * st.sw - 6 * st.sw), xb = Math.min(W - 1, st.x0 + (s.i1 + 1) * st.sw + 6 * st.sw);
  let begin = null, end = null, run = 0;
  for (let x = xa; x <= xb; x++) { if (on(x)) { run++; if (run >= 16) { begin = x - 15; break; } } else run = 0; }
  run = 0;
  for (let x = xb; x >= xa; x--) { if (on(x)) { run++; if (run >= 16) { end = x + 15; break; } } else run = 0; }
  return [begin, end];
}

/* the value of a map (Float32Array W x H) at a place between pixels (bilinear); null outside the scan */
function sample(m, W, H, x, y) {
  const x0 = Math.max(0, Math.min(W - 2, Math.floor(x))), y0 = Math.max(0, Math.min(H - 2, Math.floor(y))), u = x - x0, v = y - y0, p = y0 * W + x0;
  const a = m[p], b = m[p + 1], c = m[p + W], d = m[p + W + 1];
  if (!(a > -1e4 && b > -1e4 && c > -1e4 && d > -1e4)) return null;
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

/* the staff movement. ref: findStaves(...) of the reference; cpy: findStaves(...) of the copy bent by the tiles (the tile map mx, my: Float32Array
   W x H, for every place of the reference the place in the roughly aligned copy). The copy's lines are measured where the tiles have laid them (there
   they run almost straight and close to the reference's, even where the paper curls, so they are found reliably) and taken back through the tile map
   to where they lie in the roughly aligned copy; the staff movement is fitted to that. o.raw: findStaves(...) of the roughly aligned copy (where a
   staff is found there as five lines, the strips that agree with it are trusted first). mask: the reference's ink without staff lines
   (smooth_field inkWithoutLines); o.Lr, o.La: the line masks of the reference and of the bent copy (for the ends of the staff lines; may be left out).
   Returns { sp, fade, staves: [{ top, bot (curves of the reference's top and bottom line), dy, dx, g (curves), n (strips matched), ends (staff-line
   ends: horizontal movement), notes (how much lower the notes stand on the staff in the copy, px; median) }] } or null (no staves).
   o.sm: the smooth bend (smooth_field.js): a strip whose staff stands far from it is not trusted, and where a staff gives nothing it leads.
   o.nsm: the smooth bend of the notes and the text (notes_field.js), for how far the notes stand lower or higher on the staves. */
function fitStaffField(ref, cpy, mx, my, mask, W, H, o = {}) {
  if (!ref.staves.length || !cpy.lines || ref.sw !== cpy.sw || ref.x0 !== cpy.x0) return null;
  const sw = ref.sw, x0 = ref.x0, sp = ref.sp, xc = i => x0 + (i + 0.5) * sw, win = 0.4 * sp, med = v => { v.sort((p, q) => p - q); return v[v.length >> 1]; };
  const raw = o.raw && o.raw.sw === sw && o.raw.x0 === x0 ? o.raw : null;
  const gapTo = s0 => { let g = 1e9; for (const t of ref.staves) if (t !== s0) g = Math.min(g, Math.abs(mid(t) - mid(s0))); return g; };
  const staves = [];
  for (const r of ref.staves) {
    const n = r.i1 - r.i0 + 1, per = [];                       // per strip: the five differences (raw frame) or null
    for (let i = r.i0; i <= r.i1; i++) {
      const a = r.ys[i - r.i0], cl = cpy.lines[i] || [], x = xc(i);
      if (!a) { per.push(null); continue; }
      per.push([0, 1, 2, 3, 4].map(k => {
        let best = null; for (const y of cl) { const e = Math.abs(y - a[k]); if (e < win && (!best || e < best.e)) best = { e, y }; }
        if (!best && o.bent) { const y = measureLine(o.bent, W, H, x0 + i * sw, x0 + (i + 1) * sw, a[k], win); if (y != null) best = { y }; }   // (0.24.0: thin, faint or broken lines)
        if (!best) return null;
        const Y = sample(my, W, H, x, best.y);                  // the copy's line, taken back to the roughly aligned copy
        return Y == null ? null : Y - a[k];
      }));
    }
    // the roughly aligned copy's five-line staff that belongs to this one (the nearest, less than half the distance to the next staff away): the
    // strips where both agree are the surest start for the check below
    const chainB = new Array(n).fill(null);
    if (raw) {
      let best = null;
      for (const c of raw.staves) {
        const d = [];
        for (let i = Math.max(r.i0, c.i0); i <= Math.min(r.i1, c.i1); i++) { const a = r.ys[i - r.i0], b = c.ys[i - c.i0]; if (a && b) d.push((b[0] + b[4] - a[0] - a[4]) / 2); }
        if (d.length < MINSTRIPS) continue;
        const m = med(d);
        if (Math.abs(m) < Math.min(0.45 * gapTo(r), 3 * sp) && (!best || Math.abs(m) < Math.abs(best.m))) best = { c, m };
      }
      if (best) {
        const c = best.c;
        for (let i = Math.max(r.i0, c.i0); i <= Math.min(r.i1, c.i1); i++) { const a = r.ys[i - r.i0], b = c.ys[i - c.i0]; if (a && b) chainB[i - r.i0] = (b[0] + b[4] - a[0] - a[4]) / 2; }
      }
    }
    const xs = [], top = [], bot = [], dys = [], gs = [], ws = [], cb = [];
    for (let i = r.i0; i <= r.i1; i++) {
      const j = i - r.i0, a = r.ys[j]; if (!a) continue;
      xs.push(xc(i)); top.push(a[0]); bot.push(a[4]); cb.push(chainB[j]);
      const d = per[j] || [], ks = [0, 1, 2, 3, 4].filter(k => d[k] != null);
      if (ks.length >= 3) {                                       // a line that disagrees with the others by more than 1.5 px is left out (the five may
        const sl = []; for (const k of ks) for (const l of ks) if (l > k) sl.push((d[l] - d[k]) / (l - k));          // spread apart or close up: a robust straight line over k first)
        const g0 = med(sl), m0 = med(ks.map(k => d[k] - g0 * (k - 2))), k5 = ks.filter(k => Math.abs(d[k] - m0 - g0 * (k - 2)) <= 1.5);
        let m = 0, g = 0, sk = 0, skk = 0; for (const k of k5) { m += d[k]; sk += k - 2; } m /= Math.max(1, k5.length); const kb = sk / Math.max(1, k5.length);
        for (const k of k5) { g += (k - 2 - kb) * (d[k] - m); skk += (k - 2 - kb) * (k - 2 - kb); }
        g = skk ? g / skk : 0; dys.push(m - g * kb); gs.push(g); ws.push(k5.length >= 3 ? (k5.length >= 4 ? 1 : 0.5) : 0);
      }
      else { dys.push(0); gs.push(0); ws.push(0); }
    }
    /* a staff that stands more than SURE line spaces away from where the smooth bend of the page (fitted to the notes and the text) puts it was laid
       on another line by the tiles (a badly curled page): such strips are left out, and where a staff has no strips left the smooth bend leads */
    const sdy = xs.map((x, j) => o.sm ? require('./smooth_field').smoothAt(o.sm, x, (top[j] + bot[j]) / 2)[1] : null);
    if (o.sm) {
      /* 0.24.0: the two impressions may stand apart by a few pixels, and more at one end of the staff than at the other (one is turned a little
         against the other: Melopoiae p. 17, A-Wn1 against A-Z). So a strip is measured against the straight line that best describes how far the
         staff stands from the smooth bend along it (robust: the median of the slopes between strips); only the whole staff more than 0.6 line
         spaces from the smooth bend (another line) is measured against the smooth bend itself. */
      const jj = []; for (let j = 0; j < dys.length; j++) if (ws[j]) jj.push(j);
      const off = j => dys[j] - sdy[j];
      if (jj.length >= MINSTRIPS) {
        const sl = []; for (let p = 0; p < jj.length; p++) for (let q = p + 1; q < jj.length; q += 1 + (jj.length >> 4)) sl.push((off(jj[q]) - off(jj[p])) / (xs[jj[q]] - xs[jj[p]]));
        const b = med(sl), a0 = med(jj.map(j => off(j) - b * xs[j])), whole = Math.abs(med(jj.map(off))) > 0.6 * sp;
        for (const j of jj) if (Math.abs(off(j) - a0 - b * xs[j]) > SURE * sp || (whole && Math.abs(off(j)) > SURE * sp)) ws[j] = 0;
      } else for (const j of jj) if (Math.abs(off(j)) > SURE * sp) ws[j] = 0;
    }
    /* the copy's staff is one unbroken curve: starting from the strips that agree with the five-line staff found in the roughly aligned copy (or,
       without one, with the staff's median), the strips are taken on to the left and right only while they go on smoothly (at most JUMP of a line
       space from one strip to the next). A strip that jumps (the tiles laid another line there: a badly curled page) is left out. */
    const J = dys.length, ok = new Array(J).fill(false);
    let seeds = []; for (let j = 0; j < J; j++) if (ws[j] && cb[j] != null && Math.abs(dys[j] - cb[j]) < 2) seeds.push(j);
    if (!seeds.length) { const v = []; for (let j = 0; j < J; j++) if (ws[j]) v.push(dys[j]); const mm = v.length ? med(v) : 0; for (let j = 0; j < J; j++) if (ws[j] && Math.abs(dys[j] - mm) < 1.5) seeds.push(j); }
    for (const j of seeds) ok[j] = true;
    for (const dir of [1, -1]) {
      let last = null, lastJ = 0;
      for (let j = dir > 0 ? 0 : J - 1; dir > 0 ? j < J : j >= 0; j += dir) {
        if (ok[j]) { last = dys[j]; lastJ = j; continue; }
        if (!ws[j] || last == null) continue;
        if (Math.abs(dys[j] - last) < Math.max(2, JUMP * sp * Math.abs(j - lastJ))) { ok[j] = true; last = dys[j]; lastJ = j; }
      }
    }
    for (let j = 0; j < J; j++) if (!ok[j]) ws[j] = 0;
    const strong = ws.filter(w => w >= 0.5).length;
    if (module.exports.DEBUG) console.log('staff', Math.round(r.ys.find(Boolean)[0]), 'strips', xs.map((x, j) => Math.round(x) + ':' + dys[j].toFixed(1) + (cb[j] != null ? '[' + cb[j].toFixed(1) + ']' : '') + (o.sm ? '{' + sdy[j].toFixed(1) + '}' : '') + (ws[j] ? '' : 'x')).join(' '));
    if (strong < MINSTRIPS && !o.sm) continue;
    if (o.sm) for (let j = 0; j < J; j++) if (!ws[j]) { dys[j] = sdy[j]; gs[j] = 0; ws[j] = WEAK; }    // (where the lines give nothing: the smooth bend, weakly)
    const xa = xs[0], xb = xs[xs.length - 1], one = xs.map(() => 1);
    const fTop = curve(xs, top, one, xa, xb, { minSig: 0.4 }), fBot = curve(xs, bot, one, xa, xb, { minSig: 0.4 });
    const fDy = curve(xs, dys, ws, xa, xb, { minSig: 0.4 });
    const fG = curve(xs, gs.map(v => Math.max(-MAXG, Math.min(MAXG, v))), ws, xa, xb, { sp: P.GSPX * P.SPX, lam: P.GLAM * P.LAM, minSig: 0.15 });
    // horizontal: the median movement of the notes and text (ink without lines) in each strip, from 1.5 line spaces above the top line to 1.5 below the bottom
    const hx = [], hv = [], hw = [];
    for (let i = r.i0; i <= r.i1; i++) {
      const a = r.ys[i - r.i0]; if (!a) continue;
      const ya = Math.max(0, Math.round(a[0] - 1.5 * sp)), yb = Math.min(H - 1, Math.round(a[4] + 1.5 * sp)), v = [];
      for (let y = ya; y <= yb; y += 2) for (let x = x0 + i * sw; x < x0 + (i + 1) * sw; x += 2) { const p = y * W + x; if (mask[p] && mx[p] > -1e4) v.push(mx[p] - x); }
      if (v.length < 12) continue;
      v.sort((p, q) => p - q); hx.push(xc(i)); hv.push(v[v.length >> 1]); hw.push(Math.min(1, v.length / 60));
    }
    let ends = null;
    if (o.Lr && o.La) {                                           // the beginning and end of the staff lines, in both copies (the copy's taken back through the tiles)
      const er = staffEnds(o.Lr, W, H, ref, r), ea = staffEnds(o.La, W, H, cpy, r), med0 = hv.length ? hv.slice().sort((p, q) => p - q)[hv.length >> 1] : 0;
      ends = [null, null];
      for (let e = 0; e < 2; e++) {
        if (er[e] == null || ea[e] == null) continue;
        const yc = at(fTop, ea[e]) / 2 + at(fBot, ea[e]) / 2, X = sample(mx, W, H, ea[e], yc);
        if (X == null || Math.abs(X - er[e] - med0) >= 15) continue;
        hx.push(er[e]); hv.push(X - er[e]); hw.push(2); ends[e] = Math.round((X - er[e]) * 10) / 10;
      }
    }
    const fDx = hx.length >= 2 ? curve(hx, hv, hw, Math.min(xa, ...hx), Math.max(xb, ...hx), { sp: P.SPX_X, lam: P.LAM_X, minSig: 0.3 }) : null;
    if (!fTop || !fBot || !fDy) continue;
    /* how much higher or lower the notes and text stand on this staff in the copy (+ = lower): their vertical movement against the staff's, at the
       notes and the text on and around the staff. Their movement: the smooth bend of the notes and the text measured without the staff lines
       (o.nsm, notes_field.js, 0.23.0) where it was made, else the tiles' (which the staff lines pull towards themselves: too small) */
    const off = [], nAt = o.nsm ? require('./smooth_field').smoothAt : null;
    for (let i = r.i0; i <= r.i1; i++) {
      const a = r.ys[i - r.i0]; if (!a) continue;
      for (let y = Math.max(0, Math.round(a[0] - sp)); y <= Math.min(H - 1, Math.round(a[4] + sp)); y += 3) for (let x = x0 + i * sw; x < x0 + (i + 1) * sw; x += 3) {
        const p = y * W + x; if (!mask[p] || !(my[p] > -1e4)) continue;
        const v = nAt ? nAt(o.nsm, x, y)[1] : my[p] - y;
        off.push(v - at(fDy, x) - (fG ? at(fG, x) : 0) * (y - (a[0] + a[4]) / 2) / sp);
      }
    }
    off.sort((p, q) => p - q);
    const notes = off.length >= 30 ? Math.round(off[off.length >> 1] * 10) / 10 : null;
    staves.push({ top: fTop, bot: fBot, dy: fDy, g: fG, dx: fDx, n: strong, ends, notes });
  }
  if (!staves.length) return null;
  staves.sort((a, b) => at(a.top, (a.top.a + a.top.b) / 2) - at(b.top, (b.top.a + b.top.b) / 2));
  return { v: 1, sp: Math.round(sp * 100) / 100, fade: FADE, staves };
}

/* 0.24.0: how much lower (+) or higher the notes and the text stand on each staff in the copy, from the notes' own smooth bend (nsm,
   notes_field.js), at the notes and the text (mask) on and around each staff; written into sf.staves[i].notes. (Used once the notes' bend is
   made after the staff movement.) */
function notesOffsets(sf, mask, W, H, nsm) {
  const Sa = require('./smooth_field').smoothAt;
  for (const s of sf.staves) {
    const off = [], sp = sf.sp;
    for (let x = Math.ceil(s.top.a); x <= s.top.b; x += 6) {
      const t = at(s.top, x), b = at(s.bot, x), c = (t + b) / 2, dy = at(s.dy, x), g = s.g ? at(s.g, x) : 0;
      for (let y = Math.max(0, Math.round(t - sp)); y <= Math.min(H - 1, Math.round(b + sp)); y += 3) {
        if (!mask[y * W + x]) continue;
        off.push(Sa(nsm, x, y)[1] - dy - g * (y - c) / sp);
      }
    }
    off.sort((p, q) => p - q);
    s.notes = off.length >= 30 ? Math.round(off[off.length >> 1] * 10) / 10 : null;
  }
  return sf;
}

/* the staff movement at every working pixel, as a map like tile_align's (place in the roughly aligned copy). sm: the smooth bend (smooth_field), used
   above the first and below the last staff and for the horizontal movement of a staff whose notes could not be measured (may be null). */
function staffMap(sf, sm, W, H) {
  const Sf = require('./smooth_field');
  const base = sm ? Sf.smoothMap(sm, W, H) : null;
  const mx = new Float32Array(W * H), my = new Float32Array(W * H), G = 4, S = sf.staves, ns = S.length, half = 0.6 * sf.sp;
  const gw = Math.ceil(W / G) + 1, gh = Math.ceil(H / G) + 1, ax = new Float32Array(gw * gh), ay = new Float32Array(gw * gh);
  const sdx = (s, x, y) => s.dx ? at(s.dx, x) : (base ? base.mx[Math.min(H - 1, Math.max(0, Math.round(y))) * W + Math.min(W - 1, x)] - Math.min(W - 1, x) : 0);
  const T = new Float64Array(ns), B = new Float64Array(ns), C = new Float64Array(ns), DX = new Float64Array(ns), DY = new Float64Array(ns), GG = new Float64Array(ns);
  for (let i = 0; i < gw; i++) {
    const x = i * G;
    for (let s = 0; s < ns; s++) { T[s] = at(S[s].top, x) - half; B[s] = at(S[s].bot, x) + half; C[s] = (T[s] + B[s]) / 2; DY[s] = at(S[s].dy, x); GG[s] = S[s].g ? at(S[s].g, x) : 0; DX[s] = sdx(S[s], x, C[s]); }
    for (let j = 0; j < gh; j++) {
      const y = j * G; let dx, dy;
      let s = 0; while (s < ns && C[s] < y) s++;                // staff s is the first whose middle lies below y
      const inBand = (q) => q >= 0 && q < ns && y >= T[q] && y <= B[q];
      const vy = (q, yy) => DY[q] + GG[q] * (Math.min(B[q], Math.max(T[q], yy)) - C[q]) / sf.sp;
      if (inBand(s)) { dx = DX[s]; dy = vy(s, y); }
      else if (inBand(s - 1)) { dx = DX[s - 1]; dy = vy(s - 1, y); }
      else if (s > 0 && s < ns) {                                // between two staves: straight from the bottom of the one to the top of the next
        const a = s - 1, u = (y - B[a]) / Math.max(1, T[s] - B[a]);
        dx = DX[a] * (1 - u) + DX[s] * u; dy = vy(a, B[a]) * (1 - u) + vy(s, T[s]) * u;
      } else {                                                   // above the first or below the last staff: into the smooth bend
        const q = s === 0 ? 0 : ns - 1, edge = s === 0 ? T[0] : B[ns - 1], u = Math.min(1, Math.abs(y - edge) / sf.fade);
        dx = DX[q]; dy = vy(q, edge);
        if (base && u > 0) {
          const p = Math.min(H - 1, y) * W + Math.min(W - 1, x), bx = base.mx[p] - Math.min(W - 1, x), by = base.my[p] - Math.min(H - 1, y);
          dx = dx * (1 - u) + bx * u; dy = dy * (1 - u) + by * u;
        }
      }
      ax[j * gw + i] = dx; ay[j * gw + i] = dy;
    }
  }
  for (let y = 0; y < H; y++) {
    const j = Math.floor(y / G), v = y / G - j;
    for (let x = 0; x < W; x++) {
      const i = Math.floor(x / G), u = x / G - i, k = j * gw + i;
      mx[y * W + x] = x + (ax[k] * (1 - u) + ax[k + 1] * u) * (1 - v) + (ax[k + gw] * (1 - u) + ax[k + gw + 1] * u) * v;
      my[y * W + x] = y + (ay[k] * (1 - u) + ay[k + 1] * u) * (1 - v) + (ay[k + gw] * (1 - u) + ay[k + gw + 1] * u) * v;
    }
  }
  return { mx, my };
}

/* line masks for the ends (long horizontal lines of a picture) */
function lineMask(ink, W, H, thr = 0.5) {
  const b = new Uint8Array(W * H); for (let i = 0; i < b.length; i++) b[i] = ink[i] > thr ? 1 : 0;
  return openRect(b, W, H, 1, LINE);
}

module.exports = { findStaves, fitStaffField, staffMap, notesOffsets, measureLine, lineMask, curve, at, fives, stripLines, sample, SW, FADE, P };
