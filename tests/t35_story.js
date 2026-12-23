// story mode: one marked job at a time, calls, objectives, retry/skip, saving, and all 24 jobs reachable in order
const { chromium } = require('playwright'); const path = require('path');
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 900, height: 600 } }); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(() => { window.requestAnimationFrame = () => 0; let sd = 5; Math.random = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }; });
  await p.goto('file://' + path.resolve(process.argv[2] || require('path').join(__dirname, '..', 'index.html'))); await p.waitForFunction(() => window.GAME, null, { timeout: 90000 });
  const ev = (f, a) => p.evaluate(f, a);
  await ev(() => { localStorage.clear(); const g = GAME; g.renderer.render = () => {}; g.weather.update = () => {}; g.startFromTitle();
    window.S = (secs) => { for (let i = 0; i < secs * 60; i++) { g.step(1 / 60); Input.endFrame(); } };
    window.calm = () => { g.police.lockWanted = 0; g.police.reset(g); g.player.hp = g.player.maxHp; };
    window.card = (id) => document.getElementById(id).classList.contains('show'); });

  const a = await ev(() => { const g = GAME; return { order: JOBS.map((j) => j.id), uniq: new Set(JOBS.map((j) => j.id)).size, n: CONTRACTS.length, chapters: CHAPTERS.length, lines: JOBS.every((j) => j.call.length >= 2 && j.done && CAST[j.who]) }; });
  ok('the story uses all 24 jobs exactly once', a.order.length === 24 && a.uniq === 24 && a.n === 24, a.order.join());
  ok('five chapters, every job has a caller and a closing line', a.chapters === 5 && a.lines);
  const s0 = await ev(() => { const g = GAME; S(1); const bc = g.story.beacon(17); return { marks: g.missions.markers.filter((m) => m.beacon).length, label: (g.missions.markers.find((m) => m.beacon) || {}).label, dist: Math.round(Math.hypot(bc.x - g.player.x, bc.y - g.player.y)), title: g.missions.title, text: g.missions.text, target: g.navTarget() && [g.navTarget().x, g.navTarget().y] }; });
  ok('exactly one job is marked on a new game', s0.marks === 1 && /NADIA/.test(s0.label), s0.label);
  ok('the first job is close to where you start', s0.dist < 500, s0.dist);
  ok('the objective box names the chapter and what to do next', /CHAPTER 1/.test(s0.title) && /yellow/.test(s0.text) && !!s0.target, s0);
  const s1 = await ev(() => { S(3); return { up: card('st-call'), name: document.querySelector('#st-call b').textContent }; });
  ok('the phone rings shortly after starting', s1.up && s1.name === 'NADIA REYES', s1);
  const s2 = await ev(() => { S(40); return { up: card('st-call') }; });
  ok('the call ends by itself', !s2.up);
  const s3 = await ev(() => { const g = GAME; g.story.heard.clear(); S(1); const first = card('st-call'); for (let i = 0; i < 12; i++) g.story.advance(); return { first, after: card('st-call') }; });
  ok('the call can be tapped through', s3.first && !s3.after, s3);

  const locked = await ev(() => { const g = GAME, bc = g.story.beacon(6); g.player.x = bc.x; g.player.y = bc.y; g.missions.beaconCool = 0; S(1); return { act: g.missions.active && g.missions.active.id }; });
  ok('a later job cannot be started early', !locked.act, locked);
  const st = await ev(() => { const g = GAME, bc = g.story.beacon(17); g.player.x = bc.x; g.player.y = bc.y; g.missions.beaconCool = 0; S(1.5);
    return { act: g.missions.active && g.missions.active.key, obj: document.querySelector('#st-obj span').textContent, up: card('st-obj'), marks: g.missions.markers.filter((m) => m.beacon).length, t: g.missions.t, stage: g.missions.stage }; });
  ok('walking into the marker starts the job and shows the objective', st.act === 'courier' && st.up && st.obj.length > 10 && st.marks === 0, st);
  const wait = await ev(() => { const g = GAME; S(20); return { t: g.missions.t, stage: g.missions.stage, act: !!g.missions.active }; });
  ok('the first job\'s clock waits until you are in a car', wait.act && wait.stage === 0 && wait.t === 80, wait);

  const f1 = await ev(() => { const g = GAME; const v = g.player.personalCar; g.player.enterVehicle(v, g); S(0.5); g.missions.t = 0.01; S(1); return { act: !!g.missions.active, up: card('st-fail'), skip: !document.querySelector('[data-st="skip"]').hidden }; });
  ok('failing shows a card with another try on it', !f1.act && f1.up && !f1.skip, f1);
  const r1 = await ev(() => { const g = GAME; g.player.exitVehicle(g); g.player.x += 3000; const got = g.story.retry(); S(0.5); const bc = g.story.beacon(17), v = g.player.inVehicle;
    return { got, act: g.missions.active && g.missions.active.key, inCar: !!v, near: v ? Math.round(Math.hypot(v.x - bc.x, v.y - bc.y)) : -1, hp: v && v.hp === v.maxHp, up: card('st-fail') }; });
  ok('TRY AGAIN puts you back at the marker in a sound car and restarts', r1.got && r1.act === 'courier' && r1.inCar && r1.near < 200 && r1.hp && !r1.up, r1);
  const f3 = await ev(() => { const g = GAME; for (let k = 0; k < 2; k++) { if (!g.missions.active) g.story.retry(); S(0.5); g.missions.t = 0.01; S(0.5); } return { fails: g.story.fails[17], skip: !document.querySelector('[data-st="skip"]').hidden }; });
  ok('after three fails the job can be skipped', f3.fails === 3 && f3.skip, f3);
  const sk = await ev(() => { const g = GAME, cash = g.player.cash; const got = g.story.skip(); S(0.5); return { got, done: g.missions.done.has(17), next: g.story.next().id, paid: g.player.cash - cash }; });
  ok('skipping moves the story on without paying', sk.got && sk.done && sk.next === 6 && sk.paid === 0, sk);

  const dead = await ev(() => { const g = GAME; calm(); if (g.player.inVehicle) g.player.exitVehicle(g); const bc = g.story.beacon(6); g.missions.beaconCool = 0; g.player.x = bc.x; g.player.y = bc.y; S(0.5); const act = !!g.missions.active;
    g.playerDied('WASTED'); const hidden = !card('st-call') && !card('st-fail'); g.respawn(); S(0.5); return { act, hidden, up: card('st-fail'), fails: g.story.fails[6] }; });
  ok('dying fails the job and offers it again after you wake up', dead.act && dead.hidden && dead.up && dead.fails === 1, dead);

  const log = await ev(() => { const g = GAME; calm(); g.story.openLog(); const el = document.getElementById('sl-panel'); const r = { open: g.panel, frozen: g.frozen, text: el.textContent.slice(0, 400), locked: (el.textContent.match(/locked/g) || []).length, retry: !!el.querySelector('[data-arg="retry"]') }; g.street.closePanel(); r.closed = !g.panel; return r; });
  ok('the job log opens, pauses and says what to do next', log.open === 'story' && log.frozen && /DO THIS NEXT/.test(log.text) && /DEAD DROP/.test(log.text) && log.retry && log.closed, log.text.slice(0, 120));
  const keys = await ev(() => { const g = GAME; Input.pressed.add('Tab'); g.handleKeys(); const a = g.panel; Input.endFrame(); Input.pressed.add('Tab'); g.handleKeys(); const b = g.panel; Input.endFrame(); return [a, b]; });
  ok('TAB opens and closes the job log', keys[0] === 'story' && !keys[1], keys);
  const map = await ev(() => { const g = GAME; g.toggleMap(true); const rows = [...document.querySelectorAll('#map-contracts .ct-row')]; const r = { rows: rows.length, locked: rows.filter((x) => /Locked/.test(x.textContent)).length, done: rows.filter((x) => x.classList.contains('done')).length }; g.toggleMap(false); return r; });
  ok('the map lists the story and hides what is still locked', map.rows === 24 && map.done === 1 && map.locked === 22, map);
  const sv = await ev(() => { const g = GAME; g.save.write(); const s = g.save.read(); g.startGame(); const fresh = g.story.next().id; g.save.apply(s); return { fresh, next: g.story.next().id, heard: g.story.heard.size, fails: g.story.fails[6], tracked: g.missions.tracked }; });
  ok('a new game starts over, and loading brings the story back', sv.fresh === 17 && sv.next === 6 && sv.heard >= 1 && sv.fails === 1 && sv.tracked === 6, sv);

  const all = await ev(() => { const g = GAME, out = []; g.startGame(); calm();
    for (let k = 0; k < 24; k++) { const j = g.story.next(); calm(); g.missions.beaconCool = 0; if (g.player.inVehicle) { g.player.inVehicle.vx = g.player.inVehicle.vy = 0; g.player.exitVehicle(g); }
      g.player.dead = false; g.state = 'playing'; const bc = g.story.beacon(j.id); g.player.x = bc.x; g.player.y = bc.y; S(0.3); const act = g.missions.active;
      out.push(act && act.id === j.id ? 1 : j.id); if (act) g.missions.complete(g); S(0.2); }
    return { out, left: g.story.next(), title: g.missions.title, marks: g.missions.markers.filter((m) => m.beacon).length }; });
  ok('every job starts from its marker, in story order, to the end', all.out.every((x) => x === 1), all.out.filter((x) => x !== 1));
  ok('after the last job the story is over and no marker is left', !all.left && all.title === 'STORY COMPLETE' && all.marks === 0, all.title);
  ok('no errors', !errs.length, errs.slice(0, 3));
  console.log('RESULT ' + pass + ' passed, ' + fail + ' failed');
  await b.close(); process.exit(fail ? 1 : 0);
})();
