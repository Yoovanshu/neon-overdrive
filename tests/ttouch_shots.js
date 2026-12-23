const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1.5 });
  const p = await ctx.newPage(); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */ const errs = []; p.on('pageerror', e => errs.push(e.message));
  const cdp = await ctx.newCDPSession(p); const F = {};
  const send = (t) => cdp.send('Input.dispatchTouchEvent', { type: t, touchPoints: Object.entries(F).map(([id, q]) => ({ x: q.x, y: q.y, id: +id })) });
  const down = async (id, x, y) => { F[id] = { x, y }; await send('touchStart'); }, move = async (id, x, y) => { F[id] = { x, y }; await send('touchMove'); };
  const tap = async (sel) => { const bb = await p.locator(sel).boundingBox(); const q = { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 }; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...q, id: 99 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ ...q, id: 99 }] }); };
  await p.goto(require('url').pathToFileURL(require('path').join(__dirname, '..', 'index.html')).href); await p.waitForFunction(() => window.GAME, null, { timeout: 60000 }); await p.waitForTimeout(400);
  await tap('#btn-deploy'); await p.waitForTimeout(800);
  await p.evaluate(() => { const g = GAME, pl = g.player; pl.hurt = function () {}; g.missions.beaconCool = 99999; g.vehicles = []; const c = new Vehicle('supercar', 5400, 6437, 0); c.collideStatic = function(){}; g.vehicles.push(c); pl.x = c.x; pl.y = c.y; pl.enterVehicle(c, g); c.vx = 420; g.cam.x = c.x; g.cam.y = c.y; window.__c = c; });
  // drive: stick up-left, drift held
  await down(1, 150, 690); await move(1, 105, 625);
  const d = await p.locator('#tc-drift').boundingBox(); await down(3, d.x + d.width / 2, d.y + d.height / 2);
  await p.waitForTimeout(3500);
  await p.screenshot({ path: 'zt_drive.png' });
  F[1] && delete F[1]; F[3] && delete F[3]; await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  // on foot with aim reticle
  await p.evaluate(() => { const g = GAME, pl = g.player; pl.exitVehicle(g); pl.x = 5400; pl.y = 6500; pl.cur = 1; const cop = new FootCop(5640, 6420, false); g.footCops.push(cop); });
  await p.waitForTimeout(800);
  const f = await p.locator('#tc-fire').boundingBox(); const fc = { x: f.x + f.width / 2, y: f.y + f.height / 2 };
  await down(6, fc.x, fc.y); await move(6, fc.x + 50, fc.y - 30);
  await p.waitForTimeout(1500);
  await p.screenshot({ path: 'zt_aim.png' });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await p.waitForTimeout(300);
  await tap('#tc-menu'); await p.waitForTimeout(500); await p.screenshot({ path: 'zt_menu.png' });
  await tap('#btn-resume'); await p.waitForTimeout(300);
  await tap('#tc-map'); await p.waitForTimeout(600); await p.screenshot({ path: 'zt_map.png' });
  console.log(errs.join('\n') || 'no errors'); await b.close();
})();
