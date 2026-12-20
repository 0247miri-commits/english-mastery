# English Through Music

Two kinds of songs:
1. **My songs (in the app, v1.29).** The learner presses "+ הוספת שיר", chooses an English audio file (up to 14 MB) and Gemini builds
   the lesson: lyrics with timings, Hebrew translation, vocabulary, listening questions and exercises. Private to that device.
2. **Library songs (files on GitHub).** Curated by the owner, with the publishing gate below.

## My songs: how it works
- One Gemini request per song (audio sent inline, JSON answer). Groq cannot listen to audio, so a Gemini key is required.
- If Google blocks the transcription (finishReason RECITATION, usually copyright), the app asks the learner to paste the lyrics.
  Then the lyrics stay on the device and Gemini returns only timings, translations and materials by line number.
- The app cleans the answer: timings sorted, clamped to the file, no overlaps; gap exercises are rebuilt locally from the line
  (an exercise whose word is not in the line is dropped); invalid questions are dropped.
- `content_flags` (romance, alcohol, violence, religion, profanity, other) are shown as a notice before saving and on the song page.
- Storage: IndexedDB `mysong:<id>` (song JSON, same format as library songs, id `my:<id>`) and `mysongaudio:<id>` (the audio Blob).
  The backup file includes the song data but not the audio; restoring a backup keeps the audio already on the device.
- "המילים מוקדם/מאוחר יותר" shifts the timings by 0.5 s steps per song (stored in the song progress), for all songs.

## Lyrics search and lyrics editor (v1.31)
- "🔎 חיפוש המילים בגוגל" (add-song dialog and the builder's paste dialog) opens a Google search for "<title> <artist> lyrics" in a new tab.
  The learner copies the lyrics from a site she chooses and pastes them; Gemini then only times and translates them. Nothing is fetched automatically.
- "✏️ עריכת המילים" on the song page (personal songs; library songs in preview mode): fix a line or translation, change timings
  (⏱ sets the start to the current playback moment, ▶ plays the line), add or delete lines. No AI request.
  Exercises and vocabulary follow the edit: gap texts are rebuilt, items tied to a deleted line are dropped or unlinked.
  Personal songs are saved on the device; for a library song the corrected `<id>.json` is downloaded, to replace on GitHub.
- While Gemini prepares a song (or the builder runs), the Mastery Moment cards are shown.

## Building the base library from a folder (owner tool, v1.30)
Settings > Song library > "בניית ספרייה מתיקיית שירים".
1. Choose the folder of English songs. Files already in the library (matched by original file name, `sourceFile`) and files over 14 MB are skipped,
   so the work can be done in several rounds (the free tier has a daily request limit).
2. Start: one Gemini request per song, one after another, with a short pause; on a rate limit the tool waits a minute and retries.
3. Blocked songs (copyright) get a "paste lyrics" button. Songs with content flags are unchecked by default.
4. Tick the rights checkbox only if you may publish the audio and lyrics to everyone; otherwise the songs are drafts.
5. Download the zip: `songs/<id>.json`, `songs/audio/<id>.<ext>` and a merged `songs/catalog.json`. Upload the `songs` folder to GitHub
   (the web upload takes up to 100 files at a time; each song is 2 files).

### Interruptions (v1.33)
- The build job lives outside the screen: opening the app in another window, leaving the builder screen or coming back does not
  stop it or clear the table. The window that runs it shows "the work continues here in the background".
- Each finished song is cached on the device (`bcache:<file name>|<size>`). After closing the app, choosing the same folder again
  restores the finished songs without new Gemini requests. Cache entries are removed once the song is in the live catalog.
- Closing the window while the job runs asks for confirmation.
- Song data (`bcache:`, `mysong:`, `mysongaudio:`) is saved even in an inactive window; learning data still is not.

### Growing the library later (v1.32)
- Run the builder again any time, with a folder or with single files. Songs already in the live catalog are skipped; the zip's
  `catalog.json` keeps every existing song and adds the new ones. Upload each zip before preparing the next one, because the
  builder merges with the catalog that is live on the site.
- A personal song can be moved to the base library without another Gemini request: on its page, in preview mode,
  "📚 הוספה לספריית הבסיס" downloads the same kind of zip.

## Library songs: adding one by hand

## Files
```
songs/
  catalog.json          list of song ids, in any order
  <id>.json             one file per song
  audio/<file>.mp3      the audio (mp3 or m4a, keep it small: 64–96 kbps mono is enough)
```

## Adding a song
1. Copy `songs/demo-small-steps.json` to `songs/<new-id>.json` (id: lowercase letters, digits and `-`).
2. Put the audio in `songs/audio/` and set `audioSource.src` to `audio/<file>`.
3. Fill in title, artist, intro, learningObjectives, difficulty, lyrics with timings, vocabulary, questions and exercises.
4. Add the id to `catalog.json`.
5. Run `node tests/songs.validate.js`. Fix anything it reports.
6. Turn on Settings > Song library > preview, and check the song in the app.
7. Publish: set `"isPublished": true` and set the rights to `"approved"` (see below). Upload the files to GitHub.

## Publishing gate (rights)
`contentRightsStatus` has `audio`, `lyrics` and `translations`, each `"approved"`, `"pending"` or `"not-required"`.
A song is shown to learners only when `isPublished` is true **and** every right it needs is `"approved"`:
audio always; lyrics if the song shows lyrics; translations if any line has a Hebrew translation.
Mark a right as approved only when you actually hold permission (or it is your own or a public-domain work).
Published song lyrics are usually protected even when the audio is yours to use.

## Timings
Each line has `"t": [start, end]` in seconds. Lines must not overlap. With timings, the app highlights the current
line and offers line and section replay. Without timings (leave `t` out on all lines) the lyrics show as plain text.
A quick way to find timings: play the file in any player and note when each line starts.

## Difficulty
`difficulty` holds six dimensions on the engine's 0–4 scale (0 = A2, 1 = B1, 2 = B1+/B2, 3 = B2+/C1, 4 = C2):
vocabulary, idioms, structure, clarity, speed, unfamiliar. The level is their mean, or `difficultyLevel` if you set it.
The library orders songs by fit to the learner's listening and vocabulary estimates.

## Exercise types
- `gap`: `text` with `___`, `answers` (any accepted answer).
- `meaning`, `interpret`: `q`, `options`, `answer` (index).
- `repeat`: `line`; the learner hears the line and says it (speech check when the browser supports it).

## What songs do not do
- No AI requests. Vocabulary added from a song is built from the song file.
- No change to the adaptive engine levels. Songs are logged in the day record and appear in Learning history.
- The audio is loaded whole into memory before playing, so exact line replay works on GitHub Pages and on the local launcher.
