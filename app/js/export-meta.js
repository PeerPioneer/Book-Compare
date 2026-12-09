/* Book Compare: what an exported picture says about itself (0.24.0, owner 9 Dec 2026: "attach all data that may be important to identify
   them ... the names assigned to the copies, the designation of either copy as copy 1 or copy 2, and the modalities of the alignment, and the
   colors assigned to each copy", and "the additional option to include these data in the image itself ... a white space at the bottom").
   - Written into the file (metadata): PNG pictures get text entries (iTXt: Title, Description, Software, Creation Time, Source, and one entry
     for each item: "Copy 1", "Copy 2", "Page", ...), the GIF of the Toggle view a comment. Programs such as exiftool, IrfanView, XnView,
     GIMP or Photoshop (File info) show them; the Windows Explorer does not show the text of PNG and GIF files.
   - On request (remembered on this computer), a white strip under the picture with the same information, in the copies' colours.
   - The file names say the same in short: "A-Wn1 + A-Z, p. 17, superimposed.png".
   The info itself comes from the Compare tab (window.BCExportInfo, js/compare-tab.js); on the screens for two single pictures only the file
   names and the colours are known. */
(function () {
  'use strict';
  var STRIP_KEY = 'bookcompare_export_strip';
  var VERSION = (/BookCompareDesktop\/([0-9][0-9.]*)/.exec(navigator.userAgent) || [])[1] || null;

  /* ------------------------------------------------------------ what is known about the picture */
  function colours() {
    var c1 = '#0046C8', c2 = '#E60000', n1 = '', n2 = '';
    try {
      c1 = DIFF_COLOR_1; c2 = DIFF_COLOR_2;
      var p = DIFF_PRESETS.filter(function (x) { return x.c1 === c1 && x.c2 === c2; })[0];
      if (p) { n1 = p.n1; n2 = p.n2; }
    } catch (e) { /* viz.js not loaded */ }
    return { c1: c1, c2: c2, n1: n1, n2: n2 };
  }
  // kind: 'view' (the picture shown now), 'toggle' (the GIF), 'copy1' / 'copy2' (the two aligned pages)
  function info(kind, files) {
    var t = typeof window.BCExportInfo === 'function' ? window.BCExportInfo() : null, col = colours();
    var d = {
      kind: kind, project: t && t.project || '', page: t && t.page || '',
      copy1: t && t.copy1 || '', copy2: t && t.copy2 || '', file1: (t && t.file1) || (files && files[0]) || '', file2: (t && t.file2) || (files && files[1]) || '',
      view: (t && t.view) || (kind === 'toggle' ? 'Toggle' : ''), bend: t && t.bend || '', tiles: t && t.tiles || '', box: t && t.box || '',
      c1: col.c1, c2: col.c2, n1: col.n1, n2: col.n2, date: new Date()
    };
    d.fields = fields(d);
    return d;
  }
  function colourText(hex, name) { return (name ? name + ' ' : '') + String(hex).toUpperCase(); }
  function who(d, k) { var n = k === 1 ? d.copy1 : d.copy2, f = k === 1 ? d.file1 : d.file2; return n ? n + (f ? ' (scan: ' + f + ')' : '') : (f || ''); }
  function fields(d) {
    var f = [];
    if (d.project) f.push(['Project', d.project]);
    if (d.page) f.push(['Page', d.page]);
    var shown = d.kind === 'copy1' ? 'Copy 1 as scanned (copy 2 is aligned onto it)' : d.kind === 'copy2' ? 'Copy 2, aligned onto copy 1' : d.kind === 'toggle' ? 'Toggle: copy 1 and copy 2 in turn' : (d.view || 'Superimposed');
    f.push(['Picture', shown]);
    f.push(['Copy 1', who(d, 1)]);
    f.push(['Copy 2', who(d, 2)]);
    if (d.kind === 'view' && /superimposed/i.test(d.view || 'superimposed')) { f.push(['Copy 1 colour', colourText(d.c1, d.n1)]); f.push(['Copy 2 colour', colourText(d.c2, d.n2)]); }
    if (d.bend) f.push(['Copy 2 laid on copy 1', d.bend]);
    if (d.tiles) f.push(['Fine alignment', d.tiles]);
    if (d.box) f.push(['Printed area', d.box]);
    f.push(['Made with', 'Book Compare' + (VERSION ? ' ' + VERSION : ' (website)')]);
    f.push(['Exported', d.date.toISOString().replace('T', ' ').slice(0, 16) + ' UTC']);
    return f.filter(function (x) { return x[1]; });
  }
  function title(d) {
    var pair = d.copy1 && d.copy2 ? d.copy1 + ' (copy 1) and ' + d.copy2 + ' (copy 2)' : [d.file1, d.file2].filter(Boolean).join(' and ');
    var what = d.kind === 'copy1' ? 'Copy 1' : d.kind === 'copy2' ? 'Copy 2, aligned' : d.kind === 'toggle' ? 'Toggle' : (d.view || 'Superimposed');
    return what + (pair ? ': ' + pair : '') + (d.page ? ', ' + d.page : '');
  }
  function text(d) { return d.fields.map(function (x) { return x[0] + ': ' + x[1]; }).join('\n'); }
  // a file name that says what the picture is (characters Windows does not allow in file names are left out)
  function fileName(d, ext) {
    var pair = d.copy1 && d.copy2 ? d.copy1 + ' + ' + d.copy2 : '';
    var what = d.kind === 'copy1' ? 'copy 1' : d.kind === 'copy2' ? 'copy 2 aligned' : d.kind === 'toggle' ? 'toggle' : (d.view || 'superimposed').toLowerCase();
    var n = [pair, d.page, what].filter(Boolean).join(', ');
    if (!pair) {
      var a = String(d.file1 || '').replace(/\.[^.]+$/, ''), b = String(d.file2 || '').replace(/\.[^.]+$/, '');
      n = d.kind === 'copy1' ? (a || 'copy 1') : d.kind === 'copy2' ? (b ? b + ' aligned' : 'copy 2 aligned') : [a, b].filter(Boolean).join(' + ') + (a || b ? ', ' : '') + what;
    }
    n = n.replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 150) || 'Book Compare';
    return n + '.' + ext;
  }

  /* ------------------------------------------------------------ the white strip under the picture */
  function stripOn() { try { return localStorage.getItem(STRIP_KEY) === '1'; } catch (e) { return false; } }
  function setStrip(on) { try { localStorage.setItem(STRIP_KEY, on ? '1' : '0'); } catch (e) { /* private mode */ } }
  function ink(hex) {
    var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || '')); if (!m) return '#fff';
    var lin = function (v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    var L = 0.2126 * lin(parseInt(m[1], 16)) + 0.7152 * lin(parseInt(m[2], 16)) + 0.0722 * lin(parseInt(m[3], 16));
    return (1.05 / (L + 0.05)) >= ((L + 0.05) / 0.05) ? '#fff' : '#111';
  }
  // the picture with the strip under it (a new canvas; the picture itself is not changed). lit: in a frame of the Toggle GIF, the copy shown
  function withStrip(src, d, lit) {
    var W = src.width, H = src.height, fs = Math.max(13, Math.round(Math.min(W, 1.4 * H) / 75)), pad = Math.round(fs * 0.8), lh = Math.round(fs * 1.45);
    var g0 = document.createElement('canvas').getContext('2d'), font = function (b, s) { return (b ? '600 ' : '') + Math.round(s) + 'px Jost, Roboto, Arial, sans-serif'; };
    // line 1: the two copies on their colours; line 2 and on: the rest, wrapped to the width
    var chips = [[1, d.copy1 || d.file1 || 'Copy 1', d.c1], [2, d.copy2 || d.file2 || 'Copy 2', d.c2]];
    var rest = d.fields.filter(function (x) { return x[0] !== 'Copy 1' && x[0] !== 'Copy 2' && x[0] !== 'Copy 1 colour' && x[0] !== 'Copy 2 colour'; }).map(function (x) { return x[0] + ': ' + x[1]; });
    var files = [d.copy1 && d.file1 ? 'Scan of copy 1: ' + d.file1 : '', d.copy2 && d.file2 ? 'Scan of copy 2: ' + d.file2 : ''].filter(Boolean);
    g0.font = font(false, fs * 0.82);
    var lines = [], cur = '', words = rest.concat(files);
    words.forEach(function (w) { var t = cur ? cur + '   ·   ' + w : w; if (cur && g0.measureText(t).width > W - 2 * pad) { lines.push(cur); cur = w; } else cur = t; });
    if (cur) lines.push(cur);
    var chipH = Math.round(fs * 1.7), SH = pad + chipH + Math.round(fs * 0.5) + lines.length * Math.round(lh * 0.82) + pad;
    var c = document.createElement('canvas'); c.width = W; c.height = H + SH;
    var g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H + SH);
    g.drawImage(src, 0, 0);
    g.fillStyle = '#d0d0d0'; g.fillRect(0, H, W, Math.max(1, Math.round(fs / 12)));
    var x = pad, y = H + pad;
    g.textBaseline = 'middle';
    chips.forEach(function (ch) {
      var label = 'Copy ' + ch[0], name = ch[1];
      g.font = font(true, fs); var w1 = g.measureText(label).width; g.font = font(false, fs); var w2 = g.measureText(name).width;
      var bw = Math.round(w1 + w2 + fs * 1.6), dim = lit != null && lit !== ch[0] - 1;
      g.globalAlpha = dim ? 0.3 : 1;
      g.fillStyle = ch[2]; g.beginPath(); if (g.roundRect) g.roundRect(x, y, bw, chipH, fs * 0.3); else g.rect(x, y, bw, chipH); g.fill();
      g.fillStyle = ink(ch[2]); g.font = font(true, fs); g.fillText(label, x + fs * 0.55, y + chipH / 2);
      g.font = font(false, fs); g.fillText(name, x + fs * 0.55 + w1 + fs * 0.5, y + chipH / 2);
      g.globalAlpha = 1;
      x += bw + fs;
    });
    if (lit != null) { g.fillStyle = '#333'; g.font = font(false, fs * 0.9); g.fillText('Shown: copy ' + (lit + 1), x, y + chipH / 2); }
    g.fillStyle = '#333'; g.font = font(false, fs * 0.82);
    y += chipH + Math.round(fs * 0.5) + Math.round(lh * 0.41);
    lines.forEach(function (l) { g.fillText(l, pad, y); y += Math.round(lh * 0.82); });
    return c;
  }

  /* ------------------------------------------------------------ writing the information into the file */
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { var c = 0xffffffff; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  var enc = new TextEncoder();
  function latin1(s) { s = String(s).replace(/[^\x20-\x7e]/g, '').slice(0, 79); var b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
  function concat(parts) { var n = 0; parts.forEach(function (p) { n += p.length; }); var o = new Uint8Array(n), at = 0; parts.forEach(function (p) { o.set(p, at); at += p.length; }); return o; }
  function u32(v) { return new Uint8Array([(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]); }
  // one iTXt chunk (UTF-8 text, not compressed)
  function itxt(key, value) {
    var data = concat([latin1(key), new Uint8Array([0, 0, 0, 0, 0]), enc.encode(String(value))]);   // keyword, 0, no compression, method 0, no language, no translated keyword
    var type = latin1('iTXt'), body = concat([type, data]);
    return concat([u32(data.length), body, u32(crc32(body))]);
  }
  // the PNG file of a canvas, with the information as text entries right after its header
  function pngBlob(canvas, d) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (b) {
        if (!b) { reject(new Error('The picture could not be made.')); return; }
        if (!d) { resolve(b); return; }
        b.arrayBuffer().then(function (ab) {
          var png = new Uint8Array(ab), ihdrEnd = 8 + 12 + 13;                      // signature, then IHDR (always first, 13 bytes of data)
          var chunks = [['Title', title(d)], ['Description', text(d)], ['Software', 'Book Compare' + (VERSION ? ' ' + VERSION : '')], ['Creation Time', d.date.toUTCString()]];
          if (d.file1 || d.file2) chunks.push(['Source', [d.file1, d.file2].filter(Boolean).join('; ')]);
          d.fields.forEach(function (x) { chunks.push([x[0], x[1]]); });
          var add = concat(chunks.map(function (c) { return itxt(c[0], c[1]); }));
          resolve(new Blob([png.subarray(0, ihdrEnd), add, png.subarray(ihdrEnd)], { type: 'image/png' }));
        }, reject);
      }, 'image/png');
    });
  }
  // a GIF (bytes) with a comment block after its header and colour table
  function gifWithComment(bytes, d) {
    if (!d || bytes.length < 13 || bytes[0] !== 0x47) return new Blob([bytes], { type: 'image/gif' });
    var p = bytes[10], at = 13 + ((p & 0x80) ? 3 * (1 << ((p & 7) + 1)) : 0);
    var t = enc.encode(title(d) + '\n' + text(d)), parts = [new Uint8Array([0x21, 0xfe])];
    for (var i = 0; i < t.length; i += 255) { var s = t.subarray(i, Math.min(t.length, i + 255)); parts.push(new Uint8Array([s.length]), s); }
    parts.push(new Uint8Array([0]));
    return new Blob([bytes.subarray(0, at), concat(parts), bytes.subarray(at)], { type: 'image/gif' });
  }
  function dataUrlBytes(u) { var s = atob(String(u).split(',')[1] || ''), b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }

  function download(blob, name) {
    var a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  window.BCExport = {
    info: info, fileName: fileName, title: title, text: text, withStrip: withStrip, stripOn: stripOn, setStrip: setStrip,
    pngBlob: pngBlob, gifWithComment: gifWithComment, dataUrlBytes: dataUrlBytes, download: download, crc32: crc32
  };
})();
