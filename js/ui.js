'use strict'; // part of the game script: the js/*.js files run in order and share one scope (see index.html)
// ================= UI =================
let ICONS = {};
$('recruitBtn').addEventListener('click', () => recruit(false));
$('tierClose').addEventListener('click', () => { $('tierModal').style.display = 'none'; });
$('gemBtn').addEventListener('click', () => recruit(true));
$('withdrawBtn').addEventListener('click', withdrawAll);
$('chestOk').addEventListener('click', () => { if (chestPend) { toast('Pick one squad first'); return; } $('chestModal').style.display = 'none'; renderChests(); });
$('reveal').addEventListener('pointerdown', e => { if (e.target.closest('button')) return; revealT = 0; $('reveal').style.display = 'none'; });
// ---- battle skill bar ----
let skillEls = [];
function buildSkillBar() {
  $('skills').innerHTML = B.heroes.map(h => `<div class="sk" title="${HEROES[h.key].skill.name}"><img src="${ICONS['h_' + h.key]}" alt=""><div class="cdv"></div><span class="cdt"></span></div>`).join('');
  skillEls = [...$('skills').children];
  skillEls.forEach((el, i) => el.addEventListener('pointerdown', e => { e.stopPropagation(); if (castSkill(B.heroes[i], true)) el.animate([{ transform: 'scale(1.15)' }, { transform: 'scale(1)' }], 250); }));
  $('autoBtn').className = 'gold' + (S.auto ? '' : ' off');
  cmdButton(); // Arrow Rain, the commander's own skill (js/commander.js)
  meteorButton(); // Abyss Meteor Rain boon: one cast a battle (js/abyss.js)
}
function updateSkillBar() {
  if (!B) return;
  B.heroes.forEach((h, i) => {
    const el = skillEls[i]; if (!el) return;
    const dead = h.unit.dead, f = h.cdLeft / h.cd, ready = !dead && h.cdLeft <= 0;
    el.className = 'sk' + (dead ? ' dead' : ready ? ' ready' : '');
    el.children[1].style.background = f > 0 && !dead ? `conic-gradient(rgba(0,0,0,.72) ${f * 360}deg, transparent 0)` : 'none';
    el.children[2].textContent = f > 0 && !dead ? Math.ceil(h.cdLeft) : '';
  });
}
$('retreatBtn').addEventListener('click', retreat);
$('autoBtn').addEventListener('click', () => { S.auto = !S.auto; save(); $('autoBtn').className = 'gold' + (S.auto ? '' : ' off'); });

// ---- heroes panel ----
let heroOpen = null; // the hero whose details are open (tap his picture or name)
function heroDetail(k) { // everything about one hero: stats now and after the next level, what the skill does in numbers, its ranks
  const H = HEROES[k], st = S.heroes[k], l = st.l, f = armyHeroFactor(), hk = k === 'warden' ? WARDEN_HP : 1, mx = l >= HERO_MAX;
  const hp = L => fmt(H.hp * heroMult(L) * f * hk), atk = L => fmt(H.dmg * heroMult(L) * f), nx = v => mx ? '' : ` <i>→ ${v}</i>`;
  const a = H.dmg * heroMult(l) * f, t = skillTier(l), A = x => fmt(a * x);
  const sk = {
    storm: [`Bolts: ${5 + t} squads (+1 for each wet one, up to ${10 + t})`, `Each bolt: ${A(1.8)} damage, ${A(2.7)} on a wet squad`],
    dawn: ['Heals every squad by up to 35% of its health', t ? `Then a golden shield: ${[0, 10, 15, 20][t]}% of health for ${t === 3 ? 4 : 3} s` : 'No shield yet (Lv 5)'],
    warden: [`Calls ${t >= 2 ? 3 : 2} pikemen squads to the front`, `They have x2.5 health${t ? ', and come ' + (t >= 3 ? 60 : 30) + '% stronger' : ''}`],
    tide: [`The lash: ${A(2.4)} to every squad on its line, ${A(1.2)} in the splash`, `Soaks foes for ${[3, 4, 4, 5][t]} s · ${[4, 4, 6, 8][t]} water orbs of ${A(1.2)}`],
    ember: [`Meteor: ${A(5)} in a wide circle`, t ? `Burning ground for ${[0, 3, 4, 5][t]} s, ${A([0, 0.6, 0.8, 1][t])} a second` : 'No burning ground yet (Lv 5)']
  }[k];
  const row = (n, v) => `<div class="hdr"><span>${n}</span><b>${v}</b></div>`;
  return `<div class="hdet">
    <div class="hdt">STATS${mx ? ' · MAX LEVEL' : ' · <i>→ after the next level</i>'}</div>
    ${row('Health', hp(l) + nx(hp(l + 1)))}${row('Attack', atk(l) + nx(atk(l + 1)))}
    ${row('Attack speed', 'every ' + H.cd + ' s')}${row('Range', H.range > 50 ? 'ranged (' + H.range + ')' : 'melee')}${row('Move speed', H.speed)}
    ${row('Bonus to every squad', '+' + l * TUNE.hbn + '%' + nx('+' + (l + 1) * TUNE.hbn + '%'))}
    ${k === 'warden' ? '<div class="hdn">Iron Warden has double health: he walks up from behind the army and holds the front.</div>' : ''}
    <div class="hdt">${H.skill.name.toUpperCase()} · every ${H.skill.cd} s</div>
    ${sk.map(x => `<div class="hdn">${x}</div>`).join('')}
    <div class="hdt">SKILL RANKS</div>
    <div class="hk srk">${SKILL_LV.map((lv, i) => `<span class="${l >= lv ? 'on' : ''}">${l >= lv ? '✓' : '🔒'} Lv ${lv}: ${SKILL_UP[k][i]}</span>`).join('')}</div>
  </div>`;
}
function renderHeroes() {
  const eqN = equipped().length;
  $('heroList').innerHTML = HKEYS.map(k => {
    const H = HEROES[k], st = S.heroes[k], un = heroUnlocked(k), m = heroMult(st.l) * armyHeroFactor(), c = heroUpCost(st.l), eq = un && equipped().includes(k), cd = st.cards || 0, need = heroCardNeed(st.l), cardsOk = cd >= need;
    return `<div class="hcard${eq ? ' eq' : ''}${un ? '' : ' locked'}${heroOpen === k ? ' open' : ''}"><img src="${ICONS['h_' + k]}" alt="" data-hd="${k}">
      <div style="flex:1;min-width:0"><div class="hn">${H.name} <span style="color:#d8d0ee;font-size:13px">Lv ${st.l}</span>${un ? ` <span style="color:#9cff8a;font-size:12px">+${st.l * TUNE.hbn}% army</span>` : ''}</div>${st.l < HERO_MAX ? `<div class="hcards"><i style="width:${Math.min(100, cd / need * 100)}%"></i><span>${cd}/${need} cards</span></div>` : ''}<div class="ht">${H.title}</div>
      <div class="hs">HP ${fmt(H.hp * m * (k === 'warden' ? WARDEN_HP : 1))} · ATK ${fmt(H.dmg * m)}${H.range > 50 ? ' · ranged' : ' · melee'}</div>
      <div class="hk"><b>${H.skill.name}</b> (${H.skill.cd}s): ${H.skill.desc}</div><div class="hk hmore" data-hd="${k}">${heroOpen === k ? '▲ Hide details' : '▼ Tap the hero for details'}</div>${heroOpen === k ? heroDetail(k) : ''}${comboLine(k) ? `<div class="hk cb">⚡ ${comboLine(k)}</div>` : ''}
      <div class="row">${un ? (st.l < HERO_MAX && !cardsOk ? `<button class="gold${S.gems < (need - cd) * CARD_GEMS ? ' dis' : ''}" data-cards="${k}">+${need - cd} CARDS <span class="gem"></span>${(need - cd) * CARD_GEMS}</button>` : `<button class="gold" data-up="${k}" ${st.l >= HERO_MAX ? 'disabled' : ''}>${st.l >= HERO_MAX ? 'MAX' : `LEVEL UP <span class="coin"></span>${fmt(c)}`}</button>`) + `
      <button class="gold ${eq ? 'red' : ''}" data-eq="${k}">${eq ? 'REMOVE' : 'EQUIP'}</button>` : `${heroForSale(k) ? `<button class="gold${S.coins < H.price ? ' dis' : ''}" data-buy="${k}">RECRUIT HERO <span class="coin"></span>${fmt(H.price)}</button>` : `<span style="color:#9b97a8;font-weight:700">🔒 Available at level ${H.unlock}</span>`}`}</div></div></div>`;
  }).join('') + `<p style="font-size:12px;margin:4px 0 14px">${heroCap()} hero${heroCap() > 1 ? 'es' : ''} can fight (${eqN}/${heroCap()} equipped)${heroCap() < 2 ? ' · a second slot opens after level ' + HERO_SLOT2_LV : ''}. Hero cards come from boss wins, chests, the Battle Pass, or straight from here for gems.</p>`;
  if (activeCombos().length) $('heroList').insertAdjacentHTML('afterbegin', comboNote());
  $('heroList').insertAdjacentHTML('afterbegin', `<div class="hbonus">HERO BONUS <b>+${Math.round(heroBonus() * 100)}%</b><small>every owned hero adds ${TUNE.hbn}% per level to all your troops</small></div>`);
  for (const b of $('heroList').querySelectorAll('[data-hd], .hcard .hn')) b.onclick = () => { const k = b.dataset.hd || HKEYS.find(h => b.textContent.startsWith(HEROES[h].name)); heroOpen = heroOpen === k ? null : k; renderHeroes(); };
  for (const b of $('heroList').querySelectorAll('[data-up]')) b.onclick = () => { const r = heroLevelUp(b.dataset.up); if (r === 'gold') { toast('Not enough gold'); return; } if (r) return; sfx('merge'); save(); renderHeroes(); refreshUI(); };
  for (const b of $('heroList').querySelectorAll('[data-cards]')) b.onclick = () => { const st = S.heroes[b.dataset.cards], n = heroCardNeed(st.l) - (st.cards || 0), g = n * CARD_GEMS;
    if (n <= 0) return; if (S.gems < g) { toast('Not enough gems'); return; } S.gems -= g; st.cards = (st.cards || 0) + n; sfx('merge'); toast('+' + n + ' ' + HEROES[b.dataset.cards].name + ' cards: ready to level up'); save(); renderHeroes(); refreshUI(); };
  for (const b of $('heroList').querySelectorAll('[data-buy]')) b.onclick = () => { const k = b.dataset.buy, H = HEROES[k]; if (!heroForSale(k)) return; if (S.coins < H.price) { toast('Not enough gold'); return; } S.coins -= H.price; S.heroes[k].own = true; S.heroes[k].eq = equipped().length < heroCap(); sfx('merge'); MT('hero'); toast(H.name + ' joined your army!'); save(); renderHeroes(); refreshUI(); runTips(500); };
  for (const b of $('heroList').querySelectorAll('[data-eq]')) b.onclick = () => { const k = b.dataset.eq, st = S.heroes[k], on = equipped().includes(k);
    if (!on) { const eqd = equipped(); if (eqd.length >= heroCap()) { if (heroCap() > 1) { toast('Only 2 heroes can fight'); return; } for (const h of eqd) { S.heroes[h].eq = false; S.heroes[h].pos = null; } } for (const h of HKEYS) if (h !== k && !eqd.includes(h)) S.heroes[h].eq = false; } // one slot: equipping swaps
    st.eq = !on; st.pos = null; sfx('buy'); save(); renderHeroes(); refreshUI(); if (!on && activeCombos().length) toast('Combo! ' + activeCombos().map(c => c.name).join(', ')); };
}
$('heroBtn').addEventListener('click', () => { if (state !== 'prep') return; renderHeroes(); $('heroModal').style.display = 'flex'; });
// Banner March and the Forge open from the lobby; closing returns there
let backToLobby = false;
window.openGlory = lobby => { if (state === 'battle') return; backToLobby = !!lobby; renderGlory(); $('gloryModal').style.display = 'flex'; requestAnimationFrame(() => { const P = $('gloryList').querySelector('.bm-pole:not(.bm-lvpole)'), m = P && (P.querySelector('.bm-flag.ready') || P.querySelector('.bm-flag.here')); if (m) m.scrollIntoView({ inline: 'center', block: 'nearest' }); }); };
window.openFusion = lobby => { if (state === 'battle') return; backToLobby = !!lobby; fuseSel = [];
  if (S.tips && S.tips.forge && !S.tips.forgepick && !S.bench.length) { const l = Math.max(1, recruitLvl() - 1); S.bench.push({ t: 'pike', l }, { t: 'archer', l }); save(); toast('Two spare squads to try the Forge'); } // free trial
  renderFusion(); $('fusionModal').style.display = 'flex'; runTips(); };
const closeMeta = id => { $(id).style.display = 'none'; if (backToLobby && window.Meta && window.Meta.showLobby) window.Meta.showLobby(); backToLobby = false; };
$('gloryClose').addEventListener('click', () => closeMeta('gloryModal'));
document.addEventListener('pointerdown', e => { if (e.target.closest('button, .bc, .fu-t, .chest, [data-mu]')) { stopCheer(); sfx('tap'); } }, true);
function renderAudioBtns() { const a = AUD(); for (const el of document.querySelectorAll('.st-seg')) for (const b of el.children) b.classList.toggle('on', +b.dataset.v === (el.dataset.k === 'music' ? a.music : a.sound ? 1 : 0)); }
function setAudio(k, v) { if (!S.meta) S.meta = {}; if (!S.meta.settings) S.meta.settings = {}; const st = S.meta.settings; if (k === 'music') { st.musicLvl = v; st.music = v > 0; } else st.sound = v === 1; save(); if (!AC) acInit(); applyAudio(); renderAudioBtns(); }
for (const el of document.querySelectorAll('.st-seg')) for (const b of el.children) b.addEventListener('click', () => setAudio(el.dataset.k, +b.dataset.v));
$('setBtn').addEventListener('click', () => { renderAudioBtns(); $('setModal').style.display = 'flex'; });
$('setClose').addEventListener('click', () => { $('setModal').style.display = 'none'; });
$('setNew').addEventListener('click', () => { $('setModal').style.display = 'none'; $('resetBtn').click(); });
document.addEventListener('pointerdown', () => { if (!AC) { try { acInit(); } catch (e) {} } else if (AC.state === 'suspended') AC.resume(); }, { capture: true }); // music needs a first tap
$('supplyBtn').addEventListener('click', openSupply); $('supplyClose').addEventListener('click', () => closeMeta('supplyModal'));
$('supplyGemBtn').addEventListener('click', () => buySupply('gems')); $('supplyGoldBtn').addEventListener('click', () => buySupply('gold'));
$('hornBtn').addEventListener('click', () => { if (state === 'prep') window.openHorn(false); });
$('hornClose').addEventListener('click', () => { if (hornMode) { leaveHorn(); return; } closeMeta('hornModal'); });
// leaving the War Horn: back to the campaign level, with the same card as on the way in so the switch is clear
function leaveHorn(toLobby) {
  if (!hornMode || state !== 'prep') return; raidW = 0; hornMode = false; E = genEnemy(S.level); $('hornModal').style.display = 'none'; backToLobby = false; refreshUI();
  if (!toLobby) mapCard('CAMPAIGN', 'Level ' + S.level + ' · ' + MAPS[mapIdx(S.level)].name, 'Back to your campaign');
  if (toLobby && window.Meta && window.Meta.showLobby) window.Meta.showLobby();
}
$('raidLeave').addEventListener('click', () => leaveHorn(false));
let mapCardT = 0;
function mapCard(title, sub, note) { // full-screen title card over the map switch. CAMPAIGN and WAR HORN have no picture: their old screenshots showed someone else's army, so your own army shows through the dark instead
  const c = $('mapCard'), art = { 'THE ABYSS': 'mode_abyss', 'ENDLESS': 'mode_endless' }[title] || (title === 'WORLD BOSS' && B && B.wboss ? 'mode_boss' + WB_BOSSES.indexOf(B.wboss.b) : '');
  c.style.backgroundImage = art ? `radial-gradient(ellipse at 50% 50%,rgba(10,8,6,.5),rgba(5,4,3,.9)),url(assets/ui/${art}.webp)` : ''; c.querySelector('b').textContent = title; c.querySelector('span').textContent = sub; c.querySelector('small').textContent = note || '';
  c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); clearTimeout(mapCardT); mapCardT = setTimeout(() => c.classList.remove('on'), 2100);
}
$('gloryBtn2').addEventListener('click', () => { if (state === 'prep') window.openGlory(false); });
$('templeBtn').addEventListener('click', () => { if (state === 'prep') window.openFusion(false); });
$('fusionClose').addEventListener('click', () => closeMeta('fusionModal'));
// CAMP: tapping opens the camp card (timers + what is waiting); COLLECT inside it pays out
let sessS = 0; // seconds the game has been open and on screen this session (same rule as the hour reward)
const cpMS = n => Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0');
const cpHM = n => n >= 3600 ? Math.floor(n / 3600) + 'h ' + Math.floor(n % 3600 / 60) + 'm' : Math.floor(n / 60) + 'm ' + (n % 60) + 's';
function renderCamp() {
  const left = 3600 - (S.onS || 0), g = idleGold() + onlineH() * ONLINE_GOLD, gm = onlineH() * ONLINE_GEMS;
  $('cpNext').textContent = onlineH() >= ONLINE_CAP ? 'FULL' : cpMS(left); $('cpBar').style.width = Math.min(100, (S.onS || 0) / 36) + '%';
  $('cpRwG').textContent = fmt(ONLINE_GOLD);
  $('cpOpen').textContent = cpHM(sessS); $('cpHours').textContent = onlineH() + ' / ' + ONLINE_CAP; $('cpIdle').textContent = (Math.floor(idleHours() * 10) / 10) + 'h / ' + IDLE_CAP_H + 'h';
  $('cpG').textContent = fmt(g); $('cpM').textContent = gm; $('cpCollect').classList.toggle('dis', g <= 0 && gm <= 0);
}
$('campBtn').addEventListener('click', () => { if (state !== 'prep') return; renderCamp(); $('campModal').style.display = 'flex'; });
$('cpClose').addEventListener('click', () => { $('campModal').style.display = 'none'; });
$('cpCollect').addEventListener('click', () => { const r = claimIdle(); if (r) { toast('Camp: +' + fmt(r.g) + ' gold' + (r.gm ? ' and +' + r.gm + ' gems' : '')); sfx('buy'); refreshUI(); $('campModal').style.display = 'none'; } else toast('Nothing to collect yet: the next hour reward is in ' + cpMS(3600 - (S.onS || 0))); });
$('heroClose').addEventListener('click', () => { $('heroModal').style.display = 'none'; });
$('heroX').addEventListener('click', () => $('heroClose').click());

// ---------- first-time coach (level 1 only): recruit -> place -> merge -> battle ----------
const COACH = [
  ['recruitBtn', 'Tap <b>RECRUIT</b> to hire a new squad.', 'Pick the first squad: it is the cheapest. You start with 60k gold.'],
  [null, '<b>Drag</b> a squad to another square.', 'Follow the arrow. Pikes hold the front line; archers shoot from behind them.'],
  [null, 'Drag a squad onto a <b>matching</b> one to merge them.', 'Follow the arrow. Same troop and same number on the star: the merged squad is twice as strong.'],
  ['battleBtn', 'Tap <b>BATTLE</b>. Your army fights on its own.', 'Win to earn gold, then recruit and merge again.']];
function tutHint() { // the two cells the coach's arrow joins: place step = back squad to the row behind the front; merge step = a matching pair
  if (S.tut === 1) { let i = -1; S.grid.forEach((g, k) => { if (g) i = k; }); if (i < 0) return null; const ci = i % COLS; let j = -1, bd = 99;
    for (const r of [1, 0, 2]) { for (let c = 0; c < COLS; c++) { const k = r * COLS + c; if (!S.grid[k] && k !== i && Math.abs(c - ci) < bd) { bd = Math.abs(c - ci); j = k; } } if (j >= 0) break; }
    return j >= 0 ? { i, j } : null; }
  if (S.tut === 2) { for (let i = 0; i < NCELL; i++) { const a = S.grid[i]; if (!a) continue; for (let j = i + 1; j < NCELL; j++) { const b = S.grid[j]; if (b && b.t === a.t && b.l === a.l && a.l < MAXLV) return { i, j }; } } }
  return null;
}
function drawTutHand() { // dashed arrow from one square to the other, with a glowing 'finger' sliding along it
  if (!tutOn() || (S.tut !== 1 && S.tut !== 2) || drag || armyView || $('reveal').style.display === 'flex' || [...document.querySelectorAll('.modal')].some(m => m.style.display === 'flex')) return; const h = tutHint(); if (!h) return;
  const ca = cellCenter(h.i, false), cb = cellCenter(h.j, false), a = toScreen(toX(ca.x), 0.4, toZ(ca.y)), b = toScreen(toX(cb.x), 0.4, toZ(cb.y)); if (!a.ok || !b.ok) return;
  const d = Math.hypot(b.x - a.x, b.y - a.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2 - Math.max(46, d * 0.35);   // arc over the squads, high enough to clear the stars
  const bez = t => [(1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * cx + t * t * b.x, (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * cy + t * t * b.y];
  const k = (performance.now() / 1400) % 1, e = k < 0.75 ? k / 0.75 : 1, ee = e * e * (3 - 2 * e), [x, y] = bez(ee);
  g2.save(); g2.setLineDash([7, 6]); g2.lineWidth = 3; g2.strokeStyle = 'rgba(255,216,106,.9)'; g2.beginPath(); g2.moveTo(a.x, a.y); g2.quadraticCurveTo(cx, cy, b.x, b.y); g2.stroke(); g2.setLineDash([]);
  const an = Math.atan2(b.y - cy, b.x - cx); g2.fillStyle = 'rgba(255,216,106,.9)'; g2.beginPath(); g2.moveTo(b.x, b.y); g2.lineTo(b.x - 14 * Math.cos(an - 0.45), b.y - 14 * Math.sin(an - 0.45)); g2.lineTo(b.x - 14 * Math.cos(an + 0.45), b.y - 14 * Math.sin(an + 0.45)); g2.closePath(); g2.fill();
  g2.strokeStyle = '#ffd86a'; g2.lineWidth = 2.5; g2.beginPath(); g2.arc(b.x, b.y, 22 + 4 * Math.sin(performance.now() / 180), 0, 7); g2.stroke();
  g2.globalAlpha = k < 0.85 ? 1 : (1 - k) / 0.15; g2.fillStyle = 'rgba(255,255,255,.95)'; g2.shadowColor = '#ffd86a'; g2.shadowBlur = 16; g2.beginPath(); g2.arc(x, y, 11, 0, 7); g2.fill(); g2.restore();
}
function tutNext(n) { if (S.tut === n) { S.tut = n + 1; if (n === 2) toast('Merged! The new squad has one more star: twice as strong.'); } }
const tutOn = () => S.level === 1 && !!COACH[S.tut] && !raidW; // first-time coach is running
const tutDone = () => S.tut >= COACH.length || S.level > 1; // old saves finished the 3-step coach at tut 3
function renderCoach() {
  for (const el of document.querySelectorAll('.coachT')) el.classList.remove('coachT');
  if (tutOn() && !S.grid.some(Boolean) && !S.bench.length) { freshArmy(); S.tut = Math.min(S.tut, 1); save(); toast('Your starting squads are back'); } // never a board you cannot battle with
  if (S.tut === 2 && !mergePairs()) S.tut = 3; // nothing to merge: go straight to the battle step
  $('battleBtn').classList.toggle('coachOk', S.tut === 2); // merging is shown, not forced: BATTLE stays usable
  const step = COACH[S.tut], show = step && state === 'prep' && !armyView && !raidW && S.level === 1;
  document.body.classList.toggle('tut-on', !!show); // mandatory: only the button of the current step works
  const c = $('coach'); c.style.display = show ? 'block' : 'none'; if (!show) return;
  c.innerHTML = '<i>' + (S.tut + 1) + '</i>' + step[1] + '<small>' + step[2] + '</small>';
  if (step[0]) $(step[0]).classList.add('coachT');
}
// ---------- cavalry lesson: right after Horsemen join from Banner March, two campaign fights teach the lanes ----------
// 1: a borrowed veteran Horsemen squad stands in a column the enemy pikes block. Drag it to a green lane, BATTLE, see BREAKTHROUGH.
// 2: enemy Horsemen charge down their columns. Put Pikemen in front of the red lanes, BATTLE, see BLOCKED.
// Each step is done once it happened in a fight (a breakthrough by the borrowed squad / an enemy charge blocked); otherwise it comes back.
const cavLesson = () => S.cavTut === 1 || S.cavTut === 2 ? S.cavTut : 0;
const lessonOn = () => !!cavLesson() && !/view=sim/.test(location.hash) && !raidW && !hornMode && !abyssRun;
function lessonEnemy(L, step) { // a hand-made formation at 80% of the level's strength (genEnemy, js/save.js)
  const g = Array(NCELL).fill(null), put = (r, c, t) => { g[r * COLS + c] = { t, l: 1 }; }; // the enemy front is its last row (6)
  // step 2: the Horsemen stand where your army is open (no pike first in that column), so there is something to fix; two of them, far apart
  const open = [1, 5, 0, 6, 2, 4, 3].filter(c => chargeLane(c, S.grid, false).kind === 'through'), cav = (open.length ? open : [1, 5]).slice(0, 2);
  for (let c = 0; c < COLS; c++) {
    if (step === 1) { put(6, c, c === 2 || c === 4 ? 'pike' : 'guard'); put(5, c, 'archer'); if (c > 0 && c < 6) put(4, c, 'archer'); } // pikes in two columns, archers behind everyone
    else { put(6, c, cav.includes(c) ? 'cavalry' : 'guard'); put(5, c, 'archer'); put(4, c, 'archer'); } // two Horsemen squads up front
  }
  const unit = g.reduce((a, x) => a + (x ? TYPES[x.t].pts : 0), 0), l = Math.max(1, Math.min(MAXLV, Math.round(Math.log2(Math.max(1, enemyPoints(L) * 0.8 / unit))) + 1));
  for (const x of g) if (x) x.l = l;
  g.theme = ''; g.label = step === 1 ? 'Lesson: ride through to their archers' : 'Lesson: stop their Horsemen with Pikemen'; return g;
}
if (lessonOn() && S.level % 5) E = genEnemy(S.level); // the first enemy was made in js/save.js, before this file loaded: a lesson in progress needs its formation back
function ensureLoan() { // lesson 1: a veteran Horsemen squad on loan, standing in front of the enemy pikes in column 2 (row 0)
  if (S.grid.some(g => g && g.loan)) return; const ls = S.grid.filter(g => g && !g.loan).map(g => g.l), l = ls.length ? Math.round(ls.reduce((a, b) => a + b, 0) / ls.length) : recruitLvl();
  const i = 2; if (S.grid[i]) S.cavLift = S.grid[i]; // whatever stood there waits aside and comes back after the fight
  S.grid[i] = { t: 'cavalry', l: Math.max(1, Math.min(MAXLV, l)), loan: 1 }; save();
}
function dropLoan() { S.grid = S.grid.map(g => g && g.loan ? null : g); if (S.cavLift) { const k = S.grid.indexOf(null); if (k >= 0) S.grid[k] = S.cavLift; else if (S.bench.length < BENCH_MAX) S.bench.push(S.cavLift); S.cavLift = null; } }
function lessonAfterFight() { // finishBattle (js/battle.js): did the lesson's thing happen?
  if (!cavLesson() || B.raid || B.wboss || B.abyss) return;
  if (S.cavTut === 1) { if (B.units.some(u => u.loan && u.s.brk)) { S.cavTut = 2; setTimeout(() => toast('Breakthrough! Next: stopping enemy Horsemen'), 900); } dropLoan(); }
  else if (B.units.some(u => u.team === 1 && u.t === 'cavalry' && u.s.blocked)) { S.cavTut = 3; setTimeout(() => toast('Lesson done: Horsemen ride open lanes, Pikemen close them'), 900); }
}
function renderCavLesson() {
  const step = cavLesson(); if (!step || !lessonOn() || state !== 'prep' || armyView || tutOn() || !E || !E.label || !/^Lesson/.test(E.label)) return;
  if (step === 1) ensureLoan();
  let n, txt, sub, go;
  if (step === 1) { const i = S.grid.findIndex(g => g && g.loan), k = i >= 0 ? chargeLane(i % COLS, E, true).kind : 'none'; go = k === 'through';
    n = go ? 2 : 1; txt = go ? 'Green lane: they will <b>break through</b> to the archers. Tap <b>BATTLE</b>.' : '<b>Horsemen charge straight down their own column.</b> Drag them to a lane with a <b>green</b> arrow.';
    sub = go ? 'They hit the first archers hard, stun them for a second, then hunt the rest of the back line.' : 'A Pikemen squad in the way stops the charge: red arrow, BLOCKED. This veteran squad is on loan for one fight.'; }
  else { const open = E.map((g, i) => g && g.t === 'cavalry' ? i : -1).filter(i => i >= 0 && chargeLane(i % COLS, S.grid, false).kind === 'through'); go = !open.length;
    n = go ? 2 : 1; txt = go ? 'Every charge meets pikes: <b>BLOCKED</b>. Tap <b>BATTLE</b>.' : 'Enemy <b>Horsemen</b> charge down the <b>red</b> lanes into your army. Put <b>Pikemen</b> in front of them.';
    sub = go ? 'Pikemen also hit big troops, like Horsemen, 1.5x harder.' : 'Only Pikemen stop a charge. Move a Pikemen squad into the column, in front of everything else there.'; }
  const c = $('coach'); c.innerHTML = '<i>' + n + '</i>' + txt + '<small>' + sub + '</small>'; c.style.display = 'block'; if (go) $('battleBtn').classList.add('coachT');
}
function drawCavLesson() { // the lanes the lesson talks about, without holding anything
  if (!cavLesson() || !lessonOn() || armyView || !E || !E.label || !/^Lesson/.test(E.label)) return;
  if (S.cavTut === 1) S.grid.forEach((g, i) => { if (g && g.loan && !(drag && drag.i === i)) { const c = cellCenter(i, false); myLane(c.x, c.y, i % COLS); } });
  else E.forEach((g, i) => { if (g && g.t === 'cavalry') foeLane(i); });
}
// ---------- tips after the first battle: each feature is shown once, when the player reaches its level ----------
// act: the player must tap the highlighted thing (the tip moves on by itself); otherwise a Next button
const TIPS = [
  { id: 'camp', lv: 2, sel: '.mu-next', t: 'Your camp', x: 'You come back here between battles. The card shows your army against the next enemy. Tap BATTLE to fight the next level.' },
  { id: 'pass', lv: 2, sel: '[data-mu="open-pass"]', t: 'Battle Pass reward', x: 'Pass missions fill the Battle Pass, and a tier is ready. Tap Pass.', act: 1, when: () => !!document.querySelector('[data-mu="open-pass"] .mu-dot') },
  { id: 'passclaim', lv: 2, sel: '.mu-dialog [data-mu^="tier-"]:not([disabled])', t: 'Claim it', x: 'Tap the glowing reward to take it. Each tier pays gold, gems or hero cards.', act: 1, when: () => !!S.tips.pass },
  { id: 'missions', lv: 2, sel: '[data-mu="open-missions"]', t: 'Daily missions', x: 'A mission is done. Tap Missions.', act: 1, when: () => !!document.querySelector('[data-mu="open-missions"] .mu-dot') },
  { id: 'missionclaim', lv: 2, sel: '.mu-dialog [data-mu^="mission-"]:not([disabled])', t: 'Claim it', x: 'Tap CLAIM. Missions reset every day and pay gold and gems.', act: 1, when: () => !!S.tips.missions },
  { id: 'dialogclose', lv: 2, sel: '.mu-dialog [data-mu="close"]', t: 'Back to camp', x: 'Close this page to go back to your camp.', act: 1, when: () => (S.tips.passclaim || S.tips.missionclaim) && !!document.querySelector('.mu-dialog') },
  { id: 'herotab', lv: 2, sel: '[data-mu="tab-heroes"]', t: 'Heroes', x: 'Heroes fight next to your army and cast skills. Tap HEROES.', act: 1 },
  { id: 'heroopen', lv: 2, sel: '.mu-hero[data-mu="heroes"]', t: 'Open the Heroes page', x: 'Tap a hero to see all of them.', act: 1 },
  { id: 'herobuy', lv: 2, sel: '#heroList [data-buy="storm"]', t: 'Unlock your first hero', x: 'Stormcaller costs gold. Tap RECRUIT HERO: he joins the fight right away.', act: 1, when: () => heroForSale('storm') && S.coins >= HEROES.storm.price },
  { id: 'herocards', lv: 2, sel: '#heroList .hcard:not(.locked) .hcards', t: 'Level up with hero cards', x: 'Fill this bar with hero cards, then tap LEVEL UP (it costs a little gold). Cards come from boss wins every 5 levels, chests, Banner March, the Battle Pass, missions and the War Horn. Missing cards can also be bought here with gems.', when: () => HKEYS.some(heroUnlocked) },
  { id: 'campgo', lv: 3, sel: '[data-mu="fight"]', t: 'Camp treasury', x: 'Your camp treasury is on the battle screen. Tap BATTLE below to open it.', act: 1, when: () => !S.tips.campbtn }, // CAMP lives on the battle screen, not here: lead the player to it
  { id: 'campbtn', lv: 3, sel: '#campBtn', t: 'Camp treasury', x: 'Every full hour you play adds ' + fmt(ONLINE_GOLD) + ' gold here, and the treasury fills with gold while you are away (up to ' + IDLE_CAP_H + ' hours). Tap CAMP.', act: 1 },
  { id: 'campinfo', lv: 3, sel: '#campModal .cp-card', pos: 'top', t: 'The hour timer', x: 'This bar fills while the game is open. At 60:00 the reward drops into your camp. Tap COLLECT to take everything that is waiting.', when: () => !!S.tips.campbtn },
  { id: 'supply', lv: 4, sel: '[data-mu="supply"]', t: 'Free supply chest', x: 'A free chest every ' + SUPPLY_H + ' hours. Tap it to open it.', act: 1, when: () => supplyLeft() === 0 },
  { id: 'supplyok', lv: 4, sel: '#chestOk', t: 'Take the loot', x: 'Tap COLLECT. Come back every ' + SUPPLY_H + ' hours for the next one.', act: 1, when: () => !!S.tips.supply },
  { id: 'wheel', lv: 4, sel: '[data-mu="open-wheel"]', t: 'Wheel', x: 'One free spin every day. Tap the Wheel.', act: 1, when: () => !(S.meta && S.meta.daily && S.meta.daily.spin) },
  { id: 'spin', lv: 4, sel: '[data-mu="spin"]:not([disabled])', t: 'Spin it', x: 'Tap to spin. The prize is yours right away.', act: 1, when: () => !!S.tips.wheel },
  { id: 'horn', lv: 6, sel: '[data-mu="mode-horn"]', t: 'War Horn', x: 'Ten waves of raiders. Every kill drops gold. Tap War Horn.', act: 1 },
  { id: 'horngo', lv: 6, sel: '#hornGo:not(.dis)', t: 'Try a wave for free', x: 'Your first attack is on the house. Tap ATTACK.', act: 1, when: () => !!S.tips.horn },
  { id: 'hornfight', lv: 6, sel: '#battleBtn', t: 'Defend the walls', x: 'Place your squads, then tap BATTLE. You keep all the gold your army loots.', act: 1, when: () => !!raidW },
  { id: 'modes2', lv: 6, sel: '[data-mu="tab-camp"]', t: 'Now the Forge', x: 'Tap CAMP to try The Forge.', act: 1, when: () => !!S.tips.horngo && !S.tips.forge && !tipVis(document.querySelector('[data-mu="mode-temple"]')) },
  { id: 'forge', lv: 6, sel: '[data-mu="mode-temple"]', t: 'The Forge', x: 'Turn squads you do not need into the troop you want. Tap The Forge.', act: 1, when: () => !!S.tips.horngo },
  { id: 'forgepick', lv: 6, sel: '#fusionList .fu-t', t: 'Pick a spare squad', x: 'Squads in your reserve can be burned into heat. Tap one.', act: 1, when: () => !!S.tips.forge },
  { id: 'forgeburn', lv: 6, sel: '#fuseBtn:not(.dis)', t: 'Burn it', x: 'Tap BURN to turn the picked squads into heat.', act: 1, when: () => !!S.tips.forgepick },
  { id: 'forgemake', lv: 6, sel: '#fusionList .fg-opt:not(.dis)', t: 'Forge a squad', x: 'The heat bar is full enough: tap the troop you want. It joins your army.', act: 1, when: () => !!S.tips.forgeburn },
  { id: 'quests', lv: 6, sel: '[data-mu="open-quests"]', t: 'Quests', x: 'Long goals with big rewards. Check them when you reach new levels.' },
  { id: 'shop', lv: 8, sel: '[data-mu="tab-shop"]', t: 'Shop', x: 'Daily deals, Legend Chests and gold for gems.' },
  { id: 'army', lv: 8, sel: '[data-mu="tab-army"]', t: 'Army', x: 'Every squad you own, and the War Camp to upgrade troop types.' }];
// a new troop opens (levels 40/80/120/160): a forced walk to Banner March to claim it, then a note. No skip button.
for (const t of Object.keys(UNLOCK).reverse()) { const n = TYPES[t].name, lv = UNLOCK[t], got = () => !!(S.troops || {})[t];
  TIPS.unshift(
    { id: 'tr_' + t + '_b', lv, force: 1, sel: '#backBtn', t: 'New troop: ' + n, x: n + ' are waiting for you in Banner March. Tap here to go to your camp.', act: 1, when: () => !got() && !(window.Meta && Meta.isOpen()) },
    { id: 'tr_' + t + '_t', lv, force: 1, sel: '[data-mu="tab-camp"]', t: 'New troop: ' + n, x: 'Tap CAMP.', act: 1, when: () => !got() && !tipVis(document.querySelector('[data-mu="mode-glory"]')) },
    { id: 'tr_' + t, lv, force: 1, sel: '[data-mu="mode-glory"]', t: 'New troop: ' + n, x: n + ' are waiting for you in Banner March. Tap Banner March to take them.', act: 1, when: () => !got() },
    { id: 'tr_' + t + '_c', lv, force: 1, sel: '#gloryList [data-tc="' + t + '"]', t: 'Claim ' + n, x: 'Tap CLAIM. A level 1 squad of ' + n + ' joins your army.', act: 1, when: () => !got() },
    { id: 'tr_' + t + '_n', lv, force: 1, sel: '#gloryList .bm-lvpole', pos: 'top', t: n + ' joined', x: 'Your ' + n + ' start at level 1: merge two equal squads to level them up. From now on ' + n + ' also come from your normal chests, recruits and the shop.', when: () => got() });
}
let tipCur = null, tipT = null;
const tipVis = el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (!!el.closest('.mu-dialog') || r.bottom > 0 && r.top < innerHeight); }; // inside a lobby page it is scrolled into view when shown
const tipBlocked = () => $('reveal').style.display === 'flex';
const tipHit = el => { if (el.closest('.mu-dialog')) return true; const r = el.getBoundingClientRect(); // something (the camp, a screen) drawn over the target hides it: wait for it to show
  const hit = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2).find(e => !e.closest('#tipLayer')); return !!hit && (el === hit || el.contains(hit) || hit.contains(el)); };
const tipOnTop = el => tipHit(el) && tipOnTop0(el);
const tipOnTop0 = el => { const ms = [...document.querySelectorAll('.modal')].filter(m => m.style.display === 'flex'); if (ms.length) return ms.some(m => m.contains(el)); const dl = [...document.querySelectorAll('.mu-dialog')].find(tipVis); return dl ? dl.contains(el) : true; }; // inside the popup that is open, if any
const tipsPending = justReached => !/view=sim/.test(location.hash) && TIPS.some(t => !(S.tips || {})[t.id] && (justReached ? S.level === t.lv : S.level >= t.lv) && (!t.when || t.when())); // justReached: only a feature that opens on this very level
function tipHide() { tipCur = null; const L = $('tipLayer'); if (L) L.style.display = 'none'; }
document.addEventListener('click', e => { if (e.target.closest('#cpClose,#cpCollect,#heroX,#hornClose,#fusionClose,#supplyClose,#gloryClose,#heroClose,[data-mu="close"],[data-mu^="tier-"],[data-mu^="mission-"]')) runTips(500, true); }); // a popup closed: the next tip may live in the camp
function runTips(delay, toLobby) { // toLobby: after a 'tap it' tip, go back to the camp if the next tip lives there
  clearTimeout(tipT); tipT = setTimeout(() => {
    if (/view=sim/.test(location.hash) || state !== 'prep' || !tutDone() || tipBlocked()) return tipHide();
    S.tips = S.tips || {}; const t = TIPS.find(t => !S.tips[t.id] && S.level >= t.lv && (!t.when || t.when()) && [...document.querySelectorAll(t.sel)].some(el => tipVis(el) && tipOnTop(el)));
    if (!t) { tipHide(); if (toLobby && !raidW && tipsPending() && window.Meta && !window.Meta.isOpen() && ![...document.querySelectorAll('.modal')].some(m => m.style.display === 'flex')) window.Meta.showLobby(); return; } tipShow(t);
  }, delay == null ? 350 : delay);
}
function tipShow(t) {
  let L = $('tipLayer'); if (!L) { L = document.createElement('div'); L.id = 'tipLayer'; L.innerHTML = '<div class="tip-hole"></div><div class="tip-box"><b></b><p></p><div class="tip-row"><button class="tip-skip">Skip tips</button><button class="gold green tip-next">NEXT</button></div></div>'; document.body.appendChild(L);
    L.querySelector('.tip-next').onclick = () => { if (tipCur) { S.tips[tipCur.id] = 1; save(); } tipHide(); runTips(150); };
    L.querySelector('.tip-skip').onclick = () => { for (const x of TIPS) if (S.level >= x.lv && !x.force) S.tips[x.id] = 1; save(); tipHide(); };
    document.addEventListener('click', e => { if (tipCur && tipCur.act && e.target.closest && e.target.closest(tipCur.sel)) { S.tips[tipCur.id] = 1; save(); tipHide(); runTips(450, true); } }, true);
    addEventListener('resize', () => { if (tipCur) tipShow(tipCur); });
    // the highlight stays on its target while the page scrolls (it used to stay put on the screen and slide off the thing it pointed at)
    let raf = 0; addEventListener('scroll', () => { if (tipCur && !raf) raf = requestAnimationFrame(() => { raf = 0; tipPlace(); }); }, { capture: true, passive: true }); }
  tipCur = t; const el = [...document.querySelectorAll(t.sel)].find(el => tipVis(el) && tipOnTop(el)) || document.querySelector(t.sel); if (el.closest('.mu-dialog')) el.scrollIntoView({ block: 'center' });
  tipEl = el; box0(L, t); tipPlace();
}
let tipEl = null;
function box0(L, t) { const box = L.querySelector('.tip-box'); box.querySelector('b').textContent = t.t; box.querySelector('p').textContent = t.x; L.querySelector('.tip-next').style.display = t.act ? 'none' : ''; L.querySelector('.tip-skip').style.display = t.force ? 'none' : ''; }
function tipPlace() {
  const L = $('tipLayer'), t = tipCur; if (!L || !t) return;
  if (!tipEl || !tipEl.isConnected) tipEl = [...document.querySelectorAll(t.sel)].find(tipVis) || null; // the lobby redraws its pages: find the target again
  const el = tipEl; if (!el) return;
  const r = el.getBoundingClientRect(), pad = 6, hole = L.querySelector('.tip-hole'), box = L.querySelector('.tip-box');
  Object.assign(hole.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
  const below = t.pos === 'top' ? false : r.top + r.height / 2 < innerHeight / 2;
  if (t.pos === 'top') { box.style.top = '86px'; box.style.bottom = ''; L.classList.toggle('act', !!t.act); L.style.display = 'block'; return; }
  box.style.top = below ? Math.min(innerHeight - 170, r.bottom + 14) + 'px' : ''; box.style.bottom = below ? '' : Math.min(innerHeight - 170, innerHeight - r.top + 14) + 'px';
  L.classList.toggle('act', !!t.act); L.style.display = 'block';
}
function refreshUI() {
  const L = (state === 'battle' || state === 'result') && B ? B.lvl : S.level, boss = L % 5 === 0;
  const inGame = state !== 'title';
  $('raidBar').style.display = hornMode && state === 'prep' && !armyView ? 'flex' : 'none'; if (hornMode) $('raidBarS').textContent = (raidW ? 'Wave ' + raidW + ' of ' + HORN_N : 'No attacks left') + ' · ' + MAPS[DESERT_MI].name;
  $('hornClose').textContent = hornMode ? 'LEAVE WAR HORN' : 'CLOSE';
  $('top').style.display = $('bottom').style.display = inGame ? 'flex' : 'none';
  $('title').style.display = inGame ? 'none' : 'flex';
  $('hint').style.display = 'none';
  $('backBtn').classList.toggle('hide', state !== 'prep');
  $('autoRunBtn').style.display = inGame && !armyView ? 'flex' : 'none'; $('autoRunBtn').classList.toggle('inbar', state === 'prep');
  $('lvlNum').textContent = L; $('shield').className = 'shield' + (boss ? ' boss' : '');
  $('lvlTitle').textContent = boss ? 'BOSS BATTLE' : 'LEVEL ' + L; $('lvlTitle').className = boss ? 'boss' : '';
  if (abyssRun || (B && B.abyss)) { $('lvlNum').textContent = abyssRun ? abyssRun.wave : B.abyss; $('lvlTitle').textContent = (abyssRun || B).endless ? 'ENDLESS ' + $('lvlNum').textContent : 'ABYSS ' + $('lvlNum').textContent + '/' + ABYSS_N; $('lvlTitle').className = 'boss'; }
  abyssUI(); if (B && B.wboss) { $('lvlTitle').textContent = 'WORLD BOSS'; $('lvlTitle').className = 'boss'; }
  const rw = raidW || (B && B.raid); if (rw) { $('lvlNum').textContent = rw; $('lvlTitle').textContent = 'WAVE ' + rw + '/' + HORN_N; $('lvlTitle').className = 'boss'; }
  $('raidLoot').style.display = state === 'battle' && B && B.raid ? 'flex' : 'none';
  $('mapName').textContent = MAPS[mapNow(L)].name; $('coins').textContent = fmt(S.coins); $('gems').textContent = fmt(S.gems);
  $('chests').style.display = 'none';
  $('heroBtn').style.visibility = $('supplyBtn').style.visibility = $('campBtn').style.visibility = state === 'prep' && !armyView ? 'visible' : 'hidden'; if (!S.idleT) S.idleT = Date.now(); $('campAmt').textContent = fmt(idleGold() + onlineH() * ONLINE_GOLD); $('campGem').textContent = onlineH() ? '+' + onlineH() * ONLINE_GEMS : ''; $('campBtn').classList.toggle('full', idleHours() >= IDLE_CAP_H || onlineH() > 0);
  if (state === 'prep' && checkDaily()) { renderChests(); toast('Daily reward: a free Gold Chest!'); }
  $('gloryBtn2').classList.toggle('ready', gloryReady() > 0); { const h = hornState(); $('hornBtn').classList.toggle('ready', h.left > 0 && h.wave <= HORN_N); } renderSupply(); $('titleLv').lastChild.textContent = S.level; $('heroBtn').classList.toggle('buyable', HKEYS.some(k => heroForSale(k) && S.coins >= HEROES[k].price));
  const nb = nextBattlePower(), pp = nb.mine, ep = nb.enemy; // same figure as the lobby ('Your army ⚔ vs Enemy ⚔')
  $('power').textContent = B && B.wboss ? B.wboss.b.move.split(':')[0] + ' every ' + B.wboss.every + ' s' : '⚔ ' + fmtPow(pp) + ' vs ' + fmtPow(ep); $('power').style.color = pp >= ep ? '#9be37a' : '#ff9a8f';
  const prep = state === 'prep';
  $('shop').style.display = prep ? 'contents' : 'none'; $('battleBtn').style.display = prep ? 'block' : 'none'; $('bbar').style.display = prep ? 'none' : 'flex';
  const full = !roomFor(), rc = tierCost(0);
  $('recCost').textContent = '★' + recruitLvl() + ' · ' + fmt(rc);
  $('recruitBtn').className = 'pbtn' + (full || S.coins < rc ? ' dis' : '');
  $('gemBtn').className = 'gold' + (full || S.gems < GEM_RECRUIT ? ' dis' : '');
  $('withdrawBtn').className = 'gold green' + (S.grid.some(Boolean) ? '' : ' dis');
  $('bottom').classList.toggle('prep', prep);
  $('bhud').style.display = (state === 'battle' || state === 'result') && B ? 'flex' : 'none';
  if (!prep) armyView = false;
  $('armyPanel').style.display = armyView ? 'flex' : 'none';
  $('armyTop').style.display = armyView ? 'flex' : 'none';
  if (armyView) { $('bottom').style.display = 'none'; $('chests').style.display = 'none'; $('hint').style.display = 'none'; $('power').style.visibility = 'hidden'; renderArmy(pp); } else $('power').style.visibility = '';
  { const tl = state === 'prep' && !armyView && !hornMode && !abyssRun && E && E.label ? E.label : '', bg = E && E.some(g => g && g.bg);
    const txt = [bg ? 'Warlord with two bodyguards: break them to expose him' : '', tl].filter(Boolean).join(' · ');
    $('threat').style.display = state === 'prep' && !armyView && !hornMode && !abyssRun && txt ? 'block' : 'none'; $('threat').textContent = '⚠ ' + txt; dailyLine(); }
  { const u = canUndo(); $('undoBtn').textContent = '↶ UNDO ' + (undoM && undoM.label || 'MERGE'); $('undoBtn').style.display = u && state === 'prep' && !armyView ? 'flex' : 'none'; $('undoBtn2').style.display = u && armyView ? '' : 'none'; }
  renderCoach(); renderCavLesson(); // last, so the button classes set above do not wipe its pulse
}
// ---------- War Camp: whole army, type upgrades, merge all ----------
function openArmy() { if (state !== 'prep') return; armyView = true; armySel = null; sfx('buy'); refreshUI(); }
function closeArmy() { armyView = false; armySel = null; refreshUI(); }
const STAR_COL = ['#8a93a8', '#6fbf4a', '#3f8fe8', '#7a5cff', '#6a7cff', '#e0a020', '#ff7a3a', '#ff4a6a', '#e05cff', '#ffd84a',
  '#ffb02e', '#ff8a1f', '#ff5a1f', '#ff2e3a', '#e8215f', '#c21f8f', '#8f28c8', '#5a3ae0', '#2f6ef0', '#1fa8e0', '#16c8b0', '#22d47a', '#9be33a', '#e8e23a', '#ffffff'];
function renderArmy(pp) {
  $('armyPow').textContent = fmtPow(pp); $('benchN').textContent = S.bench.length;
  $('mergeAllBtn').className = 'gold green' + (mergePairs() ? '' : ' dis');
  const order = S.bench.map((u, i) => ({ u, i })).sort((a, b) => b.u.l - a.u.l || UNITS.indexOf(a.u.t) - UNITS.indexOf(b.u.t));
  $('benchList').innerHTML = order.length ? order.map(({ u, i }) => `<div class="bc ${TYPES[u.t].rar}" data-b="${i}" title="${TYPES[u.t].name} Lv ${u.l}" style="background-image:url(${ICONS[u.t]})"><i style="--sc:${STAR_COL[u.l - 1]}">${u.l}</i>${isLocked(u) ? '<s class="lk">🔒</s>' : ''}${u.l >= 5 ? `<u class="rk r${u.l >= MAXLV ? 3 : u.l >= 15 ? 2 : 1}"></u>` : ''}</div>`).join('')
    : '<div class="bempty">Reserve is empty — recruits go here when the field is full. Drag a squad here to bench it.</div>';
  for (const el of $('benchList').querySelectorAll('.bc')) { let lp = 0, held = false; // long press: lock / unlock
    el.onpointerdown = () => { held = false; clearTimeout(lp); lp = setTimeout(() => { held = true; toggleLock(S.bench[+el.dataset.b]); }, 520); };
    el.onpointerup = el.onpointerleave = el.onpointercancel = () => clearTimeout(lp);
    el.oncontextmenu = e => e.preventDefault();
    el.onclick = () => { if (held) { held = false; return; } // deploy to the best free cell
    const i = +el.dataset.b, u = S.bench[i]; if (!u) return; const j = placeUnit(u.t, u.l);
    if (j < 0) { toast('The field is full'); return; }
    if (u.lk != null) S.grid[j].lk = u.lk; S.bench.splice(i, 1); const c = cellCenter(j, false); ring(c.x, c.y, 50, 0xffd870); sfx('buy'); save(); refreshUI();
  }; }
  const gs = $('goalSel'), kinds = UNITS.filter(t => S.grid.concat(S.bench).some(g => g && g.t === t));
  gs.innerHTML = '<option value="">Next star goal…</option>' + kinds.map(t => `<option value="${t}"${S.goal === t ? ' selected' : ''}>${TYPES[t].name}</option>`).join('');
  $('goalTxt').textContent = goalText();
  const wl = UNITS.filter(t => unlocked(t)), w = S.wish || [];
  for (const k of [0, 1]) $('wish' + k).innerHTML = '<option value="">—</option>' + wl.map(t => `<option value="${t}"${w[k] === t ? ' selected' : ''}>${TYPES[t].name}</option>`).join('');
}
// ---- locked squads: a long press locks a squad; MERGE ALL, SELL and the Forge leave it alone. A squad at the cap (25) is locked
// until the player unlocks it (lk: 0 = the player unlocked it, 1 = locked).
const isLocked = g => !!g && (g.lk === 1 || (g.lk !== 0 && g.l >= MAXLV));
function toggleLock(g) { if (!g) return; const on = !isLocked(g); g.lk = on ? 1 : 0; sfx('tap'); buzz(25); toast(on ? '🔒 Locked: Merge All, selling and the Forge skip it' : 'Unlocked'); save(); refreshUI(); }
// ---- undo the last merge: free until the army changes any other way or a battle starts. It takes the merge back from the missions too.
let undoM = null;
const armySig = () => JSON.stringify([S.grid.map(g => g && g.t + g.l), S.bench.map(g => g.t + g.l)]);
const cloneArmy = () => ({ grid: S.grid.map(g => g && Object.assign({}, g)), bench: S.bench.map(g => Object.assign({}, g)) });
function rememberMerge(before, n) { undoM = { before, n, after: armySig() }; }
const canUndo = () => !!undoM && state === 'prep' && !abyssRun && !tutOn() && armySig() === undoM.after;
function undoMerge() { if (!canUndo()) { undoM = null; refreshUI(); return; } const u = undoM; undoM = null; S.grid = u.before.grid; S.bench = u.before.bench; if (u.heroes) for (const k in u.heroes) S.heroes[k].pos = u.heroes[k]; if (u.n) MT('merge', -u.n); sfx('buy'); toast(u.label === 'FLIP' ? 'Sides back as they were' : 'Merge undone'); save(); refreshUI(); }
// ---- next-star goal: the player picks one troop; the War Camp shows what its best squad needs for one more star
function goalText() { const t = S.goal; if (!t || !TYPES[t]) return 'Pick a troop to work on: the camp shows what its next star needs.';
  const all = S.grid.concat(S.bench).filter(g => g && g.t === t), name = TYPES[t].name; if (!all.length) return `No ${name} in your army yet.`;
  const top = Math.max(...all.map(g => g.l)); if (top >= MAXLV) return `${name} ★${MAXLV}: maxed. A second ★${MAXLV} squad is its own squad.`;
  const have = {}; for (const g of all) if (!isLocked(g) || g.l === top) have[g.l] = (have[g.l] || 0) + 1;
  let need = 1, l = top; const rl = recruitLvl(); // one more ★top makes ★top+1; walk down: each missing squad needs two from the level below
  while (l >= 1) { const h = l === top ? (have[l] || 0) - 1 : have[l] || 0; if (h >= need) return `${name} ★${top} → ★${top + 1}: ready, you have the ★${l} squads. Merge them.`; need -= Math.max(0, h); if (l <= rl) break; need *= 2; l--; }
  const forge = TYPES[t].rar !== 'common' && unlocked(t) ? ` The Forge makes ★${forgeLvl()} ${name}.` : '';
  return `${name} ★${top} → ★${top + 1}: short of ${need.toLocaleString()} × ★${l}${l <= rl ? ' squads (★' + l + ' is what a recruit gives now)' : ''}.${forge}`; }
function mergePairs() { const c = {}; let n = 0; for (const g of S.grid.concat(S.bench)) if (g && g.l < MAXLV && !isLocked(g)) { const k = g.t + g.l; c[k] = (c[k] || 0) + 1; } for (const k in c) n += Math.floor(c[k] / 2); return n; }
function mergeAll() { // pairs up equal squads on the field and in the reserve; field cells are kept first (locked squads stay out)
  if (state !== 'prep') return; let n = 0; const bench = S.bench.slice(), before = cloneArmy();
  for (let l = 1; l < MAXLV; l++) for (const t of UNITS) {
    const idx = []; S.grid.forEach((g, i) => { if (g && g.t === t && g.l === l && !isLocked(g)) idx.push({ g: i }); });
    idx.sort((a, b) => MELEE(t) ? a.g - b.g : b.g - a.g); // melee keeps the front cell, ranged the back cell
    bench.forEach((u, i) => { if (u && u.t === t && u.l === l && !isLocked(u)) idx.push({ b: i }); });
    while (idx.length >= 2) {
      const a = idx.shift(), b = idx.shift(); n++;
      if (b.g != null) S.grid[b.g] = null; else bench[b.b] = null;
      if (a.g != null) { S.grid[a.g] = { t, l: l + 1 }; pops[a.g] = now(); const cc = cellCenter(a.g, false); burst(cc.x, cc.y, [0xfff3a0, 0xffd34d, 0xffffff], 18, 4); ring(cc.x, cc.y, 60, 0xffd870); }
      else bench[a.b] = { t, l: l + 1 };
    }
  }
  S.bench = bench.filter(Boolean);
  if (!n) { toast('Nothing to merge'); return; }
  tutNext(1);
  sfx('merge'); MT('merge', n); rememberMerge(before, n); toast('Merged ' + n + (n > 1 ? ' pairs' : ' pair')); save(); refreshUI();
}
$('armyBtn').addEventListener('click', openArmy);
$('armyClose').addEventListener('click', closeArmy);
$('mergeAllBtn').addEventListener('click', mergeAll);
$('threat').addEventListener('click', () => { threatT = now(); sfx('tap'); });
for (const id of ['undoBtn', 'undoBtn2']) $(id).addEventListener('click', undoMerge);
for (const k of [0, 1]) $('wish' + k).addEventListener('change', e => { const w = (S.wish || []).slice(0, 2); w[k] = e.target.value || null; if (w[0] && w[0] === w[1]) w[1 - k] = null; S.wish = w.filter(Boolean).length ? w : null; save(); renderArmy(armyPower()); toast(S.wish ? 'Wishlist: ' + S.wish.filter(Boolean).map(t => TYPES[t].name).join(' + ') : 'Wishlist cleared'); });
$('goalSel').addEventListener('change', e => { S.goal = e.target.value || null; save(); $('goalTxt').textContent = goalText(); });
window.openArmy = openArmy;
$('battleBtn').addEventListener('click', startBattle);
$('statsBtn').addEventListener('click', openReport);
$('statsModal').addEventListener('click', e => { if (e.target.id === 'statsModal') $('statsModal').style.display = 'none'; });
$('autoRunBtn').addEventListener('click', () => setAutoRun(!autoRun));
// while auto battle runs, the first touch anywhere asks before stopping it; that touch does nothing else (YES stops, NO keeps fighting)
let arSwallow = false;
document.addEventListener('pointerdown', e => {
  if (!autoRun || e.target.closest('#arModal')) return;
  e.stopPropagation(); e.preventDefault(); arSwallow = true;
  if ($('arModal').style.display !== 'flex') $('arModal').style.display = 'flex';
}, true);
document.addEventListener('click', e => { if (arSwallow && !e.target.closest('#arModal')) { e.stopPropagation(); e.preventDefault(); } arSwallow = false; }, true);
$('arYes').addEventListener('click', () => { setAutoRun(false); toast('Auto battle stopped'); });
$('arNo').addEventListener('click', () => { $('arModal').style.display = 'none'; });
const SPEED_LV = 20, SPEED3_LV = 200; // x2 at level 20 (it was 100: 70 minutes of x1 fights), x3 at 200
$('speedBtn').addEventListener('click', () => { const dev = DEV && /view=/.test(location.hash);
  if (S.level < SPEED_LV && speedMul === 1 && !dev) { toast('x2 speed unlocks at level ' + SPEED_LV + ' (Banner March)'); return; }
  speedMul = speedMul === 1 ? 2 : speedMul === 2 && (S.level >= SPEED3_LV || dev) ? 3 : 1; $('speedBtn').textContent = 'x' + speedMul; });
$('resBtn').addEventListener('click', continueAfter);
$('resetBtn').addEventListener('click', () => askYes('Start a new game? Progress will be reset.', () => { S = newSave(); freshArmy(); freshHeroes(); save(); continueAfter(); }, 'RESET'));
// in-game yes/no: window.confirm shows nothing inside the Android app (WebView), so every question goes through this
let askFn = null;
function askYes(q, onYes, yes, title) { const am = $('askModal'); if (am.parentNode !== document.body) document.body.appendChild(am); // above the camp screen too
  $('askQ').textContent = q; $('askT').textContent = title || 'ARE YOU SURE?'; $('askYes').textContent = yes || 'YES'; askFn = onYes; $('askModal').style.display = 'flex'; };
window.askYes = askYes;
$('askNo').addEventListener('click', () => { $('askModal').style.display = 'none'; askFn = null; });
$('askYes').addEventListener('click', () => { $('askModal').style.display = 'none'; const f = askFn; askFn = null; if (f) f(); });
$('shield').style.cursor = 'pointer'; $('shield').title = 'Main menu';
$('backBtn').addEventListener('click', () => { if (state !== 'prep') return; if (armyView) { closeArmy(); return; } if (hornMode) { leaveHorn(true); return; } if (abyssRun) { abyssPause(true); return; } $('tierModal').style.display = 'none'; if (window.Meta && window.Meta.showLobby) window.Meta.showLobby(); });
$('shield').addEventListener('click', () => { if (state === 'prep' && window.Meta && window.Meta.showLobby) window.Meta.showLobby(); });
$('title').addEventListener('pointerdown', () => { state = 'prep'; sfx('start'); refreshUI(); if (tutDone() && window.Meta && window.Meta.showLobby) window.Meta.showLobby(); }); // a new player goes straight to the tutorial

// ---------- drag & drop on the 3D field ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function pickWorld(e) { ndc.set(e.clientX / W * 2 - 1, -(e.clientY / H) * 2 + 1); ray.setFromCamera(ndc, camera); const hit = ray.ray.intersectPlane(groundPlane, _p); return hit ? { x: hit.x * 20 + 270, y: hit.z * 20 + 600 } : null; }
const overSell = e => !armyView && e.clientY > window.innerHeight - 96;
const overBench = e => armyView && e.clientY > $('armyPanel').getBoundingClientRect().top;
let uinfoT = 0;
function showInfo(t, l, hero) {
  const el = $('uinfo'), H = hero ? HEROES[hero] : null; clearTimeout(uinfoT);
  $('uiImg').src = ICONS[hero ? 'h_' + hero : t] || ''; $('uiName').textContent = H ? H.name : TYPES[t].name;
  $('uiLvl').innerHTML = (H ? 'Hero · ' : '') + 'Level <b>' + l + '</b>'; el.style.setProperty('--lc', STAR_COL[l - 1] || '#ffd34d'); el.style.display = 'flex';
}
const hideInfo = (ms) => { clearTimeout(uinfoT); uinfoT = setTimeout(() => { $('uinfo').style.display = 'none'; }, ms || 0); };
let lockT = 0; // long press on a field squad locks it
canvas.addEventListener('pointerdown', e => {
  if (state !== 'prep') return; const w = pickWorld(e); if (!w) return;
  const hk = !abyssRun && equipped().find(k => { const q = heroXY(k); return Math.hypot(q.x - w.x, (q.y - w.y) * 0.8) < 32; });
  if (hk) { drag = { hero: hk, x: w.x, y: w.y }; canvas.setPointerCapture(e.pointerId); showInfo(null, S.heroes[hk].l, hk); return; }
  const i = cellAtWorld(w.x, w.y); if (i >= 0 && S.grid[i]) { drag = { i, x: w.x, y: w.y, x0: w.x, y0: w.y }; clearTimeout(lockT); if (!abyssRun && !tutOn()) lockT = setTimeout(() => { if (drag && drag.i === i && Math.hypot(drag.x - drag.x0, drag.y - drag.y0) < 14) { drag = null; $('sell').style.display = 'none'; hideInfo(); toggleLock(S.grid[i]); } }, 520); canvas.setPointerCapture(e.pointerId); showInfo(S.grid[i].t, S.grid[i].l); $('sell').style.display = armyView || tutOn() ? 'none' : 'flex'; $('sellTxt').textContent = 'SELL'; }
});
canvas.addEventListener('pointermove', e => { if (!drag) return; const w = pickWorld(e); if (w) { drag.x = w.x; drag.y = w.y; } $('sell').className = 'sell' + (overSell(e) ? ' over' : ''); $('armyPanel').classList.toggle('drop', drag.i != null && overBench(e)); });
canvas.addEventListener('pointercancel', () => hideInfo());
canvas.addEventListener('pointerup', e => {
  hideInfo(); clearTimeout(lockT);
  if (drag && drag.hero) { const k = drag.hero, st = S.heroes[k]; drag = null; dropHero(k, st, pickWorld(e)); return; }
  if (!drag) return; const i = drag.i; $('sell').style.display = 'none'; drag = null; $('armyPanel').classList.remove('drop');
  if (S.grid[i] && S.grid[i].loan && (overBench(e) || overSell(e))) { toast('This squad is on loan for the lesson'); return; }
  if (overBench(e)) { if (S.bench.length >= BENCH_MAX) { toast('Reserve is full'); return; } S.bench.push(S.grid[i]); S.grid[i] = null; sfx('buy'); save(); refreshUI(); return; }
  if (overSell(e) && tutOn()) { toast('You can sell squads after the tutorial'); return; }
  if (overSell(e) && abyssRun && abyssRun.endless) { toast('Survival squads cannot be released'); return; }
  if (overSell(e) && abyssRun) { S.grid[i] = null; abyssRun.marks += 1; toast('Released: +1 ✦'); sfx('buy'); save(); refreshUI(); return; } // no gold from a run's squads
  if (overSell(e) && isLocked(S.grid[i])) { toast('🔒 Locked squad: long-press it to unlock before selling'); return; }
  if (overSell(e)) { const g = S.grid[i], v = sellValue(g); S.coins += v; S.grid[i] = null; toast('Sold for ' + fmt(v) + ' gold'); sfx('buy'); save(); refreshUI(); return; }
  const w = pickWorld(e); if (!w) return; const j = cellAtWorld(w.x, w.y);
  if (j < 0 || j === i) return;
  const a = S.grid[i], b = S.grid[j];
  const hj = heroAt(j); if (hj) { S.heroes[hj].pos = i; S.grid[j] = a; S.grid[i] = null; sfx('buy'); save(); refreshUI(); return; } // squad swaps places with a hero
  if (b && b.t === a.t && b.l === a.l && a.l < MAXLV && !a.loan && !b.loan) { const before = cloneArmy(); S.grid[j] = { t: a.t, l: a.l + 1 }; if (isLocked(a) || isLocked(b)) S.grid[j].lk = 1; S.grid[i] = null; if (!tutOn()) rememberMerge(before, 1); pops[j] = now(); const c = cellCenter(j, false); burst(c.x, c.y, [0xfff3a0, 0xffd34d, 0xffffff], 30, 4); ring(c.x, c.y, 60, 0xffd870); sfx('merge'); MT('merge'); tutNext(1); tutNext(2); }
  else { S.grid[j] = a; S.grid[i] = b; tutNext(1); }
  save(); refreshUI();
});

function dropHero(k, st, w) {
  if (!w) return; const j = cellAtWorld(w.x, w.y), from = st.pos;
  if (j < 0) { if (st.pos != null) { st.pos = null; sfx('buy'); save(); refreshUI(); } return; } // dropped off the grid: back to its side square
  if (j === from) return;
  const other = heroAt(j);
  if (other) { S.heroes[other].pos = from; st.pos = j; }                             // two heroes swap
  else if (S.grid[j]) { if (from == null) { toast('That cell is taken — drop the hero on an empty cell'); return; } S.grid[from] = S.grid[j]; S.grid[j] = null; st.pos = j; }
  else st.pos = j;
  const c = cellCenter(j, false); ring(c.x, c.y, 50, 0xffd870); sfx('buy'); save(); refreshUI();
}
function capLights(n) { // keep the n point lights nearest the board centre: every light is paid for on every lit pixel
  const pls = []; if (env) env.traverse(o => { if (o.isPointLight) pls.push(o); });
  const wp = new THREE.Vector3(); pls.map(l => [l.getWorldPosition(wp).x ** 2 + (wp.z - 2) ** 2, l]).sort((a, b) => a[0] - b[0]).forEach(([, l], i) => { l.visible = i < n; });
}
function liteScene() { capLights(4); renderer.shadowMap.needsUpdate = true; } // LITE: 4 lights, and the static shadow map is drawn once

$('pauseBody').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) pauseAct(b.dataset.p); });
addEventListener('keydown', e => { if (e.key !== 'Escape' || state !== 'battle' || !B || B.result) return; paused ? closePause() : openPause(); }); // Back opens the sheet, Back again resumes
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'battle' && B && !B.result && !paused) openPause(); }); // leaving the app pauses the fight
