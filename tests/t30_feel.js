// v11.1: handling (no more ice), sensitivity sliders, mouse look (pointer lock), touch look turns the runner, WASD,
// frame pacing / idle throttling (heat), GPU preference, polish.
// run: node t30_feel.js [path/to/index.html]
const { chromium } = require('playwright');
const served = require('./served');
const URL = process.argv[2] || require('url').pathToFileURL(require('path').join(__dirname, '..', 'index.html')).href;
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS', name, extra !== undefined ? JSON.stringify(extra) : ''); } else { fail++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra) : ''); } };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1180, height: 800 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  const errs = []; p.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  const ev = (f, a) => p.evaluate(f, a);
  await p.goto(await served(p, URL)); await p.waitForFunction(() => window.GAME, null, { timeout: 60000 });
  await ev(() => { localStorage.clear(); localStorage.setItem('neon_touch_ui_v2', '0'); });
  await p.reload(); await p.waitForFunction(() => window.GAME, null, { timeout: 60000 });
  await ev(() => { GAME.startFromTitle(); const g = GAME; g.renderer.render = () => {}; g.police.update = () => {}; g.traffic.update = () => {}; g.player.hurt = () => {}; g.missions.beaconCool = 1e9; g.vehicles = g.vehicles.filter(v => v.isPersonal); g.peds = []; g.animals = []; });

  let r;
  console.log('== handling: cars track where they point');
  const corner = (o) => ev((o) => {
    const g = GAME; g.weather.rain = o.rain || 0; g.weather.update = () => {};
    const v = new Vehicle(o.spec, 7000, 7000, 0); v.vx = o.sp; v.driver = o.player ? 'player' : 'test'; v.collideStatic = () => {}; g.world.isInWater = () => false;
    let slip = 0, drift = 0, blend = 0;
    for (let i = 0; i < (o.n || 90); i++) {
      v.steer = 1; v.throttle = o.brake ? 0 : 0.5; v.brake = o.brake ? 0.6 : 0; v.handbrake = !!o.hb; v.nitroActive = false; v.thrSm = v.throttle; v.brkSm = v.brake;
      v.update(1 / 60, g);
      if (v.speed > 200) slip = Math.max(slip, Math.atan2(Math.abs(v.lateralSpeed), Math.abs(v.forwardSpeed) + 1) * 57.3);
      if (v.isDrifting) drift++; blend = Math.max(blend, v.driftBlend);
    }
    return { slip: +slip.toFixed(1), drift, blend: +blend.toFixed(2), speed: Math.round(v.speed) };
  }, o);
  for (const spec of ['valkyrie', 'sedan', 'muscle', 'suv', 'supercar']) {
    const dry = await corner({ spec, sp: 600 }), wet = await corner({ spec, sp: 600, rain: 1 }), br = await corner({ spec, sp: 500, brake: true, rain: 0.6, n: 60 });
    ok(spec + ': steady corner slip ≤ 6.5° dry / wet, braking corner ≤ 10°, no accidental drift', dry.slip <= 6.5 && wet.slip <= 6.5 && br.slip <= 10 && dry.drift === 0 && br.drift === 0, { dry, wet, br });
  }
  r = await corner({ spec: 'valkyrie', sp: 650, hb: true, n: 60 });
  ok('handbrake still throws the car into a proper drift', r.drift > 20 && r.blend > 0.6 && r.slip > 20, r);
  r = await ev(() => { const out = {}; for (const k of [0.7, 1.4]) { Settings.grip = k; const g = GAME, v = new Vehicle('valkyrie', 7000, 7000, 0); v.vx = 600; v.driver = 'player'; v.collideStatic = () => {}; let s = 0; for (let i = 0; i < 90; i++) { v.steer = 1; v.throttle = 0.5; v.thrSm = 0.5; v.brake = v.brkSm = 0; v.update(1 / 60, g); if (v.speed > 200) s = Math.max(s, Math.atan2(Math.abs(v.lateralSpeed), Math.abs(v.forwardSpeed) + 1) * 57.3); } out[k] = +s.toFixed(1); } Settings.grip = 1; return out; });
  ok('grip slider: looser at 0.7×, more planted at 1.4×', r['0.7'] > r['1.4'] * 1.4, r);

  console.log('== steering sensitivity');
  const steerAt = (k) => ev((k) => { const g = GAME, pl = g.player; Settings.steer = k; if (pl.inVehicle) pl.exitVehicle(g); const v = new Vehicle('valkyrie', 4000, 3220, 0); g.vehicles.push(v); pl.x = v.x; pl.y = v.y; pl.enterVehicle(v, g); v.vx = 700; Input.keys.add('ArrowRight'); for (let i = 0; i < 20; i++) { pl.updateDriving(1 / 60, g); } Input.keys.clear(); const s = v.steer; Settings.steer = 1; return +s.toFixed(3); }, k);
  const s05 = await steerAt(0.5), s10 = await steerAt(1), s15 = await steerAt(1.5);
  ok('steering sensitivity scales how hard the wheel turns at speed', s05 < s10 && s10 < s15, { s05, s10, s15 });

  console.log('== WASD');
  r = await ev(() => { const g = GAME, pl = g.player; if (pl.inVehicle) pl.exitVehicle(g); g.vehicles = []; pl.tuckT = 0; pl.x = 4200; pl.y = 3200;   // start clean: no rolling cars, no bail-out tumble
   pl.vx = pl.vy = 0; g.cam.yaw = 0; const x0 = pl.x; Input.keys.add('KeyW'); for (let i = 0; i < 40; i++) { g.step(1 / 60); Input.endFrame(); } Input.keys.clear(); return { dx: Math.round(pl.x - x0), up: Input.down('ArrowUp') }; });
  ok('W walks forward like the up arrow', r.dx > 80, r);

  console.log('== mouse look (pointer locked)');
  r = await ev(() => {
    const g = GAME, pl = g.player; pl.x = 4200; pl.y = 3200; pl.vx = pl.vy = 0; g.cam.yaw = -300 * 0.0034; Settings.sens = 1;   // ends up facing along the avenue, clear of buildings
    Input.locked = true; Input.lastDevice = 'mouse'; g.vehicles = [];   // no stray cars rolling into the walker
    const y0 = g.cam.yaw; Input.lookDX = 300; g.step(1 / 60); Input.endFrame();
    const dyaw = g.cam.yaw - y0;
    Input.keys.add('KeyW'); const x0 = pl.x, z0 = pl.y; for (let i = 0; i < 40; i++) { g.step(1 / 60); Input.endFrame(); } Input.keys.clear();
    const mv = Math.atan2(pl.y - z0, pl.x - x0);
    const R = g.renderer, stub = R.render;
    for (let i = 0; i < 20; i++) { g.step(1 / 60); Input.endFrame(); }
    delete R.render; R.render(g); R.render = stub;      // aiming goes through the real camera matrix
    g.step(1 / 60); Input.endFrame();
    const aimErr = Math.abs(angleDiff(pl.aim, g.cam.yaw));
    const h0 = g.cam.height; Input.lookDY = 120; g.step(1 / 60); Input.endFrame(); for (let i = 0; i < 60; i++) { g.step(1 / 60); Input.endFrame(); }
    return { dyaw: +dyaw.toFixed(3), mvErr: +Math.abs(angleDiff(mv, g.cam.yaw)).toFixed(2), aimErr: +aimErr.toFixed(2), pitch: +g.cam.pitch.toFixed(2), hUp: g.cam.height > h0 };
  });
  ok('moving the mouse turns the camera', Math.abs(r.dyaw - 300 * 0.0034) < 0.01, r);
  ok('the runner walks where the camera looks', r.mvErr < 0.15, r);
  ok('and aims down the crosshair', r.aimErr < 0.2, r);
  ok('vertical mouse tilts the camera', r.pitch > 0.2 && r.hUp, r);
  r = await ev(() => { const g = GAME; g.mlook.update(); const vis = !document.getElementById('crosshair').hidden; return { vis }; });
  ok('crosshair shown while the mouse is locked', r.vis);
  r = await ev(() => { const g = GAME, pl = g.player; const v = new Vehicle('valkyrie', 4300, 3220, 0); g.vehicles.push(v); pl.x = v.x; pl.y = v.y; pl.enterVehicle(v, g); g.cam.lookOffset = 0; Input.lookDX = 400; g.step(1 / 60); Input.endFrame(); const a = g.cam.lookOffset; for (let i = 0; i < 50; i++) { g.step(1 / 60); Input.endFrame(); } const held = g.cam.lookOffset; for (let i = 0; i < 180; i++) { g.step(1 / 60); Input.endFrame(); } return { a: +a.toFixed(2), held: +held.toFixed(2), back: +g.cam.lookOffset.toFixed(3) }; });
  ok('in a car: free-look holds, then swings back behind the car', r.a > 1 && r.held > 0.9 * r.a && Math.abs(r.back) < 0.25, r);
  r = await ev(() => { const g = GAME; let exited = 0; const ex = document.exitPointerLock; document.exitPointerLock = () => { exited++; Input.locked = false; }; g.toggleControls(true); g.mlook.update(); g.toggleControls(false); document.exitPointerLock = ex; return { exited, cross: document.getElementById('crosshair').hidden }; });
  ok('opening the menu frees the mouse', r.exited === 1 && r.cross, r);
  r = await ev(() => { const g = GAME, cv = g.canvas; let asked = 0; const rq = cv.requestPointerLock; cv.requestPointerLock = () => { asked++; return Promise.resolve(); }; Input.touchOn = false; Settings.mlook = 1; cv.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', button: 0, bubbles: true })); cv.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })); const shot = Input.mouseDown; window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); cv.requestPointerLock = rq; return { asked, shot }; });
  ok('first click grabs the pointer without firing', r.asked === 1 && r.shot === false, r);
  r = await ev(() => { const g = GAME, cv = g.canvas; let asked = 0; const rq = cv.requestPointerLock; cv.requestPointerLock = () => { asked++; }; Settings.mlook = 0; cv.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', button: 0, bubbles: true })); Settings.mlook = 1; cv.requestPointerLock = rq; Input.eatClick = false; return asked; });
  ok('mouse look can be switched off in settings', r === 0, r);

  console.log('== touch look');
  r = await ev(() => { const g = GAME, pl = g.player; if (pl.inVehicle) pl.exitVehicle(g); Input.locked = false; pl.x = 4000; pl.y = 3200; pl.vx = pl.vy = 0; g.cam.yaw = 0; Input.lastDevice = 'touch'; Input.rmb = true; Input.dragX = 260; g.step(1 / 60); Input.endFrame(); Input.rmb = false; for (let i = 0; i < 30; i++) { g.step(1 / 60); Input.endFrame(); } const faceErr = Math.abs(angleDiff(pl.aim, g.cam.yaw)); Input.axisY = -1; const x0 = pl.x, z0 = pl.y; for (let i = 0; i < 40; i++) { g.step(1 / 60); Input.endFrame(); } Input.axisY = 0; const mv = Math.atan2(pl.y - z0, pl.x - x0); Input.lastDevice = 'mouse'; return { yaw: +g.cam.yaw.toFixed(2), faceErr: +faceErr.toFixed(2), mvErr: +Math.abs(angleDiff(mv, g.cam.yaw)).toFixed(2) }; });
  ok('swiping turns the camera and the standing runner turns with it', Math.abs(r.yaw) > 1 && r.faceErr < 0.15, r);
  ok('then the joystick runs that way', r.mvErr < 0.2, r);

  console.log('== trackpad swipe + capture fallback');
  r = await ev(() => { const g = GAME, pl = g.player, cv = g.canvas; if (pl.inVehicle) pl.exitVehicle(g); Input.locked = false; Settings.sens = 1; g.cam.yaw = 0; g.cam.pitch = 0; pl.x = 4200; pl.y = 3200; Input.padUntil = 0; const w = (o) => cv.dispatchEvent(new WheelEvent('wheel', Object.assign({ bubbles: true, cancelable: true }, o))); w({ deltaX: -120, deltaY: -30 }); w({ deltaX: -100, deltaY: -20 }); const wheel = Input.wheel; g.step(1 / 60); Input.endFrame(); return { yaw: +g.cam.yaw.toFixed(3), pitch: +g.cam.pitch.toFixed(3), wheel }; });
  ok('two-finger swipe turns and tilts the camera, not the weapon', Math.abs(r.yaw - 220 * 0.0034) < 0.01 && r.pitch > 0.1 && r.wheel === 0, r);
  r = await ev(() => { const g = GAME, cv = g.canvas; Input.padUntil = 0; const e = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 100 }); Object.defineProperty(e, 'wheelDeltaY', { value: -120 }); cv.dispatchEvent(e); const n = Input.wheel; Input.endFrame(); return n; });
  ok('a mouse wheel notch still switches weapons', r === 1, r);
  r = await ev(() => { const g = GAME, cv = g.canvas, M = g.mlook; M.noLock = false; M.everLocked = false; Settings.mlook = 1; Input.touchOn = false; const rq = cv.requestPointerLock; cv.requestPointerLock = () => Promise.reject(new Error('sandboxed')); const pe = (type, x, y, target) => (target || cv).dispatchEvent(new PointerEvent(type, { pointerType: 'mouse', button: 0, clientX: x, clientY: y, bubbles: true })); pe('pointerdown', 500, 400); return new Promise((res) => setTimeout(() => { cv.requestPointerLock = rq; res({ noLock: M.noLock }); }, 50)); });
  ok('if the page refuses mouse capture, it switches to drag-to-look', r.noLock, r);
  r = await ev(() => { const g = GAME, cv = g.canvas; g.cam.yaw = 0; Input.endFrame(); const pe = (type, x, y, t) => (t || cv).dispatchEvent(new PointerEvent(type, { pointerType: 'mouse', button: 0, clientX: x, clientY: y, bubbles: true })); const me = (type, t) => (t || cv).dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true })); pe('pointerdown', 500, 400); me('mousedown'); const fired = Input.mouseDown; pe('pointermove', 560, 400, window); pe('pointermove', 700, 400, window); g.step(1 / 60); Input.endFrame(); pe('pointerup', 700, 400, window); me('mouseup', window); return { yaw: +g.cam.yaw.toFixed(2), fired, after: Input.mouseDown }; });
  ok('dragging looks around without shooting', Math.abs(r.yaw) > 0.4 && !r.fired && !r.after, r);
  r = await ev(() => { const g = GAME, cv = g.canvas; Input.endFrame(); const pe = (type, t) => (t || cv).dispatchEvent(new PointerEvent(type, { pointerType: 'mouse', button: 0, clientX: 500, clientY: 400, bubbles: true })); pe('pointerdown'); cv.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })); pe('pointerup', window); const clicked = Input.clicked && Input.mouseDown; return new Promise((res) => setTimeout(() => res({ clicked, after: Input.mouseDown }), 150)); });
  ok('a plain click still fires once', r.clicked && !r.after, r);
  await ev(() => { GAME.mlook.noLock = false; });

  console.log('== settings sliders');
  r = await ev(() => { const S = GAME.street; S.openPanel('settings'); const ins = [...document.querySelectorAll('#sl-panel input[type=range]')].map(i => i.dataset.range); const sens = document.querySelector('[data-range="sens"]'); sens.value = '1.8'; sens.dispatchEvent(new Event('input', { bubbles: true })); const lab = sens.parentElement.querySelector('b').textContent; const st = document.querySelector('[data-range="steer"]'); st.value = '1.3'; st.dispatchEvent(new Event('input', { bubbles: true })); S.closePanel(); return { ins, sens: Settings.sens, steer: Settings.steer, lab, saved: JSON.parse(localStorage.getItem('neon_settings_v1')) }; });
  ok('look / steering / grip sliders', r.ins.join() === 'sens,steer,grip,night' && r.sens === 1.8 && r.steer === 1.3 && /1\.80/.test(r.lab), r);
  ok('slider values saved', r.saved.sens === 1.8 && r.saved.steer === 1.3, r.saved);
  await p.reload(); await p.waitForFunction(() => window.GAME, null, { timeout: 60000 });
  r = await ev(() => ({ sens: Settings.sens, steer: Settings.steer, grip: Settings.grip }));
  ok('sliders survive a reload', r.sens === 1.8 && r.steer === 1.3 && r.grip === 1, r);

  console.log('== heat: frame pacing + idle throttling + GPU preference');
  r = await ev(() => { const gl = GAME.renderer.gl, a = gl.getContextAttributes(); return { pp: a.powerPreference, mission: getComputedStyle(document.getElementById('hud-mission-box')).backdropFilter }; });
  ok('no longer forces the discrete GPU', r.pp === 'default', r);
  ok('no per-frame blur under the HUD mission box', r.mission === 'none' || r.mission === '', r);
  const pace = (o) => ev((o) => {
    const g = GAME;
    window.requestAnimationFrame = () => 0;   // stop the real loop; drive frames by hand
    let renders = 0; g.renderer.render = () => { renders++; };
    if (o.state === 'playing' && g.state !== 'playing') g.startFromTitle();
    if (o.menu) g.toggleControls(true); else if (g.controlsOpen) g.toggleControls(false);
    if (o.photo) g.street.photo.enter();
    let t = 100000 + (o.base || 0); g.lastDraw = 0; g.last = 0; Input.dirty = false;
    const step = 1000 / o.hz, n = Math.round(o.hz * (o.secs || 1));
    for (let i = 0; i < n; i++) { t += step; if (o.keyAt && i === o.keyAt) { Input.dirty = true; } g.frame(t); }
    if (o.photo) g.street.photo.exit();
    if (o.menu) g.toggleControls(false);
    return renders;
  }, o);
  await ev(() => { GAME.startFromTitle(); });
  const p120 = await pace({ hz: 120, state: 'playing', base: 0 }), p60 = await pace({ hz: 60, state: 'playing', base: 5000 }), p144 = await pace({ hz: 144, state: 'playing', base: 10000 });
  ok('120 Hz screen: drawn at 60 fps (the sim rate), not 120', p120 >= 58 && p120 <= 62, p120);
  ok('60 Hz screen: every frame drawn', p60 >= 58, p60);
  ok('144 Hz screen: ~72 fps', p144 >= 66 && p144 <= 74, p144);
  const pm = await pace({ hz: 120, state: 'playing', menu: true, base: 20000, secs: 2 });
  ok('paused menu: ~5 redraws a second', pm >= 8 && pm <= 12, pm);
  const pk = await pace({ hz: 120, state: 'playing', menu: true, base: 30000, secs: 1, keyAt: 7 });
  ok('...plus an instant redraw on input', pk >= 6 && pk <= 8, pk);
  const pp = await pace({ hz: 120, state: 'playing', photo: true, base: 40000 });
  ok('photo mode stays smooth (60)', pp >= 58, pp);
  await ev(() => { Settings.fps = 30; });
  const p30 = await pace({ hz: 60, state: 'playing', base: 50000 });
  ok('30 FPS setting halves the drawing on a 60 Hz screen', p30 >= 28 && p30 <= 32, p30);
  const sim30 = await ev(() => { const g = GAME; let n = 0; const s = g.step.bind(g); g.step = (dt) => { n++; s(dt); }; let t = 200000; g.lastDraw = 0; g.last = 0; for (let i = 0; i < 120; i++) { t += 1000 / 60; g.frame(t); } delete g.step; return n; });
  ok('...while the game still runs at full speed', sim30 >= 110 && sim30 <= 122, sim30);
  r = await ev(() => { const q = GAME.quality; q.setMode('auto'); q.level = 0; q.best = 0; q.apply(); for (let i = 0; i < 400; i++) q.tick(1 / 30, true, 30); const at30 = q.level; for (let i = 0; i < 60; i++) q.tick(0.2, false, 30); for (let i = 0; i < 200; i++) q.tick(1 / 60, true, 60); return { at30, afterPause: q.level }; });
  ok('neither 30 FPS nor pausing lowers graphics quality', r.at30 === 0 && r.afterPause === 0, r);
  await ev(() => { Settings.fps = 60; });

  ok('no page errors', errs.length === 0, errs.slice(0, 5));
  console.log(`\nRESULT ${pass} passed, ${fail} failed`);
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
