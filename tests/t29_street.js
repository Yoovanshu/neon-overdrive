// v11 STREET LEGENDS: combos, near misses, speed traps, stunt jumps, drift zones, street races, garage/tuning,
// underglow, valet ride, save/load, achievements, dailies, photo mode, settings, takedowns, heat escapes, touch labels.
// run: node t29_street.js [path/to/index.html]
const { chromium } = require('playwright');
const served = require('./served');
const URL = process.argv[2] || require('url').pathToFileURL(require('path').join(__dirname, '..', 'index.html')).href;
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS', name, extra !== undefined ? JSON.stringify(extra) : ''); } else { fail++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra) : ''); } };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1180, height: 800 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  const errs = []; p.on('pageerror', e => errs.push('PAGEERROR ' + e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 3).join(' '))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 240)); });
  const ev = (f, a) => p.evaluate(f, a);
  const boot = async () => { await p.waitForFunction(() => window.GAME, null, { timeout: 60000 }); await p.waitForTimeout(300); };
  const quiet = () => ev(() => { const g = GAME; g.renderer.render = () => {}; g.player.hurt = function () {}; g.traffic.update = () => {}; g.police.update = () => {}; g.vehicles = g.vehicles.filter(v => v === g.player.inVehicle || v.isPersonal); g.peds = []; g.footCops = []; g.animals = []; g.bullets = []; g.missions.beaconCool = 99999; g.timeScale = 1; g.police.wantedLevel = 0; g.police.lockWanted = 0; });
  const sim = (n) => ev((n) => { for (let i = 0; i < n; i++) { GAME.step(1 / 60); Input.endFrame(); } }, n);
  // put the player in a fresh car at x,y heading angle with speed
  const drive = (o) => ev((o) => {
    const g = GAME, pl = g.player;
    if (pl.inVehicle) pl.exitVehicle(g);
    const v = new Vehicle(o.spec || 'valkyrie', o.x, o.y, o.a || 0); g.vehicles.push(v);
    pl.x = o.x; pl.y = o.y; pl.enterVehicle(v, g);
    v.vx = Math.cos(o.a || 0) * (o.sp || 0); v.vy = Math.sin(o.a || 0) * (o.sp || 0); v.nitro = 100;
    return v.id;
  }, o);

  await p.goto(await served(p, URL)); await boot();
  await ev(() => { localStorage.clear(); });
  await p.reload(); await boot();
  await ev(() => GAME.startFromTitle()); await quiet();

  console.log('== HUD + basics');
  let r = await ev(() => ({ rank: GAME.street.rank, badge: document.getElementById('hud-rank').innerText, ramps: GAME.world.ramps.length, named: GAME.world.ramps.every(r => r.id && r.name), hud: !!document.getElementById('sl-hud') }));
  ok('rank badge in the HUD', r.rank === 1 && /R1/.test(r.badge) && /STREET RAT/.test(r.badge), r);
  ok('8 named stunt ramps (4 ring + 4 new city)', r.ramps === 8 && r.named, r);

  console.log('== combo + multiplier + bank');
  await drive({ x: 3000, y: 3200, a: 0, sp: 0 });
  r = await ev(() => { const S = GAME.street; const c0 = GAME.player.cash; for (let i = 0; i < 7; i++) S.trick(100, 'T' + i); return { pts: S.combo.pts, chain: S.combo.chain, mult: S.mult, show: document.getElementById('sl-combo').classList.contains('show'), c0 }; });
  ok('7 tricks chain into x3', r.pts === 700 && r.chain === 7 && r.mult === 3 && r.show, r);
  await sim(60);
  ok('combo still open after 1 s', await ev(() => GAME.street.combo.pts === 700));
  await sim(200);
  r = await ev((c0) => ({ pts: GAME.street.combo.pts, cred: GAME.street.cred, xp: GAME.street.xp, cash: GAME.player.cash - c0, best: GAME.street.c.bestCombo, txt: document.querySelector('#sl-combo .p').textContent }), r.c0);
  ok('banks after 4 s: 700 × 3 = 2100 cred, XP and 8% cash', r.pts === 0 && r.cred === 2100 && r.xp >= 2100 && r.cash >= 168 && r.best === 2100, r);
  ok('bank message', /2,100 CRED/.test(r.txt), r.txt);
  r = await ev(() => { const S = GAME.street, c = S.cred; S.trick(500, 'X'); S.onCrash(300); return { pts: S.combo.pts, gain: S.cred - c, txt: document.querySelector('#sl-combo .p').textContent }; });
  ok('hard crash loses the combo', r.pts === 0 && r.gain === 0 && /COMBO LOST/.test(r.txt), r);
  r = await ev(() => { const S = GAME.street, v = GAME.player.inVehicle, upd = v.update; S.trick(200, 'D'); v.update = function () { this.isDrifting = true; }; for (let i = 0; i < 400; i++) { GAME.step(1 / 60); Input.endFrame(); } const held = S.combo.pts; v.update = upd; v.isDrifting = false; for (let i = 0; i < 300; i++) { GAME.step(1 / 60); Input.endFrame(); } return { held, after: S.combo.pts }; });
  ok('a long drift keeps the combo alive, then it banks', r.held === 200 && r.after === 0, r);
  r = await ev(() => { const S = GAME.street, c = S.cred; S.trick(300, 'Y'); GAME.player.exitVehicle(GAME); return { pts: S.combo.pts, gain: S.cred - c }; });
  ok('leaving the car banks the combo', r.pts === 0 && r.gain === 300, r);

  console.log('== near miss');
  await quiet();
  await drive({ x: 2950, y: 3237, a: 0, sp: 720 });
  r = await ev(() => {
    const g = GAME, o = new Vehicle('sedan', 3330, 3200, Math.PI); o.vx = -420; o.isCivil = true; g.vehicles.push(o);
    const n0 = g.street.c.nearMiss; let tag = null;
    const ft = g.floatText.bind(g); g.floatText = (x, y, t, c) => { if (/NEAR|CLOSE/.test(t)) tag = t; ft(x, y, t, c); };
    for (let i = 0; i < 70; i++) { g.step(1 / 60); Input.endFrame(); }
    g.floatText = ft;
    return { n: g.street.c.nearMiss - n0, tag, pts: g.street.combo.pts };
  });
  ok('oncoming car skimmed at speed = near miss', r.n === 1 && /ONCOMING/.test(r.tag || ''), r);
  await quiet();
  await drive({ x: 2950, y: 3215, a: 0, sp: 720 });
  r = await ev(() => {
    const g = GAME, o = new Vehicle('sedan', 3330, 3200, Math.PI); o.vx = -420; o.isCivil = true; g.vehicles.push(o);
    const n0 = g.street.c.nearMiss;
    for (let i = 0; i < 70; i++) { g.step(1 / 60); Input.endFrame(); }
    return { n: g.street.c.nearMiss - n0, hit: !!o._nmHit };
  });
  ok('actually hitting it is not a near miss', r.n === 0 && r.hit, r);

  console.log('== speed trap');
  await quiet();
  await ev(() => { GAME.player.cash = 1000; });
  await drive({ spec: 'supercar', x: 4000, y: 3220, a: 0, sp: 1050 });
  await ev(() => { Input.keys.add('ArrowUp'); Input.keys.add('ShiftLeft'); });
  r = await ev(() => { const g = GAME, c0 = g.player.cash; let at = null; for (let i = 0; i < 40; i++) { const v = g.player.inVehicle; if (at === null && Math.abs(v.x - 4400) < 40) at = Math.round(v.speed * 0.25); g.step(1 / 60); Input.endFrame(); } return { rec: g.street.rec.traps.t5, at, cash: g.player.cash - c0, banner: document.querySelector('#sl-banner').innerText }; });
  await ev(() => { Input.keys.clear(); });
  const med = (v, th) => v >= th[2] ? 3 : v >= th[1] ? 2 : v >= th[0] ? 1 : 0;
  const m5 = med(r.rec || 0, [165, 205, 240]);
  ok('speed trap records your speed', r.rec > 200 && Math.abs(r.rec - r.at) <= 3, r);
  ok('medal cash paid for every tier reached', r.cash >= [0, 300, 900, 1900][m5], { medal: m5, cash: r.cash });
  r.log = await ev(() => GAME.street.bannerLog.join(' || '));
  ok('speed trap banner (queued ahead of any rank-up)', /SPEED TRAP — DOWNTOWN MILE \| \d+ KM\/H/.test(r.log), r.log);
  r = await ev(() => { const S = GAME.street, prev = S.rec.traps.t5, c0 = GAME.player.cash; S.trapCd = {}; const v = GAME.player.inVehicle; v.x = 4300; v.y = 3220; v.vx = 500; v.vy = 0; for (let i = 0; i < 30; i++) { GAME.step(1 / 60); Input.endFrame(); } return { prev, now: S.rec.traps.t5, cash: GAME.player.cash - c0 }; });
  ok('slower pass keeps the best and pays no medal again', r.now === r.prev && r.cash < 300, r);

  console.log('== stunt jump');
  await quiet();
  await drive({ spec: 'supercar', x: 6400, y: 5600, a: 0, sp: 950 });
  await ev(() => { Input.keys.add('ArrowUp'); });
  r = await ev(() => { const g = GAME; let air = false; for (let i = 0; i < 140; i++) { g.step(1 / 60); Input.endFrame(); if (g.player.inVehicle.airTimer > 0) air = true; } return { air, rec: g.street.rec.jumps.j5, jumps: g.street.c.jumps, banner: document.querySelector('#sl-banner').innerText }; });
  await ev(() => { Input.keys.clear(); });
  ok('city ramp launches the car', r.air, r);
  ok('jump distance recorded in metres', r.rec > 60 && r.rec < 160 && r.jumps === 1, r);
  r.log = await ev(() => GAME.street.bannerLog.join(' || '));
  ok('jump banner names the ramp', /STUNT JUMP — HARBOR LEAP \| \d+ m/.test(r.log), r.log);

  console.log('== drift zone');
  await quiet();
  await drive({ x: 4850, y: 3200, a: 0, sp: 0 });
  await sim(2);
  r = await ev(() => { const S = GAME.street; return { on: !!S.zone, name: S.zone && S.zone.z.name, act: document.getElementById('sl-act').hidden }; });
  ok('entering a drift zone starts a run', r.on && r.name === 'DOWNTOWN DRIFT RING', r);
  r = await ev(() => { const g = GAME, v = g.player.inVehicle; for (let i = 0; i < 40; i++) { v.driftScore += 50; g.step(1 / 60); Input.endFrame(); } g.street.ui(0.016); return { score: Math.round(g.street.zone.score), act: document.getElementById('sl-act').innerText }; });
  ok('zone counts drift points', r.score === 2000 && /DRIFT ZONE/.test(r.act), r);
  r = await ev(() => { const g = GAME, v = g.player.inVehicle; v.x = 4500; v.y = 3200; v.vx = v.vy = 0; for (let i = 0; i < 90; i++) { g.step(1 / 60); Input.endFrame(); } return { on: !!g.street.zone, rec: g.street.rec.zones.z1, banner: document.querySelector('#sl-banner').innerText }; });
  r.log = await ev(() => GAME.street.bannerLog.join(' || '));
  ok('leaving the zone ends the run with a record + medal', !r.on && r.rec >= 1900 && /DRIFT ZONE — DOWNTOWN DRIFT RING \| 2,000 pts  ·  SILVER/.test(r.log), r);

  console.log('== street race');
  await quiet();
  await ev(() => { GAME.player.cash = 5000; GAME.missions.beaconCool = 99999; });
  await drive({ x: 2330, y: 2400, a: 0, sp: 0 });
  await sim(2);
  r = await ev(() => ({ shop: GAME.shop && GAME.shop.type, text: GAME.shop && GAME.shop.text }));
  ok('race start pad offers the race', r.shop === 'race' && /DOWNTOWN CIRCUIT/.test(r.text), r);
  await ev(() => { Input.pressed.add('KeyE'); GAME.step(1 / 60); Input.endFrame(); });
  r = await ev(() => { const X = GAME.street.race; return X && { state: X.state, rivals: X.rivals.length, cps: X.list.length, hold: X.rivals.every(v => v.ai.hold), inCar: !!GAME.player.inVehicle }; });
  ok('E starts the race: countdown, 3 rivals on the grid, still in the car', r && r.state === 'count' && r.rivals === 3 && r.cps === 12 && r.hold && r.inCar, r);
  await sim(200);
  r = await ev(() => { const X = GAME.street.race, v = GAME.player.inVehicle; return { state: X.state, hold: X.rivals.some(v => v.ai.hold), nav: GAME.navTarget(), pos: [Math.round(v.x), Math.round(v.y)] }; });
  ok('GO after the countdown; rivals released', r.state === 'run' && !r.hold, r);
  ok('GPS points at the next checkpoint', r.nav && r.nav.x === 4000 && r.nav.y === 2400, r.nav);
  const rv0 = await ev(() => GAME.street.race.rivals.map(v => [v.x, v.y]));
  await sim(240);
  r = await ev((rv0) => GAME.street.race.rivals.map((v, i) => Math.round(Math.hypot(v.x - rv0[i][0], v.y - rv0[i][1]))), rv0);
  ok('rival AI races toward the checkpoints', r.filter(d => d > 600).length >= 2, r);
  r = await ev(() => { const g = GAME, S = g.street; S.ui(0.016); return { act: document.getElementById('sl-act').innerText, pos: S.racePos(), markers: g.missions.markers.filter(m => /CP|FINISH/.test(m.label || '')).length }; });
  ok('race HUD shows position, lap and checkpoint', /POS/.test(r.act) && /LAP 1\/2/.test(r.act) && /CP 1\/12/.test(r.act), r);
  ok('next two checkpoints are marked', r.markers === 2, r);
  r = await ev(() => {
    const g = GAME, S = g.street, X = S.race, c0 = g.player.cash;
    for (const v of X.rivals) if (v.ai) v.ai.hold = true;     // freeze rivals so the result is deterministic
    for (let i = X.cp; i < X.list.length; i++) { const v = g.player.inVehicle, c = X.list[i]; v.x = c.x; v.y = c.y; v.vx = v.vy = 0; g.step(1 / 60); Input.endFrame(); if (!S.race) break; }
    const R = S.rec.races.r1;
    return { done: !S.race, won: R && R.won, wins: R && R.wins, best: R && R.best, cash: g.player.cash - c0, banner: document.querySelector('#sl-banner').innerText, civil: g.vehicles.filter(v => v.racerName).every(v => v.aiMode === 'civil' || v.destroyed) };
  });
  ok('crossing the last checkpoint finishes 1st', r.done && r.won && r.wins === 1 && r.best > 0, r);
  ok('first win pays 1.5×', r.cash >= 3000, r);
  r.log = await ev(() => GAME.street.bannerLog.join(' || '));
  ok('result banner', /1ST PLACE — DOWNTOWN CIRCUIT \| TIME/.test(r.log), r.log);
  ok('rivals rejoin traffic afterwards', r.civil, r);
  // abandon: get out for 8 s
  await quiet();
  await drive({ x: 2330, y: 2400, a: 0, sp: 0 });
  r = await ev(() => { const g = GAME, S = g.street; S.startRace(RACES[0]); for (let i = 0; i < 200; i++) { g.step(1 / 60); Input.endFrame(); } g.player.exitVehicle(g); for (let i = 0; i < 560; i++) { g.step(1 / 60); Input.endFrame(); } return { race: !!S.race, banner: S.bannerLog.join(' || ') }; });
  ok('leaving your car for 8 s abandons the race', !r.race && /RACE ABANDONED/.test(r.banner), r);
  r = await ev(() => { const g = GAME, S = g.street; g.police.wantedLevel = 2; const pl = g.player; const v = new Vehicle('valkyrie', 2330, 2400, 0); g.vehicles.push(v); pl.x = v.x; pl.y = v.y; pl.enterVehicle(v, g); S.startRace(RACES[0]); const res = !!S.race; g.police.wantedLevel = 0; return res; });
  ok('no racing with the cops on you', r === false);

  console.log('== garage');
  await quiet();
  await ev(() => { GAME.player.cash = 200000; });
  await drive({ x: 2000, y: 2000, a: 0, sp: 0 });
  await sim(2);
  r = await ev(() => ({ shop: GAME.shop && GAME.shop.type, use: GAME.shop && GAME.shop.use }));
  ok('chop-shop is now a garage', r.shop === 'garage' && r.use === 'GARAGE', r);
  await ev(() => { Input.pressed.add('KeyE'); GAME.step(1 / 60); Input.endFrame(); });
  r = await ev(() => ({ panel: GAME.panel, frozen: GAME.frozen, html: document.getElementById('sl-panel').innerText.slice(0, 400), inCar: !!GAME.player.inVehicle }));
  ok('E opens the garage (game paused, still in the car)', r.panel === 'garage' && r.frozen && /NEON GARAGE/.test(r.html) && r.inCar, r.html.slice(0, 120));
  r = await ev(() => { const v = GAME.player.inVehicle, before = v.spec.maxSpeed; document.querySelector('[data-act="buy"][data-arg="engine"]').click(); return { lv: GAME.street.tune.engine, before, after: v.spec.maxSpeed, base: VEHICLES.valkyrie.maxSpeed, tuned: v.spec.tuned }; });
  ok('buying ENGINE 1 tunes the car you are in', r.lv === 1 && r.tuned && Math.abs(r.after - r.base * 1.04) < 0.01, r);
  r = await ev(() => { const S = GAME.street; const btn = [...document.querySelectorAll('.tune-row')].find(x => /ENGINE/.test(x.innerText)).querySelector('button'); return { rank: S.rank, text: btn.textContent, dis: btn.disabled }; });
  ok('next level is rank-gated', r.rank >= 4 ? !r.dis : (r.dis && /RANK 4/.test(r.text)), r);
  r = await ev(() => { const v = GAME.player.inVehicle; v.hp = v.maxHp * 0.4; const c0 = GAME.player.cash; document.querySelector('[data-act="repair"]').click(); return { hp: v.hp === v.maxHp, cash: c0 - GAME.player.cash }; });
  ok('repair & respray from the garage', r.hp && r.cash === 250, r);
  r = await ev(() => { const c0 = GAME.player.cash; document.querySelector('[data-act="glowkit"]').click(); const kit = GAME.street.glowKit; document.querySelector('[data-act="glow"][data-arg="2"]').click(); return { kit, glow: GAME.street.glow, cash: c0 - GAME.player.cash, sw: document.querySelectorAll('.swatches .sw').length }; });
  ok('underglow kit + colour pick', r.kit && r.glow === 2 && r.cash === 1500 && r.sw === 9, r);
  await p.keyboard.press('Escape'); await sim(1);
  ok('Escape closes the garage', await ev(() => GAME.panel === null && !GAME.frozen && document.getElementById('sl-panel').hidden));
  r = await ev(() => { const g = GAME, v = g.player.inVehicle; g.player.exitVehicle(g); return { restored: v.spec === VEHICLES.valkyrie, hp: v.maxHp === VEHICLES.valkyrie.maxHp }; });
  ok('tuning comes off when you get out (traffic stays stock)', r.restored && r.hp, r);
  await drive({ spec: 'supercar', x: 2000, y: 2000, a: 0, sp: 0 });
  await sim(2);
  r = await ev(() => { const g = GAME; g.street.openPanel('garage'); const btn = document.querySelector('[data-act="ride"]'); if (btn) btn.click(); return { ride: g.street.ride, pc: g.player.personalCar === g.player.inVehicle, isP: g.player.inVehicle.isPersonal }; });
  ok('make this my valet ride', r.ride === 'supercar' && r.pc && r.isP, r);
  await ev(() => GAME.street.closePanel());

  console.log('== takedown + heat escape + rank up');
  r = await ev(() => { const g = GAME, S = g.street, pv = g.player.inVehicle; const cop = new Vehicle('enforcer', pv.x + 60, pv.y, 0); cop.isPolice = true; cop.driver = 'ai'; cop.aiMode = 'police'; g.vehicles.push(cop); S.onCollision(pv, cop, 300); cop.hurt(99999, g, 'player'); return { td: S.c.takedowns, slow: g.slowTimer > 0 }; });
  ok('ramming a cop car into a wreck = TAKEDOWN with slow-mo', r.td === 1 && r.slow, r);
  r = await ev(() => { const g = GAME, S = g.street; S.sprayed = -99; const x0 = S.xp, c0 = S.combo.pts; g.police.wantedLevel = 4; for (let i = 0; i < 3; i++) { g.step(1 / 60); Input.endFrame(); } g.police.wantedLevel = 0; for (let i = 0; i < 3; i++) { g.step(1 / 60); Input.endFrame(); } return { best: S.c.bestEscape, gain: (S.xp - x0) + (S.combo.pts - c0), inCar: !!g.player.inVehicle }; });
  ok('losing a 4-star chase scores HEAT ESCAPED (1,600)', r.best === 4 && r.gain >= 1600, r);
  r = await ev(() => { const S = GAME.street, r0 = S.rank, c0 = GAME.player.cash; S.addXP(60000); return { r0, r1: S.rank, cash: GAME.player.cash - c0, banner: document.querySelector('#sl-banner').innerText }; });
  r.log = await ev(() => GAME.street.bannerLog.slice(-1)[0]);
  ok('XP raises rank with cash rewards + ONE banner', r.r1 > r.r0 + 1 && r.cash > 0 && /^RANK \d+ —/.test(r.log), r);

  console.log('== save / load');
  await ev(() => { GAME.street.checkAch(); GAME.save.write(); });
  const snap = await ev(() => { const S = GAME.street; return { xp: S.xp, rank: S.rank, engine: S.tune.engine, glow: S.glow, kit: S.glowKit, ride: S.ride, t5: S.rec.traps.t5, z1: S.rec.zones.z1, r1: S.rec.races.r1 && S.rec.races.r1.won, seen: S.seen.size, ach: S.ach.size }; });
  await p.reload(); await boot();
  r = await ev(() => document.getElementById('btn-deploy').textContent);
  await ev(() => GAME.startFromTitle()); await sim(2);
  r = await ev(() => { const S = GAME.street, pc = GAME.player.personalCar; return { xp: S.xp, rank: S.rank, engine: S.tune.engine, glow: S.glow, kit: S.glowKit, ride: S.ride, t5: S.rec.traps.t5, z1: S.rec.zones.z1, r1: S.rec.races.r1 && S.rec.races.r1.won, seen: S.seen.size, ach: S.ach.size, pcSpec: pc && pc.specId }; });
  ok('career survives a reload', r.xp === snap.xp && r.rank === snap.rank && r.engine === 1 && r.kit && r.glow === 2 && r.ride === 'supercar' && r.t5 === snap.t5 && r.z1 === snap.z1 && r.r1 && r.seen === snap.seen, { r, snap });
  ok('your valet ride waits outside the safehouse', r.pcSpec === 'supercar', r);
  ok('achievements persist', r.ach === snap.ach && r.ach >= 8, r.ach);
  r = await ev(() => [...GAME.street.ach]);
  ok('expected achievements unlocked', ['combo1', 'trap1', 'race1', 'tune1', 'glow', 'ride', 'td1', 'rank10'].every(a => r.includes(a)), r);

  console.log('== daily challenges');
  await quiet();
  r = await ev(() => {
    const g = GAME, S = g.street; S.todayKey = () => '2030-1-1'; localStorage.removeItem('neon_daily_v1'); S.loadDaily();
    const picks = S.daily.picks.map(p => p.id + ':' + p.lvl), c0 = g.player.cash, x0 = S.xp;
    S.todayKey = () => '2030-1-1'; S.loadDaily(); const again = S.daily.picks.map(p => p.id + ':' + p.lvl).join(',');
    for (const pk of S.daily.picks) { const d = DAILY_POOL.find(q => q.id === pk.id); S.ev(d.ev, d.n[pk.lvl] + 1); }
    return { picks, same: again === picks.join(','), done: S.daily.picks.every(p => p.done), all: S.daily.all, cash: g.player.cash - c0, saved: JSON.parse(localStorage.getItem('neon_daily_v1')).picks.every(p => p.done) };
  });
  ok('3 challenges, same picks for the same day', r.picks.length === 3 && r.same, r);
  ok('finishing all three pays out + bonus', r.done && r.all && r.cash >= 1500 * 3 + 2500, r);
  ok('progress saved', r.saved);
  r = await ev(() => { const S = GAME.street; S.todayKey = () => '2030-1-2'; S.ev('km', 0.1); return { date: S.daily.date, fresh: S.daily.picks.every(p => !p.done || p.id === 'km') }; });
  ok('next day rolls new challenges', r.date === '2030-1-2' && r.fresh, r);
  r = await ev(() => { const S = GAME.street; S.openPanel('career'); S.tab = 'daily'; S.renderPanel(); const t = document.getElementById('sl-panel').innerText; S.tab = 'ach'; S.renderPanel(); const a = document.querySelectorAll('.sl-ach-grid div').length, got = document.querySelectorAll('.sl-ach-grid div.got').length; S.tab = 'records'; S.renderPanel(); const rec = document.getElementById('sl-panel').innerText; S.tab = 'cars'; S.renderPanel(); const cars = document.querySelectorAll('.sl-cars div').length; S.closePanel(); return { daily: /New challenges in/.test(t), a, got, rec: /DOWNTOWN CIRCUIT/.test(rec) && /HARBOR LEAP/.test(rec) && /DOWNTOWN DRIFT RING/.test(rec), cars }; });
  ok('career panel tabs: daily, achievements, records, garage log', r.daily && r.a === 39 && r.got >= 8 && r.rec && r.cars === 20, r);

  console.log('== photo mode');
  await drive({ x: 3000, y: 3200, a: 0, sp: 0 });
  await p.keyboard.press('KeyC'); await sim(1);
  r = await ev(() => ({ panel: GAME.panel, bar: !document.getElementById('photo-bar').hidden, hudOff: document.getElementById('hud-top-left').classList.contains('off'), frozen: GAME.frozen }));
  ok('C enters photo mode (HUD hidden, world frozen)', r.panel === 'photo' && r.bar && r.hudOff && r.frozen, r);
  r = await ev(() => { const S = GAME.street; document.querySelector('#photo-bar [data-p="filter"]').click(); S.photo.yaw = 1; S.photo.update(0.016); return { filter: GAME.canvas.style.filter, yaw: GAME.cam.yaw, label: document.querySelector('#photo-bar [data-p="filter"]').textContent }; });
  ok('filters + orbit camera', /grayscale/.test(r.filter) && r.yaw === 1 && /NOIR/.test(r.label), r);
  r = await ev(() => { delete GAME.renderer.render; const S = GAME.street; S.photo.snap(); const u = S.photo.lastShot || ''; return { png: u.slice(0, 22), len: u.length, prev: !document.getElementById('photo-prev').hidden, photos: S.c.photos, ach: S.ach.has('photo') }; });
  ok('SNAP captures a PNG and shows the preview', r.png === 'data:image/png;base64,' && r.len > 5000 && r.prev && r.photos === 1 && r.ach, r);
  r = await ev(() => { let got = null; const cl = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { got = { name: this.download, data: this.href.slice(0, 22) }; }; document.querySelector('#photo-prev [data-q="save"]').click(); HTMLAnchorElement.prototype.click = cl; return got; });
  ok('SAVE IMAGE downloads the PNG from the standalone file', r && /^neon-overdrive-.*\.png$/.test(r.name) && r.data === 'data:image/png;base64,', r);
  await ev(() => document.querySelector('#photo-prev [data-q="back"]').click());
  await p.keyboard.press('KeyC'); await sim(1);
  r = await ev(() => ({ panel: GAME.panel, filter: GAME.canvas.style.filter, hud: !document.getElementById('hud-top-left').classList.contains('off'), bar: document.getElementById('photo-bar').hidden }));
  ok('C again exits and restores everything', r.panel === null && r.filter === '' && r.hud && r.bar, r);
  await quiet();

  console.log('== settings');
  r = await ev(() => { const g = GAME, S = g.street; S.openPanel('settings'); document.querySelector('[data-act="set"][data-arg="units"]').click(); const v = g.player.inVehicle; v.vx = 800; g.hud.updateText(g); const txt = document.getElementById('hud-speed').textContent; S.closePanel(); return { units: Settings.units, txt, saved: JSON.parse(localStorage.getItem('neon_settings_v1')).units }; });
  ok('units switch to MPH (HUD + saved)', r.units === 'mph' && /MPH/.test(r.txt) && r.saved === 'mph', r);
  r = await ev(() => { const g = GAME, v = g.player.inVehicle; v.vx = v.vy = 0; Settings.cam = 1; for (let i = 0; i < 200; i++) { g.step(1 / 60); Input.endFrame(); } const d1 = g.cam.dist; Settings.cam = 1.25; for (let i = 0; i < 200; i++) { g.step(1 / 60); Input.endFrame(); } const d2 = g.cam.dist; Settings.cam = 1; Settings.units = 'kmh'; Settings.save(); return { d1: Math.round(d1), d2: Math.round(d2) }; });
  ok('camera distance setting', r.d2 > r.d1 * 1.2, r);
  r = await ev(() => { const g = GAME; Settings.shake = 0; g.cam.trauma = 1; g.updateCamera(1 / 60); const s = Math.abs(g.cam.shakeX) + Math.abs(g.cam.shakeY); Settings.shake = 1; return s; });
  ok('camera shake OFF', r === 0, r);

  console.log('== map, overlay, touch labels');
  r = await ev(() => { const g = GAME; g.hud.drawMinimap(g); g.mapOpen = true; g.hud.drawFullMap(g); g.mapOpen = false; const v = g.player.inVehicle; v.vx = 1100; v.nitroActive = true; v.throttle = 1; g.renderer.drawOverlay(g); return true; });
  ok('map icons + speed-line overlay draw without errors', r);
  r = await ev(() => { const g = GAME, t = g.touch; t.setEnabled(true, false); const pv = g.player.inVehicle; pv.x = 2000; pv.y = 2000; pv.vx = pv.vy = 0; g.step(1 / 60); Input.endFrame(); g.state = 'playing'; t.hudT = 0; t.update(g, 0.016); const a = document.querySelector('#tc-use b').textContent; pv.x = 2330; pv.y = 2400; g.step(1 / 60); Input.endFrame(); t.hudT = 0; t.update(g, 0.016); const b = document.querySelector('#tc-use b').textContent; pv.x = 3000; pv.y = 3200; g.step(1 / 60); Input.endFrame(); t.hudT = 0; t.update(g, 0.016); const c = document.querySelector('#tc-use b').textContent; t.setEnabled(false, false); return { a, b, c }; });
  ok('touch USE button reads GARAGE / RACE / EXIT', r.a === 'GARAGE' && r.b === 'RACE' && r.c === 'EXIT', r);
  r = await ev(() => { const g = GAME; g.toggleControls(true); document.getElementById('btn-career').click(); const a = g.panel === 'career' && g.controlsOpen === false; g.street.closePanel(); const back = g.controlsOpen; g.toggleControls(false); return { a, back }; });
  ok('CAREER from the pause menu returns to the menu', r.a && r.back, r);
  r = await ev(() => { const g = GAME; g.playerDied('WASTED'); return { race: !!g.street.race, pts: g.street.combo.pts }; });
  ok('death clears race + combo cleanly', !r.race && r.pts === 0, r);

  ok('no page errors', errs.length === 0, errs.slice(0, 6));
  console.log(`\nRESULT ${pass} passed, ${fail} failed`);
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
