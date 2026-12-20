# English Mastery — Progress insights (`pi-1`, app v1.16)

`progress-insights.js` turns evidence the app already has into progress statements.
- **No new data and no AI requests.** It reads the adaptive engine's estimates and the task log.
- **Nothing is claimed without evidence.** When the evidence is not strong enough, the app says nothing, or says that it is still collecting data.

## Where the learner sees it

| Place | Content |
|---|---|
| End of each task | A first success at a level higher than ever before in that skill, if this task was one. One focus line taken from this task's own answers or rubric. In Vocabulary: how many words are due for review tomorrow. The existing next-task button is kept |
| Progress screen, new card "מה את יכולה לעשות היום באנגלית" | Per skill: a can-do statement for the estimated level, then any development statements |

## Rules

| Statement | Shown only when | Why this threshold |
|---|---|---|
| Can-do for the estimated level | Engine confidence is at least "medium" (sd < 0.4) | The engine's own threshold. Otherwise: "עוד אוספת נתונים (n משימות)" |
| "First time you succeeded at level X" | This task was a success and its level label is higher than every earlier successful task in the skill. The very first success never counts | Success = performance ≥ `AE.TARGET[skill]`, the success rate the engine aims for |
| "In the last two weeks you succeeded at level X, higher than before" | The highest successful level in the last 14 days has a higher label than everything before | Same as above. 14 days matches the topic-history window |
| "The estimate rose from X to Y" | The rise exceeds twice the combined sd of the two estimates (≈95%) and the label changes. It is compared with the estimate 14 days ago, or else with the first reliable estimate (sd < 0.4) | A standard statistical criterion. It is conservative, because the two estimates share evidence |
| Writing/Speaking: strength or focus | A rubric dimension's sub-estimate differs from the skill estimate by more than twice its sd | Same criterion |
| Focus after a task | Reading/Listening: question types answered wrongly. Grammar: topics with mistakes. Writing/Speaking: the dimension(s) with the lowest score, only if the scores differ | It reads only this task's results |

**Honesty notes in the interface:**
- Listening capability is described as based on the app's computer-generated recordings.
- Speaking capability is described as based on the transcript, without pronunciation.

**Storage:**
- Task records now store `perf`. For older records it is recomputed the same way the engine computes it.
- The completion insight is stored once in `progress[skill].insight`.

## Tests

| Test | Result |
|---|---|
| `node tests/insights.test.js` | No claim without evidence. A stable learner gets no "improved" claim. Real improvement is reported, both long ago and in the last two weeks. A learner whose results got worse gets no improvement claim. First-success and new-best rules. Focus lines. Old records are handled |
| Browser | 47/47 |

## Returning and short sessions (app v1.17)

| Change | Rule |
|---|---|
| Study day | At least one completed task. Before v1.17 a day needed 3 tasks or 20 minutes, so short sessions did not count |
| Welcome back | Shown on the home screen when at least one planned day (not a rest day) was skipped since the last study day and nothing has been done yet today. It says the progress is saved. If the engine marked a skill as `returning` (absence of more than 10 days), it adds that the first tasks will update the estimate and that the level returns quickly when the skills are still there. It never counts missed days or mentions a lost streak. It disappears after the first completed task |
| Streak | No longer a headline. The main number is "ימי לימוד ב־30 הימים האחרונים". The current streak appears in small text only when it is 2 or more, and is never shown as 0 |
| Next step | A card at the top of the home screen. It offers to continue a task that was already started, otherwise the first task not done. When everything is done, it offers word review or the progress screen |
| "יש לי רק כמה דקות" | Opens the shortest task not done, by the estimated minutes each module already has (`MODULES.min`). Text: "גם משימה אחת קצרה נחשבת יום לימוד, וההתקדמות נשמרת גם אם עוצרים באמצע" |

Browser test: `/tmp/t/home.py`, 10/10.

## Achievements, learning history, profile (app v1.26)

### Achievements
- Computed by `PI.achievements()` from existing data. Nothing new is collected.
- The first date each one was earned is stored in `profile.achievements`.

| Achievement | Earned when |
|---|---|
| צעדים ראשונים · First Steps | A completed task in all six skills |
| לומדת עקבית · Consistent Learner | At least 3 study days in each of the last 4 weeks. Consistency, not a streak |
| בונה אוצר מילים · Vocabulary Builder | 50 words in productive use (passed all review stages) |
| חוקרת קריאה · Reading Explorer | Successful reading in all three content kinds |
| מתקשרת בבהירות · Clear Communicator | 3 times with clarity (writing) or coherence (speaking) scored 8+. Rubric scores are relative to the task level |
| פיתוח אנגלית מקצועית · Professional English Development | 5 successful tasks on professional-knowledge content |
| <Skill> Progress (×6) | Evidence of improvement only: a new task level, or a clear rise in the estimate (`developments()`) |

**Where they appear:**
- On the progress screen.
- In the task completion box, when a task earns a new one.

**Tests:** `node tests/insights.test.js`.

### Learning history (`#history`)
- Every study day, newest first, grouped by month.
- For each task: status, score, task level and topic.
- Past reading texts, writing and speaking answers can be opened again, with their feedback.

### Profile (`#profile`)
- Learner facts: since when, study days, completed tasks, words in active use.
- The profile fields: field, goals, primary goal, level, rest days. The save logic is unchanged: a level change keeps the evidence (`AE.rebase`), and only tasks not yet started are regenerated.
- Settings keep only learning preferences: words per day and voices.

### Writing and speaking feedback
The evaluation also returns `next_step_he`: one concrete thing to focus on next. It is shown as "הצעד הבא שלך". It is part of the same request, so there are no extra AI calls.

### Navigation and race safety
- Each render draws into its own container. A slower view that finishes late can never draw over a newer screen.
