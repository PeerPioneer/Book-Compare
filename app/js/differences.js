/* Book Compare - "Mark differences": outlines around the places where the two copies on screen differ (owner, 28 Dec 2026, in place of "Mark what
   moved on its own", which showed where the alignment had moved something, not where the copies differ).

   All copies of the page that are aligned onto the reference copy are looked at together (research/js/differences.js, in the helper of the Compare
   tab): a place counts when the copies split there into two groups that agree within themselves, so ink, stains and wormholes of a single copy
   fall away. A reading that exists in ONE copy only can not be told from damage and is not outlined. With fewer than four aligned copies only the largest patches of ink without a partner are outlined, and the menu says so.
   - Solid outlines are clear differences (a word or a note is missing or stands elsewhere), dashed ones possible: single letters, but also ink
   - Real differences of a page tend to split the copies in the same way (Melopoiae p. 2: three shifted lines, Couradus, Tc and a broken "22"), ink does
     not. So outlines whose copies stand like those of a difference the user has confirmed on this page come first and are solid too (owner, 29 Dec
     2026) - solid once the closer look finds the same groups there. Only confirmed ones count: two heavily inked copies stand together in hundreds of places
   - A closer look at every outline follows, in the background (owner, 29 Dec 2026): where the place itself shows no groups, the outline is doubtful, drawn
     thin and put at the end of the list. It is never left out: a type that moves a little more in every copy (Melopoiae p. 2, the 1 in 10) shows no
     groups either
   - The first 20 outlines are shown, on request all of them; N and Shift+N (‹ › at the top of the picture) go through them, strongest first
   - a click on an outline shows the place in every copy (js/findings.js); an outline goes away once something is recorded there, a finding or
     "No difference here"
   - what was worked out for a page is kept in memory until the program closes; nothing about it is saved
   - inkOf gives js/findings.js the ink of all copies of a page, for the suggested groups
   js/findings.js starts this file (its switch stands in the Findings menu) and tells it when the picture changes. */
(function () {
  'use strict';
  var H = null, KEY = 'bookcompare_differences', FIRST = 20, WAIT = 1200, KEEP = 8;
  var st = { on: true, token: 0, timer: 0, key: '', raw: [], list: [], cur: null, idx: -1, known: [], likes: '', all: false, say: '', busy: '', short: 0, active: false };
  var pages = new Map(), ui = {};
  try { st.on = localStorage.getItem(KEY) !== '0'; } catch (e) { /* private mode */ }
  function W() { return H.W(); }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  /* ---------------------------------------------------------------- working it out */
  // which picture is on screen: page, the two copies, the copies that have the page and how they are aligned
  function now() {
    var sh = H.shown(); if (!sh || !H.tiles()) return null;
    var row = sh.row, ids = W().copyList().map(function (c) { return c.id; }).filter(function (id) { return W().cellKey(id, row); });
    var base = W().refFor(row); if (base == null) base = sh.pair[0];
    var page = [row, base, JSON.stringify(W().boxSetting(row, base)), ids.map(function (id) { return id + ':' + W().cellKey(id, row) + ':' + JSON.stringify(W().tileSetting(row, id)); }).join('|')].join('#');
    return { row: row, a: sh.pair[0], b: sh.pair[1], base: base, ids: ids, page: page, key: page + '#' + sh.pair.join() };
  }
  function set(say, busy) { st.say = say || ''; st.busy = busy || ''; render(); }
  function refresh() {
    var n = st.active && st.on ? now() : null, k = n ? n.key : '';
    if (k !== st.key) { st.key = k; st.token++; st.raw = []; st.list = []; st.cur = null; st.idx = -1; st.likes = ''; st.seen = false; st.short = 0; clearTimeout(st.timer); set(''); if (n) st.timer = setTimeout(function () { run(n, ++st.token, false); }, pages.has(n.page) ? 0 : WAIT); }
    render();
  }
  // the ink of one copy laid on the reference page (bin: how it lies there), kept for the last few pages: about 0.7 MB a copy
  var inks = new Map(), INKS = 72;
  async function ink(n, base, id, file, move) {                              // file(id): the scan, move(id): how it lies on the reference page; asked only when it is not kept
    var k = [n.row, base, W().cellKey(base, n.row), JSON.stringify(W().boxSetting(n.row, base)), id, W().cellKey(id, n.row), JSON.stringify(W().tileSetting(n.row, id))].join('#'), r = inks.get(k);
    if (r) inks.delete(k); else { var f = await file(id), b = id === base ? null : await move(id); r = await H.helper(function (e) { return e.ink(f, b); }); }
    inks.set(k, r); while (inks.size > INKS) inks.delete(inks.keys().next().value);
    return r;
  }
  function pair(n, base, id, files) { return { files: [files(base), files(id)], ids: [base, id], keys: [W().cellKey(base, n.row), W().cellKey(id, n.row)], row: n.row, tiles: W().tileSetting(n.row, id), quad: W().boxSetting(n.row, base) }; }
  async function run(n, my, alignRest) {
    var live = function () { return my === st.token && st.on && st.active; }, read = {}, files = {};
    var load = function (id) { return read[id] || (read[id] = W().scanFile(id, n.row).then(function (f) { files[id] = f; return f; })); };
    var get = function (id) { return files[id]; };
    try {
      var P = pages.get(n.page);
      if (!P || alignRest) {
        // the copies whose alignment onto the reference copy is known (on request the others are aligned first)
        var bins = {}, known = [n.base], rest = n.ids.filter(function (id) { return id !== n.base; });
        for (var i = 0; i < rest.length && live(); i++) {
          if (alignRest) set('Aligning the copies of this page: ' + (i + 1) + ' of ' + rest.length + ' …', (i + 1) + ' of ' + rest.length);
          try { await load(n.base); await load(rest[i]); bins[rest[i]] = await H.movement(pair(n, n.base, rest[i], get), alignRest ? live : null); if (bins[rest[i]]) known.push(rest[i]); } catch (e) { /* a page that can not be aligned or opened stays out */ }
        }
        if (!live()) return;
        P = { known: known, bins: bins, places: null };
        if (known.length >= 4) {
          known = P.known = known.slice(0, 24); var C = [], box = null, size = null;
          for (var k = 0; k < known.length && live(); k++) {
            set('Looking for differences: copy ' + (k + 1) + ' of ' + known.length + ' …', 'Looking for differences … ' + (k + 1) + ' of ' + known.length);
            var r = await ink(n, n.base, known[k], load, function (id) { return bins[id]; }); if (!live()) return;
            C.push({ bits: r.bits, shift: r.shift || null }); if (!k) size = [r.W, r.H]; if (r.box) box = r.box; delete files[known[k]]; delete read[known[k]];
          }
          if (!live()) return;
          P.W = size[0]; P.H = size[1];
          P.places = (await H.helper(function (e) { return e.differences(C, P.W, P.H, box); })).places;
        }
        pages.set(n.page, P); while (pages.size > KEEP) pages.delete(pages.keys().next().value);
        if (!live()) return;
      }
      var a = P.known.indexOf(n.a), b = P.known.indexOf(n.b), l;
      if (P.places && a >= 0 && b >= 0) {
        l = (await H.helper(function (e) { return e.outlines({ places: P.places, a: a, b: b, W: P.W, H: P.H, bin: P.bins[n.a] || null }); })).list;
        l = withShifts(l); st.known = P.known; st.by = P.known.length; st.short = n.ids.length - P.known.length;
      } else {                                                               // two copies alone
        set('Looking for differences …', 'Looking for differences …');
        await load(n.a); await load(n.b); var m = await H.movement(pair(n, n.a, n.b, get), null); if (!m || !live()) { if (live()) set(''); return; }
        var p = await H.helper(function (e) { return e.ink(get(n.a), null); }), q = await H.helper(function (e) { return e.ink(get(n.b), m); }); if (!live()) return;
        l = (await H.helper(function (e) { return e.outlines({ pair: [p.bits, q.bits], W: p.W, H: p.H, box: q.box }); })).list;
        st.known = []; st.by = 2; st.short = Math.max(0, n.ids.length - P.known.length);
      }
      if (!live()) return;
      st.raw = l; st.cur = null; st.likes = '?'; st.seen = false; set('');
    } catch (e) { if (live()) set('The differences could not be worked out (' + ((e && e.message) || e) + ').'); }
  }

  // A letter that sat loose in the forme drifts from copy to copy (Melopoiae p. 2, the D of "AD": 0 to 4.5 px in 13 copies): that is not a matter of two
  // groups. So what the alignment of the two copies on screen had to pull by BIG px or more is added as a possible difference.
  var BIG = 4.5;
  function withShifts(l) {
    var t = H.info(), m = t && t.marks && t.Wr ? t.marks : [];
    m.forEach(function (k) {
      var b = [k[0] / t.Wr, k[1] / t.Hr, k[2] / t.Wr, k[3] / t.Hr], x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2;
      if (k[4] < BIG || l.some(function (o) { return o[0] <= x && x <= o[2] && o[1] <= y && y <= o[3]; })) return;
      l.push(b.concat([0, 5 * k[4] * Math.log(1 + (k[2] - k[0]) * (k[3] - k[1]) / 4), null, k.slice(0, 4)]));             // (on the scale of research/js/differences.js)
    });
    return l.sort(function (p, q) { return q[5] - p[5]; });
  }

  /* ---------------------------------------------------------------- the order: like a confirmed difference first, then by strength */
  // does the outline split the copies exactly as the finding does? (copies that are undecided in either are left out; two groups of the user may stand
  // on one side: the outline knows two sides only)
  function sameSplit(b, f) {
    if (!b[6]) return false;
    var side = [{}, {}], n = [0, 0];
    for (var i = 0; i < st.known.length; i++) {
      var g = f.g[st.known[i]], s; if (!g || g === '?' || b[6][1] >>> i & 1) continue;
      s = b[6][0] >>> i & 1; side[s][g] = true; n[s]++;
    }
    return n[0] >= 2 && n[1] >= 2 && n[0] + n[1] >= Math.max(4, 0.7 * st.known.length) && !Object.keys(side[0]).some(function (g) { return side[1][g]; });
  }
  function rank() {
    var n = st.raw.length ? now() : null, fs = n ? W().findList(n.row).filter(function (f) { return Object.keys(f.g).length; }) : [], k = JSON.stringify(fs.map(function (f) { return [f.id, f.place, f.g]; }));
    if (k === st.likes && st.list.length === st.raw.length) return;
    st.likes = k;
    st.raw.forEach(function (b) {
      var f = fs.filter(function (f) { return sameSplit(b, f); })[0]; b.like = f ? f.place.trim() || 'another difference' : null;
      b.sure = b.like != null && !!b.seen && fs.some(function (f) { return sameSplit([0, 0, 0, 0, 0, 0, b.seen], f); });
    });
    var of = function (k) { return st.raw.filter(function (b) { return tier(b) === k; }); }; st.list = of(0).concat(of(1), of(2), of(3)); st.idx = st.cur ? st.list.indexOf(st.cur) : -1;
  }
  // 0: solid. 1: the closer look found groups there. 2: it found none, but the outline stands like a confirmed difference, or a type moved there
  // (withShifts). 3: doubtful. Before all were looked at only what stands like a confirmed difference comes first, so that the order does not jump about
  function tier(b) { return b[4] || b.sure ? 0 : !st.seen ? (b.like != null ? 1 : 2) : b.seen ? 1 : b.like != null || !b[6] ? 2 : 3; }

  // The closer look (sortPlace, the one that suggests the groups) at every outline, strongest first (owner, 29 Dec 2026: "I am not quite certain about
  // the "false alarms""): does the place itself show two groups? b.seen: [key, open] as in b[6], or null. What was found is kept with the page.
  function unseen(b) { return !b[4] && b.seen === undefined && !!b[6] && !!b[7]; }
  async function look() {
    if (st.looking) return; st.looking = true;
    try {
      for (;;) {
        var n = st.on && st.active && !st.busy && st.list.length ? now() : null, P = n && pages.get(n.page); if (!P || P.known.length < 4) break;
        var b = st.list.filter(unseen)[0];
        if (!b) { if (!st.seen) { st.seen = true; st.likes = '?'; render(); } break; }
        P.seen = P.seen || {}; var k = b[7].map(Math.round), id = k.join();
        if (!(id in P.seen)) {
          var I = await window.Differences.inkOf(n.row, n.base, P.known, function (id) { return W().scanFile(id, n.row); }, function (id) { return P.bins[id]; }); if (!I) break;
          var r = await H.helper(function (e) { return e.sort(I.list, I.W, I.H, k, null, true); }), key = 0, open = 0;
          if (r.groups) r.groups.forEach(function (g, i) { if (g < 0) open |= 1 << i; else if (g) key |= 1 << i; });
          P.seen[id] = r.groups ? [key, open] : null;
        }
        b.seen = P.seen[id];
        if (st.list.indexOf(b) >= 0) { if (b.like != null) { st.likes = '?'; render(); } else { var say = document.getElementById('df_say'); if (say) say.textContent = words(); } }      // (only the words: the buttons beside them must stay, or a click on one would get lost)
      }
    } catch (e) { /* the order stays as it is */ } finally { st.looking = false; }
  }

  /* ---------------------------------------------------------------- what is shown */
  // the outlines still to be looked at: those without anything recorded inside; each keeps its place in the order
  function open() {
    rank(); var n = st.list.length ? now() : null; if (!n) return [];
    var done = W().findList(n.row, true).map(function (f) { var a = f.at[n.a]; return a && a[2] === W().cellKey(n.a, n.row) ? a : null; }).filter(Boolean), px = 0.004;
    return st.list.slice(0, st.all ? st.list.length : FIRST).map(function (b, i) { return { b: b, i: i }; }).filter(function (o) {
      return !done.some(function (a) { return a[0] >= o.b[0] - px && a[0] <= o.b[2] + px && a[1] >= o.b[1] - px && a[1] <= o.b[3] + px; });
    });
  }
  function layer() {
    if (ui.lay) return ui.lay;
    var c = document.querySelector('#pane_main .pane__content'); if (!c) return null;
    ui.lay = el('div', 'ct-mv ct-mk'); ui.lay.hidden = true;
    c.insertBefore(ui.lay, c.querySelector('.ct-ann'));                      // (under the annotations and the rings of the findings, which stay within reach)
    var down = null, wait = 0;                                               // (a double-click zooms in on the place, on an outline as well: a single click waits a moment for the second one)
    ui.lay.addEventListener('pointerdown', function (e) { down = [e.clientX, e.clientY]; });
    ui.lay.addEventListener('click', function (e) {
      clearTimeout(wait); if (e.detail > 1) return;
      var g = e.target.closest && e.target.closest('g[data-i]'); if (!g || (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4)) return;      // (the picture was moved, not clicked)
      var b = st.list[+g.dataset.i]; wait = setTimeout(function () { var i = st.list.indexOf(b); if (i >= 0 && st.active && st.on) show(i); }, 320);
    });
    var pane = document.getElementById('pane_main');
    ui.nav = el('div', 'ct-mknav'); ui.nav.id = 'ct_mknav'; ui.nav.hidden = true; ui.nav.setAttribute('role', 'group'); ui.nav.setAttribute('aria-label', 'Differences');
    ui.nav.innerHTML = '<button type="button" class="ct-mkb" id="ct_mkprev" title="Previous outline (Shift+N)" aria-label="Previous outline">&#8249;</button><span class="ct-mkpos" id="ct_mkpos" aria-live="polite"></span>' +
      '<button type="button" class="ct-mkb" id="ct_mknext" title="Next outline (N): zooms in on it" aria-label="Next outline">&#8250;</button>';
    pane.appendChild(ui.nav);
    ui.nav.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) step(b.id === 'ct_mknext' ? 1 : -1); });
    return ui.lay;
  }
  function render() {
    var lay = layer(); if (!lay) return;
    var o = st.active && st.on && !H.stale() ? open() : [], svg = '';
    lay.hidden = !o.length;
    o.forEach(function (x) {
      var b = x.b, p = 0.0025, at = 'x="' + (b[0] - p) * 1000 + '" y="' + (b[1] - p) * 1000 + '" width="' + (b[2] - b[0] + 2 * p) * 1000 + '" height="' + (b[3] - b[1] + 2 * p) * 1000 + '" vector-effect="non-scaling-stroke"';
      svg += '<g data-i="' + x.i + '" class="' + (b[4] || b.sure ? 'clear' : tier(b) === 3 ? 'faint' : '') + (x.i === st.idx ? ' cur' : '') + '"><rect ' + at + ' fill="transparent" stroke="#fff" stroke-width="3" opacity=".45"/><rect class="ln" ' + at + ' fill="none" stroke="#0a8a3a" stroke-width="2" stroke-dasharray="7 4"><title>' + (b[4] ? 'Clear difference' : b.sure ? 'Likely difference: the copies stand as at ' + esc(b.like) : tier(b) === 3 ? 'Doubtful: the copies do not fall into groups here' : !b[6] && st.by > 2 ? 'Perhaps a type that moved' : 'Possible difference') + ', outline ' + (x.i + 1) + ': click to see this place in every copy</title></rect></g>';
    });
    lay.innerHTML = '<svg viewBox="0 0 1000 1000" preserveAspectRatio="none" class="ct-mvarrows">' + svg + '</svg>';
    ui.nav.hidden = !(st.active && st.on && (o.length || st.busy)); ui.nav.classList.toggle('busy', !!st.busy);
    document.getElementById('ct_mkpos').textContent = st.busy || (o.some(function (x) { return x.i === st.idx; }) ? 'Outline ' + (st.idx + 1) + ' of ' + shownCount() : o.length + (o.length === 1 ? ' outline' : ' outlines'));
    H.changed(); look();
  }
  function shownCount() { return st.all ? st.list.length : Math.min(FIRST, st.list.length); }
  function next(dir) {
    var o = open(); if (!o.length) return null;
    var after = dir > 0 ? o.filter(function (x) { return x.i > st.idx; }) : o.filter(function (x) { return x.i < st.idx; });
    return after.length ? after[dir > 0 ? 0 : after.length - 1] : o[dir > 0 ? 0 : o.length - 1];
  }
  function step(dir) {
    var x = st.on && st.active && !st.busy ? next(dir) : null; if (!x) return false;
    st.idx = x.i; st.cur = x.b; var b = x.b, p = 0.012;
    if (window.BCMain) BCMain.showPart(Math.max(0, b[0] - p), Math.max(0, b[1] - p), Math.min(1, b[2] + p), Math.min(1, b[3] + p));
    render(); return true;
  }
  function show(i) { var b = st.list[i]; if (!b) return; st.idx = i; st.cur = b; render(); H.open([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], { i: i + 1, n: shownCount(), size: b[7] ? [b[7][2] - b[7][0], b[7][3] - b[7][1]] : null }); }

  /* ---------------------------------------------------------------- the switch and its line in the Findings menu */
  function words() {
    var t = st.say, n = st.list.length;
    var num = function (k, one, more) { return k + ' ' + (k === 1 ? one : more || one + 's'); }, of = function (f) { return st.list.filter(f).length; };
    if (st.on && !t && n) {
      if (st.by > 2) {
        var c = of(function (b) { return b[4]; }), k = of(function (b) { return !b[4] && b.sure; }), p = of(function (b) { return tier(b) === 1 || tier(b) === 2; }), q = of(function (b) { return tier(b) === 3; });
        t = (c ? num(c, 'clear difference') : 'No clear difference') + (k ? ', and ' + k + ' where the copies stand as at a difference you confirmed' : '') + (c || k ? ' (solid outlines)' : '') + '. ' +
          (st.seen ? (p ? num(p, 'possible one') + ' (dashed). ' : '') + (q ? num(q, 'doubtful one') + ', at the end of the list (thin): the copies do not fall into groups there. ' : '') : 'Dashed ones are possible; taking a closer look at them: ' + (n - of(unseen)) + ' of ' + n + ' \u2026 ');
      }
      t += (n > FIRST ? (st.all ? 'All ' + n + ' outlines are shown' : 'The first ' + FIRST + ' of ' + n + ' outlines are shown') : num(n, 'outline')) + (st.by > 2 ? ', from ' + st.by + ' copies looked at together.' : '.');
    }
    else if (st.on && !t && st.key && st.by && !st.busy) t = 'No differences found' + (st.by > 2 ? ', ' + st.by + ' copies looked at together.' : '.');
    if (st.on && !st.busy && st.key && st.by === 2 && !st.say) t += ' Only large differences: fewer than four copies of this page are aligned, and small ones cannot be told from ink and stains.';
    return t;
  }
  function menu() {
    var t = words(), n = st.list.length, btn = '';
    if (st.on && !st.busy && n > FIRST) btn += '<button type="button" class="ct-tadvbtn" id="df_all">' + (st.all ? 'Show only the first ' + FIRST : 'Show all ' + n) + '</button>';
    if (st.on && !st.busy && st.short > 0 && st.key) btn += '<button type="button" class="ct-tadvbtn" id="df_rest" title="Takes a few seconds for each copy; the alignments are kept">Align the other ' + st.short + (st.short === 1 ? ' copy' : ' copies') + ' of this page</button>';
    return '<div class="ct-check df-row"><label title="Outlines around the places where the two copies differ, the strongest first. All aligned copies of the page are looked at together, so that ink, stains and wormholes of a single copy are left out."><input type="checkbox" class="ct-eye" id="ct_mk"' + (st.on ? ' checked' : '') + '> Mark differences</label></div>' +
      (t ? '<p class="fd-tip df-say" id="df_say">' + esc(t) + '</p>' : '') + (btn ? '<div class="df-btns">' + btn + '</div>' : '');
  }
  function click(e) {
    if (e.target.id === 'ct_mk') { st.on = e.target.checked; try { localStorage.setItem(KEY, st.on ? '1' : '0'); } catch (x) { /* private mode */ } st.key = ''; refresh(); return true; }
    if (e.target.id === 'df_all') { st.all = !st.all; st.idx = -1; st.cur = null; render(); return true; }
    if (e.target.id === 'df_rest') { var n = now(); if (n) run(n, ++st.token, true); return true; }
    return false;
  }

  window.Differences = {
    init: function (parts) { H = parts; },
    setActive: function (on) { st.active = !!on; if (!on) { st.token++; st.key = ''; clearTimeout(st.timer); } refresh(); },
    refresh: refresh, render: render, step: step, menu: menu, click: click,
    // from the screen "one place, every copy": the next outline that is still open, without going back to the page
    showNext: function (dir) { var x = next(dir); if (x) show(x.i); return !!x; },
    // the ink of the given copies on the reference page: { W, H, list } (files(id): the scan; move(id): how it lies on the page). For the suggested groups
    inkOf: async function (row, base, ids, files, move) {
      var n = { row: row }, l = [], first = await ink(n, base, base, files, move);
      for (var i = 0; i < ids.length; i++) { var r = ids[i] === base ? first : await ink(n, base, ids[i], files, move); if (r.W !== first.W || r.H !== first.H) return null; l.push({ bits: r.bits, weight: r.weight }); }
      return { W: first.W, H: first.H, list: l };
    },
    forget: function () { pages.clear(); inks.clear(); st.key = ''; st.token++; },
    state: function () { return { on: st.on, busy: st.busy, say: st.say, total: st.list.length, by: st.by, open: open().map(function (x) { return x.b; }), order: open().map(function (x) { return x.i; }), like: st.list.filter(function (b) { return b.like != null; }).length, sure: st.list.filter(function (b) { return b.sure; }).length, seen: !!st.seen, tiers: st.list.map(tier), looking: !!st.looking, idx: st.idx, short: st.short }; }     // (tests)
  };
})();
