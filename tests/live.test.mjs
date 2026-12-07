import test from 'node:test';
import assert from 'node:assert/strict';
await import('../live.js');
const L = globalThis.MeshLive;

function fakeTimers() { const t = []; return { t, setTimer: (f, ms) => { t.push({ f, ms }); return t.length; }, clearTimer() {} }; }
test('a dropped channel is rejoined, later each time, and the page catches up once it is back', () => {
  const joins = [], left = [], caught = [], tm = fakeTimers();
  L.keep({ join: cb => { const ch = { cb }; joins.push(ch); return ch; }, leave: ch => left.push(ch), catchUp: why => caught.push(why), ...tm });
  joins[0].cb('SUBSCRIBED');
  assert.deepEqual(caught, []);                        // the first join isn't a catch-up
  joins[0].cb('CHANNEL_ERROR');
  assert.equal(left[0], joins[0]); assert.equal(tm.t[0].ms, 2000);
  joins[0].cb('CLOSED');                               // the old channel closing doesn't count twice
  assert.equal(tm.t.length, 1);
  tm.t[0].f(); joins[1].cb('TIMED_OUT'); assert.equal(tm.t[1].ms, 4000);
  tm.t[1].f(); joins[2].cb('SUBSCRIBED');
  assert.deepEqual(caught, ['reconnected']);
  joins[2].cb('CLOSED'); assert.equal(tm.t[2].ms, 2000);   // back to the short wait once it worked
});
test('a timer that fires late means the device slept', () => {
  let now = 0, tick = null; const caught = [];
  L.wake({ catchUp: w => caught.push(w), now: () => now, setInt: f => { tick = f; } });
  now = 15000; tick(); assert.deepEqual(caught, []);
  now = 15000 + 10 * 60000; tick(); assert.deepEqual(caught, ['woke']);
});
test('transcripts in line: the one Atticus is on, then 1st, 2nd after it; done ones out', () => {
  const q = L.queue([{ id: 'a', status: 'done' }, { id: 'b', status: 'queued' }, { id: 'c', status: 'working' }, { id: 'd', status: 'queued' }, { id: 'e', status: 'failed' }]);
  assert.deepEqual(q, { b: { active: false, pos: 1 }, c: { active: true, pos: 0 }, d: { active: false, pos: 2 } });
  assert.deepEqual(L.queue([{ id: 'x', status: 'queued' }, { id: 'y', status: 'queued' }]), { x: { active: true, pos: 0 }, y: { active: false, pos: 1 } });
  assert.deepEqual([1, 2, 3, 4, 11, 12, 21].map(L.ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '21st']);
});
