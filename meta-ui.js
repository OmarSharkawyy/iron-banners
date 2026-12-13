/* Iron Banners lobby. Load as a classic script, then call Meta.init with the host callbacks. */
(() => {
  'use strict';

  const tabs = ['camp', 'army', 'battle', 'heroes', 'shop']; // Battle is the War Table (every fight); Camp holds Banner March, the Forge and events
  const events = ['battle', 'win', 'recruit', 'merge', 'chest', 'skill', 'boss'].concat(['pike','archer','bomber','guard','golem','cavalry','medic','xbow','frost','boss'].map(t => 'kill_' + t));
  const lands = ['Ashgrave Fields', 'Duskhollow Ruins', 'Frostmere Pass', 'Emberfall Ridge']; // same order as MAPS in index.html
  const units = [
    ['pike', 'Pikemen', 'Common', 'pike'], ['archer', 'Archers', 'Common', 'bow'],
    ['bomber', 'Bombers', 'Rare', 'bomb'], ['guard', 'Guardians', 'Rare', 'shield'],
    ['golem', 'Stone Golem', 'Epic', 'stone'], ['cavalry', 'Cavalry', 'Rare · level 25', 'flag'],
    ['medic', 'Medics', 'Rare · level 50', 'scroll'], ['xbow', 'Crossbowmen', 'Epic · level 75', 'bow'], ['frost', 'Frost Mages', 'Epic · level 100', 'wheel']
  ];
  // Reward fields are gold, gems and pass XP, in that order.
  const missions = [
    ['win', 'Win 3 battles', 3, [60, 2]], ['recruit', 'Recruit 10 squads', 10, [45, 1]],
    ['merge', 'Merge 15 times', 15, [50, 2]], ['chest', 'Open 2 chests', 2, [35, 2]],
    ['skill', 'Use 5 hero skills', 5, [40, 1]]
  ];
  // Battle Pass missions: the only way the pass fills. A fresh set of 6 every day, 25 pass XP each (150 a day: one or two
  // tiers). Each has GO (straight to the battle screen) and CLAIM. [count event, title, goal, campaign level it opens at]
  const PM_XP = 25, PM_N = 6;
  const passPool = [
    ['kill_pike', 'Kill 80 Pikemen', 80, 1], ['kill_archer', 'Kill 80 Archers', 80, 1], ['win', 'Win 8 battles', 8, 1], ['kill_boss', 'Defeat 2 Warlords', 2, 5],
    ['kill_bomber', 'Kill 50 Bombers', 50, 4], ['kill_guard', 'Kill 30 Guardians', 30, 7], ['kill_golem', 'Kill 15 Stone Golems', 15, 12],
    ['kill_medic', 'Kill 20 Medics', 20, 40], ['kill_cavalry', 'Kill 20 Horsemen', 20, 80], ['kill_xbow', 'Kill 15 Crossbowmen', 15, 120], ['kill_frost', 'Kill 15 Frost Mages', 15, 160]];
  function passMissions() { // today's set, picked once a day from the missions the player's level can meet
    const d = M().daily; if (Array.isArray(d.pm) && d.pm.length) return d.pm.map(id => passPool.find(q => q[0] === id)).filter(Boolean);
    const lv = integer(S().level), ok = passPool.filter(q => lv >= q[3]); let h = 0; for (const c of d.key || '') h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const pick = []; while (ok.length && pick.length < PM_N) { h = (h * 1103515245 + 12345) >>> 0; pick.push(ok.splice(h % ok.length, 1)[0]); }
    d.pm = pick.map(q => q[0]); d.pmDone = {}; call('save'); return pick;
  }
  const pmReady = q => integer(M().daily.counts[q[0]]) >= q[2] && !(M().daily.pmDone || {})[q[0]];
  const quests = {
    chapter: [['level', 'Reach level 5', 5, [80, 2]], ['level', 'Reach level 10', 10, [120, 5]],
      ['level', 'Reach level 20', 20, [200, 10]], ['level', 'Reach level 30', 30, [300, 15]],
      ['level', 'Reach level 50', 50, [400, 20]], ['level', 'Reach level 75', 75, [500, 20]], ['level', 'Reach level 100', 100, [600, 30]],
      ['level', 'Reach level 150', 150, [800, 30]], ['level', 'Reach level 200', 200, [1000, 40]], ['level', 'Reach level 300', 300, [1200, 50]],
      ['level', 'Reach level 500', 500, [1500, 60]]], // the chapter list ended at level 30: nothing new to chase after that
    achievements: [['squad', 'Own a level 6 squad', 6, [100, 5]], ['boss', 'Defeat 3 bosses', 3, [150, 5]],
      ['win', 'Win 25 battles', 25, [200, 10]], ['merge', 'Merge 100 times', 100, [180, 8]],
      ['squad', 'Own a level 10 squad', 10, [300, 10]], ['boss', 'Defeat 20 bosses', 20, [400, 15]], ['win', 'Win 250 battles', 250, [500, 20]],
      ['merge', 'Merge 1,000 times', 1000, [600, 20]], ['squad', 'Own a level 15 squad', 15, [800, 30]], ['boss', 'Defeat 100 bosses', 100, [1000, 40]]]
  };
  const wheelPrizes = [[45], [0, 4], [75], [0, 0, 40], [120], [0, 8]];
  const names = { topup: 'Treasury', pass: 'Battle Pass', missions: 'Daily Missions', quests: 'Quests',
    wheel: 'Wheel of Fortune', settings: 'Settings', mail: 'Royal Mail' };
  let host, root, timer, heroObserver, tab = 'battle', modal = '', book = 'chapter', returnFocus = '';
  let viewDay, viewSeason, noticeTimer, spinAnimation;
  const integer = v => Number.isFinite(v) ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(v))) : 0;
  const record = v => v && typeof v === 'object' && !Array.isArray(v);
  const pad = n => String(n).padStart(2, '0');
  const dateKey = d => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
  const localDate = (d, offset, day = d.getDate()) => new Date(d.getFullYear(), d.getMonth() + offset, day);
  const weekend = d => d.getDay() === 6 || d.getDay() === 0;
  const S = () => host.getS();
  const M = () => S().meta;
  const call = (name, ...args) => { if (typeof host[name] === 'function') return host[name](...args); };
  const squads = () => Array.isArray(S().grid) ? S().grid.filter(u => u && units.some(row => row[0] === u.t)) : [];

  // Preserve unknown fields and repair only our owned fields. Period keys use local civil dates.
  function sync(now = new Date()) {
    const s = S();
    let changed = false;
    function assign(obj, key, val) {
      if (obj[key] !== val) { obj[key] = val; changed = true; }
    }
    function object(obj, key) {
      if (!record(obj[key])) assign(obj, key, {});
      return obj[key];
    }
    function period(obj, key, stamp) {
      const part = object(obj, key);
      if (part.key && part.key !== stamp) assign(obj, key, {});
      assign(obj[key], 'key', stamp);
      return obj[key];
    }
    const m = object(s, 'meta'), key = dateKey(now);
    const d = period(m, 'daily', key), p = period(m, 'pass', key.slice(0, 7));
    for (const k of ['counts', 'missions', 'deals', 'goldp']) object(d, k);
    for (const k of ['free', 'premium']) object(p, k);
    for (const k of ['totals', 'settings', 'quests']) object(m, k);
    for (const k of events) {
      assign(m.totals, k, integer(m.totals[k]));
      assign(d.counts, k, integer(d.counts[k]));
    }
    for (const k of ['sound', 'music', 'vibration', 'shake']) {
      if (typeof m.settings[k] !== 'boolean') assign(m.settings, k, true);
    }
    assign(p, 'unlocked', p.unlocked === true);
    assign(p, 'xp', integer(p.xp));
    assign(m, 'xp', integer(m.xp));
    assign(m, 'bestSquad', Math.max(integer(m.bestSquad), ...squads().map(u => integer(u.l))));
    if (changed) call('save');
  }

  function track(event, n = 1) {
    n = Number.isFinite(n) ? Math.trunc(n) : 0; // negative: an undone merge takes its count back (totals never go under 0)
    if (!host || !n || !events.includes(event)) return;
    const now = new Date();
    sync(now);
    const m = M();
    m.totals[event] = integer(m.totals[event] + n);
    m.daily.counts[event] = integer(m.daily.counts[event] + n);
    const xp = event === 'battle' ? 20 : event === 'win' ? 10 : 0;
    m.xp = integer(m.xp + xp * n);
    call('save');
    if (isOpen()) render();
  }

  const css = `
#mu-root{--mu-gold:var(--gold,#e9b44c);--mu-edge:var(--gold-d,#8a6a2e);--mu-ink:var(--ink,#fff8e6);--mu-muted:#c1bdce;--mu-line:#695539;position:fixed;inset:0;z-index:50;background:#080b13;color:var(--mu-ink);font:14px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;isolation:isolate;color-scheme:dark}
#mu-root,#mu-root *{box-sizing:border-box}
.mu-claimall{display:flex;width:100%;min-height:46px;margin:0 0 10px;font-size:16px;font-weight:800;letter-spacing:.04em}
#mu-root[hidden],#mu-root [hidden]{display:none!important}
#mu-root :is(h1,h2,h3,p){margin:0}
#mu-root :is(h1,h2,h3){font-family:Georgia,serif;font-weight:700;line-height:1.12}
#mu-root h1{font-size:clamp(35px,9vw,50px);color:#fff0c6;text-shadow:0 2px 1px #493416,0 6px 20px #000}
#mu-root h2{font-size:29px}
#mu-root h3{font-size:21px;color:#f8e6b8}
#mu-root p{color:var(--mu-muted);font-size:13px;line-height:1.5}
#mu-root small{font-size:11px;text-transform:uppercase;letter-spacing:.12em;font-weight:750;color:#edd298}
#mu-root button{font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
#mu-root :focus-visible{outline:2px solid #fff3bb;outline-offset:-3px}
#mu-root button:disabled{cursor:default;filter:saturate(.35);opacity:.6}
.mu-shell,.mu-overlay{width:min(100%,900px);height:100%;margin:auto}
#mu-root.mu-live{background:transparent}#mu-root.mu-live .mu-overlay:not([hidden]){background:#080b13f0}#mu-root.mu-live .mu-shell{background:transparent;border-color:transparent}
.mu-camp{position:relative;height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:0 12px 12px;background:linear-gradient(#080b13cc,transparent 22%,transparent 52%,#080b13ee 88%)}
.mu-hangs{display:flex;justify-content:space-around;gap:6px;padding:0 4px}
.mu-hang{flex:1;max-width:84px;flex-direction:column;gap:2px;padding:6px 4px 16px;border:0;border-radius:0;background:linear-gradient(#24346e,#16224a);clip-path:polygon(0 0,100% 0,100% 100%,50% 86%,0 100%);color:#fff1ce;box-shadow:none}
.mu-hang b{font:700 11px system-ui,sans-serif}.mu-hang .mu-dot{right:12px;top:6px}
.mu-hang .mu-stamp{width:44px;height:44px;clip-path:none;background:none}.mu-hang .mu-stamp:before{display:none}.mu-hang .mu-stamp .mu-icon{width:42px;height:42px}
.mu-camp-low{position:relative}
.mu-camp .mu-supply{position:absolute;left:auto;right:6px;bottom:calc(100% + 6px)}
.mu-next{padding:12px 14px 14px;border-radius:14px;background:#120f18e6;border:1px solid #6b5636;text-align:center}
.mu-next small{color:#c9b98f}.mu-next h2{font-size:24px!important;color:#fff1cf;margin:2px 0 0!important}
.mu-next .mu-route{max-width:220px;margin:10px auto 12px}.mu-route .mu-now{background:#ffd76a;box-shadow:0 0 6px #ffd76a}.mu-route .mu-boss{width:9px;height:9px;border-color:#d0605a}
.mu-vs{display:flex;justify-content:space-between;font:700 12px system-ui,sans-serif}.mu-vs span:first-child{color:#9fc0ff}.mu-vs span:last-child{color:#efb2ab}
.mu-vsbar{height:8px;border-radius:4px;background:#7a2c2c;overflow:hidden;margin:5px 0 4px}.mu-odds{margin:0 0 10px!important;font-size:12px!important;color:#d8c9a8!important}.mu-vsbar i{display:block;height:100%;background:#2f6ae0}
.mu-next .mu-fight{width:100%}
.mu-plus{width:20px;height:20px;min-height:0;margin-left:2px;padding:0;border-radius:50%;background:#4caf50;border:1px solid #9be37a;color:#fff;font:800 15px/1 system-ui,sans-serif!important;flex:none}
.mu-packs{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px;margin-top:10px}
.mu-pack{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;padding:14px 6px 10px;border-radius:12px;border:1px solid #6b5636;background:#1d1a24;color:#f3ead6}
.mu-pack .mu-icon{width:44px;height:44px}.mu-pack b{font:700 18px Georgia,serif}.mu-pack span{padding:3px 12px;border-radius:8px;background:#4caf50;color:#fff;font:800 13px system-ui,sans-serif}
.mu-pack em{position:absolute;top:-8px;left:50%;transform:translateX(-50%);padding:1px 8px;border-radius:6px;background:#d0605a;color:#fff;font:800 11px system-ui,sans-serif;font-style:normal;white-space:nowrap}
.mu-unit{width:46px;height:46px;border-radius:9px;object-fit:cover;border:1px solid #6b5636;flex:none}
.mu-gold:disabled{background:#2a2633!important;color:#8d8499!important;border-color:#3a3244!important;text-shadow:none!important;box-shadow:none!important;filter:none!important;opacity:1!important}
.mu-shell{display:flex;flex-direction:column;background:radial-gradient(ellipse at 85% 0,#303246,transparent 55%),#121522;border-inline:1px solid #443e3b}
.mu-top,.mu-nav{flex:none;display:flex;align-items:center;background:linear-gradient(#222738,#101322);position:relative;z-index:1}
.mu-top{gap:5px;padding:calc(8px + env(safe-area-inset-top)) 10px 8px;border-bottom:1px solid var(--mu-edge)}
.mu-profile,.mu-wallet,.mu-wallet span,.mu-line,.mu-row{display:flex;align-items:center}
.mu-profile{gap:6px;flex:1;min-width:70px}
.mu-profile>div{min-width:37px;max-width:70px;flex:1}
.mu-profile b{font:700 14px Georgia,serif;color:#ffedbd}
.mu-wallet{gap:4px;min-width:0}
.mu-wallet span{gap:4px;overflow:hidden;padding:4px 6px;border:1px solid #5e503b;border-radius:12px;background:#111420;color:#ffe098;font-size:12px;font-weight:750;font-variant-numeric:tabular-nums}
.mu-wallet span:first-child{color:#cfc8ff}
.mu-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:6px;background:linear-gradient(#39394a,#212132);border:1px solid #75613d;border-radius:5px;padding:8px 10px;color:var(--mu-ink);font-weight:700!important}
.mu-btn:active:enabled{transform:translateY(1px)}
.mu-gold{min-height:36px;background:linear-gradient(#fff0b1 0%,#eac16a 43%,#dba94f 48%,#be8938 100%);color:#30200f;border-color:#f3d18a #92692d #805722;box-shadow:inset 0 0 0 1px #ffde8a70,0 2px 5px #03050a66;text-shadow:0 1px #fbe1a0;font:700 13px Georgia,serif!important}
.mu-tool{height:38px;width:36px;padding:0;color:#e3c991;background:transparent;border-color:transparent}
.mu-dot{position:absolute;right:1px;top:1px;z-index:2;width:9px;height:9px;background:radial-gradient(circle at 35% 25%,#ff9e75,#d93935 65%);border:1px solid #ffb59a;border-radius:50%;box-shadow:0 1px 2px #21070a}
#mu-root .mu-dot.mu-cnt{width:auto;min-width:17px;height:17px;padding:0 4px;right:-8px;top:-6px;border-radius:9px;font:800 11px/17px system-ui,sans-serif;color:#fff;text-align:center;box-sizing:border-box;font-style:normal}
.mu-main,.mu-dialog-body,.mu-tiers{overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#786546 transparent}
.mu-main{flex:1;min-height:0;padding:16px;touch-action:pan-y}
.mu-main[data-mu-tab=battle]{padding:0}
.mu-heading{padding:7px 1px 17px}
.mu-heading small,.mu-mast small,.mu-command small{letter-spacing:.22em}
.mu-heading h2,.mu-mast h1,.mu-command h2{margin-top:4px!important}
.mu-nav{justify-content:space-around;border-top:2px solid #9b804d;padding:2px 4px calc(3px + env(safe-area-inset-bottom));box-shadow:0 -4px 14px #04050c55}
.mu-tab{flex:1;min-width:0;flex-direction:column;gap:3px;height:55px;padding:2px;background:none;border:0;color:#b9b0a3;border-radius:0}
.mu-tab span{position:relative;display:grid;place-items:center;width:34px;height:28px}
.mu-tab b{font:700 11px/1.2 system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase}
.mu-tab.mu-active{background:linear-gradient(transparent,#c197482b);color:#ffe5a4}
.mu-tab-battle{flex:1.18;color:#f4d387}
.mu-tab-battle span{height:38px;width:46px;margin-top:-11px;background:linear-gradient(145deg,#ebc777,#805a28);border:2px solid #fbdfa4;border-radius:5px 5px 15px 15px;color:#322317;box-shadow:0 2px 8px #05050c}
.mu-stamp{position:relative;flex:none;display:inline-grid;place-items:center;width:39px;height:43px;color:#ffdd97;background:linear-gradient(145deg,#dfbe7c,#745732);clip-path:polygon(0 0,100% 0,100% 73%,50% 100%,0 73%)}
.mu-stamp:before{content:"";position:absolute;inset:2px;clip-path:inherit;background:linear-gradient(140deg,#43516a,#20273a 62%,#363044)}
.mu-profile .mu-stamp{width:31px;height:35px}
.mu-icon{position:relative;display:inline-block;flex:none;width:1.15em;height:1.15em;font-size:16px;vertical-align:middle;color:inherit}
.mu-icon:before,.mu-icon:after,.mu-x:before,.mu-x:after{content:"";position:absolute}
.mu-large{font-size:21px}
.mu-i-coin{border-radius:50%;border:2px solid #ffdd83;background:radial-gradient(circle at 34% 22%,#fff4bc,#dba833 55%,#92621c);box-shadow:inset 0 0 0 1px #a07223}
.mu-i-coin:after{inset:23% 34%;border:1px solid #996920;transform:rotate(45deg)}
.mu-i-gem{background:conic-gradient(from 50deg at 52% 39%,#ada5ff,#6c54bd,#ae9df4,#eae2ff,#ada5ff);clip-path:polygon(23% 8%,76% 8%,100% 38%,50% 96%,0 38%)}
.mu-i-sword:before,.mu-i-pike:before{inset:0 33%;background:currentColor;clip-path:polygon(50% 0,86% 19%,69% 68%,100% 68%,100% 77%,62% 77%,62% 100%,35% 100%,35% 77%,0 77%,0 68%,30% 68%,15% 19%);transform:rotate(35deg)}
.mu-i-pike:before{inset:0 32%;clip-path:polygon(50% 0,100% 37%,60% 33%,60% 100%,40% 100%,40% 33%,0 37%)}
.mu-i-helm:before{inset:4%;background:currentColor;clip-path:polygon(50% 0,82% 14%,95% 49%,85% 84%,63% 100%,65% 62%,83% 48%,57% 55%,50% 88%,43% 55%,17% 48%,35% 62%,37% 100%,15% 84%,5% 49%,18% 14%)}
.mu-i-shield:before,.mu-i-stone:before{inset:6%;background:currentColor;clip-path:polygon(50% 0,95% 15%,84% 68%,50% 100%,16% 68%,5% 15%)}
.mu-i-shield:after{inset:20% 38% 23% 30%;background:#3d3a48;clip-path:polygon(0 0,100% 0,45% 100%)}
.mu-i-stone:before{clip-path:polygon(28% 5%,74% 0,96% 33%,87% 79%,60% 100%,20% 87%,0 44%)}
.mu-i-stone:after{inset:32% 17%;border-top:3px solid #444151;transform:rotate(-8deg)}
.mu-i-flag:before{inset:5% 5% 5% 14%;background:currentColor;clip-path:polygon(0 0,100% 4%,74% 27%,98% 53%,13% 49%,13% 100%,0 100%)}
.mu-i-shop:before{inset:8% 0 42%;background:repeating-linear-gradient(90deg,currentColor 0 20%,#70644f 20% 32%);clip-path:polygon(15% 0,85% 0,100% 87%,82% 100%,62% 87%,43% 100%,23% 87%,0 100%)}
.mu-i-shop:after{inset:57% 10% 5%;border:2px solid currentColor;border-top:0}
.mu-i-mail:before{inset:18% 0 12%;border:2px solid currentColor;border-radius:2px}
.mu-i-mail:after{width:50%;height:50%;left:21%;top:3%;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg)}
.mu-i-gear{background:currentColor;clip-path:polygon(40% 0,60% 0,64% 14%,76% 17%,89% 11%,100% 29%,90% 40%,90% 58%,100% 70%,89% 89%,75% 83%,64% 88%,60% 100%,40% 100%,35% 87%,23% 83%,10% 90%,0 70%,11% 57%,11% 41%,0 29%,10% 11%,24% 17%,36% 13%)}
.mu-i-gear:after{inset:31%;background:#1b2030;border-radius:50%}
.mu-i-scroll:before,.mu-i-book:before{inset:10% 16%;border:2px solid currentColor;border-radius:4px 1px;transform:rotate(8deg);background:repeating-linear-gradient(0deg,transparent 0 3px,currentColor 4px 5px)}
.mu-i-book:before{inset:13% 2%;border-radius:4px 4px 1px 1px;transform:none;background:linear-gradient(90deg,transparent 46%,currentColor 47% 54%,transparent 55%)}
.mu-i-wheel{border-radius:50%;border:2px solid currentColor;background:repeating-conic-gradient(currentColor 0 8deg,transparent 9deg 60deg)}
.mu-i-bow:before{inset:9% 26%;border:2px solid currentColor;border-radius:0 100% 100% 0;transform:rotate(35deg)}
.mu-i-bomb:before{inset:24% 13% 4%;border-radius:50%;background:currentColor}
.mu-i-bomb:after{inset:0 22% 62% 52%;border:2px solid currentColor;border-width:2px 0 0 2px;border-radius:7px}
.mu-i-chest:before{inset:19% 0 10%;border:2px solid currentColor;border-radius:5px 5px 2px 2px;background:linear-gradient(0deg,transparent 45%,currentColor 46% 57%,transparent 58%)}
.mu-i-chest:after{inset:46% 42% 28%;background:currentColor}
.mu-x{width:16px;height:16px;position:relative}
.mu-x:before,.mu-x:after{inset:0 7px;background:currentColor;transform:rotate(45deg)}
.mu-x:after{transform:rotate(-45deg)}
.mu-campaign{isolation:isolate;position:relative;min-height:100%;display:flex;flex-direction:column;justify-content:space-between;gap:14px;overflow:hidden;text-align:center;padding:clamp(18px,4vh,42px) 14px 18px;background:linear-gradient(#141c30,#36465d 45%,#1e273a 73%,#161725)}
.mu-scenery{position:absolute;z-index:-1;inset:0;overflow:hidden;background:radial-gradient(ellipse at 72% 28%,#b7b9ac44,transparent 34%),radial-gradient(1px 1px at 10% 18%,#d9d6bf 80%,transparent),radial-gradient(1px 1px at 44% 12%,#fff5ce 80%,transparent),radial-gradient(1px 1px at 88% 11%,#e1cca9 80%,transparent)}
.mu-moon{position:absolute;top:17%;right:18%;width:62px;aspect-ratio:1;border-radius:50%;background:linear-gradient(130deg,#efdfb8,#b4af9d);box-shadow:0 0 35px #f4e6be44}
.mu-ridge{position:absolute;inset:32% -4% 0;background:linear-gradient(#53647a,#252e40);clip-path:polygon(0 27%,14% 9%,24% 25%,38% 3%,52% 27%,60% 12%,67% 19%,84% 0,100% 24%,100% 100%,0 100%)}
.mu-ridge.mu-near{inset:48% -5% 0;background:linear-gradient(#303d50,#161a29);transform:scaleX(-1)}
.mu-keep{position:absolute;bottom:18%;width:100%;height:27%;left:0;background:linear-gradient(#252b3b,#161a29);clip-path:polygon(0 28%,5% 28%,5% 19%,8% 19%,8% 28%,12% 28%,12% 17%,15% 17%,15% 29%,17% 29%,17% 60%,30% 64%,30% 33%,28% 33%,34% 10%,40% 33%,38% 33%,38% 55%,47% 57%,47% 12%,45% 12%,51% 0,57% 12%,55% 12%,55% 48%,66% 48%,66% 27%,64% 27%,70% 8%,76% 27%,74% 27%,74% 53%,86% 56%,86% 30%,89% 30%,89% 22%,93% 22%,93% 31%,97% 31%,97% 21%,100% 21%,100% 100%,0 100%)}
.mu-mast small,.mu-command small{color:#f5dda8!important;text-shadow:0 1px 4px #131420}
.mu-mast:after{content:"";display:block;width:100px;height:1px;background:linear-gradient(90deg,transparent,#eed392,transparent);margin:12px auto 0}
.mu-field{display:grid;grid-template-columns:1fr minmax(75px,1.2fr) 1fr;align-items:center;gap:6px;min-height:145px}
.mu-field>div:not(.mu-standard){display:grid;gap:12px;justify-items:center}
.mu-seg{display:flex;gap:4px}.mu-segb{min-width:52px;padding:8px 10px;border-radius:9px;border:1px solid #82643A;background:#1b1712;color:#c9bca3;font:800 13px system-ui,sans-serif;cursor:pointer}.mu-segb.mu-on{background:linear-gradient(#f0c869,#c9952e);color:#2a1d0c;border-color:#ffe08a}
.mu-side{flex-direction:column;gap:2px;min-width:78px;max-width:104px;padding:4px 6px;border:0;background:radial-gradient(ellipse at 50% 62%,#101522b3,transparent 74%);color:#fff1ce}
.mu-side b{font:700 12px Georgia,serif;text-shadow:0 1px 4px #0a0d19}
.mu-side .mu-dot{top:4px;right:calc(50% - 21px)}
.mu-standard{position:relative;justify-self:center;align-self:center;width:clamp(78px,23vw,120px);height:clamp(116px,23vh,188px);filter:drop-shadow(3px 6px 8px #070a146e)}
.mu-cloth,.mu-cloth:after{position:absolute;inset:0;clip-path:polygon(0 0,100% 0,97% 75%,50% 100%,3% 75%);background:linear-gradient(100deg,#9d6c34,#edcf87 45%,#846436)}
.mu-cloth:after{content:"";inset:4px 4px 6px;background:repeating-linear-gradient(0deg,transparent 0 3px,#141a2522 4px),linear-gradient(95deg,#292d4e,#4b526b 24%,#272e49 48%,#3c405b 80%,#22253d)}
.mu-standard:before{content:"";position:absolute;z-index:1;top:-3px;left:-8%;width:116%;height:6px;border-radius:4px;background:linear-gradient(#ffe4a0,#9a753a 65%,#5b472f)}
.mu-standard .mu-icon{position:absolute;top:27%;left:25%;width:50%;height:40%;color:#ead398;filter:drop-shadow(0 2px 2px #171c2d)}
.mu-standard .mu-i-sword:before{transform:none}
.mu-command{position:relative;margin-inline:auto;width:min(100%,385px);padding:16px 6px 3px;background:radial-gradient(ellipse,#111522dd,transparent 73%)}
.mu-command h2{color:#fff1cf;text-shadow:0 2px 4px #151525}
.mu-route{display:flex;align-items:center;justify-content:space-between;max-width:165px;height:1px;background:#8e7e5b;margin:16px auto 18px}
.mu-route i{width:6px;height:6px;transform:rotate(45deg);background:#383645;border:1px solid #ad986a}
.mu-route .mu-lit{background:#edd49a}
.mu-fight{padding:9px 36px;min-width:190px;border:3px double #694b20;box-shadow:0 0 0 1px #ecc77b,0 4px 0 #664623,0 7px 14px #05091299;font:700 24px Georgia,serif!important;letter-spacing:.08em;text-transform:uppercase}
.mu-card,.mu-tier{position:relative;border:1px solid #79623e;border-radius:7px;background:linear-gradient(155deg,#2d293e,#181824);box-shadow:inset 0 0 0 2px #ffffff05,0 3px 10px #03040b33;padding:14px}
.mu-card+.mu-card,.mu-card+.mu-tiers{margin-top:12px}
.mu-card>h3{margin-bottom:5px!important}
.mu-card>small:first-child{display:block;margin-bottom:6px}
.mu-card>p{margin:5px 0 10px!important}
.mu-card>p:last-child{margin-bottom:0!important}
.mu-row{gap:10px;min-height:56px;padding:9px 0;border-bottom:1px solid #bfa77629}
.mu-row:last-child,.mu-task:last-child{border-bottom:0;padding-bottom:2px}
.mu-grow{flex:1;min-width:0}
.mu-end,.mu-line small{margin-left:auto}
.mu-row strong{font:700 20px Georgia,serif;color:#ffdfa1}
.mu-row b,.mu-task b{font-size:14px}
.mu-feature{text-align:center;padding:25px 16px}
.mu-feature>.mu-stamp{width:68px;height:77px;display:grid;margin:0 auto 16px}
.mu-feature>.mu-stamp .mu-icon{font-size:33px}
.mu-feature>small{display:block;margin-bottom:6px}
.mu-feature>p{max-width:32ch;margin:9px auto 16px!important}
.mu-overlay{position:absolute;inset:0;z-index:3;display:grid;place-items:center;padding:calc(12px + env(safe-area-inset-top)) 11px calc(12px + env(safe-area-inset-bottom));background:#070810cc}
.mu-dialog{width:100%;max-height:100%;min-height:0;display:flex;flex-direction:column;border:2px solid var(--mu-edge);border-radius:9px;background:linear-gradient(#2a2440,#16131f);box-shadow:0 16px 60px #000a,inset 0 0 0 2px #e6c9871c}
.mu-dialog>header{position:relative;display:flex;justify-content:center;align-items:center;min-height:60px;flex:none;padding:8px 45px}
.mu-dialog>header h2{position:relative;isolation:isolate;padding:8px 25px;text-align:center;color:#fff0c6;font-size:23px!important;text-shadow:0 1px 2px #331e10}
.mu-dialog>header h2:before{content:"";position:absolute;inset:0 -6px;z-index:-1;clip-path:polygon(0 0,100% 0,96% 50%,100% 100%,0 100%,4% 50%);background:linear-gradient(#ab8347,#715030);border-block:1px solid #dfbe79}
.mu-dialog>header>.mu-tool{position:absolute;right:5px;top:9px}
.mu-dialog-body{min-height:0;padding:0 10px 12px;touch-action:pan-x pan-y}
.mu-line{justify-content:space-between;gap:10px}
.mu-line small{white-space:nowrap}
.mu-bar{height:8px;overflow:hidden;border-radius:8px;background:#100f1c;box-shadow:inset 0 0 0 1px #c9b58929;margin:6px 0}
.mu-bar>i{display:block;height:100%;background:linear-gradient(#ffe2a1,#b28340);border-radius:inherit}
.mu-task{padding:11px 0;border-bottom:1px solid #bfa77629}
.mu-task .mu-btn,.mu-tier .mu-btn{padding:5px 9px;min-height:32px}
.mu-switches{display:flex;gap:5px;margin:0 0 9px}
.mu-switches .mu-btn{flex:1;text-transform:capitalize}
.mu-selected,.mu-toggle[aria-checked=true]{color:#ffe4a6;border-color:#c69c51;background:linear-gradient(#524734,#35303a)}
.mu-ptrack{margin-top:12px}.mu-phead{display:grid;grid-template-columns:1fr 40px 1fr;gap:8px;margin-bottom:6px;text-align:center;font:800 11px system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:#c9b98f}.mu-phead span:last-child{color:#ffd76a}
.mu-prow{display:grid;grid-template-columns:1fr 40px 1fr;gap:8px;align-items:stretch;margin-bottom:8px}
.mu-pnum{display:grid;place-items:center;align-self:center;width:36px;height:36px;border-radius:50%;background:#2a2633;border:2px solid #4a4058;color:#8d8499;font:800 14px system-ui,sans-serif}
.mu-reached .mu-pnum{background:#2f6ae0;border-color:#9fc0ff;color:#fff}.mu-pnext .mu-pnum{border-color:#ffd76a;color:#ffd76a}
.mu-pc{display:flex;flex-direction:column;justify-content:space-between;gap:6px;padding:8px;border-radius:10px;border:1px solid #3a3244;background:#1d1a24;text-align:center}
.mu-pc p{margin:0;font-size:12px;color:#f3ead6;min-height:0}.mu-pc .mu-btn{padding:5px 6px;min-height:30px;font-size:12px!important}
.mu-pc.mu-can{border-color:#e9b44c;box-shadow:0 0 10px rgba(233,180,76,.35)}.mu-pc.mu-done{opacity:.55}.mu-prow .mu-pc:last-child{background:#241d14}
.mu-prem{color:#ffd76a!important}.mu-prem b{color:#fff1cf}
.mu-lis{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 8px}.mu-li{display:flex;flex-direction:column;align-items:center;min-width:38px}
.mu-li img{width:34px;height:34px;object-fit:contain;filter:drop-shadow(0 2px 3px #0008)}.mu-li b{font:800 12px system-ui,sans-serif;color:#fff1cf;margin-top:1px}
.mu-pcb{background:#2a2633!important;color:#8d8499!important;border-color:#3a3244!important}
.mu-tiers{display:flex;gap:8px;padding:2px 2px 10px;scroll-snap-type:x proximity;touch-action:pan-x pan-y}
.mu-tier{min-width:146px;flex:0 0 43%;scroll-snap-align:start;text-align:center;padding:10px}
.mu-tier h3{font-size:18px!important}
.mu-tier>div{padding:10px 0 5px;margin-top:7px;border-top:1px solid #6c583e}
.mu-tier p{min-height:37px}
.mu-cap{text-transform:capitalize}
.mu-toggle{min-width:62px}
.mu-danger{color:#ffc0ac}
.mu-wheel-frame{position:relative;width:174px;margin:3px auto 17px}
.mu-wheel-frame:after{content:"";position:absolute;top:-6px;left:calc(50% - 7px);border-top:16px solid #ffe6a6;border-inline:7px solid transparent}
.mu-disc{position:relative;aspect-ratio:1;border-radius:50%;border:5px double #dcbb79;background:repeating-conic-gradient(from -30deg,#343d56 0deg 58deg,#b39562 58deg 60deg,#54445c 60deg 118deg,#b39562 118deg 120deg);box-shadow:0 3px 12px #08091080}
.mu-disc:after{content:"";position:absolute;inset:42%;border-radius:50%;background:radial-gradient(at 32% 26%,#ffdc8e,#95662f);border:2px solid #edd197}
.mu-disc>b{position:absolute;inset:8% 37% 50%;transform-origin:bottom center;transform:rotate(var(--mu-angle));display:flex;align-items:center;flex-direction:column;color:#f6e7bb;font:700 13px Georgia,serif}
.mu-toast{position:absolute;z-index:4;bottom:calc(72px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);pointer-events:none;text-align:center;max-width:90%;width:max-content;background:#1c1929;border:1px solid #a78a53;border-radius:5px;box-shadow:0 4px 12px #0006;padding:7px 12px}
.mu-toast:empty{display:none}
@keyframes mu-appear{from{opacity:.3;transform:translateY(4px)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:no-preference){.mu-dialog,.mu-heading{animation:mu-appear .18s ease-out}}
@media(max-height:620px){.mu-campaign{gap:7px;padding-block:12px}.mu-field>div:not(.mu-standard){gap:3px}.mu-mast:after{margin-top:5px}.mu-command{padding-top:4px}}
@media(max-width:380px){.mu-top{gap:2px;padding-inline:6px}.mu-tool{width:33px}.mu-main{padding:12px}.mu-row{gap:7px}.mu-wallet span{padding-inline:5px}}
/* ---- UI v2: polish + every phone size ---- */
.mu-top{min-height:calc(52px + env(safe-area-inset-top));background:linear-gradient(180deg,#0a0910f5,#1a1626e8);border-bottom:0;box-shadow:0 1px 0 var(--mu-gold),0 2px 0 #000a,0 8px 18px #0007}
.mu-wallet span{height:28px;padding:0 3px 0 5px;border-radius:14px;border:1.5px solid #6e5426;background:#0b0a12d9;box-shadow:inset 0 1px 0 #ffffff12;font-size:13px}
.mu-wallet em{font-style:normal;white-space:nowrap}
.mu-plus{width:20px;height:20px;background:linear-gradient(#7fd85a,#3f9a2c);border-color:#bff0a0;box-shadow:0 1px 2px #0008}
.mu-profile b{font-size:15px;text-shadow:0 1px 2px #000}
.mu-profile .mu-bar{height:5px;margin:3px 0 0}
.mu-nav{background:linear-gradient(#1d1928,#0b0a12);border-top:1.5px solid var(--mu-gold);box-shadow:0 -1px 0 #000,0 -8px 18px #0008}
.mu-tab{transition:color .15s}
.mu-tab.mu-active{background:radial-gradient(ellipse at 50% 100%,#c1974855,transparent 70%)}
.mu-tab.mu-active:before{content:"";position:absolute;top:-1px;left:22%;right:22%;height:3px;border-radius:0 0 3px 3px;background:#ffd76a;box-shadow:0 0 10px #ffd76a}
.mu-tab b{font-size:10.5px}
.mu-hang{background:linear-gradient(#2b3c7c,#141d42);box-shadow:inset 0 2px 0 #e8c063,inset 0 0 0 1px #e8c06355;filter:drop-shadow(0 4px 5px #000b)}
.mu-hang b{text-shadow:0 1px 2px #000}
.mu-next{background:linear-gradient(#17131fe8,#0d0b13f0);border:1.5px solid #8a6d3b;box-shadow:0 10px 30px #000a,inset 0 1px 0 #ffffff10}
.mu-card,.mu-tier{border-radius:12px}
.mu-heading h2{color:#fff0c6}
.mu-dialog{border-radius:14px;max-width:520px;margin:auto}
@media(max-width:360px){.mu-top{gap:3px;padding-inline:5px}.mu-profile{min-width:0}.mu-profile>div{min-width:0}.mu-profile b{font-size:13px;white-space:nowrap}.mu-profile{flex:none}.mu-profile .mu-stamp{display:none}.mu-wallet{gap:3px}.mu-wallet span{font-size:12px;gap:3px;padding-left:4px}.mu-wallet .mu-icon{width:15px!important;height:15px!important}.mu-plus{width:17px;height:17px;font-size:13px!important}.mu-tool{width:28px}.mu-hang b{font-size:10px}.mu-next{padding:10px 10px 12px}.mu-next h2{font-size:21px!important}.mu-fight{font-size:21px!important;padding:8px 20px}}
@media(max-height:680px){.mu-hang{padding:4px 3px 13px}.mu-hang .mu-stamp,.mu-hang .mu-stamp .mu-icon{width:34px;height:34px}.mu-next .mu-route{margin:6px auto 8px}.mu-fight{padding-block:6px}.mu-tab{height:50px}}
@media(orientation:landscape) and (max-height:500px){.mu-camp{flex-direction:row;align-items:flex-end;gap:10px;padding-top:8px}.mu-hangs{flex-direction:column;align-items:flex-start;justify-content:flex-start;align-self:stretch;flex:none}.mu-hang{width:64px;flex:none;padding:3px 3px 10px}.mu-hang .mu-stamp,.mu-hang .mu-stamp .mu-icon{width:26px;height:26px}.mu-hang b{display:none}.mu-camp-low{flex:1}.mu-next{padding:8px 10px}.mu-next .mu-route,.mu-odds{display:none}.mu-next h2{font-size:19px!important}.mu-fight{font-size:19px!important;padding-block:4px}.mu-tab{height:44px}.mu-tab span{height:22px}#mu-root .mu-tab .mu-icon{width:24px;height:24px}#mu-root .mu-tab-battle span{height:30px;margin-top:-6px}#mu-root .mu-tab-battle .mu-icon{width:32px;height:32px}#mu-root .mu-camp .mu-supply{right:4px}#mu-root .mu-supply>i{width:58px;height:50px}}
`;

  const GOLD = 1000; // amounts below are written in thousands of gold
  const kg = n => n * GOLD >= 1e6 ? +(n * GOLD / 1e6).toFixed(1) + 'M' : n + 'k';
  const price = (cost, currency) => currency === 'coins' ? cost * GOLD : cost;
  function reward([gold = 0, gems = 0, xp = 0, cards = 0, epics = 0]) {
    const s = S(); if (cards) call('giveHeroCards', cards); if (epics) call('giveEpics', epics);
    s.coins = integer(integer(s.coins) + gold * GOLD);
    s.gems = integer(integer(s.gems) + gems);
    s.meta.pass.xp = integer(s.meta.pass.xp + xp);
  }
  // fixed rewards (missions, activity chest, quests, wheel) are written in gold at level 1 (see gscale below)
  // full growth made missions pay more than the whole campaign (3.67B vs 1.99B gold in a 30-day f2p sim); 8% of it keeps them a ~10% side income
  const RSCALE = 0.08, gscale = () => Math.max(1 / (call('goldU') || 1), RSCALE); // recruit prices are fixed and recruits grow stronger (goldU): a level-1 reward shrinks as 1/goldU, never under 8%
  const scaled = r => r[0] ? [Math.round(r[0] * gscale())].concat(r.slice(1)) : r;
  function loot([gold, gems, xp, cards, epics]) {
    return [epics && epics + ' Epic squad' + (epics > 1 ? 's' : '') + ' ★4', cards && cards + ' hero card' + (cards > 1 ? 's' : ''), gems && gems + ' gem' + (gems > 1 ? 's' : ''), gold && kg(gold) + ' gold', xp && xp + ' pass XP'].filter(Boolean).join(' · ');
  }
  // tiers pay in 'gem worth' of gold (1 gem = one 1-star recruit), so gold keeps its value at any level.
  // Premium (500 gems) holds 84 hero cards, 10 Epic squads, 150 gems and gold.
  const passReward = (tier, track) => { const gk = Math.max(1, Math.round((call('gemGold') || 15000) / GOLD)), big = tier % 10 === 0;
    return track === 'free' ? [gk * (1 + (tier - 1) % 3), tier % 5 ? 0 : 5, 0, tier % 10 ? 0 : 1, 0] /* free hero card every 10 tiers: hero cards are rare */ // gold 1x, 2x, 3x (it fell back on every third tier)
      : [gk * 3, big ? 50 : 0, 0, big ? 10 : 2, tier % 3 ? 0 : 1]; };
  const premSum = k => Array.from({ length: 30 }, (_, i) => passReward(i + 1, 'premium')[k]).reduce((a, b) => a + b, 0); // the premium promise, counted from the rewards themselves
  const tierReady = (tier, lane) => M().pass.xp >= tier * 100 && !M().pass[lane][tier] && (lane === 'free' || M().pass.unlocked);
  const missionReady = ([id, , goal]) => M().daily.counts[id] >= goal && !M().daily.missions[id];
  const activity = () => missions.filter(([id]) => M().daily.missions[id]).length * 20;
  const chestReady = () => activity() === 100 && !M().daily.chest;
  const questValue = id => id === 'level' ? integer(S().level) : id === 'squad' ? M().bestSquad : M().totals[id];
  const questKey = ([id, , goal]) => id + '-' + goal;
  const questReady = q => questValue(q[0]) >= q[2] && !M().quests[questKey(q)];
  function ready(key) {
    switch (key) {
      case 'mail': return !M().welcome;
      case 'shop': return !M().daily.deals[0];
      case 'camp': return !!((call('modeInfo') || {}).campClaims);
      case 'wheel': return !M().daily.spin;
      case 'missions': return missions.some(missionReady) || chestReady();
      case 'quests': return Object.values(quests).some(list => list.some(questReady));
      case 'pass': return passMissions().some(pmReady) || Array.from({length: Math.min(30, Math.floor(M().pass.xp / 100))},
        (_, i) => tierReady(i + 1, 'free') || tierReady(i + 1, 'premium')).some(Boolean);
      case 'battle': return ['missions', 'quests', 'pass', 'wheel'].some(ready) || !!((call('modeInfo') || {}).tableClaims);
      default: return false;
    }
  }
  function offers(dayKey) { // dayKey (YYYY-MM-DD) lets the balance simulator ask for any day's deals
    const seed = Math.floor(Date.parse((dayKey || M().daily.key) + 'T00:00:00Z') / 86400000);
    const g = Math.max(10, Math.round((call('goldBase') || 20000) / GOLD)), gem = Math.max(1, Math.round((call('gemGold') || 15000) / GOLD)), n = 6 + seed % 3;
    return [ // amounts in thousands of gold; 1 gem is worth one 1-star recruit (gem)
      ['Quartermaster’s gift', 'chest', [Math.round(g * (1 + seed % 5 * 0.25))], '', 0],
      ['Gem consignment', 'gem', [0, n], 'coins', Math.round(gem * n * 1.5)],
      ['Campaign purse', 'coin', [Math.round(gem * 5 * 1.5)], 'gems', 5]
    ];
  }
  const exchanges = [['Gold for gems', 'gem', [0, 8], 'coins', 100], ['Gems for gold', 'coin', [70], 'gems', 8]];

  // All artwork is made of CSS geometry. Decorative icons carry no text.
  const icon = (name, large = false) => `<i aria-hidden="true" class="mu-icon mu-i-${name}${large ? ' mu-large' : ''}"></i>`;
  const dot = on => on ? '<i class="mu-dot" aria-label="Reward available"></i>' : '';
  // fight prediction from the power ratio (yours / enemy). Thresholds from a 168-level playthrough: above 1.0 the first try
  // nearly always won; 0.8-1.0 went either way; under 0.8 it took several tries (the enemy wears down after repeated defeats).
  const odds = r => r >= 1.2 ? 'Your army is stronger' : r >= 1 ? 'You are favoured' : r >= 0.85 ? 'Close fight: it could go either way'
    : r >= 0.7 ? 'Risky: expect a few tries' : 'Very hard: merge, recruit or level a hero first';
  const btn = (action, label, cls = '', disabled = false, attrs = '') =>
    `<button type="button" class="mu-btn ${cls}" data-mu="${action}" ${disabled ? 'disabled' : ''} ${attrs}>${label}</button>`;
  const bar = (value, max, label) => `<div class="mu-bar" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${Math.min(value, max)}"><i style="width:${Math.min(100, 100 * value / max)}%"></i></div>`;
  const head = (label, title) => `<header class="mu-heading"><small>${label}</small><h2>${title}</h2></header>`;
  const clock = type => `<time data-mu-clock="${type}"></time>`;
  const short = n => n >= 1e7 ? +(n / 1e6).toFixed(1) + 'M' : n >= 1e6 ? +(n / 1e6).toFixed(2) + 'M' : n >= 1e5 ? Math.round(n / 1e3) + 'k' : n.toLocaleString(); // wallet pills fit 320 px phones; the title keeps the full amount
  const stamp = name => `<span class="mu-stamp">${icon(name, true)}</span>`;
  function header() {
    const m = M(), level = Math.floor(m.xp / 100) + 1;
    return `<div class="mu-profile">${stamp('helm')}<div><b>Rank ${level}</b>${bar(m.xp % 100, 100, 'Commander rank')}</div></div>
      <div class="mu-wallet">${['gems', 'coins'].map((k, i) => `<span title="${integer(S()[k])} ${i ? 'gold' : 'gems'}" aria-label="${integer(S()[k])} ${i ? 'gold' : 'gems'}">${icon(i ? 'coin' : 'gem')}<em class="mu-amt">${short(integer(S()[k]))}</em>${btn('open-topup', '+', 'mu-plus', false, 'aria-label="Get more ' + (i ? 'gold' : 'gems') + '"')}</span>`).join('')}</div>
      ${btn('open-settings', icon('gear'), 'mu-tool', false, 'aria-label="Settings"')}
      ${btn('open-mail', icon('mail') + dot(ready('mail')), 'mu-tool', false, 'aria-label="Royal mail"')}`;
  }
  const tabIcons = ['modes', 'shield', 'sword', 'helm', 'bag']; // camp keeps the old modes icon
  function navigation() {
    const mi = call('modeInfo') || {}, cnt = { camp: mi.campClaims || 0, battle: mi.tableClaims || 0 }; // rewards to collect: a number, not just a dot (Camp: Banner March; War Table: War Horn and World Boss marks)
    return tabs.map((t, i) => { const claims = cnt[t] || 0; return btn('tab-' + t, `<span>${icon(tabIcons[i])}${claims ? `<i class="mu-dot mu-cnt" aria-label="${claims} rewards to claim">${claims}</i>` : dot(ready(t))}</span><b>${t}</b>`,
      'mu-tab mu-tab-' + t + (tab === t ? ' mu-active' : ''), false, tab === t ? 'aria-current="page"' : ''); }).join('');
  }
  const pw = n => n >= 1e6 ? +(n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : Math.round(n).toLocaleString();
  const hang = (key, ico, label) => btn('open-' + key, stamp(ico) + '<b>' + label + '</b>' + dot(ready(key)), 'mu-hang');
  function battle() { // the War Table: the home screen. Campaign on top (next fight, odds, BATTLE), every other mode under it,
    // the most recent saved run above all of it. The camp banners (Pass, Missions, Quests, Wheel) stay on top.
    const level = Math.max(1, integer(S().level)), ch = Math.floor((level - 1) / 10), nb = call('nextBattle') || { mine: 0, enemy: 0, boss: false };
    const share = Math.round(100 * nb.mine / Math.max(1, nb.mine + nb.enemy)), sp = call('supplyInfo'), info = call('modeInfo') || {}, run = (info.runs || [])[0];
    return `<div class="mu-camp mu-home">
      <div class="mu-hangs">${hang('pass','flag','Pass')}${hang('missions','scroll','Missions')}${hang('quests','book','Quests')}${hang('wheel','wheel','Wheel')}</div>
      <div class="mu-home-list">
      ${run ? `<button class="mu-wt-resume" data-mu="mode-${run.k}" style="--ac:${run.k === 'rabyss' ? '#ad80fa' : '#e4b85d'}"><span>▶</span>${run.txt}</button>` : ''}
      <section class="mu-wt wide mu-wt-camp" style="--ac:#c8583e"><i class="mu-wt-art" style="background-image:url(assets/ui/mode_campaign.webp)"></i>
        ${sp ? `<button class="mu-supply${sp.ready ? ' mu-rdy' : ''}" data-mu="supply" aria-label="Supply chest"><i></i><span class="mu-sbar"><i style="width:${sp.k * 100}%"></i></span><b>${sp.label}</b></button>` : ''}
        <div class="mu-next"><small>Campaign · Chapter ${ch + 1} · ${lands[ch % lands.length]}</small>
        <h2>${nb.boss ? 'Boss battle · ' : ''}Level ${level}</h2>
        <div class="mu-route" aria-hidden="true">${Array.from({length:10}, (_, i) => `<i class="${i < (level - 1) % 10 ? 'mu-lit' : i === (level - 1) % 10 ? 'mu-now' : ''}${(i + 1) % 5 ? '' : ' mu-boss'}"></i>`).join('')}</div>
        <div class="mu-vs"><span>Your army ⚔ ${pw(nb.mine)}</span><span>Enemy ⚔ ${pw(nb.enemy)}</span></div>
        <div class="mu-vsbar"><i style="width:${share}%"></i></div>
        <p class="mu-odds">${odds(nb.mine / Math.max(1, nb.enemy))}</p>
        ${btn('fight', 'Battle', 'mu-gold mu-fight')}</div></section>
      ${tableGrid(info)}</div></div>`;
  }
  function shopRows(list, daily) {
    return list.map(([title, ico, r, currency, cost], i) => {
      const taken = daily && M().daily.deals[i], price = currency === 'coins' ? ' gold' : ' gems';
      return `<div class="mu-row">${stamp(ico)}<div class="mu-grow"><b>${title}</b><p>${loot(r)}</p></div>
        ${btn((daily ? 'deal-' : 'exchange-') + i, taken ? 'Sold' : cost ? (currency === 'coins' ? kg(cost) : cost) + price : 'Claim' + dot(true),
          'mu-gold', taken || (cost && integer(S()[currency]) < cost * (currency === 'coins' ? GOLD : 1)))}</div>`;
    }).join('');
  }
  function troopShop() {
    const list = call('gemTroops') || [];
    if (!list.length) return '';
    return `<section class="mu-card"><h3>Elite troops</h3><p>They join your army right away.</p>${list.map((t, i) =>
      `<div class="mu-row">${t.img ? `<img class="mu-unit" src="${t.img}" alt="" style="object-fit:contain;border:0">` : stamp(t.icon)}<div class="mu-grow"><b>${t.name} <span style="color:#ffd84a">${'★'.repeat(t.stars)}</span></b><p>${t.desc}</p></div>
        ${btn('troop-' + i, t.left === 0 ? 'Sold out' : t.cost + ' gems', 'mu-gold', t.left === 0 || integer(S().gems) < t.cost)}</div>`).join('')}</section>`;
  }
  function tableGrid(info) { // the four modes under Campaign; the art is a crop of each mode's own arena
    const lk = info.lock || {}, tile = (key, img, title, sub, ac, o) => `<button class="mu-wt${lk[key] ? ' lock' : ''}" data-mu="mode-${key}" style="--ac:${ac}">
      <i class="mu-wt-art" style="background-image:url(assets/ui/${img}.webp)"></i><span class="mu-wt-txt"><b>${title}</b><small>${sub}</small></span>
      ${o && o.label ? `<em>${lk[key] ? '🔒 ' : ''}${o.label}</em>` : ''}${lk[key] ? '' : dot(!!(o && o.claim))}</button>`;
    return `<div class="mu-wt-grid">` +
      tile('horn', 'mode_horn', 'War Horn', 'Ten raider waves every 8 h', '#45b7af', info.horn) +
      tile('boss', info.bossArt || 'mode_boss0', 'World Boss', (info.bossName || 'A new giant each week') + ' · 45 s', '#f08a44', info.boss) +
      tile('abyss', 'mode_abyss', 'The Abyss', '15 waves · a boon after each', '#ad80fa', info.abyss) +
      tile('endless', 'mode_endless', 'Endless Survival', 'Losses carry over · a choice every 5 waves', '#e4b85d', info.endless) + `</div>`;
  }
  function camp() {
    const info = call('modeInfo') || {};
    const card = (key, img, title, text, badge) => `<button class="mu-mode" data-mu="mode-${key}" ><i class="mu-mode-art" style="background-image:url(assets/ui/${img}.webp)"></i><div class="mu-grow"><b>${title}</b><p>${text}</p></div>${badge ? `<em>${badge}</em>` : ''}${dot(!!(info[key] && info[key].ready))}</button>`;
    return head('Between battles', 'Camp') +
      card('glory', 'glory', 'Banner March', 'A banner of rewards for every step your army power climbs.', info.glory && info.glory.label) +
      card('temple', 'temple', 'The Forge', 'Burn spare squads into heat, then forge the troop you choose.', '') +
      `<div style="margin-top:22px">${eventPage()}</div>`;
  }
  function shop() {
    return head('Quartermaster', 'Shop') + `<section class="mu-card"><h3>Daily deals</h3><p>Refresh in ${clock('day')}</p>${shopRows(offers(), true)}</section>
      ${topupPage()}
      ${troopShop()}`;
  }
  function army() {
    const list = squads();
    return head('Unit collection','Army') + `<section class="mu-card"><h3>Deployed squads</h3>${units.map(([id, label, rarity, ico]) => {
      const group = list.filter(u => u.t === id);
      return `<div class="mu-row"><img class="mu-unit" src="assets/cards/${id}.webp" alt=""><div class="mu-grow"><b>${label}</b><p>${rarity}${group.length ? ' · Highest level ' + Math.max(...group.map(u => integer(u.l))) : ''}</p></div><strong>× ${group.length}</strong></div>`;
    }).join('')}</section><section class="mu-card mu-feature">${stamp('army')}<h3>War Camp</h3><p>Inspect every squad, merge and upgrade your troops.</p>${btn('armyview','Open War Camp','mu-gold')}</section>`;
  }
  function heroes() {
    const list = call('heroList') || [];
    return head('Command council','Heroes') + `<p class="mu-hb">${call('heroBonusText') || ''}</p><div class="mu-hgrid">${list.map(h =>
      `<button class="mu-hero${h.own ? '' : ' mu-lock'}${h.eq ? ' mu-eq' : ''}" data-mu="heroes"><img src="${h.img}" alt=""><span class="mu-hlv">${h.own ? 'Lv ' + h.l : h.locked ? '🔒 Lv ' + h.unlock : 'For sale'}</span>
        ${h.eq ? '<span class="mu-heq">IN BATTLE</span>' : ''}<b>${h.name}</b><small>${h.skill}</small>
        ${h.own ? `<span class="mu-hbar"><i style="width:${Math.min(100, h.cards / h.need * 100)}%"></i><em>${h.l >= h.max ? 'MAX' : h.cards + '/' + h.need}</em></span>` : `<span class="mu-hprice">${h.price}</span>`}</button>`).join('')}</div>
      ${btn('heroes','Manage heroes','mu-gold mu-hman')}`;
  }
  function eventPage() {
    const active = weekend(new Date());
    return head('Campaign calendar','Events') + `<section class="mu-card mu-feature">${stamp('flag')}<small>Weekend event</small><h3>Rally of the Banners</h3>
      <p>Pass missions give double Battle Pass XP every Saturday and Sunday.</p><b>${active ? 'Ends' : 'Begins'} in ${clock('weekend')}</b></section>`;
  }
  const LOOT_IMG = ['assets/ui/gold.webp', 'assets/ui/gem.webp', '', 'assets/ui/heroes.webp', 'assets/ui/chest_gold.webp']; // hero cards used the wooden chest picture: 'x2' read as two chests
  const LOOT_TIP = ['gold', 'gems', '', 'hero cards', 'Epic squad, 4 stars'];
  const lootPics = r => r.map((v, k) => v && LOOT_IMG[k] ? `<span class="mu-li" title="${LOOT_TIP[k]}"><img src="${LOOT_IMG[k]}" alt="${LOOT_TIP[k]}"><b>${k === 0 ? kg(v) : k === 4 ? '★4' : (k === 3 ? '×' : '') + v}</b></span>` : '').join('');
  function passPage() { // a vertical track: free rewards on the left, premium on the right, tier number in the middle
    const p = M().pass, tier = Math.min(30, Math.floor(p.xp / 100));
    const cell = (t, lane) => { const r = passReward(t, lane), done = p[lane][t], can = tierReady(t, lane), reached = p.xp >= t * 100;
      const state = done ? 'done' : can ? 'can' : lane === 'premium' && !p.unlocked && reached ? 'prem' : 'lock';
      const label = done ? '✓ Claimed' : can ? 'Claim' : state === 'prem' ? '🔒 Premium' : 'Tier ' + t;
      return `<div class="mu-pc mu-${state}"><div class="mu-lis">${lootPics(r)}</div>${btn('tier-' + lane + '-' + t, label + (can ? dot(true) : ''), can ? 'mu-gold' : 'mu-pcb', !can)}</div>`; };
    return `<div class="mu-card"><small>Monthly season · Ends in ${clock('season')}</small><h3>Oath of the Standard</h3>
      <p>Tier ${tier} / 30 · ${tier === 30 ? 'Season complete' : p.xp % 100 + ' / 100 XP to tier ' + (tier + 1)}</p>${bar(tier === 30 ? 100 : p.xp % 100, 100, 'Tier progress')}
      <p>The pass fills only from the Pass missions below: a new set every day, ${PM_XP} XP each.</p>${p.unlocked ? '' : `<p class="mu-prem">Premium holds <b>${premSum(3)} hero cards</b>, <b>${premSum(4)} Epic squads ★4</b> and <b>${premSum(1)} gems</b>, plus gold on every tier.</p>`}${btn('unlock', p.unlocked ? 'Premium unlocked' : 'Unlock premium · 500 gems', 'mu-gold', p.unlocked || integer(S().gems) < 500)}</div>
      ${pmSection()}${claimAllBtn('pass')}<div class="mu-ptrack"><div class="mu-phead"><span>Free</span><span></span><span>Premium</span></div>${Array.from({length: 30}, (_, i) => { const t = i + 1;
        return `<div class="mu-prow${p.xp >= t * 100 ? ' mu-reached' : ''}${t === tier + 1 ? ' mu-pnext' : ''}" data-tier="${t}">${cell(t, 'free')}<b class="mu-pnum">${t}</b>${cell(t, 'premium')}</div>`; }).join('')}</div>`;
  }
  function taskRow(title, progress, goal, r, action, taken) {
    const can = !taken && progress >= goal;
    return `<div class="mu-task"><div class="mu-line"><b>${title}</b><small>${Math.min(progress,goal)} / ${goal}</small></div>
      ${bar(progress,goal,title)}<div class="mu-line"><p>${loot(r)}</p>${btn(action,taken ? 'Claimed' : 'Claim' + dot(can),'mu-gold',!can)}</div></div>`;
  }
  function pmSection() {
    const d = M().daily, done = d.pmDone || {};
    return `<section class="mu-card mu-pm"><small>Resets in ${clock('day')}</small><h3>Pass missions</h3>${passMissions().map(([id, title, goal]) => {
      const n = integer(d.counts[id]), can = pmReady([id, , goal]), taken = !!done[id];
      return `<div class="mu-task"><div class="mu-line"><b>${title}</b><small>${Math.min(n, goal)} / ${goal}</small></div>${bar(n, goal, title)}
        <div class="mu-line"><p>${PM_XP} pass XP</p>${taken ? btn('pmx-' + id, 'Claimed', 'mu-gold', true) : can ? btn('pm-' + id, 'Claim' + dot(true), 'mu-gold') : btn('pmgo-' + id, 'GO', 'mu-gold')}</div></div>`; }).join('')}</section>`;
  }
  function missionPage() {
    const d = M().daily;
    return `${claimAllBtn('missions')}<section class="mu-card"><small>Resets in ${clock('day')}</small><h3>Activity chest</h3><p>Each claimed mission earns 20 activity.</p>
      ${taskRow('Daily activity',activity(),100,scaled([100,10]),'activity',d.chest)}</section><section class="mu-card">
      ${missions.map(([id,title,goal,r]) => taskRow(title,d.counts[id],goal,scaled(r),'mission-' + id,d.missions[id])).join('')}</section>`;
  }
  function questPage() {
    return `${claimAllBtn('quests')}<div class="mu-switches">${Object.keys(quests).map(k => btn('book-' + k,k + dot(quests[k].some(questReady)),book === k ? 'mu-selected' : '',false,`aria-pressed="${book === k}"`)).join('')}</div>
      <div class="mu-card">${quests[book].map((q,i) => taskRow(q[1],questValue(q[0]),q[2],scaled(q[3]),'quest-' + i,M().quests[questKey(q)])).join('')}</div>`;
  }
  function wheelPage() {
    const d = M().daily, index = integer(d.prize) % wheelPrizes.length;
    return `<div class="mu-card mu-feature"><div class="mu-wheel-frame"><div class="mu-disc" style="transform:rotate(${-index * 60}deg)">
      ${wheelPrizes.map((r,i) => `<b style="--mu-angle:${i * 60}deg">${icon(r[0] ? 'coin' : r[1] ? 'gem' : 'flag')}${r[0] ? kg(scaled(r)[0]) : r[2] ? r[2] + ' XP' : r.find(Boolean)}</b>`).join('')}</div></div>
      <h3>${d.spin ? loot(scaled(wheelPrizes[index])) : 'One free spin'}</h3><p>${d.spin ? 'Next spin in ' + clock('day') : 'A new spin awaits each day at midnight.'}</p>
      ${btn('spin',d.spin ? 'Spin used' : 'Spin the wheel' + dot(true),'mu-gold',d.spin)}</div>`;
  }
  function settings() {
    const st = M().settings, ml = st.musicLvl == null ? 2 : st.musicLvl;
    const seg = (k, opts, cur) => `<div class="mu-seg">${opts.map(([v, l]) => btn(k + '-' + v, l, 'mu-segb' + (cur === v ? ' mu-on' : ''))).join('')}</div>`;
    return `<div class="mu-card"><div class="mu-row"><b class="mu-grow">🎵 Music</b>${seg('musiclvl', [[0, 'Off'], [1, 'Low'], [2, 'On']], ml)}</div>
      <div class="mu-row"><b class="mu-grow">🔊 Sounds</b>${seg('soundlvl', [[0, 'Off'], [1, 'On']], st.sound === false ? 0 : 1)}</div>
      <div class="mu-row"><b class="mu-grow mu-cap">vibration</b>${btn('setting-vibration', st.vibration ? 'On' : 'Off', 'mu-toggle', false, `role="switch" aria-label="vibration" aria-checked="${st.vibration}"`)}</div>
      <div class="mu-row"><b class="mu-grow mu-cap">screen shake</b>${btn('setting-shake', st.shake !== false ? 'On' : 'Off', 'mu-toggle', false, `role="switch" aria-label="screen shake" aria-checked="${st.shake !== false}"`)}</div>
      ${window.IB_GFX ? `<div class="mu-row"><b class="mu-grow">🖼 Graphics<small style="display:block;font-weight:600;font-size:11px;opacity:.6">${window.IB_GFX.set === 'auto' ? 'auto for this phone · ' : ''}${window.IB_GFX.info ? window.IB_GFX.info() : ''}</small></b>${seg('gfx', [['low', 'Low'], ['high', 'High'], ['ultra', 'Ultra']], window.IB_GFX.now)}</div>` : ''}
      ${window.IB_FPS ? `<div class="mu-row"><b class="mu-grow">📈 FPS meter</b>${seg('fpsm', [[0, 'Off'], [1, 'On']], localStorage.getItem('ib_fps') === '1' ? 1 : 0)}</div>` : ''}
      <div class="mu-row"><b class="mu-grow">Campaign save</b>${btn('reset','Reset progress','mu-danger',typeof host.onReset !== 'function')}</div><p class="mu-ver" style="text-align:center;margin-top:8px;font-size:11px;opacity:.6">Version ${(document.querySelector('meta[name="ib-build"]') || {}).content || 'dev'}</p></div>`;
  }
  function mail() {
    return `<article class="mu-card"><small>From the Quartermaster</small><h3>To our new commander</h3>
      <p>The gates of the keep are yours. Take these gems from the royal treasury and raise a banner worthy of the realm.</p>
      <div class="mu-row">${stamp('gem')}<b class="mu-grow">25 gems</b>${btn('gift',M().welcome ? 'Collected' : 'Collect gift' + dot(true),'mu-gold',M().welcome)}</div></article>`;
  }
  // Treasury: gem packs for real money (no payment provider connected yet) and gold packs bought with gems
  const GEM_PACKS = [[80, '0.99'], [450, '4.99', 'Popular'], [1000, '9.99'], [2200, '19.99'], [6000, '49.99', 'Best value']];
  function topupPage() {
    const gp = call('goldPacks') || [];
    return `<section class="mu-card"><h3>Gems</h3><p>Packs of gems for heroes, elite troops and the Battle Pass.</p><div class="mu-packs">${GEM_PACKS.map(([n, price, tag], i) =>
      `<button class="mu-pack" data-mu="gempack-${i}">${tag ? `<em>${tag}</em>` : ''}${icon('gem', true)}<b>${n.toLocaleString()}</b><span>$${price}</span></button>`).join('')}</div></section>
      <section class="mu-card"><h3>Gold</h3><p>Trade gems for gold, each pack once a day (new packs at midnight). Later in the campaign a pack buys fewer recruits, so check what it gets you today.</p>${gp.map((g, i) =>
      `<div class="mu-row">${icon('coin', true)}<b class="mu-grow">${kg(Math.round(g.gold / GOLD))} gold${g.rec ? `<small style="display:block;font-weight:600;opacity:.8">= ${g.rec} recruits at ★${g.star}</small>` : ''}</b>${btn('goldpack-' + i, M().daily.goldp[i] ? 'Sold' : g.gems + ' gems', 'mu-gold', !!M().daily.goldp[i] || integer(S().gems) < g.gems)}</div>`).join('')}</section>`;
  }
  const pages = { battle, camp, army, heroes, shop };
  const dialogs = { topup: topupPage, pass: passPage, missions: missionPage, quests: questPage, wheel: wheelPage, settings, mail };

  const find = selector => root.querySelector(selector);
  function updateClocks(now) {
    const day = now.getDate(), weekday = now.getDay();
    const ends = { day: localDate(now, 0, day + 1), season: localDate(now, 1, 1),
      weekend: localDate(now, 0, day + (weekend(now) ? (weekday === 6 ? 2 : 1) : 6 - weekday)) };
    for (const el of root.querySelectorAll('[data-mu-clock]')) {
      const left = Math.max(0, Math.ceil((ends[el.dataset.muClock] - now) / 1000));
      const days = Math.floor(left / 86400);
      el.textContent = (days ? days + 'd ' : '') + pad(Math.floor(left / 3600) % 24) + ':' + pad(Math.floor(left / 60) % 60) + ':' + pad(left % 60);
    }
  }
  function tick() {
    if (isOpen() && tab === 'battle' && !modal) { const sp = call('supplyInfo'), el = find('.mu-supply'); if (sp && el) { el.classList.toggle('mu-rdy', sp.ready); el.querySelector('b').textContent = sp.label; el.querySelector('.mu-sbar i').style.width = sp.k * 100 + '%'; } }
    if (!isOpen()) return;
    const now = new Date();
    if (dateKey(now) !== viewDay) { sync(now); render(); }
    else updateClocks(now);
  }
  function render() {
    const main = find('.mu-main'), overlay = find('.mu-overlay');
    const oldDialog = overlay.dataset.muDialog, oldTab = main.dataset.muTab;
    const oldButton = document.activeElement?.dataset.mu;
    const y = main.scrollTop, dy = find('.mu-dialog-body')?.scrollTop || 0;
    const x = find('.mu-tiers')?.scrollLeft || 0;
    viewDay = M().daily.key;
    viewSeason = M().pass.key;
    root.classList.toggle('mu-live', tab === 'battle'); document.body.classList.toggle('mu-live', tab === 'battle');
    find('.mu-top').innerHTML = header();
    find('.mu-nav').innerHTML = navigation();
    main.innerHTML = pages[tab]();
    main.dataset.muTab = tab;
    main.scrollTop = oldTab === tab ? y : 0;
    overlay.hidden = !modal;
    overlay.dataset.muDialog = modal;
    find('.mu-shell').inert = !!modal;
    overlay.innerHTML = modal ? `<section class="mu-dialog" role="dialog" aria-modal="true" aria-labelledby="mu-dialog-name">
      <header><h2 id="mu-dialog-name">${names[modal]}</h2>${btn('close','<i class="mu-x"></i>','mu-tool',false,'aria-label="Close dialog"')}</header>
      <div class="mu-dialog-body">${dialogs[modal]()}</div></section>` : '';
    if (modal && oldDialog === modal) {
      find('.mu-dialog-body').scrollTop = dy;
      if (find('.mu-tiers')) find('.mu-tiers').scrollLeft = x;
    }
    if (modal === 'pass' && oldDialog !== 'pass') { const r = find('.mu-prow .mu-can') || find('.mu-pnext'); if (r) r.closest('.mu-prow').scrollIntoView({ block: 'center' }); }
    const target = modal !== oldDialog ? (modal ? 'close' : returnFocus) : oldButton;
    if (target) find(`[data-mu="${target}"]:not(:disabled)`)?.focus({preventScroll:true});
    updateClocks(new Date());
  }
  function message(text) {
    const toast = find('.mu-toast');
    toast.textContent = text;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { toast.textContent = ''; }, 2200);
    call('toast', text);
  }
  function commit(text) {
    call('save');
    call('refreshUI');
    render();
    if (text) message(text);
  }
  function claim(store, key, r) {
    if (store[key]) return;
    store[key] = true;
    reward(r);
    commit('Collected ' + loot(r));
  }
  // CLAIM ALL: everything ready on the page in one tap, one message with the total
  function readyList(page) {
    const m = M(), p = m.pass, d = m.daily, out = [];
    if (page === 'pass') for (let t = 1; t <= 30; t++) for (const lane of ['free', 'premium']) { if (tierReady(t, lane)) out.push([p[lane], t, passReward(t, lane)]); }
    if (page === 'missions') for (const q of missions) { if (missionReady(q)) out.push([d.missions, q[0], scaled(q[3])]); }
    if (page === 'quests') for (const k in quests) for (const q of quests[k]) { if (questReady(q)) out.push([m.quests, questKey(q), scaled(q[3])]); }
    return out;
  }
  function claimAll(page) {
    const sum = [0, 0, 0, 0, 0]; let n = 0;
    for (let guard = 0; guard < 5; guard++) { // missions give XP: a pass tier or the activity chest can open on the way
      const list = readyList(page); if (page === 'missions' && chestReady()) list.push([M().daily, 'chest', scaled([100, 10])]);
      if (!list.length) break;
      for (const [store, key, r] of list) { if (store[key]) continue; store[key] = true; reward(r); r.forEach((v, i) => sum[i] += v || 0); n++; }
    }
    if (n) commit('Collected ' + n + ' rewards: ' + loot(sum));
  }
  const claimAllBtn = page => { const n = readyList(page).length + (page === 'missions' && chestReady() ? 1 : 0); return n > 1 ? btn('claimall-' + page, 'Claim all (' + n + ')' + dot(true), 'mu-gold mu-claimall') : ''; };
  function buy(daily, index) {
    const item = (daily ? offers() : exchanges)[index], d = M().daily;
    if (!item || (daily && d.deals[index])) return;
    const [, , r, currency, cost] = item;
    if (cost && integer(S()[currency]) < price(cost, currency)) return;
    if (cost) S()[currency] -= price(cost, currency);
    if (daily) d.deals[index] = true;
    reward(r);
    commit('Received ' + loot(r));
  }
  function showHeroes() {
    if (typeof window.openHeroes !== 'function') { message('Heroes are unavailable.'); return; }
    // The host owns the hero panel. Return to this tab when its existing close control is used.
    hideLobby();
    window.openHeroes();
    const panel = document.getElementById('heroModal');
    if (panel && getComputedStyle(panel).display !== 'none') {
      heroObserver = new MutationObserver(() => {
        if (getComputedStyle(panel).display === 'none') {
          showLobby();
          tab = 'heroes';
          render();
        }
      });
      heroObserver.observe(panel, {attributes:true, attributeFilter:['style','class','hidden']});
    }
  }
  function activate(e) {
    if (!isOpen()) return;
    if (e.target === find('.mu-overlay')) { modal = ''; render(); return; }
    const el = e.target.closest('button[data-mu]');
    if (!el || el.disabled || !root.contains(el)) return;
    const [action, id, num] = el.dataset.mu.split('-');
    const previousDay = viewDay, previousSeason = viewSeason;
    sync();
    if (previousDay !== M().daily.key || previousSeason !== M().pass.key) { render(); return; }
    const m = M(), d = m.daily, p = m.pass;
    switch (action) {
      case 'tab': tab = id; modal = ''; render(); break;
      case 'open': returnFocus = el.dataset.mu; modal = id; book = 'chapter'; render(); break;
      case 'close': modal = ''; render(); break;
      case 'fight': hideLobby(); call('onBattle'); break;
      case 'heroes': showHeroes(); break;
      case 'mode': if (el.classList.contains('lock')) { el.classList.remove('mu-wt-no'); void el.offsetWidth; el.classList.add('mu-wt-no'); break; } hideLobby(); call('openMode', id); break; // a locked card says why in place
      case 'supply': hideLobby(); call('openMode', 'supply'); break;
      case 'glory': hideLobby(); window.openGlory?.(true); break;
      case 'fusion': hideLobby(); window.openFusion?.(true); break;
      case 'armyview': if (typeof window.openArmy === 'function') { hideLobby(); window.openArmy(); } break;
      case 'book': book = id; render(); break;
      case 'gift': claim(m,'welcome',[0,25]); break;
      case 'musiclvl': m.settings.musicLvl = Number(id); m.settings.music = Number(id) > 0; commit(); call('applyAudio'); break;
      case 'gfx': if (window.IB_GFX && id !== window.IB_GFX.now) { commit(); window.IB_GFX.pick(id); } break;
      case 'fpsm': if (window.IB_FPS) window.IB_FPS(id === '1'); render(); break;
      case 'soundlvl': m.settings.sound = id === '1'; commit(); call('applyAudio'); break;
      case 'setting':
        m.settings[id] = !m.settings[id];
        if (id === 'vibration' && m.settings.vibration) navigator.vibrate?.(20);
        commit(); break;
      case 'reset':
        { const doReset = () => { call('onReset'); showLobby(); call('refreshUI'); }; // window.confirm is silent in the Android app
          if (window.askYes) window.askYes('Reset your army, currency and campaign progress? This cannot be undone.', doReset, 'RESET', 'RESET PROGRESS');
          else if (window.confirm('Reset your army, currency and campaign progress?')) doReset(); }
        break;
      case 'deal': case 'exchange': buy(action === 'deal', Number(id)); break;
      case 'gempack': message('Payments are not connected yet. Gem packs open when the game is on a store.'); break;
      case 'goldpack': { const g = (call('goldPacks') || [])[Number(id)]; if (!g || d.goldp[Number(id)]) break; if (integer(S().gems) < g.gems) { message('Not enough gems'); break; } d.goldp[Number(id)] = true;
        S().gems = integer(S().gems) - g.gems; S().coins = integer(S().coins) + g.gold; commit('+' + kg(Math.round(g.gold / GOLD)) + ' gold'); render(); break; }
      case 'troop': { const msg = call('buyTroop', Number(id)); render(); if (msg) message(msg); break; }
      case 'unlock':
        if (!p.unlocked && integer(S().gems) >= 500) {
          S().gems -= 500; p.unlocked = true; commit('Premium track unlocked');
        }
        break;
      case 'tier': {
        const t = Number(num);
        if (t >= 1 && t <= 30 && tierReady(t,id)) claim(p[id],t,passReward(t,id));
        break;
      }
      case 'pm': { const q = passMissions().find(row => row[0] === id);
        if (q && pmReady(q)) { d.pmDone = d.pmDone || {}; d.pmDone[id] = true; const x = PM_XP * (weekend(new Date()) ? 2 : 1); p.xp = integer(p.xp + x); commit('+' + x + ' pass XP'); }
        break; }
      case 'pmgo': modal = ''; hideLobby(); call('onBattle'); break; // GO: straight to the battle screen to fight for it
      case 'mission': {
        const q = missions.find(row => row[0] === id);
        if (q && missionReady(q)) claim(d.missions,id,scaled(q[3]));
        break;
      }
      case 'activity': if (chestReady()) claim(d,'chest',scaled([100,10])); break;
      case 'claimall': claimAll(id); break;
      case 'quest': {
        const q = quests[book][Number(id)];
        if (q && questReady(q)) claim(m.quests,questKey(q),scaled(q[3]));
        break;
      }
      case 'spin':
        if (!d.spin) {
          d.spin = true; d.prize = Math.floor(Math.random() * wheelPrizes.length);
          reward(scaled(wheelPrizes[d.prize]));
          commit('Won ' + loot(scaled(wheelPrizes[d.prize])));
          if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
            spinAnimation = find('.mu-disc').animate?.([{transform:'rotate(-720deg)'},{transform:`rotate(${-d.prize * 60}deg)`}],
              {duration:1100,easing:'cubic-bezier(.18,.7,.19,1)'});
        }
        break;
    }
  }
  function keyboard(e) {
    if (!modal || !isOpen()) return;
    if (e.key === 'Escape') { e.preventDefault(); modal = ''; render(); }
    if (e.key !== 'Tab') return;
    const targets = Array.from(find('.mu-dialog').querySelectorAll('button:enabled,[tabindex="0"]'));
    const end = e.shiftKey ? targets[0] : targets[targets.length - 1];
    if (document.activeElement === end || !find('.mu-dialog').contains(document.activeElement)) {
      e.preventDefault();
      (e.shiftKey ? targets[targets.length - 1] : targets[0]).focus();
    }
  }
  function isOpen() { return !!root && !root.hidden; }
  function hideLobby() {
    if (!root) return;
    heroObserver?.disconnect(); heroObserver = null;
    spinAnimation?.cancel(); spinAnimation = null;
    clearInterval(timer); clearTimeout(noticeTimer);
    root.hidden = true; modal = ''; document.body.classList.remove('mu-live');
    find('.mu-toast').textContent = '';
  }
  function showLobby() {
    if (!host) return;
    hideLobby(); sync();
    tab = 'battle'; root.hidden = false;
    render();
    timer = setInterval(tick, 1000);
  }
  function init(options) {
    if (!options || typeof options.getS !== 'function') throw new TypeError('Meta.init requires getS');
    host = options;
    if (!root) {
      const style = document.createElement('style');
      style.id = 'mu-style'; style.textContent = css;
      document.head.appendChild(style);
      root = document.createElement('div');
      root.id = 'mu-root'; root.hidden = true;
      root.innerHTML = '<div class="mu-shell"><header class="mu-top"></header><main class="mu-main"></main><nav class="mu-nav" aria-label="Lobby"></nav></div><div class="mu-overlay" hidden></div><div class="mu-toast" role="status"></div>';
      document.body.appendChild(root);
      root.addEventListener('click',activate);
      document.addEventListener('keydown',keyboard);
      document.addEventListener('visibilitychange',() => { if (!document.hidden) tick(); });
    }
    sync();
    if (isOpen()) render();
  }

  // econ: the lobby's reward tables, read by the balance simulator (tools/sim.js)
  // rewards ready to collect (missions, quests, pass), and a way to open one of them from the game (defeat screen: COLLECT & PREPARE)
  const readyKeys = () => host ? ['quests', 'missions', 'pass'].filter(k => { try { return ready(k); } catch (e) { return false; } }) : [];
  const openDialog = key => { showLobby(); modal = key; book = 'chapter'; render(); };
  window.Meta = { init, track, showLobby, hideLobby, isOpen, readyKeys, openDialog, econ: { passReward, scaled, missions, quests, wheelPrizes, offers, GEM_PACKS, PASS_TIERS: 30, PASS_XP: 100, PASS_GEMS: 500 } };
})();
