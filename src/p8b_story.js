/* ============================ STORY MODE ============================
   The 24 contracts told as one story in five chapters. One job is marked on the streets at a time,
   somebody phones to say who wants what and why, and the job log (TAB) always says what comes next. */
const STORY_COLOR = '#ffd23e';
const CAST = {
  nadia: { name: 'NADIA REYES', first: 'Nadia', role: 'runs the night cabs', color: '#ffd23e' },
  juno:  { name: 'JUNO PARK', first: 'Juno', role: 'racer and code-breaker', color: '#ff6fb5' },
  otto:  { name: 'OTTO BRANDT', first: 'Otto', role: 'crew boss', color: '#5fe3ff' },
  moss:  { name: 'MOSS', first: 'Moss', role: 'former detective', color: '#9dff6e' }
};
const CHAPTERS = [
  { title: 'NIGHT SHIFT', blurb: 'You arrive with $500 and one phone number. Nadia’s brother Rafa drove for Halcyon, the firm that runs Fort Halo, and he has vanished.', jobs: [
    { id: 17, who: 'nadia', done: 'Every drop made. Rafa was right about you.', call: ['So you’re the driver. I’m Nadia. I run the night cabs.', 'My brother Rafa drove for Halcyon, the firm that runs Fort Halo. Three weeks ago he stopped calling.', 'Finding him takes a crew, and a crew takes money. Do my night run first. Follow the yellow line.'] },
    { id: 6, who: 'nadia', done: 'He talked. Rafa had been asking about a Halcyon payroll.', call: ['A man who drank with Rafa will talk, once a package of his gets moved.', 'The police want that package too. Get it up to Skyline Heights before the buyer walks.'] },
    { id: 4, who: 'juno', done: 'Okay. That was not luck.', call: ['Juno here. Nadia says you can drive. I don’t take anyone’s word for that.', 'Bring a car to my grid and beat the Redline racers. Win, and I’ll help you dig.'] },
    { id: 20, who: 'juno', done: 'Otto saw that. He is building a crew, and you are on the list.', call: ['One more thing before I introduce you. My boss hates drivers who only go straight.', 'Put on a show down at Neon Beach. Slide it, hold it, make them look.'] }
  ] },
  { title: 'THE CREW', blurb: 'Otto Brandt has a plan: Halcyon keeps its books in the Cyber-Bank. Steal them and find out what Rafa saw.', jobs: [
    { id: 2, who: 'otto', done: 'The codes are good. Now we need wheels nobody can trace.', call: ['Otto Brandt. Halcyon’s money sleeps in the Cyber-Bank, and their books sleep with it.', 'First we need the guard codes: three terminals in the Corporate Plaza alleys. Mind the lasers.'] },
    { id: 18, who: 'otto', done: 'Clean cars, full tanks. We are ready for the bank.', call: ['A crew on foot is a queue for the cells. I need three cars, and I’m picky.', 'Take them one at a time and leave each at a chop-shop. Expect company.'] },
    { id: 1, who: 'otto', done: 'We have the ledger. Halcyon has been paying the Harbor syndicate. Why?', call: ['This is the one. Get to the Downtown Cyber-Bank and hold the street while we drill.', 'SWAT will come in waves. When the vault opens, lose them and meet me at the Harbor safehouse.'] },
    { id: 9, who: 'otto', done: 'Everyone is home. Nobody forgets who came back for them.', call: ['Half the crew is still pinned down near the bank’s back vault. Bring a car and get them out.', 'The alarm will trip. Reach the Sunset Marina hideout before their nerve goes.'] },
    { id: 8, who: 'juno', done: 'Clean. I’ve cracked the ledger. You’ll want to sit down.', call: ['Halcyon knows your face now. Their tails are all over town.', 'Run the whole Ring Road flat out and shake them while I open that ledger.'] }
  ] },
  { title: 'BAD BLOOD', blurb: 'The ledger shows Commander Kross of Halcyon paying the Harbor syndicate to cause the very trouble he is hired to stop.', jobs: [
    { id: 7, who: 'juno', done: 'They felt that. Now they want you down at their scrapyard.', call: ['The syndicate gets paid to start fires so that Commander Kross can put them out.', 'Their cars are working the Harbor tonight. Wreck every one of them.'] },
    { id: 19, who: 'juno', done: 'One of them talked: Halcyon is moving hardware in an armoured truck.', call: ['The syndicate settles things with metal. Turn up at Rustline and you’ll get an answer about Rafa.', 'Last car rolling wins. Ram them or shoot them, I don’t care which.'] },
    { id: 3, who: 'juno', done: 'Army rifles, in a private firm’s truck. Kross is arming for something.', call: ['That truck is out on the Overdrive Highway right now.', 'Stop it without blowing it up, take the wheel, and bring it to the East chop-shop.'] },
    { id: 21, who: 'otto', done: 'The file says Rafa saw too much. He is being held at Fort Halo. Alive.', call: ['The syndicate’s paymaster is running with a file on Rafa, in a Phantom GT.', 'Run them down before they reach Kross. Stay on that bumper.'] },
    { id: 22, who: 'nadia', done: 'Kross is on every screen in the city, and he is not taking it well.', call: ['A reporter called Sam Okoye will put Kross on every screen, if they live to the gala.', 'Meet the limo at the Emerald Gardens gate and keep the hitmen off it.'] }
  ] },
  { title: 'MANHUNT', blurb: 'Kross has bought the precinct and put your face on every screen. Moss, who quit the force over it, knows how he works.', jobs: [
    { id: 10, who: 'moss', done: 'Nice shooting. Now he will throw everything at you.', call: ['Name’s Moss. I carried a badge until Kross bought the precinct.', 'He has put a gunship on you. There’s a crate with an SMG, EMP and frags. Knock it out of the sky.'] },
    { id: 5, who: 'moss', done: 'You’re a ghost again. Time to hit back.', call: ['Every cruiser in the city has your picture. There is nowhere to hide, so don’t.', 'Stay alive until their shift changes, then drop off the map.'] },
    { id: 14, who: 'moss', done: 'His chain of command just broke.', call: ['Three of Kross’s officers run the manhunt. Without them his soldiers don’t move.', 'They travel with squads. Take your shot and keep moving.'] },
    { id: 13, who: 'moss', done: 'Nothing got through. Now we go to him.', call: ['Kross is bringing the rest of his armour round the Ring Road tonight.', 'If it reaches downtown, it’s over. Destroy every vehicle.'] }
  ] },
  { title: 'FORT HALO', blurb: 'Rafa is alive inside the fort. Arm up, protect the people who hid you, and finish it.', jobs: [
    { id: 11, who: 'otto', done: 'Look at all this. Now we are armed like they are.', call: ['We can’t take a fort with pistols. Its outer depot has what we need.', 'Clear out the soldiers and the carriers. Use cover, use frags.'] },
    { id: 12, who: 'nadia', done: 'Every family is out. My drivers are calling you the Night Shift.', call: ['Kross is sending troops to sweep the streets that hid you.', 'Hold the intersection until my drivers get the families out.'] },
    { id: 15, who: 'moss', done: 'One less tank. He had two.', call: ['He has a tank. Of course he has a tank.', 'Frags and the EMP are your friends. Do not stand in front of it.'] },
    { id: 23, who: 'otto', done: 'I’m keeping that one. Kross has just declared martial law.', call: ['Remember Moss saying he had two? I borrowed the other one.', 'Climb in and take your time aiming. Six waves are coming for it.'] },
    { id: 16, who: 'juno', done: 'It aired. The police have stood down. Only the fort is left.', call: ['Kross has shut the city: soldiers, police, a gunship, all of it.', 'Stay alive while I get his own orders onto the news, then find a safehouse.'] },
    { id: 24, who: 'nadia', done: 'Rafa’s home. Kross is in cuffs. The city is yours, driver.', call: ['Rafa is inside Fort Halo. This is it.', 'Destroy both command trucks and the gates open. Come back, both of you.'] }
  ] }
];
const JOBS = [];
CHAPTERS.forEach((ch, i) => ch.jobs.forEach((j) => { j.ch = i; j.n = JOBS.length + 1; JOBS.push(j); }));
const jobName = (c) => c.title.split('— ')[1];

class Story {
  constructor(g) {
    this.g = g;
    this.buildUI();
    this.reset();
    window.addEventListener('keydown', (e) => this.onKey(e));
  }
  reset() {
    this.heard = new Set(); this.fails = {}; this.call = null; this.failed = null; this.key = ''; this.wait = 2.5; this.subT = 0; this.bannerT = 0;
    this.hide(this.phone); this.hide(this.subEl); this.hide(this.bannerEl); this.hide(this.failEl);
  }
  data() { return { heard: [...this.heard], fails: this.fails }; }
  load(d) { if (!d) return; this.heard = new Set(d.heard || []); this.fails = d.fails || {}; }
  next() { return JOBS.find((j) => !this.g.missions.done.has(j.id)) || null; }
  job(id) { return JOBS.find((j) => j.id === id) || null; }
  beacon(id) { return this.g.world.beacons.find((k) => k.id === id); }
  place(id) { const b = this.beacon(id); return this.g.world.getDistrictName(b.x, b.y); }

  /* what the objective box says while no job is running */
  idle() {
    const j = this.next();
    if (!j) return { title: 'STORY COMPLETE', text: 'Rafa is home and the city is yours. Free roam: side gigs (T), races and stunts.' };
    return { title: 'CHAPTER ' + (j.ch + 1) + ' · ' + CHAPTERS[j.ch].title, text: 'NEXT: ' + CAST[j.who].first + ' has a job. Follow the yellow line to the yellow marker in ' + this.place(j.id) + '. [TAB] job log.' };
  }

  /* ---- screen pieces ---- */
  buildUI() {
    const root = document.getElementById('game-root');
    const mk = (id, html, parent) => { const e = document.createElement('div'); e.id = id; if (html) e.innerHTML = html; (parent || root).appendChild(e); return e; };
    this.phone = mk('st-call', '<i></i><div><b></b><small></small><p></p><u>TAP or ENTER ›</u></div>');
    this.avatar = this.phone.querySelector('i'); this.nameEl = this.phone.querySelector('b'); this.roleEl = this.phone.querySelector('small'); this.lineEl = this.phone.querySelector('p');
    this.phone.addEventListener('click', () => this.advance());
    for (const t of ['pointerdown', 'touchstart', 'mousedown']) this.phone.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
    this.subEl = mk('st-obj', '<small>NEW OBJECTIVE</small><span></span>');
    this.bannerEl = mk('st-banner', '<small></small><b></b>');
    this.failEl = mk('st-fail', '<small>JOB FAILED</small><b></b><span></span><div><button type="button" data-st="retry">TRY AGAIN</button><button type="button" data-st="skip">SKIP THIS JOB</button><button type="button" data-st="later">LATER</button></div><em>ENTER tries again · BACKSPACE closes</em>');
    this.failEl.addEventListener('click', (e) => { const b = e.target.closest('[data-st]'); if (b) this.action(b.dataset.st); });
    for (const t of ['pointerdown', 'touchstart', 'mousedown']) this.failEl.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
  }
  show(el) { if (el) el.classList.add('show'); }
  hide(el) { if (el) el.classList.remove('show'); }
  banner(small, big, secs) {
    this.bannerEl.querySelector('small').textContent = small; this.bannerEl.querySelector('b').textContent = big;
    this.bannerT = secs || 3.2; this.show(this.bannerEl);
  }

  /* ---- phone calls ---- */
  ring(j) {
    this.heard.add(j.id);
    const c = CAST[j.who];
    this.call = { who: j.who, lines: j.call, i: 0, chars: 0, hold: 0, ring: 1.3 };
    this.avatar.textContent = c.name[0]; this.avatar.style.background = c.color;
    this.nameEl.textContent = c.name; this.nameEl.style.color = c.color; this.roleEl.textContent = 'INCOMING CALL…'; this.lineEl.textContent = '';
    this.phone.classList.add('ringing'); this.show(this.phone);
    this.g.sound.phone();
    if (CHAPTERS[j.ch].jobs[0] === j) this.banner('CHAPTER ' + (j.ch + 1), CHAPTERS[j.ch].title, 4);
  }
  answer() {
    const c = this.call; c.ring = 0;
    this.phone.classList.remove('ringing'); this.roleEl.textContent = CAST[c.who].role;
  }
  advance() {
    const c = this.call; if (!c) return;
    if (c.ring > 0) { this.answer(); return; }
    const line = c.lines[c.i];
    if (c.chars < line.length) { c.chars = line.length; this.lineEl.textContent = line; return; }
    c.i++; c.chars = 0; c.hold = 0;
    if (c.i >= c.lines.length) this.hangUp(); else this.lineEl.textContent = '';
  }
  hangUp() { this.call = null; this.hide(this.phone); }

  objective(text) {
    const clean = String(text || '').replace(/,\s*\d+s\./, '.').replace(/\s*—\s*\d+s\b.*$/, '.').replace(/\s*\[TAB\].*$/, '');
    this.subEl.querySelector('span').textContent = kt(clean);
    this.subT = 6.5; this.show(this.subEl);
  }

  /* ---- hooks from the mission system ---- */
  onStart(c) {
    const j = this.job(c.id);
    this.hangUp(); this.failed = null; this.hide(this.failEl); this.key = '';
    if (j) { this.heard.add(j.id); this.banner('CHAPTER ' + (j.ch + 1) + ' · JOB ' + j.n + ' OF ' + JOBS.length, jobName(c), 3.4); }
  }
  onComplete(c) {
    this.failed = null; delete this.fails[c.id]; this.hide(this.subEl); this.hide(this.bannerEl); this.bannerT = 0; this.wait = 8;
    if (!this.next()) this.banner('THE END', 'THE CITY IS YOURS', 9);
  }
  onFail(c, reason) {
    this.fails[c.id] = (this.fails[c.id] || 0) + 1;
    this.failed = { id: c.id, reason, shown: false, t: 0 };
    this.hide(this.subEl); this.hide(this.bannerEl);
  }

  showFail() {
    const f = this.failed, j = this.job(f.id);
    this.failEl.querySelector('b').textContent = jobName(CONTRACTS[f.id - 1]);
    this.failEl.querySelector('span').textContent = f.reason + (j ? '  ·  ' + CAST[j.who].first + ' is still waiting.' : '');
    this.failEl.querySelector('[data-st="skip"]').hidden = (this.fails[f.id] || 0) < 3;
    f.shown = true; f.t = 18; this.show(this.failEl);
  }
  action(a) {
    const g = this.g;
    if (a === 'retry') { if (g.panel === 'story') g.street.closePanel(); this.retry(); }
    else if (a === 'skip') { this.skip(); if (g.panel === 'story') g.street.renderPanel(); }
    else if (a === 'later') { this.hide(this.failEl); if (this.failed) this.failed.t = 0; }
    else if (a === 'route') { g.street.closePanel(); g.gps.wp = null; g.gps.tgtKey = null; g.updateRoute(true); g.toast('GPS SET — FOLLOW THE YELLOW LINE'); }
  }
  /* put the runner back at the marker, in a sound car, and start the job again */
  retry() {
    const g = this.g, p = g.player, M = g.missions, j = this.next();
    if (!j || !this.fails[j.id] || g.state !== 'playing' || p.dead || M.active) return false;
    const b = this.beacon(j.id);
    this.failed = null; this.hide(this.failEl);
    g.police.reset(g);
    let v = p.inVehicle;
    if (!v) {
      const own = p.personalCar;
      v = own && !own.destroyed && g.vehicles.includes(own) ? own : null;
      if (!v) { v = new Vehicle('sedan', b.x, b.y, 0); v.parkBrake = true; v.aiMode = 'parked'; g.vehicles.push(v); }
    }
    const alongX = Math.abs(b.y / 800 - Math.round(b.y / 800)) < 0.05;          // which way the road through the marker runs
    v.x = b.x + (alongX ? 0 : LANE_OFFSET); v.y = b.y + (alongX ? LANE_OFFSET : 0); v.angle = alongX ? 0 : Math.PI / 2;
    v.vx = 0; v.vy = 0; v.angVel = 0; v.hp = v.maxHp; v.tiresPopped = 0; v.disabled = 0;
    for (let i = g.vehicles.length - 1; i >= 0; i--) { const o = g.vehicles[i]; if (o !== v && o.driver !== 'player' && Math.hypot(o.x - v.x, o.y - v.y) < 110) g.vehicles.splice(i, 1); }
    if (!p.inVehicle) { p.x = v.x; p.y = v.y; p.enterVehicle(v, g); }
    p.hp = p.maxHp; p.armor = Math.max(p.armor, 50);
    g.cam.x = v.x; g.cam.y = v.y; g.cam.yaw = v.angle;
    M.beaconCool = 0; M.start(CONTRACTS[j.id - 1], g);
    return true;
  }
  /* after three failed tries a job may be skipped (no pay), so nobody gets stuck */
  skip() {
    const g = this.g, j = this.next();
    if (!j || (this.fails[j.id] || 0) < 3 || g.missions.active) return false;
    g.missions.done.add(j.id); delete this.fails[j.id]; this.failed = null; this.hide(this.failEl);
    g.missions.advanceTrack(); g.gps.wp = null; g.gps.tgtKey = null; this.wait = 2;
    g.toast('JOB SKIPPED');
    if (g.save) g.save.write();
    return true;
  }

  onKey(e) {
    const g = this.g;
    if (e.repeat || g.state !== 'playing' || g.frozen || (e.target && e.target.tagName === 'BUTTON')) return;
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      if (this.failed && this.failEl.classList.contains('show')) this.retry(); else this.advance();
    } else if (e.code === 'Backspace') {
      if (this.failEl.classList.contains('show')) this.action('later'); else if (this.call) this.hangUp(); else return;
      e.preventDefault();
    }
  }

  update(dt) {
    const g = this.g, M = g.missions;
    if (g.state !== 'playing') return;
    this.wait = Math.max(0, this.wait - dt);
    const j = this.next();
    if (j && !M.active && !this.call && !this.failed && this.wait <= 0 && !this.heard.has(j.id)) this.ring(j);
    const c = this.call;
    if (c) {
      if (c.ring > 0) { c.ring -= dt; if (c.ring <= 0) this.answer(); }
      else {
        const line = c.lines[c.i];
        if (c.chars < line.length) { c.chars = Math.min(line.length, c.chars + dt * 48); this.lineEl.textContent = line.slice(0, c.chars | 0); }
        else if ((c.hold += dt) > 1.8 + line.length * 0.035) this.advance();
      }
    }
    const key = M.active ? M.active.id + ':' + M.stage : '';
    if (key !== this.key && (!key || M.text)) { this.key = key; if (key) this.objective(M.text); else this.hide(this.subEl); }
    if (this.subT > 0 && (this.subT -= dt) <= 0) this.hide(this.subEl);
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.hide(this.bannerEl);
    const f = this.failed;
    if (f) {
      if (!f.shown && !g.player.dead) this.showFail();
      else if (f.t > 0 && (f.t -= dt) <= 0) this.hide(this.failEl);
    }
  }

  /* ---- job log ---- */
  openLog() { this.hide(this.failEl); if (this.failed) this.failed.t = 0; this.g.street.openPanel('story'); }
  logHTML() {
    const g = this.g, M = g.missions, j = this.next(), done = M.done.size;
    let h = '<div class="glass sl-glass st-log"><h1>JOB LOG</h1><div class="sub">' + done + ' of ' + JOBS.length + ' jobs done</div>';
    if (M.active) h += '<div class="st-now"><small>DOING NOW</small><b>' + jobName(M.active) + '</b><p>' + esc(kt(M.text)) + '</p></div>';
    else if (j) {
      const c = CAST[j.who], k = CONTRACTS[j.id - 1], tries = this.fails[j.id] || 0;
      h += '<div class="st-now"><small>DO THIS NEXT · CHAPTER ' + (j.ch + 1) + '</small><b>' + jobName(k) + '</b>' +
        '<p class="st-how">Go to the yellow marker in ' + this.place(j.id) + ' (pays $' + k.reward.toLocaleString() + '). The yellow line on the road and map leads there.</p>' +
        '<p class="st-call"><span style="color:' + c.color + '">' + c.name + '</span> ' + j.call.map(esc).join(' ') + '</p>' +
        '<div class="st-btns"><button type="button" data-act="story" data-arg="route">SHOW ME THE WAY</button>' +
        (tries ? '<button type="button" data-act="story" data-arg="retry">TRY AGAIN NOW</button>' : '') +
        (tries >= 3 ? '<button type="button" data-act="story" data-arg="skip">SKIP THIS JOB</button>' : '') + '</div></div>';
    } else h += '<div class="st-now"><small>STORY COMPLETE</small><b>THE CITY IS YOURS</b><p>Side gigs, races, stunts and collectibles are still out there.</p></div>';
    CHAPTERS.forEach((ch, i) => {
      const n = ch.jobs.filter((x) => M.done.has(x.id)).length, open = j ? j.ch >= i : true;
      h += '<div class="st-ch' + (j && j.ch === i ? ' on' : '') + '"><h3>CHAPTER ' + (i + 1) + ' · ' + (open ? ch.title : '?????') + ' <small>' + n + '/' + ch.jobs.length + '</small></h3>';
      if (j && j.ch === i) h += '<p>' + esc(ch.blurb) + '</p><ul>' + ch.jobs.map((x) => M.done.has(x.id) ? '<li class="d">✓ ' + jobName(CONTRACTS[x.id - 1]) + '</li>' : (x === j ? '<li class="n">▶ ' + jobName(CONTRACTS[x.id - 1]) + '</li>' : '<li>· locked</li>')).join('') + '</ul>';
      h += '</div>';
    });
    return h + '<button type="button" class="sl-close" data-act="close">BACK TO THE STREETS</button></div>';
  }
}
