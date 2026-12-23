// Save / quality / gamepad / shards / stats / tips / tachometer test. node t27_systems.js
const { chromium } = require('playwright');
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; console.log(c ? '  PASS' : '  FAIL', n, x !== undefined ? JSON.stringify(x) : ''); };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 680 } });
  const p = await ctx.newPage(); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  const errs = []; p.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  const load = async () => { await p.goto(require('url').pathToFileURL(require('path').join(__dirname, '..', 'index.html')).href); await p.waitForFunction(() => window.GAME, null, { timeout: 60000 }); await p.waitForTimeout(300); };
  const ev = (f, a) => p.evaluate(f, a);
  const sim = (n) => ev((n) => { const g = GAME; g.timeScale = 0; for (let i = 0; i < n; i++) { g.step(1 / 60); Input.endFrame(); } }, n);
  await load();

  console.log('== fresh start + shards');
  ok('no save yet: title says DEPLOY, no NEW GAME button', await ev(() => /DEPLOY/.test(document.getElementById('btn-deploy').textContent) && document.getElementById('btn-newgame').hidden));
  const sh = await ev(() => { const s = GAME.shards.list, w = GAME.world; let bad = 0; for (const o of s) { if (w.isInWater(o.x, o.y)) bad++; for (const b of w.spatial.queryRect(o.x - 15, o.y - 15, 30, 30)) if (b.type === 'building' && circleVsAABB(o.x, o.y, 12, b)) bad++; } const ds = new Set(s.map(o => w.getDistrictName(o.x, o.y))); return { n: s.length, bad, districts: ds.size, first: [Math.round(s[0].x), Math.round(s[0].y)] }; });
  ok('30 shards placed in the open, across many districts', sh.n === 30 && sh.bad === 0 && sh.districts >= 9, sh);
  await p.click('#btn-deploy'); await p.waitForTimeout(500);
  ok('fresh game: $500, pistol only', await ev(() => GAME.player.cash === 500 && GAME.player.owned.join() === 'true,true,false,false,false'));
  await ev(() => { const g = GAME; g.player.hurt = function () {}; g.missions.beaconCool = 99999; g.traffic.update = () => {}; g.police.update = () => {}; g.renderer.render = () => {}; });
  const c0 = await ev(() => GAME.player.cash);
  await ev(() => { const s = GAME.shards.list[3], pl = GAME.player; pl.x = s.x; pl.y = s.y; });
  await sim(3);
  ok('walking onto a shard collects it: +$250, 1/30', await ev(() => GAME.shards.count) === 1 && (await ev(() => GAME.player.cash)) === c0 + 250);
  await sim(3);
  ok('collected shard does not pay twice', await ev(() => GAME.shards.count) === 1 && (await ev(() => GAME.player.cash)) === c0 + 250);
  ok('pickup triggered an immediate save', await ev(() => JSON.parse(localStorage.getItem('neon_save_v1')).shards.length === 1));

  console.log('== stats, tips, tachometer');
  await ev(() => { const g = GAME, pl = g.player; const c = new Vehicle('supercar', 3000, 6437, 0); c.collideStatic = function () {}; g.vehicles.push(c); pl.x = c.x; pl.y = c.y; pl.enterVehicle(c, g); window.__c = c; Input.keys = new Set(['ArrowUp']); });
  await sim(330);      // realistic acceleration: a few seconds to get past 100 km/h
  await ev(() => { Input.keys = new Set(); GAME.hud.last = {}; GAME.hud.updateText(GAME); });
  const st = await ev(() => ({ ...GAME.stats.data, rpmOff: document.getElementById('hud-rpm').classList.contains('off'), lit: document.querySelectorAll('#hud-rpm i.on').length }));
  ok('stats track driving distance, top speed and time', st.distCar > 1000 && st.topKmh > 100 && st.time > 2, { distCar: Math.round(st.distCar), top: st.topKmh, time: +st.time.toFixed(1) });
  ok('tachometer visible and lit in a car', !st.rpmOff && st.lit >= 4, { lit: st.lit });
  ok('first tip shown (driving controls)', await ev(() => !!GAME.tips.seen.drive), await ev(() => GAME.tips.seen));
  await ev(() => { const g = GAME; g.player.exitVehicle(g); g.hud.last = {}; g.hud.updateText(g); });
  ok('tachometer hidden on foot', await ev(() => document.getElementById('hud-rpm').classList.contains('off')));
  await ev(() => GAME.showStats(true));
  ok('stats panel lists the record', await ev(() => !document.getElementById('stats-panel').hidden && document.querySelectorAll('#stats-grid > div').length >= 14 && /Data shards/.test(document.getElementById('stats-grid').textContent)));
  await p.keyboard.press('Escape');
  ok('Esc closes the stats panel', await ev(() => document.getElementById('stats-panel').hidden));

  console.log('== contract result card + autosave');
  await ev(() => { const g = GAME; g.missions.start(CONTRACTS[5], g); g.time += 83; g.missions.complete(g); });
  ok('result card shows title, time and reward', await ev(() => { const e = document.getElementById('result-card'); return e.classList.contains('show') && /DEAD DROP DASH/.test(e.textContent) && /TIME 1:23/.test(e.textContent) && /\+\$1,800/.test(e.textContent); }), await ev(() => document.getElementById('result-card').textContent));
  ok('contract completion saved', await ev(() => JSON.parse(localStorage.getItem('neon_save_v1')).done.includes(6)));
  await ev(() => { const p = GAME.player; p.owned[2] = true; p.ammo[2] = 77; p.cur = 2; p.cash = 12345; GAME.toggleControls(true); GAME.toggleControls(false); });
  const saved = await ev(() => JSON.parse(localStorage.getItem('neon_save_v1')));
  ok('opening the menu saves everything', saved.cash === 12345 && saved.ammo[2] === 77 && saved.ammo[0] === null && saved.cur === 2, { cash: saved.cash, ammo: saved.ammo });

  console.log('== continue after reload');
  await load();
  ok('title offers CONTINUE with progress + a NEW GAME button', await ev(() => /CONTINUE — 1\/24 CONTRACTS · \$12,345/.test(document.getElementById('btn-deploy').textContent) && !document.getElementById('btn-newgame').hidden), await ev(() => document.getElementById('btn-deploy').textContent));
  await p.click('#btn-deploy'); await p.waitForTimeout(400);
  const r = await ev(() => { const g = GAME, p = g.player; let nd = Infinity; for (const s of g.world.safehouses) nd = Math.min(nd, Math.hypot(s.x - p.x, s.y - p.y)); return { cash: p.cash, owned: p.owned, ammo2: p.ammo[2], ammo0: p.ammo[0], cur: p.cur, done: [...g.missions.done], shards: g.shards.count, distCar: g.stats.data.distCar, tips: Object.keys(g.tips.seen).length, nearSafe: Math.round(nd), car: !!p.personalCar && Math.hypot(p.personalCar.x - p.x, p.personalCar.y - p.y) < 300 }; });
  ok('progress restored: cash, weapons, ammo, contracts, shards, stats, tips', r.cash === 12345 && r.owned[2] && r.ammo2 === 77 && r.cur === 2 && (r.ammo0 === Infinity || r.ammo0 === null) && r.done.includes(6) && r.shards === 1 && r.distCar > 1000 && r.tips >= 1, r);
  ok('you wake up at a safehouse with your car outside', r.nearSafe < 300 && r.car, r);
  ok('the tracked contract skips completed ones', await ev(() => !GAME.missions.done.has(GAME.missions.tracked)));

  console.log('== new game (needs two taps)');
  await load();
  await ev(() => document.getElementById('btn-newgame').click());
  ok('first tap only arms it', await ev(() => !!localStorage.getItem('neon_save_v1') && /TAP AGAIN/.test(document.getElementById('btn-newgame').textContent)));
  await ev(() => document.getElementById('btn-newgame').click()); await p.waitForTimeout(400);
  console.log('   dbg', JSON.stringify(await ev(() => ({ st: GAME.state, cash: GAME.player.cash, done: GAME.missions.done.size, sh: GAME.shards.count, dist: GAME.stats.data.distCar, o2: GAME.player.owned[2] }))));
  ok('second tap wipes and starts fresh', await ev(() => GAME.state === 'playing' && GAME.player.cash === 500 && GAME.missions.done.size === 0 && GAME.shards.count === 0 && GAME.stats.data.distCar === 0 && !GAME.player.owned[2]));

  console.log('== graphics quality');
  const q = await ev(() => { const g = GAME, Q = g.quality, out = {}; const gl = g.renderer.gl; for (const m of ['ultra', 'high', 'medium', 'low']) { Q.setMode(m); g.renderer.render(g); out[m] = { pw: g.renderer.pw, msaa: g.renderer.q.msaa, refl: g.renderer.q.refl, dist: g.renderer.q.dist, err: gl.getError() }; } Q.setMode('auto'); out.saved = localStorage.getItem('neon_quality'); return out; });
  ok('HIGH / MEDIUM / LOW change resolution, MSAA, reflections and draw distance', q.high.pw >= q.medium.pw && q.medium.pw > q.low.pw && q.high.msaa === 4 && q.low.msaa === 0 && q.high.refl && !q.low.refl && q.low.dist < q.high.dist, q);
  ok('ULTRA is sharper and sees further than HIGH', q.ultra.pw > q.high.pw && q.ultra.dist > q.high.dist, q);
  ok('no GL errors at any quality', q.ultra.err === 0 && q.high.err === 0 && q.medium.err === 0 && q.low.err === 0);
  const a = await ev(() => { const Q = GAME.quality; Q.setMode('auto'); Q.level = 0; Q.best = 0; Q.apply(); const lv = []; for (let i = 0; i < 4; i++) { for (let k = 0; k < 30; k++) Q.tick(0.1, true); lv.push(Q.level); } const low = Q.level; for (let i = 0; i < 40; i++) for (let k = 0; k < 150; k++) Q.tick(1 / 60, true); return { lv, low, after: Q.level, best: Q.best, label: Q.label }; });
  ok('AUTO steps quality down when the frame rate is low', a.lv[0] === 1 && a.lv[3] === 4, a);
  ok('AUTO never climbs back to a level that was too slow', a.after >= a.best, a);
  const u = await ev(() => { const Q = GAME.quality, R = GAME.renderer, run = (secs, fps) => { for (let i = 0; i < secs * fps; i++) Q.tick(1 / fps, true, 60); };
    Q.setMode('ultra'); const full = R.dpr; run(30, 60); const held = Q.step === 0 && Q.mode === 'ultra';
    run(6, 45); const lower = R.dpr, step = Q.step; run(30, 45); return { full, held, lower, step, end: Q.mode, saved: localStorage.getItem('neon_gfx') }; });
  ok('ULTRA keeps full quality while the frame rate holds', u.held, u);
  ok('ULTRA lowers its own resolution when frames drop', u.step >= 1 && u.lower < u.full, u);
  ok('ULTRA hands over to HIGH for this visit if it still cannot keep up', u.end === 'high' && u.saved === 'ultra', u);
  await ev(() => { GAME.quality.setMode('high'); GAME.toggleControls(true); });
  await p.click('#btn-quality2');
  ok('pause-menu GRAPHICS button cycles + shows the mode', await ev(() => GAME.quality.mode === 'ultra' && document.getElementById('btn-quality2').textContent === '[ GRAPHICS: ULTRA ]'));
  await ev(() => GAME.quality.setMode('high'));                        // the software renderer used here is far too slow for ULTRA
  await p.click('#btn-fps2');
  ok('FPS counter toggles', await ev(() => GAME.quality.showFps && !document.getElementById('fps-counter').hidden && localStorage.getItem('neon_fps') === '1'));
  await p.click('#btn-fps2'); await ev(() => { GAME.toggleControls(false); GAME.quality.setMode('auto'); });

  console.log('== game controller');
  await ev(() => {
    const mk = () => ({ connected: true, id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), vibrationActuator: { playEffect: () => Promise.resolve() } });
    window.__pad = mk(); Object.defineProperty(navigator, 'getGamepads', { value: () => [window.__pad], configurable: true, writable: true });
    window.__press = (i, on, v) => { window.__pad.buttons[i] = { pressed: on, value: v === undefined ? (on ? 1 : 0) : v }; };
    const g = GAME; g.player.hurt = function () {}; g.missions.beaconCool = 99999; g.vehicles = []; const c = new Vehicle('sedan', 5000, 6437, 0); c.collideStatic = function () {}; c.driver = null; c.aiMode = 'parked'; g.vehicles.push(c); window.__c = c; g.player.x = 5000; g.player.y = 6480; g.player.vx = g.player.vy = 0;
  });
  const pstep = (n) => ev((n) => { const g = GAME; for (let i = 0; i < n; i++) { g.pad.poll(); g.step(1 / 60); Input.endFrame(); } }, n);
  await ev(() => { window.__pad.axes[0] = 1; }); await pstep(20);
  ok('left stick moves the runner', await ev(() => Math.hypot(GAME.player.vx, GAME.player.vy) > 120 && Input.lastDevice === 'pad'));
  await ev(() => { window.__pad.axes[0] = 0; const p = GAME.player; p.x = 5000; p.y = 6480; p.vx = p.vy = 0; }); await pstep(5);
  await ev(() => __press(3, true)); await pstep(2); await ev(() => __press(3, false)); await pstep(2);
  ok('Y enters the car', await ev(() => GAME.player.inVehicle === window.__c));
  await ev(() => __press(7, true, 0.6)); await pstep(60);
  const th = await ev(() => ({ thr: window.__c.throttle, sp: window.__c.forwardSpeed }));
  ok('right trigger = analog throttle', Math.abs(th.thr - 0.6) < 0.01 && th.sp > 15, th);
  await ev(() => { __press(7, false); __press(6, true, 1); }); await pstep(40);
  ok('left trigger = brake', await ev(() => window.__c.brake > 0.9 && window.__c.forwardSpeed < 100));
  await ev(() => { __press(6, false); __press(0, true); }); await pstep(3);
  ok('A = handbrake in the car', await ev(() => window.__c.handbrake === true));
  await ev(() => __press(0, false)); await pstep(8);
  ok('releasing A releases the handbrake', await ev(() => window.__c.handbrake === false));
  await ev(() => { window.__pad.axes[2] = 1; window.__pad.axes[3] = 0; __press(5, true); GAME.player.cur = 1; window.__shots = 0; const o = GAME.fireBullet.bind(GAME); GAME.fireBullet = (b) => { if (b.owner === 'player') window.__shots++; return o(b); }; }); await pstep(20);
  const aim = await ev(() => ({ stick: Input.aimStick, fire: Input.fireBtn, shots: window.__shots, aim: GAME.player.aim, yaw: GAME.cam.yaw }));
  ok('right stick aims, RB fires (drive-by)', aim.stick && aim.fire && aim.shots > 0 && Math.abs(Math.atan2(Math.sin(aim.aim - aim.yaw - Math.PI / 2), Math.cos(aim.aim - aim.yaw - Math.PI / 2))) < 0.2, aim);
  await ev(() => { window.__pad.axes[2] = 0; __press(5, false); }); await pstep(3);
  ok('releasing RB stops firing', await ev(() => !Input.fireBtn && !Input.mouseDown));
  await ev(() => { const p = GAME.player; p.owned = [true, true, true, true, true]; p.ammo = [Infinity, Infinity, 50, 5, 5]; p.cur = 1; __press(15, true); }); await pstep(2); await ev(() => __press(15, false)); await pstep(2);
  ok('D-pad right = next weapon', await ev(() => GAME.player.cur === 2));
  await ev(() => __press(9, true)); await pstep(1); await ev(() => __press(9, false));
  ok('Start opens the pause menu', await ev(() => GAME.controlsOpen));
  await ev(() => __press(1, true)); await ev(() => GAME.pad.poll()); await ev(() => { __press(1, false); GAME.pad.poll(); });
  ok('B closes it', await ev(() => !GAME.controlsOpen));
  ok('rumble does not throw', await ev(() => { GAME.addTrauma(0.5); return true; }));
  await ev(() => { Object.defineProperty(navigator, 'getGamepads', { value: () => [], configurable: true, writable: true }); GAME.pad.poll(); });
  ok('unplugging releases everything', await ev(() => !Input.aimStick && Input.padThr === 0 && Input.axisX === 0));

  console.log('== stuck hunter recovery');
  const rec = await ev(() => { const g = GAME; let n = 0; const o = g.recoverVehicle.bind(g); g.recoverVehicle = (v, pt) => { n++; return o(v, pt); }; const v = new Vehicle('muscle', g.player.pos.x + 900, g.player.pos.y, 0); v.driver = 'ai'; v.aiMode = 'hunt'; v.ai = { speed: 500 }; g.vehicles.push(v); for (let i = 0; i < 60 * 8; i++) { v.vx = v.vy = 0; v.x = g.player.pos.x + 900; AI.hunt(v, 1 / 60, g); } return n; });
  ok('a hunter stuck far away gets put back on the road', rec >= 1, rec);

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no page errors');
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
