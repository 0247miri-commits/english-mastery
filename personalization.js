/* English Mastery — Personalization Engine  (pe-1)
 *
 * Decides WHAT each daily task is about: category, topic, scenario, communication purpose,
 * register, people and vocabulary direction. It never reads or changes ability estimates
 * and never decides English difficulty: that is the adaptive engine's job (adaptive-engine.js).
 *
 * Pure logic, no DOM, no storage, no AI. Runs in the browser and in Node (tests).
 *
 *   PE.planDay(profile, history, date)  -> { version, date, contexts: { reading, grammar, speaking, writing, listening } }
 *   PE.contextText(ctx)                 -> the LEARNING CONTEXT block placed in a prompt
 *   PE.normalizeField(text)             -> a short, safe field string
 *   PE.ctxSummary(ctx)                  -> the small record stored with each completed task
 *
 * Distribution rule (no percentages, see PERSONALIZATION.md):
 *   5 logical contexts per day (Reading+Vocabulary share one).
 *   - the primary goal's category gets 2 of them ("priority"),
 *   - each other category gets at least 1 ("diversity": professional, growth and general all appear every day),
 *   - the 5th rotates over the secondary goals ("secondary goals keep influencing"),
 *   - so no category ever takes more than 3 of 5 contexts ("priority is not exclusivity").
 */
(function (root) {
  'use strict';
  const VERSION = 'pe-2';
  const GROUPS = ['reading', 'grammar', 'speaking', 'writing', 'listening'];   // 'reading' also serves vocabulary
  const CATEGORIES = ['professional', 'growth', 'general'];
  const AVOID_DAYS = 14;

  // Existing goal keys (index.html GOALS) and what they mean for content.
  const GOAL_META = {
    work: { category: 'professional', flavor: 'workplace' },
    interviews: { category: 'professional', flavor: 'interviews' },
    studies: { category: 'professional', flavor: 'academic' },
    conversation: { category: 'general', flavor: 'conversation' },
    travel: { category: 'general', flavor: 'travel' },
    reading: { category: 'growth', flavor: 'enrichment' }
  };

  /* ---------- Field ---------- */
  function normalizeField(text) {
    return String(text ?? '')
      .replace(/[\u0000-\u001f\u007f]/g, ' ')      // control characters, line breaks
      .replace(/[`"<>{}\[\]\\]/g, '')              // characters that could break a prompt
      .replace(/\s+/g, ' ').trim().slice(0, 60).trim();
  }
  const SOFTWARE_RE = /(software|programm|computer|coding|developer|web dev|data scien|תוכנ|תכנות|מחשב|מתכנת|פיתוח)/i;
  const fieldDomain = field => (field && SOFTWARE_RE.test(field) ? 'software' : field ? 'other' : 'none');

  /* ---------- Topic pools ----------
     kind 'knowledge' = professional knowledge expansion (teach a concept);
     kind 'communication' = professional English readiness (read, explain, discuss, communicate). */
  const SOFTWARE_KNOWLEDGE = [
    ['binary-search', 'how binary search works and why it is so fast'],
    ['big-o', 'time and space complexity (Big O) and how to reason about it'],
    ['recursion', 'recursion: how a function solves a problem by calling itself'],
    ['hash-tables', 'hash tables: how they give near-constant-time lookups'],
    ['sorting', 'comparing sorting algorithms: merge sort, quicksort and insertion sort'],
    ['graphs', 'graphs and graph traversal: breadth-first and depth-first search'],
    ['dynamic-programming', 'the idea behind dynamic programming'],
    ['stacks-queues', 'stacks and queues and where each one is used'],
    ['trees', 'binary search trees and why balance matters'],
    ['db-indexes', 'how database indexes speed up queries'],
    ['sql-nosql', 'relational and document databases: strengths and trade-offs'],
    ['normalization', 'database normalization and when to break the rules'],
    ['caching', 'caching: what to cache, where, and how to keep it fresh'],
    ['design-patterns', 'design patterns: the strategy and observer patterns'],
    ['solid', 'the SOLID principles of object-oriented design'],
    ['architecture', 'monoliths and microservices: how to choose an architecture'],
    ['rest-apis', 'designing a clear REST API'],
    ['testing', 'unit, integration and end-to-end tests: what each one catches'],
    ['tdd', 'test-driven development: writing the test first'],
    ['debugging', 'a systematic approach to debugging'],
    ['git', 'version control with Git: branches, merges and conflicts'],
    ['ci-cd', 'continuous integration and continuous delivery'],
    ['concurrency', 'concurrency and race conditions'],
    ['memory', 'memory management and garbage collection']
  ];
  const SOFTWARE_COMMUNICATION = [
    ['explain-efficiency', 'explaining why one algorithm is more efficient than another'],
    ['bug-report', 'describing a bug clearly and proposing a fix'],
    ['tech-decision', 'discussing a technical decision and its trade-offs'],
    ['code-review', 'giving and receiving feedback in a code review'],
    ['standup', 'giving a clear status update in a daily stand-up meeting'],
    ['docs', 'reading and understanding technical documentation'],
    ['estimation', 'estimating a development task and explaining the risks'],
    ['onboarding', 'helping a new developer understand the codebase'],
    ['tech-question', 'asking a precise technical question'],
    ['incident', 'explaining what went wrong in a production incident'],
    ['pr-description', 'writing a clear pull request description'],
    ['requirements', 'clarifying unclear requirements with a product manager'],
    ['pairing', 'thinking aloud while pair programming'],
    ['demo', 'demonstrating a new feature to stakeholders'],
    ['performance', 'discussing a performance problem and how to measure it'],
    ['security-review', 'raising a security concern with the team'],
    ['refactoring', 'proposing a refactoring and convincing the team'], ['api-docs', 'explaining how to use an API to another team'],
    ['retro', 'sharing lessons in a sprint retrospective'], ['tech-debt', 'explaining technical debt to a manager'],
    ['mentoring', 'answering a junior developer\'s question'], ['architecture-discussion', 'discussing a system design on a whiteboard'],
    ['release-notes', 'writing release notes for users'], ['handover', 'handing over a project to a colleague']
  ];
  const FIELD_KNOWLEDGE = [
    ['core-concept', 'a core concept every professional in {field} must understand'],
    ['method', 'an important method or process used in {field}'],
    ['common-problem', 'a common problem in {field} and how professionals solve it'],
    ['new-tools', 'a newer tool, method or trend that is changing {field}'],
    ['quality', 'quality and safety standards in {field}'],
    ['principle', 'an important principle or theory behind {field}'],
    ['decisions', 'how professionals in {field} make important decisions'],
    ['ethics', 'professional responsibility and ethics in {field}'],
    ['history', 'how {field} developed and what changed it most'], ['measurement', 'how success and quality are measured in {field}'],
    ['mistakes', 'a frequent professional mistake in {field} and how to avoid it'], ['collaboration', 'how {field} professionals work with other professions']
  ];
  const FIELD_COMMUNICATION = [
    ['explain-newcomer', 'explaining a professional concept from {field} to a newcomer'],
    ['problem-solution', 'describing a problem at work and proposing a solution'],
    ['justify-decision', 'justifying a professional decision'],
    ['team-meeting', 'taking part in a team meeting about a work issue'],
    ['guidelines', 'reading professional guidelines or documentation'],
    ['interview', 'answering a job interview question about {field}'],
    ['manager-update', 'updating a manager on progress and next steps'],
    ['feedback', 'giving and receiving feedback with a colleague'],
    ['report', 'writing a short professional report in {field}'], ['client', 'explaining something to a client or the public in {field}'],
    ['training', 'training a new colleague in {field}'], ['conference', 'presenting at a professional conference in {field}']
  ];
  const WORKPLACE_GENERIC = [
    ['intl-teams', 'communication in international teams'], ['feedback-generic', 'giving and receiving feedback'],
    ['meetings', 'running and joining effective meetings'], ['presenting', 'presenting an idea persuasively'],
    ['priorities', 'negotiating priorities with a manager'], ['emails', 'writing clear work emails'],
    ['remote', 'remote work and collaboration'], ['disagreement', 'handling disagreement politely'],
    ['new-job', 'starting a new job'], ['help', 'asking for help and clarifying misunderstandings'],
    ['deadlines', 'talking about deadlines and delays'], ['networking', 'introducing yourself at a professional event'],
    ['customers', 'handling a difficult customer politely'], ['delegating', 'asking a colleague to take on a task'],
    ['progress', 'reporting progress on a project'], ['phone-calls', 'making a professional phone call']
  ];
  const INTERVIEW_TOPICS = [
    ['tell-me', 'answering "tell me about yourself" in an interview'], ['strengths', 'talking about strengths and weaknesses'],
    ['challenge', 'describing a challenge you overcame'], ['why-role', 'explaining why you want a role'],
    ['questions', 'asking good questions at the end of an interview'],
    ['salary-free', 'talking about your experience and achievements'], ['teamwork-q', 'describing how you work in a team'],
    ['failure-q', 'talking about a mistake and what you learned'], ['future-q', 'describing where you see yourself in five years'],
    ['technical-q', 'explaining your approach to a professional problem in an interview']
  ];
  const ACADEMIC_TOPICS = [
    ['lecture', 'following a university lecture'], ['summary', 'summarizing an academic article'],
    ['presentation', 'giving an academic presentation'], ['group-project', 'coordinating a group project'],
    ['office-hours', 'asking a lecturer a question during office hours'],
    ['essay', 'structuring an academic argument'], ['sources', 'evaluating sources and citing them'],
    ['seminar', 'taking part in a seminar discussion'], ['exam-prep', 'preparing for exams effectively'],
    ['research', 'describing a research question and method']
  ];
  const GROWTH_TOPICS = [
    ['spaced-practice', 'how spaced practice helps us remember'], ['decision-biases', 'thinking traps that affect our decisions'],
    ['critical-thinking', 'evaluating a claim critically'], ['focus', 'protecting focus and managing time'],
    ['new-skills', 'how people build a new skill'], ['problem-solving', 'a step-by-step approach to solving problems'],
    ['creativity', 'where creative ideas come from'], ['mental-models', 'mental models for understanding complex ideas'],
    ['mistakes', 'learning from mistakes'], ['questions', 'the power of asking good questions'],
    ['goals', 'setting goals that you can actually reach'], ['note-taking', 'taking notes that help you learn'],
    ['listening-skill', 'becoming a better listener'], ['curiosity', 'why curiosity makes learning easier'],
    ['habits', 'how habits form and how to change them'], ['feedback-growth', 'using feedback to grow'],
    ['first-principles', 'thinking from first principles'], ['reading-deeply', 'reading deeply in a distracted world'],
    ['motivation', 'staying motivated over a long goal'], ['explaining', 'learning by explaining to others'],
    ['priorities', 'deciding what matters most'], ['patience', 'patience and long-term thinking'],
    ['uncertainty', 'making decisions under uncertainty'], ['simplicity', 'the value of simplicity'],
    ['deliberate-practice', 'deliberate practice and how experts improve'], ['sleep-learning', 'how rest helps the brain learn'],
    ['confidence', 'building confidence step by step'], ['planning', 'planning a big project without stress'],
    ['perspective', 'seeing a problem from another perspective'], ['writing-thinking', 'writing as a way of thinking'],
    ['teamwork-growth', 'what makes a team work well'], ['learning-languages', 'how adults learn a new language'],
    ['attention', 'how attention works'], ['comparison', 'comparing yourself to others'],
    ['generosity', 'helping others and learning in return'], ['change', 'adapting to change']
  ];
  const GENERAL_TOPICS = {
    conversation: [
      ['appointment', 'making and changing an appointment'], ['returns', 'returning a product to a shop'],
      ['directions', 'asking for and giving directions'], ['neighbors', 'talking with a neighbor'],
      ['apartment', 'looking for an apartment to rent'], ['customer-service', 'calling customer service about a problem'],
      ['small-talk', 'making small talk'], ['invitations', 'inviting someone and declining politely'],
      ['thanks-apology', 'thanking and apologizing naturally'],
      ['repair', 'arranging a home repair'], ['pharmacy', 'asking for advice at a pharmacy counter'],
      ['library', 'joining a library and borrowing books'], ['bank', 'opening a bank account'],
      ['weekend-plans', 'talking about weekend plans'], ['recommendation', 'asking for and giving recommendations'],
      ['complaint', 'complaining politely about a service']
    ],
    travel: [
      ['airport', 'checking in at the airport'], ['hotel', 'solving a problem at a hotel'],
      ['restaurant', 'ordering food abroad'], ['transport', 'using public transport in a new city'],
      ['booking', 'booking a trip and asking about details'],
      ['lost-luggage', 'reporting lost luggage'], ['sightseeing', 'asking about places to visit'],
      ['car-rental', 'renting a car'], ['emergency-travel', 'getting help when something goes wrong on a trip'],
      ['currency', 'paying and changing money abroad'],
      ['tour', 'joining a guided tour'], ['directions-abroad', 'finding your way in a foreign city'],
      ['hotel-booking', 'calling a hotel to change a booking'], ['train', 'buying train tickets and asking about connections'],
      ['weather-travel', 'talking about the weather on a trip'], ['souvenirs', 'shopping for gifts at a market'],
      ['customs', 'going through passport control'], ['delays', 'dealing with a delayed flight']
    ],
    knowledge: [
      ['weather', 'how weather forms'], ['bridges', 'how bridges carry heavy loads'], ['internet', 'how the internet moves data'],
      ['sleep', 'why we need sleep'], ['bees', 'how bees communicate'], ['printing', 'how printing changed the world'],
      ['gps', 'how GPS finds your location'], ['recycling', 'what happens to recycled materials'], ['water-cycle', 'the water cycle'],
      ['volcanoes', 'why volcanoes erupt'], ['batteries', 'how batteries store energy'], ['maps', 'how maps are made'],
      ['plants', 'how plants turn light into food'], ['clocks', 'the history of measuring time'], ['ocean', 'why the ocean is salty'],
      ['light', 'how light and color work']
    ]
  };

  /* ---------- Formats, registers and people per category and skill ---------- */
  const FORMATS = {
    reading: {
      knowledge: 'an explanatory article that teaches the concept clearly, step by step, with a concrete example',
      communication: 'a realistic professional text, such as a documentation excerpt, a discussion thread or an article about a professional practice',
      growth: 'an engaging, thoughtful article',
      general: 'an engaging article or short story about everyday life or an interesting general-knowledge explanation'
    },
    grammar: {
      professional: 'example and practice sentences taken from this professional situation',
      growth: 'example and practice sentences about this personal-growth topic',
      general: 'example and practice sentences from this everyday situation'
    },
    speaking: {
      knowledge: 'explain the concept in your own words, as if to a colleague, and compare it with an alternative',
      communication: 'speak as you would in this professional situation',
      growth: 'share an opinion and a personal example',
      general: 'a natural everyday conversation question'
    },
    writing: {
      professional: 'a realistic professional text such as an email, a message to the team, a short report or a documentation note',
      growth: 'a short reflective text or a piece of advice to a friend',
      general: 'an everyday text such as a message to a friend or neighbor, a request to a service provider or a short review'
    },
    listening: {
      knowledge: 'a conversation in which one person explains the concept to another',
      communication: 'a realistic professional conversation, such as a meeting or a discussion between colleagues',
      growth: 'a podcast-style conversation about the topic',
      general: 'an everyday conversation'
    }
  };
  const PURPOSES = {
    reading: { knowledge: 'understand a new professional concept', communication: 'understand professional communication', growth: 'understand and reflect on an idea', general: 'enjoy and understand general English' },
    grammar: { professional: 'use the structure in professional communication', growth: 'use the structure to discuss ideas', general: 'use the structure in everyday situations' },
    speaking: { knowledge: 'explain and compare', communication: 'communicate effectively at work', growth: 'express and support an opinion', general: 'communicate naturally in daily life' },
    writing: { professional: 'communicate clearly and professionally', growth: 'reflect and give advice', general: 'get something done in daily life, politely and naturally' },
    listening: { knowledge: 'follow an explanation', communication: 'follow a professional discussion', growth: 'follow a conversation about ideas', general: 'follow everyday speech' }
  };
  function registerFor(category, kind, flavor, skill) {
    if (category === 'professional') {
      if (flavor === 'academic') return 'academic';
      if (kind === 'knowledge' && (skill === 'reading' || skill === 'listening')) return 'clear explanatory';
      return skill === 'speaking' || skill === 'listening' ? 'professional, natural spoken' : 'professional-neutral';
    }
    if (category === 'growth') return 'thoughtful, neutral';
    if (flavor === 'travel') return 'polite everyday';
    return skill === 'writing' ? 'friendly, informal' : 'friendly, informal spoken';
  }
  function rolesFor(category, kind, flavor, domain, field) {
    if (category === 'professional') {
      if (flavor === 'academic') return ['a student', 'a lecturer'];
      if (flavor === 'interviews') return ['a candidate', 'an interviewer'];
      if (domain === 'software') return kind === 'knowledge' ? ['a senior developer', 'a junior developer'] : ['a developer', 'a team lead'];
      if (field) return [`a professional in ${field}`, 'a colleague'];
      return ['an employee', 'a colleague'];
    }
    if (category === 'growth') return ['a podcast host', 'a guest'];
    if (flavor === 'travel') return ['a traveler', 'a local service worker'];
    return ['a person', 'a friend or neighbor'];
  }
  const VOCAB_DIRECTION = {
    knowledge: 'key terminology of the concept explained in the text, plus useful academic and professional verbs and collocations',
    communication: 'collocations and expressions used in real professional communication',
    growth: 'useful abstract and academic vocabulary for discussing ideas',
    general: 'high-utility everyday words, phrasal verbs and natural expressions'
  };
  const LOAD = { knowledge: 'high', communication: 'medium', growth: 'medium', general: 'low' };

  /* ---------- Deterministic randomness ---------- */
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const dayNumber = date => Math.floor(Date.parse(date + 'T00:00:00Z') / 86400000);

  /* ---------- Distribution ---------- */
  function goalsOf(profile) {
    const valid = (profile.goals || []).filter(g => GOAL_META[g]);
    const primary = GOAL_META[profile.primaryGoal] ? profile.primaryGoal : (valid[0] || 'work');
    return { primary, secondary: valid.filter(g => g !== primary) };
  }
  function categorySlots(profile, date) {
    const { primary, secondary } = goalsOf(profile), pCat = GOAL_META[primary].category, n = dayNumber(date);
    const sameCat = c => secondary.filter(g => GOAL_META[g].category === c);
    const pick = (list, k) => list.length ? list[k % list.length] : null;
    const slots = [{ category: pCat, goal: primary }, { category: pCat, goal: pick(sameCat(pCat), n) || primary }];
    CATEGORIES.filter(c => c !== pCat).forEach(c => slots.push({ category: c, goal: pick(sameCat(c), n) }));
    // 5th context: the secondary goals take turns; with none, the two other categories take turns.
    if (secondary.length) { const g = secondary[n % secondary.length]; slots.push({ category: GOAL_META[g].category, goal: g }); }
    else { const others = CATEGORIES.filter(c => c !== pCat); slots.push({ category: others[n % others.length], goal: null }); }
    return slots;
  }

  /* ---------- Topic choice with repetition avoidance ---------- */
  function poolFor(category, kind, flavor, domain) {
    if (category === 'professional') {
      if (flavor === 'interviews' && kind === 'communication') return { prefix: 'int', list: INTERVIEW_TOPICS };
      if (flavor === 'academic' && kind === 'communication') return { prefix: 'acad', list: ACADEMIC_TOPICS };
      if (domain === 'software') return kind === 'knowledge' ? { prefix: 'sw-k', list: SOFTWARE_KNOWLEDGE } : { prefix: 'sw-c', list: SOFTWARE_COMMUNICATION };
      if (domain === 'other') return kind === 'knowledge' ? { prefix: 'f-k', list: FIELD_KNOWLEDGE, open: true } : { prefix: 'f-c', list: FIELD_COMMUNICATION, open: true };
      return { prefix: 'wp', list: WORKPLACE_GENERIC };
    }
    if (category === 'growth') return { prefix: 'gr', list: GROWTH_TOPICS };
    const key = flavor === 'travel' ? 'travel' : flavor === 'conversation' ? 'conversation' : 'knowledge';
    return { prefix: 'ge-' + key, list: GENERAL_TOPICS[key] };
  }
  // lastUsed: topicId -> last date used. Prefer topics not used in the avoidance window; if the pool is
  // exhausted, fall back to the least recently used ones (a soft rule, not an absolute prohibition).
  // fb: explicit relevance feedback (see feedbackState). Excluded topics are skipped while the pool has others;
  // an open topic marked "more like this" is exempt from the 14-day avoidance (it yields a new sub-topic each time).
  function pickTopic(pool, lastUsed, usedToday, r, date, fb) {
    const all = pool.list.map(([id]) => `${pool.prefix}:${id}`).filter(id => !usedToday.has(id));
    const allowed = fb ? all.filter(id => !fb.excluded.has(id)) : all;
    const ids = allowed.length ? allowed : all;
    const age = id => (pool.open && fb?.moreTopics.has(id)) ? Infinity : lastUsed.has(id) ? dayNumber(date) - dayNumber(lastUsed.get(id)) : Infinity;
    let candidates = ids.filter(id => age(id) > AVOID_DAYS);
    if (!candidates.length) { const oldest = Math.max(...ids.map(age)); candidates = ids.filter(id => age(id) === oldest); }
    if (!candidates.length) candidates = pool.list.map(([id]) => `${pool.prefix}:${id}`);
    const id = candidates[Math.floor(r() * candidates.length)];
    return { id, text: pool.list.find(([k]) => `${pool.prefix}:${k}` === id)[1], open: !!pool.open };
  }

  /* ---------- Explicit relevance feedback ---------- */
  // Feedback values. Relevance is not performance: these never touch the adaptive engine.
  const FEEDBACK = ['relevant', 'not_relevant', 'known', 'more'];
  // history[].feedback: { group: { value, ts, ctxId, topicId, category, kind, flavor } }. The latest feedback per topic wins.
  function feedbackState(history) {
    const latestTopic = new Map(), latestFlavor = new Map();
    (history || []).flatMap(h => Object.values(h?.feedback || {})).filter(f => f && FEEDBACK.includes(f.value))
      .sort((a, b) => (a.ts || 0) - (b.ts || 0)).forEach(f => {
        if (f.topicId) latestTopic.set(f.topicId, f.value);
        if (f.flavor && (f.value === 'more' || f.value === 'not_relevant')) latestFlavor.set(f.category + ':' + f.flavor, f.value);
      });
    const excluded = new Set(), moreTopics = new Set(), likedFlavors = new Set();
    latestTopic.forEach((v, id) => { if (v === 'not_relevant' || v === 'known') excluded.add(id); if (v === 'more') moreTopics.add(id); });
    latestFlavor.forEach((v, k) => { if (v === 'more') likedFlavors.add(k); });
    return { excluded, moreTopics, likedFlavors };
  }

  /* ---------- planDay ---------- */
  // history: [{ date, plan: {contexts}, titles: [..] }] for previous days (any order).
  function planDay(profile, history, date) {
    const field = normalizeField(profile.field), domain = fieldDomain(field), n = dayNumber(date);
    const r = rng(hash([date, field, profile.primaryGoal || '', (profile.goals || []).join(',')].join('|')));
    const past = (history || []).filter(h => h && h.date < date).sort((a, b) => a.date.localeCompare(b.date));
    const lastUsed = new Map(); past.forEach(h => Object.values(h.plan?.contexts || {}).forEach(c => { if (c?.topicId) lastUsed.set(c.topicId, h.date); }));
    const recent = past.filter(h => n - dayNumber(h.date) <= AVOID_DAYS);
    const fb = feedbackState(past);
    const avoid = recent.sort((a, b) => b.date.localeCompare(a.date)).flatMap(h => h.titles || []).filter(Boolean).slice(0, 10).map(t => String(t).slice(0, 80));
    // shuffle the category slots over the five groups (deterministic per date)
    const slots = categorySlots(profile, date);
    for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
    const usedToday = new Set(), flavorsToday = new Set(), contexts = {};
    // Two contexts of the same category on one day get different flavors where possible (variety, not repetition).
    const ALT = { general: ['conversation', 'knowledge', 'travel'], professional: ['workplace'] };
    GROUPS.forEach((skill, gi) => {
      const { category, goal } = slots[gi];
      let flavor = goal ? GOAL_META[goal].flavor : (category === 'general' ? (n % 2 ? 'knowledge' : 'conversation') : category === 'growth' ? 'enrichment' : 'workplace');
      if (flavorsToday.has(category + ':' + flavor) && ALT[category]) {
        const alts = ALT[category].filter(f => !flavorsToday.has(category + ':' + f));
        // where the planner has a free choice between flavors, a flavor marked "more like this" is preferred
        const liked = alts.filter(f => fb.likedFlavors.has(category + ':' + f));
        if (liked.length) flavor = liked[(n + gi) % liked.length]; else if (alts.length) flavor = alts[(n + gi) % alts.length];
      }
      flavorsToday.add(category + ':' + flavor);
      let kind = category;   // growth | general
      if (category === 'professional') {
        // both kinds of professional content: knowledge expansion and professional English readiness
        if (skill === 'reading' || skill === 'listening') kind = (n + gi) % 2 === 0 ? 'knowledge' : 'communication';
        else if (skill === 'speaking') kind = n % 2 === 0 ? 'knowledge' : 'communication';
        else kind = 'communication';
        if (kind === 'knowledge' && domain === 'none') kind = 'communication';   // no field: nothing field-specific to teach
      }
      const pool = poolFor(category, kind, flavor, domain);
      const t = pickTopic(pool, lastUsed, usedToday, r, date, fb);
      usedToday.add(t.id);
      const topic = t.text.replace(/\{field\}/g, field || 'your field');
      const fmtKey = FORMATS[skill][kind] ? kind : category;
      contexts[skill] = {
        id: `${date}:${skill}`, skill: skill === 'reading' ? 'reading+vocabulary' : skill, category, kind, flavor, goal,
        topicId: t.id, topic, openTopic: t.open,
        scenario: FORMATS[skill][fmtKey], purpose: (PURPOSES[skill][kind] || PURPOSES[skill][category]),
        register: registerFor(category, kind, flavor, skill), roles: rolesFor(category, kind, flavor, domain, field),
        vocabDirection: skill === 'reading' ? VOCAB_DIRECTION[kind] : undefined,
        field: category === 'professional' && field ? field : null,
        familiarity: category === 'professional' ? (field ? 'own-field' : 'general') : 'general',
        conceptualLoad: LOAD[kind], avoid
      };
    });
    return { version: VERSION, date, contexts };
  }

  /* ---------- Prompt text ---------- */
  const KIND_TEXT = {
    knowledge: 'professional knowledge expansion: teach a real professional concept clearly and accurately',
    communication: 'professional English readiness: reading, explaining, discussing and communicating at work',
    growth: 'personal growth and intellectual development',
    general: 'general English for everyday life and general knowledge'
  };
  function contextText(ctx) {
    if (!ctx) return '';
    const L = [];
    L.push(`LEARNING CONTEXT for ${String(ctx.skill).toUpperCase()} (this decides WHAT the task is about; the TARGET DIFFICULTY decides how hard the English is. Never make the English easier or harder because of the topic):`);
    L.push(`- Category: ${KIND_TEXT[ctx.kind] || ctx.category}`);
    if (ctx.field) L.push(`- Field: ${ctx.field} (the learner's own field)`);
    L.push(`- Topic: ${ctx.topic}${ctx.openTopic ? ' (choose one concrete, specific sub-topic and name it explicitly)' : ''}`);
    L.push(`- Format: ${ctx.scenario}`);
    L.push(`- Communication purpose: ${ctx.purpose}`);
    L.push(`- Register: ${ctx.register}`);
    if (ctx.roles?.length) L.push(`- People: ${ctx.roles.join(' and ')} (refer to people by role)`);
    if (ctx.vocabDirection) L.push(`- Vocabulary direction: ${ctx.vocabDirection}; also include generally useful English, not only specialist terms`);
    L.push(`- Conceptual load: ${ctx.conceptualLoad}. ${ctx.conceptualLoad === 'high' ? 'Explain every specialized concept inside the material, keep the content accurate and meaningful (do not water it down into a generic exercise), and do not require outside professional knowledge.' : 'Do not require outside specialist knowledge.'} Questions and tasks must test English and be answerable from the material itself.`);
    if (ctx.avoid?.length) L.push(`- Do not repeat these recent topics: ${ctx.avoid.join(' | ')}`);
    return L.join('\n');
  }
  const ctxSummary = ctx => ctx ? { id: ctx.id, version: VERSION, category: ctx.category, kind: ctx.kind, flavor: ctx.flavor, goal: ctx.goal, topicId: ctx.topicId, topic: ctx.topic, register: ctx.register, familiarity: ctx.familiarity, conceptualLoad: ctx.conceptualLoad } : null;

  /* ---------- Internal analysis (descriptive only; nothing reads it back) ---------- */
  // records: task-log records; days: day records with .feedback. Groups by category, kind, familiarity, conceptual load.
  function analyze(records, days) {
    const fbByCtx = new Map();
    (days || []).forEach(d => Object.values(d?.feedback || {}).forEach(f => f?.ctxId && fbByCtx.set(f.ctxId, f.value)));
    const dims = { category: c => c.category, kind: c => c.kind, familiarity: c => c.familiarity, conceptualLoad: (c, r) => r.characteristics?.conceptualLoad || c.conceptualLoad };
    const out = {};
    Object.entries(dims).forEach(([dim, get]) => {
      const rows = {};
      (records || []).forEach(r => {
        const c = r.characteristics?.ctx; if (!c) return;
        const k = get(c, r) || 'unknown', row = rows[k] ||= { tasks: 0, scored: 0, scoreSum: 0, feedback: {} };
        row.tasks++; if (r.rawScore != null) { row.scored++; row.scoreSum += r.rawScore; }
      });
      // feedback is counted once per context (Reading and Vocabulary share one)
      (days || []).forEach(d => Object.values(d?.feedback || {}).forEach(f => {
        if (!f) return; const k = (dim === 'conceptualLoad' ? f.conceptualLoad : f[dim]) || 'unknown';
        const row = rows[k] ||= { tasks: 0, scored: 0, scoreSum: 0, feedback: {} }; row.feedback[f.value] = (row.feedback[f.value] || 0) + 1;
      }));
      out[dim] = Object.entries(rows).map(([value, r]) => ({ value, tasks: r.tasks, avgScore: r.scored ? Math.round(r.scoreSum / r.scored) : null, feedback: r.feedback }));
    });
    return out;
  }

  const PE = { VERSION, GROUPS, CATEGORIES, GOAL_META, AVOID_DAYS, normalizeField, fieldDomain, planDay, contextText, ctxSummary, FEEDBACK, feedbackState, analyze, _internals: { categorySlots, goalsOf } };
  if (typeof module !== 'undefined' && module.exports) module.exports = PE; else root.PE = PE;
})(typeof window !== 'undefined' ? window : globalThis);
