// loading screen: the bar creeps while the game files download, then follows each soldier model as it arrives (LOAD.set from the game)
(function () {
  const L = document.getElementById('loading'), bar = document.getElementById('ldBar'), pct = document.getElementById('ldPct'), tip = document.getElementById('ldTip');
  for (let i = 0; i < 14; i++) { const e = document.createElement('i'); e.className = 'ld-em'; e.style.left = (5 + Math.random() * 90) + '%'; e.style.setProperty('--dx', ((Math.random() - .5) * 80) + 'px'); e.style.animationDuration = (4 + Math.random() * 4) + 's'; e.style.animationDelay = (-Math.random() * 6) + 's'; L.appendChild(e); }
  const TIPS = ['Merge two equal squads to raise their stars.', 'Melee squads hold the front rows, archers the back.', 'Heroes make your whole army stronger.', 'Every fifth level a Warlord waits.', 'Your camp fills with gold while you are away.'];
  let ti = Math.floor(Math.random() * TIPS.length); tip.textContent = TIPS[ti];
  const tipT = setInterval(() => { tip.style.opacity = 0; setTimeout(() => { ti = (ti + 1) % TIPS.length; tip.textContent = TIPS[ti]; tip.style.opacity = 1; }, 400); }, 3200);
  let shown = 0, target = 0; const t0 = performance.now();
  const draw = () => { const creep = Math.min(0.2, (performance.now() - t0) / 20000); shown += (Math.max(target, creep) - shown) * 0.12; if (target >= 1 && shown > 0.995) shown = 1;
    bar.style.width = 'calc(' + (shown * 100).toFixed(1) + '% - 4px)'; pct.textContent = Math.round(shown * 100) + '%'; if (shown < 1 || !L.dataset.done) requestAnimationFrame(draw); };
  requestAnimationFrame(draw);
  window.LOAD = { set: p => { target = Math.max(target, Math.min(1, p)); },
    done: () => { target = 1; L.dataset.done = 1; const wait = () => { if (shown < 1) return setTimeout(wait, 50); setTimeout(() => { L.classList.add('out'); clearInterval(tipT); setTimeout(() => L.remove(), 650); }, 250); }; wait(); } };
})();
