/* ---------------------------- SECTION 9H: CHEAT CODES ---------------------------- */
// Type a code into the cheat box (` key, or MENU → CHEATS). Using any cheat pauses achievements, daily challenges
// and personal records until the game is reloaded, so records stay honest.
const CHEATS = [
  ['PATCHUP', 'Full health, armour and a repaired car'],
  ['LOCKANDLOAD', 'Every weapon, full ammo'],
  ['PAYDAY', '+$50,000'],
  ['CLEANSLATE', 'Lose your wanted level'],
  ['HEATWAVE', 'Two more wanted stars'],
  ['IRONSKIN', 'Nothing can hurt you or your car', 'god'],
  ['ENDLESS', 'Never run out of ammo', 'ammo'],
  ['AFTERBURN', 'Never run out of nitro', 'nitro'],
  ['FEATHERFALL', 'Huge floaty jumps (press H in a car to hop)', 'moon'],
  ['SLOWMO', 'The world in slow motion', 'slow'],
  ['BIGNOGGIN', 'Everyone gets a big head', 'head'],
  ['ROLLOUT', 'A tank, delivered'],
  ['FASTLANE', 'A supercar, delivered'],
  ['TWOWHEELS', 'A sport bike, delivered'],
  ['ALLABOARD', 'A city bus, delivered'],
  ['BLUESKY', 'Clear sunny day'],
  ['MOONRISE', 'Clear night'],
  ['STORMFRONT', 'Thunderstorm'],
  ['WARPDRIVE', 'Jump to your waypoint or tracked target'],
  ['PANIC', 'The whole street loses its nerve']
];

class Cheats {
  constructor(g) {
    this.g = g; this.on = {}; this.used = false;
    const el = this.el = document.createElement('div'); el.id = 'cheat-panel'; el.className = 'overlay'; el.hidden = true;
    el.innerHTML = '<div class="glass sl-glass"><h1>CHEAT CODES</h1><div class="sub">Type a code and press Enter, or tap one below</div>' +
      '<form id="cheat-form"><input id="cheat-input" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="16" aria-label="Cheat code" placeholder="ENTER CODE"><button type="submit">ACTIVATE</button></form>' +
      '<div id="cheat-msg" aria-live="polite"></div><div id="cheat-list"></div>' +
      '<div class="sl-line dim">Using a cheat pauses achievements, daily challenges and records until you reload.</div>' +
      '<button class="sl-close" type="button" data-close>[ BACK TO THE STREETS — ESC ]</button></div>';
    document.getElementById('game-root').appendChild(el);
    this.input = el.querySelector('#cheat-input'); this.msg = el.querySelector('#cheat-msg'); this.list = el.querySelector('#cheat-list');
    el.querySelector('#cheat-form').addEventListener('submit', (e) => { e.preventDefault(); this.enter(this.input.value); });
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) { this.close(); return; }
      const b = e.target.closest('[data-code]'); if (b) this.enter(b.dataset.code);
    });
    // typing in the box must not drive the car
    for (const ev of ['keydown', 'keyup']) this.input.addEventListener(ev, (e) => { e.stopPropagation(); if (ev === 'keydown' && e.code === 'Escape') this.close(); });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Backquote' && !e.repeat) { e.preventDefault(); if (this.el.hidden) this.open(); else this.close(); }
    });
  }
  open() {
    const g = this.g;
    if (g.state !== 'playing' || g.panel || g.mapOpen) return;
    if (g.controlsOpen) g.toggleControls(false);
    g.panel = 'cheats'; g.setPaused(); if (g.touch) g.touch.releaseAll(); Input.keys.clear();
    this.el.hidden = false; this.msg.textContent = ''; this.input.value = ''; this.render();
    if (!Input.touchOn) setTimeout(() => this.input.focus(), 30);
  }
  close() {
    const g = this.g;
    if (this.el.hidden) return;
    this.el.hidden = true; this.input.blur();
    if (g.panel === 'cheats') g.panel = null;
    g.setPaused(); g.canvas.focus();
  }
  render() {
    this.list.innerHTML = CHEATS.map(([code, what, flag]) => '<button type="button" data-code="' + code + '"' + (flag && this.on[flag] ? ' class="on"' : '') + '><b>' + code + (flag ? (this.on[flag] ? ' · ON' : '') : '') + '</b><span>' + what + '</span></button>').join('');
  }
  enter(text) {
    const code = String(text || '').toUpperCase().replace(/[^A-Z]/g, ''), c = CHEATS.find((x) => x[0] === code), g = this.g;
    if (!c) { this.msg.textContent = code ? '“' + code + '” is not a code' : ''; this.msg.className = 'bad'; g.sound.click(280); return false; }
    if (g.state !== 'playing') return false;
    const flag = c[2];
    let said = c[1];
    if (flag) { this.on[flag] = !this.on[flag]; said = c[1] + (this.on[flag] ? ': ON' : ': OFF'); if (!this.on[flag]) this.off(flag); }
    else said = this.run(code) || said;
    this.used = true; if (g.street) g.street.cheated = true;
    this.msg.textContent = 'CHEAT: ' + said; this.msg.className = 'good'; this.input.value = '';
    g.toast('CHEAT ACTIVATED — ' + code + (flag ? (this.on[flag] ? ' ON' : ' OFF') : ''));
    g.sound.cash();
    this.render();
    return true;
  }
  off(flag) {
    const g = this.g;
    if (flag === 'slow') g.slowTimer = 0.001;
    if (flag === 'head') g.bigHead = false;
  }
  // put a fresh vehicle on the road just ahead of the player
  deliver(id) {
    const g = this.g, p = g.player.pos, a = g.cam.yaw;
    const at = g.world.getNearestCurbPoint(p.x + Math.cos(a) * 120, p.y + Math.sin(a) * 120);
    const n = g.world.getNearestRoadNode(at.x, at.y), m = n.links.length ? g.world.roadNodes[n.links[0]] : null;
    const v = new Vehicle(id, at.x, at.y, m ? Math.atan2(m.y - n.y, m.x - n.x) : a);
    v.parkBrake = true; v.aiMode = 'parked'; v.army = false; v.nitro = 100; v.tag = null;
    g.vehicles.push(v);
    g.particles.ring(v.x, v.y, '#00f5ff', 24, 0.7);
    return VEHICLES[id].name + ' delivered';
  }
  run(code) {
    const g = this.g, p = g.player, v = p.inVehicle;
    switch (code) {
      case 'PATCHUP': p.hp = p.maxHp; p.armor = p.maxArmor; if (v) { v.hp = v.maxHp; v.tiresPopped = 0; v.disabled = 0; } return null;
      case 'LOCKANDLOAD': for (let i = 0; i < WEAPONS.length; i++) { p.owned[i] = true; if (!WEAPONS[i].infinite) p.ammo[i] = WEAPONS[i].maxAmmo; } return null;
      case 'PAYDAY': p.cash += 50000; return null;
      case 'CLEANSLATE': g.police.lockWanted = 0; g.police.setWanted(0, g); g.police.lockWanted = 0; return null;
      case 'HEATWAVE': g.police.addWanted(2, g); return null;
      case 'ROLLOUT': return this.deliver('tank');
      case 'FASTLANE': return this.deliver('supercar');
      case 'TWOWHEELS': return this.deliver('sportbike');
      case 'ALLABOARD': return this.deliver('bus');
      case 'BLUESKY': g.tod.setMode('day'); g.weather.idx = 0; g.weather.timer = 240; return null;
      case 'MOONRISE': g.tod.setMode('night'); g.weather.idx = 0; g.weather.timer = 240; return null;
      case 'STORMFRONT': g.weather.idx = 2; g.weather.timer = 240; g.weather.lightT = 1.5; return null;
      case 'WARPDRIVE': {
        const t = g.navTarget();
        if (!t) return 'No waypoint or tracked target to warp to';
        const c = g.world.getNearestCurbPoint(t.x, t.y - 150);
        if (v) { v.x = c.x; v.y = c.y; v.vx = v.vy = 0; p.x = c.x; p.y = c.y; } else { p.x = c.x; p.y = c.y; p.vx = p.vy = 0; }
        g.cam.x = c.x; g.cam.y = c.y; g.traffic.populate(g);
        return 'Warped';
      }
      case 'PANIC': for (const q of g.peds) if (!q.dead) q.scare(p.pos.x, p.pos.y, 14); for (const o of g.vehicles) if (o.isCivil && !o.destroyed) { o.panic = 14; if (o.ai) o.ai.cruise = 560; } return null;
    }
    return null;
  }
  // every simulation step: keep the toggles applied
  update() {
    const g = this.g, p = g.player, on = this.on;
    if (g.state !== 'playing') return;
    if (on.god) { p.hp = p.maxHp; if (p.inVehicle) p.inVehicle.hp = p.inVehicle.maxHp; }
    if (on.ammo) for (let i = 0; i < WEAPONS.length; i++) if (p.owned[i] && !WEAPONS[i].infinite) p.ammo[i] = WEAPONS[i].maxAmmo;
    if (on.nitro && p.inVehicle) p.inVehicle.nitro = 100;
    if (on.slow) g.slowTimer = 0.5;
    g.bigHead = !!on.head;
    if (on.moon && Input.hit('KeyH')) { const v = p.inVehicle; if (v && v.airTimer <= 0) { v.airTimer = 1.15; v.stuntPending = false; g.sound.dash(); } }
  }
  reset() { this.on = {}; this.used = false; this.g.bigHead = false; }
}
