// Elementar: protótipo de sobrevivência em mundo aberto.
// Tudo em um arquivo, sem dependências, para rodar em qualquer navegador (e na Vercel como site estático).
'use strict';

// ---------- utilidades ----------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const $ = (id) => document.getElementById(id);

// ---------- tela ----------
const canvas = $('game');
const ctx = canvas.getContext('2d');
const dark = document.createElement('canvas');
const dctx = dark.getContext('2d');
let W = 0, H = 0, DPR = 1, SCALE = 1;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  dark.width = canvas.width; dark.height = canvas.height;
  SCALE = clamp(Math.min(W, H) / 620, 0.6, 1.3);
}
window.addEventListener('resize', resize);
resize();

// ---------- mundo ----------
const WORLD = { w: 3200, h: 3200 };
const VILLAGE = { x: 900, y: 900, r: 330 };
const PEN = { x: 1150, y: 640, w: 200, h: 150 }; // cercado das cabras, entrada do lado esquerdo
const SPAWN = { x: VILLAGE.x, y: VILLAGE.y + 70 };
const LAKES = [
  { x: 2150, y: 1550, r: 270 },
  { x: 1300, y: 2350, r: 190 },
  { x: 2700, y: 600, r: 150 },
];
const HUTS = [
  { x: 760, y: 760, r: 38, roof: '#b5653a' },
  { x: 1040, y: 770, r: 34, roof: '#9e5a3c' },
  { x: 700, y: 1010, r: 36, roof: '#a7703f' },
  { x: 1090, y: 1050, r: 40, roof: '#b5653a' },
  { x: 900, y: 1150, r: 32, roof: '#8f5236' },
];

const obstacles = []; // {x,y,r,kind}
const trees = [], rocks = [], bushes = [], deco = [], posts = [];

function inVillage(p, pad = 0) { return Math.hypot(p.x - VILLAGE.x, p.y - VILLAGE.y) < VILLAGE.r + pad; }
function inPenArea(x, y, pad) {
  return x > PEN.x - pad && x < PEN.x + PEN.w + pad && y > PEN.y - pad && y < PEN.y + PEN.h + pad;
}
function inLake(x, y, pad) { return LAKES.some((l) => Math.hypot(x - l.x, y - l.y) < l.r + pad); }

function buildWorld() {
  const rnd = mulberry32(20261201);
  for (const l of LAKES) obstacles.push({ x: l.x, y: l.y, r: l.r - 6, kind: 'lake' });
  for (const h of HUTS) obstacles.push({ x: h.x, y: h.y, r: h.r, kind: 'hut' });
  // pedra do vento no centro da aldeia
  obstacles.push({ x: VILLAGE.x, y: VILLAGE.y - 40, r: 20, kind: 'stone' });

  // cerca do cercado: postes com uma abertura no lado esquerdo
  const step = 16;
  for (let x = PEN.x; x <= PEN.x + PEN.w; x += step) { posts.push({ x, y: PEN.y }); posts.push({ x, y: PEN.y + PEN.h }); }
  for (let y = PEN.y + step; y < PEN.y + PEN.h; y += step) {
    posts.push({ x: PEN.x + PEN.w, y });
    const mid = PEN.y + PEN.h / 2;
    if (Math.abs(y - mid) > 40) posts.push({ x: PEN.x, y });
  }
  for (const p of posts) obstacles.push({ x: p.x, y: p.y, r: 5, kind: 'post' });

  const free = (x, y, pad) =>
    x > 80 && y > 80 && x < WORLD.w - 80 && y < WORLD.h - 80 &&
    !inVillage({ x, y }, pad + 40) && !inPenArea(x, y, pad + 40) && !inLake(x, y, pad + 30);

  let tries = 0;
  while (trees.length < 420 && tries++ < 20000) {
    const x = rnd() * WORLD.w, y = rnd() * WORLD.h;
    if (!free(x, y, 30)) continue;
    if (trees.some((t) => Math.abs(t.x - x) < 46 && Math.abs(t.y - y) < 46)) continue;
    const t = { x, y, r: 16, size: 28 + rnd() * 14, shade: rnd() };
    trees.push(t); obstacles.push({ x, y, r: t.r, kind: 'tree' });
  }
  tries = 0;
  while (rocks.length < 90 && tries++ < 10000) {
    const x = rnd() * WORLD.w, y = rnd() * WORLD.h;
    if (!free(x, y, 20)) continue;
    const r = 12 + rnd() * 16;
    if (obstacles.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + r + 10)) continue;
    rocks.push({ x, y, r }); obstacles.push({ x, y, r, kind: 'rock' });
  }
  // alguns arbustos logo na saída da aldeia, para o começo não ser punitivo
  for (let i = 0; i < 6; i++) {
    const a = 0.4 + i * 1.05, d = VILLAGE.r + 70;
    const x = VILLAGE.x + Math.cos(a) * d, y = VILLAGE.y + Math.sin(a) * d;
    if (!inPenArea(x, y, 30) && !obstacles.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + 26)) bushes.push({ x, y, berries: true, regrow: 0 });
  }
  tries = 0;
  while (bushes.length < 55 && tries++ < 10000) {
    const x = rnd() * WORLD.w, y = rnd() * WORLD.h;
    if (!free(x, y, 0)) continue;
    if (obstacles.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + 26)) continue;
    bushes.push({ x, y, berries: true, regrow: 0 });
  }
  for (let i = 0; i < 1800; i++) {
    deco.push({ x: rnd() * WORLD.w, y: rnd() * WORLD.h, t: rnd() < 0.8 ? 0 : (rnd() < 0.5 ? 1 : 2), s: 0.7 + rnd() * 0.6 });
  }
  buildGrid();
}

// grade espacial para colisão rápida
const CELL = 200;
let grid = new Map();
function buildGrid() {
  grid = new Map();
  for (const o of obstacles) {
    const x0 = Math.floor((o.x - o.r) / CELL), x1 = Math.floor((o.x + o.r) / CELL);
    const y0 = Math.floor((o.y - o.r) / CELL), y1 = Math.floor((o.y + o.r) / CELL);
    for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
      const k = gx + ',' + gy;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(o);
    }
  }
}
function nearby(x, y) {
  const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
  const out = [];
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const c = grid.get(gx + dx + ',' + (gy + dy));
    if (c) for (const o of c) out.push(o);
  }
  return out;
}
function collide(e) {
  for (const o of nearby(e.x, e.y)) {
    const dx = e.x - o.x, dy = e.y - o.y, d = Math.hypot(dx, dy), m = e.r + o.r;
    if (d < m && d > 0.0001) { const p = (m - d) / d; e.x += dx * p; e.y += dy * p; }
  }
  e.x = clamp(e.x, 50, WORLD.w - 50); e.y = clamp(e.y, 50, WORLD.h - 50);
}
function blocked(x, y, r) {
  if (x < 60 || y < 60 || x > WORLD.w - 60 || y > WORLD.h - 60) return true;
  return nearby(x, y).some((o) => Math.hypot(o.x - x, o.y - y) < o.r + r + 6);
}

// ---------- estado do jogo ----------
const DAY_LEN = 300; // segundos por dia completo
const NPCS = [
  { id: 'nuvara', name: 'Mestra Nuvara', x: VILLAGE.x - 46, y: VILLAGE.y - 20, robe: '#7b6ea8', hair: '#eeeeee' },
  { id: 'bento', name: 'Seu Bento', x: PEN.x - 50, y: PEN.y + PEN.h / 2 + 50, robe: '#8a6a43', hair: '#3b2a1e', hat: true },
];
const GOAT_HOMES = [{ x: 1780, y: 420 }, { x: 420, y: 1720 }, { x: 1720, y: 1120 }];

let S; // estado salvo
function freshState() {
  return {
    p: { x: SPAWN.x, y: SPAWN.y, hp: 100, st: 100, hu: 100, fx: 0, fy: 1 },
    time: 0.3, day: 1,
    main: 0, kills: 0, side: 0, gustLevel: 0,
    goats: GOAT_HOMES.map((g) => ({ x: g.x, y: g.y, following: false, secured: false })),
    bushes: null,
  };
}

// entidades em tempo de execução
const player = { r: 13, vx: 0, vy: 0, inv: 0, cd: 0, walk: 0 };
let enemies = [], goats = [], particles = [], floaters = [];
let running = false, paused = false, dialog = null, spawnT = 0, saveT = 0;

function startGame(state) {
  S = state;
  Object.assign(player, { x: S.p.x, y: S.p.y, fx: S.p.fx, fy: S.p.fy, inv: 0, cd: 0 });
  if (S.bushes) bushes.forEach((b, i) => { if (S.bushes[i] === 0) { b.berries = false; b.regrow = 40; } });
  goats = S.goats.map((g) => ({ ...g, r: 12, kx: 0, ky: 0, dx: 0, dy: 0, t: 0 }));
  enemies = []; particles = []; floaters = [];
  // alguns Fumarentos guardam as cabras perdidas
  goats.forEach((g) => { if (!g.secured) for (let i = 0; i < 2; i++) spawnEnemyNear(g.x, g.y, 120, 220); });
  for (let i = 0; i < 5; i++) spawnEnemy();
  running = true; paused = false;
  $('title').classList.add('hidden');
  $('hud').classList.remove('hidden');
  if (isTouch) $('touch').classList.remove('hidden');
  if (S.main === 0) toast('Fale com a Mestra Nuvara no centro da aldeia');
  updateHud(true);
}

function save() {
  if (!S) return;
  S.p = { x: player.x, y: player.y, hp: S.p.hp, st: S.p.st, hu: S.p.hu, fx: player.fx, fy: player.fy };
  S.goats = goats.map((g) => ({ x: g.x, y: g.y, following: g.following, secured: g.secured }));
  S.bushes = bushes.map((b) => (b.berries ? 1 : 0));
  try { localStorage.setItem('elementar-save-v1', JSON.stringify(S)); } catch (e) { /* armazenamento indisponível */ }
}
function loadSave() {
  try { const s = localStorage.getItem('elementar-save-v1'); return s ? JSON.parse(s) : null; } catch (e) { return null; }
}

// ---------- inimigos ----------
function makeEnemy(x, y) {
  return { x, y, r: 16, hp: 3, kx: 0, ky: 0, hit: 0, dx: 0, dy: 0, t: Math.random() * 3, phase: Math.random() * 10 };
}
function spawnEnemyNear(cx, cy, rmin, rmax) {
  for (let i = 0; i < 30; i++) {
    const a = Math.random() * Math.PI * 2, d = rmin + Math.random() * (rmax - rmin);
    const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
    if (!blocked(x, y, 16) && !inVillage({ x, y }, 80)) { enemies.push(makeEnemy(x, y)); return true; }
  }
  return false;
}
function spawnEnemy() { return spawnEnemyNear(player.x, player.y, 520, 950); }
function isNight() { return darkness() > 0.35; }

// ---------- entrada ----------
const keys = {};
const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
const joy = { id: null, ox: 0, oy: 0, x: 0, y: 0, active: false };

window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (!running) return;
  if (e.code === 'Escape' || e.code === 'KeyP') { togglePause(); return; }
  if (e.code === 'KeyE' || e.code === 'Enter') { e.preventDefault(); actionPressed(); }
  if (e.code === 'Space' || e.code === 'KeyJ') { e.preventDefault(); if (dialog) advanceDialog(); else gust(); }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

canvas.addEventListener('mousedown', (e) => {
  if (!running || isTouch) return;
  if (dialog) { advanceDialog(); return; }
  const c = camera();
  const wx = c.x + (e.clientX - W / 2) / SCALE, wy = c.y + (e.clientY - H / 2) / SCALE;
  gust(wx - player.x, wy - player.y);
});

canvas.addEventListener('touchstart', (e) => {
  if (!running) return;
  e.preventDefault();
  if (dialog) { advanceDialog(); return; }
  for (const t of e.changedTouches) {
    if (joy.id === null && t.clientX < W * 0.6) {
      Object.assign(joy, { id: t.identifier, ox: t.clientX, oy: t.clientY, x: 0, y: 0, active: true });
    }
  }
}, { passive: false });
canvas.addEventListener('touchmove', (e) => {
  e.preventDefault();
  for (const t of e.changedTouches) if (t.identifier === joy.id) {
    let dx = t.clientX - joy.ox, dy = t.clientY - joy.oy;
    const d = Math.hypot(dx, dy), max = 55;
    if (d > max) { joy.ox += dx * (1 - max / d); joy.oy += dy * (1 - max / d); dx *= max / d; dy *= max / d; }
    joy.x = dx / max; joy.y = dy / max;
  }
}, { passive: false });
const endTouch = (e) => { for (const t of e.changedTouches) if (t.identifier === joy.id) Object.assign(joy, { id: null, x: 0, y: 0, active: false }); };
canvas.addEventListener('touchend', endTouch);
canvas.addEventListener('touchcancel', endTouch);

function bindBtn(id, fn) {
  const el = $(id);
  el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); fn(); }, { passive: false });
  el.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
}
bindBtn('btn-gust', () => { if (dialog) advanceDialog(); else gust(); });
bindBtn('btn-action', () => actionPressed());
bindBtn('btn-pause', () => togglePause());
$('dialog').addEventListener('click', () => advanceDialog());
$('dialog').addEventListener('touchstart', (e) => { e.preventDefault(); advanceDialog(); }, { passive: false });

function togglePause() {
  if (!running) return;
  paused = !paused;
  $('pause').classList.toggle('hidden', !paused);
  if (paused) save();
}

// ---------- habilidade: Rajada ----------
function gustStats() {
  return S.gustLevel >= 2 ? { range: 230, cost: 16, half: 0.75, push: 520 } : { range: 165, cost: 24, half: 0.62, push: 420 };
}
function gust(dx, dy) {
  if (paused || dialog) return;
  if (S.gustLevel === 0) { toast('Você ainda não sabe dobrar o ar. Fale com a Mestra Nuvara.'); return; }
  const g = gustStats();
  if (player.cd > 0) return;
  if (S.p.st < g.cost) { toast('Sem fôlego! Espere recuperar.'); return; }
  if (dx === undefined) { dx = player.fx; dy = player.fy; }
  const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
  player.fx = dx; player.fy = dy;
  S.p.st -= g.cost; player.cd = 0.4;

  for (const e of enemies) {
    const vx = e.x - player.x, vy = e.y - player.y, d = Math.hypot(vx, vy);
    if (d > g.range + e.r) continue;
    const ang = Math.acos(clamp((vx * dx + vy * dy) / (d || 1), -1, 1));
    if (d > 30 && ang > g.half) continue;
    e.hp -= 1; e.hit = 0.18;
    e.kx += dx * g.push; e.ky += dy * g.push;
    floater(e.x, e.y - 20, '-1', '#dff7f9');
  }
  const dead = enemies.filter((e) => e.hp <= 0);
  for (const e of dead) {
    for (let i = 0; i < 18; i++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160, life: 0.9, max: 0.9, kind: 'smoke' });
    if (S.main === 1) {
      S.kills++;
      if (S.kills >= 3) { S.main = 2; toast('Fumarentos expulsos! Volte à Mestra Nuvara.'); }
      else toast(`Fumarento dissipado (${S.kills}/3)`);
    }
  }
  enemies = enemies.filter((e) => e.hp > 0);

  for (const gt of goats) {
    if (gt.secured) continue;
    const vx = gt.x - player.x, vy = gt.y - player.y, d = Math.hypot(vx, vy);
    if (d < g.range && Math.acos(clamp((vx * dx + vy * dy) / (d || 1), -1, 1)) < g.half) { gt.kx += dx * 260; gt.ky += dy * 260; }
  }

  for (let i = 0; i < 26; i++) {
    const a = Math.atan2(dy, dx) + (Math.random() - 0.5) * g.half * 1.6;
    const sp = 260 + Math.random() * 260;
    particles.push({ x: player.x + dx * 14, y: player.y + dy * 14, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: g.range / sp, max: g.range / sp, kind: 'wind' });
  }
  updateHud();
}

// ---------- interação ----------
function nearestInteractable() {
  let best = null, bd = 1e9;
  const consider = (obj, d, kind, label) => { if (d < bd) { bd = d; best = { obj, kind, label }; } };
  for (const n of NPCS) { const d = dist(player, n); if (d < 64) consider(n, d, 'npc', 'Falar'); }
  for (const g of goats) { const d = dist(player, g); if (!g.secured && !g.following && d < 56 && S.side >= 1) consider(g, d, 'goat', 'Chamar'); }
  for (const b of bushes) { const d = dist(player, b); if (b.berries && d < 46) consider(b, d, 'bush', 'Comer'); }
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
    it.obj.berries = false; it.obj.regrow = 60;
    S.p.hu = clamp(S.p.hu + 30, 0, 100); S.p.hp = clamp(S.p.hp + 8, 0, 100);
    floater(player.x, player.y - 24, '+30 fome', '#e8b65a');
    updateHud();
  }
}

function talkTo(n) {
  if (n.id === 'nuvara') {
    if (S.main === 0) {
      say(n.name, [
        'Ari! Até que enfim acordou. Os ventos estão estranhos hoje.',
        'Uma névoa cinzenta desceu do leste. Dela saem os Fumarentos, espíritos de fumaça que sufocam tudo o que respira.',
        'Nosso povo, o Povo do Sopro, não foge. Está na hora da sua primeira lição: a Rajada.',
        'Encha o peito e empurre o ar com o corpo inteiro. Cada Rajada gasta fôlego, então respire entre uma e outra.',
        'Expulse três Fumarentos dos arredores. Dentro da aldeia eles não entram: o vento daqui os repele.',
      ], () => { S.main = 1; S.gustLevel = Math.max(S.gustLevel, 1); toast('Nova habilidade: Rajada (Espaço, clique ou botão)'); updateHud(true); });
    } else if (S.main === 1) {
      say(n.name, [`Ainda faltam ${3 - S.kills} Fumarentos. Coma frutas silvestres quando a fome apertar, e não se afaste demais à noite.`]);
    } else if (S.main === 2) {
      say(n.name, [
        'Você voltou inteiro, e com o vento obedecendo. Estou orgulhosa.',
        'Mas a névoa não para de crescer. Ela vem do Lago Espelhado, além da floresta do leste.',
        'Dizem que lá vive uma andarilha que conversa com a água. Se o ar sozinho não bastar... talvez ela possa te ensinar.',
        '(Fim do protótipo. A jornada pela água, terra e fogo continua nas próximas versões!)',
      ], () => { S.main = 3; toast('Capítulo 1 concluído!'); updateHud(true); save(); });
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
function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.add('show'); toastT = 3; }
function floater(x, y, text, color) { floaters.push({ x, y, text, color, life: 1 }); }

// ---------- atualização ----------
function darkness() {
  const sun = Math.cos((S.time - 0.5) * Math.PI * 2); // 1 ao meio-dia, -1 à meia-noite
  return clamp((0.2 - sun) / 0.85, 0, 0.78);
}

function update(dt) {
  S.time += dt / DAY_LEN;
  if (S.time >= 1) { S.time -= 1; S.day++; toast(`Dia ${S.day}`); }

  // movimento do jogador
  let mx = 0, my = 0;
  if (keys.KeyW || keys.ArrowUp) my -= 1;
  if (keys.KeyS || keys.ArrowDown) my += 1;
  if (keys.KeyA || keys.ArrowLeft) mx -= 1;
  if (keys.KeyD || keys.ArrowRight) mx += 1;
  if (joy.active) { mx += joy.x; my += joy.y; }
  const ml = Math.hypot(mx, my);
  if (ml > 1) { mx /= ml; my /= ml; }
  const speed = 150 * (S.p.hu <= 0 ? 0.75 : 1);
  if (ml > 0.15) { player.fx = mx / (ml || 1); player.fy = my / (ml || 1); player.walk += dt * 10 * Math.min(ml, 1); }
  player.x += mx * speed * dt; player.y += my * speed * dt;
  player.x += player.vx * dt; player.y += player.vy * dt;
  player.vx *= Math.exp(-8 * dt); player.vy *= Math.exp(-8 * dt);
  collide(player);
  for (const g of goats) { // empurra cabras levemente ao encostar
    const d = dist(player, g), m = player.r + g.r;
    if (d < m && d > 0) { g.x += (g.x - player.x) / d * (m - d); g.y += (g.y - player.y) / d * (m - d); }
  }

  // sobrevivência
  const safe = inVillage(player);
  S.p.st = clamp(S.p.st + (safe ? 30 : 18) * dt, 0, 100);
  S.p.hu = clamp(S.p.hu - 0.38 * dt, 0, 100);
  if (S.p.hu <= 0) S.p.hp -= 1.5 * dt;
  else if (S.p.hu > 50 && safe) S.p.hp = clamp(S.p.hp + 3 * dt, 0, 100);
  player.inv = Math.max(0, player.inv - dt);
  player.cd = Math.max(0, player.cd - dt);

  for (const b of bushes) if (!b.berries) { b.regrow -= dt; if (b.regrow <= 0) b.berries = true; }

  // inimigos
  const night = isNight();
  const target = night ? 12 : 6;
  spawnT -= dt;
  if (spawnT <= 0) { spawnT = night ? 2 : 4; if (enemies.length < target) spawnEnemy(); }
  if (!night && enemies.length > target) {
    enemies = enemies.filter((e) => dist(e, player) < 1000 || Math.random() > 0.01);
  }
  for (const e of enemies) {
    e.t -= dt; e.phase += dt; e.hit = Math.max(0, e.hit - dt);
    const dp = dist(e, player);
    let sp;
    if (dp < 290 && !safe) {
      e.dx = (player.x - e.x) / dp; e.dy = (player.y - e.y) / dp; sp = night ? 112 : 92;
    } else {
      if (e.t <= 0) { const a = Math.random() * Math.PI * 2; e.dx = Math.cos(a); e.dy = Math.sin(a); e.t = 1.5 + Math.random() * 2; }
      sp = 40;
    }
    e.x += (e.dx * sp + e.kx) * dt; e.y += (e.dy * sp + e.ky) * dt;
    e.kx *= Math.exp(-5 * dt); e.ky *= Math.exp(-5 * dt);
    collide(e);
    const dv = Math.hypot(e.x - VILLAGE.x, e.y - VILLAGE.y), lim = VILLAGE.r + 24;
    if (dv < lim) { e.x = VILLAGE.x + (e.x - VILLAGE.x) / dv * lim; e.y = VILLAGE.y + (e.y - VILLAGE.y) / dv * lim; }
    if (dp < e.r + player.r && player.inv <= 0) {
      S.p.hp -= 12; player.inv = 1;
      player.vx += (player.x - e.x) / dp * 320; player.vy += (player.y - e.y) / dp * 320;
      floater(player.x, player.y - 24, '-12', '#ff8a80');
    }
  }

  // cabras
  let securedNow = 0;
  for (const g of goats) {
    g.t -= dt;
    const inside = g.x > PEN.x + 14 && g.x < PEN.x + PEN.w - 14 && g.y > PEN.y + 14 && g.y < PEN.y + PEN.h - 14;
    if (inside && !g.secured) { g.secured = true; g.following = false; toast('Uma cabra está segura no cercado!'); }
    if (g.secured) {
      securedNow++;
      if (g.t <= 0) { const a = Math.random() * Math.PI * 2; g.dx = Math.cos(a) * 14; g.dy = Math.sin(a) * 14; g.t = 1 + Math.random() * 2; }
      g.x = clamp(g.x + g.dx * dt, PEN.x + 16, PEN.x + PEN.w - 16); g.y = clamp(g.y + g.dy * dt, PEN.y + 16, PEN.y + PEN.h - 16);
      continue;
    }
    if (g.following) {
      const d = dist(g, player);
      if (d > 600) { g.following = false; toast('A cabra se perdeu de você...'); }
      else if (d > 46) { g.x += (player.x - g.x) / d * 145 * dt; g.y += (player.y - g.y) / d * 145 * dt; }
    } else {
      if (g.t <= 0) { const a = Math.random() * Math.PI * 2; g.dx = Math.cos(a) * 22; g.dy = Math.sin(a) * 22; g.t = 1 + Math.random() * 3; }
      g.x += g.dx * dt; g.y += g.dy * dt;
    }
    g.x += g.kx * dt; g.y += g.ky * dt; g.kx *= Math.exp(-5 * dt); g.ky *= Math.exp(-5 * dt);
    collide(g);
  }
  if (S.side === 1 && securedNow >= 3) { S.side = 2; toast('Todas as cabras voltaram! Fale com Seu Bento.'); }

  // partículas e textos
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; if (p.kind === 'smoke') { p.vx *= 0.96; p.vy *= 0.96; } }
  particles = particles.filter((p) => p.life > 0);
  for (const f of floaters) { f.y -= 30 * dt; f.life -= dt; }
  floaters = floaters.filter((f) => f.life > 0);

  // desmaio
  if (S.p.hp <= 0) {
    S.p.hp = 60; S.p.hu = Math.max(S.p.hu, 50); S.p.st = 100;
    player.x = SPAWN.x; player.y = SPAWN.y; player.vx = player.vy = 0;
    goats.forEach((g) => { g.following = false; });
    say('Mestra Nuvara', ['Você desmaiou lá fora e um pastor te trouxe de volta. Descanse, coma alguma coisa e tente de novo.']);
  }

  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('show'); }
  saveT -= dt; if (saveT <= 0) { saveT = 5; save(); }
  updateHud();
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

  const it = running && !dialog ? nearestInteractable() : null;
  const btn = $('btn-action');
  if (it) { btn.textContent = it.label; btn.classList.remove('hidden'); } else btn.classList.add('hidden');
  $('btn-gust').style.opacity = S.gustLevel ? (S.p.st >= gustStats().cost ? 1 : 0.5) : 0.35;
}

function objective() {
  const nuv = NPCS[0], ben = NPCS[1];
  if (S.main === 0 || S.main === 2) return nuv;
  if (S.side === 1) {
    if (goats.some((g) => g.following)) return { x: PEN.x - 20, y: PEN.y + PEN.h / 2 };
    let best = null, bd = 1e9;
    for (const g of goats) if (!g.secured) { const d = dist(g, player); if (d < bd) { bd = d; best = g; } }
    if (best) return best;
  }
  if (S.side === 0 && S.main === 3) return ben;
  if (S.side === 2) return ben;
  return null;
}

// ---------- desenho ----------
function camera() { return { x: player.x, y: player.y }; }

function draw() {
  const c = camera();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#3d4a3a'; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.scale(SCALE, SCALE); ctx.translate(-c.x, -c.y);
  const vw = W / SCALE / 2 + 80, vh = H / SCALE / 2 + 80;
  const vis = (x, y, m = 0) => x > c.x - vw - m && x < c.x + vw + m && y > c.y - vh - m && y < c.y + vh + m;

  // chão
  ctx.fillStyle = '#6fa35a'; ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  for (const d of deco) {
    if (!vis(d.x, d.y)) continue;
    if (d.t === 0) { ctx.strokeStyle = '#5c8f4a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(d.x - 4 * d.s, d.y); ctx.lineTo(d.x - 2 * d.s, d.y - 7 * d.s); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + 1, d.y - 9 * d.s); ctx.moveTo(d.x + 4 * d.s, d.y); ctx.lineTo(d.x + 3 * d.s, d.y - 6 * d.s); ctx.stroke(); }
    else { ctx.fillStyle = d.t === 1 ? '#f3e7a1' : '#e9a0c0'; ctx.beginPath(); ctx.arc(d.x, d.y, 2.6 * d.s, 0, 7); ctx.fill(); }
  }
  // lagos
  for (const l of LAKES) {
    if (!vis(l.x, l.y, l.r)) continue;
    ctx.fillStyle = '#d9c995'; ctx.beginPath(); ctx.arc(l.x, l.y, l.r + 12, 0, 7); ctx.fill();
    ctx.fillStyle = '#3f86b8'; ctx.beginPath(); ctx.arc(l.x, l.y, l.r, 0, 7); ctx.fill();
    ctx.fillStyle = '#5aa0cf'; ctx.beginPath(); ctx.arc(l.x - l.r * 0.15, l.y - l.r * 0.15, l.r * 0.72, 0, 7); ctx.fill();
    const t = performance.now() / 1000;
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) { const a = i * 1.3 + t * 0.2; const rx = l.x + Math.cos(a) * l.r * 0.5, ry = l.y + Math.sin(a * 1.7) * l.r * 0.5; ctx.beginPath(); ctx.moveTo(rx - 10, ry); ctx.quadraticCurveTo(rx, ry - 4, rx + 10, ry); ctx.stroke(); }
  }
  // aldeia
  if (vis(VILLAGE.x, VILLAGE.y, VILLAGE.r)) {
    ctx.fillStyle = '#b9ad7e'; ctx.beginPath(); ctx.arc(VILLAGE.x, VILLAGE.y, VILLAGE.r, 0, 7); ctx.fill();
    ctx.fillStyle = '#c8bd8f'; ctx.beginPath(); ctx.arc(VILLAGE.x, VILLAGE.y, VILLAGE.r - 30, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 3; ctx.setLineDash([10, 14]);
    ctx.beginPath(); ctx.arc(VILLAGE.x, VILLAGE.y, VILLAGE.r - 8, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    // espiral de vento pintada no chão
    ctx.strokeStyle = 'rgba(120,190,200,.45)'; ctx.lineWidth = 5; ctx.beginPath();
    for (let a = 0; a < 12; a += 0.1) { const r = 6 + a * 7; const x = VILLAGE.x + Math.cos(a) * r, y = VILLAGE.y + 40 + Math.sin(a) * r * 0.6; a === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.stroke();
  }
  // arbustos
  for (const b of bushes) {
    if (!vis(b.x, b.y)) continue;
    ctx.fillStyle = '#3f7a3a'; ctx.beginPath(); ctx.arc(b.x - 7, b.y, 11, 0, 7); ctx.arc(b.x + 7, b.y, 11, 0, 7); ctx.arc(b.x, b.y - 7, 12, 0, 7); ctx.fill();
    if (b.berries) { ctx.fillStyle = '#d6405a'; for (const [ox, oy] of [[-8, -3], [5, -9], [8, 3], [-2, 4], [0, -2]]) { ctx.beginPath(); ctx.arc(b.x + ox, b.y + oy, 3.2, 0, 7); ctx.fill(); } }
  }
  // cercado
  if (vis(PEN.x + PEN.w / 2, PEN.y + PEN.h / 2, 200)) {
    ctx.fillStyle = '#a8b468'; ctx.fillRect(PEN.x, PEN.y, PEN.w, PEN.h);
    ctx.strokeStyle = '#7a5532'; ctx.lineWidth = 4;
    const mid = PEN.y + PEN.h / 2;
    ctx.beginPath();
    ctx.moveTo(PEN.x, mid - 40); ctx.lineTo(PEN.x, PEN.y); ctx.lineTo(PEN.x + PEN.w, PEN.y); ctx.lineTo(PEN.x + PEN.w, PEN.y + PEN.h); ctx.lineTo(PEN.x, PEN.y + PEN.h); ctx.lineTo(PEN.x, mid + 40);
    ctx.stroke();
    ctx.fillStyle = '#5e3f22'; for (const p of posts) { ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, 7); ctx.fill(); }
  }

  // objetos com ordenação por profundidade
  const list = [];
  for (const t of trees) if (vis(t.x, t.y, 40)) list.push({ y: t.y, f: () => drawTree(t) });
  for (const r of rocks) if (vis(r.x, r.y)) list.push({ y: r.y, f: () => drawRock(r) });
  for (const h of HUTS) if (vis(h.x, h.y, 60)) list.push({ y: h.y, f: () => drawHut(h) });
  if (vis(VILLAGE.x, VILLAGE.y)) list.push({ y: VILLAGE.y - 40, f: drawWindStone });
  for (const n of NPCS) if (vis(n.x, n.y)) list.push({ y: n.y, f: () => drawNpc(n) });
  for (const g of goats) if (vis(g.x, g.y)) list.push({ y: g.y, f: () => drawGoat(g) });
  for (const e of enemies) if (vis(e.x, e.y)) list.push({ y: e.y, f: () => drawEnemy(e) });
  list.push({ y: player.y, f: drawPlayer });
  list.sort((a, b) => a.y - b.y);
  for (const o of list) o.f();

  // partículas
  for (const p of particles) {
    const a = p.life / p.max;
    if (p.kind === 'wind') {
      ctx.strokeStyle = `rgba(235,252,255,${a * 0.9})`; ctx.lineWidth = 2.5; ctx.beginPath();
      ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05); ctx.stroke();
    } else { ctx.fillStyle = `rgba(110,100,120,${a * 0.6})`; ctx.beginPath(); ctx.arc(p.x, p.y, 6 + (1 - a) * 10, 0, 7); ctx.fill(); }
  }
  ctx.font = 'bold 14px system-ui'; ctx.textAlign = 'center';
  for (const f of floaters) { ctx.globalAlpha = clamp(f.life, 0, 1); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y); }
  ctx.globalAlpha = 1;

  // borda do mundo (montanhas)
  ctx.fillStyle = '#4b4f57';
  ctx.fillRect(-400, -400, WORLD.w + 800, 440); ctx.fillRect(-400, WORLD.h - 40, WORLD.w + 800, 440);
  ctx.fillRect(-400, 0, 440, WORLD.h); ctx.fillRect(WORLD.w - 40, 0, 440, WORLD.h);
  ctx.restore();

  drawDarkness(c);
  drawArrow(c);
  drawJoystick();
}

function drawTree(t) {
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(t.x, t.y + 6, t.size * 0.8, t.size * 0.35, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#6b4a2b'; ctx.fillRect(t.x - 5, t.y - 16, 10, 20);
  const g = t.shade < 0.5 ? ['#2f6b35', '#3f8a45'] : ['#356b2f', '#4c9440'];
  ctx.fillStyle = g[0]; ctx.beginPath(); ctx.arc(t.x, t.y - 26, t.size, 0, 7); ctx.fill();
  ctx.fillStyle = g[1]; ctx.beginPath(); ctx.arc(t.x - t.size * 0.25, t.y - 32, t.size * 0.62, 0, 7); ctx.fill();
}
function drawRock(r) {
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(r.x, r.y + 4, r.r, r.r * 0.45, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#8a8f96'; ctx.beginPath(); ctx.ellipse(r.x, r.y - r.r * 0.3, r.r, r.r * 0.8, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#a9aeb5'; ctx.beginPath(); ctx.ellipse(r.x - r.r * 0.3, r.y - r.r * 0.55, r.r * 0.45, r.r * 0.3, 0, 0, 7); ctx.fill();
}
function drawHut(h) {
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(h.x, h.y + 8, h.r + 6, h.r * 0.5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#d9c7a0'; ctx.fillRect(h.x - h.r * 0.8, h.y - h.r * 0.6, h.r * 1.6, h.r * 0.8);
  ctx.fillStyle = '#5a3c22'; ctx.fillRect(h.x - 7, h.y - 14, 14, 14);
  ctx.fillStyle = h.roof; ctx.beginPath(); ctx.moveTo(h.x - h.r - 8, h.y - h.r * 0.5); ctx.lineTo(h.x, h.y - h.r * 1.9); ctx.lineTo(h.x + h.r + 8, h.y - h.r * 0.5); ctx.closePath(); ctx.fill();
  // bandeirinha de vento
  const t = performance.now() / 300 + h.x;
  ctx.strokeStyle = '#4a3a2a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(h.x, h.y - h.r * 1.9); ctx.lineTo(h.x, h.y - h.r * 1.9 - 18); ctx.stroke();
  ctx.fillStyle = '#9fe3ea'; ctx.beginPath(); ctx.moveTo(h.x, h.y - h.r * 1.9 - 18); ctx.lineTo(h.x + 16, h.y - h.r * 1.9 - 14 + Math.sin(t) * 3); ctx.lineTo(h.x, h.y - h.r * 1.9 - 10); ctx.fill();
}
function drawWindStone() {
  const x = VILLAGE.x, y = VILLAGE.y - 40;
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(x, y + 4, 22, 9, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#9aa3ad'; ctx.beginPath(); ctx.moveTo(x - 18, y + 2); ctx.lineTo(x - 10, y - 50); ctx.lineTo(x + 10, y - 56); ctx.lineTo(x + 18, y + 2); ctx.closePath(); ctx.fill();
  const t = performance.now() / 1000;
  ctx.strokeStyle = `rgba(159,227,234,${0.6 + Math.sin(t * 2) * 0.3})`; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y - 28, 9, t, t + 4.5); ctx.stroke();
}
function drawPerson(x, y, robe, hair, opts = {}) {
  ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(x, y + 2, 12, 5, 0, 0, 7); ctx.fill();
  const bob = opts.bob || 0;
  ctx.fillStyle = robe; ctx.beginPath(); ctx.moveTo(x - 11, y); ctx.lineTo(x - 8, y - 22 + bob); ctx.lineTo(x + 8, y - 22 + bob); ctx.lineTo(x + 11, y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c48a5c'; ctx.beginPath(); ctx.arc(x, y - 29 + bob, 8, 0, 7); ctx.fill();
  ctx.fillStyle = hair; ctx.beginPath(); ctx.arc(x, y - 32 + bob, 8, Math.PI, 0); ctx.fill();
  if (opts.hat) { ctx.fillStyle = '#c9a25a'; ctx.beginPath(); ctx.ellipse(x, y - 35 + bob, 14, 4, 0, 0, 7); ctx.fill(); ctx.fillRect(x - 6, y - 42 + bob, 12, 7); }
}
function drawNpc(n) {
  drawPerson(n.x, n.y, n.robe, n.hair, { hat: n.hat });
  let mark = null;
  if (n.id === 'nuvara' && (S.main === 0 || S.main === 2)) mark = S.main === 0 ? '!' : '?';
  if (n.id === 'bento' && (S.side === 0 || S.side === 2)) mark = S.side === 0 ? '!' : '?';
  if (mark) {
    const b = Math.sin(performance.now() / 250) * 3;
    ctx.fillStyle = n.id === 'nuvara' ? '#9fe3ea' : '#f2c14e';
    ctx.font = 'bold 22px system-ui'; ctx.textAlign = 'center'; ctx.fillText(mark, n.x, n.y - 48 + b);
  }
}
function drawPlayer() {
  const x = player.x, y = player.y;
  const blink = player.inv > 0 && Math.floor(player.inv * 12) % 2 === 0;
  if (blink) ctx.globalAlpha = 0.45;
  // lenço que balança ao vento, sempre para trás do movimento
  const t = performance.now() / 160;
  ctx.strokeStyle = '#3fb7a8'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y - 22);
  ctx.quadraticCurveTo(x - player.fx * 14 + Math.sin(t) * 4, y - 22 - player.fy * 14, x - player.fx * 24 + Math.sin(t + 1) * 6, y - 18 - player.fy * 22);
  ctx.stroke(); ctx.lineCap = 'butt';
  drawPerson(x, y, '#e8d9b0', '#2b2118', { bob: Math.sin(player.walk) * 1.2 });
  // faixa azul-clara no peito (símbolo do Povo do Sopro)
  ctx.fillStyle = '#3fb7a8'; ctx.fillRect(x - 8, y - 16, 16, 4);
  // olhar na direção do movimento
  ctx.fillStyle = '#2b2118'; ctx.beginPath(); ctx.arc(x + player.fx * 4 - 2.5, y - 29 + player.fy * 2, 1.4, 0, 7); ctx.arc(x + player.fx * 4 + 2.5, y - 29 + player.fy * 2, 1.4, 0, 7); ctx.fill();
  ctx.globalAlpha = 1;
}
function drawEnemy(e) {
  const t = e.phase;
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(e.x, e.y + 4, 16, 6, 0, 0, 7); ctx.fill();
  const base = e.hit > 0 ? '#ffffff' : '#5d5568';
  ctx.fillStyle = base;
  for (let i = 0; i < 5; i++) {
    const a = t * 2 + i * 1.25;
    ctx.globalAlpha = e.hit > 0 ? 1 : 0.85;
    ctx.beginPath(); ctx.arc(e.x + Math.cos(a) * 7, e.y - 16 + Math.sin(a) * 5, 11 + Math.sin(t * 3 + i) * 2, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 0.6; ctx.fillStyle = '#7a7186';
  ctx.beginPath(); ctx.arc(e.x + Math.sin(t) * 4, e.y - 34 - Math.abs(Math.sin(t * 1.5)) * 6, 6, 0, 7); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffb347';
  ctx.beginPath(); ctx.arc(e.x - 5, e.y - 18, 2.6, 0, 7); ctx.arc(e.x + 5, e.y - 18, 2.6, 0, 7); ctx.fill();
  // vida
  for (let i = 0; i < e.hp; i++) { ctx.fillStyle = '#ffb347'; ctx.fillRect(e.x - 9 + i * 7, e.y - 44, 5, 3); }
}
function drawGoat(g) {
  const x = g.x, y = g.y;
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(x, y + 2, 13, 5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#f2efe6'; ctx.beginPath(); ctx.ellipse(x, y - 10, 13, 9, 0, 0, 7); ctx.fill();
  const dir = (g.following ? player.x - x : g.dx) >= 0 ? 1 : -1;
  ctx.beginPath(); ctx.arc(x + dir * 12, y - 17, 6, 0, 7); ctx.fill();
  ctx.strokeStyle = '#8c7a5a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + dir * 10, y - 22); ctx.lineTo(x + dir * 7, y - 28); ctx.moveTo(x + dir * 14, y - 22); ctx.lineTo(x + dir * 13, y - 28); ctx.stroke();
  ctx.fillStyle = '#3a3a3a'; ctx.fillRect(x - 9, y - 3, 3, 5); ctx.fillRect(x + 6, y - 3, 3, 5);
  if (g.following || g.secured) { ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(x + dir * 9, y - 9, 2.6, 0, 7); ctx.fill(); }
}

function drawDarkness(c) {
  const a = darkness();
  if (a <= 0.01) return;
  dctx.setTransform(1, 0, 0, 1, 0, 0);
  dctx.globalCompositeOperation = 'source-over';
  dctx.clearRect(0, 0, dark.width, dark.height);
  dctx.fillStyle = `rgba(12,16,44,${a})`; dctx.fillRect(0, 0, dark.width, dark.height);
  dctx.globalCompositeOperation = 'destination-out';
  const light = (wx, wy, r) => {
    const sx = (W / 2 + (wx - c.x) * SCALE) * DPR, sy = (H / 2 + (wy - c.y) * SCALE) * DPR, rr = r * SCALE * DPR;
    const g = dctx.createRadialGradient(sx, sy, rr * 0.2, sx, sy, rr);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = g; dctx.beginPath(); dctx.arc(sx, sy, rr, 0, 7); dctx.fill();
  };
  light(player.x, player.y - 10, 190);
  if (Math.hypot(VILLAGE.x - c.x, VILLAGE.y - c.y) < 1200) { light(VILLAGE.x, VILLAGE.y, 260); for (const h of HUTS) light(h.x, h.y, 90); }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(dark, 0, 0);
  // olhos dos Fumarentos brilham no escuro
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = `rgba(255,170,70,${a})`;
  for (const e of enemies) {
    const sx = W / 2 + (e.x - c.x) * SCALE, sy = H / 2 + (e.y - 18 - c.y) * SCALE;
    if (sx < -20 || sy < -20 || sx > W + 20 || sy > H + 20) continue;
    ctx.beginPath(); ctx.arc(sx - 5 * SCALE, sy, 2.6 * SCALE, 0, 7); ctx.arc(sx + 5 * SCALE, sy, 2.6 * SCALE, 0, 7); ctx.fill();
  }
}

function drawArrow(c) {
  const o = objective();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (!o) return;
  const sx = W / 2 + (o.x - c.x) * SCALE, sy = H / 2 + (o.y - c.y) * SCALE;
  const m = 46;
  if (sx > m && sx < W - m && sy > m + 60 && sy < H - m) return; // alvo já está na tela
  const ang = Math.atan2(sy - H / 2, sx - W / 2);
  const rx = W / 2 - m, ry = H / 2 - m - 30;
  const k = Math.min(Math.abs(rx / Math.cos(ang)), Math.abs(ry / Math.sin(ang)));
  const ax = W / 2 + Math.cos(ang) * k, ay = H / 2 + 15 + Math.sin(ang) * k;
  ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
  ctx.fillStyle = 'rgba(16,26,32,.65)'; ctx.beginPath(); ctx.arc(0, 0, 18, 0, 7); ctx.fill();
  ctx.fillStyle = '#9fe3ea'; ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-6, -8); ctx.lineTo(-2, 0); ctx.lineTo(-6, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#dff7f9'; ctx.font = '11px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(Math.round(dist(o, player) / 10) + ' m', ax, ay + 32);
}

function drawJoystick() {
  if (!joy.active) return;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.beginPath(); ctx.arc(joy.ox, joy.oy, 55, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.arc(joy.ox + joy.x * 55, joy.oy + joy.y * 55, 24, 0, 7); ctx.fill();
}

// ---------- laço principal ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (running) {
    if (!paused && !dialog) update(dt);
    draw();
  }
  requestAnimationFrame(frame);
}

// ---------- tela inicial ----------
buildWorld();
const existing = loadSave();
if (existing) $('btn-continue').classList.remove('hidden');
$('btn-continue').addEventListener('click', () => startGame(Object.assign(freshState(), loadSave() || {})));
$('btn-new').addEventListener('click', () => startGame(freshState()));
$('btn-resume').addEventListener('click', () => togglePause());
$('btn-restart').addEventListener('click', () => {
  try { localStorage.removeItem('elementar-save-v1'); } catch (e) { /* ignorado */ }
  location.reload();
});
document.addEventListener('visibilitychange', () => { if (document.hidden && running) { save(); if (!paused) togglePause(); } });
requestAnimationFrame(frame);

// para testes automatizados
window.__elementar = { get state() { return S; }, player, get enemies() { return enemies; }, get goats() { return goats; }, startGame, freshState, gust, actionPressed, talkTo, NPCS, PEN };
