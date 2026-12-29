/* Book Compare - findings: one place, every copy.

   A place that is clicked in the superimposed picture is shown as it looks in EVERY copy of the page, side by side. The user decides which copies
   agree (groups A, B, ...), types how each group reads, and takes the result away as text, in the form of a critical apparatus. The program
   never sums the groups up for a whole copy (owner, 17 Nov 2026; PLAN.md 5.1).
   - Suggested groups (owner, 29 Dec 2026; before: none): once all copies are shown and four or more have the page, the copies that look alike there
     are put together (research/js/differences.js, sortPlace). Nothing is saved until the user confirms; a copy the program is not sure of gets no
     letter; where the copies only differ in how thickly they are inked, no groups are suggested.
   - Hints, never errors: a copy that looks more like another group than like its own, or that stands elsewhere than at the other findings of the page.
     Both can be right (Liber ff. 213r and 214r: CZ-Jm and F-Pn change sides), so "it is right" is kept with the finding (f.ok) and the hint stays away.
   - A finding belongs to one place of one page, not to a pair of copies and not to a whole page: two places of a page may group differently.
   - "No letter" means not looked at yet, "?" means it cannot be told. Both are named in the text, so that nothing looks finished that is not.
   - The pieces are cut out of the scans as they are, only turned and scaled so that they lie the same way; nothing is bent. Where the place lies
     in a copy comes from the page's alignment (stored, or made when it is needed: CompareTab hands it over with H.movement).
   - Saved in the project (workspace.js, findPut). Looking at a place saves nothing: a finding exists from the first entry on.
   compare-tab.js starts this file (Findings.init) and tells it when the picture on screen changes (refresh). */
(function () {
  'use strict';
  var H = null, ui = {};
  var LETTERS = 'ABCDEFGH', LEVELS = [140, 220, 340, 520, 800], RATIO = 0.75;       // LEVELS: how much of the page a piece shows (pixels at a page height of 3000), RATIO: height to width
  var st = { active: false, arm: false, row: null, f: null, isNew: false, tiles: [], token: 0, level: 1, typed: null, hover: null, mouse: null, del: false,
    pend: false, touched: false, say: '', sug: null, place: null, odd: [] };        // pend: the letters are only suggested; sug: what was suggested; place: the ink of the copies there; odd: copies that look like another group
  var SIZE = [120, 70];                                                       // how large a place is that was marked by hand (pixels at a page height of 3000)
  try { st.level = Math.max(0, Math.min(LEVELS.length - 1, +(localStorage.getItem('bookcompare_find_level') || 1))); } catch (e) { /* private mode */ }

  function W() { return H.W(); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function keep(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  function name(id) { return W().copyLabel(id) || '(removed copy)'; }
  function pageCopies(row) { return W().copyList().filter(function (c) { return W().cellKey(c.id, row); }); }
  // where the place lies in a copy: only if the copy still has the same scan on this page
  function spot(f, id, row) { var a = f.at[id]; return a && a[2] === W().cellKey(id, row) ? a : null; }

  /* ---------------------------------------------------------------- the text */
  function pageName(row) { var l = W().rowLabel(row); return /^\d+[rv]$/.test(l) ? 'Folio ' + l : l; }
  function order(row) {                                                     // by the numbers of the place (7:9 before 12:3); places without numbers by where they lie
    var nums = function (f) { return (f.place.match(/\d+/g) || []).slice(0, 3).map(Number); };
    var y = function (f) { var k = Object.keys(f.at)[0]; return f.at[k][1] * 10 + f.at[k][0]; };
    return W().findList(row).sort(function (a, b) {
      var p = nums(a), q = nums(b);
      if (p.length && q.length) for (var i = 0; i < Math.max(p.length, q.length); i++) { var d = (p[i] || 0) - (q[i] || 0); if (d) return d; }
      return y(a) - y(b);
    });
  }
  // The groups of a page, as a critical apparatus gives them: one set of groups for all findings of the page. When two findings group the copies
  // differently, copies that go together in both stay together, and the others become groups of their own (212r: "lis" at 7:1 in D-Mbs and F-Pn, at
  // 7:9 in CH-FF and US-CA = three groups). This only counts together what the user entered; a finding alone keeps its own letters.
  function pageGroups(row, list) {
    var cs = pageCopies(row).map(function (c) { return c.id; }), sig = {}, seen = {};
    cs.forEach(function (id) { sig[id] = list.map(function (f) { return f.g[id] || ' '; }).join(''); seen[sig[id]] = true; });
    var last = function (k) { return k.replace(/[? ]/g, '~'); };                   // (what is not decided comes last)
    var real = Object.keys(seen).filter(function (k) { return /[A-H]/.test(k); }).sort(function (a, b) { return last(a) < last(b) ? -1 : 1; }), own = real.every(function (k) { return k === k[0].repeat(k.length); });
    var letter = function (n) { return n < 26 ? String.fromCharCode(65 + n) : letter(Math.floor(n / 26) - 1) + letter(n % 26); };
    return { cs: cs, sig: sig, groups: real.map(function (k, n) { return { sig: k, name: own ? k[0] : letter(n), of: cs.filter(function (id) { return sig[id] === k; }) }; }) };
  }
  function textOf(row, list) {
    var P = pageGroups(row, list), out = [pageName(row)], names = function (l) { return l.map(name).join(', '); };
    var line = function (t, l) { if (l.length) out.push(t + ': ' + names(l) + '.'); };
    P.groups.forEach(function (g) { line('Group ' + g.name, g.of); });
    line('Uncertain', P.cs.filter(function (id) { return !/[A-H]/.test(P.sig[id]) && P.sig[id].indexOf('?') >= 0; }));
    line('Not checked yet', P.cs.filter(function (id) { return !P.sig[id].trim(); }));
    line('Page missing', W().copyList().map(function (c) { return c.id; }).filter(function (id) { return P.cs.indexOf(id) < 0; }));
    list.forEach(function (f, n) {
      var by = [], place = f.place.trim() || '(no place given)', none = '(no reading given)';                      // groups that read the same share one line: "B, C   lis"
      P.groups.forEach(function (g) {
        var k = g.sig[n], r = k === '?' ? '(uncertain)' : k === ' ' ? '(not checked yet)' : (f.r[k] || '').trim() || none;
        var same = r !== none && by.filter(function (x) { return x.r === r; })[0];
        if (same) same.g.push(g.name); else if (!by.some(function (x) { return x.k === k && x.g.push(g.name); })) by.push({ k: k, r: r, g: [g.name] });
      });
      var own = place.length > 7 || !by.length; if (own) out.push(place);     // ("1:12" beside the readings, "line 1, column 5" above them)
      by.forEach(function (x, i) { out.push((own || i ? '' : place) + '\t' + x.g.join(', ') + '\t' + x.r); });
      if (f.note.trim()) out.push('\t' + f.note.trim());
    });
    return out.join('\n');
  }
  function allText() { return W().findRows().map(function (r) { return textOf(r, order(r)); }).join('\n\n') + '\n'; }
  function short(f) {                                                       // for the list: "7:9  lis | -"
    var r = LETTERS.split('').filter(function (g) { return f.r[g]; }).map(function (g) { return f.r[g]; });
    return r.join(' | ');
  }
  function copyText(t, btn) {
    var ok = function () { var b = btn.textContent; btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = b; }, 1500); };
    var old = function () { var a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); try { if (document.execCommand('copy')) ok(); } catch (e) { /* no clipboard */ } a.remove(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, old); else old();
  }
  function exportDialog() {
    var s = W().state();
    var sc = W().modal('<h3>Export the findings as text</h3>' +
      '<p class="fd-xnote">When the findings of a page group the copies differently, the page gets one common set of groups here, so a letter can differ from the one you gave.</p><textarea class="fd-xtext" readonly aria-label="The findings as text"></textarea>' +
      '<div class="acts"><button class="ws-tb" data-close>Close</button><button class="ws-tb" id="fd-xcopy">Copy</button><button class="ws-tb primary" id="fd-xsave">Save as text file</button></div>');
    var ta = sc.querySelector('textarea');
    ta.value = allText();
    sc.querySelector('#fd-xcopy').onclick = function () { copyText(ta.value, this); };
    sc.querySelector('#fd-xsave').onclick = function () {                    // (with a mark at the start and Windows line ends, so that Word and Notepad read accents and special signs correctly)
      var n = (s.title || (s.name || '').replace(/\.bookcompare$/i, '') || 'Book Compare').replace(/[\\/:*?"<>|]+/g, ' ').trim();
      BCExport.download(new Blob(['\ufeff' + ta.value.replace(/\n/g, '\r\n')], { type: 'text/plain;charset=utf-8' }), n + ' - findings.txt');
    };
  }

  /* ---------------------------------------------------------------- the menu beside the rail: mark a place, the list, export */
  function renderList() {
    if (!ui.body) return;
    var rows = W().findRows(), n = 0, now = W().state().row, h = '';
    var item = function (r, f) {
      return '<li><button type="button" class="fd-item" data-r="' + r + '" data-id="' + esc(f.id) + '"><b>' + esc(f.place.trim() || 'No place given') + '</b><span>' + esc(short(f)) + '</span></button></li>';
    };
    rows.sort(function (a, b) { return a === now ? -1 : b === now ? 1 : a - b; }).forEach(function (r) {
      var l = order(r); n += l.length;
      h += '<div class="ct-sub">' + esc(W().rowLabel(r)) + (r === now ? ' <span>(this page)</span>' : '') + '</div><ul class="fd-list">' + l.map(function (f) { return item(r, f); }).join('') + '</ul>';
    });
    ui.val.textContent = n ? String(n) : '';
    var no = W().findNone(now), none = no ? '<div class="df-btns"><button type="button" class="ct-tadvbtn" id="fd_none" title="Their outlines come back">Forget ' + no + ' “No difference here” on this page</button></div>' : '';
    ui.body.innerHTML = '<button type="button" class="fd-mark' + (st.arm ? ' on' : '') + '" id="fd_mark" aria-pressed="' + st.arm + '">' + (st.arm ? 'Now click the place in the picture' : 'Mark a place') + '</button>' +
      '<p class="fd-tip">' + (st.arm ? 'Esc: cancel' : 'Or rest the pointer on the place and press <kbd>M</kbd>. The place is then shown in every copy.') + '</p>' + (window.Differences ? Differences.menu() : '') + none + h +
      (n ? '<button type="button" class="ct-tapply fd-exp" id="fd_exp">Export as text …</button>' : '');
  }
  function arm(on) { st.arm = !!on && st.active; if (ui.layer) { ui.layer.classList.toggle('arm', st.arm); ui.rects.classList.toggle('arm', st.arm); } renderList(); }

  /* ---------------------------------------------------------------- the marks in the picture */
  // a rectangle as large as the outline was, with a check mark once the copies are in groups (owner, 29 Dec 2026; before: a circle)
  function drawMarks() {
    if (!ui.layer) return;
    var sh = st.active ? H.shown() : null, h = '';
    if (sh) W().findList(sh.row).forEach(function (f) {
      var a = spot(f, sh.pair[0], sh.row); if (!a) return;
      var w = a[3] || 0.06, t = a[4] || 0.024, p = 0.0025, done = Object.keys(f.g).length > 0;
      h += '<div class="fd-pin' + (done ? ' done' : '') + '" role="button" tabindex="0" data-f="' + esc(f.id) + '" style="left:' + (a[0] - w / 2 - p) * 100 + '%;top:' + (a[1] - t / 2 - p) * 100 + '%;width:' + (w + 2 * p) * 100 + '%;height:' + (t + 2 * p) * 100 + '%" title="' + esc((f.place.trim() || 'Finding') + (short(f) ? ': ' + short(f) : '')) + '" aria-label="Open the finding ' + esc(f.place) + '">' + (done ? '<i>\u2713</i>' : '') + '</div>';
    });
    ui.rects.innerHTML = '<div class="fd-frame">' + h + '</div>';
  }
  function at(e) { var r = ui.pins.getBoundingClientRect(); return r.width ? [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] : null; }
  function markAt(p, out) {
    var sh = H.shown(); arm(false);
    if (!sh || H.stale() || !p || p[0] < 0 || p[1] < 0 || p[0] > 1 || p[1] > 1) return false;
    var f = { id: Math.random().toString(36).slice(2, 10) + Date.now().toString(36), place: '', note: '', at: {}, size: (out && out.size) || SIZE.slice(), g: {}, r: {}, ok: {}, made: new Date().toISOString() };
    f.at[sh.pair[0]] = [p[0], p[1], W().cellKey(sh.pair[0], sh.row)];
    open(sh.row, f, true, out);
    return true;
  }

  /* ---------------------------------------------------------------- finding the place in every copy and cutting it out */
  async function load(my) {
    var row = st.row, f = st.f, ids = pageCopies(row).map(function (c) { return c.id; });
    var known = ids.filter(function (id) { return spot(f, id, row); });
    var before = JSON.stringify(f.at); if (!f.size) f.size = SIZE.slice();
    st.tiles = ids.map(function (id) { return { id: id, state: 'wait', bmp: null }; });
    renderTiles();
    var live = function () { return my === st.token; };
    if (!known.length) { st.tiles.forEach(function (t) { fail(t, 'The scan this place was marked on is no longer on this page.'); }); return; }
    var files = {}, file = function (id) { return files[id] || (files[id] = W().scanFile(id, row)); };
    // all copies are aligned onto one: the reference copy (its alignments are usually stored already), otherwise the copy the place was marked on
    var base = W().refFor(row); if (base == null) base = known[0];
    var move = async function (id, may) {
      var d = { files: [await file(base), await file(id)], ids: [base, id], keys: [W().cellKey(base, row), W().cellKey(id, row)], row: row, tiles: W().tileSetting(row, id), quad: W().boxSetting(row, base) };
      return H.movement(d, may);
    };
    var where = f.at[base] && spot(f, base, row);
    try {
      if (!where) {                                                         // marked on another copy: first back to the copy the others lie on
        var from = known[0], t0 = tile(from); t0.state = 'align'; paint(t0);
        var b0 = await move(from, live); if (!live()) return;
        var back = await H.place(b0, f.at[from][0], f.at[from][1], 0, true); if (!live()) return;
        where = f.at[base] = [back.x, back.y, W().cellKey(base, row)];
      }
    } catch (e) { if (live()) st.tiles.forEach(function (t) { fail(t, (e && e.message) || String(e)); }); return; }
    var scale = 0, later = [];
    var show = async function (t, may) {
      try {
        var p;
        if (t.id === base) p = { x: where[0], y: where[1], m: [1, 0, 0, 1] };
        else {
          var bin = await move(t.id, may); if (!live()) return;
          if (!bin) { later.push(t); return; }
          p = await H.place(bin, where[0], where[1], LEVELS[2] / 2);
        }
        if (!live()) return;
        f.at[t.id] = [p.x, p.y, W().cellKey(t.id, row)]; t.warn = p.unmatched > 0.3 ? Math.round(100 * p.unmatched) : 0;
        await cut(t, await file(t.id), p, live); if (!live()) return;
        f.at[t.id] = f.at[t.id].slice(0, 3).concat([(Math.abs(t.m[0]) * f.size[0] + Math.abs(t.m[1]) * f.size[1]) / t.w, (Math.abs(t.m[2]) * f.size[0] + Math.abs(t.m[3]) * f.size[1]) / t.h]);      // (how large the place is there)
        t.state = 'ok'; paint(t);
      } catch (e) { if (live()) fail(t, (e && e.message) || String(e)); }
    };
    // first what is known already, three at a time; then the pages that have to be aligned first, one after the other
    var q = st.tiles.slice().sort(function (a, b) { return (b.id === base) - (a.id === base); });
    await Promise.all([0, 1, 2].map(async function () { while (q.length && live()) await show(q.shift(), null); }));
    if (!live()) return;
    if (later.length && ids.length >= 4 && !Object.keys(f.g).length) say('Groups are suggested once every copy is aligned.');
    later.forEach(function (t) { t.state = 'queue'; paint(t); });
    for (var i = 0; i < later.length && live(); i++) { later[i].state = 'align'; paint(later[i]); await show(later[i], live); }
    if (live() && !st.isNew && JSON.stringify(f.at) !== before) save(false);                                    // (the places in the other copies are kept with the finding)
    if (live()) await think(live, base, file, move);
  }
  function tile(id) { return st.tiles.filter(function (t) { return t.id === id; })[0]; }
  function fail(t, msg) { t.state = 'bad'; t.msg = msg; paint(t); }
  // the piece of the scan around the place, large enough for the widest view, so that changing the size needs no reading again
  // (drawn from the whole picture, never with createImageBitmap(file, x, y, w, h): for a photo that is stored sideways with a note to turn it
  //  (EXIF, usual for phones and cameras) the browsers cut that from the wrong end; owner, 28 Dec 2026: A-Z and CH-SGs showed bare paper)
  async function cut(t, file, p, live) {
    var whole = await createImageBitmap(file), w = whole.width, h = whole.height;
    try {
      if (!live()) return;
      var k = h / 3000, m = p.m.map(function (v) { return v * k; }), hw = LEVELS[LEVELS.length - 1] / 2, hh = hw * RATIO, cx = p.x * w, cy = p.y * h;
      var rx = Math.abs(m[0]) * hw + Math.abs(m[1]) * hh + 2, ry = Math.abs(m[2]) * hw + Math.abs(m[3]) * hh + 2;
      var x0 = Math.max(0, Math.floor(cx - rx)), y0 = Math.max(0, Math.floor(cy - ry)), x1 = Math.min(w, Math.ceil(cx + rx)), y1 = Math.min(h, Math.ceil(cy + ry));
      if (x1 - x0 < 2 || y1 - y0 < 2) throw new Error('This place lies outside the scan of this copy.');
      var c = document.createElement('canvas'); c.width = x1 - x0; c.height = y1 - y0; c.getContext('2d').drawImage(whole, -x0, -y0);
      drop(t); t.bmp = c; t.w = w; t.h = h; t.x = cx - x0; t.y = cy - y0; t.m = m;
    } finally { whole.close(); }
  }
  function drop(t) { if (t.bmp) t.bmp.width = t.bmp.height = 0; t.bmp = null; }            // (gives the memory back at once)
  function drawPiece(t) {
    var c = t.el && t.el.querySelector('canvas'); if (!c || !t.bmp) return;
    var r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, w = Math.max(1, Math.round(r.width * dpr)), h = Math.round(w * RATIO);
    c.width = w; c.height = h;
    var x = c.getContext('2d'), m = t.m, D = m[0] * m[3] - m[1] * m[2], s = w / LEVELS[st.view];
    x.fillStyle = '#dfe7e7'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high';
    // from the scan to the page as it lies in the copy all others are aligned onto (the straight step backwards), then to the size of the piece
    var a = s * m[3] / D, b = -s * m[2] / D, cc = -s * m[1] / D, d = s * m[0] / D;
    x.setTransform(a, b, cc, d, w / 2 - a * t.x - cc * t.y, h / 2 - b * t.x - d * t.y);
    x.drawImage(t.bmp, 0, 0);
  }

  /* ---------------------------------------------------------------- suggested groups, and copies that do not fit theirs */
  function say(t) { st.say = t || ''; var e = ui.box && ui.box.querySelector('#fd_say'); if (e) { e.textContent = st.say; e.className = 'fd-say' + (st.pend ? ' sug' : ''); } }
  function lettered() { return Object.keys(st.f.g).length > 0; }
  // once all pieces are there: the ink of every copy at this place, then either groups to suggest or a look at the groups there are
  async function think(live, base, file, move) {
    var ids = st.tiles.filter(function (t) { return t.state === 'ok'; }).map(function (t) { return t.id; }), f = st.f, a = f.at[base];
    if (!window.Differences || !a || ids.length < 4 || ids.length > 24) { say(''); return; }
    try {
      if (!lettered()) say('Comparing the copies \u2026');
      var I = await Differences.inkOf(st.row, base, ids, file, function (id) { return move(id, null); }); if (!live()) return;
      if (!I) { say(''); return; }
      var s = I.H / 3000, x = a[0] * I.W, y = a[1] * I.H, w = f.size[0] * s / 2, h = f.size[1] * s / 2;
      st.place = { ids: ids, I: I, base: base, box: [x - w, y - h, x + w, y + h].map(Math.round) };
      if (lettered()) { say(''); await check(); return; }
      var r = await H.helper(function (e) { return e.sort(I.list, I.W, I.H, st.place.box); }); if (!live()) return;
      st.sug = r;
      if (lettered()) { say(''); check(); return; }                          // (the user was faster)
      if (r.groups) suggest(); else say('No groups suggested: ' + (r.ink ? 'the copies differ here mostly in how thickly they are inked.' : 'the copies do not fall into clear groups here.'));
    } catch (e) { if (live()) say(''); }                                      // (only a help: the place can be looked at without it)
  }
  // which letter for which side: as at a finding of this page with the same groups; otherwise the copy on screen (or the reference copy) is in group A
  function suggest() {
    var P = st.place, r = st.sug, side = [[], []], L = null; r.groups.forEach(function (g, i) { if (g >= 0) side[g].push(P.ids[i]); });
    W().findList(st.row).forEach(function (o) {
      var of = function (l) { var s = {}; l.forEach(function (id) { if (o.g[id]) s[o.g[id]] = 1; }); s = Object.keys(s); return s.length === 1 && s[0] !== '?' ? s[0] : null; }, a = of(side[0]), b = of(side[1]);
      if (!L && o.id !== st.f.id && a && b && a !== b) L = [a, b];
    });
    if (!L) { var sh = H.shown(), me = sh && sh.row === st.row ? sh.pair[0] : P.base, k = side[0].indexOf(me) >= 0 ? 0 : side[1].indexOf(me) >= 0 ? 1 : side[0].length >= side[1].length ? 0 : 1; L = k ? ['B', 'A'] : ['A', 'B']; }
    side.forEach(function (l, k) { l.forEach(function (id) { st.f.g[id] = L[k]; }); });
    st.pend = true; st.touched = false; st.n = Math.max(2, groups(st.f)); st.more = (r.further || []).map(function (i) { return P.ids[i]; });
    say('Suggested groups. Nothing is saved until you confirm.'); redraw();
  }
  function confirmGroups() { if (!st.pend) return; var t = st.touched; st.pend = st.touched = false; st.more = null; say(''); save(true); redraw(); if (t) check(); }
  function clearGroups() { st.pend = st.touched = false; st.more = null; st.f.g = {}; st.n = groups(st.f); say(''); redraw(); }
  function redraw() { st.tiles.forEach(paint); layout(); renderHead(); renderEntry(); renderHints(); }
  // the groups there are, against the picture (a moment after the last change)
  function check() {
    clearTimeout(st.checkT); var P = st.place, my = st.token; if (!P || st.pend || !lettered()) { st.odd = []; renderHints(); return; }
    return new Promise(function (done) {
      st.checkT = setTimeout(async function () {
        try {
          var g = P.ids.map(function (id) { var k = st.f.g[id]; return k && k !== '?' ? k : null; }), r = await H.helper(function (e) { return e.sort(P.I.list, P.I.W, P.I.H, P.box, g); });
          if (my === st.token && ui.box) { st.odd = r.odd.map(function (o) { return { id: P.ids[o.i], g: g[o.i], like: o.like }; }); renderHints(); }
        } catch (e) { /* no hint then */ }
        done();
      }, 350);
    });
  }
  // The copies that stand differently in two findings. A group that is only divided further in one of them is no difference. (The same as deviants in
  // research/js/differences.js, which runs in the helper.)
  function deviants(p, q) {
    var ids = Object.keys(p).filter(function (id) { return p[id] !== '?' && q[id] && q[id] !== '?'; });
    var way = function (a, b) { var m = {}, out = []; ids.forEach(function (id) { var e = m[a[id]] = m[a[id]] || {}; (e[b[id]] = e[b[id]] || []).push(id); }); Object.keys(m).forEach(function (x) { Object.keys(m[x]).map(function (y) { return m[x][y]; }).sort(function (u, v) { return v.length - u.length; }).slice(1).forEach(function (l) { out = out.concat(l); }); }); return out; };
    var a = way(p, q), b = way(q, p); return { n: ids.length, odd: a.length <= b.length ? a : b };
  }
  function hints() {
    var f = st.f, odd = {}, ok = f.ok || {};
    if (!st.pend) st.odd.forEach(function (o) { if (f.g[o.id] === o.g && ok[o.id] !== o.g) odd[o.id] = { like: o.like, seen: true, at: [] }; });
    W().findList(st.row).forEach(function (o) {
      var d = o.id === f.id ? { n: 0, odd: [] } : deviants(f.g, o.g); if (d.n < 6 || !d.odd.length || d.odd.length > Math.max(1, Math.floor(d.n / 6))) return;           // (one or very few: more are simply other groups)
      d.odd.forEach(function (id) {
        if (ok[id] === f.g[id]) return;
        // with whom does it stand there? the letter most of those copies have here
        var c = {}; Object.keys(o.g).forEach(function (k) { if (k !== id && o.g[k] === o.g[id] && f.g[k] && f.g[k] !== '?') c[f.g[k]] = (c[f.g[k]] || 0) + 1; });
        var like = Object.keys(c).sort(function (x, y) { return c[y] - c[x]; })[0]; if (!like || like === f.g[id]) return;
        var e = odd[id] = odd[id] || { like: like, seen: false, at: [] }; e.at.push(o.place.trim() || 'another finding');
      });
    });
    return Object.keys(odd).map(function (id) { return Object.assign({ id: +id }, odd[id]); });
  }
  function renderHints() {
    var e = ui.box && ui.box.querySelector('#fd_hints'); if (!e) return;
    var h = '', l = hints(), mark = {};
    if (st.pend && st.more && st.more.length) {
      var g = st.f.g[st.more[0]], c = LETTERS[st.n]; st.more.forEach(function (id) { mark[id] = true; });
      h += '<div class="fd-hint"><span>' + esc(st.more.map(name).join(' and ')) + ' do not quite match the other copies in group ' + g + '. Perhaps a third version?</span>' + (c ? '<button type="button" class="ws-tb" data-more="1">Make them group ' + c + '</button>' : '') + '<button type="button" class="ws-tb" data-more="0">No, same as ' + g + '</button></div>';
    }
    l.slice(0, 3).forEach(function (o) {
      var n = esc(name(o.id)), g = st.f.g[o.id], at = o.at.length ? '\u201c' + esc(o.at[0]) + '\u201d' + (o.at.length > 1 ? ' and ' + (o.at.length - 1) + ' other place' + (o.at.length > 2 ? 's' : '') : '') : ''; mark[o.id] = true;
      h += '<div class="fd-hint"><span>' + (o.seen ? n + ' is in group ' + g + ', but here it looks more like group ' + o.like + '.' + (at ? ' It stands with those copies at ' + at + ' too.' : '') : 'At ' + at + ', ' + n + ' stands with the copies that are in group ' + o.like + ' here. Here it is in group ' + g + '. Is that right?') + '</span>' +
        '<button type="button" class="ws-tb" data-move="' + o.id + '" data-to="' + o.like + '">Put it in group ' + o.like + '</button><button type="button" class="ws-tb" data-right="' + o.id + '">Group ' + g + ' is right</button></div>';
    });
    if (l.length > 3) h += '<div class="fd-hint">' + (l.length - 3) + ' more copies to look at after these.</div>';
    e.innerHTML = h; st.tiles.forEach(function (t) { if (t.el) t.el.classList.toggle('odd', !!mark[t.id]); });
  }
  // changed groups that were not confirmed: ask before they are lost
  function leave(go) {
    if (!(st.pend && st.touched)) { go(); return; }
    var sc = W().modal('<h3>Keep your groups?</h3><p>You changed the suggested groups here but did not confirm them.</p><div class="acts"><button class="ws-tb" data-close>Stay here</button><button class="ws-tb" data-close id="fd-lose">Leave without saving</button><button class="ws-tb primary" data-close id="fd-keep">Confirm and go on</button></div>');
    sc.querySelector('#fd-lose').onclick = function () { st.touched = false; setTimeout(go, 0); };
    sc.querySelector('#fd-keep').onclick = function () { confirmGroups(); setTimeout(go, 0); };
  }

  /* ---------------------------------------------------------------- the screen: one place, every copy */
  function isOpen() { return !!ui.box; }
  // out: opened from an outline (js/differences.js): { i, n } = which of how many
  function open(row, f, isNew, out) {
    closeBox(); arm(false);
    st.out = out || null; st.row = row; st.f = f; st.isNew = !!isNew; st.typed = null; st.del = false; st.hover = null; st.n = groups(f);
    st.view = st.level; if (f.size) while (st.view < LEVELS.length - 1 && (LEVELS[st.view] < f.size[0] * 1.15 || LEVELS[st.view] * RATIO < f.size[1] * 1.15)) st.view++;      // (at least the whole outline)
    st.pend = st.touched = false; st.say = ''; st.sug = st.place = st.more = null; st.odd = []; clearTimeout(st.checkT);
    var b = ui.box = el('div', 'fd ws-vars'); b.setAttribute('role', 'dialog'); b.setAttribute('aria-label', 'One place in every copy'); b.tabIndex = -1;
    b.innerHTML = '<header class="fd-top"><button type="button" class="ws-tb" id="fd_back">&#8249; Back to the page</button><h2 id="fd_title"></h2><span class="fd-nav" id="fd_nav"></span><span class="fd-sp"></span><span class="fd-say" id="fd_say" role="status"></span>' +
      '<span class="fd-size">Show <button type="button" class="ws-tb" id="fd_less" aria-label="Show less of the page, larger">less</button><button type="button" class="ws-tb" id="fd_more" aria-label="Show more of the page, smaller">more</button> of the page</span></header>' +
      '<div class="fd-scroll"><div class="fd-secs" id="fd_grid"></div><p class="fd-miss" id="fd_miss"></p></div><div class="fd-hints" id="fd_hints"></div><div class="fd-entry" id="fd_entry"></div>';
    H.rc.appendChild(b); b.focus();
    b.addEventListener('click', onClick); b.addEventListener('input', onInput); document.addEventListener('keydown', onKey);
    b.addEventListener('pointerover', function (e) { var t = e.target.closest && e.target.closest('.fd-tile'); st.hover = t ? +t.dataset.c : null; });
    if (window.ResizeObserver) { ui.ro = new ResizeObserver(function () { columns(); st.tiles.forEach(drawPiece); }); ui.ro.observe(b.querySelector('#fd_grid')); }
    renderHead(); renderEntry(); load(++st.token);
  }
  function closeBox() {
    if (!ui.box) return;
    document.removeEventListener('keydown', onKey);
    st.token++; if (ui.ro) ui.ro.disconnect(); ui.box.remove(); ui.box = ui.ro = null;
    st.tiles.forEach(drop); st.tiles = [];
  }
  function back() { var r = st.row; closeBox(); renderList(); drawMarks(); if (window.Differences) Differences.render(); if (st.active && W().state().row !== r) H.goRow(r); }
  function renderHead() {
    var all = [], i = -1;
    W().findRows().forEach(function (r) { order(r).forEach(function (f) { if (f.id === st.f.id) i = all.length; all.push([r, f.id]); }); });
    ui.all = all; ui.idx = i;
    ui.box.querySelector('#fd_title').textContent = W().rowLabel(st.row);
    ui.box.querySelector('#fd_nav').innerHTML = st.out ? '<button type="button" class="ws-tb" data-out="-1" aria-label="Previous outline">&#8249;</button> Outline ' + st.out.i + ' of ' + st.out.n + ' <button type="button" class="ws-tb" data-out="1" aria-label="Next outline" title="Next outline (N)">&#8250;</button>' +
      (st.isNew && !st.pend ? ' <button type="button" class="ws-tb" id="fd_no" title="Only ink, a stain or damage: the outline goes away, and the next one is shown (X)">No difference here</button>' : '') : i < 0 ? '<span class="fd-new">New place, nothing recorded yet</span>' : all.length < 2 ? '' :
      '<button type="button" class="ws-tb" data-go="-1" aria-label="Previous finding"' + (i ? '' : ' disabled') + '>&#8249;</button> Finding ' + (i + 1) + ' of ' + all.length + ' <button type="button" class="ws-tb" data-go="1" aria-label="Next finding"' + (i < all.length - 1 ? '' : ' disabled') + '>&#8250;</button>';
    ui.box.querySelector('#fd_less').disabled = st.view === 0; ui.box.querySelector('#fd_more').disabled = st.view === LEVELS.length - 1;
  }
  function groups(f) { var n = 2; LETTERS.split('').forEach(function (g, i) { if (f.r[g] || Object.keys(f.g).some(function (k) { return f.g[k] === g; })) n = Math.max(n, i + 1); }); return n; }
  function letters() { return LETTERS.slice(0, st.n).split(''); }
  function choices(id) {
    var g = st.f.g[id];
    return letters().concat('?').map(function (k) { return '<button type="button" class="fd-l g' + (k === '?' ? 'q' : k) + '" data-g="' + k + '" aria-pressed="' + (g === k) + '" title="' + (k === '?' ? 'Cannot be told' : 'Group ' + k) + '" aria-label="' + esc(name(id)) + ': ' + (k === '?' ? 'cannot be told' : 'group ' + k) + '">' + k + '</button>'; }).join('');
  }
  function renderTiles() {
    var g = ui.box.querySelector('#fd_grid'), miss = W().copyList().filter(function (c) { return !W().cellKey(c.id, st.row); }); g.innerHTML = ''; ui.secs = {};
    st.tiles.forEach(function (t) {
      t.el = el('div', 'fd-tile'); t.el.dataset.c = t.id;
      t.el.innerHTML = '<div class="fd-pic"><canvas></canvas><p></p></div><div class="fd-cap"><b title="' + esc(name(t.id)) + '">' + esc(name(t.id)) + '</b><span class="fd-ls"></span></div>';
    });
    layout(); st.tiles.forEach(paint);
    ui.box.querySelector('#fd_miss').textContent = miss.length ? 'Without this page: ' + miss.map(function (c) { return name(c.id); }).join(', ') : '';
  }
  // the copies in their groups, one below the other; those without a group first: they are what is left to do
  function layout() {
    var box = ui.box && ui.box.querySelector('#fd_grid'); if (!box || !ui.secs) return;
    var by = {}; st.tiles.forEach(function (t) { var g = st.f.g[t.id] || ''; (by[g] = by[g] || []).push(t); }); st.most = 1;
    [''].concat(LETTERS.split(''), '?').forEach(function (k) {
      var s = ui.secs[k], l = by[k]; if (!l) { if (s) s.hidden = true; return; }
      if (!s) { s = ui.secs[k] = el('section', 'fd-sec', '<h3></h3><div class="fd-grid"></div>'); }
      s.hidden = false; box.appendChild(s); st.most = Math.max(st.most, l.length);
      var n = l.length + (l.length === 1 ? ' copy' : ' copies'), h = s.firstChild; h.hidden = !k && Object.keys(by).length === 1;
      h.innerHTML = k && k !== '?' ? '<i class="fd-l g' + k + '" aria-pressed="true">' + k + '</i>' + n : (k ? 'Cannot be told' : st.pend ? 'Not sure' : 'No group yet') + ' <span>' + n + '</span>';
      l.forEach(function (t) { s.lastChild.appendChild(t.el); });
    });
    columns();
  }
  function columns() {                                                      // all groups with pieces of the same size
    var box = ui.box && ui.box.querySelector('#fd_grid'); if (!box || !st.most) return;
    var w = box.parentNode.clientWidth - 28, n = Math.max(1, Math.min(Math.floor((w + 12) / 224), Math.max(2, st.most)));
    box.style.setProperty('--n', n); box.style.maxWidth = n * 420 + 'px';
  }
  function paint(t) {
    if (!t.el) return;
    var say = { wait: 'Opening the scan …', queue: 'Waiting to be aligned …', align: 'Aligning this page first …', bad: t.msg, ok: t.warn ? t.warn + ' % of the ink has no partner. Is this the same page?' : '' }[t.state];
    t.el.className = 'fd-tile ' + t.state + (t.warn ? ' warn' : '') + (st.f.g[t.id] ? ' has g' + (st.f.g[t.id] === '?' ? 'q' : st.f.g[t.id]) : '');
    t.el.querySelector('p').textContent = say || ''; t.el.querySelector('.fd-ls').innerHTML = choices(t.id);
    if (t.state === 'ok') drawPiece(t);
  }
  function renderEntry() {
    var f = st.f, e = ui.box.querySelector('#fd_entry'), cs = pageCopies(st.row);
    var count = function (g) { return cs.filter(function (c) { return f.g[c.id] === g; }).length; }, open = cs.filter(function (c) { return !f.g[c.id]; }).length;
    var same = Object.keys(f.g).length ? [] : W().findList(st.row).filter(function (x) { return x.id !== f.id && Object.keys(x.g).length; });
    ui.box.classList.toggle('pend', st.pend); e.classList.toggle('bar', st.pend);
    if (st.pend) {
      e.innerHTML = '<button type="button" class="ws-tb primary" id="fd_ok" title="Enter">Confirm these groups</button>' + (st.out && st.isNew ? '<button type="button" class="ws-tb" id="fd_no" title="Only ink, a stain or damage: the outline goes away, and the next one is shown (X)">No difference here</button>' : '') +
        '<button type="button" class="ws-tb" id="fd_clear" title="Put the copies into groups yourself">Clear all groups</button><span>Is a copy in the wrong group? Click its right letter first.</span>';
      return;
    }
    e.innerHTML = '<div class="fd-form"><label class="fd-place">Place <input id="fd_place" maxlength="120" placeholder="e.g. 1:12, or: line 1, column 5" value="' + esc(f.place) + '"></label>' +
      letters().map(function (g) {
        return '<div class="fd-g"><i class="fd-l g' + g + '" aria-pressed="true">' + g + '</i><input data-read="' + g + '" maxlength="300" aria-label="Reading of group ' + g + '" placeholder="Reading of group ' + g + '" value="' + esc(f.r[g] || '') + '"><button type="button" class="fd-l" data-none="' + g + '" title="Nothing is printed here in group ' + g + '" aria-label="Nothing is printed here in group ' + g + '">\u2297</button><span class="n">' + count(g) + '</span>' +
          (open ? '<button type="button" class="ct-tadvbtn" data-rest="' + g + '" title="Put every copy without a letter into group ' + g + '">' + (open === cs.length ? 'all ' : 'the other ') + open + '</button>' : '') + '</div>';
      }).join('') +
      '<div class="fd-row">' + (st.n < LETTERS.length ? '<button type="button" class="ct-tadvbtn" id="fd_addg">Add group ' + LETTERS[st.n] + '</button>' : '') +
      same.slice(-1).map(function (x) { return '<button type="button" class="ct-tadvbtn" data-same="' + esc(x.id) + '" title="Take over which copies are in which group; the readings stay empty">Same groups as ' + esc(x.place.trim() || 'the other finding') + '</button>'; }).join('') +
      (st.sug && st.sug.groups && !lettered() ? '<button type="button" class="ct-tadvbtn" id="fd_again">Suggest groups</button>' : '') + '</div>' +
      '<label class="fd-note">Note <input id="fd_note" maxlength="2000" placeholder="optional" value="' + esc(f.note) + '"></label></div>' +
      '<div class="fd-out"><div class="fd-outh"><span>As text</span><button type="button" class="ct-tadvbtn" id="fd_copy">Copy</button><span class="fd-sp"></span>' + (st.isNew ? '' : '<button type="button" class="ct-tadvbtn fd-del" id="fd_del">Delete this finding</button>') + '</div><pre id="fd_pre"></pre></div>';
    renderText();
  }
  function renderText() { var p = ui.box.querySelector('#fd_pre'); if (p) p.textContent = textOf(st.row, [st.f]); }
  // step: one undo step before the change. Typing in one field is one step.
  // Suggested groups are saved only when they are confirmed.
  function save(step) {
    if (st.pend) { st.touched = true; return; }
    var was = st.isNew; if (W().findPut(st.row, st.f, step)) st.isNew = false;
    if (was && !st.isNew) { renderHead(); var o = ui.box.querySelector('.fd-outh'); if (o && !o.querySelector('#fd_del')) o.appendChild(el('button', 'ct-tadvbtn fd-del', 'Delete this finding')).id = 'fd_del'; }
  }
  function assign(id, g) {
    if (st.f.g[id] === g) delete st.f.g[id]; else st.f.g[id] = g;
    var t = tile(id), a = document.activeElement, on = t && t.el && t.el.contains(a) ? a.dataset.g : null;
    st.typed = null; save(true); if (t) paint(t); layout(); renderEntry(); renderHints(); check();
    if (on) { var n = t.el.querySelector('[data-g="' + on + '"]'); if (n) n.focus({ preventScroll: true }); }              // (the letters were drawn anew: the keyboard stays where it was)
  }
  function onClick(e) {
    var b = e.target.closest('button'); if (!b) return;
    if (st.del && b.id !== 'fd_del') { st.del = false; var d0 = ui.box.querySelector('#fd_del'); if (d0) d0.textContent = 'Delete this finding'; }
    var t = b.closest('.fd-tile');
    if (t && b.dataset.g) assign(+t.dataset.c, b.dataset.g);
    else if (b.id === 'fd_ok') { confirmGroups(); ui.box.focus(); }
    else if (b.id === 'fd_clear') { clearGroups(); ui.box.focus(); }
    else if (b.id === 'fd_again') { suggest(); ui.box.focus(); }
    else if (b.dataset.more) { if (b.dataset.more === '1') { st.n++; st.more.forEach(function (id) { st.f.g[id] = LETTERS[st.n - 1]; }); st.touched = true; } st.more = null; redraw(); }
    else if (b.dataset.move) assign(+b.dataset.move, b.dataset.to);
    else if (b.dataset.right) { st.f.ok = st.f.ok || {}; st.f.ok[b.dataset.right] = st.f.g[b.dataset.right]; save(true); renderHints(); }
    else if (b.id === 'fd_back') leave(back);
    else if (b.id === 'fd_less' || b.id === 'fd_more') { st.level = st.view = Math.max(0, Math.min(LEVELS.length - 1, st.view + (b.id === 'fd_less' ? -1 : 1))); keep('bookcompare_find_level', st.level); renderHead(); st.tiles.forEach(drawPiece); }
    else if (b.dataset.go) leave(function () { go(+b.dataset.go); });
    else if (b.dataset.out) leave(function () { nextOut(+b.dataset.out); });
    else if (b.id === 'fd_no') nothing();
    else if (b.dataset.none) { st.f.r[b.dataset.none] = '\u2297'; st.typed = null; save(true); renderEntry(); }
    else if (b.dataset.rest) { pageCopies(st.row).forEach(function (c) { if (!st.f.g[c.id]) st.f.g[c.id] = b.dataset.rest; }); all(); }
    else if (b.dataset.same) { var o = W().findList(st.row).filter(function (x) { return x.id === b.dataset.same; })[0]; if (o) { st.f.g = o.g; st.n = Math.max(st.n, groups(st.f)); all(); } }
    else if (b.id === 'fd_addg') { st.n++; st.tiles.forEach(paint); renderEntry(); ui.box.querySelector('[data-read="' + LETTERS[st.n - 1] + '"]').focus(); }
    else if (b.id === 'fd_copy') copyText(ui.box.querySelector('#fd_pre').textContent, b);
    else if (b.id === 'fd_del') {
      if (!st.del) { st.del = true; b.textContent = 'Really delete? Click again'; return; }
      W().findDel(st.row, st.f.id); back(); H.say('Finding deleted.');
    }
    function all() { st.typed = null; save(true); redraw(); check(); }
  }
  function nextOut(d) { if (!Differences.showNext(d)) { back(); H.say('No outline is left on this page.'); } }
  function nothing() {                                                      // looked at: the copies do not differ here
    if (!st.isNew) return;
    W().findPut(st.row, { id: st.f.id, no: true, at: st.f.at }, true); nextOut(1);
  }
  function go(d) { var a = ui.all[ui.idx + d]; if (!a) return; var f = W().findList(a[0]).filter(function (x) { return x.id === a[1]; })[0]; if (f) open(a[0], f, false); }
  function onInput(e) {
    var i = e.target, k = i.id || i.dataset.read; if (i.tagName !== 'INPUT') return;
    if (i.id === 'fd_place') st.f.place = i.value; else if (i.id === 'fd_note') st.f.note = i.value; else if (i.dataset.read) { if (i.value) st.f.r[i.dataset.read] = i.value; else delete st.f.r[i.dataset.read]; }
    save(st.typed !== k); st.typed = k; renderText();
  }
  function onKey(e) {
    if (!ui.box || e.ctrlKey || e.metaKey || e.altKey || document.getElementById('ws-scrim')) return;
    var inp = e.target.tagName === 'INPUT';
    if (e.key === 'Escape') { if (inp) ui.box.focus(); else leave(back); e.preventDefault(); e.stopPropagation(); return; }
    if (inp) { if (e.key === 'Enter') { var l = [].slice.call(ui.box.querySelectorAll('.fd-form input')), n = l[l.indexOf(e.target) + 1]; if (n) n.focus(); else ui.box.focus(); } return; }
    if (st.out && (e.key === 'n' || e.key === 'N')) { var d = e.shiftKey ? -1 : 1; leave(function () { nextOut(d); }); e.preventDefault(); return; }
    if (st.pend && e.key === 'Enter' && e.target.tagName !== 'BUTTON') { confirmGroups(); e.preventDefault(); return; }
    if (st.out && st.isNew && (e.key === 'x' || e.key === 'X')) { nothing(); e.preventDefault(); return; }
    // the letter of a group with the pointer on a copy: the quick way
    var t = e.target.closest('.fd-tile'), id = st.hover != null ? st.hover : t ? +t.dataset.c : null, g = e.key.length === 1 ? e.key.toUpperCase() : '';
    if (id != null && g && (g === '?' || letters().indexOf(g) >= 0)) { assign(id, g); e.preventDefault(); }
  }

  /* ---------------------------------------------------------------- the pieces in the Compare tab */
  function build() {
    var pane = document.getElementById('pane_main'), content = pane && pane.querySelector('.pane__content'); if (!content) return;
    ui.layer = el('div', 'ct-ann fd-layer', '<div class="fd-pins"></div>'); ui.pins = ui.layer.firstChild; content.appendChild(ui.layer);
    ui.pins.addEventListener('pointerdown', function (e) { if (st.arm) e.stopPropagation(); });       // (no moving of the picture, no annotation)
    ui.rects = el('div', 'fd-rects'); content.insertBefore(ui.rects, content.querySelector('.ct-ann'));               // (under the annotations, over the outlines)
    var down = null, wait = 0, show = function (id) { var sh = H.shown(), f = sh && W().findList(sh.row).filter(function (x) { return x.id === id; })[0]; if (f) open(sh.row, f, false); };
    ui.rects.addEventListener('pointerdown', function (e) { down = [e.clientX, e.clientY]; });
    ui.rects.addEventListener('click', function (e) {                       // (a double-click zooms in there, as on an outline: js/differences.js)
      clearTimeout(wait); var p = e.target.closest('.fd-pin'); if (!p || e.detail > 1 || (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4)) return;
      wait = setTimeout(function () { if (st.active && !ui.box) show(p.dataset.f); }, 320);
    });
    ui.rects.addEventListener('keydown', function (e) { var p = e.target.closest('.fd-pin'); if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); show(p.dataset.f); } });
    ui.pins.addEventListener('click', function (e) {
      if (st.arm && !markAt(at(e))) H.say('Click a place on the page.');
    });
    pane.addEventListener('pointermove', function (e) { st.mouse = e; });
    pane.addEventListener('pointerleave', function () { st.mouse = null; });
    ui.body.addEventListener('click', function (e) {
      if (e.target.id === 'ct_mk') { Differences.click(e); return; }
      var b = e.target.closest('button'); if (!b) return;
      if (window.Differences && Differences.click(e)) return;
      if (b.id === 'fd_none') { W().findNone(W().state().row, true); renderList(); if (window.Differences) Differences.render(); return; }
      if (b.id === 'fd_mark') { if (!st.arm && (!H.shown() || H.stale())) H.say('Wait until the two pages are aligned.'); else arm(!st.arm); }
      else if (b.id === 'fd_exp') exportDialog();
      else if (b.dataset.id) { var r = +b.dataset.r, f = W().findList(r).filter(function (x) { return x.id === b.dataset.id; })[0]; if (f) open(r, f, false); }
    });
  }
  window.Findings = {
    init: function (parts) { H = parts; ui.body = parts.body; ui.val = parts.val; build(); if (window.Differences) Differences.init({ W: parts.W, shown: parts.shown, stale: parts.stale, tiles: parts.tiles, movement: parts.movement, helper: parts.helper, info: parts.info, changed: renderList, open: markAt }); },
    refresh: function () { renderList(); drawMarks(); if (window.Differences) Differences.refresh(); },
    setActive: function (on) { on = !!on; if (st.active === on) { if (on) renderList(); return; }
      if (window.Differences) setTimeout(function () { Differences.setActive(st.active); }, 0); st.active = on; if (!on) { closeBox(); arm(false); } renderList(); drawMarks(); },
    isOpen: isOpen,
    // keys of the Compare tab: M = the place under the pointer, Esc = no place after all. Returns true if the key was used.
    key: function (e) {
      if (!st.active) return false;
      if (e.key === 'Escape' && st.arm) { arm(false); return true; }
      if ((e.key === 'm' || e.key === 'M') && !H.stale()) { if (!(st.mouse && markAt(at(st.mouse)))) arm(!st.arm); return true; }
      return false;
    },
    text: allText                // (tests)
  };
})();
