'use strict'; // part of the game script: the js/*.js files run in order and share one scope (see index.html)
// ---- daily side goal: one small task inside the first 5 campaign fights of the day, picked to fit the army and the level.
// It counts on a loss too when it was met. Doing it widens the next squad pick (every 10 wins) from 3 to 4 squads (no gems, no streak to keep).
const DG_TRIES = 5;
const DAILY_GOALS = [ // checked when the fight ends
  { k: 'archers', txt: 'Keep all your Archers alive for 10 s', can: () => S.grid.some(g => g && g.t === 'archer'),
    ok: () => B.time >= 10 && !(B.falls || []).some(f => f.t === 'archer' && f.at < 10) || B.result === 'win' && !(B.falls || []).some(f => f.t === 'archer') },
  { k: 'breach', txt: 'Let no enemy reach your back rows', can: () => S.level >= 5, ok: () => !B.breach && (B.result === 'win' || B.time >= 15) },
  { k: 'rain3', txt: 'Hit 3 enemy squads with one Arrow Rain', can: () => S.level >= CMD_LV, ok: () => (B.rainMax || 0) >= 3 },
  { k: 'swift', txt: 'Win in under 20 seconds', can: () => S.level >= 5, ok: () => B.result === 'win' && B.time < 20 },
  { k: 'few', txt: 'Win losing at most 3 squads', can: () => S.level >= 5, ok: () => B.result === 'win' && (B.falls || []).length <= 3 }
];
function dailyGoal() { // today's goal (state in S.dg), or null before level 5 / in other modes
  if (S.level < 5 || S.tut < COACH.length) return null; const day = localDay();
  if (!S.dg || S.dg.day !== day) { const d = new Date(Date.now()).getDay(), list = DAILY_GOALS.filter(g => g.can()); const g = list[d % list.length] || DAILY_GOALS[1]; S.dg = { day, k: g.k, n: 0, done: 0 }; }
  return S.dg;
}
function dailyCheck() { // campaign fight over: count it, and see if the goal was met
  const d = dailyGoal(); B.dgDone = false; if (!d || d.done || d.n >= DG_TRIES) return; const g = DAILY_GOALS.find(x => x.k === d.k); if (!g) return;
  d.n++; if (g.ok()) { d.done = 1; S.pick3 = 1; B.dgDone = true; }
}
function dailyLine() {
  const el = $('daily'); if (!el) return; const d = state === 'prep' && !armyView && !hornMode && !abyssRun ? dailyGoal() : null, g = d && DAILY_GOALS.find(x => x.k === d.k);
  if (!g || (!d.done && d.n >= DG_TRIES)) { el.style.display = 'none'; return; }
  el.style.display = 'block'; el.textContent = d.done ? '✓ Daily goal done: your next squad pick offers 4 squads' : `Daily goal (${d.n}/${DG_TRIES} fights): ${g.txt}`;
}
// ---- every 10th campaign win: the player picks one squad from 3 (4 after the daily goal) instead of the win's random chest squad.
// Offers: Rare or Epic (half and half), at recruit level, different troops when it can; Wishlist troops come up more often. Auto battle picks
// for you: your next-star goal troop if offered, then a Wishlist troop, else the first.
const PICK_EVERY = 10, PICK_ODDS = [['rare', 0.5], ['epic', 0.5]];
function pickOffers() { const n = S.pick3 ? 4 : 3, out = []; let guard = 0;
  while (out.length < n && guard++ < 40) { const u = pullUnit(PICK_ODDS, true); u.l = Math.max(1, recruitLvl()); if (!out.some(o => o.t === u.t) || guard > 25) out.push(u); } return out; }
function openPick() { // shown when the player goes on after the 10th win (continueAfter), in the chest window
  if (!S.pickQ) return false; const offers = pickOffers();
  const take = u => { S.pickQ = 0; S.pick3 = 0; chestPend = null; if (stowUnit(u.t, u.l) === -1) { const v = sellValue(u) * 2; S.coins += v; toast('No room: sold for ' + fmt(v) + ' gold'); } else toast(TYPES[u.t].name + ' ★' + u.l + ' joins your army');
    sfx('merge'); save(); refreshUI(); $('chestOk').classList.remove('dis');
    $('chestRewards').innerHTML = `<div class="chest-cards"><div class="rcard ${u.rar}"><img src="${ICONS[u.t]}" alt=""><b>${TYPES[u.t].name}</b><i>★${u.l} · YOURS</i></div></div>`; };
  if (autoRun || (DEV && /view=sim/.test(location.hash))) { take(offers.find(o => o.t === S.goal) || offers.find(o => (S.wish || []).includes(o.t)) || offers[0]); return true; } // the balance simulator picks like auto battle
  chestPend = { offers, take }; $('chestTitle').textContent = 'PICK A SQUAD'; $('chestTitle').className = 'ribbon'; $('chestOk').classList.add('dis');
  $('chestRewards').innerHTML = `<div class="pick-h">${PICK_EVERY} WINS! PICK ONE SQUAD</div><div class="chest-cards">${offers.map((u, i) => `<button class="rcard ${u.rar} pk" data-pk="${i}"><img src="${ICONS[u.t]}" alt=""><b>${TYPES[u.t].name}</b><i>${RARITY[u.rar].label} ★${u.l}</i>${u.t === S.goal ? '<em>your goal</em>' : (S.wish || []).includes(u.t) ? '<em>wishlist</em>' : ''}</button>`).join('')}</div>`;
  for (const b of $('chestRewards').querySelectorAll('[data-pk]')) b.onclick = e => { e.stopPropagation(); if (chestPend) chestPend.take(chestPend.offers[+b.dataset.pk]); };
  $('chestModal').style.display = 'flex'; sfx('chest'); return true;
}
