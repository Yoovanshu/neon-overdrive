
/* =====================================================================
   WebGL2 3D ENGINE — math, shaders, mesh builders, model templates
   ===================================================================== */
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
function mixC(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function scaleC(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
function liftC(a, mul, add) { return [Math.min(1, a[0] * mul + add), Math.min(1, a[1] * mul + add), Math.min(1, a[2] * mul + add)]; }

const M4 = {
  perspective(fovy, aspect, n, f) {
    const t = 1 / Math.tan(fovy / 2), o = new Float32Array(16);
    o[0] = t / aspect; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f);
    return o;
  },
  lookAt(ex, ey, ez, cx, cy, cz, ux, uy, uz) {
    let zx = ex - cx, zy = ey - cy, zz = ez - cz, l = Math.hypot(zx, zy, zz) || 1;
    zx /= l; zy /= l; zz /= l;
    let xx = uy * zz - uz * zy, xy = uz * zx - ux * zz, xz = ux * zy - uy * zx;
    l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    const o = new Float32Array(16);
    o[0] = xx; o[1] = yx; o[2] = zx; o[4] = xy; o[5] = yy; o[6] = zy; o[8] = xz; o[9] = yz; o[10] = zz;
    o[12] = -(xx * ex + xy * ey + xz * ez); o[13] = -(yx * ex + yy * ey + yz * ez); o[14] = -(zx * ex + zy * ey + zz * ez); o[15] = 1;
    return o;
  },
  mul(a, b) {
    const o = new Float32Array(16);
    for (let i = 0; i < 4; i++) {
      const b0 = b[i * 4], b1 = b[i * 4 + 1], b2 = b[i * 4 + 2], b3 = b[i * 4 + 3];
      o[i * 4] = b0 * a[0] + b1 * a[4] + b2 * a[8] + b3 * a[12];
      o[i * 4 + 1] = b0 * a[1] + b1 * a[5] + b2 * a[9] + b3 * a[13];
      o[i * 4 + 2] = b0 * a[2] + b1 * a[6] + b2 * a[10] + b3 * a[14];
      o[i * 4 + 3] = b0 * a[3] + b1 * a[7] + b2 * a[11] + b3 * a[15];
    }
    return o;
  },
  invert(a) {
    const o = new Float32Array(16);
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7], a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return null;
    det = 1 / det;
    o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det; o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det; o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det; o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det; o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return o;
  }
};

/* ---- 3x4 rigid transforms: [r00 r01 r02 r10 r11 r12 r20 r21 r22 tx ty tz]; local axes: x forward, y up, z right ---- */
function xfFrom(yaw, pitch, roll, x, y, z) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  // Rp * Rr
  const a = [cp, -sp * cr, sp * sr, sp, cp * cr, -cp * sr, 0, sr, cr];
  // Wy * a, Wy rows: (cy,0,-sy),(0,1,0),(sy,0,cy)
  return [cy * a[0] - sy * a[6], cy * a[1] - sy * a[7], cy * a[2] - sy * a[8],
    a[3], a[4], a[5],
    sy * a[0] + cy * a[6], sy * a[1] + cy * a[7], sy * a[2] + cy * a[8], x, y, z];
}
function xfMul(P, L) {
  return [
    P[0] * L[0] + P[1] * L[3] + P[2] * L[6], P[0] * L[1] + P[1] * L[4] + P[2] * L[7], P[0] * L[2] + P[1] * L[5] + P[2] * L[8],
    P[3] * L[0] + P[4] * L[3] + P[5] * L[6], P[3] * L[1] + P[4] * L[4] + P[5] * L[7], P[3] * L[2] + P[4] * L[5] + P[5] * L[8],
    P[6] * L[0] + P[7] * L[3] + P[8] * L[6], P[6] * L[1] + P[7] * L[4] + P[8] * L[7], P[6] * L[2] + P[7] * L[5] + P[8] * L[8],
    P[0] * L[9] + P[1] * L[10] + P[2] * L[11] + P[9], P[3] * L[9] + P[4] * L[10] + P[5] * L[11] + P[10], P[6] * L[9] + P[7] * L[10] + P[8] * L[11] + P[11]
  ];
}
const XF_ID = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];

/* ---- mesh buffers ---- */
class MeshBuf {
  constructor(stride, cap) { this.stride = stride; this.f = new Float32Array(Math.max(cap || 1024, 64) * stride); this.n = 0; }
  reserve(k) {
    const need = (this.n + k) * this.stride;
    if (need > this.f.length) { let c = this.f.length * 2; while (c < need) c *= 2; const nf = new Float32Array(c); nf.set(this.f.subarray(0, this.n * this.stride)); this.f = nf; }
  }
  clear() { this.n = 0; }
}
const LIT = 12, FXS = 7;
function pushL(b, x, y, z, nx, ny, nz, c, m, u, v) {
  b.reserve(1);
  const f = b.f, o = b.n * 12;
  f[o] = x; f[o + 1] = y; f[o + 2] = z; f[o + 3] = nx; f[o + 4] = ny; f[o + 5] = nz; f[o + 6] = c[0]; f[o + 7] = c[1]; f[o + 8] = c[2]; f[o + 9] = m; f[o + 10] = u || 0; f[o + 11] = v || 0;
  b.n++;
}
function quadL(b, p0, p1, p2, p3, n, c, m, uv) {
  const u = uv || [[0, 0], [1, 0], [1, 1], [0, 1]];
  pushL(b, p0[0], p0[1], p0[2], n[0], n[1], n[2], c, m, u[0][0], u[0][1]);
  pushL(b, p1[0], p1[1], p1[2], n[0], n[1], n[2], c, m, u[1][0], u[1][1]);
  pushL(b, p2[0], p2[1], p2[2], n[0], n[1], n[2], c, m, u[2][0], u[2][1]);
  pushL(b, p0[0], p0[1], p0[2], n[0], n[1], n[2], c, m, u[0][0], u[0][1]);
  pushL(b, p2[0], p2[1], p2[2], n[0], n[1], n[2], c, m, u[2][0], u[2][1]);
  pushL(b, p3[0], p3[1], p3[2], n[0], n[1], n[2], c, m, u[3][0], u[3][1]);
}
const BOX_FACES = [
  [[1, 0, 0], [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]],
  [[-1, 0, 0], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]]],
  [[0, 1, 0], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]],
  [[0, -1, 0], [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]]],
  [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
  [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]]
];
const _p = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], _n = [0, 0, 0];
function boxL(b, t, cx, cy, cz, hx, hy, hz, c, m, noBottom) {
  for (let fi = 0; fi < 6; fi++) {
    if (noBottom && fi === 3) continue;
    const F = BOX_FACES[fi];
    for (let k = 0; k < 4; k++) {
      const lx = cx + F[1][k][0] * hx, ly = cy + F[1][k][1] * hy, lz = cz + F[1][k][2] * hz;
      _p[k][0] = t[0] * lx + t[1] * ly + t[2] * lz + t[9]; _p[k][1] = t[3] * lx + t[4] * ly + t[5] * lz + t[10]; _p[k][2] = t[6] * lx + t[7] * ly + t[8] * lz + t[11];
    }
    const nx = F[0][0], ny = F[0][1], nz = F[0][2];
    _n[0] = t[0] * nx + t[1] * ny + t[2] * nz; _n[1] = t[3] * nx + t[4] * ny + t[5] * nz; _n[2] = t[6] * nx + t[7] * ny + t[8] * nz;
    quadL(b, _p[0], _p[1], _p[2], _p[3], _n, c, m);
  }
}
// cylinder along local Y from cy to cy+h
function cylL(b, t, cx, cy, cz, r0, r1, h, seg, c, m, cap) {
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const pts = [[cx + c0 * r0, cy, cz + s0 * r0], [cx + c1 * r0, cy, cz + s1 * r0], [cx + c1 * r1, cy + h, cz + s1 * r1], [cx + c0 * r1, cy + h, cz + s0 * r1]];
    const W = pts.map((p) => [t[0] * p[0] + t[1] * p[1] + t[2] * p[2] + t[9], t[3] * p[0] + t[4] * p[1] + t[5] * p[2] + t[10], t[6] * p[0] + t[7] * p[1] + t[8] * p[2] + t[11]]);
    const n0 = [t[0] * c0 + t[2] * s0, t[3] * c0 + t[5] * s0, t[6] * c0 + t[8] * s0], n1 = [t[0] * c1 + t[2] * s1, t[3] * c1 + t[5] * s1, t[6] * c1 + t[8] * s1];
    pushL(b, W[0][0], W[0][1], W[0][2], n0[0], n0[1], n0[2], c, m); pushL(b, W[1][0], W[1][1], W[1][2], n1[0], n1[1], n1[2], c, m); pushL(b, W[2][0], W[2][1], W[2][2], n1[0], n1[1], n1[2], c, m);
    pushL(b, W[0][0], W[0][1], W[0][2], n0[0], n0[1], n0[2], c, m); pushL(b, W[2][0], W[2][1], W[2][2], n1[0], n1[1], n1[2], c, m); pushL(b, W[3][0], W[3][1], W[3][2], n0[0], n0[1], n0[2], c, m);
    if (cap) {
      const tc = [t[1] * 1, t[4], t[7]];
      const ctr = [t[0] * cx + t[1] * (cy + h) + t[2] * cz + t[9], t[3] * cx + t[4] * (cy + h) + t[5] * cz + t[10], t[6] * cx + t[7] * (cy + h) + t[8] * cz + t[11]];
      pushL(b, ctr[0], ctr[1], ctr[2], tc[0], tc[1], tc[2], c, m); pushL(b, W[2][0], W[2][1], W[2][2], tc[0], tc[1], tc[2], c, m); pushL(b, W[3][0], W[3][1], W[3][2], tc[0], tc[1], tc[2], c, m);
      if (cap === 2) {
        const bc = [t[0] * cx + t[1] * cy + t[2] * cz + t[9], t[3] * cx + t[4] * cy + t[5] * cz + t[10], t[6] * cx + t[7] * cy + t[8] * cz + t[11]];
        pushL(b, bc[0], bc[1], bc[2], -tc[0], -tc[1], -tc[2], c, m); pushL(b, W[0][0], W[0][1], W[0][2], -tc[0], -tc[1], -tc[2], c, m); pushL(b, W[1][0], W[1][1], W[1][2], -tc[0], -tc[1], -tc[2], c, m);
      }
    }
  }
}
function sphereL(b, t, cx, cy, cz, rx, ry, rz, nu, nv, c, m) {
  const P = (u, v) => {
    const th = u / nu * 6.2832, ph = v / nv * Math.PI;
    const nx = Math.cos(th) * Math.sin(ph), ny = Math.cos(ph), nz = Math.sin(th) * Math.sin(ph);
    const lx = cx + nx * rx, ly = cy + ny * ry, lz = cz + nz * rz;
    return { p: [t[0] * lx + t[1] * ly + t[2] * lz + t[9], t[3] * lx + t[4] * ly + t[5] * lz + t[10], t[6] * lx + t[7] * ly + t[8] * lz + t[11]], n: [t[0] * nx + t[1] * ny + t[2] * nz, t[3] * nx + t[4] * ny + t[5] * nz, t[6] * nx + t[7] * ny + t[8] * nz] };
  };
  for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) {
    const a = P(u, v), bb = P(u + 1, v), cc = P(u + 1, v + 1), d = P(u, v + 1);
    for (const q of [a, bb, cc, a, cc, d]) pushL(b, q.p[0], q.p[1], q.p[2], q.n[0], q.n[1], q.n[2], c, m);
  }
}
// lofted body along local X: secs = [{x, yb, yt, hw}], rings of N points, superellipse exponent n
function loftL(b, t, secs, N, c, m, nExp) {
  nExp = nExp || 3.2;
  const rings = secs.map((s) => {
    const ym = (s.yb + s.yt) / 2, hh = (s.yt - s.yb) / 2, pts = [];
    for (let k = 0; k < N; k++) {
      const a = k / N * 6.2832, ca = Math.cos(a), sa = Math.sin(a);
      const z = s.hw * Math.sign(ca) * Math.pow(Math.abs(ca), 2 / nExp), y = ym + hh * Math.sign(sa) * Math.pow(Math.abs(sa), 2 / nExp);
      const nz = Math.sign(ca) * Math.pow(Math.abs(ca), 2 * (nExp - 1) / nExp) / Math.max(s.hw, 0.01), ny = Math.sign(sa) * Math.pow(Math.abs(sa), 2 * (nExp - 1) / nExp) / Math.max(hh, 0.01);
      const nl = Math.hypot(nz, ny) || 1;
      pts.push({ x: s.x, y, z, ny: ny / nl, nz: nz / nl });
    }
    return pts;
  });
  const W = (p, nx, ny, nz) => ({ p: [t[0] * p.x + t[1] * p.y + t[2] * p.z + t[9], t[3] * p.x + t[4] * p.y + t[5] * p.z + t[10], t[6] * p.x + t[7] * p.y + t[8] * p.z + t[11]], n: [t[0] * nx + t[1] * ny + t[2] * nz, t[3] * nx + t[4] * ny + t[5] * nz, t[6] * nx + t[7] * ny + t[8] * nz] });
  for (let i = 0; i < rings.length - 1; i++) {
    const dx = secs[i + 1].x - secs[i].x;
    for (let k = 0; k < N; k++) {
      const k2 = (k + 1) % N;
      const A = rings[i][k], B = rings[i][k2], C = rings[i + 1][k2], D = rings[i + 1][k];
      const slopeA = (secs[i + 1].hw - secs[i].hw) / (dx || 1) * -0.6;
      const vs = [A, B, C, A, C, D].map((q) => { const nx = (q === C || q === D) ? slopeA : slopeA; const nl = Math.hypot(nx, q.ny, q.nz) || 1; return W(q, nx / nl, q.ny / nl, q.nz / nl); });
      for (const q of vs) pushL(b, q.p[0], q.p[1], q.p[2], q.n[0], q.n[1], q.n[2], c, m);
    }
  }
  // end caps
  for (const [ri, sgn] of [[0, -1], [rings.length - 1, 1]]) {
    const s = secs[ri], ctr = { x: s.x, y: (s.yb + s.yt) / 2, z: 0 };
    for (let k = 0; k < N; k++) {
      const a = rings[ri][k], bq = rings[ri][(k + 1) % N];
      for (const q of [ctr, a, bq]) { const w = W(q, sgn, 0, 0); pushL(b, w.p[0], w.p[1], w.p[2], w.n[0], w.n[1], w.n[2], c, m); }
    }
  }
}
// append a baked template into dst with transform, uniform scale and colour substitution
function appendTpl(dst, tpl, t, sc, body, accent, dim) {
  const n = tpl.n, src = tpl.f;
  dst.reserve(n);
  const f = dst.f;
  let o = dst.n * 12;
  for (let i = 0; i < n; i++, o += 12) {
    const s = i * 12;
    const x = src[s] * sc, y = src[s + 1] * sc, z = src[s + 2] * sc;
    f[o] = t[0] * x + t[1] * y + t[2] * z + t[9]; f[o + 1] = t[3] * x + t[4] * y + t[5] * z + t[10]; f[o + 2] = t[6] * x + t[7] * y + t[8] * z + t[11];
    const nx = src[s + 3], ny = src[s + 4], nz = src[s + 5];
    f[o + 3] = t[0] * nx + t[1] * ny + t[2] * nz; f[o + 4] = t[3] * nx + t[4] * ny + t[5] * nz; f[o + 5] = t[6] * nx + t[7] * ny + t[8] * nz;
    let m = src[s + 9], r = src[s + 6], g = src[s + 7], bl = src[s + 8];
    if (m >= 20) {
      if (m === 20) { r = body[0]; g = body[1]; bl = body[2]; m = 1; }
      else if (m === 21) { r = accent[0]; g = accent[1]; bl = accent[2]; m = 2; }
      else { r = body[0] * 0.4; g = body[1] * 0.4; bl = body[2] * 0.4; m = 1; }
    }
    if (dim) { if (m === 2) { r *= 0.12; g *= 0.12; bl *= 0.12; } }
    f[o + 6] = r; f[o + 7] = g; f[o + 8] = bl; f[o + 9] = m; f[o + 10] = src[s + 10]; f[o + 11] = src[s + 11];
  }
  dst.n += n;
}

/* ---- FX (unlit, rgba) builders: stride 7 ---- */
function pushF(b, x, y, z, c) { b.reserve(1); const f = b.f, o = b.n * 7; f[o] = x; f[o + 1] = y; f[o + 2] = z; f[o + 3] = c[0]; f[o + 4] = c[1]; f[o + 5] = c[2]; f[o + 6] = c[3]; b.n++; }
function fxQuad(b, a, bb, c, d, ca, cb, cc, cd) {
  cb = cb || ca; cc = cc || ca; cd = cd || ca;
  pushF(b, a[0], a[1], a[2], ca); pushF(b, bb[0], bb[1], bb[2], cb); pushF(b, c[0], c[1], c[2], cc);
  pushF(b, a[0], a[1], a[2], ca); pushF(b, c[0], c[1], c[2], cc); pushF(b, d[0], d[1], d[2], cd);
}
function fxGroundRect(b, cx, cz, y, hx, hz, yaw, col) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const P = (lx, lz) => [cx + lx * c - lz * s, y, cz + lx * s + lz * c];
  fxQuad(b, P(-hx, -hz), P(hx, -hz), P(hx, hz), P(-hx, hz), col);
}
function fxRing(b, cx, cz, y, r0, r1, seg, col) {
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832;
    fxQuad(b, [cx + Math.cos(a0) * r0, y, cz + Math.sin(a0) * r0], [cx + Math.cos(a1) * r0, y, cz + Math.sin(a1) * r0], [cx + Math.cos(a1) * r1, y, cz + Math.sin(a1) * r1], [cx + Math.cos(a0) * r1, y, cz + Math.sin(a0) * r1], col);
  }
}
function fxDisc(b, cx, cz, y, r, seg, colC, colE) {
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832;
    pushF(b, cx, y, cz, colC); pushF(b, cx + Math.cos(a0) * r, y, cz + Math.sin(a0) * r, colE); pushF(b, cx + Math.cos(a1) * r, y, cz + Math.sin(a1) * r, colE);
  }
}
// open vertical beam (bright at base, fading to top)
function fxBeam(b, cx, cz, y0, y1, r, seg, cb, ct) {
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832;
    fxQuad(b, [cx + Math.cos(a0) * r, y0, cz + Math.sin(a0) * r], [cx + Math.cos(a1) * r, y0, cz + Math.sin(a1) * r], [cx + Math.cos(a1) * r, y1, cz + Math.sin(a1) * r], [cx + Math.cos(a0) * r, y1, cz + Math.sin(a0) * r], cb, cb, ct, ct);
  }
}
// a thin ribbon segment standing between two ground points (for lasers/tracers) with height h
function fxWall(b, x0, z0, x1, z1, y0, y1, c0, c1) {
  fxQuad(b, [x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], c0, c0, c1 || c0, c1 || c0);
}
