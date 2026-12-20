/* English Mastery — The Mastery Moment (mm-1)
 * A local library of short insights shown while a task is being generated.
 * Entirely local: no AI requests, no network, no coupling to the adaptive or personalization engines.
 *
 * API:  MasteryMoments.get({ skill, field, recentIds })  →  item
 *       MasteryMoments.remember(id) / MasteryMoments.recent()   (small history in localStorage, best effort)
 * Item: { id, category: 'english'|'professional'|'growth', title, content, explanation?, relatedSkills[], relatedFields? }
 */
(function (root) {
  'use strict';
  const VERSION = 'mm-2';
  const ALL = ['reading', 'vocabulary', 'grammar', 'speaking', 'writing', 'listening'];

  /* ---------------- A. English insights ---------------- */
  const ENGLISH = [
    { id: 'en-001', title: 'A more natural expression', content: 'Instead of “I have a doubt about this,” consider “I have a question about this.”', explanation: 'In most international professional settings, “doubt” suggests that you think something may be wrong. To ask for clarification, “question” is the more natural choice.', relatedSkills: ['speaking', 'writing'] },
    { id: 'en-002', title: 'Professional expression', content: '“From my perspective, …”', explanation: 'A measured way to introduce your opinion in a discussion. It signals a personal view without sounding absolute.', relatedSkills: ['speaking', 'writing'] },
    { id: 'en-003', title: 'Useful collocation', content: 'Reach a conclusion · draw a conclusion', explanation: 'Both describe arriving at a judgement after considering the evidence. “Reach” focuses on the process; “draw” on inferring from information.', relatedSkills: ['vocabulary', 'writing'] },
    { id: 'en-004', title: 'A common grammar trap', content: '“We discussed the problem,” not “We discussed about the problem.”', explanation: '“Discuss” takes a direct object, so “about” is incorrect after it. (The noun works differently: “a discussion about the problem” is correct.)', relatedSkills: ['grammar', 'writing', 'speaking'] },
    { id: 'en-005', title: 'Natural verb choice', content: 'Make a decision · take a break · do research', explanation: 'English pairs certain nouns with certain verbs. “Do a decision” is incorrect; “take a decision” is common in British English, while “make a decision” is natural everywhere.', relatedSkills: ['vocabulary', 'grammar'] },
    { id: 'en-006', title: 'Fewer or less?', content: 'Fewer bugs · less time', explanation: 'Formal usage prefers “fewer” with countable nouns and “less” with uncountable ones. In everyday speech “less” with plurals is common, but in professional writing “fewer” is the safer choice.', relatedSkills: ['grammar', 'writing'] },
    { id: 'en-007', title: 'Affect or effect?', content: 'The change will affect performance. · The change had a positive effect.', explanation: 'In most cases “affect” is the verb and “effect” is the noun. (“To effect change” — to bring it about — is a less common verb use.)', relatedSkills: ['vocabulary', 'writing'] },
    { id: 'en-008', title: 'Asking for an explanation', content: '“Could you walk me through your approach?”', explanation: 'A polite, professional way to ask someone to explain a process step by step. Common in meetings, interviews and code reviews.', relatedSkills: ['speaking', 'listening'] },
    { id: 'en-009', title: 'Disagreeing politely', content: '“I see your point, but I’d like to suggest another option.”', explanation: 'Acknowledging the other view before offering yours keeps a disagreement constructive. “I’d like to push back on that” is a more direct alternative used in many workplaces.', relatedSkills: ['speaking', 'writing'] },
    { id: 'en-010', title: 'Hedging with precision', content: '“The results suggest that …” · “This may indicate …”', explanation: 'Hedging is not weakness: it states exactly how strong your evidence is. It is essential in academic and analytical writing.', relatedSkills: ['writing', 'reading'] },
    { id: 'en-011', title: 'Present perfect or past simple?', content: '“I have worked with React.” · “I worked with React in 2023.”', explanation: 'Use the present perfect for experience without a specific time, and the past simple when the time is stated or finished.', relatedSkills: ['grammar', 'speaking'] },
    { id: 'en-012', title: 'Since or for?', content: 'Since Monday · for three days', explanation: '“Since” introduces a starting point; “for” introduces a length of time. Both often appear with the present perfect: “I’ve been here since 9 / for an hour.”', relatedSkills: ['grammar'] },
    { id: 'en-013', title: 'A small word with a big role', content: '“I look forward to hearing from you.”', explanation: 'Here “to” is a preposition, so it is followed by the -ing form, not the base verb. The same pattern appears in “I’m used to working remotely.”', relatedSkills: ['grammar', 'writing'] },
    { id: 'en-014', title: 'Useful phrasal verb', content: 'Follow up on something', explanation: 'To take further action after an earlier conversation: “I’m following up on yesterday’s meeting.” A staple of professional email.', relatedSkills: ['vocabulary', 'writing'] },
    { id: 'en-015', title: 'A safer choice in formal writing', content: '“The team consists of five engineers.”', explanation: '“Is comprised of” is widely used, but some editors consider it incorrect. “Consists of” or “is composed of” avoids the debate.', relatedSkills: ['writing', 'vocabulary'] },
    { id: 'en-016', title: 'Polite requests', content: '“Would you mind reviewing this?” — “Not at all.”', explanation: '“Would you mind” is followed by an -ing form. Note the answer: “Not at all” means “No, I don’t mind — I’ll do it.”', relatedSkills: ['speaking', 'grammar', 'listening'] },
    { id: 'en-017', title: 'Uncountable nouns', content: 'A piece of advice · some useful information', explanation: '“Advice” and “information” are uncountable in English, so “an advice” and “informations” are incorrect.', relatedSkills: ['grammar', 'vocabulary'] },
    { id: 'en-018', title: 'Guiding your listener', content: '“Let me start with … Moving on to … To sum up, …”', explanation: 'Signposting phrases show where you are in an explanation. They make spoken answers easier to follow, especially in presentations and interviews.', relatedSkills: ['speaking', 'listening'] },
    { id: 'en-019', title: 'A false friend for Hebrew speakers', content: '“Actually” means “in fact,” not “currently.”', explanation: 'The Hebrew “אקטואלי” means current or topical. In English, use “currently” or “at the moment” for that meaning.', relatedSkills: ['vocabulary', 'reading', 'speaking'] },
    { id: 'en-020', title: 'Sensible or sensitive?', content: 'A sensible plan · sensitive data', explanation: '“Sensible” means reasonable and practical; “sensitive” means easily affected, or requiring careful handling.', relatedSkills: ['vocabulary'] },
    { id: 'en-021', title: 'Raising a point in a meeting', content: 'Raise an issue · raise a concern · raise a question', explanation: '“Raise” is the natural verb for bringing a topic up for discussion. It is more precise than “say a problem,” which is not idiomatic.', relatedSkills: ['vocabulary', 'speaking'] },
    { id: 'en-022', title: 'Framing a comparison', content: '“In terms of cost, option A is better; in terms of speed, option B wins.”', explanation: '“In terms of” sets the dimension you are evaluating. It helps structure clear, balanced comparisons.', relatedSkills: ['writing', 'speaking'] },
    { id: 'en-023', title: 'However or although?', content: '“The design is simple. However, it is slow.” · “Although the design is simple, it is slow.”', explanation: '“However” links two separate sentences and usually needs punctuation around it. “Although” joins two clauses in one sentence.', relatedSkills: ['grammar', 'writing'] },
    { id: 'en-024', title: 'Hearing “can” and “can’t”', content: 'I can go → /kən/ · I can’t go → /kænt/', explanation: 'In natural American speech, “can” is usually reduced to a weak vowel, while “can’t” keeps its full vowel. Listen for the vowel, not just the final “t.”', relatedSkills: ['listening', 'speaking'] },
    { id: 'en-025', title: 'Natural speech', content: '“gonna,” “wanna,” “gotta”', explanation: 'Fluent speakers often reduce “going to,” “want to” and “got to” in casual speech. Recognizing them helps listening; in formal writing, use the full forms.', relatedSkills: ['listening'] },
    { id: 'en-026', title: 'Reading strategy', content: 'Read the topic sentences first.', explanation: 'In well-structured texts, the first sentence of a paragraph often states its main idea. Skimming them gives you a map before you read in detail.', relatedSkills: ['reading'] },
    { id: 'en-027', title: 'Clear writing', content: '“The team fixed the bug.” rather than “The bug was fixed by the team.”', explanation: 'The active voice is usually clearer and shorter. The passive is useful when the actor is unknown or unimportant: “The server was restarted overnight.”', relatedSkills: ['writing', 'grammar'] },
    { id: 'en-028', title: 'Precise vocabulary', content: 'Robust · scalable · reliable', explanation: '“Robust” handles unexpected conditions well; “scalable” copes with growth; “reliable” works consistently. Choosing the exact word makes a technical description credible.', relatedSkills: ['vocabulary', 'reading'] },
    { id: 'en-029', title: 'Reading in context', content: 'Guess the meaning before you look it up.', explanation: 'Use the surrounding sentence, word parts and the topic to form a hypothesis. Checking afterwards makes the word far more memorable.', relatedSkills: ['reading', 'vocabulary'] },
    { id: 'en-030', title: 'A useful conditional', content: '“If I had known about the deadline, I would have started earlier.”', explanation: 'The third conditional talks about an unreal past and its imagined result. It is the natural structure for reflecting on decisions.', relatedSkills: ['grammar', 'speaking'] }
  ];

  /* ---------------- B. Professional insights ---------------- */
  const PROFESSIONAL = [
    { id: 'pro-sw-001', title: 'Maintainability', content: 'Good software is not simply software that works. It is software that can be understood, modified, tested and maintained over time.', relatedFields: ['software'], relatedSkills: ['reading', 'writing'] },
    { id: 'pro-sw-002', title: 'Technical trade-offs', content: 'A technical decision usually balances competing priorities, such as performance, scalability, maintainability and implementation complexity. There is rarely a choice with no cost.', relatedFields: ['software'], relatedSkills: ['speaking', 'writing'] },
    { id: 'pro-sw-003', title: 'Measure before you optimize', content: 'Before optimizing, find the actual bottleneck. Improving the wrong component adds complexity without improving performance.', relatedFields: ['software'], relatedSkills: ['reading'] },
    { id: 'pro-sw-004', title: 'Code is read more than it is written', content: 'Most code is read many more times than it is written, so clarity is a form of efficiency. A clear name often saves more time than a clever line.', relatedFields: ['software'], relatedSkills: ['writing', 'vocabulary'] },
    { id: 'pro-sw-005', title: 'Tests as a safety net', content: 'Automated tests do more than catch bugs. They document expected behavior and give a team the confidence to change code without fear.', relatedFields: ['software'], relatedSkills: ['reading'] },
    { id: 'pro-sw-006', title: 'The purpose of code review', content: 'Code review is not only about finding mistakes. It spreads knowledge, keeps a codebase consistent and builds a shared understanding of the system.', relatedFields: ['software'], relatedSkills: ['speaking', 'writing', 'listening'] },
    { id: 'pro-sw-007', title: 'Technical debt', content: 'Like financial debt, a shortcut taken today can be useful — but it accumulates interest. The cost appears later as slower, riskier changes.', relatedFields: ['software'], relatedSkills: ['reading', 'speaking'] },
    { id: 'pro-sw-008', title: 'Separation of concerns', content: 'Divide a system so that each part has one clear responsibility. When concerns are separated, a change in one area is less likely to break another.', relatedFields: ['software'], relatedSkills: ['reading'] },
    { id: 'pro-sw-009', title: 'What Big O really measures', content: 'Big O notation describes how running time or memory grows as the input grows — not the exact time a program takes. An O(n) algorithm can be slower than O(n log n) on small inputs.', relatedFields: ['software'], relatedSkills: ['reading', 'listening'] },
    { id: 'pro-sw-010', title: 'Caching is a trade-off', content: 'A cache makes reads faster by keeping a copy of data closer to where it is needed. The price is the risk of stale data, so every cache needs an invalidation strategy.', relatedFields: ['software'], relatedSkills: ['reading', 'speaking'] },
    { id: 'pro-sw-011', title: 'Commit messages explain why', content: 'The code already shows what changed. A good commit message explains why the change was made — the context a future reader cannot recover from the diff.', relatedFields: ['software'], relatedSkills: ['writing'] },
    { id: 'pro-sw-012', title: 'Idempotency', content: 'An operation is idempotent if performing it several times has the same effect as performing it once. It makes retries safe in distributed systems.', relatedFields: ['software'], relatedSkills: ['vocabulary', 'reading'] },
    { id: 'pro-sw-013', title: 'Simplicity first', content: 'Build for the requirements you have, not for every requirement you can imagine. Unused flexibility still has to be read, tested and maintained.', relatedFields: ['software'], relatedSkills: ['speaking', 'writing'] },
    { id: 'pro-gen-001', title: 'Lead with the request', content: 'In a professional email, state your main point or request in the first lines. Busy readers decide quickly whether — and how — to respond.', relatedFields: ['general'], relatedSkills: ['writing'] },
    { id: 'pro-gen-002', title: 'End meetings with clarity', content: 'A productive meeting ends with clear decisions, owners and next steps. Without them, the same discussion often happens again next week.', relatedFields: ['general'], relatedSkills: ['speaking', 'listening'] },
    { id: 'pro-gen-003', title: 'Useful feedback is specific', content: 'Feedback is most useful when it describes a specific behavior and its effect, rather than a general judgement. “The summary was hard to follow” helps more than “It wasn’t good.”', relatedFields: ['general'], relatedSkills: ['speaking', 'writing'] },
    { id: 'pro-gen-004', title: 'Estimates are ranges', content: 'An honest estimate includes uncertainty. Saying “three to five days” communicates more than a single number that sounds precise but isn’t.', relatedFields: ['general'], relatedSkills: ['speaking'] },
    { id: 'pro-gen-005', title: 'Asking a good question', content: 'When asking for help, share what you are trying to achieve, what you have already tried and where you are stuck. You will get a faster, better answer.', relatedFields: ['general'], relatedSkills: ['writing', 'speaking'] },
    { id: 'pro-gen-006', title: 'Active listening', content: 'Briefly paraphrasing what someone said — “So the main concern is the timeline?” — confirms understanding and shows that you are engaged.', relatedFields: ['general'], relatedSkills: ['listening', 'speaking'] },
    { id: 'pro-gen-007', title: 'Important versus urgent', content: 'Urgent tasks demand attention now; important tasks move your goals forward. Effective professionals protect time for important work before it becomes urgent.', relatedFields: ['general'], relatedSkills: ['reading'] },
    { id: 'pro-gen-008', title: 'Write decisions down', content: 'Recording a decision and the reasoning behind it prevents repeated debates and helps new colleagues understand why things are the way they are.', relatedFields: ['general'], relatedSkills: ['writing'] },
    { id: 'pro-gen-009', title: 'Know your audience', content: 'The same idea needs different explanations for a specialist and a non-specialist. Adjusting the level of detail is a core communication skill.', relatedFields: ['general'], relatedSkills: ['speaking', 'writing'] },
    { id: 'pro-gen-010', title: 'Clarify the problem first', content: 'Many failed projects solved the wrong problem well. Time spent defining the problem precisely is rarely wasted.', relatedFields: ['general'], relatedSkills: ['reading', 'speaking'] },
    { id: 'pro-gen-011', title: 'Documentation is a gift to the future', content: 'Clear documentation helps the next person — who may be you in six months — understand a system without having to reverse-engineer it.', relatedFields: ['general'], relatedSkills: ['writing', 'reading'] },
    // more general professional insights (every field)
    { id: 'pro-gen-012', title: 'Confirm in writing', content: 'After an important phone call or meeting, send a short summary: what was agreed, who does what, and by when.', explanation: 'A two-line follow-up prevents misunderstandings and gives everyone the same reference point.', relatedFields: ['general'], relatedSkills: ['writing'] },
    { id: 'pro-gen-013', title: 'Prepare three points', content: 'Before a meeting or an interview, prepare the three points you most want to say. Everything else can be flexible.', relatedFields: ['general'], relatedSkills: ['speaking'] },
    { id: 'pro-gen-014', title: 'Say “I don’t know yet”', content: '“I don’t know yet, but I’ll find out and get back to you by Thursday.”', explanation: 'An honest answer with a clear next step builds more trust than a confident guess.', relatedFields: ['general'], relatedSkills: ['speaking'] },
    { id: 'pro-gen-015', title: 'One email, one topic', content: 'When an email covers one topic, it is easier to answer, search and forward. Two unrelated requests deserve two emails.', relatedFields: ['general'], relatedSkills: ['writing'] },
    { id: 'pro-gen-016', title: 'Make the next step easy', content: 'End a request with a concrete next step: “Could you reply with a time that suits you this week?”', relatedFields: ['general'], relatedSkills: ['writing', 'speaking'] },
    { id: 'pro-gen-017', title: 'Check understanding, not agreement', content: '“Does that make sense?” often gets a polite yes. “Which part would you like me to go over again?” gets a real answer.', relatedFields: ['general'], relatedSkills: ['speaking', 'listening'] },
    { id: 'pro-gen-018', title: 'Interviews are conversations', content: 'In a job interview, short answers with one concrete example are stronger than long general descriptions.', explanation: 'A simple structure: the situation, what you did, and the result.', relatedFields: ['general'], relatedSkills: ['speaking'] },
    { id: 'pro-gen-019', title: 'Deadlines need a buffer', content: 'If you think a task will take two days, promise three. Delivering early builds a better reputation than delivering late.', relatedFields: ['general'], relatedSkills: ['writing', 'speaking'] },
    { id: 'pro-gen-020', title: 'Thank people specifically', content: '“Thank you for checking the numbers so carefully” means more than “Thanks for everything.”', relatedFields: ['general'], relatedSkills: ['writing', 'speaking'] },
    { id: 'pro-gen-021', title: 'Bad news, early', content: 'If a plan is at risk, say so as early as possible. Early warnings give others time to adjust; late surprises do not.', relatedFields: ['general'], relatedSkills: ['speaking', 'writing'] },
    { id: 'pro-gen-022', title: 'A calm tone wins', content: 'When a message upsets you, wait before replying. A calm, factual answer almost always works better than a fast one.', relatedFields: ['general'], relatedSkills: ['writing'] },
    { id: 'pro-gen-023', title: 'Your English is a professional asset', content: 'Clear English opens doors to international colleagues, courses and opportunities in almost every profession.', relatedFields: ['general'], relatedSkills: ['reading', 'speaking', 'writing'] },
    // education and teaching
    { id: 'pro-edu-001', title: 'Clear instructions', content: 'Give one instruction at a time, check that it was understood, and only then give the next one.', explanation: 'Useful phrases: “First, …” · “When you finish, …” · “Any questions before we start?”', relatedFields: ['education'], relatedSkills: ['speaking'] },
    { id: 'pro-edu-002', title: 'Wait time', content: 'After asking a question, wait a few seconds before calling on someone. More learners get time to think, and answers become better.', relatedFields: ['education'], relatedSkills: ['speaking', 'listening'] },
    { id: 'pro-edu-003', title: 'Feedback that teaches', content: '“Your opening is strong. Next time, add an example to support your second point.”', explanation: 'Name what works, then give one specific next step. One clear step is easier to act on than a list.', relatedFields: ['education'], relatedSkills: ['writing', 'speaking'] },
    { id: 'pro-edu-004', title: 'Writing to parents', content: 'Start with something positive, describe the situation factually, and end with a clear request or next step.', explanation: 'Phrases: “I wanted to share …” · “It would help if …” · “Please let me know if you have any questions.”', relatedFields: ['education'], relatedSkills: ['writing'] },
    { id: 'pro-edu-005', title: 'Questions that open thinking', content: '“Why do you think so?” · “What would happen if …?” · “How did you get that answer?”', explanation: 'Open questions invite explanation, not just a right or wrong answer.', relatedFields: ['education'], relatedSkills: ['speaking'] },
    { id: 'pro-edu-006', title: 'Lesson objectives', content: 'A lesson objective describes what learners will be able to do: “By the end of the lesson, students will be able to compare two texts.”', relatedFields: ['education'], relatedSkills: ['writing'] },
    { id: 'pro-edu-007', title: 'Praise the effort', content: '“You worked hard on this, and it shows” encourages more than “You’re so smart.”', explanation: 'Praising effort and strategy encourages learners to keep trying when tasks become harder.', relatedFields: ['education'], relatedSkills: ['speaking'] },
    { id: 'pro-edu-008', title: 'Professional reading', content: 'Much research and many teaching resources are published in English. Reading even one short article a week keeps your practice fresh.', relatedFields: ['education'], relatedSkills: ['reading'] },
    // health care
    { id: 'pro-hlt-001', title: 'Plain language with patients', content: '“Your blood pressure is a bit high” is clearer to most patients than a technical term.', explanation: 'Save professional terms for colleagues; use everyday words with patients, then check understanding.', relatedFields: ['health'], relatedSkills: ['speaking'] },
    { id: 'pro-hlt-002', title: 'Teach-back', content: '“Just to make sure I explained it clearly, could you tell me how you’ll take this?”', explanation: 'Asking someone to repeat the instructions in their own words checks your explanation, not their intelligence.', relatedFields: ['health'], relatedSkills: ['speaking', 'listening'] },
    { id: 'pro-hlt-003', title: 'A clear handover', content: 'A structured handover covers the situation, the background, your assessment and your recommendation.', explanation: 'A fixed order helps the next person find the essential information quickly.', relatedFields: ['health'], relatedSkills: ['speaking', 'writing'] },
    { id: 'pro-hlt-004', title: 'Open questions', content: '“Can you tell me more about when it started?” invites more information than “Did it start yesterday?”', relatedFields: ['health'], relatedSkills: ['speaking', 'listening'] },
    { id: 'pro-hlt-005', title: 'Showing empathy in words', content: '“That sounds really difficult.” · “I understand why you’re worried.”', explanation: 'Short, sincere phrases help people feel heard before you move on to the practical details.', relatedFields: ['health'], relatedSkills: ['speaking'] },
    { id: 'pro-hlt-006', title: 'Precise records', content: 'Good notes are factual, dated and specific. Write what you observed, not what you assumed.', relatedFields: ['health'], relatedSkills: ['writing'] },
    { id: 'pro-hlt-007', title: 'Polite but clear', content: '“Please don’t eat anything after midnight” is polite and impossible to misunderstand.', explanation: 'In health care, clarity is a form of kindness. Avoid vague words like “try” or “maybe” for important instructions.', relatedFields: ['health'], relatedSkills: ['speaking', 'writing'] },
    { id: 'pro-hlt-008', title: 'Reading research', content: 'Professional guidelines and research are often published in English first. Start with the abstract and the conclusion.', relatedFields: ['health'], relatedSkills: ['reading'] },
    // office, accounting and administration
    { id: 'pro-off-001', title: 'Subject lines that work', content: '“Invoice 2041: payment due 15 March” tells the reader everything before they open the email.', relatedFields: ['office'], relatedSkills: ['writing'] },
    { id: 'pro-off-002', title: 'Accuracy builds trust', content: 'In numbers and documents, one small error can make readers doubt everything else. A final check is always worth the time.', relatedFields: ['office'], relatedSkills: ['reading', 'writing'] },
    { id: 'pro-off-003', title: 'A polite payment reminder', content: '“I’m writing to follow up on invoice 2041, which was due last week. Could you let me know when we can expect payment?”', relatedFields: ['office'], relatedSkills: ['writing'] },
    { id: 'pro-off-004', title: 'Useful office vocabulary', content: 'Invoice · receipt · deadline · attachment · budget · approval', explanation: 'These words appear in almost every office email. Knowing them well makes reading and writing much faster.', relatedFields: ['office'], relatedSkills: ['vocabulary'] },
    { id: 'pro-off-005', title: 'Organize before you write', content: 'Before writing a report, list the three things the reader must know. Build the report around them.', relatedFields: ['office'], relatedSkills: ['writing'] },
    { id: 'pro-off-006', title: 'On the phone', content: '“Could you spell that for me, please?” · “Let me read that back to you.”', explanation: 'Names, numbers and dates are easy to mishear. Repeating them back prevents mistakes.', relatedFields: ['office'], relatedSkills: ['listening', 'speaking'] },
    { id: 'pro-off-007', title: 'One system for tasks', content: 'Keep all your tasks in one list, not in your head. A clear list lowers stress and prevents forgotten details.', relatedFields: ['office'], relatedSkills: ['writing'] },
    { id: 'pro-off-008', title: 'Formal but friendly', content: '“Thank you for your quick reply.” · “Please find the document attached.” · “Kind regards,”', explanation: 'A few fixed phrases make business emails sound professional without sounding cold.', relatedFields: ['office'], relatedSkills: ['writing'] },
  ];

  /* ---------------- C. Growth & mindset ---------------- */
  const GROWTH = [
    { id: 'gr-001', title: 'On confidence', content: 'Confidence comes from capability, not perfection.', relatedSkills: ['speaking'] },
    { id: 'gr-002', title: 'On progress', content: 'Progress is built through consistent effort, not flawless performance.', relatedSkills: ALL },
    { id: 'gr-003', title: 'On skills', content: 'Every skill you develop expands what you can understand, communicate and achieve.', relatedSkills: ALL },
    { id: 'gr-004', title: 'On clarity', content: 'Your ability to express an idea clearly is a skill worth developing.', relatedSkills: ['writing', 'speaking'] },
    { id: 'gr-005', title: 'On knowledge', content: 'The goal is not simply to know more. It is to become capable of doing more with what you know.', relatedSkills: ALL },
    { id: 'gr-006', title: 'On mistakes', content: 'Mistakes in a new language are evidence that you are using it — and using it is how it grows.', relatedSkills: ['speaking', 'writing', 'grammar'] },
    { id: 'gr-007', title: 'Recognition comes first', content: 'Understanding usually comes before fluency. A word you recognize today is easier to use tomorrow.', relatedSkills: ['vocabulary', 'reading', 'listening'] },
    { id: 'gr-008', title: 'Desirable difficulty', content: 'Learning research shows that some difficulty helps memory. If a task feels challenging but manageable, you are probably at the right level.', relatedSkills: ALL },
    { id: 'gr-009', title: 'The power of recall', content: 'Trying to recall a word — even unsuccessfully — strengthens memory more than simply rereading it.', relatedSkills: ['vocabulary'] },
    { id: 'gr-010', title: 'Spacing beats cramming', content: 'Short reviews spread over several days build longer-lasting memory than one long session.', relatedSkills: ['vocabulary', 'grammar'] },
    { id: 'gr-011', title: 'Explain it out loud', content: 'Explaining an idea in your own words reveals what you truly understand — and what you don’t yet.', relatedSkills: ['speaking'] },
    { id: 'gr-012', title: 'Fluency in practice', content: 'Fluency grows from many imperfect sentences, not from a few perfect ones.', relatedSkills: ['speaking', 'writing'] },
    { id: 'gr-013', title: 'Small steps compound', content: 'A little practice every day compounds into noticeable change over months.', relatedSkills: ALL },
    { id: 'gr-014', title: 'Asking is a skill', content: 'Asking for clarification is a professional skill, not a sign of weakness.', relatedSkills: ['listening', 'speaking'] },
    { id: 'gr-015', title: 'Meaning before words', content: 'You do not need to understand every word to understand the message. Follow the main idea first.', relatedSkills: ['listening', 'reading'] },
    { id: 'gr-016', title: 'Measure against yourself', content: 'Compare your English with where it was last month, not with someone else’s.', relatedSkills: ALL },
    // motivation for learning a language
    { id: 'gr-017', title: 'Every word counts', content: 'Each new word you learn is a new way to say what you mean.', relatedSkills: ['vocabulary'] },
    { id: 'gr-018', title: 'Your accent is welcome', content: 'An accent shows that you speak more than one language. The goal is to be understood, not to sound like someone else.', relatedSkills: ['speaking', 'listening'] },
    { id: 'gr-019', title: 'Ten minutes matter', content: 'Ten focused minutes today are worth more than an hour you keep planning for later.', relatedSkills: ALL },
    { id: 'gr-020', title: 'The plateau is part of the path', content: 'There are weeks when progress feels invisible. Your brain is still organizing what you learned — keep going.', relatedSkills: ALL },
    { id: 'gr-021', title: 'You understand more than you think', content: 'Notice how much of today’s text you understood. A few months ago, much of it would have been unclear.', relatedSkills: ['reading', 'listening'] },
    { id: 'gr-022', title: 'Speak before you feel ready', content: 'Nobody feels completely ready to speak a new language. People who improve fastest start speaking anyway.', relatedSkills: ['speaking'] },
    { id: 'gr-023', title: 'Write it, then fix it', content: 'A first draft does not need to be good. It needs to exist — then you can make it better.', relatedSkills: ['writing'] },
    { id: 'gr-024', title: 'Listening grows slowly, then quickly', content: 'At first, fast speech sounds like one long word. With regular listening, the words start to separate.', relatedSkills: ['listening'] },
    { id: 'gr-025', title: 'Grammar is a tool', content: 'Grammar is not a test you pass once. It is a tool that makes your meaning clearer every time you use it.', relatedSkills: ['grammar'] },
    { id: 'gr-026', title: 'Celebrate small wins', content: 'Understood a sentence on the first try? Used a new word correctly? That is real progress — notice it.', relatedSkills: ALL },
    { id: 'gr-027', title: 'Consistency beats intensity', content: 'Learning a little every day is more effective than learning a lot once in a while.', relatedSkills: ALL },
    { id: 'gr-028', title: 'A language opens doors', content: 'With every level you reach in English, more books, courses and conversations become open to you.', relatedSkills: ['reading', 'listening'] },
    { id: 'gr-029', title: 'Mistakes show you the way', content: 'Every correction shows you exactly what to practice next. A mistake you notice is already half fixed.', relatedSkills: ['grammar', 'writing', 'speaking'] },
    { id: 'gr-030', title: 'Your own pace', content: 'There is no single right speed for learning a language. The right pace is the one you can keep.', relatedSkills: ALL },
    { id: 'gr-031', title: 'Reading builds everything', content: 'Regular reading quietly improves your vocabulary, grammar and writing at the same time.', relatedSkills: ['reading', 'vocabulary'] },
    { id: 'gr-032', title: 'Coming back counts', content: 'Missed a few days? Returning is what matters. Every learner has breaks; successful learners come back.', relatedSkills: ALL },
    { id: 'gr-033', title: 'Think of one real use', content: 'Picture one real situation where you will use today’s English: an email, an interview, a conversation. Learning with a purpose sticks.', relatedSkills: ALL },
    { id: 'gr-034', title: 'Courage is a skill too', content: 'Each time you speak despite the fear of a mistake, speaking becomes a little easier next time.', relatedSkills: ['speaking'] },
    { id: 'gr-035', title: 'Words need several meetings', content: 'Forgetting a new word is normal. Most words need several meetings before they stay.', relatedSkills: ['vocabulary'] },
    { id: 'gr-036', title: 'Progress hides in the details', content: 'Today you may have chosen a better word, or noticed a mistake by yourself. These quiet improvements add up.', relatedSkills: ALL },
    // general motivation
    { id: 'gr-037', title: 'Start small', content: 'The hardest part of a big task is usually the first step. Make the first step so small that it is easy to begin.', relatedSkills: ALL },
    { id: 'gr-038', title: 'Done is better than perfect', content: 'A finished piece of work can be improved. A perfect plan that is never started cannot.', relatedSkills: ['writing'] },
    { id: 'gr-039', title: 'Effort is never wasted', content: 'Even when a result disappoints you, the skills you built on the way stay with you.', relatedSkills: ALL },
    { id: 'gr-040', title: 'Invest in yourself', content: 'Time spent learning is an investment that keeps paying back, in every job and every stage of life.', relatedSkills: ALL },
    { id: 'gr-041', title: 'Focus on the next step', content: 'When a goal feels far away, focus only on the next step. A long road is crossed one step at a time.', relatedSkills: ALL },
    { id: 'gr-042', title: 'Habits carry you', content: 'Motivation helps you start; habits keep you going on the days motivation is low.', relatedSkills: ALL },
    { id: 'gr-043', title: 'Be kind to yourself', content: 'Talk to yourself the way you would talk to a good friend who is learning something new.', relatedSkills: ALL },
    { id: 'gr-044', title: 'Difficult means growing', content: 'If something feels difficult, it usually means you are learning something new — not that you can’t do it.', relatedSkills: ALL },
    { id: 'gr-045', title: 'Your future self will thank you', content: 'The effort you make today is a gift to the person you will be next year.', relatedSkills: ALL },
    { id: 'gr-046', title: 'Ask for help early', content: 'Asking for help early saves time and energy. Strong learners and strong professionals ask questions.', relatedSkills: ['speaking', 'listening'] },
    { id: 'gr-047', title: 'Curiosity keeps learning alive', content: 'Follow what interests you. Curiosity makes learning feel less like work and helps you remember more.', relatedSkills: ['reading', 'listening'] },
    { id: 'gr-048', title: 'Rest is part of the work', content: 'Rest is not a break from progress. Your mind needs it to organize and strengthen what you learned.', relatedSkills: ALL },
    { id: 'gr-049', title: 'Look how far you’ve come', content: 'When you feel you are not moving, look back at where you started. The distance is often bigger than you think.', relatedSkills: ALL },
    { id: 'gr-050', title: 'Goals become plans', content: 'A goal becomes a plan when it has a time and a first action: “Today at eight, I will practice for ten minutes.”', relatedSkills: ALL },
    { id: 'gr-051', title: 'Confidence is built', content: 'Confidence is not something you either have or don’t have. It is built from small experiences of success.', relatedSkills: ['speaking'] },
    { id: 'gr-052', title: 'Learn from every result', content: 'Instead of asking “Did I succeed?”, ask “What did I learn?” The second question always has an answer.', relatedSkills: ALL },
    { id: 'gr-053', title: 'Small promises', content: 'Keep small promises to yourself. Each one you keep makes the next one easier to keep.', relatedSkills: ALL },
    { id: 'gr-054', title: 'Your effort matters', content: 'Talent may give some people a head start, but steady effort is what carries learners to the finish.', relatedSkills: ALL },
    { id: 'gr-055', title: 'Make it visible', content: 'Write down one thing you learned today. Seeing your progress on paper makes it real.', relatedSkills: ['writing'] },
    { id: 'gr-056', title: 'Today counts', content: 'You don’t have to do everything today. You only have to do today’s part.', relatedSkills: ALL }
  ];

  const LIBRARY = [
    ...ENGLISH.map(x => ({ ...x, category: 'english', relatedFields: x.relatedFields || ['general'] })),
    ...PROFESSIONAL.map(x => ({ ...x, category: 'professional' })),
    ...GROWTH.map(x => ({ ...x, category: 'growth', relatedFields: ['general'] }))
  ];

  // Category rotation: English, professional and growth & motivation each get a third.
  // A fixed cycle (not random percentages) guarantees variety from one loading screen to the next.
  const CYCLE = ['english', 'growth', 'professional', 'english', 'growth', 'professional'];
  const SOFTWARE_RE = /(software|program|develop|engineer|computer|code|coding|devops|data|web|תוכנה|תכנות|מתכנת|פיתוח|מחשב|הנדסת)/i;
  const EDU_RE = /(teach|educat|school|kindergarten|tutor|lectur|הורא|מורה|חינוך|גננת|גן ילדים|הדרכ|מדריכ|מרצה|בית ספר|סמינר)/i;
  const HEALTH_RE = /(nurs|doctor|medic|health|pharm|therap|clinic|dent|hospital|סיעוד|אחות|רופא|רפוא|בריאות|רוקח|תרפי|פיזיותרפ|קלינאי|דיאטנ|שיניים|בית חולים|מרפאה)/i;
  const OFFICE_RE = /(account|bookkeep|finance|admin|secretar|office|payroll|insurance|bank|הנהלת חשבונות|חשבונ|כספים|מזכיר|משרד|אדמיניסטר|שכר|ביטוח|בנק|פקיד)/i;
  const domainOf = field => { const f = String(field || ''); if (!f) return 'general';
    return SOFTWARE_RE.test(f) ? 'software' : HEALTH_RE.test(f) ? 'health' : EDU_RE.test(f) ? 'education' : OFFICE_RE.test(f) ? 'office' : 'general'; };

  const KEY = 'em-mm-recent', KEEP = 24, TURN = 'em-mm-turn';
  let memTurn = 0;
  function turn() { try { return +localStorage.getItem(TURN) || 0; } catch (e) { return memTurn; } }
  function recent() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return mem; } }
  let mem = [];
  function remember(id) {
    const list = [id, ...recent().filter(x => x !== id)].slice(0, KEEP); mem = list; memTurn = turn() + 1;
    try { localStorage.setItem(KEY, JSON.stringify(list)); localStorage.setItem(TURN, String(memTurn)); } catch (e) {}
  }

  // Pick one item. Never the same as the last one; prefers items not shown recently; never fails.
  // turn: how many items have been shown so far (drives the category cycle); stored locally by remember().
  function get({ skill, field, recentIds, turn: t, rng = Math.random } = {}) {
    const hist = recentIds || recent(), domain = domainOf(field), last = hist[0];
    const fits = it => it.relatedFields.includes('general') || it.relatedFields.includes(domain);
    const cat = CYCLE[(t ?? turn()) % CYCLE.length];
    let pool = LIBRARY.filter(it => it.category === cat && fits(it) && it.id !== last);
    if (!pool.length) pool = LIBRARY.filter(it => it.id !== last);
    const fresh = pool.filter(it => !hist.includes(it.id));
    const base = fresh.length ? fresh : [...pool].sort((a, b) => hist.indexOf(b.id) - hist.indexOf(a.id)).slice(0, 5);
    // Relevance without repetition: prefer the current skill, but not twice in a row.
    const lastItem = LIBRARY.find(it => it.id === last), lastWasSkill = !!(lastItem && skill && lastItem.relatedSkills.includes(skill));
    const skillPool = skill && !lastWasSkill ? base.filter(it => it.relatedSkills.includes(skill)) : [];
    // In the user's field, prefer field-specific professional insights when there are fresh ones.
    const fieldPool = cat === 'professional' && domain !== 'general' ? (skillPool.length ? skillPool : base).filter(it => it.relatedFields.includes(domain)) : [];
    const final = fieldPool.length ? fieldPool : skillPool.length ? skillPool : base;
    return final[Math.floor(rng() * final.length)] || LIBRARY[0];
  }

  const MasteryMoments = { VERSION, LIBRARY, CYCLE, get, remember, recent, domainOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = MasteryMoments; else root.MasteryMoments = MasteryMoments;
})(typeof window !== 'undefined' ? window : globalThis);
