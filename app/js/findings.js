/* Book Compare - findings: one place, every copy.

   A place that is clicked in the superimposed picture is shown as it looks in EVERY copy of the page, side by side. The user decides which copies
   agree (groups A, B, ...), types how each group reads, and takes the result away as text, in the form of a critical apparatus. The program
   suggests no groups and never sums them up for a whole copy (owner, 17 Nov 2026; PLAN.md 5.1): it only shows the place and writes down what
   the user decides.
   - A finding belongs to one place of one page, not to a pair of copies and not to a whole page: two places of a page may group differently.
   - "No letter" means not looked at yet, "?" means it cannot be told. Both are named in the text, so that nothing looks finished that is not.
   - The pieces are cut out of the scans as they are, only turned and scaled so that they lie the same way; nothing is bent. Where the place lies
     in a copy comes from the page's alignment (stored, or made when it is needed: CompareTab hands it over with H.movement).
   - Saved in the project (workspace.js, findPut). Looking at a place saves nothing: a finding exists from the first entry on.
   compare-tab.js starts this file (Findings.init) and tells it when the picture on screen changes (refresh). */
(function () {
  'use strict';
  var H = null, ui = {};
  var LETTERS = 'ABCDEFGH', LEVELS = [140, 220, 340, 520], RATIO = 0.75;       // LEVELS: how much of the page a piece shows (pixels at a page height of 3000), RATIO: height to width
  var st = { active: false, arm: false, row: null, f: null, isNew: false, tiles: [], token: 0, level: 1, typed: null, hover: null, mouse: null, del: false };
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
  function arm(on) { st.arm = !!on && st.active; if (ui.layer) ui.layer.classList.toggle('arm', st.arm); renderList(); }

  /* ---------------------------------------------------------------- the marks in the picture */
  function drawMarks() {
    if (!ui.layer) return;
    var sh = st.active ? H.shown() : null, h = '';
    if (sh) W().findList(sh.row).forEach(function (f) {
      var a = spot(f, sh.pair[0], sh.row); if (!a) return;
      h += '<button type="button" class="fd-pin" data-id="' + esc(f.id) + '" style="left:' + (a[0] * 100) + '%;top:' + (a[1] * 100) + '%" title="' + esc((f.place.trim() || 'Finding') + (short(f) ? ': ' + short(f) : '')) + '" aria-label="Open the finding ' + esc(f.place) + '"></button>';
    });
    ui.pins.innerHTML = h;
  }
  function at(e) { var r = ui.pins.getBoundingClientRect(); return r.width ? [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] : null; }
  function markAt(p, out) {
    var sh = H.shown(); arm(false);
    if (!sh || H.stale() || !p || p[0] < 0 || p[1] < 0 || p[0] > 1 || p[1] > 1) return false;
    var f = { id: Math.random().toString(36).slice(2, 10) + Date.now().toString(36), place: '', note: '', at: {}, g: {}, r: {}, made: new Date().toISOString() };
    f.at[sh.pair[0]] = [p[0], p[1], W().cellKey(sh.pair[0], sh.row)];
    open(sh.row, f, true, out);
    return true;
  }

  /* ---------------------------------------------------------------- finding the place in every copy and cutting it out */
  async function load(my) {
    var row = st.row, f = st.f, ids = pageCopies(row).map(function (c) { return c.id; });
    var known = ids.filter(function (id) { return spot(f, id, row); });
    var before = JSON.stringify(f.at);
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
        t.state = 'ok'; paint(t);
      } catch (e) { if (live()) fail(t, (e && e.message) || String(e)); }
    };
    // first what is known already, three at a time; then the pages that have to be aligned first, one after the other
    var q = st.tiles.slice().sort(function (a, b) { return (b.id === base) - (a.id === base); });
    await Promise.all([0, 1, 2].map(async function () { while (q.length && live()) await show(q.shift(), null); }));
    if (!live()) return;
    later.forEach(function (t) { t.state = 'queue'; paint(t); });
    for (var i = 0; i < later.length && live(); i++) { later[i].state = 'align'; paint(later[i]); await show(later[i], live); }
    if (live() && !st.isNew && JSON.stringify(f.at) !== before) save(false);                                    // (the places in the other copies are kept with the finding)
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
      drop(t); t.bmp = c; t.x = cx - x0; t.y = cy - y0; t.m = m;
    } finally { whole.close(); }
  }
  function drop(t) { if (t.bmp) t.bmp.width = t.bmp.height = 0; t.bmp = null; }            // (gives the memory back at once)
  function drawPiece(t) {
    var c = t.el && t.el.querySelector('canvas'); if (!c || !t.bmp) return;
    var r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, w = Math.max(1, Math.round(r.width * dpr)), h = Math.round(w * RATIO);
    c.width = w; c.height = h;
    var x = c.getContext('2d'), m = t.m, D = m[0] * m[3] - m[1] * m[2], s = w / LEVELS[st.level];
    x.fillStyle = '#dfe7e7'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high';
    // from the scan to the page as it lies in the copy all others are aligned onto (the straight step backwards), then to the size of the piece
    var a = s * m[3] / D, b = -s * m[2] / D, cc = -s * m[1] / D, d = s * m[0] / D;
    x.setTransform(a, b, cc, d, w / 2 - a * t.x - cc * t.y, h / 2 - b * t.x - d * t.y);
    x.drawImage(t.bmp, 0, 0);
  }

  /* ---------------------------------------------------------------- the screen: one place, every copy */
  function isOpen() { return !!ui.box; }
  // out: opened from an outline (js/differences.js): { i, n } = which of how many
  function open(row, f, isNew, out) {
    closeBox(); arm(false);
    st.out = out || null; st.row = row; st.f = f; st.isNew = !!isNew; st.typed = null; st.del = false; st.hover = null; st.n = groups(f);
    var b = ui.box = el('div', 'fd ws-vars'); b.setAttribute('role', 'dialog'); b.setAttribute('aria-label', 'One place in every copy'); b.tabIndex = -1;
    b.innerHTML = '<header class="fd-top"><button type="button" class="ws-tb" id="fd_back">&#8249; Back to the page</button><h2 id="fd_title"></h2><span class="fd-nav" id="fd_nav"></span><span class="fd-sp"></span>' +
      '<span class="fd-size">Show <button type="button" class="ws-tb" id="fd_less" aria-label="Show less of the page, larger">less</button><button type="button" class="ws-tb" id="fd_more" aria-label="Show more of the page, smaller">more</button> of the page</span></header>' +
      '<div class="fd-scroll"><div class="fd-grid" id="fd_grid"></div><p class="fd-miss" id="fd_miss"></p></div><div class="fd-entry" id="fd_entry"></div>';
    H.rc.appendChild(b); b.focus();
    b.addEventListener('click', onClick); b.addEventListener('input', onInput); document.addEventListener('keydown', onKey);
    b.addEventListener('pointerover', function (e) { var t = e.target.closest && e.target.closest('.fd-tile'); st.hover = t ? +t.dataset.c : null; });
    if (window.ResizeObserver) { ui.ro = new ResizeObserver(function () { st.tiles.forEach(drawPiece); }); ui.ro.observe(b.querySelector('#fd_grid')); }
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
      (st.isNew ? ' <button type="button" class="ws-tb" id="fd_no" title="Only ink, a stain or damage: the outline goes away, and the next one is shown (X)">No difference here</button>' : '') : i < 0 ? '<span class="fd-new">New place, nothing recorded yet</span>' : all.length < 2 ? '' :
      '<button type="button" class="ws-tb" data-go="-1" aria-label="Previous finding"' + (i ? '' : ' disabled') + '>&#8249;</button> Finding ' + (i + 1) + ' of ' + all.length + ' <button type="button" class="ws-tb" data-go="1" aria-label="Next finding"' + (i < all.length - 1 ? '' : ' disabled') + '>&#8250;</button>';
    ui.box.querySelector('#fd_less').disabled = st.level === 0; ui.box.querySelector('#fd_more').disabled = st.level === LEVELS.length - 1;
  }
  function groups(f) { var n = 2; LETTERS.split('').forEach(function (g, i) { if (f.r[g] || Object.keys(f.g).some(function (k) { return f.g[k] === g; })) n = Math.max(n, i + 1); }); return n; }
  function letters() { return LETTERS.slice(0, st.n).split(''); }
  function choices(id) {
    var g = st.f.g[id];
    return letters().concat('?').map(function (k) { return '<button type="button" class="fd-l g' + (k === '?' ? 'q' : k) + '" data-g="' + k + '" aria-pressed="' + (g === k) + '" title="' + (k === '?' ? 'Cannot be told' : 'Group ' + k) + '" aria-label="' + esc(name(id)) + ': ' + (k === '?' ? 'cannot be told' : 'group ' + k) + '">' + k + '</button>'; }).join('');
  }
  function renderTiles() {
    var g = ui.box.querySelector('#fd_grid'), miss = W().copyList().filter(function (c) { return !W().cellKey(c.id, st.row); }); g.innerHTML = ''; g.style.maxWidth = st.tiles.length * 420 + 'px';
    st.tiles.forEach(function (t) {
      t.el = el('div', 'fd-tile'); t.el.dataset.c = t.id;
      t.el.innerHTML = '<div class="fd-pic"><canvas></canvas><p></p></div><div class="fd-cap"><b title="' + esc(name(t.id)) + '">' + esc(name(t.id)) + '</b><span class="fd-ls"></span></div>';
      g.appendChild(t.el); paint(t);
    });
    ui.box.querySelector('#fd_miss').textContent = miss.length ? 'Without this page: ' + miss.map(function (c) { return name(c.id); }).join(', ') : '';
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
    e.innerHTML = '<div class="fd-form"><label class="fd-place">Place <input id="fd_place" maxlength="120" placeholder="e.g. 1:12, or: line 1, column 5" value="' + esc(f.place) + '"></label>' +
      letters().map(function (g) {
        return '<div class="fd-g"><i class="fd-l g' + g + '" aria-pressed="true">' + g + '</i><input data-read="' + g + '" maxlength="300" aria-label="Reading of group ' + g + '" placeholder="Reading of group ' + g + '" value="' + esc(f.r[g] || '') + '"><button type="button" class="fd-l" data-none="' + g + '" title="Nothing is printed here in group ' + g + '" aria-label="Nothing is printed here in group ' + g + '">\u2297</button><span class="n">' + count(g) + '</span>' +
          (open ? '<button type="button" class="ct-tadvbtn" data-rest="' + g + '" title="Put every copy without a letter into group ' + g + '">' + (open === cs.length ? 'all ' : 'the other ') + open + '</button>' : '') + '</div>';
      }).join('') +
      '<div class="fd-row">' + (st.n < LETTERS.length ? '<button type="button" class="ct-tadvbtn" id="fd_addg">Add group ' + LETTERS[st.n] + '</button>' : '') +
      same.slice(-1).map(function (x) { return '<button type="button" class="ct-tadvbtn" data-same="' + esc(x.id) + '" title="Take over which copies are in which group; the readings stay empty">Same groups as ' + esc(x.place.trim() || 'the other finding') + '</button>'; }).join('') + '</div>' +
      '<label class="fd-note">Note <input id="fd_note" maxlength="2000" placeholder="optional" value="' + esc(f.note) + '"></label></div>' +
      '<div class="fd-out"><div class="fd-outh"><span>As text</span><button type="button" class="ct-tadvbtn" id="fd_copy">Copy</button><span class="fd-sp"></span>' + (st.isNew ? '' : '<button type="button" class="ct-tadvbtn fd-del" id="fd_del">Delete this finding</button>') + '</div><pre id="fd_pre"></pre></div>';
    renderText();
  }
  function renderText() { var p = ui.box.querySelector('#fd_pre'); if (p) p.textContent = textOf(st.row, [st.f]); }
  // step: one undo step before the change. Typing in one field is one step.
  function save(step) {
    var was = st.isNew; if (W().findPut(st.row, st.f, step)) st.isNew = false;
    if (was && !st.isNew) { renderHead(); var o = ui.box.querySelector('.fd-outh'); if (o && !o.querySelector('#fd_del')) o.appendChild(el('button', 'ct-tadvbtn fd-del', 'Delete this finding')).id = 'fd_del'; }
  }
  function assign(id, g) {
    if (st.f.g[id] === g) delete st.f.g[id]; else st.f.g[id] = g;
    var t = tile(id), a = document.activeElement, on = t && t.el && t.el.contains(a) ? a.dataset.g : null;
    st.typed = null; save(true); if (t) paint(t); renderEntry();
    if (on) { var n = t.el.querySelector('[data-g="' + on + '"]'); if (n) n.focus({ preventScroll: true }); }              // (the letters were drawn anew: the keyboard stays where it was)
  }
  function onClick(e) {
    var b = e.target.closest('button'); if (!b) return;
    if (st.del && b.id !== 'fd_del') { st.del = false; var d0 = ui.box.querySelector('#fd_del'); if (d0) d0.textContent = 'Delete this finding'; }
    var t = b.closest('.fd-tile');
    if (t && b.dataset.g) assign(+t.dataset.c, b.dataset.g);
    else if (b.id === 'fd_back') back();
    else if (b.id === 'fd_less' || b.id === 'fd_more') { st.level = Math.max(0, Math.min(LEVELS.length - 1, st.level + (b.id === 'fd_less' ? -1 : 1))); keep('bookcompare_find_level', st.level); renderHead(); st.tiles.forEach(drawPiece); }
    else if (b.dataset.go) go(+b.dataset.go);
    else if (b.dataset.out) nextOut(+b.dataset.out);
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
    function all() { st.typed = null; save(true); st.tiles.forEach(paint); renderEntry(); }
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
    if (e.key === 'Escape') { if (inp) ui.box.focus(); else back(); e.preventDefault(); e.stopPropagation(); return; }
    if (inp) { if (e.key === 'Enter') { var l = [].slice.call(ui.box.querySelectorAll('.fd-form input')), n = l[l.indexOf(e.target) + 1]; if (n) n.focus(); else ui.box.focus(); } return; }
    if (st.out && (e.key === 'n' || e.key === 'N')) { nextOut(e.shiftKey ? -1 : 1); e.preventDefault(); return; }
    if (st.out && st.isNew && (e.key === 'x' || e.key === 'X')) { nothing(); e.preventDefault(); return; }
    // the letter of a group with the pointer on a copy: the quick way
    var t = e.target.closest('.fd-tile'), id = st.hover != null ? st.hover : t ? +t.dataset.c : null, g = e.key.length === 1 ? e.key.toUpperCase() : '';
    if (id != null && g && (g === '?' || letters().indexOf(g) >= 0)) { assign(id, g); e.preventDefault(); }
  }

  /* ---------------------------------------------------------------- the pieces in the Compare tab */
  function build() {
    var pane = document.getElementById('pane_main'), content = pane && pane.querySelector('.pane__content'); if (!content) return;
    ui.layer = el('div', 'ct-ann fd-layer', '<div class="fd-pins"></div>'); ui.pins = ui.layer.firstChild; content.appendChild(ui.layer);
    ui.pins.addEventListener('pointerdown', function (e) { if (st.arm || e.target.closest('.fd-pin')) e.stopPropagation(); });       // (no moving of the picture, no annotation)
    ui.pins.addEventListener('click', function (e) {
      var p = e.target.closest('.fd-pin');
      if (st.arm) { if (!markAt(at(e))) H.say('Click a place on the page.'); return; }
      if (p) { var sh = H.shown(), f = sh && W().findList(sh.row).filter(function (x) { return x.id === p.dataset.id; })[0]; if (f) open(sh.row, f, false); }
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
