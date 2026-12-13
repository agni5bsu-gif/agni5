/* Agni 5.0 – the fest's fixed data: dates, events, rules, fees, venues.
   Everything that changes during the fest (entries, payments, scores, brackets, results,
   announcements, questions, commentary, photos) comes from the staff tools through Supabase.
   No sample people or scores live here. */

const FEST = {
  name: 'Agni 5.0',
  host: 'MD10',
  where: 'BSU · Batumi',
  start: '2027-04-03T10:00:00+04:00',      // 3 April 2027: to be confirmed
  end:   '',                               // not decided yet: leave empty until it is
  datesLabel: 'From 3 April 2027',
  enrolledBase: 0,
  volunteersBase: 0
};

/* Payments: after enrolling, students message the collector for their event's category on WhatsApp.
   wa = number in international format, digits only (995 = Georgia). PLACEHOLDERS: put the real numbers here. */
const PAY_CONTACTS = {
  esports:  { name:'Esports payments',  wa:'918304921044', show:'+91 83049 21044' },
  sports:   { name:'Sports payments',   wa:'918304921044', show:'+91 83049 21044' },
  games:    { name:'Small games payments', wa:'918304921044', show:'+91 83049 21044' }
};

const BATCHES = ['MD9','MD10','MD11','MD12','MD13','MD14','MD15','MD16','MD17','MD18','MD19'];

/* Points: 1st 10 · 2nd 6 · 3rd 3 · 1 for every event a batch enters */
const POINTS = { g: 10, s: 6, b: 3, entry: 1 };

const CATS = [
  { id: 'cultural', name: 'Cultural', blurb: 'Sing, dance, play or act on the open stage', photo: 'crowd' },
  { id: 'esports',  name: 'Esports',  blurb: 'Battles on the big screen', photo: 'esports-2' },
  { id: 'sports',   name: 'Sports',   blurb: 'Out on the ground and the court', photo: 'cat-sports' },
  { id: 'games',    name: 'Small games', blurb: 'Brains, boards and quick hands', photo: 'cat-games' }
];

/* The starting list of events (a small test set). Organisers add, edit and remove events in the
   Control room (Events tab); those changes are shared through Supabase and applied on top of this list.
   type: solo | team | act (cultural stage act, free). fee is per person (solo) or per team (team); 0 = free.
   format: knockout (drawn in the Match Desk) | judged | stage (cultural running order).
   day = 'YYYY-MM-DD' or '' while the date isn't fixed; deadline = last day to enroll, same format. */
const EVENTS = [
  { id:'cultural-show', cat:'cultural', name:'Cultural night: open stage', type:'act', fee:0, slots:0, enrolled:0, day:'', time:'18:00', venue:'Main Hall (auditorium)', deadline:'', format:'stage', maxMin:8,
    rules:['Any act: singing, dance, instrumental, skit, stand-up, poetry, anything else.','Solo or group, all from the same batch. Each act is a separate entry.','Tell us how many minutes you need (up to 8). The organisers give every act an exact slot on stage.','Be backstage at your report time, 20 minutes before your slot.','Free to enter.'] },
  { id:'group-dance', cat:'cultural', name:'Group dance', type:'act', fee:0, slots:0, enrolled:0, day:'', time:'19:00', venue:'Main Hall (auditorium)', deadline:'', format:'stage', maxMin:8,
    rules:['Groups of any size, all from the same batch.','Up to 8 minutes on stage, including setup.','Free to enter.'] },

  { id:'valorant', cat:'esports', name:'Valorant', type:'team', min:5, max:6, fee:15, slots:0, enrolled:0, day:'', time:'11:00', venue:'Esports Arena', deadline:'', format:'knockout',
    rules:['5 players + 1 optional sub.','Knockout, best of 1 until the final (best of 3).','Bring your own mouse and headset.'] },
  { id:'ea-fc', cat:'esports', name:'EA Sports FC', type:'solo', fee:3, slots:0, enrolled:0, day:'', time:'14:00', venue:'Esports Arena', deadline:'', format:'knockout',
    rules:['1v1 on console, 6-minute halves.','Extra time and penalties if level.'] },

  { id:'football', cat:'sports', name:'Football', type:'team', min:7, max:10, fee:20, slots:0, enrolled:0, day:'', time:'10:00', venue:'BSU Sports Ground', deadline:'', format:'knockout',
    rules:['7 on the field, up to 3 rolling subs.','20-minute halves, penalties if level.','Shin guards strongly recommended.'] },
  { id:'box-cricket', cat:'sports', name:'Box cricket', type:'team', min:6, max:8, fee:15, slots:0, enrolled:0, day:'', time:'10:00', venue:'Indoor Court', deadline:'', format:'knockout',
    rules:['6 overs per side, tennis ball.','Every player bowls at most 1 over.'] },

  { id:'chess', cat:'games', name:'Chess', type:'solo', fee:2, slots:0, enrolled:0, day:'', time:'12:00', venue:'Library Hall', deadline:'', format:'knockout',
    rules:['Rapid, 10 minutes + 5 seconds.'] },
  { id:'carrom', cat:'games', name:'Carrom doubles', type:'team', min:2, max:2, fee:4, slots:0, enrolled:0, day:'', time:'15:00', venue:'Student Lounge', deadline:'', format:'knockout',
    rules:['Doubles, best of 3 boards.'] }
];

/* organisers' changes from the Control room's Events tab: { id: event } to add or change, { id: null } to remove */
function applyEventEdits() {
  let E = {};
  try { E = (JSON.parse(localStorage.getItem('agni5-ctrl-v1')) || {}).events || {}; } catch (e) { E = {}; }
  Object.keys(E).forEach(id => {
    const i = EVENTS.findIndex(e => e.id === id), x = E[id];
    if (x === null) { if (i >= 0) EVENTS.splice(i, 1); return; }
    if (!x || typeof x !== 'object') return;
    const ev = { slots:0, enrolled:0, rules:[], day:'', time:'', deadline:'', ...(i >= 0 ? EVENTS[i] : {}), ...x, id };
    if (i >= 0) EVENTS[i] = ev; else EVENTS.push(ev);
  });
}
applyEventEdits();
const ALL_EVENTS = EVENTS;   // the staff apps read the same list under this name

/* Finished events. Filled in from the Control room during the fest. */
const RESULTS = [];

/* Matches. Created from the brackets below once the Match Desk draws the teams. */
const MATCHES = [];

/* Knockout brackets now come from the Match Desk's draws (see publishedDraws below). */
const BRACKETS = {};

const ANNOUNCEMENTS = [];

const FAQ = [
  { q:'How do I pay the entry fee?', a:'After you enroll, tap “Message the payments team”. WhatsApp opens with your event, batch and code already typed. Send it, and the payments team for that category replies with the bank details. Once your money arrives they mark you as paid. Cultural acts are free, so there’s nothing to pay.' },
  { q:'Can I join a team from another batch?', a:'No. Agni is batch against batch, so every member of a team must be from the same batch as the captain.' },
  { q:'What happens if I don’t pay?', a:'Unpaid entries are cancelled automatically 48 hours after enrolling, so the slot goes back to your batch.' },
  { q:'Can I change my team after enrolling?', a:'Yes, until the event’s deadline. Message your batch rep with your code and the change; they edit the entry for you.' },
  { q:'Do I get a refund if the event is cancelled?', a:'Yes, full refund if the organisers cancel. No refund if your team withdraws after the deadline.' },
  { q:'Do spectators need to register?', a:'No. Entry to watch is free. Only participants and volunteers sign up.' }
];

const QUESTIONS = [];

const VOLUNTEER_ROLES = [
  { id:'score', name:'Scorekeeper', d:'Update live scores from the field' },
  { id:'desk', name:'Registration desk', d:'Check-in and payments' },
  { id:'stage', name:'Stage crew', d:'Lights, sound, backstage' },
  { id:'photo', name:'Photography', d:'Shoot for the gallery' },
  { id:'esports', name:'Esports tech', d:'PCs, consoles, streams' },
  { id:'medical', name:'First-aid desk', d:'Med students on call' },
  { id:'hosp', name:'Hospitality', d:'Guests, judges, water' },
  { id:'social', name:'Social media', d:'Stories, reels, updates' }
];

/* Gallery photos the organisers add themselves (file names in /photos). Photos people send in are added on top. */
const GALLERY = [
  /* fx, fy = the photo's focus point (0–1 across, 0–1 down): faces and trophies. Every tile crops around it.
     class photos: these two take turns in the big tile on the home page */
  { f:'past/class-1', fx:0.5, fy:0.585, c:'The Agni family', cat:'class', album:'past' },
  { f:'past/class-2', fx:0.5, fy:0.535, c:'The Agni family', cat:'class', album:'past' },
  /* past highlights, by event type */
  { f:'past/night-crowd', fx:0.5, fy:0.55, c:'Cheering from the stands', cat:'cultural', album:'past' },
  { f:'past/sports-trophy-sand', fx:0.5, fy:0.38, c:'Champions on the sand', cat:'sports', album:'past' },
  { f:'past/football-champions', fx:0.5, fy:0.45, c:'Football champions', cat:'sports', album:'past' },
  { f:'past/trophies-boulevard', fx:0.5, fy:0.52, c:'The trophies on Batumi Boulevard', cat:'sports', album:'past' },
  { f:'past/chess-winners', fx:0.45, fy:0.25, c:'Chess winners', cat:'games', album:'past' },
  { f:'past/bowling-team', fx:0.5, fy:0.48, c:'Bowling night', cat:'games', album:'past' }
];

const SPONSOR_TIERS = [
  { id:'title', name:'Title sponsor', avail:'1 available', perks:'Your name beside the Agni flame, the top banner on every page, and a stage mention each night' },
  { id:'gold', name:'Gold partner', avail:'2 available', perks:'Home page banner, logo on the schedule and on live scores' },
  { id:'event', name:'Event partner', avail:'8 available', perks:'“Presented by” on one event’s page, bracket and live score card' },
  { id:'silver', name:'Silver supporter', avail:'6 available', perks:'Logo on the sponsor wall and in the footer' }
];

/* ceremonies on the schedule. day = 'YYYY-MM-DD', or '' until the date is fixed */
const CEREMONIES = [
  { day:'2027-04-03', time:'10:00', title:'Opening ceremony & lighting of the flame', venue:'Main Hall', cat:'cultural' },
  { day:'', time:'21:30', title:'Cultural night & DJ', venue:'Open-air stage', cat:'cultural' },
  { day:'', time:'20:30', title:'Closing ceremony & batch trophy', venue:'Main Hall', cat:'cultural' }
];

const SINGULAR = { 'Quarter-finals':'Quarter-final', 'Semi-finals':'Semi-final', 'Final':'Final' };

/* matches drawn and published from the Match Desk (desk.html), shared through Supabase.
   The website shows them on the Live page and the Control room scores them. */
function deskMatches() {
  const P = publishedDraws(), out = [];
  Object.keys(P).forEach(ev => {
    const D = P[ev], e = EVENTS.find(x => x.id === ev);
    if (!D || !e || !Array.isArray(D.matches)) return;
    const per = {}, n = {};
    D.matches.forEach(m => { if (!m.bye) per[m.r] = (per[m.r] || 0) + 1; });
    D.matches.forEach(m => {
      if (m.bye || !m.a || !m.b) return;
      n[m.r] = (n[m.r] || 0) + 1;
      const rn = (D.rounds && D.rounds[m.r] && D.rounds[m.r].name) || `Round ${m.r + 1}`;
      const round = (SINGULAR[rn] || rn) + (per[m.r] > 1 ? ` ${n[m.r]}` : '');
      const status = m.st === 'done' ? 'done' : m.st === 'live' ? 'live' : 'upcoming';
      out.push({ id:`d-${ev}-${m.r}-${m.i}`, ev, round, a:m.a, b:m.b, sa:+m.sa || 0, sb:+m.sb || 0, status,
        clock: status === 'done' ? 'Final' : '', venue:e.venue, day:e.day, time:e.time, feed:[], desk:1, ...(status === 'done' && m.w ? { decider:m.w } : {}) });
    });
  });
  return out;
}

/* published draws with the Control room's live scores and results on top:
   when a match ends in the Control room, its winner moves into the next round by itself */
function publishedDraws() {
  let P = {}, Cm = {};
  try { P = (JSON.parse(localStorage.getItem('agni5-match-v1')) || {}).published || {}; } catch (e) { P = {}; }
  try { Cm = (JSON.parse(localStorage.getItem('agni5-ctrl-v1')) || {}).m || {}; } catch (e) { Cm = {}; }
  const out = {};
  Object.keys(P).forEach(ev => {
    const D = P[ev];
    if (!D || !Array.isArray(D.matches)) { out[ev] = D; return; }
    const ms = D.matches.map(m => ({ ...m })).sort((a, b) => a.r - b.r || a.i - b.i);
    ms.forEach(m => {
      const o = Cm[`d-${ev}-${m.r}-${m.i}`];
      if (o && m.a && m.b && !m.bye) {
        if (o.status === 'live' || o.status === 'done') m.st = o.status;
        if (o.sa != null) m.sa = o.sa;
        if (o.sb != null) m.sb = o.sb;
        if (o.status === 'done') { const w = o.decider || (o.sa > o.sb ? m.a : o.sb > o.sa ? m.b : null); if (w) m.w = w; }
      }
      if (D.fmt === 'knockout' && m.st === 'done' && m.w) {
        const nx = ms.find(x => x.r === m.r + 1 && x.i === Math.floor(m.i / 2));
        if (nx) { const slot = m.i % 2 === 0 ? 'a' : 'b'; if (!nx[slot]) nx[slot] = m.w; }
      }
    });
    out[ev] = { ...D, matches: ms };
  });
  return out;
}

/* ---------- dates: every schedule item has day = 'YYYY-MM-DD' (or '' = date to be announced) ---------- */
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const WKD = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const isoDay = dt => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
const parseDay = d => { const [y, m, dd] = String(d).split('-').map(Number); return new Date(y, m - 1, dd); };
const todayISO = () => isoDay(new Date());
const dayLabel = d => { if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) return 'Date to be announced'; const x = parseDay(d); return `${WKD[x.getDay()]} ${x.getDate()} ${MON[x.getMonth()]}`; };
const dayShort = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? dayLabel(d) : 'Date TBA';
/* Monday of the week a date falls in */
const weekOf = d => { const x = parseDay(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return isoDay(x); };
function weekLabel(monday) {
  const thisW = weekOf(todayISO()), nx = parseDay(thisW); nx.setDate(nx.getDate() + 7);
  const a = parseDay(monday), b = parseDay(monday); b.setDate(b.getDate() + 6);
  const range = a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${MON[a.getMonth()]}` : `${a.getDate()} ${MON[a.getMonth()]} – ${b.getDate()} ${MON[b.getMonth()]}`;
  return monday === thisW ? `This week · ${range}` : monday === isoDay(nx) ? `Next week · ${range}` : `Week of ${range}`;
}
/* move a date + time by some minutes; returns { day, time } */
function shiftWhen(day, time, mins) {
  const [h, m] = String(time || '12:00').split(':').map(Number);
  const x = /^\d{4}-\d{2}-\d{2}$/.test(day || '') ? parseDay(day) : parseDay(todayISO());
  x.setHours(h || 0, (m || 0) + mins);
  return { day: isoDay(x), time: `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}` };
}
const whenKey = i => (/^\d{4}-\d{2}-\d{2}$/.test(i.day || '') ? i.day : '9999-99-99') + ' ' + (i.time || '');
