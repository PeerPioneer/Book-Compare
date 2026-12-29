#!/usr/bin/env python3
""""Mark differences" (js/differences.js, research/js/differences.js) in the program: six made-up copies of a page, each turned, scaled and specked a little.
In D, E and F a word stands elsewhere; B alone has a big blot. The outlines must show the word, not the blot; a click shows the place in every copy;
"No difference here" and a recorded finding make an outline go away, and both are kept in the project. Through the desktop program's scan reader."""
import hashlib, json, math, os, random, shutil, subprocess, sys, tempfile, time, urllib.request
from PIL import Image, ImageDraw, ImageFilter
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common
REPO = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
if not shutil.which('node'):
    print('SKIPPED: Node is not installed'); sys.exit(0)
TMP = os.path.realpath(tempfile.mkdtemp(prefix='bc_diff_')); BOOKS = os.path.join(TMP, 'Books'); PROJ = os.path.join(TMP, 'Project'); PICKS = os.path.join(TMP, 'picks.txt')
for d in (BOOKS, PROJ, os.path.join(TMP, 'data')): os.makedirs(d)
open(PICKS, 'w').close()
PORT = int(os.environ.get('BOOKCOMPARE_HELPER_PORT', '8798')); BASE = 'http://localhost:%d' % PORT; proc = None; errs = []

W, H = 1500, 2100; R = random.Random(5)
LETTERS = [(x, y, R.randrange(1, 16)) for y in range(220, 1880, 62) for x in range(190, 1300, 33) if R.random() > 0.16]
WORD = [(620, 1088), (653, 1088), (686, 1088), (719, 1088), (752, 1088)]; MOVE = 270; BLOT = (420, 600, 500, 680); LOOSE = (883, 1522)
def page(name):
    im = Image.new('RGB', (W, H), (238, 232, 218)); d = ImageDraw.Draw(im); ink = (40, 34, 30)
    def glyph(x, y, k):
        d.rectangle((x, y, x + 5, y + 34), fill=ink)
        if k & 1: d.rectangle((x, y, x + 23, y + 5), fill=ink)
        if k & 2: d.rectangle((x, y + 29, x + 23, y + 34), fill=ink)
        if k & 4: d.rectangle((x + 18, y, x + 23, y + 34), fill=ink)
        if k & 8: d.rectangle((x, y + 14, x + 23, y + 19), fill=ink)
    for x, y, k in LETTERS:
        if not (y == 1088 and 590 < x < 1060) and not (y == LOOSE[1] and abs(x - LOOSE[0]) < 140): glyph(x, y, k)
    for i in range(4): glyph(LOOSE[0] - 48 + 33 * i + (13 if name == 'D' else 0), LOOSE[1], 15 - i)      # (a loose word: moved a little in one copy only)
    for i, (x, y) in enumerate(WORD): glyph(x + (MOVE if name in 'DEF' else 0), y, 5 + i)
    if name == 'B': d.ellipse(BLOT, fill=(60, 40, 30))
    q = random.Random(ord(name))
    for _ in range(260): x, y = q.randrange(W), q.randrange(H); d.ellipse((x, y, x + q.randrange(2, 5), y + q.randrange(2, 5)), fill=(90, 80, 70))
    a = {'A': 0, 'B': 0.7, 'C': -0.6, 'D': 0.4, 'E': -0.9, 'F': 1.0}[name]
    return im.rotate(a, Image.BICUBIC, fillcolor=(238, 232, 218)).filter(ImageFilter.GaussianBlur(0.6 + 0.1 * (ord(name) % 3)))
for n in 'ABCDEF':
    os.makedirs(os.path.join(BOOKS, n)); page(n).save(os.path.join(BOOKS, n, 'p1.jpg'), quality=92)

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
def state(pg): return pg.evaluate("Differences.state()")
def worked_out(pg, by, why):
    for _ in range(600):
        pg.wait_for_timeout(250); s = state(pg)
        if not s['busy'] and s.get('by') == by and (s['total'] or not s['say']): return s
        assert 'could not be' not in s['say'], (why, s)
    raise AssertionError((why, state(pg)))
def around(l, x, y): return [i for i, b in enumerate(l) if b[0] <= x / W <= b[2] and b[1] <= y / H <= b[3]]
def finds(pg, everything=True): return pg.evaluate("a => BookWorkspace.tab.findList(0, a)", everything)

def scenario(p, kind):
    for f in os.listdir(PROJ): os.remove(os.path.join(PROJ, f))
    b = getattr(p, kind).launch(); cx = b.new_context(viewport={'width': 1440, 'height': 900}); pg = cx.new_page()
    pg.on('pageerror', lambda e: errs.append(kind + ' PAGEERROR ' + str(e)))
    pg.on('console', lambda m: errs.append(kind + ' CONSOLE ' + m.text) if m.type == 'error' and '/api/' not in (m.location or {}).get('url', '') else None)
    start_helper(); workspace(pg)
    for n in 'ABCDEF': add(pg, n)
    ids = dict(pg.evaluate("BookWorkspace.tab.copyList().map(c => [c.name, c.id])"))
    pick(os.path.join(PROJ, 'Outlines.bookcompare')); pg.click('#ws-more'); pg.click('#ws-menu [data-m=save]'); pg.wait_for_timeout(1500)
    pg.evaluate("t => { BookWorkspace.tab.setRef(t.A); BookWorkspace.tab.setCopy(0, t.A); BookWorkspace.tab.setCopy(1, t.D); }", ids)
    pg.locator('#ws .ws-lbl[data-r="0"]').first.click(); pg.wait_for_timeout(300); pg.click('#ws-compare'); aligned(pg, 'A and D'); pg.click('#ct_rfinds')
    # --- only this pair is aligned: large patches of ink only, and the menu says why and offers to align the others ---------------------------
    s = worked_out(pg, 2, 'two copies'); assert 'Only large differences' in pg.inner_text('#df_say') and 'other 4 copies' in pg.inner_text('#df_rest') and s['short'] == 4, pg.inner_text('#df_say')
    assert around(s['open'], 698, 1105) and around(s['open'], 698 + MOVE, 1105), s['open']
    # --- all six looked at together: the word (where it stands in either copy) first, as clear differences ------------------------------------
    pg.click('#df_rest'); s = worked_out(pg, 6, 'six copies'); o = s['open']; assert s['short'] == 0 and pg.locator('#df_rest').count() == 0
    w = set(around(o, 698, 1105)) | set(around(o, 698 + MOVE, 1105)); assert w and min(w) == 0 and max(w) <= 1 and all(o[i][4] for i in w) and sum(b[4] for b in o) == len(w), (w, o)
    assert '%d clear difference' % len(w) in pg.inner_text('#df_say') and 'from 6 copies' in pg.inner_text('#df_say'), pg.inner_text('#df_say')
    assert pg.locator('#pane_main .ct-mk g.clear').count() == len(w)
    # --- a loose word that moved a little in copy D alone (no two groups) is kept as a possible difference ---------------------------------------------
    m = [k for k in pg.evaluate('CompareTab.lastTiles().marks') if k[4] >= 4.5]; l = around(o, LOOSE[0] + 12, LOOSE[1] + 17); assert l and not any(o[i][4] for i in l), (m, pg.evaluate('CompareTab.lastTiles().marks'), o)
    # --- the blot of one copy is not outlined; two copies with the same text have no clear difference; known pages open at once ------------------
    for c in 'BC':
        pg.select_option('#ct_c2', str(ids[c])); aligned(pg, 'A and ' + c); t = time.time(); pg.wait_for_timeout(200); s = worked_out(pg, 6, 'A and ' + c)
        assert time.time() - t < 8 and not any(x[4] for x in s['open']) and not around(s['open'], 460, 640), (c, s['open'])
        assert 'No clear difference' in pg.inner_text('#df_say') or 'No differences' in pg.inner_text('#df_say'), pg.inner_text('#df_say')
    # --- another copy as copy 1: the outlines lie on the same word of that scan ----------------------------------------------------------------
    pg.select_option('#ct_c2', str(ids['A'])); aligned(pg, 'x'); pg.select_option('#ct_c1', str(ids['F'])); aligned(pg, 'F and A'); pg.wait_for_timeout(200); s = worked_out(pg, 6, 'F and A')
    a = math.radians(1.0); turn = lambda x, y: (W / 2 + (x - W / 2) * math.cos(a) + (y - H / 2) * math.sin(a), H / 2 - (x - W / 2) * math.sin(a) + (y - H / 2) * math.cos(a))
    assert around(s['open'], *turn(698 + MOVE, 1105)), s['open'][:3]
    # --- N goes to the strongest one; a click shows it in every copy; "No difference here" puts it away and shows the next one --------------------
    pg.evaluate("document.activeElement && document.activeElement.blur()"); pg.keyboard.press('n'); pg.wait_for_timeout(300); assert pg.inner_text('#ct_mkpos').startswith('Outline 1 of'), pg.inner_text('#ct_mkpos')
    n0 = len(state(pg)['open']); r = pg.locator('.ct-mk g.cur rect').first.bounding_box(); pg.mouse.click(r['x'] + r['width'] / 2, r['y'] + r['height'] / 2); pg.wait_for_selector('.fd', timeout=5000); pg.wait_for_timeout(300)
    assert pg.is_visible('.fd') and 'Outline 1 of' in pg.inner_text('#fd_nav') and pg.locator('.fd-tile').count() == 6; pieces(pg, 'the first outline'); assert finds(pg) == [], 'looking saves nothing'
    pg.click('#fd_no'); pg.wait_for_timeout(400); f = finds(pg); assert len(f) == 1 and f[0]['no'] is True and finds(pg, False) == [] and len(state(pg)['open']) < n0, f
    # --- the next one is recorded: its outline goes too; the text does not know the place without a difference -------------------------------------
    assert pg.is_visible('.fd') and 'Outline 1 of' not in pg.inner_text('#fd_nav'); pieces(pg, 'the next outline'); n1 = len(state(pg)['open'])
    pg.fill('#fd_place', 'line 15'); pg.click('[data-rest=A]'); pg.wait_for_timeout(200); assert pg.locator('#fd_no').count() == 0 and len(state(pg)['open']) == n1 - 1
    pg.keyboard.press('Escape'); pg.keyboard.press('Escape'); pg.wait_for_timeout(400); assert pg.locator('.fd').count() == 0 and pg.locator('.fd-item').count() == 1 and pg.evaluate("Findings.text()").count('\n') < 5, pg.evaluate("Findings.text()")
    # --- kept in the project; "Forget" brings the outline back -----------------------------------------------------------------------------------
    for _ in range(60):
        pg.wait_for_timeout(250); sv = common.read_pack(os.path.join(PROJ, 'Outlines.bookcompare'))['project'].get('findings') or {}
        if len(sv.get('0', [])) == 2: break
    assert sorted(x.get('no', False) for x in sv['0']) == [False, True], sv
    pg.click('#fd_none'); pg.wait_for_timeout(300); assert len(finds(pg)) == 1 and len(state(pg)['open']) == n1 and pg.locator('#fd_none').count() == 0
    # --- switched off: nothing is drawn, N does nothing; on again: at once ------------------------------------------------------------------------
    pg.uncheck('#ct_mk'); pg.wait_for_timeout(200); assert not pg.is_visible('#ct_mknav') and pg.locator('#pane_main .ct-mk g').count() == 0
    pg.check('#ct_mk'); worked_out(pg, 6, 'switched on again')
    b.close(); stop_helper(); print('  %s: ok' % kind)

try:
    with sync_playwright() as p:
        for kind in os.environ.get('BOOKCOMPARE_BROWSERS', 'chromium,firefox').split(','): scenario(p, kind)
    assert BEFORE == scans(), 'scan folders must be unchanged'
    assert not errs, errs
    print('ALL DIFFERENCES TESTS PASSED')
finally:
    stop_helper(); shutil.rmtree(TMP, ignore_errors=True)
