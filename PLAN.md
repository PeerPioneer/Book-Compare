# Book Compare — the plan

Last revised: 20 November 2026.

This file is the plan for Book Compare, written in plain language. It exists so that the
plan lives next to the code instead of only in someone's memory: the owner of the project
can read it, and every future working session can read it. When a decision changes, change
it here.

---

## 1. What Book Compare is for

Book Compare superimposes scans of **different copies of the same early printed edition**
so that a human can see where they differ. The material it is built for is printed around
1500: the *Liber selectarum cantionum* (544 printed pages, 20 surviving copies) and the
*Melopoiae sive harmoniae*, with pages of music, of text and of woodcuts.

It replaces the superimposition mode of Aruspix, which is no longer maintained and which
fails on some of the pages that matter here.

The purpose is **research output**: finding out what was changed in the press and in what
order — stop-press corrections as against later alterations by owners. The findings go into
scholarly work, so the tool must help a person see and record differences, not decide for
them.

Two consequences follow from that, and they govern everything else:

- **A human does the judging.** The aligned pair in Difference view is the centre of the
  tool. Any automatic flagging of differences is an optional aid, never an answer, because
  it will never be reliable enough to cite.
- **Nothing may hide a real difference.** Differences in ink and stroke thickness are
  information, so evening them out is acceptable only inside a separate flagging layer and
  never in the Difference view. Cracks and breaks in woodcut lines are the expected form of
  change in woodblocks, so the alignment must not close them.

## 2. Who it is for

The owner uses it on an ordinary Windows PC — deliberately, because the people expected to
use Book Compare are humanities scholars who will not own powerful machines either. Speed
must therefore be **measured on ordinary computers, not assumed**.

Ease of access and use is crucial to Book Compare's success. Most users will not be very
technical, so starting it, saving work and reopening it must work the way it does in any
ordinary program: install it, double-click, and it is ready.

---

## 3. Version 1 — the finish line

Version 1 is the point at which Book Compare is finished enough to be used for real
research, published, and cited by other people. It contains:

1. **The whole-book workspace** — the grid of copies and pages, which largely exists.
2. **Automatic detection of the printed area** of each scan, with manual correction.
3. **Tile-based alignment** — the fine, piecewise registration, usable throughout.
4. **Difference view**, as it already works, **and the movement map** ("how far was every part of this copy moved to fit the reference?") with an automatic "possible shift here" hint and a "rough alignment only" view. Reason: tile alignment bends a copy so much that a line of notation that was only shifted becomes invisible (§4.4, tests of 15 Nov 2026; register V16).
5. **A proper desktop program** — an installer, a project saved in one file, double-click to
   open (§4.8).
6. **The website**, kept up to date automatically, as the place to try Book Compare without
   installing anything and to download the program.

**Not in version 1:** automatic page matching (§5.4). Copies usually lack only a few pages
or none, so matching pages by hand is not much to ask of the user.

Everything else waits. The reason for drawing the line here is that this list is already a
complete, useful tool; without a line, the project has no point at which it can be released,
cited, or handed to anyone else.

## 4. The order of work, and why

### 4.1 Unblock the website — done (14 November 2026)

Live at **https://peerpioneer.github.io/Book-Compare/**. The repository left the fork network
of VGG's Image Compare (permanent; history kept), Pages was switched on, and the site is
renewed automatically after every change, but only once all automatic tests pass.

### 4.2 Small jobs, now

- Remove the "Slide" mode.
- Add the "how to cite" file (`CITATION.cff`, which gives the repository a "Cite this
  repository" button on GitHub), naming VGG's Image Compare as the basis.
- Update the four outdated building blocks of the automatic tests (GitHub's Node.js 20
  warning).

### 4.3 The alignment experiment — the most important open question

*In plain words:* the alignment method was worked out as a trial version (a "prototype")
written in Python, a programming language that runs on Claude's computer in the cloud but
not inside a web browser. The browser only understands another language, JavaScript. The
experiment rewrites the trial version in the browser's language (programmers call this
"porting") and measures whether it is fast enough and still as good.

Why it comes first: everything in version 1 rests on the alignment, and nobody yet knows
how fast it is outside Python.

The prototype has three steps that run one after the other. They are built **in this order**,
and each is checked before the next is started:

1. **Find the printed area** on each scan. This cuts the work roughly in half for the steps
   after it, and is useful on its own (it is in version 1 anyway).
2. **Rough alignment** — put the two pages roughly on top of each other. In the prototype this
   is the slowest step.
3. **Fine (tile) alignment** — correct the remaining small distortions piece by piece.

The rewrite uses the browser version of OpenCV, the image-processing library the Python
prototype borrows about a dozen operations from. That keeps the rewrite close to the tested
prototype and nearly as fast. It costs a download of roughly 10 MB, made once. Before relying
on it: check that the browser version contains every operation the prototype uses.

**The target:** a page pair that has not been aligned yet is ready in **under 10 seconds** on
the owner's ordinary PC.

**Status (14 November 2026):** all three steps are rewritten and checked on Claude's computer
(two processor cores, Node.js; code in `research/js/`, details in its README). Step 1: the
printed-area boxes agree with the prototype to within a pixel on 21 of 24 test scans (at most
14 pixels on the others), about 3 s per scan. Step 2: the same result as the prototype; the slow
refinement runs on a picture a quarter of the size and takes about 3 s instead of 48 s with
practically the same result. Step 3: the same result as the prototype (0.4 % of the ink left
unmatched on the test pair, 22 % after the rough step), about 4–5 s. Together about 7–9 s per
additional copy of a page on Claude's computer, i.e. close to the target before any further
speed-up and before the measurement on the owner's PC.

**Where it is measured:** first on Claude's computer, then in the browser on the owner's
tablet (the worst case: an old machine, with scans on an external drive), then on the owner's
usual PC (the real benchmark, because it stands in for the average user).

**Test pages:** in the owner's folder "Example pages" (since 21 Nov 2026 `D:\Book Compare\Example pages`) — f.158v (19 copies), f.4r
(20 copies), the dedication page, the woodcuts — which Claude can reach from the owner's
tablet.

### 4.4 A check against known differences — alongside the experiment

*In plain words:* the speed test answers "how fast is it?". This answers "is it still right?".

The owner's list of differences (`Differences.odt` in "Example pages", and
`Dissertation_Verlag.pdf`) says, for named pages and copies, exactly what differs and where.
A handful of these become automatic checks: after alignment, the known difference must still
be visible, and the alignment must stay within a few pixels where nothing differs.

**Status (14 November 2026):** the first check exists (`research/js/check_known_differences.js`,
Melopoiae table of contents, copies of both variant groups): 16 of 16 pass. The displaced poem lines
of group B stay visible after alignment, the rest of the page matches. The woodcut fracture lines
and the music table (Folio 19v) are still to do.

**Music tests (15 November 2026)** — scripts `research/js/music_pair.js`, `shift_test.js`, `dump_field.js`
(scans never in the repository). Reference copy CH-E (group A); every number is "share of ink without a
partner within 1 px" after tile alignment.

- *Test A, re-set folios 7r, 7v, 9r, 9v (apparatus pp. 199–201).* Same group: 0.3–2 % (7r: D-ARk, D-FUl, US-CA;
  7v: 1.6–8 %, the high values come from a dark scan edge at the top; 9r/9v: D-Rs, F-Pm 0.4–3 %). Other group: 44–50 % on 7r and 7v
  (D-Rs, F-Pm: the page is "almost completely set differently"). The re-set voices show as red/blue ghosts, nothing was bent into a false
  match, the unchanged voices match, the single lower Sextus system on 7v (it stands lower in group A) shows as two displaced copies.
  On 9r/9v the unchanged top voice matches in all copies and only the re-set voices and the stems pointing the other way differ.
  Two B copies against each other: 1.3–1.7 %.
- *Same-group control, f.8r and 8v (all copies group A):* 0.2–2.4 % everywhere, i.e. no invented differences.
- *f.19v (A1 against A2):* CH-E against F-Pm and D-Rs, 0.6 %.
- *Possible error in the printed lists:* on 9r and 9v D-ARk matches D-FUl and US-CA (0.3–2.2 %) and differs from CH-E, D-Rs
  and F-Pm (14–28 %). The printed lists put D-ARk in group A, those of 10r and 10v put it in B, and the list for 9r has only 19 copies
  (CH-FF missing). **Confirmed by the owner (15 Nov 2026): an error in the critical apparatus.** D-ARk belongs in group B on 9r and 9v;
  the appendix (p. 368) has it correctly. (CH-FF lacks f.8 and f.9, so it is in neither group there.)
  **Rule for the future:** when a grouping looks wrong, (1) check the appendix (pp. 365–386), which groups pages by printing sheet,
  (2) check the suspect copy on the other pages of the same sheet, which normally carry the same grouping (f.9 and f.16 are on one
  sheet, 2nd quaternion, first sheet).
- *Test B, artificial shift (8r, one system moved, CH-E against F-Pm):* a shift of 4–32 px (3000 px working height; the distance between two staff lines is 39 px, so 32 px is 0.8 of a line space) is
  fully absorbed: 0.6–2.4 % unmatched after tile alignment (28–63 % without). 48 px (1.2 line spaces): 7–11 %, 64 px (1.6 line spaces): 72 % (visible). So even a line moved by about one whole line space, which would change the pitch of every note, is nearly invisible. Even with only
  the coarsest tile level (384 px tiles) a shift of 16 px is absorbed. So **the owner's fear is justified**. The movement the alignment applied in the band equals the
  shift that was built in (within 1 px), so the information is not lost, only not shown.
- *Can the shift be detected automatically?* Comparison of the movement in a band of 350 px with the movement in the 150 px above and below: it equals the shift
  (4.3 px for 4, 7.8 for 8, 14.7 for 16, 30 for 32), but on real, correctly matching pairs the same measure reaches 2–10 px (up to 14–19 px on some pages with strong paper warping, e.g. 9v). So: usable for shifts of about 15 px and more
  (0.4 of a line space), unreliable below about 10 px, where it would raise false alarms.
- *Melopoiae pairs 05 and 09:* the clef and flat differences of pair 05 (C against A and B) and the two single notes (6:7 and 7:8) show in the overlay.
  The "notes slightly too low" differences of pair 09 (A-Wn1 against B-Br) are NOT visible (1.7 % unmatched, same as the control B-Br against DK-Kk, 1.5 %) and not in the movement map either (patchy 0–12 px
  everywhere from paper warping): small shifts of notes against their staff are lost in the alignment.

Consequence for the design: the movement map is not a luxury. It is part of version 1, with the display of the rough alignment (unbent) next to it; the
automatic hint must be cautious (only clear, sharp-edged movements of about 15 px or more, shown as "worth a look", never as "no shift"). For small
shifts (a few pixels) the overlay and the map cannot be trusted; a more specific measurement (notes against their own staff) would be needed, which is research beyond version 1.

This was planned for after version 1; it moves here because it is how the experiment is
judged. Speed alone means nothing if the faster version no longer shows the variants. Later,
the same checks protect against something quietly breaking whenever the code changes. The
code is written by an assistant across many sessions and the owner cannot read it, which
makes this the strongest protection available.

### 4.5 The speed test

Already built (Compare tab → Pages view, menu More). It measures, per copy: opening the scan
(reading, decoding, getting at the pixels), finding the alignment, drawing the result; and
extrapolates to a whole book. To be run by the owner on his usual PC.

When reading its numbers:

- It measures the alignment Book Compare has today and, with a tick box that is on by default,
  the new tile method too (in the background, the page does not freeze). So it can be measured
  again at any time and on other people's computers.
- The "opening the scan" figures do **not** change when the alignment method changes. That
  half of the numbers is permanent knowledge. An external drive affects only this column.

**Result on the owner's PC (20 November 2026)** — Edge, Windows, 8 processor threads, 8 GB or more;
f.4r, CH-E as copy 1 against 9 copies from 1.5 to 37 megapixels (D-FUl, D-Sl, D-ARk, GB-Lbl2, F-Pm,
A-Wn, D-Mbs, SK-Mmf split page `00006_R.jpg`, D-Tu `10014.jpg`); scans on his internal D: drive.

- **Tile method: median 6.1 s per additional copy (5.7–7.1 s), 8 of 9 under the 10 s target.** Of that,
  the tile step about 3.1 s whatever the size, the rough step 2.1–3.1 s, opening and ink map 0.3–1 s.
  Copy 1 is prepared once per page: 2.6 s (printed area 2.1 s).
- **The one copy over target, F-Pm (13.0 s), is a re-set page:** on f.4r F-Pm is in group B and CH-E in A1
  (`Dissertation_Verlag.pdf`, p. 197). The rough step needed 9.5 s instead of 2–3 s, most likely because its
  refinement (ECC, up to 300 rounds per stage) does not settle when the pages disagree. The result is right:
  15.9 % unmatched ink after the tiles, against 0.2–2.0 % for the others, i.e. the differences stay visible.
  → engine fix A7 (done 20 Nov, next bullet).
- **A7 done (20 Nov, `research/js/rough_align.js`, worker rebuilt):** the refinement of the rough step now stops a round
  when it improves the match by less than 0.0001 (it was 0.000001). Before, it ran about 60 rounds of 55 ms in each of the
  three whole-page stages when the pages disagree. On Claude's computer (not his PC): F-Pm rough step 11.1 s → 4.4 s,
  D-Rs 7.6 s → 4.4 s, A-Wn 3.5 s → 2.2 s; unmatched ink after the tiles the same or slightly better (F-Pm 16.0 → 14.9 %,
  D-Rs 21.5 → 21.5 %, others unchanged). The stop is a count of rounds, not a clock, so the result is the same on every
  computer. All earlier checks give the same result (`check_known_differences.js`, 8 cases; the values moved by at most
  0.2 percentage points). To be confirmed on his PC in the next speed test (expected: F-Pm about 7–8 s in total).
- **A1–A5 done (20 Nov 2026, `research/js`, worker rebuilt, service worker v22).** Each was tested against every earlier check (11 cases and 95 assertions now, 77 earlier assertions
  unchanged; the values moved by at most 0.2 points) and against its own new check.
  - **A5 memory:** every step that makes Mats now frees them also when it fails (a list of Mats, `scope`, in `printed_area.js`; `test_memory.js`). Six failing
    pages ("box too small") grew the WebAssembly memory by 405 MB before, 0 MB now; normal pages 0 MB as before. **Limit found: OpenCV.js itself loses about
    17 MB inside every FAILED call of its ECC step** (C++ exceptions do not clean up there), which our code cannot free. So V8 must restart a helper that has grown
    too large (for example above 1.5 GB) and not rely on freeing alone.
  - **A4 border-safe box:** second candidate box = same procedure with the outer 5 % of the picture ignored; taken when the standard box touches two or more scan
    edges or holds 8 % less ink than the second one (the standard box cuts through print). Where the standard box is right nothing changes (every other scan measured: boxes
    equal or a few pixels apart; Antiphonarium, Opusculum p.20, Liber f.4r/f.8 stay). Opusculum B-Br: the standard box was a fragment on 30 of 79 pages and the whole scan on
    28; now 13 of 13 test pages get a sensible box (36–66 % of the page), and the seven pages tried against D-Mbs (p.9, 11, 14, 19, 22, 29, 56) give 0.8–1.5 % unmatched ink
    (before: "box too small" or 30–90 %). A lowest-threshold lesson: 25 % more ink was too strict (p.16 lost its heading and first system at 14 %), 8 % works.
    The Munich counterpart of the Antiphonarium page is not staged, so that pair was not rerun; its box is identical with and without the new rule (so 0.6 % stays).
  - **A1 sparse staves:** the box is stretched over staff systems that hang on it. The first version (every row of the page with a long line) reached the dark page edge and
    made Liber f.8 D-ARk against US-CA worse (1.1 % → 9.8 %); the version adopted counts only thin rows (a run thicker than 12 px is a dark band, not a staff line) and follows
    them only while the next one is within 3 % of the height. It leaves the Antiphonarium box as it is (the old `STAFFBOX=1` made it worse, 0.6 → 12.4 %). On Canti C / Odhecaton
    pages it changes little (one of nine pages tried), which is cautious on purpose; **Canti C B4r (half-page box) is solved by A4**, not by this.
  - **A3 near-empty page:** if the ink is below 2 % of the whole picture, in the reference or in the other copy, only the rough alignment is used and the result says
    so (`sparse`, `ink_density`). Real pages: 4–15 % (the emptiest, Canti C p.7, 1 %); a test page with one strip left: 0.5 %. The share is taken over the picture, not the box,
    because the box shrinks around whatever is left. **Odhecaton F8r (Paris 097 against New York 095; two pages off, as noted) is NOT near-empty by ink (it has full staves, 9.6 % of
    the picture) and is not caught:** the box is right now (no more "box too small"), rough alignment leaves 30.7 % unmatched, tiles 5.8 %, movement median 7.7 px, 48 % over 8 px
    (a normal pair: 0.9–2.4 %, 1.6–3.9 px, 1–14 %). The number of matched tiles (98 %) does not tell it apart either. So F8r stays a case for the shifted-page / movement-map
    items (B2, B4), not for A3.
  - **A2 items in the margin:** a step after the tiles finds every ink blob outside the box (not within 60 px of the scan edge, not a speck, never touching the box) in the other copy
    within ±60 px by template matching (correlation at least 0.5) and moves that patch onto its place; an item that is not found stays (a real difference). A wider tile ring alone did not help
    (the signature is too small for the tiles: 98 % unmatched at ring 2, 6, 12 and 25 %). Odhecaton H1r signature (lower right of the page, outside the box), Paris against New York / Washington:
    100 % / 98 % unmatched before, 26 % / 28 % now (the letter differs a little between copies). Seven margin items were looked at on that page, one moved (34, −50 px).
  - **New checks in `check_known_differences.js`:** case 9 (13 assertions: the box of 11 Opusculum B-Br pages, Antiphonarium, Liber f.4r D-FUl), case 10 (near-empty page, 2), case 11 (H1r
    signature, 2). `align_chain.alignPair` now also returns `sparse`, `density`, `margin`; the worker returns `box_which`, `box_why`, `sparse`, `ink_density`.
  - **Found on the way, not fixed:** (1) a mismatched pair (Paris 097 against New York 097, a different page) needed 97 s for the rough step, because ECC runs to its limit when the
    pages share nothing; a cap on rounds when the first stage correlates badly is the next speed item (call it **A8**; matters for V8, where wrong page numbers will happen). (2) `new cv.Mat(h, w, type)`
    is not zeroed in OpenCV.js: a mask must be created with `cv.Mat.zeros`. (3) A view on a Mat's data (`.data`, `.data32F`) taken before another Mat is created can become empty when the WebAssembly memory
    grows; take it after the last allocation. (4) `copyTo` into a region of a Mat wrote nothing in OpenCV.js; plain array copies are used.
- Opening a scan is fast on this PC: under 1.3 s even for the 37-megapixel split SK-Mmf page (the
  unsplit 70-megapixel double page could not be opened in the earlier test on Claude's computer).
- Today's alignment: 2.1–3.5 s per pair, but the page freezes for up to 3 s each time.
- What it means for a whole book, one worker: one copy of the Liber (544 pages) about 55 minutes;
  all 19 against copy 1 about 17 hours. The PC has 8 threads and one copy uses one, so several copies at
  once (V8) could cut this several times; **measured 20 Nov (T2b): about 3.5 times with 4 helpers, 4.2 times with 8** (below).
- **Several at once, measured on the owner's PC (20 Nov 2026, T2b; Edge 157, 8 threads, 10 copies of f.4r, 16 jobs per run, each job =
  prepare the page of one copy + align the same page of another copy onto it, helpers take the next job from a waiting line):**

  | Helpers | all 16 jobs | per pair | faster than 1 | median job | longest delay of the page |
  |---|---|---|---|---|---|
  | 1 | 134.8 s | 8.4 s | 1.0 × | 8.5 s | 18 ms |
  | 2 | 69.5 s | 4.3 s | 1.94 × | 8.7 s | 14 ms |
  | 4 | 38.1 s | 2.4 s | 3.54 × | 9.3 s | 24 ms |
  | 8 | 32.0 s | 2.0 s | 4.21 × | 15.6 s | 15 ms |

  Nothing failed (no memory problem up to 8 helpers with scans up to 37 MP); the page never stood still (longest delay 24 ms); loading
  8 helpers took 0.8 s. 1 → 2 → 4 helpers scales almost perfectly (1.94 ×, 3.54 ×); from 4 to 8 only 19 % more, and each single job
  takes 1.8 times as long (8.5 → 15.6 s): the 8 threads are most likely 4 real cores with 2 threads each, so the last 4 helpers
  mostly wait for each other. **Decision for V8: default number of helpers = half the processor threads (4 here), at least 1, at most
  the number of threads minus 2; an "all threads" choice may be offered for an overnight run (4.2 × instead of 3.5 ×); the rest of the
  PC stays free for other work.** Not measured: scans over 37 MP (the unsplit 70 MP double pages), memory use in the browser, the
  gain when one reference page is reused for several copies (should be better than here, where every job prepares its own reference).
  Rough estimates for the Liber (544 pages): one copy against one other copy (every job prepares its own reference) 76 minutes with
  one helper, about 21 minutes with 4; all 19 copies against copy 1 (the reference page is prepared once and reused for the copies of
  that page, so about 6.1 s per pair): 17 hours with one helper, about 5 hours with 4 (4.2 hours with 8).

### 4.6 How the computing is organised — decided

The prototype needs about 13 seconds per copy and page — a figure that **already includes**
the saving from cutting each scan to its printed area (without it: about 29 seconds). For
the *Liber selectarum cantionum* that means roughly **2 hours per copy**, and about 37 hours
for all 19 copies against one reference. So the work is split up:

- **On demand:** a page pair that has not been aligned yet is aligned the moment the user
  opens it (target: under 10 seconds), and the next pages are prepared in the background
  while the user is still looking at the current one.
- **Background alignment, one copy at a time:** the user may switch it on and choose which
  copy to align. It runs while the user carries on working.
- **A progress bar with the estimated time left** for every longer computation.
- **Results are saved**, so nothing is ever computed twice.

Ideas to make it faster on top of that, each to be tested, none promised:

- *Do the rough alignment on a much smaller version of the page.* It only has to get within
  a few pixels — the fine step corrects the rest at full detail. This is the slowest step, so
  it is probably where the largest saving lies.
- *Use several processor cores at once.* Most PCs have four to eight. Aligning several pages
  at the same time multiplies the background speed accordingly (it does not shorten the wait
  for a single pair).
- *Prepare each scan only once* (printed area, ink preparation) and reuse it for every pair
  it belongs to.
- *Perhaps later, the graphics card.* Powerful but complicated; only if the above is not
  enough.

### 4.7 The reference copy — confirmed by the owner (20 November 2026, D1)

Every copy is aligned to one reference copy; any two copies can then be shown against each
other by going via the reference. The reference is like a central station: every copy has a
line to it, and every trip between two copies passes through it. It need not be the most
important copy in a scholarly sense, only a reliable one.

- **Choosing it.** Book Compare proposes a reference from what it can measure — fewest
  missing pages, highest resolution, least skew, printed area found on most pages — and the
  user confirms or picks another. The owner's own criteria for a good reference copy were:
  complete, high resolution and little skew, freely accessible online, good condition, few
  manual alterations, good print quality.
- **Per page where needed.** Where the reference copy lacks a page, another copy stands in as
  the reference for that page.
- **A better copy added later.** Book Compare never switches the reference by itself. It may
  point out that a newly added copy looks like a better reference, saying what switching would
  cost ("about N hours of computing"). If the user switches, the old results stay in use until
  the new ones are ready.
- **Open:** pairs worked out via the reference may be slightly less exact than a pair aligned
  directly. If the check against known differences (§4.4) shows that this matters, the pair on
  screen can be aligned directly on demand.

### 4.8 The desktop program — Electron (decided 20 November 2026, D3)

Book Compare becomes an ordinary Windows program, built from the same web pages it consists
of now. It brings its own browser engine — the same one Edge uses — so everything that exists
keeps working. VS Code and Obsidian are built the same way.

What the user gets:

- an installer, a Start-menu entry, its own window;
- **a project saved in one file**, with Save and Save As, like LibreOffice. Double-clicking
  the file opens Book Compare with the project loaded. The file remembers where the scans are,
  and Book Compare reads them from there itself — no permission clicks. If a scan folder has
  moved, it asks once and relinks;
- no `.bat` file, no black window, no helper running in the background;
- the same behaviour on every computer, whatever browser the user has, so the question of
  Firefox disappears;
- heavy computing in the background without freezing the window, and access to faster
  image-processing tools than a web page may use.

This does **not** depend on the result of the experiment — it suits every outcome. It comes
second only because the experiment is the smaller job and answers the most important
question first. It replaces the helper and `Start Book Compare.bat`, and the single project
file is built as part of it, while old folder projects keep opening.

All file access in the app already sits in one place (`workspace.js`), behind one interface.
The desktop program plugs in a third way of reading files behind that same interface: it is
not a rewrite.

Costs, honestly: the download is about 80–100 MB. Without a paid code-signing certificate,
Windows shows "unknown publisher" on first install, and the user clicks "More info" →
"Run anyway"; whether to buy a certificate (low hundreds of euros a year) is decided at
release. A Mac version is possible from the same code later, if colleagues ask. The installer
is built automatically on GitHub, so the owner never has to build anything himself.

### 4.9 Finishing the whole-book workspace

What is left of version 1 once alignment and the desktop program are in place. The design is
already decided (see §6).

---

## 5. After version 1

### 5.1 Recording findings, and grouping copies — open design question

*Decided by the owner, 17 Nov 2026:* the grouping tool **suggests nothing**; the user groups the copies himself.
*Changed by the owner, 29 Dec 2026 (trial):* at one place the program suggests groups and points out copies that do not fit; nothing is
saved until the user confirms. It still never sums the groups up for a whole copy (of the book).
*Added by the owner, 29 Dec 2026 (trial):* (a) all copies on top of each other at one place; (b) types that drift, sorted by shift: early, middle, late;
(c) the versions of one PAGE, from its differences, named and numbered as in his dissertation (pp. 190-193). Drift only orders the copies within a
version, and what was changed after printing (by hand, stamped in) is a note on the copies and does not count for the versions.
*Added by the owner, 30 Dec 2026 (trial):* (d) marks for a single copy, set by the user only, never suggested: only in this copy (printed: a version of its
own; or origin not known), altered later (stamped, handwritten, erased). Only the first counts for the versions.
Recorded facts (16 Nov): every page of the Liber was printed twice (two formes); his groups cover both formes of a page together;
copies are grouped only by changes made to the formes, not by registration (misregistration is shown in the movement map, V16,
but creates no groups); groups are most often equal across a whole sheet, second most often across one side of a sheet.

*Ideas for after version 1, to be discussed then (the owner thinks they may be too complex for Book Compare):*
1. Record the structure of the book (gatherings, sheets, sides of sheets, pages).
2. Show that structure in the navigation.
3. A view of the groups across gatherings, sheets, sides of sheets and pages.
4. Only then: point out a grouping that looks suspicious (e.g. one copy in a different group on one page while it agrees
   with the rest of its sheet, as with D-ARk on 9r/9v), so the user can check for a mistake. Never change anything itself.

**The gap this closes.** Book Compare helps the owner *see* a difference and then gives him
nothing to take away. His lists of differences, which are the substance of chapter 4.7 of
his dissertation, are kept by hand, while the tool that found them knows nothing about what
he concluded. Closing that gap turns Book Compare from a viewer into something that produces
research data. The export of findings and the grouping of copies are two halves of one piece
of work and should be built together.

**What grouping means here.** Not the software guessing which copies belong together — that
idea is dropped for good (§7). This is the software *recording* the grouping the scholar
arrives at himself: these copies carry this version of this spot, those copies carry that
one. It is bookkeeping, which is the kind of feature that always works.

**The design is not settled.** The thinking so far, to be discussed before anything is
built:

- *Where the marking happens.* The moment one knows that copy 7 matches copy 1 is the moment
  one is looking at them in Difference view. If recording it means going back to the grid
  afterwards, it will not get done. So the marking probably belongs in the Compare tab, as
  one click or keystroke while the pair is on screen, with the grid showing the result.
- *What a group belongs to: a page, or a spot on a page.* This is the hard part. f.4r has
  many differences, and copies may group one way for a spot in one system and differently
  for a spot further down. One mark per page would force several findings to be flattened
  into one. The proposal is therefore that a grouping belongs to a **variant** — a page plus
  a spot, where "the whole page" is the simple case — and that the grid colours the cells for
  whichever variant is currently selected, with a small selector on rows that have more than
  one.
- *How it looks.* Letters (A, B, C) carry the meaning, because colour blindness is common;
  the six palette colours (`ef476f`, `f78c6b`, `ffd166`, `06d6a0`, `118ab2`, `073b4c`) may
  tint them.
- *Two states besides the groups: "not checked yet" and "can't tell".* Without them one is
  pushed into assigning a group one does not believe — for an incomplete copy such as
  D-Mbs, or a scan too poor to judge. A useful consequence: "which copies still need
  checking on this page" then falls out of the data, which is the "next to check" idea, so
  that need not be built separately.
- *A guardrail from the owner's own reading.* Copies cannot be ordered as whole books: the
  work on Vesalius found hybrid copies, with only 2 of 28 having all the checked woodcuts in
  one state. Groups must therefore stay strictly per page and per spot, and the tool must
  never roll them up into a verdict about a copy. Software quietly encourages that kind of
  summary and it would be wrong for this material.
- *One honest aid, which is not guessing.* Once copy 7 is in the same group as copy 1, the
  copies not yet judged can be shown against the group's representative instead of against
  copy 1 every time. That is workflow, not inference.

**The export.** For a marked spot: a cropped picture of the two copies side by side, plus a
line of text identifying page, copies, group and note. Over a whole project: a table of
page / spot / group / copies — which is the raw material of the difference lists.

### 5.2 Citation: a DOI on release

The "how to cite" file comes now (§4.2). On release, a DOI through Zenodo. In the humanities
a DOI is what makes software citable at all — without one, other scholars have nothing to put
in a footnote.

### 5.3 One other person installing it, once

Book Compare is designed for a humanities user with no technical background, and so far only
its owner has ever installed it. One afternoon with someone else — ideally a colleague
without a coding background — catches what cannot be seen from the inside.

### 5.4 Automatic page matching — optional, and only if cheap

Not in version 1 (§3). A tested prototype exists (`research/page_matching.py`: 193 of 216
page correspondences found across four *Melopoiae* copies without using file names). The
computing itself is cheap, since it compares small thumbnails, but building it into the app
with a good way to check and correct its suggestions is a medium-sized job. If it is built,
the user decides whether to use it.

### 5.5 Splitting double-page scans inside Book Compare

Many libraries scan two pages in one picture. For now the owner splits them with a Photoshop
script of his own, which is a stopgap for his own work and **not part of Book Compare** (it was
removed from the project on 19 Nov 2026; it stays in the git history, commit before 19 Nov). Later Book Compare should do this itself. The grid was already
designed for it: a cell can be a region of a file rather than a whole file.

### 5.6 Further out

- Other visualization modes, where they prove useful. The candidate is a mode with offset
  arrows, and it only makes sense once alignment is settled.
- Quality dots per row, and the rough wrong-page check before full alignment.
- Making the app look more pleasing. Surface only, and last.

### 5.7 Finding the subtle differences — owner's idea, 21 November 2026

**The problem (owner).** The obvious changes (a re-set line, a replaced woodcut) are visible
without Book Compare. Its real value lies in the small ones, and those are still easy to miss:
"Conradus" against "Couradus" changes the meaning, but on the page it is the difference between
a u and an n, a few dozen pixels. In the Difference view it shows as two thin slivers of colour,
and the page is full of similar slivers caused by inking, worn type and paper. The eye slides
over them. The aim: methods that point the user to such spots, and a way to measure how many
of them each method finds.

**Step 1: research what is already known.** The owner suspects that this exact problem has been
studied, and it very likely has. To look into: the optical collators of descriptive bibliography
(Hinman, Lindstrand, McLeod and later ones) and why they rely on flicker and superimposition; digital
collation of early prints; Aruspix (superimposition and recognition of early printed music); OCR of
early printed books followed by a text comparison; and "change detection" in other fields
(astronomy's blink comparator, document forensics). The result is a short written overview with
sources, before anything is built.

**Step 2: test pages with planted changes (owner's idea).** Take the same page in two copies that
are identical in their original state (the owner has scans of the *Ligurinus*, bound with
the *Melopoiae*: much ordinary text). In one of the two, single letters are replaced by similar
ones, the kind of change that is common in the *Melopoiae*. Then measure: how many planted changes
a method finds, and how many false alarms it raises per page.
- The replacement letters are cut from **elsewhere on the same scan** (same type, same ink,
  same paper), never typed in a computer font, so that the test is honest. A turned letter (n
  for u) is a letter of the page turned upside down.
- Two kinds of test pages: many made by a small script of mine (it records what it changed,
  where), and a few made by the owner in Photoshop **without telling me where** (a blind test,
  so that no method gets tuned to answers it already knows).
- The first measurement is the owner looking with today's Difference and Toggle views: that is
  the baseline every new method has to beat.
- The test also checks the alignment: the tile alignment may bend each part of the page by up
  to 1.5 px (§10: known differences get smaller the more it may bend). A planted change must
  survive the alignment.

**Step 3: a catalogue of subtle differences**, to decide which ones the test pages must contain.
Owner's starting list: u/n, l/I, n against a turned u. Further suggestions, to be checked by the owner:
- *Text:* c/e; long s/f (they differ by a crossbar); rn/m; turned letters in general;
  an abbreviation mark (tilde or macron over a vowel) added or missing; i with or without its dot;
  comma against full stop, punctuation added or missing; a ligature against two separate letters; a
  letter from another font of type; spacing and hyphens.
- *Music (owner: hard to think of; suggestions):* a stem added or removed (breve against long, the
  owner's example); stem direction (already in the ground truth: Liber f.19v, stems of 3:12–20); a note
  one step higher or lower (also in the ground truth: f.19v, the semibreve 6:16 on G in A1 and B but on F
  in A2); a dot added or missing (dot of addition, dot of division); a rest that hangs from a line against
  one that stands on it (semibreve against minim rest); mensuration signs (O against C, with or without
  a dot or a stroke); stems on ligatures, which change the note values; flats and other accidentals;
  the position of a custos; fermatas and signa congruentiae.

**Step 4: methods to try against the test pages** (ideas, not decisions):
- *A difference finder:* after alignment, look for small, compact spots of the size of a letter
  where ink is present in one copy and missing in the other; rank them; show them as a list of
  small pictures the user steps through (this is C4, the jump list). The hard part is separating
  real changes from print noise. With many copies there is a strong help: noise is different in
  every copy, while a real variant appears in exactly the same place in a whole group of copies.
- *Letter by letter:* cut out every letter and compare it with its partner in the other copy.
  A u against an n then gets a poor match score, even though few pixels differ.
- *Reading the text:* OCR made for early printed books on both copies, then a text comparison
  ("Conradus | Couradus" becomes a word difference). OCR makes mistakes, but it only has to
  point to the places where the two readings disagree; the user then looks at the picture.
  For music the same idea would use music recognition (Aruspix recognises early printed music).
- *Better looking:* the old collators' principle that the eye catches flicker more reliably
  than a still colour difference: a magnifier with Toggle that follows the list from spot to
  spot.

No method will find everything. The test pages say honestly how much each one finds, and
the help text says it too.

### 5.8 The launch — owner's idea, 21 November 2026

**When:** after version 1, after one outside person has installed it (§5.3) and with a DOI
(§5.2). People should find a download page (a release on GitHub with the installer) and a way
to cite it. Before the launch, decide about signing the installer (V5d): unsigned, Windows
warns "unknown publisher", which puts many people off. Signing costs money (a certificate or a
signing service, yearly or monthly), so this is the owner's decision.

**Where (owner):** academia.edu, LinkedIn, Xing, Facebook, the Berlin Book Studies Network (added 21 Nov). **Suggestions to check before the
launch** (which ones still exist, and whether announcements are welcome there):
- Musicology and music libraries: AMS-L (American Musicological Society), IAML and MLA-L (music
  libraries), the Gesellschaft für Musikforschung, the Medieval and Renaissance Music Conference.
- Book history and rare books: SHARP-L (Society for the History of Authorship, Reading and
  Publishing), ExLibris-L (rare-book librarians), bibliographical societies.
- Digital humanities: the Humanist discussion group, DHd (Digital Humanities im deutschsprachigen
  Raum), H-Net networks.
- Bluesky and Mastodon, where many scholars are now.
- The libraries whose scans appear in the examples (and whose digitised copies the program is for).
- A short article later, e.g. in the Journal of Open Source Software or *Fontes Artis Musicae*.

**The demonstration, without AI (owner: many people dislike AI-made videos).** A real
screen recording of the real program, with the owner's own voice, or with captions he writes:
nobody can mistake that for an AI video.
- Tools: OBS Studio (free) or the screen recording of the Windows Snipping Tool; cutting with a
  simple editor (Shotcut is free; Clipchamp comes with Windows).
- One to two minutes: the question (two copies, where do they differ?), open a project, the page
  grid, COMPARE, a real variant in the Difference view, the same in Toggle (flicker), done. Real
  examples from the owner's research (the Liber f.19v stems, a *Melopoiae* variant).
- Three or four screenshots, and an animated picture made with Book Compare's own GIF export (Toggle).
- Captions in the video: on LinkedIn and Facebook videos often start without sound.
- Say plainly how the video was made.
- **To decide: how to speak about AI in the program itself.** Book Compare's code was written
  with an AI assistant. Some readers will ask. Openness (a line in the README and the
  acknowledgements) is the safe way. What can be said with full confidence: Book Compare's
  *results* involve no AI. The alignment is classical image processing (template matching, ECC,
  tiles): the same pictures always give the same result, and every step can be checked.
- I can help with the storyboard and script, the texts for each platform, the screenshots, and the
  release page.

---

## 6. Decisions already made

**The grid (whole-book workspace).** Columns are copies, rows are positions in the book.
Empty cells for missing pages; a row preview across all copies; insertion and removal of gap
ranges; undo; renamable rows (e.g. "Index", "Mons Parnassus Woodcut"); "Start numbering at
this row", so that rows above become front matter; "Don't compare this row". Rows are
positions, not tied to any copy, because the first copy may be incomplete or begin with
cover and flyleaf scans. Any copy may serve as copy 1 or copy 2.

**The copy-name field is left empty.** No pre-filling, ever.

**No placing files by numbers in their file names.** File names are inconsistent across
copies and scans often begin with a cover or flyleaf.

**Pages are matched by hand in version 1** (§5.4).

**Contrast and black-and-white are gone entirely** — both before alignment and as display
settings. The alignment tests showed no benefit, and the results were considered clear.

**Removing a copy never deletes scans.**

**Annotations live only in the whole-book workspace**, not in the two-image app. The six
annotation and flag colours are the palette listed in §5.1.

**Alignment is computed once per pair and reused** for every display variant.

**One reference copy, not every pair** (§4.7). Comparing every copy with every other would
be an order of magnitude more work, as the speed test shows.

**Speed target:** a page pair not yet aligned is ready in under 10 seconds on an ordinary PC.

**Computing:** on demand for the pair on screen, plus optional background alignment of one
chosen copy at a time, with a progress bar showing the time left, and saved results (§4.6).

**The printed area.** An automatic proposal per scan, drawn as an outline that stays
visible; manual correction by dragging edges and corners on either scan; a "back to
automatic" button; one rectangle used by every alignment mode; remembered per scan with the
pair and reusable in batch work. It is used only for the alignment calculation — the engine
receives the cut-out areas, the result is carried back to the full scans, and the panels
still show whole pages. It must be optional. Rectangles first; tilted or irregular areas
perhaps later. The detector may not depend on a frame, since many woodcuts have none.
Failures caused by stamps or handwritten entries are not worth fixing: a manual box on those
few pages is acceptable. Open: what to fall back to when no area is found — the whole page,
or a manual rectangle.

**Standing rule, never to be broken.** The scan and PDF folders are read-only: never change
anything in `Diss_Pdfs`, `Liber selectarum cantionum. Digitalisate` or
`Melopoiae. Digitalisate. Originale`. Work on copies elsewhere.

**Scan images are never committed to this public repository.**

**For anything about the dissertation, consult only `Dissertation_Verlag.pdf`** — not the
other PDFs. Registration is not discussed in the thesis; the findings on differences are in
chapter 4.7 "Druckreihenfolge", and possibly chapter 6 "Resümee".

**The website publishes only after all automatic tests pass**, not on every push.

---

## 7. Dropped, and why

**Automatic grouping of copies.** Dropped for good. It is the one clever feature that could
absorb months and end in something not trustworthy enough to cite. Replaced by the manual,
recorded grouping in §5.1.

**OCR.** Dropped from the plan. Reading type of around 1500 is a research field of its own,
dedicated tools exist for it, and it is not what Book Compare does.

**Comparing individual types** (after Agata & Agata 2022, on the Gutenberg Bible). Moved out
of the software plan and into research reading. It is a question about method — does
comparing single letters reveal something the eye does not? — and becomes a feature only if
the answer turns out to be yes.

**Thin plate spline.** No further work. It has never produced usable results on this
material. Keep it until the tile method works, because it is the honest comparison point,
then take it out of the interface.

**Slide mode.** A presentation gimmick for this purpose; removed now (§4.2).
**Toggle stays** — the blink between two states is how Aruspix's superimposition worked, and
some differences show up that way which do not in a colour difference.

**Hover and Overlay** are already out of the interface, with the code left dormant.

**PDF import.** Deferred.

**Noise reduction beyond thickness-equalising**, and **comparing by segmented letters or
words** instead of fixed windows. Both too complicated for now; not on the list.

---

## 8. The relationship to VGG's Image Compare

Book Compare began as a fork of [ox-vgg/image-compare](https://github.com/ox-vgg/image-compare),
released under the BSD-2-Clause licence. That licence permits commercial use, modification
and redistribution, and does not require changes to be published. What it requires is that
the copyright notice and the licence text be kept. (Not legal advice; for anything with
money attached, ask a lawyer.)

Measured on 14 November 2026, the application contained roughly 1,300 lines still
substantially VGG's (`action.js`, `viz.js`, `compare.js`, `transform.js`) against roughly
3,250 lines written for Book Compare (`workspace.js`, `panes.js`, `compare-tab.js`,
annotations, the speed test), with the launcher, the tests, the Photoshop tool, the
prototypes and the research code all new.

The VGG code that remains is precisely the code this plan replaces: `viz.js` holds the
alignment that the tile method supersedes, and `action.js` is the two-image result view that
the Compare tab takes over. **The separation from the original therefore happens by itself
as the work proceeds**, and there is no reason to spend time on a rewrite. The question of
decoupling can be revisited when that share is near nothing, at which point it will be a
formality. Leaving the fork network on GitHub (§4.1) was a separate, purely practical matter
and changed nothing about the licence or the credit.

The credit line stays:
*Book Compare is based on Image Compare, developed by VGG, Oxford | Modifications by Torge
Schiefelbein.*

---

## 9. How the work is organised

- The plan is decided with Claude Opus; the code is written by Claude Sonnet, following
  Anthropic's "plan with Opus, execute with Sonnet" advice. **Before any coding starts,
  Claude asks the owner, in one short question, whether he has switched to Sonnet, and waits
  for the answer.**
- Changes are pushed straight to `main`.
- Tests run automatically on GitHub for Windows and Linux; the website publishes only after
  they pass.
- One working session per piece of work, rather than one long session, since a session that
  runs out of room loses its context.

## 10. Test material

All in the owner's folder "Example pages" (moved 21 Nov 2026 to `D:\Book Compare\Example pages`; before that in Dropbox\Melopoiae):

- *Liber selectarum cantionum* f.158v — 19 copies; the first music test page, three versions
  in the superius (system 2, notes 13–14).
- *Liber selectarum cantionum* f.4r — 20 copies, many differences of several kinds.
- The dedication page — 9 copies; group A with the "Helvetio" addition, group B without.
  Aruspix could not superimpose it.
- The coat-of-arms woodcut — 5 copies in black and white (unframed; the D-Mbs copy is
  incomplete), and 8 copies in colour. Outline alignment is enough; colour comparison is not
  wanted.
- *Melopoiae* p. 4 ("Prima facies"), and the *Melopoiae* title page, which is the first
  printed page in every copy.
- `Mein Artikel\List of Differences.odt` (in Dropbox\Melopoiae) — the owner's current list of known differences; this is the reference. The older `Differences.odt` / `Differences.pdf` in Example pages is outdated (it wrongly listed a woodcut line for D-Mu).
- Copies that are difficult to align: F-Pm, A-Wn, D-ARk, D-SHk.

Music pages matter most and should be tested hardest, starting with a page that has few
differences and working towards pages with more and with different kinds of alteration.

**Further prints for testing the alignment (agreed 16 Nov 2026; the owner is looking for digitized copies):**
- *Petrucci, Odhecaton A, Venice 1504* (mensural, several impressions). Only 1504 copies against each other.
  **Ground truth: Boorman, *Ottaviano Petrucci: A Catalogue Raisonné* (Oxford UP 2006), No. 14, pp. 543–548** (owner's copy:
  `Example pages\Secondary Literature with lists of differences between copies`). Item "In-house corrections" lists stop-press
  changes and corrections made after printing, folio (by signature).stave.note, with the copies concerned: F-Pc (Rés.538, now
  BnF), I-TVcap, US-NYp, US-Wc (M1490.P4 Case). Mostly small: folio numbers, a signature, inverted letters, one word; a few
  notes stamped in or erased. **US-NYp: the outer sheet of gathering F (F1, F2, F7, F8) is from the 1503 edition** = a re-set
  sheet, like Test A. Boorman warns his lists are not complete (p. 456). Hewitt (1942) and Pugin (2018) give no list of
  differences between copies of one edition (owner, 17 Nov).
**Odhecaton A (1504) alignment tests — first results (17 Nov 2026).** Copies F-Pn (Paris, small scans, ~1000 px), US-Wc
(Washington, ~1300 px, dark binding border) and US-NYp (New York, large scans). 21 pages from gatherings A, D, F, H, K, L, N,
chosen from Boorman No. 14. Scan page = idx + 3 (Paris, New York) or idx + 7 (Washington), idx = 16·gathering + 2·(leaf−1) (+1 verso).
- Same setting, different scan quality: 1–4 % unmatched ink (e.g. Paris–Washington A1v 1.1 %, K3v 2.1 %). The small Paris scan
  aligns as well as the large ones; even upsampled about 3× nothing bent.
- **The New York scan set is shifted by one leaf (2 scan pages) from gathering F onward** (colophon at idx 204, in Paris at 206;
  one leaf missing or skipped in the scan sequence, between gatherings D and F). Compared with the unshifted pages the result was
  29–43 % unmatched ink; with the shift corrected 0.8–2.9 % (H2r 1.0, H5v 1.8, K3r 2.9, K3v 2.5, L4r 1.3), i.e. as good as Paris–Washington.
  Gatherings D (and earlier) have no shift. The re-set outer sheet of F (F1, F2, F7, F8) stays different: 4–8 % even when shifted.
- A reference scan with a dark border (Washington) breaks printed-area detection: always use a clean-border scan as reference.
- Weak spots: (1) "box too small for this level" error on pages with almost no ink (blank staves, e.g. F8r); (2) the printed-area box
  clips the margin, so page numbers and signatures at the edge are not shown and headlines on the edge are only partly shown
  (H5v headline); (3) a few red/blue specks at 1–3 % are normal scan noise, not differences.
- Not yet done: small Boorman differences (page numbers, signature, single notes) were only partly checked visually; Canti C next.
- *Petrucci, Canti C, Venice 1504* (Boorman No. 12, pp. 525–534): stop-press changes of notes and folio numbers, many
  stamped-in and erased notes; copies A-Wn, F-Pc, I-TVcap. Other Boorman entries with listed stop-press changes: No. 4
  Josquin, Misse (p. 479), No. 7 Motetti B (p. 499), No. 11 La Rue, Misse (p. 518), No. 13 Agricola, Misse (pp. 536, 541).
**Canti C (1504) alignment tests — first results (17 Nov 2026).** Copies A-Wn (Vienna) and F-Pn (Paris), both small scans
(about 1400 × 1050 px, 200–300 KB each). 21 pages chosen from Boorman No. 12 (pp. 525–527). Scan page = idx + 3 (Paris) or idx + 9 (Vienna),
idx = 16·gathering + 2·(leaf−1) (+1 verso), gatherings A B C D E F G H J K L M N O P Q R S T V X. No page shift in either copy.
- All 21 pages align (1–7.5 % unmatched ink; 1–3 % on the cleanest pages). Strip values of 8–18 % always sit where something really differs
  or at the page edge. The Vienna scans show dark binding edges, so Paris was the reference.
- Detected clearly at this resolution: **L1v.iv.9–10** (changed notes, stave 4) and **R8r** final chords (staves 5 and 6; F-Pn differs from A-Wn,
  as Boorman describes).
- **Folio numbers: visible once the margin is shown** (second run, `PAD=0.15`): B4r Paris "21" against Vienna's handwritten "12", T3r "1047"
  against "147", T5r "1049" against "149" — all exactly as Boorman says. In the first run they were cut off by the research overlay's crop
  (not by the app, which shows the whole page).
- **O4v.iv.19–22** (changed notes) is also found, at the stave and note position Boorman gives. D3v.i.1, C4r.iv: still not confirmed.
- **New weak spot found: the printed-area box can cover only part of a page.** On Canti C B4r the box began at about half the page height;
  the two top staves were outside it and stayed unaligned (red/blue doubling). Cause: staves are removed as "lines" and sparse staves
  vanish. Fix tried: stretch the box over every row that is mostly ink across the box width (`extendBoxByStaves` in printed_area.js,
  switched on with `STAFFBOX=1`). B4r then aligns over the full page (4.3 % unmatched, same as before but now for the whole page).
  Three of 21 Canti C pages (B4r, F1r, O4v) and several Odhecaton pages had suspiciously small boxes.
- Marginalia are found as differences, too: a drawn manicule in the Paris margin (Odhecaton H5v) and Vienna's handwritten folio number.
  Useful for readers, but they should be nameable as "later addition", not as a change to the printing forme (see 5.1).

**Consolidated findings and plan from ALL tests (17 Nov 2026; agreed with the owner).**
What the tests showed, across Liber, Melopoiae, printed-area set (116 scans), page matching, Odhecaton A, Canti C:
- Same setting 0.2–4 % unmatched in every print and at every scan size; re-set pages 30–50 %; nothing bent into a false match.
- Small scans (1000–1400 px wide) align as well as 3000 px; single-note changes stay visible on them. Limit: very thin lines
  (woodcut crack through Mercury's chest). **No resolution warning, and the grid does not show resolution (owner, 17 Nov).**
- Shifts up to about one staff space are absorbed (V16); shifts of a few px cannot be detected at all.
- The printed-area box is the weakest step: misses sparse staves (Canti C B4r/F1r/O4v, Odhecaton, US-CA, CH-E f.158v, D-FUl,
  CZ-Jm — probably one cause); dark binding edges/scan borders (US-Wc, A-Wn Canti C, Liber 7v); margins (folio numbers,
  signatures, headlines, marginalia) only carried along, not aligned; near-empty pages fail ("box too small", Odhecaton F8r; D-W title).
- Page order in scan sets cannot be trusted (US-NYp Odhecaton from gathering F; D-ARk versos in the Liber). High mismatch alone
  cannot tell a shifted page from a re-set page; only comparison with neighbouring pages can.
- The unmatched-ink figure is orientation, never a verdict (ranges overlap). Handwritten additions show as differences.
  Printed lists of differences contain errors and gaps. OpenCV.js runs out of memory in long runs.

Plan (IDs used in the register, §11):
- **A — alignment engine** (A1 box extended over sparse staves; A2 align a margin around the box; A3 near-empty page → rough
  alignment only, said so; A4 dark borders must not distort the box; A5 release memory per page in long runs (**A1–A5 done 20 Nov**, next to the A7 bullet in 4.5); **proposed 18 Nov:** A6 ink choice dark / red / both; **A8 proposed 20 Nov:** cap the rough step when the first stage correlates badly (97 s on a mismatched pair); **A7 done 20 Nov:** the rough step stops refining sooner when the two pages disagree — F-Pm f.4r took 9.5 s instead of 2–3 s, §4.5). Each must keep every
  check that passes today. **Done only AFTER the tests D (owner, 17 Nov: the tests may change A).**
- **B — what the user sees, version 1**: B1 box visible and correctable (see V2b); B2 **small shifted-page warning** (owner: version 1):
  when a page matches badly, compare with the copy's neighbouring pages and, if one fits clearly better, suggest moving the column
  with the existing gap tools; B3 reference proposal prefers clean borders and reliably found boxes (V7); B4 movement map (V16);
  B5 help text on what cannot be seen (**built 21 Nov, 0.9.0:** Compare tab, left panel, "What the comparison cannot show": light inks such as red, small shifts, tile settings, near-empty pages, outside the printed area, paper and scanning; a pointer to it in "How this screen works"); B6 tile settings per page (V15). **Built in 0.9.0 (21 Nov):** B1/V2b, B4/V16, B5, B6/V15, B2 in its small form (V18). **Not built:** B3 (the reference proposal uses pages and scan size, not yet border quality). **Proposed 18 Nov (owner to decide, see the lessons in §10):** B8 show-margin control (decided 18 Nov; **dropped 21 Nov by the owner: the whole page is always shown and margin items are aligned, A2**). B7 jump list moved to C4 (after
  version 1); B9 page-offset list dropped (the page grid does it).
- **C — after version 1**: C1 handwritten additions as "later addition" (5.1); C2 book structure (5.1 idea 1); C3 suspicious-grouping hint; C4 jump list of the strongest difference spots (B7; owner 18 Nov, after version 1, mock-up seen).
- **D — tests first (D1–D5 all done 18 Nov 2026, results and lessons in §10)**: D1 remaining Boorman items — partly done 17 Nov, see results (Canti C D3v.i.1, C4r.iv; Odhecaton A1v, A7v, D1r/D7r, D2v, F5v, H2r signature,
  H5v "e", L6r, N4r.iv.33, N8r); D2 artificial shift on a small scan (does the V16 hint hold?); D3 Liber B copies of f.8r/8v;
  D4 chant print (noise floor, artificial changes, red ink; material below); D5 add Odhecaton/Canti C pairs to
  `check_known_differences.js`. Also during D: (a) which tile settings start hiding known differences (sets the safe range for B6);
  (b) whether leaving out a dark border with a four-cornered area fixes the US-Wc/A-Wn reference problem; (c) note every page where
  box and tile settings both fail (decides on matching points, V17).

**D4 material (17 Nov 2026).** A survey of vdm16, ISTC, GW and library catalogues found no chant print with full scans from
more than two or three institutions except the one below; most German chant prints are online only at BSB.
- **D4a — Simon de Quercu, *Opusculum musices*, Nuremberg: Johann Weissenburger, 1513 (vdm 407).** Five copies, owner's folder
  `D:\Opusculum musices. Digitalisate`: B-Br (≈2400 × 3250 px, colour), D-Mbs (≈1750 × 2470, colour), A-Wn (1240 px wide), D-B
  (1000 px wide), US-Wc (greyscale, two-page openings, must be split). All five checked: same imprint ("Dns Joan. Weyssenburger
  Nurenberge impressit"), 1513 colophon page in the four copies whose scans include it. 34 leaves, 68 pages; A-Wn seems 2 pages short, US-Wc seems to end
  before the last leaf (map pages by content). Woodcut chant and mensural examples, black staves; red print on the title page
  only. Known copy marks: hand-coloured title woodcut (D-B), handwritten notes under the colophon (A-Wn), handwritten note on a
  "De Tonis" page (US-Wc), stamps, strong show-through (D-Mbs). Plan: B-Br as reference, all pages of the other four; artificial
  changes on music pages; red title text against the greyscale US-Wc scan.
- **D4b — *Antiphonarium Augustense*, Augsburg: Ratdolt, 1495 (ISTC ia00773000, GW 2062).** Hufnagel notation on **red staves**,
  red rubrics, red/black initial — the red-ink weak spot. Only one page has two copies: printed fol. I ("Antiffanarium per
  circulum anni"), Bodleian Inc. c.G5.1495.1 (single page online, labelled "a3 recto", 2073 × 2857 px, ruler and dark border
  in the scan) and D-Mbs 2 Inc.c.a. 3159 (BSB image 0013, 4340 × 6026 px, fetched from the BSB IIIF server and saved in the
  owner's folder `D:\Antiphonarium Augustense. Ratdolt 1495. Digitalisate\D-Mbs`). Tests: noise floor on red staves; an
  artificial shift of the red staves against the black notes (the ink map in the red channel should not see it — confirm and
  measure); dark border and ruler (A4, four-cornered area).
- **D4c — *Graduale Romanum*, Venice: Emerich for L. A. Giunta, 1499–1500 (GW 10982, ISTC ig00332000).** Square notation on
  red staves. Three digitized copies in the owner's folder `D:\Graduale Romanum. Giunta. Digitalisate`: Venice Marciana
  (≈1085 × 1496 px), Vatican Inc.S.244–245 (≈1650 × 2300), Vatican Stamp.Ross.1857 (vellum, ≈1625 × 2338). Four common
  pages (CCXIXr, CCXIXv, CCXXr, CCXXv) in all three; CLVr, CLVv, CLVIr in both Vatican copies.

**D tests — results so far (17 Nov 2026, Sonnet).**
- **D4c Giunta (15 pairs, Vatican Inc.S.245 as reference).** Pages that are really the same align cleanly: Vatican 1 – Marciana
  CCXIXv 0.8 %, Vatican 1 – Rossiana CCXIXv 1.2 %, the three CLVr/CLVv/CLVIr pairs (Vatican 1 – Vatican 2) 0.4–0.5 % (CLVr 6.1 %:
  the page edge), CCXIXr 9.5–10 % and CCXXr 9–11 % (the hand-painted initial in Marciana and Rossiana against the woodcut
  initial in Vatican 1 shows as a large red/blue area, as it should). **The lower part of CCXXr and CCXXv differs between ALL three copies** (strip values 12–55 %, whole page 9–20 %): on
  CCXXv Rossiana has other text ("Ostendat faciem suam…"), Vatican 1 and Marciana have the same text ("Quam dilecta
  tabernacula…") but set with different line breaks. Corrects an earlier note: Marciana and Vatican 1 do NOT agree here.
  In every copy the text block of this part sits on a visibly lighter rectangle of paper, so these may be printed slips
  pasted over the page (to be checked by the owner on the originals). Red staves are not seen by the ink map and cause no problem when the notes and text align. The
  red watermark/copyright strip of the Vatican images shows as a small difference at the page edge.
- **D4b Antiphonarium fol. I (Bodleian against D-Mbs, both directions).** 0.6 % unmatched ink with the default box (very clean,
  although the Bodleian scan has ruler and dark border and the red staves are invisible to the ink map). **`STAFFBOX=1` made it
  WORSE (12.4 %, red/blue bands at the top and bottom edge): the stretched box reaches into the headline and the margin. So A1
  must not simply switch `extendBoxByStaves` on for every page.** Artificial changes to the red layer of the Munich scan: red
  staves shifted by 14 px: 1.7 % (nothing visible); red staves removed completely: 0.0 %. So **a difference that exists only
  in red ink (staves, rubrics, red initials) cannot be seen at all by the engine** — to be said in the help text (B5).
- **D4a Opusculum musices (five copies).** Page map (B-Br page n = D-Mbs and D-B scan n − 1; A-Wn n − 1 up to Br page 13,
  then n − 3: the A-Wn scans lack two pages after Br page 13; US-Wc: two-page openings with a black background, bitonal).
  **First run with B-Br as reference: 66 of 202 pairs failed ("box too small", 22 of 68 pages, the same pages in all three
  copies) and of the 136 that ran, most showed 30–90 % unmatched ink. Cause: the dark gilt/black border of the Brussels scans
  confuses the printed-area box.** Second run with D-Mbs as reference (15 sampled pages, 45 pairs, none failed): B-Br 0.6–3.2 %
  (median 1.0 %) on all 15 pages; D-B and A-Wn 5–27 % (median 9 %). In D-B and A-Wn staves and notes align, but several captions
  ("Tenor", "Discantus", "Exemplum … notulis") stand slightly apart in the same way in both copies, so they look like a real
  variant group. **Page 30 differs in layout: D-B and A-Wn (and US-Wc) agree with each other (US-Wc left page against D-B 5.1 %)
  and differ from D-Mbs and B-Br (26–28 %).** The black-and-white US-Wc scan with its black background aligns well once the
  reference has a clean border and the opening is split into single pages. Lesson for B3 (reference proposal) and A4: the Brussels
  scans are unusable as reference; a reference should be proposed by border cleanliness and a reliably found box, not by size.
- **D2 artificial shift on small scans (Canti C Q4r, F-Pn against A-Wn, both ≈1050 px high, one system moved).** Control 1.5 %;
  shift of 8 / 16 px sideways: 1.6 / 1.7 % (invisible); 32 px: 4.8 %; 48 px: 4.5 %; 64 px: 25 %. Shift downward 16 / 32 px: 1.8 / 2.6 %.
  The movement the alignment applied in the band equals the built-in shift (7.9, 14.1, 25.7, 38.3 px for 8, 16, 32, 48 sideways;
  14.7, 32.7 for 16, 32 downward), so the movement map (V16) reveals it, as on the large Liber scans. Small scans behave like large ones.
- **D1 Boorman items, finished 18 Nov 2026 (Odhecaton A: Paris as reference against New York "PN" and Washington "PW", full working height of
  3000 px, `PAD=0.1 OVERLAY_SCALE=1`; Canti C: Paris F-Pn against Vienna A-Wn).** *Seen, with the location known:* A1v line 9 first word (Paris "temis"
  against "meas"); D1r and D7r page numbers (Paris and Washington agree, New York differs); **A7v system v, 14th symbol** (the white window of the
  note head is open in New York and Washington and filled in Paris: red inside the head in both pairs; Boorman: Paris in black ink);
  **D2v system iv, 13th–14th symbol** (Paris has a solid stamped head, the other two copies show blue ink smudges around and below the head, i.e. the
  erased and re-written note); **F5v, last symbol of the last system** (both pairs: a red band inside the sign and blue strokes beside it; the reading
  f/g itself cannot be read from the overlay); **N4r system iv around the middle** (both pairs: a stem and a head only in Paris, blue smudges and a
  blue flat-like sign in New York, i.e. the erasure and re-stamped semibreve; the 33rd note was not counted exactly). *Seen only weakly:* H5v
  headline "Alexander" (extra red over the "d" and the final "e" against New York only; a shifted letter looks the same); Canti C D3v.i.1 (the first
  note after the clef: the inner window and the corners of the head show a red and blue fringe in Vienna, not stronger than the fringe on the next
  head). *Closed (owner, 18 Nov):* N8r colophon. The owner read the words ("Ferosemp[ro] niensem", last words of the first colophon row) and says the first "e" is
  inverted in ALL THREE copies, so there is no difference at this spot and the tool was right to show none (at 5x the "e" looked the same in all three; Boorman says it
  is inverted in F-Pc only and corrected by a stop-press change in the others; **the scans we have do not show that**, so Boorman's note is not usable as a
  "must differ" check here; it stays a good negative control: nothing may be reported). The **signature is on H1r, not H2r** (Boorman's "Har" is the OCR of "H1r"):
  H2r carries "H ij" in Paris and New York alike. **H1r done 18 Nov** (owner staged all three: Paris Page_115, New York Page_113, Washington Page_119):
  Boorman's note reads "H1r signature: [nil] H [US-NYp, US-Wc]" (nil in the other copies, i.e. F-Pc), but **all three scans show the same small mark at the lower right
  (a gothic H with a hook; Paris 1373 px wide, so the form is only roughly readable) — no difference in this spot either.** *Owner, 18 Nov: the letter "H" is present on H1r and on H2r of the Paris copy; Boorman's "nil" is an error in his catalogue.* In the overlay (margin shown, PAD=0.35) the mark
  appears as a red/blue pair about 10–15 px apart, because it lies outside the printed-area box and is only carried along by the rough alignment: **a margin
  item that exists in both copies shows up as a false difference when the margin is shown (supports A2, B8).** What the pairs DO show on H1r is a real difference that Boorman describes
  elsewhere ("the sixth stave is increasingly seldom inked as the book progresses ... on the following rectos: G4, H1,2,4,7, ..."): **Paris prints six staves, New York and
  Washington five (three blank staves in Paris, two in the others);** the sixth blank stave is the only large red block in the overlays (strips 11–12 are
  100 % unmatched, whole page 8.2 % Paris–New York, 8.1 % Paris–Washington; the music itself matches). A real, expected difference, found without looking for it.
  *Not to be expected:* Canti C C4r.iv: Boorman lists
  that correction for F-Pc and I-TVcap, not for F-Pn or A-Wn, so the two copies here should agree (they do, 3.0 % whole page). L6r not staged.
  Seen by eye on the way: a hand-drawn mark (looks like a pointing hand) in the left margin of H5v and pen strokes in the left margin of H2r, both
  only in Paris. **How the notes were located:** by counting symbols by eye in the system band; an automatic count failed because the staff lines
  join all symbols into one blob, and automatic lists of the largest differing spots were swamped by the right-edge custos strokes, staff-line fringes
  and the speckle of the device woodcut (see the lessons below).
- **D3 Liber f.8r and f.8v, group B copies (18 Nov 2026; file names from the owner: CZ-Pu NK4134_R / NK4135_L, GB-Lbl1 K9a24_010_R /
  K9a24_011_L; the group A comparison copy is US-CA Harvard_0022 / 0023).** The two group B copies agree: CZ-Pu against GB-Lbl1 0.4 %
  (f.8r) and 1.3 % (f.8v), movement median 1.7–1.9 px, almost nothing bent over 8 px. Group B against group A (US-CA) is clearly different:
  13–17 % (CZ-Pu) and 16–31 % (GB-Lbl1, whose spread scan has a black background), movement median 8–29 px and 49–86 % of the page bent over
  8 px (CA as reference: 19 % and 18 %). Both measures separate "same setting" from "re-set" without a gap. In the overlay of f.8r the notes
  mostly agree but the first stave, the initial V, the custodes and the stems stand apart, and on f.8v the text doubles; the tile alignment
  bends hard to force a fit, so **the movement map (or the share of the page bent over 8 px) is needed as a second signal next to the
  unmatched-ink figure** (supports B4).
  **Control inside group A (18 Nov, after the owner confirmed that Harvard_0022/0023 are f.8r/8v):** D-ARk (Arnstadt 2105, fol 008r/008v, group A)
  against US-CA: 1.1 % and 1.2 % unmatched (same setting), D-ARk against CZ-Pu (group B): 20.4 % and 16.2 %. This also confirms the identification of
  the Harvard files. **But the movement of the matching A–A pair is large** (median 4.2 and 6.1 px, 28 % and 40 % of the page bent over 8 px,
  rough alignment 26–34 % unmatched), because the two copies were photographed differently; the B–B pair had a median of 1.7–1.9 px and
  almost nothing over 8 px, the A–B pairs a median of 13–17 px and 67–75 % over 8 px. So **the unmatched ink separates "same setting" from "re-set" cleanly
  (0.4–1.3 % against 13–31 %); the movement does not on its own, it only agrees when the scans are of similar quality.**
- **D5 done (18 Nov 2026): `research/js/check_known_differences.js` has four new cases** (5 Liber f.8r/8v, 6 Petrucci controls Odhecaton A1v
  and Canti C Q4r, 7 Giunta CCXIXv/CLVv/CCXXv, 8 Opusculum p. 30), switched on by a third argument (the folder that holds the digitised copies;
  the second argument may be `-` to skip the Melopoiae cases). 18 whole-page assertions (the four added on 18 Nov are the group A control pairs on Liber f.8r/8v), all pass on the staged scans; cases 1 and 4
  still pass (16 and 11); all 8 cases together: 77 assertions (73 before the control pairs were added). Single-note and margin differences (Boorman items, folio numbers) are NOT asserted yet: they need regions in pixels.
- **Extra (a), done 18 Nov 2026: what happens when the tile alignment is made stiffer.** `BC_LEVELS=n` uses only the first n of the four
  tile levels (384, 192, 96, 48 px tiles); all 73 known-difference assertions (cases 1–8) were run with n = 1, 2, 3 and 4 (= normal).
  Result: **no known difference disappears at any setting**; what the stiffer settings spoil is the matching side: matching regions stay matched only with all four
  levels: assertions failed 16 of 73 with one level, 7 with two, 2 with three, 0 with four. Examples (unmatched ink in %, levels 1 / 2 / 3 / 4):
  f.19v CH-E against D-FUl (A1 against A2) whole area 8.6 / 2.7 / 0.9 / 0.7, control system 1 20.2 / 4.5 / 0.8 / 0.6; Melopoiae p.8 B-Br against
  DK-Kk "meonii" (should match) 29.8 / 27.9 / 1.5 / 0.7. Known differences get SMALLER the more the alignment may bend: f.19v stems 3:12–20
  (A1 against B) 36 / 24 / 22 / 21, p.8 "amando" (A-Wn1) 37 / 30 / 25 / 21, Opusculum p.30 D-Mbs against D-B 42.5 / 35 / 31 / 27.5, Giunta
  CCXXv (V1 against Rossiana) 15.5 / 14.2 / 12.7 / 11.6. **Reading: the present setting (four levels, finest tiles 48 px, ±1.5 px) is the loosest
  one tested and every known difference still stands clear of its threshold (tightest margin: Giunta CCXXv Rossiana 11.6 % against > 8 %); the
  trend says a looser setting than level 4 (smaller tiles, a larger range) would start absorbing real differences, so B6 (tile settings in the
  app) should offer "stiffer" but not "looser" than the present setting without a warning.** A fifth, finer level was not tried, so the looser side is only
  inferred from the trend.
- **Extra (b), done 18 Nov 2026: a hand-set printed area rescues the dark-border reference.** Research switch in `music_pair.js`:
  `BOX=x0,y0,x1,y1` (rectangle in working pixels) or `BOXAUTO=<fraction>` (stand-in for a hand-drawn area: ignore that fraction of the image on all
  four sides, take the 0.5–99.5 % range of the ink). With `BOXAUTO=0.05` all 22 Opusculum pages on which B-Br as reference had failed
  ("box too small") now align: unmatched ink 1.9–6.6 % (median 3.5 %), page 73 13.3 %; with D-Mbs as reference the same pages give 0.4–4.1 %
  (median 1.1 %). The box found automatically on these pages was a fragment of the page (100–700 px wide on 21 of 22 pages, 1130 px on page 66); the stand-in box
  is about 1900 px wide. The extra ≈ 2.4 points come from edge marks inside the generous box, a tight hand-drawn box should close most of the gap (page 73:
  the box reaches down to y = 2778 while most end between 2430 and 2720; to be looked at). Movement statistics are as good as with D-Mbs as reference
  (over 8 px: median 2 %, pages 32 and 54 16–26 % against 11–17 % with the other reference, probably real re-setting). **Consequence for
  A4/B3: a scan with a dark border can stay reference if the printed area is set by hand (or proposed after ignoring a border strip);
  switching references is not needed.** Not tested: a four-cornered (slanted) area. **Correction the same day: the trimmed box is NOT a general rule.** On the
  Antiphonarium pair (Bodleian against Munich) it gives 24.0 % unmatched, against 0.6 % with the automatic box, because it is far too large (1752 x 2634 px
  instead of the correct 1383 x 1967 px found automatically: edge noise lies inside the percentile range). So neither box is right everywhere: the
  automatic one fails on dirty borders (Opusculum, 22 pages), the trimmed one on this page. What works in every case tested is a box that is set (or
  confirmed) by hand; for the proposal a rule is needed that says which candidate to trust (next research step: candidate boxes and a test "does the box cut
  through print?", i.e. ink just outside its edges, run on all pages of all checks).
- **Extra (c), done 18 Nov 2026: pages where box AND tile settings fail.** With the hand-set area none of the 22 Opusculum pages fails any more
  (see (b)). Canti C B4r (box covered half the page): `BOXAUTO=0.05` aligns the whole page, 2.1 % unmatched (earlier with `STAFFBOX=1` 4.3 %),
  strips 0.9–3.8 %. **Odhecaton F8r (blank staves, almost no ink) still fails in substance:** the box error is gone but rough alignment leaves 30 %
  and the tile alignment moves the copy by a median of 7 px (46 % of the page over 8 px) to find something to hold on to, result 5.7 % unmatched
  that cannot be trusted. Nearly empty pages need a warning ("too little ink to align") or alignment from the neighbouring page. Remaining list:
  Odhecaton F8r (blank staves), Canti C pages with sparse staves not retested after `BOXAUTO` (F1r, O4v).

- **Lessons from tests D1–D5 (18 Nov 2026): what did not work, what it taught, what changes in Book Compare.** Items marked *new* are
  proposals for the owner to decide; the others sharpen items that already exist (A1–A5, B1–B6, V2, V15, V16, V18).
  1. **A dark scan border broke the printed-area box** (Opusculum B-Br: 22 of 68 pages "box too small", the rest poor; also US-Wc, GB-Lbl1 spreads).
     *Learned:* a box that ignores a 5 % border strip and takes the 0.5–99.5 % range of the ink rescues all 22 pages (extra b), but fails on the Antiphonarium
     (24 % against 0.6 %), so it cannot simply replace the automatic box. *Change:* **A4** = two candidate boxes plus a rule which one to trust, and **B1/V2b**
     lets the user set or confirm the box (the reliable fix); **B3** still prefers clean borders when proposing a reference, but a dark-bordered
     scan is no longer unusable as reference.
  2. **Sparse staves cost half a page** (Canti C B4r, Odhecaton) and the cure `STAFFBOX=1` is not safe (Antiphonarium 0.6 % became 12.4 %).
     *Learned:* no single automatic rule fits every print (automatic box, `STAFFBOX`, trimmed box each fail somewhere). *Change:* **A1** is not "switch STAFFBOX
     on"; it is the candidate-box rule of A4 plus the user's correction, **tested on all pages of every check before it is adopted**.
  3. **Near-empty pages produce a number without meaning** (Odhecaton F8r: the copy is moved by a median of 7 px to find something to hold on to,
     5.7 % unmatched). *Change:* **A3** as planned (rough alignment only, say so); the trigger is little ink in the box plus large movement.
  4. **Small shifts are absorbed, and real warping looks like a shift.** 8–16 px invisible, 32–48 px a faint signal, 64 px visible (D2, also on
     small scans); the movement map shows the shift. But two matching copies photographed differently also move a lot (Liber A–A: median 4–6 px,
     28–40 % over 8 px). *Change:* **B2/V18** (shifted-page warning) and **B4/V16** (movement map) use unmatched ink AND movement, and compare a page
     with the other pages of the same pair (relative to the typical value of that copy), never with a fixed limit; the warning says "look here", not "wrong".
  5. **How flexible may the alignment be?** (a) All known differences survive the present setting; fewer levels only spoil the matching side; the
     more the alignment may bend, the smaller the real differences get. *Change:* **B6/V15** presets: "standard" = today; "stiffer" is safe (only more
     false differences); nothing looser than today without a warning that real differences may vanish.
  6. **Differences in red ink are invisible** (Antiphonarium: red staves shifted 14 px 1.7 %, removed 0.0 %), because the ink map uses the red channel.
     *Prototype tested 18 Nov (`INKCH=min`, ink map from the darkest of red, green and blue):* red staves shifted 14 px 5.9 % (default 1.7 %), red staves removed
     21 % (default 0.0 %), the cross-copy control Bodleian against Munich 1.3 % (default 0.6 %): red print is seen and matching copies still match.
     *Owner 18 Nov:* there can be any number of colours, so the choice is not "red" but **"dark ink" / "dark ink and lighter inks"** (A6); for now **B5**, a help text, is enough:
     it says that lighter inks (red, and others) take no part in the alignment and that their differences are not measured; integrating lighter inks comes after version 1.
     *Caution for that later step:* "lighter inks" also catches stains, show-through, paper yellowing and pencil, so the default stays "dark ink" and the other
     mode is a deliberate choice per pair, with a warning that it is more sensitive to such marks.
  7. **A single changed note hides in a whole-page overlay.** Four of seven single Boorman items on the Odhecaton pages were found at full resolution and
     only because I knew the system and the note; automatic lists of the largest spots were swamped by right-edge custos strokes, staff-line fringes
     and device-woodcut speckle. *New proposal (B7, owner 18 Nov: only after version 1, see C4; wants to see an example first, mock-up sent):* after alignment, a list ("jump list") of the strongest difference spots as small pictures that
     open in the zoom view, with those three kinds of noise filtered out; the owner decides what counts. *Acceptance test:* on the seven known
     locations, how many rank in the first 20? (research script, before anything is built.) The app also needs a fast zoom to 1:1. **Mock-up on N4r (Paris against Washington): a plain list of the six strongest spots shows only fringes at clefs and staff lines; the real
     difference (the erased and re-stamped note, 52 % from the left) is not among them. This is why B7 waits for the noise filter and the ranking test.**
  8. **Signatures, folio numbers and headlines sit outside the box** and show only when the margin is shown (Canti C folio numbers "21" against a
     handwritten "12"; the Odhecaton H2r signature was not found even with a wide margin). *Owner 18 Nov: headlines, folio numbers and signatures are printed and must be part of the alignment, not cut off.* **What the code does today:** the whole page
     is moved by the rough alignment (nothing is cut off); only the fine tile step and the unmatched-ink measure are limited to the box plus a 2 % ring.
     So margin items are carried along but not fine-aligned or measured. *Change:* **A2** widened: the fine alignment ring covers every printed item of the page
     (headline, folio number, signature, catchword) while ignoring the scan edge; **B8 (version 1)**: a "show margin" control, default wide enough to show them;
     and margin items are added to the checks (D1r/D7r page numbers, H5v headline, Canti C folio numbers). **H1r signature checked 18 Nov: present in all three scans, so it
     is a "must NOT differ" control, and in the overlay it shows as a red/blue pair 10–15 px apart (outside the box, not fine-aligned): exactly the false difference A2 has to remove.**
  8a. **The printed-area proposal is automatic for every page, the user does not confirm it page by page** (owner 18 Nov: confirming a box for every single page would be
     impractical, and that is not the plan). Design: (1) the app proposes a box for every page by itself, with candidate boxes (A4) and an internal check
     ("does the box cut through print?"), at no cost to the user; (2) the user is only asked on pages the check flags (box very small, box much larger than the
     other pages of the same copy, little ink) and sees the box drawn there; (3) systematic problems are solved once per copy, not per page: one setting such as "ignore a border
     strip of x %" for a dirty scan edge, applied to every page of that copy (the Opusculum case: one setting for 22 pages); (4) the hand-set box (V2b) is the safety
     net on single pages and is saved. *Idea not yet tested:* mask the outer border strip of the ink map (set to paper) before the standard automatic box instead of
     the percentile box; it would keep the box that works on the Antiphonarium and still clean dirty borders. To be run on the 22 Opusculum pages, the Antiphonarium pair and Canti C B4r.
  9. **Page numbers do not line up between copies** (New York is two pages off from gathering F on, Brussels is one off, Vienna three off after
     Brussels 13); I had to build the page map by hand for every print. *Owner 18 Nov: not needed, the page grid already lets the user match pages across copies (B9 dropped).*
  10. **Catalogues name copies by siglum, and a correction may belong to other copies than the two on screen** (Canti C C4r.iv: F-Pc and I-TVcap,
      not our F-Pn and A-Wn). Catalogues and the dissertation also contain errors and gaps (D-ARk f.9). *Change:* every known difference in the
      checks carries the copies it applies to; "expected" only when both copies are named. `check_known_differences.js` (now 77 assertions on six
      prints, plus the Melopoiae) must pass after every engine change, and the single-note locations should be added once the app has stable coordinates.
  11. **Scan material:** black-and-white or spread scans align well once split and with a clean border; the Photoshop split script (v1.5, works) stays
      part of the workflow. Time: 25–50 s per pair on Claude's two-core machine; the speed test on the owner's PC on 19 Nov decides whether the
      10-second target holds, and **A5** (release memory) matters because every test ran in a separate process.

- **Status of D1–D5 (18 Nov 2026): all done.** The H1r signature and the N8r colophon are closed (no difference in these scans; see D1). Open only: L6r (not staged); the extra tests: border strip masked before the standard box (see lesson 8a), red-ink mode as research, jump-list ranking (after version 1).

- *Marenzio, madrigal books, Venice 1580s–90s* (mensural, single impression: a useful contrast). Pugin (Troja 17, 2018)
  reports stop-press corrections found with Aruspix but lists none; a list may exist only in the edition's apparatus
  (marenzio.org, not yet checked).
- *A chant print, two or more copies*, even without a list of differences: pairs of identical copies show the noise
  floor (paper warping, inking, show-through); artificial changes (as in Test B: move a note, delete a note) give a
  ground truth for any print. **Weak spot to test:** chant prints often have red staves or rubrics; the ink map uses the
  red channel, in which red ink nearly disappears. (Antiphonale Pataviense: only two copies known, BSB and ÖNB; no
  copy comparison by David Merlin found.)

---

## 11. Register of open items and decisions

Added 15 November 2026, because the plan lived partly in prose and in conversation, and items
(the desktop program, the reference copy) were dropped from to-do lists. **Rule from now on:**
every item below has an ID; the status line of this register is updated whenever something is
done, decided or added, and any "what can we do next" list is taken from this register, never
from memory. Status: **done** / **next** / **waiting** (needs something first) / **open**
(design question) / **later** (after version 1).

### 11.1 Version 1 — building

| ID | Item | Status | Depends on / note |
|----|------|--------|-------------------|
| V1 | Whole-book workspace (grid of copies × pages, importing, copy names stay empty) | mostly done | §4.9 lists what is left |
| V2 | Printed-area detection, automatic + manual correction | detection done; **V2a done 20 Nov: the Compare tab uses it (through the tile alignment, V3)**. **V2b built 21 Nov (0.9.0):** Compare tab → "Printed area": the area is drawn on all three pictures (dashed = automatic box, solid = set by hand, outside darkened); the four corners are dragged on the superimposed picture; on letting go the pair is aligned again at once; "Back to automatic"; the shape is saved per scan of copy 1 (project: `boxes`, key "copy id|file") and is part of a stored result's validity (V10). Engine: `pipeline.applyQuad` removes the ink outside the shape from the reference and from the other copy after the rough step; the box becomes the rectangle around the shape (`research/js/test_quad.js`: shape filled exactly; with a dark stripe added to one copy the alignment is not worse). The annotation tools are hidden while the area is shown (they covered a corner). **Owner, 17 Nov: the box is shown on both scans and has four FREE corners** (not only a rectangle): the automatic proposal is a rectangle, each corner can be dragged on its own, everything outside the shape is ignored by the alignment (main use: leave out a slanted dark binding edge or a sliver of the next page); the pair is aligned again at once; "back to automatic"; saved per scan. Engine fixes A1–A5 (§10) after the tests D | V2a make Compare tab use it; V2b correction by hand |
| V3 | Tile-based alignment in the Compare tab | **done 20 Nov 2026 (with V2a):** default in the Compare tab ("Tiles (recommended)"); background helper returns copy 2 bent onto copy 1 in colour at full size (movement map `composeMap`, job `alignColor`, check `research/js/test_map.js`); older types stay in the menu | needs V2a; Thursday speed test decides nothing about *whether*, only about expectations |
| V4 | Difference view | done | — |
| V5 | **Desktop program** (§4.8): installer, project in one file, double-click opens, own browser engine, replaces helper/.bat, built on GitHub | **stage 1 done 21 Nov (version 0.7.0):** Electron window (`desktop/main.js`), the helper's scan reading rewritten in Node inside the program (`desktop/server.js`, same /api; the whole `test_helper.py` passes against it), ordinary Windows folder/Open windows, installer for the user only (no administrator), Start menu + Desktop, built and tested on GitHub (`.github/workflows/desktop.yml`: silent install, test mode, uninstall). **21 Nov (0.8.0):** website link "Desktop program for Windows" (start screen + More menu, hidden in the program), new-version notice in the program (GitHub Releases, once a day), installer asks install folder + Start menu/Desktop (owner), Releases page filled by CI. **Owner 21 Nov: the helper + browser way is obsolete; removed the same day** (launcher/, the .bat files, tests/windows/windows-checks.ps1; with it the unused leftovers .gitlab-ci.yml, website/ (VGG's old homepage) and app/compare.js). The program's own scan reader is tested by `tests/workspace/test_desktop_server.py` (Linux and Windows). **New versions are delivered to `D:\Book Compare\Book-Compare-NNN`** (owner, 21 Nov). **21 Nov (0.9.0): the project is one file** `<name>.bookcompare` (Windows Save / Open windows; the installer registers the file type, a double-click opens it, also when the program is already open), results in `<name>.bookcompare results` next to it; project folders of older versions open (book-compare-project.json is only read) and "Save project as …" makes the new file, the old folder stays as it is; the program writes only the project file and its results folder, never in a folder that holds pictures. **Open:** code-signing (V5d); alignment helpers as Node programs instead of Web Workers only if memory or speed demand it (V8 runs in Web Workers inside the program) | V5a framework: **Electron (D3, decided 20 Nov)**; V5b file access behind `workspace.js`; V5c installer built by GitHub Actions; V5d code-signing certificate decision at release |
| V6 | Website, kept current automatically | done (live) | — |
| V7 | **Reference copy** (§4.7): proposal from measurable criteria, user confirms, stand-in per page, never switches by itself, old results kept until new ones are ready | **built 21 Nov (0.9.0):** Pages view → More → Reference copy …: proposal = the copy with the most pages, with equally many the one with the bigger scans (size of the first scan file; a cheap stand-in for resolution), the user confirms; ★ in the column heading; saved in the project (`ref`), undoable; removing that copy removes the choice. Stand-in per page: where the reference has no page, the first copy from the left that has one. Not yet: V7d "better copy found" hint; the proposal does not yet use clean borders / reliably found boxes (B3) | V7a scoring of copies; V7b UI to confirm/choose; V7c per-page stand-in; V7d "better copy found" hint with cost |
| V8 | **Background alignment** of one chosen copy at a time + computing on demand for the pair on screen | **built 21 Nov (0.9.0, desktop program only):** More → Align copies in the background … (`app/js/background-align.js`): the chosen copies (all but the reference ticked), helpers = half the threads or all; a work queue page by page, each helper keeps its last reference page; a helper is replaced after a failure or 40 pages (A5); pages already stored and still valid are skipped, so a stopped run goes on where it stopped; a page with more than 30 % unmatched ink pauses the run (Go to the page / Continue / Continue without asking again for this copy / Stop; decision D4-5). Compare tab: a pair with the reference is shown from the stored movement (about 1 s), any other pair is aligned directly and the next page in the direction of travel is prepared by a second helper (in memory, D2). Tested by `tests/workspace/test_background.py` | needs V3; **measured 20 Nov (T2b, §4.5): a work queue with several helper workers works; 4 helpers 3.5 × faster, 8 helpers only 4.2 ×.** Design: when one pair is finished the next pair starts, so no worker waits; default helpers = half the processor threads, an "all threads" choice for overnight runs; each helper keeps its last reference page so jobs are ordered page by page; limits still to watch: memory with very large scans, the screen needs some capacity |
| V9 | **Progress bar with time estimate** for V8 | **built 21 Nov:** a strip in the Pages view: pages done of all, bar, time left (average of the last pages ÷ helpers), Pause/Continue, Stop, at the end a summary with the pages that failed | needs V8 |
| V10 | Storage of aligned results (what is kept, where, invalidation when the reference changes) | **decided 21 Nov (owner): only the movement is stored**, in a folder next to the project file. **Built 21 Nov (0.9.0):** `research/js/stored_movement.js` (rough step W + the fine map at every 4th working pixel in 1/16 px, rows as differences, gzip; **150–250 KB a page**; rebuilt scans differ from the direct result by 0.2–0.4 grey levels on average, checked by `research/js/test_stored.js` and in the browser by `test_align_worker.py`; every 8th pixel would halve the size but was visibly less exact on the music pages); worker jobs `alignStore` / `warpStored` (0.3 s instead of 14 s for the sample page); `app/js/results-store.js`: folder `<name>.bookcompare results`, one file per pair of scans (`m-<code>.bin`, named after reference copy + file and other copy + file, so editing the grid does not mix them up) and `index.json`; a stored result is used only while the two scan files (size + date), the tile setting and the engine version (`ENGINE`) are unchanged, otherwise aligned again and replaced. Only pairs whose copy 1 is the reference (or its stand-in) are stored. The website stores nothing. **Open:** the corrected printed area (V2b) must join the validity once it exists; clearing old result files (V14) | V7, V8 |
| V11 | Speed target: not-yet-aligned page pair ready in < 10 s on an ordinary PC | **measured 20 Nov on his PC: median 6.1 s, 8 of 9 copies under 10 s**; F-Pm 13 s on a re-set page (rough step) → A7 (§4.5) | — |
| V12 | Known-differences checks (§4.4), all pass (15 Nov): Melopoiae TOC (16); woodcut p.19 B-Br vs D-Mu (7 assertable lines of 8); p.8, five copies against B-Br (25); Liber f.19v, CH-E vs D-FUl and US-CA, whole page and the single notes of the apparatus (11). **Source for the Liber:** the critical apparatus in `Dissertation_Verlag.pdf`, 4.6, pp. 195–224 (PDF page = printed page), with Table 1 of the 20 extant copies on p. 15; for the Melopoiae: `Mein Artikel\\List of Differences.odt`. Music tests added 15 Nov (re-set folios 7r/7v/9r/9v, f.8r/8v control, f.19v A1 against A2, Melopoiae pairs 05 and 09, artificial shifts; see §4.4). **Still open:** the B copies of f.8r/8v (CZ-Pu, GB-Lbl1 and others, once split), other Liber folios with single notes, other Melopoiae pairs | partly done | T3, T4 |
| V13 | Tests: workspace tests on Windows CI; desktop-program smoke test | partly done | — |
| V15 | **Built 21 Nov, in 0.9.0** (Compare tab: Stiffer / Standard / More flexible = 8 main tiles with 2 / 3 / 4 sub-tiles; Advanced: main tiles 4-16, sub-tiles 1-4; per copy and page, saved in the project as "tiles"). **Tile settings for a page that aligns badly** (owner's Aruspix idea). **Decided 17 Nov:** plain presets shown by default (stiffer / standard / more flexible); a button opens an advanced panel with the two numbers — *main tiles* (how many large tiles cover the page height, today about 8) and *sub-tiles* (how many times each is split again, today 3); the pair is aligned again at once, with overlay, movement map and unmatched figure; a note that more flexible settings can hide real differences; "standard" button; **applies only to this copy on this page** and is saved in the project. Safe range of the numbers comes from tests D(a) | **decided, version 1** | needs V3 |
| V17 | **Matching points by hand** (click three or four matching points on both pages as a starting point for the alignment) | **only if** tests D show pages where box correction and tile settings both fail (owner, 17 Nov) | after D |
| V18 | **Shifted-page warning, small version** (B2 in §10) | **owner 21 Nov: no check of neighbouring pages** (usually at least two pages are missing). Only a warning when more than about 30 % of the ink is unmatched: the grid may have mismatched pages; offer to stop. **Built 21 Nov** in the Compare tab ("Go to the pages" / "Continue"); in the background alignment the same warning pauses and offers to stop | needs V3 |
| V16 | **Built 21 Nov (owner chose colours, not arrows):** movement map as colours over the overlay (switch "Movement map"), "Without fine alignment" shows the rough step alone, and the hint for sharp-edged shifts of about 15 px or more (`research/js/movement.js`, check `research/js/test_movement.js`). **Shifts are absorbed by the tile alignment — now measured (15 Nov, §4.4 music tests).** One whole line moved by 4–32 px is pulled back and invisible (0.6–2.4 % unmatched); only 64 px shows. Melopoiae p. 9: half-staff-space differences are not visible. The movement applied equals the shift, so it can be shown. **Decision: part of version 1** — (1) movement map next to the overlay, (2) the rough, unbent alignment as a second view, (3) a cautious automatic hint for sharp-edged movements of about 15 px or more (false alarms below about 10 px). Small shifts remain undetectable; say so in the help text | **firm, version 1** | needs V3 |
| V14 | Release housekeeping: README (ORCID, year, version), CITATION.cff, CHANGELOG, licences list (OpenCV.js Apache-2.0 is in) | per release | — |

### 11.1a Small changes for the next release (owner, 18 Nov 2026; **built 19 Nov 2026, version "Book-Compare-002"**)

| ID | Change | Note |
|----|--------|------|
| S1 | **done 19 Nov:** Grid view, "add new copy" name box: change the example text from "Austria, Austrian National Library" to "e. g. Austria, Austrian National Library" | wording only |
| S2 | **done 19 Nov:** Grid view, moving a file: instead of swapping with an existing file, the moved file is **inserted between two adjacent files** (the files after it shift by one place) | owner confirmed the meaning. As built: dropping on the **upper half** of a file puts the moved file in front of it, on the **lower half** behind it (a teal line shows the place); the files in between move by one place, the rest of the column stays. Dropping next to its own place changes nothing. Dropping on an empty cell ("no page") moves the file into that cell and leaves an empty cell behind (rows are page positions, so a gap is kept on purpose). One undo step. |
| S3 | **done 19 Nov:** Adding files: besides adding a whole folder, **select individual files** (e.g. one picture); the default stays "add a whole folder" | |
| S4 | **done 19 Nov:** "Start Book Compare.bat" should open **Microsoft Edge** instead of the default browser (Firefox on the owner's PC), because the app works best in Edge | `launcher/serve.ps1` (line 56, `Start-Process $url`) and `launcher/tray.ps1` (lines 53–54): try Edge first, fall back to the default browser if Edge is not found; the new desktop program (V5) brings its own browser engine and makes this obsolete |
| S5 | **done 19 Nov:** **Remove the Photoshop split script** from Book Compare (owner: it was only for his own work): `tools/photoshop/`, `tests/photoshop/`, the CI step that tests it, the README paragraph; plan notes P5/T1 updated | it stays in the project history and can be handed out as a single file at any time |
| S6 | **done 19 Nov:** **Fix:** the book map strip (the thin line above the page bar) lies on top of the opened view menu and cuts through it (owner's screenshot, 18 Nov) | layering: menus must always be above the map |
| S7 | **done 19 Nov:** **Arrow keys:** no longer change page or copy; they move the picture inside the superimposed panel again, as before the Compare tab; the key hints in the left panel change accordingly | **owner 19 Nov:** Page Up / Page Down turn the page; no keys for switching copies (the ▲ ▼ buttons stay); F for flag stays |
| S8 | **done 19 Nov:** **Difference view legend:** "Orange = A-Wn1 / Blue = A-Z" with the copy names from the grid instead of "image 1 / image 2" | if a copy has no name: "Copy 1" / "Copy 2" |
| S9 | **done 19 Nov (sketch 1 chosen):** **One bar at the bottom:** the light teal page bar is merged into the dark teal bar; the design is being discussed (18 Nov, on Opus); build on Sonnet once decided | **owner 19 Nov:** option B preferred (one dark teal bar: page turning and flag on the left, the six views as a row of buttons in the middle, Linked and More as icons on the right; when the window is too narrow for the buttons, e.g. half the screen, they fold into one menu automatically); the **Back** button is removed (the PAGES tab does the same); short messages move to a note at the bottom of the picture; Toggle speed appears only in Toggle view. **Decided 19 Nov (owner chose "sketch 1"):** the middle of the bar shows only the **current view name in a framed pill with six dots** (the current view is the bigger white dot); when the pointer rests on it for about 0.18 s the six names unfold (they close about 0.35 s after the pointer leaves); a click or tap opens them too (touch screens have no hovering); a click on a name switches; keys 1–6 choose the views (Difference, Toggle, Top and bottom, Left and right, copy 1, copy 2); if the window is too narrow the names stand one under the other above the pill. As built; the page-turning part, flag, Linked and More are in the same bar; Back is gone; short messages are a note at the bottom of the pictures. |

### 11.1b Small changes for the release after 002 (owner, 19 Nov 2026)

| ID | Change | Note |
|----|--------|------|
| S10 | **done 20 Nov:** **Add single pictures with the ordinary Windows "Open" window**: a button "Add single pictures…" opens the same file window as in any Windows program; one or several pictures are chosen there (Ctrl- or Shift-click) and go into the copy. The tick boxes in "Add a folder" (S3) stay | **decided 19 Nov (owner)**, to be built in the next coding round (on Sonnet). With the helper the window is opened by the helper, like its folder window today (`launcher/pickfolder.ps1`); the desktop program (V5) has such a window built in, so the button carries over. On the website without the helper the tick boxes remain the way, because a browser can reopen pictures later only from a folder it was given. **As built 20 Nov:** button "Add single pictures …" next to "Choose another folder …" in *Add a copy* and *Add files* (only with the helper); the helper's window (`pickfolder.ps1`, `BC_PICK_MODE=files`) returns the folder and the names; the folder is registered like a scan folder and the chosen pictures arrive ticked; the window opens in the folder of the last single pictures. Tested: helper API and the page (`test_helper.py`), the real Windows window on CI (`windows-checks.ps1`: cancel, and two names typed into the file-name box) |

### 11.1c The review of 22 November 2026 (items 1-38 of the review, N1-N7 the owner's new requests)

Built 22-23 Nov 2026 as **version 0.10.0** (details in CHANGELOG.txt).

| ID | Item | Status |
|----|------|--------|
| R2, R12-R16 | One top bar in both views (name, project name, save state, tabs Pages / Compare, "?", one menu "⋮" with Project / Grid / Export / Help); no ☰ (fold handle on the panel edge); no bottom bar in the Pages view; start screen Continue / Open project … / New project, single pictures and samples as small links; old tour removed | **done 0.10.0** |
| R4, R5 | Keys in the help of the Compare tab; one-line notices with "Show" | **done 0.10.0** |
| R7, R9 | Copy 1 and copy 2 folded away by default; "Difference" renamed "Superimposed" | **done 0.10.0** |
| R11 | Colour choice next to the legend; orange / dark blue removed; teal / pink added | **done 0.10.0**; the default pair: **waiting for the owner** (red stays; red / blue proposed) |
| R17, R18, R20, R21, R22 | Compact Pages toolbar + menu of the cell (right mouse button); "Insert gap above …" asks how many; double-click = compare with the reference; stored-status dots, aligned count, unfinished run offered again; shorter heading | **done 0.10.0** |
| R23-R33, R35, R37, R38 | Background dialog layout fixed; shorter dialogs; one wording; messages above dialogs; save on close; stored alignments dialog (size, clean-up); content fingerprint; relative folder addresses; memory cap for helpers; index written on close; helper preloaded; one-click update (electron-updater); contrast and text size; long-run test | **done 0.10.0** |
| R34 | Code signing | **decided: no certificate** (the warning stays) |
| R36 | Stored results on the website (browser storage) | **waiting for the owner** |
| R1 | Left panel of the Compare tab (tile settings explained, mock-ups A / B / C) | **waiting for the owner** (A recommended); the arrows of the movement map are done |
| R3, R6, R8, R10, R19 | Mock-up / explanation sent: R6 annotation symbols, R8 where the annotation tools fold away, R10 "clean paper" switch, R19 small pictures in the grid (switchable) | **waiting for the owner** |
| N1 | Copy 2 view: Aligned / Original scan; copy names in the labels | **done 0.10.0** |
| N2 | Project name in the Pages view (example: De humani corporis fabrica · Oporinus, Basel 1543) | **done 0.10.0** |
| N3 | New example pages from 15th/16th-century books with free licences | **researched 22 Nov** (BSB own scans PDM; pairs: Liber selectarum D-Mbs/D-Sl, Schedel 1493 BSB/Frankfurt, Ptolemy 1482 BSB/Zürich text and map; no title-page pair yet) – **waiting for the owner** (which pairs, which folio) |
| N4 | New name, tagline, logo, file ending | **waiting for the owner** (nothing renamed until decided) |
| N5, N6 | Gap goes above (said and asked); first column resizable | **done 0.10.0** |
| N7 | Leftovers removed (prototypes/, dev-readme, .prettierignore, tour animations, two logos, experiment scripts, the Python prototype) | **done 0.10.0** |

### 11.1d The owner's decisions of 23 November 2026 (open items of 11.1c)

Built 23 Nov 2026 as **version 0.11.0** (details in CHANGELOG.txt).

| ID | Item | Status |
|----|------|--------|
| R1 | Left panel: option C (copies right under each other, no Swap; one folded section "Alignment of this page"; page list fills the rest); "Without fine alignment" and the alignment-type menu removed; B5 note moved into the help | **done 0.11.0** |
| R6a | ‹ › beside copy 2 and the keys , . (previous / next copy as copy 2) | **done 0.11.0** |
| R8 | Annotation tools folded behind a pen button in the zoom column, above ▲ (not at the top) | **done 0.11.0** |
| R10 | "Clean paper" switch | **dropped (owner)** |
| R11 | Colour pairs Blue / red (default, blue = copy 1), Teal / pink, Green / red, Blue / orange | **done 0.11.0** |
| R19 | Pictures in the grid: switch, off at first, kept per project | **done 0.11.0** |
| R36 | No background alignment on the website: the two items shown greyed, "only in the desktop program" | **done 0.11.0**; storing everything (also the alignments) in the one project file: explained to the owner 23 Nov (rewrite on every save, crash risk, cloud folders upload the whole file; possible with an append-only part and smaller tile shifts) – **waiting for the owner** |
| N3 | Examples project instead of the two-picture screens (welcome page + Image Compare's book, music and puzzle pairs; photos left out) | **done 0.11.0**; better example pages: **the owner looks for them** |
| N8 | Whole page tinted in one copy's colour | **done 0.11.0** (paper measured on the page and part by part; "Paper …" per copy) |
| N9 | Printed area: one outline, found on copy 1, cuts both copies (answered; no change) | answered |
| N10 | Melopoiae p. 6 (A-Wn1 / D-W, a photo taken at a slant): perspective correction in the first step (B1) | **done 0.11.0**; the staff lines still lie apart in places (separate impression of the staves, or page curl) |
| N11 | Continue opens the Compare tab at the last pair and page; auto-save made visible (chip with time, tooltip, toast, help, Ctrl+S); "directly in the folder" ticked in Add copy | **done 0.11.0** |

### 11.1e The owner's requests of 25 November 2026

Built 25 Nov 2026 as **version 0.12.0** (details in CHANGELOG.txt).

| ID | Item | Status |
|----|------|--------|
| U1 | Update notice not seen (0.10.0): looked up at every start, card on every screen; ⋮ → Check for updates; About shows the state and can update | **done 0.12.0** |
| U2 | What the release files .blockmap and latest.yml are for (answered; a line in the release notes) | answered |
| R36b | Everything in ONE project file (stored alignments inside; log with CRC, tidy-up; old results folders brought in; the website stores too) | **done 0.12.0** |
| N12 | View bubble grows smoothly to the right, no darker bar | **done 0.12.0** |
| N13 | Notes that unfold can be folded again | **done 0.12.0** |
| N14 | Aligned / Original scan switch of the Copy 2 view in the teal bar | **done 0.12.0** |
| N15 | Menu section headings more pronounced | **done 0.12.0** |
| N16 | Orange dot on the pen button removed | **done 0.12.0** |
| N17 | Grid marks: copy 1 green, copy 2 red? Since 0.11.0 they follow the Superimposed colours (blue / red by default) | **settled (owner agreed 25 Nov)** |
| D1 | Redesign of the bottom bar: seven ideas (A-G), link button (four places), colours/Paper into the bar | **owner chose F with changes, see 11.1f** |
| D2 | Examples: card covers the picture; show more of what Book Compare can do (views, grid, tile alignment) | **done 0.13.0, see 11.1f** |

### 11.1f The owner's notes of 25 November 2026 (on 0.12.0)

Built 25 Nov 2026 as **version 0.13.0** (details in CHANGELOG.txt); D1b and S1 as **version 0.14.0**.

| ID | Item | Status |
|----|------|--------|
| W1 | Website: the browser asks for every folder at every visit. Opening the project file cannot give access to the folders (a browser grants access per folder, and only the user can). Ways out: Chrome / Edge "Allow on every visit", installing the website as an app, or keeping the copies under one parent folder (one question). Tip in the banner (0.12.0) | **answered** |
| U3 | No .blockmap / latest.yml on the Releases page (0.13.0): 0.12.0 could not update by itself ("Cannot find latest.yml"). Owner 25 Nov: keep both in every release. latest.yml added to the 0.13.0 release afterwards; from 0.14.0 on all three files again (the branch "update" stays for copies of 0.13.0) | **reverted** |
| N17 | Colours of the Pages view = Superimposed colours (blue / red by default) | **already so since 0.11.0** |
| N18 | The "no partner" warning of the background alignment also in the Compare tab | **done 0.13.0** (since 0.12.0 in the code; tested now) |
| N19 | After the examples, the next project showed the last example page while its own pages loaded: nothing is shown until the new pair is aligned | **done 0.13.0** |
| W2 | "Windows protected your PC" without paying for a certificate: SignPath Foundation (free signing for open-source projects; the owner applies), or the Microsoft Store (free for individual developers; Store signs the app). Updates from inside the program never show the warning, only the first installation | **options given to the owner** |
| D2 | Examples: welcome page kept; then Toggle, the movement map, side by side zoomed in, a bent page (whole-page step vs tiles), the whole book in the Pages view (three copies, a flag, an annotation); the note stands in the left panel with a "Try it" button | **done 0.13.0** |
| D1b | Left panel as in idea F with the owner's changes (no teal bar; copies, View with radio buttons and unfolding options, link button crossed out when off, Alignment, pages; navigation pinned at the bottom; folded panel = slim line + navigation card in the bottom left corner, without the copy names - owner 25 Nov evening) | **done 0.14.0** |
| S1 | Owner: alignments "not saved" (A-Wn1 against D-W, page 8 → 7 → 8 aligned again). As decided 21 Nov (D4) only pairs with the reference were stored; a pair of two other copies is aligned directly (copy 2 onto copy 1, not via the reference). Now every aligned pair is kept in the project file | **done 0.14.0** |

### 11.1g The owner's notes of 26 November 2026 (on 0.14.0)

Built 26 Nov 2026 as **version 0.15.0** (details in CHANGELOG.txt), except the items marked *proposed*.

| ID | Item | Status |
|----|------|--------|
| N20 | View and Alignment folded when a project is opened or started | **done 0.15.0** |
| N21 | The alignment notes: same colours, smaller, not bold, at the foot of the alignment box | **done 0.15.0** |
| N22 | Bold page name looked different: Roboto had no bold, the browser faked it | **answered** (EB Garamond has real bold) |
| F1 | EB Garamond for all text, Roboto kept (⋮ → Font) | **done 0.15.0; replaced by the font window F2 (0.16.0)** |
| I1 | Replace the examples by an introduction for new users ("I'm new here …"), built on onboarding practice (short, skippable, learn by doing, can be reopened); the owner's note "Exemplary difference" | **proposed - waiting for the owner** |
| B10 | Background alignment: button in the Pages tab showing progress; window: none ticked, Select all, aligned copies greyed, reference in bold with explanation, reference changeable there | **done 0.15.0** |
| N23 | No "Compare 1 and 2" button under the previews | **done 0.15.0** |
| N24 | Copies at the top of the left panel: no ‹ ›, arrow next to the name, the copy's colour as background of its name; no colour legend over the picture | **done 0.15.0** |
| D3 | Declutter: remove what is shown twice without need (other labels over the pictures, side panels, zoom columns, menu items …) | **owner's answers 26 Nov; done 0.16.0 (§11.1h)** |
| N25 | New project from the Compare tab goes to the empty Pages tab | **done 0.15.0** |
| N26 | Foliation the default, first in the numbering window | **done 0.15.0** |
| N27 | Pages tab: the page shown in the Compare tab selected and in view | **done 0.15.0** |
| N28 | "Don't compare" for all marked rows; selected cell fades at once | **done 0.15.0** |
| A7 | Printed area: headline, folio number, catchword, signature (also in red) added (Winterburger Antiphonarius; tested on the staged Ratdolt Antiphonarium and 93 other scans, NOT on the Winterburger scans: drive D: was not connected). Alignments stored before keep their old area | **done 0.15.0; to be checked by the owner on the Winterburger pages** |
| A8 | Moving a corner of the printed area does not align at once ("Align with this shape") | **done 0.15.0** |

### 11.1h The owner's notes of 26 November 2026 (on 0.15.0) and his declutter answers

Built 26 Nov 2026 as **version 0.16.0** (details in CHANGELOG.txt), except the items marked *next round* or *waiting*. Way of working agreed
with the owner: one theme per round; this round was the interface, the next round is the alignment.

| ID | Item | Status |
|----|------|--------|
| N29 | Melopoiae A-Wn1 / D-W: page 6 aligns poorly; on page 16 the middle line of D-W is removed | **next round (alignment)** |
| N30 | White pages: the red tint of A-Wn1 / D-W was nearly gone and is back. Suspected: since 0.14.0 this pair is shown from the stored movement (warpStored, a coarser map) instead of a fresh alignment; the paper code is unchanged since 0.11.0 | **next round: compare fresh and stored on his pages** |
| N35 | A stored alignment takes long to appear: both full scans are decoded and copy 2 is bent on every visit, and the next stored page is not prepared ahead | **next round: prepare (decode and bend) the next stored page too; measure** |
| R1 | Broader alignment testing (more prints, larger scale); owner offers his PC. Proposal: a desktop-only "alignment check" that runs over a project on his PC and writes a small report (numbers and small pictures of the worst pages) into a folder Claude can read | **proposed, next round** |
| F2 | Font window: 3 humanist, 3 geometric, 3 grotesque Google fonts + Roboto + EB Garamond, each shown in itself, applied at once; Roboto the standard again | **done 0.16.0; the owner chooses** |
| N31 | Link button: no background, smaller description | **done 0.16.0** |
| N32 | "Measure speed on this computer" and its code removed | **done 0.16.0** |
| B11 | Background progress: a bar with "N of M · time left" at the top of both tabs, left of "Pages"; a click gives details, Pause, Stop; not in the toolbar button, not shown twice | **done 0.16.0** |
| N33 | The text of the program cannot be selected (fields can) | **done 0.16.0** |
| N34 | Pages tab: the save state follows the project name on the left (the name field is as wide as the name) | **done 0.16.0** |
| D3-1 | No labels over the pictures (Copy 1, Copy 2, Top and bottom, Left and right); the side panels of Superimposed keep theirs | **done 0.16.0** |
| D3-2 | Toggle: no label; the name of the copy on screen lights up | **done 0.16.0** |
| D3-3 | Side panels of Superimposed stay (owner: crucial) | **kept** |
| D3-4 | "One zoom column": each picture has its own column of zoom buttons; with linked panels one column would do | **done 0.17.0, to try (§11.1i)** |
| D3-5 | Book map stays | **kept** |
| D3-6 | Help only through "?" (no "How … works" in the menu) | **done 0.16.0** |
| D3-7 | Save chip: the state only | **done 0.16.0** |
| D3-8 | No "x of y pages" under the copy names | **done 0.16.0** |
| D3-9 | No "Skip pages …" tick box; always skipped | **done 0.16.0** |
| D3-10 | No "More for this cell" button (right mouse button) | **done 0.16.0** |
| D3-11 | The selected cell is named twice (toolbar "Copy A · 1v" and the title of the right panel): proposal to drop the toolbar text | **done 0.17.0 (§11.1i)** |
| D3-12 | "2 of 3 copies" and "N files in grid" only when something is missing | **done 0.16.0** |
| D3-13 | No "3 copies · 6 rows" | **done 0.16.0** |
| D3-14 | Copy 1 / copy 2 headings in the copy's colour, "★ Name 1"; light tint of the column; no "1"/"2" badges in the cells | **done 0.16.0** |
| D3-15 | Export entries only in the Compare tab | **done 0.16.0** |
| D3-16 | No "Align copies in the background …" in the menu | **done 0.16.0** |
| D3-17 | No "Reference copy …" in the menu; a window when the Compare tab opens without a reference copy (explains it, proposes one, "Don't warn me again in this project") | **done 0.16.0** |
| D3-18 | "Back to the start screen" stays | **kept** |
| I1 | Introduction for new users instead of the examples | **after the alignment round: mock-up first** |

### 11.1i The owner's notes of 27 November 2026 (on 0.16.0)

Built 27 Nov 2026 as **version 0.17.0** (details in CHANGELOG.txt), except the items marked *waiting*. New rule from the owner: when Claude
would do something differently from what he asked, Claude says so first and waits for his yes or no.

| ID | Item | Status |
|----|------|--------|
| N36 | Melopoiae p. 4, A-Wn1 / A-Z: the staff lines of A-Z turn wavy. Cause: staff lines and notes stand differently to each other in the two copies; the tiles follow the lines in some places, the notes in others. "Stiffer" does not help; two options tried (research switches, off): smoothing along the rows (BC_HSMOOTH 9 from the 96 px level: lines straighter, all 93 checks that passed still pass, +0.2 points unmatched on matching passages) and "notes first" (BC_NOLINES: lines straight and doubled, notes aligned, but more ink counts as unmatched) | **waiting: the owner chooses** |
| N37 | Background alignment: copies whose pages were changed in the grid were greyed out ("all aligned") when resuming. A replay with changed pages found the check working | **waiting: when exactly did it happen?** |
| N38 | Top bar: project name first, large and bold; no "Book Compare"; background progress after the name; save state on the right next to the tabs; tabs with icons that stand out | **done 0.17.0** |
| F3 | Fonts: Google's seven kinds of sans-serif, three each, every one with bold and italic (glyphic: only Amarna qualifies fully) | **done 0.17.0** |
| N39 | Left lip and right bar alike; no "Fold away" button in the right panel | **done 0.18.0 (§11.1j)** |
| N40 | A click on the page name at the bottom left opens the search of the page list | **waiting: part of the left-panel mock-ups** |
| N41 | Right mouse button on a cell or column heading: make it copy 1 / copy 2 (swapping); no "Swap 1 and 2" in the preview | **done 0.17.0** |
| N42 | At least six redesigns of the left panel (copy boxes, the long copy list, the size of "Pages" and the search) | **mock-ups made (Design canvas); waiting for the owner's choice** |
| N43 | Grey page symbols before the file names removed; check mark instead of the green dot in the grid | **done 0.17.0** (the markers of the Compare tab's page list: **waiting for the owner's yes**) |
| N44 | One zoom column while the panels are linked | **done 0.17.0, to try** |
| N45 | No toolbar text for the selected cell or rows | **done 0.17.0** |
| N30 | Tint (A-Wn1 / D-W p. 13): the paper level is measured on each scan | **done 0.17.0** |
| N35 | Stored pages: the next one bent ahead, the page just left kept | **done 0.17.0**; more possible: a half-size picture first, the scans decoded ahead |
| R1 | Alignment report (desktop: ⋮ → Project → "Alignment report …") | **done 0.17.0; the owner runs it on his PC** |
| N29 | Melopoiae p. 6 (A-Wn1 / D-W): 13 % unmatched, same cause as N36; p. 16: the "middle line removed" not reproduced | **waiting: N36 decision; a screenshot of p. 16** |
| W1 | Winterburger Antiphonarius (A-Wn, D-Mbs) on the new PC: headlines, folio numbers and signatures inside the printed area; a mark across the edge is now taken whole | **done 0.17.0** |

### 11.1j The owner's notes of 28 November 2026 (on 0.17.0)

Built 28 Nov 2026 as **version 0.18.0** (details in CHANGELOG.txt), except the items marked *waiting* or *planned*.

| ID | Item | Status |
|----|------|--------|
| F4 | Jost as the font of Book Compare | **done 0.18.0**; the font window and the other fonts removed in 0.19.0 (owner, 1 Dec) |
| N46 | The tabs move when one switches between Pages and Compare; the focus-mode button removed | **done 0.18.0** |
| N47 | Flag button out of the navigation; flags with the right mouse button on a page in the page list, six colours kept | **done 0.18.0** |
| N39 | Two slim strips on both sides (Folding, idea 1), also on the left for now | **done 0.18.0** |
| N48 | The width of the left panel by dragging its edge | **done 0.18.0** (with option D: the width of the fly-outs) |
| R2 | Desktop-only "alignment check" that runs overnight | **done 0.18.0**: "Overnight check" in "Align in the background" (no stop, computer awake, report written into a chosen folder) |
| N37 | Copies greyed out when resuming the background alignment | one cause found and fixed 0.18.0 (a changed setting counted as aligned); **waiting**: was that his case? |
| N42 | Left panel: option D (icon rail with fly-outs) chosen | **done 0.19.0** (owner's answers of 1 Dec, see 11.1k) |
| N40 | A click on the page name opens the search | **done 0.19.0** |
| N36 | "Staffs first": the staff lines decide up and down (kept straight), notes and text left and right; then the notes. A quick first try (research, BC_STAFFS) gave straight lines that did not yet lie on top of each other and made text doubled: needs steps. Step 1 staffs alone (measure, keep straight, test on p. 4, 6, 13 and the known differences); step 2 the notes (owner's choice: leave them where they stand to the staff, or move them separately); step 3 a page setting, later perhaps the default | **built 0.22.0** (owner chose (a) on 1 Dec; 11.1n) |

### 11.1k The owner's notes of 1 December 2026 (on the mock-ups of 28 Nov)

Built 1 Dec 2026 as **version 0.19.0** (details in CHANGELOG.txt), except the items marked *planned* or *open*.

| ID | Item | Status |
|----|------|--------|
| F5 | Remove the choice of fonts (Jost only) | **done 0.19.0** |
| N42a | Names of the copies: both ideas, switchable in the program: (1) colour bar over the pictures, (2) short name (at most 8 letters) in the rail and the full name | **done 0.19.0** (⋮ → Names of the copies; short name: Pages tab, right mouse button → Short name …). The owner tries both and chooses |
| N42b | View menu: idea 1, the chosen view highlighted (no round buttons) | **done 0.19.0** |
| N42c | Icons with their word underneath: B's View (two sheets) and Alignment (registration mark); for Pages a new icon in the same style: an open book with a pointer on a page | **done 0.19.0** |
| N42d | Choosing a copy: all copies at once, three to a row (the Picker board, idea 1), typing narrows them | **done 0.19.0** (my choice from the mock-ups: **to confirm**) |
| N42e | Headings closer to their items (D4) | built 0.19.0 as a title bar of each menu; **open**: not yet confirmed by the owner |
| R3 | Look at similar programs for ideas (diffchecker.com image compare, maxai.co image compare, github.com/topics/image-comparisons) | **done 1 Dec** (from their descriptions; I cannot install programs, only read websites and GitHub). What they offer: side by side, a slider/swipe, onion skin (fade), a pixel difference with a threshold and "ignore anti-aliasing", a chosen highlight colour, a difference percentage, a PDF report, PDF page import, grids of four or more pictures, whole folders. Ideas for Book Compare, **to discuss**: a fade slider between copy 1 and copy 2; a tolerance slider for what counts as a difference; "next difference" (jump list C4); a difference report to export; more than two copies at once. A deeper search (programs for collation of printed books, e.g. Hinman-collator successors) can be a research round of its own, in a new chat (PLAN.md and memory carry over) |
| N50 | **Two special ways for music in two impressions** (owner 5 Dec): one for each impression, beside the general way | **built 0.23.0** (11.1o): "Staff lines first" and "Notes and text first" |
| N36 / N49 | **Two alignment methods**, chosen per page in the Alignment menu: (1) the current one (notes, text and everything else at once) and (2) **staffs first**, for music printed in two impressions (staff lines first, then notes and text, as in the Melopoiae). Owner's choice for (2): **(a)** each note stays where it stands relative to its staff, so a note placed differently shows as a colour fringe | **built 0.22.0** (11.1n): a fourth way of laying copy 2 on copy 1, for all pages (owner, 9 Dec 2026: "the mode choice applies to all pages at once"); 0.23.0 the fifth, "Notes and text first" (11.1o); 0.24.0 both improved and in a sub-menu (11.1p) |
| N50 | A method for music printed in **three** impressions | moved to 11.2 (after version 1) |
| L1 | List of Differences (Melopoiae): use the updated groupings | **partly done 1 Dec**: D-W in group B on page 2 confirmed on the scans and added to the checks (with A-Wn2 and DK-Kk in A; 28 checks pass). Page 8: D-W and A-Z both have the B/C readings (meonii, custos, amando); B against C rests on small shifts that the tile alignment absorbs, so only weak hints (D-W like B, A-Z like C). The A-Z originals on the tablet are photographed sideways, so the A-Z/Cropped files were used. **To check by the owner** in the list: pair 03 "D-Wu" (typo for D-W?); pair 06 a comma at the end; pair 08 D-W not assigned and A-Z "??"; pair 09 D-Mu and D-W not listed; pair 10 D-W missing; pairs 11-18 A-Z and D-W not yet assigned; pair 13 could not be read by my script; pair 15 CH-Bu in both A and B; pairs 19/20 CH-Bu in group A and also under "missing" (with DK-Kk) |
| Q1 | Rename Book Compare to **Notula** (motto "No two leaves alike") | **open**: when and how (program name, window title, installer, website address, repository name) |

**Staffs first (N49): the plan, step by step** (owner's choice (a))

1. *Find the staff lines* on both pages: long, thin, evenly spaced horizontal lines in groups of five (the printed area is known already). Result: for every staff its five lines, as a slightly curved line each.
2. *Up and down from the staffs only*: copy 2 is moved up and down so that each of its staffs lies on the same staff of copy 1. Each staff is kept straight (moved and gently bent as a whole, not in small pieces), so the lines cannot turn wavy as on Melopoiae page 4.
3. *Left and right from what has no staff*: the left-right movement comes from the notes, the text and the ends of the staff lines together, smoothed along each staff.
4. *Notes are not moved on their own* (choice (a)): after steps 2-3, a note printed higher or lower against its staff in one copy stays there, so it shows as a colour fringe in the Superimposed view.
5. *Test*: Melopoiae pages 3-10 (all copies in group A there: little should be left over), pages 4, 6 and 13 (where the current method turns the lines wavy), and the 94 known-difference checks (nothing that passes now may fail).
6. *In the program*: a choice in the Alignment menu, "Staffs first (music in two impressions)", stored per page like Stiffer / Flexible; later perhaps proposed automatically for pages with staffs.

What I need from the owner: up to 10 more music pages of A-Z and D-W, each with its A-Wn1 counterpart (as in 11.1j); and, when the first version is built, his eye on 3-4 pages to say whether the fringes show what he expects.

**Open questions, kept for the owner to come back to** (owner, 1 Dec: "remember and save them somewhere"):
1. Background alignment: when exactly were the copies greyed out (grid changed during the run, or after the pause)? One cause was fixed in 0.18.0 (N37).
2. Melopoiae page 16: a screenshot of the "removed middle line".
3. Run the alignment report / overnight check on the PC and put the report into the Dropbox folder Melopoiae.
4. Headings closer to their items (D4, N42e): confirm the title bars, or another idea.
5. Check marks instead of dots in the page list of the Compare tab as well?
6. Up to 10 more music pages of A-Z and D-W (with A-Wn1) for "staffs first".
7. When and how to rename the program to Notula (Q1).
8. The copy picker (N42d): all copies at once, three to a row: is that right?
9. Which of the two ways of showing the names of the copies stays (N42a)?
10. The List of Differences items in L1.

### 11.1l Shifted words hidden by the tiles (owner's notes of 1 December 2026, Melopoiae p. 8 and 13)

Built 1 Dec 2026 as **version 0.20.0** (CHANGELOG.txt), except where marked *open*.

**The problem.** Melopoiae p. 8, B-Br against A-Z: in the standard alignment only "ce" of "duce" (line 5) looked slightly different; with
stiffer tiles more showed, and only the old Perspective view showed that "[mil]es te duce gesserit" stands differently. Cause: the tiles bend
copy 2 in pieces down to about 5 mm (48 px at 3000 px page height). A word moved by 0.3-0.6 mm lies inside one piece, which moves with it, so the
difference is pulled into place. The movement map showed it only as one more coloured patch among the paper's own bending.

**The solution (0.20.0).** Paper bends smoothly, type that moved does not: it jumps at the edge of a word or a line.
1. *Smooth bending* (research/js/smooth_field.js): the movement the tiles found is smoothed into a gentle bend (cubic B-spline, control points
   100 px apart, bending penalty), fitted only where notes and text are (staff lines left out: two impressions) and robustly (Tukey weights, so a
   moved word does not pull the bend). Shown with it, the moved word stands doubled, the paper's bending stays out.
2. *Outlines*: where the tiles moved something more than 3 px against the smooth bend (12-px cells, median over the ink, at least 3 cells and
   two rows, at least 150 px of ink making up 10 % of the place: not a sliver of a staff line).
3. *Whole page only*: the rough step alone (perspective where it was found) - the older Perspective view.
All three come from the same stored alignment; switching bends copy 2 again without aligning anew.
Tried on Melopoiae p. 8 and 13: B-Br/A-Z and D-Mbs/CH-Bu (groups B/C) - "te duce gesserit" marked (5-6 px); CH-Bu/A-Z and B-Br/D-Mbs (same
group) - no outline at all; CH-Bu/D-Mu - about 10 outlines at the beginnings of the staves (D-Mu's page bends sharply near the binding: *open*,
to be improved if it disturbs); p. 13 B-Br/D-Mu - "Ibis liburnis" (line 8) marked. Check on a made-up page: research/js/test_smooth_field.js.

**What is really different on p. 8 (measured without Book Compare's alignment, all 15 copies).** Each word of lines 1-7 was found in every copy
by template matching after a whole-page (perspective) alignment; then (a) the change of the space between neighbouring words, which the paper's
bending hardly touches over a few centimetres, and (b) each letter within its word. Results:
- Line 5, 5:11-15: in **B-Br, D-Mbs, CH-SGs, D-W, US-R** "te" stands about 4 px (B-Br scan, ≈ 0.3 mm) closer to "miles", "duce" a further
  2-3 px closer to "te", and "gesserit" with them; inside the words the letters are closer together (in "miles" about 0.3 mm over the word;
  "ce" of "duce" sits about 0.4 mm higher or lower against "du"). In **A-Wn1** and in **A-Z, CH-Bu, D-As, D-Mu, DK-Kk, F-CO, PL-WRu, S-L, US-Wc**
  it is set wider and further right. This is the owner's entry 5:11-15 (A, C: further right, wider kerning; B: further left, narrower). The
  kerning seen in the Perspective view is real, not an effect of that view.
- B-Br against A-Z (both B/C readings elsewhere): "alii claram" (line 6), "Lidia dic p[er]" (line 7), "Nau" (line 5) and "me" of "meonii"
  differ by at most about 1-2 px (0.1-0.2 mm), not consistently between copies of one group: most likely the paper's bending that the
  Perspective view leaves in. These places differ between A and B/C (the owner's list 5:1-4, 4:13-15, 6:7 ff., 7:15-22), not between B and C.
  PL-WRu against CH-Bu: "alii clara rhodon aut" stands about 0.3 mm lower in PL-WRu: *open* (a real shift or the paper of PL-WRu).
- End of line 4 (4:12-29, 4:[30]): only **A-Wn1 and D-As** have no custos and the wider note spacing (checked on all 15 scans). D-As has the
  corrected text of B and C everywhere else that was checked (hostium, meonii, ephesum, claram, amando): **D-As is a fourth state** between A and
  the others - the text was corrected before the custos was added (or text and music were corrected separately). To check by the owner.
- Groups of p. 8: **A** A-Wn1 · **A′** (new) D-As · **B** B-Br, D-Mbs, CH-SGs, D-W, US-R · **C** CH-Bu, DK-Kk, D-Mu, A-Z, F-CO, PL-WRu, S-L,
  US-Wc. (A-Wn2 lacks the page.)
- Places marked by the outlines between B-Br and CH-Bu besides 5:11-15: the "D" of the first DISCANTVS and the start of the first staff (the
  owner's entry for A, here also between B and C: *open*), and the numeral "VIII" (about 2-3 px): *open*, to be looked at by the owner.

| ID | Item | Status |
|----|------|--------|
| S1 | Smooth bending, Whole page only (= Perspective back), outlines of what moved on its own | **done 0.20.0** |
| S2 | Printed area along the staves sideways and askew staff lines downwards (A-Wn1 p. 8, CH-Bu p. 13, B-Br p. 8) | **done 0.20.0** |
| S3 | 1-3 main tiles | **done 0.20.0** |
| S4 | Drag a side of the printed area | **done 0.20.0** |
| S5 | Short names by default; first eight letters; the short name in the copy's heading; "At most 8 letters" | **done 0.20.0** |
| S6 | Click to zoom (Shift: out); fly-out on hover; divider in the View menu | **done 0.20.0** |
| S7 | Fewer outlines on sharply curved pages (near the binding) | *open*: owner's experience first |
| S8 | "Next difference": jump from outline to outline (idea from similar programs, R3) | **done 0.21.0** (‹ › over the picture, keys N / Shift+N) |
| S9 | Rename to Notula | *open*: owner, when the logo is done |
| S10 | Remove the colour bar for the names (owner prefers short names) | **done 0.21.0** (owner: "Yes") |

### 11.1m The left panel over the pictures; page 8 measured against the notes (owner's notes of 3 December 2026)

Built 3 Dec 2026 as **version 0.21.0** (CHANGELOG.txt).

**Left panel.** A menu beside the rail (View, Align, Pages and now the list of copies) lies over the left edge of the pictures; only the rail
(72 px) and the strip (20 px) take room from them, so nothing moves when a menu opens, closes or is resized (owner: "These things should stay in
their positions"). Consequence: a menu opened with a click covers about 260 px of the picture until it is closed; the owner may prefer that a
menu opened with a click pushes the pictures aside (*open*: asked). Opened by resting the pointer: closes 350 ms after the pointer leaves the
panel (rail, menu, strip, page navigation, flag colours); kept open while a field in it has the focus. The page navigation stays at the bottom
of the rail. Folded panel: resting on the strip brings rail and menu out over the pictures.

**Page 8, words against the notes above them (owner: "not due to bending of the pages").** Every connected piece of ink of B-Br p. 8 (staff
lines taken out) was found in each copy after a whole-page alignment (research scripts in the session, not in the repository); for each word the
median shift was compared with the median shift of the notes of the staff right above it (from about 1 cm, 120 px, before the word to 1 cm after it; px in the B-Br scan,
4770 px high, about 13 px = 1 mm). Copies: A-Z, A-Wn1, CH-Bu, D-Mbs against B-Br.
- 5:11-15 "[mil]es te duce gesserit": 5-6 px further right than the notes above in A-Z, CH-Bu and A-Wn1, 0 in D-Mbs; the words before it stay
  with their notes. Type moved (states A, C against B), not the paper.
- End of line 4 ("alite Qnam rem cumq; ferox"): in A-Z 1 px at "alite" growing to 4 px at "ferox" further left than the notes above; CH-Bu
  up to 2 px, D-Mbs 0. In A-Wn1 the whole second half of the line is 13-24 px off its notes (the music of line 4 is set wider there: 4:12-29).
- Line 6 from "claram" on: in A-Wn1 6-11 px further left than its notes: the owner's 6:7 ff. ("daram" corrected to "claram", the rest of the
  line moved) - a stop-press correction re-justifying the rest of the line.
- "alii claram" (B-Br / A-Z): horizontally with the notes (under 0.5 px). Vertically the whole line 6 stands 3-4 px higher against its staff
  in A-Z than in B-Br, "alii claram" 5 px; CH-Bu (same state as A-Z) about 2 px: specific to the A-Z sheet.
- "Lidia dic p[er]": "dic" and "p[er]" about 3 px higher against the staff in A-Z, CH-Bu and D-Mbs than in B-Br ("Lidia" about 1 px); CH-Bu
  also 2 px further left. D-Mbs has B-Br's state, so this is specific to the B-Br sheet (a loose type, or its paper).
- "nauib'" and "meonii": with their notes between B-Br and A-Z (the owner's entries for them are A against B/C).
- Limits: between B-Br and D-Mbs (same state) the text lines stand up to about 3.5 px higher or lower against their staves elsewhere on the
  page, so vertical differences of 2-4 px cannot be told from the paper; horizontal ones of 4 px and more, which the notes above do not share,
  are type. The earlier note in 11.1l ("most likely the paper's bending") measured only the spaces between words and is replaced by this.
- Literature (owner's question: types shifting, especially at line ends): loose type pulled or moved by the ink balls when the forme is not
  tight or a line is not well justified; stop-press corrections, after which the corrected line is justified again and may stay loose. Sources
  in the chat of 3 Dec 2026 (Folger Collation "fallen type", KB Bibliopolis handbook 1.2.4, Hyphen Press "risen spaces").

### 11.1n "Staffs first" built (5 December 2026, version 0.22.0)

Owner, 5 Dec (at work, on the phone): "work on the staff first method. No need to ask me in the middle of the process for confirmation. Just keep
going as far as you can." Built as plan N49 (11.1k), choice (a); code in `research/js/staff_field.js`, used by the worker (`worker_main.js`:
`staffsOf`, `bendFor`), stored with every page that is aligned from now on (`sf` in the stored movement).

**How it works.** (1) The staff lines of copy 1 and of copy 2 after the tiles are found in strips of 48 px (working pixels, page height 3000 px):
rows that are long thin horizontal lines, five to a staff with about equal spacing; each line's height from the ink of its rows, in the columns
where nothing else touches it (a note on the line does not pull it): about 0.05 px on a made-up page. (2) Copy 2's lines are measured where the
tiles laid them (there they run almost straight even on a curled page) and taken back through the tile map to where they lie in the roughly
aligned copy. (3) For every staff and strip the five differences give the staff's shift and the change of its line spacing (a robust straight
line over the five; a line that disagrees by more than 1.5 px is left out). (4) Strips are trusted from the ones that agree with the five-line staff
found directly in the roughly aligned copy, then on to left and right while the shift goes on smoothly (at most 0.12 line spaces from strip to
strip); a strip more than 0.4 line spaces from the page's smooth bend is not trusted either (the tiles laid another line there). (5) Shift and
spacing become gentle curves along the staff (cubic splines, knots every 100 px, light bending penalty, robust). (6) Left and right: the median
movement of the notes and the text on and around each staff (strip by strip), and the ends of the staff lines, as a stiffer curve (knots every
200 px). (7) Between two staves the movement goes over in a straight line from the bottom of the one to the top of the next; above the first and
below the last staff it goes over into the smooth bend within 150 px. (8) Notes are not moved on their own; how far they stand lower (+) or higher
(-) on each staff in copy 2 is reported (median, from the tiles' movement against the staff's).

**In the program.** A fourth entry under "Laying copy 2 on copy 1" (Alignment menu): "Staffs first" - music in two impressions. Like the other
three it holds for all pages (the plan said per page; the owner confirmed all pages on 9 Dec 2026). The note under the entries: "8 staves laid on each other ... Notes and
text stand about 7 px higher on the staves in copy 2 than in copy 1 (from staff to staff ...)". No staves: smooth bending and a note. Pages stored
by 0.21.0 or earlier are aligned once more when shown with "Staffs first" (the engine name stays "tiles-2026-12a", so nothing else is re-done).

**Measured** (research scripts in the session; B-Br as copy 1; the staff lines of the bent copy 2 measured again against copy 1's, every line in
every strip; "p95" = 95 % of the places lie within):

| | All tiles | Smooth bending | Staffs first |
|---|---|---|---|
| 29 pairs (pp. 4-10 D-W, A-Z, A-Wn1; p. 8 A-Wn1, CH-SGs, D-Mu, S-L; p. 13 all 14 copies) - p95, middle pair | 1.3 px | 2.6 px | 0.8 px |
| same, worst pair (p95) | 7.7 px (A-Z p. 5) | 10.1 px | 1.1 px |
| largest single place, worst pair | 10.6 px | 13.3 px | 3.8 px |
| A-Z p. 6 (photo with a strongly curled right half) - p95 | 2.3 px | 3.8 px | 2.8 px |

Staffs first lays the lines better than the tiles in 27 of the 29 pairs (the other two: p. 9 A-Z, 0.64 against 0.56 px, and p. 8 CH-SGs,
1.0 against 0.6 px). The notes then stand visibly doubled where the second impression sits differently: unmatched ink of
notes and text (without staff lines) 6.6 % in the middle pair against 1.9 % with the tiles. Examples: p. 5 A-Z: notes and text about 7 px higher on
the staves than in B-Br (0 to 9 px from staff to staff); p. 13: within about 1.5 px either way in every copy (median per copy from -1.2 to +1.4 px). These numbers vary within one group of copies as much as
between groups (B-Br/D-Mbs, both group B, 14 %): the registration of the second impression changes from sheet to sheet, so it does not tell
the states apart by itself. Pages 3 (text) give no staves.

**Known-difference checks** (`check_known_differences.js` with `BC_BEND=staffs`, cases 1-7; "All tiles" itself did not change, so its
checks are as before): every "clearly different" check still passes (nothing known is hidden); 11 of the "matching" checks fail, as expected
with choice (a): p. 8 (5 of 30: "meonii" / "amando" B-Br against D-Mbs, DK-Kk, D-Mu: 11-36 % unmatched), Liber f.19v control systems (2 of 13)
and Liber f.8r/8v same-group pairs (3 of 11, 3.1-6.5 % against < 3 %) - the notes and words there sit a few px differently on their staves and
are no longer pulled into place. Case 8 (Opusculum) could not run here (the scans in the uploads are named differently).

**Limits.** A photograph whose page curls strongly (A-Z p. 6, right half) defeats all four ways; there staffs first falls back to the smooth bend
for the parts it cannot follow. The staves of the small modern score among the examples (640 px high, hair-thin grey lines) are not found.

**Open.** (1) Per page or for all pages: all pages (owner, 9 Dec 2026). (2) The owner's eye on 3-4 pages: do the fringes show what he expects? (3) Up to 10 more music
pages of A-Z and D-W with A-Wn1 (11.1k, open question 6). (4) Later: propose "Staffs first" by itself for pages with staves; P10 (three impressions).

### 11.1o Two ways for music printed in two impressions (7 December 2026, version 0.23.0)

Owner, 5 Dec: "I think we need a general superimposition mode that should work for most prints regardless of what was printed. That might be
the mode we already have been using. There are special cases in which I want to compare pages with musical notation that was printed in two
phases ... Usually, one phase is staffs only. The other phase contains the musical notation, the text, and anything else. I am not sure if the
order of these phases can differ between prints. What i need is two special alignment modes that focus on either of these two phases."

**Plan (sent to the owner on 5 Dec, carried out):** (1) the general way stays "All tiles" (with Smooth bending and Whole page only beside it);
(2) the two special ways: "Staff lines first" (0.22.0's "Staffs first", renamed) and the new "Notes and text first", its mirror image; (3) the
order of the impressions does not matter for either; (4) the menu in two groups; (5) tests on a made-up page, the 29 Melopoiae pairs, the
known differences, the browser tests.

**Notes and text first** (`research/js/notes_field.js`, `worker_main.js` `notesOf`): the tiles' result measured once more (one level, tiles of
64 px, step 32, search 14 px) with the staff lines left out of the measuring in both copies; the smooth bend (smooth_field `fitSmooth`, robust)
through the movement at the notes and the text; copy 2 bent with that bend only (as choice (a) for the staves: a note or word is not pulled
into place on its own); the outlines against it. Stored with the page (`nsm`, `nmarks`). Only on pages with staves (elsewhere it is the smooth
bend again); 2-3 s more per such page.

**Found on the way:** leaving the staff lines out of the measuring (`tile_align.js` `withoutLines`, since the BC_NOLINES research of N36) cut
the notes at the staff lines, which in the other copy stand elsewhere on the note; the cut edges pulled the tiles back towards the lines (on the
made-up page the notes' 7.5 px came out as 5.7). Now only thin parts of the lines are left out (a column's ink no taller than 10 px): 7.2 px.
A similar pull was in 0.22.0's report of how far the notes stand on the staves (taken from the tiles): often only a third to a half of the true
value (p. 5 A-Z, a large shift: 6.8 instead of 8.2 px). It now comes from the notes' own bend.

**Measured** (B-Br as copy 1, 29 pairs as in 11.1n; ink of notes and text, without the staff lines, that has no partner within 1 px):

| | All tiles | Smooth bending | Notes and text first | (its tiles, not shown) |
|---|---|---|---|---|
| middle pair | 1.9 % | 2.3 % | 1.7 % | 1.1 % |
| worst pair | 5.2 % | 6.0 % | 3.9 % | 3.2 % |

The staff lines then stand apart by up to about 5 px (95 % of the places, the middle pair): the staff impression's own shift. The notes'
shift against the staves (median of the staves, + = lower in copy 2): p. 5 A-Z -8.2 px, p. 13 from -4.8 (D-Mbs) to +4.0 (PL-WRu), p. 8 from
-0.3 (CH-SGs) to +4.0 (D-Mu). Outlines: p. 13 "Ibis liburnis" outlined in all 8 copies of group C and none of the 4 of group B (against B-Br,
group B); p. 8 "te duce gesserit" in D-Mu and S-L (C), not in CH-SGs (B). A-Wn1 and D-As (A, A') have many outlines on p. 13 (the custos and
spacing differences), "Ibis liburnis" not among the largest six.

**Known-difference checks** (`BC_BEND=notes`, cases 1-7): every "clearly different" check still passes. 14 "matching" checks fail, as expected
for a way that does not lay the staff lines on each other: all in regions that hold staff lines (p. 8: the lower staves, the custos of line 4
and the notes of line 1 against A-Wn1, D-Mbs, CH-Bu, DK-Kk, D-Mu; Liber f.19v control systems; Liber f.8r/8v whole printed area). The p. 8
word checks ("meonii", "amando") that failed with Staff lines first pass here.

**Menu:** "Laying copy 2 on copy 1 (all pages)": *Any print* - All tiles, Smooth bending, Whole page only; *Music printed in two impressions* -
Staff lines first, Notes and text first. The note under the menu: with Staff lines first how far the notes stand lower or higher on the staves;
with Notes and text first how far the staff lines stand against the notes, and the moved notes or words.

**Open:** the owner's eye on a few pages with both ways (his first look, 9 Dec: 11.1p); for all pages (owner, 9 Dec 2026); three impressions (P10).

### 11.1p The owner's list of 9 December 2026 (version 0.24.0)

Owner, 9 Dec: "My decision: the mode choice applies to all pages at once" (11.1n open (1), closed), and a list of 15 points. Done in 0.24.0:

| # | The owner's point | 0.24.0 |
|---|---|---|
| 1 | TIFF scans | **done**: .tif/.tiff in the grid, the start screen's two-picture buttons and "Add files"; decoded by a helper (`app/js/tiff-worker.js`, UTIF.js 4.1.0 + pako 1.0.11, MIT) into a PNG of the same size (lossless); a stored alignment is tied to the TIFF file (its size and fingerprint), not to the PNG; the grid's small pictures straight from the TIFF; the last 4 pictures kept |
| 2 | The left panel: back to taking its room from the pictures, with a quick slide instead of the jump | **done**: a fly-out opened with a click (`div.ct-push`) widens the left side, the pictures slide aside in .18 s, as fast as the fly-out comes out; one opened by resting the pointer still lies over the pictures (otherwise they would slide back and forth whenever the pointer crosses the rail: **told the owner**) |
| 3 | The small panels' labels: no page, on the copy's colour | **done** ("Copy 1 · A-Wn1" on blue, letters white or black as reads better) |
| 4 | Aligned / Original scan in Top and bottom and Left and right | **done**: the switch of the Copy 2 view moves to the view chosen; one choice for the three views |
| 5 | Is every way of aligning kept, so that going back to it is quick? | the five ways of laying copy 2 on copy 1 were already one stored result (0.22.0/0.23.0); **new**: one stored result per tile setting too (Stiffer, Flexible, ... beside Standard; `results-store.js` `nameFor`) |
| 6 | p. 17 A-Wn1/A-Z, Staff lines first: the notes at the right ends of lines 1-5 were laid on each other instead of the staves | **fixed** (below) |
| 7 | How do the two music ways work? | explained in the chat |
| 8 | p. 16 A-Wn1/A-Z, Notes and text first: on long empty stretches of staff the lines were laid on each other again | **fixed** (below) |
| 9 | Exported pictures should say what they show; perhaps in the picture itself | **done** (`app/js/export-meta.js`): file names ("A-Wn1 + A-Z, p. 17, superimposed.png"), text entries in the PNG files (iTXt) and a comment in the GIF (copies 1 and 2 with their scans, colours, page, view, the way copy 2 was laid on copy 1, tile setting, printed area, version, date); on request (Export menu, remembered) a white strip under the picture with the same, the copies on their colours; in the Toggle GIF each frame says which copy it shows |
| 10 | Which formats? JPEG? | advice in the chat: PNG for the pictures (lossless: JPEG blurs the thin red and blue fringes that are the result, and its colour is stored at half resolution), GIF for the Toggle view; JPEG possible as an extra choice if the owner still wants it (**asked**) |
| 11 | Explain the outlines, Smooth bending, "Mark what moved on its own" | in the chat |
| 12 | The music ways in a folded sub-menu with a segmented control; open or folded from page to page; no "staff impression" / "note impression" | **done**: folded when the program starts; while folded with one of its ways chosen, its heading shows which (on the colour of a chosen entry) |
| 13 | An eye instead of the tick boxes of "Movement map" and "Printed area" | **done** (still a checkbox underneath); "Mark what moved on its own" keeps its tick box (not asked: **offered**) |
| 14 | No movement map with Smooth bending: is that right? | answered: the map shows only what the tiles moved (0.20.0); showing the movement of the way chosen is possible (**proposed**, not built) |
| 15 | The alignment panel to be worked on together | next |

**p. 17, Staff lines first** (the right ends of lines 1-5 followed the notes). Where the staff lines of copy 2 are faint or broken (B-Br, A-Z, DK-Kk at the right ends) or the notes stand thick, a strip of 48 px did not show five clean lines, the staff was not followed there, and the smooth bend (fitted to the notes) took over. Now (`staff_field.js`): a staff is followed on from its five-line strips into such strips, predicting its lines from the nearest strips and accepting a strip where at least three lines are found where predicted (`extendStaff`, `measureLine`: in each column the darkest thin run near the predicted height); the lines of copy 2 are measured in the tile-bent copy itself where the five-line search misses them; a staff is laid by the smooth bend instead only where it strays from its own trend (Theil-Sen line) by 0.4 line spaces, not from the notes' bend. On p. 17 A-Wn1 against B-Br and DK-Kk: 30 of 30 strips of every staff followed (before: the right ends missing).

**p. 16, Notes and text first** (empty stretches of staff laid on the staff lines). The notes' bend had no notes to follow there, and the staff lines left in the measuring mask pulled it onto the lines. Now: the mask leaves out the staff lines more completely (`smooth_field.js` `lineCore`, thin runs at the lines), and on a stave the bend is held, where there are no notes, at "staff movement + how the notes' impression stands against this staff" (an affine fit per staff at the places with notes, `notes_field.js` `staffModel`, added as weak samples every 24 px where 12 or more px are empty). The empty stretches then keep the offset of the staff's notes (p. 16, staff 2: 2.3-2.7 px along the whole staff, as where the notes are).

**Measured** (A-Wn1 as copy 1, pp. 5, 8, 13, 16, 17 against B-Br and DK-Kk, p. 19 B-Br; 0.23.0 → 0.24.0): staff-line places laid with Staff lines first 370-1020 → 705-1145 per pair (p. 16: 455 → 1025 and 505 → 1140), 95 % within 0.5-0.9 px as before (p. 17: 0.75 → 0.51 and 1.0 → 0.78 px); ink of notes and text without a partner with Notes and text first, the middle of 11 pairs 3.5 → 2.1 % (p. 16: 1.4 → 0.5 and 1.5 → 0.8 %; p. 5: 3.5 → 1.0 and 4.7 → 2.6 %; p. 13 slightly more, 5.6 → 6.1 and 6.3 → 6.8 %). How far the notes stand on the staves (the note under the menu) now comes from the notes' own bend with both ways. The A-Z scans themselves were not at hand (the owner's exported pictures of pp. 16/17 were used): **to be looked at by the owner**.

Pages stored before 0.24.0 are aligned again once when shown with one of the two music ways (`sfv`/`nv` 2); the other ways keep using them.

### 11.1q The owner's answers of 12 December 2026 (version 0.25.0)

To the four questions of 11.1p: (1) a fly-out opened by resting the pointer stays over the pictures: "Yes, that is perfect." (2) JPEG as an extra choice, "Make sure to include a note that png is recommended": **done**, Export menu, PNG marked "recommended", JPEG "smaller files, a little blurred"; the information in EXIF (Windows shows it) and a JPEG comment; white behind (JPEG has no transparency). (3) The movement map of whichever way is chosen: **done**, `worker_main.js` `movementOf` (the same map picture made from the bend used; the tile area of older stored pages from their printed area, `tboxOf`; stored from now on as `tbox`); empty for Whole page only, the legend names the way. (4) An eye for "Mark what moved on its own": **done**.

New: the zoom stays when the copies change (owner: "after switching you stay in the same area you have zoomed in on"): `panes.js` `BCPaneView` (read the panels' zoom and place, hand them to the next comparison), `compare-tab.js` `keepViewFor` (same page: another copy 2, copy 1, way, tile setting, printed area, the rough view; another copy 1: carried over by the printed areas). Another page: the whole page, as before.

Asked for mock-ups (canvas "Notula mock-ups: tab buttons and alignment panel"): the Pages / Compare buttons (five thumb-index looks: notches in the fore-edge, index-card tabs on top, divider tabs on the left, ledger tabs on the right, bookmark ribbons; three more drastic: a back button instead of tabs, the grid as a drawer over Compare, a map of the book beside the picture) and ten ideas for the alignment panel (the standard way for any print as the default, the music ways hidden until used and then kept at hand until the user goes back). **Owner to choose.**

### 11.1r The owner's notes of 13 December 2026 (version 0.26.0)

**Save dialog** (owner: "open a dialogue that lets you choose the format (png as the recommended default option, jpeg as an extra option) and that gives you the option to add a caption strip. Have Notula remember what the user chose last for the caption strip"): **done** (`export-meta.js` `ask`). The format is not remembered (PNG preselected every time, as asked); **told the owner**, who can have it remembered too.

**Pages / Compare buttons:** the owner chose look B, at the top right, the open tab teal with white letters, the other as in the mock-up, both heights kept, the corners rounded a little more: mock-up B2 (canvas page "Pages / Compare: round 2"; look B restored on the first page after it was emptied by accident). Second thoughts: after setting up, the Pages tab is rarely needed, so perhaps a button in the left panel, in a group of its own under a dividing bar (mock-up I1; called "Book" there, as the panel already has "Pages" for the page list), and a way back from the Pages tab (I2). **Owner to choose; nothing built yet.**

**Alignment panel:** the owner finds the panel confusing and asks to rethink it from scratch (whether Smooth bending and Whole page are needed at all, better names, what the two groups really are, how much users must know about tiles, options not yet thought of). Answered in the chat; five ideas from scratch on the canvas page "Alignment from scratch" (S1 two questions, S2 choose by looking, S3 automatic with a report, S4 fix by hand, S5 moved parts as a switch on the picture). **To be worked out with the owner.**

### 11.2 After version 1

| ID | Item | Status |
|----|------|--------|
| P1 | Manual recorded grouping of copies and findings export (§5.1) | open design |
| P2 | DOI via Zenodo on release (§5.2) | later |
| P3 | One outside tester installs it once (§5.3) | later |
| P4 | Automatic page matching (§5.4) — only if cheap | later, optional |
| P5 | Splitting double-page scans inside Book Compare (§5.5) — the owner's own Photoshop script is the stopgap (not part of the project) | later |
| P6 | Other visualization modes, quality dots, wrong-page check, look and feel (§5.6) | later |
| P7 | Mac version from the same code, if colleagues ask | later |
| P8 | **Finding the subtle differences** (§5.7, owner 21 Nov): research overview first; test pages with planted letter changes (*Ligurinus*, script-made + owner's blind ones); catalogue of subtle differences (text and music); then methods (difference finder / jump list C4, letter by letter, OCR + text comparison, flicker magnifier), each measured against the test pages | later (after version 1) |
| P9 | **The launch** (§5.8, owner 21 Nov): where to announce (academia.edu, LinkedIn, Xing, Facebook, Berlin Book Studies Network, and the suggestions in §5.8); screen-recorded video with the owner's voice or captions (no AI video), screenshots, GIF; download page, DOI; decide about signing the installer and how to speak about AI in the code | later (after version 1) |
| P10 | **Alignment for music printed in three impressions** (owner, 1 Dec 2026): e.g. staff lines, notes and text in three passes through the press; a method that aligns each impression on its own (after "staffs first", N49) | later (after version 1) |
| P11 | Ideas from similar programs (R3): fade slider, tolerance slider, difference report, more than two copies at once | to discuss (after version 1, unless the owner wants one sooner) |

### 11.3 The owner's own tasks and material

| ID | Item | Status |
|----|------|--------|
| T1 | Split double-page copies (CZ-Pu, D-SHk, GB-Lbl1, SK-Mmf) with `Split-double-pages.jsx` into a *different* folder (never into the protected scan folders) | **done 16 Nov** (owner): all split; the single-page folders are now sub-folders of the original copy folders. Paths for the B copies of f.8r/8v still to be looked up |
| T2 | Run the speed test on his PC and paste the text | **done 20 Nov** (results in §4.5; the speed test itself was removed in 0.16.0 at the owner's request) |
| T2b | **Several alignments at the same time** (built 20 Nov: speed-test window, button "Several at once …"): the same 16 jobs (prepare the page of one copy, align the same page of another copy onto it) with 1, 2, 4 and 8 helpers from a waiting line; shows the time per number of helpers, the gain against one helper and the longest delay of the page. The owner runs it on his PC and pastes the text; result decides how many helpers V8 uses | **done 20 Nov** (results in §4.5): 4 helpers 3.5 ×, 8 helpers 4.2 ×; default for V8 = half the threads |
| T3 | Marked woodcut files: `Example pages\Melopoiae. Concert of Gods\19. B-Br. White lines marked.jpg` and `19. D-Mu. White lines marked.jpg` (found 15 Nov) — B-Br: vertical (teal), horizontal above Phoebus' head (red), horizontal at the feet (yellow); D-Mu: vertical (yellow) and four short lines at hand height | material for V12 |
| T4 | Melopoiae scans on `D:\Melopoiae. Digitalisate vom Tablet`: one folder per copy, 20 files "NN. [copy].jpg"; not Melopoiae pages: Aktueller Vergleich, D-Mbs Harmoniae super odis Horatii Flacci, germanos, Grantley-Dateien | reference for V12 |
| T6 | For P8: scans of the *Ligurinus* (bound with the *Melopoiae*): the same text pages in two copies that are identical in their original state; later a few test pages with letters changed by hand in Photoshop, without telling me where; check the catalogue of subtle differences in §5.7, especially the music part | after version 1 |
| T7 | For P9: record the demonstration video (screen recording, own voice or captions) | after version 1 |
| T5 | CZ-Pu split run with v1.0 (15 Nov): 163 double pages split, then every file from NK4288 to NK4405 failed with "Cannot open the file because the open options are incorrect" (112 files); NK4406 (a single page) opened fine. Cause unknown: the D: drive was no longer reachable when I tried to inspect the files. To do: inspect NK4287/NK4288 (format, colour mode, profile), then make the script robust | his drive; then me |

### 11.4 Decisions still to be taken

| ID | Question | Needed by |
|----|----------|-----------|
| D1 | ~~Reference copy: confirm the proposal in §4.7~~ **Decided 20 Nov 2026 (owner): yes**, the whole proposal in §4.7, including "old results stay in use until the new ones are ready" | done |
| D2 | Pairs via the reference vs directly aligned on demand (§4.7 "Open") | after V12 results |
| D4 | **Decided 21 Nov (owner):** (1) only the movement is stored (V10); (2) a pair with the reference is shown at once from stored results, any other pair is aligned directly (copy 1 as scanned, copy 2 bent onto it), with the next pages prepared in the background (D2); (3) project in one file `<name>.bookcompare`, results in the folder `<name>.bookcompare results` next to it, old project folders open and "Save" writes the new file; (4) movement map as colours; (5) no neighbour check, only the >30 % warning (V18); (6) B8 dropped: the whole page is always shown; (7) reference copy proposed by Book Compare, confirmed in the Pages view (More > Reference copy …), marked ★ | done |
| D3 | ~~Desktop framework (Electron vs Tauri)~~ **Decided 20 Nov 2026 (owner): Electron.** Reasons given: the alignment can run in separate Node helper programs that are closed and restarted (cures the OpenCV.js leak, no browser memory ceiling for 70 MP double pages); native OpenCV possible later (to be tested); the engine version is fixed per release, so CI tests what the owner runs (Playwright drives Electron); one language (JavaScript) for everything; a Mac version would use the same engine. Cost: installer about 100 MB, somewhat more memory, both negligible next to the scans. Also considered: installed web app from Edge (keeps permission clicks and memory ceiling), Tauri and Wails (system WebView, Rust/Go backend, engine changes with Edge, Safari engine on Mac), Neutralino (too thin), NW.js and Electrobun (nothing over Electron), Qt/Flutter/native (rewrite of the interface) | done |
| D4 | Code-signing certificate for the installer (low hundreds of euros a year) | at release |
| D5 | Grouping design (§5.1) | before P1 |
| D7 | ~~Differences.pdf listed the line above Phoebus' head for D-Mu too~~ **Resolved 15 Nov:** the owner says that was an error in the old Differences.pdf; the line is in B-Br only. His current list is `Mein Artikel\List of Differences.odt` (Dropbox\Melopoiae), which already says so. **That file, not Differences.pdf, is the reference for all checks from now on** | done |
| D6 | What exactly is stored for aligned results (V10) | **done 21 Nov** (D4-1: the movement only; built as described in V10) |

### 11.5 Order from here (17 November 2026)

1. Tests D1–D5 with the extra measurements (a)–(c) (§10) — research only, on Sonnet.
2. Speed test on his PC (V11/T2) — **done 20 Nov**.
3. Engine fixes A1–A5, checked against every earlier check (**done 20 Nov**, with A7; open: A6 ink choice, A8 cap on a mismatched pair).
4. **Owner, 20 Nov: D3 = Electron, D1 = yes. Next built: S10, then the Compare tab uses the new alignment (V2a, V3)** (**both done 20 Nov**; next: V2b box correction by hand, V15 tile settings, V18/V16 shifted-page warning and movement map, then V5), because that is what his research uses at once and it does not depend on the desktop program; the desktop program (V5) follows.
5. Compare tab uses the new alignment (V2a, V3) with box correction (V2b), tile settings (V15), shifted-page warning (V18), movement map (V16).
6. Reference copy (V7, D1), then background alignment, progress bar and stored results (V8–V10).

### 11.6 Earlier order (15 November 2026), kept for the record

1. Photoshop script v1.1 — **done**.
2. Known-differences check: woodcut — **done**; more Melopoiae pairs and the Liber f.19v table (V12) — next, small.
3. Thursday 19 Nov: speed test on his PC (V11/T2).
4. Desktop program (V5), starting with D3.
5. Compare tab uses printed-area detection and tile alignment (V2a, V3).
6. Reference copy (V7, D1), then background alignment, progress bar and stored results (V8–V10).
