import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ctx = {}; vm.createContext(ctx);
for (const f of ['fsrs.js', 'recall.js']) vm.runInContext(fs.readFileSync(path.join(here, '..', f), 'utf8'), ctx);
const R = ctx.MeshRecall;
const at = s => new Date(s + 'T10:00');

test('new and shaky come back tomorrow, relearning a few days out, solid at the last day', () => {
  const now = at('2026-12-05');
  assert.equal(R.rate(null, 'los-12-1', 1, now).due, '2026-12-06');
  assert.equal(R.rate(null, 'los-12-1', 2, now).due, '2026-12-06');
  const re = R.rate(null, 'los-12-1', 3, now).due;
  assert.ok(re >= '2026-12-07' && re <= '2026-12-09', re);
  assert.equal(R.rate(null, 'los-12-1', 4, now).due, '2026-12-14');
});

test('anatomy runs to the 15th, KHI LOs (anatomy-related ones too) to the 14th', () => {
  const now = at('2026-12-05');
  for (const id of ['anat-11', 'hist-12', 'mini-13', 'recap-11']) assert.equal(R.rate(null, id, 4, now).due, '2026-12-15', id);
  for (const id of ['anatlo-20-1', 'los-pharm-1', 'los-12-2']) assert.equal(R.rate(null, id, 4, now).due, '2026-12-14', id);
});

test('on or after its last day nothing more is planned', () => {
  assert.equal(R.rate(null, 'los-12-1', 2, at('2026-12-14')).due, null);
  assert.equal(R.rate(null, 'anat-11', 2, at('2026-12-14')).due, '2026-12-15');
  assert.equal(R.rate(null, 'anat-11', 2, at('2026-12-15')).due, null);
});

test('good reviews stretch the gap but never past the last day', () => {
  let e = R.rate(null, 'los-12-1', 3, at('2026-12-05'));
  const days = [e.due];
  for (let i = 0; i < 4 && e.due; i++) { e = R.rate(e, 'los-12-1', 3, at(e.due)); days.push(e.due); }
  for (let i = 1; i < days.length; i++) if (days[i]) assert.ok(days[i] > days[i - 1], days.join(','));
  assert.ok(days.filter(Boolean).every(d => d <= '2026-12-14'), days.join(','));
  assert.equal(e.hist.length, days.length);
});

test('pins: more caps the gap at 2 days, stop takes it out, clearing brings it back', () => {
  const now = at('2026-12-05');
  const e = R.rate(null, 'los-12-1', 4, now);
  assert.equal(R.pin(e, 'los-12-1', 'more', now).due, '2026-12-07');
  assert.equal(R.pin(e, 'los-12-1', 'stop', now).due, null);
  assert.equal(R.pin(R.pin(e, 'los-12-1', 'stop', now), 'los-12-1', null, now).due, '2026-12-14');
  assert.equal(R.rate({ ...e, pin: 'more' }, 'los-12-1', 4, at('2026-12-06')).due, '2026-12-08');
});

test('not sure picks from the results', () => {
  assert.equal(R.autoGrade({}), 2);
  assert.equal(R.autoGrade({ left: 0.7 }), 1);
  assert.equal(R.autoGrade({ left: 0.1, recall: 0.9 }), 3);
  assert.equal(R.autoGrade({ left: 0.3, recall: 0.9 }), 2);
  assert.equal(R.autoGrade({ recall: 0.3 }), 1);
});

test('review rows are done once the day moves on', () => {
  const id = R.reviewId('los-12-1', '2026-12-06');
  assert.deepEqual({ ...R.parseReview(id) }, { id: 'los-12-1', day: '2026-12-06' });
  assert.equal(R.reviewDone(id, { 'los-12-1': { due: '2026-12-06' } }), false);
  assert.equal(R.reviewDone(id, { 'los-12-1': { due: '2026-12-09' } }), true);
  assert.equal(R.reviewDone(id, { 'los-12-1': { due: null } }), true);
});

test('shaky: new or shaky, or graded Again or Hard, and not stopped', () => {
  assert.equal(R.shaky({ grade: 2 }), true);
  assert.equal(R.shaky({ grade: 3 }), false);
  assert.equal(R.shaky({ grade: 1, pin: 'stop' }), false);
});

test('structures share their list\'s review row', () => {
  const items = { 'anat-11': { due: '2026-12-07' }, 'anat-11#a': { due: '2026-12-07' }, 'anat-11#b': { due: '2026-12-09' } };
  assert.equal(R.reviewId('anat-11#a', '2026-12-07'), 'rev-anat-11@2026-12-07');
  assert.equal(R.inReview('rev-anat-11@2026-12-07', items).map(([id]) => id).join(), 'anat-11,anat-11#a');
  assert.equal(R.reviewDone('rev-anat-11@2026-12-07', items), false);
  assert.equal(R.reviewDone('rev-anat-11@2026-12-07', { ...items, 'anat-11': { due: '2026-12-10' }, 'anat-11#a': { due: '2026-12-10' } }), true);
  assert.equal(R.rate(null, 'anat-11#a', 4, new Date('2026-12-05T10:00')).due, '2026-12-15');
});
