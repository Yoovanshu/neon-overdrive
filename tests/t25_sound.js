// Live sound-engine test: real game loop + real AudioContext. node t25_sound.js
const { chromium } = require('playwright');
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; console.log(c ? '  PASS' : '  FAIL', n, x !== undefined ? JSON.stringify(x) : ''); };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: 900, height: 600 } }); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  const errs = []; p.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await p.goto(require('url').pathToFileURL(require('path').join(__dirname, '..', 'index.html')).href); await p.waitForFunction(() => window.GAME, null, { timeout: 60000 });
  const ev = (f, a) => p.evaluate(f, a);
  console.log('== title screen: volume + sound test panel');
  await p.click('#btn-sound-test'); await p.waitForTimeout(300);
  ok('sound test panel opens (and audio engine starts)', await ev(() => !document.getElementById('sound-test').hidden && GAME.sound.ok));
  const nb = await ev(() => document.querySelectorAll('#snd-grid .snd-btn').length);
  ok('one button per sound', nb >= 45, nb);
  const bad = await ev(() => { const bad = []; for (const n of GAME.sound.demoList()) { try { GAME.sound.demo(n); } catch (e) { bad.push(n + ': ' + e.message); } } return bad; });
  ok('every demo plays without throwing', bad.length === 0, bad);
  await p.waitForTimeout(1500);
  await ev(() => GAME.sound.demo('radio off'));
  ok('audio context running', await ev(() => GAME.sound.ctx.state) === 'running', await ev(() => GAME.sound.ctx.state));
  await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  ok('Esc closes the panel', await ev(() => document.getElementById('sound-test').hidden));
  await ev(() => { const el = document.getElementById('snd-vol'); el.value = 30; el.dispatchEvent(new Event('input')); });
  ok('volume slider sets master volume and persists', await ev(() => Math.abs(GAME.sound.vol - 0.3) < 1e-6 && localStorage.getItem('neon_volume') === '0.3' && document.getElementById('snd-vol2').value === '30'));
  await ev(() => { const el = document.getElementById('snd-vol'); el.value = 90; el.dispatchEvent(new Event('input')); });

  console.log('== driving: engine voice, gears, traffic voices');
  await p.click('#btn-deploy'); await p.waitForTimeout(500);
  await ev(() => { const g = GAME, pl = g.player; pl.hurt = function () {}; g.missions.beaconCool = 99999; const c = new Vehicle('muscle', 5400, 6437, 0); c.invuln = 999; g.vehicles.push(c); pl.x = c.x; pl.y = c.y; window.__c = c; window.__calls = {}; for (const m of ['impact', 'gunfire', 'explosion', 'door', 'land', 'wanted', 'missionStart', 'missionComplete', 'missionFail', 'cannon', 'footstep', 'bark', 'wasted', 'cash', 'checkpoint', 'tireBurst', 'splash']) { const o = g.sound[m].bind(g.sound); g.sound[m] = (...a) => { window.__calls[m] = (window.__calls[m] || 0) + 1; return o(...a); }; } pl.enterVehicle(c, g); });
  const gears = new Set(); let maxRpm = 0, minRpm = 1e9;
  await ev(() => { Input.keys = new Set(['ArrowUp']); });
  for (let i = 0; i < 70; i++) {
    const r = await ev(() => { for (let k = 0; k < 4; k++) { GAME.step(1 / 60); Input.endFrame(); } window.__c.collideStatic = function () {}; return { gear: window.__c.gear, rpm: GAME.sound.plr && GAME.sound.plr.voice.rpm, sp: window.__c.speed }; });
    gears.add(r.gear); if (r.rpm) { maxRpm = Math.max(maxRpm, r.rpm); minRpm = Math.min(minRpm, r.rpm); }
  }
  ok('player engine voice exists', await ev(() => !!GAME.sound.plr && GAME.sound.plr.v === window.__c));
  ok('gears advance as speed rises', gears.size >= 3, [...gears]);
  ok('rpm moves across a real range', maxRpm - minRpm > 2000, { min: Math.round(minRpm), max: Math.round(maxRpm) });
  ok('door sound played when entering', await ev(() => window.__calls.door >= 1));
  await ev(() => { Input.keys = new Set(); });
  console.log('== events trigger sounds');
  await ev(() => { const g = GAME, c = window.__c, pl = g.player; c.vx = 700; c.vy = 0; c.angle = 0; c.x = 5000; c.y = 6437; const wall = { x: 5200, y: 6300, w: 60, h: 300, type: 'building' }; g.world.spatial.insertAABB(wall); c.collideStatic = Vehicle.prototype.collideStatic; for (let i = 0; i < 90; i++) { g.step(1 / 60); Input.endFrame(); } });
  ok('wall crash triggers impact()', await ev(() => window.__calls.impact >= 1), await ev(() => window.__calls.impact));
  await ev(() => { const g = GAME; g.explode(5400, 6437, 120, 60, { owner: 'player' }); g.police.setWanted(2, g); g.missions.start(CONTRACTS[0], g); g.missions.complete(g); });
  const calls = await ev(() => window.__calls);
  ok('explosion / wanted / mission start+complete sounds fired', calls.explosion >= 1 && calls.wanted >= 1 && calls.missionStart >= 1 && calls.missionComplete >= 1, calls);
  await ev(() => { const g = GAME, pl = g.player; pl.exitVehicle(g); pl.x = 5000; pl.y = 6500; pl.vx = pl.vy = 0; Input.keys = new Set(['ArrowRight']); for (let i = 0; i < 90; i++) { g.step(1 / 60); Input.endFrame(); } Input.keys = new Set(); });
  ok('footsteps while running on foot', await ev(() => window.__calls.footstep >= 3), await ev(() => window.__calls.footstep));
  console.log('== leak / load check (8 s of REAL time, real loop, wanted 4, traffic + cops)');
  await ev(() => { const g = GAME, pl = g.player; g.police.setWanted(4, g); const c = new Vehicle('sedan', 5400, 6437, 0); g.vehicles.push(c); pl.enterVehicle(c, g); g.timeScale = 1; window.__maxLive = 0; window.__maxTr = 0; window.__iv = setInterval(() => { window.__maxLive = Math.max(window.__maxLive, g.sound.live); window.__maxTr = Math.max(window.__maxTr, g.sound.traffic.size); }, 50); });
  for (let i = 0; i < 16; i++) { await ev((i) => { Input.keys = new Set(['ArrowUp', (i % 4 < 2) ? 'ArrowLeft' : 'ArrowRight']); }, i); await p.waitForTimeout(500); }
  const st = await ev(() => { clearInterval(window.__iv); Input.keys = new Set(); return { maxLive: window.__maxLive, maxTr: window.__maxTr, state: GAME.sound.ctx.state }; });
  ok('live voices stay bounded in real time', st.maxLive <= 150, st);
  ok('traffic engine voices capped at 4', st.maxTr <= 4, st.maxTr);
  const perf = await ev(() => { const g = GAME; const t0 = performance.now(); for (let i = 0; i < 600; i++) g.sound.update(1 / 60, g); return (performance.now() - t0) / 600; });
  ok('sound.update() is cheap (< 0.6 ms per call)', perf < 0.6, +perf.toFixed(3));
  console.log('== pause / mute');
  await ev(() => GAME.toggleControls(true)); await p.waitForTimeout(200);
  ok('menu open suspends audio', await ev(() => GAME.sound.ctx.state) === 'suspended');
  await p.click('#btn-sound-test2'); await p.waitForTimeout(250);
  ok('sound test panel keeps audio alive from the paused menu', await ev(() => GAME.sound.ctx.state) === 'running');
  await p.click('#btn-sound-close'); await p.waitForTimeout(200);
  ok('closing the panel re-suspends while the menu is open', await ev(() => GAME.sound.ctx.state) === 'suspended');
  await ev(() => GAME.toggleControls(false)); await p.waitForTimeout(200);
  const m = await ev(() => { const a = GAME.sound.toggleMute(); const b = GAME.sound.muted; GAME.sound.toggleMute(); return [a, b, GAME.sound.muted]; });
  ok('mute toggles', m[0] === true && m[1] === true && m[2] === false, m);
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no page errors');
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
