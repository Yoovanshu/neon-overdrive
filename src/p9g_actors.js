/* ---------------------------- SECTION 9G: ACTORS (people + vehicles) ---------------------------- */
// Smooth skinned models built once, kept on the GPU, and posed each frame by a handful of bone matrices.
// Vertex: position, normal, palette slot, material, bone0, bone1, blend weight.

/* ---------- materials ---------- */
const MT = { matte: 0, paint: 1, glass: 2, metal: 3, rubber: 4, skin: 5, lamp: 6, tail: 7, leather: 8, hair: 9, glow: 10, plastic: 11, cloth: 12 };
const ACTOR_BONES = 20, ACTOR_SLOTS = 16, AVSIZE = 11;

GLSL.actorVS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec2 aSM; layout(location=3) in vec3 aBone;
uniform mat4 uVP; uniform vec4 uB[60]; uniform vec3 uPal[16];
out vec3 vW; out vec3 vN; out vec3 vC; out vec3 vL; flat out float vM;
void main(){
  int i=int(aBone.x+0.5)*3, j=int(aBone.y+0.5)*3; vec4 p=vec4(aPos,1.0); float w=aBone.z;
  vec3 a=vec3(dot(uB[i],p),dot(uB[i+1],p),dot(uB[i+2],p)), na=vec3(dot(uB[i].xyz,aNrm),dot(uB[i+1].xyz,aNrm),dot(uB[i+2].xyz,aNrm));
  if(w>0.001){
    vec3 b=vec3(dot(uB[j],p),dot(uB[j+1],p),dot(uB[j+2],p)), nb=vec3(dot(uB[j].xyz,aNrm),dot(uB[j+1].xyz,aNrm),dot(uB[j+2].xyz,aNrm));
    a=mix(a,b,w); na=mix(na,nb,w);
  }
  vW=a; vN=na; vM=aSM.y; vC=uPal[int(aSM.x+0.5)]; vL=aPos; gl_Position=uVP*vec4(a,1.0);
}`;
GLSL.actorFS = `#version 300 es
precision highp float;
in vec3 vW; in vec3 vN; in vec3 vC; in vec3 vL; flat in float vM;
uniform vec3 uCam; uniform vec3 uAmb; uniform vec3 uAmbG; uniform vec3 uSunDir; uniform vec3 uSunC; uniform vec3 uFogC; uniform vec3 uZen;
uniform float uFogD; uniform float uDay; uniform float uFlash; uniform float uWet; uniform float uReflK; uniform float uBrake; uniform float uHit; uniform float uCloth;
uniform vec4 uLP[20]; uniform vec3 uLC[20]; uniform int uNL;
out vec4 oColor;
#ifdef ULTRA
precision highp sampler2DShadow;
uniform sampler2DShadow uSunMap; uniform mat4 uSunVP; uniform vec2 uSunPx; uniform float uSunK;
// how much of the sun (or moon) reaches this point: 1 = fully lit
float sunLit(vec3 p){
  vec3 s=(uSunVP*vec4(p,1.0)).xyz*0.5+0.5;
  vec2 e=min(s.xy,1.0-s.xy); float edge=clamp(min(e.x,e.y)*14.0,0.0,1.0);
  if(edge<=0.0||s.z>=1.0) return 1.0;
  float r=uSunPx.x*0.9, z=s.z-uSunPx.y;      // each sample is itself smoothed by the graphics card
  float a=texture(uSunMap,vec3(s.xy+vec2(-r,-r),z))+texture(uSunMap,vec3(s.xy+vec2(r,-r),z))+texture(uSunMap,vec3(s.xy+vec2(-r,r),z))+texture(uSunMap,vec3(s.xy+vec2(r,r),z));
  return mix(1.0,a*0.25,edge);
}
#endif
float h3(vec3 p){ return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.5453); }
void main(){
  if(uReflK<0.5 && vW.y<0.6) discard;
  vec3 V=normalize(uCam-vW), N=normalize(vN); if(dot(N,V)<0.0) N=-N;
  int m=int(vM+0.5); vec3 base=vC;
  float spec=0.05, shin=12.0, refl=0.0, f0=0.04, wrap=0.0;
  if(m==1){ spec=0.55; shin=120.0; refl=0.9; f0=0.05; }
  else if(m==2){ spec=1.0; shin=220.0; refl=1.15; f0=0.09; base*=0.5; }
  else if(m==3){ spec=0.8; shin=60.0; refl=0.85; f0=0.55; }
  else if(m==4){ spec=0.04; }
  else if(m==5){ wrap=0.45; spec=0.12; shin=18.0; base*=0.95+0.1*h3(floor(vL*260.0)); }
  else if(m==8){ spec=0.25; shin=35.0; }
  else if(m==9){ wrap=0.25; spec=0.13; shin=22.0; base*=0.86+0.28*h3(floor(vec3(vL.x*220.0,vL.y*40.0,vL.z*220.0))); }
  else if(m==11){ spec=0.2; shin=30.0; }
  else if(m==12){ wrap=0.3; spec=0.03; base*=0.92+0.16*h3(floor(vL*uCloth)); }
  vec3 col;
  if(m==6){ col=base*(0.92+1.2*(1.0-uDay)) + pow(max(dot(N,normalize(uSunDir+V)),0.0),60.0)*uSunC; }
  else if(m==7){ col=base*(0.35+0.45*(1.0-uDay)+1.5*uBrake); }
  else if(m==10){ col=base*1.25; }
  else{
    float sunV=1.0;
#ifdef ULTRA
    if(uSunK>0.0) sunV=mix(1.0,sunLit(vW+N*0.8),uSunK);
#endif
    float sun=max((dot(N,uSunDir)+wrap)/(1.0+wrap),0.0)*sunV;
    vec3 amb=mix(uAmbG,uAmb,0.5+0.5*N.y);
    vec3 diff=amb*1.12+uSunC*sun+vec3(0.055,0.058,0.075)*(1.0-uDay);
    vec3 sp=vec3(0.0);
    for(int i=0;i<uNL;i++){
      float r=uLP[i].w; vec3 d=uLP[i].xyz-vW; float dist=length(d); if(dist>=r) continue;
      float att=1.0-dist/r; att*=att; vec3 L=d/dist;
      diff+=uLC[i]*att*max((dot(N,L)+wrap)/(1.0+wrap),0.0);
      sp+=uLC[i]*att*pow(max(dot(N,normalize(L+V)),0.0),shin);
    }
    sp+=uSunC*pow(max(dot(N,normalize(uSunDir+V)),0.0),shin)*sunV;
    col=base*diff+sp*spec;
    if(refl>0.0){
      // the surroundings mirrored in paint, glass and chrome: sky above, horizon glow, dark road below
      vec3 R=reflect(-V,N);
      vec3 env=R.y>0.0 ? mix(uFogC*1.25,uZen,clamp(R.y*1.7,0.0,1.0)) : uFogC*0.35+vec3(0.015);
      env+=vec3(0.55,0.62,0.8)*smoothstep(0.10,0.0,abs(R.y-0.16))*(0.18+0.5*uDay);                     // bright horizon line
      env+=vec3(1.0,0.82,0.6)*pow(max(0.0,sin(R.x*7.0+R.z*5.0)),24.0)*step(0.0,R.y)*(1.0-uDay)*0.55;   // street lights sliding over the bodywork
      float F=f0+(1.0-f0)*pow(1.0-max(dot(N,V),0.0),5.0);
      vec3 tint=m==3?base*1.5:vec3(1.0);
      col=col*(1.0-F*0.5)+env*tint*F*refl;
    }
    col+=vec3(0.45,0.5,0.8)*uFlash*0.4*(0.4+0.6*N.y)*base;
    col+=uFogC*pow(1.0-max(dot(N,V),0.0),3.0)*0.22*(m==2?0.0:1.0);                                     // rim light off the city
  }
  col=mix(col,vec3(1.0,0.45,0.4),uHit);
  float fd=length(uCam-vW); float f=1.0-exp(-fd*fd*uFogD*uFogD);
  col=mix(col,uFogC,f);
  oColor=vec4(col,1.0);
}`;

/* ---------- geometry builder ---------- */
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vnorm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const xfPt = (t, p) => (t ? [t[0] * p[0] + t[1] * p[1] + t[2] * p[2] + t[9], t[3] * p[0] + t[4] * p[1] + t[5] * p[2] + t[10], t[6] * p[0] + t[7] * p[1] + t[8] * p[2] + t[11]] : p);
const spow = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);

class Geo {
  constructor() { this.v = []; this.i = []; this.b = [0, 0, 0]; }
  get count() { return this.v.length / AVSIZE; }
  vert(p, n, slot, mat, bone) { const b = bone || this.b; this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], slot, mat, b[0], b[1], b[2]); return this.count - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  /* a surface through rings of points. closed = each ring is a loop. attr(i,k) -> [slot, mat] for that quad (or null to skip);
     bone(i,k,p) -> [bone0, bone1, weight] */
  loft(rings, closed, attr, bone, caps) {
    const R = rings.length, K = rings[0].length, P = (i, k) => rings[Math.max(0, Math.min(R - 1, i))][closed ? ((k % K) + K) % K : Math.max(0, Math.min(K - 1, k))];
    const cen = rings.map((r) => r.reduce((a, p) => [a[0] + p[0] / K, a[1] + p[1] / K, a[2] + p[2] / K], [0, 0, 0]));
    const N = [];
    for (let i = 0; i < R; i++) {
      let flip = 0; const row = [];
      for (let k = 0; k < K; k++) {
        let n = vcross(vsub(P(i, k + 1), P(i, k - 1)), vsub(P(i + 1, k), P(i - 1, k)));
        if (Math.hypot(n[0], n[1], n[2]) < 1e-12) n = vsub(P(i, k), cen[i]);
        n = vnorm(n); const o = vsub(rings[i][k], cen[i]); flip += n[0] * o[0] + n[1] * o[1] + n[2] * o[2]; row.push(n);
      }
      if (flip < 0) for (const n of row) { n[0] = -n[0]; n[1] = -n[1]; n[2] = -n[2]; }
      N.push(row);
    }
    const cache = new Map();
    const V = (i, k, a) => {
      const key = (i * K + k) * 1024 + a[0] * 32 + a[1];
      let v = cache.get(key);
      if (v === undefined) { v = this.vert(rings[i][k], N[i][k], a[0], a[1], bone ? bone(i, k, rings[i][k]) : null); cache.set(key, v); }
      return v;
    };
    const kn = closed ? K : K - 1;
    for (let i = 0; i < R - 1; i++) for (let k = 0; k < kn; k++) {
      const a = attr(i, k); if (!a) continue;
      const k2 = (k + 1) % K, q0 = V(i, k, a), q1 = V(i, k2, a), q2 = V(i + 1, k2, a), q3 = V(i + 1, k, a);
      this.i.push(q0, q1, q2, q0, q2, q3);
    }
    if (caps) for (const end of [0, R - 1]) {
      if (!(caps === true || caps === (end ? 2 : 1))) continue;
      const c = cen[end], other = cen[end ? end - 1 : 1], n = vnorm(vsub(c, other)), a = attr(end ? R - 2 : 0, 0) || attr(end ? R - 2 : 0, Math.floor(K / 2));
      if (!a) continue;
      const ci = this.vert(c, n, a[0], a[1], bone ? bone(end, 0, c) : null), ring = [];
      for (let k = 0; k < K; k++) ring.push(this.vert(rings[end][k], n, a[0], a[1], bone ? bone(end, k, rings[end][k]) : null));
      for (let k = 0; k < kn; k++) this.i.push(ci, ring[k], ring[(k + 1) % K]);
    }
  }
  // rounded box / ellipsoid. e = 1 ellipsoid, small e = box with soft edges
  blob(cx, cy, cz, rx, ry, rz, slot, mat, o) {
    o = o || {};
    const nu = o.nu || 12, nv = o.nv || 8, e = o.e === undefined ? 1 : o.e, t = o.t || null, rings = [];
    for (let j = 0; j <= nv; j++) {
      const phi = -Math.PI / 2 + Math.PI * (0.001 + 0.998 * j / nv), cp = spow(Math.cos(phi), e), sp = spow(Math.sin(phi), e), ring = [];
      for (let k = 0; k < nu; k++) { const th = k / nu * Math.PI * 2; ring.push(xfPt(t, [cx + rx * cp * spow(Math.cos(th), e), cy + ry * sp, cz + rz * cp * spow(Math.sin(th), e)])); }
      rings.push(ring);
    }
    this.loft(rings, true, () => [slot, mat], o.bone ? () => o.bone : null, false);
  }
  // round bar from p0 to p1
  rod(p0, p1, r0, r1, seg, slot, mat, o) {
    o = o || {};
    const d = vnorm(vsub(p1, p0)), up = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], a = vnorm(vcross(d, up)), b = vcross(d, a);
    const ring = (p, r) => { const out = []; for (let k = 0; k < seg; k++) { const th = k / seg * Math.PI * 2, c = Math.cos(th) * r, s = Math.sin(th) * r; out.push([p[0] + a[0] * c + b[0] * s, p[1] + a[1] * c + b[1] * s, p[2] + a[2] * c + b[2] * s]); } return out; };
    this.loft([ring(p0, r0), ring(p1, r1)], true, () => [slot, mat], o.bone ? () => o.bone : null, true);
  }
  // flat quad (hard edged)
  quad(a, b, c, d, slot, mat, bone) {
    const n = vnorm(vcross(vsub(b, a), vsub(d, a))), i0 = this.vert(a, n, slot, mat, bone), i1 = this.vert(b, n, slot, mat, bone), i2 = this.vert(c, n, slot, mat, bone), i3 = this.vert(d, n, slot, mat, bone);
    this.i.push(i0, i1, i2, i0, i2, i3);
  }
  build(gl) {
    const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(), data = new Float32Array(this.v), S = AVSIZE * 4;
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, S, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, S, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, S, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, S, 32);
    const idx = this.count > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, n: idx.length, type: idx.BYTES_PER_ELEMENT === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, tris: idx.length / 3, verts: this.count };
  }
}

/* ====================================================================================================
   PEOPLE  (model space: feet at 0, height 1, +x forward, +y up, +z right)
   ==================================================================================================== */
const HB = { pelvis: 0, spine: 1, chest: 2, neck: 3, head: 4, armL: 5, foreL: 6, handL: 7, armR: 8, foreR: 9, handR: 10, thighL: 11, shinL: 12, footL: 13, thighR: 14, shinR: 15, footR: 16, item: 17, brolly: 18 };
const HPARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 10, -1];
const HBIND = [[0, 0.53, 0], [0, 0.585, 0], [0, 0.68, 0], [0, 0.825, 0], [0, 0.87, 0], [0, 0.79, -0.112], [0, 0.632, -0.125], [0, 0.478, -0.132], [0, 0.79, 0.112], [0, 0.632, 0.125], [0, 0.478, 0.132], [0, 0.505, -0.052], [0, 0.285, -0.052], [0, 0.048, -0.052], [0, 0.505, 0.052], [0, 0.285, 0.052], [0, 0.048, 0.052], [0, 0.478, 0.132], [0, 0, 0]];
// slots: 0 skin 1 hair 2 top 3 bottom 4 shoes 5 accent 6 white 7 dark 8 lips 9 gear 10 gunmetal 11 gold 12 shirt 13 umbrella
const lerpRows = (rows, y) => {   // rows = [[y, a, b, c...]] ascending in y
  if (y <= rows[0][0]) return rows[0];
  for (let i = 1; i < rows.length; i++) if (y <= rows[i][0]) { const p = rows[i - 1], q = rows[i], t = (y - p[0]) / (q[0] - p[0] || 1); return p.map((v, k) => v + (q[k] - v) * t); }
  return rows[rows.length - 1];
};
// head outline: [y, depth radius, half width, forward offset]
const HEAD = [[0.866, 0.02, 0.018, 0.03], [0.872, 0.032, 0.028, 0.025], [0.884, 0.047, 0.041, 0.014], [0.903, 0.055, 0.049, 0.007], [0.925, 0.059, 0.054, 0.003], [0.946, 0.061, 0.056, 0.001], [0.964, 0.061, 0.055, 0.0], [0.98, 0.053, 0.048, -0.001], [0.993, 0.037, 0.034, -0.002], [1.0, 0.012, 0.011, -0.002]];
const bell = (x, w) => Math.exp(-(x * x) / (w * w));
function ellRing(y, rx, rz, cx, cz, K, ex, mod) {
  const out = [];
  for (let k = 0; k < K; k++) {
    const th = k / K * Math.PI * 2, c = spow(Math.cos(th), 2 / (ex || 2)), s = spow(Math.sin(th), 2 / (ex || 2)), m = mod ? mod(th, y) : 0;
    out.push([(cx || 0) + (rx + m) * c, y, (cz || 0) + (rz + m * 0.6) * s]);
  }
  return out;
}
const angFront = (th) => Math.atan2(Math.sin(th), Math.cos(th));   // 0 = front

function buildHuman(o, lo) {
  const G = new Geo(), K = lo ? 10 : 22, KL = lo ? 7 : 14;
  const fem = !!o.female, outfit = o.outfit || 'jacket', tact = outfit === 'tactical', pol = outfit === 'police';
  const C = MT.cloth, topM = outfit === 'jacket' && o.leather ? MT.leather : C;
  const longSleeve = !(outfit === 'casual' || outfit === 'dress'), bare = outfit === 'dress';

  /* torso: [y, depth, width, forward] */
  const T = fem
    ? [[0.468, 0.038, 0.05, -0.004], [0.5, 0.062, 0.09, -0.006], [0.535, 0.067, 0.097, -0.008], [0.575, 0.055, 0.079, -0.002], [0.615, 0.046, 0.063, 0], [0.665, 0.05, 0.069, 0.003], [0.715, 0.058, 0.08, 0.006], [0.76, 0.055, 0.088, 0.002], [0.797, 0.046, 0.092, -0.003], [0.822, 0.033, 0.058, -0.004], [0.838, 0.026, 0.029, -0.004]]
    : [[0.468, 0.04, 0.052, -0.004], [0.5, 0.06, 0.082, -0.005], [0.535, 0.063, 0.089, -0.005], [0.575, 0.058, 0.082, 0], [0.615, 0.053, 0.075, 0], [0.665, 0.06, 0.087, 0.002], [0.715, 0.07, 0.101, 0.004], [0.76, 0.067, 0.107, 0.001], [0.797, 0.054, 0.1, -0.004], [0.822, 0.039, 0.064, -0.005], [0.838, 0.03, 0.034, -0.004]];
  const bw = o.broad ? 1.08 : 1, pad = tact ? 0.014 : (pol ? 0.008 : 0);
  const tBone = (y) => (y < 0.548 ? [0, 0, 0] : y < 0.6 ? [0, 1, (y - 0.548) / 0.052] : y < 0.645 ? [1, 1, 0] : y < 0.7 ? [1, 2, (y - 0.645) / 0.055] : [2, 2, 0]);
  const ys = lo ? [0.468, 0.52, 0.575, 0.615, 0.69, 0.76, 0.8, 0.838] : [0.468, 0.485, 0.505, 0.535, 0.562, 0.578, 0.6, 0.625, 0.655, 0.69, 0.715, 0.74, 0.765, 0.785, 0.803, 0.822, 0.838];
  const chestMod = fem ? (th, y) => 0.011 * bell(y - 0.713, 0.026) * (bell(angFront(th) - 0.55, 0.42) + bell(angFront(th) + 0.55, 0.42)) : null;
  const torso = ys.map((y) => { const r = lerpRows(T, y); return ellRing(y, r[1] * bw, r[2] * bw, r[3], 0, K, 2.35, chestMod); });
  const waist = outfit === 'dress' ? 0.6 : 0.575;
  G.loft(torso, true, (i, k) => {
    const y = (ys[i] + ys[i + 1]) / 2, th = angFront((k + 0.5) / K * Math.PI * 2);
    if (y < waist) return outfit === 'dress' ? [2, C] : [3, C];
    if (!lo) {
      if (outfit === 'suit' && y > 0.67 && Math.abs(th) < (y - 0.67) * 3.4) return Math.abs(th) < 0.085 ? [5, C] : [12, C];      // shirt V and tie
      if (outfit === 'jacket' && y > 0.68 && Math.abs(th) < (y - 0.68) * 1.9) return [12, C];                                    // open front
      if (outfit === 'jacket' && Math.abs(th) < 0.07 && y < 0.69) return [7, MT.metal];                                          // zip
      if (outfit === 'police' && Math.abs(th) < 0.06) return [7, C];
    }
    return [2, topM];
  }, (i, k, p) => tBone(p[1]), true);
  // belt
  if (!bare && !lo) { const r = lerpRows(T, 0.575); G.loft([ellRing(0.566, r[1] * bw + 0.0035, r[2] * bw + 0.0035, r[3], 0, K, 2.35), ellRing(0.586, r[1] * bw + 0.0035, r[2] * bw + 0.0035, r[3], 0, K, 2.35)], true, () => [7, MT.leather], () => [0, 1, 0.4]); G.blob(r[1] * bw + 0.004, 0.576, 0, 0.004, 0.008, 0.012, 10, MT.metal, { e: 0.4, nu: 8, nv: 4, bone: [0, 1, 0.4] }); }
  // protective vest
  if (tact || pol) {
    const vy = lo ? [0.625, 0.71, 0.79] : [0.62, 0.66, 0.70, 0.74, 0.775, 0.8];
    G.loft(vy.map((y) => { const r = lerpRows(T, y); return ellRing(y, r[1] * bw + pad, r[2] * bw + pad * 0.7, r[3], 0, K, 2.6); }), true, () => [9, MT.plastic], (i, k, p) => tBone(p[1]), false);
    const fx = lerpRows(T, 0.67)[1] * bw + pad;
    if (tact && !lo) for (const z of [-0.042, 0, 0.042]) G.blob(fx + 0.006, 0.65, z, 0.012, 0.026, 0.017, 9, C, { e: 0.35, nu: 10, nv: 6, bone: [1, 2, 0.3] });
    if (pol && !lo) { G.blob(fx + 0.001, 0.745, -0.038, 0.004, 0.014, 0.012, 11, MT.metal, { e: 0.6, nu: 8, nv: 5, bone: [2, 2, 0] }); G.blob(fx - 0.004, 0.762, 0.052, 0.012, 0.022, 0.011, 7, MT.plastic, { e: 0.3, nu: 8, nv: 5, bone: [2, 2, 0] }); }
    if (!lo) for (const s of [-1, 1]) G.blob(-0.01, 0.575, s * (lerpRows(T, 0.575)[2] * bw + 0.008), 0.022, 0.022, 0.012, 7, MT.leather, { e: 0.35, nu: 8, nv: 5, bone: [0, 0, 0] });
  }
  // collar
  if (!lo && (outfit === 'jacket' || outfit === 'police' || outfit === 'suit' || outfit === 'coat')) G.loft([ellRing(0.822, 0.041, 0.047, -0.004, 0, K, 2), ellRing(0.846, 0.034, 0.038, -0.007, 0, K, 2)], true, (i, k) => (Math.abs(angFront((k + 0.5) / K * Math.PI * 2)) < 0.45 ? null : [outfit === 'suit' ? 12 : 2, topM]), () => [2, 3, 0.4]);

  /* neck */
  G.loft([[0.815, 0.031], [0.842, 0.029], [0.872, 0.029], [0.89, 0.031]].map((n) => ellRing(n[0], n[1], n[1] * (fem ? 0.9 : 1.02), 0.002, 0, lo ? 8 : 14, 2)), true, () => [0, MT.skin], (i) => (i === 0 ? [2, 3, 0.4] : i === 1 ? [3, 3, 0] : [3, 4, i === 2 ? 0.5 : 1]), false);

  /* head with face */
  const HK = lo ? 10 : 26, hy = lo ? [0.866, 0.885, 0.915, 0.946, 0.975, 1.0] : [0.866, 0.871, 0.877, 0.885, 0.894, 0.903, 0.913, 0.924, 0.935, 0.946, 0.955, 0.965, 0.975, 0.985, 0.994, 1.0];
  const face = lo ? null : (th, y) => -0.0075 * bell(y - 0.946, 0.009) * (bell(angFront(th) - 0.4, 0.2) + bell(angFront(th) + 0.4, 0.2))     // eye sockets
    + 0.0035 * bell(y - 0.962, 0.006) * bell(angFront(th), 0.7)                                                                              // brow ridge
    + 0.003 * bell(y - 0.878, 0.007) * bell(angFront(th), 0.3) * (fem ? 0.4 : 1);                                                             // chin
  const jaw = fem ? 0.93 : 1;
  G.loft(hy.map((y) => { const r = lerpRows(HEAD, y); return ellRing(y, r[1], r[2] * (y < 0.91 ? jaw : 1), r[3], 0, HK, 2.1, face); }), true, () => [0, MT.skin], () => [4, 4, 0], true);
  if (!lo) {
    const hb = [4, 4, 0];
    // nose: bridge to tip
    G.loft([[0.958, 0.058, 0.0035], [0.94, 0.064, 0.0048], [0.926, 0.0705, 0.0072], [0.919, 0.066, 0.0085], [0.916, 0.056, 0.005]].map((n) => ellRing(n[0], 0.0075, n[2], n[1] - 0.004, 0, 8, 2)), true, () => [0, MT.skin], () => hb, true);
    for (const s of [-1, 1]) {
      G.blob(0.0505, 0.9465, s * 0.0215, 0.007, 0.0058, 0.0105, 6, MT.plastic, { nu: 10, nv: 6, bone: hb });        // eyeball
      G.blob(0.0572, 0.9462, s * 0.0212, 0.0022, 0.0038, 0.0042, 7, MT.plastic, { nu: 8, nv: 5, bone: hb });        // iris
      G.blob(0.0562, 0.9535, s * 0.0218, 0.0042, 0.0026, 0.0125, 0, MT.skin, { nu: 8, nv: 4, bone: hb });           // lid
      G.blob(0.0578, 0.963, s * 0.0232, 0.0032, 0.0021, 0.0142, 1, MT.hair, { nu: 8, nv: 4, bone: hb });            // eyebrow
      G.blob(-0.002, 0.934, s * 0.056, 0.011, 0.021, 0.0065, 0, MT.skin, { nu: 10, nv: 8, bone: hb });              // ear
      G.blob(-0.0035, 0.933, s * 0.0615, 0.0055, 0.011, 0.002, 8, MT.skin, { nu: 6, nv: 5, bone: hb });
    }
    G.blob(0.0567, 0.9045, 0, 0.0042, 0.0031, 0.0158, 8, MT.skin, { nu: 10, nv: 5, bone: hb });                     // upper lip
    G.blob(0.0553, 0.8985, 0, 0.0042, 0.0034, 0.0132, 8, MT.skin, { nu: 10, nv: 5, bone: hb });                     // lower lip
  }

  /* hair, hats */
  const hs = o.hair, hb = [4, 4, 0];
  const shell = (line, top, inflate, slot, mat, lift) => {
    const nv = lo ? 3 : 7, rings = [];
    for (let j = 0; j <= nv; j++) {
      const ring = [];
      for (let k = 0; k < HK; k++) {
        const th = k / HK * Math.PI * 2, a = Math.abs(angFront(th)), y0 = line(a), y = y0 + (top - y0) * Math.pow(j / nv, 0.75), r = lerpRows(HEAD, Math.min(y, 0.999)), up = y > 0.996 ? 0.35 : 1;
        const grow = inflate + (lift ? lift(a, y) : 0);
        ring.push([r[3] + (r[1] * up + grow) * Math.cos(th), y, (r[2] * up + grow) * Math.sin(th)]);
      }
      rings.push(ring);
    }
    G.loft(rings, true, () => [slot, mat], () => hb, 2);
  };
  const hairline = (a) => (a < 0.75 ? 0.9775 - a * 0.004 : a < 1.7 ? 0.975 - (a - 0.75) * 0.04 : 0.937 - (a - 1.7) * 0.033);
  if (o.helmet) {
    shell((a) => (a < 1.0 ? 0.972 : 0.972 - Math.min(0.05, (a - 1.0) * 0.08)), 1.022, 0.012, 9, MT.plastic);
    if (!lo) { G.loft([0.966, 0.976].map((y) => ellRing(y, 0.077, 0.07, 0, 0, HK, 2)), true, () => [7, MT.plastic], () => hb); if (tact) { G.blob(0.07, 0.985, 0, 0.008, 0.012, 0.03, 7, MT.glass, { e: 0.4, nu: 10, nv: 5, bone: hb }); for (const s of [-1, 1]) G.blob(0, 0.935, s * 0.066, 0.018, 0.024, 0.008, 9, MT.plastic, { e: 0.6, nu: 10, nv: 6, bone: hb }); } }
  } else if (o.cap) {
    shell((a) => (a < 1.1 ? 0.972 : 0.95), 1.016, 0.0075, 9, C);
    G.blob(0.068, 0.979, 0, 0.03, 0.0028, 0.038, 9, C, { e: 0.8, nu: 12, nv: 4, bone: hb });
    if (hs >= 0) shell((a) => (a < 1.5 ? 0.95 : hairline(a)), 0.962, 0.004, 1, MT.hair);
    if (pol && !lo) G.blob(0.064, 0.993, 0, 0.003, 0.008, 0.008, 11, MT.metal, { nu: 8, nv: 5, bone: hb });
  } else if (hs >= 0) {
    if (hs === 4) shell(hairline, 1.003, 0.0018, 1, MT.hair);                                   // buzz cut
    else shell(hairline, 1.004, 0.0055, 1, MT.hair, hs === 3 ? (a, y) => 0.011 * bell(a, 0.8) * bell(y - 0.985, 0.02) : hs === 0 ? (a, y) => 0.003 * bell(y - 0.98, 0.025) : (a) => 0.004 * Math.min(1, a / 1.5));
    if (hs === 1 || hs === 5) {   // long / shoulder length: a fall of hair round the back and sides
      const low = hs === 1 ? 0.79 : 0.868, n = lo ? 3 : 7, m = lo ? 8 : 18, rings = [];
      for (let j = 0; j <= n; j++) { const t = j / n, y = 0.956 - (0.956 - low) * t, ring = []; for (let k = 0; k <= m; k++) { const th = 1.25 + (Math.PI * 2 - 2.5) * k / m, back = Math.max(0, -Math.cos(th)); ring.push([-0.004 + (0.066 - 0.018 * t) * Math.cos(th) - back * t * 0.012, y + Math.abs(Math.sin(th)) * 0.004, (0.062 + 0.008 * Math.sin(t * Math.PI) - 0.012 * t * t) * Math.sin(th)]); } rings.push(ring); }
      G.loft(rings, false, () => [1, MT.hair], (i, k, p) => (p[1] > 0.88 ? [4, 4, 0] : [4, 2, Math.min(1, (0.88 - p[1]) * 12)]));
    }
    if (hs === 2) { G.blob(-0.066, 0.968, 0, 0.026, 0.024, 0.026, 1, MT.hair, { nu: lo ? 7 : 12, nv: lo ? 5 : 8, bone: hb }); if (!lo) G.blob(-0.052, 0.966, 0, 0.012, 0.014, 0.018, 5, C, { nu: 8, nv: 5, bone: hb }); }
  }
  if (o.glasses && !lo) {
    for (const s of [-1, 1]) { G.blob(0.0625, 0.9465, s * 0.022, 0.0016, 0.0062, 0.0112, 7, MT.glass, { e: 0.6, nu: 10, nv: 5, bone: hb }); G.rod([0.061, 0.95, s * 0.037], [0.0, 0.945, s * 0.06], 0.0013, 0.0013, 5, 7, MT.metal, { bone: hb }); }
    G.rod([0.063, 0.951, -0.009], [0.063, 0.951, 0.009], 0.0012, 0.0012, 5, 7, MT.metal, { bone: hb });
  }
  if (o.phones && !lo) { for (const s of [-1, 1]) G.blob(0, 0.938, s * 0.064, 0.016, 0.022, 0.009, 7, MT.plastic, { e: 0.7, nu: 10, nv: 6, bone: hb }); const band = []; for (let k = 0; k <= 10; k++) { const a = -Math.PI / 2 + Math.PI * k / 10; band.push([0, 0.945 + 0.064 * Math.cos(a), 0.064 * Math.sin(a)]); } for (let k = 0; k < 10; k++) G.rod(band[k], band[k + 1], 0.0035, 0.0035, 6, 7, MT.plastic, { bone: hb }); }

  /* arms and hands */
  for (const s of [-1, 1]) {
    const A = s < 0 ? HB.armL : HB.armR, F = A + 1, H = A + 2, sz = fem ? 0.098 : 0.112, slim = fem ? 0.84 : 1;
    const rows = [[0.478, 0.0155, 0.0175, 0.132], [0.5, 0.017, 0.019, 0.131], [0.545, 0.022, 0.0225, 0.1285], [0.595, 0.0245, 0.024, 0.125], [0.62, 0.022, 0.0225, 0.123], [0.632, 0.0215, 0.022, 0.122], [0.65, 0.022, 0.0225, 0.121], [0.69, 0.0255, 0.0255, 0.117], [0.735, 0.027, 0.027, 0.112], [0.772, 0.0295, 0.0285, 0.106], [0.797, 0.026, 0.024, 0.098], [0.81, 0.013, 0.012, 0.09]];
    const ay = lo ? [0.478, 0.545, 0.632, 0.69, 0.772, 0.81] : rows.map((r) => r[0]);
    const thick = longSleeve ? 1.1 : 1;
    const rings = ay.map((y) => { const r = lerpRows(rows, y), k = y > 0.5 ? thick * slim : slim; return ellRing(y, r[1] * k, r[2] * k, 0, s * (r[3] - 0.112 + sz), KL, 2); });
    const aBone = (y) => (y > 0.785 ? [A, 2, 0.45] : y > 0.66 ? [A, A, 0] : y > 0.605 ? [A, F, Math.min(1, (0.66 - y) / 0.055)] : y > 0.49 ? [F, F, 0] : [F, H, 0.5]);
    G.loft(rings, true, (i) => { const y = (ay[i] + ay[i + 1]) / 2; if (!longSleeve && y < 0.7) return [0, MT.skin]; return [2, topM]; }, (i, k, p) => aBone(p[1]), true);
    const hz = s * (0.132 - 0.112 + sz), skinS = o.gloves ? [9, MT.leather] : [0, MT.skin], hbone = [H, H, 0];
    G.loft([[0.482, 0.012, 0.015], [0.465, 0.0095, 0.0205], [0.442, 0.0105, 0.0235], [0.423, 0.0095, 0.022], [0.405, 0.008, 0.0195], [0.39, 0.006, 0.014]].map((r) => ellRing(r[0], r[1] * slim, r[2] * slim, 0.002, hz, lo ? 6 : 12, 2.8)), true, () => skinS, () => hbone, true);
    if (!lo) {
      G.rod([0.008, 0.462, hz - s * 0.014], [0.022, 0.428, hz - s * 0.022], 0.0062, 0.0048, 7, skinS[0], skinS[1], { bone: hbone });   // thumb
      for (const fz of [-0.012, -0.004, 0.004, 0.012]) G.rod([0.002, 0.414, hz + fz], [0.012, 0.39 + Math.abs(fz) * 0.4, hz + fz], 0.0058, 0.0048, 6, skinS[0], skinS[1], { bone: hbone });
      if (longSleeve) G.loft([0.487, 0.505].map((y) => ellRing(y, 0.0196 * slim, 0.0215 * slim, 0, hz, KL, 2)), true, () => [2, topM], () => [F, F, 0]);
    }
  }

  /* legs and shoes */
  for (const s of [-1, 1]) {
    const Th = s < 0 ? HB.thighL : HB.thighR, Sh = Th + 1, Ft = Th + 2, z = s * 0.052, slim = fem ? 0.93 : 1;
    const rows = [[0.052, 0.022, 0.022, 0], [0.08, 0.022, 0.022, 0], [0.13, 0.027, 0.027, -0.004], [0.19, 0.037, 0.035, -0.008], [0.235, 0.038, 0.036, -0.007], [0.27, 0.032, 0.033, -0.001], [0.285, 0.032, 0.033, 0.002], [0.3, 0.033, 0.034, 0.001], [0.36, 0.041, 0.041, 0], [0.43, 0.051, 0.047, -0.001], [0.485, 0.057, 0.05, -0.004], [0.525, 0.05, 0.044, -0.004]];
    const ly = lo ? [0.052, 0.19, 0.285, 0.36, 0.485, 0.525] : rows.map((r) => r[0]);
    const cuff = bare ? 1 : 1.06;
    const rings = ly.map((y) => { const r = lerpRows(rows, y), k = slim * cuff + (!bare && y < 0.12 ? 0.14 : 0); return ellRing(y, r[1] * k, r[2] * k, r[3], z + (y > 0.47 ? s * 0.004 : 0), KL, 2); });
    const lBone = (y) => (y > 0.49 ? [Th, 0, 0.4] : y > 0.31 ? [Th, Th, 0] : y > 0.255 ? [Th, Sh, Math.min(1, (0.31 - y) / 0.055)] : y > 0.07 ? [Sh, Sh, 0] : [Sh, Ft, 0.5]);
    G.loft(rings, true, () => (bare ? [0, MT.skin] : [3, C]), (i, k, p) => lBone(p[1]), true);
    if (tact && !lo) G.blob(0.033, 0.285, z, 0.013, 0.03, 0.024, 7, MT.plastic, { e: 0.7, nu: 10, nv: 6, bone: [Sh, Th, 0.5] });
    // shoe: rings running heel to toe, with a flat dark sole
    const F = [[-0.038, 0.03, 0.018], [-0.028, 0.056, 0.026], [-0.002, 0.062, 0.028], [0.022, 0.05, 0.029], [0.05, 0.036, 0.031], [0.075, 0.03, 0.028], [0.092, 0.02, 0.017]];
    const sn = lo ? 8 : 14, shoe = F.map((f) => { const out = []; for (let k = 0; k < sn; k++) { const a = k / sn * Math.PI * 2, c = Math.cos(a), sa = Math.sin(a); out.push([f[0], 0.005 + (sa > 0 ? spow(sa, 0.8) * (f[1] - 0.005) : spow(sa, 0.3) * 0.005), z + spow(c, 0.7) * f[2]]); } return out; });
    G.loft(shoe, true, (i, k) => (Math.sin((k + 0.5) / sn * Math.PI * 2) < -0.05 ? [7, MT.rubber] : [4, MT.leather]), () => [Ft, Ft, 0], true);
  }

  /* outfit extras */
  if (outfit === 'hoodie') { G.blob(-0.052, 0.815, 0, 0.034, 0.042, 0.058, 2, C, { e: 0.9, nu: lo ? 8 : 14, nv: lo ? 5 : 9, bone: [2, 2, 0] }); if (!lo) { for (const s of [-1, 1]) G.rod([0.062, 0.8, s * 0.014], [0.07, 0.72, s * 0.017], 0.0022, 0.0022, 5, 6, C, { bone: [2, 2, 0] }); G.blob(0.05, 0.622, 0, 0.012, 0.028, 0.05, 2, C, { e: 0.5, nu: 12, nv: 6, bone: [1, 1, 0] }); } }
  if (outfit === 'coat' || outfit === 'dress') {
    const long = outfit === 'coat', hem = long ? 0.3 : 0.36, n = lo ? 3 : 6, rings = [];
    for (let j = 0; j <= n; j++) {
      const t = j / n, y = 0.585 - (0.585 - hem) * t, r = lerpRows(T, Math.max(0.54, y)), grow = long ? 0.009 + t * 0.018 : 0.006 + t * 0.028;
      // below the waist the skirt keeps the hip width (plus flare), so the thighs stay inside it
      rings.push(ellRing(y, Math.max(r[1] * bw, y < 0.54 ? 0.064 : 0) + grow, Math.max(r[2] * bw, y < 0.54 ? 0.1 : 0) + grow, r[3], 0, K, 2.2));
    }
    G.loft(rings, true, (i, k) => (long && Math.abs(angFront((k + 0.5) / K * Math.PI * 2)) < 0.11 && i > 0 ? null : [2, C]), (i, k, p) => { const d = Math.min(0.75, Math.max(0, (0.53 - p[1]) * 3.6)); return [0, p[2] < 0 ? 11 : 14, d * Math.min(1, Math.abs(p[2]) / 0.05 + 0.25)]; });
  }
  if (o.bag && !lo) { G.blob(-0.102, 0.7, 0, 0.042, 0.078, 0.062, 9, C, { e: 0.55, nu: 14, nv: 10, bone: [2, 1, 0.3] }); for (const s of [-1, 1]) { G.rod([-0.07, 0.76, s * 0.052], [0.0, 0.825, s * 0.066], 0.006, 0.006, 6, 9, C, { bone: [2, 2, 0] }); G.rod([0.0, 0.825, s * 0.066], [0.069, 0.72, s * 0.058], 0.006, 0.006, 6, 9, C, { bone: [2, 2, 0] }); } }
  return G;
}
// things held in the right hand (modelled hanging from the hand: -y points where the arm points)
function buildItem(kind, lo) {
  const G = new Geo(), H = HBIND[HB.handR], at = (x, y, z) => [H[0] + x, H[1] + y, H[2] + z], b = [HB.item, HB.item, 0];
  const box = (x, y, z, rx, ry, rz, slot, mat) => { const p = at(x, y, z); G.blob(p[0], p[1], p[2], rx, ry, rz, slot, mat, { e: 0.25, nu: lo ? 8 : 10, nv: lo ? 4 : 6, bone: b }); };
  if (kind === 'pistol') { box(0.016, -0.078, 0, 0.0095, 0.052, 0.0085, 10, MT.metal); box(-0.008, -0.045, 0, 0.022, 0.013, 0.0075, 7, MT.plastic); box(0.014, -0.128, 0, 0.004, 0.006, 0.004, 11, MT.glow); }
  else if (kind === 'rifle') { box(0.016, -0.075, 0, 0.017, 0.1, 0.012, 10, MT.metal); G.rod(at(0.022, -0.17, 0), at(0.022, -0.255, 0), 0.0055, 0.0055, 8, 10, MT.metal, { bone: b }); box(-0.02, -0.1, 0, 0.032, 0.014, 0.007, 7, MT.plastic); box(0.004, 0.06, 0, 0.014, 0.05, 0.009, 7, MT.plastic); box(0.04, -0.07, 0, 0.007, 0.028, 0.006, 7, MT.plastic); box(0.022, -0.258, 0, 0.007, 0.008, 0.007, 11, MT.glow); }
  else if (kind === 'blade') { G.rod(at(0.0, -0.02, 0), at(0.0, -0.075, 0), 0.0085, 0.0085, 8, 7, MT.leather, { bone: b }); box(0.0, -0.079, 0, 0.018, 0.004, 0.012, 3, MT.metal); box(0.0, -0.19, 0, 0.012, 0.11, 0.0022, 11, MT.glow); }
  else if (kind === 'umbrella') {
    const n = lo ? 3 : 5, m = lo ? 8 : 16, rings = [];
    for (let j = 0; j <= n; j++) { const t = j / n, r = 0.36 * Math.sin(Math.min(1, 1 - t * 0.97) * Math.PI / 2), y = 1.1 + 0.11 * Math.sin(t * Math.PI / 2), ring = []; for (let k = 0; k < m; k++) { const a = k / m * Math.PI * 2, sc = 1 - (1 - t) * (k % 2) * 0.05; ring.push([Math.cos(a) * r * sc, y - (1 - t) * (k % 2 ? 0.02 : 0), 0.1 + Math.sin(a) * r * sc]); } rings.push(ring); }
    G.loft(rings, true, (i, k) => [13, MT.plastic], () => [HB.brolly, HB.brolly, 0]);
    G.rod([0.01, 0.55, 0.1], [0, 1.23, 0.1], 0.005, 0.005, 7, 3, MT.metal, { bone: [HB.brolly, HB.brolly, 0] });
    G.rod([0.012, 0.52, 0.1], [0.01, 0.58, 0.1], 0.009, 0.009, 7, 7, MT.leather, { bone: [HB.brolly, HB.brolly, 0] });
  }
  return G;
}

// joint rotations for this moment -> one world matrix per bone (scale included)
const _rot = [];
function poseHuman(o, out) {
  const sp = Math.min(1, o.speed || 0), ph = o.phase || 0, dead = !!o.dead, H = o.h || 24, t = o.t || 0;
  const rx = [], ry = [], rz = [], off = [];   // pitch (swing forward +), yaw, roll per bone
  for (let i = 0; i < 19; i++) { rx[i] = 0; ry[i] = 0; rz[i] = 0; }
  let px = 0, py = 0;
  const S = Math.sin(ph), Cs = Math.cos(ph);
  if (o.ride) {
    const sport = o.ride === 'sport', chop = o.ride === 'chopper';
    const lean = sport ? -0.72 : chop ? 0.14 : -0.12;
    rx[1] = lean * 0.5; rx[2] = lean * 0.5; rx[3] = -lean * 0.45; rx[4] = -lean * 0.4;
    for (const s of [0, 3]) { rx[11 + s] = chop ? 1.55 : o.ride === 'scooter' ? 1.5 : 1.25; rx[12 + s] = chop ? -1.0 : o.ride === 'scooter' ? -1.45 : -1.75; rx[13 + s] = 0.25; rz[11 + s] = (s ? -1 : 1) * 0.12; }
    const reach = sport ? 1.55 : chop ? 1.28 : 0.85;
    rx[5] = rx[8] = reach - lean * 0.6; rx[6] = rx[9] = chop ? 0.12 : sport ? 0.25 : 0.65; rz[5] = 0.14; rz[8] = -0.14;
  } else if (dead) {
    rx[5] = 0.5; rx[8] = -0.3; rz[5] = 0.5; rz[8] = -0.7; rx[6] = 0.6; rx[9] = 0.3; rx[11] = 0.35; rx[14] = -0.15; rx[12] = -0.5; rz[4] = 0.25;
  } else {
    const run = Math.max(0, (sp - 0.55) / 0.45), amp = 0.42 * Math.min(1, sp * 1.8) + 0.38 * run;
    py = -0.008 * sp + Math.abs(Cs) * (0.014 + run * 0.018) * sp;
    const lean = -(0.02 + 0.07 * sp + 0.17 * run);
    rx[1] = lean * 0.5; rx[2] = lean * 0.5 + Math.sin(t * 1.7) * 0.012 * (1 - sp); rx[3] = -lean * 0.3; rx[4] = -lean * 0.45;
    ry[0] = S * 0.08 * sp; ry[2] = -S * 0.16 * sp; ry[4] = S * 0.05 * sp;
    for (const [s, q] of [[0, ph], [3, ph + Math.PI]]) {
      const swing = Math.sin(q) * amp, lift = Math.max(0, Math.sin(q + 1.75));
      rx[11 + s] = swing + run * 0.18; rx[12 + s] = -(0.05 + lift * (1.05 + 0.65 * run) * Math.min(1, sp * 1.6)); rx[13 + s] = -(rx[11 + s] + rx[12 + s]) * 0.65;
    }
    for (const [s, q, side] of [[0, ph + Math.PI, -1], [3, ph, 1]]) {
      const swing = Math.sin(q) * (0.38 * Math.min(1, sp * 1.8) + 0.42 * run);
      rx[5 + s] = swing - 0.02; rx[6 + s] = 0.16 + run * 1.15 + sp * 0.18 + Math.max(0, swing) * 0.4; rz[5 + s] = -side * (0.035 + 0.05 * run + (o.wide ? 0.1 : 0));
    }
    if (o.aim || o.swing > 0) {   // bring the weapon up
      if (o.rifle && !o.melee) { rx[8] = 0.55 - lean; rx[9] = 1.05; rz[8] = 0.14; rx[5] = 1.3 - lean; rx[6] = 0.45; rz[5] = -0.5; ry[2] += -0.25; ry[4] += 0.22; }
      else if (!o.melee) { rx[8] = 1.5 - lean; rx[9] = 0.04; rz[8] = 0.1; rx[5] = 1.36 - lean; rx[6] = 0.36; rz[5] = -0.5; }
      else if (o.swing > 0) { const f = 1 - o.swing / 0.2; rx[8] = 2.3 - f * 1.8; rx[9] = 0.5; rz[8] = 0.5 - f * 1.1; ry[2] += 0.5 - f; }
    }
    if (o.umbrella) { rx[8] = 0.55; rx[9] = 1.7; rz[8] = 0.02; }
  }
  if (o.tumble) {   // dodge roll: curl into a ball part-way round
    const k = Math.min(1, Math.abs(Math.sin(o.tumble / 2)) * 1.6), mix = (a, i, v) => { a[i] += (v - a[i]) * k; };
    for (const [i, v] of [[1, -0.6], [2, -0.6], [3, -0.4], [4, -0.3], [11, 1.9], [14, 1.9], [12, -2.2], [15, -2.2], [13, 0.35], [16, 0.35], [5, 1.0], [8, 1.0], [6, 1.5], [9, 1.5]]) mix(rx, i, v);
    for (const i of [0, 2, 4]) mix(ry, i, 0);
  }
  // the gun stays pointing where the arm aims
  if (o.gun && o.aim && !o.melee) rx[17] = Math.PI / 2 - (rx[8] + rx[9]) - (rx[1] + rx[2]);
  if (o.melee) rx[17] = o.swing > 0 ? 0.5 : 0.35;

  const s = H;
  const root = o.root || xfFrom(o.yaw || 0, 0, dead ? 1.52 : 0, o.x, o.y + (dead ? H * 0.09 : 0), o.z);
  let R0 = root;
  if (o.tumble) { const c = xfMul(root, xfFrom(0, -o.tumble, 0, 0, H * 0.34, 0)); R0 = xfMul(c, xfFrom(0, 0, 0, 0, -H * 0.34, 0)); }
  if (o.sink) R0[10] -= H * 0.5;
  const local = [];
  for (let i = 0; i < 19; i++) {
    const p = HPARENT[i], B = HBIND[i], P = p >= 0 ? HBIND[p] : [0, 0, 0];
    let tx = B[0] - P[0], ty = B[1] - P[1], tz = B[2] - P[2];
    if (o.female && (i === 5 || i === 8)) tz *= 0.875;
    if (i === 0) { tx += px; ty += py; if (o.ride) { ty = o.seat === undefined ? 0.36 : o.seat; } }
    const M = rotZYX(rx[i], ry[i], rz[i], tx, ty, tz);
    if (i === 4 && o.bighead) for (let k = 0; k < 9; k++) M[k] *= 2.1;
    local[i] = p >= 0 ? xfMul(local[p], M) : M;
  }
  for (let i = 0; i < 19; i++) {
    // skin matrix = root * scale * bone * (-bind)
    const L = local[i], B = HBIND[i];
    const tx = L[9] - (L[0] * B[0] + L[1] * B[1] + L[2] * B[2]), ty = L[10] - (L[3] * B[0] + L[4] * B[1] + L[5] * B[2]), tz = L[11] - (L[6] * B[0] + L[7] * B[1] + L[8] * B[2]);
    const o12 = i * 12;
    for (let r = 0; r < 3; r++) {
      const a = R0[r * 3], b = R0[r * 3 + 1], c = R0[r * 3 + 2];
      out[o12 + r * 4] = (a * L[0] + b * L[3] + c * L[6]) * s;
      out[o12 + r * 4 + 1] = (a * L[1] + b * L[4] + c * L[7]) * s;
      out[o12 + r * 4 + 2] = (a * L[2] + b * L[5] + c * L[8]) * s;
      out[o12 + r * 4 + 3] = (a * tx + b * ty + c * tz) * s + R0[9 + r];
    }
  }
  if (o.tumble) {   // at every angle the lowest part of the body rests on the road, never under it
    let low = Infinity;
    for (const [i, p, r] of rollPoints()) { const a = i * 12; low = Math.min(low, out[a + 4] * p[0] + out[a + 5] * p[1] + out[a + 6] * p[2] + out[a + 7] - r * H); }
    for (let i = 0; i < 19; i++) out[i * 12 + 7] += o.y - low;
  }
  return out;
}
let ROLL_POINTS = null;   // [bone, bind-space point, thickness] used to keep a rolling figure above ground
const rollPoints = () => ROLL_POINTS || (ROLL_POINTS = [[4, [0, 1, 0], 0], [4, HBIND[4], 0.065], [2, HBIND[2], 0.095], [0, HBIND[0], 0.085], [12, HBIND[12], 0.035], [15, HBIND[15], 0.035], [13, [0, 0, -0.052], 0], [16, [0, 0, 0.052], 0], [7, HBIND[7], 0.02], [10, HBIND[10], 0.02]]);
// local joint transform: yaw (about y), then roll (about x), then pitch (about z; + swings a hanging limb forward)
function rotZYX(pitch, yaw, roll, x, y, z) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll);
  // Rz(pitch) then Rx(roll)
  const a0 = cp, a1 = -sp * cr, a2 = sp * sr, a3 = sp, a4 = cp * cr, a5 = -cp * sr, a6 = 0, a7 = sr, a8 = cr;
  return [cy * a0 - sy * a6, cy * a1 - sy * a7, cy * a2 - sy * a8, a3, a4, a5, sy * a0 + cy * a6, sy * a1 + cy * a7, sy * a2 + cy * a8, x, y, z];
}

/* ====================================================================================================
   VEHICLES  (game units: +x forward, +y up, +z right)
   ==================================================================================================== */
// slots: 0 paint 1 second paint 2 glass 3 chrome 4 tyre 5 dark trim 6 headlamp 7 tail lamp 8 beacon A 9 beacon B
//        10 rim 11 canvas 12 plate 13 amber 14 interior 15 sign
// W = wheel bones 1..6, turret = bone 7
const TYRE = 0.92;   // drawn tyre radius relative to the wheel position table
/* side view of each car: nose/cowl/deck heights, roof, and the x positions of the glass house
   [windscreen base, roof front, roof rear, rear window base] */
const CAR_SPECS = {
  valkyrie: { L: 47, hw: 12, g: 2.6, nose: 7.2, cowl: 9.6, deck: 10.2, belt: 9.8, roof: 14.4, cab: [8.5, 1, -6, -15], tumble: 0.24, wing: 1, two: 'stripe' },
  sedan: { L: 46, hw: 11.6, g: 2.8, nose: 8.4, cowl: 10.6, deck: 11, belt: 10.5, roof: 16.2, cab: [9, 2.5, -8, -14], tumble: 0.2 },
  hatch: { L: 40, hw: 10.9, g: 2.8, nose: 8.2, cowl: 10.4, deck: 10.8, belt: 10.3, roof: 16.2, cab: [10, 3, -12, -18.5], tumble: 0.18, hatch: 1 },
  suv: { L: 50, hw: 12.5, g: 3.6, nose: 10, cowl: 12.4, deck: 12.6, belt: 12.4, roof: 20, cab: [12, 6, -20, -23.5], tumble: 0.13, hatch: 1, rails: 1, clad: 1 },
  pickup: { L: 54, hw: 12.5, g: 3.8, nose: 10, cowl: 12.2, deck: 12, belt: 12.2, roof: 19, cab: [14, 8, -2, -4.5], tumble: 0.14, bed: -6, clad: 1 },
  muscle: { L: 50, hw: 12.6, g: 2.7, nose: 9.2, cowl: 10.6, deck: 11, belt: 10.4, roof: 15, cab: [4, -2, -10, -16], tumble: 0.2, scoop: 1, two: 'stripe', wing: 2 },
  supercar: { L: 46, hw: 12.5, g: 2.2, nose: 6.2, cowl: 8.6, deck: 10, belt: 8.6, roof: 12.8, cab: [11, 1, -5, -15], tumble: 0.28, wing: 1, intakes: 1 },
  limo: { L: 64, hw: 12, g: 2.8, nose: 8.6, cowl: 10.6, deck: 11, belt: 10.5, roof: 16, cab: [18, 12, -18, -24], tumble: 0.18, pillars: [6, -2, -10], chromeLine: 1 },
  enforcer: { L: 49, hw: 12.4, g: 3, nose: 8.4, cowl: 10.8, deck: 11, belt: 10.8, roof: 16.6, cab: [10, 3.5, -8.5, -14.5], tumble: 0.18, two: 'police', bar: 1, push: 1 },
  metrocab: { L: 47, hw: 11.8, g: 3, nose: 8.8, cowl: 11, deck: 11.4, belt: 10.9, roof: 16.8, cab: [10, 4, -10, -15.5], tumble: 0.17, sign: 1, two: 'checker' },
  van: { L: 56, hw: 12.8, g: 3.4, nose: 11, cowl: 14, deck: 22, belt: 14, roof: 24, cab: [24, 17, -27, -28], tumble: 0.07, cargo: 1, clad: 1, sideGlass: 9 },
  mule: { L: 66, hw: 14.6, g: 4.6, nose: 13.5, cowl: 17, deck: 24, belt: 17, roof: 27, cab: [28, 22, -31, -33], tumble: 0.07, cargo: 1, clad: 1, push: 1, bar: 1, sideGlass: 12, two: 'band' }
};
const curve = (pts, x) => {   // piecewise linear through [[x,y]] ascending, lightly eased
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const p = pts[i - 1], q = pts[i], t = (x - p[0]) / (q[0] - p[0] || 1); return p[1] + (q[1] - p[1]) * (t * 0.7 + 0.3 * t * t * (3 - 2 * t)); }
  return pts[pts.length - 1][1];
};

function carBody(G, S, wheels, lo) {
  const hl = S.L / 2, hw = S.hw, g = S.g;
  const [xWS, xRF, xRR, xRW] = S.cab;
  const top = S.cargo
    ? [[-hl, S.belt - 1], [-hl + 2, S.belt], [xWS, S.cowl], [hl - 6, S.nose + 1.2], [hl - 2, S.nose], [hl, S.nose - 2.2]]
    : [[-hl, S.deck - 2.6], [-hl + 1.2, S.deck - 0.7], [-hl + 4, S.deck], [Math.max(-hl + 6, xRW), S.deck], [Math.max(-hl + 7, xRR), S.belt], [xWS, S.cowl], [hl * 0.66, (S.cowl + S.nose) / 2 + 0.5], [hl - 4, S.nose], [hl - 1.4, S.nose - 0.9], [hl, S.nose - 2.4]];
  top.sort((a, b) => a[0] - b[0]);
  const topY = (x) => { let y = curve(top, x); if (S.bed !== undefined && x < S.bed) y = Math.min(y, S.belt - 5.4); return y; };
  const halfW = (x) => {
    const u = Math.abs(x) / hl;
    let w = hw * (1 - 0.2 * Math.pow(u, 7) - 0.035 * u * u);
    for (const wh of wheels) { const d = Math.abs(x - wh[0]) / (wh[2] * 1.7); if (d < 1) w += 0.42 * (1 - d * d); }
    return w;
  };
  const xs = [];
  { const n = lo ? 16 : 46; for (let i = 0; i <= n; i++) xs.push(-hl + S.L * i / n); for (const wh of wheels) if (!lo) for (const k of [-1.22, -0.9, -0.45, 0, 0.45, 0.9, 1.22]) xs.push(wh[0] + wh[2] * k);
    if (!lo) { xs.push(-hl + 0.5, hl - 0.5); if (S.bed !== undefined) xs.push(S.bed - 0.05, S.bed + 0.05); } }
  xs.sort((a, b) => a - b);
  const X = xs.filter((x, i) => x >= -hl && x <= hl && (i === 0 || x - xs[i - 1] > 0.04));
  const rings = X.map((x) => {
    const u = Math.abs(x) / hl, yt = topY(x), yb = g + Math.pow(u, 8) * 1.8, w = halfW(x);
    let arch = -1;
    for (const wh of wheels) { const r = wh[2] * TYRE, R = r * 1.16, d = x - wh[0]; if (Math.abs(d) < R) arch = Math.max(arch, r + Math.sqrt(R * R - d * d) * 0.98); }
    const lift = (y, extra) => (arch > 0 ? Math.max(y, arch + (extra || 0)) : y);
    const fender = arch > 0 ? arch + 0.85 : -1;     // the wing always clears the tyre, even over a low bonnet
    const h = yt - yb;
    const half = [[0, yb], [w * 0.68, yb], [w * 0.95, lift(yb + 0.5, 0)], [w, lift(yb + h * 0.3, 0.1)], [w * 1.005, lift(yb + h * 0.55, 0.3)], [w * 0.985, lift(yb + h * 0.78, 0.55)], [w * 0.93, Math.max(yt - 0.55, fender)], [w * 0.77, Math.max(yt + 0.02, fender - 0.45)], [w * 0.45, yt + 0.28], [w * 0.22, yt + 0.34], [0, yt + 0.38]];
    const ring = half.map((p) => [x, p[1], p[0]]);
    for (let k = half.length - 2; k >= 1; k--) ring.push([x, half[k][1], -half[k][0]]);
    return ring;
  });
  const K = rings[0].length, H = 10;
  G.loft(rings, true, (i, k) => {
    const x = (X[i] + X[i + 1]) / 2, seg = k < H ? k : K - 1 - k;   // 0 floor ... 8 top centre
    if (seg === 0) return [5, MT.matte];
    if (seg === 1 || (S.clad && seg === 2)) return [5, MT.plastic];
    if (Math.abs(x) > hl - 2.4 && seg <= 2) return [5, MT.plastic];                                        // bumper lower edge
    if (S.two === 'police' && seg >= 2 && seg <= 5 && x > xRR - 2 && x < xWS - 1) return [1, MT.paint];     // white doors
    if (S.two === 'checker' && seg === 4 && x > -hl + 8 && x < hl - 9) return [Math.floor(x / 2.2) & 1 ? 5 : 1, MT.paint];
    if (S.two === 'band' && seg === 4) return [1, MT.paint];
    if (S.two === 'stripe' && seg === 8 && !lo) return [1, MT.paint];   // twin racing stripes
    if (S.chromeLine && seg === 5) return [3, MT.metal];
    if (S.bed !== undefined && x < S.bed - 0.5 && seg >= 6) return [5, MT.plastic];
    return [0, MT.paint];
  }, null, true);
  // dark liners behind the wheels
  for (const wh of wheels) for (const s of [-1, 1]) { if (s * wh[1] < 0) continue; G.blob(wh[0], wh[2] * TYRE, s * (Math.abs(wh[1]) - wh[2] * 0.55), wh[2] * TYRE * 1.08, wh[2] * TYRE * 1.08, 0.4, 5, MT.matte, { nu: lo ? 10 : 18, nv: lo ? 4 : 6, e: 0.95 }); }
  return { topY, halfW };
}

function carCabin(G, S, F, lo) {
  const [xWS, xRF, xRR, xRW] = S.cab, hl = S.L / 2;
  const roofPts = [[xRW, S.cargo ? S.deck : S.deck + 0.2], [xRR - (xRR - xRW) * 0.55, S.cargo ? S.roof - 0.6 : S.deck + (S.roof - S.deck) * (S.hatch ? 0.8 : 0.6)], [xRR, S.roof - 0.45], [(xRF + xRR) / 2, S.roof], [xRF, S.roof - 0.5], [xWS - (xWS - xRF) * 0.45, S.cowl + (S.roof - S.cowl) * 0.6], [xWS, S.cowl + 0.25]];
  roofPts.sort((a, b) => a[0] - b[0]);
  const xs = [];
  { const n = lo ? 10 : 30; for (let i = 0; i <= n; i++) xs.push(xRW + (xWS - xRW) * i / n); if (!lo) for (const x of [xRF, xRR, xRF - 0.6, xRR + 0.6, (xRF + xRR) / 2 - 0.55, (xRF + xRR) / 2 + 0.55, xWS - 0.7, xRW + 0.7].concat(...(S.pillars || []).map((p) => [p - 0.5, p + 0.5]))) xs.push(x); }
  xs.sort((a, b) => a - b);
  const X = xs.filter((x, i) => x >= xRW - 0.001 && x <= xWS + 0.001 && (i === 0 || x - xs[i - 1] > 0.05));
  const rings = X.map((x) => {
    const yt = curve(roofPts, x), base = Math.min(S.belt, F.topY(x)) - 0.25, bw = F.halfW(x) * 0.9, k = Math.max(0, Math.min(1, (yt - base) / (S.roof - S.belt))), tw = bw * (1 - S.tumble * k);
    const hh = yt - base;
    const half = [[bw, base], [bw * 0.985, base + hh * 0.12], [tw + (bw - tw) * 0.5, base + hh * 0.56], [tw, base + hh * 0.88], [tw * 0.86, yt - hh * 0.015], [tw * 0.5, yt + 0.22], [0, yt + 0.3]];
    const ring = half.map((p) => [x, p[1], p[0]]);
    for (let i = half.length - 2; i >= 0; i--) ring.push([x, half[i][1], -half[i][0]]);
    return ring;
  });
  const n = rings[0].length - 1, mid = (xRF + xRR) / 2;
  G.loft(rings, false, (i, k) => {
    const x = (X[i] + X[i + 1]) / 2, seg = k < n / 2 ? k : n - 1 - k;   // 0..5 from sill to roof centre
    if (seg === 0) return S.cargo ? [0, MT.paint] : [5, MT.plastic];
    const front = x > xRF + 0.2, rear = x < xRR - 0.2;
    if (seg >= 4) return (front && x < xWS - 0.45) || (rear && !S.cargo && x > xRW + 0.6) ? [2, MT.glass] : [0, MT.paint];
    if (seg === 3) return [0, MT.paint];
    if (S.cargo && x < xRF - S.sideGlass) return [0, MT.paint];
    if (Math.abs(x - mid) < 0.55 || (S.pillars || []).some((p) => Math.abs(x - p) < 0.5)) return [5, MT.plastic];
    if (Math.abs(x - xRF) < 0.6 && seg === 2) return [2, MT.glass];
    if (x > xWS - 1.5 || x < xRW + (S.hatch ? 1.2 : 3.2)) return [0, MT.paint];
    return [2, MT.glass];
  }, null, true);
  if (lo) return;
  // back window of a tall van / truck body
  if (S.cargo) for (const s of [-1, 1]) G.blob(xRW - 0.2, S.roof - 5, s * S.hw * 0.34, 0.25, 2.2, S.hw * 0.24, 2, MT.glass, { e: 0.3, nu: 10, nv: 6 });
}

function carDetail(G, S, F, wheels, lo) {
  const hl = S.L / 2, [xWS, xRF, xRR, xRW] = S.cab, I = F;
  const box = (x, y, z, rx, ry, rz, slot, mat, e) => G.blob(x, y, z, rx, ry, rz, slot, mat, { e: e === undefined ? 0.35 : e, nu: lo ? 8 : 12, nv: lo ? 4 : 7 });
  const nw = I.halfW(hl - 1.5), tw = I.halfW(-hl + 1.5), ny = I.topY(hl - 1.4), ty = I.topY(-hl + 1.5);
  for (const s of [-1, 1]) {
    box(hl - 0.8, ny - 1.3, s * nw * 0.63, 0.95, 0.66, nw * 0.17, 6, MT.lamp, 0.55);                        // headlamps
    box(-hl + 0.45, ty - 1.1, s * tw * 0.64, 0.6, 1.05, tw * 0.2, 7, MT.tail, 0.5);                          // tail lamps
    if (!lo) {
      box(hl - 0.35, ny - 2.7, s * nw * 0.7, 0.5, 0.3, nw * 0.11, 13, MT.glow);
      const mx = xWS - 1.6, my = S.belt + 1.1, mw = I.halfW(mx);
      box(mx, my, s * (mw + 1.35), 0.95, 0.85, 1.05, 0, MT.paint, 0.55); box(mx - 0.75, my, s * (mw + 1.35), 0.25, 0.62, 0.82, 2, MT.glass, 0.4);
      G.rod([mx + 0.3, my - 0.6, s * (mw - 0.6)], [mx, my - 0.2, s * (mw + 0.9)], 0.28, 0.28, 6, 5, MT.plastic);
      for (const dx of [(xRF + xRR) / 2 + 2.2, xRR + 1.6]) if (!S.cargo || dx > 0) box(dx, S.belt - 1.7, s * (I.halfW(dx) * 0.995 + 0.05), 1.0, 0.22, 0.16, 3, MT.metal);
      for (const lx of [xWS - 1.2, (xRF + xRR) / 2, xRR + 0.3]) { const w = I.halfW(lx); G.rod([lx, S.g + 1.4, s * (w * 1.0)], [lx, S.g + (S.belt - S.g) * 0.55, s * (w * 1.008)], 0.06, 0.06, 4, 5, MT.matte); G.rod([lx, S.g + (S.belt - S.g) * 0.55, s * (w * 1.008)], [lx, S.belt - 0.7, s * (w * 0.975)], 0.06, 0.06, 4, 5, MT.matte); }
      if (S.intakes) { box(-8, S.g + 3, s * (I.halfW(-8) - 0.1), 4, 1.3, 0.35, 5, MT.matte); box(11, S.g + 1.4, s * (I.halfW(11) - 0.2), 3, 0.5, 0.35, 5, MT.matte); }
      if (S.rails) G.rod([xRF - 1, S.roof + 0.9, s * S.hw * 0.62], [xRR + 1, S.roof + 0.9, s * S.hw * 0.62], 0.42, 0.42, 8, 3, MT.metal);
    }
  }
  // grille, intake, plates, exhaust
  box(hl - 0.28, ny - 1.5, 0, 0.42, 1.05, nw * 0.34, 5, MT.matte, 0.25);
  box(hl - 0.3, S.g + 1.7, 0, 0.45, 0.85, nw * 0.56, 5, MT.matte, 0.25);
  box(hl + 0.08, S.g + 2.9, 0, 0.14, 0.62, 2.3, 12, MT.plastic, 0.2);
  box(-hl - 0.02, S.g + 3.6, 0, 0.14, 0.7, 2.6, 12, MT.plastic, 0.2);
  if (!lo) {
    for (const k of [-0.45, 0.25]) box(hl + 0.14, ny - 1.5 + k, 0, 0.12, 0.13, nw * 0.3, 3, MT.metal, 0.3);
    for (const s of [-1, 1]) { G.rod([-hl + 2.4, S.g + 0.55, s * tw * 0.5], [-hl - 0.35, S.g + 0.55, s * tw * 0.5], 0.66, 0.72, 10, 3, MT.metal); G.blob(-hl - 0.36, S.g + 0.55, s * tw * 0.5, 0.06, 0.46, 0.46, 5, MT.matte, { nu: 10, nv: 5 }); }
    for (const [dy, s] of [[0.45, -1], [0.45, 1]]) G.rod([xWS + 0.6, S.cowl + dy, s * 1.2], [xWS - 0.2, S.cowl + dy + 0.55, s * (S.hw * 0.62)], 0.13, 0.13, 5, 5, MT.matte);   // wipers
    G.rod([xRR - 0.4, curve([[0, S.roof]], 0) - 0.2, -S.hw * 0.4], [xRR - 3.4, S.roof + 1.9, -S.hw * 0.4], 0.16, 0.08, 5, 5, MT.matte);
  }
  if (S.scoop) box(xWS + 6, I.topY(xWS + 6) + 0.75, 0, 4.2, 0.95, 3.6, 0, MT.paint, 0.5), box(xWS + 9.9, I.topY(xWS + 9) + 0.9, 0, 0.35, 0.55, 2.8, 5, MT.matte);
  if (S.wing === 1) { box(-hl + 1.9, S.deck + 2.4, 0, 1.7, 0.28, S.hw * 0.92, 5, MT.plastic, 0.4); for (const s of [-1, 1]) G.rod([-hl + 2.6, S.deck - 0.2, s * S.hw * 0.6], [-hl + 1.8, S.deck + 2.3, s * S.hw * 0.6], 0.4, 0.3, 6, 5, MT.plastic); }
  if (S.wing === 2) box(-hl + 1.1, S.deck + 0.55, 0, 1.0, 0.45, S.hw * 0.8, 0, MT.paint, 0.4);
  if (S.push) { for (const s of [-1, 1]) G.rod([hl + 0.9, S.g + 0.6, s * S.hw * 0.34], [hl + 0.9, S.nose - 0.6, s * S.hw * 0.34], 0.5, 0.5, 7, 5, MT.metal); for (const y of [S.g + 2.2, S.nose - 1.4]) G.rod([hl + 1.0, y, -S.hw * 0.6], [hl + 1.0, y, S.hw * 0.6], 0.42, 0.42, 7, 5, MT.metal); }
  if (S.sign) { box((xRF + xRR) / 2, S.roof + 1.55, 0, 2.0, 1.15, 4.6, 15, MT.glow, 0.4); box((xRF + xRR) / 2, S.roof + 0.45, 0, 2.3, 0.25, 5, 5, MT.plastic); }
  if (S.bar) { const bx = (xRF + xRR) / 2 + (S.cargo ? 18 : 1); box(bx, S.roof + 0.55, 0, 1.9, 0.35, 7.6, 5, MT.plastic); box(bx, S.roof + 1.35, -4.2, 1.5, 0.7, 2.9, 8, MT.glow, 0.45); box(bx, S.roof + 1.35, 4.2, 1.5, 0.7, 2.9, 9, MT.glow, 0.45); box(bx, S.roof + 1.3, 0, 1.3, 0.55, 1.1, 3, MT.metal); }
  if (S.bed !== undefined) {
    const x0 = -hl + 0.6, x1 = S.bed - 0.4, yb = S.belt - 5.4, yt = S.belt + 0.3, cx = (x0 + x1) / 2;
    for (const s of [-1, 1]) box(cx, (yb + yt) / 2, s * (S.hw - 0.75), (x1 - x0) / 2, (yt - yb) / 2, 0.75, 0, MT.paint, 0.18);
    box(x0, (yb + yt) / 2, 0, 0.6, (yt - yb) / 2, S.hw - 0.6, 0, MT.paint, 0.18); box(x1, (yb + yt) / 2 + 0.3, 0, 0.5, (yt - yb) / 2, S.hw - 0.9, 0, MT.paint, 0.18);
    box(-hl + 0.1, yt - 1.6, -S.hw * 0.78, 0.4, 1.1, 1.2, 7, MT.tail); box(-hl + 0.1, yt - 1.6, S.hw * 0.78, 0.4, 1.1, 1.2, 7, MT.tail);
    if (!lo) G.rod([x1 - 0.6, yt - 0.2, -S.hw * 0.7], [x1 - 0.6, S.roof - 1, -S.hw * 0.66], 0.5, 0.5, 8, 3, MT.metal), G.rod([x1 - 0.6, S.roof - 1, -S.hw * 0.66], [x1 - 0.6, S.roof - 1, S.hw * 0.66], 0.5, 0.5, 8, 3, MT.metal), G.rod([x1 - 0.6, yt - 0.2, S.hw * 0.7], [x1 - 0.6, S.roof - 1, S.hw * 0.66], 0.5, 0.5, 8, 3, MT.metal);
  }
}

// a wheel of radius 1 facing +z: tyre with sidewalls, rim, five spokes, hub
function buildWheel(lo, style) {
  const G = new Geo(), seg = lo ? 12 : 22;
  const rev = (prof, slot, mat) => G.loft(prof.map((p) => { const out = []; for (let k = 0; k < seg; k++) { const a = k / seg * Math.PI * 2; out.push([Math.cos(a) * p[0], Math.sin(a) * p[0], p[1]]); } return out; }), true, () => [slot, mat], null, false);
  rev([[0.66, -0.3], [0.86, -0.39], [0.965, -0.33], [1.0, -0.2], [1.0, 0.2], [0.965, 0.33], [0.86, 0.39], [0.66, 0.3]], 4, MT.rubber);
  if (!lo) for (const z of [-0.09, 0.09]) rev([[1.001, z - 0.022], [0.985, z], [1.001, z + 0.022]], 5, MT.matte);   // tread grooves
  rev([[0.67, 0.29], [0.645, 0.345], [0.58, 0.33], [0.56, 0.2], [0.54, 0.05]], 10, MT.metal);
  G.blob(0, 0, 0.02, 0.56, 0.56, 0.06, 5, MT.metal, { nu: seg, nv: 4 });
  const n = style === 'steel' ? 0 : style === 'moto' ? 6 : 5;
  for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, t = xfFrom(0, a, 0, 0, 0, 0); G.blob(0.33, 0, 0.23, 0.29, lo ? 0.09 : 0.072, 0.055, 10, MT.metal, { t, e: 0.5, nu: lo ? 6 : 8, nv: 4 }); if (!lo && style !== 'moto') G.blob(0.45, 0.085, 0.215, 0.16, 0.03, 0.045, 10, MT.metal, { t, e: 0.5, nu: 6, nv: 4 }); }
  if (style === 'steel') { G.blob(0, 0, 0.2, 0.5, 0.5, 0.09, 10, MT.metal, { nu: seg, nv: 6, e: 0.8 }); if (!lo) for (let k = 0; k < 8; k++) G.blob(Math.cos(k / 8 * 6.283) * 0.34, Math.sin(k / 8 * 6.283) * 0.34, 0.29, 0.075, 0.075, 0.03, 5, MT.matte, { nu: 8, nv: 4 }); }
  G.blob(0, 0, 0.27, 0.15, 0.15, 0.09, 3, MT.metal, { nu: lo ? 8 : 14, nv: 6 });
  if (!lo) rev([[0.34, -0.12], [0.34, -0.16], [0.1, -0.16]], 3, MT.metal);
  return G;
}

function buildBike(G, kind, wheels, lo) {
  const f = wheels[0], r = wheels[1], seg = lo ? 6 : 10;
  const box = (x, y, z, rx, ry, rz, slot, mat, e) => G.blob(x, y, z, rx, ry, rz, slot, mat, { e: e === undefined ? 0.6 : e, nu: lo ? 8 : 14, nv: lo ? 5 : 9 });
  const rod = (a, b, r0, slot, mat) => G.rod(a, b, r0, r0, seg, slot, mat);
  const sport = kind === 'sportbike' || kind === 'kitsune', chop = kind === 'chopper', scoot = kind === 'scooter';
  const barY = chop ? 17.5 : scoot ? 16.2 : 14.2, barX = chop ? 7.5 : scoot ? 6.4 : 6.8;
  for (const s of [-1, 1]) rod([f[0], f[2], s * 1.7], [barX + 0.4, barY - 1.6, s * 1.7], 0.55, 3, MT.metal);    // fork
  rod([barX + 0.4, barY - 1.6, 0], [barX, barY, 0], 0.7, 5, MT.plastic);
  rod([barX, barY, -5.4], [barX, barY, 5.4], 0.42, 3, MT.metal);
  for (const s of [-1, 1]) { rod([barX, barY, s * 4.2], [barX, barY, s * 5.7], 0.62, 4, MT.rubber); if (!lo) box(barX + 0.7, barY + 1.5, s * 5.0, 0.35, 0.65, 0.95, 3, MT.metal); }
  box(barX + 2.0, barY - 1.9, 0, 1.3, 1.25, 1.35, 6, MT.lamp, 0.9); box(barX + 1.3, barY - 1.9, 0, 1.2, 1.5, 1.6, 0, MT.paint, 0.7);
  for (const s of [-1, 1]) rod([r[0], r[2], s * 1.6], [-1, 6.4, s * 1.8], 0.55, 5, MT.metal);                   // swing arm
  if (scoot) {
    box(5.6, 9.4, 0, 1.5, 5.6, 3.0, 0, MT.paint, 0.6); box(0.8, 4.4, 0, 4.6, 0.55, 2.7, 5, MT.plastic, 0.3);
    box(-5.2, 7.6, 0, 5.2, 3.3, 3.2, 0, MT.paint, 0.75); box(-4.6, 11.4, 0, 4.4, 0.85, 2.3, 14, MT.leather, 0.5);
    box(f[0] - 0.2, f[2] + 3.4, 0, 3.2, 1.0, 1.9, 0, MT.paint, 0.8);
  } else {
    box(0.6, 6.6, 0, 3.6, 2.9, 2.3, 5, MT.metal, 0.45); if (!lo) for (let k = 0; k < 5; k++) box(0.6, 5.2 + k * 0.85, 0, 3.0, 0.2, 2.75, 3, MT.metal, 0.3);
    box(2.2, chop ? 10.4 : 11.2, 0, chop ? 4.6 : 4.2, chop ? 2.0 : 2.3, chop ? 2.5 : 2.9, 0, MT.paint, 0.85);   // tank
    box(chop ? -4.8 : -4.4, chop ? 9.0 : 11.0, 0, 3.8, 0.85, 2.0, 14, MT.leather, 0.55);                        // seat
    rod([barX, barY - 2.6, 0], [-3, 9.4, 0], 0.9, 5, MT.metal);
    box(-9.6, chop ? 9.6 : 11.6, 0, sport ? 4.4 : 3.2, sport ? 1.5 : 0.7, sport ? 1.9 : 2.3, 0, MT.paint, 0.7);
    if (sport) {
      box(7.6, 10.4, 0, 4.2, 3.6, 2.9, 0, MT.paint, 0.75); box(8.6, 14.6, 0, 1.5, 2.0, 2.2, 2, MT.glass, 0.8);
      box(2.4, 6.0, 0, 5.4, 2.6, 2.75, 0, MT.paint, 0.55); if (!lo) for (const s of [-1, 1]) box(3, 8.6, s * 2.85, 3.8, 0.55, 0.14, 1, MT.paint, 0.4);
      G.rod([-2, 5.0, 2.7], [-13.4, 8.4, 2.9], 0.8, 1.35, seg, 3, MT.metal);
    } else for (const s of [-1, 1]) { G.rod([2, 6.0, s * 2.8], [-6, 4.2, s * 3.3], 0.75, 0.75, seg, 3, MT.metal); G.rod([-6, 4.2, s * 3.3], [-17, 4.6, s * 3.4], 0.95, 1.2, seg, 3, MT.metal); }
  }
  box(f[0], f[2] + (chop ? 4.9 : 4.6), 0, chop ? 2.2 : 3.0, 0.42, 1.5, 0, MT.paint, 0.9);
  box(r[0] - 1.8, r[2] + (chop ? 4.6 : 4.9), 0, 2.6, 0.45, 1.6, 0, MT.paint, 0.8);
  box(r[0] - 4.2, r[2] + 4.5, 0, 0.55, 0.75, 1.2, 7, MT.tail, 0.6);
  box(r[0] - 4.6, r[2] + 2.9, 0, 0.14, 0.95, 1.6, 12, MT.plastic, 0.2);
  if (!lo) for (const s of [-1, 1]) rod([0, 3.9, s * 2.4], [0, 3.9, s * 4.0], 0.42, 5, MT.metal);
}

function buildBus(G, wheels, lo) {
  const hl = 42, hw = 14.6, nu = lo ? 16 : 40, nv = lo ? 8 : 18;
  G.blob(0, 18.6, 0, hl, 14.9, hw, 0, MT.paint, { e: 0.16, nu, nv });
  G.blob(0, 34.2, 0, 14, 1.5, 9, 5, MT.plastic, { e: 0.3, nu: 12, nv: 6 });
  G.blob(0, 7.4, 0, hl + 0.25, 2.2, hw + 0.2, 5, MT.plastic, { e: 0.14, nu, nv: 6 });
  for (const s of [-1, 1]) {
    for (let k = 0; k < 8; k++) { const x = -34 + k * 8.4; G.blob(x, 24.2, s * (hw - 0.05), 3.7, 5.0, 0.35, 2, MT.glass, { e: 0.2, nu: 14, nv: 8 }); }
    G.blob(31.5, 17.2, s * (hw - 0.02), 3.4, 11, 0.32, s > 0 ? 2 : 0, s > 0 ? MT.glass : MT.paint, { e: 0.14, nu: 14, nv: 8 });
    G.blob(0, 16.4, s * (hw + 0.02), hl - 2, 0.75, 0.2, 1, MT.paint, { e: 0.2, nu: 16, nv: 4 });
    G.blob(hl - 0.2, 10.5, s * 10, 0.55, 1.3, 2.4, 6, MT.lamp, { e: 0.6, nu: 10, nv: 6 }); G.blob(-hl + 0.2, 11, s * 11, 0.5, 2.2, 1.5, 7, MT.tail, { e: 0.5, nu: 10, nv: 6 });
    G.rod([hl - 2, 28, s * (hw - 0.5)], [hl + 2.6, 25.5, s * (hw + 1.6)], 0.35, 0.35, 6, 5, MT.plastic); G.blob(hl + 2.6, 23.6, s * (hw + 1.6), 0.55, 2.2, 1.1, 5, MT.plastic, { e: 0.5, nu: 10, nv: 6 });
    for (const wh of wheels) if (s * wh[1] > 0) G.blob(wh[0], wh[2] + 0.3, s * (hw - 0.15), wh[2] * 1.2, wh[2] * 1.2, 0.3, 5, MT.matte, { e: 0.95, nu: lo ? 10 : 18, nv: 4 });
  }
  G.blob(hl - 0.05, 23.4, 0, 0.45, 6.4, hw - 1.6, 2, MT.glass, { e: 0.18, nu: 16, nv: 10 });
  G.blob(-hl + 0.05, 25, 0, 0.4, 4.6, hw - 3, 2, MT.glass, { e: 0.2, nu: 14, nv: 8 });
  G.blob(hl + 0.1, 31.4, 0, 0.3, 1.25, 8, 15, MT.glow, { e: 0.2, nu: 12, nv: 4 });
}

function buildArmor(G, kind, wheels, lo) {
  // hull from hard-edged plates: [x, yBottom, yTop, halfWidthBottom, halfWidthTop]
  const hull = (secs, slot, mat, cx) => {
    const R = secs.map((s) => [[s[0], s[1], s[3]], [s[0], (s[1] + s[2]) / 2, s[3] + 1.2], [s[0], s[2], s[4]], [s[0], s[2], -s[4]], [s[0], (s[1] + s[2]) / 2, -s[3] - 1.2], [s[0], s[1], -s[3]]]);
    for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < 6; k++) G.quad(R[i][k], R[i][(k + 1) % 6], R[i + 1][(k + 1) % 6], R[i + 1][k], slot, mat);
    for (const e of [0, R.length - 1]) { const r = R[e]; G.quad(r[0], r[1], r[4], r[5], slot, mat); G.quad(r[1], r[2], r[3], r[4], slot, mat); }
  };
  const box = (x, y, z, rx, ry, rz, slot, mat, e) => G.blob(x, y, z, rx, ry, rz, slot, mat, { e: e === undefined ? 0.2 : e, nu: lo ? 8 : 14, nv: lo ? 4 : 8 });
  const seg = lo ? 10 : 18;
  if (kind === 'apc') {
    hull([[-33, 6, 19, 13, 12], [-28, 5, 22.5, 15.5, 13], [10, 5, 23, 15.5, 13], [24, 5, 20, 15, 12], [33, 9, 13.5, 11, 8]], 0, MT.paint);
    for (const s of [-1, 1]) { box(-4, 15, s * 16.2, 24, 4.6, 0.5, 1, MT.paint); for (let k = 0; k < 3; k++) box(-16 + k * 14, 19.6, s * 14.6, 2.6, 0.9, 0.5, 2, MT.glass); box(33.2, 11.5, s * 6.5, 0.6, 1.0, 1.8, 6, MT.lamp, 0.6); box(-33.2, 14, s * 9, 0.5, 1.4, 1.2, 7, MT.tail, 0.5); }
    box(17, 21.6, 0, 4, 0.5, 8, 2, MT.glass); box(-22, 23.2, 0, 5, 0.6, 6, 5, MT.matte);
  } else if (kind === 'tank') {
    hull([[-38, 7, 15, 12, 12], [-33, 5.5, 17, 13, 13], [14, 5.5, 17.5, 13, 13], [30, 7, 14.5, 13, 12], [39, 9.5, 11, 10, 9]], 0, MT.paint);
    for (const s of [-1, 1]) {
      // track: rounded belt with road wheels
      box(0, 6.4, s * 19.4, 38.5, 6.4, 4.4, 4, MT.rubber, 0.42);
      for (let k = 0; k < 7; k++) { const x = -30 + k * 10; G.rod([x, 5.6, s * 22.6], [x, 5.6, s * 24.3], 4.4, 4.4, seg, 0, MT.paint); G.blob(x, 5.6, s * 24.4, 1.4, 1.4, 0.5, 5, MT.metal, { nu: 10, nv: 5 }); }
      if (!lo) for (let k = 0; k < 24; k++) box(-35 + k * 3.05, 12.9, s * 19.6, 0.8, 0.35, 4.5, 5, MT.metal, 0.3);
      box(0, 14.6, s * 20.4, 37, 0.7, 4.2, 0, MT.paint);
      box(38.6, 11.5, s * 7, 0.6, 0.9, 1.6, 6, MT.lamp, 0.6); box(-38.2, 13, s * 9, 0.5, 1.0, 1.4, 7, MT.tail, 0.5);
    }
    box(-27, 18.2, 0, 7, 0.8, 9, 5, MT.matte);
  } else {   // army truck
    hull([[1, 7, 22, 12, 11], [20, 6, 22.5, 12.5, 11], [27, 6, 17, 12.5, 11], [35, 7.5, 14, 11, 9]], 0, MT.paint);
    box(20.6, 20, 0, 0.5, 3.4, 9.5, 2, MT.glass);
    for (const s of [-1, 1]) { box(11, 19, s * 11.9, 6, 3, 0.4, 2, MT.glass); box(35.2, 11.5, s * 7.5, 0.6, 1.2, 1.8, 6, MT.lamp, 0.6); box(-35.4, 11, s * 11, 0.45, 1.2, 1.2, 7, MT.tail, 0.5); box(33, 8.5, s * 13.5, 3, 0.9, 2, 5, MT.plastic); }
    box(35.5, 10.4, 0, 0.5, 2.6, 5.5, 5, MT.matte);
    box(-17, 9, 0, 18.5, 2.2, 14.5, 0, MT.paint);
    G.blob(-17, 20.5, 0, 18, 12.5, 14, 11, MT.cloth, { e: 0.22, nu: lo ? 12 : 26, nv: lo ? 8 : 14 });
    if (!lo) for (let k = 0; k < 4; k++) for (const s of [-1, 1]) G.rod([-29 + k * 8.2, 11, s * 14.1], [-29 + k * 8.2, 28, s * 13.4], 0.45, 0.45, 6, 5, MT.plastic);
  }
  for (const wh of wheels) if (kind !== 'tank') G.blob(wh[0], wh[2] + 0.3, Math.sign(wh[1]) * (Math.abs(wh[1]) - wh[2] * 0.6), wh[2] * 1.1, wh[2] * 1.1, 0.4, 5, MT.matte, { nu: 14, nv: 4, e: 0.95 });
}
function buildTurret(G, kind, at, lo) {
  const b = [7, 7, 0], box = (x, y, z, rx, ry, rz, slot, mat, e) => G.blob(x, y, z, rx, ry, rz, slot, mat, { e: e === undefined ? 0.35 : e, nu: lo ? 10 : 18, nv: lo ? 6 : 10, bone: b });
  if (kind === 'tank') {
    box(-1, 5, 0, 14, 4.8, 12, 0, MT.paint, 0.55); box(-4, 10.4, 5, 3.2, 1.4, 3.2, 0, MT.paint, 0.7);
    G.rod([11, 5.4, 0], [58, 5.4, 0], 1.7, 1.45, lo ? 8 : 14, 0, MT.paint, { bone: b }); G.rod([56, 5.4, 0], [62, 5.4, 0], 2.3, 2.3, lo ? 8 : 14, 5, MT.metal, { bone: b }); box(13, 5.4, 0, 2.6, 2.7, 3.6, 0, MT.paint, 0.5);
    G.rod([-9, 9, -7], [-13, 20, -7], 0.22, 0.12, 5, 5, MT.matte, { bone: b });
  } else {
    box(0.5, 3, 0, 8, 3.4, 7.6, 0, MT.paint, 0.55); G.rod([7, 3.4, 0], [25, 3.4, 0], 1.0, 0.9, lo ? 8 : 12, 5, MT.metal, { bone: b }); box(8, 3.4, 0, 1.6, 1.8, 2.2, 5, MT.metal);
  }
}

// whole vehicle mesh. Wheel bones 1..n follow CarModels.wheels[kind]; bone 7 = turret.
const wheelsOf = (kind) => { const w = CarModels.wheels[kind] || []; return kind === 'limo' ? w.slice(0, 4) : w; };
function buildVehicle(kind, lo) {
  const G = new Geo(), wheels = wheelsOf(kind), spec = CAR_SPECS[kind], bike = !!(VEHICLES[kind] && VEHICLES[kind].bike);
  if (bike) buildBike(G, kind, wheels, lo);
  else if (kind === 'bus') buildBus(G, wheels, lo);
  else if (kind === 'apc' || kind === 'tank' || kind === 'armytruck') buildArmor(G, kind, wheels, lo);
  else { const S = spec || CAR_SPECS.sedan, F = carBody(G, S, wheels, lo); carCabin(G, S, F, lo); carDetail(G, S, F, wheels, lo); }
  if (CarModels.turretPos[kind]) buildTurret(G, kind, CarModels.turretPos[kind], lo);
  return G;
}

/* ====================================================================================================
   drawing
   ==================================================================================================== */
const PAINTS = ['#e9eaec', '#15161a', '#9aa1ab', '#4a4f58', '#16294d', '#8e1b1f', '#4e1420', '#1f3b2c', '#c9bfa6', '#c2611d', '#3f7ba6', '#e9eaec', '#15161a', '#9aa1ab'];
const CLOTHES = [[0.09, 0.11, 0.17], [0.55, 0.56, 0.58], [0.07, 0.07, 0.08], [0.42, 0.1, 0.11], [0.12, 0.22, 0.38], [0.16, 0.27, 0.17], [0.6, 0.48, 0.3], [0.78, 0.77, 0.73], [0.3, 0.2, 0.13], [0.2, 0.36, 0.4], [0.66, 0.36, 0.12]];
const TROUSERS = [[0.09, 0.13, 0.25], [0.06, 0.06, 0.07], [0.34, 0.29, 0.2], [0.2, 0.2, 0.23], [0.12, 0.17, 0.3], [0.16, 0.12, 0.09]];
const REAL_HAIR = [[0.035, 0.028, 0.025], [0.09, 0.055, 0.035], [0.24, 0.14, 0.07], [0.62, 0.46, 0.22], [0.36, 0.12, 0.06], [0.55, 0.55, 0.57], [0.035, 0.028, 0.025]];
const hashInt = (n) => { let h = (n | 0) * 2654435761; h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return h >>> 0; };
// colours and shape choices for one person, derived once from their old "look"
function personStyle(look, seed, role) {
  const r = (k) => (hashInt(seed * 37 + k) % 1000) / 1000, pick = (a, k) => a[hashInt(seed * 37 + k) % a.length];
  const skin = look.skin || [0.8, 0.6, 0.5], out = { outfit: look.outfit || 'jacket' };
  if (role === 'police') Object.assign(out, { outfit: 'police', female: r(1) < 0.3, hair: r(2) < 0.5 ? 0 : 4, cap: true, broad: true, key: 'police' });
  else if (role === 'swat' || role === 'army') Object.assign(out, { outfit: 'tactical', female: false, hair: -1, helmet: true, gloves: true, broad: true });
  else if (role === 'player') Object.assign(out, { outfit: 'jacket', leather: true, female: false, hair: 3 });
  else {
    out.female = out.outfit === 'dress' || r(1) < 0.42;
    out.hair = out.female ? [1, 2, 5, 1, 3][hashInt(seed + 5) % 5] : [0, 0, 3, 4, 0, -1][hashInt(seed + 5) % 6];
    out.glasses = !!look.glasses; out.cap = !!look.hat && r(3) < 0.8; out.bag = !!look.bag; out.phones = !!look.phones && !out.cap;
    if (out.female && out.outfit === 'suit') out.outfit = 'jacket';
  }
  const top = role === 'player' ? [0.1, 0.085, 0.075] : role === 'police' ? [0.07, 0.11, 0.22] : role === 'swat' ? [0.075, 0.085, 0.1] : role === 'army' ? [0.24, 0.27, 0.15] : pick(CLOTHES, 2);
  const bot = role === 'player' ? [0.09, 0.14, 0.27] : role === 'police' ? [0.05, 0.07, 0.15] : role === 'swat' ? [0.06, 0.07, 0.09] : role === 'army' ? [0.21, 0.23, 0.13] : pick(TROUSERS, 3);
  const hair = role === 'player' ? [0.07, 0.045, 0.03] : pick(REAL_HAIR, 4);
  const shoes = role ? [0.045, 0.04, 0.035] : pick([[0.07, 0.05, 0.04], [0.05, 0.05, 0.06], [0.7, 0.7, 0.72], [0.22, 0.12, 0.07]], 6);
  const gear = role === 'swat' ? [0.05, 0.055, 0.065] : role === 'army' ? [0.19, 0.22, 0.12] : role === 'police' ? [0.035, 0.05, 0.11] : pick(CLOTHES, 7);
  const pal = new Float32Array(48), set = (i, c) => { pal[i * 3] = c[0]; pal[i * 3 + 1] = c[1]; pal[i * 3 + 2] = c[2]; };
  [skin, hair, top, bot, shoes, pick([[0.5, 0.05, 0.08], [0.08, 0.18, 0.45], [0.06, 0.06, 0.07]], 8), [0.86, 0.85, 0.82], [0.045, 0.035, 0.032], [skin[0] * 0.86, skin[1] * 0.56, skin[2] * 0.56], gear, [0.13, 0.135, 0.15], [1.0, 0.78, 0.28],
    role === 'player' ? [0.72, 0.72, 0.7] : pick([[0.85, 0.85, 0.83], [0.55, 0.68, 0.85], [0.3, 0.3, 0.32]], 9), top].forEach((c, i) => set(i, c));
  out.pal = pal;
  out.mesh = [out.female ? 'f' : 'm', out.outfit, out.hair, +!!out.cap, +!!out.helmet, +!!out.glasses, +!!out.bag, +!!out.phones, +!!out.broad, +!!out.gloves].join('');
  return out;
}

// [main paint, second colour] for a vehicle
function vehiclePaint(v) {
  const id = v.specId, white = [0.86, 0.87, 0.88], black = [0.035, 0.037, 0.045];
  if (v.destroyed) return [[0.045, 0.04, 0.038], [0.045, 0.04, 0.038]];
  const C = (h) => cachedRgb(h);
  if (v.paint) return [C(v.paint), white];                                      // resprayed
  if (id === 'tank' || id === 'apc' || id === 'armytruck') return [[0.23, 0.26, 0.15], [0.17, 0.2, 0.11]];
  if (id === 'metrocab') return [[0.96, 0.69, 0.03], black];
  if (v.isPolice || id === 'enforcer') return [[0.03, 0.035, 0.05], white];
  if (id === 'mule') return [[0.11, 0.13, 0.17], [0.82, 0.62, 0.08]];
  if (id === 'bus') return [[0.14, 0.38, 0.5], white];
  if (v.tag === 'hit' || v.tag === 'derby' || v.tag === 'syndicate' || v.tag === 'hunter' || v.tag === 'command') return [[0.55, 0.04, 0.07], black];
  if (v.tag && v.accent) return [C(v.accent).map((x) => x * 0.8), black];             // other contract cars stand out
  if (v.isRacer) return [C(v.accent).map((x) => x * 0.82), white];
  if (v.isPersonal && id === 'valkyrie') return [[0.05, 0.19, 0.55], white];
  const main = C(PAINTS[hashInt(v.id * 13 + 7) % PAINTS.length]);
  return [main, main[0] + main[1] + main[2] > 1.4 ? black : white];
}
const ACTOR_UNIFORMS = ['uVP', 'uB', 'uPal', 'uCam', 'uAmb', 'uAmbG', 'uSunDir', 'uSunC', 'uFogC', 'uZen', 'uFogD', 'uDay', 'uFlash', 'uWet', 'uReflK', 'uBrake', 'uHit', 'uCloth', 'uLP', 'uLC', 'uNL'];
class Actors {
  constructor(R) {
    const gl = this.gl = R.gl; this.R = R;
    this.prog = makeProgram(gl, GLSL.actorVS, GLSL.actorFS, ACTOR_UNIFORMS);
    this.meshes = new Map(); this.list = []; this.pool = []; this.n = 0; this.styles = new WeakMap(); this.seed = 1;
    this.stats = { drawn: 0, tris: 0 };
  }
  mesh(key, make) { let m = this.meshes.get(key); if (!m) { m = make().build(this.gl); this.meshes.set(key, m); } return m; }
  begin() { this.n = 0; }
  // one instance this frame: centre + radius for culling, level-of-detail mesh getter, bone matrices, palette
  add(x, y, z, rad, meshFor, palette) {
    let e = this.pool[this.n];
    if (!e) e = this.pool[this.n] = { bones: new Float32Array(ACTOR_BONES * 12), pal: new Float32Array(48), bb: new Float32Array(6) };
    this.n++;
    const bb = e.bb; bb[0] = x - rad; bb[1] = y - 4; bb[2] = z - rad; bb[3] = x + rad; bb[4] = y + rad * 1.6; bb[5] = z + rad;
    e.x = x; e.z = z; e.meshFor = meshFor; if (palette) e.pal.set(palette); e.brake = 0; e.hit = 0; e.cloth = 260; e.extra = null; if (e.wheels) e.wheels.length = 0;
    return e;
  }
  styleOf(owner, look, role) {
    let s = this.styles.get(owner);
    if (!s || s.role !== role) { s = personStyle(look, owner.id || this.seed++ * 7919, role); s.role = role; this.styles.set(owner, s); }
    return s;
  }
  // a person: o as for poseHuman, st = style
  person(o, st, hit) {
    const R = this.R, e = this.add(o.x, o.y, o.z, (o.h || 24) * (o.bighead ? 1.3 : 0.8), (lo) => this.mesh('h' + st.mesh + (lo ? 'L' : ''), () => buildHuman(st, lo)), st.pal);
    o.female = st.female; o.wide = st.outfit === 'dress' || st.outfit === 'coat';
    poseHuman(o, e.bones); e.hit = hit || 0; e.cloth = 240;
    const item = o.umbrella ? 'umbrella' : o.gun ? (o.melee ? 'blade' : o.rifle ? 'rifle' : 'pistol') : null;
    e.extra = item ? (lo) => this.mesh('i' + item + (lo ? 'L' : ''), () => buildItem(item, lo)) : null;
    return e;
  }
  vehicle(kind, xf, o) {
    const wheels = wheelsOf(kind), e = this.add(o.x, o.y, o.z, Math.max(30, (VEHICLES[kind] ? VEHICLES[kind].width : 60) * 0.85), (lo) => this.mesh('v' + kind + (lo ? 'L' : ''), () => buildVehicle(kind, lo)), o.pal);
    const B = e.bones, put = (i, t) => { const k = i * 12; B[k] = t[0]; B[k + 1] = t[1]; B[k + 2] = t[2]; B[k + 3] = t[9]; B[k + 4] = t[3]; B[k + 5] = t[4]; B[k + 6] = t[5]; B[k + 7] = t[10]; B[k + 8] = t[6]; B[k + 9] = t[7]; B[k + 10] = t[8]; B[k + 11] = t[11]; };
    put(0, xf);
    const tp = CarModels.turretPos[kind];
    if (tp) put(7, xfMul(xf, xfFrom(o.turret || 0, 0, 0, tp[0], tp[1], 0)));
    // wheels share one mesh: drawn as their own small instances so tanks and trucks can have any number
    e.wheels = e.wheels || [];
    e.wheels.length = 0;
    const style = VEHICLES[kind] && VEHICLES[kind].bike ? 'moto' : (kind === 'mule' || kind === 'bus' || kind === 'armytruck' || kind === 'apc' || kind === 'van') ? 'steel' : 'alloy';
    const bike = !!(VEHICLES[kind] && VEHICLES[kind].bike);
    for (const w of wheels) {
      const right = w[1] > 0 || (w[1] === 0), s = bike ? w[2] : w[2] * TYRE, wide = w[1] === 0 ? (kind === 'chopper' ? 0.62 : 0.55) : (s > 6 ? 1.05 : 1);
      // steer, then spin about the axle, then size; left-hand wheels are turned round so the rim faces out
      const steer = w[3] ? o.steer : 0, base = xfMul(xf, xfFrom(steer + (right ? 0 : Math.PI), right ? -o.spin : o.spin, 0, w[0], s, w[1]));
      const m = [base[0] * s, base[1] * s, base[2] * s * wide, base[3] * s, base[4] * s, base[5] * s * wide, base[6] * s, base[7] * s, base[8] * s * wide, base[9], base[10], base[11]];
      e.wheels.push(m);
      if (w[1] === 0) e.wheels.push(xfMul(m, [-1, 0, 0, 0, 1, 0, 0, 0, -1, 0, 0, 0]));   // a bike wheel needs a face on both sides
    }
    e.wheelStyle = style;
    return e;
  }
  // the same instances again, depth only, for the sun's shadow map (ULTRA)
  drawShadow(prog, vp, P) {
    const gl = this.gl, U = prog.u;
    if (!this.n) return;
    gl.useProgram(prog.p); gl.uniformMatrix4fv(U.uVP, false, vp);
    const one = (mesh) => { gl.bindVertexArray(mesh.vao); gl.drawElements(gl.TRIANGLES, mesh.n, mesh.type, 0); };
    for (let i = 0; i < this.n; i++) {
      const e = this.pool[i], bb = e.bb;
      if (!boxInFrustum(P, bb[0], bb[1], bb[2], bb[3], bb[4], bb[5])) continue;
      gl.uniform4fv(U.uB, e.bones); one(e.meshFor(true));
      if (e.extra) one(e.extra(true));
      if (e.wheels && e.wheels.length) {
        const wm = this.mesh('w' + e.wheelStyle + 'L', () => buildWheel(true, e.wheelStyle)), B = this.wb || (this.wb = new Float32Array(12));
        for (const t of e.wheels) {
          B[0] = t[0]; B[1] = t[1]; B[2] = t[2]; B[3] = t[9]; B[4] = t[3]; B[5] = t[4]; B[6] = t[5]; B[7] = t[10]; B[8] = t[6]; B[9] = t[7]; B[10] = t[8]; B[11] = t[11];
          gl.uniform4fv(U.uB, B); one(wm);
        }
      }
    }
    gl.bindVertexArray(null);
  }
  // draw everything queued this frame into the current target
  draw(vp, env, reflK) {
    const gl = this.gl, R = this.R, U = this.prog.u, E = env.E;
    if (!this.n) return;
    gl.useProgram(this.prog.p);
    gl.uniformMatrix4fv(U.uVP, false, vp); gl.uniform3fv(U.uCam, R.eye);
    gl.uniform3fv(U.uAmb, E.amb); gl.uniform3fv(U.uAmbG, E.ambG); gl.uniform3fv(U.uSunDir, E.sunDir); gl.uniform3fv(U.uSunC, E.lightC);
    if (R.q.ultra) R.sunUniforms(U, reflK > 0);
    gl.uniform3fv(U.uFogC, env.fogC); gl.uniform3fv(U.uZen, E.zen); gl.uniform1f(U.uFogD, env.fogD); gl.uniform1f(U.uDay, E.day); gl.uniform1f(U.uFlash, env.flash); gl.uniform1f(U.uWet, E.wet); gl.uniform1f(U.uReflK, reflK);
    const P = frustumPlanes(vp, this.fpl || (this.fpl = new Float32Array(24)));
    let drawn = 0, tris = 0;
    const one = (mesh) => { gl.bindVertexArray(mesh.vao); gl.drawElements(gl.TRIANGLES, mesh.n, mesh.type, 0); tris += mesh.n / 3; };
    for (let i = 0; i < this.n; i++) {
      const e = this.pool[i], bb = e.bb;
      if (!boxInFrustum(P, bb[0], bb[1], bb[2], bb[3], bb[4], bb[5])) continue;
      const d = Math.hypot(e.x - R.eye[0], e.z - R.eye[2]), lo = !reflK || d > 360 * (this.detail || 1);
      if (!reflK && d > 700) continue;                       // reflections that far off are a few pixels of ripple
      R.useLights(U, bb);
      gl.uniform4fv(U.uB, e.bones); gl.uniform3fv(U.uPal, e.pal); gl.uniform1f(U.uBrake, e.brake); gl.uniform1f(U.uHit, e.hit); gl.uniform1f(U.uCloth, e.cloth);
      one(e.meshFor(lo));
      if (e.extra) one(e.extra(lo));
      if (e.wheels && e.wheels.length) {
        const wm = this.mesh('w' + e.wheelStyle + (lo ? 'L' : ''), () => buildWheel(lo, e.wheelStyle)), B = this.wb || (this.wb = new Float32Array(12));
        for (const t of e.wheels) {
          B[0] = t[0]; B[1] = t[1]; B[2] = t[2]; B[3] = t[9]; B[4] = t[3]; B[5] = t[4]; B[6] = t[5]; B[7] = t[10]; B[8] = t[6]; B[9] = t[7]; B[10] = t[8]; B[11] = t[11];
          gl.uniform4fv(U.uB, B); one(wm);
        }
      }
      drawn++;
    }
    gl.bindVertexArray(null);
    if (reflK) { this.stats.drawn = drawn; this.stats.tris = tris; }
  }
}
