'use strict'; // part of the game script: the js/*.js files run in order and share one scope (see index.html)
// ---------- camera ----------
let W = 1, H = 1;
const camTarget = new THREE.Vector3(0, 0, 0), CAM_EL = THREE.MathUtils.degToRad(47); // one angle for prep and battle (tuned live on a phone)
let camEl = CAM_EL;   // prep camera angle: the battle's 47 deg (fitCamera only picks the distance and aim)
let camL = 60;
// find the closest camera (fixed elevation) that fits the whole field between the top HUD + chest bar and the bottom bar
const PADZ = toZ(HERO_SQ[0].y), FIT_PTS = [[-13.4, 0, -25.2], [13.4, 0, -25.2], [-13.4, 0, 21.6], [13.4, 0, 21.6], [-12, 2.6, -24], [12, 2.6, -24], [-6, 0, PADZ + 1.9], [6, 0, PADZ + 1.9], [-3.75, 4.2, PADZ], [3.75, 4.2, PADZ]];
// the free band between the HUD pieces, measured on the real page: every visible bar in the top half pushes the band down,
// every one in the bottom half pushes it up (notches, safe areas, run bars and the boss meter all differ by mode and phone)
const BAND_IDS = ['top', 'bottom', 'campBtn', 'bhud', 'raidBar', 'skills', 'wbHud'];
function fitBand() {
  let top = 0, bot = H, any = false;
  for (const id of BAND_IDS) {
    const el = $(id); if (!el || el.offsetParent === null && getComputedStyle(el).position !== 'fixed') continue;
    const r = el.getBoundingClientRect(); if (r.height <= 0 || r.width <= 0 || r.bottom <= 0 || r.top >= H) continue; any = true;
    if ((r.top + r.bottom) / 2 < H / 2) top = Math.max(top, r.bottom); else bot = Math.min(bot, r.top);
  }
  if (!any) { top = 128; bot = H - 104; }
  if (state === 'battle' && $('bhud').getBoundingClientRect().height > 0) top = Math.max(top, $('bhud').getBoundingClientRect().bottom + 50); // the boss meter is drawn on the canvas under it
  top += 12; bot -= 12;
  return { topPx: Math.min(top, H * 0.32), botPx: Math.min(H - bot, H * 0.32) };
}
let fitKey = '';
function refit() { const b = fitBand(), k = W + 'x' + H + ':' + Math.round(b.topPx) + ':' + Math.round(b.botPx); if (k === fitKey) return; fitKey = k; fitCamera(b); }
// camera math for a camera at (tx, L sin el, tz + L cos el) looking at (tx, 0, tz): screen position of a world point
const camF = () => H / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
function projPt(X, Y, Z, L, el, tz, tx, f) { const s = Math.sin(el), c = Math.cos(el), d = L - c * (Z - tz) - s * Y; return d <= 1 ? null : [W / 2 + f * (X - tx) / d, H / 2 + f * (s * (Z - tz) - c * Y) / d]; }
function fitsBand(pts, L, el, tz, tx, band, f) {
  for (const q of pts) { const p = projPt(q[0], q[1], q[2], L, el, tz, tx, f), px = q[3] || 0; if (!p || p[0] < 4 + px || p[0] > W - 4 - px || p[1] < band.topPx || p[1] > H - band.botPx) return false; }
  return true;
}
// prep: the closest camera that shows both grids and the hero pads between the bars. 56 deg reads the soldiers' faces and torsos;
// tall phones may go steeper (to 70) when that shows the board bigger
function fitCamera(band) {
  band = band || fitBand(); const f = camF(); let best = null;
  for (const el of [CAM_EL]) { // the same angle and lens as the battle; only the distance and aim change
    const deg = 56;
    for (let tz = -8; tz <= 14; tz += 0.5) {
      let lo = 20, hi = 300;
      for (let it = 0; it < 22; it++) { const L = (lo + hi) / 2; if (fitsBand(FIT_PTS, L, el, tz, 0, band, f)) hi = L; else lo = L; }
      if (!fitsBand(FIT_PTS, hi, el, tz, 0, band, f)) continue;
      const score = -hi - (deg - 56) * 0.6; // closer is better; a small bias keeps 56 deg
      if (!best || score > best.score) best = { score, L: hi * 1.01, tz, el };
    }
  }
  if (best) { camL = best.L; camTarget.z = best.tz; camEl = best.el; }
}
function resize() {
  W = innerWidth; H = innerHeight; renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
  const fx = $('fx'); fx.width = W * Math.min(devicePixelRatio, 2); fx.height = H * Math.min(devicePixelRatio, 2);
}
const onResize = () => { if (innerWidth === W && innerHeight === H) return; resize(); refit(); if (scene.fog) scene.fog.density = LIGHT_FOG; };
addEventListener('resize', onResize); if (window.visualViewport) visualViewport.addEventListener('resize', onResize);
addEventListener('orientationchange', () => { for (const ms of [120, 400, 900]) setTimeout(onResize, ms); }); // some phones and WebViews report the new size late
resize(); fitCamera();
const camCur = { L: null, el: CAM_EL, tz: 0, tx: 0 };
// battle camera: it starts exactly where prep left it (same angle, distance and aim, so nothing jumps at the start) and only
// ever closes in: as the armies meet and thin out it zooms toward the fight, never farther out than the prep shot.
// Fit: every living body inside the free band; aim: the middle of the two armies' median squads, eased in as the camera closes.
// Worked out 10 times a second, eased every frame on real time (so x2 and x3 do not shake it).
const BATTLE_EL = CAM_EL, camGoal = { at: -1, L: 0, tz: 0, tx: 0 };
const bodyTop = u => u.isHero ? 4.4 : u.t === 'boss' ? (u.wb && u.skin === 'wb_yeti' ? 11 : 8) : u.t === 'golem' ? 3.6 : u.t === 'cavalry' ? 2.8 : 2.3;
function battleGoal(band) {
  if (B.time < 3) return { L: camL, tz: camTarget.z, tx: 0 }; // the opening seconds keep the prep shot: the armies march in first
  const f = camF(), el = BATTLE_EL, sides = [[[], []], [[], []]], pts = [];
  for (const u of B.units) {
    if (u.dead) continue; const X = toX(u.x), Z = toZ(u.y), r = u.isHero ? 1 : u.t === 'boss' ? 3 : 0.9;
    if (!u.isHero) { sides[u.team][0].push(X); sides[u.team][1].push(Z); }
    pts.push([X - r, 0, Z + 1.4], [X + r, 0, Z + 1.4], [X, bodyTop(u), Z - 0.8]);
  }
  if (!pts.length) return null;
  for (const u of B.units) if (!u.dead && u.isHero && !sides[u.team][0].length) { sides[u.team][0].push(toX(u.x)); sides[u.team][1].push(toZ(u.y)); }
  const med = a => { const b = a.slice().sort((p, q) => p - q); return b[b.length >> 1]; }, cen = sides.filter(sd => sd[0].length).map(sd => [med(sd[0]), med(sd[1])]);
  const fx = cen.reduce((a, c) => a + c[0], 0) / cen.length, fz = cen.reduce((a, c) => a + c[1], 0) / cen.length;
  const yWant = band.topPx + 0.55 * (H - band.botPx - band.topPx), v = (yWant - H / 2) / f, s = Math.sin(el), c = Math.cos(el);
  const L0 = camL, z0 = camTarget.z, lo0 = L0 * 0.82; // closes in at most 18% (was 45%: too tight on phones)
  const at = L => { const k = THREE.MathUtils.clamp((L0 - L) / (L0 - lo0), 0, 1); return { tz: z0 + (fz - v * L / (s + c * v) - z0) * k, tx: THREE.MathUtils.clamp(fx * 0.35, -3, 3) * k }; };
  let lo = lo0, hi = L0;
  if (!fitsBand(pts, lo, el, at(lo).tz, at(lo).tx, band, f)) { for (let it = 0; it < 14; it++) { const L = (lo + hi) / 2, p = at(L); if (fitsBand(pts, L, el, p.tz, p.tx, band, f)) hi = L; else lo = L; } lo = hi; }
  const p = at(lo); return { L: lo, tz: p.tz, tx: p.tx };
}
function placeCamera(t, dt) {
  if (state === 'title') {
    const az = t * 0.08, el = THREE.MathUtils.degToRad(30), L = Math.max(camL * 0.75, 40);
    camera.position.set(Math.sin(az) * Math.cos(el) * L, Math.sin(el) * L, camTarget.z + Math.cos(az) * Math.cos(el) * L); camera.lookAt(0, 2, camTarget.z); camCur.L = null; updateShafts(t); return;
  }
  let L = camL, el = camEl, tz = camTarget.z, tx = 0, tau = 0.4, tauIn = 0.4;
  if ((state === 'battle' || state === 'result') && B) {
    if (state === 'battle' && !paused && (t - camGoal.at > 0.1 || camGoal.at < 0 || t < camGoal.at)) { const g = battleGoal(fitBand()); camGoal.at = t; if (g) Object.assign(camGoal, g); } // results hold the last shot
    if (camGoal.L) { L = camGoal.L; tz = camGoal.tz; tx = camGoal.tx; } el = BATTLE_EL; tau = 1.2; tauIn = 1.6; // slow and steady: the camera drifts in with the fight, it never snaps
  } else { camGoal.at = -1; camGoal.L = 0; if (state === 'prep' && armyView) { armyFitStep(); L = armyFit.L; el = THREE.MathUtils.degToRad(74); tz = armyFit.tz; } }
  if (camCur.L == null) Object.assign(camCur, { L, el, tz, tx });
  const rd = Math.min(0.1, dt || 0.016), ease = tt => 1 - Math.exp(-rd / tt);
  camCur.L += (L - camCur.L) * ease(L > camCur.L ? 0.14 : tauIn); // pull out fast (nobody leaves the screen), close in slowly
  camCur.el += (el - camCur.el) * ease(0.45); camCur.tz += (tz - camCur.tz) * ease(tau); camCur.tx += (tx - camCur.tx) * ease(tau);
  camera.position.set(camCur.tx, Math.sin(camCur.el) * camCur.L, camCur.tz + Math.cos(camCur.el) * camCur.L);
  if (shake > 0 && S.meta?.settings?.shake !== false) { const k = shake * shake * 0.35, tt = performance.now() / 1000 * 30; camera.position.add(_v.set(k * Math.sin(tt * 1.7), k * Math.sin(tt * 2.3) * 0.7, 0)); } // trauma^2 and summed sines: light hits barely move, heavy ones punch, no per-frame buzz
  if (camPunch > 0) { camera.position.lerp(punchAt, camPunch * 0.05); camPunch = Math.max(0, camPunch - (dt || 0.016) * 5); }
  camera.lookAt(camCur.tx, 0, camCur.tz); updateShafts(t);
}

// ---------- overlay: HP bars, badges, damage numbers ----------
const fx = $('fx'), g2 = fx.getContext('2d'), LVC = ['#d9dde6', '#8fdc6a', '#4fb8ff', '#b27bff', '#ffb43d', '#ff6060', '#ffd84a', '#ff5fe0', '#5fffd0', '#ffffff'];
function toScreen(X, Y, Z) { _v.set(X, Y, Z).project(camera); return { x: (_v.x + 1) / 2 * W, y: (1 - _v.y) / 2 * H, ok: _v.z < 1 }; }
// star ranks: a gold ring from 5 stars, an orange ring from 15, a white ring and a crown at the cap (25); a padlock on locked squads
function rankMarks(x, y, R1, l, lk) { const rk = l >= MAXLV ? 3 : l >= 15 ? 2 : l >= 5 ? 1 : 0;
  if (rk) { g2.lineWidth = rk === 3 ? 2.2 : 1.6; g2.strokeStyle = rk === 1 ? '#ffd34d' : rk === 2 ? '#ff8a1f' : '#ffffff'; g2.beginPath(); g2.arc(x, y, R1 + 2.4, 0, 7); g2.stroke();
    if (rk === 3) { const c = y - R1 - 4.5; g2.fillStyle = '#ffd34d'; g2.beginPath(); g2.moveTo(x - 5, c + 3); g2.lineTo(x - 5, c - 2); g2.lineTo(x - 2.5, c + 0.5); g2.lineTo(x, c - 3.5); g2.lineTo(x + 2.5, c + 0.5); g2.lineTo(x + 5, c - 2); g2.lineTo(x + 5, c + 3); g2.closePath(); g2.fill(); g2.lineWidth = 0.8; g2.strokeStyle = '#000a'; g2.stroke(); } }
  if (lk) { const lx = x - R1 - 6, ly = y + 2; g2.lineWidth = 1.6; g2.strokeStyle = '#ffd34d'; g2.beginPath(); g2.arc(lx, ly - 2.5, 2.4, Math.PI, 0); g2.stroke(); g2.fillStyle = '#ffd34d'; g2.fillRect(lx - 3.5, ly - 2.5, 7, 5.5); g2.fillStyle = '#3a2a08'; g2.fillRect(lx - 0.6, ly - 1, 1.2, 2.4); }
}
function starBadge(X, Z, l, h, big, sq) {
  const p = toScreen(X, h || 2.2, Z); if (!p.ok) return; const R1 = big ? 7.2 : 6.5, R2 = big ? 4 : 3.6;   // about 30% smaller than before: 40 squads made the board a field of stars; the number stays readable
  g2.fillStyle = 'rgba(0,0,0,.55)'; g2.beginPath(); g2.arc(p.x, p.y + 2, R1 * 0.78, 0, 7); g2.fill();
  rankMarks(p.x, p.y, R1, l, sq && isLocked(sq));
  g2.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? R2 : R1; g2.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); } g2.closePath();
  g2.fillStyle = STAR_COL[l - 1] || '#6a7cff'; g2.fill(); g2.lineWidth = 1.2; g2.strokeStyle = 'rgba(255,255,255,.85)'; g2.stroke();
  g2.fillStyle = '#fff'; g2.font = (big ? '900 9px' : '900 8px') + ' Georgia,serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.lineWidth = 2; g2.strokeStyle = 'rgba(0,0,0,.6)'; g2.strokeText(l, p.x, p.y + 1); g2.fillText(l, p.x, p.y + 1);
}
function badge(X, Z, l, h, sq) {
  if (armyView && state === 'prep') return starBadge(X, Z, l, 0, false, sq);
  return starBadge(X + 1.55, Z + 1.2, l, h || 0.1, true, sq); // cell corner: on top of the squad it hid a 1-star squad (only a few soldiers)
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
  rankMarks(sx - R1 * 0.6, sy + R1 * 0.6, R1, g.l, !abyssRun && isLocked(g));
  g2.fillStyle = '#fff'; g2.font = '900 ' + Math.round(R1 * 0.95) + 'px Georgia,serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.lineWidth = 2.4; g2.strokeStyle = 'rgba(0,0,0,.7)'; g2.strokeText(g.l, sx - R1 * 0.6, sy + R1 * 0.6 + 1); g2.fillText(g.l, sx - R1 * 0.6, sy + R1 * 0.6 + 1);
}
// ---- threat preview: for 2.4 s when a new campaign enemy appears (or the plan label is tapped), arrows run from its dangerous squads
// to the cells of yours they will hit first, and those cells glow red. Reinforcements carry '+0:06', bodyguards a shield.
let threatE = null, threatT = -9;
function threatCells() { const th = (THEMES[E.theme] || {}).threat, out = [];
  E.forEach((g, i) => { if (!g || g.t === 'boss') return; const c = i % COLS, m = MELEE(g.t);
    const hit = g.bg || (th === 'flank' && m && (c <= 1 || c >= 5)) || (th === 'left' && m && c <= 2) || (th === 'right' && m && c >= 4) || (th === 'center' && m && c >= 2 && c <= 4)
      || (th === 'ranged' && (g.t === 'archer' || g.t === 'xbow')) || (th === 'bomber' && g.t === 'bomber') || (th === 'reinf' && g.rf); if (hit) out.push(i); });
  return out.slice(0, 8); }
function drawThreat() {
  if (!E || abyssRun || hornMode || armyView) return; if (E !== threatE) { threatE = E; threatT = now(); }
  E.forEach((g, i) => { if (!g || !(g.rf || g.bg)) return; const c = cellCenter(i, true), p = toScreen(toX(c.x) - 1.4, 0.2, toZ(c.y) + 1.1); if (!p.ok) return; // standing marks
    g2.font = '900 10px Georgia,serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.lineWidth = 3; g2.strokeStyle = 'rgba(0,0,0,.85)'; const s = g.rf ? '+0:06' : '🛡'; g2.strokeText(s, p.x, p.y); g2.fillStyle = g.rf ? '#ff9a7a' : '#9fd0ff'; g2.fillText(s, p.x, p.y); });
  const k = (now() - threatT) / 2.4; if (k < 0 || k > 1 || !E.theme || E.theme === 'mix' || E.theme === 'light') { if (!(E.some(g => g && g.bg) && k >= 0 && k <= 1)) return; }
  const a = Math.sin(Math.min(1, k * 1.4) * Math.PI) * 0.9 + 0.1, tgt = new Set();
  for (const i of threatCells()) { const c = i % COLS, from = cellCenter(i, true), to = cellCenter(c + COLS, false), p = toScreen(toX(from.x), 0.4, toZ(from.y)), q0 = toScreen(toX(to.x), 0.4, toZ(to.y)); if (!p.ok || !q0.ok) continue;
    tgt.add(c + COLS); const q = { x: p.x + (q0.x - p.x) * Math.min(1, k * 1.6), y: p.y + (q0.y - p.y) * Math.min(1, k * 1.6) }, an = Math.atan2(q.y - p.y, q.x - p.x);
    g2.globalAlpha = a; g2.strokeStyle = '#ff4a3a'; g2.lineWidth = 4; g2.beginPath(); g2.moveTo(p.x, p.y); g2.lineTo(q.x, q.y); g2.stroke();
    g2.fillStyle = '#ff4a3a'; g2.beginPath(); g2.moveTo(q.x + Math.cos(an) * 9, q.y + Math.sin(an) * 9); g2.lineTo(q.x + Math.cos(an + 2.5) * 9, q.y + Math.sin(an + 2.5) * 9); g2.lineTo(q.x + Math.cos(an - 2.5) * 9, q.y + Math.sin(an - 2.5) * 9); g2.closePath(); g2.fill(); }
  for (const i of tgt) { const c = cellCenter(i, false), hx = CW * 0.45, hy = CH * 0.45, pts = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([dx, dy]) => toScreen(toX(c.x + dx), 0.05, toZ(c.y + dy)));
    if (pts.some(p => !p.ok)) continue; g2.globalAlpha = a * 0.45 * (0.6 + 0.4 * Math.sin(now() * 12)); g2.fillStyle = '#ff3a2a'; g2.beginPath(); pts.forEach((p, n) => n ? g2.lineTo(p.x, p.y) : g2.moveTo(p.x, p.y)); g2.closePath(); g2.fill(); }
  g2.globalAlpha = 1;
}
// ---- cavalry lanes. laneArrow: from p to q on screen; good = green (the charge helps you), bad = red, none = yellow. The end mark says it
// without the colour too: a cross = blocked, a ring round the target = through, an open dot = nothing to reach.
function laneArrow(p, q, kind, good, label) {
  const c = good === null ? '#ffd23a' : good ? '#4ce06a' : '#ff4a3a', an = Math.atan2(q.y - p.y, q.x - p.x), a = 0.75 + 0.25 * Math.sin(now() * 8);
  g2.globalAlpha = a; g2.lineCap = 'round'; g2.setLineDash([12, 8]); g2.lineDashOffset = -now() * 40; g2.strokeStyle = 'rgba(0,0,0,.6)'; g2.lineWidth = 8; g2.beginPath(); g2.moveTo(p.x, p.y); g2.lineTo(q.x, q.y); g2.stroke();
  g2.strokeStyle = c; g2.lineWidth = 4.5; g2.stroke(); g2.setLineDash([]); g2.fillStyle = c;
  if (kind === 'block') { const s = 11; for (const [u, v] of [[1, 1], [1, -1]]) { g2.beginPath(); g2.moveTo(q.x - s * u, q.y - s * v); g2.lineTo(q.x + s * u, q.y + s * v); g2.lineWidth = 7; g2.strokeStyle = 'rgba(0,0,0,.8)'; g2.stroke(); g2.lineWidth = 4; g2.strokeStyle = c; g2.stroke(); } }
  else if (kind === 'through') { g2.lineWidth = 3; g2.strokeStyle = 'rgba(0,0,0,.8)'; g2.beginPath(); g2.moveTo(q.x + Math.cos(an) * 14, q.y + Math.sin(an) * 14); g2.lineTo(q.x + Math.cos(an + 2.5) * 14, q.y + Math.sin(an + 2.5) * 14); g2.lineTo(q.x + Math.cos(an - 2.5) * 14, q.y + Math.sin(an - 2.5) * 14); g2.closePath(); g2.fill(); g2.stroke();
    g2.beginPath(); g2.arc(q.x, q.y, 20, 0, 6.283); g2.lineWidth = 3; g2.strokeStyle = c; g2.stroke(); }
  else { g2.beginPath(); g2.arc(q.x, q.y, 9, 0, 6.283); g2.lineWidth = 6; g2.strokeStyle = 'rgba(0,0,0,.8)'; g2.stroke(); g2.lineWidth = 3.5; g2.strokeStyle = c; g2.stroke(); }
  g2.font = '900 12px Georgia,serif'; g2.textAlign = 'center'; g2.textBaseline = 'bottom'; g2.lineWidth = 3.5; g2.strokeStyle = 'rgba(0,0,0,.85)';
  g2.strokeText(label, q.x, q.y - 22); g2.fillStyle = c; g2.fillText(label, q.x, q.y - 22); g2.globalAlpha = 1; g2.lineCap = 'butt';
}
const LANE_LABEL = { through: 'BREAKTHROUGH', block: 'BLOCKED', none: 'NO TARGET' };
function myLane(x, y, col) { // your cavalry standing (or held) at world x, y in column col: same chargeLane() as the battle (js/battle.js)
  const L = chargeLane(col, E, true), to = L.i >= 0 ? cellCenter(L.i, true) : { x: GX + col * CW + CW / 2, y: EY + CH / 2 }, p = toScreen(toX(x), 0.6, toZ(y)), q = toScreen(toX(to.x), 0.6, toZ(to.y));
  if (p.ok && q.ok) laneArrow(p, q, L.kind, L.kind === 'through' ? true : L.kind === 'block' ? false : null, LANE_LABEL[L.kind]);
}
function foeLane(i) { // an enemy cavalry squad at enemy cell i against your grid: red = it breaks into your army, green = your pikes stop it
  const col = i % COLS, L = chargeLane(col, S.grid, false), from = cellCenter(i, true), to = L.i >= 0 ? cellCenter(L.i, false) : { x: GX + col * CW + CW / 2, y: PY + ROWS * CH - CH / 2 };
  const p = toScreen(toX(from.x), 0.6, toZ(from.y)), q = toScreen(toX(to.x), 0.6, toZ(to.y)); if (!p.ok || !q.ok) return;
  laneArrow(p, q, L.kind, L.kind === 'block' ? true : L.kind === 'through' ? false : null, L.kind === 'through' ? 'BREAKS IN' : L.kind === 'block' ? 'BLOCKED' : 'NO TARGET');
}
function drawChargeLane() { // while a cavalry squad is held: its lane from the column under the finger
  const g = drag && drag.i != null ? S.grid[drag.i] : null; if (!g || g.t !== 'cavalry' || !E) return;
  myLane(drag.x, drag.y, Math.max(0, Math.min(COLS - 1, Math.floor((drag.x - GX) / CW))));
}
function drawOverlay() {
  const k = fx.width / W; g2.setTransform(k, 0, 0, k, 0, 0); g2.clearRect(0, 0, W, H);
  if (state === 'title') return;
  if (state === 'prep') {
    if (!armyView) E.forEach((g, i) => { if (g && g.t !== 'boss') { const c = cellCenter(i, true); badge(toX(c.x), toZ(c.y), g.l); } });
    if (armyView) S.grid.forEach((g, i) => { if (g && !(drag && drag.i === i)) armyCard(i, g); });
    else S.grid.forEach((g, i) => { if (g && !(drag && drag.i === i)) { const c = cellCenter(i, false); badge(toX(c.x), toZ(c.y), g.l, 0, abyssRun ? null : g); } });
    drawThreat(); drawChargeLane(); drawCavLesson(); drawTutHand();
    g2.textAlign = 'center'; g2.textBaseline = 'middle';
    equipped().forEach((k, i) => { const hq = drag && drag.hero === k ? drag : heroXY(k), p = toScreen(toX(hq.x), 5.4, toZ(hq.y)); if (!p.ok) return; g2.font = '900 13px Georgia,serif'; g2.lineWidth = 4; g2.strokeStyle = 'rgba(0,0,0,.85)'; const s = 'Lv ' + S.heroes[k].l, x = Math.max(22, Math.min(W - 22, p.x)); g2.strokeText(s, x, p.y); g2.fillStyle = '#ffe08a'; g2.fillText(s, x, p.y); });
    if (heroCap() < 2 && !armyView) { const q = HERO_SQ[1], p = toScreen(toX(q.x), 0.3, toZ(q.y)); if (p.ok) { g2.font = '900 11px Georgia,serif'; g2.lineWidth = 3; g2.strokeStyle = 'rgba(0,0,0,.85)'; const x = Math.max(28, Math.min(W - 28, p.x)); for (const [s, dy] of [['LOCKED', -7], ['Lv ' + HERO_SLOT2_LV, 7]]) { g2.strokeText(s, x, p.y + dy); g2.fillStyle = '#ffb0a0'; g2.fillText(s, x, p.y + dy); } } }
  } else if (B && false) { // no bars, level numbers or hero names over the units in battle: they hid the soldiers (the boss keeps its big bar at the top)
    for (const u of B.units) {
      if (u.dead) continue; if (!u.isHero && u.t !== 'boss' && u.hp >= u.maxhp) continue; // a squad at full health shows no bar: forty bars hid the fight
      const p = toScreen(toX(u.x), u.t === 'boss' ? 6.4 : u.isHero ? 6.2 : u.t === 'golem' ? 4.8 : (u.t === 'guard' ? 3.9 : 3.6), toZ(u.y)); if (!p.ok) continue;
      if (u.t === 'boss') continue; // the warlord's health is the big bar at the top
      if (u.isHero) { // name plate + a thicker gold bar with a frame
        const w = 70; g2.textAlign = 'center'; g2.textBaseline = 'bottom'; g2.font = '900 12px Georgia,serif'; g2.lineWidth = 3.5; g2.strokeStyle = 'rgba(0,0,0,.85)';
        const nm = HEROES[u.heroKey].name, hw = g2.measureText(nm).width / 2 + 4, nx = Math.max(hw, Math.min(W - hw, p.x)); // keep the name on screen when the hero stands at the edge
        if (B.time < 2.5) { g2.strokeText(nm, nx, p.y - 3); g2.fillStyle = '#ffe08a'; g2.fillText(nm, nx, p.y - 3); } // the name shows as the battle opens, then only the gold bar
        g2.fillStyle = 'rgba(0,0,0,.8)'; g2.fillRect(p.x - w / 2 - 2, p.y - 1, w + 4, 9); g2.fillStyle = '#ffc23a'; g2.fillRect(p.x - w / 2, p.y + 1, w * Math.max(0, u.hp / u.maxhp), 5);
        g2.strokeStyle = '#ffe08a'; g2.lineWidth = 1; g2.strokeRect(p.x - w / 2 - 1.5, p.y - 0.5, w + 3, 8); continue;
      }
      const w = u.t === 'golem' ? 36 : 24; g2.fillStyle = 'rgba(0,0,0,.7)'; g2.fillRect(p.x - w / 2 - 1, p.y - 1, w + 2, 6);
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
