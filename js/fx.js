'use strict'; // part of the game script: the js/*.js files run in order and share one scope (see index.html)
// ---- skill fx: light pillars, ground decals, one reusable flash light ----
const fxObjs = [];
const beamTex = canvasTex(8, 128, (g) => { const r = g.createLinearGradient(0, 0, 0, 128); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.55, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = r; g.fillRect(0, 0, 8, 128); });
const pillarGeo = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true); pillarGeo.translate(0, 0.5, 0);
const decalGeo = new THREE.CircleGeometry(1, 40); decalGeo.rotateX(-Math.PI / 2);
function pillar(x, y, color, R, life, op, H) {
  op = op == null ? 1 : op; H = H || 14;
  const m = new THREE.Mesh(pillarGeo, new THREE.MeshBasicMaterial({ map: beamTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.position.set(toX(x), 0, toZ(y)); scene.add(m);
  fxObjs.push({ m, life, max: life, upd: (o, k) => { const e = 1 - k; o.m.scale.set(R * (0.4 + 0.6 * Math.min(1, e * 4)), H * Math.min(1, e * 5), R * (0.4 + 0.6 * Math.min(1, e * 4))); o.m.material.opacity = op * Math.min(1, k * 2.5); } });
}
function decal(x, y, R, color, life, dark) {
  const m = new THREE.Mesh(decalGeo, new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, depthWrite: false, blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending }));
  m.position.set(toX(x), 0.04, toZ(y)); m.scale.setScalar(R / 20); scene.add(m);
  const o = { m, life, max: life, upd: (o, k) => { o.m.material.opacity = dark ? Math.min(0.85, k * 2) : (0.35 + 0.35 * Math.sin(performance.now() / 60)) * Math.min(1, k * 4); } };
  fxObjs.push(o); return o;
}
// moonlight shafts: soft additive beams slanting down from the key light's side of the sky, slowly breathing.
// Each beam is one quad turned about its own axis to face the camera, so it reads as a light line from any camera angle.
const shaftTex = canvasTex(64, 256, (g, w, h) => {
  const hx = g.createLinearGradient(0, 0, w, 0); hx.addColorStop(0, 'rgba(255,255,255,0)'); hx.addColorStop(0.5, 'rgba(255,255,255,1)'); hx.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = hx; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-in';
  const vy = g.createLinearGradient(0, 0, 0, h); vy.addColorStop(0, 'rgba(255,255,255,0)'); vy.addColorStop(0.25, 'rgba(255,255,255,.9)'); vy.addColorStop(0.8, 'rgba(255,255,255,.35)'); vy.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = vy; g.fillRect(0, 0, w, h); });
const SHAFTS = [[-13, -16, 1.6, 0.2], [-7, -6, 2.6, 0.15], [-1, -19, 1.2, 0.22], [4, -2, 2.2, 0.16], [9, -14, 1.5, 0.2], [14, 2, 2.8, 0.13], [-12, 10, 2, 0.16], [0, 12, 1.4, 0.2], [7, 18, 2.4, 0.14], [16, 14, 1.3, 0.18]].map(([x, z, w, op], i) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shaftTex, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  m.renderOrder = 3; m.frustumCulled = false; m.userData = { x, z, w, op, i }; scene.add(m); return m; });
const _sd = new THREE.Vector3(), _sn = new THREE.Vector3(), _sx = new THREE.Vector3(), _sc = new THREE.Vector3(), _sm = new THREE.Matrix4();
function updateShafts(t) {
  _sd.copy(key.position).sub(key.target.position).normalize(); const len = 46;
  for (const m of SHAFTS) { const u = m.userData;
    _sc.set(u.x + Math.sin(t * 0.05 + u.i) * 1.5, 0, u.z).addScaledVector(_sd, len * 0.3);            // beam centre: the foot sinks into the ground, the rest climbs toward the light
    _sn.copy(camera.position).sub(_sc); _sn.addScaledVector(_sd, -_sn.dot(_sd)).normalize();             // face the camera around the beam axis
    _sx.crossVectors(_sd, _sn); _sm.makeBasis(_sx, _sd, _sn).scale(_v.set(u.w, len, 1)).setPosition(_sc); m.matrix.copy(_sm); m.matrixAutoUpdate = false; m.matrixWorldNeedsUpdate = true;
    m.material.color.copy(key.color); m.material.opacity = u.op * (0.65 + 0.35 * Math.sin(t * 0.35 + u.i * 1.9)); }
}
const flashLight = new THREE.PointLight(0xffffff, 0, 60, 1.6); flashLight.position.set(0, 6, 0); scene.add(flashLight); let flashI = 0;
function flashAt(x, y, color, I) { flashLight.color.set(color); flashLight.position.set(toX(x), 6, toZ(y)); flashI = Math.max(flashI, I); }
// quick bright flash where a blow lands
const sparkTex = canvasTex(64, 64, (g) => { g.translate(32, 32); g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 4 * (i ? 1 : 0.5)); g.beginPath(); g.moveTo(-30, 0); g.lineTo(0, -3); g.lineTo(30, 0); g.lineTo(0, 3); g.fill(); } const r = g.createRadialGradient(0, 0, 0, 0, 0, 14); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(-14, -14, 28, 28); });
function hitSpark() {} // the star flash on every blow is gone (the user found it ugly): a blow shows its burst, ring and decal only
// Sister of Dawn's Radiant Mend: a sun bursts open over her head, golden rune circles turn beside her and under every healed squad
const runeTex = canvasTex(256, 256, (g) => { g.translate(128, 128); g.strokeStyle = g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 8;
  const C = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 6.2832); g.stroke(); };
  C(118, 5); C(103, 2.5); C(70, 3);
  for (let i = 0; i < 48; i++) { const a = i / 48 * 6.2832, r0 = i % 4 ? 107 : 104; g.lineWidth = i % 4 ? 2 : 4; g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * 115, Math.sin(a) * 115); g.stroke(); } // the rune band
  g.lineWidth = 3; for (const o of [0, Math.PI]) { g.beginPath(); for (let i = 0; i < 3; i++) { const a = o + i / 3 * 6.2832 - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 100, Math.sin(a) * 100); } g.closePath(); g.stroke(); } // six-point star
  g.lineWidth = 2.5; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; g.beginPath(); g.ellipse(Math.cos(a) * 36, Math.sin(a) * 36, 34, 12, a, 0, 6.2832); g.stroke(); } // flower
  g.beginPath(); g.arc(0, 0, 11, 0, 6.2832); g.fill(); });
const sunTex = canvasTex(256, 256, (g) => { g.translate(128, 128); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832, L = i % 2 ? 70 : 124, w = i % 2 ? 0.06 : 0.04, r = g.createLinearGradient(0, 0, Math.cos(a) * L, Math.sin(a) * L);
    r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a - w) * L, Math.sin(a - w) * L); g.lineTo(Math.cos(a + w) * L, Math.sin(a + w) * L); g.fill(); }
  const r = g.createRadialGradient(0, 0, 0, 0, 0, 46); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(-46, -46, 92, 92); });
function fxSprite(tex, color, x, y, z, upd, life) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
  m.position.set(x, y, z); m.scale.setScalar(0.001); scene.add(m); fxObjs.push({ m, life, max: life, upd }); return m; }
function groundRune(x, y, R, color, life, spin) { // a rune circle lying on the ground, turning
  const m = new THREE.Mesh(decalGeo, new THREE.MeshBasicMaterial({ map: runeTex, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.set(toX(x), 0.07, toZ(y)); scene.add(m);
  fxObjs.push({ m, life, max: life, upd: (o, k) => { const e = 1 - k; o.m.rotation.y = e * spin; o.m.scale.setScalar(R * (0.6 + 0.4 * Math.min(1, e * 6))); o.m.material.opacity = Math.min(1, e * 6) * Math.min(1, k * 3); } });
}
function dawnRadiance(u) {
  const X = toX(u.x), Z = toZ(u.y), L = 1.7;
  fxSprite(glowTex, 0xffe6a0, X, 4.4, Z, (o, k) => { const e = 1 - k; o.m.scale.setScalar(10 * Math.min(1, e * 5)); o.m.material.opacity = 0.7 * Math.min(1, k * 3); }, L);
  fxSprite(sunTex, 0xfff2c0, X, 4.4, Z, (o, k) => { const e = 1 - k; o.m.scale.setScalar(7.5 * Math.min(1, e * 4) * (1 + Math.sin(e * 20) * 0.04)); o.m.material.rotation = e * 0.9; o.m.material.opacity = Math.min(1, k * 3); }, L);
  for (const sd of [-1, 1]) fxSprite(runeTex, 0xffd870, X + sd * 2.6, 2.6, Z, (o, k) => { const e = 1 - k; o.m.scale.setScalar(2.8 * Math.min(1, e * 5)); o.m.material.rotation = e * 2.4 * sd; o.m.material.opacity = Math.min(1, e * 5) * Math.min(1, k * 3); }, L);
  groundRune(u.x, u.y, 3.4, 0xffd870, L, 1.6);
}
// music notes that swirl up around a healed squad
const noteTex = ['\u266A', '\u266B'].map(ch => canvasTex(64, 64, (g) => { g.font = 'bold 50px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6; g.strokeStyle = 'rgba(40,30,10,.85)'; g.strokeText(ch, 32, 34); g.shadowColor = '#fff6c0'; g.shadowBlur = 10; g.fillStyle = '#fff'; g.fillText(ch, 32, 34); }));
const NOTE_COLS = [0xffe08a, 0x9cff8a, 0xfff6d0, 0xb8ffd8];
function notes(x, y, n, S) {
  for (let i = 0; i < n && fxObjs.length < 300; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTex[i % 2], color: NOTE_COLS[(i + Math.floor(Math.random() * 4)) % 4], depthWrite: false, depthTest: false, transparent: true }));
    const X = toX(x), Z = toZ(y), a0 = i / n * 6.28 + Math.random(), R = 1.1 + Math.random() * 0.4, life = 1.8 + Math.random() * 0.6, dl = i * 0.08;
    m.scale.setScalar(0.001); scene.add(m);
    fxObjs.push({ m, life: life + dl, max: life + dl, upd: (o, k) => {
      const e = Math.max(0, (1 - k) * (life + dl) - dl) / life; if (e <= 0) return; const a = a0 + e * 7, r = R * (1 - e * 0.35);
      o.m.position.set(X + Math.cos(a) * r, 0.5 + e * 3.2 + Math.sin(e * 18) * 0.12, Z + Math.sin(a) * r * 0.8);
      o.m.scale.setScalar(S * Math.min(1, 0.4 + e * 5)); o.m.material.opacity = Math.min(1, (1 - e) * 3); o.m.material.rotation = Math.sin(e * 10) * 0.35;
    } });
  }
}
// background life: small NPC skirmishes beside the board, green spirit flames and drifting motes
const SKIRM = [[-21.5, -8, 'pike', 'guard'], [22, 6, 'guard', 'pike'], [-22, 17, 'pike', 'pike']]; // outside the ruin walls, among the rocks
function pushSkirmish(t) {
  if (state === 'title') return;
  SKIRM.forEach(([X, Z, a, b], i) => {
    const ph = t * 2.2 + i * 1.7, swing = Math.max(0, Math.sin(ph)), swing2 = Math.max(0, Math.sin(ph + Math.PI)), sway = 0;
    pushSquad(a, 1, 0, X + sway, Z + 1.3, Math.PI, { s: 1.05, lunge: swing, frac: 0.5 });
    pushSquad(b, 1, 1, X + sway, Z - 1.3, 0, { s: 1.05, frac: 0.5, lunge: swing2, hit: swing > 0.95 ? 1 : 0 });
    if ((swing > 0.97 || swing2 > 0.97) && Math.random() < 0.25 && pData.length < PMAX - 40) { _p.set(X + sway + (Math.random() - .5), 0.9, Z + (Math.random() - .5) * 0.4); trail(_p, [0xfff0b0, 0xffffff, 0xffb84a], 3); }
  });
}
const SPIRIT = [[-19.5, -15], [19.8, -8], [-20, 0], [19.6, 8], [-19.8, 15], [19.8, 20], [-24, -6], [24.5, 2], [-24, 10], [24.5, 16]];
function addSpiritFlames(env) { // green ghost-fire braziers; flicker through pulses, sparks rise in updateFx
  for (const [x, z] of SPIRIT) {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.25, 0.4, 8), stdMat(0x2a2a26, { metalness: 0.4 })); bowl.position.set(x, 0.2, z); env.add(bowl);
    const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x3dff7a, blending: THREE.AdditiveBlending, depthWrite: false })); fl.position.set(x, 1.0, z); fl.scale.set(1.6, 2.4, 1); env.add(fl);
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xd8ffe0, blending: THREE.AdditiveBlending, depthWrite: false })); core.position.set(x, 0.75, z); core.scale.set(0.6, 0.9, 1); env.add(core);
    const pl = new THREE.PointLight(0x3dff7a, 9, 9, 2); pl.position.set(x, 1.4, z); env.add(pl);
    pulses.push({ o: pl, base: 9, amp: 2.5, sp: 7 }, { o: fl, base: 1.9, amp: 0.3, sp: 9, sc: 1 }, { o: core.material, base: 0.85, amp: 0.15, sp: 13, op: 1 });
  }
}
const motes = Array.from({ length: 70 }, (_, i) => ({ x: (Math.random() - .5) * 44, y: 0.5 + Math.random() * 6, z: -30 + Math.random() * 62, p: Math.random() * 6.28, s: 0.3 + Math.random() * 0.6 }));
const mPos = new Float32Array(motes.length * 3), mGeo = new THREE.BufferGeometry(); mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
const motePts = new THREE.Points(mGeo, new THREE.PointsMaterial({ size: 0.3, map: glowTex, color: 0xb8ff9a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })); motePts.frustumCulled = false; scene.add(motePts);
// embers drifting over the arena
const embers = Array.from({ length: 90 }, () => ({ x: (Math.random() - .5) * 40, y: Math.random() * 14, z: (Math.random() - .5) * 64, s: 0.3 + Math.random() * 0.7 }));
const ePos = new Float32Array(embers.length * 3), eGeo = new THREE.BufferGeometry(); eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
const emberMat = new THREE.PointsMaterial({ size: 0.22, map: glowTex, color: 0x8fb4ff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false });
const emberPts = new THREE.Points(eGeo, emberMat); emberPts.frustumCulled = false; scene.add(emberPts);
// shock rings
const rings = []; const ringGeo = new THREE.RingGeometry(0.85, 1, 40); ringGeo.rotateX(-Math.PI / 2);
function ring(x, y, R, color) { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.set(toX(x), 0.08, toZ(y)); scene.add(m); rings.push({ m, r: 0.3, max: R / 20, life: 0.45 }); }
// heroes and the warlord stand out from the squads, each in its own way:
//  Stormcaller: blue sparks circle him and small bolts crackle at his feet · Sister of Dawn: warm light under her, motes rising
//  Ember Witch: fire wisps orbit her, embers drift up · Iron Warden: a steel glow · Warlord: a red glow and rising embers
const AURA = {
  h_storm:  { col: 0x7fd4ff, disc: 0, orb: 0, riseN: 0, thunder: 1 }, // no lights round him: he carries a thunderbolt in his hand instead
  h_dawn:   { col: 0xffd98a, disc: 0, discR: 2.4, orb: 2, orbR: 0.8, orbY: 2.2, orbS: 0.9, orbSz: 0.8, rise: [0xfff3c4, 0xffd98a], riseN: 14 },
  h_ember:  { col: 0xff7a2a, disc: 0.6, orb: 3, orbR: 1.0, orbY: 1.2, orbS: 3.4, orbSz: 0.95, rise: [0xffcf6b, 0xff7a2a, 0xff3a1a], riseN: 18 },
  h_tide:   { col: 0x4fd8ff, disc: 0.5, orb: 0, water: 1, rise: [0xffffff, 0xbff4ff, 0x4fd8ff], riseN: 10 },
  h_warden: { col: 0x9fc8ff, disc: 0, orb: 0, gear: 1, orbR: 1.1, orbY: 1.0, orbS: 1.2, orbSz: 0.75, rise: [0xdfeeff], riseN: 5 },
  boss:     { col: 0xff3a22, disc: 0, orb: 0, rise: [0xff5a2a, 0x401010, 0xffb08a], riseN: 26, riseR: 2.2 },
};
const auraGlow = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), auras = new Map();
let auraT = 0;
const AURA_DROPS = 90;
// ---- Stormcaller's thunderbolt: held in his right hand, crackling; thrown at the foe, it re-forms in his hand ----
// a real thunderbolt: the classic zigzag shape, extruded with a bevel. White-hot core, a blue glowing shell, a halo and little
// sparks that crackle round it (three sets that take turns). Along +Y, about len tall.
const BOLT_SHAPE = (() => { const sh = new THREE.Shape(), P = [[-0.1, 1], [0.38, 1], [0.06, 0.18], [0.42, 0.18], [-0.22, -1], [0.0, -0.12], [-0.36, -0.12]];
  sh.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length; i++) sh.lineTo(P[i][0], P[i][1]); sh.closePath(); return sh; })();
const boltGeo = new THREE.ExtrudeGeometry(BOLT_SHAPE, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2 }); boltGeo.center();
const boltCoreMat = new THREE.MeshBasicMaterial({ color: 0xffd640 }); // gold core, shared by every bolt
boltGeo.userData.shared = boltCoreMat.userData.shared = true; // dropShot leaves these alone: disposing them on every Stormcaller shot re-uploaded the shape each time
function thunderBolt(len) {
  const g = new THREE.Group(), k = len / 2;
  const core = new THREE.Mesh(boltGeo, boltCoreMat); core.scale.setScalar(k); // gold
  const shell = new THREE.Mesh(boltGeo, new THREE.MeshBasicMaterial({ color: 0xff9000, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })); shell.scale.set(k * 1.14, k * 1.05, k * 1.6);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc040, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.45 })); halo.scale.setScalar(len * 1.1);
  g.add(halo, shell, core); g.userData.parts = { shell, halo, sparks: [] };
  for (let v = 0; v < 3; v++) { const sg = new THREE.Group(); // sparks jumping off the bolt's edges
    for (let j = 0; j < 3; j++) { const y = (Math.random() - 0.5) * len * 0.9, side = Math.random() < 0.5 ? -1 : 1, a = new THREE.Vector3(side * 0.18 * k, y, 0), b = a.clone().add(new THREE.Vector3(side * (0.35 + Math.random() * 0.35) * k, (Math.random() - 0.5) * 0.5 * k, (Math.random() - 0.5) * 0.3));
      sg.add(boltTube(zigzag(a, b, 3, 0.12 * k), 0.018, 0xfff0b0, 0.9)); }
    sg.visible = !v; g.add(sg); g.userData.parts.sparks.push(sg); }
  return g;
}
function animBolt(b, t) { const P = b.userData.parts, f = Math.floor(t * 16) % 3; P.sparks.forEach((sg, i) => { sg.visible = i === f && Math.random() < 0.85; });
  P.shell.material.opacity = 0.35 + Math.random() * 0.2; P.halo.material.opacity = 0.38 + Math.sin(t * 19) * 0.1; }
const _hd = new THREE.Vector3(), _hf = new THREE.Vector3(), _hy = new THREE.Vector3(), _hz = new THREE.Vector3(), _hx = new THREE.Vector3(), _hm = new THREE.Matrix4();
function heldThunder() { const g = new THREE.Group(); g.add(thunderBolt(0.5));
  g.traverse(o => { o.renderOrder = 6; }); scene.add(g); return g; } // depth-tested: the fingers close over it, so it sits in the fist instead of floating on top
const HAND = { side: -0.37, up: 1.26, fwd: 0.79 }; // fallback hand spot (camp screen, first frame): measured from the tracked right hand, so it never starts on the other side
const HAND_V = { h_storm: 720, h_ember: 8, h_tide: 0, h_dawn: 4428, h_warden: 720 }; // h_tide: her own model now (it was Ember's, recoloured)
const HAND_VL = { h_warden: 3703, h_tide: 6482 }; // the left hand (the Warden's shield hand), found the same way: a marked vertex checked on screen
const PREP_HU = {}; // camp screen: per hero, the hands the renderer tracked this frame (in battle they live on the unit)
// ---- the Iron Warden's sword and shield (his model came without them): the sword gripped in his right fist, a big heater shield on his left forearm ----
// low metalness: with no environment to reflect, full metal reads black
const steelM = new THREE.MeshStandardMaterial({ color: 0xe8eef6, metalness: 0.35, roughness: 0.3, emissive: 0x2a3038 }), goldM = new THREE.MeshStandardMaterial({ color: 0xe0aa44, metalness: 0.4, roughness: 0.35, emissive: 0x2a1c06 }), gripM = new THREE.MeshStandardMaterial({ color: 0x3a2214, roughness: 0.85 }), shieldM = new THREE.MeshStandardMaterial({ color: 0xb4bcc8, metalness: 0.35, roughness: 0.4, emissive: 0x1a1e24 }), crestM = new THREE.MeshStandardMaterial({ color: 0x8a1a14, metalness: 0.2, roughness: 0.6 });
function wardenGear() { // in model units (the hero stands 2 tall); placeGear scales them with him
  const g = new THREE.Group(), sw = new THREE.Group(), sh = new THREE.Group(), M = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); return o; };
  const bs = new THREE.Shape(); bs.moveTo(-0.036, 0); bs.lineTo(0.036, 0); bs.lineTo(0.03, 0.7); bs.lineTo(0, 0.8); bs.lineTo(-0.03, 0.7); bs.closePath();
  const blade = new THREE.ExtrudeGeometry(bs, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 1 }); blade.translate(0, 0.11, -0.005);
  sw.add(M(blade, steelM, 0, 0, 0), M(new THREE.BoxGeometry(0.26, 0.035, 0.055), goldM, 0, 0.1, 0), M(new THREE.CylinderGeometry(0.022, 0.024, 0.16, 8), gripM, 0, 0.005, 0), M(new THREE.SphereGeometry(0.036, 10, 8), goldM, 0, -0.09, 0));
  const S = (w, h) => { const p = new THREE.Shape(); p.moveTo(-w, h * 0.42); p.lineTo(w, h * 0.42); p.quadraticCurveTo(w, -h * 0.1, 0, -h * 0.58); p.quadraticCurveTo(-w, -h * 0.1, -w, h * 0.42); return p; };
  const ex = (sp, d) => new THREE.ExtrudeGeometry(sp, { depth: d, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 10 });
  const cr = new THREE.Shape(); cr.moveTo(-0.035, 0.24); cr.lineTo(0.035, 0.24); cr.lineTo(0.035, 0.06); cr.lineTo(0.17, 0.06); cr.lineTo(0.17, -0.01); cr.lineTo(0.035, -0.01); cr.lineTo(0.035, -0.3); cr.lineTo(-0.035, -0.3); cr.lineTo(-0.035, -0.01); cr.lineTo(-0.17, -0.01); cr.lineTo(-0.17, 0.06); cr.lineTo(-0.035, 0.06); cr.closePath();
  sh.add(M(ex(S(0.3, 0.8), 0.03), goldM, 0, 0, 0), M(ex(S(0.265, 0.72), 0.03), shieldM, 0, 0, 0.02), M(ex(cr, 0.01), crestM, 0, 0, 0.055), M(new THREE.SphereGeometry(0.05, 10, 8), goldM, 0, 0.03, 0.07)); // gold rim, steel face, a red cross, a gold boss
  g.add(sw, sh); g.userData = { sw, sh }; g.traverse(o => { if (o.isMesh) o.castShadow = true; }); g.visible = false; scene.add(g); return g;
}
const _gu = new THREE.Vector3(0, 1, 0), _gn = new THREE.Vector3(), _gc = new THREE.Vector3();
function placeGear(g, key) {
  const u = typeof key === 'object' ? key : PREP_HU[String(key).slice(1)], { sw, sh } = g.userData;
  const ok = u && u.handW && u.armW && u.handLW && u.armLW && !u.dead; g.visible = !!ok; if (!ok) return; const k = u.hsz || 1, yaw = u.fyaw || 0;
  // sword: the grip runs through the fist, square to the forearm, the blade leading the way he faces (it swings with the arm in his attack)
  const d = _hd.subVectors(u.handW, u.armW).normalize(), f = _hf.set(Math.sin(yaw), 0.35, Math.cos(yaw)); f.addScaledVector(d, -f.dot(d)).normalize();
  const z = _hz.crossVectors(d, f).normalize(); sw.position.copy(u.handW); sw.quaternion.setFromRotationMatrix(_hm.makeBasis(d, f, z)); sw.scale.setScalar(k);
  // shield: strapped to the outside of the left forearm, facing out and forward, standing upright
  _gc.addVectors(u.handLW, u.armLW).multiplyScalar(0.5); const n = _gn.set(u.handLW.x - u.fx, 0, u.handLW.z - u.fz).normalize().addScaledVector(_hf.set(Math.sin(yaw), 0, Math.cos(yaw)), 0.9).normalize();
  const up = _hy.copy(_gu).addScaledVector(n, -n.y).normalize(), x = _hx.crossVectors(up, n);
  sh.position.copy(_gc).addScaledVector(n, 0.07 * k); sh.quaternion.setFromRotationMatrix(_hm.makeBasis(x, up, n)); sh.scale.setScalar(k);
} // the right hand: the one each attack strikes with // his other hand (the user's choice): the bolt rides in this one // a vertex on Stormcaller's hand in the baked model (it rides along with every animation frame)
function placeHeld() { for (const a of auras.values()) { if (a.held && a.hold) holdThunder(a.held, ...a.hold); if (a.gear && a.hold) placeGear(a.gear, a.hold[0]); } } // before: the bolt used last frame's hand and slipped out of it in a fast strike
function handPos(u, out) { if (u.handW) return out.copy(u.handW); // world position of a hero's right hand, from the facing the renderer gave him this frame
  const yaw = u.fyaw != null ? u.fyaw : Math.PI, X = u.fx != null ? u.fx : toX(u.x), Z = u.fz != null ? u.fz : toZ(u.y);
  return out.set(X + Math.cos(yaw) * HAND.side + Math.sin(yaw) * HAND.fwd, HAND.up, Z - Math.sin(yaw) * HAND.side + Math.cos(yaw) * HAND.fwd);
}
function holdThunder(g, key, x, y, t, dt) {
  const u = typeof key === 'object' ? key : { x, y };
  if (u.handW) g.position.copy(u.handW); // in the fist, exactly: the pose blending already makes the hand move smoothly (the old easing let it trail out of the hand)
  else handPos(u, g.position);
  const away = u.thrownAt != null && B && B.time - u.thrownAt < 0.35; g.visible = !away; if (away) { g.userData.on = 0; return; } // re-forms straight in the hand, no glide across
  const back = u.thrownAt != null && B ? Math.min(1, (B.time - u.thrownAt - 0.35) / 0.15) : 1; // re-forms in a quick flash
  animBolt(g.children[0], t);
  if (u.handW && u.armW) { // gripped across the fist like a short spear: square to the forearm, its point leading the way the hero faces (or up when the arm is raised), flat face turned to the camera
    const d = _hd.subVectors(u.handW, u.armW).normalize(), f = _hf.set(Math.sin(u.fyaw || 0), 0.6, Math.cos(u.fyaw || 0)); f.addScaledVector(d, -f.dot(d)).normalize();
    const y = _hy.copy(f).negate(), z = _hz.subVectors(camera.position, g.position); z.addScaledVector(y, -z.dot(y)).normalize(); const x = _hx.crossVectors(y, z);
    g.quaternion.setFromRotationMatrix(_hm.makeBasis(x, y, z)); }
  else g.quaternion.copy(camera.quaternion).multiply(_q2.setFromAxisAngle(_fw, -0.35));
  g.scale.setScalar(back * (1 + Math.sin(t * 23) * 0.06));
  if (Math.random() < 0.08) trail(g.position, [0xfff2b0, 0xffc040], 1);
}
function waterAura() { // Tide Sorceress: three thin ribbons of water circle her (one against the others) inside a swarm of orbiting drops
  const g = new THREE.Group(); scene.add(g); g.userData.ribbons = [];
  [[0.35, 0.95, 1.6, 0.16], [0.95, 0.82, -2.1, -0.12], [1.55, 0.68, 2.6, 0.18]].forEach(([h, r, sp, tilt], i) => {
    const pts = []; for (let j = 0; j <= 24; j++) { const s = j / 24, a = s * 3.6; pts.push(new THREE.Vector3(Math.cos(a) * r, h + Math.sin(a) * tilt + Math.sin(s * Math.PI * 2) * 0.08, Math.sin(a) * r)); }
    const mat = waterMat(0.025, 0x1a6cb0, 0x9feeff); mat.uniforms.uReach.value = 1;
    const m = new THREE.Mesh(waterTube(new THREE.CatmullRomCurve3(pts), 48, 6, s => 0.012 + 0.075 * Math.sin(s * Math.PI), 0.5), mat);
    m.frustumCulled = false; m.renderOrder = 4; m.userData = { sp, ph: i * 2.1, r, h }; g.add(m); g.userData.ribbons.push(m); });
  const drops = Array.from({ length: AURA_DROPS }, (_, i) => ({ r: 0.45 + Math.random() * 0.8, h: 0.15 + Math.random() * 1.9, sp: (i % 3 === 1 ? -1 : 1) * (1.4 + Math.random() * 1.8), ph: Math.random() * 6.283, bob: Math.random() * 6.283 }));
  const pos = new Float32Array(AURA_DROPS * 3), col = new Float32Array(AURA_DROPS * 3), geo = new THREE.BufferGeometry();
  drops.forEach((d, i) => _c.set([0xffffff, 0xcff6ff, 0x7fe2ff][i % 3]).toArray(col, i * 3));
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.16, map: glowTex, vertexColors: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
  pts.frustumCulled = false; pts.renderOrder = 4; g.add(pts); g.userData.drops = drops; g.userData.pts = pts;
  return g;
}
function aura(key, x, y, t, dt, kind) {
  const C = AURA[kind] || AURA.h_storm; let a = auras.get(key);
  if (!a) {
    const disc = new THREE.Mesh(auraGlow, new THREE.MeshBasicMaterial({ map: glowTex, color: C.col, transparent: true, opacity: C.disc, blending: THREE.AdditiveBlending, depthWrite: false }));
    disc.renderOrder = 3; scene.add(disc);
    const orbs = Array.from({ length: C.orb }, () => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: C.col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); sp.scale.setScalar(C.orbSz); scene.add(sp); return sp; });
    a = { disc, orbs, ph: Math.random() * 6.3, bolt: 0.3, seen: 0, water: C.water ? waterAura() : null, held: C.thunder ? heldThunder() : null, gear: C.gear ? wardenGear() : null }; auras.set(key, a);
  }
  const X = toX(x), Z = toZ(y);
  a.disc.position.set(X, 0.05, Z); a.disc.scale.setScalar((C.discR || 1.6) * 2 * (1 + Math.sin(t * 2.2 + a.ph) * 0.06));
  a.orbs.forEach((o, i) => { const an = t * C.orbS + a.ph + i * 6.283 / a.orbs.length, bob = Math.sin(t * 3 + i * 2) * 0.25;
    o.position.set(X + Math.cos(an) * C.orbR, C.orbY + bob, Z + Math.sin(an) * C.orbR); o.material.opacity = 0.75 + Math.sin(t * 9 + i) * 0.25;
    if (Math.random() < dt * 10) trail(o.position, C.rise, 1); }); // each orbiting light leaves a short trail
  if (a.water) { const W = a.water.userData; a.water.position.set(X, 0, Z); W.ribbons.forEach(m => { m.rotation.y = t * m.userData.sp + m.userData.ph; m.material.uniforms.uTime.value = t; });
    const P = W.pts.geometry.attributes.position; W.drops.forEach((d, i) => { const an = t * d.sp + d.ph; P.setXYZ(i, Math.cos(an) * d.r, d.h + Math.sin(t * 2.3 + d.bob) * 0.12, Math.sin(an) * d.r); }); P.needsUpdate = true;
    if (Math.random() < dt * 8) { const m = W.ribbons[Math.floor(Math.random() * 3)], an = -m.rotation.y + Math.random() * 3.4, r = m.userData.r; trail({ x: X + Math.cos(an) * r, y: m.userData.h, z: Z + Math.sin(an) * r }, C.rise, 1); } }
  if (C.riseN && Math.random() < dt * C.riseN) { const r = C.riseR || 0.9, an = Math.random() * 6.283; trail({ x: X + Math.cos(an) * r * Math.random(), y: 0.2, z: Z + Math.sin(an) * r * Math.random() }, C.rise, 1); }
  if (C.bolt && state === 'battle' && (a.bolt -= dt) <= 0) { a.bolt = 0.5 + Math.random() * 0.9; const an = Math.random() * 6.283; // a short crackle beside him
    lightning({ x: x + Math.cos(an) * 10, y: y + Math.sin(an) * 10 }, { x: x + Math.cos(an) * 34, y: y + Math.sin(an) * 34 }); }
  if (a.held || a.gear) a.hold = [key, x, y, t, dt]; // placed after flushSoldiers (placeHeld): then the hand of this very frame is known
  if (state === 'battle') heroStep(a, kind, x, y, dt);
  a.seen = t;
}
function heroStep(a, kind, x, y, dt) { // the ground each hero leaves behind as they move
  const mv = a.lx != null && Math.hypot(x - a.lx, y - a.ly) > dt * 8; a.lx = x; a.ly = y; if (!mv || (a.step = (a.step || 0) - dt) > 0) return;
  if (kind === 'h_tide') { a.step = 0.12; decal(x, y, 13, 0x3fa8e8, 0.9); trail({ x: toX(x), y: 0.15, z: toZ(y) }, WATER, 2); }          // glides on a trail of water
  else if (kind === 'h_ember') { a.step = 0.16; decal(x, y, 9, 0x1a0805, 2.5, true); decal(x, y, 7, 0xff5a1a, 0.7); trail({ x: toX(x), y: 0.2, z: toZ(y) }, [0xffcf6b, 0xff5a1a], 2); } // burning footprints
  else if (kind === 'h_dawn') { a.step = 0.14; decal(x, y, 12, 0xffd870, 0.8); trail({ x: toX(x), y: 0.3, z: toZ(y) }, [0xfff3c4, 0xffd98a, 0xffffff], 2); }   // light blooms where she walks
  else if (kind === 'h_warden') { a.step = 0.38; burst(x, y, [0x8a8070, 0x6a6050, 0xb0a890], 8, 1.3, 0.6, -0.6); decal(x, y, 10, 0x15120e, 1.2, true); } // heavy steps raise dust
}
function updateAuras(t) {
  const dt = Math.min(0.1, Math.max(0, t - auraT)); auraT = t;
  if (state === 'prep' && !armyView) equipped().forEach(k => { const q = drag && drag.hero === k ? drag : heroXY(k); aura('h' + k, q.x, q.y, t, dt, 'h_' + k); });
  else if (B) for (const u of B.units) if (!u.dead && (u.isHero || u.t === 'boss')) aura(u, u.x, u.y, t, dt, u.t === 'boss' ? 'boss' : 'h_' + u.heroKey);
  for (const [k, a] of auras) if (a.seen !== t) { for (const m of [a.disc, ...a.orbs]) { scene.remove(m); m.material.dispose(); }
    if (a.water) { for (const m of a.water.children) { m.geometry.dispose(); m.material.dispose(); } scene.remove(a.water); }
    if (a.held) { a.held.traverse(o => { if (o.geometry && !o.isSprite && !o.geometry.userData.shared) o.geometry.dispose(); if (o.material && !o.material.userData.shared) o.material.dispose(); }); scene.remove(a.held); }
    if (a.gear) { a.gear.traverse(o => { if (o.geometry) o.geometry.dispose(); }); scene.remove(a.gear); } auras.delete(k); } // its materials are shared
}
function updateFx(dt, t) {
  let n = 0;
  for (let i = pData.length - 1; i >= 0; i--) { const p = pData[i]; p.life -= dt; if (p.life <= 0) { pData[i] = pData[pData.length - 1]; pData.pop(); continue; } p.vy -= (p.g == null ? 14 : p.g) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.05) { p.y = 0.05; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; } }
  for (const p of pData) { pPos[n * 3] = p.x; pPos[n * 3 + 1] = p.y; pPos[n * 3 + 2] = p.z; const f = Math.min(1, p.life * 2); pCol[n * 3] = p.c.r * f; pCol[n * 3 + 1] = p.c.g * f; pCol[n * 3 + 2] = p.c.b * f; n++; }
  pGeo.setDrawRange(0, n); pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
  if (motePts.visible) motes.forEach((m, i) => { m.p += dt * m.s; mPos[i * 3] = m.x + Math.sin(m.p * 1.3) * 1.5; mPos[i * 3 + 1] = m.y + Math.sin(m.p * 2.1) * 0.6; mPos[i * 3 + 2] = m.z + Math.cos(m.p) * 1.5; }); mGeo.attributes.position.needsUpdate = true;
  motePts.material.opacity = 0.55 + Math.sin(t * 2.5) * 0.3;
  if (!ARENA && Math.random() < dt * 14 && pData.length < PMAX - 60) { const [x, z] = SPIRIT[Math.floor(Math.random() * SPIRIT.length)]; pData.push({ x: x + (Math.random() - .5) * 0.5, y: 1, z: z + (Math.random() - .5) * 0.5, vx: (Math.random() - .5) * 0.4, vy: 1.2 + Math.random(), vz: (Math.random() - .5) * 0.4, g: -0.5, life: 1 + Math.random() * 0.8, c: new THREE.Color(Math.random() < 0.7 ? 0x3dff7a : 0xd8ffe0) }); }
  if (emberPts.visible) embers.forEach((e, i) => { e.y += dt * e.s; if (e.y > 14) e.y = 0; ePos[i * 3] = e.x + Math.sin(t * 0.7 + i) * 0.6; ePos[i * 3 + 1] = e.y; ePos[i * 3 + 2] = e.z; }); eGeo.attributes.position.needsUpdate = true;
  for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.life -= dt; r.r += (r.max - r.r) * Math.min(1, dt * 12); r.m.scale.setScalar(r.r); r.m.material.opacity = Math.max(0, r.life * 2.2); if (r.life <= 0) { scene.remove(r.m); r.m.material.dispose(); rings.splice(i, 1); } }
  if (texts.length > TEXT_MAX) texts.splice(0, texts.length - TEXT_MAX);
  for (let i = texts.length - 1; i >= 0; i--) { texts[i].life -= dt; texts[i].h += dt * 1.4; if (texts[i].life <= 0) texts.splice(i, 1); }
  for (let i = bolts3d.length - 1; i >= 0; i--) { const b = bolts3d[i]; b.life -= dt; const k = Math.max(0, b.life / b.max), fl = k > 0.4 ? 0.55 + Math.random() * 0.45 : 1, g = b.grow ? Math.min(1, (b.max - b.life) / b.grow) : 1;
    for (const o of b.objs) { if (b.grow) { o.visible = g >= (o.userData.f0 || 0); if (o.userData.main) { const n = o.geometry.index.count; o.geometry.setDrawRange(0, Math.ceil(n * g / 3) * 3); } } o.material.opacity = (o.userData.op || 1) * (b.grow ? Math.min(1, k * 1.6) : k) * fl; } if (b.life <= 0) { for (const o of b.objs) { scene.remove(o); o.material.dispose(); if (o.geometry && !o.isSprite) o.geometry.dispose(); } bolts3d.splice(i, 1); } }
  for (let i = fxObjs.length - 1; i >= 0; i--) { const o = fxObjs[i]; o.life -= dt; if (o.life <= 0) { scene.remove(o.m); o.m.material.dispose(); fxObjs.splice(i, 1); continue; } o.upd(o, o.life / o.max); }
  flashI = Math.max(0, flashI - dt * flashI * 5 - dt * 4); flashLight.intensity = flashI;
  waterTex.offset.y -= dt * 0.05;
  shake = Math.max(0, shake - Math.min(dt, 0.1) * 1.2); // trauma lost per real second
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').style.opacity = 0; }
  flames.forEach((f, i) => { const k = 0.85 + Math.sin(t * 9 + i * 2) * 0.1 + Math.sin(t * 23 + i) * 0.06; f.scale.y = (i % 2 ? 0.7 : 1.9) * k; });
  torchLights.forEach((l, i) => l.intensity = 22 + Math.sin(t * 9 + i * 2) * 4 + Math.sin(t * 21 + i) * 2);
  arenaTick(dt, t);
  pulses.forEach((p, i) => { const v = p.base + Math.sin(t * p.sp + i * 1.7) * p.amp + Math.sin(t * p.sp * 2.3 + i) * p.amp * 0.4; if (p.op) p.o.opacity = v; else if (p.sc) p.o.scale.set(v, v * (p.ar || 1), 1); else p.o.intensity = v; });
}
