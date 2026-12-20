// Validates the song catalog before uploading: node tests/songs.validate.js
// Checks every song file listed in songs/catalog.json (structure, timings, exercises, audio file present, rights gate),
// then runs a few unit checks on the publishing gate and the difficulty fit.
const fs = require('fs'), path = require('path'), assert = require('assert');
const ML = require('../music-library.js');
const dir = path.join(__dirname, '..', 'songs');
let bad = 0;
const cat = JSON.parse(fs.readFileSync(path.join(dir, 'catalog.json'), 'utf8'));
for (const id of cat.songs || []) {
  const f = path.join(dir, id + '.json');
  if (!fs.existsSync(f)) { console.log(`✗ ${id}: songs/${id}.json not found`); bad++; continue; }
  let song; try { song = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { console.log(`✗ ${id}: JSON error: ${e.message}`); bad++; continue; }
  if (song.id !== id) { console.log(`✗ ${id}: the "id" inside the file is "${song.id}"`); bad++; }
  const errs = ML.validate(song, { fileExists: src => fs.existsSync(path.join(dir, src)) });
  const vis = ML.isVisible(song) ? 'visible to learners' : 'hidden (not published or rights not approved)';
  if (errs.length) { bad++; console.log(`✗ ${id}:`); errs.forEach(e => console.log('   - ' + e)); }
  else console.log(`✓ ${id}: level ${ML.levelOf(song)}, ${ML.allLines(song).length} lines, ${vis}`);
}
// unit checks
const base = { id: 'x', title: 'T', artist: 'A', isPublished: true, audioSource: { type: 'file', src: 'a.mp3' }, learningObjectives: ['o'],
  contentRightsStatus: { audio: 'approved' }, lyrics: [{ section: 'V', lines: [{ id: 'l1', t: [0, 2], en: 'hi', he: 'היי' }] }] };
assert.strictEqual(ML.isVisible(base), false, 'lyrics + translation need their own approval');
assert.strictEqual(ML.isVisible({ ...base, contentRightsStatus: { audio: 'approved', lyrics: 'approved', translations: 'approved' } }), true);
assert.strictEqual(ML.isVisible({ ...base, isPublished: false, contentRightsStatus: { audio: 'approved', lyrics: 'approved', translations: 'approved' } }), false);
assert.strictEqual(ML.isVisible({ ...base, lyrics: [] }), true, 'audio-only song needs audio rights only');
assert.strictEqual(ML.fit({ difficultyLevel: 2 }, 2, 2), 'match');
assert.strictEqual(ML.fit({ difficultyLevel: 3 }, 2, 2), 'stretch');
assert.strictEqual(ML.fit({ difficultyLevel: 4 }, 2, 2), 'hard');
assert.strictEqual(ML.fit({ difficultyLevel: 0.5 }, 2, 2), 'easy');
assert.ok(ML.validate({ ...base, lyrics: [{ lines: [{ id: 'a', t: [0, 3], en: 'x' }, { id: 'b', t: [2, 4], en: 'y' }] }] }).some(e => e.includes('before the previous')));
console.log(bad ? `\n${bad} song(s) need fixing.` : '\nAll songs valid. Unit checks passed.');
process.exit(bad ? 1 : 0);
