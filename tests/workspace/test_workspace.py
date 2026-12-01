"""Automatic test of the whole-book workspace (app/js/workspace.js).

It builds small made-up scan folders inside the browser's private storage (never your own folders), drives the workspace like a
person would, and checks with assert statements. Most important check: the scan folders are byte-for-byte unchanged afterwards.

Run (needs Python, `pip install playwright`, `playwright install chromium`):
    cd app && python3 -m http.server 8765 &        # serve the app
    python3 tests/workspace/test_workspace.py
"""
import json
from common import *

with sync_playwright() as p:
    b, ctx, pg, before = setup3(p)
    def cell(ci, r): return pg.locator('#ws .ws-cell[data-c="%d"][data-r="%d"]' % (ci, r))
    # the name field of "Add a copy" stays empty and only shows an example
    pg.click('#ws .ws-addbtn'); pg.wait_for_timeout(150)
    assert pg.get_attribute('#ac-name', 'placeholder') == 'e. g. Austria, Austrian National Library' and pg.input_value('#ac-name') == ''
    pg.click('#ac-ok'); assert 'Austria, Austrian National Library' in pg.inner_text('#ac-err'); pg.click('[data-close]')
    # a whole folder is the default; a folder can also be opened to take single pictures
    pg.click('#ws .ws-addbtn'); pg.wait_for_timeout(150)
    pg.evaluate("k=>window.__picks.push(window.__h[k])", 'B'); pg.click('#ac-folder'); pg.wait_for_timeout(500)
    assert pg.is_checked('#ac-groups input[data-g="0"]') and 'already used by B-Test' in pg.inner_text('#ac-groups'), 'one folder: all of it is the default'
    pg.evaluate("document.querySelector('#ac-groups details').open = true"); pg.wait_for_timeout(300)        # (the arrow; a click on the folder name would tick or untick it)
    boxes = pg.locator('#ac-groups .flist input'); assert boxes.count() == 6 and all(boxes.nth(i).is_checked() for i in range(6))
    for i in (0, 1, 2, 3, 5): boxes.nth(i).uncheck()
    assert pg.evaluate("document.querySelector('#ac-groups input[data-g=\"0\"]').indeterminate") and '1 of 6' in pg.inner_text('#ac-groups')
    pg.fill('#ac-name', 'B-One'); pg.click('#ac-ok'); pg.wait_for_timeout(600)
    assert pg.locator('#ws .ws-hname').count() == 4 and [x for x in col(pg, 3) if x != '-'] == ['img_11.JPG'], col(pg, 3)
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(200); assert pg.locator('#ws .ws-hname').count() == 3, 'Undo takes the extra copy away again'
    pg.click('#ws .ws-addbtn'); pg.wait_for_timeout(150)
    pg.evaluate("k=>window.__picks.push(window.__h[k])", 'B'); pg.click('#ac-folder'); pg.wait_for_timeout(500)
    pg.uncheck('#ac-groups input[data-g="0"]'); pg.fill('#ac-name', 'B-None'); pg.click('#ac-ok')
    assert 'Tick at least one folder or picture' in pg.inner_text('#ac-err'); pg.click('[data-close]')
    # folders were read, natural file-name order, start row, several sub-folders, TIFF ignored
    assert col(pg, 0)[:2] == ['scan_001.jpg', 'scan_002.jpg']
    assert col(pg, 1) == ['-', 'img_1.JPG', 'img_2.JPG', 'img_3.JPG', 'img_10.JPG', 'img_11.JPG', 'img_12.JPG', '-']
    assert col(pg, 2)[:6] == ['x_1.jpg', 'x_3.jpg', 'x_5.jpg', 'x_2.jpg', 'x_4.jpg', 'x_6.jpg']
    assert thumbs(pg, 2), 'thumbnails should load'
    # editing and undo/redo (also by keyboard)
    cell(1, 4).click(); insert_gap(pg, 2); pg.wait_for_timeout(150)
    assert col(pg, 1)[4:6] == ['-', '-']
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(150); assert col(pg, 1)[4] == 'img_10.JPG'
    pg.keyboard.press('Control+y'); pg.wait_for_timeout(150); assert col(pg, 1)[4] == '-'
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(150)
    # "Start numbering" asks for pagination or foliation
    cell(0, 1).click(); cellmenu(pg, 'startnum'); pg.wait_for_timeout(150)
    # 0.15.0 (owner): foliation is the default for a new project and stands first
    assert pg.locator('#ws-scrim input[name=nm-style]').count() == 2 and pg.locator('#ws-scrim input[value=folio]').is_checked()
    assert pg.locator('#ws-scrim input[name=nm-style]').first.get_attribute('value') == 'folio'
    pg.check('#ws-scrim input[value=folio]'); pg.click('#nm-ok'); pg.wait_for_timeout(150)
    lbl = lambda r: pg.locator('#ws .ws-lbl[data-r="%d"] b' % r).inner_text()
    assert [lbl(0), lbl(1), lbl(2), lbl(3)] == ['Front 1', '1r', '1v', '2r'], [lbl(0), lbl(1), lbl(2), lbl(3)]
    pg.locator('#ws .ws-lbl[data-r="2"]').dblclick(); pg.keyboard.type('Index'); pg.keyboard.press('Enter'); pg.wait_for_timeout(150)
    assert lbl(2) == 'Index'
    # the switch under More keeps the rows you named yourself
    pg.click('#ws-more'); assert 'Switch to pagination' in pg.inner_text('#ws-menu'); pg.click('[data-m=folio]'); pg.wait_for_timeout(150)
    assert [lbl(1), lbl(2), lbl(3)] == ['Page 1', 'Index', 'Page 3']
    pg.click('#ws-more'); assert 'Switch to foliation' in pg.inner_text('#ws-menu'); pg.click('[data-m=folio]'); pg.wait_for_timeout(150)
    assert [lbl(1), lbl(2), lbl(3)] == ['1r', 'Index', '2r']
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(150); assert lbl(1) == 'Page 1'      # undo also undoes the switch
    pg.keyboard.press('Control+y'); pg.wait_for_timeout(150); assert lbl(1) == '1r'
    # 0.15.0 (owner): "Don't compare" works on all the marked rows at once, and the selected cell fades at once
    cell(0, 3).click(); cell(0, 5).click(modifiers=['Shift']); pg.wait_for_timeout(150)
    cellmenu(pg, 'skiprow'); pg.wait_for_timeout(200)
    assert all(pg.locator('#ws .ws-row[data-r="%d"]' % r).first.evaluate("e => e.classList.contains('skipped')") for r in (3, 4, 5)), 'rows 3 to 5 are not compared'
    assert not pg.locator('#ws .ws-row[data-r="2"]').first.evaluate("e => e.classList.contains('skipped')")
    op = pg.evaluate("getComputedStyle(document.querySelector('#ws .ws-cell.sel > *')).opacity"); assert float(op) < 0.75, ('the selected cell is faded at once', op)
    cell(0, 4).click(); cellmenu(pg, 'skiprow'); pg.wait_for_timeout(200)
    assert not pg.locator('#ws .ws-row[data-r="4"]').first.evaluate("e => e.classList.contains('skipped')") and pg.locator('#ws .ws-row[data-r="3"]').first.evaluate("e => e.classList.contains('skipped')"), 'one row back'
    pg.keyboard.press('Control+z'); pg.keyboard.press('Control+z'); pg.wait_for_timeout(200)
    assert not any(pg.locator('#ws .ws-row[data-r="%d"]' % r).first.evaluate("e => e.classList.contains('skipped')") for r in (3, 4, 5)), 'undo'
    # a project must never be saved in a folder that holds scans of this project (a folder that only contains such folders is fine, see test_roots.py)
    for target in ('B', 'AB'):
        pg.evaluate("k=>window.__picks.push(window.__h[k])", target); pg.click('#ws-more'); pg.click('[data-m=save]'); pg.wait_for_timeout(400)
        assert 'scan folder' in pg.inner_text('#ws-toast'), 'saving into a scan folder must be refused'
    pg.evaluate("window.__picks.push(window.__h.proj)"); pg.click('#ws-more'); pg.click('[data-m=save]'); pg.wait_for_timeout(900)
    assert '✓ Saved' in pg.inner_text('#ws-save') and 'Book project' in (pg.get_attribute('#ws-save', 'title') or ''), pg.inner_text('#ws-save')
    assert project_files(pg) == ['Book project.bookcompare'], project_files(pg)        # the project is one file
    d = read_project(pg); assert [c['name'] for c in d['copies']] == ['A-Test', 'B-Test', 'C-Test'] and d['labels'] == {'2': 'Index'} and d['folio'] is True
    assert d['version'] == 2 and len(d['roots']) == 3 and all(len(c['locs']) == 1 for c in d['copies']) and 'tray' not in d
    # 0.11.0: the chip says that saving is automatic, with the time; Ctrl+S saves at once and says so
    import re as _re; assert _re.search(r'\d\d:\d\d', pg.get_attribute('#ws-save', 'title')) and not _re.search(r'\d\d:\d\d', pg.inner_text('#ws-save')), pg.inner_text('#ws-save')   # 0.16.0: the time only in the tooltip
    pg.locator('#ws-vp').focus(); pg.keyboard.press('Control+s'); pg.wait_for_timeout(600)
    assert 'Saved in' in pg.inner_text('#ws-toast') and 'saved automatically' in pg.inner_text('#ws-toast'), pg.inner_text('#ws-toast')
    # 0.12.0: the website keeps stored alignments inside the project file too (a real file of the browser's own storage here)
    got = pg.evaluate("""async () => { const p = { c0: 1, k0: 'a.jpg', c1: 2, k1: 'b.jpg', i0: { size: 10, fp: 'x' }, i1: { size: 20, fp: 'y' } };
      const bin = new Uint8Array(30000).map((v, i) => i % 251).buffer;
      if (!BCResults.available()) return 'not available';
      await BCResults.save(p, bin, { u: 0.1 }); const back = await BCResults.read(p);
      return [back && back.byteLength, await BCResults.count(2), Object.keys(BCResults.storedSync()).length]; }""")
    assert got == [30000, 1, 1], got
    pg.wait_for_timeout(1200); assert read_project(pg)['format'] == 'book-compare-project', 'the project still reads after a stored page was added'
    # 0.11.0: pictures in the grid (off at first, kept in the project; taller rows)
    assert pg.get_attribute('#ws-pics', 'aria-pressed') == 'false' and pg.locator('#ws .ws-cell .tn').count() == 0 and read_project(pg).get('thumbs') is False
    h40 = pg.locator('#ws .ws-row').first.bounding_box()['height']
    pg.click('#ws-pics'); pg.wait_for_timeout(300)
    assert pg.get_attribute('#ws-pics', 'aria-pressed') == 'true' and pg.locator('#ws .ws-row').first.bounding_box()['height'] > h40 + 40
    pg.wait_for_function("document.querySelectorAll('#ws .ws-cell .tn img').length >= 3", timeout=20000)
    pg.wait_for_timeout(1200); assert read_project(pg)['thumbs'] is True
    pg.click('#ws-pics'); pg.wait_for_timeout(300); assert pg.locator('#ws .ws-cell .tn').count() == 0 and abs(pg.locator('#ws .ws-row').first.bounding_box()['height'] - h40) < 1
    # the website shows the background alignment greyed, with a note (0.16.0: only the toolbar button, no menu entry)
    pg.click('#ws-more'); assert pg.locator('#ws-menu [data-m=bg]').count() == 0 and pg.locator('#ws-menu [data-m=ref]').count() == 0 and pg.locator('#ws-menu [data-m=help]').count() == 0; pg.click('#ws-more')
    assert pg.is_disabled('#ws-bgbtn') and 'desktop program' in (pg.get_attribute('#ws-bgbtn', 'title') or ''), 'the toolbar button (0.15.0)'
    assert pg.locator('#ws-cmpbtn').count() == 0, 'no "Compare 1 and 2" button under the previews (0.15.0)'
    # column width, moving a copy, deleting a range of files with Shift (the grid is left as it was)
    import gridchecks; gridchecks.run(pg, col, lambda: read_project(pg))
    # N2: the project's name, in the top bar; kept in the project file
    assert 'De humani corporis fabrica' in pg.get_attribute('#ws-title', 'placeholder')
    pg.fill('#ws-title', 'Liber selectarum cantionum · Grimm & Wirsung, Augsburg 1520'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1300)
    assert read_project(pg)['title'] == 'Liber selectarum cantionum · Grimm & Wirsung, Augsburg 1520'
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(200); assert pg.input_value('#ws-title').startswith('Liber'), 'the grid undo leaves the name alone'
    pg.keyboard.press('Control+y'); pg.wait_for_timeout(200)
    # 0.17.0 (owner): no "Book Compare" in the top bar - the project's name comes first, large and bold; the two tabs stand out, with icons
    top = pg.evaluate("""(() => { const t = document.querySelector('#ws .ws-top'), n = document.getElementById('ws-title'), cs = getComputedStyle(n);
        return { text: t.innerText, first: t.firstElementChild === n, w: +cs.fontWeight, px: parseFloat(cs.fontSize),
                 tabs: [...t.querySelectorAll('.ws-tab')].map(b => [!!b.querySelector('svg'), b.innerText.trim()]), brand: !!t.querySelector('.ws-brand') }; })()""")
    assert 'Book Compare' not in top['text'] and top['first'] and not top['brand'] and top['w'] >= 600 and top['px'] >= 18, top
    assert top['tabs'] == [[True, 'Pages'], [True, 'Compare']], top['tabs']
    # N6: the first column (row names) can be made wider and narrower, like the others; a double-click fits the names
    lw = lambda: pg.evaluate("document.querySelector('#ws .ws-corner').getBoundingClientRect().width")
    w0 = lw(); bb = pg.locator('#ws .ws-rz[data-c=lbl]').bounding_box(); x = bb['x'] + bb['width'] / 2; y = bb['y'] + bb['height'] / 2
    pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(x + 30, y, steps=4); pg.mouse.move(x + 60, y, steps=4); pg.mouse.up(); pg.wait_for_timeout(1300)
    assert abs(lw() - (w0 + 60)) < 2 and abs(pg.evaluate("document.querySelector('#ws .ws-lbl').getBoundingClientRect().width") - (w0 + 60)) < 2, (w0, lw())
    assert read_project(pg)['lblw'] == round(w0 + 60), read_project(pg).get('lblw')
    pg.dblclick('#ws .ws-rz[data-c=lbl]'); pg.wait_for_timeout(200); assert 64 <= lw() < w0 + 60, lw()
    # N5 / item 18: the gap goes ABOVE the selected cell, and the number is asked for
    cell(1, 2).click(); pg.click('#ws-toolbar [data-act=gap]'); pg.wait_for_timeout(150)
    assert 'above' in pg.inner_text('#ws-scrim') and pg.input_value('#gapN') == '1'; pg.click('#ws-scrim [data-close]')
    # item 17: the right mouse button on a cell opens the menu of the cell, its copy and its row
    cell(1, 2).click(button='right'); pg.wait_for_timeout(150)
    assert pg.is_visible('#ws-ctx') and [t.strip().split(' (')[0].split(' · ')[0].upper() for t in pg.locator('#ws-ctx .ws-mhead').all_inner_texts()] == ['THIS CELL', 'THIS COPY', 'THIS ROW']
    pg.keyboard.press('Escape'); pg.wait_for_timeout(100); assert pg.locator('#ws-ctx').count() == 0
    # the one menu: Project, Grid, Font and Help (0.16.0: Export only in the Compare tab, where it works)
    pg.click('#ws-more'); heads = [t.strip().upper() for t in pg.locator('#ws-menu .ws-mhead').all_inner_texts()]
    assert heads == ['PROJECT', 'GRID', 'NAMES OF THE COPIES (COMPARE TAB)', 'HELP'] and pg.locator('#ws-menu [data-m=x-view]').count() == 0, heads
    pg.keyboard.press('Escape')
    # 0.16.0 (owner): a quieter grid - no "3 copies · 6 rows", no "1"/"2" in every cell (the column of copy 1 and copy 2 is lightly tinted,
    # its heading has the copy's colour and the number after the name), the notes only where something is missing, no "More for this cell"
    assert pg.locator('#ws-summary').count() == 0 and pg.locator('#ws .ws-cell .pm').count() == 0 and pg.locator('#ws-cellmore').count() == 0
    st0 = pg.evaluate("BookWorkspace.tab.state()"); ids = [c_['id'] for c_ in st0['copies']]; i1 = ids.index(st0['pair'][0]); i2 = ids.index(st0['pair'][1])
    h1 = pg.locator('#ws .ws-hcell[data-c="%d"]' % i1)
    assert 'k1' in h1.get_attribute('class') and h1.locator('.ws-hpm').inner_text() == '1' and pg.locator('#ws .ws-hcell[data-c="%d"] .ws-hpm' % i2).inner_text() == '2'
    assert pg.evaluate("(i) => getComputedStyle(document.querySelector('#ws .ws-hcell[data-c=\"' + i + '\"]')).backgroundColor", i1) == pg.evaluate("(() => { const d = document.createElement('div'); d.style.color = DIFF_COLOR_1; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; })()"), 'the heading of copy 1 has its colour'
    assert pg.locator('#ws .ws-cell.p1').count() == pg.locator('#ws .ws-cell[data-c="%d"]' % i1).count() > 0 and pg.locator('#ws .ws-cell.p2').count() > 0
    smalls = pg.evaluate("[...document.querySelectorAll('#ws .ws-lbl')].map(l => [+l.dataset.r, (l.querySelector('small') || {}).textContent || ''])")
    full = [i for i in range(pg.evaluate("BookWorkspace.tab.rowCount()")) if all(pg.evaluate("([c, r]) => !!BookWorkspace.tab.cellKey(c, r)", [cid, i]) for cid in ids)]
    for i, t_ in smalls:
        if i in full: assert t_ in ('', 'starts here', 'not compared'), (i, t_)
        elif t_ not in ('starts here', 'not compared'): assert 'of 3 copies' in t_, (i, t_)
    metas = pg.locator('#ws .ws-hmeta').all_inner_texts(); rc = pg.evaluate("BookWorkspace.tab.rowCount()")
    for ci, cid in enumerate(ids):
        n_ = sum(1 for r in range(rc) if pg.evaluate("([c, r]) => !!BookWorkspace.tab.cellKey(c, r)", [cid, r]))
        assert (('%d files in grid' % n_) in metas[ci]) == (n_ < rc), (ci, n_, rc, metas[ci])
    # 0.17.0 (owner): copy 1 and copy 2 are chosen with the right mouse button on a cell or a column head; a copy that is already the
    # other one changes places with it; no "Swap 1 and 2" button in the preview any more
    assert 'Swap' not in pg.inner_text('#ws-pvsub') and pg.locator('#ws-pvsub button').count() == 0
    i3 = [i for i in range(len(ids)) if i not in (i1, i2)][0]
    pair = lambda: pg.evaluate("BookWorkspace.tab.state().pair")
    pg.locator('#ws .ws-hcell[data-c="%d"]' % i3).click(button='right'); pg.wait_for_timeout(120)
    assert pg.inner_text('#ws-ctx [data-act=mk2]') == 'Make it copy 2' and pg.is_enabled('#ws-ctx [data-act=mk2]'); pg.click('#ws-ctx [data-act=mk2]'); pg.wait_for_timeout(200)
    assert pair() == [ids[i1], ids[i3]] and 'is copy 2 now' in pg.inner_text('#ws-toast'), pair()
    assert pg.locator('#ws .ws-hcell[data-c="%d"] .ws-hpm' % i3).inner_text() == '2' and pg.locator('#ws .ws-hcell[data-c="%d"] .ws-hpm' % i2).count() == 0
    cell(i3, 0).click(button='right'); pg.wait_for_timeout(120)
    assert pg.inner_text('#ws-ctx [data-act=mk1]') == 'Make it copy 1 (swaps 1 and 2)' and pg.is_disabled('#ws-ctx [data-act=mk2]'); pg.click('#ws-ctx [data-act=mk1]'); pg.wait_for_timeout(200)
    assert pair() == [ids[i3], ids[i1]], ('swapped', pair())
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(200); pg.keyboard.press('Control+z'); pg.wait_for_timeout(200)
    if pair() != [ids[i1], ids[i2]]: pg.evaluate("(p) => { BookWorkspace.tab.setCopy(0, p[0]); BookWorkspace.tab.setCopy(1, p[1]); }", [ids[i1], ids[i2]])
    assert pair() == [ids[i1], ids[i2]], pair()
    # 0.19.0 (owner): a short name of up to eight letters per copy (shown in the left rail of the Compare tab when chosen); empty: the first word
    cname = lambda i: pg.evaluate("(i) => BookWorkspace.tab.state().copies[i].name", i)
    cell(i3, 0).click(button='right'); pg.wait_for_timeout(120)
    assert pg.inner_text('#ws-ctx [data-act=shortname]').startswith('Short name'); pg.click('#ws-ctx [data-act=shortname]'); pg.wait_for_selector('#ws-sn')
    assert pg.get_attribute('#ws-sn', 'maxlength') == '8' and pg.input_value('#ws-sn') == '' and pg.get_attribute('#ws-sn', 'placeholder') == 'At most 8 letters'
    pg.fill('#ws-sn', 'Wolfenb'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    assert pg.evaluate("(id) => BookWorkspace.tab.shortName(id)", ids[i3]) == 'Wolfenb' and pg.locator('#ws-sn').count() == 0
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(200)
    sn0 = pg.evaluate("(id) => BookWorkspace.tab.shortName(id)", ids[i3]); assert sn0 != 'Wolfenb' and sn0 == cname(i3)[:8].strip(), ('undo: the first eight letters again (0.20.0)', sn0, cname(i3))
    # 0.20.0 (owner: an option in the Pages tab): the short name stands in every copy's heading; a click there opens the same window
    chip = pg.locator('#ws .ws-hcell[data-c="%d"] .ws-hsn' % i3); assert chip.inner_text() == sn0
    chip.click(); pg.wait_for_selector('#ws-sn'); pg.fill('#ws-sn', 'Chip'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    assert pg.evaluate("(id) => BookWorkspace.tab.shortName(id)", ids[i3]) == 'Chip' and pg.locator('#ws .ws-hcell[data-c="%d"] .ws-hsn' % i3).inner_text() == 'Chip'
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(200)
    # 0.16.0 (owner): the text of the program cannot be selected, only what one types
    assert pg.evaluate("getComputedStyle(document.querySelector('#ws .ws-lbl b')).userSelect") == 'none' and pg.evaluate("getComputedStyle(document.querySelector('#ws-title')).userSelect") != 'none'
    # deleting a file: gone from the workspace, no "set aside" tray, the scan itself is untouched
    assert pg.locator('#ws-tray').count() == 0 and 'Set aside' not in pg.inner_text('#ws')
    cell(2, 0).click(); assert pg.inner_text('[data-act=del]') == 'Delete file'; pg.click('[data-act=del]'); pg.wait_for_timeout(1500)     # automatic saving
    assert col(pg, 2)[:2] == ['x_3.jpg', 'x_5.jpg'] and 'x_1.jpg' not in col(pg, 2)
    assert 'x_1.jpg' not in json.dumps(read_project(pg)['copies'][2]['cells'])
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(150); assert col(pg, 2)[0] == 'x_1.jpg'          # undo
    pg.keyboard.press('Delete'); pg.wait_for_timeout(150); assert col(pg, 2)[0] == 'x_3.jpg'              # Delete key
    # add the deleted file to the copy again, at the end
    cell(2, 0).click(); cellmenu(pg, 'addfiles'); pg.wait_for_timeout(700)
    assert 'x_1.jpg' in pg.inner_text('#af-list') and 'x_3.jpg' not in pg.inner_text('#af-list')
    pg.check('#af-list input[data-gall]'); pg.click('#af-ok'); pg.wait_for_timeout(300)
    c2 = col(pg, 2)
    assert c2[:5] == ['x_3.jpg', 'x_5.jpg', 'x_2.jpg', 'x_4.jpg', 'x_6.jpg'] and c2[5] == 'x_1.jpg', c2
    # add pages from another folder (Copy-B, picked once) to the end of copy A
    cell(0, 7).click(); cellmenu(pg, 'addfiles'); pg.wait_for_timeout(500)
    assert pg.is_checked('input[name=af-where][value=end]')
    pg.evaluate("window.__picks.push(window.__h.B)"); pg.click('#af-folder'); pg.wait_for_timeout(600)
    assert 'img_1.JPG' in pg.inner_text('#af-list')
    pg.check('#af-list input[data-gall]'); pg.click('#af-ok'); pg.wait_for_timeout(600)
    a = col(pg, 0)
    assert a[8:14] == ['img_1.JPG', 'img_2.JPG', 'img_3.JPG', 'img_10.JPG', 'img_11.JPG', 'img_12.JPG'], a
    pg.wait_for_timeout(1300); dd = read_project(pg); assert len(dd['copies'][0]['locs']) == 2 and any(k.startswith('@1/') for k in dd['copies'][0]['cells'] if k), dd['copies'][0]['cells']
    assert len(dd['roots']) == 3, 'Copy-B is already a known folder: no new root'
    cell(0, 9).click(); pg.wait_for_timeout(900); assert thumbs(pg, 1)       # previews of the files from the second folder
    # an empty cell is filled first ...
    cell(1, 0).click(); cellmenu(pg, 'addfiles'); pg.wait_for_timeout(500)
    assert pg.is_checked('input[name=af-where][value=row]') and pg.input_value('#af-row') == '1'
    pg.select_option('#af-known', label='Copy-A'); pg.wait_for_timeout(600)
    pg.locator('#af-list input[data-j="0"]').first.check(); pg.click('#af-ok'); pg.wait_for_timeout(500)
    assert col(pg, 1)[:3] == ['scan_001.jpg', 'img_1.JPG', 'img_2.JPG'], col(pg, 1)
    # ... and where a cell is taken, the pages below move down
    cell(1, 1).click(); cellmenu(pg, 'addfiles'); pg.wait_for_timeout(500)
    pg.select_option('#af-known', label='Copy-A'); pg.wait_for_timeout(600)
    pg.locator('#af-list details').first.evaluate("d => d.open = true"); pg.wait_for_timeout(200)
    pg.locator('#af-list input[data-j="0"]').first.check()
    pg.check('input[name=af-where][value=row]'); pg.fill('#af-row', '2'); pg.click('#af-ok'); pg.wait_for_timeout(500)
    assert col(pg, 1)[:4] == ['scan_001.jpg', 'scan_002.jpg', 'img_1.JPG', 'img_2.JPG'], col(pg, 1)       # scan_001 was no longer offered (already in the grid); scan_002 went in at row 2
    # the folder that holds the project file cannot be a scan folder
    pg.click('#ws .ws-addbtn'); pg.evaluate("window.__picks.push(window.__h.proj)"); pg.click('#ac-folder'); pg.wait_for_timeout(400)
    assert 'project file' in pg.inner_text('#ac-err'), pg.inner_text('#ac-err'); pg.click('[data-close]')
    # hand a pair to the two-image screen and come back
    cell(0, 1).click(); pg.wait_for_timeout(300)
    pg.click('#ws-compare'); pg.wait_for_timeout(1500)
    assert pg.evaluate("document.getElementById('ws').hidden")
    assert pg.evaluate("[...document.querySelectorAll('#compare_container ul.vertical-image-list img')].every(i=>i.src.startsWith('blob:') && i.naturalWidth>0)")
    leave_compare(pg); pg.wait_for_timeout(600)
    assert not pg.evaluate("document.getElementById('ws').hidden"), 'Back (or the PAGES tab) must return to the workspace'
    # the two-image screen starts in Perspective mode
    assert pg.evaluate("document.querySelector('#transform_select #selected-text').textContent.trim()") == 'Perspective'
    assert pg.evaluate("document.querySelector('#transform_select').MDCSelect.value") == 'perspective'
    # reopen later (new page): the browser has forgotten the permissions. One click on "Allow access", no folder is chosen again.
    pg2 = reopen(ctx); lock(pg2, 'Copy-A', 'Copy-B', 'Copy-C')
    pg2.click('#books_btn'); pg2.wait_for_timeout(600); pg2.click('#ws .ws-empty [data-act=continue]'); pg2.wait_for_timeout(1500)
    assert pg2.locator('#ws .ws-hname').count() == 3
    assert not hid(pg2, '#ws-banner') and pg2.locator('#ws-banner [data-act=allow]').count() == 1 and pg2.locator('#ws-banner [data-act=reconnect]').count() <= 1
    assert pg2.locator('#ws .ws-hmeta.lost').count() == 3 and 'permission needed' in pg2.inner_text('#ws .ws-hmeta.lost')
    assert thumbs(pg2, 2) and prompts(pg2) == [], 'pages seen before are shown from memory, no permission asked yet'
    # COMPARE asks for the folders it needs (the test browser allows one folder per click, the worst case)
    pg2.locator('#ws .ws-cell[data-c="0"][data-r="2"]').click(); pg2.wait_for_timeout(300)
    pg2.click('#ws-compare'); pg2.wait_for_timeout(1000)
    assert not pg2.evaluate("document.getElementById('ws').hidden") and 'once more' in pg2.inner_text('#ws-toast'), pg2.inner_text('#ws-toast')
    pg2.click('#ws-compare'); pg2.wait_for_timeout(1500)
    assert pg2.evaluate("document.getElementById('ws').hidden") and prompts(pg2) == ['Copy-A', 'Copy-B'], prompts(pg2)
    leave_compare(pg2); pg2.wait_for_timeout(600)
    clicks = 0
    while not hid(pg2, '#ws-banner') and clicks < 6:
        pg2.click('#ws-banner [data-act=allow]'); clicks += 1; pg2.wait_for_timeout(700)
    assert hid(pg2, '#ws-banner') and pg2.locator('#ws .ws-hmeta.lost').count() == 0 and thumbs(pg2, 2)
    assert sorted(prompts(pg2)) == ['Copy-A', 'Copy-B', 'Copy-C'], prompts(pg2)       # three separate folders = three permissions, never a folder picker
    assert pg2.evaluate("window.__picks.length") == 0
    d2 = read_project(pg2); assert d2['labels'] == {'2': 'Index'} and d2['copies'][0]['cells'][8] == '@1/img_1.JPG'
    # refusing access leaves the banner in place
    pg3 = reopen(ctx); lock(pg3, 'Copy-A', 'Copy-B', 'Copy-C'); pg3.evaluate("window.__deny = true")
    pg3.click('#books_btn'); pg3.wait_for_timeout(600); pg3.click('#ws .ws-empty [data-act=continue]'); pg3.wait_for_timeout(1500)
    pg3.click('#ws-banner [data-act=allow]'); pg3.wait_for_timeout(800)
    assert not hid(pg3, '#ws-banner') and 'did not give access' in pg3.inner_text('#ws-toast')
    pg3.close()
    # the folders are not known any more (another computer / browser data cleared): ONE folder choice reconnects all copies
    pg2.evaluate("""(async()=>{ const d = await new Promise(r=>{const q=indexedDB.open('book-compare',1); q.onsuccess=()=>r(q.result)}); await new Promise(r=>{const tx=d.transaction('handles','readwrite'); tx.objectStore('handles').clear(); tx.oncomplete=r;}); })()""")
    pg2.evaluate("window.__picks.push(window.__h.proj)"); pg2.click('#ws-more'); pg2.click('[data-m=open]'); pg2.wait_for_timeout(1200)
    assert not hid(pg2, '#ws-banner') and pg2.locator('#ws-banner [data-act=reconnect]').count() == 1
    pg2.evaluate("window.__picks.push(window.__h.scans)"); pg2.click('#ws-banner [data-act=reconnect]'); pg2.wait_for_timeout(1500)
    assert hid(pg2, '#ws-banner') and thumbs(pg2, 2)
    pg2.wait_for_timeout(1200)
    d3 = read_project(pg2); assert len(d3['roots']) == 1 and d3['roots'][0]['name'] == 'scans', d3['roots']       # all copies now share one folder
    # a wrong folder is not accepted
    pg2.evaluate("""(async()=>{ const d = await new Promise(r=>{const q=indexedDB.open('book-compare',1); q.onsuccess=()=>r(q.result)}); await new Promise(r=>{const tx=d.transaction('handles','readwrite'); tx.objectStore('handles').clear(); tx.oncomplete=r;}); })()""")
    pg2.evaluate("window.__picks.push(window.__h.proj)"); pg2.click('#ws-more'); pg2.click('[data-m=open]'); pg2.wait_for_timeout(1200)
    assert not hid(pg2, '#ws-banner')
    pg2.evaluate("window.__picks.push(window.__h.proj)"); pg2.click('#ws-banner [data-act=reconnect]'); pg2.wait_for_timeout(900)
    assert not hid(pg2, '#ws-banner'), 'a folder without the scans must not be accepted'
    # large project: only a few rows exist in the page at any time (project written by the first version, with no folder information)
    big = {'format': 'book-compare-project', 'version': 1, 'projectId': 'big', 'nextCopy': 21, 'ns': 0, 'folio': False, 'labels': {}, 'skip': {}, 'flags': {'0': 2, '5': 4, 'x': 1, '3': 9, '7': 'a', '8': -1, '9': 1.5}, 'nextAnn': 3, 'annotations': {'2': [{'id': 1, 't': 'ellipse', 'x': 0.2, 'y': 0.3, 'w': 0.1, 'h': 0.05, 'col': 3, 'text': 'ok', 'pair': [1, 2]}, {'id': 1, 't': 'star', 'x': 0.5, 'y': 0.5, 'w': 0.1, 'h': 0.1}, {'id': 2, 't': 'rect', 'x': 7, 'y': -3, 'w': 'abc', 'h': 0.2, 'col': 99, 'text': 5, 'pair': 'no'}, 'junk', None], 'x': [{'id': 9, 't': 'note', 'x': 0.1, 'y': 0.1}], '4': 'no'}, 'pair': [1, 2], 'sel': {'ci': 0, 'row': 0}, 'tray': [{'cid': 1, 'key': 'img_000.jpg'}],
           'copies': [{'id': i + 1, 'name': 'Copy-%02d' % (i + 1), 'folder': 'Copy-%02d' % (i + 1), 'keys': [], 'cells': [('img_%03d.jpg' % r) if (r + i * 7) % 53 > 3 else None for r in range(544)]} for i in range(20)]}
    pg2.evaluate("async(j)=>{ const r = await navigator.storage.getDirectory(); const bd = await r.getDirectoryHandle('bigproj',{create:true}); const fh = await bd.getFileHandle('book-compare-project.json',{create:true}); const w = await fh.createWritable(); await w.write(j); await w.close(); window.__h.big = bd; }", json.dumps(big))
    pg2.evaluate("window.__picks.push(window.__h.big)"); pg2.click('#ws-more'); pg2.click('[data-m=open]'); pg2.wait_for_timeout(1500)
    assert pg2.locator('#ws .ws-hname').count() == 20 and pg2.locator('#ws .ws-row').count() < 40
    # flags in a project file: only real row numbers with a colour 0-5 are taken over, nothing else (and they show in the grid)
    assert pg2.evaluate("[0, 3, 5, 7, 8, 9].map(i => BookWorkspace.tab.rowInfo(i).flag)") == [2, None, 4, None, None, None]
    assert pg2.locator('#ws .ws-lbl[data-r="0"] svg.ws-flag').count() == 1 and pg2.locator('#ws .ws-lbl[data-r="3"] svg.ws-flag').count() == 0
    # annotations in a project file: known shapes only, numbers kept inside the picture, a repeated or missing number replaced, nothing else
    an = pg2.evaluate("BookWorkspace.tab.annList(2)")
    assert [x['t'] for x in an] == ['ellipse', 'rect'] and an[0]['id'] == 1 and an[0]['text'] == 'ok' and an[0]['col'] == 3 and an[0]['pair'] == [1, 2], an
    assert an[1]['id'] == 2 and an[1]['x'] == 1 and an[1]['y'] == 0 and an[1]['w'] == 0 and an[1]['col'] == 0 and an[1]['text'] == '' and an[1]['pair'] == [None, None], an[1]
    assert pg2.evaluate("BookWorkspace.tab.annList(4).length + BookWorkspace.tab.annList(5).length") == 0 and pg2.evaluate("BookWorkspace.tab.rowInfo(2).ann") == 2
    nid = pg2.evaluate("BookWorkspace.tab.annAdd(2, {t: 'note', x: 0.4, y: 0.4, col: 1, text: 't', pair: [1, 2]})"); assert nid == 3, nid        # new numbers go on after the saved ones
    assert pg2.evaluate("BookWorkspace.tab.annSet(2, 3, {t: 'rect', id: 99, x: 5, text: 'u'})") and pg2.evaluate("BookWorkspace.tab.annList(2)[2]") == {'id': 3, 't': 'note', 'x': 1, 'y': 0.4, 'w': 0, 'h': 0, 'col': 1, 'text': 'u', 'pair': [1, 2]}
    assert pg2.evaluate("BookWorkspace.tab.annDel(2, 3)") and pg2.evaluate("BookWorkspace.tab.annList(2).length") == 2
    # the scan folders were only read
    assert before == snapshot(pg2), 'scan folders must be unchanged'
    assert not errs, errs
    print('ALL WORKSPACE TESTS PASSED')
    b.close()
