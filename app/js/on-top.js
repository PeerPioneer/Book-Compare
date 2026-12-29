/* Book Compare - one place in several copies ON TOP OF EACH OTHER (owner, 29 Dec 2026: "It would be extremely helpful if I could superimpose several
   copies at once for this detail only. The differences are minute and it is very difficult to tell them apart ... side by side").

   js/findings.js cuts the place out of every copy and shows this picture beside its list of copies. The pieces are laid on each other exactly by what stands
   AROUND the place (research/js/stack.js, in the helper of the Compare tab), so a type that moved shows, and nothing else does.
   - Outlines: the edge of the ink of every copy shown, each copy in its color: from blue (least shift) to orange (farthest), or in the color of its group
   - Two colors: the average of two sets of copies (two groups, two stages, or single copies) in the two colors of the superimposed picture; black where both have ink
   This file only cuts, traces and draws; it knows nothing about findings. */
(function () {
  'use strict';
  var LEVELS = [50, 80, 120, 180, 280, 440, 700];                            // how much of the page the picture shows across (pixels at a page height of 3000)
  var RAMP = [[24, 84, 170], [128, 140, 150], [214, 86, 14]];
  function ramp(t) { t = Math.max(0, Math.min(1, t)) * 2; var i = Math.min(1, Math.floor(t)), f = t - i; return 'rgb(' + RAMP[i].map(function (v, k) { return Math.round(v + f * (RAMP[i + 1][k] - v)); }).join() + ')'; }
  function colors() { return [typeof DIFF_COLOR_1 === 'string' ? DIFF_COLOR_1 : '#0046C8', typeof DIFF_COLOR_2 === 'string' ? DIFF_COLOR_2 : '#E60000']; }

  // The pieces for the helper: tiles as js/findings.js keeps them ({ bmp, x, y, m }: a part of the scan, where the place lies in it, and how the scan is turned
  // and scaled against the reference page), size: how large the place is. All as they lie on the reference page, the red channel only (red marks by later hands vanish)
  function pieces(tiles, size) {
    var w = Math.min(800, Math.round(size[0]) + 460), h = Math.min(600, Math.round(size[1]) + 340), c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d', { willReadFrequently: true });
    var list = tiles.map(function (t) {
      var m = t.m, D = m[0] * m[3] - m[1] * m[2], a = m[3] / D, b = -m[2] / D, cc = -m[1] / D, d = m[0] / D;
      x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.setTransform(a, b, cc, d, w / 2 - a * t.x - cc * t.y, h / 2 - b * t.x - d * t.y); x.drawImage(t.bmp, 0, 0);
      var p = x.getImageData(0, 0, w, h).data, o = new Uint8Array(w * h); for (var i = 0; i < o.length; i++) o[i] = p[4 * i]; return o;
    });
    c.width = c.height = 0;
    var bw = Math.min(size[0], w - 60) / 2, bh = Math.min(size[1], h - 60) / 2;
    return { w: w, h: h, list: list, place: [w / 2 - bw, h / 2 - bh, w / 2 + bw, h / 2 + bh].map(Math.round) };
  }

  // the edge of the ink (where it crosses 45 %), as lines: every square of four pixels gives up to two pieces, exact between the pixels
  function edge(ink, w, h) {
    var a = new Float32Array(w * h), x, y, i, T = 0.45 * 255, P = new Path2D(), next = new Map(), pts = [];
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) { i = y * w + x; a[i] = (4 * ink[i] + 2 * (ink[i - 1] + ink[i + 1] + ink[i - w] + ink[i + w]) + ink[i - w - 1] + ink[i - w + 1] + ink[i + w - 1] + ink[i + w + 1]) / 16; }
    // points are numbered by the side of the square they lie on: 2 i = from pixel i to the right, 2 i + 1 = from pixel i downward
    var pt = function (k) { if (pts[k]) return; var i = k >> 1, j = k & 1 ? i + w : i + 1, f = (T - a[i]) / (a[j] - a[i]); pts[k] = k & 1 ? [i % w + 0.5, Math.floor(i / w) + f + 0.5] : [i % w + f + 0.5, Math.floor(i / w) + 0.5]; };
    var add = function (p, q) { pt(p); pt(q); next.set(p, q); };                                           // (ink on the left hand: every line has one direction)
    for (y = 0; y < h - 1; y++) for (x = 0; x < w - 1; x++) {
      i = y * w + x; var k = (a[i] > T ? 1 : 0) | (a[i + 1] > T ? 2 : 0) | (a[i + w + 1] > T ? 4 : 0) | (a[i + w] > T ? 8 : 0); if (!k || k === 15) continue;
      var t = 2 * i, r = 2 * (i + 1) + 1, b = 2 * (i + w), l = 2 * i + 1;
      switch (k) {
        case 1: add(t, l); break; case 2: add(r, t); break; case 3: add(r, l); break; case 4: add(b, r); break; case 5: add(t, l); add(b, r); break; case 6: add(b, t); break; case 7: add(b, l); break;
        case 8: add(l, b); break; case 9: add(t, b); break; case 10: add(r, t); add(l, b); break; case 11: add(r, b); break; case 12: add(l, r); break; case 13: add(t, r); break; case 14: add(l, t); break;
      }
    }
    while (next.size) {
      var s = next.keys().next().value, c = s, line = []; while (next.has(c)) { line.push(pts[c]); var n = next.get(c); next.delete(c); c = n; }
      if (line.length < 14) continue; if (c === s) { var A = 0; line.forEach(function (p, q) { var z = line[(q + 1) % line.length]; A += p[0] * z[1] - z[0] * p[1]; }); if (Math.abs(A) < 28) continue; }      // (specks: less than 14 pixels; the dot of an i has about 25)
      line.forEach(function (p, q) { if (q) P.lineTo(p[0], p[1]); else P.moveTo(p[0], p[1]); }); if (c === s) P.closePath();
    }
    return P;
  }
  function average(S, set) { var o = new Float32Array(S.w * S.h), l = set.filter(function (i) { return S.ink[i]; }); l.forEach(function (i) { var a = S.ink[i]; for (var k = 0; k < o.length; k++) { var v = (a[k] / 255 - 0.15) / 0.6; if (v > 0) o[k] += Math.min(1, v) / l.length; } }); return o; }        // (without the grain of the paper)
  function hex(c) { return [1, 3, 5].map(function (i) { return parseInt(c.slice(i, i + 2), 16) / 255; }); }

  // o: { S (w, h, ink: [Uint8Array], place), view: px across, mode: 'lines' | 'two', list: [{ i, color, hot }], sets: [[i], [i]], frame: [x0, y0, x1, y1] or null }
  function draw(c, o) {
    var r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, W = Math.round(r.width * dpr), H = Math.round(r.height * dpr); if (W < 2 || H < 2) return null;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    var x = c.getContext('2d'), S = o.S, s = Math.min(W / o.view, H / (o.view * 0.6)), T = [s, W / 2 - s * S.w / 2, H / 2 - s * S.h / 2];
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.setTransform(s, 0, 0, s, T[1], T[2]);
    if (o.mode === 'two') {
      var key = JSON.stringify([o.sets, colors()]);
      if (!S.two || S.two.key !== key) {
        var A = average(S, o.sets[0]), B = average(S, o.sets[1]), p = colors().map(hex), im = new ImageData(S.w, S.h), d = im.data, cv = S.two ? S.two.cv : document.createElement('canvas'); cv.width = S.w; cv.height = S.h;
        for (var i = 0; i < A.length; i++) { for (var k = 0; k < 3; k++) { var v = 1 - A[i] * (1 - p[0][k]) - B[i] * (1 - p[1][k]) - 0.6 * Math.min(A[i], B[i]); d[4 * i + k] = v <= 0 ? 0 : v * 255; } d[4 * i + 3] = 255; }
        cv.getContext('2d').putImageData(im, 0, 0); S.two = { key: key, cv: cv };
      }
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(S.two.cv, 0, 0);
    } else {
      S.edge = S.edge || []; var hot = o.list.some(function (q) { return q.hot; }); x.lineJoin = 'round';
      var many = {}; o.list.forEach(function (q) { many[q.color] = (many[q.color] || 0) + 1; });
      // (the copy pointed at on top, and a small group over a large one)
      o.list.slice().sort(function (a, b) { return (a.hot ? 1 : 0) - (b.hot ? 1 : 0) || many[b.color] - many[a.color]; }).forEach(function (q) {
        if (!S.ink[q.i]) return; var e = S.edge[q.i] || (S.edge[q.i] = edge(S.ink[q.i], S.w, S.h));
        x.globalAlpha = hot && !q.hot ? 0.25 : 1; x.strokeStyle = q.color; x.lineWidth = (q.hot ? 3.2 : 1.7) * dpr / s; x.stroke(e);
      });
      x.globalAlpha = 1;
    }
    if (o.frame) { var f = o.frame, g = 3 * dpr / s; x.lineWidth = 1.5 * dpr / s; x.setLineDash([6 * dpr / s, 4 * dpr / s]); x.strokeStyle = '#00504c'; x.strokeRect(f[0] - g, f[1] - g, f[2] - f[0] + 2 * g, f[3] - f[1] + 2 * g); x.setLineDash([]); }
    return [T[0] / dpr, T[1] / dpr, T[2] / dpr];                             // (from the piece to the screen: x * [0] + [1])
  }
  // a frame drawn with the pointer, or a click on a type. to(): how the picture lies on the screen (what draw gave back); done(box) or done([x, y])
  function framing(c, may, to, moving, done) {
    var a = null, at = function (e) { var r = c.getBoundingClientRect(), T = to(); return T && [(e.clientX - r.left - T[1]) / T[0], (e.clientY - r.top - T[2]) / T[0]]; };
    c.addEventListener('pointerdown', function (e) { if (e.button || !may() || !to()) return; a = { p: at(e), s: [e.clientX, e.clientY], on: false }; try { c.setPointerCapture(e.pointerId); } catch (x) { /* older browsers */ } e.preventDefault(); });
    var box = function (e) { var q = at(e); return [Math.min(a.p[0], q[0]), Math.min(a.p[1], q[1]), Math.max(a.p[0], q[0]), Math.max(a.p[1], q[1])]; };
    c.addEventListener('pointermove', function (e) { if (!a) return; if (Math.hypot(e.clientX - a.s[0], e.clientY - a.s[1]) > 5) a.on = true; if (a.on) moving(box(e)); });
    c.addEventListener('pointerup', function (e) { if (!a) return; var on = a.on, b = box(e), p = a.p; a = null; done(on ? b : p); });
    c.addEventListener('pointercancel', function () { if (a) { a = null; moving(null); } });
  }
  window.OnTop = { LEVELS: LEVELS, ramp: ramp, colors: colors, pieces: pieces, draw: draw, framing: framing };
})();
