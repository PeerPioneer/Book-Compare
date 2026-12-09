"""The tile-based alignment engine (js/align-engine.js + js/align-worker.js + OpenCV.js) in a real browser (Chromium).
Loads the two sample scans of the traherne book pair, sets the first as reference, aligns the second onto it and checks
 * every step reports a time, the picture sizes are right,
 * the tile step really improves the match (unmatched ink after the tiles is lower than after the rough step, and small),
 * a file that is not a picture gives a clear error instead of hanging,
 * background alignment (V8-V10): the movement alone (alignStore), packed small, gives back the same colour picture as aligning directly
   (warpStored vs alignColor), and the reference page is prepared only once for the same key,
 * "Staffs first" (0.22.0) on a page without staves falls back to the smooth bend and says so (no staves),
 * the two ways for music printed in two impressions (0.23.0) on a made-up page (music_two_impressions.py): "Staff lines first" lays the staff
   lines on each other and finds the notes 7.5 px lower; "Notes and text first" lays the note heads on each other (the staff lines then stand
   apart) and outlines the one word that moved on its own; the same from the stored movement,
 * no script error on the page.
Run:  python3 -m http.server 8765 -d app   (in the repository folder), then   python3 tests/workspace/test_align_worker.py"""
import sys
from playwright.sync_api import sync_playwright
import common
from common import URL, errs

A = 'images/usecases/book/case2-traherne2-a-original.jpg'
B = 'images/usecases/book/case2-traherne2-b-original.jpg'

JS = """async ([a, b]) => {
  const get = async u => new File([await (await fetch(u)).blob()], u.split('/').pop(), {type: 'image/jpeg'});
  if (!AlignEngine.supported()) return {unsupported: true};
  const e = AlignEngine.create(), out = {};
  let t = performance.now();
  out.init = await e.init(); out.init_wall = (performance.now() - t) / 1000;
  t = performance.now(); out.ref = await e.reference(await get(a)); out.ref_wall = (performance.now() - t) / 1000;
  t = performance.now(); out.al = await e.align(await get(b), true); out.al_wall = (performance.now() - t) / 1000;
  try { await e.align(new File(['this is not a picture'], 'bad.jpg', {type: 'image/jpeg'}), false); out.bad = 'no error'; }
  catch (err) { out.bad = String(err.message); }
  // the direct colour result, and the same from the stored movement
  const fa = await get(a), fb = await get(b);
  await e.reference(fa);
  const direct = await e.alignColor(fb, null, true);
  t = performance.now(); const st = await e.alignStore(fa, 'A#1', fb, null); out.store_wall = (performance.now() - t) / 1000;
  t = performance.now(); const st2 = await e.alignStore(fa, 'A#1', fb, null); out.store2_wall = (performance.now() - t) / 1000;    // (reference kept)
  t = performance.now(); const ws = await e.warpStored(fb, st.bin); out.warp_wall = (performance.now() - t) / 1000;
  const p1 = new Uint8ClampedArray(direct.pixels), p2 = new Uint8ClampedArray(ws.pixels);
  let sum = 0, n = 0, big = 0, alpha = 0;
  for (let i = 0; i < p1.length; i += 4) { if (p1[i + 3] !== p2[i + 3]) alpha++; if (!p1[i + 3] || !p2[i + 3]) continue; const d = Math.abs(p1[i] - p2[i]); sum += d; n++; if (d > 40) big++; }
  out.cmp = {w: [direct.w, ws.w], h: [direct.h, ws.h], mean: sum / n, big: big / n, alpha: alpha / (p1.length / 4), bin: st.bin.byteLength, bin_direct: direct.bin ? direct.bin.byteLength : 0,
             mv: !!(ws.movement && ws.movement.pixels.byteLength), u: [direct.unmatched_tiles, st.unmatched_tiles, ws.unmatched_tiles], stored: ws.stored};
  const wsS = await e.warpStored(fb, st.bin, 'staffs'); out.staffs = [wsS.bend, wsS.staffs];      // 0.22.0: a page of text has no staves: smooth bending
  const rough = await e.roughColor(); out.rough = [rough.w, rough.h];
  e.terminate();
  return out;
}"""

# 0.23.0: the two ways for music printed in two impressions, on a made-up page (music_two_impressions.py): "Staff lines first" lays the staff lines on
# each other and reports how far the notes stand lower; "Notes and text first" lays the notes on each other (the staff lines then stand apart) and
# outlines the word that moved on its own; both also from the stored movement
MUSIC_JS = """async ([a64, b64, sets]) => {
  const f = (b, n) => new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], n, {type: 'image/png'});
  const e = AlignEngine.create(), out = {};
  await e.init();
  const fa = f(a64, 'music1.png'), fb = f(b64, 'music2.png');
  await e.reference(fa);
  const dark = (r, pts, thr) => { const px = new Uint8ClampedArray(r.pixels), k = r.w / 1400; let n = 0;
    for (const [x, y] of pts) { let m = 255; for (let dy = -1; dy <= 1; dy++) { const i = (Math.round(y * k + dy) * r.w + Math.round(x * k)) * 4; m = Math.min(m, px[i]); } if (m < thr) n++; }
    return n / pts.length; };
  const darks = (r) => { const o = {}; for (const k in sets) o[k] = dark(r, sets[k], k === 'faint' ? 225 : 175); return o; };   // (copy 2's thin grey lines: lighter)
  for (const bend of ['staffs', 'notes']) {
    const r = await e.alignColor(fb, null, true, bend);
    out[bend] = Object.assign({bend: r.bend, staffs: r.staffs, notes: r.notes, staffNotes: r.staffNotes, marks: r.marks}, darks(r));
  }
  const st = await e.alignStore(fa, 'M#1', fb, null);
  for (const bend of ['staffs', 'notes']) { const w = await e.warpStored(fb, st.bin, bend); out['stored_' + bend] = Object.assign({bend: w.bend, staffs: w.staffs, notes: w.notes, marks: w.marks}, darks(w)); }
  e.terminate();
  return out;
}"""

def music(pg):
    import base64, statistics
    import music_two_impressions as M
    a64, b64 = (base64.b64encode(M.page(c)).decode() for c in (1, 2))
    ly = lambda s, x: -max(0.0, x - M.EMPTY_FROM) * 0.012 if s == M.EMPTY_STAFF else 0.0
    pts = lambda f: [(x, t + k * M.SP + ly(s, x)) for s, t in enumerate(M.TOPS) for k in range(5) for x in range(230, 1200, 20) if f(s, x)]
    sets = {'lines': pts(lambda s, x: x < M.FAINT_FROM - 20),                                     # the staff lines, where copy 2's are strong
            'faint': pts(lambda s, x: x > M.FAINT_FROM + 20),                                     # where copy 2's are thin, grey and broken (a third of it gaps: at best about 0.67)
            'empty': pts(lambda s, x: s == M.EMPTY_STAFF and M.EMPTY_FROM + 80 < x < M.FAINT_FROM - 20),   # the empty stretch of one staff
            'heads': [p for s in range(len(M.TOPS)) for p in M.notes(s)]}
    r = pg.evaluate(MUSIC_JS, [a64, b64, sets])
    k = 1.5                                                                      # page px -> working px (3000 / 2000)
    s, n = r['staffs'], r['notes']
    med = statistics.median([v for v in s['staffNotes'] if v is not None])
    print('music in two impressions (made-up page): staff lines first: %d staves, notes %.1f px lower (planted %.1f), staff lines on each other at %d %% of the places '
          '(%d %% where copy 2\'s are thin and broken); notes and text first: note heads on each other at %d %%, staff lines at %d %% (%d %% on the empty stretch), %d outline(s): %s' % (
              s['staffs'], med, M.NOTE_DY * k, 100 * s['lines'], 100 * s['faint'], 100 * n['heads'], 100 * n['lines'], 100 * n['empty'], len(n['marks'] or []), [m[:5] for m in (n['marks'] or [])[:3]]))
    assert s['bend'] == 'staffs' and s['staffs'] == len(M.TOPS), s
    assert abs(med - M.NOTE_DY * k) < 1.5, 'notes against the staves: %.1f px (planted %.1f)' % (med, M.NOTE_DY * k)
    assert s['lines'] > 0.9, 'staff lines first: the staff lines must lie on each other: %.2f' % s['lines']
    assert s['faint'] > 0.5, 'staff lines first: also where copy 2\'s lines are thin and broken (0.24.0, Melopoiae p. 17): %.2f' % s['faint']
    assert n['bend'] == 'notes' and n['notes'] == 1, n
    assert n['heads'] > 0.9, 'notes and text first: the note heads must lie on each other: %.2f' % n['heads']
    assert n['lines'] < 0.3, 'notes and text first: the staff lines must stand apart (5 px planted): %.2f' % n['lines']
    assert n['empty'] < 0.3, 'notes and text first: also on the empty stretch of a staff (0.24.0, Melopoiae p. 16): %.2f' % n['empty']
    wx0, wy0, wx1, wy1 = M.words(M.MOVED[0])[M.MOVED[1]]
    hit = [m for m in (n['marks'] or []) if m[0] < wx1 * k and m[2] > wx0 * k and m[1] < wy1 * k and m[3] > wy0 * k]
    assert hit and abs(hit[0][4] - M.MOVED_DX * k) < 5, 'the moved word is not outlined (or by a wrong amount): %s' % (n['marks'],)
    assert len(n['marks']) <= 3, 'too many outlines: %s' % (n['marks'],)
    for b in ('staffs', 'notes'):
        w = r['stored_' + b]
        assert w['bend'] == b and all(abs(w[q] - r[b][q]) < 0.05 for q in ('lines', 'faint', 'empty', 'heads')), (b, w, r[b])
    assert r['stored_notes']['notes'] == 1 and r['stored_notes']['marks'] and len(r['stored_notes']['marks']) == len(n['marks']), r['stored_notes']


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--allow-file-access-from-files'] if URL.startswith('file:') else [])
        pg = b.new_context(viewport={'width': 1200, 'height': 800}, service_workers='block').new_page()
        pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
        pg.on('console', lambda m: errs.append('CONSOLE ' + m.text) if m.type == 'error' and '/api/' not in (m.location or {}).get('url', '') else None)
        pg.goto(URL); pg.wait_for_timeout(800)
        r = pg.evaluate(JS, [A, B])
        assert not r.get('unsupported'), 'this browser has no Worker / OffscreenCanvas / createImageBitmap'
        print('OpenCV.js loaded in %.1f s; reference %dx%d in %.1f s; aligned copy %dx%d in %.1f s' % (
            r['init']['load_s'], r['ref']['w'], r['ref']['h'], r['ref_wall'], r['al']['w'], r['al']['h'], r['al_wall']))
        al = r['al']
        print('steps: decode %.2f, ink %.2f, rough %.2f, tiles %.2f s; unmatched ink: rough %.1f %% -> tiles %.1f %%' % (
            al['decode_s'], al['ink_s'], al['rough_s'], al['tiles_s'], 100 * al['unmatched_rough'], 100 * al['unmatched_tiles']))
        for k in ('decode_s', 'ink_s', 'rough_s', 'tiles_s', 'total_s'):
            assert al[k] > 0, 'no time reported for ' + k
        assert r['ref']['w'] > 100 and r['ref']['h'] > 100 and al['w'] > 100 and al['h'] > 100, 'picture sizes missing'
        assert al['unmatched_tiles'] < al['unmatched_rough'], 'the tile step did not improve the match'
        assert al['unmatched_tiles'] < 0.15, 'too much ink unmatched after the tiles (limit 15 %): %.1f %%' % (100 * al['unmatched_tiles'])
        assert r['bad'] != 'no error' and 'could not open' in r['bad'], 'a bad file gave: ' + r['bad']
        cm = r['cmp']
        print('stored movement: %d KB (direct %d KB); aligned in %.1f s, again with the same reference %.1f s, bent from the stored movement in %.1f s; differs from the direct result by %.2f grey levels on average, %.3f %% over 40, edge %.3f %%' % (
            cm['bin'] / 1024, cm['bin_direct'] / 1024, r['store_wall'], r['store2_wall'], r['warp_wall'], cm['mean'], 100 * cm['big'], 100 * cm['alpha']))
        assert cm['w'][0] == cm['w'][1] and cm['h'][0] == cm['h'][1] and cm['stored'] and cm['mv'], cm
        assert cm['mean'] < 1.0 and cm['big'] < 0.002 and cm['alpha'] < 0.01, cm
        assert 20000 < cm['bin'] < 3000000 and cm['bin_direct'] > 20000, cm
        assert abs(cm['u'][0] - cm['u'][1]) < 0.01 and cm['u'][1] == cm['u'][2], cm['u']
        assert r['warp_wall'] < r['store_wall'], 'bending from the stored movement must be quicker than aligning'
        assert r['rough'] == [cm['w'][0], cm['h'][0]], r['rough']
        assert r['staffs'] == ['smooth', 0], 'staffs first on a page without staves: ' + str(r['staffs'])
        music(pg)
        bad = [e for e in errs if 'bad.jpg' not in e and 'Failed to load resource' not in e]
        assert not bad, 'script errors: ' + str(bad)
        print('ALIGN WORKER OK'); b.close()

if __name__ == '__main__':
    main()
