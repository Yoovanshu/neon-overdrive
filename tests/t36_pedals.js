// touch driving pedals: layout on every screen size, real multi-finger driving, joystick switch, layout editor
const { chromium } = require('playwright');
const served = require('./served');
const SIZES = [['ipad-land-11', 1194, 834], ['ipad-9.7-land', 1024, 768], ['ipad-pro-12.9-land', 1366, 1024], ['ipad-port-11', 834, 1194], ['ipad-mini-port', 744, 1133], ['phone-land', 844, 390], ['phone-port', 390, 844]];
const URL = require('url').pathToFileURL(require('path').join(__dirname, '..', 'index.html')).href;
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? '  PASS ' : '  FAIL ') + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')); };
(async () => {
  const b = await chromium.launch();
  const open = async (W, H) => {
    const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const p = await ctx.newPage(); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */ const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript(() => { window.__realRaf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = () => 0; });
    await p.goto(await served(p, URL)); await p.waitForFunction(() => window.GAME, null, { timeout: 90000 });
    const cdp = await ctx.newCDPSession(p), fingers = {};
    const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: Object.entries(fingers).map(([id, pt]) => ({ x: pt.x, y: pt.y, id: +id })) });
    const t = {
      down: async (id, pt) => { fingers[id] = pt; await send('touchStart'); }, move: async (id, pt) => { fingers[id] = pt; await send('touchMove'); },
      up: async (id) => { const pt = fingers[id]; if (!pt) return; delete fingers[id]; await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: pt.x, y: pt.y, id: +id }] }); },
      center: async (sel) => { const bx = await p.locator(sel).boundingBox(); return { x: bx.x + bx.width / 2, y: bx.y + bx.height / 2 }; }
    };
    t.tap = async (sel) => { await t.down(9, await t.center(sel)); await t.up(9); };
    // n simulation steps, then one real frame so the touch UI and HUD catch up
    const sim = (n) => p.evaluate((n) => { const g = GAME; for (let i = 0; i < n; i++) { g.step(1 / 60); Input.endFrame(); } g.renderer.render = () => {}; g.touch.hudT = 0; g.lastDraw = 0; g.frame(performance.now()); g.lastDraw = 0; g.frame(performance.now() + 20); }, n);
    const enter = () => p.evaluate(() => { const g = GAME, pl = g.player; g.world.spatial.queryRect = () => new Set(); g.world.props.all.forEach((o) => { o.alive = false; }); g.traffic.update = () => {}; g.vehicles = []; g.peds = []; pl.hurt = () => {};
      const v = new Vehicle('muscle', 7000, 7000, 0); g.vehicles.push(v); pl.x = v.x; pl.y = v.y; pl.enterVehicle(v, g); });
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForFunction(() => window.GAME, null, { timeout: 90000 });
    return { ctx, p, t, sim, enter, errs };
  };
  const car = (p) => p.evaluate(() => { const v = GAME.player.inVehicle; return { sp: Math.round(v.forwardSpeed || 0), a: +(v.angle * 180 / Math.PI).toFixed(1), thr: +v.throttle.toFixed(2), brk: +v.brake.toFixed(2) }; });
  const shown = (p) => p.evaluate(() => { const vis = (id) => { const e = document.getElementById(id); return !!e && e.getBoundingClientRect().width > 0; }; return { stick: vis('tc-stick'), gas: vis('tc-gas'), brake: vis('tc-brake'), left: vis('tc-steerL'), right: vis('tc-steerR') }; });

  console.log('== layout while driving, every screen size');
  for (const [name, W, H] of SIZES) {
    const { ctx, p, t, sim, enter, errs } = await open(W, H);
    await t.tap('#btn-deploy'); await sim(5); await enter(); await sim(30); await sim(1);     // second pass: the menu column re-measures the HUD
    const res = await p.evaluate(() => {
      const R = (el) => el.getBoundingClientRect();
      const ctl = {}; for (const el of document.querySelectorAll('#touch-ui .tc-btn, #tc-fire, #tc-stick')) if (R(el).width) ctl[el.id] = R(el);
      const hud = {}; for (const id of ['hud-top-left', 'hud-top-right', 'hud-bottom-left', 'hud-bottom-right', 'hud-veh']) { const e = document.getElementById(id); if (e && !e.hidden && R(e).width) hud[id] = R(e); }
      const ov = (a, b) => !(a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1);
      const issues = [], ks = Object.keys(ctl);
      for (const k of ks) { const r = ctl[k]; if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) issues.push('OFFSCREEN ' + k); }
      for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) if (ov(ctl[ks[i]], ctl[ks[j]])) issues.push(ks[i] + ' x ' + ks[j]);
      for (const [h, hr] of Object.entries(hud)) for (const k of ks) if (ov(hr, ctl[k])) issues.push(h + ' x ' + k);
      return { issues, n: ks.length };
    });
    ok(name + ': pedals shown, nothing overlapping or off screen', (await shown(p)).gas && res.issues.length === 0 && !errs.length, res.issues.concat(errs).slice(0, 6));
    await p.evaluate(() => { const g = GAME; g.renderer.render = Object.getPrototypeOf(g.renderer).render; for (let i = 0; i < 4; i++) g.renderer.render(g); });
    await p.screenshot({ path: `snd/pedals_${name}.png` });
    await ctx.close();
  }

  console.log('== driving with fingers (iPad)');
  const { ctx, p, t, sim, enter, errs } = await open(1194, 834);
  await t.tap('#btn-deploy'); await sim(5);
  ok('on foot: joystick, no pedals', await shown(p).then((s) => s.stick && !s.gas && !s.left), await shown(p));
  await enter(); await sim(5);
  ok('in a car: pedals, no joystick', await shown(p).then((s) => !s.stick && s.gas && s.brake && s.left && s.right), await shown(p));
  const L = await t.center('#tc-steerL'), R = await t.center('#tc-steerR'), G = await t.center('#tc-gas'), B = await t.center('#tc-brake');
  await t.down(1, G); await sim(90); const c1 = await car(p);
  ok('GAS accelerates', c1.thr === 1 && c1.sp > 100, c1);
  await t.down(2, R); await sim(30); const c2 = await car(p);
  ok('GAS + right together: turns right while accelerating', c2.a > c1.a + 8 && c2.sp > c1.sp, { before: c1, after: c2 });
  await t.move(2, L); await p.waitForFunction(() => Input.keys.has('ArrowLeft') && !Input.keys.has('ArrowRight'), null, { polling: 30, timeout: 8000 }); await sim(60); const c3 = await car(p);
  ok('thumb slides from right to left without lifting', c3.a < c2.a - 3, { right: c2.a, left: c3.a, keys: await p.evaluate(() => [...Input.keys]) });
  await t.up(2); await p.waitForTimeout(120); await sim(20);
  ok('letting go of the arrow stops steering, gas stays', await p.evaluate(() => !Input.keys.has('ArrowLeft') && !Input.keys.has('ArrowRight') && Input.keys.has('ArrowUp')));
  await t.up(1); await p.waitForTimeout(120); await t.down(3, B); await sim(60); const c4 = await car(p);
  ok('BRAKE slows the car', c4.sp < c3.sp - 100, { from: c3.sp, to: c4.sp });
  await sim(240); const c5 = await car(p);
  ok('holding BRAKE then reverses', c5.sp < -30, c5);
  await t.up(3); await p.waitForTimeout(120); await sim(5);
  ok('all pedals released cleanly', await p.evaluate(() => !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].some((k) => Input.keys.has(k)) && !document.querySelector('.tc-btn.pedal.on')));
  await t.down(1, G); await sim(5); await p.evaluate(() => GAME.player.exitVehicle(GAME)); await sim(5); await p.waitForTimeout(120);
  ok('getting out with a foot on the gas does not leave the key stuck', await p.evaluate(() => !Input.keys.has('ArrowUp')) && (await shown(p)).stick);
  await t.up(1);

  console.log('== the three movement modes');
  await enter(); await sim(5);
  const chipName = () => p.evaluate(() => document.querySelector('#tc-drive b').textContent);
  ok('starts on ORIGINAL', await chipName() === 'ORIGINAL', await chipName());
  await t.tap('#tc-drive'); await sim(5);
  ok('next is PEDALS', await chipName() === 'PEDALS' && (await shown(p)).gas, await shown(p));
  await p.evaluate(() => GAME.player.exitVehicle(GAME)); await sim(5); await p.waitForTimeout(120);
  ok('PEDALS shows the four buttons on foot too', await shown(p).then((s) => s.gas && s.brake && !s.stick), await shown(p));
  ok('and labels them for walking', await p.evaluate(() => document.querySelector('#tc-gas small').textContent === 'FORWARD' && document.querySelector('#tc-brake small').textContent === 'BACK'));
  const pos = () => p.evaluate(() => ({ x: GAME.player.x, y: GAME.player.y }));
  const w0 = await pos(); await t.down(1, await t.center('#tc-gas')); await sim(60); await t.up(1); await p.waitForTimeout(120); await sim(30); const w1 = await pos();
  ok('the forward pedal walks', Math.hypot(w1.x - w0.x, w1.y - w0.y) > 60, { w0, w1 });
  await enter(); await sim(5);
  await t.tap('#tc-drive'); await sim(5);
  ok('then JOYSTICK', await chipName() === 'JOYSTICK' && await shown(p).then((s) => s.stick && !s.gas), await shown(p));
  await p.reload(); await p.waitForFunction(() => window.GAME, null, { timeout: 90000 });
  await t.tap('#btn-deploy'); await sim(5); await enter(); await sim(5);
  ok('the choice is remembered after a reload', await chipName() === 'JOYSTICK' && await shown(p).then((s) => s.stick && !s.gas));
  await t.tap('#tc-drive'); await sim(5);
  ok('and back to ORIGINAL, pedals in the car', await chipName() === 'ORIGINAL' && (await shown(p)).gas);

  console.log('== layout editor keeps a separate set for pedals');
  await p.evaluate(() => GAME.startLayoutEdit()); await sim(2);
  ok('editor opened in a car shows the pedal set', await shown(p).then((s) => s.gas && !s.stick));
  const g0 = await t.center('#tc-gas');
  await t.down(4, g0); await t.move(4, { x: g0.x - 40, y: g0.y - 260 }); await t.move(4, { x: g0.x - 60, y: g0.y - 300 }); await t.up(4); await sim(2);
  const g1 = await t.center('#tc-gas');
  ok('gas pedal can be dragged', Math.hypot(g1.x - g0.x, g1.y - g0.y) > 200, { g0, g1 });
  ok('saved under the pedal layout only', await p.evaluate(() => { const o = JSON.parse(localStorage.getItem('neon_touch_layout_v1')); return !!o.landP.gas && !o.land.gas; }));
  await p.click('.tc-editbar button.set'); await sim(2);
  ok('"Show joystick set" swaps the set being edited', await shown(p).then((s) => s.stick && !s.gas));
  await p.click('.tc-editbar button.set'); await sim(2);
  const g2 = await t.center('#tc-gas');
  ok('pedal keeps its moved spot after swapping back', Math.hypot(g2.x - g1.x, g2.y - g1.y) < 3, { g1, g2 });
  await p.click('.tc-editbar button.done'); await sim(5);
  ok('after Done the moved gas pedal still drives', await (async () => { const c = await t.center('#tc-gas'); await t.down(5, c); await sim(60); const s = await car(p); await t.up(5); return s.thr === 1; })());
  ok('no page errors', !errs.length, errs.slice(0, 3));
  await ctx.close(); await b.close();
  console.log(`RESULT ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
