// which controls show up: device detection, following the input in use, manual override, pinch and tilt
const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').join(__dirname, '..', process.argv[2] || 'index.html')).href;
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? '  PASS ' : '  FAIL ') + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')); };
const UA = {
  ipadDesktopMode: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
};
(async () => {
  const b = await chromium.launch(), errs = [];
  // d: { ua, platform, points, coarse, w, h, touch, seed }
  const open = async (d) => {
    const ctx = await b.newContext({ viewport: { width: d.w || 1180, height: d.h || 820 }, hasTouch: !!d.touch, userAgent: d.ua });
    const p = await ctx.newPage(); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */ p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript((d) => {
      window.__realRaf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = () => 0;
      Object.defineProperty(navigator, 'platform', { get: () => d.platform });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => d.points });
      const mm = window.matchMedia.bind(window);
      window.matchMedia = (q) => q === '(pointer: coarse)' ? { matches: d.coarse, addEventListener() {}, addListener() {} } : mm(q);
      window.__pad = null; navigator.getGamepads = () => (window.__pad ? [window.__pad] : []);
      if (d.seed && !sessionStorage.seeded) { sessionStorage.seeded = 1; for (const k in d.seed) localStorage.setItem(k, d.seed[k]); }
    }, d);
    await p.goto(URL); await p.waitForFunction(() => window.GAME, null, { timeout: 90000 });
    const cdp = d.touch ? await ctx.newCDPSession(p) : null;
    const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    const sim = (n) => p.evaluate((n) => { const g = GAME; for (let i = 0; i < n; i++) { g.step(1 / 60); Input.endFrame(); } g.renderer.render = () => {}; g.touch.hudT = 0; g.lastDraw = 0; g.frame(performance.now()); }, n);
    const tapAt = async (x, y) => { await send('touchStart', [{ id: 5, x, y }]); await send('touchEnd', []); await sim(2); };
    const state = () => p.evaluate(() => ({ on: GAME.touch.enabled, pref: GAME.touch.pref, label: document.getElementById('btn-touch-toggle').textContent }));
    const deploy = async () => { if (d.touch) await p.tap('#btn-deploy'); else await p.click('#btn-deploy'); await sim(5); };
    return { ctx, p, send, sim, tapAt, state, deploy };
  };
  const IPAD = { ua: UA.ipadDesktopMode, platform: 'MacIntel', points: 5, coarse: true, touch: true };
  const MAC = { ua: UA.ipadDesktopMode, platform: 'MacIntel', points: 0, coarse: false, touch: false };
  const LAPTOP = { ua: UA.windows, platform: 'Win32', points: 10, coarse: false, touch: true };

  console.log('== first guess, before anything is touched');
  for (const [name, d, want] of [
    ['iPad (says it is a Mac)', IPAD, true],
    ['iPad with a trackpad attached', { ...IPAD, coarse: false }, true],
    ['iPhone', { ua: UA.iphone, platform: 'iPhone', points: 5, coarse: true, touch: true, w: 844, h: 390 }, true],
    ['Android phone', { ua: UA.android, platform: 'Linux armv8l', points: 5, coarse: true, touch: true, w: 390, h: 844 }, true],
    ['Windows tablet', { ua: UA.windows, platform: 'Win32', points: 10, coarse: true, touch: true }, true],
    ['Mac', MAC, false],
    ['Windows PC', { ua: UA.windows, platform: 'Win32', points: 0, coarse: false, touch: false }, false],
    ['Windows touchscreen laptop', LAPTOP, false]]) {
    const o = await open(d), s = await o.state();
    ok(name + ' starts ' + (want ? 'with touch controls' : 'on keyboard + mouse'), s.on === want && s.pref === null && s.label.includes('AUTO · ' + (want ? 'ON' : 'OFF')), s);
    await o.ctx.close();
  }

  console.log('== touchscreen laptop follows what is used');
  { const o = await open(LAPTOP); await o.deploy();
    await o.tapAt(600, 300); ok('touching the game brings up touch controls', (await o.state()).on);
    await o.p.keyboard.press('ArrowUp'); await o.sim(2); ok('a driving key hides them', !(await o.state()).on);
    await o.tapAt(600, 300); ok('a swipe right after typing keeps the keyboard layout', !(await o.state()).on);
    await o.p.waitForTimeout(2700); await o.tapAt(600, 300); ok('a touch later brings them back', (await o.state()).on);
    await o.p.keyboard.press('F5').catch(() => {}); await o.p.waitForFunction(() => window.GAME, null, { timeout: 90000 });
    await o.ctx.close(); }

  console.log('== iPad with a keyboard, trackpad or controller');
  { const o = await open(IPAD); await o.deploy();
    await o.p.keyboard.press('KeyW'); await o.sim(2); ok('keyboard hides the touch buttons', !(await o.state()).on);
    await o.p.waitForTimeout(2700); await o.tapAt(600, 300); ok('touching the screen brings them back', (await o.state()).on);
    await o.p.mouse.click(600, 300); await o.sim(2); ok('clicking into the game with a trackpad hides them', !(await o.state()).on);
    await o.tapAt(600, 300);
    await o.p.evaluate(() => { window.__pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 7, value: i === 7 ? 1 : 0 })) }; });
    await o.sim(3); ok('a game controller hides them', !(await o.state()).on);
    await o.p.evaluate(() => { window.__pad = null; }); await o.sim(2); await o.tapAt(600, 300); ok('and a touch brings them back', (await o.state()).on);
    await o.p.evaluate(() => GAME.cheats.open()); await o.sim(2);
    const box = o.p.locator('#cheat-input');
    if (await box.count() && await box.isVisible()) { await box.focus(); await o.p.keyboard.type('WASDE'); await o.sim(2); ok('typing a cheat does not switch controls', (await o.state()).on); }
    else ok('cheat box found', false);
    await o.ctx.close(); }

  console.log('== manual override');
  { const o = await open(IPAD);
    await o.p.tap('#btn-touch-toggle'); let s = await o.state(); ok('one press turns touch OFF and holds it', !s.on && s.pref === '0', s);
    await o.tapAt(5, 5); ok('touching does not override the choice', !(await o.state()).on);
    await o.p.tap('#btn-touch-toggle'); s = await o.state(); ok('next press holds it ON', s.on && s.pref === '1', s);
    await o.p.keyboard.press('KeyW'); ok('a key does not override the choice', (await o.state()).on);
    await o.p.tap('#btn-touch-toggle'); s = await o.state(); ok('third press returns to AUTO', s.on && s.pref === null, s);
    await o.ctx.close(); }
  { const o = await open(LAPTOP); await o.p.click('#btn-deploy'); await o.sim(5);
    await o.p.tap('#touch-toggle-chip'); await o.sim(2); const s = await o.state(); ok('the OFF pill turns touch on in one tap', s.on && s.pref === '1', s);
    await o.ctx.close(); }

  console.log('== a saved accidental tap from the older version no longer hides the pedals');
  { const o = await open({ ...IPAD, seed: { neon_touch_drive: 'stick', neon_touch_ui: '0' } }); await o.deploy();
    await o.p.evaluate(() => { const g = GAME, pl = g.player, v = new Vehicle('muscle', pl.x + 30, pl.y, 0); g.vehicles.push(v); pl.enterVehicle(v, g); }); await o.sim(5);
    ok('touch is on and the pedals show in a car', await o.p.evaluate(() => GAME.touch.enabled && document.getElementById('tc-gas').getBoundingClientRect().width > 0));
    await o.ctx.close(); }

  console.log('== looking around with fingers');
  for (const [name, W, H] of [['iPad landscape', 1180, 820], ['iPad portrait', 820, 1180], ['phone landscape', 844, 390]]) {
    const o = await open({ ...IPAD, w: W, h: H }); await o.deploy(); await o.sim(10);
    const pinch = async (grow) => {
      await o.p.evaluate(() => { GAME.cam.zoom = 1; });
      const pts = (k) => [{ id: 1, x: W * 0.5 - W * 0.09 * k, y: H * 0.5 }, { id: 2, x: W * 0.5 + W * 0.09 * k, y: H * 0.5 }];
      await o.send('touchStart', [pts(1)[0]]); await o.send('touchStart', pts(1));
      for (let i = 1; i <= 8; i++) { await o.send('touchMove', pts(1 + (grow - 1) * i / 8)); await o.sim(2); }
      await o.send('touchEnd', []); await o.sim(5);
      return o.p.evaluate(() => +GAME.cam.zoom.toFixed(2));
    };
    const inZ = await pinch(2), outZ = await pinch(0.5);
    ok(name + ': pinch in the middle zooms both ways (on foot)', inZ < 0.7 && outZ > 1.5, { apart: inZ, together: outZ });
    const before = await o.p.evaluate(() => GAME.cam.pitch || 0);
    await o.send('touchStart', [{ id: 3, x: W * 0.6, y: H * 0.3 }]);
    for (let i = 1; i <= 8; i++) { await o.send('touchMove', [{ id: 3, x: W * 0.6, y: H * 0.3 + i * 14 }]); await o.sim(1); }
    await o.send('touchEnd', []); await o.sim(3);
    const after = await o.p.evaluate(() => GAME.cam.pitch || 0);
    ok(name + ': dragging up / down tilts the view', after - before > 0.1, { before, after: +after.toFixed(2) });
    await o.ctx.close();
  }
  ok('no page errors', errs.length === 0, errs.slice(0, 3));
  console.log('RESULT ' + pass + ' passed, ' + fail + ' failed');
  await b.close(); process.exit(fail ? 1 : 0);
})();
