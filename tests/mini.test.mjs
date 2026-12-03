import test from 'node:test';
import assert from 'node:assert';
await import('../mini.js');
const M = globalThis.MiniCases;
const qs = [{ id: 'a', t: 'What supplies it?' }, { id: 'b', t: 'Identify A, figure 2.', fig: true }, { id: 'c', t: 'Why?' }];
const mk = (n, o) => ({ n, state: 'right', why: '', answer: 'x', from: 'course', sure: true, conflict: '', ...o });
test('only a sure, figure-free mark is right on its own', () => {
  const r = M.results({ marks: [mk(1, {}), mk(2, {}), mk(3, { sure: false })] }, qs, '', {}, 't');
  assert.deepEqual([r.a.s, r.b.s, r.c.s], ['right', 'check', 'check']);
});
test('a figure counts with a class answer, and not when that answer conflicts or there is none', () => {
  assert.equal(M.results({ marks: [mk(2, { from: 'class' })] }, qs, 'A is the cochlea', {}, 't').b.s, 'right');
  assert.equal(M.results({ marks: [mk(2, { from: 'class' })] }, qs, '', {}, 't').b.s, 'check');
  assert.equal(M.results({ marks: [mk(1, { from: 'class', conflict: 'differs' })] }, qs, 'k', {}, 't').a.s, 'check');
});
test('an unsure partly or wrong waits for the student too', () => {
  const r = M.results({ marks: [mk(1, { state: 'wrong', sure: false }), mk(2, { state: 'partly' }), mk(3, { state: 'partly' })] }, qs, '', {}, 't');
  assert.deepEqual([r.a.s, r.a.doubt, r.b.s, r.c.s], ['check', true, 'check', 'partly']);
});
test('missing or odd marks change nothing, and right stays right', () => {
  assert.deepEqual(M.results({ marks: [{ n: 1, state: 'yes' }] }, qs, '', {}, 't'), {});
  assert.deepEqual(M.results({ marks: [mk(1, { state: 'wrong' })] }, qs, '', { a: { s: 'right' } }, 't'), {});
  assert.deepEqual(M.results({ marks: [mk(1, { state: 'none' })] }, qs, '', { a: { s: 'partly' } }, 't'), {});
});
test('reading the key out, or looking first, does not count', () => {
  const key = 'The bulb of the vestibule lies between the labia minora and the perineal membrane and it is erectile tissue supplied by the internal pudendal artery';
  assert.ok(M.blocked(key, key, null, Date.now()));
  assert.equal(M.blocked('It is the bulb of the vestibule, and that is erectile so it has lots of blood from the pudendal artery inside', key, null, Date.now()), '');
  const now = Date.parse('2026-12-03T12:00:00Z');
  assert.ok(M.blocked('my own words', '', '2026-12-03T11:55:00Z', now));
  assert.equal(M.blocked('my own words', '', '2026-12-03T11:40:00Z', now), '');
});
test('done needs every question', () => { assert.equal(M.tally(qs, { a: { s: 'right' }, b: { s: 'check' }, c: { s: 'right' } }), 2); });
