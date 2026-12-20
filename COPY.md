# English Mastery — Interface copy (app v1.20)

This version implements the "UI Copywriting & Content Specification".

**Language decision (an assumption; the question was left unanswered):**
- The interface stays in Hebrew, in feminine singular, written in the spec's voice.
- The brand lines stay in English, for example "Master English. Build Your Future." and the daily line on the home screen.

**Features skipped, as approved:** achievements, learning history and a separate profile page. They will be considered later as features of their own.

## Where the text lives

`UI_TEXT` at the top of the main script holds:

| Key | Content |
|---|---|
| `brandLine`, `dailyLines` | English brand lines. One daily line is chosen per date, so it never changes on every screen |
| `dashboard` | Home screen wording for each state: first visit, a regular day, back after a break, all done |
| `status` | Task status labels |
| `tasks.<skill>` | What the task develops (`intro`), what to do (`instruction`), loading text, completion text |
| `feedback` | Right and wrong wording, varied by question so the same phrase does not repeat |
| `errors` | Error messages without provider names, status codes or internal details |

Text that is specific to one screen stays next to its markup.

## Main changes

| Area | Change |
|---|---|
| Navigation | בית · אוצר המילים שלי · ההתקדמות שלי · הגדרות. The header line is now BUILD YOUR FUTURE |
| Task names | Short and consistent: קריאה, אוצר מילים, דקדוק, דיבור, כתיבה, האזנה |
| Onboarding | Spec 4.1–4.6: the brand line, a headline, a personalization block ("הלמידה שלך. המטרות שלך. ההתקדמות שלך."), the field, goals and level questions with their explanations, the button "בניית מסלול הלמידה שלי" and a confirmation message |
| Goals | תקשורת מקצועית, פיתוח קריירה וראיונות עבודה, אנגלית אקדמית, דיבור בביטחון ושיחה יומיומית, אנגלית לנסיעות, קריאה מתקדמת והעשרה (the stored keys did not change) |
| Home | "ברוכה הבאה" or "ברוכה השבה" headline. A subtitle for each state: first visit, a regular day ("מוכנה לצעד הבא?"), back after a break (without guilt), all done. Statuses: חדשה, בתהליך, הושלמה |
| Task pages | Each task shows what it develops under the title, and a specific instruction where the work happens |
| Buttons | One consistent set: "סיום המשימה", "שליחת הכתיבה", "שליחת התשובה", "התחלת הקלטה", "האזנה חוזרת", "לנסות שוב", "שמירת השינויים", "להמשך הלמידה: …" |
| Feedback | Right: "נכון.", "בדיוק כך.", "נכון. ההבנה שלך מדויקת.". Wrong: "לא בדיוק…" plus a specific direction. Writing and speaking feedback sections: מה עשית טוב · מה כדאי לשפר · ניסוח טבעי יותר. "הערה על הגייה" became "הערה על זיהוי הדיבור" (there is no pronunciation analysis) |
| Task done | "המשימה הושלמה." with a supporting line, the task's own completion message, and "להמשך הלמידה" / "לסיכום ההתקדמות" |
| Listening | States that the recording uses a computer-generated voice |
| Empty states | First-time progress screen. An empty word bank, with a separate message for a filter that shows nothing |
| Errors | Clear, respectful messages. The technical details were removed, and setup errors still point to settings |
| Settings | העדפות תצוגה · פרופיל הלמידה · ימי מנוחה, with explanations from spec section 10 |

## Fixed along the way

Onboarding did not save the profile immediately: a `//` comment hid `await saveProfile()`. The profile was saved later by other actions, so no data was lost.

## Checks

| Check | Result |
|---|---|
| Browser regression | 47/47 |
| Home screen | 10/10 |
| Home fits the window on 15 desktop sizes | Yes, including the longest "back after a break" message |
