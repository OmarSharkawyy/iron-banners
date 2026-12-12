// hosted copy only: offline play and per-file updates.
// The worker answers from its cache first, so a new version used to show only on the open AFTER the one that downloaded it,
// and an app resumed from the background never looked at all. Now: check on every return to the app, and once the new
// version has taken over, reload right away on the title screen, or at the next return to the app when no battle is running.
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').then(reg => {
  const hadOld = !!navigator.serviceWorker.controller, $ = id => document.getElementById(id);
  const onTitle = () => !$('title') || $('title').style.display !== 'none';
  const inBattle = () => $('bhud') && $('bhud').style.display === 'flex';
  let pending = false, done = false;
  const go = () => { if (!done) { done = true; location.reload(); } };
  // a new version mid-game: a small bar offers the reload (never during a battle); it also reloads by itself on the next return to the app
  const offer = () => { if ($('updBar')) return; const b = document.createElement('button'); b.id = 'updBar'; b.textContent = 'New version ready · TAP TO UPDATE';
    b.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 6px);transform:translateX(-50%);z-index:10000;padding:9px 16px;border-radius:20px;border:2px solid #ffe08a;background:linear-gradient(#6fbf4a,#3d8a2a);color:#fff;font:800 13px system-ui,sans-serif;box-shadow:0 4px 14px #000a;cursor:pointer';
    b.onclick = () => { if (!inBattle()) go(); }; document.body.appendChild(b); };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadOld) return; if (onTitle()) go(); else { pending = true; if (!inBattle()) offer(); } }); // first install: this page already came from the network
  setInterval(() => { if (pending && !inBattle()) offer(); else if (!pending) reg.update().catch(() => {}); }, 120000); // look for a new version every 2 minutes while playing
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (pending && !inBattle()) go(); else reg.update().catch(() => {});
  });
  reg.update().catch(() => {});
}).catch(() => {});
