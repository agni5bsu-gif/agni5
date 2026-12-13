/* Agni 5.0 prototype – all pages, the enrollment flow, live scores and the organiser demo.
   Entries, volunteers, questions and announcements are kept in this browser (localStorage, when available).
   On the real site the same actions write to Supabase / the Google Sheet. */
{
'use strict';

/* ---------------- helpers ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const nb = s => esc(s).replace(/-/g, '‑');            // keep "Semi-final" on one line
/* events by id; an event the organisers removed still shows (as 'Removed event') on old entries instead of breaking the page */
const EV = new Proxy(Object.fromEntries(EVENTS.map(e => [e.id, e])), { get: (t, k) => k in t || typeof k !== 'string' ? t[k]
  : { id:k, cat:'', name: k === 'general' ? 'Agni 5.0' : 'Removed event', type:'solo', fee:0, venue:'', day:'', time:'', deadline:'', format:'knockout', rules:[], removed:true } });
const CAT = Object.fromEntries(CATS.map(c => [c.id, c]));
const DAY = new Proxy({}, { get: (_, d) => ({ label: dayLabel(d), short: dayShort(d) }) });   // DAY[date].label: 'Sat 3 Apr' or 'Date to be announced'
const view = $('#view');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lari = n => `<span class="lari">₾</span>${n}`;
const isFree = e => !e.fee;
const fee = e => isFree(e) ? 'Free' : lari(e.fee);
const perLabel = e => isFree(e) ? 'to enter' : e.type === 'team' ? 'per team' : 'per person';
const fmtFormat = e => e.type === 'act' ? 'Solo or group act' : e.type === 'team' ? (e.min === e.max ? `Team of ${e.min}` : `Team of ${e.min}–${e.max}`) : 'Solo';
const ACT_TYPES = ['Singing', 'Dance', 'Instrumental / band', 'Skit / drama', 'Stand-up / comedy', 'Poetry / spoken word', 'Fashion / ramp', 'Something else'];
const hash = s => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/* ---------------- state ---------------- */
const KEY = 'agni5-demo-v2';
const SEED_ENTRIES = [];
const freshSaved = () => ({ v:2, entries:structuredClone(SEED_ENTRIES), extraEnrolled:0, extraVols:0, vols:[], seq:47,
  anns:structuredClone(ANNOUNCEMENTS), questions:structuredClone(QUESTIONS), results:structuredClone(RESULTS).map((r, i) => ({ ...r, t:i })), leads:0 });
let S = freshSaved();
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 2) S = Object.assign(freshSaved(), s); } catch (e) { /* storage blocked: keep in memory */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } };
/* payments team (pay.html) marks who has paid: show it on each entry */
const PAYKEY = 'agni5-pay-v1';
function applyPay() {
  let marks = {}; try { marks = (JSON.parse(localStorage.getItem(PAYKEY)) || {}).marks || {}; } catch (e) { marks = {}; }
  S.entries.forEach(x => {
    if (!(x.code in marks)) return;
    if (marks[x.code] && x.status === 'enrolled') x.status = 'paid';
    else if (!marks[x.code] && x.status === 'paid') x.status = 'enrolled';
  });
}
applyPay();
/* match-day state: memory only, restarts each visit */
let M = structuredClone(MATCHES);
let liveResults = [];             // finals won during this visit
/* Control room (control.html) writes here: match scores, schedule changes, results, point adjustments.
   On the real site this is the shared database; here it's this browser's storage. */
const CKEY = 'agni5-ctrl-v1', SNAPKEY = 'agni5-snap-v1';
let C = { m:{}, extra:[], sched:{}, add:[], results:[], adj:[] };
const readCtrl = () => { try { const c = JSON.parse(localStorage.getItem(CKEY)); if (c) C = Object.assign({ m:{}, extra:[], sched:{}, add:[], results:[], adj:[] }, c); } catch (e) { /* ignore */ } };
readCtrl();
const ctrlled = id => !!C.m[id];
let demoBump = 0;                 // other people enrolling while you watch (demo)

/* counted from the shared entries list, so every phone shows the same number */
const enrolledTotal = () => FEST.enrolledBase + S.entries.filter(x => x.status !== 'rejected').reduce((a, x) => a + ((x.members && x.members.length) || 1), 0) + demoBump;
const volTotal = () => FEST.volunteersBase + (S.vols || []).length;
const matchById = id => M.find(m => m.id === id);

/* sample entries spread across batches, so counts, slot limits and "batches entered" agree */
function dist(e) {
  const n = e.slots ? Math.min(e.enrolled, e.slots * BATCHES.length) : e.enrolled;
  const seeds = SEED_ENTRIES.filter(x => x.ev === e.id).map(x => x.batch);
  const bt = BRACKETS[e.id] ? BRACKETS[e.id].rounds[0].games.flatMap(g => [g[0], g[1]]).filter(Boolean) : [];
  const order = [...new Set([...seeds, ...bt, ...[...BATCHES].sort((a, b) => hash(e.id + a) - hash(e.id + b))])];
  const c = Object.fromEntries(BATCHES.map(b => [b, 0])); let t = 0;
  for (let p = 0; (!e.slots || p < e.slots) && t < n; p++) for (const b of order) { if (t >= n) break; c[b]++; t++; }
  return c;
}
function taken(e, b) {
  const rejSeed = S.entries.filter(x => x.seed && x.ev === e.id && x.batch === b && x.status === 'rejected').length;
  const demo = S.entries.filter(x => !x.seed && x.ev === e.id && x.batch === b && x.status !== 'rejected').length;
  return dist(e)[b] - rejSeed + demo;
}
const evEnrolled = e => BATCHES.reduce((a, b) => a + taken(e, b), 0);
const batchesIn = e => BATCHES.filter(b => taken(e, b) > 0);

function allResults() {
  const official = new Set(C.results.map(r => r.ev));
  return [...C.results, ...[...S.results, ...liveResults].filter(r => !official.has(r.ev))];
}
function standings() {
  const rows = BATCHES.map(b => ({ b, g:0, s:0, b3:0, ev: EVENTS.filter(e => taken(e, b) > 0).length }));
  const R = Object.fromEntries(rows.map(r => [r.b, r]));
  allResults().forEach(r => { if (r.p[0] && R[r.p[0]]) R[r.p[0]].g++; if (r.p[1] && R[r.p[1]]) R[r.p[1]].s++; if (r.p[2] && R[r.p[2]]) R[r.p[2]].b3++; });
  rows.forEach(r => { r.adj = C.adj.filter(a => a.b === r.b).reduce((x, a) => x + (+a.pts || 0), 0); r.pts = r.g * POINTS.g + r.s * POINTS.s + r.b3 * POINTS.b + r.ev * POINTS.entry + r.adj; });
  return rows.sort((a, b) => b.pts - a.pts || b.g - a.g || BATCHES.indexOf(a.b) - BATCHES.indexOf(b.b));
}

/* view-local UI state */
const ui = { evCat:'all', keepCat:false, evQ:'', schedPast:false, schedCat:'all', liveSel:'', bracket:'', galCat:'all', galAlbum:'now', galEd:'all',
  orgTab:'list', listB:'all', listE:'all', listS:'all', listQ:'', repBatch:'MD12', keeper:'m-fb-sf1', focusStatus:false, finishArm:false, tieAsk:false, lbIndex:0 };
const W = { step:1, ev:null, cat:'all', actType:'', mins:'', size:'1', names:'', needs:'', name:'', batch:'', phone:'', sid:'', team:'', members:[], method:'transfer', proof:null, proofUrl:'', agree:false, result:null, errors:{}, code:'' };

/* ---------------- brackets ---------------- */
const tieWord = ev => ev === 'chess' ? 'tiebreak' : ev === 'football' ? 'pens' : 'decider';
const findMatch = (ev, a, b) => M.find(x => x.ev === ev && ((x.a === a && x.b === b) || (x.a === b && x.b === a)));
function resolveBracket(key) {
  const B = structuredClone(BRACKETS[key]);
  B.rounds.forEach((r, ri) => r.games.forEach((g, gi) => {
    if (ri > 0) {
      const prev = B.rounds[ri - 1].games;
      if (!g[0]) g[0] = prev[gi * 2]?.winner || null;
      if (!g[1]) g[1] = prev[gi * 2 + 1]?.winner || null;
    }
    const m = g[0] && g[1] ? findMatch(key, g[0], g[1]) : null;
    if (m) {
      g.matchId = m.id;
      if (m.status !== 'upcoming') { const sw = m.a !== g[0]; g[2] = sw ? m.sb : m.sa; g[3] = sw ? m.sa : m.sb; g[4] = m.status; }
      if (m.status === 'done' && m.decider) g[5] = `${m.decider} on ${tieWord(key)}`;
    }
    g.winner = null;
    if (g[4] === 'done' && g[0] && g[1]) g.winner = g[5] ? g[5].split(' ')[0] : g[2] > g[3] ? g[0] : g[3] > g[2] ? g[1] : null;
  }));
  return B;
}
function ensureBracketMatches() {
  /* draws published from the Match Desk */
  const dm = deskMatches(), ids = new Set(dm.map(m => m.id));
  M = M.filter(m => !m.desk || ids.has(m.id));
  dm.forEach(d => {
    const m = M.find(x => x.id === d.id);
    if (!m) M.push(d);
    else if (!C.m[d.id]) Object.assign(m, { a:d.a, b:d.b, round:d.round, ...(m.status === 'upcoming' ? { status:d.status, sa:d.sa, sb:d.sb, clock:d.clock } : {}) });
  });
  Object.keys(BRACKETS).forEach(key => {
    if (dm.some(m => m.ev === key)) return;
    const B = resolveBracket(key);
    B.rounds.forEach((r, ri) => r.games.forEach((g, gi) => {
      if (g[0] && g[1] && g[4] === 'upcoming' && !findMatch(key, g[0], g[1])) {
        M.push({ id:`m-${key}-${ri}-${gi}`, ev:key, round: SINGULAR[r.name] + (r.games.length > 1 ? ` ${gi + 1}` : ''), a:g[0], b:g[1], sa:0, sb:0,
          status:'upcoming', clock:'', venue:EV[key].venue, day:r.day, time:r.times[gi], feed:[] });
      }
    }));
  });
}
ensureBracketMatches();
{ const now = Date.now(); M.forEach(m => m.feed.forEach((f, i) => { if (!f.at) f.at = now - (i + 1) * (m.status === 'done' ? 9 : 3) * 6e4 - (m.status === 'done' ? 40 * 6e4 : 0); })); }
const whenTxt = x => x.day ? `${dayLabel(x.day)} · ${x.time}` : 'Date to be announced';
const byTime = (a, b) => whenKey(a).localeCompare(whenKey(b));

/* ---------------- small components ---------------- */
const photo = (f, label, cls = '', eager = false) =>
  `<div class="ph ${cls}" data-label="${esc(label)}"><img src="photos/${esc(f)}.jpg" alt="${esc(label)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></div>`;
const sh = (title, link) =>
  `<div class="sh"><h2>${title}</h2><span class="rule" aria-hidden="true"></span>${link ? `<a class="sh-link" href="#${link[0]}">${link[1]}</a>` : ''}</div>`;
const batchEl = b => b ? `<span class="batch${b === FEST.host ? ' host' : ''}">${esc(b)}</span>` : `<span class="batch muted">TBD</span>`;
const catDot = c => `<i class="s-cat c-${c}" aria-hidden="true"></i>`;
const statusTag = m => m.status === 'live'
  ? `<span class="tag live"><i class="pulse" aria-hidden="true"></i>Live${m.clock ? ' · ' : ''}<span data-clock="${m.id}">${esc(clk(m.clock))}</span></span>`
  : m.status === 'done' ? `<span class="tag">Full time</span>` : `<span class="tag">${esc(whenTxt(m))}</span>`;
const sc = v => v === 0.5 ? '½' : v;
const clk = c => /^\d+'$/.test(String(c)) ? `${parseInt(c)} min` : String(c || '');
const scoreHtml = m => m.status === 'upcoming' ? `<span class="vs">${esc(m.time)}</span>` : `${sc(m.sa)}<i>–</i>${sc(m.sb)}`;
const hasResult = id => allResults().some(r => r.ev === id);

function matchCard(m) {
  const e = EV[m.ev], last = m.feed[0];
  const w = m.status === 'done' ? (m.sa > m.sb ? 'a' : m.sb > m.sa ? 'b' : m.decider === m.a ? 'a' : 'b') : '';
  return `<article class="plate match${m.status === 'live' ? ' hot' : ''}" data-act="live-open" data-id="${m.id}" role="button" tabindex="0" aria-label="${esc(e.name)} ${esc(m.round)}: ${esc(m.a)} against ${esc(m.b)}. Open match">
    <div class="m-top"><span class="m-ev">${esc(e.name)} · ${nb(m.round)}</span>${statusTag(m)}</div>
    <div class="m-board"><div class="m-side ${w === 'a' ? 'm-win' : w ? 'm-lose' : ''}">${batchEl(m.a)}</div><div class="m-score" data-score="${m.id}">${scoreHtml(m)}</div><div class="m-side ${w === 'b' ? 'm-win' : w ? 'm-lose' : ''}">${batchEl(m.b)}</div></div>
    <div class="m-last"><b data-lastt="${m.id}">${last ? esc(last.t) : esc(m.time)}</b><span data-last="${m.id}">${last ? esc(last.x) : esc(m.venue) + ', not started yet'}</span></div>
  </article>`;
}

function lbRows() {
  const rows = standings(), max = rows[0].pts || 1;
  return `<div class="lb">${rows.map((r, i) => `
    <div class="lb-row${r.b === FEST.host ? ' host' : ''}">
      <span class="lb-rank">${i + 1}</span><span class="lb-name">${esc(r.b)}</span>
      <span class="lb-track" aria-hidden="true"><span class="lb-fill" data-w="${(r.pts / max * 100).toFixed(1)}" style="width:0"></span></span>
      <span class="lb-pts">${r.pts}<small> pts</small></span>
    </div>`).join('')}</div>`;
}

function evCard(e) {
  const n = evEnrolled(e), nb2 = batchesIn(e).length;
  const pct = e.slots ? n / (e.slots * BATCHES.length) * 100 : nb2 / BATCHES.length * 100;
  const unit = e.type === 'act' ? (n === 1 ? 'act' : 'acts') : e.type === 'team' ? (n === 1 ? 'team' : 'teams') : (n === 1 ? 'person' : 'people');
  return `<article class="plate ev">
    <div class="ev-top"><div><div class="ev-cat">${catDot(e.cat)}${esc(CAT[e.cat].name)}</div><h3>${esc(e.name)}</h3></div>
      <div class="fee">${fee(e)}<small>${perLabel(e)}</small></div></div>
    <dl><dt>When</dt><dd>${esc(DAY[e.day].label)}${e.day ? ` · ${esc(e.time)}` : ''}</dd><dt>Where</dt><dd>${esc(e.venue)}</dd><dt>Format</dt><dd>${fmtFormat(e)}</dd><dt>Closes</dt><dd>${esc(e.deadline ? dayLabel(e.deadline) : 'To be announced')}</dd></dl>
    <p class="ev-meta">${esc(whenTxt(e))} · ${esc(e.venue)}<br>${fmtFormat(e)} · closes ${esc(e.deadline ? dayLabel(e.deadline) : 'date to be announced')}</p>
    <div><div class="bar"><i data-w="${Math.min(100, pct).toFixed(0)}"></i></div>
      <small class="muted">${n} ${unit} entered${e.slots ? ` · ${plural(e.slots, 'slot', 'slots')} per batch` : ` from ${plural(nb2, 'batch', 'batches')}`}</small></div>
    <div class="ev-foot"><button class="linkbtn" type="button" data-act="ev-open" data-id="${e.id}">Rules &amp; details</button>
      <button class="btn btn-sm" type="button" data-act="enroll-ev" data-id="${e.id}"><span>Enroll</span></button></div>
  </article>`;
}

function annList(list) {
  return list.length ? `<div class="ann">${list.map(a => `<article class="ann-item${a.isNew ? ' new' : ''}">
    <div class="ann-top"><span class="tag">${esc(a.tag)}</span><span>${esc(a.when)}</span></div>
    <h3>${esc(a.title)}</h3>${a.body ? `<p>${esc(a.body)}</p>` : ''}</article>`).join('')}</div>` : '<p class="empty">No announcements yet.</p>';
}


/* ---------------- Agni moments: photo tiles that flip like live tiles ----------------
   Each tile owns a few photos. Every so often it turns to the next one: the picture is
   cut into blocks that flip one after another in a sweep (same as the travel-site cards).
   Tiles run on their own clocks so they never all turn together. */
const MKEY = 'agni5-moments-v1';
let MO = [];   // photo submissions: {id, src, c, by, batch, link, status:'pending'|'ok', t}
try { MO = JSON.parse(localStorage.getItem(MKEY)) || []; } catch (e) { MO = []; }
const saveMO = () => { try { localStorage.setItem(MKEY, JSON.stringify(MO)); return true; } catch (e) { return false; } };
const BASE_GALLERY = GALLERY.slice();
function syncGallery() {
  GALLERY.length = 0;
  GALLERY.push(...BASE_GALLERY, ...MO.filter(m => m.status === 'ok' && m.src).map(m => ({ src:m.src, c:m.c || (m.album === 'past' ? (m.ed || 'Past Agni') : `Sent in by ${m.by}, ${m.batch}`), cat: m.cat || (m.album === 'past' ? 'past' : 'moments'), album: m.album === 'past' ? 'past' : 'now', ed: m.ed || '', sub:m.id })));
}
syncGallery();
const gsrc = g => g.src || `photos/${g.f}.jpg`;
const TILES = 6;
/* home photo grid: one tile per event type, each rotating its own photos, and the class photos at the bottom */
function tileSets() {
  const idx = test => GALLERY.map((g, i) => test(g) ? i : -1).filter(i => i >= 0);
  const known = ['class', ...CATS.map(c => c.id)];
  /* order of the tiles: small games in the big top tile, then sports, cultural, esports; the class photos get their own frame below */
  const ORDER = ['games', 'sports', 'cultural', 'esports'];
  const cats = [...ORDER, ...CATS.map(c => c.id).filter(id => !ORDER.includes(id))].map(id => idx(g => g.cat === id));
  return [...cats, idx(g => !known.includes(g.cat))];
}
const classSet = () => GALLERY.map((g, i) => g.cat === 'class' ? i : -1).filter(i => i >= 0);
const tileHtml = (set, k) => `<button class="mtile" type="button" data-act="mtile" data-slides="${set.join(',')}" data-cur="${set[0]}" aria-label="Open photo: ${esc(GALLERY[set[0]].c)}"><img src="${esc(gsrc(GALLERY[set[0]]))}" data-g="${set[0]}" alt="" loading="${k < 3 ? 'eager' : 'lazy'}" decoding="async"></button>`;
const momentTiles = () => tileSets().filter(set => set.length).map(tileHtml).join('');
/* crop each tile around its photo's focus point (fx, fy in data.js), whatever the tile's shape */
const NAT = {};   // photo -> its natural size, learned when it first loads
function focusImg(img) {
  const g = GALLERY[+img.dataset.g], host = img.closest('.mtile'); if (!g || !host) return;
  const n = NAT[img.getAttribute('src')] || (img.naturalWidth ? [img.naturalWidth, img.naturalHeight] : null); if (!n) return;
  NAT[img.getAttribute('src')] = n;
  const bw = host.clientWidth, bh = host.clientHeight, k = Math.max(bw / n[0], bh / n[1]), dw = n[0] * k, dh = n[1] * k;
  const clamp = (v, lo) => Math.min(0, Math.max(lo, v));
  img.style.objectPosition = `${clamp(bw / 2 - (g.fx ?? .5) * dw, bw - dw).toFixed(1)}px ${clamp(bh / 2 - (g.fy ?? .45) * dh, bh - dh).toFixed(1)}px`;
}
document.addEventListener('load', e => { if (e.target.matches && e.target.matches('.mtile img[data-g]')) focusImg(e.target); }, true);
addEventListener('resize', () => $$('.mtile img[data-g]').forEach(focusImg));
let metroGen = 0;
function startMetro() {
  const gen = ++metroGen;
  if (reduced) return;
  $$('.mtile[data-slides]').forEach((host, ord) => {
    const ids = host.dataset.slides.split(',').map(Number); if (ids.length < 2) return;
    let i = 0, seed = (ord + 1) * 7919;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff);
    const stage = document.createElement('span'); stage.className = 'metro'; host.appendChild(stage);
    const COLS = 4, ROWS = 3, FLIP = 720, SWEEP = 420, SEAM = 840;
    const build = (fi, bi, dir) => {
      const v = dir === 'btt', cols = v ? 1 : COLS, rows = v ? ROWS : 1, n = cols * rows, axis = v ? 'rotateX(180deg)' : 'rotateY(180deg)';
      let html = '';
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const order = dir === 'rtl' ? cols - 1 - c : v ? rows - 1 - r : c, dly = n > 1 ? Math.round(order * SWEEP / (n - 1)) : 0;
        const css = `width:${cols * 100}%;height:${rows * 100}%;left:${-c * 100}%;top:${-r * 100}%`;
        html += `<span class="mblk" style="left:${c * 100 / cols}%;top:${r * 100 / rows}%;width:${100 / cols}%;height:${100 / rows}%;--flip:${axis};--dly:${dly}ms"><span class="mblk-in"><span class="mface"><img src="${esc(gsrc(GALLERY[ids[fi]]))}" data-g="${ids[fi]}" alt="" style="${css}"></span><span class="mface back"><img src="${esc(gsrc(GALLERY[ids[bi]]))}" data-g="${ids[bi]}" alt="" style="${css}"></span></span></span>`;
      }
      stage.classList.remove('flip', 'seam'); stage.innerHTML = html; $$('img[data-g]', stage).forEach(focusImg);
    };
    const turn = () => {
      if (gen !== metroGen || !host.isConnected) return;
      if (document.hidden || host.matches(':hover')) return later();
      const next = (i + 1) % ids.length;
      build(i, next, ['ltr', 'rtl', 'btt'][rnd() % 3]);
      requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.add('flip', 'seam')));
      setTimeout(() => stage.classList.remove('seam'), FLIP + SWEEP + 40);
      setTimeout(() => {
        if (gen !== metroGen) return;
        i = next; build(i, i, 'ltr');
        host.dataset.cur = ids[i]; host.setAttribute('aria-label', `Open photo: ${GALLERY[ids[i]].c}`);
        later();
      }, FLIP + SWEEP + 40 + SEAM);
    };
    const later = () => setTimeout(turn, 5200 + rnd() % 2400);
    build(0, 0, 'ltr');
    $('img', host).style.visibility = 'hidden';
    setTimeout(turn, 2400 + (ord % 6) * 700 + rnd() % 900);
  });
}
function momentForm() {
  return `<form class="send-form" data-form="moment" novalidate>
    <h2 id="modalTitle" class="plate-title" style="margin-top:0">Send us your Agni photos</h2>
    <p class="muted" style="font-size:15px;margin-top:-4px">The moderators look at every photo first. The good ones go up in Agni moments and the gallery.</p>
    <div class="field"><label for="m-files">Photos (up to 5)</label><input id="m-files" name="files" type="file" accept="image/*" multiple><span class="err">Add at least one photo, or a link below.</span></div>
    <div class="field"><label for="m-link">Videos or a big album? Paste a Google Drive or YouTube link (optional)</label><input id="m-link" name="link" type="url" placeholder="https://drive.google.com/…" autocomplete="off"></div>
    <div class="field"><label for="m-c">What’s happening in them? (optional)</label><input id="m-c" name="c" maxlength="90" placeholder="MD12 winning the tug of war"></div>
    <div class="filters" style="margin:0">
      <div class="field"><label for="m-name">Your name</label><input id="m-name" name="name" autocomplete="name"><span class="err">Enter your name.</span></div>
      <div class="field"><label for="m-batch">Batch</label><select id="m-batch" name="batch"><option value="">Choose</option>${BATCHES.map(b => `<option>${b}</option>`).join('')}</select><span class="err">Choose your batch.</span></div>
    </div>
    <label class="check" style="margin:6px 0 16px"><input type="checkbox" name="ok" id="m-ok"> <span>I took these (or have permission), and they can go on the Agni site.</span></label>
    <span class="err" id="m-ok-err" hidden style="display:block;margin:-10px 0 12px">Tick the box to send.</span>
    <button class="btn" type="submit"><span>Send for review</span></button>
  </form>`;
}
function shrinkImage(file) {
  return new Promise(res => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => { const k = Math.min(1, 1100 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', .78)); };
    im.onerror = () => { URL.revokeObjectURL(url); res(null); };
    im.src = url;
  });
}
const momentsReview = () => {
  const pend = MO.filter(m => m.status === 'pending'), ok = MO.filter(m => m.status === 'ok');
  const card = (m, act) => `<div class="mrev">${m.src ? `<img src="${esc(m.src)}" alt="">` : `<div class="mrev-link">Link</div>`}
    <div><b>${esc(m.c || 'No caption')}</b><p class="muted" style="margin:2px 0 8px;font-size:14px">${esc(m.by)} · ${esc(m.batch)}${m.link ? ` · <a href="${esc(m.link)}" target="_blank" rel="noopener">open link</a>` : ''}</p>
    <div class="btn-row">${act}</div></div></div>`;
  return `<form class="plate mo-add" data-form="mo-add" novalidate>
      <h3 style="margin-top:0">Add photos yourself</h3>
      <p class="muted" style="margin:-4px 0 12px;font-size:14.5px">These go straight up on the site, no review. Use it for past Agni highlights too.</p>
      <div class="filters" style="margin:0">
        <div class="field"><label for="ma-album">Album</label><select id="ma-album" name="album"><option value="past">Past Agni highlights</option><option value="now">Agni 5.0</option></select></div>
        <div class="field"><label for="ma-cat">Event type</label><select id="ma-cat" name="cat">${CATS.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}<option value="class">Class / group photo</option></select></div>
      </div>
      <div class="field"><label for="ma-files">Photos (up to 10 at a time)</label><input id="ma-files" name="files" type="file" accept="image/*" multiple><span class="err">Add at least one photo.</span></div>
      <div class="field"><label for="ma-c">Caption (optional, used for all of them)</label><input id="ma-c" name="c" maxlength="90" placeholder="MD7 lifting the trophy"></div>
      <button class="btn btn-sm" type="submit"><span>Put them up</span></button>
    </form>
    <p class="muted" style="margin:22px 0 16px;font-size:15px">Photos people sent from the site. Nothing shows publicly until a moderator approves it.</p>
    <h3>Waiting for review <span class="muted" style="font-weight:500">· ${pend.length}</span></h3>
    <div class="mrev-list">${pend.map(m => card(m, `<button class="btn btn-sm" type="button" data-act="mo-ok" data-id="${m.id}"><span>Approve</span></button><button class="btn ghost btn-sm plain" type="button" data-act="mo-no" data-id="${m.id}"><span>Reject</span></button>`)).join('') || '<p class="empty">Nothing waiting. Send a photo from the home page to try it.</p>'}</div>
    <h3 style="margin-top:26px">Up on the site <span class="muted" style="font-weight:500">· ${ok.length}</span></h3>
    <div class="mrev-list">${ok.map(m => card({ ...m, by: m.album === 'past' ? `Past highlights${m.ed ? ' · ' + m.ed : ''}` : m.by, batch: m.album === 'past' ? 'added by organisers' : m.batch },  `<button class="btn ghost btn-sm plain" type="button" data-act="mo-no" data-id="${m.id}"><span>Take down</span></button>`)).join('') || '<p class="empty">None approved yet.</p>'}</div>`;
};

/* ---------------- views ---------------- */
const V = {};

/* what the commentator has set as live right now (Commentary app) */
function commNow() { try { return (JSON.parse(localStorage.getItem(COMM_KEY)) || {}).now || null; } catch (e) { return null; } }
function nowCard() {
  const n = commNow(); if (!n) return '';
  const name = n.ev === 'general' ? 'Agni 5.0' : (EV[n.ev]?.name || 'Agni 5.0'), last = commLines()[0];
  return `<a class="plate hot now-card" href="#commentary"><span class="tag live"><i class="pulse" aria-hidden="true"></i>Live now</span>
    <b class="now-t">${esc(name)}${n.detail ? ` · ${esc(n.detail)}` : ''}</b>
    ${last && last.t >= n.at ? `<span class="now-l">${esc(last.text)}</span>` : ''}<span class="linkbtn">Follow the commentary ›</span></a>`;
}
function homeLiveHtml() {
  const live = M.filter(m => m.status === 'live');
  const next = M.filter(m => m.status === 'upcoming').sort(byTime).slice(0, Math.max(0, 3 - live.length));
  const shown = [...live, ...next];
  const nc = nowCard();
  return `${nc}${sh(live.length ? 'Live now' : next.length ? 'Up next' : 'Results are in', ['live', 'All live scores'])}
    ${shown.length ? `<div class="livegrid">${shown.map(matchCard).join('')}</div>` : '<p class="empty">No matches on right now. See the <a href="#brackets">brackets</a> and the <a href="#leaderboard">leaderboard</a> for results.</p>'}`;
}
const refreshHomeLive = () => { const b = $('#homeLive'); if (current === 'home' && b) b.innerHTML = homeLiveHtml(); };
V.home = () => {
  const today = todayISO();
  const coming = schedItems().filter(i => i.day && i.day >= today && i.status !== 'done' && i.note !== 'Cancelled').slice(0, 6);
  return `
  <section class="hero" aria-label="Agni 5.0">
    <div class="hero-bg hero-doodle" aria-hidden="true"></div>
    <div class="hero-in">
      <h1 style="margin:0"><img class="hero-logo" src="img/agni-logo.webp" alt="Agni 5.0" width="530" height="563" fetchpriority="high"></h1>
      <p class="hero-meta"><span>${esc(FEST.datesLabel)}</span><span>${esc(FEST.where)}</span><span>MD9 – MD19</span></p>
      <p class="hero-sub">Eleven batches compete across ${EVENTS.length} events in cultural, esports, sports and small games. Hosted this year by MD10.</p>
      <div id="countBox">
        <p class="count-label">The fire is lit in</p>
        <div class="count" id="count" role="timer" aria-label="Countdown to Agni 5.0">
          <div><b data-c="d">--</b><small>days</small></div><div><b data-c="h">--</b><small>hours</small></div><div><b data-c="m">--</b><small>min</small></div><div><b data-c="s">--</b><small>sec</small></div>
        </div>
      </div>
      <div class="btn-row" style="justify-content:center">
        <a class="btn btn-lg" href="#enroll"><span>Enroll now</span></a>
        <a class="btn ghost btn-lg plain" href="#schedule"><span>See the schedule</span></a>
      </div>
    </div>
    <div class="stats"><div class="stats-in">
      <div class="stat big"><b data-count="enrolled">${enrolledTotal()}</b><span>enrolled so far</span><span class="bump" id="bump" aria-hidden="true">+1</span></div>
      <div class="stat"><b>${BATCHES.length}</b><span>batches competing</span></div>
      <div class="stat"><b>${EVENTS.length}</b><span>events</span></div>
      <div class="stat"><b data-count="vols">${volTotal()}</b><span>signed up to volunteer</span></div>
    </div></div>
  </section>

  <section class="band soot">
    <div class="wrap">
      <div id="homeLive">${homeLiveHtml()}</div>
    </div>
  </section>

  <section class="band">
    <div class="wrap duo">
      <div id="homeLb">
        ${sh('Batch leaderboard', ['leaderboard', 'Full table'])}
        ${lbRows()}
        <p class="lb-legend"><span><b>1st</b> 10 pts</span><span><b>2nd</b> 6 pts</span><span><b>3rd</b> 3 pts</span><span><b>Each event entered</b> 1 pt</span></p>
      </div>
      <div>
        ${sh('Announcements')}
        ${annList(S.anns.slice(0, 3))}
      </div>
    </div>
  </section>

  <section class="band" style="padding-top:0">
    <div class="wrap">
      ${sh('Pick your fight', ['events', 'All events'])}
      <div class="cats">${CATS.map(c => {
        const n = EVENTS.filter(e => e.cat === c.id).length;
        return `<a class="cat" href="#events" data-act="cat-go" data-id="${c.id}">${photo(c.photo, c.name)}<div class="cat-in"><h3>${esc(c.name)}</h3><p>${esc(EVENTS.filter(e => e.cat === c.id).map(e => e.name).join(', ') || c.blurb)}</p><span class="cat-n">${n} events</span></div></a>`;
      }).join('')}</div>
    </div>
  </section>

  <section class="band crimson">
    <div class="wrap">
      ${sh('Coming up', ['schedule', 'Full schedule'])}
      ${coming.length ? `<div class="sched on-red">${coming.map(i => schedRow({ ...i, showDate:true })).join('')}</div>` : '<p class="empty">Dates are being fixed. They show here as soon as they’re set.</p>'}
    </div>
  </section>

  <section class="band soot">
    <div class="wrap">
      ${sh('Agni moments', ['gallery', 'Open the gallery'])}
      ${GALLERY.length ? `<div class="mtiles" data-n="${tileSets().filter(t => t.length).length}">${momentTiles()}</div>${classSet().length ? `<div class="mclass">${tileHtml(classSet(), 0)}</div>` : ''}` : '<p class="empty">No photos yet. They show up here as the fest happens.</p>'}
      <div class="send-row"><button class="btn ghost plain" type="button" data-act="moment-send"><span>Send us your photos</span></button><span class="muted">Took photos at Agni? Send them in. Moderators check each one first.</span></div>
    </div>
  </section>

  <section class="fireband">
    <div class="wrap fire-in">
      <div>
        <h2>Run Agni with us</h2>
        <p>Scorekeepers, stage crew, photographers, the first-aid desk. ${volTotal()} people have signed up. Pick a role and the days that suit you.</p>
        <a class="btn btn-lg" href="#volunteer"><span>Volunteer</span></a>
      </div>
      <div class="fire-side">
        <h3>Got a question about an event?</h3>
        <p>Rules, payments, team changes, venues. Read the answers or ask the organisers.</p>
        <a class="btn ghost plain" href="#support"><span>Support &amp; FAQ</span></a>
      </div>
    </div>
  </section>`;
};

V.events = () => `
  ${pageHead('Events', `${EVENTS.length} events in four categories. Open any of them for the rules, timing and how many have entered.`)}
  <section class="band">
    <div class="wrap">
      <div class="filters">
        <div class="chips" role="group" aria-label="Category">${catChips('evCat', ui.evCat, EVENTS)}</div>
        <label class="search"><span class="sr-only">Search events</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
          <input type="search" id="evQ" placeholder="Search events" value="${esc(ui.evQ)}" autocomplete="off"></label>
      </div>
      <div class="evgrid" id="evGrid">${evGrid()}</div>
    </div>
  </section>`;

function evGrid() {
  const q = ui.evQ.trim().toLowerCase();
  const list = EVENTS.filter(e => (ui.evCat === 'all' || e.cat === ui.evCat) && (!q || e.name.toLowerCase().includes(q) || e.venue.toLowerCase().includes(q)));
  return list.length ? list.map(evCard).join('') : `<p class="empty" style="grid-column:1/-1">No events match “${esc(ui.evQ)}”. Try another word or category.</p>`;
}
function catChips(key, cur, src, hideEmpty) {
  const all = `<button class="chip" type="button" data-act="chip" data-k="${key}" data-v="all" aria-pressed="${cur === 'all'}">All<span class="n">${src.length}</span></button>`;
  return all + CATS.filter(c => !hideEmpty || c.id === cur || src.some(x => x.cat === c.id)).map(c => `<button class="chip" type="button" data-act="chip" data-k="${key}" data-v="${c.id}" aria-pressed="${cur === c.id}">${esc(c.name)}<span class="n">${src.filter(x => x.cat === c.id).length}</span></button>`).join('');
}
const pageHead = (title, sub) => `<header class="page-head"><div class="wrap"><h1 tabindex="-1">${title}</h1><p>${sub}</p></div></header>`;

/* schedule */
function schedItems(cat = 'all') {
  const withMatches = new Set(M.map(m => m.ev));
  const items = [
    ...CEREMONIES.map(c => ({ ...c, key:`c:${c.title}` })),
    ...EVENTS.filter(e => !withMatches.has(e.id)).map(e => ({ key:`e:${e.id}`, day:e.day, time:e.time, title:e.name, venue:e.venue, cat:e.cat, ev:e.id, status: hasResult(e.id) ? 'done' : '' })),
    ...M.map(m => { const o = m.base || m; return { key:m.id, day:o.day, time:o.time, title:`${EV[m.ev]?.name || m.ev} · ${m.round}: ${m.a} vs ${m.b}`, venue:o.venue, cat:EV[m.ev]?.cat, ev:m.ev, match:m.id, status:m.status }; })
  ];
  const all = [...items, ...C.add.map(a => ({ ...a, key:`a:${a.id}` }))].map(i => {
    const o = C.sched[i.key]; if (!o) return i;
    const day = o.day !== undefined ? o.day : i.day, time = o.time || i.time;
    const moved = day !== i.day || time !== i.time;
    const f = i.day ? { day:i.day, time:i.time } : o.from;   // first planned time, or where it was before it was last moved
    const was = moved && f && (f.day !== day || f.time !== time) ? (day !== f.day ? `${dayShort(f.day)} ${f.time}` : f.time) : '';
    return { ...i, day, time, venue:o.venue || i.venue, note:o.note || '', was };
  });
  return all.filter(i => cat === 'all' || i.cat === cat).sort(byTime);
}
function schedRow(i) {
  const st = i.status || '';
  const act = i.match ? `<button class="linkbtn" type="button" data-act="live-open" data-id="${i.match}">${st === 'live' ? 'Watch live' : st === 'done' ? 'Result' : 'Match page'}</button>`
    : i.bracket ? `<a class="linkbtn" href="#brackets" data-act="to-bracket" data-v="${i.bracket}">Bracket</a>`
    : i.ev && EV[i.ev]?.format === 'stage' ? `<a class="linkbtn" href="#brackets" data-act="to-bracket" data-v="${i.ev}">Line-up</a>`
    : i.ev && st === 'done' ? `<a class="linkbtn" href="#leaderboard">Result</a>`
    : i.ev ? `<button class="linkbtn" type="button" data-act="ev-open" data-id="${i.ev}">Details</button>` : '';
  const tag = (i.note ? `<span class="tag note ${i.note.toLowerCase()}">${esc(i.note)}</span>` : '') + (st === 'live' ? '<span class="tag live"><i class="pulse" aria-hidden="true"></i>Live</span>' : st === 'done' ? '<span class="tag">Finished</span>' : '');
  return `<div class="s-item ${st}${i.note === 'Cancelled' ? ' cancelled' : ''}"><div class="s-time">${i.showDate && i.day ? `<small class="s-date">${esc(dayShort(i.day))}</small>` : ''}${i.day ? esc(i.time) : 'TBA'}${i.was ? `<s>${esc(i.was)}</s>` : ''}</div>
    <div><div class="s-title">${catDot(i.cat)}${nb(i.title)}</div><div class="s-where">${esc(i.venue)}</div></div>
    <div class="s-act">${tag}${act}</div></div>`;
}
V.schedule = () => `
  ${pageHead('Schedule', 'Every event, match and ceremony, week by week. If anything moves, the new time shows here with the old one crossed out.')}
  <section class="band">
    <div class="wrap">
      <div class="filters"><div class="chips" id="schedChips" role="group" aria-label="Category">${catChips('schedCat', ui.schedCat, schedItems())}</div></div>
      <div id="schedList">${schedList()}</div>
    </div>
  </section>`;
/* week by week: earlier weeks folded away, then this week, next week, later weeks, then anything without a date */
function schedWeeks(list) {
  const thisW = weekOf(todayISO()), groups = new Map(), tba = [];
  list.forEach(i => { if (!i.day) { tba.push(i); return; } const w = weekOf(i.day); if (!groups.has(w)) groups.set(w, []); groups.get(w).push(i); });
  return { weeks: [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])), tba, thisW };
}
function weekHtml(items) {
  const today = todayISO();
  let out = '', last = '';
  items.forEach(i => {
    if (i.day !== last) { last = i.day; out += `<h4 class="s-day${i.day === today ? ' today' : ''}">${i.day === today ? 'Today · ' : ''}${esc(dayLabel(i.day))}</h4>`; }
    out += schedRow(i);
  });
  return `<div class="sched">${out}</div>`;
}
function schedList() {
  const list = schedItems(ui.schedCat);
  if (!list.length) return '<p class="empty">Nothing in this category yet.</p>';
  const { weeks, tba, thisW } = schedWeeks(list);
  const past = weeks.filter(([w]) => w < thisW), rest = weeks.filter(([w]) => w >= thisW);
  return `${past.length ? (ui.schedPast
      ? past.map(([w, items]) => `<section class="s-week past"><h3>${esc(weekLabel(w))}</h3>${weekHtml(items)}</section>`).join('') + '<button class="btn ghost btn-sm plain" type="button" data-act="sched-past"><span>Hide earlier weeks</span></button>'
      : `<button class="btn ghost btn-sm plain" type="button" data-act="sched-past"><span>Show earlier weeks (${past.length})</span></button>`) : ''}
    ${rest.map(([w, items]) => `<section class="s-week"><h3>${esc(weekLabel(w))}</h3>${weekHtml(items)}</section>`).join('')}
    ${!rest.length && !tba.length ? '<p class="empty">Nothing coming up yet. New dates show here as soon as they’re set.</p>' : ''}
    ${tba.length ? `<section class="s-week"><h3>Date to be announced</h3><div class="sched">${tba.map(schedRow).join('')}</div></section>` : ''}`;
}

/* live */
V.live = () => {
  if (!matchById(ui.liveSel)) ui.liveSel = (M.find(m => m.status === 'live') || M.find(m => m.status === 'upcoming') || M[0] || {}).id;
  return `
  ${pageHead('Live scores', 'Scores and commentary come straight from the scorekeeper on the field. This page updates by itself, no refreshing. <a href="#commentary">Read the live commentary</a>.')}
  <section class="band">
    <div class="wrap live-layout">
      <div id="liveMain">${liveMain()}</div>
      <div class="side-stack" id="liveSide" data-sig="${sig()}">${liveSide()}</div>
    </div>
  </section>
  <section class="band soot">
    <div class="wrap">
      ${sh('Results', ['leaderboard', 'Leaderboard'])}
      <div id="resultsBox">${resultsHtml()}</div>
    </div>
  </section>`;
};
function resultsHtml() {
  const done = M.filter(m => m.status === 'done').sort((a, b) => (b.day + b.time).localeCompare(a.day + a.time));
  const wins = allResults().sort((a, b) => (b.t || 0) - (a.t || 0));
  const winner = m => m.decider || (m.sa > m.sb ? m.a : m.sb > m.sa ? m.b : null);
  return `${wins.length ? `<h3 class="side-h" style="margin:0 0 10px">Event winners</h3><div class="podiums">${wins.map(r => `<div class="podium"><b>${esc(EV[r.ev]?.name || r.ev)}</b>
      <span><i class="p1">1st</i>${esc(r.p[0])}</span><span><i class="p2">2nd</i>${esc(r.p[1] || '–')}</span>${r.p[2] ? `<span><i class="p3">3rd</i>${esc(r.p[2])}</span>` : ''}</div>`).join('')}</div>` : ''}
    <h3 class="side-h" style="margin:22px 0 10px">Match results</h3>
    ${done.length ? `<div class="res-list">${done.map(m => { const w = winner(m); return `<button class="res" type="button" data-act="live-pick" data-id="${m.id}">
      <small>${esc(EV[m.ev].name)} · ${nb(m.round)}</small>
      <span class="res-row"><span class="${w === m.a ? 'win' : ''}">${esc(m.a)}</span><b>${sc(m.sa)} – ${sc(m.sb)}</b><span class="${w === m.b ? 'win' : ''}">${esc(m.b)}</span></span>
      ${w ? `<small class="res-w">${esc(w)} win${m.decider ? ` on ${tieWord(m.ev)}` : ''}</small>` : ''}</button>`; }).join('')}</div>` : '<p class="empty">No matches finished yet.</p>'}`;
}
function liveSide() {
  return ['live', 'upcoming'].map(st => {
    let list = M.filter(m => m.status === st).sort(byTime);
    if (!list.length) return '';
    const more = list.length > 5 ? list.length - 5 : 0; list = list.slice(0, 5);
    return `<div><h3 class="side-h">${st === 'live' ? 'Live now' : st === 'upcoming' ? 'Up next' : 'Finished'}</h3>
      <div class="side-list">${list.map(m => `<button class="mini" type="button" data-act="live-pick" data-id="${m.id}" aria-pressed="${m.id === ui.liveSel}">
        <span class="mn">${esc(m.a)} <span class="vs-s">vs</span> ${esc(m.b)}</span><span class="ms" data-score="${m.id}">${scoreHtml(m)}</span>
        <small>${esc(EV[m.ev].name)} · ${nb(m.round)}${m.status === 'live' ? `${m.clock ? ' · ' : ''}<span data-clock="${m.id}">${esc(clk(m.clock))}</span>` : m.status === 'upcoming' ? ` · ${esc(DAY[m.day].short)} ${esc(m.time)}` : ''}</small></button>`).join('')}</div>
      ${more ? `<p class="muted" style="font-size:14px;margin:8px 0 0">+${more} more on the <a href="#schedule">schedule</a></p>` : ''}</div>`;
  }).join('');
}
function liveMain() {
  const m = matchById(ui.liveSel);
  if (!m) return `<div class="plate"><h3 class="plate-title">No matches yet</h3><p class="muted" style="margin:0">Matches show up here once the draws are made. When one starts, the score updates here by itself.</p></div>`;
  const e = EV[m.ev];
  return `<div class="plate${m.status === 'live' ? ' hot' : ''}">
    <div class="m-top"><span class="m-ev">${catDot(e.cat)}${esc(e.name)} · ${nb(m.round)}</span>${statusTag(m)}</div>
    <div class="big-board"><div>${batchEl(m.a)}</div><div class="m-score" data-score="${m.id}">${scoreHtml(m)}</div><div>${batchEl(m.b)}</div></div>
    <p class="muted" style="text-align:center;font-size:14.5px;margin-top:-6px">${esc(m.venue)} · ${esc(whenTxt(m))}</p>
    <div class="upd-h"><h3 class="side-h" style="margin:0">Updates from the field</h3><button class="linkbtn" type="button" data-act="chat-full" data-id="${m.id}">Full screen ⤢</button></div>
    <ul class="feed chat" id="feed-${m.id}">${feedItems(m)}</ul>
  </div>`;
}
const clockTime = t => t ? new Date(t).toLocaleTimeString([], { hour:'numeric', minute:'2-digit' }) : '';
const feedItems = m => m.feed.length ? m.feed.map((f, i) => `<li class="msg${f.k ? ' key' : ''}${i === 0 && f.fresh ? ' newest' : ''}"><span class="av" aria-hidden="true"><img src="img/agni-flame-sm.png" alt=""></span><div class="bub"><p>${esc(f.x)}</p><time>${esc(clockTime(f.at))}</time></div></li>`).join('')
  : '<li class="msg-empty">Updates from the field will appear here once the match starts.</li>';

/* brackets */
function bracketHtml(key) {
  const B = resolveBracket(key), R = B.rounds, last = R[R.length - 1].games[0];
  const row = (t, s, g) => `<div class="bm-row ${!t ? 'tbd' : g.winner ? (g.winner === t ? 'w' : 'l') : ''}"><span>${t ? esc(t) : 'To be decided'}</span><span>${s == null ? '' : sc(s)}</span></div>`;
  const slot = (g, r, gi) => {
    const meta = g[4] === 'live' ? 'Live' : g[4] === 'done' ? (g[5] ? esc(g[5]) : 'Final score') : `${esc(DAY[r.day].short)} · ${esc(r.times[gi])}`;
    const inner = `<span class="bm-meta">${meta}</span>${row(g[0], g[2], g)}${row(g[1], g[3], g)}`;
    return `<div class="slot">${g.matchId ? `<button type="button" class="bm ${g[4] === 'live' ? 'live' : ''}" data-act="live-open" data-id="${g.matchId}" aria-label="Open match ${esc(g[0])} against ${esc(g[1])}">${inner}</button>` : `<div class="bm">${inner}</div>`}</div>`;
  };
  const col = r => {
    const s = r.games.map((g, gi) => slot(g, r, gi));
    let inner = '';
    if (s.length > 1) for (let i = 0; i < s.length; i += 2) inner += `<div class="pair">${s[i]}${s[i + 1] || ''}</div>`;
    else inner = s[0];
    return `<div class="round"><h3>${esc(r.name)}<small>${esc(DAY[r.day].label)}</small></h3><div class="round-col">${inner}</div></div>`;
  };
  return `<div class="bracket-scroll" tabindex="0" aria-label="${esc(B.name)} bracket"><div class="bracket" style="--rounds:${R.length + 1}">
    ${R.map(col).join('')}
    <div class="round"><h3>Champion<small>${esc(DAY[R[R.length - 1].day].label)}</small></h3><div class="round-col"><div class="slot"><div class="champ${last.winner ? ' won' : ''}"><img src="img/agni-flame-sm.png" alt="" width="56" height="93"><b>${last.winner ? esc(last.winner) : 'TBD'}</b><small>${last.winner ? `${esc(B.name)} champions` : 'Decided in the final'}</small></div></div></div></div>
  </div></div>`;
}
/* matchups published from the Match Desk (desk.html). Same browser storage in the prototype; Supabase on the real site. */
const published = () => publishedDraws();   // Match Desk draws, with the Control room's scores and winners on top
const bracketKeys = () => { const P = published(); return [...Object.keys(P), ...Object.keys(BRACKETS).filter(k => !P[k])]; };
const bracketName = k => (published()[k]?.fmt === 'stage' ? 'Cultural line-up' : published()[k]?.name) || BRACKETS[k]?.name || k;
const boxHtml = k => { const P = published()[k]; return P ? pubHtml(P) : bracketHtml(k); };
function pubHtml(P) {
  const when = new Date(P.at).toLocaleString([], { weekday:'short', hour:'2-digit', minute:'2-digit' });
  const head = `<p class="pub-meta"><span class="tag ok">Published</span> Updated ${esc(when)} · ${P.fmt === 'knockout' ? 'Knockout' : P.fmt === 'league' ? 'League: everyone plays everyone' : 'Judged: running order'}</p>`;
  if (P.fmt === 'knockout') {
    const R = P.rounds, fin = P.matches.find(m => m.r === R.length - 1);
    const val = (m, t) => m.st !== 'done' || m.bye ? '' : m.pick || m.wo ? (m.w === t ? (m.wo ? 'W/O' : '✓') : '') : (t === m.a ? m.sa : m.sb);
    const row = (t, m) => `<div class="bm-row ${!t ? 'tbd' : m.st === 'done' && !m.bye ? (m.w === t ? 'w' : 'l') : ''}"><span>${t ? esc(t) : m.bye ? 'Bye' : 'To be decided'}</span><span>${val(m, t)}</span></div>`;
    const slot = m => `<div class="slot"><div class="bm ${m.st === 'live' ? 'live' : ''}"><span class="bm-meta">${m.bye ? 'Bye' : m.st === 'done' ? (m.wo ? 'Walkover' : 'Result') : m.st === 'live' ? 'Live' : 'Upcoming'}</span>${row(m.a, m)}${row(m.b, m)}</div></div>`;
    const col = (r, ri) => { const s = P.matches.filter(m => m.r === ri).sort((x, y) => x.i - y.i).map(slot); let inner = ''; if (s.length > 1) for (let i = 0; i < s.length; i += 2) inner += `<div class="pair">${s[i]}${s[i + 1] || ''}</div>`; else inner = s[0]; return `<div class="round"><h3>${esc(r.name)}<small>&nbsp;</small></h3><div class="round-col">${inner}</div></div>`; };
    return head + `<div class="bracket-scroll" tabindex="0" aria-label="${esc(P.name)} bracket"><div class="bracket" style="--rounds:${R.length + 1}">${R.map(col).join('')}
      <div class="round"><h3>Champion<small>&nbsp;</small></h3><div class="round-col"><div class="slot"><div class="champ${fin.st === 'done' ? ' won' : ''}"><img src="img/agni-flame-sm.png" alt="" width="56" height="93"><b>${fin.st === 'done' ? esc(fin.w) : 'TBD'}</b><small>${fin.st === 'done' ? `${esc(P.name)} champions` : 'Decided in the final'}</small></div></div></div></div></div></div>`;
  }
  if (P.fmt === 'stage') {
    return `<p class="pub-meta"><span class="tag ok">Published</span> Updated ${esc(when)} · ${P.items.length} acts · ${esc(P.start)}–${esc(P.endsAt)}</p>
      <div class="scroll"><table class="lineup"><thead><tr><th>On stage</th><th>Act</th><th class="hide-sm">Batch</th><th>Backstage by</th></tr></thead><tbody>${P.items.map(x => `<tr><td class="num lt">${esc(x.start)}<small>–${esc(x.end)}</small></td><td><b>${esc(x.label)}</b><small class="muted">${esc(x.type)} · ${x.mins} min</small></td><td class="hide-sm num">${esc(x.batch)}</td><td class="num rb">${esc(x.report)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  if (P.fmt === 'league') {
    const T = {};
    P.matches.forEach(m => [m.a, m.b].forEach(t => { T[t] = T[t] || { t, p:0, w:0, d:0, l:0, f:0, a:0, pts:0 }; }));
    P.matches.filter(m => m.st === 'done').forEach(m => { const A = T[m.a], B = T[m.b]; A.p++; B.p++; A.f += m.sa; A.a += m.sb; B.f += m.sb; B.a += m.sa; if (m.sa > m.sb) { A.w++; B.l++; A.pts += 3; } else if (m.sb > m.sa) { B.w++; A.l++; B.pts += 3; } else { A.d++; B.d++; A.pts++; B.pts++; } });
    const rows = Object.values(T).sort((x, y) => y.pts - x.pts || (y.f - y.a) - (x.f - x.a));
    return head + `<div class="duo"><div><h3 class="side-h">Table</h3><table class="lbt"><thead><tr><th>#</th><th>Team</th><th class="r">P</th><th class="r">W</th><th class="r hide-sm">D</th><th class="r hide-sm">L</th><th class="r">Pts</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td class="num">${i + 1}</td><td>${esc(r.t)}</td><td class="r">${r.p}</td><td class="r">${r.w}</td><td class="r hide-sm">${r.d}</td><td class="r hide-sm">${r.l}</td><td class="r num pts">${r.pts}</td></tr>`).join('')}</tbody></table></div>
      <div><h3 class="side-h">Fixtures</h3>${P.rounds.map((r, ri) => `<p class="fx-r">${esc(r.name)}</p>` + P.matches.filter(m => m.r === ri).map(m => `<div class="fx"><span class="${m.st === 'done' && m.sa > m.sb ? 'w' : ''}">${esc(m.a)}</span><b>${m.st === 'done' ? `${m.sa}–${m.sb}` : 'vs'}</b><span class="${m.st === 'done' && m.sb > m.sa ? 'w' : ''}">${esc(m.b)}</span></div>`).join('')).join('')}</div></div>`;
  }
  const scored = Object.keys(P.scores || {}).length === P.order.length && P.order.length;
  const list = scored ? [...P.order].sort((a, b) => P.scores[b] - P.scores[a]) : P.order;
  return head + `<h3 class="side-h">${scored ? 'Final ranking' : 'Running order'}</h3><ol class="run">${list.map((t, i) => `<li class="${scored && i < 3 ? 'p' + (i + 1) : ''}"><span class="rn">${i + 1}</span><span>${esc(t)}</span>${scored ? `<b>${esc(P.scores[t])}</b>` : ''}</li>`).join('')}</ol>`;
}
V.brackets = () => {
  const keys = bracketKeys(); if (!keys.includes(ui.bracket)) ui.bracket = keys[0];
  return `
  ${pageHead('Matchups & brackets', 'Who plays whom, round by round. Charts go up once payments close, and winners move forward as results come in.')}
  <section class="band">
    <div class="wrap">
      <p class="capnote" style="max-width:820px;margin-bottom:22px"><b>Heads up:</b> if a team doesn’t show up for its match, it loses by walkover, and the organisers may change matchups. Check this page again before you play.</p>
      <div class="chips" role="group" aria-label="Competition" style="margin-bottom:26px">${keys.map(k => `<button class="chip" type="button" data-act="bracket" data-v="${k}" aria-pressed="${ui.bracket === k}">${esc(bracketName(k))}</button>`).join('')}</div>
      ${keys.length ? `<div id="bracketBox">${boxHtml(ui.bracket)}</div>
      <p class="muted swipe-hint">Swipe sideways to see the later rounds.</p>` : '<p class="empty">No draws yet. Matchups go up here once the organisers make the draw.</p>'}
      <p class="muted" style="font-size:15px;margin-top:18px">Judged events (singing, dance, quiz…) show their running order here once it’s published. Results go to the <a href="#leaderboard">leaderboard</a>.</p>
    </div>
  </section>`;
};

/* leaderboard */
V.leaderboard = () => {
  const rows = standings();
  const res = allResults().sort((a, b) => (b.t || 0) - (a.t || 0));
  return `
  ${pageHead('Batch leaderboard', 'Every result earns points for the batch. The batch with the most points at the closing ceremony takes the Agni trophy.')}
  <section class="band">
    <div class="wrap duo">
      <div id="lbMain">${sh('Standings')}${lbRows()}</div>
      <div>${sh('How points work')}
        <div class="points-rules"><div><b>10</b><span>1st place</span></div><div><b>6</b><span>2nd place</span></div><div><b>3</b><span>3rd place</span></div><div><b>1</b><span>each event entered</span></div></div>
        <p class="muted" style="margin-top:16px;font-size:15px">Team events and solo events score the same. Knockout events award 1st and 2nd to the two finalists. Ties are split by the number of first places.</p>
      </div>
    </div>
  </section>
  <section class="band soot">
    <div class="wrap duo">
      <div>${sh('Full table')}
        <table class="lbt">
          <thead><tr><th>#</th><th>Batch</th><th class="r" title="First places">1st</th><th class="r hide-sm" title="Second places">2nd</th><th class="r hide-sm" title="Third places">3rd</th><th class="r hide-sm">Events</th><th class="r">Points</th></tr></thead>
          <tbody>${rows.map((r, i) => `<tr class="${r.b === FEST.host ? 'host' : ''}"><td class="num">${i + 1}</td><td class="num bname">${esc(r.b)}${r.b === FEST.host ? ' <span class="tag gold">Host</span>' : ''}</td>
            <td class="r"><i class="medal m-g" aria-hidden="true"></i>${r.g}</td><td class="r hide-sm"><i class="medal m-s" aria-hidden="true"></i>${r.s}</td><td class="r hide-sm"><i class="medal m-b" aria-hidden="true"></i>${r.b3}</td><td class="r hide-sm">${r.ev}</td><td class="r num pts">${r.pts}</td></tr>`).join('')}</tbody>
        </table>
      </div>
      <div>${sh('Latest results')}
        <div class="results">${res.length ? res.map(r => `<div class="res"><b>${esc(EV[r.ev].name)}</b><span>${r.p.map((b, i) => b ? `<span class="place"><i class="medal ${['m-g', 'm-s', 'm-b'][i]}" aria-hidden="true"></i>${esc(b)}</span>` : '').join('')}</span></div>`).join('') : '<p class="empty">No results yet.</p>'}</div>
      </div>
    </div>
  </section>`;
};

/* ---------------- enroll wizard ---------------- */
const stepNames = () => W.ev && isFree(EV[W.ev]) ? ['Event', 'Your act', 'Confirm', 'Done'] : ['Event', 'Details', 'Confirm', 'Pay'];
V.enroll = () => `
  ${pageHead('Enroll', 'Pick an event, add your details and your team, pay the fee, and you’re in. Takes about two minutes.')}
  <section class="band">
    <div class="wrap enroll-layout">
      <div class="wiz" id="wiz">${wizHtml()}</div>
      <aside class="enroll-side side-stack">
        <div class="plate" id="statusBox">
          <h3 class="plate-title">Check my status</h3>
          <p class="muted" style="font-size:15px">Enter the code you got when you enrolled.</p>
          <form data-form="status" class="inline-form" novalidate>
            <input id="statusCode" placeholder="e.g. AGNI-MD10-1234" autocomplete="off" aria-label="Enrollment code" style="text-transform:uppercase">
            <button class="btn btn-sm plain" type="submit"><span>Check</span></button>
          </form>
          <div id="statusOut" style="margin-top:14px" aria-live="polite"></div>
        </div>
        <div class="plate">
          <h3 class="plate-title">The rules in short</h3>
          <ol class="how">
            <li><b>One batch per team</b>Every teammate must be from the captain’s batch.</li>
            <li><b>As many teams as you like</b>A batch can enter more than one team or player in an event. Your rep checks every entry.</li>
            <li><b>Pay within 48 hours</b>Unpaid entries are cancelled and the slot is freed.</li>
            <li><b>Check in on the day</b>Show your code at the venue desk.</li>
          </ol>
        </div>
      </aside>
    </div>
  </section>`;

function wizSteps() {
  return `<ol class="steps" aria-label="Progress">${stepNames().map((n, i) => `<li class="${W.step === i + 1 ? 'on' : W.step > i + 1 ? 'done' : ''}" ${W.step === i + 1 ? 'aria-current="step"' : ''}><b>${i + 1}</b>${n}</li>`).join('')}</ol>`;
}
const wizHtml = () => wizSteps() + [wizEvent, wizDetails, wizPay, wizDone][W.step - 1]();
function wizEvent() {
  const list = EVENTS.filter(e => W.cat === 'all' || e.cat === W.cat);
  return `<h2 tabindex="-1">Choose your event</h2><p class="lead">Tap an event to continue. Cultural acts are free. Solo events cost per person; team events cost per team, paid by the captain.</p>
    <div class="chips" role="group" aria-label="Category">${catChips('wizCat', W.cat, EVENTS)}</div>
    <div class="pick" role="group" aria-label="Events">${list.map(e => `<button type="button" data-act="wiz-ev" data-id="${e.id}" aria-pressed="${W.ev === e.id}">
      <b>${esc(e.name)}</b><span>${fmtFormat(e)} · ${esc(DAY[e.day].label)}</span><span class="p-fee">${fee(e)} ${perLabel(e)}</span></button>`).join('')}</div>
    ${W.ev ? `<div class="wiz-nav"><span></span><button class="btn" type="button" data-act="wiz-next"><span>Continue with ${esc(EV[W.ev].name)}</span></button></div>` : ''}`;
}
function fieldHtml(id, label, val, opts = {}) {
  const err = W.errors[id];
  const input = opts.select
    ? `<select id="w-${id}" data-w="${id}"><option value="">Choose…</option>${opts.select.map(o => `<option${o === val ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`
    : `<input id="w-${id}" data-w="${id}" value="${esc(val)}" ${opts.type ? `type="${opts.type}"` : ''} ${opts.ph ? `placeholder="${esc(opts.ph)}"` : ''} ${opts.ac ? `autocomplete="${opts.ac}"` : ''} ${opts.im ? `inputmode="${opts.im}"` : ''}>`;
  return `<div class="field${err ? ' bad' : ''}"><label for="w-${id}">${label}</label>${input}${opts.hint ? `<span class="hint">${esc(opts.hint)}</span>` : ''}<span class="err">${esc(err || '')}</span></div>`;
}
function slotNote() {
  const e = EV[W.ev];
  if (!W.batch) return '';
  if (!e.slots) { const k = taken(e, W.batch); return `<p class="capnote" id="slotNote">${esc(W.batch)} has ${k ? plural(k, e.type === 'team' ? 'team' : 'entry', e.type === 'team' ? 'teams' : 'entries') : 'nothing'} in ${nb(e.name)} so far. There’s no limit per batch.${e.type === 'team' ? ` All teammates are entered under ${esc(W.batch)}.` : ''}</p>`; }
  const left = e.slots - taken(e, W.batch);
  if (left <= 0) return `<p class="capnote bad-note" role="alert" id="slotNote">${esc(W.batch)} has already used ${e.slots === 1 ? 'its 1 slot' : `all ${e.slots} slots`} for ${nb(e.name)}. Ask your batch rep whether a spot can be freed, or pick another event.</p>`;
  return `<p class="capnote" id="slotNote">${esc(W.batch)} has ${plural(left, 'slot', 'slots')} left for ${nb(e.name)}.${e.type === 'team' ? ` All teammates are entered under ${esc(W.batch)}.` : ''}</p>`;
}
function wizAct(e) {
  return `<h2 tabindex="-1">Tell us about your act</h2>
    <p class="lead">${esc(e.name)} · free · each act is a separate entry <button class="linkbtn" type="button" data-act="wiz-step" data-v="1">Change event</button></p>
    ${fieldHtml('team', 'Name of the act', W.team, { ph:'e.g. MD12 Bhangra crew, or Meera – Malayalam song' })}
    <div class="row2">${fieldHtml('actType', 'What kind of act?', W.actType, { select:ACT_TYPES })}${fieldHtml('mins', `Minutes on stage (max ${e.maxMin})`, W.mins, { type:'number', im:'numeric', ph:'e.g. 5', hint:'Including setup. Your slot is planned from this.' })}</div>
    <div class="row2">${fieldHtml('name', 'Contact person’s full name', W.name, { ac:'name' })}${fieldHtml('batch', 'Batch', W.batch, { select:BATCHES })}</div>
    <div class="row2">${fieldHtml('phone', 'WhatsApp / phone', W.phone, { type:'tel', ac:'tel', im:'tel', ph:'+995 5xx xx xx xx', hint:'We send your slot time here.' })}${fieldHtml('size', 'How many people on stage?', W.size, { type:'number', im:'numeric' })}</div>
    <div class="field"><label for="w-names">Performers’ names (optional)</label><textarea id="w-names" data-w="names" placeholder="One per line, or separated by commas">${esc(W.names)}</textarea></div>
    <div class="field"><label for="w-needs">Anything you need on stage? (optional)</label><textarea id="w-needs" data-w="needs" placeholder="Mics, a chair, a keyboard, your track played from a pen drive…" style="min-height:90px">${esc(W.needs)}</textarea></div>
    <div class="wiz-nav"><button class="btn dark plain" type="button" data-act="wiz-step" data-v="1"><span>Back</span></button><button class="btn" type="button" data-act="wiz-next"><span>Next: check and confirm</span></button></div>`;
}
function wizDetails() {
  const e = EV[W.ev], team = e.type === 'team';
  if (e.type === 'act') return wizAct(e);
  if (team && !W.members.length) W.members = Array.from({ length: e.min - 1 }, () => ({ name:'' }));
  const size = 1 + W.members.length;
  return `<h2 tabindex="-1">${team ? 'Captain & team' : 'Your details'}</h2>
    <p class="lead">${esc(e.name)} · ${fmtFormat(e)} · ${fee(e)} ${perLabel(e)} <button class="linkbtn" type="button" data-act="wiz-step" data-v="1">Change event</button></p>
    ${team ? fieldHtml('team', 'Team name', W.team, { ph:'e.g. MD12 Strikers' }) : ''}
    <div class="row2">${fieldHtml('name', team ? 'Captain’s full name' : 'Full name', W.name, { ac:'name', ph:'As on your student ID' })}${fieldHtml('batch', 'Batch', W.batch, { select:BATCHES })}</div>
    <div id="slotBox">${slotNote()}</div>
    <div class="row2">${fieldHtml('phone', 'WhatsApp / phone', W.phone, { type:'tel', ac:'tel', im:'tel', ph:'+995 5xx xx xx xx', hint:'Only organisers and your batch rep see this.' })}${fieldHtml('sid', 'Student ID (optional)', W.sid, { ph:'e.g. 2023-01234' })}</div>
    ${team ? `
      <h3 style="margin:10px 0 4px">Teammates <span class="muted" style="font-weight:500">· ${size} of ${e.min === e.max ? e.max : `${e.min}–${e.max}`} including you</span></h3>
      <div id="members">${W.members.map((m, i) => `<div class="member">
        <span class="mi" aria-hidden="true">${i + 2}</span>
        <div class="field${W.errors['m' + i] ? ' bad' : ''}"><label class="sr-only" for="m-n-${i}">Teammate ${i + 2} full name</label><input id="m-n-${i}" data-m="${i}" data-f="name" value="${esc(m.name)}" placeholder="Teammate ${i + 2} full name" autocomplete="off"><span class="err">${esc(W.errors['m' + i] || '')}</span></div>
        <button class="x" type="button" data-act="mem-del" data-i="${i}" aria-label="Remove teammate ${i + 2}" ${size <= e.min ? 'disabled' : ''}>×</button></div>`).join('')}</div>
      <div style="margin-top:12px" id="memAddBox">${size < e.max ? `<button class="btn ghost btn-sm plain" type="button" data-act="mem-add"><span>+ Add teammate</span></button>` : `<span class="muted" style="font-size:14px">Team is full (${e.max} max).</span>`}</div>
      ${W.errors.members ? `<p class="err" style="display:block;margin-top:10px">${esc(W.errors.members)}</p>` : ''}` : ''}
    <div class="wiz-nav"><button class="btn dark plain" type="button" data-act="wiz-step" data-v="1"><span>Back</span></button><button class="btn" type="button" data-act="wiz-next"><span>Next: payment</span></button></div>`;
}
/* entry codes: random so two phones enrolling at the same moment never get the same one */
function newCode(batch) {
  const used = new Set(S.entries.map(x => x.code));
  for (let i = 0; i < 50; i++) { const c = `AGNI-${batch}-${Math.floor(1000 + Math.random() * 9000)}`; if (!used.has(c)) return c; }
  return `AGNI-${batch}-${Date.now().toString(36).slice(-5).toUpperCase()}`;
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function payMsg(r) {
  const e = EV[r.ev];
  return [`Hi! I've enrolled in Agni 5.0.`, `Event: ${e.name}`, `Batch: ${r.batch}`,
    r.team ? `Team: ${r.team} (${r.members.length} players)` : `Name: ${r.name}`, r.team ? `Captain: ${r.name}` : null,
    `Code: ${r.code}`, `Fee: ₾${e.fee} ${perLabel(e)}`, `Please send me the payment details.`].filter(Boolean).join('\n');
}
const waLink = r => `https://wa.me/${PAY_CONTACTS[EV[r.ev].cat].wa}?text=${encodeURIComponent(payMsg(r))}`;
function wizPay() {
  const e = EV[W.ev], team = e.type === 'team', pc = PAY_CONTACTS[e.cat];
  const code = W.code || (W.code = newCode(W.batch));
  if (e.type === 'act') return `<h2 tabindex="-1">Check and confirm</h2><p class="lead">Make sure everything is right. Entry is free.</p>
    <div class="plate"><dl class="sum">
      <div><dt>Act</dt><dd>${esc(W.team)}</dd></div><div><dt>Kind</dt><dd>${esc(W.actType)}</dd></div><div><dt>Time on stage</dt><dd>${esc(W.mins)} min</dd></div>
      <div><dt>On stage</dt><dd>${esc(W.size)} ${+W.size === 1 ? 'person' : 'people'}</dd></div>${W.names.trim() ? `<div><dt>Performers</dt><dd>${esc(W.names.trim().split(/\n|,/).map(x => x.trim()).filter(Boolean).join(', '))}</dd></div>` : ''}
      <div><dt>Contact</dt><dd>${esc(W.name)} · ${esc(W.batch)}</dd></div><div><dt>Show</dt><dd>${esc(e.day ? `${dayLabel(e.day)} · from ${e.time}` : 'Date to be announced')} · ${esc(e.venue)}</dd></div>
      <div><dt>Your code</dt><dd class="code">${esc(code)}</dd></div></dl></div>
    <ol class="how" style="margin-top:22px">
      <li><b>Confirm below</b>Your act goes to your batch rep for approval.</li>
      <li><b>Get your slot</b>The organisers plan the running order and publish everyone’s time on the Line-up page. We also message you on WhatsApp.</li>
      <li><b>Be backstage on time</b>20 minutes before your slot.</li>
    </ol>
    <label class="check${W.errors.agree ? ' bad' : ''}"><input type="checkbox" data-act-change="agree" ${W.agree ? 'checked' : ''}><span>I’ve read the rules, and I’ll keep my act within the minutes I asked for.</span></label>
    ${W.errors.agree ? `<p class="err" style="display:block;margin-top:-8px">${esc(W.errors.agree)}</p>` : ''}
    <div class="wiz-nav"><button class="btn dark plain" type="button" data-act="wiz-step" data-v="2"><span>Back</span></button><button class="btn" type="button" data-act="wiz-submit"><span>Enter my act</span></button></div>`;
  return `<h2 tabindex="-1">Check and confirm</h2><p class="lead">Make sure everything is right. After you confirm, you’ll message the ${esc(CAT[e.cat].name.toLowerCase())} payments team on WhatsApp to pay.</p>
    <div class="plate">
      <dl class="sum">
        <div><dt>Event</dt><dd>${esc(e.name)}</dd></div>
        <div><dt>${team ? 'Team' : 'Name'}</dt><dd>${esc(team ? `${W.team} (${1 + W.members.length} players)` : W.name)}</dd></div>
        ${team ? `<div><dt>Players</dt><dd>${esc([W.name, ...W.members.map(m => m.name)].join(', '))}</dd></div>` : ''}
        <div><dt>Batch</dt><dd>${esc(W.batch)}</dd></div>
        <div><dt>When</dt><dd>${esc(whenTxt(e))} · ${esc(e.venue)}</dd></div>
        <div><dt>Your code</dt><dd class="code">${esc(code)}</dd></div>
      </dl>
      <div class="total"><span class="muted">Entry fee, ${perLabel(e)}</span><b>${fee(e)}</b></div>
    </div>
    <ol class="how" style="margin-top:22px">
      <li><b>Confirm below</b>Your spot is held for 48 hours.</li>
      <li><b>Message ${esc(pc.name)}</b>One tap opens WhatsApp with your details already typed. Just press send.</li>
      <li><b>Pay and you’re done</b>They send you the bank details, and mark you as paid once the money arrives.</li>
    </ol>
    <label class="check${W.errors.agree ? ' bad' : ''}"><input type="checkbox" data-act-change="agree" ${W.agree ? 'checked' : ''}><span>I’ve read the event rules, and I understand an unpaid entry is cancelled after 48 hours.</span></label>
    ${W.errors.agree ? `<p class="err" style="display:block;margin-top:-8px">${esc(W.errors.agree)}</p>` : ''}
    <div class="wiz-nav"><button class="btn dark plain" type="button" data-act="wiz-step" data-v="2"><span>Back</span></button><button class="btn" type="button" data-act="wiz-submit"><span>Confirm enrollment</span></button></div>`;
}
function wizDone() {
  const r = W.result, e = EV[r.ev], pc = PAY_CONTACTS[e.cat];
  if (e.type === 'act') return `<h2 tabindex="-1">Your act is in.</h2>
    <p class="lead">Entry is free, so there’s nothing to pay. Your time slot will be on the <a href="#brackets" data-act="to-bracket" data-v="${e.id}">Line-up page</a> once the organisers publish the running order.</p>
    <div class="ticket">
      <div class="t-main"><small>${esc(CAT[e.cat].name)} · ${esc(r.actType)}</small><h3>${esc(r.team)}</h3>
        <div class="t-grid"><div><small>Batch</small><b>${esc(r.batch)}</b></div><div><small>On stage</small><b>${r.members.length}</b></div><div><small>Minutes</small><b>${r.mins}</b></div>
          <div><small>Show</small><b>${esc(DAY[e.day].label)}</b></div><div><small>From</small><b>${esc(e.time)}</b></div><div><small>Venue</small><b>${esc(e.venue)}</b></div></div></div>
      <div class="t-stub"><small>Your code</small><span class="t-code">${esc(r.code)}</span><button class="copy" type="button" data-act="copy" data-v="${esc(r.code)}">Copy code</button></div>
    </div>
    ${trackHtml(r)}
    <div class="wiz-nav"><a class="btn ghost plain" href="#schedule"><span>See the schedule</span></a><button class="btn" type="button" data-act="wiz-reset"><span>Enter another act</span></button></div>`;
  return `<h2 tabindex="-1">You’re in. One last step: pay.</h2>
    <p class="lead">Tap the button to message ${esc(pc.name)} on WhatsApp. Your details are already typed in, so just press send.</p>
    <div class="wa-box">
      <a class="btn wa btn-lg plain" href="${esc(waLink(r))}" target="_blank" rel="noopener"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.1 5.1 0 0 0 1.1 2.7 11.6 11.6 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.2-.2-.4-.3z"/></svg>Message ${esc(pc.name)}</span></a>
      <details class="wa-preview"><summary>See the message</summary><pre>${esc(payMsg(r))}</pre><button class="copy" type="button" data-act="copy" data-v="${esc(payMsg(r))}">Copy message</button>
        <p class="muted" style="font-size:13.5px;margin:8px 0 0">WhatsApp didn’t open? Copy the message and send it to ${esc(pc.name)}: ${esc(pc.show)}</p></details>
    </div>
    <div class="ticket">
      <div class="t-main"><small>${esc(CAT[e.cat].name)} · ${fmtFormat(e)}</small><h3>${esc(e.name)}</h3>
        <div class="t-grid"><div><small>${r.team ? 'Team' : 'Name'}</small><b>${esc(r.team || r.name)}</b></div><div><small>Batch</small><b>${esc(r.batch)}</b></div><div><small>Players</small><b>${r.members.length}</b></div>
          <div><small>Day</small><b>${esc(DAY[e.day].label)}</b></div><div><small>Time</small><b>${esc(e.time)}</b></div><div><small>Venue</small><b>${esc(e.venue)}</b></div></div></div>
      <div class="t-stub"><small>Your code</small><span class="t-code">${esc(r.code)}</span><button class="copy" type="button" data-act="copy" data-v="${esc(r.code)}">Copy code</button></div>
    </div>
    ${trackHtml(r)}
    <div class="wiz-nav"><a class="btn ghost plain" href="#schedule"><span>See the schedule</span></a><button class="btn" type="button" data-act="wiz-reset"><span>Enroll in another event</span></button></div>`;
}
const methodLabel = x => x.method === 'free' ? 'Free' : x.method === 'cash' ? 'Cash' : x.method === 'transfer' ? 'Transfer' : 'Via WhatsApp';
const statusLabel = x => x.status === 'enrolled' && x.method === 'free' ? 'Waiting for approval' : STATUS[x.status].label;
const STATUS = { enrolled:{ i:1, label:'Payment pending' }, paid:{ i:2, label:'Paid, waiting for approval' }, confirmed:{ i:3, label:'Confirmed' }, checked:{ i:4, label:'Checked in' }, rejected:{ i:0, label:'Not approved' } };
function trackHtml(r) {
  const free = r.method === 'free';
  const idx = free ? { enrolled:1, confirmed:2, checked:3 }[r.status] ?? 0 : STATUS[r.status].i;
  const steps = free ? [['Entered', 'Code issued'], ['Approved', 'Your rep approves the act'], ['Backstage', 'Checked in on the night']]
    : [['Enrolled', 'Code issued'], ['Paid', 'Payments team marks it'], ['Confirmed', 'Rep approves your spot'], ['Checked in', 'At the venue']];
  return `<ol class="track" style="grid-template-columns:repeat(${steps.length},minmax(0,1fr))" aria-label="Entry status: ${esc(statusLabel(r))}">${steps.map((s, i) => `<li class="${i < idx ? 'done' : i === idx ? 'now' : ''}">${s[0]}<small>${s[1]}</small></li>`).join('')}</ol>`;
}
function wizValidate() {
  const e = EV[W.ev], er = {};
  if (W.step === 2) {
    if (W.name.trim().length < 3) er.name = 'Enter your full name.';
    if (!W.batch) er.batch = 'Choose your batch.';
    if ((W.phone.match(/\d/g) || []).length < 9) er.phone = 'Enter a phone number with at least 9 digits.';
    if (e.type === 'act') {
      if (W.team.trim().length < 2) er.team = 'Give your act a name.';
      if (!W.actType) er.actType = 'Pick the kind of act.';
      const mm = +W.mins; if (!(mm >= 1 && mm <= e.maxMin)) er.mins = `Between 1 and ${e.maxMin} minutes.`;
      const sz = +W.size; if (!(sz >= 1 && sz <= 40)) er.size = 'Enter how many people (1–40).';
    }
    if (e.type === 'team') {
      if (W.team.trim().length < 2) er.team = 'Give your team a name.';
      W.members.forEach((m, i) => { if (m.name.trim().length < 2) er['m' + i] = 'Enter this teammate’s name.'; });
      const size = 1 + W.members.length;
      if (size < e.min || size > e.max) er.members = `This event needs ${e.min}–${e.max} players including the captain.`;
    }
    if (W.batch && e.slots && taken(e, W.batch) >= e.slots) er.slot = 1;
    const digits = W.phone.replace(/\D/g, '');
    if (!er.phone && e.type !== 'act' && S.entries.some(x => x.ev === W.ev && x.phone.replace(/\D/g, '') === digits && x.status !== 'rejected')) er.phone = 'This number is already enrolled in this event.';
  }
  if (W.step === 3 && !W.agree) er.agree = 'Tick the box to confirm you’ve read the rules.';
  W.errors = er;
  return !Object.keys(er).length;
}
function wizRender(focus = 'top') {
  const box = $('#wiz'); if (!box) return;
  box.innerHTML = wizHtml();
  applyWidths(box);
  if (focus === 'none') return;
  const slot = W.errors.slot && $('#slotNote', box);
  if (slot) { slot.tabIndex = -1; slot.focus({ preventScroll:true }); slot.scrollIntoView({ block:'center', behavior: reduced ? 'auto' : 'smooth' }); return; }
  const bad = $('.bad input, .bad select', box);
  if (bad) { bad.focus(); return; }
  $('h2', box).focus({ preventScroll:true });
  box.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block:'start' });
}
function wizSubmit() {
  if (!wizValidate()) return wizRender();
  const e = EV[W.ev];
  let members = [W.name.trim(), ...W.members.map(m => m.name.trim())];
  if (e.type === 'act') { const given = W.names.trim() ? W.names.split(/\n|,/).map(x => x.trim()).filter(Boolean) : [W.name.trim()]; members = Array.from({ length: Math.max(+W.size, 1) }, (_, i) => given[i] || `Performer ${i + 1}`); }
  const entry = { code:W.code, ev:W.ev, batch:W.batch, name:W.name.trim(), team:e.type !== 'solo' ? W.team.trim() : '', members, phone:W.phone.trim(), method: isFree(e) ? 'free' : 'whatsapp', status:'enrolled', when:'just now', at:Date.now(),
    ...(e.type === 'act' ? { actType:W.actType, mins:+W.mins, needs:W.needs.trim() } : {}) };
  S.entries.unshift(entry); S.seq += 1; S.extraEnrolled += members.length; save();
  W.result = entry; backPush({ t:'wiz', from:W.step }); W.step = 4;
  wizRender();
  toast(`Enrolled! Your code is ${entry.code}`);
}
function wizReset(ev = null) {
  if (W.proofUrl) URL.revokeObjectURL(W.proofUrl);
  Object.assign(W, { step: ev ? 2 : 1, ev, cat:'all', actType:'', mins:'', size:'1', names:'', needs:'', team:'', members:[], method:'transfer', proof:null, proofUrl:'', agree:false, result:null, errors:{}, code:'' });
}

/* volunteer */
let volDone = null;
V.volunteer = () => `
  ${pageHead('Volunteer', `Agni runs on volunteers. ${volTotal() === 1 ? '1 person has' : volTotal() + ' people have'} signed up so far. Pick what you’d like to do and when you’re free.`)}
  <section class="band">
    <div class="wrap duo">
      <div id="volBox">${volDone ? volThanks() : volForm()}</div>
      <aside class="side-stack">
        ${photo('audience', 'A full Main Hall')}
        <div class="plate"><h3 class="plate-title">What happens next</h3>
          <ol class="how">
            <li><b>You sign up here</b>Takes a minute. Pick as many roles as you like.</li>
            <li><b>The organisers add you</b>You join the volunteer group for your role.</li>
            <li><b>You get a shift</b>Shifts go out a week before the fest, sized to the days you picked.</li>
            <li><b>Briefing on Day 1</b>15 minutes before the opening ceremony. Scorekeepers get a short demo of the scoring screen.</li>
          </ol></div>
      </aside>
    </div>
  </section>`;
function volForm() {
  return `<form class="plate" data-form="vol" novalidate>
    <h2 style="font-size:clamp(30px,4vw,40px);margin-bottom:18px">Sign up to help</h2>
    <div class="row2">
      <div class="field"><label for="v-name">Full name</label><input id="v-name" name="name" autocomplete="name" required><span class="err">Enter your name.</span></div>
      <div class="field"><label for="v-batch">Batch</label><select id="v-batch" name="batch" required><option value="">Choose…</option>${BATCHES.map(b => `<option>${b}</option>`).join('')}</select><span class="err">Choose your batch.</span></div>
    </div>
    <div class="field"><label for="v-phone">WhatsApp / phone</label><input id="v-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+995 5xx xx xx xx" required><span class="err">Enter a phone number with at least 9 digits.</span></div>
    <fieldset class="field fs" id="v-roles"><legend class="lbl">What would you like to do? Pick any</legend>
      <div class="opt-grid">${VOLUNTEER_ROLES.map(r => `<label class="opt"><input type="checkbox" name="role" value="${r.id}"><span><b>${esc(r.name)}</b><small>${esc(r.d)}</small></span></label>`).join('')}</div>
      <span class="err">Pick at least one role.</span></fieldset>
    <fieldset class="field fs" id="v-days"><legend class="lbl">When can you usually help?</legend>
      <div class="opt-grid">${[['weekdays', 'Weekdays', 'Mon to Fri'], ['weekends', 'Weekends', 'Sat and Sun'], ['evenings', 'Evenings', 'After classes']].map(([v, b, t]) => `<label class="opt"><input type="checkbox" name="day" value="${v}"><span><b>${b}</b><small>${t}</small></span></label>`).join('')}</div>
      <span class="err">Pick at least one.</span></fieldset>
    <div class="field"><label for="v-note">Anything we should know? (optional)</label><textarea id="v-note" name="note" placeholder="Skills, languages, times you’re busy…"></textarea></div>
    <button class="btn" type="submit"><span>Sign me up</span></button>
  </form>`;
}
function volThanks() {
  return `<div class="plate hot"><h2 tabindex="-1" style="font-size:clamp(30px,4vw,40px);margin-bottom:10px">You’re on the crew, ${esc(volDone.name.split(' ')[0])}</h2>
    <p class="muted">The organisers will add you to the volunteer group and send your shift before the fest.</p>
    <dl class="sum" style="margin:16px 0 22px"><div><dt>Batch</dt><dd>${esc(volDone.batch)}</dd></div><div><dt>Roles</dt><dd>${esc(volDone.roles.join(', '))}</dd></div><div><dt>Free</dt><dd>${esc(volDone.days.join(', '))}</dd></div></dl>
    <button class="btn ghost plain" type="button" data-act="vol-again"><span>Sign up someone else</span></button></div>`;
}

/* moderator tools: everyone who signed up to volunteer */
let volArm = '';
function volsReview() {
  const vs = S.vols || [];
  const wa = p => { const d = String(p || '').replace(/\D/g, ''); return d.length >= 9 ? `https://wa.me/${d}` : ''; };
  const ago = t => t ? new Date(t).toLocaleDateString('en-GB', { day:'numeric', month:'short' }) : '';
  return `<p class="muted" style="margin:-6px 0 16px;font-size:15px">Everyone who signed up on the Volunteer page. Only moderators can open this.</p>
    ${vs.length ? `<button class="btn ghost btn-sm plain" type="button" data-act="vols-copy" style="margin-bottom:14px"><span>Copy the list</span></button>` : ''}
    <h3>Signed up <span class="muted" style="font-weight:500">· ${vs.length}</span></h3>
    ${vs.length ? `<div class="mrev-list">${vs.map(v => `<div class="plate" style="margin:0 0 10px;padding:14px 16px">
      <b>${esc(v.name)}</b> <span class="muted">· ${esc(v.batch)}${v.at ? ' · ' + ago(v.at) : ''}</span><br>
      ${wa(v.phone) ? `<a href="${wa(v.phone)}" target="_blank" rel="noopener">${esc(v.phone)}</a>` : esc(v.phone || '')}
      <div class="muted" style="font-size:14.5px;margin-top:4px">${esc((v.roles || []).join(', '))} · ${esc((v.days || []).join(', '))}</div>
      ${v.note ? `<div style="font-size:14.5px;margin-top:4px">“${esc(v.note)}”</div>` : ''}
      <button class="btn ghost btn-sm plain" type="button" data-act="vol-del" data-id="${esc(v.id)}" style="margin-top:8px"><span>${volArm === v.id ? 'Tap again to remove' : 'Remove'}</span></button>
    </div>`).join('')}</div>` : '<p class="empty">No one has signed up yet.</p>'}`;
}

/* support */
let supportEv = '';
V.support = () => `
  ${pageHead('Support', 'Questions about an event? The common ones are answered below. Ask anything else and the organisers reply here, so everyone can see the answer.')}
  <section class="band">
    <div class="wrap duo">
      <div>
        ${sh('Frequently asked')}
        <div class="faq">${FAQ.map(f => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</div>
        <div style="margin-top:40px">${sh('Recent questions')}<div id="qList">${qList()}</div></div>
      </div>
      <aside class="side-stack">
        <form class="plate" data-form="ask" novalidate id="askForm">
          <h3 class="plate-title">Ask the organisers</h3>
          <div class="field"><label for="a-ev">Which event is it about?</label><select id="a-ev" name="ev"><option value="">General question</option>${EVENTS.map(e => `<option value="${e.id}"${supportEv === e.id ? ' selected' : ''}>${esc(e.name)}</option>`).join('')}</select></div>
          <div class="row2">
            <div class="field"><label for="a-batch">Batch</label><select id="a-batch" name="batch"><option value="">Choose…</option>${BATCHES.map(b => `<option>${b}</option>`).join('')}</select><span class="err">Choose your batch.</span></div>
            <div class="field"><label for="a-contact">WhatsApp (optional)</label><input id="a-contact" name="contact" type="tel" inputmode="tel" placeholder="For a private reply"></div>
          </div>
          <div class="field"><label for="a-q">Your question</label><textarea id="a-q" name="q" placeholder="e.g. Can our football team have 2 goalkeepers?"></textarea><span class="err">Write your question (at least 10 characters).</span></div>
          <button class="btn" type="submit"><span>Send question</span></button>
          <p class="muted" style="font-size:13.5px;margin:12px 0 0">Only organisers see your number. Your question shows publicly without your name.</p>
        </form>
        <div class="plate"><h3 style="margin-bottom:6px">On the day</h3><p class="muted" style="margin:0;font-size:15px">Find the help desk at the Main Hall entrance, or ask any volunteer in an Agni T-shirt. Help desk WhatsApp: to be added.</p></div>
      </aside>
    </div>
  </section>`;
function qList() {
  return S.questions.map(q => `<div class="q"><div class="q-top"><span class="tag">${esc(q.ev ? EV[q.ev].name : 'General')}</span><span>${esc(q.who)} · ${esc(q.when)}</span>${q.a ? '<span class="tag ok">Answered</span>' : '<span class="tag warn">Waiting for an answer</span>'}</div>
    <p>${esc(q.q)}</p>${q.a ? `<p class="a">${esc(q.a)}</p>` : ''}</div>`).join('');
}

/* gallery */
/* two albums: this year's photos, and highlights from earlier Agni fests (sorted by edition) */
const PAST_EDITIONS = ['Agni 4.0', 'Agni 3.0', 'Agni 2.0', 'Agni 1.0'];
const inAlbum = g => (g.album || 'now') === ui.galAlbum;
function galFilters() { return catChips('galCat', ui.galCat, GALLERY.filter(inAlbum), true); }  // only categories that have photos
function galBody() {
  const has = galList().length;
  return `<div class="chips" role="group" aria-label="Filter" style="margin-bottom:22px">${galFilters()}</div>
    ${has ? `<div class="masonry" id="gal">${galHtml()}</div>` : `<p class="empty">${ui.galAlbum === 'past' ? 'Highlights from earlier Agni fests go up here soon.' : 'No photos yet. As the fest gets going, the best shots go up here.'}</p>`}`;
}
V.gallery = () => `
  ${pageHead('Gallery', 'Photos from Agni 5.0, added as events happen, and highlights from past Agni fests. <button class="linkbtn" type="button" data-act="moment-send">Send us your photos</button>')}
  <section class="band">
    <div class="wrap">
      <div class="albums" role="tablist" aria-label="Album">${[['now', 'Agni 5.0'], ['past', 'Past Agni highlights']].map(([k, n]) => `<button class="album-tab" type="button" role="tab" data-act="gal-album" data-v="${k}" aria-selected="${ui.galAlbum === k}">${n}<span class="n">${GALLERY.filter(g => (g.album || 'now') === k).length}</span></button>`).join('')}</div>
      <div id="galBody">${galBody()}</div>
    </div>
  </section>`;
const galList = () => GALLERY.map((g, i) => ({ g, i })).filter(({ g }) => inAlbum(g) && (ui.galCat === 'all' || g.cat === ui.galCat));
const galHtml = () => galList().map(({ g, i }) => `<figure data-act="lightbox" data-i="${i}" role="button" tabindex="0" aria-label="Open photo: ${esc(g.c)}"><div class="ph" data-label="${esc(g.c)}"><img src="${esc(gsrc(g))}" alt="${esc(g.c)}" loading="lazy" decoding="async"></div><figcaption>${esc(g.c)}</figcaption></figure>`).join('');

/* organiser demo */
const staffForm = (label, btn) => `<form class="staff-form" data-form="staff" novalidate>
      <div class="field"><label for="staffCode">${label}</label><input id="staffCode" type="password" autocomplete="off" autocapitalize="characters" spellcheck="false"><span class="err" id="staffErr">That password isn’t right.</span></div>
      <button class="btn" type="submit"><span>${btn}</span></button>
    </form>`;
V.organiser = () => window.agniAny && window.agniAny() ? orgPage() : `
  ${pageHead('Staff', 'For the Agni organising team. Enter the password for your job.')}
  <section class="band"><div class="wrap" style="max-width:420px"><div class="plate">${staffForm('Staff password', 'Unlock')}</div></div></section>`;
const STAFF_TOOLS = [
  ['mod', 'Moderator tools', 'All entries, volunteers, photo review, announcements and questions', null],
  ['pay', 'Payments', 'Mark who has paid, per category', 'pay.html'],
  ['desk', 'Match Desk', 'Draw matchups, run brackets, stage running order', 'desk.html'],
  ['control', 'Control room', 'Live scores, schedule changes, leaderboard', 'control.html'],
  ['comm', 'Commentary', 'Post live lines to the website ticker', 'commentary.html']
];
const orgPage = () => `
  ${pageHead('Staff', 'Everything you’ve unlocked on this phone. Each part has its own password.')}
  <section class="band">
    <div class="wrap">
      <div class="stools">${STAFF_TOOLS.map(([k, n, d, href]) => {
        const has = window.agniHas(k);
        const inner = `<b>${n}</b><span>${d}</span>${has ? '' : `<small>${k === 'mod' ? 'Master password only' : 'Needs its own password'}</small>`}`;
        return !has ? `<div class="stool locked">${inner}</div>`
          : href ? `<a class="stool" href="${href}">${inner}<i aria-hidden="true">›</i></a>`
          : `<button class="stool" type="button" data-act="to-mod">${inner}<i aria-hidden="true">›</i></button>`;
      }).join('')}</div>
      <div class="staff-more">
        ${staffForm('Got another password? Add it here', 'Add')}
        <button class="btn ghost btn-sm plain" type="button" data-act="staff-lock"><span>Lock this phone</span></button>
      </div>
    </div>
  </section>
  ${window.agniHas('mod') ? `<section class="band soot" id="modtools">
    <div class="wrap">
      ${sh('Moderator tools')}
      <div class="org-tabs chips" role="group" aria-label="Section">${[['list', 'All entries'], ['vols', 'Volunteers'], ['moments', 'Photo review'], ['admin', 'Announcements and questions']].map(([k, n]) => `<button class="chip" type="button" data-act="org-tab" data-v="${k}" aria-pressed="${ui.orgTab === k}">${n}</button>`).join('')}</div>
      <div id="orgBox">${orgHtml()}</div>
    </div>
  </section>` : ''}`;
const QUICK = {
  football: { side:['Goal', 'Yellow card', 'Red card', 'Substitution'], general:['Kick-off', 'Half-time', 'Second half under way'] },
  valorant: { side:['Round won', 'Ace', 'Clutch', 'Timeout'], general:['Sides switched', 'Technical pause'] },
  basketball: { side:['Basket', 'Three-pointer', 'Foul', 'Timeout'], general:['Jump ball'] },
  chess: { side:['Check', 'Offers a draw'], general:['Time scramble'] },
  'tug-of-war': { side:['Pull won'], general:['Teams set', 'Restart'] }
};
const SCORING = { 'Goal':1, 'Round won':1, 'Basket':1, 'Three-pointer':2, 'Pull won':1 };
function orgHtml() {
  if (ui.orgTab === 'moments') return momentsReview();
  if (ui.orgTab === 'vols') return volsReview();
  if (ui.orgTab === 'list') {
    const rows = listRows(), people = rows.reduce((a, x) => a + x.members.length, 0);
    return `<p class="muted" style="margin:-6px 0 16px;font-size:15px">Everyone who has enrolled, in one place. Only moderators can open this. Copy the list to paste it into Excel or Google Sheets.</p>
      <div class="filters list-filters">
        <div class="field"><label for="lB">Batch</label><select id="lB" data-act-change="list-b"><option value="all">All batches</option>${BATCHES.map(b => `<option${b === ui.listB ? ' selected' : ''}>${b}</option>`).join('')}</select></div>
        <div class="field"><label for="lE">Event</label><select id="lE" data-act-change="list-e"><option value="all">All events</option>${EVENTS.map(e => `<option value="${e.id}"${e.id === ui.listE ? ' selected' : ''}>${esc(e.name)}</option>`).join('')}</select></div>
        <div class="field"><label for="lS">Status</label><select id="lS" data-act-change="list-s"><option value="all">Any status</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}"${k === ui.listS ? ' selected' : ''}>${esc(v.label)}</option>`).join('')}</select></div>
        <div class="field"><label for="lQ">Search names</label><input id="lQ" type="search" value="${esc(ui.listQ)}" placeholder="Name, team or code" autocomplete="off"></div>
      </div>
      <div id="listBody">${listBody(rows, people)}</div>`;
  }
  const open = S.questions.map((q, i) => ({ q, i })).filter(x => !x.q.a);
  const judged = EVENTS.filter(e => e.format !== 'knockout' && !S.results.some(r => r.ev === e.id));
  return `<div class="duo">
    <div class="side-stack">
      <form class="plate" data-form="ann" novalidate><h3 class="plate-title">Post an announcement</h3>
        <div class="field"><label for="an-t">Title</label><input id="an-t" name="t" placeholder="e.g. Chess semi-finals start at 14:00"><span class="err">Add a title.</span></div>
        <div class="field"><label for="an-tag">Type</label><select id="an-tag" name="tag"><option>Schedule</option><option>General</option><option>Enrollment</option><option>Results</option><option>Volunteers</option></select></div>
        <div class="field"><label for="an-b">Details</label><textarea id="an-b" name="b"></textarea></div>
        <button class="btn" type="submit"><span>Post to home page</span></button></form>
      ${judged.length ? `<form class="plate" data-form="place" novalidate><h3 class="plate-title">Record a result</h3>
        <p class="muted" style="font-size:15px">For judged and points events. Knockout results come in automatically from the scorekeepers.</p>
        <div class="field"><label for="pl-ev">Event</label><select id="pl-ev">${judged.map(e => `<option value="${e.id}">${esc(e.name)}</option>`).join('')}</select></div>
        <div class="row3">${['1st', '2nd', '3rd'].map((p, i) => `<div class="field"><label for="pl-${i}">${p}</label><select id="pl-${i}"><option value="">—</option>${BATCHES.map(b => `<option>${b}</option>`).join('')}</select></div>`).join('')}</div>
        <p class="err" id="plErr">Pick three different batches.</p>
        <button class="btn gold plain" type="submit"><span>Save and update leaderboard</span></button></form>` : ''}
    </div>
    <div class="side-stack">
      <div class="plate"><h3 class="plate-title">Unanswered questions</h3>${open.length ? open.map(({ q, i }) => `<form class="answer" data-form="answer" data-i="${i}" novalidate>
          <p style="margin:0 0 4px"><span class="tag">${esc(q.ev ? EV[q.ev].name : 'General')}</span> <span class="muted" style="font-size:13.5px">${esc(q.who)} · ${esc(q.when)}</span></p>
          <p style="font-weight:600;margin:0 0 8px">${esc(q.q)}</p>
          <div class="inline-form"><input aria-label="Your answer" placeholder="Type the answer…"><button class="btn btn-sm plain" type="submit"><span>Answer</span></button></div></form>`).join('') : '<p class="muted" style="margin:0">All caught up.</p>'}</div>
      <div class="plate"><h3 class="plate-title">Posted</h3>${S.anns.slice(0, 4).map((a, i) => `<div class="entry"><div><b>${esc(a.title)}</b><div class="e-meta">${esc(a.when)} · ${esc(a.tag)}</div></div><div class="btn-row"><button class="linkbtn" type="button" data-act="ann-del" data-i="${i}">Delete</button></div></div>`).join('') || '<p class="muted" style="margin:0">Nothing posted.</p>'}</div>
      
    </div>
  </div>`;
}

function listRows() {
  const q = ui.listQ.trim().toLowerCase();
  return S.entries.filter(x => (ui.listB === 'all' || x.batch === ui.listB) && (ui.listE === 'all' || x.ev === ui.listE) && (ui.listS === 'all' || x.status === ui.listS)
    && (!q || [x.code, x.name, x.team || '', ...x.members].join(' ').toLowerCase().includes(q)));
}
function listBody(rows = listRows(), people = rows.reduce((a, x) => a + x.members.length, 0)) {
  return `<div class="list-top"><div class="statgrid" style="margin:0"><div><b>${rows.length}</b><span>${rows.length === 1 ? 'entry' : 'entries'}</span></div><div><b>${people}</b><span>people</span></div></div>
      <button class="btn ghost btn-sm plain" type="button" data-act="copy-csv"><span>Copy list for Excel</span></button></div>
    ${rows.length ? `<div class="scroll"><table class="list-t">
      <thead><tr><th>Code</th><th>Name / team</th><th>Players</th><th>Batch</th><th>Event</th><th>Phone</th><th>Payment</th><th>Status</th></tr></thead>
      <tbody>${rows.map(x => `<tr><td class="code">${esc(x.code)}</td><td><b>${esc(x.team || x.name)}</b>${x.team ? `<br><small class="muted">${x.actType ? 'Contact' : 'Captain'}: ${esc(x.name)}</small>` : ''}</td>
        <td class="members">${x.members.map(esc).join(', ')}</td><td class="num">${esc(x.batch)}</td><td>${esc(EV[x.ev].name)}</td><td style="white-space:nowrap">${esc(x.phone)}</td>
        <td>${methodLabel(x)}</td>
        <td><span class="tag ${x.status === 'enrolled' ? 'warn' : x.status === 'paid' ? 'gold' : x.status === 'rejected' ? '' : 'ok'}">${esc(statusLabel(x))}</span></td></tr>`).join('')}</tbody>
    </table></div>` : '<p class="empty">Nobody matches these filters.</p>'}`;
}

/* ---------------- live commentary (posted from commentary.html) ---------------- */
const COMM_KEY = 'agni5-comm-v1';
const LOAD_T = Date.now();
const SAMPLE_COMM = [];
const COMM_EV = { general:'General', football:'Football', 'box-cricket':'Box cricket', basketball:'Basketball 3x3', 'tug-of-war':'Tug of war', badminton:'Badminton', valorant:'Valorant', 'ea-fc':'EA Sports FC', bgmi:'BGMI', tekken:'Tekken 8', chess:'Chess', 'photo-hunt':'Photo hunt', carrom:'Carrom', quiz:'Quiz', 'cultural-show':'Cultural night' };
function commLines() { try { const s = JSON.parse(localStorage.getItem(COMM_KEY)); if (s && s.lines && s.lines.length) return s.lines; } catch (e) {} return SAMPLE_COMM; }
const commAgo = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
let tickTop = null, tickHidden = false, tickSwap = 0;
try { tickHidden = sessionStorage.getItem('agni5-tick') === 'off'; } catch (e) {}
const tkSay = (l, cls) => `<span class="tk-say${l.key ? ' key' : ''} ${cls}">${esc(l.text)}</span>`;
function tkMeasure() { const t = $('#ticker'); if (t && !t.hidden) document.body.style.setProperty('--tk-h', t.offsetHeight + 'px'); }
function renderTicker() {
  const box = $('#ticker'); if (!box) return;
  const L = commLines(), l = L[0];
  if (!l || tickHidden || current === 'commentary') { box.hidden = true; document.body.classList.remove('has-ticker'); tickTop = null; return; }
  box.hidden = false; document.body.classList.add('has-ticker');
  const meta = l.ev === 'general' && !l.match ? 'Agni 5.0' : `${esc(COMM_EV[l.ev] || EV[l.ev]?.name || l.ev)}${l.match ? ` · ${esc(l.match)}` : ''}`;
  if (!box.firstElementChild) {
    box.innerHTML = `<a class="tk-float" href="#commentary" aria-live="polite"></a>
      <div class="tk-bar">
        <span class="tk-live"><i class="pulse" aria-hidden="true"></i>Live</span>
        <span class="tk-ev"></span><small class="tk-ago"></small>
        <a class="tk-all" href="#commentary">All updates <span aria-hidden="true">›</span></a>
        <button class="tk-x" type="button" data-act="tick-off" aria-label="Hide the live ticker">×</button>
      </div>`;
  }
  const fl = $('.tk-float', box);
  $('.tk-ago', box).textContent = commAgo(l.t);
  if (tickTop === l.id) { tkMeasure(); return; }
  const first = tickTop === null; tickTop = l.id;
  fl.setAttribute('aria-label', `Latest update: ${l.text}. Open all updates`);
  const show = () => { $('.tk-ev', box).innerHTML = meta; fl.innerHTML = tkSay(l, first || reduced ? '' : 'in'); tkMeasure(); };
  const old = $('.tk-say', fl);
  clearTimeout(tickSwap);
  if (old && !reduced) { old.classList.remove('in'); old.classList.add('out'); tickSwap = setTimeout(show, 450); }
  else show();
}
V.commentary = () => `
  ${pageHead('Live commentary', 'Updates from the field, typed by our commentators as things happen. This page refreshes by itself.')}
  <section class="band">
    <div class="wrap" style="max-width:860px">
      <div class="chips" id="commChips" role="group" aria-label="Event" style="margin-bottom:20px"></div>
      <ol class="comm" id="commList" aria-live="polite"></ol>
    </div>
  </section>`;
let commEv = 'all', commSig = '';
function renderComm(force) {
  const list = $('#commList'); if (!list) return;
  const L = commLines(), sig2 = L.map(l => l.id).join() + commEv;
  if (!force && sig2 === commSig) { $$('.comm time').forEach(t => { t.textContent = commAgo(+t.dataset.t); }); return; }
  commSig = sig2;
  const evs = [...new Set(L.map(l => l.ev))];
  $('#commChips').hidden = evs.length < 2;
  $('#commChips').innerHTML = [['all', 'All'], ...evs.map(k => [k, COMM_EV[k] || EV[k]?.name || k])].map(([k, n]) => `<button class="chip" type="button" data-act="comm-ev" data-v="${esc(k)}" aria-pressed="${commEv === k}">${esc(n)}<span class="n">${k === 'all' ? L.length : L.filter(l => l.ev === k).length}</span></button>`).join('');
  const shown = L.filter(l => commEv === 'all' || l.ev === commEv);
  list.innerHTML = shown.length ? shown.map(l => `<li class="${l.key ? 'key' : ''}"><div class="c-meta">${l.ev !== 'general' ? `<span class="tag">${esc(COMM_EV[l.ev] || EV[l.ev]?.name || l.ev)}</span>` : ''}${l.match ? `<span>${esc(l.match)}</span>` : ''}<time data-t="${l.t}">${commAgo(l.t)}</time></div><p>${esc(l.text)}</p></li>`).join('')
    : '<li class="empty">No updates for this event yet.</li>';
}
setInterval(() => { renderTicker(); if (current === 'commentary') renderComm(); }, 3000);
addEventListener('resize', tkMeasure);
/* slim top bar once you scroll down; back in full near the top (the gap stops it flickering) */
let slim = false;
function slimCheck() { const y = scrollY; const want = slim ? y > 40 : y > 120; if (want !== slim) { slim = want; document.body.classList.toggle('slim', slim); } }
addEventListener('scroll', slimCheck, { passive: true });
/* the drawings start right under the header (and under the page-names row on phones) */
function bgTop() {
  const rb = $('#ribbon'), tb = $('#topbar'), nav = $('.mainnav');
  let y = (rb && !rb.hidden ? rb.offsetHeight : 0) + tb.offsetHeight;
  if (nav && getComputedStyle(nav).position === 'absolute') y += nav.offsetHeight;
  document.documentElement.style.setProperty('--bg-top', y + 'px');
}
addEventListener('resize', bgTop); addEventListener('load', bgTop); setTimeout(bgTop, 0);
addEventListener('storage', ev => { if (ev.key === COMM_KEY) { renderTicker(); refreshHomeLive(); if (current === 'commentary') renderComm(true); } });

/* ---------------- router ---------------- */
let current = '', first = true;
function go() {
  let name = location.hash.slice(1) || 'home';
  if (!V[name]) name = 'home';
  closeModal(true); closeDrawer(true); BACK.stack = BACK.stack.filter(l => l.t === 'wiz' && name === 'enroll'); stopEmbers();
  if (name === 'events' && !ui.keepCat) ui.evCat = 'all';
  if (name === 'live') { const l = M.find(m => m.status === 'live'), sel = matchById(ui.liveSel); if (!ui.liveExplicit && l && (!sel || sel.status !== 'live')) ui.liveSel = l.id; ui.liveExplicit = false; }
  ui.keepCat = false; ui.finishArm = false; ui.tieAsk = false;
  current = name;
  view.innerHTML = V[name]();
  applyWidths(view);
  $$('[data-nav]').forEach(a => { a.classList.toggle('on', a.dataset.nav === name); if (a.dataset.nav === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  document.title = name === 'home' ? 'Agni 5.0' : `${({ events:'Events', schedule:'Schedule', live:'Live scores', commentary:'Live commentary', brackets:'Brackets', leaderboard:'Leaderboard', enroll:'Enroll', volunteer:'Volunteer', support:'Support', gallery:'Gallery', organiser:'Staff' })[name]} · Agni 5.0`;
  window.scrollTo(0, 0);
  if (name === 'home') { tickCount(); startEmbers(); }
  if (!first) { const h = $('#view h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll:true }); } }
  first = false;
  if (name === 'enroll' && ui.focusStatus) { ui.focusStatus = false; const i = $('#statusCode'); if (i) { $('#statusBox').scrollIntoView({ block:'center' }); i.focus(); } }
  setLiveFlag();
  if (name === 'commentary') renderComm(true);
  if (name === 'home') startMetro(); else metroGen++;
  renderTicker();
  const onNav = $(`.mainnav a[data-nav="${name}"]`); if (onNav) { const n = onNav.parentElement; n.scrollTo({ left: onNav.offsetLeft - 16, behavior: 'smooth' }); } else $('.mainnav')?.scrollTo({ left: 0 });
}
function applyWidths(root) {
  requestAnimationFrame(() => requestAnimationFrame(() => $$('[data-w]', root).forEach(el => { if (el.dataset.w && !isNaN(el.dataset.w)) el.style.width = el.dataset.w + '%'; })));
}
const setLiveFlag = () => document.body.classList.toggle('has-live', M.some(m => m.status === 'live'));

/* ---------------- interactions ---------------- */
const A = {
  'gal-album': el => { ui.galAlbum = el.dataset.v; ui.galCat = 'all'; ui.galEd = 'all'; $$('.album-tab').forEach(b => b.setAttribute('aria-selected', b.dataset.v === ui.galAlbum)); $('#galBody').innerHTML = galBody(); applyWidths($('#galBody')); },
  'cat-go': el => { ui.evCat = el.dataset.id; ui.keepCat = true; },
  chip: el => {
    const k = el.dataset.k, v = el.dataset.v;
    if (k === 'evCat') { ui.evCat = v; $('#evGrid').innerHTML = evGrid(); applyWidths($('#evGrid')); }
    if (k === 'schedCat') { ui.schedCat = v; $('#schedList').innerHTML = schedList(); }
    if (k === 'galCat' || k === 'galEd') { ui[k] = v; $('#galBody').innerHTML = galBody(); applyWidths($('#galBody')); return; }
    if (k === 'wizCat') { W.cat = v; wizRender('none'); $(`.chip[data-k="wizCat"][data-v="${v}"]`)?.focus(); return; }
    $$(`.chip[data-k="${k}"]`).forEach(c => c.setAttribute('aria-pressed', c.dataset.v === v));
  },
  'sched-past': () => { ui.schedPast = !ui.schedPast; $('#schedList').innerHTML = schedList(); },
  'ev-open': el => openEvent(el.dataset.id),
  'enroll-ev': el => { closeModal(); wizReset(el.dataset.id); if (current === 'enroll') wizRender(); else location.hash = 'enroll'; },
  'live-open': (el, ev) => {
    ev?.preventDefault?.(); ui.liveSel = el.dataset.id; ui.liveExplicit = true;
    if (current === 'live') { $('#liveMain').innerHTML = liveMain(); $('#liveSide').innerHTML = liveSide(); $('#liveMain').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block:'start' }); }
    else location.hash = 'live';
  },
  'chat-full': el => { const m = matchById(el.dataset.id); if (!m) return;
    openModal(`<div class="chat-full"><div class="cf-top"><span class="m-ev">${esc(EV[m.ev].name)} · ${nb(m.round)}</span><b data-score="${m.id}">${scoreHtml(m)}</b><span class="cf-teams">${esc(m.a)} vs ${esc(m.b)}</span></div>
      <h2 id="modalTitle" class="sr-only">All updates: ${esc(m.a)} vs ${esc(m.b)}</h2><ul class="feed chat" id="feedfull-${m.id}">${feedItems(m)}</ul></div>`, false, true); },
  'live-pick': el => { ui.liveSel = el.dataset.id; $('#liveMain').innerHTML = liveMain(); $$('.mini').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === ui.liveSel)); if (innerWidth < 980) $('#liveMain').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); },
  bracket: el => { ui.bracket = el.dataset.v; $('#bracketBox').innerHTML = boxHtml(ui.bracket); $$('[data-act="bracket"]').forEach(c => c.setAttribute('aria-pressed', c.dataset.v === ui.bracket)); },
  strip: el => { const s = $('#strip'); s.scrollBy({ left: el.dataset.dir * s.clientWidth * .8, behavior: reduced ? 'auto' : 'smooth' }); },
  lightbox: el => openLightbox(+el.dataset.i),
  'lb-step': el => openLightbox(null, +el.dataset.d),
  'wiz-ev': el => { backPush({ t:'wiz', from:W.step }); W.ev = el.dataset.id; W.members = []; W.errors = {}; W.step = 2; wizRender(); },
  'wiz-next': () => { if (W.step === 1) { if (!W.ev) return; backPush({ t:'wiz', from:1 }); W.step = 2; W.errors = {}; return wizRender(); } if (!wizValidate()) return wizRender(); backPush({ t:'wiz', from:W.step }); W.step += 1; W.errors = {}; wizRender(); },
  'wiz-step': el => { W.step = +el.dataset.v; W.errors = {}; if (W.step < 3) W.code = ''; wizRender(); },
  'wiz-submit': wizSubmit,
  'wiz-reset': () => { wizReset(); wizRender(); },
  'mem-add': () => { W.members.push({ name:'' }); wizRender('none'); const ins = $$('#members [data-f="name"]'); ins[ins.length - 1]?.focus(); },
  'mem-del': el => { const i = +el.dataset.i; W.members.splice(i, 1); W.errors = {}; wizRender('none'); const ins = $$('#members [data-f="name"]'); (ins[Math.min(i, ins.length - 1)] || $('#memAddBox button'))?.focus(); },
  copy: async el => { try { await navigator.clipboard.writeText(el.dataset.v); toast('Copied'); } catch (e) { toast('Copy is blocked here. Select the text and copy it.'); } },
  'try-code': el => { $('#statusCode').value = el.dataset.v; showStatus(el.dataset.v); },
  'vol-again': () => { volDone = null; $('#volBox').innerHTML = volForm(); $('#v-name').focus(); },
  'org-tab': el => { ui.orgTab = el.dataset.v; ui.finishArm = false; ui.tieAsk = false; renderOrg(); $$('[data-act="org-tab"]').forEach(c => c.setAttribute('aria-pressed', c.dataset.v === ui.orgTab)); },
  entry: el => {
    const x = S.entries.find(e => e.code === el.dataset.code); if (!x) return;
    x.status = el.dataset.v; save(); renderOrg();
    toast({ paid:`${x.code} marked as paid`, confirmed:`${x.team || x.name} approved`, checked:`${x.team || x.name} checked in`, rejected:`${x.code} rejected, slot freed` }[x.status]);
  },
  'k-start': () => { const m = matchById(ui.keeper); startMatch(m); renderOrg(); toast('Match is live across the site'); },
  'k-score': el => { const m = matchById(ui.keeper), k = 's' + el.dataset.s; m[k] = Math.max(0, m[k] + (+el.dataset.d)); const ks = $(`[data-k="${el.dataset.s}"]`); if (ks) ks.textContent = m[k]; refreshAll(m); if (ui.finishArm) { ui.finishArm = false; renderOrgKeep(); } },
  'k-quick': el => {
    const m = matchById(ui.keeper), v = el.dataset.v, s = el.dataset.s, n = s ? SCORING[v] || 0 : 0;
    if (n) m['s' + s] += n;
    pushFeed(m, s ? `${v}${n ? '!' : ','} ${m[s]}` : v, !!n, n ? { s, n } : null);
    ui.finishArm = false; refreshAll(m); renderOrgKeep(); toast(`Posted: ${s ? `${v}, ${m[s]}` : v}`);
  },
  'k-undo': () => {
    const m = matchById(ui.keeper), f = m.feed.shift(); if (!f) return;
    if (f.d) m['s' + f.d.s] = Math.max(0, m['s' + f.d.s] - f.d.n);
    refreshAll(m); renderOrgKeep(); toast('Last update removed');
  },
  'k-finish': () => {
    const m = matchById(ui.keeper);
    if (!ui.finishArm) { ui.finishArm = true; renderOrgKeep(); setTimeout(() => { if (ui.finishArm) { ui.finishArm = false; renderOrgKeep(); } }, 5000); return; }
    ui.finishArm = false;
    if (m.sa === m.sb) { ui.tieAsk = true; renderOrgKeep(); return; }
    const w = finishMatch(m); renderOrg(); ($('#kM') || $('#orgBox'))?.focus(); toast(`Result saved. ${w} ${m.round === 'Final' ? `win ${EV[m.ev].name}!` : 'move on in the bracket.'}`);
  },
  'k-tie': el => { const m = matchById(ui.keeper); ui.tieAsk = false; const w = finishMatch(m, el.dataset.v); renderOrg(); ($('#kM') || $('#orgBox'))?.focus(); toast(`Result saved. ${w} win on ${tieWord(m.ev)}.`); },
  'k-tie-cancel': () => { ui.tieAsk = false; renderOrgKeep(); },
  'ann-del': el => { S.anns.splice(+el.dataset.i, 1); save(); renderOrg(); toast('Announcement deleted'); },
  toast: el => toast(el.dataset.v),
  'to-bracket': el => { ui.bracket = el.dataset.v; },
  mtile: el => openLightbox(+el.dataset.cur),
  'to-mod': () => { const t = $('#modtools'); if (t) t.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); },
  'staff-lock': () => { window.agniLock(); go(); toast('This phone is locked. Staff tools need a password again.'); },
  'moment-send': () => openModal(momentForm()),
  'mo-ok': el => { const m = MO.find(x => x.id === el.dataset.id); if (m) { m.status = 'ok'; saveMO(); syncGallery(); renderOrg(); toast('Approved. It’s in Agni moments and the gallery now.'); } },
  'mo-no': el => { MO = MO.filter(x => x.id !== el.dataset.id); saveMO(); syncGallery(); renderOrg(); toast('Removed.'); },
  'tick-off': () => { tickHidden = true; try { sessionStorage.setItem('agni5-tick', 'off'); } catch (e) {} renderTicker(); toast('Ticker hidden. Live commentary is still in the menu.'); },
  'comm-ev': el => { commEv = el.dataset.v; renderComm(true); $(`[data-act="comm-ev"][data-v="${CSS.escape(commEv)}"]`)?.focus(); },
  'vol-del': el => {
    const id = el.dataset.id;
    if (volArm !== id) { volArm = id; renderOrg(); return; }
    volArm = ''; S.vols = (S.vols || []).filter(v => v.id !== id); save(); renderOrg(); toast('Removed from the volunteer list.');
  },
  'vols-copy': async () => {
    const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [['Name', 'Batch', 'Phone', 'Roles', 'Free', 'Note'].join('\t'), ...(S.vols || []).map(v => [v.name, v.batch, v.phone, (v.roles || []).join(', '), (v.days || []).join(', '), v.note || ''].map(q).join('\t'))];
    try { await navigator.clipboard.writeText(lines.join('\n')); toast('Copied. Paste it into Excel or Google Sheets.'); } catch (e) { toast('Copy is blocked here.'); }
  },
  'copy-csv': async () => {
    const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [['Code', 'Name', 'Team', 'Players', 'Batch', 'Event', 'Phone', 'Payment', 'Status'].join('\t'),
      ...listRows().map(x => [x.code, x.name, x.team || '', x.members.join(', '), x.batch, EV[x.ev].name, x.phone, x.method, STATUS[x.status].label].map(q).join('\t'))];
    try { await navigator.clipboard.writeText(lines.join('\n')); toast('Copied. Paste it into Excel or Google Sheets.'); } catch (e) { toast('Copy is blocked here.'); }
  },
  'ask-ev': el => { supportEv = el.dataset.id; closeModal(); if (current === 'support') go(); },
  dismiss: () => { $('#ribbon').hidden = true; bgTop(); try { sessionStorage.setItem('agni5-ribbon', '1'); } catch (e) { /* ignore */ } }
};
function pushFeed(m, x, k, d) {
  m.feed.forEach(f => delete f.fresh);
  m.feed.unshift({ t: m.clock || 'now', at: Date.now(), x, k: k ? 1 : 0, fresh: 1, ...(d ? { d } : {}) });
  m.feed = m.feed.slice(0, 40);
}
const renderOrg = () => { const b = $('#orgBox'); if (b) { b.innerHTML = orgHtml(); applyWidths(b); } };
function renderOrgKeep() {                      // re-render the scorekeeper panel but keep focus where it was
  if (current !== 'organiser' || ui.orgTab !== 'keeper') return;
  const a = document.activeElement, act = a?.dataset?.act, v = a?.dataset?.v, s = a?.dataset?.s;
  renderOrg();
  const sel = act ? `[data-act="${act}"]${v ? `[data-v="${CSS.escape(v)}"]` : ''}${s ? `[data-s="${s}"]` : ''}` : null;
  (sel && $(sel, $('#orgBox')) || $('[data-act="k-finish"], [data-act="k-tie"]', $('#orgBox')))?.focus();
}
const START_CLOCK = { football:"1'", valorant:'Round 1', basketball:'10:00 left', chess:'Move 1', 'tug-of-war':'Pull 1' };
function startMatch(m) {
  m.status = 'live'; m.clock = START_CLOCK[m.ev] || 'Start';
  pushFeed(m, `${m.a} vs ${m.b} is under way`, true);
  refreshAll(m); setLiveFlag(); refreshHomeLive();
}
function finishMatch(m, decider) {
  m.status = 'done'; m.clock = 'Final';
  const tie = m.sa === m.sb;
  if (tie) m.decider = decider || (Math.random() < .5 ? m.a : m.b);
  const w = tie ? m.decider : m.sa > m.sb ? m.a : m.b, l = w === m.a ? m.b : m.a;
  pushFeed(m, tie ? `Full time, ${m.sa}–${m.sb}. ${w} win on ${tieWord(m.ev)}` : `Full time. ${w} win ${Math.max(m.sa, m.sb)}–${Math.min(m.sa, m.sb)}`, true);
  if (m.round === 'Final') { liveResults.push({ ev:m.ev, p:[w, l], t:Date.now() }); toast(`${w} win ${EV[m.ev].name}! +${POINTS.g} points`); }
  ensureBracketMatches(); refreshAll(m); refreshBoards(); setLiveFlag(); refreshHomeLive();
  const rb = $('#resultsBox'); if (rb) rb.innerHTML = resultsHtml();
  return w;
}

document.addEventListener('click', ev => {
  if (ev.target.closest('.skip')) { ev.preventDefault(); view.focus(); return; }
  const goStatus = ev.target.closest('[data-goto="status"]');
  if (goStatus) { ui.focusStatus = true; if (current === 'enroll') { ev.preventDefault(); go(); } return; }
  if (ev.target.closest('#drawer a')) closeDrawer(true);
  const el = ev.target.closest('[data-act]');
  if (!el || !A[el.dataset.act] || el.disabled) return;
  A[el.dataset.act](el, ev);
});
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape') { if (!$('#modal').hidden) return closeModal(); if (!drawer.hidden) { closeDrawer(); menuBtn.focus(); return; } }
  if (!$('#modal').hidden && $('#modal .lightbox') && (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft')) { openLightbox(null, ev.key === 'ArrowRight' ? 1 : -1); return; }
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches('[role="button"][data-act]')) { ev.preventDefault(); ev.target.click(); }
});
document.addEventListener('input', ev => {
  const t = ev.target;
  if (t.id === 'lQ') { ui.listQ = t.value; $('#listBody').innerHTML = listBody(); }
  if (t.id === 'evQ') { ui.evQ = t.value; $('#evGrid').innerHTML = evGrid(); applyWidths($('#evGrid')); }
  if (t.dataset.w && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) { W[t.dataset.w] = t.value; if (W.errors[t.dataset.w]) { delete W.errors[t.dataset.w]; t.closest('.field')?.classList.remove('bad'); } }
  if (t.dataset.m) { W.members[+t.dataset.m][t.dataset.f] = t.value; if (W.errors['m' + t.dataset.m]) { delete W.errors['m' + t.dataset.m]; t.closest('.field')?.classList.remove('bad'); } }
  if (t.closest('form[data-form]')) t.closest('.field')?.classList.remove('bad');
});
document.addEventListener('change', ev => {
  const t = ev.target, a = t.dataset.actChange;
  if (t.dataset.w && t.tagName === 'SELECT') {
    W[t.dataset.w] = t.value; delete W.errors.slot; delete W.errors.batch; t.closest('.field')?.classList.remove('bad');
    const box = $('#slotBox'); if (box) box.innerHTML = slotNote();
  }
  if (!a) return;
  if (a === 'pm') { W.method = t.value; wizRender('none'); $(`input[name="pm"][value="${W.method}"]`)?.focus(); }
  if (a === 'agree') { W.agree = t.checked; if (t.checked) { delete W.errors.agree; t.closest('.check')?.classList.remove('bad'); } }
  if (a === 'proof') { const f = t.files[0]; if (f) { if (W.proofUrl) URL.revokeObjectURL(W.proofUrl); W.proof = f.name; W.proofUrl = URL.createObjectURL(f); wizRender('none'); toast('Screenshot added'); } }
  if (a === 'list-b' || a === 'list-e' || a === 'list-s') { ui[{ 'list-b':'listB', 'list-e':'listE', 'list-s':'listS' }[a]] = t.value; $('#listBody').innerHTML = listBody(); }
  if (a === 'rep-batch') { ui.repBatch = t.value; renderOrg(); $('#repB')?.focus(); }
  if (a === 'keeper-match') { ui.keeper = t.value; ui.finishArm = false; ui.tieAsk = false; renderOrg(); $('#kM')?.focus(); }
  if (a === 'k-clock') { const m = matchById(ui.keeper); m.clock = t.value; refreshAll(m); }
});
const markBad = (f, ids) => {
  $$('.field', f).forEach(x => x.classList.remove('bad'));
  ids.forEach(id => { const el = $('#' + id); (el.closest('.field') || el).classList.add('bad'); });
  if (ids.length) { const el = $('#' + ids[0]); (el.matches('input,select,textarea') ? el : $('input', el))?.focus(); }
  return ids.length;
};
document.addEventListener('submit', ev => {
  const f = ev.target, kind = f.dataset.form; if (!kind) return;
  ev.preventDefault();
  if (kind === 'status') showStatus($('#statusCode').value);
  if (kind === 'staff') { window.agniUnlock($('#staffCode').value).then(role => { if (role) { go(); toast(`Unlocked: ${window.agniRoleNames[role]}`); } else { markBad(f, ['staffCode']); $('#staffCode').select(); } }); }
  if (kind === 'mo-add') {
    const fd = new FormData(f), files = [...$('#ma-files').files].filter(x => x.type.startsWith('image/')).slice(0, 10);
    if (markBad(f, files.length ? [] : ['ma-files'])) return;
    const album = fd.get('album') === 'now' ? 'now' : 'past', cat = fd.get('cat') || '', ed = '', c = (fd.get('c') || '').trim();
    f.querySelector('button[type=submit]').disabled = true;
    Promise.all(files.map(shrinkImage)).then(srcs => {
      srcs.filter(Boolean).forEach((src, k) => MO.push({ id:`m${Date.now()}${k}`, src, c, by:'Organisers', batch:'MD10', status:'ok', album, cat, ed, t:Date.now() }));
      const ok = saveMO(); syncGallery(); renderOrg();
      toast(ok ? `${srcs.filter(Boolean).length} photo${srcs.length === 1 ? '' : 's'} added to ${album === 'past' ? 'Past Agni highlights' : 'Agni 5.0'}.` : 'Couldn’t save. Try fewer photos at a time.');
    });
    return;
  }
  if (kind === 'moment') {
    const fd = new FormData(f), files = [...(f.files?.files || $('#m-files').files)].filter(x => x.type.startsWith('image/')).slice(0, 5), link = (fd.get('link') || '').trim(), bad = [];
    if (!files.length && !/^https?:\/\//.test(link)) bad.push('m-files');
    if ((fd.get('name') || '').trim().length < 2) bad.push('m-name');
    if (!fd.get('batch')) bad.push('m-batch');
    $('#m-ok-err').hidden = !!fd.get('ok');
    if (markBad(f, bad) || !fd.get('ok')) { if (!bad.length && !fd.get('ok')) $('#m-ok').focus(); return; }
    const base = { by:fd.get('name').trim(), batch:fd.get('batch'), c:(fd.get('c') || '').trim(), status:'pending', t:Date.now() };
    f.querySelector('button[type=submit]').disabled = true;
    Promise.all(files.map(shrinkImage)).then(srcs => {
      srcs.filter(Boolean).forEach((src, k) => MO.push({ ...base, id:`m${Date.now()}${k}`, src }));
      if (link) MO.push({ ...base, id:`m${Date.now()}l`, link });
      const ok = saveMO();
      $('#modalBody').innerHTML = `<div class="plate hot" style="margin:0"><h2 id="modalTitle" class="plate-title" tabindex="-1" style="margin-top:0">Thanks, ${esc(base.by.split(' ')[0])}!</h2><p class="muted" style="margin:0">${ok ? 'Your photos are with the moderators. If they’re picked, they’ll show up in Agni moments.' : 'Those photos were too big to send. Try fewer at a time, or paste a Google Drive link instead.'}</p></div>`;
      $('#modalTitle').focus();
    });
  }
  if (kind === 'vol') {
    const fd = new FormData(f), bad = [];
    if ((fd.get('name') || '').trim().length < 2) bad.push('v-name');
    if (!fd.get('batch')) bad.push('v-batch');
    if (((fd.get('phone') || '').match(/\d/g) || []).length < 9) bad.push('v-phone');
    if (!fd.getAll('role').length) bad.push('v-roles');
    if (!fd.getAll('day').length) bad.push('v-days');
    if (markBad(f, bad)) return;
    volDone = { name: fd.get('name').trim(), batch: fd.get('batch'), roles: fd.getAll('role').map(r => VOLUNTEER_ROLES.find(x => x.id === r).name), days: fd.getAll('day').map(d => ({ weekdays:'Weekdays', weekends:'Weekends', evenings:'Evenings' }[d] || d)) };
    S.vols = S.vols || [];
    S.vols.unshift({ id:'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name:volDone.name, batch:volDone.batch, phone:(fd.get('phone') || '').trim(), roles:volDone.roles, days:volDone.days, note:(fd.get('note') || '').trim(), at:Date.now() });
    save();
    $('#volBox').innerHTML = volThanks(); $('#volBox h2').focus({ preventScroll:true }); $('#volBox').scrollIntoView({ block:'start', behavior: reduced ? 'auto' : 'smooth' });
    toast('Thanks for volunteering!');
  }
  if (kind === 'ask') {
    const fd = new FormData(f), q = (fd.get('q') || '').trim(), b = fd.get('batch'), bad = [];
    if (!b) bad.push('a-batch');
    if (q.length < 10) bad.push('a-q');
    if (markBad(f, bad)) return;
    S.questions.unshift({ id:newId(), t:Date.now(), who:`${b} student`, ev: fd.get('ev'), when:'just now', q, a:'' }); save();
    $('#qList').innerHTML = qList(); f.reset(); supportEv = '';
    toast('Question sent. The organisers will answer here.');
  }
  if (kind === 'k-post') { const i = $('#kText'), v = i.value.trim(); if (!v) return i.focus(); const m = matchById(ui.keeper); pushFeed(m, v, false); refreshAll(m); renderOrgKeep(); $('#kText')?.focus(); toast('Posted to the live feed'); }
  if (kind === 'ann') {
    const t = $('#an-t').value.trim(); if (markBad(f, t ? [] : ['an-t'])) return;
    S.anns.forEach(a => delete a.isNew);
    S.anns.unshift({ id:newId(), t:Date.now(), when:'Just now', tag: $('#an-tag').value, title: t, body: $('#an-b').value.trim(), isNew:true }); save(); renderOrg();
    toast('Announcement posted to the home page');
  }
  if (kind === 'place') {
    const ev2 = $('#pl-ev').value, p = [0, 1, 2].map(i => $('#pl-' + i).value);
    const ok = ev2 && p.every(Boolean) && new Set(p).size === 3;
    $('#plErr').style.display = ok ? 'none' : 'block';
    if (!ok) return;
    S.results.push({ ev: ev2, p, t: Date.now() }); save(); renderOrg(); refreshBoards();
    toast(`${EV[ev2].name}: ${p[0]} take +${POINTS.g} points`);
  }
  if (kind === 'answer') {
    const i = +f.dataset.i, inp = $('input', f), v = inp.value.trim(); if (!v) return inp.focus();
    S.questions[i].a = v; save(); renderOrg(); toast('Answer posted on the Support page');
  }
});

function showStatus(raw) {
  const code = String(raw || '').trim().toUpperCase(), out = $('#statusOut');
  const x = S.entries.find(e => e.code === code);
  if (!x) { out.innerHTML = `<p class="err" style="display:block">No entry found for “${esc(code || '…')}”. Codes look like AGNI-MD12-047.</p>`; return; }
  const e = EV[x.ev];
  out.innerHTML = `<div><p style="margin:0 0 4px"><b>${esc(x.team || x.name)}</b> · ${esc(e.name)}</p><p class="muted" style="font-size:14px;margin:0 0 6px">${esc(x.batch)} · ${plural(x.members.length, 'player', 'players')} · ${methodLabel(x)}</p>
    ${x.status === 'rejected' ? '<span class="tag">Not approved by your rep</span>' : trackHtml(x)}</div>`;
}

/* event modal */
function openEvent(id) {
  const e = EV[id], inB = batchesIn(e);
  openModal(`<div class="ev-cat">${catDot(e.cat)}${esc(CAT[e.cat].name)} · ${fmtFormat(e)}</div>
    <h2 id="modalTitle" class="ev-title">${esc(e.name)}</h2>
    <div class="sum" style="margin-bottom:18px"><div><dt>Entry fee</dt><dd class="fee-dd">${fee(e)} ${perLabel(e)}</dd></div><div><dt>${e.format === 'knockout' ? 'First round' : 'Starts'}</dt><dd>${esc(whenTxt(e))}</dd></div><div><dt>Venue</dt><dd>${esc(e.venue)}</dd></div><div><dt>Entries per batch</dt><dd>${e.slots ? e.slots : 'No limit'}</dd></div><div><dt>Enrollment closes</dt><dd>${esc(e.deadline)}</dd></div></div>
    <h3 style="margin-bottom:8px">Rules</h3><ul class="rules">${e.rules.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
    <h3 style="margin-bottom:10px">Batches entered so far <span class="muted" style="font-weight:500">· ${inB.length} of ${BATCHES.length}</span></h3><div class="chips" style="margin-bottom:22px">${inB.map(b => `<span class="tag bt">${b}</span>`).join('') || '<span class="muted">None yet</span>'}</div>
    <div class="btn-row"><button class="btn" type="button" data-act="enroll-ev" data-id="${e.id}"><span>Enroll now</span></button><a class="linkbtn" href="#support" data-act="ask-ev" data-id="${e.id}">Ask a question about this event</a></div>`);
}
function openLightbox(i, step) {
  const list = current === 'gallery' ? galList().map(x => x.i) : GALLERY.map((g, k) => k);
  let idx;
  if (step) { const p = list.indexOf(ui.lbIndex); idx = list[((p < 0 ? 0 : p) + step + list.length) % list.length]; }
  else idx = list.includes(i) ? i : list[0];
  ui.lbIndex = idx;
  const g = GALLERY[idx];
  const html = `<div class="lightbox"><h2 id="modalTitle" class="sr-only">${esc(g.c)}</h2><div class="ph"><img src="${esc(gsrc(g))}" alt="${esc(g.c)}" fetchpriority="high"></div>
    <div class="lb-bar"><button class="sq" type="button" data-act="lb-step" data-d="-1" aria-label="Previous photo">‹</button><p>${esc(g.c)} <span class="muted">· ${list.indexOf(idx) + 1} of ${list.length}</span></p><button class="sq" type="button" data-act="lb-step" data-d="1" aria-label="Next photo">›</button></div></div>`;
  if (step && !$('#modal').hidden) { $('#modalBody').innerHTML = html; $(`[data-act="lb-step"][data-d="${step > 0 ? 1 : -1}"]`).focus(); }
  else openModal(html, true);
}
let lastFocus = null;
function openModal(html, wide = false, full = false) {
  if ($('#modal').hidden) backPush({ t:'modal' });
  lastFocus = document.activeElement;
  $('#modalBody').innerHTML = html;
  $('.modal-card').classList.toggle('wide', wide);
  $('.modal-card').classList.toggle('full', full);
  $('#modal').hidden = false;
  document.body.classList.add('locked');
  $('.modal-x').focus();
}
function closeModal(quiet) {
  if ($('#modal').hidden) return;
  if (!quiet) backDrop('modal');
  $('#modal').hidden = true; document.body.classList.remove('locked');
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll:true });
}
$('#modal').addEventListener('click', ev => { if (ev.target.closest('[data-close]')) closeModal(); });
$('#modal').addEventListener('keydown', ev => {
  if (ev.key !== 'Tab') return;
  const f = $$('button, a[href], input, select, textarea, [tabindex="0"]', $('#modal')).filter(x => x.offsetParent);
  if (!f.length) return;
  if (ev.shiftKey && document.activeElement === f[0]) { ev.preventDefault(); f[f.length - 1].focus(); }
  else if (!ev.shiftKey && document.activeElement === f[f.length - 1]) { ev.preventDefault(); f[0].focus(); }
});

/* phone back button / back swipe: close the pop-up, the menu or step back in enrollment before leaving the page */
const BACK = { stack:[], skip:0 };
const backPush = layer => { history.pushState({ agni: layer.t }, ''); BACK.stack.push(layer); };
const backDrop = t => { const i = BACK.stack.map(l => l.t).lastIndexOf(t); if (i < 0) return; if (i === BACK.stack.length - 1) { BACK.stack.pop(); BACK.skip++; history.back(); } else BACK.stack.splice(i, 1); };
addEventListener('popstate', () => {
  if (BACK.skip) { BACK.skip--; return; }
  const l = BACK.stack.pop(); if (!l) return;
  if (l.t === 'modal') closeModal(true);
  else if (l.t === 'drawer') closeDrawer(true);
  else if (l.t === 'wiz' && current === 'enroll') { if (W.result) { Object.assign(W, { step:1, ev:null, result:null, code:'', errors:{} }); } else { W.step = l.from; W.errors = {}; } wizRender(); }
});
/* drawer */
const menuBtn = $('#menuBtn'), drawer = $('#drawer');
const behind = () => [view, $('.footer')];
function closeDrawer(quiet) { if (drawer.hidden) return; if (!quiet) backDrop('drawer'); drawer.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); menuBtn.setAttribute('aria-label', 'Open menu'); behind().forEach(x => x && (x.inert = false)); if ($('#modal').hidden) document.body.classList.remove('locked'); }
menuBtn.addEventListener('click', () => {
  if (!drawer.hidden) return closeDrawer();
  backPush({ t:'drawer' });
  drawer.style.top = Math.max(0, $('#topbar').getBoundingClientRect().bottom) + 'px';
  behind().forEach(x => x && (x.inert = true));
  drawer.hidden = false; menuBtn.setAttribute('aria-expanded', 'true'); menuBtn.setAttribute('aria-label', 'Close menu'); document.body.classList.add('locked');
  $('#drawer a')?.focus();
});





/* toast */
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2800); }

/* photo fallback: a missing file shows a labelled block */
document.addEventListener('error', ev => { if (ev.target.tagName === 'IMG') ev.target.closest('.ph')?.classList.add('miss'); }, true);

/* ---------------- live updates ---------------- */
const sig = () => M.map(m => m.id + m.status).join();
function refreshAll(m) {
  $$(`[data-score="${m.id}"]`).forEach(el => { el.innerHTML = scoreHtml(m); if (!reduced) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); } });
  $$(`[data-clock="${m.id}"]`).forEach(el => { el.textContent = clk(m.clock); });
  $$(`[data-last="${m.id}"]`).forEach(el => { if (m.feed[0]) el.textContent = m.feed[0].x; });
  $$(`[data-lastt="${m.id}"]`).forEach(el => { if (m.feed[0]) el.textContent = m.feed[0].t; });
  const feed = $(`#feed-${m.id}`); if (feed) feed.innerHTML = feedItems(m);
  const ff = $(`#feedfull-${m.id}`); if (ff) ff.innerHTML = feedItems(m);
  if (current === 'live') {
    if (ui.liveSel === m.id) { const tag = $('#liveMain .m-top .tag'); if (tag && (m.status === 'live') !== tag.classList.contains('live')) $('#liveMain').innerHTML = liveMain(); }
    const side = $('#liveSide'); if (side && side.dataset.sig !== sig()) { side.innerHTML = liveSide(); side.dataset.sig = sig(); }
  }
  if (current === 'brackets' && m.ev === ui.bracket && !published()[m.ev]) $('#bracketBox').innerHTML = bracketHtml(ui.bracket);
  if (current === 'schedule') $('#schedList').innerHTML = schedList();
}
function refreshBoards() {
  const h = $('#homeLb .lb'); if (h) { h.outerHTML = lbRows(); applyWidths($('#homeLb')); }
  if (current === 'leaderboard') { const sy = scrollY; view.innerHTML = V.leaderboard(); applyWidths(view); scrollTo(0, sy); }
}
const SIM = {
  football: m => { const min = parseInt(m.clock) || 1; if (min >= 40) return 'end'; m._t = (m._t || 0) + 1; if (m._t % 2) return; m.clock = `${min + 1}'`; if (min + 1 === 20) { pushFeed(m, `Half-time, ${m.sa}–${m.sb}`); return; } if (Math.random() < .07) { const s = Math.random() < .5 ? 'a' : 'b'; m['s' + s]++; pushFeed(m, `Goal! ${m[s]} find the net`, true); } else if (Math.random() < .08) pushFeed(m, ['Corner to ' + m.a, 'Big save by the ' + m.b + ' keeper', 'Free kick on the edge of the box', 'Shot just wide from ' + m.b][Math.floor(Math.random() * 4)]); },
  valorant: m => { if (Math.max(m.sa, m.sb) >= 13) return 'end'; if (Math.random() < .3) { const s = Math.random() < .55 ? 'a' : 'b'; m['s' + s]++; m.clock = `Round ${m.sa + m.sb + 1}`; pushFeed(m, `${m[s]} take the round`, false); } },
  basketball: m => { const mt = m.clock.match(/(\d+):(\d+)/); let t = mt ? +mt[1] * 60 + +mt[2] : 600; if (t <= 0 || Math.max(m.sa, m.sb) >= 21) return 'end'; t = Math.max(0, t - 10); m.clock = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} left`; if (Math.random() < .3) { const s = Math.random() < .5 ? 'a' : 'b', p = Math.random() < .3 ? 2 : 1; m['s' + s] = Math.min(21, m['s' + s] + p); pushFeed(m, `${p === 2 ? 'Long two' : 'Basket'} from ${m[s]}`, false); } },
  chess: m => { const n = (parseInt(m.clock.replace(/\D/g, '')) || 1) + 2; m.clock = `Move ${n}`; if (n > 30 && Math.random() < .12) { const r = Math.random(); if (r < .4) m.sa = 1; else if (r < .8) m.sb = 1; else { m.sa = .5; m.sb = .5; } return 'end'; } },
  'tug-of-war': m => { if (Math.max(m.sa, m.sb) >= 2) return 'end'; if (Math.random() < .25) { const s = Math.random() < .5 ? 'a' : 'b'; m['s' + s]++; m.clock = `Pull ${m.sa + m.sb + 1}`; pushFeed(m, `${m[s]} win the pull`, true); } }
};
/* matches only change when the Control room changes them: no automatic demo */

function applyCtrl() {
  ensureBracketMatches();
  C.extra.forEach(x => { if (!M.some(m => m.id === x.id)) M.push({ sa:0, sb:0, status:'upcoming', clock:'', feed:[], ...x }); });
  Object.entries(C.m).forEach(([id, o]) => { const m = M.find(x => x.id === id); if (m) Object.assign(m, o, { feed: o.feed || m.feed }); });
  ensureBracketMatches();
  /* new dates and times from the Control room's schedule tab */
  M.forEach(m => {
    if (!m.base) m.base = { day:m.day, time:m.time, venue:m.venue };
    const o = C.sched[m.id];
    Object.assign(m, o ? { day: o.day !== undefined ? o.day : m.base.day, time: o.time || m.base.time, venue: o.venue || m.base.venue } : m.base);
  });
}
/* what the website shows right now, for the Control room's leaderboard. Written only when it changes,
   so visitors' phones don't send the same thing to the database every few seconds */
const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v);
function snapshot() {
  try {
    const body = JSON.stringify({
      matches: M.map(m => ({ id:m.id, ev:m.ev, round:m.round, a:m.a, b:m.b, sa:m.sa, sb:m.sb, status:m.status, clock:m.clock, day:m.day, time:m.time, venue:m.venue, feed:(m.feed || []).slice(0, 12) })),
      sched: schedItems().map(i => ({ key:i.key, day:i.day, time:i.time, title:i.title, venue:i.venue, cat:i.cat, note:i.note || '', was:i.was || '' })),
      table: standings().map(r => ({ b:r.b, pts:r.pts, g:r.g, s:r.s, b3:r.b3, ev:r.ev, adj:r.adj })) });
    let old = null; try { old = JSON.parse(localStorage.getItem(SNAPKEY)); } catch (e) { /* ignore */ }
    if (old) { delete old.t; if (canon(old) === canon(JSON.parse(body))) return; }   // the database reorders keys, so compare content
    localStorage.setItem(SNAPKEY, JSON.stringify({ t:Date.now(), ...JSON.parse(body) }));
  } catch (e) { /* ignore */ }
}
function rerenderFromCtrl() {
  M.forEach(m => refreshAll(m)); refreshBoards(); refreshHomeLive(); setLiveFlag();
  const sy = scrollY;
  if (['live', 'schedule', 'brackets'].includes(current)) { view.innerHTML = V[current](); applyWidths(view); scrollTo(0, sy); }
}
applyCtrl();
const evSig = () => JSON.stringify(C.events || {});
let evSeen = evSig();
addEventListener('storage', ev => { if (ev.key === CKEY) { readCtrl(); if (evSig() !== evSeen) { location.reload(); return; } applyCtrl(); rerenderFromCtrl(); snapshot(); } });
setInterval(() => { if (!document.hidden) snapshot(); }, 4000);
setTimeout(snapshot, 500);

/* hidden way in for organisers: tap the footer line "Agni 5.0 · Organised by MD10…" five times quickly */
{ let taps = [];
  document.addEventListener('click', ev => {
    if (!ev.target.closest('#orgDoor')) return;
    const now = Date.now(); taps = [...taps.filter(t => now - t < 3000), now];
    if (taps.length >= 5) { taps = []; location.hash = '#organiser'; }
  }); }

/* countdown, with states for during and after the fest */
const tStart = new Date(FEST.start).getTime(), tEnd = FEST.end ? new Date(FEST.end).getTime() : Infinity;
function tickCount() {
  const box = $('#countBox'); if (!box) return;
  const now = Date.now();
  if (now >= tEnd) { box.innerHTML = '<p class="count-state">Agni 5.0 is over. See you at Agni 6.0</p>'; return; }
  if (now >= tStart) { box.innerHTML = '<p class="count-state">Agni 5.0 is on</p>'; return; }
  const d = tStart - now;
  const parts = { d: Math.floor(d / 864e5), h: Math.floor(d / 36e5) % 24, m: Math.floor(d / 6e4) % 60, s: Math.floor(d / 1e3) % 60 };
  Object.entries(parts).forEach(([k, v]) => { const el = $(`[data-c="${k}"]`, box); if (el) el.textContent = String(v).padStart(2, '0'); });
}
setInterval(tickCount, 1000);

/* embers: the opening screen's rising embers, fixed to the screen so they stay at the bottom on every page */
let emberRAF = 0;
function startEmbers() { /* the embers now run once for the whole site (below) */ }
function stopEmbers() { /* kept so older calls still work */ }
(() => {
  if (reduced) return;
  const c = document.createElement('canvas'); c.id = 'embersAll'; c.setAttribute('aria-hidden', 'true'); document.body.appendChild(c);
  const ctx = c.getContext('2d'); let W0 = 0, H0 = 0;
  const size = () => { W0 = c.width = innerWidth; H0 = c.height = innerHeight; ctx.globalCompositeOperation = 'lighter'; };
  size(); addEventListener('resize', size);
  const sprite = document.createElement('canvas'); sprite.width = sprite.height = 32;
  const sg = sprite.getContext('2d'), grd = sg.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,236,190,1)'); grd.addColorStop(.25, 'rgba(255,170,70,.9)'); grd.addColorStop(.6, 'rgba(240,80,20,.35)'); grd.addColorStop(1, 'rgba(200,30,10,0)');
  sg.fillStyle = grd; sg.fillRect(0, 0, 32, 32);
  /* same size, speed, sway and fade as the original opening-screen embers */
  const N = innerWidth < 700 ? 26 : 46;
  const mk = y => ({ x: Math.random() * W0, y: y ?? H0 + Math.random() * 40, r: 3 + Math.random() * 7, v: .35 + Math.random() * 1.1, w: Math.random() * 6.28, life: 0, max: 220 + Math.random() * 380 });
  const P = Array.from({ length: N }, () => mk(Math.random() * H0));
  const frame = () => {
    emberRAF = requestAnimationFrame(frame);
    if (document.hidden) return;
    ctx.clearRect(0, 0, W0, H0);
    for (const p of P) {
      p.life++; p.y -= p.v; p.w += .03; p.x += Math.sin(p.w) * .45;
      ctx.globalAlpha = Math.max(0, 1 - p.life / p.max) * (0.6 + Math.sin(p.life * .2) * .3);
      ctx.drawImage(sprite, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
      if (p.life > p.max || p.y < -12) Object.assign(p, mk());
    }
  };
  frame();
})();

/* another phone changed entries, announcements, questions or photos: refresh what's on screen */
let softPending = false;
function softRefresh() {
  const busy = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || '') || !$('#modal').hidden || !drawer.hidden || current === 'enroll';
  if (busy) { softPending = true; return; }
  softPending = false;
  const sy = scrollY; view.innerHTML = V[current](); applyWidths(view); scrollTo(0, sy);
  if (current === 'home') { tickCount(); startMetro(); }
}
setInterval(() => { if (softPending) softRefresh(); }, 2500);
addEventListener('storage', ev => {
  if (ev.key === KEY) { try { const s = JSON.parse(ev.newValue); if (s && s.v === 2) S = Object.assign(freshSaved(), s); } catch (e) { return; } applyPay(); softRefresh(); }
  if (ev.key === PAYKEY) { applyPay(); softRefresh(); }
  if (ev.key === MKEY) { try { MO = JSON.parse(ev.newValue) || []; } catch (e) { return; } syncGallery(); softRefresh(); }
});

addEventListener('hashchange', go);
addEventListener('storage', ev => { if (ev.key !== 'agni5-match-v1') return; readCtrl(); applyCtrl(); rerenderFromCtrl(); snapshot(); if (current === 'brackets') { view.innerHTML = V.brackets(); applyWidths(view); } });
go();
}
