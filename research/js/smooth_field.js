'use strict';
/* 0.20.0 (owner, 1 Dec 2026, Melopoiae p. 8, B-Br against A-Z: "[mil]es te duce gesserit" is set further left in one copy, and the standard
   alignment did not show it). The tile alignment bends copy 2 in pieces down to about 5 mm; a word that sits half a millimetre further left in
   copy 2 is simply moved back onto copy 1 with its piece, and the difference disappears. Paper bends smoothly (over centimetres), type that moved
   does not: it jumps at the edge of a word or a line. So:
   1. fitSmooth: the movement the tiles found, smoothed into a gentle bend (a grid of control points SP px apart, joined by cubic B-splines, with a
      penalty on bending). It is fitted only where notes and text are (long staff lines are left out: in music printed in two impressions they stand
      differently to the notes from copy to copy), and robustly: places that disagree with their surroundings (a word that moved) get less and less
      weight, so they do not pull the bend. Shown with this bend ("Smooth bending" in the Compare tab), a word that moved stands doubled in red and
      blue, as in the old Perspective view, while the paper's bending is still taken out.
   2. localMarks: the places where the tiles moved something by more than THR px on its own (against the smooth bend): cells of CELL x CELL px,
      the median over the ink of each cell, neighbouring cells joined; a place needs at least MIN cells and two rows of cells, and INK px of ink
      making up at least SHARE of it (a word or a note, not a sliver left over from a staff line).
   Tried on Melopoiae p. 8 and 13 (15 copies; research notes in PLAN.md 11.1l): the shifted words of B-Br/A-Z (5-6 px) and D-Mbs/CH-Bu stand out;
   CH-Bu/A-Z (same setting) gives no place at all; a copy with a strongly curved page near the gutter (D-Mu) gives a few places at the start of the
   staves. All in working pixels (height 3000 px). */
const SP = 100, LAM = 1.0, STEP = 12, WIN = 24, DENS = 0.06, ITERS = 6, TUKEY = 4.0, THR = 3.0, CELL = 12, MIN = 3, LINE = 61, MAXRUN = 10, INK = 150, SHARE = 0.1;

/* 0.24.0: the staff lines (and other long thin rules) of a binary picture, found also where they are thin, faint or broken: rows of ink first
   thickened by a pixel up and down (a slightly slanting thin line steps from row to row) and gaps of up to 16 px bridged, then long horizontal
   runs (2 x LINE px) kept, and of these only the thin ones (no taller than 8 px: a line of text, its letters joined the same way, is taller). */
function lineCore(b, W, H) {
  const { openRect, dilateRect, closeRect } = require('./rectmorph');
  const t = openRect(closeRect(dilateRect(b, W, H, 3, 1), W, H, 1, 17), W, H, 1, 2 * LINE);
  for (let x = 0; x < W; x++) {
    let y = 0;
    while (y < H) {
      if (!t[y * W + x]) { y++; continue; }
      let y1 = y; while (y1 < H && t[y1 * W + x]) y1++;
      if (y1 - y > 8) for (let q = y; q < y1; q++) t[q * W + x] = 0;
      y = y1;
    }
  }
  return t;
}

/* the reference's ink without the staff lines: in every column, a run of ink no taller than MAXRUN px that touches a line (lineCore) is left
   out whole (the line in its full thickness); where a note head or a stem stands on the line (a taller run) everything stays. (0.24.0, owner
   9 Dec 2026, Melopoiae p. 16 with "Notes and text first": on long stretches of staff without notes the staff lines were laid on each other
   again, because the lines' ragged edges and their thin or broken pieces stayed in and pulled the smooth bend towards the lines.) */
function inkWithoutLines(inkData, W, H) {
  const b = new Uint8Array(W * H);
  for (let i = 0; i < b.length; i++) b[i] = inkData[i] > 0.5 ? 1 : 0;
  const lines = lineCore(b, W, H);
  for (let x = 0; x < W; x++) {
    let y = 0;
    while (y < H) {
      if (!b[y * W + x]) { y++; continue; }
      let y1 = y; while (y1 < H && b[y1 * W + x]) y1++;
      if (y1 - y <= MAXRUN) { let ln = false; for (let q = Math.max(0, y - 1); q < Math.min(H, y1 + 1) && !ln; q++) ln = lines[q * W + x] === 1; if (ln) for (let q = y; q < y1; q++) b[q * W + x] = 0; }
      y = y1;
    }
  }
  return b;
}

function basis(t) { const t2 = t * t, t3 = t2 * t; return [(1 - t) * (1 - t) * (1 - t) / 6, (3 * t3 - 6 * t2 + 4) / 6, (-3 * t3 + 3 * t2 + 3 * t + 1) / 6, t3 / 6]; }

/* the 16 control points and weights of a place */
function weightsAt(g, x, y, idx, wt) {
  const gx = (x - g.x0) / g.sp, gy = (y - g.y0) / g.sp, ix = Math.floor(gx), iy = Math.floor(gy);
  const bx = basis(gx - ix), by = basis(gy - iy);
  let k = 0;
  for (let b = 0; b < 4; b++) {
    const cy = Math.min(g.ny - 1, Math.max(0, iy - 1 + b));
    for (let a = 0; a < 4; a++) {
      const cx = Math.min(g.nx - 1, Math.max(0, ix - 1 + a));
      idx[k] = cy * g.nx + cx; wt[k] = bx[a] * by[b]; k++;
    }
  }
}

/* Cholesky solve of M x = r (M dense n x n, symmetric positive definite; overwritten) for two right-hand sides */
function cholSolve(M, n, rs) {
  for (let j = 0; j < n; j++) {
    let s = M[j * n + j];
    for (let k = 0; k < j; k++) s -= M[j * n + k] * M[j * n + k];
    const d = Math.sqrt(Math.max(s, 1e-12)); M[j * n + j] = d;
    for (let i = j + 1; i < n; i++) {
      let v = M[i * n + j];
      for (let k = 0; k < j; k++) v -= M[i * n + k] * M[j * n + k];
      M[i * n + j] = v / d;
    }
  }
  return rs.map(r => {
    const y = new Float64Array(n), x = new Float64Array(n);
    for (let i = 0; i < n; i++) { let v = r[i]; for (let k = 0; k < i; k++) v -= M[i * n + k] * y[k]; y[i] = v / M[i * n + i]; }
    for (let i = n - 1; i >= 0; i--) { let v = y[i]; for (let k = i + 1; k < n; k++) v -= M[k * n + i] * x[k]; x[i] = v / M[i * n + i]; }
    return x;
  });
}

/* mx, my: Float32Array (W x H): for every working pixel of the reference, the place in the roughly aligned copy (the movement map of tile_align,
   identity + movement; OUTSIDE = no scan). mask: inkWithoutLines(...). box = [x0, y0, x1, y1] where the tiles work.
   Returns { x0, y0, sp, nx, ny, cx, cy (Array, control values of the x and y movement), sigma } or null (too little to fit). */
function fitSmooth(mx, my, W, H, mask, box, o = {}) {
  const sp = o.sp || SP, lam = o.lam != null ? o.lam : LAM;
  const [x0, y0, x1, y1] = box.map(Math.round);
  // ink density over WIN x WIN around each sample (summed-area table of the mask)
  const SW = W + 1, I = new Int32Array(SW * (H + 1));
  for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += mask[y * W + x]; I[(y + 1) * SW + x + 1] = I[y * SW + x + 1] + row; } }
  const h = WIN >> 1, need = DENS * WIN * WIN;
  const px = [], py = [], fx = [], fy = [];
  for (let y = Math.max(h, y0); y < Math.min(H - h, y1); y += STEP) for (let x = Math.max(h, x0); x < Math.min(W - h, x1); x += STEP) {
    const n = I[(y + h) * SW + x + h] - I[(y - h) * SW + x + h] - I[(y + h) * SW + x - h] + I[(y - h) * SW + x - h];
    if (n <= need) continue;
    const p = y * W + x, a = mx[p], b = my[p];
    if (!(a > -1e4) || !(b > -1e4)) continue;
    px.push(x); py.push(y); fx.push(a - x); fy.push(b - y);
  }
  const N0 = px.length;                         // (0.24.0) more samples from elsewhere (o.extra: { px, py, fx, fy, w }), with their own weights
  const base = new Float64Array(N0 + (o.extra ? o.extra.px.length : 0)).fill(1);
  if (o.extra) for (let k = 0; k < o.extra.px.length; k++) { px.push(o.extra.px[k]); py.push(o.extra.py[k]); fx.push(o.extra.fx[k]); fy.push(o.extra.fy[k]); base[N0 + k] = o.extra.w; }
  const N = px.length;
  if (N0 < 30) return null;
  const g = { x0: x0 - sp, y0: y0 - sp, sp, nx: Math.ceil((x1 - x0 + sp) / sp) + 3, ny: Math.ceil((y1 - y0 + sp) / sp) + 3 };
  const n = g.nx * g.ny;
  const IDX = new Int32Array(N * 16), WT = new Float64Array(N * 16), idx = new Int32Array(16), wt = new Float64Array(16);
  for (let s = 0; s < N; s++) { weightsAt(g, px[s], py[s], idx, wt); IDX.set(idx, s * 16); WT.set(wt, s * 16); }
  // penalty: second differences of the control values along x and along y (lam * D'D)
  const P = new Float64Array(n * n);
  const addD = (a, b, c) => { const v = [a, b, c], w = [1, -2, 1]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) P[v[i] * n + v[j]] += lam * w[i] * w[j]; };
  for (let j = 0; j < g.ny; j++) for (let i = 1; i < g.nx - 1; i++) addD(j * g.nx + i - 1, j * g.nx + i, j * g.nx + i + 1);
  for (let i = 0; i < g.nx; i++) for (let j = 1; j < g.ny - 1; j++) addD((j - 1) * g.nx + i, j * g.nx + i, (j + 1) * g.nx + i);
  let w = Float64Array.from(base), cx = null, cy = null, sigma = 0;
  for (let it = 0; it < ITERS; it++) {
    const M = Float64Array.from(P), rx = new Float64Array(n), ry = new Float64Array(n);
    for (let i = 0; i < n; i++) M[i * n + i] += 1e-6;
    for (let s = 0; s < N; s++) {
      const ws = w[s]; if (!ws) continue;
      const o16 = s * 16;
      for (let a = 0; a < 16; a++) {
        const ia = IDX[o16 + a], va = WT[o16 + a] * ws;
        rx[ia] += va * fx[s]; ry[ia] += va * fy[s];
        for (let b = 0; b < 16; b++) M[ia * n + IDX[o16 + b]] += va * WT[o16 + b];
      }
    }
    [cx, cy] = cholSolve(M, n, [rx, ry]);
    const e = new Float64Array(N);
    for (let s = 0; s < N; s++) {
      let ex = fx[s], ey = fy[s]; const o16 = s * 16;
      for (let a = 0; a < 16; a++) { ex -= WT[o16 + a] * cx[IDX[o16 + a]]; ey -= WT[o16 + a] * cy[IDX[o16 + a]]; }
      e[s] = Math.hypot(ex, ey);
    }
    const sorted = Array.from(e.subarray(0, N0)).sort((p, q) => p - q);
    sigma = Math.max(0.3, 1.4826 * sorted[sorted.length >> 1]);
    for (let s = 0; s < N; s++) { const u = e[s] / (TUKEY * sigma); w[s] = u < 1 ? base[s] * (1 - u * u) * (1 - u * u) : 0; }
  }
  return { x0: g.x0, y0: g.y0, sp: g.sp, nx: g.nx, ny: g.ny, cx: Array.from(cx, v => Math.round(v * 1000) / 1000), cy: Array.from(cy, v => Math.round(v * 1000) / 1000), sigma: Math.round(sigma * 100) / 100 };
}

/* the smooth movement at every working pixel, as a map like tile_align's: place in the roughly aligned copy (Float32Array mx, my) */
function smoothMap(sm, W, H) {
  const mx = new Float32Array(W * H), my = new Float32Array(W * H), idx = new Int32Array(16), wt = new Float64Array(16), G = 4;
  // evaluated every G px, bilinear in between (the spline is far smoother than that)
  const gw = Math.ceil(W / G) + 1, gh = Math.ceil(H / G) + 1, ax = new Float32Array(gw * gh), ay = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    weightsAt(sm, i * G, j * G, idx, wt);
    let a = 0, b = 0; for (let k = 0; k < 16; k++) { a += wt[k] * sm.cx[idx[k]]; b += wt[k] * sm.cy[idx[k]]; }
    ax[j * gw + i] = a; ay[j * gw + i] = b;
  }
  for (let y = 0; y < H; y++) {
    const j = Math.floor(y / G), v = y / G - j;
    for (let x = 0; x < W; x++) {
      const i = Math.floor(x / G), u = x / G - i, k = j * gw + i;
      const a = (ax[k] * (1 - u) + ax[k + 1] * u) * (1 - v) + (ax[k + gw] * (1 - u) + ax[k + gw + 1] * u) * v;
      const b = (ay[k] * (1 - u) + ay[k + 1] * u) * (1 - v) + (ay[k + gw] * (1 - u) + ay[k + gw + 1] * u) * v;
      mx[y * W + x] = x + a; my[y * W + x] = y + b;
    }
  }
  return { mx, my };
}

/* the smooth movement at one place: [dx, dy] (0.22.0, for staff_field.js) */
function smoothAt(sm, x, y) {
  const idx = new Int32Array(16), wt = new Float64Array(16);
  weightsAt(sm, x, y, idx, wt);
  let a = 0, b = 0; for (let k = 0; k < 16; k++) { a += wt[k] * sm.cx[idx[k]]; b += wt[k] * sm.cy[idx[k]]; }
  return [a, b];
}

/* places that the tiles moved on their own: [[x0, y0, x1, y1, px], ...] (working pixels; px = largest median movement against the smooth bend) */
function localMarks(mx, my, sm, mask, W, H, box, o = {}) {
  const thr = o.thr || THR, C = CELL, [bx0, by0, bx1, by1] = box.map(Math.round);
  const s = smoothMap(sm, W, H), cw = Math.ceil((bx1 - bx0) / C), ch = Math.ceil((by1 - by0) / C), val = new Float32Array(cw * ch);
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    const v = [];
    for (let y = by0 + j * C; y < Math.min(by1, by0 + (j + 1) * C); y++) for (let x = bx0 + i * C; x < Math.min(bx1, bx0 + (i + 1) * C); x++) {
      const p = y * W + x; if (!mask[p] || !(mx[p] > -1e4)) continue;
      v.push(Math.hypot(mx[p] - s.mx[p], my[p] - s.my[p]));
    }
    if (v.length < 8) continue;
    v.sort((a, b) => a - b); val[j * cw + i] = v[v.length >> 1];
  }
  // hot cells, joined over one cell up/down and two sideways (a word's letters), then grouped
  const hot = new Uint8Array(cw * ch);
  for (let k = 0; k < hot.length; k++) hot[k] = val[k] > thr ? 1 : 0;
  const joined = hot.slice();
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    if (hot[j * cw + i]) continue;
    const l = i > 0 && hot[j * cw + i - 1], r = (i < cw - 1 && hot[j * cw + i + 1]) || (i < cw - 2 && hot[j * cw + i + 2]);
    if (l && r) joined[j * cw + i] = 1;
  }
  const lab = new Int32Array(cw * ch).fill(-1), out = [];
  for (let k0 = 0; k0 < joined.length; k0++) {
    if (!joined[k0] || lab[k0] >= 0) continue;
    const st = [k0]; lab[k0] = out.length;
    let X0 = 1e9, Y0 = 1e9, X1 = -1, Y1 = -1, cells = 0, best = 0;
    while (st.length) {
      const k = st.pop(), i = k % cw, j = (k - i) / cw;
      cells++; if (hot[k] && val[k] > best) best = val[k];
      if (i < X0) X0 = i; if (i > X1) X1 = i; if (j < Y0) Y0 = j; if (j > Y1) Y1 = j;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= cw || jj >= ch) continue;
        const q = jj * cw + ii; if (joined[q] && lab[q] < 0) { lab[q] = lab[k0]; st.push(q); }
      }
    }
    const box_ = [bx0 + X0 * C, by0 + Y0 * C, Math.min(bx1, bx0 + (X1 + 1) * C), Math.min(by1, by0 + (Y1 + 1) * C)];
    let ink = 0; for (let y = box_[1]; y < box_[3]; y++) for (let x = box_[0]; x < box_[2]; x++) ink += mask[y * W + x];
    const share = ink / Math.max(1, (box_[2] - box_[0]) * (box_[3] - box_[1]));
    // (what is left of a staff line after the lines are taken out - a tick, a thicker bit - is thin: under INK px or SHARE of the place)
    if (cells >= MIN && best > thr && Y1 > Y0 && ink >= INK && share >= SHARE) out.push(box_.concat([Math.round(best * 10) / 10]));
    else out.push(null);
  }
  return out.filter(Boolean).sort((a, b) => b[4] - a[4]).slice(0, o.max || 40);
}

module.exports = { fitSmooth, smoothMap, smoothAt, localMarks, inkWithoutLines, lineCore, SP, THR };
