/* Lines in the notes that still say what the student already accepted as a mistake, worded a little differently.
   The words that make the mistake must be there, and the words that make the correction must not.
   Same rule as MeshCoverage.corrected in Atticus. */
(function (root) {
'use strict';
const STOP = new Set(['the', 'and', 'all', 'are', 'every', 'for', 'with', 'that', 'this', 'from', 'its', 'their']);
const words = t => new Set((String(t || '').toLowerCase().match(/\p{L}+|\d+(?:\.\d+)*/gu) || []).filter(w => /\d/.test(w) || (w.length > 2 && !STOP.has(w))).map(w => w.slice(0, 6)));
function still(line, flag) {
  if (!flag || flag.status && flag.status !== 'accepted' || !flag.fixed) return false;
  // Each wrong wording against its own right one; a word either right one uses is never the mistake,
  // and one of the words must be in what they marked wrong.
  const h = words(line), either = new Set([...words(flag.fixed), ...words(flag.pointFixed)]), said = words(flag.wrong);
  return [[flag.wrong, flag.fixed], [flag.point, flag.pointFixed || flag.fixed]].some(([src, good]) => {
    const fixed = words(good);
    const w = words(src); if (w.size < 3 || !h.size) return false;
    const same = [...w].filter(x => h.has(x)).length, bad = [...w].filter(x => !either.has(x));
    return same >= 0.85 * w.size && same >= 0.6 * h.size && bad.length > 0 && (!said.size || bad.some(x => said.has(x))) && bad.every(x => h.has(x)) && ![...fixed].some(x => !w.has(x) && h.has(x));
  });
}
/* [{ card, section, sub, text, flag }], one per line; lines they chose to keep are left out. */
function find(cards, flags, linesOf) {
  const out = [];
  for (const [card, c] of Object.entries(cards)) for (const l of linesOf(c.sections)) {
    if (l.head) continue;
    const key = [card, l.section, l.sub, l.text].join('|'), flag = flags.find(f => f.status === 'accepted' && !(f.keptLines || []).includes(key) && still(l.text, f));
    if (flag) out.push({ card, section: l.section, sub: l.sub, text: l.text, flag, key });
  }
  return out;
}
root.MeshCorrections = { still, find, words };
})(typeof window === 'undefined' ? globalThis : window);
