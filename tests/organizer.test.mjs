// Unit tests for organizer.js (shared by the page and Atticus). Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(here, '..', 'organizer.js'), 'utf8'), ctx);
const O = ctx.MeshOrganizer;
let n = 0; O.setIdMaker(() => 'x' + (++n));
const plain = v => JSON.parse(JSON.stringify(v));

const concepts = [
  { id: 'imm', label: 'Immune system', parent: null, domain: 'Immunology', order: 1, kind: 'group', sections: [] },
  { id: 'tol', label: 'Central tolerance', parent: 'imm', order: 2, kind: 'process', sections: [{ title: 'Steps', points: ['Positive selection in the cortex'], sub: [] }] },
];
const objectives = [
  { id: 'w7-a', week: 7, caseName: 'Joanna Hayes', text: 'Describe the mechanisms of central tolerance in the thymus' },
  { id: 'w7-b', week: 7, caseName: 'Joanna Hayes', text: 'Outline the causes of acute kidney injury' },
];

test('every kind ends with the exam-traps section and anatomy has subtypes', () => {
  for (const [k, v] of Object.entries(O.KINDS)) assert.equal(v[v.length - 1], O.TRAPS, k);
  for (const k of ['bone', 'muscle', 'nerve', 'vessel', 'joint', 'region', 'presentation', 'finding', 'pathprocess', 'concept', 'pathway', 'professional', 'measure', 'skill']) assert.ok(O.KINDS[k], k);
});

test('relevantObjectives keeps objectives that share distinctive words', () => {
  const got = O.relevantObjectives(objectives, 'Today: central tolerance, negative selection in the thymus medulla via AIRE');
  assert.deepEqual(plain(got.map(o => o.id)), ['w7-a']);
});

test('one short telling word is enough, and each topic of a long transcript keeps its objectives', () => {
  const los = [
    { id: 'skin', text: 'Outline the basic structure of the skin. (PBL 1)' },
    { id: 'hist', text: 'Describe the histology of skin;' },
    { id: 'fold', text: 'Folding' },
    { id: 'kid', text: 'Outline the causes of acute kidney injury' },
    ...Array.from({ length: 60 }, (_, i) => ({ id: 'z' + i, text: 'Describe subject' + i + ' pharmacology' })),
  ];
  const ids = t => plain(O.relevantObjectives(los, t).map(o => o.id));
  assert.deepEqual(ids('the skin has an epidermis and a dermis').sort(), ['hist', 'skin']);
  const pad = ' um so anyway'.repeat(300);
  const mixed = ids('the skin is a barrier' + pad + ' then the embryo folds in week four');
  for (const id of ['skin', 'hist', 'fold']) assert.ok(mixed.includes(id), id);
  assert.ok(!mixed.includes('kid'));
});

test('prepare adds the objectives block only when some are relevant', () => {
  const a = O.prepare(concepts, [], 'central tolerance happens in the thymus with selection mechanisms', [], objectives);
  assert.match(a.prompt, /LEARNING OBJECTIVES/);
  assert.match(a.prompt, /o1 \| wk7 Joanna Hayes \| Describe the mechanisms of central tolerance/);
  assert.equal(a.loBack.o1, 'w7-a');
  const b = O.prepare(concepts, [], 'beta blockers in heart failure', [], objectives);
  assert.doesNotMatch(b.prompt, /LEARNING OBJECTIVES/);
  assert.match(b.prompt, /prefer one the web already uses\): Immunology, Haematology/);
});

test('apply links objectives, writes discipline and records the links for undo', () => {
  const prep = O.prepare(concepts, [], 'central tolerance happens in the thymus with selection mechanisms', [], objectives);
  const tolAlias = Object.entries(prep.back).find(([, v]) => v === 'tol')[0];
  const reply = {
    title: 'Tolerance', newConcepts: [{ key: 'n1', label: 'AIRE', parent: tolAlias, kind: 'molecule', discipline: 'Immunology', facts: ['Drives tissue antigen expression'], sections: [{ title: 'Functions', points: ['Shows tissue antigens in the thymus'] }] }],
    updates: [{ id: tolAlias, facts: ['Negative selection in the medulla'], sections: [{ title: 'Steps', points: ['Negative selection in the medulla'] }] }],
    objectives: [{ lo: 'o1', concept: tolAlias, sections: ['Steps'] }, { lo: 'o1', concept: 'n1', sections: ['Functions'] }, { lo: 'o9', concept: tolAlias }],
  };
  const lomaps = { 'w7-a': { cards: [{ id: 'old', by: 'you' }], removed: [] } };
  const r = plain(O.apply(concepts, [], 'transcript', prep.back, reply, { loBack: prep.loBack, objectives, lomaps, sid: 's1' }));
  const aire = r.ops.find(o => o[0] === 'concepts' && o[2] && o[2].label === 'AIRE');
  assert.equal(aire[2].discipline, 'Immunology');
  const lm = r.ops.filter(o => o[0] === 'lomap');
  assert.equal(lm.length, 1);
  assert.equal(lm[0][1], 'w7-a');
  assert.deepEqual(lm[0][2].cards.map(c => c.id), ['old', 'tol', aire[1]]);
  assert.equal(r.summary.objectives, 2);
  const session = r.ops.find(o => o[0] === 'sessions')[2];
  assert.equal(session.created.loLinks.length, 2);

  // Undo drops only this session's automatic links.
  const after = { 'w7-a': lm[0][2] };
  const undo = plain(O.undoOps(session, 's1', concepts, [], [], after));
  const back = undo.find(o => o[0] === 'lomap');
  assert.deepEqual(back[2].cards.map(c => c.id), ['old']);
});

test('a card the student removed from an objective is not added back', () => {
  const ops = plain(O.loLinkOps([{ lo: 'L', id: 'tol', sections: [] }], { L: { cards: [], removed: ['tol'] } }, 's2', { loLinks: [] }));
  assert.deepEqual(ops[0][2].cards, []);
});

test('disciplineOf falls back to the kind', () => {
  assert.equal(O.disciplineOf({ kind: 'drug' }), 'Pharmacology');
  assert.equal(O.disciplineOf({ kind: 'drug', discipline: 'Microbiology' }), 'Microbiology');
  assert.equal(O.disciplineOf({ kind: 'concept' }), 'Other');
});
