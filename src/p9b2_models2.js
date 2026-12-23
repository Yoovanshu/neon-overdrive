
/* ---------------------------- WHEEL TABLE FOR THE EXTENDED FLEET + STREET ANIMALS ---------------------------- */
Object.assign(CarModels.wheels, {
  sedan: [[15, 10.2, 4.8, 1], [15, -10.2, 4.8, 1], [-14.5, 10.4, 4.9, 0], [-14.5, -10.4, 4.9, 0]],
  hatch: [[13, 9.6, 4.5, 1], [13, -9.6, 4.5, 1], [-12.5, 9.8, 4.6, 0], [-12.5, -9.8, 4.6, 0]],
  suv: [[16, 11.4, 6, 1], [16, -11.4, 6, 1], [-15, 11.6, 6, 0], [-15, -11.6, 6, 0]],
  pickup: [[17, 11.4, 5.9, 1], [17, -11.4, 5.9, 1], [-17, 11.6, 5.9, 0], [-17, -11.6, 5.9, 0]],
  van: [[19, 11.8, 5.8, 1], [19, -11.8, 5.8, 1], [-17, 12, 5.8, 0], [-17, -12, 5.8, 0]],
  muscle: [[16, 11.6, 5.3, 1], [16, -11.6, 5.3, 1], [-15, 11.8, 5.7, 0], [-15, -11.8, 5.7, 0]],
  supercar: [[14.5, 11.4, 4.7, 1], [14.5, -11.4, 4.7, 1], [-14, 11.6, 5, 0], [-14, -11.6, 5, 0]],
  limo: [[20, 11, 5, 1], [20, -11, 5, 1], [-20, 11.2, 5, 0], [-20, -11.2, 5, 0], [-6, 11.2, 5, 0], [-6, -11.2, 5, 0]],
  bus: [[28, 14, 7, 1], [28, -14, 7, 1], [-26, 14.2, 7, 0], [-26, -14.2, 7, 0]],
  scooter: [[8, 0, 3.6, 1], [-8.5, 0, 3.8, 0]],
  sportbike: [[10.5, 0, 5.2, 1], [-11, 0, 5.4, 0]],
  chopper: [[15, 0, 5.2, 1], [-13, 0, 5.8, 0]],
  apc: [[22, 17, 7, 1], [22, -17, 7, 1], [4, 17.2, 7, 0], [4, -17.2, 7, 0], [-14, 17.2, 7, 0], [-14, -17.2, 7, 0]],
  tank: [],
  armytruck: [[24, 13.2, 6.6, 1], [24, -13.2, 6.6, 1], [-8, 14, 6.6, 0], [-8, -14, 6.6, 0], [-26, 14, 6.6, 0], [-26, -14, 6.6, 0]]
});
CarModels.turretPos = { apc: [4, 23], tank: [-2, 16.5] };

function addAnimal(b, o) {
  const S = o.kind === 'dog' ? 9 : (o.kind === 'cat' ? 6.4 : 4.2), dead = !!o.dead;
  const base = xfFrom(o.yaw || 0, 0, dead ? 1.5 : 0, o.x, o.y + (dead ? S * 0.2 : 0), o.z);
  const c = o.color, c2 = o.color2, ph = o.phase || 0, sp = Math.min(1, o.speed || 0);
  if (o.kind === 'pigeon') {
    const fly = o.fly, hy = (o.h || 0) + (fly ? 0 : 0);
    const bx = xfMul(base, xfFrom(0, fly ? 0.3 : 0, 0, 0, hy + (fly ? 0 : 0), 0));
    sphereL(b, bx, 0, 0.9 * S * 0.5 + 1.6, 0, 0.7 * S, 0.45 * S, 0.38 * S, 6, 4, c, 1);
    sphereL(b, bx, 0.55 * S, 0.9 * S * 0.5 + 2.4, 0, 0.3 * S, 0.3 * S, 0.3 * S, 5, 4, [0.1, 0.35, 0.4], 1);
    sphereL(b, bx, 0.88 * S, 0.9 * S * 0.5 + 2.6, 0, 0.2 * S, 0.2 * S, 0.2 * S, 5, 3, c, 1);
    boxL(b, bx, 1.12 * S, 0.9 * S * 0.5 + 2.4, 0, 0.14 * S, 0.05 * S, 0.05 * S, [1, 0.6, 0.2], 1);
    boxL(b, bx, -0.8 * S, 0.9 * S * 0.5 + 1.8, 0, 0.35 * S, 0.06 * S, 0.22 * S, c2, 1);
    for (const s of [-1, 1]) {
      const wa = fly ? Math.sin(o.flap || 0) * 0.9 * s : 0.05;
      const wing = xfMul(bx, xfFrom(0, 0, wa + (fly ? 0 : 1.4 * s), 0, 0.9 * S * 0.5 + 2.2, s * 0.28 * S));
      sphereL(b, wing, -0.1 * S, 0, s * 0.55 * S, 0.5 * S, 0.06 * S, 0.65 * S, 5, 3, c2, 1);
    }
    if (!fly) for (const s of [-1, 1]) boxL(b, base, Math.sin(ph + s) * 0.3 * sp, 0.9, s * 0.15 * S, 0.04 * S, 0.9, 0.04 * S, [1, 0.45, 0.5], 1);
    return;
  }
  const dog = o.kind === 'dog', len = dog ? 0.75 : 0.62, hgt = dog ? 0.62 : 0.5;
  const sw = (ph) => Math.sin(ph) * 0.7 * sp, bob = Math.abs(Math.sin(ph * 2)) * 0.03 * S * sp;
  sphereL(b, base, 0, hgt * S + bob, 0, len * S, 0.36 * S, 0.3 * S, 7, 5, c, 1);
  sphereL(b, base, 0.45 * S, (hgt + 0.06) * S + bob, 0, 0.36 * S, 0.37 * S, 0.33 * S, 6, 4, c, 1);
  sphereL(b, base, -0.45 * S, hgt * S + bob, 0, 0.36 * S, 0.34 * S, 0.3 * S, 6, 4, c, 1);
  sphereL(b, base, 0, (hgt - 0.02) * S + bob, 0, len * 0.6 * S, 0.26 * S, 0.31 * S, 5, 3, c2, 1);
  const headY = (hgt + (dog ? 0.32 : 0.24)) * S + bob, hx = (dog ? 0.98 : 0.78) * S;
  sphereL(b, base, hx, headY, 0, 0.3 * S, 0.27 * S, 0.26 * S, 6, 4, c, 1);
  boxL(b, base, hx + 0.28 * S, headY - 0.06 * S, 0, dog ? 0.2 * S : 0.1 * S, 0.1 * S, 0.1 * S, c2, 1);
  boxL(b, base, hx + (dog ? 0.48 : 0.36) * S, headY - 0.03 * S, 0, 0.03 * S, 0.04 * S, 0.05 * S, [0.02, 0.02, 0.03], 1);
  for (const s of [-1, 1]) {
    boxL(b, base, hx + 0.12 * S, headY + 0.07 * S, s * 0.1 * S, 0.02 * S, 0.02 * S, 0.03 * S, [0.02, 0.02, 0.03], 0);
    const ear = xfMul(base, xfFrom(0, dog ? 0.2 : 0, s * 0.3, hx - 0.05 * S, headY + 0.2 * S, s * 0.13 * S));
    if (dog) boxL(b, ear, 0, -0.04 * S, 0, 0.06 * S, 0.16 * S, 0.04 * S, c, 1); else sphereL(b, ear, 0, 0.06 * S, 0, 0.07 * S, 0.14 * S, 0.05 * S, 4, 3, c, 1);
  }
  if (dog) { cylL(b, base, hx - 0.28 * S, headY - 0.3 * S, 0, 0.17 * S, 0.17 * S, 0.06 * S, 6, o.collar || [0, 0.9, 1], 2, 0); }
  const wag = dead ? 0 : Math.sin((o.t || 0) * (dog ? 14 : 4)) * (dog ? 0.7 : 0.25);
  const tail = xfMul(base, xfFrom(wag, dog ? 0.9 : 1.2, 0, -0.78 * S, (hgt + 0.06) * S + bob, 0));
  cylL(b, tail, 0, 0, 0, 0.07 * S, dog ? 0.04 * S : 0.05 * S, (dog ? 0.55 : 0.8) * S, 5, c, 1, 0);
  for (const f of [[0.46, 1], [0.46, -1], [-0.46, 1], [-0.46, -1]]) {
    const swing = sw(ph + (f[0] > 0 ? 0 : Math.PI) + (f[1] > 0 ? 0 : Math.PI * 0.5));
    const leg = xfMul(base, xfFrom(0, swing, 0, f[0] * S, (hgt - 0.12) * S + bob, f[1] * 0.17 * S));
    cylL(b, leg, 0, -(hgt - 0.1) * S, 0, 0.05 * S, 0.075 * S, (hgt - 0.1) * S, 5, c, 1, 0);
    boxL(b, leg, 0.04 * S, -(hgt - 0.1) * S, 0, 0.09 * S, 0.03 * S, 0.06 * S, c2, 1);
  }
}
