'use strict';
/* "Mark differences" (28 Dec 2026, owner: outlines should show where the copies differ, not where the alignment moved something).

   All copies of a page, laid on the same page of the reference copy, are looked at TOGETHER. Ink that bleeds, wears off or is eaten by a worm is
   different in every copy; a real change in the type splits the copies into two groups that agree within themselves. So at every place the
   copies are divided into the two groups that fit best, and the place counts when each group has at least two copies, its members are alike, and
   the groups are clearly apart. Two things are measured this way:
     - INK: how many pixels of one copy have no partner in the other (within 1 px), in a window of 26 x 26 px
     - SHIFT: how far the fine alignment had to pull a word or a note beyond the paper's bending (it hides such a shift, so the ink shows nothing)
   The groups are used to tell a difference from noise and are never shown (owner, 17 Nov 2026: the program suggests no groups).
   With fewer than four copies nothing can be told apart this way: then the largest patches of ink without a partner are given (pairOnly).

   Pictures come as packed bits (32 pixels a word), page height 3000 px. No OpenCV needed. */

const CELL = 2, WIN = 13, MINSIZE = 2, MIN_INK = 10, MIN_SHIFT = 2.4, SHIFT = 5, MAX_COPIES = 24, CLEAR = 1200;

function pack(a, W, H) {                                          // a: anything indexable, ink where > 0.5
  const R = (W + 31) >> 5, o = new Uint32Array(R * H);
  for (let y = 0; y < H; y++) for (let x = 0, p = y * W, r = y * R; x < W; x++) if (a[p + x] > 0.5) o[r + (x >> 5)] |= 1 << (x & 31);
  return o;
}
function unpack(b, W, H) { const R = (W + 31) >> 5, o = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o[y * W + x] = (b[y * R + (x >> 5)] >>> (x & 31)) & 1; return o; }
function grow(b, W, H) {                                          // one pixel wider on every side
  const R = (W + 31) >> 5, t = new Uint32Array(R * H), o = new Uint32Array(R * H);
  for (let y = 0; y < H; y++) for (let i = 0, r = y * R; i < R; i++) { const v = b[r + i]; t[r + i] = v | (v << 1) | (v >>> 1) | (i ? b[r + i - 1] >>> 31 : 0) | (i < R - 1 ? b[r + i + 1] << 31 : 0); }
  for (let y = 0; y < H; y++) for (let i = 0, r = y * R; i < R; i++) o[r + i] = t[r + i] | (y ? t[r - R + i] : 0) | (y < H - 1 ? t[r + R + i] : 0);
  return o;
}
const BITS = [0, 1, 1, 2];

/* (Tried on 28 Dec 2026 and dropped: counting only solid spots of 2 x 2 px, against uneven inking. It hides what matters most: the serif that makes
   an n of a u is a thin sliver itself; Conradus/Couradus fell from place 17 to 26.) */
/* ink of a without partner in b and the other way round, counted in windows of WIN x WIN cells (2 px); only inside the area g */
function apart(a, ga, b, gb, W, g, tmp) {
  const R = (W + 31) >> 5, cw = g.cw, ch = g.ch, T = tmp || new Uint16Array(cw * ch), out = new Uint16Array(cw * ch), h = WIN >> 1;
  T.fill(0);
  for (let j = 0; j < ch; j++) for (let k = 0; k < CELL; k++) {
    const r = ((g.cy + j) * CELL + k) * R, q = j * cw;
    for (let i = 0; i < cw;) {
      const c = g.cx + i, w = r + (c >> 4), d = (a[w] & ~gb[w]) | (b[w] & ~ga[w]); let s = c & 15;
      if (!d) { i += 16 - s; continue; }
      for (; s < 16 && i < cw; s++, i++) T[q + i] += BITS[(d >>> (s * 2)) & 3];
    }
  }
  const col = new Uint16Array(cw);
  for (let j = 0; j < h; j++) for (let i = 0; i < cw; i++) col[i] += T[j * cw + i];
  for (let j = 0; j < ch; j++) {
    if (j + h < ch) for (let i = 0, p = (j + h) * cw; i < cw; i++) col[i] += T[p + i];
    if (j - h - 1 >= 0) for (let i = 0, p = (j - h - 1) * cw; i < cw; i++) col[i] -= T[p + i];
    let s = 0; for (let i = 0; i < h && i < cw; i++) s += col[i];
    for (let i = 0; i < cw; i++) { if (i + h < cw) s += col[i + h]; if (i - h - 1 >= 0) s -= col[i - h - 1]; out[j * cw + i] = s; }
  }
  return out;
}

/* divides n copies into two groups at every cell. dist(i, j) gives the array of distances of a pair. A copy that fits neither group (blurred, a stain
   there) is left out as undecided, at most one in six. Returns per cell { v: strength, key: the group without copy 0 as bits, open: the undecided
   copies as bits }, v = 0 where the copies do not split clearly. */
function split(n, N, dist, min) {
  const G = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) G.push(dist(i, j));
  const ix = new Int32Array(n * n).fill(-1); for (let i = 0, q = 0; i < n; i++) for (let j = i + 1; j < n; j++) ix[i * n + j] = ix[j * n + i] = q++;
  const V = new Float32Array(N), K = new Uint32Array(N), O = new Uint32Array(N), g = new Float64Array(n * n), s = new Uint8Array(n), on = new Uint8Array(n), own = new Float64Array(n), oth = new Float64Array(n), LEAVE = Math.floor(n / 6);
  let m = 0, na = 0;
  const means = () => {
    na = 0; for (let i = 0; i < n; i++) if (on[i]) na += s[i];
    for (let i = 0; i < n; i++) { if (!on[i]) continue; let o = 0, t = 0; for (let j = 0; j < n; j++) if (on[j]) { if (s[j] === s[i]) o += g[i * n + j]; else t += g[i * n + j]; } const c = s[i] ? na : m - na; own[i] = o / Math.max(1, c - 1); oth[i] = t / Math.max(1, m - c); }
  };
  for (let c = 0; c < N; c++) {
    let top = 0; for (let q = 0; q < G.length; q++) if (G[q][c] > top) top = G[q][c];
    if (top < min) continue;
    for (let i = 0; i < n * n; i++) g[i] = ix[i] < 0 ? 0 : G[ix[i]][c];
    on.fill(1); m = n;
    for (let left = 0; left <= LEAVE && m >= 4; left++) {
      let a = 0, b = 0, best = -1; for (let i = 0; i < n; i++) if (on[i]) for (let j = i + 1; j < n; j++) if (on[j] && g[i * n + j] > best) { best = g[i * n + j]; a = i; b = j; }
      if (best < min) break;
      for (let i = 0; i < n; i++) s[i] = g[a * n + i] < g[b * n + i] ? 1 : 0; s[a] = 1; s[b] = 0;
      for (let r = 0; r < 3; r++) { means(); for (let i = 0; i < n; i++) if (on[i] && oth[i] < own[i]) s[i] = 1 - s[i]; }       // every copy joins the group it is nearer to
      means();
      let bt = 0, sum = 0, low = 9, w = 0; for (let i = 0; i < n; i++) if (on[i]) { const q = (oth[i] - own[i]) / (Math.max(oth[i], own[i]) + 2); sum += q; if (q < low) { low = q; w = i; } for (let j = 0; j < n; j++) if (on[j] && s[i] !== s[j]) bt += g[i * n + j]; }
      if (Math.min(na, m - na) >= MINSIZE && (bt /= 2 * na * (m - na)) >= min && sum / m >= 0.7 && low >= 0.3) {
        let k = 0, o = 0, f = on.indexOf(1); for (let i = 0; i < n; i++) { if (!on[i]) o |= 1 << i; else if (s[i] !== s[f]) k |= 1 << i; }
        V[c] = bt * sum / m * m / n; K[c] = k >>> 0; O[c] = o >>> 0; break;
      }
      const few = na * 2 <= m ? 1 : 0;                                      // the undecided one: a copy that stands alone against all others (a stain), else the one that fits worst
      if (Math.min(na, m - na) === 1) for (let i = 0; i < n; i++) if (on[i] && s[i] === few) w = i;
      on[w] = 0; m--;
    }
  }
  return { v: V, key: K, open: O, n };
}

/* neighboring cells that split the copies the same way become one place, from the strongest cell on: { b: box in px, v: strength, n: size, key, open } */
function places(r, cw, ch, cx, cy, cell, dx, dy, padX, padY, minCells) {
  const seen = new Uint8Array(cw * ch), out = [], seeds = []; for (let k = 0; k < seen.length; k++) if (r.v[k]) seeds.push(k); seeds.sort((a, b) => r.v[b] - r.v[a]);
  for (const k0 of seeds) {
    if (seen[k0]) continue;
    const st = [k0], key = r.key[k0], open = r.open[k0]; seen[k0] = 1; let X0 = 1e9, Y0 = 1e9, X1 = -1, Y1 = -1, n = 0;
    const alike = q => { const d = (r.key[q] ^ key) & ~(open | r.open[q]); return d === 0 || d === FULL(r.n) - ((open | r.open[q]) & FULL(r.n)); };       // (the same two groups, whichever of them holds the first copy)
    while (st.length) {
      const k = st.pop(), i = k % cw, j = (k - i) / cw; n++;
      if (i < X0) X0 = i; if (i > X1) X1 = i; if (j < Y0) Y0 = j; if (j > Y1) Y1 = j;
      for (let b = Math.max(0, j - dy); b <= Math.min(ch - 1, j + dy); b++) for (let a = Math.max(0, i - dx); a <= Math.min(cw - 1, i + dx); a++) { const q = b * cw + a; if (!seen[q] && r.v[q] && alike(q)) { seen[q] = 1; st.push(q); } }
    }
    if (n >= minCells) out.push({ b: [(cx + X0) * cell - padX, (cy + Y0) * cell - padY, (cx + X1 + 1) * cell + padX, (cy + Y1 + 1) * cell + padY], v: r.v[k0], n, key, open });
  }
  return out;
}
const FULL = n => 2 ** n - 1;

/* copies: [{ bits, shift: Float32Array | null }] (the first one is the reference copy; shift: see shiftField), box: printed area in px.
   Returns the places of the page: { b, v, n, key, open, kind: 'ink' | 'shift' }, key = bits of the copies of one side, open = bits of the undecided ones. */
function pagePlaces(copies, W, H, box, noLines) {
  const n = copies.length, m = 12, x0 = Math.max(0, box[0] + m), y0 = Math.max(0, box[1] + m), x1 = Math.min(W, box[2] - m), y1 = Math.min(H, box[3] - m);
  const g = { cx: Math.ceil(x0 / CELL), cy: Math.ceil(y0 / CELL) }; g.cw = Math.max(1, Math.floor(x1 / CELL) - g.cx); g.ch = Math.max(1, Math.floor(y1 / CELL) - g.cy);
  if (n < 4 || n > MAX_COPIES) return [];
  const big = copies.map(c => grow(c.bits, W, H)), tmp = new Uint16Array(g.cw * g.ch);
  const ink = split(n, g.cw * g.ch, (i, j) => apart(copies[i].bits, big[i], copies[j].bits, big[j], W, g, tmp), MIN_INK);
  let out = places(ink, g.cw, g.ch, g.cx, g.cy, CELL, 12, 2, 11, 1, 6).map(p => ({ b: p.b, v: p.v, n: p.n, key: p.key, open: p.open, kind: 'ink' }));
  // shifts: only with the copies whose alignment holds the paper's bending apart (aligned since 0.20.0)
  const with_ = []; copies.forEach((c, i) => { if (i === 0 || c.shift) with_.push(i); });
  if (noLines && with_.length >= 4) {
    const S = 12, sw = Math.ceil(W / S), sh = Math.ceil(H / S), dens = new Uint16Array(sw * sh), N = sw * sh;
    for (let y = Math.max(0, y0); y < y1; y++) for (let x = Math.max(0, x0); x < x1; x++) if (noLines[y * W + x]) dens[Math.floor(y / S) * sw + Math.floor(x / S)]++;
    const f = with_.map(i => i ? copies[i].shift : new Float32Array(2 * N));
    const r = split(with_.length, N, (i, j) => { const o = new Float32Array(N), a = f[i], b = f[j]; for (let k = 0; k < N; k++) if (dens[k] >= 8) o[k] = SHIFT * Math.hypot(a[2 * k] - b[2 * k], a[2 * k + 1] - b[2 * k + 1]); return o; }, MIN_SHIFT * SHIFT);
    places(r, sw, sh, 0, 0, S, 2, 1, 0, 0, 3).forEach(p => {
      let a = 0; for (let y = p.b[1]; y < Math.min(H, p.b[3]); y++) for (let x = p.b[0]; x < Math.min(W, p.b[2]); x++) a += noLines[y * W + x];
      if (a < 150 || a < 0.1 * (p.b[2] - p.b[0]) * (p.b[3] - p.b[1]) || p.b[3] - p.b[1] < 2 * S) return;                     // (a sliver of a staff line, not a word or a note)
      let key = 0, open = FULL(n); with_.forEach((i, q) => { if (p.key >>> q & 1) key |= 1 << i; if (!(p.open >>> q & 1)) open &= ~(1 << i); });
      out.push({ b: p.b, v: p.v, n: p.n * 36, key: key >>> 0, open: open >>> 0, kind: 'shift' });
    });
  }
  return out;
}

/* how far the fine alignment moved every 12 x 12 px of the page beyond the paper's smooth bending: [dx, dy, ...]; map: stored_movement.js, sm: smooth_field.js */
function shiftField(map, sm, W, H, smoothAt) {
  if (!map || !sm) return null;
  const S = 12, sw = Math.ceil(W / S), sh = Math.ceil(H / S), o = new Float32Array(2 * sw * sh), a = [], b = [];
  for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) {
    const p = smoothAt(sm, Math.min(W - 1, i * S + 6), Math.min(H - 1, j * S + 6)); a.length = b.length = 0;
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) { const c = i * 3 + x, r = j * 3 + y; if (c >= map.cols || r >= map.rows) continue; const k = r * map.cols + c; if (map.dx[k] === -32768) continue; a.push(map.dx[k] / 16); b.push(map.dy[k] / 16); }
    if (a.length < 5) continue;
    a.sort((x, y) => x - y); b.sort((x, y) => x - y); o[2 * (j * sw + i)] = a[a.length >> 1] - p[0]; o[2 * (j * sw + i) + 1] = b[b.length >> 1] - p[1];
  }
  return o;
}

/* the outlines for two copies (a, b: their numbers in "copies"): the places where they stand on different sides, close ones joined, strongest first */
function pairOutlines(pl, a, b, dx = 46, dy = 14) {
  const side = (p, i) => p.key >>> i & 1, B = pl.filter(p => !(p.open >>> a & 1) && !(p.open >>> b & 1) && side(p, a) !== side(p, b)).map(p => ({ b: p.b.slice(), v: p.v, n: p.n }));
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < B.length && !again; i++) for (let j = i + 1; j < B.length; j++) {
      const p = B[i].b, q = B[j].b;
      if (p[0] - dx < q[2] && q[0] - dx < p[2] && p[1] - dy < q[3] && q[1] - dy < p[3]) { B[i] = { b: [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])], v: Math.max(B[i].v, B[j].v), n: B[i].n + B[j].n }; B.splice(j, 1); again = true; break; }
    }
  }
  /* clear: on the four pages tested (Melopoiae p. 2; Liber ff. 212r, 213r, 214r; 12 or 13 copies) every word or note that is missing or stands
     elsewhere scored above 1900, and everything else, changed single letters among it, below 800 */
  return B.map(p => Object.assign(p, { score: p.v * Math.log(1 + p.n) })).map(p => Object.assign(p, { clear: p.score > CLEAR })).sort((p, q) => q.score - p.score);
}

/* two copies alone: patches of ink without a partner, largest first (stains and wormholes are among them; single letters are not found this way) */
function pairOnly(a, b, W, H, box, min = 150) {
  const ga = grow(a, W, H), gb = grow(b, W, H), m = 12, x0 = Math.max(0, box[0] + m), y0 = Math.max(0, box[1] + m), x1 = Math.min(W, box[2] - m), y1 = Math.min(H, box[3] - m), R = (W + 31) >> 5;
  const cw = Math.ceil(W / 4), ch = Math.ceil(H / 4), n = new Uint16Array(cw * ch);
  for (let y = y0; y < y1; y++) for (let i = 0; i < R; i++) { let d = (a[y * R + i] & ~gb[y * R + i]) | (b[y * R + i] & ~ga[y * R + i]); while (d) { const q = 31 - Math.clz32(d); d &= ~(1 << q); const x = i * 32 + q; if (x >= x0 && x < x1) n[(y >> 2) * cw + (x >> 2)]++; } }
  const lab = new Uint8Array(cw * ch), out = [];
  for (let k0 = 0; k0 < n.length; k0++) {
    if (!n[k0] || lab[k0]) continue;
    const st = [k0]; lab[k0] = 1; let X0 = 1e9, Y0 = 1e9, X1 = -1, Y1 = -1, s = 0;
    while (st.length) {
      const k = st.pop(), i = k % cw, j = (k - i) / cw; s += n[k];
      if (i < X0) X0 = i; if (i > X1) X1 = i; if (j < Y0) Y0 = j; if (j > Y1) Y1 = j;
      for (let q = Math.max(0, j - 2); q <= Math.min(ch - 1, j + 2); q++) for (let p = Math.max(0, i - 6); p <= Math.min(cw - 1, i + 6); p++) { const c = q * cw + p; if (n[c] && !lab[c]) { lab[c] = 1; st.push(c); } }
    }
    if (s >= min) out.push({ b: [X0 * 4, Y0 * 4, X1 * 4 + 4, Y1 * 4 + 4], v: s, n: 1 });
  }
  return out.sort((p, q) => q.v - p.v);
}

module.exports = { pack, unpack, pagePlaces, pairOutlines, pairOnly, shiftField, MAX_COPIES };
