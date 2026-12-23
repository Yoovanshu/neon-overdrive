/* ---------------------------- STREET LIFE ---------------------------- */
// Trees, flower planters, shop awnings, benches, cafe umbrellas and lawns, plus pigeons that take off when
// you get close. The static pieces are low-poly and go into the city chunks, so off-screen ones cost nothing.
const PROP = 10, LEAF = 11;     // shader materials: matte colour; matte colour with leaf speckle
const LIFE = {
  greens: [[0.16, 0.40, 0.11], [0.22, 0.48, 0.12], [0.11, 0.31, 0.13], [0.30, 0.50, 0.10], [0.14, 0.36, 0.20]],
  blossom: [[0.92, 0.48, 0.64], [0.55, 0.40, 0.82], [0.90, 0.46, 0.10], [0.95, 0.72, 0.12]],
  flowers: [[0.88, 0.09, 0.10], [1.0, 0.80, 0.06], [0.96, 0.34, 0.62], [0.95, 0.94, 0.90], [0.55, 0.22, 0.82], [1.0, 0.48, 0.05]],
  awn: [[0.80, 0.11, 0.09], [0.09, 0.32, 0.74], [0.06, 0.47, 0.26], [0.96, 0.70, 0.07], [0.04, 0.56, 0.60], [0.94, 0.38, 0.07], [0.52, 0.10, 0.34]],
  white: [0.92, 0.90, 0.84], wood: [0.46, 0.28, 0.13], metal: [0.20, 0.23, 0.27], trunk: [0.30, 0.20, 0.12], palm: [0.46, 0.35, 0.21], frond: [0.18, 0.50, 0.15],
  grass: [0.23, 0.33, 0.14], soil: [0.17, 0.11, 0.07], pot: [[0.66, 0.31, 0.17], [0.55, 0.54, 0.50], [0.30, 0.33, 0.36]]
};
const ICO = (() => {
  const t = (1 + Math.sqrt(5)) / 2;
  const V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; });
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  return { V, F };
})();
// a lumpy ball of leaves: 20 faces, lighter towards the top
function blobL(B, cx, cy, cz, rx, ry, col, rnd) {
  const P = ICO.V.map((v) => { const k = 0.8 + rnd() * 0.42; return [cx + v[0] * rx * k, cy + v[1] * ry * k, cz + v[2] * rx * k]; });
  const hi = [Math.min(1, col[0] * 1.35 + 0.03), Math.min(1, col[1] * 1.3 + 0.04), col[2] * 1.15];
  for (const f of ICO.F) for (const i of f) { const n = ICO.V[i]; pushL(B, P[i][0], P[i][1], P[i][2], n[0], n[1], n[2], n[1] > 0.4 ? hi : col, LEAF); }
}
// flat four-sided bloom, seen from above
function bloomL(B, x, y, z, r, col) {
  const p = [[x - r, y, z], [x, y, z - r], [x + r, y, z], [x, y, z + r]], top = [x, y + r * 0.8, z];
  for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4]; for (const v of [a, b, top]) pushL(B, v[0], v[1], v[2], 0, 1, 0, col, PROP); }
}
function discL(B, x, y, z, r, seg, col, m) {
  for (let i = 0; i < seg; i++) { const a = i / seg * 6.2832, b = (i + 1) / seg * 6.2832; for (const v of [[x, z], [x + Math.cos(a) * r, z + Math.sin(a) * r], [x + Math.cos(b) * r, z + Math.sin(b) * r]]) pushL(B, v[0], y, v[1], 0, 1, 0, col, m); }
}
function treeL(B, x, z, s, col, rnd) {
  discL(B, x, 2.65, z, 6, 6, LIFE.soil, PROP);
  cylL(B, XF_ID, x, 2.5, z, 1.7 * s, 1.1 * s, 23 * s, 4, LIFE.trunk, LEAF, 0);
  blobL(B, x, 2.5 + 28 * s, z, 10.5 * s, 8.5 * s, col, rnd);
  blobL(B, x + (rnd() - 0.5) * 9 * s, 2.5 + 36 * s, z + (rnd() - 0.5) * 9 * s, 7.5 * s, 6.5 * s, col, rnd);
  blobL(B, x + (rnd() - 0.5) * 14 * s, 2.5 + 28 * s, z + (rnd() - 0.5) * 14 * s, 6.5 * s, 5.5 * s, col, rnd);
}
// a tapered, leaning length of trunk
function trunkL(B, x0, y0, z0, x1, y1, z1, r0, r1, seg, col) {
  for (let i = 0; i < seg; i++) {
    const a = i / seg * 6.2832, b = (i + 1) / seg * 6.2832, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    const p = [x0 + ca * r0, y0, z0 + sa * r0], q = [x0 + cb * r0, y0, z0 + sb * r0], r = [x1 + cb * r1, y1, z1 + sb * r1], t = [x1 + ca * r1, y1, z1 + sa * r1];
    for (const [v, nx, nz] of [[p, ca, sa], [q, cb, sb], [r, cb, sb], [p, ca, sa], [r, cb, sb], [t, ca, sa]]) pushL(B, v[0], v[1], v[2], nx, 0, nz, col, LEAF);
  }
}
function palmL(B, x, z, s, rnd) {
  const lean = rnd() * 6.28, lx = Math.cos(lean) * 3.5 * s, lz = Math.sin(lean) * 3.5 * s, tx = x + lx, tz = z + lz, ty = 2.5 + 38 * s;
  discL(B, x, 2.65, z, 5, 6, LIFE.soil, PROP);
  const mx = x + lx * 0.3, mz = z + lz * 0.3, my = 2.5 + 20 * s;
  trunkL(B, x, 2.5, z, mx, my, mz, 1.8 * s, 1.35 * s, 5, LIFE.palm);
  trunkL(B, mx, my, mz, tx, ty, tz, 1.35 * s, 0.9 * s, 5, LIFE.palm);
  const tw = rnd() * 6.28;
  for (let k = 0; k < 7; k++) {
    const a = tw + k / 7 * 6.2832, ca = Math.cos(a), sa = Math.sin(a), px = -sa, pz = ca, w = 3.4 * s;
    const mid = [tx + ca * 9 * s, ty + 3.4 * s, tz + sa * 9 * s], tip = [tx + ca * 18 * s, ty - 4 * s - rnd() * 3, tz + sa * 18 * s], col = k % 2 ? LIFE.frond : [0.24, 0.55, 0.14];
    quadL(B, [tx - px, ty, tz - pz], [mid[0] - px * w, mid[1], mid[2] - pz * w], [mid[0] + px * w, mid[1], mid[2] + pz * w], [tx + px, ty, tz + pz], [0, 1, 0], col, LEAF);
    quadL(B, [mid[0] - px * w, mid[1], mid[2] - pz * w], tip, tip, [mid[0] + px * w, mid[1], mid[2] + pz * w], [ca * 0.4, 0.9, sa * 0.4], col, LEAF);
  }
  blobL(B, tx, ty - 1, tz, 2.4 * s, 2 * s, [0.36, 0.24, 0.08], rnd);
}
function planterL(B, x, z, alongX, rnd) {
  const pot = LIFE.pot[(rnd() * 3) | 0], hx = alongX ? 8 : 3, hz = alongX ? 3 : 8;
  boxL(B, XF_ID, x, 4.6, z, hx, 2.1, hz, pot, PROP, true);
  const c1 = LIFE.flowers[(rnd() * 6) | 0], c2 = LIFE.flowers[(rnd() * 6) | 0], leaf = LIFE.greens[(rnd() * 3) | 0];
  for (let k = 0; k < 8; k++) {
    const t = (k + 0.5) / 8 * 2 - 1, o = (rnd() - 0.5) * 3, fx = x + (alongX ? t * 6.6 : o), fz = z + (alongX ? o : t * 6.6);
    bloomL(B, fx, 6.4, fz, 2.1, leaf);
    bloomL(B, fx + (rnd() - 0.5), 7.6 + rnd() * 1.4, fz + (rnd() - 0.5), 1.45, k % 3 ? c1 : c2);
  }
}
function flowerBedL(B, x, z, r, rnd) {
  discL(B, x, 2.75, z, r + 2, 9, LIFE.soil, PROP);
  const c1 = LIFE.flowers[(rnd() * 6) | 0], c2 = LIFE.flowers[(rnd() * 6) | 0];
  for (let k = 0; k < 14; k++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * r; bloomL(B, x + Math.cos(a) * d, 3 + rnd() * 2.2, z + Math.sin(a) * d, 1.7, k % 4 === 0 ? [0.2, 0.46, 0.12] : (k % 2 ? c1 : c2)); }
}
function benchL(B, x, z, yaw) {
  const T = xfFrom(yaw, 0, 0, x, 2.5, z);
  boxL(B, T, 0, 3.6, 0, 7.5, 0.5, 2, LIFE.wood, PROP); boxL(B, T, 0, 6.6, -2, 7.5, 1.8, 0.4, LIFE.wood, PROP);
  for (const sx of [-6, 6]) boxL(B, T, sx, 1.7, 0, 0.5, 1.7, 1.8, LIFE.metal, PROP, true);
}
function binL(B, x, z, col) { cylL(B, XF_ID, x, 2.5, z, 2.4, 2.8, 7, 6, col, PROP, 1); cylL(B, XF_ID, x, 9.5, z, 3.1, 1.2, 1.6, 6, LIFE.metal, PROP, 0); }
function hydrantL(B, x, z) { const red = [0.86, 0.10, 0.06]; cylL(B, XF_ID, x, 2.5, z, 1.9, 1.6, 4.6, 6, red, PROP, 0); cylL(B, XF_ID, x, 7.1, z, 2.3, 0.4, 2, 6, red, PROP, 0); boxL(B, XF_ID, x, 5.4, z, 2.8, 0.8, 0.8, red, PROP); }
function umbrellaL(B, x, z, col, rnd, chairs) {     // chairs = the direction they're set out in
  cylL(B, XF_ID, x, 2.5, z, 0.45, 0.45, 18, 4, LIFE.metal, PROP, 0);
  const r = 9.5, apex = [x, 23.5, z], tw = rnd() * 6.28;
  for (let i = 0; i < 8; i++) {
    const a = tw + i / 8 * 6.2832, b = tw + (i + 1) / 8 * 6.2832, c = i % 2 ? LIFE.white : col, m = (a + b) / 2;
    const p = [x + Math.cos(a) * r, 18.5, z + Math.sin(a) * r], q = [x + Math.cos(b) * r, 18.5, z + Math.sin(b) * r], n = [Math.cos(m) * 0.45, 0.89, Math.sin(m) * 0.45];
    for (const v of [apex, p, q]) pushL(B, v[0], v[1], v[2], n[0], n[1], n[2], c, PROP);
  }
  discL(B, x, 9, z, 4.6, 8, LIFE.white, PROP); cylL(B, XF_ID, x, 2.5, z, 2, 0.6, 6.4, 4, LIFE.metal, PROP, 0);
  for (let k = 0; k < 2; k++) { const a = (chairs === undefined ? tw : chairs) + k * 3.14159, T = xfFrom(a, 0, 0, x + Math.cos(a) * 7.4, 2.5, z + Math.sin(a) * 7.4); boxL(B, T, 0, 3.4, 0, 1.8, 0.4, 1.8, col, PROP); boxL(B, T, 1.7, 5.8, 0, 0.3, 2, 1.8, col, PROP); boxL(B, T, 0, 1.6, 0, 0.35, 1.6, 0.35, LIFE.metal, PROP, true); }
}
// striped canvas over a shop window. (x,z) = middle of the wall edge, (nx,nz) = out of the wall
function awningL(B, x, z, nx, nz, w, col) {
  const tx = -nz, tz = nx, out = 7.5, y1 = 29, y0 = 24.2, n = 6, sw = w / n;
  const at = (t, o, y) => [x + tx * t + nx * o, y, z + tz * t + nz * o], nr = [nx * 0.5, 0.86, nz * 0.5];
  for (let i = 0; i < n; i++) {
    const a = -w / 2 + i * sw, b = a + sw, c = i % 2 ? LIFE.white : col;
    quadL(B, at(a, 0.3, y1), at(b, 0.3, y1), at(b, out, y0), at(a, out, y0), nr, c, PROP);
    quadL(B, at(a, out, y0), at(b, out, y0), at(b, out, y0 - 2.4), at(a, out, y0 - 2.4), [nx, 0, nz], c, PROP);
  }
}

// each piece is remembered per city block chunk; its triangles are only made when that chunk is about to be seen
CityMesh.prototype.chunkLife = function (k, far) {
  const B = new MeshBuf(LIT, 2048); B.ranges = new Map();
  for (const it of this.life[k]) {
    const at = B.n, f = far ? it.simple : it.fn;
    if (f) f(B, mulberry32(it.seed));
    if (it.prop) { B.ranges.set(it.prop, [at, B.n - at]); if (!it.prop.alive) collapseVerts(B.f, at, B.n - at, it.prop); }   // knocked down: leave it out
  }
  return B;
};
CityMesh.prototype.streetLife = function () {
  const W = this.world, C = AVENUE_COORDS, half = AVENUE_W / 2, rnd = mulberry32(90217), pick = (a) => a[(rnd() * a.length) | 0];
  const D = DISTRICTS, palmy = (d) => d === D.BEACH || d === D.MARINA || d === D.HARBOR, bare = (d) => d === D.AIR || d === D.FORT;
  const inRect = (r, x, z, m) => x > r.x - m && x < r.x + r.w + m && z > r.y - m && z < r.y + r.h + m;
  const near = (list, x, z, r) => list.some((p) => Math.abs(p.x - x) < r && Math.abs(p.y - z) < r);
  const free = (x, z) => {
    for (const b of W.spatial.queryRect(x - 13, z - 13, 26, 26)) if (b.type !== 'building' && inRect(b, x, z, 13)) return false;
    return !W.alleys.some((a) => inRect(a, x, z, 13)) && !W.waterZones.some((w) => inRect(w, x, z, 16)) && !W.ramps.some((r) => inRect(r, x, z, 30)) &&
      !near(W.terminals, x, z, 24) && !near(W.chopShops, x, z, 120) && !near(W.blackMarkets, x, z, 120) && !near(W.safehouses, x, z, 120);
  };
  const green = () => (rnd() < 0.1 ? pick(LIFE.blossom) : pick(LIFE.greens));
  const put = (x, z, fn, simple) => {                                              // simple = the far-away shape
    const k = clamp(Math.floor(z / CHUNK), 0, NCH - 1) * NCH + clamp(Math.floor(x / CHUNK), 0, NCH - 1), it = { fn, simple, seed: (rnd() * 1e9) | 0, k, prop: null };
    this.life[k].push(it);
    return it;
  };
  // the same, but a car can knock it down (see p9c3_breakables.js)
  const brk = (kind, x, z, fn, simple) => {
    const it = put(x, z, fn, simple);
    it.prop = this.props.add(kind, x, z, { mesh: 'life', k: it.k, draw: (B, far) => { const f = far ? it.simple : it.fn; if (f) f(B, mulberry32(it.seed)); } });
    return it.prop;
  };
  const tree = (x, z, s, col, kind) => brk(kind || 'tree', x, z, (B, r) => treeL(B, x, z, s, col, r), (B, r) => farTreeL(B, x, z, s, col, r)), palm = (x, z, s) => brk('palm', x, z, (B, r) => palmL(B, x, z, s, r), (B, r) => farPalmL(B, x, z, s, r));
  const umbrella = (x, z, chairs) => { const col = pick(LIFE.awn); brk('umbrella', x, z, (B, r) => umbrellaL(B, x, z, col, r, chairs), (B) => farUmbrellaL(B, x, z, col)); };
  const planter = (x, z, alongX) => brk('planter', x, z, (B, r) => planterL(B, x, z, alongX, r), (B, r) => bloomL(B, x, 7, z, 6, LIFE.flowers[(r() * 6) | 0])), bench = (x, z, yaw) => brk('bench', x, z, (B) => benchL(B, x, z, yaw));
  const bin = (x, z, col) => brk('bin', x, z, (B) => binL(B, x, z, col)), bed = (x, z, r0) => put(x, z, (B, r) => flowerBedL(B, x, z, r0, r), (B, r) => discL(B, x, 3.4, z, r0 * 0.8, 5, LIFE.flowers[(r() * 6) | 0], PROP));
  // ----- park trees: thicker, so it takes more speed to bring one down (W.trunks[i] is the trunk of W.trees[i])
  W.trees.forEach((t, i) => {
    const dist = W.getDistrictName(t.x, t.y);
    const p = palmy(dist) && dist !== D.HARBOR ? palm(t.x, t.y, 0.8 + t.s * 0.3)
      : tree(t.x, t.y, 0.55 + t.s * 0.62, t.hue < 0.12 ? LIFE.blossom[(t.hue * 33 | 0) % 4] : LIFE.greens[(t.hue * 37 | 0) % 5], 'parktree');
    p.trunk = W.trunks[i]; p.trunk.trunk = true;     // people still walk round it; cars go through the breakable rules instead
  });
  // ----- along every avenue pavement
  const lo = 360, hi = WI1 - 20;
  for (const c of C) for (const vertical of [true, false]) for (const side of [-1, 1]) {
    let slot = (rnd() * 3) | 0;
    for (let d = lo + rnd() * 60; d < hi; d += 74 + rnd() * 20, slot++) {
      if (C.some((q) => Math.abs(q - d) < 104)) continue;                         // keep junctions and crossings clear
      if (Math.abs(((d - C[0]) % 800 + 800) % 800 - 400) < 24) continue;          // the mid-block street lamp
      const off = c + side * 62, x = vertical ? off : d, z = vertical ? d : off;
      if (!free(x, z)) continue;
      const dist = W.getDistrictName(x, z), roll = rnd(), kind = slot % 2;
      if (bare(dist)) { if (roll < 0.12) bin(x, z, [0.34, 0.36, 0.2]); continue; }
      if (kind === 0) {                                                            // every other spot is a tree
        if (palmy(dist)) palm(x, z, 0.85 + rnd() * 0.3);
        else if ((dist === D.MARKET || dist === D.SLUMS) && roll < 0.55) umbrella(x, z, vertical ? Math.PI / 2 : 0);
        else tree(x, z, 0.8 + rnd() * 0.32, green());
      } else if (roll < 0.36) planter(x, z, !vertical);
      else if (roll < 0.52) bench(x, z, vertical ? (side > 0 ? Math.PI / 2 : -Math.PI / 2) : (side > 0 ? Math.PI : 0));
      else if (roll < 0.62) bin(x, z, pick([[0.08, 0.36, 0.2], [0.1, 0.25, 0.5], [0.3, 0.32, 0.34]]));
      else if (roll < 0.68) brk('hydrant', x, z, (B) => hydrantL(B, x, z));
      else if (roll < 0.76) umbrella(x, z, vertical ? Math.PI / 2 : 0);
    }
  }
  // ----- shop awnings on the walls that face a street
  const onStreet = (v, s) => C.some((c) => Math.abs(v - (c + s * half)) < 3);
  for (const b of W.buildings) {
    if (b.container || b.safehouse || bare(b.district) || b.district === D.HARBOR || b.district === D.OUT) continue;
    const faces = [];
    if (onStreet(b.x, 1)) faces.push([b.x, b.y + b.h / 2, -1, 0, b.h]);
    if (onStreet(b.x + b.w, -1)) faces.push([b.x + b.w, b.y + b.h / 2, 1, 0, b.h]);
    if (onStreet(b.y, 1)) faces.push([b.x + b.w / 2, b.y, 0, -1, b.w]);
    if (onStreet(b.y + b.h, -1)) faces.push([b.x + b.w / 2, b.y + b.h, 0, 1, b.w]);
    for (const [fx, fz, nx, nz, len] of faces) {
      if (len < 70) continue;
      const n = Math.min(3, Math.floor((len - 30) / 58));
      for (let i = 0; i < n; i++) {
        if (rnd() > 0.55) continue;
        const t = (i + 0.5) / n * (len - 34) - (len - 34) / 2, x = fx - nz * t, z = fz + nx * t, aw = Math.min(40, (len - 34) / n - 8), col = pick(LIFE.awn);
        put(x, z, (B) => awningL(B, x, z, nx, nz, aw, col), (B) => farAwningL(B, x, z, nx, nz, aw, col));
      }
    }
  }
  // ----- blocks: parks get flower beds, outer lots get lawns, shop plazas get a cafe terrace
  for (const blk of W.blocks) {
    const x0 = blk.x, z0 = blk.y, w = blk.w, h = blk.h;
    if (blk.park) {
      for (let k = 0; k < 16; k++) { const x = x0 + 30 + rnd() * (w - 60), z = z0 + 30 + rnd() * (h - 60); if (Math.abs(x - x0 - w / 2) < 75 && Math.abs(z - z0 - h / 2) < 65) continue; bed(x, z, 7 + rnd() * 7); }
      for (let k = 0; k < 4; k++) bench(x0 + w * (k < 2 ? 0.3 : 0.7), z0 + h * (k % 2 ? 0.3 : 0.7), k % 2 ? 0 : Math.PI);
    } else if (blk.district === D.AIR && !blk.plaza) {
      this.gRect(x0 + 10, z0 + 10, x0 + w - 10, z0 + h - 10, 2.6, LIFE.grass, LEAF);       // airfields are mostly grass
    } else if (blk.district === D.OUT && w > 150 && h > 150) {
      for (const [ax, az, bx, bz] of [[x0 + 8, z0 + 8, x0 + w - 8, z0 + 46], [x0 + 8, z0 + h - 46, x0 + w - 8, z0 + h - 8], [x0 + 8, z0 + 46, x0 + 46, z0 + h - 46], [x0 + w - 46, z0 + 46, x0 + w - 8, z0 + h - 46]]) {
        if (W.waterZones.some((q) => q.x < bx && q.x + q.w > ax && q.y < bz && q.y + q.h > az)) continue;
        this.gRect(ax, az, bx, bz, 2.7, LIFE.grass, LEAF);
        const long = bx - ax > bz - az, len = long ? bx - ax : bz - az;
        for (let t = 40; t < len - 30; t += 150 + rnd() * 90) { const x = long ? ax + t : (ax + bx) / 2, z = long ? (az + bz) / 2 : az + t; if (free(x, z)) tree(x, z, 0.8 + rnd() * 0.5, green()); }
      }
    } else if (blk.plaza) {
      for (const z of [z0 + 34, z0 + h - 34]) for (let x = x0 + 205; x < x0 + w - 200; x += 52) { if (!free(x, z)) continue; if (((x - x0) / 52 | 0) % 2) umbrella(x, z); else planter(x, z, true); }
    }
  }
};

/* ---- the far-away shapes: the same colours and outline with a fraction of the triangles ---- */
function farTreeL(B, x, z, s, col, rnd) {
  trunkL(B, x, 2.5, z, x, 2.5 + 24 * s, z, 1.7 * s, 1.1 * s, 3, LIFE.trunk);
  blobL(B, x, 2.5 + 31 * s, z, 11.5 * s, 11 * s, col, rnd);
}
function farPalmL(B, x, z, s, rnd) {
  const lean = rnd() * 6.28, tx = x + Math.cos(lean) * 3.5 * s, tz = z + Math.sin(lean) * 3.5 * s, ty = 2.5 + 38 * s;
  trunkL(B, x, 2.5, z, tx, ty, tz, 1.6 * s, 1 * s, 3, LIFE.palm);
  const tw = rnd() * 6.28;
  for (let k = 0; k < 7; k++) {
    const a = tw + k / 7 * 6.2832, ca = Math.cos(a), sa = Math.sin(a), w = 4.4 * s;
    for (const v of [[tx - sa * w, ty + 2.5 * s, tz + ca * w], [tx + ca * 18 * s, ty - 4 * s, tz + sa * 18 * s], [tx + sa * w, ty + 2.5 * s, tz - ca * w]]) pushL(B, v[0], v[1], v[2], ca * 0.4, 0.9, sa * 0.4, LIFE.frond, LEAF);
  }
}
function farUmbrellaL(B, x, z, col) {
  for (let i = 0; i < 4; i++) { const a = i * 1.5708, b = a + 1.5708; for (const v of [[x, 23.5, z], [x + Math.cos(a) * 9.5, 18.5, z + Math.sin(a) * 9.5], [x + Math.cos(b) * 9.5, 18.5, z + Math.sin(b) * 9.5]]) pushL(B, v[0], v[1], v[2], 0, 1, 0, i % 2 ? LIFE.white : col, PROP); }
}
function farAwningL(B, x, z, nx, nz, w, col) {
  const tx = -nz, tz = nx, at = (t, o, y) => [x + tx * t + nx * o, y, z + tz * t + nz * o];
  quadL(B, at(-w / 2, 0.3, 29), at(w / 2, 0.3, 29), at(w / 2, 7.5, 23), at(-w / 2, 7.5, 23), [nx * 0.5, 0.86, nz * 0.5], col, PROP);
}

/* ---- pigeons ---- */
class Pigeons {
  constructor() { this.list = []; this.t = 0; this.rnd = mulberry32(5150); }
  update(dt, g) {
    if (g.tod.day < 0.5 || g.weather.rain > 0.45) { this.list.length = 0; return; }
    const p = g.player.pos, R = this.rnd;
    if ((this.t -= dt) <= 0) {
      this.t = 0.7;
      this.list = this.list.filter((b) => b.life > 0 && Math.hypot(b.x - p.x, b.z - p.y) < 900);
      if (this.list.length < 15) this.flock(g, p);
    }
    for (const b of this.list) {
      if (b.fly > 0) { b.fly += dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y += (34 + 8 * Math.sin(b.fly * 4 + b.ph)) * dt; b.life -= dt; continue; }
      if (b.walk > 0) { b.walk -= dt; b.x += Math.cos(b.a) * 7 * dt; b.z += Math.sin(b.a) * 7 * dt; }
      else if (R() < dt * 0.8) { b.walk = 0.3 + R(); b.a = R() * 6.28; }
      b.ph += dt;
      let from = Math.hypot(b.x - p.x, b.z - p.y) < (g.player.inVehicle ? 95 : 48) ? p : null;
      if (!from) for (const v of g.vehicles) if (v.speed > 90 && Math.abs(v.x - b.x) < 75 && Math.abs(v.y - b.z) < 75) { from = v; break; }
      if (from) { const a = Math.atan2(b.z - from.y, b.x - from.x) + (R() - 0.5) * 1.4, sp = 60 + R() * 60; b.fly = 0.001; b.a = a; b.vx = Math.cos(a) * sp; b.vz = Math.sin(a) * sp; b.life = 2.2 + R(); }
    }
  }
  flock(g, p) {
    const R = this.rnd, C = AVENUE_COORDS;
    for (let tries = 0; tries < 6; tries++) {
      const vertical = R() < 0.5, ref = vertical ? p.x : p.y, c = C.reduce((a, q) => (Math.abs(q - ref) < Math.abs(a - ref) ? q : a), C[0]);
      const along = (vertical ? p.y : p.x) + (R() - 0.5) * 800, off = c + (R() < 0.5 ? -58 : 58), x = vertical ? off : along, z = vertical ? along : off;
      if (x < 360 || z < 360 || x > WI1 - 20 || z > WI1 - 20 || Math.hypot(x - p.x, z - p.y) < 170 || C.some((q) => Math.abs(q - along) < 80) || g.world.isInWater(x, z)) continue;
      for (let k = 0; k < 5; k++) this.list.push({ x: x + (R() - 0.5) * 22, y: 3.6, z: z + (R() - 0.5) * 14, a: R() * 6.28, ph: R() * 6, walk: 0, fly: 0, life: 1, c: k % 3 });
      return;
    }
  }
  draw(D, seen) {
    const TONE = [[0.42, 0.45, 0.52], [0.30, 0.32, 0.38], [0.72, 0.72, 0.74]];
    for (const b of this.list) {
      if (!seen(b.x, b.z, 650)) continue;
      const c = TONE[b.c], peck = b.fly ? 0 : Math.max(0, Math.sin(b.ph * 5)) * 0.9, T = xfFrom(b.a, 0, 0, b.x, b.y, b.z);
      boxL(D, T, 0, 0.9, 0, 1.9, 0.95, 1.05, c, PROP);
      boxL(D, T, 2.1, 2.1 - peck, 0, 0.7, 0.75, 0.6, [c[0] * 0.55, c[1] * 0.62, c[2] * 0.7], PROP, true);
      boxL(D, T, -2.4, 1, 0, 0.8, 0.2, 0.7, [c[0] * 0.6, c[1] * 0.6, c[2] * 0.6], PROP, true);
      if (b.fly) for (const s of [-1, 1]) {
        const up = Math.sin(b.fly * 24 + b.ph) * 2.6, ca = Math.cos(b.a), sa = Math.sin(b.a), P = (f, o, y) => [b.x + ca * f - sa * o * s, b.y + y, b.z + sa * f + ca * o * s];
        quadL(D, P(1.2, 0.9, 1.4), P(0.6, 4.8, 1.4 + up), P(-1, 4.2, 1.4 + up * 0.9), P(-1.4, 0.9, 1.4), [0, 1, 0], c, PROP);
      }
    }
  }
}
