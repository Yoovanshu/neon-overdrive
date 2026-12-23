const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1100, height: 620 } }); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0,400)); });
  p.on('pageerror', e => errs.push('PAGEERROR: ' + e.message + '\n' + (e.stack||'').split('\n').slice(0,6).join('\n')));
  await p.goto(require('url').pathToFileURL(require('path').join(__dirname, '..', 'index.html')).href);
  await p.waitForTimeout(500);
  await p.click('#btn-deploy');
  await p.waitForTimeout(400);
  const a = await p.evaluate(()=>({x:GAME.player.x|0,y:GAME.player.y|0,yaw:GAME.cam.yaw.toFixed(2)}));
  await p.keyboard.down('KeyW'); await p.waitForTimeout(700); await p.keyboard.up('KeyW');
  const b1 = await p.evaluate(()=>({x:GAME.player.x|0,y:GAME.player.y|0,yaw:GAME.cam.yaw.toFixed(2)}));
  await p.mouse.move(500,300); await p.mouse.down({button:'right'}); await p.mouse.move(700,300,{steps:5}); await p.mouse.up({button:'right'});
  await p.waitForTimeout(200);
  const c = await p.evaluate(()=>({yaw:GAME.cam.yaw.toFixed(2)}));
  await p.keyboard.down('KeyD'); await p.waitForTimeout(500); await p.keyboard.up('KeyD');
  const d = await p.evaluate(()=>({x:GAME.player.x|0,y:GAME.player.y|0}));
  console.log({a,b1,c,d});
  // aim point under cursor
  await p.mouse.move(800,420); await p.waitForTimeout(150);
  console.log('mouseWorld', await p.evaluate(()=>[Input.mouseWorld.x|0,Input.mouseWorld.y|0, GAME.player.x|0, GAME.player.y|0]));
  // perf of CPU side
  const perf = await p.evaluate(()=>{ const g=GAME; g.player.hurt=function(){}; g.police.setWanted(5,g); const r=g.renderer; let t=0,n=0; for(let i=0;i<200;i++){ g.step(1/60); const a=performance.now(); r.lighting.begin(); r.collectLights(g); r.dyn.clear(); r.fxA.clear(); r.fxB.clear(); r.ptA.clear(); r.ptB.clear(); r.buildDynamic(g); t+=performance.now()-a; n++; } return {buildMs:(t/n).toFixed(2), dynVerts:r.dyn.n, fxA:r.fxA.n, fxB:r.fxB.n, pts:r.ptB.n+r.ptA.n}; });
  console.log(perf);
  console.log(errs.join('\n')||'no errors');
  await b.close();
})();
