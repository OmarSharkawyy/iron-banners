'use strict'; // part of the game script: the js/*.js files run in order and share one scope (see index.html)
// ---- hero skills ----
function enemiesOf(team) { return B.units.filter(u => !u.dead && !u.hold && u.team !== team); }
function castSkill(h, manual) {
  const u = h.unit; if (!B || state !== 'battle' || u.dead || h.cdLeft > 0) return false;
  const foes = enemiesOf(0); if (!foes.length) return false; if (manual) buzz(25);
  const tier = skillTier(u.l); // skill rank from the hero level (5 / 10 / 15)
  if (h.key === 'storm') {
    let from = u, hit = new Set(), jumps = 5 + tier; const order = [];
    for (let i = 0; i < jumps; i++) { // wet foes come first wherever they stand on the field (nearest wet one, then the next); dry ones only once none is left. Each wet one adds a jump, up to 10
      let best = null, bd = 1e9; for (const v of foes) { if (hit.has(v)) continue; const d = Math.hypot(v.x - from.x, v.y - from.y) + (v.wetT > 0 ? 0 : 1e5); if (d < bd) { bd = d; best = v; } }
      if (!best) break; hit.add(best); const wet = best.wetT > 0; order.push([best, wet]); if (wet) jumps = Math.min(10 + tier, jumps + 1); from = best;
    }
    // he raises the bolt to the sky (his attack clip), the storm answers: one bolt out of the clouds on each foe in the chain, a beat apart,
    // the first landing on his downswing. Thin arcs link each struck foe to the next, so the chain still reads
    u.lunge = 1; stormCall(u); const Z = B.zaps || (B.zaps = []);
    order.forEach(([v, wet], i) => Z.push({ t: 0.26 + i * 0.11, fn: () => {
      lightning(null, v, BOLT_ULT); if (i) zapArc(order[i - 1][0], v, BOLT_ULT.mid);
      if (!v.dead) { damage(v, u.dmg * 1.8 * (wet ? 1.5 : 1), u); if (wet) shockFx(v); } // x2.5 gave Stormcaller up to 53% of the army's damage
      addShake(i ? 0.22 : 0.7); if (!i) { sfx('thunder'); screenFlash('rgba(200,180,255,.5)'); } } }));
  } else if (h.key === 'dawn') {
    const allies = B.units.filter(v => !v.dead && v.team === 0);
    if (!manual && !allies.some(v => v.hp < v.maxhp * 0.75)) return false;
    for (const v of allies) { const hv = Math.min(v.maxhp - v.hp, v.maxhp * 0.35); v.hp += hv; stat(u).heal += hv; u.s.heal += hv; groundRune(v.x, v.y, v.isHero ? 1.8 : 1.4, 0xffe08a, 1.4, -1.4); pillar(v.x, v.y, 0xffe6a0, v.isHero ? 1.1 : 0.8, 1.1, 0.35, 4.5); burst(v.x, v.y, [0xfff0a0, 0xffd870, 0xffffff], 10, 0.8, 1.6, -3); }
    if (tier) { const k = [0, 0.1, 0.15, 0.2][tier], T = tier === 3 ? 4 : 3; for (const v of allies) { v.shield = Math.max(v.shield || 0, v.maxhp * k); v.shieldT = Math.max(v.shieldT || 0, T); ring(v.x, v.y, (v.r || 20) + 8, 0xffe08a); } } // rank 1-3: a short golden shield
    pillar(u.x, u.y, 0xffd870, 1.8, 1.4, 0.55, 9); dawnRadiance(u); flashAt(u.x, u.y, 0xffe08a, 60); for (const v of allies) notes(v.x, v.y, v.isHero ? 5 : 3, 1.6);
    texts.push({ x: u.x, y: u.y, h: 4, txt: 'RADIANT MEND', life: 1.2, c: '#ffe08a' }); sfx('heal');
  } else if (h.key === 'warden') {
    const sl = Math.max(1, Math.min(MAXLV, Math.round(Math.log2(armyHeroFactor())) + 1 + Math.floor((u.l - 1) / 7))); // the army's median squad level (+1 at hero level 8, +2 at 15); it used to be the hero level / 2, far below the army later on
    const front = B.units.filter(v => !v.dead && v.team === 0 && !v.isHero).reduce((a, v) => Math.min(a, v.y), u.y);
    const wk = tier >= 3 ? 1.6 : tier >= 1 ? 1.3 : 1; // rank 1: stronger pikemen, rank 2: a third squad, rank 3: both, stronger still
    for (const dx of tier >= 2 ? [-90, 0, 90] : [-60, 60]) { const s = mkUnit('pike', sl, Math.max(70, Math.min(470, u.x + dx)), Math.max(MIDY + 30, front - 20), 0), hb = 1 + heroBonus(); s.hp = s.maxhp = s.maxhp * hb * 2.5 * wk; s.dmg *= hb * wk; s.summoned = true; /* the hero bonus like every squad, and x2.5 health: they land in the front line, and plain pikes died to the first heavy blow */ B.units.push(s); ring(s.x, s.y, 50, 0x8fb4ff); ring(s.x, s.y, 80, 0xffffff); pillar(s.x, s.y, 0x8fb4ff, 2.6, 1.1); burst(s.x, s.y, [0x8fb4ff, 0xffffff], 26, 4); flashAt(s.x, s.y, 0x8fb4ff, 50); }
    addShake(0.4);
    texts.push({ x: u.x, y: u.y, h: 4, txt: 'CALL TO ARMS', life: 1.2, c: '#9fd0ff' }); sfx('start');
  } else if (h.key === 'tide') {
    const aim = tideAim(u, foes); B.lashes.push({ u, ex: aim.x, ey: aim.y, t: 0, dmg: u.dmg, wet: [3, 4, 4, 5][tier], orbs: [4, 4, 6, 8][tier] });
    ring(u.x, u.y, 70, 0x4fd8ff); decal(u.x, u.y, 46, 0x4fd8ff, 0.8); texts.push({ x: u.x, y: u.y, h: 4, txt: 'TIDAL LASH', life: 1.2, c: '#7fe8ff' }); sfx('charge');
  } else if (h.key === 'ember') {
    let best = foes[0], bc = -1; for (const v of foes) { const c = foes.filter(w => Math.hypot(w.x - v.x, w.y - v.y) < 90).length; if (c > bc) { bc = c; best = v; } }
    B.meteors.push({ x: best.x, y: best.y, t: 0, dur: 0.9, dmg: u.dmg * 5, src: u, mesh: meteorMesh(), fire: tier ? { t: [0, 3, 4, 5][tier], r: [0, 70, 85, 95][tier], dps: u.dmg * [0, 0.6, 0.8, 1][tier] } : null }); sfx('throw');
  }
  comboCast(h.key, u); // a second hero adds its combo effect (js/combos.js)
  h.cdLeft = h.cd; u.s.casts++; castBanner(h.key); MT('skill'); return true; // auto casts count for the 'Use 5 hero skills' mission too (auto is on by default)
}
// auto combo: a ready Stormcaller holds his Chain Lightning for the Tide Sorceress (up to 3.5 s) when her Tidal Lash is under 3 s away
// or already on its way, then strikes about 0.35 s after the splash, while the squads are still wet. With wet squads in reach he strikes at once.
const comboOn = () => ['storm', 'tide'].every(k => equipped().includes(k));
// the combo list and its texts: js/combos.js
function comboWait(h, dt) {
  if (h.key !== 'storm') return false;
  const foes = enemiesOf(0); if (foes.some(v => v.wetT > 0 && v.wetT <= 2.65)) return false; // soaked a moment ago: strike now
  if (foes.some(v => v.wetT > 2.65)) return true;                                            // the splash just landed: a beat for it to read
  const t = B.heroes.find(o => o.key === 'tide' && !o.unit.dead); if (!t) return false;
  const coming = t.cdLeft <= 3 || B.lashes.some(L => L.u === t.unit && !L.hit);
  if (!coming || (h.wait || 0) >= 3.5) return false;
  h.wait = (h.wait || 0) + dt; return true;
}
const SKILL_COL = { storm: '#8fe0ff', dawn: '#ffe08a', warden: '#9fc4ff', tide: '#4fd8ff', ember: '#ff8a3a' };
function castBanner(k) {
  const el = $('castFx'), H = HEROES[k], c = SKILL_COL[k];
  el.style.setProperty('--cfx', c); el.querySelector('img').src = 'assets/heroes/' + k + '.webp';
  el.querySelector('.ctx').innerHTML = H.skill.name.toUpperCase() + '<small>' + H.name.toUpperCase() + '</small>';
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  const b = typeof skillEls !== 'undefined' && skillEls[B.heroes.findIndex(h => h.key === k)]; // the caster's own skill button pulses in its colour (no full-screen flash: the spell is the show)
  if (b) b.animate([{ transform: 'scale(1)', boxShadow: '0 0 0 0 ' + c }, { transform: 'scale(1.15)', boxShadow: '0 0 0 10px transparent' }, { transform: 'scale(1)' }], 400);
}
function screenFlash(c) { const f = $('scrFlash'); f.style.background = 'radial-gradient(circle at 50% 55%,' + c + ',transparent 70%)'; f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
function updateSkills(dt) {
  for (const h of B.heroes) { if (h.unit.dead) continue; h.cdLeft = Math.max(0, h.cdLeft - dt); if (S.auto && h.cdLeft <= 0 && !B.result && !h.unit.rush && !comboWait(h, dt) && castSkill(h, false)) h.wait = 0; } // auto casts wait until the hero has run up from his pad
  if (B.zaps) for (let i = B.zaps.length - 1; i >= 0; i--) { const z = B.zaps[i]; z.t -= dt; if (z.t <= 0) { B.zaps.splice(i, 1); z.fn(); } } // skill blows that land a beat after the cast
  for (const m of B.meteors) {
    m.t += dt; const k = Math.min(1, m.t / m.dur);
    m.mesh.position.set(toX(m.x) + 9 * (1 - k), 0.6 + 26 * (1 - k), toZ(m.y) - 9 * (1 - k)); m.mesh.rotation.x += dt * 6;
    trail(m.mesh.position, [0xffcf6b, 0xff5a1a, 0x553333], 4);
    if (!m.mark) { m.mark = decal(m.x, m.y, 90, 0xff4a1a, 0.9); }
    if (k >= 1 && !m.hit) { m.hit = true; aoe(m.x, m.y, 90, m.dmg, 0, m.src); comboMeteor(m); if (m.fire) { (B.fires || (B.fires = [])).push(Object.assign({ x: m.x, y: m.y, src: m.src, fx: 0 }, m.fire)); decal(m.x, m.y, m.fire.r, 0xff5a1a, m.fire.t, true); } ring(m.x, m.y, 90, 0xff7a2a); ring(m.x, m.y, 60, 0xffe0a0); burst(m.x, m.y, [0xffcf6b, 0xff5a1a, 0x402020, 0xffffff], 110, 10, 1.4); burst(m.x, m.y, [0x2a2020, 0x4a3a3a], 30, 2.5, 2.2, -1.5); pillar(m.x, m.y, 0xff7a2a, 4.5, 0.9); ring(m.x, m.y, 130, 0xffffff); decal(m.x, m.y, 85, 0x150c08, 5, true); flashAt(m.x, m.y, 0xff7a2a, 160); screenFlash('#ff8a3a'); addShake(1); sfx('boom'); bigHit(m.x, m.y, 0.07, 0.8); scene.remove(m.mesh); }
  }
  B.meteors = B.meteors.filter(m => !m.hit);
  if (B.fires) { for (const f of B.fires) { f.t -= dt; for (const v of B.units) if (!v.dead && !v.hold && v.team === 1 && Math.hypot(v.x - f.x, v.y - f.y) < f.r + (v.r || 0)) damage(v, f.dps * dt, f.src, true); // Ember's burning ground
      if ((f.fx -= dt) <= 0) { f.fx = 0.15; const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * f.r; burst(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r, [0xffcf6b, 0xff5a1a, 0xff8a3a], 5, 1.6, 0.6, -2); } }
    B.fires = B.fires.filter(f => f.t > 0); }
  if (B.abyss) abyssTick(dt); if (B.wboss) wbTick(dt); cmdTick(dt); // Abyss meteors, the commander's energy
  for (const L of B.lashes) updateLash(L, dt);
  B.lashes = B.lashes.filter(L => !L.done);
}
// ---- Tide Sorceress: Tidal Lash. Charge-up (water spirals up around her over a swirling pool), a braided rope of water
// unrolls to the line's end, every squad on the line is struck, the tip bursts into a fan of water blades over a spinning
// ripple, droplets rain down, and 4 water orbs fly at the squads around it ----
const LASH_CH = 0.65, LASH_UN = 0.24, LASH_END = 1.5, LASH_W = 28;
const WATER = [0xffffff, 0xd8f8ff, 0x8fe8ff, 0x3fb8ff];
const lashOnLine = (u, L, v) => { const ax = L.ex - u.x, ay = L.ey - u.y, l2 = ax * ax + ay * ay || 1, k = Math.max(0, Math.min(1, ((v.x - u.x) * ax + (v.y - u.y) * ay) / l2));
  return Math.hypot(v.x - (u.x + ax * k), v.y - (u.y + ay * k)) < LASH_W + (v.r || 0); };
function tideAim(u, foes) { // aim at the foe whose line from her (up to 300) crosses the most squads
  let best = foes[0], bc = -1;
  for (const f of foes) { const d = Math.hypot(f.x - u.x, f.y - u.y) || 1, s = Math.min(1, 300 / d), e = { ex: u.x + (f.x - u.x) * s, ey: u.y + (f.y - u.y) * s };
    const c = foes.filter(v => lashOnLine(u, e, v)).length - d / 1000; if (c > bc) { bc = c; best = e; } }
  return { x: best.ex, y: best.ey };
}
// water shader: glassy deep-blue body, bright rim (fresnel), white streaks that race along the stream like light in moving water.
// uv.x runs along the stream: uReach cuts its head (unrolling), uTail eats it from behind (the water leaving)
const linCol = h => new THREE.Color().setHex(h, THREE.LinearSRGBColorSpace); // raw shader output: keep the hex values as written
const WATER_VS = `uniform float uTime, uWob; varying vec2 vUv; varying vec3 vN, vV;
void main() { vUv = uv; vec3 p = position + normal * sin(uv.x * 26.0 - uTime * 16.0 + uv.y * 6.2832) * uWob;
  vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const WATER_FS = `uniform float uTime, uReach, uTail, uFade, uSeed; uniform vec3 uDeep, uLight; varying vec2 vUv; varying vec3 vN, vV;
void main() { float u = vUv.x; if (u > uReach || u < uTail) discard;
  float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6), a = vUv.y * 6.2832;
  float s1 = sin(u * 34.0 - uTime * 14.0 + sin(a * 2.0 + u * 11.0 + uSeed) * 2.4);
  float s2 = sin(u * 63.0 - uTime * 23.0 + a * 3.0 + uSeed * 2.0);
  float hi = smoothstep(0.7, 0.97, s1) + 0.7 * smoothstep(0.82, 1.0, s2);
  vec3 c = mix(uDeep, uLight, fr) + vec3(0.9, 0.97, 1.0) * (hi * 0.9 + pow(fr, 4.0) * 0.7);
  float edge = smoothstep(uReach, uReach - 0.05, u) * smoothstep(uTail, uTail + 0.08, u);
  gl_FragColor = vec4(c, clamp(0.3 + 0.62 * fr + hi * 0.85, 0.0, 1.0) * edge * uFade); }`;
function waterMat(wob, deep, light) {
  return new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uWob: { value: wob }, uReach: { value: 0 }, uTail: { value: 0 }, uFade: { value: 1 }, uSeed: { value: Math.random() * 10 },
    uDeep: { value: linCol(deep || 0x0d4c8c) }, uLight: { value: linCol(light || 0x7fe2ff) } }, vertexShader: WATER_VS, fragmentShader: WATER_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide });
}
// spinning ripple pool on the ground: spiral arms and rings of foam that grow out from the centre
const SWIRL_FS = `uniform float uTime, uFade, uGrow; varying vec2 vUv;
void main() { vec2 p = vUv * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard; float a = atan(p.y, p.x);
  float sp = sin(a * 3.0 + r * 20.0 - uTime * 9.0), rg = sin(r * 38.0 - uTime * 13.0);
  float foam = smoothstep(0.5, 1.0, sp) * 0.85 + smoothstep(0.82, 1.0, rg) * 0.55;
  float band = smoothstep(uGrow, uGrow - 0.3, r) * smoothstep(0.02, 0.22, r);
  gl_FragColor = vec4(mix(vec3(0.12, 0.5, 0.88), vec3(0.92, 1.0, 1.0), foam), (0.28 + foam * 1.2) * band * uFade * (1.0 - r * r * 0.6)); }`;
const swirlGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
function waterTube(curve, seg, rad, rfn, flat) { // tube whose radius follows rfn(u) (tapers, swells); flat < 1 squashes it into a blade
  const fr = curve.computeFrenetFrames(seg, false), pos = [], nor = [], uv = [], idx = [], P = new THREE.Vector3(), N = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) { const u = i / seg, r = rfn(u); curve.getPointAt(u, P);
    for (let j = 0; j <= rad; j++) { const a = j / rad * 6.2832, cs = Math.cos(a), sn = Math.sin(a);
      N.set(0, 0, 0).addScaledVector(fr.normals[i], cs).addScaledVector(fr.binormals[i], sn);
      pos.push(P.x + fr.normals[i].x * cs * r + fr.binormals[i].x * sn * r * flat, P.y + fr.normals[i].y * cs * r + fr.binormals[i].y * sn * r * flat, P.z + fr.normals[i].z * cs * r + fr.binormals[i].z * sn * r * flat);
      nor.push(N.x, N.y, N.z); uv.push(u, j / rad); } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + rad + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
const easeOut = k => 1 - (1 - Math.min(1, Math.max(0, k))) ** 2;
function lashPart(L, geo, mat, upd, at) { // one piece of the effect; upd(mesh, uniforms, local time) runs every frame until it returns false
  const m = geo.isObject3D ? geo : new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 4; if (at) m.position.copy(at); scene.add(m); L.parts.push({ m, upd, t0: L.t }); return m;
}
function lashSwirl(L, x, y, R, life, grow) {
  const mat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uFade: { value: 0 }, uGrow: { value: 0 } }, vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: SWIRL_FS, transparent: true, depthWrite: false });
  const m = lashPart(L, swirlGeo, mat, (m, U, lt) => { U.uGrow.value = 0.3 + 0.95 * easeOut(lt / grow); U.uFade.value = Math.min(1, lt * 6) * Math.max(0, Math.min(1, (life - lt) / 0.35)); m.rotation.y = -lt * 1.5; return lt < life; },
    new THREE.Vector3(toX(x), 0.07, toZ(y)));
  m.scale.setScalar(R); m.renderOrder = 3;
}
function lashClear(L) { for (const p of L.parts || []) { scene.remove(p.m); p.m.material.dispose(); if (p.m.geometry !== swirlGeo) p.m.geometry.dispose(); } L.parts = []; }
function lashCharge(L) { // three strands of water spiral up around her while she gathers the sea
  const u = L.u, at = new THREE.Vector3(toX(u.x), 0, toZ(u.y));
  lashSwirl(L, u.x, u.y, 2.8, LASH_CH + 0.35, LASH_CH);
  for (let k = 0; k < 3; k++) {
    const pts = []; for (let i = 0; i <= 30; i++) { const s = i / 30, a = s * 4 * Math.PI + k * 2.094, r = 1.6 * (1 - s * 0.55); pts.push(new THREE.Vector3(Math.cos(a) * r, 0.1 + s * 3.4, Math.sin(a) * r)); }
    const m = lashPart(L, waterTube(new THREE.CatmullRomCurve3(pts), 70, 6, s => 0.04 + 0.15 * Math.sin(s * Math.PI), 0.55), waterMat(0.03), (m, U, lt) => {
      m.position.set(toX(u.x), 0, toZ(u.y)); m.rotation.y = -lt * 7 - k;
      U.uReach.value = Math.min(1.05, easeOut(lt / LASH_CH) * 1.05); U.uTail.value = Math.max(0, (lt - LASH_CH) / 0.22); return lt < LASH_CH + 0.25; }, at);
  }
}
function lashWhip(L) { // a thin braided rope of water from her hand to the end of the line, wrapped in a stream of drops racing along it
  const u = L.u, a = new THREE.Vector3(toX(u.x) + 0.3, 1.7, toZ(u.y)), b = new THREE.Vector3(toX(L.ex), 0.8, toZ(L.ey));
  const dir = b.clone().sub(a), side = new THREE.Vector3(-dir.z, 0, dir.x).normalize(), sg = Math.random() < 0.5 ? -1 : 1, pts = [];
  for (let i = 0; i <= 24; i++) { const k = i / 24, p = a.clone().lerp(b, k); p.addScaledVector(side, sg * (Math.sin(k * Math.PI) * 2.0 + Math.sin(k * Math.PI * 3) * 0.45)); p.y += Math.sin(k * Math.PI) * 1.9; pts.push(p); }
  const main = new THREE.CatmullRomCurve3(pts), FR = main.computeFrenetFrames(60, false); L.curve = main;
  const life = (m, U, lt) => { U.uReach.value = easeOut(lt / LASH_UN); U.uTail.value = Math.max(0, (lt - LASH_UN - 0.28) / 0.5); U.uFade.value = Math.min(1, (LASH_UN + 0.85 - lt) / 0.2); return lt < LASH_UN + 0.85; };
  lashPart(L, waterTube(main, 110, 10, s => 0.05 + 0.1 * s, 1), waterMat(0.03, 0x0a3f7a, 0x6fd8ff), life);
  lashDrops(L, main, FR);
  for (let k = 0; k < 3; k++) { const sp = [];
    for (let i = 0; i <= 60; i++) { const s = i / 60, P = main.getPointAt(s), th = s * 15 + k * 2.094, off = 0.1 + 0.36 * s ** 1.5;
      sp.push(P.addScaledVector(FR.normals[i], Math.cos(th) * off).addScaledVector(FR.binormals[i], Math.sin(th) * off)); }
    lashPart(L, waterTube(new THREE.CatmullRomCurve3(sp), 120, 8, s => 0.025 + 0.1 * s * (1.1 - s * 0.5), 0.45), waterMat(0.03), life);
  }
}
const LASH_DROPS = 320;
function lashDrops(L, main, FR) { // hundreds of drops flowing from her hand to the tip, each spinning around the rope at its own speed
  const pos = new Float32Array(LASH_DROPS * 3), col = new Float32Array(LASH_DROPS * 3), D = [], P = new THREE.Vector3();
  for (let i = 0; i < LASH_DROPS; i++) { D.push({ s: Math.random(), v: 1.1 + Math.random() * 1.4, a: Math.random() * 6.283, w: (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 9), r: Math.sqrt(Math.random()) }); _c.set(WATER[i % 4]).toArray(col, i * 3); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size: 0.25, map: glowTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  let last = 0;
  lashPart(L, new THREE.Points(geo, mat), null, (m, U, lt) => { const dt = lt - last; last = lt;
    const reach = easeOut(lt / LASH_UN), tail = Math.max(0, (lt - LASH_UN - 0.28) / 0.5), A = geo.attributes.position;
    D.forEach((d, i) => { d.s += dt * d.v; if (d.s > 1) d.s -= 1;
      if (d.s > reach || d.s < tail) { A.setXYZ(i, 0, -50, 0); return; }
      const s = d.s, j = Math.round(s * 60), an = d.a + lt * d.w, rad = (0.06 + 0.42 * s) * d.r;
      main.getPointAt(s, P).addScaledVector(FR.normals[j], Math.cos(an) * rad).addScaledVector(FR.binormals[j], Math.sin(an) * rad); A.setXYZ(i, P.x, P.y, P.z); });
    A.needsUpdate = true; mat.opacity = Math.max(0, Math.min(1, (LASH_UN + 0.85 - lt) / 0.2)); return lt < LASH_UN + 0.85; });
}
function lashSplash(L) { // a fan of water blades thrown forward and a lower crown all around, over a spinning ripple pool
  const X = toX(L.ex), Z = toZ(L.ey), S = new THREE.Vector3(X, 0.4, Z), d0 = L.curve.getTangentAt(1); d0.y = 0; d0.normalize();
  lashSwirl(L, L.ex, L.ey, 4.8, 1.3, 0.5);
  for (let i = 0; i < 22; i++) { const fan = i < 15, phi = fan ? (i / 14 - 0.5) * 2.6 + (Math.random() - 0.5) * 0.2 : Math.random() * 6.283, h = fan ? 1.3 + Math.random() * 1.1 : 0.65 + Math.random() * 0.5;
    const d = d0.clone().applyAxisAngle(_up, phi), len = fan ? 2.8 + Math.random() * 2 : 1.6 + Math.random() * 1;
    const c = new THREE.CatmullRomCurve3([S.clone(), S.clone().addScaledVector(d, len * 0.25).add(new THREE.Vector3(0, 1.4 * h, 0)), S.clone().addScaledVector(d, len * 0.65).add(new THREE.Vector3(0, 2.6 * h, 0)), S.clone().addScaledVector(d, len).add(new THREE.Vector3(0, 1.7 * h, 0))]);
    const dl = Math.random() * 0.06, r0 = (fan ? 0.26 : 0.17) * (0.7 + Math.random() * 0.6);
    lashPart(L, waterTube(c, 26, 6, s => r0 * (1 - s * 0.75) + 0.02, 0.4), waterMat(0.05), (m, U, lt) => { const q = lt - dl;
      U.uReach.value = easeOut(q / 0.22); U.uTail.value = Math.max(0, (q - 0.18) / 0.55); m.scale.y = 0.6 + 0.4 * easeOut(q / 0.3); return q < 0.75; });
  }
}
function updateLash(L, dt) {
  const u = L.u; if (!L.parts) L.parts = []; L.t += dt;
  if (u.dead && !L.hit) { lashClear(L); L.done = true; return; }
  if (!L.charged) { L.charged = true; lashCharge(L); }
  if (L.t < LASH_CH) { // drops pulled in toward her
    const k = L.t / LASH_CH, X = toX(u.x), Z = toZ(u.y);
    for (let i = 0; i < 3 && pData.length < PMAX - 60; i++) { const an = Math.random() * 6.283, r = 0.6 + 2.4 * (1 - k) * (0.6 + Math.random() * 0.4), y = 0.3 + Math.random() * 2.4;
      pData.push({ x: X + Math.cos(an) * r, y, z: Z + Math.sin(an) * r, vx: -Math.cos(an) * r * 3 - Math.sin(an) * 3, vy: (1.5 - y) * 2, vz: -Math.sin(an) * r * 3 + Math.cos(an) * 3, g: 0, life: 0.28, c: pcol(WATER[i % 4]) }); }
    flashAt(u.x, u.y, 0x4fd8ff, 20 + 60 * k);
  } else if (!L.curve) { lashWhip(L); sfx('lash'); u.lunge = 1; L.tw = L.t; }
  if (L.curve) { const k = easeOut((L.t - L.tw) / LASH_UN), lt = L.t - L.tw; // drops spill from the rope while it lives
    if (lt < LASH_UN + 0.5) for (let i = 0; i < 5 && pData.length < PMAX - 60; i++) { const p = L.curve.getPointAt(Math.random() * k);
      pData.push({ x: p.x, y: p.y, z: p.z, vx: (Math.random() - .5) * 2, vy: Math.random() * 1.5, vz: (Math.random() - .5) * 2, g: 14, life: 0.5 + Math.random() * 0.4, c: pcol(WATER[i % 4]) }); }
    if (k >= 1 && !L.hit) { L.hit = true; // the crack: everything on the line, then the splash at the tip
      for (const v of enemiesOf(0)) if (lashOnLine(u, L, v) || Math.hypot(v.x - L.ex, v.y - L.ey) < 70 + v.r) soak(v, L.wet);
      for (const v of enemiesOf(0)) if (lashOnLine(u, L, v)) { damage(v, L.dmg * 2.4, u); hitSpark(v.x, v.y, 0xbff4ff, 1.8); burst(v.x, v.y, WATER, 12, 3, 0.8); }
      aoe(L.ex, L.ey, 70, L.dmg * 1.2, 0, u); lashSplash(L);
      burst(L.ex, L.ey, WATER, 110, 8, 1.3); burst(L.ex, L.ey, [0xbff4ff, 0xffffff], 30, 1.5, 1.4, -1);
      decal(L.ex, L.ey, 70, 0x082440, 3, true); flashAt(L.ex, L.ey, 0x6fe0ff, 130); screenFlash('#4fd8ff'); addShake(0.75); sfx('splash'); bigHit(L.ex, L.ey, 0.08, 1);
      const near = enemiesOf(0).map(v => [v, Math.hypot(v.x - L.ex, v.y - L.ey)]).filter(a => a[1] < 190).sort((a, b) => a[1] - b[1]).slice(0, L.orbs || 4);
      for (const [v, d] of near) B.proj.push({ kind: 'bolt', sx: L.ex, sy: L.ey, ex: v.x, ey: v.y, tg: v, p: 0, d0: d || 1, spd: 420, dmg: L.dmg * 1.2, splash: 0, team: 0, src: u, color: 0x7fe8ff, wet: L.wet || 3 });
    }
  }
  const T = now();
  L.parts = L.parts.filter(p => { const U = p.m.material.uniforms; if (U) U.uTime.value = T; if (p.upd(p.m, U, L.t - p.t0)) return true;
    scene.remove(p.m); p.m.material.dispose(); if (p.m.geometry !== swirlGeo) p.m.geometry.dispose(); return false; });
  if (L.hit && !L.parts.length) L.done = true;
  if (L.t > LASH_CH + LASH_END + 1) { lashClear(L); L.done = true; }
}
// Frost Mages' chill: foes move and strike at 40% speed; it lasts 1 s from a level-1 squad, +0.1 s a level (about 3.4 s at level 25)
const FROST_SLOW = 0.4, frostTime = src => 1 + 0.1 * Math.max(0, ((src && src.l) || 1) - 1);
const isBig = v => v.isHero || v.t === 'boss' || !!(TYPES[v.t] && TYPES[v.t].big);
function attack(u, tg) {
  if (u.blindT > 0 && Math.random() < 0.5) { u.lunge = 1; return; } // blinded by steam: half the blows miss
  if (u.isHero && heroAttack(u, tg)) return;
  const T = TYPES[u.t];
  if (T.proj) {
    const d0 = Math.hypot(tg.x - u.x, tg.y - u.y) || 1;
    B.proj.push({ kind: T.proj, sx: u.x + (Math.random() - .5) * 24, sy: u.y + (Math.random() - .5) * 16, ex: tg.x, ey: tg.y, tg, p: 0, d0, spd: T.proj === 'bomb' ? 300 : 560, dmg: u.dmg, splash: T.splash || 0, team: u.team, src: u, color: T.color, pierce: T.pierce, slow: T.slow, bane: T.bane });
    sfx(T.proj === 'bomb' ? 'throw' : T.proj === 'arrow' ? 'bow' : T.slow ? 'frost' : 'zap'); u.lunge = 1; if (B.abyss && u.team === 0) abyssShot(u, tg, T);
  } else {
    u.lunge = 1;
    if (T.splash) u.slam = { x: tg.x, y: tg.y, at: B.time + SLAM_T }; // lands when the fists come down (see updateBattle), not as the swing starts
    else {
      let d = u.dmg;
      if (T.brace && isBig(tg)) d *= T.brace;
      if (T.charge && u.chg !== tg) { d *= T.charge; u.chg = tg; ring(tg.x, tg.y, 26, 0xffe0a0); }
      damage(tg, d, u); } // sound and sparks: see swingContact(), played when the swing visibly lands
  }
}
function impact(p) {
  dropShot(p); if (p.style) styleHit(p);
  if (p.splash) { aoe(p.ex, p.ey, p.splash, p.dmg, p.team, p.src); ring(p.ex, p.ey, p.splash, 0xff9a3c); hitSpark(p.ex, p.ey, 0xffb050, 3.2); decal(p.ex, p.ey, p.splash * 0.8, 0x140c08, 1.6, true); burst(p.ex, p.ey, [0xffcf6b, 0xff7a2f, 0xffffff], 30, 7, 0.8); burst(p.ex, p.ey, [0x3a3430, 0x55504a], 12, 1.2, 1.6, -0.6); flashAt(p.ex, p.ey, 0xff9a3c, 30); addShake(0.15); sfx('boom'); }
  else if (p.tg && !p.tg.dead) {
    if (p.wet) soak(p.tg, p.wet);
    if (p.src && p.src.heroKey === 'storm' && p.tg.wetT > 0) shockWet(p.tg, p.src, p.dmg * 0.6, 2);
    if (p.slow) { for (const v of B.units) if (!v.dead && !v.hold && v.team !== p.team && !v.charging && Math.hypot(v.x - p.ex, v.y - p.ey) < 45 + (v.r || 0)) v.slowT = Math.max(v.slowT || 0, frostTime(p.src)); ring(p.ex, p.ey, 45, 0x9fe8ff); burst(p.ex, p.ey, [0xdff8ff, 0x9fe8ff, 0xffffff], 10, 3, 0.7); }
    hitSpark(p.ex, p.ey, p.color || (p.kind === 'arrow' ? 0xfff0c0 : 0xffffff), p.kind === 'arrow' ? 0.7 : 1.2);
    if (p.pierce) { // the bolt carries on into the next enemy behind the target
      let nx = null, nd = 70; for (const v of B.units) if (!v.dead && !v.hold && v !== p.tg && v.team !== p.team) { const d = Math.hypot(v.x - p.ex, v.y - p.ey); if (d < nd) { nd = d; nx = v; } }
      if (nx) damage(nx, p.dmg, p.src);
    }
    damage(p.tg, p.dmg * (p.bane && isBig(p.tg) ? p.bane : 1), p.src); // bane: Crossbowmen bolts hit bosses, heroes and big troops harder
  }
}
// water + lightning: a wet squad hit by Stormcaller lights up, and the current runs through the water to wet squads nearby
const soak = (v, t) => { if (!v.dead) v.wetT = Math.max(v.wetT || 0, t || 3); };
// ---- each hero's own basic attack ----
// Stormcaller: an instant arc of lightning from his hand · Sister of Dawn: a slow golden mote on a high arc · Tide Sorceress: a stretched water
// bolt that splashes · Ember Witch: a flat, fast fireball with a flame trail · Iron Warden: a shield bash that shoves the foe back
const HERO_SHOT = { storm: { arc: 0.7, spd: 760 }, dawn: { arc: 3.2, spd: 330 }, tide: { arc: 1.2, spd: 520 }, ember: { arc: 0.5, spd: 640 } };
function heroAttack(u, tg) {
  const k = u.heroKey;
  if (k === 'warden') { // the blow itself goes through the normal melee code; this adds the bash
    // the swing starts now; the blow lands when the shield or the sword visibly connects (it used to hit as the swing began, ~0.4 s early)
    const HC = HERO_CLIP.h_warden; u.lunge = 1;
    if (willAlt(u)) { const cyc = HC.dur2 + 0.15; u.timer = Math.max(u.timer, cyc); /* the combo takes longer than his cooldown: the next blow waits, and the three hits carry the damage of that whole time, so his damage per second stays the same */
      u.blows = HC.hits.map(f => ({ tg, at: B.time + f * HC.dur2, m: cyc / u.cd / HC.hits.length })); }
    else u.blows = [{ tg, at: B.time + HC.release * HC.dur, m: 1 }];
    return true;
  }
  const SH = HERO_SHOT[k]; if (!SH) return false;
  const d0 = Math.hypot(tg.x - u.x, tg.y - u.y) || 1;
  const pr = { kind: 'bolt', sx: u.x, sy: u.y, ex: tg.x, ey: tg.y, tg, p: 0, d0, spd: SH.spd, dmg: u.dmg, splash: 0, team: u.team, src: u, color: TYPES[u.t].color, style: k, arc: SH.arc, mesh: shotMesh(k) };
  const hw = u.t === 'h_tide' && !u.alt && u.handLW ? u.handLW : u.handW; // Tide casts with her other hand
  if (hw) pr.o = { x: hw.x - toX(u.x), y: hw.y - 0.8, z: hw.z - toZ(u.y) }; // starts exactly in the hand, then bends onto its path to the foe
  B.proj.push(pr);
  if (k === 'storm') u.thrownAt = B.time; u.castT = B.time; u.lunge = 1; handFlash(u, k); sfx(k === 'ember' ? 'throw' : 'zap'); return true; // u.lunge plays the attack clip (it was never set here, so casters only leaned)
}
const HAND_COL = { storm: 0xffd060, dawn: 0xffe08a, tide: 0x7fe8ff, ember: 0xff9a40 };
function handFlash(u, k) { if (fxObjs.length > 260) return; handPos(u, _v); // a short burst of light where the shot leaves her hand
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: HAND_COL[k] || 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.copy(_v); scene.add(m);
  fxObjs.push({ m, life: 0.22, max: 0.22, upd: (o, q) => { o.m.scale.setScalar(0.8 + (1 - q) * 1.6); o.m.material.opacity = q; } });
  trail(_v, [0xffffff, HAND_COL[k] || 0xffffff], 4);
}
function zapArc(a, b, col) { // a light, quick lightning arc (the skill's lightning() is far heavier)
  const A = new THREE.Vector3(toX(a.x), 1.6, toZ(a.y)), Bv = new THREE.Vector3(toX(b.x), 0.8, toZ(b.y)), pts = zigzag(A, Bv, 7, 0.8);
  const objs = [boltTube(pts, 0.05, 0xffffff, 1), boltTube(pts, 0.18, col || 0x7fd4ff, 0.45)]; scene.add(...objs); bolts3d.push({ objs, life: 0.18, max: 0.18 });
  hitSpark(b.x, b.y, col ? 0xfff0b0 : 0xcff0ff, 1.4); burst(b.x, b.y, [0xffffff, col || 0x8fe0ff], 6, 3, 0.4);
}
function styleHit(p) { const x = p.ex, y = p.ey;
  if (p.style === 'storm') { for (let i = 0; i < 3; i++) { const a = Math.random() * 6.283, r = 14 + Math.random() * 14; zapArc({ x, y }, { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r }, 0xffc040); }
    hitSpark(x, y, 0xfff0b0, 2.4); ring(x, y, 30, 0xffd870); decal(x, y, 14, 0x0a0c14, 1.2, true); flashAt(x, y, 0xffc860, 35); sfx('zap'); return; }
  if (p.style === 'ember') { hitSpark(x, y, 0xffa040, 2.4); ring(x, y, 26, 0xff8a3a); burst(x, y, [0xffcf6b, 0xff5a1a, 0x552222], 24, 4.5, 0.7); burst(x, y, [0x3a3030, 0x2a2020], 6, 0.8, 1.2, -1.2); decal(x, y, 12, 0x1a0c06, 1.4, true); flashAt(x, y, 0xff7a2a, 18); }
  else if (p.style === 'tide') { hitSpark(x, y, 0xbff4ff, 2); burst(x, y, WATER, 28, 4.5, 0.8); ring(x, y, 26, 0x9fe8ff); ring(x, y, 16, 0xffffff); decal(x, y, 14, 0x0a2a44, 1.2, true); }
  else if (p.style === 'dawn') { groundRune(x, y, 0.9, 0xffe08a, 0.7, 2); ring(x, y, 28, 0xffe08a); burst(x, y, [0xfff3c4, 0xffd98a, 0xffffff], 18, 2.5, 0.9, -1.5); pillar(x, y, 0xffd870, 0.7, 0.5, 0.7, 4); }
}
function stormCall(u) { // Stormcaller calls the storm: violet arcs leap from his hand up into the sky and the sky over the field flickers
  const h = u.handW ? u.handW.clone() : handPos(u, new THREE.Vector3());
  for (let j = 0; j < 3; j++) { const top = h.clone().add(new THREE.Vector3((Math.random() - .5) * 6, 12 + Math.random() * 6, -2 - Math.random() * 4)), pts = zigzag(h, top, 9, 1.2);
    const objs = [boltTube(pts, 0.05, 0xffffff, 1), boltTube(pts, 0.2, BOLT_ULT.mid, 0.5)]; objs.forEach(o => { o.userData.main = 1; }); scene.add(...objs); bolts3d.push({ objs, life: 0.32, max: 0.32, grow: 0.06 }); }
  trail(h, [0xffffff, BOLT_ULT.mid, BOLT_ULT.glow], 10); flashAt(u.x, u.y, BOLT_ULT.light, 70); screenFlash('rgba(60,30,140,.45)'); sfx('charge');
}
function shockFx(v) {
  for (let i = 0; i < 2; i++) { const a = Math.random() * 6.283, r = 26 + Math.random() * 22; lightning({ x: v.x + Math.cos(a) * 6, y: v.y + Math.sin(a) * 6 }, { x: v.x + Math.cos(a) * r, y: v.y + Math.sin(a) * r }); } // current crawling over the wet ground
  ring(v.x, v.y, 46, 0x9fe8ff); hitSpark(v.x, v.y, 0xe0f8ff, 2.2); burst(v.x, v.y, [0xffffff, 0xbff4ff, 0x7fd4ff], 14, 4, 0.6);
  texts.push({ x: v.x, y: v.y, h: 4.2, txt: 'SHOCK!', life: 0.9, c: '#bff4ff' });
}
function shockWet(v, src, dmg, n) { // a bolt on a wet squad arcs on to up to n other wet squads within reach
  shockFx(v); const near = enemiesOf(src.team).filter(w => w !== v && w.wetT > 0 && Math.hypot(w.x - v.x, w.y - v.y) < 95).sort((a, b) => Math.hypot(a.x - v.x, a.y - v.y) - Math.hypot(b.x - v.x, b.y - v.y)).slice(0, n);
  for (const w of near) { lightning(v, w); damage(w, dmg, src); }
  if (near.length) sfx('zap');
}
function aoe(x, y, R, dmg, team, src) { for (const v of B.units) if (!v.dead && !v.hold && v.team !== team && Math.hypot(v.x - x, v.y - y) < R + v.r) damage(v, dmg, src); }
function damage(v, d, src, dot) { if (v.hold) return; // a reinforcement before 0:06 is not in the fight yet // dot: damage over time (burning), which does not count as a hit
  if (v.t === 'boss' && B.lordG && v.team === 1) d *= GUARD_K; // shielded by his bodyguards
  if (v.charging) d *= CHARGE_DR; // riders on their lane (in and back out) take half damage: crossing the enemy alone, they died before contact
  if (v.shield > 0) { const a = Math.min(v.shield, d); v.shield -= a; d -= a; if (d <= 0) return; } // golden shield soaks it first
  if (src && src.team === 0 && abyssRun && B.abyss) d = abyssHit(v, d, src, dot);
  const real = Math.min(d, Math.max(0, v.hp));
  if (src && src.s) src.s.dmg += real; if (v.s) v.s.taken += real;
  if (src && src.team === 0) stat(src).dmg += real;
  if (v.team === 0) stat(v).taken += real;
  v.hp -= d; v.hit = 1;
  // no floating damage numbers: with 40 squads they covered the fight (heal numbers, skill names and War Horn gold stay)
  if (v.hp <= 0 && !v.dead) { if (v.bounty) { B.loot += v.bounty; texts.push({ x: v.x, y: v.y, h: 3, txt: '+' + fmt(Math.round(v.bounty)), life: 0.9, c: '#ffd84a' }); $('raidLoot').lastChild.textContent = fmt(Math.round(B.loot)); } if (src && src.s) src.s.kills++; if (v.team === 1 && !v.summoned) (B.kt || (B.kt = {}))[v.t] = (B.kt[v.t] || 0) + 1; /* Battle Pass missions count kills by troop */ if (v.s) v.s.die = B.time; if (src && src.team === 0) stat(src).kills++; if (v.team === 0) { stat(v).lost++; if (B.falls && !v.isHero && !v.summoned) B.falls.push({ t: v.t, l: v.l, cell: v.cell, at: B.time }); } v.dead = true; if (B.abyss) abyssKill(v, src); burst(v.x, v.y, [v.team ? 0xc8352d : 0x3b78e6, 0xcfd6e6, 0x5b5f70], 24, 5); burst(v.x, v.y, [0x6a5e50, 0x4a4238], 8, 1, 1.2, -0.4); ring(v.x, v.y, 26, v.team ? 0xff6a5a : 0x78aaff); sfx('die'); }
}
// big bodies turn slowly (rad/s): a Warlord or golem whipping round like a pikeman looked weightless
const HERO_RUSH = 2.4; // heroes start on their pads behind the army and run up at this speed until their first foe is in reach
const REINF_T = 6; // announced reinforcements enter at 0:06
const turnRate = u => u.t === 'boss' ? 1.2 : u.t === 'golem' ? 1.8 : u.isHero ? 2.2 : 3;
const ALIVE = [], BUSY = new Map(), FRONT = [null, null];
const frontOf = (alive, team) => FRONT[team] != null ? FRONT[team] : (FRONT[team] = alive.reduce((a, v) => v.team === team && !v.isHero ? Math.min(a, v.y) : a, 1e9)); // a team's front rank, once per step (it was summed again for every running hero)
function moveAndFace(u, dt, vmax, dx, dy) { // move by the velocity, then turn: (dx, dy) is where to look while standing
  u.x += u.vx * dt; u.y += u.vy * dt;
  const spd = Math.hypot(u.vx, u.vy); u.walk += dt * 9 * Math.min(1, spd / Math.max(1, vmax));
  // face where it walks while moving, the foe while fighting; turning has a top speed so squads wheel instead of snapping
  u.fm = spd > vmax * (u.fm ? 0.25 : 0.45); // hysteresis: a squad nudged about near the 'walking' speed no longer flips between facing its path and its foe
  const want = u.fm ? Math.atan2(u.vx, u.vy) : Math.atan2(dx, dy); let dyaw = want - u.yaw; while (dyaw > Math.PI) dyaw -= 2 * Math.PI; while (dyaw < -Math.PI) dyaw += 2 * Math.PI;
  const turn = turnRate(u); u.yaw += Math.max(-dt * turn, Math.min(dt * turn, dyaw * Math.min(1, dt * 5)));
  // the ranks only wheel while marching; in a melee they hold their layout instead of sliding round the squad's centre
  if (u.fyaw == null) u.fyaw = u.yaw;
  if (spd > vmax * 0.5) { let df = Math.atan2(u.vx, u.vy) - u.fyaw; while (df > Math.PI) df -= 2 * Math.PI; while (df < -Math.PI) df += 2 * Math.PI; if (Math.abs(df) > 0.12) u.fyaw += Math.max(-dt * 2, Math.min(dt * 2, df - Math.sign(df) * 0.12)); } // a small dead band: steering wobble no longer swings the ranks to and fro
  u.marching = spd > vmax * 0.4;
}
// ---- Medics never fight. They heal on their own clock (before, the heal sat inside the attack, so a Medic only healed once a FOE was in its
// reach: it walked into the fight to heal and died there). A Medic keeps two rows behind a squad of its own, heals the most hurt ally within
// MED_HEAL_R, walks toward a hurt ally out of reach, and when a foe comes within MED_FLEE_R it slips behind the nearest tough friend.
const MED_HEAL_R = 300, MED_FLEE_R = 120, MED_BACK = 2 * CH, TOUGH = v => v.t === 'golem' || v.t === 'guard' || v.t === 'boss' || v.isHero;
const isMedic = u => !u.isHero && !!(TYPES[u.t] && TYPES[u.t].heal);
function medicStep(u, dt, alive) {
  const T = TYPES[u.t], slow = u.slowT > 0 ? FROST_SLOW : 1, vmax = u.speed * u.spdVar * RUN * slow, back = u.team === 0 ? 1 : -1; // team 0 stands at the bottom: 'behind' is +y
  u.target = null; u.timer -= dt * slow; u.vx = u.vx || 0; u.vy = u.vy || 0; // a fresh squad has no velocity yet (undefined: NaN spread to every unit it touched)
  let hurt = null, hr = 0.97, far = null, fr = 0.97, foe = null, fd = 1e9;
  for (const v of alive) {
    if (v.dead || v === u) continue; const d = Math.hypot(v.x - u.x, v.y - u.y);
    if (v.team !== u.team) { if (d - v.r < fd) { fd = d - v.r; foe = v; } continue; }
    const r = v.hp / v.maxhp; if (r >= 0.97) continue;
    if (d < MED_HEAL_R + v.r) { if (r < hr) { hr = r; hurt = v; } } else if (r < fr) { fr = r; far = v; }
  }
  if (hurt && u.timer <= 0) { // heal power still grows with the squad's level (u.dmg / T.dmg), but it no longer needs a foe in reach
    u.timer = u.cd; const hv = Math.min(hurt.maxhp - hurt.hp, T.heal * (u.dmg / T.dmg) * u.cd * TUNE.mh, hurt.maxhp * 0.08); hurt.hp += hv; u.lunge = 1;
    u.s.heal += hv; if (u.team === 0) stat(u).heal += hv;
    ring(hurt.x, hurt.y, 30, 0x9cff8a); notes(hurt.x, hurt.y, 2, 1.1); sfx('tink'); texts.push({ x: hurt.x, y: hurt.y, h: 2.6, txt: '+' + fmt(hv), life: 0.8, c: '#9cff8a' });
  }
  if (!u.buddy || u.buddy.dead) { let bd = 1e9; u.buddy = null; for (const v of alive) if (v.team === u.team && !v.dead && !isMedic(v)) { const d = Math.hypot(v.x - u.x, v.y - u.y); if (d < bd) { bd = d; u.buddy = v; } } }
  let gx = u.x, gy = u.y;
  if (foe && fd < MED_FLEE_R) { // a foe is on us: behind the nearest tough friend (or any squad), on the side away from the foe
    let sh = null, sd = 1e9; for (const v of alive) if (v.team === u.team && !v.dead && !isMedic(v)) { const d = Math.hypot(v.x - u.x, v.y - u.y) * (TOUGH(v) ? 0.5 : 1); if (d < sd) { sd = d; sh = v; } }
    if (sh) { const ax = sh.x - foe.x, ay = sh.y - foe.y, al = Math.hypot(ax, ay) || 1, k = sh.r + u.r + 30; gx = sh.x + ax / al * k; gy = sh.y + ay / al * k; }
    else { const ax = u.x - foe.x, ay = u.y - foe.y, al = Math.hypot(ax, ay) || 1; gx = u.x + ax / al * 100; gy = u.y + ay / al * 100; }
  } else if (far && !hurt) { gx = far.x; gy = far.y + back * MED_BACK * 0.6; } // a hurt friend out of reach: close in from behind it
  else if (u.buddy) { gx = u.buddy.x; gy = u.buddy.y + back * MED_BACK; } // nothing to do: two rows behind our squad
  const dx = gx - u.x, dy = gy - u.y, d = Math.hypot(dx, dy), k = Math.min(1, dt * 4);
  if (d > 8) { const s = vmax * Math.min(1, d / 40); u.vx += (dx / d * s - u.vx) * k; u.vy += (dy / d * s - u.vy) * k; } else { const f = Math.max(0, 1 - dt * 9); u.vx *= f; u.vy *= f; }
  const look = hurt || foe; moveAndFace(u, dt, vmax, look ? look.x - u.x : 0, look ? look.y - u.y : -back);
}
// ---- Cavalry breakthrough: a cavalry squad charges straight down its own column, and the lane is fixed before the fight. Looking down that
// column from the defender's front: the first Pikemen squad stops it (BLOCKED); a back-line squad met before any pike is its target (BREAKTHROUGH);
// nothing to reach: no lane, the riders fight as before. The prep arrows (js/overlay.js) use the same chargeLane(), so what the player saw is what happens.
const BACKLINE = t => t === 'archer' || t === 'xbow' || t === 'bomber' || t === 'frost' || t === 'medic';
function chargeLane(col, grid, defIsEnemy) { // grid: the defending side's cells; the enemy's front is its last row, the player's its first
  for (let k = 0; k < ROWS; k++) { const i = (defIsEnemy ? ROWS - 1 - k : k) * COLS + col, g = grid[i]; if (!g || g.rf) continue;
    if (g.t === 'pike') return { kind: 'block', i }; if (BACKLINE(g.t)) return { kind: 'through', i }; }
  return { kind: 'none', i: -1 };
}
function assignCharges() { // at the start of a fight: each cavalry squad locks its target
  const byCell = [new Map(), new Map()]; for (const u of B.units) if (u.cell != null && !u.isHero) byCell[u.team].set(u.cell, u);
  for (const u of B.units) { if (u.t !== 'cavalry' || u.cell == null) continue; const L = chargeLane(u.cell % COLS, u.team === 0 ? E : S.grid, u.team === 0);
    u.laneTg = L.i >= 0 ? byCell[1 - u.team].get(L.i) || null : null; u.lane = u.laneTg ? L.kind : 'none'; u.charging = !!u.laneTg; u.laneX = cellCenter(u.cell, u.team === 1).x; }
}
const CHARGE_DR = 0.5; // damage taken while charging (js damage())
const BRK_STUN = 1; // seconds the squad hit by a breakthrough stands stunned
function chargeStep(u, dt) { // true: handled this step
  const vmax = u.speed * u.spdVar * RUN; // charging riders cannot be chilled (frost mages did a third of the damage on them, and the slow kept them under fire)
  u.vx = u.vx || 0; u.vy = u.vy || 0; // a fresh squad has no velocity yet
  if (!u.laneTg || u.laneTg.dead) { // its target fell to others before contact: the nearest back-line squad left is the new target (they rode on to the
    let nb = null, nd = 1e9; for (const v of B.units) if (!v.dead && !v.hold && v.team !== u.team && BACKLINE(v.t)) { const e = Math.hypot(v.x - u.x, v.y - u.y); if (e < nd) { nd = e; nb = v; } } // end of the column before, past the whole army, up to the castle)
    if (!nb) { u.charging = false; return false; } // no back line left: the normal fight
    u.laneTg = nb; u.lane = 'through';
  }
  const tg = u.laneTg, gx = tg.x, gy = tg.y, dx = gx - u.x, dy = gy - u.y, d = Math.hypot(dx, dy) || 1;
  if (d <= u.range + tg.r + u.r * 0.5) { // contact
    u.charging = false; u.target = tg; u.retg = 1.5;
    if (u.lane === 'block') { u.chg = tg; u.timer = Math.max(u.timer, 0.6); u.vx *= 0.2; u.vy *= 0.2; u.s.blocked = (u.s.blocked || 0) + 1; tg.s.stops = (tg.s.stops || 0) + 1; // the pikes hold: no charge bonus, the riders stagger
      texts.push({ x: tg.x, y: tg.y, h: 4, txt: 'BLOCKED', life: 1.2, c: '#ff6a5a' }); ring(tg.x, tg.y, 40, 0xff6a5a); burst(tg.x, tg.y, [0xcfd6e6, 0x8a8070], 14, 3); addShake(0.12); sfx('hit'); return false; }
    // through the line: one charge blow (x TYPES.cavalry.charge) and the squad hit stands stunned. The riders stay in the enemy back line and
    // hunt the rest of it (the back-line preference in the target cost, updateBattle) instead of riding home
    u.s.brk = (u.s.brk || 0) + 1; u.chg = tg; u.lunge = 1; u.timer = u.cd; damage(tg, u.dmg * (TYPES[u.t].charge || 1), u); if (!tg.dead) tg.stunT = Math.max(tg.stunT || 0, BRK_STUN);
    texts.push({ x: tg.x, y: tg.y, h: 4, txt: 'BREAKTHROUGH', life: 1.2, c: '#ffd84a' }); ring(tg.x, tg.y, 46, 0xffd84a); ring(tg.x, tg.y, 26, 0xffffff); burst(tg.x, tg.y, [0xffe08a, 0xffffff, 0x8a8070], 18, 4); addShake(0.15); sfx('boom');
    return false;
  }
  const k = Math.min(1, dt * 5); u.vx += (dx / d * vmax - u.vx) * k; u.vy += (dy / d * vmax - u.vy) * k;
  moveAndFace(u, dt, vmax, dx, dy); return true;
}
function updateBattle(dt) {
  B.time += dt; updateSkills(dt);
  if (B.rf && B.time >= REINF_T) { for (const u of B.rf) { u.hold = 0; if (!u.dead) { ring(u.x, u.y, 40, 0xff6a5a); burst(u.x, u.y, [0xff6a5a, 0xcfd6e6], 14, 3); } } B.rf = null; texts.push({ x: 270, y: 200, h: 5, txt: 'REINFORCEMENTS!', life: 1.6, c: '#ff8a6a' }); addShake(0.15); sfx('horn'); }
  if (B.lordG !== false) { const lord = B.units.find(u => u.t === 'boss' && !u.dead), gs = B.units.filter(u => u.bg && !u.dead); // the Warlord's bodyguards
    if (!lord || !gs.length) { if (lord && B.lordG) { texts.push({ x: lord.x, y: lord.y, h: 6, txt: 'WARLORD EXPOSED', life: 1.6, c: '#ffd84a' }); ring(lord.x, lord.y, 70, 0xffd84a); sfx('boom'); } B.lordG = false; }
    else { B.lordG = true; if ((B.gRing = (B.gRing || 0) - dt) <= 0) { B.gRing = 0.8; ring(lord.x, lord.y, 46, 0x7fb8ff); } } }
  const alive = ALIVE, busy = BUSY; alive.length = 0; for (const u of B.units) if (!u.dead && !u.hold) alive.push(u); busy.clear(); FRONT[0] = FRONT[1] = null; // reused every step (new ones were garbage 60+ times a second); busy: how many squads already go for each foe
  for (const u of alive) if (u.target && !u.target.dead) busy.set(u.target, (busy.get(u.target) || 0) + 1);
  for (const u of alive) {
    u.hit = Math.max(0, u.hit - dt * 5); u.lunge = Math.max(0, u.lunge - dt * 5 * (u.slowT > 0 ? 0.45 : 1)); // chilled: the swing plays in slow motion
    u.retg -= dt; // re-pick the target every 0.6-0.9 s (this and the chill timer sat inside the comment above, so a chill never wore off)
    if (u.slowT > 0) u.slowT = Math.max(0, u.slowT - dt);
    unitTick(u, dt); if (u.dead) continue; // blindness, shields, burning (js/combos.js)
    if (B.falls && !B.breach && u.team === 1 && !u.summoned && u.y > PY + 4 * CH) B.breach = { t: u.t, at: B.time, x: u.x }; // the first foe into your back rows (for the defeat report)
    if (u.blows && u.blows.length && B.time >= u.blows[0].at) { const b = u.blows.shift(), near = v => v && !v.dead && Math.hypot(v.x - u.x, v.y - u.y) < u.range + v.r + u.r + 30;
      const tg = near(b.tg) ? b.tg : enemiesOf(u.team).find(near); // the target fell mid-combo: the next blow takes whoever stands in reach
      if (tg) { if (tg.t !== 'boss' && !tg.isHero) { const d = Math.hypot(tg.x - u.x, tg.y - u.y) || 1; tg.x += (tg.x - u.x) / d * 9; tg.y += (tg.y - u.y) / d * 9; }
        damage(tg, u.dmg * b.m, u); ring(tg.x, tg.y, 30, 0x9fc4ff); burst(tg.x, tg.y, [0x8a8070, 0x6a6050, 0xb0a890], 10, 2.2, 0.7, -0.6); addShake(0.08); sfx('hit'); } }
    if (u.slam && B.time >= u.slam.at) { const S = u.slam, sp = TYPES[u.t].splash; u.slam = null; aoe(S.x, S.y, sp, u.dmg, u.team, u); ring(S.x, S.y, sp, 0xffe8c0); burst(S.x, S.y, [0xffe8c0, 0x8a7a6a], 20, 4); addShake(0.2); sfx('boom'); }
    if (u.slowT > 0 && Math.random() < dt * (u.isHero || u.t === 'boss' ? 12 : 5) && pData.length < PMAX - 80) { const a = Math.random() * 6.283, r = Math.random() * (u.r || 12); // chilled: frost flakes drift off them
      pData.push({ x: toX(u.x + Math.cos(a) * r), y: 0.6 + Math.random() * 1.4, z: toZ(u.y + Math.sin(a) * r), vx: 0, vy: 0.4, vz: 0, g: -0.6, life: 0.7, c: pcol(Math.random() < 0.5 ? 0xffffff : 0xbfeaff) }); }
    if (u.wetT) { u.wetT = Math.max(0, u.wetT - dt); if (Math.random() < dt * (u.isHero || u.t === 'boss' ? 10 : 6) && pData.length < PMAX - 80) { const a = Math.random() * 6.283, r = Math.random() * (u.r || 12);
      pData.push({ x: toX(u.x + Math.cos(a) * r), y: 0.9 + Math.random() * 0.9, z: toZ(u.y + Math.sin(a) * r), vx: 0, vy: -0.5, vz: 0, g: 14, life: 0.45, c: pcol(Math.random() < 0.5 ? 0xbff4ff : 0x4fb8ff) }); } } // wet squads drip
    if (u.hold) { u.vx = u.vy = 0; continue; } // a reinforcement before 0:06: in place and open to blows, but no moves or blows of its own
    if (u.stunT > 0) { u.stunT = Math.max(0, u.stunT - dt); const f = Math.max(0, 1 - dt * 9); u.vx = (u.vx || 0) * f; u.vy = (u.vy || 0) * f; u.x += u.vx * dt; u.y += u.vy * dt; continue; } // stunned by a breakthrough: no moves, no blows, no heals
    if (isMedic(u)) { medicStep(u, dt, alive); continue; } // Medics never fight (medicStep, above)
    if (u.charging && chargeStep(u, dt)) continue; // cavalry on its locked lane (chargeStep, above)
    if (!u.target || u.target.dead || u.retg <= 0) {
      let best = null, bd = 1e9;
      // pick by distance, but prefer the foe in your own lane and one not already swamped: squads spread over the front instead of queueing at the middle
      const cost = u.isHero ? v => Math.hypot(v.x - u.x, v.y - u.y) + ((busy.get(v) || 0) - (u.target === v ? 1 : 0)) * 8 // heroes wade into the nearest fight (lane and crowd rules sent the Warden round the edge to the back line)
        : v => (Math.hypot(v.x - u.x, v.y - u.y) + Math.abs(v.x - u.x) * 0.6 + ((busy.get(v) || 0) - (u.target === v ? 1 : 0)) * 35)
          * (TYPES[u.t].bane && isBig(v) ? (v.t === 'boss' || v.isHero ? 0.15 : 0.4) : 1) // Crossbowmen hunt the Warlord and heroes first, then big troops
          * (TYPES[u.t].charge && BACKLINE(v.t) ? 0.35 : 1); // cavalry goes for the back line (archers, crossbows, bombers, frost mages, medics) first
      for (const v of alive) { if (v.team === u.team || v.dead) continue; const d = cost(v); if (d < bd) { bd = d; best = v; } }
      if (TYPES[u.t] && TYPES[u.t].bane) { const lord = alive.find(v => v.team !== u.team && !v.dead && v.t === 'boss'); if (lord) { const gd = B.lordG && lord.team === 1 ? alive.filter(v => v.bg && !v.dead).sort((a, b) => Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y))[0] : null; best = gd || lord; bd = 0; } } // the bodyguards first while they shield him // Crossbowmen lock on the Warlord while he stands, whatever is in front of them
      const cur = u.target && !u.target.dead ? cost(u.target) : 1e9;
      // a squad already trading blows with its foe stays on it: switching mid-melee spun whole squads (and the Warlord) round and back
      const engaged = u.target && !u.target.dead && Math.hypot(u.target.x - u.x, u.target.y - u.y) < u.range + u.target.r + u.r * 0.5 + 8
        && !(TYPES[u.t] && TYPES[u.t].bane && u.target.t !== 'boss' && !u.target.isHero); // Crossbowmen drop a lesser foe the moment the Warlord or a hero is worth more
      if (!u.target || u.target.dead || (!engaged && bd < cur * 0.75)) { if (u.target && !u.target.dead) busy.set(u.target, (busy.get(u.target) || 1) - 1); u.target = best; if (best) busy.set(best, (busy.get(best) || 0) + 1); } // no flip-flopping between two foes at the same distance
      u.retg = 0.6 + Math.random() * 0.3;
    }
    const tg = u.target; if (!tg) continue;
    const dx = tg.x - u.x, dy = tg.y - u.y, d = Math.hypot(dx, dy) || 1;
    u.timer -= dt * (u.slowT > 0 ? FROST_SLOW : 1); // chilled by Frost Mages: slower blows too
    const reach = u.range * (TYPES[u.t] && TYPES[u.t].bane && (tg.t === 'boss' || tg.isHero) ? 1.6 : 1) + tg.r + u.r * 0.5, vmax = u.speed * u.spdVar * RUN * (u.slowT > 0 ? FROST_SLOW : 1) * (u.rush ? (u.range < 60 ? HERO_RUSH * 1.8 : HERO_RUSH) : 1); // the Warden has the whole army to cross // bane range x1.6: Crossbowmen reach the Warlord from far back, over their own front line
    u.vx = u.vx || 0; u.vy = u.vy || 0;
    if (u.slot == null) u.slot = (Math.random() - .5) * 2; // this squad's own side of a crowded foe (-1 left .. 1 right)
    if (u.rush && (d <= reach || (u.range < 60 && u.y <= frontOf(alive, u.team) + 25))) u.rush = false; // a hero runs from his pad up to his first foe (the Warden: up to his own front rank, not out alone ahead of it), then keeps his own pace
    if (d > reach && u.delay > 0) u.delay -= dt;
    else if (d > reach) { // free steering: head for an own spot round the foe, slip past friends in the way, ease in on arrival
      const nx = dx / d, ny = dy / d, far = Math.min(1, (d - reach) / 220), arrive = Math.min(1, 0.35 + (d - reach) / 45);
      // a foe others already go for: wrap round its flank instead of queueing behind them (fades out as we close, so the blow still lands)
      const crowd = u.isHero ? 0 : Math.min(2, Math.max(0, (busy.get(tg) || 1) - 1)), flank = u.slot * reach * 0.55 * crowd * Math.min(1, (d - reach) / 90);
      let wx = dx - ny * flank, wy = dy + nx * flank; const wl = Math.hypot(wx, wy) || 1; wx /= wl; wy /= wl;
      const side = Math.sin(u.wob + B.time * 0.7) * 0.16 * far; wx -= wy * side; wy += wx * side; // a loose, living curve on the long run
      // friends just ahead: steer round them (the old code only pushed bodies apart after they collided, so squads jammed in lines)
      let sx = 0, sy = 0;
      for (const v of alive) { if (v === u || v.team !== u.team) continue; const ox = v.x - u.x, oy = v.y - u.y; if (Math.abs(ox) > 90 || Math.abs(oy) > 90) continue;
        const od = Math.hypot(ox, oy) || 1, near = (u.r + v.r) * 1.7; if (od > near || ox * wx + oy * wy < 0) continue; const w = (1 - od / near); sx -= ox / od * w; sy -= oy / od * w; }
      wx += sx * 0.9; wy += sy * 0.9; const sl = Math.hypot(wx, wy) || 1;
      const k = Math.min(1, dt * 4); u.vx += (wx / sl * vmax * arrive - u.vx) * k; u.vy += (wy / sl * vmax * arrive - u.vy) * k;
      if (u.heroKey === 'storm' && (u.blinkCd = (u.blinkCd || 0) - dt) <= 0 && d - reach > 80) { // Stormcaller does not walk the long way: he blinks ahead in a flash
        const j = Math.min(75, d - reach - 30), o = { x: u.x, y: u.y }; u.x += dx / d * j; u.y += dy / d * j; u.blinkCd = 1.5;
        zapArc(o, u, 0xffc040); flashAt(u.x, u.y, 0xffc860, 40); burst(o.x, o.y, [0xffd060, 0xffffff], 10, 2, 0.4, -1); ring(u.x, u.y, 28, 0xffe0a0); sfx('zap'); }
    } else {
      const k = Math.max(0, 1 - dt * 9); u.vx *= k; u.vy *= k;
      // in a melee, shuffle slowly round the foe: the fight keeps moving instead of freezing in place
      if (MELEE(u.t) || u.isHero && u.range < 60) { const nx = dx / d, ny = dy / d, st = Math.sin(B.time * 0.9 + u.wob) * 0.12 * vmax; u.vx += -ny * st * dt * 9; u.vy += nx * st * dt * 9; }
      if (u.timer <= 0) { u.timer = u.cd; attack(u, tg); }
    }
    moveAndFace(u, dt, vmax, dx, dy);
  }
  for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) {
    const a = alive[i], b = alive[j]; if (a.team === b.team && (a.rush || b.rush)) continue; if ((a.charging && b !== a.laneTg) || (b.charging && a !== b.laneTg)) continue; // charging riders pass through every squad but their target // a hero running up slips through his own ranks
    let dx = b.x - a.x, dy = b.y - a.y; const m = (a.r + b.r) * 0.85;
    if (dx > m || dx < -m || dy > m || dy < -m) continue; // cheap reject before the square root (this loop runs for every pair, every tick)
    let d = Math.hypot(dx, dy);
    if (d < m) {
      if (d < 0.01) { dx = Math.random() - .5; dy = Math.random() - .5; d = Math.hypot(dx, dy); }
      const push = (m - d) / 2 * Math.min(1, dt * 12), wa = a.t === 'boss' ? 0.15 : a.isHero ? 0.4 : 1, wb = b.t === 'boss' ? 0.15 : b.isHero ? 0.4 : 1;
      a.x -= dx / d * push * wa; a.y -= dy / d * push * wa; b.x += dx / d * push * wb; b.y += dy / d * push * wb;
    }
  }
  for (const u of alive) { u.x = Math.max(u.isHero ? -40 : 8, Math.min(u.isHero ? 580 : 532, u.x)); u.y = Math.max(95, Math.min(1090, u.y)); }
  for (const p of B.proj) { if (p.tg && !p.tg.dead) { p.ex = p.tg.x; p.ey = p.tg.y; } p.p += dt * p.spd / p.d0; if (p.p >= 1) { p.done = true; impact(p); } }
  { let n = 0; for (const p of B.proj) if (!p.done) B.proj[n++] = p; B.proj.length = n; } // in place: no new array every step
  if (!B.result) {
    const a0 = B.units.some(u => !u.dead && u.team === 0 && !isMedic(u)), a1 = B.units.some(u => !u.dead && u.team === 1 && !isMedic(u)); // Medics alone cannot fight: a side with only Medics left has lost
    if (!a0 || !a1) { B.result = a1 ? 'lose' : 'win'; if (B.result === 'win') sfx('win'); } else if (B.time > 90) B.result = 'lose';
  } else { B.over += dt; if (B.over > 1.4 && state === 'battle') finishBattle(); }
}
let bhudT = 0;
function updateBhud() { // live army strength per side + battle clock
  if (now() - bhudT < 0.15) return; bhudT = now();
  const hp = [0, 0], dps = [0, 0]; // same formula as sideStrength (prep and lobby figure), on the health that is left
  for (const u of B.units) if (!u.dead) { hp[u.team] += u.hp; dps[u.team] += u.dmg / (u.cd || 1); }
  const pw = [Math.sqrt(hp[0] * dps[0]), Math.sqrt(hp[1] * dps[1]) * 1.1]; // x1.1 as in nextBattlePower
  if (!B.pw0) B.pw0 = [Math.max(1, pw[0]), Math.max(1, pw[1])];
  const tot = Math.max(B.pw0[0], B.pw0[1]);
  $('bhA').style.width = Math.min(100, pw[0] / tot * 100) + '%'; $('bhB').style.width = Math.min(100, pw[1] / tot * 100) + '%';
  $('bhAt').textContent = '⚔ ' + fmtPow(pw[0]); $('bhBt').textContent = fmtPow(pw[1]) + ' ⚔';
  const t = Math.floor(B.time); if (!B.wboss) $('bhT').textContent = String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
}
// PAUSE: the flag, Back (Esc) and leaving the app open a sheet and stop the fight. What leaving costs is written on the button:
// a campaign fight ends with no reward and no penalty, a War Horn wave counts as lost, a World Boss attack keeps its damage
// and is spent; an Abyss or Survival run can be left after this wave (the run stays saved) or ended for its payout.
let paused = false;
function retreat() { if (state !== 'battle' || !B || B.result || paused) return; openPause(); }
function resetRetreat() {}
function openPause() {
  paused = true; const run = B.abyss ? abyssRun : null, P = $('pauseBody'), sub = (t, x) => `<b>${t}</b><small>${x}</small>`;
  let h = `<button class="gold" data-p="resume">RESUME</button>`;
  if (run) {
    h += B.leaveAfter ? `<p class="ps-note">You leave after this wave. The run stays saved.</p>` : `<button class="gold ps-b" data-p="after">${sub('LEAVE AFTER THIS WAVE', 'Win it, then back to camp. The run stays saved.')}</button>`;
    h += `<button class="gold red ps-b" data-p="end">${sub('END RUN', run.endless ? 'Waves held: ' + (run.wave - 1) + '. They still pay.' : 'Cleared ' + (run.wave - 1) + ' of ' + ABYSS_N + '. Waves cleared still pay.')}</button>`;
  } else h += `<button class="gold red ps-b" data-p="retreat">${sub('RETREAT', B.wboss ? 'Keep the damage dealt so far. This attack is spent.' : B.raid ? 'This wave counts as lost. Loot picked up is kept.' : 'No reward, no penalty. Fix your army and try again.')}</button>`;
  P.innerHTML = h; $('pauseModal').style.display = 'flex';
}
function closePause() { paused = false; $('pauseModal').style.display = 'none'; }
function pauseAct(k) {
  if (k === 'resume') return closePause();
  if (k === 'after') { B.leaveAfter = true; toast('You leave after this wave'); return closePause(); }
  if (k === 'end') return askYes('End this run now? Waves cleared still pay; the rest is lost.', () => { closePause(); if (autoRun) setAutoRun(false); B.result = 'lose'; finishBattle(); }, 'END RUN');
  closePause(); if (autoRun) setAutoRun(false);
  if (B.raid || B.wboss) { B.result = B.wboss ? 'win' : 'lose'; finishBattle(); return; }
  continueAfter(); toast('You pulled back. Fix your army and try again.');
}
function finishBattle() {
  lessonAfterFight(); // the cavalry lesson (js/ui.js)
  if (B.kt) { for (const t in B.kt) MT('kill_' + t, B.kt[t]); B.kt = null; } // kills to the Pass missions, once a battle
  state = 'result'; if (B.raid) return finishHorn(); if (B.wboss) return finishWB(); if (B.abyss) return abyssRun.endless ? finishEndless() : finishAbyss();
  const win = B.result === 'win', rb = rewardBase(B.lvl);
  if (win) { B.reward = Math.round(rb * (B.lvl % 5 === 0 ? 1.5 : 1)); S.level++; S.recruits = 0; S.loss = 0; S.lossL = 0; } else { B.reward = 0; if (S.lossL === B.lvl) S.loss = (S.loss || 0) + 1; else { S.lossL = B.lvl; S.loss = 1; } } // a loss pays nothing, but wears the enemy down
  S.coins += B.reward; B.gems = 0; B.chest = null;
  if (win) {
    const boss = B.lvl % 5 === 0; B.gems = boss ? bossGems() : 0; /* gems come only from boss fights */ S.gems += B.gems; B.cards = boss && Math.random() < 0.5 ? giveHeroCards(1) : null; // hero cards are rare: half the boss wins
    S.winN = (S.winN || 0) + 1; B.pick = S.winN % PICK_EVERY === 0; if (B.pick) S.pickQ = 1; // every 10th win: a squad of your choice (js/daily.js)
    B.chest = boss ? 'boss' : 'wood';
    if (boss) S.bossQ = (S.bossQ || []).concat([{ type: 'boss', lvl: B.lvl }]); else { const c0 = S.coins; giveChest({ type: 'wood', lvl: B.lvl, noSquad: B.pick }, true); B.chestGold = S.coins - c0; } // wooden chest opens straight into the win (its gold is shown with it)
  }
  MT('battle'); if (win) { MT('win'); if (B.lvl % 5 === 0) MT('boss'); }
  dailyCheck(); // the daily side goal (js/daily.js)
  save(); if (!win) sfx('lose');
  renderResult(win);
  $('modal').style.display = 'flex'; refreshUI(); if (win && B.reward > 0) setTimeout(() => coinFly($('rsRew').querySelector('.coin')), 260);
  if (autoRun) { if (win) autoNext(); else { setAutoRun(false); toast('Auto battle stopped after a defeat'); } }
}
