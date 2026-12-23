// can a cautious driver win the first job from the new starting spot?  and does TRY AGAIN ever park inside a wall?
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 640, height: 400 } }); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  await p.addInitScript(() => { window.requestAnimationFrame = () => 0; let sd = 9; Math.random = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }; });
  await p.goto('file://' + path.resolve(process.argv[2] || require('path').join(__dirname, '..', 'index.html'))); await p.waitForFunction(() => window.GAME, null, { timeout: 90000 });
  const drive = (skill) => p.evaluate((skill) => {
    localStorage.clear(); const g = GAME; g.renderer.render = () => {}; g.weather.update = () => {}; g.startGame(); g.state = 'playing';
    const pl = g.player, v = pl.personalCar; pl.enterVehicle(v, g); pl.hp = 1e9;
    const real = pl.update, log = []; let path = null, pi = 0, key = -1;
    pl.update = function (dt, G) {
      const M = G.missions; if (!M.active) return;
      const cp = M.ringCps[M.cpIdx]; if (!cp) return;
      if (key !== M.cpIdx || !path || pi >= path.length) { key = M.cpIdx; const n0 = G.world.getNearestRoadNode(v.x, v.y), n1 = G.world.getNearestRoadNode(cp.x, cp.y); path = findRoadPath(G.world.roadNodes, n0.id, n1.id); pi = path.length > 1 && Math.hypot(path[0].x - v.x, path[0].y - v.y) < 60 ? 1 : 0; path = path.concat([{ x: cp.x, y: cp.y }]); if (M.cpIdx === 0 && v.y > 6440) { path = [{ x: 1248, y: 6437 }].concat(path.slice(pi)); pi = 0; } }
      const wp = path[Math.min(pi, path.length - 1)]; if (Math.hypot(wp.x - v.x, wp.y - v.y) < (M.cpIdx === 0 && wp.y === 6437 ? 40 : 100) && pi < path.length - 1) pi++;
      const w2 = path[Math.min(pi, path.length - 1)];
      let ts = 600 * skill; ts = AI.cornerLimit(v, w2, path[pi + 1], Math.hypot(w2.x - v.x, w2.y - v.y), ts);
      v.parkBrake = false; AI.drive(v, dt, G, w2.x, w2.y, ts, { gain: 2.8 }); this.x = v.x; this.y = v.y;
      this.win = (this.win || 0) + dt; if (this.win > 2.5) { this.win = 0; if (this.lx !== undefined && Math.hypot(v.x - this.lx, v.y - this.ly) < 120) { G.recoverVehicle(v, { x: wp.x, y: wp.y }); path = null; this.recovered = (this.recovered || 0) + 1; } this.lx = v.x; this.ly = v.y; }
    };
    g.missions.start(CONTRACTS[16], g); let t = 0, low = 1e9, done = false, why = '';
    const toast = g.toast.bind(g); g.toast = (s) => { if (/FAILED/.test(s)) why = s; toast(s); };
    for (let i = 0; i < 60 * 240; i++) { g.step(1 / 60); Input.endFrame(); t += 1 / 60; v.hp = v.maxHp;
      if (i % 600 === 0) log.push([Math.round(v.x), Math.round(v.y), Math.round(v.speed), v.throttle, v.brake, g.missions.stage]); if (g.missions.active) low = Math.min(low, g.missions.t); else { done = g.missions.done.has(17); break; } }
    pl.update = real; g.toast = toast;
    return { skill, done, secs: Math.round(t), lowestClock: Math.round(low), drops: g.missions.cpIdx, why, recovered: pl.recovered || 0 };
  }, skill);
  for (const s of [0.45, 0.6]) console.log(JSON.stringify(await drive(s)));
  const walls = await p.evaluate(() => {
    const g = GAME, out = []; g.startGame(); g.state = 'playing';
    for (const j of JOBS) {
      g.missions.cleanup(g); g.missions.active = null; if (g.player.inVehicle) g.player.exitVehicle(g); g.player.dead = false; g.state = 'playing';
      g.missions.done = new Set(JOBS.slice(0, j.n - 1).map((x) => x.id)); g.story.fails[j.id] = 1; g.police.lockWanted = 0; g.police.reset(g);
      if (!g.story.retry()) { out.push([j.id, 'no retry']); continue; }
      const bc = g.story.beacon(j.id), v = g.player.inVehicle || g.player.personalCar;
      const spot = v.tag === 'tankcmd' ? v : v;
      const inWall = [...g.world.spatial.queryRect(spot.x - 8, spot.y - 8, 16, 16)].some((o) => !o.trunk && spot.x + 8 > o.x && spot.x - 8 < o.x + o.w && spot.y + 8 > o.y && spot.y - 8 < o.y + o.h);
      if (inWall || !g.missions.active) out.push([j.id, inWall ? 'in wall' : 'not started']);
    }
    return out;
  });
  console.log('retry problems: ' + JSON.stringify(walls));
  await b.close();
})();
