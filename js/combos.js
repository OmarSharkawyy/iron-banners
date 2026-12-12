'use strict'; // part of the game script: the js/*.js files run in order and share one scope (see index.html)
// ---- hero combos: two heroes fighting together add a third effect to their skills ----
// Tide + Storm is the first one (wet enemies, see comboWait in battle.js); the five below ride on the skills each hero already has.
const COMBOS = [
  { k: ['storm', 'tide'], ic: '💧⚡', name: 'TIDE + STORM', txt: 'Tidal Lash makes enemies wet for 3 s. Chain Lightning deals +50% damage to wet enemies and jumps once more for each one (up to 10). With AUTO SKILLS on, Stormcaller waits for the splash, then strikes.' },
  { k: ['ember', 'tide'], ic: '💧🔥', name: 'STEAM BLAST', txt: 'A Meteor landing on wet enemies bursts into steam: they take +50% damage and are blinded for 3 s (half their attacks miss).' },
  { k: ['ember', 'warden'], ic: '🔥🛡', name: 'FLAME GUARD', txt: 'Call to Arms pikemen land in burning armour and scorch every enemy beside them each second.' },
  { k: ['dawn', 'warden'], ic: '☀🛡', name: 'GOLDEN AEGIS', txt: 'Radiant Mend and Call to Arms give a golden shield that soaks 25% of health for 5 s.' },
  { k: ['ember', 'storm'], ic: '🔥⚡', name: 'STARFALL', txt: 'Every Meteor calls three lightning bolts down on the enemies around it.' },
  { k: ['dawn', 'tide'], ic: '💧☀', name: 'HEALING TIDE', txt: 'Tidal Lash sends a wave that heals the whole army for 12% and pushes the enemy line back.' }
];
const pairOn = (a, b, eq) => (eq || equipped()).includes(a) && (eq || equipped()).includes(b);
const activeCombos = () => { const eq = equipped(); return COMBOS.filter(c => pairOn(c.k[0], c.k[1], eq)); };
const comboLine = k => { const p = COMBOS.filter(c => c.k.includes(k)).map(c => HEROES[c.k[0] === k ? c.k[1] : c.k[0]].name.split(' ').pop() + ' (' + c.name.toLowerCase() + ')');
  return p.length ? 'Combos with ' + p.join(', ') : ''; };
const comboNote = () => activeCombos().map(c => `<div class="hcombo">${c.ic} COMBO ACTIVE: <b>${c.name}</b><small>${c.txt}</small></div>`).join('');
// a fighting hero of that kind (combos need both heroes alive on the field)
const liveHero = k => B && B.heroes.some(h => h.key === k && !h.unit.dead);
const heroUnit = k => { const h = B && B.heroes.find(o => o.key === k && !o.unit.dead); return h ? h.unit : null; };
function comboBanner(name, c) { texts.push({ x: 270, y: 560, h: 5, txt: name, life: 1.4, c }); screenFlash(c); }
function goldShield(v) { v.shield = v.maxhp * 0.25; v.shieldT = 5; ring(v.x, v.y, v.isHero ? 34 : 28, 0xffd86a); }

// runs at the end of castSkill, after the hero's own skill went off
function comboCast(key, u) {
  if (key === 'warden') {
    const fresh = B.units.filter(s => s.summoned && !s.cmb); fresh.forEach(s => s.cmb = 1);
    if (liveHero('ember')) { for (const s of fresh) { s.fireAura = 1; pillar(s.x, s.y, 0xff7a2a, 2, 1); burst(s.x, s.y, [0xffcf6b, 0xff5a1a], 20, 3); } comboBanner('FLAME GUARD', '#ff8a3a'); }
    if (liveHero('dawn')) { fresh.forEach(goldShield); comboBanner('GOLDEN AEGIS', '#ffd86a'); }
  } else if (key === 'dawn' && liveHero('warden')) {
    for (const v of B.units) if (!v.dead && v.team === 0) goldShield(v);
    comboBanner('GOLDEN AEGIS', '#ffd86a');
  } else if (key === 'tide' && liveHero('dawn')) {
    const L = B.lashes[B.lashes.length - 1]; if (!L) return;
    (B.zaps || (B.zaps = [])).push({ t: LASH_CH + LASH_UN + 0.1, fn: () => {
      for (const v of B.units) if (!v.dead && v.team === 0) { const hv = Math.min(v.maxhp - v.hp, v.maxhp * 0.12); v.hp += hv; stat(u).heal += hv; u.s.heal += hv; burst(v.x, v.y, [0x9fe8ff, 0xfff0a0], 6, 0.8, 1.2, -2); }
      for (const v of enemiesOf(0)) if (Math.hypot(v.x - L.ex, v.y - L.ey) < 170 && v.t !== 'boss') { v.y = Math.max(95, v.y - 38); v.vx = v.vy = 0; }
      ring(L.ex, L.ey, 170, 0x7fe8ff); ring(L.ex, L.ey, 110, 0xfff0a0); burst(L.ex, L.ey, WATER, 60, 6, 1.2); addShake(0.35); sfx('heal');
      comboBanner('HEALING TIDE', '#7fe8ff'); } });
  }
}
// runs when a Meteor lands
function comboMeteor(m) {
  if (liveHero('tide')) {
    let n = 0; for (const v of enemiesOf(0)) if (v.wetT > 0 && Math.hypot(v.x - m.x, v.y - m.y) < 100 + v.r) { damage(v, m.dmg * 0.5, m.src); v.blindT = 3; v.wetT = 0; n++;
      burst(v.x, v.y, [0xffffff, 0xe8f4ff, 0xcfd8e0], 18, 2.5, 1.6, -3); }
    if (n) { burst(m.x, m.y, [0xffffff, 0xdfe8f0], 80, 5, 2, -4); ring(m.x, m.y, 120, 0xffffff); comboBanner('STEAM BLAST', '#e8f4ff'); }
  }
  const st = heroUnit('storm');
  if (st) {
    const near = enemiesOf(0).filter(v => Math.hypot(v.x - m.x, v.y - m.y) < 240).sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y)).slice(0, 3);
    near.forEach((v, i) => B.zaps.push({ t: 0.15 + i * 0.12, fn: () => { if (v.dead) return; lightning(null, v, BOLT_ULT); damage(v, st.dmg * 1.4, st); addShake(0.25); if (!i) sfx('thunder'); } }));
    if (near.length) comboBanner('STARFALL', '#c8a8ff');
  }
}
// per unit, every battle step: blindness, golden shields, burning armour, burning (Abyss fire boons)
function unitTick(u, dt) {
  if (u.blindT) u.blindT = Math.max(0, u.blindT - dt);
  if (u.shieldT) { u.shieldT -= dt; if (u.shieldT <= 0) { u.shieldT = 0; u.shield = 0; } }
  if (u.fireAura) { u.auraT = (u.auraT || 0) - dt; if (u.auraT <= 0) { u.auraT = 1; let any = false;
    for (const v of B.units) if (!v.dead && v.team !== u.team && Math.hypot(v.x - u.x, v.y - u.y) < u.r + v.r + 30) { damage(v, u.dmg * 0.35, u, true); any = true; }
    if (any) burst(u.x, u.y, [0xffcf6b, 0xff5a1a, 0xff8a3a], 10, 2.2, 0.6, -2); } }
  if (u.burnT > 0) { u.burnT -= dt; damage(u, u.burnD * dt, u.burnSrc, true);
    if (Math.random() < dt * 8 && pData.length < PMAX - 80) pData.push({ x: toX(u.x + (Math.random() - .5) * u.r), y: 0.6 + Math.random(), z: toZ(u.y + (Math.random() - .5) * u.r), vx: 0, vy: 2.5, vz: 0, g: -2, life: 0.5, c: new THREE.Color(Math.random() < 0.5 ? 0xff8a3a : 0xffcf6b) }); }
}
