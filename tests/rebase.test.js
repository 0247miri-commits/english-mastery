// AE.rebase: changing the selected level keeps the evidence.  Run: node tests/rebase.test.js
'use strict';
const AE = require('../adaptive-engine.js');
let fails = 0; const ok = (c, m) => { console.log(`   ${c ? '✓' : '✗'} ${m}`); if (!c) fails++; };
const add = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
// a learner whose true reading ability is 3 (C1), started at B2 (=2), after n reading tasks
function trained(n, trueTheta = 3) {
  const st = AE.init(2, '2027-01-01'); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const date = add('2027-01-01', i); const cfg = AE.taskConfig(st, 'reading', date);
    const items = Array.from({ length: 6 }, () => { const p = 0.25 + 0.75 / (1 + Math.exp(-1.7 * (trueTheta - cfg.level))); return { kind: 'mcq', sub: 'comprehension', correct: rnd() < Math.min(0.97, p) }; });
    AE.update(st, { skill: 'reading', date, level: cfg.level, items });
  }
  return st;
}
const m = (st, k = 'reading') => AE.estimate(st.skills[k]);
console.log('\nRebase (level change in settings)');
{
  const fresh = AE.init(2, '2027-01-01'); const b = m(fresh, 'writing'); AE.rebase(fresh, 1, '2027-01-02'); const a = m(fresh, 'writing');
  console.log(`     no evidence: ${b.mean.toFixed(2)} → ${a.mean.toFixed(2)} (sd ${b.sd.toFixed(2)} → ${a.sd.toFixed(2)})`);
  ok(Math.abs(a.mean - 1.5) < 0.1, 'no evidence: the estimate moves halfway (two equal pieces of evidence)');
  const st = trained(25), before = m(st), sdBefore = before.sd, hist = st.skills.reading.history.length;
  AE.rebase(st, 1, '2027-02-01'); const after = m(st);
  console.log(`     25 tasks of evidence (true C1): ${before.mean.toFixed(2)} → ${after.mean.toFixed(2)} (sd ${sdBefore.toFixed(2)} → ${after.sd.toFixed(2)})`);
  ok(before.mean - after.mean < 0.2, 'strong evidence: choosing a much lower level moves the estimate only a little');
  ok(after.sd >= sdBefore - 1e-3, 'uncertainty is not reduced by the self-report');
  ok(st.skills.reading.history.length === hist && st.skills.reading.n > 0, 'history and evidence count are kept');
  ok(st.skills.reading.status === 'calibrating', 'skill re-enters rapid calibration');
  ok(st.rebases.length === 1 && st.rebases[0].skills.reading.meanBefore > 2.2, 'the change is logged with before/after values');
  // recovery: after rebasing down, the next tasks bring it back up
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let k = 0;
  for (; k < 30 && m(st).mean < before.mean - 0.1; k++) { const date = add('2027-02-02', k); const cfg = AE.taskConfig(st, 'reading', date);
    AE.update(st, { skill: 'reading', date, level: cfg.level, items: Array.from({ length: 6 }, () => ({ kind: 'mcq', sub: 'comprehension', correct: rnd() < Math.min(0.97, 0.25 + 0.75 / (1 + Math.exp(-1.7 * (3 - cfg.level)))) })) }); }
  console.log(`     tasks needed to return within 0.1 of the previous estimate: ${k}`);
  ok(k <= 6, 'new results correct the estimate quickly');
}
console.log(`\n${fails ? fails + ' FAILED' : 'All rebase tests passed'}`); process.exit(fails ? 1 : 0);
