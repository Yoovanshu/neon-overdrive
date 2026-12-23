// v13 realism update: skinned people + remodelled vehicles on the GPU, realistic city style, cheat codes.
// run: node t31_real.js [path/to/index.html]
const { chromium } = require('playwright');
const served = require('./served');
const URL = process.argv[2] || require('url').pathToFileURL(require('path').join(__dirname, '..', 'index.html')).href;
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS', name, extra !== undefined ? JSON.stringify(extra) : ''); } else { fail++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra) : ''); } };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 640, height: 400 } }); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  const errs = []; p.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  const ev = (f, a) => p.evaluate(f, a);
  await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  await p.goto(await served(p, URL)); await p.waitForFunction(() => window.GAME, null, { timeout: 90000 });
  await ev(() => { localStorage.clear(); localStorage.setItem('neon_touch_ui_v2', '0'); });
  await p.reload(); await p.waitForFunction(() => window.GAME, null, { timeout: 90000 });
  await ev(() => GAME.startFromTitle());
  let r;

  console.log('== meshes');
  r = await ev(() => {
    const bad = [], tri = {};
    const check = (name, G, maxTri) => {
      let nan = false, bone = 0; for (let i = 0; i < G.v.length; i++) if (!isFinite(G.v[i])) nan = true;
      for (let i = 0; i < G.count; i++) bone = Math.max(bone, G.v[i * AVSIZE + 8], G.v[i * AVSIZE + 9]);
      let idx = 0; for (const k of G.i) idx = Math.max(idx, k);
      tri[name] = G.i.length / 3;
      if (nan || bone >= ACTOR_BONES || idx >= G.count || G.i.length === 0 || G.i.length / 3 > maxTri) bad.push({ name, nan, bone, tris: G.i.length / 3 });
    };
    for (const k in VEHICLES) { check(k, buildVehicle(k, false), 20000); check(k + ' lo', buildVehicle(k, true), 7000); }
    let seed = 1;
    for (const role of ['', '', '', '', '', '', '', '', 'police', 'swat', 'army', 'player']) { const st = personStyle(role === 'police' ? POLICE_LOOK : makePedLook(), seed += 13, role); check('person ' + st.mesh, buildHuman(st, false), 10000); check('person lo ' + st.mesh, buildHuman(st, true), 2500); }
    for (const k of ['pistol', 'rifle', 'blade', 'umbrella']) check(k, buildItem(k, false), 3000);
    check('wheel', buildWheel(false, 'alloy'), 2500); check('wheel steel', buildWheel(false, 'steel'), 3000); check('wheel moto', buildWheel(false, 'moto'), 2500);
    return { bad, cars: Object.keys(VEHICLES).length, sedan: tri.sedan, sedanLo: tri['sedan lo'] };
  });
  ok('all 20 vehicles, people, items and wheels build cleanly within triangle budgets', r.bad.length === 0 && r.cars === 20, r);

  console.log('== poses');
  r = await ev(() => {
    const out = new Float32Array(ACTOR_BONES * 12), states = [{}, { speed: 0.4, phase: 1 }, { speed: 1, phase: 2.5 }, { dead: true }, { gun: true, aim: true }, { gun: true, rifle: true, aim: true }, { gun: true, melee: true, swing: 0.1 }, { umbrella: true }, { tumble: 3 }, { sink: true }, { bighead: true }, { ride: 'sport', seat: 0.55 }, { ride: 'chopper', seat: 0.45 }, { ride: 'scooter', seat: 0.54 }];
    let bad = 0; for (const s of states) { poseHuman(Object.assign({ x: 100, y: 2, z: 200, yaw: 1, h: 21, t: 3 }, s), out); for (let i = 0; i < 19 * 12; i++) if (!isFinite(out[i])) bad++; }
    // foot and head heights when standing
    poseHuman({ x: 0, y: 0, z: 0, yaw: 0, h: 20 }, out);
    const at = (bone, p) => [0, 1, 2].map((r) => out[bone * 12 + r * 4] * p[0] + out[bone * 12 + r * 4 + 1] * p[1] + out[bone * 12 + r * 4 + 2] * p[2] + out[bone * 12 + r * 4 + 3]);
    return { bad, foot: +at(13, [0, 0, -0.052])[1].toFixed(2), crown: +at(4, [0, 1, 0])[1].toFixed(2) };
  });
  ok('every pose gives finite joints', r.bad === 0, r.bad);
  ok('standing: feet on the ground, crown at full height', Math.abs(r.foot) < 0.3 && Math.abs(r.crown - 20) < 0.6, r);
  r = await ev(() => {
    const out = new Float32Array(ACTOR_BONES * 12), at = (bone, p) => [0, 1, 2].map((r) => out[bone * 12 + r * 4] * p[0] + out[bone * 12 + r * 4 + 1] * p[1] + out[bone * 12 + r * 4 + 2] * p[2] + out[bone * 12 + r * 4 + 3]);
    poseHuman({ x: 0, y: 0, z: 0, yaw: 0, h: 20, gun: true, aim: true }, out);
    const hand = at(10, HBIND[10]), sh = at(8, HBIND[8]), left = at(7, HBIND[7]);
    return { forward: +hand[0].toFixed(1), drop: +(sh[1] - hand[1]).toFixed(1), leftZ: +left[2].toFixed(1) };
  });
  ok('aiming: gun hand out in front at shoulder height, support hand brought inward', r.forward > 4.5 && Math.abs(r.drop) < 1.5 && Math.abs(r.leftZ) < 1.5, r);

  r = await ev(() => {
    const out = new Float32Array(ACTOR_BONES * 12), y = (bone, p) => out[bone * 12 + 4] * p[0] + out[bone * 12 + 5] * p[1] + out[bone * 12 + 6] * p[2] + out[bone * 12 + 7];
    let low = 1e9, high = -1e9;
    for (let a = 0.05; a < 6.28; a += 0.1) { poseHuman({ x: 0, y: 3, z: 0, yaw: 1, h: 20, tumble: a, gun: true }, out); const ys = rollPoints().map(([i, p]) => y(i, p) - 3); low = Math.min(low, ...ys); if (a > 2.6 && a < 3.7) high = Math.max(high, ...ys); }
    return { low: +low.toFixed(2), ballHeight: +high.toFixed(1) };
  });
  ok('dodge roll curls up and never goes through the road', r.low >= -0.05 && r.ballHeight < 15, r);

  console.log('== drawing');
  r = await ev(() => {
    const g = GAME, R = g.renderer, pl = g.player;
    const X = 4000, Y = 3200; pl.x = X; pl.y = Y; g.cam.x = X; g.cam.y = Y; g.cam.yaw = 0;
    g.vehicles = []; g.peds = []; g.footCops = []; g.animals = [];
    ['sedan', 'tank', 'bus', 'sportbike', 'enforcer'].forEach((k, i) => { const v = new Vehicle(k, X + 120 + i * 30, Y - 60 + i * 30, 1); v.driver = k === 'sportbike' ? 'ai' : null; g.vehicles.push(v); });
    for (let i = 0; i < 12; i++) g.peds.push(new Pedestrian(X + 80, Y - 66 + i * 12));
    g.footCops.push(new FootCop(X + 60, Y, false));
    R.render(g); g.vehicles.reverse(); g.peds.reverse(); R.render(g);     // slots get reused in a different order
    const wheeled = R.actors.pool.slice(0, R.actors.n).filter((e) => e.wheels && e.wheels.length).length;
    return { queued: R.actors.n, drawn: R.actors.stats.drawn, tris: Math.round(R.actors.stats.tris), err: R.gl.getError(), wheeled };
  });
  ok('vehicles, pedestrians, police, player and rider are queued and drawn', r.queued === 5 + 12 + 1 + 1 + 1 && r.drawn >= 12 && r.err === 0, r);
  ok('only the four wheeled vehicles carry wheels, even after slots are reused', r.wheeled === 4, r.wheeled);
  r = await ev(() => { const g = GAME, R = g.renderer, bike = g.vehicles.find((v) => v.specId === 'sportbike'); const n0 = R.actors.n; bike.driver = null; R.render(g); return { n0, n1: R.actors.n }; });
  ok('a parked bike has no rider', r.n1 === r.n0 - 1, r);
  r = await ev(() => {
    const g = GAME, R = g.renderer; const v = g.vehicles.find((c) => c.specId === 'sedan');
    const before = vehiclePaint(v)[0].join(); v.paint = '#ff007f'; const after = vehiclePaint(v)[0].join();
    const taxi = vehiclePaint(new Vehicle('metrocab', 0, 0, 0))[0], army = vehiclePaint(new Vehicle('tank', 0, 0, 0))[0];
    v.destroyed = true; const dead = vehiclePaint(v)[0]; v.destroyed = false;
    return { changed: before !== after, taxiYellow: taxi[0] > 0.9 && taxi[2] < 0.2, armyOlive: army[1] > army[0] && army[1] > army[2], charred: dead[0] < 0.1 };
  });
  ok('paint: respray, yellow taxi, olive army, charred wrecks', r.changed && r.taxiYellow && r.armyOlive && r.charred, r);
  r = await ev(() => { const g = GAME, v = g.vehicles.find((c) => c.specId === 'sedan'), R = g.renderer; v.forwardSpeed = 300; v.spin = 0; g.realDt = 1 / 60; R.render(g); const s1 = v.spin; R.render(g); const s2 = v.spin; v.forwardSpeed = 0; return { step: +(s2 - s1).toFixed(3) }; });
  ok('wheels spin with speed, capped so they never strobe', r.step > 0.05 && r.step < 0.35, r);
  r = await ev(() => { const g = GAME; const t0 = performance.now(); const R = g.renderer; for (let i = 0; i < 200; i++) { R.actors.begin(); for (const q of g.peds) R.actors.person({ x: q.x, y: 0, z: q.y, yaw: q.angle, speed: 0.4, phase: i * 0.2, h: 20 }, R.actors.styleOf(q, q.look || (q.look = makePedLook()), ''), 0); for (const v of g.vehicles) R.queueVehicle(g, v, xfFrom(v.angle, 0, 0, v.x, 0, v.y), 0); } return +((performance.now() - t0) / 200).toFixed(2); });
  ok('posing ~18 actors costs well under 3 ms of CPU per frame', r < 3, r);

  console.log('== city style');
  r = await ev(() => { const g = GAME, R = g.renderer; const def = Settings.look; const px = () => { g.tod.t = 13; g.tod.compute(); R.render(g); R.gl.bindFramebuffer(R.gl.FRAMEBUFFER, null); const a = new Uint8Array(4 * 200); R.gl.readPixels(20, 40, 200, 1, R.gl.RGBA, R.gl.UNSIGNED_BYTE, a); return a.join(); }; const a = px(); Settings.look = 'neon'; const n = px(); const err = R.gl.getError(); Settings.look = 'real'; return { def, differs: a !== n, err }; });
  ok('REALISTIC is the default; NEON NIGHTS still renders and looks different', r.def === 'real' && r.differs && r.err === 0, r);
  r = await ev(() => { const S = GAME.street; S.openPanel('settings'); const btn = document.querySelector('[data-act="set"][data-arg="look"]'); btn.click(); const v = Settings.look; document.querySelector('[data-act="set"][data-arg="look"]').click(); S.closePanel(); return { v, back: Settings.look }; });
  ok('City style can be switched in Settings', r.v === 'neon' && r.back === 'real', r);

  console.log('== cheat codes');
  await ev(() => { const g = GAME; g.renderer.render = () => {}; g.vehicles = []; g.peds = []; g.footCops = []; g.traffic.update = () => {}; g.police.update = () => {}; g.missions.beaconCool = 1e9; g.player.x = 4000; g.player.y = 3200; });
  await p.keyboard.press('Backquote'); await p.waitForTimeout(120);
  r = await ev(() => ({ open: !document.getElementById('cheat-panel').hidden, frozen: GAME.frozen, n: document.querySelectorAll('#cheat-list button').length, focus: document.activeElement.id }));
  ok('` opens the cheat box, pauses the game, focuses the input', r.open && r.frozen && r.n === 20 && r.focus === 'cheat-input', r);
  await p.keyboard.type('payday'); await p.keyboard.press('Enter');
  r = await ev(() => ({ cash: GAME.player.cash, msg: document.getElementById('cheat-msg').textContent, keys: Input.keys.size, cheated: GAME.street.cheated }));
  ok('typing a code and pressing Enter works, without driving the game', r.cash === 50500 && /CHEAT/.test(r.msg) && r.keys === 0 && r.cheated, r);
  await p.keyboard.type('nonsense'); await p.keyboard.press('Enter');
  ok('unknown code says so', await ev(() => /not a code/.test(document.getElementById('cheat-msg').textContent)));
  await p.keyboard.press('Escape'); await p.waitForTimeout(80);
  ok('ESC closes it', await ev(() => document.getElementById('cheat-panel').hidden && !GAME.frozen));
  r = await ev(() => { const g = GAME, C = g.cheats, pl = g.player; pl.hp = 10; pl.armor = 0; C.enter('patchup'); const healed = pl.hp === pl.maxHp && pl.armor === pl.maxArmor; C.enter('LOCK AND LOAD'); const armed = pl.owned.every(Boolean) && pl.ammo[2] > 0; C.enter('heatwave'); const hot = g.police.wantedLevel; C.enter('cleanslate'); return { healed, armed, hot, cool: g.police.wantedLevel }; });
  ok('patch-up, arsenal, heat up and clean slate', r.healed && r.armed && r.hot === 2 && r.cool === 0, r);
  r = await ev(() => { const g = GAME, C = g.cheats, pl = g.player; const step = (n) => { for (let i = 0; i < n; i++) { g.step(1 / 60); Input.endFrame(); } }; C.enter('ironskin'); const hp = pl.hp; pl.hurt(60, g); const unhurt = pl.hp === hp; g.playerBusted(); const free = g.state === 'playing'; C.enter('ironskin'); pl.armor = 0; pl.hurt(20, g); return { unhurt, free, hurtAfter: pl.hp < hp }; });
  ok('god mode toggles on and off (no damage, no arrest)', r.unhurt && r.free && r.hurtAfter, r);
  r = await ev(() => {
    const g = GAME, C = g.cheats, pl = g.player; const step = (n) => { for (let i = 0; i < n; i++) { g.step(1 / 60); Input.endFrame(); } };
    const out = {};
    for (const [code, id] of [['rollout', 'tank'], ['fastlane', 'supercar'], ['twowheels', 'sportbike'], ['allaboard', 'bus']]) { C.enter(code); out[id] = g.vehicles.some((v) => v.specId === id && Math.hypot(v.x - pl.x, v.y - pl.y) < 400); }
    const car = g.vehicles.find((v) => v.specId === 'supercar'); pl.x = car.x; pl.y = car.y; pl.enterVehicle(car, g);
    C.enter('afterburn'); car.nitro = 5; step(2); out.nitro = car.nitro === 100;
    C.enter('endless'); pl.ammo[2] = 1; step(2); out.ammo = pl.ammo[2] > 100;
    C.enter('slowmo'); step(3); g.slowTimer = 0.5; out.slow = g.cheats.on.slow === true;
    C.enter('slowmo');
    C.enter('featherfall'); car.vx = 300; Input.pressed.add('KeyH'); step(1); const air = car.airTimer; step(30); out.moon = air > 1 && car.airTimer > 0.8; C.enter('featherfall'); step(80);
    C.enter('bignoggin'); step(1); out.head = g.bigHead === true; C.enter('bignoggin'); out.headOff = !g.bigHead;
    return out;
  });
  ok('vehicle deliveries: tank, supercar, bike, bus', r.tank && r.supercar && r.sportbike && r.bus, r);
  ok('endless nitro + ammo, hop/float jumps, slow motion, big heads', r.nitro && r.ammo && r.slow && r.moon && r.head && r.headOff, r);
  r = await ev(() => { const g = GAME, C = g.cheats; C.enter('stormfront'); const storm = g.weather.idx; C.enter('bluesky'); const sky = [g.weather.idx, g.tod.mode]; C.enter('moonrise'); const night = g.tod.mode; g.gps.wp = { x: 8000, y: 8000 }; C.enter('warpdrive'); const pos = g.player.pos; return { storm, sky, night, warped: Math.hypot(pos.x - 8000, pos.y - 8000) < 500 }; });
  ok('weather, time of day and warp', r.storm === 2 && r.sky[0] === 0 && r.sky[1] === 'day' && r.night === 'night' && r.warped, r);
  r = await ev(() => { const g = GAME, S = g.street; const n = S.ach.size; S.c.combos = 5; S.checkAch(); const rec0 = JSON.stringify(S.rec); g.player.cash = 500000; S.checkAch(); return { blocked: S.ach.size === n, rec: JSON.stringify(S.rec) === rec0 }; });
  ok('after cheating, achievements stay locked', r.blocked && r.rec, r);
  r = await ev(() => { const g = GAME; g.toggleControls(true); document.getElementById('btn-cheats').click(); const open = g.panel === 'cheats' && !g.controlsOpen; document.querySelector('#cheat-list [data-code="PAYDAY"]').click(); const cash = g.player.cash; document.querySelector('#cheat-panel [data-close]').click(); return { open, cash, closed: g.panel === null && !g.frozen }; });
  ok('CHEATS from the pause menu; tapping a code works (touch friendly)', r.open && r.cash === 550000 && r.closed, r);
  await p.reload(); await p.waitForFunction(() => window.GAME, null, { timeout: 90000 }); await ev(() => GAME.startFromTitle());
  ok('cheat switches and the lock reset after a reload', await ev(() => !GAME.cheats.used && !GAME.street.cheated && Object.keys(GAME.cheats.on).length === 0));

  ok('no page errors', errs.length === 0, errs.slice(0, 5));
  console.log(`\nRESULT ${pass} passed, ${fail} failed`);
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
