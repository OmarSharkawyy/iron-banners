'use strict'; // part of the game script: the js/*.js files run in order and share one scope (see index.html)
const THREE = window.THREE; // loaded offline from vendor/three.bundle.js
const $ = id => document.getElementById(id);
const MT = (e, n) => { try { window.Meta && window.Meta.track(e, n || 1); } catch (err) { console.warn(err); } }; // meta layer (missions / pass / quests)

// test hooks (#view=..., #army=..., window.dbg) work only on a local copy, never on the published site
const DEV = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
// ================= GAME DATA (logic runs in 2D "field" units; 20 units = 1 metre in 3D) =================
// 7x7 grid per side. Field runs y 80..1110 (x 30..510); enemy rows on top, player rows below, hero dais at the bottom.
const GOLD = 1000; // gold is counted in thousands on screen (15k recruits)
const COLS = 7, ROWS = 7, NCELL = COLS * ROWS, CW = 75, CH = 62, GX = 270 - COLS * CW / 2, EY = 100, PY = 594, MAXLV = 25; // merge cap; at 10 the army stopped growing around level 65 while enemies kept climbing
const MIDY = 564, HERO_Y_ = 1068;
const toX = x => (x - 270) / 20, toZ = y => (y - 600) / 20;
const TYPES = {
  // brace: x1.5 damage against big targets (Guardians, Cavalry, Golems, bosses, heroes)
  pike:   { name: 'Pikemen',     hp: 175, dmg: 25, range: 35,  speed: 46, cd: 0.9, base: 10, rar: 'common', pts: 1.5, brace: 1.5 },
  archer: { name: 'Archers',     hp: 80,  dmg: 16, range: 220, speed: 38, cd: 1.0, base: 9,  rar: 'common', pts: 1, proj: 'arrow' },
  bomber: { name: 'Bombers',     hp: 130, dmg: 24, range: 190, speed: 34, cd: 1.8, base: 14, rar: 'rare',   pts: 1.5, proj: 'bomb', splash: 55 },
  guard:  { name: 'Guardians',   hp: 420, dmg: 16, range: 14,  speed: 30, cd: 1.0, base: 16, rar: 'rare',   pts: 1.5, big: 1 },
  golem:  { name: 'Stone Golem', hp: 850, dmg: 52, range: 20,  speed: 24, cd: 1.5, base: 45, rar: 'epic',   pts: 4, splash: 45, big: 1 },
  // unlocked by campaign level (UNLOCK below)
  // each one that opens is a step above the troops before it; the last (Frost, level 160) hits hardest, its health was halved (280 -> 140) so it can fall
  cavalry: { name: 'Cavalry',      hp: 260, dmg: 38, range: 30,  speed: 112, cd: 1.0, base: 22, rar: 'rare', pts: 2,   charge: 1.5, big: 1 },
  medic:   { name: 'Medics',       hp: 140, dmg: 8,  range: 150, speed: 42, cd: 1.0, base: 22, rar: 'rare', pts: 2,   heal: 36, proj: 'bolt', color: 0x9cff8a },
  // Crossbowmen: boss hunters. While the Warlord stands they shoot only him, from 1.6x their range (over the front line); then heroes and big troops.
  // Bosses, heroes and big troops take x10 from them (100 a bolt); a plain squad only 10, less than an archer's blow
  xbow:    { name: 'Crossbowmen',  hp: 95,  dmg: 10, range: 250, speed: 36, cd: 1.5, base: 26, rar: 'epic', pts: 2.5, proj: 'arrow', pierce: 1, bane: 10 },
  // Frost Mages: each bolt chills every foe round the hit, the Warlord too: they move and strike at 40% speed, for 1 s at level 1 and longer each level
  frost:   { name: 'Frost Mages',  hp: 140, dmg: 50, range: 210, speed: 34, cd: 1.4, base: 28, rar: 'epic', pts: 2.5, proj: 'bolt', color: 0x9fe8ff, slow: 0.3 },
  boss:   { name: 'Warlord',     hp: 0,   dmg: 0,  range: 26,  speed: 26, cd: 1.3, splash: 60 }
};
const UNITS = ['pike', 'archer', 'bomber', 'guard', 'golem', 'cavalry', 'medic', 'xbow', 'frost'];
const RARITY = { common: { label: 'COMMON', color: '#b9c0cc', units: ['pike', 'archer'] }, rare: { label: 'RARE', color: '#4fb8ff', units: ['bomber', 'guard', 'cavalry', 'medic'] }, epic: { label: 'EPIC', color: '#c27bff', units: ['golem', 'xbow', 'frost'] } };
// a new troop joins every 40 campaign levels, and only from Banner March: at its level it waits there to be claimed.
// Until then it is in no chest, recruit or shop pull (0%). Enemies (L given) bring it from its level on.
const UNLOCK = { medic: 40, cavalry: 80, xbow: 120, frost: 160 }; // Medics first: cavalry comes with the breakthrough lanes, once the player knows the grid
const unlocked = (t, L) => L != null ? L >= (UNLOCK[t] || 0) : !UNLOCK[t] || (S.level >= UNLOCK[t] && !!(S.troops || {})[t]);
const troopReady = () => Object.keys(UNLOCK).filter(t => S.level >= UNLOCK[t] && !(S.troops || {})[t]).length; // waiting in Banner March
const RUN = 1.7; // battlefield speed multiplier: squads run instead of marching
const MELEE = t => t === 'pike' || t === 'guard' || t === 'boss' || t === 'golem' || t === 'cavalry';
const SQ = { pike: 9, archer: 9, bomber: 6, guard: 4, golem: 1, boss: 1, cavalry: 4, medic: 4, xbow: 6, frost: 4 };
const TSCALE = { pike: 1.75, archer: 1.75, bomber: 1.8, guard: 1.95, golem: 3.4, boss: 4.6, cavalry: 1.75, medic: 1.8, xbow: 1.8, frost: 1.9 };
const FSP = 1.32, FSPX = FSP * 75 / 66; // formation spacing (sideways follows the wider cells)
const MAPS = [
  { name: 'Ashgrave Fields', stone: [62, 70, 98], gap: '#141827', acc: 'moss',  deco: 'deadtree', glow: 0x8fb4ff, fog: 0x10142a, key: 0x9fb8ff, torch: 0x7fa8ff },
  { name: 'Duskhollow Ruins', theme: 'ruins', stone: [70, 76, 92], gap: '#11141c', acc: 'moss', deco: 'deadtree', glow: 0x7fe8ff, fog: 0x1b2232, key: 0xaec4ff, torch: 0x6fe6ff },
  { name: 'Frostmere Pass', stone: [92,110,134], gap: '#1f2836', acc: 'frost', deco: 'icepine',  glow: 0x96e6ff, fog: 0x18222f, key: 0xd8ecff, torch: 0x8fe0ff },
  { name: 'Emberfall Ridge', stone: [72, 50, 46], gap: '#120a0a', acc: 'lava',  deco: 'rock',     glow: 0xff6e32, fog: 0x1c0b08, key: 0xffb090, torch: 0xff5a20 },
  // War Horn only (not in the campaign rotation): sun-baked desert with cacti, so the mode never looks like a campaign level
  { name: 'Sunscar Desert', theme: 'desert', stone: [196, 160, 112], gap: '#7a5a34', acc: 'sand', deco: 'cactus', glow: 0xffd98a, fog: 0xe2c08c, key: 0xfff0d6, torch: 0xffb060 },
  // the Abyss only: violet stone under a cold purple glow
  { name: 'The Inverted Stair', arena: 'abyss', stone: [74, 56, 104], gap: '#0e0818', acc: 'moss', deco: 'deadtree', glow: 0xb070ff, fog: 0x160c26, key: 0xc8a8ff, torch: 0xa060ff },
  // World Boss: the Crownforge, one variant per giant (WB_MI + index in WB_BOSSES), built in js/arenas.js
  { name: 'The Crownforge', arena: 'crown', v: 0, glow: 0xffa050 }, { name: 'The Crownforge', arena: 'crown', v: 1, glow: 0xdff4ff },
  { name: 'The Crownforge', arena: 'crown', v: 2, glow: 0xb8e070 }, { name: 'The Crownforge', arena: 'crown', v: 3, glow: 0xa8c4ff },
  // Endless Survival
  { name: 'Lastlight Pass', arena: 'pass', glow: 0xffc070 }
];
const CAMPAIGN_MAPS = 4, DESERT_MI = 4;
const mapIdx = L => Math.floor((L - 1) / 10) % CAMPAIGN_MAPS;

// ---- heroes (original characters) ----
const HEROES = {
  storm:  { name: 'Stormcaller',    title: 'Archmage of the Peaks', unlock: 1,  price: 30 * GOLD, hp: 260, dmg: 22, range: 250, speed: 32, cd: 1.2, proj: 'bolt', color: 0x8fe0ff,
            skill: { name: 'Chain Lightning', cd: 9,  desc: 'Lightning strikes up to 5 enemy squads (x1.8 damage).' } },
  dawn:   { name: 'Sister of Dawn', title: 'Healer of the Order',   unlock: 15, price: 80 * GOLD, hp: 300, dmg: 12, range: 230, speed: 32, cd: 1.1, proj: 'bolt', color: 0xffe08a,
            skill: { name: 'Radiant Mend',    cd: 12, desc: 'Heals every allied squad for 35% of its health.' } },
  warden: { name: 'Iron Warden',    title: 'Shield of the Realm',   unlock: 40, price: 90 * GOLD, hp: 700, dmg: 28, range: 16,  speed: 40, cd: 1.0,
            skill: { name: 'Call to Arms',    cd: 15, desc: 'Summons two pikemen squads at the front line.' } },
  tide:   { name: 'Tide Sorceress', title: 'Keeper of the Deep',    unlock: 60, price: 95 * GOLD, hp: 290, dmg: 24, range: 235, speed: 31, cd: 1.3, proj: 'bolt', color: 0x4fd8ff,
            skill: { name: 'Tidal Lash',      cd: 11, desc: 'Gathers the sea, then a water whip lashes every enemy squad in its line (x2.4 damage), bursts at its tip and throws 4 water orbs.' } },
  ember:  { name: 'Ember Witch',    title: 'Mistress of Flame',     unlock: 90, price: 100 * GOLD, hp: 280, dmg: 26, range: 240, speed: 30, cd: 1.4, proj: 'bolt', color: 0xff7a2a,
            skill: { name: 'Meteor',          cd: 14, desc: 'A meteor strikes the densest enemy group (x5 damage, wide area).' } }
};
const HKEYS = Object.keys(HEROES), HERO_MAX = 15, HERO_SLOT2_LV = 150;
// skill ranks: at hero level 5, 10 and 15 the skill changes in a way you see, not only in its numbers (js/battle.js castSkill)
const SKILL_LV = [5, 10, 15], skillTier = l => l >= 15 ? 3 : l >= 10 ? 2 : l >= 5 ? 1 : 0;
const SKILL_UP = {
  storm:  ['The lightning jumps to 6 squads', 'The lightning jumps to 7 squads', 'The lightning jumps to 8 squads'],
  dawn:   ['After the heal, a shield of 10% health for 3 s', 'Shield of 15% health for 3 s', 'Shield of 20% health for 4 s'],
  warden: ['His pikemen come 30% stronger', 'A third pikemen squad joins the call', 'Three squads, 60% stronger'],
  tide:   ['Soaked squads stay wet 4 s (was 3)', 'The splash throws 6 water orbs (was 4)', '8 water orbs, wet for 5 s'],
  ember:  ['The meteor leaves burning ground for 3 s', 'Burning ground lasts 4 s and spreads wider', 'Burning ground for 5 s, hotter and wider']
};
// two hero squares beside the player grid (left, right); the second opens at level 150 (Banner March)
const HERO_SQ = [{ x: 195, y: PY + 7 * CH + 46 }, { x: 345, y: PY + 7 * CH + 46 }]; // hero pads behind the player grid: on a phone the old side squares sat half off screen
const heroCap = () => ownRun() ? abyssRun.heroes.length : S.level >= HERO_SLOT2_LV || S.slot2 ? 2 : 1;
for (const k of HKEYS) { const h = HEROES[k]; TYPES['h_' + k] = { name: h.name, range: h.range, speed: h.speed, cd: h.cd, proj: h.proj, color: h.color }; }
// balance knobs (tools/sim.js can override them with #view=sim&eb=..&eg=..&bs=..&bh=..&bd=..&hf=..)
// progression (reference-style slow growth): the army 'tier' is the squad level the campaign expects at level L.
// It rises fast early and ever more slowly (log curve), reaching about 24 at level 10000. Enemies, recruits and gold all follow it.
//  ra, rk: tier curve · rd: recruits arrive rd levels below the tier · ef: enemy size · rc, rz: gold per win vs what the curve needs
//  (rc / (1 + L / rz): generous early, break-even near rz, short later, so free players slow down and heroes/gems carry them)
//  hbn: army bonus per hero star (%), owned heroes count even when not fighting
//  rc, rz, rp: a normal win pays rc recruits' worth of gold (1-star, at the current recruit price), shrinking as / (1 + L / rz)^rp
//  pp, pm: worn-down enemy: after 2 defeats on the same level the enemy loses pp per further defeat, at most pm (no hard walls)
//  rs, rt: past army tier rt, recruits fall behind the enemy tier by rs per tier (the late-game squeeze: more merges per level)
//  rp: power on the (1 + L / rz) gold decay · ir: camp treasury (wins per hour) · hp: War Horn gold · hgm: War Horn gems · cn: hero cards per level (x level) · cg: gems per hero card · lc: Legend Chest price
const TUNE = { ra: 3.83, rk: 25, rd: 2, ef: 0.8, rc: 1, rz: 200, rp: 1, rs: 0.25, rt: 6, pp: 0.03, pm: 0.35, ir: 1, hp: 1, hgm: 0.25, cn: 4, cg: 6, lc: 25, bm: 1.4, bs: 0.6, bh: 110, bd: 4.5, hb: 3, hg: 0.35, ho: 0, wv: 1, mh: 1.2, hbn: 1, rf: 0.2, cu: 1, ed: 1.1, ez: 450, dp: 2, hc: 14 };  // ed, ez: enemy difficulty ed * (1 + L / ez) on top of the curve (gold does not follow it: the slow squeeze)  // rf: least gold per win (in recruits) · cu: chest squads arrive cu levels below the recruit level
if (DEV && /view=sim/.test(location.hash)) for (const k in TUNE) { const m = location.hash.match(new RegExp('[&#]' + k + '=([0-9.]+)')); if (m) TUNE[k] = +m[1]; }
// hero strength in 'median squads': 3x at 1 star, about 18x at 15 stars, times the army factor below
const heroMult = l => TUNE.hb * (1 + TUNE.hg * (Math.min(HERO_MAX, l) - 1));
// a hero fights at the strength of your best 20 squads: their summed strength (2^(level-1) each) / 20 / TUNE.hc, never below a fresh recruit.
// It used the 20th-best squad's level (the median under 20 squads): adding a weak 20th squad or merging on the field could cut the hero
// to a quarter or less (8192 -> 64 in tools/sim.js mode=lab&test=p1). With a sum, adding a squad never lowers it and a merge never does either.
// hc = 14 stays near the old balance (tools/sim.js, to 500 / 300: bot 9.9 -> 9.2 days, hero share 2.1% -> 5.2%; f2p 5.6 -> 5.2 days, 4.9% -> 5.9%). hc = 10 gave 6.9% and an 11% faster bot.
function armyHeroFactor() { const ls = S.grid.filter(Boolean).map(g => g.l).sort((a, b) => b - a); if (!ls.length) return 1;
  const top = ls.slice(0, 20).reduce((a, l) => a + Math.pow(2, l - 1), 0) / 20 / TUNE.hc;
  return Math.pow(2, TUNE.ho) * Math.max(Math.pow(2, Math.max(0, recruitLvl() - 1)), top); }
const heroUpCost = l => 2 * GOLD * l;                      // token gold fee; the real gate is cards
const heroCardNeed = l => l < 5 ? 2 * l : Math.round(TUNE.cn * l); // 2, 4, 6, 8 up to Lv 5 (20 cards, was 40: the first skill rank came only after ~9 days without buying cards), then 20, 24 ... as before
const CARD_GEMS = TUNE.cg; // gems per hero card bought on the Heroes page (a full hero, 420 cards, is about 2,520 gems)                            // cards to go from level l to l+1 (2, 4, ... 28; 210 to max a hero)
const heroBonus = () => ownRun() ? 0 : HKEYS.reduce((a, k) => a + (S.heroes[k] && S.heroes[k].own ? S.heroes[k].l * TUNE.hbn : 0), 0) / 100; // +1% army power per owned hero star (was 2%: four maxed heroes gave +120%)
function giveHeroCards(n) { // random cards, owned heroes twice as likely; returns {key: count}
  const got = {}; for (let i = 0; i < n; i++) { const pool = HKEYS.flatMap(k => heroUnlocked(k) ? [k, k] : [k]), k = pool[Math.floor(Math.random() * pool.length)]; S.heroes[k].cards = (S.heroes[k].cards || 0) + 1; got[k] = (got[k] || 0) + 1; }
  return got;
}
function showHeroCards(got, title) { // 'YOU GOT' popup for hero cards: who got them and how close each hero is to its next level
  const e = Object.entries(got || {}); if (!e.length) return;
  if ($('reveal').parentNode !== document.body) document.body.appendChild($('reveal'));
  $('reveal').innerHTML = `<div class="rwrap"><div class="rhead">${title || 'HERO CARDS'}</div><div class="rcards">${e.map(([k, n]) => { const st = S.heroes[k], need = heroCardNeed(st.l);
    return `<div class="rcard epic hc"><img src="${ICONS['h_' + k]}" alt=""><b>${HEROES[k].name}</b><i>+${n} CARD${n > 1 ? 'S' : ''}</i><small>${heroUnlocked(k) ? (st.l >= HERO_MAX ? 'max level' : `${Math.min(st.cards || 0, need)}/${need} to level ${st.l + 1}`) : 'not unlocked yet'}</small></div>`; }).join('')}</div>
    <div class="rbtns"><button class="gold green" id="revOk">OK</button></div></div>`;
  $('reveal').style.display = 'flex'; revealT = 0; $('revOk').onclick = e => { e.stopPropagation(); $('reveal').style.display = 'none'; };
}
function heroLevelUp(k) { const st = S.heroes[k], need = heroCardNeed(st.l), c = heroUpCost(st.l);
  if (!heroUnlocked(k) || st.l >= HERO_MAX) return 'max'; if ((st.cards || 0) < need) return 'cards'; if (S.coins < c) return 'gold';
  st.cards -= need; S.coins -= c; st.l++; return ''; }
const HERO_PACK = { cards: 3, cost: 40 }; // gem shop
// ---- income that does not need a win: the camp treasury fills over time (about one win per hour, up to 8 hours), plus a free Gold Chest every 20 hours ----
const IDLE_RATE = TUNE.ir, IDLE_CAP_H = 8, DAILY_H = 20;
const idleHours = () => S.idleT ? Math.min(IDLE_CAP_H, Math.max(0, (Date.now() - S.idleT) / 3600000)) : 0;
const idleGold = () => Math.floor(rewardBase(S.level) * IDLE_RATE * idleHours() / 100) * 100;
// on top of the treasury: every full hour the game is open (and on screen) adds 25k gold and 2 gems, kept until collected (max 24 hours)
const ONLINE_GOLD = 25 * GOLD, ONLINE_GEMS = 0, ONLINE_CAP = 24;
const onlineH = () => S.onH || 0;
function claimIdle() { const g = idleGold() + onlineH() * ONLINE_GOLD, gm = onlineH() * ONLINE_GEMS; if (g <= 0 && gm <= 0) return 0; S.coins += g; S.gems += gm; S.onH = 0; S.idleT = Date.now(); save(); return { g, gm }; }
const SUPPLY_H = 8;
const supplyLeft = () => { if (!S.supplyAt) S.supplyAt = Date.now() - SUPPLY_H * 3600000; return Math.max(0, SUPPLY_H * 3600 - (Date.now() - S.supplyAt) / 1000); };
const supplyGems = () => Math.max(5, Math.ceil(supplyLeft() / 3600 * 6));               // 6 gems per hour left
const supplyGold = () => Math.max(1000, Math.round(rewardBase(S.level) * 3 * supplyLeft() / (SUPPLY_H * 3600) / 100) * 100);
function renderSupply() {
  const left = supplyLeft(), k = 1 - left / (SUPPLY_H * 3600);
  $('supplyBtn').classList.toggle('ready', left === 0); $('supplyFill').style.width = (k * 100).toFixed(1) + '%';
  $('supplyLbl').textContent = left === 0 ? 'FREE!' : left >= 3600 ? Math.floor(left / 3600) + 'h ' + String(Math.floor(left % 3600 / 60)).padStart(2, '0') + 'm' : fmtTime(left);
}
function openSupply() {
  if (state === 'battle' || state === 'result') return; const left = supplyLeft();
  if (left === 0) { S.supplyAt = Date.now(); backToLobby = false; giveChest({ type: 'supply', lvl: S.level }); renderSupply(); return; }
  $('supplyGemBtn').innerHTML = `<span class="gem"></span>${supplyGems()}`; $('supplyGoldBtn').innerHTML = `<span class="coin"></span>${fmt(supplyGold())}`;
  $('supplyGemBtn').className = 'gold' + (S.gems < supplyGems() ? ' dis' : ''); $('supplyGoldBtn').className = 'gold green' + (S.coins < supplyGold() ? ' dis' : '');
  $('supplyTime').textContent = 'Free in ' + (left >= 3600 ? Math.floor(left / 3600) + 'h ' + String(Math.floor(left % 3600 / 60)).padStart(2, '0') + 'm' : fmtTime(left)); $('supplyModal').style.display = 'flex';
}
function buySupply(cur) {
  const cost = cur === 'gems' ? supplyGems() : supplyGold(), have = cur === 'gems' ? S.gems : S.coins;
  if (have < cost) { toast(cur === 'gems' ? 'Not enough gems' : 'Not enough gold'); return; }
  if (cur === 'gems') S.gems -= cost; else S.coins -= cost;
  S.supplyAt = Date.now(); $('supplyModal').style.display = 'none'; backToLobby = false; giveChest({ type: 'supply', lvl: S.level }); renderSupply();
}
function checkDaily() { return false; // the Supply Chest in the lobby replaced the daily chest slot
}
function checkDailyOld() { // drops a Gold Chest into a free slot once the 20 hours are up
  if (!S.dailyAt) { S.dailyAt = Date.now() - DAILY_H * 3600000; }
  if (Date.now() - S.dailyAt < DAILY_H * 3600000) return false;
  const slot = S.chests.findIndex(c => !c); if (slot < 0) return false;
  S.chests[slot] = { type: 'gold', lvl: S.level, unlockAt: 0, daily: true }; S.dailyAt = Date.now(); save(); return true;
}
// ---- War Horn: every 8 hours the horn sounds and 10 waves of raiders come, each stronger than the last.
// 10 attacks per horn. Every kill drops gold (kept even on a loss); clearing a wave pays gems; waves 5 and 10 bring a warlord, wave 10 a Boss Chest.
const HORN_H = 8, HORN_N = 10;
let raidW = 0; // wave being fought (0 = campaign)
let abyssRun = null, abyssW = 0; // the Abyss (or Endless) run being played and its wave (js/abyss.js, js/endless.js); null / 0 outside it
const ownRun = () => !!abyssRun && !abyssRun.endless; // the Abyss proper: its own heroes and army (Endless fights with yours)
let hornMode = false; // inside the War Horn (desert) until the player taps LEAVE, also between waves
// wave strength = the campaign enemy at your level x a fixed step of +12% per wave: 55% at wave 1, 87% at 5, 97% at 6, 152% at 10.
// (It went by level, which grows the enemy unevenly: at level 138 waves 1-5 were easy and wave 6 sat at level 174, far above the army.)
const hornMul = w => 0.55 * Math.pow(1.12, w - 1);
const smoothPts = L => enemySmooth(L) * difficulty(L);
const hornPts = w => smoothPts(S.level) * hornMul(w);
const hornLvl = w => { const t = hornPts(w); let L = 1; while (L < 20000 && smoothPts(L) < t) L++; return L; }   // the campaign level with that strength (shown on the horn card)
const hornExtraGems = h => Math.min(160, 20 * Math.pow(2, h.extra || 0));           // one more attack: 20, 40, 80, 160 gems
const hornPot = w => rewardBase(S.level) * TUNE.hp * 2.5 * (0.8 + 0.25 * w);                   // gold dropped by all the wave's enemies (x2.5: it paid too little for the risk)
// gems come only from boss fights: 5-10 at random (the campaign every 5th level, War Horn waves 5 and 10, the World Boss)
const bossGems = () => 5 + Math.floor(Math.random() * 6), hornBoss = w => w === 5 || w === HORN_N;
const hornGems = w => hornBoss(w) ? bossGems() : 0;
function hornState() {
  const h = S.horn || (S.horn = { at: 0, wave: 1, left: HORN_N });
  if (Date.now() - h.at >= HORN_H * 3600000) { h.at = Date.now(); h.wave = 1; h.left = HORN_N; h.extra = 0; }
  return h;
}
const hornLeft = () => Math.max(0, HORN_H * 3600 - (Date.now() - hornState().at) / 1000);
const hm = s => Math.floor(s / 3600) + 'h ' + String(Math.floor(s % 3600 / 60)).padStart(2, '0') + 'm';
// milestone track: every wave you clear counts forever; passing a mark pays once
const HM_REW = [['gems', 15], ['gold', 2], ['supply', 1], ['gems', 25], ['cards', 1], ['boss', 1]]; // hero cards are rare: 1 here (was 2)
const hmNeed = i => 5 * (i + 1) + 5 * Math.floor(i * i / 6);   // 5, 10, 15, 20, 30, 35, 45 …
const hmRew = i => HM_REW[i % HM_REW.length];
function hmClaim(i) {
  const h = hornState(); if ((h.claimed || 0) !== i || (h.total || 0) < hmNeed(i)) return;
  h.claimed = i + 1; const [k, n] = hmRew(i);
  if (k === 'gems') { S.gems += n; toast('+' + n + ' gems'); } else if (k === 'gold') { const g = Math.round(rewardBase(S.level) * n); S.coins += g; toast('+' + fmt(g) + ' gold'); }
  else if (k === 'cards') showHeroCards(giveHeroCards(n)); else { save(); giveChest({ type: k, lvl: S.level }); }
  sfx('buy'); save(); refreshUI(); renderHorn();
}
function hmReady() { const h = hornState(), tot = h.total || 0; let i = h.claimed || 0, n = 0; while (tot >= hmNeed(i) && n < 500) { i++; n++; } return n; }
function hmClaimAll() { // every reached milestone in one tap: one summary instead of a popup per reward
  const h = hornState(); let n = hmReady(); if (!n) return;
  const c0 = S.coins, g0 = S.gems; let cards = 0, chests = 0;
  while (n-- > 0) { const i = h.claimed || 0, [k, v] = hmRew(i); h.claimed = i + 1;
    if (k === 'gems') S.gems += v; else if (k === 'gold') S.coins += Math.round(rewardBase(S.level) * v); else if (k === 'cards') cards += v; else { giveChest({ type: k, lvl: S.level }, true); chests++; } }
  const got = cards ? giveHeroCards(cards) : null;
  toast([S.coins > c0 ? '+' + fmt(S.coins - c0) + ' gold' : '', S.gems > g0 ? '+' + (S.gems - g0) + ' gems' : '', chests ? chests + (chests > 1 ? ' chests opened' : ' chest opened') : '', cards ? cards + ' hero cards' : ''].filter(Boolean).join(' · '));
  sfx('buy'); save(); refreshUI(); renderHorn(); if (got) showHeroCards(got);
}
function hmTrack() {
  const h = hornState(), tot = h.total || 0, c = h.claimed || 0, first = Math.max(0, c - 1), ids = [0, 1, 2, 3, 4, 5].map(k => first + k);
  // nodes sit evenly along the bar (placing them by value bunched 5, 10, 15 on top of each other on phones); the fill steps between them
  const lo = first ? hmNeed(first - 1) : 0, pos = k => (k + 0.5) / 6 * 100, needs = ids.map(hmNeed);
  let pct = 0; for (let k = 0; k < 6; k++) { const a = k ? needs[k - 1] : lo, x0 = k ? pos(k - 1) : 0; if (tot >= needs[k]) pct = pos(k); else { pct = x0 + (pos(k) - x0) * Math.max(0, tot - a) / (needs[k] - a); break; } }
  const ic = { gems: '<span class="gem"></span>', gold: '<span class="coin"></span>', supply: '<span class="hm-ch"></span>', boss: '<span class="hm-ch b"></span>', cards: '<img src="assets/ui/heroes.webp" alt="hero cards" style="width:1.6em;height:1.6em;object-fit:contain;vertical-align:middle">' };
  const nr = hmReady();
  return `<div class="hm"><div class="hm-top"><b>${tot}</b><small>waves cleared</small>${nr > 1 ? `<button class="bm-all" id="hmAll">Claim all (${nr})</button>` : ''}</div><div class="hm-bar"><i style="width:${pct}%"></i>${ids.map((i, k) => { const [kk, n] = hmRew(i), got = i < c, rdy = !got && i === c && tot >= hmNeed(i);
    return `<button class="hm-n${got ? ' got' : rdy ? ' rdy' : ''}" style="left:${pos(k)}%" ${rdy ? `data-hm="${i}"` : ''}>${ic[kk]}${kk === 'gems' || kk === 'cards' ? '<em>' + n + '</em>' : ''}<small>${hmNeed(i)}</small></button>`; }).join('')}</div></div>`;
}
function renderHorn() {
  const h = hornState(), done = h.wave > HORN_N;
  const pips = Array.from({ length: HORN_N }, (_, i) => { const w = i + 1; return `<i class="${w < h.wave ? 'ok' : w === h.wave ? 'on' : ''}${w === 5 || w === 10 ? ' boss' : ''}">${w < h.wave ? '✓' : w === 5 || w === 10 ? '☠' : w}</i>`; }).join('');
  $('hornBody').innerHTML = hmTrack() + `<div class="hn-art"><div class="hn-glow"></div><b>WAR HORN</b><small>Raiders gather at the walls. Hold for ten waves.</small></div>
    <div class="hn-pips">${pips}</div>
    ${done ? '<p class="hn-done">All ten waves held! The horn sounds again soon.</p>' : `<div class="hn-next"><span>Wave ${h.wave}${h.wave === 5 || h.wave === 10 ? ' · Warlord' : ''}</span>
      <div class="hn-rw"><span><span class="coin"></span>up to ${fmt(Math.round(hornPot(h.wave) / 100) * 100)}</span>${hornBoss(h.wave) ? '<span><span class="gem"></span>5-10</span>' : ''}${h.wave === HORN_N ? '<span>👑 Boss Chest</span>' : ''}</div>
      <small>Enemy strength ⚔ level ${hornLvl(h.wave)}</small></div>`}
    <div class="hn-foot"><span>Attacks <b>${h.left}/${HORN_N}</b></span><span>New horn in <b>${hm(hornLeft())}</b></span></div>
    ${!done && !h.left ? `<button class="gold" id="hornMore">+1 ATTACK <span class="gem"></span>${hornExtraGems(h)}</button>` : `<button class="gold${done ? ' dis' : ''}" id="hornGo">ATTACK</button>`}`;
  for (const b of $('hornBody').querySelectorAll('[data-hm]')) b.onclick = () => hmClaim(+b.dataset.hm);
  if ($('hmAll')) $('hmAll').onclick = hmClaimAll;
  if ($('hornGo')) $('hornGo').onclick = () => { if (done || !h.left) { toast(done ? 'All waves cleared' : 'No attacks left until the next horn'); return; } startHornWave(); };
  if ($('hornMore')) $('hornMore').onclick = () => { const g = hornExtraGems(h); if (S.gems < g) { toast('Not enough gems'); return; } S.gems -= g; h.left = 1; h.extra = (h.extra || 0) + 1; sfx('buy'); save(); refreshUI(); renderHorn(); };
}
function startHornWave() {
  const h = hornState(), first = !hornMode; raidW = h.wave; hornMode = true; E = genEnemy(hornLvl(raidW), raidW === 5 || raidW === 10, raidW * 31 + (h.at % 997), hornPts(raidW));
  $('hornModal').style.display = 'none'; backToLobby = false; sfx('start'); refreshUI(); if (first) mapCard('WAR HORN', 'Wave ' + raidW + ' of ' + HORN_N + ' · ' + MAPS[DESERT_MI].name, 'Place your squads and press BATTLE'); // only on the way in: between waves the next one just appears, like the next campaign level
}
function finishHorn() {
  const win = B.result === 'win', h = hornState(), w = B.raid;
  h.left = Math.max(0, h.left - 1);
  B.reward = Math.round(B.loot / 100) * 100; B.gems = 0; B.chest = null; B.cards = null;
  if (win) { B.gems = hornGems(w); S.gems += B.gems; h.wave = w + 1; h.total = (h.total || 0) + 1; if (w === HORN_N) { B.chest = 'boss'; S.bossQ = (S.bossQ || []).concat([{ type: 'boss', lvl: S.level }]); B.cards = Math.random() < 0.5 ? giveHeroCards(1) : null; } } // hero cards are rare: half the time
  S.coins += B.reward; MT('battle'); if (win) MT('win');
  save(); if (!win) sfx('lose'); renderResult(win);
  $('modal').style.display = 'flex'; refreshUI(); if (B.reward > 0) setTimeout(() => coinFly($('rsRew').querySelector('.coin')), 260);
  if (autoRun) setAutoRun(false);
}
window.openHorn = lobby => { if (state === 'battle') return; backToLobby = !!lobby;
  { const h = hornState(); if (S.tips && S.tips.horn && !S.tips.horngo && !h.left && h.wave <= HORN_N) { h.left = 1; save(); } } // free trial attack for the War Horn tip
  renderHorn(); $('hornModal').style.display = 'flex'; runTips(); };
// ---- The Forge: spare squads from the reserve are burned into heat; a full heat bar forges one Rare (or, at double heat, Epic) squad of the type the player picks.
let fuseSel = [];
const heatOf = g => unitPts(g);                                            // a squad gives heat equal to its strength
const forgeLvl = () => Math.min(MAXLV - 1, recruitLvl() + 1);             // forged squads come out one level above a recruit
const forgeNeed = rar => Math.ceil(3 * 1.5 * Math.pow(2, recruitLvl() - 1) * (rar === 'epic' ? 2 : 1));
const forgeTypes = () => UNITS.filter(t => TYPES[t].rar !== 'common' && unlocked(t));
function renderFusion() {
  fuseSel = fuseSel.filter(i => S.bench[i] && !isLocked(S.bench[i])); const heat = S.heat || 0, nR = forgeNeed('rare'), nE = forgeNeed('epic');
  const add = fuseSel.reduce((a, i) => a + heatOf(S.bench[i]), 0), pct = v => Math.min(100, v / nE * 100);
  const order = S.bench.map((u, i) => ({ u, i })).sort((a, b) => a.u.l - b.u.l || a.u.t.localeCompare(b.u.t));
  const opts = forgeTypes().map(t => { const need = forgeNeed(TYPES[t].rar), ok = heat >= need;
    return `<button class="fg-opt ${TYPES[t].rar}${ok ? '' : ' dis'}" data-fg="${t}"><img src="${ICONS[t]}" alt=""><b>${TYPES[t].name}</b><small>★${forgeLvl()} · ${fmt(need)} heat</small></button>`; }).join('');
  $('fusionList').innerHTML = `<div class="fg-bar"><i style="width:${pct(heat)}%"></i><u style="left:${pct(heat)}%;width:${Math.max(0, pct(heat + add) - pct(heat))}%"></u><em style="left:50%" title="Rare"></em><span>${fmt(Math.floor(heat))} / ${fmt(nE)} heat</span></div>
    <p class="fu-info">Burn squads you no longer need. At <b>${fmt(nR)}</b> heat forge a Rare squad, at <b>${fmt(nE)}</b> an Epic one. <small>You pick the troop.</small></p>
    <div class="fg-opts">${opts}</div>
    <button class="gold${fuseSel.length ? '' : ' dis'}" id="fuseBtn">BURN ${fuseSel.length || ''} <small>+${fmt(add)} heat</small></button>
    <div class="fu-sec">IN RESERVE (${S.bench.length})</div>
    <div class="fu-grid">${order.map(({ u, i }) => `<div class="fu-t ${TYPES[u.t].rar}${fuseSel.includes(i) ? ' sel' : ''}${isLocked(u) ? ' lkd' : ''}" data-fb="${i}"><img src="${ICONS[u.t]}" alt=""><i>★${u.l}</i>${isLocked(u) ? '<s class="lk">🔒</s>' : ''}</div>`).join('') || '<p class="fu-none">Your reserve is empty. Squads that do not fit on the field go there.</p>'}</div>`;
  for (const el of $('fusionList').querySelectorAll('[data-fb]')) el.onclick = () => { const i = +el.dataset.fb, k = fuseSel.indexOf(i); if (isLocked(S.bench[i])) { toast('🔒 Locked squad: unlock it in the War Camp (long press) to burn it'); return; } if (k >= 0) fuseSel.splice(k, 1); else fuseSel.push(i); sfx('tap'); renderFusion(); };
  for (const el of $('fusionList').querySelectorAll('[data-fg]')) el.onclick = () => forge(el.dataset.fg);
  $('fuseBtn').onclick = () => { if (!fuseSel.length) { toast('Pick squads from your reserve first'); return; } burn(); };
}
function burn() {
  S.heat = (S.heat || 0) + fuseSel.reduce((a, i) => a + heatOf(S.bench[i]), 0);
  S.bench = S.bench.filter((_, i) => !fuseSel.includes(i)); fuseSel = [];
  if (S.tips && S.tips.forgepick && !S.tips.forgemake && S.heat < forgeNeed('rare')) { S.heat = forgeNeed('rare'); toast('Free trial: the Forge is hot enough for one Rare squad'); }
  sfx('boom'); save(); refreshUI(); renderFusion();
}
function forge(t) {
  const need = forgeNeed(TYPES[t].rar); if ((S.heat || 0) < need) { toast('Not enough heat'); return; }
  if (S.bench.length >= BENCH_MAX) { toast('Reserve is full'); return; }
  S.heat -= need; const l = forgeLvl(); S.bench.push({ t, l });
  sfx('merge'); MT('merge'); save(); refreshUI(); renderFusion(); reveal([{ t, l, rar: TYPES[t].rar, stars: 1 }], false);
}
// ---- Banner March: rewards for raising army power, plus level milestones (new troops at 40/80/120/160, x2 speed at 100, x3 at 200, second hero at 150) ----
const armyPower = () => S.grid.reduce((a, g) => a + (g ? unitPts(g) : 0), 0) * (1 + heroBonus()) + heroPts();
const GLORY_REW = [['gold', 1.5], ['gems', 10], ['cards', 1], ['gold', 2.5], ['gems', 15], ['cards', 2]]; // hero cards are rare: about half of what they were
const gloryNeed = i => Math.round(25 * Math.pow(1.6, i));                // power for power step i (25, 40, 64 ... ~10^12 at step 60)
const GLORY_N = 60;
function gloryRows() {
  const rows = []; for (let i = 0; i < GLORY_N; i++) { const [kind, n] = GLORY_REW[i % GLORY_REW.length]; rows.push({ i, pow: gloryNeed(i), kind, n: kind === 'gold' ? n : n + Math.floor(i / (kind === 'gems' ? 12 : 24)) * (kind === 'gems' ? 5 : 1) }); }
  return rows;
}
const gloryReady = () => { const p = armyPower(); return troopReady() + gloryRows().filter(r => p >= r.pow && !(S.glory || {})[r.i]).length; };
function troopClaim(t) { // a new troop joins from Banner March: from now on chests, recruits and the shop can bring it
  if (S.level < (UNLOCK[t] || 0)) return; S.troops = S.troops || {}; if (S.troops[t]) return;
  if (!roomFor()) { toast('No room for the new squad: free a field cell or a reserve slot, then claim it'); return; } // it waits here, never lost
  S.troops[t] = 1; stowUnit(t, 1); if (t === 'cavalry' && S.cavTut == null) { S.cavTut = 1; if (!raidW && !hornMode && !abyssRun) E = genEnemy(S.level); } // the cavalry lesson starts with the next campaign fight (js/ui.js) // the first squad joins at level 1: merge and upgrade it from there
  sfx('merge'); toast(TYPES[t].name + ' join your army!'); save(); renderGlory(); refreshUI();
}
function gloryClaimAll() { // every banner already reached, in one tap
  const p = armyPower(), cl = S.glory || {}, ready = gloryRows().filter(r => !cl[r.i] && p >= r.pow); if (!ready.length) return;
  const c0 = S.coins, g0 = S.gems, got = {}; let cards = 0;
  for (const r of ready) { if (r.kind === 'cards') cards += r.n; const g = gloryClaim(r.i, true); if (g) for (const [k, n] of Object.entries(g)) got[k] = (got[k] || 0) + n; }
  toast([S.coins > c0 ? '+' + fmt(S.coins - c0) + ' gold' : '', S.gems > g0 ? '+' + (S.gems - g0) + ' gems' : '', cards ? cards + ' hero cards' : ''].filter(Boolean).join(' · '));
  sfx('merge'); save(); renderGlory(); refreshUI(); showHeroCards(got);
}
function gloryClaim(i, quiet) {
  const r = gloryRows()[i]; S.glory = S.glory || {}; if (!r || S.glory[i] || armyPower() < r.pow) return;
  S.glory[i] = 1; let msg;
  if (r.kind === 'gold') { const g = Math.round(rewardBase(S.level) * r.n); S.coins += g; msg = '+' + fmt(g) + ' gold'; }
  else if (r.kind === 'gems') { S.gems += r.n; msg = '+' + r.n + ' gems'; }
  else { const got = giveHeroCards(r.n); msg = ''; if (quiet) return got; showHeroCards(got); }
  if (quiet) return; sfx('merge'); if (msg) toast(msg); save(); renderGlory(); refreshUI();
}
function renderGlory() { // a horizontal line of war banners on one pole: reached banners hang in gold, claimed ones in your blue
  const p = armyPower(), cl = S.glory || {}, rows = gloryRows();
  const ico = { gold: '<span class="coin"></span>', gems: '<span class="gem"></span>', cards: '<span class="bm-card"><img src="assets/ui/heroes.webp" alt="hero cards" style="width:1.6em;height:1.6em;object-fit:contain;vertical-align:middle"></span>' };
  const pole = $('gloryList').querySelector('.bm-pole:not(.bm-lvpole)'), keepX = pole ? pole.scrollLeft : null, nReady = rows.filter(r => !cl[r.i] && p >= r.pow).length;
  const lab = r => r.kind === 'gold' ? fmt(Math.round(rewardBase(S.level) * r.n)) : r.kind === 'gems' ? r.n : r.n + ' cards'; // 'x3' under the helmet read as nothing; say what it is
  const next = rows.findIndex(r => p < r.pow), shown = rows.slice(0, Math.min(rows.length, (next < 0 ? rows.length : next) + 6));
  const html = shown.map(r => { const done = cl[r.i], ready = !done && p >= r.pow, here = r.i === next;
    return `<div class="bm-flag${done ? ' done' : ready ? ' ready' : ' lock'}${here ? ' here' : ''}"><span class="bm-pow">${fmt(r.pow)}</span>
      <button class="bm-cloth" ${ready ? `data-gc="${r.i}"` : 'disabled'}>${ico[r.kind]}<b>${lab(r)}</b>${done ? '<em>✓</em>' : ready ? '<em class="go">CLAIM</em>' : ''}</button></div>`; }).join('');
  // level rewards on their own row of banners above the army-score ones: new troops (claimed here), battle speed, second hero slot
  const lvRows = Object.keys(UNLOCK).map(t => ({ n: UNLOCK[t], t, ico: `<img src="${ICONS[t]}" alt="">`, txt: TYPES[t].name }))
    .concat([{ n: S.level >= SPEED_LV ? SPEED3_LV : SPEED_LV, ico: S.level >= SPEED_LV ? '<span class="bm-x">x3</span>' : '<img src="assets/ui/speed_x2.webp" alt="x2">', txt: S.level >= SPEED_LV ? 'Speed' : 'x2 Speed' },
             { n: HERO_SLOT2_LV, ico: '<img src="assets/ui/hero_slot.webp" alt="">', txt: 'Hero slot' }]).sort((a, b) => a.n - b.n);
  const lvFlag = r => { const ok = S.level >= r.n, done = r.t ? !!(S.troops || {})[r.t] : ok, ready = r.t && ok && !done;
    return `<div class="bm-flag${done ? ' done' : ready ? ' ready' : ' lock'}"><span class="bm-pow">Level ${r.n}</span>
      <button class="bm-cloth bm-lv" ${ready ? `data-tc="${r.t}"` : 'disabled'}>${r.ico}<b>${r.txt}</b>${done ? '<em>✓</em>' : ready ? '<em class="go">CLAIM</em>' : ''}</button></div>`; };
  $('gloryList').innerHTML = `<div class="bm-now">Army score <b>${fmt(Math.round(p))}</b>${next >= 0 ? ` · next banner at ${fmt(rows[next].pow)}` : ''}${nReady > 1 ? `<button class="bm-all" id="bmAll">Claim all (${nReady})</button>` : ''}</div>
    <div class="bm-pole bm-lvpole"><div class="bm-row">${lvRows.map(lvFlag).join('')}</div></div>
    <div class="bm-pole"><div class="bm-row">${html}</div></div>
    <p style="font-size:12px;margin:10px 0 14px;text-align:center">Army score grows with every squad level and hero. Every banner you reach pays out once.</p>`;
  for (const b of $('gloryList').querySelectorAll('[data-gc]')) b.onclick = () => gloryClaim(+b.dataset.gc);
  for (const b of $('gloryList').querySelectorAll('[data-tc]')) b.onclick = () => troopClaim(b.dataset.tc);
  if ($('bmAll')) $('bmAll').onclick = gloryClaimAll;
  if (keepX != null) $('gloryList').querySelector('.bm-pole:not(.bm-lvpole)').scrollLeft = keepX; // claiming does not jump back to the first banner
}

const heroUnlocked = k => !!(S.heroes[k] && S.heroes[k].own);            // owned heroes only
const heroForSale = k => !heroUnlocked(k) && S.level >= HEROES[k].unlock;
const equipped = () => ownRun() ? abyssRun.heroes.slice() : HKEYS.filter(k => heroUnlocked(k) && S.heroes[k].eq).slice(0, heroCap());
// heroes stand on their side squares by default, or on any player grid cell the player drags them to (S.heroes[k].pos)
const heroAt = i => !abyssRun && equipped().find(k => S.heroes[k].pos === i);
const cellFree = i => !S.grid[i] && !heroAt(i);
function heroXY(k) { // a hero stands on its own square beside the grid, or on a grid cell it was dragged to
  const p = abyssRun ? null : S.heroes[k].pos; if (p != null && p >= 0) return cellCenter(p, false); // in the Abyss heroes keep to their side squares
  const off = equipped().filter(h => abyssRun || S.heroes[h].pos == null), j = Math.max(0, off.indexOf(k));
  return HERO_SQ[j % HERO_SQ.length];
}
function heroSpawn(k) { // where a hero enters the battle: right where he stood before it (his grid cell or his pad), so he walks up instead of
  // jumping into the army as the fight starts (he used to appear between cells at y 656 / 780, ~300 units ahead of his pad)
  const p = abyssRun ? null : S.heroes[k].pos; if (p != null && p >= 0) return cellCenter(p, false);
  return heroXY(k);
}
