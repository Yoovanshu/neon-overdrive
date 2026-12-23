
/* ---------------------------- MODEL TEMPLATES ---------------------------- */
const GLASS = [0.04, 0.09, 0.15];
// where each vehicle's wheels sit: [x, z, radius, steers]. The models themselves are built in p9g_actors.js.
const CarModels = {
  wheels: {
    valkyrie: [[15.5, 10.4, 4.9, 1], [15.5, -10.4, 4.9, 1], [-15, 10.6, 5.1, 0], [-15, -10.6, 5.1, 0]],
    enforcer: [[16, 11, 5.2, 1], [16, -11, 5.2, 1], [-15.5, 11, 5.2, 0], [-15.5, -11, 5.2, 0]],
    metrocab: [[15, 10.4, 5, 1], [15, -10.4, 5, 1], [-14.5, 10.6, 5, 0], [-14.5, -10.6, 5, 0]],
    mule: [[21, 13.2, 6.6, 1], [21, -13.2, 6.6, 1], [-20, 13.4, 6.6, 0], [-20, -13.4, 6.6, 0]],
    kitsune: [[11.8, 0, 5.4, 1], [-11.8, 0, 5.4, 0]]
  }
};

/* ---- how people look (the models are built in p9g_actors.js) ---- */
const SKINS = [[0.87, 0.68, 0.55], [0.78, 0.58, 0.44], [0.62, 0.44, 0.32], [0.45, 0.31, 0.22], [0.95, 0.78, 0.66], [0.34, 0.23, 0.17]];
const HAIRS = [[0.04, 0.04, 0.05], [0.12, 0.08, 0.05], [0.28, 0.17, 0.09], [0.72, 0.58, 0.28], [0.4, 0.14, 0.08], [0.6, 0.6, 0.64], [1, 0.1, 0.55], [0, 0.8, 0.95]];
const TOPS = [[0.12, 0.13, 0.18], [0.2, 0.22, 0.3], [0.38, 0.1, 0.16], [0.15, 0.26, 0.18], [0.5, 0.4, 0.14], [0.1, 0.3, 0.34], [0.55, 0.55, 0.6], [0.05, 0.05, 0.06], [0.3, 0.14, 0.4]];
const BOTTOMS = [[0.08, 0.12, 0.26], [0.05, 0.05, 0.07], [0.32, 0.28, 0.2], [0.2, 0.2, 0.24], [0.14, 0.1, 0.1]];
function makePedLook() {
  const r = Math.random, pick = (a) => a[(r() * a.length) | 0], o = r();
  const outfit = o < 0.26 ? 'jacket' : o < 0.46 ? 'hoodie' : o < 0.6 ? 'coat' : o < 0.76 ? 'dress' : o < 0.86 ? 'suit' : 'casual';
  return {
    skin: pick(SKINS), hair: pick(HAIRS), hairStyle: (r() * 4) | 0, outfit, top: pick(TOPS), bottom: pick(BOTTOMS), shoes: [0.06 + r() * 0.2, 0.06 + r() * 0.1, 0.07],
    neon: cachedRgb(NEONS[(r() * NEONS.length) | 0]), bag: r() < 0.32, umb: r() < 0.5, glasses: r() < 0.16, hat: r() < 0.12, phones: r() < 0.14, build: 0.9 + r() * 0.2, hgt: 0.93 + r() * 0.14
  };
}
const PLAYER_LOOK = { skin: [0.8, 0.6, 0.5], hair: [0.05, 0.05, 0.07], hairStyle: 3, outfit: 'jacket', top: [0.06, 0.08, 0.14], bottom: [0.04, 0.05, 0.08], shoes: [0.05, 0.05, 0.07], neon: [0, 0.95, 1], glasses: true, glassCol: [0, 0.95, 1], build: 1, hgt: 1, gloves: true };
const POLICE_LOOK = { skin: [0.75, 0.56, 0.44], hair: [0.05, 0.05, 0.06], hairStyle: 0, outfit: 'police', top: [0.05, 0.1, 0.24], bottom: [0.04, 0.06, 0.14], shoes: [0.03, 0.03, 0.04], neon: [1, 0.15, 0.25], hat: 'cap', build: 1.02, hgt: 1 };
const SWAT_LOOK = { skin: [0.7, 0.52, 0.4], hair: [0.05, 0.05, 0.06], hairStyle: 0, outfit: 'tactical', top: [0.07, 0.08, 0.1], bottom: [0.06, 0.07, 0.09], shoes: [0.03, 0.03, 0.04], neon: [1, 0.75, 0.1], helmet: [0.05, 0.06, 0.08], build: 1.12, hgt: 1.04 };
const ARMY_LOOK = { skin: [0.72, 0.54, 0.42], hair: [0.1, 0.07, 0.05], hairStyle: 0, outfit: 'tactical', top: [0.17, 0.22, 0.12], bottom: [0.15, 0.19, 0.11], shoes: [0.06, 0.05, 0.04], neon: [1, 0.3, 0.2], helmet: [0.15, 0.2, 0.11], build: 1.1, hgt: 1.02 };
function buildHeliTemplate() {
  const T = new MeshBuf(LIT, 2000), I = XF_ID, A = [1, 1, 1];
  loftL(T, I, [{ x: -20, yb: -3, yt: 3, hw: 2.2 }, { x: -8, yb: -8, yt: 8.5, hw: 8 }, { x: 6, yb: -9, yt: 9.5, hw: 10.5 }, { x: 20, yb: -6.5, yt: 6, hw: 7.5 }, { x: 30, yb: -2.5, yt: 3, hw: 3 }], 10, [0.13, 0.15, 0.2], 1, 2.6);
  loftL(T, I, [{ x: 8, yb: -1, yt: 2, hw: 7 }, { x: 16, yb: -3, yt: 7, hw: 7.4 }, { x: 25, yb: -2.5, yt: 3.4, hw: 4.6 }], 8, GLASS, 3, 2.6);
  boxL(T, I, -42, 3.2, 0, 22, 1.8, 1.8, [0.12, 0.13, 0.18], 1);
  boxL(T, I, -62, 8, 0, 3, 5.5, 0.5, [0.12, 0.13, 0.18], 1);
  boxL(T, I, -62, 12, 0, 1.2, 0.3, 4, A, 21);
  for (const s of [-1, 1]) { boxL(T, I, 2, -13, s * 8.5, 16, 0.8, 0.8, [0.06, 0.06, 0.08], 1); boxL(T, I, -6, -10, s * 8.5, 0.8, 3, 0.8, [0.06, 0.06, 0.08], 1); boxL(T, I, 10, -10, s * 8.5, 0.8, 3, 0.8, [0.06, 0.06, 0.08], 1); boxL(T, I, 3, 5.5, s * 11, 6, 0.5, 0.6, A, 21); }
  sphereL(T, I, 26, -4.5, 0, 3, 3, 3, 8, 5, [0.9, 0.95, 1], 2);
  boxL(T, I, 0, 10.5, 0, 1.6, 1.5, 1.6, [0.1, 0.1, 0.14], 1);
  return T;
}
