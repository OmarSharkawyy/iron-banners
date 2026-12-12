'use strict'; // part of the game script: the js/*.js files run in order and share one scope (see index.html)
// ---------- soldiers (instanced, built from primitives) ----------
const COL = { skin: 0xd8a47c, steel: 0xb4bfcc, dark: 0x2a2420, wood: 0x6b4a2b, leather: 0x5c3b24, hood: 0x2e3a2a, black: 0x1e1e24, bone: 0xe8dcc4, gold: 0xe8b84a };
const TEAM = [new THREE.Color(0x3b78e6), new THREE.Color(0xc8352d)];
const legGeo = new THREE.BoxGeometry(0.13, 0.36, 0.14); legGeo.translate(0, -0.18, 0);
const G = {
  leg: legGeo, body: new THREE.CylinderGeometry(0.17, 0.23, 0.44, 7), armor: new THREE.BoxGeometry(0.31, 0.27, 0.25), head: new THREE.SphereGeometry(0.13, 8, 6),
  cap: new THREE.SphereGeometry(0.15, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), brim: new THREE.CylinderGeometry(0.21, 0.21, 0.03, 8), shaft: new THREE.CylinderGeometry(0.022, 0.022, 1.7, 5),
  tip: new THREE.ConeGeometry(0.055, 0.2, 5), flag: new THREE.BoxGeometry(0.01, 0.14, 0.2), hood: new THREE.ConeGeometry(0.19, 0.34, 7), bow: new THREE.TorusGeometry(0.32, 0.022, 4, 10, Math.PI),
  quiver: new THREE.CylinderGeometry(0.06, 0.06, 0.36, 6), ball: new THREE.SphereGeometry(0.12, 8, 6), spark: new THREE.SphereGeometry(0.045, 5, 4), pack: new THREE.BoxGeometry(0.22, 0.26, 0.12),
  helm: new THREE.SphereGeometry(0.17, 8, 6), visor: new THREE.BoxGeometry(0.2, 0.04, 0.04), plume: new THREE.BoxGeometry(0.04, 0.16, 0.22), shield: new THREE.BoxGeometry(0.4, 0.52, 0.06), emblem: new THREE.BoxGeometry(0.2, 0.3, 0.02),
  sword: new THREE.BoxGeometry(0.04, 0.46, 0.03), horn: new THREE.ConeGeometry(0.05, 0.26, 5), eye: new THREE.SphereGeometry(0.025, 4, 3), axeHead: new THREE.BoxGeometry(0.04, 0.3, 0.26), cape: new THREE.BoxGeometry(0.36, 0.5, 0.03)
};
const SHOULDER = new THREE.Vector3(0.22, 0.68, 0);
const P = (geo, color, pos, rot, extra) => Object.assign({ geo, color, pos, rot: rot || [0, 0, 0] }, extra || {});
const BASE = [P(G.leg, COL.dark, [-0.08, 0.36, 0], 0, { anim: 'legL' }), P(G.leg, COL.dark, [0.08, 0.36, 0], 0, { anim: 'legR' }), P(G.body, 'team', [0, 0.56, 0]), P(G.armor, 'armor', [0, 0.6, 0.03]), P(G.head, COL.skin, [0, 0.88, 0])];
let PARTS_EXTRA = null;
const PARTS = {
  pike: [...BASE, P(G.cap, COL.steel, [0, 0.9, 0], 0, { metal: 1 }), P(G.brim, COL.steel, [0, 0.9, 0], 0, { metal: 1 }), P(G.shaft, COL.wood, [0.24, 0.95, 0.06], 0, { anim: 'weapon' }), P(G.tip, COL.steel, [0.24, 1.88, 0.06], 0, { anim: 'weapon', metal: 1 }), P(G.flag, 'team', [0.24, 1.62, 0.17], 0, { anim: 'weapon' })],
  archer: [...BASE, P(G.hood, COL.hood, [0, 0.99, -0.02]), P(G.bow, COL.wood, [0.26, 0.64, 0.12], [0, -Math.PI / 2, -Math.PI / 2], { anim: 'weapon' }), P(G.quiver, COL.leather, [-0.12, 0.72, -0.17], [0.35, 0, 0])],
  bomber: [...BASE, P(G.cap, COL.leather, [0, 0.9, 0]), P(G.spark, 0xffd34d, [-0.06, 0.9, 0.12], 0, { glow: 1 }), P(G.spark, 0xffd34d, [0.06, 0.9, 0.12], 0, { glow: 1 }), P(G.pack, COL.leather, [0, 0.62, -0.17]), P(G.ball, COL.black, [0.26, 0.62, 0.16], 0, { anim: 'weapon' }), P(G.spark, 0xff9a2a, [0.28, 0.77, 0.16], 0, { anim: 'weapon', glow: 1 })],
  guard: [...BASE, P(G.helm, COL.steel, [0, 0.9, 0], 0, { metal: 1 }), P(G.visor, COL.black, [0, 0.9, 0.15]), P(G.plume, 'team', [0, 1.1, -0.02]), P(G.shield, COL.steel, [0.06, 0.6, 0.27], 0, { anim: 'weapon', metal: 1 }), P(G.emblem, 'team', [0.06, 0.62, 0.31], 0, { anim: 'weapon' }), P(G.sword, COL.steel, [-0.26, 0.6, 0.1], 0, { metal: 1 })],
  boss: [...BASE.map(p => p.color === 'armor' ? Object.assign({}, p, { color: 0x2b2a34 }) : p), P(G.helm, 0x2b2a34, [0, 0.9, 0], 0, { metal: 1 }), P(G.horn, COL.bone, [-0.16, 1.06, 0], [0, 0, 0.7]), P(G.horn, COL.bone, [0.16, 1.06, 0], [0, 0, -0.7]),
    P(G.eye, 0xff3a1a, [-0.05, 0.9, 0.16], 0, { glow: 1 }), P(G.eye, 0xff3a1a, [0.05, 0.9, 0.16], 0, { glow: 1 }), P(G.cape, 'team', [0, 0.6, -0.2], [0.15, 0, 0]),
    P(G.shaft, COL.wood, [0.28, 0.85, 0.08], 0, { anim: 'weapon' }), P(G.axeHead, COL.steel, [0.28, 1.55, 0.2], 0, { anim: 'weapon', metal: 1 })]
};
// heroes — one large figure each
const robe = (c) => P(new THREE.CylinderGeometry(0.17, 0.34, 0.74, 9), c, [0, 0.37, 0]);
const staff = (x) => P(new THREE.CylinderGeometry(0.025, 0.032, 1.55, 5), COL.wood, [x, 0.74, 0.08], 0, { anim: 'weapon' });
const heroCape = (c) => P(new THREE.BoxGeometry(0.44, 0.66, 0.03), c, [0, 0.5, -0.22], [0.12, 0, 0]);
PARTS.h_storm = [robe(0x2a3f8f), P(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 9), COL.gold, [0, 0.56, 0], 0, { metal: 1 }), P(G.head, COL.skin, [0, 0.86, 0]),
  P(new THREE.ConeGeometry(0.11, 0.32, 6), 0xe8e8e8, [0, 0.71, 0.08], [Math.PI, 0, 0]), P(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 12), 0x1e2c6a, [0, 0.95, 0]),
  P(new THREE.ConeGeometry(0.2, 0.6, 9), 0x1e2c6a, [0, 1.22, -0.02], [-0.18, 0, 0]), heroCape('team'), staff(0.3),
  P(new THREE.SphereGeometry(0.11, 10, 8), 0x8fe0ff, [0.3, 1.55, 0.08], 0, { anim: 'weapon', glow: 1 })];
PARTS.h_dawn = [robe(0xece4cc), P(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 9), COL.gold, [0, 0.56, 0], 0, { metal: 1 }), P(G.head, COL.skin, [0, 0.86, 0]),
  P(new THREE.SphereGeometry(0.145, 8, 6), 0x6a3a1a, [0, 0.9, -0.04]), P(new THREE.TorusGeometry(0.17, 0.022, 6, 22), 0xffe08a, [0, 1.13, 0], [Math.PI / 2, 0, 0], { glow: 1 }),
  heroCape(0xd8b25a), staff(0.28), P(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 14), 0xfff0a0, [0.28, 1.55, 0.08], [Math.PI / 2, 0, 0], { anim: 'weapon', glow: 1 })];
PARTS.h_warden = [P(G.leg, COL.dark, [-0.09, 0.36, 0], 0, { anim: 'legL' }), P(G.leg, COL.dark, [0.09, 0.36, 0], 0, { anim: 'legR' }),
  P(new THREE.CylinderGeometry(0.2, 0.25, 0.46, 8), 0x4a5260, [0, 0.57, 0], 0, { metal: 1 }), P(new THREE.BoxGeometry(0.36, 0.3, 0.28), 0x9aa6b6, [0, 0.62, 0.03], 0, { metal: 1 }),
  P(new THREE.SphereGeometry(0.12, 8, 6), 0x9aa6b6, [-0.24, 0.76, 0], 0, { metal: 1 }), P(new THREE.SphereGeometry(0.12, 8, 6), 0x9aa6b6, [0.24, 0.76, 0], 0, { metal: 1 }),
  P(G.head, COL.skin, [0, 0.9, 0]), P(G.helm, 0x9aa6b6, [0, 0.93, 0], 0, { metal: 1 }), P(G.visor, COL.black, [0, 0.93, 0.15]), P(new THREE.BoxGeometry(0.04, 0.16, 0.34), COL.gold, [0, 1.13, -0.02]),
  heroCape('team'), P(new THREE.BoxGeometry(0.5, 0.68, 0.07), 0xb9c3cf, [0.08, 0.58, 0.3], 0, { anim: 'weapon', metal: 1 }), P(new THREE.BoxGeometry(0.26, 0.4, 0.02), 'team', [0.08, 0.6, 0.345], 0, { anim: 'weapon' }),
  P(new THREE.BoxGeometry(0.05, 0.6, 0.035), COL.steel, [-0.3, 0.62, 0.1], 0, { metal: 1 })];
PARTS.h_ember = [robe(0x4a1218), P(new THREE.CylinderGeometry(0.35, 0.35, 0.04, 9), 0xff7a2a, [0, 0.03, 0], 0, { glow: 1 }), P(G.head, 0xe0c0a8, [0, 0.86, 0]),
  P(new THREE.ConeGeometry(0.23, 0.46, 8), 0x2a0a0e, [0, 1.02, -0.03]), P(G.eye, 0xffa040, [-0.05, 0.87, 0.12], 0, { glow: 1 }), P(G.eye, 0xffa040, [0.05, 0.87, 0.12], 0, { glow: 1 }),
  heroCape(0x2a0a0e), P(new THREE.SphereGeometry(0.13, 10, 8), 0xff7a2a, [0.3, 0.7, 0.2], 0, { anim: 'weapon', glow: 1 }), P(new THREE.SphereGeometry(0.07, 8, 6), 0xffe0a0, [0.3, 0.7, 0.2], 0, { anim: 'weapon', glow: 1 })];
PARTS.h_tide = [robe(0x0e3a4a), P(new THREE.CylinderGeometry(0.35, 0.35, 0.04, 9), 0x4fd8ff, [0, 0.03, 0], 0, { glow: 1 }), P(G.head, 0x9fd8e0, [0, 0.86, 0]),
  P(new THREE.ConeGeometry(0.23, 0.46, 8), 0x0a2230, [0, 1.02, -0.03]), P(G.eye, 0x9ff0ff, [-0.05, 0.87, 0.12], 0, { glow: 1 }), P(G.eye, 0x9ff0ff, [0.05, 0.87, 0.12], 0, { glow: 1 }),
  heroCape(0x0a2230), P(new THREE.SphereGeometry(0.13, 10, 8), 0x4fd8ff, [0.3, 0.7, 0.2], 0, { anim: 'weapon', glow: 1 }), P(new THREE.SphereGeometry(0.07, 8, 6), 0xdff8ff, [0.3, 0.7, 0.2], 0, { anim: 'weapon', glow: 1 })];
// Stone Golem (epic) — one big construct: stone legs, boulder torso, slab arms with fists, glowing eyes and a team-coloured rune
const ROCK = 0x7d776c, ROCK_D = 0x5a554d;
const gLeg = new THREE.BoxGeometry(0.2, 0.36, 0.22); gLeg.translate(0, -0.18, 0);
const gArm = new THREE.BoxGeometry(0.16, 0.46, 0.18); gArm.translate(0, -0.2, 0);
PARTS.golem = [P(gLeg, ROCK_D, [-0.14, 0.38, 0], 0, { anim: 'legL' }), P(gLeg, ROCK_D, [0.14, 0.38, 0], 0, { anim: 'legR' }),
  P(new THREE.DodecahedronGeometry(0.34, 0), ROCK, [0, 0.66, 0], [0.3, 0.4, 0]), P(new THREE.BoxGeometry(0.22, 0.17, 0.2), ROCK_D, [0, 0.98, 0.06]),
  P(G.eye, 0x7dffe6, [-0.055, 1.0, 0.165], 0, { glow: 1 }), P(G.eye, 0x7dffe6, [0.055, 1.0, 0.165], 0, { glow: 1 }),
  P(new THREE.BoxGeometry(0.15, 0.15, 0.03), 'team', [0, 0.7, 0.32], [0, 0, Math.PI / 4]), P(new THREE.BoxGeometry(0.06, 0.06, 0.035), 0x7dffe6, [0, 0.7, 0.335], [0, 0, Math.PI / 4], { glow: 1 }),
  P(new THREE.DodecahedronGeometry(0.15, 0), ROCK, [-0.36, 0.86, 0]), P(new THREE.DodecahedronGeometry(0.15, 0), ROCK, [0.36, 0.86, 0]),
  P(gArm, ROCK_D, [-0.4, 0.8, 0.04], [0.15, 0, 0.12], { anim: 'weapon' }), P(gArm, ROCK_D, [0.4, 0.8, 0.04], [0.15, 0, -0.12], { anim: 'weapon' }),
  P(new THREE.DodecahedronGeometry(0.13, 0), ROCK, [-0.44, 0.36, 0.1], 0, { anim: 'weapon' }), P(new THREE.DodecahedronGeometry(0.13, 0), ROCK, [0.44, 0.36, 0.1], 0, { anim: 'weapon' }),
  P(new THREE.BoxGeometry(0.2, 0.05, 0.16), 0x4f7a3a, [-0.12, 0.97, -0.08], [0.2, 0.3, 0.1]), P(new THREE.BoxGeometry(0.16, 0.05, 0.14), 0x4f7a3a, [0.3, 0.95, -0.05], [0.1, -0.4, -0.3])];
for (const k of ['storm', 'dawn', 'warden', 'tide', 'ember']) { SQ['h_' + k] = 1; TSCALE['h_' + k] = 3.3; }
const hLeg = new THREE.BoxGeometry(0.08, 0.5, 0.09); hLeg.translate(0, -0.25, 0);
const HORSE = 0x4a3020;
PARTS_EXTRA = () => ({
  cavalry: [P(hLeg, HORSE, [-0.1, 0.5, 0.27], 0, { anim: 'legL' }), P(hLeg, HORSE, [0.1, 0.5, 0.27], 0, { anim: 'legR' }), P(hLeg, HORSE, [-0.1, 0.5, -0.27], 0, { anim: 'legR' }), P(hLeg, HORSE, [0.1, 0.5, -0.27], 0, { anim: 'legL' }),
    P(new THREE.BoxGeometry(0.3, 0.3, 0.78), HORSE, [0, 0.62, 0]), P(new THREE.BoxGeometry(0.15, 0.36, 0.17), HORSE, [0, 0.86, 0.36], [-0.5, 0, 0]), P(new THREE.BoxGeometry(0.14, 0.14, 0.3), HORSE, [0, 1.0, 0.5]),
    P(new THREE.BoxGeometry(0.34, 0.06, 0.38), 'team', [0, 0.79, -0.02]), P(G.body, 'team', [0, 1.0, -0.02]), P(G.armor, 'armor', [0, 1.04, 0.01]), P(G.head, COL.skin, [0, 1.3, -0.02]), P(G.helm, COL.steel, [0, 1.33, -0.02], 0, { metal: 1 }),
    P(G.shaft, COL.wood, [0.22, 1.05, 0.35], [1.35, 0, 0], { anim: 'weapon' }), P(G.flag, 'team', [0.22, 1.12, 0.9], [1.35, 0, 0], { anim: 'weapon' })],
  medic: [...BASE, P(G.hood, 0xe6dfcc, [0, 0.99, -0.02]), P(new THREE.BoxGeometry(0.06, 0.2, 0.02), 0xc8352d, [0, 0.62, 0.17]), P(new THREE.BoxGeometry(0.18, 0.06, 0.02), 0xc8352d, [0, 0.64, 0.17]),
    P(new THREE.CylinderGeometry(0.02, 0.025, 1.1, 5), COL.wood, [0.24, 0.6, 0.08], 0, { anim: 'weapon' }), P(G.spark, 0x9cff8a, [0.24, 1.17, 0.08], 0, { anim: 'weapon', glow: 1 })],
  xbow: [...BASE, P(G.cap, COL.leather, [0, 0.9, 0]), P(new THREE.BoxGeometry(0.05, 0.05, 0.42), COL.wood, [0.2, 0.66, 0.18], 0, { anim: 'weapon' }), P(new THREE.BoxGeometry(0.44, 0.03, 0.04), COL.steel, [0.2, 0.66, 0.36], 0, { anim: 'weapon', metal: 1 }),
    P(G.quiver, COL.leather, [-0.12, 0.72, -0.17], [0.35, 0, 0]), P(G.cape, 'team', [0, 0.6, -0.17], [0.12, 0, 0])],
  frost: [P(new THREE.CylinderGeometry(0.17, 0.32, 0.74, 9), 0xd6e6f2, [0, 0.37, 0]), P(G.body, 'team', [0, 0.62, 0]), P(G.head, COL.skin, [0, 0.88, 0]), P(G.hood, 0x6fa8d8, [0, 1.0, -0.02]),
    P(new THREE.CylinderGeometry(0.022, 0.03, 1.4, 5), 0xa8c8e0, [0.24, 0.7, 0.08], 0, { anim: 'weapon' }), P(new THREE.OctahedronGeometry(0.09), 0x9fe8ff, [0.24, 1.44, 0.08], 0, { anim: 'weapon', glow: 1 })]
});
const CAP = { pike: 900, archer: 900, bomber: 600, guard: 400, golem: 100, boss: 4, cavalry: 400, medic: 400, xbow: 600, frost: 400, h_storm: 2, h_dawn: 2, h_warden: 2, h_tide: 2, h_ember: 2 };
Object.assign(PARTS, PARTS_EXTRA());
const inst = {};
const _q2 = new THREE.Quaternion(), _xAx = new THREE.Vector3(1, 0, 0), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color(), _p = new THREE.Vector3(), _np = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _fw = new THREE.Vector3(0, 0, 1);
function partMaterial(pt) {
  if (pt.glow) return new THREE.MeshBasicMaterial({ color: pt.color });
  const dyn = pt.color === 'team' || pt.color === 'armor';
  return stdMat(dyn ? 0xffffff : pt.color, pt.metal ? { metalness: 0.55, roughness: 0.45 } : {});
}
for (const t in PARTS) {
  inst[t] = PARTS[t].map(pt => {
    const im = new THREE.InstancedMesh(pt.geo, partMaterial(pt), CAP[t]);
    im.castShadow = !pt.glow && !LITE; im.count = 0; im.frustumCulled = false;
    if (pt.color === 'team' || pt.color === 'armor') im.setColorAt(0, _c.set(0xffffff));
    scene.add(im);
    pt.local = new THREE.Matrix4().compose(new THREE.Vector3(...pt.pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...pt.rot)), new THREE.Vector3(1, 1, 1));
    return im;
  });
}
const FORM = {};
for (const n of [1, 4, 6, 9]) {
  const cols = n === 4 ? 2 : Math.min(3, n), rows = Math.ceil(n / cols), sp = n === 4 ? 0.95 : 0.82, a = [];
  for (let i = 0; i < n; i++) { const r = Math.floor(i / cols), c = i % cols, inRow = Math.min(cols, n - r * cols); a.push([(c - (inRow - 1) / 2) * sp, ((rows - 1) / 2 - r) * sp]); }
  FORM[n] = a;
}
// collect soldiers for this frame
// on-screen body size: on a phone the soldiers read too small, so foot squads draw fewer, bigger men (6 pikemen or archers
// instead of 9: looks only, the squad's numbers are unchanged) and grow only a little with level (merges still show in the badge)
const BODY = { pike: 0.84, archer: 0.84, bomber: 0.84, xbow: 0.84, guard: 0.76, medic: 0.74, frost: 0.74, cavalry: 0.64, golem: 0.62, boss: 0.675 };
const bodyScale = t => t.startsWith('h_') ? 0.74 : BODY[t] || 0.6;
const lvlGrow = (t, l) => t.startsWith('h_') || t === 'boss' || t.startsWith('wb_') ? 1 : 1 + (Math.min(l, 8) - 1) * (t === 'cavalry' ? 0.01 : 0.02);
const DSQ = t => t === 'pike' || t === 'archer' ? 6 : SQ[t]; // figures drawn per squad
const PREP_S = 1.15; // squads read a little bigger while arranging
const soldiers = []; // {t, team, l, X, Z, yaw, walk, lunge, hit, scale}
function pushSquad(t, l, team, X, Z, yaw, o) {
  const n = DSQ(t), form = FORM[n], alive = o.frac == null ? n : Math.max(1, Math.ceil(n * Math.max(0, o.frac)));
  const cy = Math.cos(yaw), sy = Math.sin(yaw), sc = TSCALE[t] * lvlGrow(t, l) * (o.s || 1) * bodyScale(t);
  for (let i = 0; i < alive; i++) {
    const [fx, fz] = form[i], jx = Math.sin(i * 12.9) * 0.08, jz = Math.cos(i * 7.3) * 0.08;
    const lx = (fx * (t === 'guard' ? 1.1 : 1) + jx) * FSP, lz = (fz + jz) * FSP;
    soldiers.push({ t, l, team, X: X + lx * cy + lz * sy, Z: Z - lx * sy + lz * cy, yaw: yaw + Math.sin(i * 3.1) * 0.12, walk: (o.walk || 0) + i * 0.9, lunge: o.lunge || 0, hit: o.hit || 0, sc, Y: o.Y || 0, mv: o.walk ? 1 : 0, hu: o.hu || null });
  }
}
// ---------- painted unit sprites (assets/units/<type>_<blue|red>.png); fall back to the 3D models when missing ----------
const SPR_SIZE = { pike: 2.5, archer: 2.5, bomber: 2.5, guard: 2.7, golem: 5.2, cavalry: 3.6, medic: 2.5, xbow: 2.5, frost: 2.6, boss: 7.8, h_storm: 5, h_dawn: 5, h_warden: 5, h_tide: 5, h_ember: 5 };
const SPR = {}, sprLoader = new THREE.TextureLoader();
const sprGeo = new THREE.PlaneGeometry(1, 1); sprGeo.translate(0, 0.5, 0); sprGeo.rotateX(-THREE.MathUtils.degToRad(60)); // faces the fixed 60deg camera
// contact shadow under every unit and hero on every map, so feet sit on the ground (the cast shadow alone is faint under a high sun / moon)
const blobTex = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.45, 'rgba(0,0,0,.8)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
let FOOT_Y = 0; // height of the ground the units stand on (set per map)
const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, color: 0x000000, transparent: true, opacity: 0.52, depthWrite: false }), 2400);
blobs.count = 0; blobs.frustumCulled = false; blobs.renderOrder = 2; scene.add(blobs);
const ANIM_TYPES = ['pike', 'archer', 'bomber', 'guard', 'golem', 'xbow', 'cavalry', 'medic', 'frost', 'h_dawn', 'h_storm', 'h_tide', 'h_ember', 'h_warden', 'boss']; // these use 3D models; their old painted sprites are not loaded
const WB_SKINS = ['wb_yeti']; // World Boss giants (tools/bake_gltf.py): loaded only when one fights, drawn over the Warlord's body
const ANIM_WAIT = new Set(ANIM_TYPES); // types whose model is still loading: drawn as nothing rather than a placeholder
for (const t in SPR_SIZE) for (const team of [0, 1]) {
  const hero = t.startsWith('h_'); if ((t === 'boss' && !team) || (hero && team) || ANIM_TYPES.includes(t)) continue;
  const key = t + '_' + team, file = hero ? t : (t === 'boss' ? 'warlord' : t) + '_' + (team ? 'red' : 'blue');
  sprLoader.load('assets/units/' + file + '.png', tex => {
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const im = new THREE.InstancedMesh(sprGeo, new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide }), CAP[t] || 100);
    im.count = 0; im.frustumCulled = false; im.setColorAt(0, _c.set(0xffffff)); scene.add(im); SPR[key] = im;
  }, undefined, () => {});
}
const HEAVY = t => t === 'golem' || t === 'boss';
// heroes with a real baked attack (Blender, Quaternius UAL clip, 12 poses): played straight through at this length, the shot leaves the hand at 'release'
const HERO_CLIP = { h_storm: { dur: 0.8, release: 0.32 }, // Sword_Attack: wind-up, low sweeping strike, recovery
  h_ember: { dur: 0.8, release: 0.27 }, h_tide: { dur: 0.9, release: 0.71, rand: 1, segs: [[0, 10, 0.5], [0, 10, 0.5], [0, 10, 0.5]] } /* Spell_Simple_Enter cast, then Sword_Regular_C as an overhead water slam */, h_dawn: { dur: 0.8, release: 0.32 } /* Sword_Attack, the same strike as Stormcaller */, h_warden: { dur: 0.8, release: 0.12, dur2: 1.6, hits: [0.16, 0.32, 0.64], segs: [[0, 25, 0.16]] } /* Shield_Dash, then the whole Sword_Regular_Combo (idle, three blows, back to idle) as one 1.6 s turn: three hits, at the three contacts */ /* he alternates Shield_Dash (attack: the shield is furthest out 12% in) with the next blow of Sword_Regular_Combo (attack2: three blows, poses [from, to, where the blade lands]) */ };
// the next blow is picked one blow ahead (u.na), so the wind-up timing below already knows it; Tide picks hers at random
const willAlt = u => { const HC = HERO_CLIP[u.t]; if (u.na == null) u.na = HC && HC.rand ? Math.random() < 0.5 : !u.alt; return u.na; };
const nextBlow = u => { const HC = HERO_CLIP[u.t]; u.alt = willAlt(u); u.na = null; if (u.alt) u.seg = ((u.seg == null ? -1 : u.seg) + 1) % (HC && HC.segs ? HC.segs.length : 1); }; // shield, sword blow 1, shield, sword blow 2, ... // Punch_Cross (standing pose added at both ends): guard up, drive the rear hand out, back
// how far each model's walk cycle carries it, in model units (measured from the baked clips: how fast a planted foot slides back, times the frames)
// the old rule assumed 1.0 for every model: the Warlord's legs cycled 44% faster than he moved, so he skated
const STRIDE = { boss: 1.44, golem: 1.29, h_storm: 1.44, h_dawn: 1.24, h_ember: 1.26, h_tide: 1.26, h_warden: 1.24 }; // the Warden walks Walk_Loop like Dawn
// the heroes' baked attack clip is one stiff pose, both arms held out: instead the throwing arm alone is layered over
// whatever the body is doing (idle or walking), and its weight follows a throw: draw back, snap forward past the pose, settle, lower
const ATK_W = t => t <= 0 || t >= 1 ? 0 : t < 0.3 ? -0.22 * Math.sin(t / 0.3 * Math.PI / 2) ** 2 : t < 0.42 ? -0.22 + 1.34 * ((t - 0.3) / 0.12) ** 1.5
  : t < 0.55 ? 1.12 - 0.12 * (t - 0.42) / 0.13 : (x => 1 - x * x * (3 - 2 * x))((t - 0.55) / 0.45);
const SLAM_T = 0.4 / 2.2; // a heavy clip reaches contact this long after it starts
const SWING_HIT = 0.6; // the attack clip runs while lunge falls 1 -> 0; the weapon lands about 40% into it
function swingContact(u, s, tg) { // one soldier's blow connects: spark between him and the target, and the matching sound
  const gx = s.x * 20 + 270, gy = s.z * 20 + 600, k = 0.65, x = gx + (tg.x - gx) * k, y = gy + (tg.y - gy) * k, big = isBig(tg);
  hitSpark(x, y, 0xfff0b0, u.t === 'golem' || u.t === 'boss' ? 1.8 : big ? 1.1 : 0.7); if (u.t === 'golem' || u.t === 'boss' || Math.random() < 0.5) burst(x, y, [0xfff0b0, 0xffffff, 0xffb84a], u.t === 'golem' ? 10 : 4, 4, 0.4);
  sfx(u.t === 'golem' || u.t === 'boss' ? 'punch' : big ? 'heavy' : 'hit');
}
function pushSquadDyn(u, dt) {
  const t = u.t, n = DSQ(t), form = FORM[n], X = toX(u.x), Z = toZ(u.y), sc = TSCALE[t] * lvlGrow(t, u.l) * bodyScale(t);
  const fy = u.fyaw == null ? u.yaw : u.fyaw, cy = Math.cos(fy), sy = Math.sin(fy);
  if (!u.sol) u.sol = form.map(f => { const lx = f[0] * FSP, lz = f[1] * FSP; return { x: X + lx * cy + lz * sy, z: Z - lx * sy + lz * cy, ph: Math.random() * 6.3, k: 3.6 + Math.random() * 3,
    jx: (Math.random() - .5) * 0.5, jz: (Math.random() - .5) * 0.5, yaw: u.yaw, lg: 0, lgD: -1, dead: 0, side: Math.random() < .5 ? -1 : 1 }; });
  const alive = u.dead ? 0 : Math.max(1, Math.ceil(n * Math.max(0, u.hp / u.maxhp)));
  const tg = u.target, near = u.lunge > 0 || (tg && !tg.dead && Math.hypot(tg.x - u.x, tg.y - u.y) < u.range + tg.r + u.r + 10);
  u.fT = near ? 0.9 : Math.max(0, (u.fT || 0) - dt); // stays 'in the fight' a moment after a foe falls: no flicker between ranks and melee
  const fighting = u.fT > 0, spread = 1 + (u.fSp = (u.fSp || 0) + ((fighting ? 0.15 : 0) - (u.fSp || 0)) * Math.min(1, dt * 2)); // ranks loosen a little, smoothly
  const HC = HERO_CLIP[u.t], rel = HC ? (HC.segs && willAlt(u) ? HC.segs[((u.seg == null ? -1 : u.seg) + 1) % HC.segs.length][2] * (HC.dur2 || HC.dur) : HC.release * HC.dur) : 0.17; // the next blow's release: with two attacks, the one that comes next
  if (u.isHero && u.range >= 60 && near && u.timer > 0 && u.timer < rel && !u._pre && !(u.lunge > 0)) { u._pre = 1; if (HC && HC.segs) nextBlow(u); for (const s of u.sol) if (!s.dead) s.lgD = 0; } // anticipation: the wind-up starts before the shot, so it leaves his hand at the clip's release
  const rose = u.lunge > (u._pl || 0) + 0.01; u._pl = u.lunge; // a new blow: lunge jumps back up (the old test, lunge > 0.9, missed blows when a slow frame came after the hit)
  if (rose) { if (u._pre) u._pre = 0; else { if (HC && HC.segs) nextBlow(u); for (const s of u.sol) if (!s.dead) s.lgD = n === 1 ? 0 : Math.random() * (MELEE(u.t) ? 0.35 : 0.06); /* archers loose together with the arrow and its sound */ } }
  let any = false;
  u.sol.forEach((s, i) => {
    if (i >= alive && !s.dead) s.dead = 0.0001;
    if (s.dead) { s.dead += dt; if (s.dead > 1.4) return; any = true; soldiers.push({ sk: u.skin, t, l: u.l, team: u.team, X: s.x, Z: s.z, yaw: s.yaw, walk: s.ph, lunge: 0, hit: 0, sc, Y: 0, fall: Math.min(1, s.dead * 2.4), side: s.side }); return; }
    any = true;
    const solo = n === 1, f = form[i], bt = B.time, wob = fighting && !solo ? Math.sin(bt * 3 + i * 1.7) * 0.18 : 0;
    // every soldier moves on his own: a little sway in the ranks on the march, and in a melee the ranks loosen into a brawl,
    // each man stepping in to strike and back out on his own beat (looks only: the squad's position and the fight's numbers are unchanged)
    let ex = 0, ez = 0;
    if (solo && fighting && (t === 'boss' || t === 'golem') && tg && !tg.dead) { // a heavy brute: steps into every blow and rocks his weight from foot to foot
      const gx = toX(tg.x) - X, gz = toZ(tg.y) - Z, gl = Math.hypot(gx, gz) || 1, step = (Math.sin(Math.min(1, s.lg) * Math.PI) * 0.7 + 0.15) * FSP, rock = Math.sin(bt * 1.3 + s.ph) * 0.35 * FSP;
      ex += gx / gl * step - gz / gl * rock; ez += gz / gl * step + gx / gl * rock;
    }
    if (!solo) {
      if (fighting && MELEE(t)) {
        const press = (0.5 + 0.5 * Math.sin(bt * 1.9 + s.ph * 2)) * 0.45 + s.lg * 0.35; // step in, step back; the swing carries him further
        if (tg && !tg.dead) { const gx = toX(tg.x) - X, gz = toZ(tg.y) - Z, gl = Math.hypot(gx, gz) || 1; ex += gx / gl * press * FSP; ez += gz / gl * press * FSP; }
        ex += Math.sin(bt * 0.6 + s.ph * 3) * 0.25 * FSP; ez += Math.cos(bt * 0.5 + s.ph * 5) * 0.2 * FSP; // slow drift: men find their own gap
      } else if (fighting) { ex += Math.sin(bt * 0.8 + s.ph * 3) * 0.1 * FSP; ez += Math.cos(bt * 0.7 + s.ph * 2) * 0.08 * FSP; } // shooters shift their feet
      else if (u.marching) { ex += Math.sin(bt * 2.2 + s.ph) * 0.1 * FSP; ez += Math.sin(bt * 1.5 + s.ph * 1.7) * 0.12 * FSP; } // no rigid block on the march
    }
    const lx = (f[0] * spread * (fighting && MELEE(t) ? 1.12 : 1) + s.jx) * FSPX + wob, lz = (f[1] * spread + s.jz) * FSP;
    const tx = X + lx * cy + lz * sy + ex, tz = Z - lx * sy + lz * cy + ez, ox = s.x, oz = s.z, a = Math.min(1, dt * s.k);
    s.x += (tx - s.x) * a; s.z += (tz - s.z) * a;
    const mvd = Math.hypot(s.x - ox, s.z - oz); s.spd = (s.spd || 0) + (mvd / Math.max(dt, 1e-4) - (s.spd || 0)) * Math.min(1, dt * 8);
    s.mv = s.spd > (s.mv ? 0.3 : 0.55) ? 1 : 0; // a little hysteresis: no flicker between idle and walk
    s.ph += STRIDE[t] ? mvd * 6.283 / (STRIDE[t] * sc / TSCALE[t] * 1.5 * (ANIM_SIZE[t] || 1)) : mvd * 4.2 / (ANIM_SIZE[t] || 1); // one walk cycle per stride the model really takes: planted feet stay planted
    // face: the way the squad marches, else the foe he fights, else the squad's heading; turning speed is capped
    let sw = u.yaw;
    if (u.marching) sw = Math.atan2(u.vx, u.vy); else if (fighting && tg && !tg.dead) sw = Math.atan2(toX(tg.x) - s.x, toZ(tg.y) - s.z);
    let dy2 = sw - s.yaw; while (dy2 > Math.PI) dy2 -= 2 * Math.PI; while (dy2 < -Math.PI) dy2 += 2 * Math.PI; const sTurn = solo ? turnRate(u) * 1.2 : 4; s.yaw += Math.max(-dt * sTurn, Math.min(dt * sTurn, dy2 * Math.min(1, dt * 6)));
    if (s.lgD >= 0) { s.lgD -= dt; if (s.lgD < 0) s.lg = 1; }
    s.lg = Math.max(0, s.lg - dt * (HEAVY(t) ? 2.2 : HERO_CLIP[t] ? 1 / (u.alt && HERO_CLIP[t].dur2 || HERO_CLIP[t].dur) : u.isHero && u.range >= 60 ? 2.4 : 4)); // timing: a golem or Warlord takes almost twice as long over a blow
    if ((s.plg || 0) > SWING_HIT && s.lg <= SWING_HIT && tg && !tg.dead && MELEE(t) && !TYPES[t].splash) swingContact(u, s, tg);
    if ((s.plg || 0) > SWING_HIT && s.lg <= SWING_HIT && HEAVY(t)) s.sq = 1; s.sq = Math.max(0, (s.sq || 0) - dt * 5);
    s.plg = s.lg;
    if (u.isHero) { u.fx = s.x; u.fz = s.z; u.fyaw = s.yaw; }
    const cast = u.castT != null && B ? Math.max(0, 1 - (B.time - u.castT) / 0.32) : 0;
    soldiers.push({ sk: u.skin, hu: u.isHero ? u : null, alt: !!u.alt, seg: u.seg | 0, ap: u.isHero && u.range >= 60 && !HERO_CLIP[t] && s.lg > 0 ? 1 - s.lg : -1, atk: u.isHero && !HERO_CLIP[t] && s.lg > 0 ? ATK_W(1 - s.lg) : 0, sq: s.sq, cast, t, l: u.l, team: u.team, X: s.x, Z: s.z, yaw: s.yaw, walk: s.ph, lunge: s.lg, hit: u.hit, sc, Y: 0, mv: s.mv, wet: Math.min(1, (u.wetT || 0) / 0.6) });
  });
  if (!any) u.solDone = true;
}
// ---------- rigged 3D soldiers baked in Blender (assets/models/<type>.json): per-frame instanced meshes per team ----------
const ANIM_SIZE = { wb_yeti: 6.3, golem: 1.9, cavalry: 1.15, medic: 1.3, frost: 1.3, h_dawn: 1.8, h_storm: 1.8, h_tide: 1.8, h_ember: 1.8, h_warden: 1.8, boss: 4.2 };
const ANIM_LIFT = { boss: 1.45 }; // dark textures read better a bit brighter // rigged meshes are normalised to soldier height; big units scale up
const ANIM_HAND = {}, ANIM_MASK = {}, ANIM_ARM = {}, ANIM_HANDL = {}, ANIM_ARML = {}; // t -> index of a hand vertex in the expanded frames
const ANIM = {}; // t -> { idle:[[blueIM, redIM]...], walk, attack, death, n }
const ANIM_TEAM = [new THREE.Color(0x2f6ae0), new THREE.Color(0xd0352c)];
const PAINT_UNITS = /paint/.test(location.hash); // projection test: off until the art lines up with the models
const animTexLoader = new THREE.TextureLoader();
function smoothNormals(pos, ix) { // area-weighted normals shared by every vertex at the same spot: hides the low-poly facets (ix: the triangle list of an indexed mesh)
  const acc = new Map(), n = new Float32Array(pos.length), key = i => Math.round(pos[i] * 200) + ',' + Math.round(pos[i + 1] * 200) + ',' + Math.round(pos[i + 2] * 200);
  const nt = ix ? ix.length / 3 : pos.length / 9, V = (t, c) => (ix ? ix[t * 3 + c] : t * 3 + c) * 3;
  for (let t = 0; t < nt; t++) {
    const i0 = V(t, 0), i1 = V(t, 1), i2 = V(t, 2);
    const ax = pos[i1] - pos[i0], ay = pos[i1 + 1] - pos[i0 + 1], az = pos[i1 + 2] - pos[i0 + 2], bx = pos[i2] - pos[i0], by = pos[i2 + 1] - pos[i0 + 1], bz = pos[i2 + 2] - pos[i0 + 2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    for (const i of [i0, i1, i2]) { const k = key(i), a = acc.get(k); if (a) { a[0] += cx; a[1] += cy; a[2] += cz; } else acc.set(k, [cx, cy, cz]); }
  }
  for (let i = 0; i < pos.length; i += 3) { const a = acc.get(key(i)); if (!a) continue; const l = Math.hypot(a[0], a[1], a[2]) || 1; n[i] = a[0] / l; n[i + 1] = a[1] / l; n[i + 2] = a[2] / l; }
  return new THREE.BufferAttribute(n, 3);
}
// archer hair: light grey like the Stormcaller hero. The atlas is too scattered to paint, so the shader greys the brown
// texels that sit high on the model (the head), and leaves skin (brighter) and the team cloth (blue/red) alone.
function archerHair(mat) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLocY;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLocY = position.y;');
    const grey = `
  if (vLocY > 1.68) { vec3 c = diffuseColor.rgb; float L = dot(c, vec3(.3, .59, .11));
    if (c.r > c.b + .02 && c.r < c.g * 1.9 && L < .3) diffuseColor.rgb = vec3(min(.72, .08 + L * 2.6)) * vec3(.96, .98, 1.); }`; // grey that keeps the strands' light and dark
    const greyE = `
  if (vLocY > 1.68) { vec3 c = totalEmissiveRadiance; float L = dot(c, vec3(.3, .59, .11));
    if (c.r > c.b + .01 && L < .3 * emissiveIntensityRef) totalEmissiveRadiance = vec3(min(.72 * emissiveIntensityRef, .08 * emissiveIntensityRef + L * 2.6)) * vec3(.96, .98, 1.); }`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLocY;\nconst float emissiveIntensityRef = ' + mat.emissiveIntensity.toFixed(2) + ';')
      .replace('#include <map_fragment>', '#include <map_fragment>' + grey)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + greyE);
  };
  mat.customProgramCacheKey = () => 'archerHair'; return mat;
}
// full ground shadow for every animated unit and hero: the same instances drawn again, flattened onto the ground along the key light.
// Starts at the feet and follows every pose; cheaper than a live shadow map on phones, and the stencil keeps overlaps one even shade.
const shadowL = { value: new THREE.Vector3(0.6, 0.75, 0.3) };
const unitShadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false,
  stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp });
unitShadowMat.onBeforeCompile = sh => { sh.uniforms.uL = shadowL;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uL;').replace('#include <project_vertex>',
    `vec4 wp = modelMatrix * instanceMatrix * vec4(transformed, 1.0); wp.xz -= uL.xz * (max(wp.y, 0.0) / uL.y); wp.y = 0.025;
  vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;`); };
const unitShadows = [];
function updateShadowLight() { shadowL.value.copy(key.position).sub(key.target.position).normalize(); if (shadowL.value.y < 0.55) { shadowL.value.y = 0.55; shadowL.value.normalize(); } }
// a model comes as <type>.bin when the build packed it (tools/pack_models.py: gzip, frames stored as differences, about a third
// of the JSON), else as the <type>.json source. The .bin is unpacked into the same shape as the JSON, with byte arrays in place of base64.
function modelFromBin(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  if (String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== 'IBM1') throw new Error('not a packed model');
  const hl = dv.getUint32(4, true), j = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + hl))); let o = 8 + hl;
  for (const [k, n] of j.bufs) { j[k] = u8.slice(o, o + n); o += n; }   // slice: a fresh, aligned copy for the 16-bit views
  const clips = j.anims; j.anims = {};
  for (const clip in clips) { let prev = null; j.anims[clip] = clips[clip].map(n => {
    const half = n / 2, lo = u8.subarray(o, o + half), hi = u8.subarray(o + half, o + n), f = new Int16Array(half); o += n;
    for (let i = 0; i < half; i++) f[i] = (prev ? prev[i] : 0) + (lo[i] | hi[i] << 8);   // Int16Array wraps, as the packer's int16 difference did
    prev = f; return new Uint8Array(f.buffer); }); }
  return j;
}
const modelJson = t => fetch('assets/models/' + t + '.json', { cache: 'no-cache' }).then(r => r.json());
const PACKED = !!document.querySelector('meta[name="ib-models"][content="bin"]'); // set by tools/build_web.py; the dev folder has only the JSON
const getModel = t => !PACKED || typeof DecompressionStream !== 'function' || window.__ANIM ? modelJson(t)
  : fetch('assets/models/' + t + '.bin', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then(b => { const u = new Uint8Array(b, 0, 2); // gzip magic 1f 8b; a host that already unzipped it on the way hands over the bytes as they are
      return u[0] === 0x1f && u[1] === 0x8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b; })
    .then(modelFromBin).catch(() => modelJson(t));   // a local copy without packed models (the dev folder) reads the JSON
function loadAnim(t) {
  // built in small slices between frames: one model built in a single go froze the start screen for 150-300 ms (much more on a phone)
  // (the first models, behind the loading screen, are built at full speed: idle-time slices made the loading bar crawl)
  let sl = performance.now(); const slice = async () => { if (!bootDone || performance.now() - sl < 8) return; await new Promise(r => setTimeout(r, 0)); sl = performance.now(); };
  return getModel(t).then(async j => { await slice();
    const raw64 = s => typeof s === 'string' ? Uint8Array.from(atob(s), c => c.charCodeAt(0)) : s;   // packed models already hold bytes
    // indexed files (tools/index_models.py) store each vertex once and stay indexed: the GPU shades each vertex once, not once per triangle corner
    const ix = j.idx ? (r => new Uint16Array(r.buffer, r.byteOffset, r.byteLength / 2))(raw64(j.idx)) : null;
    const b64 = s => raw64(s);
    const col = b64(j.col, 3), team = b64(j.team), nv = ix ? j.nv : j.tris * 3, q = 1 / j.q, ixA = ix ? new THREE.BufferAttribute(ix, 1) : null;
    const cols = [0, 1].map(k => { const a = new Float32Array(nv * 3), tc = ANIM_TEAM[k];
      for (let v = 0; v < nv; v++) { const lin = c => Math.pow(c / 255, 2.2);
        if (team[v]) { const sh = col[v * 3] / 255; a[v * 3] = tc.r * sh; a[v * 3 + 1] = tc.g * sh; a[v * 3 + 2] = tc.b * sh; }
        else { a[v * 3] = lin(col[v * 3]); a[v * 3 + 1] = lin(col[v * 3 + 1]); a[v * 3 + 2] = lin(col[v * 3 + 2]); } }
      return new THREE.BufferAttribute(a, 3); });
    await slice();
    let mats = [0, 1].map(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05, flatShading: true })), uva = null;
    if (j.uv && (j.tex || PAINT_UNITS)) { // textured (TRELLIS) or painted-projection models: one atlas per team, smooth shading
      const raw = b64(j.uv, 2, Uint16Array), u16 = new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2), uv = new Float32Array(u16.length);
      for (let i = 0; i < u16.length; i++) uv[i] = u16[i] / 65535;
      uva = new THREE.BufferAttribute(uv, 2);
      let tex1 = null; // heroes and the Warlord have one picture for both teams (j.sameTex): load it once, half the memory
      mats = ['blue', 'red'].map(tn => { const tex = j.sameTex && tex1 ? tex1 : (tex1 = animTexLoader.load('assets/models/' + t + '_' + tn + '.webp')); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
        return new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.22, roughness: 0.75, metalness: 0.05, side: j.tex ? THREE.DoubleSide : THREE.FrontSide }); });
    }
    if (t === 'archer' && uva) mats.forEach(archerHair);
    const A = { n: {} };
    for (const k in j.anims) { A[k] = []; for (const s of j.anims[k]) { await slice(); A[k].push((() => {
      const raw = b64(s, 3, Int16Array), i16 = new Int16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2), pos = new Float32Array(i16.length);
      for (let i = 0; i < i16.length; i++) pos[i] = i16[i] * q;
      const pa = new THREE.BufferAttribute(pos, 3), na = uva ? smoothNormals(pos, ix) : null;
      return [0, 1].map(k2 => {
        const g = new THREE.BufferGeometry(); g.setAttribute('position', pa); if (ixA) g.setIndex(ixA);
        if (uva) { g.setAttribute('uv', uva); g.setAttribute('normal', na); } else { g.setAttribute('color', cols[k2]); g.computeVertexNormals(); }
        const im = new THREE.InstancedMesh(g, mats[k2], CAP[t] || 100); im.count = 0; im.frustumCulled = false; im.castShadow = (t.startsWith('h_') || t === 'boss') && !LITE; // heroes and the Warlord cast a real shadow (few of them, cheap); soldiers keep the blob
        im.setColorAt(0, _c.set(0xffffff)); scene.add(im);
        const sh = new THREE.InstancedMesh(g, unitShadowMat, CAP[t] || 100); sh.instanceMatrix = im.instanceMatrix; sh.count = 0; sh.frustumCulled = false; sh.renderOrder = 0.5; scene.add(sh); unitShadows.push([sh, im, !LITE || t.startsWith('h_') || t === 'boss' || t.startsWith('wb_')]); // fixed order 0.5: always under the grid squares (the same order made them swap and flicker)
        return im;
      });
    })()); } }
    for (const k in A) if (k !== 'n') A[k].forEach((pr, i) => { const L = A[k], nx = L[k === 'idle' || k === 'walk' ? (i + 1) % L.length : Math.min(i + 1, L.length - 1)]; // loops wrap, one-shots hold the last pose
      pr.forEach((im, k2) => { const g = im.geometry, g2 = nx[k2].geometry; g.userData.minY = lowY(g); g.userData.minY2 = lowY(g2); g.setAttribute('position2', g2.attributes.position); g.setAttribute('normal2', g2.attributes.normal); // shared buffers: no extra memory
        g.setAttribute('aBlend', new THREE.InstancedBufferAttribute(new Float32Array(im.instanceMatrix.count), 1)); }); });
    const layer = t.startsWith('h_') && !HERO_CLIP[t]; A.n.layer = layer; // a hero with a real attack clip plays it whole // kept inside A.n: every other key of A is a list of frames
    if (layer) { // which vertices belong to the throwing arm: the ones the attack pose moves, on the right side of the body
      const g0 = A.idle[0][0].geometry, gA = A.attack[2][0].geometry, pI = g0.attributes.position, pA = gA.attributes.position, m = new Float32Array(pI.count), sm = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
      for (let i = 0; i < pI.count; i++) m[i] = sm(0.04, 0.14, Math.hypot(pA.getX(i) - pI.getX(i), pA.getY(i) - pI.getY(i), pA.getZ(i) - pI.getZ(i))) * sm(0.02, 0.14, pI.getX(i)); // +x: the arm the baked attack throws with
      const ma = new THREE.BufferAttribute(m, 1); ANIM_MASK[t] = m;
      for (const k in A) if (k !== 'n') for (const pr of A[k]) pr.forEach((im, k2) => { const g = im.geometry, ga = A.attack[2][k2].geometry; g.setAttribute('posAtk', ga.attributes.position); g.setAttribute('nrmAtk', ga.attributes.normal); g.setAttribute('aMask', ma);
        g.setAttribute('aAtk', new THREE.InstancedBufferAttribute(new Float32Array(im.instanceMatrix.count), 1)); }); }
    mats.forEach(m => blendFrames(m, layer));
    if (HAND_V[t] != null) { // the hand: every vertex within 0.07 of the chosen one in the first idle pose; their average is the middle of the fist
      const pa = A.idle[0][0].geometry.attributes.position, hand = vid => { const i0 = vid, c = new THREE.Vector3().fromBufferAttribute(pa, i0), seen = new Set(), L = [], F = [];
        for (let i = 0; i < pa.count; i++) { _v.fromBufferAttribute(pa, i); const key = _v.x.toFixed(3) + _v.y.toFixed(3) + _v.z.toFixed(3), d = _v.distanceTo(c); if (d < 0.07 && !seen.has(key)) { seen.add(key); L.push(i); } if (d > 0.14 && d < 0.24 && _v.y > c.y + 0.08) F.push(i); }
        return [L, F]; }; // F: the forearm, just above the wrist
      [ANIM_HAND[t], ANIM_ARM[t]] = hand(HAND_V[t]); if (HAND_VL[t] != null) [ANIM_HANDL[t], ANIM_ARML[t]] = hand(HAND_VL[t]); } // the forearm, just above the wrist // kept out of ANIM[t]: every key there is a list of frames
    ANIM[t] = A;
  }).catch(() => {}).finally(() => ANIM_WAIT.delete(t));
}
// models load on demand: first what the current save shows, then the rest quietly in the background
const animReq = new Set(); let bootDone = false;
function needAnim(t) { if (!(ANIM_TYPES.includes(t) || WB_SKINS.includes(t)) || animReq.has(t)) return null; animReq.add(t); return loadAnim(t); }
const firstTypes = () => { const ts = new Set(['pike', 'guard']); // pike and guard also fight beside the board
  for (const g of S.grid.concat(S.bench, E)) if (g) ts.add(g.t);
  for (const k of equipped()) ts.add('h_' + k); return [...ts]; };
const animReady = (() => { const ps = firstTypes().map(needAnim).filter(Boolean); let n = 0; const tick = () => { n++; if (window.LOAD) LOAD.set(0.2 + 0.8 * n / Math.max(1, ps.length)); };
  if (window.LOAD) LOAD.set(0.2); return Promise.all(ps.map(p => p.then(tick, tick))); })(); // the loading bar follows each model as it arrives
animReady.then(() => { bootDone = true; const rest = ANIM_TYPES.filter(t => !animReq.has(t)); const next = () => { const t = rest.shift(); if (!t) return; const p = needAnim(t); (p || Promise.resolve()).then(() => setTimeout(next, 300)); }; setTimeout(next, 1500); });
// the baked clips have only 4-8 poses: the vertex shader blends each pose into the next (aBlend), so motion flows instead of stepping
let _af = 0; // blend toward the next pose for the frame animFrame just picked
// attack timing (anticipation, contact, follow-through): a slow wind-up that speeds into the blow, the fastest moment at contact
// (40% in, where SWING_HIT lands), then an easing settle; the frame at contact is the same as before, so hits stay in sync
const ATK_EASE = t => t < 0.4 ? 0.4 * Math.pow(t / 0.4, 2.2) : 0.4 + 0.6 * (1 - Math.pow(1 - (t - 0.4) / 0.6, 2.5));
function clipAt(L, p, loop) { const n = L.length; p = loop ? ((p % n) + n) % n : Math.max(0, Math.min(n - 1, p)); const i = Math.floor(p); _af = loop || i < n - 1 ? p - i : 0; return L[Math.min(i, n - 1)]; }
function animFrame(A, s) {
  if (s.fall) return clipAt(A.death, Math.pow(s.fall, 1.6) * (A.death.length - 1)); // falls slowly at first, then drops: gravity
  if (s.lunge > 0 && !A.n.layer) { const sg = s.alt && A.attack2 && HERO_CLIP[s.t] && HERO_CLIP[s.t].segs; if (sg) { const [a, b] = sg[s.seg % sg.length]; return clipAt(A.attack2, a + (1 - s.lunge) * (b - a)); } const L = A.attack; return clipAt(L, (HERO_CLIP[s.t] ? 1 - s.lunge : ATK_EASE(1 - s.lunge)) * (L.length - 1)); } // a real clip carries its own timing; a hero with two attacks alternates them
  if (s.mv) return clipAt(A.walk, s.walk / (Math.PI * 2) * A.walk.length, 1);
  return clipAt(A.idle, now() * 3 + s.walk * 7, 1);
}
function lowY(g) { const p = g.attributes.position.array; let m = 1e9; for (let i = 1; i < p.length; i += 3) if (p[i] < m) m = p[i]; return m; } // lowest point of a pose (model units)
const keyAt = (t, K) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { const [a, va] = K[i - 1], [b, vb] = K[i], x = (t - a) / (b - a); return va + (vb - va) * x * x * (3 - 2 * x); } return K[K.length - 1][1]; }; // eased keyframes: every move starts and ends soft
// the hero's whole body throws, not just the arm: wind up (turn the throwing shoulder back, sit and lean back, weight on the back foot),
// then uncoil (shoulder whips through, lean in, step forward, rise) and settle; t is the attack clip's progress (release at 0.4)
const THR_TW = [[0, 0], [0.3, 0.38], [0.45, -0.28], [0.65, -0.18], [1, 0]], THR_LEAN = [[0, 0], [0.3, -0.07], [0.45, 0.2], [0.65, 0.12], [1, 0]],
  THR_STEP = [[0, 0], [0.3, -0.12], [0.5, 0.3], [1, 0]], THR_SIT = [[0, 1], [0.3, 0.95], [0.43, 1.04], [0.6, 0.99], [1, 1]];
function blendFrames(mat, layer) { const prev = mat.onBeforeCompile, pk = String(prev);
  mat.customProgramCacheKey = () => 'blend' + (layer ? 'L' : '') + pk; // three.js keys programs by this hook's source: without it every model shared the first one compiled (no arm layer, archer hair lost)
  mat.onBeforeCompile = (sh, r) => { if (prev) prev.call(mat, sh, r);
  const L = layer; // + the throwing arm, weighted per vertex (aMask) and per hero (aAtk)
  sh.vertexShader = 'attribute vec3 position2;\nattribute vec3 normal2;\nattribute float aBlend;\n' + (L ? 'attribute vec3 posAtk;\nattribute vec3 nrmAtk;\nattribute float aMask;\nattribute float aAtk;\n' : '') + sh.vertexShader
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  objectNormal = normalize(mix(normal, normal2, aBlend));' + (L ? '\n  objectNormal = normalize(mix(objectNormal, nrmAtk, clamp(aAtk, 0.0, 1.0) * aMask));' : ''))
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed = mix(position, position2, aBlend);' + (L ? '\n  transformed = mix(transformed, posAtk, aAtk * aMask);' : '')); }; }
function flushSoldiers() {
  const scnt = {}; let bn = 0;
  const cnt = {}; for (const t in inst) cnt[t] = 0;
  const used = new Set();
  for (const t in ANIM) for (const k in ANIM[t]) if (k !== 'n') for (const pr of ANIM[t][k]) for (const im of pr) im.count = 0;
  for (const s of soldiers) {
    if (s.sk && !ANIM[s.sk]) { needAnim(s.sk); s.sk = null; } // a World Boss giant: the Warlord stands in until its model is in
    if (s.sk) { s.t0 = s.t; s.t = s.sk; }
    if (ANIM_WAIT.has(s.t)) { needAnim(s.t); continue; }
    const A = ANIM[s.t];
    if (A) {
      const im = animFrame(A, s)[s.team], k = im.count, fr = _af; if (k >= im.instanceMatrix.count) continue;
      const ab = im.geometry.attributes.aBlend; ab.setX(k, fr); ab.needsUpdate = true;
      const aa = im.geometry.attributes.aAtk; if (aa) { aa.setX(k, s.atk || 0); aa.needsUpdate = true; }
      const size = s.sc / TSCALE[s.t0 || s.t] * 1.5 * (ANIM_SIZE[s.t] || 1); // 1.15, then 1.3, still read too small on a phone
      const ap = s.ap >= 0 ? s.ap : -1;
      _q.setFromAxisAngle(_up, s.yaw + (ap >= 0 ? keyAt(ap, THR_TW) : 0)); if (ap >= 0) _q.multiply(_q2.setFromAxisAngle(_xAx, keyAt(ap, THR_LEAN))); else if (s.cast) _q.multiply(_q2.setFromAxisAngle(_xAx, Math.sin((1 - s.cast) * Math.PI) * 0.16)); // casting: a quick lean into the shot and back
      _v.set(s.X, s.Y + FOOT_Y, s.Z); _s.setScalar(size);
      if (!s.fall) { const ud = im.geometry.userData; if (ud.minY != null) _v.y -= (ud.minY + (ud.minY2 - ud.minY) * fr) * size; } // the lowest foot of this pose stands on the ground: no floating when a leg lifts
      if (s.sq) _s.set(size * (1 + 0.06 * s.sq), size * (1 - 0.1 * s.sq), size * (1 + 0.06 * s.sq)); // squash: a heavy blow lands and the body gives under its own weight
      else if (ap >= 0) _s.y *= keyAt(ap, THR_SIT);
      else if (s.cast) _s.y *= 1 + 0.05 * Math.sin((1 - s.cast) * Math.PI); // stretch: a caster rises into the throw
      im.setMatrixAt(k, _m.compose(_v, _q, _s));
      if (s.hu && ANIM_HAND[s.t]) { const hw = s.hu.handW || (s.hu.handW = new THREE.Vector3()), pa = im.geometry.attributes.position, L = ANIM_HAND[s.t]; hw.set(0, 0, 0);
        const pb = im.geometry.attributes.position2, pk = im.geometry.attributes.posAtk, M = ANIM_MASK[s.t];
        const at = (Li, out) => { out.set(0, 0, 0); for (const i of Li) { _v2.fromBufferAttribute(pa, i).lerp(_v3.fromBufferAttribute(pb, i), fr); if (pk && s.atk) _v2.lerp(_v3.fromBufferAttribute(pk, i), s.atk * M[i]); out.add(_v2); } return out.divideScalar(Li.length).applyMatrix4(_m); };
        at(L, hw); if (ANIM_ARM[s.t] && ANIM_ARM[s.t].length) at(ANIM_ARM[s.t], s.hu.armW || (s.hu.armW = new THREE.Vector3()));
        if (ANIM_HANDL[s.t]) { at(ANIM_HANDL[s.t], s.hu.handLW || (s.hu.handLW = new THREE.Vector3())); at(ANIM_ARML[s.t], s.hu.armLW || (s.hu.armLW = new THREE.Vector3())); } // the other hand: the Warden's shield arm
        s.hu.hsz = size; if (s.hu.prep) { s.hu.fyaw = s.yaw; s.hu.fx = s.X; s.hu.fz = s.Z; } } // the middle of the hand in the pose drawn this frame
      const dk = (s.fall ? 1 - s.fall * 0.35 : 1) * (ANIM_LIFT[s.t] || UNIT_LIFT), h = 1 + s.hit * 1.2;
      if (s.wet) { const w = s.wet, sh = 1 + w * 0.25 * Math.max(0, Math.sin(now() * 7 + s.X * 1.3 + s.Z)); im.setColorAt(k, _c.setRGB(dk * h * (1 - 0.45 * w) * sh, dk * h * (1 - 0.08 * w) * sh, dk * h * (1 + 0.6 * w) * sh)); } // wet: blue, with a shine that runs over them
      else im.setColorAt(k, _c.setRGB(dk * h, dk * h, dk * h));
      im.count++; used.add(im);
      if (bn < 2400) { const f = 1 - s.fall * 0.5; blobs.setMatrixAt(bn++, _m.compose(_v.set(s.X, 0.03, s.Z), _q.setFromAxisAngle(_up, s.yaw), _s.set(size * 0.34 * f, 1, size * 0.3 * f))); } // dark contact right under the feet
      continue;
    }
    const sp = SPR[s.t + '_' + s.team];
    if (sp) {
      const k = scnt[s.t + '_' + s.team] = (scnt[s.t + '_' + s.team] || 0) + 1; if (k > sp.instanceMatrix.count) continue;
      const size = SPR_SIZE[s.t] * s.sc / TSCALE[s.t], bob = Math.abs(Math.sin(s.walk)) * 0.08, dz = (s.team ? 1 : -1) * s.lunge * 0.4;
      if (s.fall) { const f = s.fall; _q.setFromAxisAngle(_fw, s.side * f * 1.3); _v.set(s.X + s.side * f * size * 0.25, 0, s.Z); _s.set(size, size * (1 - f * 0.3), size); }
      else { _q.setFromAxisAngle(_fw, Math.sin(s.walk) * 0.06); _v.set(s.X, s.Y + bob + FOOT_Y, s.Z + dz); _s.set(size, size * (1 + Math.sin(s.walk * 2) * 0.02), size); }
      const dk = s.fall ? 1 - s.fall * 0.45 : 1;
      sp.setMatrixAt(k - 1, _m.compose(_v, _q, _s)); sp.setColorAt(k - 1, _c.setRGB(dk, dk * (1 - s.hit * 0.5), dk * (1 - s.hit * 0.5)));
      if (bn < 2400) blobs.setMatrixAt(bn++, _m.compose(_v.set(s.X, 0.03, s.Z), _q.identity(), _s.set(size * 0.5, 1, size * 0.32)));
      continue;
    }
    if (s.fall) continue;
    const parts = PARTS[s.t], ims = inst[s.t], k = cnt[s.t]++;
    if (k >= CAP[s.t]) continue;
    const bob = Math.abs(Math.sin(s.walk)) * 0.06, swing = Math.sin(s.walk) * 0.6;
    _q.setFromAxisAngle(_up, s.yaw); _v.set(s.X, s.Y + bob, s.Z); _s.setScalar(s.sc);
    _m.compose(_v, _q, _s); _m.multiply(_m2.makeTranslation(0, 0, s.lunge * 0.35));
    const team = TEAM[s.team], armor = s.l >= 4 ? COL.gold : COL.steel;
    for (let p = 0; p < parts.length; p++) {
      const pt = parts[p], im = ims[p];
      if (pt.anim === 'legL' || pt.anim === 'legR') {
        const a = pt.anim === 'legL' ? swing : -swing;
        _m2.makeTranslation(pt.pos[0], pt.pos[1], pt.pos[2]).multiply(new THREE.Matrix4().makeRotationX(a));
        im.setMatrixAt(k, _m2.premultiply(_m));
      } else if (pt.anim === 'weapon' && s.lunge > 0) {
        _m2.makeTranslation(SHOULDER.x, SHOULDER.y, SHOULDER.z).multiply(new THREE.Matrix4().makeRotationX(s.lunge * 1.1)).multiply(new THREE.Matrix4().makeTranslation(-SHOULDER.x, -SHOULDER.y, -SHOULDER.z)).multiply(pt.local);
        im.setMatrixAt(k, _m2.premultiply(_m));
      } else im.setMatrixAt(k, _m2.copy(_m).multiply(pt.local));
      if (pt.color === 'team') { _c.copy(team); if (s.hit > 0) _c.lerp(new THREE.Color(1, 1, 1), s.hit * 0.7); im.setColorAt(k, _c); }
      else if (pt.color === 'armor') { _c.set(armor); if (s.hit > 0) _c.lerp(new THREE.Color(1, 1, 1), s.hit * 0.7); im.setColorAt(k, _c); }
    }
  }
  for (const key in SPR) { const im = SPR[key]; im.count = Math.min(scnt[key] || 0, im.instanceMatrix.count); im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  blobs.count = bn; blobs.instanceMatrix.needsUpdate = true;
  for (const [sh, im, on] of unitShadows) sh.count = on ? im.count : 0; // Low/High: ordinary soldiers keep only the blob under their feet. The flattened copy drew every soldier a second time (half the triangles of a frame) updateShadowLight();
  for (const t in inst) for (const im of inst[t]) { im.count = Math.min(cnt[t], CAP[t]); im.visible = im.count > 0; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  for (const t in ANIM) for (const k in ANIM[t]) if (k !== 'n') for (const pr of ANIM[t][k]) for (const im of pr) im.visible = im.count > 0; // empty pose meshes are skipped whole: three.js still prepared every one of them each frame
  for (const [sh] of unitShadows) sh.visible = sh.count > 0; for (const key in SPR) SPR[key].visible = SPR[key].count > 0;
  for (const im of used) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  soldiers.length = 0;
}


// projectiles
const arrowGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.7, 4); arrowGeo.rotateX(Math.PI / 2);
const arrows = new THREE.InstancedMesh(arrowGeo, new THREE.MeshBasicMaterial({ color: 0xffeec8 }), 900); arrows.count = 0; arrows.frustumCulled = false; scene.add(arrows);
const bombs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 8, 6), new THREE.MeshStandardMaterial({ color: 0x1e1e24, emissive: 0xff6a1a, emissiveIntensity: 0.6 }), 120); bombs.count = 0; bombs.frustumCulled = false; scene.add(bombs);
const bolts = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), 120); bolts.count = 0; bolts.frustumCulled = false; bolts.setColorAt(0, _c.set(0xffffff)); scene.add(bolts);
function meteorMesh() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.9, 0), new THREE.MeshStandardMaterial({ color: 0x2a1410, emissive: 0xff5a1a, emissiveIntensity: 1.2, flatShading: true })));
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff7a2a, blending: THREE.AdditiveBlending, depthWrite: false })); glow.scale.set(6, 6, 1); g.add(glow);
  scene.add(g); return g;
}
const bolts3d = [];
function zigzag(a, b, n, amp) { const pts = [a.clone()]; for (let i = 1; i < n; i++) { const p = a.clone().lerp(b, i / n); p.add(new THREE.Vector3((Math.random() - .5) * amp, (Math.random() - .5) * amp * 0.6, (Math.random() - .5) * amp)); pts.push(p); } pts.push(b.clone()); return pts; }
function boltTube(pts, r, color, op) { // jagged tube along the points (TubeGeometry over straight segments keeps the sharp corners)
  const path = new THREE.CurvePath(); for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
  const m = new THREE.Mesh(new THREE.TubeGeometry(path, pts.length * 3, r, 5, false), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.userData.op = op; return m;
}
const BOLT_BLUE = { mid: 0x7fd4ff, out: 0x3a8cff, fork: 0xe8f8ff, glow: 0x9fe4ff, flash: 0xbfeaff, decal: 0x8fe0ff, light: 0x9fdcff, burst: [0xffffff, 0xcff0ff, 0x8fe0ff] };
const BOLT_ULT = { mid: 0xc8a8ff, out: 0x7044ff, fork: 0xf0e6ff, glow: 0xd4bcff, flash: 0xeee4ff, decal: 0xb490ff, light: 0xc0a0ff, burst: [0xffffff, 0xe6dcff, 0xb490ff], big: 1 }; // Stormcaller's ult: violet-white bolts out of the storm sky
function lightning(from, to, P) {
  P = P || BOLT_BLUE; const big = !!P.big, sky = !from;
  const a = from ? new THREE.Vector3(toX(from.x), 1.5, toZ(from.y)) : big ? new THREE.Vector3(toX(to.x) + (Math.random() - .5) * 6, 32, toZ(to.y) - 8) : new THREE.Vector3(toX(to.x) + 2, 24, toZ(to.y) - 5), b = new THREE.Vector3(toX(to.x), 0.6, toZ(to.y));
  const pts = zigzag(a, b, big ? 18 : sky ? 14 : 9, big ? 3 : sky ? 2.2 : 1.1), N = pts.length - 1;
  const objs = big ? [boltTube(pts, 0.13, 0xffffff, 1), boltTube(pts, 0.42, P.mid, 0.6), boltTube(pts, 1.05, P.out, 0.2)] : [boltTube(pts, sky ? 0.09 : 0.06, 0xffffff, 1), boltTube(pts, sky ? 0.32 : 0.2, P.mid, 0.55), boltTube(pts, sky ? 0.75 : 0.45, P.out, 0.18)];
  objs.forEach(o => { o.userData.main = 1; });
  for (let j = 0; j < (big ? 7 : sky ? 4 : 2); j++) { // forks off the main bolt
    const k = 2 + Math.floor(Math.random() * (pts.length - 4)), o = pts[k], L = big ? 2.5 + Math.random() * 5 : 1, end = o.clone().add(new THREE.Vector3((Math.random() - .5) * 5 * L * (big ? 0.5 : 1), -(1 + Math.random() * 3) * L * (big ? 0.6 : 1), (Math.random() - .5) * 5 * L * (big ? 0.5 : 1))); end.y = Math.max(0.3, end.y);
    const bp = zigzag(o, end, big ? 6 : 4, 0.9); for (const t of [boltTube(bp, big ? 0.06 : 0.04, P.fork, 0.9), boltTube(bp, big ? 0.22 : 0.16, P.mid, 0.35)]) { t.userData.f0 = k / N; objs.push(t); }
  }
  for (let i = 1; i < pts.length; i += 2) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: P.glow, blending: THREE.AdditiveBlending, depthWrite: false })); s.position.copy(pts[i]); s.scale.setScalar((1.4 + Math.random() * 1.2) * (big ? 1.5 : 1)); s.userData.op = 0.7; s.userData.f0 = i / N; objs.push(s); }
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: P.flash, blending: THREE.AdditiveBlending, depthWrite: false })); flash.position.copy(b); flash.scale.setScalar(big ? 13 : sky ? 9 : 5); flash.userData.op = 1; flash.userData.f0 = 1; objs.push(flash);
  const life = big ? 0.6 : sky ? 0.45 : 0.32;
  scene.add(...objs); bolts3d.push({ objs, life, max: life, grow: big ? 0.09 : 0 }); // big bolts grow down out of the sky, then flicker as they restrike
  decal(to.x, to.y, big ? 44 : sky ? 36 : 24, P.decal, 0.5); decal(to.x, to.y, big ? 30 : sky ? 26 : 16, 0x0a0c14, 1.4, true); ring(to.x, to.y, big ? 80 : sky ? 60 : 36, P.flash);
  flashAt(to.x, to.y, P.light, big ? 120 : sky ? 90 : 50);
  burst(to.x, to.y, P.burst, big ? 30 : sky ? 22 : 12, big ? 5 : 4, 0.7); burst(to.x, to.y, [P.decal, 0xffffff], 8, 0.8, 0.9, -1.5);
}

function projPos(p, out) { const x = p.sx + (p.ex - p.sx) * p.p, y = p.sy + (p.ey - p.sy) * p.p; out.set(toX(x), 0.8 + Math.sin(p.p * Math.PI) * (p.arc != null ? p.arc : p.kind === 'bomb' ? 4.2 : 1.6), toZ(y));
  if (p.o) { const w = (1 - p.p) * (1 - p.p); out.x += p.o.x * w; out.y += p.o.y * w; out.z += p.o.z * w; } return out; } // hero shots: from the hand, easing onto the path
const glowSpr = (c, sc, op) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op == null ? 1 : op })); s.scale.setScalar(sc); return s; };
function shotMesh(k) { // what each hero's shot looks like in flight
  let g;
  if (k === 'storm') { g = new THREE.Group(); const b = thunderBolt(0.6); b.rotation.set(-Math.PI / 2, 0, 0); g.add(b); } // flies point first
  else if (k === 'ember') { g = new THREE.Group(); g.add(glowSpr(0x7a1a08, 2.8, 0.5), glowSpr(0xff5a1a, 1.8), glowSpr(0xffb040, 1.1), glowSpr(0xfff0c0, 0.55)); }
  else if (k === 'tide') { g = new THREE.Group(); g.add(glowSpr(0x1a6cff, 2.0, 0.45), glowSpr(0x4fd8ff, 1.2), glowSpr(0xffffff, 0.5)); for (let i = 0; i < 4; i++) { const d = glowSpr(0xbff4ff, 0.32); d.userData.orb = i; g.add(d); } }
  else { g = new THREE.Group(); g.add(glowSpr(0xffb84a, 2.2, 0.45), glowSpr(0xffe08a, 1.3), glowSpr(0xffffff, 0.6)); const st = new THREE.Sprite(new THREE.SpriteMaterial({ map: runeTex, color: 0xffd870, blending: THREE.AdditiveBlending, depthWrite: false })); st.scale.setScalar(1.5); st.userData.spin = 1; g.add(st); g.scale.setScalar(0.65); } // Dawn: an orb of light in a small turning rune circle (the star it had read as an ugly flash)
  scene.add(g); return g;
}
function dropShot(p) { if (!p.mesh) return; p.mesh.traverse(o => { if (o.geometry && !o.isSprite && !o.geometry.userData.shared) o.geometry.dispose(); if (o.material && !o.material.userData.shared) o.material.dispose(); }); scene.remove(p.mesh); p.mesh = null; }
function clearBattleFx() { if (!B) return; for (const m of B.meteors) scene.remove(m.mesh); for (const L of B.lashes) lashClear(L); for (const p of B.proj) dropShot(p); }
function placeShot(p, at) { const g = p.mesh, t = now(); g.position.copy(at);
  if (p.style === 'storm') { projPos(Object.assign({}, p, { p: Math.min(1, p.p + 0.03) }), _np); g.lookAt(_np); animBolt(g.children[0], t); }
  else if (p.style === 'ember') g.children.forEach((o, i) => o.scale.setScalar([2.8, 1.8, 1.1, 0.55][i] * (0.85 + Math.random() * 0.3)));
  else if (p.style === 'tide') g.children.forEach(o => { if (o.userData.orb == null) return; const a = t * 14 + o.userData.orb * 1.571; o.position.set(Math.cos(a) * 0.55, Math.sin(a * 0.7) * 0.25, Math.sin(a) * 0.55); });
  else g.children.forEach(o => { if (o.userData.spin) o.material.rotation = t * 6; });
}
function styleTrail(p, at) { if (pData.length > PMAX - 60) return;
  if (p.style === 'storm') { if (Math.random() < 0.7) trail(at, [0xfff6d0, 0xffd060, 0xff9a20], 2); }
  else if (p.style === 'ember') { trail(at, [0xffcf6b, 0xff5a1a, 0x7a2a10], 3); if (Math.random() < 0.3) pData.push({ x: at.x, y: at.y, z: at.z, vx: 0, vy: 1.2, vz: 0, g: -1, life: 0.6, c: new THREE.Color(0x3a3030) }); }
  else if (p.style === 'tide') { for (let i = 0; i < 2; i++) pData.push({ x: at.x + (Math.random() - .5) * 0.3, y: at.y, z: at.z + (Math.random() - .5) * 0.3, vx: (Math.random() - .5), vy: 0, vz: (Math.random() - .5), g: 12, life: 0.4, c: new THREE.Color(WATER[i + 1]) }); }
  else if (p.style === 'dawn' && Math.random() < 0.8) trail(at, [0xfff3c4, 0xffd98a, 0xffffff], 1);
}
function flushProj() {
  let a = 0, b = 0, c = 0;
  if (B && state !== 'prep') for (const p of B.proj) {
    projPos(p, _p);
    if (p.kind === 'bolt' && p.mesh) { placeShot(p, _p); styleTrail(p, _p); }
    else if (p.kind === 'bolt') { if (c < 120) { bolts.setMatrixAt(c, _m.makeTranslation(_p.x, _p.y, _p.z)); bolts.setColorAt(c++, _c.set(p.color || 0xffffff)); } if (Math.random() < 0.6) trail(_p, [p.color || 0xffffff, 0xffffff], 1); }
    else if (p.kind === 'bomb') { if (b < 120) bombs.setMatrixAt(b++, _m.makeTranslation(_p.x, _p.y, _p.z)); if (Math.random() < 0.5) trail(_p, [0xff9a3c, 0x55504a], 1); }
    else if (a < 900) { const p2 = Object.assign({}, p, { p: Math.min(1, p.p + 0.03) }); projPos(p2, _np); _np.sub(_p).normalize(); _q.setFromUnitVectors(_fw, _np); arrows.setMatrixAt(a++, _m.compose(_p, _q, _s.set(1, 1, 1))); }
  }
  bolts.count = c; bolts.instanceMatrix.needsUpdate = true; if (bolts.instanceColor) bolts.instanceColor.needsUpdate = true;
  arrows.count = a; bombs.count = b; arrows.instanceMatrix.needsUpdate = true; bombs.instanceMatrix.needsUpdate = true;
}

// particles
const PMAX = 900, pPos = new Float32Array(PMAX * 3), pCol = new Float32Array(PMAX * 3), pData = [];
const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const points = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.35, map: glowTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); points.frustumCulled = false; scene.add(points);
function burst(x, y, cols, n, spd, life, g) {
  for (let i = 0; i < n && pData.length < PMAX; i++) { const a = Math.random() * 6.28, s = (0.5 + Math.random()) * (spd || 4); pData.push({ x: toX(x) + (g < 0 ? (Math.random() - .5) * 1.6 : 0), y: 0.6, z: toZ(y) + (g < 0 ? (Math.random() - .5) * 1.6 : 0), vx: Math.cos(a) * s, vy: g < 0 ? Math.random() * 1.5 : 2 + Math.random() * 5, vz: Math.sin(a) * s, g: g == null ? 14 : g, life: (life || 0.9) * (0.5 + Math.random() * 0.6), c: new THREE.Color(cols[i % cols.length]) }); }
}
function trail(pos, cols, n) { for (let i = 0; i < n && pData.length < PMAX; i++) pData.push({ x: pos.x + (Math.random() - .5) * .8, y: pos.y + (Math.random() - .5) * .8, z: pos.z + (Math.random() - .5) * .8, vx: (Math.random() - .5), vy: Math.random(), vz: (Math.random() - .5), g: -1, life: 0.35 + Math.random() * 0.35, c: new THREE.Color(cols[i % cols.length]) }); }
