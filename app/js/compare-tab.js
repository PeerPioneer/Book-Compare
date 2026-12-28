/* Book Compare - the Compare tab (first version).

   Shown after COMPARE in the whole-book workspace. It reuses the result screen of the two-image app (superimposed picture on the
   left, copy 1 and copy 2 on the right) and adds what is needed to go through a whole book:
   - a left panel with the two copies (menus, swap button) and the list of pages, with a search box
   - the tabs COMPARE | PAGES at the top (PAGES = back to the grid of copies and pages)
   - ONE bar at the bottom (the teal bar): previous page / where you are / next page and the flag button on the left, the view switcher
     (Difference, Toggle, ...) in the middle, "Linked" and "More" as small symbols on the right. The keys are  Page Up / Page Down  (page),
     1 to 6 (view) and F (flag); the arrow keys are NOT used: they move the picture inside the panel, as they always did
   - the two pages are aligned automatically whenever the page or a copy changes (a moment after the last key press)
   - flags: a colour mark on a page (right mouse button on the page in the page list - 0.18.0 - or the key F; six colours); flagged pages show in the page list, which can be
     filtered to the flagged ones, and in the book map. Flags belong to the page of the book, not to a pair of copies, and are saved in the project.
   - annotations (circle, rectangle, text note with a comment, in the six flag colours) on the superimposed picture: see js/compare-annot.js
   - focus mode (no button since 0.18.0; Esc leaves it): everything except the pictures is hidden; the keys keep working and a short
     message at the bottom says which page you are on and what a key did (short messages always appear at the bottom of the pictures)
   - the book map: a thin strip at the bottom edge that opens when the pointer comes near; one tick per page of the book (grey = a copy lacks
     the page, colour = flag), a mark for the page on screen, a click jumps there, and a small picture of the page appears while you hover.

   It never reads or writes a scan file itself: the workspace (js/workspace.js) hands it two pictures through BookWorkspace.tab.
   The alignment (V3, 20 Nov 2026): by default Book Compare's own tile alignment (printed area, rough step, tiles, items in the margin), which runs
   in a background helper (js/align-engine.js + js/align-worker.js) and sends back copy 2 already bent onto copy 1, in colour and at full size;
   the three older types (Perspective, Affine, Thin Plate Spline) remain in the menu and use the usual alignment code of the app (js/viz.js). The two-image screens that start from the first page of the
   app are not changed by this file. */
(function () {
  'use strict';

  var E = null;                         // pieces of the base app: { compare, result, action_bar, go_to_screen }
  var ui = null;                        // our own elements
  var st = {
    on: false, token: 0, timer: 0, skip: true, q: '', side: true, transform: (window.AlignEngine && AlignEngine.supported()) ? 'tiles' : 'perspective',
    shown: null,                        // which pair and row the pictures on screen belong to
    stale: false,
    focus: false,                       // focus mode: only the pictures are shown
    panelW: 260,                        // 0.18.0: the width of the left panel (0.19.0: of its fly-out; dragged; "bookcompare_fly_w" on this computer)
    fly: 'pages',                       // 0.19.0: the fly-out that is open ('view', 'align', 'pages' or null; "bookcompare_fly"); 0.21.0: the one opened with a click
    tmp: null,                          // 0.21.0: a fly-out opened only by resting the pointer on its icon (shown instead of st.fly; closes when the pointer leaves)
    pickHover: false,                   // 0.21.0: the list of copies was opened by resting the pointer on a copy square
    peek: false,                        // 0.21.0: the folded panel is out over the pictures while the pointer rests on its strip
    push: false,                        // 0.24.0: a fly-out opened with a click takes its room from the pictures (div.ct-push)
    music: false,                       // 0.24.0: the sub-menu "Music printed in two impressions" is open (folded when the program starts; kept from page to page)
    inZone: false,                      // 0.21.0: the pointer is over the left panel (rail, fly-out, strip, navigation)
    bend: 'tiles',                      // 0.20.0: how copy 2 is laid on copy 1: 'tiles' (standard), 'smooth' (smooth bending only), 'staffs' (0.22.0: staffs first) or 'page' (whole page only); "bookcompare_bend"
    marks: true,                        // 0.20.0: outlines around the places the tiles moved on their own; "bookcompare_marks"
    pickSlot: null,
    shownRow: null, shownPair: null,    // the row and the two copies of the picture on screen (annotations belong to this row)
    filter: 'all', fcol: null,          // page list: all pages / flagged pages, and one flag colour only
    pin: false,                         // the book map stays open
    dir: 1                              // the way the pages were last stepped through (the next page is prepared in that direction)
  };
  var TRANSFORMS = [['perspective', 'Perspective (older)'], ['affine', 'Affine (older)'], ['tps', 'Thin Plate Spline (older)']];
  // 0.20.0: the three (0.22.0: four) ways of laying copy 2 on copy 1 (all from the same alignment; switching does not align again)
  /* the ways of laying copy 2 on copy 1 (0.20.0; 0.23.0 in two groups, owner 5 Dec 2026: "a general superimposition mode that should work for most
     prints" and "two special alignment modes that focus on either of these two phases" of music printed in two impressions) */
  var BENDS = [['tiles', 'All tiles', 'Standard, for any print. The paper’s bending and small shifts are taken out. A word or a note that moved by less than about half a millimetre can be pulled into place with them: the outlines (below) show where that happened.', 'standard', 'any'],
    ['smooth', 'Smooth bending', 'Only the paper’s smooth bending is taken out. A word, a note or a line that moved on its own stays where it is and shows doubled in red and blue.', 'shows shifted words', 'any'],
    ['page', 'Whole page only', 'Copy 2 is only straightened as a whole (with perspective, as the older Perspective view), nothing is bent: shifted words show, and so does every bend of the paper.', 'Perspective', 'any'],
    ['staffs', 'Staff lines first', 'For music printed in two impressions (the staff lines in one, the notes, the text and everything else in the other, in either order). The staff lines are laid on each other, and each staff is moved and bent only as a whole, so its lines stay straight. A note or a word that stands differently on its staff shows doubled in red and blue. Pages without staves are shown with smooth bending.', 'staff impression', 'music'],
    ['notes', 'Notes and text first', 'For music printed in two impressions. The notes and the text are laid on each other, measured without the staff lines; only the paper’s gentle bending is taken out, so a note or a word that moved on its own still shows doubled (and is outlined), and the staff lines show doubled where the staff impression sits differently.', 'note impression', 'music']];
  var BEND_GROUPS = { any: 'Any print', music: 'Music printed in two impressions' };
  if (window.AlignEngine && AlignEngine.supported()) TRANSFORMS.unshift(['tiles', 'Tiles (recommended)']);

  function W() { return window.BookWorkspace.tab; }
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function frames(n) { return new Promise(function (res) { (function f(k) { if (k <= 0) res(); else requestAnimationFrame(function () { f(k - 1); }); })(n); }); }
  function key(s) { return s.pair.join('|') + '#' + s.row + '#' + st.transform + '#' + JSON.stringify(W().tileSetting ? W().tileSetting(s.row, s.pair[1]) : null) + '#' + JSON.stringify(W().boxSetting ? W().boxSetting(s.row, s.pair[0]) : null); }

  /* ---------------------------------------------------------------- building the pieces */
  function build() {
    var rc = document.querySelector('div.result_container');
    var footer = E.compare.footer;

    ui = {};
    ui.top = el('div', 'ct-top ws-vars');
    ui.top.innerHTML =
      // 0.17.0 (owner): as in the Pages tab - the project's name first (large, bold), then how far the background alignment is
      // (js/background-align.js); the save state on the right next to the tabs; the tabs a clear switch
      '<div class="ct-proj" id="ct_proj"></div><div class="bc-bgprog" id="ct_bgprog" hidden></div><div class="ct-sp"></div><button class="ws-save" id="ct_save"></button>' +
      '<div class="ct-tabs bc-tabs" role="tablist"><button class="ct-tab" role="tab" aria-selected="false" id="ct_tab_pages"><svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="currentColor" d="M3 3h8v8H3V3zm2 2v4h4V5H5zm8-2h8v8h-8V3zm2 2v4h4V5h-4zM3 13h8v8H3v-8zm2 2v4h4v-4H5zm8-2h8v8h-8v-8zm2 2v4h4v-4h-4z"/></svg><span>Pages</span></button>' +
      '<button class="ct-tab" role="tab" aria-selected="true" id="ct_tab_compare" tabindex="-1"><svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="currentColor" d="M9 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4v2h2V1H9v2zm0 15H5l4-5v5zm10-15h-5v2h5v13l-5-6v9h5a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2z"/></svg><span>Compare</span></button></div>' +
      '<button class="ct-iconbtn ct-helpbtn" id="ct_helpbtn" title="How the Compare tab works, and its keys" aria-label="Help: how the Compare tab works, and its keys">?</button>' +
      '<button class="ct-iconbtn ct-dots" id="ct_more" title="Menu: project, export, help" aria-label="Menu" aria-haspopup="true">&#8942;</button>';
      // 0.18.0 (owner): no focus-mode button any more ("now that the bottom bar is gone"), so that the tabs stand exactly where they stand in
      // the Pages tab; focus mode itself (setFocus) is kept, unused, in case it comes back

    // 0.19.0 (owner, 28 Nov / 1 Dec 2026: option D): a slim rail with the two copies and three icons with their words (View, Align, Pages),
    // and beside it one fly-out at a time, the menu of the icon that is on. A click on the icon that is on closes the fly-out, so that the
    // pictures get the room. Icons: two sheets lying over each other (View), a printer's registration mark (Alignment), an open book with
    // a pointer on a page (Pages, the owner's idea of 1 Dec). The heading of each fly-out is its title bar (icon, name, current choice, ×).
    var IC = {
      view: '<rect x="3" y="3" width="12" height="15" rx="1.5"/><rect x="9" y="6.5" width="12" height="15" rx="1.5"/>',
      align: '<circle cx="12" cy="12" r="5.5"/><path d="M12 2.5v19M2.5 12h19"/>',
      pages: '<path d="M12 7C9.6 5.4 6.2 5.2 3 6v12.5c3.2-.8 6.6-.6 9 1 2.4-1.6 5.8-1.8 9-1V6c-3.2-.8-6.6-.6-9 1z"/><path d="M12 7v12.5"/><path d="M5.5 10h3.5M5.5 13h3.5"/>' +
        '<path class="ct-cur" d="M14.6 9.6v8l2.1-2 1.4 3.1 1.5-.7-1.4-3.1h2.9z" fill="currentColor" stroke-width=".9"/>',
      finds: '<circle cx="10" cy="10" r="7"/><path d="M15.2 15.2 21 21M7 8.6h6M7 11.6h6M11.6 6.4l-3.2 7.4"/>'          // "not equal" under a magnifying glass
    };
    var icon = function (k, n) { return '<svg class="ct-ic" viewBox="0 0 24 24" width="' + (n || 24) + '" height="' + (n || 24) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[k] + '</svg>'; };
    var fhead = function (k, title, val) {
      return '<header class="ct-fhead">' + icon(k, 20) + '<h2>' + title + '</h2>' + (val ? '<span class="ct-fval" id="' + val + '"></span>' : '<span class="ct-fval"></span>') +
        '<button type="button" class="ct-fx" data-flyclose="1" title="Close (the icon opens it again)" aria-label="Close ' + title + '">&times;</button></header>';
    };
    var copyBox = function (n) {
      return '<div class="ct-copy c' + n + '"><button type="button" class="ct-cname" id="ct_c' + n + 'b" aria-haspopup="dialog"><b class="ct-rnum">' + n + '</b><span class="ct-sn" id="ct_c' + n + 's"></span></button>' +
        '<select id="ct_c' + n + '" aria-label="Copy ' + n + '" tabindex="-1" aria-hidden="true"></select></div>';
    };
    ui.side = el('aside', 'ct-side');
    ui.side.innerHTML =
      '<nav class="ct-rail" id="ct_rail" aria-label="Copies and menus">' + copyBox(1) + copyBox(2) + '<div class="ct-rsep"></div>' +
      '<button type="button" class="ct-rbtn" data-fly="view" id="ct_rview" aria-pressed="false">' + icon('view') + '<span>View</span></button>' +
      '<button type="button" class="ct-rbtn" data-fly="align" id="ct_ralign" aria-pressed="false">' + icon('align') + '<span>Align</span><i class="ct-rdot" id="ct_rdot" hidden></i></button>' +
      '<button type="button" class="ct-rbtn" data-fly="pages" id="ct_rpages" aria-pressed="false">' + icon('pages') + '<span>Pages</span></button>' +
      '<button type="button" class="ct-rbtn" data-fly="finds" id="ct_rfinds" aria-pressed="false" title="Findings: record where the copies differ">' + icon('finds') + '<span>Findings</span></button>' +
      '</nav>' +
      '<div class="ct-fly" id="ct_fly">' +
      // 0.21.0 (owner): the list of copies is a fly-out like the others (no search field; the names only; the two copies chosen on their colours)
      '<section class="ct-fsec ct-csec" data-fly="copy" id="ct_pick" role="dialog" aria-labelledby="ct_pickh"><header class="ct-fhead"><b class="ct-picknum c1" id="ct_picknum">1</b>' +
      '<h2 id="ct_pickh">Choose copy 1</h2><span class="ct-fval"></span><button type="button" class="ct-fx" data-pickclose="1" title="Close" aria-label="Close the list of copies">&times;</button></header>' +
      '<div class="ct-fbody"><div class="ct-clist" id="ct_clist" role="listbox" aria-label="Copies"></div></div></section>' +
      '<section class="ct-fsec ct-vsec" data-fly="view" id="ct_vsec">' + fhead('view', 'View', 'ct_vval') +
      // 0.19.0 (owner): no round buttons any more: the chosen view is highlighted (with a check mark), its options open right under it
      '<div class="ct-fbody"><div class="ct-vlist" id="ct_vlist" role="radiogroup" aria-label="View"></div>' +
      '<div class="ct-linkrow"><button type="button" class="ct-link" id="ct_link" aria-pressed="true">' +
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/><path class="ct-linkx" d="M4 4l16 16"/></svg>' +
      '<span>Zoom and move all panels together</span></button></div>' +
      '</div></section>' +
      '<section class="ct-fsec ct-alsec" data-fly="align" id="ct_tiles">' + fhead('align', 'Alignment of this page', 'ct_alval') +
      '<div class="ct-fbody ct-albody" id="ct_albody">' +
      // 0.20.0 (owner, Melopoiae p. 8: shifted words were hidden by the tiles): how copy 2 is laid on copy 1, for all pages
      '<div class="ct-sub" id="ct_bendh">Laying copy 2 on copy 1 <span>(all pages)</span></div>' +
      '<div class="ct-blist" id="ct_blist" role="radiogroup" aria-label="How copy 2 is laid on copy 1">' +
      '<div class="ct-bgrp" role="presentation">' + esc(BEND_GROUPS.any) + '</div>' +
      BENDS.filter(function (b) { return b[4] === 'any'; }).map(function (b) { return '<button type="button" class="ct-brow" role="radio" aria-checked="false" data-b="' + b[0] + '" id="ct_b_' + b[0] + '" title="' + esc(b[2]) + '"><span class="nm">' + esc(b[1]) + '</span><span class="ds">' + esc(b[3]) + '</span></button>'; }).join('') +
      // 0.24.0 (owner, 9 Dec 2026): the two ways for music printed in two impressions in a sub-menu, folded when the program starts, as a
      // segmented control like Stiffer | Standard | Flexible; open or folded, it stays so from page to page
      '<button type="button" class="ct-mhead" id="ct_mhead" aria-expanded="false" aria-controls="ct_mbody"><span class="ct-mtri" aria-hidden="true"></span><span class="nm">' + esc(BEND_GROUPS.music) + '</span><span class="ds" id="ct_mval"></span></button>' +
      '<div class="ct-mbody" id="ct_mbody" hidden><div class="ct-seg ct-mseg" role="presentation">' +
      BENDS.filter(function (b) { return b[4] === 'music'; }).map(function (b) { return '<button type="button" class="ct-bseg" role="radio" aria-checked="false" data-b="' + b[0] + '" id="ct_b_' + b[0] + '" title="' + esc(b[2]) + '">' + esc(b[1]) + '</button>'; }).join('') + '</div></div>' +
      '</div>' +
      '<div class="ct-check"><label title="Outlines around the places where the fine alignment moved something on its own (more than the paper bends): a word, a note or a line that may have moved between the two copies"><input type="checkbox" class="ct-eye" id="ct_mk"> Mark what moved on its own <b id="ct_mkn"></b></label></div>' +
      '<p class="ct-tnote" id="ct_mknote" hidden></p>' +
      '<div class="ct-sub">This page</div>' +
      // V15: how freely the tiles of copy 2 may move on this page (owner's Aruspix idea, decided 17 Nov)
      '<div class="ct-seg" id="ct_tseg" role="group" aria-label="Fine alignment of copy 2 on this page">' +
      '<button data-tp="stiff" title="Larger regions move together. Real differences are not pulled away, but paper and scanning show more. Try this when the alignment bends something it should not.">Stiffer</button>' +
      '<button data-tp="std" title="The standard setting: 8 main tiles across the height of the page, each split 3 times">Standard</button>' +
      '<button data-tp="flex" title="Smaller pieces may move on their own. Fixes lines that stay doubled, but can hide a real difference.">Flexible</button></div>' +
      '<button class="ct-tadvbtn" id="ct_tadvbtn" aria-expanded="false">Advanced …</button>' +
      '<div class="ct-tadv" id="ct_tadv" hidden>' +
      '<label title="How many large tiles cover the height of the page (standard 8; 1 to 3: a tile that does not fit on the page twice is left out, 1 = the whole page only)">Main tiles <input type="number" id="ct_tmain" min="1" max="16" step="1"></label>' +
      '<label title="How many times each tile is split again (standard 3)">Sub-tiles <input type="number" id="ct_tsub" min="1" max="4" step="1"></label>' +
      '<button class="ct-tapply" id="ct_tapply">Apply</button></div>' +
      '<p class="ct-tnote" id="ct_tnote"></p>' +
      // V16: what the fine alignment did
      '<div class="ct-check"><label title="Colours and arrows over the picture: how far, and in which direction, the way chosen above moved each part of copy 2 (beyond placing the whole page)"><input type="checkbox" class="ct-eye" id="ct_mv"> Movement map</label></div>' +
      // V2b: the printed area, shown and corrected by hand (js/compare-box.js)
      '<div class="ct-check ct-boxrow"><label title="Show the area the alignment works on; its corners can be dragged"><input type="checkbox" class="ct-eye" id="ct_box"> Printed area</label>' +
      '<button class="ct-tadvbtn" id="ct_boxauto" hidden title="Forget the shape set by hand and use the box found automatically">Back to automatic</button></div>' +
      '<div class="ct-boxacts"><button class="ct-tapply" id="ct_boxapply" hidden title="Align the two pages again, leaving out everything outside the shape">Align with this shape</button>' +
      '<button class="ct-tadvbtn" id="ct_boxundo" hidden title="Put the corners back where they were">Undo the change</button></div>' +
      '<p class="ct-tnote" id="ct_boxnote" hidden></p>' +
      '</div></section>' +
      '<section class="ct-fsec ct-psec" data-fly="pages" id="ct_psec">' + fhead('pages', 'Pages', 'ct_pval') +
      '<div class="ct-fbody ct-pbody"><div class="ct-filters" id="ct_filters"></div><div class="ct-fcols" id="ct_fcols" hidden></div>' +
      '<label class="ct-search"><input id="ct_q" type="search" placeholder="Find page, e.g. 4r or Index" autocomplete="off"></label>' +
      '<ul class="ct-list" id="ct_list" role="listbox" aria-label="Pages"></ul></div></section>' +      // (0.16.0, owner: pages one copy lacks are always skipped)
      '<section class="ct-fsec ct-fdsec" data-fly="finds" id="ct_fdsec">' + fhead('finds', 'Findings', 'ct_fdval') + '<div class="ct-fbody" id="ct_fdbody"></div></section>' +      // (js/findings.js)
      // the notes about the alignment of this page stay visible whichever fly-out is open (a dot on "Align" when none is)
      '<div class="ct-alnotes">' +
      '<p class="ct-mvleg ct-alnote" id="ct_mvleg" hidden><i style="background:#ffe000"></i>2 to 4 px <i style="background:#ff8c00"></i>under 8 <i style="background:#e61e1e"></i>under 15 <i style="background:#c800c8"></i>15 px or more <span>(at 3000 px page height)</span><br><b class="ct-mvarr">&#8599;</b> arrows: the direction in which that part of copy 2 was moved (drawn longer than the real shift)<br><span id="ct_mvof"></span></p>' +
      '<p class="ct-hint ct-alnote" id="ct_hint" hidden></p>' +
      '<div class="ct-warn ct-alnote" id="ct_warn" hidden></div>' +
      '</div></div>';
    // (0.19.0 to 0.20.0: the names of copy 1 and copy 2 could also be shown in a colour bar over the pictures; 0.21.0, owner: short names in the rail only)

    ui.busy = el('div', 'ct-busy');
    ui.busy.hidden = true;
    ui.busy.innerHTML = '<div class="ct-busybox"><div class="ct-spin" id="ct_spin"></div><p id="ct_busytxt"></p><div class="ct-busyacts" id="ct_busyacts"></div></div>';

    // the page navigation (0.14.0, owner): pinned to the bottom of the left panel; when the panel is folded away it stays, as a small card
    // in the bottom left corner beside the slim line that is left of the panel
    ui.bar = el('div', 'ct-barleft ct-nav'); ui.bar.id = 'ct_nav';
    ui.bar.innerHTML =
      '<button class="ct-bb" id="ct_prev" title="Previous page (Page Up)" aria-label="Previous page"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z"/></svg></button>' +
      '<div class="ct-where" id="ct_where" aria-live="polite"></div>' +
      '<button class="ct-bb" id="ct_next" title="Next page (Page Down)" aria-label="Next page"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z"/></svg></button>';
    // 0.18.0 (owner): no flag button in the navigation any more; a page is flagged with the right mouse button on it in the page list
    // (the six colours and "Remove flag" appear at the pointer), or with the key F
    ui.pal = el('div', 'ct-flagpal ct-flagmenu'); ui.pal.id = 'ct_flagpal'; ui.pal.setAttribute('role', 'menu'); ui.pal.hidden = true;

    ui.map = el('div', 'ct-map'); ui.map.id = 'ct_map';
    ui.map.hidden = true;
    ui.map.innerHTML =
      '<div class="ct-map-in"><span class="ct-map-l">Book map</span>' +
      '<svg id="ct_mapsvg" viewBox="0 0 100 12" preserveAspectRatio="none" role="img" aria-label="Map of the whole book. Click to jump to a page."></svg>' +
      '<span class="ct-map-leg" id="ct_mapleg"></span>' +
      '<button class="ct-pin" id="ct_pin" aria-pressed="false" aria-label="Keep the book map open" title="Keep the book map open"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z"/></svg></button></div>' +
      '<div class="ct-map-hov" id="ct_maphov"></div><div class="ct-tip" id="ct_tip" hidden></div>';

    ui.leave = el('button', 'ct-leave', 'Leave focus mode'); ui.leave.hidden = true; ui.leave.title = 'Bring back the panel, tabs and bars (Esc)';
    ui.toast = el('div', 'ct-toast'); ui.toast.hidden = true; ui.toast.setAttribute('role', 'status');
    // 0.18.0 (owner, "two slim strips on both sides"): the left panel folds with a slim strip along its right edge (the same as the strip of the
    // two small panels on the right); folded, the strip stays at the left edge with the panel's name written along it. Its width can be changed
    // by dragging the edge beside the strip (remembered on this computer).
    ui.sideh = el('button', 'ct-sideh'); ui.sideh.id = 'ct_sidebtn'; ui.sideh.type = 'button';
    ui.sideh.innerHTML = '<b aria-hidden="true"></b><span>Copies, view and pages</span>';
    ui.sline = el('div', 'ct-sline'); ui.sline.hidden = true;                                 // (before 0.18.0: the slim line of the folded panel)
    ui.rsz = el('div', 'ct-rsz'); ui.rsz.id = 'ct_rsz'; ui.rsz.title = 'Drag to make the panel wider or narrower'; ui.rsz.hidden = true;
    ui.rsz.setAttribute('role', 'separator'); ui.rsz.setAttribute('aria-orientation', 'vertical'); ui.rsz.setAttribute('aria-label', 'Width of the left panel');
    rc.appendChild(ui.top); rc.appendChild(ui.side); rc.appendChild(ui.sline); rc.appendChild(ui.bar); rc.appendChild(ui.sideh); rc.appendChild(ui.rsz); rc.appendChild(ui.busy); rc.appendChild(ui.leave); rc.appendChild(ui.toast); document.body.appendChild(ui.pal);
    var tealbar = footer.querySelector('.bar');                                             // the dark teal bar of the base app: hidden in the Compare tab (0.14.0)
    footer.insertBefore(ui.map, tealbar);
    ui.tealbar = tealbar;
    ui.rc = rc;
    [ui.top, ui.side, ui.bar].forEach(function (e) { e.hidden = true; });
    // the coloured edge of the two copy boxes shows the colours chosen for the Superimposed view (0.11.0)
    // the colour of a copy is the background of its name (0.15.0); the letters are white or black, whichever reads better on it
    var inkOn = function (hex) {
      var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || '')); if (!m) return '#fff';
      var lin = function (v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      var L = 0.2126 * lin(parseInt(m[1], 16)) + 0.7152 * lin(parseInt(m[2], 16)) + 0.0722 * lin(parseInt(m[3], 16));
      return (1.05 / (L + 0.05)) >= ((L + 0.05) / 0.05) ? '#fff' : '#111';
    };
    var paintCopies = function () {
      try {
        [ui.side, ui.rc].forEach(function (x) {                                                // (the rail and its fly-outs, the list of copies too; 0.24.0: the labels of the small panels)
          x.style.setProperty('--ct-c1', DIFF_COLOR_1); x.style.setProperty('--ct-c2', DIFF_COLOR_2);
          x.style.setProperty('--ct-c1ink', inkOn(DIFF_COLOR_1)); x.style.setProperty('--ct-c2ink', inkOn(DIFF_COLOR_2));
        });
      } catch (e) { /* viz.js not loaded */ }
    };
    paintCopies();
    document.addEventListener('diffcolorschange', paintCopies);

    var $ = function (id) { return document.getElementById(id); };
    ui.c1 = $('ct_c1'); ui.c2 = $('ct_c2'); ui.list = $('ct_list'); ui.q = $('ct_q'); ui.where = $('ct_where');
    ui.vlist = $('ct_vlist'); ui.vval = $('ct_vval'); ui.link = $('ct_link');
    ui.filters = $('ct_filters'); ui.fcols = $('ct_fcols'); 
    ui.svg = $('ct_mapsvg'); ui.tip = $('ct_tip'); ui.hov = $('ct_maphov'); ui.pin = $('ct_pin');
    try { st.pin = localStorage.getItem('bc-map-pinned') === '1'; } catch (e) { /* no browser storage: not remembered */ }
    if (window.CompareAnnot) CompareAnnot.init({
      W: W, say: function (t) { note(t); }, changed: function () { renderList(); },
      shown: function () { return st.shownRow == null ? null : { row: st.shownRow, pair: st.shownPair }; },
      stale: function () { return st.stale; }
    });

    if (window.Findings) Findings.init({
      W: W, rc: rc, body: $('ct_fdbody'), val: $('ct_fdval'), say: function (t) { toast(t); }, goRow: goRow, movement: movement,
      place: function (bin, u, v, half, back) { if (!eng) eng = newEngine(); return eng.e.place(bin, u, v, half, back); },
      shown: function () { return st.shownRow == null || !st.on ? null : { row: st.shownRow, pair: st.shownPair }; },
      stale: function () { return st.stale; }
    });

    if (window.CompareBox) CompareBox.init({
      W: W, say: function (t) { note(t); }, info: function () { return st.lastTiles || null; }, tiles: function () { return st.transform === 'tiles'; },
      shown: function () { return st.shownRow == null ? null : { row: st.shownRow, pair: st.shownPair }; },
      stale: function () { return st.stale; },
      realign: function () { markStale(); schedule(60); }
    });

    $('ct_sidebtn').onclick = function () { st.side = !st.side; st.peek = false; layout(); };
    $('ct_helpbtn').onclick = helpDialog;
    $('ct_more').onclick = function () { window.BookWorkspace.menu(this); };
    $('ct_save').onclick = function () { window.BookWorkspace.chipClick(); };
    window.BookWorkspace.compareMenu({                                                       // what only this tab can do, for the one menu (js/workspace.js)
      'x-aligned': function () { E.action_bar.export_aligned_images(); },
      'x-toggle': function () { E.action_bar.export_gif(); },
      'x-view': function () { E.action_bar.export_current_view(); },
      help: helpDialog,
      leave: function () {                                                                    // "Back to the start screen"
        st.token++; clearTimeout(st.timer); setBusy(null); closePalette(); hideTip();
        st.focus = false; st.on = false; layout(); closeView();
        window.BC_COPY_NAMES = null; window.BC_PANE_NAMES = null;
        if (E.toStart) E.toStart();
      }
    });
    ui.leave.onclick = function () { setFocus(false); };
    $('ct_tab_pages').onclick = toPages;
    ui.c1.onchange = function () { W().setCopy(0, ui.c1.value); afterCopies(); };
    ui.c2.onchange = function () { W().setCopy(1, ui.c2.value); afterCopies(); };
    ui.tiles = $('ct_tiles');
    wireRail();
    $('ct_tseg').onclick = function (e) {
      var b = e.target.closest('button[data-tp]'); if (!b) return;
      setTiles(PRESETS[b.dataset.tp]);
    };
    $('ct_blist').onclick = function (e) {
      if (e.target.closest('#ct_mhead')) { st.music = !st.music; renderBend(); return; }
      var b = e.target.closest('.ct-brow, .ct-bseg'); if (b) setBend(b.dataset.b);
    };
    $('ct_mk').onchange = function () { st.marks = this.checked; try { localStorage.setItem(MARKS_KEY, st.marks ? '1' : '0'); } catch (x) { /* private mode */ } drawMarks(); };
    $('ct_mv').onchange = function () { st.mvOn = this.checked; drawMovement(); var hb = $('ct_hintshow'); if (hb) { hb.textContent = st.mvOn ? 'Hide' : 'Show'; hb.setAttribute('aria-pressed', String(st.mvOn)); } };
    $('ct_tadvbtn').onclick = function () { var a = $('ct_tadv'); a.hidden = !a.hidden; this.setAttribute('aria-expanded', String(!a.hidden)); this.textContent = a.hidden ? 'Advanced …' : '▴ Hide advanced'; };
    $('ct_tapply').onclick = function () {
      var m = Math.round(+$('ct_tmain').value), u = Math.round(+$('ct_tsub').value);
      if (!(m >= 1 && m <= 16 && u >= 1 && u <= 4)) { $('ct_tnote').textContent = 'Main tiles: 1 to 16; sub-tiles: 1 to 4.'; return; }
      setTiles(m === 8 && u === 3 ? null : { main: m, sub: u });
    };
    ui.q.oninput = function () { st.q = ui.q.value.trim().toLowerCase(); renderList(); };
    $('ct_prev').onclick = function () { stepPage(-1); };
    $('ct_next').onclick = function () { stepPage(1); };
    ui.list.addEventListener('click', function (e) {
      var li = e.target.closest('li[data-i]');
      if (li) goRow(+li.dataset.i);
    });
    ui.filters.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-f]'); if (!b) return;
      st.filter = b.dataset.f; if (st.filter === 'all') st.fcol = null;
      renderList();
    });
    ui.fcols.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-c]'); if (!b) return;
      st.fcol = st.fcol === +b.dataset.c ? null : +b.dataset.c;
      renderList();
    });
    ui.list.addEventListener('contextmenu', function (e) {
      var li = e.target.closest('li[data-i]'); if (!li) return;
      e.preventDefault(); openPalette(+li.dataset.i, e.clientX, e.clientY);
    });
    ui.pal.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || st.palRow == null) return;
      if (b.dataset.rm) setFlag(st.palRow, null); else setFlag(st.palRow, +b.dataset.c);
      closePalette();
    });
    document.addEventListener('pointerdown', function (e) { if (!ui.pal.hidden && !e.target.closest('.ct-flagmenu')) closePalette(); }, true);
    window.addEventListener('blur', function () { closePalette(); });
    document.addEventListener('click', function (e) {
      if (!e.target.closest('.ct-map')) ui.map.classList.remove('open');                  // (opened by a tap on a touch screen)
    });
    wireViews(); wireResize();
    ui.svg.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse' || e.pointerType === 'pen') showTip(e); });
    ui.svg.addEventListener('pointerleave', hideTip);
    ui.svg.addEventListener('click', function (e) {
      var closed = ui.map.querySelector('.ct-map-in').offsetHeight < 20;                  // touch screens have no pointer to open the map: the first tap opens it
      if (closed && !st.pin && !ui.map.classList.contains('open')) { ui.map.classList.add('open'); return; }
      goRow(nearestRow(mapRow(e)));
    });
    ui.pin.onclick = function () {
      st.pin = !st.pin; ui.map.classList.remove('open'); renderPin();
      try { localStorage.setItem('bc-map-pinned', st.pin ? '1' : '0'); } catch (e) { /* ignore */ }
    };
    if (window.ResizeObserver) new ResizeObserver(function () {                                // a wider or narrower window: draw the map again
      var w = ui.svg.getBoundingClientRect().width;
      if (st.on && w > 0 && Math.abs(w - mapW) >= 1) renderMap();
    }).observe(ui.svg);
    document.addEventListener('keydown', onKey);
    // 0.14.0: the left panel scrolls now. Something that brings an element of it into view (a test robot, a browser feature) may also slide
    // the screens of the base app sideways; while the Compare tab is open it is put back at once (the screens never stand half-way here)
    var snapT = 0;
    document.addEventListener('scroll', function () {
      if (!st.on) return;
      clearTimeout(snapT);
      snapT = setTimeout(function () { if (st.on && Math.abs(ui.rc.getBoundingClientRect().left) > 1) E.go_to_screen(E.compare.cc, { inline: 'end', behavior: 'auto' }); }, 120);
    }, true);
    document.addEventListener('openpaper', function () { if (st.on) paperDialog(); });
  }

  // "Paper …" next to the colour legend (0.11.0): blank paper is made white automatically (measured on the page itself and part by
  // part); where a copy's paper still shows its colour (stains, a grey photo, show-through) it can be made whiter, per copy, display only
  var PAPER_L = [0, 0.5, 1];
  function setPaperNow() {
    var s = W().state();
    window.BC_PAPER = [PAPER_L[W().paper(s.pair[0])] || 0, PAPER_L[W().paper(s.pair[1])] || 0];
  }
  function paperDialog() {
    var s = W().state(), names = [copyName(0), copyName(1)], cols = [DIFF_COLOR_1, DIFF_COLOR_2];
    var row = function (k) {
      var v = W().paper(s.pair[k]);
      return '<div class="ct-prow"><span class="ct-psw" style="background:' + cols[k] + '"></span><b>' + esc(names[k]) + '</b><div class="ct-seg" data-k="' + k + '" role="group" aria-label="Paper of ' + esc(names[k]) + '">' +
        [['0', 'Normal'], ['1', 'Whiter'], ['2', 'Whitest']].map(function (o) { return '<button type="button" data-v="' + o[0] + '" aria-pressed="' + (String(v) === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div></div>';
    };
    var sc = W().modal('<h3>Paper</h3><p>Before the two copies are laid over each other, Book Compare makes blank paper white. Where the paper of a copy still shows that copy’s colour (a stain, a grey photo, ink showing through from the other side of the leaf), make it whiter here.</p>' +
      row(0) + row(1) +
      '<p class="ct-pnote">Only the picture on screen changes, not the alignment. The setting is kept for the copy in the project. “Whitest” can also make very pale ink disappear.</p>' +
      '<div class="acts"><button class="ws-tb primary" data-close>Done</button></div>');
    if (!sc) return;
    sc.addEventListener('click', function (e) {
      var b = e.target.closest('.ct-seg button[data-v]'); if (!b) return;
      var k = +b.parentNode.dataset.k, v = +b.dataset.v;
      b.parentNode.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      W().setPaper(W().state().pair[k], v); setPaperNow();
      document.dispatchEvent(new CustomEvent('paperchange'));
    });
  }

  /* ---------------------------------------------------------------- the rail and its fly-outs (0.19.0, option D) */
  // 0.21.0 (owner, 3 Dec 2026): a fly-out lies over the pictures (they no longer move when it opens) and slides out softly, as the book map
  // opens. One that was opened only by resting the pointer on its icon closes again when the pointer leaves the panel; one opened with a
  // click stays until it is closed (a click on its icon or its ×). The list of copies is a fly-out of the same kind (resting on a copy square,
  // or a click on it), and the folded panel comes out over the pictures while the pointer rests on its strip.
  var HOVER_MS = 450;                   // 0.20.0: how long the pointer rests on a rail icon (0.21.0: or a copy square, or the strip) before it opens
  var CLOSE_MS = 350;                   // 0.21.0: how long the pointer may be away from the panel before what opened by resting closes again
  var FLY_KEY = 'bookcompare_fly', BEND_KEY = 'bookcompare_bend', MARKS_KEY = 'bookcompare_marks', RAIL = 72;
  function shownFly() { return st.pickSlot != null ? 'copy' : (st.tmp || st.fly); }
  function setFly(k) {                  // opened (or closed) with a click, a key or a menu: it stays
    if (k === 'align' && ui.tiles && ui.tiles.hidden) k = 'pages';
    st.fly = k || null; st.tmp = null; st.pickSlot = null; st.pickHover = false;
    try { localStorage.setItem(FLY_KEY, st.fly || 'none'); } catch (e) { /* private mode */ }
    if (st.fly && !st.side && !st.peek) st.side = true;
    layout();
    if (st.fly === 'pages') scrollToCurrent();
  }
  function hoverFly(k) {                // the pointer rested on an icon: shown until the pointer leaves the panel
    if (k === 'align' && ui.tiles && ui.tiles.hidden) return;
    if (shownFly() === k) return;
    st.tmp = k === st.fly ? null : k; st.pickSlot = null; st.pickHover = false;
    layout();
    if (k === 'pages') scrollToCurrent();
  }
  function clickFly(k) {
    var shown = shownFly();
    if (shown === k && st.tmp === k) { setFly(k); return; }                                 // (opened by resting on it: the click keeps it open)
    setFly(shown === k ? null : k);
  }
  function anyTemp() { return !!(st.tmp || (st.pickSlot != null && st.pickHover) || st.peek); }
  var closeT = 0;
  function armClose() { clearTimeout(closeT); closeT = setTimeout(closeTemp, CLOSE_MS); }
  function closeTemp() {
    closeT = 0;
    if (!st.on || st.inZone || !anyTemp()) return;
    var a = document.activeElement;
    if (a && ui.side.contains(a) && a.matches('input:not([type="checkbox"]):not([type="radio"]), select, textarea')) return;   // (typing in it: it waits for the focus to leave)
    if ((ui.pal && !ui.pal.hidden) || ui.rc.classList.contains('ct-resizing')) return;
    st.tmp = null; st.peek = false;
    if (st.pickHover) { st.pickSlot = null; st.pickHover = false; }
    layout();
  }
  function renderRail() {
    if (!ui.fly) return;
    var shown = (st.side || st.peek) ? shownFly() : null;
    if (shown) st.lastShown = shown;
    [].forEach.call(ui.side.querySelectorAll('.ct-rbtn'), function (b) {
      var on = b.dataset.fly === shown, pinned = on && st.tmp !== b.dataset.fly; b.setAttribute('aria-pressed', String(on));
      var n = b.dataset.fly === 'view' ? 'View: ' + VIEWS[viewIndex()][1] : b.dataset.fly === 'pages' ? 'Pages: the list of pages, to search and flag' : b.title;
      if (b.dataset.fly !== 'align') b.title = n.replace(/ \((click to close|click to keep it open)\)$/, '') + (pinned ? ' (click to close)' : on ? ' (click to keep it open)' : '');
    });
    [].forEach.call(ui.fly.querySelectorAll('.ct-fsec'), function (x) { x.classList.toggle('on', x.dataset.fly === (shown || st.lastShown)); });   // (while it slides back, the last one stays)
    ui.fly.classList.toggle('ct-copyon', (shown || st.lastShown) === 'copy');
    [0, 1].forEach(function (k) { var c = ui.side.querySelector('.ct-copy.c' + (k + 1)); if (c) c.classList.toggle('open', shown === 'copy' && st.pickSlot === k); });
    $id('ct_ralign').hidden = !!(ui.tiles && ui.tiles.hidden);
    renderDot();
  }
  function renderDot() {
    var d = $id('ct_rdot'); if (!d) return;
    var w = $id('ct_warn'), h = $id('ct_hint');
    d.hidden = !((w && !w.hidden) || (h && !h.hidden)) || shownFly() != null;
  }
  function wireRail() {
    ui.fly = $id('ct_fly'); ui.pick = $id('ct_pick'); ui.clist = $id('ct_clist');
    try { var f0 = localStorage.getItem(FLY_KEY); st.fly = f0 === 'none' ? null : (f0 === 'view' || f0 === 'align' || f0 === 'pages' || f0 === 'finds') ? f0 : 'pages'; } catch (e) { st.fly = 'pages'; }
    try { localStorage.removeItem('bookcompare_copynames'); } catch (e) { /* (0.19.0 to 0.20.0: the colour bar or short names) */ }
    try { var b0 = localStorage.getItem(BEND_KEY); st.bend = BENDS.some(function (b) { return b[0] === b0; }) ? b0 : 'tiles'; st.marks = localStorage.getItem(MARKS_KEY) !== '0'; } catch (e) { /* private mode */ }
    var rail = ui.side.querySelector('.ct-rail');
    // resting the pointer on an icon or a copy square for a moment opens its fly-out (0.20.0, owner: "like the book map")
    var hoverT = 0, armed = null, clicked = null;                                            // (clicked: no hover on it until the pointer has left it)
    var stopHover = function () { clearTimeout(hoverT); hoverT = 0; armed = null; };
    rail.addEventListener('pointerover', function (e) {
      if (e.pointerType === 'touch') return;
      var b = e.target.closest('.ct-rbtn, .ct-cname');
      if (!b) { stopHover(); return; }
      if (b === armed || b === clicked) return;
      stopHover();
      if (b.classList.contains('ct-rbtn')) {
        if (shownFly() === b.dataset.fly) return;
        armed = b; hoverT = setTimeout(function () { armed = null; if (b.matches(':hover') && !b.hidden) hoverFly(b.dataset.fly); }, HOVER_MS);
      } else {
        var slot = b.id === 'ct_c1b' ? 0 : 1;
        if (st.pickSlot === slot) return;
        armed = b; hoverT = setTimeout(function () { armed = null; if (b.matches(':hover')) openPicker(slot, true); }, HOVER_MS);
      }
    });
    rail.addEventListener('pointerout', function (e) { var b = e.target.closest('.ct-rbtn, .ct-cname'); if (b && !(e.relatedTarget && b.contains(e.relatedTarget))) { stopHover(); if (clicked === b) clicked = null; } });
    rail.addEventListener('click', function (e) { stopHover(); clicked = e.target.closest('.ct-rbtn, .ct-cname'); }, true);   // (a click decides: no hover after it)
    rail.addEventListener('click', function (e) {
      var b = e.target.closest('.ct-rbtn'); if (b) { clickFly(b.dataset.fly); return; }
      var c = e.target.closest('.ct-cname'); if (c) openPicker(c.id === 'ct_c1b' ? 0 : 1, false);
    });
    // 0.21.0 (owner): the folded panel comes out over the pictures while the pointer rests on its strip (a click unfolds it for good)
    var stripT = 0, stripClicked = false;
    ui.sideh.addEventListener('pointerover', function (e) {
      if (e.pointerType === 'touch' || st.side || st.peek || !st.on || stripClicked || stripT) return;
      stripT = setTimeout(function () { stripT = 0; if (ui.sideh.matches(':hover') && !st.side && st.on && !stripClicked) { st.peek = true; layout(); } }, HOVER_MS);
    });
    ui.sideh.addEventListener('pointerleave', function () { clearTimeout(stripT); stripT = 0; stripClicked = false; });
    ui.sideh.addEventListener('click', function () { clearTimeout(stripT); stripT = 0; stripClicked = true; }, true);
    // where the pointer is: away from the panel for a moment, what was opened by resting closes again
    var inZone = function (t) { return !!(t && t.closest && t.closest('.ct-side, .ct-sideh, .ct-rsz, .ct-flagpal, .ct-nav')); };
    document.addEventListener('pointerover', function (e) {
      if (e.pointerType === 'touch') return;
      st.inZone = inZone(e.target);
      if (st.inZone) { clearTimeout(closeT); closeT = 0; } else if (st.on && anyTemp() && !closeT) armClose();
    }, true);
    document.documentElement.addEventListener('pointerleave', function (e) { if (e.pointerType === 'touch') return; st.inZone = false; if (st.on && anyTemp()) armClose(); });
    ui.side.addEventListener('focusout', function () { setTimeout(function () { if (st.on && !st.inZone && anyTemp() && !closeT) armClose(); }, 0); });
    ui.fly.addEventListener('click', function (e) {
      if (e.target.closest('[data-flyclose]')) setFly(null);
      else if (e.target.closest('[data-pickclose]')) closePicker();
    });
    // 0.19.0 (owner): a click on the name of the page at the bottom left opens the page list with its search
    ui.where.title = 'Find a page: opens the list of pages with its search';
    ui.where.addEventListener('click', function () { setFly('pages'); ui.q.focus(); ui.q.select(); });
    ui.clist.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-id]'); if (!b) return;
      var slot = st.pickSlot; closePicker(); W().setCopy(slot, b.dataset.id); afterCopies();
    });
    ui.pick.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closePicker(); e.stopPropagation(); e.preventDefault(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        var bs = [].slice.call(ui.clist.querySelectorAll('button[data-id]')), i = bs.indexOf(document.activeElement);
        var n = bs[Math.max(0, Math.min(bs.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]; if (n) n.focus();
        e.preventDefault(); e.stopPropagation();
      }
    });
    // a list of copies opened with a click closes when the pointer goes down anywhere else (it only chooses; the pictures do not move)
    document.addEventListener('pointerdown', function (e) { if (st.pickSlot != null && !st.pickHover && !e.target.closest('.ct-side')) closePicker(); }, true);
  }
  function openPicker(slot, hover) {
    if (st.pickSlot === slot) {
      if (hover) return;
      if (st.pickHover) { st.pickHover = false; renderRail(); return; }                     // (opened by resting on the square: the click keeps it open)
      closePicker(); return;
    }
    st.pickSlot = slot; st.pickHover = !!hover; st.tmp = null;
    renderPicker(); layout();
    var cur = ui.clist.querySelector('button.is' + (slot + 1));
    if (cur) cur.scrollIntoView({ block: 'nearest' });
    if (!hover) { var f = cur || ui.clist.querySelector('button[data-id]'); if (f) f.focus({ preventScroll: true }); }
  }
  function renderPicker() {
    var slot = st.pickSlot; if (slot == null || !ui || !ui.clist) return;
    var s = W().state();
    $id('ct_pickh').textContent = 'Choose copy ' + (slot + 1);
    $id('ct_picknum').textContent = String(slot + 1); $id('ct_picknum').className = 'ct-picknum c' + (slot + 1);
    var h = '';
    s.copies.forEach(function (c) {
      var has = !!W().cellKey(c.id, s.row), k = s.pair[0] === c.id ? 1 : s.pair[1] === c.id ? 2 : 0;
      h += '<button type="button" role="option" aria-selected="' + (k === slot + 1) + '" data-id="' + esc(c.id) + '" class="' + (k ? 'is' + k : '') + (has ? '' : ' none') + '" title="' + esc(c.name) + (has ? '' : ' (no scan for this page)') + '">' +
        '<span>' + esc(c.name) + '</span>' + (k ? '<b>' + k + '</b>' : '') + '</button>';
    });
    var fo = document.activeElement && ui.clist.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    ui.clist.innerHTML = h;
    if (fo != null) { var b = ui.clist.querySelector('button[data-id="' + fo + '"]'); if (b) b.focus({ preventScroll: true }); }   // (drawn again: the focus stays)
  }
  function closePicker() { if (!st || st.pickSlot == null) return; st.pickSlot = null; st.pickHover = false; if (ui && ui.rc) layout(); }

  /* ---------------------------------------------------------------- the width of the left panel (0.18.0) */
  // 0.19.0: what is dragged is the width of the fly-out (the rail beside it stays 72 px)
  var STRIP = 20, PANEL_MIN = 200, PANEL_MAX = 520, PANEL_KEY = 'bookcompare_fly_w', PANEL_STD = 260;
  function clampPanelW(w) { return Math.round(Math.max(PANEL_MIN, Math.min(PANEL_MAX, Math.min(w, (window.innerWidth || 1400) * 0.4)))); }
  function mapLeft() {                 // the opened map does not cover the rail and the page navigation (0.24.0: nor a fly-out opened with a click)
    if (ui && ui.map) ui.map.style.setProperty('--ct-map-left', (st.on && !st.focus ? RAIL + STRIP + (st.push ? st.panelW : 0) : 0) + 'px');
  }
  function setPanelW(w) {
    w = clampPanelW(w); st.panelW = w;
    if (ui && ui.rc) ui.rc.style.setProperty('--ct-fly-w', w + 'px');
    if (st.push) mapLeft();
    if (ui && ui.rsz) { ui.rsz.setAttribute('aria-valuenow', String(w)); ui.rsz.setAttribute('aria-valuemin', String(PANEL_MIN)); ui.rsz.setAttribute('aria-valuemax', String(PANEL_MAX)); }
  }
  function wireResize() {
    try { var w0 = parseInt(localStorage.getItem(PANEL_KEY), 10); if (w0 > 0) st.panelW = w0; } catch (e) { /* private mode */ }
    setPanelW(st.panelW);
    var drag = null;
    ui.rsz.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      e.preventDefault(); ui.rsz.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, w: st.panelW }; ui.rc.classList.add('ct-resizing'); ui.map.classList.add('ct-instant');
    });
    ui.rsz.addEventListener('pointermove', function (e) {
      if (!drag) return;
      setPanelW(drag.w + e.clientX - drag.x);                                                // (0.24.0: one opened with a click takes the pictures' edge along)
    });
    var end = function () {
      if (!drag) return; drag = null; ui.rc.classList.remove('ct-resizing'); ui.map.classList.remove('ct-instant');
      try { localStorage.setItem(PANEL_KEY, String(st.panelW)); } catch (e) { /* private mode */ }
    };
    ui.rsz.addEventListener('pointerup', end); ui.rsz.addEventListener('pointercancel', end);
    ui.rsz.addEventListener('dblclick', function () { setPanelW(PANEL_STD); try { localStorage.removeItem(PANEL_KEY); } catch (e) { /* */ } layout(); renderMap(); });
    window.addEventListener('resize', function () { if (st.on) setPanelW(st.panelW); });
  }

  /* ---------------------------------------------------------------- showing the pieces */
  function layout() {
    ui.rc.classList.toggle('ct-on', st.on);
    ui.rc.classList.toggle('ct-noside', st.on && !st.side);
    var f = st.on && st.focus;                                                               // focus mode: only the pictures
    ui.rc.classList.toggle('ct-focus', f); document.body.classList.toggle('ct-focus', f);
    var peek = st.on && !st.side && st.peek && !f, open = st.side || peek, shown = open ? shownFly() : null;
    ui.rc.classList.toggle('ct-peek', peek);
    if (ui.mknav && !st.on) ui.mknav.hidden = true;
    ui.sideh.hidden = !st.on || f;
    ui.sideh.firstChild.textContent = st.side ? '\u2039' : '\u203a';
    ui.rsz.hidden = !st.on || f || !open || !shown; setPanelW(st.panelW);
    ui.rc.classList.toggle('ct-nofly', st.on && !shown);
    // 0.24.0 (owner): a fly-out opened with a click takes its room from the pictures, which slide aside (CSS); one opened by resting the pointer
    // (or the list of copies) lies over them, at the same width, so that the pictures do not move while the pointer passes over the rail
    var push = st.on && !f && st.side && !!st.fly;
    var mode = st.on + '|' + f;                                                              // (entering or leaving the tab or focus mode: no sliding)
    if (ui.rc._mode !== mode) {
      ui.rc._mode = mode; ui.rc.classList.add('ct-instant'); ui.map.classList.add('ct-instant');
      requestAnimationFrame(function () { requestAnimationFrame(function () { ui.rc.classList.remove('ct-instant'); ui.map.classList.remove('ct-instant'); }); });
    }
    ui.rc.classList.toggle('ct-push', push); st.push = push;
    ui.sideh.title = st.side ? 'Fold the left panel away (the page navigation stays)' : 'Show the left panel (copies, view, alignment and pages)';
    ui.sideh.setAttribute('aria-label', ui.sideh.title); ui.sideh.setAttribute('aria-expanded', st.side ? 'true' : 'false');
    ui.top.hidden = !st.on || f; ui.side.hidden = !st.on || !open || f; ui.sline.hidden = true; ui.bar.hidden = !st.on || f; ui.map.hidden = !st.on; ui.leave.hidden = !f;
    ui.bar.classList.toggle('folded', !st.side);
    renderRail();
    if (!st.on) ui.toast.hidden = true;
    mapLeft();
    document.body.classList.toggle('ct-active', st.on);
    renderPin();
    if (window.CompareAnnot) CompareAnnot.setActive(st.on);
    if (window.Findings) Findings.setActive(st.on);
  }
  function renderCopies(s) {
    var opts = s.copies.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join('');
    ui.c1.innerHTML = opts; ui.c2.innerHTML = opts;
    ui.c1.value = s.pair[0]; ui.c2.value = s.pair[1];
    var byId = {}; s.copies.forEach(function (c) { byId[c.id] = c; });
    [0, 1].forEach(function (k) {
      var c = byId[s.pair[k]], nm = c ? c.name : '', sn = c ? W().shortName(c.id) : '';
      $id('ct_c' + (k + 1) + 's').textContent = sn;
      $id('ct_c' + (k + 1) + 'b').title = 'Copy ' + (k + 1) + ': ' + nm + ' (rest the pointer on it or click to choose another copy)';
      $id('ct_c' + (k + 1) + 'b').setAttribute('aria-label', 'Copy ' + (k + 1) + ': ' + nm + '. Choose another copy');
    });
    renderPicker();
  }
  function flagSvg(c, n) {
    return '<svg class="ct-fl" viewBox="0 0 24 24" width="' + n + '" height="' + n + '" role="img" aria-label="Flagged (' + W().flagNames[c] + ')" style="color:' + W().flagColors[c] + '"><path fill="currentColor" d="' + W().flagPath + '"/></svg>';
  }
  function renderList() {
    var s = W().state(), html = [], nf = 0, shown = 0, rows = [];
    for (var i = 0; i < s.rows; i++) { var r = W().rowInfo(i); rows.push(r); if (r.flag != null) nf++; }
    if (!nf) { st.filter = 'all'; st.fcol = null; }                                         // nothing flagged: there is nothing to filter
    for (var j = 0; j < s.rows; j++) {
      var r2 = rows[j];
      if (st.filter === 'flag' && (r2.flag == null || (st.fcol != null && r2.flag !== st.fcol))) continue;
      if (st.q && r2.label.toLowerCase().indexOf(st.q) < 0) continue;
      var cls = (j === s.row ? 'cur ' : '') + (r2.skip ? 'skip ' : '') + (!r2.skip && !(r2.a && r2.b) ? 'miss' : '');
      var tip = r2.skip ? 'Not compared' : (!r2.a || !r2.b) ? 'One of the two copies has no page here' : '';
      html.push('<li data-i="' + j + '" role="option" class="' + cls + '"' + (tip ? ' title="' + tip + '"' : '') + (j === s.row ? ' aria-selected="true"' : '') + '><i class="dot"></i><span class="l">' + esc(r2.label) + '</span>' +
        (r2.ann ? '<svg class="ct-an" viewBox="0 0 24 24" width="14" height="14" role="img" aria-label="' + r2.ann + ' annotation' + (r2.ann > 1 ? 's' : '') + '"><title>' + r2.ann + ' annotation' + (r2.ann > 1 ? 's' : '') + '</title><path fill="currentColor" d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H5.17L4 17.17V4h16v12z"/></svg>' : '') +
        (r2.flag != null ? flagSvg(r2.flag, 14) : '') + '<span class="n">' + (j + 1) + '</span></li>');
      shown++;
    }
    ui.list.innerHTML = html.join('') || '<li class="none">' + (st.filter === 'flag' ? 'No flagged page' + (st.fcol != null ? ' in this colour' : '') + '.' : 'No page found.') + '</li>';
    ui.filters.hidden = !nf;
    ui.filters.innerHTML = nf ? '<button class="ct-chip" data-f="all" aria-pressed="' + (st.filter === 'all') + '">All</button><button class="ct-chip" data-f="flag" aria-pressed="' + (st.filter === 'flag') + '">Flagged ' + nf + '</button>' : '';
    ui.fcols.hidden = !(nf && st.filter === 'flag');
    ui.fcols.innerHTML = W().flagColors.map(function (c, k) {
      return '<button data-c="' + k + '" style="background:' + c + '" aria-pressed="' + (st.fcol === k) + '" title="Show only ' + W().flagNames[k] + ' flags" aria-label="Show only ' + W().flagNames[k] + ' flags"></button>';
    }).join('');
    scrollToCurrent();
  }
  function scrollToCurrent() { var c = ui.list.querySelector('li.cur'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'nearest' }); }
  function markCurrent() {
    var s = W().state();
    var old = ui.list.querySelector('li.cur'); if (old) { old.classList.remove('cur'); old.removeAttribute('aria-selected'); }
    var nw = ui.list.querySelector('li[data-i="' + s.row + '"]'); if (nw) { nw.classList.add('cur'); nw.setAttribute('aria-selected', 'true'); }
    scrollToCurrent();
  }
  function renderBar(s) {
    s = s || W().state();
    var r = W().rowInfo(s.row);
    ui.where.innerHTML = '<b title="' + esc(r.label) + '">' + esc(r.label) + '</b><span><em>position </em>' + (s.row + 1) + ' of ' + s.rows + '</span>';
    renderTitle();
    renderFlagBtn(r); moveMarker(s); renderTiles(s); renderPicker();
  }
  // the project's name (set in the Pages view) and the save state, as in the top bar there
  function renderTitle() {
    var i = window.BookWorkspace ? BookWorkspace.projectInfo() : {}, p = document.getElementById('ct_proj');
    if (p) { p.textContent = i.title || i.name || 'Unnamed project'; p.classList.toggle('none', !(i.title || i.name)); p.title = 'Name of the project (change it in the Pages tab)'; }
    renderSaveChip();
  }
  function renderSaveChip() {
    var b = document.getElementById('ct_save'); if (!b || !window.BookWorkspace) return;
    var c = BookWorkspace.saveChip(); b.className = c.cls; b.textContent = c.text; b.title = c.title; b.hidden = !c.text;
  }
  /* 0.20.0: how copy 2 is laid on copy 1 (for all pages, remembered on this computer). The alignment stays the same; the picture of copy 2 is
     bent again from the stored movement (a second or two), so switching back and forth does not align anew. */
  function setBend(b) {
    b = BENDS.some(function (x) { return x[0] === b; }) ? b : 'tiles';
    if (b === st.bend) return;
    st.bend = b;
    try { localStorage.setItem(BEND_KEY, b); } catch (e) { /* private mode */ }
    renderBend();
    if (st.on && st.transform === 'tiles') { markStale(); schedule(30); }
  }
  function renderBend() {
    if (!ui || !$('ct_blist')) return;
    BENDS.forEach(function (b) { var r = $('ct_b_' + b[0]); r.setAttribute('aria-checked', String(st.bend === b[0])); r.classList.toggle('on', st.bend === b[0]); });
    var mb = BENDS.filter(function (b) { return b[4] === 'music' && b[0] === st.bend; })[0], mh = $('ct_mhead');
    mh.setAttribute('aria-expanded', String(!!st.music)); $('ct_mbody').hidden = !st.music;
    mh.classList.toggle('on', !!mb);                                                         // (folded while one of its ways is chosen: the heading says which)
    $('ct_mval').textContent = mb && !st.music ? mb[1] : '';
    mh.title = (st.music ? 'Fold away' : 'Show') + ' the two ways for music printed in two impressions (the staff lines in one, the notes and the text in the other)';
    $('ct_mk').checked = st.marks;
    var t = st.lastTiles, m = t && t.marks, n = $('ct_mkn'), note = $('ct_mknote');
    n.textContent = m ? '(' + m.length + ')' : '';
    if (t && t.bend && t.bend !== st.bend && st.bend === 'smooth') { note.hidden = false; note.textContent = 'This page was aligned by an older version: “Smooth bending” needs it aligned again (it is, the next time the page is aligned).'; }
    else if (t && t.bend && t.bend !== st.bend && st.bend === 'staffs') { note.hidden = false; note.textContent = t.staffs === 0 ? 'No staves were found on this page (or not in both copies): it is shown with smooth bending.' : 'This page was aligned by an older version: “Staff lines first” needs it aligned again (it is, the next time the page is aligned).'; }
    else if (t && t.bend === 'staffs' && st.bend === 'staffs') { note.hidden = false; note.textContent = staffsNote(t); }
    else if (t && t.bend && t.bend !== st.bend && st.bend === 'notes') { note.hidden = false; note.textContent = t.notes === 0 ? (t.staffs === 0 ? 'No staves were found on this page: it is shown with smooth bending (without staff lines that is the same).' : 'The notes and the text could not be measured on this page (too little of them): it is shown with smooth bending.') : 'This page was aligned by an older version: “Notes and text first” needs it aligned again (it is, the next time the page is aligned).'; }
    else if (t && t.bend === 'notes' && st.bend === 'notes') { note.hidden = false; note.textContent = notesNote(t, m); }
    else if (m && m.length) { note.hidden = !st.marks; note.textContent = m.length + ' place' + (m.length === 1 ? '' : 's') + ' moved on ' + (m.length === 1 ? 'its' : 'their') + ' own, the largest by about ' + Math.round(m[0][4]) + ' px (at 3000 px page height). Paper that bends sharply (near the binding) can be marked too.'; }
    else if (m) { note.hidden = !st.marks; note.textContent = 'Nothing on this page moved on its own by more than 3 px (at 3000 px page height).'; }
    else note.hidden = true;
  }
  /* a stored alignment made before the chosen way existed (0.22.0: staves; 0.23.0: the notes' bend) is aligned again once */
  function storedTooOld(rs) { return (st.bend === 'staffs' && rs.staffs == null) || (st.bend === 'notes' && rs.notes == null); }
  /* 0.23.0: what "Notes and text first" found: the staff lines against the notes (from the staves, where they were found: the mirror image of
     staffsNote), and the notes and words that moved on their own against the notes' bend (the outlines) */
  function notesNote(t, m) {
    var s = 'Notes and text laid on each other, measured without the staff lines; only the paper’s gentle bending is taken out.';
    var v = (t.staffNotes || []).filter(function (x) { return typeof x === 'number'; }).sort(function (a, b) { return a - b; });
    if (v.length) {
      var md = v[v.length >> 1];
      s += Math.abs(md) < 0.5 ? ' The staff lines stand against the notes as in copy 1 (within half a pixel).' : ' The staff lines of copy 2 stand about ' + Math.abs(md).toFixed(1).replace(/\.0$/, '') + ' px ' + (md > 0 ? 'higher' : 'lower') + ' against the notes than in copy 1 (at 3000 px page height).';
    }
    if (m && st.marks) s += m.length ? ' ' + m.length + ' note' + (m.length === 1 ? ' or word' : 's or words') + ' moved on ' + (m.length === 1 ? 'its' : 'their') + ' own (outlined), the largest by about ' + Math.round(m[0][4]) + ' px.' : ' No note or word moved on its own by more than 3 px.';
    return s;
  }
  /* 0.22.0: what "Staffs first" (0.23.0: "Staff lines first") found: how many staves were laid on each other, and how far the notes and the text stand lower or higher on them in
     copy 2 (the median of the staves; the owner's choice (a): they are not moved on their own, so this shows as a coloured fringe) */
  function staffsNote(t) {
    var n = t.staffs || 0, v = (t.staffNotes || []).filter(function (x) { return typeof x === 'number'; }).sort(function (a, b) { return a - b; });
    var s = n + ' stave' + (n === 1 ? '' : 's') + ' laid on each other; the lines are not bent in pieces.';
    if (!v.length) return s;
    var m = v[v.length >> 1], lo = v[0], hi = v[v.length - 1], px = function (x) { return Math.abs(x).toFixed(1).replace(/\.0$/, ''); };
    if (Math.abs(m) < 0.5 && hi - lo < 1.5) return s + ' Notes and text stand on the staves as in copy 1 (within half a pixel).';
    return s + ' Notes and text stand about ' + px(m) + ' px ' + (m > 0 ? 'lower' : 'higher') + ' on the staves in copy 2 than in copy 1' +
      (v.length > 1 && hi - lo >= 1 ? ' (from staff to staff ' + lo.toFixed(1) + ' to ' + hi.toFixed(1) + ' px, + = lower)' : '') + ', at 3000 px page height; this shows as a red and blue fringe.';
  }
  // the outlines over the picture (in the reference's working pixels, stretched to the picture like the movement map)
  function mkLayer() {
    if (ui.mk) return ui.mk;
    var content = document.querySelector('#pane_main .pane__content'); if (!content) return null;
    ui.mk = el('div', 'ct-mv ct-mk'); ui.mk.setAttribute('aria-hidden', 'true'); ui.mk.hidden = true; content.appendChild(ui.mk);
    return ui.mk;
  }
  function drawMarks() {
    var lay = mkLayer(), t = st.lastTiles, m = t && t.marks, on = !!(st.marks && m && m.length && st.transform === 'tiles' && t.Wr && !st.roughOn);
    renderBend();
    if (!lay) { renderMkNav(false); return; }
    lay.hidden = !on;
    var key = on ? st.mvStamp + '|' + m.length : '';
    if (on && lay.dataset.k !== key) {
      st.mkList = mkOrder(m); st.mkIdx = -1;
      var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), pad = 6, h = '';
      svg.setAttribute('viewBox', '0 0 ' + t.Wr + ' ' + t.Hr); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'ct-mvarrows');
      st.mkList.forEach(function (k, i) {
        var x = k[0] - pad, y = k[1] - pad, w = k[2] - k[0] + 2 * pad, hh = k[3] - k[1] + 2 * pad;
        h += '<g data-i="' + i + '"><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + hh + '" rx="6" fill="none" stroke="#fff" stroke-width="4" vector-effect="non-scaling-stroke" opacity=".9"/>' +
          '<rect class="ln" x="' + x + '" y="' + y + '" width="' + w + '" height="' + hh + '" rx="6" fill="none" stroke="#0a8a3a" stroke-width="2" stroke-dasharray="7 4" vector-effect="non-scaling-stroke"><title>moved on its own by about ' + Math.round(k[4]) + ' px</title></rect></g>';
      });
      svg.innerHTML = h;
      lay.innerHTML = ''; lay.appendChild(svg); lay.dataset.k = key;
    }
    renderMkNav(on);
  }
  // 0.21.0 (owner: a "next difference" button that jumps from outline to outline): ‹ › at the top of the picture, in reading order (line by
  // line, left to right); keys N and Shift+N. Each jump zooms in on the outline (2× to 4×) with the notes and words around it.
  function mkOrder(m) {
    var a = m.map(function (k) { return { k: k, cx: (k[0] + k[2]) / 2, cy: (k[1] + k[3]) / 2, h: k[3] - k[1] }; }).sort(function (p, q) { return p.cy - q.cy; });
    var lines = [], cur = null;
    a.forEach(function (p) {
      if (cur && Math.abs(p.cy - cur.cy) < Math.max(40, 0.6 * Math.max(cur.h, p.h))) cur.items.push(p);
      else { cur = { cy: p.cy, h: p.h, items: [p] }; lines.push(cur); }
    });
    var out = [];
    lines.forEach(function (l) { l.items.sort(function (p, q) { return p.cx - q.cx; }); l.items.forEach(function (p) { out.push(p.k); }); });
    return out;
  }
  function mkNav() {
    if (ui.mknav && ui.mknav.isConnected) return ui.mknav;
    var pane = document.getElementById('pane_main'); if (!pane) return null;
    ui.mknav = el('div', 'ct-mknav'); ui.mknav.id = 'ct_mknav'; ui.mknav.hidden = true;
    ui.mknav.setAttribute('role', 'group'); ui.mknav.setAttribute('aria-label', 'Places that moved on their own');
    ui.mknav.innerHTML = '<button type="button" class="ct-mkb" id="ct_mkprev" title="Previous outline (Shift+N)" aria-label="Previous outline">&#8249;</button>' +
      '<span class="ct-mkpos" id="ct_mkpos" aria-live="polite"></span>' +
      '<button type="button" class="ct-mkb" id="ct_mknext" title="Next outline (N): zooms in on it" aria-label="Next outline">&#8250;</button>';
    pane.appendChild(ui.mknav);
    ui.mknav.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) gotoMark(b.id === 'ct_mknext' ? 1 : -1); });
    return ui.mknav;
  }
  function renderMkNav(on) {
    var nav = on ? mkNav() : ui.mknav; if (!nav) return;
    var n = on && st.mkList ? st.mkList.length : 0;
    nav.hidden = !n;
    if (!n) return;
    $id('ct_mkpos').textContent = st.mkIdx < 0 ? n + ' outline' + (n === 1 ? '' : 's') : 'Outline ' + (st.mkIdx + 1) + ' of ' + n;
    [].forEach.call((ui.mk ? ui.mk.querySelectorAll('g[data-i]') : []), function (g) { g.classList.toggle('cur', +g.dataset.i === st.mkIdx); });
  }
  function gotoMark(dir) {
    var t = st.lastTiles, m = st.mkList;
    if (!m || !m.length || !t || !t.Wr || !ui.mknav || ui.mknav.hidden) return false;
    st.mkIdx = st.mkIdx < 0 ? (dir > 0 ? 0 : m.length - 1) : (st.mkIdx + dir + m.length) % m.length;
    var k = m[st.mkIdx], pad = 30;
    if (window.BCMain) BCMain.showPart(Math.max(0, k[0] - pad) / t.Wr, Math.max(0, k[1] - pad) / t.Hr, Math.min(t.Wr, k[2] + pad) / t.Wr, Math.min(t.Hr, k[3] + pad) / t.Hr);
    renderMkNav(true);
    return true;
  }
  // V15: the tile settings of copy 2 on this page (null = standard); a change aligns the pair again at once
  var PRESETS = { stiff: { main: 8, sub: 2 }, std: null, flex: { main: 8, sub: 4 } };
  function renderTiles(s) {
    if (!ui.tiles) return;
    s = s || W().state();
    ui.tiles.hidden = st.transform !== 'tiles' || !s.pair[1];
    if (ui.tiles.hidden && (st.fly === 'align' || st.tmp === 'align')) { if (st.fly === 'align') st.fly = 'pages'; if (st.tmp === 'align') st.tmp = null; layout(); } else renderRail();
    if (ui.tiles.hidden) return;
    var t = W().tileSetting(s.row, s.pair[1]), cur = !t ? 'std' : (t.main === 8 && t.sub === 2) ? 'stiff' : (t.main === 8 && t.sub === 4) ? 'flex' : 'custom';
    Array.prototype.forEach.call(ui.tiles.querySelectorAll('#ct_tseg button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.tp === cur)); });
    $('ct_tmain').value = t ? t.main : 8; $('ct_tsub').value = t ? t.sub : 3;
    $('ct_alval').textContent = cur === 'std' ? 'Standard' : cur === 'stiff' ? 'Stiffer' : cur === 'flex' ? 'Flexible' : t.main + ' × ' + t.sub;
    $('ct_ralign').title = 'Alignment of this page: how ' + copyName(1) + ' is bent onto ' + copyName(0) + ' (tile settings, movement map, printed area)';
    var looser = t && (t.sub > 3 || t.main > 8);
    $('ct_tnote').textContent = !t ? '' : 'Only for ' + copyName(1) + ' on this page' + (cur === 'custom' ? ' (' + t.main + ' main tiles, ' + t.sub + ' sub-tiles)' : '') + '.' +
      (looser ? ' More flexible settings can also pull real differences into place.' : '');
    if (cur === 'custom') $('ct_tadv').hidden = false;
    renderBend();
  }
  // V16: the movement map layer over the superimposed picture (stretched to the picture like the annotations)
  function mvLayer() {
    if (ui.mv) return ui.mv;
    var content = document.querySelector('#pane_main .pane__content'); if (!content) return null;
    ui.mv = el('div', 'ct-mv'); ui.mv.setAttribute('aria-hidden', 'true'); ui.mv.hidden = true;            // (a box, not a bare canvas: the app styles every canvas directly in a pane)
    ui.mvc = document.createElement('canvas'); ui.mv.appendChild(ui.mvc); content.appendChild(ui.mv);
    return ui.mv;
  }
  // 0.25.0 (owner: "include the movement of whichever mode was chosen"): the map of the way copy 2 is laid on copy 1, whichever it is (before:
  // the tiles only); the legend says which
  var MV_OF = { tiles: 'Shown: what the tiles moved (All tiles).', smooth: 'Shown: what smooth bending moved.', staffs: 'Shown: what laying the staff lines on each other moved.',
    notes: 'Shown: what laying the notes and the text on each other moved.', page: 'Whole page only: no part of copy 2 is moved on its own, so the map stays empty.' };
  function drawMovement() {
    var cvs = mvLayer(), m = st.lastTiles && st.lastTiles.movement, on = !!(st.mvOn && m && st.transform === 'tiles' && !st.roughOn);
    $('ct_mvleg').hidden = !on;
    if (on) $('ct_mvof').textContent = MV_OF[m.of || st.lastTiles.bend || 'tiles'] || '';
    if (!cvs) return;
    cvs.hidden = !on;
    if (!on) return;
    if (cvs.dataset.k !== String(st.mvStamp)) {
      var c = ui.mvc; c.width = m.w; c.height = m.h;
      var x = c.getContext('2d'); x.putImageData(new ImageData(new Uint8ClampedArray(m.pixels), m.w, m.h), 0, 0);
      if (m.hint) { x.strokeStyle = '#c800c8'; x.lineWidth = 2; x.setLineDash([6, 4]); x.strokeRect(m.hint.x * m.w - 3, m.hint.y * m.h - 3, m.hint.w * m.w + 6, m.hint.h * m.h + 6); }
      drawArrows(m);
      cvs.dataset.k = String(st.mvStamp);
    }
  }
  // the arrows: in which direction each part of copy 2 was moved (drawn as lines in the page's own pixels, so they stay sharp when zoomed;
  // the length is exaggerated - a shift of a few pixels would not be visible otherwise)
  function drawArrows(m) {
    if (ui.mva) { ui.mva.remove(); ui.mva = null; }
    var A = m.arrows || []; if (!A.length || !m.W) return;
    var S = m.H / 18, path = '';
    A.forEach(function (a) {
      var d = Math.hypot(a[2], a[3]); if (!(d > 0)) return;
      var L = Math.min(S * 0.85, S * 0.25 + d * S * 0.04), ux = a[2] / d, uy = a[3] / d;
      var x0 = a[0] - ux * L / 2, y0 = a[1] - uy * L / 2, x1 = a[0] + ux * L / 2, y1 = a[1] + uy * L / 2, hd = Math.min(L * 0.4, S * 0.22);
      var hx = x1 - ux * hd, hy = y1 - uy * hd, px = -uy * hd * 0.55, py = ux * hd * 0.55;
      path += 'M' + x0.toFixed(1) + ' ' + y0.toFixed(1) + 'L' + x1.toFixed(1) + ' ' + y1.toFixed(1) +
        'M' + (hx + px).toFixed(1) + ' ' + (hy + py).toFixed(1) + 'L' + x1.toFixed(1) + ' ' + y1.toFixed(1) + 'L' + (hx - px).toFixed(1) + ' ' + (hy - py).toFixed(1);
    });
    var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + m.W + ' ' + m.H); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'ct-mvarrows');
    svg.innerHTML = '<path d="' + path + '" stroke="#fff" stroke-width="3.6" fill="none" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" opacity=".85"/>' +
      '<path d="' + path + '" stroke="#1a1a1a" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>';
    ui.mv.appendChild(svg); ui.mva = svg;
  }
  // V18 (owner 21 Nov: no search among neighbouring pages): when much of the ink has no partner, the two scans may not show the same page
  var MISMATCH = 0.30;
  function showMismatch() {
    var w = $('ct_warn'), t = st.lastTiles;
    if (!t || t.sparse || st.transform !== 'tiles' || !(t.unmatched_tiles > MISMATCH)) { w.hidden = true; renderDot(); return; }
    w.hidden = false; renderDot();
    w.title = 'The two scans may not show the same page: perhaps a page is missing or extra in one copy, and the rows of the grid are out of step here.';
    w.innerHTML = Math.round(t.unmatched_tiles * 100) + ' % of the ink has no partner: not the same page? ' +
      '<span class="ct-warnacts"><button class="ct-tapply" id="ct_warnpages">Go to the pages</button><button class="ct-tadvbtn" id="ct_warnok">Continue</button></span>';
    $('ct_warnpages').onclick = toPages;
    $('ct_warnok').onclick = function () { w.hidden = true; renderDot(); };
  }
  function showHint() {
    var h = $('ct_hint'), m = st.lastTiles && st.lastTiles.movement;
    if (!m || !m.hint || st.transform !== 'tiles') { h.hidden = true; renderDot(); return; }
    h.hidden = false; renderDot();
    h.title = 'Part of this page was moved by about ' + m.hint.px + ' px by the alignment, with a sharp edge: a line or block may have been re-set or shifted here.';
    h.innerHTML = 'Shifted block, about ' + m.hint.px + ' px <button class="ct-hintbtn" id="ct_hintshow" aria-pressed="' + !!st.mvOn + '">' + (st.mvOn ? 'Hide' : 'Show') + '</button>';
    $('ct_hintshow').onclick = function () {                                     // (0.12.0: shows and hides the movement map)
      st.mvOn = !st.mvOn; $('ct_mv').checked = st.mvOn; drawMovement();
      this.textContent = st.mvOn ? 'Hide' : 'Show'; this.setAttribute('aria-pressed', String(st.mvOn));
    };
  }
  // the rough view: copy 2 placed by the whole-page step only; switching back shows the fine result again (kept, not computed again)
  async function showRough(on) {
    st.roughOn = on; drawMovement();
    if (!st.fineImg || st.transform !== 'tiles') return;
    var my = st.token;
    if (!on) { if (window.BCPaneView) BCPaneView.next(BCPaneView.get()); E.compare.show_aligned(st.fineNames, st.fineImg); drawMovement(); return; }   // (0.25.0: the panels stay where they are)
    setBusy('Placing copy 2 by the whole-page step only …');
    try {
      var r = await serial(function () { return eng && eng.ready ? eng.e.roughColor() : null; });
      if (my !== st.token || !st.roughOn) return;
      if (r) { if (window.BCPaneView) BCPaneView.next(BCPaneView.get()); E.compare.show_aligned(st.fineNames, new ImageData(new Uint8ClampedArray(r.pixels), r.w, r.h)); }
    } catch (e) { note('The rough view could not be shown (' + ((e && e.message) || e) + ').'); st.roughOn = false; }
    setBusy(null); drawMovement();
  }
  function setTiles(t) {
    var s = W().state(); if (!s.pair[1]) return;
    W().setTileSetting(s.row, s.pair[1], t);
    renderTiles(s); markStale(); schedule(60);
  }
  function render() {
    var s = W().state();
    renderCopies(s); renderList(); renderBar(s); renderMap(s); renderView(); layout(); renderExCard();
  }

  /* ---------------------------------------------------------------- the examples project (0.11.0, js/examples.js): a card per example */
  var exHidden = {};
  // 0.13.0: the note stands in the left panel (0.19.0: at the top of its fly-out), so that it never covers the picture; it has one "Try it" button
  function renderExCard() {
    var card = document.getElementById('ct_excard');
    var X = window.BCExamples, s = st.on && W().examples() ? W().state() : null, ex = s && X && X.list[s.row];
    if (!ex || exHidden[s.row]) { if (card) card.hidden = true; return; }
    if (!card) {
      card = el('div', 'ct-excard'); card.id = 'ct_excard'; card.setAttribute('role', 'note');
      ui.fly.insertBefore(card, ui.fly.firstChild);                                          // (0.19.0: at the top of the fly-out that is open)
      card.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-ex]'); if (!b) return;
        var a = b.dataset.ex;
        if (a === 'close') { exHidden[W().state().row] = true; renderExCard(); }
        else if (a === 'next') stepPage(1);
        else if (a === 'own') { toPages(); BookWorkspace.startAction('new'); }
        else if (a === 'try') exampleAction(b.dataset.act);
      });
    }
    var n = X.list.length, last = s.row >= n - 1, t = ex.tryit;
    var sq = function (c) { return '<span class="sq" style="background:' + c + '"></span>'; };
    card.innerHTML = '<button class="x" data-ex="close" aria-label="Close this note" title="Close this note">&times;</button>' +
      '<div class="k">Example ' + (s.row + 1) + ' of ' + n + '</div><h4>' + esc(ex.title) + '</h4><p>' + esc(ex.text) + '</p>' +
      (ex.welcome ? '<p class="leg">' + sq(DIFF_COLOR_1) + ' only in copy A &nbsp; ' + sq(DIFF_COLOR_2) + ' only in copy B &nbsp; ' + sq('#2a1a24') + ' in both</p>' +
        '<p>Page Down (or the arrow › at the bottom of this panel) goes to the next example. The “?” at the top explains the rest.</p>' : '') +
      (t ? '<button class="ct-btn pri ct-extry" data-ex="try" data-act="' + esc(t.act) + '">' + esc(t.act === 'rough' && st.roughOn && t.back ? t.back : t.label) + '</button>' : '') +
      '<div class="acts">' + (last ? '' : '<button class="ct-btn' + (t ? '' : ' pri') + '" data-ex="next">Next example &#8250;</button>') +
      '<button class="ct-btn" data-ex="own">Start your own project</button></div>' +
      (ex.welcome ? '<small>' + esc(X.credit) + '</small>' : '');
    card.hidden = false;
  }
  // the "Try it" of an example (js/examples.js): it shows one ability on the page on screen
  function exampleAction(act) {
    if (act === 'toggle') setView(1);
    else if (act === 'movement') { setView(0); setFly('align'); st.mvOn = true; $('ct_mv').checked = true; drawMovement(); var hb = $('ct_hintshow'); if (hb) { hb.textContent = 'Hide'; hb.setAttribute('aria-pressed', 'true'); } }
    else if (act === 'sidebyside') {
      setView(3);
      setTimeout(function () {
        var zb = [].filter.call(document.querySelectorAll('#compare_container .pane__btn[title="Zoom in"]'), function (b) { return b.offsetParent; })[0];
        if (zb) { zb.click(); zb.click(); }
      }, 250);
    }
    else if (act === 'rough') { setView(0); showRough(!st.roughOn).then(renderExCard); renderExCard(); }
    else if (act === 'pages') toPages();
  }

  /* ---------------------------------------------------------------- flags */
  function renderFlagBtn() { /* (0.18.0: no flag button any more) */ }
  function setFlag(row, c) {
    var before = W().rowInfo(row).flag;
    W().setFlag(row, c);
    var lbl = W().rowInfo(row).label;
    note(c == null ? 'Flag removed from ' + lbl + '.' : (before == null ? lbl + ' flagged.' : 'Flag colour changed.'));
    renderList(); renderFlagBtn(W().rowInfo(row)); renderMap();
  }
  function toggleFlag() {
    var s = W().state();
    setFlag(s.row, W().rowInfo(s.row).flag == null ? 0 : null);
  }
  function openPalette(row, x, y) {
    var r = W().rowInfo(row), cur = r.flag;
    st.palRow = row;
    ui.pal.innerHTML = '<div class="hd">' + (cur != null ? 'Flag of ' : 'Flag ') + esc(r.label) + '</div><div class="cols">' + W().flagColors.map(function (c, k) {
      return '<button role="menuitemradio" data-c="' + k + '" style="background:' + c + '" aria-checked="' + (cur === k) + '" aria-pressed="' + (cur === k) + '" title="' + W().flagNames[k] + '" aria-label="Colour ' + W().flagNames[k] + '"></button>';
    }).join('') + '</div>' + (cur != null ? '<button class="rm" role="menuitem" data-rm="1">Remove flag</button>' : '');
    ui.pal.hidden = false;
    var w = ui.pal.offsetWidth, h = ui.pal.offsetHeight;
    ui.pal.style.left = Math.max(4, Math.min(x, window.innerWidth - w - 4)) + 'px';
    ui.pal.style.top = Math.max(4, Math.min(y, window.innerHeight - h - 4)) + 'px';
    var first = ui.pal.querySelector('button[aria-pressed="true"]') || ui.pal.querySelector('button'); if (first) first.focus();
  }
  function closePalette() { if (ui.pal) ui.pal.hidden = true; if (st) st.palRow = null; }

  /* ---------------------------------------------------------------- the book map */
  var tipRow = -1, tipTimer = 0, tipTok = 0;
  function renderPin() {
    ui.map.classList.toggle('pinned', st.pin && st.on);
    ui.pin.setAttribute('aria-pressed', st.pin ? 'true' : 'false');
    var t = st.pin ? 'Let the book map close again' : 'Keep the book map open';
    ui.pin.title = t; ui.pin.setAttribute('aria-label', t);
  }
  // The map is drawn in real pixels (one unit = one pixel across), so ticks keep the same thickness for 20 pages or for 544.
  var mapW = 0;
  function mapX(i, n, w) { return (i + 0.5) * w / n; }
  function renderMap(s) {
    s = s || W().state();
    var n = Math.max(1, s.rows), w = ui.svg.getBoundingClientRect().width || 800, slot = w / n;
    var gt = Math.min(Math.max(slot * 0.7, 1.5), 4), ft = Math.min(Math.max(slot * 0.9, 2.5), 6);
    var gaps = '', flags = '', rows = [], fl = 0;
    mapW = w;
    for (var i = 0; i < s.rows; i++) {
      var r = W().rowInfo(i), cx = mapX(i, n, w);
      if (!r.skip && !(r.a && r.b)) gaps += '<rect class="mgap" x="' + (cx - gt / 2).toFixed(2) + '" y="3" width="' + gt.toFixed(2) + '" height="6"/>';
      if (r.flag != null) { flags += '<rect x="' + (cx - ft / 2).toFixed(2) + '" y="0" width="' + ft.toFixed(2) + '" height="12" style="fill:' + W().flagColors[r.flag] + '"/>'; fl++; }
    }
    ui.svg.setAttribute('viewBox', '0 0 ' + w.toFixed(2) + ' 12');
    ui.svg.innerHTML = '<rect class="mtrack" x="0" y="0" width="' + w.toFixed(2) + '" height="12"/>' + gaps +
      '<rect class="mcur" id="ct_mapcur" x="' + (mapX(s.row, n, w) - (ft + 6) / 2).toFixed(2) + '" y="0" width="' + (ft + 6).toFixed(2) + '" height="12"/>' + flags;
    document.getElementById('ct_mapleg').innerHTML = '<span><i class="lg-gap"></i>no page in one copy</span><span><i class="lg-flag"></i>flag</span><span><i class="lg-cur"></i>this page</span>';
  }
  function moveMarker(s) {
    var c = document.getElementById('ct_mapcur'); if (!c) return;
    s = s || W().state();
    var n = Math.max(1, s.rows), wd = +c.getAttribute('width');
    c.setAttribute('x', (mapX(s.row, n, mapW || 800) - wd / 2).toFixed(2));
  }
  function mapRow(e) {
    var r = ui.svg.getBoundingClientRect(), n = W().state().rows;
    return Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left) / r.width * n)));
  }
  function nearestRow(i) {                                                                   // with "skip" on, a click lands on the nearest page both copies have
    var n = W().state().rows;
    if (!st.skip || comparable(i)) return i;
    for (var d = 1; d < n; d++) { if (i - d >= 0 && comparable(i - d)) return i - d; if (i + d < n && comparable(i + d)) return i + d; }
    return i;
  }
  function showTip(e) {
    var s = W().state(), i = mapRow(e), box = ui.map.getBoundingClientRect(), x = e.clientX - box.left;
    if (i !== tipRow) {
      tipRow = i; var tok = ++tipTok, r = W().rowInfo(i), names = {};
      s.copies.forEach(function (c) { names[c.id] = c.name; });
      var status = r.skip ? 'Not compared' : r.flag != null ? 'Flagged (' + W().flagNames[r.flag] + ')' : (!r.a && !r.b) ? 'No page in either copy' : !r.a ? 'No page in ' + esc(names[s.pair[0]] || 'copy 1') : !r.b ? 'No page in ' + esc(names[s.pair[1]] || 'copy 2') : (i + 1) + ' of ' + s.rows;
      ui.tip.innerHTML = '<div class="tp"><span class="ph">…</span></div><b>' + esc(r.label) + '</b><small>' + status + '</small>';
      clearTimeout(tipTimer);
      tipTimer = setTimeout(function () {                                                    // a picture only when the pointer rests (sweeping over the map loads nothing)
        W().thumb(i).then(function (t) {
          if (tok !== tipTok) return;
          var tp = ui.tip.querySelector('.tp'); if (!tp) return;
          tp.innerHTML = t.url ? '<img alt="" src="' + t.url + '">' : '<span class="ph">' + (t.none ? 'No page' : esc(t.err || 'Not available')) + '</span>';
        });
      }, 140);
    }
    ui.tip.hidden = false;
    ui.tip.style.left = Math.max(4, Math.min(box.width - ui.tip.offsetWidth - 4, x - ui.tip.offsetWidth / 2)) + 'px';
    ui.hov.style.display = 'block'; ui.hov.style.left = x + 'px';
  }
  function hideTip() { tipRow = -1; tipTok++; clearTimeout(tipTimer); ui.tip.hidden = true; ui.hov.style.display = 'none'; }
  function note(msg) { toast(msg); }
  // short messages ("Page 11 flagged.", "This is the last page to compare.") appear for a moment at the bottom of the pictures
  function toast(msg) {
    if (!msg) return;
    ui.toast.textContent = msg; ui.toast.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(function () { ui.toast.hidden = true; }, 2600);
  }
  function setFocus(on) {
    on = !!on; if (st.focus === on || !st.on) return;
    st.focus = on; closePalette(); hideTip();
    layout();
    window.requestAnimationFrame(function () { window.dispatchEvent(new Event('resize')); });   // the pictures got more (or less) room
    if (on) { ui.leave.focus(); toast('Focus mode. Press Esc to leave it.'); }
    else document.getElementById('ct_focusbtn').focus();
  }
  function setBusy(msg, bad, acts) {
    ui.busy.hidden = !msg;
    document.getElementById('ct_busytxt').textContent = msg || '';
    document.getElementById('ct_spin').hidden = !!bad;
    ui.busy.classList.toggle('bad', !!bad);
    var a = document.getElementById('ct_busyacts'); a.innerHTML = '';
    (acts || []).forEach(function (x) { var b = el('button', 'ct-btn', esc(x[0])); b.onclick = x[1]; a.appendChild(b); });
  }
  function markStale() { st.stale = true; ui.rc.classList.add('ct-stale'); if (window.CompareBox) CompareBox.refresh(); if (ui.busy.classList.contains('bad')) setBusy(null); if (ui.mv) ui.mv.hidden = true; var h = document.getElementById('ct_hint'); if (h) h.hidden = true; var w = document.getElementById('ct_warn'); if (w) w.hidden = true; }   // a new wish makes an old message obsolete
  function clearStale() { st.stale = false; ui.rc.classList.remove('ct-stale', 'ct-blank'); }
  // another project (0.12.0, owner): the pictures of the old one are not shown, not even dimmed, until the first page of the new one is ready
  function forget() { st.shown = null; st.lastTiles = null; if (typeof bent !== 'undefined') bent.clear(); st.fineKey = null; st.fineRs = null; if (ui) { ui.rc.classList.add('ct-blank'); foldMenus(); } }       // a project is opened or started


  /* ---------------------------------------------------------------- the views (left panel, 0.14.0) */
  var VIEWS = [['diff', 'Superimposed'], ['toggle', 'Toggle'], ['topbottom', 'Top and bottom'], ['leftright', 'Left and right'], ['onlyimage1', 'Copy 1'], ['onlyimage2', 'Copy 2']];
  function viewIndex() { var m = E && E.action_bar ? E.action_bar.MODE : 'diff'; for (var i = 0; i < VIEWS.length; i++) if (VIEWS[i][0] === m) return i; return 0; }
  function copyName(slot) {
    var s = W().state(), n = '';
    s.copies.forEach(function (c) { if (c.id === s.pair[slot]) n = c.name; });
    return n;
  }
  // The two squares of the colour button (as in Photoshop): the one in front is copy 1, the one behind copy 2, in the colours chosen now
  function squaresSvg() {
    var c1 = '#0046c8', c2 = '#e60000'; try { c1 = DIFF_COLOR_1; c2 = DIFF_COLOR_2; } catch (e) { /* viz.js not loaded */ }
    return '<svg viewBox="0 0 22 18" width="22" height="18" aria-hidden="true"><rect x="8" y="5" width="12" height="12" rx="2" fill="' + c2 + '" stroke="#fff" stroke-width="1.5"/><rect x="2" y="1" width="12" height="12" rx="2" fill="' + c1 + '" stroke="#fff" stroke-width="1.5"/></svg>';
  }
  var SUN_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M12.5 11.5v-1.2M12.5 18.7v-1.2M9 14.5H7.8M17.2 14.5H16M10 12l-.8-.8M15.8 17.8l-.8-.8M10 17l-.8.8M15.8 11.2l-.8.8"/><circle cx="12.5" cy="14.5" r="1.6"/></svg>';
  // the options of each view, unfolded under its name when it is chosen (the same as in the teal bar before; the Copy 2 switch and the
  // note of the Copy 1 view are the elements of js/panes.js, moved here)
  function viewOptions(id) {
    if (id === 'diff') return '<div class="ct-vbtns"><button type="button" class="ct-obtn" id="ct_colors" title="The colours of copy 1 (in front) and copy 2 (behind). Click to choose others.">' + squaresSvg() + '<span>Colours</span></button>' +
      '<button type="button" class="ct-obtn" id="ct_paper" title="Paper still tinted in a copy’s colour? Make the paper of one copy whiter (only the picture on screen changes)">' + SUN_SVG + '<span>Paper</span></button></div>';
    if (id === 'toggle') return '<div class="ct-seg" id="ct_speed" role="group" aria-label="Speed of the toggle"><button type="button" data-sp="1">Slow</button><button type="button" data-sp="2">Normal</button><button type="button" data-sp="4">Fast</button></div>';
    // 0.24.0 (owner): Aligned | Original scan for copy 2 here too (the switch of the Copy 2 view, moved to the view that is chosen: renderView)
    if (id === 'topbottom') return '<p class="ct-vnote">Copy 1 above, copy 2 below.</p><div class="ct-o2slot"></div>';
    if (id === 'leftright') return '<p class="ct-vnote">Copy 1 on the left, copy 2 on the right.</p><div class="ct-o2slot"></div>';
    return '';
  }
  function buildViews() {
    var h = '';
    VIEWS.forEach(function (v, i) {
      h += '<div class="ct-vitem" data-i="' + i + '"><button type="button" class="ct-vrow" role="radio" aria-checked="false" data-i="' + i + '" id="ct_v_' + v[0] + '"><span class="ct-radio" aria-hidden="true"></span><span class="nm">' + esc(v[1]) + '</span><span class="k" title="Key ' + (i + 1) + '">' + (i + 1) + '</span></button>' +
        '<div class="ct-vopt"><div class="ct-vopt-in" id="ct_vo_' + v[0] + '">' + viewOptions(v[0]) + '</div></div></div>';
    });
    ui.vlist.innerHTML = h;
    var o1 = document.getElementById('o1_note'), o2 = document.getElementById('o2_switch');
    if (o1) { o1.textContent = 'Copy 1 is shown as it was scanned: copy 2 is aligned onto it, copy 1 is never changed.'; o1.removeAttribute('title'); document.getElementById('ct_vo_onlyimage1').appendChild(o1); }
    if (o2) { var sl = document.createElement('div'); sl.className = 'ct-o2slot'; document.getElementById('ct_vo_onlyimage2').appendChild(sl); sl.appendChild(o2); }
  }
  function renderSpeed() {
    var a = document.querySelector('#toggle button.mdc-tab.active'), sp = a ? a.dataset.speed : '2';
    [].forEach.call(document.querySelectorAll('#ct_speed button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.sp === sp)); });
  }
  function renderLink() {
    var on = !window.BCLink || BCLink.linked();
    ui.link.setAttribute('aria-pressed', String(on)); ui.link.classList.toggle('off', !on);
    ui.link.title = on ? 'On: zooming or moving one panel zooms and moves the others too. Click to let every panel zoom and move on its own.' : 'Off: every panel zooms and moves on its own. Click to zoom and move them together again.';
  }
  function renderView() {
    if (!ui || !ui.vlist || !st.on) return;
    var cur = viewIndex();
    ui.vval.textContent = VIEWS[cur][1];
    [].forEach.call(ui.vlist.querySelectorAll('.ct-vitem'), function (it) {
      var on = +it.dataset.i === cur, b = it.querySelector('.ct-vrow');
      it.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1;
    });
    var o2 = document.getElementById('o2_switch'), slot = document.querySelector('#ct_vo_' + VIEWS[cur][0] + ' .ct-o2slot');
    if (o2 && slot && o2.parentNode !== slot) slot.appendChild(o2);                         // (one switch for the three views where copy 2 stands alone)
    var t4 = document.getElementById('ct_v_onlyimage1'), t5 = document.getElementById('ct_v_onlyimage2');
    if (t4) t4.title = copyName(0); if (t5) t5.title = copyName(1);
    renderSpeed(); renderLink(); renderRail();
  }
  function closeView() { /* (0.12.0's view bubble in the teal bar is gone: nothing to fold away) */ }
  function openViews(open) { setFly(open ? 'view' : st.fly === 'view' ? null : st.fly); }
  // 0.15.0 (owner): when a project is opened or a new one is started, the View and the Alignment sections are folded
  // 0.15.0 (owner): when a project is opened or a new one is started, the menus are folded (0.19.0: the page list is the fly-out that is open)
  function foldMenus() { if (ui && ui.fly) setFly('pages'); }
  function $id(i) { return document.getElementById(i); }
  function setView(i, says) {
    var v = VIEWS[i]; if (!v || !E) return;
    E.compare.visualisation_select.MDCSelect.setValue(v[0]);                                // the base app reacts to this menu (hidden in the Compare tab)
    renderView();
    if (says && st.focus) toast('View: ' + v[1]);
  }
  function wireViews() {
    buildViews();
    ui.vlist.addEventListener('click', function (e) {
      var b = e.target.closest('.ct-vrow'); if (b) { setView(+b.dataset.i); return; }
      var sp = e.target.closest('#ct_speed button[data-sp]');
      if (sp) { var t = document.querySelector('#toggle button.mdc-tab[data-speed="' + sp.dataset.sp + '"]'); if (t) t.click(); renderSpeed(); return; }
      if (e.target.closest('#ct_colors')) { document.dispatchEvent(new CustomEvent('opendiffcolors')); return; }
      if (e.target.closest('#ct_paper')) { paperDialog(); return; }
    });
    ui.vlist.addEventListener('keydown', function (e) {                                       // a group of radio buttons: the arrow keys choose
      if (!e.target.closest('.ct-vrow')) return;
      var d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
      var i = (viewIndex() + d + VIEWS.length) % VIEWS.length; setView(i);
      var b = ui.vlist.querySelector('.ct-vrow[data-i="' + i + '"]'); if (b) b.focus();
      e.preventDefault(); e.stopPropagation();
    });
    ui.link.onclick = function () { if (window.BCLink) BCLink.toggle(); renderLink(); };
    document.addEventListener('linkchange', renderLink);
    document.addEventListener('modechange', renderView);
    document.addEventListener('diffcolorschange', function () { var c = document.getElementById('ct_colors'); if (c) c.querySelector('svg').outerHTML = squaresSvg(); });
    // 0.16.0 (owner): in the Toggle view the name of the copy on screen lights up (instead of a label over the picture)
    document.addEventListener('togglechange', function (e) {
      if (!ui || !ui.side) return;
      var n = st.on && VIEWS[viewIndex()][0] === 'toggle' ? e.detail : 0, c1 = ui.side.querySelector('.ct-copy.c1'), c2 = ui.side.querySelector('.ct-copy.c2');
      ui.side.classList.toggle('ct-toggling', !!n);
      if (c1) c1.classList.toggle('lit', n === 1);
      if (c2) c2.classList.toggle('lit', n === 2);
    });
  }

  /* ---------------------------------------------------------------- moving around */
  function comparable(i) { var r = W().rowInfo(i); return r.a && r.b && !r.skip; }
  function goRow(i) {
    var s = W().state();
    if (i === s.row && !st.stale) return;
    closePalette(); W().setRow(i); markCurrent(); renderBar(); markStale(); schedule(350); renderExCard();
    if (st.focus) { var r = W().rowInfo(i); toast(r.label + ' · position ' + (i + 1) + ' of ' + s.rows + (r.flag != null ? ' · flagged' : '')); }
  }
  function stepPage(dir) {
    st.dir = dir < 0 ? -1 : 1;
    var s = W().state(), i = s.row + dir;
    while (i >= 0 && i < s.rows && st.skip && !comparable(i)) i += dir;
    if (i < 0 || i >= s.rows) return note(dir > 0 ? 'This is the last page to compare.' : 'This is the first page to compare.');
    goRow(i);
  }
  function afterCopies() { var s = W().state(); renderCopies(s); renderList(); renderMap(s); renderTiles(s); markStale(); schedule(350); }
  function stepCopy(slot, dir) {
    var s = W().state(), n = s.copies.length; if (n < 2) return;
    var other = s.pair[1 - slot], idx = -1;
    s.copies.forEach(function (c, i) { if (c.id === s.pair[slot]) idx = i; });
    for (var k = 1; k <= n; k++) {
      var c = s.copies[(idx + dir * k + n * k) % n];
      if (c.id !== other) { W().setCopy(slot, c.id); break; }
    }
    afterCopies();
  }
  function onKey(e) {
    if (!st.on || e.ctrlKey || e.metaKey || e.altKey) return;
    var ws = document.getElementById('ws'); if (ws && !ws.hidden) return;                    // the Pages view is on top
    if (document.querySelector('.mdc-dialog--open')) return;
    if (window.Findings && Findings.isOpen()) return;                                       // (it has its own keys)
    if (e.key === 'Escape' && !ui.pal.hidden) { closePalette(); if (ui.list) ui.list.focus(); e.preventDefault(); return; }
    if (e.key === 'Escape' && st.pickSlot != null) { closePicker(); e.preventDefault(); return; }                 // (0.21.0: the list of copies)
    var t = e.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || (t && t.isContentEditable)) return;
    if (window.Findings && Findings.key(e)) { e.preventDefault(); return; }
    if (window.CompareAnnot && CompareAnnot.key(e)) { e.preventDefault(); return; }
    if (e.key === 'Escape' && st.focus) { setFocus(false); e.preventDefault(); return; }
    if (e.key === 'f' || e.key === 'F') { if (e.shiftKey) return; closePalette(); toggleFlag(); }
    else if (e.key === 'n' || e.key === 'N') { if (!gotoMark(e.shiftKey ? -1 : 1)) return; }       // 0.21.0: the next (Shift: previous) outline
    else if (e.key === 'PageDown') stepPage(1);                                              // (the arrow keys are left alone: they move the picture)
    else if (e.key === 'PageUp') stepPage(-1);
    else if (/^[1-6]$/.test(e.key) && !e.shiftKey) setView(+e.key - 1, true);
    else if (e.key === ',') stepCopy(1, -1);                                                 // previous / next copy as copy 2 (item 6a)
    else if (e.key === '.') stepCopy(1, 1);
    else return;
    e.preventDefault();
  }

  // "?" in the top bar (item 4): how the tab works, with all its keys (they used to stand at the bottom of the left panel)
  function helpDialog() {
    var k = function (t) { return '<kbd>' + t + '</kbd>'; };
    W().modal('<h3>The Compare tab</h3>' +
      '<p>Copy 2 is moved and bent onto copy 1, page by page. Ink that is in both copies turns dark; ink that is only in one copy keeps that copy’s colour.</p>' +
      '<table class="ct-keytbl"><tbody>' +
      '<tr><td>' + k('Page Down') + ' ' + k('Page Up') + '</td><td>next / previous page</td></tr>' +
      '<tr><td>' + k('1') + ' … ' + k('6') + '</td><td>view: 1 Superimposed, 2 Toggle, 3 Top and bottom, 4 Left and right, 5 Copy 1, 6 Copy 2</td></tr>' +
      '<tr><td>' + k(',') + ' ' + k('.') + '</td><td>previous / next copy as copy 2</td></tr>' +
      '<tr><td>' + k('F') + '</td><td>flag this page (or take the flag away); the right mouse button on a page in the list chooses the colour</td></tr>' +
      '<tr><td>' + k('M') + '</td><td>mark the place under the pointer and show it in every copy (Findings)</td></tr>' +
      '<tr><td>arrow keys</td><td>move the picture (click the picture first)</td></tr>' +
      '<tr><td>mouse wheel</td><td>zoom in and out</td></tr>' +
      '<tr><td>' + k('N') + ' / ' + k('Shift') + '+' + k('N') + '</td><td>next / previous outline of a place that moved on its own (zooms in on it; also ‹ › at the top of the picture)</td></tr>' +
      '<tr><td>double-click on the picture</td><td>zoom in on that place (twice as large); with ' + k('Shift') + ' out again</td></tr>' +
      '<tr><td>' + k('Delete') + '</td><td>delete the selected annotation</td></tr>' +
      '<tr><td>' + k('Esc') + '</td><td>let go of an annotation</td></tr>' +
      '</tbody></table>' +
      '<ul><li><b>Left side:</b> a narrow rail with copy 1 and copy 2 (resting the pointer on one, or a click, shows all copies to choose from) and three icons, <b>View</b>, <b>Alignment</b> and <b>Pages</b>. Each opens its menu beside the rail, one at a time. A menu opened with a click stays until its icon or its × is clicked, and the pictures slide aside to make room for it; one opened by resting the pointer on its icon lies over the left edge of the pictures and closes again when the pointer leaves it. The width of the menu can be dragged at its edge. <b>View</b>: the six views (the chosen one is highlighted) and the options of the chosen one (colours and paper of the Superimposed view, speed of the Toggle, Aligned / Original scan of copy 2 in the views Top and bottom, Left and right and Copy 2), and <b>Zoom and move all panels together</b> (the link; crossed out when every panel zooms and moves on its own). <b>Pages</b>: the list of pages with its search box. At the bottom of the rail: the previous and next page; a click on the page name opens the list of pages. The slim strip beside the rail folds the whole side away; folded, resting the pointer on the strip brings it out over the pictures, and a click unfolds it again.</li>' +
      '<li><b>Names of the copies:</b> short names (up to eight letters) in the coloured squares of the rail. A short name is set in the Pages tab: click the small name in the heading of the copy (or right mouse button on it → Short name …); left empty, the first eight letters of the name are shown.</li>' +
      '<li><b>Copy 1 and copy 2</b> can be shown in two small panels beside the superimposed picture: the strip at the right edge opens them.</li>' +
      '<li><b>Toggle view:</b> the name of the copy that is on screen lights up.</li>' +
      '<li>The arrows and keys for the next and previous page <b>skip the pages that one of the two copies lacks</b>; the list shows them in grey.</li>' +
      '<li><b>Copy 2 view</b> (key 6), <b>Top and bottom</b> and <b>Left and right</b>: <b>Aligned</b> shows copy 2 as the alignment moved it, <b>Original scan</b> as it was scanned. Copy 1 is never changed.</li>' +
      '<li><b>Laying copy 2 on copy 1</b> (Alignment, for all pages): <b>All tiles</b> (standard) takes out the paper’s bending and small shifts; a word or a note that moved by less than about half a millimetre can be pulled into place with them. <b>Smooth bending</b> takes out only the paper’s smooth bending, so a word, a note or a line that moved on its own shows doubled in red and blue. <b>Whole page only</b> (the older Perspective view) straightens copy 2 as a whole: every shift shows, and every bend of the paper too. These three are for any print. For <b>music printed in two impressions</b> (the staff lines in one, the notes, the text and everything else in the other, in either order) there are two more, in their own sub-menu (folded when the program starts, a click on its heading opens it): <b>Staff lines first</b> lays the staff lines on each other and bends each staff only as a whole, so the lines stay straight and a note or a word that stands differently on its staff shows doubled (a page without staves is shown with smooth bending); <b>Notes and text first</b> lays the notes and the text on each other, measured without the staff lines and with only the paper’s gentle bending taken out, so the staff lines show doubled where the staff impression sits differently, and a note or a word that moved on its own shows doubled and is outlined. A page aligned by an older version is aligned again the first time it is shown with one of these two. Switching does not align again.</li>' +
      '<li><b>Mark what moved on its own</b> (Alignment): green dashed outlines around the places where the fine alignment moved something more than the paper bends (more than about 3 px at 3000 px page height). Look at them with Smooth bending. A sharply curved page near the binding can be marked too.</li>' +
      '<li><b>Movement map</b> (Alignment) colours the parts of copy 2 that the way chosen for laying copy 2 on copy 1 moved beyond placing the whole page, with arrows for the direction (empty with Whole page only).</li>' +
      '<li><b>Alignment of this page</b> (Alignment): Stiffer / Standard / Flexible sets how small the pieces of copy 2 may be that move on their own (Advanced: 1 to 16 main tiles; 1 = the whole page only); the movement map shows what moved; “Printed area” shows the area that is aligned, and its corners and sides can be dragged (the eye in front of them shows or hides them).</li>' +
      '<li><b>Export</b> (⋮ menu): the pictures are named after the copies, the page and the view, and the file itself records the copies (copy 1 and copy 2, with their scans and colours), the view and how copy 2 was aligned. “Caption strip under the pictures” adds the same as a white strip under each exported picture.</li>' +
      '<li><b>Annotations:</b> the pen button in the zoom column of the superimposed picture (above the ▲ arrow) unfolds the tools: circle, rectangle, text note, colour, and the eye that hides all annotations.</li>' +
      '</ul>' +
      // B5: what the comparison cannot show (owner 18 Nov / 21 Nov; was at the bottom of the left panel)
      '<details class="ct-help" id="ct_help"><summary>What the comparison cannot show</summary><ul>' +
      '<li><b>Lighter inks.</b> Only dark ink takes part in the alignment and in the differences. Red print (staves, rubrics, initials) and other light colours are not looked at: a difference that exists only in red ink cannot be seen here. Look at the two scans side by side for those.</li>' +
      '<li><b>Small shifts.</b> The fine alignment bends small parts of the page onto each other. A line, a note or a block moved by a few pixels (up to about one staff space) is pulled into place and does not show as a difference. The movement map shows where the alignment moved something; a sharp shift of about 15 px or more is pointed out. Shifts of a few pixels cannot be detected at all.</li>' +
      '<li><b>Tile settings.</b> “Flexible” can pull real differences into place; “Stiffer” is safer but shows more differences that are only paper and scanning.</li>' +
      '<li><b>Pages with almost no ink</b> (title pages, blank pages) are placed by the whole-page step only.</li>' +
      '<li><b>Outside the printed area</b> set by hand nothing is aligned; there the picture only follows the nearest aligned parts.</li>' +
      '<li><b>Paper and scanning</b> (stains, show-through, pencil, a curved page, a dark binding edge) can show as differences. A photo taken at a slant is straightened as a whole first; a wrong page in one copy shows as a page full of differences (more than 30 % of the ink without partner is pointed out).</li>' +
      '</ul><button type="button" class="ct-helphide" onclick="this.parentNode.open = false">&#9652; Hide this note</button></details>' +
      '<div class="acts"><button class="ws-tb primary" data-close>Got it</button></div>');
  }

  /* ---------------------------------------------------------------- aligning */
  function schedule(ms) { clearTimeout(st.timer); st.timer = setTimeout(align, ms); }
  // The background helper for the tile alignment. One job at a time (a job that is no longer wanted when its turn comes is skipped);
  // the reference page (copy 1) is kept, so changing copy 2 does not prepare it again. A helper that failed, or has done many pages,
  // is replaced: OpenCV.js keeps some memory after a failed step (A5), and a fresh helper gives all of it back.
  var eng = null, chain = Promise.resolve(), MAX_JOBS = 40;
  function serial(fn) { var p = chain.then(fn, fn); chain = p.catch(function () { }); return p; }
  function newEngine() { return { e: AlignEngine.create(), ref: null, jobs: 0, ready: false }; }
  function dropEngine() { if (eng) { try { eng.e.terminate(); } catch (x) { /* ignore */ } } eng = null; }
  // item 33: the helper is started while the Pages view is still open, so that the first comparison does not wait for it
  function preload() {
    if (eng || !window.AlignEngine || !AlignEngine.supported()) return;
    var g = eng = { e: AlignEngine.create(), ref: null, jobs: 0, ready: false };
    g.loading = g.e.init().then(function () { g.ready = true; g.loading = null; }, function () { g.loading = null; if (eng === g) dropEngine(); });
  }
  // Stored alignments (V10): the movement of every pair that has been aligned is kept in the project file (0.12.0: a pair with the reference
  // copy; 0.14.0, owner: every pair, so that going back to a page, or to a pair seen before, shows it at once instead of aligning it again).
  // When it is there and still fits, the page is shown from it. Without a project file (the examples, a project not saved yet) the last few
  // pairs are kept in memory. The next page in the direction of travel is prepared meanwhile by a second helper (D2).
  async function storeKey(d) {
    if (!d.ids || !window.BCResults || !BCResults.available()) return null;
    return { c0: d.ids[0], k0: d.keys[0], c1: d.ids[1], k1: d.keys[1], i0: await BCResults.fileInfo(d.files[0]), i1: await BCResults.fileInfo(d.files[1]), tiles: d.tiles || null, quad: d.quad || null };
  }
  function preKey(d) { return d.ids ? [d.ids[0], d.keys[0], d.files[0].size, d.files[0].lastModified, d.ids[1], d.keys[1], d.files[1].size, d.files[1].lastModified, JSON.stringify(d.tiles || null), JSON.stringify(d.quad || null), window.BCResults ? BCResults.ENGINE : ''].join('|') : null; }
  var pre = { e: null, ready: false, jobs: 0, cache: new Map(), busy: null };          // the helper that prepares the next page, and what it prepared
  // 0.17.0 (owner: "a stored alignment should appear nearly at once"): a stored page is not only looked up ahead but already bent in colour
  // (the slow part: opening the scan of copy 2 and bending it), so that turning to it only has to draw it. One page ahead, one behind.
  // The page just left is kept the same way (it is already bent), so that going back to it is at once too.
  var bent = new Map(), BENT_MAX = 3, bentHits = 0;
  function bentKey(d) { var k = preKey(d); return k ? k + '|' + st.bend : null; }                 // 0.20.0: the bent picture depends on how copy 2 is laid on copy 1
  function bentTake(d) { var k = bentKey(d), v = k && bent.get(k); if (v) { bent.delete(k); bentHits++; } return v || null; }
  function scansOf(d) { return d.ids ? [d.ids[0], d.keys[0], d.ids[1], d.keys[1]].join('|') : null; }
  function keepLeft(d) {                                                                    // the page on screen, before another one is shown
    var k = bentKey(d);                                                                     // (not when the same two scans get another setting: that one replaces it)
    if (st.fineImg && st.fineKey && st.fineRs && st.fineKey !== k && (st.fineScans !== scansOf(d) || st.fineKey.slice(0, st.fineKey.lastIndexOf('|')) === k.slice(0, k.lastIndexOf('|'))) && !bent.has(st.fineKey)) {   // (0.20.0: also the same page laid on the other way, for switching back at once)
      var rs = Object.assign({}, st.fineRs, { stored: true });
      bent.set(st.fineKey, { pixels: st.fineImg.data, w: st.fineImg.width, h: st.fineImg.height, rs: rs });
      while (bent.size > BENT_MAX) bent.delete(bent.keys().next().value);
    }
    st.fineKey = null; st.fineRs = null;
  }
  var mem = new Map(), MEM_MAX = 40;                                                     // pairs aligned while there is no project file (0.14.0)
  function remember(d, bin) { var k = preKey(d); if (!k || !bin) return; mem.delete(k); mem.set(k, bin); while (mem.size > MEM_MAX) mem.delete(mem.keys().next().value); }
  function preTake(d) { var k = preKey(d), v = k && pre.cache.get(k); if (v) pre.cache.delete(k); return v || null; }
  async function stored(d) {
    var hit = preTake(d); if (hit) { var p0 = await storeKey(d); if (p0) BCResults.save(p0, hit, {}).catch(function () { }); else remember(d, hit); return hit; }
    var k = preKey(d); if (k && mem.has(k)) { var m = mem.get(k); mem.delete(k); mem.set(k, m); return m; }
    var p = await storeKey(d); return p ? BCResults.read(p) : null;
  }
  // How one copy's page lies on another's, for the findings (js/findings.js): the stored alignment of the pair, or (may() still true when its
  // turn comes) the pair aligned now with the helper of this tab and kept like any other. Nothing on screen changes. d as from loadRow.
  async function movement(d, may) {
    var bin = null; try { bin = await stored(d); } catch (e) { bin = null; }
    if (bin || !may) return bin;
    return serial(async function () {
      if (!may()) return null;
      if (eng && eng.jobs >= MAX_JOBS) dropEngine();
      if (!eng) eng = newEngine();
      var g = eng;
      try {
        if (!g.ready) { await (g.loading || g.e.init()); g.ready = true; }
        g.ref = null; g.jobs++;                                                               // (the helper now holds this reference page, not copy 1 of the pair on screen)
        var r = await g.e.alignStore(d.files[0], d.ids[0] + '#' + d.keys[0] + '#' + d.files[0].size + '#' + d.files[0].lastModified + '#' + JSON.stringify(d.quad || null), d.files[1], d.tiles, d.quad);
        var p = await storeKey(d);
        if (p) BCResults.save(p, r.bin, { u: r.unmatched_tiles, max: r.max, sparse: !!r.sparse }).catch(function () { }); else remember(d, r.bin);
        return r.bin;
      } catch (e) { if (eng === g) dropEngine(); throw e; }
    });
  }
  function prepareNext(s) {
    if (st.transform !== 'tiles' || !st.on) return;
    var n = s.rows, i = s.row + st.dir;
    while (i >= 0 && i < n && !comparable(i)) i += st.dir;
    if (i < 0 || i >= n || pre.busy != null) return;
    var my = st.token;
    pre.busy = i;
    (async function () {
      try {
        var d = await W().loadRow(i); if (!d || my !== st.token) return;
        d.tiles = W().tileSetting(i, d.ids[1]); d.quad = W().boxSetting(i, d.ids[0]);
        var k = preKey(d), bk = bentKey(d); if (pre.cache.has(k) || bent.has(bk)) return;
        var p = await storeKey(d), have = mem.has(k) || (p && await BCResults.has(p));
        if (pre.e && pre.jobs >= MAX_JOBS) { try { pre.e.terminate(); } catch (x) { /* ignore */ } pre.e = null; }
        if (!pre.e) { pre.e = AlignEngine.create(); pre.ready = false; pre.jobs = 0; }
        if (!pre.ready) { await pre.e.init(); pre.ready = true; }
        if (have) {                                                                             // stored already: bend it in colour now (0.17.0)
          var bin = mem.has(k) ? mem.get(k) : await BCResults.read(p); if (!bin || my !== st.token) return;
          var rs = await pre.e.warpStored(d.files[1], bin, st.bend); pre.jobs++;
          if (my !== st.token) return;
          if (!storedTooOld(rs)) {                                                           // (stored before the chosen way existed: aligned again below)
            bent.set(bk, { pixels: rs.pixels, w: rs.w, h: rs.h, rs: rs }); while (bent.size > BENT_MAX) bent.delete(bent.keys().next().value);
            return;
          }
        }
        var r = await pre.e.alignStore(d.files[0], d.ids[0] + '#' + d.keys[0] + '#' + d.files[0].size + '#' + d.files[0].lastModified + '#' + JSON.stringify(d.quad || null), d.files[1], d.tiles, d.quad);
        pre.jobs++;
        if (p) BCResults.save(p, r.bin, { u: r.unmatched_tiles, max: r.max, sparse: !!r.sparse }).catch(function () { });
        else { pre.cache.set(k, r.bin); while (pre.cache.size > 3) pre.cache.delete(pre.cache.keys().next().value); }
      } catch (e) { if (pre.e) { try { pre.e.terminate(); } catch (x) { /* ignore */ } } pre.e = null; }
      finally { pre.busy = null; }
    })();
  }
  async function tileJob(d, my) {
    if (my !== st.token) { d.urls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (x) { /* ignore */ } }); return null; }   // no longer wanted: let the pictures go
    if (eng && eng.jobs >= MAX_JOBS) dropEngine();
    if (!eng) eng = newEngine();
    var g = eng, loading = E.compare.load_images(d.urls, d.names);
    loading.catch(function () { });
    try {
      if (!g.ready) { setBusy('Starting the alignment helper … (the first time, the browser loads about 13 MB)'); await (g.loading || g.e.init()); g.ready = true; }
      if (my !== st.token) return null;
      keepLeft(d);
      var ready = bentTake(d);                                                                  // 0.17.0: bent ahead of time (prepareNext)
      if (ready && my === st.token) {
        await loading;
        if (my !== st.token) return null;
        st.fineImg = new ImageData(new Uint8ClampedArray(ready.pixels), ready.w, ready.h); st.fineNames = d.names;
        keepViewFor(my, ready.rs); E.compare.show_aligned(d.names, st.fineImg);
        ready.rs.pixels = null;
        return ready.rs;
      }
      var bin = null; try { bin = await stored(d); } catch (x) { bin = null; }
      if (bin && my === st.token) {
        setBusy('Showing the stored alignment …');
        try {
          var rs = await g.e.warpStored(d.files[1], bin, st.bend);
          if (storedTooOld(rs)) throw new Error('stored before this way existed');          // ("Staff lines first" needs the staves, "Notes and text first" the notes' bend: aligned again below)
          await loading;
          if (my !== st.token) return null;
          st.fineImg = new ImageData(new Uint8ClampedArray(rs.pixels), rs.w, rs.h); st.fineNames = d.names;
          keepViewFor(my, rs); E.compare.show_aligned(d.names, st.fineImg);
          rs.pixels = null;
          return rs;
        } catch (x) { /* a stored result that cannot be used: aligned again below */ }
      }
      if (my !== st.token) return null;
      var rk = d.key + '#' + JSON.stringify(d.quad || null);
      if (g.ref !== rk) {
        setBusy('Preparing copy 1 (finding the printed area) …');
        g.ref = null; await g.e.reference(d.files[0], d.quad); g.ref = rk;
      }
      if (my !== st.token) return null;
      setBusy('Aligning copy 2 onto copy 1 … (rough position, then the fine alignment in tiles; a few seconds)');
      g.jobs++;
      var sk = await storeKey(d), r = await g.e.alignColor(d.files[1], d.tiles, true, st.bend);
      if (sk && r.bin) BCResults.save(sk, r.bin, { u: r.unmatched_tiles, max: r.movement && r.movement.max, sparse: !!r.sparse }).catch(function () { });
      else if (r.bin) remember(d, r.bin);
      r.bin = null;
      await loading;
      if (my !== st.token) return null;
      st.fineImg = new ImageData(new Uint8ClampedArray(r.pixels), r.w, r.h); st.fineNames = d.names;
      keepViewFor(my, r); E.compare.show_aligned(d.names, st.fineImg);
      r.pixels = null;
      return r;
    } catch (e) {
      if (eng === g) dropEngine();
      throw e;
    }
  }
  /* 0.25.0 (owner, 12 Dec 2026: "When you are in the superimposed mode and you have zoomed in on an area and then switch copies Notula changes
     the view to a whole page view. ... after switching you stay in the same area"): when the same page is shown again (another copy 1 or
     copy 2, another way of laying copy 2 on copy 1, another tile setting, the printed area), every panel keeps its zoom and place. With
     another copy 1 the picture is another scan: the place is carried over by the printed areas of the two scans (the same spot of the
     printed area, at the same size on the screen). Another page starts from the whole page, as before. */
  function areaOf(t) {                                     // the printed area of copy 1 as fractions [x0, y0, x1, y1] (hand-set shape or the box found)
    var q = t && t.quad, b = t && t.box;
    if (q && q.length === 8) return [Math.min(q[0], q[6]), Math.min(q[1], q[3]), Math.max(q[2], q[4]), Math.max(q[5], q[7])];
    return b && b.length === 4 && b[2] > b[0] && b[3] > b[1] ? b : null;
  }
  function keepViewFor(my, rs) {
    var k = st.keepView; if (!k || k.token !== my || !window.BCPaneView) return;
    var views = k.views, a = k.area, b = areaOf(rs);
    if (k.ref !== k.newRef && a && b) {
      var out = {};
      Object.keys(views).forEach(function (id) {
        var v = views[id], u = (v.cx - a[0]) / (a[2] - a[0]), w = (v.cy - a[1]) / (a[3] - a[1]);
        out[id] = { z: v.z * (a[3] - a[1]) / (b[3] - b[1]), cx: b[0] + u * (b[2] - b[0]), cy: b[1] + w * (b[3] - b[1]) };
      });
      views = out;
    }
    BCPaneView.next(views);
  }
  async function align(first) {
    var my = ++st.token, s = W().state();
    st.keepView = st.on && st.shownRow === s.row && st.shownPair && window.BCPaneView
      ? { token: my, views: BCPaneView.get(), ref: st.shownPair[0], newRef: s.pair[0], area: areaOf(st.lastTiles) } : null;
    if (!s.pair[0] || !s.pair[1]) { setBusy('Choose two copies to compare.', true); return; }
    markStale();
    setBusy('Loading the two pages …');
    var d = first && first.urls ? first : null;
    try { if (!d) d = await W().loadPair(); }
    catch (e) { if (my === st.token) setBusy(e && e.message ? e.message : String(e), true, [['Go to the pages', toPages]]); return; }
    if (my !== st.token) return;
    setBusy('Aligning the two pages … this can take a few seconds.');
    await frames(2);
    if (my !== st.token) return;
    var done = false, tiles = st.transform === 'tiles' && d.files, info = null;
    setPaperNow();
    window.BC_COPY_NAMES = [copyName(0), copyName(1)];                                       // the colour note of the Difference view names the copies (js/panes.js)
    try {
      if (tiles) { d.tiles = W().tileSetting(s.row, s.pair[1]); d.quad = W().boxSetting(s.row, s.pair[0]); info = await serial(function () { return tileJob(d, my); }); done = !!info;
        if (info && my === st.token) { st.fineKey = bentKey(d); st.fineScans = scansOf(d); st.fineRs = info; } }
      else { keepViewFor(my, null); done = await E.compare.align_images(d.urls, d.names, st.transform, function () { return my === st.token; }); }
    }
    catch (e) {
      if (my === st.token) setBusy('Book Compare could not align these two pages (' + ((e && e.message) || e) + '). Try another setting under “Alignment of this page”, correct the printed area, or go to another page.', true,
        [['Stiffer', function () { setTiles(PRESETS.stiff); }], ['Go to the pages', toPages]]);
      return;
    }
    if (!done || my !== st.token) return;
    st.lastTiles = info;                                                                     // (unmatched ink, near-empty page, movement map: tests and V16)
    st.mvStamp = (st.mvStamp || 0) + 1; st.roughOn = false;
    if (!info) st.fineImg = null;
    drawMovement(); drawMarks(); showHint(); showMismatch();
    st.shown = key(s); st.shownRow = s.row; st.shownPair = s.pair.slice();
    E.compare.back_btn.onclick = toPages;                                                    // "Back" in the teal bar returns to the pages
    labelPanels(s);
    clearStale(); setBusy(null);
    if (info && info.sparse) note('This page has almost no ink: only the whole-page alignment was used, without the fine alignment in tiles.');
    if (window.CompareAnnot) CompareAnnot.refresh(); if (window.Findings) Findings.refresh();
    if (window.CompareBox) CompareBox.refresh();
    if (tiles) prepareNext(s);
  }
  /* 0.24.0 (owner): what an exported picture says about itself (js/export-meta.js): the project, the page and the two copies shown, the
     scan files, the view, how copy 2 was laid on copy 1 and the alignment settings of the page */
  window.BCExportInfo = function () {
    if (!st || !st.on || st.shownRow == null || !st.shownPair) return null;
    var s = W().state(), row = st.shownRow, pair = st.shownPair, byId = {}; s.copies.forEach(function (c) { byId[c.id] = c; });
    var t = st.lastTiles, names = (E && E.result && E.result.selected_filename_list) || st.fineNames || [];
    var bend = '', tiles = '', box = '';
    if (st.transform === 'tiles' && t) {
      var used = t.bend || st.bend, bw = BENDS.filter(function (b) { return b[0] === used; })[0], want = BENDS.filter(function (b) { return b[0] === st.bend; })[0];
      bend = bw ? bw[1] + (want && want[0] !== used ? ' (chosen: ' + want[1] + '; not possible on this page)' : '') : '';
      if (t.sparse) bend = 'Whole page only (the page has almost no ink)';
      var ts = W().tileSetting ? W().tileSetting(row, pair[1]) : null;
      tiles = !ts ? 'Standard' : (ts.main === 8 && ts.sub === 2) ? 'Stiffer' : (ts.main === 8 && ts.sub === 4) ? 'Flexible' : ts.main + ' main tiles, ' + ts.sub + ' sub-tiles';
      box = W().boxSetting && W().boxSetting(row, pair[0]) ? 'set by hand' : 'found automatically';
    } else {
      var tr = TRANSFORMS.filter(function (x) { return x[0] === st.transform; })[0];
      bend = tr ? tr[1].replace(/ \((older|recommended)\)$/, '') + ' (the whole page only)' : '';
    }
    return {
      project: s.title || (s.name || '').replace(/\.bookcompare$/i, ''), page: W().rowInfo(row).label,
      copy1: byId[pair[0]] ? byId[pair[0]].name : '', copy2: byId[pair[1]] ? byId[pair[1]].name : '',
      file1: names[0] || '', file2: names[1] || '', view: VIEWS[viewIndex()][1], bend: bend, tiles: tiles, box: box
    };
  };
  // the panels say which copy they show (the file names stay the names of the exported files). 0.24.0 (owner): without the page (it stands in
  // the page navigation), on the copy's colour of the Superimposed view (compare-tab.css)
  function labelPanels(s) {
    var byId = {}; s.copies.forEach(function (c) { byId[c.id] = c; });
    window.BC_PANE_NAMES = [0, 1].map(function (i) { return byId[s.pair[i]] ? byId[s.pair[i]].name : ''; });   // (js/panes.js writes the labels)
    if (window.BCCopy2View) BCCopy2View.relabel();
  }

  /* ---------------------------------------------------------------- entering and leaving */
  function enter(first) {
    var s = W().state();
    if (!st.on && !st.everShown) { E.compare.prepare_for_tab(); st.everShown = true; }
    st.on = true;
    render();
    if (window.BCBackground && BCBackground.render) BCBackground.render();                   // (the bar at the top: how far the background alignment is)
    E.go_to_screen(E.compare.cc, { inline: 'end', behavior: 'auto' });
    if (st.shown === key(s)) {                                                               // nothing changed since the pictures on screen
      if (first && first.urls) first.urls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { /* ignore */ } });
      clearStale(); setBusy(null);
      if (window.CompareAnnot) CompareAnnot.refresh(); if (window.Findings) Findings.refresh();
      return;
    }
    markStale();
    st.token++;
    clearTimeout(st.timer);
    st.timer = setTimeout(function () { align(first); }, 30);
  }
  function toPages() {
    st.token++; clearTimeout(st.timer); setBusy(null); closePalette(); hideTip();
    st.focus = false; st.on = false; layout(); closeView(); renderExCard();
    window.BC_COPY_NAMES = null; window.BC_PANE_NAMES = null;
    W().showPages();
  }

  window.CompareTab = {
    init: function (parts) { E = parts; build(); },
    bend: function (b) { if (arguments.length) setBend(b); return st.bend; },                      // 0.20.0: how copy 2 is laid on copy 1 ('tiles', 'smooth', 'staffs' (0.22.0), 'page')
    fly: function (k) { if (arguments.length) setFly(k); return (st.side || st.peek) ? shownFly() : null; },     // (0.21.0: the fly-out shown, also one opened by resting the pointer)
    flyPinned: function () { return st.fly; },                                               // 0.21.0: the one opened with a click (it stays)
    namesChanged: function () { if (ui && ui.c1) renderCopies(W().state()); },                // a short name was changed (the Pages tab)
    toPages: function () { if (st.on) toPages(); },
    enter: enter,
    leave: toPages,
    isOpen: function () { return st.on; },
    inFocus: function () { return st.on && st.focus; },
    lastTiles: function () { return st.lastTiles || null; },                                 // what the tile alignment of the picture on screen reported (tests)
    prepared: function () { return { busy: pre.busy, cached: pre.cache.size, bent: bent.size, bentHits: bentHits }; },            // the next page being prepared (tests)
    toast: function (t) { if (ui) toast(t); },
    preload: function () { try { preload(); } catch (e) { /* not important */ } },
    titleChanged: function () { if (ui) renderTitle(); },
    saveChanged: function () { if (ui) renderSaveChip(); },
    forget: forget,
    exampleAction: function (a) { exampleAction(a); },
    // the background alignment's notice (js/background-align.js): shown in the Compare tab too, over the picture (0.12.0)
    bgSlot: function () { if (!ui) return null; var s = document.getElementById('ct_bgslot'); if (!s) { s = el('div', 'ct-bgslot'); s.id = 'ct_bgslot'; s.hidden = true; ui.rc.appendChild(s); } return s; }
  };
})();
