// Day / night mode test. node t26_tod.js
const { chromium } = require('playwright');
const served = require('./served');
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; console.log(c ? '  PASS' : '  FAIL', n, x !== undefined ? JSON.stringify(x) : ''); };
const close = (a, b, e) => Math.abs(a - b) <= (e === undefined ? 1e-6 : e);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1000, height: 640 } });
  const p = await ctx.newPage(); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  const errs = []; p.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await p.goto(await served(p, require('url').pathToFileURL(require('path').join(__dirname, '..', 'index.html')).href)); await p.waitForFunction(() => window.GAME, null, { timeout: 60000 });
  const ev = (f, a) => p.evaluate(f, a);

  console.log('== time-of-day maths');
  // night was deliberately brightened; these are the NEON NIGHTS values at the default brightness
  const real = await ev(() => { const T = new TimeOfDay(); T.t = 0; T.compute(); const e = T.env(0.45, 0); Settings.look = 'neon'; return { fog: e.fogC, wet: e.wet }; });
  const n = await ev(() => { const T = new TimeOfDay(); T.mode = 'night'; T.t = 0; T.compute(); const rain = 0.45, flash = 0.2, e = T.env(rain, flash), ak = 1 - 0.25 * rain; return { day: e.day, fog: e.fogC, amb: e.amb, ambG: e.ambG, fogD: e.fogD, wet: e.wet, bk: e.bloomK, thr: e.bloomThr, nk: [e.neonK, e.winK, e.lampK], sh: e.shadowK, sunDir: e.sunDir, light: e.lightC, want: { fog: [0.06 - 0.025 * rain + flash * 0.25, 0.05 - 0.012 * rain + flash * 0.27, 0.14 - 0.06 * rain + flash * 0.4], amb: [0.2 * ak + flash * 0.3, 0.235 * ak + flash * 0.32, 0.4 * ak + flash * 0.5], fogD: 0.00052 + 0.0004 * rain, wet: 0.7 + 0.3 * rain, bk: 0.85 + 0.25 * rain } }; });
  ok('night: day factor is 0', n.day === 0);
  ok('night fog colour is the original deep blue', n.fog.every((v, i) => close(v, n.want.fog[i])), n.fog);
  ok('night ambient is the brighter moonlit blue', n.amb.every((v, i) => close(v, n.want.amb[i])));
  ok('night ground bounce = 0.35 x ambient (side faces are not black)', n.ambG.every((v, i) => close(v, n.amb[i] * 0.35)));
  ok('night fog density / wetness / bloom unchanged', close(n.fogD, n.want.fogD) && close(n.wet, n.want.wet) && close(n.bk, n.want.bk) && n.thr === 0.62);
  ok('night neon / window / lamp multipliers all 1, no shadows', n.nk.every(v => v === 1) && n.sh === 0);
  ok('night light = the moon direction, brighter moonlight', close(n.sunDir[0], -0.35 / Math.hypot(-0.35, 0.8, 0.4), 1e-6) && close(n.light[0], 0.11) && close(n.light[2], 0.27));
  const d = await ev(() => { const T = new TimeOfDay(), r = {}; for (const h of [0, 3, 5, 6, 7, 9, 12, 14.5, 17, 18, 19, 21, 23]) { T.t = h; T.compute(); const e = T.env(0, 0); r[h] = { day: +e.day.toFixed(3), tw: +e.tw.toFixed(2), el: +T.el.toFixed(2), sh: +e.shadowK.toFixed(2), len: +Math.hypot(...T.sun).toFixed(3), lampK: +e.lampK.toFixed(2), wet: +e.wet.toFixed(2) }; } return r; });
  ok('midnight = night, noon = day', d[0].day === 0 && d[12].day === 1 && d[14.5].day === 1);
  ok('dawn / dusk are in-between with strong twilight', d[6].day > 0.3 && d[6].day < 0.8 && d[6].tw > 0.8 && d[18].day > 0.3 && d[18].day < 0.8 && d[18].tw > 0.8, { dawn: d[6], dusk: d[18] });
  ok('day factor rises through the morning and falls through the evening', d[3].day <= d[5].day && d[5].day <= d[7].day && d[7].day <= d[9].day && d[17].day >= d[19].day && d[19].day >= d[21].day);
  ok('sun direction is a unit vector', Object.values(d).every(x => close(x.len, 1, 2e-3)));
  ok('REALISTIC night: less purple haze and less mirror-like road than NEON', real.fog[2] < n.fog[2] - 0.03 && real.wet < n.wet, { real, neon: { fog: n.fog, wet: n.wet } });
  ok('lamps are off at noon, on at midnight; roads dry in the day, wet at night', d[12].lampK < 0.06 && d[0].lampK === 1 && d[12].wet < 0.15 && d[0].wet >= 0.7);
  ok('shadows are strong at midday/afternoon and gone at night', d[14.5].sh > 0.9 && d[0].sh === 0 && d[23].sh === 0);
  const w = await ev(() => { const T = new TimeOfDay(); T.t = 14.5; T.compute(); const a = T.env(0, 0), b = T.env(1, 0); return { sunClear: a.lightC[0], sunRain: b.lightC[0], fogClear: a.fogC, fogRain: b.fogC, shClear: a.shadowK, shRain: b.shadowK, wetClear: a.wet, wetRain: b.wet }; });
  ok('rain at midday = overcast: dimmer sun, greyer fog, softer shadows, wet roads', w.sunRain < w.sunClear * 0.4 && w.fogRain[2] < w.fogClear[2] - 0.15 && w.shRain < w.shClear * 0.3 && w.wetRain > 0.95 && w.wetClear < 0.15, w);

  console.log('== modes, time-lapse, auto cycle, persistence');
  const m = await ev(() => {
    const out = {}; const T = new TimeOfDay(); T.mode = 'night'; T.t = 0; T.tween = false;
    const run = () => { let steps = 0; while (T.tween && steps < 2000) { T.update(0.05, false); steps++; } return steps * 0.05; };
    T.setMode('day', false); out.toDay = { secs: run(), t: T.t, tween: T.tween };
    T.setMode('night', false); out.toNight = { secs: run(), t: T.t };
    // one AUTO loop, stepped every half second from its start
    T.setMode('auto', false); run(); T.a = 0; T.t = 0; T.compute();
    const at = {}; let last = T.day, jump = 0;
    for (let i = 1; i <= 720; i++) { T.update(0.5, false); const s = i * 0.5; jump = Math.max(jump, Math.abs(T.day - last)); last = T.day; if ([60, 119, 150, 181, 240, 299, 330, 359].includes(s)) at[s] = { t: +T.t.toFixed(2), day: +T.day.toFixed(2), clock: T.clock }; }
    out.at = at; out.jump = +jump.toFixed(3); out.loopEnd = +T.a.toFixed(2);
    const a = T.a; for (let i = 0; i < 100; i++) T.update(0.1, true); out.pausedDelta = T.a - a;
    const D = new TimeOfDay(); D.mode = 'day'; D.t = 14.5; D.compute(); D.setMode('auto', false); D.update(0.1, false); out.fromDay = { a: D.a, t: D.t, tween: D.tween };
    const cyc = new TimeOfDay(); cyc.mode = 'auto'; const seq = []; for (let i = 0; i < 4; i++) seq.push(cyc.cycle()); out.seq = seq;
    return out;
  });
  const at = m.at;
  ok('night -> day time-lapse reaches the afternoon in ~2 s', close(m.toDay.t, 14.5, 0.01) && m.toDay.secs > 1 && m.toDay.secs < 3.5 && !m.toDay.tween, m.toDay);
  ok('day -> night time-lapse wraps through dusk to midnight', close(m.toNight.t, 0, 0.05) || close(m.toNight.t, 24, 0.05), m.toNight);
  ok('auto: two minutes of night first', at[60].t === 0 && at[119].t === 0 && at[119].day === 0, at);
  ok('auto: then a sunrise for one minute', at[150].t > 4.5 && at[150].t < 8.5 && at[150].day > 0, at[150]);
  ok('auto: then two minutes of day, lit like the DAY setting', [181, 240, 299].every((s) => close(at[s].t, 14.5, 0.01) && at[s].day === 1), at);
  ok('auto: then a sunset for one minute, back to night', at[330].t > 15.5 && at[330].t < 19.5 && at[359].day < 0.05, { mid: at[330], end: at[359] });
  ok('the light never jumps (changes a little at a time)', m.jump > 0 && m.jump < 0.1, m.jump);
  ok('the loop is 6 minutes long', close(m.loopEnd, 0, 0.01), m.loopEnd);
  ok('the HUD clock keeps ticking while the light holds still', at[60].clock !== at[119].clock && at[181].clock !== at[299].clock, [at[60].clock, at[119].clock, at[181].clock, at[299].clock]);
  ok('auto does not advance while paused', m.pausedDelta === 0);
  ok('choosing AUTO by day carries on from day', m.fromDay.a >= 180 && close(m.fromDay.t, 14.5, 0.01) && !m.fromDay.tween, m.fromDay);
  ok('cycle order auto -> night -> day -> auto', JSON.stringify(m.seq) === '["night","day","auto","night"]', m.seq);
  await ev(() => { localStorage.removeItem('neon_time'); });

  console.log('== UI: title, N key, menu, touch chip, HUD');
  const settle = () => ev(() => { for (let i = 0; i < 200 && GAME.tod.tween; i++) GAME.tod.update(0.05, false); });
  ok('default is AUTO, button says so', await ev(() => GAME.tod.mode === 'auto' && document.getElementById('btn-time-toggle').textContent === '[ TIME: AUTO ]'));
  await p.click('#btn-time-toggle'); await p.waitForTimeout(100);
  ok('title button -> NIGHT (saved), neon drizzle', await ev(() => GAME.tod.mode === 'night' && localStorage.getItem('neon_time') === 'night' && GAME.weather.idx === 1));
  await p.click('#btn-time-toggle'); await p.waitForTimeout(100);
  ok('title button -> DAY (saved), weather clears', await ev(() => GAME.tod.mode === 'day' && document.getElementById('btn-time-toggle').textContent === '[ TIME: DAY ]' && localStorage.getItem('neon_time') === 'day' && GAME.weather.idx === 0));
  await p.waitForTimeout(400); await settle(); await p.waitForTimeout(300);
  ok('time-lapse finished and the page is in day styling', await ev(() => !GAME.tod.tween && GAME.tod.day > 0.95 && document.body.classList.contains('is-day')), await ev(() => ({ t: GAME.tod.t, day: GAME.tod.day })));
  await p.keyboard.press('KeyN');
  ok('N key -> AUTO', await ev(() => GAME.tod.mode === 'auto'));
  await p.keyboard.press('KeyN');
  ok('N key -> NIGHT, weather back to the neon drizzle', await ev(() => GAME.tod.mode === 'night' && GAME.weather.idx === 1));
  await p.waitForTimeout(400); await settle(); await p.waitForTimeout(300);
  ok('night styling restored', await ev(() => GAME.tod.day < 0.02 && !document.body.classList.contains('is-day')));
  await p.reload(); await p.waitForFunction(() => window.GAME, null, { timeout: 60000 });
  ok('NIGHT survives a reload', await ev(() => GAME.tod.mode === 'night' && Math.abs(GAME.tod.t) < 0.01));
  await ev(() => { localStorage.removeItem('neon_time'); localStorage.setItem('neon_tod', 'night'); }); await p.reload(); await p.waitForFunction(() => window.GAME, null, { timeout: 60000 });
  ok('a choice saved by the old setting does not hide AUTO', await ev(() => GAME.tod.mode === 'auto'));
  await ev(() => { GAME.tod.setMode('day'); }); await p.reload(); await p.waitForFunction(() => window.GAME, null, { timeout: 60000 });
  ok('DAY preference survives a reload and starts in daylight (no time-lapse)', await ev(() => GAME.tod.mode === 'day' && GAME.tod.day > 0.95 && !GAME.tod.tween));
  await p.click('#btn-deploy'); await p.waitForTimeout(700);
  ok('in-game pill shows the mode', await ev(() => { GAME.updateTimeUI(true); const c = document.getElementById('time-chip'); return !c.hidden && c.textContent === 'TIME: DAY  [N]'; }));
  await p.click('#time-chip'); await p.waitForTimeout(100);
  ok('pill cycles the mode', await ev(() => GAME.tod.mode === 'auto'));
  await ev(() => { GAME.tod.setMode('day'); GAME.weather.idx = 0; GAME.weather.rain = 0; for (let i = 0; i < 200 && GAME.tod.tween; i++) GAME.tod.update(0.05, false); });
  await p.waitForTimeout(500);
  const hud = await ev(() => { GAME.hud.last = {}; GAME.hud.updateText(GAME); return document.getElementById('hud-weather').textContent; });
  ok('HUD weather box shows day wording + clock', /^CLEAR SKIES · \d\d:\d\d$/.test(hud), hud);
  await ev(() => { GAME.weather.idx = 1; GAME.hud.last = {}; GAME.hud.updateText(GAME); });
  ok('daytime rain is named LIGHT RAIN', await ev(() => document.getElementById('hud-weather').textContent.startsWith('LIGHT RAIN')));
  await ev(() => { GAME.weather.idx = 0; GAME.toggleControls(true); });
  ok('pause-menu button present and in sync', await ev(() => document.getElementById('btn-time-toggle2').textContent === '[ TIME: DAY ]'));
  await p.click('#btn-time-toggle2'); await p.waitForTimeout(100);
  ok('pause-menu button cycles it', await ev(() => GAME.tod.mode === 'auto' && document.getElementById('btn-time-toggle2').textContent === '[ TIME: AUTO ]'));
  await ev(() => GAME.toggleControls(false));
  await ev(() => { GAME.tod.setMode('auto'); GAME.toggleControls(true); }); const t0 = await ev(() => GAME.tod.a); await p.waitForTimeout(1200);
  ok('auto clock is frozen while the menu is open', close(await ev(() => GAME.tod.a), t0, 1e-9));
  await ev(() => GAME.toggleControls(false));

  console.log('== touch: TIME chip');
  await ev(() => { GAME.tod.setMode('night'); GAME.tod.t = 0; GAME.tod.tween = false; GAME.touch.setEnabled(true, false); GAME.renderer.render = () => {}; GAME.timeScale = 0; });
  await p.waitForTimeout(600);
  ok('touch UI has a TIME chip showing the mode; the desktop pill hides', await ev(() => { GAME.touch.hudT = 0; GAME.touch.update(GAME, 0.016); GAME.updateTimeUI(); return !!document.getElementById('tc-time') && document.querySelector('#tc-time small').textContent === 'NIGHT' && document.getElementById('time-chip').hidden; }));
  const cdp = await ctx.newCDPSession(p);
  const bb = await p.locator('#tc-time').boundingBox();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bb.x + bb.width / 2, y: bb.y + bb.height / 2, id: 1 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: bb.x + bb.width / 2, y: bb.y + bb.height / 2, id: 1 }] });
  await p.waitForTimeout(200);
  ok('tapping the TIME chip switches to DAY and the chip label follows', await ev(() => { GAME.touch.hudT = 0; GAME.touch.update(GAME, 0.016); return GAME.tod.mode === 'day' && document.querySelector('#tc-time small').textContent === 'DAY'; }));
  await ev(() => { GAME.touch.setEnabled(false, false); });

  console.log('== rendering');
  await ev(() => { delete GAME.renderer.render; GAME.timeScale = 1; });
  const R = async (hour, wx) => ev(([hour, wx]) => {
    const g = GAME, pl = g.player; pl.hurt = function () {}; g.missions.beaconCool = 99999; g.hud.setVisible(false); g.tod.mode = 'auto'; g.tod.update = function () { this.compute(); }; g.tod.t = hour; g.tod.compute();
    g.weather.idx = wx; g.weather.rain = [0, 0.45, 1][wx]; g.weather.timer = 99999; g.traffic.update = () => {}; g.police.update = () => {};
    g.vehicles = []; const c = new Vehicle('supercar', 4000, 3237, 0); g.vehicles.push(c); if (!pl.inVehicle) { pl.x = c.x; pl.y = c.y; pl.enterVehicle(c, g); } pl.inVehicle.x = 4000; pl.inVehicle.y = 3237; g.cam.x = 4000; g.cam.y = 3237; g.cam.yaw = 0; g.timeScale = 0;
    const gl = g.renderer.gl; gl.getError();
    const t0 = performance.now(); for (let i = 0; i < 3; i++) g.renderer.render(g); const ms = (performance.now() - t0) / 3;
    const err = gl.getError(); const c2 = g.renderer.canvas, tmp = document.createElement('canvas'); tmp.width = 160; tmp.height = 90; const t = tmp.getContext('2d'); t.drawImage(c2, 0, 0, 160, 90); const px = t.getImageData(0, 0, 160, 90).data; let lum = 0, skyB = 0; for (let i = 0; i < px.length; i += 4) lum += (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114); lum /= px.length / 4;
    for (let x = 0; x < 160; x++) { const i = (3 * 160 + x) * 4; skyB += px[i + 2]; } skyB /= 160;
    return { lum: +lum.toFixed(1), err, ms: +ms.toFixed(1), shadowQuads: g.renderer.fxA.n, lights: g.renderer.lighting.items.length, skyBlue: +skyB.toFixed(0), E: { day: g.renderer.E.day, wet: g.renderer.E.wet } };
  }, [hour, wx]);
  const night = await R(0, 1), day = await R(14.5, 0), rainy = await R(14.5, 1), gold = await R(17.3, 0), dawn = await R(6.8, 0);
  console.log('   ', JSON.stringify({ night, day, rainy, gold, dawn }));
  ok('no GL errors at any time of day', [night, day, rainy, gold, dawn].every(r => r.err === 0));
  ok('daytime frame is much brighter than night', day.lum > night.lum * 1.25, { night: night.lum, day: day.lum });
  ok('golden hour and dawn sit between night and day', gold.lum > night.lum && gold.lum < day.lum * 1.15 && dawn.lum > night.lum, { dawn: dawn.lum, gold: gold.lum });
  ok('overcast rainy day is dimmer than a clear day', rainy.lum < day.lum, { rainy: rainy.lum, clear: day.lum });
  ok('building shadows are drawn by day only', day.shadowQuads > night.shadowQuads + 20 && gold.shadowQuads > night.shadowQuads, { night: night.shadowQuads, day: day.shadowQuads, gold: gold.shadowQuads });
  ok('street lamps are not lighting the road at noon', day.lights < night.lights - 8, { night: night.lights, day: day.lights });
  ok('day rendering costs about the same as night', day.ms < night.ms * 1.8 + 20, { night: night.ms, day: day.ms });

  console.log('== sound: birds by day, none at night / in rain');
  const snd = await ev(() => { const g = GAME, s = g.sound; s.unlock(); let birds = 0; const o = s.bird.bind(s); s.bird = (...a) => { birds++; return o(...a); }; g.state = 'playing';
    const run = (hour, wx, secs) => { g.tod.t = hour; g.tod.compute(); g.weather.idx = wx; g.weather.rain = [0, 0.45, 1][wx]; birds = 0; s.birdT = 0; for (let i = 0; i < secs * 60; i++) s.update(1 / 60, g); return birds; };
    const r = { day: run(14.5, 0, 40), night: run(0, 0, 40), rain: run(14.5, 2, 40) }; r.hum = s.humG.gain.value; return r; });
  ok('birds chirp on a clear day', snd.day >= 3, snd);
  ok('no birds at night or in a storm', snd.night === 0 && snd.rain === 0, snd);

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no page errors');
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
