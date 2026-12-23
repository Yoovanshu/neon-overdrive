const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 640, height: 360 } }); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto(process.argv[2]); await p.waitForFunction(()=>window.GAME, null, {timeout:60000});
  await p.click('#btn-deploy'); await p.waitForTimeout(300);
  const out = await p.evaluate((id) => {
    const g = GAME, pl = g.player; pl.hurt=function(){};
    g.vehicles = []; const c = new Vehicle(id, 6400, 3200, 0); c.collideStatic=function(){}; g.vehicles.push(c); pl.x=c.x; pl.y=c.y; pl.enterVehicle(c, g);
    const rows = []; const sched = (f)=>{ const k=new Set(); if (f<150) k.add('ArrowUp'); else if (f<200){ k.add('ArrowUp'); k.add('ArrowRight'); } else if (f<260){ k.add('ArrowUp'); k.add('ArrowLeft'); k.add('Space'); } else if (f<330) { k.add('ArrowUp'); } else if (f<390) { k.add('ArrowDown'); } return k; };
    for (let f=0; f<420; f++) { Input.keys = sched(f); g.step(1/60); Input.endFrame(); if (f%15===14) rows.push(`f${f} sp=${Math.round(c.forwardSpeed)} lat=${Math.round(c.lateralSpeed)} steer=${c.steer.toFixed(2)} yaw=${c.yawRate.toFixed(2)} db=${c.driftBlend.toFixed(2)} drift=${c.isDrifting?1:0} roll=${(c.visR||0).toFixed(3)} lon=${Math.round(c.lonAcc)} ang=${c.angle.toFixed(2)}`); }
    Input.keys = new Set(); return rows;
  }, process.argv[3]||'sedan');
  console.log(out.join('\n')); await b.close(); })();
