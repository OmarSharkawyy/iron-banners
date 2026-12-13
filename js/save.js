'use strict'; // part of the game script: the js/*.js files run in order and share one scope (see index.html)
// ---- save (version 2: 7x7 grid, gems, chests, recruit) ----
const SAVE_V = 3, CHEST_SLOTS = 4;
const newSave = () => ({ v: SAVE_V, level: 1, coins: 60 * GOLD, gu: 1, gems: 5, recruits: 0, grid: Array(NCELL).fill(null), chests: Array(CHEST_SLOTS).fill(null), heroes: null, auto: true, upg: {}, bench: [], tut: 0, heat: 0 });
let S = newSave(), armyView = false, armySel = null;
function freshArmy() { S.grid = Array(NCELL).fill(null); S.grid[2] = { t: 'pike', l: 1 }; S.grid[4] = { t: 'pike', l: 1 }; S.grid[6 * COLS + 3] = { t: 'archer', l: 1 }; }
function freshHeroes() { S.heroes = {}; for (const k of Object.keys(HEROES)) S.heroes[k] = { l: 1, eq: false, own: false }; }
function migrate(d) {
  const s = Object.assign(newSave(), d || {});
  if (d && !d.gu) s.gu = 0;   // saved before fixed recruit prices: its gold is converted once after load (see goldU)
  const okUnit = g => g && typeof g === 'object' && TYPES[g.t] && g.t !== 'boss' && g.l >= 1 && g.l <= MAXLV;
  if (!Array.isArray(s.grid)) s.grid = [];
  if (s.grid.length !== NCELL) { // old 5x4 save -> same rows, shifted one column in
    const old = s.grid, g = Array(NCELL).fill(null);
    old.forEach((u, i) => { if (okUnit(u)) { const r = Math.floor(i / 5), c = i % 5 + 1; if (r < ROWS) g[r * COLS + c] = { t: u.t, l: u.l }; } });
    s.grid = g;
  } else s.grid = s.grid.map(u => okUnit(u) ? { t: u.t, l: u.l } : null);
  if (!Array.isArray(s.chests)) s.chests = []; s.chests = Array.from({ length: CHEST_SLOTS }, (_, i) => { const c = s.chests[i]; return c && (c.type === 'wood' || c.type === 'gold') ? c : null; });
  for (const k of ['level', 'coins', 'gems', 'recruits']) if (!Number.isFinite(s[k]) || s[k] < 0) s[k] = newSave()[k];
  s.level = Math.max(1, Math.floor(s.level));
  if (d && (d.v || 1) < 3) s.coins = Math.round(s.coins * GOLD); // v2 saves counted gold in ones
  if (!s.heroes || typeof s.heroes !== 'object') s.heroes = null;
  const up = {}; for (const t of UNITS) { const v = s.upg && s.upg[t]; up[t] = Number.isFinite(v) && v > 0 ? Math.min(30, Math.floor(v)) : 0; } s.upg = up;
  s.bench = Array.isArray(s.bench) ? s.bench.filter(okUnit).map(u => ({ t: u.t, l: u.l })).slice(0, 150) : [];
  if (!Number.isFinite(s.heat) || s.heat < 0) s.heat = 0;
  if (!d || d.tut == null) s.tut = s.level > 1 ? 3 : 0; // players past level 1 never see the coach
  delete s.buys; s.v = SAVE_V; return s;
}
function load() { try { const raw = localStorage.getItem('ironbanners'); if (raw) S = migrate(JSON.parse(raw)); } catch (e) { S = newSave(); } }
function save() { try { localStorage.setItem('ironbanners', JSON.stringify(S)); } catch (e) {} }
load(); if (S.chests && S.chests.some(Boolean)) { S.bossQ = (S.bossQ || []).concat(S.chests.filter(Boolean).map(c => ({ type: c.type, lvl: c.lvl }))); S.chests = S.chests.map(() => null); }
if (!S.grid.some(Boolean)) freshArmy(); if (!S.heroes) freshHeroes(); for (const k of HKEYS) { if (!S.heroes[k]) S.heroes[k] = { l: 1, eq: false, own: false }; if (S.heroes[k].own == null) S.heroes[k].own = S.level >= HEROES[k].unlock; } if (S.auto == null) S.auto = true;

// recruit tiers: FIXED prices at every level. Tier k gives a squad k levels above the base recruit level (recruitLvl),
// shown to the player as its real stars; the base level rises with the campaign (recruitLvlAt), the price never does.
// All gold in the game is counted in these fixed units (rewardBase, sellValue), so the economy keeps its balance.
const TIERS = [
  { stars: 1, cost: 15000,  odds: [['common', 0.75], ['rare', 0.25]] },
  { stars: 2, cost: 30000,  odds: [['common', 0.60], ['rare', 0.30], ['epic', 0.10]] },
  { stars: 3, cost: 60000,  odds: [['common', 0.50], ['rare', 0.33], ['epic', 0.17]] },
  { stars: 4, cost: 120000, odds: [['common', 0.40], ['rare', 0.35], ['epic', 0.25]] },
  { stars: 5, cost: 240000, odds: [['common', 0.40], ['rare', 0.35], ['epic', 0.25]] }];
const tierLvl = k => Math.min(MAXLV - 1, recruitLvl() + TIERS[k].stars - 1);   // the squad level tier k gives right now
const starTag = l => `<span class="sbadge">★<em>${l}</em></span>`;
let lastTier = 0;
const tierCost = k => TIERS[k].cost;                       // the same at every level; the squad you get grows with the campaign
const recruitCost = (k = lastTier) => tierCost(k);
// each recruit rolls 1-4 stars; every extra star is one merge level above the base recruit level
const STAR_ODDS = [[1, 0.70], [2, 0.22], [3, 0.065], [4, 0.015]], STAR_ODDS_GEM = [[2, 0.70], [3, 0.24], [4, 0.06]];
function rollStars(odds) { const r = Math.random(); let a = 0; for (const [n, p] of odds) { a += p; if (r < a) return n; } return odds[odds.length - 1][0]; }
const recruitLvlAt = L => { const t = tier(L); return Math.max(1, Math.min(MAXLV - 2, Math.round(t - TUNE.rs * Math.max(0, t - TUNE.rt)) - TUNE.rd)); };
const recruitLvl = () => recruitLvlAt(S.level);
const goldU = L => Math.pow(2, recruitLvlAt(L) - 1);        // how much stronger a recruit is at level L than at level 1
const GEM_RECRUIT = 15;
const sellValue = g => Math.max(100, Math.round(TYPES[g.t].base * Math.pow(2, g.l - recruitLvl()) * 0.6 * GOLD / 100) * 100); // relative to today's recruits, like the fixed prices
const unitPts = g => g.t === 'boss' ? g.pow : (TYPES[g.t].pts || 1) * Math.pow(2, g.l - 1);
const UPG_MAX = 20;
const myPts = g => unitPts(g);
const heroPts = () => equipped().reduce((a, k) => a + 2.5 * heroMult(S.heroes[k].l) * armyHeroFactor(), 0);
const tier = L => 1 + TUNE.ra * Math.log(1 + (L - 1) / TUNE.rk);
// saves from before fixed prices counted gold in the old, growing unit: convert once
if (!S.gu) { if (S.level > 1) S.coins = Math.round(S.coins / goldU(S.level) / 100) * 100; S.gu = 1; save(); }
const enemySquads = L => Math.min(40, 4 + 0.9 * L);
const enemySmooth = L => TUNE.ef * 1.5 * enemySquads(L) * Math.pow(2, tier(L) - 1);   // no waves, no boss bonus
const WAVE = [0.84, 0.9, 0.95, 1, 1, 0.9, 0.96, 1.03, 1.1, 1]; // levels 1..10 of every block of ten (5 and 10 are bosses)
const wave = L => TUNE.wv ? WAVE[(L - 1) % 10] * (L % 50 > 40 || L % 50 === 0 ? 1.06 : 1) : 1;
const difficulty = L => TUNE.ed * Math.pow(1 + L / TUNE.ez, TUNE.dp); // dp > 1: gentle early, ever steeper later
const EASE = [0.5, 0.65, 0.8, 0.9, 0.75]; // levels 1-4: a new player wins the first fights while learning recruit and merge
const enemyPoints = L => enemySmooth(L) * difficulty(L) * (L % 5 === 0 ? TUNE.bm : 1) * wave(L) * (EASE[L - 1] || 1);
// gold for a normal win: enough recruits to follow the enemy curve (x1.2 for the 49 vs 40 cells), scaled by rc / (1 + L / rz), never under one recruit
const recruitPts = L => 1.5 * Math.pow(2, recruitLvlAt(L) - 1);
const PT_GOLD = 10 * GOLD; // gold per army point, at every level (a 1.5-point level-1 recruit costs 15k)
const enemyGrow = L => enemySmooth(L + 1) * difficulty(L + 1) - enemySmooth(L) * difficulty(L);
// a win pays about 70% of the enemy's growth (less later on); chests, the camp treasury and the modes cover the rest.
// Checked with a 300-level simulation: the army stays level with the enemy, waits stay under ~3 hours a level by 300.
const rewardBase = L => Math.round(Math.max(2 * GOLD, TUNE.rc / Math.pow(1 + L / TUNE.rz, TUNE.rp) * TIERS[0].cost) / 100) * 100; // in 1-star recruits at that level's price, so gold, gems (gemGold) and chest squads keep one scale
const fmt = n => { if (!isFinite(n)) return '0'; let v = Math.abs(n), u = 0; if (v < 999.5) return Math.round(n) + ''; while (v >= 999.95 && u < 4) { v /= 1000; u++; } return (n < 0 ? '-' : '') + (v < 10 ? v.toFixed(1).replace(/\.0$/, '') : Math.round(v)) + ['', 'k', 'M', 'B', 'T'][u]; }; // 1.5k, 15k, 3.7M, 12B: rounds before picking the unit, so 999,950 shows 1M, not 1000k
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const wornDown = L => S.lossL === L ? Math.min(TUNE.pm, TUNE.pp * Math.max(0, (S.loss || 0) - 2)) : 0; // share the enemy has lost after repeated defeats
// ---- campaign enemy plans: each level (from 11) has one clear idea the player can read and answer; same troops, same strength budget ----
// mc / rc: column order for melee / ranged squads (0 = your left), rf: ranged squads take the front rows, w: extra weight per troop,
// re: share of the strength held back as reinforcements (they march in at 0:06), k: strength multiplier (a light fight after a boss)
const THEMES = {
  mix:     { label: '' },
  flanks:  { label: 'Cavalry on both flanks', mc: [0, 6, 1, 5, 2, 4, 3], w: { cavalry: 4, pike: 1 }, threat: 'flank' },
  rushL:   { label: 'A rush on your left, archers on your right', mc: [0, 1, 2, 3, 4, 5, 6], rc: [6, 5, 4, 3, 2, 1, 0], w: { cavalry: 3, pike: 1 }, threat: 'left' },
  rushR:   { label: 'A rush on your right, archers on your left', mc: [6, 5, 4, 3, 2, 1, 0], rc: [0, 1, 2, 3, 4, 5, 6], w: { cavalry: 3, pike: 1 }, threat: 'right' },
  center:  { label: 'A heavy force in the centre', mc: [3, 2, 4, 1, 5, 0, 6], w: { golem: 3, guard: 3, pike: 1 }, threat: 'center' },
  shield:  { label: 'Archers behind a shield wall', w: { guard: 4, archer: 3, xbow: 2 }, threat: 'ranged' },
  bombers: { label: 'Bombers packed behind the shields', rc: [3, 2, 4, 1, 5, 0, 6], w: { bomber: 6, guard: 2 }, threat: 'bomber' },
  exposed: { label: 'Archers out in the open on your right', rc: [6, 5, 4, 3, 2, 1, 0], mc: [0, 1, 2, 3, 4, 5, 6], rf: 1, w: { archer: 4, xbow: 1 }, threat: 'ranged' },
  reinf:   { label: 'Reinforcements march in at 0:06', re: 0.3, threat: 'reinf' },
  light:   { label: 'A lighter force: show them your strength', k: 0.88 }
};
// the plan for campaign level L: chapter 41-50 is written by hand, the rest rotate (never the same plan twice in a row); boss levels keep their Warlord
const THEME_41 = { 41: 'exposed', 42: 'shield', 43: 'flanks', 44: 'center', 46: 'light', 47: 'bombers', 48: 'reinf', 49: 'rushL', 50: 'reinf' };
const THEME_POOL = ['mix', 'flanks', 'rushL', 'rushR', 'center', 'shield', 'bombers', 'exposed', 'reinf'];
const CAV_THEME = k => k === 'flanks' || k === 'rushL' || k === 'rushR'; // plans built on cavalry: not before the enemy has any (their labels promised horsemen who never came)
function themeRaw(L) { if (L < 11) return 'mix'; if (THEME_41[L]) return CAV_THEME(THEME_41[L]) && L < UNLOCK.cavalry ? 'mix' : THEME_41[L]; if (L % 5 === 1) return 'light'; if (L % 5 === 0) return L % 10 === 0 && L >= 20 ? 'reinf' : 'mix';
  const pool = THEME_POOL.filter(k => !(k === 'reinf' && L < 20) && !(CAV_THEME(k) && L < Math.max(15, UNLOCK.cavalry))); return pool[Math.floor(mulberry(L * 7919 + 3)() * pool.length)]; }
const enemyTheme = L => { const t = themeRaw(L); return t !== 'mix' && L % 5 > 1 && t === themeRaw(L - 1) ? THEME_POOL[(THEME_POOL.indexOf(t) + 3) % THEME_POOL.length] : t; };
const GUARD_K = 0.55; // a Warlord takes 55% damage while one of his two bodyguards stands (0.4 slowed the f2p sim to level 300 by a day, 5.2 -> 6.3)
function genEnemy(L, bossOverride, salt = 0, ptsOverride = null) {
  const rnd = mulberry(L * 9973 + 17 + salt), g = Array(NCELL).fill(null);
  const camp = bossOverride == null && ptsOverride == null && !salt, th = camp ? enemyTheme(L) : 'mix', T = THEMES[th] || THEMES.mix;
  if (camp && L % 5 && typeof lessonOn === 'function' && lessonOn()) return lessonEnemy(L, cavLesson()); // the cavalry lesson (js/ui.js) replaces this level's plan; boss levels wait
  let pts = ptsOverride != null ? ptsOverride : enemyPoints(L) * (bossOverride == null ? 1 - wornDown(L) : 1) * (T.k || 1); const boss = bossOverride != null ? bossOverride : L % 5 === 0;
  if (boss) { g[4 * COLS + 3] = { t: 'boss', l: 1, pow: pts * TUNE.bs }; pts *= 1 - TUNE.bs; }
  const types = ['pike', 'archer', 'pike', 'archer']; if (L >= 4) types.push('bomber'); if (L >= 7) types.push('guard'); if (L >= 12) types.push('golem'); for (const t in UNLOCK) if (L >= UNLOCK[t]) types.push(t);
  for (const t in T.w || {}) if (types.includes(t)) for (let k = 0; k < T.w[t]; k++) types.push(t);
  const maxN = boss ? 24 : 40, target = Math.min(maxN, 4 + Math.floor(L * 0.9));
  const base = Math.max(1, Math.min(MAXLV, Math.floor(Math.log2(Math.max(1, pts / target))) + 1));
  if (boss && camp && L >= 15) for (const c of [2, 4]) { const l = Math.min(MAXLV, base + 1), k = 4 * COLS + c; g[k] = { t: 'guard', l, bg: 1 }; pts -= TYPES.guard.pts * Math.pow(2, l - 1); } // his two bodyguards
  const order = [3, 2, 4, 1, 5, 0, 6], mo = T.mc || order, ro = T.rc || order, front = [], back = [];
  for (const r of [6, 5, 4, 3, 2, 1, 0]) for (const c of mo) front.push(r * COLS + c);
  for (const r of T.rf ? [6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6]) for (const c of ro) back.push(r * COLS + c);
  let placed = 0; const total = pts; let held = 0;
  while (pts > 0.5 && placed < maxN) {
    const t = types[Math.floor(rnd() * types.length)]; let l = Math.max(1, base - (rnd() < 0.2 ? 1 : 0));
    while (l > 1 && TYPES[t].pts * Math.pow(2, l - 1) > pts * 1.3) l--;
    const cells = MELEE(t) ? front : back, idx = cells.find(k => !g[k]); if (idx === undefined) break;
    const v = TYPES[t].pts * Math.pow(2, l - 1);
    g[idx] = { t, l }; if (T.re && placed % 3 === 2 && held + v <= total * T.re * 1.2) { g[idx].rf = 1; held += v; } pts -= v; placed++;
  }
  if (camp) { g.theme = th; g.label = T.label; }
  return g;
}
let E = genEnemy(S.level);
let state = 'title', B = null, drag = null, speedMul = 1, shake = 0, pops = {}; // shake: trauma 0..1
const addShake = a => { shake = Math.min(1, shake + a); };
let hitStop = 0, camPunch = 0; const punchAt = new THREE.Vector3(); // hit-stop: the battle holds still for a beat on a big blow; punch: the camera leans in toward it
function bigHit(x, y, hold, punch) { hitStop = Math.max(hitStop, hold); if (S.meta?.settings?.shake === false) return; camPunch = Math.max(camPunch, punch); punchAt.set(toX(x), 0, toZ(y)); }
const buzz = p => { try { if (S.meta?.settings?.vibration !== false && navigator.vibrate && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate(p); } catch (e) {} }; // phone vibration, off in Settings
const texts = [], TEXT_MAX = 70; // floating numbers drawn per frame: capped, the oldest give way
const now = () => performance.now() / 1000;
function cellCenter(idx, enemy) { const c = idx % COLS, r = Math.floor(idx / COLS); return { x: GX + c * CW + CW / 2, y: (enemy ? EY : PY) + r * CH + CH / 2 }; }
function cellAtWorld(x, y) { const c = Math.floor((x - GX) / CW), r = Math.floor((y - PY) / CH); return (c < 0 || c >= COLS || r < 0 || r >= ROWS) ? -1 : r * COLS + c; }
let toastT = 0; function toast(s) { $('toast').textContent = s; $('toast').style.opacity = 1; toastT = 1.6; }
