# English Mastery — Personalization Engine (`pe-2`, app v1.14)

The personalization engine decides **what** each task is about. The adaptive engine (`adaptive-engine.js`) decides **how hard the English is**. The two never read each other's state, and they meet only in the prompt.

> Tested with synthetic profiles (`tests/personalization.test.js`) and with fake AI responses in a headless browser. It has **not** yet been tried with real users or real Gemini output.

## Files

| File | Change |
|---|---|
| `personalization.js` | **New.** `PE.planDay`, `PE.contextText`, `PE.normalizeField`, `PE.ctxSummary` |
| `index.html` | Integration: `ensurePlan()`, `planHistory()`, `ctxOf()`, contexts in `ensureReading` / `ensureGrammar` / `ensureTasks`, rubric-v3 evaluation, `primaryGoal` with migration (`migrateProfile`), `groupStarted` / `pendingGroups` / `regenPending`, and the system prompt without the starting level |
| `sw.js` | Caches `personalization.js` (cache v5) |
| `tests/personalization.test.js` | **New.** Planner tests |

## Flow

1. When a module first needs content each day, `ensurePlan()` runs `PE.planDay(profile, history, date)`.
   - `history` is every earlier day record: its stored plan plus the titles of that day's tasks.
   - The plan is stored in the day record as `day:YYYY-MM-DD.plan`, so a reload or a second window gets the same plan.
2. Each generator takes its context (`ctxOf('reading' | 'grammar' | 'speaking' | 'writing' | 'listening')`) and inserts `PE.contextText(ctx)` into its **existing** prompt. AI requests stay at three per day for generation.
3. The prompt order is: target difficulty (`AE.taskConfig`) → skill instructions → learning context → general background (the system prompt). The context block states explicitly that it decides the topic and never the English difficulty.
4. Each completed task stores `PE.ctxSummary(ctx)` and Gemini's `conceptual_load` estimate in `characteristics` (in `tasklog:YYYY-MM`). The adaptive engine does **not** use them; they are kept for later analysis.
5. If `planDay` fails, the generators fall back to the old `topicFor()` topics, so the app keeps working.

## Context object

| Field | Meaning |
|---|---|
| `category` | `professional`, `growth` or `general` |
| `kind` | Professional content splits into `knowledge` (teaches a concept, e.g. binary search) or `communication` (professional English readiness: explaining, discussing, documentation, meetings). Otherwise it equals the category |
| `goal` | The goal this context serves (`work`, `interviews`, `studies`, `conversation`, `travel`, `reading`), or `null` |
| `topicId`, `topic`, `openTopic` | The topic. For fields without a built-in list, the topic is a field "angle" that asks Gemini to name a concrete sub-topic (`openTopic: true`) |
| `scenario`, `purpose`, `register`, `roles` | Format, communication purpose, register and people. Each depends on skill × kind |
| `vocabDirection` | Reading+Vocabulary only |
| `field`, `familiarity` | `own-field` when the content is from the learner's field, otherwise `general` |
| `conceptualLoad` | The *planned* load: `high` for knowledge, `medium` for communication and growth, `low` for general. It is guidance for generation, not ground truth |
| `avoid` | Up to 10 recent titles from the last 14 days |

## Distribution rule (no percentages)

There are five contexts a day. Reading and Vocabulary share one.
- The **primary goal's category gets 2**. This is priority.
- **Each other category gets at least 1**, so professional, growth and general content appear every day. This is diversity.
- The **5th context rotates over the secondary goals**, so secondary goals keep influencing content. With no secondary goals, the two other categories take turns.
- No category ever gets more than 3 of 5. Priority is not exclusivity.
- When two contexts on one day share a category, they get different flavors where possible: for example everyday conversation, then a general-knowledge explanation, then travel.
- The categories are shuffled over the five groups for each date. The shuffle is deterministic: it is seeded with the date, field and goals.
- Professional reading and listening alternate between knowledge and communication. Professional speaking alternates between explaining a concept and a professional situation. Professional writing is communication.

**Why a rule and not percentages:** the spec forbids fixed ratios before real usage. The rule expresses only the product decisions: priority, guaranteed diversity and influence for secondary goals. Its only constants are "2" and "at least 1", the smallest numbers that express those decisions over five slots.

## Repetition

A topic used in the last 14 days is avoided. If a pool runs out, the least recently used topic is chosen. This is a soft rule, not a ban. For open field angles, Gemini also receives the recent titles to avoid.

## Goals

- `primaryGoal` was added to the profile.
- **Migration** (`migrateProfile`): an existing user gets `goals[0]` (or `work`). `goals` is kept, and the primary goal is added to it if it was missing. The user is not onboarded again.
- Goal-to-category mapping: `work`, `interviews`, `studies` → professional (with the flavors workplace, interviews, academic). `conversation`, `travel` → general. `reading` → growth. **The meaning of the existing `reading` goal is now "growth". See open decisions.**

## Field

`PE.normalizeField` removes control characters, line breaks and the characters `` ` " < > { } [ ] \ ``, collapses whitespace and cuts the text to 60 characters. Software fields are detected in Hebrew and English and get a curated list of 24 knowledge topics and 24 communication topics. Other fields get 12 + 12 angles completed by Gemini.

## Evaluation (`rubric-v3`)

The dimension names are unchanged, so the adaptive engine's sub-profiles continue.
- Writing is judged against the task's intended register and purpose. `tone` now means "tone and register fit the intended register".
- In speaking, `register` is judged against the situation's register.
- Both evaluations state: "Evaluate the English, not the technical correctness of the content".
- Each task record stores `rubricVersion: 'rubric-v3'`. Old records keep `rubric-v2` and are not recalculated.

## Profile changes

Changing the field, goals, primary goal or level offers to regenerate **only task groups that have not started**. A group counts as started once there are answers, text or plays, or more than 30 seconds spent in it. Started groups keep their content and context. The adaptive profiles are not touched by field or goal changes.

## Explicit relevance feedback (Phase 2, `pe-2`)

At the end of Reading, Grammar, Speaking, Writing and Listening there is an optional row with four choices: "רלוונטי לי", "לא רלוונטי לי", "את הנושא הזה כבר הכרתי" and "עוד תוכן כזה, בבקשה".
- Vocabulary does not ask, because it shares the Reading context.
- A second click on the same choice removes it.

**Storage.** One source of truth: `day:YYYY-MM-DD.feedback[group] = { value, ts, ctxId, topicId, topic, category, kind, flavor, familiarity, conceptualLoad, pe }`. It is not copied into the task log. The analysis joins the two by `ctxId`.

**Effect on planning.** Simple, explicit rules, with no weights and no recommendation model:

| Choice | Effect |
|---|---|
| Not relevant to me / Already knew this topic | The topic is not chosen again while its pool has other topics |
| More content like this | Where the planner already has a free choice between kinds of content (for example a second general context on the same day), that kind is preferred. An open field angle marked this way is exempt from the 14-day avoidance, because it yields a new sub-topic each time |
| Relevant to me | Recorded for analysis. It does not change topic selection |

- The latest choice on a topic replaces earlier ones.
- Feedback never changes the distribution rule.
- Feedback never reaches the adaptive engine (relevance is not performance).

**Internal analysis.** `PE.analyze(taskLog, days)` gives task counts, average raw score and feedback counts by category, kind, familiarity and conceptual load. It is shown in a closed "נתוני התאמה אישית" section on the progress screen. Nothing reads it back. Conclusions are deferred to Phase 3, after real usage.

## Tests

| Test | Result |
|---|---|
| `node tests/personalization.test.js` | 5 profiles × 28 days: all contexts present; all three categories every day; the primary category gets 2–3 of 5; no topic reused across skills on a day; secondary goals represented; fixed-topic repeats inside 14 days ≤ 10% (0–8 of 140 seen); both professional kinds present; determinism; field normalization; prompt text |
| `node tests/simulate.js` | The adaptive engine is unchanged: all expectations met |
| Headless browser with fake AI | 37/37 checks (including Phase 2: the feedback card in five modules, storage, toggle, survival after a reload, no effect on the adaptive profiles, the rejected topic not planned for 40 days, the internal analysis section): migration, prompts, rubric-v3, task records, regeneration of unstarted groups only, unchanged request count, all six modules, onboarding with a primary goal |

## Limitations

- The topic lists are hand-written. Only software has a curated field list. Other fields depend on Gemini to choose a good sub-topic.
- `conceptual_load` from Gemini is an estimate. It is stored but not used yet.
- Content quality and relevance have not been checked with real Gemini output or real users.

## Decisions (updated in v1.15)

1. **Changing the level in settings:** approved and implemented. The evidence is kept (`AE.rebase`, see ADAPTIVE_ENGINE.md).
2. **The "0.2 levels per result" cap** does not exist in `irt-bayes-1`. Nothing to change.
3. **Familiarity and conceptual load:** recorded but not used for proficiency, until Phase 3 has real data. See ADAPTIVE_ENGINE.md.
4. **Audience:** women. The interface and the AI's Hebrew use feminine singular.
5. **Still open:** the label of the `reading` goal ("קריאה והבנה"), which now drives growth content.
