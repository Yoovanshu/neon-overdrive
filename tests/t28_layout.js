// Touch layout editor: drag / resize / reset, persistence per orientation, controls keep working where they were put.
// run: node t28_layout.js [path/to/index.html]
const { chromium } = require('playwright');
const served = require('./served');
const URL = process.argv[2] || require('url').pathToFileURL(require('path').join(__dirname, '..', 'index.html')).href;
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS', name, extra !== undefined ? JSON.stringify(extra) : ''); } else { fail++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra) : ''); } };
const near = (a, b, t) => Math.abs(a - b) <= t;
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  const errs = []; p.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  const cdp = await ctx.newCDPSession(p);
  const fingers = {};
  const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: Object.entries(fingers).map(([id, pt]) => ({ x: pt.x, y: pt.y, id: +id })) });
  const down = async (id, x, y) => { fingers[id] = { x, y }; await send('touchStart'); };
  const move = async (id, x, y) => { fingers[id] = { x, y }; await send('touchMove'); };
  const up = async (id) => { const pt = fingers[id]; if (!pt) return; delete fingers[id]; await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: pt.x, y: pt.y, id: +id }] }); };
  const box = (sel) => p.locator(sel).boundingBox();
  const center = async (sel) => { const bx = await box(sel); return { x: bx.x + bx.width / 2, y: bx.y + bx.height / 2, w: bx.width, h: bx.height }; };
  const tapAt = async (x, y) => { await down(9, x, y); await up(9); };
  const tapSel = async (sel) => { const c = await center(sel); await tapAt(c.x, c.y); };
  const drag = async (sel, x, y, grabDx = 0, grabDy = 0) => {
    const c = await center(sel); await down(3, c.x + grabDx, c.y + grabDy);
    for (let i = 1; i <= 4; i++) await move(3, c.x + grabDx + (x - c.x) * i / 4, c.y + grabDy + (y - c.y) * i / 4);
    await up(3);
  };
  const frame = () => p.evaluate(() => { GAME.touch.update(GAME, 0.016); });
  const ev = (f, a) => p.evaluate(f, a);
  const boot = async () => { await p.waitForFunction(() => window.GAME, null, { timeout: 60000 }); await p.waitForTimeout(400); };
  const play = async () => {
    await ev(() => { GAME.startFromTitle ? GAME.startFromTitle() : document.getElementById('btn-deploy').click(); });
    await p.waitForFunction(() => GAME.state === 'playing', null, { timeout: 20000 });
    await ev(() => { const g = GAME; g.renderer.render = () => {}; g.player.hurt = function () {}; g.traffic.update = () => {}; g.police.update = () => {}; g.vehicles = []; g.peds = []; g.footCops = []; g.animals = []; g.bullets = []; g.missions.beaconCool = 99999; });
    await frame();
  };

  await p.goto(await served(p, URL)); await boot();
  await ev(() => { localStorage.removeItem('neon_touch_layout_v1'); localStorage.setItem('neon_touch_ui_v2', '1'); localStorage.removeItem('neon_save_v1'); });
  await p.reload(); await boot(); await play();

  console.log('== entry from the pause menu');
  const def = { fire: await center('#tc-fire'), use: await center('#tc-use'), drift: await center('#tc-drift'), stick: await center('#tc-stick'), util: await center('#tc-util') };
  ok('layout button shown in menu when touch is on', await ev(() => !document.getElementById('btn-touch-layout').hidden));
  await tapSel('#tc-menu'); await p.waitForTimeout(100);
  ok('menu opened', await ev(() => GAME.controlsOpen));
  await ev(() => document.getElementById('btn-touch-layout').click()); await frame();
  let r = await ev(() => ({ le: GAME.layoutEdit, co: GAME.controlsOpen, ed: document.getElementById('touch-ui').classList.contains('editing'), vis: !document.getElementById('touch-ui').hidden, layer: !document.querySelector('.tc-edit').hidden, bar: !document.querySelector('.tc-editbar').hidden, z: getComputedStyle(document.getElementById('touch-ui')).zIndex, menu: document.getElementById('controls-overlay').hidden }));
  ok('editor opens over the game, menu closes', r.le && !r.co && r.ed && r.vis && r.layer && r.bar && r.menu, r);
  ok('editor sits above every overlay', +r.z >= 60, r.z);
  ok('items tagged (9 in the joystick set, pedals hidden)', await ev(() => [...document.querySelectorAll('.tc-ed-item')].filter((e) => e.getBoundingClientRect().width > 0).length) === 9);
  // the world is frozen while editing
  await ev(() => { const pl = GAME.player; pl.x = 1200; pl.y = 6650; pl.vx = 300; pl.vy = 0; });
  const fx = await ev(() => { const x0 = GAME.player.x; for (let i = 0; i < 30; i++) { GAME.step(1 / 60); Input.endFrame(); } return { x0, x1: GAME.player.x, paused: GAME.sound.paused !== undefined ? GAME.sound.paused : null }; });
  ok('game paused while editing', fx.x0 === fx.x1, fx);

  console.log('== drag');
  await drag('#tc-fire', 600, 420, 12, -8);        // grab off-centre: no jump
  let c = await center('#tc-fire');
  ok('fire pad dropped where the finger went', near(c.x, 600, 3) && near(c.y, 420, 3), c);
  r = await ev(() => JSON.parse(localStorage.getItem('neon_touch_layout_v1')));
  ok('saved immediately (fractions of the screen)', r && r.land && r.land.fire && near(r.land.fire.x, 600 / 1180, 0.004) && near(r.land.fire.y, 420 / 820, 0.004), r && r.land.fire);
  ok('pad keeps its size', near(c.w, def.fire.w, 1), { w: c.w, def: def.fire.w });
  ok('dragged item is selected', await ev(() => GAME.touch.sel === 'fire' && document.getElementById('tc-fire').classList.contains('tc-ed-sel')));
  ok('selection label', /FIRE PAD/.test(await ev(() => document.querySelector('.ed-sel').textContent)));
  await drag('#tc-use', 2000, -400);               // flung off screen: clamped fully on-screen
  c = await center('#tc-use');
  ok('dragging past the edge keeps it fully on screen', near(c.x + c.w / 2, 1180, 1) && near(c.y - c.h / 2, 0, 1), c);
  await drag('#tc-use', 980, 300);
  c = await center('#tc-use');
  ok('use button moved', near(c.x, 980, 3) && near(c.y, 300, 3), c);

  console.log('== resize');
  await tapSel('#tc-use');
  const uw0 = (await center('#tc-use')).w;
  for (let i = 0; i < 3; i++) await ev(() => [...document.querySelectorAll('.tc-editbar button')].find(b => b.textContent === '+').click());
  c = await center('#tc-use');
  ok('+ makes it bigger (130%)', near(c.w / uw0, 1.3, 0.03) && await ev(() => GAME.touch.kOf('use')) === 1.3, { ratio: +(c.w / uw0).toFixed(3) });
  ok('stays centred while resizing', near(c.x, 980, 3) && near(c.y, 300, 3), c);
  ok('label shows %', /130%/.test(await ev(() => document.querySelector('.ed-sel').textContent)));
  ok('text scales with the button', await ev(() => parseFloat(getComputedStyle(document.querySelector('#tc-use b')).fontSize)) > 14);
  for (let i = 0; i < 12; i++) await ev(() => [...document.querySelectorAll('.tc-editbar button')].find(b => b.textContent === '+').click());
  ok('max size 180%', await ev(() => GAME.touch.kOf('use')) === 1.8);
  for (let i = 0; i < 20; i++) await ev(() => [...document.querySelectorAll('.tc-editbar button')].find(b => b.textContent === '−').click());
  ok('min size 60%', await ev(() => GAME.touch.kOf('use')) === 0.6);
  for (let i = 0; i < 7; i++) await ev(() => [...document.querySelectorAll('.tc-editbar button')].find(b => b.textContent === '+').click());
  ok('back to 130%', await ev(() => GAME.touch.kOf('use')) === 1.3);
  // pinch the fire pad
  c = await center('#tc-fire');
  await down(3, c.x, c.y); await up(3);                       // select
  await down(3, c.x - 30, c.y); await down(4, c.x + 30, c.y);
  await move(4, c.x + 50, c.y); await move(3, c.x - 50, c.y); // 60 → 100 px apart
  await up(4); await up(3);
  r = await ev(() => GAME.touch.kOf('fire'));
  ok('pinch out grows the selected control', near(r, 100 / 60, 0.05), r);
  const fireAfterPinch = await center('#tc-fire');
  ok('pinch keeps it in place', near(fireAfterPinch.x, 600, 4) && near(fireAfterPinch.y, 420, 4), fireAfterPinch);
  await down(3, c.x - 50, c.y); await down(4, c.x + 50, c.y); await move(4, c.x + 25, c.y); await move(3, c.x - 25, c.y); await up(4); await up(3);
  r = await ev(() => GAME.touch.kOf('fire'));
  ok('pinch in shrinks it', near(r, 1.667 * 0.5, 0.06), r);
  await ev(() => GAME.touch.setScale('fire', 1.2)); await ev(() => GAME.touch.afterEdit());

  console.log('== editor bar keeps out of the way');
  const bar0 = await box('.tc-editbar');
  ok('bar starts at the top', bar0.y < 120, bar0);
  { const c0 = await center('#tc-frag'); await down(3, c0.x, c0.y); await move(3, 590, bar0.y + bar0.height / 2);
    ok('bar fades + ignores touches while dragging', await ev(() => document.getElementById('touch-ui').classList.contains('dragging') && getComputedStyle(document.querySelector('.tc-editbar')).pointerEvents === 'none'));
    await up(3); }
  await p.waitForTimeout(300);
  const bar1 = await box('.tc-editbar'), fr = await box('#tc-frag');
  ok('bar moves when a control is dropped under it', bar1.y > bar0.y + 50 && !(fr.y < bar1.y + bar1.height && fr.y + fr.height > bar1.y), { bar: bar1, frag: fr, spot: await ev(() => GAME.touch.barSpot) });
  ok('not dragging after release', await ev(() => !document.getElementById('touch-ui').classList.contains('dragging')));
  await tapSel('#tc-frag'); await ev(() => [...document.querySelectorAll('.tc-editbar button')].find(b => /reset this/i.test(b.textContent)).click());
  await p.waitForTimeout(300);
  ok('bar returns to the top once clear', (await box('.tc-editbar')).y < 120);

  console.log('== stick + menu column');
  await drag('#tc-stick', 330, 360);
  c = await center('#tc-stick');
  ok('stick moved', near(c.x, 330, 3) && near(c.y, 360, 3), c);
  const mz = await box('#tc-movezone');
  ok('stick touch area follows the stick', mz.x <= 330 - c.w && mz.x + mz.width >= 330 + c.w && mz.y <= 360 - c.h && mz.y + mz.height >= 360 + c.h, mz);
  await drag('#tc-util', 600, 120, 0, -40);
  r = await ev(() => { const e = document.getElementById('tc-util'); return { tr: e.style.transform, top: e.getBoundingClientRect().top }; });
  ok('menu column moved', r.tr === 'none' && r.top < 140, r);

  console.log('== overlap warning + reset');
  const nitro = await center('#tc-nitro');
  await drag('#tc-drift', nitro.x + 10, nitro.y);
  r = await ev(() => ({ d: document.getElementById('tc-drift').classList.contains('tc-ed-bad'), n: document.getElementById('tc-nitro').classList.contains('tc-ed-bad'), w: document.querySelector('.ed-sel').classList.contains('warn'), t: document.querySelector('.ed-sel').textContent }));
  ok('overlapping controls are flagged', r.d && r.n && r.w && /overlap/i.test(r.t), r);
  await tapSel('#tc-drift');
  await ev(() => [...document.querySelectorAll('.tc-editbar button')].find(b => /reset this/i.test(b.textContent)).click());
  c = await center('#tc-drift');
  ok('RESET THIS puts it back', near(c.x, def.drift.x, 1) && near(c.y, def.drift.y, 1), { c, def: def.drift });
  r = await ev(() => ({ d: document.getElementById('tc-drift').classList.contains('tc-ed-bad'), w: document.querySelector('.ed-sel').classList.contains('warn'), saved: JSON.parse(localStorage.getItem('neon_touch_layout_v1')).land.drift }));
  const bad = await ev(() => Object.keys(GAME.touch.items).filter((k) => GAME.touch.items[k].classList.contains('tc-ed-bad')));
  ok('its overlap clears, entry removed', !r.d && !bad.includes('drift') && !bad.includes('nitro') && r.saved === undefined, { r, bad });
  // tapping empty space deselects
  await p.waitForFunction(() => !document.querySelector('.tc-editbar').getAnimations().length, null, { timeout: 30000 }).catch(() => {});   // bar finished sliding
  const empty = await ev(() => { for (let y = 620; y > 200; y -= 40) for (let x = 760; x > 200; x -= 60) { const e = document.elementFromPoint(x, y); if (e && e.classList.contains('tc-edit') && !GAME.touch.hitItem(x, y)) return { x, y }; } return null; });
  await tapAt(empty.x, empty.y);
  ok('tap on empty space deselects', await ev(() => GAME.touch.sel === null && document.querySelectorAll('.tc-ed-sel').length === 0 && document.querySelector('.tc-editbar button').disabled !== undefined));
  ok('- / + / reset disabled with nothing selected', await ev(() => [...document.querySelectorAll('.tc-editbar button')].filter(b => b.disabled).length === 3));

  console.log('== done → controls work in their new spots');
  await ev(() => [...document.querySelectorAll('.tc-editbar button')].find(b => /done/i.test(b.textContent)).click()); await frame();
  r = await ev(() => ({ le: GAME.layoutEdit, ed: document.getElementById('touch-ui').classList.contains('editing'), layer: document.querySelector('.tc-edit').hidden, vis: !document.getElementById('touch-ui').hidden, toast: document.body.innerText.includes('TOUCH LAYOUT SAVED') }));
  ok('DONE closes the editor and resumes', !r.le && !r.ed && r.layer && r.vis, r);
  ok('saved toast', r.toast);
  const fx2 = await ev(() => { const pl = GAME.player; pl.x = 1200; pl.y = 6650; pl.vx = 300; pl.vy = 0; const x0 = pl.x; for (let i = 0; i < 10; i++) { GAME.step(1 / 60); Input.endFrame(); } return { x0, x1: GAME.player.x }; });
  ok('game runs again', fx2.x1 !== fx2.x0, fx2);
  // fire pad at its new spot
  await down(5, 600, 420);
  r = await ev(() => ({ f: Input.fireBtn, md: Input.mouseDown }));
  ok('fire pad fires from its new position', r.f && r.md, r);
  await move(5, 680, 420);
  r = await ev(() => ({ s: Input.aimStick, ax: Input.aimX }));
  ok('aim drag works there (radius scaled with size)', r.s && r.ax > 0.9, r);
  await up(5);
  ok('released', await ev(() => !Input.fireBtn));
  // stick at its new spot
  await ev(() => { const g = GAME, pl = g.player; pl.x = 1200; pl.y = 6650; pl.vx = pl.vy = 0; g.cam.yaw = 0; });
  await down(6, 330, 360); await move(6, 330, 270);
  r = await ev(() => ({ ay: Input.axisY, act: document.getElementById('tc-stick').classList.contains('active') }));
  ok('joystick works where it was put', r.ay < -0.9 && r.act, r);
  await up(6);
  c = await center('#tc-stick');
  ok('stick snaps back to its custom home', near(c.x, 330, 3) && near(c.y, 360, 3) && await ev(() => Input.axisY === 0), c);
  // the old default spot no longer moves the player
  await down(6, def.stick.x, def.stick.y); await move(6, def.stick.x, def.stick.y - 90);
  ok('old stick area is free', await ev(() => Input.axisY) === 0);
  await up(6);
  // USE button where it was moved (scaled 130%)
  await down(7, 980, 300);
  ok('USE presses from its new spot', await ev(() => Input.keys.has ? Input.keys.has('KeyE') : !!Input.keys['KeyE']));
  await up(7); await p.waitForTimeout(150);
  ok('USE released', await ev(() => !(Input.keys.has ? Input.keys.has('KeyE') : !!Input.keys['KeyE'])));

  console.log('== persistence');
  await p.reload(); await boot(); await play();
  c = await center('#tc-fire');
  ok('fire pad position survives a reload', near(c.x, 600, 3) && near(c.y, 420, 3), c);
  ok('fire pad size survives', near(c.w, def.fire.w * 1.2, 2), { w: c.w, want: def.fire.w * 1.2 });
  c = await center('#tc-use');
  ok('use button position + size survive', near(c.x, 980, 3) && near(c.y, 300, 3) && near(c.w, uw0 * 1.3, 2), c);
  c = await center('#tc-drift');
  ok('reset control stays default', near(c.x, def.drift.x, 1) && near(c.y, def.drift.y, 1));
  const mz2 = await box('#tc-movezone');
  ok('stick zone restored after reload', mz2.x < 330 && mz2.x + mz2.width > 330 && mz2.y < 360 && mz2.y + mz2.height > 360, mz2);

  console.log('== portrait has its own layout');
  await p.setViewportSize({ width: 820, height: 1180 }); await p.waitForTimeout(300); await frame();
  const pdef = await center('#tc-fire');
  ok('portrait starts from the default layout', pdef.x > 820 - pdef.w - 60 && pdef.y > 1180 - pdef.h - 80, pdef);
  await ev(() => GAME.startLayoutEdit()); await frame();
  ok('editor labels the portrait layout', /portrait/i.test(await ev(() => document.querySelector('.ed-sel').textContent)));
  await drag('#tc-fire', 410, 800);
  await ev(() => GAME.endLayoutEdit()); await frame();
  c = await center('#tc-fire');
  ok('portrait edit applied', near(c.x, 410, 3) && near(c.y, 800, 3), c);
  await p.setViewportSize({ width: 1180, height: 820 }); await p.waitForTimeout(300); await frame();
  c = await center('#tc-fire');
  ok('back to landscape: landscape layout restored', near(c.x, 600, 3) && near(c.y, 420, 3), c);
  r = await ev(() => JSON.parse(localStorage.getItem('neon_touch_layout_v1')));
  ok('both orientations saved', r.port.fire && r.land.fire && near(r.port.fire.x, 0.5, 0.01));
  // smaller screen: saved spots scale with it and stay on screen
  await p.setViewportSize({ width: 900, height: 600 }); await p.waitForTimeout(300); await frame();
  c = await center('#tc-use');
  ok('smaller screen: positions scale, still fully on screen', near(c.x, 980 / 1180 * 900, 4) && c.y - c.h / 2 >= 0 && c.x + c.w / 2 <= 900, c);
  await p.setViewportSize({ width: 1180, height: 820 }); await p.waitForTimeout(300); await frame();

  console.log('== escape / keyboard / reset all');
  await ev(() => GAME.startLayoutEdit()); await frame();
  await p.keyboard.press('KeyJ'); await frame();
  ok('J does not switch touch off mid-edit', await ev(() => GAME.touch.enabled && GAME.layoutEdit));
  await ev(() => [...document.querySelectorAll('.tc-editbar button')].find(b => /reset all/i.test(b.textContent)).click());
  c = await center('#tc-fire');
  ok('RESET ALL restores defaults', near(c.x, def.fire.x, 1) && near(c.y, def.fire.y, 1) && near(c.w, def.fire.w, 1), c);
  c = await center('#tc-stick');
  ok('stick back home too', near(c.x, def.stick.x, 1) && near(c.y, def.stick.y, 1), c);
  r = await ev(() => { const z = document.getElementById('tc-movezone'); return { l: z.style.left, w: z.style.width, u: document.getElementById('tc-util').style.transform }; });
  ok('inline styles cleared', r.l === '' && r.w === '' && r.u === '', r);
  await p.keyboard.press('Escape'); await ev(() => { GAME.step(1 / 60); Input.endFrame(); }); await frame();
  ok('Escape leaves the editor (and does not open the menu)', await ev(() => !GAME.layoutEdit && !GAME.controlsOpen));
  r = await ev(() => JSON.parse(localStorage.getItem('neon_touch_layout_v1')));
  ok('landscape cleared, portrait kept', Object.keys(r.land).length === 0 && !!r.port.fire, r);

  console.log('== entry works with touch OFF (turns it on) and button hides when off');
  await ev(() => GAME.touch.setEnabled(false, true));
  ok('layout button hidden with touch off', await ev(() => document.getElementById('btn-touch-layout').hidden));
  await ev(() => GAME.startLayoutEdit()); await frame();
  ok('starting the editor turns touch on', await ev(() => GAME.touch.enabled && GAME.layoutEdit && !document.getElementById('touch-ui').hidden));
  await ev(() => GAME.endLayoutEdit()); await frame();

  console.log('== corrupt storage is ignored');
  await ev(() => localStorage.setItem('neon_touch_layout_v1', '{bad json'));
  await p.reload(); await boot(); await play();
  c = await center('#tc-fire');
  ok('bad saved data falls back to defaults', near(c.x, def.fire.x, 1) && near(c.y, def.fire.y, 1), c);

  ok('no page errors', errs.length === 0, errs.slice(0, 5));
  console.log(`\nRESULT ${pass} passed, ${fail} failed`);
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
