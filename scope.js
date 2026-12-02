/* Which exam each official objective is on, and the filter the exam view uses.
   Atticus publishes `area` and `exams` with each objective (OfficialObjectives.swift);
   objectives published before it did get the same answer worked out here. */
(function (root) {
'use strict';
const EXAMS = [
  { id: 'december', label: 'December', note: 'BM4001: KHI and anatomy taught this semester' },
  { id: 'june', label: 'June', note: 'BM4001: KHI and anatomy from the whole year' },
  { id: 'professional', label: 'Professional', note: 'BM4021: its own written exam in June' },
  { id: 'osce', label: 'OSCE', note: 'BM4011: clinical skills, February and June' },
  { id: 'all', label: 'All', note: 'every official objective' },
];
const AREAS = { khi: 'KHI', anatomy: 'Anatomy', professional: 'Professional', clinical: 'Clinical skills' };
// Week 23's KHI objectives wait for June; its anatomy lab is on the December spotter.
const DECEMBER_LAST_WEEK = { khi: 22, anatomy: 23 };
const DECEMBER_OVER = Date.UTC(2026, 11, 17);

function area(o) {
  if (AREAS[o.area]) return o.area;
  const s = String(o.section || '').toLowerCase();
  if (o.professional || s.includes('professional')) return 'professional';
  if (s.includes('clinical skill')) return 'clinical';
  if (s.includes('anatom')) return 'anatomy';
  return 'khi';
}
function exams(o) {
  if (Array.isArray(o.exams)) return o.exams;
  const a = area(o);
  if (a === 'clinical') return ['osce'];
  if (a === 'professional') return ['professional'];
  return (o.week || 0) <= DECEMBER_LAST_WEEK[a] ? ['december', 'june'] : ['june'];
}
const written = o => area(o) === 'khi' || area(o) === 'anatomy';
const defaultExam = now => (now < DECEMBER_OVER ? 'december' : 'june');
const onExam = (o, exam) => exam === 'all' || exams(o).includes(exam);
// area: 'both' or one area. It only narrows the tabs that hold both KHI and anatomy.
function matches(o, exam, want) {
  return onExam(o, exam) && (!want || want === 'both' || exam === 'professional' || exam === 'osce' || area(o) === want);
}
// Units (clusters) with at least one objective on the exam, so a shared one is never lost.
// A unit is "not needed" only when every one of those is marked so.
function pick(units, opts, skipped) {
  return units.filter(u => {
    const on = u.members.filter(o => matches(o, opts.exam, opts.area));
    return on.length > 0 && (opts.skipped ? on.every(o => skipped(o.id)) : !on.every(o => skipped(o.id)));
  });
}
root.MeshScope = { EXAMS, AREAS, area, exams, written, defaultExam, onExam, matches, pick };
})(typeof window !== 'undefined' ? window : globalThis);
