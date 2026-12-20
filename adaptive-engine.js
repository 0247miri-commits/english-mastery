/* English Mastery — Adaptive Engine  (model: irt-bayes-1)
 *
 * Pure logic: no DOM, no storage, no AI. The app calls it through a small, stable interface
 * (see `AdaptiveEngine` at the bottom). It runs in the browser and in Node (tests/simulate.js).
 *
 * Model in one paragraph
 * ----------------------
 * Every skill keeps a full posterior distribution over ability θ on a grid (θ is measured in CEFR
 * levels: 0 = A2, 1 = B1, 2 = B2, 3 = C1, 4 = C2). Item results are scored with a Rasch/1PL model with a
 * guessing floor, P(correct) = c + (1-c)·σ(a·(θ − b)), where the item difficulty b is derived from the
 * level the task was generated at plus an offset for the question type. All items of one task share a
 * random task effect u ~ N(0, τ²) (topic familiarity, generation miscalibration), integrated out with
 * Gauss–Hermite quadrature, so one strange task cannot be mistaken for a change in ability. Open
 * writing/speaking answers are scored by the AI on a rubric; the mean rubric score is treated as a noisy
 * Gaussian observation whose noise grows when the evaluation looks unreliable. Between sessions the
 * posterior is widened (random-walk drift; faster during long absences), which never moves the estimate
 * itself but lets new evidence move it quickly. The next task level is the level whose predicted success
 * probability is closest to a skill-specific target, with a small hysteresis to avoid oscillation and
 * occasional "stretch" tasks while a skill is still being calibrated. There is no cap on how far the
 * estimate or the task level can move: the size of a change is decided by the evidence alone.
 */
(function (root) {
  'use strict';

  const VERSION = 'irt-bayes-1';

  /* ---------- Parameters (documented in ADAPTIVE_ENGINE.md) ---------- */
  const PARAMS = {
    gridMin: -0.5, gridMax: 4.5, gridN: 81,   // ability grid, 1/16 of a level resolution
    priorSd: 0.8,            // uncertainty around the selected starting level (wide: the choice may be far off)
    taskSd: 0.35,            // τ: shared random effect of one task (topic, miscalibrated generation)
    driftPerDay: 0.0015,     // variance added per day while active (allows genuine improvement)
    inactiveAfterDays: 10,   // a gap longer than this counts as an absence
    driftInactivePerDay: 0.004, // extra variance per day of absence (uncertainty growth, not decline)
    perTaskDrift: 0.003,     // variance added before each task (keeps the model responsive to trends)
    maxSd: 0.9,              // uncertainty never grows beyond this
    calibratingSd: 0.4,      // above this the skill is in rapid calibration
    tolerance: 0.07,         // keep the current level while its predicted success is within target ± this
    levelStep: 0.25,         // task levels are chosen on quarter-level steps
    minLevel: 0, maxLevel: 4,
    surprise: 0.06,          // results above prediction by this much (3 tasks) trigger rapid calibration
    challengeEvery: 4,       // after calibration, every 4th task is half a level harder (planned challenge)
    stretchMin: 0.5, stretchMax: 1.25, // how much harder a calibration "stretch" task is (≈1.5 × sd)
    rubricSlope: 2.0,        // rubric points per level of ability above the task level
    rubricMid: 7.5,          // rubric score that means "solid performance at the task level"
    rubricSd: 1.1            // rubric noise of a fully reliable evaluation
  };
  // Target probability of success by skill (challenge that is still achievable).
  const TARGET = { reading: 0.75, listening: 0.75, grammar: 0.8, vocabulary: 0.8, writing: 0.75, speaking: 0.75 };
  // Item response models: a = discrimination (logits per level), c = guessing floor, base = success of a
  // learner exactly at the task level on an average item of that kind.
  const KINDS = {
    mcq: { a: 1.7, c: 0.25, base: 0.75 },
    typed: { a: 1.7, c: 0.02, base: 0.75 },
    production: { a: 1.7, c: 0.02, base: 0.75 }
  };
  // Difficulty offsets of question subtypes relative to the task level (in levels).
  const OFFSETS = {
    detail: -0.2, main_idea: -0.1, comprehension: 0, vocab_in_context: 0.1, inference: 0.3, author_intent: 0.35, critical: 0.4,
    recognition: -0.3, recall: 0, production_word: 0.3,
    g_mcq: 0, g_gap: 0.1, g_fix: 0.25, g_produce: 0.35
  };
  const SKILLS = ['reading', 'vocabulary', 'grammar', 'speaking', 'writing', 'listening'];
  const PREDICT_KIND = { reading: 'mcq', listening: 'mcq', grammar: 'typed', vocabulary: 'typed', writing: 'typed', speaking: 'typed' };

  /* ---------- Small math helpers ---------- */
  const GRID = Array.from({ length: PARAMS.gridN }, (_, i) => PARAMS.gridMin + i * (PARAMS.gridMax - PARAMS.gridMin) / (PARAMS.gridN - 1));
  const sigmoid = x => 1 / (1 + Math.exp(-x));
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const GH_X = [-2.651961356835233, -1.673551628767471, -0.816287882858965, 0, 0.816287882858965, 1.673551628767471, 2.651961356835233];
  const GH_W = [0.000971781245099519, 0.054515582819127, 0.425607252610128, 0.810264617556807, 0.425607252610128, 0.054515582819127, 0.000971781245099519];
  const TASK_U = GH_X.map(x => x * Math.SQRT2 * PARAMS.taskSd);
  const TASK_W = GH_W.map(w => w / Math.sqrt(Math.PI));
  for (const k of Object.values(KINDS)) k.shift = Math.log(((k.base - k.c) / (1 - k.c)) / (1 - (k.base - k.c) / (1 - k.c))) / k.a;
  const pCorrect = (theta, b, kind) => { const k = KINDS[kind] || KINDS.typed; return k.c + (1 - k.c) * sigmoid(k.a * (theta - b)); };
  const itemB = (level, kind, sub) => level + (OFFSETS[sub] || 0) - (KINDS[kind] || KINDS.typed).shift;
  const normalize = p => { const s = p.reduce((a, b) => a + b, 0) || 1; return p.map(x => x / s); };
  const gaussian = (mean, sd) => normalize(GRID.map(t => Math.exp(-0.5 * ((t - mean) / sd) ** 2)));
  function moments(p) {
    let m = 0; for (let i = 0; i < GRID.length; i++) m += p[i] * GRID[i];
    let v = 0; for (let i = 0; i < GRID.length; i++) v += p[i] * (GRID[i] - m) ** 2;
    return { mean: m, sd: Math.sqrt(v) };
  }
  // Widen a posterior by adding Gaussian variance (random-walk drift). Never shifts the mean.
  function widen(p, addVar) {
    if (addVar <= 1e-9) return p;
    const { sd } = moments(p);
    const target = Math.min(PARAMS.maxSd, Math.sqrt(sd * sd + addVar));
    const extra = target * target - sd * sd; if (extra <= 1e-9) return p;
    const ks = Math.sqrt(extra), step = GRID[1] - GRID[0], half = Math.ceil(4 * ks / step);
    const kern = []; for (let j = -half; j <= half; j++) kern.push(Math.exp(-0.5 * (j * step / ks) ** 2));
    const out = new Array(p.length).fill(0);
    for (let i = 0; i < p.length; i++) { if (p[i] < 1e-12) continue; for (let j = -half; j <= half; j++) { const t = i + j; if (t >= 0 && t < p.length) out[t] += p[i] * kern[j + half]; } }
    return normalize(out);
  }
  const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
  const roundStep = x => Math.round(x / PARAMS.levelStep) * PARAMS.levelStep;
  const compact = p => p.map(x => +x.toExponential(4));

  /* ---------- Labels and generation descriptors ---------- */
  const CEFR = ['A2', 'B1', 'B2', 'C1', 'C2'];
  function label(x) {
    const k = clamp(Math.floor(x + 0.25), 0, 4), plus = x - k >= 0.25 && k < 4;
    return CEFR[k] + (plus ? '+' : '');
  }
  function cefrText(x) {
    const k = clamp(Math.floor(x + 0.25), 0, 4), plus = x - k >= 0.25 && k < 4;
    return plus ? `${CEFR[k]}+ (between ${CEFR[k]} and ${CEFR[k + 1]})` : CEFR[k];
  }
  const TIERS = [
    { v: 0, vocab: 'very common everyday words only', syntax: 'very short simple sentences', questions: 'literal questions about clearly stated facts', style: 'Very simple language, no idioms; Hebrew explanations detailed and simple.' },
    { v: 0.5, vocab: 'common everyday and basic workplace words', syntax: 'short sentences, few subordinate clauses', questions: 'mostly literal questions, one easy inference', style: 'Simple, clear language; no rare idioms.' },
    { v: 1, vocab: 'high-frequency general and professional words', syntax: 'mostly short sentences with some compound ones', questions: 'details and main idea, simple inference', style: 'Clear language with common vocabulary; avoid rare idioms.' },
    { v: 1.5, vocab: 'common professional vocabulary and well-known phrasal verbs', syntax: 'mix of simple and complex sentences', questions: 'details, main idea and some inference', style: 'Clear but natural language with a few well-known phrasal verbs.' },
    { v: 2, vocab: 'broad professional vocabulary, common idioms and collocations', syntax: 'natural varied sentences, some subordination', questions: 'main idea, inference and vocabulary in context', style: 'Natural language with common idioms and collocations.' },
    { v: 2.5, vocab: 'rich vocabulary with less frequent words and natural idioms', syntax: 'varied complex sentences', questions: 'inference, author intent and vocabulary in context', style: 'Rich, idiomatic language with varied structures.' },
    { v: 3, vocab: 'sophisticated, nuanced vocabulary and idiomatic language', syntax: 'complex sentences, hedging and nuance', questions: 'inference, author intent and critical interpretation', style: 'Sophisticated, nuanced language.' },
    { v: 3.5, vocab: 'advanced, precise and subtle vocabulary', syntax: 'dense, complex argumentation', questions: 'subtle inference and critical evaluation', style: 'Demanding, native-like language with subtle idioms.' },
    { v: 4, vocab: 'native-level, low-frequency and highly nuanced vocabulary', syntax: 'native-level complexity and rhetorical devices', questions: 'critical evaluation of implicit meaning and tone', style: 'Native-level language of an educated speaker.' }
  ];
  const tier = x => TIERS.reduce((a, t) => Math.abs(t.v - x) < Math.abs(a.v - x) ? t : a, TIERS[0]);
  function describe(skill, L, extra = {}) {
    const t = tier(L), base = { skill, level: L, label: label(L), cefr: cefrText(L), style: t.style, vocab: t.vocab, syntax: t.syntax };
    const r = n => Math.round(n / 10) * 10;
    switch (skill) {
      case 'reading': return Object.assign(base, { words: `${r(140 + 130 * L)}-${r(240 + 150 * L)}`, questions: t.questions });
      case 'vocabulary': return Object.assign(base, { wordLevel: L <= 1 ? 'high-frequency, very useful words' : L <= 2.5 ? 'useful words of medium frequency, collocations and phrasal verbs' : 'sophisticated, lower-frequency words, nuanced synonyms and idiomatic expressions' });
      case 'grammar': return Object.assign(base, { exercises: L <= 1 ? 'short sentences, one clear clue per item' : L <= 2.5 ? 'natural sentences, some items mixing structures' : 'complex sentences, subtle distinctions and register' });
      case 'writing': return Object.assign(base, { length: `${r(40 + 30 * L)}-${r(90 + 45 * L)} words`, structure: L <= 1 ? 'a short, simple message with one clear purpose' : L <= 2.5 ? 'a structured text with a clear purpose, reasons and a polite tone' : 'a well-organized text that argues a position, weighs options and adapts formality', requireComplexity: !!extra.requireComplexity });
      case 'speaking': return Object.assign(base, { seconds: Math.round(45 + 20 * L), complexity: L <= 1 ? 'a concrete, familiar question about routines or simple experiences' : L <= 2.5 ? 'a question that needs an opinion with reasons and an example' : 'an abstract question that needs argumentation, comparison and nuance' });
      case 'listening': return Object.assign(base, { lines: `${Math.round(8 + 3 * L)}-${Math.round(12 + 3 * L)}`, speech: L <= 1 ? 'clear, slightly slower spoken style, short turns' : L <= 2.5 ? 'natural spoken style with contractions and some fillers' : 'fast-paced natural speech with idioms, interruptions and implied meaning' });
    }
    return base;
  }

  /* ---------- State ---------- */
  function newSkill(baseline, date) {
    return { model: VERSION, post: compact(gaussian(baseline, PARAMS.priorSd)), baseline, diff: baseline, prevDiff: null, n: 0,
      lastEvidence: null, lastSeen: date, status: 'calibrating', history: [], longHistory: [], sub: {}, probeToggle: true }; // first task: at the estimate
  }
  function init(baselineLevel, date) {
    const st = { model: VERSION, baseline: baselineLevel, since: date, skills: {}, speed: { post: null, rate: 1.0 }, grammarTopics: {} };
    SKILLS.forEach(k => st.skills[k] = newSkill(baselineLevel, date));
    st.speed.post = speedPrior();
    return st;
  }
  // Version 1.8 kept {est, diff, n, history} per skill: keep the estimate, express its evidence as uncertainty.
  function migrate(old, baselineLevel, date) {
    const st = init(baselineLevel, date);
    for (const k of SKILLS) {
      const o = old?.skills?.[k]; if (!o) continue;
      const n = o.n || 0, sd = Math.max(0.3, PARAMS.priorSd / Math.sqrt(1 + n / 3));
      Object.assign(st.skills[k], { post: compact(gaussian(clamp(o.est ?? baselineLevel, 0, 4), sd)), diff: o.diff ?? baselineLevel, n, history: (o.history || []).map(h => ({ d: h.d, perf: h.p, diff: h.diff, mean: h.est })) });
    }
    st.migratedFrom = '1.8';
    return st;
  }
  // The learner changed the selected level in settings. Keep all evidence and treat the new choice as one more
  // piece of evidence with the same uncertainty as the original starting choice (priorSd):
  //   posterior × N(new level, priorSd), then widen back to the previous uncertainty.
  // With little evidence the estimate moves most of the way to the new level; with strong evidence it moves little.
  // The uncertainty never shrinks (a self-report is not proof), and the skill re-enters rapid calibration,
  // so the next results correct the estimate quickly in either direction.
  function rebase(state, newLevel, date) {
    const pull = gaussian(newLevel, PARAMS.priorSd), log = { date, from: state.baseline, to: newLevel, skills: {} };
    for (const k of SKILLS) {
      const sk = state.skills[k]; if (!sk) continue;
      const before = moments(sk.post);
      let p = normalize(sk.post.map((x, i) => x * pull[i]));
      const after = moments(p);
      p = widen(p, Math.max(0, before.sd * before.sd - after.sd * after.sd));
      const m = moments(p);
      sk.post = compact(p); sk.status = 'calibrating'; sk.prevDiff = sk.diff;
      sk.diff = clamp(roundStep(m.mean), PARAMS.minLevel, PARAMS.maxLevel);
      log.skills[k] = { meanBefore: +before.mean.toFixed(3), sdBefore: +before.sd.toFixed(3), mean: +m.mean.toFixed(3), sd: +m.sd.toFixed(3) };
    }
    (state.rebases ||= []).push(log);
    state.baseline = newLevel;
    return state;
  }
  function estimate(sk) {
    const { mean, sd } = moments(sk.post);
    const confidence = sd < 0.25 ? 'high' : sd < 0.4 ? 'medium' : 'low';
    return { mean, sd, label: label(mean), confidence, status: sk.status };
  }

  /* ---------- Time: uncertainty growth ---------- */
  function decay(sk, date) {
    const last = sk.lastSeen || date, days = Math.max(0, daysBetween(last, date));
    if (days > 0) {
      const active = Math.min(days, PARAMS.inactiveAfterDays), absent = Math.max(0, days - PARAMS.inactiveAfterDays);
      sk.post = compact(widen(sk.post, PARAMS.driftPerDay * active + PARAMS.driftInactivePerDay * absent));
      if (absent > 0) sk.status = 'returning';
    }
    sk.lastSeen = date;
    return sk;
  }

  /* ---------- Likelihoods ---------- */
  // items: [{kind:'mcq'|'typed'|'production', sub:'inference'..., correct:bool, weight?:0..1}]
  function itemsLikelihood(items, level) {
    const lik = new Array(GRID.length).fill(0);
    for (let q = 0; q < TASK_U.length; q++) {
      const u = TASK_U[q];
      for (let i = 0; i < GRID.length; i++) {
        let lp = 0;
        for (const it of items) {
          const p = pCorrect(GRID[i] - u, itemB(it.level ?? level, it.kind, it.sub), it.kind), w = it.weight ?? 1;
          lp += w * Math.log(it.correct ? p : 1 - p);
        }
        lik[i] += TASK_W[q] * Math.exp(lp);
      }
    }
    return lik;
  }
  // score: mean rubric score (1..10) relative to the task level; reliability 0..1 widens the noise.
  function rubricLikelihood(score, level, reliability) {
    const sd = PARAMS.rubricSd / Math.max(0.15, reliability), tot = Math.sqrt(sd * sd + (PARAMS.rubricSlope * PARAMS.taskSd) ** 2);
    return GRID.map(t => { const e = clamp(PARAMS.rubricMid + PARAMS.rubricSlope * (t - level), 1, 10); return Math.exp(-0.5 * ((score - e) / tot) ** 2); });
  }
  function expectedItem(post, level, it) {
    let s = 0; for (let i = 0; i < GRID.length; i++) if (post[i] > 1e-9) s += post[i] * pCorrect(GRID[i], itemB(it.level ?? level, it.kind, it.sub), it.kind);
    return s;
  }
  const applyLik = (post, lik) => normalize(post.map((p, i) => p * lik[i]));

  /* ---------- Main update ---------- */
  // obs: { skill, date, level, items?, rubric?: {scores:{dim:v}, reliability, overallDims:[...]}, perf? }
  function update(state, obs) {
    const sk = state.skills[obs.skill];
    decay(sk, obs.date);
    const before = estimate(sk);
    let post = widen(sk.post, PARAMS.perTaskDrift), informative = false, perf = obs.perf ?? null, notes = [], pred = null;
    // What the model expected before seeing this result (used to detect contradicting evidence).
    if (obs.items && obs.items.length) pred = obs.items.reduce((a, it) => a + expectedItem(post, obs.level, it), 0) / obs.items.length;
    else if (obs.rubric) pred = post.reduce((a, p, i) => a + p * clamp(PARAMS.rubricMid + PARAMS.rubricSlope * (GRID[i] - obs.level), 1, 10), 0) / 10;
    if (obs.items && obs.items.length) {
      post = applyLik(post, itemsLikelihood(obs.items, obs.level)); informative = true;
      if (perf == null) perf = obs.items.filter(i => i.correct).length / obs.items.length;
    }
    if (obs.rubric) {
      const r = obs.rubric, dims = Object.entries(r.scores || {}).filter(([, v]) => Number.isFinite(v));
      const overall = dims.filter(([d]) => !r.overallDims || r.overallDims.includes(d)).map(([, v]) => v);
      if (overall.length) {
        let score = overall.reduce((a, b) => a + b, 0) / overall.length, rel = r.reliability ?? 1;
        if (r.safeLanguage) { score = Math.max(score, PARAMS.rubricMid); rel *= 0.6; notes.push('safe-language: downward evidence ignored'); }
        post = applyLik(post, rubricLikelihood(score, obs.level, rel)); informative = rel >= 0.15;
        perf = score / 10;
        // Each rubric dimension keeps its own sub-profile (e.g. fluency vs. vocabulary).
        for (const [d, v] of dims) {
          const sub = sk.sub[d] ||= { post: compact(gaussian(before.mean, PARAMS.priorSd)) };
          sub.post = compact(applyLik(widen(sub.post, PARAMS.perTaskDrift), rubricLikelihood(v, obs.level, rel * 0.8)));
        }
      }
    }
    if (obs.subItems) for (const it of obs.subItems) { // per-subtype accuracy (reading question types etc.)
      const s = sk.sub[it.sub] ||= { c: 0, t: 0 }; if (s.t != null) { s.c = s.c * 0.95 + (it.correct ? 1 : 0); s.t = s.t * 0.95 + 1; }
    }
    sk.post = compact(post);
    if (informative) { sk.n++; sk.lastEvidence = obs.date; }
    const after = estimate(sk);
    sk.status = after.sd > PARAMS.calibratingSd || sk.n < 3 ? 'calibrating' : 'stable';
    const rec = { d: obs.date, perf: perf == null ? null : +perf.toFixed(3), pred: pred == null ? null : +pred.toFixed(3), level: obs.level, mean: +after.mean.toFixed(3), sd: +after.sd.toFixed(3) };
    sk.history = sk.history.concat(rec).slice(-60);
    if (sk.history.length % 5 === 0) sk.longHistory = (sk.longHistory || []).concat(rec).slice(-200);
    return { before, after, notes };
  }

  /* ---------- Choosing the next task level ---------- */
  function predictedSuccess(post, L, kind) {
    let s = 0;
    for (let i = 0; i < GRID.length; i++) {
      if (post[i] < 1e-9) continue;
      let pu = 0; for (let q = 0; q < TASK_U.length; q++) pu += TASK_W[q] * pCorrect(GRID[i] - TASK_U[q], itemB(L, kind), kind);
      s += post[i] * pu;
    }
    return s;
  }
  function nextLevel(sk, skill) {
    const target = TARGET[skill] || 0.75, kind = PREDICT_KIND[skill] || 'typed';
    let best = sk.diff, bestErr = Infinity;
    for (let L = PARAMS.minLevel; L <= PARAMS.maxLevel + 1e-9; L += PARAMS.levelStep) {
      const err = Math.abs(predictedSuccess(sk.post, L, kind) - target);
      if (err < bestErr) { bestErr = err; best = L; }
    }
    const est = estimate(sk);
    let probe = false;
      const recent = sk.history.slice(-3).filter(h => h.perf != null && h.pred != null);
    const surprise = recent.length === 3 ? recent.reduce((a, h) => a + h.perf - h.pred, 0) / 3 : 0;
    const contradicted = surprise > PARAMS.surprise;   // consistently better than the model predicts
    if (est.sd > PARAMS.calibratingSd || contradicted) {
      sk.probeToggle = !sk.probeToggle;
      if (sk.probeToggle) { best = Math.min(PARAMS.maxLevel, best + clamp(1.5 * est.sd, PARAMS.stretchMin, PARAMS.stretchMax)); probe = true; }
    } else if (((sk.tasks = (sk.tasks || 0) + 1) % PARAMS.challengeEvery) === 0) {
      best = Math.min(PARAMS.maxLevel, best + PARAMS.stretchMin); probe = true;   // regular "challenge" task
    }
    best = clamp(roundStep(best), PARAMS.minLevel, PARAMS.maxLevel);
    // Stability: keep the current level while it is still predicted to give about the target success.
    if (!probe && Math.abs(predictedSuccess(sk.post, sk.diff, kind) - target) <= PARAMS.tolerance) best = sk.diff;
    if (best !== sk.diff && !probe) { sk.prevDiff = sk.diff; sk.diff = best; }
    return { level: best, probe };
  }
  // Returns the generation configuration for one skill (and advances the probe schedule).
  function taskConfig(state, skill, date, extra = {}) {
    const sk = state.skills[skill]; decay(sk, date);
    const { level, probe } = nextLevel(sk, skill);
    return Object.assign(describe(skill, level, extra), { probe, focus: weakSubskills(sk) });
  }
  function weakSubskills(sk) {
    const base = estimate(sk).mean, out = [];
    for (const [d, s] of Object.entries(sk.sub || {})) {
      if (s.post) { const m = moments(s.post); if (m.mean < base - 0.5 && m.sd < 0.5) out.push(d); }
      else if (s.t >= 4 && s.c / s.t < 0.55) out.push(d);
    }
    return out;
  }

  /* ---------- Grammar topics: Bayesian Knowledge Tracing ---------- */
  const BKT = { init: 0.3, learn: 0.15, slip: 0.1 };
  function grammarTopic(state, topicKey, correct, guess) {
    const t = state.grammarTopics[topicKey] ||= { p: BKT.init, n: 0 };
    const g = guess ?? 0.05, s = BKT.slip, p = t.p;
    const post = correct ? p * (1 - s) / (p * (1 - s) + (1 - p) * g) : p * s / (p * s + (1 - p) * (1 - g));
    t.p = post + (1 - post) * BKT.learn; t.n++;
    return t.p;
  }
  const weakTopics = (state, keys, k = 2) => keys.filter(x => state.grammarTopics[x]).sort((a, b) => state.grammarTopics[a].p - state.grammarTopics[b].p).slice(0, k);

  /* ---------- Listening speed: separate from content difficulty ---------- */
  const SPEED_GRID = Array.from({ length: 33 }, (_, i) => 0.6 + i * 0.025);
  const speedPrior = () => normalize(SPEED_GRID.map(t => Math.exp(-0.5 * ((t - 1.0) / 0.15) ** 2)));
  const pSpeedOk = (tol, rate) => 0.05 + 0.9 * sigmoid(10 * (tol - rate));
  // plays = how many times the dialogue was played; score = comprehension 0..1
  function updateSpeed(state, rate, plays, score) {
    const s = state.speed; let ok = null;
    if (plays <= 1 && score >= 0.75) ok = true;          // understood at this speed in one go
    else if (plays >= 2 && score >= 0.5) ok = false;     // content understood after replaying: speed was the obstacle
    if (ok === null) return s.rate;                       // poor comprehension in one play: content problem, not speed
    s.post = normalize(s.post.map((p, i) => p * (ok ? pSpeedOk(SPEED_GRID[i], rate) : 1 - pSpeedOk(SPEED_GRID[i], rate))));
    const rates = [0.8, 0.85, 0.9, 0.95, 1.0, 1.05, 1.1, 1.15, 1.2, 1.25];
    let best = 0.8; for (const r of rates) { const pr = s.post.reduce((a, p, i) => a + p * pSpeedOk(SPEED_GRID[i], r), 0); if (pr >= 0.7) best = r; }
    s.rate = best; return best;
  }

  /* ---------- Evaluation reliability for AI rubric scores ---------- */
  function rubricReliability(scores, dims, opts = {}) {
    const vals = dims.map(d => Number(scores?.[d])).filter(v => Number.isFinite(v) && v >= 1 && v <= 10);
    let rel = 1;
    if (vals.length < dims.length) rel *= vals.length >= dims.length - 1 ? 0.8 : 0.4;
    if (vals.length >= 2) { const m = vals.reduce((a, b) => a + b, 0) / vals.length, sd = Math.sqrt(vals.reduce((a, v) => a + (v - m) ** 2, 0) / vals.length); if (sd > 3) rel *= 0.6; }
    if (opts.words != null && opts.minWords && opts.words < opts.minWords) rel *= 0.6;
    if (opts.transcriptQuality != null) rel *= clamp(opts.transcriptQuality / 10, 0.3, 1);
    if (opts.typed) rel *= 0.85;
    if (opts.missingImproved) rel *= 0.85;
    return +clamp(rel, 0.1, 1).toFixed(3);
  }

  const AdaptiveEngine = { VERSION, PARAMS, TARGET, SKILLS, init, migrate, rebase, decay, update, taskConfig, estimate, label, cefrText, describe,
    grammarTopic, weakTopics, updateSpeed, rubricReliability, _internals: { GRID, pCorrect, itemB, predictedSuccess, moments, KINDS } };
  if (typeof module !== 'undefined' && module.exports) module.exports = AdaptiveEngine; else root.AdaptiveEngine = AdaptiveEngine;
})(typeof window !== 'undefined' ? window : globalThis);
