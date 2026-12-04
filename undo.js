/* Taking back one recheck. A link they confirmed themselves stays. Lines taken back are remembered as removed, so the
   recheck doesn't add them again; gaps it closed open again. Returns the changed objective doc. */
(function (root) {
  const arr = x => Array.isArray(x) ? x : [];
  function undo(doc, items) {
    const d = { ...doc, cards: arr(doc.cards).map(c => ({ ...c, lines: arr(c.lines).slice() })), removedLines: arr(doc.removedLines).slice(), gaps: arr(doc.gaps).slice() };
    for (const it of items) {
      if (it.gap) { if (!d.gaps.includes(it.gap)) d.gaps.push(it.gap); continue; }
      const c = d.cards.find(x => x.id === it.card); if (!c || c.by === 'you') continue;
      for (const l of arr(it.lines)) { c.lines = c.lines.filter(x => x !== l); const k = it.card + '|' + l; if (!d.removedLines.includes(k)) d.removedLines.push(k); }
      if (it.newCard && !c.lines.length) d.cards = d.cards.filter(x => x !== c);
    }
    return d;
  }
  /* What undo would take back, for the summary: lines on links still automatic, and gaps. */
  function counts(rec, lomap) {
    let lines = 0, gaps = 0, kept = 0; const los = new Set();
    for (const it of arr(rec.added)) {
      if (it.gap) { gaps++; los.add(it.lo); continue; }
      const c = arr((lomap[it.lo] || {}).cards).find(x => x.id === it.card);
      if (!c) continue; if (c.by === 'you') { kept++; continue; }
      const n = arr(it.lines).filter(l => arr(c.lines).includes(l)).length; if (n) { lines += n; los.add(it.lo); }
    }
    return { lines, gaps, kept, los: los.size };
  }
  root.MeshUndo = { undo, counts };
})(typeof window !== 'undefined' ? window : globalThis);
