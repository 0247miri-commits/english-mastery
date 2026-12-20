// Progress insights (progress-insights.js).  Run: node tests/insights.test.js
'use strict';
const AE = require('../adaptive-engine.js'), PI = require('../progress-insights.js');
let fails = 0; const ok = (c, m) => { console.log(`   ${c ? '✓' : '✗'} ${m}`); if (!c) fails++; };
const add = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const ts = d => Date.parse(d + 'T12:00:00Z');
let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// simulate a reading learner; theta(i) gives true ability on day i
function run(days, theta) {
  const st = AE.init(2, '2027-01-01'), log = [];
  for (let i = 0; i < days; i++) {
    const date = add('2027-01-01', i), cfg = AE.taskConfig(st, 'reading', date), th = theta(i);
    const items = Array.from({ length: 6 }, () => ({ kind: 'mcq', sub: rnd() < .5 ? 'inference' : 'detail', correct: rnd() < Math.min(.97, .25 + .75 / (1 + Math.exp(-1.7 * (th - cfg.level + 0.408)))) }));
    AE.update(st, { skill: 'reading', date, level: cfg.level, items });
    log.push({ skill: 'reading', ts: ts(date), level: cfg.level, items, perf: st.skills.reading.history.at(-1).perf });
  }
  return { st, log, today: add('2027-01-01', days - 1) };
}
console.log('\nCapability');
{
  const fresh = AE.init(2, '2027-01-01');
  ok(!PI.capability('reading', AE.estimate(fresh.skills.reading), 0).known, 'no evidence: no capability claim');
  const { st } = run(30, () => 2);
  const c = PI.capability('reading', AE.estimate(st.skills.reading), st.skills.reading.n);
  ok(c.known && c.band === 'B2', `30 tasks of a B2 reader: capability shown at B2 → "${c.text}"`);
}
console.log('\nDevelopment');
{
  const flat = run(40, () => 2), dFlat = PI.developments('reading', flat.st.skills.reading, flat.log, flat.today, AE);
  ok(!dFlat.some(d => d.kind === 'estimate-up'), 'stable learner: no "estimate rose" claim');
  const grow = run(60, i => i < 25 ? 1.5 : 3), dGrow = PI.developments('reading', grow.st.skills.reading, grow.log, grow.today, AE);
  dGrow.forEach(d => console.log('     ' + d.text));
  ok(dGrow.some(d => d.kind === 'estimate-up'), 'learner who improved a month ago (B1+ → C1): the rise since the estimate stabilized is reported');
  const late = run(50, i => i < 38 ? 1.5 : 3), dLate = PI.developments('reading', late.st.skills.reading, late.log, late.today, AE);
  dLate.forEach(d => console.log('     ' + d.text));
  ok(dLate.some(d => d.kind === 'new-level'), 'learner who improved in the last two weeks: the new task level is reported');
  const drop = run(60, i => i < 30 ? 3 : 1.5), dDrop = PI.developments('reading', drop.st.skills.reading, drop.log, drop.today, AE);
  ok(!dDrop.some(d => d.kind === 'estimate-up' || d.kind === 'new-level'), 'learner whose results got worse: no improvement claimed');
}
console.log('\nNew best & focus');
{
  const T = AE.TARGET.reading, r = (lvl, p, t) => ({ skill: 'reading', level: lvl, perf: p, ts: t });
  const a = r(2, .9, 1), b = r(2.5, .9, 2), c = r(3, .5, 3), d = r(3, .9, 4);
  ok(PI.newBest([a], 'reading', a, T) === null, 'the very first success is not called an improvement');
  ok(PI.newBest([a, b], 'reading', b, T) === 2.5, 'success at a higher level than ever before is reported');
  ok(PI.newBest([a, b, c], 'reading', c, T) === null, 'a higher-level task that was not a success is not reported');
  ok(PI.newBest([a, b, c, d], 'reading', d, T) === 3, 'later success at that level is reported');
  ok(PI.newBest([a, b, d, r(2.5, .9, 5)], 'reading', r(2.5, .9, 5), T) === null, 'success at a lower level than the best is not reported');
  ok(/הסקת מסקנות/.test(PI.taskFocus('reading', { items: [{ correct: false, sub: 'inference' }, { correct: true, sub: 'detail' }] })), 'reading focus names the question type that went wrong');
  ok(PI.taskFocus('reading', { items: [{ correct: true, sub: 'detail' }] }) === null, 'all correct: no focus line');
  ok(/דקדוק/.test(PI.taskFocus('writing', { rubric: { scores: { clarity: 8, grammar: 6, tone: 8 } } })), 'writing focus names the lowest rubric dimension');
  ok(PI.taskFocus('writing', { rubric: { scores: { clarity: 8, grammar: 8 } } }) === null, 'equal scores: no focus line');
  ok(PI.perfOf({ rubric: { scores: { a: 6, b: 8 } } }) === 0.7 && PI.perfOf({ items: [{ correct: true }, { correct: false }] }) === 0.5, 'performance recomputed for old records without "perf"');
}

console.log('\nAchievements');
{
  const st = AE.init(2, '2027-01-01'), today = '2027-02-01';
  const none = PI.achievements({ logs: [], days: [], acquired: 0, skills: st.skills, AE, today });
  ok(none.length >= 10 && none.every(a => !a.earned), 'no data: nothing earned');
  const logs = ['reading', 'vocabulary', 'grammar', 'speaking', 'writing', 'listening'].map((k, i) => ({ skill: k, perf: .9, ts: i, characteristics: { ctx: { category: 'general', kind: 'general' } } }));
  ok(PI.achievements({ logs, days: [], acquired: 0, skills: st.skills, AE, today }).find(a => a.id === 'first-steps').earned, 'a completed task in all six skills: First Steps');
  const weekDays = []; for (let w = 0; w < 4; w++) for (const i of [0, 2, 4]) weekDays.push({ date: add(today, -(w * 7 + i)) });
  const cons = PI.achievements({ logs: [], days: weekDays, acquired: 0, skills: st.skills, AE, today }).find(a => a.id === 'consistent');
  ok(cons.earned, '3 study days in each of 4 weeks: Consistent Learner');
  const gap = weekDays.filter((d, i) => i >= 3);   // one week with no study
  ok(!PI.achievements({ logs: [], days: gap, acquired: 0, skills: st.skills, AE, today }).find(a => a.id === 'consistent').earned, 'a week without study: not yet (progress kept, 3 of 4)');
  ok(PI.achievements({ logs: [], days: [], acquired: 50, skills: st.skills, AE, today }).find(a => a.id === 'vocab-builder').earned, '50 words in productive use: Vocabulary Builder');
  const fails = [{ skill: 'reading', perf: .4, characteristics: { ctx: { category: 'professional' } } }, { skill: 'reading', perf: .4, characteristics: { ctx: { category: 'growth' } } }, { skill: 'reading', perf: .9, characteristics: { ctx: { category: 'general' } } }];
  ok(PI.achievements({ logs: fails, days: [], acquired: 0, skills: st.skills, AE, today }).find(a => a.id === 'reading-explorer').progress.n === 1, 'Reading Explorer counts only successful reading');
  ok(!PI.achievements({ logs, days: [], acquired: 0, skills: st.skills, AE, today }).some(a => a.id.startsWith('progress-') && a.earned), 'skill progress needs evidence of improvement, not activity');
}
console.log(`\n${fails ? fails + ' FAILED' : 'All insight tests passed'}`); process.exit(fails ? 1 : 0);
