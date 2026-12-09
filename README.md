# Book Compare
Do you work with books? Do you want to compare them? Boy, do I have good news for you. Use Book Compare to compare books.
Book compare is based on Image Compare but has a few added features and modifications that makes it more suitable for comparing entire books with each other.
This is still very much a work in progress.

## Download (Windows)
**https://github.com/PeerPioneer/Book-Compare/releases/latest**: download `Book-Compare-Setup-x.y.z.exe` and run it. The installer asks where to install Book Compare and whether it should appear in the Start menu and on the Desktop. Book Compare then opens in its own window. It reads your scan folders itself (only ever reads them; nothing is uploaded), remembers them across restarts and saves the project as one file (`<name>.bookcompare`; double-click it to open it). When a newer version is on the download page, the program offers to install it with one click. Windows may warn about an "unknown publisher" (the installer is not signed yet): "More info", then "Run anyway".

## Try it in your browser
**https://peerpioneer.github.io/Book-Compare/**: the same Book Compare, always up to date with this repository (the website is only renewed after all automatic tests have passed). Nothing is uploaded. In Edge or Chrome you can choose your scan folders and save the project as a file; Firefox cannot hand a folder to a web page, so there you pick the files of a folder instead and keep the project as a downloaded file. For full comfort use the desktop program.

## How to cite
If you use Book Compare in your research, please cite it, and please also cite **Image Compare**, on which it is based. On this page, the button "Cite this repository" (right-hand column) gives both in the usual formats (APA, BibTeX); the information comes from the file `CITATION.cff`.

Book Compare: Schiefelbein, Torge. *Book Compare* (software). https://github.com/PeerPioneer/Book-Compare

Image Compare: Sridhar, Prasanna, Abhishek Dutta and Andrew Zisserman (2021). *Image Compare* (software), Visual Geometry Group (VGG), University of Oxford. https://www.robots.ox.ac.uk/~vgg/software/image-compare/

Book Compare is a modification of Image Compare and is distributed under the same BSD 2-Clause licence (see `LICENSE`). A version number, a year and a DOI will be added with the first release.

## What is in this repository
- `PLAN.md` (the plan for Book Compare, in plain language), `CITATION.cff` (how to cite it).
- `desktop/`: the desktop program (Electron): `main.js` (the window, the Windows folder, Open and Save windows, a double-clicked project file), `server.js` (reads the scan folders and writes only the project file (since 0.12.0 with the stored alignments inside it), never in a folder that holds pictures, reachable only from Book Compare on the same computer), `build/installer.nsh` (the installer's Shortcuts page). GitHub builds and tests the installer and publishes each new version on the Releases page (`.github/workflows/desktop.yml`). `START-HERE.txt`: how to install and start.
- `app/`: the working two-image app (open `app/index.html` in Edge or Firefox; works offline). Contrast and black-and-white were removed after tests showed no benefit for alignment.
- **Whole-book workspace** (start screen: Continue / Open project … / New project; code in `app/js/workspace.js` and `workspace.css`): add each copy as a folder of scans (JPG, PNG or TIFF; TIFF scans are decoded by `app/js/tiff.js` and `tiff-worker.js`), see all copies side by side (columns = copies, rows = page positions), fix the page order by hand (delete files - one, or a whole range with Shift -, add files from another folder, pagination or foliation, move copies by dragging their headings, change the column widths), save the project as one file (reopening needs one permission click, not one folder choice per copy), and open a chosen pair of pages in the **Compare tab** (`app/js/compare-tab.js`): the two pages are aligned automatically; on the left a narrow rail holds copy 1 and copy 2 (resting the pointer on one, or a click, opens the list of all copies beside the rail; keys , and . for the next copy as copy 2) and three icons with their words, View, Alignment and Pages, each opening its menu beside the rail (one at a time, its width can be dragged): the views (the chosen one highlighted; its options under it; "Zoom and move all panels together"), "Alignment of this page", and the list of pages with a search box; the page navigation (previous/next page) is pinned at the bottom (a small card when no menu is open). The names of the two copies stand as short names of up to eight letters in the coloured squares of the rail (set by clicking the small name in a copy's heading in the Pages tab; empty: the first eight letters). A double-click on the picture zooms in on that place (Shift + double-click: out); a menu opened with a click stays and takes its room from the pictures, which slide aside (since 0.24.0); resting the pointer on a rail icon opens its menu over the left edge of the pictures for a moment (they do not move) and it closes again when the pointer leaves it; resting on the strip of the folded panel brings it out the same way. ‹ › at the top of the picture (keys N, Shift+N) go from one outline of a place that moved on its own to the next, zooming in on it. Copy 2 can be laid on copy 1 in five ways (Alignment menu, for all pages, switched without aligning again). For any print: **All tiles** (standard), **Smooth bending** (only the paper's smooth bending is taken out, so a word or note that moved on its own shows doubled) and **Whole page only** (as the older Perspective view). For music printed in two impressions (staff lines in one, notes, text and everything else in the other; a sub-menu with a segmented control, folded when the program starts): **Staff lines first** (the staff lines are laid on each other and each staff is bent only as a whole, so the lines stay straight and a note or word that stands differently on its staff shows doubled; research/js/staff_field.js) and **Notes and text first** (the notes and the text are laid on each other, measured without the staff lines, with only the paper's gentle bending taken out, so the staff lines show doubled where the staff impression sits differently and moved notes or words are outlined; research/js/notes_field.js); green dashed outlines mark the places the fine alignment moved on their own (research/js/smooth_field.js); exported pictures carry their file name, the names and colours of the copies and the ways of aligning in the file (and, on request, in a white strip under the picture; `app/js/export-meta.js`); the keys Page Up / Page Down go through the book (the "?" in the top bar lists all keys). Pages can be **flagged** (right mouse button on a page in the page list, or the key F; six colours, saved in the project, filter in the page list), and a thin **book map** along the bottom edge shows the whole book at a glance (flags, pages a copy lacks, the page on screen; hover for a small picture, click to jump). **Annotations** (circle, rectangle, text note with a comment, six colours, saved in the project, shown on every pairing of the page) can be drawn on the superimposed picture (pen button in its zoom column). Page matching is still manual. A **reference copy** (★ in its heading; chosen in the window that the Compare tab shows when there is none, or with the right mouse button on a page) is the copy the others are compared with; in the desktop program the other copies can be **aligned onto it in the background** (`app/js/background-align.js`; button in the Pages tab, progress at the top after the project name, pause on a page with more than 30 % unmatched ink; ⋮ → "Alignment report …" writes a file with the numbers of every stored page and pictures of the worst ones, `app/js/alignment-report.js`; in the desktop program the run can be an "Overnight check" that does not stop, keeps the computer awake and writes that report into a chosen folder at the end) and only the movement of each page is stored, inside the project file (since 0.14.0 for every pair that has been aligned, not only pairs with the reference) (`app/js/results-store.js`, file format in `app/js/project-pack.js`; the website stores the pages it aligns there too), so a comparison with the reference opens in about a second. The Compare tab also has **tile settings** per page, a **movement map**, the **printed area corrected by hand** (`app/js/compare-box.js`, four free corners), **Paper …** (a copy's paper whiter) and, in its help, a note on what the comparison cannot show. "Continue" on the start screen opens the last project in the tab that was open last (the Compare tab with the pair and the page that were open, or the Pages tab); changes are saved automatically (Ctrl+S saves at once). "Pictures in the grid" shows a small picture in every cell. The left panel and the two small panels on the right fold with a slim strip along their edge; the left panel's width can be dragged. The font is Jost (SIL Open Font License). **Try the examples** (start screen) opens a small project of example pages that come with Book Compare (`app/js/examples.js`: a welcome page, Toggle, the movement map, side by side, a bent page, the whole book in the Pages view; each with a "Try it" button in the note in the left panel); comparing two single pictures the way Image Compare did is gone. Scan folders are only ever read. Tests: `tests/workspace/`.
- `research/`: the alignment engine (`research/js/`, built into `app/js/align-worker.js`), the checks against known differences and notes on how the alignment was worked out - start with `research/README.md` and `research/FINDINGS.md`.
No scan images are included. The folder `research/` has no licence chosen yet; the rest remains under the original BSD 2-Clause licence.



# Image Compare
Image Compare is a lightweight, standalone and offline application to visually compare two images and highlight their differences. This application can be used in desktop computers and mobile phones without requiring installation as it runs entires in a web browser. Image Compare is an open source software developed and maintained by the [VGG Oxford](https://www.robots.ox.ac.uk/~vgg/).

More details about Image Compare software application is available in the following websites:
 - https://www.robots.ox.ac.uk/~vgg/software/image-compare/
 - https://vgg.gitlab.io/image-compare/ (mirror)

The latest version of Image Compare software application is available at: https://www.robots.ox.ac.uk/~vgg/software/image-compare/app/latest/

## Features
 - Offline : Can be used without an active internet connection.
 - Open Source : Complete freedom to use this application or modify its source code.
 - Standalone : No installation is required as the application runs entirely in a web browser.
 - Visualisations : Several ways to visualise the similarity and difference between images.
 - Light Weight : The full application is less than 2Mb in size and therefore is faster to load and easier to share.
 - Advanced Mode : Choose geometric transformation (e.g. similarity, affine, thin-plate spline, etc.)

## Use Cases
See https://www.robots.ox.ac.uk/~vgg/software/image-compare/#usecases which shows the application of Image Compare software for the following:
 - Art Restoration : Identify the changes caused by art restoration process
 - Digital Collation : Compare different editions of the same book and identify variants
 - Photograph : Identify alteration in digital photographs
 - Satellite : Identify changes in satellite imagery
 - Music : Identify variants in music sheet

## About
Image Compare software application is developed and maintained by Prasanna Sridhar, Abhishek Dutta and Andrew Zisserman.

Development and maintenance of the Image Compare software has been supported by the [VisualAI](https://gtr.ukri.org/projects?ref=EP%2FT028572%2F1) research grant.

Contact [Prasanna Sridhar](removeme-prasanna@robots.ox.ac.uk) for any queries or feedback related to this software application.
