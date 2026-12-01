/* Study Mesh off claude.ai.
   The page was written for claude.ai's artifact runtime (window.claude.use:
   db, user, sample, downloads, assets, mcp). This file provides the same
   calls on top of the private Supabase store shared with the Habit Tracker,
   Cookbook and Atticus, so the page itself is unchanged apart from photos.

   Paths: the page uses "data/users/<id>/mesh/concepts/<doc>" and
   "data/users/<id>/palace/...". They're stored as docs "mesh/concepts/<doc>"
   and "palace/..." (the user is implied by the login; RLS keeps rows private).

   AI (sample.json) runs through Atticus on the Mac, on the Claude Pro plan:
   a request is written to "meshai/<id>", Atticus answers in the same doc,
   and the answer arrives over the live channel (with a slow check as a
   backstop). If Atticus's heartbeat (relay/mac) is stale, the call fails
   at once with code "unavailable" instead of waiting.
   While the page is open it renews "relay/mesh" {until} every minute, so
   Atticus checks for requests every 2 s then and rarely otherwise. */
(function () {
  const URL_ = "https://xrasggsdzoqgcwfgscit.supabase.co";
  const KEY = "sb_publishable_Gtf86roiVHDBGRvqp2xsrg_FtwlFCEI";
  const sb = window.supabase.createClient(URL_, KEY, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: "habit-tracker-auth" }
  });
  const USER_PREFIX = /^data\/users\/[^/]+\//;
  const toPath = p => String(p).replace(USER_PREFIX, "");
  const err = (code, message) => Object.assign(new Error(message || code), { code });
  const clone = v => JSON.parse(JSON.stringify(v));
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

  let uid = null;
  let ready = null;

  /* ---------- Sign in (same account as the Habit Tracker) ---------- */
  function askToSignIn() {
    return new Promise(resolve => {
      const wrap = document.createElement("div");
      wrap.style.cssText = "position:fixed;inset:0;z-index:999;display:grid;place-items:center;background:var(--bg,#e9eef1);font-family:var(--f-body,system-ui)";
      wrap.innerHTML = '<form style="background:var(--panel,#fff);color:var(--ink,#16222e);border:1px solid var(--line,#d0d9e0);border-radius:12px;padding:22px;width:min(320px,calc(100vw - 32px));display:flex;flex-direction:column;gap:10px">' +
        '<h2 style="margin:0;font-family:var(--f-display,Georgia);font-size:22px">Study Mesh</h2>' +
        '<p style="margin:0;font-size:13px;color:var(--ink-2,#475867)">Sign in with your Habit Tracker account.</p>' +
        '<input type="email" id="sm-email" autocomplete="username" placeholder="Email" required style="padding:9px;border-radius:8px;border:1px solid var(--line,#d0d9e0);font:inherit">' +
        '<input type="password" id="sm-pass" autocomplete="current-password" placeholder="Password" required style="padding:9px;border-radius:8px;border:1px solid var(--line,#d0d9e0);font:inherit">' +
        '<button type="submit" style="padding:10px;border:0;border-radius:8px;background:var(--ink,#16222e);color:var(--panel,#fff);font-weight:600">Sign in</button>' +
        '<div id="sm-msg" style="font-size:12.5px;color:var(--bad,#b42318)"></div></form>';
      document.body.appendChild(wrap);
      wrap.querySelector("form").addEventListener("submit", e => {
        e.preventDefault();
        const msg = wrap.querySelector("#sm-msg");
        msg.textContent = "Signing in…";
        sb.auth.signInWithPassword({ email: wrap.querySelector("#sm-email").value.trim(), password: wrap.querySelector("#sm-pass").value })
          .then(r => { if (r.error) { msg.textContent = "That didn't work: " + r.error.message; return; } wrap.remove(); resolve(r.data.session); });
      });
    });
  }
  function connect() {
    if (!ready) ready = (async () => {
      const r = await sb.auth.getSession();
      const session = (r.data && r.data.session) || await askToSignIn();
      uid = session.user.id;
      startLive();
      startPresence();
      return uid;
    })();
    return ready;
  }

  /* ---------- Store: docs table, cached per path ---------- */
  const cache = new Map();          // path -> { data, version }
  const collWatchers = new Map();   // collection path -> Set(fn)
  const docWatchers = new Map();    // doc path -> Set(fn)
  const loadedColls = new Set();

  const parentOf = path => path.slice(0, path.lastIndexOf("/"));
  const idOf = path => path.slice(path.lastIndexOf("/") + 1);

  async function loadCollection(coll) {
    const prefix = coll + "/";
    let from = 0;
    const step = 1000;
    for (;;) {
      const r = await sb.from("docs").select("path,data,version").like("path", prefix + "%").range(from, from + step - 1);
      if (r.error) throw err("unavailable", r.error.message);
      for (const row of r.data) if (parentOf(row.path) === coll) cache.set(row.path, { data: row.data, version: row.version || 1 });
      if (r.data.length < step) break;
      from += step;
    }
    loadedColls.add(coll);
  }
  async function loadDoc(path) {
    const r = await sb.from("docs").select("data,version").eq("path", path).maybeSingle();
    if (r.error) throw err("unavailable", r.error.message);
    if (r.data) cache.set(path, { data: r.data.data, version: r.data.version || 1 }); else cache.delete(path);
  }

  function collSnapshot(coll) {
    const docs = [];
    for (const [path, v] of cache) if (parentOf(path) === coll) docs.push({ id: idOf(path), exists: true, data: () => clone(v.data) });
    return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false } };
  }
  function docSnapshot(path) {
    const v = cache.get(path);
    return { id: idOf(path), exists: !!v, data: () => (v ? clone(v.data) : undefined), metadata: { fromCache: false } };
  }
  function changed(path) {
    const coll = parentOf(path);
    (collWatchers.get(coll) || []).forEach(fn => fn());
    (docWatchers.get(path) || []).forEach(fn => fn());
  }

  /* Write with the same optimistic versioning Atticus and the Cookbook use. */
  async function write(path, fn, tries = 0) {
    const res = await sb.from("docs").select("data,version").eq("path", path).maybeSingle();
    if (res.error) throw err("unavailable", res.error.message);
    const row = res.data;
    const data = fn(row ? clone(row.data || {}) : null);
    if (data === undefined) {                       // delete
      if (!row) return;
      const d = await sb.from("docs").delete().eq("path", path).select("path");
      if (d.error) throw err("unavailable", d.error.message);
      cache.delete(path); changed(path); return;
    }
    const w = row
      ? await sb.from("docs").update({ data, version: (row.version || 1) + 1 }).eq("path", path).eq("version", row.version || 1).select("path,version")
      : await sb.from("docs").insert({ user_id: uid, path, data, version: 1 }).select("path,version");
    const lost = w.error ? (!row && w.error.code === "23505") : (!w.data || !w.data.length);
    if (w.error && !lost) throw err(/quota|too large/i.test(w.error.message) ? "quota_exceeded" : "unavailable", w.error.message);
    if (lost) { if (tries >= 4) throw err("unavailable", "kept changing"); return write(path, fn, tries + 1); }
    cache.set(path, { data, version: w.data[0].version || 1 });
    changed(path);
  }

  /* Live: other devices (and Atticus) change docs too. */
  let live = false;
  function startLive() {
    if (live) return; live = true;
    sb.channel("mesh-" + uid)
      .on("postgres_changes", { event: "*", schema: "public", table: "docs", filter: "user_id=eq." + uid }, p => {
        const path = (p.new && p.new.path) || (p.old && p.old.path);
        if (!path || !/^(mesh|palace|meshai)\//.test(path)) return;
        if (p.eventType === "DELETE") cache.delete(path);
        else cache.set(path, { data: p.new.data, version: p.new.version || 1 });
        changed(path);
      }).subscribe();
  }

  /* Tell Atticus the page is open (only while it's on screen). */
  let presenceTimer = null;
  function startPresence() {
    const ping = () => {
      if (document.visibilityState !== "visible") return;
      const until = new Date(Date.now() + 2 * 60 * 1000).toISOString();
      write("relay/mesh", () => ({ until })).catch(() => {});
    };
    ping();
    if (!presenceTimer) presenceTimer = setInterval(ping, 60 * 1000);
    document.addEventListener("visibilitychange", ping);
  }

  function docRef(rawPath) {
    const path = toPath(rawPath);
    return {
      id: idOf(path),
      path,
      collection: name => collRef(path + "/" + name),
      async get() { await connect(); await loadDoc(path); return docSnapshot(path); },
      async set(data) { await connect(); return write(path, () => clone(data)); },
      async update(data) {
        await connect();
        return write(path, old => {
          if (!old) throw err("not-found", "No document to update");
          const out = { ...old };
          for (const [k, v] of Object.entries(data)) { if (v && v.__delete__ === true) delete out[k]; else out[k] = clone(v); }
          return out;
        });
      },
      async delete() { await connect(); return write(path, () => undefined); },
      onSnapshot(next, onErr) {
        let on = true;
        const fire = () => { if (on) next(docSnapshot(path)); };
        if (!docWatchers.has(path)) docWatchers.set(path, new Set());
        docWatchers.get(path).add(fire);
        connect().then(() => loadDoc(path)).then(fire, e => onErr && onErr(e));
        return () => { on = false; docWatchers.get(path).delete(fire); };
      }
    };
  }
  function collRef(rawPath) {
    const coll = toPath(rawPath);
    return {
      path: coll,
      doc: id => docRef(coll + "/" + (id || newId())),
      onSnapshot(next, onErr) {
        let on = true;
        const fire = () => { if (on && loadedColls.has(coll)) next(collSnapshot(coll)); };
        if (!collWatchers.has(coll)) collWatchers.set(coll, new Set());
        collWatchers.get(coll).add(fire);
        connect().then(() => loadedColls.has(coll) ? null : loadCollection(coll)).then(fire, e => onErr && onErr(e));
        return () => { on = false; collWatchers.get(coll).delete(fire); };
      }
    };
  }
  const db = { doc: docRef, collection: collRef };

  /* ---------- Photos: docs "mesh/photos/<id>" holding a data URL ----------
     Each photo is read only when something shows or fetches it (not all at
     start), and every upload is shrunk first (long side 1800 px, WebP). */
  const PHOTO_PATH = "mesh/photos";
  const photos = {};                 // id -> data URL
  const photoLoads = {};             // id -> Promise<data URL | null>
  const BLANK = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
  const blobId = u => { const m = /\/_blob\/([0-9a-f]{32})/.exec(String(u)); return m ? m[1] : null; };
  function photoData(id) {
    if (photos[id]) return Promise.resolve(photos[id]);
    if (!photoLoads[id]) photoLoads[id] = connect().then(() => loadDoc(PHOTO_PATH + "/" + id)).then(() => {
      const v = cache.get(PHOTO_PATH + "/" + id), url = v && v.data && v.data.url;
      if (url) {
        photos[id] = url;
        document.querySelectorAll(`img[data-photo="${id}"]`).forEach(img => { img.src = url; });
      }
      return url || null;
    }).catch(() => { delete photoLoads[id]; return null; });
    return photoLoads[id];
  }
  /* <img src> for a photo id (sync; filled in once it loads). */
  window.__photoSrc = id => photos[id] || (photoData(id), BLANK);
  window.__photoURL = u => { const id = blobId(u); return id && photos[id] ? photos[id] : u; };
  /* fetch() of an old "/_blob/<id>" URL gets the stored photo. */
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const id = blobId(typeof input === "string" ? input : input && input.url);
    if (!id) return realFetch(input, init);
    const url = await photoData(id);
    return url ? realFetch(url) : new Response(null, { status: 404 });
  };
  new MutationObserver(list => {
    for (const m of list) for (const n of m.addedNodes) {
      if (!(n instanceof Element)) continue;
      const imgs = n.matches && n.matches("img") ? [n] : [...n.querySelectorAll("img")];
      for (const img of imgs) { const id = blobId(img.getAttribute("src")); if (id) { img.dataset.photo = id; img.src = window.__photoSrc(id); } }
    }
  }).observe(document.documentElement, { childList: true, subtree: true });

  async function shrink(blob) {
    if (!(blob instanceof Blob) || !/^image\//.test(blob.type) || blob.size < 300 * 1024) return blob;
    try {
      const bmp = await createImageBitmap(blob);
      const s = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      const out = await new Promise(r => c.toBlob(r, "image/webp", 0.82));
      return out && out.size < blob.size ? out : blob;
    } catch { return blob; }
  }
  const assets = {
    async upload(original) {
      await connect();
      const blob = await shrink(original);
      const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
      const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
      await write(PHOTO_PATH + "/" + id, () => ({ url, type: blob.type || "image/webp", size: blob.size, at: new Date().toISOString() }));
      photos[id] = url;
      return { id, url: "/_blob/" + id };
    },
    async delete(id) { await connect(); await write(PHOTO_PATH + "/" + id, () => undefined); delete photos[id]; delete photoLoads[id]; }
  };

  /* ---------- Downloads ---------- */
  const downloads = {
    async save({ filename, data, mimeType }) {
      const blob = data instanceof Blob ? data : new Blob([data], { type: mimeType || "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = filename || "download";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
  };

  /* ---------- AI through Atticus (Claude Pro on the Mac) ---------- */
  const AI_WAIT = 4 * 60 * 1000;     // long organises take a while
  const sample = {
    async limits() { return { images: { maxCount: 6 } }; },
    async json(prompt, opts = {}) {
      await connect();
      // Atticus posts a heartbeat every 30 s while it's running and the Mac is awake.
      let mac = null;
      try { mac = await sb.from("docs").select("data").eq("path", "relay/mac").maybeSingle(); } catch {}
      const hb = mac && mac.data && mac.data.data;
      if (!hb || hb.asleep === true || !(Date.now() - Date.parse(hb.at) < 90 * 1000)) {
        throw err("atticus_off", "Atticus isn't running on your Mac (or the Mac is asleep). Claude features run through Atticus; open it and try again.");
      }
      const id = newId(), path = "meshai/" + id;
      let images = [];
      if (opts.images && opts.images.length) {
        images = await Promise.all(opts.images.map(b => b instanceof Blob
          ? new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); })
          : b));
      }
      await write(path, () => ({ status: "pending", op: String(opts.op || "other").slice(0, 20), prompt: String(prompt), tier: opts.modelTier || "default", images, at: new Date().toISOString() }));
      const started = Date.now();
      // Wake on the live update for this doc, an abort, or every 5 s to check directly.
      let wake = null;
      const poke = () => wake && wake();
      if (!docWatchers.has(path)) docWatchers.set(path, new Set());
      docWatchers.get(path).add(poke);
      if (opts.signal) opts.signal.addEventListener("abort", poke);
      try {
        for (;;) {
          if (opts.signal && opts.signal.aborted) { write(path, () => undefined).catch(() => {}); throw Object.assign(new Error("Stopped"), { name: "AbortError", code: "cancelled" }); }
          const live = await new Promise(r => { wake = () => r(true); setTimeout(() => r(false), 5000); });
          wake = null;
          if (!live) await loadDoc(path);
          const v = cache.get(path), d = v && v.data;
          if (d && d.status === "done") { write(path, () => undefined).catch(() => {}); return d.result; }
          if (d && d.status === "error") { write(path, () => undefined).catch(() => {}); throw err(d.code || "unavailable", d.message || "Atticus couldn't do that."); }
          const picked = d && d.status === "working";
          // Nobody picked it up: Atticus isn't running (or the Mac is asleep).
          if (!picked && Date.now() - started > 45000) { write(path, () => undefined).catch(() => {}); throw err("atticus_off", "Atticus isn't answering. Claude features need Atticus running on your Mac."); }
          if (Date.now() - started > AI_WAIT) { write(path, () => undefined).catch(() => {}); throw err("too_slow", "That took too long. Try again."); }
        }
      } finally { cache.delete(path); docWatchers.get(path).delete(poke); if (opts.signal) opts.signal.removeEventListener("abort", poke); }
    }
  };

  const user = { async id() { await connect(); return uid; } };

  window.claude = {
    use(name) {
      switch (name) {
        case "db": return Promise.resolve(db);
        case "user": return Promise.resolve(user);
        case "sample": return Promise.resolve(sample);
        case "downloads": return Promise.resolve(downloads);
        case "assets": return Promise.resolve(assets);
        case "mcp": return Promise.reject(err("unavailable", "Calendar alerts come from Atticus here."));
        default: return Promise.reject(err("unavailable", name + " isn't available here"));
      }
    }
  };
  window.__mesh = { sb, connect, photoData };
})();
