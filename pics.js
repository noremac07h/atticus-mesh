/* Pictures beside the words they explain. One document per card, "mesh/pics/<card id>",
   apart from the notes (written by Atticus's MeshPictures.swift; same line keys):
   { items: [{ id, section, sub, line, term, head, cur, by, locked, at, photos: [{ pid, caption, credit, url, source }] }],
     removed, seen, prev }. A line that was reworded is found again by its words. */
(function (root) {
'use strict';
const arr = x => Array.isArray(x) ? x : [];
const clean = s => {
  let t = String(s || '').replace(/\s*\[\[photo:[0-9a-f]{32}\]\]/g, '').replace(/^-\s+/, '');
  for (const p of ['[suggested] ', '[slides] ']) if (t.startsWith(p)) t = t.slice(p.length);
  return t.trim();
};
const key = (sec, sub, text) => sec + '|' + sub + '|' + text;
async function hash(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s).toLowerCase()));
  return [...new Uint8Array(b)].slice(0, 6).map(x => x.toString(16).padStart(2, '0')).join('');
}
const removedKey = async it => await hash(key(it.section, it.sub, it.line)) + '|' + String(it.term).toLowerCase();

/* Every line of a card as it's shown. */
function lines(sections) {
  const out = [];
  for (const s of arr(sections)) {
    for (const p of arr(s.points)) out.push({ section: s.title, sub: '', text: clean(p), head: false });
    for (const x of arr(s.sub)) {
      const sub = clean(x.title);
      out.push({ section: s.title, sub, text: sub, head: true });
      for (const p of arr(x.points)) out.push({ section: s.title, sub, text: clean(p), head: false });
    }
  }
  return out;
}

/* Where each picture goes now: { byLine: key -> item, bySection: title -> item }. At most one per line.
   The exact line; else a line with the same words (same section first); else the section's heading; else hidden. */
function layout(doc, sections) {
  const all = lines(sections), byLine = new Map(), bySection = new Map();
  const has = (l, it) => l.text.toLowerCase().includes(String(it.term).toLowerCase());
  const free = l => !byLine.has(key(l.section, l.sub, l.text));
  const items = arr(doc && doc.items).filter(it => it && arr(it.photos).length && it.term);
  const later = [];
  for (const it of items) {
    const l = all.find(l => l.section === it.section && l.sub === it.sub && l.text === it.line && !!l.head === !!it.head && has(l, it) && free(l));
    if (l) byLine.set(key(l.section, l.sub, l.text), it); else later.push(it);
  }
  for (const it of later) {
    const l = all.find(l => l.section === it.section && has(l, it) && free(l)) || all.find(l => has(l, it) && free(l));
    if (l) byLine.set(key(l.section, l.sub, l.text), it);
    else if (all.some(l => l.section === it.section) && !bySection.has(it.section)) bySection.set(it.section, it);
  }
  return { byLine, bySection };
}

/* One private-use character after the words, swapped for the icon once the line is HTML
   (so links inside the line aren't cut). */
const MARK = '';
function mark(text, term) {
  const i = text.toLowerCase().indexOf(String(term).toLowerCase());
  return i < 0 ? text + MARK : text.slice(0, i + term.length) + MARK + text.slice(i + term.length);
}
root.MeshPics = { clean, key, hash, removedKey, lines, layout, mark, MARK };
if (typeof document === 'undefined') return;

/* ---------- On the page ---------- */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4"/><circle cx="15.5" cy="9" r="1.3" fill="currentColor"/></svg>';
let docs = {}, env = null;
const open = new Set(), tools = new Set();       // "card|item" showing; with Replace choices showing
let ctx = null;                                  // the card being drawn: { card, byLine, bySection }
const k = (card, it) => card + '|' + it.id;
const safeURL = u => /^https:\/\//.test(u || '') ? u : '';
const icon = (card, it) => `<button class="pi" data-pic="${esc(it.id)}" data-card="${esc(card)}" aria-expanded="${open.has(k(card, it))}" aria-label="Picture: ${esc(it.term)}" title="Picture: ${esc(it.term)}">${ICON}</button>`;
function box(card, it, always) {
  if (!always && !open.has(k(card, it))) return '';
  const cur = Math.min(it.cur || 0, it.photos.length - 1), p = it.photos[cur], url = safeURL(p.url);
  const b = (act, label) => `<button data-pact="${act}">${label}</button>`;
  const alts = tools.has(k(card, it)) ? `<div class="pp-alts">${it.photos.map((q, i) => i === cur ? '' : `<button class="pp-alt" data-pact="pick" data-i="${i}" title="${esc(q.caption)}"><img src="/_blob/${esc(q.pid)}" alt="${esc(q.caption)}"></button>`).join('')}</div>
    <div class="pp-row"><input class="pp-want" maxlength="160" placeholder="What should it show?" aria-label="What the picture should show">${b('find', 'Find another')}${b('upload', 'Upload my own')}</div>` : '';
  return `<div class="pp" data-pp="${esc(it.id)}" data-card="${esc(card)}"><img class="pp-main" data-pact="full" src="/_blob/${esc(p.pid)}" alt="${esc(p.caption || it.term)}">
    <p>${esc(p.caption)}</p><p class="pp-cr">${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(p.credit)} ↗</a>` : esc(p.credit)}${p.source !== 'you' && p.credit ? ' · Added by Atticus' : ''}</p>
    <div class="pp-row">${b('tools', 'Replace')}${b('remove', 'Remove')}${it.photos.length > 1 ? b('next', `Next (${cur + 1} of ${it.photos.length})`) : ''}</div>${alts}</div>`;
}
Object.assign(root.MeshPics, {
  start(e) { env = e; },
  set(list) { docs = Object.fromEntries(list.map(d => [d.id, d])); },
  all: () => Object.values(docs),
  begin(card, sections) { const d = docs[card]; ctx = d ? { card, ...layout(d, sections) } : null; },
  end() { ctx = null; },
  /* Objective pages show pictures already open: a card's pictures by line, as "section|sub|text" -> html. */
  inline(card, sections) { const d = docs[card]; return d ? new Map([...layout(d, sections).byLine].map(([key, it]) => [key, { id: it.id, html: box(card, it, true) }])) : new Map(); },
  /* The line's picture: { text: with the mark, done(html), box } or null. */
  forLine(sec, sub, raw, text) {
    const it = ctx && ctx.byLine.get(key(sec, clean(sub), clean(raw))); if (!it) return null;
    const card = ctx.card;
    return { text: mark(text, it.term), done: html => html.replace(MARK, icon(card, it)), box: box(card, it) };
  },
  forSection(title) { const it = ctx && ctx.bySection.get(title); return it ? { icon: icon(ctx.card, it), box: box(ctx.card, it) } : { icon: '', box: '' }; }
});
const change = async (card, fn, removed) => {
  const d = docs[card]; if (!d) return;
  const { id, ...data } = d, prev = arr(data.items), next = { ...data, prev, items: fn(prev.map(x => ({ ...x }))) };
  if (removed) next.removed = [...arr(data.removed), removed];
  docs[card] = { id, ...next };
  env.repaint();
  await env.save(card, next);
};
const edit = (card, pid, fn) => change(card, items => items.map(x => x.id === pid ? { ...x, ...fn(x), by: 'you', locked: true } : x));
async function act(b) {
  const pp = b.closest('.pp'), card = pp.dataset.card, id = pp.dataset.pp, it = arr(docs[card] && docs[card].items).find(x => x.id === id);
  if (!it) return;
  const kk = k(card, it), what = b.dataset.pact, cur = Math.min(it.cur || 0, it.photos.length - 1);
  if (what === 'full') return env.full(it.photos[cur].pid);
  if (what === 'tools') { tools.has(kk) ? tools.delete(kk) : tools.add(kk); return env.repaint(); }
  if (what === 'next') return edit(card, id, () => ({ cur: (cur + 1) % it.photos.length }));
  if (what === 'pick') { tools.delete(kk); return edit(card, id, () => ({ cur: +b.dataset.i })); }
  if (what === 'remove') {
    open.delete(kk);
    await change(card, items => items.filter(x => x.id !== id), await removedKey(it));
    return env.toast('Picture removed. It won’t be added there again.');
  }
  if (what === 'upload') {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = async () => {
      if (!inp.files[0]) return;
      env.toast('Adding your picture…');
      const up = await env.upload(inp.files[0]);
      tools.delete(kk);
      await edit(card, id, x => ({ cur: 0, photos: [{ pid: up.id, caption: it.term, credit: 'Your picture', url: '', source: 'you' }, ...x.photos].slice(0, 4) }));
    };
    return inp.click();
  }
  if (what === 'find') {
    const want = (pp.querySelector('.pp-want') || {}).value || '';
    env.toast('Looking for another picture. This can take a few minutes.');
    const r = await env.ask({ card, term: id, want: want.trim() || undefined });
    env.toast((r && r.message) || 'No picture passed the checks, so nothing changed.');
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest('.pi');
  if (b) {
    e.preventDefault(); e.stopPropagation();
    const kk = b.dataset.card + '|' + b.dataset.pic;
    open.has(kk) ? open.delete(kk) : open.add(kk);
    return env.repaint();
  }
  const pp = e.target.closest('.pp'); if (!pp) return;
  e.stopPropagation();
  const a = e.target.closest('[data-pact]');
  if (a) Promise.resolve(act(a)).catch(err => env.toast((err && err.message) || 'That didn’t work. Try again.'));
}, true);
})(typeof window === 'undefined' ? globalThis : window);
