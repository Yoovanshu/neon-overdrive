// handling metrics harness: node th.js [label]
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 640, height: 360 } }); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
  await p.goto(require('url').pathToFileURL(require('path').join(__dirname, '..', 'index.html')).href);
  await p.waitForFunction(()=>window.GAME, null, {timeout:60000});
  await p.click('#btn-deploy'); await p.waitForTimeout(300);
  const res = await p.evaluate(() => {
    const g = GAME, pl = g.player; pl.hurt = function(){};
    const ids = ['valkyrie','sedan','hatch','muscle','supercar','bus','scooter','sportbike','tank','pickup'].filter(i=>VEHICLES[i]);
    const out = {};
    // open flat spot far from buildings: find using freePoint-like scan
    const open = (()=>{ for (let k=0;k<400;k++){ const x=1000+Math.random()*12000, y=1000+Math.random()*12000; let ok=true; for(const b of g.world.spatial.queryRect(x-900,y-900,1800,1800)){ ok=false; break;} if(ok) return [x,y]; } return null; })();
    for (const id of ids) {
      const spec = VEHICLES[id];
      const pos = open || [8000, 8000];
      const mk = () => { const c = new Vehicle(id, pos[0], pos[1], 0); c.invuln = 999; c.collideStatic = function(){}; g.vehicles.push(c); return c; };
      const stepV = (c, n) => { for (let i=0;i<n;i++){ c.update(1/60, g); } };
      const rec = {};
      // 0->top
      let c = mk(); c.throttle = 1; let t=0, t60=null, t90=null, peak=0;
      for (let i=0;i<60*30;i++){ c.update(1/60,g); t+=1/60; const s=Math.abs(c.forwardSpeed); peak=Math.max(peak,s); if(t60===null && s>=spec.maxSpeed*0.6) t60=t; if(t90===null && s>=spec.maxSpeed*0.9) t90=t; }
      rec.top = Math.round(peak); rec.max=spec.maxSpeed; rec.t60=t60&&+t60.toFixed(2); rec.t90=t90&&+t90.toFixed(2);
      // brake 0.8*max -> 0
      c.x=pos[0]; c.y=pos[1]; c.angle=0; c.vx=spec.maxSpeed*0.8; c.vy=0; c.throttle=0; c.brake=1; let tb=0, dist=0; for(let i=0;i<60*20;i++){ const sx=c.x; c.update(1/60,g); dist+=Math.abs(c.x-sx); tb+=1/60; if (c.speed<5) break; }
      rec.brakeT=+tb.toFixed(2); rec.brakeD=Math.round(dist);
      // coast from 0.5 max
      c.brake=0; c.throttle=0; c.x=pos[0]; c.y=pos[1]; c.vx=spec.maxSpeed*0.5; c.vy=0; c.angle=0; let tc=0; for(let i=0;i<60*20;i++){ c.update(1/60,g); tc+=1/60; if(c.speed<10) break; } rec.coastT=+tc.toFixed(1);
      // steady-state turn at 60% speed, full steer: yaw rate & lateral
      for (const frac of [0.3, 0.6, 0.9]) {
        const c2 = mk(); c2.x=pos[0]; c2.y=pos[1]; c2.angle=0; c2.vx=spec.maxSpeed*frac; c2.vy=0; c2.throttle=0.6; c2.steer=1;
        let a0=0, maxLat=0, maxSlip=0, drift=0; for (let i=0;i<60*1.2;i++){ c2.update(1/60,g); c2.steer=1; maxLat=Math.max(maxLat,Math.abs(c2.lateralSpeed)); if(c2.isDrifting) drift++; }
        // measure yaw over 0.5s
        const aS = c2.angle; for (let i=0;i<30;i++){ c2.update(1/60,g); c2.steer=1; } const yaw=(c2.angle-aS)/0.5;
        rec['turn'+Math.round(frac*100)] = { yaw:+yaw.toFixed(2), lat:Math.round(maxLat), drift, spd:Math.round(c2.speed) };
      }
      // handbrake drift entry at 0.7 max w/ steer 1 for 1.2s then release steer & handbrake: time to straighten
      { const c3 = mk(); c3.x=pos[0]; c3.y=pos[1]; c3.angle=0; c3.vx=spec.maxSpeed*0.7; c3.vy=0; c3.throttle=0.5; c3.steer=1; c3.handbrake=true; let dr=0; for (let i=0;i<72;i++){ c3.update(1/60,g); c3.steer=1; c3.handbrake=true; if(c3.isDrifting) dr++; }
        const slip0 = Math.atan2(Math.abs(c3.lateralSpeed), Math.abs(c3.forwardSpeed)+1);
        c3.steer=0; c3.handbrake=false; let tr=null; for (let i=0;i<60*4;i++){ c3.update(1/60,g); c3.steer=0; c3.handbrake=false; const sl=Math.atan2(Math.abs(c3.lateralSpeed),Math.abs(c3.forwardSpeed)+1); if(tr===null && sl<0.08){tr=i/60;} }
        rec.hb = { driftFrames:dr, slip:+slip0.toFixed(2), recoverT: tr===null?'>4':+tr.toFixed(2), speedAfter:Math.round(c3.speed) };
      }
      // direction-reversal: steer +1 -> -1 flick at 0.6 max: peak yaw rate & lat speed overshoot
      { const c4 = mk(); c4.x=pos[0]; c4.y=pos[1]; c4.angle=0; c4.vx=spec.maxSpeed*0.6; c4.vy=0; c4.throttle=0.6; let maxL=0; for(let i=0;i<30;i++){ c4.steer=1; c4.update(1/60,g);} for(let i=0;i<40;i++){ c4.steer=-1; c4.update(1/60,g); maxL=Math.max(maxL,Math.abs(c4.lateralSpeed)); } rec.flick={maxLat:Math.round(maxL), drift:c4.isDrifting}; }
      out[id]=rec;
      g.vehicles = g.vehicles.filter(v=>v.invuln<900);
    }
    return out;
  });
  for (const k in res) console.log(k, JSON.stringify(res[k]));
  console.log(errs.join('\n')||'no errors');
  await b.close();
})();
