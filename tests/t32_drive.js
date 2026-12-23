// driving physics: realistic pull-away, braking and coasting for all 20 vehicles; AI drivers still stop and corner.
// run: node t32_drive.js [path/to/index.html]
const { chromium } = require('playwright'); const path = require('path');
const URL = 'file://' + path.resolve(process.argv[2] || require('path').join(__dirname, '..', 'index.html'));
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS', name, extra !== undefined ? JSON.stringify(extra) : ''); } else { fail++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra) : ''); } };
// seconds from rest to 100 km/h that each vehicle is allowed to take
const WANT = { valkyrie: [3.1, 4.5], enforcer: [3.4, 4.9], kitsune: [2.3, 3.4], mule: [6.9, 9.6], metrocab: [5.2, 7.5], sedan: [5.2, 7], hatch: [5.2, 7], suv: [5.6, 7.9], pickup: [6, 7.9], van: [7.3, 10.5], muscle: [3, 4.2], supercar: [2.3, 3.3], limo: [6.5, 9.2], bus: [11.2, 15.7], scooter: [6, 8.8], sportbike: [2.1, 3.1], chopper: [3.4, 5], apc: [7.8, 11.4], armytruck: [8.6, 12.2] };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 640, height: 400 } }); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { window.requestAnimationFrame = () => 0; let sd = 3; Math.random = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }; });
  await p.goto(URL); await p.waitForFunction(() => window.GAME, null, { timeout: 90000 });
  const ev = (f, a) => p.evaluate(f, a);
  await ev(() => { localStorage.clear(); const g = GAME; g.startFromTitle(); g.renderer.render = () => {}; g.weather.rain = 0; g.weather.update = () => {};
    window.DT = 1 / 60;
    window.mk = (id, x, y, a) => { const v = new Vehicle(id, x || 4000, y || 3200, a || 0); v.driver = 'player'; v.collideStatic = () => {}; v.nitro = 0; return v; };
    window.drive = (v, secs, fn) => { const water = g.world.isInWater, ramps = g.world.ramps; g.world.isInWater = () => false; g.world.ramps = []; let d = 0, t = 0; while (t < secs) { const x = v.x, y = v.y; v.update(DT, g); g.particles.list.length = 0; t += DT; d += Math.hypot(v.x - x, v.y - y); if (fn && fn(t)) break; } g.world.isInWater = water; g.world.ramps = ramps; return { t, d }; };
  });
  let r;
  console.log('== pull-away');
  r = await ev(() => { const o = {}; for (const id in VEHICLES) { const v = mk(id); v.throttle = 1; let t100 = 0; drive(v, 45, (t) => { if (!t100 && v.forwardSpeed * 0.25 >= 100) t100 = +t.toFixed(2); }); o[id] = { t100, top: Math.round(v.forwardSpeed * 0.25), spec: Math.round(VEHICLES[id].maxSpeed * 0.25) }; } return o; });
  const slow = Object.entries(WANT).filter(([k, [a, b]]) => !(r[k].t100 >= a && r[k].t100 <= b)).map(([k]) => [k, r[k].t100]);
  ok('0 to 100 km/h is realistic for every vehicle (supercar ~2.7 s, sedan ~6 s, bus ~13 s)', slow.length === 0, slow.length ? slow : { supercar: r.supercar.t100, valkyrie: r.valkyrie.t100, sedan: r.sedan.t100, bus: r.bus.t100 });
  ok('every vehicle still reaches its top speed', Object.values(r).every((o) => o.top >= o.spec * 0.95 && o.top <= o.spec * 1.02), Object.entries(r).filter(([, o]) => !(o.top >= o.spec * 0.95)).map(([k, o]) => [k, o.top, o.spec]));
  r = await ev(() => { const v = mk('valkyrie'); v.throttle = 1; drive(v, 0.5); return +(v.forwardSpeed * 0.25).toFixed(1); });
  ok('half a second of throttle is a gentle start, not a leap', r > 5 && r < 20, r);

  console.log('== braking and lifting off');
  r = await ev(() => { const o = []; for (const id of ['valkyrie', 'sedan', 'bus', 'sportbike']) { const v = mk(id); v.vx = 400; v.brake = 1; const q = drive(v, 10, () => v.forwardSpeed <= 8); o.push({ id, s: +q.t.toFixed(2), units: Math.round(q.d) }); } return o; });
  ok('braking from 100 km/h is firm but not instant (about 1-1.5 s, several car lengths)', r.every((o) => o.s >= 0.9 && o.s < 2.2 && o.units > 150 && o.units < 400), r);
  r = await ev(() => { const v = mk('sedan'); v.vx = 400; drive(v, 3); return Math.round(v.forwardSpeed * 0.25); });
  ok('lifting off coasts instead of stopping (3 s from 100 km/h)', r > 65 && r < 90, r);
  r = await ev(() => { const v = mk('valkyrie'); v.brake = 1; drive(v, 6); const back = Math.round(v.forwardSpeed * 0.25); v.brake = 0; v.throttle = 1; drive(v, 3); return { back, forward: Math.round(v.forwardSpeed * 0.25) }; });
  ok('reverse is slow and controlled; throttle brings you forward again', r.back < -30 && r.back > -50 && r.forward > 30, r);
  r = await ev(() => { const v = mk('valkyrie'); v.vx = 400; v.handbrake = true; drive(v, 6); return Math.round(Math.abs(v.forwardSpeed)); });
  ok('handbrake alone brings the car to rest', r < 5, r);
  r = await ev(() => { const v = mk('valkyrie'); v.nitro = 100; v.throttle = 1; v.nitroActive = true; let t100 = 0; drive(v, 4, (t) => { if (!t100 && v.forwardSpeed >= 400) t100 = t; }); const top = v.forwardSpeed; v.nitroActive = false; v.nitro = 0; v.throttle = 0; const a = v.forwardSpeed; drive(v, 0.1); return { t100: +t100.toFixed(2), top: Math.round(top * 0.25), bleed: Math.round((a - v.forwardSpeed) * 0.25) }; });
  ok('nitro is a clear kick and fades smoothly when released', r.t100 > 1.5 && r.t100 < 3 && r.bleed >= 0 && r.bleed < 8, r);
  r = await ev(() => { const g = GAME; let sc = 0; const end = g.onDriftEnded; g.onDriftEnded = (c) => { sc += c.driftScore; }; const v = mk('valkyrie'); v.vx = 420; v.throttle = 1; v.steer = 1; v.handbrake = true; drive(v, 20); sc += v.driftScore; g.onDriftEnded = end; return { score: Math.round(sc), kmh: Math.round(v.speed * 0.25) }; });
  ok('a held drift keeps its momentum and still scores', r.score > 1200 && r.kmh > 40, r);

  console.log('== AI drivers');
  await ev(() => { const g = GAME; g.traffic.update = () => {}; g.police.update = () => {}; g.missions.beaconCool = 1e9; g.world.trafficAxisGreen = () => true; g.player.x = 4000; g.player.y = 3600; });
  r = await ev(() => { const g = GAME, out = []; for (const [id, cruise] of [['sedan', 300], ['sedan', 460], ['bus', 230]]) {
      g.vehicles = []; g.peds = [];
      const N = g.world.roadNodes, a = g.world.getNearestRoadNode(2400, 3200), c = g.world.getNearestRoadNode(5600, 3200), path = findRoadPath(N, a.id, c.id);
      const wall = new Vehicle('sedan', a.x + 660, a.y + LANE_OFFSET, 0); wall.invuln = 1e9; g.vehicles.push(wall);
      const v = new Vehicle(id, a.x + 100, a.y + LANE_OFFSET, 0); v.driver = 'ai'; v.aiMode = 'civil'; v.ai = { from: a.id, to: g.world.getNearestRoadNode(path[1].x, path[1].y).id, cruise }; g.vehicles.push(v);
      let hit = 0; const sp = g.onVehicleCollision.bind(g); g.onVehicleCollision = (x, y, i) => { hit = Math.max(hit, i); };
      let near = 1e9; for (let i = 0; i < 1500; i++) { g.step(DT); Input.endFrame(); wall.x = a.x + 660; wall.y = a.y + LANE_OFFSET; wall.vx = wall.vy = 0; if (Math.abs(v.y - wall.y) < 20) near = Math.min(near, wall.x - v.x - (wall.spec.width + v.spec.width) / 2); }
      g.onVehicleCollision = sp; out.push({ id, cruise, hit: Math.round(hit), gap: Math.round(near) });
    } return out; });
  ok('AI traffic drives up and stops behind a parked car without ramming it', r.every((o) => o.hit < 60 && o.gap < 140 && o.gap > -5), r);
  r = await ev(() => { const g = GAME; g.vehicles = []; const green = g.world.trafficAxisGreen; g.world.trafficAxisGreen = () => false;
      const N = g.world.roadNodes, a = g.world.getNearestRoadNode(2400, 3200), c = g.world.getNearestRoadNode(5600, 3200), path = findRoadPath(N, a.id, c.id);
      const v = new Vehicle('sedan', a.x + 100, a.y + LANE_OFFSET, 0); v.driver = 'ai'; v.aiMode = 'civil'; v.ai = { from: a.id, to: g.world.getNearestRoadNode(path[1].x, path[1].y).id, cruise: 320 }; g.vehicles.push(v);
      for (let i = 0; i < 900; i++) { g.step(DT); Input.endFrame(); }
      g.world.trafficAxisGreen = green; return { before: Math.round(path[1].x - v.x), speed: Math.round(v.speed) }; });
  ok('AI traffic pulls up at a red light before the junction', r.before > 95 && r.before < 180 && r.speed < 5, r);
  r = await ev(() => { const g = GAME; g.vehicles = []; const N = g.world.roadNodes;
      const a = g.world.getNearestRoadNode(2400, 2400), c = g.world.getNearestRoadNode(4000, 4000), nodes = findRoadPath(N, a.id, c.id);
      const v = new Vehicle('valkyrie', a.x, a.y, Math.atan2(nodes[1].y - a.y, nodes[1].x - a.x)); v.driver = 'ai'; g.vehicles.push(v);
      v.aiMode = 'valet'; v.ai = { path: nodes, pi: 1, warps: 0, curb: { x: c.x, y: c.y } };
      let bumps = 0; const cs = v.collideStatic.bind(v); v.collideStatic = (gg) => { const bx = v.x, by = v.y; cs(gg); if (Math.hypot(v.x - bx, v.y - by) > 0.5) bumps++; };
      let t = 0; while (t < 90 && v.aiMode === 'valet') { g.step(DT); Input.endFrame(); t += DT; }
      return { arrived: v.aiMode !== 'valet', s: +t.toFixed(1), bumps, off: Math.round(Math.hypot(v.x - c.x, v.y - c.y)) }; });
  ok('AI takes corners and arrives without hitting walls', r.arrived && r.bumps < 5 && r.off < 80, r);
  r = await ev(() => { const g = GAME; const b = { x: 3600, y: 3300, w: 1600, h: 200, type: 'building' }; const q = g.world.spatial.queryRect.bind(g.world.spatial); g.world.spatial.queryRect = () => [b];
      const v = mk('sedan', 3800, 3283, 0.09); v.collideStatic = Vehicle.prototype.collideStatic; v.vx = 330 * Math.cos(0.09); v.vy = 330 * Math.sin(0.09); v.throttle = 1; drive(v, 2);
      g.world.spatial.queryRect = q; return { kmh: Math.round(v.speed * 0.25), moved: Math.round(v.x - 3800), y: Math.round(v.y) }; });
  ok('grazing a wall scrapes along it instead of sticking', r.kmh > 55 && r.moved > 550, r);
  r = await ev(() => { const g = GAME; g.vehicles = []; const pk = new Vehicle('sedan', 4000, 3237, 0); pk.parkBrake = true; g.vehicles.push(pk); for (let i = 0; i < 240; i++) { g.step(DT); Input.endFrame(); }
      const parked = Math.round(pk.x - 4000); g.vehicles = []; const c = new Vehicle('valkyrie', 4000, 3237, 0); g.vehicles.push(c); g.player.x = c.x; g.player.y = c.y; g.player.enterVehicle(c, g); c.vx = 420; g.player.exitVehicle(g);
      let back = 0; const x0 = c.x; for (let i = 0; i < 480; i++) { g.step(DT); Input.endFrame(); back = Math.min(back, c.forwardSpeed); } return { parked, rolled: Math.round(c.x - x0), back: Math.round(back), speed: Math.round(c.speed) }; });
  ok('parked cars stay put; a car you jump out of rolls to a stop and never reverses', Math.abs(r.parked) < 2 && r.rolled > 200 && r.rolled < 1100 && r.back >= -5 && r.speed < 5, r);
  ok('no page errors', errs.length === 0, errs.slice(0, 4));
  console.log(`\nRESULT ${pass} passed, ${fail} failed`);
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
