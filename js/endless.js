'use strict'; // part of the game script: the js/*.js files run in order and share one scope (see index.html)
// ---- Endless Survival: your own army against waves that never stop ----
// The run takes a copy of your field (your real army is never lost). Squads that fall stay dead; every fifth wave you choose:
// bring the fallen back, take four fresh recruits, or make the survivors stronger. Each wave is 9% stronger than the last.
// Waves held pay gold, and gems at every fifth wave (full rewards for the first 2 runs of the day). Uses the run code of js/abyss.js.
const ENDLESS_LV = 30, ENDLESS_MI = 10, ENDLESS_FULL = 2;
function endlessState() { const a = S.endless || (S.endless = { day: '', runs: 0, best: 0 }); if (a.day !== localDay()) { a.day = localDay(); a.runs = 0; } return a; }
const endlessPts = (r, w) => r.base * 0.3 * Math.pow(1.1, w - 1) * (w % 5 === 0 ? 1.15 : 1);
$('abBar').insertAdjacentHTML('afterend', `<div id="enBar"><span class="ab-ic">♾</span><div><b>ENDLESS</b><small id="enBarS"></small></div><button id="enLeave">LEAVE</button></div>`);
$('enLeave').addEventListener('click', () => abyssPause(true));
const runRibbon = t => { $('abModal').querySelector('.ribbon').textContent = t; };

function openEndless() {
  if (state === 'battle') return;
  if (S.level < ENDLESS_LV) { toast('Endless Survival opens at level ' + ENDLESS_LV); return; }
  const a = endlessState(), r = a.run, left = Math.max(0, ENDLESS_FULL - a.runs); runRibbon('ENDLESS');
  $('abBody').innerHTML = `<div class="ab-art en-art"><b>ENDLESS SURVIVAL</b><small>Your army against waves that never stop. The fallen stay fallen.</small></div>
    <div class="ab-stats"><span>Best <b>${a.best ? 'wave ' + a.best : '—'}</b></span><span>Full rewards <b>${left}/${ENDLESS_FULL}</b> today</span></div>
    <p class="ab-note">A copy of your field goes in: your own army is never lost. Every fifth wave: revive the fallen, recruit, or grow stronger.</p>
    ${r ? `<div class="ab-run">Run in progress: <b>wave ${r.wave}</b></div><button class="gold" id="enGo">CONTINUE</button><button class="gold red" id="enQuit">END RUN</button>` : `<button class="gold" id="enGo">START</button>`}
    <button class="gold red" id="enX">CLOSE</button>`;
  $('enGo').onclick = () => { if (r) endlessResume(r); else startEndless(); };
  if ($('enQuit')) $('enQuit').onclick = () => askYes('End this run? Its waves still pay.', () => { abyssEnter(r); endEndless(true); }, 'END RUN');
  $('enX').onclick = () => { abClose(); toTable(); };
  $('abModal').style.display = 'flex';
}
window.openEndless = openEndless;
function startEndless() {
  if (!S.grid.some(Boolean)) { toast('Place some squads first!'); return; }
  const r = { endless: true, wave: 1, boons: {}, heroes: [], fallen: [], grid: S.grid.map(g => g ? { t: g.t, l: g.l } : null), bench: [], base: smoothPts(S.level) };
  S.endless.run = r; abyssEnter(r); abClose(); sfx('start'); startEndlessWave();
}
function startEndlessWave() {
  const r = abyssRun, w = r.wave; abyssW = w; state = 'prep';
  E = genEnemy(Math.max(12, S.level), w % 5 === 0, w * 71 + 3, endlessPts(r, w)); save(); refreshUI();
  if (autoRun) { clearTimeout(autoT); autoT = setTimeout(() => { if (autoRun && state === 'prep' && abyssRun === r && !B) startBattle(); }, 1500); } // auto battle: the next wave starts on its own
  if (envKey !== ENDLESS_MI) mapCard('ENDLESS', 'Wave ' + w + (w % 5 === 0 ? ' · a Warlord waits' : ''), S.grid.filter(Boolean).length + ' squads still stand');
}
function finishEndless() {
  const win = B.result === 'win', r = abyssRun;
  if (!win) { if (autoRun) setAutoRun(false); return endEndless(false); } // auto battle runs wave after wave; only a defeat stops it
  let lost = 0; for (const u of B.units) if (u.team === 0 && u.dead && u.cell != null && !u.isHero && S.grid[u.cell]) { r.fallen.push(S.grid[u.cell]); S.grid[u.cell] = null; lost++; }
  const w = r.wave; r.wave++; MT('battle'); MT('win'); save();
  if (!S.grid.some(Boolean)) return endEndless(false);
  if (w % 5 === 0) { r.pending = { w, lost }; save(); if (B.leaveAfter) return runLeave(); return endlessChoice(w, lost); }
  if (B.leaveAfter) return runLeave();
  toast('Wave ' + w + ' held' + (lost ? ' · ' + lost + ' squad' + (lost > 1 ? 's' : '') + ' fell' : ''));
  clearBattleFx(); B = null; texts.length = 0; startEndlessWave();
}
function endlessChoice(w, lost) {
  const r = abyssRun, n = r.fallen.length, free = S.grid.filter(g => !g).length; runRibbon('ENDLESS');
  const opt = (k, ic, t, x, off) => `<button class="ab-card${off ? ' dis' : ''}" data-c="${k}" style="--rc:#7fc8ff"${off ? ' disabled' : ''}><i>${ic}</i><b>${t}</b><small>${x}</small></button>`, rv = Math.min(n, free), rc = Math.min(4, free);
  $('abBody').innerHTML = `<p class="ab-win">Wave ${w} held${lost ? ' · ' + lost + ' fell' : ''}</p><p class="ab-h">Choose one</p><div class="ab-cards">
    ${opt('revive', '✚', 'Revive', !n ? 'Nobody has fallen yet.' : rv < n ? rv + ' of ' + n + ' fallen squads return (the field is full); the rest wait.' : 'All ' + n + ' fallen squads return.', !rv)}
    ${opt('recruit', '➕', 'Recruit', rc ? rc + ' fresh squad' + (rc > 1 ? 's' : '') + ' at your recruit level join.' : 'The field is full.', !rc)}
    ${opt('empower', '⬆', 'Empower', '+25% health and +20% damage for the rest of the run.')}</div>`;
  for (const b of $('abBody').querySelectorAll('[data-c]')) b.onclick = () => {
    const c = b.dataset.c;
    if (c === 'revive') { while (r.fallen.length && placeUnit(r.fallen[0].t, r.fallen[0].l) >= 0) r.fallen.shift(); } // only the squads that found room leave the fallen list
    else if (c === 'recruit') { for (let i = 0; i < 4; i++) { const p = pullUnit(ODDS_GOLD); if (placeUnit(p.t, recruitLvl()) < 0) break; } }
    else { r.boons.iron = (r.boons.iron || 0) + 1; r.boons.edge = (r.boons.edge || 0) + 1; }
    delete r.pending; sfx('buy'); abClose(); clearBattleFx(); B = null; texts.length = 0; startEndlessWave(); };
  $('abModal').style.display = 'flex';
}
function endlessResume(r) {
  if (abyssRun !== r) { if (abyssRun) abyssPause(false, true); abyssEnter(r); } abClose();
  if (!r.pending) return startEndlessWave();
  state = 'prep'; refreshUI(); endlessChoice(r.pending.w, r.pending.lost);
}
function endEndless(quit) {
  const r = abyssRun, a = endlessState(), done = r.wave - 1, full = a.runs < ENDLESS_FULL;
  a.runs++; const best = done > (a.best || 0); a.best = Math.max(a.best || 0, done);
  const gold = Math.round(rewardBase(S.level) * 0.3 * done * (full ? 1 : 0.25) / 100) * 100, gems = 0; // gems come only from boss fights now
  S.coins += gold; S.gems += gems;
  S.grid = r.home.grid; S.bench = r.home.bench; abyssRun = null; abyssW = 0; delete a.run;
  if (!quit) { state = 'result'; sfx('lose'); } save(); runRibbon('ENDLESS');
  $('abBody').innerHTML = `<p class="ab-h">${quit ? 'Run ended' : 'Your army has fallen'}</p><p class="ab-win">Waves held: <b>${done}</b>${best && done ? ' · new best!' : ''}</p>
    <div class="hn-rw ab-rw"><span><span class="coin"></span>${fmt(gold)}</span>${gems ? `<span><span class="gem"></span>${gems}</span>` : ''}</div><button class="gold" id="abOk">BACK TO CAMP</button>`;
  $('abOk').onclick = () => { abClose(); clearBattleFx(); B = null; texts.length = 0; state = 'prep'; E = genEnemy(S.level); refreshUI(); if (window.Meta && window.Meta.showLobby) window.Meta.showLobby(); };
  $('abModal').style.display = 'flex'; refreshUI();
}
function endlessUI() {
  $('abBar').style.display = 'none'; $('recruitBtn').style.visibility = 'hidden';
  $('enBar').style.display = state === 'prep' && !armyView ? 'flex' : 'none';
  $('enBarS').textContent = 'Wave ' + abyssRun.wave + ' · ' + S.grid.filter(Boolean).length + ' squads · ' + abyssRun.fallen.length + ' fallen';
}
