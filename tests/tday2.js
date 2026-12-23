const { chromium } = require('playwright');
// node tday2.js tag hour weatherIdx x y yaw [vehicle]
(async () => {
  const [tag, hour, wx, X, Y, yaw, veh] = process.argv.slice(2);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  const errs = []; p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await p.goto(require('url').pathToFileURL(require('path').join(__dirname, '..', 'index.html')).href); await p.waitForFunction(() => window.GAME, null, { timeout: 60000 });
  await p.evaluate(([hour, wx]) => { const g = GAME; const h = +hour; g.tod.setMode(h > 5 && h < 19 ? 'day' : 'night', false); g.tod.t = h; g.tod.tween = false; g.tod.mode = 'auto'; g.tod.update = function () { this.compute(); }; g.weather.idx = +wx; g.weather.rain = [0, 0.45, 1][+wx]; g.weather.timer = 99999; }, [hour, wx]);
  await p.click('#btn-deploy'); await p.waitForTimeout(1200);
  await p.evaluate(([X, Y, yaw, veh]) => { const g = GAME, pl = g.player; pl.hurt = function () {}; g.missions.beaconCool = 99999; g.weather.timer = 99999; g.weather.rain = [0, 0.45, 1][g.weather.idx]; g.hud.setVisible(false); if (veh) { const c = new Vehicle(veh, +X, +Y, 0); g.vehicles.push(c); pl.x = c.x; pl.y = c.y; pl.enterVehicle(c, g); c.vx = 120; } else { pl.x = +X; pl.y = +Y; } g.cam.x = +X; g.cam.y = +Y; g.cam.yaw = +yaw; }, [X, Y, yaw, veh || '']);
  await p.waitForTimeout(2500);
  await p.screenshot({ path: tag + '.png' });
  console.log(errs.join('\n') || 'ok ' + tag); await b.close();
})();
