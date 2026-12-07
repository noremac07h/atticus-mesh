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
      flush();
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

  /* ---------- Offline copy (IndexedDB) ----------
     Every doc read or written is also kept on this device, so the notes open
     without a connection; changes made offline wait in a queue and are saved
     when the connection is back (each replaces the doc as it was changed here). */
  const KEEP = path => !/^(meshai|relay)\//.test(path);
  const offlineErr = e => !navigator.onLine || /failed to fetch|networkerror|load failed|network request failed|internet connection/i.test(String((e && (e.message || e)) || ""));
  const IDB = (() => {
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((res, rej) => {
      const r = indexedDB.open("studymesh", 1);
      r.onupgradeneeded = () => { r.result.createObjectStore("docs"); r.result.createObjectStore("queue", { autoIncrement: true }); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }).catch(() => null));
    const done = t => new Promise(res => { t.oncomplete = () => res(true); t.onerror = t.onabort = () => res(false); });
    const key = path => uid + "|" + path;
    return {
      async put(path, v) { const db = await open(); if (!db || !KEEP(path)) return; const t = db.transaction("docs", "readwrite"); t.objectStore("docs").put(v, key(path)); return done(t); },
      async del(path) { const db = await open(); if (!db) return; const t = db.transaction("docs", "readwrite"); t.objectStore("docs").delete(key(path)); return done(t); },
      async get(path) { const db = await open(); if (!db) return undefined; return new Promise(res => { const r = db.transaction("docs").objectStore("docs").get(key(path)); r.onsuccess = () => res(r.result); r.onerror = () => res(undefined); }); },
      async coll(coll) {
        const db = await open(); if (!db) return null;
        const lo = key(coll + "/"), out = [];
        return new Promise(res => {
          const r = db.transaction("docs").objectStore("docs").openCursor(IDBKeyRange.bound(lo, lo + "\uffff"));
          r.onsuccess = () => { const c = r.result; if (!c) return res(out); const path = c.key.slice(uid.length + 1); if (parentOf(path) === coll) out.push([path, c.value]); c.continue(); };
          r.onerror = () => res(null);
        });
      },
      async replaceColl(coll, rows) {
        const db = await open(); if (!db || !KEEP(coll + "/")) return;
        const lo = key(coll + "/"), t = db.transaction("docs", "readwrite"), st = t.objectStore("docs"), keep = new Set(rows.map(r => key(r.path)));
        const r = st.openCursor(IDBKeyRange.bound(lo, lo + "\uffff"));
        r.onsuccess = () => { const c = r.result; if (!c) { rows.forEach(x => st.put({ data: x.data, version: x.version || 1 }, key(x.path))); return; } if (!keep.has(c.key) && parentOf(c.key.slice(uid.length + 1)) === coll) c.delete(); c.continue(); };
        return done(t);
      },
      async queue(op) { const db = await open(); if (!db) return false; const t = db.transaction("queue", "readwrite"); t.objectStore("queue").add({ uid, ...op }); return done(t); },
      async queued() {
        const db = await open(); if (!db) return [];
        return new Promise(res => { const out = [], r = db.transaction("queue").objectStore("queue").openCursor(); r.onsuccess = () => { const c = r.result; if (!c) return res(out); if (c.value.uid === uid) out.push([c.key, c.value]); c.continue(); }; r.onerror = () => res([]); });
      },
      async unqueue(k) { const db = await open(); if (!db) return; const t = db.transaction("queue", "readwrite"); t.objectStore("queue").delete(k); return done(t); },
    };
  })();
  let offline = false, pendingSaves = 0;
  function showOffline() {
    let el = document.getElementById("sm-offline");
    const on = offline || pendingSaves > 0;
    if (!on) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("div"); el.id = "sm-offline"; el.setAttribute("role", "status");
      el.style.cssText = "position:fixed;left:12px;bottom:calc(70px + env(safe-area-inset-bottom,0px));z-index:60;background:var(--flag-bg,#fcefd9);color:var(--flag,#b45309);border-radius:999px;padding:5px 12px;font:500 12.5px var(--f-body,system-ui);box-shadow:var(--shadow,0 4px 14px rgba(0,0,0,.15))";
      document.body.appendChild(el); }
    el.textContent = offline ? (pendingSaves ? `Offline: ${pendingSaves} change${pendingSaves === 1 ? "" : "s"} will save when you're back online` : "Offline: showing the copy on this device") : `Saving ${pendingSaves} change${pendingSaves === 1 ? "" : "s"} made offline…`;
  }

  async function loadCollection(coll) {
    const prefix = coll + "/";
    let from = 0;
    const step = 1000, rows = [], before = [...cache.keys()].filter(path => parentOf(path) === coll);
    try {
      for (;;) {
        const r = await sb.from("docs").select("path,data,version").like("path", prefix + "%").range(from, from + step - 1);
        if (r.error) throw err("unavailable", r.error.message);
        for (const row of r.data) if (parentOf(row.path) === coll) { cache.set(row.path, { data: row.data, version: row.version || 1 }); rows.push(row); }
        if (r.data.length < step) break;
        from += step;
      }
      // Gone from the store (deleted while the live channel was down): gone here too. One written during the read stays.
      const have = new Set(rows.map(x => x.path));
      for (const path of before) if (!have.has(path)) cache.delete(path);
      IDB.replaceColl(coll, rows).catch(() => {});
    } catch (e) {
      const saved = offlineErr(e) ? await IDB.coll(coll) : null;
      if (!saved) throw e;
      for (const [path, v] of saved) if (!cache.has(path)) cache.set(path, v);
      offline = true; showOffline();
    }
    loadedColls.add(coll);
  }
  async function loadDoc(path) {
    const r = await sb.from("docs").select("data,version").eq("path", path).maybeSingle();
    if (r.error) {
      const v = offlineErr(r.error) && KEEP(path) ? await IDB.get(path) : undefined;
      if (v === undefined && !(offlineErr(r.error) && KEEP(path))) throw err("unavailable", r.error.message);
      if (v) cache.set(path, v);
      offline = true; showOffline(); return;
    }
    if (r.data) { cache.set(path, { data: r.data.data, version: r.data.version || 1 }); IDB.put(path, cache.get(path)).catch(() => {}); }
    else { cache.delete(path); IDB.del(path).catch(() => {}); }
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

  /* A write: straight to the store, or, without a connection, onto this
     device and into the queue (meshai/relay requests need the network). */
  async function write(path, fn) {
    try { return await netWrite(path, fn); }
    catch (e) {
      if (!offlineErr(e) || !KEEP(path)) throw e;
      const cur = cache.get(path), data = fn(cur ? clone(cur.data) : null);
      if (data === undefined) { cache.delete(path); IDB.del(path).catch(() => {}); await IDB.queue({ path, del: true }); }
      else { cache.set(path, { data, version: cur ? cur.version : 1 }); IDB.put(path, cache.get(path)).catch(() => {}); await IDB.queue({ path, data }); }
      offline = true; pendingSaves++; showOffline(); changed(path);
    }
  }
  let flushing = false;
  async function flush() {
    if (flushing || !uid) return; flushing = true;
    try {
      const q = await IDB.queued(); pendingSaves = q.length;
      for (const [k, op] of q) {
        try { await netWrite(op.path, () => op.del ? undefined : clone(op.data)); await IDB.unqueue(k); pendingSaves--; }
        catch (e) { if (offlineErr(e)) { offline = true; break; } await IDB.unqueue(k); pendingSaves--; }
      }
      if (!pendingSaves && navigator.onLine) {
        const wasOffline = offline; offline = false;
        if (wasOffline) for (const coll of [...loadedColls]) loadCollection(coll).then(() => (collWatchers.get(coll) || []).forEach(fn => fn())).catch(() => {});
      }
    } finally { flushing = false; showOffline(); }
  }
  addEventListener("online", () => flush());
  addEventListener("offline", () => { offline = true; showOffline(); });
  setInterval(() => { if (navigator.onLine && (offline || pendingSaves)) flush(); }, 30000);

  /* Write with the same optimistic versioning Atticus and the Cookbook use. */
  async function netWrite(path, fn, tries = 0) {
    const res = await sb.from("docs").select("data,version").eq("path", path).maybeSingle();
    if (res.error) throw err("unavailable", res.error.message);
    const row = res.data;
    const data = fn(row ? clone(row.data || {}) : null);
    if (data === undefined) {                       // delete
      if (!row) return;
      const d = await sb.from("docs").delete().eq("path", path).select("path");
      if (d.error) throw err("unavailable", d.error.message);
      cache.delete(path); IDB.del(path).catch(() => {}); changed(path); return;
    }
    const w = row
      ? await sb.from("docs").update({ data, version: (row.version || 1) + 1 }).eq("path", path).eq("version", row.version || 1).select("path,version")
      : await sb.from("docs").insert({ user_id: uid, path, data, version: 1 }).select("path,version");
    const lost = w.error ? (!row && w.error.code === "23505") : (!w.data || !w.data.length);
    if (w.error && !lost) throw err(/quota|too large/i.test(w.error.message) ? "quota_exceeded" : "unavailable", w.error.message);
    if (lost) { if (tries >= 4) throw err("unavailable", "kept changing"); return netWrite(path, fn, tries + 1); }
    cache.set(path, { data, version: w.data[0].version || 1 });
    IDB.put(path, cache.get(path)).catch(() => {});
    changed(path);
  }

  /* Live: other devices (and Atticus) change docs too. The channel drops now and then (background tab, sleep, a
     network change) and what changed meanwhile isn't sent again: live.js rejoins it, and everything the page is
     showing is read again after a rejoin, when the page comes back on screen or online, or after a sleep. */
  let live = false, joins = 0;
  function startLive() {
    if (live) return; live = true;
    window.MeshLive.keep({
      join: onStatus => sb.channel("mesh-" + uid + "-" + (++joins))
        .on("postgres_changes", { event: "*", schema: "public", table: "docs", filter: "user_id=eq." + uid }, p => {
          const path = (p.new && p.new.path) || (p.old && p.old.path);
          if (!path || !/^(mesh|palace|meshai)\//.test(path)) return;
          if (p.eventType === "DELETE") { cache.delete(path); IDB.del(path).catch(() => {}); }
          else { cache.set(path, { data: p.new.data, version: p.new.version || 1 }); IDB.put(path, cache.get(path)).catch(() => {}); }
          changed(path);
        }).subscribe(onStatus),
      leave: ch => sb.removeChannel(ch),
      catchUp,
    });
    window.MeshLive.wake({ catchUp });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") catchUp("shown"); });
    addEventListener("online", () => catchUp("online"));
  }
  // Read again what the page shows: watched collections and docs. At most every 15 s unless the channel came back.
  let caughtAt = 0, catching = false;
  async function catchUp(why) {
    if (!uid || catching || pendingSaves || (why !== "reconnected" && Date.now() - caughtAt < 15000)) return;
    catching = true; caughtAt = Date.now();
    try {
      for (const [coll, fns] of [...collWatchers]) if (fns.size && loadedColls.has(coll)) await refreshColl(coll).catch(() => {});
      for (const [path, fns] of [...docWatchers]) if (fns.size) await loadDoc(path).then(() => fns.forEach(fn => fn())).catch(() => {});
    } finally { catching = false; }
  }
  async function refreshColl(coll) { await loadCollection(coll); (collWatchers.get(coll) || []).forEach(fn => fn()); }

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
      // fn changes the newest copy on the server (read and written as one versioned step), so a change Atticus made
      // a second ago is kept: only what fn touches changes.
      async change(fn) { await connect(); return write(path, old => { const out = old ? clone(old) : {}; fn(out); return out; }); },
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
      // Read it again now (a backstop while waiting on Atticus), and tell whoever watches it.
      async refresh() { await connect(); return refreshColl(coll); },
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

  /* ---------- Photos ----------
     Each photo has a doc "mesh/photos/<id>": { storage: "<uid>/<id>.webp" }
     for a file in the private "mesh-photos" Storage bucket, or (older photos,
     Atticus's, and whenever the bucket isn't set up) { url: <data URL> }.
     Each is read only when something shows or fetches it, and every upload
     is shrunk first (long side 1800 px, WebP). */
  const PHOTO_PATH = "mesh/photos", BUCKET = "mesh-photos";
  async function photoURL(doc) {
    if (!doc) return null;
    if (doc.url) return doc.url;
    if (doc.storage) { const r = await sb.storage.from(BUCKET).download(doc.storage); return r.error || !r.data ? null : URL.createObjectURL(r.data); }
    return null;
  }
  const photos = {};                 // id -> data URL
  const photoLoads = {};             // id -> Promise<data URL | null>
  const BLANK = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
  const blobId = u => { const m = /\/_blob\/([0-9a-f]{32})/.exec(String(u)); return m ? m[1] : null; };
  function photoData(id) {
    if (photos[id]) return Promise.resolve(photos[id]);
    if (!photoLoads[id]) photoLoads[id] = connect().then(() => loadDoc(PHOTO_PATH + "/" + id)).then(async () => {
      const v = cache.get(PHOTO_PATH + "/" + id), url = await photoURL(v && v.data);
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
      const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
      const meta = { type: blob.type || "image/webp", size: blob.size, at: new Date().toISOString() };
      const ext = (meta.type.split("/")[1] || "webp").replace(/[^a-z0-9]/g, "");
      const file = `${uid}/${id}.${ext}`;
      const up = navigator.onLine ? await sb.storage.from(BUCKET).upload(file, blob, { contentType: meta.type, upsert: false }).catch(e => ({ error: e })) : { error: true };
      if (!up.error) {
        await write(PHOTO_PATH + "/" + id, () => ({ storage: file, ...meta }));
        photos[id] = URL.createObjectURL(blob);
      } else { // no bucket yet, or offline: kept in the doc as before
        const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
        await write(PHOTO_PATH + "/" + id, () => ({ url, ...meta }));
        photos[id] = url;
      }
      return { id, url: "/_blob/" + id };
    },
    async delete(id) {
      await connect();
      const v = cache.get(PHOTO_PATH + "/" + id);
      if (v && v.data && v.data.storage) await sb.storage.from(BUCKET).remove([v.data.storage]).catch(() => {});
      await write(PHOTO_PATH + "/" + id, () => undefined); delete photos[id]; delete photoLoads[id];
    }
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
