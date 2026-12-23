// collision sounds: each tier renders clean (no NaN, no clipping), differs in size, and the game fires them. node tcrash.js
const { chromium } = require('playwright'); const fs = require('fs');
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; console.log(c ? '  PASS' : '  FAIL', n, x !== undefined ? JSON.stringify(x) : ''); };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); const p = await b.newPage(); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(require('url').pathToFileURL(require('path').join(__dirname, '..', 'index.html')).href); await p.waitForFunction(() => window.GAME, null, { timeout: 90000 });
  const r = await p.evaluate(() => {
    const out = { tiers: {}, ms: 0 }, sr = 48000, t0 = performance.now();
    const stats = (d) => { let pk = 0, e = 0, late = 0, bad = 0; for (let i = 0; i < d.length; i++) { const v = d[i]; if (!isFinite(v)) bad++; pk = Math.max(pk, Math.abs(v)); e += v * v; if (i > d.length * 0.5) late += v * v; } return { sec: +(d.length / sr).toFixed(2), pk: +pk.toFixed(3), energy: Math.round(e), tail: +(late / e).toFixed(4), bad, end: +Math.abs(d[d.length - 1]).toFixed(4) }; };
    for (const tier of ['bump', 'crash', 'smash']) for (const kind of ['wall', 'car']) out.tiers[tier + ' ' + kind] = stats(synthCrash(sr, tier, kind, 11));
    const s = synthScrape(sr, 5); out.scrape = stats(s); out.seam = +Math.abs(s[s.length - 1] - s[0]).toFixed(3);
    let jump = 0; for (let i = 1; i < s.length; i++) jump += Math.abs(s[i] - s[i - 1]); out.meanStep = +(jump / s.length).toFixed(3);
    out.ms = Math.round(performance.now() - t0);
    return out;
  });
  const T = r.tiers, all = Object.values(T).concat(r.scrape);
  ok('every crash sound is finite, loud but unclipped, and ends in silence', all.every((o) => o.bad === 0 && o.pk <= 0.95 && o.pk > 0.5) && Object.values(T).every((o) => o.end < 0.01), T);
  ok('a tap is short, a crash longer, a smash longest and biggest', T['bump car'].sec < T['crash car'].sec && T['crash car'].sec < T['smash car'].sec && T['bump car'].energy < T['crash car'].energy && T['crash car'].energy < T['smash car'].energy);
  ok('impacts die away quickly (nothing left ringing)', Object.values(T).every((o) => o.tail < 0.03));
  ok('the scraping loop has no click at the join', r.seam < r.meanStep * 6 + 0.05, { seam: r.seam, typicalStep: r.meanStep });
  ok('building all of them is cheap', r.ms < 700, r.ms + ' ms for one variant of each');

  const g = await p.evaluate(() => {
    const g = GAME; g.startFromTitle(); g.renderer.render = () => {}; g.sound.unlock(); g.traffic.update = () => {}; g.police.update = () => {}; g.missions.beaconCool = 1e9; g.player.hurt = () => {};
    const log = []; const real = g.sound.impact.bind(g.sound); g.sound.impact = (m, x, y, k) => { log.push([+m.toFixed(2), k]); real(m, x, y, k); };
    const step = (n) => { for (let i = 0; i < n; i++) { g.step(1 / 60); Input.endFrame(); } };
    const hit = (speed, other) => { g.vehicles = []; log.length = 0; g.sound.lastCrash = -1; g.player.x = 3650; g.player.y = 3180; g.cam.x = 3650; g.cam.y = 3200;
      if (other) { const a = new Vehicle('sedan', 3600, 3237, 0), c = new Vehicle('sedan', 3600 + VEHICLES.sedan.width + 1, 3237, 0); a.vx = speed; a.invuln = c.invuln = 9; g.vehicles.push(a, c); }
      else { const a = new Vehicle('sedan', 3700, 3268 - VEHICLES.sedan.width / 2 - 1, Math.PI / 2); a.vy = speed; a.invuln = 9; g.vehicles.push(a); }
      step(20); return log.slice(0, 3); };
    const res = { carTap: hit(80, true), carSmash: hit(520, true), wallTap: hit(55, false), wallSmash: hit(520, false) };
    // grinding along a wall in your own car
    g.vehicles = []; const c = new Vehicle('sedan', 3700, 3250, 0.1); c.invuln = 9; g.vehicles.push(c); g.player.x = c.x; g.player.y = c.y; g.player.enterVehicle(c, g); c.vx = 320; c.vy = 40; c.throttle = 1;
    Input.keys.add('ArrowUp'); let peak = 0, on = 0; for (let i = 0; i < 90; i++) { c.steer = 0.2; g.step(1 / 60); Input.endFrame(); if (g.sound.scr) { on++; peak = Math.max(peak, c.scrape || 0); } } Input.keys.clear();
    res.scrape = { framesOn: on, peak: +peak.toFixed(2) };
    g.player.exitVehicle(g); step(90); res.scrapeStops = !g.sound.scr || g.sound.ctx.state !== 'running';
    res.state = g.sound.ctx.state;
    return res;
  });
  ok('gentle taps are now heard, against cars and walls', g.carTap.length > 0 && g.carTap[0][0] < 0.2 && g.carTap[0][1] === 'car' && g.wallTap.length > 0 && g.wallTap[0][0] < 0.2 && g.wallTap[0][1] === 'wall', { carTap: g.carTap, wallTap: g.wallTap });
  ok('a fast hit plays the full smash', g.carSmash.some((h) => h[0] > 0.55 && h[1] === 'car') && g.wallSmash.some((h) => h[0] > 0.55 && h[1] === 'wall'), { car: g.carSmash, wall: g.wallSmash });
  ok('scraping along a wall plays the grinding loop', g.scrape.framesOn > 10, g.scrape);
  ok('no page errors', errs.length === 0, errs.slice(0, 3));
  console.log(`\nRESULT ${pass} passed, ${fail} failed`);
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
