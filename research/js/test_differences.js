'use strict';
/* Check of "Mark differences" (differences.js) with made-up pages.   node test_differences.js
   Eight copies of a page of "letters"; every copy has its own specks and one its own big blot. In copies 5 to 7 a word stands elsewhere and one letter is
   another one; copy 4 is stained where the letter stands. Exit code 1 on failure. */
const D = require('./differences');
const W = 1200, H = 1500, N = 8; let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
let fail = 0; const ok = (c, t) => { console.log((c ? '  ok   ' : '  FAILED ') + t); if (!c) fail++; };
const glyph = (a, x, y, k) => { for (let j = 0; j < 26; j++) for (let i = 0; i < 18; i++) if (i < 4 || (k & 1 && j < 4) || (k & 2 && j > 21) || (k & 4 && i > 13) || (k & 8 && j > 10 && j < 15)) a[(y + j) * W + x + i] = 1; };
const letters = []; for (let y = 100; y < 1350; y += 50) for (let x = 120; x < 1060; x += 26) if (rnd() > 0.15) letters.push([x, y, 1 + Math.floor(rnd() * 15)]);
const word = [[420, 700], [446, 700], [472, 700], [498, 700]], letter = [302, 1000], free = letters.filter(l => !(l[1] === 700 && l[0] > 380 && l[0] < 860) && !(l[1] === 1000 && Math.abs(l[0] - 302) < 5));
const page = (n, specks = 900) => {
  const a = new Uint8Array(W * H), other = n >= 5; free.forEach(l => glyph(a, l[0], l[1], l[2]));
  word.forEach((l, i) => glyph(a, l[0] + (other ? 200 : 0), l[1], 5 + i)); glyph(a, letter[0], letter[1], other ? 6 : 5);          // ("n" and "u": the bar at the top or at the bottom)
  for (let i = 0; i < specks; i++) { const x = Math.floor(rnd() * (W - 3)), y = Math.floor(rnd() * (H - 3)); for (let q = 0; q < 2; q++) for (let p = 0; p < 2; p++) a[(y + q) * W + x + p] = 1; }
  if (n === 2) for (let y = 380; y < 440; y++) for (let x = 600; x < 660; x++) a[y * W + x] = 1;                                                 // a blot in one copy only
  if (n === 4) for (let y = 995; y < 1030; y++) for (let x = 306; x < 316; x++) a[y * W + x] = 1;                                                // a stain over the letter
  return a;
};
const raw = Array.from({ length: N }, (_, n) => page(n)), copies = raw.map(a => ({ bits: D.pack(a, W, H), shift: null })), box = [100, 80, 1100, 1400];
ok(D.unpack(copies[3].bits, W, H).every((v, i) => v === raw[3][i]), 'packed and unpacked: the same picture');
const pl = D.pagePlaces(copies, W, H, box), at = (l, x, y) => l.findIndex(o => o.b[0] <= x && x <= o.b[2] && o.b[1] <= y && y <= o.b[3]);
const l = D.pairOutlines(pl, 0, 6); console.log('  copies 1 and 7: ' + l.length + ' outlines, scores ' + l.slice(0, 6).map(o => Math.round(o.score) + ' at ' + o.b).join('; '));
ok([at(l, 460, 712), at(l, 660, 712)].sort().join() === '0,1' && l[0].clear && l[1].clear, 'the word that stands elsewhere: the first two outlines (where it stands in each), both clear');
ok(at(l, 311, 1012) >= 0 && at(l, 311, 1012) < 4 && !l[at(l, 311, 1012)].clear, 'the changed letter is among the first four, though one copy is stained there');
ok(at(l, 630, 410) < 0 && at(D.pairOutlines(pl, 0, 2), 630, 410) < 0, 'the blot of a single copy is not outlined');
ok(!D.pairOutlines(pl, 0, 3).some(o => o.clear) && at(D.pairOutlines(pl, 0, 3), 311, 1012) < 0, 'two copies with the same text: no clear outline');
ok(at(D.pairOutlines(pl, 0, 4), 311, 1012) < 0, 'nothing is claimed for the stained copy');
ok(D.pagePlaces(copies.slice(0, 3), W, H, box).length === 0, 'fewer than four copies: nothing');
const two = D.pairOnly(copies[2].bits, copies[6].bits, W, H, box); ok(at(two, 460, 712) >= 0 && at(two, 630, 410) >= 0, 'two copies alone: the word, but the blot as well');
// a shift that the alignment took out (the ink shows nothing): found from the movement
const S = 12, sw = Math.ceil(W / S), sh = Math.ceil(H / S), sf = raw.map((_, n) => { const f = new Float32Array(2 * sw * sh); for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) { f[2 * (j * sw + i)] = 0.6 * Math.sin(n + i / 9) + (n >= 5 && i >= 60 && i < 70 && j >= 25 && j < 28 ? 4 : 0); } return f; });
const p2 = D.pagePlaces(copies.map((c, n) => ({ bits: c.bits, shift: n ? sf[n] : null })), W, H, box, raw[0]); ok(p2.some(p => p.kind === 'shift' && at([p], 780, 318) === 0) && p2.filter(p => p.kind === 'shift').length === 1, 'a word pulled into place by the alignment in three copies is found');
// --- one place: which copies look alike? (sortPlace, checkPlace)
const cw = copies.map(c => ({ bits: c.bits, weight: D.strokeWeight(c.bits, W, H) })), g = (r, k) => r.groups && r.groups.map((x, i) => x === k ? i : -1).filter(i => i >= 0).join();
const two_ = (r, a) => r.groups && (g(r, 0) === a || g(r, 1) === a), b1 = [280, 980, 345, 1045], b2 = [400, 690, 760, 740];
const s1 = D.sortPlace(cw, W, H, b1), s2 = D.sortPlace(cw, W, H, b2);
ok(two_(s1, '5,6,7') && s1.groups[4] !== s1.groups[5], 'the changed letter: copies 6 to 8 against the others (the stained one not sure or with the others): ' + s1.groups);
ok(two_(s2, '5,6,7') && !s2.groups.includes(-1) && !s2.further, 'the word that stands elsewhere: all eight copies are placed');
ok([[600, 380], [150, 150], [900, 1200], [500, 500], [760, 900], [200, 640]].every(([x, y]) => !D.sortPlace(cw, W, H, [x, y, x + 90, y + 50]).groups), 'no groups where nothing differs, not at the blot of one copy either');
const fat = Array.from({ length: 8 }, (_, n) => page([0, 1, 3][n % 3], 250)).map((a, n) => { if (n < 5) return a;           // (eight copies with the same text)
  const o = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 1; x < W; x++) o[y * W + x] = a[y * W + x] | a[y * W + x - 1] | (x > 1 ? a[y * W + x - 2] : 0); return o; }).map(a => { const b = D.pack(a, W, H); return { bits: b, weight: D.strokeWeight(b, W, H) }; });
ok(fat[6].weight > 1.2 * fat[1].weight && [[150, 150], [900, 1200], [500, 500], [760, 900]].every(([x, y]) => { const r = D.sortPlace(fat, W, H, [x, y, x + 90, y + 50]); return !r.groups; }), 'copies that are only inked more heavily are no group');
const dot = raw.map((a, n) => { const o = a.slice(); if (n >= 6) for (let y = 716; y < 727; y++) for (let x = 724; x < 735; x++) o[y * W + x] = 1; return o; }), more = [raw[5], raw[6]].map((a, k) => { const o = a.slice(); if (k) for (let y = 716; y < 727; y++) for (let x = 724; x < 735; x++) o[y * W + x] = 1; return o; });
const c3 = dot.concat(more).map(a => { const b = D.pack(a, W, H); return { bits: b, weight: D.strokeWeight(b, W, H) }; }), s3 = D.sortPlace(c3, W, H, [600, 690, 760, 740]);
ok(two_(s3, '5,6,7,8,9') && s3.further && [s3.further.join()].every(f => f === '5,8' || f === '6,7,9'), 'a third version inside a group (the word with a dot in copies 7, 8 and 10): ' + JSON.stringify(s3.further));
const L8 = 'AAAAABBB'.split(''), wrong = i => { const l = L8.slice(); l[i] = l[i] === 'A' ? 'B' : 'A'; return l; };
ok(!D.checkPlace(cw, W, H, b2, L8).length && !D.checkPlace(cw, W, H, b1, L8.map((x, i) => i === 4 ? null : x)).length, 'right groups: no doubt');
ok([0, 2, 5, 7].every(i => { const r = D.checkPlace(cw, W, H, b2, wrong(i)); return r.length === 1 && r[0].i === i && r[0].like === L8[i]; }), 'one copy in the wrong group is found');
ok(D.deviants(['A', 'A', 'B', 'B', 'C', 'C'], [0, 0, 1, 1, 1, 1]).length === 0 && D.deviants(['A', 'A', 'A', 'B', 'B', 'B'], ['x', 'x', 'y', 'y', 'y', 'y']).join() === '2' && D.sortPlace(cw.slice(0, 3), W, H, b2).groups === null, 'a group divided further is no contradiction; fewer than four copies: no groups');
if (fail) { console.log(fail + ' FAILED'); process.exit(1); } console.log('DIFFERENCES CHECK OK');
