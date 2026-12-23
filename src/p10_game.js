
/* ---------------------------- WEATHER ---------------------------- */
class Weather {
  constructor() {
    this.states = [{ name: 'CLEAR NIGHT', rain: 0 }, { name: 'NEON DRIZZLE', rain: 0.45 }, { name: 'THUNDERSTORM', rain: 1 }];
    this.dayNames = ['CLEAR SKIES', 'LIGHT RAIN', 'THUNDERSTORM'];
    this.idx = 1; this.rain = 0.45; this.flash = 0; this.timer = 90; this.lightT = 6; this.thunderQ = []; this.wind = 0;
  }
  get name() { return this.states[this.idx].name; }
  update(dt, g) {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 90;
      const dayish = g.tod && g.tod.day > 0.5, w = dayish ? [0.55, 0.3, 0.15] : [0.34, 0.33, 0.33];   // sunny spells are likelier by day
      let n = this.idx, guard = 0; while (n === this.idx && guard++ < 20) { const r = Math.random(); n = r < w[0] ? 0 : (r < w[0] + w[1] ? 1 : 2); }
      this.idx = n;
    }
    this.rain += (this.states[this.idx].rain - this.rain) * (1 - Math.exp(-0.35 * dt));
    this.wind = Math.sin(g.time * 0.07);
    if (this.idx === 2) {
      this.lightT -= dt;
      if (this.lightT <= 0) { this.lightT = 3 + Math.random() * 8; this.flash = 1; this.thunderQ.push(g.time + 0.6 + Math.random() * 1.8); }
    }
    this.flash *= Math.exp(-5 * dt);
    if (this.flash < 0.02) this.flash = 0;
    if (this.thunderQ.length && this.thunderQ[0] <= g.time) { this.thunderQ.shift(); g.sound.thunder(); g.addTrauma(0.12); }
  }
}

/* ---------------------------- HUD / MAPS ---------------------------- */
class HUD {
  constructor(g) {
    this.g = g;
    const $ = (id) => document.getElementById(id);
    this.el = {
      wanted: $('hud-wanted'), cash: $('hud-cash'), district: $('hud-district'), mTitle: $('hud-mission-title'), mObj: $('hud-mission-obj'),
      radio: $('hud-radio-banner'), weather: $('hud-weather'), hp: $('hud-hp-bar'), armor: $('hud-armor-bar'), car: $('hud-car-hp-bar'), veh: $('hud-veh'), vehName: $('hud-veh-name'), vehPct: $('hud-veh-pct'), nitro: $('hud-nitro-bar'),
      speed: $('hud-speed'), gear: $('hud-gear'), drift: $('hud-drift-popup'), wName: $('hud-weapon-name'), wAmmo: $('hud-weapon-ammo'), shop: $('shop-banner'),
      toast: $('toast'), mini: $('minimapCanvas'), full: $('fullMapCanvas'), mapOverlay: $('map-overlay'), title: $('title-overlay'), busted: $('busted-overlay'),
      bReason: $('busted-reason'), bSummary: $('busted-summary')
    };
    this.stars = Array.from(this.el.wanted.querySelectorAll('.star'));
    this.rpmEl = $('hud-rpm'); this.rpmBars = Array.from(this.rpmEl.children);
    // the radar and map are drawn at the screen's own resolution so they stay sharp
    const k = this.k2d = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    this.el.mini.width = this.el.mini.height = Math.round(180 * k); this.el.full.width = this.el.full.height = Math.round(680 * k);
    this.mctx = this.el.mini.getContext('2d'); this.fctx = this.el.full.getContext('2d');
    this.last = {}; this.radioT = 0; this.toastT = 0; this.acc = 0; this.lastDrift = { score: 0, t: 0 };
    this.huds = Array.from(document.querySelectorAll('.hud'));
    this.setVisible(false);
    // district legend
    const dl = $('map-districts');
    dl.innerHTML = '';
    for (const k in DISTRICT_STYLE) {
      const d = document.createElement('div'); d.className = 'map-leg';
      d.innerHTML = '<i style="background:' + DISTRICT_STYLE[k].map + '"></i>' + k;
      dl.appendChild(d);
    }
  }
  setVisible(v) { for (const h of this.huds) h.classList.toggle('off', !v); }
  set(key, el, val) { if (this.last[key] !== val) { el.textContent = val; this.last[key] = val; } }
  setStyle(key, el, prop, val) { if (this.last[key] !== val) { el.style[prop] = val; this.last[key] = val; } }
  vehicleHealth(v) {
    const E = this.el, fresh = v !== this.vehShown;
    if (fresh) { this.vehShown = v; E.veh.classList.toggle('off', !v); E.car.classList.add('snap'); if (v) E.vehName.textContent = v.spec.name; this.vehPct = null; }
    if (!v) return;
    const pct = clamp(v.hp / v.maxHp * 100, 0, 100), w = pct.toFixed(0) + '%';
    if (!fresh) E.car.classList.remove('snap');
    this.setStyle('car', E.car.firstElementChild, 'width', w);
    this.setStyle('carGhost', E.car.lastElementChild, 'width', w);
    this.set('vehPct', E.vehPct, Math.ceil(pct) + '%');
    const band = pct <= 30 ? 'low' : pct <= 60 ? 'mid' : '';
    if (this.vehBand !== band) { E.veh.classList.remove('low', 'mid'); if (band) E.veh.classList.add(band); this.vehBand = band; }
    if (this.vehPct !== null && pct < this.vehPct - 1) { E.veh.classList.remove('hit'); void E.veh.offsetWidth; E.veh.classList.add('hit'); }
    this.vehPct = pct;
    E.veh.setAttribute('aria-valuenow', Math.ceil(pct));
  }
  showRadio(text) { this.el.radio.textContent = text; this.el.radio.classList.add('show'); this.radioT = 3; }
  showToast(text, dur) { this.el.toast.textContent = kt(text); this.el.toast.classList.add('show'); this.toastT = dur || 2.6; }

  update(g, dt) {
    if (this.radioT > 0) { this.radioT -= dt; if (this.radioT <= 0) this.el.radio.classList.remove('show'); }
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) this.el.toast.classList.remove('show'); }
    if (g.state !== 'playing' && g.state !== 'dead') return;
    this.acc += dt;
    if (this.acc >= 0.08) { this.acc = 0; this.updateText(g); }
    this.drawMinimap(g);
    if (g.mapOpen) this.drawFullMap(g);
  }
  updateText(g) {
    const p = g.player, v = p.inVehicle, E = this.el, pol = g.police;
    for (let i = 0; i < 5; i++) {
      const on = i < pol.wantedLevel, fl = on && !pol.losActive;
      const key = 'st' + i;
      const val = (on ? 'a' : '') + (fl ? 'f' : '');
      if (this.last[key] !== val) { this.stars[i].classList.toggle('active', on); this.stars[i].classList.toggle('flashing', fl); this.last[key] = val; }
    }
    this.set('cash', E.cash, '$' + Math.floor(p.cash).toLocaleString());
    this.set('dist', E.district, g.world.getDistrictName(p.pos.x, p.pos.y));
    const m = g.missions; const tgt = g.navTarget();
    let obj = m.text;
    if (tgt) obj += '  [' + Math.round(Math.hypot(tgt.x - p.pos.x, tgt.y - p.pos.y) / PX_PER_M) + ' m]';
    this.set('mt', E.mTitle, m.title); this.set('mo', E.mObj, kt(obj));
    this.set('wx', E.weather, (g.tod.day > 0.5 ? g.weather.dayNames[g.weather.idx] : g.weather.name) + ' · ' + g.tod.clock);
    this.setStyle('hp', E.hp.firstElementChild, 'width', clamp(p.hp / p.maxHp * 100, 0, 100).toFixed(0) + '%');
    this.setStyle('ar', E.armor.firstElementChild, 'width', clamp(p.armor / p.maxArmor * 100, 0, 100).toFixed(0) + '%');
    this.vehicleHealth(v);
    this.setStyle('nit', E.nitro.firstElementChild, 'width', v ? clamp(v.nitro, 0, 100).toFixed(0) + '%' : '0%');
    if (v) {
      const kmh = Math.round(v.speed * 0.25);
      this.set('spd', E.speed, spdTxt(kmh));
      this.set('gear', E.gear, v.forwardSpeed < -15 ? 'R' : 'G' + (v.gear || 1));
      // tachometer: real engine rpm from the sound engine when it is running, else the same gear model
      const S = g.sound, prof = engineProfile(v.spec);
      let rn; if (S.plr && S.plr.v === v) rn = (S.plr.voice.rpm - prof.idle) / (prof.max - prof.idle); else { this.rpmSt = this.rpmSt || { gear: 0, hold: 0 }; rn = S.rpmFor(v, prof, v.throttle || 0, this.rpmSt, 0.08).rn; }
      const lit = Math.round(clamp(rn, 0, 1) * 14), lim = rn > 0.97 && Math.floor(g.time * 14) % 2;
      if (this.last.rpm !== lit + (lim ? 100 : 0)) { this.last.rpm = lit + (lim ? 100 : 0); this.rpmBars.forEach((b, i) => b.classList.toggle('on', i < lit && !(lim && i >= 12))); }
      if (this.last.rpmOff !== false) { this.rpmEl.classList.remove('off'); this.last.rpmOff = false; }
      if (v.driftScore > 25) {
        this.lastDrift = { score: v.driftScore, t: g.time };
        this.set('dr', E.drift, '+' + Math.floor(v.driftScore).toLocaleString() + ' DRIFT');
        if (this.last.drl !== true) { E.drift.classList.add('live'); this.last.drl = true; }
      } else {
        if (this.last.drl !== false) { E.drift.classList.remove('live'); this.last.drl = false; }
        if (g.time - this.lastDrift.t > 1.6) this.last.drOp = null;
      }
    } else {
      this.set('spd', E.speed, 'ON FOOT'); this.set('gear', E.gear, '—');
      if (this.last.rpmOff !== true) { this.rpmEl.classList.add('off'); this.last.rpmOff = true; }
      if (this.last.drl !== false) { E.drift.classList.remove('live'); this.last.drl = false; }
    }
    const w = p.weapon;
    this.set('wn', E.wName, w.name);
    this.set('wa', E.wAmmo, w.infinite ? '∞' : String(p.ammo[p.cur]));
    if (g.shop) { this.set('shop', E.shop, kt(g.shop.text)); if (E.shop.hidden) E.shop.hidden = false; }
    else if (!E.shop.hidden) E.shop.hidden = true;
  }

  /* ----- radar ----- */
  drawMinimap(g) {
    const c = this.mctx, R = 90, range = 1100, s = R / range, p = g.player.pos;
    c.setTransform(this.k2d, 0, 0, this.k2d, 0, 0);
    c.clearRect(0, 0, 180, 180);
    c.save(); c.beginPath(); c.arc(R, R, R - 1, 0, 6.283); c.clip();
    c.fillStyle = '#050c18'; c.fillRect(0, 0, 180, 180);
    c.translate(R, R); c.rotate(-Math.PI / 2 - g.cam.yaw); c.scale(s, s); c.translate(-p.x, -p.y);
    // districts hint
    // roads
    c.strokeStyle = '#1c3a58'; c.lineWidth = AVENUE_W * 0.9;
    c.beginPath();
    for (const a of AVENUE_COORDS) { c.moveTo(a, HIGHWAY_NEAR); c.lineTo(a, HIGHWAY_FAR); c.moveTo(HIGHWAY_NEAR, a); c.lineTo(HIGHWAY_FAR, a); }
    c.stroke();
    c.strokeStyle = '#2d5a8a'; c.lineWidth = HIGHWAY_W * 0.9;
    c.strokeRect(HIGHWAY_NEAR, HIGHWAY_NEAR, HIGHWAY_FAR - HIGHWAY_NEAR, HIGHWAY_FAR - HIGHWAY_NEAR);
    c.fillStyle = '#0a2a4c';
    for (const w of g.world.waterZones) c.fillRect(w.x, w.y, w.w, w.h);
    // route
    if (g.gps.route && g.gps.route.length > 1) {
      c.strokeStyle = '#00f5ff'; c.lineWidth = 3 / s * 0.6; c.setLineDash([60, 40]); c.beginPath();
      c.moveTo(g.gps.route[0].x, g.gps.route[0].y); for (const pt of g.gps.route) c.lineTo(pt.x, pt.y); c.stroke(); c.setLineDash([]);
    }
    const dot = (x, y, col, r) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r / s, 0, 6.283); c.fill(); };
    for (const k of g.world.chopShops) dot(k.x, k.y, '#ff007f', 3);
    for (const k of g.world.blackMarkets) dot(k.x, k.y, '#b026ff', 3);
    for (const k of g.world.safehouses) dot(k.x, k.y, '#00ff88', 3);
    for (const m of g.missions.markers) if (m.beacon) dot(m.x, m.y, m.color, 3.5);
    if (g.shards) for (const s of g.shards.list) if (!g.shards.got.has(s.id) && Math.hypot(s.x - p.x, s.y - p.y) < 650) dot(s.x, s.y, Math.floor(g.time * 3) % 2 ? '#c06bff' : '#7a3aa8', 3);
    if (g.street) g.street.drawMap(c, s, false);
    // police
    for (const v of g.vehicles) if ((v.isPolice || v.army) && !v.destroyed && v.driver !== 'player') { c.save(); c.translate(v.x, v.y); c.rotate(v.angle); c.fillStyle = Math.floor(g.time * 6) % 2 ? '#ff2a4b' : '#2a6bff'; const q = 5 / s; c.beginPath(); c.moveTo(q, 0); c.lineTo(-q, q * 0.8); c.lineTo(-q, -q * 0.8); c.closePath(); c.fill(); c.restore(); }
    for (const f of g.footCops) if (!f.dead) dot(f.x, f.y, '#ff2a4b', 2);
    if (g.police.heli) dot(g.police.heli.x, g.police.heli.y, '#ffffff', 4);
    // cyan car icon when on foot
    const car = g.player.personalCar;
    if (car && !car.destroyed && !g.player.inVehicle) {
      let dx = car.x - p.x, dy = car.y - p.y; const d = Math.hypot(dx, dy), lim = (R - 8) / s;
      let cx = car.x, cy = car.y;
      if (d > lim) { cx = p.x + dx / d * lim; cy = p.y + dy / d * lim; }
      c.save(); c.translate(cx, cy); c.rotate(car.angle); c.fillStyle = '#00f5ff'; c.fillRect(-6 / s, -3.2 / s, 12 / s, 6.4 / s); c.fillStyle = '#041018'; c.fillRect(0, -2 / s, 3 / s, 4 / s); c.restore();
    }
    // objective / waypoint
    const tgt = g.navTarget();
    if (tgt) {
      let dx = tgt.x - p.x, dy = tgt.y - p.y; const d = Math.hypot(dx, dy), lim = (R - 10) / s;
      const edge = d > lim; const tx = edge ? p.x + dx / d * lim : tgt.x, ty = edge ? p.y + dy / d * lim : tgt.y;
      c.fillStyle = tgt.key === 'wp' ? '#ffffff' : '#ffbe00';
      c.save(); c.translate(tx, ty); c.rotate(Math.atan2(dy, dx) + 1.5708);
      const q = 6 / s; c.beginPath(); c.moveTo(0, -q); c.lineTo(q * 0.8, q * 0.6); c.lineTo(-q * 0.8, q * 0.6); c.closePath(); c.fill(); c.restore();
    }
    // player
    c.save(); c.translate(p.x, p.y); c.rotate(g.player.inVehicle ? g.player.inVehicle.angle : g.player.aim);
    c.fillStyle = '#ffffff'; const q = 6 / s; c.beginPath(); c.moveTo(q, 0); c.lineTo(-q * 0.7, q * 0.7); c.lineTo(-q * 0.4, 0); c.lineTo(-q * 0.7, -q * 0.7); c.closePath(); c.fill(); c.restore();
    c.restore();
    // radar sweep
    const a = (g.time * 1.8) % 6.283;
    const gr = c.createLinearGradient(R, R, R + Math.cos(a) * R, R + Math.sin(a) * R);
    gr.addColorStop(0, 'rgba(0,245,255,0.0)'); gr.addColorStop(1, 'rgba(0,245,255,0.25)');
    c.strokeStyle = gr; c.lineWidth = 2; c.beginPath(); c.moveTo(R, R); c.lineTo(R + Math.cos(a) * R, R + Math.sin(a) * R); c.stroke();
  }

  buildContractList(g) {
    const el = document.getElementById('map-contracts'), M = g.missions, p = g.player.pos, next = g.story.next();
    el.innerHTML = '<h3>THE STORY</h3>';
    let chapter = -1;
    for (const j of JOBS) {
      const c = CONTRACTS[j.id - 1], done = M.done.has(j.id), act = M.active && M.active.id === j.id, nx = !M.active && next === j;
      if (j.ch !== chapter) {
        chapter = j.ch;
        const h = document.createElement('h3');
        h.textContent = 'CHAPTER ' + (j.ch + 1) + (next && next.ch < j.ch ? '' : ' · ' + CHAPTERS[j.ch].title);
        el.appendChild(h);
      }
      const known = done || act || nx;
      const b = g.world.beacons.find((k) => k.id === j.id), dm = Math.round(Math.hypot(b.x - p.x, b.y - p.y) / PX_PER_M);
      const row = document.createElement('div');
      row.className = 'ct-row' + (done ? ' done' : '') + (nx || act ? ' on' : '') + (known ? '' : ' locked');
      row.innerHTML = '<b>' + String(j.n).padStart(2, '0') + '</b><span>' + (known ? jobName(c) : 'Locked') + (nx ? '<br><small style="color:#ffd23e">' + dm + ' m · TAP FOR GPS</small>' : '') + '</span><span>' + (done ? '✓' : (act ? 'ACTIVE' : (nx ? '$' + c.reward.toLocaleString() : ''))) + '</span>';
      if (nx) row.addEventListener('click', () => { M.setTrack(j.id, g); g.updateRoute(true); this.drawFullMap(g); });
      el.appendChild(row);
    }
  }
  drawFullMap(g) {
    const c = this.fctx, S = 680 / WORLD_SIZE, p = g.player.pos;
    c.setTransform(this.k2d, 0, 0, this.k2d, 0, 0);
    c.fillStyle = '#03060d'; c.fillRect(0, 0, 680, 680);
    c.scale(S, S);
    for (const b of g.world.blocks) { c.fillStyle = DISTRICT_STYLE[b.district].map; c.globalAlpha = 0.55; c.fillRect(b.x, b.y, b.w, b.h); }
    c.globalAlpha = 1;
    c.fillStyle = '#0e1b30';
    for (const a of AVENUE_COORDS) { c.fillRect(a - 68, 150, 136, WORLD_SIZE - 300); c.fillRect(150, a - 68, WORLD_SIZE - 300, 136); }
    c.fillStyle = '#1b3a62';
    for (const h of g.world.highways) c.fillRect(h.x, h.y, h.w, h.h);
    c.fillStyle = '#0a3a6a';
    for (const w of g.world.waterZones) c.fillRect(w.x, w.y, w.w, w.h);
    c.fillStyle = '#2c6aa6';
    for (const w of g.world.bridges) c.fillRect(w.x, w.y, w.w, w.h);
    c.font = 'bold ' + (190) + 'px Courier New, monospace'; c.textAlign = 'center';
    c.fillStyle = 'rgba(220,240,255,0.7)';
    for (const [t, x, y] of [['DOWNTOWN', 4000, 3600], ['NIGHT MARKET', 6000, 2000], ['CORPORATE', 2000, 2000], ['HARBOR', 6000, 6400], ['CANAL', 4000, 5260], ['OUTSKIRTS', 1200, 4000], ['SKYLINE', 8800, 3000], ['AIRFIELD', 8800, 8000], ['MARINA', 4000, 9000], ['NEON BEACH', 12000, 4000], ['FORT HALO', 12000, 10400], ['RUSTLINE', 4000, 12400], ['GARDENS', 8800, 12400]]) c.fillText(t, x, y);
    const dot = (x, y, col, r) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r / S, 0, 6.283); c.fill(); };
    for (const k of g.world.chopShops) dot(k.x, k.y, '#ff007f', 5);
    for (const k of g.world.blackMarkets) dot(k.x, k.y, '#b026ff', 5);
    for (const k of g.world.safehouses) dot(k.x, k.y, '#00ff88', 5);
    if (g.street) g.street.drawMap(c, S, true);
    // the map shows where the story goes next, and nothing that is still locked
    const nj = g.missions.active ? null : g.story.next();
    if (nj) {
      const b = g.story.beacon(nj.id);
      dot(b.x, b.y, STORY_COLOR, 10);
      c.strokeStyle = '#ffffff'; c.lineWidth = 3 / S; c.beginPath(); c.arc(b.x, b.y, 16 / S, 0, 6.283); c.stroke();
      c.font = 'bold ' + (16 / S) + 'px Courier New, monospace'; c.fillStyle = '#ffffff'; c.fillText(CAST[nj.who].first.toUpperCase(), b.x, b.y - 22 / S);
    }
    c.font = 'bold 150px Courier New, monospace';
    if (g.gps.route && g.gps.route.length > 1) {
      c.strokeStyle = '#00f5ff'; c.lineWidth = 5 / S; c.setLineDash([40 / S, 24 / S]); c.beginPath(); c.moveTo(g.gps.route[0].x, g.gps.route[0].y); for (const pt of g.gps.route) c.lineTo(pt.x, pt.y); c.stroke(); c.setLineDash([]);
    }
    for (const v of g.vehicles) if ((v.isPolice || v.army) && !v.destroyed && v.driver !== 'player') dot(v.x, v.y, '#ff2a4b', 3.5);
    if (g.police.heli) dot(g.police.heli.x, g.police.heli.y, '#ffffff', 5);
    const car = g.player.personalCar; if (car && !car.destroyed) dot(car.x, car.y, '#00f5ff', 5);
    if (g.gps.wp) { c.strokeStyle = '#ffffff'; c.lineWidth = 3 / S; c.beginPath(); c.arc(g.gps.wp.x, g.gps.wp.y, 9 / S, 0, 6.283); c.stroke(); dot(g.gps.wp.x, g.gps.wp.y, '#ffffff', 3); }
    c.save(); c.translate(p.x, p.y); c.rotate(g.player.inVehicle ? g.player.inVehicle.angle : g.player.aim); c.fillStyle = '#00f5ff';
    const q = 10 / S; c.beginPath(); c.moveTo(q, 0); c.lineTo(-q * 0.7, q * 0.7); c.lineTo(-q * 0.3, 0); c.lineTo(-q * 0.7, -q * 0.7); c.closePath(); c.fill(); c.restore();
    c.setTransform(this.k2d, 0, 0, this.k2d, 0, 0);
    c.strokeStyle = 'rgba(0,245,255,0.2)'; c.lineWidth = 1;
    for (let i = 1; i < 8; i++) { c.beginPath(); c.moveTo(i * 85, 0); c.lineTo(i * 85, 680); c.moveTo(0, i * 85); c.lineTo(680, i * 85); c.stroke(); }
  }
}

/* ---------------------------- SECTION 11: GAME ---------------------------- */
class Game {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    this.world = new CityWorld();
    window.__WORLD = this.world;
    this.renderer = new Renderer(this.canvas);
    this.particles = new ParticleSystem();
    this.sound = new SoundEngine();
    this.player = new Player();
    this.police = new PoliceDirector();
    this.traffic = new TrafficDirector();
    this.missions = new MissionManager();
    this.story = new Story(this);
    this.tod = new TimeOfDay();
    this.weather = new Weather();
    this.vehicles = []; this.peds = []; this.footCops = []; this.animals = []; this.bullets = []; this.flashes = []; this.floaters = [];
    this.cam = { x: 4000, y: 4000, yaw: 0, dist: 160, useDist: 160, height: 76, look: 70, ty: 12, fov: 58, zoom: 1, lookOffset: 0, trauma: 0, shakeX: 0, shakeY: 0 };
    { const z = parseFloat(lsGet('neon_zoom')); if (z >= 0.5 && z <= 2.4) this.cam.zoom = z; }
    this.time = 0; this.realDt = 0.016; this.acc = 0; this.last = 0; this.timeScale = 1; this.hitStopT = 0; this.slowTimer = 0;
    this.state = 'attract'; this.prompt = null; this.shop = null; this.mapOpen = false; this.controlsOpen = false; this.layoutEdit = false; this.panel = null;
    this.gps = { wp: null, route: null, from: null, t: 0 };
    this.attractCar = null; this.radioIdx = 3; this.fixedFrames = 0;
    this.stationNames = ['CH 1 // NIGHTCALL 88.4 FM', 'CH 2 // CYBER-PHONK 104.9', 'CH 3 // NCPD SCANNER', 'CH 4 // RADIO OFF'];
    this.hud = new HUD(this);
    this.renderer.resize();
    Input.init(this.canvas);
    this.touch = new TouchControls(this);
    this.screenMode = new ScreenMode(this);
    initSoundUI(this);
    this.quality = new QualityManager(this.renderer); this.pad = new PadInput(this); this.stats = new Stats(); this.tips = new Tips();
    this.shards = new Shards(this); this.save = new SaveGame(this); this.street = new Street(this); this.mlook = new MouseLook(this); this.cheats = new Cheats(this); this.birds = new Pigeons();
    this.initTimeUI(); this.initSystemsUI();
    window.addEventListener('resize', () => { this.renderer.resize(); Input.dirty = true; });
    // switched to another app or tab: pause (drops to idle redraws + suspends audio) instead of running flat out
    window.addEventListener('blur', () => { if (this.state === 'playing' && !this.frozen && !this.street.photo.on) this.toggleControls(true); });
    const unlock = () => this.sound.unlock();
    // a finger landing is not a "user gesture" to Safari or Chrome, lifting it is
    window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') unlock(); }); window.addEventListener('pointerup', unlock); window.addEventListener('keydown', unlock);
    document.getElementById('btn-deploy').addEventListener('click', () => this.startFromTitle());
    document.getElementById('btn-respawn').addEventListener('click', () => this.respawn());
    this.touch.refreshLegends();
    document.getElementById('btn-resume').addEventListener('click', () => this.toggleControls(false));
    document.getElementById('btn-touch-layout').addEventListener('click', () => this.startLayoutEdit());
    document.getElementById('btn-close-map').addEventListener('click', () => this.toggleMap(false));
    document.getElementById('fullMapCanvas').addEventListener('click', (e) => {
      const r = e.target.getBoundingClientRect();
      const wx = (e.clientX - r.left) / r.width * WORLD_SIZE, wy = (e.clientY - r.top) / r.height * WORLD_SIZE;
      this.setWaypoint(wx, wy);
    });
    this.spawnAttract();
    this.cam.x = this.attractCar.x; this.cam.y = this.attractCar.y;
    this.traffic.populate(this);
    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }

  /* ----- helpers used by the rest of the code ----- */
  addTrauma(n) { this.cam.trauma = Math.min(1, this.cam.trauma + n); if (this.pad) this.pad.rumble(n); }
  hitStop(s) { this.hitStopT = Math.max(this.hitStopT, s); }
  slowMo(s) { this.slowTimer = Math.max(this.slowTimer, s); }
  toast(t) { this.hud.showToast(t); }
  /* ----- save / continue, settings, stats, result card ----- */
  startFromTitle() {
    const s = this.save.read();
    this.startGame();
    if (s) { this.save.apply(s); this.toast('WELCOME BACK — ' + this.missions.done.size + '/' + CONTRACTS.length + ' JOBS · $' + this.player.cash.toLocaleString()); }
    else this.save.write();
    if (this.quality.recovered) { this.quality.recovered = false; this.toast('THE PAGE STOPPED ON ULTRA LAST TIME — USING HIGH'); }
  }
  refreshTitle() {
    const dep = document.getElementById('btn-deploy'), ng = document.getElementById('btn-newgame'), s = this.save && this.save.read(), lab = this.tod.label;
    if (dep) dep.textContent = s ? '[ CONTINUE — ' + (s.done || []).length + '/' + CONTRACTS.length + ' CONTRACTS · $' + (s.cash | 0).toLocaleString() + ' ]' : (lab === 'NIGHT' ? '[ DEPLOY INTO NIGHT ]' : (lab === 'DAY' ? '[ DEPLOY INTO DAYLIGHT ]' : '[ DEPLOY INTO THE CITY ]'));
    if (ng) { ng.hidden = !s; if (!this.newGameArm) ng.textContent = '[ NEW GAME ]'; }
  }
  initSystemsUI() {
    const $ = (id) => document.getElementById(id), q = this.quality;
    const syncQ = () => { for (const id of ['btn-quality', 'btn-quality2']) { const b = $(id); if (b) b.textContent = '[ GRAPHICS: ' + q.label + ' ]'; } for (const id of ['btn-fps', 'btn-fps2']) { const b = $(id); if (b) b.textContent = '[ FPS: ' + (q.showFps ? 'ON' : 'OFF') + ' ]'; } $('fps-counter').hidden = !q.showFps; };
    this.syncQuality = syncQ;
    for (const id of ['btn-quality', 'btn-quality2']) { const b = $(id); if (b) b.addEventListener('click', () => { q.cycle(); syncQ(); this.toast('GRAPHICS: ' + q.label + (q.mode === 'ultra' ? ' — SHARPER · USES MORE POWER' : '')); }); }
    for (const id of ['btn-fps', 'btn-fps2']) { const b = $(id); if (b) b.addEventListener('click', () => { q.toggleFps(); syncQ(); }); }
    for (const id of ['btn-stats', 'btn-stats2']) { const b = $(id); if (b) b.addEventListener('click', () => this.showStats(true)); }
    $('btn-stats-close').addEventListener('click', () => this.showStats(false));
    for (const [id, f] of [['btn-cheats', () => this.cheats.open()], ['btn-career', () => this.street.openPanel('career')], ['btn-settings', () => this.street.openPanel('settings')], ['btn-settings2', () => this.street.openPanel('settings')], ['btn-photo', () => this.street.photo.enter()]]) { const b = $(id); if (b) b.addEventListener('click', f); }
    $('btn-newgame').addEventListener('click', () => {
      const b = $('btn-newgame');
      if (!this.newGameArm) { this.newGameArm = true; b.textContent = '[ TAP AGAIN TO ERASE YOUR SAVE ]'; clearTimeout(this.armT); this.armT = setTimeout(() => { this.newGameArm = false; this.refreshTitle(); }, 6000); return; }
      this.newGameArm = false; this.save.wipe(); this.stats = new Stats(); this.tips = new Tips(); this.shards.got = new Set(); this.refreshTitle(); this.startFromTitle();
    });
    window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && !$('stats-panel').hidden) { this.showStats(false); Input.pressed.delete('Escape'); } });
    syncQ(); this.refreshTitle();
  }
  fpsUI(raw) {
    if (!this.quality.showFps) return;
    this.fpsAcc = (this.fpsAcc || 0) + raw; this.fpsN = (this.fpsN || 0) + 1;
    if (this.fpsAcc >= 0.5) { const el = document.getElementById('fps-counter'); el.textContent = Math.round(this.fpsN / this.fpsAcc) + ' FPS · ' + this.renderer.q.name + ' · ' + this.renderer.pw + '×' + this.renderer.ph; this.fpsAcc = 0; this.fpsN = 0; }
  }
  showStats(open) {
    const panel = document.getElementById('stats-panel');
    if (!open) { panel.hidden = true; return; }
    const d = this.stats.data, km = (u) => (u / PX_PER_M / 1000).toFixed(1) + ' km', done = this.missions.done.size;
    const rows = [['Time on the streets', fmtTime(d.time)], ['Story jobs', done + ' / ' + CONTRACTS.length], ['Data shards', this.shards.count + ' / ' + this.shards.list.length], ['Cash now', '$' + Math.floor(this.player.cash).toLocaleString()], ['Cash earned', '$' + Math.floor(d.earned).toLocaleString()],
      ['Driven', km(d.distCar)], ['On foot', km(d.distFoot)], ['Top speed', spdTxt(d.topKmh)], ['Best drift', d.bestDrift.toLocaleString() + ' pts'], ['Cars jacked', d.jacked], ['Vehicles wrecked', d.wrecked], ['Cops / soldiers down', d.copsDown], ['Highest wanted', '★'.repeat(d.maxWanted) || '—'], ['Times down', d.deaths]];
    document.getElementById('stats-grid').innerHTML = rows.map(([k, v]) => '<div><span>' + k + '</span><b>' + v + '</b></div>').join('') +
      '<div class="stats-bar"><span>Overall completion</span><i style="width:' + Math.round((done / CONTRACTS.length * 0.8 + this.shards.count / this.shards.list.length * 0.2) * 100) + '%"></i></div>';
    panel.hidden = false;
  }
  showResult(c, secs, doneN) {
    const el = document.getElementById('result-card');
    const j = this.story.job(c.id);
    el.innerHTML = '<small>JOB PASSED</small><b>' + jobName(c) + '</b><span>TIME ' + fmtTime(secs) + ' &nbsp;·&nbsp; +$' + c.reward.toLocaleString() + ' &nbsp;·&nbsp; ' + doneN + '/' + CONTRACTS.length + ' DONE</span>' +
      (j ? '<em><i style="color:' + CAST[j.who].color + '">' + CAST[j.who].first + ':</i> ' + j.done + '</em>' : '');
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    document.body.classList.add('passed-on');
    clearTimeout(this.resultT); this.resultT = setTimeout(() => { el.classList.remove('show'); document.body.classList.remove('passed-on'); }, 7000);
  }
  /* ----- time of day ----- */
  cycleTime() {
    const m = this.tod.cycle();
    if (m === 'day') { this.weather.idx = 0; this.weather.timer = 120; }          // sunny to start with
    else if (m === 'night') { this.weather.idx = 1; this.weather.timer = 90; }    // the signature neon drizzle
    this.toast('TIME OF DAY: ' + this.tod.label + (m === 'auto' ? ' — NIGHT AND DAY TAKE TURNS' : ''));
    this.sound.click(m === 'day' ? 1300 : (m === 'night' ? 700 : 1000));
    this.updateTimeUI(true);
  }
  initTimeUI() {
    const $ = (id) => document.getElementById(id);
    this.timeBtns = [$('btn-time-toggle'), $('btn-time-toggle2')].filter(Boolean);
    for (const b of this.timeBtns) b.addEventListener('click', () => this.cycleTime());
    this.timeChip = $('time-chip'); if (this.timeChip) this.timeChip.addEventListener('click', () => this.cycleTime());
    window.addEventListener('keydown', (e) => { if (e.code === 'KeyN' && !e.repeat && !e.ctrlKey && !e.metaKey) this.cycleTime(); });
    this.updateTimeUI(true);
  }
  updateTimeUI(force) {
    const lab = this.tod.label, day = this.tod.day > 0.5;
    if (force || this.lastTimeLab !== lab) {
      this.lastTimeLab = lab;
      for (const b of this.timeBtns) b.textContent = '[ TIME: ' + lab + ' ]';
      this.refreshTitle();
      if (this.timeChip) this.timeChip.textContent = 'TIME: ' + lab + '  [N]';
    }
    if (this.lastDayCls !== day) { this.lastDayCls = day; document.body.classList.toggle('is-day', day); }
    if (this.timeChip) this.timeChip.hidden = Input.touchOn || this.state !== 'playing' || this.mapOpen || this.controlsOpen || this.layoutEdit || !!this.panel;
  }
  floatText(x, y, text, color) { this.floaters.push({ x, y, text, color: color || '#ffffff', life: 1.6, max: 1.6 }); }
  isOnScreen(x, y, m) {
    const r = this.renderer, p = r.project(x, 12, y);
    return p.w > 0 && p.x > -m && p.x < r.W + m && p.y > -m && p.y < r.H + m;
  }
  muzzleFlash(x, y, color) {
    this.flashes.push({ x, y, r: 90, key: color === '#ff007f' ? 'magenta' : (color === '#b026ff' ? 'violet' : 'cyan'), life: 0.07, max: 0.07 });
  }
  scarePeds(x, y, r) {
    for (const a of this.animals) if (!a.dead && Math.hypot(a.x - x, a.y - y) < r) a.scare(x, y);
    for (const p of this.peds) if (!p.dead && Math.hypot(p.x - x, p.y - y) < r) p.scare(x, y, 6);
    for (const v of this.vehicles) if (v.isCivil && !v.destroyed && Math.hypot(v.x - x, v.y - y) < r * 1.3) v.panic = 6;
  }
  isPlayerSource(src) { return src === 'player' || (src instanceof Vehicle && src.driver === 'player') || (src && src.owner === 'player'); }

  /* ----- game flow ----- */
  spawnAttract() {
    const n = this.world.roadNodes[this.world.nodeIndex(4, 4)];
    const v = new Vehicle('valkyrie', n.x - 200, n.y + 0, 0);
    v.driver = 'ai'; v.aiMode = 'attract'; v.accent = '#00f5ff'; v.nitro = 100;
    v.ai = { from: this.world.nodeIndex(3, 4), to: n.id, cruise: 420, lane: 0, drift: true, noLights: true, look: 150 };
    v.vx = 300; this.vehicles.push(v); this.attractCar = v;
  }
  startGame() {
    this.sound.unlock();
    if (this.attractCar) { const i = this.vehicles.indexOf(this.attractCar); if (i >= 0) this.vehicles.splice(i, 1); this.attractCar = null; }
    this.state = 'playing';
    document.getElementById('title-overlay').hidden = true;
    this.hud.setVisible(true);
    const pl = this.player;
    pl.resetBody(1200, 6650);
    pl.cash = 500; pl.owned = [true, true, false, false, false]; pl.ammo = [Infinity, Infinity, 0, 0, 0]; pl.cur = 1;
    this.police.reset(this);
    this.missions.reset(this);
    this.story.reset();
    if (this.street) this.street.reset();
    if (this.cheats) this.cheats.reset();
    if (this.world.props) this.world.props.reset(this);
    this.gps = { wp: null, route: null, from: null, t: 0, tgt: null, tgtKey: null };
    this.vehicles = this.vehicles.filter((v) => v.isCivil);
    const car = new Vehicle('valkyrie', 1248, 6560, -Math.PI / 2);
    car.isPersonal = true; car.nitro = 70; car.parkBrake = true; car.aiMode = 'parked';
    this.vehicles.push(car); pl.personalCar = car;
    this.cam.x = pl.x; this.cam.y = pl.y; this.cam.yaw = -Math.PI / 2; this.cam.useDist = 84;
    this.peds.length = 0; this.footCops.length = 0; this.bullets.length = 0; this.animals.length = 0;
    this.traffic.populate(this);
    this.toast('WELCOME TO MIDNIGHT CITY');
    document.getElementById('gameCanvas').focus && document.getElementById('gameCanvas').setAttribute('tabindex', '0');
    this.canvas.focus();
  }
  playerDied(reason) {
    if (this.state !== 'playing') return;
    const p = this.player;
    if (this.street) this.street.onPlayerDied();
    if (p.inVehicle) p.exitVehicle(this);
    p.dead = true; this.state = 'dead'; this.stats.data.deaths++;
    let summary;
    if (reason === 'WASTED') {
      const bill = Math.min(p.cash, Math.floor(p.cash * 0.1) + 50);
      p.cash -= bill;
      summary = 'Trauma team bill: <b>-$' + bill.toLocaleString() + '</b>. Your wanted level is wiped on revival.';
    } else {
      const fine = Math.min(p.cash, Math.floor(p.cash * 0.2) + 100);
      p.cash -= fine;
      p.owned = [true, true, false, false, false]; p.ammo = [Infinity, Infinity, 0, 0, 0]; p.cur = 1;
      summary = 'Booking fine: <b>-$' + fine.toLocaleString() + '</b>. Weapons confiscated: everything but the blade and pistol.';
    }
    if (this.missions.active) summary += '<br>Active contract failed.';
    this.missions.onPlayerDied(this);
    this.story.hangUp(); document.getElementById('result-card').classList.remove('show'); document.body.classList.remove('passed-on');
    const E = this.hud.el;
    E.bReason.textContent = reason; E.bSummary.innerHTML = summary; E.busted.hidden = false;
    this.sound.wasted();
  }
  playerBusted() { if (this.cheats && this.cheats.on.god) return; this.playerDied('BUSTED — WEAPONS CONFISCATED'); }
  respawn() {
    const p = this.player;
    let sh = this.world.safehouses[0], bd = Infinity;
    for (const s of this.world.safehouses) { const d = Math.hypot(s.x - p.x, s.y - p.y); if (d < bd) { bd = d; sh = s; } }
    this.police.reset(this);
    p.resetBody(sh.x, sh.y + 120);
    const f = p.freeSpot(sh.x, sh.y + 120, this); p.x = f.x; p.y = f.y;
    this.vehicles = this.vehicles.filter((v) => !v.isPolice);
    if (!p.personalCar || p.personalCar.destroyed || Math.hypot(p.personalCar.x - sh.x, p.personalCar.y - sh.y) > 5000) {
      const car = new Vehicle('valkyrie', sh.x + 80, sh.y + 100, 0); car.isPersonal = true; car.parkBrake = true; car.aiMode = 'parked'; car.nitro = 60;
      this.vehicles.push(car); p.personalCar = car;
    }
    this.cam.x = p.x; this.cam.y = p.y;
    this.state = 'playing'; this.hud.el.busted.hidden = true;
    this.toast('SAFEHOUSE — STAY SHARP, RUNNER');
  }
  get frozen() { return this.mapOpen || this.controlsOpen || this.layoutEdit || !!this.panel; }
  setPaused() { this.sound.pause(this.frozen); }
  // MENU → EDIT TOUCH LAYOUT: the game stays paused while the controls are dragged around
  startLayoutEdit() {
    if (!this.touch.enabled) this.touch.setEnabled(true, true);
    this.toggleControls(false);
    this.layoutEdit = true; this.setPaused();
    this.touch.beginEdit();
  }
  endLayoutEdit() {
    if (!this.layoutEdit) return;
    this.layoutEdit = false; this.touch.endEdit(); this.setPaused();
    this.toast('TOUCH LAYOUT SAVED');
  }
  toggleControls(force) {
    const open = force === undefined ? !this.controlsOpen : force;
    this.controlsOpen = open;
    if (open && this.state === 'playing' && this.save) this.save.write();
    document.getElementById('controls-overlay').hidden = !open;
    this.setPaused();
  }
  toggleMap(force) {
    if (this.state === 'attract') return;
    const open = force === undefined ? !this.mapOpen : force;
    if (this.state === 'dead') return;
    this.mapOpen = open;
    this.hud.el.mapOverlay.hidden = !open;
    this.setPaused();
    if (open) { this.hud.buildContractList(this); this.hud.drawFullMap(this); }
  }
  setWaypoint(x, y) {
    this.gps.wp = { x, y }; this.gps.t = 0; this.gps.from = null;
    this.updateRoute(true);
    this.toast('GPS WAYPOINT SET');
    this.sound.click(1100);
  }
  navTarget() {
    const rt = this.street && this.street.navTarget(); if (rt) return rt;
    if (this.gps.wp) return { x: this.gps.wp.x, y: this.gps.wp.y, key: 'wp' };
    const t = this.missions.target;
    if (t) return { x: t.x, y: t.y, key: 'm' + (this.missions.active ? this.missions.active.id : 't' + this.missions.tracked) };
    return null;
  }
  updateRoute(force) {
    const gp = this.gps, tg = this.navTarget();
    if (!tg) { gp.route = null; gp.tgt = null; gp.tgtKey = null; return; }
    const p = this.player.pos;
    const moved = gp.from ? Math.hypot(p.x - gp.from.x, p.y - gp.from.y) : 1e9, tmoved = gp.tgt ? Math.hypot(tg.x - gp.tgt.x, tg.y - gp.tgt.y) : 1e9;
    if (!force && moved < 250 && tmoved < 300 && gp.tgtKey === tg.key) return;
    const n0 = this.world.getNearestRoadNode(p.x, p.y), n1 = this.world.getNearestRoadNode(tg.x, tg.y);
    const path = findRoadPath(this.world.roadNodes, n0.id, n1.id);
    path.unshift({ x: p.x, y: p.y }); path.push({ x: tg.x, y: tg.y });
    gp.route = path; gp.from = { x: p.x, y: p.y }; gp.tgt = { x: tg.x, y: tg.y }; gp.tgtKey = tg.key;
  }

  /* ----- keyboard ----- */
  handleKeys() {
    const p = this.player;
    if (Input.hit('KeyP')) { const m = this.sound.toggleMute(); this.toast(m ? 'AUDIO MUTED' : 'AUDIO ON'); }
    if (this.panel) { if (Input.hit('Escape') || (this.panel === 'photo' && Input.hit('KeyC')) || (this.panel === 'career' && Input.hit('KeyL')) || (this.panel === 'story' && Input.hit('Tab'))) { if (this.panel === 'cheats') this.cheats.close(); else this.street.closePanel(); } return; }
    if (this.layoutEdit) { if (Input.hit('Escape')) this.endLayoutEdit(); return; }
    if (Input.hit('Escape')) { if (this.mapOpen) this.toggleMap(false); else this.toggleControls(); }
    if (this.controlsOpen) return;
    if (this.state !== 'playing') { return; }
    if (Input.hit('KeyM')) this.toggleMap();
    if (this.mapOpen) return;
    if (Input.hit('KeyC')) { this.street.photo.enter(); return; }
    if (Input.hit('KeyL')) { this.street.openPanel('career'); return; }
    if (Input.hit('Tab')) { this.story.openLog(); return; }
    if (Input.hit('KeyR') && p.inVehicle) {
      this.radioIdx = (this.radioIdx + 1) % 4;
      this.sound.setStation(this.radioIdx); this.sound.tune();
      this.hud.showRadio(this.stationNames[this.radioIdx]);
    }
    if (Input.hit('KeyT')) this.missions.toggleGig(this);
    if (Input.hit('KeyQ')) p.summonValet(this);
    if (Input.hit('F9')) this.unstuckPlayer();
    for (let i = 0; i < 5; i++) {
      if (Input.hit('Digit' + (i + 1))) {
        if (this.shop && this.shop.type === 'arms') this.buyWeapon(i); else p.selectWeapon(i, this);
      }
    }
    if (Input.wheel !== 0) {
      let i = p.cur;
      for (let k = 0; k < 5; k++) { i = (i + Input.wheel + 5) % 5; if (p.owned[i]) break; }
      p.selectWeapon(i, this);
    }
    // chop-shop spray consumes E
    if (this.shop && this.shop.onUse && Input.hit('KeyE')) { Input.pressed.delete('KeyE'); this.shop.onUse(); }
  }
  buyWeapon(slot) {
    const p = this.player, w = WEAPONS[slot];
    if (w.infinite) { p.selectWeapon(slot, this); return; }
    if (!p.owned[slot]) {
      if (p.cash < w.price) { this.toast('NOT ENOUGH CASH — ' + w.name + ' $' + w.price); return; }
      p.addCash(-w.price); p.owned[slot] = true; p.ammo[slot] = w.clipAdd; p.cur = slot;
      this.toast(w.name + ' PURCHASED'); this.sound.click(1250);
    } else {
      const price = Math.floor(w.price * 0.35);
      if (p.ammo[slot] >= w.maxAmmo) { this.toast(w.name + ' AMMO FULL'); p.cur = slot; return; }
      if (p.cash < price) { this.toast('NOT ENOUGH CASH — REFILL $' + price); return; }
      p.addCash(-price); p.ammo[slot] = Math.min(w.maxAmmo, p.ammo[slot] + w.clipAdd); p.cur = slot;
      this.toast(w.name + ' REFILLED'); this.sound.click(1250);
    }
  }
  doSpray() {
    const p = this.player, v = p.inVehicle;
    if (!v) return;
    if (p.cash < 250) { this.toast('PAY & SPRAY NEEDS $250'); return; }
    p.addCash(-250); if (this.street) this.street.sprayed = this.time;
    v.hp = v.maxHp; v.tiresPopped = 0; v.disabled = 0;
    const pal = ['#00f5ff', '#ff007f', '#ffbe00', '#b026ff', '#00ff88', '#ff7a00'];
    let c; do { c = pal[(Math.random() * pal.length) | 0]; } while (c === v.accent);
    v.accent = c; v.paint = c; v.hitFlash = 0.3;
    for (let i = 0; i < 26; i++) this.particles.spark(v.x, v.y, 0, 0, c);
    this.particles.ring(v.x, v.y, c, 20, 0.7);
    if (this.police.wantedLevel > 0) {
      if (!this.police.losActive) { this.police.lockWanted = 0; this.police.setWanted(0, this); this.toast('RESPRAYED — HEAT WIPED'); }
      else this.toast('REPAIRED — BUT THE COPS HAVE EYES ON YOU');
    } else this.toast('VEHICLE REPAIRED & REPAINTED');
    this.sound.heal();
  }
  unstuckPlayer() {
    const p = this.player;
    if (p.inVehicle) this.unstuckVehicle(p.inVehicle);
    else { const c = this.world.getNearestCurbPoint(p.x, p.y); p.x = c.x; p.y = c.y; p.vx = p.vy = 0; }
    this.toast('UNSTUCK — MOVED TO NEAREST ROAD');
    this.particles.ring(p.pos.x, p.pos.y, '#00f5ff', 16, 0.5);
  }
  unstuckVehicle(v) {
    const c = this.world.getNearestCurbPoint(v.x, v.y);
    v.x = c.x; v.y = c.y; v.vx *= 0.2; v.vy *= 0.2; v.airTimer = 0; v.airScale = 1;
    const n = this.world.getNearestRoadNode(c.x, c.y);
    if (n.links.length) { const m = this.world.roadNodes[n.links[0]]; if (Math.abs(c.x - n.x) < 60 || Math.abs(c.y - n.y) < 60) v.angle = Math.atan2(m.y - n.y, m.x - n.x); }
    if (this.player.inVehicle === v) { this.player.x = v.x; this.player.y = v.y; }
  }
  recoverVehicle(v, pt) {
    if (this.isOnScreen(v.x, v.y, 60) && !pt) { if (v.ai) v.ai.rev = v.spec.bike ? 0.35 : 1.4; return; }
    const c = pt || this.world.getNearestCurbPoint(v.x, v.y);
    this.particles.ring(v.x, v.y, '#00f5ff', 12, 0.4);
    v.x = c.x; v.y = c.y; v.vx = v.vy = 0;
    if (v.ai && v.ai.path) v.ai.pi = Math.min(v.ai.pi, v.ai.path.length - 1);
    if (v.aiMode === 'civil' || v.aiMode === 'flee' || v.aiMode === 'convoy' || v.aiMode === 'attract') {
      const n = this.world.getNearestRoadNode(v.x, v.y);
      v.ai.from = n.id; v.ai.to = n.links[0];
    }
  }
  onDriftEnded(v) {
    if (v.driver === 'player') this.missions.onDrift(v, this);
    if (this.street) this.street.onDrift(v);
    if (v.driver !== 'player' || v.driftScore < 150) return;
    this.stats.data.bestDrift = Math.max(this.stats.data.bestDrift, Math.round(v.driftScore));
    const bonus = Math.floor(v.driftScore / 12);
    this.player.addCash(bonus, this); this.player.totalDrift += v.driftScore;
    this.floatText(v.x, v.y - 34, 'DRIFT +$' + bonus, '#ff007f');
    this.hud.lastDrift = { score: v.driftScore, t: this.time };
  }
  onHack(t) {
    t.hacked = true; t.rearm = 90;
    this.player.addCash(150, this);
    this.floatText(t.x, t.y - 26, 'ACCESS GRANTED +$150', '#00ff88');
    this.sound.click(1500);
    this.missions.onHack(t, this);
  }
  onVehicleDestroyed(v, src) {
    this.missions.onVehicleDestroyed(v, this);
    if (this.street) this.street.onDestroyed(v, src);
    if (this.isPlayerSource(src) || v.lastAttacker === 'player') {
      if (!v.isPersonal) this.stats.data.wrecked++;
      if (v.isPolice) this.police.reportCrime(3, v.x, v.y, true);
      else if (v.isCivil) this.police.reportCrime(1, v.x, v.y);
    }
  }
  onVehicleCollision(a, b, impact) {
    if (this.street) this.street.onCollision(a, b, impact);
    for (const [x, y] of [[a, b], [b, a]]) {
      if (x.isCivil && x.panic <= 0 && impact > 100) x.panic = 5;
    }
    const pa = a.driver === 'player' ? a : (b.driver === 'player' ? b : null);
    if (pa && impact > 160) {
      const o = pa === a ? b : a;
      if (o.isPolice) this.police.reportCrime(2, o.x, o.y, true);
      else if (o.isCivil && impact > 260) this.police.reportCrime(1, o.x, o.y);
    }
  }

  /* ----- weapons & explosions ----- */
  fireBullet(o) {
    const sp = o.speed || 1200;
    this.bullets.push({
      x: o.x, y: o.y, vx: Math.cos(o.angle) * sp, vy: Math.sin(o.angle) * sp, owner: o.owner, damage: o.damage, range: o.range || 600,
      color: o.color || '#00f5ff', kind: o.kind || 'bullet', blast: o.blast || 0, disable: o.disable || 0, ignore: o.owner === 'player' ? this.player.inVehicle : null
    });
  }
  meleeAttack(pl, w) {
    const org = pl.inVehicle || pl;
    let hit = false;
    for (const pd of this.peds) {
      if (pd.dead) continue;
      const d = Math.hypot(pd.x - org.x, pd.y - org.y);
      if (d < w.range && Math.abs(angleDiff(pl.aim, Math.atan2(pd.y - org.y, pd.x - org.x))) < 1.1) { pd.kill(this); hit = true; this.police.reportCrime(1, pd.x, pd.y); }
    }
    for (const c of this.footCops) {
      if (c.dead) continue;
      const d = Math.hypot(c.x - org.x, c.y - org.y);
      if (d < w.range && Math.abs(angleDiff(pl.aim, Math.atan2(c.y - org.y, c.x - org.x))) < 1.1) { c.hurt(w.damage, this, 'player'); hit = true; this.police.reportCrime(2, c.x, c.y, true); }
    }
    if (hit) { this.addTrauma(0.15); this.hitStop(0.04); for (let i = 0; i < 6; i++) this.particles.spark(org.x + Math.cos(pl.aim) * 40, org.y + Math.sin(pl.aim) * 40, 0, 0, '#00f5ff'); }
  }
  explode(x, y, radius, damage, opts) {
    opts = opts || {};
    const P = this.particles;
    P.ring(x, y, '#ffbe00', radius * 0.3, 0.45); P.ring(x, y, '#ff7a00', radius * 0.15, 0.6);
    for (let i = 0; i < 18; i++) P.fire(x + (Math.random() - 0.5) * radius * 0.6, y + (Math.random() - 0.5) * radius * 0.6, true);
    for (let i = 0; i < 14; i++) P.spark(x, y, 0, 0, '#ffd060');
    for (let i = 0; i < 6; i++) P.smoke(x, y, true);
    this.flashes.push({ x, y, r: radius * 2.6, key: 'orange', life: 0.45, max: 0.45 });
    const cd = Math.hypot(x - this.cam.x, y - this.cam.y);
    this.addTrauma(clamp(0.85 * (1 - cd / 1500), 0, 0.85));
    this.sound.explosion(cd, x, y);
    const attacker = opts.attacker || opts.owner;
    const byPlayer = this.isPlayerSource(attacker) || opts.owner === 'player';
    for (const v of this.vehicles) {
      if (v === opts.source) continue;
      const d = Math.hypot(v.x - x, v.y - y), reach = radius + v.radius * 0.6;
      if (d > reach) continue;
      const fall = clamp(1 - d / reach, 0, 1), dmg = damage * clamp(fall * 1.5, 0.2, 1);
      if (!v.destroyed) { v.hurt(dmg, this, byPlayer ? 'player' : (opts.source || attacker)); }
      const n = d > 1 ? { x: (v.x - x) / d, y: (v.y - y) / d } : { x: 1, y: 0 };
      v.vx += n.x * 260 * fall; v.vy += n.y * 260 * fall;
      if (byPlayer && v.isPolice) this.police.reportCrime(3, v.x, v.y, true);
    }
    const pl = this.player;
    if (!pl.inVehicle && !pl.dead) {
      const d = Math.hypot(pl.x - x, pl.y - y);
      if (d < radius) { const fall = 1 - d / radius; pl.hurt(damage * fall * 0.85, this); pl.vx += (pl.x - x) / (d || 1) * 380 * fall; pl.vy += (pl.y - y) / (d || 1) * 380 * fall; }
    }
    for (const p of this.peds) { if (!p.dead && Math.hypot(p.x - x, p.y - y) < radius) { p.kill(this); if (byPlayer) this.police.reportCrime(1, p.x, p.y); } else if (!p.dead && Math.hypot(p.x - x, p.y - y) < radius * 3) p.scare(x, y, 6); }
    for (const c of this.footCops) { const d = Math.hypot(c.x - x, c.y - y); if (!c.dead && d < radius) c.hurt(damage * (1 - d / radius) * 1.3 + 10, this, byPlayer ? 'player' : null); }
    const h = this.police.heli;
    if (h && Math.hypot(h.x - x, h.y - y) < radius && !opts.missile) this.police.damageHeli(damage * 2, this, byPlayer);
  }
  explodeEmp(x, y, w) {
    const P = this.particles;
    P.ring(x, y, '#b026ff', w.blast * 0.35, 0.5); P.ring(x, y, '#00f5ff', w.blast * 0.2, 0.7);
    for (let i = 0; i < 24; i++) P.spark(x, y, 0, 0, '#b026ff');
    this.flashes.push({ x, y, r: w.blast * 2, key: 'violet', life: 0.35, max: 0.35 });
    this.sound.empBlast(x, y); this.addTrauma(0.12);
    for (const v of this.vehicles) {
      if (v.destroyed || Math.hypot(v.x - x, v.y - y) > w.blast + v.radius * 0.5) continue;
      v.disabled = w.disable; v.lastAttacker = 'player'; v.hurt(w.dmg || 20, this, 'player');
      if (v.isPolice) this.police.reportCrime(2, v.x, v.y, true);
      if (v.driver === 'ai') v.panic = 4;
    }
    for (const c of this.footCops) if (!c.dead && Math.hypot(c.x - x, c.y - y) < w.blast) { c.stun = 3.5; c.hurt(12, this, 'player'); }
    for (const p of this.peds) if (!p.dead && Math.hypot(p.x - x, p.y - y) < w.blast * 1.5) p.scare(x, y, 6);
    const h = this.police.heli; if (h && Math.hypot(h.x - x, h.y - y) < w.blast + 60) { h.disabled = w.disable; h.tele = 0; h.burst = 0; }
  }
  updateBullets(dt) {
    const sp = this.world.spatial, B = this.bullets;
    for (let i = B.length - 1; i >= 0; i--) {
      const b = B[i];
      const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
      const step = Math.hypot(b.vx * dt, b.vy * dt);
      b.range -= step;
      let dead = false, hx = nx, hy = ny;
      const ray = raycastSegment(b.x, b.y, nx, ny, sp);
      if (ray.hit) { dead = true; hx = ray.x; hy = ray.y; for (let k = 0; k < 4; k++) this.particles.spark(hx, hy, -b.vx * 0.1, -b.vy * 0.1, b.color); }
      if (!dead) {
        // vehicles
        for (const v of this.vehicles) {
          if (v === b.ignore || v.airTimer > 0 || (b.owner === 'cop' && (v.army || v.isPolice))) continue;
          const ddx = v.x - nx, ddy = v.y - ny;
          if (ddx * ddx + ddy * ddy > 3600) continue;
          if (pointInOBB(nx, ny, v.getOBB(), 2) || pointInOBB((b.x + nx) / 2, (b.y + ny) / 2, v.getOBB(), 2)) {
            dead = true;
            if (b.kind === 'bullet') {
              if (b.owner === 'cop' && v.driver === 'player') { v.hurt(b.damage * 0.5, this, 'cop'); this.player.hurt(b.damage * 0.35, this); }
              else if (!v.destroyed) { v.hurt(b.damage * 0.4, this, b.owner === 'player' ? 'player' : null); if (b.owner === 'player') { if (v.isPolice) this.police.reportCrime(2, v.x, v.y, true); else if (v.isCivil) { v.panic = 6; this.police.reportCrime(1, v.x, v.y); } } }
              for (let k = 0; k < 3; k++) this.particles.spark(nx, ny, -b.vx * 0.1, -b.vy * 0.1, '#ffd060');
            }
            break;
          }
        }
      }
      if (!dead && b.kind === 'bullet') {
        for (const p of this.peds) {
          if (p.dead) continue;
          if (Math.hypot(p.x - nx, p.y - ny) < 9) { p.kill(this); dead = true; if (b.owner === 'player') { this.police.reportCrime(1, p.x, p.y); this.scarePeds(p.x, p.y, 500); } break; }
        }
        if (!dead) for (const c of this.footCops) {
          if (c.dead) continue;
          if (Math.hypot(c.x - nx, c.y - ny) < 11) { c.hurt(b.damage, this, b.owner === 'player' ? 'player' : null); dead = true; if (b.owner === 'player') this.police.reportCrime(2, c.x, c.y, true); break; }
        }
        const pl = this.player;
        if (!dead && b.owner === 'cop' && !pl.inVehicle && !pl.dead && Math.hypot(pl.x - nx, pl.y - ny) < 12) { pl.hurt(b.damage, this); dead = true; }
        const h = this.police.heli;
        if (!dead && b.owner === 'player' && h && Math.hypot(h.x - nx, h.y - ny) < 40) { this.police.damageHeli(b.damage * 0.6, this, true); dead = true; this.particles.spark(nx, ny, 0, 0, '#ffd060'); }
      } else if (!dead && (b.kind === 'grenade' || b.kind === 'emp')) {
        for (const p of this.peds) if (!p.dead && Math.hypot(p.x - nx, p.y - ny) < 9) { dead = true; break; }
        if (!dead && b.owner !== 'cop') for (const c of this.footCops) if (!c.dead && Math.hypot(c.x - nx, c.y - ny) < 12) { dead = true; break; }
      }
      if (!dead && b.range <= 0) dead = true;
      if (dead) {
        if (b.kind === 'grenade') this.explode(hx, hy, b.blast || 140, b.damage, { owner: b.owner });
        else if (b.kind === 'emp') this.explodeEmp(hx, hy, { blast: b.blast, disable: b.disable, dmg: b.damage });
        B[i] = B[B.length - 1]; B.pop();
      } else { b.x = nx; b.y = ny; }
    }
  }

  /* ----- main simulation step ----- */
  mouseToWorld() {
    const c = this.cam, r = this.renderer;
    if (Input.locked) {
      // crosshair aim: the point under the crosshair if it is in front of you, else straight down the camera line
      const o = this.player.pos, fx = Math.cos(c.yaw), fy = Math.sin(c.yaw), h = r.unproject(r.W / 2, r.H * CROSS_Y, 12);
      if (h && (h.x - o.x) * fx + (h.z - o.y) * fy > 70 && Math.hypot(h.x - o.x, h.z - o.y) < 1600) { Input.mouseWorld.x = h.x; Input.mouseWorld.y = h.z; }
      else { Input.mouseWorld.x = o.x + fx * 650; Input.mouseWorld.y = o.y + fy * 650; }
      Input.mouseX = r.W / 2; Input.mouseY = r.H * CROSS_Y;
      return;
    }
    const hit = r.unproject(Input.mouseX, Input.mouseY, 12);
    let x, y;
    if (hit && Math.hypot(hit.x - c.x, hit.z - c.y) < 2200) { x = hit.x; y = hit.z; }
    else { x = c.x + Math.cos(c.yaw) * 600; y = c.y + Math.sin(c.yaw) * 600; }
    Input.mouseWorld.x = x; Input.mouseWorld.y = y;
  }
  step(dt) {
    this.time += dt;
    const pl = this.player, W = this.world;
    this.weather.update(dt, this);
    this.mouseToWorld();
    this.handleKeys();
    this.stats.tick(dt, this); this.shards.update(this); this.birds.update(dt, this); if (this.world.props) this.world.props.update(dt, this); this.tips.update(dt, this); this.save.tick(dt);
    this.prompt = this.state === 'playing' ? this.prompt : null;
    if (this.frozen) return;
    this.cheats.update();
    if (this.state === 'playing') pl.update(dt, this);
    // vehicles
    for (const v of this.vehicles) {
      if (v.destroyed) { v.update(dt, this); continue; }
      if (v.driver === 'ai') { AI.update(v, dt, this); if (v.army) AI.armyFire(v, dt, this); }
      else if (v.driver === null) {
        v.throttle = 0; v.steer = 0; v.handbrake = false; v.nitroActive = false; v.brake = 0;
        if (v.coastT > 0) { v.coastT -= dt; if (v.coastT <= 0) v.parkBrake = true; }
      }
      v.update(dt, this);
    }
    const V = this.vehicles;
    for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) {
      const a = V[i], b = V[j];
      if (a.destroyed && b.destroyed && a.vx === 0 && b.vx === 0) continue;
      Vehicle.collide(a, b, this);
    }
    pl.postVehicleSync();
    // vehicles hitting pedestrians / cops
    for (const v of V) {
      if (v.destroyed || v.airTimer > 0) continue;
      const sp = v.speed;
      if (sp < 90) continue;
      for (const p of this.peds) {
        if (p.dead) continue;
        const dx = p.x - v.x, dy = p.y - v.y;
        if (dx * dx + dy * dy > 4900) continue;
        if (sp > 150 && pointInOBB(p.x, p.y, v.getOBB(), 4)) { p.kill(this); if (v.driver === 'player') { this.police.reportCrime(1, p.x, p.y); this.addTrauma(0.12); this.floatText(p.x, p.y - 12, 'HIT', '#ff007f'); } }
        else if (v.driver === 'player' && sp > 220 && dx * dx + dy * dy < 7000) p.scare(v.x, v.y, 4);
      }
      for (const c of this.footCops) {
        if (c.dead) continue;
        if (sp > 150 && pointInOBB(c.x, c.y, v.getOBB(), 4)) { c.hurt(95, this, v.driver === 'player' ? 'player' : null); }
      }
      for (const a of this.animals) {
        if (a.dead) continue;
        const adx = a.x - v.x, ady = a.y - v.y;
        if (adx * adx + ady * ady > 6400) continue;
        if (sp > 150 && a.kind !== 'pigeon' && pointInOBB(a.x, a.y, v.getOBB(), 3)) { a.dead = true; a.deadTimer = 10; this.particles.blood(a.x, a.y); }
        else if (sp > 120 && a.state !== 'flee' && a.state !== 'fly') a.scare(v.x, v.y);
      }
    }
    this.updateBullets(dt);
    for (const p of this.peds) p.update(dt, this);
    for (const a of this.animals) a.update(dt, this);
    for (const c of this.footCops) c.update(dt, this);
    // lasers & terminals
    for (const lz of W.lasers) {
      const a = lz.alley, ph = (this.time + lz.phase * 3) % lz.period;
      lz.active = ph < lz.onTime;
      if (lz.vertical) { const cy = a.y + a.h / 2 + Math.sin(this.time * lz.speed + lz.phase) * (a.h / 2 - 50); lz.x1 = a.x; lz.y1 = cy; lz.x2 = a.x + a.w; lz.y2 = cy; }
      else { const cx = a.x + a.w / 2 + Math.sin(this.time * lz.speed + lz.phase) * (a.w / 2 - 50); lz.x1 = cx; lz.y1 = a.y; lz.x2 = cx; lz.y2 = a.y + a.h; }
      if (lz.active && this.state === 'playing' && !pl.dead && (!pl.inVehicle || pl.inVehicle.specId === 'kitsune') && pl.laserCd <= 0 && !pl.invulnerable) {
        if (Math.abs(pl.pos.x - (a.x + a.w / 2)) < a.w && Math.abs(pl.pos.y - (a.y + a.h / 2)) < a.h + 40 && distToSegment(pl.pos.x, pl.pos.y, lz.x1, lz.y1, lz.x2, lz.y2) < 9) {
          pl.laserCd = 1.2; pl.hurt(15, this);
          this.police.addWanted(1, this); this.toast('LASER TRIPPED  +1 STAR');
          for (let k = 0; k < 8; k++) this.particles.spark(pl.pos.x, pl.pos.y, 0, 0, '#ff2a4b');
        }
      }
    }
    for (const t of W.terminals) if (t.hacked && !this.missions.terms.includes(t)) { t.rearm -= dt; if (t.rearm <= 0) t.hacked = false; }
    if (this.state === 'playing') {
      this.police.update(dt, this);
      this.missions.update(dt, this);
      this.story.update(dt);
      this.updateWorldPads(dt);
      this.street.update(dt); this.street.pushMarkers(this.missions.markers);
      this.gps.t += dt;
      if (this.gps.t > 1.2) { this.gps.t = 0; this.updateRoute(false); }
      if (this.gps.wp && Math.hypot(pl.pos.x - this.gps.wp.x, pl.pos.y - this.gps.wp.y) < 120) { this.gps.wp = null; this.gps.route = null; this.gps.tgtKey = null; this.toast('DESTINATION REACHED'); }
    }
    this.traffic.update(dt, this);
    // attract car lifecycle
    if (this.state === 'attract') {
      const a = this.attractCar;
      if (!a || a.destroyed || this.vehicles.indexOf(a) < 0) { this.spawnAttract(); }
      else if (Math.random() < dt * 0.4 && a.hp < a.maxHp * 0.7) a.hp = a.maxHp;
    }
    this.particles.update(dt);
    for (let i = this.flashes.length - 1; i >= 0; i--) { this.flashes[i].life -= dt; if (this.flashes[i].life <= 0) this.flashes.splice(i, 1); }
    for (let i = this.floaters.length - 1; i >= 0; i--) { this.floaters[i].life -= dt; if (this.floaters[i].life <= 0) this.floaters.splice(i, 1); }
    this.updateCamera(dt);
    if (this.state !== 'dead') this.sound.update(dt, this);
  }
  updateWorldPads(dt) {
    const pl = this.player, pos = pl.pos, W = this.world;
    // safehouse heal
    for (const s of W.safehouses) {
      if (Math.hypot(pos.x - s.x, pos.y - s.y) < 92) {
        if (pl.hp < pl.maxHp || pl.armor < 60) { pl.hp = Math.min(pl.maxHp, pl.hp + 22 * dt); pl.armor = Math.min(Math.max(pl.armor, 60), pl.armor + 12 * dt); if (!this.prompt) this.prompt = { x: pos.x, y: pos.y - 30, text: 'SAFEHOUSE // RECOVERING' }; }
      }
    }
    this.shop = null;
    if (!pl.inVehicle) {
      for (const k of W.blackMarkets) if (Math.hypot(pos.x - k.x, pos.y - k.y) < 72) {
        const parts = WEAPONS.map((w, i) => {
          if (w.infinite) return '[' + (i + 1) + '] ' + w.name.split(' ')[0] + ' EQUIP';
          return '[' + (i + 1) + '] ' + w.name.split(' ')[0] + (pl.owned[i] ? ' +' + w.clipAdd + ' $' + Math.floor(w.price * 0.35) : ' $' + w.price);
        });
        this.shop = { type: 'arms', text: 'BLACK MARKET  ' + parts.join('   ') + '   — [1-5] BUY/EQUIP WEAPON' };
        break;
      }
    } else {
      for (const k of W.chopShops) if (Math.abs(pos.x - k.x) < 80 && Math.abs(pos.y - k.y) < 80) { this.shop = { type: 'garage', use: 'GARAGE', sub: 'TUNE · FIX', text: '[E] GARAGE — REPAIR & RESPRAY · TUNE-UPS · UNDERGLOW · VALET RIDE', onUse: () => this.street.openPanel('garage') }; break; }
    }
  }
  updateCamera(dt) {
    const pl = this.player, c = this.cam;
    const veh = this.state === 'attract' ? this.attractCar : pl.inVehicle;
    const t = veh || pl;
    if (!t) return;
    const lead = veh ? 0.09 : 0;
    const fx = t.x + (t.vx || 0) * lead, fy = t.y + (t.vy || 0) * lead;
    const k = 1 - Math.exp(-16 * dt);
    c.x += (fx - c.x) * k; c.y += (fy - c.y) * k;
    // chase yaw: behind the car with a little lag so drifts swing the view like a GTA chase cam
    let target = c.yaw;
    // look input: locked mouse / trackpad motion, right-drag, or a touch swipe on the empty screen
    const mx = (Input.locked ? Input.lookDX : 0) + Input.swipeX, my = (Input.locked ? Input.lookDY : 0) + Input.swipeY;
    const look = ((Input.rmb ? Input.dragX * 0.006 : 0) + mx * 0.0034) * Settings.sens;
    if (my) c.pitch = clamp((c.pitch || 0) + my * 0.0026 * Settings.sens, -0.35, 0.6);
    if (look !== 0 || Input.rmb) c.lookIdle = 0; else c.lookIdle = (c.lookIdle || 0) + dt;
    if (veh) {
      let a = veh.angle;
      if (veh.speed > 200 && veh.forwardSpeed > 0) a += angleDiff(veh.angle, Math.atan2(veh.vy, veh.vx)) * 0.4;
      c.lookOffset = normalizeAngle(c.lookOffset + look);
      if (c.lookIdle > 1.2) c.lookOffset *= Math.exp(-2.4 * dt);      // swing back behind the car once you stop looking
      target = a + c.lookOffset;
      c.yaw += angleDiff(c.yaw, target) * (1 - Math.exp(-(look !== 0 ? 14 : 4.4) * dt));
    } else {
      c.lookOffset = 0;
      // on foot the camera is yours: the runner moves (and aims) relative to wherever it points
      if (look !== 0) c.yaw += look;
      else if (!Input.locked && c.lookIdle > 1 && (Input.down('ArrowUp') || Input.axisY < -0.5) && Math.hypot(pl.vx, pl.vy) > 80 && pl.tuckT <= 0) c.yaw += angleDiff(c.yaw, Math.atan2(pl.vy, pl.vx)) * (1 - Math.exp(-1.9 * dt));
      c.yaw = normalizeAngle(c.yaw);
    }
    // the third axis of looking around: pull the camera in or out (pinch, or hold Z / X); it stays where you leave it
    const zin = Input.down('KeyZ') || Input.down('Equal'), zout = Input.down('KeyX') || Input.down('Minus');
    const zBy = Input.zoomBy + (zout ? 1.3 * dt : 0) - (zin ? 1.3 * dt : 0);
    if (zBy && this.state === 'playing') { c.zoom = clamp(c.zoom * Math.exp(zBy), 0.5, 2.4); this.zoomUnsaved = true; }
    else if (this.zoomUnsaved) { this.zoomUnsaved = false; lsSet('neon_zoom', c.zoom.toFixed(3)); }
    const zm = veh || this.state === 'playing' ? c.zoom : 1;
    const spd = veh ? veh.speed : 0, boost = veh && veh.nitroActive && veh.nitro > 0 && veh.throttle > 0;
    const tDist = (veh ? 140 + spd * 0.07 : 80) * Settings.cam * zm, tH = (veh ? 62 + spd * 0.018 : 44) * (0.6 + 0.4 * Settings.cam) * (0.4 + 0.6 * zm) + (c.pitch || 0) * (veh ? 85 : 58);
    const tFov = veh ? 58 + (clamp(spd / 800, 0, 1) * 8 + (boost ? 9 : 0)) * (0.35 + 0.65 * Settings.speedfx) : 56;
    const tLook = veh ? 70 + spd * 0.05 : 40;
    const kk = 1 - Math.exp(-3.5 * dt);
    c.dist += (tDist - c.dist) * kk; c.height += (tH - c.height) * kk; c.fov += (tFov - c.fov) * (1 - Math.exp(-3 * dt)); c.look += (tLook - c.look) * kk;
    const gy = (t.vgy !== undefined ? t.vgy : 0) + (veh ? 12 : 14);
    c.ty += (gy - c.ty) * kk;
    // keep the camera out of walls
    const ex = c.x - Math.cos(c.yaw) * c.dist, ez = c.y - Math.sin(c.yaw) * c.dist;
    const ray = raycastSegment(c.x, c.y, ex, ez, this.world.spatial);
    const want = ray.hit ? Math.max(46, Math.hypot(ray.x - c.x, ray.y - c.y) - 18) : c.dist;
    if (want < c.useDist) c.useDist = want; else c.useDist += (want - c.useDist) * (1 - Math.exp(-3 * dt));
    c.trauma = Math.max(0, c.trauma - dt * 1.6);
    const s = c.trauma * c.trauma * 26 * Settings.shake;
    c.shakeX = (Math.random() - 0.5) * 2 * s; c.shakeY = (Math.random() - 0.5) * 2 * s;
  }

  /* ----- frame loop ----- */
  frame(ts) {
    requestAnimationFrame(this.frame);
    this.pad.poll();
    // Frame pacing (heat): the simulation runs at a fixed 60 Hz, so drawing faster only repeats identical frames and
    // makes 120 Hz laptops run hot. Behind a pause menu / map / panel the world is frozen: redraw a few times a second,
    // or at once when there's input.
    if (Input.pressed.size) Input.dirty = true;
    const still = this.frozen && this.panel !== 'photo';
    const gap = still ? (Input.dirty ? 0 : 200) : (Settings.fps === 30 && this.panel !== 'photo' ? 27 : 10.5);
    if (this.lastDraw && ts - this.lastDraw < gap) return;
    this.lastDraw = ts; Input.dirty = false; this.draws = (this.draws || 0) + 1;
    if (!this.last) this.last = ts;
    let dt = (ts - this.last) / 1000; this.last = ts; const rawDt = dt;
    dt = clamp(dt, 0, MAX_FRAME_DT);
    this.quality.tick(rawDt, this.state === 'playing' && !this.frozen && !document.hidden, Settings.fps);
    this.fpsUI(rawDt);
    this.realDt = dt;
    if (this.slowTimer > 0) { this.slowTimer -= dt; this.timeScale = 0.5; if (this.slowTimer <= 0) this.timeScale = 1; }
    let ran = 0;
    if (this.hitStopT > 0) this.hitStopT -= dt;
    else {
      this.acc += dt * this.timeScale;
      while (this.acc >= FIXED_DT && ran < 5) { this.step(FIXED_DT); Input.endFrame(); this.acc -= FIXED_DT; ran++; this.fixedFrames++; }
      if (ran === 5) this.acc = 0;
    }
    if (this.hitStopT > 0) { this.mouseToWorld(); }
    this.tod.update(dt, this.frozen, rawDt);
    this.street.photo.update(Math.min(rawDt, 0.1));
    this.renderer.render(this);
    this.hud.update(this, dt);
    this.street.ui(dt);
    this.mlook.update();
    this.touch.update(this, dt);
    this.screenMode.update(this);
    this.updateTimeUI();
    // (edge-triggered input is discarded after the first simulation step that saw it)
  }
  handleKeysIdle() {
    if (this.mapOpen && Input.hit('KeyM')) this.toggleMap(false);
    if (Input.hit('KeyP')) { const m = this.sound.toggleMute(); this.toast(m ? 'AUDIO MUTED' : 'AUDIO ON'); }
  }
}

/* ---------------------------- BOOT ---------------------------- */
(function boot() {
  try {
    const game = new Game();
    window.GAME = game;
  } catch (e) {
    const box = document.querySelector('#title-overlay .glass');
    if (box) box.insertAdjacentHTML('afterbegin', '<p style="color:#ff2a4b;font-family:monospace">3D renderer failed to start: ' + String(e && e.message || e).replace(/</g, '&lt;') + '<br>This game needs a browser with WebGL2 enabled.</p>');
    throw e;
  }
})();
