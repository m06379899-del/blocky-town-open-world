// Asset loader: assets/*.glb load kore; na paile sundor procedural fallback banay,
// jate game kokhono bhenge na jay. Contract: meters, origin ground-center,
// hero/NPC origin paye, limb mesh-er naam torso/head/arm_L/arm_R/leg_L/leg_R (pivot origin).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const ASSET_NAMES = [
  'house', 'interior_house', 'shop', 'interior_shop', 'school', 'bakery',
  'hero', 'npc1', 'npc2', 'npc3', 'npc4', 'dog', 'bicycle', 'car',
  'tree1', 'tree2', 'pine', 'bush', 'flower', 'rock', 'lamp', 'fountain',
  'bench', 'fence', 'star', 'coin', 'balloon',
];

// Shared glowing materials — raate main.js egular emissive baray.
function glowMat(name, color, emissive) {
  const m = new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0, roughness: 0.4 });
  m.name = name;
  return m;
}
export const sharedMats = {
  window_glow: glowMat('window_glow', 0xbfe3ff, 0xffc766),
  lamp_glow: glowMat('lamp_glow', 0xfff2c0, 0xffd34d),
  headlight: glowMat('headlight', 0xfff6d8, 0xfff0b0),
  water: new THREE.MeshStandardMaterial({ color: 0x2e9be6, transparent: true, opacity: 0.82, roughness: 0.15, metalness: 0.1 }),
};
sharedMats.water.name = 'water';
// GLB theke paowa same-name material-gulao ekhane joma hoy, jate raate jole.
export const glowRegistry = { window_glow: [sharedMats.window_glow], lamp_glow: [sharedMats.lamp_glow], headlight: [sharedMats.headlight], water: [sharedMats.water] };

const matCache = new Map();
function mat(color, rough = 0.85) {
  const key = color + '/' + rough;
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, flatShading: true }));
  return matCache.get(key);
}
function box(w, h, d, color, x = 0, y = 0, z = 0, name = '') {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === 'number' ? mat(color) : color);
  m.position.set(x, y, z); if (name) m.name = name;
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cyl(rt, rb, h, color, x = 0, y = 0, z = 0, seg = 12, name = '') {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), typeof color === 'number' ? mat(color) : color);
  m.position.set(x, y, z); if (name) m.name = name;
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function sph(r, color, x = 0, y = 0, z = 0, name = '') {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 11), typeof color === 'number' ? mat(color) : color);
  m.position.set(x, y, z); if (name) m.name = name;
  m.castShadow = true;
  return m;
}
function cone(r, h, color, x = 0, y = 0, z = 0, seg = 12) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat(color));
  m.position.set(x, y, z); m.castShadow = true;
  return m;
}
// Limb: geometry niche namiye pivot origin upore (shoulder/hip) rakha hoy.
function limb(w, len, d, color, x, y, name) {
  const geo = new THREE.BoxGeometry(w, len, d);
  geo.translate(0, -len / 2, 0);
  const m = new THREE.Mesh(geo, mat(color));
  m.position.set(x, y, 0); m.name = name; m.castShadow = true;
  return m;
}

function buildCharacter({ shirt, pants, skin = 0xf2c49b, hair = 0x2b2118, dress = false }) {
  const g = new THREE.Group();
  const legL = limb(0.17, 0.78, 0.2, dress ? skin : pants, -0.13, 0.82, 'leg_L');
  const legR = limb(0.17, 0.78, 0.2, dress ? skin : pants, 0.13, 0.82, 'leg_R');
  const shoeL = box(0.19, 0.1, 0.3, 0x333333, 0, -0.74, 0.05); legL.add(shoeL);
  const shoeR = box(0.19, 0.1, 0.3, 0x333333, 0, -0.74, 0.05); legR.add(shoeR);
  g.add(legL, legR);
  const torso = box(0.56, 0.68, 0.32, shirt, 0, 1.16, 0, 'torso');
  g.add(torso);
  if (dress) g.add(cone(0.42, 0.55, shirt, 0, 0.72, 0, 14));
  const armL = limb(0.15, 0.62, 0.17, shirt, -0.36, 1.44, 'arm_L');
  const armR = limb(0.15, 0.62, 0.17, shirt, 0.36, 1.44, 'arm_R');
  armL.add(sph(0.09, skin, 0, -0.64, 0)); armR.add(sph(0.09, skin, 0, -0.64, 0));
  g.add(armL, armR);
  const headGeo = new THREE.BoxGeometry(0.44, 0.46, 0.42);
  headGeo.translate(0, 0.23, 0);
  const head = new THREE.Mesh(headGeo, mat(skin));
  head.position.set(0, 1.52, 0); head.name = 'head'; head.castShadow = true;
  head.add(box(0.48, 0.16, 0.46, hair, 0, 0.44, -0.02));           // chul
  head.add(box(0.07, 0.09, 0.03, 0x222222, -0.11, 0.24, 0.215));  // chokh
  head.add(box(0.07, 0.09, 0.03, 0x222222, 0.11, 0.24, 0.215));
  head.add(box(0.16, 0.04, 0.03, 0xc96f5a, 0, 0.09, 0.215));      // mukh
  g.add(head);
  return g;
}

function roofPrism(w, h, d, color, y) {
  const geo = new THREE.ConeGeometry(1, h, 4);
  const m = new THREE.Mesh(geo, mat(color));
  m.scale.set(w * 0.74, 1, d * 0.74);
  m.rotation.y = Math.PI / 4;
  m.position.y = y; m.castShadow = true;
  return m;
}
function building({ w, d, h, wall, roof, doorColor = 0x8a5a2b, awning = null, sign = null }) {
  const g = new THREE.Group();
  g.add(box(w, h, d, wall, 0, h / 2, 0));
  g.add(roofPrism(w, h * 0.55, d, roof, h + h * 0.27));
  const door = box(1.1, 2.1, 0.12, doorColor, 0, 1.05, d / 2 + 0.04, 'door');
  g.add(door);
  g.add(sph(0.06, 0xffd34d, 0.38, 1.05, d / 2 + 0.14));
  for (const sx of [-1, 1]) {
    const win = box(1.0, 1.0, 0.08, sharedMats.window_glow, sx * w * 0.3, h * 0.58, d / 2 + 0.03);
    g.add(win);
    g.add(box(1.14, 0.1, 0.1, 0xffffff, sx * w * 0.3, h * 0.58 + 0.55, d / 2 + 0.04));
    const side = box(0.08, 1.0, 1.0, sharedMats.window_glow, sx * (w / 2 + 0.03), h * 0.58, 0);
    g.add(side);
  }
  if (awning) {
    const a = box(w * 0.8, 0.12, 1.6, awning, 0, 2.55, d / 2 + 0.8);
    a.rotation.x = 0.35; g.add(a);
  }
  if (sign) g.add(box(w * 0.62, 0.8, 0.14, sign, 0, h - 0.35, d / 2 + 0.1));
  g.add(box(w + 0.6, 0.25, d + 0.6, 0xb8a888, 0, 0.12, 0)); // bhitti / step
  return g;
}
function interior({ w = 12, d = 10, wall = 0xf7e3c3, floor = 0xc98d5a, shop = false }) {
  const g = new THREE.Group();
  const fl = box(w, 0.15, d, floor, 0, -0.07, 0); fl.castShadow = false; g.add(fl);
  g.add(box(w, 3.6, 0.3, wall, 0, 1.8, -d / 2));
  g.add(box(0.3, 3.6, d, wall, -w / 2, 1.8, 0));
  g.add(box(0.3, 3.6, d, wall, w / 2, 1.8, 0));
  g.add(box(w, 3.6, 0.3, wall, 0, 1.8, d / 2));
  const door = box(1.2, 2.2, 0.14, 0x8a5a2b, 0, 1.1, d / 2 - 0.1, 'door');
  g.add(door);
  for (const sx of [-1, 1]) g.add(box(1.4, 1.2, 0.08, sharedMats.window_glow, sx * w * 0.3, 2.1, -d / 2 + 0.18));
  g.add(box(3.4, 0.06, 2.4, 0xd94f6a, 0, 0.04, 0.6)); // carpet
  if (shop) {
    g.add(box(5.4, 1.1, 1.1, 0x8a5a2b, 0, 0.55, -2.6)); // counter
    g.add(box(5.6, 0.12, 1.3, 0xf7e3c3, 0, 1.16, -2.6));
    for (let i = 0; i < 4; i++) {
      g.add(box(w - 2, 0.12, 0.6, 0xa9743f, 0, 1.5 + i * 0.55, -d / 2 + 0.55));
      for (let j = 0; j < 7; j++) g.add(box(0.42, 0.42, 0.42, [0xe74c3c, 0xf1c40f, 0x2ecc71, 0x3498db, 0xe67e22, 0x9b59b6, 0x1abc9c][j], -w / 2 + 1.6 + j * 1.45, 1.78 + i * 0.55, -d / 2 + 0.55));
    }
  } else {
    g.add(box(2.2, 0.55, 1.1, 0x4aa8e8, -w / 2 + 1.5, 0.35, -d / 2 + 1.1)); // bed
    g.add(box(0.7, 0.22, 0.9, 0xffffff, -w / 2 + 0.75, 0.68, -d / 2 + 1.1));
    g.add(cyl(0.85, 0.85, 0.1, 0xa9743f, 2.2, 0.78, -1.4));               // table
    g.add(cyl(0.09, 0.09, 0.78, 0x8a5a2b, 2.2, 0.39, -1.4));
    g.add(box(1.8, 1.5, 0.5, 0x9b59b6, w / 2 - 1.2, 0.75, -d / 2 + 0.55)); // almari
    g.add(box(2.4, 1.1, 0.9, 0x2ecc71, w / 2 - 1.6, 0.55, 1.8));           // sofa
  }
  return g;
}
function wheel(r, wdt, color = 0x222222) {
  const geo = new THREE.CylinderGeometry(r, r, wdt, 18);
  geo.rotateZ(Math.PI / 2); // axis = X, gari/cycle shamne +Z
  const m = new THREE.Mesh(geo, mat(color));
  m.castShadow = true;
  const hubGeo = new THREE.CylinderGeometry(r * 0.35, r * 0.35, wdt + 0.03, 12);
  hubGeo.rotateZ(Math.PI / 2);
  m.add(new THREE.Mesh(hubGeo, mat(0xcccccc)));
  return m;
}

const FALLBACKS = {
  hero: () => buildCharacter({ shirt: 0xe03131, pants: 0x2b5ea7 }),
  npc1: () => buildCharacter({ shirt: 0x2ecc71, pants: 0x6b4a2b }),
  npc2: () => buildCharacter({ shirt: 0xff8fab, pants: 0xffffff, dress: true, hair: 0x1a120b }),
  npc3: () => buildCharacter({ shirt: 0xf1c40f, pants: 0x34495e, hair: 0x555555 }),
  npc4: () => buildCharacter({ shirt: 0x9b59b6, pants: 0x1abc9c, dress: true }),
  house: () => building({ w: 7, d: 6, h: 3.6, wall: 0xfff1d6, roof: 0xd94f3d }),
  interior_house: () => interior({}),
  shop: () => building({ w: 9, d: 7, h: 4.2, wall: 0xd6f0ff, roof: 0x2b7fb8, awning: 0xe74c3c, sign: 0xffd34d }),
  interior_shop: () => interior({ w: 13, d: 10, wall: 0xe3f4ff, shop: true }),
  school: () => building({ w: 13, d: 8, h: 5, wall: 0xffe9b0, roof: 0xe67e22, sign: 0x2ecc71 }),
  bakery: () => building({ w: 8, d: 7, h: 4, wall: 0xffe0ec, roof: 0xb85c8a, awning: 0xff8fab, sign: 0xfff1d6 }),
  dog: () => {
    const g = new THREE.Group(); const fur = 0xd9a05b;
    g.add(box(0.42, 0.42, 0.85, fur, 0, 0.48, 0));
    g.add(box(0.4, 0.4, 0.42, fur, 0, 0.72, 0.55));
    g.add(box(0.22, 0.2, 0.28, 0xf2d5ae, 0, 0.62, 0.85));
    g.add(sph(0.06, 0x222222, 0, 0.68, 1.0));
    g.add(box(0.12, 0.3, 0.08, 0xb87f3d, -0.24, 0.78, 0.48));
    g.add(box(0.12, 0.3, 0.08, 0xb87f3d, 0.24, 0.78, 0.48));
    g.add(box(0.07, 0.09, 0.03, 0x222222, -0.12, 0.8, 0.77));
    g.add(box(0.07, 0.09, 0.03, 0x222222, 0.12, 0.8, 0.77));
    const tailGeo = new THREE.BoxGeometry(0.11, 0.11, 0.5); tailGeo.translate(0, 0, -0.25);
    const tail = new THREE.Mesh(tailGeo, mat(fur));
    tail.position.set(0, 0.62, -0.42); tail.name = 'tail'; tail.rotation.x = -0.7; tail.castShadow = true;
    g.add(tail);
    for (const [x, z] of [[-0.15, 0.3], [0.15, 0.3], [-0.15, -0.3], [0.15, -0.3]])
      g.add(box(0.13, 0.34, 0.13, fur, x, 0.17, z));
    g.add(box(0.46, 0.12, 0.46, 0xe03131, 0, 0.66, 0.42)); // collar
    return g;
  },
  bicycle: () => {
    const g = new THREE.Group();
    const wf = wheel(0.36, 0.07); wf.position.set(0, 0.36, 0.55); wf.name = 'wheel_F';
    const wr = wheel(0.36, 0.07); wr.position.set(0, 0.36, -0.55); wr.name = 'wheel_R';
    g.add(wf, wr);
    const frame = box(0.07, 0.07, 1.0, 0xe03131, 0, 0.72, 0); frame.rotation.x = 0.12; g.add(frame);
    const down = box(0.07, 0.07, 0.85, 0xe03131, 0, 0.55, 0.22); down.rotation.x = -0.7; g.add(down);
    g.add(cyl(0.035, 0.035, 0.55, 0x888888, 0, 0.85, 0.52));
    const bar = cyl(0.03, 0.03, 0.55, 0x444444, 0, 1.12, 0.52); bar.rotation.z = Math.PI / 2; g.add(bar);
    g.add(box(0.3, 0.08, 0.34, 0x6b4a2b, 0, 0.95, -0.28));
    g.add(cyl(0.035, 0.035, 0.5, 0x888888, 0, 0.7, -0.3));
    return g;
  },
  car: () => {
    const g = new THREE.Group();
    g.add(box(1.9, 0.62, 4.1, 0x2b7fb8, 0, 0.62, 0));
    g.add(box(1.7, 0.62, 2.0, 0x9fd8f7, 0, 1.2, -0.15));
    g.add(box(1.76, 0.12, 2.1, 0x2b7fb8, 0, 1.56, -0.15));
    g.add(box(1.94, 0.3, 0.25, 0xdddddd, 0, 0.42, 2.08));
    g.add(box(1.94, 0.3, 0.25, 0xdddddd, 0, 0.42, -2.08));
    for (const sx of [-1, 1]) {
      const hl = sph(0.16, sharedMats.headlight, sx * 0.62, 0.72, 2.06); g.add(hl);
      g.add(box(0.34, 0.16, 0.06, 0xe03131, sx * 0.62, 0.72, -2.06));
    }
    const pos = { wheel_FL: [-0.92, 1.35], wheel_FR: [0.92, 1.35], wheel_RL: [-0.92, -1.35], wheel_RR: [0.92, -1.35] };
    for (const [name, [x, z]] of Object.entries(pos)) {
      const w = wheel(0.4, 0.3); w.position.set(x, 0.4, z); w.name = name; g.add(w);
    }
    return g;
  },
  tree1: () => {
    const g = new THREE.Group();
    g.add(cyl(0.22, 0.32, 1.8, 0x8a5a2b, 0, 0.9, 0));
    g.add(sph(1.5, 0x3d9b35, 0, 3.1, 0));
    g.add(sph(1.05, 0x4cb944, -0.95, 2.5, 0.3));
    g.add(sph(1.05, 0x358a2e, 0.95, 2.6, -0.25));
    for (let i = 0; i < 6; i++) g.add(sph(0.13, 0xe03131, Math.sin(i * 2.4) * 1.25, 2.6 + (i % 3) * 0.45, Math.cos(i * 2.4) * 1.25));
    return g;
  },
  tree2: () => {
    const g = new THREE.Group();
    g.add(cyl(0.18, 0.28, 2.4, 0x7a4e24, 0, 1.2, 0));
    g.add(sph(1.25, 0xff9ecb, 0, 3.6, 0));
    g.add(sph(0.9, 0xffb7d9, -0.85, 3.0, 0.2));
    g.add(sph(0.9, 0xff8fab, 0.85, 3.1, -0.2));
    return g;
  },
  pine: () => {
    const g = new THREE.Group();
    g.add(cyl(0.16, 0.26, 1.2, 0x6b4a2b, 0, 0.6, 0));
    g.add(cone(1.5, 2.2, 0x1e6e3c, 0, 2.0, 0, 10));
    g.add(cone(1.15, 1.9, 0x25804a, 0, 3.3, 0, 10));
    g.add(cone(0.78, 1.6, 0x2e9b5a, 0, 4.5, 0, 10));
    return g;
  },
  bush: () => {
    const g = new THREE.Group();
    g.add(sph(0.62, 0x3d9b35, 0, 0.5, 0));
    g.add(sph(0.45, 0x4cb944, -0.5, 0.38, 0.15));
    g.add(sph(0.45, 0x358a2e, 0.5, 0.4, -0.1));
    return g;
  },
  flower: () => {
    const g = new THREE.Group();
    g.add(cyl(0.03, 0.03, 0.55, 0x2e9b5a, 0, 0.27, 0, 6));
    const colors = [0xff5a8a, 0xffd34d, 0xff7b3d, 0xb983ff];
    const c = colors[Math.floor(Math.random() * colors.length)];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.add(sph(0.11, c, Math.cos(a) * 0.16, 0.6, Math.sin(a) * 0.16));
    }
    g.add(sph(0.11, 0xfff3b0, 0, 0.63, 0));
    return g;
  },
  rock: () => {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7, 0), mat(0x9aa0a6));
    m.position.y = 0.45; m.scale.y = 0.75; m.castShadow = true; m.receiveShadow = true;
    const g = new THREE.Group(); g.add(m); return g;
  },
  lamp: () => {
    const g = new THREE.Group();
    g.add(cyl(0.09, 0.13, 3.4, 0x3a4a52, 0, 1.7, 0, 10));
    g.add(cyl(0.3, 0.36, 0.3, 0x3a4a52, 0, 0.15, 0, 10));
    const globe = sph(0.3, sharedMats.lamp_glow, 0, 3.65, 0); g.add(globe);
    g.add(cone(0.45, 0.35, 0x3a4a52, 0, 4.05, 0, 10));
    return g;
  },
  fountain: () => {
    const g = new THREE.Group();
    g.add(cyl(3.2, 3.45, 0.75, 0xd8cfc0, 0, 0.37, 0, 22));
    const water = cyl(2.9, 2.9, 0.14, sharedMats.water, 0, 0.68, 0, 22);
    water.name = 'water'; water.castShadow = false; g.add(water);
    g.add(cyl(0.32, 0.45, 1.7, 0xd8cfc0, 0, 1.1, 0, 12));
    g.add(cyl(1.05, 0.7, 0.3, 0xd8cfc0, 0, 2.0, 0, 16));
    const top = cyl(0.9, 0.9, 0.1, sharedMats.water, 0, 2.16, 0, 16); top.castShadow = false; g.add(top);
    g.add(sph(0.28, 0xffd34d, 0, 2.55, 0));
    return g;
  },
  bench: () => {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) g.add(box(2.0, 0.09, 0.16, 0xa9743f, 0, 0.55, -0.2 + i * 0.2));
    for (let i = 0; i < 2; i++) {
      const b = box(2.0, 0.16, 0.08, 0xa9743f, 0, 0.85 + i * 0.28, -0.34 - i * 0.05);
      b.rotation.x = -0.18; g.add(b);
    }
    for (const sx of [-1, 1]) g.add(box(0.1, 0.55, 0.55, 0x3a4a52, sx * 0.85, 0.27, 0));
    return g;
  },
  fence: () => {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      g.add(box(0.14, 1.05, 0.08, 0xffffff, -1.35 + i * 0.9, 0.52, 0));
      g.add(cone(0.12, 0.22, 0xffffff, -1.35 + i * 0.9, 1.14, 0, 4));
    }
    g.add(box(3.0, 0.13, 0.06, 0xffffff, 0, 0.78, -0.05));
    g.add(box(3.0, 0.13, 0.06, 0xffffff, 0, 0.36, -0.05));
    return g;
  },
  star: () => {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 0.55 : 0.24;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04 });
    geo.translate(0, 0, -0.09);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xffd34d, emissive: 0xcc8800, emissiveIntensity: 0.55, roughness: 0.3 }));
    m.position.y = 0.7; m.castShadow = true;
    const g = new THREE.Group(); g.add(m); return g;
  },
  coin: () => {
    const geo = new THREE.CylinderGeometry(0.34, 0.34, 0.09, 20);
    geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xffc93d, emissive: 0x996600, emissiveIntensity: 0.4, roughness: 0.25, metalness: 0.5 }));
    m.position.y = 0.55; m.castShadow = true;
    const g = new THREE.Group(); g.add(m); return g;
  },
  balloon: () => {
    const g = new THREE.Group();
    const b = sph(1.0, 0xe74c3c, 0, 1.55, 0);
    b.scale.y = 1.18; g.add(b);
    for (let i = 0; i < 4; i++) {
      const stripe = sph(1.01, i % 2 ? 0xffd34d : 0x4aa8e8, 0, 1.55, 0);
      stripe.scale.set(0.45, 1.19, 1.01);
      stripe.rotation.y = (i / 4) * Math.PI;
      g.add(stripe);
    }
    g.add(cone(0.22, 0.35, 0x8a5a2b, 0, 0.32, 0, 10));
    g.add(cyl(0.02, 0.02, 0.5, 0x666666, 0, 0.05, 0, 5));
    return g;
  },
};

const templates = new Map();
export const assetStatus = {}; // name -> 'glb' | 'fallback'

function registerGlow(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (m && glowRegistry[m.name] && !glowRegistry[m.name].includes(m)) glowRegistry[m.name].push(m);
    }
  });
}

export async function loadAssets(onProgress) {
  const loader = new GLTFLoader();
  let done = 0;
  await Promise.all(ASSET_NAMES.map(async (name) => {
    try {
      const gltf = await Promise.race([
        loader.loadAsync(`assets/${name}.glb`),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 12000)),
      ]);
      const scene = gltf.scene;
      scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      registerGlow(scene);
      templates.set(name, scene);
      assetStatus[name] = 'glb';
    } catch (e) {
      templates.set(name, FALLBACKS[name]());
      assetStatus[name] = 'fallback';
    }
    done++;
    if (onProgress) onProgress(done, ASSET_NAMES.length);
  }));
  return assetStatus;
}

export function cloneAsset(name) {
  const t = templates.get(name);
  if (!t) return FALLBACKS[name] ? FALLBACKS[name]() : new THREE.Group();
  return t.clone(true);
}
export function findPart(root, name) {
  let found = null;
  root.traverse((o) => { if (!found && o.name === name) found = o; });
  return found;
}
