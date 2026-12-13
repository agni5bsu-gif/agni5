/* Agni 5.0 · shared data through Supabase.
   Every page keeps its data in the browser (localStorage) as before. This file copies the shared parts
   up to Supabase and pulls down what other phones changed, every few seconds.
   Load it before any other script on the page.

   How it saves: lists that many phones add to (entries, payment marks, questions, commentary lines,
   photos, match scores) are split into one database row per item. A phone only sends the items it
   actually changed, so two phones saving at the same moment can never wipe each other's work.

   The key below is Supabase's *publishable* key: it is meant to sit inside a website.
   Never put the secret key (sb_secret_…) in any file. */
(() => {
  const URL_ = 'https://hcdmbkrojbrwkrokcjox.supabase.co';
  const KEY_ = 'sb_publishable_lqC_dRlyIDqjBRbWjPEy1g_JquJiE_m';

  /* Which parts of each saved object are lists of separate items.
     'id field' = the item's own id; '#map' = an object whose keys are the ids; '' = the whole value is a list. */
  const COLL = {
    'agni5-demo-v2':    { entries:'code', questions:'id', anns:'id', vols:'id', results:'ev' },
    'agni5-moments-v1': { '':'id' },
    'agni5-pay-v1':     { marks:'#map' },
    'agni5-comm-v1':    { lines:'id' },
    'agni5-ctrl-v1':    { m:'#map', sched:'#map', events:'#map', extra:'id', add:'id', results:'ev', adj:'t' },
    'agni5-match-v1':   { draws:'#map', checked:'#map', published:'#map' },
    'agni5-snap-v1':    {}
  };
  const SHARED = Object.keys(COLL);
  const LOCAL_ONLY = { 'agni5-pay-v1':['cat'] };               // per-phone settings that stay on the phone
  const NEWEST_FIRST = { 'agni5-demo-v2':['entries', 'questions', 'anns', 'vols'], 'agni5-comm-v1':['lines'] };
  const SEP = '::';
  const POLL_MS = 4000;

  const LS = window.localStorage;

  /* one-time clean-up: phones that opened the old test version still hold sample people and scores.
     Clear those once so they are never uploaded as real data. Staff unlocks are kept. */
  try {
    if (LS.getItem('agni5-data-version') !== '4') {
      Object.keys(LS).filter(k => k.startsWith('agni5-') && k !== 'agni5-staff2').forEach(k => LS.removeItem(k));
      LS.setItem('agni5-data-version', '4');
    }
  } catch (e) { /* storage blocked */ }
  const setRaw = Storage.prototype.setItem;
  const H = { apikey: KEY_, Authorization: 'Bearer ' + KEY_, 'Content-Type': 'application/json' };
  const api = (path, opt = {}) => fetch(`${URL_}/rest/v1/${path}`, { ...opt, headers: { ...H, ...(opt.headers || {}) } });
  const sync = window.AGNI_SYNC = { online:false, failed:false, ready:false, onChange:[] };

  const shared = {};          // row key -> JSON of what the database holds, as far as this phone knows
  const dirty = new Set();    // saved before the first download finished: send once it has
  let seen = '';              // newest updated_at this phone has pulled

  /* ---------- helpers ---------- */
  const hashId = o => { const s = JSON.stringify(o); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return 'h' + (h >>> 0).toString(36); };
  const itemId = (item, idf) => (item && item[idf] != null && item[idf] !== '') ? String(item[idf]) : hashId(item);
  const readLocal = key => { try { return JSON.parse(LS.getItem(key)); } catch (e) { return null; } };
  const emptyOf = key => ('' in COLL[key]) ? [] : {};

  /* split one saved object into database rows: { rowKey: value } */
  function split(key, obj) {
    const spec = COLL[key], out = {};
    if (obj == null) return out;
    if ('' in spec) {
      (Array.isArray(obj) ? obj : []).forEach(it => { out[`${key}${SEP}${SEP}${itemId(it, spec[''])}`] = { v: it }; });
      return out;
    }
    const base = { ...obj };
    Object.keys(spec).forEach(f => {
      delete base[f];
      const c = obj[f]; if (c == null) return;
      if (spec[f] === '#map') Object.keys(c).forEach(id => { out[`${key}${SEP}${f}${SEP}${id}`] = { v: c[id] }; });
      else (Array.isArray(c) ? c : []).forEach(it => { out[`${key}${SEP}${f}${SEP}${itemId(it, spec[f])}`] = { v: it }; });
    });
    (LOCAL_ONLY[key] || []).forEach(f => delete base[f]);
    out[key] = base;
    return out;
  }
  const parentOf = rk => { const i = rk.indexOf(SEP); return i < 0 ? rk : rk.slice(0, i); };

  /* ---------- sending ---------- */
  const timers = {};
  function push(key) {
    if (!sync.ready) { dirty.add(key); return; }
    clearTimeout(timers[key]);
    timers[key] = setTimeout(() => send(key), 300);
  }
  function send(key) {
    const rows = split(key, readLocal(key)), out = [], before = {};
    Object.keys(rows).forEach(rk => {
      const s = JSON.stringify(rows[rk]);
      if (shared[rk] !== s) { before[rk] = shared[rk]; shared[rk] = s; out.push({ key: rk, value: rows[rk] }); }
    });
    // items this phone knew about and has since removed
    Object.keys(shared).forEach(rk => {
      if (rk !== key && parentOf(rk) === key && !(rk in rows) && shared[rk] !== 'null') { before[rk] = shared[rk]; shared[rk] = 'null'; out.push({ key: rk, value: null }); }
    });
    if (!out.length) return;
    api('agni_state?on_conflict=key', { method:'POST', headers:{ Prefer:'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(out) })
      .then(r => { if (!r.ok) throw new Error(r.status); sync.failed = false; })
      .catch(() => {
        sync.failed = true;
        Object.keys(before).forEach(rk => { if (before[rk] === undefined) delete shared[rk]; else shared[rk] = before[rk]; });
        setTimeout(() => push(key), 6000);    // try again
      });
  }
  Storage.prototype.setItem = function (k, v) {
    setRaw.call(this, k, v);
    if (this === LS && SHARED.includes(k) && !sync.applying) push(k);
  };

  /* ---------- receiving ---------- */
  function merge(rows) {
    const byKey = {};
    rows.forEach(r => {
      if (r.updated_at > seen) seen = r.updated_at;
      const parent = parentOf(r.key);
      if (!COLL[parent]) return;
      const s = JSON.stringify(r.value);
      if (shared[r.key] === s) return;               // nothing new (often our own save coming back)
      shared[r.key] = s;
      (byKey[parent] = byKey[parent] || []).push(r);
    });
    const changed = [];
    Object.keys(byKey).forEach(key => {
      const spec = COLL[key], before = LS.getItem(key);
      let obj = readLocal(key); if (obj == null || typeof obj !== 'object') obj = emptyOf(key);
      byKey[key].forEach(r => {
        if (r.key === key) {                         // the plain fields
          if (Array.isArray(obj) || !r.value) return;
          const keep = {}; [...Object.keys(spec), ...(LOCAL_ONLY[key] || [])].forEach(f => { if (f in obj) keep[f] = obj[f]; });
          const base = { ...r.value }; Object.keys(spec).forEach(f => delete base[f]);
          obj = { ...base, ...keep };
          if (key === 'agni5-snap-v1') obj = { ...r.value };
          return;
        }
        const rest = r.key.slice(key.length + SEP.length), j = rest.indexOf(SEP);
        const f = rest.slice(0, j), id = rest.slice(j + SEP.length), idf = spec[f];
        if (idf === undefined) return;
        const gone = r.value == null, val = gone ? null : r.value.v;
        if (idf === '#map') {
          const c = obj[f] = (obj[f] && typeof obj[f] === 'object') ? obj[f] : {};
          if (gone) delete c[id]; else c[id] = val;
          return;
        }
        const arr = f === '' ? obj : (obj[f] = Array.isArray(obj[f]) ? obj[f] : []);
        const i = arr.findIndex(it => itemId(it, idf) === id);
        if (gone) { if (i >= 0) arr.splice(i, 1); return; }
        if (i >= 0) arr[i] = val;
        else if ((NEWEST_FIRST[key] || []).includes(f)) arr.unshift(val);
        else arr.push(val);
      });
      const after = JSON.stringify(obj);
      if (after === before) return;
      sync.applying = true; try { setRaw.call(LS, key, after); } finally { sync.applying = false; }
      changed.push(key);
    });
    return changed;
  }
  function announce(keys) {
    keys.forEach(key => {
      try { window.dispatchEvent(new StorageEvent('storage', { key, newValue: LS.getItem(key) })); } catch (e) { /* ignore */ }
      sync.onChange.forEach(fn => { try { fn(key); } catch (e) { /* ignore */ } });
    });
  }
  function poll() {
    if (document.hidden) return;
    api(`agni_state?select=key,value,updated_at&order=updated_at.asc${seen ? `&updated_at=gt.${encodeURIComponent(seen)}` : ''}`)
      .then(r => r.ok ? r.json() : Promise.reject(r.status))
      .then(rows => { sync.online = true; sync.failed = false; announce(merge(rows)); })
      .catch(() => { sync.failed = true; });
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && sync.ready) poll(); });

  /* ---------- first load: download everything, then send anything this phone has that the database doesn't ---------- */
  window.AGNI_ONLINE = true;
  api('agni_state?select=key,value,updated_at&order=updated_at.asc')
    .then(r => r.ok ? r.json() : Promise.reject(r.status))
    .then(rows => {
      sync.online = true;
      const changed = merge(rows);
      sync.ready = true;
      const pages = (window.AGNI_USES || SHARED);
      let reloaded = false; try { reloaded = sessionStorage.getItem('agni5-sync-reload') === '1'; } catch (e) { /* ignore */ }
      if (changed.some(k => pages.includes(k)) && !reloaded) {
        try { sessionStorage.setItem('agni5-sync-reload', '1'); } catch (e) { /* ignore */ }
        location.reload(); return;
      }
      try { sessionStorage.removeItem('agni5-sync-reload'); } catch (e) { /* ignore */ }
      announce(changed);
      SHARED.forEach(k => { if (dirty.has(k) || LS.getItem(k) != null) send(k); });
      dirty.clear();
      setInterval(poll, POLL_MS);
    })
    .catch(() => { sync.failed = true; window.AGNI_ONLINE = false; });
})();
