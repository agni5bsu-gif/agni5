/* Agni 5.0 – placeholder data.
   Everything here is SAMPLE content for the prototype. On the real site this comes from
   Supabase (live scores, brackets, results, announcements) and the Google Sheet (enrollments,
   payments, volunteers, support questions). Edit values here to preview different content. */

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
  enrolledBase: 412,
  volunteersBase: 37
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
  { id:'cultural-show', cat:'cultural', name:'Cultural night: open stage', type:'act', fee:0, slots:0, enrolled:22, day:'d2', time:'18:00', venue:'Main Hall (auditorium)', deadline:'5 Mar', format:'stage', maxMin:8,
    rules:['Any act: singing, dance, instrumental, skit, stand-up, poetry, anything else.','Solo or group, all from the same batch. Each act is a separate entry.','Tell us how many minutes you need (up to 8). The organisers give every act an exact slot on stage.','Be backstage at your report time, 20 minutes before your slot.','Free to enter.'] },

  { id:'valorant', cat:'esports', name:'Valorant', type:'team', min:5, max:6, fee:15, slots:0, enrolled:8, day:'d1', time:'11:00', venue:'Esports Arena', deadline:'3 Mar', format:'knockout',
    rules:['5 players + 1 optional sub.','Knockout, best of 1 until the final (best of 3).','Bring your own mouse and headset.'] },
  { id:'ea-fc', cat:'esports', name:'EA Sports FC', type:'solo', fee:3, slots:0, enrolled:31, day:'d1', time:'14:00', venue:'Esports Arena', deadline:'3 Mar', format:'groups',
    rules:['1v1 on console, 6-minute halves.','Extra time and penalties in knockouts.'] },
  { id:'bgmi', cat:'esports', name:'BGMI squads', type:'team', min:4, max:4, fee:10, slots:0, enrolled:14, day:'d2', time:'12:00', venue:'Esports Arena', deadline:'3 Mar', format:'points',
    rules:['Squads of 4, played on your own phones.','3 matches, points for placement and kills.'] },
  { id:'tekken', cat:'esports', name:'Tekken 8', type:'solo', fee:3, slots:0, enrolled:17, day:'d2', time:'16:00', venue:'Esports Arena', deadline:'3 Mar', format:'groups',
    rules:['Double elimination, first to 2 games.'] },

  { id:'football', cat:'sports', name:'Football', type:'team', min:7, max:10, fee:20, slots:0, enrolled:8, day:'d1', time:'10:00', venue:'BSU Sports Ground', deadline:'1 Mar', format:'knockout',
    rules:['7 on the field, up to 3 rolling subs.','20-minute halves, penalties if level in knockouts.','Shin guards strongly recommended.'] },
  { id:'box-cricket', cat:'sports', name:'Box cricket', type:'team', min:6, max:8, fee:15, slots:0, enrolled:10, day:'d2', time:'10:00', venue:'Indoor Court', deadline:'1 Mar', format:'groups',
    rules:['6 overs per side, tennis ball.','Every player bowls at most 1 over.'] },
  { id:'basketball', cat:'sports', name:'Basketball 3x3', type:'team', min:3, max:4, fee:10, slots:0, enrolled:8, day:'d1', time:'14:00', venue:'Indoor Court', deadline:'1 Mar', format:'knockout',
    rules:['First to 21 points or 10 minutes.','1 sub allowed.'] },
  { id:'tug-of-war', cat:'sports', name:'Tug of war', type:'team', min:8, max:8, fee:10, slots:0, enrolled:8, day:'d3', time:'12:00', venue:'BSU Sports Ground', deadline:'1 Mar', format:'knockout',
    rules:['8 pullers, best of 3 pulls.','No gloves with grip coating.'] },
  { id:'badminton', cat:'sports', name:'Badminton singles', type:'solo', fee:3, slots:0, enrolled:26, day:'d3', time:'10:00', venue:'Indoor Court', deadline:'1 Mar', format:'groups',
    rules:['Best of 3 games to 15.'] },

  { id:'chess', cat:'games', name:'Chess', type:'solo', fee:2, slots:0, enrolled:29, day:'d1', time:'12:00', venue:'Library Hall', deadline:'8 Mar', format:'knockout',
    rules:['Rapid, 10 minutes + 5 seconds.','Swiss rounds, then a knockout for the top 8.'] },
  { id:'photo-hunt', cat:'games', name:'Photo scavenger hunt', type:'team', min:2, max:4, fee:6, slots:0, enrolled:21, day:'d2', time:'11:00', venue:'Whole campus', deadline:'8 Mar', format:'judged',
    rules:['Teams of 2–4 get a list of 25 shots to find around campus.','2 hours. Photos uploaded through this site.','Most creative shot wins a bonus.'] },
  { id:'carrom', cat:'games', name:'Carrom doubles', type:'team', min:2, max:2, fee:4, slots:0, enrolled:12, day:'d1', time:'15:00', venue:'Student Lounge', deadline:'8 Mar', format:'groups',
    rules:['Doubles, best of 3 boards.'] },
  { id:'quiz', cat:'games', name:'Med & pop-culture quiz', type:'team', min:2, max:3, fee:6, slots:0, enrolled:16, day:'d3', time:'14:00', venue:'Lecture Hall 2', deadline:'8 Mar', format:'judged',
    rules:['Teams of 2–3, written prelims then a stage final.'] }
];

/* Finished events (sample). Medals and points on the leaderboard are worked out from these. */
const RESULTS = [
  { ev:'ea-fc',        p:['MD10','MD12','MD14'] },
  { ev:'carrom',       p:['MD11','MD14','MD12'] }
];

/* Matches running right now or coming up. More are created automatically from the brackets below. */
const MATCHES = [
  { id:'m-fb-sf1', ev:'football', round:'Semi-final 1', a:'MD10', b:'MD13', sa:2, sb:1, status:'live', clock:"31'", venue:'BSU Sports Ground', day:'d1', time:'15:30',
    feed:[{t:"29'",x:'Goal! MD10 curl one in from the edge of the box',k:1},{t:"25'",x:'Yellow card, MD13 #6 for a late tackle'},{t:"20'",x:'Half-time, 1–1'},{t:"14'",x:'Goal! MD13 level it from a corner',k:1},{t:"6'",x:'Goal! MD10 open the scoring on the counter',k:1}] },
  { id:'m-val-sf1', ev:'valorant', round:'Semi-final 1', a:'MD12', b:'MD15', sa:0, sb:0, status:'upcoming', clock:'', venue:'Esports Arena', day:'d1', time:'16:00', feed:[] },
  { id:'m-bb-qf2', ev:'basketball', round:'Quarter-final 2', a:'MD14', b:'MD9', sa:21, sb:17, status:'done', clock:'Final', venue:'Indoor Court', day:'d1', time:'15:45',
    feed:[{t:'',x:'Full time. MD14 win 21–17',k:1},{t:'',x:'MD9 cut it to two with a long two'},{t:'',x:'MD14 three from the corner'}] },
  { id:'m-chess-qf1', ev:'chess', round:'Quarter-final 1', a:'MD11', b:'MD17', sa:1, sb:0, status:'done', clock:'Final', venue:'Library Hall', day:'d1', time:'13:00',
    feed:[{t:'Move 41',x:'MD17 resigns. MD11 through to the semis',k:1}] }
];

/* Knockout brackets. Each game: [teamA, teamB, scoreA, scoreB, status, note]. null = not decided yet.
   Each round has a day and one start time per game. */
const BRACKETS = {
  football: { name:'Football', rounds:[
    { name:'Quarter-finals', day:'d1', times:['10:00','10:50','11:40','12:30'], games:[['MD10','MD18',3,0,'done'],['MD13','MD9',2,2,'done','MD13 on pens'],['MD12','MD11',1,0,'done'],['MD16','MD14',2,1,'done']] },
    { name:'Semi-finals', day:'d1', times:['15:30','17:00'], games:[[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming']] },
    { name:'Final', day:'d3', times:['17:00'], games:[[null,null,null,null,'upcoming']] }
  ]},
  valorant: { name:'Valorant', rounds:[
    { name:'Quarter-finals', day:'d1', times:['11:00','11:45','12:30','13:15'], games:[['MD12','MD19',13,4,'done'],['MD15','MD10',13,9,'done'],['MD11','MD14',13,11,'done'],['MD9','MD17',13,6,'done']] },
    { name:'Semi-finals', day:'d1', times:['16:00','17:00'], games:[[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming']] },
    { name:'Final', day:'d2', times:['19:00'], games:[[null,null,null,null,'upcoming']] }
  ]},
  basketball: { name:'Basketball 3x3', rounds:[
    { name:'Quarter-finals', day:'d1', times:['14:00','15:45','16:30','17:15'], games:[['MD12','MD18',21,14,'done'],['MD14','MD9',null,null,'upcoming'],['MD10','MD16',null,null,'upcoming'],['MD11','MD13',null,null,'upcoming']] },
    { name:'Semi-finals', day:'d2', times:['14:00','14:30'], games:[[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming']] },
    { name:'Final', day:'d3', times:['15:00'], games:[[null,null,null,null,'upcoming']] }
  ]},
  chess: { name:'Chess', rounds:[
    { name:'Quarter-finals', day:'d1', times:['13:00','13:00','13:00','13:00'], games:[['MD11','MD17',null,null,'upcoming'],['MD10','MD12',0.5,0.5,'done','MD10 on tiebreak'],['MD14','MD9',1,0,'done'],['MD13','MD16',0,1,'done']] },
    { name:'Semi-finals', day:'d2', times:['12:00','12:00'], games:[[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming']] },
    { name:'Final', day:'d2', times:['15:00'], games:[[null,null,null,null,'upcoming']] }
  ]},
  'tug-of-war': { name:'Tug of war', rounds:[
    { name:'Quarter-finals', day:'d3', times:['12:00','12:20','12:40','13:00'], games:[['MD15','MD9',null,null,'upcoming'],['MD10','MD19',null,null,'upcoming'],['MD13','MD12',null,null,'upcoming'],['MD18','MD11',null,null,'upcoming']] },
    { name:'Semi-finals', day:'d3', times:['14:00','14:20'], games:[[null,null,null,null,'upcoming'],[null,null,null,null,'upcoming']] },
    { name:'Final', day:'d3', times:['16:00'], games:[[null,null,null,null,'upcoming']] }
  ]}
};

const ANNOUNCEMENTS = [
  { when:'Today · 09:40', tag:'Schedule', title:'Football semi-final 2 moved to 17:00', body:'The pitch needs a short break after semi-final 1. Both teams, please report to the touchline by 16:40.', isNew:true },
  { when:'Yesterday · 21:15', tag:'Enrollment', title:'Enrollment for sports closes 1 March', body:'Batch reps: confirm your football, cricket and tug-of-war squads before the deadline. Unpaid entries expire after 48 hours.' },
  { when:'2 days ago', tag:'Volunteers', title:'We need 12 more scorekeepers', body:'One person per match updates the score from the field on their phone. Training takes 10 minutes. Sign up on the Volunteer page.' },
  { when:'4 days ago', tag:'General', title:'Theme for the ramp walk revealed on 1 March', body:'Teams can start rehearsing walks now, costumes after the reveal.' }
];

const FAQ = [
  { q:'How do I pay the entry fee?', a:'After you enroll, tap “Message the payments team”. WhatsApp opens with your event, batch and code already typed. Send it, and the payments team for that category replies with the bank details. Once your money arrives they mark you as paid. Cultural acts are free, so there’s nothing to pay.' },
  { q:'Can I join a team from another batch?', a:'No. Agni is batch against batch, so every member of a team must be from the same batch as the captain.' },
  { q:'What happens if I don’t pay?', a:'Unpaid entries are cancelled automatically 48 hours after enrolling, so the slot goes back to your batch.' },
  { q:'Can I change my team after enrolling?', a:'Yes, until the event’s deadline. Message your batch rep with your code and the change; they edit the entry for you.' },
  { q:'Do I get a refund if the event is cancelled?', a:'Yes, full refund if the organisers cancel. No refund if your team withdraws after the deadline.' },
  { q:'Do spectators need to register?', a:'No. Entry to watch is free. Only participants and volunteers sign up.' }
];

const QUESTIONS = [
  { who:'MD15 student', ev:'valorant', when:'1 h ago', q:'Can we use our own keyboards in the Valorant matches?', a:'Yes, bring your own keyboard, mouse and headset. PCs have USB ports at the front.' },
  { who:'MD12 student', ev:'photo-hunt', when:'3 h ago', q:'Do the photos have to be taken on a phone or can we use a camera?', a:'Any camera works, as long as you can upload the files within the 2 hours.' },
  { who:'MD18 student', ev:'cultural-show', when:'5 h ago', q:'Is there a green room for costume changes near the Main Hall?', a:'' }
];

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

/* Photos: file names in /photos. Swap any file for a real Agni photo with the same name. */
const GALLERY = [
  { f:'crowd', c:'Crowd at the closing night', cat:'cultural' },
  { f:'audience', c:'Main Hall during the opening ceremony', cat:'cultural' },
  { f:'esports-2', c:'Esports arena before the semi-finals', cat:'esports' },
  { f:'sport-2', c:'Track races on the sports ground', cat:'sports' },
  { f:'singer', c:'Solo singing round', cat:'cultural' },
  { f:'chess', c:'Chess quarter-final', cat:'games' },
  { f:'dj', c:'DJ night', cat:'cultural' },
  { f:'esports-1', c:'Controllers ready', cat:'esports' },
  { f:'fire', c:'Lighting the flame', cat:'cultural' },
  { f:'camera-2', c:'Photo scavenger hunt', cat:'games' },
  { f:'sparklers', c:'Sparklers on the final night', cat:'cultural' },
  { f:'camera', c:'Photo hunt kit', cat:'games' }
];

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
