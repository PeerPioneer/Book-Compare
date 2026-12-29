'use strict';
/* Check of "on top of each other" and of types that drift (stack.js) with a made-up place.   node test_stack.js
   Eight copies of a few lines of "letters", every copy a little turned, stretched and shifted, inked and specked differently. One letter stands a little higher from
   copy to copy; one copy is stained beside it. Exit code 1 on failure. */
const S = require('./stack');
const w = 520, h = 400, N = 8; let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
let fail = 0; const ok = (c, t) => { console.log((c ? '  ok   ' : '  FAILED ') + t); if (!c) fail++; };
const line = []; for (let y = 22; y < h - 30; y += 46) for (let x = 14; x < w - 24; x += 26) line.push([x, y, 1 + Math.floor(rnd() * 15)]);
const T = line.findIndex(l => l[1] === 206 && Math.abs(l[0] - 248) < 14), UP = [0, 0.4, 0.8, 1.1, 3.4, 4.2, 6.8, 7.2];
const inside = (l, x, y) => { const u = x - l[0], v = y - l[1], k = l[2]; return u >= 0 && u < 18 && v >= 0 && v < 26 && (u < 4 || (k & 1 && v < 4) || (k & 2 && v > 21) || (k & 4 && u > 13) || (k & 8 && v > 10 && v < 15)); };
// a copy: every pixel from 3 x 3 points of the page (so that shifts of a part of a pixel show)
const copy = (n, up) => {
  const a = (rnd() - 0.5) * 0.02, sx = 1 + (rnd() - 0.5) * 0.016, sy = 1 + (rnd() - 0.5) * 0.016, dx = (rnd() - 0.5) * 6, dy = (rnd() - 0.5) * 6, o = new Uint8Array(w * h), dark = 60 + 70 * rnd(), paper = 225 + 20 * rnd(), specks = Array.from({ length: 25 }, () => [rnd() * w, rnd() * h]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const u = x + (i + 0.5) / 3 - w / 2, v = y + (j + 0.5) / 3 - h / 2, X = sx * u - a * v + w / 2 + dx, Y = a * u + sy * v + h / 2 + dy; for (const q of near(X, Y)) if (inside(q === T ? [line[T][0], line[T][1] - up, line[T][2]] : line[q], X, Y)) { s++; break; } }
    if (specks.some(p => Math.hypot(p[0] - x, p[1] - y) < 2) || (n === 2 && Math.hypot(x - 300, y - 232) < 9)) s = 9;
    o[y * w + x] = paper - (paper - dark) * s / 9 + (rnd() - 0.5) * 14;
  }
  return o;
};
const grid = new Map(); line.forEach((l, i) => { for (let y = Math.floor((l[1] - 9) / 20); y <= Math.floor((l[1] + 26) / 20); y++) for (let x = Math.floor(l[0] / 20); x <= Math.floor((l[0] + 18) / 20); x++) { const k = y * 1000 + x; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } });
const near = (x, y) => grid.get(Math.floor(y / 20) * 1000 + Math.floor(x / 20)) || [];
const t0 = Date.now(), P = UP.map((u, n) => copy(n, u)), place = [215, 180, 305, 250], r = S.onTop(P, w, h, place), f = r.frame, l = r.line; console.log('  ' + (Date.now() - t0) + ' ms, frame ' + f + ', error ' + r.err.toFixed(2) + ' px, range ' + l.range.toFixed(2));
ok(Math.abs(f[0] - line[T][0]) < 6 && Math.abs(f[2] - line[T][0] - 18) < 6 && f[3] - f[1] < 34, 'the letter that drifts is found without being told');
ok(l.moves && l.dir[1] < -0.95 && UP.every((u, i) => Math.abs(l.d[i] - u) < 0.6), 'how far it moved, in every copy (error below 0.6 px): ' + l.d.map((d, i) => (d - UP[i]).toFixed(2)));
ok(l.stage.join('') === 'EEEEMMLL', 'early, middle and late: ' + l.stage.join(''));
const mean = new Float32Array(w * h); r.ink.forEach(a => a.forEach((v, i) => { mean[i] += v / N; })); const sharp = r.ink.map(a => { let s = 0, n = 0; for (let i = 0; i < a.length; i++) { const x = i % w, y = (i - x) / w; if (x < 30 || y < 30 || x > w - 30 || y > h - 30 || (x > 205 && x < 315 && y > 170 && y < 260)) continue; if (mean[i] > 200 || mean[i] < 40) { n++; if (Math.abs(a[i] - mean[i]) > 110) s++; } } return s / n; });
ok(Math.max(...sharp) < 0.01, 'everything around it lies exactly on each other: at most ' + (100 * Math.max(...sharp)).toFixed(2) + ' % of the pixels differ');
const again = S.onTop(null, w, h, place, null, r.ink); ok(again.line.stage.join('') === 'EEEEMMLL' && again.frame.every((v, i) => Math.abs(v - f[i]) <= 1), 'measured again from the pieces that were laid on each other: ' + again.line.stage.join('') + ' ' + again.frame);
const other = line.findIndex(q => q[1] === 206 && q[0] - line[T][0] === 52), o = line[other], still = S.onTop(null, w, h, place, [o[0] - 2, o[1] - 2, o[0] + 20, o[1] + 28], r.ink); ok(!still.line.moves && still.line.stage.every(s => s === '?'), 'a letter that did not move: nothing is claimed (range ' + still.line.range.toFixed(2) + ' px)');
ok(S.stages([0, 0.2, 5, 5.3], [0.3, 0.3, 0.3, 0.3], 1).join('') === 'EELL' && S.stages([0, 0.2, 5, null], [0.3, 0.3, 0.3, 0.3], 1).join('') === 'EEL?' && S.stages([0, 0.5, 1, 1.4], [0.3, 0.3, 0.3, 0.3], 1).join('') === '????' && S.stages([0, 0.2, 5, 5.3], [0.3, 3, 0.3, 0.3], 1).join('') === 'E?LL', 'two stages, a copy that could not be measured, too small a shift, a copy that does not lie well');
if (fail) { console.log(fail + ' FAILED'); process.exit(1); } console.log('ON TOP CHECK OK');
