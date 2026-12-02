// Elementar 3D: aldeia do ar em estilo desenho animado (toon shading + contornos).
// Three.js vem de CDN via importmap (ver index.html). Sem build.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------- utilidades ----------
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const hdist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function angLerp(a, b, t) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; }

const isTouch = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window;
const HQ = !isTouch; // sombras reais só no computador

// ---------- mapa (metros; mesmo layout do protótipo 2D) ----------
const HALF = 120;
const VILLAGE = { x: -52.5, z: -52.5, r: 24.75 };
const PLATEAU_H = 7;
const PEN = { x: -33.75, z: -72, w: 15, d: 11.25 }; // cercado, entrada no lado oeste (virado pra aldeia)
const SPAWN = { x: VILLAGE.x, z: VILLAGE.z + 5 };
const LAKES = [
  { x: 41.25, z: -3.75, r: 20.25 },
  { x: -22.5, z: 56.25, r: 14.25 },
  { x: 82.5, z: -75, r: 11.25 },
];
const HUTS = [
  { x: -63, z: -63, r: 2.9, roof: 0xe0703f },
  { x: -42, z: -62.25, r: 2.6, roof: 0xd8613b },
  { x: -67.5, z: -44.25, r: 2.8, roof: 0xe58a3c },
  { x: -38.25, z: -41.25, r: 3.0, roof: 0xe0703f },
  { x: -52.5, z: -33.75, r: 2.5, roof: 0xcc5a36 },
];
const WIND_STONE = { x: VILLAGE.x, z: VILLAGE.z - 3 };
const WINDMILL = { x: -54.5, z: -71 };
const GOAT_HOMES = [{ x: 13.5, z: -88.5 }, { x: -88.5, z: 9 }, { x: 9, z: -36 }];
const WATER_Y = 0.1;

function baseH(x, z) {
  return 2.8 + 1.8 * Math.sin(x * 0.045 + 0.4) * Math.cos(z * 0.05 - 0.3)
    + 1.0 * Math.sin(x * 0.11 + 1.3) * Math.sin(z * 0.09 + 0.7)
    + 0.35 * Math.sin(x * 0.27 + z * 0.21) + 0.25 * Math.cos(x * 0.19 - z * 0.33);
}
function plateauF(x, z) {
  const dv = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
  let p = smooth(VILLAGE.r + 14, VILLAGE.r - 1, dv);
  const px = Math.max(PEN.x - x, 0, x - (PEN.x + PEN.w)), pz = Math.max(PEN.z - z, 0, z - (PEN.z + PEN.d));
  return Math.max(p, smooth(10, 1, Math.hypot(px, pz)));
}
function heightAt(x, z) {
  let h = baseH(x, z);
  const e = Math.max(Math.abs(x), Math.abs(z));
  if (e > 94) h += (e - 94) * 1.3 + Math.sin(x * 0.3) * Math.cos(z * 0.25) * (e - 94) * 0.15;
  const p = plateauF(x, z);
  if (p > 0) h = lerp(h, PLATEAU_H + 0.15 * Math.sin(x * 0.3) * Math.cos(z * 0.3), p);
  for (const l of LAKES) {
    const t = smooth(l.r + 7, l.r - 3, Math.hypot(x - l.x, z - l.z));
    if (t > 0) h = lerp(h, -2.2, t);
  }
  return h;
}
function inVillage(p, pad = 0) { return Math.hypot(p.x - VILLAGE.x, p.z - VILLAGE.z) < VILLAGE.r + pad; }
function inPenArea(x, z, pad) { return x > PEN.x - pad && x < PEN.x + PEN.w + pad && z > PEN.z - pad && z < PEN.z + PEN.d + pad; }
function inLake(x, z, pad) { return LAKES.some((l) => Math.hypot(x - l.x, z - l.z) < l.r + pad); }

// ---------- renderização ----------
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouch ? 1.5 : 2));
renderer.shadowMap.enabled = HQ;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 320);
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  camera.aspect = w / h;
  camera.fov = w < h ? 72 : 60;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// toon: 3 faixas de luz, bem marcadas
const gradient = new THREE.DataTexture(new Uint8Array([95, 170, 255]), 3, 1, THREE.RedFormat);
gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
gradient.needsUpdate = true;
const toonCache = new Map();
function toon(color, extra) {
  const key = color + (extra ? JSON.stringify(extra) : '');
  if (!toonCache.has(key)) toonCache.set(key, new THREE.MeshToonMaterial({ color, gradientMap: gradient, ...(extra || {}) }));
  return toonCache.get(key);
}
// contorno estilo desenho: casca invertida, empurrada ao longo da normal
const outlineCache = new Map();
function outlineMat(t) {
  if (!outlineCache.has(t)) {
    const m = new THREE.MeshBasicMaterial({ color: 0x1d1a2b, side: THREE.BackSide });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += normal * ${t.toFixed(4)};`);
    };
    m.customProgramCacheKey = () => 'outline' + t;
    outlineCache.set(t, m);
  }
  return outlineCache.get(t);
}
const olGeoCache = new WeakMap();
function olGeo(geo) {
  if (!olGeoCache.has(geo)) {
    const g = geo.clone();
    g.deleteAttribute('normal'); if (g.attributes.uv) g.deleteAttribute('uv');
    const m = mergeVertices(g, 1e-3);
    m.computeVertexNormals();
    olGeoCache.set(geo, m);
  }
  return olGeoCache.get(geo);
}
function part(geo, color, ol = 0.035, extra) {
  const mesh = new THREE.Mesh(geo, color instanceof THREE.Material ? color : toon(color, extra));
  mesh.castShadow = HQ;
  if (ol > 0) mesh.add(new THREE.Mesh(olGeo(geo), outlineMat(ol)));
  return mesh;
}
function instanced(geo, color, list, ol = 0, shadow = true) {
  const mat = color instanceof THREE.Material ? color : toon(color);
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  list.forEach((t, i) => {
    e.set(t.rx || 0, t.ry || 0, t.rz || 0); q.setFromEuler(e);
    s.set(t.sx ?? t.s ?? 1, t.sy ?? t.s ?? 1, t.sz ?? t.s ?? 1);
    p.set(t.x, t.y, t.z);
    m.compose(p, q, s); mesh.setMatrixAt(i, m);
  });
  mesh.castShadow = HQ && shadow; mesh.receiveShadow = false;
  scene.add(mesh);
  let outline = null;
  if (ol > 0) {
    outline = new THREE.InstancedMesh(olGeo(geo), outlineMat(ol), list.length);
    outline.instanceMatrix = mesh.instanceMatrix;
    scene.add(outline);
  }
  mesh.computeBoundingSphere();
  if (outline) outline.computeBoundingSphere();
  return { mesh, outline };
}

// ---------- luz e céu ----------
const hemi = new THREE.HemisphereLight(0xdff4ff, 0x6f8f4a, 1.3);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff3dc, 2.4);
sun.position.set(30, 50, 20);
if (HQ) {
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  const c = sun.shadow.camera; c.left = -40; c.right = 40; c.top = 40; c.bottom = -40; c.near = 1; c.far = 140;
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
}
scene.add(sun); scene.add(sun.target);
const villageLight = new THREE.PointLight(0xffb15c, 0, 60, 1.2);
villageLight.position.set(VILLAGE.x, PLATEAU_H + 6, VILLAGE.z);
scene.add(villageLight);
scene.fog = new THREE.Fog(0xc9ecff, 60, 210);

const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color(0x48a8ff) }, bottom: { value: new THREE.Color(0xc9ecff) } },
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform vec3 top; uniform vec3 bottom; varying vec3 vP;
void main(){ float t = smoothstep(-0.05, 0.55, vP.y); gl_FragColor = vec4(mix(bottom, top, t), 1.0);
#include <colorspace_fragment>
}`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 12), skyMat);
sky.renderOrder = -1;
scene.add(sky);
const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(9, 24), new THREE.MeshBasicMaterial({ color: 0xfff6c8, fog: false }));
scene.add(sunDisc);

// ---------- terreno ----------
const obstacles = []; // {x,z,r}
function buildTerrain() {
  const SEG = isTouch ? 120 : 160;
  const geo = new THREE.PlaneGeometry(HALF * 2, HALF * 2, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color(), g1 = new THREE.Color(0x86d266), g2 = new THREE.Color(0x63b552), sand = new THREE.Color(0xf1d58e),
    dirt = new THREE.Color(0xe3c27f), rock = new THREE.Color(0x9a97a8), snow = new THREE.Color(0xf4f6ff), hay = new THREE.Color(0xe8cf74),
    vgrass = new THREE.Color(0xa6dc77), under = new THREE.Color(0x3f8fb8);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const n = 0.5 + 0.5 * Math.sin(x * 0.21 + Math.sin(z * 0.13) * 2) * Math.cos(z * 0.17 - x * 0.05);
    c.copy(g1).lerp(g2, n);
    const p = plateauF(x, z);
    if (p > 0.6) {
      c.lerp(vgrass, 0.5);
      const dv = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
      if (dv < 5.5 || Math.abs(dv - 11) < 1.3) c.copy(dirt);
      // trilha da aldeia até o cercado
      const tx = x - VILLAGE.x, tz = z - VILLAGE.z;
      const along = (tx * 0.83 + tz * -0.56);
      const across = Math.abs(tx * 0.56 + tz * 0.83);
      if (along > 5 && along < 19 && across < 1.2) c.copy(dirt);
    }
    if (x > PEN.x && x < PEN.x + PEN.w && z > PEN.z && z < PEN.z + PEN.d) c.copy(hay);
    if (h < 0.9) c.copy(sand);
    if (h < -0.4) c.copy(under);
    const e = Math.max(Math.abs(x), Math.abs(z));
    if (e > 97) c.lerp(rock, smooth(97, 104, e));
    if (h > 22) c.lerp(snow, smooth(22, 26, h));
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradient }));
  mesh.receiveShadow = HQ;
  scene.add(mesh);

  // lagos
  const waterMat = new THREE.MeshToonMaterial({ color: 0x47b1e6, gradientMap: gradient, transparent: true, opacity: 0.88 });
  const shineMat = new THREE.MeshBasicMaterial({ color: 0xbff0ff, transparent: true, opacity: 0.55 });
  for (const l of LAKES) {
    const w = new THREE.Mesh(new THREE.CircleGeometry(l.r + 7, 48), waterMat);
    w.rotation.x = -Math.PI / 2; w.position.set(l.x, WATER_Y, l.z);
    scene.add(w);
    l.shines = [];
    for (let i = 0; i < 5; i++) {
      const s = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 20, 1, 0, Math.PI * 0.7), shineMat);
      s.rotation.x = -Math.PI / 2; s.position.set(l.x, WATER_Y + 0.03, l.z);
      s.userData = { a: i * 1.3, rr: l.r * (0.25 + 0.12 * i) };
      scene.add(s); l.shines.push(s);
    }
    obstacles.push({ x: l.x, z: l.z, r: l.r - 0.8, kind: 'lake' });
  }
}

// ---------- aldeia ----------
const flags = [], lanternMats = [];
let windmillBlades = null, stoneRing = null;
function buildVillage() {
  const vy = PLATEAU_H;
  // casas redondas de barro com telhado cônico
  const wallGeo = new THREE.CylinderGeometry(1, 1.06, 1, 18);
  const roofGeo = new THREE.ConeGeometry(1, 1, 18);
  const doorGeo = new THREE.BoxGeometry(0.9, 1.5, 0.3);
  const winGeo = new THREE.CircleGeometry(0.32, 12);
  for (const h of HUTS) {
    const g = new THREE.Group();
    const y = heightAt(h.x, h.z);
    g.position.set(h.x, y, h.z);
    const wall = part(wallGeo, 0xfff0d2, 0.03); wall.scale.set(h.r, 2.6, h.r); wall.position.y = 1.3;
    const roof = part(roofGeo, h.roof, 0.03); roof.scale.set(h.r * 1.32, 2.5, h.r * 1.32); roof.position.y = 2.6 + 1.25;
    const tip = part(new THREE.SphereGeometry(0.22, 10, 8), 0x7fe0e8, 0.06); tip.position.y = 5.2;
    g.add(wall, roof, tip);
    // porta virada pro centro da aldeia
    const a = Math.atan2(VILLAGE.x - h.x, VILLAGE.z - h.z);
    const door = part(doorGeo, 0x7a4a2c, 0.05);
    door.position.set(Math.sin(a) * h.r, 0.75, Math.cos(a) * h.r); door.rotation.y = a;
    g.add(door);
    for (const off of [-0.9, 0.9]) {
      const w = new THREE.Mesh(winGeo, new THREE.MeshBasicMaterial({ color: 0x2b4b5a }));
      w.position.set(Math.sin(a + off) * (h.r + 0.04), 1.6, Math.cos(a + off) * (h.r + 0.04)); w.rotation.y = a + off;
      g.add(w);
    }
    scene.add(g);
    obstacles.push({ x: h.x, z: h.z, r: h.r + 0.2, cam: h.r * 1.32, top: y + 5 });
  }
  // pedra do vento
  const stone = part(new THREE.CapsuleGeometry(0.75, 2.2, 4, 10), 0xb8c4cf, 0.05);
  stone.position.set(WIND_STONE.x, vy + 1.6, WIND_STONE.z); stone.scale.set(1, 1, 0.75);
  scene.add(stone);
  const base = part(new THREE.CylinderGeometry(1.6, 1.9, 0.5, 14), 0x8f8a9a, 0.04);
  base.position.set(WIND_STONE.x, vy + 0.2, WIND_STONE.z); scene.add(base);
  stoneRing = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xaff4fa, transparent: true, opacity: 0.8 });
  for (let i = 0; i < 3; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(1.4 + i * 0.35, 0.05, 4, 32, Math.PI * 1.2), ringMat);
    r.rotation.x = Math.PI / 2; r.rotation.z = i * 2.1; r.position.y = 0.8 + i * 0.9;
    stoneRing.add(r);
  }
  stoneRing.position.set(WIND_STONE.x, vy, WIND_STONE.z);
  scene.add(stoneRing);
  obstacles.push({ x: WIND_STONE.x, z: WIND_STONE.z, r: 1.7, cam: 1.6, top: vy + 3.6 });

  // bandeirolas em volta da aldeia
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.1, 4.2, 6);
  const flagGeo = new THREE.BufferGeometry();
  flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, -1.1, 0, 1.9, -0.55, 0, 0, 0, 0, 1.9, -0.55, 0, 0, -1.1, 0], 3));
  flagGeo.computeVertexNormals();
  const flagColors = [0x7fe0e8, 0xffffff, 0xffc94a, 0x7fe0e8, 0xff8a6b, 0xffffff, 0x7fe0e8, 0xffc94a];
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + 0.2;
    const x = VILLAGE.x + Math.cos(a) * (VILLAGE.r - 3), z = VILLAGE.z + Math.sin(a) * (VILLAGE.r - 3);
    if (inPenArea(x, z, 2) || HUTS.some((h) => Math.hypot(h.x - x, h.z - z) < h.r + 2)) continue;
    const y = heightAt(x, z);
    const pole = part(poleGeo, 0x8a5a36, 0.04); pole.position.set(x, y + 2.1, z); scene.add(pole);
    const fl = new THREE.Mesh(flagGeo, new THREE.MeshToonMaterial({ color: flagColors[i], gradientMap: gradient, side: THREE.DoubleSide }));
    fl.position.set(x, y + 4.1, z); fl.userData.ph = i;
    scene.add(fl); flags.push(fl);
    // lanterna
    const lm = new THREE.MeshToonMaterial({ color: 0xffd28a, gradientMap: gradient, emissive: 0xff9a3c, emissiveIntensity: 0 });
    lanternMats.push(lm);
    const lan = part(new THREE.SphereGeometry(0.32, 10, 8), lm, 0.04); lan.position.set(x, y + 3.0, z); lan.scale.y = 1.3; scene.add(lan);
    obstacles.push({ x, z, r: 0.25 });
  }
  // moinho de vento
  {
    const y = heightAt(WINDMILL.x, WINDMILL.z);
    const tower = part(new THREE.CylinderGeometry(1.0, 1.6, 7, 12), 0xfff0d2, 0.04);
    tower.position.set(WINDMILL.x, y + 3.5, WINDMILL.z); scene.add(tower);
    const cap = part(new THREE.ConeGeometry(1.4, 1.6, 12), 0x5b8fd6, 0.04);
    cap.position.set(WINDMILL.x, y + 7.8, WINDMILL.z); scene.add(cap);
    windmillBlades = new THREE.Group();
    const bladeGeo = new THREE.BoxGeometry(0.6, 4.2, 0.08);
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 2;
      const b = part(bladeGeo, i % 2 ? 0xffffff : 0xffd98a, 0.04); b.position.y = 2.3; arm.add(b);
      windmillBlades.add(arm);
    }
    const hub = part(new THREE.SphereGeometry(0.35, 10, 8), 0x8a5a36, 0.04); windmillBlades.add(hub);
    windmillBlades.position.set(WINDMILL.x, y + 6.6, WINDMILL.z);
    // de frente para o centro da aldeia
    windmillBlades.rotation.y = Math.atan2(VILLAGE.x - WINDMILL.x, VILLAGE.z - WINDMILL.z);
    windmillBlades.translateZ(1.3);
    scene.add(windmillBlades);
    obstacles.push({ x: WINDMILL.x, z: WINDMILL.z, r: 1.8, cam: 1.8, top: y + 8.5 });
  }
  // cercado das cabras: postes e duas travessas, com abertura no lado oeste
  const posts = [];
  const step = 1.2, mid = PEN.z + PEN.d / 2;
  for (let x = PEN.x; x <= PEN.x + PEN.w + 0.01; x += step) { posts.push({ x, z: PEN.z }); posts.push({ x, z: PEN.z + PEN.d }); }
  for (let z = PEN.z + step; z < PEN.z + PEN.d - 0.01; z += step) {
    posts.push({ x: PEN.x + PEN.w, z });
    if (Math.abs(z - mid) > 3) posts.push({ x: PEN.x, z });
  }
  const postGeo = new THREE.CylinderGeometry(0.12, 0.14, 1.4, 6);
  instanced(postGeo, 0x8a5a36, posts.map((p) => ({ x: p.x, y: heightAt(p.x, p.z) + 0.7, z: p.z })), 0.035);
  for (const p of posts) obstacles.push({ x: p.x, z: p.z, r: 0.25 });
  const rails = [];
  const railY = PLATEAU_H;
  const addRail = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    for (const hy of [0.55, 1.05]) rails.push({ x: (x1 + x2) / 2, y: railY + hy, z: (z1 + z2) / 2, sx: len, ry: -Math.atan2(z2 - z1, x2 - x1) });
  };
  addRail(PEN.x, PEN.z, PEN.x + PEN.w, PEN.z);
  addRail(PEN.x, PEN.z + PEN.d, PEN.x + PEN.w, PEN.z + PEN.d);
  addRail(PEN.x + PEN.w, PEN.z, PEN.x + PEN.w, PEN.z + PEN.d);
  addRail(PEN.x, PEN.z, PEN.x, mid - 3);
  addRail(PEN.x, mid + 3, PEN.x, PEN.z + PEN.d);
  instanced(new THREE.BoxGeometry(1, 0.12, 0.1), 0xa8743f, rails, 0.03);
  // monte de feno
  const hayB = part(new THREE.SphereGeometry(1.1, 12, 8), 0xf0d36a, 0.04);
  hayB.scale.set(1.2, 0.7, 1); hayB.position.set(PEN.x + PEN.w - 2, PLATEAU_H + 0.4, PEN.z + 2); scene.add(hayB);
}

// ---------- natureza ----------
let berryMesh = null;
const bushes = [];
function buildNature() {
  const rnd = mulberry32(20261201);
  const free = (x, z, pad) =>
    Math.abs(x) < 104 && Math.abs(z) < 104 &&
    !inVillage({ x, z }, pad + 3) && !inPenArea(x, z, pad + 3) && !inLake(x, z, pad + 2.5) &&
    Math.hypot(x - WINDMILL.x, z - WINDMILL.z) > 4;
  const near = (x, z, r) => obstacles.some((o) => Math.abs(o.x - x) < o.r + r && Math.abs(o.z - z) < o.r + r && Math.hypot(o.x - x, o.z - z) < o.r + r);

  const round = [], pine = [];
  let tries = 0;
  while (round.length + pine.length < 420 && tries++ < 20000) {
    const x = (rnd() * 2 - 1) * 112, z = (rnd() * 2 - 1) * 112;
    if (!free(x, z, 2) && !(Math.max(Math.abs(x), Math.abs(z)) >= 104 && !inLake(x, z, 3))) continue;
    if (near(x, z, 2.6)) continue;
    const s = 0.85 + rnd() * 0.5;
    const t = { x, z, y: heightAt(x, z), s, ry: rnd() * 6.28, shade: rnd() };
    if (rnd() < 0.3 || t.y > 12) pine.push(t); else round.push(t);
    obstacles.push({ x, z, r: 0.55 * s, cam: 2.1 * s, top: t.y + 5.6 * s });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.4, 2.4, 7);
  instanced(trunkGeo, 0x8a5a36, [...round, ...pine].map((t) => ({ x: t.x, y: t.y + 1.2 * t.s, z: t.z, s: t.s })), 0.05);
  const puffGeo = new THREE.SphereGeometry(1, 10, 8);
  const lower = round.filter((t) => t.shade < 0.5), upper = round.filter((t) => t.shade >= 0.5);
  instanced(puffGeo, 0x4fae4a, lower.map((t) => ({ x: t.x, y: t.y + 3.2 * t.s, z: t.z, s: 2.0 * t.s, sy: 1.7 * t.s, ry: t.ry })), 0.06);
  instanced(puffGeo, 0x5cc44f, upper.map((t) => ({ x: t.x, y: t.y + 3.2 * t.s, z: t.z, s: 2.0 * t.s, sy: 1.7 * t.s, ry: t.ry })), 0.06);
  instanced(puffGeo, 0x7bd860, round.map((t) => ({ x: t.x + 0.5 * t.s, y: t.y + 4.4 * t.s, z: t.z - 0.3 * t.s, s: 1.2 * t.s, ry: t.ry })), 0.08);
  const coneGeo = new THREE.ConeGeometry(1, 1, 9);
  instanced(coneGeo, 0x2f8f5a, pine.map((t) => ({ x: t.x, y: t.y + 3.0 * t.s, z: t.z, sx: 1.9 * t.s, sy: 2.6 * t.s, sz: 1.9 * t.s, ry: t.ry })), 0.06);
  instanced(coneGeo, 0x3aa766, pine.map((t) => ({ x: t.x, y: t.y + 4.6 * t.s, z: t.z, sx: 1.4 * t.s, sy: 2.2 * t.s, sz: 1.4 * t.s, ry: t.ry })), 0.07);

  // rochas
  const rocks = [];
  tries = 0;
  while (rocks.length < 90 && tries++ < 10000) {
    const x = (rnd() * 2 - 1) * 104, z = (rnd() * 2 - 1) * 104;
    if (!free(x, z, 1.5)) continue;
    const r = 0.9 + rnd() * 1.2;
    if (near(x, z, r + 0.8)) continue;
    rocks.push({ x, z, y: heightAt(x, z) + r * 0.3, sx: r * 1.2, sy: r * 0.85, sz: r, ry: rnd() * 6.28, rx: rnd() * 0.3 });
    obstacles.push({ x, z, r });
  }
  instanced(new THREE.DodecahedronGeometry(1, 0), 0xa9a6b8, rocks, 0.05);

  // arbustos com frutas
  for (let i = 0; i < 6; i++) {
    const a = 0.4 + i * 1.05, d = VILLAGE.r + 5;
    const x = VILLAGE.x + Math.cos(a) * d, z = VILLAGE.z + Math.sin(a) * d;
    if (!inPenArea(x, z, 2) && !near(x, z, 1.8)) bushes.push({ x, z, berries: true, regrow: 0 });
  }
  tries = 0;
  while (bushes.length < 55 && tries++ < 10000) {
    const x = (rnd() * 2 - 1) * 104, z = (rnd() * 2 - 1) * 104;
    if (!free(x, z, 0) || near(x, z, 1.8)) continue;
    bushes.push({ x, z, berries: true, regrow: 0 });
  }
  for (const b of bushes) b.y = heightAt(b.x, b.z);
  instanced(puffGeo, 0x3f9a43, bushes.map((b) => ({ x: b.x, y: b.y + 0.55, z: b.z, s: 1.0, sy: 0.75 })), 0.05);
  const berries = [];
  bushes.forEach((b, bi) => {
    for (let k = 0; k < 5; k++) {
      const a = k * 1.26 + bi, rr = 0.75;
      berries.push({ x: b.x + Math.cos(a) * rr, y: b.y + 0.55 + (k % 2 ? 0.35 : 0.05), z: b.z + Math.sin(a) * rr, s: 0.17 });
    }
  });
  berryMesh = instanced(new THREE.SphereGeometry(1, 8, 6), 0xff3d5a, berries, 0, false).mesh;
  berryMesh.userData.base = berries;

  // grama e flores (sem contorno, baratas)
  const tuft = new THREE.BufferGeometry();
  const tv = [];
  for (let k = 0; k < 3; k++) {
    const a = k * Math.PI / 3, cx = Math.cos(a) * 0.18, cz = Math.sin(a) * 0.18;
    tv.push(-cx, 0, -cz, cx, 0, cz, cx * 0.2, 0.55, cz * 0.2);
  }
  tuft.setAttribute('position', new THREE.Float32BufferAttribute(tv, 3));
  tuft.computeVertexNormals();
  const grassMat = new THREE.MeshToonMaterial({ color: 0x5fb34c, gradientMap: gradient, side: THREE.DoubleSide });
  const grass = [], flowersY = [], flowersP = [];
  const NG = isTouch ? 1800 : 3200;
  for (let i = 0; i < NG; i++) {
    const x = (rnd() * 2 - 1) * 100, z = (rnd() * 2 - 1) * 100;
    if (inLake(x, z, 2) || inPenArea(x, z, 0)) continue;
    const y = heightAt(x, z); if (y < 1) continue;
    if (rnd() < 0.82) grass.push({ x, y, z, s: 0.8 + rnd() * 0.9, ry: rnd() * 6 });
    else (rnd() < 0.5 ? flowersY : flowersP).push({ x, y: y + 0.25, z, s: 0.13 });
  }
  instanced(tuft, grassMat, grass, 0, false);
  const fGeo = new THREE.IcosahedronGeometry(1, 0);
  instanced(fGeo, new THREE.MeshBasicMaterial({ color: 0xfff08a }), flowersY, 0, false);
  instanced(fGeo, new THREE.MeshBasicMaterial({ color: 0xff9ccc }), flowersP, 0, false);
}
function setBerries(i, on) {
  const m = new THREE.Matrix4();
  for (let k = 0; k < 5; k++) {
    const b = berryMesh.userData.base[i * 5 + k];
    m.makeScale(on ? b.s : 0, on ? b.s : 0, on ? b.s : 0).setPosition(b.x, b.y, b.z);
    berryMesh.setMatrixAt(i * 5 + k, m);
  }
  berryMesh.instanceMatrix.needsUpdate = true;
}

// nuvens fofas
const clouds = [];
let cloudMesh = null;
function buildClouds() {
  const rnd = mulberry32(77);
  const puffs = [];
  for (let i = 0; i < 16; i++) {
    const c = { x: (rnd() * 2 - 1) * 160, z: (rnd() * 2 - 1) * 160, y: 42 + rnd() * 18, sp: 1.2 + rnd() * 1.5, puffs: [] };
    const n = 4 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) c.puffs.push({ dx: (k - n / 2) * 3.2 + rnd(), dy: rnd() * 1.5, dz: (rnd() - 0.5) * 3, s: 2.6 + rnd() * 2.2 });
    clouds.push(c); puffs.push(...c.puffs);
  }
  cloudMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: gradient, emissive: 0x8899aa, emissiveIntensity: 0.4 }), puffs.length);
  cloudMesh.frustumCulled = false;
  scene.add(cloudMesh);
}
function updateClouds(dt) {
  const m = new THREE.Matrix4();
  let i = 0;
  for (const c of clouds) {
    c.x += c.sp * dt; if (c.x > 170) c.x = -170;
    for (const p of c.puffs) { m.makeScale(p.s, p.s * 0.7, p.s).setPosition(c.x + p.dx, c.y + p.dy, c.z + p.dz); cloudMesh.setMatrixAt(i++, m); }
  }
  cloudMesh.instanceMatrix.needsUpdate = true;
}

// ---------- colisão ----------
const CELL = 15;
let grid = new Map();
function buildGrid() {
  grid = new Map();
  for (const o of obstacles) {
    const x0 = Math.floor((o.x - o.r) / CELL), x1 = Math.floor((o.x + o.r) / CELL);
    const z0 = Math.floor((o.z - o.r) / CELL), z1 = Math.floor((o.z + o.r) / CELL);
    for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
      const k = gx + ',' + gz;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(o);
    }
  }
}
function nearby(x, z) {
  const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL);
  const out = [];
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const c = grid.get(gx + dx + ',' + (gz + dz));
    if (c) for (const o of c) out.push(o);
  }
  return out;
}
function collide(e, lim = 110) {
  for (const o of nearby(e.x, e.z)) {
    // copas das árvores não bloqueiam quem está voando alto
    if (e.y !== undefined && o.kind !== 'lake' && e.y > heightAt(o.x, o.z) + 4.5) continue;
    const dx = e.x - o.x, dz = e.z - o.z, d = Math.hypot(dx, dz), m = e.r + o.r;
    if (d < m && d > 0.0001) { const p = (m - d) / d; e.x += dx * p; e.z += dz * p; }
  }
  e.x = clamp(e.x, -lim, lim); e.z = clamp(e.z, -lim, lim);
}
function blocked(x, z, r) {
  if (Math.abs(x) > 104 || Math.abs(z) > 104) return true;
  return nearby(x, z).some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 0.4);
}

// ---------- personagens ----------
const SKIN = 0xf2c29b;
function makeHuman(o) {
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  const legGeo = new THREE.CapsuleGeometry(0.13, 0.45, 3, 8);
  const legs = [];
  for (const sx of [-0.15, 0.15]) {
    const hip = new THREE.Group(); hip.position.set(sx, 0.8, 0);
    const leg = part(legGeo, o.pants, 0.03); leg.position.y = -0.38; hip.add(leg);
    const foot = part(new THREE.SphereGeometry(0.15, 8, 6), 0x6b4a32, 0.03); foot.scale.set(1, 0.6, 1.4); foot.position.set(0, -0.72, 0.05); hip.add(foot);
    body.add(hip); legs.push(hip);
  }
  const torso = part(new THREE.CylinderGeometry(0.3, 0.42, 0.75, 12), o.robe, 0.035);
  torso.position.y = 1.15; body.add(torso);
  const belt = part(new THREE.TorusGeometry(0.36, 0.06, 6, 16), o.belt || 0x6b4a32, 0.02);
  belt.rotation.x = Math.PI / 2; belt.position.y = 0.98; body.add(belt);
  const arms = [];
  for (const sx of [-0.4, 0.4]) {
    const sh = new THREE.Group(); sh.position.set(sx, 1.42, 0);
    const arm = part(new THREE.CapsuleGeometry(0.1, 0.42, 3, 8), o.sleeve || o.robe, 0.03); arm.position.y = -0.3; sh.add(arm);
    const hand = part(new THREE.SphereGeometry(0.12, 8, 6), SKIN, 0.03); hand.position.y = -0.6; sh.add(hand);
    sh.rotation.z = sx < 0 ? -0.12 : 0.12;
    body.add(sh); arms.push(sh);
  }
  const head = new THREE.Group(); head.position.y = 1.85; body.add(head);
  const skull = part(new THREE.SphereGeometry(0.34, 16, 12), SKIN, 0.035); head.add(skull);
  const eyeGeo = new THREE.SphereGeometry(0.055, 8, 6);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1d1a2b });
  for (const sx of [-0.12, 0.12]) {
    const e = new THREE.Mesh(eyeGeo, eyeMat); e.position.set(sx, 0.03, 0.31); e.scale.y = 1.5; head.add(e);
  }
  const hairMat = o.hair;
  const hair = part(new THREE.SphereGeometry(0.36, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat, 0.03);
  hair.position.y = 0.04; hair.rotation.x = -0.25; head.add(hair);
  if (o.ponytail) {
    const pt = part(new THREE.CapsuleGeometry(0.1, 0.35, 3, 8), hairMat, 0.03);
    pt.position.set(0, -0.02, -0.4); pt.rotation.x = 0.7; head.add(pt);
  }
  if (o.bun) { const bun = part(new THREE.SphereGeometry(0.17, 10, 8), hairMat, 0.03); bun.position.set(0, 0.36, -0.12); head.add(bun); }
  if (o.beard) { const b = part(new THREE.SphereGeometry(0.2, 10, 8), o.beard, 0.03); b.scale.set(1.2, 0.9, 0.7); b.position.set(0, -0.24, 0.2); head.add(b); }
  if (o.hat) {
    const hat = part(new THREE.ConeGeometry(0.75, 0.42, 16), 0xe7c66b, 0.03); hat.position.y = 0.38; head.add(hat);
  }
  let scarf = null;
  if (o.scarf) {
    const ring = part(new THREE.TorusGeometry(0.27, 0.09, 6, 14), o.scarf, 0.025);
    ring.rotation.x = Math.PI / 2; ring.position.y = 1.55; body.add(ring);
    scarf = new THREE.Group(); scarf.position.set(0.12, 1.55, -0.22); body.add(scarf);
    const tail = part(new THREE.BoxGeometry(0.2, 0.06, 0.75), o.scarf, 0.02); tail.position.z = -0.35; scarf.add(tail);
  }
  // sombra simples (no celular, que não tem sombra real)
  if (!HQ) g.add(blobShadow(0.6));
  return { g, body, legs, arms, head, scarf, walk: 0 };
}
const blobGeo = new THREE.CircleGeometry(1, 16);
const blobMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false });
function blobShadow(r) { const b = new THREE.Mesh(blobGeo, blobMat); b.rotation.x = -Math.PI / 2; b.position.y = 0.04; b.scale.setScalar(r); return b; }
function animateHuman(h, speed, dt, air) {
  h.walk += dt * speed * 1.9;
  const amp = Math.min(speed / 7, 1) * 0.75;
  const s = Math.sin(h.walk);
  if (air) {
    h.legs[0].rotation.x = lerp(h.legs[0].rotation.x, -0.6, 0.2); h.legs[1].rotation.x = lerp(h.legs[1].rotation.x, 0.3, 0.2);
  } else {
    h.legs[0].rotation.x = s * amp; h.legs[1].rotation.x = -s * amp;
  }
  if (!h.casting) { h.arms[0].rotation.x = -s * amp * 0.8; h.arms[1].rotation.x = s * amp * 0.8; }
  h.body.position.y = air ? 0 : Math.abs(Math.cos(h.walk)) * 0.06 * amp;
  if (h.scarf) h.scarf.rotation.x = -0.2 - Math.min(speed / 7, 1.3) * 0.7 + Math.sin(performance.now() / 120) * 0.12;
}

// ---------- estado ----------
const SAVE_KEY = 'elementar-3d-save-v1';
const DAY_LEN = 300;
const NPCS = [
  { id: 'nuvara', name: 'Mestra Nuvara', x: VILLAGE.x - 3.5, z: VILLAGE.z - 1.5, look: { robe: 0x8f7ad1, pants: 0x6a5aa8, hair: 0xf2f2f7, bun: true, belt: 0xffc94a } },
  { id: 'bento', name: 'Seu Bento', x: PEN.x - 3.75, z: PEN.z + PEN.d / 2 + 3.75, look: { robe: 0xa27b4f, pants: 0x6b5236, hair: 0x5a3b26, hat: true, beard: 0x8a8a8a } },
];
let S;
function freshState() {
  return {
    p: { x: SPAWN.x, z: SPAWN.z, hp: 100, st: 100, hu: 100, yaw: Math.PI },
    camYaw: 0, time: 0.3, day: 1,
    main: 0, kills: 0, side: 0, gustLevel: 0,
    goats: GOAT_HOMES.map((g) => ({ x: g.x, z: g.z, following: false, secured: false })),
    bushes: null,
  };
}
const player = {
  x: 0, y: 0, z: 0, r: 0.45, vy: 0, kx: 0, kz: 0, mvx: 0, mvz: 0, yaw: 0, grounded: true, airJump: 1,
  inv: 0, cd: 0, dash: 0, dashCd: 0, dx: 0, dz: 1, spinCd: 0, cast: 0, gliding: false,
};
let hero = null;
const npcObjs = [];
let enemies = [], goats = [];
let running = false, paused = false, dialog = null, spawnT = 0, saveT = 0;

// ---------- efeitos ----------
class Pool {
  constructor(geo, mat, n) {
    this.mesh = new THREE.InstancedMesh(geo, mat, n);
    this.mesh.frustumCulled = false;
    this.items = Array.from({ length: n }, () => ({ life: 0 }));
    this.i = 0; this.m = new THREE.Matrix4();
    for (let k = 0; k < n; k++) this.mesh.setMatrixAt(k, this.m.makeScale(0, 0, 0));
    scene.add(this.mesh);
  }
  spawn(x, y, z, vx, vy, vz, life, size, drag = 0, grav = 0) {
    const p = this.items[this.i]; this.i = (this.i + 1) % this.items.length;
    Object.assign(p, { x, y, z, vx, vy, vz, life, max: life, size, drag, grav });
  }
  update(dt) {
    const m = this.m;
    this.items.forEach((p, k) => {
      if (p.life <= 0) { if (p.max) { this.mesh.setMatrixAt(k, m.makeScale(0, 0, 0)); p.max = 0; } return; }
      p.life -= dt;
      p.vy -= p.grav * dt;
      const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const s = Math.max(0, p.size * Math.min(1, (p.life / p.max) * 1.6));
      this.mesh.setMatrixAt(k, m.makeScale(s, s, s).setPosition(p.x, p.y, p.z));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
let windP, smokeP, berryP;
const arcs = [];
let tornado = null, tornadoT = 0;
function buildFx() {
  windP = new Pool(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }), 260);
  smokeP = new Pool(new THREE.IcosahedronGeometry(1, 1), toon(0x4a4560), 180);
  berryP = new Pool(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xff5470 }), 40);
  const arcGeo = new THREE.TorusGeometry(1, 0.07, 4, 22, Math.PI * 0.75);
  arcGeo.rotateZ(Math.PI / 2 - Math.PI * 0.375);
  arcGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(arcGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    m.visible = false; m.userData = { t: 0, life: 0 };
    scene.add(m); arcs.push(m);
  }
  tornado = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.5 + i * 0.22, 0.05, 4, 28, Math.PI * 1.5),
      new THREE.MeshBasicMaterial({ color: i % 2 ? 0xdff8ff : 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    r.rotation.x = Math.PI / 2; r.position.y = 0.2 + i * 0.5; r.userData.k = i;
    tornado.add(r);
  }
  tornado.visible = false;
  scene.add(tornado);
}
function spawnArc(x, y, z, dx, dz, delay, roll, dist) {
  const a = arcs.find((m) => !m.visible) || arcs[0];
  a.visible = true;
  a.userData = { t: -delay, life: 0.45, x, y, z, dx, dz, roll, dist };
  a.rotation.set(0, Math.atan2(dx, dz), roll);
  a.position.set(x, y, z); a.scale.setScalar(0.01);
}
function updateFx(dt) {
  windP.update(dt); smokeP.update(dt); berryP.update(dt);
  for (const a of arcs) {
    if (!a.visible) continue;
    const u = a.userData; u.t += dt;
    if (u.t < 0) { a.material.opacity = 0; continue; }
    const k = u.t / u.life;
    if (k >= 1) { a.visible = false; continue; }
    const dist = u.dist || 13;
    a.position.set(u.x + u.dx * dist * k * 0.85, u.y, u.z + u.dz * dist * k * 0.85);
    a.scale.setScalar(0.8 + k * 2.6);
    a.material.opacity = 0.9 * (1 - k);
  }
  if (tornado.visible) {
    tornadoT += dt;
    const k = tornadoT / 0.7;
    if (k >= 1) tornado.visible = false;
    tornado.position.set(player.x, player.y, player.z);
    tornado.children.forEach((r) => {
      r.rotation.z += dt * (10 + r.userData.k * 2);
      r.scale.setScalar(1 + k * 6);
      r.material.opacity = 0.85 * (1 - k);
    });
  }
}

// marcadores de "!" sobre quem tem algo para dizer
function makeBang() {
  const g = new THREE.Group();
  const m = toon(0xffd23f, { emissive: 0xffb000, emissiveIntensity: 0.6 });
  const bar = part(new THREE.CapsuleGeometry(0.11, 0.38, 3, 8), m, 0.04); bar.position.y = 0.35;
  const dot = part(new THREE.SphereGeometry(0.12, 8, 6), m, 0.04); dot.position.y = -0.1;
  g.add(bar, dot); g.visible = false;
  scene.add(g); return g;
}
let objMarker = null;

// ---------- inimigos: Fumarentos ----------
const puffGeoE = new THREE.SphereGeometry(1, 12, 10);
const eyeGeoE = new THREE.SphereGeometry(0.11, 8, 6);
const eyeMatE = new THREE.MeshBasicMaterial({ color: 0xffd04a });
function makeEnemy(x, z) {
  const g = new THREE.Group();
  const mat = new THREE.MeshToonMaterial({ color: 0x5a5470, gradientMap: gradient, emissive: 0xffffff, emissiveIntensity: 0 });
  const core = part(puffGeoE, mat, 0.06); core.scale.setScalar(0.75); g.add(core);
  const puffs = [];
  for (let i = 0; i < 4; i++) {
    const p = part(puffGeoE, mat, 0.08); p.scale.setScalar(0.38 + (i % 2) * 0.1);
    g.add(p); puffs.push(p);
  }
  const tail = part(puffGeoE, mat, 0.08); tail.scale.setScalar(0.35); tail.position.set(0, -0.7, -0.25); g.add(tail);
  for (const sx of [-0.25, 0.25]) {
    const e = new THREE.Mesh(eyeGeoE, eyeMatE); e.position.set(sx, 0.12, 0.68); e.scale.set(1.2, 0.7, 0.6); g.add(e);
  }
  if (!HQ) { const b = blobShadow(0.7); b.userData.blob = true; g.add(b); }
  scene.add(g);
  const y = heightAt(x, z) + 1.3;
  return { g, mat, puffs, x, y, z, r: 0.8, hp: 3, kx: 0, kz: 0, lift: 0, hit: 0, dx: 0, dz: 0, t: Math.random() * 3, phase: Math.random() * 10 };
}
function spawnEnemyNear(cx, cz, rmin, rmax) {
  for (let i = 0; i < 30; i++) {
    const a = Math.random() * Math.PI * 2, d = rmin + Math.random() * (rmax - rmin);
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (!blocked(x, z, 0.8) && !inVillage({ x, z }, 6) && !inLake(x, z, 1)) { enemies.push(makeEnemy(x, z)); return true; }
  }
  return false;
}
function spawnEnemy() { return spawnEnemyNear(player.x, player.z, 38, 70); }
function removeEnemy(e) { scene.remove(e.g); e.mat.dispose(); }
function dayF() { return smooth(-0.25, 0.35, Math.cos((S.time - 0.5) * Math.PI * 2)); }
function isNight() { return dayF() < 0.35; }

// ---------- cabras ----------
function makeGoat() {
  const g = new THREE.Group();
  const body = part(new THREE.CapsuleGeometry(0.38, 0.6, 4, 10), 0xfaf7ee, 0.035);
  body.rotation.x = Math.PI / 2; body.position.y = 0.85; g.add(body);
  const head = new THREE.Group(); head.position.set(0, 1.25, 0.6); g.add(head);
  const hd = part(new THREE.SphereGeometry(0.27, 12, 10), 0xfaf7ee, 0.035); hd.scale.set(0.9, 1, 1.25); head.add(hd);
  for (const sx of [-0.12, 0.12]) {
    const horn = part(new THREE.ConeGeometry(0.06, 0.32, 6), 0x9b8f7a, 0.025); horn.position.set(sx, 0.28, -0.08); horn.rotation.x = -0.5; head.add(horn);
    const eye = new THREE.Mesh(eyeGeoE, new THREE.MeshBasicMaterial({ color: 0x1d1a2b })); eye.scale.setScalar(0.5); eye.position.set(sx * 1.4, 0.06, 0.26); head.add(eye);
  }
  const beard = part(new THREE.ConeGeometry(0.07, 0.2, 6), 0xd8d2c2, 0.02); beard.position.set(0, -0.3, 0.18); beard.rotation.x = Math.PI; head.add(beard);
  const legs = [];
  const legGeo = new THREE.CylinderGeometry(0.07, 0.06, 0.6, 6);
  for (const [lx, lz] of [[-0.2, 0.35], [0.2, 0.35], [-0.2, -0.35], [0.2, -0.35]]) {
    const hip = new THREE.Group(); hip.position.set(lx, 0.62, lz);
    const l = part(legGeo, 0xe8e2d2, 0.02); l.position.y = -0.3; hip.add(l);
    g.add(hip); legs.push(hip);
  }
  const bell = part(new THREE.SphereGeometry(0.09, 8, 6), 0xffc94a, 0.02); bell.position.set(0, 0.95, 0.78); g.add(bell);
  if (!HQ) g.add(blobShadow(0.6));
  scene.add(g);
  return { g, legs, head };
}

// ---------- entrada ----------
const keys = {};
let cam = { yaw: Math.PI, pitch: 0.38, dist: isTouch ? 8.5 : 7.5 };
let pointerLocked = false;
let jumpHeld = false;

window.addEventListener('keydown', (e) => {
  if (e.repeat && (e.code === 'Space' || e.code === 'KeyE')) { if (e.code === 'Space') e.preventDefault(); return; }
  keys[e.code] = true;
  if (!running) return;
  if (e.code === 'Escape' || e.code === 'KeyP') { togglePause(); return; }
  if (paused) return;
  if (e.code === 'KeyE' || e.code === 'Enter') { e.preventDefault(); actionPressed(); return; }
  if (dialog) { if (e.code === 'Space') { e.preventDefault(); advanceDialog(); } return; }
  if (e.code === 'Space') { e.preventDefault(); jumpHeld = true; jump(); }
  if (e.code === 'KeyJ' || e.code === 'KeyF') gust();
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') dash();
  if (e.code === 'KeyQ') spin();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'Space') jumpHeld = false; });

// mouse: clique trava o cursor e controla a câmera; com o cursor travado, clique = Rajada
let dragging = false, lastMX = 0, lastMY = 0;
canvas.addEventListener('mousedown', (e) => {
  if (!running || isTouch || paused) return;
  if (dialog) { advanceDialog(); return; }
  if (!pointerLocked) {
    if (canvas.requestPointerLock) {
      try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (err) { /* sem pointer lock */ }
    }
    dragging = true; lastMX = e.clientX; lastMY = e.clientY;
    return;
  }
  if (e.button === 0) gust(true);
  else if (e.button === 2) dash();
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('mouseup', () => { dragging = false; });
window.addEventListener('mousemove', (e) => {
  if (!running || paused) return;
  if (pointerLocked) { cam.yaw -= e.movementX * 0.0026; cam.pitch += e.movementY * 0.0022; }
  else if (dragging) { cam.yaw -= (e.clientX - lastMX) * 0.005; cam.pitch += (e.clientY - lastMY) * 0.004; lastMX = e.clientX; lastMY = e.clientY; }
  cam.pitch = clamp(cam.pitch, -0.25, 1.15);
});
window.addEventListener('wheel', (e) => { if (running) cam.dist = clamp(cam.dist + e.deltaY * 0.006, 4, 14); }, { passive: true });
document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === canvas;
  $('crosshair').classList.toggle('hidden', !pointerLocked);
  if (!pointerLocked && running && !paused && !dialog) togglePause();
});

// toque: joystick dinâmico à esquerda, arrastar à direita gira a câmera
const joy = { id: null, ox: 0, oy: 0, x: 0, y: 0, active: false };
const look = { id: null, x: 0, y: 0 };
canvas.addEventListener('touchstart', (e) => {
  if (!running) return;
  e.preventDefault();
  if (dialog) { advanceDialog(); return; }
  for (const t of e.changedTouches) {
    if (joy.id === null && t.clientX < window.innerWidth * 0.45) {
      Object.assign(joy, { id: t.identifier, ox: t.clientX, oy: t.clientY, x: 0, y: 0, active: true });
      const j = $('joy'); j.style.left = t.clientX + 'px'; j.style.top = t.clientY + 'px'; j.classList.remove('hidden');
      $('joy-knob').style.transform = '';
    } else if (look.id === null) {
      Object.assign(look, { id: t.identifier, x: t.clientX, y: t.clientY });
    }
  }
}, { passive: false });
canvas.addEventListener('touchmove', (e) => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === joy.id) {
      let dx = t.clientX - joy.ox, dy = t.clientY - joy.oy;
      const d = Math.hypot(dx, dy), max = 55;
      if (d > max) { dx *= max / d; dy *= max / d; }
      joy.x = dx / max; joy.y = dy / max;
      $('joy-knob').style.transform = `translate(${dx}px, ${dy}px)`;
    } else if (t.identifier === look.id) {
      cam.yaw -= (t.clientX - look.x) * 0.008;
      cam.pitch = clamp(cam.pitch + (t.clientY - look.y) * 0.006, -0.25, 1.15);
      look.x = t.clientX; look.y = t.clientY;
    }
  }
}, { passive: false });
const endTouch = (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === joy.id) { Object.assign(joy, { id: null, x: 0, y: 0, active: false }); $('joy').classList.add('hidden'); }
    if (t.identifier === look.id) look.id = null;
  }
};
canvas.addEventListener('touchend', endTouch);
canvas.addEventListener('touchcancel', endTouch);

function bindBtn(id, down, up) {
  const el = $(id);
  el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); down(); }, { passive: false });
  if (up) { el.addEventListener('touchend', (e) => { e.preventDefault(); up(); }, { passive: false }); el.addEventListener('touchcancel', () => up()); }
  el.addEventListener('click', (e) => { e.stopPropagation(); if (!isTouch) down(); });
}
bindBtn('btn-gust', () => { if (dialog) advanceDialog(); else gust(); });
bindBtn('btn-jump', () => { if (dialog) { advanceDialog(); return; } jumpHeld = true; jump(); }, () => { jumpHeld = false; });
bindBtn('btn-dash', () => { if (!dialog) dash(); });
bindBtn('btn-spin', () => { if (!dialog) spin(); });
bindBtn('btn-action', () => actionPressed());
bindBtn('btn-pause', () => togglePause());
$('dialog').addEventListener('click', () => advanceDialog());
$('dialog').addEventListener('touchstart', (e) => { e.preventDefault(); advanceDialog(); }, { passive: false });

function togglePause() {
  if (!running) return;
  paused = !paused;
  $('pause').classList.toggle('hidden', !paused);
  if (paused) { save(); if (pointerLocked) document.exitPointerLock(); }
}

// ---------- habilidades de ar ----------
function gustStats() {
  return S.gustLevel >= 2 ? { range: 16, cost: 16, half: 0.75, push: 30 } : { range: 12, cost: 24, half: 0.62, push: 24 };
}
function canBend() {
  if (S.gustLevel === 0) { toast('Você ainda não sabe dobrar o ar. Fale com a Mestra Nuvara.'); return false; }
  return true;
}
function aimDir(useCamera) {
  let dx, dz;
  if (useCamera) { dx = -Math.sin(cam.yaw); dz = -Math.cos(cam.yaw); }
  else { dx = Math.sin(player.yaw); dz = Math.cos(player.yaw); }
  // mira assistida: puxa para o Fumarento mais próximo dentro de um cone largo
  let best = null, bs = 0;
  for (const e of enemies) {
    const vx = e.x - player.x, vz = e.z - player.z, d = Math.hypot(vx, vz);
    if (d > 15 || d < 0.01) continue;
    const dot = (vx * dx + vz * dz) / d;
    const score = dot - d / 40;
    if (dot > 0.6 && score > bs) { bs = score; best = { x: vx / d, z: vz / d }; }
  }
  if (best && !useCamera) { dx = best.x; dz = best.z; }
  return { dx, dz };
}
function gust(useCamera) {
  if (paused || dialog || !canBend()) return;
  const g = gustStats();
  if (player.cd > 0) return;
  if (S.p.st < g.cost) { toast('Sem fôlego! Espere recuperar.'); return; }
  const { dx, dz } = aimDir(useCamera);
  player.yaw = Math.atan2(dx, dz);
  S.p.st -= g.cost; player.cd = 0.4; player.cast = 0.3;

  for (const e of enemies) {
    const vx = e.x - player.x, vz = e.z - player.z, d = Math.hypot(vx, vz);
    if (d > g.range + e.r || Math.abs(e.y - (player.y + 1)) > 4) continue;
    const ang = Math.acos(clamp((vx * dx + vz * dz) / (d || 1), -1, 1));
    if (d > 2 && ang > g.half) continue;
    hurtEnemy(e, 1, dx * g.push, dz * g.push, 4);
  }
  killDead();
  for (const gt of goats) {
    if (gt.secured) continue;
    const vx = gt.x - player.x, vz = gt.z - player.z, d = Math.hypot(vx, vz);
    if (d < g.range && Math.acos(clamp((vx * dx + vz * dz) / (d || 1), -1, 1)) < g.half) { gt.kx += dx * 14; gt.kz += dz * 14; }
  }
  const y = player.y + 1.2;
  for (let i = 0; i < 3; i++) {
    spawnArc(player.x + dx * 0.8, y + (i - 1) * 0.35, player.z + dz * 0.8, dx, dz, i * 0.06, (i - 1) * 0.35, g.range);
  }
  for (let i = 0; i < 28; i++) {
    const a = Math.atan2(dx, dz) + (Math.random() - 0.5) * g.half * 1.6;
    const sp = 18 + Math.random() * 18;
    windP.spawn(player.x + dx, y + (Math.random() - 0.5) * 0.8, player.z + dz, Math.sin(a) * sp, (Math.random() - 0.3) * 2, Math.cos(a) * sp, g.range / sp, 0.09 + Math.random() * 0.07, 1.5);
  }
  updateHud();
}
function hurtEnemy(e, dmg, kx, kz, lift) {
  e.hp -= dmg; e.hit = 0.18;
  e.kx += kx; e.kz += kz; e.lift += lift;
  floater(e.x, e.y + 1.2, e.z, '-' + dmg, '#dff7f9');
}
function killDead() {
  const dead = enemies.filter((e) => e.hp <= 0);
  for (const e of dead) {
    for (let i = 0; i < 22; i++) smokeP.spawn(e.x, e.y, e.z, (Math.random() - 0.5) * 9, Math.random() * 5, (Math.random() - 0.5) * 9, 0.9, 0.25 + Math.random() * 0.3, 2.5, -1.5);
    removeEnemy(e);
    if (S.main === 1) {
      S.kills++;
      if (S.kills >= 3) { S.main = 2; toast('Fumarentos expulsos! Volte à Mestra Nuvara.'); }
      else toast(`Fumarento dissipado (${S.kills}/3)`);
    }
  }
  enemies = enemies.filter((e) => e.hp > 0);
}
function jump() {
  if (paused || dialog) return;
  if (player.grounded) { player.vy = 9.5; player.grounded = false; return; }
  if (S.gustLevel >= 1 && player.airJump > 0 && S.p.st >= 12) {
    // Salto do Vento: um segundo pulo no ar, empurrado por uma lufada para baixo
    player.airJump = 0; player.vy = 11; S.p.st -= 12;
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * Math.PI * 2;
      windP.spawn(player.x, player.y, player.z, Math.cos(a) * 7, -2, Math.sin(a) * 7, 0.45, 0.1, 2);
    }
    updateHud();
  }
}
function dash() {
  if (paused || dialog || !canBend()) return;
  if (player.dashCd > 0) return;
  if (S.p.st < 14) { toast('Sem fôlego! Espere recuperar.'); return; }
  S.p.st -= 14; player.dash = 0.22; player.dashCd = 0.6; player.inv = Math.max(player.inv, 0.25);
  const m = moveInput();
  if (m.len > 0.15) { player.dx = m.x / m.len; player.dz = m.z / m.len; }
  else { player.dx = Math.sin(player.yaw); player.dz = Math.cos(player.yaw); }
  player.yaw = Math.atan2(player.dx, player.dz);
  if (!player.grounded) player.vy = Math.max(player.vy, 2);
  updateHud();
}
function spin() {
  if (paused || dialog) return;
  if (S.main < 3) { toast('A Mestra Nuvara ainda vai te ensinar o Redemoinho.'); return; }
  if (player.spinCd > 0) return;
  if (S.p.st < 40) { toast('O Redemoinho precisa de muito fôlego.'); return; }
  S.p.st -= 40; player.spinCd = 1.2; player.cast = 0.5;
  tornado.visible = true; tornadoT = 0;
  for (const e of enemies) {
    const vx = e.x - player.x, vz = e.z - player.z, d = Math.hypot(vx, vz);
    if (d > 7.5 + e.r) continue;
    hurtEnemy(e, 2, vx / (d || 1) * 26 - vz / (d || 1) * 10, vz / (d || 1) * 26 + vx / (d || 1) * 10, 9);
  }
  killDead();
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2, sp = 10 + Math.random() * 8;
    windP.spawn(player.x + Math.cos(a), player.y + Math.random() * 2.5, player.z + Math.sin(a), Math.cos(a + 1.2) * sp, 3 + Math.random() * 3, Math.sin(a + 1.2) * sp, 0.6, 0.1, 1.5);
  }
  updateHud();
}

// ---------- interação ----------
function nearestInteractable() {
  let best = null, bd = 1e9;
  const consider = (obj, d, kind, label) => { if (d < bd) { bd = d; best = { obj, kind, label }; } };
  for (const n of NPCS) { const d = hdist(player, n); if (d < 3.4) consider(n, d, 'npc', 'Falar'); }
  for (const g of goats) { const d = hdist(player, g); if (!g.secured && !g.following && d < 3 && S.side >= 1) consider(g, d, 'goat', 'Chamar'); }
  for (const b of bushes) { const d = hdist(player, b); if (b.berries && d < 2.4) consider(b, d, 'bush', 'Comer'); }
  return best;
}
function actionPressed() {
  if (paused) return;
  if (dialog) { advanceDialog(); return; }
  const it = nearestInteractable();
  if (!it) return;
  if (it.kind === 'npc') talkTo(it.obj);
  else if (it.kind === 'goat') { it.obj.following = true; toast('A cabra te segue. Leve-a até o cercado!'); }
  else if (it.kind === 'bush') {
    const b = it.obj; b.berries = false; b.regrow = 60; setBerries(bushes.indexOf(b), false);
    S.p.hu = clamp(S.p.hu + 30, 0, 100); S.p.hp = clamp(S.p.hp + 8, 0, 100);
    floater(player.x, player.y + 2.2, player.z, '+30 fome', '#e8b65a');
    for (let i = 0; i < 10; i++) berryP.spawn(b.x, b.y + 0.8, b.z, (Math.random() - 0.5) * 3, 3 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.6, 0.12, 0, 12);
    updateHud();
  }
}

function talkTo(n) {
  // vira um para o outro
  const npc = npcObjs.find((o) => o.def === n);
  if (npc) npc.h.g.rotation.y = Math.atan2(player.x - n.x, player.z - n.z);
  player.yaw = Math.atan2(n.x - player.x, n.z - player.z);
  if (n.id === 'nuvara') {
    if (S.main === 0) {
      say(n.name, [
        'Ari! Até que enfim acordou. Os ventos estão estranhos hoje.',
        'Uma névoa cinzenta desceu do leste. Dela saem os Fumarentos, espíritos de fumaça que sufocam tudo o que respira.',
        'Nosso povo, o Povo do Sopro, não foge. Está na hora da sua primeira lição: a Rajada.',
        'Encha o peito e empurre o ar com o corpo inteiro. Cada golpe gasta fôlego, então respire entre um e outro.',
        'E não se esqueça: o ar também te leva. Pule e, ainda no alto, sopre para baixo. É o Salto do Vento. Segure o pulo para planar.',
        'Expulse três Fumarentos dos arredores. Dentro da aldeia eles não entram: o vento daqui os repele.',
      ], () => { S.main = 1; S.gustLevel = Math.max(S.gustLevel, 1); toast(isTouch ? 'Novas habilidades: Rajada, Impulso e Salto do Vento' : 'Novas habilidades: Rajada (clique/J), Impulso (Shift) e Salto do Vento (Espaço no ar)'); updateHud(true); });
    } else if (S.main === 1) {
      say(n.name, [`Ainda faltam ${3 - S.kills} Fumarentos. Coma frutas silvestres quando a fome apertar, e não se afaste demais à noite.`]);
    } else if (S.main === 2) {
      say(n.name, [
        'Você voltou inteiro, e com o vento obedecendo. Estou orgulhosa.',
        'Então está pronto para o segredo do nosso povo: o Redemoinho. Gire o corpo e deixe o ar girar com você.',
        'Ele afasta tudo ao seu redor, mas cobra muito fôlego. Use quando estiver cercado.',
        'A névoa não para de crescer. Ela vem do Lago Espelhado, além da floresta do leste.',
        'Dizem que lá vive uma andarilha que conversa com a água. Se o ar sozinho não bastar... talvez ela possa te ensinar.',
        '(Fim do capítulo 1. A jornada pela água, terra e fogo continua nas próximas versões!)',
      ], () => { S.main = 3; toast(isTouch ? 'Nova habilidade: Redemoinho. Capítulo 1 concluído!' : 'Nova habilidade: Redemoinho (Q). Capítulo 1 concluído!'); updateHud(true); save(); });
    } else {
      say(n.name, ['O vento está do seu lado, Ari. Explore o quanto quiser, mas volte antes do anoitecer.']);
    }
  } else if (n.id === 'bento') {
    const secured = goats.filter((g) => g.secured).length;
    if (S.side === 0) {
      say(n.name, [
        'Ai, ai, ai... a névoa assustou minhas cabras! Três fugiram pro mato.',
        'Se você achar alguma, chegue perto e chame. Elas confiam em quem tem cheiro de aldeia e vão te seguir.',
        'O cercado fica aqui do lado, com a entrada virada pra aldeia. Cuidado: vi Fumarentos rondando por onde elas foram.',
      ], () => { S.side = 1; toast('Missão secundária: Cabras perdidas'); updateHud(true); });
    } else if (S.side === 1) {
      say(n.name, [`Já voltaram ${secured} de 3. As outras devem estar longe, perto das árvores.`]);
    } else if (S.side === 2) {
      say(n.name, [
        'Minhas meninas, todas de volta! Você tem um coração do tamanho do céu, Ari.',
        'Tome este sino de vento. Era do meu avô. Dizem que quem o carrega sopra mais longe.',
      ], () => { S.side = 3; S.gustLevel = 2; toast('Rajada fortalecida: mais alcance e menos fôlego'); updateHud(true); save(); });
    } else {
      say(n.name, ['As cabras estão felizes e eu também. Volte quando quiser um pouco de queijo!']);
    }
  }
}
function say(name, lines, done) {
  dialog = { name, lines, i: 0, done };
  $('dialog').classList.remove('hidden');
  $('dlg-name').textContent = name;
  $('dlg-text').textContent = lines[0];
  joy.x = joy.y = 0;
}
function advanceDialog() {
  if (!dialog) return;
  dialog.i++;
  if (dialog.i >= dialog.lines.length) {
    const d = dialog; dialog = null;
    $('dialog').classList.add('hidden');
    if (d.done) d.done();
    return;
  }
  $('dlg-text').textContent = dialog.lines[dialog.i];
}
let toastT = 0;
function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.add('show'); toastT = 3.2; }
const floaters = [];
function floater(x, y, z, text, color) {
  const el = document.createElement('div');
  el.className = 'floater'; el.textContent = text; el.style.color = color;
  $('floaters').appendChild(el);
  floaters.push({ el, x, y, z, life: 1 });
}

// ---------- atualização ----------
function moveInput() {
  let mx = 0, my = 0;
  if (keys.KeyW || keys.ArrowUp) my += 1;
  if (keys.KeyS || keys.ArrowDown) my -= 1;
  if (keys.KeyA || keys.ArrowLeft) mx -= 1;
  if (keys.KeyD || keys.ArrowRight) mx += 1;
  if (joy.active) { mx += joy.x; my -= joy.y; }
  let len = Math.hypot(mx, my);
  if (len > 1) { mx /= len; my /= len; len = 1; }
  const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw); // frente da câmera
  const rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw); // direita
  return { x: fx * my + rx * mx, z: fz * my + rz * mx, len };
}

const tmpV = new THREE.Vector3();
function update(dt) {
  S.time += dt / DAY_LEN;
  if (S.time >= 1) { S.time -= 1; S.day++; toast(`Dia ${S.day}`); }

  // jogador
  const m = moveInput();
  const speed = 7 * (S.p.hu <= 0 ? 0.75 : 1);
  player.mvx = lerp(player.mvx, m.x * speed, 1 - Math.exp(-12 * dt));
  player.mvz = lerp(player.mvz, m.z * speed, 1 - Math.exp(-12 * dt));
  if (m.len > 0.15 && player.cast <= 0) player.yaw = angLerp(player.yaw, Math.atan2(m.x, m.z), 1 - Math.exp(-14 * dt));
  let vx = player.mvx + player.kx, vz = player.mvz + player.kz;
  if (player.dash > 0) {
    player.dash -= dt; vx = player.dx * 24; vz = player.dz * 24;
    windP.spawn(player.x, player.y + 0.4 + Math.random() * 1.2, player.z, -player.dx * 4, 0, -player.dz * 4, 0.35, 0.1, 3);
  }
  player.x += vx * dt; player.z += vz * dt;
  player.kx *= Math.exp(-8 * dt); player.kz *= Math.exp(-8 * dt);
  collide(player, 103);
  // vertical: pulo, Salto do Vento e planar
  const gh = heightAt(player.x, player.z);
  player.gliding = !player.grounded && jumpHeld && player.vy < 0 && S.gustLevel >= 1 && S.p.st > 1;
  player.vy -= 26 * dt;
  if (player.gliding) {
    player.vy = Math.max(player.vy, -2.6); S.p.st = Math.max(0, S.p.st - 9 * dt);
    if (Math.random() < 0.4) windP.spawn(player.x + (Math.random() - 0.5), player.y + 2.3, player.z + (Math.random() - 0.5), 0, -1, 0, 0.4, 0.07, 1);
  }
  player.y += player.vy * dt;
  if (player.y <= gh || (player.grounded && player.vy <= 0 && player.y - gh < 0.6)) {
    player.y = gh; player.vy = 0; player.grounded = true; player.airJump = 1;
  } else player.grounded = false;
  // goats empurradas ao encostar
  for (const g of goats) {
    const d = hdist(player, g), mm = player.r + g.r;
    if (d < mm && d > 0) { g.x += (g.x - player.x) / d * (mm - d); g.z += (g.z - player.z) / d * (mm - d); }
  }

  // sobrevivência
  const safe = inVillage(player);
  if (!player.gliding) S.p.st = clamp(S.p.st + (safe ? 30 : 18) * dt, 0, 100);
  S.p.hu = clamp(S.p.hu - 0.38 * dt, 0, 100);
  if (S.p.hu <= 0) S.p.hp -= 1.5 * dt;
  else if (S.p.hu > 50 && safe) S.p.hp = clamp(S.p.hp + 3 * dt, 0, 100);
  player.inv = Math.max(0, player.inv - dt);
  player.cd = Math.max(0, player.cd - dt);
  player.dashCd = Math.max(0, player.dashCd - dt);
  player.spinCd = Math.max(0, player.spinCd - dt);
  player.cast = Math.max(0, player.cast - dt);

  bushes.forEach((b, i) => { if (!b.berries) { b.regrow -= dt; if (b.regrow <= 0) { b.berries = true; setBerries(i, true); } } });

  // Fumarentos
  const night = isNight();
  const target = night ? 12 : 6;
  spawnT -= dt;
  if (spawnT <= 0) { spawnT = night ? 2 : 4; if (enemies.length < target) spawnEnemy(); }
  if (!night && enemies.length > target) {
    enemies = enemies.filter((e) => { const keep = hdist(e, player) < 75 || Math.random() > 0.01; if (!keep) removeEnemy(e); return keep; });
  }
  for (const e of enemies) {
    e.t -= dt; e.phase += dt; e.hit = Math.max(0, e.hit - dt);
    const dp = hdist(e, player);
    let sp;
    if (dp < 21 && !safe) {
      e.dx = (player.x - e.x) / dp; e.dz = (player.z - e.z) / dp; sp = night ? 6.6 : 5.4;
    } else {
      if (e.t <= 0) { const a = Math.random() * Math.PI * 2; e.dx = Math.cos(a); e.dz = Math.sin(a); e.t = 1.5 + Math.random() * 2; }
      sp = 2.4;
    }
    e.x += (e.dx * sp + e.kx) * dt; e.z += (e.dz * sp + e.kz) * dt;
    e.kx *= Math.exp(-5 * dt); e.kz *= Math.exp(-5 * dt);
    collide(e, 103);
    const dv = Math.hypot(e.x - VILLAGE.x, e.z - VILLAGE.z), lim = VILLAGE.r + 1.5;
    if (dv < lim) { e.x = VILLAGE.x + (e.x - VILLAGE.x) / dv * lim; e.z = VILLAGE.z + (e.z - VILLAGE.z) / dv * lim; }
    e.lift = Math.max(0, e.lift - 12 * dt);
    const ty = heightAt(e.x, e.z) + 1.3 + Math.sin(e.phase * 2.2) * 0.2 + e.lift * 0.35;
    e.y = lerp(e.y, ty, 1 - Math.exp(-6 * dt));
    if (dp < e.r + player.r + 0.2 && Math.abs(player.y + 1 - e.y) < 1.6 && player.inv <= 0) {
      S.p.hp -= 12; player.inv = 1;
      player.kx += (player.x - e.x) / (dp || 1) * 14; player.kz += (player.z - e.z) / (dp || 1) * 14;
      if (player.grounded) { player.vy = 4; player.grounded = false; }
      floater(player.x, player.y + 2.2, player.z, '-12', '#ff8a80');
    }
    // visual
    e.g.position.set(e.x, e.y, e.z);
    e.g.rotation.y = angLerp(e.g.rotation.y, Math.atan2(player.x - e.x, player.z - e.z), 1 - Math.exp(-5 * dt));
    e.puffs.forEach((p, i) => {
      const a = e.phase * 1.6 + i * 1.57;
      p.position.set(Math.cos(a) * 0.72, Math.sin(e.phase * 3 + i) * 0.2 - 0.1, Math.sin(a) * 0.72);
    });
    e.mat.emissiveIntensity = e.hit > 0 ? 0.45 : 0;
    if (!HQ) e.g.children.forEach((c) => { if (c.userData.blob) c.position.y = heightAt(e.x, e.z) - e.y + 0.05; });
    if (Math.random() < dt * 3) smokeP.spawn(e.x + (Math.random() - 0.5), e.y - 0.4, e.z + (Math.random() - 0.5), 0, 0.6, 0, 1.1, 0.18, 0.5);
  }

  // cabras
  let securedNow = 0;
  for (const g of goats) {
    g.t -= dt;
    const inside = g.x > PEN.x + 1 && g.x < PEN.x + PEN.w - 1 && g.z > PEN.z + 1 && g.z < PEN.z + PEN.d - 1;
    if (inside && !g.secured) { g.secured = true; g.following = false; toast('Uma cabra está segura no cercado!'); }
    let moving = 0;
    const ox = g.x, oz = g.z;
    if (g.secured) {
      securedNow++;
      if (g.t <= 0) { const a = Math.random() * Math.PI * 2; g.dx = Math.cos(a) * 0.9; g.dz = Math.sin(a) * 0.9; g.t = 1 + Math.random() * 2; if (Math.random() < 0.4) g.dx = g.dz = 0; }
      g.x = clamp(g.x + g.dx * dt, PEN.x + 1.2, PEN.x + PEN.w - 1.2); g.z = clamp(g.z + g.dz * dt, PEN.z + 1.2, PEN.z + PEN.d - 1.2);
    } else {
      if (g.following) {
        const d = hdist(g, player);
        if (d > 45) { g.following = false; toast('A cabra se perdeu de você...'); }
        else if (d > 2.6) { g.x += (player.x - g.x) / d * 7 * dt; g.z += (player.z - g.z) / d * 7 * dt; }
      } else {
        if (g.t <= 0) { const a = Math.random() * Math.PI * 2; g.dx = Math.cos(a) * 1.4; g.dz = Math.sin(a) * 1.4; g.t = 1 + Math.random() * 3; if (Math.random() < 0.3) g.dx = g.dz = 0; }
        g.x += g.dx * dt; g.z += g.dz * dt;
      }
      g.x += g.kx * dt; g.z += g.kz * dt; g.kx *= Math.exp(-5 * dt); g.kz *= Math.exp(-5 * dt);
      collide(g, 103);
    }
    moving = Math.hypot(g.x - ox, g.z - oz) / dt;
    g.obj.g.position.set(g.x, heightAt(g.x, g.z), g.z);
    if (moving > 0.2) g.obj.g.rotation.y = angLerp(g.obj.g.rotation.y, Math.atan2(g.x - ox, g.z - oz), 1 - Math.exp(-8 * dt));
    g.walk = (g.walk || 0) + dt * moving * 3;
    const s = Math.sin(g.walk) * Math.min(moving / 4, 1) * 0.6;
    g.obj.legs[0].rotation.x = s; g.obj.legs[3].rotation.x = s; g.obj.legs[1].rotation.x = -s; g.obj.legs[2].rotation.x = -s;
    g.obj.head.rotation.x = moving < 0.2 ? 0.35 + Math.sin(performance.now() / 400 + g.x) * 0.15 : 0;
  }
  if (S.side === 1 && securedNow >= 3) { S.side = 2; toast('Todas as cabras voltaram! Fale com Seu Bento.'); }

  // desmaio
  if (S.p.hp <= 0) {
    S.p.hp = 60; S.p.hu = Math.max(S.p.hu, 50); S.p.st = 100;
    player.x = SPAWN.x; player.z = SPAWN.z; player.y = heightAt(SPAWN.x, SPAWN.z); player.kx = player.kz = player.vy = 0;
    goats.forEach((g) => { g.following = false; });
    say('Mestra Nuvara', ['Você desmaiou lá fora e um pastor te trouxe de volta. Descanse, coma alguma coisa e tente de novo.']);
  }

  saveT -= dt; if (saveT <= 0) { saveT = 5; save(); }
}

// ---------- visual por quadro ----------
const cTop = new THREE.Color(), cBot = new THREE.Color();
const DAY_TOP = new THREE.Color(0x48a8ff), DAY_BOT = new THREE.Color(0xc9ecff), NIGHT_TOP = new THREE.Color(0x0c1433), NIGHT_BOT = new THREE.Color(0x2a3164), DUSK = new THREE.Color(0xffa877);
function updateSky() {
  const sunC = Math.cos((S.time - 0.5) * Math.PI * 2);
  const d = dayF();
  cTop.copy(NIGHT_TOP).lerp(DAY_TOP, d);
  cBot.copy(NIGHT_BOT).lerp(DAY_BOT, d);
  const dusk = clamp(1 - Math.abs(sunC + 0.05) / 0.4, 0, 1);
  cBot.lerp(DUSK, dusk * 0.65);
  skyMat.uniforms.top.value.copy(cTop);
  skyMat.uniforms.bottom.value.copy(cBot);
  scene.fog.color.copy(cBot);
  sun.intensity = 0.35 + 2.2 * d;
  sun.color.setHex(0xfff3dc).lerp(DUSK, dusk * 0.5);
  if (d < 0.3) sun.color.lerp(new THREE.Color(0x8fa6ff), 1 - d / 0.3);
  hemi.intensity = 0.55 + 0.85 * d;
  const night = 1 - d;
  villageLight.intensity = night * 28;
  for (const lm of lanternMats) lm.emissiveIntensity = 0.2 + night * 1.6;
  eyeMatE.color.setHex(0xffd04a);
  // sol / lua acompanhando o horário
  const a = (S.time - 0.25) * Math.PI * 2;
  sunDisc.position.set(camera.position.x + Math.cos(a) * 250, camera.position.y + Math.sin(a) * 160, camera.position.z - 120);
  sunDisc.lookAt(camera.position);
  sunDisc.material.color.setHex(Math.sin(a) > 0 ? 0xfff6c8 : 0xe8ecff);
  if (Math.sin(a) < 0) sunDisc.position.set(camera.position.x - Math.cos(a) * 250, camera.position.y - Math.sin(a) * 160, camera.position.z - 120);
}

function updateVisuals(dt, now) {
  const t = now / 1000;
  // herói
  const sp = Math.hypot(player.mvx, player.mvz) + (player.dash > 0 ? 10 : 0);
  hero.g.position.set(player.x, player.y, player.z);
  hero.g.rotation.y = player.yaw;
  hero.casting = player.cast > 0;
  if (hero.casting) {
    hero.arms[0].rotation.x = lerp(hero.arms[0].rotation.x, -1.5, 0.4); hero.arms[1].rotation.x = lerp(hero.arms[1].rotation.x, -1.5, 0.4);
  }
  if (player.gliding) { hero.arms[0].rotation.z = lerp(hero.arms[0].rotation.z, -1.3, 0.2); hero.arms[1].rotation.z = lerp(hero.arms[1].rotation.z, 1.3, 0.2); }
  else { hero.arms[0].rotation.z = lerp(hero.arms[0].rotation.z, -0.12, 0.2); hero.arms[1].rotation.z = lerp(hero.arms[1].rotation.z, 0.12, 0.2); }
  animateHuman(hero, sp, dt, !player.grounded);
  hero.g.visible = !(player.inv > 0 && player.dash <= 0 && Math.floor(t * 14) % 2 === 0 && player.inv < 0.95);
  if (!HQ) hero.g.children.forEach((c) => { if (c.geometry === blobGeo) c.position.y = heightAt(player.x, player.z) - player.y + 0.05; });

  // NPCs respiram
  for (const o of npcObjs) {
    o.h.body.position.y = Math.sin(t * 2 + o.def.x) * 0.02;
    animateHuman(o.h, 0, dt, false);
  }
  // "!" de missão
  const bangNuv = S.main === 0 || S.main === 2, bangBen = S.side === 0 || S.side === 2;
  npcObjs.forEach((o) => {
    const on = o.def.id === 'nuvara' ? bangNuv : bangBen;
    o.bang.visible = on;
    if (on) { o.bang.position.set(o.def.x, heightAt(o.def.x, o.def.z) + 3.2 + Math.sin(t * 3) * 0.15, o.def.z); o.bang.rotation.y = t * 1.5; }
  });

  // vento na aldeia
  windmillBlades.children.forEach((c) => { if (c.type === 'Group') c.rotation.z += dt * 0.9; });
  stoneRing.rotation.y += dt * 0.8;
  stoneRing.position.y = PLATEAU_H + Math.sin(t) * 0.15;
  flags.forEach((f) => { f.rotation.y = Math.sin(t * 2.4 + f.userData.ph) * 0.35 + 0.6; });
  for (const l of LAKES) for (const s of l.shines) {
    const a = s.userData.a + t * 0.15;
    s.position.x = l.x + Math.cos(a) * s.userData.rr; s.position.z = l.z + Math.sin(a * 1.3) * s.userData.rr;
    s.rotation.z = a;
  }
  updateClouds(dt);
  updateFx(dt);
  updateSky();

  // câmera em terceira pessoa
  const tx = player.x, ty = player.y + 1.7, tz = player.z;
  const cp = Math.cos(cam.pitch), spch = Math.sin(cam.pitch);
  let cx = tx + Math.sin(cam.yaw) * cp * cam.dist, cy = ty + spch * cam.dist, cz = tz + Math.cos(cam.yaw) * cp * cam.dist;
  // não deixa árvore nem casa ficar entre a câmera e o Ari
  let best = 1;
  for (const o of nearby(tx, tz)) {
    if (!o.cam || Math.hypot(tx - o.x, tz - o.z) < o.cam + 0.3) continue;
    for (let f = 0.15; f < best; f += 0.06) {
      const px = lerp(tx, cx, f), py = lerp(ty, cy, f), pz = lerp(tz, cz, f);
      if (py < o.top && Math.hypot(px - o.x, pz - o.z) < o.cam) { best = f; break; }
    }
  }
  if (best < 1) { const f = Math.max(0.22, best - 0.04); cx = lerp(tx, cx, f); cy = lerp(ty, cy, f); cz = lerp(tz, cz, f); }
  const gh = heightAt(cx, cz) + 0.6;
  if (cy < gh) cy = gh;
  const k = 1 - Math.exp(-14 * dt);
  camera.position.x = lerp(camera.position.x, cx, k);
  camera.position.y = lerp(camera.position.y, cy, k);
  camera.position.z = lerp(camera.position.z, cz, k);
  camera.lookAt(tx, ty, tz);
  sky.position.copy(camera.position);
  if (HQ) { sun.position.set(player.x + 30, player.y + 50, player.z + 20); sun.target.position.set(player.x, player.y, player.z); }

  // floaters
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.life -= dt; f.y += dt * 1.2;
    if (f.life <= 0) { f.el.remove(); floaters.splice(i, 1); continue; }
    const s = toScreen(f.x, f.y, f.z);
    if (!s) { f.el.style.display = 'none'; continue; }
    f.el.style.display = '';
    f.el.style.left = s.x + 'px'; f.el.style.top = s.y + 'px'; f.el.style.opacity = Math.min(1, f.life * 2);
  }
}
function toScreen(x, y, z) {
  tmpV.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
  if (tmpV.z > -0.1) return null;
  tmpV.applyMatrix4(camera.projectionMatrix);
  return { x: (tmpV.x * 0.5 + 0.5) * window.innerWidth, y: (-tmpV.y * 0.5 + 0.5) * window.innerHeight, nx: tmpV.x, ny: tmpV.y };
}

// ---------- HUD ----------
let lastQuestHtml = '';
function updateHud(force) {
  $('bar-hp').style.width = S.p.hp + '%';
  $('bar-st').style.width = S.p.st + '%';
  $('bar-hu').style.width = S.p.hu + '%';
  const mins = Math.floor(S.time * 24 * 60), hh = String(Math.floor(mins / 60)).padStart(2, '0'), mm = String(Math.floor(mins % 60 / 10) * 10).padStart(2, '0');
  $('clock').textContent = `Dia ${S.day} · ${hh}:${mm}${isNight() ? ' · noite' : ''}`;

  const q = [];
  const mainText = ['Fale com a Mestra Nuvara', `Expulse Fumarentos (${S.kills}/3)`, 'Volte à Mestra Nuvara', 'Capítulo 1 concluído'][S.main];
  q.push(`<div class="q"><div class="qt">O Primeiro Sopro</div><div class="${S.main === 3 ? 'done' : ''}">${mainText}</div></div>`);
  const sec = goats.filter((g) => g.secured).length;
  const sideText = [null, `Leve as cabras ao cercado (${sec}/3)`, 'Fale com Seu Bento', 'Concluída'][S.side];
  if (sideText) q.push(`<div class="q"><div class="qt side">Cabras perdidas</div><div class="${S.side === 3 ? 'done' : ''}">${sideText}</div></div>`);
  else q.push(`<div class="q"><div class="qt side">?</div><div>Alguém perto do cercado parece preocupado</div></div>`);
  const html = q.join('');
  if (force || html !== lastQuestHtml) { $('quests').innerHTML = html; lastQuestHtml = html; }

  const it = running && !dialog && !paused ? nearestInteractable() : null;
  const btn = $('btn-action');
  if (it) { btn.textContent = it.label; btn.classList.remove('hidden'); } else btn.classList.add('hidden');
  const pr = $('prompt');
  if (it && !isTouch) {
    const who = it.kind === 'npc' ? ' com ' + it.obj.name : it.kind === 'goat' ? ' a cabra' : ' frutas';
    pr.innerHTML = `<b>E</b>${it.label}${who}`; pr.classList.remove('hidden');
  } else pr.classList.add('hidden');
  const st = S.p.st;
  $('btn-gust').classList.toggle('cool', !S.gustLevel || st < gustStats().cost);
  $('btn-dash').classList.toggle('cool', !S.gustLevel || st < 14);
  $('btn-spin').classList.toggle('hidden', S.main < 3);
  $('btn-spin').classList.toggle('cool', st < 40);
}

function objective() {
  const nuv = NPCS[0], ben = NPCS[1];
  if (S.main === 0 || S.main === 2) return nuv;
  if (S.side === 1) {
    if (goats.some((g) => g.following)) return { x: PEN.x - 1.5, z: PEN.z + PEN.d / 2 };
    let best = null, bd = 1e9;
    for (const g of goats) if (!g.secured) { const d = hdist(g, player); if (d < bd) { bd = d; best = g; } }
    if (best) return best;
  }
  if (S.side === 0 && S.main === 3) return ben;
  if (S.side === 2) return ben;
  return null;
}
function updateMarker() {
  const el = $('marker');
  const o = objective();
  if (!o || dialog) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  const d = hdist(o, player);
  el.querySelector('.dist').textContent = Math.round(d) + ' m';
  const oy = heightAt(o.x, o.z) + 3.9;
  const s = toScreen(o.x, oy, o.z);
  const W = window.innerWidth, H = window.innerHeight, m = 46;
  if (s && s.x > m && s.x < W - m && s.y > m + 60 && s.y < H - m) {
    el.classList.add('onscreen');
    el.style.left = s.x + 'px'; el.style.top = s.y + 'px';
    return;
  }
  el.classList.remove('onscreen');
  // seta na borda da tela, apontando para o alvo
  tmpV.set(o.x, oy, o.z).applyMatrix4(camera.matrixWorldInverse);
  // atrás da câmera: aponta para o lado certo, um pouco para baixo
  const ang = tmpV.z > 0 ? (tmpV.x >= 0 ? 0.35 : Math.PI - 0.35) : Math.atan2(-tmpV.y / -tmpV.z, tmpV.x / -tmpV.z);
  const rx = W / 2 - m, ry = H / 2 - m - 30;
  const kk = Math.min(Math.abs(rx / Math.cos(ang)), Math.abs(ry / Math.sin(ang)));
  el.style.left = (W / 2 + Math.cos(ang) * kk) + 'px';
  el.style.top = (H / 2 + 15 + Math.sin(ang) * kk) + 'px';
  el.querySelector('.arrow').style.transform = `rotate(${ang}rad)`;
}
// marcador 3D (losango) sobre o objetivo
function updateObjMarker(t) {
  const o = objective();
  objMarker.visible = !!o;
  if (!o) return;
  objMarker.position.set(o.x, heightAt(o.x, o.z) + (o.id ? 3.2 : 2.4) + Math.sin(t * 3) * 0.2, o.z);
  objMarker.rotation.y = t * 2;
  // não duplica com o "!" dos NPCs
  if (o.id && npcObjs.some((n) => n.def === o && n.bang.visible)) objMarker.visible = false;
}

// ---------- salvar / iniciar ----------
function save() {
  if (!S || !running) return;
  S.p = { x: player.x, z: player.z, hp: S.p.hp, st: S.p.st, hu: S.p.hu, yaw: player.yaw };
  S.camYaw = cam.yaw;
  S.goats = goats.map((g) => ({ x: g.x, z: g.z, following: g.following, secured: g.secured }));
  S.bushes = bushes.map((b) => (b.berries ? 1 : 0));
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* armazenamento indisponível */ }
}
function loadSave() {
  try { const s = localStorage.getItem(SAVE_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; }
}
function startGame(state) {
  S = state;
  Object.assign(player, { x: S.p.x, z: S.p.z, y: heightAt(S.p.x, S.p.z), yaw: S.p.yaw ?? Math.PI, vy: 0, kx: 0, kz: 0, mvx: 0, mvz: 0, inv: 0, cd: 0 });
  cam.yaw = S.camYaw ?? 0;
  if (S.bushes) bushes.forEach((b, i) => { if (S.bushes[i] === 0) { b.berries = false; b.regrow = 40; setBerries(i, false); } });
  for (const g of goats) scene.remove(g.obj.g);
  goats = S.goats.map((g) => ({ ...g, r: 0.5, kx: 0, kz: 0, dx: 0, dz: 0, t: 0, obj: makeGoat() }));
  enemies.forEach(removeEnemy); enemies = [];
  goats.forEach((g) => { if (!g.secured) for (let i = 0; i < 2; i++) spawnEnemyNear(g.x, g.z, 7, 14); });
  for (let i = 0; i < 4; i++) spawnEnemy();
  running = true; paused = false;
  $('title').classList.add('hidden');
  $('hud').classList.remove('hidden');
  if (isTouch) $('touch').classList.remove('hidden');
  if (S.main === 0) toast('Fale com a Mestra Nuvara no centro da aldeia');
  camera.position.set(player.x, player.y + 5, player.z + 8);
  updateHud(true);
}

// ---------- laço ----------
let last = performance.now(), hudT = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (running) {
    if (!paused && !dialog) update(dt);
    if (!paused) {
      updateVisuals(dt, now);
      updateObjMarker(now / 1000);
      updateMarker();
      hudT -= dt; if (hudT <= 0) { hudT = 0.1; updateHud(); }
      if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('show'); }
    }
  } else {
    // tela inicial: câmera girando devagar em volta da aldeia
    const a = now / 9000;
    camera.position.set(VILLAGE.x + Math.cos(a) * 34, PLATEAU_H + 14, VILLAGE.z + Math.sin(a) * 34);
    camera.lookAt(VILLAGE.x, PLATEAU_H + 2, VILLAGE.z);
    sky.position.copy(camera.position);
    updateClouds(dt);
    flags.forEach((f) => { f.rotation.y = Math.sin(now / 400 + f.userData.ph) * 0.35 + 0.6; });
    windmillBlades.children.forEach((c) => { if (c.type === 'Group') c.rotation.z += dt * 0.9; });
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// ---------- montagem ----------
buildTerrain();
buildVillage();
buildNature();
buildGrid();
buildClouds();
buildFx();
hero = makeHuman({ robe: 0x3fc1c9, sleeve: 0x2ea7b0, pants: 0xf4ecd8, hair: 0x3b2618, ponytail: true, scarf: 0xff6b6b, belt: 0xffc94a });
scene.add(hero.g);
for (const def of NPCS) {
  const h = makeHuman(def.look);
  h.g.position.set(def.x, heightAt(def.x, def.z), def.z);
  h.g.rotation.y = Math.atan2(SPAWN.x - def.x, SPAWN.z - def.z);
  scene.add(h.g);
  npcObjs.push({ def, h, bang: makeBang() });
  obstacles.push({ x: def.x, z: def.z, r: 0.5 });
}
buildGrid();
objMarker = new THREE.Group();
{
  const d = part(new THREE.OctahedronGeometry(0.4, 0), toon(0x9fe3ea, { emissive: 0x4fd3e0, emissiveIntensity: 0.6 }), 0.05);
  d.scale.y = 1.5; objMarker.add(d); objMarker.visible = false; scene.add(objMarker);
}
// valores iniciais para a tela de título
S = freshState();
S.time = 0.35;
updateSky();

window.__elementarReady = true;
$('loading').classList.add('hidden');
$('btn-new').classList.remove('hidden');
if (loadSave()) $('btn-continue').classList.remove('hidden');
$('btn-continue').addEventListener('click', () => startGame(Object.assign(freshState(), loadSave() || {})));
$('btn-new').addEventListener('click', () => startGame(freshState()));
$('btn-resume').addEventListener('click', () => {
  togglePause();
  if (!isTouch && canvas.requestPointerLock) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* ignorado */ } }
});
$('btn-restart').addEventListener('click', () => {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignorado */ }
  location.reload();
});
document.addEventListener('visibilitychange', () => { if (document.hidden && running) { save(); if (!paused) togglePause(); } });
requestAnimationFrame(frame);

// para testes automatizados
window.__elementar = { get S() { return S; }, player, renderer, scene, camera, get enemies() { return enemies; }, get goats() { return goats; }, cam, heightAt, talkTo, NPCS, gust, spin };
