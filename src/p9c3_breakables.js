
/* ---------------------------- BREAKABLE STREET OBJECTS ---------------------------- */
// r: hit radius · loss: share of its speed a 1350 kg car gives up · need: slowest speed (units/s, x0.25 = km/h) that breaks it
// dmg: hull damage · fall: 'topple' (hinged at the foot) or 'fling' (knocked flying) · lie: how far a toppled one tips over
const BREAK = {
  lamp:     { r: 2.2, loss: 0.20, need: 80,  dmg: 4,   fall: 'topple', lie: 1.53, snd: 'pole',  shake: 0.24, stump: [1.9, 4, [0.1, 0.12, 0.18]] },
  tree:     { r: 2.4, loss: 0.23, need: 90,  dmg: 5,   fall: 'topple', lie: 1.24, snd: 'wood',  shake: 0.22, stump: [1.6, 3.4, [0.36, 0.23, 0.12]] },
  parktree: { r: 2.8, loss: 0.32, need: 130, dmg: 8,   fall: 'topple', lie: 1.24, snd: 'wood',  shake: 0.3,  stump: [2, 3.8, [0.36, 0.23, 0.12]] },
  palm:     { r: 2.4, loss: 0.21, need: 90,  dmg: 4,   fall: 'topple', lie: 1.4,  snd: 'wood',  shake: 0.2,  stump: [1.7, 3.4, [0.48, 0.34, 0.2]] },
  hydrant:  { r: 2.6, loss: 0.15, need: 70,  dmg: 2,   fall: 'fling',  snd: 'pole',  shake: 0.18, stump: [1.3, 1.6, [0.3, 0.32, 0.34]] },
  planter:  { r: 5.5, loss: 0.12, need: 40,  dmg: 1.5, fall: 'fling',  snd: 'wood',  shake: 0.12 },
  bench:    { r: 4.5, loss: 0.09, need: 30,  dmg: 1,   fall: 'fling',  snd: 'wood',  shake: 0.1 },
  umbrella: { r: 6,   loss: 0.05, need: 0,   dmg: 0,   fall: 'fling',  snd: 'light', shake: 0.05 },
  bin:      { r: 3,   loss: 0.04, need: 0,   dmg: 0,   fall: 'fling',  snd: 'light', shake: 0.05 }
};
const PROP_CELL = 128, DEBRIS_MAX = 26;
const rand = (a, b) => a + Math.random() * (b - a);
// hide a run of vertices: every corner of every triangle goes to one buried point, so nothing is rasterised
function collapseVerts(f, start, count, p) {
  for (let i = start, o = start * LIT; i < start + count; i++, o += LIT) { f[o] = p.x; f[o + 1] = -6; f[o + 2] = p.z; }
}

class Breakables {
  constructor() { this.all = []; this.grid = new Map(); this.down = []; this.debris = []; this.jets = []; this.t = 0; }
  add(kind, x, z, extra) {
    const p = Object.assign({ kind, spec: BREAK[kind], x, z, alive: true, at: 0 }, extra);
    this.all.push(p);
    const key = Math.floor(x / PROP_CELL) * 4096 + Math.floor(z / PROP_CELL);
    let list = this.grid.get(key);
    if (!list) this.grid.set(key, list = []);
    list.push(p);
    return p;
  }
  // every standing object within R of a point
  near(x, z, R, out) {
    out.length = 0;
    for (let i = Math.floor((x - R) / PROP_CELL); i <= Math.floor((x + R) / PROP_CELL); i++)
      for (let j = Math.floor((z - R) / PROP_CELL); j <= Math.floor((z + R) / PROP_CELL); j++) {
        const list = this.grid.get(i * 4096 + j);
        if (list) for (const p of list) if (p.alive && Math.abs(p.x - x) < R && Math.abs(p.z - z) < R) out.push(p);
      }
    return out;
  }

  // Who can knock things over: you, wrecks and empty cars still rolling, anyone you have just shoved, and drivers who
  // are chasing, fleeing or racing. Calm traffic clips the pavement on corners all the time; if that broke things
  // the whole city would be flat within a few minutes, so it leaves them alone.
  wild(v, g) {
    if (v.driver !== 'ai') return true;
    if (v.jolt > g.time) return true;
    const m = v.aiMode;
    return m === 'flee' || m === 'hunt' || m === 'racer' || m === 'streetracer' || (m === 'police' && g.police.wantedLevel > 0);
  }
  // called for every car that is on the ground, every step
  hit(v, g) {
    const mine = v.driver === 'player';
    if (!mine && (v.speed <= 25 || !this.wild(v, g))) return;
    const found = this.near(v.x, v.y, v.radius + 8, this.tmp || (this.tmp = []));
    if (!found.length) return;
    const heavy = v.spec.mass > 2600 ? 0.3 : 1;
    for (const p of found) {
      const S = p.spec, o = v.getOBB(), c = Math.cos(o.angle), s = Math.sin(o.angle), hx = o.width / 2, hz = o.length / 2;
      const dx = p.x - o.x, dz = p.z - o.y, lx = dx * c + dz * s, lz = -dx * s + dz * c;       // the object, seen from the car
      const ex = lx - clamp(lx, -hx, hx), ez = lz - clamp(lz, -hz, hz), d = Math.hypot(ex, ez);
      if (d >= S.r) continue;
      // other drivers never get hung up on street furniture: whatever they touch at speed, they flatten
      if (!mine || v.speed >= S.need * heavy) { this.smash(p, v, g, lz); continue; }
      // too gentle to break it: it stands there like any solid object
      let nx, nz, over;
      if (d > 0.001) { nx = ex / d; nz = ez / d; over = S.r - d; }
      else if (hx - Math.abs(lx) < hz - Math.abs(lz)) { nx = Math.sign(lx) || 1; nz = 0; over = hx - Math.abs(lx) + S.r; }
      else { nx = 0; nz = Math.sign(lz) || 1; over = hz - Math.abs(lz) + S.r; }
      const wx = nx * c - nz * s, wz = nx * s + nz * c, push = Math.min(over, 2.5), vn = v.vx * wx + v.vy * wz;
      v.x -= wx * push; v.y -= wz * push;
      if (vn > 0) { v.vx -= wx * vn * 1.2; v.vy -= wz * vn * 1.2; if (vn > 28 && !v.destroyed) g.sound.impact(vn / 650, v.x, v.y, 'wall'); }
    }
  }

  smash(p, v, g, side) {
    const S = p.spec, sp = Math.max(v.speed, 1), heft = clamp(Math.pow(1350 / v.spec.mass, 0.7), 0.15, 1.6), loss = Math.min(0.45, S.loss * heft);
    let ux = v.vx / sp, uz = v.vy / sp;
    if (sp < 30) { const d = Math.hypot(p.x - v.x, p.z - v.y) || 1; ux = (p.x - v.x) / d; uz = (p.z - v.y) / d; }
    // the car gives up some speed and gets tugged toward the side that struck (rival racers are spared, so races stay fair)
    if (!v.isRacer) {
      v.vx *= 1 - loss; v.vy *= 1 - loss; if (v.forwardSpeed !== undefined) v.forwardSpeed *= 1 - loss;
      if (!v.destroyed && v.yawRate !== undefined) v.yawRate += clamp(side / 14, -1, 1) * loss * 2 * clamp(sp / 500, 0, 1);
      if (S.dmg && !v.destroyed) v.hurt(S.dmg * clamp(sp / 350, 0.35, 1.6), g, null);
    }
    p.alive = false; p.at = g.time;
    this.show(p, g, false);
    this.down.push(p);
    this.throwDown(p, ux, uz, sp);
    this.burst(p, g, ux, uz, sp);
    g.sound.prop(S.snd, clamp(sp / 550, 0.15, 1), p.x, p.z);
    if (p.kind === 'hydrant') { this.jets.push({ p, t: 7, acc: 0 }); g.sound.hydrant(p.x, p.z); }
    if (v.driver === 'player') g.addTrauma(S.shake * clamp(sp / 450, 0.25, 1));
  }

  // take it out of (or put it back into) the city: the triangles, and for a lamp its light too
  show(p, g, on) {
    if (p.lamp) { p.lamp.off = !on; p.head.off = !on; if (p.sig) p.sig.off = !on; }
    if (p.trunk) p.trunk.off = !on;
    if (g.renderer) g.renderer.propMesh(p, on);
  }

  throwDown(p, ux, uz, sp) {
    const B = new MeshBuf(LIT, 1024);
    p.draw(B, false);
    if (!B.n) return;
    if (p.lamp) for (let o = 0; o < B.n * LIT; o += LIT) if (B.f[o + 9] === 2) { B.f[o + 9] = 1; B.f[o + 6] *= 0.35; B.f[o + 7] *= 0.35; B.f[o + 8] *= 0.35; }   // the bulb is out
    const d = { p, n: B.n, base: B.f.slice(0, B.n * LIT), cur: B.f.slice(0, B.n * LIT), off: [0, 0, 0], done: false };
    const dir = Math.atan2(uz, ux) + rand(-0.18, 0.18), cx = Math.cos(dir), cz = Math.sin(dir);
    if (p.spec.fall === 'topple') {
      d.pivot = [p.x, 2.5, p.z]; d.axis = [cz, 0, -cx]; d.ang = 0.04; d.spin = 0.9 + sp / 320;
      d.slide = [ux * sp * 0.07, uz * sp * 0.07];
    } else {
      let x = 0, y = 0, z = 0;
      for (let i = 0; i < d.base.length; i += LIT) { x += d.base[i]; y += d.base[i + 1]; z += d.base[i + 2]; }
      d.pivot = [x / d.n, y / d.n, z / d.n]; d.axis = [cz, 0, -cx]; d.ang = 0; d.spin = rand(3, 5) + sp / 90;
      d.vel = [cx * sp * 0.7 + rand(-20, 20), 35 + sp * 0.14 + rand(0, 25), cz * sp * 0.7 + rand(-20, 20)];
    }
    this.debris.push(d);
    if (this.debris.length > DEBRIS_MAX) this.debris.shift();
  }

  // rotate the piece about its pivot (Rodrigues), then shift it; returns the lowest point
  pose(d) {
    const [kx, ky, kz] = d.axis, c = Math.cos(d.ang), s = Math.sin(d.ang), t = 1 - c, B = d.base, C = d.cur;
    const a = c + kx * kx * t, b = kx * ky * t - kz * s, e = kx * kz * t + ky * s;
    const f = ky * kx * t + kz * s, h = c + ky * ky * t, i2 = ky * kz * t - kx * s;
    const k = kz * kx * t - ky * s, l = kz * ky * t + kx * s, m = c + kz * kz * t;
    const [px, py, pz] = d.pivot, ox = px + d.off[0], oy = py + d.off[1], oz = pz + d.off[2];
    let low = 1e9;
    for (let i = 0; i < B.length; i += LIT) {
      const x = B[i] - px, y = B[i + 1] - py, z = B[i + 2] - pz, Y = f * x + h * y + i2 * z + oy, nx = B[i + 3], ny = B[i + 4], nz = B[i + 5];
      C[i] = a * x + b * y + e * z + ox; C[i + 1] = Y; C[i + 2] = k * x + l * y + m * z + oz;
      C[i + 3] = a * nx + b * ny + e * nz; C[i + 4] = f * nx + h * ny + i2 * nz; C[i + 5] = k * nx + l * ny + m * nz;
      if (Y < low) low = Y;
    }
    return low;
  }

  step(d, dt) {
    if (d.p.spec.fall === 'topple') {
      const lie = d.p.spec.lie;
      d.spin += 5.2 * Math.sin(d.ang + 0.12) * dt;
      d.ang += d.spin * dt;
      if (d.ang >= lie) { d.ang = lie; d.spin = d.spin > 0.9 ? -d.spin * 0.2 : 0; }          // one small bounce, then still
      const k = Math.exp(-3 * dt);
      d.off[0] += d.slide[0] * dt; d.off[2] += d.slide[1] * dt; d.slide[0] *= k; d.slide[1] *= k;
      this.pose(d);
      if (d.ang === lie && d.spin === 0 && Math.abs(d.slide[0]) + Math.abs(d.slide[1]) < 2) d.done = true;
      return;
    }
    d.vel[1] -= 260 * dt;
    for (let i = 0; i < 3; i++) d.off[i] += d.vel[i] * dt;
    d.ang += d.spin * dt;
    let low = this.pose(d);
    if (low < 2.6) {                                             // on the ground: bounce, skid and roll to a stop
      d.off[1] += 2.6 - low;
      d.vel[1] = d.vel[1] < -45 ? -d.vel[1] * 0.3 : 0;
      const k = Math.exp(-7 * dt);
      d.vel[0] *= k; d.vel[2] *= k;
      const flat = (Math.floor(d.ang / Math.PI) + 0.5) * Math.PI;                 // settle lying on its side, not on a corner
      d.spin *= Math.exp(-9 * dt);
      d.ang += (flat - d.ang) * Math.min(1, 6 * dt);
      low = this.pose(d);
      d.off[1] += 2.6 - low; this.pose(d);
      if (d.vel[1] === 0 && Math.hypot(d.vel[0], d.vel[2]) < 4 && Math.abs(flat - d.ang) < 0.03) d.done = true;
    }
  }

  burst(p, g, ux, uz, sp) {
    const P = g.particles, x = p.x, y = p.z, push = sp * 0.25;
    const fly = (n, o) => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.28, r = rand(o.r0 || 20, o.r1 || 110);
        P.add({ x: x + rand(-4, 4), y: y + rand(-4, 4), vx: Math.cos(a) * r + ux * push, vy: Math.sin(a) * r + uz * push,
          life: rand(o.life * 0.6, o.life), size: rand(o.size * 0.7, o.size * 1.3), color: o.cols[(Math.random() * o.cols.length) | 0],
          kind: o.kind, add: !!o.add, drag: o.drag === undefined ? 1.8 : o.drag, h0: rand(o.h0, o.h1), vh: rand(o.v0, o.v1), fall: o.fall });
      }
    };
    const leaves = (n, cols) => fly(n, { kind: 'leaf', cols, life: 2.2, size: 3.4, h0: 22, h1: 40, v0: -4, v1: 30, fall: 9 });
    const chips = (n, cols) => fly(n, { kind: 'chip', cols, life: 1.3, size: 2.6, h0: 4, h1: 14, v0: 15, v1: 60, fall: 70 });
    if (p.kind === 'lamp') {
      fly(16, { kind: 'spark', cols: ['#fff2c0', '#9fe0ff', '#ffd060'], add: true, life: 0.8, size: 2, h0: 40, h1: 49, v0: -30, v1: 30, fall: 80 });
      fly(8, { kind: 'spark', cols: ['#ffd060'], add: true, life: 0.45, size: 2, h0: 3, h1: 8, v0: 10, v1: 60, fall: 90, r1: 220 });
      chips(6, ['#2a3040', '#c8d4e0']);
    } else if (p.kind === 'tree' || p.kind === 'parktree') { leaves(30, ['#3f8f2c', '#2f7022', '#57a836']); chips(9, ['#6b4a26', '#8a6436']); }
    else if (p.kind === 'palm') { leaves(18, ['#3f8f2c', '#4ea32f']); chips(8, ['#8a6436', '#a47c46']); }
    else if (p.kind === 'planter') { chips(10, ['#5a3a22', '#7a5030']); leaves(14, ['#e8476a', '#ffc23c', '#3f8f2c', '#b060e0']); }
    else if (p.kind === 'bench') chips(10, ['#8a6436', '#6b4a26', '#3a404c']);
    else if (p.kind === 'umbrella') chips(9, ['#eeeeea', '#d8434c', '#3a404c']);
    else if (p.kind === 'bin') fly(14, { kind: 'leaf', cols: ['#e8e6dc', '#c9b48a', '#6f8f9a', '#d05848'], life: 1.8, size: 2.4, h0: 6, h1: 12, v0: 20, v1: 60, fall: 40 });
    else chips(7, ['#d81c10', '#3a404c']);
  }

  update(dt, g) {
    for (const d of this.debris) if (!d.done) this.step(d, dt);
    for (const j of this.jets) {                                  // a sheared hydrant gushes for a while
      j.t -= dt; j.acc += dt * 55 * Math.min(1, j.t / 2);
      while (j.acc >= 1) {
        j.acc -= 1;
        g.particles.add({ x: j.p.x, y: j.p.z, vx: rand(-16, 16), vy: rand(-16, 16), life: rand(0.8, 1.15), size: rand(3, 5), color: Math.random() < 0.3 ? '#ffffff' : '#a8d8ff', kind: 'water', drag: 0.4, h0: 4, vh: rand(70, 105), fall: 90 });
      }
    }
    if (this.jets.length) this.jets = this.jets.filter((j) => j.t > 0 && !j.p.alive);
    // once you are well away the council has been round: everything is standing again
    if ((this.t += dt) < 0.6) return;
    this.t = 0;
    const q = g.player.pos;
    for (let i = this.down.length - 1; i >= 0; i--) {
      const p = this.down[i];
      if (g.time - p.at > 12 && Math.hypot(p.x - q.x, p.z - q.y) > 1700) this.restore(p, g, i);
    }
  }
  restore(p, g, i) {
    p.alive = true;
    this.show(p, g, true);
    this.down.splice(i, 1);
    this.debris = this.debris.filter((d) => d.p !== p);
  }
  reset(g) {
    for (let i = this.down.length - 1; i >= 0; i--) this.restore(this.down[i], g, i);
    this.debris.length = 0; this.jets.length = 0;
  }
  // fallen pieces and the stubs they leave, added to the moving geometry
  draw(D, seen) {
    for (const d of this.debris) {
      if (!seen(d.p.x, d.p.z, 1600)) continue;
      D.reserve(d.n); D.f.set(d.cur, D.n * LIT); D.n += d.n;
    }
    for (const p of this.down) {
      const st = p.spec.stump;
      if (st && seen(p.x, p.z, 900)) cylL(D, XF_ID, p.x, 2.5, p.z, st[0], st[0] * 0.85, st[1], 5, st[2], PROP, 1);
    }
  }
}
