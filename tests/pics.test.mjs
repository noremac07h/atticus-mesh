import test from 'node:test';
import assert from 'node:assert/strict';
import '../pics.js';
const P = globalThis.MeshPics;
const sec = (title, points, sub = []) => ({ title, points, sub });
const item = (o) => ({ id: 'a', section: 'Path', sub: '', line: 'Look: punched-out holes', term: 'punched-out holes', head: false, photos: [{ pid: 'x' }], ...o });
test('stays on its exact line', () => {
  const r = P.layout({ items: [item()] }, [sec('Path', ['Look: punched-out holes'])]);
  assert.equal([...r.byLine.keys()][0], 'Path||Look: punched-out holes');
});
test('finds a reworded line, then the section heading, then hides', () => {
  assert.equal([...P.layout({ items: [item()] }, [sec('Other', ['Now punched-out holes are here'])]).byLine.keys()][0], 'Other||Now punched-out holes are here');
  assert.ok(P.layout({ items: [item()] }, [sec('Path', ['Something else'])]).bySection.has('Path'));
  const gone = P.layout({ items: [item()] }, [sec('Other', ['Something else'])]);
  assert.equal(gone.byLine.size + gone.bySection.size, 0);
});
test('one per line, subheadings, and nothing without a picture', () => {
  const r = P.layout({ items: [item(), item({ id: 'b' }), item({ id: 'c', photos: [] })] }, [sec('Path', ['Look: punched-out holes'])]);
  assert.equal(r.byLine.size, 1);
  const h = P.layout({ items: [item({ sub: 'How lesions form', line: 'How lesions form', term: 'lesions form', head: true })] }, [sec('Path', [], [{ title: 'How lesions form', points: ['x y'] }])]);
  assert.equal([...h.byLine.keys()][0], 'Path|How lesions form|How lesions form');
});
test('lines are cleaned as Atticus cleans them, and keys match', async () => {
  assert.equal(P.clean('- [slides] Rouleaux [[photo:' + 'a'.repeat(32) + ']]'), 'Rouleaux');
  assert.equal(await P.hash('Path||Look'), '7e8bdda18332');
});
test('the mark goes after the words', () => assert.equal(P.mark('The M protein peak', 'm protein'), 'The M protein' + P.MARK + ' peak'));
