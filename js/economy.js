'use strict'; // part of the game script: the js/*.js files run in order and share one scope (see index.html)
// ---- actions ----
// place a unit in the best free player cell (melee in front rows, ranged in back rows); returns index or -1
const BENCH_MAX = 150;
const roomFor = () => S.grid.some((g, i) => cellFree(i)) || S.bench.length < BENCH_MAX;
// field first, reserve when the field is full; returns cell index, -2 for reserve, -1 if nowhere
function stowUnit(t, l) { const i = placeUnit(t, l); if (i >= 0) return i; if (S.bench.length < BENCH_MAX) { S.bench.push({ t, l }); return -2; } return -1; }
function placeUnit(t, l) {
  const rows = MELEE(t) ? [0, 1, 2, 3, 4, 5, 6] : [6, 5, 4, 3, 2, 1, 0], order = [3, 2, 4, 1, 5, 0, 6];
  for (const r of rows) for (const c of order) { const i = r * COLS + c; if (cellFree(i)) { S.grid[i] = { t, l: l || 1 }; pops[i] = now(); return i; } }
  return -1;
}
function rollRarity(odds) { const r = Math.random(); let a = 0; for (const [k, p] of odds) { a += p; if (r < a) return k; } return odds[odds.length - 1][0]; }
const ODDS_GOLD = [['common', 0.65], ['rare', 0.25], ['epic', 0.10]], ODDS_GEM = [['rare', 0.7], ['epic', 0.3]];
// wish: chests favour the two Wishlist troops (x3 weight inside the rarity they rolled; the rarity odds do not change)
function pullUnit(odds, wish) { const rar = rollRarity(odds), list = RARITY[rar].units.filter(t => unlocked(t)), w = wish && S.wish ? list.map(t => S.wish.includes(t) ? 3 : 1) : list.map(() => 1);
  let r = Math.random() * w.reduce((a, x) => a + x, 0), k = 0; while (k < list.length - 1 && (r -= w[k]) >= 0) k++; return { t: list[k], rar }; }
function recruit(withGems, tier) {
  if (abyssRun) { if (abyssRun.endless) toast('No recruits in Endless: every fifth wave brings a choice'); else abyssBuy(); return; } // inside the Abyss squads are hired with ✦
  if (state !== 'prep') return;
  if (!roomFor()) { toast('Army full — merge squads first!'); return; }
  if (!withGems && tier == null) { openTiers(); return; }
  let u;
  if (withGems) { if (S.gems < GEM_RECRUIT) { toast('Not enough gems'); return; } S.gems -= GEM_RECRUIT; u = pullUnit(ODDS_GEM); u.stars = rollStars(STAR_ODDS_GEM); }
  else { const T = TIERS[tier], tc = tierCost(tier); if (S.coins < tc) { toast('Not enough gold'); return; } S.coins -= tc; S.recruits++; lastTier = tier; u = pullUnit(T.odds); u.stars = T.stars; }
  u.l = Math.min(MAXLV - 1, recruitLvl() + u.stars - 1); u.toBench = stowUnit(u.t, u.l) === -2;
  sfx(u.stars > 1 || u.rar !== 'common' ? 'merge' : 'buy'); MT('recruit'); tutNext(0); save(); refreshUI(); reveal([u], true);
}
// gem shop (lobby → Shop → Elite troops): stronger squads than any gold tier
// ---- one rate for gems and gold: 1 gem = the price of a 1-star recruit right now (tierCost(0)) ----
const gemGold = () => tierCost(0);
const GOLD_PACKS = [[20, 20], [55, 50], [144, 120]]; // Treasury gold packs: [1-star recruits' worth of gold, gems], each once a day
// a pack is worth n recruits early on, and shrinks later like every other gold source (else bought gold outran the campaign late)
const goldPackGold = n => Math.round(n * Math.min(gemGold(), rewardBase(S.level) / TUNE.rc) / 100) * 100;
// gem shop (lobby → Shop): the Legend Chest, 3 four-star squads (one sure Epic, then Rare/Epic) for TUNE.lc gems. In gold the same
// squads cost 3 x 120k = 24 gems' worth (1 gem = one 15k recruit); the better rarity makes it about 35-50% more army power
const GEM_TROOPS = [{ name: 'Legend Chest', img: 'assets/ui/chest_gold.webp', stars: 4, count: 3, cost: TUNE.lc, odds: [['rare', 0.6], ['epic', 0.4]], daily: 5 }];
// a daily limit keeps gems from buying the whole campaign: past it, gems go to heroes (cards) and the War Horn
const localDay = () => { const d = new Date(Date.now()); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
const troopLeft = k => { const T = GEM_TROOPS[k]; if (!T.daily) return 1e9; if (!S.tb || S.tb.day !== localDay()) S.tb = { day: localDay(), n: {} }; return Math.max(0, T.daily - (S.tb.n[k] || 0)); };
const gemTroopList = () => GEM_TROOPS.map((T, k) => Object.assign({}, T, { left: troopLeft(k), desc: T.count + ' squads at ' + T.stars + ' stars: one Epic for sure, the others Rare or Epic' + (T.daily ? '. ' + troopLeft(k) + ' of ' + T.daily + ' left today' : '') }));
function buyTroop(k) {
  const T = GEM_TROOPS[k]; if (!T) return '';
  if (S.gems < T.cost) return 'Not enough gems';
  if (troopLeft(k) <= 0) return 'Sold out today: new chests at midnight';
  if (S.bench.length + T.count > BENCH_MAX && !roomFor()) return 'Army full — merge squads first!';
  S.gems -= T.cost; S.tb.n[k] = (S.tb.n[k] || 0) + 1; const got = [], l = Math.min(MAXLV - 1, recruitLvl() + T.stars - 1);
  for (let i = 0; i < T.count; i++) { const u = pullUnit(i ? T.odds : [['epic', 1]], true); u.l = l; u.stars = T.stars; if (stowUnit(u.t, l) === -1) { S.coins += sellValue(u) * 2; } got.push(u); }
  sfx('merge'); save(); refreshUI(); reveal(got);
  return got.map(u => TYPES[u.t].name).join(', ') + ' ' + '★'.repeat(T.stars) + ' joined your army!';
}
function openTiers() {
  $('tierList').innerHTML = TIERS.map((T, k) => { const ep = (T.odds.find(o => o[0] === 'epic') || [0, 0])[1];
    return `<div class="tier${S.coins < tierCost(k) ? ' dis' : ''}" data-tier="${k}"><div class="st">${starTag(tierLvl(k))}</div><b>★${tierLvl(k)} SQUAD</b><span class="ep${ep ? '' : ' no'}">${ep ? Math.round(ep * 100) + '% epic chance' : 'no epic'}</span><span class="pr"><span class="coin"></span>${fmt(tierCost(k))}</span></div>`; }).join('')
    + (() => { const r = recruitLvl(); let L = S.level; while (L < S.level + 20000 && recruitLvlAt(L) === r) L++;
      return `<p class="tnote">Recruits now arrive at <b>★${r}</b>.${recruitLvlAt(L) > r ? ` From <b>level ${L}</b> they arrive at <b>★${r + 1}</b> for the same price.` : ''}</p>`; })();
  $('tierList').classList.toggle('tut1', tutOn() && S.tut === 0);   // first recruit: only the cheapest card, framed
  if (tutOn() && S.tut === 0) $('tierList').insertAdjacentHTML('afterbegin', '<p class="tuthint">Tap the <b>★1 SQUAD</b> for 15k</p>');
  for (const b of $('tierList').querySelectorAll('[data-tier]')) b.onclick = () => { const k = +b.dataset.tier; if (S.coins < tierCost(k)) { toast('Not enough gold'); return; } $('tierModal').style.display = 'none'; recruit(false, k); };
  $('tierModal').style.display = 'flex';
}
// ---- chests ----
const CHESTS = { wood: { name: 'Wooden Chest', secs: 60 }, gold: { name: 'Gold Chest', secs: 300 }, boss: { name: 'Boss Chest', secs: 0 }, supply: { name: 'Supply Chest', secs: 0 } };
const chestLeft = c => c.unlockAt ? Math.max(0, (c.unlockAt - Date.now()) / 1000) : null;   // null = not started
const skipGems = secs => Math.max(1, Math.ceil(secs / 30));
function tapChest(i) {
  if (state !== 'prep') return; const c = S.chests[i]; if (!c) return;
  const left = chestLeft(c);
  if (left === null) {
    if (S.chests.some(o => o && o.unlockAt && chestLeft(o) > 0)) { const g = skipGems(CHESTS[c.type].secs); askYes('Another chest is unlocking. Open this one now for ' + g + ' gems?', () => { if (S.gems < g) { toast('Not enough gems'); return; } S.gems -= g; openChest(i); }, 'OPEN'); return; }
    c.unlockAt = Date.now() + CHESTS[c.type].secs * 1000; save(); toast(CHESTS[c.type].name + ' is unlocking'); renderChests(); return;
  }
  if (left > 0) { const g = skipGems(left); askYes('Open now for ' + g + ' gems?', () => { if (S.gems < g) { toast('Not enough gems'); return; } S.gems -= g; openChest(i); }, 'OPEN'); return; }
  openChest(i);
}
function openChest(i) { const c = S.chests[i]; if (!c) return; S.chests[i] = null; giveChest(c); }
// what each chest holds: wood (normal win), gold (daily), boss (every boss kill, never lost to full slots), supply (free every 8 hours)
const CHEST_LOOT = {
  wood: { gold: 0.8, gems: [0, 0], cards: [[['common', 0.75], ['rare', 0.25]]], lv: -1, hero: 0.05 }, // hero: chance of one hero card (halved: hero cards are rare)
  gold: { gold: 3, gems: [0, 0], cards: [[['rare', 1]], [['rare', 0.6], ['epic', 0.4]]], lv: 0, hero: 0.5 },
  boss: { gold: 4, gems: [0, 0], cards: [[['rare', 0.5], ['epic', 0.5]], [['rare', 0.6], ['epic', 0.4]]], lv: 0, hero: 0.5 },
  supply: { gold: 2, gems: [0, 0], cards: [[['rare', 0.7], ['epic', 0.3]]], lv: 0, hero: 0.17 },
};
let chestPend = null; // a squad still to pick (js/daily.js): the chest window stays open until then
function giveChest(c, quiet) {
  const L = CHEST_LOOT[c.type] || CHEST_LOOT.wood, p = rewardBase(c.lvl || S.level), gold = Math.round(p * L.gold);
  const gems = L.gems[0] + Math.floor(Math.random() * (L.gems[1] - L.gems[0] + 1));
  const cards = c.noSquad ? [] : L.cards.map(w => pullUnit(w, true)); // the 10th win: its squad is the one the player picks
  let extra = 0; for (const u of cards) { u.l = Math.max(1, recruitLvl() + (L.lv < 0 ? -TUNE.cu : 0)); if (stowUnit(u.t, u.l) === -1) { u.sold = sellValue(u) * 2; extra += u.sold; } }
  const hc = giveHeroCards(L.hero >= 1 ? L.hero : Math.random() < L.hero ? 1 : 0);
  S.coins += gold + extra; S.gems += gems; MT('chest'); save(); if (!quiet) { sfx('chest'); setTimeout(() => sfx('coin'), 250); } refreshUI();
  $('chestTitle').textContent = CHESTS[c.type].name.toUpperCase(); $('chestTitle').className = 'ribbon' + (c.type === 'wood' ? ' wood' : '');
  $('chestRewards').innerHTML = `<div class="rw"><span class="coin"></span>+${fmt(gold)}</div>${gems ? `<div class="rw"><span class="gem"></span>+${gems}</div>` : ''}` + '<div class="chest-cards">' + Object.entries(hc).map(([k, n]) => `<div class="rcard epic"><img src="${ICONS['h_' + k]}" alt=""><b>${HEROES[k].name}</b><i>HERO CARD x${n}</i></div>`).join('') +
    cards.map(u => `<div class="rcard ${u.rar}"><img src="${ICONS[u.t]}" alt=""><b>${TYPES[u.t].name}</b><i>${RARITY[u.rar].label}</i>${u.sold ? `<em>grid full: +${fmt(u.sold)} gold</em>` : ''}</div>`).join('') + '</div>';
  if (quiet) return;
  $('chestModal').style.display = 'flex';
}
function renderChests() {
  $('chests').innerHTML = S.chests.map((c, i) => {
    if (!c) return `<div class="chest empty"><span>Empty</span></div>`;
    const left = chestLeft(c), lbl = left === null ? 'TAP TO UNLOCK' : left > 0 ? fmtTime(left) : 'OPEN!';
    return `<div class="chest ${c.type === 'boss' ? 'gold boss' : c.type}${left === 0 ? ' ready' : ''}" data-i="${i}"><div class="cbox"></div><span>${lbl}</span></div>`;
  }).join('');
  for (const el of $('chests').querySelectorAll('[data-i]')) el.addEventListener('pointerdown', e => { e.stopPropagation(); tapChest(+el.dataset.i); });
}
const fmtPow = n => n >= 1e6 ? +(n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : Math.round(n).toLocaleString(); // same as the lobby's pw() in meta-ui.js
const fmtTime = s => s >= 60 ? Math.floor(s / 60) + 'm ' + String(Math.floor(s % 60)).padStart(2, '0') + 's' : Math.ceil(s) + 's';
let revealT = 0;
function reveal(cards, fromRecruit) {
  if ($('reveal').parentNode !== document.body) document.body.appendChild($('reveal')); // above the lobby too (shop buys)
  const u = cards[0], st = u.stars || 1, rc = recruitCost(), canMore = fromRecruit && S.coins >= rc && roomFor();
  $('reveal').innerHTML = `<div class="rwrap"><div class="rhead">YOU GOT</div>
    <div class="rstars s${st}"><span class="rnum">★<em>${u.l}</em></span></div>
    <div class="rcard big ${u.rar}"><i>${RARITY[u.rar].label}</i><img src="${ICONS[u.t]}" alt=""><b>${TYPES[u.t].name}${u.l > 1 ? ' · Lv ' + u.l : ''}</b><small>${squadDesc(u.t)}${u.toBench ? '<br><b style="color:#9be37a;font-size:11px">Field full — sent to the reserve</b>' : ''}</small></div>
    ${fromRecruit ? `<div class="rtiers" id="revTiers">${TIERS.map((T, k) => `<button class="rtier${k === lastTier ? ' on' : ''}${S.coins < tierCost(k) ? ' dis' : ''}" data-k="${k}"><span>★${tierLvl(k)}</span><small><span class="coin"></span>${fmt(tierCost(k))}</small></button>`).join('')}</div>
    <div class="rbtns"><button class="gold green" id="revOk">OK</button><button class="gold${canMore ? '' : ' dis'}" id="revMore">RECRUIT MORE<small><span class="coin"></span>${fmt(rc)}</small></button></div>` : ''}</div>`;
  $('reveal').style.display = 'flex'; revealT = fromRecruit ? 0 : (u.rar === 'common' ? 0.9 : 1.6);
  if (fromRecruit) {
    $('revOk').onclick = e => { e.stopPropagation(); $('reveal').style.display = 'none'; };
    $('revMore').onclick = e => { e.stopPropagation(); const c = recruitCost(); if (S.coins >= c && roomFor()) recruit(false, lastTier); else toast(S.coins < c ? 'Not enough gold' : 'Army full — merge squads first!'); };
    for (const b of $('revTiers').querySelectorAll('[data-k]')) b.onclick = e => { e.stopPropagation(); lastTier = +b.dataset.k; // switch tier in place
      for (const o of $('revTiers').children) o.classList.toggle('on', o === b);
      const c = recruitCost(); $('revMore').classList.toggle('dis', !(S.coins >= c && roomFor())); $('revMore').querySelector('small').innerHTML = '<span class="coin"></span>' + fmt(c); };
  }
}
const squadDesc = t => t === 'cavalry' ? '4 riders · charge: first hit x1.5' : t === 'medic' ? '4 medics · never fight: heal the weakest ally from behind' : t === 'xbow' ? '6 crossbows · bolts pierce 2 foes' : t === 'frost' ? '4 mages · slow enemies 30%' : t === 'golem' ? '1 giant · smashes an area' : t === 'guard' ? '4 shield bearers · very tough' : t === 'bomber' ? '6 grenadiers · area damage' : t === 'archer' ? '9 archers · long range' : '9 pikemen · long reach, x1.5 vs big units';
function withdrawAll() { // every field squad goes back to the reserve (nothing is sold)
  if (state !== 'prep' || !S.grid.some(Boolean)) return; let n = 0;
  S.grid.forEach((g, i) => { if (g && S.bench.length < BENCH_MAX) { S.bench.push(g); S.grid[i] = null; n++; } });
  sfx('buy'); save(); refreshUI(); toast(n + ' squads moved to the reserve');
}
function mkUnit(t, l, x, y, team, pow) {
  const T = TYPES[t], m = Math.pow(2, l - 1);
  let hp = T.hp * m, dmg = T.dmg * m;
  if (t === 'boss') { hp = pow * TUNE.bh; dmg = pow * TUNE.bd; }
  return { t, l, x, y, team, hp, maxhp: hp, dmg, range: T.range, speed: T.speed, cd: T.cd, timer: Math.random() * 0.5,
    target: null, retg: 0, r: t === 'boss' ? 36 : t === 'golem' ? 26 : 24, walk: Math.random() * 6, lunge: 0, hit: 0, dead: false, yaw: team === 0 ? Math.PI : 0,
    s: { dmg: 0, taken: 0, heal: 0, kills: 0, die: null, casts: 0 }, // per-unit battle stats (report screens)
    spdVar: 0.85 + Math.random() * 0.3, wob: Math.random() * 6.3, v: 0, delay: Math.random() * 0.25 + (MELEE(t) ? 0 : 0.2) }; // short staggered start: the army surges out together
}
function armyUnits() { // the player's squads as they enter a battle (hero bonus applied)
  const hb = 1 + heroBonus(), out = [];
  S.grid.forEach((g, i) => { if (g) { const p = cellCenter(i, false), u = mkUnit(g.t, g.l, p.x, p.y, 0); u.hp *= hb; u.maxhp *= hb; u.dmg *= hb; u.cell = i; u.loan = !!g.loan; if (g.loan && (raidW || abyssRun || hornMode)) return; if (abyssRun) abyssBuff(u); out.push(u); } });
  return out;
}
const WARDEN_HP = 2; // x2 health: he now walks up from his pad behind the army instead of appearing in its middle; x2 gave back most of his old share (lab L100: 12% -> 22% at lv 4, 39% -> 46% at lv 10)
function heroUnits() { // equipped heroes as they enter a battle
  return equipped().map(k => { const H = HEROES[k], hl = ownRun() ? abyssHeroLv(k) : S.heroes[k].l, m = heroMult(hl) * armyHeroFactor(), hp0 = heroSpawn(k), u = mkUnit('h_' + k, hl, hp0.x, hp0.y, 0);
    const hk = k === 'warden' ? WARDEN_HP : 1; Object.assign(u, { hp: H.hp * m * hk, maxhp: H.hp * m * hk, dmg: H.dmg * m, r: 22, isHero: true, heroKey: k, timer: 1 + Math.random() * 0.3, rush: true }); return abyssRun ? abyssBuff(u) : u; }); // the first blow after ~1 s: at 0-0.5 s the attack clip played as he entered, a leap toward a far foe
}
// fighting strength of one side: total health x total damage per second (square-rooted), the way the two armies wear each other down
const sideStrength = us => { let hp = 0, dps = 0; for (const u of us) { hp += u.maxhp; dps += u.dmg / (u.cd || 1); } return Math.sqrt(hp * dps); };
function nextBattlePower() {
  const enemy = E.filter(Boolean).map((g, i) => mkUnit(g.t, g.l, 0, 0, 1, g.pow));
  return { mine: sideStrength(armyUnits().concat(heroUnits())), enemy: sideStrength(enemy) * 1.1 }; // x1.1: tested on 60 simulated fights, the raw figure favoured the player by about 10%
}
function startBattle() {
  if (state !== 'prep') return; clearBattleFx(); scatterPebbles();
  if (hornMode && !raidW) { window.openHorn(false); return; } // between waves with no attack left: the horn screen, never a campaign fight in the desert
  if (!S.grid.some(Boolean)) { toast('Place some squads first!'); return; }
  if (abyssRun) abyssW = abyssRun.wave;
  undoM = null; // a merge can be undone only until the next battle
  if (S.tut < COACH.length) S.tut = COACH.length; // the coach ends at the first battle, whichever step it was on
  B = { zaps: [], units: [], proj: [], time: 0, over: 0, result: null, lvl: abyssRun ? abyssRun.wave : raidW ? hornLvl(raidW) : S.level, raid: raidW, abyss: abyssRun ? abyssRun.wave : 0, endless: !!(abyssRun && abyssRun.endless), loot: 0, heroes: [], meteors: [], lashes: [], st: {} };
  for (const u of armyUnits()) B.units.push(u);
  const ePts = g => g.t === 'boss' ? g.pow : TYPES[g.t].pts * Math.pow(2, g.l - 1), eSum = E.reduce((a, g) => a + (g ? ePts(g) : 0), 0) || 1;
  E.forEach((g, i) => { if (g) { const p = cellCenter(i, true), u = mkUnit(g.t, g.l, p.x, p.y, 1, g.pow); u.cell = i; if (raidW) u.bounty = hornPot(raidW) * ePts(g) / eSum; if (g.bg) u.bg = 1;
    if (g.rf) { u.hold = 1; (B.rf || (B.rf = [])).push(u); } B.units.push(u); } }); // reinforcements stand where the first look showed them, still until 0:06 (they used to wait off the field: the army seemed to vanish, then pop back)
  B.falls = []; B.breach = null; B.theme = E.theme || '';
  { const nb = nextBattlePower(); B.power = nb.mine; B.epow = nb.enemy; } B.cmd = cmdOn() ? { e: abyssRun ? 0.3 : S.level < CMD_LV + 3 ? 1 : 0.45 } : null; // the first Arrow Rains are ready at once; later ones charge in about 9 s (a third of a fight)
  if (B.cmd && !abyssRun && !S.cmdTip) { S.cmdTip = 1; setTimeout(() => toast('Arrow Rain is ready: tap its button, then tap the thickest enemy group'), 600); }
  for (const u of heroUnits()) { const H = HEROES[u.heroKey]; B.units.push(u); B.heroes.push({ key: u.heroKey, unit: u, cd: H.skill.cd, cdLeft: H.skill.cd * 0.45 }); }
  assignCharges(); // cavalry lanes are fixed now, from the two grids (js/battle.js)
  for (const u of B.units) if (u.team === 0) stat(u).n++;
  const bo = B.units.find(u => u.t === 'boss'); if (bo) { addShake(0.8); buzz(60); ring(bo.x, bo.y, 140, 0xff3a22); ring(bo.x, bo.y, 90, 0xffb08a); setTimeout(() => sfx('boom'), 250); }
  state = 'battle'; stopCheer(); sfx('horn'); buildSkillBar(); refreshUI();
}

// ---- battle report: damage dealt, damage taken and healing per hero and per unit type (player side only) ----
const statKey = u => u.isHero ? 'h_' + u.heroKey : u.summoned ? 'h_warden' : u.t;
function stat(u) { const k = statKey(u); return B.st[k] || (B.st[k] = { key: k, n: 0, dmg: 0, taken: 0, heal: 0, kills: 0, lost: 0 }); }
