#!/usr/bin/env python3
""""Mark differences" (js/differences.js, research/js/differences.js) in the program: six made-up copies of a page, each turned, scaled and specked a little.
In D, E and F a word stands elsewhere; B alone has a big blot. The outlines must show the word, not the blot; a click shows the place in every copy;
"No difference here" and a recorded finding make an outline go away, and both are kept in the project. On a second page two types stand a little
farther from copy to copy: on top of each other, sorted by shift, early / middle / late (js/on-top.js, research/js/stack.js). Through the desktop program's scan reader."""
import hashlib, json, math, os, random, re, shutil, subprocess, sys, tempfile, time, urllib.request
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
WORD = [(620, 1088), (653, 1088), (686, 1088), (719, 1088), (752, 1088)]; MOVE = 270; BLOT = (420, 600, 500, 680); LOOSE = (883, 1522); LET = (520, 1336); OTHER = (1048, 468)
UP = {'A': 0, 'B': 0, 'C': 1, 'D': 3, 'E': 4, 'F': 7}; DRIFT = (520, 902); DRIFT2 = (883, 1212)      # page 2: DRIFT stands higher from copy to copy, DRIFT2 farther to the right (in pixels of a page of 2100)
# LET: another letter in D, E, F (as the word), OTHER: in B, D, E
def page(name, second=False):
    im = Image.new('RGB', (W, H), (238, 232, 218)); d = ImageDraw.Draw(im); ink = (40, 34, 30)
    def glyph(x, y, k):
        d.rectangle((x, y, x + 5, y + 34), fill=ink)
        if k & 1: d.rectangle((x, y, x + 23, y + 5), fill=ink)
        if k & 2: d.rectangle((x, y + 29, x + 23, y + 34), fill=ink)
        if k & 4: d.rectangle((x + 18, y, x + 23, y + 34), fill=ink)
        if k & 8: d.rectangle((x, y + 14, x + 23, y + 19), fill=ink)
    if second:
        for x, y, k in LETTERS:
            if not any(y == q[1] and abs(x - q[0]) < 45 for q in (DRIFT, DRIFT2)): glyph(x, y, 1 + (3 * k + 5) % 15)
        glyph(DRIFT[0], DRIFT[1] - UP[name], 5); glyph(DRIFT2[0] + UP[name], DRIFT2[1], 7)
    for x, y, k in [] if second else LETTERS:
        if not (y == 1088 and 590 < x < 1060) and not (y == LOOSE[1] and abs(x - LOOSE[0]) < 140) and not any(y == q[1] and abs(x - q[0]) < 45 for q in (LET, OTHER)): glyph(x, y, k)
    for i in range(0 if second else 4): glyph(LOOSE[0] - 48 + 33 * i + (13 if name == 'D' else 0), LOOSE[1], 15 - i)      # (a loose word: moved a little in one copy only)
    if not second: glyph(*LET, 6 if name in 'DEF' else 5); glyph(*OTHER, 6 if name in 'BDE' else 5)
    for i, (x, y) in enumerate([] if second else WORD): glyph(x + (MOVE if name in 'DEF' else 0), y, 5 + i)
    if name == 'B' and not second: d.ellipse(BLOT, fill=(60, 40, 30))
    q = random.Random(ord(name))
    for _ in range(260): x, y = q.randrange(W), q.randrange(H); d.ellipse((x, y, x + q.randrange(2, 5), y + q.randrange(2, 5)), fill=(90, 80, 70))
    a = {'A': 0, 'B': 0.7, 'C': -0.6, 'D': 0.4, 'E': -0.9, 'F': 1.0}[name]
    return im.rotate(a, Image.BICUBIC, fillcolor=(238, 232, 218)).filter(ImageFilter.GaussianBlur(0.6 + 0.1 * (ord(name) % 3)))
for n in 'ABCDEF':
    os.makedirs(os.path.join(BOOKS, n)); page(n).save(os.path.join(BOOKS, n, 'p1.jpg'), quality=92); page(n, True).save(os.path.join(BOOKS, n, 'p2.jpg'), quality=92)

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
    # --- then every outline is looked at more closely: the letter that changed keeps its groups; places without groups go to the end, none is lost -------------
    for _ in range(240):
        pg.wait_for_timeout(250); s = state(pg)
        if s['seen']: break
    t = s['tiers']; o2 = s['open']; i = around(o2, LET[0] + 12, LET[1] + 17); assert s['seen'] and t == sorted(t) and len(t) == s['total'] and sorted(map(str, o2)) == sorted(map(str, o)) and [k for k, x in enumerate(o2) if x[4]] == list(range(len(w))), (t, o, o2)
    assert i and t[i[0]] == 1 and i[0] < min([k for k, x in enumerate(t) if x > 1] + [99]), (i, t); l = around(o2, LOOSE[0] + 12, LOOSE[1] + 17); assert l and t[l[0]] >= 2, (l, t)
    assert pg.locator('#pane_main .ct-mk g.faint').count() == t.count(3) and ('at the end of the list' in pg.inner_text('#df_say')) == (3 in t), (t, pg.inner_text('#df_say'))
    # --- the blot of one copy is not outlined; two copies with the same text have no clear difference; known pages open at once ------------------
    for c in 'BC':
        pg.select_option('#ct_c2', str(ids[c])); aligned(pg, 'A and ' + c); t = time.time(); pg.wait_for_timeout(200); s = worked_out(pg, 6, 'A and ' + c)
        assert time.time() - t < 8 and not any(x[4] for x in s['open']) and not around(s['open'], 460, 640), (c, s['open'])
        assert 'No clear difference' in pg.inner_text('#df_say') or 'No differences' in pg.inner_text('#df_say'), pg.inner_text('#df_say')
    # --- another copy as copy 1: the outlines lie on the same word of that scan ----------------------------------------------------------------
    pg.select_option('#ct_c2', str(ids['A'])); aligned(pg, 'x'); pg.select_option('#ct_c1', str(ids['F'])); aligned(pg, 'F and A'); pg.wait_for_timeout(200); s = worked_out(pg, 6, 'F and A')
    a = math.radians(1.0); turn = lambda x, y: (W / 2 + (x - W / 2) * math.cos(a) + (y - H / 2) * math.sin(a), H / 2 - (x - W / 2) * math.sin(a) + (y - H / 2) * math.cos(a))
    assert around(s['open'], *turn(698 + MOVE, 1105)), s['open'][:3]
    # --- N goes to the strongest one; a click shows it in every copy, with suggested groups; nothing is saved by looking (29 Dec 2026) --------------
    pg.select_option('#ct_c1', str(ids['A'])); aligned(pg, 'x'); pg.select_option('#ct_c2', str(ids['D'])); aligned(pg, 'A and D'); pg.wait_for_timeout(200); worked_out(pg, 6, 'A and D again')
    def click_outline():
        r = pg.locator('.ct-mk g.cur rect').first.bounding_box(); pg.mouse.click(r['x'] + r['width'] / 2, r['y'] + r['height'] / 2); pg.wait_for_selector('.fd', timeout=5000); pieces(pg, 'the outline')
    def said(what):
        for _ in range(120):
            pg.wait_for_timeout(250); t = pg.inner_text('#fd_say')
            if what in t: return t
        raise AssertionError((what, pg.inner_text('#fd_say')))
    def groups(): return pg.evaluate("Object.fromEntries([...document.querySelectorAll('.fd-sec:not([hidden])')].map(s => [(s.querySelector('h3 i') || s.querySelector('h3')).textContent, [...s.querySelectorAll('.fd-cap b')].map(b => b.textContent).join('')]))")
    def tile(n): return pg.locator('.fd-tile').filter(has=pg.locator('b[title="%s"]' % n))
    def hints(k):
        for _ in range(40):
            pg.wait_for_timeout(150)
            if pg.locator('.fd-hint').count() == k: return pg.inner_text('#fd_hints')
        raise AssertionError((k, pg.inner_text('#fd_hints')))
    G = {str(ids[n]): 'A' if n in 'ABC' else 'B' for n in 'ABCDEF'}
    pg.evaluate("document.activeElement && document.activeElement.blur()"); pg.keyboard.press('n'); pg.wait_for_timeout(300); assert pg.inner_text('#ct_mkpos').startswith('Outline 1 of'), pg.inner_text('#ct_mkpos')
    size = pg.locator('.ct-mk g.cur rect').first.bounding_box(); n0 = len(state(pg)['open']); click_outline(); said('Suggested groups'); assert 'Outline 1 of' in pg.inner_text('#fd_nav') and pg.locator('.fd-tile').count() == 6
    assert groups() == {'A': 'ABC', 'B': 'DEF'} and finds(pg) == [] and pg.locator('#fd_place').count() == 0 and pg.locator('#fd_ok').count() == 1, (groups(), finds(pg))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300); assert pg.locator('.fd').count() == 0 and finds(pg) == [], 'looked at and left: nothing is saved'
    # a changed suggestion is not lost without a question; "Stay here", then put right again and confirmed with Enter
    click_outline(); said('Suggested groups'); tile('F').locator('[data-g=A]').click(); assert groups() == {'A': 'ABCF', 'B': 'DE'} and finds(pg) == []
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300); assert 'did not confirm' in pg.inner_text('#ws-scrim'); pg.click('#ws-scrim [data-close]:not([id])'); pg.wait_for_timeout(200); assert pg.is_visible('.fd') and pg.locator('#ws-scrim').count() == 0
    tile('F').locator('[data-g=B]').click(); pg.evaluate("document.querySelector('.fd').focus()"); pg.keyboard.press('Enter'); pg.wait_for_timeout(300); f = finds(pg)
    assert len(f) == 1 and f[0]['g'] == G and f[0]['size'][0] > 100 and all(len(a) == 5 for a in f[0]['at'].values()) and groups() == {'A': 'ABC', 'B': 'DEF'} and pg.inner_text('#fd_say') == '', f
    pg.fill('#fd_place', 'line 15'); pg.evaluate("document.querySelector('.fd').focus()"); pg.wait_for_timeout(700); assert pg.locator('.fd-hint').count() == 0
    # a copy in the wrong group: a hint; put right with one click, or called right (kept with the finding)
    tile('E').locator('[data-g=A]').click(); t = hints(1); assert 'E is in group A, but here it looks more like group B' in t and tile('E').evaluate("e => e.classList.contains('odd')"), t
    pg.click('[data-move]'); hints(0); assert finds(pg)[0]['g'] == G
    tile('E').locator('[data-g=A]').click(); hints(1); pg.click('[data-right]'); hints(0); assert finds(pg)[0]['ok'] == {str(ids['E']): 'A'}; pg.wait_for_timeout(700); assert pg.locator('.fd-hint').count() == 0
    tile('E').locator('[data-g=B]').click(); pg.wait_for_timeout(700); pg.keyboard.press('Escape'); pg.wait_for_timeout(300); assert pg.locator('.fd').count() == 0
    # --- on the page: the rectangle stays, with a check mark; a double-click there zooms, a single click opens it ---------------------------------------
    r = pg.locator('.fd-pin.done').bounding_box(); assert pg.locator('.fd-pin i').inner_text() == '\u2713' and abs(r['width'] - size['width']) < 9 and abs(r['height'] - size['height']) < 9 and len(state(pg)['open']) < n0, (r, size)
    z = pg.evaluate('BCMain.view().z'); m = (r['x'] + r['width'] / 2, r['y'] + r['height'] / 2); pg.mouse.dblclick(*m); pg.wait_for_timeout(700); assert pg.locator('.fd').count() == 0 and pg.evaluate('BCMain.view().z') > 1.5 * z
    pg.click('#pane_main .pane__vbar button[title="Fit height to panel"]'); pg.wait_for_timeout(300); r = pg.locator('.fd-pin.done').bounding_box(); pg.mouse.click(r['x'] + r['width'] / 2, r['y'] + r['height'] / 2); pg.wait_for_selector('.fd', timeout=5000); pieces(pg, 'opened from the rectangle'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # --- the letter that changed in the same copies is solid now and comes before what is only possible; the one that changed in other copies is not ------
    for _ in range(80):
        pg.wait_for_timeout(250); s = state(pg)
        if s['sure'] and s['seen'] and not s['looking']: break
    o = s['open']; i = around(o, LET[0] + 12, LET[1] + 17); k = around(o, OTHER[0] + 12, OTHER[1] + 17); assert i and k and i[0] < k[0] and all(x[4] for x in o[:i[0]]), (i, k, s)
    solid = pg.evaluate("[...document.querySelectorAll('.ct-mk g.clear')].length"); assert solid == sum(x[4] for x in o) + s['sure'] and 'as at a difference you confirmed' in pg.inner_text('#df_say'), (solid, s, pg.inner_text('#df_say'))
    # --- there a copy that stands elsewhere than at "line 15" is pointed out, whatever the picture says -------------------------------------------------------
    for _ in range(12):
        pg.keyboard.press('n'); pg.wait_for_timeout(250); q = pg.evaluate("(document.querySelector('.ct-mk g.cur') || {}).dataset?.i")
        if q is not None and int(q) == pg.evaluate("Differences.state().order")[i[0]]: break
    click_outline(); said('Suggested groups'); assert groups() == {'A': 'ABC', 'B': 'DEF'}; tile('F').locator('[data-g=A]').click(); t = hints(1); assert 'line 15' in t and 'F' in t, t
    pg.click('[data-move]'); hints(0); assert len(finds(pg)) == 1; pg.click('#fd_clear'); pg.wait_for_timeout(200); assert pg.locator('#fd_place').count() == 1 and pg.locator('#fd_again').count() == 1 and list(groups().values()) == ['ABCDEF']
    pg.click('#fd_again'); assert groups() == {'A': 'ABC', 'B': 'DEF'}; pg.keyboard.press('Escape'); pg.wait_for_timeout(300); assert len(finds(pg)) == 1 and pg.locator('.fd').count() == 0
    # --- "No difference here" puts an outline away and shows the next one; the text does not know the place -----------------------------------------------------
    n1 = len(state(pg)['open']); click_outline(); pg.click('#fd_no'); pg.wait_for_timeout(400); f = finds(pg); assert len(f) == 2 and f[1]['no'] is True and len(finds(pg, False)) == 1 and len(state(pg)['open']) == n1 - 1 and pg.is_visible('.fd'), f
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400); assert pg.locator('.fd').count() == 0 and pg.locator('.fd-item').count() == 1 and pg.evaluate("Findings.text()").count('\n') < 7, pg.evaluate("Findings.text()")
    # --- kept in the project; "Forget" brings the outline back -----------------------------------------------------------------------------------
    for _ in range(60):
        pg.wait_for_timeout(250); sv = common.read_pack(os.path.join(PROJ, 'Outlines.bookcompare'))['project'].get('findings') or {}
        if len(sv.get('0', [])) == 2: break
    assert sorted(x.get('no', False) for x in sv['0']) == [False, True], sv
    pg.click('#fd_none'); pg.wait_for_timeout(300); assert len(finds(pg)) == 1 and len(state(pg)['open']) == n1 and pg.locator('#fd_none').count() == 0
    # --- switched off: nothing is drawn, N does nothing; on again: at once ------------------------------------------------------------------------
    pg.uncheck('#ct_mk'); pg.wait_for_timeout(200); assert not pg.is_visible('#ct_mknav') and pg.locator('#pane_main .ct-mk g').count() == 0
    pg.check('#ct_mk'); worked_out(pg, 6, 'switched on again')
    drifting(pg, ids); versions(pg, ids)
    b.close(); stop_helper(); print('  %s: ok' % kind)

# page 2: types that stand a little farther from copy to copy
def drifting(pg, ids):
    nm = {str(v): k for k, v in ids.items()}; fs = lambda: pg.evaluate("Findings.state()"); rec = lambda: pg.evaluate("BookWorkspace.tab.findList(1)")
    def until(js, why, n=240):
        for _ in range(n):
            pg.wait_for_timeout(250)
            if pg.evaluate(js): return
        raise AssertionError((why, pg.inner_text('.fd') if pg.locator('.fd').count() else ''))
    def mark(q):
        pg.click('#fd_mark'); b = pg.locator('.fd-pins').bounding_box(); pg.mouse.click(b['x'] + (q[0] + 12) / W * b['width'], b['y'] + (q[1] + 17) / H * b['height']); pg.wait_for_selector('.fd', timeout=5000)
    stages = lambda: ''.join(fs()['f']['s'][str(ids[n])] for n in 'ABCDEF')
    pg.click('#ct_next')
    pg.wait_for_timeout(500); assert pg.evaluate("BookWorkspace.tab.state().row") == 1; aligned(pg, 'page 2')
    # --- no groups to be found, but a type that moved: said so; sorted by shift on request, in the order it was drawn in ----------------------------------------
    mark(DRIFT); until("document.querySelector('#fd_hints').textContent.includes('a type seems to have moved')", 'the hint', 480); assert 'up, by up to' in pg.inner_text('#fd_hints') and rec() == []
    pg.click('#fd_hints [data-drift]'); until("Findings.state().f.kind === 'drift'", 'sorted by shift'); f = fs()['f']; k = 3000 / H
    assert all(abs(f['d'][str(ids[n])] - UP[n] * k) < 0.7 for n in UP) and f['dir'][1] < -0.95 and stages() == 'EEEMML' and fs()['mode'] == 'top' and rec() == [], (f, stages())
    assert [e.split()[0] for e in pg.locator('.ot-list h3').all_inner_texts()] == ['Early', 'Middle', 'Late'] and pg.locator('.ot-row').count() == 6 and 'only a guess' in pg.inner_text('#fd_entry')
    fr, S = f['frame'], fs()['S']; assert abs((fr[2] - fr[0]) - 24 * k) < 5 and abs((fr[3] - fr[1]) - 35 * k) < 5, fr
    # --- the picture: outlines of the copies shown; the two colors: early and late, where only one of them has ink ----------------------------------------------
    def colors(): return pg.evaluate("(() => { const c = document.getElementById('ot_cv'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let b = 0, r = 0, n = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 2] > 150 && d[i] < 90) b++; else if (d[i] > 180 && d[i + 2] < 60 && d[i + 1] < 120) r++; else if (d[i] < 40 && d[i + 1] < 40 && d[i + 2] < 60) n++; } return [b, r, n]; })()")
    a = colors(); assert a[0] > 500 and a[1] > 300, a; pg.click('.ot-all [data-all="0"]'); assert colors()[:2] == [0, 0]; pg.check('.ot-row[data-c="%d"] input' % ids['A']); c = colors(); assert c[0] > 200 and c[1] == 0, c; pg.click('.ot-all [data-all="1"]')
    pg.click('[data-look=two]'); pg.wait_for_timeout(200); a = colors(); assert pg.locator('#ot_sets select').first.evaluate("s => s.selectedOptions[0].textContent") == 'Early (3)' and a[0] > 300 and a[1] > 300 and a[2] > 3 * a[0], a
    pg.select_option('#ot_sets select >> nth=1', 'c%d' % ids['B']); pg.wait_for_timeout(200); assert colors()[1] < a[1] / 5, 'A, B, C against B: hardly anything in one color only'; pg.click('[data-look=lines]')
    # --- confirmed, named, saved; as text; the other end early; the page shows it as done -------------------------------------------------------------------
    pg.click('#fd_ok'); pg.fill('#fd_place', 'the n'); pg.wait_for_timeout(300); f = rec(); assert len(f) == 1 and f[0]['kind'] == 'drift' and f[0]['g'] == {} and pg.inner_text('#fd_pre').replace('\t', ' ').split('\n')[1:] == ['the n Type that moved up', ' early A, B, C', ' middle D, E', ' late F'], (f, pg.inner_text('#fd_pre'))
    pg.click('#fd_swap'); assert stages() == 'LLLMME' and rec()[0]['dir'][1] > 0.95 and 'moved down' in pg.inner_text('#fd_pre'); pg.click('#fd_swap'); assert stages() == 'EEEMML'
    pg.locator('.ot-row[data-c="%d"] [data-g="?"]' % ids['D']).click(); assert rec()[0]['s'][str(ids['D'])] == '?' and 'uncertain' in pg.inner_text('#fd_pre'); pg.click('#fd_measure'); until("Findings.state().pend && !Findings.state().wait", 'measured again'); assert stages() == 'EEEMML' and rec()[0]['s'][str(ids['D'])] == '?'; pg.click('#fd_ok'); assert rec()[0]['s'][str(ids['D'])] == 'M'
    pg.evaluate("document.querySelector('.fd').focus()"); pg.keyboard.press('s'); pg.wait_for_timeout(300); assert pg.is_visible('.fd-tile') and [e.split()[0] for e in pg.locator('.fd-sec:not([hidden]) h3').all_inner_texts()] == ['Early', 'Middle', 'Late']; pg.click('#fd_back'); pg.wait_for_timeout(300); assert pg.locator('.fd-pin.done').count() == 1 and 'moved up: 3 early, 2 middle, 1 late' in pg.inner_text('.fd-item')
    # --- a second one: early and late as at the first; a frame around a letter that did not move: nothing is claimed ----------------------------------------------
    mark(DRIFT2); until("document.querySelector('#fd_hints').textContent.includes('a type seems to have moved')", 'the second hint', 480); pg.click('#fd_hints [data-drift]'); until("Findings.state().f.kind === 'drift'", 'sorted by shift, 2'); assert stages() == 'EEEMML' and fs()['f']['dir'][0] > 0.95 and 'as at' in pg.inner_text('#fd_entry') and 'the n' in pg.inner_text('#fd_entry'), fs()['f']
    pg.click('#fd_more'); pg.wait_for_timeout(200)
    q = pg.evaluate("(() => { const s = Findings.state(), S = s.S, f = S.frame, T = s.T, c = document.getElementById('ot_cv').getBoundingClientRect(), l = S.letters.filter(l => (l[0] > f[2] + 6 || l[2] < f[0] - 6) && Math.abs(l[1] - f[1]) < 200 && l[2] - l[0] < 60 && l[0] * T[0] + T[1] > 10 && l[2] * T[0] + T[1] < c.width - 10 && l[1] * T[0] + T[2] > 60 && l[3] * T[0] + T[2] < c.height - 40)[0]; return [c.left + l[0] * T[0] + T[1], c.top + l[1] * T[0] + T[2], c.left + l[2] * T[0] + T[1], c.top + l[3] * T[0] + T[2]]; })()")
    pg.mouse.move(q[0] - 4, q[1] - 4); pg.mouse.down(); pg.mouse.move(q[2], q[3], steps=4); pg.mouse.move(q[2] + 4, q[3] + 4); pg.mouse.up(); until("!Findings.state().wait && document.querySelector('#fd_say').textContent.includes('Nothing in this frame moves')", 'a letter that stands still'); assert fs()['f']['s'] == {} and not fs()['pend']
    pg.click('#fd_back'); pg.wait_for_timeout(300); assert len(rec()) == 1, 'nothing was saved'
    for _ in range(60):
        pg.wait_for_timeout(250); sv = (common.read_pack(os.path.join(PROJ, 'Outlines.bookcompare'))['project'].get('findings') or {}).get('1') or []
        if sv and sv[0].get('s', {}).get(str(ids['D'])) == 'M': break
    assert sv[0]['kind'] == 'drift' and len(sv[0]['d']) == 6 and len(sv[0]['frame']) == 4, sv
    # --- opened again: on top of each other, with what was saved; "Use groups instead" --------------------------------------------------------------------
    pg.click('.fd-item'); pg.wait_for_selector('.fd'); until("!!Findings.state().S", 'laid on each other again'); assert fs()['mode'] == 'top' and stages() == 'EEEMML' and pg.locator('#fd_ok').count() == 0
    pg.click('#fd_nodrift'); pg.wait_for_timeout(300); assert fs()['f'].get('kind') is None and pg.locator('.ot-row').first.locator('[data-g=B]').count() == 1; pg.locator('.ot-row').first.locator('[data-g=B]').click(); f = rec(); assert len(f) == 1 and 'kind' not in f[0] and list(f[0]['g'].values()) == ['B'], f
    pg.click('#fd_del'); pg.click('#fd_del'); pg.wait_for_timeout(300); assert rec() == []

# the versions of a whole page (js/versions.js), from differences put in directly: A B | C D | E F, the first change at 1:1, the second at 5:3; at 2:2 a syllable stamped into A and D
def versions(pg, ids):
    I = {k: str(v) for k, v in ids.items()}; key = pg.evaluate("i => BookWorkspace.tab.cellKey(i, 1)", ids['A']); rec = lambda i: [f for f in pg.evaluate("BookWorkspace.tab.findList(1)") if f['id'] == i][0]; st = lambda: pg.evaluate("Versions.state()")
    def put(i, place, y, one, r, **k): pg.evaluate("f => BookWorkspace.tab.findPut(1, f, true)", dict(id=i, place=place, note='', at={I['A']: [.4, y, key]}, size=[120, 70], g={} if k else {I[n]: 'A' if n in one else 'B' for n in 'ABCDEF'}, r=dict(zip('AB', r)), ok={}, **k))
    put('test1', '1:1', .2, 'AB', ('tum', 'tam')); put('test2', '5:3', .4, 'ABCD', ('ti', '\u2297')); d = {'A': 0, 'B': 2, 'C': 5, 'D': 3, 'E': 9, 'F': 8}
    put('test3', 'the n', .6, '', (), kind='drift', s={I[n]: 'E' if v < 4 else 'L' for n, v in d.items()}, d={I[n]: v for n, v in d.items()}, dir=[0, -1], frame=[-9, -9, 9, 9], err=1)
    pg.evaluate("i => BookWorkspace.tab.setRef(i)", ids['A']); pg.evaluate("Findings.refresh()"); pg.wait_for_timeout(300); assert 'not confirmed yet' in pg.inner_text('.fd-vers'); pg.click('.fd-vers'); pg.wait_for_selector('.vs')
    # --- in line, without numbers until one reading is called earlier; one place apart on both sides: A, B, C and no A1/A2 --------------------------------------
    c = st()['cur']; assert [len(v['ids']) for v in c] == [2, 2, 2] and c[1]['ids'] == [ids['C'], ids['D']] and all(v['n'] is None for v in c) and 'which end is earlier' in pg.inner_text('.fd-hints') and st()['pend'], c
    pg.select_option('select[data-old=test1]', 'A'); c = st()['cur']; assert [(v['name'], v['n'], v['ids']) for v in c] == [('A', 1, [ids['A'], ids['B']]), ('B', 2, [ids['C'], ids['D']]), ('C', 3, [ids['E'], ids['F']])] and rec('test1')['old'] == 'A' and pg.locator('.fd-hints').count() == 0, c
    assert pg.locator('.vs-t td.c').count() == 2 and [x.split() for x in pg.locator('.vs-t tfoot td:not(.vs-set)').all_inner_texts()] == [['A', 'B'], ['D', 'C'], ['F', 'E']], pg.locator('.vs-t tfoot td').all_inner_texts()        # (within a version by drift)
    # --- changed by hand, confirmed, as text, saved; another order; undone ------------------------------------------------------------------------------------
    pg.fill('input[data-name="1"]', 'A2'); pg.keyboard.press('Enter'); pg.fill('input[data-name="0"]', 'A1'); pg.keyboard.press('Enter'); assert [v['name'] for v in st()['cur']] == ['A\u2081', 'A\u2082', 'C'] and st()['touched']
    pg.click('#vs_back'); assert 'did not confirm' in pg.inner_text('#ws-scrim'); pg.click('#ws-scrim [data-close]:not([id])'); pg.click('#vs_ok'); t = pg.inner_text('#vs_pre').split('\n')
    assert t[1:] == ['Group A\u2081 (1): A, B.', 'Group A\u2082 (2): C, D.', 'Group C (3): E, F.', '1:1\tA\u2081\ttum', '\tA\u2082, C\ttam', '5:3\tA\u2081, A\u2082\tti', '\tC\t\u2297', 'the n\tType that moved up', '\tA\u2081\tearly A, B', '\tA\u2082\tearly D; late C', '\tC\tlate F, E'], t
    pg.click('[data-mv="2"]'); assert [(v['name'], v['n']) for v in st()['cur']] == [('A\u2081', 1), ('C', 2), ('A\u2082', 3)] and st()['pend']; pg.click('#vs_again'); assert [v['name'] for v in st()['cur']] == ['A', 'B', 'C']; pg.click('#vs_back'); pg.wait_for_timeout(300); assert 'A\u2081 (1) \u2192 A\u2082 (2) \u2192 C (3)' in pg.inner_text('.fd-vers'), pg.inner_text('.fd-vers')
    # --- a reading that comes back: said so. Stamped in, in both copies of its group in one step: it does not count any more, and the confirmed versions still hold ----------
    put('test4', '2:2', .5, 'AF', ('lis', '\u2297')); pg.evaluate("Findings.refresh()"); pg.wait_for_timeout(200); assert 'changed since' in pg.inner_text('.fd-vers'); pg.click('.fd-vers'); assert st()['stale'] and len(st()['cur']) == 5 and 'comes back' in pg.inner_text('.fd-hints'), pg.inner_text('.fd-hints') if pg.locator('.fd-hints').count() else st()['cur']
    pg.click('[data-find=test4]'); pg.wait_for_selector('#fd_back'); pg.click('[data-view=side]'); menu = lambda n: pg.click('.fd-tile [data-menu="%s"]' % I[n]); menu('F'); assert pg.locator('.fd-menu button').count() == 5 and 'for all 2 copies of group A' in pg.inner_text('.fd-menu')
    pg.keyboard.press('Escape'); assert pg.locator('.fd-menu').count() == 0 and pg.locator('#fd_back').count() == 1 and pg.evaluate("document.activeElement.dataset.menu") == I['F']                            # (Esc closes only the menu)
    menu('F'); pg.check('#fd_peers'); pg.click('[data-mark=S]'); f = rec('test4'); assert f['own'] == {I['A']: dict(k='S', r='lis'), I['F']: dict(k='S', r='lis')} and f['r'] == {'B': '\u2297'} and len(f['g']) == 4, f
    assert '2:2\tall others\t\u2297\n\tA, F\t\\lis/ (stamped)' in pg.inner_text('#fd_pre'), pg.inner_text('#fd_pre')
    assert pg.locator('.fd-tile.mX').count() == 2 and pg.locator('.fd-tag:visible').all_inner_texts() == ['stamped', 'stamped']
    assert pg.locator('[data-own]').count() == 1 and '2 copies' in pg.inner_text('.fd-m'); pg.fill('[data-own]', 'los'); assert [m['r'] for m in rec('test4')['own'].values()] == ['los', 'los']                      # (one field for both)
    pg.click('#fd_split'); pg.fill('[data-own="%s"]' % I['F'], 'lus'); assert 'A\t\\los/ (stamped)\n\tF\t\\lus/ (stamped)' in pg.inner_text('#fd_pre'), pg.inner_text('#fd_pre'); [pg.fill('[data-own="%s"]' % I[n], 'lis') for n in 'AF']      # (or one for each)
    pg.click('#fd_back'); pg.wait_for_selector('.vs'); assert not st()['pend'] and [v['name'] for v in st()['cur']] == ['A\u2081', 'A\u2082', 'C'] and 'A, F \\lis/ (stamped)' in pg.inner_text('.vs-post') and '2:2\tall others\t\u2297\n\tA, F\t\\lis/ (stamped)' in pg.inner_text('#vs_pre'), (st()['cur'], pg.inner_text('.vs-post'), pg.inner_text('#vs_pre'))
    # --- only in one copy: printed like this = a version of its own, named by the copy; origin not known = no version; the mark taken away; undone ------------------------------------
    put('test5', '9:1', .7, 'ABCDEF', ('sol', '')); pg.click('#vs_back'); pg.evaluate("Findings.refresh()"); pg.wait_for_timeout(200); pg.click('.fd-item[data-id=test5]'); pg.wait_for_selector('.fd-tile')
    menu('E'); assert pg.locator('.fd-menu label').count() == 1; pg.click('[data-mark=U]'); assert pg.evaluate("document.activeElement.dataset.menu") == I['E']; pg.fill('[data-own="%s"]' % I['E'], 'fa'); pg.wait_for_timeout(100); assert '9:1\tall others\tsol\n\tE\tfa' in pg.inner_text('#fd_pre') and 'Group' not in pg.inner_text('#fd_pre'), pg.inner_text('#fd_pre')
    pg.click('#fd_back'); pg.wait_for_timeout(200); pg.click('.fd-vers'); pg.wait_for_selector('.vs'); s = [v for v in st()['cur'] if v['ids'] == [ids['E']]]; assert len(st()['cur']) == 4 and len(s) == 1 and s[0]['solo'] and pg.inner_text('.vs-name b') == 'E' and 'only this copy' in pg.inner_text('.vs-t'), st()['cur']
    pg.click('#vs_ok'); assert re.search(r'Version of its own \(\d\): E\.', pg.inner_text('#vs_pre')) and 'E\tfa' in pg.inner_text('#vs_pre'), pg.inner_text('#vs_pre'); pg.click('[data-find=test5]'); pg.wait_for_selector('.fd-tile')
    menu('E'); assert pg.locator('.fd-menu [aria-checked=true]').get_attribute('data-mark') == 'U'; pg.click('[data-mark=N]'); assert rec('test5')['own'] == {I['E']: dict(k='N', r='fa')} and 'E\tfa (origin not known)' in pg.inner_text('#fd_pre'); pg.click('#fd_back'); pg.wait_for_selector('.vs'); assert len(st()['cur']) == 3 and 'E fa (origin not known)' in pg.inner_text('.vs-post'), st()['cur']
    pg.click('[data-find=test5]'); pg.wait_for_selector('.fd-tile'); menu('E'); pg.click('.fd-menu [data-mark=""]'); f = rec('test5'); assert 'own' not in f and len(f['g']) == 5, f; pg.click('.fd-tile[data-c="%s"] [data-g=A]' % I['E']); assert len(rec('test5')['g']) == 6
    menu('E'); pg.click('[data-mark=R]'); assert 'E\t\u2295' in pg.inner_text('#fd_pre'); pg.click('.fd-tile[data-c="%s"] [data-g=A]' % I['E']); assert 'own' not in rec('test5'); pg.evaluate("BookWorkspace.tab.findPut(1, Object.assign(%s, { no: true }), true)" % json.dumps(rec('test5'))); pg.click('#fd_back'); pg.wait_for_selector('.vs')
    # --- trial 7 had one check box for a whole difference: its smaller group becomes "altered later", with its reading ---------------------------------------------------------------------
    put('test6', '9:3', .8, 'AF', ('lis', '\u2297')); pg.evaluate("f => BookWorkspace.tab.findPut(1, f, true)", dict(rec('test6'), post=True)); f = rec('test6'); assert 'post' not in f and f['own'] == {I['A']: dict(k='L', r='lis'), I['F']: dict(k='L', r='lis')} and f['r'] == {'B': '\u2297'}, f
    pg.click('#vs_back'); pg.evaluate("Findings.refresh()"); pg.wait_for_timeout(200); pg.click('.fd-vers'); pg.wait_for_selector('.vs')
    if st()['pend']: pg.click('#vs_ok')
    assert 'A, F\tlis (altered later)' in pg.inner_text('#vs_pre'), pg.inner_text('#vs_pre'); NAMES = [(x['name'], x['n'], len(x['ids'])) for x in st()['cur']]
    for _ in range(60):
        pg.wait_for_timeout(250); j = common.read_pack(os.path.join(PROJ, 'Outlines.bookcompare'))['project']; v = (j.get('versions') or {}).get('1')
        if v and sum(1 for f in j['findings'].get('1', []) if f.get('own')) == 2: break
    assert [(x['name'], x['n'], len(x['ids'])) for x in v] == NAMES and len(v) == 3 and {k: m['k'] for f in j['findings']['1'] if f['id'] == 'test4' for k, m in f['own'].items()} == {I['A']: 'S', I['F']: 'S'}, (v, NAMES)
    # --- from the versions to a place and back; the form there -------------------------------------------------------------------------------------------------
    pg.click('[data-find=test2]'); pg.wait_for_selector('#fd_back'); assert 'versions' in pg.inner_text('#fd_back'); pg.click('[data-old=B]'); assert rec('test2')['old'] == 'B'; pg.click('[data-old=B]'); assert 'old' not in rec('test2');
    pg.click('#fd_back'); pg.wait_for_selector('.vs'); pg.click('#vs_del'); pg.click('#vs_del'); pg.wait_for_timeout(300); assert pg.locator('.vs').count() == 0 and 'not confirmed yet' in pg.inner_text('.fd-vers')

try:
    with sync_playwright() as p:
        for kind in os.environ.get('BOOKCOMPARE_BROWSERS', 'chromium,firefox').split(','): scenario(p, kind)
    assert BEFORE == scans(), 'scan folders must be unchanged'
    assert not errs, errs
    print('ALL DIFFERENCES TESTS PASSED')
finally:
    stop_helper(); shutil.rmtree(TMP, ignore_errors=True)
