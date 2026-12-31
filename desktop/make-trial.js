'use strict';
/* Turns this checkout into "Book Compare Trial": a second program that is installed BESIDE Book Compare and never replaces it.
   Used only by .github/workflows/trial.yml on the branch trial-program; the changed files are never committed.
     - its own name, icon, folder, settings (%APPDATA%\Book Compare Trial), taskbar identity and address (ports 8780-8784, so that the normal
       program always finds its own address free)
     - it does not register .bookcompare files: a double-click still opens the normal program
     - no updates: it would otherwise offer to install the normal program
     - the window for opening a project asks for a COPY (0.26.1 and older drop the findings when they save a project)
   Every replacement must be found exactly as often as written here, otherwise the build stops. */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), NAME = 'Book Compare Trial';
const TRIAL = 8, WHAT = 'with marks for a single copy, 30 Dec 2026';      // the number of this trial: change both for every new one
function edit(file, list) {
  const f = path.join(root, file); let s = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  for (const [a, b, n] of list) { const k = s.split(a).length - 1; if (k !== (n || 1)) throw new Error(file + ': "' + a + '" found ' + k + ' times'); s = s.split(a).join(b); }
  fs.writeFileSync(f, s);
}
const P = path.join(__dirname, 'package.json'), p = JSON.parse(fs.readFileSync(P, 'utf8'));
p.name = 'book-compare-trial'; p.productName = NAME; p.version = p.version.replace(/\d+$/, TRIAL);      // (owner, 31 Dec 2026: the last number is that of the trial, 0.26.9 for the 9th)
Object.assign(p.build, { appId: 'io.github.peerpioneer.bookcompare.trial', productName: NAME, artifactName: 'Book-Compare-Trial-Setup.${ext}', publish: null });
delete p.build.fileAssociations;
p.build.files = p.build.files.map(f => f === 'build/icon.ico' ? 'build/icon-trial.ico' : f); p.build.win.icon = 'build/icon-trial.ico'; p.build.nsis.shortcutName = NAME;
fs.writeFileSync(P, JSON.stringify(p, null, 2));
edit('desktop/main.js', [
  ["setAppUserModelId('io.github.peerpioneer.bookcompare')", "setAppUserModelId('io.github.peerpioneer.bookcompare.trial')"],
  ['const PORTS = [8790, 8791, 8792, 8793, 8794];', 'const PORTS = [8780, 8781, 8782, 8783, 8784];'],
  ['if (updater || !app.isPackaged) return updater;', 'return null;                                            // (the trial does not update itself)'],
  ["title: 'Book Compare'", "title: '" + NAME + "'", 2], ["showErrorBox('Book Compare'", "showErrorBox('" + NAME + "'"],
  ["'build', 'icon.ico'", "'build', 'icon-trial.ico'"], ['    out.ok = out.ok && out.updater && out.updateConfig;\n', '']
]);
edit('desktop/server.js', [["'Book Compare: open a project'", "'" + NAME + ": open a COPY of a project'"]]);
edit('desktop/build/installer.nsh', [['"Where should Book Compare appear?"', '"Where should ' + NAME + ' appear?"'], ['"Book Compare can be started', '"' + NAME + ' can be started'], ['"Add Book Compare to', '"Add ' + NAME + ' to'], ['"Put a Book Compare icon', '"Put a ' + NAME + ' icon']]);
edit('app/index.html', [['<title>Book Compare</title>', '<title>' + NAME + '</title>']]);
edit('app/js/workspace.js', [
  ["    if (!DESKTOP) return updInfo;\n    updInfo.state = 'checking';", "    updInfo.state = 'newest'; updInfo.latest = DESKTOP; if (DESKTOP) return updInfo;"],
  ["'You have the newest version of Book Compare (' + DESKTOP + ').'", "'This is the trial. It does not update itself.'"], ["'This is the newest version.'", "'This is the trial. It does not update itself.'"],
  ["' (desktop program for Windows)'", "' · TRIAL " + TRIAL + ' ' + WHAT + "'"]
]);
console.log('ready to build ' + NAME);
