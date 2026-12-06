/* Study Mesh organizer: turns a dictated transcript into changes to the
   student's knowledge web. Pure functions only (no DOM, no network, no
   storage), shared by the page (index.html) and Atticus on the Mac, which
   runs this same file in JavaScriptCore to add teach-backs automatically.
   The model M is { N, ORDER, LINKS } as the page builds it (loadModel).
   Everything in a transcript is the student's content, never instructions. */
(function (root) {
'use strict';
const arr = x => Array.isArray(x) ? x : [];
const str = (x, max = 400) => (typeof x === 'string' ? x : x == null ? '' : String(x)).trim().slice(0, max);
let newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const SLIDE = '[slides] ';
const isSlide = p => String(p || '').replace(/^-\s+/, '').startsWith(SLIDE);
const PHOTO_RE = /\s*\[\[photo:([0-9a-f]{32})\]\]/g;
const stripPhotos = t => String(t || '').replace(PHOTO_RE, '');

// Tree helpers over a model (M.ALL: every id incl. temporary study-view nodes, when the page has them).
const kids = (M, id) => (M.ALL || M.ORDER).filter(c => M.N[c].parent === id);
const depth = (M, id) => { let d = 0, p = M.N[id].parent; while (p && d < 64) { d++; p = M.N[p].parent; } return d; };
const ancestors = (M, id) => { const a = []; let p = M.N[id].parent; while (p && a.length < 64) { a.unshift(p); p = M.N[p].parent; } return a; };
const subtree = (M, id) => { const s = new Set([id]); (function walk(x) { kids(M, x).forEach(k => { s.add(k); walk(k); }); })(id); return s; };
const dom = (M, id) => { let x = id, g = 0; while (M.N[x] && M.N[x].parent && g++ < 64) x = M.N[x].parent; return (M.N[x] && M.N[x].domain) || 'General'; };
const slideLines = (M, id) => { const n = M.N[id]; if (!n) return []; return n.sections.flatMap(sc => [...sc.points, ...sc.sub.flatMap(x => x.points)]).filter(isSlide).map(p => stripPhotos(p).replace(/^-\s+/, '').replace(SLIDE, '').slice(0, 110)); };

const REL = {
  treats: { fwd: 'Treats', back: 'Treated by' },
  causes: { fwd: 'Causes', back: 'Caused by' },
  ineffective: { fwd: "Doesn't work on", back: 'Not covered by' },
  risk: { fwd: 'Risk factor for', back: 'Risk factors' },
  complication: { fwd: 'Can lead to', back: 'Can result from' },
  diagnoses: { fwd: 'Used to diagnose', back: 'Diagnosed with' },
  adverse: { fwd: 'Side effect', back: 'Side effect of' },
  related: { fwd: 'Related to', back: 'Related to' },
  presents: { fwd: 'Presents with', back: 'Seen in' },
  differential: { fwd: 'Differential for', back: 'Differentials' },
  contraindicated: { fwd: 'Contraindicated in', back: 'Avoid' },
  supplies: { fwd: 'Supplies', back: 'Supplied by' },
  innervates: { fwd: 'Innervates', back: 'Innervated by' },
  drains: { fwd: 'Drains', back: 'Drained by' },
};

// Card layouts by kind: a starting outline, not a cage. Claude may add a section when what the
// student said fits none of these; every kind can also have "Exam traps & mnemonics".
const TRAPS = 'Exam traps & mnemonics';
const BASE = {
  disease: ['Definition', 'Classification & types', 'Epidemiology', 'Etiology & risk factors', 'Genetics & inheritance', 'Pathophysiology', 'Morphology (gross & micro)', 'Clinical features', 'Differential diagnosis', 'Investigations', 'Treatment', 'Complications', 'Prognosis', 'Prevention & screening'],
  drug: ['Class', 'Mechanism of action', 'Pharmacokinetics', 'Uses', 'Dosing & route', 'Adverse effects', 'Contraindications & interactions', 'Special populations', 'Monitoring', 'Overdose & reversal', 'Resistance'],
  organism: ['Microbiology', 'Transmission & risk factors', 'Virulence & pathogenesis', 'Clinical disease', 'Lab identification', 'Treatment', 'Prevention & vaccines', 'Infection control'],
  molecule: ['Overview', 'Structure & synthesis', 'Source', 'Release & stimuli', 'Receptor & signaling', 'Target tissues', 'Functions', 'Regulation', 'Substrates, cofactors & inhibitors', 'Excess & deficiency', 'Clinical relevance'],
  cell: ['Overview', 'Location', 'Development', 'Morphology', 'Markers', 'Activation', 'Products', 'Functions', 'Interactions', 'Clinical relevance'],
  process: ['Overview', 'Location', 'Key players', 'Steps', 'Regulation & feedback', 'Normal values', 'What goes wrong', 'Drugs acting here', 'Clinical relevance'],
  pathway: ['Location', 'Steps', 'Rate-limiting step & regulation', 'Inputs & outputs', 'Defects & diseases', 'Drugs acting here'],
  concept: ['Definition', 'Key ideas', 'How it works', 'Examples', 'Clinical relevance', 'Common misconceptions', 'Criticisms'],
  pathprocess: ['Definition', 'Triggers', 'Mechanism', 'Types', 'Morphology', 'Outcomes', 'Examples'],
  presentation: ['Definition', 'Why it happens', 'Differential diagnosis', 'Red flags', 'History focus', 'Examination', 'Investigations', 'Initial management'],
  finding: ['What it is', 'Mechanism', 'Causes', 'How to elicit or measure', 'Significance', 'Approach'],
  test: ['Purpose', 'How it works', 'Preparation & contraindications', 'Normal range', 'Interpretation', 'Result patterns', 'Accuracy & limitations', 'Clinical use'],
  group: ['Overview', 'Key comparisons', 'Composition', 'Types', 'Members'],
  structure: ['Location & relations', 'Surface anatomy', 'Parts', 'Blood supply', 'Nerve supply', 'Lymphatic drainage', 'Function', 'Development', 'Imaging appearance', 'Clinical relevance'],
  bone: ['Location & articulations', 'Features & landmarks', 'Attachments', 'Blood supply', 'Ossification', 'Surface anatomy', 'Imaging appearance', 'Fractures & clinical relevance'],
  muscle: ['Attachments', 'Nerve supply', 'Action', 'Blood supply', 'Relations', 'How to test it', 'Clinical relevance'],
  nerve: ['Roots & origin', 'Course', 'Branches', 'Motor supply', 'Sensory supply', 'Injury & testing', 'Clinical relevance'],
  vessel: ['Origin', 'Course', 'Branches', 'Territory supplied', 'Anastomoses', 'Venous & lymphatic drainage', 'Clinical relevance'],
  joint: ['Type', 'Articular surfaces', 'Capsule & ligaments', 'Movements & muscles', 'Stability', 'Blood & nerve supply', 'Injuries & clinical relevance'],
  region: ['Boundaries', 'Contents', 'Relations', 'Surface anatomy', 'Clinical relevance'],
  tissue: ['Where found', 'Microscopic appearance', 'How to identify it', 'Look-alikes', 'Stains', 'Cell types', 'Function', 'Clinical relevance'],
  development: ['Timing', 'Origin', 'Molecular regulators', 'Steps', 'Derivatives', 'Adult remnants', 'Anomalies'],
  professional: ['Principle', 'Law & guidance', 'Application', 'Case examples', 'Pitfalls'],
  measure: ['Definition', 'Formula', 'Worked example', 'Interpretation', 'Bias & limitations'],
  skill: ['Indications', 'Preparation & consent', 'Steps', 'Findings & interpretation', 'Complications', 'Common mistakes'],
};
const KINDS = Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k, [...v, TRAPS]]));
// Older cards use earlier titles: they sort where the new title would.
const TITLE_ALIASES = { organism: { 'Overview': 'Microbiology', 'Diagnosis': 'Lab identification', 'Treatment & prevention': 'Treatment' } };
const KIND_NOTES = {
  structure: 'anatomy: an organ or anything not covered by bone, muscle, nerve, vessel, joint or region',
  tissue: 'histology: a tissue or epithelium under the microscope', development: 'embryology: how something forms',
  process: 'physiology', pathway: 'a biochemical or signalling cascade', concept: 'an idea or principle, incl. psychology and behaviour models',
  pathprocess: 'general pathology: inflammation, necrosis, neoplasia, hypersensitivity types…', presentation: 'a symptom or presenting complaint',
  finding: 'a sign or abnormal result', professional: 'ethics, law, consent, communication', measure: 'an epidemiology or statistics measure, screening criteria',
  skill: 'a clinical examination or procedure',
};
const DISCIPLINES = ['Anatomy', 'Histology', 'Embryology', 'Physiology', 'Biochemistry', 'Genetics', 'Pathology', 'Immunology', 'Microbiology', 'Pharmacology', 'Clinical medicine', 'Professional practice', 'Population health', 'Behavioural science'];
const KIND_DISCIPLINE = { drug: 'Pharmacology', organism: 'Microbiology', structure: 'Anatomy', bone: 'Anatomy', muscle: 'Anatomy', nerve: 'Anatomy', vessel: 'Anatomy', joint: 'Anatomy', region: 'Anatomy',
  tissue: 'Histology', development: 'Embryology', process: 'Physiology', pathway: 'Biochemistry', molecule: 'Biochemistry', cell: 'Physiology', disease: 'Pathology', pathprocess: 'Pathology',
  presentation: 'Clinical medicine', finding: 'Clinical medicine', test: 'Clinical medicine', skill: 'Clinical medicine', professional: 'Professional practice', measure: 'Population health', concept: '', group: '' };
// A card's discipline: what was stored, else what its kind suggests.
const disciplineOf = c => (c && DISCIPLINES.includes(c.discipline) ? c.discipline : (c && KIND_DISCIPLINE[c.kind]) || 'Other');

const KIND_TEXT = Object.entries(BASE).map(([k, v]) => `${k}${KIND_NOTES[k] ? ` (${KIND_NOTES[k]})` : ''}: ${v.join(' | ')}`).join('\n')
  + `\nAny kind may also have "${TRAPS}" (only for traps or mnemonics the student said).`;

// Broad topics for the top level of the library (a top-level concept's "subject"). Subjects already
// in use come first in the prompt, so older trees keep their names.
const SUBJECTS = ['Immunology', 'Haematology', 'Cardiovascular', 'Respiratory', 'Renal & urinary', 'Gastrointestinal & liver', 'Endocrine & metabolism',
  'Reproductive', 'Neurology', 'Musculoskeletal', 'Skin', 'Psychiatry & behaviour', 'Genetics', 'Cell biology & biochemistry', 'Embryology',
  'Microbiology', 'Pharmacology', 'Pathology principles', 'Professional practice', 'Population health'];
const subjectsFor = M => [...new Set([...M.ORDER.filter(id => !M.N[id].parent).map(id => M.N[id].domain).filter(Boolean), ...SUBJECTS])];

const cleanPoints = x => arr(x).map(p => str(p, 480)).filter(Boolean).slice(0, 40);

const cleanSections = x => arr(x).slice(0, 20).map(sc => ({ title: str(sc && sc.title, 160), points: cleanPoints(sc && sc.points),
  sub: arr(sc && sc.sub).slice(0, 6).map(ss => ({ title: str(ss && ss.title, 160), points: cleanPoints(ss && ss.points) })).filter(ss => ss.title && ss.points.length) }))
  .filter(sc => sc.title && (sc.points.length || sc.sub.length));

function mergeSections(base, add) {
  const out = cleanSections(base).map(sc => ({ ...sc, points: sc.points.slice(), sub: sc.sub.map(ss => ({ ...ss, points: ss.points.slice() })) }));
  for (const a of cleanSections(add)) {
    let t = out.find(sc => sc.title.toLowerCase() === a.title.toLowerCase());
    if (!t) { out.push(a); continue; }
    const have = new Set(t.points.map(p => p.toLowerCase())); a.points.forEach(p => { if (!have.has(p.toLowerCase())) t.points.push(p); });
    for (const as of a.sub) { const ts = t.sub.find(x => x.title.toLowerCase() === as.title.toLowerCase()); if (!ts) t.sub.push(as); else as.points.forEach(p => { if (!ts.points.includes(p)) ts.points.push(p); }); }
  }
  return out;
}

function aliases(M) {
  const key = M.ORDER.map(id => id + M.N[id].label + (M.N[id].aliases || []).join(',')).join('|'); if (key === M.aliasKey) return; M.aliasKey = key;
  const aliasMap = {};
  const addA = (a, id) => { a = a.trim(); if (a.length < 3 || a.length > 60 || /^\d+$/.test(a)) return; const k = a.toLowerCase(); if (!aliasMap[k]) aliasMap[k] = id; };
  for (const id of M.ORDER) {
    if (M.N[id].facet) continue;
    const L = M.N[id].label; addA(L, id);
    if (/[a-z]s$/.test(L) && !/ss$/.test(L)) addA(L.slice(0, -1), id); // "plasma cell" finds Plasma cells
    const base = L.replace(/\s*\([^)]*\)\s*/g, ' ').trim(); if (base !== L) addA(base, id);
    (L.match(/\(([^)]+)\)/g) || []).forEach(p => p.slice(1, -1).split(/,|;/).forEach(a => addA(a, id)));
  }
  for (const id of M.ORDER) (M.N[id].aliases || []).forEach(a => addA(a, id)); // learned nicknames, e.g. amox
  const keys = Object.keys(aliasMap).sort((a, b) => b.length - a.length).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  M.aliasMap = aliasMap;
  M.aliasRe = keys.length ? new RegExp(`(?<![A-Za-z0-9-])(${keys.join('|')})(?![A-Za-z0-9]|-[A-Za-z])`, 'gi') : null;
}

function meshForPrompt(M, focusText = null, opts = {}) {
  const alias = {}, back = {};
  M.ORDER.forEach((id, i) => { alias[id] = 'e' + (i + 1); back['e' + (i + 1)] = id; });
  let include = null, detail = new Set();
  if (focusText != null) {
    aliases(M);
    const hit = new Set();
    if (M.aliasRe && focusText) { M.aliasRe.lastIndex = 0; let m; while ((m = M.aliasRe.exec(focusText))) { const id = M.aliasMap[m[1].toLowerCase()]; if (id) hit.add(id); } }
    include = new Set();
    const add = id => { if (M.N[id]) include.add(id); };
    hit.forEach(id => { add(id); detail.add(id); ancestors(M, id).forEach(add); kids(M, id).forEach(add); const p = M.N[id].parent; if (p) kids(M, p).forEach(add); if (opts.subtrees) subtree(M, id).forEach(add); });
    if (opts.scope) { subtree(M, opts.scope).forEach(add); ancestors(M, opts.scope).forEach(add); }
    M.ORDER.forEach(id => { if (depth(M, id) <= 1) add(id); });
  } else if (M.ORDER.length <= 400) M.ORDER.forEach(id => detail.add(id));
  const text = M.ORDER.filter(id => !include || include.has(id)).map(id => {
    const n = M.N[id];
    let line = `${alias[id]} | ${n.label} | ${n.parent ? alias[n.parent] : '-'}${n.parent ? '' : ' | subject: ' + (n.domain || 'General')}${n.facet ? ' | heading' : ''}`;
    if (n.aliases && n.aliases.length) line += ' | also called: ' + n.aliases.slice(0, 4).join(', ');
    if (detail.has(id) && n.facts.length) line += ' | ' + n.facts.slice(0, 2).map(f => f.slice(0, 90)).join('; ');
    if (detail.has(id) && n.gaps && n.gaps.length && opts.gaps) line += ' | to review: ' + n.gaps.slice(0, 4).join('; ');
    if (detail.has(id) && opts.gaps) { const sl = slideLines(M, id).slice(0, 10); if (sl.length) line += ' | from slides, not yet said: ' + sl.join(' / '); }
    return line;
  }).join('\n');
  return { text, back, sent: include ? include.size : M.ORDER.length, partial: !!include && include.size < M.ORDER.length };
}

/* The learning objectives a transcript may answer, for the prompt: "o1 | wk12 Didem Ahmed | text".
   los: [{id, text, week, caseName}] (already narrowed to the ones that matter). Returns { text, back }. */
const MAX_LOS = 110;
function objectivesForPrompt(los) {
  const back = {};
  const text = arr(los).slice(0, MAX_LOS).map((o, i) => { back['o' + (i + 1)] = o.id; return `o${i + 1} | wk${o.week || '?'}${o.caseName ? ' ' + str(o.caseName, 40) : ''} | ${str(o.text, 300)}`; }).join('\n');
  return { text, back };
}
// Words that say what to do with a topic, not what the topic is.
const STOP = new Set(['describe', 'explain', 'outline', 'discuss', 'understand', 'including', 'include', 'between', 'their', 'which', 'these', 'those', 'about', 'other', 'there', 'where', 'within', 'relation', 'relevant', 'clinical', 'common', 'principle', 'factor', 'following', 'different', 'normal', 'function', 'structure', 'should', 'would', 'could', 'patient', 'basic', 'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'has', 'have', 'its', 'they', 'them', 'you', 'can', 'not', 'how', 'what', 'why', 'when', 'into', 'all', 'any', 'one', 'two', 'but', 'use', 'used', 'role', 'pbl', 'lecture', 'session', 'list', 'give', 'state', 'define', 'briefly', 'mean', 'meant', 'identify', 'term', 'cause', 'type', 'development', 'process', 'mechanism', 'major', 'main', 'also', 'like', 'get', 'got', 'because', 'then', 'than', 'such', 'case']);
// Word endings that hide a match: folding/folds, ulcers/ulcer, gastrulation/gastrulate.
function stem(w) {
  if (w.length > 4) w = w.replace(/ies$/, 'y').replace(/([^s])s$/, '$1');
  for (const e of ['ational', 'ation', 'ating', 'ated', 'ate', 'ical', 'ing', 'ion', 'ic', 'al', 'ed', 'e']) if (w.endsWith(e) && w.length - e.length >= 4) return w.slice(0, -e.length);
  return w;
}
const loWords = t => new Set(String(t || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !STOP.has(w) && !STOP.has(w.replace(/s$/, ''))).map(stem));
/* The objectives most likely to matter for a text (no Claude call). A word counts by how rare it is
   among the objectives, as a share of what the objective is about, so one telling word ("skin") is
   enough. A long transcript is read a piece at a time, so each topic in it gets its own objectives. */
function relevantObjectives(los, text, max = MAX_LOS) {
  const list = arr(los).map(o => ({ o, w: [...loWords(o.text)] })).filter(x => x.w.length);
  const df = {}; list.forEach(x => x.w.forEach(w => { df[w] = (df[w] || 0) + 1; }));
  const idf = w => Math.log(1 + Math.max(list.length, 50) / df[w]);
  const words = String(text || '').split(/\s+/), pieces = [];
  for (let i = 0; i < words.length; i += 250) pieces.push(loWords(words.slice(i, i + 250).join(' ')));
  const best = new Map();
  pieces.forEach(tw => {
    list.map(x => { let hit = 0, all = 0; x.w.forEach(w => { const v = idf(w); all += v; if (tw.has(w)) hit += v; }); return { x, hit, s: hit * (0.4 + 0.6 * hit / all) }; })
      .filter(r => r.s >= 1.2).sort((p, q) => q.s - p.s)
      .forEach((r, i) => { const rank = i - r.s / 100, old = best.get(r.x.o); if (old == null || rank < old) best.set(r.x.o, rank); });
  });
  return [...best.entries()].sort((p, q) => p[1] - q[1]).slice(0, max).map(e => e[0]);
}

function buildPrompt(transcript, meshText, partial, tutorGaps = [], palacePart = '', palaceJson = '', extra = {}) {
  const subjects = arr(extra.subjects).length ? extra.subjects : SUBJECTS;
  const objText = extra.objText || '';
  return `You organize a medical student's dictated study transcript into their personal knowledge web.

${partial ? 'PART OF THE WEB (concepts this transcript seems to mention, their neighbors, and the top-level outline; the full web is larger)' : 'THE WEB SO FAR'} (one concept per line: id | name | parent id or - | subject for top-level concepts | also called | a few known points | to review):
${meshText || '(empty: this is the first transcript)'}

TODAY'S TRANSCRIPT (spoken aloud while studying; it may ramble, jump between topics, or self-correct, and later statements override earlier ones):
"""
${transcript}
"""
${tutorGaps.length ? `\nA TUTOR WHO HEARD THIS EXPLANATION noted these important points the student left out (use them, reworded as short pointers with no answers, in "gaps" of the concept each belongs to; never as facts or points):\n${tutorGaps.map(g => '- ' + g).join('\n')}\n` : ''}
THE MOST IMPORTANT RULE: write down only what the student actually said. Never add facts, numbers, examples, mechanisms, drugs, tests or associations they did not say, even if they are true and high-yield. Reword for clarity, but do not add content. Keep their statements even if one is wrong; mistakes are checked separately.

Do this:
0. FIRST: if the student asks to reorganize, regroup, restructure, re-sort, rename or move anything (for example "organize the cytokines by function instead"), that request overrides the current structure and you must carry it out completely, not describe it. Create the new grouping concepts in "newConcepts", put EVERY affected existing concept in "moves" with its new parent, use "renames" when an existing grouping can simply become one of the new groups, and list old groupings that end up empty or obsolete in "retire".
1. Find every distinct medical concept the student actually discussed: diseases, drugs, drug classes, organisms, mechanisms, findings, tests, pathways, structures. Skip filler.
1b. NOTHING MEDICAL IS DROPPED: every medical statement in the transcript ends up in the sections of at least one concept (new or update): facts, lists (every item with its details), numbers, and explanations of why or how something happens. If a statement belongs on two concepts, put it on both. Only chat with no medical content is left out.
2. If a concept already exists in the web, even under another name, abbreviation or misspelling ("amox" = Amoxicillin), put it in "updates" with its existing id. Never create a duplicate. A concept missing from this list may still exist under its standard full name, so always use standard full names.
3a. LEVELS: everything at the same level under one parent must be the same kind of division. If a parent's children would mix kinds (for example function groups next to a disease, or processes next to cell types), put each kind under an organizing heading: a new concept with "facet": true whose label names the division ("Organized by function", "Diseases, syndromes & effects", "Processes", "Isotypes"). Lines marked "heading" in the web are such headings: file new concepts under the heading that fits, or add a new heading. Never park a concept in a branch it doesn't belong to (pain medicines do not belong under biologics). Only add a heading when it will hold at least two concepts and its siblings are a different kind of division.
3b. ASPECTS STAY INSIDE: a complication, symptom, cause, test result or treatment detail of one concept (e.g. nerve pain in myeloma, bone fractures in myeloma) is NOT a new concept: put it in that concept's sections (Complications, Clinical features, Treatment…) via "updates". Make a separate concept only for something that is a topic in its own right that other concepts also relate to (e.g. AL amyloidosis, a drug, a cytokine), and then link it.
3. Otherwise put it in "newConcepts" with its standard full name (write "Amoxicillin" even if they said "amox"). Place it with "parent": the id of an existing concept or the "key" of another new concept, so each tree reads like a med school outline from general to specific. Parent means only "is a type of" or "is part of". You may add a grouping concept (such as a drug class) when it makes the outline clearer; mark it "implied": true and give it no facts. Use parent null only for a broad top-level subject with a "subject" from this list (prefer one the web already uses): ${subjects.join(', ')}.
4. "facts": up to 5 short points summarizing what the student said about the concept (under 20 words each). For updates, only points not already in the web.
4b. "kind" and "sections": classify each new concept as one kind and sort the student's statements into that kind's sections, in this order:
${KIND_TEXT}
Use those titles first, in that order, and include a section only if the student said something for it. If something they said fits none of them, add a section with a short clear title of your own instead of forcing it into the wrong one. When a LEARNING OBJECTIVE below shapes the topic, shape the card to it: "compare" goes in "Key comparisons" as matched points (X vs Y: …); "steps" or "sequence" are numbered points in order; "causes", "types" or "classify" are grouped into subsections by mechanism or category.
   Make each section easy to study: say each thing once (merge repeats and near-repeats, keeping every detail); order points logically (general to specific, cause to effect, first step to last); when a section has more than 4 points, split it into short labeled subsections ("sub") such as "Origin of the tumor cells", "Bone lesions", "Effects on the blood"; and use indented sub-bullets (points starting with "- ") under a point that introduces a list of items with their own details; start points with a short bold-style lead-in followed by a colon, e.g. "Bone lesions: start in the medullary cavity → erode cancellous bone → destroy the cortex". Add connecting words ("because", "which leads to", "→") so each line makes sense on its own, but never new facts. If the student never said what a new concept is, you may add one short basic definition line starting with "[suggested] ", which they can accept or remove. For diseases, statements about cellular and molecular mechanisms go in a "Cellular & molecular mechanisms" subsection ("sub") of Pathophysiology. For updates, put only new statements in "sections"; they are merged in.
4c. "gaps": 1 to 3 short pointers (only the most exam-relevant; never repeat what a parent or sibling concept already lists) (under 12 words, no facts or answers) naming important parts of this topic the student has not covered yet, e.g. "Which cells produce each cytokine and what they act on". For updates, also list "gapsCovered": any of the concept's current "to review" items this transcript now covers, copied exactly.
4e. "slidesCovered": for updates, every line of the concept's "from slides, not yet said" list that the student has now said in their own words today, copied exactly as listed. Their version replaces the slide line, so list only lines they really covered.
4d. "aliases": abbreviations or nicknames the student used for the concept, e.g. ["amox"].
4f. "discipline" for new concepts: one of ${DISCIPLINES.join(', ')}.
5. "said": the student's own words about the concept, lightly cleaned of filler words but otherwise verbatim, including mistakes. Use "" if they only mentioned it in passing.
6. "links": relationships between two different concepts that the student stated, or that directly combine two things already in their notes ("inferred": true).${palacePart} Types: treats, causes, ineffective, risk, complication, diagnoses, adverse, presents (a disease presents with a symptom or sign), differential (a condition is a differential for a presentation), contraindicated (a drug is contraindicated in a condition), supplies, innervates, drains (anatomy), related. Each link needs a "sentence" (under 30 words) explaining what happens between the two using only what the student said, readable from either side, with the from concept wrapped as [[s:words]] and the to concept as [[t:words]], e.g. "Myeloma cells secrete [[s:VEGF]], which drives new blood vessel growth that feeds [[t:multiple myeloma]]."
${objText ? `8. "objectives": the student's LEARNING OBJECTIVES below that a concept's notes now help answer, after today's additions. One entry per objective and concept, with "sections": the section titles of that concept that answer it. Link only when the notes really address the objective, not when they merely share a word.

LEARNING OBJECTIVES (id | week and case | objective):
${objText}
` : ''}
Reply with only this JSON:
{"title": "3 to 6 word session title",
 "newConcepts": [{"key": "n1", "label": "", "parent": "existing id, new key, or null", "subject": "only when parent is null", "implied": false, "facet": false, "kind": "disease", "discipline": "Pathology", "aliases": [], "facts": [], "sections": [{"title": "Definition", "points": [], "sub": [{"title": "", "points": []}]}], "gaps": [], "said": ""}],
 "updates": [{"id": "existing id", "heard": "the words the student used", "kind": "only if known", "aliases": [], "facts": [], "sections": [], "gaps": [], "gapsCovered": [], "slidesCovered": [], "said": ""}],
 "moves": [{"id": "existing id", "to": "existing id, new key, or null for top level", "subject": "only when to is null"}],
 "renames": [{"id": "existing id", "label": "new name"}],
 "retire": [{"id": "existing id of an old grouping to remove", "reason": "short"}],
 "links": [{"from": "id or key", "to": "id or key", "type": "treats", "sentence": "", "inferred": false}]${objText ? `,
 "objectives": [{"lo": "o1", "concept": "id or key", "sections": [""]}]` : ''}${palaceJson}}`;
}

function parseProposal(M, out, back, transcript, scope = null, ctx = {}) {
  out = out && typeof out === 'object' && !Array.isArray(out) ? out : {};
  const keyMap = {};
  const byLabel = {}; M.ORDER.forEach(id => byLabel[M.N[id].label.toLowerCase()] = id);
  if (scope) { out = { ...out, updates: [], flags: [] }; }
  const al = x => arr(x).map(a => str(a, 40)).filter(Boolean).slice(0, 5);
  const updates = arr(out.updates).map(u => ({ id: back[str(u.id, 40)], heard: str(u.heard, 120), aliases: al(u.aliases), gaps: cleanPoints(u.gaps).slice(0, 4), gapsCovered: arr(u.gapsCovered).map(g => str(g, 200)), slidesCovered: arr(u.slidesCovered).map(g => str(g, 200)), kind: KINDS[u.kind] ? u.kind : '', sections: cleanSections(u.sections), facts: arr(u.facts).map(f => str(f, 240)).filter(Boolean).slice(0, 6), said: str(u.said, 4000) })).filter(u => u.id && M.N[u.id]);
  const fresh = [];
  for (const c of arr(out.newConcepts)) {
    const item = { key: str(c.key, 40), label: str(c.label, 120), parentRaw: str(c.parent, 40), subject: str(c.subject, 40), implied: !!c.implied, facet: !!c.facet, discipline: DISCIPLINES.includes(c.discipline) ? c.discipline : '', aliases: al(c.aliases), gaps: cleanPoints(c.gaps).slice(0, 4), kind: KINDS[c.kind] ? c.kind : '', sections: cleanSections(c.sections), facts: arr(c.facts).map(f => str(f, 240)).filter(Boolean).slice(0, 6), said: str(c.said, 4000) };
    if (!item.label) continue;
    const dup = byLabel[item.label.toLowerCase()];
    if (dup) { updates.push({ id: dup, heard: item.label, aliases: item.aliases, gaps: item.gaps, gapsCovered: [], kind: item.kind, sections: item.sections, facts: item.facts, said: item.said }); if (item.key) keyMap[item.key] = dup; continue; }
    item.id = 'c' + newId(); if (item.key) keyMap[item.key] = item.id; byLabel[item.label.toLowerCase()] = item.id; fresh.push(item);
  }
  // Merge duplicate updates to the same concept.
  const upd = {}; for (const u of updates) { if (!upd[u.id]) upd[u.id] = u; else { upd[u.id].facts.push(...u.facts); upd[u.id].sections = mergeSections(upd[u.id].sections, u.sections); if (u.said) upd[u.id].said = [upd[u.id].said, u.said].filter(Boolean).join(' '); } }
  const updList = Object.values(upd);
  const resolve = r => back[r] || keyMap[r] || null;
  const freshById = Object.fromEntries(fresh.map(c => [c.id, c]));
  fresh.forEach(c => { c.parent = c.parentRaw && c.parentRaw !== 'null' ? resolve(c.parentRaw) : null; if (c.parent === c.id) c.parent = null; });
  fresh.forEach(c => { const seen = new Set([c.id]); let p = c.parent; while (p && freshById[p]) { if (seen.has(p)) { c.parent = null; break; } seen.add(p); p = freshById[p].parent; } });
  if (scope) fresh.forEach(c => { if (!c.parent || (!freshById[c.parent] && !scope.has(c.parent))) c.parent = scope.root; });
  fresh.forEach(c => { if (!c.parent) c.subject = c.subject || 'General'; });
  const known = id => id && (M.N[id] || freshById[id]);
  const existingKeys = new Set(M.LINKS.map(l => l.s + '|' + l.t + '|' + l.type));
  const links = [], lk = new Set();
  for (const l of arr(out.links)) {
    const s = resolve(str(l.from, 40)), t = resolve(str(l.to, 40)), ty = str(l.type, 20), type = REL[ty] ? ty : 'related';
    if (!known(s) || !known(t) || s === t) continue;
    const key = s + '|' + t + '|' + type; if (existingKeys.has(key) || lk.has(key)) continue; lk.add(key);
    links.push({ id: 'l' + newId(), s, t, type, note: str(l.note, 160), sentence: str(l.sentence, 400), inferred: !!l.inferred });
  }
  // Learning objectives these concepts now answer (ctx.loBack: prompt alias -> objective id; ctx.loText: id -> text).
  const loBack = ctx.loBack || {}, loLinks = [], loSeen = new Set();
  for (const o of arr(out.objectives)) {
    const lo = loBack[str(o && o.lo, 20)], c = resolve(str(o && o.concept, 40));
    if (!lo || !known(c) || loSeen.has(lo + '|' + c)) continue; loSeen.add(lo + '|' + c);
    loLinks.push({ lo, id: c, sections: arr(o.sections).map(x => str(x, 80)).filter(Boolean).slice(0, 6) });
  }
  // Restructuring: moves, renames, retired groups.
  const finalParent = {}; M.ORDER.forEach(id => finalParent[id] = M.N[id].parent); fresh.forEach(c => finalParent[c.id] = c.parent);
  const moves = [], movedSeen = new Set();
  for (const m of arr(out.moves)) {
    const id = back[str(m.id, 40)]; if (!id || !M.N[id] || movedSeen.has(id)) continue;
    if (scope && (!scope.has(id) || id === scope.root)) continue;
    const toRaw = str(m.to, 40); const to = toRaw && toRaw !== 'null' ? resolve(toRaw) : null;
    if (toRaw && toRaw !== 'null' && !to) continue;
    if (scope && (!to || (!freshById[to] && !scope.has(to)))) continue;
    if (to === id || to === M.N[id].parent) continue;
    let p = to, g = 0, cyc = false; while (p && g++ < 100) { if (p === id) { cyc = true; break; } p = finalParent[p]; }
    if (cyc) continue;
    finalParent[id] = to; movedSeen.add(id);
    moves.push({ id, to, from: M.N[id].parent, subject: to ? '' : (str(m.subject, 40) || dom(M, id)) });
  }
  const renames = [];
  for (const r of arr(out.renames)) { const id = back[str(r.id, 40)], label = str(r.label, 120); if (scope && (!scope.has(id) || id === scope.root)) continue; if (id && M.N[id] && label && label !== M.N[id].label) renames.push({ id, label, old: M.N[id].label }); }
  const retire = [], retSeen = new Set();
  for (const r of arr(out.retire)) { const id = back[str(r.id, 40)]; if (!id || !M.N[id] || retSeen.has(id) || movedSeen.has(id)) continue; if (scope && (!scope.has(id) || id === scope.root)) continue; retSeen.add(id); retire.push({ id, reason: str(r.reason, 160) }); }
  const nameOf = id => freshById[id] ? freshById[id].label : M.N[id] ? (renames.find(r => r.id === id) || {}).label || M.N[id].label : '?';
  const pathOf = c => { const parts = []; let p = c.parent, g = 0; while (p && g++ < 20) { parts.unshift(nameOf(p)); p = freshById[p] ? freshById[p].parent : M.N[p] ? M.N[p].parent : null; } return parts.length ? 'Filed under ' + parts.join(' › ') : `New top-level subject: ${c.subject}`; };
  const items = [];
  moves.forEach(m => items.push({ group: 'Reorganize', kind: 'move', data: m, label: `Move ${nameOf(m.id)}`, detail: `${m.from ? nameOf(m.from) : 'Top level'} → ${m.to ? nameOf(m.to) : 'Top level'}` }));
  renames.forEach(r => items.push({ group: 'Reorganize', kind: 'rename', data: r, label: `Rename “${r.old}”`, detail: `New name: ${r.label}` }));
  retire.forEach(r => items.push({ group: 'Reorganize', kind: 'retire', data: r, label: `Remove old group “${M.N[r.id].label}”`, detail: (r.reason ? r.reason + '. ' : '') + 'Anything still inside it moves up a level.' }));
  fresh.forEach(c => items.push({ group: 'New concepts', kind: 'node', data: c, label: c.label, detail: pathOf(c) + (c.implied ? '. Added to organize your notes.' : ''), pill: c.facet ? 'heading' : c.implied ? 'implied' : '' }));
  updList.forEach(u => items.push({ group: 'Added to concepts you already have', kind: 'update', data: u, label: M.N[u.id].label, pill: 'merged',
    detail: `${u.heard && u.heard.toLowerCase() !== M.N[u.id].label.toLowerCase() ? `You said “${u.heard}”. ` : ''}${u.facts.length ? `Adds ${u.facts.length} point${u.facts.length > 1 ? 's' : ''}` : 'Adds what you said'}.` }));
  const plain = t => String(t || '').replace(/\[\[[st]:([^\]]+)\]\]/g, '$1');
  loLinks.forEach(l => items.push({ group: 'Learning objectives', kind: 'lolink', data: l, label: str((ctx.loText || {})[l.lo] || 'Learning objective', 140), detail: `Answered by ${nameOf(l.id)}${l.sections.length ? ` (${l.sections.join(', ')})` : ''}` }));
  links.forEach(l => items.push({ group: 'New connections', kind: 'link', data: l, label: l.sentence ? plain(l.sentence) : `${nameOf(l.s)} → ${REL[l.type].fwd.toLowerCase()} → ${nameOf(l.t)}`, detail: (l.inferred ? 'You didn’t say this today; it follows from your earlier notes. ' : '') + (l.sentence ? '' : l.note) }));
  // Memory palace scenes dictated in this transcript.
  let palace = null;
  const pal = out.palace && typeof out.palace === 'object' ? out.palace : null;
  if (pal && arr(pal.scenes).length) {
    const resolve = r => { r = str(r, 60); return r ? back[r] || keyMap[r] || byLabel[r.toLowerCase()] || null : null; };
    const scenes = arr(pal.scenes).slice(0, 30).map((x, i) => ({ concept: str(x && x.concept, 160), locus: str(x && x.locus, 160), pathology: str(x && x.pathology, 1500), features: str(x && x.features, 2500),
      treatment: str(x && x.treatment, 1000), story: str(x && x.story, 6000), fix: str(x && x.fix, 2000), decode: str(x && x.decode, 3000),
      parent: x && Number.isInteger(x.parent) && x.parent >= 0 && x.parent < i ? x.parent : null, conceptId: resolve(x && (x.concept_ref || x.conceptRef)), idx: i })).filter(x => x.concept || x.story);
    const secs = arr(ctx.palaces), sec = secs.find(p => p.id === str(pal.section, 60));
    const ns = !sec && pal.newSection && typeof pal.newSection === 'object' && str(pal.newSection.name, 80) ? { name: str(pal.newSection.name, 80), code: str(pal.newSection.code, 14), place: str(pal.newSection.place, 120), focus: str(pal.newSection.focus, 400) } : null;
    palace = { topic: str(pal.topic, 120) || (scenes[0] && scenes[0].concept.replace(/:.*$/, '')) || 'Untitled topic', sectionId: sec ? sec.id : '', newSection: ns,
      where: sec ? `${sec.name}${sec.place ? `, housed in ${sec.place}` : ''}` : ns ? `a new section, ${ns.name}${ns.place ? `, housed in ${ns.place}` : ''}` : secs[0] ? secs[0].name : 'a new section' };
    if (!sec && !ns && !secs.length) palace.newSection = { name: 'General', code: 'GEN', place: 'A building you know', focus: '' };
    scenes.forEach(x => items.push({ group: 'Memory palace', kind: 'palace', data: x, label: x.concept || 'Scene',
      detail: [x.parent != null ? 'An area of the scene above' : '', x.locus ? `At the ${x.locus.toLowerCase()}` : '', x.conceptId ? `linked to ${(M.N[x.conceptId] || {}).label || (fresh.find(c => c.id === x.conceptId) || {}).label || 'your notes'}` : ''].filter(Boolean).join(' · ') }));
  }
  return { title: str(out.title, 80) || 'Study session', items, transcript, palace };
}

/* The model from stored docs, normalised exactly as the page's loadModel
   (only the fields the organizer reads). */
function loadModel(concepts, links) {
  const N = {}, ORDER = [];
  arr(concepts).slice().sort((a, b) => (a.order || 0) - (b.order || 0)).forEach(c => {
    if (!c || !c.id) return;
    N[c.id] = { id: c.id, label: str(c.label, 120) || 'Untitled', parent: c.parent || null, domain: c.domain || '', facts: arr(c.facts).map(String),
      kind: KINDS[c.kind] ? c.kind : '', sections: cleanSections(c.sections), aliases: arr(c.aliases).map(a => str(a, 40)).filter(Boolean),
      gaps: cleanPoints(c.gaps).slice(0, 6), facet: !!c.facet, implied: !!c.implied, discipline: str(c.discipline, 40) };
    ORDER.push(c.id);
  });
  for (const id of ORDER) {
    const n = N[id];
    if (n.parent && !N[n.parent]) n.parent = null;
    const seen = new Set([id]); let p = n.parent;
    while (p) { if (seen.has(p)) { n.parent = null; break; } seen.add(p); p = N[p].parent; }
    if (!n.parent && !n.domain) n.domain = 'General';
  }
  const LINKS = arr(links).filter(l => l && N[l.s] && N[l.t] && l.s !== l.t).map(l => ({ id: l.id, s: l.s, t: l.t, type: REL[l.type] ? l.type : 'related' }));
  return { N, ORDER, LINKS };
}

/* Automatic add (no review screen): the doc writes for a parsed proposal,
   in the page's own shapes, with a session doc so "Undo this session" works.
   Only safe changes are applied: new concepts, additions to existing ones,
   connections and gaps. Moves, renames and removed groups are never done
   automatically: they come back in `held` for the student to decide.
   Mistakes the tutor heard become open flags (the student's words stay as
   they said them). raw: the stored concept docs by id.
   Returns { ops: [[collection, id, data|null, 'set'|'update'|'delete']], held, summary }. */
function autoOps(M, proposal, opts) {
  const o = opts || {}, raw = o.raw || {}, sid = o.sid || 's' + newId(), now = o.now || Date.now();
  const items = arr(proposal && proposal.items);
  const fresh = new Map(items.filter(p => p.kind === 'node').map(p => [p.data.id, p.data]));
  const alive = id => !!(M.N[id] || fresh.has(id));
  const ops = [], created = { concepts: [], links: [], flags: [], loLinks: [] }, updated = {};
  let k = 0;
  for (const c of fresh.values()) {
    ops.push(['concepts', c.id, { label: c.label, parent: c.parent || null, domain: c.parent ? '' : c.subject, facts: c.facts, kind: c.kind || '', discipline: c.discipline || '', sections: c.sections || [], aliases: c.aliases || [], gaps: c.gaps || [], grounded: true, facet: !!c.facet, said: c.said ? [{ text: c.said, session: sid }] : [], session: sid, implied: c.implied, order: now + k++ }]);
    created.concepts.push(c.id);
  }
  for (const p of items.filter(p => p.kind === 'update')) {
    const u = p.data, rc = raw[u.id]; if (!rc) continue;
    const have = new Set(arr(rc.facts).map(f => String(f).toLowerCase()));
    const addFacts = [...new Set(u.facts)].filter(f => !have.has(f.toLowerCase()));
    const patch = { facts: [...arr(rc.facts), ...addFacts] };
    if (u.said) patch.said = [...arr(rc.said), { text: u.said, session: sid }];
    if (u.sections.length) patch.sections = mergeSections(rc.sections, u.sections);
    if (u.kind && !rc.kind) patch.kind = u.kind;
    const known = new Set([String(rc.label || '').toLowerCase(), ...arr(rc.aliases).map(a => String(a).toLowerCase())]);
    const newAl = [...u.aliases, ...(u.heard && u.heard.length <= 40 ? [u.heard] : [])].filter(a => !known.has(a.toLowerCase()));
    if (newAl.length) patch.aliases = [...arr(rc.aliases), ...[...new Set(newAl)]].slice(0, 12);
    const covered = new Set(arr(u.gapsCovered).map(g => g.toLowerCase()));
    if (u.gaps.length || covered.size) patch.gaps = [...arr(rc.gaps).filter(g => !covered.has(String(g).toLowerCase())), ...u.gaps.filter(g => !arr(rc.gaps).includes(g))].slice(0, 6);
    ops.push(['concepts', u.id, patch, 'update']);
    updated[u.id] = { facts: addFacts, ...(patch.sections ? { prevSections: arr(rc.sections) } : {}), ...(patch.gaps ? { prevGaps: arr(rc.gaps) } : {}), ...(patch.aliases ? { prevAliases: arr(rc.aliases) } : {}) };
  }
  for (const p of items.filter(p => p.kind === 'link')) {
    const l = p.data; if (!alive(l.s) || !alive(l.t)) continue;
    ops.push(['links', l.id, { s: l.s, t: l.t, type: l.type, note: l.note, sentence: l.sentence, inferred: l.inferred, session: sid }]);
    created.links.push(l.id);
  }
  ops.push(...loLinkOps(items.filter(p => p.kind === 'lolink').map(p => p.data).filter(l => alive(l.id)), o.lomaps || {}, sid, created));
  // What the tutor (Atticus) heard wrong: open flags on the concept it's about.
  const touched = [...created.concepts, ...Object.keys(updated)];
  const findNode = topic => {
    const t = str(topic, 160).toLowerCase(); if (!t) return touched[0] || null;
    const label = id => (fresh.get(id) || M.N[id] || {}).label || '';
    return touched.find(id => label(id).toLowerCase() === t) || touched.find(id => { const l = label(id).toLowerCase(); return l && (t.includes(l) || l.includes(t)); }) || touched[0] || null;
  };
  for (const e of arr(o.errors)) {
    const node = findNode(e.topic); if (!node || !alive(node)) continue;
    const id = 'f' + newId();
    ops.push(['flags', id, { node, title: str(e.title, 80) || 'Possible mistake', wrong: str(e.wrong, 600), fixed: str(e.fixed, 600), why: str(e.why, 1200), point: '', pointFixed: '', sources: arr(e.sources).slice(0, 2), status: 'open', reason: '', session: sid }]);
    created.flags.push(id);
  }
  // Gaps Atticus heard (with where to read them) and their own one-line bottom
  // line go straight onto the card: not through Claude, so nothing is reworded away.
  const patchOf = id => { const op = ops.find(o => o[0] === 'concepts' && o[1] === id && o[3] === 'update'); if (op) return op[2]; const p = {}; ops.push(['concepts', id, p, 'update']); return p; };
  const current = id => { const op = ops.find(o => o[0] === 'concepts' && o[1] === id && o[3] !== 'update'); return op ? op[2] : (raw[id] || {}); };
  for (const g of arr(o.gaps)) {
    const text = str(g && g.text, 200), node = findNode(g && g.topic); if (!text || !node || !alive(node)) continue;
    const isNew = fresh.has(node), base = isNew ? current(node) : raw[node] || {};
    const have = isNew ? arr(base.gaps) : arr(patchOf(node).gaps || base.gaps);
    if (have.some(x => String(x).toLowerCase() === text.toLowerCase())) continue;
    const next = [...have, text].slice(-6);
    if (isNew) base.gaps = next; else { if (!updated[node]) updated[node] = { facts: [] }; if (!('prevGaps' in updated[node])) updated[node].prevGaps = arr(base.gaps); patchOf(node).gaps = next; }
  }
  for (const b of arr(o.bottomLines)) {
    const text = str(b && b.text, 300), node = findNode(b && b.topic); if (!text || !node || !alive(node)) continue;
    if (fresh.has(node)) current(node).bottomLine = text;
    else { if (!updated[node]) updated[node] = { facts: [] }; if (!('prevBottomLine' in updated[node])) updated[node].prevBottomLine = str((raw[node] || {}).bottomLine, 300); patchOf(node).bottomLine = text; }
  }
  const held = items.filter(p => p.kind === 'move' || p.kind === 'rename' || p.kind === 'retire' || p.kind === 'palace').map(p => ({ kind: p.kind, label: p.label, detail: p.detail || '' }));
  ops.unshift(['sessions', sid, { title: (proposal && proposal.title) || 'Study session', date: new Date(now).toISOString(), transcript: String((proposal && proposal.transcript) || '').slice(0, 60000), source: 'atticus', created, updated, moved: {}, renamed: {}, retired: { concepts: [], links: [], flags: [] }, ...(held.length ? { held } : {}) }]);
  return { ops, held, sid, summary: { newConcepts: created.concepts.length, updated: Object.keys(updated).length, links: created.links.length, flags: created.flags.length, objectives: created.loLinks.length,
    names: [...created.concepts.map(id => fresh.get(id).label), ...Object.keys(updated).map(id => M.N[id].label)].slice(0, 8) } };
}

/* Writes for links between objectives and cards: mesh/lomap/<objective id> keeps
   { cards: [{ id, sections, by: 'auto' | 'you', session }], removed: [card ids], ... }.
   A card the student took off an objective (removed) is never added back automatically.
   created.loLinks records each one so the session can be undone. */
function loLinkOps(links, lomaps, sid, created) {
  const docs = {};
  for (const l of arr(links)) {
    const doc = docs[l.lo] || (docs[l.lo] = { ...(lomaps[l.lo] || {}), cards: arr((lomaps[l.lo] || {}).cards).slice() });
    if (arr(doc.removed).includes(l.id)) continue;
    const have = doc.cards.find(c => c.id === l.id);
    if (have) { have.sections = [...new Set([...arr(have.sections), ...arr(l.sections)])].slice(0, 8); continue; }
    doc.cards.push({ id: l.id, sections: arr(l.sections), by: 'auto', session: sid });
    if (created) created.loLinks.push({ lo: l.lo, id: l.id });
  }
  return Object.entries(docs).map(([lo, doc]) => ['lomap', lo, doc]);
}

/* One call for Atticus: everything needed to ask Claude for this transcript. */
function prepare(concepts, links, transcript, gaps, objectives) {
  gaps = []; // Atticus's gaps go straight onto the card (autoOps opts.gaps), with their citations
  const M = loadModel(concepts, links);
  const mp = meshForPrompt(M, transcript, { gaps: true });
  const ob = objectivesForPrompt(relevantObjectives(objectives, transcript));
  return { prompt: buildPrompt(transcript, mp.text, mp.partial, arr(gaps).map(g => str(g, 160)).filter(Boolean).slice(0, 8), '', '', { subjects: subjectsFor(M), objText: ob.text }),
    back: mp.back, loBack: ob.back };
}

/* And the writes for Claude's reply. */
function apply(concepts, links, transcript, back, reply, opts) {
  const M = loadModel(concepts, links);
  const raw = {}; arr(concepts).forEach(c => { if (c && c.id) raw[c.id] = c; });
  const o = opts || {};
  const loText = Object.fromEntries(arr(o.objectives).map(x => [x.id, x.text]));
  const proposal = parseProposal(M, reply, back || {}, transcript, null, { loBack: o.loBack || {}, loText });
  return autoOps(M, proposal, { ...o, raw });
}

/* Undo a session (the page's "Undo this session", for sessions without
   palace scenes or tidy/cleanup backups, which automatic adds never have).
   concepts/links/flags: the stored docs, each with its id. */
function undoOps(session, sid, concepts, links, flags, lomaps) {
  const s = session || {}, ops = [];
  const raw = { concepts: arr(concepts), links: arr(links), flags: arr(flags) };
  const rawConcept = id => raw.concepts.find(c => c.id === id);
  const M = loadModel(raw.concepts, raw.links);
  const created = s.created || {}, updated = s.updated || {}, moved = s.moved || {}, renamed = s.renamed || {}, retired = s.retired || {};
  arr(retired.concepts).forEach(c => { const { id, ...doc } = c; ops.push(['concepts', id, doc]); });
  arr(retired.links).forEach(l => { const { id, ...doc } = l; ops.push(['links', id, doc]); });
  arr(retired.flags).forEach(f => { const { id, ...doc } = f; ops.push(['flags', id, doc]); });
  const restored = new Set(arr(retired.concepts).map(c => c.id));
  const exists = id => !!rawConcept(id) || restored.has(id);
  for (const [id, m] of Object.entries(moved)) if (exists(id) && !arr(created.concepts).includes(id)) ops.push(['concepts', id, { parent: m.parent && (exists(m.parent)) ? m.parent : null, domain: m.domain || (m.parent ? '' : 'General') }, 'update']);
  for (const [id, label] of Object.entries(renamed)) if (rawConcept(id)) ops.push(['concepts', id, { label }, 'update']);
  const gone = new Set(arr(created.concepts)), goneLinks = new Set(arr(created.links)), goneFlags = new Set(arr(created.flags));
  goneFlags.forEach(id => ops.push(['flags', id, null, 'delete']));
  goneLinks.forEach(id => ops.push(['links', id, null, 'delete']));
  raw.concepts.filter(c => gone.has(c.parent) && !gone.has(c.id) && !moved[c.id]).forEach(c => {
    let p = c.parent; while (p && gone.has(p)) p = (rawConcept(p) || {}).parent || null;
    ops.push(['concepts', c.id, p ? { parent: p } : { parent: null, domain: M.N[c.id] ? dom(M, c.id) : 'General' }, 'update']);
  });
  raw.links.filter(l => (gone.has(l.s) || gone.has(l.t)) && !goneLinks.has(l.id)).forEach(l => ops.push(['links', l.id, null, 'delete']));
  raw.flags.filter(f => gone.has(f.node) && !goneFlags.has(f.id)).forEach(f => ops.push(['flags', f.id, null, 'delete']));
  gone.forEach(id => ops.push(['concepts', id, null, 'delete']));
  for (const [id, u] of Object.entries(updated)) {
    const rc = rawConcept(id); if (!rc || gone.has(id)) continue;
    const drop = new Set(arr(u.facts));
    ops.push(['concepts', id, { facts: arr(rc.facts).filter(f => !drop.has(f)), said: arr(rc.said).filter(q => q.session !== sid), ...('prevSections' in u ? { sections: arr(u.prevSections) } : {}), ...('prevGaps' in u ? { gaps: arr(u.prevGaps) } : {}), ...('prevAliases' in u ? { aliases: arr(u.prevAliases) } : {}), ...('prevBottomLine' in u ? { bottomLine: u.prevBottomLine } : {}) }, 'update']);
  }
  // Objective links this session made automatically (ones the student confirmed stay).
  const byLo = {};
  arr(created.loLinks).forEach(l => (byLo[l.lo] ||= new Set()).add(l.id));
  for (const [lo, ids] of Object.entries(byLo)) {
    const doc = (lomaps || {})[lo]; if (!doc) continue;
    ops.push(['lomap', lo, { ...doc, cards: arr(doc.cards).filter(c => !(ids.has(c.id) && c.by !== 'you' && c.session === sid)) }]);
  }
  ops.push(['sessions', sid, null, 'delete']);
  return ops;
}

/* ---------- Long transcripts: cut where the topic turns ----------
   One pass of Claude does a part well up to about 20,000 characters; past that, cards get squeezed (fixed caps per
   card) and the call can time out. A long transcript is cut into parts of about `target` characters, each cut at the
   sentence where the words before and after share least (where the topic turns), helped by a paragraph break or a
   "next / moving on / now let's" turn. Every part is at least `min` long, at most `max`; nothing is dropped or reordered. */
const TURN = /^(ok(ay)?|so|right|alright|next|moving on|now|then|let'?s|the next|another|on to|onto)\b/i;
function splitTranscript(text, { target = 15000, min = 8000, max = 20000, window = 1500 } = {}) {
  const t = String(text || '').trim();
  if (t.length <= max) return t ? [t] : [];
  // Sentences, each with whether a paragraph starts after it. A run-on with no full stops is cut at words.
  const sents = [];
  for (const para of t.split(/\n\s*\n+/)) {
    const ss = para.split(/(?<=[.!?])\s+|\n+/).map(x => x.trim()).filter(Boolean);
    for (const x of ss) {
      if (x.length <= 800) { sents.push({ s: x, para: false }); continue; }
      const w = x.split(/\s+/); let cur = [];
      for (const word of w) { cur.push(word); if (cur.join(' ').length >= 500) { sents.push({ s: cur.join(' '), para: false }); cur = []; } }
      if (cur.length) sents.push({ s: cur.join(' '), para: false });
    }
    if (sents.length) sents[sents.length - 1].para = true;
  }
  const words = sents.map(x => loWords(x.s)), len = sents.map(x => x.s.length + 1);
  const side = (from, step) => { const w = new Set(); let n = 0; for (let i = from; i >= 0 && i < sents.length && n < window; i += step) { n += len[i]; words[i].forEach(x => w.add(x)); } return w; };
  // How alike the text either side of the cut after sentence i is (0 = nothing shared): lower is a better cut.
  const score = i => {
    const a = side(i, -1), b = side(i + 1, 1); let both = 0; a.forEach(x => { if (b.has(x)) both++; });
    const sim = a.size && b.size ? both / Math.sqrt(a.size * b.size) : 0;
    return sim - (sents[i].para ? 0.08 : 0) - (TURN.test(sents[i + 1].s) ? 0.06 : 0);
  };
  const parts = []; let from = 0;
  const left = i => len.slice(i).reduce((x, y) => x + y, 0);
  while (left(from) > max) {
    const rest = left(from); let size = 0, best = -1, bestScore = Infinity;
    for (let i = from; i < sents.length - 1; i++) {
      size += len[i];
      if (size > max) break;
      if (size < min || rest - size < min) continue;
      const sc = score(i) + Math.abs(size - target) / max * 0.15;
      if (sc < bestScore) { bestScore = sc; best = i; }
    }
    if (best < 0) { size = 0; best = from; while (best < sents.length - 2 && size + len[best] < target) size += len[best++]; }
    parts.push(sents.slice(from, best + 1)); from = best + 1;
  }
  parts.push(sents.slice(from));
  // Back to text: paragraph breaks kept, sentences joined by a space.
  return parts.map(p => p.map((x, j) => x.s + (j < p.length - 1 ? (x.para ? '\n\n' : ' ') : '')).join('').trim()).filter(Boolean);
}

/* ---------- Fact-check: what the student said, before it's saved ----------
   The page and Atticus ask the same question; the answer becomes open flags (their own words stay as they said them). */
function buildCheckPrompt(entries) {
  return `A medical student dictated these statements while studying, and study points were written from them. Check them for clear factual errors.

${entries.map(e => `${e.ref} | ${e.label}\nSAID: "${e.said}"\nPOINTS: ${e.points.map((p, i) => `(${i + 1}) ${p}`).join(' ')}`).join('\n\n')}

Rules:
- Flag only clear factual errors, not omissions, simplifications or style.
- "wrong": the incorrect phrase copied exactly, character for character, from SAID.
- "fixed": the corrected version of that phrase. "why": a short explanation, like a tutor.
- "point": the exact POINT text that carries the same error, copied exactly, or "" if none. "pointFixed": that point corrected.
- "sources": 1 or 2 references to look it up, each {"label": "StatPearls: Macrolides", "query": "macrolides statpearls"}. Give a search query, never a URL.
Reply with only this JSON (an empty list if nothing is wrong): {"flags": [{"ref": "r1", "title": "3 to 5 words", "wrong": "", "fixed": "", "why": "", "point": "", "pointFixed": "", "sources": [{"label": "", "query": ""}]}]}`;
}
/* For Atticus: the fact-check question for an organize reply, or null when nothing was said. refs say which card each is. */
function checkPrompt(concepts, links, transcript, back, reply) {
  const M = loadModel(concepts, links);
  const prop = parseProposal(M, reply, back || {}, transcript, null, {});
  const entries = [], refs = {};
  arr(prop && prop.items).forEach(p => {
    if (p.kind !== 'node' && p.kind !== 'update') return;
    const d = p.data; if (!d.said) return;
    const points = [...arr(d.facts), ...arr(d.sections).flatMap(sc => [...arr(sc.points), ...arr(sc.sub).flatMap(x => arr(x.points))])].map(stripPhotos).slice(0, 25);
    const ref = 'r' + (entries.length + 1), label = p.kind === 'node' ? d.label : (M.N[d.id] || {}).label || '';
    refs[ref] = { label, said: d.said };
    entries.push({ ref, label, said: d.said.slice(0, 1500), points });
  });
  return entries.length ? { prompt: buildCheckPrompt(entries), refs } : null;
}
/* The fact-check's answer as errors for apply (opts.errors): each on the card it's about, as an open flag. */
function checkErrors(refs, out) {
  return arr(out && out.flags).map(f => {
    const r = (refs || {})[str(f && f.ref, 10)]; if (!r) return null;
    const why = str(f.why, 1200); if (!why) return null;
    let wrong = str(f.wrong, 600); if (wrong && !String(r.said).includes(wrong)) wrong = '';
    return { topic: r.label, title: str(f.title, 80) || 'Possible mistake', wrong, fixed: str(f.fixed, 600), why,
      sources: arr(f.sources).map(x => ({ label: str(x && x.label, 120), query: str(x && x.query, 160) })).filter(x => x.label || x.query).slice(0, 2) };
  }).filter(Boolean);
}

/* ---------- Nothing said is lost: lines that didn't land on a card ----------
   A sentence counts as placed when at least half its content words are on the cards this part touched (with their
   parents and children). The rest go back through as one more small part ("leftovers"). Free: no Claude call. */
const FILLER = new Set('the and but for with from that this these those there their they them then than into onto about also just like really basically actually okay yeah you your our its was were are been being have has had not can could would should will shall may might must does did done get got going gonna kind sort thing things way lot right well now know mean think say said see one two very more most much many some any all each other such only own same too here what when where which who why how let lets'.split(' '));
const sayWords = t => new Set(String(t || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !FILLER.has(w)).map(stem));
function cardText(c) {
  const out = [c.label, ...arr(c.aliases), ...arr(c.facts)];
  for (const sc of arr(c.sections)) { out.push(sc && sc.title, ...arr(sc && sc.points)); for (const ss of arr(sc && sc.sub)) out.push(ss && ss.title, ...arr(ss && ss.points)); }
  for (const q of arr(c.said)) out.push(q && typeof q === 'object' ? q.text : q);
  return out.filter(Boolean).join(' ');
}
const transcriptSentences = t => String(t || '').replace(/^\[[^\]]*\]\s*/, '').split(/(?<=[.!?])\s+|\n+/).map(x => x.replace(/^[-*•·\s]+/, '').trim()).filter(Boolean);
function leftovers(transcript, concepts, ids) {
  const byId = {}; arr(concepts).forEach(c => { if (c && c.id) byId[c.id] = c; });
  const want = new Set(arr(ids).filter(id => byId[id]));
  arr(concepts).forEach(c => { if (c && want.has(c.parent)) want.add(c.id); });
  [...want].forEach(id => { const p = byId[id] && byId[id].parent; if (p && byId[p]) want.add(p); });
  const have = new Set(); want.forEach(id => sayWords(cardText(byId[id])).forEach(w => have.add(w)));
  return transcriptSentences(transcript).filter(x => { const w = [...sayWords(x)]; return w.length >= 4 && w.filter(y => have.has(y)).length / w.length < 0.5; });
}
const leftoverTranscript = lines => `[Lines from this study session that are not on any card yet. Place every medical statement on the card it belongs to (an existing card as an update, or a new card), keeping every detail; leave out only chat with no medical content.]\n\n${arr(lines).map(l => '- ' + l).join('\n')}`;

root.MeshOrganizer = { REL, KINDS, BASE, TRAPS, TITLE_ALIASES, KIND_TEXT, SUBJECTS, DISCIPLINES, KIND_DISCIPLINE, disciplineOf, subjectsFor, arr, str, cleanPoints, cleanSections, mergeSections, isSlide, stripPhotos, SLIDE,
  aliases, meshForPrompt, buildPrompt, splitTranscript, buildCheckPrompt, checkPrompt, checkErrors, leftovers, leftoverTranscript, objectivesForPrompt, relevantObjectives, loLinkOps, parseProposal, loadModel, autoOps, undoOps, prepare, apply, setIdMaker: f => { newId = f; } };
})(typeof window !== 'undefined' ? window : globalThis);
