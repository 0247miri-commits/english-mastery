# English Mastery — Adaptive Engine (`irt-bayes-1`)

Version 1.9 of the app. The engine lives in `adaptive-engine.js`. It is pure logic, with no DOM, no storage and no AI. The app talks to it only through the adapter section in `index.html`.

> **Status of validation:** the engine was tested with **synthetic learners** (`tests/simulate.js`) and with **fake AI responses** in a headless browser. It has **not** yet been validated with real learners or real Gemini evaluations.

---

## 1. Architecture

| Part | Responsibility |
|---|---|
| **Frontend (`index.html`)** | UI and learning workflows (unchanged). Collects item-level results, builds an *observation* per finished task, calls the engine, stores profiles and task records in IndexedDB, and sends each skill's generation configuration to Gemini. |
| **Adaptive engine (`adaptive-engine.js`)** | Updates the six independent skill posteriors, estimates uncertainty, chooses the next task level, tracks grammar topics (BKT), sub-skills and listening speed, and rates the reliability of AI rubric evaluations. |
| **Gemini** | Generates content to the configuration it receives, and scores writing and speaking with a rubric. It never decides the learner's level. |

**Data flow**
1. A module is opened.
2. `AE.taskConfig(state, skill, date)` returns the configuration (level, CEFR text, length, vocabulary, syntax, focus areas, probe flag).
3. The configuration goes into the prompt, and the content is generated.
4. The learner finishes the task, and `buildObservation()` creates the observation.
5. `AE.update(state, observation)` updates the profile.
6. A task record is written to `tasklog:YYYY-MM`.
7. The next task uses the new profile.

**Replaceability:** the frontend depends only on `init / migrate / update / taskConfig / estimate` and on the observation format below. A Python or server implementation can replace the engine later behind the same contract.

**Failure safety:** the engine runs locally and has no network dependency. If the AI is unavailable, no observation is produced, so the profiles simply don't change.

### Observation contract
```js
{ skill: 'reading'|'vocabulary'|'grammar'|'speaking'|'writing'|'listening',
  date: 'YYYY-MM-DD',
  level: 2.5,                       // level the task was generated at (0=A2 … 4=C2)
  items: [{ kind: 'mcq'|'typed'|'production', sub: 'inference', correct: true, weight: 1, level: 2.25 }],
  rubric: { scores: { grammar: 7, ... }, reliability: 0.8, overallDims: [...], safeLanguage: false },
  attempts: 1, rate: 1.0 }          // listening
```

---

## 2. The model

**Ability scale.** θ is measured in CEFR levels: 0 = A2, 1 = B1, 2 = B2, 3 = C1, 4 = C2, with ".5" meaning "+" (for example 2.5 = B2+). Each skill keeps a **full posterior distribution** on an 81-point grid from −0.5 to 4.5.

**Item responses (1PL / Rasch with a guessing floor).**
`P(correct | θ) = c + (1−c) · σ(a · (θ − b))`
- `a = 1.7` logits per level for all item kinds.
- `c` is the guessing floor: 0.25 for 4-option multiple choice, 0.02 for typed and production items.
- The item difficulty is `b = taskLevel + offset(subtype) − shift(kind)`. The shift is chosen so that a learner *exactly at* the task level succeeds about 75% of the time on an average item. So the meaning of "a task at level L" is fixed by definition. It does **not** depend on the CEFR label Gemini returns.

**Subtype offsets** (in levels):

| Group | Offsets |
|---|---|
| Reading and listening questions | detail −0.2, main idea −0.1, vocabulary in context +0.1, inference +0.3, author intent +0.35 |
| Vocabulary | recognition −0.3, recall 0, production +0.3 |
| Grammar exercises | gap +0.1, fix +0.25, produce +0.35 |

**Task random effect.** All items of one task share `u ~ N(0, τ²)` with `τ = 0.35`. It stands for topic familiarity, an ambiguous text, or generation that missed its target level. It is integrated out with 7-point Gauss–Hermite quadrature. One task far from expectation is therefore partly explained by `u`, and not only by a change in θ (scenario D).

**Rubric observations (writing and speaking).**
- The mean rubric score is modelled as `N(7.5 + 2·(θ − L), σ²)`, with `σ = 1.1 / reliability`, combined with the task effect.
- **Reliability** comes from `rubricReliability()` and is reduced when:
  - scores are missing or out of range
  - the dimensions are wildly inconsistent (standard deviation above 3)
  - the text is too short
  - the speech transcript quality is low (reported by the AI, from 1 to 10)
  - the answer was typed instead of spoken
  - there is no improved version in the evaluation
- **Sub-profiles:** each rubric dimension updates its own posterior. A dimension is marked a *focus area* when it sits more than 0.5 level below the skill estimate with reasonable confidence. Focus areas go into the next prompt, so weak areas get targeted practice without lowering the whole skill (scenario H).
- **Safe-language rule (writing):** if grammar ≥ 8 and complexity ≤ 4, downward evidence is ignored and reliability is reduced. The next writing task explicitly requires more complex structures.

**Update.** `posterior ∝ prior × likelihood`, computed exactly on the grid. There is **no cap** on how far the estimate can move. Strong, consistent evidence moves it far, and weak or contradictory evidence moves it little.

**Uncertainty and time.**
- Before each task, variance `0.003` is added, so the model keeps following genuine trends (scenario F).
- Between sessions, variance `0.0015` per day is added for up to 10 days, then `0.004` per day of absence. The total is capped at sd 0.9.
- Widening **never moves the mean**. A returning learner is not assumed to have declined, only to be less certain, so fresh evidence moves the estimate quickly (scenario C).
- Status:
  - `calibrating` while sd > 0.4 or fewer than 3 informative tasks
  - `returning` after an absence
  - otherwise `stable`

---

## 3. Choosing the next task

1. For each candidate level (quarter steps from A2 to C2), compute the **predicted success** by averaging over the posterior and the task effect.
2. Choose the level closest to the skill's **target success**: reading and listening 75%, grammar and vocabulary 80%, writing and speaking 75%.
3. **Stability:** keep the current level while its predicted success stays within target ± 0.07. This band replaces fixed step limits. A level changes when the evidence says the current one is clearly too easy or too hard, and then it can change by any amount.
4. **Rapid calibration (embedded):** while sd > 0.4, or when the last three results beat the model's prediction by more than 0.06 on average, every second task is a *stretch* task, 1.5 × sd harder (between 0.5 and 1.25 levels). Easy tasks carry little information near the ceiling, and stretch tasks fix that.
5. **Planned challenge:** after calibration, every 4th task is half a level harder.

The *regular* level (`diff`) is stored separately from probe and challenge levels. Every completed task records the level it was actually generated at.

**Separate concepts per skill:** selected level (`baseline`), estimated ability (posterior mean), uncertainty (posterior sd), next-task level (`diff`), previous level (`prevDiff`), and the actual level of each completed task (`history[].level`).

---

## 4. Skill-specific details

| Skill | Evidence | Difficulty dimensions sent to Gemini |
|---|---|---|
| Reading | 6 multiple-choice items with subtypes; per-subtype accuracy tracked | CEFR, length (grows with level), vocabulary, syntax, question complexity |
| Vocabulary | review items (recognition, recall, production) at each word's own level. The quiz right after first learning a word is **not** used, because it measures short-term memory | word sophistication. **The number of new words is a separate dial** (`newWordCount`, driven by review load, not by ability) |
| Grammar | exercises by kind; **BKT per topic** (start 0.3, learn 0.15, slip 0.1, guess 0.25 for multiple choice and 0.05 for typed) | CEFR, exercise complexity, the weakest previous topics chosen for review |
| Writing | 6 rubric dimensions plus *complexity*, weighted by reliability; sub-profiles | length, structure, vocabulary, required complexity, focus areas |
| Speaking | 6 rubric dimensions; transcript quality lowers reliability; **pronunciation is never evaluated** | question type and abstractness, expected seconds, focus areas |
| Listening | 4 items; items answered after replays get weight 0.6 | content CEFR, speech style, vocabulary, syntax |
| Listening speed | **separate posterior** over speed tolerance (0.6–1.4×). One play with ≥ 75% understood is success at that speed. Replays with ≥ 50% understood is failure at that speed. A low score after a single play is treated as a content problem and does not count | playback rate = the fastest rate with ≥ 70% predicted single-play success. A rate the user chooses manually overrides it for that day |

---

## 5. Which algorithms, and why

- **Bayesian 1PL on a grid: used.** It is justified with one learner and about 25 items per day. It needs no training data and represents uncertainty explicitly.
- **2PL (item discrimination): deferred.** Discrimination can only be estimated from many learners answering the same items. Our items are generated fresh every day, so they can't be calibrated yet.
- **BKT: used only for grammar topics**, which are well-defined knowledge components. Vocabulary memory already uses FSRS, which models forgetting better.
- **Gradient descent / supervised machine learning: not used.** There is no labelled multi-user data. Its future role is fitting item and task-type parameters (for example the offsets, `a` and `τ`) by marginal maximum likelihood once many users' task logs exist. Task logs are stored at item level now so this will be possible.
- **Python service: deferred, by decision.** The model needs no numerical libraries and runs in well under 1 ms. A service would add a failure point and block static hosting. The adapter and the observation contract keep a later move possible.

---

## 6. Storage and migration

- `profile.adaptive`: the engine state.
  - `model`, `baseline`, `since`
  - `skills[k]`: `{ post[81], baseline, diff, prevDiff, n, lastEvidence, lastSeen, status, history[≤60], longHistory[≤200], sub{} }`
  - `grammarTopics`, `speed`, `flags`
- `tasklog:YYYY-MM`: one record per completed task, with:
  - user, skill, taskId, timestamp, level, characteristics (with the generation config and metadata)
  - raw score, items, rubric
  - evaluation source and reliability
  - attempts and playback rate
  - AI metadata (rubric version and model)
  - the estimate after the update, and the engine version
- **Migration from 1.8:** the old `{est, diff, n}` becomes a Gaussian posterior with mean `est` and sd `0.8/√(1+n/3)`, at least 0.3. Vocabulary, review schedules, history, mistakes and progress are untouched.
- **Changing the level in settings** is a user override: the old engine state is archived in `profile.adaptiveArchive` and a new baseline starts.

---

## 7. Extending

- **A new skill:** add it to `SKILLS` and `TARGET`, add a `describe()` case and a `PREDICT_KIND`, add an `OFFSETS` entry for any new subtype, and return an observation from `buildObservation()`.
- **A new rubric dimension:** have the AI return it and add it to the dimension list in `buildObservation()`. It automatically gets its own sub-profile.
- **A different model:** keep `taskConfig()` and `update()` with the same inputs and outputs.

---

## 8. Known limitations

- Item difficulty is defined by the generation target plus fixed offsets. When Gemini misses its target level, the task effect absorbs part of the error, but systematic bias can't be corrected until there is multi-user data.
- The parameters `a`, `τ`, the offsets, the drift and the targets are reasoned defaults that were checked only on synthetic learners.
- Vocabulary review results mix ability with forgetting.
- In the simulations, the observed success for stable learners (0.70–0.73) sits slightly under the target (0.75–0.80), because of the planned challenge tasks.
- About 1 in 30 synthetic learners who chose B1 but are really C1 took more than 20 tasks to settle (scenario B). Six multiple-choice items per task carry limited information.

## Changing the selected level (`AE.rebase`, app v1.15)

When the learner picks a different level in settings, the estimates are **not** reset (before v1.15, `initAdaptive(true)` archived the state and restarted all six skills from the new level). For each skill:

1. **Treat the new choice as evidence.** The posterior is multiplied by `N(new level, priorSd)`. This is the same uncertainty the original starting choice carried, so no new constant is introduced.
   - With no evidence, the estimate moves halfway, because there are two equal pieces of evidence.
   - With strong evidence, it barely moves: after 25 tasks it moved 0.1 of a level.
2. **Keep the uncertainty.** The posterior is widened back to its previous width, so a self-report never makes the engine more confident.
3. **Re-enter rapid calibration.** The skill goes back to `calibrating`, so the next results correct the estimate quickly in either direction. In the test, one task was enough to return near the previous estimate.

**Kept:** history, evidence counts, sub-skills and listening speed.

**Logged:** each change is recorded in `state.rebases` with every skill's mean and sd before and after.

**Onboarding:** a new learner has no evidence, so the level chosen at onboarding is used as the exact starting point.

**Test:** `node tests/rebase.test.js`.

## Familiarity and conceptual load (decision, v1.15)

Familiarity and conceptual load are recorded with every task but do **not** change how much a result counts as English evidence.

Why:
- They are planned labels and Gemini estimates, not measurements of this learner.
- The handoff states that conceptual load must not change the estimates.
- Partly ignoring a correct answer on a familiar topic would slow genuine progress, with no evidence yet that familiarity inflates scores.

The protection that exists today: questions must be answerable from the material itself, and concepts are explained inside the text.

Revisit in Phase 3, using the internal analysis on the progress screen, once real data shows whether results on own-field or high-load tasks differ systematically from other tasks at the same level.
