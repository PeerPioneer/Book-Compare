/* Book Compare - findings: one place, every copy.

   A place that is clicked in the superimposed picture is shown as it looks in EVERY copy of the page, side by side. The user decides which copies
   agree (groups A, B, ...), types how each group reads, and takes the result away as text, in the form of a critical apparatus. The program
   never sums the groups up for a whole copy of the book (owner, 17 Nov 2026; PLAN.md 5.1); the versions of one page are in js/versions.js.
   - Suggested groups (owner, 29 Dec 2026; before: none): once all copies are shown and four or more have the page, the copies that look alike there
     are put together (research/js/differences.js, sortPlace). Nothing is saved until the user confirms; a copy the program is not sure of gets no
     letter; where the copies only differ in how thickly they are inked, no groups are suggested.
   - Hints, never errors: a copy that looks more like another group than like its own, or that stands elsewhere than at the other findings of the page.
     Both can be right (Liber ff. 213r and 214r: CZ-Jm and F-Pn change sides), so "it is right" is kept with the finding (f.ok) and the hint stays away.
   - On top of each other (owner, 29 Dec 2026): the same place in all copies shown, one over the other (js/on-top.js), beside a list of the copies.
   - A type that drifts (the same day): a type that came loose moved a little more from copy to copy, so the copies do not fall into groups; they stand in a line
     from the least to the farthest shift. The program measures (research/js/stack.js) and suggests early, middle and late; the user confirms or changes it. Such a finding (f.kind
     'drift', f.s: E, M, L or ? for every copy) has no letters and is never mixed with the groups. Which end is early can not be seen in the type itself.
   - Marks for a single copy (owner, 30 Dec 2026: "a user should be able to mark a difference that is unique to one copy in a way that is different from the group"), in
     place of a letter: only in this copy, printed like this (it may be the only copy left of a version) or origin not known; altered later: stamped, handwritten,
     erased. f.own: { copy: { k, r } }, k one of KIND, r the reading there. In the text the copy is named by its siglum, with the signs of the owner's dissertation (p. 192).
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
    pend: false, touched: false, say: '', sug: null, place: null, odd: [], mode: 'side', S: null, off: {}, look: 'lines', sets: [null, null], top: 2 };        // pend: the letters are only suggested; sug: what was suggested; place: the ink of the copies there; odd: copies that look like another group
                                                                               // mode: 'side' or 'top' (on top of each other); S: the pieces laid on each other; off: copies not shown there; look, sets, top: what is drawn and how large
  var KIND = { U: 'printed like this', N: 'origin not known', S: 'stamped', H: 'handwritten', R: 'erased', L: 'kind not given' };       // U, N: only in this copy; S, H, R, L: altered later (L: carried over from trial 7)
  var STAGE = { E: 'Early', M: 'Middle', L: 'Late' }, TINT = { A: '#0b6f92', B: '#b3264a', C: '#7a5b00', D: '#04724d', E: '#073b4c', F: '#a34410', G: '#5b3f9e', H: '#6b2f5f' };
  var SIZE = [120, 70];                                                       // how large a place is that was marked by hand (pixels at a page height of 3000)
  try { st.level = Math.max(0, Math.min(LEVELS.length - 1, +(localStorage.getItem('bookcompare_find_level') || 1))); } catch (e) { /* private mode */ }

  function W() { return H.W(); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function keep(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  function name(id) { return W().copyLabel(id) || '(removed copy)'; }
  function isDrift(f) { return f.kind === 'drift'; }
  function entries(f) { return isDrift(f) ? (f.s = f.s || {}) : f.g; }                              // what is recorded for every copy: a stage or a letter
  function marks(f) { return f.own || {}; }
  function altered(k) { return 'SHRL'.indexOf(k) >= 0; }
  function recorded(f) { return Object.keys(entries(f)).length > 0 || !isDrift(f) && Object.keys(marks(f)).length > 0; }
  // the copies with a mark, as text: [{ ids, k, t }]; the same mark and reading together
  function markLines(f, ids) {
    var out = []; ids.forEach(function (id) {
      var m = marks(f)[id]; if (!m) return; var v = (m.r || '').trim(), w = v.indexOf('\\') < 0 ? '\\' + v + '/' : v;
      var t = m.k === 'R' ? v || '\u2295' : !v ? '(' + (m.k === 'U' ? '' : (m.k === 'L' ? 'altered later' : KIND[m.k]) + ', ') + 'no reading given)' : m.k === 'U' ? v : m.k === 'N' ? v + ' (origin not known)' : m.k === 'S' ? w + ' (stamped)' : m.k === 'H' ? w : v + ' (altered later)';
      var o = out.filter(function (x) { return x.t === t && x.k === m.k; })[0]; if (o) o.ids.push(id); else out.push({ ids: [id], k: m.k, t: t });
    }); return out;
  }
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
  // The whole page, once its versions are confirmed (js/versions.js): the groups are the versions, with their names and numbers
  function versionsOf(row, list) {
    if (!window.Versions || !W().versGet(row)) return null; var ids = pageCopies(row).map(function (c) { return c.id; }), sug = Versions.suggest(list, ids, W().refFor(row)), l = Versions.saved(W(), row, sug); if (!l) return null;
    var sig = {}; ids.forEach(function (id) { sig[id] = ''; });
    return { cs: ids, sig: sig, open: sug.open, groups: l.map(function (v) {
      return { name: v.name, n: v.n, of: v.ids, solo: v.solo, sig: list.map(function (f) { var c = {}; v.ids.forEach(function (id) { var g = f.g[id]; if (g && g !== '?') c[g] = (c[g] || 0) + 1; }); return Object.keys(c).sort(function (a, b) { return c[b] - c[a]; })[0] || (v.ids.every(function (id) { return marks(f)[id]; }) ? '*' : '?'); }) };
    }).sort(function (a, b) { return (a.solo ? '~' : a.name) < (b.solo ? '~' : b.name) ? -1 : 1; }) };
  }
  function pageGroups(row, list) {
    var cs = pageCopies(row).map(function (c) { return c.id; }), sig = {}, seen = {};
    cs.forEach(function (id) { sig[id] = list.map(function (f) { return marks(f)[id] ? '*' : f.g[id] || ' '; }).join(''); if (sig[id].indexOf('*') < 0) seen[sig[id]] = true; });
    var last = function (k) { return k.replace(/[? ]/g, '~'); };                   // (what is not decided comes last)
    var real = Object.keys(seen).filter(function (k) { return /[A-H]/.test(k); }).sort(function (a, b) { return last(a) < last(b) ? -1 : 1; }), own = real.every(function (k) { return k === k[0].repeat(k.length); });
    var letter = function (n) { return n < 26 ? String.fromCharCode(65 + n) : letter(Math.floor(n / 26) - 1) + letter(n % 26); };
    // a copy with a mark of its own at one place belongs where its other places belong
    var home = {}, open = []; cs.forEach(function (id) { var q = sig[id]; if (q.indexOf('*') < 0) { home[id] = q; return; } if (!/[A-H]/.test(q)) return; var fit = real.filter(function (k) { return q.split('').every(function (c, i) { return c === '*' || c === k[i]; }); }); if (fit.length === 1) home[id] = fit[0]; else open.push(id); });
    return { cs: cs, sig: sig, open: open, groups: real.map(function (k, n) { return { sig: k, name: own ? k[0] : letter(n), of: cs.filter(function (id) { return home[id] === k; }) }; }) };
  }
  // which way a type moved, in words
  function wayOf(dir) { var x = dir[0], y = dir[1], a = Math.abs(y) > 0.38 ? (y < 0 ? 'up' : 'down') : '', b = Math.abs(x) > 0.38 ? (x < 0 ? 'left' : 'right') : ''; return a && b ? a + ' and to the ' + b : a || 'to the ' + b; }
  function inStage(row, f, k) { return pageCopies(row).map(function (c) { return c.id; }).filter(function (id) { return k ? f.s[id] === k : !f.s[id]; }).sort(function (a, b) { return (f.d[a] || 0) - (f.d[b] || 0); }); }
  function driftText(row, f, V) {
    var out = [(f.place.trim() || '(no place given)') + '\tType that moved ' + wayOf(f.dir)];
    var K = [['early', 'E'], ['middle', 'M'], ['late', 'L'], ['uncertain', '?'], ['not checked yet', '']];
    if (V) V.groups.forEach(function (g) { var t = K.map(function (k) { var l = inStage(row, f, k[1]).filter(function (id) { return g.of.indexOf(id) >= 0; }); return l.length ? k[0] + ' ' + l.map(name).join(', ') : ''; }).filter(Boolean).join('; '); if (t) out.push('\t' + (g.solo ? name(g.of[0]) : g.name) + '\t' + t); });      // (within the versions: drift is wear, a version is a change)
    else K.forEach(function (k) { var l = inStage(row, f, k[1]); if (l.length) out.push('\t' + k[0] + '\t' + l.map(name).join(', ')); });
    if (f.note.trim()) out.push('\t' + f.note.trim()); return out;
  }
  // whole: all findings of the page, then with its confirmed versions
  function textOf(row, every, whole) {
    var list = every.filter(function (f) { return !isDrift(f); }), drift = every.filter(isDrift), V = whole ? versionsOf(row, list) : null, P = V || pageGroups(row, list), any = list.some(function (f) { return Object.keys(marks(f)).length; }), out = [pageName(row)], names = function (l) { return l.map(name).join(', '); };
    var line = function (t, l) { if (l.length) out.push(t + ': ' + names(l) + '.'); };
    if (V) { P.groups.forEach(function (g) { line((g.solo ? 'Version of its own' : 'Group ' + g.name) + (g.n ? ' (' + g.n + ')' : ''), g.of); }); line('Not placed', V.open); }
    else if (list.length || !drift.length) {
      if (P.groups.length > 1 || !any) P.groups.forEach(function (g) { line('Group ' + g.name, g.of); });
      line('Uncertain', P.cs.filter(function (id) { return !/[A-H]/.test(P.sig[id]) && P.sig[id].indexOf('?') >= 0; }));
      line('Not placed', P.open); line('Not checked yet', P.cs.filter(function (id) { return !P.sig[id].trim(); }));
    }
    line('Page missing', W().copyList().map(function (c) { return c.id; }).filter(function (id) { return P.cs.indexOf(id) < 0; }));
    list.forEach(function (f, n) {
      var by = [], place = f.place.trim() || '(no place given)', none = '(no reading given)';                      // groups that read the same share one line: "B, C   lis"
      P.groups.forEach(function (g) {
        var k = g.sig[n]; if (g.solo && !f.g[g.of[0]] || k === '*') return; var r = k === '?' ? '(uncertain)' : k === ' ' ? '(not checked yet)' : (f.r[k] || '').trim() || none;
        var same = r !== none && by.filter(function (x) { return x.r === r; })[0];
        var gn = g.solo ? name(g.of[0]) : g.name; if (same) same.g.push(gn); else if (!by.some(function (x) { return x.k === k && x.g.push(gn); })) by.push({ k: k, r: r, g: [g.solo ? name(g.of[0]) : g.name] });
      });
      var single = markLines(f, P.cs); if (single.length && by.length === 1 && P.cs.every(function (id) { return marks(f)[id] || /[A-H]/.test(f.g[id] || ''); })) by[0].g = ['all others'];                  // ("all others" when only single copies differ, as in the dissertation)
      single.forEach(function (x) { by.push({ g: x.ids.map(name), r: x.t }); });
      var own = place.length > 7 || !by.length; if (own) out.push(place);     // ("1:12" beside the readings, "line 1, column 5" above them)
      by.forEach(function (x, i) { out.push((own || i ? '' : place) + '\t' + x.g.join(', ') + '\t' + x.r); });
      if (f.note.trim()) out.push('\t' + f.note.trim());
    });
    drift.forEach(function (f) { out = out.concat(driftText(row, f, V)); });
    return out.join('\n');
  }
  function allText() { return W().findRows().map(function (r) { return textOf(r, order(r), true); }).join('\n\n') + '\n'; }
  function short(f) {                                                       // for the list: "7:9  lis | -"
    if (isDrift(f)) return 'moved ' + wayOf(f.dir) + ': ' + ['E', 'M', 'L'].map(function (k) { var n = Object.keys(f.s).filter(function (id) { return f.s[id] === k; }).length; return n ? n + ' ' + STAGE[k].toLowerCase() : ''; }).filter(Boolean).join(', ');
    var r = LETTERS.split('').filter(function (g) { return f.r[g]; }).map(function (g) { return f.r[g]; });
    return r.concat(markLines(f, Object.keys(marks(f)).map(Number)).map(function (x) { return (x.ids.length > 2 ? x.ids.length + ' copies' : x.ids.map(name).join(', ')) + ': ' + x.t; })).join(' | ');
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
  // below the findings of a page: its versions, or the way to them
  function versionsLine(r, l) {
    var ids = pageCopies(r).map(function (c) { return c.id; }); if (!window.Versions || !l.some(function (f) { return Versions.used(f, ids); })) return '';
    var s = Versions.saved(W(), r, Versions.suggest(l, ids, W().refFor(r)));
    return '<button type="button" class="fd-vers" data-vers="' + r + '"><b>Versions of this page</b><span>' + (s ? esc(s.map(function (v) { return (v.solo ? name(v.ids[0]) : v.name) + (v.n ? ' (' + v.n + ')' : ''); }).join(' \u2192 ')) : W().versGet(r) ? 'changed since confirmed' : 'not confirmed yet') + '</span></button>';
  }
  function renderList() {
    if (!ui.body) return;
    var rows = W().findRows(), n = 0, now = W().state().row, h = '';
    var item = function (r, f) {
      return '<li><button type="button" class="fd-item" data-r="' + r + '" data-id="' + esc(f.id) + '"><b>' + esc(f.place.trim() || 'No place given') + '</b><span>' + esc(short(f)) + '</span></button></li>';
    };
    rows.sort(function (a, b) { return a === now ? -1 : b === now ? 1 : a - b; }).forEach(function (r) {
      var l = order(r); n += l.length;
      h += '<div class="ct-sub">' + esc(W().rowLabel(r)) + (r === now ? ' <span>(this page)</span>' : '') + '</div><ul class="fd-list">' + l.map(function (f) { return item(r, f); }).join('') + '</ul>' + versionsLine(r, l);
    });
    ui.val.textContent = n ? String(n) : '';
    var no = W().findNone(now), none = no ? '<div class="df-btns"><button type="button" class="ct-tadvbtn" id="fd_none" title="Their outlines come back">Forget ' + no + ' “No difference here” on this page</button></div>' : '';
    var html = '<button type="button" class="fd-mark' + (st.arm ? ' on' : '') + '" id="fd_mark" aria-pressed="' + st.arm + '">' + (st.arm ? 'Now click the place in the picture' : 'Mark a place') + '</button>' +
      '<p class="fd-tip">' + (st.arm ? 'Esc: cancel' : 'Or rest the pointer on the place and press <kbd>M</kbd>. The place is then shown in every copy.') + '</p>' + (window.Differences ? Differences.menu() : '') + none + h +
      (n ? '<button type="button" class="ct-tapply fd-exp" id="fd_exp">Export as text …</button>' : '');
    if (ui.html !== html || !ui.body.firstChild) { ui.html = html; ui.body.innerHTML = html; }                    // (drawn anew only when something changed: a button must not vanish under the pointer)
  }
  function arm(on) { st.arm = !!on && st.active; if (ui.layer) { ui.layer.classList.toggle('arm', st.arm); ui.rects.classList.toggle('arm', st.arm); } renderList(); }

  /* ---------------------------------------------------------------- the marks in the picture */
  // a rectangle as large as the outline was, with a check mark once the copies are in groups (owner, 29 Dec 2026; before: a circle)
  function drawMarks() {
    if (!ui.layer) return;
    var sh = st.active ? H.shown() : null, h = '';
    if (sh) W().findList(sh.row).forEach(function (f) {
      var a = spot(f, sh.pair[0], sh.row); if (!a) return;
      var w = a[3] || 0.06, t = a[4] || 0.024, p = 0.0025, done = recorded(f);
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
    if (live() && st.mode === 'top') stack();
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
  function lettered() { return recorded(st.f); }
  // once all pieces are there: the ink of every copy at this place, then either groups to suggest or a look at the groups there are
  async function think(live, base, file, move) {
    var ids = st.tiles.filter(function (t) { return t.state === 'ok'; }).map(function (t) { return t.id; }), f = st.f, a = f.at[base];
    if (!window.Differences || !a || ids.length < 4 || ids.length > 24 || isDrift(f)) { if (!st.pend) say(''); return; }
    try {
      if (!lettered()) say('Comparing the copies \u2026');
      var I = await Differences.inkOf(st.row, base, ids, file, function (id) { return move(id, null); }); if (!live()) return;
      if (!I) { say(''); return; }
      var s = I.H / 3000, x = a[0] * I.W, y = a[1] * I.H, w = f.size[0] * s / 2, h = f.size[1] * s / 2;
      st.place = { ids: ids, I: I, base: base, box: [x - w, y - h, x + w, y + h].map(Math.round) };
      if (isDrift(st.f)) return;
      if (lettered()) { say(''); await check(); return; }
      var r = await H.helper(function (e) { return e.sort(I.list, I.W, I.H, st.place.box); }); if (!live()) return;
      st.sug = r; if (isDrift(st.f)) return;
      if (lettered()) { say(''); check(); return; }                          // (the user was faster)
      if (r.groups) suggest(); else say('No groups suggested: ' + (r.ink ? 'the copies differ here mostly in how thickly they are inked.' : 'the copies do not fall into clear groups here.'));
      if (!r.groups && await stack() && live()) renderHints();               // (perhaps a type that drifts)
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
  function confirmGroups() { if (!st.pend) return; var t = st.touched; if (isDrift(st.f)) { st.f.g = {}; st.f.r = {}; st.f.ok = {}; delete st.f.own; } st.pend = st.touched = false; st.more = null; say(''); save(true); redraw(); if (t) check(); }
  function clearGroups() { st.pend = st.touched = false; st.more = null; st.f.g = {}; delete st.f.own; st.n = groups(st.f); say(''); redraw(); }
  function redraw() { st.tiles.forEach(paint); layout(); renderHead(); renderEntry(); renderHints(); }
  // the groups there are, against the picture (a moment after the last change)
  function check() {
    clearTimeout(st.checkT); var P = st.place, my = st.token; if (!P || st.pend || isDrift(st.f) || !lettered()) { st.odd = []; renderHints(); return; }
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
    var f = st.f, odd = {}, ok = f.ok || {}; if (isDrift(f)) return [];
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
    if (!lettered() && !isDrift(st.f) && st.S && st.S.line.moves) h += '<div class="fd-hint"><span>No groups, but a type seems to have moved here, a little more from copy to copy: ' + wayOf(st.S.line.dir) + ', by up to ' + share(st.S.line.range, st.S.frame) + ' of its height.</span><button type="button" class="ws-tb" data-drift="1">Sort by shift</button></div>';
    if (st.pend && !isDrift(st.f) && st.more && st.more.length) {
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
    var sc = W().modal('<h3>Keep your ' + (isDrift(st.f) ? 'stages' : 'groups') + '?</h3><p>You changed the suggested ' + (isDrift(st.f) ? 'stages' : 'groups') + ' here but did not confirm them.</p><div class="acts"><button class="ws-tb" data-close>Stay here</button><button class="ws-tb" data-close id="fd-lose">Leave without saving</button><button class="ws-tb primary" data-close id="fd-keep">Confirm and go on</button></div>');
    sc.querySelector('#fd-lose').onclick = function () { st.touched = false; setTimeout(go, 0); };
    sc.querySelector('#fd-keep').onclick = function () { confirmGroups(); setTimeout(go, 0); };
  }

  /* ---------------------------------------------------------------- on top of each other, and types that drift */
  function share(px, frame) { return Math.round(100 * px / Math.max(8, frame[3] - frame[1])) + '%'; }
  // The pieces laid exactly on each other (a few seconds, once for a place). frame: around the type to be measured, in pixels of the pieces; without: the one
  // of this finding, otherwise the type that moves most
  function stack(frame) {
    var l = st.tiles.filter(function (t) { return t.state === 'ok' && t.bmp; }), base = W().refFor(st.row), my = st.token, key; l.sort(function (a, b) { return (b.id === base) - (a.id === base); }); key = l.map(function (t) { return t.id; }).join();
    if (l.length < 2 || !st.f.size) return Promise.resolve(null);
    if (!frame && st.S && st.S.key === key) return Promise.resolve(st.S);
    if (!frame && st.wait && st.wait.key === key) return st.wait.p;
    var old = st.S && st.S.key === key ? st.S : null, P = old ? { w: old.w, h: old.h, place: old.place } : OnTop.pieces(l, st.f.size);
    if (!frame && isDrift(st.f) && st.f.frame) frame = st.f.frame.map(function (v, i) { return v + (i & 1 ? P.h : P.w) / 2; });
    var p = H.helper(function (e) { return my === st.token ? e.stack({ pieces: P.list || null, ink: old ? old.ink : null, w: P.w, h: P.h, place: P.place, frame: frame || null }) : null; }).then(function (r) {
      if (my !== st.token || !r) return null;
      st.S = Object.assign(r, { key: key, ids: l.map(function (t) { return t.id; }), w: P.w, h: P.h, place: P.place, edge: old ? old.edge : null, two: null }); st.wait = null; renderTop(); return st.S;
    }, function (e) { if (my === st.token) { st.wait = null; st.topErr = (e && e.message) || String(e); renderTop(); } return null; });
    st.wait = { key: key, p: p }; renderTop(); return p;
  }
  // the copies in a line: what was measured becomes a suggestion (nothing is saved until it is confirmed)
  async function drift(frame) {
    var my = st.token; if (st.mode !== 'top') { st.mode = 'top'; showMode(); }
    if (st.tiles.filter(function (t) { return t.state === 'ok'; }).length < 3) { H.say('At least three copies are needed for this.'); return; }
    say('Measuring how far the type has moved \u2026'); var S = await stack(frame); if (!S || my !== st.token) { if (my === st.token) say(''); return; }
    var f = st.f, L = S.line; if (!isDrift(f)) st.was = { g: f.g, own: f.own, sug: st.pend };
    f.kind = 'drift'; f.s = {}; f.d = {}; f.dir = L.dir.slice(); f.err = S.err; f.frame = S.frame.map(function (v, i) { return Math.round(v - (i & 1 ? S.h : S.w) / 2); });
    S.ids.forEach(function (id, i) { if (L.d[i] != null) f.d[id] = L.d[i]; if (L.moves) f.s[id] = L.stage[i]; });
    // early and late as at the types of this page that were put in line before
    st.as = null; var best = 0, all = W().findList(st.row); all.forEach(function (o) { if (o.id === f.id || !isDrift(o)) return; var c = together(f.d, o.d); if (Math.abs(c) > Math.abs(best)) { best = c; st.as = o.place.trim() || 'the other type'; } });
    // (better: a difference where it is known which reading is earlier; the copies with it belong to the early end)
    all.forEach(function (o) { if (!o.old || isDrift(o)) return; var a = [], b = []; Object.keys(f.d).forEach(function (id) { if (o.g[id] === o.old) a.push(f.d[id]); else if (o.g[id] && o.g[id] !== '?') b.push(f.d[id]); }); if (a.length < 2 || b.length < 2) return; var m = function (l) { return l.reduce(function (x, y) { return x + y; }, 0) / l.length; }, c = (m(b) - m(a)) / Math.max(1e-6, L.range); if (Math.abs(c) > 0.25) { best = c; st.as = o.place.trim() || 'the other difference'; } });
    if (best < 0) swap();
    st.pend = L.moves; st.touched = !st.isNew; say(L.moves ? 'Suggested stages. Nothing is saved until you confirm.' : 'Nothing in this frame moves by more than can be measured. Draw another frame, or give the stages yourself.'); redraw();
  }
  function together(a, b) { var k = Object.keys(a).filter(function (i) { return b[i] != null; }), m = function (o) { return k.reduce(function (s, i) { return s + o[i]; }, 0) / k.length; }, x = m(a), y = m(b), p = 0, q = 0, r = 0; k.forEach(function (i) { p += (a[i] - x) * (b[i] - y); q += (a[i] - x) * (a[i] - x); r += (b[i] - y) * (b[i] - y); }); return k.length < 4 || !q || !r ? 0 : p / Math.sqrt(q * r); }
  function swap() { var f = st.f, m = Math.max.apply(0, Object.keys(f.d).map(function (k) { return f.d[k]; }).concat(0)); Object.keys(f.d).forEach(function (k) { f.d[k] = m - f.d[k]; }); Object.keys(f.s).forEach(function (k) { f.s[k] = { E: 'L', L: 'E' }[f.s[k]] || f.s[k]; }); f.dir = f.dir.map(function (v) { return -v || 0; }); }
  function noDrift() {                                                      // back to groups: the letters there were, or a new suggestion
    var f = st.f, w = st.was; ['kind', 's', 'd', 'dir', 'frame', 'err'].forEach(function (k) { delete f[k]; }); f.g = w ? w.g : {}; if (w && w.own) f.own = w.own; f.r = f.r || {}; st.was = null; st.pend = !!(w && w.sug); st.touched = false; st.n = groups(f);
    if (!lettered() && st.sug && st.sug.groups) suggest(); else { say(st.pend ? 'Suggested groups. Nothing is saved until you confirm.' : ''); redraw(); }
  }
  function posOf(id) {                                                      // 0..1: from the least to the farthest shift
    var f = st.f, S = st.S, d = null, m = 0; if (isDrift(f)) { d = f.d[id]; Object.keys(f.d).forEach(function (k) { m = Math.max(m, f.d[k]); }); } else if (S && S.line.moves) { d = S.line.d[S.ids.indexOf(id)]; m = S.line.range; }
    return d == null || !m ? null : d / m;
  }
  function colorOf(id) { var g = isDrift(st.f) ? null : st.f.g[id], m = isDrift(st.f) ? null : marks(st.f)[id], p; if (m) return m.k === 'U' ? '#1b2a2a' : m.k === 'N' ? '#6b7c7c' : '#c98500'; if (g) return TINT[g] || '#7b8c8c'; if (!isDrift(st.f) && lettered()) return '#7b8c8c'; p = posOf(id); return p == null ? '#7b8c8c' : OnTop.ramp(p); }
  function showMode() {
    var top = st.mode === 'top'; ui.box.querySelector('.fd-scroll').hidden = top; ui.box.querySelector('#fd_ontop').hidden = !top; ui.box.classList.toggle('top', top);
    ui.box.querySelectorAll('[data-view]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.view === st.mode)); }); renderHead();
    if (top) { stack(); renderTop(); } else { columns(); st.tiles.forEach(drawPiece); }
  }
  // two sets: groups, stages or single copies
  function setsThere() {
    var m = entries(st.f), l = [], S = st.S; if (!S) return l;
    (isDrift(st.f) ? ['E', 'M', 'L'] : LETTERS.split('')).forEach(function (k) { var c = S.ids.filter(function (id) { return m[id] === k; }); if (c.length) l.push({ k: k, t: (isDrift(st.f) ? STAGE[k] : 'Group ' + k) + ' (' + c.length + ')', ids: c }); });
    if (!isDrift(st.f)) { var al = S.ids.filter(function (id) { var x = marks(st.f)[id]; return x && altered(x.k); }); if (al.length > 1) l.push({ k: 'alt', t: 'Altered later (' + al.length + ')', ids: al }); }
    var n = l.length; S.ids.slice().sort(function (a, b) { var p = posOf(a), q = posOf(b); return (p == null ? 2 : p) - (q == null ? 2 : q); }).forEach(function (id) { l.push({ k: 'c' + id, t: name(id), ids: [id] }); }); l.n = n; return l;
  }
  function renderTop() {
    var e = ui.box && ui.box.querySelector('#fd_ontop'); if (!e || e.hidden) return;
    var S = st.S, m = entries(st.f), dr = isDrift(st.f), un = !dr && !lettered(), list = e.querySelector('#ot_list'), sets = setsThere(), bar = dr || (un && S && S.line.moves), h = '', pos = list.scrollTop;
    e.querySelector('#ot_say').textContent = S && !st.wait ? '' : st.wait ? (S ? 'Measuring \u2026' : 'Laying the copies exactly on top of each other \u2026') : st.topErr || (st.tiles.every(function (t) { return t.state === 'ok' || t.state === 'bad'; }) ? 'At least two copies with this place are needed.' : 'Opening the scans \u2026');
    e.querySelector('#ot_hint').textContent = !S || lettered() && !dr ? '' : dr ? 'Another type? Click it, or draw a frame around it.' : 'Did one type move a little from copy to copy? Click it, or draw a frame around it.';
    e.querySelectorAll('[data-look]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.look === st.look)); });
    // which two sets: what was chosen, otherwise the first and the last of the groups or stages, otherwise the first and the last copy in line
    var pick = [0, 1].map(function (i) { return sets.filter(function (x) { return x.k === st.sets[i]; })[0] || (sets.n >= 2 ? sets[i ? sets.n - 1 : 0] : sets[i ? sets.length - 1 : sets.n]); }), box = e.querySelector('#ot_sets'); st.pick = pick; box.hidden = st.look !== 'two' || !sets.length;
    if (!box.hidden) box.innerHTML = [0, 1].map(function (i) { return '<label><i style="background:' + OnTop.colors()[i] + '"></i><select data-set="' + i + '" aria-label="' + (i ? 'Second' : 'First') + ' set">' + sets.map(function (x, n) { return (n === sets.n && n ? '<option disabled>\u2014</option>' : '') + '<option value="' + x.k + '"' + (pick[i] === x ? ' selected' : '') + '>' + esc(x.t) + '</option>'; }).join('') + '</select></label>'; }).join('') + '<span>black: both</span>';
    var on = st.tiles.filter(function (t) { return !st.off[t.id]; }).length;
    h = '<div class="ot-all">' + on + ' of ' + st.tiles.length + ' copies shown <button type="button" class="ct-tadvbtn" data-all="1"' + (on === st.tiles.length ? ' disabled' : '') + '>all</button><button type="button" class="ct-tadvbtn" data-all="0"' + (on ? '' : ' disabled') + '>none</button></div>';
    sections().forEach(function (s) {
      var tiles = s.tiles.slice(); if (un && bar) tiles.sort(function (a, b) { var p = posOf(a.id), q = posOf(b.id); return (p == null ? 2 : p) - (q == null ? 2 : q); });
      h += (s.head ? '<h3>' + s.head + '</h3>' : '') + tiles.map(function (t) {
        var p = posOf(t.id), i = S ? S.ids.indexOf(t.id) : -1, no = S && (i < 0 || !S.ink[i]), d = dr ? st.f.d[t.id] : S && S.line.d[i];
        return '<div class="ot-row' + (st.off[t.id] ? ' off' : '') + '" data-c="' + t.id + '"><label title="' + esc(name(t.id)) + '"><input type="checkbox" data-show' + (st.off[t.id] ? '' : ' checked') + (no ? ' disabled' : '') + '><i style="background:' + colorOf(t.id) + '"></i><b>' + esc(name(t.id)) + '</b></label>' +
          (bar ? '<span class="ot-far" title="' + (p == null ? 'Could not be measured' : 'Moved by ' + share(d, S ? S.frame : [0, 0, 0, 32]) + ' of the height of the type') + '">' + (p == null ? '' : '<i style="width:' + Math.max(2, 100 * p).toFixed(1) + '%;background:' + colorOf(t.id) + '"></i>') + '</span>' : '<span class="ot-far none"></span>') + '<span class="fd-ls">' + choices(t.id) + '</span></div>';
      }).join('');
    });
    list.innerHTML = h; list.scrollTop = pos; drawTop();
  }
  function drawTop(frame) {
    var c = ui.box && ui.box.querySelector('#ot_cv'), S = st.S; if (!c || !c.offsetParent || !S) return; var at = function (id) { return S.ids.indexOf(id); }, on = function (id) { return !st.off[id] || id === st.hover; };
    ui.T = OnTop.draw(c, { S: S, view: OnTop.LEVELS[st.top], mode: st.look, list: S.ids.filter(on).map(function (id) { return { i: at(id), color: colorOf(id), hot: st.hover === id }; }), sets: (st.pick || []).map(function (p) { return p ? p.ids.filter(function (id) { return !st.off[id] || p.ids.length === 1; }).map(at) : []; }), frame: frame || (isDrift(st.f) ? S.around : null) });
  }
  function framed(b) {                                                      // a frame was drawn, or a type was clicked
    var S = st.S; if (!S) return; if (b.length === 2) { var x = b[0], y = b[1]; b = S.letters.filter(function (l) { return x > l[0] - 3 && x < l[2] + 3 && y > l[1] - 3 && y < l[3] + 3; }).sort(function (p, q) { return (p[2] - p[0]) * (p[3] - p[1]) - (q[2] - q[0]) * (q[3] - q[1]); })[0]; if (!b) { drawTop(); return; } }
    if (b[2] - b[0] < 5 || b[3] - b[1] < 5) { drawTop(); return; } if (b[2] - b[0] > 300 || b[3] - b[1] > 200) { drawTop(); H.say('Draw the frame around one type or one word.'); return; }
    drift(b.map(Math.round));
  }

  /* ---------------------------------------------------------------- the screen: one place, every copy */
  function isOpen() { return !!ui.box; }
  // out: opened from an outline (js/differences.js): { i, n } = which of how many
  function open(row, f, isNew, out) {
    closeBox(); arm(false); st.from = null;
    st.out = out || null; st.row = row; st.f = f; st.isNew = !!isNew; st.typed = null; st.del = false; st.hover = null; st.n = groups(f);
    st.view = st.level; if (f.size) while (st.view < LEVELS.length - 1 && (LEVELS[st.view] < f.size[0] * 1.15 || LEVELS[st.view] * RATIO < f.size[1] * 1.15)) st.view++;      // (at least the whole outline)
    st.pend = st.touched = false; st.say = ''; st.sug = st.place = st.more = null; st.odd = []; clearTimeout(st.checkT); st.S = st.wait = st.was = st.as = st.split = null; st.off = {}; st.sets = [null, null]; st.topErr = '';
    if (isDrift(f) && f.frame) st.mode = 'top'; st.top = 0; var need = f.size || SIZE; while (st.top < OnTop.LEVELS.length - 1 && OnTop.LEVELS[st.top] < Math.max(need[0] * 1.5, need[1] * 2.4)) st.top++;
    var b = ui.box = el('div', 'fd ws-vars'); b.setAttribute('role', 'dialog'); b.setAttribute('aria-label', 'One place in every copy'); b.tabIndex = -1;
    b.innerHTML = '<header class="fd-top"><button type="button" class="ws-tb" id="fd_back">&#8249; Back to the page</button><h2 id="fd_title"></h2><span class="fd-nav" id="fd_nav"></span><span class="fd-sp"></span><span class="fd-say" id="fd_say" role="status"></span>' +
      '<span class="ct-seg fd-view" role="group" aria-label="How the copies are shown"><button type="button" data-view="side" title="Every copy for itself (S)">Side by side</button><button type="button" data-view="top" title="All copies in one picture (S)">On top of each other</button></span>' +
      '<span class="fd-size">Show <button type="button" class="ws-tb" id="fd_less" aria-label="Show less of the page, larger">less</button><button type="button" class="ws-tb" id="fd_more" aria-label="Show more of the page, smaller">more</button> of the page</span></header>' +
      '<div class="fd-scroll"><div class="fd-secs" id="fd_grid"></div><p class="fd-miss" id="fd_miss"></p></div>' +
      '<div class="fd-ontop" id="fd_ontop" hidden><div class="ot-pic"><canvas id="ot_cv"></canvas><p id="ot_say" role="status"></p><div class="ot-bar"><span class="ct-seg" role="group" aria-label="What is drawn"><button type="button" data-look="lines">Outlines</button><button type="button" data-look="two">Two colors</button></span><span id="ot_sets" hidden></span></div><p id="ot_hint"></p></div><div class="ot-list" id="ot_list"></div></div>' +
      '<div class="fd-hints" id="fd_hints"></div><div class="fd-entry" id="fd_entry"></div>';
    H.rc.appendChild(b); b.focus();
    b.addEventListener('click', onClick); b.addEventListener('input', onInput); document.addEventListener('keydown', onKey);
    b.addEventListener('pointerdown', function (e) { if (ui.menu && !e.target.closest('.fd-menu, [data-menu]')) closeMenu(); });
    b.addEventListener('pointerover', function (e) { var t = e.target.closest && e.target.closest('.fd-tile, .ot-row'), was = st.hover; st.hover = t ? +t.dataset.c : null; if (st.mode === 'top' && was !== st.hover) drawTop(); });
    b.addEventListener('change', function (e) { var d = e.target.dataset; if (d.set) { st.sets[+d.set] = e.target.value; renderTop(); } else if ('show' in d) { var id = +e.target.closest('.ot-row').dataset.c; if (e.target.checked) delete st.off[id]; else st.off[id] = true; renderTop(); var i = ui.box.querySelector('.ot-row[data-c="' + id + '"] input'); if (i) i.focus({ preventScroll: true }); } });
    if (window.ResizeObserver) { ui.ro = new ResizeObserver(function () { if (st.mode === 'top') drawTop(); else { columns(); st.tiles.forEach(drawPiece); } }); ui.ro.observe(b.querySelector('#fd_grid')); ui.ro.observe(b.querySelector('#ot_cv')); }
    OnTop.framing(b.querySelector('#ot_cv'), function () { return !!st.S && !st.wait && st.look === 'lines' && (isDrift(st.f) || !lettered()); }, function () { return ui.T; }, function (f) { drawTop(f); }, framed);
    ++st.token; renderEntry(); showMode(); load(st.token);
  }
  function closeBox() {
    if (!ui.box) return;
    document.removeEventListener('keydown', onKey);
    st.token++; closeMenu(); if (ui.ro) ui.ro.disconnect(); ui.box.remove(); ui.box = ui.ro = null;
    st.tiles.forEach(drop); st.tiles = [];
  }
  function back() { var r = st.row, v = st.from; closeBox(); if (v != null) { st.from = null; Versions.open(v); return; } renderList(); drawMarks(); if (window.Differences) Differences.render(); if (st.active && W().state().row !== r) H.goRow(r); }
  function renderHead() {
    var all = [], i = -1;
    W().findRows().forEach(function (r) { order(r).forEach(function (f) { if (f.id === st.f.id) i = all.length; all.push([r, f.id]); }); });
    ui.all = all; ui.idx = i;
    ui.box.querySelector('#fd_title').textContent = W().rowLabel(st.row);
    ui.box.querySelector('#fd_nav').innerHTML = st.out ? '<button type="button" class="ws-tb" data-out="-1" aria-label="Previous outline">&#8249;</button> Outline ' + st.out.i + ' of ' + st.out.n + ' <button type="button" class="ws-tb" data-out="1" aria-label="Next outline" title="Next outline (N)">&#8250;</button>' +
      (st.isNew && !st.pend ? ' <button type="button" class="ws-tb" id="fd_no" title="Only ink, a stain or damage: the outline goes away, and the next one is shown (X)">No difference here</button>' : '') : i < 0 ? '<span class="fd-new">New place, nothing recorded yet</span>' : all.length < 2 ? '' :
      '<button type="button" class="ws-tb" data-go="-1" aria-label="Previous finding"' + (i ? '' : ' disabled') + '>&#8249;</button> Finding ' + (i + 1) + ' of ' + all.length + ' <button type="button" class="ws-tb" data-go="1" aria-label="Next finding"' + (i < all.length - 1 ? '' : ' disabled') + '>&#8250;</button>';
    var top = st.mode === 'top'; ui.box.querySelector('#fd_less').disabled = (top ? st.top : st.view) === 0; ui.box.querySelector('#fd_more').disabled = top ? st.top === OnTop.LEVELS.length - 1 : st.view === LEVELS.length - 1;
  }
  function groups(f) { var n = 2; LETTERS.split('').forEach(function (g, i) { if (f.r[g] || Object.keys(f.g).some(function (k) { return f.g[k] === g; })) n = Math.max(n, i + 1); }); return n; }
  function letters() { return LETTERS.slice(0, st.n).split(''); }
  function choices(id) {
    var g = st.f.g[id];
    if (isDrift(st.f)) return ['E', 'M', 'L', '?'].map(function (k) { return '<button type="button" class="fd-l s' + (k === '?' ? 'q' : k) + '" data-g="' + k + '" aria-pressed="' + (st.f.s[id] === k) + '" title="' + (STAGE[k] || 'Not sure') + '" aria-label="' + esc(name(id)) + ': ' + (STAGE[k] || 'not sure').toLowerCase() + '">' + k + '</button>'; }).join('');
    return letters().concat('?').map(function (k) { return '<button type="button" class="fd-l g' + (k === '?' ? 'q' : k) + '" data-g="' + k + '" aria-pressed="' + (g === k) + '" title="' + (k === '?' ? 'Cannot be told' : 'Group ' + k) + '" aria-label="' + esc(name(id)) + ': ' + (k === '?' ? 'cannot be told' : 'group ' + k) + '">' + k + '</button>'; }).join('') +
      '<button type="button" class="fd-l fd-dots" data-menu="' + id + '" aria-haspopup="menu" aria-pressed="' + !!marks(st.f)[id] + '" title="Only in this copy, or altered later" aria-label="' + esc(name(id)) + ': only in this copy, or altered later">\u22ef</button>';
  }
  // the menu for a mark on a single copy. peers: the copies that can get the same mark in one step (its group, or those with the same mark)
  function peers(id) { var f = st.f, m = marks(f)[id], g = f.g[id]; return pageCopies(st.row).map(function (c) { return c.id; }).filter(function (i) { return m ? marks(f)[i] && marks(f)[i].k === m.k : g && g !== '?' && f.g[i] === g; }); }
  function openMenu(b, id) {
    var was = ui.menu && +ui.menu.dataset.c === id; closeMenu(); if (was) return;
    var m = marks(st.f)[id] || {}, p = peers(id), e = ui.menu = el('div', 'fd-menu'); e.dataset.c = id; e.setAttribute('role', 'menu'); e.setAttribute('aria-label', name(id));
    var item = function (k, t) { return '<button type="button" role="menuitemradio" aria-checked="' + (m.k === k) + '" data-mark="' + k + '">' + t + '</button>'; };
    e.innerHTML = '<h4>Only in this copy</h4>' + item('U', 'Printed like this') + item('N', 'Origin not known') + '<h4>Altered later</h4>' + item('S', 'Stamped') + item('H', 'Handwritten') + item('R', 'Erased') +
      (p.length > 1 && !(m.k && !altered(m.k)) ? '<label><input type="checkbox" id="fd_peers"> for all ' + p.length + ' copies ' + (m.k ? 'with this mark' : 'of group ' + st.f.g[id]) + '</label>' : '') + (m.k ? '<hr><button type="button" role="menuitem" data-mark="">Take the mark away</button>' : '');
    ui.box.appendChild(e); var r = b.getBoundingClientRect(), o = ui.box.getBoundingClientRect(), y = r.bottom - o.top + 4; if (y + e.offsetHeight > o.height - 6) y = Math.max(6, r.top - o.top - e.offsetHeight - 4);
    e.style.top = y + 'px'; e.style.left = Math.max(6, Math.min(o.width - e.offsetWidth - 6, r.right - o.left - e.offsetWidth)) + 'px'; (e.querySelector('[aria-checked="true"]') || e.querySelector('button')).focus({ preventScroll: true });
  }
  function dots(id) { return ui.box.querySelector((st.mode === 'top' ? '.ot-row' : '.fd-tile') + '[data-c="' + id + '"] [data-menu]'); }      // its button (side by side and on top of each other each have one)
  function closeMenu() { if (ui.menu) ui.menu.remove(); ui.menu = null; }
  function mark(id, k) {
    var f = st.f, all = ui.menu && ui.menu.querySelector('#fd_peers'), l = all && all.checked && altered(k) ? peers(id) : [id]; closeMenu(); f.own = f.own || {};
    // a whole group that gets a mark takes its reading along; a single copy taken out of a group reads something else there
    var gone = LETTERS.split('').filter(function (g) { var c = Object.keys(f.g).filter(function (i) { return f.g[i] === g; }); return k && c.length && c.every(function (i) { return l.indexOf(+i) >= 0; }); });
    l.forEach(function (i) { var g = f.g[i], old = f.own[i]; if (k) { f.own[i] = { k: k, r: old ? old.r : gone.indexOf(g) >= 0 && k !== 'R' ? f.r[g] || '' : '' }; delete f.g[i]; } else delete f.own[i]; }); gone.forEach(function (g) { delete f.r[g]; });
    if (!Object.keys(f.own).length) delete f.own; st.typed = null; save(true); redraw(); check();
    var n = dots(id); if (n) { n.focus({ preventScroll: true }); n.closest('.ot-row, .fd-tile').scrollIntoView({ block: 'nearest' }); }      // (it went to another section)
  }
  function renderTiles() {
    var g = ui.box.querySelector('#fd_grid'), miss = W().copyList().filter(function (c) { return !W().cellKey(c.id, st.row); }); g.innerHTML = ''; ui.secs = {};
    st.tiles.forEach(function (t) {
      t.el = el('div', 'fd-tile'); t.el.dataset.c = t.id;
      t.el.innerHTML = '<div class="fd-pic"><canvas></canvas><p></p><span class="fd-tag" hidden></span></div><div class="fd-cap"><b title="' + esc(name(t.id)) + '">' + esc(name(t.id)) + '</b><span class="fd-ls"></span></div>';
    });
    layout(); st.tiles.forEach(paint);
    ui.box.querySelector('#fd_miss').textContent = miss.length ? 'Without this page: ' + miss.map(function (c) { return name(c.id); }).join(', ') : '';
  }
  // the copies in their groups (or stages), one below the other; those without one first: they are what is left to do
  function sections() {
    var by = {}, m = entries(st.f), dr = isDrift(st.f), kind = function (t) { return 'UNSHRL'.indexOf(marks(st.f)[t.id].k); };
    st.tiles.forEach(function (t) { var g = !dr && marks(st.f)[t.id] ? '!' : m[t.id] || ''; (by[g] = by[g] || []).push(t); }); if (by['!']) by['!'].sort(function (a, b) { return kind(a) - kind(b); });
    return (dr ? ['', 'E', 'M', 'L', '?'] : [''].concat(LETTERS.split(''), '!', '?')).filter(function (k) { return by[k]; }).map(function (k) {
      var l = by[k], n = l.length + (l.length === 1 ? ' copy' : ' copies'); if (dr) l.sort(function (a, b) { var p = posOf(a.id), q = posOf(b.id); return (p == null ? 2 : p) - (q == null ? 2 : q); });
      return { k: (dr ? 's' : '') + k, tiles: l, head: k === '!' ? 'Marked copies <span>' + n + '</span>' : dr ? (k === '?' ? 'Not sure' : STAGE[k] || 'No stage yet') + ' <span>' + n + '</span>' : k && k !== '?' ? '<i class="fd-l g' + k + '" aria-pressed="true">' + k + '</i>' + n : !k && Object.keys(by).length === 1 ? '' : (k ? 'Cannot be told' : st.pend ? 'Not sure' : 'No group yet') + ' <span>' + n + '</span>' };
    });
  }
  function layout() {
    var box = ui.box && ui.box.querySelector('#fd_grid'); if (!box || !ui.secs) return;
    Object.keys(ui.secs).forEach(function (k) { ui.secs[k].hidden = true; }); st.most = 1;
    sections().forEach(function (d) {
      var s = ui.secs[d.k] || (ui.secs[d.k] = el('section', 'fd-sec', '<h3></h3><div class="fd-grid"></div>')), h = s.firstChild;
      s.hidden = false; box.appendChild(s); st.most = Math.max(st.most, d.tiles.length); h.hidden = !d.head; h.innerHTML = d.head;
      d.tiles.forEach(function (t) { s.lastChild.appendChild(t.el); });
    });
    columns(); renderTop();
  }
  function columns() {                                                      // all groups with pieces of the same size
    var box = ui.box && ui.box.querySelector('#fd_grid'); if (!box || !st.most) return;
    var w = box.parentNode.clientWidth - 28, n = Math.max(1, Math.min(Math.floor((w + 12) / 224), Math.max(2, st.most)));
    box.style.setProperty('--n', n); box.style.maxWidth = n * 420 + 'px';
  }
  function paint(t) {
    if (!t.el) return;
    var say = { wait: 'Opening the scan …', queue: 'Waiting to be aligned …', align: 'Aligning this page first …', bad: t.msg, ok: t.warn ? t.warn + ' % of the ink has no partner. Is this the same page?' : '' }[t.state];
    var m = isDrift(st.f) ? null : marks(st.f)[t.id], tag = t.el.querySelector('.fd-tag');
    t.el.className = 'fd-tile ' + t.state + (t.warn ? ' warn' : '') + (m ? ' own m' + (altered(m.k) ? 'X' : m.k) : '') + (entries(st.f)[t.id] || m ? ' has' : ''); tag.textContent = !m ? '' : m.k === 'U' ? 'only in this copy' : m.k === 'L' ? 'altered later' : KIND[m.k]; tag.hidden = !m;
    t.el.querySelector('p').textContent = say || ''; var c = choices(t.id); if (t.c !== c || !t.el.querySelector('.fd-ls').firstChild) t.el.querySelector('.fd-ls').innerHTML = t.c = c;      // (drawn anew only when they change: while the pictures open, a click or the keyboard's place could get lost)
    if (t.state === 'ok') drawPiece(t);
  }
  function renderEntry() {
    var f = st.f, e = ui.box.querySelector('#fd_entry'), cs = pageCopies(st.row);
    var count = function (g) { return cs.filter(function (c) { return f.g[c.id] === g; }).length; }, open = cs.filter(function (c) { return !f.g[c.id] && !marks(f)[c.id]; }).length;
    var same = Object.keys(f.g).length ? [] : W().findList(st.row).filter(function (x) { return x.id !== f.id && Object.keys(x.g).length; });
    ui.box.classList.toggle('pend', st.pend); e.classList.toggle('bar', st.pend);
    var dr = isDrift(f), no = st.out && st.isNew ? '<button type="button" class="ws-tb" id="fd_no" title="Only ink, a stain or damage: the outline goes away, and the next one is shown (X)">No difference here</button>' : '';
    if (dr) {
      var far = 0, S = st.S; Object.keys(f.d).forEach(function (k) { far = Math.max(far, f.d[k]); });
      var info = far && f.frame ? 'Moved ' + wayOf(f.dir) + ', by up to ' + share(far, f.frame) + ' of the height of the type. Copies closer together than ' + share(f.err, f.frame) + ' cannot be told apart.' : '';
      e.classList.toggle('bar', st.pend);
      if (st.pend) {
        e.innerHTML = '<button type="button" class="ws-tb primary" id="fd_ok" title="Enter">Confirm these stages</button>' + no + '<button type="button" class="ws-tb" id="fd_swap" title="The type itself does not show which end is early">Swap early and late</button><button type="button" class="ws-tb" id="fd_nodrift" title="The copies differ in what is printed here">Use groups instead</button>' +
          '<span>' + esc(info) + ' ' + (st.as ? 'Early and late as at \u201c' + esc(st.as) + '\u201d.' : 'Which end is early is only a guess: swap them if you know better.') + '</span>'; return;
      }
      e.innerHTML = '<div class="fd-form"><label class="fd-place">Place <input id="fd_place" maxlength="120" placeholder="e.g. the 1 in 10" value="' + esc(f.place) + '"></label><label class="fd-note">Note <input id="fd_note" maxlength="2000" placeholder="optional" value="' + esc(f.note) + '"></label><p class="fd-xnote">' + esc(info) + '</p>' +
        '<div class="fd-row"><button type="button" class="ct-tadvbtn" id="fd_swap" title="The type itself does not show which end is early">Swap early and late</button><button type="button" class="ct-tadvbtn" id="fd_measure" title="Suggest the stages once more">Measure again</button><button type="button" class="ct-tadvbtn" id="fd_nodrift">Use groups instead</button></div></div>' + outPart();
      renderText(); return;
    }
    if (st.pend) {
      e.innerHTML = '<button type="button" class="ws-tb primary" id="fd_ok" title="Enter">Confirm these groups</button>' + no +
        '<button type="button" class="ws-tb" id="fd_clear" title="Put the copies into groups yourself">Clear all groups</button><button type="button" class="ws-tb" data-drift="1" title="A type that moved a little more from copy to copy: no groups, but the copies in a line, from the least to the farthest shift">Sort by shift</button><span>Is a copy in the wrong group? Click its right letter first.</span>';
      return;
    }
    e.innerHTML = '<div class="fd-form"><label class="fd-place">Place <input id="fd_place" maxlength="120" placeholder="e.g. 1:12, or: line 1, column 5" value="' + esc(f.place) + '"></label>' +
      letters().filter(function (g) { return count(g) || f.r[g] || !f.own; }).map(function (g) {      // (a group whose copies are all marked needs no field)
        return '<div class="fd-g"><i class="fd-l g' + g + '" aria-pressed="true">' + g + '</i><input data-read="' + g + '" maxlength="300" aria-label="Reading of group ' + g + '" placeholder="Reading of group ' + g + '" value="' + esc(f.r[g] || '') + '"><button type="button" class="fd-l" data-none="' + g + '" title="Nothing is printed here in group ' + g + '" aria-label="Nothing is printed here in group ' + g + '">\u2297</button><span class="n">' + count(g) + '</span>' +
          (open ? '<button type="button" class="ct-tadvbtn" data-rest="' + g + '" title="Put every copy without a letter into group ' + g + '">' + (open === cs.length ? 'all ' : 'the other ') + open + '</button>' : '') +
          (count(g) ? '<button type="button" class="fd-old" data-old="' + g + '" aria-pressed="' + (f.old === g) + '" title="This is the earlier reading (for the order of the versions of the page)">earlier</button>' : '') + '</div>';
      }).join('') +
      ownRows(f, cs).map(function (l) {      // the copies with a mark: each with its own reading; those altered in the same way with the same reading share one field
        var m = marks(f)[l[0]], many = l.length > 1, n = many ? l.length + ' copies' : esc(name(l[0])), all = esc(l.map(name).join(', ')); return '<div class="fd-g fd-m m' + (altered(m.k) ? 'X' : m.k) + '"><b title="' + all + '">' + n + '</b><input data-own="' + l.join() + '" maxlength="300" aria-label="Reading of ' + all + '" placeholder="' + (m.k === 'R' ? '\u2295' : 'Reading of ' + (many ? 'these ' : '') + n) + '" value="' + esc(m.r || '') + '"><button type="button" class="fd-l" data-nown="' + l.join() + '" title="Nothing is printed here in ' + all + '" aria-label="Nothing is printed here in ' + all + '">\u2297</button><span class="fd-kind">' + KIND[m.k] + '</span>' +
          (many ? '<button type="button" class="ct-tadvbtn" id="fd_split" title="A field of its own for every copy, when they do not all read the same">one by one</button>' : '') +
          (m.k === 'U' ? '<button type="button" class="fd-old" data-old="#' + l[0] + '" aria-pressed="' + (f.old === '#' + l[0]) + '" title="This is the earlier reading (for the order of the versions of the page)">earlier</button>' : '') + '</div>';
      }).join('') +
      '<div class="fd-row">' + (st.n < LETTERS.length ? '<button type="button" class="ct-tadvbtn" id="fd_addg">Add group ' + LETTERS[st.n] + '</button>' : '') +
      same.slice(-1).map(function (x) { return '<button type="button" class="ct-tadvbtn" data-same="' + esc(x.id) + '" title="Take over which copies are in which group; the readings stay empty">Same groups as ' + esc(x.place.trim() || 'the other finding') + '</button>'; }).join('') +
      (st.sug && st.sug.groups && !lettered() ? '<button type="button" class="ct-tadvbtn" id="fd_again">Suggest groups</button>' : '') + (lettered() ? '' : '<button type="button" class="ct-tadvbtn" data-drift="1" title="A type that moved a little more from copy to copy: no groups, but the copies in a line, from the least to the farthest shift">Sort by shift</button>') +
      '</div>' +
      '<label class="fd-note">Note <input id="fd_note" maxlength="2000" placeholder="optional" value="' + esc(f.note) + '"></label></div>' +
      outPart();
    renderText();
  }
  function ownRows(f, cs) {                                                // the copies with a mark, in rows of the form
    var out = []; cs.forEach(function (c) {
      var m = marks(f)[c.id]; if (!m) return;
      var o = altered(m.k) && st.split !== f.id && out.filter(function (l) { var q = marks(f)[l[0]]; return q.k === m.k && q.r === m.r; })[0]; if (o) o.push(c.id); else out.push([c.id]);
    }); return out;
  }
  function own(l, r) { l.split(',').forEach(function (id) { marks(st.f)[id].r = r; }); }
  function outPart() { return '<div class="fd-out"><div class="fd-outh"><span>As text</span><button type="button" class="ct-tadvbtn" id="fd_copy">Copy</button><span class="fd-sp"></span>' + (st.isNew ? '' : '<button type="button" class="ct-tadvbtn fd-del" id="fd_del">Delete this finding</button>') + '</div><pre id="fd_pre"></pre></div>'; }
  function renderText() { var p = ui.box.querySelector('#fd_pre'); if (p) p.textContent = textOf(st.row, [st.f]); }
  // step: one undo step before the change. Typing in one field is one step.
  // Suggested groups are saved only when they are confirmed.
  function save(step) {
    if (st.f.old && !(st.f.old[0] === '#' ? (marks(st.f)[st.f.old.slice(1)] || {}).k === 'U' : Object.keys(st.f.g).some(function (k) { return st.f.g[k] === st.f.old; }))) delete st.f.old;
    if (st.pend) { st.touched = true; return; }
    var was = st.isNew; if (W().findPut(st.row, st.f, step)) st.isNew = false;
    if (was && !st.isNew) { renderHead(); var o = ui.box.querySelector('.fd-outh'); if (o && !o.querySelector('#fd_del')) o.appendChild(el('button', 'ct-tadvbtn fd-del', 'Delete this finding')).id = 'fd_del'; }
  }
  function assign(id, g) {
    var m = entries(st.f); if (m[id] === g) delete m[id]; else m[id] = g; if (isDrift(st.f) && !st.pend) { st.f.g = {}; st.f.r = {}; delete st.f.own; } else if (st.f.own) { delete st.f.own[id]; if (!Object.keys(st.f.own).length) delete st.f.own; }
    var t = tile(id), a = document.activeElement, row = st.mode === 'top', on = a && a.closest && a.closest('.fd-tile, .ot-row') ? a.dataset.g : null;
    st.typed = null; save(true); if (t) paint(t); layout(); renderEntry(); renderHints(); check();
    if (on) { var n = (row ? ui.box.querySelector('.ot-row[data-c="' + id + '"]') : t.el).querySelector('[data-g="' + on + '"]'); if (n) n.focus({ preventScroll: true }); }              // (the letters were drawn anew: the keyboard stays where it was)
  }
  function onClick(e) {
    var b = e.target.closest('button'); if (!b) return;
    if (st.del && b.id !== 'fd_del') { st.del = false; var d0 = ui.box.querySelector('#fd_del'); if (d0) d0.textContent = 'Delete this finding'; }
    var t = b.closest('.fd-tile, .ot-row');
    if (!b.dataset.menu && !('mark' in b.dataset)) closeMenu();
    if (b.dataset.menu) openMenu(b, +b.dataset.menu);
    else if ('mark' in b.dataset) mark(+ui.menu.dataset.c, b.dataset.mark);
    else if (t && b.dataset.g) assign(+t.dataset.c, b.dataset.g);
    else if (b.id === 'fd_ok') { confirmGroups(); ui.box.focus(); }
    else if (b.id === 'fd_split') { st.split = st.f.id; renderEntry(); var s0 = ui.box.querySelector('[data-own]'); if (s0) s0.focus(); }
    else if (b.id === 'fd_clear') { clearGroups(); ui.box.focus(); }
    else if (b.id === 'fd_again') { suggest(); ui.box.focus(); }
    else if (b.dataset.more) { if (b.dataset.more === '1') { st.n++; st.more.forEach(function (id) { st.f.g[id] = LETTERS[st.n - 1]; }); st.touched = true; } st.more = null; redraw(); }
    else if (b.dataset.move) assign(+b.dataset.move, b.dataset.to);
    else if (b.dataset.right) { st.f.ok = st.f.ok || {}; st.f.ok[b.dataset.right] = st.f.g[b.dataset.right]; save(true); renderHints(); }
    else if (b.dataset.view) { if (st.mode !== b.dataset.view) { st.mode = b.dataset.view; showMode(); } }
    else if (b.dataset.look) { st.look = b.dataset.look; renderTop(); }
    else if (b.dataset.all) { st.off = {}; if (b.dataset.all === '0') st.tiles.forEach(function (x) { st.off[x.id] = true; }); renderTop(); }
    else if (b.dataset.drift) drift();
    else if (b.id === 'fd_measure') drift();
    else if (b.id === 'fd_swap') { swap(); st.as = null; if (st.pend) st.touched = true; else save(true); redraw(); }
    else if (b.id === 'fd_nodrift') noDrift();
    else if (b.id === 'fd_back') leave(back);
    else if (st.mode === 'top' && (b.id === 'fd_less' || b.id === 'fd_more')) { st.top = Math.max(0, Math.min(OnTop.LEVELS.length - 1, st.top + (b.id === 'fd_less' ? -1 : 1))); renderHead(); drawTop(); }
    else if (b.id === 'fd_less' || b.id === 'fd_more') { st.level = st.view = Math.max(0, Math.min(LEVELS.length - 1, st.view + (b.id === 'fd_less' ? -1 : 1))); keep('bookcompare_find_level', st.level); renderHead(); st.tiles.forEach(drawPiece); }
    else if (b.dataset.go) leave(function () { go(+b.dataset.go); });
    else if (b.dataset.out) leave(function () { nextOut(+b.dataset.out); });
    else if (b.id === 'fd_no') nothing();
    else if (b.dataset.old) { if (st.f.old === b.dataset.old) delete st.f.old; else st.f.old = b.dataset.old; st.typed = null; save(true); renderEntry(); }
    else if (b.dataset.nown) { own(b.dataset.nown, '\u2297'); st.typed = null; save(true); renderEntry(); }
    else if (b.dataset.none) { st.f.r[b.dataset.none] = '\u2297'; st.typed = null; save(true); renderEntry(); }
    else if (b.dataset.rest) { pageCopies(st.row).forEach(function (c) { if (!st.f.g[c.id] && !marks(st.f)[c.id]) st.f.g[c.id] = b.dataset.rest; }); all(); }
    else if (b.dataset.same) { var o = W().findList(st.row).filter(function (x) { return x.id === b.dataset.same; })[0]; if (o) { Object.keys(o.g).forEach(function (k) { if (!marks(st.f)[k]) st.f.g[k] = o.g[k]; }); st.n = Math.max(st.n, groups(st.f)); all(); } }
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
    var i = e.target, k = i.id || i.dataset.read || i.dataset.own; if (i.tagName !== 'INPUT' || i.type === 'checkbox') return;
    if (i.dataset.own) own(i.dataset.own, i.value); else if (i.id === 'fd_place') st.f.place = i.value; else if (i.id === 'fd_note') st.f.note = i.value; else if (i.dataset.read) { if (i.value) st.f.r[i.dataset.read] = i.value; else delete st.f.r[i.dataset.read]; }
    save(st.typed !== k); st.typed = k; renderText();
  }
  function onKey(e) {
    if (!ui.box || e.ctrlKey || e.metaKey || e.altKey || document.getElementById('ws-scrim')) return;
    var inp = e.target.tagName === 'INPUT' && e.target.type !== 'checkbox'; if (e.target.tagName === 'SELECT' && e.key !== 'Escape') return;
    if (ui.menu) { if (e.key === 'Escape' || e.key === 'Tab') { var b0 = dots(ui.menu.dataset.c); closeMenu(); if (b0) b0.focus({ preventScroll: true }); e.preventDefault(); e.stopPropagation(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { var l0 = [].slice.call(ui.menu.querySelectorAll('button, input')), i0 = l0.indexOf(document.activeElement); l0[(i0 + (e.key === 'ArrowDown' ? 1 : l0.length - 1)) % l0.length].focus(); e.preventDefault(); } return; }
    if (e.key === 'Escape') { if (inp) ui.box.focus(); else leave(back); e.preventDefault(); e.stopPropagation(); return; }
    if (inp) { if (e.key === 'Enter') { var l = [].slice.call(ui.box.querySelectorAll('.fd-form input')), n = l[l.indexOf(e.target) + 1]; if (n) n.focus(); else ui.box.focus(); } return; }
    if (st.out && (e.key === 'n' || e.key === 'N')) { var d = e.shiftKey ? -1 : 1; leave(function () { nextOut(d); }); e.preventDefault(); return; }
    if (st.pend && e.key === 'Enter' && e.target.tagName !== 'BUTTON') { confirmGroups(); e.preventDefault(); return; }
    if (st.out && st.isNew && (e.key === 'x' || e.key === 'X')) { nothing(); e.preventDefault(); return; }
    if (e.key === 's' || e.key === 'S') { st.mode = st.mode === 'top' ? 'side' : 'top'; showMode(); e.preventDefault(); return; }
    // the letter of a group (or of a stage) with the pointer on a copy: the quick way
    var t = e.target.closest('.fd-tile, .ot-row'), id = st.hover != null ? st.hover : t ? +t.dataset.c : null, g = e.key.length === 1 ? e.key.toUpperCase() : '';
    if (id != null && g && (g === '?' || (isDrift(st.f) ? 'EML'.split('') : letters()).indexOf(g) >= 0)) { assign(id, g); e.preventDefault(); }
  }

  /* ---------------------------------------------------------------- the pieces in the Compare tab */
  function build() {
    if (window.Versions) Versions.init({ W: W, rc: H.rc, name: name, order: order, copies: function (r) { return pageCopies(r).map(function (c) { return c.id; }); }, text: function (r) { return textOf(r, order(r), true); }, marks: function (f, ids) { return markLines(f, ids).map(function (x) { x.kind = KIND[x.k]; return x; }); }, copyText: copyText, say: H.say, back: function () { renderList(); drawMarks(); },
      open: function (r, id) { var f = W().findList(r).filter(function (x) { return x.id === id; })[0]; if (f) { open(r, f, false); st.from = r; ui.box.querySelector('#fd_back').innerHTML = '&#8249; Back to the versions'; } } });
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
      else if (b.dataset.vers) { closeBox(); Versions.open(+b.dataset.vers); }
      else if (b.dataset.id) { var r = +b.dataset.r, f = W().findList(r).filter(function (x) { return x.id === b.dataset.id; })[0]; if (f) open(r, f, false); }
    });
  }
  window.Findings = {
    init: function (parts) { H = parts; ui.body = parts.body; ui.val = parts.val; build(); if (window.Differences) Differences.init({ W: parts.W, shown: parts.shown, stale: parts.stale, tiles: parts.tiles, movement: parts.movement, helper: parts.helper, info: parts.info, changed: renderList, open: markAt }); },
    refresh: function () { renderList(); drawMarks(); if (window.Differences) Differences.refresh(); },
    setActive: function (on) { on = !!on; if (st.active === on) { if (on) renderList(); return; }
      if (window.Differences) setTimeout(function () { Differences.setActive(st.active); }, 0); st.active = on; if (!on) { closeBox(); if (window.Versions) Versions.close(); arm(false); } renderList(); drawMarks(); },
    isOpen: function () { return isOpen() || !!(window.Versions && Versions.isOpen()); },
    // keys of the Compare tab: M = the place under the pointer, Esc = no place after all. Returns true if the key was used.
    key: function (e) {
      if (!st.active) return false;
      if (e.key === 'Escape' && st.arm) { arm(false); return true; }
      if ((e.key === 'm' || e.key === 'M') && !H.stale()) { if (!(st.mouse && markAt(at(st.mouse)))) arm(!st.arm); return true; }
      return false;
    },
    state: function () { return { mode: st.mode, f: st.f, pend: st.pend, S: st.S && { ids: st.S.ids, frame: st.S.frame, line: st.S.line, err: st.S.err, place: st.S.place, w: st.S.w, h: st.S.h, letters: st.S.letters }, T: ui.T, wait: !!st.wait }; },      // (tests)
    text: allText                // (tests)
  };
})();
