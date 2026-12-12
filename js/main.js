// SUPER DUPER OPEN WORLD — main game logic.
// Endless chunked duniya, hero, NPC, quest, gari/cycle/balloon, dokan, mach, chash — shob ekhane.
import * as THREE from 'three';
import { loadAssets, cloneAsset, findPart, glowRegistry, sharedMats, assetStatus } from './assets.js';
import { chunkRng, clamp, lerp, rand, pick, angleLerp } from './utils.js';
import { startMusic, setMuted, isMuted, stopVoice, isVoicePlaying, sfx } from './audio.js';
import { loadVoiceManifest, preloadVoices, playVoiceLine, playNextNpcVoice } from './voices.js';
import { createAutoVoiceState, markNpcTalked, evaluateProximity, PROX_RESET_RADIUS } from './proximity.js';

const $ = (id) => document.getElementById(id);
const CHUNK = 60;
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

// ---------------- Save / state ----------------
const SAVE_KEY = 'super-duper-open-world-v1';
const save = Object.assign({
  coins: 20, stars: 0, inventory: {}, achievements: [], shirt: 0,
  unlockedShirts: [0], collected: [], blocks: [], explored: [], pos: null,
}, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'));
let saveTimer = 0;
function persist() {
  save.pos = mode === 'outdoor' ? [hero.position.x, hero.position.z] : save.pos;
  save.explored = [...explored].slice(-600);
  save.collected = [...collectedIds].slice(-800);
  save.blocks = blocks.map((b) => [b.x, b.y, b.z, b.color]);
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* storage full — ignore */ }
}
const collectedIds = new Set(save.collected || []);
const explored = new Set(save.explored || []);

// ---------------- Renderer / scene ----------------
const canvas = $('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 90, 320);
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 900);

const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x6aa84f, 0.95);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d8, 1.9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -55; sun.shadow.camera.right = 55;
sun.shadow.camera.top = 55; sun.shadow.camera.bottom = -55;
sun.shadow.camera.far = 260; sun.shadow.bias = -0.0006;
scene.add(sun); scene.add(sun.target);
const moonLight = new THREE.DirectionalLight(0x8fb7ff, 0);
scene.add(moonLight); scene.add(moonLight.target);

const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(9, 16, 12),
  new THREE.MeshBasicMaterial({ color: 0xffdf6b, fog: false }));
const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 12),
  new THREE.MeshBasicMaterial({ color: 0xf4f6ff, fog: false }));
scene.add(sunMesh, moonMesh);

// Raater tara (sky stars)
const skyStarGeo = new THREE.BufferGeometry();
{
  const pts = [];
  for (let i = 0; i < 900; i++) {
    const a = Math.random() * Math.PI * 2, e = Math.acos(rand(0.02, 1));
    pts.push(Math.cos(a) * Math.sin(e) * 420, Math.cos(e) * 420, Math.sin(a) * Math.sin(e) * 420);
  }
  skyStarGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
}
const skyStars = new THREE.Points(skyStarGeo, new THREE.PointsMaterial({
  color: 0xffffff, size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0, fog: false,
}));
scene.add(skyStars);

// Durer pahar + megh (player-er shathe ghore)
const hillsGroup = new THREE.Group(); scene.add(hillsGroup);
for (let i = 0; i < 16; i++) {
  const a = (i / 16) * Math.PI * 2 + rand(-0.1, 0.1);
  const h = rand(28, 58);
  const hill = new THREE.Mesh(new THREE.ConeGeometry(rand(45, 80), h, 7),
    new THREE.MeshStandardMaterial({ color: pick([0x5da85a, 0x4c9455, 0x6db36a]), flatShading: true, roughness: 1 }));
  hill.position.set(Math.cos(a) * rand(250, 300), h / 2 - 2, Math.sin(a) * rand(250, 300));
  hillsGroup.add(hill);
}
const cloudsGroup = new THREE.Group(); scene.add(cloudsGroup);
const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.92 });
for (let i = 0; i < 22; i++) {
  const c = new THREE.Group();
  const n = 3 + Math.floor(Math.random() * 3);
  for (let j = 0; j < n; j++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(rand(2.4, 4.6), 10, 8), cloudMat);
    s.position.set(j * rand(2.2, 3.4) - n, rand(-0.5, 0.6), rand(-1.4, 1.4));
    s.scale.y = 0.55; c.add(s);
  }
  c.position.set(rand(-220, 220), rand(42, 64), rand(-220, 220));
  cloudsGroup.add(c);
}

// ---------------- Quality / Speed ----------------
let qualityMode = isTouch ? 'speed' : 'quality';
let chunkRadius = 3;
function applyQuality() {
  if (qualityMode === 'speed') {
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = false;
    sun.castShadow = false;
    chunkRadius = 3;
    $('quality-btn').textContent = '⚡ Speed';
  } else {
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
    renderer.shadowMap.enabled = true;
    sun.castShadow = true;
    chunkRadius = 5;
    $('quality-btn').textContent = '✨ Quality';
  }
  scene.traverse((o) => { if (o.isMesh) o.material.needsUpdate = true; });
  refreshChunks(true);
}

// ---------------- Helpers ----------------
function parts(root) {
  return {
    root, torso: findPart(root, 'torso'), head: findPart(root, 'head'),
    armL: findPart(root, 'arm_L'), armR: findPart(root, 'arm_R'),
    legL: findPart(root, 'leg_L'), legR: findPart(root, 'leg_R'),
  };
}
function nameSprite(text, color = '#ffffff') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = 'bold 34px sans-serif'; g.textAlign = 'center';
  g.lineWidth = 7; g.strokeStyle = 'rgba(0,0,0,0.65)';
  g.strokeText(text, 128, 42); g.fillStyle = color; g.fillText(text, 128, 42);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }));
  sp.scale.set(2.0, 0.5, 1); sp.position.y = 2.35;
  return sp;
}
let toastTimer = null;
function toast(msg, ms = 3200) {
  const el = $('toast'); el.textContent = msg; el.classList.remove('hidden'); el.style.opacity = 1;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.opacity = 0; setTimeout(() => el.classList.add('hidden'), 320); }, ms);
}
const ACHIEVEMENTS = {
  first_star: '⭐ Prothom Tara!', stars10: '⭐ 10 Tara Songroho!', coins100: '🪙 100 Coin!',
  house: '🏠 Ghore Dhukla!', fish: '🎣 Mach Dhorla!', car: '🚗 Gari Chalaila!',
  balloon: '🎈 Balloon Ride!', builder: '🧱 10 Block Banaila!', quest: '📦 Prothom Quest Shesh!',
  farm: '🌾 Foshul Tullla!', night: '🌙 Raater Pakhi!', seek: '🙈 Lukochuri Champion!',
};
function unlock(id) {
  if (save.achievements.includes(id)) return;
  save.achievements.push(id);
  const el = $('achievement-toast');
  el.textContent = '🏆 Achievement: ' + (ACHIEVEMENTS[id] || id);
  el.classList.remove('hidden');
  sfx.achievement();
  setTimeout(() => el.classList.add('hidden'), 3800);
  persist();
}
function updateHUD() {
  $('coin-count').textContent = save.coins;
  $('star-count').textContent = save.stars;
}
function addCoins(n, why = '') {
  save.coins += n; updateHUD();
  if (save.coins >= 100) unlock('coins100');
  if (why) toast(`🪙 +${n} coin — ${why}`);
  persist();
}

// Particle pool (splash, fireworks, confetti)
const PMAX = 1400;
const pGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(PMAX * 3), pCol = new Float32Array(PMAX * 3);
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const points = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.22, vertexColors: true, transparent: true, opacity: 0.95 }));
points.frustumCulled = false;
scene.add(points);
const particles = [];
function burst(pos, colorHex, count = 26, speed = 4, up = 4, life = 0.9, gravity = -9) {
  const col = new THREE.Color(colorHex);
  for (let i = 0; i < count && particles.length < PMAX; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * speed;
    particles.push({
      x: pos.x, y: pos.y, z: pos.z,
      vx: Math.cos(a) * r, vy: rand(up * 0.4, up), vz: Math.sin(a) * r,
      life: rand(life * 0.5, life), maxLife: life, gravity,
      r: col.r, g: col.g, b: col.b,
    });
  }
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.y < 0.05) { p.y = 0.05; p.vy *= -0.35; }
  }
  for (let i = 0; i < PMAX; i++) {
    const p = particles[i];
    if (p) {
      pPos.set([p.x, p.y, p.z], i * 3);
      const f = clamp(p.life / p.maxLife, 0, 1);
      pCol.set([p.r * f + (1 - f) * 0.2, p.g * f, p.b * f], i * 3);
    } else pPos.set([0, -50, 0], i * 3);
  }
  pGeo.attributes.position.needsUpdate = true;
  pGeo.attributes.color.needsUpdate = true;
}

// ---------------- Game state ----------------
let mode = 'outdoor';           // 'outdoor' | 'interior'
let rideMode = null;            // null | 'bicycle' | 'car' | 'balloon'
let started = false;
let assetsReady = false;
const blocks = [];
const townColliders = [];
const townPickups = [];
const chunks = new Map();       // "cx,cz" -> {group, colliders, pickups, ponds, doors, npcs}
let hero, heroParts, dog, dogTail, bicycle, car, balloonRide, basket;
let npcs = [];
let interiorGroup = null, interiorKind = null, returnSpot = null;
const farmPlots = [];
const landmarks = [
  { name: '⛲ Fountain Plaza', x: 0, z: 8 },
  { name: '🛒 Dokan (Shop)', x: -13, z: -9 },
  { name: '🏫 School', x: 15, z: -11 },
  { name: '🥐 Bakery', x: -15, z: 19 },
  { name: '🌾 Khet (Farm)', x: 17, z: 17 },
  { name: '🎣 Pukur (Pond)', x: -26, z: 24 },
  { name: '🎈 Balloon', x: 12, z: 6 },
];

const worldGroup = new THREE.Group(); scene.add(worldGroup);   // chunks
const townGroup = new THREE.Group(); scene.add(townGroup);
const npcGroup = new THREE.Group(); scene.add(npcGroup);
const interiorRoot = new THREE.Group(); interiorRoot.position.set(600, 0, 600); scene.add(interiorRoot);

function addPickup(list, type, x, z, id, parent) {
  if (collectedIds.has(id)) return;
  const obj = cloneAsset(type);
  obj.position.set(x, type === 'star' ? 0.6 : 0.15, z);
  parent.add(obj);
  let beam = null;
  if (type === 'star') {
    beam = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.55, 14, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
    beam.position.set(x, 7, z);
    parent.add(beam);
  }
  list.push({ obj, beam, type, x, z, id, taken: false, baseY: obj.position.y });
}
function doorWorldPos(building, localZ) {
  const v = new THREE.Vector3(0, 0, localZ);
  v.applyAxisAngle(new THREE.Vector3(0, 1, 0), building.rotation.y);
  return { x: building.position.x + v.x, z: building.position.z + v.z };
}

// ---------------- Town (spawn landmark) ----------------
const townDoors = [];
function placeTownBuilding(asset, x, z, faceAngle, kind, colliderR, doorLocalZ, label) {
  const b = cloneAsset(asset);
  b.position.set(x, 0, z); b.rotation.y = faceAngle;
  townGroup.add(b);
  townColliders.push({ x, z, r: colliderR });
  const d = doorWorldPos(b, doorLocalZ);
  townDoors.push({ x: d.x, z: d.z, kind, label, enterable: true, returnHeading: faceAngle });
  return b;
}
function buildTown() {
  // Plaza
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 0.12, 36),
    new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.95 }));
  plaza.position.y = 0.03; plaza.receiveShadow = true; townGroup.add(plaza);
  const ring = new THREE.Mesh(new THREE.RingGeometry(9.5, 10.4, 36),
    new THREE.MeshStandardMaterial({ color: 0xd94f6a, roughness: 0.9 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.1; townGroup.add(ring);

  const fountain = cloneAsset('fountain');
  fountain.position.set(0, 0.08, 0); townGroup.add(fountain);
  townColliders.push({ x: 0, z: 0, r: 3.7 });

  placeTownBuilding('shop', -16, -14, Math.atan2(16, 14), 'shop', 4.6, 4.4, 'Dokan');
  placeTownBuilding('school', 18, -16, Math.atan2(-18, 16), 'school', 5.6, 4.9, 'School');
  placeTownBuilding('bakery', -18, 14, Math.atan2(18, -14), 'bakery', 4.4, 4.4, 'Bakery');
  placeTownBuilding('house', 24, 8, Math.atan2(-24, -8), 'house', 3.9, 3.8, 'Ghor');
  placeTownBuilding('house', -8, -26, 0.4, 'house', 3.9, 3.8, 'Ghor');
  placeTownBuilding('house', 28, -26, -0.7, 'house', 3.9, 3.8, 'Ghor');

  // Benches + lamps around plaza
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const bench = cloneAsset('bench');
    bench.position.set(Math.cos(a) * 8, 0.08, Math.sin(a) * 8);
    bench.rotation.y = -a + Math.PI / 2;
    townGroup.add(bench);
    townColliders.push({ x: bench.position.x, z: bench.position.z, r: 0.9 });
    const lamp = cloneAsset('lamp');
    const la = a + 0.52;
    lamp.position.set(Math.cos(la) * 11.5, 0, Math.sin(la) * 11.5);
    townGroup.add(lamp);
    townColliders.push({ x: lamp.position.x, z: lamp.position.z, r: 0.4 });
  }
  // Trees / flowers / fences decoration
  const deco = [[-11, 6, 'tree1'], [11, -6, 'tree2'], [-24, -4, 'pine'], [8, 22, 'tree1'],
    [-30, 8, 'tree2'], [30, 20, 'pine'], [14, 28, 'tree1'], [-14, 30, 'tree1']];
  for (const [x, z, t] of deco) {
    const o = cloneAsset(t); o.position.set(x, 0, z); o.rotation.y = rand(0, 6.28);
    townGroup.add(o); townColliders.push({ x, z, r: 0.55 });
  }
  for (let i = 0; i < 26; i++) {
    const a = rand(0, Math.PI * 2), r = rand(13.5, 30);
    const f = cloneAsset(Math.random() < 0.6 ? 'flower' : 'bush');
    f.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    townGroup.add(f);
  }
  for (let i = 0; i < 5; i++) {
    const fence = cloneAsset('fence');
    fence.position.set(13 + i * 3.05, 0, 22.5);
    townGroup.add(fence);
  }
  // Town pond (swim + fishing)
  const pond = makePond(-26, 24, 7);
  townGroup.add(pond.group);
  townPond = { x: -26, z: 24, r: 7 };

  // Farm plots
  for (let i = 0; i < 6; i++) {
    const x = 14.5 + (i % 3) * 3.2, z = 14.5 + Math.floor(i / 3) * 3.4;
    const soil = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.28, 2.6),
      new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 1 }));
    soil.position.set(x, 0.14, z); soil.receiveShadow = true; townGroup.add(soil);
    const crop = new THREE.Group();
    for (let j = 0; j < 5; j++) {
      const sprout = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.8, 7),
        new THREE.MeshStandardMaterial({ color: 0x2ecc71, flatShading: true }));
      sprout.position.set(rand(-0.8, 0.8), 0.4, rand(-0.8, 0.8));
      sprout.castShadow = true; crop.add(sprout);
    }
    crop.position.set(x, 0.28, z); crop.scale.setScalar(0.01); crop.visible = false;
    townGroup.add(crop);
    farmPlots.push({ x, z, stage: 0, timer: 0, crop, soil });
  }
  // Town pickups
  addPickup(townPickups, 'star', 0, -9, 'town-star-1', townGroup);
  addPickup(townPickups, 'star', -26, 24, 'town-star-pond', townGroup);
  addPickup(townPickups, 'star', 18, -9, 'town-star-school', townGroup);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addPickup(townPickups, 'coin', Math.cos(a) * 6.2, Math.sin(a) * 6.2, 'town-coin-' + i, townGroup);
  }
}
let townPond = { x: -26, z: 24, r: 7 };
function makePond(x, z, r) {
  const group = new THREE.Group();
  const sand = new THREE.Mesh(new THREE.CircleGeometry(r + 1.4, 26),
    new THREE.MeshStandardMaterial({ color: 0xe8d29a, roughness: 1 }));
  sand.rotation.x = -Math.PI / 2; sand.position.set(x, 0.04, z); sand.receiveShadow = true;
  const water = new THREE.Mesh(new THREE.CircleGeometry(r, 26), sharedMats.water);
  water.rotation.x = -Math.PI / 2; water.position.set(x, 0.09, z);
  group.add(sand, water);
  for (let i = 0; i < 7; i++) {
    const a = rand(0, Math.PI * 2);
    const reed = cloneAsset('flower');
    reed.position.set(x + Math.cos(a) * (r + 0.8), 0, z + Math.sin(a) * (r + 0.8));
    group.add(reed);
  }
  return { group, water };
}

// ---------------- Endless chunks ----------------
const grassColors = [0x6fbf4a, 0x65b844, 0x79c954, 0x5fb03f, 0x71c04e];
const roofTints = [0xffffff, 0xffe0d6, 0xd6f0ff, 0xfff6cc];
function buildChunk(cx, cz) {
  const rng = chunkRng(cx, cz);
  const group = new THREE.Group();
  const ox = cx * CHUNK, oz = cz * CHUNK;
  const chunk = { group, colliders: [], pickups: [], ponds: [], doors: [], npcs: [], cx, cz };
  const distTown = Math.hypot(ox, oz);
  const detail = Math.max(Math.abs(cx - playerChunk.x), Math.abs(cz - playerChunk.z)) <= 3;

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(CHUNK, CHUNK),
    new THREE.MeshStandardMaterial({ color: grassColors[Math.floor(rng() * grassColors.length)], roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(ox, 0, oz);
  ground.receiveShadow = true;
  ground.userData.own = true;
  group.add(ground);
  // Grass patches
  if (detail) for (let i = 0; i < 5; i++) {
    const patch = new THREE.Mesh(new THREE.CircleGeometry(rand(2.5, 5), 10),
      new THREE.MeshStandardMaterial({ color: grassColors[Math.floor(rng() * grassColors.length)], roughness: 1 }));
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(ox + rand(-26, 26), 0.015, oz + rand(-26, 26));
    patch.receiveShadow = true; patch.userData.own = true;
    group.add(patch);
  }
  // Road grid: west + south edge of every chunk
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x5a5f66, roughness: 0.95 });
  const roadV = new THREE.Mesh(new THREE.PlaneGeometry(6, CHUNK), roadMat);
  roadV.rotation.x = -Math.PI / 2; roadV.position.set(ox - CHUNK / 2 + 3, 0.03, oz);
  roadV.receiveShadow = true; roadV.userData.own = true; group.add(roadV);
  const roadH = new THREE.Mesh(new THREE.PlaneGeometry(CHUNK, 6), roadMat);
  roadH.rotation.x = -Math.PI / 2; roadH.position.set(ox, 0.03, oz + CHUNK / 2 - 3);
  roadH.receiveShadow = true; roadH.userData.own = true; group.add(roadH);
  if (detail) {
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xfff6cc });
    for (let i = 0; i < 6; i++) {
      const d1 = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 2.4), dashMat);
      d1.rotation.x = -Math.PI / 2; d1.position.set(ox - CHUNK / 2 + 3, 0.045, oz - 25 + i * 10);
      d1.userData.own = true; group.add(d1);
      const d2 = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.35), dashMat);
      d2.rotation.x = -Math.PI / 2; d2.position.set(ox - 25 + i * 10, 0.045, oz + CHUNK / 2 - 3);
      d2.userData.own = true; group.add(d2);
    }
  }
  const freePos = (margin = 8) => ({
    x: ox + (rng() * (CHUNK - margin * 2) - CHUNK / 2 + margin) + 4,
    z: oz + (rng() * (CHUNK - margin * 2 - 6) - CHUNK / 2 + margin),
  });
  // Houses (town-er kache na)
  if (distTown > 52) {
    const houseCount = detail ? (rng() < 0.55 ? 2 : 1) : 1;
    for (let i = 0; i < houseCount; i++) {
      const p = freePos(11);
      const house = cloneAsset('house');
      const rot = Math.floor(rng() * 4) * Math.PI / 2;
      house.position.set(p.x, 0, p.z); house.rotation.y = rot;
      const s = rand(0.92, 1.18); house.scale.setScalar(s);
      group.add(house);
      chunk.colliders.push({ x: p.x, z: p.z, r: 3.9 * s });
      const d = doorWorldPos(house, 3.8 * s);
      chunk.doors.push({
        x: d.x, z: d.z, kind: 'house', label: 'Ghor',
        enterable: rng() < 0.65, returnHeading: rot,
      });
      if (detail && rng() < 0.6) {
        const fence = cloneAsset('fence');
        const fp = doorWorldPos(house, 6.2 * s);
        fence.position.set(fp.x, 0, fp.z); fence.rotation.y = rot;
        group.add(fence);
      }
    }
  }
  // Pond
  if (distTown > 52 && rng() < 0.2) {
    const p = freePos(13);
    const r = rand(5, 8);
    const pond = makePond(p.x, p.z, r);
    group.add(pond.group);
    chunk.ponds.push({ x: p.x, z: p.z, r });
  }
  // Nature props
  const treeCount = detail ? 7 : 3;
  for (let i = 0; i < treeCount; i++) {
    const p = freePos(6);
    if (Math.hypot(p.x - ox + CHUNK / 2 - 3, 0) < 4) continue;
    const type = pick(['tree1', 'tree1', 'tree2', 'pine', 'pine']);
    const t = cloneAsset(type);
    t.position.set(p.x, 0, p.z); t.rotation.y = rng() * 6.28;
    t.scale.setScalar(rand(0.85, 1.35));
    group.add(t);
    chunk.colliders.push({ x: p.x, z: p.z, r: 0.55 });
  }
  if (detail) {
    const small = ['bush', 'flower', 'flower', 'rock', 'bush'];
    for (let i = 0; i < 9; i++) {
      const p = freePos(5);
      const type = small[Math.floor(rng() * small.length)];
      const o = cloneAsset(type);
      o.position.set(p.x, 0, p.z); o.rotation.y = rng() * 6.28;
      if (type === 'rock') { o.scale.setScalar(rand(0.7, 1.6)); chunk.colliders.push({ x: p.x, z: p.z, r: 0.8 }); }
      group.add(o);
    }
    // Lamp at road corner + bench
    if (rng() < 0.8) {
      const lamp = cloneAsset('lamp');
      lamp.position.set(ox - CHUNK / 2 + 7.2, 0, oz + CHUNK / 2 - 7.2);
      group.add(lamp);
      chunk.colliders.push({ x: lamp.position.x, z: lamp.position.z, r: 0.4 });
    }
    if (rng() < 0.4) {
      const bench = cloneAsset('bench');
      const p = freePos(8);
      bench.position.set(p.x, 0, p.z); bench.rotation.y = rng() * 6.28;
      group.add(bench);
      chunk.colliders.push({ x: p.x, z: p.z, r: 0.9 });
    }
    // Pickups
    if (rng() < 0.4) {
      const p = freePos(7);
      addPickup(chunk.pickups, 'star', p.x, p.z, `star-${cx},${cz}`, group);
    }
    for (let i = 0; i < 3; i++) {
      const p = freePos(6);
      addPickup(chunk.pickups, 'coin', p.x, p.z, `coin-${cx},${cz},${i}`, group);
    }
    // Wandering villager in some chunks — voice onujayi character asset
    if (distTown > 52 && rng() < 0.3) {
      const p = freePos(10);
      const villager = pick([
        ['npc1', 'Pathik', 'baker'],
        ['npc2', 'Gram-bashi', 'teacher'],
        ['npc4', 'Bondhu', 'sumi'],
        ['npc3', 'Chacha', 'mayor'],
        ['npc2', 'Apu', 'teacher'],
      ]);
      const npc = makeNPC(villager[0], villager[1], p.x, p.z, 11, [
          'Assalamu alaikum! Gram-ta kemon lagche?',
          'Samne aro ghor-bari ache, ghure dekho!',
          'Tara ⭐ dekhle collect kore nio!',
          'Pukure mach dhora jay, jano to?',
        ], { voice: villager[2] });
      group.add(npc.root);
      chunk.npcs.push(npc);
    }
  }
  worldGroup.add(group);
  chunks.set(cx + ',' + cz, chunk);
  return chunk;
}
function disposeChunk(key) {
  const chunk = chunks.get(key);
  if (!chunk) return;
  chunk.group.traverse((o) => {
    if (o.userData.own) { o.geometry.dispose(); if (o.material.dispose) o.material.dispose(); }
  });
  worldGroup.remove(chunk.group);
  chunks.delete(key);
}
let playerChunk = { x: 0, z: 0 };
function refreshChunks(force = false) {
  if (!hero || mode === 'interior') return;
  const pcx = Math.round(hero.position.x / CHUNK);
  const pcz = Math.round(hero.position.z / CHUNK);
  if (!force && pcx === playerChunk.x && pcz === playerChunk.z && chunks.size) return;
  playerChunk = { x: pcx, z: pcz };
  explored.add(pcx + ',' + pcz);
  const needed = new Set();
  for (let dx = -chunkRadius; dx <= chunkRadius; dx++)
    for (let dz = -chunkRadius; dz <= chunkRadius; dz++) {
      const key = (pcx + dx) + ',' + (pcz + dz);
      needed.add(key);
      if (!chunks.has(key)) buildChunk(pcx + dx, pcz + dz);
    }
  for (const key of [...chunks.keys()]) if (!needed.has(key)) disposeChunk(key);
}

// ---------------- NPCs ----------------
function makeNPC(asset, name, x, z, wanderR, lines, opts = {}) {
  const root = cloneAsset(asset);
  root.position.set(x, 0, z);
  if (opts.scale) root.scale.setScalar(opts.scale);
  root.add(nameSprite(name, opts.nameColor || '#ffffff'));
  return {
    root, p: parts(root), name, lines, lineIdx: 0,
    home: { x, z }, wanderR, target: null, wait: rand(0, 2),
    heading: rand(0, 6.28), phase: rand(0, 6.28), speed: opts.speed || 1.25,
    role: opts.role || null, stationary: !!opts.stationary,
    voice: opts.voice || null, voiceIdx: 0,
    autoVoice: createAutoVoiceState(),
  };
}
const TOWN_NPCS = [
  ['npc2', 'Sumi', -10, -8, 'shopkeeper', ['Dokan-e topi, balloon, snacks shob ache!', 'Coin lagle quest koro, tara collect koro!', 'Bakery-r cake khub moja, kheye dekho!'], 'sumi'],
  ['npc1', 'Mayor', 6, 12, 'quest', ['Amar ekta packet pouchate hobe, help korba?', 'Gram-e notun ghor hocche protidin!', 'Cycle chaliye ghure asho, moja paba!'], 'mayor'],
  ['npc3', 'Dadi', -6, 16, null, ['Ami chhoto belay ei pukure mach dhortam.', 'Raate lamp jole, dekhte khub sundor!', 'Brishti hole weather button chap dio.'], 'dadi'],
  ['npc4', 'Mina', 12, -6, 'quest', ['Tumi ki amar bondhu hoba?', 'Fountain-e coin felle naki iccha puron hoy!', 'School-e sir khub bhalo poran.'], 'sumi'],
  ['npc1', 'Baker Bhai', 20, 14, null, ['Khet-e foshol lagao, coin paba!', 'Gari chalano shikhte chaile F chap dao.', 'Block diye bari banano jay, B chap dao!'], 'baker'],
  ['npc2', 'Tania', -20, 2, null, ['Gulabi gach-ta amar priyo!', 'Balloon-e chore akash theke gram dekho!', 'Photo tulte P chap dao.'], 'teacher'],
  ['npc2', 'Teacher Apu', 14, -10, null, ['Porashona khub joruri, bujhla?', 'School ghure esho, bhitore class ache.', 'Map dekhte M chap dao.'], 'teacher'],
  ['npc4', 'Chhoto Rafi', 4, -12, 'seek', ['Lukochuri khelba? Amar 3 bondhu lukiye ache!', 'Ami dour-e khub fast!', 'Kukur-ta tomar? Khub cute!'], 'hero'],
];
function buildNPCs() {
  npcs = TOWN_NPCS.map(([asset, name, x, z, role, lines, voice]) =>
    makeNPC(asset, name, x, z, 13, lines, { role, voice }));
  for (const n of npcs) npcGroup.add(n.root);
  // Lukochuri kids (quest shuru hole dekha jay)
  seekKids = [
    makeNPC('npc1', 'Pintu', 3.4, -3.4, 0, ['Peye gela! 😆'], { scale: 0.72, stationary: true }),
    makeNPC('npc2', 'Mitu', 21.5, -12.5, 0, ['Dhore fella! 🙈'], { scale: 0.72, stationary: true }),
    makeNPC('npc4', 'Riya', 12.5, 18.5, 0, ['Ami ekhane chilam! 🌾'], { scale: 0.72, stationary: true }),
  ];
  for (const k of seekKids) { k.root.visible = false; k.found = false; npcGroup.add(k.root); }
}
let seekKids = [];

function animateLimbs(p, phase, amount, emote = null, t = 0) {
  if (!p.armL) return;
  const s = Math.sin(phase) * amount;
  p.armL.rotation.x = s; p.armR.rotation.x = -s;
  p.legL.rotation.x = -s; p.legR.rotation.x = s;
  p.armL.rotation.z = 0.08; p.armR.rotation.z = -0.08;
  if (p.head) p.head.rotation.set(0, 0, 0);
  if (emote === 'dance') {
    p.armL.rotation.z = 2.6 + Math.sin(t * 9) * 0.5;
    p.armR.rotation.z = -2.6 + Math.cos(t * 9) * 0.5;
    p.armL.rotation.x = Math.sin(t * 9) * 0.6;
    p.armR.rotation.x = Math.cos(t * 9) * 0.6;
    p.legL.rotation.x = Math.sin(t * 9) * 0.45;
    p.legR.rotation.x = -Math.sin(t * 9) * 0.45;
    if (p.head) p.head.rotation.z = Math.sin(t * 9) * 0.18;
  } else if (emote === 'wave') {
    p.armR.rotation.z = -2.85;
    p.armR.rotation.x = Math.sin(t * 11) * 0.45;
    p.armL.rotation.x = 0;
  } else if (emote === 'laugh') {
    p.armL.rotation.x = -0.9; p.armR.rotation.x = -0.9;
    if (p.head) p.head.rotation.x = -0.28 + Math.sin(t * 14) * 0.09;
    if (p.torso) p.torso.rotation.x = Math.sin(t * 14) * 0.06;
  } else if (emote === 'sit') {
    p.legL.rotation.x = -1.5; p.legR.rotation.x = -1.5;
    p.armL.rotation.x = -0.35; p.armR.rotation.x = -0.35;
  } else if (p.torso) p.torso.rotation.x = 0;
}
function updateNPC(n, dt, t) {
  if (n.stationary) {
    animateLimbs(n.p, 0, 0, n.found ? 'dance' : null, t);
    return;
  }
  n.wait -= dt;
  if (!n.target && n.wait <= 0) {
    const a = rand(0, Math.PI * 2), r = rand(2, n.wanderR);
    n.target = { x: n.home.x + Math.cos(a) * r, z: n.home.z + Math.sin(a) * r };
  }
  let moving = 0;
  if (n.target) {
    const dx = n.target.x - n.root.position.x, dz = n.target.z - n.root.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.4) { n.target = null; n.wait = rand(1.5, 4.5); }
    else {
      const want = Math.atan2(dx, dz);
      n.heading = angleLerp(n.heading, want, dt * 5);
      n.root.position.x += Math.sin(n.heading) * n.speed * dt;
      n.root.position.z += Math.cos(n.heading) * n.speed * dt;
      moving = 1;
    }
  }
  n.root.rotation.y = n.heading;
  n.phase += dt * (moving ? 8.5 : 0);
  animateLimbs(n.p, n.phase, moving ? 0.55 : 0.03, null, t);
  n.root.position.y = moving ? Math.abs(Math.sin(n.phase)) * 0.05 : 0;
}

// ---------------- Hero, dog, vehicles ----------------
const SHIRT_COLORS = [0xe03131, 0x2b7fb8, 0x2ecc71, 0xf1c40f, 0x9b59b6, 0xff7b3d, 0x222222, 0xffffff];
const SHIRT_NAMES = ['Lal', 'Neel', 'Shobuj', 'Holud', 'Beguni', 'Komla', 'Kalo', 'Shada'];
let hatMesh = null, heldBalloon = null;
function applyShirt() {
  const color = SHIRT_COLORS[save.shirt] || SHIRT_COLORS[0];
  // GLB torso/arm-e ekadhik material (shirt + skin + stripe) thakay GLTFLoader
  // part-ke Group banay, part.material thake na. Tai traverse kore shudhu
  // shirt-ronger mesh (material 'm_e63946') gulo recolor kori.
  for (const part of [heroParts.torso, heroParts.armL, heroParts.armR]) {
    if (!part) continue;
    part.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      if (!o.userData.shirtMat && o.material.name !== 'm_e63946') return;
      if (!o.userData.ownMat) { o.material = o.material.clone(); o.userData.ownMat = true; o.userData.shirtMat = true; }
      o.material.color.setHex(color);
    });
  }
}
function buildHeroAndFriends() {
  hero = cloneAsset('hero');
  const start = save.pos || [0, 10];
  hero.position.set(start[0], 0, start[1]);
  hero.rotation.y = Math.PI;
  scene.add(hero);
  heroParts = parts(hero);
  applyShirt();
  if (save.inventory.hat && save.inventory.hatEquipped) equipHat(true);
  if (save.inventory.balloon && save.inventory.balloonEquipped) equipBalloon(true);

  dog = cloneAsset('dog');
  dog.position.set(hero.position.x + 2, 0, hero.position.z + 2);
  dog.add(nameSprite('🐶 Boltu', '#ffe9b0'));
  scene.add(dog);
  dogTail = findPart(dog, 'tail');

  bicycle = cloneAsset('bicycle');
  bicycle.position.set(-7, 0, 7); bicycle.rotation.y = 0.8;
  scene.add(bicycle);
  car = cloneAsset('car');
  car.position.set(9, 0, -9); car.rotation.y = -0.5;
  scene.add(car);
  const headlightBeam = new THREE.SpotLight(0xfff0b0, 0, 34, 0.5, 0.5);
  headlightBeam.position.set(0, 0.8, 2.1);
  headlightBeam.target.position.set(0, 0, 18);
  car.add(headlightBeam); car.add(headlightBeam.target);
  car.userData.beam = headlightBeam;

  // Hot air balloon
  balloonRide = new THREE.Group();
  const env = cloneAsset('balloon');
  env.scale.setScalar(3.1);
  env.position.y = 2.6;
  balloonRide.add(env);
  basket = new THREE.Group();
  const basketBox = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.05, 1.5),
    new THREE.MeshStandardMaterial({ color: 0xa9743f, roughness: 0.9 }));
  basketBox.position.y = 0.55; basketBox.castShadow = true;
  basket.add(basketBox);
  for (const [x, z] of [[-0.65, -0.65], [0.65, -0.65], [-0.65, 0.65], [0.65, 0.65]]) {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.4, 5),
      new THREE.MeshStandardMaterial({ color: 0x666666 }));
    rope.position.set(x * 0.8, 2.1, z * 0.8);
    rope.rotation.z = x * 0.22; rope.rotation.x = -z * 0.22;
    basket.add(rope);
  }
  balloonRide.add(basket);
  balloonRide.position.set(12, 0, 6);
  scene.add(balloonRide);

  // Fetch ball
  fetchBall = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xe03131, roughness: 0.5 }));
  fetchBall.castShadow = true; fetchBall.visible = false;
  scene.add(fetchBall);
}
let fetchBall = null;
function equipHat(on) {
  if (on && !hatMesh && heroParts.head) {
    hatMesh = new THREE.Group();
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.07, 16),
      new THREE.MeshStandardMaterial({ color: 0xf1c40f, flatShading: true }));
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.5, 14),
      new THREE.MeshStandardMaterial({ color: 0xe67e22, flatShading: true }));
    top.position.y = 0.27; brim.castShadow = top.castShadow = true;
    hatMesh.add(brim, top);
    hatMesh.position.y = 0.52;
    heroParts.head.add(hatMesh);
  }
  if (hatMesh) hatMesh.visible = on;
  save.inventory.hatEquipped = on;
}
function equipBalloon(on) {
  if (on && !heldBalloon) {
    heldBalloon = cloneAsset('balloon');
    heldBalloon.scale.setScalar(0.5);
    scene.add(heldBalloon);
  }
  if (heldBalloon) heldBalloon.visible = on;
  save.inventory.balloonEquipped = on;
}

// ---------------- Interiors ----------------
const interiorCache = {};
let interiorNPC = null;
function buildInterior(kind) {
  if (interiorCache[kind]) return interiorCache[kind];
  const g = new THREE.Group();
  const base = cloneAsset(kind === 'shop' || kind === 'bakery' ? 'interior_shop' : 'interior_house');
  g.add(base);
  const info = { group: g, kind, w: kind === 'shop' || kind === 'bakery' ? 13 : 12, d: 10, counter: null, npc: null };
  if (kind === 'school') {
    const board = new THREE.Mesh(new THREE.BoxGeometry(6, 2.1, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x1e5c3a, roughness: 0.9 }));
    board.position.set(0, 2.1, -4.65); g.add(board);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
      const bench = cloneAsset('bench');
      bench.position.set(-3.4 + c * 3.4, 0, -0.6 + r * 2.4);
      bench.rotation.y = Math.PI;
      g.add(bench);
    }
    info.npc = makeNPC('npc2', 'Teacher Apu', 0, -3.4, 0,
      ['Class-e shagotom! Mon diye poro.', 'Bangladesh-er rajdhani Dhaka.', '2 + 2 = 4, mone rekho!'], { stationary: true, voice: 'teacher' });
  } else if (kind === 'bakery') {
    for (let i = 0; i < 9; i++) {
      const bread = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8),
        new THREE.MeshStandardMaterial({ color: pick([0xe8a860, 0xd94f6a, 0xf7e3c3]), flatShading: true }));
      bread.scale.y = 0.65;
      bread.position.set(-3.6 + (i % 5) * 1.7, 1.42, -2.6 + Math.floor(i / 5) * 0.5);
      bread.castShadow = true; g.add(bread);
    }
    info.counter = { x: 0, z: -1.4 };
    info.npc = makeNPC('npc1', 'Baker Bhai', 0, -3.9, 0,
      ['Taja cake, taja ruti!', 'Snacks kinte counter-e E chap dao.', 'Mishti kheye hashi mukhe jao!'], { stationary: true, voice: 'baker' });
  } else if (kind === 'shop') {
    info.counter = { x: 0, z: -1.4 };
    info.npc = makeNPC('npc2', 'Sumi', 0, -3.9, 0,
      ['Dokan-e shagotom!', 'Counter-e E chap dile jinish dekhte paba.', 'Topi porle tomake hero lagbe!'], { stationary: true, voice: 'sumi' });
  } else {
    info.npc = makeNPC('npc3', 'Dadi', 2.4, -2.2, 0,
      ['Amar ghore eshecho, bosho!', 'Cha khaba? Ektu bosho.', 'Gram-ta sundor, tai na?'], { stationary: true, voice: 'dadi' });
  }
  if (info.npc) { info.npc.root.rotation.y = 0; g.add(info.npc.root); }
  // Warm interior light
  const light = new THREE.PointLight(0xffe2b0, 26, 26, 1.6);
  light.position.set(0, 3.1, 0); g.add(light);
  g.visible = false;
  interiorRoot.add(g);
  interiorCache[kind] = info;
  return info;
}
function enterInterior(door) {
  const info = buildInterior(door.kind);
  returnSpot = { x: door.x, z: door.z, heading: door.returnHeading };
  mode = 'interior'; interiorKind = door.kind; interiorGroup = info;
  interiorNPC = info.npc;
  worldGroup.visible = townGroup.visible = npcGroup.visible = false;
  dog.visible = bicycle.visible = car.visible = balloonRide.visible = false;
  hillsGroup.visible = cloudsGroup.visible = skyStars.visible = false;
  if (heldBalloon) heldBalloon.visible = false;
  info.group.visible = true;
  hero.position.set(600, 0, 600 + info.d / 2 - 1.6);
  hero.rotation.y = Math.PI;
  camYaw = 0; camPitch = 0.42;
  sfx.door();
  unlock('house');
  toast(door.kind === 'shop' ? '🛒 Dokan-e dhukla! Counter-e giye E chap dao'
    : door.kind === 'school' ? '🏫 School-e dhukla!'
    : door.kind === 'bakery' ? '🥐 Bakery-te dhukla! Counter-e E chap dao'
    : '🏠 Ghore dhukla! Ber hote dorjay E chap dao');
}
function exitInterior() {
  if (interiorGroup) interiorGroup.group.visible = false;
  mode = 'outdoor'; interiorKind = null; interiorGroup = null; interiorNPC = null;
  worldGroup.visible = townGroup.visible = npcGroup.visible = true;
  dog.visible = bicycle.visible = car.visible = balloonRide.visible = true;
  hillsGroup.visible = cloudsGroup.visible = skyStars.visible = true;
  if (heldBalloon && save.inventory.balloonEquipped) heldBalloon.visible = true;
  if (returnSpot) {
    hero.position.set(returnSpot.x, 0, returnSpot.z);
    hero.rotation.y = returnSpot.heading;
    camYaw = returnSpot.heading + Math.PI;
  }
  sfx.door();
  refreshChunks(true);
}

// ---------------- Quests ----------------
let quest = null;
const questMarker = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.7, 16, 10, 1, true),
  new THREE.MeshBasicMaterial({ color: 0x2ecc71, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
questMarker.visible = false;
scene.add(questMarker);
function setQuestTracker() {
  const el = $('quest-tracker');
  if (!quest) { el.classList.add('hidden'); questMarker.visible = false; return; }
  el.classList.remove('hidden');
  if (quest.type === 'delivery') el.textContent = `📦 Quest: Packet-ta ${quest.to.name}-ke pouchiye dao (+${quest.reward} 🪙)`;
  else if (quest.type === 'seek') el.textContent = `🙈 Lukochuri: ${quest.found}/3 bondhu ke khuje ber koro!`;
}
function talkTo(npc) {
  // Auto (kache gele) ba manual E — dutotei cooldown reset, spam hobe na.
  markNpcTalked(npc, performance.now());
  // Face hero
  npc.heading = Math.atan2(hero.position.x - npc.root.position.x, hero.position.z - npc.root.position.z);
  npc.root.rotation.y = npc.heading;

  // Quest event age hisab kori, kintu voiced NPC-r dialogue voice text-i thakbe;
  // quest-er khobor toast + tracker-e jabe, jate shona kotha ar lekha mile.
  let questToast = null;
  if (quest && quest.type === 'delivery' && quest.to === npc) {
    const reward = quest.reward;
    quest = null; setQuestTracker();
    questToast = `📦 Dhonnobad! Packet pouchano shesh — ${reward} coin pela! 🪙`;
    addCoins(reward, 'Quest shesh!');
    burst(hero.position.clone().add(new THREE.Vector3(0, 2, 0)), 0xffd34d, 40, 3, 5);
    sfx.quest(); unlock('quest');
    if (!npc.voice) {
      stopVoice();
      showDialogue(npc.name, `Dhonnobad! Packet-ta peye gelam! Ei nao ${reward} coin 🪙`, 6500, npc);
      return;
    }
  } else if (!quest && npc.role === 'quest' && npcs.includes(npc)) {
    const others = npcs.filter((n) => n !== npc);
    const to = pick(others);
    quest = { type: 'delivery', from: npc, to, reward: 25 };
    setQuestTracker();
    questToast = `📦 Quest: Packet-ta ${to.name}-ke pouchiye dao — shobuj alo jekhane, shekhane jao. ${quest.reward} coin paba!`;
    sfx.quest();
    if (!npc.voice) {
      stopVoice();
      showDialogue(npc.name, `Ekta packet ${to.name}-ke pouchiye diba? Shobuj alo jekhane, shekhane jao. ${quest.reward} coin paba! 📦`, 6500, npc);
      return;
    }
  } else if (!quest && npc.role === 'seek') {
    quest = { type: 'seek', found: 0 };
    for (const k of seekKids) { k.root.visible = true; k.found = false; }
    setQuestTracker();
    questToast = '🙈 Lukochuri shuru! 3 bondhu town-e lukiye ache — khuje ber koro!';
    sfx.quest();
    if (!npc.voice) {
      stopVoice();
      showDialogue(npc.name, 'Lukochuri shuru! Amar 3 bondhu town-e lukiye ache — khuje ber koro! 🙈', 6500, npc);
      return;
    }
  }

  if (npc.voice) {
    const voiceLine = playNextNpcVoice(npc);
    if (voiceLine) {
      showDialogue(npc.name, voiceLine.text, voiceLine.duration ? voiceLine.duration * 1000 + 1000 : 7000, npc);
      if (questToast) setTimeout(() => toast(questToast, 5200), 900);
      return;
    }
  }
  const line = npc.lines[npc.lineIdx % npc.lines.length];
  npc.lineIdx++;
  stopVoice();
  showDialogue(npc.name, line, 6500, npc);
  sfx.pop();
  if (questToast) setTimeout(() => toast(questToast, 5200), 900);
}
let dialogueTimer = null;
let dialogueNpc = null;
function showDialogue(name, text, duration = 6500, npc = null) {
  $('dialogue-name').textContent = '💬 ' + name;
  $('dialogue-text').textContent = text;
  $('dialogue').classList.remove('hidden');
  dialogueNpc = npc;
  clearTimeout(dialogueTimer);
  dialogueTimer = setTimeout(hideDialogue, duration);
}
function hideDialogue() {
  $('dialogue').classList.add('hidden');
  dialogueNpc = null;
  clearTimeout(dialogueTimer);
}
function speakHero(index) {
  const voiceLine = playVoiceLine('hero', index);
  if (voiceLine) showDialogue('Hero', voiceLine.text, voiceLine.duration ? voiceLine.duration * 1000 + 1000 : 7000);
}

// NPC-r world position (interior NPC local coords-e thake, +600 offset).
function npcWorldPos(npc) {
  if (mode === 'interior' && npc === interiorNPC) {
    return { x: npc.root.position.x + 600, z: npc.root.position.z + 600 };
  }
  return { x: npc.root.position.x, z: npc.root.position.z };
}

// E na chapleo NPC-r kache gelei voice dialogue auto bajbe.
// Nearest NPC-i bolbe; voice bajle opekkha; cooldown-e spam hobe na.
let proximityTimer = 0;
function updateProximityVoice(dt) {
  proximityTimer -= dt;
  if (proximityTimer > 0) return;
  proximityTimer = 0.15;
  // Dialogue dekhano NPC theke dure gele bubble bondho.
  if (dialogueNpc) {
    const dp = npcWorldPos(dialogueNpc);
    if (Math.hypot(hero.position.x - dp.x, hero.position.z - dp.z) > PROX_RESET_RADIUS) hideDialogue();
  }
  if (!started || anyPanelOpen() || fishing || rideMode || isMuted()) return;
  const candidates = [];
  const add = (npc) => {
    if (!npc || !npc.voice) return;
    const pos = npcWorldPos(npc);
    candidates.push({ npc, dist: Math.hypot(hero.position.x - pos.x, hero.position.z - pos.z) });
  };
  if (mode === 'interior') {
    add(interiorNPC);
  } else {
    for (const n of npcs) add(n);
    for (const chunk of chunks.values()) for (const n of chunk.npcs) add(n);
  }
  const npc = evaluateProximity(candidates, performance.now(), isVoicePlaying());
  if (npc) talkTo(npc);
}
// ---------------- Shop & bag ----------------
const SHOP_ITEMS = [
  { id: 'hat', emoji: '🎩', name: 'Hero Topi', desc: 'Porle hero-hero lagbe!', price: 30 },
  { id: 'balloon', emoji: '🎈', name: 'Balloon', desc: 'Haate dhore ghuro!', price: 20 },
  { id: 'snack', emoji: '🍪', name: 'Snacks', desc: 'Khele kichukkhon super fast douraba!', price: 10 },
  { id: 'shirt', emoji: '👕', name: 'Notun Shirt Rong', desc: 'T chap diye rong bodlao!', price: 15 },
];
function owned(item) {
  if (item.id === 'snack') return false;
  if (item.id === 'shirt') return save.unlockedShirts.length >= SHIRT_COLORS.length;
  return !!save.inventory[item.id];
}
function renderShop() {
  $('shop-coins').textContent = save.coins;
  const wrap = $('shop-items'); wrap.innerHTML = '';
  for (const item of SHOP_ITEMS) {
    const row = document.createElement('div'); row.className = 'shop-item';
    const isOwned = owned(item);
    row.innerHTML = `<div class="emoji">${item.emoji}</div>
      <div class="info"><b>${item.name}</b><small>${item.desc}${item.id === 'snack' && save.inventory.snack ? ' (bag-e ' + save.inventory.snack + 'ta ache)' : ''}</small></div>`;
    const btn = document.createElement('button'); btn.className = 'buy-btn';
    btn.textContent = isOwned ? '✅ Kena ache' : `🪙 ${item.price} Keno`;
    btn.disabled = isOwned || save.coins < item.price;
    btn.onclick = () => buyItem(item);
    row.appendChild(btn);
    wrap.appendChild(row);
  }
}
function buyItem(item) {
  if (save.coins < item.price || owned(item)) return;
  save.coins -= item.price;
  if (item.id === 'snack') save.inventory.snack = (save.inventory.snack || 0) + 1;
  else if (item.id === 'shirt') {
    const next = SHIRT_COLORS.findIndex((_, i) => !save.unlockedShirts.includes(i));
    if (next >= 0) { save.unlockedShirts.push(next); save.shirt = next; applyShirt(); }
  } else save.inventory[item.id] = true;
  sfx.buy(); updateHUD(); renderShop(); persist();
  toast(`🎉 ${item.name} kinla! Bag (I) theke use koro`);
}
let snackBoostUntil = 0;
function renderBag() {
  $('bag-coins').textContent = save.coins;
  $('bag-stars').textContent = save.stars;
  const wrap = $('bag-items'); wrap.innerHTML = '';
  const rows = [];
  if (save.inventory.hat) rows.push({ emoji: '🎩', name: 'Hero Topi', btn: save.inventory.hatEquipped ? 'Khule rakho' : 'Poro', fn: () => { equipHat(!save.inventory.hatEquipped); renderBag(); persist(); } });
  if (save.inventory.balloon) rows.push({ emoji: '🎈', name: 'Balloon', btn: save.inventory.balloonEquipped ? 'Bag-e rakho' : 'Haate nao', fn: () => { equipBalloon(!save.inventory.balloonEquipped); renderBag(); persist(); } });
  if (save.inventory.snack) rows.push({ emoji: '🍪', name: `Snacks (${save.inventory.snack}ta)`, btn: 'Khao! ⚡', fn: () => {
    save.inventory.snack--; snackBoostUntil = performance.now() + 25000;
    sfx.pop(); toast('🍪 Yummy! 25 second super fast! ⚡'); renderBag(); persist();
  } });
  rows.push({ emoji: '👕', name: `Shirt: ${SHIRT_NAMES[save.shirt]} (khula rong: ${save.unlockedShirts.length}/${SHIRT_COLORS.length})`, btn: 'Rong bodlao (T)', fn: () => { cycleShirt(); renderBag(); } });
  if (!rows.length) wrap.innerHTML = '<p>Bag khali! Dokan theke kichu keno 🛒</p>';
  for (const r of rows) {
    const row = document.createElement('div'); row.className = 'shop-item';
    row.innerHTML = `<div class="emoji">${r.emoji}</div><div class="info"><b>${r.name}</b></div>`;
    const btn = document.createElement('button'); btn.className = 'buy-btn'; btn.textContent = r.btn;
    btn.onclick = r.fn; row.appendChild(btn); wrap.appendChild(row);
  }
  const ach = save.achievements.map((id) => ACHIEVEMENTS[id] || id);
  $('bag-achievements').innerHTML = '<b>🏆 Achievement:</b> ' + (ach.length ? ach.join(' • ') : 'ekhono nai — khela shuru koro!');
}
function cycleShirt() {
  const unlocked = [...save.unlockedShirts].sort((a, b) => a - b);
  const idx = unlocked.indexOf(save.shirt);
  save.shirt = unlocked[(idx + 1) % unlocked.length];
  applyShirt(); sfx.pop();
  toast(`👕 Shirt rong: ${SHIRT_NAMES[save.shirt]}`);
  persist();
}

// ---------------- Fishing ----------------
let fishing = null;
function startFishing() {
  fishing = { t: 0, pos: 0 };
  $('fishing-ui').classList.remove('hidden');
  sfx.splash();
}
function catchFish() {
  if (!fishing) return;
  const d = Math.abs(fishing.pos - 0.5);
  $('fishing-ui').classList.add('hidden');
  const spot = hero.position.clone(); spot.y = 1;
  if (d < 0.07) {
    const reward = Math.floor(rand(18, 31));
    burst(spot, 0x4aa8e8, 36, 3, 6); sfx.fish();
    addCoins(reward, 'Boro mach dhorla! 🐟'); unlock('fish');
  } else if (d < 0.18) {
    const reward = Math.floor(rand(7, 14));
    burst(spot, 0x4aa8e8, 22, 2.5, 5); sfx.fish();
    addCoins(reward, 'Mach dhorla! 🐠'); unlock('fish');
  } else {
    burst(spot, 0x9fd8f7, 14, 2, 3); sfx.splash();
    toast('🐟 Mach-ta paliye gelo! Abar try koro');
  }
  fishing = null;
}

// ---------------- Weather ----------------
const WEATHERS = [
  { id: 'clear', label: '☀️', name: 'Rod' },
  { id: 'rain', label: '🌧️', name: 'Brishti' },
  { id: 'snow', label: '❄️', name: 'Borof' },
  { id: 'fog', label: '🌫️', name: 'Kuasha' },
];
let weatherIdx = 0;
const WMAX = 900;
const wGeo = new THREE.BufferGeometry();
const wPos = new Float32Array(WMAX * 3);
for (let i = 0; i < WMAX; i++) wPos.set([rand(-45, 45), rand(0, 40), rand(-45, 45)], i * 3);
wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
const weatherPoints = new THREE.Points(wGeo, new THREE.PointsMaterial({
  color: 0x9fd8f7, size: 0.32, transparent: true, opacity: 0.85,
}));
weatherPoints.frustumCulled = false; weatherPoints.visible = false;
scene.add(weatherPoints);
function setWeather(idx) {
  weatherIdx = idx % WEATHERS.length;
  const w = WEATHERS[weatherIdx];
  $('weather-btn').textContent = w.label;
  weatherPoints.visible = w.id === 'rain' || w.id === 'snow';
  weatherPoints.material.color.setHex(w.id === 'snow' ? 0xffffff : 0x9fd8f7);
  weatherPoints.material.size = w.id === 'snow' ? 0.42 : 0.26;
  toast(`Weather: ${w.label} ${w.name}`);
}
function updateWeather(dt, t) {
  const w = WEATHERS[weatherIdx].id;
  if (weatherPoints.visible && hero) {
    const fall = w === 'snow' ? 3.2 : 26;
    for (let i = 0; i < WMAX; i++) {
      let y = wPos[i * 3 + 1] - fall * dt;
      let x = wPos[i * 3] + (w === 'snow' ? Math.sin(t * 2 + i) * dt * 1.6 : dt * 3);
      if (y < 0) y = 40;
      if (x > 45) x = -45;
      wPos[i * 3] = x; wPos[i * 3 + 1] = y;
    }
    wGeo.attributes.position.needsUpdate = true;
    weatherPoints.position.set(hero.position.x, 0, hero.position.z);
  }
}

// ---------------- Day / night ----------------
const DAY_LENGTH = 240; // 4 minute-e ek din
let dayT = 42;          // shokal theke shuru
let nightFactor = 0;
const skyDay = new THREE.Color(0x87ceeb), skyNight = new THREE.Color(0x0d1b3e),
  skySunset = new THREE.Color(0xff9e5e), tmpColor = new THREE.Color();
function updateDayNight(dt) {
  dayT = (dayT + dt) % DAY_LENGTH;
  const angle = (dayT / DAY_LENGTH) * Math.PI * 2; // 0 = bhor, PI = moddho raat
  const sunH = Math.sin(angle);                    // -1..1
  nightFactor = clamp((-sunH + 0.12) / 0.45, 0, 1);
  const sunsetFactor = clamp(1 - Math.abs(sunH) / 0.35, 0, 1) * (1 - nightFactor);
  tmpColor.copy(skyDay).lerp(skyNight, nightFactor).lerp(skySunset, sunsetFactor * 0.55);
  if (mode === 'interior') tmpColor.setHex(0x2a2118);
  scene.background.copy(tmpColor);
  const foggy = WEATHERS[weatherIdx].id === 'fog';
  scene.fog.color.copy(tmpColor);
  scene.fog.near = foggy ? 8 : 90;
  scene.fog.far = foggy ? 70 : 320;
  hemi.intensity = lerp(0.95, 0.32, nightFactor);
  sun.intensity = clamp(sunH, 0, 1) * 1.9;
  moonLight.intensity = nightFactor * 0.55;
  if (hero) {
    const cx = hero.position.x, cz = hero.position.z;
    sun.position.set(cx + Math.cos(angle) * 120, Math.max(sunH, -0.2) * 130 + 18, cz + 55);
    sun.target.position.set(cx, 0, cz);
    moonLight.position.set(cx - Math.cos(angle) * 100, 90, cz - 40);
    moonLight.target.position.set(cx, 0, cz);
    sunMesh.position.set(cx + Math.cos(angle) * 380, sunH * 330, cz - 160);
    moonMesh.position.set(cx - Math.cos(angle) * 380, -sunH * 300 + 40, cz - 160);
    skyStars.position.set(cx, 0, cz);
    hillsGroup.position.set(Math.round(cx / CHUNK) * CHUNK, 0, Math.round(cz / CHUNK) * CHUNK);
  }
  skyStars.material.opacity = nightFactor * 0.95;
  sunMesh.visible = sunH > -0.15;
  moonMesh.visible = nightFactor > 0.25;
  // Lamp / janala / headlight raate jole
  for (const m of glowRegistry.lamp_glow) m.emissiveIntensity = nightFactor * 2.4;
  for (const m of glowRegistry.window_glow) m.emissiveIntensity = nightFactor * 1.7;
  for (const m of glowRegistry.headlight) m.emissiveIntensity = nightFactor * 3.2;
  if (car && car.userData.beam) car.userData.beam.intensity = nightFactor * 260;
  if (nightFactor > 0.85 && started) unlock('night');
}
function fireworks() {
  if (nightFactor < 0.45) { toast('🎆 Fireworks shudhu raate dekha jay! Ektu opekkha koro 🌙'); return; }
  const colors = [0xff5a8a, 0xffd34d, 0x4aa8e8, 0x2ecc71, 0xb983ff, 0xff7b3d];
  for (let i = 0; i < 5; i++) {
    setTimeout(() => {
      const pos = hero.position.clone().add(new THREE.Vector3(rand(-26, 26), rand(24, 38), rand(-26, 26)));
      burst(pos, pick(colors), 90, 9, 3, 1.7, -4.5);
      sfx.firework();
    }, i * 420);
  }
  toast('🎆 Fireworks! Ki sundor!');
}

// ---------------- Input & camera ----------------
const keys = new Set();
let camYaw = 0, camPitch = 0.38, camDist = 10;
let joyVec = { x: 0, y: 0 };
let vy = 0, grounded = true, walkPhase = 0, heroHeading = Math.PI;
let emote = null, emoteUntil = 0;
let currentInteract = null;
let buildMode = false;
const BLOCK_COLORS = [0xe74c3c, 0xf39c12, 0xf1c40f, 0x2ecc71, 0x3498db, 0x9b59b6, 0xff8fab, 0xffffff];
let blockColorIdx = 0;
const ghost = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.02, 1.02),
  new THREE.MeshBasicMaterial({ color: 0xe74c3c, transparent: true, opacity: 0.45, depthWrite: false }));
ghost.visible = false;
scene.add(ghost);

function anyPanelOpen() {
  return ['shop-panel', 'bag-panel', 'map-panel', 'help-panel'].some((id) => !$(id).classList.contains('hidden'));
}
function inputVector() {
  let x = 0, y = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) y += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) y -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  x += joyVec.x; y -= joyVec.y;
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  return { x, y };
}
function doJump() {
  if (!started || anyPanelOpen() || rideMode) return;
  if (grounded || swimming) {
    vy = swimming ? 4.5 : 8.6;
    grounded = false;
    sfx.jump();
    if (swimming) burst(hero.position.clone(), 0x9fd8f7, 18, 2, 4);
  }
}
let swimming = false;
function doInteract() {
  if (!started || anyPanelOpen()) return;
  if (fishing) { catchFish(); return; }
  if (buildMode) { placeBlock(); return; }
  if (currentInteract) currentInteract.action();
}
function doVehicleKey() {
  if (!started || anyPanelOpen() || mode === 'interior') return;
  if (rideMode === 'balloon') { balloonState = 'descending'; toast('🎈 Balloon namche…'); return; }
  if (rideMode) { exitVehicle(); return; }
  const p = hero.position;
  const opts = [
    { mode: 'bicycle', obj: bicycle, label: '🚲 Cycle-e uthla! WASD diye chalao, F = namo' },
    { mode: 'car', obj: car, label: '🚗 Gari-te uthla! W = accelerator, A/D = steering, F = namo' },
    { mode: 'balloon', obj: balloonRide, label: '🎈 Balloon urche! F chaple neme ashba' },
  ];
  for (const o of opts) {
    if (Math.hypot(p.x - o.obj.position.x, p.z - o.obj.position.z) < 3.4 && Math.abs(o.obj.position.y) < 1) {
      rideMode = o.mode;
      emote = null;
      toast(o.label);
      sfx.pop();
      if (o.mode === 'car') unlock('car');
      if (o.mode === 'balloon') { balloonState = 'rising'; balloonCenter = { x: balloonRide.position.x, z: balloonRide.position.z }; unlock('balloon'); }
      return;
    }
  }
}
function exitVehicle() {
  const obj = rideMode === 'bicycle' ? bicycle : car;
  hero.position.set(obj.position.x + Math.cos(obj.rotation.y) * 1.8, 0, obj.position.z - Math.sin(obj.rotation.y) * 1.8);
  rideMode = null; carSpeed = 0; bikeSpeed = 0; vy = 0;
  toast('Neme gela 👍');
  sfx.pop();
}
let carSpeed = 0, bikeSpeed = 0;
let balloonState = 'parked', balloonCenter = { x: 12, z: 6 }, balloonAngle = 0;
let bikeWheels = [], carWheels = [], carFrontWheels = [];

// Dog
let dogState = 'follow', fetchPhase = null, fetchT = 0;
const fetchFrom = new THREE.Vector3(), fetchTo = new THREE.Vector3();
function doDogKey() {
  if (!started || mode === 'interior') return;
  if (dogState === 'follow') {
    dogState = 'sit'; sfx.bark(); toast('🐶 Boltu boshe porlo. Abar G chaple ball anbe!');
  } else if (dogState === 'sit') {
    dogState = 'fetch'; fetchPhase = 'throw'; fetchT = 0;
    fetchFrom.copy(hero.position).add(new THREE.Vector3(0, 1.6, 0));
    fetchTo.set(hero.position.x + Math.sin(heroHeading) * 13, 0.22, hero.position.z + Math.cos(heroHeading) * 13);
    fetchBall.visible = true;
    sfx.bark(); toast('🎾 Ball chhurla! Boltu an-te gelo!');
  } else {
    dogState = 'follow'; fetchPhase = null; fetchBall.visible = false;
    toast('🐶 Boltu tomar pichone ashche');
  }
}

// Blocks
function blockKey(x, y, z) { return x + ',' + y + ',' + z; }
const blockMap = new Map();
function addBlock(x, y, z, color, silent = false) {
  const key = blockKey(x, y, z);
  if (blockMap.has(key)) return false;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color, roughness: 0.7, flatShading: true }));
  mesh.position.set(x, y + 0.5, z);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  const b = { x, y, z, color, mesh };
  blocks.push(b); blockMap.set(key, b);
  if (!silent) { sfx.place(); if (blocks.length >= 10) unlock('builder'); persist(); }
  return true;
}
function ghostPos() {
  const fx = hero.position.x + Math.sin(heroHeading) * 2.2;
  const fz = hero.position.z + Math.cos(heroHeading) * 2.2;
  const gx = Math.round(fx), gz = Math.round(fz);
  let gy = 0;
  while (blockMap.has(blockKey(gx, gy, gz))) gy++;
  return { x: gx, y: gy, z: gz };
}
function placeBlock() {
  const g = ghostPos();
  if (g.y > 11) { toast('🧱 Onek uchu hoye geche!'); return; }
  addBlock(g.x, g.y, g.z, BLOCK_COLORS[blockColorIdx]);
}
function removeBlock() {
  let best = null, bestD = 4.5;
  for (const b of blocks) {
    const d = Math.hypot(b.x - hero.position.x, b.z - hero.position.z);
    if (d < bestD) { bestD = d; best = b; }
  }
  if (!best) { toast('🧱 Kache kono block nai'); return; }
  // Uporer block age bhango (same column-e shobcheye uchu)
  const column = blocks.filter((b) => b.x === best.x && b.z === best.z);
  const top = column.reduce((a, b) => (b.y > a.y ? b : a));
  scene.remove(top.mesh);
  top.mesh.geometry.dispose(); top.mesh.material.dispose();
  blocks.splice(blocks.indexOf(top), 1);
  blockMap.delete(blockKey(top.x, top.y, top.z));
  burst(top.mesh.position, top.color, 16, 2, 3);
  sfx.pop(); persist();
}
function groundHeightAt(x, z) {
  let h = 0;
  for (const b of blocks) {
    if (Math.abs(b.x - x) < 0.72 && Math.abs(b.z - z) < 0.72) h = Math.max(h, b.y + 1);
  }
  return h;
}

// Collisions: circle vs circle colliders, slide kore
function allColliders() {
  const list = [...townColliders];
  for (const chunk of chunks.values()) list.push(...chunk.colliders);
  return list;
}
function resolveCollisions(pos, radius, skipObj = null) {
  for (const c of allColliders()) {
    const dx = pos.x - c.x, dz = pos.z - c.z;
    const rr = radius + c.r;
    const d2 = dx * dx + dz * dz;
    if (d2 < rr * rr && d2 > 0.0001) {
      const d = Math.sqrt(d2);
      pos.x = c.x + (dx / d) * rr;
      pos.z = c.z + (dz / d) * rr;
      if (rideMode === 'car') carSpeed *= 0.55;
    }
  }
}
function allPonds() {
  const list = [townPond];
  for (const chunk of chunks.values()) list.push(...chunk.ponds);
  return list;
}

// Interactables (E prompt)
function computeInteract() {
  currentInteract = null;
  if (!started || fishing) { $('prompt').classList.add('hidden'); return; }
  if (rideMode) {
    const promptEl2 = $('prompt');
    promptEl2.innerHTML = rideMode === 'balloon' ? '🎈 <b>F</b> — Neme asho' : '<b>F</b> — Neme jao';
    promptEl2.classList.remove('hidden');
    return;
  }
  const p = hero.position;
  const candidates = [];
  if (mode === 'interior' && interiorGroup) {
    const lx = p.x - 600, lz = p.z - 600;
    candidates.push({
      x: 600, z: 600 + interiorGroup.d / 2 - 0.8, r: 2.4,
      label: '<b>E</b> — Baire jao 🚪', action: exitInterior,
    });
    if (interiorGroup.counter) candidates.push({
      x: 600 + interiorGroup.counter.x, z: 600 + interiorGroup.counter.z, r: 2.6,
      label: '<b>E</b> — Dokan kholo 🛒',
      action: () => { renderShop(); $('shop-panel').classList.remove('hidden'); document.exitPointerLock && document.exitPointerLock(); },
    });
    if (interiorNPC) candidates.push({
      x: interiorNPC.root.position.x + 600, z: interiorNPC.root.position.z + 600, r: 3.4,
      label: `<b>E</b> — ${interiorNPC.name}-er shathe kotha bolo 💬`,
      action: () => talkTo(interiorNPC),
    });
    void lx; void lz;
  } else {
    const doors = [...townDoors];
    for (const chunk of chunks.values()) doors.push(...chunk.doors);
    for (const d of doors) {
      if (Math.hypot(p.x - d.x, p.z - d.z) > 3) continue;
      candidates.push({
        x: d.x, z: d.z, r: 2.6,
        label: d.enterable ? `<b>E</b> — ${d.label}-e dhuko 🏠` : `<b>E</b> — ${d.label} (tala dewa?) 🔒`,
        action: () => {
          if (d.enterable) enterInterior(d);
          else { toast('🔒 Ei ghore tala dewa! Onno ghor try koro'); sfx.pop(); }
        },
      });
    }
    for (const n of npcs) candidates.push({
      x: n.root.position.x, z: n.root.position.z, r: 2.8,
      label: `<b>E</b> — ${n.name}-er shathe kotha bolo 💬`, action: () => talkTo(n),
    });
    for (const chunk of chunks.values()) for (const n of chunk.npcs) candidates.push({
      x: n.root.position.x, z: n.root.position.z, r: 2.8,
      label: `<b>E</b> — ${n.name}-er shathe kotha bolo 💬`, action: () => talkTo(n),
    });
    for (const plot of farmPlots) {
      const labels = ['<b>E</b> — Bij lagao 🌱', '<b>E</b> — Pani dao 💧', '🌿 Foshul boro hocche…', '<b>E</b> — Foshul tolo 🌾 (+12 🪙)'];
      candidates.push({
        x: plot.x, z: plot.z, r: 2.6, label: labels[plot.stage],
        action: () => farmAction(plot),
      });
    }
    // Fishing: fountain or pond edge
    if (Math.hypot(p.x, p.z) < 6.4) candidates.push({
      x: 0, z: 0, r: 6.4, label: '<b>E</b> — Fountain-e mach dhoro 🎣', action: startFishing,
    });
    for (const pond of allPonds()) {
      const d = Math.hypot(p.x - pond.x, p.z - pond.z);
      if (d < pond.r + 2.6) candidates.push({
        x: pond.x, z: pond.z, r: pond.r + 2.6,
        label: '<b>E</b> — Pukure mach dhoro 🎣', action: startFishing,
      });
    }
  }
  let best = null, bestD = Infinity;
  for (const c of candidates) {
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    if (d < c.r && d < bestD) { bestD = d; best = c; }
  }
  // Vehicle hint (F)
  let vehicleHint = null;
  if (mode === 'outdoor' && !best) {
    const opts = [
      [bicycle, '🚲 <b>F</b> — Cycle chalao'], [car, '🚗 <b>F</b> — Gari chalao'],
      [balloonRide, '🎈 <b>F</b> — Balloon-e otho'],
    ];
    for (const [obj, label] of opts) {
      if (Math.hypot(p.x - obj.position.x, p.z - obj.position.z) < 3.4 && Math.abs(obj.position.y) < 1) vehicleHint = label;
    }
  }
  const promptEl = $('prompt');
  if (buildMode && mode === 'outdoor') {
    promptEl.innerHTML = '🧱 Building mode: <b>E/click</b> block boshao • <b>Q</b> bhango • <b>C</b> rong • <b>B</b> bondho';
    promptEl.classList.remove('hidden');
    currentInteract = best;
    return;
  }
  if (best) {
    currentInteract = best;
    promptEl.innerHTML = best.label;
    promptEl.classList.remove('hidden');
  } else if (vehicleHint) {
    promptEl.innerHTML = vehicleHint;
    promptEl.classList.remove('hidden');
  } else if (rideMode) {
    promptEl.innerHTML = rideMode === 'balloon' ? '🎈 <b>F</b> — Neme asho' : '<b>F</b> — Neme jao';
    promptEl.classList.remove('hidden');
  } else promptEl.classList.add('hidden');
}
function farmAction(plot) {
  if (plot.stage === 0) {
    plot.stage = 1; plot.crop.visible = true; plot.crop.scale.setScalar(0.35);
    toast('🌱 Bij lagano holo! Ebar pani dao 💧'); sfx.pop();
  } else if (plot.stage === 1) {
    plot.stage = 2; plot.timer = 22;
    plot.soil.material.color.setHex(0x4a3018);
    burst(new THREE.Vector3(plot.x, 1, plot.z), 0x4aa8e8, 24, 1.6, 3);
    toast('💧 Pani dewa holo! Foshul boro hocche…'); sfx.splash();
  } else if (plot.stage === 2) {
    toast(`🌿 Aro ${Math.ceil(plot.timer)} second opekkha koro…`);
  } else if (plot.stage === 3) {
    plot.stage = 0; plot.crop.visible = false;
    plot.soil.material.color.setHex(0x6b4a2b);
    burst(new THREE.Vector3(plot.x, 1, plot.z), 0x2ecc71, 30, 2.5, 4);
    addCoins(12, 'Foshul beche coin pela! 🌾');
    unlock('farm');
  }
}

// ---------------- Updates ----------------
let splashTimer = 0;
function updateHero(dt, t) {
  const input = inputVector();
  const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const boost = performance.now() < snackBoostUntil ? 1.45 : 1;
  swimming = false;
  if (mode === 'outdoor' && !rideMode) {
    for (const pond of allPonds()) {
      if (Math.hypot(hero.position.x - pond.x, hero.position.z - pond.z) < pond.r - 0.2) swimming = true;
    }
  }
  if (rideMode === 'bicycle' || rideMode === 'car') { updateVehicle(dt, input); return; }
  if (rideMode === 'balloon') { updateBalloon(dt); return; }

  const moving = Math.hypot(input.x, input.y) > 0.12 && !fishing && !anyPanelOpen();
  if (moving) {
    emote = null;
    // Camera-relative movement
    const fwdX = -Math.sin(camYaw), fwdZ = -Math.cos(camYaw);
    const rightX = -fwdZ, rightZ = fwdX;
    let mx = fwdX * input.y + rightX * input.x;
    let mz = fwdZ * input.y + rightZ * input.x;
    const len = Math.hypot(mx, mz) || 1; mx /= len; mz /= len;
    const speed = (swimming ? 2.6 : sprint ? 9.2 : 5.4) * boost;
    hero.position.x += mx * speed * dt;
    hero.position.z += mz * speed * dt;
    heroHeading = angleLerp(heroHeading, Math.atan2(mx, mz), dt * 12);
    walkPhase += dt * (swimming ? 6 : sprint ? 13 : 9.5);
    if (swimming) {
      splashTimer -= dt;
      if (splashTimer <= 0) {
        splashTimer = 0.32;
        burst(hero.position.clone().add(new THREE.Vector3(0, 0.25, 0)), 0x9fd8f7, 10, 1.4, 2.4, 0.55);
        if (Math.random() < 0.4) sfx.splash();
      }
    }
  }
  hero.rotation.y = heroHeading;
  hero.rotation.z = 0;
  // Gravity / ground
  const groundY = mode === 'interior' ? 0 : groundHeightAt(hero.position.x, hero.position.z);
  if (swimming && vy <= 0) {
    hero.position.y = lerp(hero.position.y, -0.42 + Math.sin(t * 2.6) * 0.09, dt * 7);
    vy = 0; grounded = false;
  } else {
    vy -= 23 * dt;
    hero.position.y += vy * dt;
    if (hero.position.y <= groundY) {
      hero.position.y = groundY; vy = 0; grounded = true;
    } else grounded = false;
  }
  // Collisions / bounds
  if (mode === 'interior' && interiorGroup) {
    const hw = interiorGroup.w / 2 - 0.75, hd = interiorGroup.d / 2 - 0.75;
    hero.position.x = clamp(hero.position.x, 600 - hw, 600 + hw);
    hero.position.z = clamp(hero.position.z, 600 - hd, 600 + hd);
    if (interiorGroup.counter) {
      const lx = hero.position.x - 600, lz = hero.position.z - 600;
      if (Math.abs(lx) < 3.1 && lz < -1.55 && lz > -3.6) hero.position.z = 600 - 1.55;
    }
  } else if (grounded || hero.position.y < 1.2) {
    resolveCollisions(hero.position, 0.45);
  }
  // Animation
  const activeEmote = emote && performance.now() < emoteUntil ? emote : null;
  if (!activeEmote && emote) emote = null;
  let bobY = 0;
  if (activeEmote === 'dance') bobY = Math.abs(Math.sin(t * 9)) * 0.16;
  if (activeEmote === 'sit') bobY = -0.52;
  if (moving && grounded) bobY = Math.abs(Math.sin(walkPhase)) * 0.06;
  hero.position.y += bobY * (grounded || activeEmote ? 1 : 0);
  animateLimbs(heroParts, walkPhase, moving ? (sprint ? 0.95 : 0.7) : 0.04, activeEmote, t);
  if (swimming && moving) { // shatar kata
    heroParts.armL.rotation.x = Math.sin(walkPhase) * 1.9;
    heroParts.armR.rotation.x = -Math.sin(walkPhase) * 1.9;
  }
  // Held balloon follows hand
  if (heldBalloon && heldBalloon.visible) {
    heldBalloon.position.set(
      hero.position.x + Math.sin(heroHeading + 0.7) * 0.75,
      hero.position.y + 2.15 + Math.sin(t * 2.2) * 0.12,
      hero.position.z + Math.cos(heroHeading + 0.7) * 0.75);
  }
  // Ghost block preview
  ghost.visible = buildMode && mode === 'outdoor';
  if (ghost.visible) {
    const g = ghostPos();
    ghost.position.set(g.x, g.y + 0.5, g.z);
    ghost.material.color.setHex(BLOCK_COLORS[blockColorIdx]);
  }
}
function updateVehicle(dt, input) {
  const isCar = rideMode === 'car';
  const obj = isCar ? car : bicycle;
  let speed = isCar ? carSpeed : bikeSpeed;
  const maxF = isCar ? 23 : 11.5, maxR = isCar ? -8 : -3.5;
  if (!anyPanelOpen()) {
    if (input.y > 0.1) speed += (isCar ? 13 : 9) * dt * input.y;
    else if (input.y < -0.1) speed += (isCar ? 16 : 8) * dt * input.y;
  }
  speed -= speed * (isCar ? 0.55 : 0.9) * dt; // friction
  if (Math.abs(speed) < 0.04 && Math.abs(input.y) < 0.1) speed = 0;
  speed = clamp(speed, maxR, maxF);
  const steer = -input.x;
  const turnRate = isCar ? clamp(speed / 9, -1.4, 1.4) * 0.95 : clamp(speed / 6, -1.2, 1.2) * 1.25;
  obj.rotation.y += steer * turnRate * dt * (speed < 0 ? -1 : 1) * (isCar ? 1 : 1);
  obj.position.x += Math.sin(obj.rotation.y) * speed * dt;
  obj.position.z += Math.cos(obj.rotation.y) * speed * dt;
  resolveCollisions(obj.position, isCar ? 1.35 : 0.55);
  if (isCar) carSpeed = speed; else bikeSpeed = speed;
  // Lean (cycle) / body roll (car)
  obj.rotation.order = 'YXZ';
  obj.rotation.z = lerp(obj.rotation.z, steer * clamp(Math.abs(speed) / 14, 0, 0.5) * (isCar ? 0.25 : 1), dt * 6);
  // Wheels
  const wheels = isCar ? carWheels : bikeWheels;
  for (const w of wheels) w.rotation.x += (speed / (isCar ? 0.4 : 0.36)) * dt;
  for (const w of carFrontWheels) w.rotation.y = steer * 0.42;
  // Hero sits on/in vehicle
  heroHeading = obj.rotation.y;
  hero.rotation.y = heroHeading;
  hero.rotation.z = obj.rotation.z * 0.9;
  hero.position.set(obj.position.x, isCar ? 0.72 : 0.92, obj.position.z);
  walkPhase += dt * Math.abs(speed) * (isCar ? 0.4 : 1.6);
  animateLimbs(heroParts, walkPhase, 0, null, 0);
  if (heroParts.legL) {
    heroParts.legL.rotation.x = isCar ? -1.25 : -0.7 + Math.sin(walkPhase) * 0.65;
    heroParts.legR.rotation.x = isCar ? -1.25 : -0.7 - Math.sin(walkPhase) * 0.65;
    heroParts.armL.rotation.x = -0.85; heroParts.armR.rotation.x = -0.85;
  }
  if (heldBalloon && heldBalloon.visible) heldBalloon.position.copy(hero.position).add(new THREE.Vector3(0.8, 2.4, 0));
}
function updateBalloon(dt) {
  if (balloonState === 'rising') {
    balloonRide.position.y = Math.min(26, balloonRide.position.y + dt * 3.4);
    if (balloonRide.position.y >= 26) balloonState = 'floating';
  } else if (balloonState === 'descending') {
    balloonRide.position.y = Math.max(0, balloonRide.position.y - dt * 3.8);
    // Center-e fire ashe
    balloonRide.position.x = lerp(balloonRide.position.x, balloonCenter.x, dt * 0.8);
    balloonRide.position.z = lerp(balloonRide.position.z, balloonCenter.z, dt * 0.8);
    if (balloonRide.position.y <= 0.01) {
      balloonRide.position.set(balloonCenter.x, 0, balloonCenter.z);
      rideMode = null; balloonState = 'parked';
      hero.position.set(balloonCenter.x + 2.2, 0, balloonCenter.z);
      toast('🎈 Neme gela! Darun ride chilo!');
      sfx.pop();
      return;
    }
  } else if (balloonState === 'floating') {
    balloonAngle += dt * 0.055;
    balloonRide.position.x = balloonCenter.x + Math.cos(balloonAngle) * 24;
    balloonRide.position.z = balloonCenter.z + Math.sin(balloonAngle) * 24;
    balloonRide.position.y = 26 + Math.sin(performance.now() / 1400) * 1.1;
  }
  balloonRide.rotation.y += dt * 0.12;
  hero.position.set(balloonRide.position.x, balloonRide.position.y + 0.95, balloonRide.position.z);
  hero.rotation.y = balloonRide.rotation.y;
  animateLimbs(heroParts, 0, 0, 'wave', performance.now() / 1000);
}
function updateDog(dt, t) {
  if (mode === 'interior') return;
  const p = dog.position;
  let target = null, speed = 6.5;
  if (dogState === 'follow') {
    const behind = {
      x: hero.position.x - Math.sin(heroHeading) * 2.4 + 0.8,
      z: hero.position.z - Math.cos(heroHeading) * 2.4,
    };
    if (Math.hypot(behind.x - p.x, behind.z - p.z) > 1.1) target = behind;
    speed = Math.hypot(behind.x - p.x, behind.z - p.z) > 14 ? 13 : 7;
    if (Math.hypot(behind.x - p.x, behind.z - p.z) > 42) { p.set(behind.x, 0, behind.z); } // hariye gele teleport
  } else if (dogState === 'fetch') {
    fetchT += dt;
    if (fetchPhase === 'throw') {
      const k = clamp(fetchT / 0.85, 0, 1);
      fetchBall.position.lerpVectors(fetchFrom, fetchTo, k);
      fetchBall.position.y += Math.sin(k * Math.PI) * 3.2;
      if (k >= 1) { fetchPhase = 'chase'; }
      target = { x: fetchTo.x, z: fetchTo.z }; speed = 9.5;
    } else if (fetchPhase === 'chase') {
      target = { x: fetchTo.x, z: fetchTo.z }; speed = 9.5;
      if (Math.hypot(fetchTo.x - p.x, fetchTo.z - p.z) < 0.8) {
        fetchPhase = 'return'; fetchBall.visible = false; sfx.bark();
      }
    } else if (fetchPhase === 'return') {
      target = { x: hero.position.x, z: hero.position.z }; speed = 9;
      if (Math.hypot(hero.position.x - p.x, hero.position.z - p.z) < 1.7) {
        dogState = 'follow'; fetchPhase = null;
        fetchBall.position.set(p.x, 0.22, p.z); fetchBall.visible = true;
        setTimeout(() => { if (dogState === 'follow') fetchBall.visible = false; }, 2600);
        sfx.bark(); toast('🐶 Boltu ball niye ashlo! Good boy!');
        burst(p.clone().add(new THREE.Vector3(0, 1, 0)), 0xff8fab, 18, 2, 3);
      }
    }
  }
  if (dogState === 'sit') {
    dog.rotation.x = lerp(dog.rotation.x, -0.48, dt * 7);
    p.y = lerp(p.y, 0.12, dt * 7);
  } else {
    dog.rotation.x = lerp(dog.rotation.x, 0, dt * 7);
    if (target) {
      const dx = target.x - p.x, dz = target.z - p.z;
      const dist = Math.hypot(dx, dz);
      const want = Math.atan2(dx, dz);
      dog.rotation.y = angleLerp(dog.rotation.y, want, dt * 8);
      const step = Math.min(dist, speed * dt);
      p.x += Math.sin(dog.rotation.y) * step;
      p.z += Math.cos(dog.rotation.y) * step;
      p.y = Math.abs(Math.sin(t * 13)) * 0.09;
    } else {
      p.y = 0;
      const want = Math.atan2(hero.position.x - p.x, hero.position.z - p.z);
      dog.rotation.y = angleLerp(dog.rotation.y, want, dt * 4);
    }
  }
  if (dogTail) dogTail.rotation.y = Math.sin(t * (dogState === 'sit' ? 14 : 9)) * 0.65;
}
function updatePickups(dt, t) {
  const lists = [townPickups];
  for (const chunk of chunks.values()) lists.push(chunk.pickups);
  for (const list of lists) for (const pk of list) {
    if (pk.taken) continue;
    pk.obj.rotation.y += dt * 2.6;
    pk.obj.position.y = pk.baseY + Math.sin(t * 3 + pk.x) * 0.16;
    if (pk.beam) pk.beam.material.opacity = 0.2 + Math.sin(t * 4) * 0.1;
    if (mode === 'outdoor' && !rideMode &&
        Math.hypot(hero.position.x - pk.x, hero.position.z - pk.z) < 1.35 &&
        Math.abs(hero.position.y - pk.baseY) < 2.2) {
      pk.taken = true;
      pk.obj.visible = false;
      if (pk.beam) pk.beam.visible = false;
      collectedIds.add(pk.id);
      if (pk.type === 'star') {
        const firstStar = save.stars === 0;
        save.stars++; updateHUD(); sfx.star();
        if (firstStar) speakHero(1);
        burst(pk.obj.position.clone().add(new THREE.Vector3(0, 1, 0)), 0xffd34d, 42, 3.5, 5.5);
        toast(`⭐ Tara pela! Mot ${save.stars}ta`);
        unlock('first_star');
        if (save.stars >= 10) unlock('stars10');
      } else {
        save.coins++; updateHUD(); sfx.coin();
        burst(pk.obj.position.clone().add(new THREE.Vector3(0, 0.6, 0)), 0xffc93d, 14, 1.8, 3);
        if (save.coins >= 100) unlock('coins100');
      }
      persist();
    }
  }
}
function updateQuestAndFarm(dt) {
  if (quest && quest.type === 'delivery') {
    questMarker.visible = mode === 'outdoor';
    questMarker.position.set(quest.to.root.position.x, 8, quest.to.root.position.z);
  } else questMarker.visible = false;
  if (quest && quest.type === 'seek' && mode === 'outdoor') {
    for (const k of seekKids) {
      if (!k.found && Math.hypot(hero.position.x - k.root.position.x, hero.position.z - k.root.position.z) < 2.6) {
        k.found = true; quest.found++;
        stopVoice();
        showDialogue(k.name, k.lines[0]);
        burst(k.root.position.clone().add(new THREE.Vector3(0, 1.6, 0)), 0x2ecc71, 34, 3, 5);
        sfx.quest();
        if (quest.found >= 3) {
          quest = null; setQuestTracker();
          addCoins(40, 'Lukochuri jitle! 🙈');
          unlock('seek');
          setTimeout(() => { for (const kk of seekKids) kk.root.visible = false; }, 5000);
        } else setQuestTracker();
      }
    }
  }
  for (const plot of farmPlots) {
    if (plot.stage === 2) {
      plot.timer -= dt;
      const k = clamp(1 - plot.timer / 22, 0, 1);
      plot.crop.scale.setScalar(0.35 + k * 0.95);
      if (plot.timer <= 0) {
        plot.stage = 3;
        plot.crop.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshStandardMaterial({ color: 0xf1c40f, flatShading: true }); });
        toast('🌾 Foshul toiri! Khet-e giye tolo');
        sfx.bell();
      }
    }
  }
  if (fishing) {
    fishing.t += dt;
    fishing.pos = (Math.sin(fishing.t * 3.4) + 1) / 2;
    $('fish-marker').style.left = `calc(${fishing.pos * 100}% - 4px)`;
  }
}

// ---------------- Camera ----------------
function updateCamera(dt) {
  if (!hero) return;
  const targetDist = mode === 'interior' ? 6.4 : rideMode === 'car' ? 13.5 : rideMode === 'balloon' ? 17 : camDist;
  const dist = targetDist;
  const cx = hero.position.x + Math.sin(camYaw) * Math.cos(camPitch) * dist;
  const cz = hero.position.z + Math.cos(camYaw) * Math.cos(camPitch) * dist;
  const cy = hero.position.y + 1.7 + Math.sin(camPitch) * dist;
  camera.position.x = lerp(camera.position.x, cx, Math.min(1, dt * 9));
  camera.position.y = lerp(camera.position.y, Math.max(cy, hero.position.y + 0.7), Math.min(1, dt * 9));
  camera.position.z = lerp(camera.position.z, cz, Math.min(1, dt * 9));
  camera.lookAt(hero.position.x, hero.position.y + 1.65, hero.position.z);
  // Clouds drift + wrap around hero
  for (const c of cloudsGroup.children) {
    c.position.x += dt * 1.1;
    if (c.position.x - hero.position.x > 240) c.position.x -= 480;
    if (c.position.x - hero.position.x < -240) c.position.x += 480;
    if (c.position.z - hero.position.z > 240) c.position.z -= 480;
    if (c.position.z - hero.position.z < -240) c.position.z += 480;
  }
}

// ---------------- Minimap & map ----------------
function drawMinimap() {
  if (!hero) return;
  const c = $('minimap'), g = c.getContext('2d');
  const S = c.width, scale = 1.55, cx = S / 2, cy = S / 2;
  const hx = mode === 'interior' ? returnSpot.x : hero.position.x;
  const hz = mode === 'interior' ? returnSpot.z : hero.position.z;
  g.fillStyle = '#6fbf4a'; g.fillRect(0, 0, S, S);
  // Roads
  g.strokeStyle = '#5a5f66'; g.lineWidth = 6 * scale;
  const startCx = Math.round(hx / CHUNK) - 2, startCz = Math.round(hz / CHUNK) - 2;
  for (let i = 0; i < 5; i++) {
    const rx = cx + ((startCx + i) * CHUNK - CHUNK / 2 + 3 - hx) * scale;
    g.beginPath(); g.moveTo(rx, 0); g.lineTo(rx, S); g.stroke();
    const rz = cy + ((startCz + i) * CHUNK + CHUNK / 2 - 3 - hz) * scale;
    g.beginPath(); g.moveTo(0, rz); g.lineTo(S, rz); g.stroke();
  }
  const dot = (x, z, color, r) => {
    g.fillStyle = color;
    g.beginPath(); g.arc(cx + (x - hx) * scale, cy + (z - hz) * scale, r, 0, 7); g.fill();
  };
  dot(0, 0, '#e8dcc0', 13 * scale);            // plaza
  dot(0, 0, '#2e9be6', 4.5);                   // fountain
  dot(townPond.x, townPond.z, '#2e9be6', townPond.r * scale);
  for (const chunk of chunks.values()) for (const pond of chunk.ponds) dot(pond.x, pond.z, '#2e9be6', pond.r * scale);
  dot(-16, -14, '#2b7fb8', 7); dot(18, -16, '#e67e22', 8); dot(-18, 14, '#ff8fab', 7);
  for (const n of npcs) dot(n.root.position.x, n.root.position.z, '#ffe14d', 3.4);
  if (quest && quest.type === 'delivery') dot(quest.to.root.position.x, quest.to.root.position.z, '#2ecc71', 6);
  dot(dog.position.x, dog.position.z, '#d9a05b', 3.4);
  // Player arrow (north = -Z = up)
  g.save(); g.translate(cx, cy); g.rotate(Math.atan2(Math.sin(heroHeading), -Math.cos(heroHeading)) + Math.PI);
  g.fillStyle = '#e03131';
  g.beginPath(); g.moveTo(0, -9); g.lineTo(6.5, 7); g.lineTo(-6.5, 7); g.closePath(); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); g.restore();
  g.fillStyle = '#fff'; g.font = 'bold 15px sans-serif'; g.fillText('N ↑', 8, 20);
}
const mapView = { minX: -90, maxX: 90, minZ: -70, maxZ: 70 };
function drawMap() {
  const c = $('map-canvas'), g = c.getContext('2d');
  let minX = -90, maxX = 90, minZ = -70, maxZ = 70;
  for (const key of explored) {
    const [ex, ez] = key.split(',').map(Number);
    minX = Math.min(minX, ex * CHUNK - 40); maxX = Math.max(maxX, ex * CHUNK + 40);
    minZ = Math.min(minZ, ez * CHUNK - 40); maxZ = Math.max(maxZ, ez * CHUNK + 40);
  }
  Object.assign(mapView, { minX, maxX, minZ, maxZ });
  const px = (x) => ((x - minX) / (maxX - minX)) * c.width;
  const pz = (z) => ((z - minZ) / (maxZ - minZ)) * c.height;
  g.fillStyle = '#5da84a'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#79c954';
  for (const key of explored) {
    const [ex, ez] = key.split(',').map(Number);
    g.fillRect(px(ex * CHUNK - 30), pz(ez * CHUNK - 30),
      (CHUNK / (maxX - minX)) * c.width, (CHUNK / (maxZ - minZ)) * c.height);
  }
  g.strokeStyle = 'rgba(90,95,102,0.8)'; g.lineWidth = 3;
  for (let x = Math.floor(minX / CHUNK) * CHUNK; x < maxX; x += CHUNK) {
    g.beginPath(); g.moveTo(px(x - 27), 0); g.lineTo(px(x - 27), c.height); g.stroke();
  }
  for (let z = Math.floor(minZ / CHUNK) * CHUNK; z < maxZ; z += CHUNK) {
    g.beginPath(); g.moveTo(0, pz(z + 27)); g.lineTo(c.width, pz(z + 27)); g.stroke();
  }
  g.fillStyle = '#2e9be6';
  g.beginPath(); g.arc(px(townPond.x), pz(townPond.z), 12, 0, 7); g.fill();
  g.font = 'bold 15px sans-serif'; g.textAlign = 'center';
  for (const lm of landmarks) {
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(px(lm.x), pz(lm.z), 7, 0, 7); g.fill();
    g.strokeStyle = '#b95a00'; g.lineWidth = 2.5; g.stroke();
    g.fillStyle = '#1d3a12';
    g.fillText(lm.name, px(lm.x), pz(lm.z) - 13);
  }
  const hx = mode === 'interior' ? returnSpot.x : hero.position.x;
  const hz = mode === 'interior' ? returnSpot.z : hero.position.z;
  g.fillStyle = '#e03131';
  g.beginPath(); g.arc(px(hx), pz(hz), 8, 0, 7); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
}
function teleportTo(x, z, label) {
  if (mode === 'interior') exitInterior();
  if (rideMode === 'balloon') { rideMode = null; balloonState = 'parked'; balloonRide.position.set(balloonCenter.x, 0, balloonCenter.z); }
  rideMode = null; carSpeed = bikeSpeed = 0;
  hero.position.set(x, 0, z); vy = 0;
  dog.position.set(x + 2, 0, z + 2);
  $('map-panel').classList.add('hidden');
  refreshChunks(true);
  burst(hero.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 0xb983ff, 36, 3, 5);
  sfx.quest();
  toast(`✨ Teleport: ${label}`);
  persist();
}
function takePhoto() {
  const hud = $('hud'), mobile = $('mobile-controls');
  hud.classList.add('hidden'); mobile.classList.add('hidden');
  renderer.render(scene, camera);
  const a = document.createElement('a');
  a.download = 'super-duper-open-world.png';
  a.href = renderer.domElement.toDataURL('image/png');
  a.click();
  hud.classList.remove('hidden');
  if (isTouch) mobile.classList.remove('hidden');
  sfx.pop();
  toast('📷 Photo save holo!');
}

// ---------------- Events ----------------
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) { keys.add(e.code); return; }
  keys.add(e.code);
  if (!started) return;
  switch (e.code) {
    case 'Space': fishing ? catchFish() : doJump(); break;
    case 'KeyE': doInteract(); break;
    case 'KeyF': doVehicleKey(); break;
    case 'KeyG': doDogKey(); break;
    case 'KeyX': if (mode === 'outdoor') fireworks(); break;
    case 'KeyT': cycleShirt(); break;
    case 'KeyB':
      buildMode = !buildMode;
      toast(buildMode ? '🧱 Building mode ON — E/click block, Q bhango, C rong' : '🧱 Building mode OFF');
      sfx.pop(); break;
    case 'KeyC':
      if (buildMode) { blockColorIdx = (blockColorIdx + 1) % BLOCK_COLORS.length; sfx.pop(); }
      break;
    case 'KeyQ': if (buildMode) removeBlock(); break;
    case 'KeyM': togglePanel('map-panel'); break;
    case 'KeyI': togglePanel('bag-panel'); break;
    case 'KeyP': takePhoto(); break;
    case 'Digit1': setEmote('dance'); break;
    case 'Digit2': setEmote('wave'); break;
    case 'Digit3': setEmote('laugh'); break;
    case 'Digit4': setEmote('sit'); break;
    case 'Escape': for (const id of ['shop-panel', 'bag-panel', 'map-panel', 'help-panel']) $(id).classList.add('hidden'); break;
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));
function setEmote(name) {
  if (rideMode) return;
  emote = name; emoteUntil = performance.now() + 4200;
  const labels = { dance: '💃 Nacho!', wave: '👋 Hello!', laugh: '😂 Hahaha!', sit: '🧘 Boshe porla' };
  toast(labels[name], 1600);
  sfx.pop();
}
function togglePanel(id) {
  const el = $(id);
  const opening = el.classList.contains('hidden');
  for (const pid of ['shop-panel', 'bag-panel', 'map-panel', 'help-panel']) $(pid).classList.add('hidden');
  if (opening) {
    el.classList.remove('hidden');
    if (id === 'map-panel') drawMap();
    if (id === 'bag-panel') renderBag();
    if (document.exitPointerLock) document.exitPointerLock();
  }
}
// Camera mouse: pointer lock + drag fallback
let dragging = false, lastMX = 0, lastMY = 0, downAt = 0, downX = 0, downY = 0;
canvas.addEventListener('mousedown', (e) => {
  dragging = true; lastMX = e.clientX; lastMY = e.clientY;
  downAt = performance.now(); downX = e.clientX; downY = e.clientY;
});
addEventListener('mouseup', (e) => {
  const wasDrag = Math.hypot(e.clientX - downX, e.clientY - downY) > 6;
  dragging = false;
  if (!started || anyPanelOpen() || e.target !== canvas) return;
  if (document.pointerLockElement === canvas) {
    if (buildMode && e.button === 0) placeBlock();
    if (buildMode && e.button === 2) removeBlock();
    return;
  }
  if (!wasDrag && performance.now() - downAt < 350 && !isTouch) {
    canvas.requestPointerLock && canvas.requestPointerLock();
  }
});
addEventListener('mousemove', (e) => {
  if (!started) return;
  if (document.pointerLockElement === canvas) {
    camYaw -= e.movementX * 0.0032;
    camPitch = clamp(camPitch + e.movementY * 0.0028, -0.12, 1.15);
  } else if (dragging) {
    camYaw -= (e.clientX - lastMX) * 0.005;
    camPitch = clamp(camPitch + (e.clientY - lastMY) * 0.004, -0.12, 1.15);
    lastMX = e.clientX; lastMY = e.clientY;
  }
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => { camDist = clamp(camDist + e.deltaY * 0.012, 5.5, 16); }, { passive: true });
// Touch camera drag
let touchCam = null;
canvas.addEventListener('touchstart', (e) => {
  const t = e.changedTouches[0];
  touchCam = { id: t.identifier, x: t.clientX, y: t.clientY };
}, { passive: true });
canvas.addEventListener('touchmove', (e) => {
  if (!touchCam) return;
  for (const t of e.changedTouches) {
    if (t.identifier !== touchCam.id) continue;
    camYaw -= (t.clientX - touchCam.x) * 0.007;
    camPitch = clamp(camPitch + (t.clientY - touchCam.y) * 0.005, -0.12, 1.15);
    touchCam.x = t.clientX; touchCam.y = t.clientY;
  }
}, { passive: true });
canvas.addEventListener('touchend', () => { touchCam = null; });
// Joystick
{
  const joy = $('joystick'), knob = $('joystick-knob');
  let joyId = null;
  const setKnob = (dx, dy) => { knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`; };
  joy.addEventListener('pointerdown', (e) => { joyId = e.pointerId; joy.setPointerCapture(e.pointerId); move(e); });
  joy.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) move(e); });
  const end = (e) => { if (e.pointerId === joyId) { joyId = null; joyVec = { x: 0, y: 0 }; setKnob(0, 0); } };
  joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
  function move(e) {
    const r = joy.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy), max = r.width / 2 - 8;
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    joyVec = { x: dx / max, y: dy / max };
    setKnob(dx, dy);
  }
}
$('m-btn-jump').addEventListener('touchstart', (e) => { e.preventDefault(); doJump(); }, { passive: false });
$('m-btn-e').addEventListener('touchstart', (e) => { e.preventDefault(); doInteract(); }, { passive: false });
$('m-btn-f').addEventListener('touchstart', (e) => { e.preventDefault(); doVehicleKey(); }, { passive: false });
// Top buttons + panels
$('quality-btn').onclick = () => {
  qualityMode = qualityMode === 'speed' ? 'quality' : 'speed';
  applyQuality();
  toast(qualityMode === 'speed' ? '⚡ Speed mode — fast cholbe!' : '✨ Quality mode — sundor shadow!');
};
$('weather-btn').onclick = () => setWeather(weatherIdx + 1);
$('sound-btn').onclick = () => {
  const m = setMuted(!isMuted());
  $('sound-btn').textContent = m ? '🔇' : '🔊';
  if (!m) startMusic();
};
$('map-btn').onclick = () => togglePanel('map-panel');
$('bag-btn').onclick = () => togglePanel('bag-panel');
$('help-btn').onclick = () => togglePanel('help-panel');
$('photo-btn').onclick = takePhoto;
$('shop-close').onclick = () => $('shop-panel').classList.add('hidden');
$('bag-close').onclick = () => $('bag-panel').classList.add('hidden');
$('map-close').onclick = () => $('map-panel').classList.add('hidden');
$('help-close').onclick = () => $('help-panel').classList.add('hidden');
$('fish-catch-btn').onclick = catchFish;
$('map-canvas').addEventListener('click', (e) => {
  const c = $('map-canvas'), r = c.getBoundingClientRect();
  const mx = (e.clientX - r.left) / r.width * c.width;
  const my = (e.clientY - r.top) / r.height * c.height;
  const px = (x) => ((x - mapView.minX) / (mapView.maxX - mapView.minX)) * c.width;
  const pz = (z) => ((z - mapView.minZ) / (mapView.maxZ - mapView.minZ)) * c.height;
  for (const lm of landmarks) {
    if (Math.hypot(mx - px(lm.x), my - pz(lm.z)) < 26) { teleportTo(lm.x, lm.z, lm.name); return; }
  }
});
{
  const wrap = $('landmark-btns');
  for (const lm of landmarks) {
    const b = document.createElement('button');
    b.textContent = lm.name;
    b.onclick = () => teleportTo(lm.x, lm.z, lm.name);
    wrap.appendChild(b);
  }
}
$('play-btn').onclick = () => {
  if (!assetsReady) { $('loading-text').textContent = '⏳ Ektu opekkha koro, duniya banano hocche… ready hole Play chap dao!'; return; }
  started = true;
  $('title-screen').classList.add('hidden');
  $('hud').classList.remove('hidden');
  if (isTouch) $('mobile-controls').classList.remove('hidden');
  startMusic();
  preloadVoices();
  speakHero(0);
  toast('🌈 Shagotom! WASD diye hatao, NPC-r kache gelei kotha bolbe, E diye ghor-e dhuko!', 5200);
};

// ---------------- Init ----------------
async function init() {
  loadVoiceManifest();
  const status = await loadAssets((done, total) => {
    $('loading-text').textContent = `Duniya banano hocche… ${done}/${total} ⏳`;
  });
  console.log('[Super Duper Open World] Assets:', status);
  buildTown();
  buildNPCs();
  buildHeroAndFriends();
  bikeWheels = [findPart(bicycle, 'wheel_F'), findPart(bicycle, 'wheel_R')].filter(Boolean);
  carWheels = ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'].map((n) => findPart(car, n)).filter(Boolean);
  carFrontWheels = ['wheel_FL', 'wheel_FR'].map((n) => findPart(car, n)).filter(Boolean);
  for (const [x, y, z, color] of (save.blocks || [])) addBlock(x, y, z, color, true);
  heroHeading = hero.rotation.y;
  camYaw = heroHeading + Math.PI;
  applyQuality();
  refreshChunks(true);
  updateHUD();
  assetsReady = true;
  const glbCount = Object.values(assetStatus).filter((s) => s === 'glb').length;
  $('loading-text').textContent = `✅ Ready! (${glbCount}ta 3D model load hoise) — Play chap dao!`;
}
init().catch((e) => {
  console.error('[Super Duper Open World] Init error:', e);
  $('loading-text').textContent = '❌ Game load-e problem hoise — page ta refresh kore abar try koro.';
});

// ---------------- Main loop ----------------
const clock = new THREE.Clock();
let fpsFrames = 0, fpsTime = 0, minimapTimer = 0;
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  if (assetsReady && hero) {
    if (started) {
      updateHero(dt, t);
      computeInteract();
      updateDog(dt, t);
      for (const n of npcs) if (mode === 'outdoor') updateNPC(n, dt, t);
      for (const chunk of chunks.values()) for (const n of chunk.npcs) if (mode === 'outdoor') updateNPC(n, dt, t);
      if (mode === 'interior' && interiorNPC) {
        animateLimbs(interiorNPC.p, 0, 0.03, null, t);
        interiorNPC.root.rotation.y = Math.atan2(hero.position.x - (interiorNPC.root.position.x + 600),
          hero.position.z - (interiorNPC.root.position.z + 600));
      }
      updateProximityVoice(dt);
      updatePickups(dt, t);
      updateQuestAndFarm(dt);
      refreshChunks();
      minimapTimer -= dt;
      if (minimapTimer <= 0) { minimapTimer = 0.12; drawMinimap(); }
      saveTimer -= dt;
      if (saveTimer <= 0) { saveTimer = 6; persist(); }
    } else {
      // Title screen-er pichone duniya ghore
      camYaw += dt * 0.07;
      for (const n of npcs) updateNPC(n, dt, t);
      animateLimbs(heroParts, t * 2, 0.05, 'wave', t);
    }
    updateCamera(dt);
    updateParticles(dt);
    updateWeather(dt, t);
  }
  updateDayNight(started ? dt : dt * 0.25);
  renderer.render(scene, camera);
  fpsFrames++; fpsTime += dt;
  if (fpsTime >= 0.5) {
    $('fps-badge').textContent = 'FPS: ' + Math.round(fpsFrames / fpsTime);
    fpsFrames = 0; fpsTime = 0;
  }
}
loop();
