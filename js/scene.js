'use strict'; // part of the game script: the js/*.js files run in order and share one scope (see index.html)
// ================= THREE.JS SCENE =================
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true }); // stencil: unit shadows darken the ground once, even where they overlap
// phones and tablets: lighter rendering. Measured in a battle: 21 point lights lit every ground and unit pixel, and every unit
// was drawn a second time into the shadow map each frame (about 1.7M triangles). LITE keeps 4 lights near the board, lets units
// use their blob shadows only, and draws the shadow of the static scenery once per map instead of every frame.
// Graphics quality: low (the old phone mode), high (phone lights, but a sharp picture and soft shadows), ultra (every light and live shadows).
// 'auto' picks high for strong phones: every phone used to get the low mode, so a fast phone still looked blurry and flat.
const PHONE = matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad|Mobi/i.test(navigator.userAgent);
const GPU = (() => { try { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch (e) { return ''; } })();
const STRONG = /Adreno[^0-9]*(6[4-9]\d|7\d\d|8\d\d)|Immortalis|Mali-G(7[1-9]|[89]\d|6[1-9]\d|7\d\d)|Xclipse|Apple GPU/i.test(GPU) || (navigator.hardwareConcurrency || 4) >= 8 && (navigator.deviceMemory || 4) >= 6;
const GFX_SET = (() => { try { return localStorage.getItem('ib_gfx') || 'auto'; } catch (e) { return 'auto'; } })();
const WEAK = (navigator.deviceMemory || 4) <= 3 || (navigator.hardwareConcurrency || 8) <= 4; // only clearly old phones start on low
const GFX = ['low', 'high', 'ultra'].includes(GFX_SET) ? GFX_SET : PHONE ? (STRONG || !WEAK ? 'high' : 'low') : 'ultra';
window.IB_GFX = { set: GFX_SET, now: GFX, info: () => (p => p[p.length > 2 ? 1 : 0])(GPU.replace(/^ANGLE \(|\)$/g, '').split(',')).replace(/\(0x.*$/, '').trim().slice(0, 32) + ' · x' + (+prNow).toFixed(2) + ' / ' + (+window.devicePixelRatio).toFixed(2), pick: v => { try { localStorage.setItem('ib_gfx', v); } catch (e) {} location.reload(); } }; // the settings screen switches it (applies on reload)
const LITE = /[?&]lite=0/.test(location.search) ? false : /[?&]lite=1/.test(location.search) || GFX !== 'ultra';
// render resolution adapts to the device: starts sharp, steps down 0.25 when the frame rate drops under ~42 fps, back up when it holds 57+.
// A fixed 1.3 looked soft on phones with 3x screens; the level that worked is remembered for the next launch.
// floor 1.5 (was 1 on low): at x1 a phone's 3x screen showed the board at a third of its pixels and everything read blurry
const PR_MAX = Math.min(window.devicePixelRatio, GFX === 'low' ? 2 : 2.5), PR_MIN = Math.min(window.devicePixelRatio, GFX === 'low' ? 1.5 : 1.75), PR_KEY = 'ib_pr2_' + GFX; // each quality remembers its own level (new key: old saves had stepped down to x1)
let prNow = Math.max(PR_MIN, Math.min(PR_MAX, +localStorage.getItem(PR_KEY) || (GFX === 'low' ? 2 : 2.25)));
renderer.setPixelRatio(prNow);
let prAcc = 0, prN = 0, prHold = 0, prLast = 0;
// FPS meter (Settings > FPS meter): frames a second, the average and the worst frame, and what the frame drew. For measuring on real phones.
const FPSM = { on: (() => { try { return localStorage.getItem('ib_fps') === '1'; } catch (e) { return false; } })(), el: null, n: 0, t0: 0, last: 0, worst: 0, js: 0 };
function fpsTick(jsMs) {
  if (!FPSM.on) { if (FPSM.el) FPSM.el.style.display = 'none'; return; }
  const now = performance.now(); if (!FPSM.el) { FPSM.el = document.createElement('div'); FPSM.el.style.cssText = 'position:fixed;left:6px;top:calc(env(safe-area-inset-top,0px) + 150px);z-index:99;font:600 11px/1.3 monospace;color:#9f9;background:rgba(0,0,0,.65);padding:3px 6px;border-radius:6px;pointer-events:none;white-space:pre'; document.body.appendChild(FPSM.el); }
  FPSM.el.style.display = 'block'; if (FPSM.last) FPSM.worst = Math.max(FPSM.worst, now - FPSM.last); FPSM.last = now; FPSM.n++; FPSM.js += jsMs;
  if (!FPSM.t0) FPSM.t0 = now; const span = now - FPSM.t0; if (span < 1000) return;
  const i = renderer.info.render; FPSM.el.textContent = (FPSM.n * 1000 / span).toFixed(0) + ' fps  avg ' + (span / FPSM.n).toFixed(1) + ' ms  worst ' + FPSM.worst.toFixed(0) + ' ms\nJS ' + (FPSM.js / FPSM.n).toFixed(1) + ' ms  calls ' + i.calls + '  tris ' + (i.triangles / 1000).toFixed(0) + 'k  x' + (+prNow).toFixed(2) + ' ' + GFX;
  FPSM.n = 0; FPSM.t0 = now; FPSM.worst = 0; FPSM.js = 0;
}
window.IB_FPS = v => { FPSM.on = !!v; try { localStorage.setItem('ib_fps', v ? '1' : '0'); } catch (e) {} };
function adaptRes() {
  const now = performance.now(), d = (now - prLast) / 1000; prLast = now;
  if (document.hidden || d <= 0 || d > 0.25) return; // tab switch or a load hitch: not a frame-rate sample
  prAcc += d; prN++; if (prAcc < 2.5) return;
  const fps = prN / prAcc; prAcc = prN = 0; if (prHold > 0) { prHold--; if (fps >= 42) return; }
  let n = prNow; if (fps < 42) n = Math.max(PR_MIN, prNow - 0.25); else if (fps > 57) n = Math.min(PR_MAX, prNow + 0.25);
  if (n === prNow) return; if (n < prNow) prHold = 12; // after a step down, wait ~30 s before trying higher again
  prNow = n; renderer.setPixelRatio(n); renderer.setSize(W, H, false); try { localStorage.setItem(PR_KEY, n); } catch (e) {}
}
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; if (LITE) renderer.shadowMap.autoUpdate = false; // PCFSoftShadowMap was dropped in three r182: it fell back to PCF with a console warning
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 2, 400);   // lens 50: a little perspective, near soldiers bigger than far ones   // near 2 (not 0.5): 4x more depth precision, phones flickered on the flat ground layers
const hemi = new THREE.HemisphereLight(0x8fa4d8, 0x1a1410, 1.6); scene.add(hemi);
const key = new THREE.DirectionalLight(0xbfd0ff, 2.6); key.position.set(-14, 30, 12); key.castShadow = true;
const SHADOW_RES = GFX === 'low' || PHONE ? 2048 : 4096; // low quality gets a lighter shadow map
key.shadow.mapSize.set(SHADOW_RES, SHADOW_RES); Object.assign(key.shadow.camera, { left: -48, right: 48, top: 52, bottom: -52, near: 1, far: 170 }); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.04; key.shadow.radius = 3;
key.target.position.set(0, 0, -8); scene.add(key, key.target);
const rim = new THREE.DirectionalLight(0xff9a60, 0.6); rim.position.set(12, 8, -20); scene.add(rim);
Object.assign(window, { renderer, scene, camera });

function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const glowTex = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });

// ---------- environment (rebuilt per map) ----------
const DECO_TEX = {}; for (const n of ['tree', 'rock', 'wall', 'dais']) new THREE.TextureLoader().load('assets/env/' + n + '.webp', t => { t.colorSpace = THREE.SRGBColorSpace; DECO_TEX[n] = t; envKey = -1; }, undefined, () => {});
let groundTex = null; new THREE.TextureLoader().load('assets/env/ground.webp', t => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; groundTex = t; envKey = -1; }, undefined, () => {});
let env = null, envKey = -1, torchLights = [], flames = [], pulses = [];
const RUINS_TEX = {}; for (const n of ['ruins_ground', 'ruins_ground_n']) new THREE.TextureLoader().load('assets/env/' + n + '.webp', t => { if (n !== 'ruins_ground_n') t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; RUINS_TEX[n] = t; envKey = -1; }, undefined, () => {});
const FORCE_THEME = (location.hash.match(/theme=(\w+)/) || [])[1];
// ---- battlefield props modelled in Blender (assets/models/props.json) ----
const DESERT_TEX = {}; for (const n of ['desert_ground', 'desert_ground_n', 'desert_map']) new THREE.TextureLoader().load('assets/env/' + n + '.webp', t => { if (n !== 'desert_ground_n') t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.userData = { keep: 1 }; DESERT_TEX[n] = t; envKey = -1; });
let PROPS = null; fetch('assets/models/props.json', { cache: 'no-cache' }).then(r => r.json()).then(j => { PROPS = j; envKey = -1; }).catch(() => {});
const propCache = {};
function propParts(name) { // geometry + material per part, built once and shared
  if (propCache[name]) return propCache[name];
  const out = [];
  for (const pt of PROPS[name]) {
    const g = new THREE.BufferGeometry(), n = pt.p.length / 3, col = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) col[i] = Math.pow(pt.c[i] / 255, 2.2);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pt.p, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (pt.u) g.setAttribute('uv', new THREE.Float32BufferAttribute(pt.u, 2));
    g.computeVertexNormals();
    let mat;
    if (pt.m === 'stone' && DECO_TEX.wall) { const t = DECO_TEX.wall.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; mat = new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: 0.95 }); }
    else mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
    out.push({ g, mat });
  }
  return (propCache[name] = out);
}
function addProps(group, name, list, shadow) { // list of [x, z, rotY, scale, y]
  if (!PROPS || !PROPS[name] || !list.length) return;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  for (const { g, mat } of propParts(name)) {
    const im = new THREE.InstancedMesh(g, mat, list.length); im.userData.keep = true;
    list.forEach(([x, z, ry, s, y], i) => im.setMatrixAt(i, m4.compose(v.set(x, y || 0, z), q.setFromEuler(e.set(0, ry || 0, 0)), sc.setScalar(s || 1))));
    im.castShadow = !!shadow; im.receiveShadow = true; group.add(im);
  }
}
// river path (world units) and roads, shared by the painted ground and prop placement
const RIVER_Z = x => -32 + Math.sin(x * 0.07) * 1.6 + Math.sin(x * 0.19 + 1) * 0.6;
const onRoad = (x, z) => Math.abs(x - Math.sin(z * 0.05) * 1.5) < 6 || Math.abs(z - 1 + Math.sin(x * 0.08) * 1.2) < 5;
let fieldTex = null;
function paintField() { // painted ground: grass tiles + worn dirt crossroads + river (aligned with the outer ground tiles)
  const A = 74.2857, PX = 2048, k = PX / (2 * A), T = k * 260 / 14, img = groundTex.image;
  return canvasTex(PX, PX, (g) => {
    for (let y = 0; y < PX; y += T) for (let x = 0; x < PX; x += T) g.drawImage(img, x, y, T + 0.5, T + 0.5);
    const P = (x, z) => [(x + A) * k, (z + A) * k], rnd = mulberry(91);
    const blob = (x, z, r, c, a) => { const [px, py] = P(x, z), rr = r * k, gr = g.createRadialGradient(px, py, 0, px, py, rr); gr.addColorStop(0, c.replace('A', a)); gr.addColorStop(1, c.replace('A', 0)); g.fillStyle = gr; g.fillRect(px - rr, py - rr, rr * 2, rr * 2); };
    const DIRT = ['rgba(150,118,76,A)', 'rgba(170,138,92,A)', 'rgba(128,98,62,A)'];
    const road = (fx, from, to, w, step) => { for (let t = from; t <= to; t += step) { const [x, z] = fx(t); for (let i = 0; i < 3; i++) blob(x + (rnd() - .5) * w * 0.9, z + (rnd() - .5) * w * 0.5, w * (0.35 + rnd() * 0.35), DIRT[i], 0.35); } };
    road(t => [Math.sin(t * 0.05) * 1.5, t], -60, 70, 7, 0.9);                 // main road: player camp -> bridge -> gate
    road(t => [t, 1 - Math.sin(t * 0.08) * 1.2], -74, 74, 6, 0.9);            // crossroad through no-man's land
    road(t => [-12 - t * 0.9, -36.5], 0, 60, 3.5, 1.2);              // side track along the castle
    for (let i = 0; i < 70; i++) blob((rnd() - .5) * 30, (rnd() - .5) * 40, 2 + rnd() * 4, DIRT[i % 3], 0.22); // worn battle ground
    for (let i = 0; i < 2500; i++) { const [px, py] = P((rnd() - .5) * 40, (rnd() - .5) * 120); g.fillStyle = rnd() < .5 ? 'rgba(90,70,45,.35)' : 'rgba(200,180,140,.3)'; g.fillRect(px, py, 2 + rnd() * 3, 2 + rnd() * 3); }
    // river with sandy banks
    const line = (w, style) => { g.beginPath(); for (let x = -A; x <= A; x += 1) { const [px, py] = P(x, RIVER_Z(x)); x === -A ? g.moveTo(px, py) : g.lineTo(px, py); } g.lineWidth = w * k; g.strokeStyle = style; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); };
    line(9.5, 'rgba(176,156,112,.9)'); line(8, 'rgba(96,110,80,.95)'); line(7.5, '#2f6380'); line(5, '#3d7898'); line(2.2, '#5a95b2');
    for (let i = 0; i < 260; i++) { const x = (rnd() - .5) * 2 * A, [px, py] = P(x, RIVER_Z(x) + (rnd() - .5) * 5); g.fillStyle = 'rgba(220,240,255,.35)'; g.fillRect(px, py, 6 + rnd() * 14, 1.5); }
  });
}
function stoneTexture(m, w, h, seed, dark) {
  const R = mulberry(seed);
  return canvasTex(w, h, (t) => {
    t.fillStyle = m.gap; t.fillRect(0, 0, w, h);
    const [sr, sg, sb] = m.stone.map(v => v * (dark || 1));
    for (let y = 0; y < h; y += 36) {
      let x = -R() * 40;
      while (x < w) {
        const sw = 34 + R() * 40, sh = 36, v = (R() - 0.5) * 24;
        t.fillStyle = 'rgb(' + (sr + v | 0) + ',' + (sg + v | 0) + ',' + (sb + v | 0) + ')';
        t.beginPath(); t.moveTo(x + 2 + R() * 3, y + 2 + R() * 2); t.lineTo(x + sw - 2 - R() * 3, y + 2 + R() * 2); t.lineTo(x + sw - 2 - R() * 2, y + sh - 2 - R() * 2); t.lineTo(x + 2 + R() * 2, y + sh - 2 - R() * 2); t.closePath(); t.fill();
        t.fillStyle = 'rgba(255,255,255,.07)'; t.fillRect(x + 4, y + 3, sw - 8, 3);
        t.fillStyle = 'rgba(0,0,0,.2)'; t.fillRect(x + 4, y + sh - 6, sw - 8, 3);
        if (R() < 0.25) { t.strokeStyle = 'rgba(0,0,0,.4)'; t.lineWidth = 1; t.beginPath(); let cx = x + R() * sw, cy = y + 4; t.moveTo(cx, cy); for (let k = 0; k < 3; k++) { cx += (R() - .5) * 16; cy += 6 + R() * 8; t.lineTo(cx, cy); } t.stroke(); }
        x += sw;
      }
    }
    const col = { moss: 'rgba(70,120,80,', sand: 'rgba(170,140,90,', frost: 'rgba(230,245,255,', lava: 'rgba(255,90,30,' }[m.acc];
    for (let i = 0; i < w * h / 4000; i++) { const x = R() * w, y = R() * h, r = 6 + R() * 24; const gr = t.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col + '0.35)'); gr.addColorStop(1, col + '0)'); t.fillStyle = gr; t.beginPath(); t.arc(x, y, r, 0, 7); t.fill(); }
  });
}
const stdMat = (color, o) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0.05, flatShading: true }, o || {}));
const cactusMat = new THREE.MeshStandardMaterial({ color: 0x5b8a3c, roughness: 0.8, flatShading: true });
let sandT = null;
function sandTex() { // warm sand with wind ripples, drawn once
  if (sandT) return sandT;
  sandT = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#d8b47c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const v = Math.random(); g.fillStyle = v < .5 ? 'rgba(150,108,60,.18)' : 'rgba(255,236,190,.22)'; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1); }
    g.lineWidth = 2; for (let y = 6; y < h; y += 13) { g.strokeStyle = 'rgba(160,118,66,.28)'; g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x / 26 + y * .7) * 3.5); g.stroke(); } });
  sandT.wrapS = sandT.wrapT = THREE.RepeatWrapping; sandT.userData = { keep: 1 }; return sandT;
}
// ---- the ground in relief, and an army that disturbs it ----
// Relief: parallax occlusion on the flat ground. Height comes from the texture's brightness (stones stand up, the dark mortar and
// cracks sink), so no extra geometry: the camera sees the stones from the side as it would real ones. Low quality skips the march.
const RELIEF_STEPS = PHONE ? 0 : GFX === 'ultra' ? 14 : GFX === 'high' ? 8 : 0; // the stone relief marches up to 14 texture reads per ground pixel: on a phone's full screen it cost more than the soldiers
function addRelief(mat, depthUv) {
  if (!RELIEF_STEPS) return; const prev = mat.onBeforeCompile, N = RELIEF_STEPS;
  mat.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); sh.uniforms.uRelief = { value: depthUv };
    sh.vertexShader = 'varying vec3 vRelW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRelW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vRelW;\nuniform float uRelief;\n' + sh.fragmentShader
      .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nfloat relH(vec2 uv) { return 1.0 - smoothstep(0.04, 0.5, dot(texture2D(map, uv).rgb, vec3(0.3, 0.59, 0.11))); }')
      .replace('#include <map_fragment>', `
  vec2 pUv = vMapUv; float relOcc = 0.0;
  { vec3 V = normalize(cameraPosition - vRelW); vec2 d = vec2(V.x, -V.z) / max(V.y, 0.3) * uRelief / ${N}.0;
    float cur = 0.0, h = relH(pUv), ph = h; vec2 pv = pUv;
    for (int i = 0; i < ${N}; i++) { if (cur >= h) break; pv = pUv; ph = h; pUv -= d; cur += 1.0 / ${N}.0; h = relH(pUv); }
    float a = h - cur, b = ph - cur + 1.0 / ${N}.0, w = a / (a - b + 1e-4); pUv = mix(pUv, pv, clamp(w, 0.0, 1.0)); relOcc = h; }
  vec4 sampledDiffuseColor = texture2D(map, pUv); diffuseColor *= sampledDiffuseColor;
  diffuseColor.rgb *= mix(1.06, 0.62, relOcc); // deep mortar and cracks sit in shade, stone tops catch the light`)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace(/vNormalMapUv/g, 'pUv'));
  };
  mat.customProgramCacheKey = () => 'relief' + N + (prev ? 'p' : '');
}
let GROUND_DUST = [0x5a6070, 0x7a8090, 0x434856];
// pebbles and grit on the battlefield: squads marching through kick them aside, they skitter and settle
const PEB_N = GFX === 'low' ? 120 : 320, pebGeo = new THREE.DodecahedronGeometry(0.22, 0), pebMat = new THREE.MeshStandardMaterial({ color: 0x6a7080, roughness: 0.9, flatShading: true });
const pebbles = new THREE.InstancedMesh(pebGeo, pebMat, PEB_N); pebbles.castShadow = !LITE; pebbles.receiveShadow = true; pebbles.frustumCulled = false; scene.add(pebbles);
const PEB = Array.from({ length: PEB_N }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, s: 1, rest: true }));
function pebbleColor(c) { pebMat.color.set(c).multiplyScalar(1.6); }
function scatterPebbles() { const R = mulberry(991); PEB.forEach(p => Object.assign(p, { x: (R() - 0.5) * 30, y: 0.05, z: (R() - 0.5) * 60, vx: 0, vy: 0, vz: 0, rx: R() * 6, ry: R() * 6, s: 0.5 + R() * 1.1, rest: true })); placePebbles(); }
function placePebbles() { PEB.forEach((p, i) => pebbles.setMatrixAt(i, _m.compose(_v.set(p.x, p.y, p.z), _q.setFromEuler(_e.set(p.rx, p.ry, 0)), _s.set(p.s, p.s * 0.6, p.s)))); pebbles.instanceMatrix.needsUpdate = true; }
function updateGround(dt) { // battle only: kick, fly, bounce, settle; dust from marching feet
  if (!B || state !== 'battle' || !dt) return; let moved = false;
  for (const u of B.units) { if (u.dead) continue; const sp = Math.hypot(u.vx || 0, u.vy || 0); if (sp < 12) continue;
    const X = toX(u.x), Z = toZ(u.y), r = (u.r || 12) / 20 + 0.5, big = u.t === 'boss' || u.t === 'golem' || u.t === 'cavalry';
    if (Math.random() < dt * (big ? 9 : 3.5) && pData.length < PMAX - 120) for (let i = 0; i < (big ? 4 : 2); i++) { const a = Math.random() * 6.283, rr = Math.random() * r; // dust kicked up at the feet
      pData.push({ x: X + Math.cos(a) * rr, y: 0.1, z: Z + Math.sin(a) * rr, vx: (Math.random() - .5) * 1.2 - (u.vx || 0) / 60, vy: 0.6 + Math.random() * 0.8, vz: (Math.random() - .5) * 1.2 - (u.vy || 0) / 60, g: 1.5, life: 0.7 + Math.random() * 0.5, c: pcol(GROUND_DUST[i % 3]) }); }
    for (const p of PEB) { const dx = p.x - X, dz = p.z - Z, d = Math.hypot(dx, dz); if (d > r || p.y > 0.4) continue; const k = (1 - d / r) * (big ? 1.8 : 1) * Math.min(1, sp / 60);
      p.vx += (dx / (d || 1) * 3 + (u.vx || 0) / 25) * k; p.vz += (dz / (d || 1) * 3 + (u.vy || 0) / 25) * k; p.vy += (1.2 + Math.random() * 2) * k; p.rest = false; } }
  for (const p of PEB) { if (p.rest) continue; moved = true; p.vy -= 18 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.vx * dt * 3; p.ry += p.vz * dt * 3;
    if (p.y < 0.05) { p.y = 0.05; p.vy = Math.abs(p.vy) > 1 ? -p.vy * 0.35 : 0; p.vx *= 0.7; p.vz *= 0.7; if (Math.abs(p.vx) + Math.abs(p.vz) + Math.abs(p.vy) < 0.15) p.rest = true; } }
  if (moved) placePebbles();
}
function buildEnv(mi) {
  if (env) { scene.remove(env); env.traverse(o => { if (o.userData.keep) return; if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(mt => { if (mt.map && !o.userData.keepMap) mt.map.dispose(); mt.dispose(); }); }); }
  torchLights = []; flames = []; pulses = [];
  ARENA = null; emberPts.visible = motePts.visible = true; for (const m of SHAFTS) m.visible = !MAPS[mi].arena;
  if (MAPS[mi].arena) { buildArena(mi); return; } // mode arenas (js/arenas.js)
  if (MAPS[mi].theme !== 'desert') setTimeout(() => addSpiritFlames(env), 0);
  const m = MAPS[mi], R = mulberry(mi * 77 + 3); env = new THREE.Group(); envKey = mi;
  const desert = m.theme === 'desert';
  const ruins = !desert && (FORCE_THEME ? FORCE_THEME === 'ruins' : true) && !!RUINS_TEX.ruins_ground && !!PROPS; // moonlit graveyard ruins
  const day = !desert && !!groundTex && !ruins; // painted ground available -> bright daylight battlefield
  const skyC = day ? 0xb4d0e8 : m.fog;
  scene.background = new THREE.Color(skyC); scene.fog = new THREE.FogExp2(skyC, Math.min(day ? 0.006 : 0.014, 0.55 / camL));
  if (day) { key.color.set(0xffe6bf); key.intensity = 3.4; key.position.set(-30, 38, -30); hemi.color.set(0xcfe2ff); hemi.groundColor.set(0x7a6a40); hemi.intensity = 1.25; rim.color.set(0xffc890); rim.intensity = 0.55; rim.position.set(20, 10, 30); renderer.toneMappingExposure = 1.0; key.shadow.camera.updateProjectionMatrix(); }
  else if (desert) { scene.background.set(0xe9cf9e); scene.fog.color.set(0xe2c08c); scene.fog.density = Math.min(0.006, 0.3 / camL);
    key.color.set(0xffe2b8); key.intensity = 2.0; key.position.set(-34, 30, -14); hemi.color.set(0xdfe6f0); hemi.groundColor.set(0x6a4a26); hemi.intensity = 0.7;
    rim.color.set(0xffb070); rim.intensity = 0.5; rim.position.set(20, 10, 30); renderer.toneMappingExposure = 0.92; key.shadow.camera.updateProjectionMatrix(); }
  else if (ruins) { scene.background.set(0x141a26); scene.fog.color.set(0x1b2232); scene.fog.density = Math.min(0.009, 0.4 / camL);
    key.color.set(0xc8d4f2); key.intensity = 2.7; key.position.set(-22, 34, -20); hemi.color.set(0x8c96b4); hemi.groundColor.set(0x2a2d34); hemi.intensity = 1.25;
    rim.color.set(0x62e0ff); rim.intensity = 0.7; rim.position.set(18, 10, -30); renderer.toneMappingExposure = 1.18; key.shadow.camera.updateProjectionMatrix(); }
  else { key.position.set(-14, 30, 12); rim.color.set(0xff9a60); rim.intensity = 0.6; rim.position.set(12, 8, -20); key.color.set(m.key); key.intensity = 2.6; hemi.color.set(m.key).multiplyScalar(0.8); hemi.groundColor.set(0x1a1410); hemi.intensity = 1.6; renderer.toneMappingExposure = 1.15; }
  // outer ground
  let gTex; if (desert) { gTex = DESERT_TEX.desert_ground || sandTex(); gTex.repeat.set(26, 26); } else if (ruins) { gTex = RUINS_TEX.ruins_ground; gTex.repeat.set(22, 22); } else if (day) { gTex = groundTex.clone(); gTex.needsUpdate = true; gTex.repeat.set(14, 14); } else { gTex = stoneTexture(m, 512, 512, mi + 11, 0.45); gTex.wrapS = gTex.wrapT = THREE.RepeatWrapping; gTex.repeat.set(10, 10); }
  const gMat = new THREE.MeshStandardMaterial({ map: gTex, roughness: 1 });
  GROUND_DUST = desert ? [0xc8a878, 0xb08a5a, 0xe0c898] : ruins ? [0x5a6070, 0x7a8090, 0x434856] : day ? [0x8a7a5a, 0x6a5a40, 0xa89878] : [0x5a5048, 0x7a6e60, 0x3a342e]; pebbleColor(GROUND_DUST[0]);
  if (desert && DESERT_TEX.desert_ground_n) { const nt = DESERT_TEX.desert_ground_n; nt.repeat.set(26, 26); gMat.normalMap = nt; gMat.normalScale.set(0.65, 0.65); gMat.roughness = 0.95; gMat.color.setRGB(0.705, 0.722, 0.818); } // tuned so the tiled sand matches the painted map's edges
  if (ruins) { const nt = RUINS_TEX.ruins_ground_n; if (nt) { nt.repeat.set(22, 22); gMat.normalMap = nt; gMat.normalScale.set(0.45, 0.45); } gMat.roughness = 0.88; gMat.color.setRGB(1.08, 1.05, 1.0); gTex.userData = { keep: 1 }; } // a bit brighter: the ruins floor read too dark
  if (!day && !desert) gMat.onBeforeCompile = sh => { // night maps: the open ground fades into darkness past the ruins (out there no prop casts a shadow and no lamp burns, so it read as a bright, flat sheet)
    sh.vertexShader = 'varying vec2 vGw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGw = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = 'varying vec2 vGw;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= mix(1.0, 0.3, smoothstep(30.0, 58.0, length(vec2(vGw.x * 1.1, (vGw.y + 2.0) * 0.85))));');
  };
  if (ruins) { if (!LITE) addRelief(gMat, 0.14 / (260 / 22)); } else if (desert) addRelief(gMat, 0.07 / (260 / 26)); else if (!day) addRelief(gMat, 0.12 / (260 / 10));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), gMat);
  ground.rotation.x = -Math.PI / 2; ground.position.y = day || ruins || desert ? -0.06 : -0.62; ground.receiveShadow = true; if (ruins || desert) ground.userData.keepMap = 1; env.add(ground);
  FOOT_Y = ground.position.y > -0.2 ? ground.position.y + 0.012 : 0; // feet stand on this map's ground, not 6 cm above it
  if (ruins) buildRuins(env, R);
  if (desert) buildDesert(env, R);
  const field = day && PROPS && groundTex.image && groundTex.image.complete;
  if (field) {
    if (!fieldTex) fieldTex = paintField();
    const fm = new THREE.Mesh(new THREE.PlaneGeometry(148.57, 148.57), new THREE.MeshStandardMaterial({ map: fieldTex, roughness: 1 })); fm.material.map.userData = {}; fm.userData.keep = true;
    fm.rotation.x = -Math.PI / 2; fm.position.y = -0.03; fm.receiveShadow = true; env.add(fm);
    buildBattlefield(env, R);
  }
  // arena slab (field 25 x 52.5: enemy grid, no-man's land, player grid, hero dais)
  let top; if (day) { top = groundTex.clone(); top.needsUpdate = true; top.repeat.set(1.2, 2.5); } else top = stoneTexture(m, 480, 1010, mi + 1);
  const side = stdMat(new THREE.Color(m.gap).multiplyScalar(1.6));
  const slab = new THREE.Mesh(new THREE.BoxGeometry(25, 0.6, 52.6), [side, side, new THREE.MeshStandardMaterial({ map: top, roughness: 0.92 }), side, side, side]);
  slab.position.set(0, -0.3, 0.1); slab.receiveShadow = true; if (!day && !ruins && !desert) env.add(slab);
  // hero squares are drawn with the grid cells (heroCells)
  // walls with merlons
  let wallMat = stdMat(new THREE.Color().setRGB(m.stone[0] / 255 * 0.55, m.stone[1] / 255 * 0.55, m.stone[2] / 255 * 0.55));
  if (day && DECO_TEX.wall) { const wt = DECO_TEX.wall.clone(); wt.needsUpdate = true; wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(8, 0.5); wallMat = new THREE.MeshStandardMaterial({ map: wt, roughness: 0.9 }); }
  if (!day && !ruins && !desert) { // night maps keep the walled arena; daylight and the ruins are open battlefields
  for (const [x, z, w, d] of [[0, -26.6, 26.2, 0.8], [0, 26.8, 26.2, 0.8], [-12.9, 0.1, 0.8, 54.2], [12.9, 0.1, 0.8, 54.2]]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, d), wallMat); wall.position.set(x, -0.05, z); wall.castShadow = wall.receiveShadow = true; env.add(wall);
  }
  const merG = new THREE.BoxGeometry(0.7, 0.55, 0.7), mer = new THREE.InstancedMesh(merG, wallMat, 120); let mc = 0; const mm = new THREE.Matrix4();
  for (let z = -26; z <= 26.5; z += 1.6) for (const x of [-12.9, 12.9]) mer.setMatrixAt(mc++, mm.makeTranslation(x, 0.75, z));
  for (let x = -12; x <= 12; x += 1.6) mer.setMatrixAt(mc++, mm.makeTranslation(x, 0.75, -26.6));
  mer.count = mc; mer.castShadow = true; env.add(mer);
  // torches on the side walls
  if (!desert) for (const z of [-18, -6, 6, 18]) for (const x of [-12.9, 12.9]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 2.2, 6), stdMat(0x2a221c)); pole.position.set(x, 1.1, z); env.add(pole);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.3, 8), stdMat(0x3a3026, { metalness: 0.4 })); bowl.position.set(x, 2.25, z); env.add(bowl);
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: m.torch, blending: THREE.AdditiveBlending, depthWrite: false })); flame.position.set(x, 2.6, z); flame.scale.set(1.4, 1.9, 1); env.add(flame); flames.push(flame);
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff0c0, blending: THREE.AdditiveBlending, depthWrite: false })); core.position.set(x, 2.5, z); core.scale.set(0.5, 0.7, 1); env.add(core); flames.push(core);
    const pl = new THREE.PointLight(m.torch, 26, 15, 2); pl.position.set(x, 2.8, z); env.add(pl); torchLights.push(pl);
  }
  }
  // side decorations
  const decoMat = stdMat(0x17130f), barkMat = stdMat(0x221a14);
  for (let i = 0; i < (field || ruins || desert ? 0 : 56); i++) {
    const side = i % 2 ? 1 : -1, x = side * ((day ? 18 : 16) + R() * 16), z = -40 + R() * 76, s = 0.8 + R() * 0.8, grp = new THREE.Group();
    const deco = day ? 'greenpine' : m.deco;
    if (deco === 'greenpine' && DECO_TEX.tree) {
      const rock = DECO_TEX.rock && R() < 0.3, tx = rock ? DECO_TEX.rock : DECO_TEX.tree, sz = rock ? 2.2 + R() * 1.4 : 5 + R() * 2.5;
      const pl = new THREE.Mesh(sprGeo, new THREE.MeshBasicMaterial({ map: tx, alphaTest: 0.45, side: THREE.DoubleSide })); pl.scale.setScalar(sz); pl.position.y = 0.6; grp.add(pl);
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false })); sh.scale.set(sz * 0.55, 1, sz * 0.35); sh.position.y = 0.63; grp.add(sh);
    } else if (deco === 'greenpine') {
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 1.2, 6), barkMat); tr.position.y = 0.6; tr.castShadow = true; grp.add(tr);
      for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry(1.5 - k * 0.38, 1.9, 8), stdMat(new THREE.Color().setHSL(0.27 + R() * 0.05, 0.45, 0.22 + k * 0.04))); c.position.y = 1.5 + k * 1.05; c.castShadow = true; grp.add(c); }
    } else if (deco === 'deadtree') {
      const br = (len, w, depth) => { const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.6, w, len, 5), barkMat); c.position.y = len / 2; c.castShadow = true; g.add(c); if (depth > 0) for (let k = 0; k < 2; k++) { const b = br(len * 0.65, w * 0.6, depth - 1); b.position.y = len * (0.7 + R() * 0.3); b.rotation.z = (k ? 1 : -1) * (0.5 + R() * 0.4); b.rotation.y = R() * 6; g.add(b); } return g; };
      grp.add(br(2.2, 0.22, 3));
    } else if (deco === 'pillar') {
      const h = 2 + R() * 4; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, h, 8), stdMat(0x5a4a3a)); c.position.y = h / 2; c.castShadow = true; grp.add(c);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.35, 1.5), stdMat(0x6a5846)); cap.position.y = h; grp.add(cap); grp.rotation.z = (R() - .5) * 0.15;
    } else if (deco === 'cactus') { // saguaro cacti, sandstone rocks and dry bushes
      const k = R();
      if (k < 0.6) { const cm = cactusMat, h = 2.6 + R() * 2.4;
        const trunk = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, h, 4, 8), cm); trunk.position.y = h / 2 + 0.3; trunk.castShadow = true; grp.add(trunk);
        for (let a = 0; a < (R() < 0.75 ? 2 : 1); a++) { const sd = a ? -1 : 1, ay = h * (0.35 + R() * 0.25), up = 0.8 + R() * 1.1;
          const elbow = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.55, 4, 8), cm); elbow.rotation.z = Math.PI / 2; elbow.position.set(sd * 0.55, ay, 0); grp.add(elbow);
          const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, up, 4, 8), cm); arm.position.set(sd * 0.85, ay + up / 2 + 0.05, 0); arm.castShadow = true; grp.add(arm); }
        grp.rotation.y = R() * 6;
      } else if (k < 0.85) { const c = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9 + R() * 1.1, 0), stdMat(0xb58a5a)); c.position.y = 0.3; c.scale.y = 0.5 + R() * 0.5; c.rotation.set(R(), R(), R()); c.castShadow = true; grp.add(c); }
      else { const c = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7 + R() * 0.4, 0), stdMat(0x8a7a48)); c.position.y = 0.4; c.scale.y = 0.6; grp.add(c); }
    } else if (deco === 'icepine') {
      for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry(1.4 - k * 0.35, 1.8, 7), stdMat(0x1d3340)); c.position.y = 1 + k * 1.1; c.castShadow = true; grp.add(c); }
      const snow = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.7, 7), stdMat(0xe6f2ff)); snow.position.y = 3.6; grp.add(snow);
    } else {
      const c = new THREE.Mesh(new THREE.DodecahedronGeometry(1 + R(), 0), decoMat); c.position.y = 0.4; c.scale.y = 0.7 + R() * 0.8; c.rotation.set(R(), R(), R()); c.castShadow = true; grp.add(c);
      if (R() < 0.5) { const lava = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff5a20, blending: THREE.AdditiveBlending, depthWrite: false })); lava.scale.set(3, 3, 1); lava.position.y = 0.2; grp.add(lava); }
    }
    grp.position.set(x, -0.6, z); grp.scale.setScalar(s); env.add(grp);
  }
  // distant mountains + moon
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2, r = 110 + R() * 30, h = 20 + R() * 40;
    if (desert) { const d = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), stdMat(new THREE.Color().setHSL(0.09 + R() * 0.02, 0.45, 0.6 + R() * 0.08))); d.scale.set(26 + R() * 22, h * 0.32, 14 + R() * 12); d.rotation.y = a + R(); d.position.set(Math.cos(a) * r * 0.8, -0.5, Math.sin(a) * r * 0.8); env.add(d); continue; }
    const mtn = new THREE.Mesh(new THREE.ConeGeometry(18 + R() * 16, day ? h * 0.6 : h, day ? 7 : 5), stdMat(day ? new THREE.Color().setHSL(0.3 + R() * 0.08, 0.22, 0.42 + R() * 0.08) : new THREE.Color(m.fog).multiplyScalar(ruins ? 0.5 : 0.7)));
    mtn.position.set(Math.cos(a) * r, h / 2 - 1, Math.sin(a) * r); env.add(mtn);
  }
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: m.glow, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); moon.position.set(-60, 70, -160); moon.scale.set(90, 90, 1); env.add(moon);
  const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshBasicMaterial({ color: desert ? 0xfff6d8 : 0xe8ecff, fog: false })); moonDisc.position.set(-60, 70, -161); moonDisc.lookAt(0, 70, 0); env.add(moonDisc);
  scene.add(env);
}

// the painted desert (cliffs, camps, tracks) lies under the field; 3D props only go beyond it
const DMAP = { w: 74, d: 74 * 1820 / 1024, z: -15 }; // bigger and pushed back: the painted cliffs sit behind the enemy line, not beside it
function buildDesert(grp, R) { // sun-baked desert: painted map in the middle, sandstone ruins, cacti and a raider camp around it
  const map = DESERT_TEX.desert_map;
  if (map) { map.anisotropy = 8; const pm = new THREE.Mesh(new THREE.PlaneGeometry(DMAP.w, DMAP.d), new THREE.MeshStandardMaterial({ map, color: new THREE.Color(0.74, 0.74, 0.74), roughness: 1, transparent: true, depthWrite: false }));
    pm.rotation.x = -Math.PI / 2; pm.position.set(0, -0.03, DMAP.z); pm.receiveShadow = true; pm.renderOrder = -1; pm.userData.keep = true; grp.add(pm); }
  const onMap = (x, z) => map && Math.abs(x) < DMAP.w / 2 - 2 && Math.abs(z - DMAP.z) < DMAP.d / 2 - 2;
  const clear = (x, z) => onMap(x, z) || Math.abs(x) < 17 && z > -32 && z < 32;
  const off = l => l.filter(([x, z]) => !onMap(x, z));
  const stoneTint = m => { m.color = new THREE.Color(1.25, 1.0, 0.72); return m; }; // grey prop stone -> sandstone
  const addSand = (name, list, sh) => { const n0 = grp.children.length; addProps(grp, name, off(list), sh); for (let i = n0; i < grp.children.length; i++) { const o = grp.children[i]; o.material = stoneTint(o.material.clone()); } };
  addSand('ruinwall', [[-22, -37, 0.2, 1.1], [24, -35, -0.25, 1], [-20.5, -12, Math.PI / 2 + 0.1, 0.9], [21, 6, -Math.PI / 2, 1], [-21, 24, Math.PI / 2, 0.85], [34, -20, 0.6, 1], [-35, 6, 1.1, 1]], true);
  addSand('pillar0', [[17.5, -30, 0.4, 1.15], [-18, 2, 1, 1.2], [28, 25, 2, 1.1], [-31, -24, 0.3, 1.1], [9, -40, 0, 1.3], [-9, -40, 0, 1.3]], true);
  addSand('pillar1', [[19, -14, 2.2, 1], [-17.5, 33, 0.6, 1], [-18, -27, 1.4, 1], [31, -6, 0.2, 1.1]], true);
  addSand('rubble', [[-16.5, -18, 1, 1], [16.8, 0, 2, 0.9], [-16.2, 18, 3, 1], [17, -24, 4, 0.9], [-12, -37, 5, 1.1], [12, -38, 1, 1]], true);
  // raider camp beyond the enemy line
  addProps(grp, 'tent', off([[-14, -48, 0.4, 1.2], [0, -52, 0, 1.3], [15, -47, -0.4, 1.2], [-26, -44, 0.9, 1]]), true);
  addProps(grp, 'banner', off([[-6, -44, 0, 1.1], [6, -44, 0, 1.1]]), true);
  addProps(grp, 'catapult', off([[-24, -32, 0.5, 1], [26, -28, -0.5, 1]]), true);
  const rocks = [[], [], []], trees = [[], [], []];
  for (let i = 0; i < 400 && rocks[0].length + rocks[1].length + rocks[2].length < 26; i++) { const x = (R() - .5) * 100, z = -65 + R() * 115; if (clear(x, z) || Math.abs(x) < 18 || nearCastle(x, z)) continue; rocks[Math.floor(R() * 3)].push([x, z, R() * 6, 0.6 + R() * 0.9]); }
  for (let i = 0; i < 300 && trees[0].length + trees[1].length + trees[2].length < 9; i++) { const x = (R() - .5) * 100, z = -60 + R() * 110; if (clear(x, z) || Math.abs(x) < 20) continue; trees[Math.floor(R() * 3)].push([x, z, R() * 6, 0.7 + R() * 0.4]); }
  rocks.forEach((l, i) => addSand('rock' + i, l, true)); trees.forEach((l, i) => addProps(grp, 'deadtree' + i, off(l), true));
  // saguaro cacti: ribbed trunks with arms, one instanced mesh per part
  const rib = new THREE.CylinderGeometry(0.3, 0.34, 1, 12, 1); { const p = rib.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.09 * Math.cos(a * 12); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } rib.computeVertexNormals(); }
  const cap = new THREE.SphereGeometry(0.31, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const cm = new THREE.MeshStandardMaterial({ color: 0x4f7a34, roughness: 0.75 }), parts = [];
  const put = (g, x, y, z, sx, sy, rz, ry) => parts.push([g, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz)), new THREE.Vector3(sx, sy, sx))]);
  for (let i = 0, n = 0; i < 500 && n < 30; i++) {
    const x = (R() - .5) * 110, z = -62 + R() * 115; if (clear(x, z) || Math.abs(x) < 18.5) continue; n++;
    const s = 0.8 + R() * 0.7, h = (2.6 + R() * 2.6) * s, ry = R() * 6, cs = Math.cos(ry), sn = Math.sin(ry);
    put(rib, x, h / 2, z, s, h, 0, ry); put(cap, x, h, z, s, s, 0, ry);
    for (let a = 0; a < (R() < 0.7 ? 2 : R() < 0.5 ? 1 : 0); a++) { const sd = a ? -1 : 1, ay = h * (0.35 + R() * 0.25), up = (0.9 + R() * 1.2) * s, w = 0.7 * s;
      put(rib, x + cs * sd * w * 0.55, ay, z - sn * sd * w * 0.55, s * 0.62, w, Math.PI / 2, ry);
      put(rib, x + cs * sd * w, ay + up / 2, z - sn * sd * w, s * 0.62, up, 0, ry); put(cap, x + cs * sd * w, ay + up, z - sn * sd * w, s * 0.62, s * 0.62, 0, ry); }
  }
  for (const g of [rib, cap]) { const l = parts.filter(p => p[0] === g), im = new THREE.InstancedMesh(g, cm, l.length); l.forEach((p, i) => im.setMatrixAt(i, p[1])); im.castShadow = im.receiveShadow = true; im.userData.keep = true; grp.add(im); }
  // darker drifts and pale wind-blown patches so the sand does not tile visibly
  if (!map) { const stain = canvasTex(1024, 1024, (g) => { const rnd = mulberry(909);
    for (let i = 0; i < 150; i++) { const x = rnd() * 1024, y = rnd() * 1024, r = 30 + rnd() * 120, gr = g.createRadialGradient(x, y, 0, x, y, r), a = 0.1 + rnd() * 0.22;
      const c = rnd() < 0.45 ? '255,236,196' : '120,80,40'; gr.addColorStop(0, 'rgba(' + c + ',' + a + ')'); gr.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } });
  const sm = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), new THREE.MeshBasicMaterial({ map: stain, transparent: true, depthWrite: false }));
  sm.rotation.x = -Math.PI / 2; sm.position.y = 0.01; sm.material.polygonOffset = true; sm.material.polygonOffsetFactor = -2; sm.material.polygonOffsetUnits = -2; grp.add(sm); }
  // low dust haze on the flanks
  for (let i = 0; i < 12; i++) { const x = (R() - .5) * 80, z = -55 + R() * 95; if (clear(x, z)) continue;
    const ds = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xf3d6a0, transparent: true, opacity: 0.16, depthWrite: false })); ds.position.set(x, 1.4, z); ds.scale.set(20, 5, 1); grp.add(ds); }
}
// the enemy stronghold behind the red line: curtain wall, towers and a gate from the stone kit, burning in places.
// One instanced mesh per stone part; fire is a few additive sprites that flicker through pulses, only two real lights.
let flameTex = null;
const CASTLE_Z = -38; const nearCastle = (x, z) => z < CASTLE_Z + 8 && z > CASTLE_Z - 16 && Math.abs(x) < 66; // keep trees and graves out of the wall
function fireTex() {
  if (flameTex) return flameTex;
  flameTex = canvasTex(64, 128, (g) => {
    const gr = g.createRadialGradient(32, 96, 2, 32, 84, 60); gr.addColorStop(0, 'rgba(255,250,215,1)'); gr.addColorStop(0.25, 'rgba(255,190,80,.95)'); gr.addColorStop(0.55, 'rgba(255,90,20,.55)'); gr.addColorStop(1, 'rgba(200,30,0,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(32, 2); g.bezierCurveTo(46, 40, 62, 70, 56, 100); g.bezierCurveTo(50, 124, 14, 124, 8, 100); g.bezierCurveTo(2, 70, 18, 40, 32, 2); g.fill(); });
  flameTex.userData = { keep: 1 }; return flameTex;
}
function addFire(grp, x, y, z, s, light) { // a flame (tall, flickering), a hot core, a glow on the ground and a dark smoke plume
  const ft = fireTex();
  const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: ft, color: 0xffa060, blending: THREE.AdditiveBlending, depthWrite: false })); fl.center.set(0.5, 0.1); fl.position.set(x, y, z); grp.add(fl);
  const f2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: ft, color: 0xff6a20, blending: THREE.AdditiveBlending, depthWrite: false })); f2.center.set(0.5, 0.1); f2.position.set(x + 0.3 * s, y, z + 0.2); grp.add(f2);
  const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff5a18, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 })); gl.position.set(x, y + 0.4 * s, z); gl.scale.set(5 * s, 4 * s, 1); grp.add(gl);
  const sm = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x140c08, transparent: true, opacity: 0.45, depthWrite: false })); sm.position.set(x - 0.6 * s, y + 4.2 * s, z - 0.5); sm.scale.set(4.5 * s, 7 * s, 1); grp.add(sm);
  pulses.push({ o: fl, base: 1.3 * s, amp: 0.18 * s, sp: 9, sc: 1, ar: 2 }, { o: f2, base: 0.9 * s, amp: 0.16 * s, sp: 12, sc: 1, ar: 1.8 }, { o: gl.material, base: 0.5, amp: 0.12, sp: 7, op: 1 }, { o: sm.material, base: 0.4, amp: 0.08, sp: 1.1, op: 1 });
  if (light) { const pl = new THREE.PointLight(0xff7a30, 30 * s, 16 * s, 2); pl.position.set(x, y + 1.6, z + 1); grp.add(pl); pulses.push({ o: pl, base: 30 * s, amp: 6 * s, sp: 8 }); }
}
function buildCastle(grp, R) {
  // the enemy stronghold from the stone kit, about a third bigger than the field props: a gatehouse, two lines of curtain wall
  // with towers, and a tall keep with two flanking towers behind it for a skyline. Every stone part is one instanced mesh.
  const Z = CASTLE_Z, W = 1.3;
  addProps(grp, 'gate', [[0, Z, 0, 1.35]], true);
  addProps(grp, 'wall', [-15.4, 15.4, -31, 31, -46.6, 46.6].map(x => [x, Z - 0.4, 0, W]), true);
  const TW = [[-23.2, 1.4], [23.2, 1.4], [-38.8, 1.25], [38.8, 1.25], [-54.4, 1.3], [54.4, 1.3]];
  addProps(grp, 'tower', TW.map(([x, s]) => [x, Z, 0, s]).concat([[0, Z - 12, 0, 1.8], [-13, Z - 8.5, 0.3, 1.45], [13, Z - 8.5, -0.3, 1.45]]), true);
  addProps(grp, 'banner', [[-23.2, Z + 1.5, 0, 1.5, 17.8], [23.2, Z + 1.5, 0, 1.5, 17.8], [0, Z - 12, 0, 2, 29.6], [-38.8, Z + 1, 0, 1.3, 15.9], [38.8, Z + 1, 0, 1.3, 15.9]], false);
  // rocks and broken stone heaped at the foot of the wall
  const rocks = [[], [], []];
  for (const [x, dz, k, s] of [[-8.5, 4.5, 2, 0.9], [9, 5, 0, 1], [-17, 4, 1, 1.1], [17.5, 4.2, 2, 1], [-28, 4.5, 0, 1.2], [29, 4, 1, 1.2], [-34, 5.5, 2, 0.9], [35, 6, 0, 1], [-46, 4.5, 1, 1.3], [47, 4.5, 2, 1.2]]) rocks[k].push([x, Z + dz, R() * 6, s]);
  rocks.forEach((l, i) => addProps(grp, 'rock' + i, l, true));
  addProps(grp, 'rubble', [[-12, Z + 6, 0.5, 1.1], [13, Z + 6.5, 2.4, 1.2], [-25, Z + 6.5, 1.2, 1], [26, Z + 7, 4, 1]], true);
  // fire: braziers at the gate (the only two real lights), a hot glow in the arch, burning rubble, torches on the gatehouse towers
  // and a few fires on the battlements. Glows and smoke are sprites; torches are two sprites each.
  const arch = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff6a20, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.6 })); arch.position.set(0, 3.2, Z + 3.4); arch.scale.set(6, 7, 1); grp.add(arch);
  pulses.push({ o: arch.material, base: 0.55, amp: 0.15, sp: 3, op: 1 });
  addFire(grp, -5.8, 0.3, Z + 5, 1.15, true); addFire(grp, 5.8, 0.3, Z + 5, 1.15, true);
  for (const [x, dz, sc] of [[-12, 6, 1.2], [13, 6.5, 1.3], [-25, 6.5, 1], [26, 7, 1.1]]) addFire(grp, x, 0.5, Z + dz, sc, false);
  for (const [x, y, dz, sc] of [[-31, 10.4, 0.6, 0.9], [46.6, 10.4, 0.6, 1], [-38.8, 16, 0, 1.1], [13, 18.6, -8.5, 1]]) addFire(grp, x, y, Z + dz, sc, false);
  for (const x of [-23.2, 23.2]) addTorch(grp, x - 2.2, 6.5, Z + 5.1);
  for (const x of [-23.2, 23.2]) addTorch(grp, x + 2.2, 6.5, Z + 5.1);
  // scorched ground in front of the wall
  const scorch = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false }));
  scorch.scale.set(100, 1, 18); scorch.position.set(0, 0.03, Z + 5); grp.add(scorch);
}
function addTorch(grp, x, y, z) { // a small wall torch: flame and glow, no light
  const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireTex(), color: 0xffa060, blending: THREE.AdditiveBlending, depthWrite: false })); fl.center.set(0.5, 0.1); fl.position.set(x, y, z); grp.add(fl);
  const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff6a20, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.6 })); gl.position.set(x, y + 0.5, z); gl.scale.set(2.6, 2.6, 1); grp.add(gl);
  pulses.push({ o: fl, base: 0.75, amp: 0.12, sp: 11, sc: 1, ar: 2 }, { o: gl.material, base: 0.55, amp: 0.12, sp: 8, op: 1 });
}
function buildRuins(grp, R) { // moonlit graveyard ruins around the open stone field
  const clear = (x, z) => Math.abs(x) < 15.5 && z > -31 && z < 31;   // keep the battle field free
  // big set pieces beyond the enemy line
  buildCastle(grp, R);
  const PORTALS = [];
  addProps(grp, 'ruinwall', [[-19.5, -16, Math.PI / 2 + 0.08, 1], [19.8, 2, -Math.PI / 2, 1], [-19.5, 22, Math.PI / 2, 0.9], [33, -24, 0.5, 1], [-36, 4, 1.2, 1]], true);
  addProps(grp, 'pillar0', [[16.5, -29, 0.4, 1], [-17, 3, 1, 1.1], [27, 24, 2, 1], [-31, -26, 0.3, 1]], true);
  addProps(grp, 'pillar1', [[18, -13, 2.2, 1], [-16.5, 33, 0.6, 1], [-17, -27, 1.4, 0.9], [30, -8, 0.2, 1]], true);
  addProps(grp, 'ironfence', [[-17.8, -8, Math.PI / 2, 1], [17.8, -20, Math.PI / 2, 1], [17.8, 20, Math.PI / 2, 1], [-17.8, 17, Math.PI / 2, 1]], true);
  // lamps along the field edges, each with a cold flame
  const lamps = [[-15.2, -22], [15.2, -24], [-15.2, -3], [15.2, 0], [-15.2, 16], [15.2, 20]];
  addProps(grp, 'lamppost', lamps.map(([x, z]) => [x, z, 0, 1]), true);
  for (const [x, z] of lamps) {
    const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x6fe6ff, blending: THREE.AdditiveBlending, depthWrite: false })); fl.position.set(x, 3.7, z); fl.scale.set(1.6, 1.6, 1); grp.add(fl);
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xe8fbff, blending: THREE.AdditiveBlending, depthWrite: false })); core.position.set(x, 3.7, z); core.scale.set(0.45, 0.55, 1); grp.add(core);
    const pl = new THREE.PointLight(0x6fe6ff, 10, 11, 2); pl.position.set(x, 3.6, z); grp.add(pl);
    pulses.push({ o: pl, base: 10, amp: 1.5, sp: 3 }, { o: fl, base: 1.6, amp: 0.15, sp: 3, sc: 1 });
  }
  // glowing veils in the portal arches
  const veilTex = canvasTex(64, 128, (g) => { const r = g.createLinearGradient(0, 0, 0, 128); r.addColorStop(0, 'rgba(120,240,255,.15)'); r.addColorStop(0.55, 'rgba(110,230,255,.75)'); r.addColorStop(1, 'rgba(200,255,255,.95)'); g.fillStyle = r; g.fillRect(0, 0, 64, 128); });
  for (const [x, z, ry, s] of PORTALS) {
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 6.8), new THREE.MeshBasicMaterial({ map: veilTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.85 }));
    veil.position.set(x, 3.95 * s, z); veil.rotation.y = ry; veil.scale.setScalar(s); grp.add(veil);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x4fd8ff, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.6 })); halo.position.set(x, 3.5 * s, z + 0.5); halo.scale.set(9 * s, 10 * s, 1); grp.add(halo);
    const pl = new THREE.PointLight(0x4fe3ff, 40, 20, 2); pl.position.set(x + Math.sin(ry) * 2, 3, z + Math.cos(ry) * 2); grp.add(pl);
    pulses.push({ o: pl, base: 40, amp: 6, sp: 1.3 }, { o: veil.material, base: 0.8, amp: 0.12, sp: 1.3, op: 1 });
  }
  // dead trees, graves and rubble on the flanks
  const trees = [[], [], []], graves = [[], [], []], rubble = [], rocks = [[], [], []];
  for (let i = 0; i < 600 && trees[0].length + trees[1].length + trees[2].length < 34; i++) {
    const x = (R() - .5) * 110, z = -70 + R() * 125; if (Math.abs(x) < 17 || nearCastle(x, z)) continue;
    trees[Math.floor(R() * 3)].push([x, z, R() * 6.3, 0.9 + R() * 0.7]);
  }
  for (const [x, z, k] of [[-15.2, 27, 2], [15.6, 31, 2], [-15.5, -21, 1], [15.4, -8, 0], [-15.3, 6, 0], [15.6, 18, 1]]) trees[k].push([x, z, R() * 6, 1.25 + R() * 0.3]);
  for (const [x, z, k] of [[-15.6, -11, 0], [15.9, -26, 1], [-15.8, 13, 2], [15.9, 25, 0]]) graves[k].push([x, z, (R() - .5) * 0.6, 0.8]);
  for (const [x, z] of [[-15, -16], [15.1, 4], [-14.9, 24], [14.8, -30], [-15.1, -30], [15, 14]]) rubble.push([x, z, R() * 6, 0.8]);
  for (let i = 0; i < 400 && graves[0].length + graves[1].length + graves[2].length < 16; i++) {
    const x = (R() - .5) * 70, z = -55 + R() * 100; if (clear(x, z) || Math.abs(x) < 18 || nearCastle(x, z)) continue;
    graves[Math.floor(R() * 3)].push([x, z, (R() - .5) * 0.6, 0.9 + R() * 0.3]);
  }
  for (let i = 0; i < 300 && rubble.length < 22; i++) { const x = (R() - .5) * 60, z = -50 + R() * 95; if (clear(x, z) || nearCastle(x, z)) continue; rubble.push([x, z, R() * 6, 0.7 + R() * 0.6]); }
  for (let i = 0; i < 300 && rocks[0].length + rocks[1].length + rocks[2].length < 14; i++) { const x = (R() - .5) * 90, z = -60 + R() * 110; if (Math.abs(x) < 19 || nearCastle(x, z)) continue; rocks[Math.floor(R() * 3)].push([x, z, R() * 6, 0.5 + R() * 0.5]); }
  trees.forEach((l, i) => addProps(grp, 'deadtree' + i, l, true)); graves.forEach((l, i) => addProps(grp, 'graves' + i, l, true));
  addProps(grp, 'rubble', rubble, true); rocks.forEach((l, i) => addProps(grp, 'rock' + i, l, true));
  // dark blotches and moss so the tiled stone does not repeat visibly
  const stain = canvasTex(1024, 1024, (g) => { const rnd = mulberry(404);
    for (let i = 0; i < 160; i++) { const x = rnd() * 1024, y = rnd() * 1024, r = 20 + rnd() * 110, gr = g.createRadialGradient(x, y, 0, x, y, r), a = 0.12 + rnd() * 0.3;
      const c = rnd() < 0.3 ? '28,40,30' : '6,8,14'; gr.addColorStop(0, 'rgba(' + c + ',' + a + ')'); gr.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
    const v = g.createRadialGradient(512, 512, 140, 512, 512, 560); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(4,6,12,.55)'); g.fillStyle = v; g.fillRect(0, 0, 1024, 1024); });
  const sm = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshBasicMaterial({ map: stain, transparent: true, depthWrite: false }));
  sm.rotation.x = -Math.PI / 2; sm.position.y = 0.01; sm.material.polygonOffset = true; sm.material.polygonOffsetFactor = -2; sm.material.polygonOffsetUnits = -2; sm.renderOrder = 0; grp.add(sm); // as wide as the ground: at 150 its dark edge ended in a bright band of bare stone
  // low drifting mist
  for (let i = 0; i < 14; i++) { const x = (R() - .5) * 70, z = -50 + R() * 90; if (clear(x, z)) continue;
    const ms = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x9fb4d8, transparent: true, opacity: 0.12, depthWrite: false })); ms.position.set(x, 1.2, z); ms.scale.set(18, 5, 1); grp.add(ms); }
}

function buildBattlefield(grp, R) {
  // enemy castle across the river, facing the field
  addProps(grp, 'gate', [[0, -41, 0, 1]], true);
  addProps(grp, 'wall', [-11.6, 11.6, -27.6, 27.6, -43.6, 43.6].map(x => [x, -41, 0, 1]), true);
  addProps(grp, 'tower', [-19.6, 19.6, -35.6, 35.6, -51.6, 51.6].map(x => [x, -41, 0, 1]), true);
  addProps(grp, 'bridge', [[Math.sin(-33 * 0.05) * 1.5, RIVER_Z(0), Math.PI / 2, 1]], true);
  addProps(grp, 'catapult', [[-19, -23, -2.2, 1.1], [18.5, -25, -0.9, 1.1], [28, -35.5, -1.3, 1]], true);
  addProps(grp, 'tent', [[-27, -50, 0.3, 1.3], [30, -52, 1, 1.1], [24, 34, 0.5, 1.3], [-24, 36, 1.2, 1.2]], true);
  addProps(grp, 'banner', [[-9, 28, 0, 1.2], [9, 28, 0, 1.2], [-15, 18, 0.2, 1], [15, 18, -0.2, 1]], true);
  addProps(grp, 'fence', [[-9, 36, 0, 1], [-9, 43, 0.1, 1], [9, 36, 0, 1], [9, 43, -0.1, 1], [20, -4, 1.5, 1], [-21, 6, 1.6, 1], [31, 10, 0.3, 1]], true);
  // pines and rocks on the flanks, kept off the roads, the river and the field
  const pines = [[], []], rocks = [[], [], []];
  for (let i = 0; i < 520 && pines[0].length + pines[1].length < 130; i++) {
    const x = (R() - .5) * 140, z = -70 + R() * 130;
    if (Math.abs(x) < 17 || onRoad(x, z) || Math.abs(z - RIVER_Z(x)) < 7 || (z < -36 && z > -49 && Math.abs(x) < 56)) continue;
    pines[R() < .5 ? 0 : 1].push([x, z, R() * 6.3, 0.8 + R() * 0.6]);
  }
  for (let i = 0; i < 400 && rocks[0].length + rocks[1].length + rocks[2].length < 46; i++) {
    const x = (R() - .5) * 120, z = -60 + R() * 110;
    if (Math.abs(x) < 14.5 || Math.abs(z - RIVER_Z(x)) < 5 || (z < -36 && z > -49 && Math.abs(x) < 56)) continue;
    rocks[Math.floor(R() * 3)].push([x, z, R() * 6.3, 0.6 + R() * 0.8]);
  }
  for (const [x, z] of [[-13, -28], [12, -36], [-7, -36.5], [8, -28]]) rocks[1].push([x, z, R() * 6, 0.9]); // river bank stones
  pines.forEach((l, i) => addProps(grp, 'pine' + i, l, true)); rocks.forEach((l, i) => addProps(grp, 'rock' + i, l, true));
  // gently moving water sheen over the painted river
  const pts = []; for (let x = -74; x <= 74; x += 2) pts.push(new THREE.Vector3(x, 0.02, RIVER_Z(x)));
  const curve = new THREE.CatmullRomCurve3(pts), sheenGeo = new THREE.TubeGeometry(curve, 120, 3, 4, false); sheenGeo.scale(1, 0.01, 1);
  const sheen = new THREE.Mesh(sheenGeo, new THREE.MeshBasicMaterial({ map: waterTex, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  sheen.userData.keep = true; grp.add(sheen);
}
const waterTex = canvasTex(64, 256, (g) => { for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(200,230,255,' + (0.15 + Math.random() * 0.3) + ')'; g.fillRect(Math.random() * 64, Math.random() * 256, 2 + Math.random() * 3, 10 + Math.random() * 30); } });
waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping; waterTex.repeat.set(1, 30);

// ---------- grid cells (prep) ----------
function cellTex(rgb) { return canvasTex(128, 128, (g) => { g.strokeStyle = 'rgba(' + rgb + ',0.9)'; g.lineWidth = 5; g.shadowColor = 'rgba(' + rgb + ',1)'; g.shadowBlur = 10; g.beginPath(); g.roundRect(10, 10, 108, 108, 16); g.stroke(); g.fillStyle = 'rgba(' + rgb + ',0.10)'; g.fill(); }); }
const cellMats = { blue: new THREE.MeshBasicMaterial({ map: cellTex('120,175,255'), transparent: true, depthWrite: false, opacity: 0.45 }), red: new THREE.MeshBasicMaterial({ map: cellTex('255,90,70'), transparent: true, depthWrite: false, opacity: 0.32 }), gold: new THREE.MeshBasicMaterial({ map: cellTex('255,210,90'), transparent: true, depthWrite: false }) };
const cellGeo = new THREE.PlaneGeometry(CW / 20 * 0.94, CH / 20 * 0.94); cellGeo.rotateX(-Math.PI / 2);
const cells = { p: [], e: [] };
const armyFit = { L: 0, tz: 0, key: '' };
function armyFitStep() { // solve once per screen layout on a scratch camera: the whole 7x7 grid fits between the power badge and the reserve panel
  const top = Math.max($('armyTop').getBoundingClientRect().bottom, $('top').getBoundingClientRect().bottom) + 10, bot = $('armyPanel').getBoundingClientRect().top - 10;
  const key = W + 'x' + H + ':' + Math.round(top) + ':' + Math.round(bot); if (key === armyFit.key || bot - top < 80) return; armyFit.key = key;
  const cam = camera.clone(), el = THREE.MathUtils.degToRad(74), v = new THREE.Vector3();
  const scr = (X, Z) => { v.set(X, 0, Z).project(cam); return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H }; };
  const measure = (L, tz) => { cam.position.set(0, Math.sin(el) * L, tz + Math.cos(el) * L); cam.lookAt(0, 0, tz); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const a = scr(toX(GX), toZ(PY)), b = scr(toX(GX + COLS * CW), toZ(PY + ROWS * CH)), c = scr(toX(GX), toZ(PY + ROWS * CH)); return { mid: (a.y + b.y) / 2, ratio: Math.max((b.y - a.y) / (bot - top), (b.x - c.x) / (W - 20)) }; };
  let L = camL * 0.66, tz = toZ(PY + ROWS * CH / 2);
  for (let k = 0; k < 30; k++) {
    const m = measure(L, tz); L *= Math.pow(m.ratio, 0.9);
    const m0 = measure(L, tz), m1 = measure(L, tz + 0.5), d = (m1.mid - m0.mid) / 0.5;
    if (Math.abs(d) > 1e-3) tz -= (m0.mid - (top + bot) / 2) / d;
  }
  armyFit.L = L; armyFit.tz = tz;
}
const heroCells = HERO_SQ.map(q => { const m = new THREE.Mesh(cellGeo, cellMats.gold); m.position.set(toX(q.x), 0.02, toZ(q.y)); m.renderOrder = 1; scene.add(m); return m; });
for (const side of ['p', 'e']) for (let i = 0; i < NCELL; i++) { const c = cellCenter(i, side === 'e'), m = new THREE.Mesh(cellGeo, side === 'p' ? cellMats.blue : cellMats.red); m.position.set(toX(c.x), 0.02, toZ(c.y)); m.renderOrder = 1; scene.add(m); cells[side].push(m); }
