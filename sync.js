/* Agni 5.0 · shared data through Supabase.
   Every page keeps its data in the browser (localStorage) as before. This file copies the shared parts
   up to Supabase whenever they change, and every few seconds pulls down what other phones changed.
   Load it before any other script on the page.

   The key below is Supabase's *publishable* key: it is meant to sit inside a website.
   Never put the secret key (sb_secret_…) in any file. */
(() => {
  const URL_ = 'https://hcdmbkrojbrwkrokcjox.supabase.co';
  const KEY_ = 'sb_publishable_lqC_dRlyIDqjBRbWjPEy1g_JquJiE_m';
  const SHARED = ['agni5-demo-v2', 'agni5-ctrl-v1', 'agni5-comm-v1', 'agni5-match-v1', 'agni5-moments-v1', 'agni5-pay-v1', 'agni5-snap-v1'];
  const POLL_MS = 4000;
  const LS = window.localStorage;
  const setRaw = Storage.prototype.setItem;
  const STAMP = 'agni5-sync-seen';
  const H = { apikey: KEY_, Authorization: 'Bearer ' + KEY_, 'Content-Type': 'application/json' };
  const api = (path, opt = {}) => fetch(`${URL_}/rest/v1/${path}`, { ...opt, headers: { ...H, ...(opt.headers || {}) } });
  const sync = window.AGNI_SYNC = { online:false, failed:false, lastSeen:'', pending:{}, onChange:[] };

  let seen = ''; try { seen = LS.getItem(STAMP) || ''; } catch (e) { /* ignore */ }

  /* --- writes: any change to a shared key goes up to Supabase (batched a moment so fast taps send once) --- */
  const timers = {};
  function push(key) {
    clearTimeout(timers[key]);
    timers[key] = setTimeout(() => {
      let value; try { value = JSON.parse(LS.getItem(key)); } catch (e) { return; }
      if (value == null) return;
      sync.pending[key] = JSON.stringify(value);
      api('agni_state?on_conflict=key', { method:'POST', headers:{ Prefer:'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key, value }) })
        .then(r => { if (!r.ok) throw new Error(r.status); })
        .catch(() => { sync.failed = true; setTimeout(() => push(key), 8000); });   // try again later
    }, 350);
  }
  Storage.prototype.setItem = function (k, v) {
    setRaw.call(this, k, v);
    if (this === LS && SHARED.includes(k) && !sync.applying) {
      if (k === 'agni5-snap-v1') {            // the snapshot changes its time every few seconds: only send real changes
        try { const o = JSON.parse(v); delete o.t; const sig = JSON.stringify(o); if (sig === sync.snapSig) return; sync.snapSig = sig; } catch (e) { return; }
      }
      push(k);
    }
  };

  /* --- reads: bring in what other phones changed --- */
  function apply(rows, first) {
    let changed = [];
    rows.forEach(r => {
      if (r.updated_at > seen) seen = r.updated_at;
      const v = JSON.stringify(r.value);
      if (sync.pending[r.key] === v) { delete sync.pending[r.key]; return; }   // our own change coming back
      if (LS.getItem(r.key) === v) return;
      sync.applying = true; try { setRaw.call(LS, r.key, v); } finally { sync.applying = false; }
      changed.push(r.key);
    });
    try { setRaw.call(LS, STAMP, seen); } catch (e) { /* ignore */ }
    if (!changed.length) return;
    if (first) return changed;
    changed.forEach(key => {
      try { window.dispatchEvent(new StorageEvent('storage', { key, newValue: LS.getItem(key) })); } catch (e) { /* ignore */ }
      sync.onChange.forEach(fn => { try { fn(key); } catch (e) { /* ignore */ } });
    });
  }
  function poll() {
    if (document.hidden) return;
    api(`agni_state?select=key,value,updated_at&order=updated_at.asc${seen ? `&updated_at=gt.${encodeURIComponent(seen)}` : ''}`)
      .then(r => r.ok ? r.json() : Promise.reject(r.status))
      .then(rows => { sync.online = true; sync.failed = false; apply(rows, false); })
      .catch(() => { sync.failed = true; });
  }

  /* --- first load: get everything, and if this phone was behind, reload once so the page starts from the shared data --- */
  window.AGNI_ONLINE = true;
  let firstSeen = ''; try { firstSeen = LS.getItem(STAMP) || ''; } catch (e) { /* ignore */ }
  api('agni_state?select=key,value,updated_at&order=updated_at.asc')
    .then(r => r.ok ? r.json() : Promise.reject(r.status))
    .then(rows => {
      sync.online = true;
      seen = firstSeen; const changed = apply(rows, true);
      const pages = SHARED.filter(k => (window.AGNI_USES || SHARED).includes(k));
      let reloaded = false; try { reloaded = sessionStorage.getItem('agni5-sync-reload') === '1'; } catch (e) { /* ignore */ }
      if (changed && changed.some(k => pages.includes(k)) && !reloaded) {
        try { sessionStorage.setItem('agni5-sync-reload', '1'); } catch (e) { /* ignore */ }
        location.reload(); return;
      }
      try { sessionStorage.removeItem('agni5-sync-reload'); } catch (e) { /* ignore */ }
      // first visit ever: put this page's starting data up so others see the same sample data
      SHARED.forEach(k => { if (!rows.some(r => r.key === k) && LS.getItem(k) != null) push(k); });
      setInterval(poll, POLL_MS);
    })
    .catch(() => { sync.failed = true; window.AGNI_ONLINE = false; });
})();
