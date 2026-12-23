// Functional test of the touch controls: real multi-touch pointer input via CDP on an iPad-sized touch emulation.
// run: node t24_touch.js [path/to/index.html]
const { chromium } = require('playwright');
const served = require('./served');
const URL = process.argv[2] || require('url').pathToFileURL(require('path').join(__dirname, '..', 'index.html')).href;   // checks the joystick set; pedals have t36
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS', name, extra !== undefined ? JSON.stringify(extra) : ''); } else { fail++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra) : ''); } };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  const errs = []; p.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  const cdp = await ctx.newCDPSession(p);
  const fingers = {};
  const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: Object.entries(fingers).map(([id, pt]) => ({ x: pt.x, y: pt.y, id: +id })) });
  const down = async (id, x, y) => { fingers[id] = { x, y }; await send('touchStart'); };
  const move = async (id, x, y) => { fingers[id] = { x, y }; await send('touchMove'); };
  const up = async (id) => { const pt = fingers[id]; if (!pt) return; delete fingers[id]; await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: pt.x, y: pt.y, id: +id }] }); };
  const center = async (sel) => { const bx = await p.locator(sel).boundingBox(); return { x: bx.x + bx.width / 2, y: bx.y + bx.height / 2 }; };
  const tapSel = async (sel, hold) => { const c = await center(sel); await down(9, c.x, c.y); if (hold) await p.waitForTimeout(hold); await up(9); };
  const sim = (n) => p.evaluate((n) => { GAME.timeScale = 0; for (let i = 0; i < n; i++) { GAME.step(1 / 60); Input.endFrame(); } }, n);
  const ev = (f, a) => p.evaluate(f, a);

  await p.goto(await served(p, URL)); await p.waitForFunction(() => window.GAME, null, { timeout: 60000 });
  await ev(() => localStorage.setItem('neon_touch_move', 'stick'));   // this suite covers the joystick set
  await p.waitForTimeout(1500); await p.reload(); await p.waitForFunction(() => window.GAME, null, { timeout: 60000 });
  await p.waitForTimeout(500);

  console.log('== toggle, persistence, auto-detect');
  ok('auto-enabled on a touch device', await ev(() => GAME.touch.enabled && Input.touchOn && document.body.classList.contains('touch-on')));
  ok('touch UI hidden on the title screen', await ev(() => document.getElementById('touch-ui').hidden));
  ok('touch legend shown, keyboard legend hidden', await ev(() => !document.getElementById('touch-legend').hidden && document.querySelector('#title-overlay .legend').hidden));
  await tapSel('#btn-touch-toggle');
  ok('title toggle turns it OFF', await ev(() => !GAME.touch.enabled && !document.body.classList.contains('touch-on') && document.getElementById('btn-touch-toggle').textContent.includes('OFF')));
  ok('keyboard legend back when OFF', await ev(() => document.getElementById('touch-legend').hidden && !document.querySelector('#title-overlay .legend').hidden));
  ok('preference saved', await ev(() => localStorage.getItem('neon_touch_ui_v2')) === '0');
  await p.waitForTimeout(1500);     // a file:// page reloaded at once can lose its storage in headless Chromium
  await p.reload(); await p.waitForFunction(() => window.GAME, null, { timeout: 60000 }); await p.waitForTimeout(400);
  ok('OFF preference survives a reload (even on a touch device)', await ev(() => !GAME.touch.enabled), await ev(() => ({ pref: GAME.touch.pref, stored: localStorage.getItem('neon_touch_ui_v2'), moveStored: localStorage.getItem('neon_touch_move') })));
  await p.keyboard.press('KeyJ');
  ok('J key turns it ON', await ev(() => GAME.touch.enabled && localStorage.getItem('neon_touch_ui_v2') === '1'));
  await tapSel('#btn-deploy'); await p.waitForTimeout(800);
  ok('game started, touch UI visible', await ev(() => GAME.state === 'playing' && !document.getElementById('touch-ui').hidden));
  // make the world quiet + deterministic and rendering cheap
  await ev(() => { const g = GAME; g.renderer.render = () => {}; g.player.hurt = function () {}; g.traffic.update = () => {}; g.police.update = () => {}; g.vehicles = []; g.peds = []; g.footCops = []; g.animals = []; g.bullets = []; g.missions.beaconCool = 99999; });
  await tapSel('#touch-toggle-chip').catch(() => {});

  console.log('== on-foot joystick (analog, camera relative)');
  await ev(() => { const g = GAME, pl = g.player; pl.x = 1200; pl.y = 6650; pl.vx = pl.vy = 0; g.cam.yaw = 0; });
  await sim(2);
  await down(1, 140, 700);                       // thumb lands in the move zone
  await move(1, 140, 610);                       // push up 90 px (> radius) = full forward
  await sim(40);
  let r = await ev(() => ({ ax: Input.axisX, ay: Input.axisY, vx: GAME.player.vx, vy: GAME.player.vy, yaw: GAME.cam.yaw, active: document.getElementById('tc-stick').classList.contains('active') }));
  ok('stick up gives axisY≈-1', r.ay < -0.95 && Math.abs(r.ax) < 0.05, r);
  const ang = Math.atan2(r.vy, r.vx), dy = Math.atan2(Math.sin(ang - r.yaw), Math.cos(ang - r.yaw));
  ok('player runs along camera-forward', Math.abs(dy) < 0.25 && Math.hypot(r.vx, r.vy) > 150, { speed: Math.round(Math.hypot(r.vx, r.vy)), dAngle: +dy.toFixed(2) });
  ok('floating base became active', r.active);
  await move(1, 140, 669);                       // 31 px = partial deflection
  await sim(40);
  r = await ev(() => ({ ay: Input.axisY, sp: Math.hypot(GAME.player.vx, GAME.player.vy) }));
  ok('partial deflection = slower walk (analog)', r.sp > 40 && r.sp < 150, { axisY: +r.ay.toFixed(2), speed: Math.round(r.sp) });
  await move(1, 80, 700);                        // push left = strafe left of camera
  await sim(40);
  r = await ev(() => ({ ax: Input.axisX, vx: GAME.player.vx, vy: GAME.player.vy, yaw: GAME.cam.yaw }));
  const a2 = Math.atan2(r.vy, r.vx), left = Math.atan2(Math.sin(r.yaw - Math.PI / 2), Math.cos(r.yaw - Math.PI / 2)), dl = Math.atan2(Math.sin(a2 - left), Math.cos(a2 - left));
  ok('stick left moves to the camera-left', r.ax < -0.9 && Math.abs(dl) < 0.45, { ax: +r.ax.toFixed(2), dAngle: +dl.toFixed(2) });
  await up(1);
  await sim(60);
  r = await ev(() => ({ ax: Input.axisX, ay: Input.axisY, sp: Math.hypot(GAME.player.vx, GAME.player.vy), active: document.getElementById('tc-stick').classList.contains('active') }));
  ok('release stops the player and recentres the stick', r.ax === 0 && r.ay === 0 && r.sp < 8 && !r.active, r);

  console.log('== keyboard still works while touch is on');
  await ev(() => { const pl = GAME.player; pl.x = 1200; pl.y = 6650; pl.vx = pl.vy = 0; GAME.cam.yaw = 0; });
  await p.keyboard.down('ArrowUp'); await sim(40); await p.keyboard.up('ArrowUp');
  ok('ArrowUp moves the player with touch UI on', await ev(() => Math.hypot(GAME.player.vx, GAME.player.vy) > 100));
  await sim(60);

  console.log('== look-around drag (empty screen)');
  await ev(() => { GAME.cam.yaw = 0; });
  await down(2, 520, 300); await move(2, 620, 300); await move(2, 720, 300);
  r = await ev(() => ({ rmb: Input.rmb }));
  ok('look drag sets rmb flag while held', r.rmb);
  await sim(3);
  await up(2);
  r = await ev(() => ({ yaw: GAME.cam.yaw, rmb: Input.rmb }));
  ok('look drag rotates the camera', Math.abs(r.yaw) > 0.5 && !r.rmb, { yaw: +r.yaw.toFixed(2) });

  console.log('== buttons on foot: USE / DASH / SPRINT / FRAG / weapon strip');
  // USE near a parked car -> enters
  await ev(() => { const g = GAME, pl = g.player; const c = new Vehicle('sedan', 5400, 6437, 0); c.driver = null; c.aiMode = 'parked'; c.parkBrake = true; g.vehicles.push(c); window.__car = c; pl.x = 5400; pl.y = 6490; pl.vx = pl.vy = 0; });
  await sim(3);
  await ev(() => { GAME.touch.hudT = 0; GAME.touch.update(GAME, 0.016); });
  ok('USE glows + shows ENTER when a car is in reach', await ev(() => document.getElementById('tc-use').classList.contains('hot') && /ENTER|CARJACK/.test(document.querySelector('#tc-use b').textContent)), await ev(() => document.querySelector('#tc-use b').textContent));
  await tapSel('#tc-use'); await sim(3);
  ok('tap USE enters the car', await ev(() => GAME.player.inVehicle === window.__car));
  ok('USE becomes EXIT in a car', await ev(() => { GAME.touch.hudT = 0; GAME.touch.update(GAME, 0.016); return document.querySelector('#tc-use b').textContent === 'EXIT'; }));
  ok('DRIFT/NITRO relabel in a car', await ev(() => document.querySelector('#tc-drift b').textContent === 'DRIFT' && document.querySelector('#tc-nitro b').textContent === 'NITRO'));

  console.log('== analog joystick driving');
  await ev(() => { const c = window.__car, pl = GAME.player; c.x = 3000; c.y = 6437; c.angle = 0; c.vx = c.vy = 0; c.yawRate = 0; c.invuln = 999; c.collideStatic = function () {}; pl.x = c.x; pl.y = c.y; GAME.cam.yaw = 0; });
  await down(1, 140, 700); await move(1, 140, 640);   // 60 px up ≈ 0.97 -> near full throttle
  await sim(90);
  r = await ev(() => ({ sp: window.__car.forwardSpeed, thr: window.__car.throttle, steer: window.__car.steer }));
  ok('stick up = throttle, car accelerates', r.sp > 60 && r.thr > 0.9 && Math.abs(r.steer) < 0.1, { fwd: Math.round(r.sp), thr: +r.thr.toFixed(2) });
  await move(1, 140, 665);                             // 35 px up ≈ 0.57 deflection
  await sim(3);
  r = await ev(() => ({ thr: window.__car.throttle, ay: Input.axisY }));
  ok('partial stick = partial (analog) throttle', r.thr > 0.1 && r.thr < 0.9, { axisY: +r.ay.toFixed(2), throttle: +r.thr.toFixed(2) });
  await move(1, 80, 640);                              // up-left = steer left while accelerating
  await sim(30);
  r = await ev(() => ({ steer: window.__car.steer, yaw: window.__car.yawRate, thr: window.__car.throttle }));
  ok('stick left = steer left (negative), throttle kept', r.steer < -0.2 && r.yaw < -0.2 && r.thr > 0.3, { steer: +r.steer.toFixed(2), yawRate: +r.yaw.toFixed(2) });
  await move(1, 200, 640);                             // up-right
  await sim(40);
  r = await ev(() => ({ steer: window.__car.steer }));
  ok('stick right = steer right', r.steer > 0.2, { steer: +r.steer.toFixed(2) });
  await move(1, 140, 770);                             // pull down = brake
  const sp0 = await ev(() => window.__car.forwardSpeed);
  await sim(40);
  r = await ev(() => ({ sp: window.__car.forwardSpeed, brk: window.__car.brake }));
  ok('stick down = brake (then reverse)', r.brk > 0.5 && r.sp < sp0 - 100, { before: Math.round(sp0), after: Math.round(r.sp) });
  await up(1); await sim(10);
  r = await ev(() => ({ thr: window.__car.throttle, brk: window.__car.brake, steer: window.__car.steer }));
  ok('release = hands off pedals, steering recentres', r.thr === 0 && r.brk === 0 && Math.abs(r.steer) < 0.15, r);

  console.log('== DRIFT (handbrake) / NITRO hold buttons in a car');
  await ev(() => { const c = window.__car; c.vx = 500; c.vy = 0; c.angle = 0; c.nitro = 80; });
  const dc = await center('#tc-drift'), nc = await center('#tc-nitro');
  await down(3, dc.x, dc.y); await down(4, nc.x, nc.y);       // two thumbs at once
  await sim(3);
  r = await ev(() => ({ hb: window.__car.handbrake, nit: window.__car.nitroActive, space: Input.keys.has('Space'), shift: Input.keys.has('ShiftLeft') }));
  ok('DRIFT held = handbrake, NITRO held = nitroActive (simultaneous)', r.hb && r.nit && r.space && r.shift, r);
  await up(3); await up(4); await p.waitForTimeout(150); await sim(3);
  r = await ev(() => ({ hb: window.__car.handbrake, nit: window.__car.nitroActive }));
  ok('release clears both', !r.hb && !r.nit, r);

  console.log('== RADIO / EXIT in the car');
  const st0 = await ev(() => GAME.radioIdx);
  await tapSel('#tc-radio'); await sim(3);
  ok('RADIO chip changes station', await ev(() => GAME.radioIdx) !== st0);
  await tapSel('#tc-use'); await sim(3);
  ok('tap USE (EXIT) leaves the car', await ev(() => !GAME.player.inVehicle));

  console.log('== DASH / SPRINT / FRAG / VALET');
  await ev(() => { const pl = GAME.player; pl.x = 1200; pl.y = 6650; pl.vx = pl.vy = 0; pl.dashCd = 0; GAME.cam.yaw = 0; });
  await down(1, 140, 700); await move(1, 140, 610); await sim(20);
  await tapSel('#tc-drift'); await sim(2);
  r = await ev(() => ({ dashT: GAME.player.dashT, cd: GAME.player.dashCd }));
  ok('DASH tap triggers Cyber-Dash on foot', r.cd > 0.5, r);
  await sim(40);
  const sc = await center('#tc-nitro'); await down(5, sc.x, sc.y); await sim(60);
  const sprint = await ev(() => Math.hypot(GAME.player.vx, GAME.player.vy));
  await up(5); await p.waitForTimeout(120);
  await sim(60);
  const walk = await ev(() => Math.hypot(GAME.player.vx, GAME.player.vy));
  ok('SPRINT held runs faster than walking', sprint > walk + 60, { sprint: Math.round(sprint), walk: Math.round(walk) });
  await up(1);
  await ev(() => { GAME.player.owned[4] = true; GAME.player.ammo[4] = 3; GAME.player.grenadeCd = 0; GAME.bullets = []; });
  await tapSel('#tc-frag'); await sim(2);
  r = await ev(() => ({ ammo: GAME.player.ammo[4], cd: GAME.player.grenadeCd }));
  ok('FRAG throws a plasma frag (ammo -1, cooldown running)', r.ammo === 2 && r.cd > 0.5, r);
  await ev(() => { window.__valet = 0; GAME.player.summonValet = function () { window.__valet++; }; });
  await tapSel('#tc-valet'); await sim(2);
  ok('VALET calls summonValet (Q)', await ev(() => window.__valet) >= 1);

  console.log('== weapon strip 1-5');
  await ev(() => { const pl = GAME.player; for (let i = 0; i < 5; i++) { pl.owned[i] = true; pl.ammo[i] = 50; } pl.cur = 0; });
  const sel = [];
  for (let i = 1; i <= 5; i++) { await tapSel('#tc-w' + i); await sim(2); sel.push(await ev(() => GAME.player.cur)); }
  ok('chips 1..5 select weapons 0..4', JSON.stringify(sel) === '[0,1,2,3,4]', sel);
  await sim(2); await ev(() => { GAME.touch.update(GAME, 0.016); });
  ok('current weapon chip is highlighted', await ev(() => document.getElementById('tc-w5').classList.contains('cur') && !document.getElementById('tc-w1').classList.contains('cur')));
  await ev(() => { GAME.player.owned[3] = false; GAME.touch.update(GAME, 0.016); });
  ok('unowned weapon chip is dimmed', await ev(() => document.getElementById('tc-w4').classList.contains('locked')));
  await ev(() => { GAME.player.owned[3] = true; GAME.player.cur = 1; });

  console.log('== FIRE pad: auto-aim tap, manual drag aim, hold to autofire');
  await ev(() => { const g = GAME, pl = g.player; pl.x = 2000; pl.y = 6650; pl.vx = pl.vy = 0; pl.cur = 1; g.cam.yaw = 0; g.bullets = []; g.footCops = []; const c = new FootCop(2000 + 300, 6650 - 120, false); g.footCops.push(c); window.__cop = c; c.update = function () {}; Input.lastDevice = 'touch'; });
  const fc = await center('#tc-fire');
  await down(6, fc.x, fc.y); await sim(30);
  r = await ev(() => { const pl = GAME.player, c = window.__cop, want = Math.atan2(c.y - pl.y, c.x - pl.x); return { md: Input.mouseDown, fb: Input.fireBtn, stick: Input.aimStick, shots: GAME.bullets.length, dAim: Math.abs(Math.atan2(Math.sin(pl.aim - want), Math.cos(pl.aim - want))) }; });
  ok('tap-hold with no drag = auto-aim at the cop + fires', r.md && r.fb && !r.stick && r.shots >= 1 && r.dAim < 0.12, r);
  r = await ev(() => GAME.bullets.length);
  await sim(60);
  ok('holding the pad keeps firing', await ev(() => GAME.bullets.length + 0) >= 2 || (await ev(() => GAME.player.fireCd)) > 0);
  await move(6, fc.x + 70, fc.y);                  // drag right = aim camera-right (yaw 0 -> +90°)
  await sim(5);
  r = await ev(() => { const pl = GAME.player; return { stick: Input.aimStick, aim: pl.aim, yaw: GAME.cam.yaw, pad: document.getElementById('tc-fire').classList.contains('manual') }; });
  ok('dragging the pad aims manually to the right of the camera', r.stick && r.pad && Math.abs(Math.atan2(Math.sin(r.aim - (r.yaw + Math.PI / 2)), Math.cos(r.aim - (r.yaw + Math.PI / 2)))) < 0.1, { aim: +r.aim.toFixed(2), yaw: +r.yaw.toFixed(2) });
  await move(6, fc.x, fc.y - 70);                  // drag up = camera-forward
  await sim(5);
  r = await ev(() => ({ aim: GAME.player.aim, yaw: GAME.cam.yaw }));
  ok('dragging up aims along the camera forward', Math.abs(Math.atan2(Math.sin(r.aim - r.yaw), Math.cos(r.aim - r.yaw))) < 0.1, r);
  await up(6); await sim(3);
  r = await ev(() => ({ md: Input.mouseDown, fb: Input.fireBtn, st: Input.aimStick }));
  ok('releasing the pad stops firing', !r.md && !r.fb && !r.st, r);

  console.log('== FIRE pad simultaneously with stick + look (3 fingers)');
  await down(1, 140, 700); await move(1, 140, 620);
  await down(6, fc.x, fc.y);
  await down(2, 600, 250); await move(2, 650, 250);
  await sim(3);
  r = await ev(() => ({ ay: Input.axisY, fire: Input.fireBtn, rmb: Input.rmb }));
  ok('three independent touches active at once', r.ay < -0.9 && r.fire && r.rmb, r);
  await up(1); await up(6); await up(2); await sim(3);
  r = await ev(() => ({ ay: Input.axisY, fire: Input.fireBtn, rmb: Input.rmb }));
  ok('all released cleanly', r.ay === 0 && !r.fire && !r.rmb, r);

  console.log('== utility chips');
  await tapSel('#tc-track'); await sim(3);
  ok('JOBS chip opens the job log', await ev(() => GAME.panel === 'story' && !document.getElementById('sl-panel').hidden));
  await ev(() => { GAME.street.closePanel(); }); await sim(3);
  await ev(() => { window.__gig = 0; GAME.missions.toggleGig = function () { window.__gig++; }; });
  await tapSel('#tc-gig'); await sim(3);
  ok('GIG chip = T (toggleGig)', await ev(() => window.__gig) >= 1);
  const mu0 = await ev(() => GAME.sound.muted);
  await tapSel('#tc-mute'); await sim(3);
  ok('MUTE chip toggles audio', await ev(() => GAME.sound.muted) !== mu0);
  await tapSel('#tc-mute'); await sim(3);

  console.log('== MAP chip, map taps, close');
  await tapSel('#tc-map'); await sim(2);
  ok('MAP opens the tactical map and hides the touch UI', await ev(() => GAME.mapOpen && !document.getElementById('map-overlay').hidden) && await ev(() => { GAME.touch.update(GAME, 0.016); return document.getElementById('touch-ui').hidden; }));
  const row = await center('#map-contracts .ct-row.on').catch(() => null);
  await ev(() => { window.__gps = 0; const u = GAME.updateRoute.bind(GAME); GAME.updateRoute = (f) => { window.__gps++; return u(f); }; });
  if (row) { await down(7, row.x, row.y); await up(7); }
  ok('tapping the next job in the list sets the GPS', !!row && await ev(() => window.__gps) >= 1, await ev(() => window.__gps));
  const cv = await p.locator('#fullMapCanvas').boundingBox();
  await down(7, cv.x + cv.width * 0.5, cv.y + cv.height * 0.4); await up(7); await p.waitForTimeout(100);
  ok('tapping the map sets a GPS waypoint', await ev(() => !!GAME.gps.wp), await ev(() => GAME.gps.wp));
  await tapSel('#btn-close-map'); await sim(2);
  ok('close button returns to the game with the touch UI', await ev(() => { GAME.touch.update(GAME, 0.016); return !GAME.mapOpen && !document.getElementById('touch-ui').hidden; }));

  console.log('== MENU chip: pause screen with touch actions');
  await ev(() => GAME.touch.update(GAME, 0.016));
  await tapSel('#tc-menu'); await sim(2);
  r = await ev(() => ({ open: GAME.controlsOpen, leg: document.getElementById('controls-legend').textContent.includes('Left joystick'), sub: document.getElementById('controls-sub').textContent, ui: (GAME.touch.update(GAME, 0.016), document.getElementById('touch-ui').hidden), fs: !document.getElementById('btn-fullscreen').hidden }));
  ok('MENU opens pause screen showing the TOUCH legend and hides the controls', r.open && r.leg && r.ui && /tap RESUME/.test(r.sub), r);
  await ev(() => { window.__un = 0; GAME.unstuckPlayer = function () { window.__un++; }; });
  await tapSel('#btn-unstuck');
  ok('UNSTUCK button works from the menu (and resumes)', await ev(() => window.__un) === 1 && await ev(() => !GAME.controlsOpen));
  await ev(() => GAME.touch.update(GAME, 0.016));
  await tapSel('#tc-menu'); await sim(1);
  await tapSel('#btn-touch-toggle2'); await sim(1);        // forced ON -> AUTO
  await tapSel('#btn-touch-toggle2'); await sim(1);        // AUTO -> OFF
  ok('menu toggle turns touch OFF and swaps to the keyboard legend', await ev(() => !GAME.touch.enabled && document.getElementById('controls-legend').textContent.includes('Handbrake drift (car)')));
  await tapSel('#btn-touch-toggle2');
  ok('…and back ON', await ev(() => GAME.touch.enabled));
  await tapSel('#btn-resume'); await sim(1);
  ok('resume works by tap', await ev(() => !GAME.controlsOpen));

  console.log('== touch OFF while playing: chip + keyboard-only');
  await p.keyboard.press('KeyJ'); await sim(1);
  await ev(() => GAME.touch.update(GAME, 0.016));
  ok('touch UI hidden when OFF, quick-switch pill shown', await ev(() => document.getElementById('touch-ui').hidden && !document.getElementById('touch-toggle-chip').hidden));
  await tapSel('#touch-toggle-chip'); await sim(1);
  ok('pill turns touch ON again', await ev(() => GAME.touch.enabled));

  console.log('== tank commander: FIRE pad drives the turret');
  await ev(() => { const g = GAME, pl = g.player, m = g.missions; if (pl.inVehicle) pl.exitVehicle(g); g.vehicles = []; g.bullets = []; m.beaconCool = 0; m.done = new Set(JOBS.slice(0, JOBS.findIndex((j) => j.id === 23)).map((j) => j.id)); m.advanceTrack(); pl.x = 3200; pl.y = 4000; });
  await sim(4);
  ok('mission 23 put the player in the tank', await ev(() => GAME.missions.active && GAME.missions.active.key === 'tankcmd' && GAME.player.inVehicle && GAME.player.inVehicle.specId === 'tank'));
  await ev(() => { const g = GAME; g.touch.update(g, 0.016); g.missions.army = []; window.__shells = 0; const fb = g.fireBullet.bind(g); g.fireBullet = (o) => { if (o.kind === 'grenade') window.__shells++; return fb(o); }; });
  const f2 = await center('#tc-fire');
  await down(6, f2.x, f2.y); await move(6, f2.x + 70, f2.y); await sim(100);
  r = await ev(() => { const tk = GAME.player.inVehicle; return { shells: window.__shells, tw: tk.turretWorld, aim: GAME.player.aim, dT: Math.abs(Math.atan2(Math.sin(tk.turretWorld - GAME.player.aim), Math.cos(tk.turretWorld - GAME.player.aim))) }; });
  ok('turret swings to the drag direction and the cannon fires', r.dT < 0.25 && r.shells >= 1, { shells: r.shells, dT: +r.dT.toFixed(2) });
  await up(6);
  ok('mission text shows touch wording', await ev(() => /FIRE pad|FIRE/.test(document.getElementById('hud-mission-obj').textContent) && !/LMB/.test(document.getElementById('hud-mission-obj').textContent)), await ev(() => document.getElementById('hud-mission-obj').textContent));

  console.log('== wording translation (kt)');
  const tr = await ev(() => [kt('[E] HACK TERMINAL'), kt('Hold [E] to hack data terminals'), kt('Tracking... [TAB] next contract.'), kt('Slide with SPACE + steering.'), kt('SUMMON YOUR CAR (Q)'), kt('Run the side gigs (T).'), kt('Summon your car with Q, then pull out.'), kt('SPACE = CYBER-DASH'), kt('GET IN A METROCAB (TAXI) OR ENFORCER (VIGILANTE) AND PRESS T')]);
  ok('translations', tr.join('|') === '[USE] HACK TERMINAL|Hold [USE] to hack data terminals|Tracking... [JOBS] next contract.|Slide with DRIFT + steering.|SUMMON YOUR CAR (VALET)|Run the side gigs (GIG).|Summon your car with VALET, then pull out.|DASH = CYBER-DASH|GET IN A METROCAB (TAXI) OR ENFORCER (VIGILANTE) AND TAP GIG', tr);
  await ev(() => { Input.touchOn = false; });
  ok('no translation when touch is off', await ev(() => kt('[E] ENTER')) === '[E] ENTER');
  await ev(() => { Input.touchOn = true; });

  console.log('== mouse + keyboard coexist (aim hand-off)');
  await ev(() => { const g = GAME, pl = g.player, m = g.missions; if (m.active) m.fail('t', g); if (pl.inVehicle) pl.exitVehicle(g); g.vehicles = []; pl.x = 2000; pl.y = 6650; Input.lastDevice = 'touch'; });
  await p.mouse.move(700, 300);
  ok('real mouse movement hands aiming back to the mouse', await ev(() => Input.lastDevice) === 'mouse');
  await down(1, 140, 700);
  ok('touch hands it back to touch', await ev(() => Input.lastDevice) === 'touch');
  await up(1);

  console.log('== safety: blur releases everything');
  const nc2 = await center('#tc-nitro'); await down(8, nc2.x, nc2.y); await sim(2);
  ok('NITRO key injected while held', await ev(() => Input.keys.has('ShiftLeft')));
  await ev(() => window.dispatchEvent(new Event('blur')));
  ok('blur clears injected keys and axes', await ev(() => !Input.keys.has('ShiftLeft') && Input.axisX === 0 && !GAME.touch.fp && !GAME.touch.mv));
  await up(8);

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no page errors');
  console.log(`\n${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail || errs.length ? 1 : 0);
})();
