
/* ---------------------------- SECTION 6: PLAYER ---------------------------- */
class Player {
  constructor() {
    this.cash = 500;
    this.personalCar = null;
    this.owned = [true, true, false, false, false];
    this.ammo = [Infinity, Infinity, 0, 0, 0];
    this.cur = 1;
    this.totalDrift = 0;
    this.resetBody(1200, 6650);
  }
  resetBody(x, y) {
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.angle = 0; this.aim = 0; this.radius = 11;
    this.hp = 100; this.maxHp = 100; this.armor = 50; this.maxArmor = 100;
    this.inVehicle = null; this.valetCooldown = 0;
    this.fireCd = 0; this.dashT = 0; this.dashCd = 0; this.invulnerable = false; this.tuckT = 0; this.swing = 0;
    this.afterimages = []; this.afterAcc = 0; this.dead = false; this.swimming = false;
    this.hackT = 0; this.hackTarget = null; this.hitFlash = 0; this.laserCd = 0; this.grenadeCd = 0;
    this.dashDir = { x: 1, y: 0 }; this.walkAnim = 0;
  }
  addCash(n, g) { this.cash += n; if (n > 0 && g) { g.sound.cash(); if (g.stats) g.stats.data.earned += n; } }
  get weapon() { return WEAPONS[this.cur]; }
  get pos() { return this.inVehicle ? this.inVehicle : this; }

  hurt(n, g) {
    if (this.dead || this.invulnerable || n <= 0 || (g.cheats && g.cheats.on.god)) return;
    const a = Math.min(this.armor, n * 0.7);
    this.armor -= a;
    this.hp -= n - a;
    this.hitFlash = 0.18;
    g.addTrauma(clamp(n / 60, 0.08, 0.4));
    if (n >= 3) g.sound.hurt();
    if (this.hp <= 0) { this.hp = 0; g.playerDied('WASTED'); }
  }

  freeSpot(x, y, g) {
    const r = this.radius + 1;
    const blocked = (px, py) => {
      for (const b of g.world.spatial.queryRect(px - 14, py - 14, 28, 28)) {
        if (b.type === 'water') continue;
        if (circleVsAABB(px, py, r, b)) return true;
      }
      return false;
    };
    if (!blocked(x, y)) return { x, y };
    for (let rad = 10; rad < 140; rad += 10) {
      for (let k = 0; k < 12; k++) {
        const a = k / 12 * 6.28 + rad;
        const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
        if (!blocked(px, py)) return { x: px, y: py };
      }
    }
    return { x, y };
  }

  update(dt, g) {
    if (this.dead) return;
    this.valetCooldown = Math.max(0, this.valetCooldown - dt);
    this.fireCd = Math.max(0, this.fireCd - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.grenadeCd = Math.max(0, this.grenadeCd - dt);
    this.laserCd = Math.max(0, this.laserCd - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.swing = Math.max(0, this.swing - dt);
    const mw = Input.mouseWorld;
    const org = this.inVehicle || this;
    if (Input.aimStick || Input.fireBtn) this.aim = this.touchAim(g, org);
    else if (Input.lastDevice === 'touch' || Input.lastDevice === 'pad') this.aim = this.idleTouchAim(org, g);
    else this.aim = Math.atan2(mw.y - org.y, mw.x - org.x);

    if (this.inVehicle) this.updateDriving(dt, g); else this.updateOnFoot(dt, g);
    this.updateFire(dt, g);
    if (Input.hit('KeyG') && this.grenadeCd <= 0) this.throwGrenade(g);
    // afterimages
    for (let i = this.afterimages.length - 1; i >= 0; i--) { this.afterimages[i].life -= dt; if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1); }
  }

  updateDriving(dt, g) {
    const v = this.inVehicle;
    if (v.destroyed) { this.ejectFromDestroyed(v, g); return; }
    const up = Input.down('ArrowUp'), dn = Input.down('ArrowDown');
    const lf = Input.down('ArrowLeft'), rt = Input.down('ArrowRight');
    // touch joystick: analog steering (slight expo for fine control) and analog throttle / brake
    const ax = Input.axisX, ay = Input.axisY;
    const target = clamp((rt ? 1 : 0) - (lf ? 1 : 0) + Math.sign(ax) * Math.pow(Math.abs(ax), 1.7), -1, 1);
    // speed-sensitive steering: full lock at crawl speed, progressively less at speed (unless sliding / handbraking)
    const sr = Math.min(Math.abs(v.forwardSpeed || 0) / v.spec.maxSpeed, 1);
    const lockK = Math.max(1 - 0.38 * Math.pow(sr, 1.2), Input.down('Space') ? 1 : 0, v.driftBlend || 0);
    const steerTgt = clamp(target * lockK, -1, 1);
    let sRate;
    if (target === 0) sRate = lerp(13, 9, sr);                                                    // self-centering
    else if (v.steer * target < -0.05) sRate = lerp(12, 9, sr);                                   // quick counter-steer
    else sRate = lerp(6.2, 3.8, sr);                                                              // eases in: a tap is a nudge
    v.steer += (steerTgt - v.steer) * (1 - Math.exp(-sRate * (0.6 + 0.4 * Settings.steer) * dt));
    v.throttle = up ? 1 : Math.max(clamp((-ay - 0.08) / 0.62, 0, 1), Input.padThr); v.brake = dn ? 1 : Math.max(clamp((ay - 0.12) / 0.62, 0, 1), Input.padBrk);
    v.handbrake = Input.down('Space');
    v.nitroActive = Input.down('ShiftLeft') || Input.down('ShiftRight');
    v.parkBrake = false;
    if (Input.hit('KeyE')) this.exitVehicle(g);
  }

  postVehicleSync() {
    const v = this.inVehicle;
    if (v) { this.x = v.x; this.y = v.y; this.vx = v.vx; this.vy = v.vy; this.angle = v.angle; }
  }

  updateOnFoot(dt, g) {
    this.swimming = g.world.isInWater(this.x, this.y);
    const rawX = clamp((Input.down('ArrowRight') ? 1 : 0) - (Input.down('ArrowLeft') ? 1 : 0) + Input.axisX, -1, 1);
    const rawY = clamp((Input.down('ArrowDown') ? 1 : 0) - (Input.down('ArrowUp') ? 1 : 0) + Input.axisY, -1, 1);
    // eased input vector: diagonals blend smoothly instead of snapping between directions
    const ek = 1 - Math.exp(-11 * dt);
    this.sx = (this.sx || 0) + (rawX - (this.sx || 0)) * ek; this.sy = (this.sy || 0) + (rawY - (this.sy || 0)) * ek;
    const ix = this.sx, iy = this.sy, mag = Math.min(1, Math.hypot(ix, iy)), il = Math.hypot(ix, iy) || 1;
    const sprint = Input.down('ShiftLeft') || Input.down('ShiftRight');
    const cyw = Math.cos(g.cam.yaw), syw = Math.sin(g.cam.yaw), fi = -iy / il, ri = ix / il;
    const dx = (cyw * fi - syw * ri) * mag, dy = (syw * fi + cyw * ri) * mag;
    this.invulnerable = this.dashT > 0;
    if (this.tuckT > 0) {
      this.tuckT -= dt;
      const k = Math.exp(-4 * dt); this.vx *= k; this.vy *= k;
    } else if (this.dashT > 0) {
      this.dashT -= dt;
      this.vx = this.dashDir.x * 720; this.vy = this.dashDir.y * 720;
      this.afterAcc -= dt;
      if (this.afterAcc <= 0) { this.afterimages.push({ x: this.x, y: this.y, a: this.aim, life: 0.35 }); this.afterAcc = 0.037; }
    } else {
      const sp = this.swimming ? 115 : (sprint ? 330 : 210);
      const k = 1 - Math.exp(-9 * dt);
      this.vx += (dx * sp - this.vx) * k; this.vy += (dy * sp - this.vy) * k;
      if (Input.hit('Space') && this.dashCd <= 0 && !this.swimming) {
        this.dashT = 0.15; this.dashCd = 1.0; this.afterAcc = 0;
        const dl = Math.hypot(dx, dy);
        this.dashDir = dl > 0.1 ? { x: dx / dl, y: dy / dl } : { x: Math.cos(this.aim), y: Math.sin(this.aim) };
        for (let i = 0; i < 3; i++) this.afterimages.push({ x: this.x - this.dashDir.x * i * 10, y: this.y - this.dashDir.y * i * 10, a: this.aim, life: 0.3 + i * 0.03 });
        this.afterimages.push({ x: this.x - this.dashDir.x * 30, y: this.y - this.dashDir.y * 30, a: this.aim, life: 0.4 });
        g.sound.dash();
      }
    }
    this.x += this.vx * dt; this.y += this.vy * dt;
    const spd = Math.hypot(this.vx, this.vy);
    this.walkAnim += spd * dt * 0.06;
    if (this.swimming && spd > 20 && Math.random() < dt * 8) g.particles.ring(this.x, this.y, '#7ad7ff', 6, 0.5);
    // static collisions
    for (const b of g.world.spatial.queryRect(this.x - 16, this.y - 16, 32, 32)) {
      if (b.type === 'water') continue;
      const p = circleVsAABB(this.x, this.y, this.radius, b);
      if (p) { this.x += p.nx * p.depth; this.y += p.ny * p.depth; }
    }
    // vehicles push / hurt the runner
    for (const v of g.vehicles) {
      if (v.airTimer > 0) continue;
      const ddx = v.x - this.x, ddy = v.y - this.y;
      if (ddx * ddx + ddy * ddy > 3600) continue;
      const p = circleVsOBB(this.x, this.y, this.radius, v.getOBB());
      if (p) {
        this.x += p.nx * p.depth; this.y += p.ny * p.depth;
        const rel = Math.hypot(v.vx - this.vx, v.vy - this.vy);
        if (!v.destroyed && rel > 150 && v.driver !== 'player') {
          this.hurt((rel - 120) * 0.12, g);
          this.vx += p.nx * 180; this.vy += p.ny * 180;
        }
      }
    }
    // world edges
    this.x = clamp(this.x, 160, WORLD_SIZE - 160); this.y = clamp(this.y, 160, WORLD_SIZE - 160);

    // interactions
    let nearV = null, nd = 58;
    for (const v of g.vehicles) {
      if (v.destroyed || v.driver === 'player' || v.sunk) continue;
      const d = Math.hypot(v.x - this.x, v.y - this.y) - v.spec.width * 0.25;
      if (d < nd) { nd = d; nearV = v; }
    }
    let nearT = null;
    for (const t of g.world.terminals) {
      if (t.hacked) continue;
      if (Math.hypot(t.x - this.x, t.y - this.y) < 38) { nearT = t; break; }
    }
    g.prompt = null;
    if (nearV) {
      g.prompt = { x: nearV.x, y: nearV.y - 26, text: nearV.driver === 'ai' ? '[E] CARJACK' : '[E] ENTER ' + nearV.spec.name.split(' ')[0] };
      if (Input.hit('KeyE')) { this.enterVehicle(nearV, g); this.hackT = 0; return; }
    }
    if (nearT && !nearV) {
      g.prompt = { x: nearT.x, y: nearT.y - 22, text: '[E] HACK TERMINAL' };
      if (Input.down('KeyE')) {
        this.hackT += dt; this.hackTarget = nearT;
        nearT.progress = this.hackT / 2.5;
        if (Math.random() < 0.3) g.particles.spark(nearT.x, nearT.y, 0, 0, '#00ff88');
        if (this.hackT >= 2.5) { this.hackT = 0; nearT.progress = 0; g.onHack(nearT); }
      } else { this.hackT = 0; nearT.progress = 0; }
    } else this.hackT = 0;
    if (this.swimming) g.prompt = { x: this.x, y: this.y - 24, text: 'SWIM TO A SHORE LADDER' };
  }

  enterVehicle(v, g) {
    if (v.driver === 'ai' && !v.isPersonal && !v.crewOut) {
      const right = { x: -Math.sin(v.angle), y: Math.cos(v.angle) };
      const ex = v.x - right.x * 30, ey = v.y - right.y * 30;
      if (v.isPolice) {
        const cop = new FootCop(ex, ey, v.specId === 'mule');
        g.footCops.push(cop);
        g.police.reportCrime(3, v.x, v.y, true);
      } else {
        const ped = new Pedestrian(ex, ey);
        ped.scare(this.x, this.y, 8);
        g.peds.push(ped);
        g.police.reportCrime(1, v.x, v.y);
        v.panic = 0;
      }
      g.floatText(v.x, v.y - 30, 'CARJACKED', '#ff007f'); if (g.stats) g.stats.data.jacked++;
      g.missions.onCarjack(v);
    }
    v.driver = 'player'; v.ai = null; v.aiMode = null; v.isCivil = false; v.parkBrake = false; v.panic = 0;
    g.sound.door(v.x, v.y);
    if (v.isPolice) { v.isPolice = false; v.sirenOn = false; }
    this.inVehicle = v;
    this.x = v.x; this.y = v.y; this.vx = v.vx; this.vy = v.vy; this.dashT = 0;
    g.sound.click(520);
    if (g.street) g.street.onEnter(v);
    g.missions.onPlayerEnter(v);
  }

  exitVehicle(g) {
    const v = this.inVehicle;
    if (!v) return;
    const sp = v.speed;
    const right = { x: -Math.sin(v.angle), y: Math.cos(v.angle) };
    const bail = sp > 260;
    let chosen = null, chosenSide = 0;
    const sides = Math.random() < 0.5 ? [-1, 1] : [1, -1];
    for (const s of sides) {
      const px = v.x + right.x * s * 28, py = v.y + right.y * s * 28;
      let blocked = false;
      for (const b of g.world.spatial.queryRect(px - 14, py - 14, 28, 28)) {
        if (b.type === 'water') continue;
        if (circleVsAABB(px, py, this.radius, b)) { blocked = true; break; }
      }
      if (!blocked) { chosen = { x: px, y: py }; chosenSide = s; break; }
    }
    if (!chosen) {
      if (bail) { chosen = this.freeSpot(v.x + right.x * 30, v.y + right.y * 30, g); chosenSide = 1; }
      else { g.toast('NO ROOM TO EXIT'); const f = this.freeSpot(v.x + right.x * 28, v.y + right.y * 28, g); if (Math.hypot(f.x - v.x, f.y - v.y) > 80) return; chosen = f; chosenSide = 1; }
    }
    this.x = chosen.x; this.y = chosen.y;
    this.inVehicle = null;
    g.sound.door(v.x, v.y);
    v.driver = null; v.aiMode = 'parked'; v.throttle = 0; v.brake = 0; v.steer = 0; v.handbrake = false; v.nitroActive = false;
    if (bail) {
      this.vx = right.x * chosenSide * 260 + v.vx * 0.55; this.vy = right.y * chosenSide * 260 + v.vy * 0.55;
      this.tuckT = 0.35; v.parkBrake = false; v.coastT = 5;
      g.floatText(this.x, this.y - 24, 'BAIL OUT!', '#ffbe00');
    } else {
      this.vx = 0; this.vy = 0; v.parkBrake = true;
    }
    g.sound.click(380);
    if (g.street) g.street.onExit(v, sp, bail);
    g.missions.onPlayerExit(v);
  }

  ejectFromDestroyed(v, g) {
    const right = { x: -Math.sin(v.angle), y: Math.cos(v.angle) };
    const f = this.freeSpot(v.x + right.x * 36, v.y + right.y * 36, g);
    this.x = f.x; this.y = f.y; this.vx = right.x * 140; this.vy = right.y * 140; this.tuckT = 0.5;
    this.inVehicle = null;
    g.missions.onPlayerExit(v);
  }

  /* ----- weapons ----- */
  selectWeapon(slot, g) {
    if (!this.owned[slot]) { g.toast('WEAPON NOT OWNED — VISIT A BLACK MARKET'); return; }
    this.cur = slot; g.sound.click(700);
  }
  // ----- touch aiming: FIRE pad drag = manual direction (relative to the camera), plain tap = auto-aim at the nearest threat
  touchAim(g, org) {
    if (Input.aimStick) {
      const cy = g.cam.yaw, f = -Input.aimY, r = Input.aimX;
      return Math.atan2(Math.sin(cy) * f + Math.cos(cy) * r, Math.cos(cy) * f - Math.sin(cy) * r);
    }
    const v = this.inVehicle;
    const face = v ? (v.spec.turret && v.turretWorld !== undefined ? v.turretWorld : v.angle) : (Math.hypot(this.vx, this.vy) > 40 ? Math.atan2(this.vy, this.vx) : this.aim);
    let best = null, bs = Infinity;
    const consider = (x, y) => {
      const dx = x - org.x, dy = y - org.y, d = Math.hypot(dx, dy);
      if (d < 20 || d > 900) return;
      const da = Math.abs(angleDiff(face, Math.atan2(dy, dx)));
      const sc = d * (1 + da * 0.6);   // nearest threat wins, with a mild preference for whatever is ahead
      if (sc < bs) { bs = sc; best = Math.atan2(dy, dx); }
    };
    for (const c of g.footCops) if (!c.dead) consider(c.x, c.y);
    for (const o of g.vehicles) if (!o.destroyed && o !== v && (o.isPolice || o.army || o.tag === 'derby' || o.tag === 'hunter' || o.tag === 'bounty' || o.tag === 'hit')) consider(o.x, o.y);
    if (g.police.heli && !g.police.heli.destroyed) consider(g.police.heli.x, g.police.heli.y);
    return best === null ? face : best;
  }
  idleTouchAim(org, g) {
    const v = this.inVehicle;
    if (v) return v.spec.turret && v.turretWorld !== undefined ? v.turretWorld : v.angle;
    // standing still: face where the camera looks, so swiping the view turns the runner too
    return Math.hypot(this.vx, this.vy) > 40 ? Math.atan2(this.vy, this.vx) : (g ? g.cam.yaw : this.aim);
  }
  // driving an APC / tank: the turret tracks the mouse, LMB fires the main gun (shell) or MG
  updateTurret(v, dt, g) {
    v.fireCd -= dt;
    if (v.turretWorld === undefined) v.turretWorld = v.angle;
    v.turretWorld += clamp(angleDiff(v.turretWorld, this.aim), -3.4 * dt, 3.4 * dt);
    if (!Input.mouseDown || v.fireCd > 0 || g.state !== 'playing' || v.disabled > 0 || this.tuckT > 0) return;
    if (Math.abs(angleDiff(v.turretWorld, this.aim)) > 0.18) return;
    const tank = v.specId === 'tank', mz = tank ? 64 : 30, mx = v.x + Math.cos(v.turretWorld) * mz, my = v.y + Math.sin(v.turretWorld) * mz;
    if (tank) {
      v.fireCd = 1.25;
      g.fireBullet({ owner: 'player', x: mx, y: my, angle: v.turretWorld, damage: 70, speed: 840, range: 950, color: '#ffbe00', kind: 'grenade', blast: 120 });
      g.muzzleFlash(mx, my, '#ffbe00'); g.addTrauma(0.14); g.sound.cannon();
    } else {
      v.fireCd = 0.09;
      g.fireBullet({ owner: 'player', x: mx, y: my, angle: v.turretWorld + (Math.random() - 0.5) * 0.06, damage: 10, speed: 1150, range: 780, color: '#ffb040' });
      g.muzzleFlash(mx, my, '#ffb040'); g.sound.gunfire('smg', 0);
    }
    g.police.onGunshot(v.x, v.y, 'player');
  }
  updateFire(dt, g) {
    const tv = this.inVehicle;
    if (tv && tv.spec.turret && !tv.destroyed) { this.updateTurret(tv, dt, g); return; }
    if (!Input.mouseDown || this.fireCd > 0 || this.tuckT > 0) return;
    if (g.state !== 'playing') return;
    const w = WEAPONS[this.cur];
    const org = this.inVehicle || this;
    const off = this.inVehicle ? 24 : 14;
    const mx = org.x + Math.cos(this.aim) * off, my = org.y + Math.sin(this.aim) * off;
    if (w.type === 'melee') {
      if (this.inVehicle) return;
      this.fireCd = w.cooldown; this.swing = 0.2;
      g.meleeAttack(this, w);
      g.sound.swing();
      return;
    }
    if (!w.infinite) {
      if (this.ammo[this.cur] <= 0) { g.toast('OUT OF AMMO'); this.fireCd = 0.5; return; }
      this.ammo[this.cur]--;
    }
    this.fireCd = w.cooldown;
    const ang = this.aim + (Math.random() - 0.5) * 2 * w.spread;
    if (w.type === 'bullet') {
      g.fireBullet({ owner: 'player', x: mx, y: my, angle: ang, damage: w.damage, speed: w.speed, range: w.range, color: w.color });
      g.sound.gunfire(w.id === 'smg' ? 'smg' : 'pistol');
    } else if (w.type === 'emp') {
      g.fireBullet({ owner: 'player', x: mx, y: my, angle: ang, damage: w.damage, speed: w.speed, range: w.range, color: w.color, kind: 'emp', blast: w.blastRadius, disable: w.disableTime });
      g.sound.emp();
    }
    g.muzzleFlash(mx, my, w.color);
    g.police.onGunshot(org.x, org.y, 'player');
    g.scarePeds(org.x, org.y, 520);
  }
  throwGrenade(g) {
    if (this.ammo[4] <= 0) { g.toast('NO PLASMA FRAGS'); this.grenadeCd = 0.5; return; }
    this.ammo[4]--; this.grenadeCd = 1.1;
    const org = this.inVehicle || this, w = WEAPONS[4];
    g.fireBullet({ owner: 'player', x: org.x + Math.cos(this.aim) * 16, y: org.y + Math.sin(this.aim) * 16, angle: this.aim, damage: w.damage, speed: w.speed, range: w.range, color: w.color, kind: 'grenade', blast: w.blastRadius });
    g.sound.throwSfx();
    g.police.onGunshot(org.x, org.y, 'player');
  }

  /* ----- valet ----- */
  summonValet(g) {
    if (this.inVehicle || this.dead) return;
    let car = this.personalCar;
    if (!car || car.destroyed) {
      const free = g.missions.freeValetReplacement();
      const rid = g.street ? g.street.ride0() : 'valkyrie', rname = VEHICLES[rid].name.split(' ')[0];
      if (!free && this.cash < 300) { g.toast('NO CAR — $300 FOR A REPLACEMENT ' + rname); return; }
      if (!free) this.addCash(-300);
      const sp = g.world.randomLaneSpawn(this.x, this.y, 600, 2400) || { x: this.x + 400, y: this.y, angle: 0 };
      car = new Vehicle(rid, sp.x, sp.y, sp.angle);
      car.isPersonal = true; car.nitro = 100;
      g.vehicles.push(car); this.personalCar = car;
      g.toast(free ? 'REPLACEMENT ' + rname + ' DISPATCHED' : 'REPLACEMENT ' + rname + ' DISPATCHED  -$300');
    }
    if (car.driver === 'player') return;
    if (car.airTimer > 0) return;
    if (this.valetCooldown > 0 && car.aiMode !== 'valet') { g.toast('VALET RECHARGING ' + Math.ceil(this.valetCooldown) + 's'); return; }
    const curb = g.world.getNearestCurbPoint(this.x, this.y);
    const n0 = g.world.getNearestRoadNode(car.x, car.y), n1 = g.world.getNearestRoadNode(curb.x, curb.y);
    const path = findRoadPath(g.world.roadNodes, n0.id, n1.id);
    path.push({ x: curb.x, y: curb.y });
    car.driver = 'ai'; car.aiMode = 'valet'; car.parkBrake = false;
    car.ai = { path, pi: 0, stuck: 0, rev: 0, warps: 0, curb };
    car.lightFlash = 0;
    g.floatText(this.x, this.y - 36, 'VALET INBOUND', '#00f5ff');
    g.toast('VALET INBOUND');
    g.sound.click(990);
  }
}
