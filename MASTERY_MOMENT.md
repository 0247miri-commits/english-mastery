# The Mastery Moment (`mm-1`, app v1.21)

A branded loading experience shown while a task is being generated. **It is entirely local:**
- no AI requests
- no network
- no dependency on Gemini
- no connection to the adaptive or personalization engines

## Phase 1 — what was there

| Question | Answer |
|---|---|
| Loading control | One shared function, `withLoading(el, key, fn, label)`, used by all six task screens: Reading and Vocabulary through `ensureReading`, Grammar through `ensureGrammar`, Speaking, Writing and Listening through `ensureTasks` |
| Flash on cached tasks | The function drew a spinner **immediately**, even when the task already existed |
| Pre-existing race | Leaving a screen during a slow load let the late result draw the old screen over the new one |

The Mastery Moment is built into `withLoading` only, so no loading logic is duplicated. Evaluation waits (checking writing or speaking) keep their short in-button status, because they are not task generation.

## Lifecycle

| Time | What appears |
|---|---|
| 0–0.9 s | Nothing large. A cached task opens at once with no loading screen |
| 0.9 s | A subtle indicator: three dots and the task's own loading text |
| 2.4 s | The Mastery Moment card: brand label, "Your next step is taking shape.", the loading text, one insight |
| Every 14 s on long waits | A new insight fades in |
| Task ready or request failed | Every timer is cleared. On failure, the error card appears with "לנסות שוב" |

A navigation counter (`navSeq`) stops a stale load from writing over a newer screen. This also fixes the earlier race.

There is no percentage, and nothing claims the task is ready before it is.

## Content library: `mastery-moments.js`

| Category | Items | What they are |
|---|---|---|
| English insights | 30 | Natural phrasing, grammar traps, collocations, register, listening and reading strategies, and a false friend for Hebrew speakers |
| Professional insights | 24 | 13 on software, 11 on general professional communication and work practice |
| Growth & mindset | 16 | Grounded in learning research: retrieval, spacing, desirable difficulty |
| **Total** | **70** | |

Each item has `id`, `category`, `title`, `content`, an optional `explanation`, `relatedSkills` and `relatedFields`.

**To add content:** append an item to the matching array. The selection code does not need to change.

## Selection

`MasteryMoments.get({ skill, field, recentIds, turn })`:
- **Category cycle:** English → professional → English → professional → growth. English and professional insights get the main emphasis, as the spec asks, and growth stays present. A fixed cycle guarantees variety without random percentages.
- **Field:** a software learner gets software insights first among the professional ones. Other fields never see software-only items.
- **Skill:** items related to the current skill are preferred, but not twice in a row, so relevance does not become repetition.
- **Recency:** an item never repeats immediately. Items from the last 24 are avoided. If everything was shown recently, the least recent are used, so the function never fails.
- **History:** the last 24 ids and a turn counter, kept in `localStorage`. This is best effort, with an in-memory fallback.

## Tests

| Test | Result |
|---|---|
| `node tests/mastery-moments.test.js` | Library size and metadata, unique ids and content, at least 3 English insights per skill, no immediate repeats, no repeats within 24 picks, the category cycle (80/80/40 in 200 picks), skill-aware but varied, field rules, never fails, about 0.01 ms per pick |
| Browser lifecycle | 16/16: nothing in the first second, subtle indicator at about 1 s, card at about 2.4 s, the task replaces it, no extra AI requests, cached tasks open at once, slow failure ends in a clean error, no stale timer brings it back, leaving mid-load is safe, rotation on long waits, works with no connection to the AI |

## mm-2 (v1.34): more motivation, more fields
- Library: 146 insights. 30 English, 60 professional, 56 growth & motivation (20 on learning a language, 20 general motivation, the earlier 16).
- Cycle: English, growth, professional, English, growth, professional: a third each.
- Professional fields: software (13), education (8), health (8), office and accounting (8), and 23 general ones for everybody.
  `domainOf(field)` matches the profile field in English or Hebrew (e.g. מורה, גננת, אחות, רופאה, הנהלת חשבונות, מזכירה).
  A learner sees her own field's insights and the general ones, never another field's.
