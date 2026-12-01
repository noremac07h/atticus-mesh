// Checks organizer.js against the page's own functions as they were before
// the move (commit 2f71ed3, or a ref given as REF), on the same notes and the same
// Claude reply: the prompt and the parsed proposal must be identical.
// Run: node tests/organizer-parity.mjs   (MESH_EXPORT=<dir with mesh/concepts|links> adds real notes)
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, '..');
const ref = process.env.REF || '2f71ed3';
const oldHtml = execSync(`git show ${ref}:index.html`, { cwd: repo, encoding: 'utf8' });
const lines = oldHtml.split('\n');
function block(name) {
  const re = new RegExp(`^(async )?(function ${name}\\(|const ${name} =|let ${name} =|let ${name},)`);
  const i = lines.findIndex(l => re.test(l));
  if (i < 0) throw new Error('not found ' + name);
  let j = i + 1;
  while (j < lines.length && !/^(function |async function |const |let |\/\/ |\/\*)/.test(lines[j])) j++;
  return lines.slice(i, j).join('\n');
}
const names = ['arr', 'str', 'REL', 'KINDS', 'KIND_TEXT', 'cleanPoints', 'cleanSections', 'mergeSections', 'SUBJECTS', 'SLIDE', 'isSlide', 'PHOTO_RE', 'stripPhotos',
  'buildAliases', 'slideLines', 'meshForPrompt', 'buildPrompt', 'palaceAsked', 'palacePromptPart', 'palaceJsonPart', 'parseProposal'];
let seq = 0;
const oldSrc = `
let N = {}, ORDER = [], LINKS = [], VORDER = [];
const ALLIDS = () => VORDER.length ? ORDER.concat(VORDER) : ORDER;
const kids = id => ALLIDS().filter(c => N[c].parent === id);
const dom = id => { let x = id, g = 0; while (N[x] && N[x].parent && g++ < 64) x = N[x].parent; return (N[x] && N[x].domain) || 'General'; };
const depth = id => { let d = 0, p = N[id].parent; while (p && d < 64) { d++; p = N[p].parent; } return d; };
const ancestors = id => { const a = []; let p = N[id].parent; while (p && a.length < 64) { a.unshift(p); p = N[p].parent; } return a; };
const subtree = id => { const s = new Set([id]); (function walk(x) { kids(x).forEach(k => { s.add(k); walk(k); }); })(id); return s; };
let aliasRe = null, aliasMap = {}, aliasKey = '';
let slideRun = null;
${names.map(block).join('\n')}
// The card types changed on purpose since 2f71ed3: the old page gets today's, so the comparison is about the logic.
KINDS = MODERN.KINDS; KIND_TEXT = MODERN.KIND_TEXT;
globalThis.OLD = { set(m) { N = m.N; ORDER = m.ORDER; LINKS = m.LINKS; aliasKey = ''; }, meshForPrompt, buildPrompt, parseProposal, palacePromptPart, palaceJsonPart };
`;
const newCtx = { console };
vm.createContext(newCtx);
vm.runInContext(fs.readFileSync(path.join(repo, 'organizer.js'), 'utf8'), newCtx);
const NEW = newCtx.MeshOrganizer;
const ctx = { uid: () => 'id' + (++seq), window: {}, console, MODERN: NEW };
vm.createContext(ctx);
vm.runInContext(oldSrc.replace(/^const (KINDS|KIND_TEXT) =/gm, 'let $1 ='), ctx);

function notes() {
  const dir = process.env.MESH_EXPORT;
  if (dir) {
    const read = d => fs.readdirSync(path.join(dir, d)).filter(f => f.endsWith('.json')).map(f => ({ id: f.replace(/\.json$/, ''), ...JSON.parse(fs.readFileSync(path.join(dir, d, f), 'utf8')) }));
    return { concepts: read('concepts'), links: read('links') };
  }
  return {
    concepts: [
      { id: 'c1', label: 'Multiple myeloma', domain: 'Hematology & Oncology', kind: 'disease', aliases: ['myeloma'], facts: ['Plasma cell cancer'], gaps: ['Diagnostic criteria'],
        sections: [{ title: 'Definition', points: ['Cancer of plasma cells', '[slides] Clonal proliferation in the marrow'], sub: [] }], order: 1 },
      { id: 'c2', label: 'Plasma cells', parent: 'c4', kind: 'cell', facts: ['Make antibodies'], sections: [], order: 2 },
      { id: 'c3', label: 'Bortezomib', domain: 'Pharmacology', kind: 'drug', aliases: ['velcade'], sections: [{ title: 'Uses', points: ['Myeloma'], sub: [] }], order: 3 },
      { id: 'c4', label: 'B cells', domain: 'Immunology', facts: [], order: 4 },
      { id: 'c5', label: 'Organized by function', parent: 'c4', facet: true, order: 5 },
    ],
    links: [{ id: 'l1', s: 'c3', t: 'c1', type: 'treats' }],
  };
}
const { concepts, links } = notes();
// The page's model, built the page's way (same normalisation the module uses).
const model = () => NEW.loadModel(concepts, links);
const transcript = 'So multiple myeloma is a cancer of plasma cells, and velcade, bortezomib, treats it by blocking the proteasome. It causes bone lesions and hypercalcaemia. Also B cells become plasma cells.';

// 1. Prompt text
ctx.OLD.set(model());
const oldMesh = ctx.OLD.meshForPrompt(transcript, { gaps: true });
const newMesh = NEW.meshForPrompt(model(), transcript, { gaps: true });
assert.deepEqual(JSON.parse(JSON.stringify(newMesh)), JSON.parse(JSON.stringify(oldMesh)), 'meshForPrompt');
const full = NEW.meshForPrompt(model(), null, {}); ctx.OLD.set(model());
assert.equal(full.text, ctx.OLD.meshForPrompt(null, {}).text, 'meshForPrompt (whole web)');
const gaps = ['Which cells produce each cytokine'];
assert.equal(NEW.buildPrompt(transcript, newMesh.text, newMesh.partial, gaps, ctx.OLD.palacePromptPart(transcript), ctx.OLD.palaceJsonPart(transcript)),
  ctx.OLD.buildPrompt(transcript, oldMesh.text, oldMesh.partial, gaps), 'buildPrompt');
const palT = transcript + ' For the mind palace, at the kitchen counter there is a giant purple plasma cell.';
assert.equal(NEW.buildPrompt(palT, newMesh.text, newMesh.partial, [], ctx.OLD.palacePromptPart(palT), ctx.OLD.palaceJsonPart(palT)),
  ctx.OLD.buildPrompt(palT, oldMesh.text, oldMesh.partial, []), 'buildPrompt with palace');

// 2. Parsing a reply (ids made the same on both sides)
const back = newMesh.back, inv = Object.fromEntries(Object.entries(back).map(([k, v]) => [v, k]));
const first = Object.keys(back)[0];
const reply = {
  title: 'Myeloma and bortezomib',
  newConcepts: [
    { key: 'n1', label: 'Hypercalcaemia', parent: inv.c1 || first, kind: 'disease', facts: ['Seen in myeloma'], sections: [{ title: 'Etiology & risk factors', points: ['Bone lesions release calcium'] }], gaps: ['Management'], said: 'It causes hypercalcaemia' },
    { key: 'n2', label: 'Proteasome inhibitors', parent: null, subject: 'Pharmacology', implied: true },
    { key: 'n3', label: 'multiple myeloma', parent: null },
  ],
  updates: [{ id: inv.c3 || first, heard: 'velcade', aliases: ['velcade'], facts: ['Blocks the proteasome'], sections: [{ title: 'Mechanism of action', points: ['Blocks the proteasome'] }], said: 'bortezomib treats it by blocking the proteasome', gapsCovered: [] }],
  moves: [{ id: inv.c3 || first, to: 'n2' }],
  renames: [{ id: inv.c4 || first, label: 'B lymphocytes' }],
  retire: [],
  links: [{ from: inv.c3 || first, to: inv.c1 || first, type: 'treats', sentence: '[[s:Bortezomib]] treats [[t:myeloma]]' }, { from: 'n1', to: inv.c1 || first, type: 'complication', sentence: 'x' }, { from: 'zz', to: 'n1', type: 'treats' }],
};
seq = 0; ctx.OLD.set(model());
const oldP = ctx.OLD.parseProposal(JSON.parse(JSON.stringify(reply)), back, transcript);
seq = 0; NEW.setIdMaker(() => 'id' + (++seq));
const newP = NEW.parseProposal(model(), JSON.parse(JSON.stringify(reply)), back, transcript, null, { palaces: [] });
assert.deepEqual(JSON.parse(JSON.stringify(newP)), JSON.parse(JSON.stringify(oldP)), 'parseProposal');

// 3. Automatic add: safe changes only, structure held back, undo record.
seq = 0;
const raw = Object.fromEntries(concepts.map(c => [c.id, c]));
const auto = NEW.autoOps(model(), newP, { raw, sid: 'sTEST', now: 1000, errors: [{ topic: 'Bortezomib', title: 'Not a kinase inhibitor', wrong: 'kinase', fixed: 'proteasome inhibitor', why: 'It inhibits the 26S proteasome.' }] });
const kinds = auto.ops.map(o => o[0]);
assert.equal(kinds[0], 'sessions');
assert.ok(!auto.ops.some(o => o[3] === 'delete'), 'never deletes');
assert.ok(NEW.KIND_TEXT.includes('structure: Location & relations') && NEW.buildPrompt('x', '', false).includes('tissue: Where found'), 'anatomy, histology, embryology types in the prompt');
assert.ok(!auto.ops.some(o => o[0] === 'concepts' && o[3] === 'update' && 'parent' in o[2]), 'never moves');
assert.ok(!auto.ops.some(o => o[0] === 'concepts' && o[3] === 'update' && 'label' in o[2]), 'never renames');
assert.ok(auto.held.some(h => h.kind === 'move') && auto.held.some(h => h.kind === 'rename'), 'structure held back');
const flag = auto.ops.find(o => o[0] === 'flags');
assert.ok(flag && flag[2].status === 'open', 'tutor errors become open flags');
const session = auto.ops[0][2];
assert.deepEqual(session.created.concepts.length, auto.summary.newConcepts);
// 4. Undo puts it all back: created docs deleted, updated concepts restored.
const after = { concepts: concepts.map(c => ({ ...c })), links: links.slice(), flags: [] };
for (const [coll, id, data, how] of auto.ops) {
  if (coll === 'concepts') { const i = after.concepts.findIndex(c => c.id === id); if (how === 'update') after.concepts[i] = { ...after.concepts[i], ...data }; else after.concepts.push({ id, ...data }); }
  if (coll === 'links') after.links.push({ id, ...data });
  if (coll === 'flags') after.flags.push({ id, ...data });
}
const undo = NEW.undoOps(session, 'sTEST', after.concepts, after.links, after.flags);
const deleted = new Set(undo.filter(o => o[3] === 'delete').map(o => o[0] + '/' + o[1]));
for (const id of session.created.concepts) assert.ok(deleted.has('concepts/' + id), 'undo deletes new concept');
for (const id of session.created.links) assert.ok(deleted.has('links/' + id), 'undo deletes new link');
for (const id of Object.keys(session.updated)) {
  const op = undo.find(o => o[0] === 'concepts' && o[1] === id && o[3] === 'update'); assert.ok(op, 'undo restores ' + id);
  const orig = concepts.find(c => c.id === id);
  assert.equal(JSON.stringify(op[2].facts), JSON.stringify(orig.facts || []), 'facts restored');
}
// 5. Atticus's gaps (with where to read) and their bottom line go onto the card as given, and undo takes them back.
seq = 0;
const extra = NEW.autoOps(model(), newP, { raw, sid: 'sX', now: 1000,
  gaps: [{ topic: 'Bortezomib', text: 'Which proteasome subunit it blocks (read: Rang p.712)' }, { topic: 'Hypercalcaemia', text: 'How it presents (read: Kumar p.640)' }],
  bottomLines: [{ topic: 'Bortezomib', text: 'Bortezomib blocks the proteasome, so myeloma cells die from their own misfolded antibody.' }] });
const bz = (inv.c3 ? 'c3' : null);
if (bz) {
  const op = extra.ops.find(o => o[0] === 'concepts' && o[1] === 'c3' && o[3] === 'update');
  assert.ok(op && JSON.stringify(op[2].gaps).includes('read: Rang p.712'), 'gap with its citation, verbatim');
  assert.ok(op[2].bottomLine && op[2].bottomLine.startsWith('Bortezomib blocks'), 'bottom line on the card');
  const sess = extra.ops[0][2];
  assert.ok('prevBottomLine' in sess.updated.c3 && 'prevGaps' in sess.updated.c3, 'undo can restore them');
  const undo2 = NEW.undoOps(sess, 'sX', concepts.map(c => c.id === 'c3' ? { ...c, ...op[2] } : c), links, []);
  const back = undo2.find(o => o[1] === 'c3' && o[3] === 'update');
  assert.equal(back[2].bottomLine, '', 'undo clears the bottom line');
}
const fresh = extra.ops.find(o => o[0] === 'concepts' && o[3] !== 'update' && o[2].label === 'Hypercalcaemia');
assert.ok(fresh && JSON.stringify(fresh[2].gaps).includes('read: Kumar p.640'), 'gap on a new card too');
console.log('organizer parity OK:', concepts.length, 'concepts;', auto.summary);
