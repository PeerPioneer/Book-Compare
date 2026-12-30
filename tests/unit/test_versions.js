// The versions of a page from its differences (app/js/versions.js, without the screen).   node tests/unit/test_versions.js
// The groups of the Liber pages are those of the owner's dissertation (pp. 208, 217-220), shortened to a few copies.
'use strict';
const V = require('../../app/js/versions.js'); let fail = 0; const ok = (c, t, x) => { console.log((c ? '  ok   ' : '  FAILED ') + t + (c ? '' : ': ' + JSON.stringify(x))); if (!c) fail++; };
const ids = [1, 2, 3, 4, 5, 6], F = (g, o) => Object.assign({ id: 'x', place: '', note: '', r: {}, g: Object.fromEntries(g.split('').map((c, i) => [ids[i], c]).filter(p => p[1] !== ' ')) }, o), S = r => r.states.map(s => s.name + (s.n ? '(' + s.n + ')' : '') + '=' + s.ids.join('')).join(' ');
let r = V.suggest([F('AABBBB', { old: 'A' })], ids, 3); ok(S(r) === 'B(1)=12 A(2)=3456', 'two versions; A has the reference copy', S(r));
r = V.suggest([F('AABBBB')], ids, 3); ok(S(r) === 'B=12 A=3456' && !r.known, 'nothing said about earlier: no numbers', S(r));
r = V.suggest([F('AABBBB'), F('AAAABB', { old: 'A' })], ids, 5); ok(S(r) === 'B(1)=12 C(2)=34 A(3)=56' && !r.loose && !r.back.length, 'f. 197r: two corrections at different places, one change each: B (1), C (2), A (3)', S(r));
r = V.suggest([F('BBAAAA', { old: 'B' }), F('BBAAAA'), F('BBAAAA'), F('BBAAAA'), F('BBAAAA'), F('AAAABB')], ids, 5); ok(S(r) === 'B(1)=12 A\u2082(2)=34 A\u2081(3)=56', 'f. 21r: five changes at once, then one: B (1), A\u2082 (2), A\u2081 (3)', S(r));
r = V.suggest([F('AABBCC', { old: 'A' })], ids, 3); ok(S(r) === 'B(1)=12 A(2)=34 C(2)=56' && r.loose, 'f. 179r: one place with three readings: the order of the later two stays open, both (2)', S(r));
r = V.suggest([F('AABBBB', { old: 'A' }), F('AB?B B')], ids, 3); ok(r.states.length === 3 && r.open.join() === '' && r.states.some(s => s.ids.join('') === '3456'), 'a copy that cannot be told, or is not recorded at one place, joins the version it agrees with', [S(r), r.open]);
r = V.suggest([F('AABBBB', { old: 'A' }), F('AABB??'), F('AAABAA')], ids, 3); ok(S(r) === 'B(1)=12 A\u2081(2)=356 A\u2082(3)=4', 'copies with one place open go where the other places agree', S(r));
r = V.suggest([F('AABB  '), F('CCCD??')], ids, 1); ok(r.open.join() === '5,6', 'too little recorded: not placed', [S(r), r.open]);
r = V.suggest([F('AABBBB', { old: 'A' }), F('AAAABB'), F('ABABAB')], ids, 5); ok(r.back.length > 0, 'a reading that comes back is named', r);
r = V.suggest([F('AABBBB', { old: 'A' }), F('BBB  B', { own: { 4: { k: 'S', r: 'pum' }, 5: { k: 'N', r: 'tum' } } }), Object.assign(F(''), { kind: 'drift', d: { 1: 3, 2: 1 }, s: {} })], ids, 5); ok(S(r) === 'B(1)=12 A(2)=3456' && !r.open.length, 'altered later, origin not known, and types that drift: they do not count, the copies stay in the group of their other places (f. 25v)', S(r));
r = V.suggest([F('AABBBB', { old: 'A' }), F('AAAAA ', { own: { 6: { k: 'U', r: 'lis' } } })], ids, 3); ok(S(r) === 'B(1)=12 A(2)=345 (3)=6' && r.states[2].solo && r.states[2].sig.join() === 'B,#6', 'only in this copy, printed: a version of its own without a letter', S(r));
r = V.suggest([F('AABBBB', { old: 'A' }), F('AAAAA ', { own: { 6: { k: 'U', r: 'lis' } }, old: '#6' })], ids, 3); ok(r.against.length === 1, 'the reading of a single copy can be called the earlier one', S(r));
r = V.suggest([F(' BBBBB', { own: { 1: { k: 'U', r: 'a' } } })], ids, 1); ok(r.states.length === 2 && r.states.filter(s => s.solo).map(s => s.ids.join()).join() === '1', 'one difference, one copy against all others: two versions', S(r));
r = V.suggest([F(' BBBBB', { own: { 1: { k: 'R', r: '' } } })], ids, 1); ok(r.states.length <= 1, 'erased in one copy: no version of its own', S(r));
r = V.suggest([F('AABBBB', { old: 'A' }), F('AABBBB', { old: 'B' })], ids, 5); ok(r.against.length === 1, 'two differences that contradict each other about earlier are named', r.against);
ok(V.inLine([{ kind: 'drift', d: { 1: 4, 2: 0, 3: 8 } }, { kind: 'drift', d: { 1: 1, 2: 0, 3: 10 } }], [1, 2, 3, 4]).map(c => c.id).join() === '2,1,3,4', 'the copies of a version by the average drift; not measured: last');
if (fail) { console.log(fail + ' FAILED'); process.exit(1); } console.log('VERSIONS CHECK OK');
