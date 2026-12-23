// defaults (ULTRA, AUTO), the crash safety net, the full-screen button and the landscape prompt for phones
const { chromium } = require('playwright');
const served = require('./served');
const URL = require('url').pathToFileURL(require('path').join(__dirname, '..', process.argv[2] || 'index.html')).href;
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? '  PASS ' : '  FAIL ') + n + (x !== undefined && !c ? ' ' + JSON.stringify(x) : '')); };
const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36'
};
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), errs = [];
  // d: { w, h, touch, ua, seed, noFullscreen, standalone }
  const open = async (d) => {
    const ctx = await b.newContext({ viewport: { width: d.w || 1280, height: d.h || 800 }, screen: { width: d.w || 1280, height: d.h || 800 }, hasTouch: !!d.touch, isMobile: !!d.touch, userAgent: d.ua });
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript((d) => {
      window.requestAnimationFrame = () => 0;
      if (d.noFullscreen) for (const k of ['fullscreenEnabled', 'webkitFullscreenEnabled']) Object.defineProperty(Document.prototype, k, { get: () => false });
      if (d.standalone) Object.defineProperty(navigator, 'standalone', { get: () => true });
      if (d.seed && !sessionStorage.seeded) { sessionStorage.seeded = 1; for (const k in d.seed) localStorage.setItem(k, d.seed[k]); }
    }, d);
    await p.goto(await served(p, URL)); await p.waitForFunction(() => window.GAME, null, { timeout: 90000 });
    const ev = (f, a) => p.evaluate(f, a);
    // one tick of the screen code and the HUD without drawing the city
    const tick = () => ev(() => { const g = GAME; g.touch.hudT = 0; g.touch.update(g, 0.016); g.hud.last = {}; g.hud.updateText(g); g.screenMode.placedAt = -1e9; g.screenMode.update(g); });
    const reload = async () => { await p.reload(); await p.waitForFunction(() => window.GAME, null, { timeout: 90000 }); };
    const shown = (id) => ev((id) => { const e = document.getElementById(id); return !!e && !e.hidden && e.getBoundingClientRect().width > 0; }, id);
    const play = async () => { await ev(() => { GAME.renderer.render = () => {}; document.getElementById('btn-deploy').click(); }); await tick(); await tick(); };
    return { p, ctx, ev, tick, reload, shown, play };
  };
  const q = (o) => o.ev(() => ({ mode: GAME.quality.mode, name: GAME.renderer.q.name, saved: localStorage.getItem('neon_gfx'), trying: localStorage.getItem('neon_ultra_try'), failed: localStorage.getItem('neon_ultra_fail') }));

  console.log('== ULTRA is the default');
  let o = await open({});
  let s = await q(o);
  ok('a new player starts on ULTRA', s.mode === 'ultra' && s.name === 'ULTRA' && s.saved === null, s);
  ok('the graphics buttons say so', await o.ev(() => document.getElementById('btn-quality').textContent === '[ GRAPHICS: ULTRA ]'));
  ok('time of day starts on AUTO', await o.ev(() => GAME.tod.mode === 'auto' && document.getElementById('btn-time-toggle').textContent === '[ TIME: AUTO ]'));
  await o.ctx.close();
  o = await open({ seed: { neon_quality: 'high' } });
  s = await q(o); ok('HIGH saved while it was only the default moves to ULTRA', s.mode === 'ultra', s); await o.ctx.close();
  o = await open({ seed: { neon_quality: 'low' } });
  s = await q(o); ok('a lighter level chosen before is respected', s.mode === 'low', s); await o.ctx.close();
  o = await open({ seed: { neon_gfx: 'high', neon_quality: 'ultra' } });
  s = await q(o); ok('HIGH chosen from now on stays HIGH', s.mode === 'high' && s.trying === null, s); await o.ctx.close();

  console.log('== safety net if ULTRA kills the page');
  o = await open({});
  ok('a start on ULTRA is marked until it has proved itself', (await q(o)).trying === '1');
  await o.reload(); s = await q(o);
  ok('a normal reload is not mistaken for a crash', s.mode === 'ultra' && s.failed === null, s);
  await o.ev(() => { for (let i = 0; i < 60; i++) GAME.quality.tick(0.45, true, 2); });
  ok('after 20 seconds of play the mark is cleared', (await q(o)).trying === null);
  await o.ctx.close();
  o = await open({ seed: { neon_ultra_try: '1' } });
  s = await q(o); ok('after a crash: HIGH for this visit, nothing saved', s.mode === 'high' && s.saved === null && s.failed === '1', s);
  await o.play(); ok('and the player is told', await o.ev(() => /STOPPED ON ULTRA/.test(document.body.textContent)));
  await o.reload(); s = await q(o); ok('the next visit tries ULTRA again', s.mode === 'ultra' && s.trying === '1', s);
  await o.ctx.close();
  o = await open({ seed: { neon_ultra_try: '1', neon_ultra_fail: '1' } });
  s = await q(o); ok('a second crash keeps HIGH', s.mode === 'high' && s.saved === 'high', s); await o.ctx.close();

  console.log('== full-screen button');
  const corner = (o) => o.ev(() => { const e = document.getElementById('fs-btn'), r = e.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { right: innerWidth - r.right, bottom: innerHeight - r.bottom, top: r.top, w: r.width, h: r.height, onTop: e === t || e.contains(t) }; });
  o = await open({ seed: { neon_gfx: 'low' } });
  await o.tick(); let c = await corner(o);
  ok('title screen: bottom right, with its name', c.right < 20 && c.bottom < 20 && c.onTop && c.w > 100, c);
  await o.p.click('#fs-btn'); await o.p.waitForTimeout(400);
  ok('it goes full screen', await o.ev(() => !!document.fullscreenElement && document.getElementById('fs-btn').getAttribute('aria-label') === 'EXIT FULL SCREEN'));
  ok('without taking the keyboard focus', await o.ev(() => document.activeElement === document.body));
  await o.p.click('#fs-btn'); await o.p.waitForTimeout(400);
  ok('and back', await o.ev(() => !document.fullscreenElement && document.getElementById('fs-btn').getAttribute('aria-label') === 'FULL SCREEN'));
  await o.play(); c = await corner(o);
  ok('in play: small, under the radar', c.w < 40 && c.top > 100 && c.top < 300 && c.onTop, c);
  await o.ev(() => GAME.toggleControls(true)); await o.tick(); c = await corner(o);
  ok('pause menu: bottom right again, above the menu', c.right < 20 && c.bottom < 20 && c.onTop, c);
  await o.ev(() => { GAME.toggleControls(false); GAME.toggleMap(true); }); await o.tick();
  ok('out of the way on the map', !(await o.shown('fs-btn')));
  await o.ctx.close();

  // in play it must not sit on top of any control or read-out
  const clashes = (o) => o.ev(() => {
    const e = document.getElementById('fs-btn'), a = e.getBoundingClientRect(), hit = [];
    for (const t of document.querySelectorAll('#minimapCanvas, #hud-weather, #hud-top-left > *, #touch-ui .tc-btn, #touch-ui .tc-pad, #touch-ui .tc-stick')) {
      const r = t.getBoundingClientRect(); if (r.width && getComputedStyle(t).display !== 'none' && a.left < r.right - 1 && a.right > r.left + 1 && a.top < r.bottom - 1 && a.bottom > r.top + 1) hit.push(t.id || t.className);
    }
    return { hit, inside: a.left >= 0 && a.top >= 0 && a.right <= innerWidth && a.bottom <= innerHeight };
  });
  for (const [name, w, h] of [['iPhone sideways', 750, 342], ['small iPhone sideways', 568, 320], ['iPhone upright', 390, 664], ['Android sideways', 863, 360], ['iPad', 1194, 834]]) {
    o = await open({ w, h, touch: true, ua: name.startsWith('Android') ? UA.android : UA.iphone, seed: { neon_gfx: 'low', neon_portrait_ok: '1' } });
    await o.play();
    for (const pedals of [false, true]) {
      if (pedals) { await o.ev(() => { while (GAME.touch.drive !== 'pedals') GAME.touch.cycleMove(); }); await o.tick(); await o.tick(); }
      const k = await clashes(o); ok(name + (pedals ? ', pedals' : '') + ': clear of the controls', k.hit.length === 0 && k.inside && await o.shown('fs-btn'), k);
    }
    await o.ctx.close();
  }

  o = await open({ seed: { neon_gfx: 'low' } });
  await o.play(); await o.ev(() => { GAME.toggleControls(true); GAME.street.openPanel('settings'); }); await o.tick();
  ok('out of the way of the settings panel', !(await o.shown('fs-btn')));
  await o.ctx.close();
  // on every window size the menus keep their own space
  for (const [w, h, touch] of [[1440, 900, false], [1000, 600, false], [750, 342, true], [568, 320, true], [390, 664, true]]) {
    o = await open({ w, h, touch, ua: touch ? UA.iphone : undefined, seed: { neon_gfx: 'low' } }); await o.tick();
    const k = await o.ev(() => { const a = document.getElementById('fs-btn').getBoundingClientRect(), r = document.querySelector('#title-overlay .glass').getBoundingClientRect(); return { overlap: a.left < r.right - 1 && a.right > r.left + 1 && a.top < r.bottom - 1 && a.bottom > r.top + 1, inside: a.right <= innerWidth && a.bottom <= innerHeight }; });
    ok('title screen ' + w + 'x' + h + ': the button does not cover the menu', !k.overlap && k.inside, k); await o.ctx.close();
  }

  console.log('== where a browser cannot do full screen');
  o = await open({ w: 750, h: 342, touch: true, ua: UA.iphone, noFullscreen: true, seed: { neon_gfx: 'low' } });
  await o.tick(); await o.p.click('#fs-btn');
  ok('iPhone: the button shows the home-screen steps', await o.shown('fs-help'));
  await o.p.click('#fs-help-ok'); ok('and they close', !(await o.shown('fs-help')));
  await o.ctx.close();
  o = await open({ w: 750, h: 342, touch: true, ua: UA.iphone, noFullscreen: true, standalone: true, seed: { neon_gfx: 'low' } });
  await o.tick(); ok('opened from a home-screen icon: no button', !(await o.shown('fs-btn')) && await o.ev(() => document.getElementById('btn-fullscreen').hidden));
  await o.ctx.close();

  console.log('== turn your phone sideways');
  o = await open({ w: 390, h: 664, touch: true, ua: UA.iphone, noFullscreen: true, seed: { neon_gfx: 'low' } });
  ok('a phone held upright is asked to turn', await o.shown('rotate-nudge'));
  ok('iPhone has no rotate button (it cannot be done from a page)', !(await o.shown('rn-full')));
  await o.p.setViewportSize({ width: 664, height: 390 }); await o.p.waitForTimeout(250);
  ok('it goes away once the phone is sideways', !(await o.shown('rotate-nudge')));
  await o.play(); await o.p.setViewportSize({ width: 390, height: 664 }); await o.p.waitForTimeout(250);
  ok('turning upright mid-game asks again and pauses', await o.shown('rotate-nudge') && await o.ev(() => GAME.controlsOpen));
  await o.p.setViewportSize({ width: 664, height: 390 }); await o.p.waitForTimeout(250);
  ok('sideways again: message gone, still paused until you resume', !(await o.shown('rotate-nudge')) && await o.ev(() => GAME.controlsOpen));
  await o.ev(() => GAME.toggleControls(false));
  await o.p.setViewportSize({ width: 390, height: 664 }); await o.p.waitForTimeout(250);
  await o.p.click('#rn-portrait');
  ok('PLAY IN PORTRAIT closes it and carries on', !(await o.shown('rotate-nudge')) && await o.ev(() => !GAME.controlsOpen));
  await o.reload(); ok('and is remembered', !(await o.shown('rotate-nudge')));
  await o.ctx.close();
  for (const [name, d] of [['a tablet held upright', { w: 834, h: 1194, touch: true }], ['a narrow desktop window', { w: 500, h: 900 }]]) {
    o = await open({ ...d, seed: { neon_gfx: 'low' } }); ok(name + ' is left alone', !(await o.shown('rotate-nudge'))); await o.ctx.close();
  }
  o = await open({ w: 412, h: 839, touch: true, ua: UA.android, seed: { neon_gfx: 'low' } });
  ok('Android: offers full screen + rotate', await o.shown('rn-full'));
  await o.p.click('#rn-full'); await o.p.waitForTimeout(400);
  ok('which goes full screen', await o.ev(() => !!document.fullscreenElement));
  await o.ctx.close();
  o = await open({ w: 839, h: 412, touch: true, ua: UA.android, seed: { neon_gfx: 'low' } });
  await o.ev(() => { GAME.renderer.render = () => {}; }); await o.p.click('#btn-deploy'); await o.p.waitForTimeout(400);
  ok('Android phone: starting the game goes full screen', await o.ev(() => !!document.fullscreenElement && GAME.state === 'playing'));
  await o.ctx.close();
  o = await open({ w: 839, h: 412, touch: true, ua: UA.android, seed: { neon_gfx: 'low', neon_portrait_ok: '1' } });
  await o.ev(() => { GAME.renderer.render = () => {}; }); await o.p.click('#btn-deploy'); await o.p.waitForTimeout(400);
  ok('someone who once chose portrait still gets full screen when holding it sideways', await o.ev(() => !!document.fullscreenElement));
  await o.ctx.close();
  o = await open({ w: 412, h: 839, touch: true, ua: UA.android, seed: { neon_gfx: 'low', neon_portrait_ok: '1' } });
  await o.ev(() => { GAME.renderer.render = () => {}; }); await o.p.click('#btn-deploy'); await o.p.waitForTimeout(400);
  ok('but is left as they are when holding it upright', await o.ev(() => !document.fullscreenElement && GAME.state === 'playing'));
  await o.ctx.close();
  o = await open({ seed: { neon_gfx: 'low' } });
  await o.ev(() => { GAME.renderer.render = () => {}; }); await o.p.click('#btn-deploy'); await o.p.waitForTimeout(400);
  ok('a computer is not forced into full screen', await o.ev(() => !document.fullscreenElement && GAME.state === 'playing'));
  await o.ctx.close();

  ok('no errors', errs.length === 0, errs.slice(0, 3));
  console.log('RESULT ' + pass + ' passed, ' + fail + ' failed');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
