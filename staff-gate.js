/* Staff access for Agni 5.0.
   Everyone uses the same hidden door (tap the footer line five times), then types the password for their job.
   Each password opens only its own part; the master password opens everything, and is the only way into Moderator tools.
   Capitals, spaces and dashes don't matter: "agni pay", "Agni-Pay" and "AGNIPAY" are the same.
   Only fingerprints (SHA-256) of the passwords are kept here, never the passwords themselves.
   Once a phone has a password, it stays unlocked until someone taps "Lock this phone".
   Real protection comes later from the shared database, which will check a key on every change. */
(() => {
  const ROLES = {
    master:  { name:'Everything',       h:'cc2c6dc9c62c940998ba359dee68732eebe3c589ac6635edcd32e3fc171638f2' },
    mod:     { name:'Moderator tools',  h:'' },
    pay:     { name:'Payments',         h:'5344610fb01a3b700e55cd74e64b9dc22edff0d875fe75c52e2983b1009aa251' },
    desk:    { name:'Match Desk',       h:'35e6f61ebab0ff701c7f9c701b9291e38c160f78642b65827f0259cd9ab82142' },
    control: { name:'Control room',     h:'8abdee0c256f0eb96f5afe7946e716798ca096aef3a6c1f25c42ed48acd26fec' },
    comm:    { name:'Commentary',       h:'c7b61e646c4867eb0ba0db7d917c242d6e3facc34453f9b313bbb724d7d518ae' }
  };
  const KEY = 'agni5-staff2';
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const roles = () => Object.keys(ROLES).filter(r => ROLES[r].h && read().includes(ROLES[r].h));
  window.agniRoleNames = Object.fromEntries(Object.entries(ROLES).map(([k, v]) => [k, v.name]));
  window.agniRoles = roles;
  /* the Match Desk and Control room passwords each open both: whoever runs the matches can also fix the schedule, events and teams */
  const SHARE = { control:['desk'], desk:['control'] };
  window.agniHas = role => { const r = roles(); return r.includes('master') || r.includes(role) || (SHARE[role] || []).some(x => r.includes(x)); };
  window.agniAny = () => roles().length > 0;
  /* returns the role the password opens, or null */
  window.agniUnlock = async code => {
    const h = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(code).toUpperCase().replace(/[\s\-_]/g, ''))));
    const role = Object.keys(ROLES).find(r => ROLES[r].h && ROLES[r].h === h);
    if (!role) return null;
    const have = read(); if (!have.includes(h)) have.push(h);
    try { localStorage.setItem(KEY, JSON.stringify(have)); } catch (e) { /* ignore */ }
    return role;
  };
  window.agniLock = () => { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } };

  /* lock screen for the staff pages: <body data-staff="control"> etc. */
  const need = document.body && document.body.dataset.staff;
  if (!need || window.agniHas(need)) return;
  const css = document.createElement('style');
  css.textContent = `.sg{position:fixed;inset:0;z-index:99999;background:#0b0605;color:#f5e8dc;display:grid;place-items:center;padding:24px;font:16px/1.5 "Schibsted Grotesk",system-ui,sans-serif}
  .sg form{width:min(100%,360px);text-align:center}.sg img{width:44px}.sg h1{font:800 30px/1.1 "Big Shoulders Display","Arial Narrow",sans-serif;letter-spacing:.02em;margin:10px 0 6px}
  .sg p{color:#bda79a;margin:0 0 18px;font-size:15px}.sg input{width:100%;min-height:52px;background:#0f0806;border:1px solid #6b3322;border-radius:6px;color:inherit;font:700 20px/1 inherit;text-align:center;letter-spacing:.12em;text-transform:uppercase}
  .sg input:focus{outline:none;border-color:#f36a1c;box-shadow:0 0 0 3px rgba(243,106,28,.25)}.sg button{width:100%;min-height:52px;margin-top:10px;border:0;border-radius:6px;background:linear-gradient(180deg,#f8822f,#d61e24 55%,#9a1015);color:#fff;font:800 20px/1 "Big Shoulders Display","Arial Narrow",sans-serif;letter-spacing:.03em;cursor:pointer}
  .sg .e{color:#ff8a7a;font-size:14px;min-height:22px;margin:8px 0 0}.sg a{color:#f36a1c;font-size:14px}`;
  document.head.appendChild(css);
  const name = (ROLES[need] || {}).name || 'this page';
  const box = document.createElement('div'); box.className = 'sg'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'sgT');
  box.innerHTML = `<form novalidate><a href="index.html" aria-label="Agni website home"><img src="img/agni-flame-sm.png" alt=""></a><h1 id="sgT">${name}</h1><p>Staff only. Enter the password for ${name.toLowerCase()}.</p>
    <label for="sgI" style="position:absolute;left:-9999px">Password</label><input id="sgI" type="password" autocomplete="off" autocapitalize="characters" spellcheck="false">
    <button type="submit">Unlock</button><p class="e" id="sgE" role="alert"></p><a href="index.html">Back to the website</a></form>`;
  document.body.appendChild(box); document.documentElement.style.overflow = 'hidden';
  const inp = box.querySelector('input'); setTimeout(() => inp.focus(), 50);
  box.querySelector('form').addEventListener('submit', async ev => {
    ev.preventDefault();
    const role = await window.agniUnlock(inp.value);
    if (role && window.agniHas(need)) { box.remove(); document.documentElement.style.overflow = ''; return; }
    box.querySelector('#sgE').textContent = role ? `That password is for ${ROLES[role].name}, not this page.` : 'That password isn’t right.';
    inp.select();
  });
})();
