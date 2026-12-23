// Offline render + analysis of every sound. node tsound.js [name...]  -> snd/<name>.wav + snd/report.txt
const { chromium } = require('playwright'); const fs = require('fs');
const only = process.argv.slice(2);
const SR = 44100;
const SCEN = {
  pistol: [1.3, s => { s.gunfire('pistol'); }],
  smg_burst: [1.6, s => { for (let i = 0; i < 6; i++) s.at = ((o) => () => 0)(0), s._w = i * 0.085, s.gunfire('smg'); }],
};
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 400, height: 300 } }); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(require('url').pathToFileURL(require('path').join(__dirname, '..', 'index.html')).href); await p.waitForFunction(() => window.GAME, null, { timeout: 60000 });
  const names = await p.evaluate(() => 'pistol smg rifle explosion explosion_far emp emp_blast thunder crash_small crash_big land door footsteps honk dash swing click cash mission_start mission_complete mission_fail checkpoint wanted wanted_lost wasted heal bark tire_burst eng_sedan eng_muscle eng_supercar eng_diesel eng_tank eng_scooter eng_sportbike eng_chopper radio0 radio1 radio2 beds siren heli'.split(' '));
  const todo = only.length ? names.filter(n => only.some(o => n.startsWith(o))) : names;
  const report = [];
  for (const name of todo) {
    const res = await p.evaluate(async ({ name, SR }) => {
      const D = { pistol: 1.4, smg: 1.5, rifle: 1.8, explosion: 4.2, explosion_far: 4.2, emp: 1, emp_blast: 1.4, thunder: 5.5, crash_small: 1.2, crash_big: 2.2, land: 1, door: 0.6, footsteps: 2.5, honk: 0.8, dash: 0.6, swing: 0.5, click: 0.3, cash: 1, mission_start: 1.5, mission_complete: 3, mission_fail: 2.2, checkpoint: 0.8, wanted: 1.2, wanted_lost: 1.2, wasted: 3.5, heal: 0.8, bark: 0.8, tire_burst: 1, radio0: 20, radio1: 20, radio2: 24, beds: 6, siren: 6, heli: 5 };
      const dur = D[name] || (name.startsWith('eng_') ? 11 : 3);
      const ctx = new OfflineAudioContext(2, Math.ceil(SR * dur), SR), s = new SoundEngine();
      s.start(ctx, { beds: name === 'beds' || name === 'siren' || name === 'heli' });
      s.g = { cam: { x: 0, y: 0, yaw: 0 } };
      const W = (t, f) => { const real = ctx.currentTime; s.at = (w) => (w || 0) + t; f(); s.at = SoundEngine.prototype.at; };
      const at0 = SoundEngine.prototype.at;
      const R = (t, f) => { s.at = (w) => t + (w || 0); try { f(); } finally { s.at = at0; } };
      let live = false;
      switch (name) {
        case 'pistol': R(0.05, () => s.gunfire('pistol')); break;
        case 'smg': for (let i = 0; i < 8; i++) R(0.05 + i * 0.085, () => s.gunfire('smg')); break;
        case 'rifle': for (let i = 0; i < 3; i++) R(0.05 + i * 0.3, () => s.gunfire('rifle')); break;
        case 'explosion': R(0.05, () => s.explosion(0)); break;
        case 'explosion_far': R(0.05, () => s.explosion(0, 900, 300)); break;
        case 'emp': R(0.05, () => s.emp()); break;
        case 'emp_blast': R(0.05, () => s.empBlast(100, 0)); break;
        case 'thunder': R(0.05, () => s.thunder()); break;
        case 'crash_small': R(0.05, () => s.impact(0.3, 60, 0)); break;
        case 'crash_big': R(0.05, () => s.impact(1, 60, 0)); break;
        case 'land': R(0.05, () => s.land(0.8, 0, 0)); break;
        case 'door': R(0.05, () => s.door(0, 0)); break;
        case 'footsteps': for (let i = 0; i < 6; i++) R(0.05 + i * 0.3, () => s.footstep(0.7, i > 2 ? 0.8 : 0)); break;
        case 'honk': R(0.05, () => s.honk(0, 0)); break;
        case 'dash': R(0.05, () => s.dash()); break;
        case 'swing': R(0.05, () => s.swing()); break;
        case 'click': R(0.05, () => s.click(880)); break;
        case 'cash': R(0.05, () => s.cash()); break;
        case 'mission_start': R(0.05, () => s.missionStart()); break;
        case 'mission_complete': R(0.05, () => s.missionComplete()); break;
        case 'mission_fail': R(0.05, () => s.missionFail()); break;
        case 'checkpoint': R(0.05, () => s.checkpoint()); break;
        case 'wanted': R(0.05, () => s.wanted(3)); break;
        case 'wanted_lost': R(0.05, () => s.wantedLost()); break;
        case 'wasted': R(0.05, () => s.wasted()); break;
        case 'heal': R(0.05, () => s.heal()); break;
        case 'bark': R(0.05, () => s.bark(0, 0)); break;
        case 'tire_burst': R(0.05, () => s.tireBurst(0, 0)); break;
        case 'beds': s.rainG.gain.value = 0.05; s.cityG.gain.value = 0.05; s.roadG.gain.value = 0.05; s.windG.gain.value = 0.06; s.sqG.gain.value = 0; break;
        case 'siren': s.sirG.gain.value = 0.16; break;
        case 'heli': s.heliG.gain.value = 0.17; break;
        default:
          if (name.startsWith('eng_')) {
            const id = { sedan: 'sedan', muscle: 'muscle', supercar: 'supercar', diesel: 'bus', tank: 'tank', scooter: 'scooter', sportbike: 'sportbike', chopper: 'chopper' }[name.slice(4)];
            const spec = VEHICLES[id], prof = engineProfile(spec), V = new EngineVoice(s, prof, false);
            // 1.5s idle, floor it to top speed over 7 s, lift off for the last 2.5 s
            let rpm = prof.idle, shift = 0; const st = { gear: 0, hold: 0 };
            for (let t = 0; t < 11; t += 0.05) {
              let sp, thr;
              if (t < 1.5) { sp = 0; thr = 0; } else if (t < 8.5) { sp = spec.maxSpeed * Math.pow((t - 1.5) / 7, 0.8); thr = 1; } else { sp = spec.maxSpeed * (1 - (t - 8.5) / 2.5 * 0.55); thr = 0; }
              if (t > 0.6 && t < 1.2) thr = 0.8;   // blip
              const m = s.rpmFor({ spec, forwardSpeed: sp, speed: sp, nitroActive: false }, prof, thr, st, 0.05);
              if (m.shifted) shift = 0.14; shift = Math.max(0, shift - 0.05);
              const target = m.rpm * (shift > 0 ? 0.78 : 1) * (m.limiter && Math.floor(t * 14) % 2 ? 0.94 : 1), k = target > rpm ? 9 : (thr < 0.05 ? 3.2 : 5.5);
              rpm += (target - rpm) * (1 - Math.exp(-0.05 * k));
              V.set(rpm, shift > 0 ? thr * 0.3 : thr, 0.042, t, 0.05);
            }
            V.out.gain.setValueAtTime(0.0001, 0);
          } else if (name.startsWith('radio')) {
            const st = +name.slice(5), bpm = st === 0 ? 108 : (st === 1 ? 140 : 120), sd = 60 / bpm / 4;
            const fake = { police: { wantedLevel: st === 2 ? 2 : 0 } };
            for (let i = 0, t = 0.1; t < dur - 0.5; i++, t += sd) s.radioStep(st, i, t, sd, fake);
          }
      }
      const buf = await ctx.startRendering();
      const L = buf.getChannelData(0), Rr = buf.getChannelData(1), n = L.length, pcm = new Int16Array(n * 2);
      for (let i = 0; i < n; i++) { pcm[2 * i] = Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767))); pcm[2 * i + 1] = Math.max(-32768, Math.min(32767, Math.round(Rr[i] * 32767))); }
      let bin = ''; const u8 = new Uint8Array(pcm.buffer); for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
      let nan = 0; for (let i = 0; i < n; i++) if (!(isFinite(L[i]) && isFinite(Rr[i]))) nan++;
      return { b64: btoa(bin), n, nan, live: s.live };
    }, { name, SR });
    const buf = Buffer.from(res.b64, 'base64'); const pcm = new Int16Array(buf.buffer, buf.byteOffset, buf.length / 2);
    // wav
    const hdr = Buffer.alloc(44); hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + buf.length, 4); hdr.write('WAVEfmt ', 8); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(2, 22); hdr.writeUInt32LE(SR, 24); hdr.writeUInt32LE(SR * 4, 28); hdr.writeUInt16LE(4, 32); hdr.writeUInt16LE(16, 34); hdr.write('data', 36); hdr.writeUInt32LE(buf.length, 40);
    fs.writeFileSync(`snd/${name}.wav`, Buffer.concat([hdr, buf]));
    // metrics
    const n = res.n; let peak = 0, sum = 0, clip = 0, dc = 0, last = 0;
    for (let i = 0; i < n; i++) { const a = (pcm[2 * i] + pcm[2 * i + 1]) / 65536; const ab = Math.max(Math.abs(pcm[2 * i]), Math.abs(pcm[2 * i + 1])) / 32768; if (ab > peak) peak = ab; if (ab >= 0.999) clip++; sum += a * a; dc += a; if (ab > 0.003) last = i; }
    const rms = Math.sqrt(sum / n);
    // rms over active region (until last sample above -50 dB)
    let s2 = 0; const m = Math.max(1, last); for (let i = 0; i < m; i++) { const a = (pcm[2 * i] + pcm[2 * i + 1]) / 65536; s2 += a * a; }
    const rmsA = Math.sqrt(s2 / m);
    const db = x => (20 * Math.log10(Math.max(x, 1e-9))).toFixed(1);
    const line = `${name.padEnd(18)} peak ${db(peak).padStart(6)} dBFS  rmsActive ${db(rmsA).padStart(6)}  tail ${(last / SR).toFixed(2)}s  clip ${clip}  dc ${(dc / n).toExponential(1)}  nan ${res.nan}`;
    report.push(line); console.log(line);
  }
  fs.writeFileSync('snd/report.txt', report.join('\n'));
  console.log(errs.join('\n') || 'no page errors'); await b.close();
})();
