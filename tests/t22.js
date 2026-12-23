const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 800, height: 450 } }); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  await p.goto(require('url').pathToFileURL(require('path').join(__dirname, '..', 'index.html')).href);
  await p.waitForFunction(()=>window.GAME, null, {timeout:60000});
  await p.click('#btn-deploy'); await p.waitForTimeout(500);
  const y0 = await p.evaluate(()=>GAME.player.y);
  await p.keyboard.down('KeyW'); await p.keyboard.down('KeyA'); await p.waitForTimeout(800); await p.keyboard.up('KeyW'); await p.keyboard.up('KeyA');
  const y1 = await p.evaluate(()=>GAME.player.y);
  console.log('WASD only: moved', Math.abs(y1-y0).toFixed(1));
  // diagonal smoothness: hold Up+Right for 1.2s and sample velocity heading continuity
  await p.keyboard.down('ArrowUp'); await p.waitForTimeout(300); await p.keyboard.down('ArrowRight');
  const samples=[]; for(let i=0;i<8;i++){ await p.waitForTimeout(120); samples.push(await p.evaluate(()=>{const pl=GAME.player; return +(Math.atan2(pl.vy,pl.vx)).toFixed(2);})); }
  await p.keyboard.up('ArrowUp'); await p.keyboard.up('ArrowRight');
  console.log('heading samples', samples.join(' '));
  await b.close();
})();
