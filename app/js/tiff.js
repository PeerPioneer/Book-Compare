/* Book Compare: TIFF scans (0.24.0, owner 9 Dec 2026: "upload tif files or tiff files").
   Browsers cannot show TIFF pictures. A TIFF scan is therefore decoded by a helper (js/tiff-worker.js) and used as a PNG picture of the same
   size (lossless) wherever the program needs the picture: the grid, the Compare tab, the alignment, the exports. The scan on disk is only read.
   A stored alignment of a TIFF scan is tied to the TIFF file itself (its size and fingerprint, results-store.js), not to the PNG made from it.
   The last few pictures made are kept for a while, so that going back to a page does not decode its scans again. */
(function () {
  'use strict';
  var RE = /\.tiff?$/i, worker = null, seq = 0, waiting = new Map(), kept = new Map(), KEEP = 4;

  function isTiff(f) { if (f && f.bcTiff) return false; var n = typeof f === 'string' ? f : f && f.name; return !!n && RE.test(n); }   // (bcTiff: already made into a picture)
  function helper() {
    if (worker) return worker;
    worker = new Worker('js/tiff-worker.js');
    worker.onmessage = function (e) {
      var m = e.data, w = waiting.get(m.id); if (!w) return;
      waiting.delete(m.id);
      if (m.error) w.reject(new Error(m.error)); else w.resolve(m);
    };
    worker.onerror = function (e) {                                   // (the helper itself failed: everything waiting fails, a new one starts next time)
      var err = new Error('TIFF files cannot be read here' + (e && e.message ? ' (' + e.message + ')' : '') + '.');
      waiting.forEach(function (w) { w.reject(err); }); waiting.clear();
      try { worker.terminate(); } catch (x) { /* gone */ }
      worker = null;
    };
    return worker;
  }
  function run(file, thumb) {
    return new Promise(function (resolve, reject) {
      var id = ++seq; waiting.set(id, { resolve: resolve, reject: reject });
      helper().postMessage({ id: id, file: file, thumb: thumb || 0 });
    });
  }
  // the scan as a picture the browser can show: a TIFF file becomes a PNG file of the same name; any other file is returned as it is
  function picture(file) {
    if (!isTiff(file)) return Promise.resolve(file);
    var k = file.name + '|' + file.size + '|' + file.lastModified;
    if (kept.has(k)) { var v = kept.get(k); kept.delete(k); kept.set(k, v); return v; }
    var p = (async function () {
      var info = window.BCResults ? await BCResults.fileInfo(file) : null;             // (the TIFF file's own size and fingerprint)
      var r = await run(file, 0);
      var f = new File([r.blob], file.name, { type: 'image/png', lastModified: file.lastModified });
      try { f.bcTiff = true; if (info) { f.fp = info.fp; f.bcSize = info.size; } } catch (e) { /* read-only: the PNG's own are used */ }
      return f;
    })();
    kept.set(k, p);
    while (kept.size > KEEP) kept.delete(kept.keys().next().value);
    p.catch(function () { if (kept.get(k) === p) kept.delete(k); });
    return p;
  }
  // a small JPEG picture of a TIFF scan (for the grid), `width` px wide
  function thumb(file, width) { return run(file, width).then(function (r) { return r.blob; }); }

  window.BCTiff = { isTiff: isTiff, picture: picture, thumb: thumb, RE: RE };
})();
