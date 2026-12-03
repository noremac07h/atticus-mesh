/* Draws an objective's diagram (boxes and arrows saved by Atticus) as SVG. Every label is escaped text. */
(function (root) {
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const W = 168, LH = 17, PAD = 10, GX = 26, GY = 50, MAX = 22;
  function wrap(t) {
    const out = ['']; for (const w of String(t).split(/\s+/)) { const last = out[out.length - 1]; if (last && (last + ' ' + w).length > MAX) out.push(w); else out[out.length - 1] = last ? last + ' ' + w : w; }
    return out;
  }
  /* The saved drawing, if it is sound: whole numbers in range, text labels. */
  function valid(d) {
    if (!d || !['steps', 'cycle', 'parts'].includes(d.kind) || !Array.isArray(d.nodes) || !Array.isArray(d.edges)) return false;
    const n = d.nodes.length, ok = i => Number.isInteger(i) && i >= 0 && i < n;
    return n >= 2 && n <= 12 && d.edges.length > 0 && d.edges.length <= 40 && d.nodes.every(t => typeof t === 'string' && t) && d.edges.every(e => e && ok(e.a) && ok(e.b) && e.a !== e.b);
  }
  /* Row of each box: one below whatever leads to it. Arrows that go back up don't count. */
  function rows(n, edges) {
    const next = Array.from({ length: n }, () => []); edges.forEach((e, i) => next[e.a].push([e.b, i]));
    const state = Array(n).fill(0), back = new Set();
    const walk = v => { state[v] = 1; for (const [b, i] of next[v]) { if (state[b] === 1) back.add(i); else if (!state[b]) walk(b); } state[v] = 2; };
    for (let v = 0; v < n; v++) if (!state[v]) walk(v);
    const row = Array(n).fill(0);
    for (let k = 0; k < n; k++) edges.forEach((e, i) => { if (!back.has(i)) row[e.b] = Math.max(row[e.b], row[e.a] + 1); });
    return { row, back };
  }
  let made = 0;
  function svg(d, missing) {
    if (!valid(d)) return '';
    const id = 'dg' + (++made), lines = d.nodes.map(wrap), hs = lines.map(l => l.length * LH + PAD * 2), box = [];
    const n = d.nodes.length; let w = 0, h = 0, side = 0, back = new Set(), row = [];
    if (d.kind === 'parts') {
      const r = rows(n, d.edges); row = r.row; back = r.back;
      const cols = []; row.forEach((c, i) => (cols[c] ||= []).push(i));
      const tall = cols.map(c => c.reduce((t, i) => t + hs[i] + 14, -14)); h = Math.max(...tall);
      cols.forEach((c, x) => { let y = (h - tall[x]) / 2; for (const i of c) { box[i] = { x: x * (W + 60), y, h: hs[i] }; y += hs[i] + 14; } });
      w = cols.length * (W + 60) - 60;
    } else if (d.kind === 'cycle') {
      const R = Math.max(130, n * 46), top = Math.max(...hs) / 2; w = 2 * R + W; h = 2 * R + top * 2;
      for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + 2 * Math.PI * i / n; box[i] = { x: R + R * Math.cos(a), y: R + top + R * Math.sin(a) - hs[i] / 2, h: hs[i] }; }
    } else {
      const r = rows(n, d.edges); row = r.row; back = r.back;
      const rs = []; row.forEach((c, i) => (rs[c] ||= []).push(i));
      w = Math.max(...rs.map(c => c.length * (W + GX) - GX));
      let y = 0; for (const c of rs) { const tall = Math.max(...c.map(i => hs[i])); let x = (w - (c.length * (W + GX) - GX)) / 2; for (const i of c) { box[i] = { x, y, h: hs[i] }; x += W + GX; } y += tall + GY; } h = y - GY;
    }
    let arrows = '', labels = '';
    d.edges.forEach((e, i) => {
      const a = box[e.a], b = box[e.b]; let p, lx, ly;
      if (d.kind === 'parts' && !back.has(i)) { const x1 = a.x + W, y1 = a.y + a.h / 2, x2 = b.x - 2, y2 = b.y + b.h / 2, m = (x1 + x2) / 2; p = `M${x1} ${y1} C${m} ${y1} ${m} ${y2} ${x2} ${y2}`; lx = m; ly = (y1 + y2) / 2; }
      else if (d.kind === 'cycle') {
        const ax = a.x + W / 2, ay = a.y + a.h / 2, bx = b.x + W / 2, by = b.y + b.h / 2, dx = bx - ax, dy = by - ay;
        const cut = (hh) => Math.min(dx ? (W / 2) / Math.abs(dx) : 9, dy ? (hh / 2) / Math.abs(dy) : 9), s = cut(a.h), t = cut(b.h);
        p = `M${ax + dx * s} ${ay + dy * s} L${bx - dx * t} ${by - dy * t}`; lx = ax + dx * (s + 1 - t) / 2; ly = ay + dy * (s + 1 - t) / 2;
      } else if (back.has(i) || row[e.b] - row[e.a] > 1) {
        side += 1; const x = w + 14 + side * 18, y1 = a.y + a.h / 2, y2 = b.y + b.h / 2; p = `M${a.x + W} ${y1} C${x} ${y1} ${x} ${y2} ${b.x + W + 2} ${y2}`; lx = x - 10; ly = (y1 + y2) / 2;
      } else { const x1 = a.x + W / 2, y1 = a.y + a.h, x2 = b.x + W / 2, y2 = b.y - 2, m = (y1 + y2) / 2; p = `M${x1} ${y1} C${x1} ${m} ${x2} ${m} ${x2} ${y2}`; lx = x1 + (x2 - x1) * .72; ly = y1 + (y2 - y1) * .6; }
      arrows += `<path class="dg-arrow" d="${p}" marker-end="url(#${id})"/>`;
      if (e.l) labels += `<text class="dg-label" x="${lx}" y="${ly + 4}" text-anchor="middle">${esc(e.l)}</text>`;
    });
    const draw = (b, ls, cls) => `<rect class="${cls}" x="${b.x}" y="${b.y}" width="${W}" height="${b.h}" rx="9"/>${ls.map((t, k) => `<text class="dg-text" x="${b.x + W / 2}" y="${b.y + PAD + 13 + k * LH}" text-anchor="middle">${esc(t)}</text>`).join('')}`;
    let body = d.nodes.map((t, i) => draw(box[i], lines[i], 'dg-box')).join('');
    const extra = side ? 20 + side * 18 + 40 : 0, gaps = (missing || []).slice(0, 8); let full = w + extra;
    if (gaps.length) {
      h += 34; body += `<text class="dg-label dg-gap" x="0" y="${h}">Missing from your notes</text>`; h += 10;
      const per = Math.max(1, Math.floor((Math.max(w, 2 * W + GX) + GX) / (W + GX)));
      for (let i = 0; i < gaps.length; i += per) { const g = gaps.slice(i, i + per).map(wrap), tall = Math.max(...g.map(l => l.length * LH + PAD * 2)); g.forEach((l, k) => { body += draw({ x: k * (W + GX), y: h, h: l.length * LH + PAD * 2 }, l, 'dg-miss'); full = Math.max(full, k * (W + GX) + W); }); h += tall + 12; }
    }
    const alt = d.edges.map(e => `${d.nodes[e.a]} to ${d.nodes[e.b]}${e.l ? ` (${e.l})` : ''}`).join('; ');
    return `<figure class="dg"><svg viewBox="-4 -4 ${Math.ceil(full + 8)} ${Math.ceil(h + 8)}" width="${Math.ceil(full + 8)}" role="img" aria-label="${esc('Diagram: ' + alt)}"><defs><marker id="${id}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path class="dg-head" d="M0 0L8 4L0 8z"/></marker></defs>${arrows}${body}${labels}</svg></figure>`;
  }
  root.MeshDraw = { svg, valid, rows, wrap };
})(typeof window !== 'undefined' ? window : globalThis);
