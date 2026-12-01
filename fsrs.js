/* Study Mesh review scheduler: FSRS-5 (Free Spaced Repetition Scheduler) with
   its published default weights. Pure functions, shared by the page (card
   reviews, the palace's long gaps) and anything else that needs to know
   when something is due. Grades: 1 Again, 2 Hard, 3 Good, 4 Easy.

   A state is { s, d, last, due, reps, lapses }: stability in days (how long
   until recall drops to 90%), difficulty 1..10, ISO times. */
(function (root) {
'use strict';
const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
const DECAY = -0.5, FACTOR = 19 / 81, DAY = 864e5;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const g = x => clamp(Math.round(Number(x) || 3), 1, 4);

const initStability = grade => Math.max(0.1, W[g(grade) - 1]);
const initDifficulty = grade => clamp(W[4] - Math.exp(W[5] * (g(grade) - 1)) + 1, 1, 10);

/* Chance of recall after t days with stability s. */
const recall = (t, s) => Math.pow(1 + FACTOR * Math.max(0, t) / Math.max(0.01, s), DECAY);
/* Days until recall falls to `r`. */
const interval = (s, r = 0.9) => s / FACTOR * (Math.pow(r, 1 / DECAY) - 1);

function nextDifficulty(d, grade) {
  const delta = -W[6] * (g(grade) - 3);
  const d1 = d + delta * (10 - d) / 9;
  return clamp(W[7] * initDifficulty(4) + (1 - W[7]) * d1, 1, 10);
}
function recallStability(d, s, r, grade) {
  const hard = g(grade) === 2 ? W[15] : 1, easy = g(grade) === 4 ? W[16] : 1;
  return s * (Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * hard * easy + 1);
}
function forgetStability(d, s, r) {
  return Math.min(s, W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r)));
}
const shortTermStability = (s, grade) => s * Math.exp(W[17] * (g(grade) - 3 + W[18]));

/* The state after a review with this grade at `now` (a Date or ISO string).
   opts.retention: target recall (0.9); opts.maxDays: longest gap (365). */
function review(state, grade, now = new Date(), opts = {}) {
  const t = new Date(now), G = g(grade), retention = opts.retention || 0.9, maxDays = opts.maxDays || 365;
  let s, d, reps = 1, lapses = G === 1 ? 1 : 0;
  if (!state || !(state.s > 0)) { s = initStability(G); d = initDifficulty(G); }
  else {
    const elapsed = Math.max(0, (t - new Date(state.last || t)) / DAY);
    const r = recall(elapsed, state.s);
    d = nextDifficulty(state.d || 5, G);
    s = elapsed < 1 ? shortTermStability(state.s, G) : G === 1 ? forgetStability(state.d || 5, state.s, r) : recallStability(state.d || 5, state.s, r, G);
    reps = (state.reps || 0) + 1; lapses = (state.lapses || 0) + (G === 1 ? 1 : 0);
  }
  s = clamp(s, 0.1, 36500);
  const days = G === 1 ? 1 : clamp(Math.round(interval(s, retention)), 1, maxDays);
  return { s: +s.toFixed(4), d: +d.toFixed(4), last: t.toISOString(), due: new Date(+t + days * DAY).toISOString(), days, reps, lapses };
}

/* Recall chance now for a state (1 when never reviewed is not meaningful: 0). */
const retrievability = (state, now = new Date()) => state && state.s > 0 && state.last ? recall((new Date(now) - new Date(state.last)) / DAY, state.s) : 0;

/* A state for a card reviewed on the old fixed ladder (1, 3, 7, 14… days), so its next gap carries on sensibly. */
const LADDER = [1, 3, 7, 14, 30, 60, 120, 240];
function fromLadder(step, last, due) {
  const s = step > 0 ? LADDER[Math.min(step, LADDER.length) - 1] : 1;
  return { s, d: 5, last: last || new Date().toISOString(), due: due || new Date(Date.now() + s * DAY).toISOString(), days: s, reps: Math.max(1, step || 0), lapses: 0 };
}

/* A quiz part's grade from how many of its lines were missed. */
function gradeFromMisses(missed, total) {
  if (!total) return 3;
  if (!missed) return 3;
  return missed / total <= 1 / 3 ? 2 : 1;
}

root.MeshFSRS = { W, review, retrievability, interval, recall, fromLadder, gradeFromMisses, initStability, initDifficulty };
})(typeof window !== 'undefined' ? window : globalThis);
