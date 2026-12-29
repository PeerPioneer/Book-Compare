'use strict';
/* One place of a page in several copies, laid exactly on top of each other (owner, 29 Dec 2026: "It would be extremely helpful if I could superimpose
   several copies at once for this detail only. The differences are minute"), and how far a type stands from where it stands in the other copies:
   a type that works loose in the forme moves a little more from copy to copy ("early", "middle", "late"; Melopoiae p. 2: the 1 in 10).

   The page's alignment is not exact enough for that (and its tiles may have moved the type itself). So:
   1. every piece is laid on the others by its SURROUNDINGS alone: the place itself is left out (align: six numbers per copy - shifted, turned,
      stretched, slanted - on blurred ink, places that disagree count less). First on the reference copy, then on the average of all copies;
   2. inside a frame around the type: by how much must the type be moved to lie on the type of the others? (shiftOf: best match to a fraction of a pixel,
      first with the reference copy's type, then with the average type);
   3. the same is asked of type around the place that did not move. How much THAT seems to move is the measuring error (err): copies closer together
      than that can not be told apart, and the program says so.
   All in pixels of the reference page at a height of 3000 px (a small letter is about 32 px high). Plain JavaScript, no OpenCV. */

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const median = l => { if (!l.length) return 0; const s = Float64Array.from(l).sort(), m = s.length >> 1; return s.length & 1 ? s[m] : (s[m - 1] + s[m]) / 2; };

function box1(src, w, h, r, max) {                                      // one pass of a running mean (or maximum) of radius r, rows then columns
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  const line = (a, b, o, st, n) => {
    if (max) { for (let i = 0; i < n; i++) { let v = 0; for (let j = Math.max(0, i - r); j <= Math.min(n - 1, i + r); j++) { const x = a[o + j * st]; if (x > v) v = x; } b[o + i * st] = v; } return; }
    let s = 0, c = 0; for (let j = 0; j < Math.min(n, r); j++) { s += a[o + j * st]; c++; }
    for (let i = 0; i < n; i++) { if (i + r < n) { s += a[o + (i + r) * st]; c++; } if (i - r - 1 >= 0) { s -= a[o + (i - r - 1) * st]; c--; } b[o + i * st] = s / c; }
  };
  for (let y = 0; y < h; y++) line(src, tmp, y * w, 1, w);
  for (let x = 0; x < w; x++) line(tmp, out, x, w, h);
  return out;
}
function gauss(src, w, h, s) {
  const r = Math.ceil(3 * s), k = new Float32Array(2 * r + 1); let t = 0; for (let i = -r; i <= r; i++) t += k[i + r] = Math.exp(-i * i / (2 * s * s)); for (let i = 0; i <= 2 * r; i++) k[i] /= t;
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  const row = new Float32Array(w + 2 * r); for (let y = 0; y < h; y++) { const o = y * w; for (let x = -r; x < w + r; x++) row[x + r] = src[o + (x < 0 ? 0 : x >= w ? w - 1 : x)]; for (let x = 0; x < w; x++) { let v = 0; for (let i = 0; i <= 2 * r; i++) v += k[i] * row[x + i]; tmp[o + x] = v; } }
  for (let y = 0; y < h; y++) for (let i = -r; i <= r; i++) { const q = clamp(y + i, 0, h - 1) * w, f = k[i + r], o = y * w; for (let x = 0; x < w; x++) out[o + x] += f * tmp[q + x]; }
  return out;
}
/* ink 0..1 of a piece (red channel, 0..255): how much darker than the paper around it; the darkest ink of every copy counts as 1 */
function inkOf(g, w, h) {
  let p = Float32Array.from(g); p = box1(box1(box1(p, w, h, 6, true), w, h, 25), w, h, 25);
  const o = new Float32Array(w * h), hist = new Uint32Array(256); for (let i = 0; i < o.length; i++) { const v = clamp((p[i] - g[i]) / Math.max(p[i], 40), 0, 1); o[i] = v; hist[v * 255 | 0]++; }
  let n = 0, q = 255; while (q > 51 && (n += hist[q]) < 0.03 * o.length) q--;
  for (let i = 0; i < o.length; i++) o[i] = Math.min(1, o[i] * 255 / q); return o;
}
/* the picture b, read at A (6 numbers: x' = a0 x + a1 y + a2, y' = a3 x + a4 y + a5, counted from the middle) */
function warp(b, w, h, A) {
  const o = new Float32Array(w * h), cx = w / 2, cy = h / 2;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const u = A[0] * (x - cx) + A[1] * (y - cy) + A[2] + cx, v = A[3] * (x - cx) + A[4] * (y - cy) + A[5] + cy, X = Math.floor(u), Y = Math.floor(v); if (X < 0 || Y < 0 || X >= w - 1 || Y >= h - 1) continue;
    const f = u - X, g = v - Y, k = Y * w + X; o[i] = (b[k] * (1 - f) + b[k + 1] * f) * (1 - g) + (b[k + w] * (1 - f) + b[k + w + 1] * f) * g;
  }
  return o;
}
function solve(M, n) {                                                  // Gauss with pivots; M: n rows of n + 1
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; if (Math.abs(M[p][c]) < 1e-9) return null;
    [M[c], M[p]] = [M[p], M[c]]; for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}
/* lays b on a without looking at what lies inside `out` (boxes): blurred ink, coarse to fine; places that disagree (a stain, another reading) count less */
function align(a, b, w, h, out, A, fine, kept) {                         // (kept: the blurred a of an earlier copy)
  A = A ? A.slice() : [1, 0, 0, 0, 1, 0]; const cx = w / 2, cy = h / 2, S = 200;
  const big = Math.max(1, Math.sqrt(w * h / 200000));                    // (large pieces: every third or fourth pixel is enough)
  for (const [s, st0, its] of fine ? [[1.5, 2, 6]] : [[7, 4, 14], [3.5, 3, 10], [1.5, 2, 6]]) {
    const st = Math.round(st0 * big);
    const ga = kept && kept[s] || gauss(a, w, h, s), gb = gauss(b, w, h, s), m = Math.ceil(2 * s) + 2; if (kept) kept[s] = ga;
    for (let it = 0; it < its; it++) {
      const T = [], n0 = Math.floor(w * h / st / st); let n = 0; const R = new Float32Array(n0), J = new Float32Array(n0 * 8);
      for (let y = m; y < h - m; y += st) for (let x = m; x < w - m; x += st) {
        if (out.some(o => x > o[0] - s && x < o[2] + s && y > o[1] - s && y < o[3] + s)) continue;
        const X = (x - cx) / S, Y = (y - cy) / S, u = A[0] * (x - cx) + A[1] * (y - cy) + A[2] + cx, v = A[3] * (x - cx) + A[4] * (y - cy) + A[5] + cy, i = Math.floor(u), j = Math.floor(v); if (i < 1 || j < 1 || i >= w - 2 || j >= h - 2) continue;
        const f = u - i, g = v - j, k = j * w + i, at = q => (gb[q] * (1 - f) + gb[q + 1] * f) * (1 - g) + (gb[q + w] * (1 - f) + gb[q + w + 1] * f) * g, B = at(k), dx = (at(k + 1) - at(k - 1)) / 2, dy = j >= 1 && j < h - 2 ? (at(k + w) - at(k - w)) / 2 : 0;
        const e = 8 * n; J[e] = dx * X; J[e + 1] = dx * Y; J[e + 2] = dx; J[e + 3] = dy * X; J[e + 4] = dy * Y; J[e + 5] = dy; J[e + 6] = B; J[e + 7] = 1; R[n++] = ga[y * w + x] - B; if (n === n0) break;
      }
      if (n < 200) return null;
      const sg = Math.max(0.02, 1.48 * median(R.subarray(0, n).filter((_, i) => i % 7 === 0).map(Math.abs))), c = 4 * sg; for (let i = 0; i < 8; i++) T.push(new Float64Array(9));
      for (let i = 0; i < n; i++) { const t = R[i] / c; if (t > 1 || t < -1) continue; const q = (1 - t * t) * (1 - t * t), e = 8 * i; for (let p = 0; p < 8; p++) { const jp = q * J[e + p]; if (jp) { for (let r = p; r < 8; r++) T[p][r] += jp * J[e + r]; T[p][8] += jp * R[i]; } } }
      for (let p = 0; p < 8; p++) { for (let r = 0; r < p; r++) T[p][r] = T[r][p]; T[p][p] *= 1.0001; T[p][p] += 1e-6; }
      const d = solve(T.map(r => Array.from(r)), 8); if (!d) return null;
      A[0] += d[0] / S; A[1] += d[1] / S; A[2] += d[2]; A[3] += d[3] / S; A[4] += d[4] / S; A[5] += d[5];
      if (Math.abs(A[2]) > 60 || Math.abs(A[5]) > 60 || Math.abs(A[0] - 1) > 0.2 || Math.abs(A[4] - 1) > 0.2 || Math.abs(A[1]) > 0.2 || Math.abs(A[3]) > 0.2) return null;
      if (Math.max(...d.slice(0, 6).map(Math.abs)) < 0.01) break;
    }
  }
  return A;
}
/* where does what stands at `f` (box) in t stand in b? [dx, dy, how well it fits (-1..1)], at most r px away; t and b slightly blurred */
function shiftOf(t, b, w, h, f, r) {
  const x0 = Math.max(0, f[0] - 3), y0 = Math.max(0, f[1] - 3), x1 = Math.min(w, f[2] + 3), y1 = Math.min(h, f[3] + 3), st = (x1 - x0) * (y1 - y0) > 9000 ? 2 : 1; let n = 0, m = 0, q = 0;
  for (let y = y0; y < y1; y += st) for (let x = x0; x < x1; x += st) { const v = t[y * w + x]; n++; m += v; q += v * v; } m /= n; const sd = Math.sqrt(Math.max(1e-9, q / n - m * m));
  const N = 2 * r + 1, C = new Float32Array(N * N).fill(-1); let best = -2, bi = 0, bj = 0;
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    if (x0 + i < 0 || y0 + j < 0 || x1 + i > w || y1 + j > h) continue; let s = 0, ss = 0, c = 0;
    for (let y = y0; y < y1; y += st) for (let x = x0, k = (y + j) * w + x0 + i, l = y * w + x0; x < x1; x += st, k += st, l += st) { const v = b[k]; s += v; ss += v * v; c += v * t[l]; }
    const M = s / n, e = Math.sqrt(Math.max(1e-9, ss / n - M * M)), v = (c / n - M * m) / (e * sd) - 0.0004 * (i * i + j * j); C[(j + r) * N + i + r] = v; if (v > best) { best = v; bi = i; bj = j; }
  }
  const top = (a, b0, c) => { const d = a - 2 * b0 + c; return a > -1 && c > -1 && d < 0 ? clamp((a - c) / (2 * d), -0.5, 0.5) : 0; }, k = (bj + r) * N + bi + r;
  return [bi + (bi > -r && bi < r ? top(C[k - 1], best, C[k + 1]) : 0), bj + (bj > -r && bj < r ? top(C[k - N], best, C[k + N]) : 0), best];
}
const inkIn = (a, w, f) => { let s = 0; for (let y = f[1]; y < f[3]; y++) for (let x = f[0]; x < f[2]; x++) s += a[y * w + x]; return s; };
/* the shift of what stands in frame f, for every copy: against the reference copy's type, then twice against the average type */
function shiftsAt(G, w, h, f, r) {
  let t = G[0], d = null;
  for (let it = 0; it < 3; it++) {
    d = G.map(b => shiftOf(t, b, w, h, f, r)); const mx = median(d.map(e => e[0])), my = median(d.map(e => e[1])); d.forEach(e => { e[0] -= mx; e[1] -= my; }); if (it === 2) break;
    // (the average type stands where the type stands in most copies)
    const use = G.filter((_, i) => d[i][2] > 0.6); if (use.length < 2) break; const T = new Float32Array(w * h), X0 = Math.max(0, f[0] - 4), Y0 = Math.max(0, f[1] - 4), X1 = Math.min(w, f[2] + 4), Y1 = Math.min(h, f[3] + 4);
    if (it === 0) f = f.map((v, i) => clamp(Math.round(v + (i & 1 ? my : mx)), 0, i & 1 ? h : w));
    G.forEach((b, i) => { if (d[i][2] <= 0.6) return; for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) { const u = x + (it ? 0 : mx) + d[i][0], v = y + (it ? 0 : my) + d[i][1], X = Math.floor(u), Y = Math.floor(v); if (X < 0 || Y < 0 || X >= w - 1 || Y >= h - 1) continue; const p = u - X, q = v - Y, k = Y * w + X, z = clamp(y + (it ? 0 : Math.round(my)), 0, h - 1) * w + clamp(x + (it ? 0 : Math.round(mx)), 0, w - 1); T[z] += ((b[k] * (1 - p) + b[k + 1] * p) * (1 - q) + (b[k + w] * (1 - p) + b[k + w + 1] * p) * q) / use.length; } });
    t = T;
  }
  return { d, f };
}

/* the letters (connected ink, 0.4 and more) of one copy: [x0, y0, x1, y1, ink pixels] */
function letters(a, w, h) {
  const seen = new Uint8Array(w * h), out = [];
  for (let i = 0; i < w * h; i++) {
    if (seen[i] || a[i] < 0.4) continue; seen[i] = 1; const q = [i]; let x0 = w, y0 = h, x1 = 0, y1 = 0, n = 0;
    while (q.length) {
      const p = q.pop(), x = p % w, y = (p - x) / w; n++; if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; if (y >= y1) y1 = y + 1;
      const go = z => { if (!seen[z] && a[z] >= 0.4) { seen[z] = 1; q.push(z); } }; if (x > 0) go(p - 1); if (x < w - 1) go(p + 1); if (y > 0) go(p - w); if (y < h - 1) go(p + w);
    }
    out.push([x0, y0, x1, y1, n]);
  }
  return out;
}
/* windows of 34 x 40 px with ink edges in every direction: [x0, y0, x1, y1] */
function corners(g, w, h, may) {
  const out = []; for (let y = 20; y + 40 < h - 20; y += 20) for (let x = 20; x + 34 < w - 20; x += 17) {
    const o = [x, y, x + 34, y + 40]; if (!may(o)) continue; let a = 0, b = 0, c = 0; for (let q = y; q < y + 40; q++) for (let p = x; p < x + 34; p++) { const i = q * w + p, u = g[i + 1] - g[i - 1], v = g[i + w] - g[i - w]; a += u * u; b += u * v; c += v * v; }
    const e = (a + c) / 2 - Math.sqrt((a - c) * (a - c) / 4 + b * b); if (e > 4) out.push(o.concat(e));
  }
  return out;
}
const FIT = 0.7, R = 14;                                                 // FIT: below that a type can not be recognized in a copy; R: how far a type is looked for (px)
const both = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
const rms = l => l.length ? Math.sqrt(l.reduce((s, v) => s + v * v, 0) / l.length) : 0;
/* pieces: the same part of the page in every copy, roughly laid on the reference copy (pieces[0]), red channel; place: the box looked at; frame: around the
   type, or null = the type inside the place that moves most. ink: what an earlier call gave back (then nothing is aligned again).
   Returns { ink: [Uint8Array or null], frame, shift: [[dx, dy, fit] or null], own: [error of each copy], err, moves } - all in pixels of the pieces. */
function onTop(pieces, w, h, place, frame, ink) {
  const n = ink ? ink.length : pieces.length; let L;
  if (ink) L = ink.map(p => p && Float32Array.from(p, v => v / 255));
  else {
    const I = pieces.map(p => inkOf(p, w, h)), out = [[place[0] - 8, place[1] - 8, place[2] + 8, place[3] + 8]], k1 = {}, k2 = {}, A = I.map((b, i) => i ? align(I[0], b, w, h, out, null, false, k1) : [1, 0, 0, 0, 1, 0]), m = new Float32Array(w * h);
    L = I.map((b, i) => A[i] && warp(b, w, h, A[i])); const k = L.filter(Boolean).length; L.forEach(l => { if (l) for (let i = 0; i < m.length; i++) m[i] += l[i] / k; });
    L = I.map((b, i) => { const a = A[i] && align(m, b, w, h, out, A[i], true, k2); return a ? warp(b, w, h, a) : L[i]; });
  }
  const use = L.map((l, i) => l ? i : -1).filter(i => i >= 0), G = use.map(i => gauss(L[i], w, h, 1.2)), all = letters(L[use[0]], w, h).filter(o => o[4] >= 60 && o[2] - o[0] < 200 && o[3] - o[1] < 200), mid = o => [(o[0] + o[2]) / 2, (o[1] + o[3]) / 2], c0 = mid(place);
  const see = f => { const s = shiftsAt(G, w, h, f.slice(0, 4), R).d, ok = s.map(e => e[2] >= FIT); return { f: f.slice(0, 4), s, ok, far: rms([].concat(...s.filter((_, i) => ok[i]).map(e => [e[0], e[1]]))) }; };
  // what did not move: the nearest letters around the place. The error of a copy is how far they seem to have moved there
  const far = o => { const m = mid(o); return Math.hypot(m[0] - c0[0], m[1] - c0[1]); }, clear = o => o[2] < place[0] - 10 || o[0] > place[2] + 10 || o[3] < place[1] - 10 || o[1] > place[3] + 10;
  let still = all.filter(o => o[4] >= 150 && clear(o) && o[0] > 18 && o[1] > 18 && o[2] < w - 18 && o[3] < h - 18).sort((a, b) => far(a) - far(b)).slice(0, 10);
  // (music: the notes hang together with the staff lines, there are hardly any letters. Then windows around the place with corners in them, not only lines)
  if (still.length < 4) still = corners(G[0], w, h, clear).sort((a, b) => far(a) - far(b)).slice(0, 10);
  still = still.map(see); const own = new Array(n).fill(null);
  use.forEach((i, k) => { const l = still.filter(c => c.ok[k]).map(c => Math.hypot(c.s[k][0], c.s[k][1])); if (l.length > 2) own[i] = median(l); });
  const known = own.filter(v => v != null), err = known.length > 2 ? clamp(3 * median(known), 0.7, 6) : 1.5, noise = clamp(median(still.map(c => c.far)), 0.2, 3);
  if (!frame) {
    const inside = all.filter(o => { const m = mid(o); return m[0] > place[0] - 4 && m[0] < place[2] + 4 && m[1] > place[1] - 4 && m[1] < place[3] + 4; }).slice(0, 40).map(see).filter(c => c.ok.filter(Boolean).length >= 0.7 * use.length).sort((a, b) => b.far - a.far);
    if (inside.length) {
      // the letters beside it that move along (phaleiitium: "iti") belong to it
      let f = inside[0].f; const top = inside[0], along = c => { let xy = 0, xx = 0, yy = 0; use.forEach((_, k) => { if (!c.ok[k] || !top.ok[k]) return; for (const j of [0, 1]) { xy += c.s[k][j] * top.s[k][j]; xx += c.s[k][j] ** 2; yy += top.s[k][j] ** 2; } }); return xy / Math.sqrt(xx * yy + 1e-9); };
      for (let more = inside.slice(1).filter(c => c.far > 0.5 * top.far && c.far > 2 * noise && along(c) > 0.85); ;) { const k = more.findIndex(c => c.f[0] < f[2] + 14 && c.f[2] > f[0] - 14 && c.f[1] < f[3] + 14 && c.f[3] > f[1] - 14); if (k < 0) break; f = both(f, more[k].f); more.splice(k, 1); }
      frame = f;
    } else frame = place.slice(0, 4).map(Math.round);
  }
  const t = see(frame.map((v, i) => clamp(Math.round(v), 0, i & 1 ? h : w))), shift = new Array(n).fill(null); use.forEach((i, k) => { if (t.ok[k]) shift[i] = t.s[k]; });
  // (around: the frame as large as the type wanders)
  const s0 = t.s[0], X = t.s.filter((_, k) => t.ok[k]).map(e => e[0] - s0[0]), Y = t.s.filter((_, k) => t.ok[k]).map(e => e[1] - s0[1]), around = t.ok[0] ? [t.f[0] + Math.min(0, ...X), t.f[1] + Math.min(0, ...Y), t.f[2] + Math.max(0, ...X), t.f[3] + Math.max(0, ...Y)] : t.f;
  return { ink: ink || L.map(l => l && Uint8Array.from(l, v => clamp(Math.round(v * 255), 0, 255))), frame: t.f, around, shift, own, err, letters: all.map(o => o.slice(0, 4)), line: line(shift, own, err) };
}
/* The copies in a line, from the least to the farthest shift: { dir: [x, y] (where the type moves to, length 1), d: [px from the least, or null], stage: ['E' | 'M' |
   'L' | '?'], range, moves }. Which end is the early one can not be seen; taken is the end where more copies stand close together. A copy whose surroundings
   do not lie on the others (own error twice the usual one) is left out. */
function line(shift, own, err) {
  const n = shift.length, k = shift.map((s, i) => s && !(own[i] > 2 * err) ? i : -1).filter(i => i >= 0), res = { dir: [0, -1], d: new Array(n).fill(null), stage: new Array(n).fill('?'), range: 0, moves: false }; if (k.length < 3) return res;
  const mx = median(k.map(i => shift[i][0])), my = median(k.map(i => shift[i][1])); let a = 0, b = 0, c = 0; k.forEach(i => { const x = shift[i][0] - mx, y = shift[i][1] - my; a += x * x; b += x * y; c += y * y; });
  const t = 0.5 * Math.atan2(2 * b, a - c); let dir = [Math.cos(t), Math.sin(t)], v = k.map(i => shift[i][0] * dir[0] + shift[i][1] * dir[1]); const lo = Math.min(...v), hi = Math.max(...v);
  if (median(v) - lo > hi - median(v)) { dir = [-dir[0], -dir[1]]; v = v.map(x => hi - x); } else v = v.map(x => x - lo);
  k.forEach((i, j) => { res.d[i] = v[j]; }); res.dir = dir; res.range = hi - lo; res.moves = res.range >= 2.5 * err; res.stage = stages(res.d, own, err); return res;
}
/* early, middle, late (or only early and late): the cuts that leave the copies of a stage close together and few copies in doubt. In doubt ('?') is a copy that
   is closer to a copy of another stage than the measuring error. */
function stages(d, own, err) {
  const k = d.map((v, i) => v != null ? i : -1).filter(i => i >= 0).sort((a, b) => d[a] - d[b]), out = d.map(() => '?'), n = k.length; if (n < 2) return out; const v = k.map(i => d[i]); if (v[n - 1] - v[0] < 2.5 * err) return out;
  const ss = (a, b) => { let m = 0, s = 0; for (let i = a; i < b; i++) m += v[i] / (b - a); for (let i = a; i < b; i++) s += (v[i] - m) ** 2; return s; }, all = ss(0, n) || 1, of = (j, c) => j < c[0] ? 'E' : j < c[1] ? 'M' : 'L';
  const doubt = (j, c) => own[k[j]] > Math.max(err, 1) || v.some((x, q) => of(q, c) !== of(j, c) && Math.abs(x - v[j]) < err); let best = Infinity, cut = null;
  for (let i = 1; i < n; i++) for (let j = i; j < n; j++) { const c = [i, j], t = (ss(0, i) + (j > i ? ss(i, j) : 0) + ss(j, n)) / all + 0.5 * v.filter((_, q) => doubt(q, c)).length / n; if (t < best - 1e-9) { best = t; cut = c; } }
  k.forEach((i, j) => { out[i] = doubt(j, cut) ? '?' : of(j, cut); }); return out;
}

module.exports = { inkOf, gauss, warp, align, shiftOf, shiftsAt, letters, onTop, line, stages };
