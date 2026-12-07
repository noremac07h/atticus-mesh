/* Keeping live updates live. The page hears what Atticus and other devices change over one Supabase channel, and
   that channel drops when the tab sits in the background, the Mac or phone sleeps, or the network changes; anything
   changed meanwhile is never sent again (a finished transcript kept spinning until a refresh). So:
   - keep(): rejoin after an error, timeout or close (2 s, 4 s … at most a minute apart), and once back, catch up;
   - wake(): a timer that fires late means the device slept: catch up;
   - the shim also catches up when the page comes back on screen or back online.
   Catching up = reading again every collection and doc the page is showing (shim.js).
   queue(): where each transcript stands in Atticus's line (it does them one at a time, oldest first). */
(function (root) {
  'use strict';
  const DROPPED = new Set(['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED']);
  /* join(onStatus) opens a channel and returns it; leave(channel) closes it; catchUp(why) reads everything again. */
  function keep({ join, leave, catchUp, setTimer = setTimeout, clearTimer = clearTimeout }) {
    let token = null, down = false, tries = 0, timer = null;
    function open() {
      const me = {}; token = me;
      const ch = join(status => {
        if (token !== me) return;   // an old channel's last words
        if (status === 'SUBSCRIBED') { tries = 0; if (down) { down = false; catchUp('reconnected'); } return; }
        if (!DROPPED.has(status)) return;
        down = true; token = null;
        try { leave(ch); } catch (e) { /* already gone */ }
        clearTimer(timer); timer = setTimer(open, Math.min(60000, 2000 * 2 ** Math.min(tries++, 5)));
      });
    }
    open();
    return { get down() { return down; } };
  }
  function wake({ catchUp, every = 15000, gap = 45000, now = () => Date.now(), setInt = setInterval }) {
    let last = now();
    return setInt(() => { const t = now(); if (t - last > gap) catchUp('woke'); last = t; }, every);
  }
  /* jobs in the order they were added: { id → { active, pos } }. The one Atticus is on (working, else the oldest
     queued) is active; the rest are 1st, 2nd… after it. Done and failed ones aren't in the line. */
  function queue(jobs) {
    const line = (jobs || []).filter(j => j && (j.status === 'queued' || j.status === 'working'));
    const first = line.find(j => j.status === 'working') || line[0], out = {};
    let n = 0;
    for (const j of line) out[j.id] = j === first ? { active: true, pos: 0 } : { active: false, pos: ++n };
    return out;
  }
  const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  root.MeshLive = { keep, wake, queue, ordinal };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MeshLive;
})(typeof window !== 'undefined' ? window : globalThis);
