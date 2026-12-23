
function circleVsOBB(cx, cy, r, o) {
  const c = Math.cos(o.angle), s = Math.sin(o.angle);
  const dx = cx - o.x, dy = cy - o.y;
  const lx = dx * c + dy * s, ly = -dx * s + dy * c;
  const hw = o.width / 2, hl = o.length / 2;
  const px = clamp(lx, -hw, hw), py = clamp(ly, -hl, hl);
  const ex = lx - px, ey = ly - py, d2 = ex * ex + ey * ey;
  if (d2 >= r * r) return null;
  let nlx, nly, depth;
  if (d2 > 1e-6) { const d = Math.sqrt(d2); nlx = ex / d; nly = ey / d; depth = r - d; }
  else {
    const ox = hw - Math.abs(lx), oy = hl - Math.abs(ly);
    if (ox < oy) { nlx = Math.sign(lx) || 1; nly = 0; depth = ox + r; }
    else { nlx = 0; nly = Math.sign(ly) || 1; depth = oy + r; }
  }
  return { nx: nlx * c - nly * s, ny: nlx * s + nly * c, depth };
}

/* ---------------------------- SECTION 5: VEHICLE ---------------------------- */
let VEHICLE_ID = 1;
const LAT_GRIP = 2.2;   // lateral tyre bite multiplier (handling fix: cars were too slippery)
const PLAYER_PUNCH = 1.15, PLAYER_BITE = 1.5;   // acceleration and braking of the car you are driving
class Vehicle {
  constructor(specId, x, y, angle) {
    this.id = VEHICLE_ID++;
    this.specId = specId;
    this.spec = VEHICLES[specId];
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.angle = angle || 0;
    this.steer = 0; this.throttle = 0; this.brake = 0; this.handbrake = false; this.nitroActive = false;
    this.nitro = 50;
    this.maxHp = this.spec.maxHp; this.hp = this.maxHp;
    this.destroyed = false; this.sunk = false; this.wreckAge = 0;
    this.driver = null;           // 'player' | 'ai' | null
    this.ai = null; this.aiMode = null; this.tag = null;
    this.isDrifting = false; this.driftScore = 0; this.driftIdle = 0;
    this.airTimer = 0; this.airScale = 1; this.rampCooldown = 0; this.stuntPending = false;
    this.tiresPopped = 0; this.disabled = 0; this.fireAcc = 0; this.smokeAcc = 0;
    this.accent = this.spec.accentColor; this.bodyColor = this.spec.bodyColor;
    this.isPolice = false; this.isCivil = false; this.isPersonal = false; this.sirenOn = false;
    this.lightFlash = 0; this.hitFlash = 0; this.invuln = 0;
    this.forwardSpeed = 0; this.lateralSpeed = 0; this.gear = 1;
    this.yawRate = 0; this.driftBlend = 0; this.thrSm = 0; this.brkSm = 0; this.lonAcc = 0; this.latAcc = 0;
    this.skidPrev = [null, null]; this.age = 0; this.lastAttacker = null; this.panic = 0; this.army = !!this.spec.army; this.turretWorld = angle || 0; this.fireCd = 1;
  }
  get speed() { return Math.hypot(this.vx, this.vy); }
  get radius() { return Math.max(this.spec.width, this.spec.length) * 0.6; }
  getOBB(extraLen) { return { x: this.x, y: this.y, width: this.spec.width, length: this.spec.length + (extraLen || 0), angle: this.angle }; }

  update(dt, g) {
    this.age += dt;
    if (this.destroyed) {
      const k = Math.exp(-(this.sunk ? 4 : 2.2) * dt);
      this.vx *= k; this.vy *= k;
      this.x += this.vx * dt; this.y += this.vy * dt;
      this.wreckAge += dt;
      if (!this.sunk) {
        this.collideStatic(g);
        if (this.wreckAge < 14 && Math.random() < dt * 14) g.particles.fire(this.x + (Math.random() - 0.5) * 20, this.y + (Math.random() - 0.5) * 10, false);
        if (this.wreckAge < 40 && Math.random() < dt * 8) g.particles.smoke(this.x, this.y, true);
      }
      return;
    }
    if (this.lightFlash > 0) this.lightFlash -= dt;
    if (this.hitFlash > 0) this.hitFlash -= dt;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.rampCooldown > 0) this.rampCooldown -= dt;
    if (this.panic > 0) this.panic -= dt;
    if (this.tiresPopped > 0) this.tiresPopped -= dt;
    if (this.disabled > 0) {
      this.disabled -= dt;
      this.throttle = 0; this.nitroActive = false; this.steer *= 0.9;
      if (Math.random() < dt * 20) g.particles.spark(this.x + (Math.random() - 0.5) * 24, this.y + (Math.random() - 0.5) * 12, 0, 0, '#b026ff');
    }
    const spec = this.spec;
    const fwd = { x: Math.cos(this.angle), y: Math.sin(this.angle) };
    const right = { x: -Math.sin(this.angle), y: Math.cos(this.angle) };
    let forwardSpeed = this.vx * fwd.x + this.vy * fwd.y;
    let lateralSpeed = this.vx * right.x + this.vy * right.y;
    const fsIn = forwardSpeed;
    const rain = g.weather.rain || 0;

    // pedal smoothing: no instant lurches when a key is tapped
    this.thrSm += (this.throttle - this.thrSm) * (1 - Math.exp(-14 * dt));
    this.brkSm += (this.brake - this.brkSm) * (1 - Math.exp(-20 * dt));

    // longitudinal thrust (torque curve), nitrous, brakes (ABS-like) and drag
    const nitroOn = this.nitroActive && this.nitro > 0 && this.throttle > 0 && this.airTimer <= 0;
    const tireK = this.tiresPopped > 0 ? 0.6 : 1;
    const thrustK = this.airTimer > 0 ? 0.15 : 1;
    const capNow = nitroOn ? spec.nitroMaxSpeed : spec.maxSpeed;
    // your own car has a bit more punch than the traffic and stops much harder
    const punch = this.driver === 'player' ? PLAYER_PUNCH : 1, bite = this.driver === 'player' ? PLAYER_BITE : 1;
    // Real-world pacing (v14): a car pulls hard from rest, less as it gathers speed, and keeps rolling when you lift off.
    const coast = 18 + 0.00012 * forwardSpeed * forwardSpeed;                       // rolling + air resistance
    if (this.thrSm > 0.01) {
      if (forwardSpeed < -5) forwardSpeed = Math.min(0, forwardSpeed + spec.brakeForce * 0.88 * this.thrSm * thrustK * dt);   // throttle while backing up = brake
      else {
        const rr = clamp(forwardSpeed / capNow, 0, 1);
        const pull = (1 - 0.65 * rr * rr) * (0.7 + 0.3 * clamp(Math.abs(forwardSpeed) / 130, 0, 1));   // traction-limited launch
        const over = clamp(1 - (forwardSpeed - capNow) / (capNow * 0.03), 0, 1);   // power fades out at the limiter
        forwardSpeed += (this.thrSm * spec.engineForce * punch * pull * over * (nitroOn ? 1.8 : 1) * tireK * thrustK - (1 - this.thrSm) * (forwardSpeed > 5 ? coast : 0)) * dt;
      }
    }
    const revMax = Math.min(spec.maxSpeed * 0.25, 170);
    if (this.brkSm > 0.01) {
      if (forwardSpeed > 25) {
        const absK = 1 - 0.22 * this.driftBlend;   // sliding wheels bite less
        forwardSpeed = Math.max(0, forwardSpeed - spec.brakeForce * 0.88 * bite * this.brkSm * absK * thrustK * dt);
      } else if (this.driver === 'player' || this.wantReverse) { if (forwardSpeed > -revMax) forwardSpeed -= spec.reverseForce * this.brkSm * thrustK * dt; }
      else forwardSpeed -= Math.sign(forwardSpeed) * Math.min(Math.abs(forwardSpeed), spec.brakeForce * 0.5 * this.brkSm * dt);   // nobody asked for reverse: just stop
    }
    // nobody at the wheel: the gearbox drags it to a halt, the parking brake holds it there
    if (!this.driver && this.airTimer <= 0) forwardSpeed -= Math.sign(forwardSpeed) * Math.min(Math.abs(forwardSpeed), (this.parkBrake ? spec.brakeForce * 0.7 : 125) * dt);
    if (this.handbrake) {
      forwardSpeed *= Math.exp(-0.2 * dt);
      if (this.thrSm < 0.5) forwardSpeed -= Math.sign(forwardSpeed) * Math.min(Math.abs(forwardSpeed), 90 * dt);
    }
    if (nitroOn) {
      this.nitro = Math.max(0, this.nitro - 18 * (spec.nitroBurn || 1) * dt);
      const rx = this.x - fwd.x * spec.width * 0.5, ry = this.y - fwd.y * spec.width * 0.5;
      g.particles.flame(rx, ry, -fwd.x * 220 + this.vx * 0.3, -fwd.y * 220 + this.vy * 0.3);
      if (Math.random() < 0.6) g.particles.flame(rx + right.x * 4, ry + right.y * 4, -fwd.x * 180, -fwd.y * 180);
    } else if (this.throttle < 0.1 && !this.isDrifting) {
      this.nitro = Math.min(100, this.nitro + 2 * dt);
    }
    // lifting off: roll and slow down gently
    if (this.thrSm < 0.04 && this.brkSm < 0.04 && this.airTimer <= 0) {
      const cb = coast * dt;
      forwardSpeed = forwardSpeed > 0 ? Math.max(0, forwardSpeed - cb) : Math.min(0, forwardSpeed + cb);
    }
    if (forwardSpeed > capNow) forwardSpeed -= Math.max(coast * 2, (forwardSpeed - capNow) * 0.8) * dt;   // nitro runs out: speed bleeds away
    if (forwardSpeed < -revMax) forwardSpeed = lerp(forwardSpeed, -revMax, Math.min(1, 6 * dt));

    // weight transfer: +1 = hard acceleration (rear loaded), -1 = hard braking (front loaded)
    this.lonAcc += ((forwardSpeed - fsIn) / dt - this.lonAcc) * (1 - Math.exp(-9 * dt));
    const lt = clamp(this.lonAcc / 300, -1, 1);

    // slip-based grip: a smooth blend between full grip and slide, no sudden snaps
    const fsAbs = Math.abs(forwardSpeed);
    const slipAngle = Math.atan2(Math.abs(lateralSpeed), fsAbs + 1);
    let dT = 0;
    if (this.handbrake) dT = Math.abs(this.steer) > 0.1 ? clamp((fsAbs - 90) / 110, 0, 1) : clamp((fsAbs - 140) / 160, 0, 1) * 0.4;
    const slipT = clamp((slipAngle - 0.31) / 0.24, 0, 1);
    dT = Math.max(dT, slipT * slipT * (3 - 2 * slipT) * clamp((fsAbs - 110) / 110, 0, 1));
    if (this.airTimer > 0) dT = 0;
    this.driftBlend += (dT - this.driftBlend) * (1 - Math.exp(-(dT > this.driftBlend ? 9 : 3.2) * dt));
    this.isDrifting = this.driftBlend > 0.45 && fsAbs > 130 && this.airTimer <= 0;
    let grip;
    if (this.tiresPopped > 0) {
      grip = 0.75;
      if (fsAbs > 40 && Math.random() < 0.7) {
        const sx = this.x - fwd.x * spec.width * 0.35, sy = this.y - fwd.y * spec.width * 0.35;
        g.particles.spark(sx, sy, -fwd.x * 80, -fwd.y * 80, '#ffd060');
      }
    } else {
      // v11.1: tyres kill sideways velocity ~2.2x harder, so cars point where they go instead of crabbing through every
      // corner (was 11-14 deg of body slip in a normal turn, ~20 deg when braking into one). Yaw limits are unchanged.
      const gripBase = spec.gripNormal * (1 - 0.12 * rain) * (1 + 0.10 * lt) * LAT_GRIP * (this.driver === 'player' ? Settings.grip : 1);
      grip = lerp(gripBase, spec.gripDrift, this.driftBlend);
    }
    if (this.airTimer > 0) grip = 0.3;
    const vBefore = Math.hypot(forwardSpeed, lateralSpeed);
    lateralSpeed *= Math.exp(-grip * dt);
    // tyres turn sideways motion back into forward motion (momentum carries through a corner or a slide)
    if (this.airTimer <= 0 && !this.destroyed && Math.abs(forwardSpeed) > 20) {
      const keep = lerp(0.6, 0.955, this.driftBlend) * (this.thrSm > 0.1 ? 1 : 0.6), vNow = Math.hypot(forwardSpeed, lateralSpeed);
      const target = vNow + (vBefore - vNow) * keep;
      forwardSpeed = Math.sign(forwardSpeed) * Math.sqrt(Math.max(0, target * target - lateralSpeed * lateralSpeed));
    }
    if (this.driftBlend > 0.05) forwardSpeed *= Math.exp(-0.12 * Math.min(slipAngle, 1) * this.driftBlend * dt);   // sliding scrubs speed

    // yaw dynamics: grip-limited turn rate with inertia (heavy cars lag, light ones snap)
    const lowK = Math.sin(Math.min(1, fsAbs / 120) * Math.PI / 2);
    const spdFrac = Math.min(fsAbs / spec.maxSpeed, 1);
    const highK = 1 - 0.30 * Math.pow(spdFrac, 1.4);
    const revSign = forwardSpeed < -15 ? -1 : 1;
    const turnRate = lerp(spec.turnRate, spec.driftTurnRate, this.driftBlend);
    let steerEff = this.steer;
    if (forwardSpeed > 30 && this.driftBlend > 0.12 && !this.handbrake && this.airTimer <= 0) {
      // slide-recovery assist: point the nose toward where the car is actually travelling when hands are off
      const free = 1 - clamp(Math.abs(this.steer) * 1.8, 0, 1);
      steerEff += clamp(lateralSpeed / (fsAbs + 70), -0.55, 0.55) * 0.9 * free;
    }
    // your car answers the wheel more gently than the AI's do, most of all at speed (the steering slider scales it);
    // handbrake turns and slides keep the full rate
    let feel = 1;
    if (this.driver === 'player') feel = lerp(clamp(lerp(0.74, 0.55, clamp((fsAbs - 120) / 280, 0, 1)) * Settings.steer, 0.3, 1), 1, this.handbrake ? 1 : this.driftBlend);
    let yawT = steerEff * turnRate * lowK * highK * (1 - 0.12 * lt) * revSign * feel;
    const gripLim = spec.gripNormal * 130 * (1 - 0.12 * rain) * (this.tiresPopped > 0 ? 0.7 : 1) * lerp(1, 1.8, this.driftBlend);
    // above crawl speed the car can't out-yaw its tyres (keeps normal steering from tipping into a slide)
    const slipCap = lerp(spec.gripNormal * 0.30 * (1 - 0.12 * rain) * (this.tiresPopped > 0 ? 0.7 : 1) * lerp(1, 2.0, this.driftBlend), 8, 1 - clamp((fsAbs - 70) / 90, 0, 1));
    const yawCap = Math.min(gripLim / (fsAbs + 45), slipCap) * feel;
    yawT = clamp(yawT, -yawCap, yawCap);
    const yk = clamp(17 - spec.mass / 600, 6, 15);
    this.yawRate += (yawT - this.yawRate) * (1 - Math.exp(-yk * dt));
    this.angle += this.yawRate * dt;
    this.latAcc += (this.yawRate * forwardSpeed - this.latAcc) * (1 - Math.exp(-10 * dt));
    this.vx = fwd.x * forwardSpeed + right.x * lateralSpeed;
    this.vy = fwd.y * forwardSpeed + right.y * lateralSpeed;
    this.forwardSpeed = forwardSpeed; this.lateralSpeed = lateralSpeed;

    // drift-to-nitrous synergy
    if (this.isDrifting) {
      this.nitro = Math.min(100, this.nitro + 24 * dt);
      this.driftScore += Math.abs(lateralSpeed) * dt * 0.45;
      this.driftIdle = 0;
      this.paintSkids(g, fwd, right);
      if (Math.random() < 0.55) {
        const sx = this.x - fwd.x * spec.width * 0.35 + right.x * (Math.random() < 0.5 ? 1 : -1) * spec.length * 0.4;
        const sy = this.y - fwd.y * spec.width * 0.35 + right.y * (Math.random() < 0.5 ? 1 : -1) * spec.length * 0.4;
        g.particles.smoke(sx, sy, false);
      }
    } else {
      this.skidPrev[0] = this.skidPrev[1] = null;
      if (this.driftScore > 0) {
        this.driftIdle += dt;
        if (this.driftIdle > 0.6) { g.onDriftEnded(this); this.driftScore = 0; }
      }
    }

    // integrate
    this.x += this.vx * dt; this.y += this.vy * dt;

    // ramp / air / water
    if (this.airTimer > 0) {
      this.airTimer -= dt * (this.driver === 'player' && g.cheats && g.cheats.on.moon ? 0.4 : 1);      // FEATHERFALL: long floaty jumps
      const prog = clamp(1 - this.airTimer / 1.15, 0, 1);
      this.airScale = 1 + 0.35 * Math.sin(Math.PI * prog);
      if (this.airTimer <= 0) this.land(g);
    } else {
      this.airScale = 1;
      this.collideStatic(g);
      if (this.rampCooldown <= 0 && this.speed > 430) {
        for (const r of g.world.ramps) {
          if (this.x > r.x && this.x < r.x + r.w && this.y > r.y && this.y < r.y + r.h) {
            this.airTimer = 1.15; this.rampCooldown = 3; this.stuntPending = this.driver === 'player';
            if (g.street) g.street.onLaunch(this, r);
            if (this.driver === 'player') { g.slowMo(0.6); g.floatText(this.x, this.y - 40, 'AIRBORNE!', '#ffbe00'); }
            break;
          }
        }
      }
      if (g.world.isInWater(this.x, this.y)) this.sink(g);
    }

    // progressive damage states
    const ratio = this.hp / this.maxHp;
    if (ratio <= 0.35 && this.hp > 0 && Math.random() < dt * 9) {
      g.particles.smoke(this.x + fwd.x * spec.width * 0.3, this.y + fwd.y * spec.width * 0.3, true);
    }
    if (ratio <= 0.15 && this.hp > 0) {
      if (Math.random() < dt * 22) g.particles.fire(this.x + fwd.x * spec.width * 0.3 + (Math.random() - 0.5) * 8, this.y + fwd.y * spec.width * 0.3 + (Math.random() - 0.5) * 8, false);
      this.hp -= 5 * dt;
      if (this.hp <= 0) this.explode(g, this.lastAttacker);
    }
  }

  paintSkids(g, fwd, right) {
    const w = this.spec.width, l = this.spec.length;
    const pts = [
      { x: this.x - fwd.x * w * 0.36 + right.x * l * 0.4, y: this.y - fwd.y * w * 0.36 + right.y * l * 0.4 },
      { x: this.x - fwd.x * w * 0.36 - right.x * l * 0.4, y: this.y - fwd.y * w * 0.36 - right.y * l * 0.4 }
    ];
    for (let i = 0; i < 2; i++) {
      const prev = this.skidPrev[i];
      if (prev && g.renderer) g.renderer.paintSkid(prev.x, prev.y, pts[i].x, pts[i].y);
      this.skidPrev[i] = pts[i];
    }
    if (this.spec.bike) this.skidPrev[1] = null;
  }

  collideStatic(g) {
    if (g.world.props) g.world.props.hit(this, g);
    const spec = this.spec;
    const R = this.radius + 14;
    const cands = g.world.spatial.queryRect(this.x - R, this.y - R, R * 2, R * 2);
    for (const b of cands) {
      if (b.type === 'water' || b.trunk) continue;          // tree trunks are handled as breakables
      const margin = b.type === 'bollard' && !spec.bike ? BOLLARD_MARGIN : 0;
      const r = resolveOBBvsAABB(this.getOBB(margin), b);
      if (!r.hit) continue;
      this.x += r.normal.x * r.depth; this.y += r.normal.y * r.depth;
      const vn = this.vx * r.normal.x + this.vy * r.normal.y;
      if (vn < 0) {
        const tx = this.vx - vn * r.normal.x, ty = this.vy - vn * r.normal.y, along = Math.hypot(tx, ty);
        // friction grows with how hard the car is pressed into the wall, so a graze scrapes by and a hit bites
        const keep = along > 0.01 ? Math.max(0, along - 0.45 * Math.max(0, -vn - 45) - 0.04 * -vn - 0.3) / along : 0;
        this.vx = tx * keep + (-vn * 0.22) * r.normal.x;
        this.vy = ty * keep + (-vn * 0.22) * r.normal.y;
        if (along > 30) {   // the wall turns the nose to run alongside it
          const d = angleDiff(this.angle, Math.atan2(ty, tx) + (this.forwardSpeed < 0 ? Math.PI : 0));
          if (Math.abs(d) < 0.9) this.angle += d * 0.18;
        }
        const impact = -vn;
        if (along > 40 && impact < 140) { this.scrape = Math.min(1, along / 450); this.scrapeAt = g.time; }   // for the scraping sound
        if (this.driver === 'player' && g.street && b.type !== 'water') g.street.onCrash(impact);
        if (impact > 28 && impact <= 70 && !this.destroyed) g.sound.impact(impact / 650, this.x, this.y, 'wall');   // a gentle knock is heard too
        if (impact > 70 && !this.destroyed) {
          this.hurt(Math.max(0, impact - 90) * 0.055, g, null);
          g.sound.impact(clamp(impact / 650, 0.05, 1), this.x, this.y, 'wall');
          const near = Math.hypot(this.x - g.cam.x, this.y - g.cam.y) < 900;
          if (near) g.addTrauma(clamp(impact / 1100, 0, 0.55) * (this.driver === 'player' ? 1 : 0.4));
          for (let i = 0; i < Math.min(6, impact / 60); i++) g.particles.spark(this.x - r.normal.x * 12, this.y - r.normal.y * 12, r.normal.x * 80, r.normal.y * 80);
          if (impact > 260 && this.driver === 'player') g.hitStop(0.03);
        }
      }
      if (this.speed > 160 && Math.random() < 0.4 && !this.destroyed) {
        g.particles.spark(this.x - r.normal.x * 11, this.y - r.normal.y * 11, this.vx * 0.2, this.vy * 0.2);
      }
    }
  }

  land(g) {
    this.airScale = 1;
    g.sound.land(0.85, this.x, this.y);
    if (g.street) g.street.onLanded(this);
    if (this.stuntPending && !this.destroyed) {
      this.stuntPending = false;
      g.player.addCash(250, g);
      g.floatText(this.x, this.y - 30, 'STUNT BONUS +$250', '#00ff88');
      g.addTrauma(0.45);
      g.particles.ring(this.x, this.y, '#00f5ff', 14, 0.5);
      for (let i = 0; i < 12; i++) g.particles.spark(this.x, this.y, 0, 0, '#00f5ff');
    }
    // never land embedded in a building
    for (const b of g.world.spatial.queryRect(this.x - 4, this.y - 4, 8, 8)) {
      if (b.type === 'building' && this.x > b.x && this.x < b.x + b.w && this.y > b.y && this.y < b.y + b.h) { g.unstuckVehicle(this); break; }
    }
    if (g.world.isInWater(this.x, this.y)) this.sink(g);
  }

  hurt(raw, g, src) {
    if (this.destroyed || this.invuln > 0 || raw <= 0) return;
    if (this.driver === 'player' && g.cheats && g.cheats.on.god) return;
    this.hp -= raw / this.spec.armor;
    this.hitFlash = 0.12;
    if (src) this.lastAttacker = src;
    if (this.hp <= 0) this.explode(g, src);
  }

  explode(g, src) {
    if (this.destroyed) return;
    this.hp = 0; this.destroyed = true; this.wreckAge = 0; this.sirenOn = false;
    if (this.driver === 'player') g.player.ejectFromDestroyed(this, g);
    this.driver = null; this.ai = null; this.aiMode = 'wreck';
    this.throttle = 0; this.brake = 0; this.steer = 0; this.nitroActive = false;
    this.bodyColor = '#09090b'; this.accent = '#1a120c';
    g.explode(this.x, this.y, 150, 140, { source: this, attacker: src || this.lastAttacker });
    for (let i = 0; i < 45; i++) {
      if (i % 3 === 0) g.particles.debris(this.x, this.y, '#262b36'); else g.particles.fire(this.x + (Math.random() - 0.5) * 30, this.y + (Math.random() - 0.5) * 30, true);
    }
    g.onVehicleDestroyed(this, src || this.lastAttacker);
  }

  sink(g) {
    if (this.destroyed) return;
    this.hp = 0; this.destroyed = true; this.sunk = true; this.wreckAge = 0; this.sirenOn = false;
    if (this.driver === 'player') g.player.ejectFromDestroyed(this, g);
    this.driver = null; this.ai = null; this.aiMode = 'wreck';
    this.throttle = this.brake = 0; this.bodyColor = '#050a12'; this.accent = '#0a2030';
    g.particles.ring(this.x, this.y, '#7ad7ff', 18, 0.8);
    for (let i = 0; i < 20; i++) g.particles.add({ x: this.x, y: this.y, vx: (Math.random() - 0.5) * 220, vy: (Math.random() - 0.5) * 220, life: 0.6, size: 3, color: '#7ad7ff', add: true, kind: 'spark', drag: 3 });
    g.sound.splash(this.x, this.y);
    g.floatText(this.x, this.y - 30, 'VEHICLE SUNK', '#7ad7ff');
    g.onVehicleDestroyed(this, this.lastAttacker);
  }

  static collide(a, b, g) {
    if (a.airTimer > 0 || b.airTimer > 0) return;
    const dx = a.x - b.x, dy = a.y - b.y, rr = a.radius + b.radius;
    if (dx * dx + dy * dy > rr * rr) return;
    const r = resolveOBBvsOBB(a.getOBB(), b.getOBB());
    if (!r.hit) return;
    const ma = a.spec.mass, mb = b.spec.mass, tot = ma + mb, n = r.normal;
    const sa = (a.destroyed && !b.destroyed) ? 0.4 : mb / tot, sb = (b.destroyed && !a.destroyed) ? 0.4 : ma / tot;
    a.x += n.x * r.depth * sa; a.y += n.y * r.depth * sa;
    b.x -= n.x * r.depth * sb; b.y -= n.y * r.depth * sb;
    const rvn = (a.vx - b.vx) * n.x + (a.vy - b.vy) * n.y;
    if (rvn < 0) {
      const e = 0.35, j = -(1 + e) * rvn / (1 / ma + 1 / mb);
      a.vx += j / ma * n.x; a.vy += j / ma * n.y;
      b.vx -= j / mb * n.x; b.vy -= j / mb * n.y;
      const impact = -rvn;
      const base = Math.max(0, impact - 80) * 0.06 * (a.isRacer && b.isRacer ? 0.15 : 1);   // racing rivals trade paint, not hulls
      a.hurt(base * (mb / tot) * 2, g, b.driver === 'player' ? 'player' : b);
      b.hurt(base * (ma / tot) * 2, g, a.driver === 'player' ? 'player' : a);
      const tx = (a.vx - b.vx) - ((a.vx - b.vx) * n.x + (a.vy - b.vy) * n.y) * n.x, ty = (a.vy - b.vy) - ((a.vx - b.vx) * n.x + (a.vy - b.vy) * n.y) * n.y, rub = Math.hypot(tx, ty);
      if (rub > 70 && impact < 140) for (const c of [a, b]) { c.scrape = Math.min(1, rub / 450); c.scrapeAt = g.time; }   // sides grinding together
      if (impact > 90) a.jolt = b.jolt = g.time + 3;          // shoved off line: they can take street furniture with them
      if (impact > 28 && impact <= 120) g.sound.impact(impact / 650, (a.x + b.x) / 2, (a.y + b.y) / 2, 'car');
      if (impact > 120) {
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        for (let i = 0; i < Math.min(8, impact / 50); i++) g.particles.spark(mx, my, n.x * 60, n.y * 60);
        if (a.driver === 'player' || b.driver === 'player') g.addTrauma(clamp(impact / 800, 0, 0.6));
        g.sound.impact(clamp(impact / 650, 0.05, 1), mx, my, 'car');
        if (impact > 350 && (a.driver === 'player' || b.driver === 'player')) g.hitStop(0.03);
      }
      g.onVehicleCollision(a, b, impact);
    }
  }
}

/* ---------------------------- PEDESTRIANS & FOOT COPS ---------------------------- */
class Pedestrian {
  constructor(x, y) {
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.angle = Math.random() * 6.28;
    this.hp = 30; this.dead = false; this.deadTimer = 0; this.fleeTimer = 0; this.radius = 6;
    this.speed = 48 + Math.random() * 34;
    this.color = NEONS[(Math.random() * NEONS.length) | 0];
    this.vertical = Math.random() < 0.5; this.c = AVENUE_COORDS[(Math.random() * NAV) | 0];
    this.lat = (Math.random() < 0.5 ? 1 : -1) * 54; this.dir = Math.random() < 0.5 ? 1 : -1;
    this.fleeFrom = null;
  }
  snapToLine(x, y) {
    let best = Infinity;
    for (const c of AVENUE_COORDS) {
      if (Math.abs(x - c) < best) { best = Math.abs(x - c); this.vertical = true; this.c = c; this.lat = (x >= c ? 1 : -1) * 54; }
      if (Math.abs(y - c) < best) { best = Math.abs(y - c); this.vertical = false; this.c = c; this.lat = (y >= c ? 1 : -1) * 54; }
    }
  }
  scare(fx, fy, dur) { if (this.dead) return; this.fleeTimer = dur || 5; this.fleeFrom = { x: fx, y: fy }; }
  kill(g, silent) {
    if (this.dead) return;
    this.dead = true; this.deadTimer = 10;
    g.particles.blood(this.x, this.y);
  }
  update(dt, g) {
    if (this.dead) { this.deadTimer -= dt; return; }
    if (this.fleeTimer > 0) {
      this.fleeTimer -= dt;
      const f = this.fleeFrom;
      const a = Math.atan2(this.y - f.y, this.x - f.x);
      this.vx = Math.cos(a) * 165; this.vy = Math.sin(a) * 165; this.angle = a;
      this.x += this.vx * dt; this.y += this.vy * dt;
      for (const b of g.world.spatial.queryRect(this.x - 10, this.y - 10, 20, 20)) {
        if (b.type === 'water') continue;
        const p = circleVsAABB(this.x, this.y, this.radius, b);
        if (p) { this.x += p.nx * p.depth; this.y += p.ny * p.depth; }
      }
      if (this.fleeTimer <= 0) this.snapToLine(this.x, this.y);
      return;
    }
    const sp = this.speed;
    if (this.vertical) {
      this.x = lerp(this.x, this.c + this.lat, Math.min(1, dt * 6));
      const oy = this.y; this.y += this.dir * sp * dt; this.vx = 0; this.vy = this.dir * sp;
      this.angle = this.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      for (const c of AVENUE_COORDS) {
        if ((oy - c) * (this.y - c) <= 0 && Math.random() < 0.4) {
          this.vertical = false; this.c = c; this.lat = (Math.random() < 0.5 ? 1 : -1) * 54;
          this.dir = Math.random() < 0.5 ? 1 : -1; break;
        }
      }
      if (this.y < 360) this.dir = 1; else if (this.y > WORLD_SIZE - 360) this.dir = -1;
    } else {
      this.y = lerp(this.y, this.c + this.lat, Math.min(1, dt * 6));
      const ox = this.x; this.x += this.dir * sp * dt; this.vy = 0; this.vx = this.dir * sp;
      this.angle = this.dir > 0 ? 0 : Math.PI;
      for (const c of AVENUE_COORDS) {
        if ((ox - c) * (this.x - c) <= 0 && Math.random() < 0.4) {
          this.vertical = true; this.c = c; this.lat = (Math.random() < 0.5 ? 1 : -1) * 54;
          this.dir = Math.random() < 0.5 ? 1 : -1; break;
        }
      }
      if (this.x < 360) this.dir = 1; else if (this.x > WORLD_SIZE - 360) this.dir = -1;
    }
  }
}

/* Only a few officers may be shooting at any moment, however many turn up: more stars, more guns. The rest
   close in and wait their turn. Indexed by wanted level. */
const FIRE_LIMIT = [0, 0, 1, 2, 3, 4];               // police officers firing at once
const FIRE_GAP = [0, 0, 1.6, 0.8, 0.5, 0.3];         // seconds between one officer opening up and the next
const FIRE_REST = [0, 0, 1.9, 1.3, 1.0, 0.8];        // an officer's own pause between bursts
const REACT = [0, 0, 1.3, 0.9, 0.6, 0.4];            // time to take aim after first seeing you
const ARMY_FIRE_LIMIT = 3, ARMY_FIRE_GAP = 0.35;

class FootCop {
  constructor(x, y, swat) {
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.angle = 0; this.radius = 10;
    this.swat = !!swat; this.faction = 'police'; this.army = false; this.role = 'rifle'; this.hp = swat ? 80 : 60; this.dead = false; this.deadTimer = 0;
    this.cd = 0.4 + Math.random() * 0.5; this.shots = 0; this.arrestT = 0; this.stun = 0; this.hostile = true; this.gcd = 3 + Math.random() * 3;
    this.seen = false; this.age = 0; this.stuckT = 0; this.lx = x; this.ly = y;
  }
  makeArmy(role) { this.army = true; this.faction = 'army'; this.swat = true; this.role = role; this.hp = role === 'heavy' ? 150 : (role === 'officer' ? 180 : 75); return this; }
  hurt(dmg, g, src) {
    if (this.dead) return;
    this.hp -= dmg;
    g.particles.blood(this.x, this.y);
    if (this.hp <= 0) {
      this.dead = true; this.deadTimer = 8;
      g.sound.thud(this.x, this.y);
      if (src === 'player') { if (this.army) g.player.addCash(40, g); else g.police.onCopKilled(this); }
    }
  }
  /* may this officer start a burst now? */
  volley(g, w) {
    const limit = this.army ? ARMY_FIRE_LIMIT : FIRE_LIMIT[w];
    let busy = 0;
    for (const c of g.footCops) if (c !== this && c.army === this.army && !c.dead && c.shots > 0) busy++;
    if (busy >= limit) return false;
    const key = this.army ? 'armyVolley' : 'copVolley', next = g[key] || 0;
    if (next > g.time && next - g.time < 5) return false;
    g[key] = g.time + (this.army ? ARMY_FIRE_GAP : FIRE_GAP[w]);
    return true;
  }
  update(dt, g) {
    this.age += dt;
    if (this.dead) { this.deadTimer -= dt; return; }
    if (this.stun > 0) { this.stun -= dt; this.shots = 0; return; }
    const p = g.player;
    const tx = p.inVehicle ? p.inVehicle.x : p.x, ty = p.inVehicle ? p.inVehicle.y : p.y;
    const dx = tx - this.x, dy = ty - this.y, d = Math.hypot(dx, dy);
    this.angle = Math.atan2(dy, dx);
    if (this.army && d > 1500) return;
    if (!this.army && g.police.wantedLevel === 0) { this.vx = this.vy = 0; this.shots = 0; this.arrestT = 0; return; }   // nothing to chase any more
    const ray = raycastSegment(this.x, this.y, tx, ty, g.world.spatial);
    const los = !ray.hit;
    const w = this.army ? 5 : g.police.wantedLevel;
    const stopDist = this.army ? (this.role === 'heavy' ? 300 : 230) : ((this.swat || w >= 2) ? 230 : 30);
    if (d > stopDist) {
      const sp = this.army ? 150 : (this.swat ? 165 : 185);
      let ax = dx / d, ay = dy / d;
      if (!los && this.stuckT > 0.5) { const a = Math.atan2(ay, ax) + (this.age % 2 < 1 ? 1.2 : -1.2); ax = Math.cos(a); ay = Math.sin(a); }
      this.vx = lerp(this.vx, ax * sp, Math.min(1, dt * 8)); this.vy = lerp(this.vy, ay * sp, Math.min(1, dt * 8));
    } else { this.vx *= 0.8; this.vy *= 0.8; }
    this.x += this.vx * dt; this.y += this.vy * dt;
    for (const b of g.world.spatial.queryRect(this.x - 14, this.y - 14, 28, 28)) {
      if (b.type === 'water') continue;
      const pu = circleVsAABB(this.x, this.y, this.radius, b);
      if (pu) { this.x += pu.nx * pu.depth; this.y += pu.ny * pu.depth; }
    }
    if (Math.hypot(this.x - this.lx, this.y - this.ly) < 10 * dt * 10 && d > stopDist) this.stuckT += dt; else { this.stuckT = Math.max(0, this.stuckT - dt); }
    if (this.age % 0.5 < dt) { this.lx = this.x; this.ly = this.y; }
    // shoot
    this.cd -= dt;
    const canSee = (this.army || w >= 2) && los && d < (this.army ? 650 : 520) && !p.dead;
    if (!canSee) { this.shots = 0; this.aiming = false; }
    else {
      if (!this.aiming) { this.aiming = true; this.cd = Math.max(this.cd, (this.army ? 0.5 : REACT[w]) + Math.random() * 0.6); }
      if (this.cd <= 0 && (this.shots > 0 || this.volley(g, w))) {
        if (this.shots <= 0) this.shots = this.army ? 4 : (w <= 2 ? 2 : 3);
        const a = this.angle + (Math.random() - 0.5) * (this.army ? 0.1 : 0.14);
        g.fireBullet({ owner: 'cop', x: this.x + Math.cos(a) * 12, y: this.y + Math.sin(a) * 12, angle: a, damage: this.army ? (this.role === 'heavy' ? 9 : 7) : (this.swat ? 6 : 5), speed: 1100, range: 700, color: this.army ? '#ffb040' : '#ff2a4b' });
        g.sound.gunfire(this.army ? 'rifle' : 'smg', undefined, this.x, this.y);
        this.shots--;
        this.cd = this.shots > 0 ? 0.09 : (this.army ? 0.8 : FIRE_REST[w]) + Math.random() * 0.6;
      }
    }
    // heavy gunners lob grenades
    if (this.army && this.role === 'heavy') {
      this.gcd -= dt;
      if (this.gcd <= 0 && los && d > 150 && d < 520) {
        this.gcd = 4.5 + Math.random() * 2;
        g.fireBullet({ owner: 'cop', x: this.x, y: this.y, angle: this.angle, damage: 50, speed: 520, range: d, color: '#ffbe00', kind: 'grenade', blast: 105 });
        g.sound.throwSfx();
      }
    }
    // arrest (police only)
    // on foot, or sitting still in an ordinary car (they pull you out of it)
    const car = p.inVehicle, reach = car ? car.speed < 30 && !car.spec.turret && d < 52 : d < 34 && p.dashT <= 0;
    if (!this.army && !p.dead && reach && w >= 1) {
      this.arrestT += dt;
      if (this.arrestT > (car ? 3 : 1.8)) g.playerBusted();
    } else this.arrestT = Math.max(0, this.arrestT - dt * 2);
  }
}

/* ---------------------------- ANIMALS ---------------------------- */
class Animal {
  constructor(kind, x, y) {
    this.kind = kind; this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.angle = Math.random() * 6.28; this.dead = false; this.deadTimer = 0;
    this.state = 'wander'; this.t = Math.random() * 3; this.fleeT = 0; this.h = 0; this.vh = 0; this.flap = 0; this.age = 0; this.radius = kind === 'pigeon' ? 3 : 5; this.barkCd = 0;
    this.speed = kind === 'dog' ? 52 : (kind === 'cat' ? 42 : 18); this.idle = 0;
    const pal = kind === 'dog' ? [[0.35, 0.22, 0.12], [0.06, 0.06, 0.07], [0.76, 0.62, 0.45], [0.42, 0.42, 0.45]] : (kind === 'cat' ? [[0.82, 0.42, 0.1], [0.05, 0.05, 0.06], [0.45, 0.42, 0.4], [0.9, 0.9, 0.92]] : [[0.42, 0.44, 0.5], [0.55, 0.55, 0.6], [0.3, 0.32, 0.38]]);
    this.color = pal[(Math.random() * pal.length) | 0]; this.color2 = [Math.min(1, this.color[0] * 1.5 + 0.1), Math.min(1, this.color[1] * 1.5 + 0.1), Math.min(1, this.color[2] * 1.5 + 0.1)];
    this.collar = cachedRgb(NEONS[(Math.random() * 5) | 0]);
  }
  scare(fx, fy) {
    if (this.dead) return;
    if (this.kind === 'pigeon') { if (this.state !== 'fly') { this.state = 'fly'; this.vh = 70 + Math.random() * 40; this.fleeT = 5; } }
    else { this.state = 'flee'; this.fleeT = 3 + Math.random() * 2; }
    this.angle = Math.atan2(this.y - fy, this.x - fx) + (Math.random() - 0.5) * 0.8;
  }
  update(dt, g) {
    this.age += dt;
    if (this.dead) { this.deadTimer -= dt; return; }
    const p = g.player.pos, pd = Math.hypot(p.x - this.x, p.y - this.y);
    const pv = g.player.inVehicle ? g.player.inVehicle.speed : Math.hypot(g.player.vx, g.player.vy);
    if (this.state !== 'flee' && this.state !== 'fly' && (pd < (this.kind === 'pigeon' ? 120 : 90) || (g.player.inVehicle && pv > 220 && pd < 260))) this.scare(p.x, p.y);
    if (this.kind === 'dog' && this.state === 'wander') { this.barkCd -= dt; if (pd < 200 && pd > 90 && this.barkCd <= 0) { this.barkCd = 3 + Math.random() * 3; g.sound.bark(this.x, this.y); } }
    if (this.state === 'fly') {
      this.fleeT -= dt; this.flap += dt * 30; this.h += this.vh * dt; this.vh = Math.max(20, this.vh - 8 * dt);
      const sp = 150; this.x += Math.cos(this.angle) * sp * dt; this.y += Math.sin(this.angle) * sp * dt;
      if (this.h > 160 || this.fleeT <= 0) this.dead = true, this.deadTimer = 0, this.gone = true;
      return;
    }
    if (this.state === 'flee') { this.fleeT -= dt; if (this.fleeT <= 0) this.state = 'wander'; }
    this.t -= dt;
    if (this.t <= 0 && this.state === 'wander') { this.t = 1.5 + Math.random() * 3; if (Math.random() < 0.35) this.idle = this.t; else { this.idle = 0; this.angle += (Math.random() - 0.5) * 2.4; } }
    const spd = this.state === 'flee' ? this.speed * 2.6 : (this.idle > 0 ? 0 : this.speed);
    if (this.idle > 0) this.idle -= dt;
    this.vx = lerp(this.vx, Math.cos(this.angle) * spd, Math.min(1, dt * 8)); this.vy = lerp(this.vy, Math.sin(this.angle) * spd, Math.min(1, dt * 8));
    this.x += this.vx * dt; this.y += this.vy * dt; this.flap += Math.hypot(this.vx, this.vy) * dt * 0.5;
    for (const b of g.world.spatial.queryRect(this.x - 10, this.y - 10, 20, 20)) {
      if (b.type === 'water') continue;
      const pu = circleVsAABB(this.x, this.y, this.radius, b);
      if (pu) { this.x += pu.nx * pu.depth; this.y += pu.ny * pu.depth; this.angle = Math.atan2(pu.ny, pu.nx) + (Math.random() - 0.5); }
    }
  }
}
