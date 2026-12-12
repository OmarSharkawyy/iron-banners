'use strict'; // part of the game script: the js/*.js files run in order and share one scope (see index.html)
// ---- sound: small synth (noise bursts + tones) so hits, bows, blasts and heals each sound different ----
let AC = null, MASTER = null, NOISE = null, MUSG = null, MUSRC = null;
const AUD = () => { const st = (S.meta && S.meta.settings) || {}; return { sound: st.sound !== false, music: st.musicLvl == null ? (st.music === false ? 0 : 1) : st.musicLvl }; };
function applyAudio() { // called on every change of the settings
  if (!AC) return; const a = AUD(); MASTER.gain.setTargetAtTime(a.sound ? 0.4 : 0, AC.currentTime, 0.05); musicTick(true);
  if (a.music && !MUSRC) startMusic(); renderAudioBtns();
}
let musOn = -1;
function musicTick(force) { // music plays in menus and while arranging the army; it fades out for the battle and comes back after
  if (!AC || !MUSG) return; const v = state === 'battle' ? 0 : [0, 0.1, 0.28][AUD().music];
  if (!force && v === musOn) return; musOn = v; MUSG.gain.cancelScheduledValues(AC.currentTime); MUSG.gain.setTargetAtTime(v, AC.currentTime, v ? 0.8 : 0.5);
}
function startMusic() {
  const u = sfxUrl('assets/sfx/music0.ogg'); MUSRC = 'loading';
  (u.startsWith('data:') ? Promise.resolve(Uint8Array.from(atob(u.slice(u.indexOf(',') + 1)), c => c.charCodeAt(0)).buffer) : fetch(u).then(r => r.arrayBuffer())).then(a => AC.decodeAudioData(a))
    .then(b => { const src = AC.createBufferSource(); src.buffer = b; src.loop = true; src.connect(MUSG); src.start(); MUSRC = src; }).catch(() => { MUSRC = null; });
} const lastS = {};
// recorded sounds (Kenney, CC0): key -> [variants, file prefix, volume]. Anything missing falls back to the synth below.
const SMP = { punch: [1, 'punch', 0.75], hit: [6, 'clash', 0.3], bed: [1, 'bed', 0], thunder: [1, 'thunder', 0.9], heavy: [5, 'heavy', 0.55], die: [5, 'die', 0.45], boom: [1, 'bomb', 0.6], tap: [2, 'tap', 0.45], coin: [2, 'coin', 0.55], buy: [2, 'coin', 0.45],
  merge: [1, 'merge', 0.4], win: [1, 'cheer', 0.7], horn: [1, 'bstart', 0.8], bow: [2, 'bow', 0.3], throw: [1, 'throw', 0.4], chest: [2, 'chest', 0.7] };
const SBUF = {}, sfxUrl = p => (window.__R ? window.__R(p) : p);
function loadSamples() {
  for (const k in SMP) { const [n, nm] = SMP[k]; for (let i = 0; i < n; i++) { const id = nm + i; if (SBUF[id] !== undefined) continue; SBUF[id] = null;
    const u = sfxUrl('assets/sfx/' + id + '.ogg');
    (u.startsWith('data:') ? Promise.resolve(Uint8Array.from(atob(u.slice(u.indexOf(',') + 1)), c => c.charCodeAt(0)).buffer) : fetch(u).then(r => r.arrayBuffer())).then(a => AC.decodeAudioData(a)).then(b => { SBUF[id] = b; }).catch(() => {}); } }
}
function playS(id, vol) {
  const b = SBUF[id]; if (!b) return false;
  const src = AC.createBufferSource(), g = AC.createGain(); src.buffer = b; src.playbackRate.value = 0.93 + Math.random() * 0.14; g.gain.value = vol;
  src.connect(g); g.connect(MASTER); src.start(); return { src, g };
}
let CHEER = null;
function stopCheer() { if (!CHEER || !AC) return; try { CHEER.g.gain.setTargetAtTime(0, AC.currentTime, 0.06); CHEER.src.stop(AC.currentTime + 0.35); } catch (e) {} CHEER = null; }
function acInit() {
  AC = new (window.AudioContext || window.webkitAudioContext)();
  const comp = AC.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 6; comp.connect(AC.destination);
  MASTER = AC.createGain(); MASTER.gain.value = 0.4; MASTER.connect(comp);
  MUSG = AC.createGain(); MUSG.gain.value = 0; MUSG.connect(AC.destination); setTimeout(applyAudio, 0);
  loadSamples();
  NOISE = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = NOISE.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
function sNoise(t0, dur, type, f0, f1, vol, q) { // filtered noise with a frequency sweep
  const src = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  src.buffer = NOISE; src.playbackRate.value = 0.8 + Math.random() * 0.4; f.type = type; f.Q.value = q || 1;
  f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(MASTER); src.start(t0, Math.random() * 0.5); src.stop(t0 + dur + 0.02);
}
function sTone(t0, dur, type, f0, f1, vol, att) { // pitched tone with a short attack and decay
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t0); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + (att || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(MASTER); o.start(t0); o.stop(t0 + dur + 0.02);
}
const VIB = { merge: 15, win: [40, 60, 40], lose: [80, 50, 80], thunder: 35 }; // vibration per sound event
function sfx(k) {
  const vb = VIB[k]; if (vb) buzz(vb);
  try {
    if (S.meta && S.meta.settings && S.meta.settings.sound === false) { if (!AC) { acInit(); } return; }
    const tn = now(); if (lastS[k] && tn - lastS[k] < (k === 'hit' ? 0.07 : k === 'clank' ? 0.03 : k === 'boom' ? 0.14 : 0.05)) return; lastS[k] = tn;
    if (!AC) acInit(); if (AC.state === 'suspended') AC.resume();
    const t0 = AC.currentTime, r = 0.9 + Math.random() * 0.2;
    const sm = SMP[k], pn = sm && playS(sm[1] + Math.floor(Math.random() * sm[0]), sm[2]); if (pn) { if (k === 'win') { stopCheer(); CHEER = pn; }  if (k === 'thunder') sNoise(t0, 0.12, 'highpass', 4000, 2000, 0.45); /* sharp crack on top of the recorded rumble */ return; }
    if (k === 'hit') { // steel on steel: bright noise crack + a short metallic ring
      sNoise(t0, 0.09, 'bandpass', 3200 * r, 1400, 0.5, 1.5); sTone(t0, 0.16, 'triangle', 1250 * r, 900 * r, 0.06); sTone(t0, 0.12, 'square', 2630 * r, 2500 * r, 0.012);
      sNoise(t0, 0.07, 'lowpass', 400, 120, 0.25);
    } else if (k === 'bow') { // string twang + arrow whoosh
      sTone(t0, 0.12, 'triangle', 330 * r, 150 * r, 0.12); sNoise(t0 + 0.01, 0.18, 'highpass', 5000, 1800, 0.12);
    } else if (k === 'zap') { // magic bolt: rising sparkle
      sTone(t0, 0.2, 'sine', 900 * r, 1900 * r, 0.06); sTone(t0, 0.15, 'triangle', 1800 * r, 2600 * r, 0.025); sNoise(t0, 0.15, 'highpass', 6000, 3000, 0.05);
    } else if (k === 'frost') { // icy shimmer
      sTone(t0, 0.3, 'sine', 2100 * r, 2600 * r, 0.035); sTone(t0 + 0.03, 0.25, 'sine', 3150 * r, 3300 * r, 0.025); sNoise(t0, 0.25, 'highpass', 7000, 4000, 0.08);
    } else if (k === 'throw') { // heavy whoosh
      sNoise(t0, 0.25, 'bandpass', 500, 1600, 0.22, 2);
    } else if (k === 'boom') { // blast: low thump + rumbling noise
      sTone(t0, 0.45, 'sine', 120 * r, 32, 0.55, 0.004); sNoise(t0, 0.7, 'lowpass', 2400, 90, 0.7); sNoise(t0, 0.12, 'highpass', 3000, 1200, 0.25);
    } else if (k === 'charge') { // the sea gathers: a rising swell
      sNoise(t0, 0.6, 'bandpass', 300, 1800, 0.18, 3); sTone(t0, 0.6, 'sine', 180 * r, 420 * r, 0.05, 0.3);
    } else if (k === 'lash') { // whip crack
      sNoise(t0, 0.08, 'highpass', 6000, 2500, 0.5); sNoise(t0, 0.25, 'bandpass', 1400, 500, 0.2, 2);
    } else if (k === 'splash') { // water bursting
      sNoise(t0, 0.5, 'lowpass', 3000, 300, 0.5); sNoise(t0 + 0.05, 0.35, 'bandpass', 2200, 900, 0.25, 4); sTone(t0, 0.3, 'sine', 160 * r, 60, 0.3, 0.004);
    } else if (k === 'thunder') { // lightning crack
      sNoise(t0, 0.1, 'highpass', 4000, 2000, 0.6); sNoise(t0 + 0.04, 0.9, 'lowpass', 1600, 60, 0.6); sTone(t0, 0.5, 'sawtooth', 90, 40, 0.15);
    } else if (k === 'die') { // body falls: dull thud + short grunt
      sNoise(t0, 0.18, 'lowpass', 600, 90, 0.4); sTone(t0, 0.16, 'sawtooth', 190 * r, 95 * r, 0.04);
    } else if (k === 'heal') { // soft chime arpeggio
      [523, 659, 784, 1047, 1319].forEach((f, i) => { sTone(t0 + i * 0.07, 0.6, 'sine', f, f, 0.07, 0.01); sTone(t0 + i * 0.07, 0.4, 'triangle', f * 2, f * 2, 0.015, 0.01); });
    } else if (k === 'tink') { // small heal from a medic
      sTone(t0, 0.35, 'sine', 1568 * r, 1568 * r, 0.03, 0.01); sTone(t0 + 0.06, 0.3, 'sine', 2093 * r, 2093 * r, 0.02, 0.01);
    } else if (k === 'merge') {
      [392, 523, 784].forEach((f, i) => sTone(t0 + i * 0.06, 0.35, 'triangle', f, f, 0.1, 0.005)); sNoise(t0, 0.3, 'highpass', 6000, 3000, 0.06);
    } else if (k === 'buy') { sTone(t0, 0.1, 'triangle', 880, 880, 0.08); sTone(t0 + 0.06, 0.14, 'triangle', 1320, 1320, 0.08); }
    else if (k === 'start') { // war horn
      sTone(t0, 0.7, 'sawtooth', 147, 147, 0.08, 0.08); sTone(t0, 0.7, 'sawtooth', 220, 220, 0.05, 0.08); sNoise(t0, 0.3, 'lowpass', 800, 200, 0.15);
    } else if (k === 'win') [523, 659, 784, 1047].forEach((f, i) => sTone(t0 + i * 0.12, 0.5, 'triangle', f, f, 0.1, 0.01));
    else if (k === 'lose') [392, 311, 262, 196].forEach((f, i) => sTone(t0 + i * 0.18, 0.55, 'sawtooth', f, f * 0.98, 0.05, 0.02));
    else if (k === 'tap') { sNoise(t0, 0.05, 'bandpass', 4800, 2600, 0.16, 2); sTone(t0, 0.06, 'triangle', 1500, 1150, 0.05); }   // soft UI tap (ref: short, ~4.5 kHz)
    else if (k === 'coin') { sTone(t0, 0.28, 'sine', 2637 * r, 2637 * r, 0.05, 0.002); sTone(t0 + 0.02, 0.22, 'sine', 3951 * r, 3951 * r, 0.03, 0.002); sNoise(t0, 0.04, 'highpass', 8000, 6000, 0.08); } // coin landing in the purse
    else if (k === 'horn') { sHorn(t0, 147, 0.55, 0.18); sHorn(t0 + 0.45, 220, 0.85, 0.2); sNoise(t0, 0.9, 'lowpass', 900, 200, 0.12); } // battle horn, ~1.3 s
    else if (k === 'clank') { sNoise(t0, 0.06, 'bandpass', (2400 + Math.random() * 1800), 1500, 0.05 + Math.random() * 0.06, 3); if (Math.random() < 0.4) sTone(t0, 0.1, 'triangle', 900 + Math.random() * 900, 700, 0.012); } // distant melee in the battle bed
    else sTone(t0, 0.08, 'sine', 400, 400, 0.05);
  } catch (e) {}
}
function sHorn(t0, f, dur, vol) { // brass-like: sawtooth through a lowpass that opens, slight vibrato
  const o = AC.createOscillator(), o2 = AC.createOscillator(), lp = AC.createBiquadFilter(), g = AC.createGain(), lfo = AC.createOscillator(), lg = AC.createGain();
  o.type = 'sawtooth'; o2.type = 'sawtooth'; o.frequency.value = f; o2.frequency.value = f * 1.005; lfo.frequency.value = 5.5; lg.gain.value = f * 0.01; lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
  lp.type = 'lowpass'; lp.Q.value = 2; lp.frequency.setValueAtTime(300, t0); lp.frequency.linearRampToValueAtTime(1800, t0 + 0.12); lp.frequency.linearRampToValueAtTime(900, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.06); g.gain.setValueAtTime(vol, t0 + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(MASTER); for (const x of [o, o2, lfo]) { x.start(t0); x.stop(t0 + dur + 0.05); }
}
// battle bed: the reference plays a dense, steady clash of many fights instead of loud single hits.
// A soft crowd/rumble layer fades in during battle, with distant clanks scaled by how many fighters are engaged.
let BED = null, bedT = 0;
function bedTick(dt) { // the sword-fight recording loops under the battle; louder the more squads are locked in melee
  try {
    if (!AC || !SBUF.bed0) return; const on = state === 'battle' && B && !B.over && B.result == null && AUD().sound;
    if (on && !BED) { const src = AC.createBufferSource(), g = AC.createGain(); src.buffer = SBUF.bed0; src.loop = true; g.gain.value = 0.0001; src.connect(g); g.connect(MASTER); src.start(0, Math.random() * 40); BED = { src, g }; }
    if (!BED) return;
    const n = on ? B.units.filter(u => !u.dead && u.target && !u.isHero && MELEE(u.t) && Math.hypot(u.target.x - u.x, u.target.y - u.y) < u.range + u.target.r + u.r + 12).length : 0;
    BED.g.gain.setTargetAtTime(on ? (n ? Math.min(0.55, 0.15 + n * 0.035) : 0.05) : 0.0001, AC.currentTime, on ? 0.35 : 0.3);
    if (!on) { bedT += dt; if (bedT > 1.5) { try { BED.src.stop(); } catch (e) {} BED = null; bedT = 0; } } else bedT = 0;
  } catch (e) {}
}
