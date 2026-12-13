'use strict'; // part of the game script: the js/*.js files run in order and share one scope (see index.html)
// ---- World Boss: one giant a week, a different one each week ----
// Three attacks a day with your own army, 45 s each. The giant cannot be killed: every blow adds to your damage for the week,
// and marks on the week's track pay gems, gold, chests and hero cards. Each giant has its own move the army has to live through.
// (Damage is kept on this device; a shared leaderboard needs a server.)
const WB_LV = 25, WB_TRIES = 3, WB_TIME = 45;
const WB_BOSSES = [
  { name: 'Ashen Colossus', c: '#ff6a3a', hex: 0xff6a3a, every: 6, warn: 0.9, move: 'Quake: every 6 s the ground breaks around him and throws your squads back.' },
  { name: 'Frost Yeti', skin: 'wb_yeti', c: '#7fd8ff', hex: 0x7fd8ff, every: 7, warn: 1, move: 'Frost Field: every 7 s the densest group is marked, then a field of ice slows and bites it.' },
  { name: 'Plague Titan', c: '#8fe06a', hex: 0x8fe06a, every: 8, warn: 0.8, move: 'Rot Spawn: every 8 s three plague squads crawl out to guard him.' },
  { name: 'Storm Giant', c: '#c8a8ff', hex: 0xc8a8ff, every: 5, warn: 1, move: 'Thunderclap: every 5 s lightning marks, then strikes, the three squads with the most health.' }
];
const WB_MARK = [1.5, 4, 7, 11, 16, 22];                         // the week's marks, in "one campaign army of your level" of damage
const WB_REW = [['gems', 10], ['gold', 3], ['gems', 20], ['supply', 1], ['gems', 30], ['boss', 1]];
const wbWeek = () => Math.floor((Date.now() / 86400000 + 3) / 7); // weeks start on Monday
// warnings last at least their own length in real time: at x2 / x3 the wind-up starts earlier in battle time (never past 60% of the gap)
const wl = b => Math.min(b.every * 0.6, b.warn * Math.max(1, speedMul));
function wbState() {
  const s = S.wb || (S.wb = {}), wk = wbWeek();
  if (s.week !== wk) { s.week = wk; s.dmg = 0; s.claimed = 0; s.lvl = S.level; s.unit = null; }
  if (s.day !== localDay()) { s.day = localDay(); s.left = WB_TRIES; }
  if (!s.unit) { const g = genEnemy(s.lvl, false); s.unit = g.reduce((a, x) => a + (x ? mkUnit(x.t, x.l, 0, 0, 1).maxhp : 0), 0); } // health of a whole campaign army at the week's level
  return s;
}
const wbBoss = () => { const f = DEV && location.hash.match(/wb=(\d)/); return WB_BOSSES[(f ? +f[1] : wbWeek()) % WB_BOSSES.length]; }; // #wb=1 in dev: try a given giant
const wbNeed = i => wbState().unit * WB_MARK[i];
const wbReady = () => { const s = wbState(); let n = 0; for (let i = s.claimed; i < WB_MARK.length && s.dmg >= wbNeed(i); i++) n++; return n; };
function wbInfo() { if (S.level < WB_LV) return { ready: false, label: 'Level ' + WB_LV }; const s = wbState(), n = wbReady();
  return { ready: s.left > 0 || n > 0, label: n ? n + ' to claim' : s.left + '/' + WB_TRIES + ' today' }; }
$('raidLoot').insertAdjacentHTML('afterend', `<div id="wbHud"><span id="wbDmg">0</span><small id="wbT"></small></div>`);

function wbClaim() {
  const s = wbState(); let n = wbReady(); if (!n) return;
  while (n-- > 0) { const [k, v] = WB_REW[s.claimed]; s.claimed++;
    if (k === 'gems') { S.gems += v; toast('+' + v + ' gems'); } else if (k === 'gold') { const g = Math.round(rewardBase(S.level) * v); S.coins += g; toast('+' + fmt(g) + ' gold'); }
    else { save(); giveChest({ type: k, lvl: S.level }); } }
  if (s.claimed >= WB_MARK.length) showHeroCards(giveHeroCards(1)); // the whole track: a hero card on top (hero cards are rare)
  sfx('buy'); save(); refreshUI(); openWorldBoss();
}
function openWorldBoss() {
  if (state === 'battle') return;
  if (S.level < WB_LV) { toast('The World Boss comes at level ' + WB_LV); return; }
  if (abyssRun) abyssPause();
  const s = wbState(), b = wbBoss(), days = 7 - Math.floor((Date.now() / 86400000 + 3) % 7), top = wbNeed(WB_MARK.length - 1);
  const ic = { gems: '💎', gold: '🪙', supply: '📦', boss: '👑' };
  runRibbon('WORLD BOSS');
  $('abBody').innerHTML = `<div class="ab-art wb-art" style="--wbc:${b.c}"><b>${b.name.toUpperCase()}</b><small>${b.move}</small></div>
    <p class="ab-win">Your damage this week: <b>${fmtPow(s.dmg)}</b></p><div class="wb-bar"><i style="width:${Math.min(100, s.dmg / top * 100)}%"></i></div>
    <div class="wb-track">${WB_MARK.map((m, i) => `<span class="${i < s.claimed ? 'got' : s.dmg >= wbNeed(i) ? 'rdy' : ''}" ${i >= s.claimed && s.dmg >= wbNeed(i) ? 'data-wb="1"' : ''}>${ic[WB_REW[i][0]]} ${WB_REW[i][0] === 'gems' ? WB_REW[i][1] + ' · ' : ''}${fmtPow(wbNeed(i))}</span>`).join('')}</div>
    <div class="ab-stats"><span>Attacks <b>${s.left}/${WB_TRIES}</b> today</span><span>New giant in <b>${days} day${days > 1 ? 's' : ''}</b></span></div>
    <p class="ab-note">Your army fights for ${WB_TIME} s. The giant cannot fall: every blow counts toward the week.</p>
    <button class="gold${s.left ? '' : ' dis'}" id="wbGo">ATTACK</button><button class="gold red" id="wbX">CLOSE</button>`;
  for (const el of $('abBody').querySelectorAll('[data-wb]')) el.onclick = wbClaim;
  $('wbGo').onclick = () => { if (!s.left) { toast('No attacks left today'); return; } if (!S.grid.some(Boolean)) { toast('Place some squads first!'); return; } abClose(); startWorldBoss(); };
  $('wbX').onclick = () => { abClose(); toTable(); };
  $('abModal').style.display = 'flex';
}
window.openWorldBoss = openWorldBoss;
let wbOn = false;
function startWorldBoss() {
  const s = wbState(); E = Array(NCELL).fill(null); E[3 * COLS + 3] = { t: 'boss', l: 1, pow: smoothPts(s.lvl) };
  state = 'prep'; wbOn = true; startBattle(); wbOn = false;
  if (state !== 'battle') { E = genEnemy(S.level); return; }
  s.left--; save();
  const bo = B.units.find(u => u.t === 'boss'), mine = B.units.filter(u => u.team === 0 && !u.isHero), b = wbBoss();
  const avgHp = mine.reduce((a, u) => a + u.maxhp, 0) / Math.max(1, mine.length);
  bo.hp = bo.maxhp = 1e13; bo.wb = true; if (b.skin) bo.skin = b.skin; bo.dmg = avgHp * 0.5; bo.r = 44; bo.speed *= 0.7;
  B.wboss = { dmg: 0, every: b.every, t: b.every * 0.6, b }; $('wbHud').style.display = 'flex'; $('wbHud').style.borderColor = b.c; $('wbHud').style.top = Math.round($('bhud').getBoundingClientRect().bottom + 50) + 'px'; // under the giant's bar, not over it
  texts.push({ x: bo.x, y: bo.y, h: 6, txt: b.name.toUpperCase(), life: 2, c: b.c }); screenFlash(b.c); refreshUI(); runRibbon('WORLD BOSS');
}
function wbTick(dt) {
  const W = B.wboss, bo = B.units.find(u => u.wb); if (!bo || B.result) return;
  W.dmg = bo.maxhp - bo.hp; $('wbDmg').textContent = '⚔ ' + fmtPow(W.dmg); $('wbT').textContent = 'damage this attack';
  const left = Math.max(0, Math.ceil(WB_TIME - B.time)); $('bhT').textContent = '00:' + String(left).padStart(2, '0');
  if (B.time >= WB_TIME) { B.result = 'win'; sfx('win'); return; } // time is up: the attack is over (no defeat in it)
  const mine = B.units.filter(u => !u.dead && u.team === 0), b = W.b, key = WB_BOSSES.indexOf(b);
  W.t -= dt; $('power').textContent = b.move.split(':')[0] + ' in ' + Math.max(0, Math.ceil(W.t)) + ' s'; // the next move and its countdown stay in view between casts
  if (!W.warn && W.t <= wl(b) && mine.length) W.warn = wbWarn(bo, mine, b, key); // the wind-up: same target data as the blow
  if (W.t > 0) return; W.t = W.every; const tg = W.warn; W.warn = null; if (bo.sp0) { bo.speed = bo.sp0; bo.sp0 = 0; }
  if (!mine.length || !tg) return;
  if (key === 0) { // quake: around where he planted his fists
    for (const v of mine) if (Math.hypot(v.x - tg.x, v.y - tg.y) < 190) { damage(v, v.maxhp * 0.14, bo); const d = Math.hypot(v.x - tg.x, v.y - tg.y) || 1; v.x += (v.x - tg.x) / d * 40; v.y += (v.y - tg.y) / d * 40; }
    ring(tg.x, tg.y, 190, b.hex); ring(tg.x, tg.y, 120, 0xffe0a0); burst(tg.x, tg.y, [0x6a5040, 0xff6a3a, 0x3a3030], 60, 8, 1.6); decal(tg.x, tg.y, 170, 0x140c08, 3, true); addShake(1); sfx('boom'); bigHit(tg.x, tg.y, 0.06, 0.6); arenaEvent('quake');
  } else if (key === 1) { // frost field on the spot marked a second ago
    for (const v of mine) if (Math.hypot(v.x - tg.x, v.y - tg.y) < 120) { if (!v.charging) v.slowT = 3; damage(v, v.maxhp * 0.08, bo); } // charging riders cannot be chilled
    ring(tg.x, tg.y, 120, b.hex); decal(tg.x, tg.y, 110, 0x9fe8ff, 3); burst(tg.x, tg.y, [0xdff8ff, 0x9fe8ff, 0xffffff], 50, 5, 1.2); sfx('frost'); addShake(0.3);
  } else if (key === 2) { // rot spawn at the three marked cracks
    const lv = Math.max(1, Math.round(Math.log2(Math.max(1, armyHeroFactor()))) + 1);
    tg.pts.forEach(([x, y], i) => { const u = mkUnit(i === 1 ? 'archer' : 'pike', lv, x, y, 1); B.units.push(u); pillar(u.x, u.y, b.hex, 1.6, 1); burst(u.x, u.y, [0x8fe06a, 0x3a6a2a], 20, 3); });
    sfx('die'); arenaEvent('spawn');
  } else { // thunderclap on the three marked squads; a bolt whose target already fell fizzles
    for (const v of tg.us) if (!v.dead) { lightning(null, v, BOLT_ULT); damage(v, v.maxhp * 0.15, bo); }
    sfx('thunder'); screenFlash(b.c); addShake(0.5); arenaEvent('bolt');
  }
  texts.push({ x: bo.x, y: bo.y, h: 5, txt: b.move.split(':')[0].toUpperCase(), life: 1, c: b.c });
}
function wbWarn(bo, mine, b, key) { // a fixed outline where the blow will land, shown before it lands
  const warnTxt = (x, y, t) => texts.push({ x, y, h: 3, txt: t, life: wl(b), c: b.c });
  if (key === 0) { bo.sp0 = bo.speed; bo.speed = 0; groundRune(bo.x, bo.y, 9.5, 0xffa040, wl(b) + 0.15, 0); warnTxt(bo.x, bo.y, '⚠ QUAKE'); addShake(0.15); return { x: bo.x, y: bo.y }; }
  if (key === 1) { let tg = mine[0], bc = -1; for (const v of mine) { const c = mine.filter(w => Math.hypot(w.x - v.x, w.y - v.y) < 120).length; if (c > bc) { bc = c; tg = v; } }
    groundRune(tg.x, tg.y, 6, 0x9fe8ff, wl(b) + 0.15, 0.6); warnTxt(tg.x, tg.y, '❄'); return { x: tg.x, y: tg.y }; }
  if (key === 2) { const pts = [-70, 0, 70].map(dx => [Math.max(40, Math.min(500, bo.x + dx)), bo.y + 50]); for (const [x, y] of pts) groundRune(x, y, 2.2, 0x8fe06a, wl(b) + 0.15, 0); arenaEvent('swell'); return { pts }; }
  const us = mine.filter(v => !v.isHero).sort((a, c) => c.maxhp - a.maxhp).slice(0, 3); if (!us.length) us.push(...mine.slice(0, 3));
  for (const v of us) { groundRune(v.x, v.y, 2.6, 0xc8a8ff, wl(b) + 0.15, 1.2); warnTxt(v.x, v.y, '⚡'); } return { us };
}
function wbBar() { // share of the way from the last weekly mark reached to the next one, counting this attack
  const s = wbState(), tot = s.dmg + (B && B.wboss ? B.wboss.dmg : 0); let i = 0; while (i < WB_MARK.length && tot >= wbNeed(i)) i++;
  if (i >= WB_MARK.length) return { k: 1, txt: 'Every mark reached' }; const lo = i ? wbNeed(i - 1) : 0, hi = wbNeed(i);
  return { k: (tot - lo) / (hi - lo), txt: 'Next reward ' + fmtPow(hi) };
}
function finishWB() {
  const s = wbState(), d = Math.round(B.wboss.dmg), gm = bossGems(); s.dmg += d; S.gems += gm; $('wbHud').style.display = 'none'; if (autoRun) setAutoRun(false);
  MT('battle'); save(); runRibbon('WORLD BOSS');
  const n = wbReady();
  $('abBody').innerHTML = `<p class="ab-h">${B.wboss.b.name}</p><p class="ab-win">Damage this attack: <b>${fmtPow(d)}</b></p>
    <p class="ab-win">This week: <b>${fmtPow(s.dmg)}</b></p><p class="ab-win">+<span class="gem"></span> <b>${gm}</b> gems</p>${n ? `<p class="ab-note">${n} reward${n > 1 ? 's' : ''} reached on the week's track.</p>` : ''}
    ${n ? `<button class="gold" id="abOk">CLAIM</button>` : ''}<button class="gold${n ? ' red' : ''}" id="wbHome">WAR TABLE</button>`;
  const out = () => { abClose(); clearBattleFx(); B = null; texts.length = 0; state = 'prep'; E = genEnemy(S.level); refreshUI(); };
  if (n) $('abOk').onclick = () => { out(); wbClaim(); }; $('wbHome').onclick = () => { out(); toTable(); };
  $('abModal').style.display = 'flex'; refreshUI();
}
