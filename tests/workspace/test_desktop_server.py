"""Automatic test of the desktop program's scan reader (desktop/server.js) together with the workspace in the page.

Everything here uses REAL folders on disk (made-up scans in a temporary folder, never your own folders):
  * the scan reader: listing, reading pictures, saving the project file (<name>.bookcompare) and its results folder, and everything it must refuse
  * the workspace in desktop mode, in Chromium AND Firefox: add copies, save the project as a file in a folder that lies next to the copy folders,
    restart the reader and the browser, reopen the project - without a single permission question - compare a pair
  * a project of an older version (a folder with book-compare-project.json) opens and is saved as a project file, the old one untouched;
    a double-clicked project file opens by itself
  * a moved scan folder is found again with one folder choice; single pictures (S10)
  * the scan folders are never changed

The Windows folder and Open windows themselves are not tested here (the reader hands out folder paths from a list instead,
see --test-pick-file). Needs Node. (Until 21 Nov 2026 this was test_helper.py, for the former helper launcher/serve.ps1.)
Run:  python3 tests/workspace/test_desktop_server.py
"""
import hashlib, json, os, re, shutil, subprocess, sys, tempfile, time, urllib.request, urllib.error
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import common

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
PORT = int(os.environ.get('BOOKCOMPARE_HELPER_PORT', '8794'))
BASE = 'http://localhost:%d' % PORT
if not shutil.which('node'):
    print('SKIPPED: Node is not installed'); sys.exit(0)

TMP = os.path.realpath(tempfile.mkdtemp(prefix='bc_server_'))       # (real path: on Windows the temp folder may be given in the short form RUNNER~1)
BOOKS = os.path.join(TMP, 'Bücher mit Leerzeichen')       # spaces and a non-ASCII letter on purpose
DATA = os.path.join(TMP, 'data'); PICKS = os.path.join(TMP, 'picks.txt')
for d in (BOOKS, DATA): os.makedirs(d)
open(PICKS, 'w').close()
errs = []

def make_scans():
    from PIL import Image, ImageDraw
    def scan(path, n, variant):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        im = Image.new('RGB', (900, 1250), (239, 230, 210)); d = ImageDraw.Draw(im)
        for i in range(6):
            y = 150 + i * 170
            for l in range(5): d.rectangle([90, y + l * 10, 810, y + l * 10 + 1], fill=(42, 38, 34))
            for j in range(12): d.ellipse([110 + j * 55 + (n * 7 + i + j) % 9, y + 40, 130 + j * 55 + (n * 7 + i + j) % 9, y + 56], fill=(42, 38, 34))
        d.text((380, 60), 'p%d v%d' % (n, variant), fill=(0, 0, 0))
        im.save(path, 'JPEG', quality=80)
    for i in range(1, 9): scan(os.path.join(BOOKS, 'Copy-A', 'Gesamtes Buch', 'scan_%03d.jpg' % i), i, 0)
    for i in (1, 2, 3, 10, 11, 12): scan(os.path.join(BOOKS, 'Copy-B ä', 'img_%d.JPG' % i), i, 1)
    for i in (1, 3, 5): scan(os.path.join(BOOKS, 'Copy-C', 'JPG-1', 'x_%d.jpg' % i), i, 2)
    for i in (2, 4, 6): scan(os.path.join(BOOKS, 'Copy-C', 'JPG-2', 'x_%d.jpg' % i), i, 2)
    os.makedirs(os.path.join(BOOKS, 'Project'))             # the project folder lies NEXT TO the copy folders
    open(os.path.join(BOOKS, 'Copy-A', 'notes.txt'), 'w').write('not a picture')
make_scans()

def snapshot():
    out = {}
    for dp, dn, fn in os.walk(BOOKS):
        if os.path.relpath(dp, BOOKS).split(os.sep)[0] == 'Project': continue
        for f in fn:
            p = os.path.join(dp, f); st = os.stat(p)
            out[os.path.relpath(p, BOOKS)] = (st.st_size, st.st_mtime_ns, hashlib.sha1(open(p, 'rb').read()).hexdigest())
    return out
BEFORE = snapshot()

# ------------------------------------------------------------------------------------------------------------ the scan reader (desktop/server.js)
proc = None
def start_helper(extra=()):                                          # (the name is historical: it starts desktop/server.js)
    global proc
    args = ['node', os.path.join(REPO, 'desktop', 'server.js'), '--port', str(PORT), '--data-dir', DATA, '--test-pick-file', PICKS] + list(extra)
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

def call(method, path, headers=None, data=None):
    h = {'X-BookCompare': '1'} if method in ('POST', 'PUT') else {}
    h.update(headers or {})
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=h)
    try:
        r = urllib.request.urlopen(req, timeout=5); return r.status, r.read(), dict(r.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read(), dict(e.headers)
def jcall(method, path, obj=None, headers=None):
    st, body, hd = call(method, path, headers, json.dumps(obj).encode() if obj is not None else (b'' if method == 'POST' else None))
    try: return st, json.loads(body)
    except Exception: return st, body

def api_tests():
    st, j = jcall('GET', '/api/ping'); assert st == 200 and j['app'] == 'BookCompare'
    st, sc = jcall('POST', '/api/register', {'path': os.path.join(BOOKS, 'Copy-A'), 'kind': 'scans'}); assert st == 200 and sc['name'] == 'Copy-A'
    st, pr = jcall('POST', '/api/register', {'path': os.path.join(BOOKS, 'Project'), 'kind': 'project'}); assert st == 200
    q = lambda r, p: '?root=%s&path=%s' % (r['id'], urllib.request.quote(p))
    # letters like a-umlaut in folder names (Windows PowerShell 5.1 reads addresses with the old code page unless told otherwise)
    st, allb = jcall('POST', '/api/register', {'path': BOOKS, 'kind': 'scans'}); assert st == 200
    st, j = jcall('GET', '/api/list' + q(allb, 'Copy-B ä')); assert st == 200 and len(j['entries']) == 6, (st, j)
    # listing shows folders and pictures only
    st, j = jcall('GET', '/api/list' + q(sc, '')); names = sorted(e['n'] for e in j['entries'])
    assert st == 200 and names == ['Gesamtes Buch'], names
    st, j = jcall('GET', '/api/list' + q(sc, 'Gesamtes Buch')); assert len(j['entries']) == 8
    # a picture is delivered unchanged
    st, body, hd = call('GET', '/api/file' + q(sc, 'Gesamtes Buch/scan_001.jpg'))
    assert st == 200 and body == open(os.path.join(BOOKS, 'Copy-A', 'Gesamtes Buch', 'scan_001.jpg'), 'rb').read() and hd.get('X-Mtime-Ms')
    # a picture that another program holds open (Dropbox, a virus scanner ...): a clear answer "busy" instead of a broken connection
    held = os.path.join(BOOKS, 'Copy-A', 'Gesamtes Buch', 'scan_002.jpg')
    if os.name == 'nt':
        import ctypes; k32 = ctypes.windll.kernel32; k32.CreateFileW.restype = ctypes.c_void_p
        hold = k32.CreateFileW(held, 0x80000000, 0, None, 3, 0x80, None)                  # open for reading, sharing with nobody
        release = lambda: k32.CloseHandle(ctypes.c_void_p(hold))
    else:
        import fcntl; fh = open(held, 'rb'); fcntl.flock(fh, fcntl.LOCK_EX)
        release = lambda: fh.close()
    try:
        st, body, hd = call('GET', '/api/file' + q(sc, 'Gesamtes Buch/scan_002.jpg'))
        if st == 200 and os.name != 'nt': print('  (this system does not lock files: the "busy" check is skipped)')
        else:
            assert st == 423 and json.loads(body)['error'] == 'busy', (st, body[:200])
            assert call('GET', '/api/ping')[0] == 200, 'the helper must keep running'
    finally: release()
    st, body, hd = call('GET', '/api/file' + q(sc, 'Gesamtes Buch/scan_002.jpg')); assert st == 200 and len(body) > 1000, 'readable again when the other program lets go'
    # refused: not a picture, leaving the folder, other folders, unknown folder, writing into a scan folder
    for p in ('notes.txt', '../Copy-C/JPG-1/x_1.jpg', 'Gesamtes Buch/../../Copy-C/JPG-1/x_1.jpg', '..%2fCopy-C', 'Gesamtes Buch\\scan_001.jpg', 'scan_001.jpg:stream', '/etc/passwd', 'C:/Windows/win.ini'):
        st, _, _ = call('GET', '/api/file?root=%s&path=%s' % (sc['id'], p if '%' in p else urllib.request.quote(p)))
        assert st in (400, 403, 404), (p, st)
    assert call('GET', '/api/file?root=nope&path=x.jpg')[0] == 404
    assert call('PUT', '/api/write' + q(sc, 'book-compare-project.json'), data=b'{}')[0] == 403
    assert call('PUT', '/api/write' + q(sc, 'x.bookcompare'), data=b'{}')[0] == 403
    assert call('PUT', '/api/write' + q(pr, 'other.json'), data=b'{}')[0] == 403
    assert call('PUT', '/api/write' + q(pr, 'book-compare-project.json'), data=b'{}')[0] == 403        # the project file of older versions is only read
    assert call('PUT', '/api/write' + q(pr, 'x/book-compare-project.json'), data=b'{}')[0] in (400, 403)
    assert call('PUT', '/api/write' + q(pr, 'x/y.bookcompare'), data=b'{}')[0] in (400, 403)
    assert call('PUT', '/api/write' + q(pr, 'T.bookcompare results'), data=b'{}')[0] == 403              # the results folder itself is not a file
    assert call('PUT', '/api/write' + q(pr, 'T.bookcompare results/../x.bookcompare'), data=b'{}')[0] in (400, 403)
    assert call('GET', '/api/list' + q(pr, ''))[0] == 403 and call('GET', '/api/file' + q(pr, 'scan.jpg'))[0] == 403
    # a folder that holds pictures is never written to, even as a project folder
    st, pic = jcall('POST', '/api/register', {'path': os.path.join(BOOKS, 'Copy-A', 'Gesamtes Buch'), 'kind': 'project'}); assert st == 200
    st, body, _ = call('PUT', '/api/write' + q(pic, 'x.bookcompare'), data=b'{}'); assert st == 403 and json.loads(body)['error'] == 'scan-folder', (st, body)
    # requests from other web sites or without the Book Compare header are refused
    assert call('GET', '/api/ping', headers={'Sec-Fetch-Site': 'cross-site'})[0] == 403
    assert call('GET', '/api/ping', headers={'Origin': 'http://evil.example'})[0] == 403
    assert call('GET', '/api/ping', headers={'Sec-Fetch-Site': 'same-origin', 'Origin': BASE})[0] == 200
    st, _, _ = call('POST', '/api/register', headers={'X-BookCompare': ''}, data=b'{}'); assert st == 403
    assert call('GET', '/api/ping', headers={'Host': 'evil.example:%d' % PORT})[0] in (400, 403, 404)
    # the project file: written, replaced, no leftovers; the results folder next to it is made when something is stored in it
    assert call('PUT', '/api/write' + q(pr, 'Test ä.bookcompare'), data='{"a":"ä"}'.encode())[0] == 200
    assert call('PUT', '/api/write' + q(pr, 'Test ä.bookcompare'), data='{"a":"b"}'.encode())[0] == 200
    assert os.listdir(os.path.join(BOOKS, 'Project')) == ['Test ä.bookcompare']
    assert call('GET', '/api/file' + q(pr, 'Test ä.bookcompare'))[1] == b'{"a":"b"}'
    assert call('PUT', '/api/write' + q(pr, 'Test ä.bookcompare results/c2/r0001.bin'), data=b'\x00\x01\x02')[0] == 200
    assert call('PUT', '/api/write' + q(pr, 'Test ä.bookcompare results/index.json'), data=b'{}')[0] == 200
    assert sorted(os.listdir(os.path.join(BOOKS, 'Project'))) == ['Test ä.bookcompare', 'Test ä.bookcompare results']
    assert call('GET', '/api/file' + q(pr, 'Test ä.bookcompare results/c2/r0001.bin'))[1] == b'\x00\x01\x02'
    st, j = jcall('GET', '/api/list' + q(pr, 'Test ä.bookcompare results')); assert st == 200 and sorted(e['n'] for e in j['entries']) == ['c2', 'index.json'], (st, j)
    # 0.12.0: the project file is a log (app/js/project-pack.js): a part of it is read, something is added at its end (a longer file is cut
    # at "at" first: a record cut off by a crash; a shorter one was changed elsewhere: refused), and it is tidied up (parts copied, replaced)
    pf = os.path.join(BOOKS, 'Project', 'Pack.bookcompare'); open(pf, 'wb').write(b'\x89BCP\r\n\x1a\n' + b'A' * 20)
    st, body, _ = call('GET', '/api/file' + q(pr, 'Pack.bookcompare'), headers={'Range': 'bytes=8-11'}); assert st == 206 and body == b'AAAA', (st, body)
    assert call('POST', '/api/append' + q(pr, 'Pack.bookcompare') + '&at=28', data=b'BBBB')[0] == 200 and os.path.getsize(pf) == 32 and open(pf, 'rb').read()[-4:] == b'BBBB'
    assert call('POST', '/api/append' + q(pr, 'Pack.bookcompare') + '&at=20', data=b'CC')[0] == 200 and os.path.getsize(pf) == 22
    assert call('POST', '/api/append' + q(pr, 'Pack.bookcompare') + '&at=99', data=b'D')[0] == 409 and os.path.getsize(pf) == 22
    assert call('POST', '/api/append' + q(pr, 'Test ä.bookcompare results/index.json') + '&at=8', data=b'D')[0] == 403
    st, body, _ = call('POST', '/api/compact' + q(pr, 'Pack.bookcompare'), data=json.dumps({'ranges': [[20, 2], [8, 3]], 'prefix': 8}).encode())
    assert st == 200 and open(pf, 'rb').read() == b'\x89BCP\r\n\x1a\nCCAAA', (st, body, open(pf, 'rb').read())
    assert call('POST', '/api/compact' + q(pr, 'Pack.bookcompare'), data=json.dumps({'ranges': [[0, 999]], 'prefix': 8}).encode())[0] == 400
    os.remove(pf)
    # the project file of an older version can be read
    open(os.path.join(BOOKS, 'Project', 'book-compare-project.json'), 'w').write('{"old":1}')
    assert call('GET', '/api/file' + q(pr, 'book-compare-project.json'))[1] == b'{"old":1}'
    for f in os.listdir(os.path.join(BOOKS, 'Project')):
        f = os.path.join(BOOKS, 'Project', f); shutil.rmtree(f) if os.path.isdir(f) else os.remove(f)
    # the Save and Open windows for a project file: the folder is registered, the answer names the file (".bookcompare" is added when missing)
    push_pick(os.path.join(BOOKS, 'Project', 'Mein Buch')); st, j = jcall('POST', '/api/pick', {'kind': 'save-project', 'name': 'x.bookcompare'})
    assert st == 200 and j['kind'] == 'project' and j['file'] == 'Mein Buch.bookcompare' and j['name'] == 'Project', (st, j)
    assert not os.listdir(os.path.join(BOOKS, 'Project')), 'choosing the place writes nothing yet'
    push_pick(os.path.join(BOOKS, 'Project', 'Mein Buch.bookcompare')); assert jcall('POST', '/api/pick', {'kind': 'open-project'})[0] == 404     # (does not exist)
    push_pick(os.path.join(BOOKS, 'Copy-A', 'notes.txt')); assert jcall('POST', '/api/pick', {'kind': 'open-project'})[0] == 400                  # not a project
    push_pick('CANCEL'); st, j = jcall('POST', '/api/pick', {'kind': 'save-project'}); assert st == 200 and j.get('cancelled')
    st, j = jcall('POST', '/api/pending', {}); assert st == 200 and j.get('none'), (st, j)
    # the program files are still served, and nothing outside the folder "app"
    assert call('GET', '/index.html')[0] == 200 and call('GET', '/..%2fREADME.md')[0] in (400, 403, 404)
    # a folder window that cannot be shown is reported, a cancelled one too
    push_pick('FAIL'); assert jcall('POST', '/api/pick', {'kind': 'scans'})[0] == 501
    push_pick('CANCEL'); st, j = jcall('POST', '/api/pick', {'kind': 'scans'}); assert st == 200 and j.get('cancelled')
    push_pick(os.path.join(BOOKS, 'does not exist')); assert jcall('POST', '/api/pick', {'kind': 'scans'})[0] == 404
    # single pictures (S10): the window gives the folder and the names; only existing pictures in that folder are passed on
    push_pick('|'.join([os.path.join(BOOKS, 'Copy-C', 'JPG-1'), 'x_1.jpg', 'x_5.jpg', 'missing.jpg', '..', 'notes.txt']))
    st, j = jcall('POST', '/api/pick', {'kind': 'files'})
    assert st == 200 and j['name'] == 'JPG-1' and j['kind'] == 'scans' and j['files'] == ['x_1.jpg', 'x_5.jpg'], (st, j)
    st, l = jcall('GET', '/api/list?root=%s&path=' % j['id']); assert st == 200 and len(l['entries']) == 3, (st, l)        # the folder is readable now
    push_pick('CANCEL'); st, j = jcall('POST', '/api/pick', {'kind': 'files'}); assert st == 200 and j.get('cancelled')
    push_pick('|'.join([os.path.join(BOOKS, 'Copy-C', 'JPG-1'), 'missing.jpg'])); assert jcall('POST', '/api/pick', {'kind': 'files'})[0] == 404
    assert BEFORE == snapshot(), 'scan folders must be unchanged'

# ------------------------------------------------------------------------------------------------------------ the page
def col(pg, ci):
    return pg.evaluate("(ci)=>[...document.querySelectorAll('#ws .ws-cell[data-c=\"'+ci+'\"]')].map(e=>e.classList.contains('empty')?'-':e.querySelector('.fn').textContent)", ci)
def open_workspace(pg):
    pg.goto(BASE + '/index.html'); pg.wait_for_timeout(1200)
    for _ in range(8):
        btn = pg.locator('#onboarding button:visible').last
        if btn.count() == 0: break
        txt = btn.inner_text().strip(); btn.click(); pg.wait_for_timeout(300)
        if 'NEXT' not in txt.upper(): break
    pg.click('#books_btn'); pg.wait_for_timeout(900)
def add_copy(pg, folder, name, ticks=(), start=None):
    push_pick(os.path.join(BOOKS, folder))
    pg.click('#ws .ws-tb[data-act=add]' if pg.locator('#ws .ws-tb[data-act=add]').count() else '#ws .ws-addbtn'); pg.wait_for_timeout(200)
    pg.click('#ac-folder'); pg.wait_for_timeout(900)
    pg.fill('#ac-name', name)
    if start: pg.fill('#ac-start', str(start))
    for i in ticks: pg.check('#ac-groups input[data-g="%d"]' % i)
    pg.click('#ac-ok'); pg.wait_for_timeout(800)
def project_json(name='Book project.bookcompare'):
    return common.read_pack(os.path.join(BOOKS, 'Project', name))['project']      # (0.12.0: the project file is a log, see common.read_pack)
def clear_project_folder():
    for f in os.listdir(os.path.join(BOOKS, 'Project')):
        f = os.path.join(BOOKS, 'Project', f); shutil.rmtree(f) if os.path.isdir(f) else os.remove(f)

def scenario(p, kind):
    ud = os.path.join(TMP, 'profile-' + kind); os.makedirs(ud)
    clear_project_folder()                                                                        # a project left by the previous browser
    launch = getattr(p, kind).launch_persistent_context
    def session():
        c = launch(ud, viewport={'width': 1500, 'height': 900}, service_workers='block')
        pg = c.pages[0] if c.pages else c.new_page()
        pg.on('pageerror', lambda e: errs.append(kind + ' PAGEERROR ' + str(e)))
        pg.on('console', lambda m: errs.append(kind + ' CONSOLE ' + m.text) if m.type == 'error' and '/api/' not in (m.location or {}).get('url', '') else None)
        return c, pg
    # --- first session: three copies, project saved next to them ---------------------------------------------------------
    start_helper(); c, pg = session(); open_workspace(pg)
    assert pg.evaluate("typeof BookWorkspace") == 'object'
    assert pg.evaluate("fetch('/api/ping').then(r => r.json()).then(j => !!j.desktop)"), 'desktop mode is on'
    add_copy(pg, 'Copy-A', 'A-Test'); add_copy(pg, 'Copy-B ä', 'B-Test', start=2); add_copy(pg, 'Copy-C', 'C-Test', ticks=(0, 1))
    assert pg.locator('#ws .ws-hname').count() == 3, pg.inner_text('#ws')
    assert col(pg, 0)[:2] == ['scan_001.jpg', 'scan_002.jpg'] and col(pg, 1)[:3] == ['-', 'img_1.JPG', 'img_2.JPG'] and col(pg, 2)[:2] == ['x_1.jpg', 'x_2.jpg'] or col(pg, 2)[:2] == ['x_1.jpg', 'x_3.jpg'], (col(pg, 0), col(pg, 1), col(pg, 2))
    for _ in range(60):
        if pg.locator('#ws-thumbs img').count() >= 2: break
        pg.wait_for_timeout(500)
    assert pg.locator('#ws-thumbs img').count() >= 2, ('thumbnails: ' + pg.inner_text('#ws-thumbs') + ' | errors: ' + str(errs) + ' | helper.log: ' + (open(os.path.join(DATA, 'helper.log'), encoding='utf-8').read()[-1500:] if os.path.exists(os.path.join(DATA, 'helper.log')) else '-'))
    # a project file in one of the scan folders is refused; in the folder NEXT to them it is accepted
    push_pick(os.path.join(BOOKS, 'Copy-B ä', 'Book project.bookcompare')); pg.click('#ws-more'); pg.click('[data-m=save]'); pg.wait_for_timeout(600)
    assert 'scan folder' in pg.inner_text('#ws-toast'), pg.inner_text('#ws-toast')
    assert not [f for f in os.listdir(os.path.join(BOOKS, 'Copy-B ä')) if 'bookcompare' in f]
    push_pick(os.path.join(BOOKS, 'Project', 'Book project.bookcompare')); pg.click('#ws-more'); pg.click('[data-m=save]'); pg.wait_for_timeout(1500)
    assert '✓ Saved' in pg.inner_text('#ws-save') and 'Book project' in (pg.get_attribute('#ws-save', 'title') or ''), (pg.inner_text('#ws-save'), pg.inner_text('#ws-toast') if pg.locator('#ws-toast').count() else '', open(PICKS).read(), errs)
    assert os.listdir(os.path.join(BOOKS, 'Project')) == ['Book project.bookcompare'], os.listdir(os.path.join(BOOKS, 'Project'))
    d = project_json()
    assert d['version'] == 2 and len(d['roots']) == 3 and all(os.path.normcase(r['path']).startswith(os.path.normcase(BOOKS)) for r in d['roots']), d['roots']
    # item 30: every folder is also known by its place seen from the project file, so project and scans can be moved together
    assert all(r.get('rel', '').startswith('../') and os.path.normcase(os.path.normpath(os.path.join(BOOKS, 'Project', r['rel']))) == os.path.normcase(os.path.normpath(r['path'])) for r in d['roots']), d['roots']
    pg.locator('#ws .ws-hname').first.click(); pg.keyboard.type('A-Renamed'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1500)      # changes are saved by themselves
    assert project_json()['copies'][0]['name'] == 'A-Renamed'
    # single pictures with the Windows "Open" window (S10): a fourth copy with two pictures of Copy-C, then undone
    push_pick('|'.join([os.path.join(BOOKS, 'Copy-C', 'JPG-2'), 'x_6.jpg', 'x_4.jpg']))
    pg.click('#ws .ws-tb[data-act=add]' if pg.locator('#ws .ws-tb[data-act=add]').count() else '#ws .ws-addbtn'); pg.wait_for_timeout(200)
    pg.click('#ac-files'); pg.wait_for_timeout(900)
    assert '2 single pictures' in pg.inner_text('#ac-info'), pg.inner_text('#ac-info') + ' | ' + pg.inner_text('#ac-err')
    pg.fill('#ac-name', 'D-Single'); pg.click('#ac-ok'); pg.wait_for_timeout(1500)
    assert pg.locator('#ws .ws-hname').count() == 4 and col(pg, 3)[:2] == ['x_4.jpg', 'x_6.jpg'], col(pg, 3)
    d = project_json(); assert len(d['copies']) == 4 and len(d['roots']) == 3, (len(d['copies']), d['roots'])          # the folder lies inside Copy-C: no new root
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(1500)
    assert pg.locator('#ws .ws-hname').count() == 3 and len(project_json()['copies']) == 3, 'undo should remove the fourth copy'
    pg.evaluate("BookWorkspace.tab.setRow(1)"); pg.wait_for_timeout(1500)                    # (as if page 2 had been open in the Compare tab: saved by itself)
    assert project_json()['sel']['row'] == 1, project_json()['sel']
    c.close(); stop_helper()
    # --- the helper and the browser were closed: start both again --------------------------------------------------------
    start_helper(); c, pg = session(); open_workspace(pg)
    pg.wait_for_timeout(500)
    assert pg.locator('#ws .ws-empty [data-act=continue]').count() == 1, pg.inner_text('#ws')
    pg.click('#ws .ws-empty [data-act=continue]'); pg.wait_for_timeout(2500)
    # 0.11.0: "Continue" goes straight on in the Compare tab, with the pair and the page that were open
    assert pg.evaluate("document.getElementById('ws').hidden") and pg.is_visible('.ct-top'), 'Continue should open the Compare tab'
    st0 = pg.evaluate("BookWorkspace.tab.state()"); assert st0['row'] == project_json()['sel']['row'] and st0['pair'] == project_json()['pair'], (st0, project_json()['sel'])
    pg.click('#ct_tab_pages'); pg.wait_for_timeout(800)
    assert pg.locator('#ws .ws-hname').count() == 3 and pg.inner_text('#ws .ws-hname >> nth=0') == 'A-Renamed'
    assert pg.evaluate("document.getElementById('ws-banner').hidden"), 'no question, no banner: ' + pg.inner_text('#ws-banner')
    assert pg.locator('#ws .ws-hmeta.lost').count() == 0 and pg.locator('#ws-thumbs img').count() >= 2
    # a picture that fails for a moment is loaded again by itself; one that keeps failing says why and offers "Reload"
    hits = {'n': 0, 'mode': 'once'}
    def flaky(route):
        hits['n'] += 1
        if hits['mode'] == 'once' and hits['n'] == 1: return route.abort()
        if hits['mode'] == 'busy': return route.fulfill(status=423, content_type='application/json', body='{"error":"busy","message":"Another program is using this file right now."}')
        if hits['mode'] == 'down': return route.abort()
        route.continue_()
    pg.route(re.compile(r'/api/file\?'), flaky)
    pg.locator('#ws .ws-lbl[data-r="6"]').first.click()
    for _ in range(30):
        pg.wait_for_timeout(300)
        if pg.locator('#ws-thumbs img').count() >= 2: break
    assert pg.locator('#ws-thumbs img').count() >= 2 and hits['n'] >= 2, ('retry: ' + pg.inner_text('#ws-thumbs'), hits)
    hits['mode'] = 'busy'; pg.locator('#ws .ws-lbl[data-r="5"]').first.click()                    # (row 7 stays unseen: the last check below needs a page that was never loaded)
    for _ in range(40):
        pg.wait_for_timeout(500)
        if pg.locator('#ws-thumbs .ws-rl').count() >= 1: break
    assert pg.locator('#ws-thumbs .ws-rl').count() >= 1 and 'using this file' in pg.inner_text('#ws-thumbs'), pg.inner_text('#ws-thumbs')
    hits['mode'] = 'pass'; pg.locator('#ws-thumbs .ws-rl').first.click()                         # the files are fine: Reload shows them
    for _ in range(30):
        pg.wait_for_timeout(300)
        if pg.locator('#ws-thumbs img').count() >= 1 and pg.locator('#ws-thumbs .ws-rl').count() == 0: break
    assert pg.locator('#ws-thumbs img').count() >= 1 and pg.locator('#ws-thumbs .ws-rl').count() == 0, pg.inner_text('#ws-thumbs')
    pg.unroute(re.compile(r'/api/file\?'), flaky)
    # width of the columns, moving a copy and deleting several files with Shift (everything is put back afterwards)
    import gridchecks; gridchecks.run(pg, col, project_json)
    # compare a pair of pages: the two-image screen gets the scans
    pg.locator('#ws .ws-cell[data-c="0"][data-r="1"]').click(); pg.wait_for_timeout(300)
    pg.click('#ws-compare'); pg.wait_for_timeout(2500)
    assert pg.evaluate("document.getElementById('ws').hidden") and pg.is_visible('.ct-top'), 'the Compare tab should be showing'
    pg.locator('#ct_list li[data-i="1"]').click(button='right'); pg.click('#ct_flagpal button[data-c="0"]'); pg.wait_for_timeout(1800)      # a flag is saved with the project (by itself)
    assert project_json().get('flags') == {'1': 0}, project_json().get('flags')
    pg.wait_for_function("!document.querySelector('div.result_container').classList.contains('ct-stale')", timeout=120000)       # (annotations need the aligned picture)
    pg.click('#ct_pen'); pg.click('.ct-atools [data-t=rect]'); bx = pg.locator('#pane_main .ct-ann svg').bounding_box()
    pg.mouse.click(bx['x'] + bx['width'] * 0.5, bx['y'] + bx['height'] * 0.5); pg.wait_for_timeout(200); pg.keyboard.type('Ä ö mark'); pg.wait_for_timeout(1800)      # an annotation too
    an = project_json().get('annotations', {}).get('1'); assert an and an[0]['t'] == 'rect' and an[0]['text'] == 'Ä ö mark' and len(an[0]['pair']) == 2, project_json().get('annotations')
    pg.click('#ct_tab_pages'); pg.wait_for_timeout(700)
    assert not pg.evaluate("document.getElementById('ws').hidden"), 'back to the pages'
    assert pg.locator('#ws .ws-lbl[data-r="1"] svg.ws-flag').count() == 1, 'the flag shows in the grid'
    # --- a scan folder was moved: one choice of the folder that holds it is enough -----------------------------------------
    moved = os.path.join(BOOKS, 'Archiv'); os.makedirs(moved)
    shutil.move(os.path.join(BOOKS, 'Copy-B ä'), os.path.join(moved, 'Copy-B ä'))
    c.close(); stop_helper(); start_helper(); c, pg = session(); open_workspace(pg); pg.wait_for_timeout(400)
    pg.click('#ws .ws-empty [data-act=continue]'); pg.wait_for_timeout(2000)
    assert not pg.evaluate("document.getElementById('ws-banner').hidden") and pg.locator('#ws-banner [data-act=reconnect]').count() == 1, 'the missing folder should be reported'
    assert pg.locator('#ws .ws-hmeta.lost').count() == 1
    assert pg.locator('#ws .ws-lbl[data-r="1"] svg.ws-flag').count() == 1, 'the flag was kept in the project file'
    assert pg.evaluate("BookWorkspace.tab.annList(1).map(a => a.text)") == ['Ä ö mark'], 'the annotation was kept in the project file'
    push_pick(BOOKS); pg.click('#ws-banner [data-act=reconnect]')
    for _ in range(60):
        pg.wait_for_timeout(500)
        if pg.evaluate("document.getElementById('ws-banner').hidden") and pg.locator('#ws .ws-hmeta.lost').count() == 0: break
    assert pg.evaluate("document.getElementById('ws-banner').hidden") and pg.locator('#ws .ws-hmeta.lost').count() == 0, ('banner: ' + pg.inner_text('#ws-banner') + ' | toast: ' + (pg.inner_text('#ws-toast') if pg.locator('#ws-toast').count() else '-') + ' | lost: ' + str(pg.locator('#ws .ws-hmeta.lost').count()) + ' | errors: ' + str(errs) + ' | helper.log: ' + (open(os.path.join(DATA, 'helper.log'), encoding='utf-8').read()[-1500:] if os.path.exists(os.path.join(DATA, 'helper.log')) else '-'))
    pg.wait_for_timeout(1200)
    shutil.move(os.path.join(moved, 'Copy-B ä'), os.path.join(BOOKS, 'Copy-B ä')); os.rmdir(moved)       # put everything back for the next run
    # --- the helper is stopped while the page is open: seen pages stay visible, new ones say why they are missing ---------
    pg.evaluate("fetch('/api/quit', {method: 'POST', headers: {'X-BookCompare': '1'}})"); pg.wait_for_timeout(1200)   # (as if the reader had stopped)
    for _ in range(40):
        if proc.poll() is not None: break
        time.sleep(0.25)
    assert proc.poll() is not None, 'the helper should have stopped'
    pg.locator('#ws .ws-lbl[data-r="1"]').first.click()
    for _ in range(40):
        pg.wait_for_timeout(500)
        if pg.locator('#ws-thumbs img').count() >= 1: break
    assert pg.locator('#ws-thumbs img').count() >= 1, 'pages seen before stay visible: ' + pg.inner_text('#ws-thumbs') + ' | errors: ' + str(errs)
    pg.locator('#ws .ws-lbl[data-r="7"]').first.click()
    for _ in range(120):                                                  # (Windows needs a few seconds to find out that nothing answers, and each picture is tried three times)
        pg.wait_for_timeout(500)
        if 'cannot read the scans right now' in pg.inner_text('#ws-thumbs'): break
    assert 'cannot read the scans right now' in pg.inner_text('#ws-thumbs'), pg.inner_text('#ws-thumbs')
    c.close(); stop_helper()
    # --- a double-clicked project file (the program is started with its address) opens by itself ------------------------------
    start_helper(['--open', os.path.join(BOOKS, 'Project', 'Book project.bookcompare')]); c, pg = session()
    pg.goto(BASE + '/index.html')
    for _ in range(40):
        pg.wait_for_timeout(300)
        if pg.evaluate("window.BookWorkspace ? BookWorkspace.projectInfo().file : ''") == 'Book project.bookcompare': break
    assert pg.evaluate("BookWorkspace.projectInfo()") == {'name': 'Book project', 'title': '', 'file': 'Book project.bookcompare', 'state': 'saved', 'legacy': False, 'copies': 3}, pg.evaluate("BookWorkspace.projectInfo()")
    for _ in range(40):                                                   # (28 Dec 2026: the project is known a moment before its three copies are drawn; without this wait the check failed now and then)
        if pg.locator('#ws .ws-hname').count() == 3: break
        pg.wait_for_timeout(250)
    assert not pg.evaluate("document.getElementById('ws').hidden") and pg.locator('#ws .ws-hname').count() == 3
    assert jcall('POST', '/api/pending', {})[1].get('none'), 'handed out once only'
    # --- a project of an older version (a folder holding book-compare-project.json): opened, then saved as a project file ----
    old = os.path.join(BOOKS, 'Project', 'Old project'); os.makedirs(old)
    oldtext = json.dumps(dict(project_json(), projectId='old1'), indent=1).encode('utf-8')
    open(os.path.join(old, 'book-compare-project.json'), 'wb').write(oldtext)
    push_pick(os.path.join(old, 'book-compare-project.json')); pg.click('#ws-more'); pg.click('[data-m=open]'); pg.wait_for_timeout(2000)
    assert 'older version' in pg.inner_text('#ws-toast') and 'Older project' in pg.inner_text('#ws-save'), (pg.inner_text('#ws-toast'), pg.inner_text('#ws-save'))
    pg.locator('#ws .ws-hname').first.click(); pg.keyboard.type('Old-A'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1500)
    assert open(os.path.join(old, 'book-compare-project.json'), 'rb').read() == oldtext and os.listdir(old) == ['book-compare-project.json'], 'not saved by itself'
    push_pick(os.path.join(old, 'Old project.bookcompare')); pg.click('#ws-more'); pg.click('[data-m=save]'); pg.wait_for_timeout(1500)
    assert sorted(os.listdir(old)) == ['Old project.bookcompare', 'book-compare-project.json'] and open(os.path.join(old, 'book-compare-project.json'), 'rb').read() == oldtext
    assert common.read_pack(os.path.join(old, 'Old project.bookcompare'))['project']['copies'][0]['name'] == 'Old-A'
    assert '✓ Saved' in pg.inner_text('#ws-save') and 'Old project' in (pg.get_attribute('#ws-save', 'title') or ''), pg.inner_text('#ws-save')
    # --- 0.12.0: a project file of version 0.11.0 (JSON text) with its results folder: opened, it becomes one file with the stored
    #     alignments inside (only those of the current alignment engine), and the results folder is removed ----
    o11 = os.path.join(BOOKS, 'Project', 'V11'); os.makedirs(os.path.join(o11, 'Book 11.bookcompare results'))
    open(os.path.join(o11, 'Book 11.bookcompare'), 'wb').write(json.dumps(dict(project_json(), projectId='v11'), indent=1).encode('utf-8'))
    eng = pg.evaluate("BCResults.ENGINE")
    idx = {'format': 'book-compare-results', 'version': 1, 'entries': {
        'm-0123456789abcdef.bin': {'valid': eng + '|1:x|2:y|auto|std', 'c0': 1, 'k0': 'a', 'c1': 2, 'k1': 'b', 'at': 1, 'bytes': 5000},
        'm-fedcba9876543210.bin': {'valid': 'tiles-2026-11|1:x|2:y|auto|std', 'c0': 1, 'k0': 'c', 'c1': 2, 'k1': 'd', 'at': 1, 'bytes': 5000}}}
    open(os.path.join(o11, 'Book 11.bookcompare results', 'index.json'), 'w').write(json.dumps(idx))
    for n in idx['entries']: open(os.path.join(o11, 'Book 11.bookcompare results', n), 'wb').write(os.urandom(5000))
    push_pick(os.path.join(o11, 'Book 11.bookcompare')); pg.click('#ws-more'); pg.click('[data-m=open]'); pg.wait_for_timeout(3000)
    pk = common.read_pack(os.path.join(o11, 'Book 11.bookcompare'))
    assert pk['pack'] and list(pk['moves']) == ['m-0123456789abcdef.bin'] and pk['bins']['m-0123456789abcdef.bin'] == 5000 and pk['project']['projectId'] == 'v11', (pk['pack'], pk['moves'])
    assert os.listdir(o11) == ['Book 11.bookcompare'], ('the results folder is gone', os.listdir(o11))
    assert 'brought up to date' in pg.inner_text('#ws-toast') and '1 stored alignment is now inside it' in pg.inner_text('#ws-toast'), pg.inner_text('#ws-toast')
    # the next change is added at the end of the file; the stored alignment stays
    sz = pk['size']; pg.locator('#ws .ws-hname').first.click(); pg.keyboard.type('V11-A'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1500)
    pk = common.read_pack(os.path.join(o11, 'Book 11.bookcompare'))
    assert pk['size'] > sz and pk['project']['copies'][0]['name'] == 'V11-A' and list(pk['moves']) == ['m-0123456789abcdef.bin'], (pk['size'], sz)
    c.close(); stop_helper()
    print('  %s: ok' % kind)

try:
    start_helper(); api_tests(); stop_helper()
    with sync_playwright() as p:
        for kind in os.environ.get('BOOKCOMPARE_BROWSERS', 'chromium,firefox').split(','):
            scenario(p, kind)
    assert BEFORE == snapshot(), 'scan folders must be unchanged'
    assert not errs, errs
    print('ALL DESKTOP SERVER TESTS PASSED')
finally:
    stop_helper()
    shutil.rmtree(TMP, ignore_errors=True)
