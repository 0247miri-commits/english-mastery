/* English Mastery — English Through Music: catalog logic (ml-1)
 * Pure logic shared by the app and the validation script. No network calls of its own (the app fetches the files).
 * Governance: a song is visible to learners ONLY when isPublished === true AND every rights item it uses is "approved".
 * Songs never feed the adaptive engine (spec: performance here does not change skill levels).
 */
(function (root) {
  'use strict';
  const VERSION = 'ml-1';
  const DIMS = ['vocabulary', 'idioms', 'structure', 'clarity', 'speed', 'unfamiliar'];   // 0 (A2) … 4 (C2), same scale as the engine
  const RIGHTS = ['audio', 'lyrics', 'translations'];

  // Which rights a song actually needs: lyrics only if it shows lyrics, translations only if it has any.
  function rightsNeeded(song) {
    const need = ['audio'];
    if ((song.lyrics || []).length) need.push('lyrics');
    const hasTr = (song.lyrics || []).some(s => s.translation_he || (s.lines || []).some(l => l.he));
    if (hasTr) need.push('translations');
    return need;
  }
  function isVisible(song) {
    if (!song || song.isPublished !== true) return false;
    const r = song.contentRightsStatus || {};
    return rightsNeeded(song).every(k => r[k] === 'approved');
  }
  // Song difficulty = linguistic complexity across the dimensions (not genre or tempo alone).
  // An explicit difficultyLevel (0–4) set by the owner wins; otherwise the mean of the dimensions.
  function levelOf(song) {
    if (Number.isFinite(song.difficultyLevel)) return song.difficultyLevel;
    const d = song.difficulty || {}, v = DIMS.map(k => d[k]).filter(Number.isFinite);
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 4) / 4 : 2;
  }
  // Fit to the learner: listening and vocabulary estimates (engine means, 0–4).
  function fit(song, listening, vocabulary) {
    const me = (listening + vocabulary) / 2, gap = levelOf(song) - me;
    if (gap > 1.25) return 'hard';
    if (gap > 0.5) return 'stretch';
    if (gap < -0.75) return 'easy';
    return 'match';
  }
  function recommend(songs, listening, vocabulary) {
    const order = { match: 0, stretch: 1, easy: 2, hard: 3 };
    return songs.map(s => ({ song: s, fit: fit(s, listening, vocabulary) }))
      .sort((a, b) => order[a.fit] - order[b.fit] || Math.abs(levelOf(a.song) - (listening + vocabulary) / 2) - Math.abs(levelOf(b.song) - (listening + vocabulary) / 2));
  }
  const allLines = song => (song.lyrics || []).flatMap(s => s.lines || []);

  // Structural validation (used by tests/songs.validate.js before publishing). Returns a list of problems.
  function validate(song, opts = {}) {
    const e = [], need = s => { if (!song[s]) e.push(`missing "${s}"`); };
    ['id', 'title', 'artist', 'audioSource', 'learningObjectives', 'contentRightsStatus'].forEach(need);
    if (song.id && !/^[a-z0-9-]+$/.test(song.id)) e.push('id: use lower-case letters, digits and "-" only');
    if (typeof song.isPublished !== 'boolean') e.push('isPublished must be true or false');
    const r = song.contentRightsStatus || {};
    RIGHTS.forEach(k => { if (r[k] && !['approved', 'pending', 'not-required'].includes(r[k])) e.push(`contentRightsStatus.${k}: "approved", "pending" or "not-required"`); });
    if (song.isPublished && !isVisible(song)) e.push('published, but rights are not all approved: it will stay hidden');
    const a = song.audioSource || {};
    if (a.type !== 'file') e.push('audioSource.type: only "file" (your own audio file) is supported in this version');
    if (a.type === 'file' && !a.src) e.push('audioSource.src missing');
    if (opts.fileExists && a.src && !opts.fileExists(a.src)) e.push(`audio file not found: songs/${a.src}`);
    if (!Number.isFinite(levelOf(song))) e.push('difficulty missing');
    const ids = new Set(); let prevEnd = 0;
    allLines(song).forEach(l => {
      if (!l.id) e.push('a lyrics line has no id'); else if (ids.has(l.id)) e.push(`duplicate line id ${l.id}`); else ids.add(l.id);
      if (!l.en) e.push(`line ${l.id}: no text`);
      if (l.t) { if (!(l.t[0] >= 0 && l.t[1] > l.t[0])) e.push(`line ${l.id}: bad timing`); if (l.t[0] < prevEnd - 0.01) e.push(`line ${l.id}: starts before the previous line ends`); prevEnd = l.t[1]; }
    });
    (song.exercises || []).forEach((x, i) => {
      if (!['gap', 'meaning', 'interpret', 'repeat'].includes(x.type)) e.push(`exercise ${i + 1}: unknown type "${x.type}"`);
      if (x.line && !ids.has(x.line)) e.push(`exercise ${i + 1}: unknown line "${x.line}"`);
      if (x.type === 'gap' && (!x.text || !String(x.text).includes('___') || !(x.answers || []).length)) e.push(`exercise ${i + 1}: gap needs text with ___ and answers`);
      if ((x.type === 'meaning' || x.type === 'interpret') && !(Array.isArray(x.options) && Number.isInteger(x.answer) && x.options[x.answer] != null)) e.push(`exercise ${i + 1}: options/answer`);
    });
    (song.listeningQuestions || []).forEach((q, i) => { if (!(Array.isArray(q.options) && Number.isInteger(q.answer) && q.options[q.answer] != null)) e.push(`listening question ${i + 1}: options/answer`); });
    return e;
  }

  const MusicLib = { VERSION, DIMS, RIGHTS, rightsNeeded, isVisible, levelOf, fit, recommend, validate, allLines };
  if (typeof module !== 'undefined' && module.exports) module.exports = MusicLib; else root.MusicLib = MusicLib;
})(typeof window !== 'undefined' ? window : globalThis);
