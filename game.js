'use strict';
/* =========================================================
   JUNGLE ESCAPE 3D — Etapas 1 e 2
   Estrutura, cena 3D, personagem, câmera, pista infinita,
   três faixas, salto, deslizamento e controles.
   ========================================================= */

const CFG = {
  laneWidth: 2.4,
  segLen: 40,
  segCount: 6,
  baseSpeed: 14,
  maxSpeed: 34,
  accel: 0.12,           // m/s por metro percorrido
  gravity: 38,
  jumpVel: 13.5,
  slideTime: 0.75,
  laneSmooth: 14,        // maior = troca de faixa mais rápida
  treesPerSide: 6
};

const IS_TOUCH = matchMedia('(pointer:coarse)').matches;

/* ---------- Estado ---------- */
const State = { MENU: 'menu', PLAY: 'play', PAUSE: 'pause', OVER: 'over' };
const game = {
  state: State.MENU,
  speed: CFG.baseSpeed,
  distance: 0,
  time: 0,
  crashT: 0, shake: 0, cause: ''
};

/* ---------- Renderer, cena, luzes ---------- */
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !IS_TOUCH, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, IS_TOUCH ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const SKY = 0x9fd3b0;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 35, 135);

const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 220);
camera.position.set(0, 4, 7);

scene.add(new THREE.HemisphereLight(0xdff5e0, 0x3a5a2e, 0.85));
const sun = new THREE.DirectionalLight(0xfff2cf, 1.0);
sun.position.set(8, 16, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -30, near: 1, far: 50 });
scene.add(sun, sun.target);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 0.8 ? 78 : 65;   // retrato: mais campo de visão
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

/* ---------- Materiais e geometrias compartilhados ---------- */
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9, ...extra });
const M = {
  path: mat(0x8a7a5c), pathDark: mat(0x6e6048), grass: mat(0x3f7a3a),
  trunk: mat(0x5b3d24), leaf1: mat(0x2f8a3c), leaf2: mat(0x3fa04a), stone: mat(0x7d8280),
  skin: mat(0xe0a878), shirt: mat(0xc9a24a), pants: mat(0x5a4a34), boots: mat(0x2c2118),
  hair: mat(0x3a2414), pack: mat(0x8a3a24), hat: mat(0x6b4a28)
};
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 7),
  cone: new THREE.ConeGeometry(0.5, 1, 7),
  sph: new THREE.SphereGeometry(0.5, 10, 8),
  rock: new THREE.DodecahedronGeometry(0.5, 0)
};
function part(geo, material, sx, sy, sz, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, material);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  return m;
}

/* ---------- Pista infinita (segmentos reaproveitados) ---------- */
const segments = [];
const trackRoot = new THREE.Group();
scene.add(trackRoot);

function buildSegment() {
  const g = new THREE.Group();
  const L = CFG.segLen, W = CFG.laneWidth * 3;

  const path = part(G.box, M.path, W + 0.6, 0.4, L, 0, -0.2, 0, false);
  path.receiveShadow = true;
  g.add(path);
  for (const s of [-1, 1]) {       // laterais de grama
    const side = part(G.box, M.grass, 60, 0.4, L, s * (W / 2 + 30.3), -0.25, 0, false);
    side.receiveShadow = true;
    g.add(side);
    const curb = part(G.box, M.pathDark, 0.5, 0.5, L, s * (W / 2 + 0.3), -0.05, 0, false);
    g.add(curb);
  }
  for (const s of [-1, 1]) {       // divisórias de faixa (placas de pedra)
    for (let i = 0; i < 8; i++) {
      const tile = part(G.box, M.pathDark, 0.12, 0.02, 2.6, s * CFG.laneWidth / 2 * 1, 0.01, -L / 2 + 2.5 + i * 5, false);
      tile.position.x = s * CFG.laneWidth / 2;
      g.add(tile);
    }
  }

  // decoração lateral (posições sorteadas a cada reciclagem)
  g.userData.decor = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < CFG.treesPerSide; i++) {
      const tree = new THREE.Group();
      tree.add(part(G.cyl, M.trunk, 0.7, 5, 0.7, 0, 2.5, 0));
      tree.add(part(G.cone, M.leaf1, 4, 4.2, 4, 0, 6, 0));
      tree.add(part(G.cone, M.leaf2, 3.1, 3.4, 3.1, 0, 8.2, 0));
      tree.userData.side = s;
      g.add(tree);
      g.userData.decor.push(tree);
    }
    for (let i = 0; i < 3; i++) {
      const rock = part(G.rock, M.stone, 1, 1, 1);
      rock.userData.side = s;
      rock.userData.isRock = true;
      g.add(rock);
      g.userData.decor.push(rock);
    }
  }
  return g;
}

function scatter(seg) {
  const W = CFG.laneWidth * 3, L = CFG.segLen;
  seg.userData.decor.forEach((d, i) => {
    const s = d.userData.side;
    const t = ((i % (CFG.treesPerSide + 3)) + Math.random() * 0.9) / (CFG.treesPerSide + 3);
    d.position.z = -L / 2 + t * L;
    if (d.userData.isRock) {
      const k = 0.6 + Math.random() * 1.4;
      d.scale.set(k * 1.3, k, k * 1.1);
      d.position.set(s * (W / 2 + 1.6 + Math.random() * 6), k * 0.3, d.position.z);
      d.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    } else {
      const k = 0.8 + Math.random() * 0.7;
      d.scale.setScalar(k);
      d.position.x = s * (W / 2 + 3 + Math.random() * 14);
      d.rotation.y = Math.random() * 6;
    }
  });
}

function initTrack() {
  for (let i = 0; i < CFG.segCount; i++) {
    const seg = buildSegment();
    seg.position.z = -i * CFG.segLen + CFG.segLen;   // do player (z≈+40) até o horizonte
    scatter(seg);
    trackRoot.add(seg);
    segments.push(seg);
  }
}

function scrollTrack(dz) {
  for (const seg of segments) {
    seg.position.z += dz;
    if (seg.position.z > CFG.segLen * 1.5) {         // passou da câmera: vai pro fim da fila
      let minZ = Infinity;
      for (const s of segments) minZ = Math.min(minZ, s.position.z);
      seg.position.z = minZ - CFG.segLen;
      scatter(seg);
    }
  }
}

/* ---------- Personagem (explorador) ---------- */
const player = {
  root: new THREE.Group(),   // posição no mundo
  rig: new THREE.Group(),    // inclinação / deslizamento
  armL: null, armR: null, legL: null, legR: null, head: null,
  lane: 0, x: 0, y: 0, vy: 0,
  jumping: false, sliding: false, slideT: 0,
  runPhase: 0, tilt: 0
};

function limb(width, length, material, x, y, tipMat) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, 0);
  pivot.add(part(G.box, material, width, length, width, 0, -length / 2, 0));
  if (tipMat) pivot.add(part(G.box, tipMat, width * 1.15, length * 0.28, width * 1.5, 0, -length * 0.9, 0.04));
  return pivot;
}

function buildPlayer() {
  const rig = player.rig;
  rig.add(part(G.box, M.shirt, 0.8, 0.85, 0.42, 0, 1.3, 0));                 // torso
  rig.add(part(G.box, M.pants, 0.8, 0.3, 0.42, 0, 0.8, 0));                  // cintura
  rig.add(part(G.box, M.pack, 0.62, 0.7, 0.3, 0, 1.3, 0.36));                // mochila
  rig.add(part(G.box, M.hair, 0.04, 0.04, 0.04, 0, 0, 0, false));            // âncora

  const head = new THREE.Group();
  head.position.set(0, 1.95, 0);
  head.add(part(G.sph, M.skin, 0.55, 0.58, 0.55));
  head.add(part(G.sph, M.hair, 0.58, 0.34, 0.58, 0, 0.14, 0.04));            // cabelo
  head.add(part(G.cyl, M.hat, 0.9, 0.06, 0.9, 0, 0.27, 0));                  // aba do chapéu
  head.add(part(G.cyl, M.hat, 0.5, 0.2, 0.5, 0, 0.36, 0));                   // copa
  head.add(part(G.sph, M.hair, 0.07, 0.07, 0.07, -0.12, 0.03, -0.26, false)); // olhos
  head.add(part(G.sph, M.hair, 0.07, 0.07, 0.07, 0.12, 0.03, -0.26, false));
  rig.add(head);
  player.head = head;

  player.armL = limb(0.2, 0.8, M.shirt, -0.52, 1.68, M.skin);
  player.armR = limb(0.2, 0.8, M.shirt, 0.52, 1.68, M.skin);
  player.legL = limb(0.28, 0.85, M.pants, -0.2, 0.85, M.boots);
  player.legR = limb(0.28, 0.85, M.pants, 0.2, 0.85, M.boots);
  rig.add(player.armL, player.armR, player.legL, player.legR);

  rig.rotation.order = 'YXZ';
  player.root.add(rig);
  scene.add(player.root);
}

/* ---------- Obstáculos (pool de objetos reaproveitados) ---------- */
const OM = { stoneDk: mat(0x5d625f), wood: mat(0x9a6a36), woodDk: mat(0x6b4524), pit: mat(0x0d0a08), moss: mat(0x4a6a3a) };
const OB = {
  rock: { hd: 0.8, y0: 0, y1: 2.5, build() {            // desviar de faixa
    const g = new THREE.Group();
    g.add(part(G.rock, M.stone, 2.0, 2.5, 1.7, 0, 1.1, 0));
    g.add(part(G.rock, OM.stoneDk, 1.1, 1.3, 1.1, 0.7, 0.5, 0.5));
    g.add(part(G.rock, OM.moss, 1.2, 0.5, 1.0, -0.2, 2.1, 0));
    return g; } },
  log: { hd: 0.45, y0: 0, y1: 0.8, build() {            // saltar
    const g = new THREE.Group();
    const l = part(G.cyl, M.trunk, 0.85, 2.1, 0.85, 0, 0.42, 0); l.rotation.z = Math.PI / 2;
    g.add(l, part(G.cyl, OM.woodDk, 0.3, 0.5, 0.3, 0.5, 0.85, 0));
    return g; } },
  crate: { hd: 0.75, y0: 0, y1: 1.1, build() {         // saltar
    const g = new THREE.Group();
    g.add(part(G.box, OM.wood, 1.6, 1.1, 1.4, 0, 0.55, 0));
    g.add(part(G.box, OM.woodDk, 1.66, 0.14, 1.46, 0, 0.25, 0), part(G.box, OM.woodDk, 1.66, 0.14, 1.46, 0, 0.85, 0));
    return g; } },
  beam: { hd: 0.45, y0: 1.4, y1: 2.8, build() {         // deslizar
    const g = new THREE.Group();
    for (const s of [-1, 1]) g.add(part(G.box, OM.stoneDk, 0.4, 2.9, 0.55, s * 1.05, 1.45, 0));
    g.add(part(G.box, M.stone, 2.5, 1.1, 0.65, 0, 2.05, 0), part(G.box, OM.moss, 2.3, 0.2, 0.7, 0, 2.65, 0));
    return g; } },
  pit: { hd: 2.0, y0: -10, y1: 0.2, build() {           // saltar o buraco
    const g = new THREE.Group();
    g.add(part(G.box, OM.pit, 2.3, 0.06, 4, 0, 0.03, 0, false));
    for (const s of [-1, 1]) g.add(part(G.box, M.pathDark, 2.4, 0.14, 0.3, 0, 0.07, s * 2.1, false));
    return g; } }
};
/* ---- Rampa (plataforma elevada) e bifurcação ---- */
const RAMP_H = 1.8;
OM.slope = mat(0x9a8a66);
function slopeGeo(highAtStart) {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(6, 0);
  if (highAtStart) s.lineTo(0, RAMP_H); else s.lineTo(6, RAMP_H);
  const g = new THREE.ExtrudeGeometry(s, { depth: 2.2, bevelEnabled: false });
  g.translate(0, 0, -1.1); g.rotateY(-Math.PI / 2);
  return g;
}
const SLOPE_IN = slopeGeo(true), SLOPE_OUT = slopeGeo(false);
OB.ramp = { hd: 11, noHit: true, build() {              // passar por cima
  const g = new THREE.Group();
  const a = new THREE.Mesh(SLOPE_IN, OM.slope), b = new THREE.Mesh(SLOPE_OUT, OM.slope);
  a.position.z = 5; b.position.z = -11;
  a.castShadow = b.castShadow = true;
  g.add(a, b, part(G.box, OM.stoneDk, 2.2, RAMP_H, 10, 0, RAMP_H / 2, 0));
  g.add(part(G.box, OM.slope, 2.3, 0.12, 10.1, 0, RAMP_H + 0.02, 0), part(G.box, OM.moss, 0.5, 0.14, 10.1, 0.9, RAMP_H + 0.05, 0, false));
  return g; } };
function signMat(text, bg) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, 512, 160);
  x.strokeStyle = '#f3ecd8'; x.lineWidth = 10; x.strokeRect(5, 5, 502, 150);
  x.fillStyle = '#f3ecd8'; x.font = 'bold 50px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 256, 82);
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) });
}
OB.wall = { hd: 35, y0: 0, y1: 7, build() {              // divisor da bifurcação (faixa central)
  const g = new THREE.Group();
  g.add(part(G.box, OM.stoneDk, 2.0, 3.2, 68, 0, 1.6, 0));
  g.add(part(G.box, OM.moss, 2.1, 0.25, 68.2, 0, 3.25, 0, false));
  g.add(part(G.rock, M.stone, 2.8, 4.0, 2.8, 0, 1.8, 34.2));
  g.add(part(G.box, mat(0x6fa86a), 2.2, 0.03, 68, -CFG.laneWidth, 0.02, 0, false));   // verde = seguro
  g.add(part(G.box, mat(0xc9a45a), 2.2, 0.03, 68, CFG.laneWidth, 0.02, 0, false));    // areia = atalho
  for (const s of [-1, 1]) g.add(part(G.box, OM.stoneDk, 0.5, 6.7, 0.5, s * 3.9, 3.35, 33));
  g.add(part(G.box, OM.stoneDk, 8.3, 0.5, 0.5, 0, 6.5, 33));
  const l = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.7), signMat('← SEGURO', '#2f5d3a'));
  const r = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.7), signMat('ATALHO +60m →', '#8a4a1c'));
  l.position.set(-CFG.laneWidth, 5.9, 33.1); r.position.set(CFG.laneWidth, 5.9, 33.1);
  g.add(l, r);
  return g; } };
const obstacleRoot = new THREE.Group();
scene.add(obstacleRoot);
const pool = { rock: [], log: [], crate: [], beam: [], pit: [], ramp: [], wall: [] };
const active = [];
const gen = { next: 0, safe: 0, lastFork: 0 };
const SPAWN_Z = -150;

function placeObstacle(type, lane, z) {
  let m = pool[type].pop();
  if (!m) { m = OB[type].build(); obstacleRoot.add(m); }
  m.userData.type = type;
  m.position.set(lane * CFG.laneWidth, 0, z);
  m.rotation.y = type === 'rock' ? Math.random() * 6 : 0;
  m.visible = true;
  m.userData.done = false;
  active.push(m);
}
function releaseObstacle(i) {
  const m = active[i];
  m.visible = false;
  pool[m.userData.type].push(m);
  active.splice(i, 1);
}
const pick = a => a[Math.floor(Math.random() * a.length)];

function groundAt(x) {                             // altura do chão sob o jogador (rampas)
  let g = 0;
  for (const m of active) {
    if (m.userData.type !== 'ramp' || Math.abs(m.position.x - x) > 1.1) continue;
    const z = -m.position.z;                       // posição local do jogador na estrutura
    let h = 0;
    if (z > 5 && z < 11) h = (11 - z) / 6 * RAMP_H;
    else if (z >= -5 && z <= 5) h = RAMP_H;
    else if (z > -11 && z < -5) h = (z + 11) / 6 * RAMP_H;
    g = Math.max(g, h);
  }
  return g;
}

/* Rampa: faixa elevada com obstáculos nas outras duas faixas. */
function spawnRamp() {
  const c = SPAWN_Z - 11;
  const lane = Math.max(-1, Math.min(1, gen.safe + pick([-1, 0, 1])));
  placeObstacle('ramp', lane, c);
  for (let l = -1; l <= 1; l++) {
    if (l === lane) continue;
    placeObstacle(pick(['rock', 'rock', 'crate', 'beam']), l, c + (Math.random() * 14 - 7));
  }
  gen.safe = lane;
  gen.next = 22 + game.speed * 1.1 + Math.random() * game.speed * 0.5;
}

/* Bifurcação: muro no centro; esquerda = caminho seguro, direita = atalho com rampa e bônus. */
function spawnFork() {
  const c = SPAWN_Z - 35;
  placeObstacle('wall', 0, c);
  for (const off of [24, 6, -12, -28]) if (Math.random() < 0.8) placeObstacle(pick(['log', 'crate']), -1, c + off);
  placeObstacle('ramp', 1, c + 20);
  placeObstacle('beam', 1, c - 2);
  placeObstacle('pit', 1, c - 18);
  placeObstacle('log', 1, c - 30);
  gen.safe = 0; gen.lastFork = game.distance;
  gen.next = 70 + 24 + game.speed * 1.2;
}

/* Garante que sempre exista um caminho: a "faixa segura" muda no máximo 1 faixa por fileira,
   e nela só entram obstáculos que se vencem saltando ou deslizando. */
function spawnRow(z) {
  const d = game.distance;
  if (d > 200 && d - gen.lastFork > 450 && Math.random() < 0.3) return spawnFork();
  if (d > 60 && Math.random() < 0.18) return spawnRamp();
  const diff = Math.min(game.distance / 1500, 1);
  const r = Math.random();
  if (r < 0.14) {                                  // portão / linha de buracos / troncos em todas as faixas
    const t = pick(['beam', 'beam', 'log', 'pit']);
    for (let l = -1; l <= 1; l++) placeObstacle(t, l, z);
  } else {
    gen.safe = Math.max(-1, Math.min(1, gen.safe + pick([-1, 0, 0, 1])));
    for (let l = -1; l <= 1; l++) {
      if (l === gen.safe) {
        if (Math.random() < 0.4 + 0.2 * diff) placeObstacle(pick(['log', 'crate', 'beam', 'pit']), l, z);
      } else if (Math.random() < 0.55 + 0.3 * diff) {
        placeObstacle(pick(['rock', 'rock', 'log', 'crate', 'beam', 'pit']), l, z);
      }
    }
  }
  gen.next = game.speed * 1.2 + Math.random() * game.speed * 0.7 + 4;   // espaço para reagir
}

function updateObstacles(dz, spawning) {
  for (let i = active.length - 1; i >= 0; i--) {
    const m = active[i], t = m.userData.type;
    m.position.z += dz;
    if (t === 'wall' && spawning && !m.userData.done && m.position.z > 0) {   // saiu da bifurcação
      m.userData.done = true;
      if (player.x > 1.2) { game.distance += 60; toast('Atalho! +60 m'); }
    }
    if (m.position.z > 10 + OB[t].hd) releaseObstacle(i);
  }
  if (spawning) {
    gen.next -= dz;
    if (gen.next <= 0) spawnRow(SPAWN_Z);
  }
}

function checkCollisions() {
  const h = player.sliding && !player.jumping ? 0.85 : 2.4;   // altura do corpo
  if (groundAt(player.x) - player.y > 0.7) { crash('wall'); return; }   // bateu na lateral da rampa
  for (const m of active) {
    const d = OB[m.userData.type];
    if (d.noHit) continue;
    if (Math.abs(m.position.z) > d.hd + 0.3) continue;
    if (Math.abs(m.position.x - player.x) > 1.35) continue;
    if (player.y < d.y1 && player.y + h > d.y0) { crash(m.userData.type); return; }
  }
}
function crash(cause) {
  game.state = State.OVER; game.crashT = 0; game.cause = cause;
  game.shake = cause === 'pit' ? 0.1 : 0.7;
  if (cause === 'pit') player.jumping = false;
  player.sliding = false;
}

/* ---------- Ambientes (transição progressiva de cores) ---------- */
const BIOMES = [
  { sky: 0xb7d9a8, grass: 0x4a7a3a, path: 0x8a7a5c },   // entrada do templo
  { sky: 0x8fcfa0, grass: 0x2f7a3a, path: 0x7a6a4c },   // floresta tropical
  { sky: 0xd8cfa8, grass: 0x6a7a45, path: 0x9a9078 },   // ruínas antigas
  { sky: 0xe6b98a, grass: 0x8a6a3a, path: 0xa08a68 },   // desfiladeiro
  { sky: 0x3a4a4a, grass: 0x2a3a30, path: 0x5a5a52 },   // caverna
  { sky: 0x2a2030, grass: 0x30283a, path: 0x6a5a62 }    // templo subterrâneo
];
const _c1 = new THREE.Color(), _c2 = new THREE.Color();
function updateBiome() {
  const span = 350, d = game.distance;
  const a = BIOMES[Math.floor(d / span) % BIOMES.length], b = BIOMES[(Math.floor(d / span) + 1) % BIOMES.length];
  const f = THREE.MathUtils.smoothstep(d % span, span * 0.7, span);
  _c1.set(a.sky).lerp(_c2.set(b.sky), f);
  scene.background.copy(_c1); scene.fog.color.copy(_c1);
  M.grass.color.set(a.grass).lerp(_c2.set(b.grass), f);
  M.path.color.set(a.path).lerp(_c2.set(b.path), f);
}

/* ---------- Ações ---------- */
function changeLane(dir) {
  if (game.state !== State.PLAY) return;
  player.lane = Math.max(-1, Math.min(1, player.lane + dir));
}
function jump() {
  if (game.state !== State.PLAY || player.jumping) return;
  player.sliding = false;
  player.jumping = true;
  player.vy = CFG.jumpVel;
}
function slide() {
  if (game.state !== State.PLAY) return;
  if (player.jumping) { player.vy = Math.min(player.vy, -18); }   // desce rápido, depois desliza
  player.sliding = true;
  player.slideT = CFG.slideTime;
}

/* ---------- Atualização do personagem ---------- */
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (k, dt) => 1 - Math.exp(-k * dt);

function updatePlayer(dt, running) {
  // lateral suave (sem teletransporte)
  const targetX = player.lane * CFG.laneWidth;
  const prevX = player.x;
  player.x = lerp(player.x, targetX, damp(CFG.laneSmooth, dt));
  const vx = (player.x - prevX) / Math.max(dt, 1e-4);

  // vertical
  const gy = groundAt(player.x);
  if (player.jumping) {
    player.vy -= CFG.gravity * dt;
    player.y += player.vy * dt;
    if (player.y <= gy && player.vy <= 0) { player.y = gy; player.vy = 0; player.jumping = false; }
  } else if (game.state !== State.OVER) {
    if (player.y - gy > 0.35) { player.jumping = true; player.vy = 0; }   // saiu da borda: cai
    else player.y = gy;                                                  // acompanha a rampa
  }
  if (player.sliding && !player.jumping) {
    player.slideT -= dt;
    if (player.slideT <= 0) player.sliding = false;
  }

  if (game.state === State.OVER) {                 // animação de colisão
    const k = damp(9, dt), pit = game.cause === 'pit';
    if (pit) player.y -= 14 * dt;
    player.rig.rotation.x = lerp(player.rig.rotation.x, pit ? 0.5 : -1.35, k);
    player.rig.position.y = lerp(player.rig.position.y, pit ? 0 : 0.35, k);
    player.armL.rotation.x = player.armR.rotation.x = lerp(player.armL.rotation.x, -2.6, k);
    player.legL.rotation.x = lerp(player.legL.rotation.x, 0.6, k);
    player.legR.rotation.x = lerp(player.legR.rotation.x, -0.4, k);
    player.root.position.set(player.x, player.y, 0);
    return;
  }
  player.root.position.set(player.x, player.y, 0);

  // poses alvo
  const speedK = game.speed / CFG.baseSpeed;
  if (running) player.runPhase += dt * 9 * speedK;
  const s = Math.sin(player.runPhase), c = Math.cos(player.runPhase);
  let armL = -s * 1.0, armR = s * 1.0, legL = s * 1.0, legR = -s * 1.0;
  let rigX = 0.12, rigY = 0.0, bob = running ? Math.abs(c) * 0.08 : 0, headX = 0;

  if (!running) {                          // idle no menu
    armL = armR = legL = legR = 0; rigX = 0; bob = Math.sin(game.time * 2) * 0.015;
  }
  if (player.jumping) {                    // salto: braços para cima, pernas dobradas
    const rising = player.vy > 0;
    armL = armR = rising ? -2.5 : -1.6;
    legL = rising ? 0.9 : 0.3; legR = rising ? -0.5 : -0.2;
    rigX = rising ? 0.05 : 0.2; bob = 0;
  }
  if (player.sliding && !player.jumping) { // deslize: corpo inclinado para trás
    armL = armR = -1.2; legL = legR = -1.4;
    rigX = -1.15; rigY = 0; bob = -0.2; headX = 0.6;
  }

  const k = damp(player.sliding || player.jumping ? 22 : 30, dt);
  player.armL.rotation.x = lerp(player.armL.rotation.x, armL, k);
  player.armR.rotation.x = lerp(player.armR.rotation.x, armR, k);
  player.legL.rotation.x = lerp(player.legL.rotation.x, legL, k);
  player.legR.rotation.x = lerp(player.legR.rotation.x, legR, k);
  player.head.rotation.x = lerp(player.head.rotation.x, headX, k);

  // inclinação lateral ao trocar de faixa
  const tiltTarget = THREE.MathUtils.clamp(-vx * 0.05, -0.35, 0.35);
  player.tilt = lerp(player.tilt, tiltTarget, damp(14, dt));
  const rig = player.rig;
  rig.rotation.x = lerp(rig.rotation.x, rigX, k);
  rig.rotation.z = player.tilt;
  rig.rotation.y = lerp(rig.rotation.y, THREE.MathUtils.clamp(vx * 0.04, -0.4, 0.4), damp(14, dt));
  rig.position.y = lerp(rig.position.y, (player.sliding && !player.jumping ? 0.55 : 0) + bob, k);
}

/* ---------- Câmera ---------- */
const camLook = new THREE.Vector3(0, 1.6, -8);
function updateCamera(dt) {
  const running = game.state === State.PLAY;
  const bob = running && !player.jumping ? Math.sin(player.runPhase * 2) * 0.05 : 0;
  const speedK = THREE.MathUtils.clamp((game.speed - CFG.baseSpeed) / (CFG.maxSpeed - CFG.baseSpeed), 0, 1);
  const dist = 6.8 + speedK * 1.4;                         // afasta com a velocidade
  const targetX = player.x * 0.6;
  const targetY = 3.5 + player.y * 0.35 + bob;
  const k = damp(6, dt);
  camera.position.x = lerp(camera.position.x, targetX, k);
  camera.position.y = lerp(camera.position.y, targetY, k);
  camera.position.z = lerp(camera.position.z, dist, k);
  camLook.x = lerp(camLook.x, player.x * 0.75, k);
  camLook.y = lerp(camLook.y, 1.5 + player.y * 0.3, k);
  game.shake *= Math.exp(-6 * dt);
  camera.position.x += (Math.random() - 0.5) * game.shake;
  camera.position.y += (Math.random() - 0.5) * game.shake;
  camera.lookAt(camLook);
  camera.fov = lerp(camera.fov, (window.innerWidth / window.innerHeight < 0.8 ? 78 : 65) + speedK * 8, damp(3, dt));
  camera.updateProjectionMatrix();

  sun.position.set(player.x + 8, 16, 6);
  sun.target.position.set(player.x, 0, -6);
}

/* ---------- Fluxo do jogo ---------- */
const toastEl = document.getElementById('toast');
let toastTimer = 0;
function toast(msg) {
  toastEl.textContent = msg; toastEl.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 1500);
}
const el = {
  menu: document.getElementById('menu'),
  pause: document.getElementById('pause'),
  hud: document.getElementById('hud'),
  dist: document.getElementById('hud-dist'),
  over: document.getElementById('over'),
  stats: document.getElementById('over-stats')
};

function resetRun() {
  Object.assign(player, { lane: 0, x: 0, y: 0, vy: 0, jumping: false, sliding: false, slideT: 0, tilt: 0 });
  game.speed = CFG.baseSpeed;
  game.distance = 0;
  game.shake = 0;
  for (let i = active.length - 1; i >= 0; i--) releaseObstacle(i);
  gen.next = 0; gen.safe = 0; gen.lastFork = 0;
  toastEl.classList.add('hidden');
  player.rig.rotation.set(0, 0, 0); player.rig.position.y = 0;
  el.dist.textContent = '0';
}
function showGameOver() {
  let best = 0;
  try { best = +localStorage.getItem('jungle_best') || 0; } catch (e) {}
  const d = Math.floor(game.distance), isNew = d > best;
  if (isNew) { try { localStorage.setItem('jungle_best', d); } catch (e) {} }
  el.stats.innerHTML = 'Distância: <b>' + d + ' m</b><br>Recorde: <b>' + Math.max(best, d) + ' m</b>' + (isNew ? ' — novo!' : '');
  showOnly('over');
}
function showOnly(...shown) {
  for (const k of ['menu', 'pause', 'hud', 'over']) el[k].classList.toggle('hidden', !shown.includes(k));
}
function startGame() { resetRun(); game.state = State.PLAY; showOnly('hud'); }
function toMenu() { resetRun(); game.state = State.MENU; showOnly('menu'); }
function pauseGame() { if (game.state === State.PLAY) { game.state = State.PAUSE; showOnly('hud', 'pause'); } }
function resumeGame() { if (game.state === State.PAUSE) { game.state = State.PLAY; showOnly('hud'); clock.getDelta(); } }

document.getElementById('btn-play').onclick = startGame;
document.getElementById('btn-pause').onclick = pauseGame;
document.getElementById('btn-resume').onclick = resumeGame;
document.getElementById('btn-restart').onclick = startGame;
document.getElementById('btn-menu').onclick = toMenu;
document.getElementById('btn-again').onclick = startGame;
document.getElementById('btn-over-menu').onclick = toMenu;
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

/* ---------- Controles: teclado ---------- */
window.addEventListener('keydown', e => {
  if (e.repeat && e.code !== 'Space') return;
  switch (e.code) {
    case 'ArrowLeft': case 'KeyA': changeLane(-1); break;
    case 'ArrowRight': case 'KeyD': changeLane(1); break;
    case 'ArrowUp': case 'KeyW': jump(); break;
    case 'ArrowDown': case 'KeyS': slide(); break;
    case 'Space':
      e.preventDefault();
      if (game.state === State.MENU || game.state === State.OVER) startGame();
      else if (game.state === State.PAUSE) resumeGame();
      break;
    case 'Escape':
      if (game.state === State.PLAY) pauseGame();
      else if (game.state === State.PAUSE) resumeGame();
      break;
  }
});

/* ---------- Controles: toque (deslizar) ---------- */
let touch = null;
const SWIPE_MIN = 28;
window.addEventListener('touchstart', e => {
  if (e.target.closest('button')) return;
  const t = e.changedTouches[0];
  touch = { x: t.clientX, y: t.clientY, done: false };
}, { passive: true });
window.addEventListener('touchmove', e => {
  if (!touch || touch.done) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - touch.x, dy = t.clientY - touch.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) return;
  touch.done = true;
  if (Math.abs(dx) > Math.abs(dy)) changeLane(dx > 0 ? 1 : -1);
  else if (dy < 0) jump(); else slide();
}, { passive: true });
window.addEventListener('touchend', () => { touch = null; }, { passive: true });

/* ---------- Loop principal ---------- */
const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);   // evita saltos após troca de aba
  const playing = game.state === State.PLAY;

  if (game.state !== State.PAUSE) {
    game.time += dt;
    let scroll = 4;                              // menu: cenário passa devagar ao fundo
    if (playing) {
      game.speed = Math.min(CFG.maxSpeed, CFG.baseSpeed + game.distance * CFG.accel);
      game.distance += game.speed * dt;
      el.dist.textContent = Math.floor(game.distance);
      scroll = game.speed;
    } else if (game.state === State.OVER) {
      game.crashT += dt;
      scroll = game.speed * Math.max(0, 1 - game.crashT * 2.5);
      if (game.crashT > 0.9 && el.over.classList.contains('hidden')) showGameOver();
    }
    const dz = scroll * dt;
    scrollTrack(dz);
    updateObstacles(dz, playing);
    if (playing) checkCollisions();
    updateBiome();
    updatePlayer(dt, playing);
    updateCamera(dt);
  }
  renderer.render(scene, camera);
}

/* ---------- Inicialização ---------- */
if (IS_TOUCH) { renderer.shadowMap.enabled = false; sun.castShadow = false; }
initTrack();
buildPlayer();
showOnly('menu');
frame();
