/* Book Compare: TIFF scans (0.24.0, owner 9 Dec 2026: "upload tif files or tiff files").
   Browsers do not show TIFF pictures, so a TIFF scan is decoded here, away from the window (it can take a second for a large scan), with
   UTIF.js (Photopea, MIT licence) and pako (MIT licence), and handed back as a PNG picture: lossless, so nothing of the scan is lost. The
   file on disk is only read, never changed.
   Message in:  { id, file, thumb }   (thumb: a width in px for a small JPEG picture for the grid; otherwise the whole scan as PNG)
   Message out: { id, blob, w, h } or { id, error } */
'use strict';
importScripts('../deps/utif/pako_inflate.min.js', '../deps/utif/UTIF.js');

// the largest picture in the file (a TIFF may hold a small preview beside the scan, or several pages: the largest is taken)
function largest(ifds) {
  var best = null, area = 0;
  ifds.forEach(function (f) {
    var w = f.t256 && f.t256[0], h = f.t257 && f.t257[0];
    if (w && h && w * h > area) { area = w * h; best = f; }
  });
  return best;
}

// the TIFF orientation tag (274): 1 as stored, 3 turned by 180°, 6 by 90° clockwise, 8 by 90° anticlockwise (2, 4, 5, 7: mirrored as well)
function oriented(cv, o) {
  if (!o || o === 1 || o > 8) return cv;
  var w = cv.width, h = cv.height, swap = o >= 5, out = new OffscreenCanvas(swap ? h : w, swap ? w : h), g = out.getContext('2d');
  switch (o) {
    case 2: g.setTransform(-1, 0, 0, 1, w, 0); break;
    case 3: g.setTransform(-1, 0, 0, -1, w, h); break;
    case 4: g.setTransform(1, 0, 0, -1, 0, h); break;
    case 5: g.setTransform(0, 1, 1, 0, 0, 0); break;
    case 6: g.setTransform(0, 1, -1, 0, h, 0); break;
    case 7: g.setTransform(0, -1, -1, 0, h, w); break;
    case 8: g.setTransform(0, -1, 1, 0, 0, w); break;
  }
  g.drawImage(cv, 0, 0);
  return out;
}

self.onmessage = async function (e) {
  var m = e.data;
  try {
    var buf = await m.file.arrayBuffer();
    var ifds = UTIF.decode(buf), img = largest(ifds);
    if (!img) throw new Error('There is no picture in this TIFF file.');
    UTIF.decodeImage(buf, img, ifds);
    var w = img.width, h = img.height, rgba = UTIF.toRGBA8(img);
    if (!w || !h || !rgba || rgba.length < w * h * 4) throw new Error('This TIFF file could not be read.');
    buf = null;
    var cv = new OffscreenCanvas(w, h);
    cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, w * h * 4), w, h), 0, 0);
    rgba = null; img.data = null;
    cv = oriented(cv, img.t274 && img.t274[0]);
    var blob;
    if (m.thumb) {
      var tw = Math.min(m.thumb, cv.width), th = Math.max(1, Math.round(cv.height * tw / cv.width)), t = new OffscreenCanvas(tw, th), g = t.getContext('2d');
      g.imageSmoothingQuality = 'medium'; g.drawImage(cv, 0, 0, tw, th);
      blob = await t.convertToBlob({ type: 'image/jpeg', quality: 0.72 });
    } else {
      blob = await cv.convertToBlob({ type: 'image/png' });
    }
    self.postMessage({ id: m.id, blob: blob, w: cv.width, h: cv.height });
  } catch (err) {
    self.postMessage({ id: m.id, error: String((err && err.message) || err) });
  }
};
