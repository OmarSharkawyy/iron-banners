'use strict'; // part of the game script: the js/*.js files run in order and share one scope (see index.html)
// ================= MAIN LOOP =================
function buildFrame(t) {
  const rdt = Math.min(0.1, Math.max(0, t - (buildFrame.lt || t))) * (state === 'battle' ? ($('setModal').style.display === 'flex' || paused ? 0 : speedMul) : 1); buildFrame.lt = t;
  const L = (state === 'battle' || state === 'result') && B ? B.lvl : S.level, mi = mapNow(L); // War Horn in the desert; Abyss, Endless and World Boss on their own arenas
  if (envKey !== mi) { buildEnv(mi); emberMat.color.set(MAPS[mi].glow); applyLight(mi); if (LITE) setTimeout(liteScene, 60); else if (PHONE) setTimeout(() => capLights(8), 60); } // after addSpiritFlames (queued by buildEnv). Ultra on a phone keeps the 8 nearest lights, not 20+
  const prep = state === 'prep' || state === 'title';
  for (const m of cells.p) m.visible = state === 'prep'; heroCells.forEach((m, i) => { m.visible = state === 'prep' && !armyView; m.material = i < heroCap() ? cellMats.gold : cellMats.red; }); for (const m of cells.e) m.visible = state === 'prep' && !armyView;
  if (prep) {
    const dg = drag ? S.grid[drag.i] : null;
    S.grid.forEach((g, i) => { cells.p[i].material = (dg && g && i !== drag.i && g.t === dg.t && g.l === dg.l && g.l < MAXLV) || (!dg && armyView && g && S.grid.some((h, j) => h && j !== i && h.t === g.t && h.l === g.l && g.l < MAXLV)) ? cellMats.gold : cellMats.blue; });
    if (!armyView) E.forEach((g, i) => { if (!g) return; const c = cellCenter(i, true), X = toX(c.x), Z = toZ(c.y); pushSquad(g.t, g.l, 1, X, Z, 0, { walk: 0, s: PREP_S }); });
    S.grid.forEach((g, i) => {
      if (!g || (armyView && !(drag && drag.i === i))) return; const c = drag && drag.i === i ? drag : cellCenter(i, false), X = toX(c.x), Z = toZ(c.y);
      const pt = pops[i] != null ? Math.max(0, 1 - (t - pops[i]) / 0.3) : 0;
      pushSquad(g.t, g.l, 0, X, Z, Math.PI, { s: (1 + pt * 0.3) * PREP_S, Y: drag && drag.i === i ? 0.6 : 0, walk: drag && drag.i === i ? t * 8 : 0 });
    });
    equipped().forEach((k, i) => { const hd = drag && drag.hero === k, hq = hd ? drag : heroXY(k), X = toX(hq.x), Z = toZ(hq.y); pushSquad('h_' + k, S.heroes[k].l, 0, X, Z, Math.PI + Math.sin(t * 0.6 + i) * 0.15, { Y: hd ? 0.6 : Math.sin(t * 1.5 + i) * 0.04, walk: hd ? t * 8 : 0, hu: PREP_HU[k] || (PREP_HU[k] = { prep: 1 }) }); });
  } else if (B) {
    for (const u of B.units) { if (u.solDone) continue; pushSquadDyn(u, rdt); }
  }
  updateAuras(t);
  if (!ARENA) pushSkirmish(t);
  flushSoldiers(); placeHeld(); flushProj();
}
// the battle runs in fixed steps of 1/30 s, whatever the frame rate: a slow phone no longer plays it in slow motion,
// and the same fight gives the same result on every phone (x2/x3 just run more steps of the same size)
const SIM_STEP = 1 / 30;
let last = performance.now(), uiT = 0, simAcc = 0;
function frame() {
  adaptRes();
  const nowMs = performance.now(), dt = Math.min(0.1, Math.max(0, (nowMs - last) / 1000)); last = nowMs; const t = nowMs / 1000;
  const held = state === 'battle' && ($('setModal').style.display === 'flex' || paused); // settings open mid-fight: the battle waits (it used to run on, and could end, behind the window)
  const stop = state === 'battle' && hitStop > 0; if (hitStop > 0) hitStop -= dt;
  if (state === 'battle' && !held && !stop) { simAcc = Math.min(simAcc + dt * speedMul, SIM_STEP * 12); while (simAcc >= SIM_STEP && state === 'battle') { simAcc -= SIM_STEP; updateBattle(SIM_STEP); } }
  else if (state !== 'battle') simAcc = 0;
  if (!held && !stop) updateGround(dt * speedMul);
  updateFx(held || stop ? 0 : dt * (state === 'battle' ? speedMul : 1), t); updateSkillBar();
  if (revealT > 0) { revealT -= dt; if (revealT <= 0) $('reveal').style.display = 'none'; }
  bedTick(dt); musicTick(); uiT += dt; if (uiT > 1) { uiT = 0; if (state === 'prep') refit(); /* bars change size with the screen and the mode */ if (state === 'prep' && S.chests.some(c => c && c.unlockAt)) renderChests(); if (state === 'prep') { $('campAmt').textContent = fmt(idleGold() + onlineH() * ONLINE_GOLD); renderSupply(); }
    if ($('campModal').style.display === 'flex') renderCamp();
    if (!document.hidden && state !== 'title') { sessS++; S.onS = (S.onS || 0) + 1; if (S.onS >= 3600) { S.onS -= 3600; S.onH = Math.min(ONLINE_CAP, onlineH() + 1); save(); refreshUI(); toast('An hour in camp: +' + fmt(ONLINE_GOLD) + ' gold and +' + ONLINE_GEMS + ' gems are waiting at CAMP'); } } }
  if (B && state !== 'prep') updateBhud();
  if (B && state !== 'prep') { let a = 0, b = 0; for (const u of B.units) if (!u.dead) u.team ? b++ : a++; if (frame.ca !== a) $('cntA').textContent = frame.ca = a; if (frame.cb !== b) $('cntB').textContent = frame.cb = b; }
  buildFrame(t); placeCamera(t, dt);
  renderer.render(scene, camera); drawOverlay(); fpsTick(performance.now() - nowMs); // JS time: the whole frame's work on the CPU (the GPU runs after)
}
ICONS = renderIcons(); for (const t of ['pike', 'archer', 'bomber', 'guard', 'golem', 'cavalry', 'medic', 'xbow', 'frost']) ICONS[t] = 'assets/cards/' + t + '.webp'; for (const k of HKEYS) ICONS['h_' + k] = 'assets/heroes/' + k + '.webp'; refreshUI();
window.openHeroes = () => { if (state !== 'prep') return; renderHeroes(); $('heroModal').style.display = 'flex'; runTips(); };
if (window.Meta && window.Meta.init) try {
  window.Meta.init({ applyAudio: () => { if (!AC) acInit(); applyAudio(); }, gloryReady: () => gloryReady() > 0, getS: () => S,
    modeInfo: () => { const h = hornState(), g = gloryReady(), hr = h.left > 0 && h.wave <= HORN_N; const ab = abyssState(), ar = S.level >= ABYSS_LV && ab.runs < ABYSS_FULL; const en = endlessState(), wbB = wbBoss(), runs = [];
      if (ab.run) { const p = ab.run.pending; runs.push({ k: 'rabyss', txt: p ? (p.k === 'hero' ? 'Abyss · Choose your second hero' : 'Abyss · Choose a boon') : 'Resume Abyss · Wave ' + ab.run.wave + '/' + ABYSS_N }); }
      if (en.run) runs.push({ k: 'rendless', txt: en.run.pending ? 'Survival · Choose a reward' : 'Resume Survival · Wave ' + en.run.wave });
      return { runs, campaign: { label: 'Level ' + S.level, sub: MAPS[mapIdx(S.level)].name }, bossArt: 'mode_boss' + WB_BOSSES.indexOf(wbB), bossName: wbB.name,
      lock: { abyss: S.level < ABYSS_LV, endless: S.level < ENDLESS_LV, boss: S.level < WB_LV },
      any: hr || g > 0 || ar, claims: g + hmReady(), campClaims: g, tableClaims: hmReady() + (S.level >= WB_LV ? wbReady() : 0), endless: { ready: S.level >= ENDLESS_LV && endlessState().runs < ENDLESS_FULL, label: S.level < ENDLESS_LV ? 'Level ' + ENDLESS_LV : endlessState().run ? 'Wave ' + endlessState().run.wave : 'Best ' + (endlessState().best || 0) }, boss: Object.assign(wbInfo(), { claim: S.level >= WB_LV && wbReady() > 0 }), abyss: { ready: ar, label: S.level < ABYSS_LV ? 'Level ' + ABYSS_LV : ab.run ? 'Wave ' + ab.run.wave : Math.max(0, ABYSS_FULL - ab.runs) + '/' + ABYSS_FULL + ' today' }, horn: { claim: hmReady() > 0, ready: hr, label: h.wave > HORN_N ? 'Done' : 'Wave ' + h.wave + ' · ' + h.left + '/' + HORN_N }, glory: { ready: g > 0, label: g ? g + ' to claim' : 'Score ' + fmt(Math.round(armyPower())) } }; },
    openMode: k => { if (state === 'title') state = 'prep';
      if (k === 'rabyss' && S.abyss.run) return abyssResume(S.abyss.run); if (k === 'rendless' && S.endless.run) return endlessResume(S.endless.run); // a saved run resumes in one tap
      if (abyssRun && k !== 'abyss') abyssPause(); if (k === 'campaign') { refreshUI(); return; } refreshUI(); if (k === 'abyss') openAbyss(); else if (k === 'endless') openEndless(); else if (k === 'boss') openWorldBoss(); else if (k === 'horn') window.openHorn(true); else if (k === 'glory') window.openGlory(true); else if (k === 'temple') window.openFusion(true); else if (k === 'supply') { backToLobby = true; openSupply(); } },
    goldBase: () => rewardBase(S.level),
    goldU: () => goldU(S.level),   // how much stronger recruits are than at level 1 (prices stay fixed)
    goldPacks: () => GOLD_PACKS.map(([n, g]) => { const gold = goldPackGold(n); return { gold, gems: g, rec: Math.floor(gold / tierCost(0)), star: recruitLvl() }; }), // gems → gold; how many ★N recruits it buys today
    nextBattle: () => Object.assign(nextBattlePower(), { boss: S.level % 5 === 0 }),
    supplyInfo: () => { const l = supplyLeft(); return { ready: l === 0, k: 1 - l / (SUPPLY_H * 3600), label: l === 0 ? 'FREE!' : l >= 3600 ? Math.floor(l / 3600) + 'h ' + String(Math.floor(l % 3600 / 60)).padStart(2, '0') + 'm' : fmtTime(l) }; },
    heroBonusText: () => 'Heroes add <b>+' + Math.round(heroBonus() * 100) + '%</b> health and damage to your whole army.',
    heroList: () => HKEYS.map(k => { const H = HEROES[k], h = S.heroes[k]; return { k, name: H.name, skill: H.skill.name, img: ICONS['h_' + k], own: !!h.own, eq: equipped().includes(k), l: h.l, max: HERO_MAX, cards: h.cards || 0, need: heroCardNeed(h.l), unlock: H.unlock, locked: S.level < H.unlock, price: fmt(H.price) + ' gold' }; }), save, toast, refreshUI, gemTroops: gemTroopList, gemGold, giveHeroCards: n => { const got = giveHeroCards(n); showHeroCards(got); return got; },
    giveEpics: n => { for (let i = 0; i < n; i++) { const u = pullUnit([['epic', 1]]), l = Math.min(MAXLV - 1, recruitLvl() + 3); if (stowUnit(u.t, l) === -1) S.coins += sellValue({ t: u.t, l }) * 2; } }, buyTroop, onBattle: () => { window.Meta.hideLobby(); if (state === 'title') state = 'prep'; refreshUI(); },
    onReset: () => { S = newSave(); freshArmy(); freshHeroes(); save(); continueAfter(); } });
} catch (err) { console.warn('meta-ui init failed', err); }
if (window.Meta && window.Meta.showLobby) { const sl = window.Meta.showLobby; window.Meta.showLobby = () => { sl(); runTips(); }; } // camp opened by the game: show the next feature tip, if one is due
Promise.race([animReady, new Promise(r => setTimeout(r, 8000))])
  .then(() => Promise.race([renderer.compileAsync(scene, camera).catch(() => {}), new Promise(r => setTimeout(r, 4000))])) // build the shaders behind the loading screen: built on first sight, they stalled the first frames of a fight
  .then(() => window.LOAD ? LOAD.done() : $('loading').remove());
scatterPebbles(); renderer.setAnimationLoop(frame);
if (DEV) window.dbg = { mkUnit, get S() { return S; }, get auras() { return auras; }, get ANIM() { return ANIM; }, ANIM_HAND, renderer, scene, camera, get E() { return E; }, set E(v) { E = v; }, buildFrame, get state() { return state; }, get B() { return B; }, startBattle, updateBattle, recruit, withdrawAll, openChest, tapChest, genEnemy, migrate, castSkill, continueAfter, frame, get fx() { return { fxObjs: fxObjs.length, pData: pData.length, flashI }; }, setState: s => { state = s; refreshUI(); } };
// review hook: index.html#view=prep|army|recruit|battle opens that screen directly (used for headless screenshots).
// Local copies only (DEV): on the published site a shared link like #view=recruit or #army=... could rewrite a player's save.
{ const vm = DEV && location.hash.match(/view=(\w+)/); if (vm) setTimeout(() => { if (window.Meta && Meta.hideLobby) Meta.hideLobby(); state = 'prep'; refreshUI();
  { const am = location.hash.match(/army=([\w,:]+)/); if (am) { S.grid = Array(NCELL).fill(null); am[1].split(',').forEach(x => { const [t, l] = x.split(':'); placeUnit(t, +(l || 2)); }); } const hm = location.hash.match(/heroes=([\w,:]+)/); if (hm) { for (const k of HKEYS) S.heroes[k].eq = false; hm[1].split(',').forEach(x => { const [k, l] = x.split(':'); Object.assign(S.heroes[k], { own: true, eq: true, l: +l, pos: null }); }); } const lm = location.hash.match(/lvl=(\d+)/); if (lm) { S.level = +lm[1]; E = genEnemy(S.level); } refreshUI(); }
  if (vm[1] === 'sim') { // balance simulator (tools/sim.js): plays the campaign headless with the real battle code
    renderer.setAnimationLoop(null);
    burst = ring = pillar = flashAt = decal = lightning = trail = screenFlash = castBanner = sfx = save = refreshUI = buildSkillBar = () => {};
    meteorMesh = () => new THREE.Object3D();
    const api = { get S() { return S; }, set S(v) { S = v; }, get state() { return state; }, get B() { return B; }, get E() { return E; }, set E(v) { E = v; }, texts,
      newSave, freshArmy, freshHeroes, TYPES, TIERS, tierCost, HEROES, HKEYS, HERO_MAX, pullUnit, recruitLvl, stowUnit, placeUnit, unitPts, sellValue, heroForSale, heroUpCost, equipped, heroMult, armyHeroFactor, heroCardNeed, heroLevelUp, heroBonus, giveHeroCards, CARD_GEMS, openChest, giveChest, tier, buyTroop, GEM_TROOPS, troopLeft, gemGold, GOLD_PACKS, goldPackGold,
      gloryRows, gloryClaim, troopClaim, chargeLane, COLS, ROWS, armyPower, claimIdle, idleGold, supplyLeft, openSupply, hornState, startHornWave, hornExtraGems, hornLvl, HORN_N, hmNeed, hmClaim, TUNE, unlocked, UNITS,
      startBattle, updateBattle, continueAfter, leaveHorn, genEnemy, enemyPoints, rewardBase, NCELL, MAXLV, MELEE, BENCH_MAX, UNLOCK, setModal: () => { for (const id of ['modal', 'chestModal', 'hornModal', 'supplyModal', 'reveal', 'statsModal']) $(id).style.display = 'none'; } };
    import(new URL('tools/sim.js?' + Date.now(), document.baseURI).href).then(m => m.run(api, location.hash));
  }
  { const im = location.hash.match(/info=(\w+):(\d+)/); if (im) setTimeout(() => HEROES[im[1]] ? showInfo(null, +im[2], im[1]) : showInfo(im[1], +im[2]), 300); }
  if (/lobbyui/.test(location.hash)) setTimeout(() => { window.Meta.showLobby(); const m = location.hash.match(/ltab=(\w+)/); if (m) document.querySelector('[data-mu="tab-' + m[1] + '"]').click(); }, 600); // review hook: open the lobby
  if (/armyui/.test(location.hash)) setTimeout(() => openArmy(), 600); // review hooks: army view, supply chest, title
  if (/supplyui/.test(location.hash)) setTimeout(() => { S.supplyAt = Date.now() - 3 * 3600000; openSupply(); }, 600);
  if (/titleui/.test(location.hash)) setTimeout(() => { if (window.Meta) Meta.hideLobby(); state = 'title'; refreshUI(); }, 600);
  if (/hornui/.test(location.hash)) setTimeout(() => { if (/hmtest/.test(location.hash)) { const h = hornState(); h.total = 12; h.claimed = 1; h.wave = 4; } window.openHorn(); }, 600);
  if (/hornwave/.test(location.hash)) setTimeout(() => { startHornWave(); startBattle(); }, 600);
  if (/gloryui/.test(location.hash)) setTimeout(() => window.openGlory(), 600);
  if (/fusionui/.test(location.hash)) setTimeout(() => { for (const [t, l] of [['pike', 3], ['pike', 3], ['archer', 2], ['bomber', 4], ['guard', 3], ['archer', 1], ['pike', 2]]) S.bench.push({ t, l }); window.openFusion(); for (const i of [0, 1, 2]) document.querySelector('[data-fb="' + i + '"]')?.click(); }, 600); // review hook: open the Forge
  if (/heroesui/.test(location.hash)) setTimeout(() => { S.heroes.storm.cards = 5; S.heroes.dawn.cards = 14; window.openHeroes(); }, 600); // review hook: open the hero screen
  if (/fxtest/.test(location.hash)) setTimeout(() => { startBattle(); setTimeout(() => { for (const u of B.units) if (u.team === 0) u.hp *= 0.4; for (const h of B.heroes) { h.cdLeft = 0; castSkill(h, true); } }, 2500); }, 800); // review hook: start a battle and cast the heal
  if (vm[1] === 'army') { for (const t of ['pike', 'archer', 'bomber', 'guard', 'pike', 'archer']) S.bench.push({ t, l: 1 + Math.floor(Math.random() * 4) }); openArmy(); }
  if (vm[1] === 'recruit') { S.coins = 999999; recruit(false, 1); }
  if (vm[1] === 'report') { startBattle(); for (let i = 0; i < 2400 && state === 'battle'; i++) updateBattle(0.05); if (state !== 'result') finishBattle(); if (!/result/.test(location.hash)) openReport(); }
  if (vm[1] === 'tiers') { S.coins = 70000; openTiers(); }
  if (vm[1] === 'autorun') { speedMul = 3; setAutoRun(true); }
  if (vm[1] === 'battle') { startBattle(); const tm = location.hash.match(/t=([\d.]+)/); if (tm) for (let i = 0; i < +tm[1] * 20; i++) { updateBattle(0.05); if (i % 4 === 0) buildFrame(i * 0.05); } } }, 900); }
