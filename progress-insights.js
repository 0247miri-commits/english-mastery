/* English Mastery — Progress insights (pi-1).
 * Turns existing evidence into truthful progress statements. Pure logic: no storage, no AI requests.
 * Every statement is derived from data; when the evidence is not strong enough, nothing is claimed.
 *   - Capability ("what you can do now"): a can-do description of the estimated level, shown only when the
 *     engine's own confidence is at least "medium" (sd < 0.4, the engine's existing threshold).
 *   - Development: (a) a first success at a higher task level than ever before; (b) an estimate rise larger
 *     than twice the combined uncertainty of the two estimates (a standard ~95% criterion).
 *   - Focus: what went less well in this task, read directly from its answers or rubric.
 * Success = performance at or above the engine's target success rate for that skill (AE.TARGET).
 */
(function (root) {
  'use strict';
  const VERSION = 'pi-1';
  const CEFR = ['A2', 'B1', 'B2', 'C1', 'C2'];
  const band = x => Math.min(4, Math.max(0, Math.floor(x + 0.25)));
  // Ordinal of the displayed label (same rule as AE.label: A2, A2+, B1, ...), so that a "higher level" is always visibly higher.
  const rank = x => { const k = band(x); return k * 2 + (x - k >= 0.25 && k < 4 ? 1 : 0); };

  // Can-do statements per skill and CEFR band (written for this app, inspired by the CEFR can-do approach).
  const CAN_DO = {
    reading: ['להבין הודעות וטקסטים קצרים ופשוטים על נושאים מוכרים',
      'להבין טקסטים ברורים על נושאים מוכרים, כולל הסברים מקצועיים פשוטים',
      'להבין מאמרים והסברים מקצועיים באורך בינוני, כולל עמדות ונימוקים',
      'להבין טקסטים ארוכים ומורכבים, כולל תיעוד טכני ומשמעות שלא נאמרת במפורש',
      'להבין כמעט כל טקסט כתוב, כולל ניסוחים מורכבים ודקויות של סגנון'],
    vocabulary: ['להשתמש במילים יומיומיות נפוצות',
      'להבין ולהשתמש באוצר מילים כללי ובמונחים מקצועיים בסיסיים',
      'להשתמש במגוון רחב של מילים, צירופים ופעלים מורכבים (phrasal verbs)',
      'לבחור מילים מדויקות ולהבחין בין גוונים של משמעות ובין משלבים',
      'להשתמש באוצר מילים עשיר ונדיר, קרוב לרמה של דוברת ילידית'],
    grammar: ['לבנות משפטים פשוטים ונכונים בזמנים הבסיסיים',
      'להשתמש נכון בזמנים העיקריים ובמשפטים מורכבים פשוטים',
      'לבטא סיבה ותוצאה, תנאי וניגוד במבנים מגוונים',
      'להשתמש במבנים מורכבים בדיוק, כולל הסתייגות וניסוח עקיף',
      'לשלוט במבנים עדינים ולהתאים אותם לסגנון ולמשלב'],
    speaking: ['לענות בקצרה על שאלות בנושאים מוכרים',
      'לתאר חוויות ולהסביר דעה בפשטות',
      'להסביר רעיון, לנמק עמדה ולתת דוגמה בדיבור רציף',
      'להסביר נושאים מורכבים, להשוות בין חלופות ולהתאים את הסגנון למצב',
      'לדבר בחופשיות ובדיוק על כמעט כל נושא'],
    writing: ['לכתוב הודעות קצרות ופשוטות',
      'לכתוב טקסט קצר ומחובר עם מטרה ברורה',
      'לכתוב טקסט מאורגן עם נימוקים, בטון שמתאים למצב',
      'לכתוב טיעון מבוסס, לשקול אפשרויות ולשנות משלב לפי הצורך',
      'לכתוב בבהירות ובסגנון מלוטש כמעט בכל סוג של טקסט'],
    listening: ['להבין דיבור ברור ואיטי בנושאים מוכרים',
      'להבין את העיקר בשיחות ברורות בנושאים מוכרים',
      'להבין שיחות והסברים בקצב טבעי, כולל פרטים ונימוקים',
      'להבין דיבור מהיר, ביטויים ומשמעות שלא נאמרת במפורש',
      'להבין כמעט כל דיבור, גם מהיר ומורכב']
  };
  const SUBTYPE_HE = { detail: 'שאלות על פרטים', main_idea: 'הבנת הרעיון המרכזי', vocab_in_context: 'משמעות מילים מתוך ההקשר',
    inference: 'הסקת מסקנות (inference)', author_intent: 'כוונת הכותב', comprehension: 'שאלות הבנה', critical: 'פרשנות ביקורתית' };
  const DIM_HE = { clarity: 'בהירות', conciseness: 'תמציתיות', precision: 'דיוק', tone: 'טון ומשלב', grammar: 'דקדוק', vocabulary: 'אוצר מילים',
    naturalness: 'טבעיות', fluency: 'שטף', coherence: 'סדר והיגיון', register: 'משלב', complexity: 'מורכבות' };
  // Hebrew list with a prefix letter: ['א','ב','ג'] + 'ל' → "לא, לב ולג"
  const iso = x => '\u2066' + x + '\u2069';   // keep "B2+" left-to-right inside Hebrew text
  const heList = (xs, pre) => xs.length < 2 ? pre + (xs[0] || '') : xs.slice(0, -1).map(x => pre + x).join(', ') + ' ו' + pre + xs[xs.length - 1];
  const SKILL_HE = { reading: 'קריאה', vocabulary: 'אוצר מילים', grammar: 'דקדוק', speaking: 'דיבור', writing: 'כתיבה', listening: 'האזנה' };

  // Performance (0..1) of a task-log record. Newer records store it; older ones are recomputed the same way the engine does.
  function perfOf(rec) {
    if (rec.perf != null) return rec.perf;
    if (rec.items?.length) return rec.items.filter(i => i.correct).length / rec.items.length;
    const sc = rec.rubric?.scores; if (sc) {
      const dims = Object.entries(sc).filter(([d, v]) => Number.isFinite(v) && (!rec.rubric.overallDims || rec.rubric.overallDims.includes(d))).map(([, v]) => v);
      if (dims.length) return dims.reduce((a, b) => a + b, 0) / dims.length / 10;
    }
    return null;
  }
  const succeeded = (rec, target) => { const p = perfOf(rec); return p != null && p >= target; };

  // Capability now. est: AE.estimate(skill state).
  function capability(skill, est, n) {
    if (est.confidence === 'low' || !CAN_DO[skill]) return { known: false, text: n ? `עוד אוספת נתונים (${n} משימות עד עכשיו)` : 'עוד אין מספיק משימות' };
    return { known: true, band: CEFR[band(est.mean)], text: CAN_DO[skill][band(est.mean)] };
  }

  // First success at a task level higher than every earlier success of this skill. Returns the level or null.
  function newBest(records, skill, rec, target) {
    if (!succeeded(rec, target)) return null;
    const earlier = records.filter(r => r.skill === skill && r !== rec && (r.ts || 0) < (rec.ts || Infinity) && succeeded(r, target));
    if (!earlier.length) return null;   // the first success is a start, not an improvement
    const best = Math.max(...earlier.map(r => r.level ?? -Infinity));
    return rank(rec.level) > rank(best) ? rec.level : null;
  }

  // Development statements for one skill. sk: engine skill state; records: task log; today: YYYY-MM-DD.
  function developments(skill, sk, records, today, AE, windowDays = 14) {
    const out = [], target = AE.TARGET[skill] || 0.75, cutoff = Date.parse(today + 'T00:00:00Z') - windowDays * 86400000;
    const mine = records.filter(r => r.skill === skill).sort((a, b) => (a.ts || 0) - (b.ts || 0));
    const recent = mine.filter(r => (r.ts || 0) >= cutoff), before = mine.filter(r => (r.ts || 0) < cutoff);
    // (a) highest successful task level: recent window vs. everything before it
    const top = list => { const s = list.filter(r => succeeded(r, target) && r.level != null); return s.length ? Math.max(...s.map(r => r.level)) : null; };
    const tr = top(recent), tb = top(before);
    if (tr != null && tb != null && rank(tr) > rank(tb)) out.push({ kind: 'new-level', text: `בשבועיים האחרונים הצלחת במשימות ${SKILL_HE[skill]} ברמה ${iso(AE.label(tr))}, גבוהה יותר מכל מה שהצלחת בו קודם (${iso(AE.label(tb))})` });
    // (b) estimate change, only when clearly larger than the uncertainty
    const hist = [...(sk.longHistory || []), ...(sk.history || [])].filter(h => h.mean != null && h.sd != null && Date.parse(h.d + 'T00:00:00Z') <= cutoff).sort((a, b) => a.d.localeCompare(b.d));
    const then = hist[hist.length - 1], now = AE.estimate(sk);
    if (then && rank(now.mean) > rank(then.mean) && now.mean - then.mean > 2 * Math.sqrt(now.sd ** 2 + then.sd ** 2)) out.push({ kind: 'estimate-up', text: `ההערכה ב${SKILL_HE[skill]} עלתה מרמה ${iso(AE.label(then.mean))} לרמה ${iso(AE.label(now.mean))}, שינוי גדול מספיק כדי שלא יהיה מקרי` });
    // (b2) since the estimate first became reliable (sd below the engine's calibration threshold)
    const first = [...(sk.longHistory || []), ...(sk.history || [])].filter(h => h.mean != null && h.sd != null && h.sd < (AE.PARAMS?.calibratingSd ?? 0.4)).sort((a, b) => a.d.localeCompare(b.d))[0];
    if (first && first !== then && !out.some(o => o.kind === 'estimate-up') && rank(now.mean) > rank(first.mean) && now.mean - first.mean > 2 * Math.sqrt(now.sd ** 2 + first.sd ** 2))
      out.push({ kind: 'estimate-up', text: `מאז שההערכה ב${SKILL_HE[skill]} התייצבה (${first.d.split('-').reverse().join('/')}), היא עלתה מרמה ${iso(AE.label(first.mean))} לרמה ${iso(AE.label(now.mean))}` });
    // (c) writing/speaking: a clearly stronger or weaker rubric dimension
    if (sk.sub && (skill === 'writing' || skill === 'speaking')) {
      const dims = Object.entries(sk.sub).filter(([d, s]) => DIM_HE[d] && s.post).map(([d, s]) => ({ d, ...AE.estimate(s) }));
      const strong = dims.filter(x => x.mean - now.mean > 2 * x.sd).sort((a, b) => b.mean - a.mean)[0];
      const weak = dims.filter(x => now.mean - x.mean > 2 * x.sd).sort((a, b) => a.mean - b.mean)[0];
      if (strong) out.push({ kind: 'strength', text: `ב${SKILL_HE[skill]}, החוזקה הבולטת שלך היא ${DIM_HE[strong.d]}` });
      if (weak) out.push({ kind: 'focus', text: `ב${SKILL_HE[skill]}, הכי כדאי להתמקד עכשיו ב${DIM_HE[weak.d]}` });
    }
    return out;
  }

  // What to focus on after one task (from its own answers or rubric). obs: the observation built for the engine.
  function taskFocus(skill, obs) {
    if (!obs) return null;
    if (obs.rubric?.scores) {
      const e = Object.entries(obs.rubric.scores).filter(([d, v]) => DIM_HE[d] && Number.isFinite(v));
      if (e.length < 2) return null;
      const min = Math.min(...e.map(x => x[1])), max = Math.max(...e.map(x => x[1]));
      if (min === max) return null;
      const lows = e.filter(x => x[1] === min).map(x => DIM_HE[x[0]]);
      return `בפעם הבאה כדאי לשים לב ${heList(lows, 'ל')} (הציון הנמוך ביותר במשימה הזו)`;
    }
    const wrong = (obs.items || []).filter(i => !i.correct);
    if (!wrong.length) return null;
    if (skill === 'grammar') { const t = [...new Set(wrong.map(i => i.topicHe).filter(Boolean))]; return t.length ? `כדאי לחזור על: ${t.join(', ')}` : null; }
    const subs = [...new Set(wrong.map(i => SUBTYPE_HE[i.sub]).filter(Boolean))];
    return subs.length ? `הטעויות היו ${heList(subs, 'ב')}, וכדאי לשים לב ${subs.length > 1 ? 'לסוגי השאלות האלה' : 'לסוג הזה של שאלות'}` : null;
  }

  /* ---------------- Achievements (evidence-based; computed from existing data, nothing new is collected) ---------------- */
  // Each one rewards demonstrated capability or meaningful learning behaviour, never a raw activity count alone.
  const SKILLS = ['reading', 'vocabulary', 'grammar', 'speaking', 'writing', 'listening'];
  const SKILL_EN = { reading: 'Reading', vocabulary: 'Vocabulary', grammar: 'Grammar', speaking: 'Speaking', writing: 'Writing', listening: 'Listening' };
  // data: { logs, days, acquired (words in productive use), skills (engine skill states), AE, today, learned(day) }
  function achievements(data) {
    const { logs = [], days = [], acquired = 0, skills = {}, AE, today, learned } = data;
    const ok = r => succeeded(r, AE.TARGET[r.skill] || 0.75);
    const out = [];
    const add = (id, en, he, desc, n, of) => out.push({ id, en, he, desc, earned: n >= of, progress: { n: Math.min(n, of), of } });
    // First Steps: a completed task in every one of the six skills
    add('first-steps', 'First Steps', 'צעדים ראשונים', 'השלמת משימה בכל אחת משש המיומנויות.', new Set(logs.map(r => r.skill)).size, 6);
    // Consistent Learner: at least 3 study days in each of the last 4 weeks (consistency, not an unbroken streak)
    const dayMs = 86400000, t0 = Date.parse(today + 'T00:00:00Z');
    const studied = new Set(days.filter(d => learned ? learned(d) : true).map(d => d.date));
    let weeks = 0; for (let w = 0; w < 4; w++) { let c = 0; for (let i = 0; i < 7; i++) { const d = new Date(t0 - (w * 7 + i) * dayMs).toISOString().slice(0, 10); if (studied.has(d)) c++; } if (c >= 3) weeks++; }
    add('consistent', 'Consistent Learner', 'לומדת עקבית', 'לפחות 3 ימי לימוד בכל אחד מ־4 השבועות האחרונים. אין צורך ברצף.', weeks, 4);
    // Vocabulary Builder: 50 words or expressions in productive use (passed recall and production stages)
    add('vocab-builder', 'Vocabulary Builder', 'בונה אוצר מילים', '50 מילים שעברו את כל שלבי החזרה, כולל שימוש במשפט משלך.', acquired, 50);
    // Reading Explorer: successful reading in all three kinds of content
    const cats = new Set(logs.filter(r => r.skill === 'reading' && ok(r)).map(r => r.characteristics?.ctx?.category).filter(Boolean));
    add('reading-explorer', 'Reading Explorer', 'חוקרת קריאה', 'הצלחה בקריאה בשלושת סוגי התוכן: מקצועי, העשרה ואנגלית כללית.', cats.size, 3);
    // Clear Communicator: clarity (writing) or coherence (speaking) scored 8+ — above what the task level expects — three times
    const clear = logs.filter(r => (r.skill === 'writing' && r.rubric?.scores?.clarity >= 8) || (r.skill === 'speaking' && r.rubric?.scores?.coherence >= 8)).length;
    add('clear-communicator', 'Clear Communicator', 'מתקשרת בבהירות', '3 פעמים עם ציון 8+ בבהירות בכתיבה או בסדר והיגיון בדיבור.', clear, 3);
    // Professional English Development: success on tasks that teach real professional knowledge
    const pro = logs.filter(r => r.characteristics?.ctx?.kind === 'knowledge' && ok(r)).length;
    add('professional', 'Professional English Development', 'פיתוח אנגלית מקצועית', '5 משימות מוצלחות על תוכן שמלמד ידע מקצועי באנגלית.', pro, 5);
    // <Skill> Progress: shown only with real evidence of improvement (see developments())
    for (const k of SKILLS) {
      const ev = skills[k] ? developments(k, skills[k], logs, today, AE).some(d => d.kind === 'estimate-up' || d.kind === 'new-level') : false;
      add('progress-' + k, SKILL_EN[k] + ' Progress', 'התקדמות ב' + SKILL_HE[k], `שיפור מוכח ב${SKILL_HE[k]}: הצלחה ברמה גבוהה מאי פעם, או עלייה ברורה בהערכה.`, ev ? 1 : 0, 1);
    }
    return out;
  }

  const PI = { VERSION, CAN_DO, achievements, SKILL_HE, DIM_HE, perfOf, capability, newBest, developments, taskFocus };
  if (typeof module !== 'undefined' && module.exports) module.exports = PI; else root.PI = PI;
})(typeof window !== 'undefined' ? window : globalThis);
