const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const shots = {};
  for (const [name, url] of [['old', 'file://' + process.cwd() + '/index_pre_day.html'], ['new', 'file://' + process.cwd() + '/index_new.html']]) {
    const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 960, height: 540 } }); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(url); await p.waitForFunction(() => window.GAME, null, { timeout: 60000 });
    for (const [tag, X, Y, yaw, wx] of [['clear', 4000, 3237, 0, 0], ['drizzle', 6000, 6437, 0, 1]]) {
      await p.evaluate(([wx]) => { const g = GAME; if (g.tod) { g.tod.setMode('night', false); g.tod.t = 0; g.tod.tween = false; } g.weather.idx = wx; g.weather.rain = [0, 0.45][wx]; g.weather.timer = 99999; }, [wx]);
      if (tag === 'clear') { await p.click('#btn-deploy'); await p.waitForTimeout(800); }
      await p.evaluate(([X, Y, yaw, wx]) => { const g = GAME, pl = g.player; pl.hurt = function () {}; g.missions.beaconCool = 99999; g.weather.timer = 99999; g.weather.idx = wx; g.weather.rain = [0, 0.45][wx]; g.hud.setVisible(false); g.vehicles = []; g.peds = []; const c = new Vehicle('supercar', X, Y, 0); g.vehicles.push(c); pl.x = X; pl.y = Y; pl.enterVehicle(c, g); g.cam.x = X; g.cam.y = Y; g.cam.yaw = yaw; g.timeScale = 0; g.time = 123.4; g.traffic.update = () => {}; g.police.update = () => {}; g.step = () => {}; }, [X, Y, yaw, wx]);
      await p.waitForTimeout(1200);
      const data = await p.evaluate(() => { const g = GAME; g.time = 123.4; g.renderer.render(g); const c = g.renderer.canvas, tmp = document.createElement('canvas'); tmp.width = 480; tmp.height = 270; const t = tmp.getContext('2d'); t.drawImage(c, 0, 0, 480, 270); return Array.from(t.getImageData(0, 0, 480, 270).data); });
      shots[name + '_' + tag] = data;
    }
    console.log(name, errs.join(';') || 'no errors'); await b.close();
  }
  for (const tag of ['clear', 'drizzle']) {
    const a = shots['old_' + tag], b = shots['new_' + tag]; let sum = 0, mx = 0, big = 0, n = a.length / 4;
    for (let i = 0; i < a.length; i += 4) { const d = (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3; sum += d; if (d > mx) mx = d; if (d > 12) big++; }
    console.log(tag, 'mean abs diff', (sum / n).toFixed(3), 'max', mx.toFixed(0), 'pixels>12:', (big / n * 100).toFixed(2) + '%');
  }
})();
