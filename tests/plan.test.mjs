import test from 'node:test';
import assert from 'node:assert/strict';
await import('../plan.js');
const P = globalThis.MeshPlan;
const u = (key, week, topic, subtheme) => ({ key, text: key, week, topic, subtheme, ids: [key], known: false });
const units = [u('fold', 14, 'Embryology', 'Folding'), u('sperm', 13, 'Reproductive system', 'Spermatogenesis'), u('odd', 12, 'Renal', 'Something new'), u('gast', 14, 'Embryology', 'Gastrulation and neurulation')];
const days = [{ date: '2026-12-04', items: [{ id: 'mini-13', title: 'Mini', minutes: 20 }, { id: 'lo-14-1', los: ['fold'], minutes: 8 }] }, { date: '2026-12-05', items: [{ id: 'mini-13+2', title: 'Mini (continued)', minutes: 10 }, { id: 'mixed', title: 'Mixed', minutes: 60 }] }];
test('learning order puts sperm before gastrulation before folding, unknown topics after', () => {
  const s = P.views('order', units, days);
  assert.deepEqual(s.map(x => x.name), ['From egg and sperm to baby', 'Renal', 'Mini cases', 'Mixed review']);
  assert.deepEqual(s[0].rows.map(r => r.key), ['sperm', 'gast', 'fold']);
});
test('week view puts LOs before mini cases and joins split items', () => {
  const s = P.views('week', units, days);
  assert.deepEqual(s.map(x => x.name), ['Week 12', 'Week 13', 'Week 14', 'Last']);
  assert.deepEqual(s[1].rows.map(r => r.key || r.id), ['sperm', 'mini-13']);
  assert.equal(s[1].rows[1].minutes, 30);
});
test('topic view is A to Z and every LO is shown once, with its planned day', () => {
  const s = P.views('topic', units, days), rows = s.flatMap(x => x.rows);
  assert.deepEqual(s.slice(0, 3).map(x => x.name), ['Embryology', 'Renal', 'Reproductive system']);
  assert.equal(rows.filter(r => r.lo).length, 4);
  assert.equal(rows.find(r => r.key === 'fold').date, '2026-12-04');
});

test('a group of LOs opens its own page, other work its list, and parts join', () => {
  assert.equal(P.link({ id: 'lo-pharm-1+2', los: ['a'], link: '#/exam' }), '#/plan/lo-pharm-1');
  assert.equal(P.link({ id: 'anat-11', link: '#/anatomy/w11' }), '#/anatomy/w11');
  assert.equal(P.link({ id: 'x', link: 'javascript:alert(1)' }), '');
  const ds = [{ date: '2026-12-04', items: [{ id: 'lo-p-1', los: ['a', 'b'], minutes: 30, done: true }] }, { date: '2026-12-05', items: [{ id: 'lo-p-1+2', los: ['b', 'c'], minutes: 20 }] }];
  const f = P.find(ds, 'lo-p-1+2');
  assert.deepEqual([f.id, f.date, f.minutes, f.done, f.los], ['lo-p-1', '2026-12-05', 50, false, ['a', 'b', 'c']]);
  assert.equal(P.find(ds, 'nope'), null);
});
