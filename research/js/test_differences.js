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
const page = n => {
  const a = new Uint8Array(W * H), other = n >= 5; free.forEach(l => glyph(a, l[0], l[1], l[2]));
  word.forEach((l, i) => glyph(a, l[0] + (other ? 200 : 0), l[1], 5 + i)); glyph(a, letter[0], letter[1], other ? 6 : 5);          // ("n" and "u": the bar at the top or at the bottom)
  for (let i = 0; i < 900; i++) { const x = Math.floor(rnd() * (W - 3)), y = Math.floor(rnd() * (H - 3)); for (let q = 0; q < 2; q++) for (let p = 0; p < 2; p++) a[(y + q) * W + x + p] = 1; }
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
if (fail) { console.log(fail + ' FAILED'); process.exit(1); } console.log('DIFFERENCES CHECK OK');
