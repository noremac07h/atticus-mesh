import test from 'node:test';
import assert from 'node:assert/strict';
await import('../undo.js');
const U = globalThis.MeshUndo;
const doc = { gaps: ['g1'], cards: [{ id: 'a', lines: ['x', 'y'], by: 'auto' }, { id: 'b', lines: ['z'], by: 'auto' }, { id: 'c', lines: ['w'], by: 'you' }] };
const items = [{ lo: 'o', card: 'a', lines: ['y'], newCard: false }, { lo: 'o', card: 'b', lines: ['z'], newCard: true }, { lo: 'o', card: 'c', lines: ['w'], newCard: true }, { lo: 'o', gap: 'g2' }];
test('takes back only what the recheck added, and keeps what they confirmed', () => {
  const d = U.undo(doc, items);
  assert.deepEqual(d.cards.map(c => [c.id, c.lines]), [['a', ['x']], ['c', ['w']]]);
  assert.deepEqual(d.removedLines, ['a|y', 'b|z']);
  assert.deepEqual(d.gaps, ['g1', 'g2']);
  assert.deepEqual(doc.cards[0].lines, ['x', 'y']);
  assert.deepEqual(U.undo(d, items).cards, d.cards);
});
test('counts what is left to take back', () => {
  assert.deepEqual(U.counts({ added: items }, { o: doc }), { lines: 2, gaps: 1, kept: 1, los: 1 });
});
