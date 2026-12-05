/* Study plan reviews: work ticked off in the plan comes back before the exam it is for.
   When a row is done the student says how well they know it (new, relearning, shaky, solid, or
   "not sure", which picks from their results). FSRS (fsrs.js) sets the next review, never later than
   the item's last day: anatomy (lists, histology, mini cases) the 15th, before the spotter on the 16th;
   everything else (KHI LOs) the 14th. Atticus reads `mesh/atticus/recall` and puts the reviews in the plan.

   The doc: { items: { <plan base id>: { title, link, los, minutes, kind, rating, grade, pin, s, d, last, due, reps, lapses, hist } } }
   A structure of an anatomy or histology list: "anat-11#<item id>", with parent, ptitle (the list's title) and name.
   due is a local day "YYYY-MM-DD" (null: no more reviews). pin: "more" (at most 2 days apart) or "stop". */
(function (root) {
  'use strict';
  const RATINGS = [
    { k: 'new', label: 'New to me', grade: 1 },
    { k: 'shaky', label: 'Shaky', grade: 2 },
    { k: 'relearning', label: 'Relearning', grade: 3 },
    { k: 'solid', label: 'Solid', grade: 4 },
    { k: 'auto', label: 'Not sure: you pick', grade: 0 },
  ];
  const GRADES = [{ g: 1, label: 'Again' }, { g: 2, label: 'Hard' }, { g: 3, label: 'Good' }, { g: 4, label: 'Easy' }];
  const ANATOMY_LAST = '2026-12-15', KHI_LAST = '2026-12-14';
  const DAY = 864e5;

  /* Spotter work: anatomy lists, histology, mini cases and the anatomy recap. Their related LOs (anatlo-) are KHI. */
  const isAnatomy = id => /^(anat|recap|hist|mini)-/.test(String(id || '')) && !/^anatlo-/.test(String(id || ''));
  const lastDay = id => isAnatomy(id) ? ANATOMY_LAST : KHI_LAST;
  const dayKey = d0 => { const d = new Date(d0); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / DAY);

  /* The grade "not sure" stands for, from their results. ev: { left: share of points still to explain (0..1, null
     unknown), recall: cards' recall chance (0..1, null when never quizzed) }. */
  function autoGrade(ev = {}) {
    const left = ev.left == null ? null : +ev.left, rec = ev.recall == null ? null : +ev.recall;
    if (left == null && rec == null) return 2;
    if ((left != null && left >= 0.5) || (rec != null && rec < 0.5)) return 1;
    if ((left == null || left <= 0.15) && (rec == null || rec >= 0.85)) return 3;
    return 2;
  }
  const gradeName = g => (RATINGS.find(r => r.grade === g) || {}).label || '';

  /* The entry after a rating or a review. prev: the stored entry (or null); grade 1..4; info: { title, link, los, minutes }.
     The next day is FSRS's, capped at the item's last day and, when pinned "more", 2 days out. */
  function rate(prev, id, grade, now = new Date(), info = {}, F = root.MeshFSRS) {
    const today = dayKey(now), last = lastDay(id), e = { ...(prev || {}), ...info };
    e.kind = isAnatomy(id) ? 'anatomy' : 'khi';
    const st = F.review(prev && prev.s > 0 ? prev : null, grade, now, { maxDays: Math.max(1, daysBetween(today, last)) });
    Object.assign(e, { s: st.s, d: st.d, last: st.last, reps: st.reps, lapses: st.lapses, grade });
    e.hist = [...(Array.isArray(e.hist) ? e.hist : []), { at: st.last, g: grade }].slice(-12);
    e.due = nextDue(e, id, now, st.due);
    return e;
  }
  /* The day it comes back, or null (stopped, or its exam has passed). */
  function nextDue(e, id, now, fsrsDue) {
    const today = dayKey(now), last = lastDay(id);
    if (e.pin === 'stop' || today >= last) return null;
    let due = dayKey(fsrsDue || (e.last ? +new Date(e.last) + Math.max(1, Math.round(e.s || 1)) * DAY : +now + DAY));
    if (e.pin === 'more') { const cap = dayKey(+new Date(today + 'T12:00') + 2 * DAY); if (due > cap) due = cap; }
    if (due <= today) due = dayKey(+new Date(today + 'T12:00') + DAY);
    return due > last ? last : due;
  }
  /* "More often" / "stop" / back to normal (null): the next day is worked out again from the same memory state. */
  function pin(e, id, how, now = new Date()) {
    const out = { ...e, pin: how || null };
    if (!how) delete out.pin;
    out.due = e.s > 0 ? nextDue(out, id, now, e.last ? new Date(+new Date(e.last) + Math.max(1, Math.round(root.MeshFSRS.interval(e.s))) * DAY) : null) : out.due;
    return out;
  }
  /* One structure of an anatomy or histology list is rated on its own: "anat-11#<item id>". Its reviews share
     the list's row: everything of one list due the same day is one row, "rev-<list id>@<day>". */
  const baseOf = id => String(id || '').split('#')[0];
  const reviewId = (id, day) => `rev-${baseOf(id)}@${day}`;
  const parseReview = rid => { const m = /^rev-(.+)@(\d{4}-\d{2}-\d{2})$/.exec(String(rid || '')); return m ? { id: m[1], day: m[2] } : null; };
  /* What a review row holds: [id, entry] of the list (or item) and its structures due that day. */
  const inReview = (rid, items) => { const p = parseReview(rid); return p ? Object.entries(items || {}).filter(([id, e]) => e && baseOf(id) === p.id && e.due === p.day) : []; };
  /* Done once everything in it has been reviewed, i.e. their day moved on (or they were stopped). */
  const reviewDone = (rid, items) => !!parseReview(rid) && !inReview(rid, items).length;

  /* Shaky: rated new or shaky, or last reviewed Again or Hard. */
  const shaky = e => !!e && e.pin !== 'stop' && (e.grade === 1 || e.grade === 2);

  root.MeshRecall = { RATINGS, GRADES, ANATOMY_LAST, KHI_LAST, isAnatomy, lastDay, autoGrade, gradeName, rate, nextDue, pin, baseOf, reviewId, parseReview, inReview, reviewDone, shaky, dayKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MeshRecall;
})(typeof window !== 'undefined' ? window : globalThis);
