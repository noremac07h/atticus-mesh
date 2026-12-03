import test from 'node:test';
import assert from 'node:assert/strict';
await import('../draw.js');
const D = globalThis.MeshDraw;
const d = { kind: 'steps', nodes: ['One', 'Two <b>', 'Three'], edges: [{ a: 0, b: 1, l: 'x"' }, { a: 1, b: 2, l: '' }] };
test('every kind draws, with labels escaped and no bad numbers', () => {
  for (const kind of ['steps', 'parts', 'cycle']) { const s = D.svg({ ...d, kind }, ['Gap <i>']); assert.match(s, /^<figure/); assert.ok(!/<b>|<i>|NaN|undefined/.test(s)); assert.match(s, /Missing from your notes/); }
});
test('unsound drawings are refused', () => {
  for (const x of [null, { ...d, kind: 'x' }, { ...d, edges: [{ a: 0, b: 9 }] }, { ...d, edges: [{ a: '0"', b: 1 }] }, { ...d, nodes: [1, 2] }]) assert.equal(D.svg(x), '');
});
test('loops do not hang and branches share a row', () => {
  assert.equal(D.rows(3, [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 2, b: 0 }]).back.size, 1);
  assert.deepEqual(D.rows(3, [{ a: 0, b: 1 }, { a: 0, b: 2 }]).row, [0, 1, 1]);
});
