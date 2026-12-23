
/* ---------------------------- STATIC CITY MESH (chunked) ---------------------------- */
const CHUNK = 1000, NCH = Math.ceil(WORLD_SIZE / CHUNK);
const WX1 = WORLD_SIZE - 150, WI1 = WORLD_SIZE - 330;
const COL = {
  asphalt: [0.11, 0.125, 0.19], hwy: [0.085, 0.095, 0.15], plate: [0.2, 0.23, 0.34], curb: [0.3, 0.34, 0.48],
  white: [0.8, 0.83, 0.92], yellow: [0.95, 0.72, 0.1], water: [0.02, 0.17, 0.27]
};
function bldHash(b) { return (((Math.floor(b.x) * 73856093) ^ (Math.floor(b.y) * 19349663)) >>> 0) % 997 / 1000; }


/* ---- polygon / prism helpers for organic building shapes ---- */
function polyRoundRect(x0, z0, x1, z1, r, seg) {
  r = Math.max(0.5, Math.min(r, (x1 - x0) / 2 - 0.5, (z1 - z0) / 2 - 0.5));
  const P = [], cs = [[x1 - r, z0 + r, -Math.PI / 2], [x1 - r, z1 - r, 0], [x0 + r, z1 - r, Math.PI / 2], [x0 + r, z0 + r, Math.PI]];
  for (const c of cs) for (let k = 0; k <= seg; k++) { const a = c[2] + k / seg * Math.PI / 2; P.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]); }
  return P;
}
function polySuper(cx, cz, rx, rz, n, segs) {
  const P = [];
  for (let i = 0; i < segs; i++) {
    const a = i / segs * 6.2832, ca = Math.cos(a), sa = Math.sin(a);
    P.push([cx + rx * Math.sign(ca) * Math.pow(Math.abs(ca), 2 / n), cz + rz * Math.sign(sa) * Math.pow(Math.abs(sa), 2 / n)]);
  }
  return P;
}
function polyCentroid(P) { let x = 0, z = 0; for (const p of P) { x += p[0]; z += p[1]; } return [x / P.length, z / P.length]; }
function polyScale(P, cx, cz, s) { return P.map((p) => [cx + (p[0] - cx) * s, cz + (p[1] - cz) * s]); }
// extruded convex polygon with optional taper / slanted top; smooth-shaded; window UVs run around the perimeter
function prismL(B, P, y0, y1, col, mm, roofC, o) {
  o = o || {};
  const n = P.length, c = polyCentroid(P), sc = o.taper === undefined ? 1 : o.taper, g0 = 2, sx = o.sx || 0, sz = o.sz || 0;
  const wm = o.wallMat !== undefined ? o.wallMat : mm;
  const topY = (x, z) => y1 + sx * (x - c[0]) + sz * (z - c[1]);
  const T = P.map((p) => { const x = c[0] + (p[0] - c[0]) * sc, z = c[1] + (p[1] - c[1]) * sc; return [x, topY(x, z), z]; });
  const fn = [], us = [];
  let cum = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = P[i][0], az = P[i][1], bx = P[j][0], bz = P[j][1];
    const ex = bx - ax, ez = bz - az, vx = T[i][0] - ax, vy = T[i][1] - y0, vz = T[i][2] - az;
    let nx = -ez * vy, ny = ez * vx - ex * vz, nz = ex * vy;
    const mx = (ax + bx) / 2 - c[0], mz = (az + bz) / 2 - c[1];
    if (nx * mx + nz * mz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const l = Math.hypot(nx, ny, nz) || 1;
    fn.push([nx / l, ny / l, nz / l]); us.push(cum); cum += Math.hypot(ex, ez);
  }
  us.push(cum);
  const smooth = o.smooth !== false;
  const vn = (i) => { if (!smooth) return fn[i]; const a = fn[(i - 1 + n) % n], b = fn[i], x = a[0] + b[0], y = a[1] + b[1], z = a[2] + b[2], l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ni = smooth ? vn(i) : fn[i], nj = smooth ? vn(j) : fn[i];
    const v0 = y0 - g0, ti = T[i][1] - g0, tj = T[j][1] - g0;
    pushL(B, P[i][0], y0, P[i][1], ni[0], ni[1], ni[2], col, wm, us[i], v0);
    pushL(B, P[j][0], y0, P[j][1], nj[0], nj[1], nj[2], col, wm, us[i + 1], v0);
    pushL(B, T[j][0], T[j][1], T[j][2], nj[0], nj[1], nj[2], col, wm, us[i + 1], tj);
    pushL(B, P[i][0], y0, P[i][1], ni[0], ni[1], ni[2], col, wm, us[i], v0);
    pushL(B, T[j][0], T[j][1], T[j][2], nj[0], nj[1], nj[2], col, wm, us[i + 1], tj);
    pushL(B, T[i][0], T[i][1], T[i][2], ni[0], ni[1], ni[2], col, wm, us[i], ti);
  }
  if (!o.noRoof) {
    const rl = Math.hypot(sx, 1, sz), rn = [-sx / rl, 1 / rl, -sz / rl], ry = topY(c[0], c[1]), rm = o.roofMat !== undefined ? o.roofMat : 9;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      pushL(B, c[0], ry, c[1], rn[0], rn[1], rn[2], roofC, rm); pushL(B, T[i][0], T[i][1], T[i][2], rn[0], rn[1], rn[2], roofC, rm); pushL(B, T[j][0], T[j][1], T[j][2], rn[0], rn[1], rn[2], roofC, rm);
    }
  }
  return { T, c, topY };
}
// glowing band hugging a polygon outline
function ringStrip(B, P, y, h, col, off) {
  const c = polyCentroid(P), n = P.length;
  const Q = P.map((p) => { const dx = p[0] - c[0], dz = p[1] - c[1], d = Math.hypot(dx, dz) || 1; return [p[0] + dx / d * off, p[1] + dz / d * off]; });
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    quadL(B, [Q[i][0], y, Q[i][1]], [Q[j][0], y, Q[j][1]], [Q[j][0], y + h, Q[j][1]], [Q[i][0], y + h, Q[i][1]], [0, 0, 1], col, 2);
  }
}

class CityMesh {
  constructor(world) {
    this.world = world;
    this.chunks = [];
    for (let i = 0; i < NCH * NCH; i++) this.chunks.push(new MeshBuf(LIT, 2048));
    this.lampHeads = []; this.signGlows = []; this.lanternGlows = []; this.signalPos = [];
    this.life = Array.from({ length: NCH * NCH }, () => []);
    this.props = world.props = new Breakables();
    this.build();
  }
  buf(cx, cz) { return this.chunks[clamp(cz, 0, NCH - 1) * NCH + clamp(cx, 0, NCH - 1)]; }
  bufAt(x, z) { return this.buf(Math.floor(x / CHUNK), Math.floor(z / CHUNK)); }

  gRect(x0, z0, x1, z1, y, c, m) {
    const i0 = clamp(Math.floor(x0 / CHUNK), 0, NCH - 1), i1 = clamp(Math.floor((x1 - 0.001) / CHUNK), 0, NCH - 1);
    const j0 = clamp(Math.floor(z0 / CHUNK), 0, NCH - 1), j1 = clamp(Math.floor((z1 - 0.001) / CHUNK), 0, NCH - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const ax = Math.max(x0, i === 0 ? -1e9 : i * CHUNK), bx = Math.min(x1, i === NCH - 1 ? 1e9 : (i + 1) * CHUNK);
      const az = Math.max(z0, j === 0 ? -1e9 : j * CHUNK), bz = Math.min(z1, j === NCH - 1 ? 1e9 : (j + 1) * CHUNK);
      if (ax >= bx || az >= bz) continue;
      quadL(this.buf(i, j), [ax, y, az], [ax, y, bz], [bx, y, bz], [bx, y, az], [0, 1, 0], c, m);
    }
  }
  // vertical face at constant x (spanning z0..z1) or constant z
  wallX(x, z0, z1, y0, y1, nx, c, m) {
    const i = Math.floor(x / CHUNK), j0 = clamp(Math.floor(z0 / CHUNK), 0, NCH - 1), j1 = clamp(Math.floor((z1 - 0.001) / CHUNK), 0, NCH - 1);
    for (let j = j0; j <= j1; j++) {
      const az = Math.max(z0, j === 0 ? -1e9 : j * CHUNK), bz = Math.min(z1, j === NCH - 1 ? 1e9 : (j + 1) * CHUNK);
      if (az >= bz) continue;
      quadL(this.buf(i, j), [x, y0, az], [x, y0, bz], [x, y1, bz], [x, y1, az], [nx, 0, 0], c, m);
    }
  }
  wallZ(z, x0, x1, y0, y1, nz, c, m) {
    const j = Math.floor(z / CHUNK), i0 = clamp(Math.floor(x0 / CHUNK), 0, NCH - 1), i1 = clamp(Math.floor((x1 - 0.001) / CHUNK), 0, NCH - 1);
    for (let i = i0; i <= i1; i++) {
      const ax = Math.max(x0, i === 0 ? -1e9 : i * CHUNK), bx = Math.min(x1, i === NCH - 1 ? 1e9 : (i + 1) * CHUNK);
      if (ax >= bx) continue;
      quadL(this.buf(i, j), [ax, y0, z], [bx, y0, z], [bx, y1, z], [ax, y1, z], [0, 0, nz], c, m);
    }
  }
  // axis-aligned building volume with window-shader walls (uv = world along-wall, height above street)
  tower(B, x0, z0, x1, z1, y0, y1, col, roof, mm) {
    const g0 = 2;
    quadL(B, [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], roof, 9);
    quadL(B, [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], col, mm, [[x0, y0 - g0], [x1, y0 - g0], [x1, y1 - g0], [x0, y1 - g0]]);
    quadL(B, [x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1], [0, 0, 1], col, mm, [[x1, y0 - g0], [x0, y0 - g0], [x0, y1 - g0], [x1, y1 - g0]]);
    quadL(B, [x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [-1, 0, 0], col, mm, [[z1, y0 - g0], [z0, y0 - g0], [z0, y1 - g0], [z1, y1 - g0]]);
    quadL(B, [x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0], col, mm, [[z0, y0 - g0], [z1, y0 - g0], [z1, y1 - g0], [z0, y1 - g0]]);
  }
  rim(B, x0, z0, x1, z1, y, c, t, hh) { // emissive perimeter trim
    const I = XF_ID, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
    boxL(B, I, cx, y, z0 + t / 2, hx, hh, t / 2, c, 2, true); boxL(B, I, cx, y, z1 - t / 2, hx, hh, t / 2, c, 2, true);
    boxL(B, I, x0 + t / 2, y, cz, t / 2, hh, hz, c, 2, true); boxL(B, I, x1 - t / 2, y, cz, t / 2, hh, hz, c, 2, true);
  }

  addBuilding(b) {
    const B = this.bufAt(b.cx, b.cy), I = XF_ID, x0 = b.x, z0 = b.y, x1 = b.x + b.w, z1 = b.y + b.h, gy = 2;
    const trim = hexRgb(b.trim);
    if (b.container) {
      const col = scaleC(hexRgb(b.wall), 0.85), hgt = b.height;
      boxL(B, I, (x0 + x1) / 2, gy + hgt / 2, (z0 + z1) / 2, b.w / 2, hgt / 2, b.h / 2, col, 0, true);
      const long = b.w > b.h;
      for (let i = 1; i < 7; i++) {
        const t = i / 7;
        if (long) { boxL(B, I, x0 + b.w * t, gy + hgt / 2, z0 - 0.3, 0.7, hgt / 2 - 1, 0.3, scaleC(col, 0.6), 0, true); boxL(B, I, x0 + b.w * t, gy + hgt / 2, z1 + 0.3, 0.7, hgt / 2 - 1, 0.3, scaleC(col, 0.6), 0, true); }
        else { boxL(B, I, x0 - 0.3, gy + hgt / 2, z0 + b.h * t, 0.3, hgt / 2 - 1, 0.7, scaleC(col, 0.6), 0, true); boxL(B, I, x1 + 0.3, gy + hgt / 2, z0 + b.h * t, 0.3, hgt / 2 - 1, 0.7, scaleC(col, 0.6), 0, true); }
      }
      this.rim(B, x0, z0, x1, z1, gy + hgt + 0.4, [1, 0.75, 0.1], 1, 0.4);
      return;
    }
    if (b.safehouse) {
      const P = polyRoundRect(x0, z0, x1, z1, 8, 3);
      prismL(B, P, gy, gy + 40, [0.08, 0.2, 0.18], 1, [0.05, 0.14, 0.12], { wallMat: 1, roofMat: 1 });
      prismL(B, polyScale(P, b.cx, b.cy, 1.04), gy + 40, gy + 43, [0.05, 0.14, 0.12], 1, [0.05, 0.14, 0.12], { wallMat: 1, roofMat: 1, taper: 1.02 });
      ringStrip(B, polyScale(P, b.cx, b.cy, 1.04), gy + 43, 1.4, [0, 1, 0.53], 0.5);
      boxL(B, I, (x0 + x1) / 2, gy + 11, z1 + 0.5, 7, 11, 0.4, [0, 1, 0.53], 2);
      boxL(B, I, x0 + 12, gy + 24, z1 + 0.4, 9, 6, 0.3, [0.2, 0.9, 0.8], 2); boxL(B, I, x1 - 12, gy + 24, z1 + 0.4, 9, 6, 0.3, [0.2, 0.9, 0.8], 2);
      boxL(B, I, x1 - 8, gy + 52, z0 + 8, 0.5, 10, 0.5, [0.7, 0.8, 0.9], 1);
      this.signGlows.push([(x0 + x1) / 2, gy + 14, z1 + 3, 0, 1, 0.53, 70, 0.5]);
      return;
    }
    const seed = bldHash(b), rnd = mulberry32(Math.floor(seed * 1e6) + 11);
    const mm = 6 + seed, mmk = (k) => 6 + ((seed * 1000 + k * 37) % 997) / 1000;
    const H = b.height * 1.75 + 14, minWH = Math.min(b.w, b.h), d = b.district, cx = b.cx, cz = b.cy;
    const wallC = liftC(hexRgb(b.wall), 2.3, 0.05), roofC = liftC(hexRgb(b.roof), 2.1, 0.06);
    const rr = (ins, r, seg) => polyRoundRect(x0 + ins, z0 + ins, x1 - ins, z1 - ins, r, seg);
    const brighten = (k) => [Math.min(1, wallC[0] * k), Math.min(1, wallC[1] * k), Math.min(1, wallC[2] * k)];
    let top = { x0: x0 + 8, z0: z0 + 8, x1: x1 - 8, z1: z1 - 8, y: gy + H, flat: true };
    const tall = H > 250 && b.w > 150, mid = H > 120 && minWH > 120, roll = rnd();
    let type;
    if (b.heli) type = 'slab';
    else if (d === DISTRICTS.MARKET) type = roll < 0.65 ? 'pagoda' : 'lowrise';
    else if (d === DISTRICTS.HARBOR || d === DISTRICTS.AIR) type = 'warehouse';
    else if (d === DISTRICTS.FORT) type = b.w <= 60 ? 'tower' : 'warehouse';
    else if (d === DISTRICTS.SLUMS) type = roll < 0.7 ? 'lowrise' : 'wedge';
    else if (tall) type = roll < 0.26 ? 'slab' : roll < 0.5 ? 'round' : roll < 0.75 ? 'wedge' : 'ziggurat';
    else if (mid) type = roll < 0.34 ? 'slab' : roll < 0.62 ? 'round' : 'wedge';
    else type = roll < 0.5 ? 'lowrise' : 'wedge';
    const spire = (y, h) => { cylL(B, I, cx, y, cz, 1.3, 0.25, h, 5, [0.7, 0.75, 0.85], 1, 1); this.signGlows.push([cx, y + h, cz, 1, 0.1, 0.2, 60, 0.9]); };
    if (type === 'slab') {
      const ins1 = minWH * 0.09, ins2 = ins1 * 2.4;
      if (H > 200 && minWH > 140) {
        const yp = gy + H * 0.3, yt = gy + H * 0.88, yc = gy + H;
        prismL(B, rr(0, 12, 3), gy, yp, wallC, mmk(1), roofC);
        ringStrip(B, rr(0, 12, 3), yp - 1.6, 1.8, trim, 0.7);
        prismL(B, rr(ins1, 16, 3), yp, yt, brighten(1.05), mmk(2), roofC, { taper: 0.93 });
        ringStrip(B, polyScale(rr(ins1, 16, 3), cx, cz, 0.93), yt - 1.6, 1.6, trim, 0.7);
        prismL(B, polyScale(rr(ins2, 18, 2), cx, cz, 0.93), yt, yc, brighten(0.92), mmk(3), roofC, { taper: 0.8 });
        for (const [px, pz] of [[x0 + ins1 + 6, z0 + ins1 + 6], [x1 - ins1 - 6, z0 + ins1 + 6], [x0 + ins1 + 6, z1 - ins1 - 6], [x1 - ins1 - 6, z1 - ins1 - 6]]) boxL(B, I, cx + (px - cx) * 0.97, (yp + yt) / 2, cz + (pz - cz) * 0.97, 0.9, (yt - yp) / 2, 0.9, trim, 2, true);
        spire(yc, 30 + rnd() * 30);
        top = { x0: x0 + ins2 + 14, z0: z0 + ins2 + 14, x1: x1 - ins2 - 14, z1: z1 - ins2 - 14, y: yc, flat: true };
      } else {
        const yc = gy + H;
        prismL(B, rr(0, 14, 3), gy, yc, wallC, mm, roofC, { taper: 0.95 });
        ringStrip(B, polyScale(rr(0, 14, 3), cx, cz, 0.95), yc - 1.6, 1.8, trim, 0.7);
        top = { x0: x0 + 18, z0: z0 + 18, x1: x1 - 18, z1: z1 - 18, y: yc, flat: true };
      }
    } else if (type === 'round') {
      const yp = gy + H * 0.26, yc = gy + H, ins = minWH * 0.08;
      prismL(B, rr(0, 14, 3), gy, yp, wallC, mmk(1), roofC);
      ringStrip(B, rr(0, 14, 3), yp - 1.6, 1.8, trim, 0.7);
      const Pt = polySuper(cx, cz, b.w / 2 - ins, b.h / 2 - ins, 3.2, 28);
      prismL(B, Pt, yp, yc, brighten(1.04), mmk(2), roofC, { taper: 0.9 });
      const nr = Math.max(3, Math.floor((yc - yp) / 46));
      for (let k = 1; k <= nr; k++) { const t = k / (nr + 1); ringStrip(B, polyScale(Pt, cx, cz, 1 - 0.1 * t), yp + (yc - yp) * t, 1.5, trim, 1.0); }
      const Pc = polyScale(Pt, cx, cz, 0.9);
      prismL(B, Pc, yc, yc + 6 + H * 0.05, [0.12, 0.14, 0.2], 1, [0.14, 0.17, 0.25], { taper: 0.4, wallMat: 1, roofMat: 1 });
      ringStrip(B, Pc, yc - 0.8, 1.8, trim, 0.8);
      spire(yc + 6 + H * 0.05, 24 + rnd() * 24);
      top = null;
    } else if (type === 'wedge') {
      const yp = gy + H * 0.12, ins = minWH * 0.05, rise = H * 0.34 * (0.7 + rnd() * 0.6);
      const alongX = b.w >= b.h, sgn = rnd() < 0.5 ? 1 : -1, half = (alongX ? b.w : b.h) / 2 - ins, sl = sgn * rise / (2 * half);
      prismL(B, rr(0, 12, 3), gy, yp, wallC, mmk(1), roofC);
      ringStrip(B, rr(0, 12, 3), yp - 1.6, 1.8, trim, 0.7);
      const yc = gy + H * 0.7;
      prismL(B, rr(ins, 18, 3), yp, yc, brighten(1.04), mmk(2), roofC, alongX ? { sx: sl } : { sz: sl });
      // glowing ridge on the high side
      const hx = alongX ? cx + sgn * half : cx, hz = alongX ? cz : cz + sgn * half;
      const hy = yc + sgn * sl * 0 + rise / 2;
      if (alongX) boxL(B, I, hx - sgn * 1.2, hy + 1, cz, 1.2, 1.2, (b.h - 2 * ins) / 2 - 12, trim, 2, true); else boxL(B, I, cx, hy + 1, hz - sgn * 1.2, (b.w - 2 * ins) / 2 - 12, 1.2, 1.2, trim, 2, true);
      top = null;
    } else if (type === 'ziggurat') {
      const n = tall ? 4 : 3, fr = [0.4, 0.27, 0.2, 0.13];
      let y = gy, ins = 0;
      for (let k = 0; k < n; k++) {
        const hk = H * fr[k], r = 14 - 2 * k, P = rr(ins, r, 3);
        prismL(B, P, y, y + hk, brighten(1 + 0.04 * k), mmk(k + 1), roofC, { taper: 0.97 });
        ringStrip(B, polyScale(P, cx, cz, 0.97), y + hk - 1.6, 1.6, trim, 0.7);
        if (k < n - 1) ringStrip(B, polyScale(rr(ins + 4, 10, 2), cx, cz, 1), y + hk + 0.3, 3.4, [0.04, 0.32, 0.14], 0);
        y += hk; ins += minWH * 0.1;
      }
      spire(y, 22 + rnd() * 20);
      top = null;
    } else if (type === 'pagoda') {
      const stories = clamp(Math.round(H / 55), 2, 4), hk = Math.min(52, H / stories), eave = 6;
      const roofRed = mixC([0.28, 0.04, 0.12], trim, 0.18);
      let y = gy, ins = 0;
      for (let k = 0; k < stories; k++) {
        const P = rr(ins, 6, 2), PE = rr(ins - eave, 10, 2);
        prismL(B, P, y, y + hk, wallC, mmk(k + 1), roofC);
        prismL(B, PE, y + hk, y + hk + 10, roofRed, 1, roofRed, { taper: 0.6, wallMat: 1, roofMat: 1 });
        ringStrip(B, PE, y + hk + 0.3, 1.5, trim, 0.7);
        y += hk + 10; ins += 12;
      }
      sphereL(B, XF_ID, cx, y + 3, cz, 3.2, 3.8, 3.2, 8, 6, trim, 2);
      this.signGlows.push([cx, y + 4, cz, trim[0], trim[1], trim[2], 70, 0.7]);
      top = null;
    } else if (type === 'lowrise') {
      const Hw = Math.min(H * 0.72, 92), pitch = Hw * 0.42, P = rr(0, 10, 3);
      const tile = mixC([0.16, 0.18, 0.24], trim, 0.22);
      prismL(B, P, gy, gy + Hw, wallC, mm, roofC);
      prismL(B, polyScale(rr(-2, 12, 3), cx, cz, 1), gy + Hw, gy + Hw + pitch, tile, 1, tile, { taper: 0.3, wallMat: 1, roofMat: 1 });
      ringStrip(B, rr(-2, 12, 3), gy + Hw + 0.3, 1.4, trim, 0.6);
      prismL(B, polyScale(P, cx, cz, 1.035), gy + 21, gy + 24.5, [0.07, 0.08, 0.12], 1, [0.07, 0.08, 0.12], { taper: 1.07, wallMat: 1, roofMat: 1 });
      ringStrip(B, polyScale(P, cx, cz, 1.07), gy + 21, 1.2, trim, 0.4);
      top = null;
    } else if (type === 'tower') {
      const Ht = Math.min(H, 280) * 0.6 + 30, P = rr(0, 6, 2), yb = gy + Ht;
      prismL(B, P, gy, yb, wallC, mm, roofC, { taper: 0.78 });
      prismL(B, polyScale(rr(-6, 8, 2), cx, cz, 1), yb, yb + 14, [0.12, 0.15, 0.1], 1, [0.16, 0.2, 0.13], { wallMat: 1, roofMat: 1 });
      boxL(B, I, cx, yb + 8, cz, 9, 2, 9, [1, 0.75, 0.2], 2);
      boxL(B, I, cx, yb + 24, cz, 0.6, 10, 0.6, [0.7, 0.75, 0.8], 1);
      this.signGlows.push([cx, yb + 10, cz, 1, 0.75, 0.2, 90, 0.8]);
      top = null;
    } else { // warehouse
      const Hw = Math.min(H, 128), P = rr(0, 6, 2), steel = [0.2, 0.24, 0.31];
      prismL(B, P, gy, gy + Hw * 0.78, wallC, mm, roofC);
      prismL(B, P, gy + Hw * 0.78, gy + Hw, steel, 1, steel, { taper: 0.6, wallMat: 1, roofMat: 1 });
      ringStrip(B, P, gy + Hw * 0.78 - 1.5, 1.6, trim, 0.6);
      for (let k = 0; k < 3; k++) cylL(B, I, cx + (k - 1) * b.w * 0.2, gy + Hw * 0.78 + 8, cz + (k - 1) * b.h * 0.1, 3.5, 3.5, 8, 6, [0.3, 0.34, 0.4], 1, 1);
      top = null;
    }
    if (type !== 'warehouse') ringStrip(B, rr(0, 12, 3), gy + 25, 1.8, scaleC(trim, 0.9), 0.7);
    // roof props on flat tops
    if (top && top.flat) {
      const tw = top.x1 - top.x0, th = top.z1 - top.z0;
      for (const p of b.props) {
        const px = top.x0 + 0.15 * tw + p.fx * tw * 0.7, pz = top.z0 + 0.15 * th + p.fy * th * 0.7, hx = Math.max(3, p.fw * tw * 0.7) / 2, hz = Math.max(3, p.fh * th * 0.7) / 2, hh = 3 + p.fw * 40;
        if (p.fw > 0.18) { cylL(B, I, px + hx, top.y, pz + hz, hx * 0.8, hx * 0.8, hh + 4, 7, [0.2, 0.17, 0.15], 1, 1); }
        else { boxL(B, I, px + hx, top.y + hh / 2, pz + hz, hx, hh / 2, hz, [0.16, 0.19, 0.27], 1, true); boxL(B, I, px + hx, top.y + hh + 0.3, pz + hz, hx * 0.6, 0.3, hz * 0.6, [0.08, 0.1, 0.15], 1, true); }
      }
    }
    if (b.heli && top) {
      const hx = (top.x0 + top.x1) / 2, hz = (top.z0 + top.z1) / 2, r = Math.min(top.x1 - top.x0, top.z1 - top.z0) * 0.5;
      const T = xfFrom(0, 0, 0, hx, top.y + 0.4, hz);
      cylL(B, T, 0, 0, 0, r, r, 0.8, 18, [0.1, 0.13, 0.2], 1, 1);
      for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832; boxL(B, xfFrom(-a, 0, 0, hx + Math.cos(a) * r * 0.9, top.y + 1.4, hz + Math.sin(a) * r * 0.9), 0, 0, 0, 2.6, 0.2, 0.7, [1, 1, 1], 2); }
      boxL(B, I, hx, top.y + 1.4, hz, 2, 0.2, r * 0.5, [1, 1, 1], 2); boxL(B, I, hx - r * 0.3, top.y + 1.4, hz, 2, 0.2, r * 0.5, [1, 1, 1], 2); boxL(B, I, hx - r * 0.15, top.y + 1.4, hz, r * 0.18, 0.2, 1.8, [1, 1, 1], 2);
    }
    if (b.sign) {
      const s = b.sign, col = hexRgb(s.color), horiz = s.side === 0 || s.side === 2;
      const len = Math.max(30, (horiz ? b.w : b.h) * s.len), hgt = 17, yy = gy + Math.min(H * 0.38, 70);
      let sx, sz, nx, nz;
      if (s.side === 0) { sx = x0 + b.w * s.t; sz = z0 - 1.6; nx = 0; nz = -1; }
      else if (s.side === 1) { sx = x1 + 1.6; sz = z0 + b.h * s.t; nx = 1; nz = 0; }
      else if (s.side === 2) { sx = x0 + b.w * s.t; sz = z1 + 1.6; nx = 0; nz = 1; }
      else { sx = x0 - 1.6; sz = z0 + b.h * s.t; nx = -1; nz = 0; }
      const yaw = Math.atan2(nz, nx), T = xfFrom(yaw, 0, 0, sx, yy, sz);
      boxL(B, T, 0, 0, 0, 0.9, hgt / 2 + 1.5, len / 2 + 1.5, [0.02, 0.025, 0.04], 0);
      const hu = len / 2, hv = hgt / 2;
      const wp = (lz, ly) => [T[2] * lz + T[1] * ly + T[9] + T[0] * 1, T[5] * lz + T[4] * ly + T[10] + T[3] * 1, T[8] * lz + T[7] * ly + T[11] + T[6] * 1];
      quadL(B, wp(-hu, -hv), wp(hu, -hv), wp(hu, hv), wp(-hu, hv), [nx, 0, nz], col, 8, [[0, 0], [len, 0], [len, hgt], [0, hgt]]);
      boxL(B, T, 1, 0, 0, 0.5, 0.45, len / 2 + 1.5, col, 2); boxL(B, T, 1, hgt / 2 + 1.1, 0, 0.5, 0.4, len / 2 + 1.5, col, 2); boxL(B, T, 1, -hgt / 2 - 1.1, 0, 0.5, 0.4, len / 2 + 1.5, col, 2);
      this.signGlows.push([sx + nx * 6, yy, sz + nz * 6, col[0], col[1], col[2], Math.min(120, len * 1.2), 0.4]);
    }
  }

  build() {
    const W = this.world, C = AVENUE_COORDS, I = XF_ID;
    const half = AVENUE_W / 2;
    // ---------- road surfaces ----------
    for (const c of C) {
      this.gRect(c - half, 150, c + half, WX1, 0, COL.asphalt, 4);
      this.gRect(150, c - half, WX1, c + half, 0, COL.asphalt, 4);
    }
    for (const h of W.highways) this.gRect(h.x, h.y, h.x + h.w, h.y + h.h, 0, COL.hwy, 4);
    // outside the ring
    for (const r of [[-600, -600, 150, WORLD_SIZE + 600], [WX1, -600, WORLD_SIZE + 600, WORLD_SIZE + 600], [150, -600, WX1, 150], [150, WX1, WX1, WORLD_SIZE + 600]]) this.gRect(r[0], r[1], r[2], r[3], -1, [0.02, 0.025, 0.04], 5);
    // ---------- lane markings & crosswalks ----------
    const segs = [[330, C[0] - half]];
    for (let i = 0; i < NAV - 1; i++) segs.push([C[i] + half, C[i + 1] - half]);
    segs.push([C[NAV - 1] + half, WI1]);
    for (const c of C) {
      for (const [a, bb] of segs) {
        for (const off of [-2.4, 2.4]) { this.gRect(c + off - 0.7, a, c + off + 0.7, bb, 0.3, COL.yellow, 4); this.gRect(a, c + off - 0.7, bb, c + off + 0.7, 0.3, COL.yellow, 4); }
        for (const off of [-25, 25]) for (let d = a + 4; d < bb - 22; d += 42) { this.gRect(c + off - 0.7, d, c + off + 0.7, d + 22, 0.3, COL.white, 4); this.gRect(d, c + off - 0.7, d + 22, c + off + 0.7, 0.3, COL.white, 4); }
      }
    }
    for (const cx of C) for (const cz of C) {
      for (let i = -44; i <= 44; i += 11) {
        this.gRect(cx + i, cz - 66, cx + i + 6, cz - 52, 0.3, COL.white, 4); this.gRect(cx + i, cz + 52, cx + i + 6, cz + 66, 0.3, COL.white, 4);
        this.gRect(cx - 66, cz + i, cx - 52, cz + i + 6, 0.3, COL.white, 4); this.gRect(cx + 52, cz + i, cx + 66, cz + i + 6, 0.3, COL.white, 4);
      }
    }
    // highway dashes + edge barriers
    const N = HIGHWAY_NEAR, F = HIGHWAY_FAR;
    for (const off of [-45, 45]) for (let d = 340; d < WI1 - 20; d += 46) {
      this.gRect(d, N + off - 0.8, d + 26, N + off + 0.8, 0.3, COL.white, 4); this.gRect(d, F + off - 0.8, d + 26, F + off + 0.8, 0.3, COL.white, 4);
      this.gRect(N + off - 0.8, d, N + off + 0.8, d + 26, 0.3, COL.white, 4); this.gRect(F + off - 0.8, d, F + off + 0.8, d + 26, 0.3, COL.white, 4);
    }
    for (const a of [N - 2, F + 2]) { this.gRect(a - 1, 340, a + 1, WI1 - 10, 0.3, COL.yellow, 4); this.gRect(340, a - 1, WI1 - 10, a + 1, 0.3, COL.yellow, 4); }
    for (let d = 150; d < WX1; d += 400) {
      const m = Math.min(400, WX1 - d);
      for (const e of [152, 328, WORLD_SIZE - 328, WORLD_SIZE - 152]) {
        const Bh = this.bufAt(d + m / 2, e), Bv = this.bufAt(e, d + m / 2);
        boxL(Bh, I, d + m / 2, 3, e, m / 2, 3, 2, [0.16, 0.18, 0.26], 5, true); boxL(Bh, I, d + m / 2, 6.3, e, m / 2, 0.35, 0.6, [1, 0.1, 0.55], 2, true);
        boxL(Bv, I, e, 3, d + m / 2, 2, 3, m / 2, [0.16, 0.18, 0.26], 5, true); boxL(Bv, I, e, 6.3, d + m / 2, 0.6, 0.35, m / 2, [1, 0.1, 0.55], 2, true);
      }
    }
    // world boundary skyline wall
    for (let d = -200; d < WORLD_SIZE + 200; d += 500) {
      const sd = (d * 13 % 97) / 100;
      for (const [x, z, hx, hz] of [[d + 250, -120, 250, 100], [d + 250, WORLD_SIZE + 120, 250, 100], [-120, d + 250, 100, 250], [WORLD_SIZE + 120, d + 250, 100, 250]]) {
        const hh = 90 + ((Math.abs(x * 3 + z * 7) % 70));
        const B = this.bufAt(clamp(x, 0, WORLD_SIZE - 1), clamp(z, 0, WORLD_SIZE - 1));
        this.tower(B, x - hx, z - hz, x + hx, z + hz, -1, hh, [0.05, 0.07, 0.12], [0.06, 0.08, 0.13], 6 + sd);
        this.rim(B, x - hx, z - hz, x + hx, z + hz, hh + 0.5, [0.0, 0.85, 1.0], 2, 0.8);
      }
    }
    // ---------- blocks: sidewalk plates, curbs, floors ----------
    const avEdges = [];
    for (const c of C) { avEdges.push(c - half, c + half); }
    const touches = (v, side) => avEdges.some((e) => Math.abs(e - v) < 1);
    const wCol = COL.plate, cCol = COL.curb;
    for (const blk of W.blocks) {
      const ex0 = touches(blk.x) ? 18 : 0, ex1 = touches(blk.x + blk.w) ? 18 : 0, ez0 = touches(blk.y) ? 18 : 0, ez1 = touches(blk.y + blk.h) ? 18 : 0;
      const px0 = blk.x - ex0, px1 = blk.x + blk.w + ex1, pz0 = blk.y - ez0, pz1 = blk.y + blk.h + ez1;
      const fl = blk.park ? [0.05, 0.2, 0.1] : mixC([0.13, 0.16, 0.25], hexRgb(DISTRICT_STYLE[blk.district].map), 0.32);
      if (blk.district === DISTRICTS.CANAL && px0 > 1500) {
        // split plate around the canal channel
        this.gRect(px0, pz0, px1, 5120, 2, wCol, 5); this.gRect(px0, 5280, px1, pz1, 2, wCol, 5);
        const fc = blk.park ? LIFE.grass : fl, fm = blk.park ? LEAF : 5;
        this.gRect(blk.x, blk.y, blk.x + blk.w, 5120, 2.5, fc, fm); this.gRect(blk.x, 5280, blk.x + blk.w, blk.y + blk.h, 2.5, fc, fm);
        this.wallZ(5120, px0 + 18, px1 - 18, -9, 2, 1, cCol, 5); this.wallZ(5280, px0 + 18, px1 - 18, -9, 2, -1, cCol, 5);
        this.wallZ(pz0, px0, px1, 0, 2, -1, cCol, 5); this.wallZ(pz1, px0, px1, 0, 2, 1, cCol, 5);
        this.wallX(px0, pz0, 5120, 0, 2, -1, cCol, 5); this.wallX(px1, pz0, 5120, 0, 2, 1, cCol, 5);
        this.wallX(px0, 5280, pz1, 0, 2, -1, cCol, 5); this.wallX(px1, 5280, pz1, 0, 2, 1, cCol, 5);
        // glowing waterfront lip
        const Bw = this.bufAt((px0 + px1) / 2, 5120);
        boxL(Bw, I, (px0 + px1) / 2, 2.4, 5119, (px1 - px0) / 2 - 18, 0.35, 0.5, [0, 0.9, 1], 2, true); boxL(Bw, I, (px0 + px1) / 2, 2.4, 5281, (px1 - px0) / 2 - 18, 0.35, 0.5, [0.8, 0.2, 1], 2, true);
      } else {
        this.gRect(px0, pz0, px1, pz1, 2, wCol, 5);
        this.gRect(blk.x, blk.y, blk.x + blk.w, blk.y + blk.h, 2.5, blk.park ? LIFE.grass : fl, blk.park ? LEAF : 5);
        this.wallZ(pz0, px0, px1, 0, 2, -1, cCol, 5); this.wallZ(pz1, px0, px1, 0, 2, 1, cCol, 5);
        this.wallX(px0, pz0, pz1, 0, 2, -1, cCol, 5); this.wallX(px1, pz0, pz1, 0, 2, 1, cCol, 5);
      }
      if (blk.plaza) {
        for (let i = 40; i < blk.w; i += 40) { this.gRect(blk.x + i - 0.5, blk.y, blk.x + i + 0.5, blk.y + blk.h, 2.7, [0.2, 0.26, 0.4], 5); this.gRect(blk.x, blk.y + i - 0.5, blk.x + blk.w, blk.y + i + 0.5, 2.7, [0.2, 0.26, 0.4], 5); }
      }
    }
    for (const a of W.alleys) {
      this.gRect(a.x, a.y, a.x + a.w, a.y + a.h, 2.9, [0.17, 0.2, 0.32], 4);
      const col = a.district === DISTRICTS.MARKET ? [1, 0.1, 0.5] : [0, 0.9, 1];
      if (a.vertical) { this.gRect(a.x + 1, a.y, a.x + 3, a.y + a.h, 3.1, col, 2); this.gRect(a.x + a.w - 3, a.y, a.x + a.w - 1, a.y + a.h, 3.1, col, 2); for (let d = a.y + 12; d < a.y + a.h - 8; d += 30) this.gRect(a.x + a.w / 2 - 0.8, d, a.x + a.w / 2 + 0.8, d + 12, 3.1, scaleC(col, 0.55), 2); }
      else { this.gRect(a.x, a.y + 1, a.x + a.w, a.y + 3, 3.1, col, 2); this.gRect(a.x, a.y + a.h - 3, a.x + a.w, a.y + a.h - 1, 3.1, col, 2); for (let d = a.x + 12; d < a.x + a.w - 8; d += 30) this.gRect(d, a.y + a.h / 2 - 0.8, d + 12, a.y + a.h / 2 + 0.8, 3.1, scaleC(col, 0.55), 2); }
    }
    // ---------- canal ----------
    for (const w of W.waterZones) this.gRect(w.x, w.y, w.x + w.w, w.y + w.h, -9, COL.water, 7);
    for (const br of W.bridges) {
      const B = this.bufAt(br.x + br.w / 2, br.y + br.h / 2);
      this.wallX(br.x, br.y, br.y + br.h, -9, 0, -1, [0.08, 0.1, 0.16], 5); this.wallX(br.x + br.w, br.y, br.y + br.h, -9, 0, 1, [0.08, 0.1, 0.16], 5);
      for (const x of [br.x + 1, br.x + br.w - 1]) { boxL(B, I, x, 3, br.y + br.h / 2, 1.2, 3, br.h / 2, [0.12, 0.15, 0.22], 5, true); boxL(B, I, x, 6.4, br.y + br.h / 2, 0.5, 0.4, br.h / 2, [0, 0.95, 1], 2, true); }
      for (const dz of [br.y + 20, br.y + br.h - 20]) for (const xx of [br.x - 2, br.x + br.w + 2]) boxL(B, I, xx, 12, dz, 1, 12, 1, [0.12, 0.15, 0.22], 5, true);
      for (let k = 0; k < 4; k++) { boxL(B, I, br.x + br.w / 2, 6, br.y + 12 + k * 46, 55, 0.6, 0.7, [0, 0.9, 1], 2, true); }
    }
    for (const l of W.ladders) { const B = this.bufAt(l.x, l.y); boxL(B, I, l.x, 0, l.y, 3.5, 3, 0.5, [0.55, 0.62, 0.72], 1, true); }
    // ---------- buildings ----------
    for (const b of W.buildings) this.addBuilding(b);
    this.streetLife();
    // ---------- bollards ----------
    for (const b of W.bollards) {
      const B = this.bufAt(b.x, b.y), cx = b.x + 5, cz = b.y + 5;
      cylL(B, XF_ID, cx, 2.5, cz, 4.6, 4.2, 10, 6, [0.22, 0.2, 0.18], 1, 1);
      cylL(B, XF_ID, cx, 12.4, cz, 4.4, 4.4, 1.6, 6, [1, 0.72, 0.1], 2, 1);
    }
    // ---------- street lamps & signals ----------
    for (const l of W.lamps) {
      const B = this.bufAt(l.x, l.y);
      let nx = -1, nz = -1, bdx = 1e9, bdz = 1e9, cxn = 0, czn = 0;
      for (const c of C) { if (Math.abs(l.x - c) < bdx) { bdx = Math.abs(l.x - c); cxn = c; } if (Math.abs(l.y - c) < bdz) { bdz = Math.abs(l.y - c); czn = c; } }
      let dx = bdx < 100 ? cxn - l.x : 0, dz = bdz < 100 ? czn - l.y : 0;
      const dl = Math.hypot(dx, dz);
      if (dl < 1) continue;
      dx /= dl; dz /= dl;
      const cross = bdx < 100 && bdz < 100, yaw = Math.atan2(dz, dx), at = B.n;
      const post = (M) => {
        cylL(M, XF_ID, l.x, 2, l.y, 1.8, 1.2, 48, 6, [0.1, 0.12, 0.18], 1, 1);
        boxL(M, xfFrom(yaw, 0, 0, l.x + dx * 11, 49, l.y + dz * 11), 0, 0, 0, 12, 0.8, 0.8, [0.1, 0.12, 0.18], 1);
        boxL(M, xfFrom(yaw, 0, 0, l.x + dx * 22, 48.3, l.y + dz * 22), 0, 0, 0, 7, 0.9, 2.4, [1, 0.92, 0.75], 2);
        if (cross) boxL(M, XF_ID, l.x - dx * 2.2, 34, l.y - dz * 2.2, 1.7, 5, 1.7, [0.03, 0.03, 0.04], 1);
      };
      post(B);
      const warm = this.lampHeads.length % 3 !== 0;
      const head = [l.x + dx * 22, 47.5, l.y + dz * 22, warm ? 1 : 0.35, warm ? 0.8 : 0.95, warm ? 0.55 : 1];
      this.lampHeads.push(head);
      let sig = null;
      if (cross) { sig = [l.x - dx * 4.2, 35, l.y - dz * 4.2, Math.abs(l.x - cxn) > 0 && ((l.x < cxn) === (l.y < czn)) ? 1 : 0]; this.signalPos.push(sig); }
      this.props.add('lamp', l.x, l.y, { mesh: 'static', k: this.chunks.indexOf(B), range: [at, B.n - at], draw: post, lamp: l, head, sig });
    }
    // ---------- pads, kiosks, gantries, ramps ----------
    for (const p of W.chopShops) {
      const B = this.bufAt(p.x, p.y);
      boxL(B, I, p.x, 3.2, p.y, 85, 0.7, 85, [0.13, 0.05, 0.17], 5, true); boxL(B, I, p.x, 3.95, p.y, 62, 0.05, 62, [0.06, 0.02, 0.08], 5, true);
      for (const [cx, cz, hx, hz] of [[p.x, p.y - 84, 85, 1], [p.x, p.y + 84, 85, 1], [p.x - 84, p.y, 1, 85], [p.x + 84, p.y, 1, 85]]) boxL(B, I, cx, 4, cz, hx, 0.4, hz, [1, 0.1, 0.6], 2, true);
      for (const sx of [-1, 1]) { boxL(B, I, p.x + sx * 94, 28, p.y - 94, 3, 28, 3, [0.08, 0.06, 0.12], 1, true); boxL(B, I, p.x + sx * 94, 56, p.y - 94, 4, 1, 4, [1, 0.1, 0.6], 2); }
      boxL(B, I, p.x, 54, p.y - 94, 94, 3, 3.5, [0.08, 0.06, 0.12], 1);
      quadL(B, [p.x - 80, 40, p.y - 97.6], [p.x + 80, 40, p.y - 97.6], [p.x + 80, 52, p.y - 97.6], [p.x - 80, 52, p.y - 97.6], [0, 0, -1], [1, 0.25, 0.7], 8, [[0, 0], [160, 0], [160, 12], [0, 12]]);
      boxL(B, I, p.x, 39, p.y - 95, 82, 0.5, 2.2, [1, 0.2, 0.65], 2);
      this.signGlows.push([p.x, 46, p.y - 100, 1, 0.15, 0.6, 130, 0.6]);
    }
    for (const p of W.blackMarkets) {
      const B = this.bufAt(p.x, p.y);
      cylL(B, XF_ID, p.x, 2.5, p.y, 73, 72, 0.8, 24, [0.1, 0.06, 0.18], 5, 1);
      for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832; boxL(B, xfFrom(-a, 0, 0, p.x + Math.cos(a) * 71, 3.6, p.y + Math.sin(a) * 71), 0, 0, 0, 4.4, 0.35, 0.9, [0.7, 0.15, 1], 2); }
      const kz = p.y - 92;
      boxL(B, I, p.x, 17, kz, 34, 15, 11, [0.07, 0.05, 0.13], 1, true);
      boxL(B, I, p.x, 33, kz + 2, 40, 1.2, 15, [0.05, 0.04, 0.1], 1);
      boxL(B, I, p.x, 19, kz + 11.4, 30, 8, 0.4, [0.55, 0.2, 1], 2); boxL(B, I, p.x, 33.8, kz + 17, 40, 0.5, 0.5, [0.7, 0.2, 1], 2);
      for (const sx of [-34, 34]) boxL(B, I, p.x + sx, 17, kz, 0.5, 15, 11, [0.7, 0.2, 1], 2);
      quadL(B, [p.x - 34, 36, kz + 17.2], [p.x + 34, 36, kz + 17.2], [p.x + 34, 47, kz + 17.2], [p.x - 34, 47, kz + 17.2], [0, 0, 1], [0.72, 0.25, 1], 8, [[0, 0], [68, 0], [68, 11], [0, 11]]);
      this.signGlows.push([p.x, 42, kz + 20, 0.7, 0.2, 1, 120, 0.55]);
    }
    for (const p of W.safehouses) {
      const B = this.bufAt(p.x, p.y);
      cylL(B, XF_ID, p.x, 2.5, p.y, 94, 93, 0.6, 28, [0.05, 0.14, 0.12], 5, 1);
      for (let i = 0; i < 28; i++) { const a = i / 28 * 6.2832; boxL(B, xfFrom(-a, 0, 0, p.x + Math.cos(a) * 92, 3.4, p.y + Math.sin(a) * 92), 0, 0, 0, 4.6, 0.3, 0.9, [0, 1, 0.5], 2); }
    }
    for (const r of W.ramps) {
      const B = this.bufAt(r.x + r.w / 2, r.y + r.h / 2), Hh = 15, horiz = r.w > r.h;
      const x0 = r.x, x1 = r.x + r.w, z0 = r.y, z1 = r.y + r.h;
      const high = horiz ? (r.dir === 0 ? 1 : -1) : (r.dir > 0 ? 1 : -1);
      let a, bb, c, d, lowA, lowB, hiA, hiB;
      if (horiz) { const xl = high > 0 ? x0 : x1, xh = high > 0 ? x1 : x0; a = [xl, 0.2, z0]; bb = [xl, 0.2, z1]; c = [xh, Hh, z1]; d = [xh, Hh, z0]; hiA = [xh, Hh, z0]; hiB = [xh, Hh, z1]; lowA = [xh, 0, z0]; lowB = [xh, 0, z1]; }
      else { const zl = high > 0 ? z0 : z1, zh = high > 0 ? z1 : z0; a = [x0, 0.2, zl]; bb = [x1, 0.2, zl]; c = [x1, Hh, zh]; d = [x0, Hh, zh]; hiA = [x0, Hh, zh]; hiB = [x1, Hh, zh]; lowA = [x0, 0, zh]; lowB = [x1, 0, zh]; }
      const nrm = horiz ? [-high * 0.3, 0.95, 0] : [0, 0.95, -high * 0.3];
      quadL(B, a, bb, c, d, nrm, [0.2, 0.17, 0.08], 4);
      quadL(B, lowA, lowB, hiB, hiA, horiz ? [high, 0, 0] : [0, 0, high], [0.14, 0.12, 0.06], 5);
      // glowing chevron stripes and edges
      for (let k = 0; k < 5; k++) {
        const t = (k + 0.5) / 5;
        const lerp3 = (p, q, tt) => [p[0] + (q[0] - p[0]) * tt, p[1] + (q[1] - p[1]) * tt + 0.45, p[2] + (q[2] - p[2]) * tt];
        const p0 = lerp3(a, d, t), p1 = lerp3(bb, c, t), p2 = lerp3(bb, c, t + 0.07), p3 = lerp3(a, d, t + 0.07);
        quadL(B, p0, p1, p2, p3, nrm, [1, 0.8, 0.15], 2);
      }
      for (const [s, e] of [[a, d], [bb, c]]) {
        const sx = s[0], sz = s[2], ex = e[0], ez = e[2];
        quadL(B, [sx, s[1] + 0.6, sz], [ex, e[1] + 0.6, ez], [ex + (horiz ? 0 : (sx < x0 + 1 ? 2.5 : -2.5)), e[1] + 0.6, ez + (horiz ? (sz < z0 + 1 ? 2.5 : -2.5) : 0)], [sx + (horiz ? 0 : (sx < x0 + 1 ? 2.5 : -2.5)), s[1] + 0.6, sz + (horiz ? (sz < z0 + 1 ? 2.5 : -2.5) : 0)], nrm, [1, 0.5, 0.05], 2);
      }
    }
    // park tree lanterns (the trees themselves are part of the street life)
    for (const t of W.trees) {
      if (!t.glow) continue;
      const B = this.bufAt(t.x, t.y), sc = t.s;
      for (let k = 0; k < 3; k++) { const a = k * 2.1 + t.hue * 6, lx = t.x + Math.cos(a) * 11 * sc, lz = t.y + Math.sin(a) * 11 * sc, ly = 2.5 + (24 + k * 4) * sc; boxL(B, XF_ID, lx, ly, lz, 0.9, 0.9, 0.9, [1, 0.8, 0.45], 2); this.lanternGlows.push([lx, ly, lz, 1, 0.75, 0.4]); }
    }
    // runways
    for (const r of W.runways) {
      this.gRect(r.x, r.y, r.x + r.w, r.y + r.h, 2.7, [0.06, 0.07, 0.1], 4);
      for (let d = r.x + 20; d < r.x + r.w - 40; d += 60) this.gRect(d, r.y + r.h / 2 - 1.2, d + 30, r.y + r.h / 2 + 1.2, 2.9, COL.white, 4);
      for (let d = r.x + 20; d < r.x + r.w; d += 56) { const Br = this.bufAt(d, r.y); boxL(Br, XF_ID, d, 3.4, r.y + 3, 1.2, 0.5, 1.2, [0.2, 0.9, 1], 2); boxL(Br, XF_ID, d, 3.4, r.y + r.h - 3, 1.2, 0.5, 1.2, [1, 0.7, 0.1], 2); }
      for (let k = 0; k < 6; k++) this.gRect(r.x + 14, r.y + 12 + k * 13, r.x + 54, r.y + 17 + k * 13, 2.9, COL.white, 4);
    }
    // terminals
    for (const t of W.terminals) {
      const B = this.bufAt(t.x, t.y);
      boxL(B, I, t.x, 11, t.y, 4.5, 9, 3.6, [0.06, 0.08, 0.13], 1, true); boxL(B, I, t.x, 16, t.y, 4.7, 4, 3.8, [0.03, 0.04, 0.07], 1);
      boxL(B, I, t.x, 16.4, t.y, 4.9, 3, 3.1, [0.1, 1, 0.55], 2);
    }
    // lantern strings (night market)
    for (const l of W.lanterns) {
      const B = this.bufAt(l.x1, l.y1), col = hexRgb(l.color), sag = 7, n = 5;
      const pt = (t) => [l.x1 + (l.x2 - l.x1) * t, 66 - sag * 4 * t * (1 - t), l.y1 + (l.y2 - l.y1) * t];
      for (let i = 0; i < n; i++) {
        const p0 = pt(i / n), p1 = pt((i + 1) / n);
        boxL(B, I, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2, Math.abs(p1[0] - p0[0]) / 2 + 0.3, 0.3, Math.abs(p1[2] - p0[2]) / 2 + 0.3, [0.06, 0.06, 0.08], 0);
      }
      for (const t of [0.25, 0.5, 0.75]) { const p = pt(t); cylL(B, XF_ID, p[0], p[1] - 4, p[2], 1.8, 1.8, 3.6, 6, col, 2, 2); this.lanternGlows.push([p[0], p[1] - 3, p[2], col[0], col[1], col[2]]); }
    }
  }
}
