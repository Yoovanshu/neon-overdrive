// only a few officers shoot at once, more as the stars go up; none below two stars
const { chromium } = require('playwright'); const path = require('path');
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 640, height: 400 } }); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(() => { window.requestAnimationFrame = () => 0; let sd = 7; Math.random = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }; });
  await p.goto('file://' + path.resolve(process.argv[2] || require('path').join(__dirname, '..', 'index.html'))); await p.waitForFunction(() => window.GAME, null, { timeout: 90000 });
  const run = (stars, army) => p.evaluate(([stars, army]) => {
    localStorage.clear(); const g = GAME; g.renderer.render = () => {}; g.startFromTitle(); g.state = 'playing'; g.weather.update = () => {}; g.missions.beaconCool = 1e9;
    g.police.update = () => {}; g.police.wantedLevel = stars; g.spawner && (g.spawner.update = () => {});
    const pl = g.player; pl.resetBody(2400, 3237); pl.hurt = () => {}; g.footCops.length = 0; g.vehicles.length = 0;
    for (let i = 0; i < 8; i++) { const c = new FootCop(2400 + 130 + (i % 4) * 30, 3237 - 20 + Math.floor(i / 4) * 40, stars >= 3); if (army) c.makeArmy('rifle'); g.footCops.push(c); }
    let shots = 0, peak = 0, first = -1, bursts = 0, prev = new Set(); const fire = g.fireBullet;
    let t = 0; g.fireBullet = function () { shots++; if (first < 0) first = t; };
    for (let i = 0; i < 60 * 20; i++) {
      t = i / 60; g.time += 1 / 60; for (const c of g.footCops) c.update(1 / 60, g);
      const now = g.footCops.filter((c) => c.shots > 0); peak = Math.max(peak, now.length);
      for (const c of now) if (!prev.has(c)) bursts++; prev = new Set(now);
    }
    g.fireBullet = fire; delete g.fireBullet; delete g.police.update;
    return { shots, peak, bursts, first: +first.toFixed(2) };
  }, [stars, army]);
  const r = {};
  for (const s of [0, 1, 2, 3, 4, 5]) r[s] = await run(s, false);
  r.army = await run(0, true);
  console.log(JSON.stringify(r));
  ok('nobody shoots at 0 or 1 star, even SWAT', r[0].shots === 0 && r[1].shots === 0, [r[0].shots, r[1].shots]);
  ok('at 2 stars only one officer shoots at a time', r[2].peak === 1 && r[2].shots > 0, r[2]);
  ok('at 2 stars there is time to react (over a second before the first shot)', r[2].first >= 1.2, r[2].first);
  ok('at 3 stars at most two shoot together', r[3].peak <= 2, r[3]);
  ok('at 4 and 5 stars the limit is three and four', r[4].peak <= 3 && r[5].peak <= 4, [r[4].peak, r[5].peak]);
  ok('fire still gets heavier with each star', r[2].shots < r[3].shots && r[3].shots < r[4].shots && r[4].shots < r[5].shots, [r[2].shots, r[3].shots, r[4].shots, r[5].shots]);
  ok('army squads are limited to three at once', r.army.peak <= 3 && r.army.shots > 0, r.army);
  const hp = await p.evaluate(() => ({ sedan: VEHICLES.sedan.maxHp, police: VEHICLES.enforcer.maxHp, bike: VEHICLES.kitsune.maxHp, tank: VEHICLES.tank.maxHp, apc: VEHICLES.apc.maxHp }));
  ok('road vehicles have more health, army ones are unchanged', hp.sedan === 147 && hp.police === 203 && hp.bike === 84 && hp.tank === 900 && hp.apc === 420, hp);
  ok('no errors', !errs.length, errs.slice(0, 3));
  console.log('RESULT ' + pass + ' passed, ' + fail + ' failed');
  await b.close(); process.exit(fail ? 1 : 0);
})();
