// The Mastery Moment (mastery-moments.js).  Run: node tests/mastery-moments.test.js
'use strict';
const MM = require('../mastery-moments.js');
let fails = 0; const ok = (c, m) => { console.log(`   ${c ? '✓' : '✗'} ${m}`); if (!c) fails++; };
const L = MM.LIBRARY, by = c => L.filter(x => x.category === c);
console.log('\nLibrary');
ok(by('english').length >= 25 && by('professional').length >= 50 && by('growth').length >= 50, `size: ${by('english').length} English, ${by('professional').length} professional, ${by('growth').length} growth (total ${L.length})`);
ok(new Set(L.map(x => x.id)).size === L.length, 'ids are unique');
ok(L.every(x => x.id && x.title && x.content && Array.isArray(x.relatedSkills) && x.relatedSkills.length && Array.isArray(x.relatedFields)), 'every item has the required metadata');
const skills = ['reading', 'vocabulary', 'grammar', 'speaking', 'writing', 'listening'];
ok(skills.every(s => by('english').filter(x => x.relatedSkills.includes(s)).length >= 3), 'every skill has at least 3 related English insights');
ok(new Set(L.map(x => x.content)).size === L.length, 'no duplicated content');
console.log('\nSelection');
function run(n, opts) { const hist = [], shown = []; for (let i = 0; i < n; i++) { const it = MM.get({ ...opts, recentIds: hist, turn: i }); shown.push(it); hist.unshift(it.id); hist.splice(24); } return shown; }
const seq = run(200, { skill: 'writing', field: 'Software engineering' });
ok(seq.every((x, i) => i === 0 || x.id !== seq[i - 1].id), 'never the same item twice in a row (200 picks)');
const first30 = seq.slice(0, 24).map(x => x.id); ok(new Set(first30).size === 24, 'no repeats within the first 24 picks (history size)');
const cats = c => seq.filter(x => x.category === c).length;
console.log(`     categories in 200 picks: English ${cats('english')}, professional ${cats('professional')}, growth ${cats('growth')}`);
ok(cats('english') === 67 && cats('growth') === 67 && cats('professional') === 66, 'follows the category cycle (English, professional and growth & motivation, a third each)');
const w = seq.filter(x => x.category === 'english'); ok(w.filter(x => x.relatedSkills.includes('writing')).length / w.length > .4 && w.some(x => !x.relatedSkills.includes('writing')), 'skill-aware but varied: many writing-related insights, not only writing');
const pro = seq.filter(x => x.category === 'professional'); ok(pro.filter(x => x.relatedFields.includes('software')).length > pro.length / 2, 'software learner: software insights preferred in the professional category');
const nurse = run(100, { skill: 'reading', field: 'nursing' }); ok(!nurse.some(x => x.relatedFields.includes('software') && !x.relatedFields.includes('general')), 'other fields: no software-only insights');
for (const [field, dom] of [['מורה בבית ספר', 'education'], ['אחות', 'health'], ['הנהלת חשבונות', 'office']]) {
  ok(MM.domainOf(field) === dom, `"${field}" → ${dom}`);
  const p = run(120, { skill: 'speaking', field }).filter(x => x.category === 'professional');
  ok(p.filter(x => x.relatedFields.includes(dom)).length >= 6 && !p.some(x => !x.relatedFields.includes('general') && !x.relatedFields.includes(dom)), `${dom}: own-field insights shown, no other field's`);
}
const gen = run(120, { skill: 'reading', field: '' }).filter(x => x.category === 'professional');
ok(gen.length && gen.every(x => x.relatedFields.includes('general')), 'no field: only general professional insights');
ok(!!MM.get({}) && !!MM.get({ skill: 'unknown', field: '', recentIds: L.map(x => x.id) }), 'never fails: no arguments, unknown skill, or every item recently shown');
const t0 = process.hrtime.bigint(); for (let i = 0; i < 1000; i++) MM.get({ skill: 'reading', field: 'x', recentIds: first30 }); const ms = Number(process.hrtime.bigint() - t0) / 1e6;
ok(ms / 1000 < 1, `selection is instantaneous (${(ms / 1000).toFixed(3)} ms per pick)`);
console.log(`\n${fails ? fails + ' FAILED' : 'All Mastery Moment tests passed'}`); process.exit(fails ? 1 : 0);
