const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(require('url').pathToFileURL(require('path').join(__dirname, '..', 'index.html')).href); await p.waitForFunction(() => window.GAME);
  await p.evaluate(() => { GAME.quality.setMode('high'); localStorage.setItem('neon_save_v1', JSON.stringify({ v: 1, cash: 48210, owned: [true, true, true, true, false], ammo: [null, null, 120, 3, 0], cur: 2, done: [1, 2, 3, 6, 7, 8, 9, 17], tracked: 4, shards: [0, 4, 9, 12, 20, 25, 29], stats: { time: 5432, distCar: 812000, distFoot: 61000, topKmh: 231, bestDrift: 5120, jacked: 37, copsDown: 22, wrecked: 41, deaths: 6, maxWanted: 5, earned: 61200 }, tips: { start: 1, drive: 1, wanted: 1, shard: 1, map: 1, time: 1 }, pos: { x: 4000, y: 3300 } })); });
  await p.reload(); await p.waitForFunction(() => window.GAME); await p.waitForTimeout(1200);
  await p.screenshot({ path: 'zs_title.png' });
  await p.click('#btn-deploy'); await p.waitForTimeout(800);
  await p.evaluate(() => { const g = GAME, pl = g.player; pl.hurt = function () {}; g.missions.beaconCool = 99999; const s = g.shards.list.find(s => !g.shards.got.has(s.id)); window.__s = s; const n = g.world.getNearestRoadNode(s.x, s.y); const dx = s.x - n.x, dy = s.y - n.y, l = Math.hypot(dx, dy) || 1; pl.x = s.x - dx / l * 110; pl.y = s.y - dy / l * 110; g.cam.x = pl.x; g.cam.y = pl.y; g.cam.yaw = Math.atan2(dy, dx); });
  await p.waitForTimeout(2000); await p.screenshot({ path: 'zs_shard.png' });
  await p.evaluate(() => { const g = GAME, pl = g.player; const c = new Vehicle('muscle', 4000, 3237, 0); g.vehicles.push(c); pl.x = c.x; pl.y = c.y; pl.enterVehicle(c, g); g.cam.x = c.x; g.cam.y = c.y; Input.keys = new Set(['ArrowUp']); g.missions.start(CONTRACTS[3], g); g.time += 151; g.missions.complete(g); });
  await p.waitForTimeout(900); await p.screenshot({ path: 'zs_result.png' });
  await p.evaluate(() => { Input.keys = new Set(); GAME.showStats(true); }); await p.waitForTimeout(400); await p.screenshot({ path: 'zs_stats.png' });
  console.log(errs.join('\n') || 'no errors'); await b.close();
})();
