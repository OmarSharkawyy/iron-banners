'use strict'; // part of the game script: the js/*.js files run in order and share one scope (see index.html)
// ---- post-battle screens: result card, battle report, detailed info (spec: one job per screen, starting cells, squads as the unit) ----
const RP_NUM = v => v == null ? '—' : fmt(Math.round(v));
const alive = t => B.units.filter(u => u.team === t && !u.dead).length;
const unitName = u => u.isHero ? HEROES[u.heroKey].name : u.t === 'boss' ? 'Warlord' : TYPES[u.t].name;
const unitPic = u => u.isHero ? 'assets/heroes/' + u.heroKey + '.webp' : u.t === 'boss' ? 'assets/units/warlord_red.png' : ICONS[u.t];
const sidePow = t => B.units.reduce((a, u) => a + (u.team === t && !u.dead ? Math.sqrt(u.maxhp * u.dmg) * (u.hp / u.maxhp) : 0), 0);
function honour() { // Banner of Honour: the one unit (hero or squad) that carried the most of your damage, or of your healing for a healer hero
  const mine = B.units.filter(u => u.team === 0 && !u.summoned), td = mine.reduce((a, u) => a + u.s.dmg, 0) || 1, th = mine.reduce((a, u) => a + u.s.heal, 0) || 1;
  let best = null;
  for (const u of mine) for (const [what, v, tot] of [['damage', u.s.dmg, td], ['healing', u.s.heal, th]]) { const sh = v / tot * (what === 'healing' ? 0.8 : 1); if (v > 0 && (!best || sh > best.sh)) best = { u, what, v, sh: sh, pct: Math.round(v / tot * 100) }; }
  return best;
}
function defeatTip() { // one concrete next step after a campaign loss
  const pairs = mergePairs(), free = S.grid.filter((g, i) => cellFree(i)).length, can = Math.floor(S.coins / recruitCost(0));
  if (pairs) return `You have <b>${pairs}</b> matching ${pairs > 1 ? 'pairs' : 'pair'}: merge ${pairs > 1 ? 'them' : 'it'} before the next try.`;
  if (free && can) return `<b>${Math.min(free, can)}</b> empty ${Math.min(free, can) > 1 ? 'cells' : 'cell'} and gold to fill ${Math.min(free, can) > 1 ? 'them' : 'it'}: recruit before the next try.`;
  return 'Blow the <b>War Horn</b> or open the <b>Supply Chest</b> for more gold, then recruit.';
}
// ---- what really happened, in one or two lines (campaign): which side broke first, who reached your back rows, who fell first ----
const sideOf = c => c == null ? 'centre' : c % COLS <= 1 ? 'left' : c % COLS >= 5 ? 'right' : 'centre';
const mmss = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
function lossStory() {
  const f = B.falls || [], out = [];
  if (f.length) { const cnt = {}; for (const x of f.slice(0, 3)) cnt[sideOf(x.cell)] = (cnt[sideOf(x.cell)] || 0) + 1; const s = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
    out.push(`Your ${s === 'centre' ? 'centre' : s + ' flank'} broke first (${mmss(f[0].at)}).`); }
  if (B.breach) out.push(`Enemy ${B.breach.t === 'boss' ? 'Warlord' : (TYPES[B.breach.t] || {}).name || 'troops'} reached your back rows at ${mmss(B.breach.at)}.`);
  if (f.length) out.push('First to fall: ' + f.slice(0, 3).map(x => `${TYPES[x.t].name} ★${x.l} (${sideOf(x.cell)})`).join(', ') + '.');
  const by = {}; let tot = 0; for (const u of B.units) if (u.team === 1 && u.s) { const k = u.t; const r = by[k] || (by[k] = { d: 0, l: 0 }); r.d += u.s.dmg; r.l = Math.max(r.l, u.l || 0); tot += u.s.dmg; } // the enemy that hurt you most
  const top = Object.entries(by).sort((a, b) => b[1].d - a[1].d)[0];
  if (top && tot > 0) out.push(`Most damage: enemy ${top[0] === 'boss' ? 'Warlord' : TYPES[top[0]].name}${top[0] === 'boss' ? '' : ' ★' + top[1].l} (${Math.round(top[1].d / tot * 100)}% of the damage you took).`);
  return out.join(' ');
}
function lastTryLine() { // second defeat and on, same level: what changed since the last try
  const L0 = S.lastTry, broken = B.units.filter(u => u.team === 1 && u.dead).length, tot = B.units.filter(u => u.team === 1).length;
  const now = { lvl: B.lvl, my: B.power || 0, en: B.epow || 0, broken, tot }; S.lastTry = now;
  if (!L0 || L0.lvl !== B.lvl) return '';
  const pc = (a, b) => b ? (a >= b ? '+' : '') + Math.round((a / b - 1) * 100) + '%' : '';
  return `Vs your last try: army ⚔ ${fmtPow(L0.my)} → ${fmtPow(now.my)} (${pc(now.my, L0.my)}) · enemy ⚔ ${fmtPow(L0.en)} → ${fmtPow(now.en)} · enemy squads broken ${L0.broken} → ${broken} of ${tot}.`;
}
function nextBossLine() { const L = S.level, nb = Math.ceil(L / 5) * 5, g = genEnemy(nb), lab = [g.some(x => x && x.bg) ? 'two bodyguards' : '', g.label || ''].filter(Boolean).join(', ');
  return `Next Warlord: level ${nb}${nb === L ? ' (next fight)' : ' (in ' + (nb - L + 1) + ' fights)'}${lab ? ': ' + lab : ''}.`; }
function mergeLine() { if (S.goal) return goalText(); const n = mergePairs(); return n ? `${n} matching ${n > 1 ? 'pairs' : 'pair'} ready to merge.` : ''; }
function flipSides() { // mirror the army left <-> right; UNDO puts it back
  const before = cloneArmy(), hp = {}; for (const k of HKEYS) hp[k] = S.heroes[k].pos;
  const mir = i => i == null || i < 0 ? i : Math.floor(i / COLS) * COLS + (COLS - 1 - i % COLS), ng = Array(NCELL).fill(null);
  S.grid.forEach((g, i) => { if (g) ng[mir(i)] = g; }); S.grid = ng; for (const k of HKEYS) if (S.heroes[k].pos != null) S.heroes[k].pos = mir(S.heroes[k].pos);
  undoM = { before, n: 0, after: armySig(), label: 'FLIP', heroes: hp }; save();
}
function renderResult(win) {
  $('ribbon').textContent = win ? 'VICTORY' : 'DEFEAT'; $('ribbon').className = 'rs-ribbon' + (win ? '' : ' red');
  const wd = !win && !B.raid ? Math.round(wornDown(B.lvl) * 100) : 0;
  $('resMsg').innerHTML = B.raid ? (win ? 'Wave ' + B.raid + ' cleared' : 'You keep the gold your army looted') : win ? 'Level ' + B.lvl + ' taken · ' + MAPS[mapIdx(B.lvl)].name : defeatTip() + (wd ? `<br><small>The enemy is worn down: <b>-${wd}%</b> strength next try.</small>` : S.loss === 2 ? '<br><small>Lose once more and the enemy starts to wear down.</small>' : '');
  $('resMsg').className = win || B.raid ? '' : 'tip';
  const camp = !B.raid && !B.abyss && !B.wboss, extra = [];
  if (camp && !win) { const st = lossStory(), lt = lastTryLine(); if (st) extra.push(st); if (lt) extra.push(lt); }
  if (camp && win) { S.lastTry = null; extra.push(nextBossLine()); const ml = mergeLine(); if (ml) extra.push(ml); }
  if (camp && B.dgDone) extra.push('✓ Daily goal done: your next squad pick offers 4 squads.');
  if (camp && win) extra.push(B.pick ? `🎖 ${PICK_EVERY} wins: you pick your squad next.` : `Squad pick in ${PICK_EVERY - (S.winN || 0) % PICK_EVERY} wins.`);
  $('resStory').innerHTML = extra.map(x => `<span>${x}</span>`).join(''); $('resStory').style.display = extra.length ? '' : 'none';
  const fl = $('rsFlip'); fl.style.display = camp && !win ? '' : 'none'; fl.onclick = e => { e.stopPropagation(); flipSides(); continueAfter(); toast('Sides flipped: left is right now. UNDO puts them back.'); };
  const rk = camp && !win && window.Meta && window.Meta.readyKeys ? window.Meta.readyKeys() : [], co = $('rsCollect'); co.style.display = rk.length ? '' : 'none';
  co.onclick = e => { e.stopPropagation(); continueAfter(); window.Meta.openDialog(rk[0]); };
  const p0 = t => B.units.reduce((x, u) => x + (u.team === t ? Math.sqrt(u.maxhp * u.dmg) : 0), 0) || 1, a = Math.min(1, sidePow(0) / p0(0)), b = Math.min(1, sidePow(1) / p0(1)), tot = Math.max(0.0001, a + b), mine = Math.round(a / tot * 100);
  $('rsLine').innerHTML = `<i style="width:${mine}%"></i><span class="l">${Math.round(a * 100)}% standing</span><span class="r">${Math.round(b * 100)}% standing</span>`;
  const sq = t => B.units.filter(u => u.team === t && !u.isHero && !u.summoned), t = Math.floor(B.time);
  const chip = (v, l) => `<div><b>${v}</b><small>${l}</small></div>`;
  $('rsChips').innerHTML = chip(Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'), 'battle time') + chip(sq(0).filter(u => !u.dead).length + '/' + sq(0).length, 'your squads left') + chip(sq(1).filter(u => u.dead).length + '/' + sq(1).length, 'enemy squads broken');
  const h = honour();
  $('rsTop').innerHTML = h ? `<div class="dp-flag"><img src="${unitPic(h.u)}" alt=""></div><div class="n"><small>BANNER OF HONOUR</small><b>${unitName(h.u)}${h.u.isHero ? '' : ' ★' + h.u.l}</b><span>${h.pct}% of your ${h.what}</span></div>` : '';
  const rw = [];
  if (B.reward) rw.push(`<div><span class="coin"></span><span class="cu" data-v="${B.reward}">0</span><small>gold</small></div>`);
  if (B.gems) rw.push(`<div><span class="gem"></span>+${B.gems}<small>gems</small></div>`);
  if (B.chest) rw.push(`<div><img src="assets/ui/${B.chest === 'wood' ? 'chest_wood' : 'chest_gold'}.webp" alt="" style="width:34px;height:34px;object-fit:contain">${B.chestGold ? '+' + fmt(B.chestGold) : 1}<small>${CHESTS[B.chest].name}${B.chestGold ? ' (opened)' : ''}</small></div>`);
  if (B.cards) for (const [k, n] of Object.entries(B.cards)) rw.push(`<div><img src="${ICONS['h_' + k]}" alt="" style="width:32px;height:32px;border-radius:6px;object-fit:cover">x${n}<small>hero card</small></div>`);
  $('rsRew').innerHTML = rw.join(''); $('rsSpoilsCap').style.display = rw.length ? '' : 'none';
  const cu = $('rsRew').querySelector('.cu'); if (cu) { const v = +cu.dataset.v, t0 = performance.now(); const tick = () => { const k = Math.min(1, (performance.now() - t0) / 450); cu.textContent = '+' + fmt(Math.round(v * k)); if (k < 1) requestAnimationFrame(tick); }; tick(); }
  // rewards waiting in Modes (Banner March banners, War Horn milestones): they sat unseen behind a red dot, so say it here
  const nClaim = gloryReady() + hmReady(), cb = $('rsClaim'); cb.style.display = nClaim ? '' : 'none';
  if (nClaim) { cb.innerHTML = `🎖 ${nClaim} reward${nClaim > 1 ? 's' : ''} waiting · CLAIM ALL`; cb.onclick = e => { e.stopPropagation(); gloryClaimAll(); hmClaimAll(); cb.style.display = 'none'; }; }
  $('resBtn').textContent = win ? 'NEXT' : 'RETRY'; $('resBtn').className = 'gold' + (win ? '' : ' red');
}
function coinFly(from) { // 6 coins from the reward slot to the gold counter (cosmetic; the gold is already credited)
  const to = $('coins'); if (!from || !to) return; const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  for (let i = 0; i < 6; i++) setTimeout(() => { const c = document.createElement('span'); c.className = 'coin coinfly'; c.style.left = a.left + (Math.random() - .5) * 20 + 'px'; c.style.top = a.top + (Math.random() - .5) * 14 + 'px'; document.body.appendChild(c);
    requestAnimationFrame(() => requestAnimationFrame(() => { c.style.transform = `translate(${b.left - a.left}px,${b.top - a.top}px) scale(.8)`; c.style.opacity = '.3'; }));
    setTimeout(() => { c.remove(); lastS.coin = 0; sfx('coin'); }, 380); }, i * 70);
}
function dispatchRows(t) { // one row per hero and per troop type, ordered by damage
  const us = B.units.filter(u => u.team === t && !u.summoned), g = {};
  for (const u of us) { const k = u.isHero ? 'h_' + u.heroKey : u.t; const r = g[k] || (g[k] = { u, n: 0, lost: 0, dmg: 0, taken: 0, heal: 0, kills: 0, lv: 0 });
    r.n++; if (u.dead) r.lost++; r.dmg += u.s.dmg; r.taken += u.s.taken; r.heal += u.s.heal; r.kills += u.s.kills; r.lv = Math.max(r.lv, u.l); }
  for (const u of B.units.filter(u => u.team === t && u.summoned)) { const k = 'h_' + (u.heroKey || ''); if (g[k]) g[k].dmg += u.s.dmg; }
  return Object.values(g).sort((x, y) => y.dmg - x.dmg);
}
function openReport() {
  const side = t => { const rows = dispatchRows(t), td = rows.reduce((a, r) => a + r.dmg, 0) || 1, th = rows.reduce((a, r) => a + r.heal, 0) || 1;
    const heals = rows.filter(r => r.heal > r.dmg);   // healers (Medics, Dawn) are judged by their healing, not their damage
    const totals = `<div class="dp-tot"><span>⚔ ${fmt(Math.round(td))} damage</span>${th > 1 ? `<span class="hl">✚ ${fmt(Math.round(th))} healed</span>` : ''}</div>`;
    return totals + rows.map(r => { const hl = r.heal > r.dmg, w = hl ? r.heal / th : r.dmg / td;
      const st = hl ? `<b class="hl">${fmt(Math.round(r.heal))} healed</b> · ${fmt(Math.round(r.dmg))} dmg` : `${fmt(Math.round(r.dmg))} dmg${r.heal > 1 ? ' · <b class="hl">' + fmt(Math.round(r.heal)) + ' healed</b>' : ''}`;
      return `<div class="dp-row${r.u.isHero ? ' hero' : ''}"><img src="${unitPic(r.u)}" alt=""><div class="dp-mid"><b>${unitName(r.u)}<small>${r.u.isHero ? 'Hero · Lv ' + r.lv : r.n + (r.n > 1 ? ' squads' : ' squad') + ' · best ★' + r.lv}${hl ? ' · healer' : ''}</small></b>
      <div class="dp-bar${hl ? ' heal' : ''}"><i style="width:${w * 100}%"></i></div><span>${st} · ${fmt(Math.round(r.taken))} taken${r.kills ? ' · ' + r.kills + ' kills' : ''}</span></div>
      <em class="${r.lost === r.n ? 'gone' : ''}">${r.n - r.lost}/${r.n}</em></div>`; }).join(''); };
  const t = Math.floor(B.time);
  $('rpTitle').textContent = 'War Dispatch';
  $('rpBody').innerHTML = `<p class="dp-intro">${B.result === 'win' ? 'Victory' : 'Defeat'} at <b>${B.raid ? 'War Horn wave ' + B.raid : 'Level ' + B.lvl}</b> after ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}. Your army went in at ⚔ ${fmtPow(B.power || 0)}.</p>
    <div class="dp-head me">YOUR ARMY <small>gold bar: share of damage · green: share of healing</small></div>${side(0)}
    <div class="dp-head en">THE ENEMY <small>share of damage · still standing</small></div>${side(1)}`;
  $('rpFoot').innerHTML = '';
  $('statsClose').onclick = () => { $('statsModal').style.display = 'none'; };
  $('statsModal').style.display = 'flex';
}
// auto battle: keeps fighting level after level until a defeat or until switched off
let autoRun = false, autoT = null;
function setAutoRun(on) {
  autoRun = on; clearTimeout(autoT); $('autoRunBtn').setAttribute('aria-pressed', on); if (!on) $('arModal').style.display = 'none';
  if (on) { S.auto = true; if (state === 'prep') startBattle(); else if (state === 'result' && B && B.result === 'win') autoNext(); }
}
function autoNext() { clearTimeout(autoT); autoT = setTimeout(() => { if (!autoRun || state !== 'result') return; $('statsModal').style.display = 'none'; continueAfter(); autoT = setTimeout(() => { if (autoRun && state === 'prep' && (raidW || !hornMode)) startBattle(); }, 700); }, 1800); }
function continueAfter() { // NEXT goes straight to the next level's prep; the lobby stays reachable from the title/level badge
 clearBattleFx(); $('modal').style.display = 'none'; state = 'prep'; B = null; E = genEnemy(S.level); texts.length = 0; refreshUI();
 if (raidW) { // stay in the War Horn: next wave straight away, or the horn screen when out of attacks; only LEAVE goes back
   const h = hornState(); if (h.left > 0 && h.wave <= HORN_N) startHornWave();
   else { raidW = 0; E = genEnemy(S.level); refreshUI(); window.openHorn(false); if (autoRun) setAutoRun(false); } }
 if (S.bossQ && S.bossQ.length) { const c = S.bossQ.shift(); save(); giveChest(c); } // boss chest that found no free slot opens now
 else if (S.pickQ && !raidW && !abyssRun) openPick(); // every 10th win: pick a squad
 if (S.level >= HERO_SLOT2_LV && !S.slot2) { S.slot2 = true; save(); slotCard(); }
 if (!autoRun && !raidW && tipsPending(true) && window.Meta && window.Meta.showLobby) window.Meta.showLobby(); } // a new feature to show: open the camp
function slotCard() {
  $('reveal').innerHTML = `<div class="rwrap"><div class="rhead">NEW HERO SLOT</div><div class="rcard big epic"><i>UNLOCKED</i><img src="assets/heroes/${equipped()[0] || 'storm'}.webp" alt=""><b>2 heroes can fight</b><small>Equip a second hero in the Heroes menu. It stands on the right-hand square.</small></div></div>`;
  $('reveal').style.display = 'flex'; revealT = 0;
}
