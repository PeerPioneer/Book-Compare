/* Book Compare: the tile-based alignment engine, as seen from the page.
   The work itself runs in js/align-worker.js (a Web Worker with OpenCV.js), so the page does not freeze while it runs.
     var engine = AlignEngine.create();
     await engine.init();                    // loads OpenCV.js (about 13 MB, cached by the browser after the first time)
     await engine.reference(file);           // the copy all others are aligned onto
     var r = await engine.align(file, true); // one more copy: times of every step and (measure = true) how well the ink matches
     var c = await engine.alignColor(file);  // the same, and the copy itself bent onto the reference in colour: c.pixels (RGBA), c.w, c.h
     var b = await engine.alignStore(refFile, refKey, file);   // background (V8-V10): only the movement, packed (b.bin)
     var s = await engine.warpStored(file, b.bin);             // that movement applied: the same as alignColor gives, without aligning
     engine.terminate();
   `file` is a File or Blob with the scan. Nothing is written anywhere. */
(function () {
  'use strict';
  function supported() {
    return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap !== 'undefined';
  }
  function create() {
    var worker = new Worker('js/align-worker.js'), next = 1, pending = {}, dead = null;
    function failAll(msg) { dead = msg; Object.keys(pending).forEach(function (k) { pending[k].rej(new Error(msg)); delete pending[k]; }); }
    worker.onmessage = function (ev) {
      var m = ev.data, p = pending[m.id]; if (!p) return; delete pending[m.id];
      if (m.ok) p.res(m.result); else p.rej(new Error(m.error));
    };
    worker.onerror = function (ev) { failAll('The alignment worker stopped: ' + (ev && ev.message ? ev.message : 'unknown error')); };
    function call(cmd, extra) {
      return new Promise(function (res, rej) {
        if (dead) { rej(new Error(dead)); return; }
        var id = next++; pending[id] = { res: res, rej: rej };
        worker.postMessage(Object.assign({ id: id, cmd: cmd }, extra || {}));
      });
    }
    return {
      init: function () { return call('init'); },
      reference: function (file, quad) { return call('reference', { file: file, quad: quad || null }); },      // quad: printed area set by hand (V2b) or nothing
      align: function (file, measure) { return call('align', { file: file, measure: !!measure }); },
      roughColor: function () { return call('roughColor', {}); },                     // V16: the last alignColor copy, rough step only
      alignColor: function (file, tiles, store, bend) { return call('alignColor', { file: file, tiles: tiles || null, store: !!store, bend: bend || 'tiles' }); },   // tiles: { main, sub } (V15) or nothing; store: also .bin (V10); bend (0.20.0): 'tiles', 'smooth', 'staffs' (0.22.0) or 'page'
      // background alignment (V8-V10): refKey names the reference page, so it is prepared only once for several copies; result.bin = the packed movement
      alignStore: function (refFile, refKey, file, tiles, quad) { return call('alignStore', { refFile: refFile, refKey: refKey, file: file, tiles: tiles || null, quad: quad || null }); },
      warpStored: function (file, bin, bend) { return call('warpStored', { file: file, bin: bin, bend: bend || 'tiles' }); },        // a stored movement applied to the copy, in colour (bend: as alignColor)
      place: function (bin, u, v, half, back) { return call('place', { bin: bin, u: u, v: v, half: half || 120, back: !!back }); },   // one place of the page in the other copy (js/findings.js); needs no init()
      // "Mark differences" (js/differences.js)
      ink: function (file, bin) { return call('ink', { file: file, bin: bin || null }); },
      differences: function (copies, W, H, box) { return call('differences', { copies: copies, W: W, H: H, box: box }); },
      outlines: function (o) { return call('outlines', o); },
      sort: function (copies, W, H, box, groups, quick) { return call('sort', { copies: copies, W: W, H: H, box: box, groups: groups || null, quick: !!quick }); },
      stack: function (o) { return call('stack', o); },                      // one place in several copies, laid exactly on each other, and how far a type moved (js/findings.js); needs no init()
      terminate: function () { failAll('The alignment worker was closed.'); worker.terminate(); }
    };
  }
  window.AlignEngine = { supported: supported, create: create };
})();
