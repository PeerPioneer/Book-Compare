'use strict';
/* "Mark differences" (28 Dec 2026, owner: outlines should show where the copies differ, not where the alignment moved something).

   All copies of a page, laid on the same page of the reference copy, are looked at TOGETHER. Ink that bleeds, wears off or is eaten by a worm is
   different in every copy; a real change in the type splits the copies into two groups that agree within themselves. So at every place the
   copies are divided into the two groups that fit best, and the place counts when each group has at least two copies, its members are alike, and
   the groups are clearly apart. Two things are measured this way:
     - INK: how many pixels of one copy have no partner in the other (within 1 px), in a window of 26 x 26 px
     - SHIFT: how far the fine alignment had to pull a word or a note beyond the paper's bending (it hides such a shift, so the ink shows nothing)
   The groups are used to tell a difference from noise; they are not shown with the outlines. (What the user sees as suggested groups is worked out anew
   for the one place he looks at: sortPlace below.)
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
   there) is left out as undecided, at most one in six (leave: another number). Returns per cell { v: strength, key: the group without copy 0 as bits, open: the undecided
   copies as bits }, v = 0 where the copies do not split clearly. */
function split(n, N, dist, min, leave) {
  const G = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) G.push(dist(i, j));
  const ix = new Int32Array(n * n).fill(-1); for (let i = 0, q = 0; i < n; i++) for (let j = i + 1; j < n; j++) ix[i * n + j] = ix[j * n + i] = q++;
  const V = new Float32Array(N), K = new Uint32Array(N), O = new Uint32Array(N), g = new Float64Array(n * n), s = new Uint8Array(n), on = new Uint8Array(n), own = new Float64Array(n), oth = new Float64Array(n), LEAVE = leave == null ? Math.floor(n / 6) : leave;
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
  const side = (p, i) => p.key >>> i & 1, B = pl.filter(p => !(p.open >>> a & 1) && !(p.open >>> b & 1) && side(p, a) !== side(p, b)).map(p => ({ b: p.b.slice(), v: p.v, n: p.n, top: p.v * Math.log(1 + p.n), key: p.key, open: p.open }));
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < B.length && !again; i++) for (let j = i + 1; j < B.length; j++) {
      const p = B[i].b, q = B[j].b;
      if (p[0] - dx < q[2] && q[0] - dx < p[2] && p[1] - dy < q[3] && q[1] - dy < p[3]) { const t = B[i].top >= B[j].top ? B[i] : B[j]; B[i] = { b: [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])], v: Math.max(B[i].v, B[j].v), n: B[i].n + B[j].n, top: t.top, key: t.key, open: t.open }; B.splice(j, 1); again = true; break; }
    }
  }
  /* key, open: how the strongest place in the outline splits the copies (js/differences.js compares it with the user's groups) */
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

/* ---------------------------------------------------------------- one place: which copies look alike? (owner, 29 Dec 2026)

   sortPlace suggests groups for one place of the page (js/findings.js shows them, the user confirms or changes them). The same two-group test as
   above is made at every spot of the place, with two changes: small shifts of the print (up to 6 px) are forgiven, because a word that was stamped
   in by hand never sits in quite the same spot; and the spots vote, so that one stain does not decide.
   - sure: a real change dominates its place (share) or is large (v). A split that only follows how thickly the copies are inked - the heavier
     copies have more ink there and nothing else - is not sure, and then no groups are suggested. Measured on Melopoiae p. 2 and Liber ff. 212r, 213r,
     214r (13 copies each): groups for 10 of 12 known differences, 0 to 2 copies there not sure, none wrong; at 100 random places without a known one
     groups for one. (In the program itself one copy is wrong on f. 214r: US-CA, where the smear of the erased note looks like the note)
   - further: a part of one group (two copies or more) that differs from the rest of it: perhaps a third version (Liber f. 213r: "lis" / "lis." /
     nothing). Found there with outlines of five sizes, and at none of the other known differences
   checkPlace looks at groups the user has given: which copies look more like another group than like their own? (one copy put into the wrong group on
   purpose: found in 123 of 126 cases at those 10 differences, no false alarm there) */
const PLACE = { SHIFT: 6, STEP: 3, BIG: 200, SHARE: 0.5, SUM: 500, INNER: 60 };

/* how heavily a copy is inked: ink per pixel of outline, over the whole page */
function strokeWeight(b, W, H) {
  const R = (W + 31) >> 5, cnt = v => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
  let n = 0, e = 0;
  for (let y = 1; y < H - 1; y++) for (let i = 0, r = y * R; i < R; i++) {
    const v = b[r + i]; if (!v) continue;
    const l = (v << 1) | (i ? b[r + i - 1] >>> 31 : 0), q = (v >>> 1) | (i < R - 1 ? b[r + i + 1] << 31 : 0);
    n += cnt(v); e += cnt(v & ~(l & q & b[r - R + i] & b[r + R + i]));
  }
  return e ? n / e : 0;
}
/* the place cut out of every copy, with a margin; places of more than 40000 px at half size (enough for whole lines) */
function cutPlace(copies, W, H, box) {
  const gx = Math.max(0, 65 - (box[2] - box[0]) / 2), gy = Math.max(0, 40 - (box[3] - box[1]) / 2); box = [box[0] - gx, box[1] - gy, box[2] + gx, box[3] + gy];     // (never smaller than 130 x 80 px)
  const f = (box[2] - box[0]) * (box[3] - box[1]) > 40000 ? 2 : 1, m = 24 / f, x0 = Math.floor(box[0] / f), y0 = Math.floor(box[1] / f), w = Math.max(1, Math.ceil(box[2] / f) - x0) + 2 * m, h = Math.max(1, Math.ceil(box[3] / f) - y0) + 2 * m, R = (W + 31) >> 5;
  const A = copies.map(c => {
    const o = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) { const X = (x0 - m + x) * f + i, Y = (y0 - m + y) * f + j; if (X >= 0 && Y >= 0 && X < W && Y < H && (c.bits[Y * R + (X >> 5)] >>> (X & 31)) & 1) o[y * w + x] = 1; }
    return o;
  });
  const G = A.map(a => { const o = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[y * w + x]) for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) o[j * w + i] = 1; return o; });
  return { A, G, w, h, m, f, r: 13 / f };
}
/* unmatched ink of two copies in the window around every spot (every STEP px inside the place), at the small shift that suits the spot best */
function placeDist(P, spots, i, j, shift) {
  const { A, G, w, h, f, r } = P, S = new Int32Array((w + 1) * (h + 1)), out = new Float32Array(spots.length).fill(1e9), a = A[i], b = A[j], ga = G[i], gb = G[j], st = PLACE.STEP, lim = Math.round((shift || PLACE.SHIFT) / f / (st / f > 1 ? st / f : 1));
  for (let dy = -lim; dy <= lim; dy++) for (let dx = -lim; dx <= lim; dx++) {
    const sx = Math.round(dx * st / f), sy = Math.round(dy * st / f);
    for (let y = 0; y < h; y++) {
      let s = 0; const Y = y + sy, in_ = Y >= 0 && Y < h;
      for (let x = 0; x < w; x++) { const k = y * w + x, X = x + sx, q = in_ && X >= 0 && X < w ? Y * w + X : -1; s += (a[k] && !(q >= 0 && gb[q]) ? 1 : 0) + (q >= 0 && b[q] && !ga[k] ? 1 : 0); S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + s; }
    }
    for (let c = 0; c < spots.length; c++) { const x = spots[c][0], y = spots[c][1], x0 = Math.max(0, x - r | 0), x1 = Math.min(w, x + r | 0), y0 = Math.max(0, y - r | 0) * (w + 1), y1 = Math.min(h, y + r | 0) * (w + 1), v = (S[y1 + x1] - S[y0 + x1] - S[y1 + x0] + S[y0 + x0]) * f * f; if (v < out[c]) out[c] = v; }
  }
  return out;
}
function placeAll(copies, W, H, box, shift) {
  const P = cutPlace(copies, W, H, box), n = copies.length, spots = [], st = Math.max(1, Math.round(PLACE.STEP / P.f)), D = [];
  for (let y = P.m; y < P.h - P.m; y += st) for (let x = P.m; x < P.w - P.m; x += st) spots.push([x, y]);
  for (let i = 0; i < n; i++) { D.push([]); for (let j = 0; j < i; j++) D[i][j] = D[j][i] = placeDist(P, spots, i, j, shift); }
  return { P, spots, D, n };
}
/* copies: [{ bits, weight }], box in px. Returns { groups: [0 | 1 | -1 (not sure), ...] or null, further: [copies] or null, v, share, sum } */
function sortPlace(copies, W, H, box, L, inner, quick) {
  const n = copies.length; if (n < 4 || n > MAX_COPIES) return { groups: null };
  L = L || placeAll(copies, W, H, box); const f = L.P.f, r = split(n, L.spots.length, (i, j) => L.D[i][j], MIN_INK, Math.floor(n / 4));
  const vote = ok => { const at = new Map(); let tot = 0; for (let c = 0; c < L.spots.length; c++) { if (!r.v[c] || !ok(c)) continue; const k = r.key[c] + '|' + r.open[c], e = at.get(k) || { key: r.key[c], open: r.open[c], v: 0, sum: 0, c }; if (r.v[c] > e.v) { e.v = r.v[c]; e.c = c; } e.sum += r.v[c]; tot += r.v[c]; at.set(k, e); } return { l: [...at.values()].sort((p, q) => q.sum - p.sum), tot }; };
  // Inside a group, votes that agree wherever both are decided count together, and the strongest of them stands for all. (Not for the first question:
  // tried on 29 Dec 2026, and half of the random places without a difference got groups.)
  const full = FULL(n), side1 = (e, q) => { const d = ~(e.open | q.open) & full, x = (e.key ^ q.key) & d; return x === 0 ? 0 : x === d ? 1 : -1; };                 // 0: the same sides, 1: the same with the sides swapped, -1: another split
  const join = v => {
    if (!inner || !v.l.length) { v.l.forEach(e => { e.all = e.sum; }); return v; }
    const add = v.l.map(e => { const go = v.l.filter(q => side1(e, q) >= 0); return { all: go.reduce((p, q) => p + q.sum, 0), v: Math.max(...go.map(q => q.v)), go }; }), top = Math.max(...add.map(a => a.all));
    let k = -1; add.forEach((a, i) => { if (a.all >= 0.9 * top && (k < 0 || v.l[i].sum > v.l[k].sum)) k = i; });
    const e = Object.assign({}, v.l[k], { all: add[k].all, v: add[k].v });
    for (let i = 0; i < n; i++) if (e.open >>> i & 1) { let t = 0; for (const q of add[k].go) if (!(q.open >>> i & 1)) t += ((q.key >>> i & 1) === side1(v.l[k], q) ? -1 : 1) * q.sum; if (t) { e.open &= ~(1 << i); if (t > 0) e.key |= 1 << i; else e.key &= ~(1 << i); } }
    return { l: [e], tot: v.tot };
  };
  let all = join(vote(() => true)).l; if (!all.length) return { groups: null };
  // (only what lies around the strongest spot of the winner votes, so that it does not matter how large the place was marked)
  const c0 = L.spots[all[0].c], near = join(vote(c => Math.abs(L.spots[c][0] - c0[0]) * f <= 65 && Math.abs(L.spots[c][1] - c0[1]) * f <= 40)); all = near.l;
  const e = all[0], tot = near.tot, g = copies.map((c, i) => e.open >>> i & 1 ? -1 : e.key >>> i & 1), of = k => g.map((x, i) => x === k ? i : -1).filter(i => i >= 0);
  const one = of(1).length <= of(0).length ? 1 : 0, small = of(one), large = of(1 - one);
  // does the split only follow the ink? (more ink nearly only on one side, and that side holds the heavier copies)
  let more = 0, less = 0, heavy = 0; const { A, G, w, h } = L.P, x0 = Math.max(0, c0[0] - 65 / f | 0), x1 = Math.min(w, c0[0] + 65 / f | 0), y0 = Math.max(0, c0[1] - 40 / f | 0), y1 = Math.min(h, c0[1] + 40 / f | 0);
  for (const i of small) for (const j of large) { heavy += copies[i].weight > copies[j].weight ? 1 : 0; for (let y = y0; y < y1; y++) for (let k = y * w + x0, z = y * w + x1; k < z; k++) { if (A[i][k] && !G[j][k]) more++; if (A[j][k] && !G[i][k]) less++; } }
  heavy /= small.length * large.length;
  const share = e.all / tot, sum = e.all * f * f, side = Math.max(more, less) / Math.max(1, more + less), ink = side >= 0.8 && (more > less ? heavy >= 0.8 : heavy <= 0.2) && (share < 0.8 || side >= 0.9);
  const sure = inner ? e.v >= PLACE.INNER && share >= PLACE.SHARE && !ink : e.v >= PLACE.BIG || (share >= PLACE.SHARE && sum >= PLACE.SUM && !ink), res = { groups: sure ? g : null, further: null, v: e.v, share, sum, ink };
  // a copy that at the deciding spots is hardly nearer to its own group than to the other one: not sure (Liber f. 214r: the smear of an erased note)
  if (sure && !inner) {
    const c1 = [], sep = L.spots.map((_, c) => { let a = 0, b = 0; for (const i of small) for (const j of large) a += L.D[i][j][c]; for (const l of [small, large]) for (const i of l) for (const j of l) if (i < j) b += L.D[i][j][c]; return a / (small.length * large.length) - b / Math.max(1, (small.length * (small.length - 1) + large.length * (large.length - 1)) / 2); }), top = Math.max(...sep);
    sep.forEach((x, c) => { if (x >= 0.6 * top) c1.push(c); });
    for (const [l, o] of [[small, large], [large, small]]) for (const i of l) { let own = 0, oth = 0; for (const c of c1) { for (const j of l) if (j !== i) own += L.D[i][j][c] / Math.max(1, l.length - 1); for (const j of o) oth += L.D[i][j][c] / o.length; } if (l.length > 1 && (oth - own) / (Math.max(oth, own) + 1) < 0.3) g[i] = -1; }
    if (of(0).length < 2 || of(1).length < 2) { res.groups = null; return res; }
  }
  // (quick: not asked; for the look at all outlines of a page)
  // the same question once more inside each group, forgiving larger shifts: only another shape counts there
  if (sure && !inner && !quick) for (const k of [0, 1]) {
    const l = of(k); if (l.length < 4 || res.further) continue;
    const q = sortPlace(l.map(i => copies[i]), W, H, box, placeAll(l.map(i => copies[i]), W, H, box, 2 * PLACE.SHIFT), true);
    if (q.groups && !q.groups.includes(-1)) { const a = l.filter((_, i) => q.groups[i] === 0), b = l.filter((_, i) => q.groups[i] === 1); res.further = a.length <= b.length ? a : b; }
  }
  return res;
}
/* two ways of grouping the same copies: which copies stand differently? groups that are only divided further in one of them are the same */
function deviants(p, q) {
  const way = (a, b) => { const m = {}; a.forEach((x, i) => { if (x == null || b[i] == null) return; const e = m[x] = m[x] || {}; (e[b[i]] = e[b[i]] || []).push(i); }); let out = []; Object.keys(m).forEach(x => { const l = Object.values(m[x]).sort((u, v) => v.length - u.length); out = out.concat(...l.slice(1)); }); return out; };
  const a = way(p, q), b = way(q, p); return a.length <= b.length ? a : b;
}
/* groups: a letter (or anything) for every copy, null = none. Returns the copies that look more like another group than like their own: [{ i, like }].
   A copy is only judged when the others are clearly apart without it, and never against what sortPlace is sure of. */
function checkPlace(copies, W, H, box, groups) {
  const n = copies.length, by = {}; groups.forEach((g, i) => { if (g != null) (by[g] = by[g] || []).push(i); });
  const names = Object.keys(by).filter(g => by[g].length >= 2); if (n > MAX_COPIES || names.length < 2) return [];
  const L = placeAll(copies, W, H, box), N = L.spots.length, out = [], pairs = []; for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (groups[i] != null && groups[j] != null) pairs.push([i, j, String(groups[i]) === String(groups[j]) ? 1 : 0]);
  const s = sortPlace(copies, W, H, box, L), my = s.groups ? s.groups.map((g, i) => g < 0 ? null : s.further && s.further.includes(i) ? 2 : g) : null, odd = my ? deviants(groups.map(g => g == null ? null : String(g)), my) : null;
  const bt = new Float64Array(N), wi = new Float64Array(N); let nb = 0, nw = 0; for (const [i, j, same] of pairs) { const d = L.D[i][j], t = same ? wi : bt; if (same) nw++; else nb++; for (let c = 0; c < N; c++) t[c] += d[c]; }
  for (let i = 0; i < n; i++) {
    if (groups[i] == null || (odd && my[i] != null && !odd.includes(i))) continue;
    const mine = String(groups[i]), rest = {}; for (const g of Object.keys(by)) rest[g] = by[g].filter(j => j !== i); if (!rest[mine].length) continue;
    const b1 = bt.slice(), w1 = wi.slice(); let b = nb, w = nw; for (const j of [].concat(...Object.values(rest))) { const d = L.D[i][j], same = String(groups[j]) === mine, t = same ? w1 : b1; if (same) w--; else b--; for (let c = 0; c < N; c++) t[c] -= d[c]; }
    if (b < 1 || w < 1) continue;
    let best = 0; const sep = c => { const x = b1[c] / b, y = w1[c] / w; return x >= MIN_INK && x >= 2 * y + 4 ? x - y : 0; }; for (let c = 0; c < N; c++) best = Math.max(best, sep(c)); if (!best) continue;
    const to = {}; for (let c = 0; c < N; c++) if (sep(c) >= 0.6 * best) for (const g of Object.keys(rest)) if (rest[g].length) { let t = 0; for (const j of rest[g]) t += L.D[i][j][c]; to[g] = (to[g] || 0) + t / rest[g].length; }
    const like = Object.keys(to).filter(g => g !== mine && rest[g].length >= 2).sort((p, q) => to[p] - to[q])[0];
    if (like != null && to[mine] > 2 * to[like] ) out.push({ i, like });
  }
  return out.length <= Math.max(2, Math.floor(n / 6)) ? out : [];                // (many at once: the picture does not show what the user went by)
}

module.exports = { pack, unpack, pagePlaces, pairOutlines, pairOnly, shiftField, strokeWeight, sortPlace, checkPlace, deviants, MAX_COPIES };
