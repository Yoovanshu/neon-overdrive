// breakable street objects: trees, lamp posts and furniture give way when a car hits them, and cost it some speed.
// run: node t33_break.js [path/to/index.html]
const { chromium } = require('playwright'); const path = require('path');
const URL = 'file://' + path.resolve(process.argv[2] || require('path').join(__dirname, '..', 'index.html'));
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) pass++; else fail++; console.log(cond ? '  PASS' : '  FAIL', name, extra !== undefined ? JSON.stringify(extra) : ''); };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 960, height: 600 } }); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/ReadPixels/.test(m.text())) errs.push(m.text()); });
  await p.addInitScript(() => { window.requestAnimationFrame = () => 0; let sd = 3; Math.random = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }; });
  await p.goto(URL); await p.waitForFunction(() => window.GAME, null, { timeout: 90000 });
  const ev = (f, a) => p.evaluate(f, a);
  await ev(() => { localStorage.clear(); const g = GAME; g.startFromTitle(); g.weather.rain = 0; g.weather.update = () => {};
    window.DT = 1 / 60;
    g.traffic.update = () => {}; g.police.update = () => {}; g.missions.beaconCool = 1e9;
    window.stepN = (n) => { for (let i = 0; i < n; i++) { g.step(DT); Input.endFrame(); } };
    // put a car `back` units short of an object, heading at it from the road side, at a given speed
    window.run = (prop, id, speed, opts) => {
      opts = opts || {}; g.world.props.reset(g); g.vehicles = []; g.peds.length = 0; g.animals.length = 0; g.particles.list.length = 0;
      // approach square-on from whichever side is clear
      let best = null;
      for (const a of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
        const back = opts.back || 70, x = prop.x - Math.cos(a) * back, y = prop.z - Math.sin(a) * back;
        let bad = g.world.isInWater(x, y);
        for (let d = 0; d <= back + 60 && !bad; d += 8) { const qx = x + Math.cos(a) * d, qy = y + Math.sin(a) * d; for (const s of g.world.spatial.queryRect(qx - 14, qy - 14, 28, 28)) if (s.type !== 'water' && !s.trunk && circleVsAABB(qx, qy, 15, s)) { bad = true; break; }
          for (const o of g.world.props.all) if (o !== prop && Math.hypot(o.x - qx, o.z - qy) < 24) { bad = true; break; } }
        if (!bad) { best = { a, x, y }; break; }
      }
      if (!best) return null;
      const v = new Vehicle(id || 'sedan', best.x, best.y, best.a); v.driver = 'player'; v.ai = null; g.vehicles.push(v);
      g.player.inVehicle = v; g.player.x = v.x; g.player.y = v.y; g.player.dead = false; g.state = 'playing';
      v.vx = Math.cos(best.a) * speed; v.vy = Math.sin(best.a) * speed; if (opts.throttle) Input.keys = Input.keys || {};
      return v;
    };
    // same start, stepped until the car is past the object; control = the same drive with the object already gone
    window.crash = (kind, id, speed, skip) => {
      const list = g.world.props.all.filter((o) => o.kind === kind);
      for (let i = skip || 0; i < list.length; i++) {
        const prop = list[i];
        let v = run(prop, id, speed); if (!v) continue;
        const hp0 = v.hp, a = v.angle; let t = 0;
        while (prop.alive && t < 120) { stepN(1); t++; }
        if (prop.alive) continue;
        stepN(6);
        const after = v.speed, hp = v.hp, frames = t + 6;
        v = run(prop, id, speed); prop.alive = false; stepN(frames); const clean = v.speed; prop.alive = true;
        v = run(prop, id, speed); while (prop.alive) stepN(1); stepN(6);
        return { i, kmh: Math.round(speed * 0.25), lost: +((1 - after / clean) * 100).toFixed(1), after: Math.round(after * 0.25), dmg: +(hp0 - hp).toFixed(1) };
      }
      return null;
    };
  });
  let r;
  console.log('== what is breakable');
  r = await ev(() => { const o = {}; for (const q of GAME.world.props.all) o[q.kind] = (o[q.kind] || 0) + 1; return o; });
  ok('street lamps, trees, palms, park trees and furniture are all registered', ['lamp', 'tree', 'parktree', 'palm', 'hydrant', 'planter', 'bench', 'umbrella', 'bin'].every((k) => r[k] > 0), r);

  console.log('== hitting each kind in a sedan at 100 km/h');
  r = await ev(() => { const o = {}; for (const k of ['lamp', 'tree', 'parktree', 'palm', 'hydrant', 'planter', 'bench', 'umbrella', 'bin']) o[k] = crash(k, 'sedan', 400); return o; });
  for (const k in r) console.log('   ', k.padEnd(9), JSON.stringify(r[k]));
  const R = r;
  ok('every kind breaks', Object.values(R).every(Boolean), Object.keys(R).filter((k) => !R[k]));
  if (Object.values(R).every(Boolean)) {
    ok('posts and trees take a real bite out of the speed (15-35%), never a dead stop', ['lamp', 'tree', 'parktree', 'palm'].every((k) => R[k].lost > 14 && R[k].lost < 36 && R[k].after > 55), ['lamp', 'tree', 'parktree', 'palm'].map((k) => R[k].lost));
    ok('light things barely slow you (under 8%)', R.bin.lost < 8 && R.umbrella.lost < 9 && R.bin.dmg === 0, [R.bin.lost, R.umbrella.lost]);
    ok('a lamp post dents the car a little, not a lot', R.lamp.dmg > 1 && R.lamp.dmg < 12, R.lamp.dmg);
  }
  r = await ev(() => ({ sedan: crash('lamp', 'sedan', 400), bus: crash('lamp', 'bus', 230), bike: crash('lamp', 'sportbike', 400), sedanSlow: crash('lamp', 'sedan', 230) }));
  ok('a bus loses far less than a sedan, a motorbike more', r.bus && r.bike && r.sedanSlow && r.bus.lost < r.sedanSlow.lost * 0.7 && r.bike.lost > r.sedan.lost, r);

  console.log('== too gentle to break it');
  r = await ev(() => { const g = GAME, out = {}; for (const kind of ['lamp', 'parktree']) {
      for (const prop of g.world.props.all.filter((o) => o.kind === kind)) { const v = run(prop, 'sedan', 55, { back: 36 }); if (!v) continue; let closest = 1e9;
        for (let i = 0; i < 150; i++) { stepN(1); closest = Math.min(closest, Math.hypot(v.x - prop.x, v.y - prop.z)); }
        out[kind] = { alive: prop.alive, closest: Math.round(closest), speed: Math.round(v.speed) }; break; } } return out; });
  ok('creeping into a post or a trunk stops the car against it', r.lamp && r.lamp.alive && r.lamp.closest > 22 && r.parktree && r.parktree.alive && r.parktree.closest > 22, r);
  r = await ev(() => { const g = GAME; const prop = g.world.props.all.find((o) => o.kind === 'lamp' && run(o, 'sedan', 55, { back: 36 })); const v = run(prop, 'sedan', 55, { back: 36 }); stepN(100);
      const at = [v.x, v.y]; v.vx = -Math.cos(v.angle) * 60; v.vy = -Math.sin(v.angle) * 60; stepN(30); return Math.round(Math.hypot(v.x - at[0], v.y - at[1])); });
  ok('and it can reverse away again', r > 8, r);

  console.log('== falling, lights and the city coming back');
  r = await ev(() => {
    const g = GAME, P = g.world.props, gl = g.renderer.gl;
    const read = (prop) => { const m = prop.mesh === 'static' ? g.renderer.chunkGL[prop.k] : g.renderer.lifeGL.get(prop.k * 2); if (!m) return null;
      const rg = prop.mesh === 'static' ? prop.range : m.ranges.get(prop); const a = new Float32Array(rg[1] * LIT); gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); gl.getBufferSubData(gl.ARRAY_BUFFER, rg[0] * LIT * 4, a);
      let h = -1e9; for (let i = 1; i < a.length; i += LIT) h = Math.max(h, a[i]); return { n: rg[1], top: Math.round(h), sum: Math.round(a.reduce((s, x) => s + x, 0)) }; };
    const out = {};
    for (const kind of ['lamp', 'tree', 'bin']) {
      const prop = P.all.find((o) => o.kind === kind && run(o, 'sedan', 400)); let v = run(prop, 'sedan', 400);
      g.cam.x = prop.x; g.cam.y = prop.z - 60; g.cam.yaw = Math.PI / 2; g.renderer.render(g); g.renderer.render(g);
      const before = read(prop); v = run(prop, 'sedan', 400); while (prop.alive) stepN(1); const hidden = read(prop);
      const d = P.debris.find((q) => q.p === prop); stepN(200); g.renderer.render(g);
      let low = 1e9, high = -1e9; for (let i = 1; i < d.cur.length; i += LIT) { low = Math.min(low, d.cur[i]); high = Math.max(high, d.cur[i]); }
      const lamp = prop.lamp ? { off: !!prop.lamp.off, head: !!prop.head.off } : null;
      // far away and a while later
      g.player.inVehicle = null; g.player.x = prop.x + 2400; g.player.y = prop.z; g.vehicles = []; stepN(14 * 60);
      out[kind] = { before, hidden, fallen: { done: d.done, low: +low.toFixed(1), high: Math.round(high) }, lamp, restored: read(prop), alive: prop.alive, lampBack: prop.lamp ? !prop.lamp.off && !prop.head.off : null, left: P.debris.filter((q) => q.p === prop).length };
    }
    return out;
  });
  for (const k in r) console.log('   ', k, JSON.stringify(r[k]));
  ok('the standing object vanishes from the city the moment it is hit', Object.values(r).every((o) => o.before && o.hidden && o.before.top > 8 && o.hidden.top < 0));
  ok('it ends up lying on the ground', r.lamp.fallen.done && r.lamp.fallen.high < 30 && r.tree.fallen.done && r.tree.fallen.high < r.tree.before.top && r.bin.fallen.done && r.bin.fallen.high < 14, [r.lamp.fallen, r.tree.fallen, r.bin.fallen]);
  ok('a felled lamp post goes dark, and lights up again once restored', r.lamp.lamp.off && r.lamp.lamp.head && r.lamp.lampBack);
  ok('once you are far away it is standing again, triangle for triangle', Object.values(r).every((o) => o.alive && o.left === 0 && (!o.restored || (o.restored.sum === o.before.sum && o.restored.n === o.before.n))), Object.values(r).map((o) => [o.before && o.before.sum, o.restored && o.restored.sum]));

  console.log('== hydrant and particles');
  r = await ev(() => { const g = GAME, P = g.world.props; const prop = P.all.find((o) => o.kind === 'hydrant' && run(o, 'sedan', 400)); const v = run(prop, 'sedan', 400); while (prop.alive) stepN(1); stepN(60);
      const water = g.particles.list.filter((q) => q.kind === 'water').length; stepN(8 * 60); return { water, later: g.particles.list.filter((q) => q.kind === 'water').length, jets: P.jets.length }; });
  ok('a sheared hydrant sprays water for a few seconds, then stops', r.water > 20 && r.later === 0 && r.jets === 0, r);

  console.log('== everyone else');
  r = await ev(() => { const g = GAME, P = g.world.props; P.reset(g); delete g.traffic.update; delete g.police.update;
      g.player.inVehicle = null; g.player.x = 4000; g.player.y = 3232; g.vehicles = []; g.traffic.populate(g); let ms = 0; const n0 = P.down.length; let worst = 0;
      for (let s = 0; s < 6; s++) { g.player.x = [4000, 2400, 6400, 4000, 8000, 3200][s]; g.player.y = [3232, 5600, 4000, 8000, 3200, 2400][s]; stepN(30 * 60); }
      return { brokenByTraffic: P.down.length - n0, cars: g.vehicles.length }; });
  ok('ordinary traffic does not go about mowing the pavement down (3 minutes of it)', r.brokenByTraffic <= 6, r);
  r = await ev(() => { const g = GAME, P = g.world.props, out = {};
      const prop = P.all.find((o) => o.kind === 'lamp');
      const tryIt = (mode, wanted, jolt, racer) => { P.reset(g); g.police.wantedLevel = wanted; const v = new Vehicle('sedan', prop.x - 20, prop.z, 0); v.driver = 'ai'; v.aiMode = mode; v.isRacer = racer; if (jolt) v.jolt = g.time + 3; v.vx = 300; const hp = v.hp; P.hit(v, g); return { broke: !prop.alive, speed: Math.round(v.vx), dmg: +(hp - v.hp).toFixed(1) }; };
      out.calm = tryIt('civil', 0); out.shoved = tryIt('civil', 0, true); out.chase = tryIt('police', 2); out.patrol = tryIt('police', 0); out.racer = tryIt('streetracer', 0, false, true);
      g.police.wantedLevel = 0; P.reset(g); return out; });
  ok('calm drivers leave things standing; shoved cars and police in a chase flatten them; racers lose no speed', !r.calm.broke && !r.patrol.broke && r.shoved.broke && r.chase.broke && r.chase.speed < 270 && r.racer.broke && r.racer.speed === 300 && r.racer.dmg === 0, r);
  r = await ev(() => { const g = GAME, P = g.world.props; P.reset(g); g.startFromTitle(); g.state = 'title'; const n = P.all.filter((o) => !o.alive).length; g.state = 'playing'; return n; });
  ok('a new game starts with everything standing', r === 0, r);
  ok('no errors', errs.length === 0, errs.slice(0, 4));
  console.log(`RESULT ${pass} passed, ${fail} failed`);
  await b.close(); process.exit(fail ? 1 : 0);
})();
