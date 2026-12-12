'use strict'; // part of the game script: the js/*.js files run in order and share one scope (see index.html)
// ---- mode arenas: World Boss (The Crownforge), The Abyss (The Inverted Stair), Endless Survival (Lastlight Pass) ----
// Each mode fights on its own battlefield. The field in the middle (x -12.5..12.5, z -26.25..26.25) stays clear;
// a landmark stands behind the enemy line (z about -33) and the flanks start at |x| = 14.5. Arena scenery changes
// with the fight (the boss clock, the Abyss wave, the Endless wave) through arenaTick, called from updateFx.
let ARENA = null; // the arena being shown: { kind, upd(dt, t), ev(name) } or null on campaign maps
const WB_MI = 6, ENDLESS_ARENA_MI = 10;
const heroZone = (x, z) => Math.abs(x) < 8 && z > 21 && z < 27; // the two hero pads behind the player grid
// one light profile per map: [exposure, key color, key, key position, sky, ground, hemi, rim color, rim, fog color, fog density, unit lift]
// the key comes from the camera side, above left, so faces and armor read; a cool or warm rim outlines the backs of figures
const LIGHTS = {
  ruins:  [1.17, 0xfff1db, 3.05, [-18, 34, 14], 0xd7e5f8, 0x787483, 1.65, 0xa7dfff, 0.80, 0x273044, 0.0033, 1.20],
  desert: [0.94, 0xffe5c3, 2.30, [-26, 35, 10], 0xdae9ff, 0x9b8069, 1.08, 0xc5e4ff, 0.55, 0xd4b58f, 0.0024, 1.10],
  crown0: [1.10, 0xffe7cb, 3.00, [-20, 34, 14], 0xd1deed, 0x806c65, 1.42, 0xffa36a, 0.74, 0x494452, 0.0032, 1.14],
  crown1: [1.06, 0xfff0d9, 2.85, [-20, 34, 14], 0xd4e3ef, 0x756e77, 1.40, 0xa5e9ff, 0.60, 0x454b5b, 0.0030, 1.14],
  crown2: [1.10, 0xffe9d4, 3.00, [-20, 34, 14], 0xd5deed, 0x786b70, 1.42, 0xc5eb88, 0.56, 0x464452, 0.0032, 1.14],
  crown3: [1.09, 0xffedd8, 2.95, [-20, 34, 14], 0xd6def1, 0x726e80, 1.45, 0xc4bcff, 0.68, 0x414657, 0.0032, 1.14],
  abyss:  [1.18, 0xfff0df, 3.00, [-16, 35, 15], 0xd8dcf5, 0x756d87, 1.62, 0xd6aeff, 0.78, 0x302344, 0.0035, 1.20],
  pass:   [0.98, 0xffdeaf, 2.72, [-27, 32, 8], 0xd6e6f6, 0x937964, 1.25, 0xffe0a6, 0.62, 0xb69d82, 0.0027, 1.10]
};
let LIGHT_FOG = 0.0033, UNIT_LIFT = 1.12;
function applyLight(mi) {
  const m = MAPS[mi], k = m.arena === 'crown' ? 'crown' + (m.v || 0) : m.arena === 'abyss' ? 'abyss' : m.arena === 'pass' ? 'pass' : m.theme === 'desert' ? 'desert' : 'ruins', L = LIGHTS[k];
  renderer.toneMappingExposure = L[0]; key.color.set(L[1]); key.intensity = L[2]; key.position.set(L[3][0], L[3][1], L[3][2]); key.shadow.camera.updateProjectionMatrix();
  hemi.color.set(L[4]); hemi.groundColor.set(L[5]); hemi.intensity = L[6];
  rim.color.set(L[7]); rim.intensity = L[8]; rim.position.set(16, 12, -30);
  if (scene.fog) { scene.fog.color.set(L[9]); scene.fog.density = L[10]; } LIGHT_FOG = A_FOG = L[10]; UNIT_LIFT = L[11];
  if (typeof updateShadowLight === 'function') updateShadowLight();
}
let A_FOG = 0.01;
function mapNow(L) { // which map the scene shows right now
  if (B && B.wboss) return WB_MI + Math.max(0, WB_BOSSES.indexOf(B.wboss.b));
  if (abyssRun || (B && B.abyss)) return runMap();
  if (hornMode || (B && B.raid)) return DESERT_MI;
  return mapIdx(L);
}
const arenaEvent = name => { if (ARENA && ARENA.ev) ARENA.ev(name); };
function arenaTick(dt, t) { if (ARENA && ARENA.upd) ARENA.upd(dt, t); }

// small builders
const A_box = (g, w, h, d, mat, x, y, z, ry, rz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.set(0, ry || 0, rz || 0); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
const A_glow = (g, color, x, y, z, s, op, sy) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op == null ? 1 : op })); sp.position.set(x, y, z); sp.scale.set(s, sy || s, 1); g.add(sp); return sp; };
const A_emis = (color, k, o) => new THREE.MeshStandardMaterial(Object.assign({ color: 0x111111, emissive: color, emissiveIntensity: k == null ? 1.5 : k, roughness: 0.6, flatShading: true }, o || {}));
const A_light = (g, color, k, dist, x, y, z) => { const pl = new THREE.PointLight(color, k, dist, 2); pl.position.set(x, y, z); g.add(pl); return pl; };
function A_points(g, n, color, size, spawn, op) { // a small particle cloud this arena owns (snow, shards, embers)
  const pos = new Float32Array(n * 3), geo = new THREE.BufferGeometry(), P = [];
  for (let i = 0; i < n; i++) { const p = spawn({}, true); P.push(p); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size, map: glowTex, color, transparent: true, opacity: op || 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  pts.frustumCulled = false; g.add(pts);
  return { pts, P, upd(dt, move) { P.forEach((p, i) => { move(p, dt); pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; }); geo.attributes.position.needsUpdate = true; } };
}
function A_ground(g, size, tex, y, dark) { // ground plane; past the arena it fades into the dark like the night maps
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 });
  if (dark) mat.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec2 vGw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGw = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = 'varying vec2 vGw;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= mix(1.0, ' + dark.toFixed(2) + ', smoothstep(30.0, 60.0, length(vec2(vGw.x * 1.1, (vGw.y + 2.0) * 0.85))));');
  };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; g.add(m); return m;
}
function A_sky(sky, fog, dens, keyC, keyP, keyK, hs, hg, hk, rimC, rimK, expo) {
  A_FOG = dens; scene.background = new THREE.Color(sky); scene.fog = new THREE.FogExp2(fog, Math.min(dens, 0.5 / camL));
  key.color.set(keyC); key.intensity = keyK; key.position.set(keyP[0], keyP[1], keyP[2]); key.shadow.camera.updateProjectionMatrix();
  hemi.color.set(hs); hemi.groundColor.set(hg); hemi.intensity = hk; rim.color.set(rimC); rim.intensity = rimK; rim.position.set(14, 10, -30); renderer.toneMappingExposure = expo;
}

function buildArena(mi) {
  const m = MAPS[mi], R = mulberry(mi * 131 + 7); env = new THREE.Group(); envKey = mi;
  emberPts.visible = false; motePts.visible = false;
  if (m.arena === 'crown') ARENA = buildCrownforge(env, R, m.v);
  else if (m.arena === 'abyss') ARENA = buildStair(env, R);
  else ARENA = buildPass(env, R);
  ARENA.kind = m.arena; scene.add(env);
}

// ================= WORLD BOSS · THE CROWNFORGE =================
// An old foundry built to hold something bigger than an army. One arena, four variants: the crown's teeth, two flank
// clusters, the seams and the air change with the giant, so the player knows who came before reading the name.
const CROWN_V = [
  { seam: 0xff963f, rim: 0xff6a3a, tooth: 0x4a3c34, dust: [0x6a5040, 0x8a6a50, 0x3a3030] },   // Ashen Colossus
  { seam: 0x91e5ff, rim: 0x7fd8ff, tooth: 0x6f8ea6, dust: [0xbcd4e4, 0x9ab4c8, 0xe0f0ff] },   // Frost Yeti
  { seam: 0xa4ce57, rim: 0x8fe06a, tooth: 0x3e4a30, dust: [0x5a6a40, 0x6a7a48, 0x3a4430] },   // Plague Titan
  { seam: 0x80abff, rim: 0xc8a8ff, tooth: 0x7a5236, dust: [0x5a5a6a, 0x7a7a8a, 0x40404c] }    // Storm Giant
];
function crownSlabTex(seam) { // 5 x 5 basalt slabs with worn brass joins; the broken foundry seal is painted separately
  return canvasTex(512, 512, (g) => { const r = mulberry(77);
    g.fillStyle = '#4c4d55'; g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const v = 70 + r() * 18 | 0; g.fillStyle = `rgb(${v},${v + 1},${v + 8})`; g.fillRect(x * 128 + 3, y * 128 + 3, 122, 122);
      for (let k = 0; k < 40; k++) { const a = r() * 0.12; g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a * 0.5})`; g.fillRect(x * 128 + r() * 120, y * 128 + r() * 120, 3 + r() * 18, 2 + r() * 10); } }
    g.strokeStyle = 'rgba(120,98,62,.55)'; g.lineWidth = 2.5; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * 128); g.lineTo(512, i * 128); g.stroke(); }
    g.globalAlpha = 0.35; g.strokeStyle = '#2a2420'; for (let k = 0; k < 14; k++) { g.beginPath(); let px = r() * 512, py = r() * 512; g.moveTo(px, py); for (let s = 0; s < 5; s++) { px += (r() - .5) * 60; py += (r() - .5) * 60; g.lineTo(px, py); } g.stroke(); } g.globalAlpha = 1;
  });
}
const sealTex = canvasTex(512, 512, (g) => { // the broken foundry seal: matte, almost the stone's own brightness
  g.translate(256, 256); g.strokeStyle = 'rgba(150,130,96,.55)'; g.lineWidth = 10;
  for (const r of [230, 190, 120]) { g.beginPath(); g.arc(0, 0, r, 0.3, Math.PI * 2 - 0.2); g.stroke(); }
  g.lineWidth = 6; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * 125, Math.sin(a) * 125); g.lineTo(Math.cos(a) * 185, Math.sin(a) * 185); g.stroke(); }
  g.fillStyle = 'rgba(150,130,96,.45)'; for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 - Math.PI / 2; g.beginPath(); g.moveTo(Math.cos(a) * 95, Math.sin(a) * 95); g.lineTo(Math.cos(a + 0.35) * 40, Math.sin(a + 0.35) * 40); g.lineTo(Math.cos(a - 0.35) * 40, Math.sin(a - 0.35) * 40); g.fill(); }
  g.strokeStyle = 'rgba(20,18,16,.8)'; g.lineWidth = 7; g.beginPath(); g.moveTo(-250, -40); g.lineTo(-60, 10); g.lineTo(30, -30); g.lineTo(250, 60); g.stroke(); // the break
});
function buildCrownforge(g, R, v) {
  const V = CROWN_V[v] || CROWN_V[0];
  A_sky(0x222b39, 0x454453, 0.009, 0xffe0b4, [-22, 32, 14], 2.7, 0xbccde4, 0x56443c, 1.05, V.rim, 0.9, 1.1);
  GROUND_DUST = V.dust; pebbleColor(0x5a5a62);
  const slab = crownSlabTex(V.seam); slab.wrapS = slab.wrapT = THREE.RepeatWrapping; slab.repeat.set(13, 13); slab.anisotropy = 8; // 260 / 13 = 20 units a tile = 4 slabs of 5
  const ground = A_ground(g, 260, slab, -0.06, 0.25); FOOT_Y = ground.position.y + 0.012;
  const seal = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ map: sealTex, transparent: true, depthWrite: false, color: 0xb0a080 }));
  seal.rotation.x = -Math.PI / 2; seal.position.set(0, -0.04, -16); seal.renderOrder = 1; g.add(seal);
  const stone = stdMat(0x4a4b52), dark = stdMat(0x24252b), brass = stdMat(0x8a7046, { metalness: 0.6, roughness: 0.5 }), tooth = stdMat(V.tooth), seamM = A_emis(V.seam, 1.6);
  // emissive cracks only beyond the sidelines (a glow under the boss would fight the quake warning)
  const cracks = [];
  for (const sd of [-1, 1]) for (let i = 0; i < 7; i++) { const z = -30 + i * 9 + R() * 4, x = sd * (14.8 + R() * 5); if (heroZone(x, z)) continue;
    const c = A_box(g, 0.18, 0.03, 3 + R() * 4, seamM, x, -0.03, z, (R() - .5) * 1.2); c.castShadow = false; cracks.push(c); }
  // the shattered crown behind the enemy line: two curved, toothed halves 23 across and about 10 high, the middle 9 broken open
  const crown = new THREE.Group(); g.add(crown); const halves = [], lights = [], CR = 11.5, CZ = -39;
  for (const sd of [-1, 1]) { const half = new THREE.Group(); crown.add(half); halves.push(half);
    for (let i = 0; i < 8; i++) { const th = 0.42 + i * 0.19, x = sd * CR * Math.sin(th), z = CZ + CR * Math.cos(th), ry = sd * th;
      const bandH = 3.4 - (i === 0 ? 0.9 : 0); // the broken end is lower
      A_box(half, 2.3, bandH, 0.8, stone, x, bandH / 2, z, ry); A_box(half, 2.35, 0.4, 1, brass, x, bandH, z, ry); A_box(half, 2.35, 0.3, 1, brass, x, 0.55, z, ry);
      const gem = A_box(half, 0.5, 0.5, 0.2, seamM, x + Math.sin(ry) * 0.42, 1.9, z + Math.cos(ry) * 0.42, ry); gem.castShadow = false;
      const tall = i === 2 || i === 5, h = (tall ? 6.2 : i % 2 ? 3 : 4.2) + R() * 0.6 - (i === 0 ? 1.5 : 0), ty = bandH;
      if (v === 0) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.95, h, 4), tooth); t.position.set(x, ty + h / 2, z); t.rotation.y = ry + Math.PI / 4; t.castShadow = true; half.add(t); // blunt basalt teeth with a glowing seam
        A_box(half, 0.12, h * 0.6, 0.12, seamM, x + Math.sin(ry) * 0.5, ty + h * 0.3, z + Math.cos(ry) * 0.5, ry).castShadow = false; }
      else if (v === 1) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.75, h, 5), tooth); t.position.set(x, ty + h / 2, z); t.castShadow = true; half.add(t); // ice teeth, icicles hanging off the band
        for (let k = 0; k < 3; k++) { const ic = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.8 + R() * 1.2, 5), A_emis(0x91e5ff, 0.5, { color: 0xbfe8ff, roughness: 0.2 })); ic.rotation.x = Math.PI; ic.position.set(x + Math.cos(ry) * (k - 1) * 0.7 + Math.sin(ry) * 0.5, ty - 0.6, z - Math.sin(ry) * (k - 1) * 0.7 + Math.cos(ry) * 0.5); half.add(ic); } }
      else if (v === 2) { for (let k = 0; k < 2; k++) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.45, h * (k ? 0.6 : 1), 5), tooth); t.position.set(x + Math.cos(ry) * (k ? 0.45 : -0.25), ty + h * (k ? 0.3 : 0.5), z - Math.sin(ry) * (k ? 0.45 : -0.25)); t.rotation.z = sd * (0.2 + R() * 0.35) * (k ? -1 : 1); t.castShadow = true; half.add(t); } // crooked thorns, swollen pods
        if (i % 3 === 1) { const pod = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 6), A_emis(0xa4ce57, 0.7, { color: 0x56702c })); pod.position.set(x + Math.sin(ry) * 0.7, 1.2, z + Math.cos(ry) * 0.7); pod.scale.y = 1.25; half.add(pod); } }
      else { for (const k of [-1, 1]) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.24, h, 5), tooth); t.position.set(x + Math.cos(ry) * k * 0.45, ty + h / 2, z - Math.sin(ry) * k * 0.45); t.rotation.z = -k * 0.12; t.castShadow = true; half.add(t); } // forked copper prongs, blue inlay
        A_box(half, 0.16, 2.6, 0.2, A_emis(0x80abff, 1.4), x + Math.sin(ry) * 0.42, 1.8, z + Math.cos(ry) * 0.42, ry).castShadow = false; }
      if (i === 0 || i === 2 || i === 5) { const l = A_glow(half, V.seam, x, ty + h + 0.3, z + 0.3, tall ? 2.4 : 1.7, 0.95); l.userData.ord = i === 0 ? 0 : i === 5 ? 1 : 2; lights.push(l); } // one pair goes out at 30 s left, one at 15 s, the brightest burns to the end
    }
    half.rotation.z = sd * -0.03;
  }
  // dark smoke behind the opening, and the boss's colour around it
  for (let i = 0; i < 5; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x0a0a10, transparent: true, opacity: 0.55, depthWrite: false })); s.position.set((R() - .5) * 10, 6 + R() * 4, -46 - R() * 3); s.scale.set(14, 10, 1); g.add(s); }
  const rimGlow = A_glow(g, V.rim, 0, 4.5, -43, 20, 0.4, 13);
  const rimLight = A_light(g, V.rim, 30, 26, 0, 6, -40);
  // left flank: three squat furnace mouths
  const furnaces = [];
  for (const z of [-19, -8, 2]) { const near = z > 0, h = near ? 1.8 : 3;
    A_box(g, 3.2, h, 3, stone, -17.2, h / 2, z); A_box(g, 3.5, 0.35, 3.3, brass, -17.2, h, z);
    const mouth = A_box(g, 0.1, h * 0.55, 1.6, A_emis(0xff8a3a, 2.2), -15.58, h * 0.32, z); mouth.castShadow = false;
    furnaces.push(A_glow(g, 0xff9a4a, -15.2, h * 0.35, z, 3.2, 0.7));
    if (!near) A_box(g, 0.9, 3, 0.9, dark, -18, h + 1.5, z - 0.6); }
  const furnL = A_light(g, 0xff8a3a, 14, 14, -15, 1.5, -5);
  // right flank: a broken tower and two chain anchors with heavy chains hanging outward
  const tw = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 7, 8), stone); tw.position.set(18.5, 3.5, -16); tw.castShadow = tw.receiveShadow = true; g.add(tw);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; if (i === 2) continue; A_box(g, 1.1, 1 + (i % 3) * 0.8, 1, stone, 18.5 + Math.cos(a) * 2, 7.3 + (i % 3) * 0.3, -16 + Math.sin(a) * 2, -a); }
  A_box(g, 3, 0.6, 2, stone, 16.8, 0.3, -12.5, 0.7); // a fallen block at its foot
  const ringG = new THREE.TorusGeometry(0.42, 0.13, 5, 8), chainM = stdMat(0x3a3a40, { metalness: 0.7, roughness: 0.45 }), chainIM = new THREE.InstancedMesh(ringG, chainM, 40), mm = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(); let cc = 0;
  const anchorM = stdMat(0x24252b); // own material: only the anchors frost over
  for (const z of [-6, 3]) { A_box(g, 2.4, 1.6, 2.4, anchorM, 16.2, 0.8, z); A_box(g, 2.6, 0.3, 2.6, brass, 16.2, 1.6, z);
    for (let k = 0; k < 12; k++) { const f = k / 11, x = 16.2 + f * 9, y = 1.4 - Math.sin(f * Math.PI) * 1.1 + f * 0.2; mm.compose(new THREE.Vector3(x, Math.max(0.15, y), z + Math.sin(f * 3) * 0.3), q.setFromEuler(e3.set(0, Math.PI / 2, k % 2 ? Math.PI / 2 : 0)), new THREE.Vector3(1, 1, 1)); chainIM.setMatrixAt(cc++, mm); } }
  chainIM.count = cc; chainIM.castShadow = true; g.add(chainIM);
  // the two clusters next to the field show which giant came
  const clusterAt = [[-16, -26], [16.5, -27], [-16, 19], [16.5, 20]], decoM = v === 1 ? A_emis(0x91e5ff, 0.6, { color: 0xcfefff, roughness: 0.25 }) : v === 2 ? stdMat(0x3e4a30) : v === 3 ? stdMat(0x7a5236, { metalness: 0.6, roughness: 0.4 }) : stdMat(0x2a2522);
  const pods = [], prongs = [], frostOn = [];
  for (const [cx, cz] of clusterAt) { const near = cz > 10;
    for (let k = 0; k < 4; k++) { const x = cx + (R() - .5) * 3, z = cz + (R() - .5) * 3, h = (near ? 1.2 : 2.6) + R() * (near ? 0.6 : 2.4);
      if (v === 0) { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(h * 0.45, 0), decoM); r.position.set(x, h * 0.25, z); r.scale.y = 1.3; r.rotation.set(R(), R(), R()); r.castShadow = true; g.add(r);
        const s = A_box(g, 0.14, h * 0.5, 0.14, seamM, x + 0.3, h * 0.3, z + 0.3, R()); s.castShadow = false; }
      else if (v === 1) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.35 + R() * 0.3, h, 5), decoM); c.position.set(x, h / 2, z); c.rotation.set((R() - .5) * 0.7, 0, (R() - .5) * 0.7); g.add(c); }
      else if (v === 2) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.3, h, 5), decoM); c.position.set(x, h / 2, z); c.rotation.z = (R() - .5) * 0.9; c.castShadow = true; g.add(c);
        if (k === 0) { const pod = new THREE.Mesh(new THREE.SphereGeometry(near ? 0.55 : 0.85, 8, 6), A_emis(0xa4ce57, 0.6, { color: 0x56702c })); pod.position.set(x, near ? 0.5 : 0.8, z); pod.scale.y = 1.2; g.add(pod); pods.push(pod); } }
      else { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, h, 6), decoM); p.position.set(x, h / 2, z); p.castShadow = true; g.add(p); prongs.push(new THREE.Vector3(x, h + 0.2, z)); } }
  }
  if (v === 1) frostOn.push(anchorM); // frost climbs the anchors as the fight goes on
  // air: embers (Ashen), snow (Yeti), spores (Plague) or nothing but arcs (Storm)
  let air = null;
  if (v === 0) air = A_points(g, 60, 0xffa050, 0.28, (p) => Object.assign(p, { x: -15 - Math.random() * 12, y: Math.random() * 10, z: -30 + Math.random() * 45, s: 0.8 + Math.random() * 1.2 }), 0.8);
  if (v === 1) air = A_points(g, 140, 0xeaf6ff, 0.22, (p) => Object.assign(p, { x: (Math.random() - .5) * 70, y: Math.random() * 14, z: -45 + Math.random() * 30, s: 1.5 + Math.random() }), 0.9);
  if (v === 2) air = A_points(g, 40, 0xb8e070, 0.3, (p) => Object.assign(p, { x: (Math.random() < .5 ? -1 : 1) * (15 + Math.random() * 8), y: Math.random() * 4, z: -30 + Math.random() * 45, s: 0.3 + Math.random() * 0.4 }), 0.6);
  const arcs = []; let quakeT = 0, puffT = 0, swellT = 0, settle = 0.5, clank = false;
  for (const h of halves) h.position.y = settle;
  return {
    ev(name) {
      if (name === 'quake') { quakeT = 1; for (const h of halves) burstAt(h); }
      else if (name === 'swell') swellT = 0.8;
      else if (name === 'spawn') { puffT = 1; swellT = 0; for (const p of pods) burst3(p.position, [0xb8e070, 0x7a9a40], 10); }
      else if (name === 'bolt' && prongs.length > 1) { const a = prongs[Math.floor(Math.random() * prongs.length)]; let b = prongs[0], bd = 1e9; for (const p of prongs) { const d = p.distanceTo(a); if (p !== a && d < bd) { bd = d; b = p; } } arcs.push(arcBetween(g, a, b, 0x9fc4ff)); }
    },
    upd(dt, t) {
      if (B && B.wboss && settle > 0) { settle = Math.max(0, settle - dt * 2.2); for (const h of halves) h.position.y = settle; if (!settle && !clank) { clank = true; addShake(0.15); if (LITE) liteScene(); } } // the halves settle with a clank as the attack starts
      const left = B && B.wboss ? WB_TIME - B.time : WB_TIME, out = left < 15 ? 2 : left < 30 ? 1 : 0; // a pair of crown lights goes out at 30 and 15 s left
      lights.forEach((l, i) => { const on = l.userData.ord >= out; l.material.opacity += ((on ? 0.8 + Math.sin(t * 6 + i) * 0.15 : 0) - l.material.opacity) * Math.min(1, dt * 6); });
      rimGlow.material.opacity = 0.3 + Math.sin(t * 0.8) * 0.06; rimLight.intensity = 28 + Math.sin(t * 1.3) * 4;
      furnaces.forEach((f, i) => f.material.opacity = 0.6 + Math.sin(t * 7 + i * 2) * 0.12 + Math.sin(t * 17 + i) * 0.06); furnL.intensity = 13 + Math.sin(t * 8) * 2;
      quakeT = Math.max(0, quakeT - dt * 1.4); seamM.emissiveIntensity = 1.6 + quakeT * 4; for (const c of cracks) c.scale.x = 1 + quakeT * 2.5;
      if (puffT > 0) { puffT = Math.max(0, puffT - dt * 2); for (const p of pods) p.scale.setScalar(1 + Math.sin(puffT * Math.PI) * 0.35); }
      else if (swellT > 0) { swellT = Math.max(0, swellT - dt); const k = 1 + (1 - swellT / 0.8) * 0.4; for (const p of pods) p.scale.set(k, k * 1.2, k); }
      else for (const p of pods) p.scale.set(1, 1.2 + Math.sin(t * 2 + p.position.x) * 0.08, 1);
      if (v === 1 && B && B.wboss) { const k = Math.min(1, B.time / WB_TIME); for (const p of frostOn) p.color.setRGB(0.14 + k * 0.5, 0.15 + k * 0.62, 0.17 + k * 0.72); }
      for (let i = arcs.length - 1; i >= 0; i--) { const a = arcs[i]; a.life -= dt; a.line.material.opacity = Math.max(0, a.life * 3) * (0.6 + Math.random() * 0.4); if (a.life <= 0) { g.remove(a.line); a.line.geometry.dispose(); a.line.material.dispose(); arcs.splice(i, 1); } }
      if (air) air.upd(dt, v === 0 ? (p, d) => { p.y += d * p.s; p.x += Math.sin(t + p.z) * d * 0.3; if (p.y > 11) { p.y = 0; } }
        : v === 1 ? (p, d) => { p.y -= d * p.s; p.x += d * 2.2; if (p.y < 0) { p.y = 14; p.x = (Math.random() - .5) * 70 - 10; } }
        : (p, d) => { p.y += d * p.s; if (p.y > 4) p.y = 0; });
    }
  };
  function burstAt(h) { if (pData.length < PMAX - 60) for (let i = 0; i < 24; i++) pData.push({ x: (Math.random() - .5) * 22, y: 4 + Math.random() * 5, z: -33 + (Math.random() - .5) * 4, vx: (Math.random() - .5) * 2, vy: Math.random() * 1.5, vz: Math.random() * 1.2, g: 6, life: 1 + Math.random() * 0.8, c: new THREE.Color(V.dust[i % 3]) }); }
}
function burst3(p, cols, n) { if (pData.length < PMAX - n) for (let i = 0; i < n; i++) pData.push({ x: p.x, y: p.y + 0.4, z: p.z, vx: (Math.random() - .5) * 2, vy: 1.5 + Math.random() * 1.5, vz: (Math.random() - .5) * 2, g: 1, life: 0.8 + Math.random() * 0.6, c: new THREE.Color(cols[i % cols.length]) }); }
function arcBetween(g, a, b, color) { // a thin jagged arc between two prongs after a bolt lands
  const pts = []; for (let i = 0; i <= 8; i++) { const f = i / 8, p = a.clone().lerp(b, f); if (i && i < 8) p.add(new THREE.Vector3((Math.random() - .5) * 0.8, (Math.random() - .5) * 0.8 + Math.sin(f * Math.PI) * 1.2, (Math.random() - .5) * 0.8)); pts.push(p); }
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); g.add(line); return { line, life: 0.35 };
}

// ================= THE ABYSS · THE INVERTED STAIR =================
// The army marches on a floating causeway; a stone iris hangs over the void past the enemy line. Each cleared wave
// lights one of its five steps; after waves 5 and 10 the scenery below opens deeper (changed under the boon choice).
const stairTex = canvasTex(256, 1024, (g) => { const r = mulberry(19); // long interlocking slate strips running along the field
  g.fillStyle = '#3c3a4e'; g.fillRect(0, 0, 256, 1024);
  for (let c = 0; c < 8; c++) { let y = -r() * 200; while (y < 1024) { const h = 120 + r() * 180, v = 64 + r() * 14 | 0; g.fillStyle = `rgb(${v},${v - 2},${v + 18})`; g.fillRect(c * 32 + 1.5, y + 1.5, 29, h - 3);
    for (let k = 0; k < 8; k++) { g.fillStyle = `rgba(0,0,0,${r() * 0.12})`; g.fillRect(c * 32 + r() * 26, y + r() * h, 2 + r() * 6, 4 + r() * 20); } y += h; } }
});
const veinTex = canvasTex(64, 512, (g) => { const r = mulberry(5); g.strokeStyle = 'rgba(190,120,255,.95)'; g.lineWidth = 2;
  for (let k = 0; k < 12; k++) { g.beginPath(); let x = r() * 64, y = r() * 512; g.moveTo(x, y); for (let s = 0; s < 6; s++) { x = Math.max(0, Math.min(64, x + (r() - .5) * 26)); y += 8 + r() * 30; g.lineTo(x, y); } g.stroke(); } });
function buildStair(g, R) {
  A_sky(0x100d23, 0x30204d, 0.013, 0xe1dbff, [18, 30, 12], 2.5, 0xb8b5e2, 0x493959, 1.0, 0xb070ff, 0.7, 1.15);
  GROUND_DUST = [0x5a5670, 0x7a7690, 0x3c3a4e]; pebbleColor(0x55526a);
  // the deck: 29 wide, flat slate top, a broken underside 3 to 5 deep
  const top = stairTex.clone(); top.needsUpdate = true; top.wrapS = top.wrapT = THREE.RepeatWrapping; top.repeat.set(3.6, 2.6); top.anisotropy = 8;
  const deckTop = new THREE.Mesh(new THREE.BoxGeometry(29, 0.6, 58), [stdMat(0x2c2838), stdMat(0x2c2838), new THREE.MeshStandardMaterial({ map: top, roughness: 0.92, color: new THREE.Color(1.35, 1.33, 1.42) }), stdMat(0x1c1826), stdMat(0x2c2838), stdMat(0x2c2838)]);
  deckTop.position.set(0, -0.36, 1.5); deckTop.receiveShadow = true; g.add(deckTop); FOOT_Y = -0.048;
  const under = stdMat(0x221c30), crystal = A_emis(0x9a5cff, 1.6, { color: 0x3a2a5a });
  for (let z = -27; z < 30; z += 2.5) for (const x of [-12, 12]) { const d = 2.5 + R() * 2.6; const b = A_box(g, 5.6 + R() * 1.2, d, 2.4 + R() * 0.8, under, x + (R() - .5), -0.66 - d / 2, z, (R() - .5) * 0.2); b.castShadow = false; b.receiveShadow = false; }
  for (let i = 0; i < 26; i++) { const sd = i % 2 ? 1 : -1, z = -26 + R() * 54, c = new THREE.Mesh(new THREE.ConeGeometry(0.25 + R() * 0.25, 1 + R() * 2, 5), crystal); c.rotation.x = Math.PI; c.position.set(sd * (13.2 + R() * 1.2), -1.4 - R(), z); g.add(c); }
  for (const sd of [-1, 1]) { const vm = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 58), new THREE.MeshBasicMaterial({ map: veinTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7 }));
    vm.material.map = veinTex.clone(); vm.material.map.needsUpdate = true; vm.material.map.wrapT = THREE.RepeatWrapping; vm.material.map.repeat.set(1, 4);
    vm.rotation.x = -Math.PI / 2; vm.position.set(sd * 13.75, -0.05, 1.5); vm.renderOrder = 1; g.add(vm); }
  // the void below: dim violet depth, far below the deck
  const depth = [A_glow(g, 0x8555da, -40, -30, -10, 70, 0.18), A_glow(g, 0x8555da, 40, -30, -20, 70, 0.18)];
  const underL = A_light(g, 0x9a5cff, 40, 30, 0, -7, -6); // the strongest purple sits under the walking surface
  // the stone iris at z -33: five wedge steps around a black centre, far rim tilted up so the phone camera sees in
  const iris = new THREE.Group(); iris.position.set(0, -1.6, -35); iris.rotation.x = 0.25; g.add(iris);
  const stepM = []; const rimM = stdMat(0x403a56);
  for (let i = 0; i < 5; i++) { const a0 = i / 5 * Math.PI * 2 + 0.05, a1 = a0 + Math.PI * 2 / 5 - 0.1, sh = new THREE.Shape();
    sh.absarc(0, 0, 8, a0, a1, false); sh.absarc(0, 0, 3.2, a1, a0, true);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.9 + i * 0.35, bevelEnabled: false }); geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: 0x3a3450, emissive: 0x9a50ff, emissiveIntensity: 0, roughness: 0.8, flatShading: true }); stepM.push(mat);
    const st = new THREE.Mesh(geo, mat); st.position.y = i * 0.35; st.castShadow = true; iris.add(st); }
  const core = new THREE.Mesh(new THREE.CircleGeometry(3.3, 24), new THREE.MeshBasicMaterial({ color: 0x050308 })); core.rotation.x = -Math.PI / 2; core.position.y = 0.05; iris.add(core);
  const irisGlow = A_glow(iris, 0xa060ff, 0, -2, 0, 12, 0.45);
  const rim2 = new THREE.Mesh(new THREE.TorusGeometry(9.5, 0.35, 5, 28), A_emis(0xb668ef, 1.4, { color: 0x4a2a66 })); rim2.rotation.x = Math.PI / 2; rim2.position.y = -3; rim2.visible = false; iris.add(rim2);
  const pink = A_glow(iris, 0xee91e6, 0, 0.4, 0, 4.5, 0); pink.visible = true;
  // flanks: sliced bridge pieces float on the left, inverted pillars with crystal tips hang on the right
  const bridges = [];
  for (const [x, z] of [[-18.5, -15], [-17.5, 4]]) { const b = new THREE.Group(); b.position.set(x, -2, z); g.add(b); bridges.push({ o: b, y0: -2, ph: R() * 6 });
    A_box(b, 4, 0.6, 7, stdMat(0x48465d), 0, 0, 0); A_box(b, 3.2, 1.6, 6, under, 0, -1.1, 0);
    for (const dz of [-3, -1, 1, 3]) for (const dx of [-1.8, 1.8]) A_box(b, 0.25, 1, 0.25, rimM, dx, 0.8, dz); }
  const pillars = [];
  for (const z of [-18, -6, 7]) { const p = new THREE.Group(), y0 = z > 0 ? 3.2 : 5.5; p.position.set(17.5, y0, z); g.add(p); pillars.push({ o: p, y0, ph: R() * 6 });
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.65, 5, 8), stdMat(0x4a4462)); c.castShadow = true; p.add(c);
    A_box(p, 2, 0.5, 2, rimM, 0, 2.6, 0); A_box(p, 1.8, 0.45, 1.8, rimM, 0, -2.6, 0);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.6, 2.2, 5), crystal); tip.rotation.x = Math.PI; tip.position.y = -3.9; p.add(tip); A_glow(p, 0xa060ff, 0, -4.4, 0, 2.4, 0.6); }
  const debris = []; for (let i = 0; i < 9; i++) { const sd = i % 2 ? 1 : -1, d = new THREE.Mesh(new THREE.DodecahedronGeometry(0.4 + R() * 0.7, 0), under); d.position.set(sd * (22 + R() * 14), -1 - R() * 5, -40 + R() * 60); d.rotation.set(R(), R(), R()); g.add(d); debris.push({ o: d, y0: d.position.y, ph: i % 3 * 2.1 }); }
  let last = { w: 1, p: false };
  const shards = A_points(g, 70, 0xc8a0ff, 0.26, (p) => Object.assign(p, { x: (Math.random() < .5 ? -1 : 1) * (14.6 + Math.random() * 4), y: -6 + Math.random() * 10, z: -30 + Math.random() * 58, s: 0.5 + Math.random() * 0.8 }), 0.8);
  return {
    upd(dt, t) {
      const r = abyssRun && !abyssRun.endless ? abyssRun : null; if (r) last = { w: r.wave, p: !!r.pending }; else if (!(B && B.abyss)) last = { w: 1, p: false }; // after the run ends the last look holds through the results
      const c = last.w - 1, tw = last.p || last.w > ABYSS_N ? Math.max(1, c) : last.w, tier = Math.min(2, Math.floor((tw - 1) / 5)), lit = last.p || last.w > ABYSS_N ? c - tier * 5 : (last.w - 1) - tier * 5;
      stepM.forEach((m, i) => { const k = i < lit ? 0.5 + Math.sin(t * 2 + i) * 0.08 : 0; m.emissiveIntensity += (k - m.emissiveIntensity) * Math.min(1, dt * 3); });
      for (const b of bridges) { const ty = b.y0 - (tier >= 1 ? 3 : 0); b.o.position.y += (ty + Math.sin(t * 0.7 + b.ph) * 0.25 - b.o.position.y) * Math.min(1, dt * 1.5); }
      for (const p of pillars) p.o.position.y = p.y0 + Math.sin(t * 0.6 + p.ph) * 0.25;
      for (const d of debris) { d.o.position.y = d.y0 + Math.sin(t * 0.8 + d.ph) * 0.25; d.o.rotation.y += dt * 0.2; }
      rim2.visible = tier >= 1; rim2.position.y += ((tier >= 2 ? -5 : -3) - rim2.position.y) * Math.min(1, dt * 1.5); rim2.rotation.z += dt * 0.1;
      pink.material.opacity += ((tier >= 2 ? 0.8 + Math.sin(t * 2) * 0.15 : 0) - pink.material.opacity) * Math.min(1, dt * 2);
      irisGlow.material.opacity = 0.4 + Math.sin(t * 0.6) * 0.1; underL.intensity = 38 + Math.sin(t * 0.5) * 6;
      for (const d of depth) d.material.opacity = 0.14 + tier * 0.05;
      const sp = 1 + tier * 0.8; shards.upd(dt, (p, d) => { p.y += d * p.s * sp; if (p.y > 5) { p.y = -6; } });
    }
  };
}

// ================= ENDLESS SURVIVAL · LASTLIGHT PASS =================
// A hill fort holds through the last golden hour. Every fifth wave the defenders light the next signal fire,
// and the fort takes one more scar: a torn banner, a broken parapet, a fallen tent, a roofless tower.
let PASS_TEX = null;
function passTex() { if (PASS_TEX) { const t = PASS_TEX.clone(); t.needsUpdate = true; return t; } const r = mulberry(31); return PASS_TEX = canvasTex(1024, 1024, (g) => { // packed ochre earth, dry grass, two broken wagon tracks, a long wall shadow
  g.fillStyle = '#8c7457'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 260; i++) { const x = r() * 1024, y = r() * 1024, rr = 10 + r() * 60, gr = g.createRadialGradient(x, y, 0, x, y, rr), c = r() < 0.4 ? '170,150,110' : r() < 0.6 ? '120,130,70' : '100,80,58';
    gr.addColorStop(0, `rgba(${c},${0.15 + r() * 0.25})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  g.strokeStyle = 'rgba(160,140,90,.5)'; g.lineWidth = 1.5; for (let i = 0; i < 900; i++) { const x = r() * 1024, y = r() * 1024; if (Math.abs(x - 512) < 170 && r() < 0.8) continue; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 6, y - 5 - r() * 8); g.stroke(); } // grass blades, thin on the field
  // wagon tracks around x = +-6 (the texture spans 120 units: 8.53 px a unit), broken so they never read as lanes
  for (const tx of [-6, 6]) for (const off of [-0.7, 0.7]) { g.strokeStyle = 'rgba(70,55,38,.35)'; g.lineWidth = 5; let y = 0; while (y < 1024) { const len = 60 + r() * 140; g.beginPath(); const x = 512 + (tx + off) * 8.53 + Math.sin(y / 90) * 6; g.moveTo(x, y); g.lineTo(x + Math.sin((y + len) / 90) * 6, y + len); g.stroke(); y += len + 20 + r() * 80; } }
  const sh = g.createLinearGradient(0, 0, 400, 300); sh.addColorStop(0, 'rgba(40,24,10,.45)'); sh.addColorStop(1, 'rgba(40,24,10,0)'); g.fillStyle = sh; g.beginPath(); g.moveTo(0, 0); g.lineTo(420, 0); g.lineTo(0, 380); g.fill(); // shadow of the left wall across one corner
  for (let i = 0; i < 60; i++) { const x = (r() < .5 ? r() * 300 : 724 + r() * 300), y = r() * 1024; g.fillStyle = `rgba(60,40,24,${r() * 0.3})`; g.fillRect(x, y, 4 + r() * 10, 2 + r() * 4); } // scuffs and ruts at the margins
}); }
function buildPass(g, R) {
  A_sky(0xe9b77b, 0xb99a78, 0.008, 0xffd49b, [-26, 29, -12], 2.9, 0xd1e0e4, 0x76634c, 1.15, 0xffb070, 0.45, 1.0);
  GROUND_DUST = [0xb09070, 0x9a7a58, 0xc8aa84]; pebbleColor(0x8a7458);
  const near = passTex(); near.anisotropy = 8; near.userData = { keep: 1 }; const keepTex = PASS_TEX; keepTex.userData = { keep: 1 };
  const far = passTex(); far.wrapS = far.wrapT = THREE.RepeatWrapping; far.repeat.set(5, 5);
  const ground = A_ground(g, 260, far, -0.08, 0); ground.material.color.setScalar(0.92);
  const fm = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ map: near, roughness: 1 })); fm.rotation.x = -Math.PI / 2; fm.position.y = -0.06; fm.receiveShadow = true; g.add(fm); FOOT_Y = -0.048;
  const stoneT = DECO_TEX.wall ? DECO_TEX.wall.clone() : null; if (stoneT) { stoneT.needsUpdate = true; stoneT.wrapS = stoneT.wrapT = THREE.RepeatWrapping; stoneT.repeat.set(1.5, 1.5); }
  const stone = stoneT ? new THREE.MeshStandardMaterial({ map: stoneT, color: 0xe8d0a8, roughness: 0.9 }) : stdMat(0xb09878), wood = stdMat(0x6a4a2c), roofM = stdMat(0x8a3a28);
  // the breach: two watchtowers 6 x 6 at x = +-9, z -33 (9 and 7 high), a 12-wide gap with an empty pale road through it
  const towers = [];
  for (const [sd, h] of [[-1, 9], [1, 7]]) { const tg = new THREE.Group(); tg.position.set(sd * 9, 0, -33); g.add(tg);
    A_box(tg, 6, h, 6, stone, 0, h / 2, 0); const pars = []; for (const [dx, dz] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4], [0, 2.4], [-2.4, 0], [2.4, 0]]) pars.push(A_box(tg, 1.2, 1, 1.2, stone, dx, h + 0.5, dz));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 3.2, 4), roofM); roof.position.y = h + 2.6; roof.rotation.y = Math.PI / 4; roof.castShadow = true; tg.add(roof);
    for (const k of [0, 1]) A_box(tg, 6, 3 + k, 2, stone, sd * (5 + k * 5), 1.5 + k * 0.4, -1 - k * 2, sd * (0.4 + k * 0.3)); // broken wall angled away from the gap
    towers.push({ pars, roof }); }
  const roadT = canvasTex(64, 256, (c) => { const r = mulberry(8); const gr = c.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, 'rgba(214,190,146,0)'); gr.addColorStop(0.25, 'rgba(214,190,146,.55)'); gr.addColorStop(0.75, 'rgba(214,190,146,.55)'); gr.addColorStop(1, 'rgba(214,190,146,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 256);
    const fade = c.createLinearGradient(0, 0, 0, 256); fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(0.85, 'rgba(0,0,0,0)'); c.globalCompositeOperation = 'destination-out'; c.fillStyle = fade; c.fillRect(0, 0, 64, 256); c.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(110,85,55,${r() * 0.25})`; c.fillRect(8 + r() * 48, r() * 256, 2 + r() * 4, 2 + r() * 6); } });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(10, 34), new THREE.MeshBasicMaterial({ map: roadT, transparent: true, depthWrite: false, color: 0xd8c8a8 })); road.rotation.x = -Math.PI / 2; road.position.set(0, -0.04, -46); road.renderOrder = 1; g.add(road);
  // left: the defenders' camp
  addProps(g, 'tent', [[-18.5, -10, 0.4, 1.1]], true);
  const tent2 = new THREE.Group(); tent2.position.set(-17.5, 0, 5); g.add(tent2); addProps(tent2, 'tent', [[0, 0, 1.1, 1]], true);
  for (let i = 0; i < 3; i++) for (let k = 0; k < 3 - i; k++) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 3, 7), wood); lg.rotation.x = Math.PI / 2; lg.position.set(-16 + k * 0.6 + i * 0.3, 0.28 + i * 0.5, -2); lg.castShadow = true; g.add(lg); } // stacked timber
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 6, 6), wood); pole.position.set(-15.6, 3, -18); pole.rotation.z = 0.12; pole.castShadow = true; g.add(pole);
  const clothGeo = new THREE.PlaneGeometry(2, 3, 8, 4); clothGeo.translate(1, -1.5, 0);
  const cloth = new THREE.Mesh(clothGeo, new THREE.MeshStandardMaterial({ color: 0x2a5a9a, side: THREE.DoubleSide, roughness: 0.85 })); cloth.position.set(-15.25, 5.8, -18); cloth.castShadow = true; g.add(cloth);
  const cloth0 = Float32Array.from(clothGeo.attributes.position.array);
  // right: the damaged rampart, a catapult, rubble and five beacon bowls along the inside of the wall
  addProps(g, 'catapult', [[18.5, -11, -1.2, 1]], true);
  addProps(g, 'rubble', [[16.5, -22, 1, 0.9], [17, 15, 2, 0.8], [-16, 14, 0.5, 0.8]], true);
  const rampart = []; for (let z = -24; z <= 5; z += 4.2) rampart.push(A_box(g, 1.2, 1 + R() * 0.5, 3.6, stone, 17.2, 0.6, z, (R() - .5) * 0.1));
  const BEACON_Z = [-19, -13, -7, -1, 5], beacons = [];
  for (const z of BEACON_Z) { const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.3, 0.45, 8), stdMat(0x3a3026, { metalness: 0.5 })); bowl.position.set(15.5, 1.1, z); g.add(bowl);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.9, 6), wood); leg.position.set(15.5, 0.45, z); g.add(leg);
    const fl = A_glow(g, 0xff9a3a, 15.5, 1.9, z, 1.6, 0, 2.4), core = A_glow(g, 0xfff0c0, 15.5, 1.6, z, 0.6, 0, 0.9); beacons.push({ fl, core, z, on: 0 }); }
  const beaconL = A_light(g, 0xff9a3a, 0, 18, 15, 2.5, 0);
  // grass tufts at the margins lean in the wind (one instanced mesh)
  const tuftG = new THREE.ConeGeometry(0.18, 0.7, 4); tuftG.translate(0, 0.35, 0);
  const tufts = new THREE.InstancedMesh(tuftG, stdMat(0x9a9050), 90), tm = new THREE.Matrix4(), tq = new THREE.Quaternion(), te = new THREE.Euler(), tufP = [];
  for (let i = 0; i < 90; i++) { const x = (R() < .5 ? -1 : 1) * (13.5 + R() * 14), z = -30 + R() * 58; if (heroZone(x, z)) continue; tufP.push([x, z, 0.7 + R() * 0.6]); } tufts.count = tufP.length;
  const tv = new THREE.Vector3(), ts = new THREE.Vector3();
  g.add(tufts);
  const dust = []; for (let i = 0; i < 4; i++) { const d = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xf0d8b0, transparent: true, opacity: 0, depthWrite: false })); d.scale.set(14, 3, 1); d.position.set(-40, 1.2, -44 - i * 3); g.add(d); dust.push({ s: d, x: -40 - i * 25, sp: 6 + i * 2 }); }
  let pulse = -1, lastW = 0, lastW2 = 1;
  return {
    upd(dt, t) {
      const r = abyssRun && abyssRun.endless ? abyssRun : null; if (r) lastW2 = r.wave; else if (!(B && B.endless)) lastW2 = 1; const w = lastW2, earned = Math.floor((w - 1) / 5), lit = Math.min(5, earned);
      if (w !== lastW) { if (lastW && w > lastW && (w - 1) % 5 === 0 && earned > 5) pulse = 0; lastW = w; } // past wave 25 a pulse runs through all five fires
      if (pulse >= 0) pulse += dt * 4;
      beacons.forEach((b, i) => { const want = i < lit ? 1 : 0; b.on += (want - b.on) * Math.min(1, dt * 3); const p = pulse >= 0 ? Math.max(0, 1 - Math.abs(pulse - i)) * 0.8 : 0;
        const k = b.on * (0.85 + Math.sin(t * 9 + i * 2) * 0.1 + Math.sin(t * 23 + i) * 0.06) + p; b.fl.material.opacity = Math.min(1, k); b.core.material.opacity = Math.min(1, k); b.fl.scale.set(1.6 + p, (2.4 + p) * (0.9 + Math.sin(t * 11 + i) * 0.1), 1);
        if (b.on > 0.5 && Math.random() < dt * 5 && pData.length < PMAX - 40) pData.push({ x: 15.5, y: 2, z: b.z, vx: (Math.random() - .5) * 0.4, vy: 1.4 + Math.random(), vz: (Math.random() - .5) * 0.4, g: -0.3, life: 0.8 + Math.random() * 0.6, c: new THREE.Color(0xffb050) }); });
      if (pulse > 6) pulse = -1;
      beaconL.intensity = lit ? 10 + lit * 4 + Math.sin(t * 9) * 2 : 0; beaconL.position.z = lit ? (BEACON_Z[0] + BEACON_Z[lit - 1]) / 2 : 0;
      // scars of a long defence: at 5 the banner tears, at 10 a parapet breaks, at 15 a tent falls, at 20 a tower loses its roof
      const torn = earned >= 1, pa = clothGeo.attributes.position, gust = earned % 2 ? 1.6 : 1; // clear and dusty wind take turns every five waves
      for (let i = 0; i < pa.count; i++) { const x0 = cloth0[i * 3], y0 = cloth0[i * 3 + 1], f = x0 / 2; let x = x0 * (torn && y0 < -1.6 ? 0.55 : 1);
        pa.setXYZ(i, x, y0, Math.sin(t * 3.2 * gust - x0 * 2.2 + y0 * 0.4) * 0.28 * f); }
      pa.needsUpdate = true; clothGeo.computeVertexNormals();
      rampart[2].visible = earned < 2; // at wave 10 a section of the rampart beside the fires is knocked out
      tent2.scale.y = earned >= 3 ? 0.35 : 1; tent2.rotation.z = earned >= 3 ? 0.12 : 0;
      towers[1].roof.visible = earned < 4;
      tufP.forEach(([x, z, s], i) => { tm.compose(tv.set(x, -0.06, z), tq.setFromEuler(te.set(0, 0, -0.25 * gust - Math.sin(t * 2 * gust + x * 0.3 + z * 0.2) * 0.12)), ts.setScalar(s)); tufts.setMatrixAt(i, tm); }); tufts.instanceMatrix.needsUpdate = true;
      for (const d of dust) { d.x += dt * d.sp; if (d.x > 40) d.x = -40 - Math.random() * 30; d.s.position.x = d.x; d.s.material.opacity = (state === 'prep' ? 0.35 : 0.12) * Math.max(0, 1 - Math.abs(d.x) / 40) * (earned % 2 ? 1.6 : 1); }
    }
  };
}
