/* Study plan views: the learning order (what comes first so the next thing makes sense). Names only, no notes. */
(function (root) {
  const CHAINS = [
    ['Cells and genes', ['Chromosome and DNA organisation', 'DNA, RNA and gene expression', 'Protein structure', 'Cell division and meiosis', 'Karyotype and chromosomal abnormalities']],
    ['Drug basics', ['Pharmacokinetics', 'Pharmacodynamics', 'Drug interactions', 'Prescribing in older adults', 'Prescribing in pregnancy and lactation']],
    ['Blood', ['Blood components', 'Haemoglobin', 'Spleen', 'Anaemia', 'Haemoglobinopathies', 'Sickle cell disease']],
    ['Immunity and repair', ['Lymphatic system', 'Lymphoedema and tissue drainage', 'Innate immunity', 'Inflammatory cells', 'Phagocytosis', 'Acute inflammation', 'Cytokines', 'Fever', 'Immunoglobulins', 'Antibody production', 'Tolerance', 'Neuroimmune interactions', 'Repair and regeneration']],
    ['Microbes and infection', ['Bacteriology', 'Virology', 'Antimicrobial drugs', 'Antimicrobial resistance', 'Lung and pleural anatomy', 'Histology of the respiratory tract', 'Pneumonia', 'Lobar pneumonia', 'Chest radiology', 'Respiratory examination']],
    ['Cancer', ['Cell cycle and neoplasia', 'Language of neoplasia', 'Benign versus malignant tumours', 'Tumour classification', 'Tumour spread and staging', 'Cancer diagnosis', 'Cancer treatment', 'Treatment and cure', 'Multiple myeloma', 'Amyloidosis']],
    ['Skin', ['Skin structure', 'Skin ulcers', 'Skin cancers']],
    ['Reproductive system', ['Pelvis and pelvic floor anatomy', 'Reproductive anatomy overview', 'Male reproductive anatomy and abnormalities', 'Histology of reproductive organs', 'Hormonal control of reproduction', 'Menstrual cycle', 'Ovarian disorders and PMOS', 'Contraception', 'Sexually transmitted infections and PID', 'Subfertility', 'Assisted reproduction', 'Benign breast disease']],
    ['From egg and sperm to baby', ['Spermatogenesis', 'Oogenesis and ovary', 'Fertilisation and early development', 'Bilaminar disc and germ layers', 'Placenta and extra-embryonic structures', 'Gastrulation and neurulation', 'Folding', 'Body cavities and serous membranes', 'Somites and pharyngeal arches', 'Face development', 'Heart development', 'Limb and vertebral development', 'Neural tube defects', 'Teratogens']],
    ['Pregnancy and screening', ['Antenatal care', 'Investigations in pregnancy', 'Antenatal screening and diagnosis', 'Down syndrome', 'Miscarriage', 'Maternity and childcare in Ireland', 'Developmental milestones']],
    ['Nerves and muscle', ['Organisation of the nervous system', 'Neurophysiology', 'Peripheral nerves', 'Neuromuscular junction and myasthenia gravis', 'Eyelid and ocular motility', 'Pain', 'Pain management', 'Balance and gait']],
    ['Ear and hearing', ['Anatomy and physiology of the ear', 'Clinical examination of hearing', 'Hearing impairment', 'Tinnitus', 'Psychosocial aspects of hearing loss']],
    ['Bones and limbs', ['Bone physiology', 'Anatomy of the limbs', 'Back anatomy', 'Fractures', 'Osteoporosis', 'Bone infection']],
  ];
  const at = new Map();
  CHAINS.forEach(([name, subs], c) => subs.forEach((s, i) => at.set(s.toLowerCase(), { chain: name, n: c * 100 + i })));
  /* Where a subtheme comes; one not in the list goes last, under its own topic. */
  const place = (topic, subtheme) => at.get(String(subtheme || '').toLowerCase()) || { chain: topic || 'Not sorted yet', n: 1e6 };
  const weekOf = id => { const m = /^(?:lo|hist|mini|anat|recap)-(\d+)/.exec(id || ''); return m ? +m[1] : 0; };
  const kindOf = id => /^hist/.test(id) ? 'Histology' : /^mini/.test(id) ? 'Mini cases' : /^(anat|recap)/.test(id) ? 'Anatomy lists' : 'Mixed review';
  /* Sections [{ name, rows }]. units: [{ key, text, week, topic, subtheme, ids, known }]; days: the saved plan.
     regionOf(id): the anatomy topic of a lab row ("anat-21-perineum": "Pelvis, perineum and reproductive"), so by topic
     and in learning order a region's weeks are one section (the pelvis weeks in one go); '' for other work. */
  function views(view, units, days, regionOf = () => '') {
    const when = new Map(), other = new Map();
    for (const d of days) for (const i of d.items || []) {
      if ((i.los || []).length) { for (const id of i.los) if (!when.has(id)) when.set(id, d.date); continue; }
      const id = String(i.id || '').split('+')[0]; if (!id) continue;
      const o = other.get(id);
      if (o) { o.minutes += i.minutes || 0; o.done = o.done && !!i.done; } else other.set(id, { id, title: i.title, link: i.link, minutes: i.minutes || 0, done: !!i.done, date: d.date, tick: !!i.tick });
    }
    const los = units.map(u => ({ ...u, lo: true, title: u.text, link: '#/lo/' + encodeURIComponent(u.key), done: !!u.known, date: u.ids.map(i => when.get(i)).filter(Boolean).sort()[0] || '' }));
    const extra = [...other.values()], out = new Map(), add = (name, n, row) => { if (!out.has(name)) out.set(name, { name, n, rows: [] }); const s = out.get(name); s.n = Math.min(s.n, n); s.rows.push(row); };
    const KIND = ['anat', 'hist', 'mini', 'recap', 'mixed'], rank = x => x.lo ? (/anatomy/.test(x.area || '') ? 1 : 0) : 2 + KIND.findIndex(k => x.id.startsWith(k));
    if (view === 'week') {
      for (const u of los) add(u.week ? 'Week ' + u.week : 'No week', u.week || 99, u);
      for (const x of extra) { const w = weekOf(x.id); add(w ? 'Week ' + w : 'Last', w || 999, x); }
      for (const s of out.values()) s.rows.sort((a, b) => rank(a) - rank(b));
    } else {
      const names = [...new Set(los.map(u => u.topic || 'Not sorted yet'))].sort((a, b) => a === 'Not sorted yet' ? 1 : b === 'Not sorted yet' ? -1 : a.localeCompare(b));
      for (const u of los) {
        if (view === 'topic') add(u.topic || 'Not sorted yet', names.indexOf(u.topic || 'Not sorted yet'), u);
        else { const p = place(u.topic, u.subtheme); u.n = p.n; add(p.chain, p.n, u); }
      }
      for (const s of out.values()) s.rows.sort((a, b) => view === 'topic' ? (a.subtheme || '').localeCompare(b.subtheme || '') || a.week - b.week : a.n - b.n || a.week - b.week);
      const regions = [];
      for (const x of extra) {
        const r = /^(anat|recap)-/.test(x.id) ? regionOf(x.id) : '';
        if (r && !regions.includes(r)) regions.push(r);
        if (r) add('Anatomy: ' + r, 2e6 + regions.indexOf(r) / 100, x); else add(kindOf(x.id), 2e6 + 1 + ['Anatomy lists', 'Histology', 'Mini cases', 'Mixed review'].indexOf(kindOf(x.id)), x);
      }
      for (const s of out.values()) if (s.name.startsWith('Anatomy: ')) s.rows.sort((a, b) => weekOf(a.id) - weekOf(b.id) || (a.id < b.id ? -1 : 1));
    }
    return [...out.values()].sort((a, b) => a.n - b.n);
  }
  /* Every part of one piece of work shares its base id: "lo-pharm-1+2" is part 2 of "lo-pharm-1". */
  const base = id => String(id || '').split('+')[0];
  /* A piece of work in the plan, by base id: its first part, with the LOs of every part. */
  function find(days, id) {
    const parts = []; for (const d of days || []) for (const i of d.items || []) if (i.id && base(i.id) === base(id)) parts.push({ ...i, date: d.date });
    if (!parts.length) return null;
    const open = parts.find(p => !p.done) || parts[0];
    return { ...open, id: base(id), los: [...new Set(parts.flatMap(p => p.los || []))], minutes: parts.reduce((n, p) => n + (Number(p.minutes) || 0), 0), done: parts.every(p => p.done) };
  }
  /* Where a plan row opens: a group of LOs opens a page of only those LOs; other work its own list. */
  const link = i => (i.los || []).length ? '#/plan/' + encodeURIComponent(base(i.id)) : /^#\/[a-z/0-9-]+$/.test(i.link || '') ? i.link : '';
  /* A plan id's lab list: "anat-21-eye" is { kind: 'anat', week: 21, part: 'eye' }; a whole week has part ''. */
  function labId(id) {
    const m = /^(anat|recap|hist|mini)-(\d+)(?:-([a-z]+))?$/.exec(base(id)); return m ? { kind: m[1], week: +m[2], part: m[3] || '' } : null;
  }
  /* What makes two structures the same across weeks (Atticus's StudyPlanner.copyKey): the name in lower case, words
     only, a plural's ending off, brackets out; a name that is only a part ("Head", "Superficial") keeps its heading. */
  const GENERIC = new Set(['head', 'body', 'neck', 'shaft', 'base', 'apex', 'superficial', 'deep', 'anterior', 'posterior', 'medial', 'lateral',
    'superior', 'inferior', 'roof', 'floor', 'wall', 'border', 'content', 'branch', 'nerve', 'artery', 'vein', 'muscle', 'intrinsic', 'extrinsic']);
  function copyKey(t, head = '') {
    const norm = x => { let k = String(x || '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim(); if (/(ch|sh|x|ss)es$/.test(k)) k = k.slice(0, -2); else if (/s$/.test(k) && !/ss$/.test(k)) k = k.slice(0, -1); return k; };
    const k = norm(t);
    return k.length < 4 || GENERIC.has(k) ? norm(head) + ' | ' + k : k;
  }
  /* Finished, from the page's own data (no Atticus, no Claude): an anatomy or histology list once every structure has
     both Identify and Function ticked; mini cases once every question is right. */
  function listDone(doc, ticks, part = '') {
    const ids = ((doc && doc.lists) || []).filter(g => !part || g.part === part).flatMap(g => (g.items || []).map(i => i.id)).filter(Boolean);
    const see = (ticks && ticks.see) || {}, fn = (ticks && ticks.fn) || {};
    return ids.length > 0 && ids.every(id => see[id] && fn[id]);
  }
  function miniDone(doc, ans) {
    const qs = ((doc && doc.cases) || []).flatMap(c => (c.questions || []).map(q => q.id)).filter(Boolean), a = (ans && ans.a) || {};
    return qs.length > 0 && qs.every(id => a[id] && a[id].s === 'right');
  }
  /* Moves made on the page, shown at once: every part not done goes to its new day, as Atticus does when it gets them
     (within a minute while it runs). A later move of the same work wins. Moved rows get pending: true. */
  function moved(days, moves, today) {
    const to = new Map((moves || []).filter(m => m && m.id && m.to && m.to >= today).map(m => [m.id, m.to]));
    if (!to.size) return days;
    const out = days.map(d => ({ ...d, items: [] })), go = [];
    days.forEach((d, n) => { for (const i of d.items || []) { const t = to.get(base(i.id)); if (t && !i.done && t !== d.date) go.push([t, { ...i, pending: true }]); else out[n].items.push(i); } });
    for (const [t, i] of go) { let d = out.find(x => x.date === t); if (!d) { d = { date: t, items: [] }; out.push(d); } d.items.push(i); }
    return out.sort((a, b) => a.date < b.date ? -1 : 1);
  }
  /* A day with more left than it has time for (15 minutes over is fine, as in the planner): the time it has, else null.
     budget: its study time; today: also the minutes left before the day ends. */
  function room(left, budget, todayLeft) {
    const r = Math.min(budget == null ? Infinity : budget, todayLeft == null ? Infinity : Math.max(0, todayLeft));
    return r !== Infinity && left > r + 15 ? r : null;
  }
  root.MeshPlan = { views, place, CHAINS, base, find, link, listDone, miniDone, moved, room, labId, copyKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MeshPlan;
})(typeof window !== 'undefined' ? window : globalThis);
