
/* ---------------------------- AI DRIVERS ---------------------------- */
const AI = {
  // fastest speed from which a car can still slow to `end` within `dist` (drivers leave themselves some margin)
  reach(v, dist, end) { const a = v.spec.brakeForce * 0.88 * 0.7; return Math.sqrt((end || 0) * (end || 0) + 2 * a * Math.max(0, dist)); },
  // wait in place (countdowns, escorts): brake pedal at a standstill means reverse in this game, so damp the car instead
  holdStill(v) { v.throttle = 0; v.brake = 0; v.handbrake = true; v.nitroActive = false; v.steer *= 0.8; v.vx *= 0.85; v.vy *= 0.85; },
  // Low-level: steer + throttle toward a point at a target speed, with stuck recovery
  drive(v, dt, g, tx, ty, ts, opts) {
    opts = opts || {};
    const ai = v.ai || (v.ai = {});
    if (ai.rev > 0) {
      ai.rev -= dt; v.wantReverse = true; v.throttle = 0; v.brake = 1; v.steer = ai.revSteer || 0.6; v.handbrake = false; v.nitroActive = false;
      return;
    }
    if (v.speed < 22 && ts > 110 && v.disabled <= 0 && !opts.noStuck) {
      ai.stuck = (ai.stuck || 0) + dt;
      if (ai.stuck > 1.4) { ai.stuck = 0; ai.rev = v.spec.bike ? 0.35 : 0.95; ai.revSteer = Math.random() < 0.5 ? 1 : -1; ai.stuckCount = (ai.stuckCount || 0) + 1; }
    } else ai.stuck = Math.max(0, (ai.stuck || 0) - dt);
    const desired = Math.atan2(ty - v.y, tx - v.x);
    const diff = angleDiff(v.angle, desired);
    const sp = v.speed;
    // target just behind: back up, but never for long (and two-wheelers turn round forwards)
    if (Math.abs(diff) > 2.1 && sp < 180 && !opts.noReverse && !v.spec.bike && (ai.backT || 0) < 1.2 && Math.hypot(tx - v.x, ty - v.y) < 260) {
      ai.backT = (ai.backT || 0) + dt;
      v.wantReverse = true; v.throttle = 0; v.brake = 1; v.handbrake = false;
      v.steer = clamp(-angleDiff(v.angle + Math.PI, desired) * 2.4, -1, 1);
      return;
    }
    ai.backT = Math.max(0, (ai.backT || 0) - dt * 0.5);
    v.steer += (clamp(diff * (opts.gain || 2.6), -1, 1) - v.steer) * Math.min(1, dt * 10);
    let target = ts;
    if (!opts.noTurnSlow) target *= 1 - 0.55 * Math.min(1, Math.abs(diff) / 1.3);
    // the brake pedal turns into reverse at a crawl, so the last few metres are held on the handbrake
    let hold = false;
    if (sp < target - 12) { v.throttle = 1; v.brake = 0; }
    else if (sp > target + 8) { v.throttle = 0; hold = sp <= 32; v.brake = hold ? 0 : clamp((sp - target) / 55, 0.2, 1); }
    else { v.throttle = target < 30 || sp > target + 2 ? 0 : 0.4; v.brake = 0; hold = target < 30; }
    v.handbrake = hold || (!!opts.drift && Math.abs(diff) > 0.42 && sp > 250);
    v.nitroActive = !!opts.nitro;
  },
  obstacleAhead(v, g, range) {
    const fx = Math.cos(v.angle), fy = Math.sin(v.angle);
    let best = Infinity;
    this.blocker = null;
    const test = (ox, oy, half, o) => {
      const dx = ox - v.x, dy = oy - v.y;
      if (dx > range || dx < -range || dy > range || dy < -range) return;
      const fwdD = dx * fx + dy * fy;
      if (fwdD < 4 || fwdD > range) return;
      const lat = Math.abs(-dx * fy + dy * fx);
      if (lat < v.spec.length * 0.5 + half + 10 && fwdD - v.spec.width * 0.5 < best) { best = fwdD - v.spec.width * 0.5; this.blocker = o || null; }
    };
    for (const o of g.vehicles) { if (o !== v && o.airTimer <= 0) test(o.x, o.y, o.spec.length * 0.5, o); }
    if (!g.player.inVehicle) test(g.player.x, g.player.y, 11, g.player);
    for (const p of g.peds) if (!p.dead) test(p.x, p.y, 6);
    return best;
  },
  cornerLimit(v, wp, nxt, d, ts) {
    if (!nxt) return ts;
    const turn = Math.abs(angleDiff(Math.atan2(wp.y - v.y, wp.x - v.x), Math.atan2(nxt.y - wp.y, nxt.x - wp.x)));
    if (turn < 0.5) return ts;
    return Math.min(ts, this.reach(v, d - 100, turn > 2 ? 170 : 230));
  },
  nextNode(v, g, B, fromId, mode) {
    const nodes = g.world.roadNodes;
    let opts = B.links.filter((id) => id !== fromId);
    if (mode === 'convoy') opts = opts.filter((id) => nodes[id].type === 'hwy');
    if (!opts.length) return fromId;
    if (mode === 'attract' || mode === 'flee') {
      const A = nodes[fromId];
      const dirx = Math.sign(B.x - A.x), diry = Math.sign(B.y - A.y);
      const turns = opts.filter((id) => Math.sign(nodes[id].x - B.x) !== dirx || Math.sign(nodes[id].y - B.y) !== diry);
      if (turns.length && Math.random() < 0.65) return turns[(Math.random() * turns.length) | 0];
    }
    return opts[(Math.random() * opts.length) | 0];
  },
  update(v, dt, g) {
    v.wantReverse = false;
    switch (v.aiMode) {
      case 'civil': case 'attract': case 'flee': case 'convoy': this.lane(v, dt, g, 0); break;
      case 'valet': this.valet(v, dt, g); break;
      case 'police': g.police.driveCop(v, dt, g); break;
      case 'army': this.army(v, dt, g); break;
      case 'hunt': this.hunt(v, dt, g); break;
      case 'escort': this.escort(v, dt, g); break;
      case 'racer': g.missions.driveRacer(v, dt, g); break;
      case 'streetracer': if (g.street) g.street.driveRacer(v, dt, g); else { v.throttle = 0; v.brake = 0.5; } break;
      case 'roadblock': v.throttle = 0; v.brake = 0.6; v.handbrake = true; break;
      default: v.throttle = 0; v.brake = 0.4;
    }
  },
  // follow the road graph in the right-hand lane with pure-pursuit, traffic lights and avoidance
  lane(v, dt, g, depth) {
    const ai = v.ai, nodes = g.world.roadNodes;
    if (!ai || ai.from === undefined) return;
    const A = nodes[ai.from], B = nodes[ai.to];
    const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len, rx = -uy, ry = ux;
    const facing = Math.cos(v.angle) * ux + Math.sin(v.angle) * uy;
    if (facing > 0.5) ai.uturn = false;                                // (a dead end turns round on purpose)
    else if (facing < -0.5 && !ai.uturn && depth < 2 && v.speed < 160) {
      // knocked round to face the oncoming way: drive on in that direction instead of reversing down the road
      const f = ai.from; ai.from = ai.to; ai.to = f; ai.pre = undefined;
      return this.lane(v, dt, g, depth + 1);
    }
    const t = (v.x - A.x) * ux + (v.y - A.y) * uy;
    const hw = A.type === 'hwy' && B.type === 'hwy';
    const lane = ai.lane !== undefined ? ai.lane : (hw ? 45 : LANE_OFFSET);
    // look one junction ahead so we can slow down before a sharp turn instead of clipping the corner
    if (ai.pre === undefined && len - t < 450 && depth < 2) ai.pre = this.nextNode(v, g, B, ai.from, v.aiMode);
    if (len - t < 95 && depth < 2) {
      const nxt = ai.pre !== undefined ? ai.pre : this.nextNode(v, g, B, ai.from, v.aiMode);
      ai.pre = undefined;
      ai.uturn = nxt === ai.from;
      ai.from = ai.to; ai.to = nxt;
      return this.lane(v, dt, g, depth + 1);
    }
    const tt = Math.min(Math.max(t, 0) + (ai.look || 130), len);
    ai.squeeze = Math.max(0, (ai.squeeze || 0) - dt);
    const side = ai.squeeze > 0 ? lane + 46 : lane;                  // edging round something that won't move
    const tx = A.x + ux * tt + rx * side, ty = A.y + uy * tt + ry * side;
    let ts = ai.cruise * (v.panic > 0 ? 1.5 : 1);
    const remain = len - t;
    if (ai.pre !== undefined && remain < 450) {
      const C = nodes[ai.pre], turn = Math.abs(angleDiff(Math.atan2(dy, dx), Math.atan2(C.y - B.y, C.x - B.x)));
      if (turn > 0.45) ts = Math.min(ts, this.reach(v, remain - 110, 150) * (v.panic > 0 ? 1.25 : 1));
    }
    if (B.type === 'ave' && !ai.noLights && v.panic <= 0 && remain > 95 && remain < 460) {
      const vertical = Math.abs(uy) > 0.5;
      // stop for red, unless the light changed too late to stop in time
      // (the stop point is short of where the driver moves on to the next road, so a red really holds them)
      if (!g.world.trafficAxisGreen(vertical, g.time) && (remain > 190 || v.speed < this.reach(v, remain - 100, 0) * 1.25)) ts = Math.min(ts, this.reach(v, remain - 124, 0));
    }
    if (ai.squeeze > 0) ts = Math.min(ts, 90);
    else if (!ai.noAvoid) {
      const d = this.obstacleAhead(v, g, 80 + v.speed * 0.45 + v.speed * v.speed / 380);
      if (d < Infinity) ts = Math.min(ts, this.reach(v, d - 62, 0));
      // nose to nose with another car, or stuck behind a wreck or an abandoned one: after a while, go round it
      const o = this.blocker;
      // (someone standing in the road gets the horn for a good while first)
      const you = o === g.player;
      const hopeless = o && d < 100 && v.speed < 10 && o !== g.player.inVehicle && (you || o.destroyed || !o.driver || Math.cos(o.angle - v.angle) < -0.4);
      ai.jam = hopeless ? (ai.jam || 0) + dt : Math.max(0, (ai.jam || 0) - dt * 2);
      if (ai.jam > (you ? 11 : 4) + (v.x % 3)) { ai.jam = 0; ai.squeeze = 3.5; }
      // held up by you standing or parked in the way: after a few seconds they lean on the horn
      const pp = g.player.pos;
      if (v.speed < 12 && d < 90 && Math.hypot(pp.x - v.x, pp.y - v.y) < 120) { ai.wait = (ai.wait || 0) + dt; if (ai.wait > 3) { ai.wait = -3 - Math.random() * 3; g.sound.honk(v.x, v.y); } } else ai.wait = Math.min(0, (ai.wait || 0) + dt);
    }
    this.drive(v, dt, g, tx, ty, ts, { drift: ai.drift, nitro: ai.nitro });
    if (ai.stuckCount > 3) { ai.stuckCount = 0; g.recoverVehicle(v); }
  },
  valet(v, dt, g) {
    const ai = v.ai;
    if (!ai || !ai.path) return;
    const wp = ai.path[ai.pi];
    if (!wp) { this.arriveValet(v, g); return; }
    const last = ai.pi === ai.path.length - 1;
    const d = Math.hypot(wp.x - v.x, wp.y - v.y);
    v.invuln = Math.max(v.invuln, 0.2); // the concierge never wrecks the car
    const nxt = ai.path[ai.pi + 1];
    let turn = 0;
    if (nxt) turn = Math.abs(angleDiff(Math.atan2(wp.y - v.y, wp.x - v.x), Math.atan2(nxt.y - wp.y, nxt.x - wp.x)));
    if (d < (last ? 42 : (turn > 0.6 ? 70 : 105))) { ai.pi++; if (last) { this.arriveValet(v, g); } return; }
    let ts = last ? clamp(this.reach(v, d - 30, 70), 70, 600) : 600;
    ts = this.cornerLimit(v, wp, nxt, d, ts);
    const od = this.obstacleAhead(v, g, 100 + v.speed * 0.4 + v.speed * v.speed / 380);
    if (od < Infinity) ts = Math.min(ts, this.reach(v, od - 36, 0));
    this.drive(v, dt, g, wp.x, wp.y, ts, { drift: false });
    if (ai.stuckCount > 2) { ai.stuckCount = 0; ai.warps++; if (ai.warps >= 1) { g.recoverVehicle(v, ai.curb); this.arriveValet(v, g); } }
  },
  army(v, dt, g) {
    const ai = v.ai, pl = g.player.inVehicle || g.player;
    if (!ai.path && ai.rayT === undefined) { ai.rayT = 0; ai.pathT = 0; ai.pi = 0; }
    const dist = Math.hypot(pl.x - v.x, pl.y - v.y), range = v.specId === 'tank' ? 560 : (v.specId === 'apc' ? 420 : 200);
    ai.rayT -= dt;
    if (ai.rayT <= 0) { ai.rayT = 0.4; ai.direct = dist < 1100 && !raycastSegment(v.x, v.y, pl.x, pl.y, g.world.spatial).hit; }
    let ts = v.spec.maxSpeed * 0.8;
    if (dist < range * 0.95 && ai.direct) { v.throttle = 0; v.brake = 0.7; v.steer *= 0.9; return; }
    if (ai.direct) { this.drive(v, dt, g, pl.x, pl.y, ts, { noTurnSlow: dist < 200, gain: 2.4 }); return; }
    ai.pathT -= dt;
    if (!ai.path || ai.pathT <= 0 || ai.pi >= ai.path.length) {
      const n0 = this.nodeAhead(v, g), n1 = g.world.getNearestRoadNode(pl.x, pl.y);
      ai.path = findRoadPath(g.world.roadNodes, n0.id, n1.id); ai.pi = this.pathStart(v, ai.path); ai.pathT = 1.4;
    }
    const wp = ai.path[Math.min(ai.pi, ai.path.length - 1)];
    if (Math.hypot(wp.x - v.x, wp.y - v.y) < 120 && ai.pi < ai.path.length - 1) ai.pi++;
    const w2 = ai.path[Math.min(ai.pi, ai.path.length - 1)];
    ts = this.cornerLimit(v, w2, ai.path[ai.pi + 1], Math.hypot(w2.x - v.x, w2.y - v.y), ts);
    this.drive(v, dt, g, w2.x, w2.y, ts, {});
    if (ai.stuckCount > 3) { ai.stuckCount = 0; g.recoverVehicle(v); }
  },
  // nearest road node that is in front of the car (avoids planning a U-turn on a narrow avenue)
  nodeAhead(v, g) {
    const fx = Math.cos(v.angle), fy = Math.sin(v.angle);
    let best = null, bd = Infinity;
    for (const n of g.world.roadNodes) {
      const dx = n.x - v.x, dy = n.y - v.y;
      if (dx > 900 || dx < -900 || dy > 900 || dy < -900) continue;
      const d = Math.hypot(dx, dy);
      if (d < 40 || (dx * fx + dy * fy) / d < 0.35) continue;
      if (d < bd) { bd = d; best = n; }
    }
    return best || g.world.getNearestRoadNode(v.x, v.y);
  },
  // first waypoint to head for: skip node 0 only when the car is already on the first road segment, otherwise
  // drive to the nearest node first instead of cutting straight through the buildings towards node 1
  pathStart(v, path) {
    if (!path || path.length < 2) return 0;
    const a = path[0], b = path[1], sx = b.x - a.x, sy = b.y - a.y, sl = Math.hypot(sx, sy) || 1;
    const t = ((v.x - a.x) * sx + (v.y - a.y) * sy) / sl, perp = Math.abs((v.x - a.x) * sy - (v.y - a.y) * sx) / sl;
    return (perp < 90 && t > 40) ? 1 : 0;
  },
  // chase a target (the player, or v.huntTarget) — straight at it when the line is clear, along the road graph otherwise
  hunt(v, dt, g) {
    const ai = v.ai || (v.ai = {});
    if (ai.hold) { this.holdStill(v); return; }
    let tg = v.huntTarget;
    if (!tg || tg.destroyed) tg = g.player.inVehicle || g.player;
    const dist = Math.hypot(tg.x - v.x, tg.y - v.y), ts = ai.speed || 520;
    ai.rayT = (ai.rayT === undefined ? 0 : ai.rayT) - dt;
    if (ai.rayT <= 0) { ai.rayT = 0.4; ai.direct = dist < 1400 && !raycastSegment(v.x, v.y, tg.x, tg.y, g.world.spatial).hit; }
    // a hunter wedged somewhere far away gets put back on the road
    ai.slowT = v.speed < 25 && dist > 500 ? (ai.slowT || 0) + dt : 0;
    if (ai.slowT > 6) { ai.slowT = 0; ai.path = null; g.recoverVehicle(v); return; }
    if (ai.direct) {
      const lead = clamp(dist / 900, 0, 0.5);
      this.drive(v, dt, g, tg.x + (tg.vx || 0) * lead, tg.y + (tg.vy || 0) * lead, ts, { noTurnSlow: dist < 260 && Math.hypot(tg.vx || 0, tg.vy || 0) > 150, gain: 2.8 });
      return;
    }
    ai.pathT = (ai.pathT || 0) - dt;
    if (!ai.path || ai.pathT <= 0 || ai.pi >= ai.path.length) {
      const n0 = this.nodeAhead(v, g), n1 = g.world.getNearestRoadNode(tg.x, tg.y);
      ai.path = findRoadPath(g.world.roadNodes, n0.id, n1.id) || []; ai.pi = this.pathStart(v, ai.path); ai.pathT = 1.4;
    }
    if (!ai.path.length) { this.drive(v, dt, g, tg.x, tg.y, ts, {}); return; }
    const wp = ai.path[Math.min(ai.pi, ai.path.length - 1)];
    if (Math.hypot(wp.x - v.x, wp.y - v.y) < 120 && ai.pi < ai.path.length - 1) ai.pi++;
    const w2 = ai.path[Math.min(ai.pi, ai.path.length - 1)];
    const ts2 = this.cornerLimit(v, w2, ai.path[ai.pi + 1], Math.hypot(w2.x - v.x, w2.y - v.y), ts);
    this.drive(v, dt, g, w2.x, w2.y, ts2, {});
    if (ai.stuckCount > 3) { ai.stuckCount = 0; g.recoverVehicle(v); }
  },
  // VIP limo: follow a precomputed road path at a steady pace
  escort(v, dt, g) {
    const ai = v.ai;
    if (!ai || !ai.path) return;
    if (ai.hold) { this.holdStill(v); return; }
    const wp = ai.path[ai.pi];
    if (!wp) { v.throttle = 0; v.brake = 1; return; }
    const nxt = ai.path[ai.pi + 1], d = Math.hypot(wp.x - v.x, wp.y - v.y);
    let turn = 0;
    if (nxt) turn = Math.abs(angleDiff(Math.atan2(wp.y - v.y, wp.x - v.x), Math.atan2(nxt.y - wp.y, nxt.x - wp.x)));
    if (d < (nxt ? (turn > 0.6 ? 80 : 115) : 50)) { ai.pi++; return; }
    let ts = this.cornerLimit(v, wp, nxt, d, ai.cruise || 290);
    const od = this.obstacleAhead(v, g, 100 + v.speed * 0.4 + v.speed * v.speed / 380);
    if (od < Infinity) ts = Math.min(ts, this.reach(v, od - 36, 0));
    this.drive(v, dt, g, wp.x, wp.y, ts, {});
    if (ai.stuckCount > 3) { ai.stuckCount = 0; g.recoverVehicle(v); }
  },
  armyFire(v, dt, g) {
    if (!v.spec.turret || v.disabled > 0 || g.player.dead || g.state !== 'playing') return;
    const pl = g.player.inVehicle || g.player, dx = pl.x - v.x, dy = pl.y - v.y, dist = Math.hypot(dx, dy);
    if (dist > 800) return;
    v.fireCd -= dt;
    const aim = Math.atan2(dy, dx);
    v.turretWorld += clamp(angleDiff(v.turretWorld, aim), -2.4 * dt, 2.4 * dt);
    if (Math.abs(angleDiff(v.turretWorld, aim)) > 0.14 || raycastSegment(v.x, v.y, pl.x, pl.y, g.world.spatial).hit) return;
    const mz = v.specId === 'tank' ? 64 : 30, mx = v.x + Math.cos(v.turretWorld) * mz, my = v.y + Math.sin(v.turretWorld) * mz;
    if (v.specId === 'tank') {
      if (v.fireCd <= 0) {
        v.fireCd = 3.4;
        g.fireBullet({ owner: 'cop', x: mx, y: my, angle: v.turretWorld, damage: 62, speed: 820, range: Math.min(dist + 40, 800), color: '#ffbe00', kind: 'grenade', blast: 115 });
        g.muzzleFlash(mx, my, '#ffbe00'); g.addTrauma(0.1); g.sound.cannon(v.x, v.y);
      }
    } else if (v.fireCd <= 0) {
      v.burst = (v.burst || 0) + 1;
      if (v.burst <= 6) { v.fireCd = 0.1; g.fireBullet({ owner: 'cop', x: mx, y: my, angle: v.turretWorld + (Math.random() - 0.5) * 0.06, damage: 8, speed: 1150, range: 760, color: '#ffb040' }); g.sound.gunfire('rifle', undefined, v.x, v.y); }
      else { v.burst = 0; v.fireCd = 1.3; }
    }
  },
  arriveValet(v, g) {
    v.aiMode = 'parked'; v.driver = null; v.parkBrake = true; v.throttle = 0; v.lightFlash = 3; v.ai = null;
    g.player.valetCooldown = 10;
    g.floatText(v.x, v.y - 30, 'VALET ARRIVED', '#00f5ff');
    g.toast('VALET ARRIVED');
    g.missions.onValetArrived(v);
  }
};

/* ---------------------------- SECTION 7: POLICE DIRECTOR ---------------------------- */
class PoliceDirector {
  constructor() {
    this.wantedLevel = 0; this.losActive = false; this.lastKnownPos = { x: 0, y: 0 }; this.searchTimer = 15;
    this.losAcc = 0; this.spawnTimer = 2; this.roadblocks = []; this.spikes = []; this.rbTimer = 4;
    this.heli = null; this.heliCooldown = 0; this.lockWanted = 0; this.missiles = [];
  }
  reset(g) {
    this.wantedLevel = 0; this.losActive = false; this.searchTimer = 15; this.lockWanted = 0;
    this.roadblocks = []; this.spikes = []; this.heli = null; this.missiles = []; this.heliCooldown = 0;
    g.vehicles = g.vehicles.filter((v) => !(v.isPolice && v !== g.player.inVehicle) && v.aiMode !== 'roadblock');
    g.footCops.length = 0;
  }
  setWanted(n, g) {
    n = clamp(Math.floor(n), 0, 5);
    if (n === this.wantedLevel) return;
    const up = n > this.wantedLevel;
    this.wantedLevel = n;
    if (n === 0) { this.onCleared(g); return; }
    if (up) {
      const p = g.player.inVehicle || g.player;
      this.lastKnownPos = { x: p.x, y: p.y };
      this.searchTimer = 15;
      this.losActive = true;
      g.toast(n + ' STAR WANTED'); g.sound.wanted(n);
    }
  }
  addWanted(n, g) { this.setWanted(Math.min(5, this.wantedLevel + n), g); }
  copNear(g, r) {
    const p = g.player.inVehicle || g.player;
    for (const v of g.vehicles) if (v.isPolice && !v.destroyed && Math.hypot(v.x - p.x, v.y - p.y) < r) return true;
    for (const c of g.footCops) if (!c.dead && Math.hypot(c.x - p.x, c.y - p.y) < r) return true;
    return false;
  }
  reportCrime(stars, x, y, force) {
    const g = window.GAME;
    if (!g || g.state !== 'playing') return;
    if (this.wantedLevel >= stars) { if (this.losActive) this.searchTimer = 15; return; }
    if (force || this.copNear(g, 900) || Math.random() < 0.3) this.setWanted(stars, g);
  }
  onGunshot(x, y, who) {
    const g = window.GAME;
    if (who !== 'player' || !g) return;
    if (this.copNear(g, 650)) this.reportCrime(1, x, y, true);
  }
  onCopKilled() { const g = window.GAME; if (g.stats) g.stats.data.copsDown++; this.setWanted(Math.max(this.wantedLevel + 1, 2), g); }
  onCleared(g) {
    this.losActive = false; this.lockWanted = 0;
    g.toast('WANTED LEVEL CLEARED'); g.sound.wantedLost();
    for (const v of g.vehicles) {
      if (v.isPolice && !v.destroyed) {
        const n = g.world.getNearestRoadNode(v.x, v.y);
        v.isPolice = false; v.isCivil = true; v.sirenOn = false; v.aiMode = 'civil';
        v.ai = { from: n.id, to: n.links[0], cruise: 330 + Math.random() * 60 };
        if (v.driver === null && v.aiMode !== 'roadblock') v.driver = 'ai';
      }
    }
    this.roadblocks = []; this.spikes = [];
    if (this.heli) this.heli.leaving = true;
  }
  sightBlockedFor(g) { return false; }

  evaluateLOS(g) {
    const p = g.player.inVehicle || g.player;
    let seen = false;
    for (const v of g.vehicles) {
      if (!v.isPolice || v.destroyed || v.aiMode === 'roadblock' && false) continue;
      const d = Math.hypot(v.x - p.x, v.y - p.y);
      if (d > 820) continue;
      if (!raycastSegment(v.x, v.y, p.x, p.y, g.world.spatial).hit) { seen = true; break; }
    }
    if (!seen) for (const c of g.footCops) {
      if (c.dead) continue;
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d > 700) continue;
      if (!raycastSegment(c.x, c.y, p.x, p.y, g.world.spatial).hit) { seen = true; break; }
    }
    if (!seen && this.heli && !this.heli.leaving && this.heli.disabled <= 0) {
      const h = this.heli;
      const inAlley = g.world.isInAlley(p.x, p.y, 0);
      const r = inAlley ? 55 : 140;
      if (Math.hypot(h.lx - p.x, h.ly - p.y) < r) seen = true;
    }
    this.losActive = seen;
    if (seen) { this.lastKnownPos = { x: p.x, y: p.y }; this.searchTimer = 15; }
  }

  targets() {
    return [[0, 0], [2, 0], [4, 0], [4, 1], [5, 2], [6, 2]][this.wantedLevel];
  }

  spawnCop(g, specId) {
    const p = g.player.inVehicle || g.player;
    for (let tries = 0; tries < 12; tries++) {
      const sp = g.world.randomLaneSpawn(p.x, p.y, 1000, 1900);
      if (!sp || g.isOnScreen(sp.x, sp.y, 260)) continue;
      const v = new Vehicle(specId, sp.x, sp.y, sp.angle);
      v.driver = 'ai'; v.aiMode = 'police'; v.isPolice = true; v.sirenOn = true; v.nitro = 100;
      v.ai = { path: null, pi: 0, pathT: 0, direct: false, rayT: 0, searchGoal: null, deployed: false, side: Math.random() < 0.5 ? 1 : -1 };
      g.vehicles.push(v);
      return v;
    }
    return null;
  }

  update(dt, g) {
    const p = g.player.inVehicle || g.player;
    // spike strips (always active so mission/roadblock leftovers still bite)
    for (const s of this.spikes) {
      for (const v of g.vehicles) {
        if (v.destroyed || v.isPolice || v.tiresPopped > 0 || v.airTimer > 0) continue;
        if (Math.abs(v.x - (s.x + s.w / 2)) > 90 || Math.abs(v.y - (s.y + s.h / 2)) > 90) continue;
        if (resolveOBBvsAABB(v.getOBB(), s).hit) {
          v.tiresPopped = 25;
          for (let i = 0; i < 14; i++) g.particles.spark(v.x, v.y, 0, 0, '#ffd060');
          g.sound.tireBurst(v.x, v.y);
          if (v.driver === 'player') { g.floatText(v.x, v.y - 30, 'TIRES POPPED', '#ff2a4b'); g.addTrauma(0.3); }
        }
      }
    }
    if (this.wantedLevel === 0) {
      // slowly clean up
      this.heliCooldown = Math.max(0, this.heliCooldown - dt);
      if (this.heli) this.updateHeli(dt, g);
      return;
    }
    if (this.lockWanted > 0 && this.wantedLevel < this.lockWanted) this.wantedLevel = this.lockWanted;
    this.losAcc += dt;
    if (this.losAcc >= 0.2) { this.losAcc = 0; this.evaluateLOS(g); }
    if (!this.losActive && this.lockWanted <= 0) {
      this.searchTimer -= dt;
      if (this.searchTimer <= 0) { this.setWanted(0, g); return; }
    }
    if (this.lockWanted > 0 && !this.losActive) this.searchTimer = Math.max(this.searchTimer, 5);

    // escalate: cruisers and SWAT vans
    this.spawnTimer -= dt;
    const [wantCars, wantSwat] = this.targets();
    let cars = 0, swat = 0;
    for (const v of g.vehicles) if (v.isPolice && !v.destroyed && v.aiMode !== 'roadblock') { if (v.specId === 'mule') swat++; else cars++; }
    if (this.spawnTimer <= 0) {
      if (swat < wantSwat) { this.spawnCop(g, 'mule'); this.spawnTimer = 3; }
      else if (cars < wantCars) { this.spawnCop(g, 'enforcer'); this.spawnTimer = 1.8; }
      else this.spawnTimer = 1;
    }
    // roadblocks + spike strips
    this.rbTimer -= dt;
    if (this.wantedLevel >= 3 && this.rbTimer <= 0 && this.roadblocks.length < (this.wantedLevel >= 5 ? 3 : 2)) {
      this.spawnRoadblock(g); this.rbTimer = 14;
    }
    for (let i = this.roadblocks.length - 1; i >= 0; i--) {
      const rb = this.roadblocks[i];
      rb.age += dt;
      const d = Math.hypot(rb.x - p.x, rb.y - p.y);
      if (d < 260 || rb.age > 16) {
        // they join the chase only while it is short of cars; otherwise they stay put and are cleared away later
        let chasing = 0;
        for (const v of g.vehicles) if (v.isPolice && !v.destroyed && v.aiMode !== 'roadblock' && v.specId !== 'mule') chasing++;
        for (const c of rb.cars) if (!c.destroyed && c.aiMode === 'roadblock') {
          if (chasing < this.targets()[0]) { chasing++; c.aiMode = 'police'; c.handbrake = false; c.ai = { path: null, pi: 0, pathT: 0, direct: false, rayT: 0, side: 1 }; }
          else c.spent = true;
        }
        this.roadblocks.splice(i, 1);
      }
    }
    for (let i = this.spikes.length - 1; i >= 0; i--) {
      const s = this.spikes[i]; s.age = (s.age || 0) + dt;
      if (s.age > 45 || Math.hypot(s.x - p.x, s.y - p.y) > 2600) this.spikes.splice(i, 1);
    }
    // helicopter at 4+
    this.heliCooldown = Math.max(0, this.heliCooldown - dt);
    if (this.wantedLevel >= 4 && !this.heli && this.heliCooldown <= 0) this.spawnHeli(g);
    if (this.heli) this.updateHeli(dt, g);
    if (this.wantedLevel < 4 && this.heli) this.heli.leaving = true;
    // despawn runaways
    for (let i = g.vehicles.length - 1; i >= 0; i--) {
      const v = g.vehicles[i];
      if (v.isPolice && !v.destroyed && v.aiMode !== 'roadblock' && Math.hypot(v.x - p.x, v.y - p.y) > 3200) g.vehicles.splice(i, 1);
      else if (v.spent && v.driver !== 'player' && Math.hypot(v.x - p.x, v.y - p.y) > 900 && !g.isOnScreen(v.x, v.y, 120)) g.vehicles.splice(i, 1);
    }
  }

  spawnRoadblock(g) {
    const p = g.player.inVehicle || g.player;
    const sp = Math.hypot(p.vx || 0, p.vy || 0);
    const hx = sp > 120 ? p.vx / sp : 0, hy = sp > 120 ? p.vy / sp : 0;
    const nodes = g.world.roadNodes;
    const cand = nodes.filter((n) => {
      const d = Math.hypot(n.x - p.x, n.y - p.y);
      if (d < 750 || d > 1700 || g.isOnScreen(n.x, n.y, 200)) return false;
      if (sp > 120) return ((n.x - p.x) * hx + (n.y - p.y) * hy) / d > 0.35;
      return true;
    });
    if (!cand.length) return;
    const n = cand[(Math.random() * cand.length) | 0];
    const m = nodes[n.links[(Math.random() * n.links.length) | 0]];
    const cx = lerp(n.x, m.x, 0.5), cy = lerp(n.y, m.y, 0.5);
    const ang = Math.atan2(m.y - n.y, m.x - n.x);
    const rx = -Math.sin(ang), ry = Math.cos(ang);
    const rb = { x: cx, y: cy, age: 0, cars: [] };
    for (const off of [-34, 34]) {
      const v = new Vehicle('enforcer', cx + rx * off, cy + ry * off, ang + Math.PI / 2);
      v.driver = 'ai'; v.aiMode = 'roadblock'; v.isPolice = true; v.sirenOn = true; v.handbrake = true;
      g.vehicles.push(v); rb.cars.push(v);
    }
    // spike strip on the approach side
    const dirx = Math.cos(ang), diry = Math.sin(ang);
    const toP = (p.x - cx) * dirx + (p.y - cy) * diry > 0 ? 1 : -1;
    const sx = cx + dirx * toP * 110, sy = cy + diry * toP * 110;
    const vertical = Math.abs(diry) > 0.5;
    this.spikes.push(vertical ? { x: sx - 50, y: sy - 7, w: 100, h: 14, age: 0 } : { x: sx - 7, y: sy - 50, w: 14, h: 100, age: 0 });
    this.roadblocks.push(rb);
  }

  spawnHeli(g) {
    const p = g.player.inVehicle || g.player;
    const a = Math.random() * 6.28;
    this.heli = { x: p.x + Math.cos(a) * 1500, y: p.y + Math.sin(a) * 1500, vx: 0, vy: 0, angle: 0, rotor: 0, hp: 600, maxHp: 600, lx: p.x, ly: p.y, orbit: a, missileT: 4.5, tele: 0, aimX: 0, aimY: 0, burst: 0, burstT: 0, disabled: 0, leaving: false, scan: 0 };
    g.toast('NCPD GUNSHIP INBOUND');
  }
  updateHeli(dt, g) {
    const h = this.heli, p = g.player.inVehicle || g.player;
    h.rotor += dt * 30;
    if (h.disabled > 0) h.disabled -= dt;
    let tx, ty;
    if (h.leaving) {
      tx = h.x + 3000 * Math.cos(h.orbit); ty = h.y + 3000 * Math.sin(h.orbit);
      if (Math.hypot(h.x - p.x, h.y - p.y) > 2600) { this.heli = null; return; }
    } else {
      h.orbit += dt * (this.losActive ? 0.55 : 0.3);
      const base = this.losActive ? p : this.lastKnownPos;
      tx = base.x + Math.cos(h.orbit) * 240; ty = base.y + Math.sin(h.orbit) * 240;
    }
    const dx = tx - h.x, dy = ty - h.y, d = Math.hypot(dx, dy) || 1;
    const sp = h.disabled > 0 ? 40 : Math.min(420, d * 1.4);
    h.vx = lerp(h.vx, dx / d * sp, Math.min(1, dt * 1.6)); h.vy = lerp(h.vy, dy / d * sp, Math.min(1, dt * 1.6));
    h.x += h.vx * dt; h.y += h.vy * dt;
    h.angle = Math.atan2(h.vy, h.vx);
    // searchlight
    if (!h.leaving && h.disabled <= 0) {
      let gx, gy;
      if (this.losActive) { gx = p.x; gy = p.y; }
      else {
        h.scan += dt * 0.9;
        gx = this.lastKnownPos.x + Math.cos(h.scan) * 320 * Math.abs(Math.sin(h.scan * 0.37) + 0.3);
        gy = this.lastKnownPos.y + Math.sin(h.scan * 1.3) * 320;
      }
      const k = Math.min(1, dt * (this.losActive ? 3.2 : 1.7));
      h.lx = lerp(h.lx, gx, k); h.ly = lerp(h.ly, gy, k);
      // telegraphed missile bursts every 4.5s
      if (this.losActive) h.missileT -= dt;
      if (h.tele > 0) {
        h.tele -= dt;
        if (h.tele > 0.25) { h.aimX = lerp(h.aimX, p.x + (p.vx || 0) * 0.4, Math.min(1, dt * 6)); h.aimY = lerp(h.aimY, p.y + (p.vy || 0) * 0.4, Math.min(1, dt * 6)); }
        if (h.tele <= 0) { h.burst = 3; h.burstT = 0; }
      } else if (h.missileT <= 0 && this.losActive) {
        h.missileT = 4.5; h.tele = 1.25; h.aimX = p.x; h.aimY = p.y;
        g.sound.lockTone();
      }
      if (h.burst > 0) {
        h.burstT -= dt;
        if (h.burstT <= 0) {
          h.burst--; h.burstT = 0.16;
          const a = Math.atan2(h.aimY - h.y, h.aimX - h.x) + (Math.random() - 0.5) * 0.12;
          this.missiles.push({ x: h.x, y: h.y, angle: a, tx: h.aimX + (Math.random() - 0.5) * 50, ty: h.aimY + (Math.random() - 0.5) * 50, life: 3, trail: 0 });
          g.sound.missile(h.x, h.y);
        }
      }
    }
    // missiles
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.life -= dt;
      const da = angleDiff(m.angle, Math.atan2(m.ty - m.y, m.tx - m.x));
      m.angle += clamp(da, -3 * dt, 3 * dt);
      m.x += Math.cos(m.angle) * 560 * dt; m.y += Math.sin(m.angle) * 560 * dt;
      g.particles.add({ x: m.x, y: m.y, vx: 0, vy: 0, life: 0.4, size: 3, color: '#ff7a00', kind: 'fire', add: true, grow: -5 });
      if (Math.hypot(m.tx - m.x, m.ty - m.y) < 38 || m.life <= 0) {
        g.explode(m.x, m.y, 95, 42, { missile: true });
        this.missiles.splice(i, 1);
      }
    }
  }
  damageHeli(dmg, g, src) {
    const h = this.heli;
    if (!h || h.leaving) return;
    h.hp -= dmg;
    if (h.hp <= 0) {
      g.explode(h.x, h.y, 110, 60, { missile: true });
      for (let i = 0; i < 40; i++) g.particles.debris(h.x, h.y, '#2a303c');
      g.floatText(h.x, h.y - 30, 'GUNSHIP DOWN +$1000', '#00ff88');
      g.player.addCash(1000, g);
      this.heli = null; this.heliCooldown = 45; this.missiles = [];
      this.losActive = false;
    }
  }

  // Cruiser / SWAT pursuit controller
  // a suspect on foot, or sitting in a stopped car: pull up short and get out, instead of circling them
  pullUp(v, dt, g, ai, pl, wl) {
    const car = g.player.inVehicle, d = Math.hypot(pl.x - v.x, pl.y - v.y);
    const stopped = !car || car.speed < 70;
    ai.again = Math.max(0, (ai.again || 0) - dt);
    if (ai.crew) {
      const gone = !stopped || d > 430, down = ai.crew.every((c) => c.dead);
      if (!gone && !down) { AI.holdStill(v); return true; }
      // the suspect is getting away: whoever is close enough jumps back in
      for (const c of ai.crew) if (!c.dead && Math.hypot(c.x - v.x, c.y - v.y) < 220) { const i = g.footCops.indexOf(c); if (i >= 0) g.footCops.splice(i, 1); }
      ai.crew = null; v.crewOut = false; ai.again = down ? 8 : 1.5;
      return false;
    }
    if (!this.losActive || !stopped || d > 330 || g.player.dead || ai.again > 0) return false;
    ai.clearT = (ai.clearT || 0) - dt;
    if (ai.clearT <= 0) { ai.clearT = 0.25; ai.clear = !raycastSegment(v.x, v.y, pl.x, pl.y, g.world.spatial).hit; }
    if (!ai.clear) return false;
    if (v.speed > 35 || d > 190) { AI.drive(v, dt, g, pl.x, pl.y, AI.reach(v, d - 130, 0), { gain: 3, noReverse: true, noStuck: true }); return true; }
    AI.holdStill(v);
    let out = 0;
    for (const c of g.footCops) if (!c.army && !c.dead) out++;
    if (out >= 6) return true;                                  // enough officers on the street already
    const sx = -Math.sin(v.angle), sy = Math.cos(v.angle);
    ai.crew = [];
    for (let i = 0; i < (wl >= 2 ? 2 : 1); i++) { const s = i ? -1 : 1, c = new FootCop(v.x + sx * 26 * s, v.y + sy * 26 * s, false); g.footCops.push(c); ai.crew.push(c); }
    v.crewOut = true; g.sound.door(v.x, v.y);
    return true;
  }
  driveCop(v, dt, g) {
    const ai = v.ai;
    const pl = g.player.inVehicle || g.player;
    const wl = this.wantedLevel;
    if (v.specId === 'enforcer' && this.pullUp(v, dt, g, ai, pl, wl)) return;
    let tx, ty;
    const speed = Math.hypot(pl.vx || 0, pl.vy || 0);
    if (this.losActive) { tx = pl.x + (pl.vx || 0) * 0.45; ty = pl.y + (pl.vy || 0) * 0.45; }
    else {
      if (!ai.searchGoal || Math.hypot(ai.searchGoal.x - v.x, ai.searchGoal.y - v.y) < 140) {
        const lk = this.lastKnownPos;
        ai.searchGoal = { x: lk.x + (Math.random() - 0.5) * 900, y: lk.y + (Math.random() - 0.5) * 900 };
      }
      tx = ai.searchGoal.x; ty = ai.searchGoal.y;
    }
    const dist = Math.hypot(tx - v.x, ty - v.y);
    // PIT: slide up on the rear quarter-panel
    if (this.losActive && wl >= 2 && v.specId === 'enforcer' && dist < 300 && speed > 90) {
      const pa = Math.atan2(pl.vy, pl.vx), pf = { x: Math.cos(pa), y: Math.sin(pa) }, pr = { x: -pf.y, y: pf.x };
      tx = pl.x - pf.x * 34 + pr.x * 20 * ai.side + (pl.vx || 0) * 0.15; ty = pl.y - pf.y * 34 + pr.y * 20 * ai.side + (pl.vy || 0) * 0.15;
    }
    // SWAT van drops officers
    if (v.specId === 'mule' && !ai.deployed && wl >= 3 && Math.hypot(pl.x - v.x, pl.y - v.y) < 420 && this.losActive) {
      v.throttle = 0; v.brake = 1;
      if (v.speed < 60) {
        ai.deployed = true;
        const right = { x: -Math.sin(v.angle), y: Math.cos(v.angle) };
        for (let i = 0; i < 3; i++) g.footCops.push(new FootCop(v.x + right.x * (28 + i * 12) - Math.cos(v.angle) * (i - 1) * 16, v.y + right.y * (28 + i * 12) - Math.sin(v.angle) * (i - 1) * 16, true));
        g.floatText(v.x, v.y - 34, 'SWAT DEPLOYED', '#ff2a4b');
      }
      return;
    }
    ai.rayT -= dt;
    if (ai.rayT <= 0) {
      ai.rayT = 0.35;
      ai.direct = dist < 1100 && !raycastSegment(v.x, v.y, tx, ty, g.world.spatial).hit;
    }
    let ts = v.spec.maxSpeed * (v.specId === 'mule' ? 0.95 : 0.93);
    if (dist > 1300) ts *= 1.12;
    if (!this.losActive) ts = Math.min(ts, 330);
    const boost = wl >= 3 && dist > 600 && v.nitro > 15;
    if (ai.direct) {
      let tsD = ts;
      if (dist < 90 && speed < 60 && this.losActive) tsD = 120;
      AI.drive(v, dt, g, tx, ty, tsD, { nitro: boost, gain: 3, noTurnSlow: dist < 160 && speed > 150 });
    } else {
      ai.pathT -= dt;
      if (!ai.path || ai.pathT <= 0 || ai.pi >= ai.path.length) {
        const n0 = g.world.getNearestRoadNode(v.x, v.y), n1 = g.world.getNearestRoadNode(tx, ty);
        ai.path = findRoadPath(g.world.roadNodes, n0.id, n1.id); ai.pi = 0; ai.pathT = 1.2;
        // skip the first waypoint if it is behind us
        if (ai.path.length > 1) {
          const w0 = ai.path[0], w1 = ai.path[1];
          if (Math.hypot(w1.x - v.x, w1.y - v.y) < Math.hypot(w1.x - w0.x, w1.y - w0.y)) ai.pi = 1;
        }
      }
      const wp = ai.path[Math.min(ai.pi, ai.path.length - 1)];
      if (Math.hypot(wp.x - v.x, wp.y - v.y) < 120 && ai.pi < ai.path.length - 1) ai.pi++;
      const w2 = ai.path[Math.min(ai.pi, ai.path.length - 1)];
      ts = AI.cornerLimit(v, w2, ai.path[ai.pi + 1], Math.hypot(w2.x - v.x, w2.y - v.y), ts);
      AI.drive(v, dt, g, w2.x, w2.y, ts, { nitro: boost && ts > 500 });
    }
    if (ai.stuckCount > 3) { ai.stuckCount = 0; g.recoverVehicle(v); }
  }
}

/* ---------------------------- TRAFFIC STREAMING ---------------------------- */
const CIV_COLORS = ['#1b2236', '#2a2f3a', '#e6e9ee', '#8a2a2a', '#1f3f6a', '#2d5a3a', '#6a5a2a', '#4a2a5a', '#14161c', '#c8ccd4', '#7a1f3a', '#1f4f5a'];
class TrafficDirector {
  constructor() { this.timer = 0; }
  pickCivType() {
    const W = [['sedan', 20], ['hatch', 12], ['valkyrie', 6], ['metrocab', 9], ['suv', 12], ['pickup', 8], ['van', 7], ['muscle', 4], ['supercar', 2], ['limo', 2], ['bus', 3], ['scooter', 5], ['sportbike', 4], ['chopper', 3], ['kitsune', 3], ['mule', 2]];
    let t = 0; for (const w of W) t += w[1];
    let r = Math.random() * t;
    for (const w of W) { r -= w[1]; if (r <= 0) return w[0]; }
    return 'sedan';
  }
  spawnCivilian(g, nearAvoid) {
    const c = g.cam;
    const sp = g.world.randomLaneSpawn(c.x, c.y, nearAvoid ? 700 : 300, nearAvoid ? 2300 : 1700);
    if (!sp) return null;
    if (nearAvoid && g.isOnScreen(sp.x, sp.y, 180)) return null;
    const id = this.pickCivType();
    const v = new Vehicle(id, sp.x, sp.y, sp.angle);
    v.isCivil = true; v.driver = 'ai'; v.aiMode = 'civil';
    v.accent = id === 'metrocab' ? '#ffbe00' : NEONS[(Math.random() * 5) | 0];
    if (id === 'mule') { v.accent = '#8a96a8'; v.bodyColor = '#1b212c'; }
    else if (id !== 'metrocab' && id !== 'kitsune' && id !== 'valkyrie') v.bodyColor = CIV_COLORS[(Math.random() * CIV_COLORS.length) | 0];
    else if (id === 'valkyrie') v.bodyColor = CIV_COLORS[(Math.random() * CIV_COLORS.length) | 0];
    v.ai = { from: sp.from, to: sp.to, cruise: 270 + Math.random() * 130 };
    const sv = v.ai.cruise * 0.8;
    v.vx = Math.cos(sp.angle) * sv; v.vy = Math.sin(sp.angle) * sv;
    g.vehicles.push(v);
    return v;
  }
  spawnPed(g, near) {
    const c = g.cam, a = Math.random() * 6.28, d = near ? 300 + Math.random() * 900 : 800 + Math.random() * 700;
    const p = new Pedestrian(0, 0);
    p.snapToLine(clamp(c.x + Math.cos(a) * d, 400, WORLD_SIZE - 400), clamp(c.y + Math.sin(a) * d, 400, WORLD_SIZE - 400));
    if (p.vertical) { p.y = clamp(c.y + Math.sin(a) * d, 400, WORLD_SIZE - 400); p.x = p.c + p.lat; } else { p.x = clamp(c.x + Math.cos(a) * d, 400, WORLD_SIZE - 400); p.y = p.c + p.lat; }
    if (g.isOnScreen(p.x, p.y, 40) && !near) return null;
    g.peds.push(p);
    return p;
  }
  spawnAnimal(g) {
    const c = g.cam, a = Math.random() * 6.28, d = 250 + Math.random() * 900, r = Math.random();
    const kind = r < 0.5 ? 'pigeon' : (r < 0.75 ? 'dog' : 'cat');
    const q = new Pedestrian(0, 0); q.snapToLine(clamp(c.x + Math.cos(a) * d, 400, WORLD_SIZE - 400), clamp(c.y + Math.sin(a) * d, 400, WORLD_SIZE - 400));
    let x, y;
    if (q.vertical) { y = clamp(c.y + Math.sin(a) * d, 400, WORLD_SIZE - 400); x = q.c + q.lat * 0.9; } else { x = clamp(c.x + Math.cos(a) * d, 400, WORLD_SIZE - 400); y = q.c + q.lat * 0.9; }
    if (g.isOnScreen(x, y, 30)) return;
    g.animals.push(new Animal(kind, x, y));
  }
  populate(g) {
    for (let i = 0; i < 18; i++) this.spawnCivilian(g, false);
    for (let i = 0; i < 24; i++) this.spawnPed(g, true);
  }
  update(dt, g) {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.35;
    const c = g.cam;
    let civ = 0;
    for (let i = g.vehicles.length - 1; i >= 0; i--) {
      const v = g.vehicles[i];
      const d = Math.hypot(v.x - c.x, v.y - c.y);
      if (v.isCivil && !v.destroyed) {
        civ++;
        if (d > 2600 && !g.isOnScreen(v.x, v.y, 300) && v.tag == null) { g.vehicles.splice(i, 1); civ--; }
      } else if (v.destroyed) {
        if (v.sunk && v.wreckAge > 7 && !g.isOnScreen(v.x, v.y, 100)) g.vehicles.splice(i, 1);
        else if (v.wreckAge > 60 && !g.isOnScreen(v.x, v.y, 100)) g.vehicles.splice(i, 1);
      } else if (v.driver === null && !v.isPersonal && v.tag == null && v.aiMode === 'parked' && d > 2400 && !g.isOnScreen(v.x, v.y, 200)) {
        g.vehicles.splice(i, 1);
      }
    }
    if (civ < 18) this.spawnCivilian(g, true);
    let peds = 0;
    for (let i = g.peds.length - 1; i >= 0; i--) {
      const p = g.peds[i];
      const d = Math.hypot(p.x - c.x, p.y - c.y);
      if ((p.dead && p.deadTimer <= 0) || (d > 1900 && !g.isOnScreen(p.x, p.y, 60))) { g.peds.splice(i, 1); continue; }
      if (!p.dead) peds++;
    }
    if (peds < 24 + Math.round(10 * g.tod.day * (1 - Math.min(1, g.weather.rain)))) this.spawnPed(g, false);   // busier pavements by day
    for (let i = g.animals.length - 1; i >= 0; i--) { const a = g.animals[i]; if ((a.dead && (a.gone || a.deadTimer <= 0)) || (Math.hypot(a.x - c.x, a.y - c.y) > 1800 && !g.isOnScreen(a.x, a.y, 40))) g.animals.splice(i, 1); }
    if (g.animals.length < 13) this.spawnAnimal(g);
    for (let i = g.footCops.length - 1; i >= 0; i--) {
      const f = g.footCops[i];
      if ((f.dead && f.deadTimer <= 0) || (!f.army && (g.police.wantedLevel === 0 ? !g.isOnScreen(f.x, f.y, 100) : Math.hypot(f.x - g.player.pos.x, f.y - g.player.pos.y) > 1600))) g.footCops.splice(i, 1);
    }
    if (g.police.wantedLevel === 0) for (const f of g.footCops) if (!f.army && !f.dead && f.age > 20) f.dead = true, f.deadTimer = 0.1;
  }
}
