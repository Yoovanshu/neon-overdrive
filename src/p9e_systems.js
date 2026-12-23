/* ---------------------------- SYSTEMS: SAVE / QUALITY / GAMEPAD / SHARDS / STATS / TIPS ---------------------------- */
const SAVE_KEY = 'neon_save_v1', QUALITY_KEY = 'neon_gfx', FPS_KEY = 'neon_fps';
const ULTRA_TRY_KEY = 'neon_ultra_try', ULTRA_FAIL_KEY = 'neon_ultra_fail';
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode / quota */ } }
function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* ok */ } }
const fmtTime = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(ss).padStart(2, '0'); };

/* ---------- graphics quality + adaptive performance ---------- */
// AUTO walks down this ladder when the frame rate sags (and climbs back up, but never above a level that was too slow)
const QUALITY_LEVELS = [
  { name: 'HIGH', maxDpr: 1.5, scale: 1, msaa: 4, refl: true, dist: 2600, shadows: true },
  { name: 'HIGH', maxDpr: 1.25, scale: 1, msaa: 4, refl: true, dist: 2600, shadows: true },
  { name: 'MEDIUM', maxDpr: 1, scale: 1, msaa: 2, refl: true, dist: 2200, shadows: true },
  { name: 'MEDIUM', maxDpr: 1, scale: 0.85, msaa: 2, refl: true, dist: 2000, shadows: true },
  { name: 'LOW', maxDpr: 1, scale: 0.8, msaa: 0, refl: false, dist: 1700, shadows: false },
  { name: 'LOW', maxDpr: 1, scale: 0.65, msaa: 0, refl: false, dist: 1500, shadows: false }
];
// Above the ladder, and the default (AUTO never picks it): the screen's full resolution, true sun
// shadows and more detail further away
const ULTRA_QUALITY = { name: 'ULTRA', ultra: true, maxDpr: 3, minDpr: 2, maxPixels: 8e6, scale: 1, msaa: 4, refl: true,
  dist: 3200, mirrorDist: 2600, fogK: 0.85, lifeFar: 1900, actorDetail: 1.8, shadows: true, sunMap: 3072 };
// ULTRA stays smooth: if the frame rate drops it gives up resolution a step at a time (never below HIGH's),
// and if even the last step cannot keep up it hands over to HIGH
const ULTRA_STEPS = [{}, { res: 0.86 }, { res: 0.74 }, { res: 0.6, msaa: 2, sunMap: 2048 }];
const QUALITY_MODES = ['auto', 'low', 'medium', 'high', 'ultra'], QUALITY_PRESET = { high: 0, medium: 2, low: 4, ultra: 0 };
class QualityManager {
  constructor(renderer) {
    this.r = renderer; this.mode = lsGet(QUALITY_KEY);
    if (QUALITY_MODES.indexOf(this.mode) < 0) {                        // ULTRA unless you choose otherwise
      const old = lsGet('neon_quality');                               // an earlier choice still counts, except HIGH: that was just the default
      this.mode = QUALITY_MODES.indexOf(old) >= 0 && old !== 'high' ? old : 'ultra';
    }
    // a phone can close the whole page if ULTRA needs too much memory: if the last start never got going, use HIGH
    // this time, and keep HIGH if it happens again
    if (this.mode === 'ultra' && lsGet(ULTRA_TRY_KEY)) {
      this.mode = 'high'; this.recovered = true;
      if (lsGet(ULTRA_FAIL_KEY)) lsSet(QUALITY_KEY, 'high'); else lsSet(ULTRA_FAIL_KEY, '1');
    }
    lsDel(ULTRA_TRY_KEY); this.proven = 0;
    if (this.mode === 'ultra') lsSet(ULTRA_TRY_KEY, '1');
    // leaving or hiding the page normally is not a crash
    window.addEventListener('pagehide', () => lsDel(ULTRA_TRY_KEY));
    document.addEventListener('visibilitychange', () => { if (document.hidden) lsDel(ULTRA_TRY_KEY); });
    const coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
    this.level = this.mode === 'auto' ? (coarse ? 2 : 0) : QUALITY_PRESET[this.mode];
    this.best = 0; this.acc = 0; this.frames = 0; this.good = 0; this.fps = 60; this.showFps = lsGet(FPS_KEY) === '1';
    this.resetUltra();
    this.apply();
    // if the graphics card gives up while on ULTRA, don't come back to ULTRA on the next load
    if (renderer.canvas) renderer.canvas.addEventListener('webglcontextlost', () => { if (this.mode === 'ultra') lsSet(QUALITY_KEY, 'high'); });
  }
  apply() {
    const ultra = this.mode === 'ultra';
    this.r.q = ultra ? Object.assign({}, ULTRA_QUALITY, ULTRA_STEPS[this.step]) : Object.assign({}, QUALITY_LEVELS[this.level]);
    if (ultra && window.matchMedia && matchMedia('(pointer: coarse)').matches) this.r.q.sunMap = Math.min(this.r.q.sunMap, 2048);   // lighter on phones and tablets
    let ok = true;
    try { this.r.resize(); ok = !ultra || this.r.buffersOk(); } catch (e) { if (!ultra) throw e; console.warn(e); ok = false; }
    if (!ok) { this.mode = 'high'; lsSet(QUALITY_KEY, 'high'); this.apply(); if (window.GAME) window.GAME.toast('ULTRA IS TOO MUCH FOR THIS DEVICE — BACK TO HIGH'); }
  }
  setMode(m) {
    if (QUALITY_MODES.indexOf(m) < 0) return;
    this.mode = m; lsSet(QUALITY_KEY, m); this.best = 0; this.good = 0; this.resetUltra();
    if (m !== 'auto') this.level = QUALITY_PRESET[m];
    this.apply();
  }
  cycle() { this.setMode(QUALITY_MODES[(QUALITY_MODES.indexOf(this.mode) + 1) % QUALITY_MODES.length]); return this.mode; }
  toggleFps() { this.showFps = !this.showFps; lsSet(FPS_KEY, this.showFps ? '1' : '0'); return this.showFps; }
  get label() { return this.mode === 'auto' ? 'AUTO (' + QUALITY_LEVELS[this.level].name + ')' : this.mode.toUpperCase(); }
  resetUltra() { this.step = 0; this.slow = 0; this.settle = 1; this.retried = false; }
  tickUltra(T) {
    if (this.settle > 0) { this.settle--; return; }                   // the first moments after a change always stutter
    if (this.fps < T * 0.9) {
      this.good = 0;
      if (++this.slow < 2) return;                                    // a single bad patch is forgiven
      this.slow = 0;
      if (this.step < ULTRA_STEPS.length - 1) { this.step++; this.settle = 1; this.apply(); }
      else if (this.fps < T * 0.8) {
        this.mode = 'high'; this.level = 0; this.resetUltra(); this.apply();     // not saved: the next visit tries ULTRA again
        const g = window.GAME; if (g) { g.toast('ULTRA WAS TOO HEAVY FOR SMOOTH PLAY HERE — SWITCHED TO HIGH'); if (g.syncQuality) g.syncQuality(); }
      }
    } else {
      this.slow = 0;
      // after half a minute of smooth play, try one step sharper again, once
      if (this.step > 0 && !this.retried && this.fps > T * 0.97 && ++this.good >= 20) { this.step--; this.retried = true; this.good = 0; this.settle = 1; this.apply(); }
    }
  }
  // raw = real frame time; active = playing & visible (menus/title don't count)
  tick(raw, active, target) {
    // only live gameplay counts: paused screens redraw slowly on purpose and must never cost you graphics quality
    const ultra = this.mode === 'ultra';
    if (!active || !(raw > 0) || (raw > 0.5 && !ultra)) { this.acc = 0; this.frames = 0; this.slow = 0; return; }
    const T = target || 60;
    if (ultra && this.proven < 20 && (this.proven += Math.min(raw, 0.5)) >= 20) { lsDel(ULTRA_TRY_KEY); lsDel(ULTRA_FAIL_KEY); }   // it runs here
    this.acc += Math.min(raw, 0.5); this.frames++;                    // ULTRA must notice even very slow frames
    if (this.acc < (ultra ? 1.5 : 2.5)) return;
    this.fps = this.frames / this.acc; this.acc = 0; this.frames = 0;
    if (ultra) { this.tickUltra(T); return; }
    if (this.mode !== 'auto') return;
    if (this.fps < T * 0.66 && this.level < QUALITY_LEVELS.length - 1) { this.level++; this.best = Math.max(this.best, this.level); this.good = 0; this.apply(); }
    else if (this.fps > T * 0.95 && this.level > this.best) { if (++this.good >= 4) { this.level--; this.good = 0; this.apply(); } }
    else this.good = 0;
  }
}

/* ---------- game controller (Gamepad API, standard mapping: Xbox / PlayStation / MFi) ---------- */
const PAD_KEYS = [[0, 'Space'], [1, 'ShiftLeft'], [3, 'KeyE'], [2, 'KeyG'], [4, 'KeyQ'], [13, 'Tab'], [8, 'KeyR'], [10, 'KeyT'], [11, 'KeyN']];
class PadInput {
  constructor(g) {
    this.g = g; this.prev = {}; this.used = false; this.name = '';
    window.addEventListener('gamepadconnected', (e) => { this.name = (e.gamepad && e.gamepad.id || 'controller').replace(/\(.*$/, '').trim().slice(0, 28); g.toast('CONTROLLER CONNECTED' + (this.name ? ' — ' + this.name.toUpperCase() : '')); });
    window.addEventListener('gamepaddisconnected', () => { this.releaseAll(); g.toast('CONTROLLER DISCONNECTED'); });
  }
  // Some embedded previews forbid the Gamepad API (permissions policy): getGamepads then THROWS rather than returning
  // nothing. This runs at the top of every frame, so it must never take the frame down with it.
  pad() {
    if (this.blocked || !navigator.getGamepads) return null;
    let ps; try { ps = navigator.getGamepads(); } catch (e) { this.blocked = true; return null; }
    for (const p of ps) if (p && p.connected) return p;
    return null;
  }
  releaseAll() {
    for (const [, code] of PAD_KEYS) if (this.prev[code]) Input.keys.delete(code);
    this.prev = {}; Input.padThr = Input.padBrk = 0;
    if (this.used) { Input.axisX = Input.axisY = 0; Input.aimStick = false; if (this.firing) { Input.fireBtn = false; Input.mouseDown = false; } }
    this.firing = false; this.used = false;
  }
  rumble(k) {
    const gp = this.used && this.pad(); if (!gp || k < 0.06) return;
    const a = gp.vibrationActuator; try { if (a && a.playEffect) a.playEffect('dual-rumble', { duration: 90 + k * 260, strongMagnitude: Math.min(1, k * 1.4), weakMagnitude: Math.min(1, k) }); } catch (e) { /* unsupported */ }
  }
  poll() {
    const gp = this.pad(); if (!gp) { if (this.used) this.releaseAll(); return; }
    const g = this.g, btn = (i) => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5)), val = (i) => (gp.buttons[i] ? gp.buttons[i].value : 0);
    const dz = (x) => Math.abs(x) < 0.16 ? 0 : (x - Math.sign(x) * 0.16) / 0.84;
    const lx = dz(gp.axes[0] || 0), ly = dz(gp.axes[1] || 0), rx = dz(gp.axes[2] || 0), ry = dz(gp.axes[3] || 0);
    const any = lx || ly || rx || ry || gp.buttons.some((b) => b && (b.pressed || b.value > 0.2));
    if (any && !this.used) { this.used = true; }
    if (!this.used) return;
    if (any) { Input.lastDevice = 'pad'; const t = window.GAME && window.GAME.touch; if (t) t.follow('keys'); }
    const edge = (i) => btn(i) && !this.prev['b' + i];
    // menus / title / death screen
    if (edge(9)) { if (g.state === 'attract') document.getElementById('btn-deploy').click(); else if (g.state === 'playing') { if (g.mapOpen) g.toggleMap(false); else g.toggleControls(); } }
    if (edge(0) && g.state === 'dead') document.getElementById('btn-respawn').click();
    if (edge(12) && g.state === 'playing' && !g.controlsOpen) g.toggleMap();
    if (edge(1) && (g.mapOpen || g.controlsOpen)) { if (g.mapOpen) g.toggleMap(false); else g.toggleControls(false); }
    if (edge(14)) Input.wheel -= 1; if (edge(15)) Input.wheel += 1;
    for (let i = 0; i < 16; i++) this.prev['b' + i] = btn(i);
    const inCar = !!g.player.inVehicle, busy = g.mapOpen || g.controlsOpen || g.state !== 'playing';
    // sticks: left = move / steer (triggers drive the car), right = aim
    if (!(g.touch && g.touch.mv)) { Input.axisX = busy ? 0 : lx; Input.axisY = busy || inCar ? 0 : ly; }
    Input.padThr = inCar && !busy ? val(7) : 0; Input.padBrk = inCar && !busy ? val(6) : 0;
    if (!(g.touch && g.touch.fp)) {
      const aim = !busy && Math.hypot(rx, ry) > 0.35;
      Input.aimStick = aim; if (aim) { const l = Math.hypot(rx, ry); Input.aimX = rx / l; Input.aimY = ry / l; }
      const fire = !busy && (btn(5) || (!inCar && val(7) > 0.4));
      if (fire !== this.firing) { Input.fireBtn = fire; Input.mouseDown = fire; this.firing = fire; }
    }
    for (const [i, code] of PAD_KEYS) {
      const on = btn(i) && !busy;
      if (on && !this.prev[code]) { Input.pressed.add(code); Input.keys.add(code); }
      if (!on && this.prev[code]) Input.keys.delete(code);
      this.prev[code] = on;
    }
  }
}

/* ---------- hidden collectibles ---------- */
const SHARD_COUNT = 30, SHARD_REWARD = 250, SHARD_BONUS = 25000;
class Shards {
  constructor(g) { this.g = g; this.got = new Set(); this.list = this.generate(g.world); }
  generate(world) {
    const rng = mulberry32(31337), blocks = world.blocks.slice(), out = [], perDistrict = {};
    for (let i = blocks.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [blocks[i], blocks[j]] = [blocks[j], blocks[i]]; }
    for (const b of blocks) {
      if (out.length >= SHARD_COUNT) break;
      if ((perDistrict[b.district] || 0) >= 3) continue;
      for (let k = 0; k < 40; k++) {
        // on the sidewalk just inside the block edge, so every shard can be reached from the street
        const e = Math.floor(rng() * 4), u = 60 + rng() * Math.max(1, (e % 2 ? b.h : b.w) - 120), ins = 16 + rng() * 10;
        const x = e === 0 ? b.x + u : (e === 1 ? b.x + b.w - ins : (e === 2 ? b.x + u : b.x + ins)), y = e === 0 ? b.y + ins : (e === 1 ? b.y + u : (e === 2 ? b.y + b.h - ins : b.y + u));
        let ok = !world.isInWater(x, y);
        if (ok) for (const o of world.spatial.queryRect(x - 24, y - 24, 48, 48)) if (circleVsAABB(x, y, 20, o)) { ok = false; break; }
        if (ok) { out.push({ id: out.length, x, y }); perDistrict[b.district] = (perDistrict[b.district] || 0) + 1; break; }
      }
    }
    return out;
  }
  get count() { return this.got.size; }
  nearestDist(x, y) { let d = Infinity; for (const s of this.list) if (!this.got.has(s.id)) d = Math.min(d, Math.hypot(s.x - x, s.y - y)); return d; }
  update(g) {
    if (g.state !== 'playing') return;
    const p = g.player.pos, r = g.player.inVehicle ? 46 : 30;
    for (const s of this.list) {
      if (this.got.has(s.id) || Math.abs(s.x - p.x) > r || Math.abs(s.y - p.y) > r || Math.hypot(s.x - p.x, s.y - p.y) > r) continue;
      this.got.add(s.id);
      g.player.addCash(SHARD_REWARD, g); g.sound.checkpoint(); if (g.street) g.street.onShard();
      g.particles.ring(s.x, s.y, '#c06bff', 40, 0.6);
      g.floatText(s.x, s.y - 30, 'DATA SHARD ' + this.got.size + '/' + this.list.length, '#c06bff');
      if (this.got.size === this.list.length) { g.player.addCash(SHARD_BONUS, g); g.toast('ALL DATA SHARDS RECOVERED — +$' + SHARD_BONUS.toLocaleString()); g.sound.missionComplete(); }
      else g.toast('DATA SHARD ' + this.got.size + ' / ' + this.list.length + '  +$' + SHARD_REWARD);
      g.save.write();
    }
  }
}

/* ---------- lifetime stats ---------- */
class Stats {
  constructor() { this.data = { time: 0, distCar: 0, distFoot: 0, topKmh: 0, bestDrift: 0, jacked: 0, copsDown: 0, wrecked: 0, deaths: 0, maxWanted: 0, earned: 0 }; this.lx = null; }
  tick(dt, g) {
    if (g.state !== 'playing') { this.lx = null; return; }
    const d = this.data, p = g.player.pos, v = g.player.inVehicle;
    d.time += dt;
    if (this.lx) { const m = Math.hypot(p.x - this.lx.x, p.y - this.lx.y); if (m < 60) { if (v) d.distCar += m; else d.distFoot += m; } }
    this.lx = { x: p.x, y: p.y };
    if (v) d.topKmh = Math.max(d.topKmh, Math.round(v.speed * 0.25));
    d.maxWanted = Math.max(d.maxWanted, g.police.wantedLevel);
  }
  load(o) { if (o) for (const k in this.data) if (typeof o[k] === 'number' && isFinite(o[k])) this.data[k] = o[k]; }
}

/* ---------- first-play tips (each shown once, worded for the device in use) ---------- */
const TIPS = [
  { id: 'start', when: (g, t) => t > 18, text: { key: 'Follow the yellow line to the yellow marker and drive into it to start the job. TAB opens the job log.', touch: 'Follow the yellow line to the yellow marker and drive into it to start the job. JOBS opens the job log.', pad: 'Follow the yellow line to the yellow marker and drive into it to start the job. D-pad down opens the job log.' } },
  { id: 'drive', when: (g) => !!g.player.inVehicle, text: { key: 'SPACE + steer to drift (fills nitro) · SHIFT for nitro · E to get out', touch: 'Hold DRIFT + steer to slide (fills nitro) · NITRO to boost · EXIT to get out', pad: 'RT gas · LT brake · A + steer to drift · B nitro · Y to get out' } },
  { id: 'wanted', when: (g) => g.police.wantedLevel > 0, text: { key: 'Cops are on you: break line of sight and stay hidden until the stars fade. A Chop-Shop resprays the heat away.', touch: 'Cops are on you: break line of sight and stay hidden until the stars fade. A Chop-Shop resprays the heat away.', pad: 'Cops are on you: break line of sight and stay hidden until the stars fade. A Chop-Shop resprays the heat away.' } },
  { id: 'shard', when: (g) => g.shards.nearestDist(g.player.pos.x, g.player.pos.y) < 420, text: { key: 'A purple data shard is close — 30 are hidden around the city, $250 each.', touch: 'A purple data shard is close — 30 are hidden around the city, $250 each.', pad: 'A purple data shard is close — 30 are hidden around the city, $250 each.' } },
  { id: 'map', when: (g, t) => t > 75, text: { key: 'M opens the tactical map: see the story so far, or click the map to drop a GPS pin.', touch: 'MAP opens the tactical map: see the story so far, or tap the map to drop a GPS pin.', pad: 'D-pad up opens the map.' } },
  { id: 'time', when: (g, t) => t > 200, text: { key: 'Press N to switch between night, day and AUTO, where they take turns.', touch: 'TIME switches between night, day and AUTO, where they take turns.', pad: 'Right-stick click switches night / day / auto.' } }
];
class Tips {
  constructor() { this.seen = {}; this.t = 0; this.acc = 0; this.cool = 0; }
  update(dt, g) {
    if (g.state !== 'playing' || g.controlsOpen || g.mapOpen) return;
    this.t += dt; this.acc += dt; this.cool -= dt;
    if (this.acc < 1 || this.cool > 0) return; this.acc = 0;
    for (const tip of TIPS) {
      if (this.seen[tip.id] || !tip.when(g, this.t)) continue;
      this.seen[tip.id] = 1; this.cool = 7;
      const dev = Input.lastDevice === 'pad' ? 'pad' : (Input.touchOn ? 'touch' : 'key');
      g.hud.showToast('TIP — ' + tip.text[dev], 6.5);
      break;
    }
  }
}

/* ---------- save game (progress, stats, collectibles) ---------- */
class SaveGame {
  constructor(g) {
    this.g = g; this.t = 0;
    const flush = () => { if (g.state === 'playing') this.write(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  }
  read() { try { const s = JSON.parse(lsGet(SAVE_KEY)); return s && s.v === 1 ? s : null; } catch (e) { return null; } }
  write() {
    const g = this.g, p = g.player;
    if (g.state !== 'playing' && g.state !== 'dead') return;
    const s = {
      v: 1, at: Date.now(), cash: Math.floor(p.cash), owned: p.owned.slice(), ammo: p.ammo.map((a) => isFinite(a) ? a : null), cur: p.cur,
      done: [...g.missions.done], tracked: g.missions.tracked, story: g.story.data(), shards: [...g.shards.got], stats: g.stats.data, tips: g.tips.seen,
      pos: { x: Math.round(p.pos.x), y: Math.round(p.pos.y) }, street: g.street ? g.street.serialize() : null
    };
    lsSet(SAVE_KEY, JSON.stringify(s));
  }
  wipe() { lsDel(SAVE_KEY); }
  apply(s) {
    const g = this.g, p = g.player;
    p.cash = s.cash | 0;
    if (Array.isArray(s.owned)) s.owned.forEach((o, i) => { if (i < p.owned.length) p.owned[i] = !!o || i < 2; });
    if (Array.isArray(s.ammo)) s.ammo.forEach((a, i) => { if (i < p.ammo.length) p.ammo[i] = a === null ? Infinity : Math.max(0, a | 0); });
    if (p.owned[s.cur]) p.cur = s.cur;
    g.missions.done = new Set((s.done || []).filter((id) => CONTRACTS.some((c) => c.id === id)));
    g.missions.advanceTrack(); g.story.load(s.story);
    g.shards.got = new Set((s.shards || []).filter((i) => i < g.shards.list.length));
    g.stats.load(s.stats); g.tips.seen = s.tips || {};
    if (g.street) g.street.load(s.street);
    // wake up at the safehouse nearest to where you left off, with your car outside
    if (s.pos) {
      let sh = g.world.safehouses[0], bd = Infinity;
      for (const h of g.world.safehouses) { const d = Math.hypot(h.x - s.pos.x, h.y - s.pos.y); if (d < bd) { bd = d; sh = h; } }
      p.resetBody(sh.x, sh.y + 120); const f = p.freeSpot(sh.x, sh.y + 120, g); p.x = f.x; p.y = f.y;
      if (p.personalCar) { const i = g.vehicles.indexOf(p.personalCar); if (i >= 0) g.vehicles.splice(i, 1); }
      const car = new Vehicle(g.street ? g.street.ride0() : 'valkyrie', sh.x + 80, sh.y + 100, 0); car.isPersonal = true; car.parkBrake = true; car.aiMode = 'parked'; car.nitro = 70;
      g.vehicles.push(car); p.personalCar = car;
      g.cam.x = p.x; g.cam.y = p.y; g.traffic.populate(g);
    }
  }
  tick(dt) { if (this.g.state !== 'playing') return; this.t += dt; if (this.t >= 20) { this.t = 0; this.write(); } }
}
