const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push('console.error: '+m.text()); });
  p.on('pageerror', e => errs.push('PAGEERROR: ' + e.message + '\n' + (e.stack||'').split('\n').slice(0,6).join('\n')));
  await p.goto(require('url').pathToFileURL(require('path').join(__dirname, '..', 'index.html')).href);
  await p.waitForTimeout(1500);   // attract soak
  console.log('attract ok', await p.evaluate(()=>({t:GAME.time|0,state:GAME.state})));
  await p.click('#btn-deploy');
  await p.waitForTimeout(200);
  const out = await p.evaluate(() => {
    const g = GAME, pl = g.player, keys = ['ArrowUp','ArrowLeft','ArrowDown','ArrowRight','Space','ShiftLeft'];
    const stats = { deaths:0, respawns:0, enters:0, missionsStarted:0, maxWanted:0, explosions:0, steps:0 };
    let rk = new Set();
    const rnd = (n)=>Math.random()*n;
    for (let i=0;i<60*240;i++) {
      if (i%20===0) { rk = new Set(); for (const k of keys) if (Math.random()<0.4 || (k==='ArrowUp'&&Math.random()<0.75)) rk.add(k); Input.keys = rk; }
      if (i%90===0) { Input.pressed.add(['KeyE','KeyQ','KeyR','KeyT','KeyG','Digit1','Digit2','Digit3'][(Math.random()*8)|0]); }
      if (i%500===250) { pl.cash += 500; for (let s=2;s<5;s++){pl.owned[s]=true; pl.ammo[s]=Math.max(pl.ammo[s],10);} Input.mouseDown = Math.random()<0.5; Input.mouseX = rnd(1280); Input.mouseY = rnd(720); }
      if (i%1200===600) { const b = g.world.beacons[(Math.random()*5)|0]; const tgt = pl.inVehicle||pl; tgt.x=b.x; tgt.y=b.y; if(pl.inVehicle){pl.x=b.x;pl.y=b.y;} }
      if (i%1500===700) { g.police.setWanted(1+((Math.random()*5)|0), g); }
      if (g.state==='dead') { stats.deaths++; g.respawn(); stats.respawns++; }
      g.step(1/60); Input.endFrame(); stats.steps++;
      if (g.police.wantedLevel>stats.maxWanted) stats.maxWanted=g.police.wantedLevel;
    }
    Input.keys = new Set(); Input.mouseDown=false;
    g.renderer.render(g);
    return { stats, vehicles:g.vehicles.length, particles:g.particles.list.length, bullets:g.bullets.length, peds:g.peds.length, cash:pl.cash|0, done:[...g.missions.done] };
  });
  console.log(JSON.stringify(out));
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
