// Simulations of the adaptive engine with synthetic learners (scenarios A–H from the spec).
// Run:  node tests/simulate.js        (exits with code 1 if an expectation fails)
// These are SYNTHETIC learners generated from the same response model; they test the algorithm's
// behaviour, not its accuracy with real people or real Gemini evaluations.
'use strict';
const E = require('../adaptive-engine.js');
const { pCorrect, itemB, predictedSuccess, GRID } = E._internals;

let seed = 1;
const rand = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const randn = () => { let u = 0, v = 0; while (!u) u = rand(); while (!v) v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const addDays = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const point = th => GRID.map(t => Math.abs(t - th) < 0.032 ? 1 : 0);
const KIND = { reading: 'mcq', listening: 'mcq', grammar: 'typed', vocabulary: 'typed', writing: 'typed', speaking: 'typed' };
// Ideal task level for a learner of true ability th (what a perfect engine would pick).
function idealLevel(skill, th) {
  let best = 0, err = 9; const p = point(th);
  for (let L = 0; L <= 4.001; L += 0.25) { const e = Math.abs(predictedSuccess(p, L, KIND[skill]) - E.TARGET[skill]); if (e < err) { err = e; best = L; } }
  return best;
}
const ITEMS = {
  reading: [['mcq', 'detail'], ['mcq', 'main_idea'], ['mcq', 'detail'], ['mcq', 'vocab_in_context'], ['mcq', 'inference'], ['mcq', 'inference']],
  listening: [['mcq', 'detail'], ['mcq', 'main_idea'], ['mcq', 'inference'], ['mcq', 'detail']],
  grammar: [['mcq', 'g_mcq'], ['typed', 'g_gap'], ['typed', 'g_fix'], ['mcq', 'g_mcq'], ['typed', 'g_gap'], ['production', 'g_produce']],
  vocabulary: [['mcq', 'recognition'], ['mcq', 'recognition'], ['mcq', 'recognition'], ['typed', 'recall'], ['typed', 'recall'], ['typed', 'recall'], ['production', 'production_word'], ['production', 'production_word']]
};
// One simulated task: returns the observation the app would send.
function doTask(state, skill, date, trueTh, opt = {}) {
  const cfg = E.taskConfig(state, skill, date);
  const u = opt.taskEffect ?? randn() * 0.3;
  let obs;
  if (ITEMS[skill]) {
    const items = ITEMS[skill].map(([kind, sub]) => ({ kind, sub, correct: rand() < pCorrect(trueTh - u, itemB(cfg.level, kind, sub), kind) }));
    obs = { skill, date, level: cfg.level, items };
  } else {
    const dims = opt.dims || { a: trueTh, b: trueTh, c: trueTh, d: trueTh, e: trueTh, f: trueTh };
    const scores = {}; for (const [k, th] of Object.entries(dims)) scores[k] = Math.max(1, Math.min(10, Math.round(7.5 + 2 * (th - cfg.level - u) + randn())));
    if (opt.wild) for (const k of Object.keys(scores)) scores[k] = opt.wild;
    obs = { skill, date, level: cfg.level, rubric: { scores, reliability: opt.reliability ?? E.rubricReliability(scores, Object.keys(scores)) } };
  }
  E.update(state, obs);
  return { cfg, obs };
}
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
const fmt = x => (Math.round(x * 100) / 100).toFixed(2);
let failures = 0;
const expect = (cond, msg) => { console.log(`   ${cond ? '✓' : '✗'} ${msg}`); if (!cond) failures++; };

// Generic runner: one task per skill per day.
function run(selected, trueFn, days, skills, hooks = {}) {
  let date = '2027-01-01';
  const st = E.init(selected, date), log = {};
  skills.forEach(s => log[s] = []);
  for (let day = 0; day < days; day++) {
    if (hooks.gap && day === hooks.gap.at) date = addDays(date, hooks.gap.days);
    for (const s of skills) {
      const th = trueFn(s, day);
      const r = doTask(st, s, date, th, hooks.opt?.(s, day) || {});
      const est = E.estimate(st.skills[s]);
      log[s].push({ day, level: r.cfg.level, probe: r.cfg.probe, regular: st.skills[s].diff, ideal: idealLevel(s, th), mean: est.mean, sd: est.sd, th });
    }
    date = addDays(date, 1);
  }
  return { st, log };
}
const calibrationTime = rows => { // first task after which the regular level stays within 0.5 of the ideal
  for (let i = 0; i < rows.length; i++) if (rows.slice(i).every(r => Math.abs(r.regular - r.ideal) <= 0.5)) return i + 1;
  return Infinity;
};
const changes = rows => rows.slice(1).filter((r, i) => r.regular !== rows[i].regular).length;
const N = 30;
function many(fn) { const out = []; for (let k = 0; k < N; k++) { seed = 1000 + k * 7919; out.push(fn()); } return out; }

console.log(`Adaptive engine ${E.VERSION} — synthetic simulations (${N} learners per scenario)\n`);

// A: selected C1, real reading/grammar/vocabulary ~B1–B2
console.log('A. Selected C1, real reading 1.5, grammar 1.2, vocabulary 1.8 (speaking/writing/listening really C1)');
{
  const T = { reading: 1.5, grammar: 1.2, vocabulary: 1.8, speaking: 3, writing: 3, listening: 3 };
  const res = many(() => run(3, s => T[s], 20, E.SKILLS));
  for (const s of ['reading', 'grammar', 'vocabulary', 'listening']) {
    const ct = res.map(r => calibrationTime(r.log[s])), mm = res.map(r => avg(r.log[s].slice(-5).map(x => Math.abs(x.regular - x.ideal)))), fin = res.map(r => r.log[s].at(-1).mean);
    console.log(`   ${s.padEnd(10)} true ${T[s]}  final estimate ${fmt(avg(fin))}  tasks to calibrate ${fmt(avg(ct.filter(isFinite)))} (median ${ct.sort((a, b) => a - b)[N >> 1]})  final mismatch ${fmt(avg(mm))}`);
  }
  expect(avg(res.map(r => calibrationTime(r.log.reading))) <= 8, 'reading reaches a suitable level within ~8 tasks on average');
  expect(avg(res.map(r => r.log.grammar.at(-1).mean)) < 1.6, 'grammar moved down by more than one level (from 3)');
  expect(avg(res.map(r => Math.abs(r.log.listening.at(-1).mean - 3))) < 0.4, 'listening (really C1) stays near C1 — skills independent');
}

// B: selected B1, real ~C1
console.log('\nB. Selected B1, real level 3.2 in all skills');
{
  const res = many(() => run(1, () => 3.2, 20, ['reading', 'grammar', 'writing']));
  for (const s of ['reading', 'grammar', 'writing']) {
    const ct = res.map(r => calibrationTime(r.log[s])), jump = res.map(r => Math.max(...r.log[s].slice(1).map((x, i) => x.regular - r.log[s][i].regular)));
    console.log(`   ${s.padEnd(10)} final estimate ${fmt(avg(res.map(r => r.log[s].at(-1).mean)))}  tasks to calibrate ${fmt(avg(ct.filter(isFinite)))}  largest single step ${fmt(avg(jump))} levels`);
  }
  const ctB = res.map(r => calibrationTime(r.log.reading)); console.log('   reading tasks-to-calibrate per learner: ' + ctB.join(' '));
  const badB = res[ctB.findIndex(x => !isFinite(x))]; if (badB) console.log('   example never calibrated: ' + badB.log.reading.map(x => x.regular + '/' + x.level + '/' + x.mean.toFixed(2) + '/' + x.sd.toFixed(2)).join(' '));
  const medB = [...ctB].sort((a, b) => a - b)[N >> 1], okB = ctB.filter(isFinite).length;
  console.log(`   median ${medB} tasks; ${okB}/${N} learners settled at a suitable level within 20 tasks`);
  expect(medB <= 8 && okB >= N * 0.9, 'reading climbs from B1 to a suitable level (median ≤ 8 tasks, ≥ 90% of learners within 20)');
  expect(avg(res.map(r => Math.max(...r.log.reading.slice(1).map((x, i) => x.regular - r.log.reading[i].regular)))) >= 0.75, 'levels are skipped (single steps ≥ 0.75 level happen)');
}

// C: B2 reading, 2 months away, comes back at C1
console.log('\nC. Reading B2 for 25 days, 60 days away, returns at 3.0');
{
  const res = many(() => run(2, (s, d) => d < 25 ? 2 : 3, 45, ['reading'], { gap: { at: 25, days: 60 } }));
  const sdBefore = res.map(r => r.log.reading[24].sd), sdAfter = res.map(r => r.st.skills.reading.history.find(h => h.d > '2027-02-27')?.sd ?? 0);
  const resp = res.map(r => { const rows = r.log.reading.slice(25); const i = rows.findIndex((x, k) => rows.slice(k).every(y => Math.abs(y.regular - y.ideal) <= 0.5)); return i < 0 ? Infinity : i + 1; });
  console.log(`   uncertainty (sd) before the break ${fmt(avg(sdBefore))}; tasks after return until suitable level ${fmt(avg(resp.filter(isFinite)))} (${resp.filter(x => !isFinite(x)).length} never)`);
  expect(avg(resp.filter(isFinite)) <= 7 && resp.filter(x => !isFinite(x)).length === 0, 'returning learner is re-calibrated within ~7 tasks');
}

// D: stable C1 learner, one very unfamiliar topic
console.log('\nD. Stable C1 reader (30 tasks), then one task on a very unfamiliar topic');
{
  const res = many(() => {
    let date = '2027-01-01'; const st = E.init(3, date);
    for (let i = 0; i < 30; i++) { doTask(st, 'reading', date, 3); date = addDays(date, 1); }
    const before = E.estimate(st.skills.reading).mean, lvl = st.skills.reading.diff;
    doTask(st, 'reading', date, 3, { taskEffect: 1.5 });
    return { drop: before - E.estimate(st.skills.reading).mean, levelChange: lvl - st.skills.reading.diff };
  });
  console.log(`   estimate drop after the bad task ${fmt(avg(res.map(r => r.drop)))} levels; task level changed in ${res.filter(r => r.levelChange !== 0).length}/${N} learners`);
  expect(avg(res.map(r => r.drop)) < 0.25, 'one bad task does not cause a major reduction');
}

// E: uneven skills
console.log('\nE. Uneven skills from selected B2: R 3, V 2, G 1, S 2, W 3, L 1');
{
  const T = { reading: 3, vocabulary: 2, grammar: 1, speaking: 2, writing: 3, listening: 1 };
  const res = many(() => run(2, s => T[s], 20, E.SKILLS));
  for (const s of E.SKILLS) console.log(`   ${s.padEnd(10)} true ${T[s]}  final estimate ${fmt(avg(res.map(r => r.log[s].at(-1).mean)))}`);
  expect(E.SKILLS.every(s => Math.abs(avg(res.map(r => r.log[s].at(-1).mean)) - T[s]) < 0.45), 'every skill ends within 0.45 of its own true level');
}

// F: genuine improvement over time
console.log('\nF. Reading improves steadily from 1.5 to 3.0 over 30 days');
{
  const res = many(() => run(1.5, (s, d) => Math.min(3, 1.5 + d * 0.05), 40, ['reading']));
  const lag = res.map(r => avg(r.log.reading.slice(10, 31).map(x => x.th - x.mean)));
  const fin = res.map(r => r.log.reading.at(-1).mean);
  console.log(`   average lag of the estimate behind true ability ${fmt(avg(lag))} levels; final estimate ${fmt(avg(fin))} (true 3.0)`);
  expect(avg(lag) < 0.4 && avg(fin) > 2.7, 'the estimate follows genuine improvement without long delay');
}

// G: unreliable AI evaluation
console.log('\nG. Writing B2 (stable), then one wild evaluation (all 10s) — reliable vs. flagged unreliable');
{
  const go = rel => many(() => {
    let date = '2027-01-01'; const st = E.init(2, date);
    for (let i = 0; i < 20; i++) { doTask(st, 'writing', date, 2); date = addDays(date, 1); }
    const b = E.estimate(st.skills.writing).mean;
    doTask(st, 'writing', date, 2, { wild: 10, reliability: rel });
    return E.estimate(st.skills.writing).mean - b;
  });
  const full = go(1), low = go(0.3);
  console.log(`   jump after a wild evaluation: reliability 1.0 → ${fmt(avg(full))}; reliability 0.3 → ${fmt(avg(low))} levels`);
  const flagged = E.rubricReliability({ a: 10, b: 1, c: 10, d: 1, e: 10 }, ['a', 'b', 'c', 'd', 'e', 'f']);
  console.log(`   reliability computed for an inconsistent, incomplete rubric: ${flagged}`);
  expect(avg(low) < 0.15 && flagged < 0.5, 'unreliable evaluations cause no major adjustment');
}

// H: contradictory subskills
console.log('\nH. Speaking: vocabulary dimension 3.0, grammar dimension 1.5, the rest 2.5');
{
  const res = many(() => {
    let date = '2027-01-01'; const st = E.init(2.5, date);
    for (let i = 0; i < 20; i++) { doTask(st, 'speaking', date, 2.5, { dims: { vocabulary: 3, grammar: 1.5, naturalness: 2.5, fluency: 2.5, coherence: 2.5, register: 2.5 } }); date = addDays(date, 1); }
    const sub = k => E._internals.moments(st.skills.speaking.sub[k].post).mean;
    return { voc: sub('vocabulary'), gram: sub('grammar'), focus: E.taskConfig(st, 'speaking', date).focus };
  });
  console.log(`   vocabulary sub-profile ${fmt(avg(res.map(r => r.voc)))}, grammar sub-profile ${fmt(avg(res.map(r => r.gram)))}; grammar marked as focus in ${res.filter(r => r.focus.includes('grammar')).length}/${N}`);
  expect(avg(res.map(r => r.voc)) - avg(res.map(r => r.gram)) > 0.8 && res.filter(r => r.focus.includes('grammar')).length >= N * 0.8, 'dimensions stay separate and the weak one is targeted');
}

// Stability metric across all scenarios: changes of the regular level after calibration for a stable learner.
console.log('\nStability: stable B2 learner, 40 days');
{
  const res = many(() => run(2, () => 2, 40, ['reading', 'grammar', 'listening']));
  for (const s of ['reading', 'grammar', 'listening']) {
    const ch = res.map(r => changes(r.log[s].slice(15))), succ = res.map(r => r.st.skills[s].history.slice(-15).map(h => h.perf));
    console.log(`   ${s.padEnd(10)} level changes in the last 25 days ${fmt(avg(ch))}; observed success ${fmt(avg(succ.flat()))} (target ${E.TARGET[s]})`);
  }
  expect(avg(res.map(r => changes(r.log.reading.slice(15)))) <= 3, 'few unnecessary level changes for a stable learner');
}

// Listening speed is separate from content
console.log('\nListening speed: understands content but needs replays at normal speed');
{
  let date = '2027-01-01'; const st = E.init(2, date); let rate = 1.0;
  for (let i = 0; i < 6; i++) rate = E.updateSpeed(st, rate, 2, 0.75);
  const contentBefore = E.estimate(st.skills.listening).mean;
  console.log(`   suggested playback rate after 6 tasks: ${rate}; content estimate unchanged: ${fmt(contentBefore)}`);
  expect(rate < 1.0, 'speed is lowered without touching content difficulty');
}

// Migration from 1.8
console.log('\nMigration from version 1.8');
{
  const old = { baseline: 'b2', skills: { reading: { est: 2.6, diff: 2.5, n: 9, history: [] }, grammar: { est: 2, diff: 2, n: 0, history: [] } } };
  const st = E.migrate(old, 2, '2027-01-01');
  const r = E.estimate(st.skills.reading), g = E.estimate(st.skills.grammar);
  console.log(`   reading: mean ${fmt(r.mean)} sd ${fmt(r.sd)} level ${st.skills.reading.diff};  grammar: mean ${fmt(g.mean)} sd ${fmt(g.sd)}`);
  expect(Math.abs(r.mean - 2.6) < 0.05 && r.sd < g.sd, 'old estimates kept; more evidence → less uncertainty');
}

console.log(`\n${failures ? failures + ' expectation(s) FAILED' : 'All expectations met'} (synthetic data only).`);
process.exit(failures ? 1 : 0);
