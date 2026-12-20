// Dodatkowe bronie (68): nowe kategorie Bombardowanie, Żywioły, Obcy, Zabawne + uzupełnienia starych.
import * as THREE from 'three';
import { P } from './fx.js?v=20261220c';
import { C, sharedAssets, Projectile, GravityWell } from './objects.js?v=20261220c';
import { CATS, WEAPONS, explode, nukeBlast, jitterDir, fireMissile, impactor, launchPoint, beamWeapon, lightning, volcano, bodyImpact } from './weapons.js?v=20261220c';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const col = (r, g, b) => new THREE.Color(r, g, b);

CATS.push(
  { id: 'bombard', name: 'Bombardowanie' },
  { id: 'nature', name: 'Żywioły i natura' },
  { id: 'alien', name: 'Obcy i sci-fi' },
  { id: 'fun', name: 'Zabawne' },
);

// ---------------- pomocnicze ----------------
// punkt na sferze przesunięty od d o kąt a w kierunku t (styczny)
function step(d, t, a) { return d.clone().multiplyScalar(Math.cos(a)).addScaledVector(t, Math.sin(a)).normalize(); }
// losowy kierunek styczny w punkcie d
function tangent(d, ref) { const t = (ref ? ref.clone() : V().randomDirection()); t.sub(d.clone().multiplyScalar(t.dot(d))); if (t.lengthSq() < 1e-8) t.set(1, 0, 0).sub(d.clone().multiplyScalar(d.x)); return t.normalize(); }
// kierunek „w prawo” na ekranie, rzutowany na powierzchnię
function screenRight(G, pl, d) { return tangent(d, pl.worldToLocalDir(pl.position.clone().add(V().setFromMatrixColumn(G.camera.matrixWorld, 0)))); }
function alive(pl) { return pl && !pl.shattered; }
// przechowywanie małych wybuchów z ustawieniami gracza
function boom(G, pl, d, ang, depth, extra = {}) { if (!alive(pl)) return; const s = G.settings; explode(G, pl, d, Object.assign({ ang: ang * s.size, depth: depth * s.power }, extra)); }
// aktor co dt
function actor(G, life, tick, end) { const a = { alive: true, age: 0, update(dt) { this.age += dt; if (tick(dt, this) === false || this.age > life) { this.alive = false; end?.(); } } }; G.actors.push(a); return a; }
// rzut obiektu (dowolny model) prosto z kosmosu
function drop(G, pl, d, mesh, size, o = {}) {
  const R = pl.R; mesh.scale.multiplyScalar(R * size);
  const n = pl.normalWorld(d);
  const from = n.clone().lerp(G.camera.position.clone().sub(pl.position).normalize(), 0.4).add(V().randomDirection().multiplyScalar(0.25)).normalize();
  const start = pl.localToWorld(d, 1).addScaledVector(from, R * (o.dist ?? 4));
  const pr = new Projectile(G, { start, planet: pl, local: d.clone(), speed: R * (o.speed ?? 1.6), mesh, mode: 'straight', accel: 0.8, onImpact: o.onImpact });
  const spin = V(rnd(-3, 3), rnd(-3, 3), rnd(-3, 3));
  const q0 = new THREE.Quaternion();
  pr.onFly = (dt, self) => {
    if (o.tumble !== false) { q0.setFromEuler(new THREE.Euler(spin.x * self.age, spin.y * self.age, spin.z * self.age)); self.mesh.quaternion.copy(q0); }
    if (o.trail) G.fx.emit(o.trail, self.pos, V().randomDirection().multiplyScalar(R * 0.01), { life: 1, s0: R * size * 0.6, s1: R * size * 1.5, drag: 1, alpha: 0.6 });
    o.fly?.(dt, self);
  };
  G.projectiles.push(pr); return pr;
}
// wiązka z kosmosu przez krótką chwilę
function flashBeam(G, from, to, w, c, t = 0.18) { actor(G, t, () => { G.fx.beam(from, to, w, c, 2.2); G.fx.beam(from, to, w * 0.35, col(1, 1, 1), 1.6); }); }

// ---------------- proste modele ----------------
const MC = new Map();
const mat = (c, o = {}) => { const k = c + JSON.stringify(o); if (!MC.has(k)) MC.set(k, new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6 }, o))); return MC.get(k); };
const GEO = { sph: () => new THREE.SphereGeometry(0.5, 20, 14), cone: () => new THREE.ConeGeometry(0.12, 0.3, 12), eye: () => new THREE.SphereGeometry(0.05, 8, 6), box: () => new THREE.BoxGeometry(1, 1, 1), cyl: () => new THREE.CylinderGeometry(0.06, 0.06, 1, 10) };
const geo = (k, f) => { if (!MC.has('g_' + k)) MC.set('g_' + k, (f || GEO[k])()); return MC.get('g_' + k); };
const M = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
const MODELS = {
  duck() { const g = new THREE.Group(); const y = mat(0xffd21f), o = mat(0xff8a1a);
    g.add(M(geo('sph', () => new THREE.SphereGeometry(0.5, 20, 14)), y)); const h = M(geo('sph'), y, 0, 0.45, 0.3); h.scale.setScalar(0.6); g.add(h);
    const b = M(geo('cone', () => new THREE.ConeGeometry(0.12, 0.3, 12)), o, 0, 0.42, 0.68); b.rotation.x = Math.PI / 2; g.add(b);
    const e = M(geo('eye', () => new THREE.SphereGeometry(0.05, 8, 6)), mat(0x111111), 0.12, 0.55, 0.52); g.add(e); const e2 = e.clone(); e2.position.x = -0.12; g.add(e2); return g; },
  bowling() { const g = new THREE.Group(); g.add(M(geo('sph'), mat(0x1a1440, { roughness: 0.15, metalness: 0.2 }))); for (const [x, y] of [[0.1, 0.25], [-0.08, 0.28], [0.02, 0.12]]) g.add(M(geo('eye'), mat(0x000000), x, y, 0.46)); return g; },
  piano() { const g = new THREE.Group(); g.add(M(geo('box', () => new THREE.BoxGeometry(1, 1, 1)), mat(0x0c0c0c, { roughness: 0.2 }))); const k = M(geo('box'), mat(0xf2f2f2), 0, 0.1, 0.55); k.scale.set(0.95, 0.08, 0.15); g.add(k);
    const lid = M(geo('box'), mat(0x0c0c0c, { roughness: 0.2 }), 0, 0.75, -0.1); lid.scale.set(1, 0.05, 0.9); lid.rotation.x = -0.5; g.add(lid); g.scale.set(1.4, 0.8, 1); return g; },
  melon() { const g = new THREE.Group(); const m = M(geo('sph'), mat(0x2f7a24)); m.scale.set(1, 0.8, 0.8); g.add(m); return g; },
  cow() { const g = new THREE.Group(); const w = mat(0xf4f4f0), b = mat(0x161616), p = mat(0xf0a0a8);
    const body = M(geo('box'), w); body.scale.set(0.5, 0.45, 0.9); g.add(body); const head = M(geo('box'), w, 0, 0.12, 0.55); head.scale.set(0.3, 0.3, 0.3); g.add(head);
    const nose = M(geo('box'), p, 0, 0.05, 0.72); nose.scale.set(0.24, 0.12, 0.08); g.add(nose);
    for (const [x, z] of [[0.18, 0.3], [-0.18, 0.3], [0.18, -0.3], [-0.18, -0.3]]) { const l = M(geo('box'), w, x, -0.35, z); l.scale.set(0.1, 0.3, 0.1); g.add(l); }
    for (const [x, y, z] of [[0.26, 0.05, 0.1], [-0.26, -0.05, -0.2], [0.26, 0.1, -0.3]]) { const s = M(geo('box'), b, x, y, z); s.scale.set(0.02, 0.18, 0.22); g.add(s); } return g; },
  cheese() { const g = new THREE.Group(); const c = M(geo('wedge', () => new THREE.CylinderGeometry(0.7, 0.7, 0.5, 3, 1, false, 0, Math.PI / 2.2)), mat(0xf6c932)); g.add(c);
    for (const [x, z] of [[0.2, 0.15], [0.35, 0.05]]) g.add(M(geo('eye'), mat(0xc79b1a), x, 0.25, z)); return g; },
  pizza() { const g = new THREE.Group(); g.add(M(geo('disc', () => new THREE.CylinderGeometry(0.7, 0.7, 0.08, 24)), mat(0xe0a050)));
    const t = M(geo('disc2', () => new THREE.CylinderGeometry(0.62, 0.62, 0.09, 24)), mat(0xc8321e)); g.add(t);
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28, r = 0.15 + (i % 3) * 0.15; const s = M(geo('pep', () => new THREE.CylinderGeometry(0.08, 0.08, 0.1, 10)), mat(0x8a1010), Math.cos(a) * r, 0.02, Math.sin(a) * r); g.add(s); } return g; },
  hammer() { const g = new THREE.Group(); const h = M(geo('box'), mat(0x6a6e78, { metalness: 0.8, roughness: 0.3 }), 0, 0.4, 0); h.scale.set(0.9, 0.4, 0.4); g.add(h);
    const s = M(geo('cyl', () => new THREE.CylinderGeometry(0.06, 0.06, 1, 10)), mat(0x7a4a22), 0, -0.1, 0); g.add(s); return g; },
  ufo() { const g = new THREE.Group(); const d = M(geo('sph'), mat(0x9aa4b2, { metalness: 0.85, roughness: 0.25 })); d.scale.set(1, 0.22, 1); g.add(d);
    const dome = M(geo('sph'), new THREE.MeshStandardMaterial({ color: 0x66ffcc, emissive: 0x22aa77, transparent: true, opacity: 0.75 }), 0, 0.12, 0); dome.scale.set(0.42, 0.3, 0.42); g.add(dome);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; g.add(M(geo('eye'), sharedAssets().glow(0x66ff99), Math.cos(a) * 0.46, -0.03, Math.sin(a) * 0.46)); } return g; },
  rod() { const g = new THREE.Group(); const r = M(geo('cyl'), mat(0xa8adb5, { metalness: 0.9, roughness: 0.25 })); r.scale.set(1.2, 1.6, 1.2); r.rotation.x = Math.PI / 2; g.add(r); return g; },
  mine() { const g = new THREE.Group(); g.add(M(geo('sph'), mat(0x2b2b2b, { metalness: 0.6 }))); for (let i = 0; i < 6; i++) { const s = M(geo('cone'), mat(0x2b2b2b), 0, 0, 0); const d = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]][i]; s.position.set(d[0] * 0.5, d[1] * 0.5, d[2] * 0.5); s.lookAt(d[0] * 2, d[1] * 2, d[2] * 2); s.rotateX(Math.PI / 2); g.add(s); }
    g.add(M(geo('eye'), sharedAssets().glow(0xff2010), 0, 0.5, 0)); return g; },
  candy() { const g = new THREE.Group(); g.add(M(geo('sph'), mat(0xff4fa8, { roughness: 0.2 }))); for (const s of [-1, 1]) { const c = M(geo('cone'), mat(0xff9ad0), s * 0.6, 0, 0); c.rotation.z = s * Math.PI / 2; c.scale.setScalar(1.8); g.add(c); } return g; },
  crystal() { const g = new THREE.Group(); const m = M(geo('oct', () => new THREE.OctahedronGeometry(0.5, 0)), new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x2288aa, metalness: 0.2, roughness: 0.1 })); m.scale.set(0.6, 1.4, 0.6); g.add(m); return g; },
};

// ---------------- definicje ----------------
const W = [];
const add = (o) => W.push(o);

// ===== BROŃ KOSMICZNA (+5) =====
add({ id: 'solarmirror', cat: 'space', ic: 'sun', name: 'Lustro słoneczne', desc: 'Skupione światło Słońca wypala szeroki pas – trzymaj RT', col: col(1, 0.85, 0.3), fire: 'hold', cursor: 0.07,
  hold(G, aim, dt, st) { beamWeapon(G, aim, dt, st, { col: col(1, 0.8, 0.3), width: 0.06, ang: 0.07, depth: 0.012, heat: 7, spark: P.FIRE }); } });
add({ id: 'ioncannon', cat: 'space', ic: 'beamBolt', name: 'Działo jonowe', desc: 'Naładowany pocisk jonowy z łukami wyładowań', col: col(0.4, 0.7, 1), fire: 'press', rate: 1.2, cursor: 0.07,
  press(G, aim) { const s = G.settings, R = aim.planet.R; const pr = fireMissile(G, aim, { mesh: sharedAssets().orb(0x5aa8ff, 2), mscale: 0.05, speed: 3, straight: true, onImpact: (G, pl, d) => {
    boom(G, pl, d, 0.06, 0.05, { hot: col(0.8, 0.9, 1), cool: col(0.2, 0.4, 1), ptype: P.ENERGY, flareCol: col(1.5, 2.5, 5), crack: true, ringCol: col(0.5, 0.7, 1) });
    const p = pl.localToWorld(d, 1.003); for (let i = 0; i < 8; i++) { const d2 = jitterDir(d, 0.12 * s.size); lightning(G, p, pl.localToWorld(d2, 1.003), R, col(0.6, 0.85, 2)); pl.damage.crackLine(d, d2, 0.004, 0.6, 0.003); } pl.lights = Math.max(0, pl.lights - 0.02); } });
    pr.onFly = (dt, self) => { G.fx.glowNow(self.pos, R * 0.25, col(0.8, 1.5, 3.5)); if (Math.random() < 0.5) G.fx.emit(P.ENERGY, self.pos, V().randomDirection().multiplyScalar(R * 0.1), { life: 0.4, s0: R * 0.04, s1: 0.001 }); }; G.audio.zap(); } });
add({ id: 'pulselaser', cat: 'space', ic: 'beam', name: 'Laser pulsacyjny', desc: 'Szybkie impulsy z orbity – ogień ciągły', col: col(1, 0.2, 0.5), fire: 'press', rate: 7, cursor: 0.03,
  press(G, aim) { const pl = aim.planet, R = pl.R; const d = jitterDir(aim.local, 0.01); const from = launchPoint(G, pl, d, 3.2), to = pl.localToWorld(d, 1); flashBeam(G, from, to, R * 0.01, col(1, 0.2, 0.5), 0.12);
    G.schedule(0.05, () => boom(G, pl, d, 0.018, 0.014, { debris: 3, sound: Math.random() < 0.4, ptype: P.FIRE, screenFlash: 0.05, shock: false })); G.audio.zap(); } });
add({ id: 'rods', cat: 'space', ic: 'rail', name: 'Pręty z niebios', desc: 'Wolframowe pręty spadające z orbity – głębokie, wąskie kratery', col: col(0.85, 0.88, 0.95), fire: 'press', rate: 1, cursor: 0.12,
  press(G, aim) { const s = G.settings, pl = aim.planet; const n = Math.round(3 + s.count * 0.8); const t = screenRight(G, pl, aim.local);
    for (let i = 0; i < n; i++) G.schedule(i * 0.15, () => { if (!alive(pl)) return; const d = step(aim.local, t, (i - (n - 1) / 2) * 0.035 * s.size); drop(G, pl, d, MODELS.rod(), 0.02, { speed: 3.5, dist: 5, tumble: false, trail: P.SMOKE,
      onImpact: (G, pl, dd) => boom(G, pl, dd, 0.025, 0.12, { rim: 0.02, crack: true, crackReach: 2.5, debris: 25, debrisSpeed: 2, fireball: 1.1 }) }); }); G.audio.launch(); } });
add({ id: 'sweeplaser', cat: 'space', ic: 'beamWide', name: 'Laser omiatający', desc: 'Wiązka sama przecina kontynent długim rowem', col: col(1, 0.1, 0.2), fire: 'press', rate: 0.4, cursor: 0.04,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings; const t = screenRight(G, pl, aim.local); const L = 0.9 * s.size; let a0 = -L / 2; const src = launchPoint(G, pl, aim.local, 3.5);
    actor(G, 3.2, (dt) => { if (!alive(pl)) return false; const a1 = Math.min(L / 2, a0 + dt * L / 3); const d = step(aim.local, t, a1); const hp = pl.localToWorld(d, 1);
      G.fx.beam(src, hp, R * 0.03, col(1, 0.1, 0.2), 2.2); G.fx.beam(src, hp, R * 0.01, col(1, 1, 1), 1.6); G.fx.glowNow(hp, R * 0.15, col(3, 0.6, 0.6));
      G.history.touch(); pl.damage.crackLine(step(aim.local, t, a0), d, 0.012 * s.size, 1, 0.03 * s.power); pl.damage.addHeat(d, 0.03, 3);
      G.fx.burst(P.FIRE, hp, pl.normalWorld(d), 6, R * 0.4, { life: 1, s0: R * 0.04, s1: R * 0.01, drag: 1.5 }); if (Math.random() < 0.4) G.fx.spawnDebris(hp, pl.normalWorld(d).multiplyScalar(R * rnd(0.3, 0.8)), R * rnd(0.005, 0.015), 2);
      pl.lights = Math.max(0, pl.lights - dt * 0.01); G.shake(0.05); G.audio.loop('beam', true, 'beam'); a0 = a1; }, () => G.audio.loop('beam', false)); } });

// ===== POCISKI (+4) =====
add({ id: 'bunker', cat: 'missiles', ic: 'drill', name: 'Pocisk penetrujący', desc: 'Wbija się głęboko i wybucha pod ziemią', col: col(0.7, 0.7, 0.75), fire: 'press', rate: 1.2, cursor: 0.06,
  press(G, aim) { fireMissile(G, aim, { mscale: 0.035, speed: 2, onImpact: (G, pl, d) => { boom(G, pl, d, 0.012, 0.03, { fireball: 0.5, debris: 4 }); G.schedule(0.9, () => boom(G, pl, d, 0.055, 0.12, { rim: 0.05, crack: true, crackBranches: 7, debris: 50, debrisSpeed: 1.8, smokeType: P.DUST, boom: 1.5 })); } }); G.audio.launch(); } });
add({ id: 'cruise', cat: 'missiles', ic: 'torpedo', name: 'Pocisk manewrujący', desc: 'Leci nisko nad ziemią od horyzontu', col: col(1, 0.6, 0.3), fire: 'press', rate: 2, cursor: 0.05,
  press(G, aim) { const pl = aim.planet; const t = tangent(aim.local); const sd = step(aim.local, t, 0.7); const start = pl.localToWorld(sd, 1.04);
    fireMissile(G, aim, { start, mscale: 0.025, speed: 1.8, onImpact: (G, pl, d) => boom(G, pl, d, 0.04, 0.035, { debris: 14 }) }); G.audio.launch(); } });
add({ id: 'emp', cat: 'missiles', ic: 'lightning', name: 'Bomba EMP', desc: 'Gasi światła miast w ogromnym promieniu', col: col(0.5, 0.8, 1), fire: 'press', rate: 0.6, cursor: 0.3,
  press(G, aim) { fireMissile(G, aim, { mesh: sharedAssets().orb(0x80c0ff, 1), mscale: 0.03, speed: 1.6, onImpact: (G, pl, d) => { const s = G.settings, R = pl.R; pl.addEvent(d, G.time, 0, 0.3 * s.size, 2, 0.6, 3); pl.addEvent(d, G.time, 5, 0.3 * s.size, 2, 0, 1);
    G.fx.ringWave(pl.localToWorld(d, 1.01), pl.normalWorld(d), R * 0.9 * s.size, 2, col(0.5, 0.8, 1.6), 1.5); G.fx.flare(pl.localToWorld(d, 1.02), R * 1.2, col(1.5, 2.5, 4), 0.6);
    G.history.touch(); pl.damage.scorch(d, 0.3 * s.size, 0.15); pl.lights = Math.max(0, pl.lights - 0.25 * s.power); for (let i = 0; i < 14; i++) { const d2 = jitterDir(d, 0.3 * s.size); lightning(G, pl.localToWorld(d, 1.01), pl.localToWorld(d2, 1.003), R, col(0.6, 0.9, 2)); }
    G.render.addFlash(0.8, col(0.6, 0.8, 1)); G.audio.zap(); G.toast('EMP – miasta gasną'); } }); G.audio.launch(); } });
add({ id: 'thermobaric', cat: 'missiles', ic: 'fire', name: 'Bomba paliwowo-powietrzna', desc: 'Chmura paliwa, potem ogromna kula ognia', col: col(1, 0.5, 0.1), fire: 'press', rate: 0.7, cursor: 0.12,
  press(G, aim) { fireMissile(G, aim, { mscale: 0.035, speed: 1.4, onImpact: (G, pl, d) => { const R = pl.R, s = G.settings; G.fx.burst(P.DUST, pl.localToWorld(d, 1), pl.normalWorld(d), 50, R * 0.3 * s.size, { life: 2, s0: R * 0.03, s1: R * 0.1, drag: 2, spread: 1 });
    G.schedule(0.8, () => boom(G, pl, d, 0.11, 0.02, { scorchExt: 3, scorch: 1, heat: 6, fireball: 2.2, fbInt: 3.5, depth: 0.02, rays: 0, debris: 20, shell: true, boom: 1.6 })); } }); G.audio.launch(); } });

// ===== OBIEKTY KOSMICZNE (+5) =====
add({ id: 'ironroid', cat: 'objects', ic: 'rock', name: 'Asteroida żelazna', desc: 'Ciężka metaliczna skała – głęboki krater, iskry', col: col(0.6, 0.6, 0.65), fire: 'press', rate: 1, cursor: 0.08,
  press(G, aim) { const s = G.settings, sz = 0.03 * s.size; impactor(G, aim, { size: sz, speed: 1.8, onImpact: (G, pl, d) => explode(G, pl, d, { ang: sz * 2.4, depth: sz * 4 * s.power, rim: 0.04, crack: true, debris: 30, pmul: 1.5, ptype: P.SPARK }) }); } });
add({ id: 'shower', cat: 'objects', ic: 'swarm', name: 'Rój meteorów', desc: 'Kilkadziesiąt meteorów spada na pół globu', col: col(1, 0.6, 0.3), fire: 'press', rate: 0.3, cursor: 0.5,
  press(G, aim) { const s = G.settings, pl = aim.planet, n = Math.round(20 + s.count * 6); for (let i = 0; i < n; i++) G.schedule(i * 0.12 + Math.random() * 0.3, () => { if (!alive(pl)) return; const sz = 0.008 * s.size * rnd(0.6, 1.6);
    impactor(G, { planet: pl, local: jitterDir(aim.local, 0.9) }, { size: sz, speed: rnd(1.6, 2.4), dist: rnd(4, 7), onImpact: (G, pl, d) => explode(G, pl, d, { ang: sz * 3, depth: sz * 2 * s.power, debris: 4, sound: Math.random() < 0.25 }) }); }); } });
add({ id: 'icemoon', cat: 'objects', ic: 'moon', name: 'Lodowy księżyc', desc: 'Zamarznięty księżyc – fala pary i lodu', col: C.ice, fire: 'press', rate: 0.2, cursor: 0.35,
  press(G, aim) { bodyImpact(G, aim, 'kryos', 0.2 * G.settings.size, G.settings.power); } });
add({ id: 'rogue', cat: 'objects', ic: 'collide', name: 'Wędrująca planeta', desc: 'Ogromna planeta-włóczęga – koniec świata', col: col(1, 0.4, 0.2), fire: 'press', rate: 0.15, cursor: 0.6,
  press(G, aim) { bodyImpact(G, aim, 'pyros', 0.85 * G.settings.size, G.settings.power * 2); } });
add({ id: 'neutron', cat: 'objects', ic: 'star', name: 'Gwiazda neutronowa', desc: 'Przelatuje obok – siły pływowe rozrywają skorupę', col: col(0.7, 0.8, 1), fire: 'press', rate: 0.2, cursor: 0.3,
  press(G, aim) { const pl = aim.planet, s = G.settings; G.actors.push(new GravityWell(G, pl, aim.local, s.power * s.size * 2.2)); const segs = pl.damage.crackNetwork(aim.local, 0.9, 0.008, 1, 10, 0.01 * s.power);
    let i = 0; actor(G, 6, () => { if (!alive(pl)) return false; for (let k = 0; k < 4 && i < segs.length; k++, i++) { G.history.touch(); pl.damage.crackLine(segs[i][0], segs[i][1], segs[i][2], 1, 0.01 * s.power); pl.damage.addHeat(segs[i][1], 0.02, 1); } G.shake(0.1); });
    pl.addDamage(0.08 * s.power); G.render.addFlash(1, col(0.8, 0.9, 1)); G.audio.rumble(6, 0.5); } });

// ===== KATAKLIZMY (+5) =====
function ringFront(G, pl, d, speed, maxA, onStep, end) { let r0 = 0; actor(G, maxA / speed + 1, (dt, a) => { if (!alive(pl)) return false; const r1 = Math.min(maxA, speed * a.age); onStep(r0, r1); r0 = r1; if (r1 >= maxA) return false; }, end); }
add({ id: 'tsunami', cat: 'cataclysm', ic: 'wave', name: 'Megatsunami', desc: 'Fala zalewa wybrzeża – gasną miasta nad morzem', col: col(0.3, 0.6, 1), fire: 'press', rate: 0.3, cursor: 0.1,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings; boom(G, pl, aim.local, 0.04, 0.03, { smokeType: P.STEAM, hot: col(0.8, 0.9, 1), cool: col(0.3, 0.5, 1), ptype: P.ICE });
    pl.addEvent(aim.local, G.time, 0, 0.05, 1.5, 0.25, 10);
    ringFront(G, pl, aim.local, 0.25, 1.4 * s.size, (r0, r1) => { for (let k = 0; k < 8; k++) { const d = step(aim.local, tangent(aim.local), r1); const p = pl.localToWorld(d, 1.002); G.fx.burst(P.STEAM, p, pl.normalWorld(d), 2, R * 0.05, { life: 2, s0: R * 0.02, s1: R * 0.06, drag: 1 }); }
      G.history.touch(); pl.damage.scorchRing(aim.local, r0, r1, 0.05, 0.001); pl.lights = Math.max(0, pl.lights - 0.004 * s.power); }); G.audio.rumble(5, 0.4); } });
add({ id: 'hurricanes', cat: 'cataclysm', ic: 'storm', name: 'Seria huraganów', desc: 'Kilka superhuraganów naraz', col: col(0.7, 0.85, 1), fire: 'press', rate: 0.3, cursor: 0.4,
  press(G, aim) { const pl = aim.planet; if (!pl.clouds) { G.toast('Ta planeta nie ma chmur'); return; } for (let i = 0; i < 4; i++) { const d = i ? jitterDir(aim.local, 0.5) : aim.local.clone(); pl.storms.push({ dir: d, power: 0.25 * G.settings.size, start: G.time + i * 0.5, end: G.time + 30 }); pl.addEvent(d, G.time, 6, 0.18 * G.settings.size, 1, 0, 25); } while (pl.storms.length > 6) pl.storms.shift(); G.audio.rumble(3, 0.25); } });
add({ id: 'iceage', cat: 'cataclysm', ic: 'snow', name: 'Epoka lodowcowa', desc: 'Lód rozrasta się od biegunów na całą planetę', col: C.ice, fire: 'press', rate: 0.15, cursor: 0,
  press(G, aim) { const pl = aim.planet; G.toast('Nadchodzi epoka lodowcowa'); actor(G, 14, (dt, a) => { if (!alive(pl)) return false; const lat = Math.PI / 2 - a.age * 0.12; for (let k = 0; k < 10; k++) { const lo = Math.random() * 6.283, la = (Math.random() < 0.5 ? 1 : -1) * (lat + Math.random() * 0.25); const d = V(Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)); G.history.touch(); pl.damage.freeze(d, 0.12, dt * 6); }
    pl.lights = Math.max(0, pl.lights - dt * 0.006); pl.atmoHealth = Math.max(0.4, pl.atmoHealth - dt * 0.004); }); G.audio.rumble(2, 0.2); } });
add({ id: 'firering', cat: 'cataclysm', ic: 'volcano', name: 'Pierścień ognia', desc: 'Krąg superwulkanów wybucha jednocześnie', col: col(1, 0.3, 0.05), fire: 'press', rate: 0.2, cursor: 0.3,
  press(G, aim) { const pl = aim.planet, s = G.settings; const t = tangent(aim.local); for (let i = 0; i < 6; i++) { const tt = t.clone().applyAxisAngle(aim.local, i / 6 * Math.PI * 2); G.schedule(i * 0.3, () => { if (alive(pl)) G.actors.push(volcano(G, pl, step(aim.local, tt, 0.22 * s.size), s.size * 0.7, s.power)); }); } } });
add({ id: 'rift', cat: 'cataclysm', ic: 'crackPlanet', name: 'Ryft kontynentalny', desc: 'Planeta pęka wzdłuż ogromnej szczeliny z lawą', col: col(1, 0.45, 0.1), fire: 'press', rate: 0.2, cursor: 0.05,
  press(G, aim) { const pl = aim.planet, s = G.settings; const t = screenRight(G, pl, aim.local); let a0 = 0, a1 = 0; const L = 2.4;
    actor(G, 6, (dt) => { if (!alive(pl)) return false; const n0 = Math.min(L / 2, a0 + dt * 0.5), n1 = Math.max(-L / 2, a1 - dt * 0.5);
      G.history.touch(); pl.damage.crackLine(step(aim.local, t, a0), step(aim.local, t, n0), 0.02 * s.size, 1, 0.04 * s.power); pl.damage.crackLine(step(aim.local, t, a1), step(aim.local, t, n1), 0.02 * s.size, 1, 0.04 * s.power);
      for (const a of [n0, n1]) { const d = step(aim.local, t, a); pl.damage.addHeat(d, 0.03, 2); if (Math.random() < 0.5) G.fx.burst(P.LAVA, pl.localToWorld(d, 1), pl.normalWorld(d), 5, pl.R * 0.2, { life: 1.5, s0: pl.R * 0.02, s1: pl.R * 0.005, acc: pl.normalWorld(d).multiplyScalar(-pl.R * 0.3) }); }
      a0 = n0; a1 = n1; G.shake(0.1); pl.addDamage(dt * 0.02 * s.power); }); G.audio.rumble(6, 0.6); G.audio.crack(); } });

// ===== BROŃ FANTASTYCZNA (+5) =====
add({ id: 'fireball', cat: 'fantasy', ic: 'fire', name: 'Kula ognia czarodzieja', desc: 'Magiczna kula ognia – pożar rozlewa się po okolicy', col: col(1, 0.45, 0.1), fire: 'press', rate: 1, cursor: 0.1,
  press(G, aim) { const R = aim.planet.R; const pr = fireMissile(G, aim, { mesh: sharedAssets().orb(0xff7020, 2), mscale: 0.05, speed: 1.5, straight: true, onImpact: (G, pl, d) => { boom(G, pl, d, 0.07, 0.03, { scorchExt: 3, heat: 5, fireball: 2 });
    actor(G, 4, (dt, a) => { if (!alive(pl)) return false; const dd = jitterDir(d, 0.05 + a.age * 0.04); G.history.touch(); pl.damage.scorch(dd, 0.03, 0.5); pl.damage.addHeat(dd, 0.03, 0.6); G.fx.burst(P.FIRE, pl.localToWorld(dd, 1), pl.normalWorld(dd), 2, R * 0.03, { life: 1.4, s0: R * 0.03, s1: R * 0.01 }); }); } });
    pr.onFly = (dt, self) => { G.fx.emit(P.FIRE, self.pos, V().randomDirection().multiplyScalar(R * 0.08), { life: 0.5, s0: R * 0.06, s1: R * 0.01 }); G.fx.glowNow(self.pos, R * 0.3, col(3, 1.2, 0.4)); }; G.audio.launch(); } });
add({ id: 'wormhole', cat: 'fantasy', ic: 'portal', name: 'Tunel czasoprzestrzenny', desc: 'Wyrywa idealnie okrągłą dziurę głęboko w planetę', col: col(0.6, 0.4, 1), fire: 'press', rate: 0.4, cursor: 0.08,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings, d = aim.local.clone(); const p = pl.localToWorld(d, 1.01), n = pl.normalWorld(d);
    actor(G, 2.2, (dt, a) => { G.fx.ringWave(p, n, R * 0.12 * s.size * (1 + Math.sin(a.age * 9) * 0.1), 0.2, col(0.7, 0.4, 1.6), 1.2); G.fx.glowNow(p, R * 0.25, col(1.5, 0.8, 3)); G.fx.burst(P.PURPLE, p, n, 4, -R * 0.4, { life: 0.7, s0: R * 0.02, s1: 0.001 }); },
      () => { if (!alive(pl)) return; explode(G, pl, d, { ang: 0.06 * s.size, depth: Math.min(0.9, 0.5 * s.power), noRim: true, scorch: 0.1, rays: 0, heat: 2, ptype: P.PURPLE, hot: col(1, 0.9, 1), cool: col(0.5, 0.2, 1), smoke: false, debris: 40, integ: 0.04 * s.power, flareCol: col(2, 1, 4) }); });
    G.audio.rumble(3, 0.3); } });
add({ id: 'darkmatter', cat: 'fantasy', ic: 'blackhole', name: 'Bomba ciemnej materii', desc: 'Niewidzialna implozja – wszystko zapada się do środka', col: col(0.35, 0.2, 0.6), fire: 'press', rate: 0.4, cursor: 0.15,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings, d = aim.local.clone(); const p = pl.localToWorld(d, 1.0), n = pl.normalWorld(d);
    actor(G, 1.6, () => { for (let i = 0; i < 6; i++) { const q = pl.localToWorld(jitterDir(d, 0.15 * s.size), 1.01); G.fx.emit(P.PURPLE, q, p.clone().sub(q).multiplyScalar(2), { life: 0.5, s0: R * 0.02, s1: 0.001 }); } G.shake(0.04); },
      () => { if (!alive(pl)) return; explode(G, pl, d, { ang: 0.14 * s.size, depth: 0.25 * s.power, noRim: true, rays: 0, scorch: 1, scorchExt: 1.2, ptype: P.PURPLE, hot: col(0.4, 0.2, 0.6), cool: col(0.05, 0, 0.1), fbInt: 1, flareCol: col(0.5, 0.2, 1), screenFlash: 0.4, flashCol: col(0.2, 0, 0.4), debris: 30, debrisSpeed: -0.5, integ: 0.05 * s.power }); });
    G.audio.rumble(4, 0.4); } });
add({ id: 'crystal', cat: 'fantasy', ic: 'crystal', name: 'Kryształowa plaga', desc: 'Lodowe kryształy rozrastają się po powierzchni', col: col(0.6, 0.95, 1), fire: 'press', rate: 0.5, cursor: 0.2,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings, d = aim.local.clone(); actor(G, 6, (dt, a) => { if (!alive(pl)) return false; for (let k = 0; k < 3; k++) { const dd = jitterDir(d, Math.min(0.35, a.age * 0.06) * s.size); G.history.touch(); pl.damage.freeze(dd, 0.025, 1.5); pl.damage.raise(dd, 0.008, 0.004);
    G.fx.burst(P.ICE, pl.localToWorld(dd, 1), pl.normalWorld(dd), 3, R * 0.08, { life: 2, s0: R * 0.015, s1: R * 0.03, drag: 1 }); } pl.lights = Math.max(0, pl.lights - dt * 0.004); }); G.audio.zap(); } });
add({ id: 'timebomb', cat: 'fantasy', ic: 'hourglass', name: 'Bomba zegarowa', desc: 'Odlicza 5 sekund, potem potężny wybuch', col: col(1, 0.2, 0.1), fire: 'press', rate: 0.5, cursor: 0.15,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings, d = aim.local.clone(); const m = MODELS.mine(); m.scale.setScalar(R * 0.03); G.scene.add(m); let last = 6;
    actor(G, 5, (dt, a) => { if (!alive(pl)) return false; m.position.copy(pl.localToWorld(d, 1.02)); const left = Math.ceil(5 - a.age); if (left !== last) { last = left; G.toast('Bomba: ' + left); G.audio.ui('move'); } G.fx.glowNow(m.position, R * (0.05 + 0.05 * Math.abs(Math.sin(a.age * (3 + a.age * 2)))), col(3, 0.3, 0.2)); },
      () => { G.scene.remove(m); if (alive(pl)) nukeBlast(G, pl, d, 0.12 * s.size, s.power * 1.2, false); }); } });

// ===== BOMBARDOWANIE (11) =====
const smallBoom = (ang, dep, ex) => (G, pl, d) => boom(G, pl, d, ang, dep, Object.assign({ debris: 5, sound: Math.random() < 0.35 }, ex || {}));
add({ id: 'carpet', cat: 'bombard', ic: 'line', name: 'Bombardowanie dywanowe', desc: 'Długi pas wybuchów w poprzek ekranu', col: C.fire, fire: 'press', rate: 0.5, cursor: 0.05,
  press(G, aim) { const pl = aim.planet, s = G.settings, t = screenRight(G, pl, aim.local), n = Math.round(14 + s.count * 3); for (let i = 0; i < n; i++) G.schedule(i * 0.08, () => { if (!alive(pl)) return; const d = jitterDir(step(aim.local, t, (i / (n - 1) - 0.5) * 0.7 * s.size), 0.015); smallBoom(0.028, 0.02)(G, pl, d); }); G.audio.launch(); } });
add({ id: 'gridbomb', cat: 'bombard', ic: 'grid', name: 'Siatka zagłady', desc: 'Kratownica wybuchów 5 × 5', col: C.orange, fire: 'press', rate: 0.4, cursor: 0.2,
  press(G, aim) { const pl = aim.planet, s = G.settings, t = screenRight(G, pl, aim.local), u = aim.local.clone().cross(t).normalize(); let k = 0;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const dl = k++ * 0.05; G.schedule(dl, () => { if (!alive(pl)) return; const d = step(step(aim.local, t, i * 0.06 * s.size), u, j * 0.06 * s.size); smallBoom(0.03, 0.025)(G, pl, d); }); } G.audio.launch(); } });
add({ id: 'spiral', cat: 'bombard', ic: 'spiral', name: 'Spirala ognia', desc: 'Wybuchy układają się w rosnącą spiralę', col: col(1, 0.5, 0.2), fire: 'press', rate: 0.4, cursor: 0.25,
  press(G, aim) { const pl = aim.planet, s = G.settings, t = tangent(aim.local), n = 36; for (let i = 0; i < n; i++) G.schedule(i * 0.06, () => { if (!alive(pl)) return; const tt = t.clone().applyAxisAngle(aim.local, i * 0.55); smallBoom(0.022, 0.018)(G, pl, step(aim.local, tt, i / n * 0.3 * s.size)); }); } });
add({ id: 'ringbomb', cat: 'bombard', ic: 'ringBomb', name: 'Pierścień wybuchów', desc: 'Krąg jednoczesnych wybuchów i uderzenie w środek', col: col(1, 0.7, 0.3), fire: 'press', rate: 0.5, cursor: 0.2,
  press(G, aim) { const pl = aim.planet, s = G.settings, t = tangent(aim.local); for (let i = 0; i < 12; i++) { const tt = t.clone().applyAxisAngle(aim.local, i / 12 * 6.283); smallBoom(0.03, 0.025)(G, pl, step(aim.local, tt, 0.15 * s.size)); } G.schedule(0.6, () => boom(G, pl, aim.local, 0.07, 0.06, { crack: true, shell: true })); } });
add({ id: 'cluster', cat: 'bombard', ic: 'cluster', name: 'Bomba kasetowa', desc: 'Rozpada się w powietrzu na dziesiątki ładunków', col: C.fire, fire: 'press', rate: 0.8, cursor: 0.18,
  press(G, aim) { const pl = aim.planet, s = G.settings; const pr = fireMissile(G, aim, { mscale: 0.04, speed: 1.2, onImpact: () => {} }); const base = pr.onFly; let split = false;
    pr.onFly = (dt, self) => { base(dt, self); if (!split && self.t > 0.6) { split = true; self.destroy(); const n = Math.round(18 + s.count * 3); for (let i = 0; i < n; i++) fireMissile(G, { planet: pl, local: jitterDir(aim.local, 0.17 * s.size) }, { start: self.pos.clone(), mscale: 0.012, speed: rnd(1.4, 2.2), straight: true, onImpact: smallBoom(0.018, 0.012) }); G.fx.flare(self.pos, pl.R * 0.2, col(3, 2, 1), 0.2); G.audio.impact(0.4); } }; G.audio.launch(); } });
add({ id: 'artillery', cat: 'bombard', ic: 'salvo', name: 'Ostrzał artyleryjski', desc: 'Trzymaj RT – pociski spadają wokół kursora', col: col(1, 0.6, 0.25), fire: 'hold', cursor: 0.1,
  hold(G, aim, dt, st) { const pl = aim.planet; if (!aim.hit) return; st.t = (st.t ?? 0) + dt; while (st.t > 0.09) { st.t -= 0.09; const d = jitterDir(aim.local, 0.1 * G.settings.size); fireMissile(G, { planet: pl, local: d }, { mscale: 0.012, speed: 3, dist: 3, onImpact: smallBoom(0.02, 0.015) }); } G.input.rumble(0.2, 0.3, 60); } });
add({ id: 'napalm', cat: 'bombard', ic: 'fire', name: 'Napalm', desc: 'Płonący pas ognia wzdłuż linii zrzutu', col: col(1, 0.45, 0.05), fire: 'press', rate: 0.5, cursor: 0.06,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings, t = screenRight(G, pl, aim.local); for (let i = 0; i < 24; i++) G.schedule(i * 0.05, () => { if (!alive(pl)) return; const d = step(aim.local, t, (i / 23 - 0.5) * 0.6 * s.size);
    G.history.touch(); pl.damage.scorch(d, 0.035, 0.9); pl.damage.addHeat(d, 0.035, 2); G.fx.burst(P.FIRE, pl.localToWorld(d, 1), pl.normalWorld(d), 10, R * 0.08, { life: 2.5, s0: R * 0.04, s1: R * 0.015, drag: 1 }); G.fx.burst(P.SMOKE, pl.localToWorld(d, 1), pl.normalWorld(d), 4, R * 0.05, { life: 8, s0: R * 0.03, s1: R * 0.12, drag: 0.5 }); pl.lights = Math.max(0, pl.lights - 0.003); });
    G.audio.explosion(0.6); } });
add({ id: 'drillbomb', cat: 'bombard', ic: 'drill', name: 'Wiertło planetarne', desc: 'Wierci coraz głębiej aż do jądra', col: col(0.8, 0.7, 0.5), fire: 'press', rate: 0.3, cursor: 0.05,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings, d = aim.local.clone(); let tot = 0; actor(G, 6, (dt) => { if (!alive(pl)) return false; G.history.touch(); pl.damage.crater(d, 0.03 * s.size, dt * 0.12 * s.power, { rim: dt * 0.01, scorch: 0.2, rays: 0, heat: dt * 6 }); tot += dt;
    G.fx.burst(P.DUST, pl.localToWorld(d, 1), pl.normalWorld(d), 4, R * 0.3, { life: 1.5, s0: R * 0.02, s1: R * 0.05, drag: 1 }); G.fx.burst(P.SPARK, pl.localToWorld(d, 1), pl.normalWorld(d), 6, R * 0.4, { life: 0.6, s0: R * 0.008, s1: 0.001 });
    if (Math.random() < 0.3) G.fx.spawnDebris(pl.localToWorld(d, 1), pl.normalWorld(d).multiplyScalar(R * rnd(0.2, 0.6)), R * rnd(0.004, 0.01), 2); pl.addDamage(dt * 0.01 * s.power); G.shake(0.05); G.input.rumble(0.4, 0.6, 50); },
    () => { if (alive(pl) && s.power * s.size > 2.5) G.queueShatter(pl, 'explode', { power: 0.8 }); }); G.audio.rumble(6, 0.4); } });
add({ id: 'starfall', cat: 'bombard', ic: 'meteor', name: 'Deszcz gwiazd', desc: 'Trzymaj RT – meteory spadają tam, gdzie celujesz', col: col(1, 0.8, 0.5), fire: 'hold', cursor: 0.1,
  hold(G, aim, dt, st) { const pl = aim.planet, s = G.settings; if (!aim.hit) return; st.t = (st.t ?? 0) + dt; while (st.t > 0.18) { st.t -= 0.18; const sz = 0.01 * s.size * rnd(0.6, 1.4); impactor(G, { planet: pl, local: jitterDir(aim.local, 0.08 * s.size) }, { size: sz, speed: 2.4, dist: 4, onImpact: (G, pl, d) => explode(G, pl, d, { ang: sz * 3, depth: sz * 2 * s.power, debris: 4, sound: Math.random() < 0.4 }) }); } } });
add({ id: 'depthcharge', cat: 'bombard', ic: 'drop', name: 'Bomby głębinowe', desc: 'Wybuchy wody – gejzery pary nad oceanem', col: col(0.4, 0.7, 1), fire: 'press', rate: 0.6, cursor: 0.12,
  press(G, aim) { const pl = aim.planet, s = G.settings; for (let i = 0; i < 8; i++) G.schedule(i * 0.2, () => { if (!alive(pl)) return; const d = jitterDir(aim.local, 0.1 * s.size); boom(G, pl, d, 0.03, 0.02, { smokeType: P.STEAM, hot: col(0.9, 0.95, 1), cool: col(0.4, 0.6, 0.9), ptype: P.ICE, debris: 2, sound: i % 2 === 0, scorch: 0.2 }); G.fx.burst(P.STEAM, pl.localToWorld(d, 1), pl.normalWorld(d), 30, pl.R * 0.4, { life: 3, s0: pl.R * 0.02, s1: pl.R * 0.08, drag: 1, spread: 0.2 }); }); } });
add({ id: 'minefield', cat: 'bombard', ic: 'bomb', name: 'Pole minowe', desc: 'Rozrzuca miny, które wybuchają jedna po drugiej', col: col(1, 0.2, 0.1), fire: 'press', rate: 0.3, cursor: 0.2,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings; const mines = []; for (let i = 0; i < 12; i++) { const d = jitterDir(aim.local, 0.18 * s.size); const m = MODELS.mine(); m.scale.setScalar(R * 0.012); G.scene.add(m); mines.push({ d, m }); }
    let i = 0, t = 0; actor(G, 8, (dt, a) => { for (const q of mines) if (q.m.parent) { q.m.position.copy(pl.localToWorld(q.d, 1.005)); G.fx.glowNow(q.m.position, R * 0.02 * (1 + Math.sin(a.age * 8)), col(3, 0.3, 0.2)); }
      if (a.age > 2.5) { t += dt; while (t > 0.25 && i < mines.length) { t -= 0.25; const q = mines[i++]; G.scene.remove(q.m); if (alive(pl)) smallBoom(0.035, 0.03, { sound: true })(G, pl, q.d); } } if (i >= mines.length && a.age > 2.6) return false; }, () => mines.forEach(q => G.scene.remove(q.m))); } });

// ===== ŻYWIOŁY I NATURA (11) =====
add({ id: 'tornadoes', cat: 'nature', ic: 'tornado', name: 'Rój tornad', desc: 'Kilka tornad wędruje po powierzchni, zostawiając ślady', col: col(0.75, 0.7, 0.6), fire: 'press', rate: 0.3, cursor: 0.2,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings; const T = []; for (let i = 0; i < 5; i++) T.push({ d: jitterDir(aim.local, 0.12 * s.size), t: tangent(aim.local) });
    actor(G, 10, (dt) => { if (!alive(pl)) return false; for (const o of T) { o.t.applyAxisAngle(o.d, rnd(-1, 1) * dt * 2); const nd = step(o.d, o.t, dt * 0.03); o.t = tangent(nd, o.t); G.history.touch(); pl.damage.crackLine(o.d, nd, 0.004, 0.3, 0.0005); pl.damage.scorch(nd, 0.01, 0.15); o.d = nd;
      const p = pl.localToWorld(o.d, 1), n = pl.normalWorld(o.d); for (let k = 0; k < 3; k++) { const h = Math.random(); G.fx.emit(P.DUST, p.clone().addScaledVector(n, R * 0.06 * h), n.clone().multiplyScalar(R * 0.05).add(V().randomDirection().multiplyScalar(R * 0.02)), { life: 1.2, s0: R * (0.004 + h * 0.012), s1: R * (0.01 + h * 0.02), drag: 1, alpha: 0.6 }); } } pl.lights = Math.max(0, pl.lights - dt * 0.002); }); G.audio.rumble(4, 0.2); } });
add({ id: 'thunder', cat: 'nature', ic: 'lightning', name: 'Burza piorunów', desc: 'Setki piorunów uderzają w okolicę', col: col(0.8, 0.85, 1), fire: 'press', rate: 0.4, cursor: 0.2,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings; let t = 0; actor(G, 6, (dt) => { if (!alive(pl)) return false; t += dt; while (t > 0.07) { t -= 0.07; const d = jitterDir(aim.local, 0.2 * s.size); const p = pl.localToWorld(d, 1); lightning(G, pl.localToWorld(d, 1.06), p, R, col(0.8, 0.9, 2.5));
    G.history.touch(); pl.damage.scorch(d, 0.008, 0.6); pl.damage.addHeat(d, 0.008, 1); pl.addEvent(d, G.time, 5, 0.02, 1, 0, 0.3); G.fx.flare(p, R * 0.06, col(1.5, 1.8, 3), 0.15); if (Math.random() < 0.2) G.audio.zap(); } }); } });
add({ id: 'hail', cat: 'nature', ic: 'hail', name: 'Gradobicie', desc: 'Lodowe kule dziurawią powierzchnię', col: C.ice, fire: 'press', rate: 0.5, cursor: 0.2,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings; let t = 0; actor(G, 5, (dt) => { if (!alive(pl)) return false; t += dt; while (t > 0.03) { t -= 0.03; const d = jitterDir(aim.local, 0.2 * s.size); G.history.touch(); pl.damage.crater(d, 0.004, 0.003 * s.power, { rim: 0.001, scorch: 0, rays: 0 }); pl.damage.freeze(d, 0.008, 0.4);
    G.fx.burst(P.ICE, pl.localToWorld(d, 1), pl.normalWorld(d), 2, R * 0.05, { life: 0.8, s0: R * 0.006, s1: R * 0.002 }); } }); } });
add({ id: 'acidrain', cat: 'nature', ic: 'acid', name: 'Kwaśny deszcz', desc: 'Zielone opady trawią powierzchnię i atmosferę', col: C.green, fire: 'press', rate: 0.4, cursor: 0.25,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings; actor(G, 7, (dt) => { if (!alive(pl)) return false; for (let k = 0; k < 6; k++) { const d = jitterDir(aim.local, 0.25 * s.size); const p = pl.localToWorld(d, 1.04); G.fx.emit(P.GREEN, p, pl.normalWorld(d).multiplyScalar(-R * 0.15), { life: 0.3, s0: R * 0.006, s1: R * 0.002 });
    G.history.touch(); pl.damage.scorch(d, 0.02, 0.08); pl.damage.crater(d, 0.01, 0.0015 * s.power, { rim: 0, scorch: 0, rays: 0 }); } pl.atmoHealth = Math.max(0.2, pl.atmoHealth - dt * 0.006); pl.lights = Math.max(0, pl.lights - dt * 0.004); }); } });
add({ id: 'sandstorm', cat: 'nature', ic: 'dust', name: 'Burza piaskowa', desc: 'Pył zasłania niebo i zasypuje miasta', col: col(0.9, 0.75, 0.45), fire: 'press', rate: 0.3, cursor: 0.3,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings; const t = tangent(aim.local); actor(G, 9, (dt, a) => { if (!alive(pl)) return false; const c = step(aim.local, t, a.age * 0.04); for (let k = 0; k < 8; k++) { const d = jitterDir(c, 0.2 * s.size); G.fx.emit(P.DUST, pl.localToWorld(d, 1.01), tangent(d, t).multiplyScalar(R * 0.08).add(pl.normalWorld(d).multiplyScalar(R * 0.01)), { life: 3, s0: R * 0.03, s1: R * 0.09, drag: 0.4, alpha: 0.5 }); }
    G.history.touch(); pl.damage.scorch(c, 0.2 * s.size, dt * 0.04); pl.dust += dt * 0.004; pl.lights = Math.max(0, pl.lights - dt * 0.003); }); } });
add({ id: 'flood', cat: 'nature', ic: 'drop', name: 'Wielka powódź', desc: 'Woda rozlewa się po lądzie', col: col(0.3, 0.55, 1), fire: 'press', rate: 0.3, cursor: 0.15,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings; ringFront(G, pl, aim.local, 0.07, 0.45 * s.size, (r0, r1) => { for (let k = 0; k < 6; k++) { const d = step(aim.local, tangent(aim.local), r1); G.fx.burst(P.ICE, pl.localToWorld(d, 1.002), pl.normalWorld(d), 2, R * 0.02, { life: 1.5, s0: R * 0.015, s1: R * 0.03, drag: 1, alpha: 0.6 }); }
    G.history.touch(); pl.damage.scorchRing(aim.local, r0, r1, 0.08, 0.0015); pl.lights = Math.max(0, pl.lights - 0.002 * s.power); }); G.audio.rumble(2, 0.2); } });
add({ id: 'landslide', cat: 'nature', ic: 'quake', name: 'Lawina skalna', desc: 'Zbocza osuwają się, skały toczą się w dół', col: col(0.7, 0.55, 0.4), fire: 'press', rate: 0.6, cursor: 0.1,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings, t = tangent(aim.local); let a0 = 0; actor(G, 3, (dt) => { if (!alive(pl)) return false; const a1 = a0 + dt * 0.06 * s.size; const d0 = step(aim.local, t, a0), d1 = step(aim.local, t, a1); G.history.touch(); pl.damage.crackLine(d0, d1, 0.03 * s.size, 0.6, 0.006 * s.power);
    for (let k = 0; k < 3; k++) G.fx.spawnDebris(pl.localToWorld(jitterDir(d1, 0.02), 1.003), tangent(d1, t).multiplyScalar(R * rnd(0.05, 0.15)).add(pl.normalWorld(d1).multiplyScalar(R * 0.05)), R * rnd(0.003, 0.008), 2); G.fx.burst(P.DUST, pl.localToWorld(d1, 1), pl.normalWorld(d1), 5, R * 0.05, { life: 3, s0: R * 0.02, s1: R * 0.06, drag: 1 }); G.shake(0.04); a0 = a1; }); G.audio.rumble(3, 0.3); } });
add({ id: 'geysers', cat: 'nature', ic: 'drop', name: 'Pole gejzerów', desc: 'Wrzące gejzery wybuchają z ziemi', col: col(0.85, 0.95, 1), fire: 'press', rate: 0.4, cursor: 0.15,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings; const pts = Array.from({ length: 9 }, () => jitterDir(aim.local, 0.12 * s.size)); pts.forEach(d => { G.history.touch(); pl.damage.crater(d, 0.008, 0.006, { rim: 0.002, scorch: 0.2, rays: 0, heat: 1 }); });
    actor(G, 8, () => { if (!alive(pl)) return false; for (const d of pts) if (Math.random() < 0.3) G.fx.burst(P.STEAM, pl.localToWorld(d, 1), pl.normalWorld(d), 4, R * rnd(0.2, 0.5), { life: 2.5, s0: R * 0.01, s1: R * 0.05, drag: 0.8, spread: 0.12 }); }); } });
add({ id: 'forestfire', cat: 'nature', ic: 'fire', name: 'Pożar lasów', desc: 'Ogień rozprzestrzenia się z wiatrem', col: col(1, 0.45, 0.1), fire: 'press', rate: 0.4, cursor: 0.1,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings; const fronts = [{ d: aim.local.clone(), t: tangent(aim.local) }];
    actor(G, 12, (dt) => { if (!alive(pl)) return false; for (const f of fronts.slice()) { f.t.applyAxisAngle(f.d, rnd(-1, 1) * dt); const nd = step(f.d, f.t, dt * 0.02 * s.size); f.t = tangent(nd, f.t); f.d = nd; G.history.touch(); pl.damage.scorch(nd, 0.025, 0.6); pl.damage.addHeat(nd, 0.02, 0.6);
      G.fx.burst(P.FIRE, pl.localToWorld(nd, 1), pl.normalWorld(nd), 2, R * 0.03, { life: 1.4, s0: R * 0.02, s1: R * 0.008 }); if (Math.random() < 0.3) G.fx.burst(P.SMOKE, pl.localToWorld(nd, 1), pl.normalWorld(nd), 1, R * 0.03, { life: 7, s0: R * 0.02, s1: R * 0.09, drag: 0.5 });
      if (fronts.length < 10 && Math.random() < dt * 0.6) fronts.push({ d: nd.clone(), t: tangent(nd) }); } pl.lights = Math.max(0, pl.lights - dt * 0.002); }); } });
add({ id: 'blizzard', cat: 'nature', ic: 'snow', name: 'Zamieć', desc: 'Lodowy wiatr zamraża rozległy obszar', col: C.ice, fire: 'press', rate: 0.4, cursor: 0.25,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings; const t = tangent(aim.local); actor(G, 6, (dt, a) => { if (!alive(pl)) return false; for (let k = 0; k < 10; k++) { const d = jitterDir(aim.local, 0.25 * s.size); G.fx.emit(P.ICE, pl.localToWorld(d, 1.02), tangent(d, t).multiplyScalar(R * 0.12), { life: 1.5, s0: R * 0.008, s1: R * 0.004, drag: 0.3 }); }
    G.history.touch(); pl.damage.freeze(jitterDir(aim.local, 0.15 * s.size), 0.1 * s.size, dt * 3); }); } });
add({ id: 'locusts', cat: 'nature', ic: 'swarm', name: 'Plaga szarańczy', desc: 'Chmara pożera zieleń – ziemia brązowieje', col: col(0.6, 0.65, 0.2), fire: 'press', rate: 0.3, cursor: 0.25,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings; let c = aim.local.clone(); let t = tangent(c); actor(G, 10, (dt) => { if (!alive(pl)) return false; t.applyAxisAngle(c, rnd(-1, 1) * dt); c = step(c, t, dt * 0.04); t = tangent(c, t);
    for (let k = 0; k < 10; k++) { const d = jitterDir(c, 0.07 * s.size); G.fx.emit(P.ASH, pl.localToWorld(d, 1.01 + Math.random() * 0.01), V().randomDirection().multiplyScalar(R * 0.02), { life: 0.8, s0: R * 0.003, s1: R * 0.003, alpha: 0.9 }); }
    G.history.touch(); pl.damage.scorch(c, 0.07 * s.size, dt * 0.3); pl.lights = Math.max(0, pl.lights - dt * 0.002); }); } });

// ===== OBCY I SCI-FI (11) =====
function hover(G, pl, d, alt, mesh, size) { mesh.scale.setScalar(pl.R * size); G.scene.add(mesh); const n = pl.normalWorld(d); mesh.position.copy(pl.localToWorld(d, 1 + alt)); mesh.quaternion.setFromUnitVectors(V(0, 1, 0), n); return mesh; }
add({ id: 'ufos', cat: 'alien', ic: 'ufo', name: 'Inwazja UFO', desc: 'Latające spodki ostrzeliwują okolicę promieniami', col: col(0.4, 1, 0.7), fire: 'press', rate: 0.25, cursor: 0.25,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings; const U = Array.from({ length: 3 + Math.round(s.count / 4) }, () => ({ d: jitterDir(aim.local, 0.15 * s.size), m: MODELS.ufo(), t: rnd(0, 1) })); U.forEach(u => hover(G, pl, u.d, 0.1, u.m, 0.05));
    actor(G, 10, (dt, a) => { if (!alive(pl)) return false; for (const u of U) { u.d = jitterDir(u.d, dt * 0.02); u.m.position.copy(pl.localToWorld(u.d, 1.1 + Math.sin(a.age * 2 + u.t * 6) * 0.01)); u.m.quaternion.setFromUnitVectors(V(0, 1, 0), pl.normalWorld(u.d)); u.m.rotateY(a.age * 2);
      u.t -= dt; if (u.t <= 0) { u.t = rnd(0.4, 0.9); const tgt = jitterDir(u.d, 0.06); flashBeam(G, u.m.position.clone(), pl.localToWorld(tgt, 1), R * 0.006, col(0.3, 1, 0.5), 0.25); G.schedule(0.1, () => smallBoom(0.02, 0.015, { ptype: P.GREEN, hot: col(0.8, 1, 0.8), cool: col(0.2, 0.9, 0.3), shock: false })(G, pl, tgt)); } } },
      () => U.forEach(u => G.scene.remove(u.m))); G.audio.rumble(2, 0.3); G.toast('Inwazja obcych!'); } });
add({ id: 'mothership', cat: 'alien', ic: 'ufo', name: 'Statek-matka', desc: 'Gigantyczny spodek ładuje promień zagłady', col: col(0.3, 1, 0.6), fire: 'press', rate: 0.15, cursor: 0.2,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings, d = aim.local.clone(); const m = hover(G, pl, d, 0.35, MODELS.ufo(), 0.5);
    actor(G, 3.5, (dt, a) => { m.position.copy(pl.localToWorld(d, 1.35)); m.quaternion.setFromUnitVectors(V(0, 1, 0), pl.normalWorld(d)); m.rotateY(a.age * 0.5); G.fx.glowNow(pl.localToWorld(d, 1.3), R * 0.1 * a.age, col(0.6, 3, 1.5)); if (a.age > 2.6) { G.fx.beam(m.position, pl.localToWorld(d, 1), R * 0.12 * s.size, col(0.4, 1, 0.7), 2.4); G.fx.beam(m.position, pl.localToWorld(d, 1), R * 0.04, col(1, 1, 1), 2); } },
      () => { if (alive(pl)) nukeBlast(G, pl, d, 0.15 * s.size, s.power * 1.3, true); setTimeout(() => G.scene.remove(m), 2500); }); G.audio.rumble(5, 0.5); G.toast('Statek-matka nad celem…'); } });
add({ id: 'glassing', cat: 'alien', ic: 'beamWide', name: 'Promień szklący', desc: 'Topi powierzchnię w szkliste pole – trzymaj RT', col: col(0.4, 0.9, 1), fire: 'hold', cursor: 0.1,
  hold(G, aim, dt, st) { beamWeapon(G, aim, dt, st, { col: col(0.3, 0.9, 1), width: 0.045, ang: 0.1, depth: 0.02, heat: 8, spark: P.PLASMA, debris: false }); if (aim.hit && Math.random() < 0.2) aim.planet.damage.crater(aim.local, 0.1 * G.settings.size, 0.002, { melt: true, rim: 0, rays: 0, scorch: 0.2, heat: 3 }); } });
add({ id: 'nanites', cat: 'alien', ic: 'nanites', name: 'Szara maź (nanoboty)', desc: 'Nanoboty rozkładają materię, rozrastając się', col: col(0.6, 0.6, 0.62), fire: 'press', rate: 0.25, cursor: 0.1,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings, d = aim.local.clone(); actor(G, 12, (dt, a) => { if (!alive(pl)) return false; const r = Math.min(0.6 * s.size, a.age * 0.05 * s.size); for (let k = 0; k < 4; k++) { const dd = step(d, tangent(d), r * Math.sqrt(Math.random())); G.history.touch(); pl.damage.crater(dd, 0.02, dt * 0.05 * s.power, { rim: 0, scorch: 0.3, rays: 0 }); G.fx.burst(P.DUST, pl.localToWorld(dd, 1), pl.normalWorld(dd), 2, R * 0.02, { life: 1.2, s0: R * 0.01, s1: R * 0.02, alpha: 0.7 }); }
    pl.lights = Math.max(0, pl.lights - dt * 0.008); pl.addDamage(dt * 0.004 * s.power); }); G.toast('Nanoboty się rozprzestrzeniają'); } });
add({ id: 'spaceworm', cat: 'alien', ic: 'worm', name: 'Kosmiczny czerw', desc: 'Gigantyczny czerw ryje tunel pod powierzchnią', col: col(0.85, 0.55, 0.6), fire: 'press', rate: 0.3, cursor: 0.06,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings; let d = aim.local.clone(), t = tangent(d); actor(G, 9, (dt) => { if (!alive(pl)) return false; t.applyAxisAngle(d, Math.sin(G.time * 1.3) * dt * 1.5); const nd = step(d, t, dt * 0.06); t = tangent(nd, t); G.history.touch(); pl.damage.crackLine(d, nd, 0.018 * s.size, 0.9, 0.02 * s.power); pl.damage.crater(nd, 0.015 * s.size, dt * 0.05, { rim: dt * 0.02, scorch: 0, rays: 0 });
    G.fx.burst(P.DUST, pl.localToWorld(nd, 1), pl.normalWorld(nd), 5, R * 0.08, { life: 2, s0: R * 0.015, s1: R * 0.05, drag: 1 }); if (Math.random() < 0.4) G.fx.spawnDebris(pl.localToWorld(nd, 1), pl.normalWorld(nd).multiplyScalar(R * rnd(0.1, 0.3)), R * rnd(0.003, 0.008), 1.5); d = nd; pl.lights = Math.max(0, pl.lights - dt * 0.003); G.shake(0.03); }); G.audio.rumble(5, 0.3); } });
add({ id: 'abduct', cat: 'alien', ic: 'ufo', name: 'Promień porywający', desc: 'Wyrywa kawał skorupy i porywa go w kosmos', col: col(0.5, 1, 0.8), fire: 'press', rate: 0.4, cursor: 0.1,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings, d = aim.local.clone(); const top = pl.localToWorld(d, 1.6); const m = hover(G, pl, d, 0.6, MODELS.ufo(), 0.08);
    actor(G, 4, (dt, a) => { G.fx.beam(top, pl.localToWorld(d, 1), R * 0.06 * s.size, col(0.3, 1, 0.6), 1.2); if (Math.random() < 0.6) G.fx.spawnDebris(pl.localToWorld(jitterDir(d, 0.04 * s.size), 1.005), pl.normalWorld(d).multiplyScalar(R * rnd(0.2, 0.5)), R * rnd(0.004, 0.012), 3);
      G.history.touch(); pl.damage.crater(d, 0.05 * s.size, dt * 0.04 * s.power, { rim: 0, scorch: 0, rays: 0 }); }, () => G.scene.remove(m)); G.audio.zap(); } });
add({ id: 'alienplasma', cat: 'alien', ic: 'plasma', name: 'Deszcz plazmy obcych', desc: 'Zielone kule plazmy z niebios', col: C.green, fire: 'press', rate: 0.5, cursor: 0.2,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings; for (let i = 0; i < 16; i++) G.schedule(i * 0.1, () => { if (!alive(pl)) return; const pr = fireMissile(G, { planet: pl, local: jitterDir(aim.local, 0.2 * s.size) }, { mesh: sharedAssets().orb(0x40ff70, 1.4), mscale: 0.025, speed: 2.4, straight: true, onImpact: smallBoom(0.03, 0.025, { ptype: P.GREEN, hot: col(0.8, 1, 0.8), cool: col(0.1, 0.8, 0.3), melt: true, smoke: false }) });
    pr.onFly = (dt, self) => G.fx.glowNow(self.pos, R * 0.1, col(0.5, 3, 1)); }); G.audio.zap(); } });
add({ id: 'quark', cat: 'alien', ic: 'atom', name: 'Bomba kwarkowa', desc: 'Egzotyczna materia – głęboka, świecąca wyrwa', col: col(1, 0.4, 0.8), fire: 'press', rate: 0.3, cursor: 0.18,
  press(G, aim) { const s = G.settings; fireMissile(G, aim, { mesh: sharedAssets().orb(0xff60d0, 1.4), mscale: 0.035, speed: 1.2, onImpact: (G, pl, d) => explode(G, pl, d, { ang: 0.16 * s.size, depth: Math.min(0.9, 0.4 * s.power), rim: 0.05, heat: 8, ptype: P.PURPLE, hot: col(1, 0.9, 1), cool: col(1, 0.2, 0.7), flareCol: col(5, 2, 4), screenFlash: 1.6, flashCol: col(1, 0.6, 0.9), shell: true, shellCol: col(1, 0.4, 0.8), crack: true, crackBranches: 9, debris: 80, integ: 0.08 * s.power, boom: 2 }) }); G.audio.launch(); } });
add({ id: 'starkiller', cat: 'alien', ic: 'deathray', name: 'Działo gwiezdne', desc: 'Ładuje się 3 sekundy – może rozbić planetę', col: col(1, 0.3, 0.2), fire: 'press', rate: 0.1, cursor: 0.12,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings, d = aim.local.clone(); const src = launchPoint(G, pl, d, 6); G.toast('Ładowanie działa gwiezdnego…');
    actor(G, 3, (dt, a) => { G.fx.glowNow(src, R * 0.2 * a.age, col(3, 0.8, 0.5)); for (let i = 0; i < 4; i++) { const q = src.clone().add(V().randomDirection().multiplyScalar(R * 0.8)); G.fx.emit(P.FIRE, q, src.clone().sub(q).multiplyScalar(1.5), { life: 0.6, s0: R * 0.02, s1: 0.001 }); } G.shake(0.02 * a.age); },
      () => { if (!alive(pl)) return; flashBeam(G, src, pl.localToWorld(d, 1), R * 0.1 * s.size, col(1, 0.3, 0.2), 0.8); G.schedule(0.2, () => { if (!alive(pl)) return; nukeBlast(G, pl, d, 0.2 * s.size, s.power * 1.5, true); pl.addDamage(0.25 * s.power); if (s.power * s.size >= 2 || pl.integrity <= 0.1) G.queueShatter(pl, 'explode', { power: 1.3 }); }); }); G.audio.rumble(8, 0.6); } });
add({ id: 'portalrocks', cat: 'alien', ic: 'portal', name: 'Portal skał', desc: 'Portal nad planetą wysypuje lawinę głazów', col: col(0.7, 0.45, 1), fire: 'press', rate: 0.25, cursor: 0.15,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings, d = aim.local.clone(); const pp = pl.localToWorld(d, 1.5), n = pl.normalWorld(d); let t = 0;
    actor(G, 5, (dt) => { if (!alive(pl)) return false; G.fx.ringWave(pp, n, R * 0.2, 0.15, col(0.7, 0.4, 1.6), 1); G.fx.glowNow(pp, R * 0.3, col(1.2, 0.6, 2.4)); t += dt; while (t > 0.12) { t -= 0.12; const sz = 0.012 * s.size * rnd(0.6, 1.5); const tgt = jitterDir(d, 0.12 * s.size);
      const pr = new Projectile(G, { start: pp.clone(), planet: pl, local: tgt, speed: R * 1.6, mesh: new THREE.Mesh(sharedAssets().rocks[(Math.random() * 3) | 0], sharedAssets().rockMat), mode: 'straight', accel: 1, onImpact: (G, pl, dd) => explode(G, pl, dd, { ang: sz * 3, depth: sz * 2.5 * s.power, debris: 5, sound: Math.random() < 0.3 }) }); pr.mesh.scale.setScalar(R * sz); G.projectiles.push(pr); } }); } });
add({ id: 'antigrav', cat: 'alien', ic: 'magnet', name: 'Antygrawitacja', desc: 'Kawałki skorupy odrywają się i odlatują', col: C.violet, fire: 'press', rate: 0.4, cursor: 0.12,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings, d = aim.local.clone(); actor(G, 5, (dt) => { if (!alive(pl)) return false; for (let k = 0; k < 3; k++) G.fx.spawnDebris(pl.localToWorld(jitterDir(d, 0.1 * s.size), 1.004), pl.normalWorld(d).multiplyScalar(R * rnd(0.05, 0.2)).add(V().randomDirection().multiplyScalar(R * 0.03)), R * rnd(0.005, 0.02), 6);
    G.history.touch(); pl.damage.crater(d, 0.1 * s.size, dt * 0.02 * s.power, { rim: 0, scorch: 0.05, rays: 0 }); G.fx.burst(P.PURPLE, pl.localToWorld(d, 1.01), pl.normalWorld(d), 4, R * 0.2, { life: 1.5, s0: R * 0.01, s1: 0.001 }); }); G.audio.rumble(3, 0.2); } });

// ===== ZABAWNE (11) =====
const funBoom = (ang, dep, c1, c2, ptype) => (G, pl, d) => boom(G, pl, d, ang, dep, { hot: c1, cool: c2, ptype: ptype ?? P.FIRE, debris: 12 });
add({ id: 'duck', cat: 'fun', ic: 'duck', name: 'Gumowa kaczka gigant', desc: 'Kwa! Ogromna kaczka spada z kosmosu', col: col(1, 0.85, 0.1), fire: 'press', rate: 0.8, cursor: 0.12,
  press(G, aim) { drop(G, aim.planet, aim.local, MODELS.duck(), 0.06 * G.settings.size, { speed: 1.3, onImpact: (G, pl, d) => { funBoom(0.08, 0.05, col(1, 1, 0.5), col(1, 0.8, 0.1))(G, pl, d); G.toast('KWA!'); } }); } });
add({ id: 'bowling', cat: 'fun', ic: 'bowling', name: 'Kula do kręgli', desc: 'Toczy się po planecie, żłobiąc rów', col: col(0.4, 0.3, 0.9), fire: 'press', rate: 0.4, cursor: 0.06,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings, t0 = screenRight(G, pl, aim.local); const m = MODELS.bowling(); m.scale.setScalar(R * 0.05 * s.size); G.scene.add(m); let d = aim.local.clone(), t = t0;
    boom(G, pl, d, 0.04, 0.02, { debris: 10 }); actor(G, 5, (dt, a) => { if (!alive(pl)) return false; const nd = step(d, t, dt * 0.18); t = tangent(nd, t); G.history.touch(); pl.damage.crackLine(d, nd, 0.022 * s.size, 0.9, 0.012 * s.power); d = nd;
      m.position.copy(pl.localToWorld(d, 1 + 0.045 * s.size)); m.rotateOnWorldAxis(pl.normalWorld(d).cross(pl.normalWorld(step(d, t, 0.01))).normalize(), dt * 6); G.fx.burst(P.DUST, pl.localToWorld(d, 1), pl.normalWorld(d), 3, R * 0.05, { life: 2, s0: R * 0.02, s1: R * 0.05, drag: 1 }); G.shake(0.03); },
      () => { G.scene.remove(m); if (alive(pl)) boom(G, pl, d, 0.05, 0.03, { debris: 20 }); G.toast('STRIKE!'); }); G.audio.rumble(4, 0.3); } });
add({ id: 'piano', cat: 'fun', ic: 'piano', name: 'Spadający fortepian', desc: 'Klasyka kreskówek', col: col(0.9, 0.9, 0.9), fire: 'press', rate: 1, cursor: 0.08,
  press(G, aim) { drop(G, aim.planet, aim.local, MODELS.piano(), 0.05 * G.settings.size, { speed: 1.6, onImpact: (G, pl, d) => { funBoom(0.06, 0.05, col(1, 1, 1), col(0.5, 0.5, 0.5), P.SPARK)(G, pl, d); G.audio.ui('select'); } }); } });
add({ id: 'melons', cat: 'fun', ic: 'watermelon', name: 'Deszcz arbuzów', desc: 'Soczyste bombardowanie', col: col(0.3, 0.8, 0.3), fire: 'press', rate: 0.6, cursor: 0.2,
  press(G, aim) { const pl = aim.planet, s = G.settings; for (let i = 0; i < 14; i++) G.schedule(i * 0.12, () => { if (!alive(pl)) return; drop(G, pl, jitterDir(aim.local, 0.15 * s.size), MODELS.melon(), 0.02 * s.size, { speed: rnd(1.6, 2.4), onImpact: (G, pl, d) => boom(G, pl, d, 0.025, 0.015, { hot: col(1, 0.4, 0.4), cool: col(0.8, 0.1, 0.15), ptype: P.FIRE, smoke: false, debris: 6, sound: Math.random() < 0.4, debrisCol: col(0.2, 0.6, 0.2) }) }); }); } });
add({ id: 'cows', cat: 'fun', ic: 'cow', name: 'Kosmiczne krowy', desc: 'Muuu! Stado krów spada z nieba', col: col(0.95, 0.95, 0.95), fire: 'press', rate: 0.5, cursor: 0.2,
  press(G, aim) { const pl = aim.planet, s = G.settings; for (let i = 0; i < 8; i++) G.schedule(i * 0.2, () => { if (!alive(pl)) return; drop(G, pl, jitterDir(aim.local, 0.15 * s.size), MODELS.cow(), 0.03 * s.size, { speed: rnd(1.4, 2), onImpact: (G, pl, d) => funBoom(0.035, 0.025, col(1, 1, 1), col(0.6, 0.5, 0.4))(G, pl, d) }); }); G.toast('Muuu!'); } });
add({ id: 'cheese', cat: 'fun', ic: 'cheese', name: 'Ser z Księżyca', desc: 'Ogromny kawał sera – to jednak prawda!', col: col(1, 0.8, 0.2), fire: 'press', rate: 0.4, cursor: 0.15,
  press(G, aim) { drop(G, aim.planet, aim.local, MODELS.cheese(), 0.1 * G.settings.size, { speed: 1.1, dist: 5, onImpact: funBoom(0.12, 0.08, col(1, 0.95, 0.5), col(1, 0.7, 0.1)) }); } });
add({ id: 'pizza', cat: 'fun', ic: 'pizza', name: 'Pizza gigant', desc: 'Dostawa z kosmosu – na gorąco!', col: col(0.9, 0.3, 0.15), fire: 'press', rate: 0.5, cursor: 0.15,
  press(G, aim) { drop(G, aim.planet, aim.local, MODELS.pizza(), 0.12 * G.settings.size, { speed: 1.2, onImpact: (G, pl, d) => { funBoom(0.1, 0.03, col(1, 0.8, 0.4), col(0.9, 0.2, 0.05))(G, pl, d); pl.damage.scorch(d, 0.12 * G.settings.size, 0.5); } }); } });
add({ id: 'fart', cat: 'fun', ic: 'fart', name: 'Kosmiczne pierdnięcie', desc: 'Zielona fala gazu obiega planetę', col: col(0.5, 0.8, 0.2), fire: 'press', rate: 0.3, cursor: 0.1,
  press(G, aim) { const pl = aim.planet, R = pl.R, s = G.settings; G.toast('PRRRT!'); G.audio.rumble(4, 0.8); pl.addEvent(aim.local, G.time, 0, 0.05, 1.5, 0.4, 8);
    ringFront(G, pl, aim.local, 0.4, 1.6 * s.size, (r0, r1) => { for (let k = 0; k < 10; k++) { const d = step(aim.local, tangent(aim.local), r1); G.fx.burst(P.GREEN, pl.localToWorld(d, 1.01), pl.normalWorld(d), 1, R * 0.05, { life: 2, s0: R * 0.03, s1: R * 0.09, drag: 1, alpha: 0.5 }); }
      G.history.touch(); pl.damage.scorchRing(aim.local, r0, r1, 0.1, 0.001); pl.lights = Math.max(0, pl.lights - 0.003); pl.atmoHealth = Math.max(0.3, pl.atmoHealth - 0.001); }); } });
add({ id: 'confetti', cat: 'fun', ic: 'balloon', name: 'Bomba konfetti', desc: 'Wybuch w kolorach tęczy', col: col(1, 0.4, 0.9), fire: 'press', rate: 1, cursor: 0.1,
  press(G, aim) { fireMissile(G, aim, { mesh: MODELS.candy(), mscale: 0.03, speed: 1.6, onImpact: (G, pl, d) => { const R = pl.R; boom(G, pl, d, 0.06, 0.03, { ptype: P.PLASMA, hot: col(1, 0.6, 1), cool: col(0.4, 0.2, 1), smoke: false });
    for (const t of [P.FIRE, P.GREEN, P.PURPLE, P.ENERGY, P.PLASMA]) G.fx.burst(t, pl.localToWorld(d, 1), pl.normalWorld(d), 30, R * 0.8, { life: 2.5, s0: R * 0.012, s1: R * 0.004, drag: 1, spread: 0.9, acc: pl.normalWorld(d).multiplyScalar(-R * 0.3) }); } }); G.audio.launch(); } });
add({ id: 'candyrain', cat: 'fun', ic: 'candy', name: 'Cukierkowy deszcz', desc: 'Słodkie bombardowanie', col: col(1, 0.4, 0.7), fire: 'press', rate: 0.6, cursor: 0.2,
  press(G, aim) { const pl = aim.planet, s = G.settings; for (let i = 0; i < 18; i++) G.schedule(i * 0.08, () => { if (!alive(pl)) return; drop(G, pl, jitterDir(aim.local, 0.15 * s.size), MODELS.candy(), 0.012 * s.size, { speed: rnd(1.8, 2.6), onImpact: (G, pl, d) => boom(G, pl, d, 0.02, 0.012, { ptype: P.PURPLE, hot: col(1, 0.7, 0.9), cool: col(1, 0.2, 0.6), smoke: false, debris: 3, sound: Math.random() < 0.3 }) }); }); } });
add({ id: 'hammer', cat: 'fun', ic: 'hammer', name: 'Gigantyczny młot', desc: 'BUM! Młot rozbija skorupę w gwiazdę pęknięć', col: col(0.7, 0.7, 0.75), fire: 'press', rate: 0.5, cursor: 0.12,
  press(G, aim) { drop(G, aim.planet, aim.local, MODELS.hammer(), 0.12 * G.settings.size, { speed: 1.4, tumble: false, onImpact: (G, pl, d) => { const s = G.settings; boom(G, pl, d, 0.06, 0.05, { crack: true, crackReach: 3, crackBranches: 10, debris: 30, smokeType: P.DUST, boom: 1.8 }); G.toast('BUM!'); } }); } });

WEAPONS.push(...W);
