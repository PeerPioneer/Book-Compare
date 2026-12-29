"""Automatic test of the Compare tab (app/js/compare-tab.js) with the real alignment engine of the app.

It uses the desktop program's scan reader (desktop/server.js) with REAL folders on disk and the sample pictures that come with the app
(app/images/usecases): three copies "A", "B", "C" (C has only two pages), made in a temporary folder - never your own scans.
Checked, in Chromium and Firefox:
  COMPARE opens the Compare tab and aligns the pair by itself; next/previous page, keys, copy menus, swap, the page list and its
  search, skipping pages that a copy lacks, PAGES tab and back, flags (button, colours, key F, list filter, shown in the Pages grid,
  undo), the book map (opens near the pointer, picture of the page, click to jump, grey ticks, pin), (0.18.0: no focus-mode button; the tabs stay in place) (formerly focus mode: hides everything but the pictures, keys work, Esc/Leave button),
  and that the scan folders are never changed.

Run:  python3 tests/workspace/test_compare_tab.py   (needs Node)
"""
import hashlib, json, os, shutil, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
PORT = int(os.environ.get('BOOKCOMPARE_HELPER_PORT', '8795'))
BASE = 'http://localhost:%d' % PORT
if not shutil.which('node'):
    print('SKIPPED: Node is not installed'); sys.exit(0)

TMP = os.path.realpath(tempfile.mkdtemp(prefix='bc_ctab_'))
BOOKS = os.path.join(TMP, 'Books'); DATA = os.path.join(TMP, 'data'); PICKS = os.path.join(TMP, 'picks.txt')
for d in (BOOKS, DATA, os.path.join(BOOKS, 'Project')): os.makedirs(d)
open(PICKS, 'w').close()
U = os.path.join(REPO, 'app', 'images', 'usecases')
PAIRS = [('book/case2-traherne2-a-original.jpg', 'book/case2-traherne2-b-original.jpg'),
         ('music/case5-music-sheet-1.jpg', 'music/case5-music-sheet-2.jpg'),
         ('../../../tests/workspace/fixtures/case3-churchill-1.jpg', '../../../tests/workspace/fixtures/case3-churchill-2.jpg'),     # (photos, kept for the tests only:
         ('../../../tests/workspace/fixtures/giovanni-1.jpg', '../../../tests/workspace/fixtures/giovanni-2.jpg')]                 #  the examples leave them out, 0.11.0)
for ci, name in ((0, 'Copy-A'), (1, 'Copy-B')):
    os.makedirs(os.path.join(BOOKS, name))
    for i, pr in enumerate(PAIRS): shutil.copy(os.path.join(U, pr[ci]), os.path.join(BOOKS, name, 'p%d.jpg' % (i + 1)))
os.makedirs(os.path.join(BOOKS, 'Copy-C'))
# 0.24.0 (owner: "upload tif files or tiff files"): copy C as TIFF scans, one compressed with LZW, one with Deflate (js/tiff.js)
from PIL import Image
for i, (ext, cmp) in enumerate((('tif', 'tiff_lzw'), ('tiff', 'tiff_adobe_deflate'))):
    Image.open(os.path.join(U, PAIRS[i][1])).convert('RGB').save(os.path.join(BOOKS, 'Copy-C', 'p%d.%s' % (i + 1, ext)), compression=cmp)
errs = []
SHOTS = os.environ.get('BOOKCOMPARE_SHOTS', '')

def snapshot():
    out = {}
    for dp, dn, fn in os.walk(BOOKS):
        if os.path.relpath(dp, BOOKS).split(os.sep)[0] == 'Project': continue
        for f in fn:
            p = os.path.join(dp, f); st = os.stat(p); out[os.path.relpath(p, BOOKS)] = (st.st_size, st.st_mtime_ns, hashlib.sha1(open(p, 'rb').read()).hexdigest())
    return out
BEFORE = snapshot()

proc = None
def start_helper():
    global proc
    args = ['node', os.path.join(REPO, 'desktop', 'server.js'), '--port', str(PORT), '--data-dir', DATA, '--test-pick-file', PICKS]
    proc = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(80):
        try:
            if json.load(urllib.request.urlopen(BASE + '/api/ping', timeout=1)).get('app') == 'BookCompare': return
        except Exception: time.sleep(0.25)
    raise SystemExit('the helper did not start')
def stop_helper():
    global proc
    if proc and proc.poll() is None:
        try: urllib.request.urlopen(urllib.request.Request(BASE + '/api/quit', data=b'', method='POST', headers={'X-BookCompare': '1'}), timeout=3)
        except Exception: pass
        try: proc.wait(timeout=6)
        except Exception: proc.kill()
    proc = None
def push_pick(path):
    with open(PICKS, 'a', encoding='utf-8') as f: f.write(path + '\n')

def open_workspace(pg):
    pg.goto(BASE + '/index.html'); pg.wait_for_timeout(1200)
    for _ in range(8):
        btn = pg.locator('#onboarding button:visible').last
        if btn.count() == 0: break
        txt = btn.inner_text().strip(); btn.click(); pg.wait_for_timeout(300)
        if 'NEXT' not in txt.upper(): break
    pg.click('#books_btn'); pg.wait_for_timeout(900)
def add_copy(pg, folder, name):
    push_pick(os.path.join(BOOKS, folder))
    pg.click('#ws .ws-tb[data-act=add]' if pg.locator('#ws .ws-tb[data-act=add]').count() else '#ws .ws-addbtn'); pg.wait_for_timeout(200)
    pg.click('#ac-folder'); pg.wait_for_timeout(900)
    pg.fill('#ac-name', name); pg.click('#ac-ok'); pg.wait_for_timeout(800)

def where(pg): return pg.inner_text('#ct_where').replace('\n', ' ')
def wait_aligned(pg, why, secs=90):
    """the alignment is finished: no 'busy' box, the pictures are not dimmed"""
    for _ in range(secs * 4):
        pg.wait_for_timeout(250)
        if pg.evaluate("!document.querySelector('.ct-busy').offsetParent && !document.querySelector('div.result_container').classList.contains('ct-stale')"): return
        if pg.locator('.ct-busy.bad:visible').count(): raise AssertionError(why + ': ' + pg.inner_text('.ct-busy'))
    raise AssertionError(why + ': the alignment did not finish. ' + pg.inner_text('.ct-busy'))
def fcolor(pg, i): return pg.evaluate("getComputedStyle(document.querySelector('#ct_list li[data-i=\"%d\"] svg.ct-fl')).color" % i)
def labels(pg): return [t.strip() for t in pg.locator('#workspace .pane__label').all_inner_texts()]

def scenario(p, kind):
    c = getattr(p, kind).launch(); pg = c.new_page(viewport={'width': 1500, 'height': 900})
    pg.on('pageerror', lambda e: errs.append(kind + ' PAGEERROR ' + str(e)))
    pg.on('console', lambda m: errs.append(kind + ' CONSOLE ' + m.text) if m.type == 'error' and '/api/' not in (m.location or {}).get('url', '') else None)
    start_helper(); open_workspace(pg)
    add_copy(pg, 'Copy-A', 'A-Test'); add_copy(pg, 'Copy-B', 'B-Test'); add_copy(pg, 'Copy-C', 'C-Test')
    assert pg.locator('#ws .ws-hname').count() == 3
    # 0.15.0 (owner): a new project numbers its rows as folios (1r, 1v ...); this test uses pagination (Page 1, Page 2 ...)
    assert pg.locator('#ws .ws-lbl[data-r="0"] b').inner_text() == '1r', pg.locator('#ws .ws-lbl[data-r="0"] b').inner_text()
    pg.click('#ws-more'); pg.click('#ws-menu [data-m=folio]'); pg.wait_for_timeout(200)
    assert pg.locator('#ws .ws-lbl[data-r="0"] b').inner_text() == 'Page 1'
    # COMPARE opens the Compare tab and aligns by itself
    pg.locator('#ws .ws-lbl[data-r="0"]').first.click(); pg.wait_for_timeout(300)
    pg.click('#ws-compare'); wait_aligned(pg, 'first pair')
    assert pg.evaluate("document.getElementById('ws').hidden"), 'the Pages layer should be hidden'
    assert pg.is_visible('.ct-top') and pg.is_visible('#ct_list'), 'tabs and left panel'
    assert 'Page 1' in where(pg) and '1 of 4' in where(pg), where(pg)
    assert pg.evaluate("document.getElementById('ct_c1').selectedOptions[0].text") == 'A-Test' and pg.evaluate("document.getElementById('ct_c2').selectedOptions[0].text") == 'B-Test'
    labs = labels(pg); assert any('A-Test' in l for l in labs) and any('B-Test' in l for l in labs), labs
    # item 7: copy 1 and copy 2 are folded away at first; the strip opens them and closes them again (remembered)
    assert pg.is_visible('#pane_main') and not pg.is_visible('#pane_o1') and not pg.is_visible('#pane_o2') and pg.is_visible('#fold_strip'), 'the two small panels start folded'
    w0 = pg.locator('#pane_main').bounding_box()['width']
    pg.click('#fold_strip'); pg.wait_for_timeout(400)
    # 0.18.0 (owner, "two slim strips on both sides"): the same strip, now along the inner edge of the two panels, folds them again (no
    # "Fold away" button); folded, it shows their name; the left panel has the same strip, of the same width
    fsb = pg.locator('#fold_strip').bounding_box(); o1b = pg.locator('#pane_o1').bounding_box()
    assert pg.is_visible('#pane_o1') and pg.is_visible('#pane_o2') and pg.locator('#fold_btn').count() == 0 and pg.is_visible('#fold_strip')
    # 0.24.0 (owner): their labels: the copy's name without the page, on the copy's colour of the Superimposed view
    lab = lambda k: pg.evaluate("(k) => { const l = document.querySelector('#pane_o' + k + ' .pane__label'); return [l.innerText, getComputedStyle(l).backgroundColor, getComputedStyle(l).color]; }", k)
    assert lab(1) == ['Copy 1 · A-Test', 'rgb(0, 70, 200)', 'rgb(255, 255, 255)'] and lab(2) == ['Copy 2, aligned · B-Test', 'rgb(230, 0, 0)', 'rgb(255, 255, 255)'], (lab(1), lab(2))
    assert abs(fsb['x'] + fsb['width'] - o1b['x']) <= 2 and pg.inner_text('#fold_strip').strip() == '\u203a' and fsb['width'] == 20, (fsb, o1b, pg.inner_text('#fold_strip'))
    assert pg.locator('#pane_main').bounding_box()['width'] < w0 - 100 and pg.evaluate("localStorage.getItem('bookcompare_side_panels')") == 'open'
    pg.click('#fold_strip'); pg.wait_for_timeout(400); assert not pg.is_visible('#pane_o1') and pg.evaluate("localStorage.getItem('bookcompare_side_panels')") == 'folded'
    fsb = pg.locator('#fold_strip').bounding_box(); vw = pg.viewport_size['width']
    assert fsb['width'] == 20 and abs(fsb['x'] + fsb['width'] - vw) <= 1 and 'Copy 1 and copy 2' in pg.inner_text('#fold_strip'), (fsb, pg.inner_text('#fold_strip'))
    # item 2: no burger; the strip on the edge of the left panel folds it away and back
    # (0.21.0: while a fly-out is open, the strip lies at its right edge, over the pictures; closed, beside the rail)
    sb = pg.locator('#ct_sidebtn').bounding_box(); sd = pg.locator('#ct_fly').bounding_box()
    assert pg.inner_text('#ct_sidebtn').strip() == '\u2039' and pg.is_visible('.ct-side') and sb['width'] == 20 and abs(sb['x'] - (sd['x'] + sd['width'])) <= 1 and sb['height'] > 400, (sb, sd)
    pg.click('#ct_sidebtn'); pg.wait_for_timeout(300); sb = pg.locator('#ct_sidebtn').bounding_box()
    assert not pg.is_visible('.ct-side') and pg.inner_text('#ct_sidebtn').startswith('\u203a') and 'Copies, view and pages' in pg.inner_text('#ct_sidebtn') and sb['x'] <= 1 and sb['width'] == 20, sb
    assert abs(pg.locator('#workspace').bounding_box()['x'] - 20) <= 1, 'the pictures start right after the strip'
    pg.click('#ct_sidebtn'); pg.wait_for_timeout(300); assert pg.is_visible('.ct-side')
    # 0.18.0 (owner): the width of the left panel: drag the edge beside its strip (remembered); a double click gives the usual width again
    # (0.19.0, option D: the rail stays 72 px, the fly-out beside it is what gets wider: 260 px at first, 200 to 520)
    # (0.21.0, owner: the fly-out lies over the pictures: the pictures and the page navigation stay where they are, whatever its width)
    def flyb(): return pg.locator('#ct_fly').bounding_box()
    rz = pg.locator('#ct_rsz').bounding_box(); assert pg.locator('.ct-side').bounding_box()['width'] == 72 and flyb()['x'] == 72 and flyb()['width'] == 260 and pg.locator('#ct_rail').bounding_box()['width'] == 72
    # (0.24.0, owner: "the way it was before ... you could see the content of the central panel": a fly-out opened with a click takes its room
    #  from the pictures again, and they slide aside; one opened by resting the pointer still lies over them)
    ws0 = pg.locator('#workspace').bounding_box(); assert abs(ws0['x'] - 352) <= 1, ws0
    pg.mouse.move(rz['x'] + 3, rz['y'] + 300); pg.mouse.down(); pg.mouse.move(rz['x'] + 63, rz['y'] + 300, steps=6); pg.mouse.up(); pg.wait_for_timeout(300)
    assert flyb()['width'] == 320 and pg.evaluate("localStorage.getItem('bookcompare_fly_w')") == '320'
    wsd = pg.locator('#workspace').bounding_box(); assert abs(wsd['x'] - 412) <= 1 and abs(wsd['width'] - (ws0['width'] - 60)) <= 1, (ws0, wsd)
    assert pg.locator('#ct_nav').bounding_box()['width'] == 72 and pg.locator('#ct_nav').bounding_box()['x'] == 0
    pg.mouse.move(rz['x'] + 63, rz['y'] + 300); pg.mouse.down(); pg.mouse.move(rz['x'] - 400, rz['y'] + 300, steps=6); pg.mouse.up(); pg.wait_for_timeout(300)
    assert flyb()['width'] == 200, 'the fly-out not narrower than 200 px'
    pg.locator('#ct_rsz').dblclick(); pg.wait_for_timeout(300); assert flyb()['width'] == 260
    fb = flyb(); assert abs(fb['y'] + fb['height'] - pg.locator('div.result_container').bounding_box()['y'] - pg.locator('div.result_container').bounding_box()['height']) <= 1, 'the fly-out reaches down to the bottom'
    # 0.19.0 (owner, option D): the rail - copy 1 and copy 2, then View, Align and Pages, each an icon with its word; one fly-out at a time
    # (Pages at first); the icon that is on closes it again, and the pictures get the room; × in its title bar does the same
    rail = pg.evaluate("[...document.querySelectorAll('#ct_rail .ct-rbtn')].map(b => [b.dataset.fly, b.innerText.trim(), !!b.querySelector('svg'), b.getAttribute('aria-pressed')])")
    assert rail == [['view', 'View', True, 'false'], ['align', 'Align', True, 'false'], ['pages', 'Pages', True, 'true'], ['finds', 'Findings', True, 'false']], rail
    assert pg.is_visible('#ct_psec') and not pg.is_visible('#ct_vsec') and not pg.is_visible('#ct_tiles') and pg.inner_text('#ct_psec .ct-fhead h2') == 'Pages'
    xs = pg.evaluate("""() => new Promise((res) => { const ws = document.getElementById('workspace'), xs = [], t0 = performance.now();
        document.getElementById('ct_rpages').click();
        (function f() { xs.push(Math.round(ws.getBoundingClientRect().left)); if (performance.now() - t0 < 450) requestAnimationFrame(f); else res(xs); })(); })""")
    assert xs[-1] == 92 and any(95 < x < 349 for x in xs), ('the pictures slide back, not jump', xs)
    wsc = pg.locator('#workspace').bounding_box(); assert abs(wsc['width'] - (ws0['width'] + 260)) <= 1, (ws0, wsc)
    assert not pg.is_visible('#ct_fly') and pg.locator('.ct-side').bounding_box()['width'] == 72 and pg.evaluate("localStorage.getItem('bookcompare_fly')") == 'none'
    assert 'folded' not in pg.get_attribute('#ct_nav', 'class') and pg.locator('#ct_nav').bounding_box()['x'] == 0, 'the page navigation stays at the bottom of the rail (0.21.0)'
    pg.click('#ct_rview'); pg.wait_for_timeout(250); assert pg.is_visible('#ct_vsec') and pg.get_attribute('#ct_rview', 'aria-pressed') == 'true' and pg.inner_text('#ct_vval') == 'Superimposed'
    pg.click('#ct_vsec .ct-fx'); pg.wait_for_timeout(250); assert not pg.is_visible('#ct_fly')
    # a click on the page name at the bottom left opens the page list with its search (0.19.0, owner)
    pg.click('#ct_where'); pg.wait_for_timeout(250)
    assert pg.is_visible('#ct_psec') and pg.evaluate("document.activeElement && document.activeElement.id") == 'ct_q' and 'folded' not in pg.get_attribute('#ct_nav', 'class')
    assert pg.evaluate("document.querySelector('#result canvas').width") > 100, 'the superimposed picture should be drawn'
    # the tile alignment (V3) is the default: it runs in the background helper and sends copy 2 back bent onto copy 1, as big as copy 1
    assert pg.locator('#ct_tf').count() == 0 and pg.locator('#ct_rough').count() == 0 and pg.locator('#ct_swap').count() == 0, '0.11.0: no type menu, no "Without fine alignment", no Swap'
    t = pg.evaluate("CompareTab.lastTiles()"); assert t and t['w'] > 100 and t['unmatched_tiles'] is not None, t
    assert pg.evaluate("document.querySelector('#result canvas').width") == t['w'], 'the result is as big as copy 1'
    # next page by the button, then by the key, then back
    pg.click('#ct_next'); wait_aligned(pg, 'next page'); assert 'Page 2' in where(pg), where(pg)
    t = pg.evaluate("CompareTab.lastTiles()"); assert t['unmatched_tiles'] <= t['unmatched_rough'] + 0.01, ('music page: the tiles do not make it worse', t)
    # the alignment of this page: its own fly-out (0.19.0; option C, 0.11.0: one folded section); its title bar names the setting
    assert not pg.is_visible('#ct_albody') and pg.inner_text('#ct_alval') == 'Standard'
    pg.click('#ct_ralign'); pg.wait_for_timeout(150)
    assert pg.get_attribute('#ct_ralign', 'aria-pressed') == 'true' and pg.is_visible('#ct_albody') and pg.inner_text('#ct_tiles .ct-fhead h2') == 'Alignment of this page'
    # the names of the two copies stand on the colours of the Superimposed view (blue / red by default; 0.15.0)
    assert pg.evaluate("getComputedStyle(document.querySelector('.ct-copy.c1 .ct-cname')).backgroundColor") == 'rgb(0, 70, 200)'
    assert pg.evaluate("getComputedStyle(document.querySelector('.ct-copy.c2 .ct-cname')).backgroundColor") == 'rgb(230, 0, 0)'
    # "Paper" (0.11.0; 0.14.0: in the options of the Superimposed view in the left panel): a copy's paper whiter, display only, kept in the project
    assert not pg.is_visible('#legend_paper') and not pg.is_visible('#legend_colors'), 'no buttons in the legend over the picture any more'
    pg.click('#ct_rview'); pg.wait_for_timeout(350)                                    # (the View fly-out)
    pg.click('#ct_paper'); pg.wait_for_timeout(300)
    assert pg.locator('#ws-float .ct-prow').count() == 2 and 'B-Test' in pg.inner_text('#ws-float .ws-dlg')
    c2id = pg.evaluate("BookWorkspace.tab.state().pair[1]")
    pg.click('#ws-float .ct-seg[data-k="1"] button[data-v="1"]'); pg.wait_for_timeout(300)
    assert pg.evaluate("BookWorkspace.tab.paper(%d)" % c2id) == 1 and pg.evaluate("window.BC_PAPER") == [0, 0.5]
    pg.click('#ws-float .ct-seg[data-k="1"] button[data-v="0"]'); pg.wait_for_timeout(300)
    assert pg.evaluate("BookWorkspace.tab.paper(%d)" % c2id) == 0 and pg.evaluate("window.BC_PAPER") == [0, 0]
    pg.click('#ws-float [data-close]'); pg.wait_for_timeout(200)
    pg.click('#ct_ralign'); pg.wait_for_timeout(250)                                   # (back to the Alignment fly-out)
    # tile settings for copy 2 on this page (V15): presets, advanced numbers, saved per copy and page, back to standard
    def tset(): return pg.evaluate("(() => { const s = BookWorkspace.tab.state(); return BookWorkspace.tab.tileSetting(s.row, s.pair[1]); })()")
    assert pg.is_visible('#ct_tiles') and pg.get_attribute('#ct_tiles button[data-tp=std]', 'aria-pressed') == 'true' and tset() is None
    pg.click('#ct_tiles button[data-tp=flex]'); wait_aligned(pg, 'more flexible')
    assert tset() == {'main': 8, 'sub': 4} and 'real differences' in pg.inner_text('#ct_tnote'), (tset(), pg.inner_text('#ct_tnote'))
    assert pg.inner_text('#ct_alval') == 'Flexible', pg.inner_text('#ct_alval')
    pg.click('#ct_tiles button[data-tp=stiff]'); wait_aligned(pg, 'stiffer')
    assert tset() == {'main': 8, 'sub': 2} and 'real differences' not in pg.inner_text('#ct_tnote')
    pg.click('#ct_tadvbtn'); pg.fill('#ct_tmain', '12'); pg.fill('#ct_tsub', '2'); pg.click('#ct_tapply'); wait_aligned(pg, 'advanced')
    assert tset() == {'main': 12, 'sub': 2} and '12 main tiles' in pg.inner_text('#ct_tnote'), pg.inner_text('#ct_tnote')
    pg.click('#ct_next'); wait_aligned(pg, 'next page, own setting'); assert tset() is None, 'the setting belongs to one page only'
    pg.click('#ct_prev'); wait_aligned(pg, 'back'); assert tset() == {'main': 12, 'sub': 2}
    pg.click('#ct_tiles button[data-tp=std]'); wait_aligned(pg, 'standard again'); assert tset() is None and pg.inner_text('#ct_tnote') == ''
    # what the fine alignment did (V16): movement map over the picture, the rough alignment alone and back; the mismatch warning (V18)
    t = pg.evaluate("CompareTab.lastTiles()"); m = t['movement']
    assert m and m['w'] > 50 and m['h'] > 50 and m['max'] >= 0, m
    pg.check('#ct_mv'); pg.wait_for_timeout(200)
    assert pg.is_visible('#pane_main .ct-mv:not(.ct-mk)') and pg.is_visible('#ct_mvleg'), 'movement map and legend shown'
    pg.screenshot(path=SHOTS + '/movement.png') if SHOTS else None
    pg.uncheck('#ct_mv'); pg.wait_for_timeout(100); assert not pg.is_visible('#pane_main .ct-mv:not(.ct-mk)')
    assert pg.is_visible('#ct_warn') == (t['unmatched_tiles'] > 0.30), ('mismatch warning only above 30 %', t['unmatched_tiles'])
    assert pg.is_visible('#ct_hint') == bool(m.get('hint')), 'the shift hint appears exactly when the engine reports one'
    # 0.20.0 (owner, Melopoiae p. 8: shifted words hidden by the tiles): three (0.22.0: four, with "Staffs first"; 0.23.0: five, in two groups, with "Notes and text first") ways of laying copy 2 on copy 1, for all pages, remembered; switching
    # bends copy 2 again from the same alignment; outlines around what the tiles moved on their own
    assert pg.get_attribute('#ct_b_tiles', 'aria-checked') == 'true' and t.get('bend') == 'tiles' and isinstance(t.get('marks'), list), t.get('bend')
    assert pg.locator('#ct_tiles #ct_mk').count() == 0, 'no outlines of what the alignment moved any more (28 Dec 2026: "Mark differences" in the Findings menu)'
    assert pg.locator('#ct_blist .ct-bgrp').count() == 1, 'the ways for any print'
    # 0.24.0 (owner): the two ways for music printed in two impressions in a sub-menu (a segmented control), folded when the program starts
    assert pg.get_attribute('#ct_mhead', 'aria-expanded') == 'false' and not pg.is_visible('#ct_b_staffs') and pg.inner_text('#ct_mval') == ''
    assert pg.locator('#ct_mbody .ct-seg button').count() == 2 and 'impression' not in pg.inner_text('#ct_blist').replace('two impressions', '')
    for b in ('smooth', 'staffs', 'notes', 'page', 'tiles'):
        if b in ('staffs', 'notes') and pg.get_attribute('#ct_mhead', 'aria-expanded') == 'false': pg.click('#ct_mhead')
        # (0.22.0, "Staffs first", PLAN.md N49: the small modern score of the examples (640 px high, hair-thin lines) gives no staves, so the smooth
        #  bend is used and the note under the choices says so; the staves themselves are checked in research/js/test_staff_field.js)
        want = "['%s', 'smooth']" % b if b in ('staffs', 'notes') else "['%s']" % b
        pg.click('#ct_b_' + b); pg.wait_for_function("(w) => CompareTab.lastTiles() && JSON.parse(w.replace(/'/g, '\"')).indexOf(CompareTab.lastTiles().bend) >= 0", arg=want, timeout=90000); wait_aligned(pg, 'laid on: ' + b)
        assert pg.get_attribute('#ct_b_' + b, 'aria-checked') == 'true' and pg.evaluate("localStorage.getItem('bookcompare_bend')") == b
        assert pg.evaluate("CompareTab.lastTiles().stored"), 'not aligned again: the stored movement is bent the other way'
        if b == 'staffs':
            lt = pg.evaluate("({bend: CompareTab.lastTiles().bend, staffs: CompareTab.lastTiles().staffs})"); note = pg.inner_text('#ct_mknote') if pg.is_visible('#ct_mknote') else ''
            if lt['bend'] == 'staffs': assert lt['staffs'] >= 1 and 'laid on each other' in note, (lt, note)
            else: assert lt['staffs'] == 0 and 'No staves were found' in note, (lt, note)
            print('  staffs first:', lt, note[:70])
        if b == 'notes':        # 0.23.0: the notes and the text laid on each other, measured without the staff lines (on pages with staves)
            lt = pg.evaluate("({bend: CompareTab.lastTiles().bend, notes: CompareTab.lastTiles().notes})"); note = pg.inner_text('#ct_mknote') if pg.is_visible('#ct_mknote') else ''
            # (the small modern score of the examples gives no staves (see above): then smooth bending, and the note says so)
            assert (lt['bend'] == 'notes' and lt['notes'] == 1 and 'measured without the staff lines' in note) or (lt['bend'] == 'smooth' and lt['notes'] == 0 and 'No staves were found' in note), (lt, note)
            print('  notes and text first:', lt, note[:90])
        # 0.25.0 (owner: "include the movement of whichever mode was chosen"): the movement map of the way that is used (empty for the whole page)
        pg.check('#ct_mv'); pg.wait_for_timeout(150)
        mvo, used = pg.evaluate("[CompareTab.lastTiles().movement && CompareTab.lastTiles().movement.of, CompareTab.lastTiles().bend]")
        assert mvo == used and pg.is_visible('#pane_main .ct-mv:not(.ct-mk)') and pg.is_visible('#ct_mvleg'), (b, mvo, used)
        if used == 'page': assert 'stays empty' in pg.inner_text('#ct_mvof') and pg.evaluate("CompareTab.lastTiles().movement.max") == 0, pg.inner_text('#ct_mvof')
        else: assert 'Shown: what' in pg.inner_text('#ct_mvof'), pg.inner_text('#ct_mvof')
        pg.uncheck('#ct_mv')
    # "Mark differences" (28 Dec 2026, in the Findings menu; test_differences.py has more): with fewer than four copies only large patches of ink.
    # ‹ › at the top of the picture go from outline to outline, strongest first, and zoom in on it (0.21.0, owner); N too
    pg.click('#ct_rfinds'); assert pg.is_checked('#ct_mk')
    pg.wait_for_function("() => { const s = Differences.state(); return s.by === 2 && !s.busy && !s.say; }", timeout=90000); pg.wait_for_timeout(200)
    nm = len(pg.evaluate("Differences.state().open")); assert 'Only large differences' in pg.inner_text('#df_say'), pg.inner_text('#df_say')
    if nm:
        assert pg.is_visible('#ct_mknav') and pg.inner_text('#ct_mkpos') == '%d outline%s' % (nm, '' if nm == 1 else 's'), pg.inner_text('#ct_mkpos')
        pg.click('#ct_mknext'); pg.wait_for_timeout(300)
        assert pg.inner_text('#ct_mkpos') == 'Outline 1 of %d' % nm and pg.evaluate("BCMain.view().z") >= 1.5 and pg.locator('#pane_main .ct-mk g.cur').count() == 1
        pg.evaluate("document.activeElement && document.activeElement.blur()"); pg.keyboard.press('n'); pg.wait_for_timeout(300)
        assert pg.inner_text('#ct_mkpos') == 'Outline %d of %d' % (min(2, nm), nm)
        pg.keyboard.press('Shift+N'); pg.wait_for_timeout(300); assert pg.inner_text('#ct_mkpos') == 'Outline 1 of %d' % nm
        pg.uncheck('#ct_mk'); pg.wait_for_timeout(150); assert not pg.is_visible('#ct_mknav') and pg.evaluate("localStorage.getItem('bookcompare_differences')") == '0'; pg.check('#ct_mk'); pg.wait_for_timeout(150)
        pg.click('#pane_main .pane__vbar button[title="Fit height to panel"]') if pg.locator('#pane_main .pane__vbar button[title="Fit height to panel"]').count() else None
    print('  outlines on the music page (two copies alone):', nm)
    pg.click('#ct_ralign'); pg.wait_for_timeout(250)
    # fewer than 4 main tiles (owner): 1 main tile = the whole-page step only, no fine alignment
    pg.fill('#ct_tmain', '1'); pg.fill('#ct_tsub', '1'); pg.click('#ct_tapply'); wait_aligned(pg, 'one main tile')
    t1 = pg.evaluate("CompareTab.lastTiles()"); assert tset() == {'main': 1, 'sub': 1} and abs(t1['unmatched_tiles'] - t1['unmatched_rough']) < 0.01, t1
    pg.click('#ct_tiles button[data-tp=std]'); wait_aligned(pg, 'standard again'); assert tset() is None
    # a double-click on the picture zooms in on that place, Shift + double-click out again (0.20.0, owner; 0.21.0, owner: a double-click, not
    # a single click); resting on an icon opens its fly-out
    vp = pg.locator('#pane_main .pane__vp'); bb = vp.bounding_box(); cwid = "document.querySelector('#pane_main .pane__content').getBoundingClientRect().width"; sw0 = pg.evaluate(cwid)
    # (28 Dec 2026: on an outline of "Mark differences" too; only a single click there opens the place in every copy)
    pg.wait_for_function("() => { const s = Differences.state(); return s.by === 2 && !s.busy && !s.say; }", timeout=90000); pg.wait_for_timeout(200)
    for q in [pg.locator('#pane_main .ct-mk g').nth(i).bounding_box() for i in range(min(4, pg.locator('#pane_main .ct-mk g').count()))]:
        ox, oy = q['x'] + q['width'] / 2, q['y'] + q['height'] / 2
        pg.mouse.dblclick(ox, oy); pg.wait_for_timeout(600); assert pg.evaluate(cwid) > 1.8 * sw0 and pg.locator('.fd').count() == 0, ('double-click on an outline zooms in', q)
        pg.keyboard.down('Shift'); pg.mouse.dblclick(ox, oy); pg.keyboard.up('Shift'); pg.wait_for_timeout(600); assert abs(pg.evaluate(cwid) - sw0) < 3 and pg.locator('.fd').count() == 0, 'and out again'
        pg.click('#pane_main .pane__vbar button[title="Fit height to panel"]'); pg.wait_for_timeout(200)
    pg.click('#ct_rfinds'); pg.uncheck('#ct_mk'); pg.click('#ct_ralign'); pg.wait_for_timeout(250)      # (without outlines from here on: a click in the picture below must not open one)
    cx, cy = bb['x'] + bb['width'] * 0.7, bb['y'] + bb['height'] / 2
    pg.mouse.click(cx, cy); pg.wait_for_timeout(400); assert abs(pg.evaluate(cwid) - sw0) < 1, 'a single click does not zoom (0.21.0)'
    pg.mouse.dblclick(cx, cy); pg.wait_for_timeout(300)
    sw1 = pg.evaluate(cwid); assert sw1 > 1.8 * sw0, ('zoomed in', sw0, sw1)
    pg.keyboard.down('Shift'); pg.mouse.dblclick(cx, cy); pg.keyboard.up('Shift'); pg.wait_for_timeout(300)
    assert abs(pg.evaluate(cwid) - sw0) < 3, 'zoomed out again'
    pg.click('#pane_main .pane__vbar button[title="Fit height to panel"]') if pg.locator('#pane_main .pane__vbar button[title="Fit height to panel"]').count() else None
    assert pg.evaluate("CompareTab.fly()") == 'align'
    pg.hover('#ct_rview'); pg.wait_for_timeout(250); assert pg.evaluate("CompareTab.fly()") == 'align', 'not at once'
    pg.wait_for_timeout(500); assert pg.evaluate("CompareTab.fly()") == 'view' and pg.evaluate("CompareTab.flyPinned()") == 'align', 'after a moment'
    pg.hover('#ct_ralign'); pg.wait_for_timeout(800); assert pg.evaluate("CompareTab.fly()") == 'align'
    # 0.21.0 (owner): a fly-out opened only by resting the pointer closes again when the pointer leaves the panel (the one opened with a
    # click comes back); one opened with a click stays; the pictures never move
    wsb = pg.locator('#workspace').bounding_box(); mb = pg.locator('#pane_main').bounding_box()
    def away(): pg.mouse.move(cx, cy); pg.wait_for_timeout(700)
    pg.hover('#ct_rview'); pg.wait_for_timeout(750); assert pg.evaluate("CompareTab.fly()") == 'view'
    away(); assert pg.evaluate("CompareTab.fly()") == 'align', 'back to the fly-out opened with a click'
    pg.click('#ct_rview'); pg.wait_for_timeout(250); assert pg.evaluate("CompareTab.flyPinned()") == 'view'
    away(); assert pg.evaluate("CompareTab.fly()") == 'view', 'opened with a click: it stays'
    pg.click('#ct_rview'); pg.wait_for_timeout(350); assert pg.evaluate("CompareTab.fly()") is None and not pg.is_visible('#ct_fly')
    assert pg.locator('#workspace').bounding_box()['x'] < wsb['x'] - 200, 'closed: the pictures get the room again'
    wsb = pg.locator('#workspace').bounding_box(); mb = pg.locator('#pane_main').bounding_box()
    pg.mouse.move(cx, cy); pg.wait_for_timeout(100)
    pg.hover('#ct_rpages'); pg.wait_for_timeout(750); assert pg.evaluate("CompareTab.fly()") == 'pages' and pg.is_visible('#ct_psec') and pg.evaluate("CompareTab.flyPinned()") is None
    assert pg.locator('#workspace').bounding_box() == wsb and pg.locator('#pane_main').bounding_box() == mb, 'the pictures stay where they are'
    pg.hover('#ct_list li[data-i="0"]'); pg.wait_for_timeout(600); assert pg.evaluate("CompareTab.fly()") == 'pages', 'inside the fly-out it stays'
    away(); assert pg.evaluate("CompareTab.fly()") is None and not pg.is_visible('#ct_fly'), 'closed again'
    pg.hover('#ct_rpages'); pg.wait_for_timeout(750); pg.click('#ct_rpages'); pg.wait_for_timeout(200)
    away(); assert pg.evaluate("CompareTab.fly()") == 'pages' and pg.evaluate("CompareTab.flyPinned()") == 'pages', 'a click on the icon of a fly-out opened by resting keeps it open'
    # resting on a copy square opens the list of copies (a fly-out like the others), and it closes again
    pg.hover('#ct_c2b'); pg.wait_for_timeout(750)
    assert pg.is_visible('#ct_pick') and pg.evaluate("CompareTab.fly()") == 'copy' and pg.locator('#ct_pick input').count() == 0, 'the list of copies, without a search field'
    away(); assert not pg.is_visible('#ct_pick') and pg.evaluate("CompareTab.fly()") == 'pages'
    # resting on the strip of the folded panel brings it out over the pictures, and it folds away again
    pg.click('#ct_sidebtn'); pg.wait_for_timeout(300); assert not pg.is_visible('.ct-side'); wsf = pg.locator('#workspace').bounding_box()
    pg.mouse.move(cx, cy); pg.wait_for_timeout(100); pg.hover('#ct_sidebtn'); pg.wait_for_timeout(750)
    assert pg.is_visible('.ct-side') and pg.is_visible('#ct_psec') and 'ct-peek' in pg.get_attribute('div.result_container', 'class') and pg.locator('#workspace').bounding_box() == wsf
    away(); assert not pg.is_visible('.ct-side'), 'folded away again'
    pg.click('#ct_sidebtn'); pg.wait_for_timeout(300); assert pg.is_visible('.ct-side') and pg.evaluate("CompareTab.fly()") == 'pages'
    pg.evaluate("CompareTab.fly('align')"); pg.wait_for_timeout(200)
    pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + 40); pg.wait_for_timeout(200)
    pg.focus('#ct_c1')
    pg.evaluate("document.activeElement && document.activeElement.blur()")
    pg.keyboard.press('PageDown'); wait_aligned(pg, 'key page down'); assert 'Page 3' in where(pg), where(pg)
    assert pg.get_attribute('#ct_mhead', 'aria-expanded') == 'true', '0.24.0: the music sub-menu stays open from page to page'
    pg.keyboard.press('PageUp'); pg.keyboard.press('PageUp'); wait_aligned(pg, 'key page up x2'); assert 'Page 1' in where(pg), where(pg)
    # the arrow keys no longer turn pages or change copies (they move the picture, as in the base app)
    for k in ('ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'): pg.keyboard.press(k)
    pg.wait_for_timeout(500)
    assert 'Page 1' in where(pg) and pg.evaluate("document.getElementById('ct_c1').selectedOptions[0].text") == 'A-Test' and pg.evaluate("document.getElementById('ct_c2').selectedOptions[0].text") == 'B-Test', 'arrow keys leave page and copies alone'
    pg.click('#ct_prev'); assert 'first page to compare' in pg.inner_text('.ct-toast'), 'no page before the first'
    # the page list (the Pages fly-out): click a row, search
    pg.click('#ct_rpages'); pg.wait_for_timeout(250)
    pg.fill('#ct_q', '4'); assert pg.locator('#ct_list li[data-i]').count() == 1, pg.inner_text('#ct_list')
    pg.click('#ct_list li[data-i="3"]'); wait_aligned(pg, 'list click'); assert 'Page 4' in where(pg), where(pg)
    pg.fill('#ct_q', ''); assert pg.locator('#ct_list li[data-i]').count() == 4
    # item 6a (0.15.0: without the ‹ › buttons): the keys , and . step through the copies as copy 2 (copy 1 is left out); then copy 2 = C (has only two pages): rows 3 and 4 are marked, and "next" skips them
    assert pg.locator('#ct_c2up, #ct_c2dn').count() == 0, 'no ‹ › beside the copies'
    # 0.20.0 (owner: "I absolutely prefer the short title inside the coloured squares"): short names (0.21.0, owner: the only way)
    assert pg.locator('#ct_nbar').count() == 0 and pg.inner_text('#ct_c1s') == 'A-Test'
    pg.click('#ct_more'); pg.wait_for_timeout(200); assert pg.locator('#ws-fmenu [data-m=names-bar]').count() == 0 and pg.locator('#ws-fmenu [data-m=font]').count() == 0, 'no colour bar and no font menu any more'
    pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
    if pg.is_visible('#ws-fmenu'): pg.mouse.click(cx, cy); pg.wait_for_timeout(150)
    bg = pg.evaluate("getComputedStyle(document.querySelector('.ct-copy.c1 .ct-cname')).backgroundColor"); assert bg == 'rgb(0, 70, 200)', ('copy 1 on its colour', bg)
    assert pg.evaluate("getComputedStyle(document.querySelector('.ct-copy.c1 .ct-cname')).color") == 'rgb(255, 255, 255)', 'white letters on the dark blue'
    pg.evaluate("(id) => BookWorkspace.tab.setShortName(id, 'Augsburg-Long')", pg.evaluate("BookWorkspace.tab.state().pair[0]")); pg.evaluate("CompareTab.namesChanged()"); pg.wait_for_timeout(300)      # (set in the Pages tab; the Compare tab draws the names when it is shown)
    assert pg.inner_text('#ct_c1s') == 'Augsburg' and 'A-Test' in pg.get_attribute('#ct_c1b', 'title'), 'at most 8 letters; the full name on the mouse'
    pg.evaluate("(id) => BookWorkspace.tab.setShortName(id, '')", pg.evaluate("BookWorkspace.tab.state().pair[0]")); pg.wait_for_timeout(200)
    # a click on a copy opens all copies, one to a line, in a fly-out like the others (0.21.0, owner): the names only, the two chosen on
    # their colours; Esc closes it, a click chooses
    pin0 = pg.evaluate("CompareTab.flyPinned()")
    pg.click('#ct_c2b'); pg.wait_for_timeout(250)
    assert pg.is_visible('#ct_pick') and pg.locator('#ct_pick button[data-id]').count() == 3 and 'Choose copy 2' in pg.inner_text('#ct_pick')
    assert pg.locator('#ct_pick button.is1').inner_text().startswith('A-Test') and pg.locator('#ct_pick button.is2').inner_text().startswith('B-Test')
    assert pg.evaluate("getComputedStyle(document.querySelector('#ct_pick button.is1')).backgroundColor") == 'rgb(0, 70, 200)' and pg.evaluate("getComputedStyle(document.querySelector('#ct_pick button.is2')).backgroundColor") == 'rgb(230, 0, 0)'
    pkb = pg.locator('#ct_pick').bounding_box(); fb = pg.locator('#ct_fly').bounding_box(); assert pkb['x'] == 72 and abs(pkb['height'] - fb['height']) <= 1, ('as tall as the other fly-outs', pkb, fb)
    pg.wait_for_timeout(800); assert pg.is_visible('#ct_pick'), 'opened with a click: it stays'
    pg.keyboard.press('Escape'); pg.wait_for_timeout(250); assert not pg.is_visible('#ct_pick') and pg.evaluate("CompareTab.fly()") == pin0, 'Esc: back to the fly-out that was open'
    pg.evaluate("document.activeElement && document.activeElement.blur()")
    pg.keyboard.press('.'); pg.wait_for_timeout(300); assert pg.evaluate("document.getElementById('ct_c2').selectedOptions[0].text") == 'C-Test', 'key . = next copy'
    pg.keyboard.press(','); wait_aligned(pg, 'key , back to B'); assert pg.evaluate("document.getElementById('ct_c2').selectedOptions[0].text") == 'B-Test'
    pg.select_option('#ct_c2', label='C-Test'); pg.wait_for_selector('.ct-busy.bad:visible', timeout=20000)
    assert 'C-Test has no page' in pg.inner_text('.ct-busy'), pg.inner_text('.ct-busy')      # page 4 does not exist in copy C
    assert pg.locator('#ct_list li.miss').count() == 2, pg.locator('#ct_list li.miss').count()
    pg.click('#ct_list li[data-i="0"]'); wait_aligned(pg, 'row 1 with C')
    # 0.24.0: copy C has TIFF scans (LZW, Deflate): shown and aligned like the others; exported pictures say what they show (js/export-meta.js)
    inf = pg.evaluate("BCExportInfo()"); assert inf['file2'] == 'p1.tif' and inf['copy2'] == 'C-Test' and inf['copy1'] == 'A-Test' and inf['tiles'] == 'Standard', inf
    assert pg.evaluate("CompareTab.lastTiles().unmatched_tiles") < 0.3, pg.evaluate("CompareTab.lastTiles().unmatched_tiles")
    # 0.26.0 (owner: "When you save pictures, open a dialogue that lets you choose the format (png as the recommended default option, jpeg as
    # an extra option) and that gives you the option to add a caption strip. Have Notula remember what the user chose last for the caption strip")
    def dialog(m):
        pg.click('#ct_more'); assert pg.locator('#ws-fmenu [data-m="x-strip"], #ws-fmenu [data-m="x-png"], #ws-fmenu [data-m="x-jpeg"]').count() == 0, 'the choices are in the dialog now'
        pg.click('#ws-fmenu [data-m="%s"]' % m); pg.wait_for_selector('#bc-xdlg #xd-ok', timeout=5000)
    def export(m, fmt=None, strip=None):
        dialog(m)
        if fmt: pg.check('#xd-fmt-' + fmt)
        if strip is not None: (pg.check if strip else pg.uncheck)('#xd-strip')
        with pg.expect_download() as dl:
            pg.click('#xd-ok')
        assert pg.locator('#bc-xdlg').count() == 0, 'the dialog closes'
        return dl.value.suggested_filename, open(dl.value.path(), 'rb').read()
    from io import BytesIO
    dialog('x-view')
    assert pg.is_checked('#xd-fmt-png') and not pg.is_checked('#xd-fmt-jpeg') and 'recommended' in pg.inner_text('#bc-xdlg label.xopt >> nth=0') and not pg.is_checked('#xd-strip'), 'PNG preselected, no strip at first'
    assert 'A-Test (copy 1) and C-Test (copy 2)' in pg.inner_text('#bc-xdlg'), pg.inner_text('#bc-xdlg')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200); assert pg.locator('#bc-xdlg').count() == 0, 'Esc: nothing saved'
    n1, b1 = export('x-view'); im1 = Image.open(BytesIO(b1))
    assert n1 == 'A-Test + C-Test, Page 1, superimposed.png' and b'iTXt' in b1 and b'Copy 2\x00\x00\x00\x00\x00C-Test (scan: p1.tif)' in b1 and b'Copy 1 color' in b1, (n1, b1[:400])
    assert im1.text.get('Copy 1', '').startswith('A-Test') and 'Standard' in im1.text.get('Fine alignment', ''), im1.text
    n2, b2 = export('x-view', strip=True); im2 = Image.open(BytesIO(b2))
    assert im2.size[0] == im1.size[0] and im2.size[1] > im1.size[1] + 40, ('a white strip under the picture', im1.size, im2.size)
    dialog('x-toggle'); assert pg.locator('#xd-fmt-png').count() == 0 and 'GIF' in pg.inner_text('#bc-xdlg') and pg.is_checked('#xd-strip'), 'GIF: no choice of format; the strip as chosen last'
    pg.click('#xd-no'); pg.wait_for_timeout(150)
    n3, b3 = export('x-toggle', strip=False); assert n3 == 'A-Test + C-Test, Page 1, toggle.gif' and b3[:6] == b'GIF89a' and b'\x21\xfe' in b3 and b'C-Test' in b3, n3
    assert not pg.evaluate("BCExport.stripOn()"), 'the last choice of the strip is remembered'
    # JPEG as an extra choice (0.25.0): the same name with .jpg, the information in EXIF and a JPEG comment; PNG preselected again next time
    n4, b4 = export('x-view', fmt='jpeg'); im4 = Image.open(BytesIO(b4)); ex4 = im4.getexif()
    assert n4 == 'A-Test + C-Test, Page 1, superimposed.jpg' and im4.format == 'JPEG' and im4.size == im1.size and len(b4) < len(b1), (n4, im4.format, im4.size, len(b4), len(b1))
    assert 'C-Test (scan: p1.tif)' in ex4.get(0x010e, '') and b'\xff\xfe' in b4[:4000] and 'Copy 1: A-Test' in ex4.get(0x9c9c, b'').decode('utf-16-le', 'ignore'), dict(ex4)
    dialog('x-view'); assert pg.is_checked('#xd-fmt-png'), 'PNG preselected every time'; pg.click('#xd-no'); pg.wait_for_timeout(150)
    print('  TIFF copy and exports:', n1, im1.size, im2.size, n3, len(b3), n4, len(b4))
    # 0.25.0 (owner: "after switching you stay in the same area you have zoomed in on"): zoomed in, then another copy 2, another copy 1
    vp = pg.locator('#pane_main .pane__vp').bounding_box(); pg.mouse.dblclick(vp['x'] + vp['width'] * 0.4, vp['y'] + vp['height'] * 0.3); pg.wait_for_timeout(300)
    view = lambda: pg.evaluate("BCPaneView.get().pane_main")
    v0 = view(); assert v0['z'] > 1.8, v0
    pg.select_option('#ct_c2', label='B-Test'); wait_aligned(pg, 'copy 2 B, zoomed in'); v1 = view()
    assert abs(v1['z'] - v0['z']) < 1e-6 and abs(v1['cx'] - v0['cx']) < 1e-4 and abs(v1['cy'] - v0['cy']) < 1e-4, ('another copy 2: the same place', v0, v1)
    pg.select_option('#ct_c1', label='C-Test'); wait_aligned(pg, 'copy 1 C, zoomed in'); v2 = view()
    assert 0.6 * v0['z'] < v2['z'] < 1.6 * v0['z'] and abs(v2['cx'] - v0['cx']) < 0.08 and abs(v2['cy'] - v0['cy']) < 0.08, ('another copy 1: the same place of the page', v0, v2)
    pg.select_option('#ct_c1', label='A-Test'); wait_aligned(pg, 'copy 1 A again'); pg.select_option('#ct_c2', label='C-Test'); wait_aligned(pg, 'copy 2 C again')
    v3 = view(); assert abs(v3['z'] - v0['z']) < 0.25 * v0['z'], (v0, v3)
    print('  zoom kept when the copies change:', [round(v['z'], 2) for v in (v0, v1, v2, v3)])
    pg.click('#ct_next'); wait_aligned(pg, 'row 2 with C'); assert 'Page 2' in where(pg), where(pg)
    assert pg.evaluate("BCPaneView.get().pane_main.z") == 1, 'another page: the whole page again'
    pg.click('#ct_next'); assert 'last page to compare' in pg.inner_text('.ct-toast'), 'rows 3 and 4 lack a page in C: skipped'
    assert pg.locator('#ct_skip').count() == 0, '0.16.0: no tick box - pages one copy lacks are always skipped'
    # copy 2: the up arrow button of the panel goes back to B (there are no keys for switching copies any more)
    pg.click('#ct_list li[data-i="0"]'); wait_aligned(pg, 'row 1 again')
    pg.select_option('#ct_c2', label='B-Test'); wait_aligned(pg, 'copy 2 back to B'); assert pg.evaluate("document.getElementById('ct_c2').selectedOptions[0].text") == 'B-Test' and pg.inner_text('#ct_c2s') == 'B-Test'
    # ---------------------------------------------------------------- 0.14.0 (owner, idea F): no teal bar; views, link and navigation in the left panel
    def vis(sel): return pg.evaluate("(s) => { const e = document.querySelector(s); return !!e && e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden'; }", sel)
    assert pg.evaluate("[...document.querySelectorAll('#compare_screen > footer .bar')].filter(b => b.offsetParent !== null).length") == 0, 'no teal bar below the pictures'
    assert not vis('#back') and not vis('#compare') and not vis('#visualisation_select') and not vis('#link_toggle') and not vis('#more'), 'no Back button, no old menus or buttons in the Compare tab'
    side = pg.locator('.ct-side').bounding_box(); nav = pg.locator('#ct_nav').bounding_box()
    for sel in ('#ct_prev', '#ct_next', '#ct_where'):
        bb = pg.locator(sel).bounding_box()
        assert bb['x'] >= side['x'] - 1 and bb['x'] + bb['width'] <= side['x'] + side['width'] + 1 and bb['y'] >= nav['y'] - 1, (sel, 'the page navigation is at the bottom of the left panel', bb, nav)
    vp = pg.viewport_size
    assert abs(nav['y'] + nav['height'] - (pg.locator('#ct_map').bounding_box()['y'])) <= 2 or nav['y'] + nav['height'] >= vp['height'] - 30, ('pinned to the bottom', nav)
    assert pg.evaluate("getComputedStyle(document.querySelector('#ct_where b')).fontWeight") == '700', 'the page name is bold'
    # the View fly-out: six views (0.19.0, owner: highlighted rows with a check mark, no round buttons); the options of the chosen view only
    assert pg.inner_text('#ct_vval') == 'Superimposed'
    pg.click('#ct_rview'); pg.wait_for_timeout(350); assert pg.get_attribute('#ct_rview', 'aria-pressed') == 'true' and pg.is_visible('#ct_vlist')
    assert pg.evaluate("getComputedStyle(document.querySelector('#ct_vlist .ct-radio')).display") == 'none' and pg.evaluate("getComputedStyle(document.querySelector('#ct_v_diff'), '::after').content") == '"\u2713"'
    assert pg.evaluate("getComputedStyle(document.querySelector('#ct_v_diff')).backgroundColor") != pg.evaluate("getComputedStyle(document.querySelector('#ct_v_toggle')).backgroundColor"), 'the chosen view is highlighted'
    assert [t.strip() for t in pg.locator('#ct_vlist .ct-vrow .nm').all_inner_texts()] == ['Superimposed', 'Toggle', 'Top and bottom', 'Left and right', 'Copy 1', 'Copy 2']
    assert pg.get_attribute('#ct_v_diff', 'aria-checked') == 'true' and pg.locator('#ct_vlist [role=radio][aria-checked=true]').count() == 1
    assert pg.get_attribute('#ct_v_onlyimage1', 'title') == 'A-Test' and pg.get_attribute('#ct_v_onlyimage2', 'title') == 'B-Test', 'the tip of Copy 1 / Copy 2 is the name the owner gave the copy'
    def optH(v): return pg.evaluate("(v) => document.querySelector('#ct_vo_' + v).getBoundingClientRect().height", v)
    assert vis('#ct_colors') and vis('#ct_paper') and optH('toggle') < 1 and optH('onlyimage2') < 1, 'only the options of the chosen view are open'
    sq = pg.evaluate("[...document.querySelectorAll('#ct_colors rect')].map(r => r.getAttribute('fill').toLowerCase())"); assert sq == ['#e60000', '#0046c8'], ('the colour squares: copy 2 behind, copy 1 in front', sq)
    pg.click('#ct_v_toggle'); pg.wait_for_timeout(450)
    assert pg.inner_text('#ct_vval') == 'Toggle' and pg.get_attribute('#ct_v_toggle', 'aria-checked') == 'true' and optH('diff') < 1 and optH('toggle') > 20, 'Toggle chosen: its speed unfolds, the Superimposed options fold away'
    # 0.16.0 (owner): no label over the toggling picture; the name of the copy on screen lights up in the left panel, in turn
    assert not pg.is_visible('#pane_main .pane__label'), 'no "Toggle" label over the picture'
    seen = set()
    for _ in range(16):
        pg.wait_for_timeout(110)
        lit = pg.evaluate("[...document.querySelectorAll('.ct-side.ct-toggling .ct-copy.lit')].map(e => e.classList.contains('c1') ? 1 : 2)")
        assert len(lit) == 1, lit; seen.add(lit[0])
    assert seen == {1, 2}, ('copy 1 and copy 2 light up in turn', seen)
    assert pg.get_attribute('#ct_speed button[data-sp="2"]', 'aria-pressed') == 'true'
    pg.click('#ct_speed button[data-sp="4"]'); pg.wait_for_timeout(150)
    assert pg.evaluate("document.querySelector('#toggle button.mdc-tab.active').dataset.speed") == '4' and pg.get_attribute('#ct_speed button[data-sp="4"]', 'aria-pressed') == 'true', 'Fast'
    pg.click('#ct_speed button[data-sp="2"]'); pg.wait_for_timeout(100)
    pg.keyboard.press('3'); pg.wait_for_timeout(300); assert pg.inner_text('#ct_vval') == 'Top and bottom', 'key 3 = Top and bottom'
    assert pg.locator('.ct-side.ct-toggling').count() == 0 and pg.locator('.ct-copy.lit').count() == 0, 'the names are lit only while toggling'
    assert not pg.is_visible('#pane_o1 .pane__label') and not pg.is_visible('#pane_o2 .pane__label'), '0.16.0: no labels over the two pictures'
    pg.keyboard.press('5'); pg.wait_for_timeout(450); assert pg.inner_text('#ct_vval') == 'Copy 1', 'key 5 = only copy 1'
    assert vis('#o1_note') and optH('onlyimage2') < 1, 'copy 1 is never changed: a note instead of the switch'
    assert not pg.is_visible('#pane_o1 .pane__label'), '0.16.0: no label over the picture'
    # N1: in the Copy 2 view, Aligned | Original scan (under its name in the panel)
    pg.keyboard.press('6'); pg.wait_for_timeout(450); assert pg.inner_text('#ct_vval') == 'Copy 2' and vis('#o2_switch') and optH('onlyimage1') < 1
    assert not pg.is_visible('#pane_o2 .pane__label') and pg.get_attribute('#o2_switch button[data-o2=aligned]', 'aria-pressed') == 'true'
    px_al = pg.evaluate("(() => { const c = document.querySelector('#pane_o2 canvas'); return [c.width, c.height, c.toDataURL().length]; })()")
    pg.click('#o2_switch button[data-o2=original]'); pg.wait_for_timeout(400)
    px_or = pg.evaluate("(() => { const c = document.querySelector('#pane_o2 canvas'); return [c.width, c.height, c.toDataURL().length]; })()")
    assert px_or[:2] == px_al[:2] and px_or[2] != px_al[2] and pg.evaluate("BCCopy2View.original()"), ('the original scan is drawn into the same frame', px_al, px_or)
    # 0.24.0 (owner): the same switch in Top and bottom and in Left and right (one choice for the three views where copy 2 stands alone)
    pg.keyboard.press('3'); pg.wait_for_timeout(400); assert pg.evaluate("BCCopy2View.original()") and vis('#ct_vo_topbottom #o2_switch'), 'Top and bottom: the original scan too'
    pg.keyboard.press('4'); pg.wait_for_timeout(400); assert pg.evaluate("BCCopy2View.original()") and vis('#ct_vo_leftright #o2_switch'), 'Left and right: the original scan too'
    pg.click('#o2_switch button[data-o2=aligned]'); pg.wait_for_timeout(300); assert not pg.evaluate("BCCopy2View.original()")
    pg.click('#o2_switch button[data-o2=original]'); pg.wait_for_timeout(300); assert pg.evaluate("BCCopy2View.original()")
    pg.keyboard.press('1'); pg.wait_for_timeout(400); assert not pg.evaluate("BCCopy2View.original()"), 'Superimposed always shows copy 2 aligned'
    pg.keyboard.press('6'); pg.wait_for_timeout(400); assert pg.evaluate("BCCopy2View.original()"), 'the choice is kept for the Copy 2 view'
    pg.click('#o2_switch button[data-o2=aligned]'); pg.wait_for_timeout(300)
    pg.click('#ct_v_diff'); pg.wait_for_timeout(300); assert pg.inner_text('#ct_vval') == 'Superimposed'
    # the link of the panels: a button with the link symbol, crossed out when the panels move on their own
    assert pg.get_attribute('#ct_link', 'aria-pressed') == 'true' and 'Zoom and move all panels together' in pg.inner_text('#ct_link') and pg.evaluate("BCLink.linked()")
    assert pg.evaluate("getComputedStyle(document.querySelector('#ct_link .ct-linkx')).opacity") == '0'
    assert pg.evaluate("getComputedStyle(document.querySelector('#ct_link')).backgroundColor") in ('rgba(0, 0, 0, 0)', 'transparent'), '0.16.0: no coloured background, the symbol says it'
    pg.click('#ct_link'); pg.wait_for_timeout(300)
    assert pg.get_attribute('#ct_link', 'aria-pressed') == 'false' and not pg.evaluate("BCLink.linked()") and pg.evaluate("getComputedStyle(document.querySelector('#ct_link .ct-linkx')).opacity") == '1', 'unlinked: the symbol is crossed out'
    zc = lambda: pg.evaluate("['pane_main', 'pane_o1', 'pane_o2'].map(id => { const v = document.querySelector('#' + id + ' .pane__vbar'); return !!v && getComputedStyle(v).display !== 'none'; })")      # (the side panels may be folded away: their buttons are judged by display)
    assert zc() == [True, True, True], ('unlinked: every picture has its own zoom buttons', zc())
    pg.click('#ct_link'); pg.wait_for_timeout(250); assert pg.evaluate("BCLink.linked()")
    assert zc() == [True, False, False], ('0.17.0 (owner, to try): linked, one column of zoom buttons', zc())
    # the View section folds too, and is remembered
    # one fly-out at a time beside the rail: a second click on its icon closes it (the rail stays), and it is remembered
    pg.click('#ct_rview'); pg.wait_for_timeout(350); assert pg.get_attribute('#ct_rview', 'aria-pressed') == 'false' and not pg.is_visible('#ct_vlist') and pg.evaluate("localStorage.getItem('bookcompare_fly')") == 'none'
    assert vis('.ct-rail') and 'folded' not in pg.get_attribute('#ct_nav', 'class') and pg.locator('#ct_nav').bounding_box()['x'] == 0, 'no fly-out: the navigation stays at the bottom of the rail (0.21.0)'
    pg.click('#ct_rview'); pg.wait_for_timeout(350); assert pg.get_attribute('#ct_rview', 'aria-pressed') == 'true' and pg.evaluate("localStorage.getItem('bookcompare_fly')") == 'view'
    # the panel folded away: the slim strip at the left edge, and the navigation stays as a small card in the bottom left corner beside it
    pg.click('#ct_sidebtn'); pg.wait_for_timeout(500)
    assert not vis('.ct-side') and not vis('.ct-sline') and pg.locator('#ct_sidebtn').bounding_box()['width'] == 20, 'the strip is left of the panel'
    assert vis('#ct_prev') and vis('#ct_next') and vis('#ct_where') and 'folded' in pg.get_attribute('#ct_nav', 'class')
    nav2 = pg.locator('#ct_nav').bounding_box(); assert abs(nav2['x'] - 20) <= 1 and nav2['width'] <= 110 and nav2['y'] > vp['height'] / 2, ('a small card at the bottom left', nav2)
    assert pg.locator('#workspace').bounding_box()['x'] <= 22, 'the pictures get the width'
    pg.click('#ct_next'); wait_aligned(pg, 'next page with the panel folded'); pg.click('#ct_prev'); wait_aligned(pg, 'back')
    pg.click('#ct_sidebtn'); pg.wait_for_timeout(400); assert vis('.ct-side') and 'folded' not in pg.get_attribute('#ct_nav', 'class')
    # the colour note of the Superimposed view names the copies the way the grid does (not "image 1" / "image 2")
    wait_aligned(pg, 'difference again')
    assert not pg.is_visible('#pane_main .pane__label'), 'no colour legend over the superimposed picture (0.15.0: the names stand on their colours in the left panel)'
    # the one menu (⋮ in the top bar): Project, Export and Help; the export entries work here; Escape closes it
    pg.click('#ct_more'); pg.wait_for_timeout(300)
    heads = [t.strip().upper() for t in pg.locator('#ws-fmenu .ws-mhead').all_inner_texts()]
    assert heads == ['PROJECT', 'EXPORT', 'HELP'], heads                                     # (0.21.0: no "Names of the copies")
    assert all(pg.locator('#ws-fmenu [data-m=%s]' % m_).count() == 0 for m_ in ('ref', 'bg', 'help', 'speed')), '0.16.0: no reference copy, background, "How … works" or speed test entries'
    assert pg.locator('#ws-fmenu [data-m=x-view]').is_enabled() and pg.locator('#ws-fmenu [data-m=save]').count() == 1 and pg.locator('#ws-fmenu [data-m=about]').count() == 1
    mb = pg.locator('#ws-fmenu .ws-menu').bounding_box()
    top_el = pg.evaluate("(p) => { const e = document.elementFromPoint(p[0], p[1]); return e ? (e.closest('#ws-fmenu') ? 'menu' : e.className) : 'none'; }", [mb['x'] + mb['width'] / 2, mb['y'] + mb['height'] - 6])
    assert top_el == 'menu', 'the menu is above everything: ' + str(top_el)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200); assert pg.locator('#ws-fmenu').count() == 0
    pg.click('#ct_more'); pg.wait_for_timeout(200); pg.click('#ws-fmenu [data-m=about]'); pg.wait_for_timeout(300)
    assert pg.is_visible('#ws-float .ws-dlg') and 'About Book Compare' in pg.inner_text('#ws-float .ws-dlg'), 'dialogs open over the Compare tab'
    pg.click('#ws-float [data-close]'); pg.wait_for_timeout(200); assert pg.locator('#ws-float').count() == 0
    pg.click('#ct_helpbtn'); pg.wait_for_timeout(300); assert 'Page Down' in pg.inner_text('#ws-float .ws-dlg'), 'the keys are in the help'
    pg.click('#ws-float [data-close]'); pg.wait_for_timeout(200)
    # 0.19.0 (owner): Jost, and no other font to choose any more
    ff = lambda sel: pg.evaluate("(s) => getComputedStyle(document.querySelector(s)).fontFamily", sel)
    assert pg.evaluate("document.documentElement.getAttribute('data-bcfont')") == 'jost' and 'BC Jost' in ff('#ct_where b') and 'BC Jost' in ff('#ct_list li'), 'Jost'
    assert pg.evaluate("typeof window.BC_FONTS") == 'undefined', 'the font list is gone'
    assert pg.evaluate("[...document.querySelectorAll('.material-icons')].every(e => getComputedStyle(e).fontFamily.indexOf('Material Icons') >= 0)"), 'the icons keep their font'
    # 0.16.0 (owner): the text of the program cannot be selected; the search field can
    assert pg.evaluate("getComputedStyle(document.querySelector('#ct_where b')).userSelect") == 'none' and pg.evaluate("getComputedStyle(document.querySelector('#ct_q')).userSelect") != 'none'
    # ---------------------------------------------------------------- flags
    pg.click('#ct_rpages'); pg.wait_for_timeout(300); assert pg.is_visible('#ct_list'), 'the Pages fly-out'
    pg.evaluate("document.activeElement && document.activeElement.blur()")
    assert pg.is_hidden('#ct_filters') and pg.is_hidden('#ct_fcols'), 'nothing flagged yet: no filter chips'
    # 0.18.0 (owner): no flag button in the navigation; the right mouse button on a page in the list offers the six colours (and Remove flag)
    assert pg.locator('#ct_flag').count() == 0 and pg.locator('#ct_nav button').count() == 2, 'only the two page buttons are left in the navigation'
    flagged = lambda i: pg.evaluate("(i) => BookWorkspace.tab.rowInfo(i).flag", i)
    pg.locator('#ct_list li[data-i="0"]').click(button='right'); pg.wait_for_timeout(150)
    assert pg.is_visible('#ct_flagpal') and pg.locator('#ct_flagpal button[data-c]').count() == 6 and pg.locator('#ct_flagpal .rm').count() == 0 and 'Flag Page 1' in pg.inner_text('#ct_flagpal'), pg.inner_text('#ct_flagpal')
    lb = pg.locator('#ct_list li[data-i="0"]').bounding_box(); fb = pg.locator('#ct_flagpal').bounding_box()
    assert abs(fb['x'] - (lb['x'] + lb['width'] / 2)) < 3 and abs(fb['y'] - (lb['y'] + lb['height'] / 2)) < 3, ('the colours open at the pointer', lb, fb)
    pg.click('#ct_flagpal button[data-c="0"]'); pg.wait_for_timeout(100)
    assert pg.is_hidden('#ct_flagpal') and flagged(0) == 0
    assert pg.locator('#ct_list li[data-i="0"] svg.ct-fl').count() == 1 and 'Flagged 1' in pg.inner_text('#ct_filters'), pg.inner_text('#ct_filters')
    assert fcolor(pg, 0) == 'rgb(239, 71, 111)', fcolor(pg, 0)                      # the first colour of the palette
    pg.click('#ct_next'); wait_aligned(pg, 'flag page 2'); assert 'Page 2' in where(pg)
    assert flagged(1) is None, 'flags belong to a page: page 2 is not flagged'
    pg.evaluate("document.activeElement && document.activeElement.blur()")
    pg.keyboard.press('f'); assert flagged(1) == 0 and 'Flagged 2' in pg.inner_text('#ct_filters')       # key F flags
    pg.keyboard.press('f'); assert flagged(1) is None and 'Flagged 1' in pg.inner_text('#ct_filters')     # and removes
    pg.locator('#ct_list li[data-i="1"]').click(button='right'); pg.click('#ct_flagpal button[data-c="3"]')      # green, on a page that is not the one on screen too
    assert pg.is_hidden('#ct_flagpal') and fcolor(pg, 1) == 'rgb(6, 214, 160)', fcolor(pg, 1)
    pg.locator('#ct_list li[data-i="1"]').click(button='right'); assert pg.is_visible('#ct_flagpal') and 'Flag of Page 2' in pg.inner_text('#ct_flagpal')
    pg.keyboard.press('Escape'); assert pg.is_hidden('#ct_flagpal'), 'Escape closes the colours'
    pg.locator('#ct_list li[data-i="1"]').click(button='right'); pg.mouse.click(700, 400); pg.wait_for_timeout(100); assert pg.is_hidden('#ct_flagpal'), 'a click elsewhere closes them'
    pg.locator('#ct_list li[data-i="1"]').click(button='right'); pg.click('#ct_flagpal .rm'); assert flagged(1) is None and 'Flagged 1' in pg.inner_text('#ct_filters')
    pg.locator('#ct_list li[data-i="1"]').click(button='right'); pg.click('#ct_flagpal button[data-c="0"]')
    pg.locator('#ct_list li[data-i="1"]').click(button='right'); pg.click('#ct_flagpal button[data-c="3"]')       # flags now: page 1 pink-red, page 2 green (was pink-red)
    assert pg.evaluate("[...document.querySelectorAll('#ct_list li svg.ct-fl')].length") == 2
    # the list filter
    pg.click('#ct_filters [data-f=flag]'); assert pg.locator('#ct_list li[data-i]').count() == 2 and pg.is_visible('#ct_fcols') and pg.locator('#ct_fcols button').count() == 6
    pg.click('#ct_fcols button[data-c="4"]'); assert pg.locator('#ct_list li[data-i]').count() == 0 and 'No flagged page in this color' in pg.inner_text('#ct_list')
    pg.click('#ct_fcols button[data-c="4"]'); assert pg.locator('#ct_list li[data-i]').count() == 2
    pg.click('#ct_fcols button[data-c="3"]'); assert pg.locator('#ct_list li[data-i]').count() == 1 and pg.locator('#ct_list li[data-i="1"]').count() == 1
    pg.click('#ct_filters [data-f=all]'); assert pg.locator('#ct_list li[data-i]').count() == 4 and pg.is_hidden('#ct_fcols')
    # ---------------------------------------------------------------- the book map
    vb = pg.get_attribute('#ct_mapsvg', 'viewBox').split(); assert vb[0] == '0' and vb[3] == '12' and float(vb[2]) > 300, vb          # drawn in real pixels
    assert pg.locator('#ct_mapsvg rect[style*="fill"]').count() == 2, 'one coloured tick per flag'
    assert pg.evaluate("document.querySelector('#ct_map .ct-map-in').offsetHeight") <= 10, 'closed: a thin line'
    box = pg.locator('#ct_map').bounding_box(); pg.mouse.move(box['x'] + box['width'] / 2, box['y'] + 3); pg.wait_for_timeout(700)
    assert pg.evaluate("document.querySelector('#ct_map .ct-map-in').offsetHeight") >= 38, 'the pointer comes near: the map opens'
    sb = pg.locator('#ct_mapsvg').bounding_box()
    def at(row, n=4): return sb['x'] + (row + 0.5) / n * sb['width'], sb['y'] + sb['height'] / 2
    pg.mouse.move(*at(2)); pg.wait_for_timeout(300)
    assert pg.is_visible('#ct_tip') and 'Page 3' in pg.inner_text('#ct_tip'), pg.inner_text('#ct_tip')
    for _ in range(40):
        if pg.locator('#ct_tip img').count(): break
        pg.wait_for_timeout(250)
    assert pg.locator('#ct_tip img').count() == 1, 'a small picture of that page: ' + pg.inner_text('#ct_tip')
    pg.mouse.move(*at(1)); pg.wait_for_timeout(200); assert 'Page 2' in pg.inner_text('#ct_tip') and 'Flagged (green)' in pg.inner_text('#ct_tip'), pg.inner_text('#ct_tip')
    pg.mouse.click(*at(2)); wait_aligned(pg, 'map click'); assert 'Page 3' in where(pg), where(pg)       # a click jumps there
    pg.mouse.move(*at(0)); pg.wait_for_timeout(100); pg.mouse.click(*at(0)); wait_aligned(pg, 'map click first'); assert 'Page 1' in where(pg)
    # a page that one copy lacks: grey tick; the click goes to the nearest page both have
    pg.select_option('#ct_c2', label='C-Test'); wait_aligned(pg, 'copy C on the map')
    assert pg.locator('#ct_mapsvg .mgap').count() == 2, 'two pages are missing in C'
    box = pg.locator('#ct_map').bounding_box(); pg.mouse.move(box['x'] + box['width'] / 2, box['y'] + 3); pg.wait_for_timeout(700)
    sb = pg.locator('#ct_mapsvg').bounding_box(); pg.mouse.move(*at(3)); pg.wait_for_timeout(200)
    assert 'No page in C-Test' in pg.inner_text('#ct_tip'), pg.inner_text('#ct_tip')
    pg.mouse.click(*at(3)); wait_aligned(pg, 'map click on a gap'); assert 'Page 2' in where(pg), 'nearest page both copies have: ' + where(pg)
    pg.select_option('#ct_c2', label='B-Test'); wait_aligned(pg, 'back to B')
    assert pg.locator('#ct_mapsvg .mgap').count() == 0
    # pinned: stays open without the pointer; saved for next time
    box = pg.locator('#ct_map').bounding_box(); pg.mouse.move(box['x'] + box['width'] / 2, box['y'] + 3); pg.wait_for_timeout(700)
    pg.click('#ct_pin'); pg.mouse.move(700, 300); pg.wait_for_timeout(900)
    assert pg.evaluate("document.getElementById('ct_map').classList.contains('pinned')") and pg.evaluate("document.querySelector('#ct_map .ct-map-in').offsetHeight") >= 38, 'pinned: stays open'
    assert pg.evaluate("localStorage.getItem('bc-map-pinned')") == '1'
    pg.click('#ct_pin'); pg.mouse.move(700, 300); pg.wait_for_timeout(900)
    assert pg.evaluate("document.querySelector('#ct_map .ct-map-in').offsetHeight") <= 10, 'unpinned: closes again'
    # the flags show in the Pages grid, and the Pages view can undo them
    pg.click('#ct_tab_pages'); pg.wait_for_timeout(500)
    assert pg.locator('#ws .ws-lbl[data-r="0"] svg.ws-flag').count() == 1 and pg.locator('#ws .ws-lbl[data-r="1"] svg.ws-flag').count() == 1 and pg.locator('#ws .ws-lbl[data-r="2"] svg.ws-flag').count() == 0
    assert pg.evaluate("getComputedStyle(document.querySelector('#ws .ws-lbl[data-r=\"1\"] svg.ws-flag')).color") == 'rgb(6, 214, 160)'
    pg.locator('#ws-vp').focus() if pg.locator('#ws-vp').count() else None
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(300)
    assert pg.evaluate("getComputedStyle(document.querySelector('#ws .ws-lbl[data-r=\"1\"] svg.ws-flag')).color") == 'rgb(239, 71, 111)', 'undo: the colour change is taken back'
    pg.keyboard.press('Control+Shift+z'); pg.wait_for_timeout(300)
    assert pg.evaluate("getComputedStyle(document.querySelector('#ws .ws-lbl[data-r=\"1\"] svg.ws-flag')).color") == 'rgb(6, 214, 160)', 'redo'
    pg.locator('#ws .ws-lbl[data-r="0"]').first.click(); pg.wait_for_timeout(300); pg.click('#ws-compare'); wait_aligned(pg, 'back from the pages')
    # ---------------------------------------------------------------- annotations (on page 2 of the book, pair A + B)
    pg.click('#ct_list li[data-i="1"]'); wait_aligned(pg, 'annotations: page 2'); assert 'Page 2' in where(pg), where(pg)
    # 0.11.0: the tools are folded behind the pen button in the zoom column of the superimposed picture, right above the "Scroll up" arrow
    assert pg.is_visible('#ct_pen') and not pg.is_visible('.ct-atools') and pg.get_attribute('#ct_pen', 'aria-expanded') == 'false'
    assert pg.evaluate("document.getElementById('ct_pen').nextElementSibling.title") == 'Scroll up'
    pg.click('#ct_pen'); pg.wait_for_timeout(150)
    assert pg.is_visible('.ct-atools') and pg.locator('.ct-atools button[data-t]').count() == 4 and pg.get_attribute('#ct_pen', 'aria-expanded') == 'true'
    pb = pg.locator('#ct_pen').bounding_box(); tb = pg.locator('.ct-atools').bounding_box()
    assert tb['x'] + tb['width'] <= pb['x'] + 2 and abs(tb['y'] - pb['y']) < 4, ('the tools stand to the left of the pen', pb, tb)
    def anns(): return pg.evaluate("BookWorkspace.tab.annList(1)")
    def svgbox(sel='#pane_main .ct-ann svg'): return pg.locator(sel).bounding_box()
    def pt(fx, fy):
        b = svgbox(); return b['x'] + fx * b['width'], b['y'] + fy * b['height']
    assert anns() == [] and pg.locator('#pane_main .ct-ann svg [data-id]').count() == 0
    pg.click('.ct-atools [data-t=ellipse]'); assert pg.get_attribute('.ct-atools [data-t=ellipse]', 'aria-pressed') == 'true'
    pg.mouse.move(*pt(0.20, 0.20)); pg.mouse.down(); pg.mouse.move(*pt(0.30, 0.25)); pg.mouse.move(*pt(0.40, 0.30)); pg.mouse.up(); pg.wait_for_timeout(200)
    a = anns(); assert len(a) == 1 and a[0]['t'] == 'ellipse', a
    assert abs(a[0]['x'] - 0.20) < 0.02 and abs(a[0]['y'] - 0.20) < 0.02 and abs(a[0]['w'] - 0.20) < 0.02 and abs(a[0]['h'] - 0.10) < 0.02, a   # stored as fractions of the picture
    assert pg.get_attribute('.ct-atools [data-t=select]', 'aria-pressed') == 'true', 'after drawing: back to the select tool'
    assert pg.is_visible('.ct-annocard') and 'Circle' in pg.inner_text('.ct-annocard') and 'Drawn with A-Test and B-Test' in pg.inner_text('.ct-annocard')
    assert pg.evaluate("document.activeElement && document.activeElement.id") == 'ct_annText', 'the comment box is ready for typing'
    pg.keyboard.type('Owner added a mark?'); assert anns()[0]['text'] == 'Owner added a mark?'
    pg.click('#fold_strip'); pg.wait_for_timeout(500)                                                          # (drawn there once the two small panels are open)
    assert pg.locator('#pane_o1 .ct-ann svg ellipse').count() == 1 and pg.locator('#pane_o2 .ct-ann svg ellipse').count() == 1, 'shown on copy 1 and copy 2 as well'
    assert pg.locator('#pane_o1 .ct-ann svg [data-id]').count() == 0, 'but only changed on the superimposed picture'
    pg.screenshot(path=SHOTS + '/annot1.png') if SHOTS else None
    pg.click('#fold_strip'); pg.wait_for_timeout(400)
    pg.keyboard.press('Escape'); assert pg.locator('.ct-annocard').count() == 0, 'Escape closes the comment box'
    pg.click('.ct-atools [data-t=rect]'); pg.mouse.click(*pt(0.65, 0.55)); pg.wait_for_timeout(200)      # a click without dragging: a rectangle of a usual size
    a = anns(); assert len(a) == 2 and a[1]['t'] == 'rect' and a[1]['w'] > 0.03 and a[1]['h'] > 0.02, a
    pg.keyboard.press('Escape')
    pg.click('.ct-atools [data-t=note]'); pg.mouse.click(*pt(0.30, 0.70)); pg.wait_for_timeout(200)
    a = anns(); assert len(a) == 3 and a[2]['t'] == 'note' and abs(a[2]['x'] - 0.30) < 0.02, a
    assert 'Text note' in pg.inner_text('.ct-annocard')
    pg.click('#ct_acol'); assert pg.locator('#ct_apal button').count() == 6
    pg.click('#ct_apal button[data-c="3"]'); assert pg.is_hidden('#ct_apal')
    assert anns()[2]['col'] == 3, 'the colour of the selected annotation changes with it'
    pg.keyboard.type('x') if False else None
    pg.screenshot(path=SHOTS + '/annot2.png') if SHOTS else None
    # move: drag the rectangle; resize: drag its corner handle
    before = anns()[1]; cx, cy = pt(before['x'] + before['w'] / 2, before['y'] + before['h'] / 2)
    pg.mouse.move(cx, cy); pg.mouse.down(); pg.mouse.move(cx + 20, cy + 10); pg.mouse.move(cx + 40, cy + 20); pg.mouse.up(); pg.wait_for_timeout(200)
    after = anns()[1]; assert after['x'] > before['x'] + 0.005 and after['y'] > before['y'] + 0.005 and abs(after['w'] - before['w']) < 1e-6, (before, after)
    hb = pg.locator('#pane_main .ct-ann svg [data-h=se]').bounding_box(); hx, hy = hb['x'] + hb['width'] / 2, hb['y'] + hb['height'] / 2
    pg.mouse.move(hx, hy); pg.mouse.down(); pg.mouse.move(hx + 15, hy + 15); pg.mouse.move(hx + 30, hy + 30); pg.mouse.up(); pg.wait_for_timeout(200)
    grown = anns()[1]; assert grown['w'] > after['w'] + 0.005 and grown['h'] > after['h'] + 0.005 and abs(grown['x'] - after['x']) < 1e-6, (after, grown)
    assert 'Page 2' in where(pg) and pg.locator('#ct_list li[data-i="1"] svg.ct-an').count() == 1, 'the page list shows that this page has annotations'
    # delete (key), hide (eye), other pages show none
    pg.keyboard.press('Delete'); assert len(anns()) == 2 and pg.locator('.ct-annocard').count() == 0
    pg.click('#ct_aeye'); assert pg.locator('#pane_main .ct-ann svg *').count() == 0 and pg.locator('#pane_o1 .ct-ann svg *').count() == 0, 'hidden everywhere'
    pg.click('#ct_aeye'); assert pg.locator('#pane_main .ct-ann svg [data-id]').count() == 2
    pg.click('#ct_next'); wait_aligned(pg, 'annotations: next page'); assert pg.locator('#pane_main .ct-ann svg [data-id]').count() == 0 and pg.locator('#ct_list li[data-i="2"] svg.ct-an').count() == 0
    pg.click('#ct_prev'); wait_aligned(pg, 'annotations: back'); assert pg.locator('#pane_main .ct-ann svg [data-id]').count() == 2, 'they belong to the page'
    # another pair of copies: the annotations of the page are there too (and say that their position can be a little off)
    pg.select_option('#ct_c2', label='C-Test'); wait_aligned(pg, 'annotations: pair A + C'); assert pg.locator('#pane_main .ct-ann svg [data-id]').count() == 2
    pg.click('#pane_main .ct-ann svg ellipse[data-id]'); assert 'a little off' in pg.inner_text('.ct-annocard'), pg.inner_text('.ct-annocard')
    assert pg.input_value('#ct_annText') == 'Owner added a mark?'
    pg.keyboard.press('Escape') if False else None
    pg.select_option('#ct_c2', label='B-Test'); wait_aligned(pg, 'annotations: back to A + B')
    # the Pages view can undo what was done (the colour change of the note was the last step before the move, the move, the resize, the delete)
    pg.click('#ct_tab_pages'); pg.wait_for_timeout(500)
    pg.locator('#ws-vp').focus() if pg.locator('#ws-vp').count() else None
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(300); assert len(anns()) == 3, 'undo: the deleted annotation is back'
    pg.keyboard.press('Control+Shift+z'); pg.wait_for_timeout(300); assert len(anns()) == 2
    pg.locator('#ws .ws-lbl[data-r="1"]').first.click(); pg.wait_for_timeout(300); pg.click('#ws-compare'); wait_aligned(pg, 'annotations: back from the pages')
    assert pg.locator('#pane_main .ct-ann svg [data-id]').count() == 2
    # ---------------------------------------------------------------- 0.18.0 (owner): no focus-mode button; the tabs and the buttons beside them
    # stand exactly where they stand in the Pages tab, so nothing moves when one switches
    def row_now(): return pg.evaluate("BookWorkspace.tab.state().row")
    wait_aligned(pg, 'tabs start'); assert row_now() == 1 and pg.locator('#ct_focusbtn').count() == 0
    bx = lambda sels: [(round(b['x']), round(b['y']), round(b['width'])) for b in (pg.locator(q).bounding_box() for q in sels)]
    tc = bx(['#ct_tab_pages', '#ct_tab_compare', '#ct_helpbtn', '#ct_more', '#ct_save'])
    pg.click('#ct_tab_pages'); pg.wait_for_timeout(500)
    tp = bx(['#ws .ws-tab >> nth=0', '#ws .ws-tab >> nth=1', '#ws .ws-top [data-act=help]', '#ws-more', '#ws-save'])
    assert all(abs(p1[0] - p2[0]) <= 1 and abs(p1[1] - p2[1]) <= 1 and abs(p1[2] - p2[2]) <= 1 for p1, p2 in zip(tc[:4], tp[:4])), (tc, tp)
    pg.locator('#ws .ws-lbl[data-r="1"]').first.click(); pg.wait_for_timeout(300); pg.click('#ws-compare'); wait_aligned(pg, 'tabs: back from the pages')
    # the Pages tab and back: the same pair and row are shown again without aligning anew
    pg.click('#ct_tab_pages'); pg.wait_for_timeout(500)
    assert not pg.evaluate("document.getElementById('ws').hidden"), 'Pages layer visible'
    assert pg.locator('#ws .ws-hname').count() == 3
    pg.click('#ws-compare'); pg.wait_for_timeout(700)
    assert pg.is_visible('.ct-top') and not pg.is_visible('.ct-busy'), 'same pair and row: shown at once'
    # the teal bar has no Back button any more: the Pages tab is the way back
    assert not pg.is_visible('#back'), 'no Back button in the Compare tab'
    pg.click('#ct_tab_pages'); pg.wait_for_timeout(500); assert not pg.evaluate("document.getElementById('ws').hidden")
    # 0.16.0 (owner): no menu entry for the reference copy; opening the Compare tab without one explains it and offers to choose one, with
    # "Don't warn me again" for this project (automatic tests see this window only when they ask for it)
    pg.evaluate("window.BC_TEST_REFWARN = true"); pg.click('#ws-compare'); pg.wait_for_selector('#ws-float #rf-ok', timeout=10000)
    dlg = pg.inner_text('#ws-float .ws-dlg'); assert 'Choose a reference copy' in dlg and 'double-click' in dlg and '(proposed' in dlg and pg.is_visible('#rf-nowarn'), dlg
    pg.click('#rf-cancel'); pg.wait_for_timeout(300); assert pg.locator('#ws-float').count() == 0 and pg.evaluate("BookWorkspace.tab.refCopy()") is None
    pg.click('#ct_tab_pages'); pg.wait_for_timeout(400); pg.click('#ws-compare'); pg.wait_for_selector('#ws-float #rf-ok', timeout=10000)
    pg.check('#rf-nowarn'); pg.click('#rf-cancel'); pg.wait_for_timeout(300)
    pg.click('#ct_tab_pages'); pg.wait_for_timeout(400); pg.click('#ws-compare'); pg.wait_for_timeout(800)
    assert pg.locator('#ws-float .ws-dlg').count() == 0, '"Don\'t warn me again": no window'
    pg.evaluate("window.BC_TEST_REFWARN = false"); pg.click('#ct_tab_pages'); pg.wait_for_timeout(400)
    # item 20: a double-click on a cell compares that page with the reference copy (or, without one, with copy 1)
    pair0 = pg.evaluate("BookWorkspace.tab.state().pair"); third = [cc['id'] for cc in pg.evaluate("BookWorkspace.tab.state().copies") if cc['id'] not in pair0][0]
    ci3 = [cc['id'] for cc in pg.evaluate("BookWorkspace.tab.state().copies")].index(third)
    r3 = pg.evaluate("([a, c]) => { for (let r = 0; r < BookWorkspace.tab.rowCount(); r++) if (BookWorkspace.tab.cellKey(a, r) && BookWorkspace.tab.cellKey(c, r)) return r; return -1; }", [pair0[0], third])
    pg.evaluate("r => { const v = document.getElementById('ws-vp'); if (v) v.scrollTop = Math.max(0, r * 40 - 40); }", r3); pg.wait_for_timeout(200)
    pg.locator('#ws .ws-cell.filled[data-c="%d"][data-r="%d"]' % (ci3, r3)).dblclick(); wait_aligned(pg, 'double-click')
    st3 = pg.evaluate("BookWorkspace.tab.state()"); assert st3['pair'] == [pair0[0], third] and st3['row'] == r3 and pg.is_visible('#ct_list'), st3
    # 0.15.0 (owner): back in the Pages tab, the page shown in the Compare tab is selected (in the column of copy 1) and in view
    pg.evaluate("() => { const v = document.getElementById('ws-vp'); if (v) v.scrollTop = 0; }")
    pg.click('#ct_tab_pages'); pg.wait_for_timeout(400)
    ci1 = [cc['id'] for cc in pg.evaluate("BookWorkspace.tab.state().copies")].index(pair0[0])
    sel = pg.locator('#ws .ws-cell.sel'); assert sel.count() == 1 and sel.get_attribute('data-r') == str(r3) and sel.get_attribute('data-c') == str(ci1), (r3, ci1, sel.count() and sel.get_attribute('data-r'))
    vb = pg.locator('#ws-vp').bounding_box(); sb = sel.bounding_box(); assert sb['y'] >= vb['y'] - 1 and sb['y'] + sb['height'] <= vb['y'] + vb['height'] + 1, 'the selected page is in view'
    # 0.21.0 (owner: "The program should open on what you had opened last"): Continue goes on in the tab that was open last in the project
    tabs = pg.evaluate("JSON.parse(localStorage.getItem('bookcompare_lasttab') || '{}')"); assert list(tabs.values())[-1] == 'pages', tabs
    pg.click('#ws-more'); pg.wait_for_timeout(200); pg.click('#ws-menu [data-m=start]'); pg.wait_for_timeout(600)
    assert pg.is_visible('#start_continue'); pg.click('#start_continue'); pg.wait_for_timeout(900)
    assert not pg.evaluate("document.getElementById('ws').hidden") and not pg.evaluate("CompareTab.isOpen()"), 'Continue: the Pages tab, as last time'
    pg.click('#ws-compare'); wait_aligned(pg, 'compare before going to the start screen')
    assert list(pg.evaluate("JSON.parse(localStorage.getItem('bookcompare_lasttab') || '{}')").values())[-1] == 'compare'
    pg.click('#ct_more'); pg.wait_for_timeout(200); pg.click('#ws-fmenu [data-m=start]'); pg.wait_for_timeout(600)
    pg.click('#start_continue'); wait_aligned(pg, 'continue in the Compare tab')
    assert pg.evaluate("CompareTab.isOpen()") and pg.evaluate("document.getElementById('ws').hidden"), 'Continue: the Compare tab, as last time'
    pg.click('#ct_tab_pages'); pg.wait_for_timeout(400)
    # 0.15.0 (owner): "New project" in the Compare tab goes to the (empty) Pages tab
    pg.locator('#ws .ws-cell.filled').first.dblclick(); wait_aligned(pg, 'compare again')
    pg.evaluate("BookWorkspace.tab && 0"); pg.click('#ct_more'); pg.wait_for_timeout(200); pg.click('#ws-fmenu [data-m=new]'); pg.wait_for_timeout(600)
    if pg.locator('#ws-float .ws-dlg, #ws-scrim .ws-dlg').count():                         # (unsaved changes: confirm)
        pg.locator('#ws-float .ws-dlg button.primary, #ws-scrim .ws-dlg button.primary').first.click(); pg.wait_for_timeout(600)
    assert not pg.evaluate("document.getElementById('ws').hidden") and not pg.evaluate("CompareTab.isOpen()"), 'the Pages tab is shown'
    assert pg.locator('#ws .ws-hname').count() == 0, 'and it is empty'
    c.close(); stop_helper()
    print('  %s: ok' % kind)

try:
    with sync_playwright() as p:
        for kind in os.environ.get('BOOKCOMPARE_BROWSERS', 'chromium,firefox').split(','):
            scenario(p, kind)
    assert BEFORE == snapshot(), 'scan folders must be unchanged'
    assert not errs, errs
    print('ALL COMPARE TAB TESTS PASSED')
finally:
    stop_helper(); shutil.rmtree(TMP, ignore_errors=True)
