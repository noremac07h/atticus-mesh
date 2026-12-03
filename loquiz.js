/* The parts of a card an objective's quiz may ask: only the lines that belong to that objective, never the whole card.
   A part that loses lines is "partial": getting it right says nothing about the rest, so it never counts as a review. */
(function (root) {
  /* chunks: quizChunks(card). wanted: Set of "section|sub|line" keys. clean: the same cleaning the keys were made with. */
  function parts(chunks, wanted, clean) {
    const out = [];
    for (const c of chunks || []) {
      const points = c.points.filter(p => wanted.has([clean(c.sec), clean(c.sub), clean(p)].join('|')));
      if (points.length) out.push({ ...c, points, full: c.points.length, partial: points.length < c.points.length });
    }
    return out;
  }
  /* What may change the review schedule: whole parts as always; partial ones only when something was missed. */
  function graded(items, missed, grade) {
    return items.filter(it => !it.skipped).map(it => ({ it, n: missed.filter(m => m.key === it.key).length })).filter(x => !x.it.partial || x.n)
      .map(({ it, n }) => ({ key: it.key, grade: grade(n, it.points.length) }));
  }
  root.MeshLoQuiz = { parts, graded };
})(typeof window !== 'undefined' ? window : globalThis);
