'use strict'; // part of the game script: the js/*.js files run in order and share one scope (see index.html)
// ---- Commander skill: Arrow Rain ----
// The player's own call, apart from the heroes: an energy bar fills during the fight; when it is full, tap the button,
// then tap the field where the arrows should fall (three volleys). Auto battle casts it on the thickest enemy group by itself.
const CMD_LV = 10, CMD_FILL = 16, CMD_R = 85; // opens at level 10 (always in the Abyss); full in 16 s of battle
const cmdOn = () => S.level >= CMD_LV || !!abyssRun;
let cmdAim = false;
function cmdButton() { // added to the hero skill bar when a battle starts
  if (!B || !B.cmd) return;
  $('skills').insertAdjacentHTML('beforeend', `<div class="sk cmd" id="cmdSk" title="Arrow Rain"><img src="assets/cards/archer.webp" alt=""><div class="cdv"></div><span class="cdt"></span></div>`);
  $('cmdSk').addEventListener('pointerdown', e => { e.stopPropagation(); if (!B || !B.cmd || B.result) return;
    if (B.cmd.e < 1) { toast('Arrow Rain is still charging'); return; }
    cmdAim = !cmdAim; $('cmdSk').classList.toggle('aim', cmdAim); $('cmdAim').style.display = cmdAim ? 'block' : 'none'; buzz(20); });
}
$('skills').insertAdjacentHTML('afterend', `<div id="cmdAim">Tap the field to call the arrows</div>`);
canvas.addEventListener('pointerdown', e => {
  if (!cmdAim || state !== 'battle' || !B || !B.cmd) return; const w = pickWorld(e); if (!w) return;
  e.stopPropagation(); arrowRain(w.x, w.y);
});
function arrowRain(x, y) {
  cmdAim = false; $('cmdAim').style.display = 'none'; const el = $('cmdSk'); if (el) el.classList.remove('aim');
  B.cmd.e = 0; MT('skill');
  decal(x, y, CMD_R, 0xffe0a0, 1.6); groundRune(x, y, CMD_R / 20, 0xffe0a0, 1.6, 1.2);
  texts.push({ x, y, h: 4, txt: 'ARROW RAIN', life: 1.2, c: '#ffe0a0' });
  for (let k = 0; k < 3; k++) (B.zaps || (B.zaps = [])).push({ t: 0.25 + k * 0.35, fn: () => {
    for (let i = 0; i < 26 && pData.length < PMAX - 40; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * CMD_R; // arrows streak down from the sky
      pData.push({ x: toX(x + Math.cos(a) * r), y: 9 + Math.random() * 4, z: toZ(y + Math.sin(a) * r), vx: 0, vy: -26, vz: 0, g: 0, life: 0.38, c: new THREE.Color(Math.random() < 0.5 ? 0xfff0c0 : 0xc8a070) }); }
    B.zaps.push({ t: 0.3, fn: () => {
      let hit = 0; for (const v of B.units) if (!v.dead && v.team === 1 && Math.hypot(v.x - x, v.y - y) < CMD_R + v.r && ++hit) damage(v, v.wb ? wbState().unit * 0.025 : v.maxhp * (v.t === 'boss' ? 0.025 : 0.07), null);
      B.rainMax = Math.max(B.rainMax || 0, hit); ring(x, y, CMD_R, 0xffe0a0); burst(x, y, [0xc8a070, 0x8a7050, 0xfff0c0], 26, CMD_R / 20, 0.5, -0.5); addShake(0.12); sfx('bow'); } });
  } });
}
function cmdTick(dt) {
  if (!B.cmd || B.result) return;
  B.cmd.e = Math.min(1, B.cmd.e + dt / CMD_FILL);
  if (B.cmd.e >= 1 && autoRun && !cmdAim) { // auto battle: on the thickest group (a player already aiming keeps the call)
    const foes = enemiesOf(0); let best = null, bc = 0; for (const v of foes) { const c = foes.filter(w => Math.hypot(w.x - v.x, w.y - v.y) < CMD_R).length; if (c > bc) { bc = c; best = v; } }
    if (best) arrowRain(best.x, best.y);
  }
  const el = $('cmdSk'); if (!el) return; const f = 1 - B.cmd.e;
  el.classList.toggle('ready', f <= 0 && !cmdAim);
  el.children[1].style.background = f > 0 ? `conic-gradient(rgba(0,0,0,.72) ${f * 360}deg, transparent 0)` : 'none';
  el.children[2].textContent = f > 0 ? Math.round(B.cmd.e * 100) + '%' : '';
}
