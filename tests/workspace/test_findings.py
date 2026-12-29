#!/usr/bin/env python3
"""Findings (js/findings.js): a place clicked in the superimposed picture is shown in every copy, copies are put into groups, readings typed, everything
is saved in the project and exported as text. Through the desktop program's scan reader, with the real alignment.
The copies B and C are copy A turned, scaled and shifted by a KNOWN amount, so the test knows where the place must lie in them. Copy D lacks the page."""
import base64, hashlib, io, json, math, os, shutil, subprocess, sys, tempfile, time, urllib.request
from PIL import Image, ImageChops, ImageFilter, ImageStat
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common
REPO = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
if not shutil.which('node'):
    print('SKIPPED: Node is not installed'); sys.exit(0)
TMP = os.path.realpath(tempfile.mkdtemp(prefix='bc_find_')); BOOKS = os.path.join(TMP, 'Books'); PROJ = os.path.join(TMP, 'Project'); PICKS = os.path.join(TMP, 'picks.txt')
for d in (BOOKS, PROJ, os.path.join(TMP, 'data')): os.makedirs(d)
open(PICKS, 'w').close()
PORT = int(os.environ.get('BOOKCOMPARE_HELPER_PORT', '8797')); BASE = 'http://localhost:%d' % PORT; proc = None; errs = []
U = os.path.join(REPO, 'app', 'images', 'usecases')
PAGES = [Image.open(os.path.join(U, f)).convert('RGB') for f in ('book/case2-traherne2-a-original.jpg', 'music/case5-music-sheet-1.jpg')]

# the known movement: (x, y) of copy A -> turned by deg, scaled, shifted, on a page of another size
def moved(im, deg, k, dx, dy, W, H):
    a = math.radians(deg); c, s = k * math.cos(a), k * math.sin(a); W, H = round(im.width * W), round(im.height * H); dx *= im.width; dy *= im.height
    D = c * c + s * s; ic, is_ = c / D, s / D                                    # PIL wants the way back
    out = im.transform((W, H), Image.AFFINE, (ic, is_, -ic * dx - is_ * dy, -is_, ic, is_ * dx - ic * dy), Image.BICUBIC, fillcolor=(236, 232, 222))
    return out, lambda x, y: ((c * x - s * y + dx) / W, (s * x + c * y + dy) / H)
WAY = {'B': (1.4, 0.93, 0.07, 0.03, 1.05, 1.02), 'C': (-0.8, 1.06, 0.02, 0.05, 1.12, 1.15)}; TRUE = {}
for name in 'ABCD':
    os.makedirs(os.path.join(BOOKS, name))
    for i, im in enumerate(PAGES[:1] if name == 'D' else PAGES):
        out = im
        if name in WAY: out, f = moved(im, *WAY[name]); TRUE[name] = f            # (of the last page: the one the test marks)
        # B and C as phones and cameras save them: stored sideways, with a note (EXIF) to turn the picture when it is shown
        turn = {'B': (8, Image.ROTATE_270), 'C': (6, Image.ROTATE_90)}.get(name); ex = Image.Exif()
        if turn: ex[274] = turn[0]; out = out.transpose(turn[1])
        out.save(os.path.join(BOOKS, name, 'p%d.jpg' % (i + 1)), quality=93, exif=ex)

def scans(): return {os.path.relpath(os.path.join(d, x), BOOKS): hashlib.sha1(open(os.path.join(d, x), 'rb').read()).hexdigest() for d, _, l in os.walk(BOOKS) for x in l}
BEFORE = scans()

def start_helper():
    global proc
    proc = subprocess.Popen(['node', os.path.join(REPO, 'desktop', 'server.js'), '--port', str(PORT), '--data-dir', os.path.join(TMP, 'data'), '--test-pick-file', PICKS], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(80):
        try:
            if json.load(urllib.request.urlopen(BASE + '/api/ping', timeout=1)).get('app') == 'BookCompare': return
        except Exception: time.sleep(0.25)
    raise SystemExit('the scan reader did not start')
def stop_helper():
    global proc
    if proc and proc.poll() is None:
        try: urllib.request.urlopen(urllib.request.Request(BASE + '/api/quit', data=b'', method='POST', headers={'X-BookCompare': '1'}), timeout=3)
        except Exception: pass
        try: proc.wait(timeout=6)
        except Exception: proc.kill()
    proc = None
def pick(path):
    with open(PICKS, 'a', encoding='utf-8') as f: f.write(path + '\n')
def workspace(pg):
    pg.goto(BASE + '/index.html'); pg.wait_for_timeout(1200)
    for _ in range(8):
        btn = pg.locator('#onboarding button:visible').last
        if btn.count() == 0: break
        txt = btn.inner_text().strip(); btn.click(); pg.wait_for_timeout(300)
        if 'NEXT' not in txt.upper(): break
    pg.click('#books_btn'); pg.wait_for_timeout(900)
def add(pg, name):
    pick(os.path.join(BOOKS, name))
    pg.click('#ws .ws-tb[data-act=add]' if pg.locator('#ws .ws-tb[data-act=add]').count() else '#ws .ws-addbtn'); pg.wait_for_timeout(200)
    pg.click('#ac-folder'); pg.wait_for_timeout(900); pg.fill('#ac-name', name); pg.click('#ac-ok'); pg.wait_for_timeout(800)
def aligned(pg, why):
    for _ in range(480):
        pg.wait_for_timeout(250)
        if pg.evaluate("!document.querySelector('.ct-busy').offsetParent && !document.querySelector('div.result_container').classList.contains('ct-stale')"): return
        if pg.locator('.ct-busy.bad:visible').count(): raise AssertionError(why + ': ' + pg.inner_text('.ct-busy'))
    raise AssertionError(why + ': the alignment did not finish')
def pieces(pg, why):
    for _ in range(480):
        pg.wait_for_timeout(250); s = pg.evaluate("[...document.querySelectorAll('.fd-tile')].map(t => t.className + ' ' + t.querySelector('p').textContent)")
        assert not any(' bad' in x for x in s), (why, s)
        if s and all(' ok' in x for x in s): return
    raise AssertionError((why, s))
def picture(pg, name):
    u = pg.evaluate("n => [...document.querySelectorAll('.fd-tile')].find(t => t.querySelector('b').textContent === n).querySelector('canvas').toDataURL('image/png')", name)
    return Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('L').resize((240, 180)).filter(ImageFilter.GaussianBlur(1.2))
def apart(a, b): return ImageStat.Stat(ImageChops.difference(a, b)).mean[0]                # mean difference of two pieces, 0 to 255
def finds(pg, row=1): return pg.evaluate("r => BookWorkspace.tab.findList(r)", row)
def tile(pg, name): return pg.locator('.fd-tile').filter(has=pg.locator('b[title="%s"]' % name))
def saved(): return common.read_pack(os.path.join(PROJ, 'Finds.bookcompare'))['project'].get('findings')

def scenario(p, kind):
    for f in os.listdir(PROJ): os.remove(os.path.join(PROJ, f))
    b = getattr(p, kind).launch(); cx = b.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True); pg = cx.new_page()
    pg.on('pageerror', lambda e: errs.append(kind + ' PAGEERROR ' + str(e)))
    pg.on('console', lambda m: errs.append(kind + ' CONSOLE ' + m.text) if m.type == 'error' and '/api/' not in (m.location or {}).get('url', '') else None)
    start_helper(); workspace(pg)
    for n in 'ABCD': add(pg, n)
    ids = dict(pg.evaluate("BookWorkspace.tab.copyList().map(c => [c.name, c.id])"))
    pick(os.path.join(PROJ, 'Finds.bookcompare')); pg.click('#ws-more'); pg.click('#ws-menu [data-m=save]'); pg.wait_for_timeout(1500)
    pg.evaluate("BookWorkspace.tab.setRef(%d)" % ids['A'])
    pg.locator('#ws .ws-lbl[data-r="1"]').first.click(); pg.wait_for_timeout(300); pg.click('#ws-compare'); aligned(pg, 'A and B')
    # --- the menu: nothing recorded yet; "Mark a place", Esc cancels; a click in the picture opens the place in every copy --------------------
    pg.click('#ct_rfinds'); pg.wait_for_timeout(400); assert pg.is_visible('#fd_mark') and pg.locator('#fd_exp').count() == 0 and pg.locator('.fd-item').count() == 0
    pg.click('#fd_mark'); assert pg.get_attribute('#fd_mark', 'aria-pressed') == 'true'; pg.keyboard.press('Escape'); assert pg.get_attribute('#fd_mark', 'aria-pressed') == 'false'
    place = (0.42, 0.36)
    def on_page(q): r = pg.locator('.fd-pins').bounding_box(); return r['x'] + q[0] * r['width'], r['y'] + q[1] * r['height']
    pg.click('#fd_mark'); pg.mouse.click(*on_page(place)); pieces(pg, 'the place in every copy')
    assert pg.locator('.fd-tile').count() == 3 and 'D' in pg.inner_text('#fd_miss'), 'three copies have the page, D lacks it'
    # the pieces show the same spot, turned and scaled alike
    pa = picture(pg, 'A'); blank = apart(pa, Image.new('L', pa.size, int(ImageStat.Stat(pa).mean[0])))
    for n in 'BC': d = apart(pa, picture(pg, n)); assert d < 0.45 * blank, (n, d, blank)
    # looking saves nothing
    assert finds(pg) == [] and 'nothing recorded' in pg.inner_text('#fd_nav')
    # --- nothing printed there: one click
    pg.click('[data-none=B]'); assert pg.input_value('[data-read=B]') == '\u2297' and finds(pg)[0]['r'] == {'B': '\u2297'}; pg.fill('[data-read=B]', '')
    # --- letters: by click, by the key with the pointer on the copy, "the other n", taken back by a second click ------------------------------
    tile(pg, 'A').locator('[data-g=A]').click(); tile(pg, 'B').hover(); pg.keyboard.press('b'); pg.wait_for_timeout(200)
    f = finds(pg)[0]; assert f['g'] == {str(ids['A']): 'A', str(ids['B']): 'B'}, f
    tile(pg, 'B').locator('[data-g=B]').click(); assert str(ids['B']) not in finds(pg)[0]['g']
    assert 'Not checked yet: B, C.' in pg.inner_text('#fd_pre') and 'Page missing: D.' in pg.inner_text('#fd_pre'), pg.inner_text('#fd_pre')
    pg.click('[data-rest=B]'); pg.fill('#fd_place', '7:9'); pg.fill('[data-read=A]', 'lis'); pg.fill('[data-read=B]', 'Lücke <b>&'); pg.wait_for_timeout(200)
    assert pg.evaluate("document.getElementById('fd_pre').textContent") == 'Folio 1v\nGroup A: A.\nGroup B: B, C.\nPage missing: D.\n7:9\tA\tlis\n\tB\tLücke <b>&', pg.inner_text('#fd_pre')
    # where the place lies in the copies: the known movement, within 4 px at a page height of 3000
    f = finds(pg)[0]; a = f['at'][str(ids['A'])]
    for n in 'BC':
        q = f['at'][str(ids[n])]; t = TRUE[n](a[0] * PAGES[1].width, a[1] * PAGES[1].height); e = (abs(q[0] - t[0]) * 3000 * 0.7, abs(q[1] - t[1]) * 3000)
        assert max(e) < 4, (n, 'off by', e)
    pg.keyboard.press('Escape'); pg.keyboard.press('Escape'); pg.wait_for_timeout(400); assert pg.locator('.fd').count() == 0
    # --- the mark in the picture; with another copy as copy 1 it stands on the same spot of that copy ----------------------------------------
    def pin(): r = pg.locator('.fd-pin').first.bounding_box(); return r['x'] + r['width'] / 2, r['y'] + r['height'] / 2
    m, w = pin(), on_page(place); assert abs(m[0] - w[0]) < 2 and abs(m[1] - w[1]) < 2, (m, w)
    assert '7:9' in pg.inner_text('.fd-item') and pg.inner_text('#ct_fdval') == '1'
    pg.select_option('#ct_c1', str(ids['C'])); aligned(pg, 'C and B'); pg.wait_for_timeout(300)
    m, w = pin(), on_page(TRUE['C'](a[0] * PAGES[1].width, a[1] * PAGES[1].height)); assert abs(m[0] - w[0]) < 2 and abs(m[1] - w[1]) < 2, (m, w)
    # --- marked there with the key M (copy 1 is not the reference now): the place is found back on the reference and in the other copies -------
    q = TRUE['C'](0.6 * PAGES[1].width, 0.7 * PAGES[1].height); pg.mouse.move(*on_page((0.3, 0.3))); pg.mouse.move(*on_page(q)); pg.keyboard.press('m'); pieces(pg, 'marked on C')
    pg.click('[data-same]'); pg.fill('#fd_place', 'Line 3, column 2'); pg.wait_for_timeout(200)
    f = [x for x in finds(pg) if x['place'] != '7:9'][0]; r = pg.locator('.fd-pins').bounding_box(); tol = 1.5 / r['height'] + 4 / 3000
    a2 = f['at'][str(ids['A'])]; assert abs(a2[0] - 0.6) < 2 * tol and abs(a2[1] - 0.7) < tol, a2
    assert f['g'] == [x for x in finds(pg) if x['place'] == '7:9'][0]['g'] and f['r'] == {}, 'the groups are taken over, not the readings'
    # a third group; "?" = cannot be told
    pg.click('#fd_addg'); pg.fill('[data-read=C]', 'x'); tile(pg, 'C').locator('[data-g=C]').click(); tile(pg, 'B').locator('[data-g="?"]').click(); pg.click('#fd_back'); pg.wait_for_timeout(400)
    # --- the text of all findings: one set of groups for the page. "Line 3" has A | ? | C, "7:9" has A | B | B: three groups -------
    pg.click('#fd_exp'); pg.wait_for_timeout(200)
    txt = 'Folio 1v\nGroup A: A.\nGroup B: C.\nGroup C: B.\nPage missing: D.\nLine 3, column 2\n\tA\t(no reading given)\n\tB\tx\n\tC\t(uncertain)\n7:9\tA\tlis\n\tB, C\tLücke <b>&\n'
    assert pg.input_value('.fd-xtext') == txt, pg.input_value('.fd-xtext')
    with pg.expect_download() as dl: pg.click('#fd-xsave')
    raw = open(dl.value.path(), 'rb').read(); assert dl.value.suggested_filename == 'Finds - findings.txt' and raw.decode('utf-8') == '\ufeff' + txt.replace('\n', '\r\n'), (dl.value.suggested_filename, raw)
    pg.click('.acts [data-close]')
    # --- deleted (asked twice), undone in the Pages tab, saved in the project file ------------------------------------------------------------
    pg.locator('.fd-item').first.click(); pg.wait_for_timeout(300); pg.click('#fd_del'); assert len(finds(pg)) == 2; pg.click('#fd_del'); pg.wait_for_timeout(300); assert len(finds(pg)) == 1
    pg.click('#ct_tab_pages'); pg.wait_for_timeout(400); pg.keyboard.press('Control+z'); pg.wait_for_timeout(300); two = finds(pg); assert len(two) == 2, two
    for _ in range(60):
        pg.wait_for_timeout(250); s = saved()
        if s and s.get('1') == two: break
    assert saved() == {'1': two}, (saved(), two)
    # --- opened again: everything is there, and the pieces come from the stored alignments ---------------------------------------------------
    pg.close(); pg = cx.new_page(); pg.on('pageerror', lambda e: errs.append(kind + ' PAGEERROR ' + str(e))); workspace(pg)
    pick(os.path.join(PROJ, 'Finds.bookcompare')); pg.click('#ws-more'); pg.click('#ws-menu [data-m=open]'); pg.wait_for_timeout(2500)
    if not pg.evaluate("CompareTab.isOpen()"): pg.locator('#ws .ws-lbl[data-r="1"]').first.click(); pg.wait_for_timeout(300); pg.click('#ws-compare')
    aligned(pg, 'after opening again'); assert finds(pg) == two; pg.evaluate("CompareTab.fly('finds')"); pg.wait_for_timeout(300)
    t = time.time(); pg.locator('.fd-item').nth(1).click(); pieces(pg, 'opened again'); print('    every copy from the stored alignments: %.1f s' % (time.time() - t))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300); assert finds(pg) == two, 'opening a finding changes nothing'
    # --- "Save as" (29 Dec 2026: the new file started without the alignments): the new file has them all, the old one keeps them; onto the same file: nothing is lost
    stored = "JSON.stringify(Object.keys(BCResults.storedSync() || {}).sort())"; was = pg.evaluate(stored); assert was.count('.bin') >= 2, was; old = open(os.path.join(PROJ, 'Finds.bookcompare'), 'rb').read()
    for _ in range(2):
        pick(os.path.join(PROJ, 'Copy of it.bookcompare')); pg.evaluate("BookWorkspace.tab.saveAs()")
        for _ in range(60):
            pg.wait_for_timeout(250)
            if pg.evaluate("BookWorkspace.projectInfo().name") == 'Copy of it' and pg.evaluate(stored) == was: break
        assert pg.evaluate(stored) == was and finds(pg) == two, pg.evaluate(stored)
        nw = common.read_pack(os.path.join(PROJ, 'Copy of it.bookcompare')); assert sorted(nw['moves']) == json.loads(was) and nw['project']['findings'] == {'1': two}, sorted(nw['moves'])
    assert open(os.path.join(PROJ, 'Finds.bookcompare'), 'rb').read() == old, 'the old file is not touched'
    b.close(); stop_helper(); print('  %s: ok' % kind)

try:
    with sync_playwright() as p:
        for kind in os.environ.get('BOOKCOMPARE_BROWSERS', 'chromium,firefox').split(','): scenario(p, kind)
    assert BEFORE == scans(), 'scan folders must be unchanged'
    assert not errs, errs
    print('ALL FINDINGS TESTS PASSED')
finally:
    stop_helper(); shutil.rmtree(TMP, ignore_errors=True)
