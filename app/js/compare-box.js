/* Book Compare - the printed area in the Compare tab, shown and corrected by hand (V2b, owner 17 Nov 2026).

   "Printed area" (left panel, tile alignment only) shows the area the alignment works on, on all three pictures (they have the same size and
   shape: copy 2 is bent onto copy 1). It starts as the automatic box (a rectangle, dashed). Each of its four corners can be dragged on its
   own on the superimposed picture (0.20.0: each side too, as a whole): everything outside the shape is then left out of the alignment, in both copies (main use: a slanted dark
   binding edge or a sliver of the next page). 0.15.0 (owner): letting a corner go does not align at once; several corners can be moved,
   then "Align with this shape" aligns the pair again ("Undo the change" puts the corners back). "Back to automatic" removes the shape.
   The shape belongs to the SCAN of copy 1 (the page that the other copy is bent onto) and is saved in the project (workspace.js keeps it).
   Corners are stored as fractions of the picture (0-1 across and down), clockwise from the top left.

   compare-tab.js starts this file (CompareBox.init) and tells it when the picture on screen changes (refresh). */
(function () {
  'use strict';
  var H = null, ui = null;
  var st = { on: false, quad: null, hand: false, drag: -1, pending: null, pendFor: null };

  function W() { return H.W(); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function clamp(v, lo, hi) { return Math.min(Math.max(v, lo), hi); }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function boxQuad(b) { return [b[0], b[1], b[2], b[1], b[2], b[3], b[0], b[3]]; }
  function copyName(id) { var n = 'copy 1'; W().state().copies.forEach(function (c) { if (c.id === id) n = c.name; }); return n; }

  function usable() { var sh = H.shown(), inf = H.info(); return st.on && H.tiles() && sh && !H.stale() && inf && (inf.box || inf.quad); }
  function current() {
    var sh = H.shown(), inf = H.info(), hand = sh ? W().boxSetting(sh.row, sh.pair[0]) : null;
    st.hand = !!hand;
    return hand || (inf && inf.quad) || (inf && inf.box ? boxQuad(inf.box) : null);
  }
  function draw(o) {
    var svg = o.svg, r = svg.getBoundingClientRect(), w = r.width, h = r.height, q = st.quad;
    if (!q || !w || !h) { svg.innerHTML = ''; return; }
    var pts = [0, 1, 2, 3].map(function (i) { return (q[2 * i] * w).toFixed(1) + ',' + (q[2 * i + 1] * h).toFixed(1); });
    var s = '<path d="M0,0H' + w + 'V' + h + 'H0Z M' + pts.join(' L') + 'Z" style="fill:#000;fill-opacity:.28;fill-rule:evenodd;stroke:none"/>' +
      '<polygon points="' + pts.join(' ') + '" style="fill:none;stroke:#00a19a;stroke-width:2' + (st.hand ? '' : ';stroke-dasharray:7 4') + '"/>';
    // 0.20.0 (owner: "you should be able to drag a border of the rectangle, not just the corners"): each side can be dragged as a whole, anywhere
    // along it (a wide invisible line) or by the small bar in its middle; top and bottom move up and down, left and right sideways
    if (o.main) for (var e = 0; e < 4; e++) {
      var a = e, b = (e + 1) % 4, ax = q[2 * a] * w, ay = q[2 * a + 1] * h, bx = q[2 * b] * w, by = q[2 * b + 1] * h, mx = (ax + bx) / 2, my = (ay + by) / 2, hor = e % 2 === 0;
      s += '<line data-e="' + e + '" x1="' + ax.toFixed(1) + '" y1="' + ay.toFixed(1) + '" x2="' + bx.toFixed(1) + '" y2="' + by.toFixed(1) + '" style="stroke:transparent;stroke-width:14;cursor:' + (hor ? 'ns' : 'ew') + '-resize;pointer-events:stroke"><title>Drag this side</title></line>' +
        '<rect data-e="' + e + '" x="' + (mx - (hor ? 14 : 4)).toFixed(1) + '" y="' + (my - (hor ? 4 : 14)).toFixed(1) + '" width="' + (hor ? 28 : 8) + '" height="' + (hor ? 8 : 28) + '" rx="4" style="fill:#fff;stroke:#00807a;stroke-width:2.5;cursor:' + (hor ? 'ns' : 'ew') + '-resize"><title>Drag this side</title></rect>';
    }
    if (o.main) for (var i = 0; i < 4; i++) s += '<circle data-h="' + i + '" cx="' + (q[2 * i] * w).toFixed(1) + '" cy="' + (q[2 * i + 1] * h).toFixed(1) + '" r="8" style="fill:#fff;stroke:#00807a;stroke-width:3"><title>Drag this corner</title></circle>';
    svg.innerHTML = s;
  }
  function shownKey() { var sh = H.shown(); return sh ? sh.row + '|' + sh.pair[0] + '|' + sh.pair[1] : null; }
  function render() {
    if (!ui) return;
    var ok = usable();
    if (st.pending && st.pendFor !== shownKey()) st.pending = null;                       // (another page or pair: the change is dropped)
    if (st.drag < 0) st.quad = ok ? (st.pending ? st.pending.slice() : current()) : null;
    ui.ov.forEach(function (o) { o.box.hidden = !ok; if (ok) draw(o); });
    var pm = document.getElementById('pane_main'); if (pm) pm.classList.toggle('ct-boxedit', !!ok);      // (the annotation tools would cover a corner)
    ui.auto.hidden = !(ok && st.hand && !st.pending);
    ui.apply.hidden = ui.undo.hidden = !(ok && st.pending);
    var sh = H.shown();
    ui.note.hidden = !st.on;
    ui.note.innerHTML = !st.on ? '' : !ok ? 'The printed area is shown when the pages are aligned.' :
      st.pending ? 'Changed, not aligned yet: move more corners or sides if you like, then “Align with this shape”.' :
      (st.hand ? 'Set by hand for this scan of ' + esc(copyName(sh.pair[0])) + '. ' : 'Found automatically. ') +
      'Drag a corner or a side on the superimposed picture: everything outside the shape is left out of the alignment (for example a dark binding edge or a sliver of the next page). Then “Align with this shape”.';
  }
  function apply() {
    var sh = H.shown(); if (!sh || !st.pending) return;
    var q = st.pending.map(function (v) { return Math.round(v * 10000) / 10000; });
    if (W().setBoxSetting(sh.row, sh.pair[0], q) === false) { H.say('That shape is too small: drag the corners further apart.'); return; }
    st.pending = null; H.realign(); render();
  }
  function onDown(e) {
    var c = e.target.closest && e.target.closest('[data-h], [data-e]'); if (!c || !usable()) return;
    e.preventDefault(); e.stopPropagation();
    var svg = ui.main.svg, side = c.dataset.e != null, i = side ? +c.dataset.e : +c.dataset.h;
    var r0 = svg.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, q0 = st.quad.slice();
    st.drag = i;
    try { svg.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
    function mv(ev) {
      var r = svg.getBoundingClientRect();
      if (side) {                                                                      // both corners of the side, by the same amount (0.20.0)
        var a = i, b = (i + 1) % 4, dx = (ev.clientX - x0) / r0.width, dy = (ev.clientY - y0) / r0.height;
        if (i % 2 === 0) { st.quad[2 * a + 1] = clamp(q0[2 * a + 1] + dy, 0, 1); st.quad[2 * b + 1] = clamp(q0[2 * b + 1] + dy, 0, 1); }
        else { st.quad[2 * a] = clamp(q0[2 * a] + dx, 0, 1); st.quad[2 * b] = clamp(q0[2 * b] + dx, 0, 1); }
      } else { st.quad[2 * i] = clamp((ev.clientX - r.left) / r.width, 0, 1); st.quad[2 * i + 1] = clamp((ev.clientY - r.top) / r.height, 0, 1); }
      ui.ov.forEach(draw);
    }
    function up() {
      svg.removeEventListener('pointermove', mv); svg.removeEventListener('pointerup', up); svg.removeEventListener('pointercancel', up);
      st.drag = -1;
      if (!H.shown()) return;
      st.pending = st.quad.slice(); st.pendFor = shownKey(); render();                    // (0.15.0: not aligned at once)
    }
    svg.addEventListener('pointermove', mv); svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  }
  function build() {
    ui = { ov: [], check: document.getElementById('ct_box'), auto: document.getElementById('ct_boxauto'), note: document.getElementById('ct_boxnote'),
      apply: document.getElementById('ct_boxapply'), undo: document.getElementById('ct_boxundo') };
    if (!ui.check) { ui = null; return; }
    [['pane_main', true], ['pane_o1', false], ['pane_o2', false]].forEach(function (p) {
      var pane = document.getElementById(p[0]), content = pane && pane.querySelector('.pane__content'); if (!content) return;
      var box = el('div', 'ct-qbox' + (p[1] ? ' edit' : ''));
      box.innerHTML = '<svg aria-hidden="true"></svg>'; box.hidden = true;
      content.appendChild(box);
      var o = { box: box, svg: box.firstChild, main: p[1] };
      ui.ov.push(o); if (p[1]) ui.main = o;
      if (window.ResizeObserver) new ResizeObserver(function () { if (!box.hidden) draw(o); }).observe(o.svg);
    });
    if (ui.main) ui.main.svg.addEventListener('pointerdown', onDown);
    ui.check.onchange = function () { st.on = this.checked; render(); };
    ui.auto.onclick = function () { var sh = H.shown(); if (!sh) return; st.pending = null; W().setBoxSetting(sh.row, sh.pair[0], null); H.realign(); render(); };
    ui.apply.onclick = apply;
    ui.undo.onclick = function () { st.pending = null; render(); };
  }

  window.CompareBox = {
    init: function (hooks) { H = hooks; build(); render(); },
    refresh: render,
    isOn: function () { return st.on; },
    quad: function () { return st.quad ? st.quad.slice() : null; },      // what is drawn (tests)
    pending: function () { return !!st.pending; }
  };
})();
