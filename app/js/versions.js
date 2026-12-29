/* Book Compare - the versions of a whole page, from the differences recorded on it (owner, 29 Dec 2026: "What I think we also need is a way to group copies for
   the entire page ... When there are three groups this most often means that the form was corrected twice at different parts of the forme"; the system is that
   of his dissertation, Schiefelbein 2022, pp. 190-193).

   What counts: the differences with groups. Left out: types that drift (they only put the copies WITHIN a version in line) and corrections made after printing
   (a note on the copies that have them), both decided by the owner on 29 Dec 2026.
   - copies that agree at all differences are one version of the page. A copy that could not be told somewhere joins the only version it agrees with
   - versions in line: every correction of the forme changes the page once, so at every difference the reading should change only once along the line. The order (or
     orders) with the fewest exceptions is taken. Which end is the earlier one can not be seen from that: the user says at a difference which reading is earlier
   - numbers: 1 = the earliest version known. Without anything said about earlier: no numbers. Two versions whose order stays open have the same number
   - names: A has the reference copy. Two versions that hardly differ (in one place; in two, if all others are at least three times as far), share a letter: A1, A2
   The program only suggests; what the user confirms is saved (workspace.js, versPut). */
(function () {
  'use strict';
  var SUB = '\u2080\u2081\u2082\u2083\u2084\u2085\u2086\u2087\u2088\u2089', MAX = 7;
  function sub(n) { return String(n).split('').map(function (c) { return SUB[+c]; }).join(''); }
  function used(f, ids) { if (f.kind || f.no || f.post) return false; var s = {}; ids.forEach(function (id) { var g = f.g[id]; if (g && g !== '?') s[g] = 1; }); return Object.keys(s).length > 1; }

  // finds: the findings of the page; ids: the copies that have it; ref: the reference copy. Returns { list: the differences that count, states: [{ ids, sig, name, n }] in line,
  // open: copies that fit more than one version, known: is anything said about earlier, back: differences whose reading comes back, against: differences where the reading called earlier is not first }
  function suggest(finds, ids, ref) {
    var list = finds.filter(function (f) { return used(f, ids); }), out = { list: list, states: [], open: [], known: false, back: [], against: [] }; if (!list.length) return out;
    var sig = {}, full = function (s) { return s.filter(Boolean).length; }; ids.forEach(function (id) { sig[id] = list.map(function (f) { var g = f.g[id]; return g && g !== '?' ? g : null; }); });
    var st = []; ids.slice().sort(function (a, b) { return full(sig[b]) - full(sig[a]); }).forEach(function (id) {
      var s = sig[id]; if (!full(s)) { out.open.push(id); return; }
      var fit = st.filter(function (t) { return t.sig.every(function (g, i) { return !g || !s[i] || g === s[i]; }) && t.sig.some(function (g, i) { return g && g === s[i]; }); });
      if (full(s) === list.length) fit = fit.filter(function (t) { return full(t.sig) === list.length; });
      if (fit.length === 1) fit[0].ids.push(id); else if (fit.length) out.open.push(id); else st.push({ ids: [id], sig: s.slice() });
    });
    st.forEach(function (t) { t.ids.sort(function (a, b) { return ids.indexOf(a) - ids.indexOf(b); }); }); out.open.sort(function (a, b) { return ids.indexOf(a) - ids.indexOf(b); });
    var n = st.length, far = function (a, b) { return a.sig.filter(function (g, i) { return g && b.sig[i] && g !== b.sig[i]; }).length; };
    // the orders with the fewest exceptions
    var back = function (o, i) { var r = 0, seen = {}, last = null; o.forEach(function (k) { var g = st[k].sig[i]; if (!g || g === last) return; if (seen[g]) r++; seen[g] = 1; last = g; }); return r; };
    var wrong = function (o, i) { var a = list[i].old; if (!a || !st.some(function (t) { return t.sig[i] === a; })) return 0; for (var k = 0; k < o.length; k++) { var g = st[o[k]].sig[i]; if (g) return g === a ? 0 : 1; } return 0; };
    var cost = function (o) { return list.reduce(function (s, f, i) { return s + back(o, i) + wrong(o, i); }, 0); };
    out.known = list.some(function (f, i) { return f.old && st.some(function (t) { return t.sig[i] === f.old; }); });
    var best = Infinity, orders = [], go = function (o, rest) { if (!rest.length) { var c = cost(o); if (c < best) { best = c; orders = []; } if (c === best) orders.push(o); return; } rest.forEach(function (k, i) { go(o.concat(k), rest.slice(0, i).concat(rest.slice(i + 1))); }); };
    var all = st.map(function (_, i) { return i; }); if (n <= MAX) go([], all); else orders = [all.slice().sort(function (a, b) { return far(st[0], st[a]) - far(st[0], st[b]); })];
    // (nothing said about earlier: every order can also be read from the other end; the one with the reference copy's version last is shown, as the later versions are usually the corrected ones)
    var home = st.map(function (t, i) { return t.ids.indexOf(ref) >= 0 ? i : -1; }).filter(function (i) { return i >= 0; })[0], o0 = orders.slice().sort(function (a, b) { return home == null || out.known ? 0 : b.indexOf(home) - a.indexOf(home); })[0];
    out.many = n > MAX; out.states = o0.map(function (k) { return st[k]; });
    if (out.known && !out.many) st.forEach(function (t, i) { t.n = 1 + Math.min.apply(0, orders.map(function (o) { return o.indexOf(i); })); });
    out.loose = !out.many && orders.length > (out.known ? 1 : 2) && n > 2;
    list.forEach(function (f, i) { if (back(o0, i)) out.back.push(f); if (wrong(o0, i)) out.against.push(f); });
    // names
    var twin = function (a) { return n < 3 ? null : st.filter(function (b) { var d = b === a ? 9 : far(a, b); return d <= 2 && d > 0 && st.every(function (c) { return c === a || c === b || Math.min(far(a, c), far(b, c)) >= (d === 1 ? 2 : 6); }); })[0] || null; }, letter = 0;
    var line = out.states.slice(); if (home != null) { line.splice(line.indexOf(st[home]), 1); line.unshift(st[home]); }
    line.forEach(function (t) { if (t.name) return; var L = letter < 26 ? String.fromCharCode(65 + letter++) : '?', u = twin(t); if (u && !u.name) { t.name = L + SUB[1]; u.name = L + SUB[2]; } else t.name = L; });
    return out;
  }
  // the copies of a version, from the least to the farthest shift of the types that drift on this page (the average over them); null: nothing was measured
  function drift(finds, id) {
    var s = 0, n = 0; finds.forEach(function (f) { if (f.kind !== 'drift' || f.d[id] == null) return; var m = Math.max.apply(0, Object.keys(f.d).map(function (k) { return f.d[k]; })); if (m > 0) { s += f.d[id] / m; n++; } });
    return n ? s / n : null;
  }
  // do the saved versions still say what the findings say? (the same copies together)
  function same(states, saved) {
    var key = function (l) { return l.map(function (t) { return t.ids.slice().sort(function (a, b) { return a - b; }).join(); }).sort().join('|'); }; return key(states) === key(saved);
  }
  // ids of the copies of a version in the order of their drift; those without a measurement last, as they come
  function inLine(finds, ids) { var d = {}; ids.forEach(function (id) { d[id] = drift(finds, id); }); return ids.map(function (id, i) { return [id, i]; }).sort(function (a, b) { var p = d[a[0]], q = d[b[0]]; return (p == null ? 9 : p) - (q == null ? 9 : q) || a[1] - b[1]; }).map(function (x) { return { id: x[0], d: d[x[0]] }; }); }
  // what is saved for the page if it still fits the findings, with the readings of the findings; otherwise null
  function saved(W, row, sug) {
    var l = W.versGet(row); if (!l || !sug.states.length || !same(sug.states, l)) return null; var key = function (t) { return t.ids.slice().sort(function (a, b) { return a - b; }).join(); };
    return l.map(function (v) { var t = sug.states.filter(function (x) { return key(x) === key(v); })[0]; return { ids: t.ids, sig: t.sig, name: v.name, n: v.n }; });
  }

  /* ---------------------------------------------------------------- the screen: a column for every version, a line for every difference */
  var H = null, box = null, st = null;
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function names(l) { return l.map(H.name).join(', '); }
  function read(f, g) { return (f.r[g] || '').trim(); }
  function work() {
    var W = H.W(); st.finds = H.order(st.row); st.ids = H.copies(st.row); st.sug = suggest(st.finds, st.ids, W.refFor(st.row)); var s = saved(W, st.row, st.sug);
    if (st.touched && same(st.sug.states, st.cur)) { st.cur.forEach(function (v) { st.sug.states.forEach(function (t) { if (same([t], [v])) v.sig = t.sig; }); }); return; }
    st.touched = false; st.pend = !s; st.stale = !s && !!W.versGet(st.row); st.cur = s || st.sug.states.map(function (t) { return { ids: t.ids, sig: t.sig, name: t.name, n: t.n || null }; });
  }
  function open(row) {
    close(); st = { row: row, cur: [], touched: false }; box = document.createElement('div'); box.className = 'fd vs ws-vars'; box.tabIndex = -1; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Versions of the page');
    H.rc.appendChild(box); box.focus(); box.addEventListener('click', click); box.addEventListener('change', change); document.addEventListener('keydown', key); work(); render();
  }
  function close() { if (!box) return; document.removeEventListener('keydown', key); box.remove(); box = null; }
  function leave(go) {
    if (!(st.pend && st.touched)) { go(); return; }
    var sc = H.W().modal('<h3>Keep your versions?</h3><p>You changed the versions of this page but did not confirm them.</p><div class="acts"><button class="ws-tb" data-close>Stay here</button><button class="ws-tb" data-close id="vs-lose">Leave without saving</button><button class="ws-tb primary" data-close id="vs-keep">Confirm and go on</button></div>');
    sc.querySelector('#vs-lose').onclick = function () { setTimeout(go, 0); }; sc.querySelector('#vs-keep').onclick = function () { confirm(); setTimeout(go, 0); };
  }
  function back() { close(); H.back(); }
  function confirm() { H.W().versPut(st.row, st.cur.map(function (v) { return { ids: v.ids, name: v.name.trim(), n: v.n }; })); st.touched = false; work(); if (box) render(); }
  function head() {
    var n = st.cur.length, num = st.cur.some(function (v) { return v.n; });
    return '<thead><tr><th></th>' + st.cur.map(function (v, k) {
      var ch = k ? v.sig.filter(function (g, i) { var p = before(k, i); return g && p && g !== p; }).length : 0;
      return '<td><div class="vs-name"><input data-name="' + k + '" value="' + esc(v.name) + '" maxlength="8" aria-label="Name of version ' + (k + 1) + '"><span>(<input data-num="' + k + '" value="' + (v.n || '') + '" maxlength="2" inputmode="numeric" placeholder="?" aria-label="Number of version ' + esc(v.name) + ' in time: 1 is the earliest" title="1 = the earliest version known. The same number twice: the order is open. Empty: not known">)</span></div>' +
        '<div class="vs-when">' + (num && n > 1 ? (k === 0 ? 'earliest known' : k === n - 1 ? 'latest known' : '') : '') + '</div>' +
        '<div class="vs-mv">' + (k ? '<button type="button" class="ct-tadvbtn" data-mv="' + k + '" data-to="' + (k - 1) + '" title="Move this version to the left">\u2039 earlier</button>' : '') + (k < n - 1 ? '<button type="button" class="ct-tadvbtn" data-mv="' + k + '" data-to="' + (k + 1) + '" title="Move this version to the right">later \u203a</button>' : '') + '</div>' +
        '<div class="vs-ch">' + (k ? ch + (ch === 1 ? ' change' : ' changes') : '') + '</div></td>';
    }).join('') + '<th class="vs-set">Which reading is earlier?</th></tr></thead>';
  }
  function before(k, i) { for (var j = k - 1; j >= 0; j--) if (st.cur[j].sig[i]) return st.cur[j].sig[i]; return null; }
  function lines() {
    return '<tbody>' + st.sug.list.map(function (f, i) {
      var seen = [], here = []; st.cur.forEach(function (v) { var g = v.sig[i]; if (g && seen.indexOf(g) < 0) seen.push(g); }); here = Object.keys(f.g).map(function (id) { return f.g[id]; }).filter(function (g, k, a) { return g !== '?' && a.indexOf(g) === k; }).sort();
      return '<tr><th><button type="button" class="vs-place" data-find="' + esc(f.id) + '" title="Show this place in every copy">' + esc(f.place.trim() || 'No place given') + '</button></th>' + st.cur.map(function (v, k) {
        var g = v.sig[i], p = before(k, i), c = g && p && g !== p; return '<td class="r' + (g ? Math.min(3, seen.indexOf(g)) : 'x') + (c ? ' c' : p && g ? ' f' : '') + '">' + (g ? esc(read(f, g)) || '<i>group ' + g + '</i>' : '<i>not known</i>') + '</td>';
      }).join('') + '<td class="vs-set"><select data-old="' + esc(f.id) + '" aria-label="Which reading is earlier at ' + esc(f.place) + '"><option value="">not known</option>' + here.map(function (g) { return '<option value="' + g + '"' + (f.old === g ? ' selected' : '') + '>' + esc(read(f, g) || 'group ' + g) + '</option>'; }).join('') + '</select>' +
        '<label title="By hand or stamped in, copy by copy: it says nothing about the forme, so it does not count for the versions"><input type="checkbox" data-post="' + esc(f.id) + '"> changed after printing</label></td></tr>';
    }).join('') + '</tbody>';
  }
  function foot() {
    var any = st.finds.some(function (f) { return f.kind === 'drift'; });
    return '<tfoot><tr><th>Copies' + (any ? '<small>least to farthest shift</small>' : '') + '</th>' + st.cur.map(function (v) {
      return '<td>' + inLine(st.finds, v.ids).map(function (c) { return '<span class="vs-copy"' + (c.d == null ? '' : ' title="Shift of the types that drift: ' + Math.round(100 * c.d) + ' of 100"') + '>' + (c.d == null || !window.OnTop ? '' : '<i style="background:' + window.OnTop.ramp(c.d) + '"></i>') + esc(H.name(c.id)) + '</span>'; }).join(' ') + '</td>';
    }).join('') + '<td class="vs-set"></td></tr></tfoot>';
  }
  function hints() {
    var S = st.sug, h = [], at = function (l) { return l.map(function (f) { return '\u201c' + esc(f.place.trim() || 'no place given') + '\u201d'; }).join(' and '); };
    if (st.stale) h.push('The differences have changed since you confirmed the versions. This is a new suggestion.');
    if (S.back.length) h.push('At ' + at(S.back) + ' an earlier reading comes back in a later version, whatever the order. Was it changed after printing in some copies?');
    if (S.against.length) h.push('What is called earlier at ' + at(S.against) + ' does not fit the other differences.');
    if (S.states.length > 1 && !S.known) h.push('Nothing says yet which end is earlier: choose the earlier reading at one difference (on the right). Until then the versions have no numbers.');
    else if (S.loose && S.known && !S.back.length) h.push('More than one order is possible. Versions whose order is open have the same number.');
    if (S.many) h.push('With so many versions Book Compare does not suggest an order.');
    if (S.open.length) h.push('Could not be placed, because too little is recorded for ' + (S.open.length > 1 ? 'them' : 'it') + ': ' + esc(names(S.open)) + '.');
    return h;
  }
  function render() {
    var post = st.finds.filter(function (f) { return f.post; }), n = st.cur.length, h = hints();
    box.innerHTML = '<header class="fd-top"><button type="button" class="ws-tb" id="vs_back">\u2039 Back to the page</button><h2>' + esc(H.W().rowLabel(st.row)) + '</h2><span>Versions of this page</span><span class="fd-sp"></span><span class="fd-say' + (st.pend && n ? ' sug' : '') + '" role="status">' + (!n ? '' : st.pend ? 'Suggested versions. Nothing is saved until you confirm.' : 'Confirmed') + '</span></header>' +
      '<div class="fd-scroll">' + (n ? '<table class="vs-t">' + head() + lines() + foot() + '</table>' : '<p>There is no difference with groups on this page that counts for the versions.</p>') +
      (post.length ? '<div class="vs-post"><h3>Changed after printing</h3><p>A note on the copies; it does not count for the versions.</p>' + post.map(function (f) { return '<div><button type="button" class="vs-place" data-find="' + esc(f.id) + '">' + esc(f.place.trim() || 'No place given') + '</button><span>' + esc(postText(f, st.ids).join('; ')) + '</span><label><input type="checkbox" checked data-post="' + esc(f.id) + '"> changed after printing</label></div>'; }).join('') + '</div>' : '') + '</div>' +
      (h.length ? '<div class="fd-hints">' + h.map(function (t) { return '<div class="fd-hint"><span>' + t + '</span></div>'; }).join('') + '</div>' : '') +
      (!n ? '' : st.pend ? '<div class="fd-entry bar"><button type="button" class="ws-tb primary" id="vs_ok">Confirm these versions</button>' + (st.touched ? '<button type="button" class="ws-tb" id="vs_again">Back to the suggestion</button>' : '') + '<span>Names and numbers can be changed. A has the reference copy; A\u2081 and A\u2082 hardly differ.</span></div>' :
        '<div class="fd-entry vs-out"><div class="fd-out"><div class="fd-outh"><span>As text</span><button type="button" class="ct-tadvbtn" id="vs_copy">Copy</button><span class="fd-sp"></span><button type="button" class="ct-tadvbtn" id="vs_again">Suggest again</button><button type="button" class="ct-tadvbtn fd-del" id="vs_del">Delete these versions</button></div><pre id="vs_pre"></pre></div></div>');
    var p = box.querySelector('#vs_pre'); if (p) p.textContent = H.text(st.row);
  }
  // a correction made after printing: the copies of every reading but the most common one, then "all others"
  function postText(f, ids) {
    var by = {}; ids.forEach(function (id) { var g = f.g[id]; if (g && g !== '?') (by[g] = by[g] || []).push(id); }); var l = Object.keys(by).sort(function (a, b) { return by[a].length - by[b].length || (a < b ? -1 : 1); });
    return l.map(function (g, i) { return (i === l.length - 1 && l.length > 1 ? 'all others' : names(by[g])) + ': ' + (read(f, g) || '(no reading given)'); });
  }
  function put(id, fn) { var f = H.W().findList(st.row).filter(function (x) { return x.id === id; })[0]; if (!f) return; fn(f); H.W().findPut(st.row, f, true); work(); render(); }
  function touch() { st.pend = st.touched = true; }
  function change(e) {
    var d = e.target.dataset, v = e.target.value;
    if (d.old) { st.touched = false; put(d.old, function (f) { if (v) f.old = v; else delete f.old; }); if (!st.pend) { again(); } }
    else if (d.post) put(d.post, function (f) { if (e.target.checked) f.post = true; else delete f.post; });
    else if (d.name) { st.cur[+d.name].name = v.trim().replace(/([A-Z])([1-9])$/, function (_, a, b) { return a + sub(b); }); touch(); render(); }
    else if (d.num) { var n = Math.round(+v); st.cur[+d.num].n = n >= 1 && n <= 99 ? n : null; touch(); render(); }
  }
  function again() { st.cur = st.sug.states.map(function (t) { return { ids: t.ids, sig: t.sig, name: t.name, n: t.n || null }; }); st.pend = true; st.touched = false; render(); }
  function click(e) {
    var b = e.target.closest('button'); if (!b) return;
    if (st.del && b.id !== 'vs_del') st.del = false;
    if (b.id === 'vs_back') leave(back);
    else if (b.id === 'vs_ok') confirm();
    else if (b.id === 'vs_again') again();
    else if (b.id === 'vs_copy') H.copyText(box.querySelector('#vs_pre').textContent, b);
    else if (b.id === 'vs_del') { if (!st.del) { st.del = true; b.textContent = 'Really delete? Click again'; return; } H.W().versPut(st.row, null); back(); H.say('The versions of this page were deleted.'); }
    else if (b.dataset.find) leave(function () { var r = st.row; close(); H.open(r, b.dataset.find); });
    else if (b.dataset.mv) { var i = +b.dataset.mv, j = +b.dataset.to, num = st.cur.some(function (v) { return v.n; }), t = st.cur[i]; st.cur[i] = st.cur[j]; st.cur[j] = t; if (num) st.cur.forEach(function (v, k) { v.n = k + 1; }); touch(); render(); }
  }
  function key(e) {
    if (!box || e.ctrlKey || e.metaKey || e.altKey || document.getElementById('ws-scrim')) return; var inp = /^(INPUT|SELECT)$/.test(e.target.tagName) && e.target.type !== 'checkbox';
    if (e.key === 'Escape') { if (inp) box.focus(); else leave(back); e.preventDefault(); e.stopPropagation(); } else if (e.key === 'Enter' && inp) box.focus(); else if (e.key === 'Enter' && st.pend && e.target.tagName !== 'BUTTON') { confirm(); e.preventDefault(); }
  }

  var api = { suggest: suggest, drift: drift, same: same, sub: sub, used: used, inLine: inLine, saved: saved, postText: postText, init: function (parts) { H = parts; }, open: open, close: close, isOpen: function () { return !!box; }, state: function () { return st && { cur: st.cur, pend: st.pend, touched: st.touched, stale: st.stale, sug: st.sug }; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else window.Versions = api;
})();
