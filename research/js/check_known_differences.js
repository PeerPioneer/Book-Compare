'use strict';
/* Check against known differences (PLAN.md section 4.4): is the alignment still right, and do the differences that are known
   from the owner's list (Mein Artikel\List of Differences.odt) stay visible?  Needs the test scans (not part of the repository):
       node check_known_differences.js "<folder 'Example pages'>"
   Case 1: Melopoiae, table of contents (List of Differences.odt, "Pair 02"). Group A: A-Wn1, A-Wn2, B-Br, DK-Kk, CH-Bu, D-Mu.
           Group B: A-Z, D-Mbs, D-W (D-W added by the owner on 30 Nov 2026). Known: in group B the poem lines 5, 9 and 13 stand much further to the right.
   Reference B-Br.  Measured: share of the ink in a region that has no partner within 1 px after alignment.
   Expected: the table (columns 2-4) matches in every copy (< 5 %); the three poem lines match for group A copies (< 10 %)
   and stay clearly different for the group B copy (> 50 %). Boxes are in pixels at the working height of 3000 px.
   Case 2 (optional, second argument = the folder with the Melopoiae scans "NN. [copy].jpg"): the Concert of Gods woodcut, Melopoiae p. 19,
   B-Br against D-Mu. The owner marked the white lines (fractures of the woodcut) in both copies (known_differences/woodcut_lines.json).
   Measured: along each marked line (band of +-5 px, hand-marking offset of up to 4 px allowed) the share of ink that has no partner in the
   other copy. A line that exists in only ONE copy must show up as unmatched ink in the OTHER copy; a line both copies share must match.
       node check_known_differences.js "<Example pages>" "<Melopoiae folder, with B-Br and D-Mu subfolders>"
   Case 3 (also with the second argument): Melopoiae p. 8 ("Pair 08: Tercia facies"). Reference B-Br (group B). A-Wn1 (group A) differs in the
   wording "me onii" (B, C: "meonii"), has no custos at the end of line 4, and sets "amando" differently; D-Mbs (group B) and CH-Bu, DK-Kk,
   D-Mu (group C) agree with B-Br in these places. Measured: share of the ink in a region without partner after alignment (both directions).
   Case 4 (first argument only): Liber selectarum cantionum f.19v, "Musical notation". Source: the critical apparatus in the owner's dissertation
   (Same Same but Different, 2022, 4.6, p. 207): stems of 3:12-14, 3:16, 3:18-20 and 5:15 point down in A1 and A2 but up in B; the semibreve 6:16
   stands on G in A1 and B but on F in A2. CH-E (A1) against D-FUl (A2) and US-CA (B): whole printed area, those notes, and control systems.
   Two kinds of difference are only REPORTED, not asserted: the title and the kerning are "shifted slightly" in group A. After tile alignment
   they show as 0-3 % unmatched, i.e. the alignment absorbs a shift of a few pixels (an honest limit, see PLAN.md V16). */
/* Cases 5-8 (third argument = the folder that holds the digitised copies, i.e. the folders "Liber selectarum cantionum. Digitalisate",
   "Odhecaton A. Petrucci 1504. Digitalisate", "Canti C, Petrucci 1504. Digitalisate", "Graduale Romanum. Giunta. Digitalisate",
   "Opusculum musices. Digitalisate"; results of the tests D3 and D4 of 17-18 Nov 2026, PLAN.md section 10). Whole-page values only:
   same setting = matching, different setting = clearly different. Each pair is aligned with the reference named first.
   Case 5: Liber f.8r and f.8v. CZ-Pu and GB-Lbl1 (group B) agree (< 3 %), CZ-Pu against US-CA (group A) is re-set (> 10 %);
           D-ARk and US-CA (both group A) agree (< 3 %) although the movement is large, D-ARk against CZ-Pu is re-set (> 10 %).
   Case 6: Petrucci controls: Odhecaton A1v, Paris against Washington and New York (< 3 %), Canti C Q4r Paris against Vienna (< 3 %).
   Case 7: Giunta Graduale: CCXIXv and CLVv agree between the copies (< 3 %), the lower part of CCXXv differs in all three copies (> 8 %).
   Case 8: Opusculum musices p. 30: D-Mbs against B-Br (< 3 %), D-Mbs against D-B (> 15 %, real difference of setting). D-Mbs is the reference
   because the dark border of the B-Br scans breaks the printed-area box.
       node check_known_differences.js "<Example pages>" "<Melopoiae folder or ->" "<folder with the digitised copies>"
*/
const path = require('path'), fs = require('fs');
const { loadCv, alignPair, unmatchedShare } = require('./align_chain');

const REGIONS = {
  table_cols_2_to_4: [770, 330, 1560, 1600],
  poem_line_5: [1033, 2160, 1617, 2233],
  poem_line_9: [1100, 2373, 1617, 2440],
  poem_line_13: [1067, 2593, 1617, 2657],
};
const CASES = [
  { copy: 'D-Mu', group: 'A' }, { copy: 'A-Wn1', group: 'A' }, { copy: 'CH-Bu', group: 'A' }, { copy: 'D-Mbs', group: 'B' },
  // 1 Dec 2026: the owner's updated list (Pair 02) puts D-W in group B with A-Z and D-Mbs; A-Wn2 and DK-Kk (group A) were in the list before
  { copy: 'D-W', group: 'B' }, { copy: 'A-Wn2', group: 'A' }, { copy: 'DK-Kk', group: 'A' },
];


/* ---- Case 2: woodcut lines ---- */
function inkBand(cv, ref, aligned, pts, scale, shift, orient, half) {
  const w = ref.cols, h = ref.rows, r = ref.data32F, a = aligned.data32F;
  const band = new Uint8Array(w * h);
  const q = pts.map(p => [p[0] * scale + (orient === 'v' ? shift : 0), p[1] * scale + (orient === 'h' ? shift : 0)]);
  for (let i = 0; i + 1 < q.length; i++) {                                         // join the points with straight pieces
    const n = Math.max(1, Math.ceil(Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1])));
    for (let k = 0; k <= n; k++) {
      const x = Math.round(q[i][0] + (q[i + 1][0] - q[i][0]) * k / n), y = Math.round(q[i][1] + (q[i + 1][1] - q[i][1]) * k / n);
      for (let d = -half; d <= half; d++) { const xx = orient === 'v' ? x + d : x, yy = orient === 'h' ? y + d : y; if (xx >= 0 && yy >= 0 && xx < w && yy < h) band[yy * w + xx] = 1; }
    }
  }
  const has = (m, x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h && m[yy * w + xx] > 0.5) return true; } return false; };
  let nr = 0, na = 0, ur = 0, ua = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!band[y * w + x]) continue;
    if (r[y * w + x] > 0.5) { nr++; if (!has(a, x, y)) ur++; }
    if (a[y * w + x] > 0.5) { na++; if (!has(r, x, y)) ua++; }
  }
  return { refUnmatched: 100 * ur / Math.max(nr, 1), movUnmatched: 100 * ua / Math.max(na, 1), nr, na };
}
function woodcutCase(cv, mel, rows) {
  const lines = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'known_differences', 'woodcut_lines.json'), 'utf8'));
  const r = alignPair(cv, path.join(mel, 'B-Br', '19. B-Br.jpg'), path.join(mel, 'D-Mu', '19. D-Mu.jpg'));
  const scale = r.ref.rows / lines.reference_size[1];
  let total = 0, failed = 0;
  for (const L of lines.lines) {
    let best = null;
    for (let sft = -4; sft <= 4; sft++) { const m = inkBand(cv, r.ref, r.aligned, L.points, scale, sft, L.orientation, 5); const sc = Math.max(m.refUnmatched, m.movUnmatched); if (!best || sc > best.sc) best = { sc, m, sft }; }
    const m = best.m, label = `B-Br vs D-Mu  woodcut line "${L.description}" (marked in ${L.marked_in})`;
    let ok, expect;
    if (L.present_in === 'both') { ok = m.refUnmatched < 3 && m.movUnmatched < 3; expect = 'both copies match (< 3 % unmatched)'; }
    else if (L.present_in === 'B-Br') { ok = m.refUnmatched < 3 && m.movUnmatched > 15; expect = 'D-Mu ink unmatched > 15 %, B-Br < 3 %'; }
    else if (/Mercury/.test(L.description)) { ok = null; expect = 'hairline, only reported (too thin for the working resolution)'; }
    else { ok = m.refUnmatched > 10; expect = 'B-Br ink unmatched > 10 %'; }
    if (ok !== null) { total++; if (!ok) failed++; }
    rows.push(`${ok === null ? 'INFO' : ok ? 'PASS' : 'FAIL'}  ${label}: B-Br ink unmatched ${m.refUnmatched.toFixed(1)} %, D-Mu ink unmatched ${m.movUnmatched.toFixed(1)} %   expected ${expect}`);
  }
  return { total, failed };
}

/* ---- Case 3: Melopoiae p. 8 ---- */
const P08_REGIONS = {   // pixels at the working height of 3000 px (reference B-Br)
  title: [860, 210, 1260, 280], line1_notes: [420, 340, 1900, 500], hostium: [800, 1436, 940, 1490], meonii: [1110, 1436, 1200, 1490],
  custos_line4: [1760, 1200, 1910, 1380], ephesum: [1200, 2040, 1300, 2096], amando: [1310, 2350, 1470, 2400], staves_bottom: [420, 2420, 1900, 2600],
};
function pair08Case(cv, mel, rows) {
  const file = { 'A-Wn1': 'A-Wn1 - SA.76.A.3  31 MUS MAG', 'D-Mbs': 'D-Mbs', 'CH-Bu': 'CH-Bu', 'DK-Kk': 'DK-Kk', 'D-Mu': 'D-Mu' };
  let cache, total = 0, failed = 0;
  for (const copy of ['A-Wn1', 'D-Mbs', 'CH-Bu', 'DK-Kk', 'D-Mu']) {
    const r = alignPair(cv, path.join(mel, 'B-Br', '08. B-Br.jpg'), path.join(mel, file[copy], '08. ' + copy + '.jpg'), cache); cache = r.cache;
    for (const [name, box] of Object.entries(P08_REGIONS)) {
      const pct = 100 * unmatchedShare(cv, r.ref, r.aligned, box).share;
      let ok = null, expect = 'only reported';
      const diff = copy === 'A-Wn1';
      if (name === 'line1_notes' || name === 'staves_bottom') { ok = pct < 8; expect = 'matching (< 8 %)'; }
      else if (['meonii', 'amando'].includes(name)) { ok = diff ? pct > 10 : pct < 6; expect = diff ? 'different (> 10 %)' : 'matching (< 6 %)'; }
      else if (name === 'custos_line4') { ok = diff ? pct > 30 : pct < 8; expect = diff ? 'different (> 30 %)' : 'matching (< 8 %)'; }
      if (ok !== null) { total++; if (!ok) failed++; }
      rows.push(`${ok === null ? 'INFO' : ok ? 'PASS' : 'FAIL'}  p.8  B-Br vs ${copy.padEnd(5)} ${name.padEnd(13)} ${pct.toFixed(1).padStart(5)} % unmatched   expected ${expect}`);
    }
  }
  return { total, failed };
}

/* ---- Case 4: Liber f.19v ---- */
/* Source: Schiefelbein, Same Same but Different (2022), 4.6 Kritischer Apparat, p. 207, Folio 19v. Groups A1 (D-Mbs, CH-E, ...), A2 (A-Wn, CZ-Pu, ..., D-FUl, ...),
   B (GB-Lbl1, US-CA). Known: 3:12-14, 3:16, 3:18-20 stems down in A1 and A2, up in B; 5:15 stem down in A1 and A2, up in B; 6:16 semibreve on G in A1
   and B, on F in A2 (a press corruption). CH-E (A1) is the reference. Regions in pixels at the working height of 3000 px (reference CH-E). */
const F19V_REGIONS = { stems_3_12_to_20: [1283, 1050, 1833, 1367], note_5_15: [1533, 1983, 1600, 2250], note_6_16: [1508, 2525, 1592, 2608], system1_control: [520, 230, 1850, 420], system4_control: [520, 1440, 1880, 1620] };
function folio19vCase(cv, root, rows) {
  const f = c => path.join(root, 'Musical notation. ' + c);
  let cache, total = 0, failed = 0;
  for (const [copy, file, group] of [['D-FUl', 'D-FUl.jpg', 'A2'], ['US-CA', 'US-CA.jpg', 'B']]) {
    const r = alignPair(cv, f('CH-E.JPG'), f(file), cache); cache = r.cache;
    const [x0, y0, x1, y1] = r.box, whole = 100 * unmatchedShare(cv, r.ref, r.aligned, [x0, y0, x1, y1]).share;
    const wok = group === 'A2' ? whole < 3 : whole > 5; total++; if (!wok) failed++;
    rows.push(`${wok ? 'PASS' : 'FAIL'}  f.19v  CH-E (A1) vs ${copy.padEnd(5)} (${group})  whole printed area ${whole.toFixed(1).padStart(5)} % unmatched   expected ${group === 'A2' ? 'nearly matching (< 3 %)' : 'clearly different (> 5 %)'}`);
    for (const [name, box] of Object.entries(F19V_REGIONS)) {
      const pct = 100 * unmatchedShare(cv, r.ref, r.aligned, box).share;
      let ok = null, expect = 'only reported (the apparatus says A1 and B agree here)';
      if (name.startsWith('system')) { ok = pct < 8; expect = 'matching (< 8 %)'; }
      else if (name === 'note_6_16') { if (group === 'A2') { ok = pct > 15; expect = 'different (> 15 %): F instead of G'; } }
      else { ok = group === 'A2' ? pct < 3 : pct > 12; expect = group === 'A2' ? 'matching (< 3 %)' : 'different (> 12 %): stems up instead of down'; }
      if (ok !== null) { total++; if (!ok) failed++; }
      rows.push(`${ok === null ? 'INFO' : ok ? 'PASS' : 'FAIL'}  f.19v  CH-E (A1) vs ${copy.padEnd(5)} (${group})  ${name.padEnd(17)} ${pct.toFixed(1).padStart(5)} % unmatched   expected ${expect}`);
    }
  }
  return { total, failed };
}

/* ---- Cases 5-8: pairs from the digitised copies (whole-page values) ---- */
function findScan(dir, re) {                                                                  // first file in dir (searched downwards) whose name matches re
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const f = path.join(d, e.name); if (e.isDirectory()) { const r = walk(f); if (r) return r; } else if (re.test(e.name)) return f; } return null; };
  if (!fs.existsSync(dir)) throw new Error('folder not found: ' + dir);
  const f = walk(dir); if (!f) throw new Error('no scan ' + re + ' in ' + dir); return f;
}
function pairsCase(cv, scans, rows, label, list) {                                            // list: [title, refFile, otherFile, 'same'|'different', limit]
  let total = 0, failed = 0;
  for (const [title, refF, othF, kind, limit] of list) {
    const r = alignPair(cv, refF, othF), [x0, y0, x1, y1] = r.box, whole = 100 * unmatchedShare(cv, r.ref, r.aligned, [x0, y0, x1, y1]).share;
    const ok = kind === 'same' ? whole < limit : whole > limit; total++; if (!ok) failed++;
    rows.push(`${ok ? 'PASS' : 'FAIL'}  ${label}  ${title.padEnd(34)} whole printed area ${whole.toFixed(1).padStart(5)} % unmatched   expected ${kind === 'same' ? 'matching (< ' : 'clearly different (> '}${limit} %)`);
  }
  return { total, failed };
}
function liber8Case(cv, scans, rows) {
  const L = path.join(scans, 'Liber selectarum cantionum. Digitalisate'), list = [];
  for (const [fol, cz, gb, ca] of [['8r', 'NK4134_R.jpg', 'K9a24_010_R.jpg', 'Harvard_0022.jpg'], ['8v', 'NK4135_L.jpg', 'K9a24_011_L.jpg', 'Harvard_0023.jpg']]) {
    const f = (d, n) => findScan(path.join(L, d), new RegExp('^' + n.replace('.', '\.') + '$'));
    list.push([`f.${fol} CZ-Pu (B) vs GB-Lbl1 (B)`, f('CZ-Pu', cz), f('GB-Lbl1', gb), 'same', 3], [`f.${fol} CZ-Pu (B) vs US-CA (A)`, f('CZ-Pu', cz), f('US-CA', ca), 'different', 10]);
    // control inside group A (D-ARk, Arnstadt 2105, is group A on f.8): same setting although photographed differently (the movement is large, the unmatched ink is not)
    const ar = findScan(path.join(L, 'D-ARk'), new RegExp('fol 00' + fol + '\\.', 'i'));
    list.push([`f.${fol} D-ARk (A) vs US-CA (A)`, ar, f('US-CA', ca), 'same', 3], [`f.${fol} D-ARk (A) vs CZ-Pu (B)`, ar, f('CZ-Pu', cz), 'different', 10]);
  }
  return pairsCase(cv, scans, rows, 'Liber ', list);
}
function petrucciCase(cv, scans, rows) {
  const O = path.join(scans, 'Odhecaton A. Petrucci 1504. Digitalisate'), C = path.join(scans, 'Canti C, Petrucci 1504. Digitalisate');
  const o = (d, n) => findScan(path.join(O, d), new RegExp('Page_' + String(n).padStart(3, '0') + '_')), c = (d, n) => findScan(path.join(C, d), new RegExp('Page_' + String(n).padStart(3, '0') + '_'));
  return pairsCase(cv, scans, rows, 'Petrucci', [
    ['Odhecaton A1v Paris vs Washington', o('F-Pn. Odhecaton A. Petrucci 1504', 4), o('US-Wc. Odhecaton A. Petrucci 1504', 8), 'same', 3],
    ['Odhecaton A1v Paris vs New York', o('F-Pn. Odhecaton A. Petrucci 1504', 4), o('US-NYp. Odhecaton A. Petrucci 1504', 4), 'same', 3],
    ['Canti C Q4r Paris vs Vienna', c('F-Pn. Canti C', 249), c('A-Wn. Canti C', 255), 'same', 3]]);
}
function giuntaCase(cv, scans, rows) {
  const G = path.join(scans, 'Graduale Romanum. Giunta. Digitalisate'), m = n => findScan(path.join(G, 'Biblioteca nazionale Marciana - Venezia'), new RegExp('Image_' + n + '\.jpg$'));
  const v1 = n => findScan(path.join(G, 'Vatican 1'), new RegExp(n)), v2 = n => findScan(path.join(G, 'Vatican 2'), new RegExp(n));
  return pairsCase(cv, scans, rows, 'Giunta ', [
    ['CCXIXv Vatican 1 vs Marciana', v1('Inc\.S\.245_0004_'), m('0005'), 'same', 3],
    ['CCXIXv Vatican 1 vs Rossiana', v1('Inc\.S\.245_0004_'), v2('0152_'), 'same', 3],
    ['CLVv Vatican 1 vs Vatican 2', v1('Inc\.S\.244_0312_'), v2('_0024_'), 'same', 3],
    ['CCXXv Vatican 1 vs Marciana (set differently)', v1('Inc\.S\.245_0006_'), m('0007'), 'different', 8],
    ['CCXXv Vatican 1 vs Rossiana (other text)', v1('Inc\.S\.245_0006_'), v2('0154_'), 'different', 8]]);
}
function opusculumCase(cv, scans, rows) {                                                     // page n of B-Br = scan n-1 of D-Mbs and D-B
  const D = path.join(scans, 'Opusculum musices. Digitalisate'), sc = (d, n) => findScan(path.join(D, d), new RegExp('_Image_' + String(n).padStart(4, '0') + '\.jpg$'));
  const mbs = sc('D-Mbs. Opusculum musices', 29), br = findScan(path.join(D, 'B-Br. Opusculum musices'), /^page_030\.jpg$/), db = sc('D-B. Opusculum musices', 29);
  return pairsCase(cv, scans, rows, 'Opusculum', [['p.30 D-Mbs vs B-Br', mbs, br, 'same', 3], ['p.30 D-Mbs vs D-B (other setting)', mbs, db, 'different', 15]]);
}

/* ---- Case 9 (A4 / A1, 20 Nov 2026): the printed-area box of the reference ---- */
/* Opusculum musices, Brussels (dark gilt border inside the picture): with the standard box 22 of 68 pages failed ("box too small") and many others got a box
   that covered the whole scan. The second candidate (outer 5 % ignored, pipeline.js chooseBox) must be taken on those pages, and must NOT be taken where the
   standard box is right (Opusculum p.20, the Antiphonarium Bodleian scan, Liber f.8r of D-ARk: their boxes must stay as they were). No partner scan is needed. */
function boxCase(cv, root, scans, rows) {
  const { prepareReference } = require('./pipeline'), { loadRed } = require('./align_chain');
  const O = path.join(scans, 'Opusculum musices. Digitalisate', 'B-Br. Opusculum musices');
  const ant = findScan(path.join(scans, 'Antiphonarium Augustense. Ratdolt 1495. Digitalisate'), /\.jpe?g$/i);
  const dark = n => findScan(O, new RegExp('^page_' + String(n).padStart(3, '0') + '\\.jpg$'));
  const items = [];
  for (const n of [7, 11, 14, 19, 22, 29, 32, 63]) items.push([`Opusculum p.${n} (standard box is a fragment)`, dark(n), 'border']);
  for (const n of [9, 56, 68]) items.push([`Opusculum p.${n} (standard box is the whole scan)`, dark(n), 'border']);
  items.push(['Opusculum p.20 (standard box right)', dark(20), 'standard'], ['Antiphonarium Bodleian (standard box right)', ant, 'standard']);
  let fd = null; try { fd = findScan(path.join(root, 'Liber selectarum. f4r'), /D-FUl\.jpe?g$/i); } catch (e) { /* not staged */ }
  if (fd) items.push(['Liber f.4r D-FUl (standard box is a fragment)', fd, 'border']);
  let total = 0, failed = 0;
  for (const [title, file, want] of items) {
    const r = loadRed(cv, file), W = r.cols, H = r.rows, st = prepareReference(cv, r), b = st.box;
    const area = (b[2] - b[0]) * (b[3] - b[1]) / (W * H), tx = 0.01 * W, ty = 0.01 * H;
    const sides = (b[0] <= tx) + (b[2] >= W - tx) + (b[1] <= ty) + (b[3] >= H - ty);
    r.delete(); st.ref.delete();
    const ok = st.boxInfo.which === want && area > 0.2 && area < 0.9 && sides <= 1; total++; if (!ok) failed++;
    rows.push(`${ok ? 'PASS' : 'FAIL'}  box  ${title.padEnd(52)} ${st.boxInfo.which.padEnd(8)} box ${(100 * area).toFixed(0).padStart(3)} % of the page, touches ${sides} edges   expected ${want} box, 20-90 % of the page, at most 1 edge`);
  }
  return { total, failed };
}

/* ---- Case 10 (A3, 20 Nov 2026): a page with almost no ink ---- */
/* The tile step needs something to hold on to. On a page with (almost) no ink in the printed area only the rough alignment is used and the result says so
   (sparse). Control: the real page, Odhecaton A1v Paris against New York (matching), must NOT be flagged. Test page: the same two scans with everything
   but a strip of 4 % of the height painted white (a title page, a blank page with one line). */
function sparseCase(cv, scans, rows) {
  const jpeg = require('jpeg-js'), os = require('os');
  const O = path.join(scans, 'Odhecaton A. Petrucci 1504. Digitalisate'), o = (d, n) => findScan(path.join(O, d), new RegExp('Page_' + String(n).padStart(3, '0') + '_'));
  const paris = o('F-Pn. Odhecaton A. Petrucci 1504', 4), ny = o('US-NYp. Odhecaton A. Petrucci 1504', 4);
  const blank = (file, name) => {
    const i = jpeg.decode(fs.readFileSync(file), { useTArray: true, maxMemoryUsageInMB: 2048 }), keep0 = Math.round(0.30 * i.height), keep1 = Math.round(0.34 * i.height);
    for (let y = 0; y < i.height; y++) if (y < keep0 || y >= keep1) i.data.fill(255, y * i.width * 4, (y + 1) * i.width * 4);
    const out = path.join(os.tmpdir(), 'bc_sparse_' + name + '.jpg'); fs.writeFileSync(out, jpeg.encode(i, 85).data); return out;
  };
  let total = 0, failed = 0;
  const run = (title, a, b, wantSparse) => {
    const r = alignPair(cv, a, b), ok = r.sparse === wantSparse; total++; if (!ok) failed++;
    rows.push(`${ok ? 'PASS' : 'FAIL'}  sparse  ${title.padEnd(44)} ink share of the picture ${(100 * r.density).toFixed(1).padStart(5)} %   flagged ${String(r.sparse).padEnd(5)}   expected ${wantSparse ? 'flagged (rough alignment only)' : 'not flagged'}`);
    r.ref.delete(); r.aligned.delete(); if (r.rough) r.rough.delete();
  };
  run('Odhecaton A1v Paris vs New York (real page)', paris, ny, false);
  run('same pages, all but a strip painted white', blank(paris, 'a'), blank(ny, 'b'), true);
  return { total, failed };
}

/* ---- Case 11 (A2, 20 Nov 2026): an item outside the printed area ---- */
/* Odhecaton H1r: the signature (a small gothic "H", lower right, outside the printed area) is present in all three scans (Paris, New York, Washington), so it
   must NOT show as a difference. Before A2 it stood 10-15 px (in the overlay; 60 px in the working picture) from its partner: 100 % unmatched. Region in pixels
   of the Paris scan at the working height of 3000 px. */
function marginCase(cv, scans, rows) {
  const dir = path.join(scans, 'Odhecaton A. Petrucci 1504. Digitalisate', 'H1r'), paris = findScan(dir, /btv1b/), ny = findScan(dir, /nyp/), wc = findScan(dir, /LC_sgmt/);
  const SIG = [3080, 2480, 3230, 2650];
  let cache, total = 0, failed = 0;
  for (const [name, file] of [['New York', ny], ['Washington', wc]]) {
    const r = alignPair(cv, paris, file, cache); cache = r.cache;
    const pct = 100 * unmatchedShare(cv, r.ref, r.aligned, SIG).share, ok = pct < 45; total++; if (!ok) failed++;
    rows.push(`${ok ? 'PASS' : 'FAIL'}  margin  H1r signature, Paris vs ${name.padEnd(10)} ${pct.toFixed(1).padStart(5)} % unmatched   expected matching (< 45 %; 100 % before A2)   items moved ${r.margin ? r.margin.moved.length : 0} of ${r.margin ? r.margin.seen : 0}`);
  }
  return { total, failed };
}

/* The cases run in SEPARATE processes: each one decodes big scans, and OpenCV.js (WebAssembly) would run out of memory when all cases share one
   process. "--only=3" runs just case 3 (cases: 1 table of contents, 2 woodcut, 3 page 8, 4 folio 19v, 5-8 digitised copies, 9 box, 10 near-empty page, 11 margin item, 12 single letters on page 2). Without it all cases run, one process each. */
/* Case 12 (second argument): Melopoiae p. 2, two single letters. Source: the owner's list (Pair 02), line 1, col. 5: "Conradus" in group A, "Couradus" in group B
   (A-Z, D-Mbs, D-W); and "Te tamen" in the poem under the table, which group B prints as "Tc tamen" (found on 28 Dec 2026 by comparing twelve copies, not yet in
   the owner's list). Measured: ink without partner in a box around that one letter; two neighbouring letters serve as control.
   Measured on 28 Dec 2026 (0.26.0): 4.2-6.2 % where the letter differs, 0.0-0.5 % everywhere else; the limits stand between the two. */
const P02_REGIONS = { conradus_n: [1674, 336, 1706, 370], te_e: [806, 2224, 836, 2256], control_o: [1650, 336, 1674, 370], control_T: [770, 2212, 806, 2256] };
function page02Case(cv, mel, rows) {
  const file = { 'A-Wn1': 'A-Wn1 - SA.76.A.3  31 MUS MAG/02. A-Wn1.jpg', 'CH-Bu': 'CH-Bu/02. CH-Bu.jpg', 'US-R': 'US-R/02. US-R.jpg', 'A-Z': 'A-Z/Cropped/02. A-Z.JPG', 'D-Mbs': 'D-Mbs/02. D-Mbs.jpg', 'D-W': 'D-W/02. D-W.jpg' };
  let cache, total = 0, failed = 0;
  for (const copy of Object.keys(file)) {
    const r = alignPair(cv, path.join(mel, 'B-Br', '02. B-Br.jpg'), path.join(mel, file[copy]), cache), groupB = ['A-Z', 'D-Mbs', 'D-W'].includes(copy); cache = r.cache;
    for (const [name, box] of Object.entries(P02_REGIONS)) {
      const pct = 100 * unmatchedShare(cv, r.ref, r.aligned, box).share, diff = groupB && !name.startsWith('control');
      const ok = diff ? pct > 3 : pct < 1.5;
      total++; if (!ok) failed++;
      rows.push(`${ok ? 'PASS' : 'FAIL'}  p.2  B-Br vs ${copy.padEnd(5)} ${name.padEnd(11)} ${pct.toFixed(1).padStart(5)} % unmatched   expected ${diff ? 'different (> 3 %)' : 'matching (< 1.5 %)'}`);
    }
  }
  return { total, failed };
}

function tocCase(cv, root, rows) {
  const dir = path.join(root, 'Melopoiae. Table of contents'), file = c => path.join(dir, 'Text. ' + c + '.jpg');
  let cache, failed = 0, total = 0;
  for (const { copy, group } of CASES) {
    const r = alignPair(cv, file('B-Br'), file(copy), cache); cache = r.cache;
    for (const [name, box] of Object.entries(REGIONS)) {
      const pct = 100 * unmatchedShare(cv, r.ref, r.aligned, box).share;
      const isPoem = name.startsWith('poem');
      const expectDifferent = isPoem && group === 'B';
      const ok = expectDifferent ? pct > 50 : (isPoem ? pct < 10 : pct < 5);
      total++; if (!ok) failed++;
      rows.push(`${ok ? 'PASS' : 'FAIL'}  B-Br vs ${copy.padEnd(5)} (group ${group})  ${name.padEnd(18)} ${pct.toFixed(1).padStart(5)} % unmatched   expected ${expectDifferent ? 'clearly different (> 50 %)' : (isPoem ? 'matching (< 10 %)' : 'matching (< 5 %)')}`);
    }
  }
  return { total, failed };
}
(async () => {
  const args = process.argv.slice(2), flags = args.filter(a => a.startsWith('--')), pos = args.filter(a => !a.startsWith('--'));
  const root = pos[0], mel = pos[1] === '-' ? null : pos[1], scans = pos[2], only = (flags.find(a => a.startsWith('--only=')) || '').slice(7);
  if (!root) { console.error('usage: node check_known_differences.js "<Example pages folder>" ["<Melopoiae folder>" or -] ["<folder with the digitised copies>"]'); process.exit(2); }
  if (!only) {                                                                               // parent: one child process per case
    const cp = require('child_process'); let failed = 0, total = 0;
    for (const k of [...(mel ? ['1', '2', '3', '4', '12'] : ['1', '4']), ...(scans ? ['5', '6', '7', '8', '9', '10', '11'] : [])]) {
      const r = cp.spawnSync(process.execPath, [__filename, '--only=' + k, ...pos], { encoding: 'utf8', maxBuffer: 1 << 26 });
      process.stdout.write(r.stdout || ''); if (r.stderr) process.stderr.write(r.stderr);
      const m = /RESULT (\d+) (\d+)/.exec(r.stdout || ''); if (m) { total += +m[1]; failed += +m[2]; } else { failed++; total++; console.log(`FAIL  case ${k} did not finish (exit code ${r.status})`); }
    }
    if (!scans) console.log('(cases 5-11, Liber f.8, Petrucci, Giunta, Opusculum, box, near-empty page, margin item, skipped: give the folder with the digitised copies as third argument)');
    if (!mel) console.log('(cases 2, 3 and 12, Melopoiae woodcut, page 8 and the single letters of page 2, skipped: give the Melopoiae folder as second argument)');
    console.log(failed ? `\nKNOWN-DIFFERENCES CHECK FAILED: ${failed} of ${total}` : `\nKNOWN-DIFFERENCES CHECK OK (${total} of ${total})`);
    process.exit(failed ? 1 : 0);
  }
  const cv = await loadCv(), rows = [];
  const res = { 1: () => tocCase(cv, root, rows), 2: () => woodcutCase(cv, mel, rows), 3: () => pair08Case(cv, mel, rows), 4: () => folio19vCase(cv, root, rows),
    5: () => liber8Case(cv, scans, rows), 6: () => petrucciCase(cv, scans, rows), 7: () => giuntaCase(cv, scans, rows), 8: () => opusculumCase(cv, scans, rows), 9: () => boxCase(cv, root, scans, rows), 10: () => sparseCase(cv, scans, rows), 11: () => marginCase(cv, scans, rows),
    12: () => page02Case(cv, mel, rows) }[only]();
  console.log(rows.join('\n')); console.log(`RESULT ${res.total} ${res.failed}`);
  process.exit(0);
})().catch(e => { console.error(e && e.message ? e : (typeof e === 'number' && typeof cvGlobal !== 'undefined' ? e : 'error ' + e)); process.exit(1); });
