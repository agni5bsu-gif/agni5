/* Agni 5.0 – the fest's fixed data: dates, events, rules, fees, venues.
   Everything that changes during the fest (entries, payments, scores, brackets, results,
   announcements, questions, commentary, photos) comes from the staff tools through Supabase.
   No sample people or scores live here. */

const FEST = {
  name: 'Agni 5.0',
  host: 'MD10',
  where: 'BSU · Batumi',
  start: '2027-03-12T10:00:00+04:00',      // sample date: change when the real date is fixed
  end:   '2027-03-14T23:00:00+04:00',
  datesLabel: '12–14 March 2027',
  days: [
    { id: 'd1', label: 'Fri 12 Mar', short: 'Day 1' },
    { id: 'd2', label: 'Sat 13 Mar', short: 'Day 2' },
    { id: 'd3', label: 'Sun 14 Mar', short: 'Day 3' }
  ],
  enrolledBase: 0,
  volunteersBase: 0
};

/* Payments: after enrolling, students message the collector for their event's category on WhatsApp.
   wa = number in international format, digits only (995 = Georgia). PLACEHOLDERS: put the real numbers here. */
const PAY_CONTACTS = {
  esports:  { name:'Esports payments',  wa:'96878269142', show:'+968 7826 9142' },
  sports:   { name:'Sports payments',   wa:'96878269142', show:'+968 7826 9142' },
  games:    { name:'Small games payments', wa:'96878269142', show:'+968 7826 9142' }
};

const BATCHES = ['MD9','MD10','MD11','MD12','MD13','MD14','MD15','MD16','MD17','MD18','MD19'];

/* Points: 1st 10 · 2nd 6 · 3rd 3 · 1 for every event a batch enters */
const POINTS = { g: 10, s: 6, b: 3, entry: 1 };

const CATS = [
  { id: 'cultural', name: 'Cultural', blurb: 'One open stage: sing, dance, play or act. Free to enter', photo: 'crowd' },
  { id: 'esports',  name: 'Esports',  blurb: 'Valorant, EA FC, BGMI and more on the big screen', photo: 'esports-2' },
  { id: 'sports',   name: 'Sports',   blurb: 'Football, cricket, basketball and tug of war', photo: 'sport-2' },
  { id: 'games',    name: 'Small games', blurb: 'Chess, photo scavenger hunt, carrom and quiz', photo: 'chess' }
];

/* type: solo | team | act (cultural stage act, free). fee is per person (solo) or per team (team); 0 = free.
   slots = max entries per batch (0 = no limit; a batch can enter as many teams or people as it likes). enrolled = sample entries so far (spread across batches). */
const EVENTS = [
  { id:'cultural-show', cat:'cultural', name:'Cultural night: open stage', type:'act', fee:0, slots:0, enrolled:0, day:'d2', time:'18:00', venue:'Main Hall (auditorium)', deadline:'5 Mar', format:'stage', maxMin:8,
    rules:['Any act: singing, dance, instrumental, skit, stand-up, poetry, anything else.','Solo or group, all from the same batch. Each act is a separate entry.','Tell us how many minutes you need (up to 8). The organisers give every act an exact slot on stage.','Be backstage at your report time, 20 minutes before your slot.','Free to enter.'] },

  { id:'valorant', cat:'esports', name:'Valorant', type:'team', min:5, max:6, fee:15, slots:0, enrolled:0, day:'d1', time:'11:00', venue:'Esports Arena', deadline:'3 Mar', format:'knockout',
    rules:['5 players + 1 optional sub.','Knockout, best of 1 until the final (best of 3).','Bring your own mouse and headset.'] },
  { id:'ea-fc', cat:'esports', name:'EA Sports FC', type:'solo', fee:3, slots:0, enrolled:0, day:'d1', time:'14:00', venue:'Esports Arena', deadline:'3 Mar', format:'groups',
    rules:['1v1 on console, 6-minute halves.','Extra time and penalties in knockouts.'] },
  { id:'bgmi', cat:'esports', name:'BGMI squads', type:'team', min:4, max:4, fee:10, slots:0, enrolled:0, day:'d2', time:'12:00', venue:'Esports Arena', deadline:'3 Mar', format:'points',
    rules:['Squads of 4, played on your own phones.','3 matches, points for placement and kills.'] },
  { id:'tekken', cat:'esports', name:'Tekken 8', type:'solo', fee:3, slots:0, enrolled:0, day:'d2', time:'16:00', venue:'Esports Arena', deadline:'3 Mar', format:'groups',
    rules:['Double elimination, first to 2 games.'] },

  { id:'football', cat:'sports', name:'Football', type:'team', min:7, max:10, fee:20, slots:0, enrolled:0, day:'d1', time:'10:00', venue:'BSU Sports Ground', deadline:'1 Mar', format:'knockout',
    rules:['7 on the field, up to 3 rolling subs.','20-minute halves, penalties if level in knockouts.','Shin guards strongly recommended.'] },
  { id:'box-cricket', cat:'sports', name:'Box cricket', type:'team', min:6, max:8, fee:15, slots:0, enrolled:0, day:'d2', time:'10:00', venue:'Indoor Court', deadline:'1 Mar', format:'groups',
    rules:['6 overs per side, tennis ball.','Every player bowls at most 1 over.'] },
  { id:'basketball', cat:'sports', name:'Basketball 3x3', type:'team', min:3, max:4, fee:10, slots:0, enrolled:0, day:'d1', time:'14:00', venue:'Indoor Court', deadline:'1 Mar', format:'knockout',
    rules:['First to 21 points or 10 minutes.','1 sub allowed.'] },
  { id:'tug-of-war', cat:'sports', name:'Tug of war', type:'team', min:8, max:8, fee:10, slots:0, enrolled:0, day:'d3', time:'12:00', venue:'BSU Sports Ground', deadline:'1 Mar', format:'knockout',
    rules:['8 pullers, best of 3 pulls.','No gloves with grip coating.'] },
  { id:'badminton', cat:'sports', name:'Badminton singles', type:'solo', fee:3, slots:0, enrolled:0, day:'d3', time:'10:00', venue:'Indoor Court', deadline:'1 Mar', format:'groups',
    rules:['Best of 3 games to 15.'] },

  { id:'chess', cat:'games', name:'Chess', type:'solo', fee:2, slots:0, enrolled:0, day:'d1', time:'12:00', venue:'Library Hall', deadline:'8 Mar', format:'knockout',
    rules:['Rapid, 10 minutes + 5 seconds.','Swiss rounds, then a knockout for the top 8.'] },
  { id:'photo-hunt', cat:'games', name:'Photo scavenger hunt', type:'team', min:2, max:4, fee:6, slots:0, enrolled:0, day:'d2', time:'11:00', venue:'Whole campus', deadline:'8 Mar', format:'judged',
    rules:['Teams of 2–4 get a list of 25 shots to find around campus.','2 hours. Photos uploaded through this site.','Most creative shot wins a bonus.'] },
  { id:'carrom', cat:'games', name:'Carrom doubles', type:'team', min:2, max:2, fee:4, slots:0, enrolled:0, day:'d1', time:'15:00', venue:'Student Lounge', deadline:'8 Mar', format:'groups',
    rules:['Doubles, best of 3 boards.'] },
  { id:'quiz', cat:'games', name:'Med & pop-culture quiz', type:'team', min:2, max:3, fee:6, slots:0, enrolled:0, day:'d3', time:'14:00', venue:'Lecture Hall 2', deadline:'8 Mar', format:'judged',
    rules:['Teams of 2–3, written prelims then a stage final.'] }
];

/* Finished events. Filled in from the Control room during the fest. */
const RESULTS = [];

/* Matches. Created from the brackets below once the Match Desk draws the teams. */
const MATCHES = [];

/* Knockout brackets. Each game: [teamA, teamB, scoreA, scoreB, status, note]. null = not decided yet.
   Each round has a day and one start time per game. */
const BRACKETS = {
  football: { name:'Football', rounds:[
    { name:'Quarter-finals', day:'d1', times:['10:00','10:50','11:40','12:30'], games:[[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming']] },
    { name:'Semi-finals', day:'d1', times:['15:30','17:00'], games:[[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming']] },
    { name:'Final', day:'d3', times:['17:00'], games:[[null,null,null,null,'upcoming']] }
  ]},
  valorant: { name:'Valorant', rounds:[
    { name:'Quarter-finals', day:'d1', times:['11:00','11:45','12:30','13:15'], games:[[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming']] },
    { name:'Semi-finals', day:'d1', times:['16:00','17:00'], games:[[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming']] },
    { name:'Final', day:'d2', times:['19:00'], games:[[null,null,null,null,'upcoming']] }
  ]},
  basketball: { name:'Basketball 3x3', rounds:[
    { name:'Quarter-finals', day:'d1', times:['14:00','15:45','16:30','17:15'], games:[[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming']] },
    { name:'Semi-finals', day:'d2', times:['14:00','14:30'], games:[[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming']] },
    { name:'Final', day:'d3', times:['15:00'], games:[[null,null,null,null,'upcoming']] }
  ]},
  chess: { name:'Chess', rounds:[
    { name:'Quarter-finals', day:'d1', times:['13:00','13:00','13:00','13:00'], games:[[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming']] },
    { name:'Semi-finals', day:'d2', times:['12:00','12:00'], games:[[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming']] },
    { name:'Final', day:'d2', times:['15:00'], games:[[null,null,null,null,'upcoming']] }
  ]},
  'tug-of-war': { name:'Tug of war', rounds:[
    { name:'Quarter-finals', day:'d3', times:['12:00','12:20','12:40','13:00'], games:[[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming']] },
    { name:'Semi-finals', day:'d3', times:['14:00','14:20'], games:[[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming']] },
    { name:'Final', day:'d3', times:['16:00'], games:[[null,null,null,null,'upcoming']] }
  ]}
};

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
const GALLERY = [];

const SPONSOR_TIERS = [
  { id:'title', name:'Title sponsor', avail:'1 available', perks:'Your name beside the Agni flame, the top banner on every page, and a stage mention each night' },
  { id:'gold', name:'Gold partner', avail:'2 available', perks:'Home page banner, logo on the schedule and on live scores' },
  { id:'event', name:'Event partner', avail:'8 available', perks:'“Presented by” on one event’s page, bracket and live score card' },
  { id:'silver', name:'Silver supporter', avail:'6 available', perks:'Logo on the sponsor wall and in the footer' }
];

/* ceremonies on the schedule */
const CEREMONIES = [
  { day:'d1', time:'09:30', title:'Opening ceremony & lighting of the flame', venue:'Main Hall', cat:'cultural', status:'done' },
  { day:'d2', time:'21:30', title:'Cultural night & DJ', venue:'Open-air stage', cat:'cultural' },
  { day:'d3', time:'20:30', title:'Closing ceremony & batch trophy', venue:'Main Hall', cat:'cultural' }
];

const SINGULAR = { 'Quarter-finals':'Quarter-final', 'Semi-finals':'Semi-final', 'Final':'Final' };

/* matches drawn and published from the Match Desk (desk.html), shared through Supabase.
   The website shows them on the Live page and the Control room scores them. */
function deskMatches() {
  let P = {};
  try { P = (JSON.parse(localStorage.getItem('agni5-match-v1')) || {}).published || {}; } catch (e) { P = {}; }
  const out = [];
  Object.keys(P).forEach(ev => {
    const D = P[ev], e = EVENTS.find(x => x.id === ev);
    if (!D || !e || !Array.isArray(D.matches)) return;
    const B = BRACKETS[ev], per = {}, n = {};
    D.matches.forEach(m => { if (!m.bye) per[m.r] = (per[m.r] || 0) + 1; });
    D.matches.forEach(m => {
      if (m.bye || !m.a || !m.b) return;
      n[m.r] = (n[m.r] || 0) + 1;
      const rn = (D.rounds && D.rounds[m.r] && D.rounds[m.r].name) || `Round ${m.r + 1}`;
      const round = (SINGULAR[rn] || rn) + (per[m.r] > 1 ? ` ${n[m.r]}` : '');
      const br = B && B.rounds[m.r];
      const status = m.st === 'done' ? 'done' : m.st === 'live' ? 'live' : 'upcoming';
      out.push({ id:`d-${ev}-${m.r}-${m.i}`, ev, round, a:m.a, b:m.b, sa:+m.sa || 0, sb:+m.sb || 0, status,
        clock: status === 'done' ? 'Final' : '', venue:e.venue, day: br ? br.day : e.day,
        time: br ? (br.times[m.i] || br.times[0]) : e.time, feed:[], desk:1, ...(status === 'done' && m.w ? { decider:m.w } : {}) });
    });
  });
  return out;
}
