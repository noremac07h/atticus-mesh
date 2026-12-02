import test from 'node:test';
import assert from 'node:assert/strict';
import '../scope.js';
const S = globalThis.MeshScope;
const o = (id, week, area, extra) => ({ id, week, area, ...extra });
const unit = (...members) => ({ members });
const none = () => false;

test('each area lands on its exam', () => {
  assert.deepEqual(S.exams(o('a', 12, 'khi')), ['december', 'june']);
  assert.deepEqual(S.exams(o('a', 12, 'clinical')), ['osce']);
  assert.deepEqual(S.exams(o('a', 12, 'professional')), ['professional']);
});
test('week 23: KHI waits for June, anatomy stays in December', () => {
  assert.deepEqual(S.exams(o('a', 23, 'khi')), ['june']);
  assert.deepEqual(S.exams(o('a', 23, 'anatomy')), ['december', 'june']);
  assert.deepEqual(S.exams(o('a', 30, 'anatomy')), ['june']);
});
test('older objectives without an area are sorted by section', () => {
  assert.equal(S.area({ section: 'Clinical Skills ' }), 'clinical');
  assert.equal(S.area({ section: 'Anatomical Skills' }), 'anatomy');
  assert.equal(S.area({ professional: true }), 'professional');
  assert.equal(S.area({}), 'khi');
});
test('a shared objective stays if any part is on the exam', () => {
  const u = unit(o('x', 18, 'clinical'), o('y', 18, 'anatomy'));
  assert.equal(S.pick([u], { exam: 'december', area: 'both' }, none).length, 1);
  assert.equal(S.pick([u], { exam: 'december', area: 'khi' }, none).length, 0);
  assert.equal(S.pick([u], { exam: 'osce', area: 'khi' }, none).length, 1);
});
test('not needed hides a unit, and lists it when asked', () => {
  const u = unit(o('x', 11, 'khi')), skip = id => id === 'x';
  assert.equal(S.pick([u], { exam: 'december' }, skip).length, 0);
  assert.equal(S.pick([u], { exam: 'december', skipped: true }, skip).length, 1);
});
test('December until the 16th, then June', () => {
  assert.equal(S.defaultExam(Date.UTC(2026, 11, 16, 12)), 'december');
  assert.equal(S.defaultExam(Date.UTC(2026, 11, 17, 1)), 'june');
});
