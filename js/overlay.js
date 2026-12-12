'use strict'; // part of the game script: the js/*.js files run in order and share one scope (see index.html)
// ---------- camera ----------
let W = 1, H = 1;
const camTarget = new THREE.Vector3(0, 0, 0), CAM_EL = THREE.MathUtils.degToRad(60);
let camEl = CAM_EL;   // prep camera angle: 60 deg, steeper on tall phones (fitCamera)
let camL = 60;
// find the closest camera (fixed elevation) that fits the whole field between the top HUD + chest bar and the bottom bar
const HQZ = (PY + 3.5 * CH - 600) / 20; // hero squares row
const FIT_PTS = [[-13.4, 0, -26.4], [13.4, 0, -26.4], [-13.4, 0, 22], [13.4, 0, 22], [-12, 3.2, -25], [12, 3.2, -25], [-17, 0, HQZ], [17, 0, HQZ], [-15.5, 4.5, HQZ], [15.5, 4.5, HQZ]];
// the free band between the bars, measured on the real page: notches, safe areas, landscape phones and tablets all differ
function fitBand() {
  const tb = $('top').getBoundingClientRect(), bb = $('bottom').getBoundingClientRect(), port = W <= H * 1.05;
  const top = tb.height > 0 ? tb.bottom + (port ? 74 : 12) : 128;            // portrait: room for the CAMP button and level line under the bar
  const bot = bb.height > 0 ? Math.max(40, H - bb.top - 8) : 104;
  return { topPx: Math.min(top, H * 0.3), botPx: Math.min(bot, H * 0.3) };
}
let fitKey = '';
function refit() { const b = fitBand(), k = W + 'x' + H + ':' + Math.round(b.topPx) + ':' + Math.round(b.botPx); if (k === fitKey) return; fitKey = k; fitCamera(b); }
function fitCamera(band) {
  const { topPx, botPx } = band || fitBand(), c = new THREE.PerspectiveCamera(camera.fov, W / H, 0.5, 400), v = new THREE.Vector3();
  const place = (el, L, tz) => { c.position.set(0, Math.sin(el) * L, tz + Math.cos(el) * L); c.lookAt(0, 0, tz); c.updateMatrixWorld(); c.updateProjectionMatrix(); };
  const box = () => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const q of FIT_PTS) { v.set(q[0], q[1], q[2]).project(c); const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return { x0, x1, y0, y1, ok: x0 >= 4 && x1 <= W - 4 && y0 >= topPx && y1 <= H - botPx }; };
  // tall phones: the field fits the width first and left a dark gap above the buttons. A steeper camera (up to 72 deg)
  // shows the field less foreshortened, so it also fills the height. Pick the angle that shows the field biggest.
  let best = null;
  for (let deg = 60; deg <= 72; deg += 2) {
    const el = THREE.MathUtils.degToRad(deg);
    for (let tz = -10; tz <= 12; tz += 0.5) {
      let lo = 20, hi = 260;
      for (let it = 0; it < 22; it++) { const L = (lo + hi) / 2; place(el, L, tz); if (box().ok) hi = L; else lo = L; }
      place(el, hi * 1.01, tz); const b = box(); if (!b.ok) continue;
      const area = (b.x1 - b.x0) * (b.y1 - b.y0) - (deg - 60) * 40;   // a small bias keeps 60 deg where it already fills the screen
      if (!best || area > best.area + 1) best = { area, L: hi * 1.01, tz, el, bottom: b.y1 };
    }
  }
  camL = best.L; camTarget.z = best.tz; camEl = best.el;
}
function resize() {
  W = innerWidth; H = innerHeight; renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
  const fx = $('fx'); fx.width = W * Math.min(devicePixelRatio, 2); fx.height = H * Math.min(devicePixelRatio, 2);
}
const onResize = () => { if (innerWidth === W && innerHeight === H) return; resize(); refit(); if (scene.fog) scene.fog.density = Math.min(ARENA ? A_FOG : 0.014, 0.55 / camL); };
addEventListener('resize', onResize); if (window.visualViewport) visualViewport.addEventListener('resize', onResize);
addEventListener('orientationchange', () => { for (const ms of [120, 400, 900]) setTimeout(onResize, ms); }); // some phones and WebViews report the new size late
resize(); fitCamera();
const camCur = { L: null, el: CAM_EL, tz: 0, tx: 0 };
function placeCamera(t, dt) {
  if (state === 'title') {
    const az = t * 0.08, el = THREE.MathUtils.degToRad(30), L = Math.max(camL * 0.75, 40);
    camera.position.set(Math.sin(az) * Math.cos(el) * L, Math.sin(el) * L, camTarget.z + Math.cos(az) * Math.cos(el) * L); camera.lookAt(0, 2, camTarget.z); camCur.L = null; updateShafts(t); return;
  }
  let L = camL, el = camEl, tz = camTarget.z, tx = 0;
  if ((state === 'battle' || state === 'result') && B) { // battle cam: lower, closer, follows the clash
    let sx = 0, sz = 0, n = 0; for (const u of B.units) if (!u.dead) { sx += toX(u.x); sz += toZ(u.y); n++; }
    if (n) { tz = THREE.MathUtils.clamp(sz / n, -12, 14); tx = THREE.MathUtils.clamp(sx / n * 0.5, -4, 4); }
    L = camL * 0.8; el = THREE.MathUtils.degToRad(42); tz -= 4;
    // narrow phones: the closer battle cam cut off heroes standing beside the board. Back off just enough that every living unit stays inside the width.
    const th = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect * 0.9, ce = Math.cos(el);
    for (const u of B.units) if (!u.dead) L = Math.max(L, (Math.abs(toX(u.x) - tx) + (u.isHero ? 4 : 1.5)) / th + ce * (toZ(u.y) - tz)); // + body and name-plate room
  } else if (state === 'prep' && armyView) { armyFitStep(); L = armyFit.L; el = THREE.MathUtils.degToRad(74); tz = armyFit.tz; }
  if (camCur.L == null) Object.assign(camCur, { L, el, tz, tx });
  const k = Math.min(1, (dt || 0.016) * 2.4);
  camCur.L += (L - camCur.L) * k; camCur.el += (el - camCur.el) * k; camCur.tz += (tz - camCur.tz) * k; camCur.tx += (tx - camCur.tx) * k;
  camera.position.set(camCur.tx, Math.sin(camCur.el) * camCur.L, camCur.tz + Math.cos(camCur.el) * camCur.L);
  if (shake > 0 && S.meta?.settings?.shake !== false) { const k = shake * shake * 0.6, tt = performance.now() / 1000 * 30; camera.position.add(_v.set(k * Math.sin(tt * 1.7), k * Math.sin(tt * 2.3) * 0.7, 0)); } // trauma^2 and summed sines: light hits barely move, heavy ones punch, no per-frame buzz
  if (camPunch > 0) { camera.position.lerp(punchAt, camPunch * 0.1); camPunch = Math.max(0, camPunch - (dt || 0.016) * 3.5); }
  camera.lookAt(camCur.tx, 0, camCur.tz); updateShafts(t);
}

// ---------- overlay: HP bars, badges, damage numbers ----------
const fx = $('fx'), g2 = fx.getContext('2d'), LVC = ['#d9dde6', '#8fdc6a', '#4fb8ff', '#b27bff', '#ffb43d', '#ff6060', '#ffd84a', '#ff5fe0', '#5fffd0', '#ffffff'];
function toScreen(X, Y, Z) { _v.set(X, Y, Z).project(camera); return { x: (_v.x + 1) / 2 * W, y: (1 - _v.y) / 2 * H, ok: _v.z < 1 }; }
function starBadge(X, Z, l, h, big) {
  const p = toScreen(X, h || 2.2, Z); if (!p.ok) return; const R1 = big ? 9 : 7.5, R2 = big ? 5 : 4.2;   // about 30% smaller than before: 40 squads made the board a field of stars; the number stays readable
  g2.fillStyle = 'rgba(0,0,0,.55)'; g2.beginPath(); g2.arc(p.x, p.y + 2, R1 * 0.78, 0, 7); g2.fill();
  g2.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? R2 : R1; g2.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); } g2.closePath();
  g2.fillStyle = STAR_COL[l - 1] || '#6a7cff'; g2.fill(); g2.lineWidth = 1.2; g2.strokeStyle = 'rgba(255,255,255,.85)'; g2.stroke();
  g2.fillStyle = '#fff'; g2.font = (big ? '900 10px' : '900 8px') + ' Georgia,serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.lineWidth = 2; g2.strokeStyle = 'rgba(0,0,0,.6)'; g2.strokeText(l, p.x, p.y + 1); g2.fillText(l, p.x, p.y + 1);
}
function badge(X, Z, l, h) {
  if (armyView && state === 'prep') return starBadge(X, Z, l);
  return starBadge(X + 1.45, Z + 1.05, l, h || 0.25, true); // cell corner: on top of the squad it hid a 1-star squad (only a few soldiers)
  const p = toScreen(X + 1.5, h || 1.6, Z); if (!p.ok) return; const r = 9, c = LVC[(l - 1) % LVC.length];
  g2.fillStyle = '#120f1a'; g2.beginPath(); g2.moveTo(p.x - r, p.y - r); g2.lineTo(p.x + r, p.y - r); g2.lineTo(p.x + r, p.y + r * 0.3); g2.lineTo(p.x, p.y + r * 1.2); g2.lineTo(p.x - r, p.y + r * 0.3); g2.closePath(); g2.fill();
  g2.strokeStyle = c; g2.lineWidth = 2; g2.stroke(); g2.fillStyle = c; g2.font = '900 12px Georgia,serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText(l, p.x, p.y - 0.5);
}
const CARD_IMG = {}; // card art drawn on the squares in the army view
const cardImg = t => { let im = CARD_IMG[t]; if (!im) { im = CARD_IMG[t] = new Image(); im.src = ICONS[t]; } return im; };
const RAR_COL = { common: '#8a93a8', rare: '#3f8fe8', epic: '#a05cff', legend: '#ffb43d' };
function armyCard(i, g) {
  const c = cellCenter(i, false), hx = CW * 0.43, hy = CH * 0.43;
  const q = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([dx, dy]) => toScreen(toX(c.x + dx), 0.03, toZ(c.y + dy)));
  if (q.some(p => !p.ok)) return; const im = cardImg(g.t);
  const x0 = Math.min(q[0].x, q[3].x), x1 = Math.max(q[1].x, q[2].x), y0 = q[0].y, y1 = q[3].y, w = x1 - x0, h = y1 - y0, r = Math.min(w, h) * 0.1;
  const path = () => { g2.beginPath(); g2.moveTo(q[0].x + r, q[0].y); g2.lineTo(q[1].x - r, q[1].y); g2.quadraticCurveTo(q[1].x, q[1].y, q[1].x, q[1].y + r); g2.lineTo(q[2].x, q[2].y - r); g2.quadraticCurveTo(q[2].x, q[2].y, q[2].x - r, q[2].y);
    g2.lineTo(q[3].x + r, q[3].y); g2.quadraticCurveTo(q[3].x, q[3].y, q[3].x, q[3].y - r); g2.lineTo(q[0].x, q[0].y + r); g2.quadraticCurveTo(q[0].x, q[0].y, q[0].x + r, q[0].y); g2.closePath(); };
  g2.save(); path(); g2.fillStyle = '#1b1712'; g2.fill(); g2.clip();
  if (im.complete && im.naturalWidth) { const sc = Math.max(w / im.naturalWidth, h / im.naturalHeight), dw = im.naturalWidth * sc, dh = im.naturalHeight * sc; g2.drawImage(im, x0 + (w - dw) / 2, y0 - (dh - h) * 0.15, dw, dh); }
  const gr = g2.createLinearGradient(0, y1 - h * 0.35, 0, y1); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.45)'); g2.fillStyle = gr; g2.fillRect(x0, y0, w, h);
  g2.restore(); path(); g2.lineWidth = Math.max(2, w * 0.035); g2.strokeStyle = RAR_COL[TYPES[g.t].rar] || '#8a93a8'; g2.stroke();
  const sx = q[1].x - w * 0.05, sy = q[1].y + h * 0.05, R1 = Math.min(w, h) * 0.17, R2 = R1 * 0.56; // star badge inside the corner
  g2.beginPath(); for (let k = 0; k < 10; k++) { const an = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? R2 : R1; g2.lineTo(sx - R1 * 0.6 + Math.cos(an) * rr, sy + R1 * 0.6 + Math.sin(an) * rr); } g2.closePath();
  g2.fillStyle = STAR_COL[g.l - 1] || '#6a7cff'; g2.fill(); g2.lineWidth = 1.2; g2.strokeStyle = '#fff'; g2.stroke();
  g2.fillStyle = '#fff'; g2.font = '900 ' + Math.round(R1 * 0.95) + 'px Georgia,serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.lineWidth = 2.4; g2.strokeStyle = 'rgba(0,0,0,.7)'; g2.strokeText(g.l, sx - R1 * 0.6, sy + R1 * 0.6 + 1); g2.fillText(g.l, sx - R1 * 0.6, sy + R1 * 0.6 + 1);
}
function drawOverlay() {
  const k = fx.width / W; g2.setTransform(k, 0, 0, k, 0, 0); g2.clearRect(0, 0, W, H);
  if (state === 'title') return;
  if (state === 'prep') {
    if (!armyView) E.forEach((g, i) => { if (g && g.t !== 'boss') { const c = cellCenter(i, true); badge(toX(c.x), toZ(c.y), g.l); } });
    if (armyView) S.grid.forEach((g, i) => { if (g && !(drag && drag.i === i)) armyCard(i, g); });
    else S.grid.forEach((g, i) => { if (g && !(drag && drag.i === i)) { const c = cellCenter(i, false); badge(toX(c.x), toZ(c.y), g.l); } });
    drawTutHand();
    g2.textAlign = 'center'; g2.textBaseline = 'middle';
    equipped().forEach((k, i) => { const hq = drag && drag.hero === k ? drag : heroXY(k), p = toScreen(toX(hq.x), 5.4, toZ(hq.y)); if (!p.ok) return; g2.font = '900 13px Georgia,serif'; g2.lineWidth = 4; g2.strokeStyle = 'rgba(0,0,0,.85)'; const s = 'Lv ' + S.heroes[k].l, x = Math.max(22, Math.min(W - 22, p.x)); g2.strokeText(s, x, p.y); g2.fillStyle = '#ffe08a'; g2.fillText(s, x, p.y); });
    if (heroCap() < 2 && !armyView) { const q = HERO_SQ[1], p = toScreen(toX(q.x), 0.3, toZ(q.y)); if (p.ok) { g2.font = '900 11px Georgia,serif'; g2.lineWidth = 3; g2.strokeStyle = 'rgba(0,0,0,.85)'; const x = Math.max(28, Math.min(W - 28, p.x)); for (const [s, dy] of [['LOCKED', -7], ['Lv ' + HERO_SLOT2_LV, 7]]) { g2.strokeText(s, x, p.y + dy); g2.fillStyle = '#ffb0a0'; g2.fillText(s, x, p.y + dy); } } }
  } else if (B) {
    for (const u of B.units) {
      if (u.dead) continue; const p = toScreen(toX(u.x), u.t === 'boss' ? 6.4 : u.isHero ? 5.6 : u.t === 'golem' ? 4.4 : (u.t === 'guard' ? 3.2 : 2.9), toZ(u.y)); if (!p.ok) continue;
      if (u.t === 'boss') continue; // the warlord's health is the big bar at the top
      if (u.isHero) { // name plate + a thicker gold bar with a frame
        const w = 70; g2.textAlign = 'center'; g2.textBaseline = 'bottom'; g2.font = '900 12px Georgia,serif'; g2.lineWidth = 3.5; g2.strokeStyle = 'rgba(0,0,0,.85)';
        const nm = HEROES[u.heroKey].name, hw = g2.measureText(nm).width / 2 + 4, nx = Math.max(hw, Math.min(W - hw, p.x)); // keep the name on screen when the hero stands at the edge
        g2.strokeText(nm, nx, p.y - 3); g2.fillStyle = '#ffe08a'; g2.fillText(nm, nx, p.y - 3);
        g2.fillStyle = 'rgba(0,0,0,.8)'; g2.fillRect(p.x - w / 2 - 2, p.y - 1, w + 4, 9); g2.fillStyle = '#ffc23a'; g2.fillRect(p.x - w / 2, p.y + 1, w * Math.max(0, u.hp / u.maxhp), 5);
        g2.strokeStyle = '#ffe08a'; g2.lineWidth = 1; g2.strokeRect(p.x - w / 2 - 1.5, p.y - 0.5, w + 3, 8); continue;
      }
      const w = u.t === 'golem' ? 44 : 30; g2.fillStyle = 'rgba(0,0,0,.7)'; g2.fillRect(p.x - w / 2 - 1, p.y - 1, w + 2, 6);
      g2.fillStyle = u.isHero ? '#ffd24a' : u.team === 0 ? '#5fd36e' : '#ef4f4f'; g2.fillRect(p.x - w / 2, p.y, w * Math.max(0, u.hp / u.maxhp), 4);
      if (u.l > 1 && u.t !== 'boss') { g2.fillStyle = LVC[(u.l - 1) % LVC.length]; g2.font = '900 10px Georgia,serif'; g2.textAlign = 'right'; g2.fillText(u.l, p.x - w / 2 - 3, p.y + 3); }
    }
  }
  if (B && state === 'battle') { const bo = B.units.find(u => u.t === 'boss' && !u.dead); if (bo) { // warlord bar
    const wb = bo.wb && B.wboss ? wbBar() : null, lab = wb ? B.wboss.b.name.toUpperCase() : '☠ WARLORD';
    const hb = $('bhud').getBoundingClientRect(), bw = Math.min(300, W - 60), bx = W / 2 - bw / 2, by = hb.bottom + 26, k2 = wb ? Math.min(1, wb.k) : Math.max(0, bo.hp / bo.maxhp);
    g2.textAlign = 'center'; g2.textBaseline = 'bottom'; g2.font = '900 14px Georgia,serif'; g2.lineWidth = 4; g2.strokeStyle = 'rgba(0,0,0,.9)'; g2.strokeText(lab, W / 2, by - 3); g2.fillStyle = wb ? B.wboss.b.c : '#ff8a6a'; g2.fillText(lab, W / 2, by - 3);
    g2.fillStyle = 'rgba(10,4,4,.85)'; g2.fillRect(bx - 3, by - 1, bw + 6, 16); g2.fillStyle = '#5a1410'; g2.fillRect(bx, by + 2, bw, 10);
    const gr = g2.createLinearGradient(0, by, 0, by + 12); gr.addColorStop(0, '#ff6a4a'); gr.addColorStop(1, '#a81e14'); g2.fillStyle = gr; g2.fillRect(bx, by + 2, bw * k2, 10);
    g2.strokeStyle = '#d0605a'; g2.lineWidth = 1.5; g2.strokeRect(bx - 2.5, by - 0.5, bw + 5, 15);
    g2.textBaseline = 'middle'; g2.font = '800 10px system-ui,sans-serif'; g2.fillStyle = '#fff'; g2.fillText(wb ? wb.txt : Math.round(k2 * 100) + '%', W / 2, by + 7.5); } }
  g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.font = '800 15px system-ui,Segoe UI,sans-serif'; g2.lineJoin = 'round';
  for (const tx of texts) { const p = toScreen(toX(tx.x), tx.h, toZ(tx.y)); if (!p.ok) continue; g2.globalAlpha = Math.min(1, tx.life * 2); g2.lineWidth = 4; g2.strokeStyle = 'rgba(0,0,0,.8)'; g2.strokeText(tx.txt, p.x, p.y); g2.fillStyle = tx.c; g2.fillText(tx.txt, p.x, p.y); }
  g2.globalAlpha = 1;
}

// ---------- shop icons rendered from the 3D models ----------
function makeSoldierGroup(t, team) {
  const grp = new THREE.Group();
  for (const pt of PARTS[t]) {
    const mat = partMaterial(pt); if (pt.color === 'team') mat.color.copy(TEAM[team]); if (pt.color === 'armor') mat.color.set(COL.steel);
    const m = new THREE.Mesh(pt.geo, mat); m.applyMatrix4(pt.local); grp.add(m);
  }
  return grp;
}
function renderIcons() {
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(160, 140); r.toneMapping = THREE.ACESFilmicToneMapping;
  const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xc8d4ff, 0x302820, 2)); const d = new THREE.DirectionalLight(0xffffff, 3); d.position.set(2, 3, 4); sc.add(d);
  const cam = new THREE.PerspectiveCamera(30, 160 / 140, 0.1, 20); const icons = {};
  for (const t of [...UNITS, ...HKEYS.map(k => 'h_' + k)]) {
    const g = makeSoldierGroup(t, 0); g.rotation.y = 0.5; sc.add(g);
    const h = t === 'pike' || t === 'cavalry' || t === 'frost' || t.startsWith('h_') ? 1.6 : t === 'golem' ? 1.45 : 1.15; cam.position.set(0, h * 0.62, h * 1.75 + 0.35); cam.lookAt(0, h * 0.5, 0);
    r.render(sc, cam); icons[t] = r.domElement.toDataURL(); sc.remove(g);
  }
  r.dispose(); return icons;
}
