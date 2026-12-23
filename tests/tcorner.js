const { chromium } = require('playwright');
(async () => {
  const url = process.argv[2];
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 640, height: 360 } }); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto(url);
  await p.waitForFunction(()=>window.GAME, null, {timeout:60000});
  await p.click('#btn-deploy'); await p.waitForTimeout(300);
  await p.addInitScript(`window.__apex=${process.argv[4]||0}`).catch(()=>{});
  const res = await p.evaluate((apx) => { window.__apex = apx;
    AI.apexMode = +(window.__apex||0); const g = GAME, pl = g.player; pl.hurt = function(){}; pl.x = 100; pl.y = 100;
    const nodes = g.world.roadNodes, out = { runs:0, hitRuns:0, hpLoss:0, stuck:0, arrive:0, avgSpd:0, tAvg:0, details:[] };
    const origNext = AI.nextNode; let forced = null; AI.nextNode = function(v,g2,B,fromId,mode){ return forced!==null ? forced : origNext.call(AI,v,g2,B,fromId,mode); };
    const C = AVENUE_COORDS;
    const spots = [[6,6],[8,9],[10,5],[4,11],[9,8]];
    for (const [ci,cj] of spots) {
      const X = C[ci], Y = C[cj];
      let N = null, nd = 1e9; for (const n of nodes) { const d = Math.hypot(n.x-X, n.y-Y); if (d<nd) { nd=d; N=n; } }
      if (nd > 5 || !N) continue;
      for (const A0 of N.links.map(id=>nodes[id])) {   // approach from each neighbour
        // approach segment A0 -> N : find a start node further back along the same line when possible
        for (const man of ['straight','left','right']) {
          const dirx = N.x - A0.x, diry = N.y - A0.y, dl = Math.hypot(dirx,diry);
          const ux = dirx/dl, uy = diry/dl;
          // candidate exits
          let exit = null, best = null;
          for (const id of N.links) { const E = nodes[id]; if (E === A0) continue; const ex = E.x-N.x, ey = E.y-N.y, el=Math.hypot(ex,ey)||1; const cr = ux*(ey/el) - uy*(ex/el), dt = ux*(ex/el)+uy*(ey/el);
            // y-down screen: cross>0 => right turn
            const kind = dt>0.8 ? 'straight' : (cr>0 ? 'right' : 'left'); if (kind===man) exit = id; }
          if (exit === null) continue;
          forced = exit;
          g.vehicles = g.vehicles.filter(v=>v===pl.inVehicle);
          const v = new Vehicle('sedan', 0, 0, 0); g.vehicles.push(v);
          v.driver='ai'; v.aiMode='civil'; v.isCivil=true;
          const startD = Math.min(dl, 380);
          const rx=-uy, ry=ux;
          v.x = N.x - ux*startD + rx*LANE_OFFSET; v.y = N.y - uy*startD + ry*LANE_OFFSET; v.angle = Math.atan2(uy,ux);
          const cruise = 330; v.vx = ux*cruise*0.9; v.vy = uy*cruise*0.9;
          v.ai = { from: A0.id, to: N.id, cruise }; v.hp = v.maxHp = 500; v.invuln = 0;
          let loss0 = v.hp, t = 0, minSpd = 1e9, tPass = null, spdSum=0, n=0, hitFrames=0, last=v.hp;
          for (let i=0;i<60*9;i++) {
            g.vehicles = g.vehicles.filter(o=>o===v);
            v.update(1/60, g); AI.update(v, 1/60, g);
            if (v.hp < last-0.01) hitFrames++; last=v.hp;
            const d = Math.hypot(v.x-N.x, v.y-N.y); if (d<220){ spdSum+=v.speed; n++; minSpd=Math.min(minSpd,v.speed);} if (tPass===null && d<60) tPass=i/60;
          }
          const res = { man, loss:+(loss0-v.hp).toFixed(1), minSpd:Math.round(minSpd), avg:Math.round(spdSum/Math.max(1,n)), tPass: tPass&&+tPass.toFixed(1) };
          out.runs++; if (res.loss>0.01) out.hitRuns++; out.hpLoss += res.loss; out.avgSpd += res.avg; out.tAvg += (res.tPass||9);
          out.details.push(`${ci},${cj} ${man} ${JSON.stringify(res)}`);
        }
      }
    }
    forced = null; AI.nextNode = origNext;
    out.avgSpd = Math.round(out.avgSpd/Math.max(1,out.runs)); out.tAvg=+(out.tAvg/Math.max(1,out.runs)).toFixed(2); out.hpLoss=Math.round(out.hpLoss);
    return out;
  }, +(process.argv[4]||0));
  const d = res.details; delete res.details; console.log(JSON.stringify(res)); if (process.argv[3]==='v') console.log(d.join('\n'));
  await b.close();
})();
