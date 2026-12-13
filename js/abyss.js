'use strict'; // part of the game script: the js/*.js files run in order and share one scope (see index.html)
// ---- The Abyss: a roguelike run, apart from the campaign and the War Horn ----
// A fresh army of five level-1 squads and one hero picked from three. 15 waves; after each one you keep one boon out of three.
// Boons stack into builds (fire, storm, the dead). Waves pay marks (✦) to hire squads between fights. Losing ends the run;
// the army and boons are gone, and the waves you cleared pay gold and gems (full rewards for the first 3 runs of the day).
const ABYSS_LV = 20, ABYSS_N = 15, ABYSS_FULL = 3, ABYSS_MI = 5;
// abyssRun (the run being played, else null) and abyssW live in data.js: equipped() and heroCap() read them from the start
function abyssState() { const a = S.abyss || (S.abyss = { day: '', runs: 0, best: 0 }); if (a.day !== localDay()) { a.day = localDay(); a.runs = 0; } return a; }
// a run left open when the game closed: its army sits in S.grid; give the player their own army back (the run waits for CONTINUE)
for (const r of [S.abyss && S.abyss.run, S.endless && S.endless.run]) if (r && r.home) { r.grid = S.grid; r.bench = S.bench; S.grid = r.home.grid; S.bench = r.home.bench; r.home = null; }
const runMap = () => (abyssRun || B).endless ? ENDLESS_MI : ABYSS_MI;

const BOONS = {
  drill:   { r: 'c', ic: '⚔', name: 'Drill', txt: '+15% attack speed for every squad and hero.' },
  iron:    { r: 'c', ic: '🛡', name: 'Iron Ranks', txt: '+25% health for every squad and hero.' },
  edge:    { r: 'c', ic: '🗡', name: 'Whetstone', txt: '+20% damage for every squad and hero.' },
  loot:    { r: 'c', ic: '✦', name: 'Plunder', txt: '+50% marks from every wave you clear.' },
  levy:    { r: 'c', ic: '➕', name: 'Levy', txt: 'Two free squads join now, one level above the shop.' },
  volley:  { r: 'e', ic: '🏹', name: 'Volley', txt: 'Archers and crossbows shoot a second shot at another enemy.' },
  fire:    { r: 'e', ic: '🔥', tag: 'fire', name: 'Fire Arrows', txt: 'Ranged hits set enemies burning: 60% of the hit again over 3 s.' },
  thunder: { r: 'e', ic: '⚡', tag: 'storm', name: 'Thunder Strike', txt: 'Every 6th hit of your army calls lightning that jumps to 2 more enemies.' },
  leech:   { r: 'e', ic: '🩸', name: 'Bloodthirst', txt: 'Your squads heal 12% of the damage they deal.' },
  raise:   { r: 'e', ic: '💀', tag: 'dead', name: 'Raise Dead', txt: '1 in 4 fallen enemy squads rises to fight for you at half health.' },
  pyre:    { r: 'l', ic: '🔥', tag: 'fire', need: 'fire', name: 'Pyre', txt: 'Burning enemies explode when they fall and set fire to everyone around them.' },
  storm:   { r: 'l', ic: '⚡', tag: 'storm', need: 'thunder', name: 'Storm Lord', txt: 'Your lightning jumps to 4 more enemies, and every bolt takes 0.5 s off your heroes\' skills.' },
  harvest: { r: 'l', ic: '💀', tag: 'dead', need: 'raise', name: 'Soul Harvest', txt: 'Every squad that rises heals your whole army for 6%.' },
  undying: { r: 'l', ic: '💀', tag: 'dead', name: 'Undying', txt: 'Each of your squads rises once at half health when it falls.' },
  meteor:  { r: 'l', ic: '☄', tag: 'fire', name: 'Meteor Rain', txt: 'A skill beside your heroes: once a battle, tap it and meteors crash on the thickest enemy groups.' }
};
const RAR = { c: ['Common', '#7fd86a'], e: ['Epic', '#c07aff'], l: ['Legendary', '#ffa53a'] };
const TAGS = { fire: '🔥 Fire', storm: '⚡ Storm', dead: '💀 Dead' };
const has = id => abyssRun && abyssRun.boons[id] || 0;
const abyssLvl = w => 3 + w * 3;                     // which enemy types show up (genEnemy unlocks them by level)
const abyssPts = (r, w) => r.base * 1.6 * Math.pow(1.3, w - 1) * (w % 5 === 0 ? 1.1 : 1);
const abyssCost = r => 4 + (r.bought || 0);          // each squad hired in a run costs one mark more
const abyssShopLv = w => Math.min(MAXLV - 2, 1 + Math.floor((w - 1) / 3));
const abyssHeroLv = k => Math.max(1, Math.min(S.heroes[k] ? S.heroes[k].l : 1, 1 + Math.floor((abyssRun.wave - 1) / 2))); // heroes grow with the run, never past your own
const abyssTypes = () => Object.keys(TYPES).filter(t => t !== 'boss' && !t.startsWith('h_') && unlocked(t) && TYPES[t].pts);

// ---- markup (built once, next to the War Horn's) ----
$('hornModal').insertAdjacentHTML('afterend', `<div class="modal" id="abModal"><div class="panel hpanel ab-panel"><div class="ribbon ab-rib">THE ABYSS</div><div id="abBody"></div></div></div>`);
$('raidBar').insertAdjacentHTML('afterend', `<div id="abBar"><span class="ab-ic">🌀</span><div><b id="abBarT">THE ABYSS</b><small id="abBarS"></small></div><button id="abBuy"></button><button id="abLeave">LEAVE</button></div>`);
$('abLeave').addEventListener('click', () => abyssPause(true));
$('abBuy').addEventListener('click', abyssBuy);
const abClose = () => { $('abModal').style.display = 'none'; };
const toTable = () => { if (window.Meta && window.Meta.showLobby) window.Meta.showLobby(); };

// the other modes and the army screen work on the player's own army: step out of the run first (it stays saved)
for (const f of ['openHorn', 'openFusion', 'openArmy']) { const o = window[f]; if (o) window[f] = (...a) => { if (abyssRun) abyssPause(); return o(...a); }; }

function abyssEnter(r) { // the run's army takes the field; the player's own waits in r.home
  r.home = { grid: S.grid, bench: S.bench }; S.grid = r.grid; S.bench = r.bench || []; abyssRun = r; raidW = 0; hornMode = false;
}
function abyssPause(toLobby, quiet) { // back to the camp; the run stays saved and CONTINUE picks it up
  if (!abyssRun || state === 'battle') return; const r = abyssRun;
  r.grid = S.grid; r.bench = S.bench; S.grid = r.home.grid; S.bench = r.home.bench; r.home = null; abyssRun = null; abyssW = 0;
  E = genEnemy(S.level); abClose(); save(); refreshUI(); if (!quiet && !toLobby) mapCard('CAMPAIGN', 'Level ' + S.level + ' · ' + MAPS[mapIdx(S.level)].name, 'Back to your campaign');
  if (toLobby && window.Meta && window.Meta.showLobby) window.Meta.showLobby();
}
function openAbyss() {
  if (state === 'battle') return;
  if (S.level < ABYSS_LV) { toast('The Abyss opens at level ' + ABYSS_LV); return; }
  const a = abyssState(), r = a.run, left = Math.max(0, ABYSS_FULL - a.runs); runRibbon('THE ABYSS');
  $('abBody').innerHTML = `<div class="ab-art"><b>THE ABYSS</b><small>A new army, one hero, fifteen waves. Pick a boon after every win and build something wild.</small></div>
    <div class="ab-stats"><span>Best <b>${a.best ? 'wave ' + a.best : '—'}</b></span><span>Full rewards <b>${left}/${ABYSS_FULL}</b> today</span></div>
    <p class="ab-note">Everything resets when the run ends. Waves cleared pay gold${left ? '' : ' (a quarter after 3 runs a day)'}.</p>
    ${r ? `<div class="ab-run">Run in progress: <b>wave ${r.wave}/${ABYSS_N}</b> · ${Object.keys(r.boons).length} boons</div><button class="gold" id="abGo">CONTINUE</button><button class="gold red" id="abQuit">ABANDON RUN</button>`
        : `<button class="gold" id="abGo">START A RUN</button>`}
    <button class="gold red" id="abX">CLOSE</button>`;
  $('abGo').onclick = () => r ? abyssResume(r) : pickHero();
  if ($('abQuit')) $('abQuit').onclick = () => askYes('Abandon this run? Its waves still pay.', () => { abyssEnter(r); endRun(false, true); }, 'ABANDON');
  $('abX').onclick = () => { abClose(); toTable(); };
  $('abModal').style.display = 'flex';
}
window.openAbyss = openAbyss;
function pickHero() {
  const ks = HKEYS.slice().sort(() => Math.random() - 0.5).slice(0, 3);
  $('abBody').innerHTML = `<p class="ab-h">Choose your hero</p><div class="ab-cards">${ks.map(k => `<button class="ab-card ab-hero" data-k="${k}"><img src="assets/heroes/${k}.webp" alt=""><b>${HEROES[k].name}</b><small>${HEROES[k].skill.name}</small></button>`).join('')}</div>
    <p class="ab-note">Any hero can be picked here, even one you have not unlocked. At wave 10 a second hero joins, and with it a combo.</p>`;
  for (const b of $('abBody').querySelectorAll('[data-k]')) b.onclick = () => startRun(b.dataset.k);
}
function startRun(k) {
  const r = { wave: 1, heroes: [k], boons: {}, marks: 6, bought: 0, grid: Array(NCELL).fill(null), bench: [], base: 0 };
  S.abyss.run = r; abyssEnter(r);
  const types = abyssTypes(), melee = types.filter(MELEE), ranged = types.filter(t => !MELEE(t));
  const pick = l => l[Math.floor(Math.random() * l.length)];
  for (const t of [pick(melee), pick(melee), pick(ranged), pick(ranged), pick(types)]) placeUnit(t, 1);
  r.base = S.grid.reduce((a, g) => a + (g ? unitPts(g) : 0), 0);
  abClose(); sfx('start'); startAbyssWave();
}
function startAbyssWave() {
  const r = abyssRun, w = r.wave; abyssW = w; state = 'prep';
  E = genEnemy(abyssLvl(w), w % 5 === 0, w * 53 + 7, abyssPts(r, w)); save(); refreshUI();
  if (envKey !== ABYSS_MI) mapCard('THE ABYSS', 'Wave ' + w + ' of ' + ABYSS_N + (w % 5 === 0 ? ' · a Warlord waits' : ''), 'Hire squads with ✦, merge them, then press BATTLE');
}
function abyssBuy() {
  const r = abyssRun; if (!r || state !== 'prep') return; const c = abyssCost(r);
  if (r.marks < c) { toast('Not enough ✦: win waves to earn more'); return; }
  if (!roomFor()) { toast('No room: merge some squads first'); return; }
  const types = abyssTypes(); r.marks -= c; r.bought = (r.bought || 0) + 1;
  stowUnit(types[Math.floor(Math.random() * types.length)], abyssShopLv(r.wave)); sfx('buy'); save(); refreshUI();
}
// ---- wave over ----
function finishAbyss() {
  const win = B.result === 'win', r = abyssRun; if (autoRun) setAutoRun(false);
  if (!win) return endRun(false);
  const w = r.wave; r.wave++; const got = Math.round((4 + w + (w % 5 === 0 ? 6 : 0)) * (has('loot') ? 1 + 0.5 * has('loot') : 1)); r.marks += got;
  MT('battle'); MT('win');
  if (w >= ABYSS_N) { save(); return endRun(true); }
  r.pending = { k: w === 10 && r.heroes.length < 2 ? 'hero' : 'boon', w, got }; save();
  if (B.leaveAfter) return runLeave();
  if (r.pending.k === 'hero') return pickSecondHero(got);
  offerBoons(w, got);
}
function boonOffer(w) {
  const r = abyssRun, out = [], tags = Object.keys(r.boons).map(id => BOONS[id].tag).filter(Boolean);
  const ok = id => { const b = BOONS[id]; return !out.includes(id) && (b.r === 'c' || !r.boons[id]) && (!b.need || r.boons[b.need]); };
  for (let s = 0; s < 3; s++) {
    const x = Math.random(), boss = w % 5 === 0, rar = boss ? (x < 0.65 ? 'e' : 'l') : x < 0.6 ? 'c' : x < 0.92 ? 'e' : 'l';
    let pool = Object.keys(BOONS).filter(id => BOONS[id].r === rar && ok(id));
    const syn = pool.filter(id => tags.includes(BOONS[id].tag)); if (syn.length && Math.random() < 0.45) pool = syn; // lean towards the build you started
    if (!pool.length) pool = Object.keys(BOONS).filter(ok);
    if (pool.length) out.push(pool[Math.floor(Math.random() * pool.length)]);
  }
  return out;
}
function boonCard(id) { const b = BOONS[id], [rn, rc] = RAR[b.r];
  return `<button class="ab-card ab-boon" data-b="${id}" style="--rc:${rc}"><i>${b.ic}</i><b>${b.name}</b><em>${rn}${b.tag ? ' · ' + TAGS[b.tag] : ''}${has(id) ? ' · x' + (has(id) + 1) : ''}</em><small>${b.txt}</small></button>`; }
function offerBoons(w, got) {
  const p = abyssRun.pending, ids = p && p.ids || boonOffer(w); if (p) { p.k = 'boon'; p.ids = ids; save(); }
  $('abBody').innerHTML = `<p class="ab-win">Wave ${w} cleared · <b>+${got} ✦</b></p><p class="ab-h">Choose a boon</p><div class="ab-cards">${ids.map(boonCard).join('')}</div>${boonList()}`;
  for (const b of $('abBody').querySelectorAll('[data-b]')) b.onclick = () => takeBoon(b.dataset.b);
  $('abModal').style.display = 'flex';
}
function pickSecondHero(got) {
  const p = abyssRun.pending, ks = p && p.ks || HKEYS.filter(k => !abyssRun.heroes.includes(k)).sort(() => Math.random() - 0.5).slice(0, 3); if (p) { p.ks = ks; save(); } const first = abyssRun.heroes[0];
  $('abBody').innerHTML = `<p class="ab-win">Wave 10 cleared · <b>+${got} ✦</b></p><p class="ab-h">A second hero joins</p><div class="ab-cards">${ks.map(k => { const c = COMBOS.find(c => c.k.includes(k) && c.k.includes(first));
    return `<button class="ab-card ab-hero" data-k="${k}"><img src="assets/heroes/${k}.webp" alt=""><b>${HEROES[k].name}</b><small>${c ? c.ic + ' ' + c.name : 'no combo'}</small></button>`; }).join('')}</div>`;
  for (const b of $('abBody').querySelectorAll('[data-k]')) b.onclick = () => { abyssRun.heroes.push(b.dataset.k); abyssRun.pending = { k: 'boon', w: 10, got }; save(); offerBoons(10, got); };
  $('abModal').style.display = 'flex';
}
function takeBoon(id) {
  const r = abyssRun; r.boons[id] = (r.boons[id] || 0) + 1; delete r.pending;
  if (id === 'levy') for (let i = 0; i < 2; i++) { const ts = abyssTypes(); stowUnit(ts[Math.floor(Math.random() * ts.length)], abyssShopLv(r.wave) + 1); }
  sfx('buy'); abClose(); abyssNext();
}
function runLeave() { // 'leave after this wave' from the pause sheet
  abClose(); clearBattleFx(); B = null; texts.length = 0; state = 'prep'; abyssPause(true); toast('Run saved. Pick it up from the War Table.');
}
function abyssResume(r) { // back into a saved run: a pending choice first, else the next wave's prep
  if (abyssRun !== r) { if (abyssRun) abyssPause(false, true); abyssEnter(r); } abClose();
  const p = r.pending; if (!p) return startAbyssWave();
  state = 'prep'; refreshUI(); runRibbon('THE ABYSS'); p.k === 'hero' ? pickSecondHero(p.got) : offerBoons(p.w, p.got);
}
function abyssNext() { clearBattleFx(); $('modal').style.display = 'none'; B = null; texts.length = 0; startAbyssWave(); }
function boonList() { const r = abyssRun, ids = Object.keys(r.boons); if (!ids.length) return '';
  return `<div class="ab-have">${ids.map(id => `<span title="${BOONS[id].txt}" style="--rc:${RAR[BOONS[id].r][1]}">${BOONS[id].ic} ${BOONS[id].name}${r.boons[id] > 1 ? ' x' + r.boons[id] : ''}</span>`).join('')}</div>`; }
function endRun(cleared, quit) {
  const r = abyssRun, a = abyssState(), done = cleared ? ABYSS_N : r.wave - 1, full = a.runs < ABYSS_FULL;
  a.runs++; a.best = Math.max(a.best || 0, done);
  const gold = Math.round(rewardBase(S.level) * 0.4 * done * (full ? 1 : 0.25) / 100) * 100;
  const gems = 0; // gems come only from boss fights now
  S.coins += gold; S.gems += gems;
  const list = boonList();
  S.grid = r.home.grid; S.bench = r.home.bench; abyssRun = null; abyssW = 0; delete a.run;
  if (!quit) { state = 'result'; if (!cleared) sfx('lose'); }
  save();
  $('abBody').innerHTML = `<p class="ab-h">${cleared ? 'THE ABYSS IS CONQUERED' : quit ? 'Run abandoned' : 'The run is over'}</p>
    <p class="ab-win">Waves cleared: <b>${done}/${ABYSS_N}</b>${done >= a.best && done ? ' · new best!' : ''}</p>
    <div class="hn-rw ab-rw"><span><span class="coin"></span>${fmt(gold)}</span>${gems ? `<span><span class="gem"></span>${gems}</span>` : ''}</div>${list}
    <button class="gold" id="abOk">BACK TO CAMP</button>`;
  $('abOk').onclick = () => { abClose(); clearBattleFx(); B = null; texts.length = 0; state = 'prep'; E = genEnemy(S.level); refreshUI(); if (window.Meta && window.Meta.showLobby) window.Meta.showLobby(); };
  $('abModal').style.display = 'flex'; refreshUI();
}
// ---- boons in battle ----
function abyssBuff(u) { // stat boons on a squad or hero of the run
  u.hp = u.maxhp = u.maxhp * Math.pow(1.25, has('iron')); u.dmg *= Math.pow(1.2, has('edge')); u.cd *= Math.pow(0.87, has('drill')); return u;
}
function abyssShot(u, tg, T) { // Volley: a second arrow at another enemy in reach
  if (!has('volley') || (u.t !== 'archer' && u.t !== 'xbow')) return;
  const foes = enemiesOf(0).filter(v => v !== tg && Math.hypot(v.x - u.x, v.y - u.y) < u.range + 80), t2 = foes[Math.floor(Math.random() * foes.length)] || tg;
  const d0 = Math.hypot(t2.x - u.x, t2.y - u.y) || 1;
  B.proj.push({ kind: T.proj, sx: u.x + (Math.random() - .5) * 24, sy: u.y, ex: t2.x, ey: t2.y, tg: t2, p: -0.12, d0, spd: 560, dmg: u.dmg, splash: T.splash || 0, team: 0, src: u, color: T.color, pierce: T.pierce, slow: T.slow });
}
function abyssHit(v, d, src, dot) { // every blow the run's army lands; returns the damage to deal
  if (dot) return d;
  if (has('fire') && TYPES[src.t] && TYPES[src.t].proj) { v.burnT = 3; v.burnD = Math.max(v.burnD && v.burnT > 0 ? v.burnD : 0, d * 0.6 / 3); v.burnSrc = src; }
  if (has('leech') && !src.dead) src.hp = Math.min(src.maxhp, src.hp + Math.min(d, Math.max(0, v.hp)) * 0.12);
  if (has('thunder') && (B.hitN = (B.hitN || 0) + 1) % 6 === 0) {
    const jumps = has('storm') ? 6 : 2, near = enemiesOf(0).filter(w => w !== v && Math.hypot(w.x - v.x, w.y - v.y) < 160).slice(0, jumps);
    (B.zaps || (B.zaps = [])).push({ t: 0.05, fn: () => { if (!v.dead) { lightning(null, v, BOLT_ULT); damage(v, src.dmg * 1.5, src, true); }
      let from = v; for (const w of near) { if (w.dead) continue; zapArc(from, w, 0xc8a8ff); damage(w, src.dmg, src, true); from = w; }
      if (has('storm')) for (const h of B.heroes) h.cdLeft = Math.max(0, h.cdLeft - 0.5 * (1 + near.length));
      addShake(0.12); sfx('zap'); } });
  }
  return d;
}
function abyssRise(t, l, x, y, frac, tag) { // a squad (re)joins the run's army on the field
  const u = abyssBuff(mkUnit(t, l, x, y, 0)); u.hp = u.maxhp * frac; u[tag] = true; u.delay = 0; B.units.push(u); stat(u).n++;
  pillar(x, y, 0xb070ff, 1.4, 1); ring(x, y, 40, 0xc8a8ff); burst(x, y, [0xb070ff, 0x6a3aff, 0xe0d0ff], 24, 3, 1, -2); sfx('heal');
  if (has('harvest')) for (const w of B.units) if (!w.dead && w.team === 0) w.hp = Math.min(w.maxhp, w.hp + w.maxhp * 0.06);
}
function abyssKill(v, src) {
  if (v.team === 1) {
    if (has('pyre') && v.burnT > 0) { ring(v.x, v.y, 80, 0xff7a2a); burst(v.x, v.y, [0xffcf6b, 0xff5a1a, 0xffffff], 40, 6, 0.9); flashAt(v.x, v.y, 0xff7a2a, 50); sfx('boom');
      const s = v.burnSrc; for (const w of enemiesOf(0)) if (Math.hypot(w.x - v.x, w.y - v.y) < 80 + w.r) { w.burnT = 3; w.burnD = Math.max(w.burnD || 0, v.burnD || 0); w.burnSrc = s; B.zaps.push({ t: 0.02, fn: () => { if (!w.dead) damage(w, v.maxhp * 0.12, s, true); } }); } }
    if (has('raise') && v.t !== 'boss' && Math.random() < 0.25) { const t = v.t, l = v.l, x = v.x, y = v.y; (B.zaps || (B.zaps = [])).push({ t: 0.5, fn: () => abyssRise(t, l, x, y, 0.5, 'raised') }); }
  } else if (has('undying') && !v.isHero && !v.reborn && !v.summoned) { const t = v.t, l = v.l, x = v.x, y = v.y; (B.zaps || (B.zaps = [])).push({ t: 0.6, fn: () => abyssRise(t, l, x, y, 0.5, 'reborn') }); }
}
// Meteor Rain: a skill button beside the heroes' ultimates, one cast a battle. It drops 3 meteors (+2 a stack) on the
// thickest enemy groups, one after another. AUTO SKILLS or auto battle casts it once the armies have met.
function meteorButton() { // added to the skill bar when an Abyss battle starts
  if (!B || !B.abyss || !has('meteor')) return; B.metUsed = false;
  $('skills').insertAdjacentHTML('beforeend', `<div class="sk met ready" id="metSk" title="Meteor Rain"><i>☄</i><div class="cdv"></div><span class="cdt"></span></div>`);
  $('metSk').addEventListener('pointerdown', e => { e.stopPropagation(); if (castMeteors()) $('metSk').animate([{ transform: 'scale(1.15)' }, { transform: 'scale(1)' }], 250); });
}
function castMeteors() {
  if (!B || B.result || B.metUsed || state !== 'battle') return false;
  const foes = enemiesOf(0), mine = B.units.filter(u => !u.dead && u.team === 0); if (!foes.length || !mine.length) return false;
  B.metUsed = true; MT('skill'); buzz(25); const el = $('metSk'); if (el) el.className = 'sk met dead';
  const avg = mine.reduce((a, u) => a + u.dmg, 0) / mine.length, src = mine.reduce((a, u) => u.dmg > a.dmg ? u : a), n = 1 + 2 * has('meteor'), hit = [];
  for (let k = 0; k < n; k++) {
    let best = null, bc = -1; for (const v of foes) { if (hit.some(h => Math.hypot(h.x - v.x, h.y - v.y) < 70)) continue; const c = foes.filter(w => Math.hypot(w.x - v.x, w.y - v.y) < 90).length; if (c > bc) { bc = c; best = v; } }
    if (!best) best = foes[Math.floor(Math.random() * foes.length)]; const p = { x: best.x, y: best.y }; hit.push(p);
    (B.zaps || (B.zaps = [])).push({ t: k * 0.35, fn: () => { B.meteors.push({ x: p.x, y: p.y, t: 0, dur: 0.9, dmg: avg * 6, src, mesh: meteorMesh() }); sfx('throw'); } });
  }
  texts.push({ x: hit[0].x, y: hit[0].y, h: 4, txt: 'METEOR RAIN', life: 1.2, c: '#ffb070' });
  return true;
}
function abyssTick(dt) {
  if (!has('meteor') || B.result || B.metUsed) return;
  if ((S.auto || autoRun) && B.time > 6) castMeteors(); // auto: once the armies have met
}
// ---- bar under the field while preparing a wave ----
function abyssUI() {
  if (abyssRun && abyssRun.endless) return endlessUI();
  $('enBar').style.display = 'none';
  const on = !!abyssRun && state === 'prep' && !armyView; $('abBar').style.display = on ? 'flex' : 'none';
  $('recruitBtn').style.visibility = abyssRun ? 'hidden' : ''; if (!abyssRun) return; // squads come from the ✦ button here
  const r = abyssRun, c = abyssCost(r);
  $('abBarS').textContent = 'Wave ' + r.wave + ' of ' + ABYSS_N + ' · ✦ ' + r.marks + ' · ' + Object.keys(r.boons).length + ' boons';
  $('abBuy').innerHTML = '+ SQUAD ✦' + c; $('abBuy').classList.toggle('dis', r.marks < c);
}
