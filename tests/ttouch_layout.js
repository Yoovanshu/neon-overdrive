const { chromium } = require('playwright');
const SIZES = [['ipad-land-11', 1194, 834], ['ipad-9.7-land', 1024, 768], ['ipad-pro-12.9-land', 1366, 1024], ['ipad-port-11', 834, 1194], ['ipad-mini-port', 744, 1133], ['phone-land', 844, 390]];
(async () => {
  const b = await chromium.launch();
  for (const [name, W, H] of SIZES) {
    const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const p = await ctx.newPage(); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(require('url').pathToFileURL(require('path').join(__dirname, '..', 'index.html')).href); await p.waitForFunction(() => window.GAME, null, { timeout: 60000 });
    await p.waitForTimeout(300);
    const box = await p.locator('#btn-deploy').boundingBox();
    await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await p.waitForTimeout(1000);
    const res = await p.evaluate(() => {
      const R = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
      const ctl = {};
      for (const el of document.querySelectorAll('#touch-ui .tc-btn, #tc-fire, #tc-stick')) ctl[el.id] = R(el);
      const hud = {}; for (const id of ['hud-top-left', 'hud-top-right', 'hud-bottom-left', 'hud-bottom-right', 'shop-banner']) { const e = document.getElementById(id); if (e && !e.hidden) hud[id] = R(e); }
      const ov = (a, b) => !(a.r <= b.x || b.r <= a.x || a.b <= b.y || b.b <= a.y);
      const issues = [];
      const W = innerWidth, H = innerHeight;
      for (const [k, r] of Object.entries(ctl)) { if (r.x < -1 || r.y < -1 || r.r > W + 1 || r.b > H + 1) issues.push('OFFSCREEN ' + k + ' ' + JSON.stringify([r.x | 0, r.y | 0, r.r | 0, r.b | 0])); }
      const ks = Object.keys(ctl);
      for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) if (ov(ctl[ks[i]], ctl[ks[j]])) issues.push('CTL-OVERLAP ' + ks[i] + ' x ' + ks[j]);
      for (const [h, hr] of Object.entries(hud)) for (const k of ks) if (k !== 'tc-stick' && ov(hr, ctl[k])) issues.push('HUD-OVERLAP ' + h + ' x ' + k);
      for (const [h, hr] of Object.entries(hud)) if (ov(hr, ctl['tc-stick'])) issues.push('HUD-OVERLAP ' + h + ' x tc-stick');
      return { issues, u: GAME.touch.u };
    });
    console.log(name, W + 'x' + H, 'u=' + res.u.toFixed(2), res.issues.length ? '\n   ' + res.issues.join('\n   ') : 'clean', errs.length ? 'ERR ' + errs.join(';') : '');
    await p.screenshot({ path: `zt_${name}.png` });
    await ctx.close();
  }
  await b.close();
})();
