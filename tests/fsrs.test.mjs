import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(here, '..', 'fsrs.js'), 'utf8'), ctx);
const F = ctx.MeshFSRS;
const DAY = 864e5, t0 = new Date('2026-12-01T09:00:00Z');

test('first review: Again is due tomorrow, Good a few days out, Easy further', () => {
  const again = F.review(null, 1, t0), good = F.review(null, 3, t0), easy = F.review(null, 4, t0);
  assert.equal(again.days, 1);
  assert.ok(good.days >= 2 && good.days <= 5, 'good ' + good.days);
  assert.ok(easy.days > good.days);
});

test('successful reviews stretch the gap; a lapse shrinks stability', () => {
  let s = F.review(null, 3, t0);
  const gaps = [s.days];
  for (let i = 0; i < 4; i++) { s = F.review(s, 3, new Date(s.due)); gaps.push(s.days); }
  for (let i = 1; i < gaps.length; i++) assert.ok(gaps[i] > gaps[i - 1], gaps.join(','));
  const lapse = F.review(s, 1, new Date(s.due));
  assert.ok(lapse.s < s.s); assert.equal(lapse.days, 1); assert.equal(lapse.lapses, 1);
});

test('retrievability is 0.9 at the stability mark', () => {
  const st = { s: 10, d: 5, last: t0.toISOString() };
  assert.ok(Math.abs(F.retrievability(st, new Date(+t0 + 10 * DAY)) - 0.9) < 1e-6);
});

test('ladder cards carry on from their step', () => {
  const st = F.fromLadder(4, t0.toISOString());
  assert.equal(st.s, 14);
  const next = F.review(st, 3, new Date(+t0 + 14 * DAY));
  assert.ok(next.days > 14);
});

test('grades from misses', () => {
  assert.equal(F.gradeFromMisses(0, 5), 3);
  assert.equal(F.gradeFromMisses(1, 5), 2);
  assert.equal(F.gradeFromMisses(3, 5), 1);
});
