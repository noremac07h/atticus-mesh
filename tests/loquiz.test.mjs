import test from 'node:test';
import assert from 'node:assert/strict';
await import('../loquiz.js');
const Q = globalThis.MeshLoQuiz, clean = s => String(s || '').trim();
const chunks = [{ key: 'A|', sec: 'A', sub: '', points: ['one', 'two', 'three'] }, { key: 'A|x', sec: 'A', sub: 'x', points: ['one'] }, { key: 'B|', sec: 'B', sub: '', points: ['four'] }];
test('only the lines that fit, from the right part', () => {
  const p = Q.parts(chunks, new Set(['A||two', 'A|x|one']), clean);
  assert.deepEqual(p.map(x => [x.key, x.points, x.partial]), [['A|', ['two'], true], ['A|x', ['one'], false]]);
  assert.deepEqual(Q.parts(chunks, new Set(), clean), []);
});
test('a partial part never counts as known, but a miss still counts', () => {
  const g = (n) => n ? 1 : 3, items = [{ key: 'a', points: ['1'], partial: true }, { key: 'b', points: ['1'] }, { key: 'c', points: ['1'], skipped: true }];
  assert.deepEqual(Q.graded(items, [], g), [{ key: 'b', grade: 3 }]);
  assert.deepEqual(Q.graded(items, [{ key: 'a' }], g), [{ key: 'a', grade: 1 }, { key: 'b', grade: 3 }]);
});
