// Arsenał: definicje broni, wspólny system eksplozji i trafień.
import * as THREE from 'three';
import { P } from './fx.js?v=20261221f';
import { Projectile, BlackHole, GravityWell, Anomaly, Satellite, sharedAssets, C } from './objects.js?v=20261221f';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const own = m => { m.userData.own = true; return m; };
const rnd = (a, b) => a + Math.random() * (b - a);

export const CATS = [
  { id: 'space', name: 'Broń kosmiczna' },
  { id: 'missiles', name: 'Pociski i eksplozje' },
  { id: 'objects', name: 'Obiekty kosmiczne' },
  { id: 'cataclysm', name: 'Kataklizmy' },
  { id: 'fantasy', name: 'Broń fantastyczna' },
];

// ---------- wspólna eksplozja na powierzchni ----------
export function explode(G, pl, dir, o) {
  if (pl.shattered) return;
  const R = pl.R, s = o.scale ?? 1;
  const ang = o.ang, n = pl.normalWorld(dir), p = pl.localToWorld(dir, 1.0);
  G.history.touch();
  pl.damage.crater(dir, ang, o.depth, { rim: o.rim, scorch: o.scorch ?? 0.8, rays: o.rays ?? 0.6, heat: o.heat ?? 1, noRim: o.noRim, scorchExt: o.scorchExt, melt: o.melt });
  if (o.crack) {
    const segs = pl.damage.crackNetwork(dir, ang * (o.crackReach ?? 1.8), Math.max(0.0025, Math.min(0.008, ang * 0.025)), 0.9, o.crackBranches ?? 5, 0.003);
    for (const sg of segs) pl.damage.crackLine(sg[0], sg[1], sg[2], 0.8);
  }
  if (pl.type === 1) pl.addDamage((o.integ ?? 0) + ang * o.depth * 0.6);
  else pl.addDamage(o.integ ?? 0);
  pl.lights = Math.max(0, pl.lights - ang * ang * 2.5 * (o.civ ?? 1));
  pl.dust += o.dust ?? ang * 0.4;
  pl.atmoHealth = Math.max(0, pl.atmoHealth - (o.atmo ?? ang * 0.05));
  // zdarzenia w shaderze
  pl.addEvent(dir, G.time, 1, Math.max(0.02, ang * 1.6), o.flashInt ?? 1, 0, 3);
  if (o.shock !== false) pl.addEvent(dir, G.time, 0, ang, o.shockInt ?? 1, (o.shockSpeed ?? 0.35) * Math.sqrt(ang * 8 + 0.2), 7);
  // efekty 3D
  const hot = o.hot ?? new THREE.Color(1.0, 0.95, 0.8), cool = o.cool ?? new THREE.Color(1.0, 0.35, 0.06);
  const fbSize = R * ang * (o.fireball ?? 1.4);
  G.fx.fireball(p.clone().addScaledVector(n, fbSize * 0.25), fbSize, o.fbLife ?? (1.2 + ang * 4), hot, cool, o.fbInt ?? 2.5);
  if (o.mushroom) G.fx.fireball(p.clone().addScaledVector(n, fbSize * 1.1), fbSize * 0.6, 3.5, hot, cool, 1.6);
  G.fx.flare(p.clone().addScaledVector(n, R * 0.01), R * ang * 6 * (o.flareMul ?? 1), (o.flareCol ?? new THREE.Color(3, 2.5, 2)), 0.7);
  const ptype = o.ptype ?? P.FIRE;
  const k = Math.min(1, ang * 6 + 0.2);
  G.fx.burst(ptype, p, n, 60 * k * (o.pmul ?? 1), R * ang * 4, { life: 1.4, s0: R * ang * 0.7, s1: R * ang * 1.6, drag: 2.2, spread: 0.7, acc: n.clone().multiplyScalar(R * ang * 0.4) });
  G.fx.burst(P.SPARK, p, n, 50 * k, R * ang * 9, { life: 1.6, s0: R * 0.01, s1: R * 0.002, drag: 0.6, spread: 0.85, acc: n.clone().multiplyScalar(-R * 0.6) });
  if (o.smoke !== false) G.fx.burst(o.smokeType ?? P.SMOKE, p, n, 40 * k, R * ang * 1.8, { life: 6 + ang * 15, s0: R * ang * 0.8, s1: R * ang * 2.8, drag: 0.8, spread: 0.6, delay: 0.3, jitter: 0.8, acc: n.clone().multiplyScalar(R * ang * 0.08) });
  if (o.mushroom) {
    for (let i = 0; i < 40 * G.fx.budget; i++) {
      const h = Math.random();
      const pp = p.clone().addScaledVector(n, R * ang * (0.3 + h * 2.2));
      G.fx.emit(h > 0.75 ? P.FIRE : P.SMOKE, pp, n.clone().multiplyScalar(R * ang * 0.3).add(V().randomDirection().multiplyScalar(R * ang * (h > 0.75 ? 0.6 : 0.15))), { life: rnd(3, 7), s0: R * ang * 0.6, s1: R * ang * (h > 0.75 ? 2.4 : 1.2), drag: 0.6, delay: 0.2 + h * 0.6 });
    }
  }
  // odłamki – odrywanie fragmentów powierzchni
  const nd = Math.round((o.debris ?? 20 * k) * G.fx.budget);
  for (let i = 0; i < nd; i++) {
    const v = n.clone().multiplyScalar(R * rnd(0.3, 1.2) * Math.sqrt(ang * 6) * (o.debrisSpeed ?? 1)).add(V().randomDirection().multiplyScalar(R * ang * 2.5));
    G.fx.spawnDebris(p.clone().addScaledVector(n, R * 0.01), v, R * rnd(0.004, 0.018) * Math.sqrt(ang * 10), rnd(0.8, 2.2), o.debrisCol);
  }
  if (ang > 0.06) G.fx.ringWave(p.clone().addScaledVector(n, R * 0.005), n, R * ang * (o.ringMul ?? 4), 1.6 + ang * 3, o.ringCol ?? new THREE.Color(1, 0.7, 0.45), 1.2);
  if (o.shell) G.fx.shell(p, R * ang * 4, 1.2, o.shellCol ?? new THREE.Color(1, 0.8, 0.6), 0.7);
  // kamera, pad, dźwięk
  const big = Math.min(3, ang * 14 * (o.boom ?? 1));
  G.shake(big * 0.4);
  G.render.addFlash(o.screenFlash ?? Math.min(1.3, ang * 3), o.flashCol);
  G.input.rumble(Math.min(1, big * 0.5), Math.min(1, big * 0.8), 200 + big * 300);
  if (o.sound !== false) G.audio.explosion(big, 0);
}

// punkt startowy pocisku: poza ekranem, po stronie kamery
function launchPoint(G, pl, dir, dist = 2.6) {
  const n = pl.normalWorld(dir); const cam = G.camera;
  const side = V().setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar(rnd(-1, 1));
  const up = V().setFromMatrixColumn(cam.matrixWorld, 1).multiplyScalar(rnd(0.3, 1));
  const back = cam.position.clone().sub(pl.position).normalize();
  return pl.position.clone().add(n.clone().multiplyScalar(pl.R * dist * 0.6).add(side.multiplyScalar(pl.R * dist * 0.6)).add(up.multiplyScalar(pl.R * dist * 0.5)).add(back.multiplyScalar(pl.R * dist * 0.5)));
}
function ctrlPoint(G, pl, start, dir) {
  const tp = pl.localToWorld(dir, 1.0); const mid = start.clone().lerp(tp, 0.5);
  return mid.add(mid.clone().sub(pl.position).normalize().multiplyScalar(pl.R * 0.6));
}
function trail(G, pr, type = P.SMOKE, fire = true, scale = 1) {
  const R = pr.planet?.R ?? 1;
  pr.onFly = (dt, self) => {
    self.trailT += dt;
    const step = 0.016;
    while (self.trailT > step) {
      self.trailT -= step;
      const back = self.prev.clone().sub(self.pos).normalize();
      const p = self.pos.clone().addScaledVector(back, R * 0.03 * scale);
      G.fx.emit(type, p, back.clone().multiplyScalar(R * 0.02).add(V().randomDirection().multiplyScalar(R * 0.01)), { life: rnd(1.5, 3), s0: R * 0.012 * scale, s1: R * 0.05 * scale, drag: 1.0, alpha: 0.8 });
      if (fire) G.fx.emit(P.FIRE, p, back.clone().multiplyScalar(R * 0.15), { life: 0.25, s0: R * 0.02 * scale, s1: R * 0.005, drag: 3 });
    }
  };
}

function fireMissile(G, aim, o) {
  const pl = aim.planet; const dir = aim.local;
  const start = o.start ?? launchPoint(G, pl, dir, o.dist ?? 2.6);
  const mesh = o.mesh ?? sharedAssets().missile();
  mesh.scale.setScalar(pl.R * (o.mscale ?? 0.03));
  const pr = new Projectile(G, { start, planet: pl, local: dir.clone(), speed: pl.R * (o.speed ?? 1.6), mesh, accel: o.accel ?? 1.2, onImpact: o.onImpact, ctrl: o.straight ? null : ctrlPoint(G, pl, start, dir), mode: o.straight ? 'straight' : 'curve', spin: o.spin });
  trail(G, pr, P.SMOKE, true, o.trailScale ?? 1);
  if (o.onFly2) { const f = pr.onFly; pr.onFly = (dt, s) => { f(dt, s); o.onFly2(dt, s); }; }
  G.projectiles.push(pr);
  return pr;
}

// rozrzut kierunku na sferze
export function jitterDir(d, ang) { return d.clone().add(V().randomDirection().multiplyScalar(Math.tan(ang) * Math.random())).normalize(); }

// ---------- ciała uderzeniowe (asteroidy, meteoryty, komety) ----------
function impactor(G, aim, o) {
  const pl = aim.planet, dir = aim.local, R = pl.R;
  const a = sharedAssets();
  const mesh = new THREE.Mesh(a.rocks[(Math.random() * 3) | 0], o.ice ? own(a.iceMat.clone()) : own(a.rockMat.clone()));
  const size = R * o.size;
  mesh.scale.setScalar(size);
  const n = pl.normalWorld(dir);
  const from = V().randomDirection(); if (from.dot(n) < 0.3) from.add(n).normalize();
  const camSide = G.camera.position.clone().sub(pl.position).normalize();
  from.lerp(camSide, 0.3).normalize();
  const start = pl.localToWorld(dir, 1).addScaledVector(from, R * (o.dist ?? 5));
  const pr = new Projectile(G, { start, planet: pl, local: dir.clone(), speed: R * (o.speed ?? 1.4), mesh, mode: 'straight', accel: 0.6, spin: 1.2,
    onImpact: o.onImpact, rock: true, size });
  const atmoH = pl.def.atmo ? R * (1 + pl.def.atmo.height * 3) : 0;
  pr.onFly = (dt, self) => {
    self.mesh.rotation.x += dt * 0.7; self.mesh.rotation.y += dt * 0.5;
    const alt = self.pos.distanceTo(pl.position);
    const back = self.prev.clone().sub(self.pos).normalize();
    if (o.ice) {
      // ogon komety – zawsze od słońca
      const away = pl.sunDir.clone().negate();
      for (let i = 0; i < 3; i++) G.fx.emit(P.ICE, self.pos.clone().add(V().randomDirection().multiplyScalar(size * 0.6)), away.clone().multiplyScalar(R * rnd(0.3, 0.9)).add(back.clone().multiplyScalar(R * 0.1)), { life: rnd(1.5, 3), s0: size * 0.8, s1: size * 3, drag: 0.2 });
      G.fx.emit(P.ENERGY, self.pos, away.clone().multiplyScalar(R * 0.8), { life: 1.2, s0: size * 2, s1: size * 4, drag: 0.1, alpha: 0.3 });
      G.fx.glowNow(self.pos, size * 8, new THREE.Color(0.6, 0.9, 1.4));
    }
    if (atmoH && alt < atmoH) {
      const heat = 1 - (alt - R) / (atmoH - R);
      self.mesh.material.emissive.setRGB(1.5 * heat, 0.5 * heat, 0.1 * heat);
      for (let i = 0; i < 3; i++) G.fx.emit(P.FIRE, self.pos.clone().addScaledVector(back, size * 0.5), back.clone().multiplyScalar(R * 0.1), { life: 0.5, s0: size * 1.6 * heat, s1: size * 0.4, drag: 2 });
      G.fx.emit(P.SMOKE, self.pos.clone().addScaledVector(back, size), back.clone().multiplyScalar(R * 0.02), { life: 2.5, s0: size, s1: size * 3, drag: 1 });
      G.fx.glowNow(self.pos, size * 10 * heat, new THREE.Color(3, 1.4, 0.5));
    } else if (!o.ice && Math.random() < 0.3) {
      G.fx.emit(P.DUST, self.pos, back.clone().multiplyScalar(R * 0.02), { life: 2, s0: size * 0.4, s1: size, drag: 0.5, alpha: 0.4 });
    }
  };
  G.projectiles.push(pr);
  return pr;
}

// zderzenie ciała niebieskiego z planetą (Księżyc, inna planeta)
function bodyImpact(G, aim, defId, sizeRel, power) {
  const pl = aim.planet, R = pl.R, dir = aim.local;
  G.spawnBody(defId, sizeRel * R, (body) => {
    const n = pl.normalWorld(dir);
    const from = n.clone().lerp(G.camera.position.clone().sub(pl.position).normalize(), 0.5).normalize().add(V().randomDirection().multiplyScalar(0.3)).normalize();
    body.position.copy(pl.localToWorld(dir, 1)).addScaledVector(from, R * 7);
    body.fixed = true;
    const pr = { alive: true, age: 0, update(dt) {
      this.age += dt;
      const tp = pl.localToWorld(dir, 1);
      const to = tp.clone().sub(body.position); const dist = to.length();
      const sp = R * (0.8 + this.age * 0.9);
      body.spinAngle += dt * 0.3;
      if (dist - body.R * 0.6 <= sp * dt || pl.shattered) {
        this.alive = false;
        if (pl.shattered) { G.removeBody(body); return; }
        const ang = Math.min(1.1, sizeRel * 0.9 + 0.08);
        explode(G, pl, dir, { ang, depth: Math.min(0.8, sizeRel * 0.9 + 0.1), rim: 0.04, scorch: 1, heat: 6, crack: true, crackReach: 1.6, crackBranches: 8, debris: 160, fireball: 1.6, shell: true,
          integ: sizeRel * 0.9 * power, dust: 0.6, atmo: 0.6, screenFlash: 1.6, boom: 2.2, debrisSpeed: 1.6 });
        const bv = to.normalize().multiplyScalar(R * 0.5);
        body.vel.copy(bv);
        G.shatterBody(body, 'explode', { power: 0.6, count: 28 });
        if (sizeRel * power > 0.5 || pl.integrity <= 0.05) G.queueShatter(pl, 'explode', { power: 1.2 });
        return;
      }
      body.position.addScaledVector(to.normalize(), sp * dt);
      if (pl.def.atmo && dist < R * 2.2) G.fx.burst(P.FIRE, tp.clone().addScaledVector(pl.normalWorld(dir), R * 0.05), pl.normalWorld(dir), 6, R * 0.3, { life: 0.6, s0: R * 0.08, s1: R * 0.02, drag: 2 });
    } };
    G.projectiles.push(pr);
  });
}

// ---------- definicje broni ----------
// fire: 'press' (strzał) | 'hold' (ciągły) ; rate: strzały/s przy przytrzymaniu
export const WEAPONS = [
  // ===== BROŃ KOSMICZNA =====
  { id: 'olaser', cat: 'space', name: 'Laser orbitalny', desc: 'Precyzyjna wiązka z platformy – trzymaj RT i prowadź', col: C.red, fire: 'hold', cursor: 0.02,
    hold(G, aim, dt, st) { beamWeapon(G, aim, dt, st, { col: new THREE.Color(1, 0.12, 0.06), width: 0.008, ang: 0.016, depth: 0.025, heat: 2, station: true, spark: P.SPARK }); } },
  { id: 'giantlaser', cat: 'space', name: 'Laser przecinający', desc: 'Gigantyczna wiązka tnąca planetę na pół', col: new THREE.Color(1, 0.3, 0.9), fire: 'hold', cursor: 0.06,
    hold(G, aim, dt, st) { giantLaser(G, aim, dt, st); } },
  { id: 'ebeam', cat: 'space', name: 'Wiązka energetyczna', desc: 'Błękitny strumień energii z łukami wyładowań', col: C.blue, fire: 'hold', cursor: 0.035,
    hold(G, aim, dt, st) { beamWeapon(G, aim, dt, st, { col: new THREE.Color(0.25, 0.6, 1), width: 0.02, ang: 0.03, depth: 0.03, heat: 2.5, arcs: true, spark: P.ENERGY }); } },
  { id: 'deathray', cat: 'space', name: 'Niszczycielski promień', desc: 'Ciężki promień drążący aż do jądra', col: new THREE.Color(1, 0.05, 0.02), fire: 'hold', cursor: 0.06,
    hold(G, aim, dt, st) { beamWeapon(G, aim, dt, st, { col: new THREE.Color(1, 0.05, 0.02), width: 0.05, ang: 0.06, depth: 0.12, heat: 4, debris: true, shake: 0.08, spark: P.FIRE, integ: 0.012 }); } },
  { id: 'plasma', cat: 'space', name: 'Działo plazmowe', desc: 'Kule plazmy topiące skorupę', col: C.cyan, fire: 'press', rate: 4, cursor: 0.05,
    press(G, aim) { plasmaShot(G, aim); } },
  { id: 'railgun', cat: 'space', name: 'Działo orbitalne', desc: 'Kinetyczne pociski z orbity – ogień ciągły', col: C.gold, fire: 'press', rate: 10, cursor: 0.02,
    press(G, aim) { railShot(G, aim); } },
  { id: 'sats', cat: 'space', name: 'Satelity bojowe', desc: 'Rój satelitów samodzielnie ostrzeliwujący planetę', col: C.red, fire: 'press', cursor: 0.12,
    press(G, aim) { const n = Math.round(2 + G.settings.count * 0.6); for (let i = 0; i < n; i++) G.actors.push(new Satellite(G, aim.planet, aim.local, i, n)); G.audio.launch(); } },

  // ===== POCISKI =====
  { id: 'smallm', cat: 'missiles', name: 'Małe pociski', desc: 'Szybkie, precyzyjne, małe kratery', col: C.fire, fire: 'press', rate: 6, cursor: 0.02,
    press(G, aim) { const s = G.settings; fireMissile(G, aim, { speed: 2.2, mscale: 0.022, onImpact: (G, pl, d) => explode(G, pl, d, { ang: 0.018 * s.size, depth: 0.012 * s.power, debris: 6 }) }); G.audio.launch(); } },
  { id: 'mirv', cat: 'missiles', name: 'Rakieta wielostopniowa', desc: 'Odrzuca stopnie i rozdziela się na głowice', col: C.fire, fire: 'press', rate: 1, cursor: 0.12,
    press(G, aim) { mirv(G, aim); } },
  { id: 'bigrocket', cat: 'missiles', name: 'Wielka rakieta', desc: 'Ogromny ładunek konwencjonalny', col: C.orange, fire: 'press', rate: 1, cursor: 0.07,
    press(G, aim) { const s = G.settings; fireMissile(G, aim, { mesh: sharedAssets().rocket(3), mscale: 0.06, speed: 1.0, trailScale: 2.5, onImpact: (G, pl, d) => explode(G, pl, d, { ang: 0.065 * s.size, depth: 0.06 * s.power, debris: 40, crack: true, shell: true }) }); G.audio.launch(); } },
  { id: 'nuke', cat: 'missiles', name: 'Pocisk nuklearny', desc: 'Błysk, grzyb atomowy, fala uderzeniowa', col: new THREE.Color(1, 0.9, 0.3), fire: 'press', rate: 1.5, cursor: 0.09,
    press(G, aim) { const s = G.settings; fireMissile(G, aim, { mesh: sharedAssets().nuke(), mscale: 0.035, speed: 1.4, onImpact: (G, pl, d) => nukeBlast(G, pl, d, 0.08 * s.size, s.power, false) }); G.audio.launch(); } },
  { id: 'tsar', cat: 'missiles', name: 'Bomba termojądrowa', desc: 'Wielostopniowa detonacja – zima nuklearna', col: new THREE.Color(1, 1, 0.8), fire: 'press', rate: 0.5, cursor: 0.18,
    press(G, aim) { const s = G.settings; fireMissile(G, aim, { mesh: sharedAssets().nuke(), mscale: 0.05, speed: 1.0, trailScale: 1.6, onImpact: (G, pl, d) => nukeBlast(G, pl, d, 0.17 * s.size, s.power, true) }); G.audio.launch(); } },
  { id: 'rain', cat: 'missiles', name: 'Deszcz pocisków', desc: 'Dziesiątki pocisków na rozległy obszar', col: C.fire, fire: 'press', rate: 0.6, cursor: 0.25,
    press(G, aim) { const s = G.settings; const n = Math.round(10 + s.count * 4); for (let i = 0; i < n; i++) G.schedule(i * 0.06 + Math.random() * 0.4, () => { if (aim.planet.shattered) return; const d = jitterDir(aim.local, 0.25 * s.size); fireMissile(G, { planet: aim.planet, local: d }, { speed: rnd(1.8, 2.6), mscale: 0.018, dist: rnd(2.5, 4), onImpact: (G, pl, dd) => explode(G, pl, dd, { ang: 0.02 * s.size, depth: 0.012 * s.power, debris: 3, sound: Math.random() < 0.3 }) }); }); G.audio.launch(); } },
  { id: 'salvo', cat: 'missiles', name: 'Salwa rakietowa', desc: 'Rakiety odpalane seryjnie w jeden punkt', col: C.orange, fire: 'press', rate: 0.8, cursor: 0.08,
    press(G, aim) { const s = G.settings; const n = Math.round(4 + s.count * 1.5); const st = launchPoint(G, aim.planet, aim.local, 3); for (let i = 0; i < n; i++) G.schedule(i * 0.12, () => { if (aim.planet.shattered) return; fireMissile(G, { planet: aim.planet, local: jitterDir(aim.local, 0.05) }, { start: st.clone().add(V().randomDirection().multiplyScalar(aim.planet.R * 0.1)), mscale: 0.03, speed: 1.8, onImpact: (G, pl, d) => explode(G, pl, d, { ang: 0.035 * s.size, depth: 0.03 * s.power, debris: 10, sound: i % 2 === 0 }) }); G.audio.launch(); }); } },
  { id: 'chain', cat: 'missiles', name: 'Eksplozje łańcuchowe', desc: 'Ładunek wywołujący serię wybuchów', col: C.fire, fire: 'press', rate: 0.6, cursor: 0.15,
    press(G, aim) { const s = G.settings; fireMissile(G, aim, { mscale: 0.035, speed: 1.6, onImpact: (G, pl, d) => { let cur = d.clone(); const n = Math.round(8 + s.count * 2); const hd = V().randomDirection(); for (let i = 0; i < n; i++) { G.schedule(i * 0.18, () => { if (pl.shattered) return; explode(G, pl, cur, { ang: (0.03 + Math.random() * 0.02) * s.size, depth: 0.03 * s.power, debris: 8, sound: i % 2 === 0 }); hd.add(V().randomDirection().multiplyScalar(0.8)).normalize(); hd.sub(cur.clone().multiplyScalar(hd.dot(cur))).normalize(); cur.addScaledVector(hd, 0.05 * s.size).normalize(); }); } } }); G.audio.launch(); } },

  // ===== OBIEKTY KOSMICZNE =====
  { id: 'asteroid', cat: 'objects', name: 'Asteroidy', desc: 'Grad skał – rozmiar zmienia skalę zniszczeń', col: new THREE.Color(0.8, 0.6, 0.4), fire: 'press', rate: 2.5, cursor: 0.06,
    press(G, aim) { const s = G.settings; const n = Math.max(1, Math.round(s.count / 3)); for (let i = 0; i < n; i++) G.schedule(i * 0.25, () => { if (aim.planet.shattered) return; const sz = 0.02 * s.size * rnd(0.6, 1.3); impactor(G, { planet: aim.planet, local: i ? jitterDir(aim.local, 0.12) : aim.local }, { size: sz, speed: 1.6, onImpact: (G, pl, d) => explode(G, pl, d, { ang: sz * 2.8, depth: sz * 2.2 * s.power, debris: 18, crack: sz > 0.03 }) }); }); } },
  { id: 'meteor', cat: 'objects', name: 'Ogromny meteoryt', desc: 'Zabójca światów – wyrywa kawał skorupy', col: new THREE.Color(1, 0.5, 0.2), fire: 'press', rate: 0.4, cursor: 0.3,
    press(G, aim) { const s = G.settings; const sz = 0.09 * s.size; impactor(G, aim, { size: sz, speed: 1.0, dist: 7, onImpact: (G, pl, d) => { explode(G, pl, d, { ang: sz * 3.4, depth: Math.min(0.7, sz * 3 * s.power), rim: 0.03, debris: 120, crack: true, crackReach: 1.8, crackBranches: 7, shell: true, integ: 0.12 * s.power * s.size, dust: 0.5, atmo: 0.3, debrisSpeed: 1.5, boom: 2 }); if (s.size * s.power > 2.6) G.queueShatter(pl, 'explode', { power: 1 }); } }); } },
  { id: 'comet', cat: 'objects', name: 'Kometa', desc: 'Lodowe jądro z ogonem – parujący krater', col: C.ice, fire: 'press', rate: 0.8, cursor: 0.1,
    press(G, aim) { const s = G.settings; const sz = 0.035 * s.size; impactor(G, aim, { size: sz, speed: 2.2, ice: true, dist: 8, onImpact: (G, pl, d) => { explode(G, pl, d, { ang: sz * 3, depth: sz * 2 * s.power, debris: 30, smokeType: P.STEAM, hot: new THREE.Color(0.9, 0.95, 1), cool: new THREE.Color(0.4, 0.6, 1), ptype: P.ENERGY, crack: true }); pl.damage.freeze(d, sz * 5, 0.5); } }); } },
  { id: 'moonfall', cat: 'objects', name: 'Spadający księżyc', desc: 'Księżyc zderza się z planetą', col: new THREE.Color(0.8, 0.8, 0.8), fire: 'press', rate: 0.2, cursor: 0.4,
    press(G, aim) { bodyImpact(G, aim, 'moon', 0.27 * G.settings.size, G.settings.power); } },
  { id: 'collide', cat: 'objects', name: 'Zderzenie planet', desc: 'Inna planeta rozpędzona w cel', col: new THREE.Color(0.4, 0.7, 1), fire: 'press', rate: 0.2, cursor: 0.5,
    press(G, aim) { const ids = ['mars', 'pyros', 'kryos'].filter(x => x !== aim.planet.def.id); bodyImpact(G, aim, ids[(Math.random() * ids.length) | 0], 0.5 * G.settings.size, G.settings.power * 1.5); } },
  { id: 'blackhole', cat: 'objects', name: 'Czarna dziura', desc: 'Soczewkowanie, dysk akrecyjny, siły pływowe. Masa = Moc', col: new THREE.Color(1, 0.6, 0.2), fire: 'press', space: true, cursor: 0.08,
    press(G, aim) {
      const pl = aim.planet; let pos;
      const view = G.camera.getWorldDirection(new THREE.Vector3());
      if (pl && aim.hit) {
        const dd = aim.point.clone().sub(pl.position); dd.addScaledVector(view, -dd.dot(view));
        if (dd.lengthSq() < 1e-6) dd.setFromMatrixColumn(G.camera.matrixWorld, 0);
        pos = pl.position.clone().addScaledVector(dd.normalize(), pl.R * 2.3);
      } else {
        pos = aim.spacePoint.clone();
        if (pl) { const dd = pos.clone().sub(pl.position); if (dd.length() < pl.R * 1.8) pos = pl.position.clone().addScaledVector(dd.normalize(), pl.R * 1.8); }
      }
      if (G.blackholes.length >= 3) { G.blackholes.shift().dispose(); }
      const bh = new BlackHole(G, pos, 0.4 * G.settings.power * G.settings.size, pl ? pl.R : 1);
      G.blackholes.push(bh);
      G.fx.flare(pos, 1.5, new THREE.Color(2, 1.2, 0.6), 1);
      G.audio.rumble(2, 0.4);
    } },

  // ===== KATAKLIZMY =====
  { id: 'quake', cat: 'cataclysm', name: 'Trzęsienie ziemi', desc: 'Sieć uskoków rozrywa skorupę', col: new THREE.Color(0.9, 0.6, 0.3), fire: 'press', rate: 0.5, cursor: 0.2,
    press(G, aim) { quake(G, aim.planet, aim.local, G.settings.size, G.settings.power); } },
  { id: 'globalcrack', cat: 'cataclysm', name: 'Globalne pęknięcia', desc: 'Rozpad kontynentów – lawa wydobywa się na powierzchnię', col: C.orange, fire: 'press', rate: 0.2, cursor: 0.0,
    press(G, aim) { globalCracks(G, aim.planet, aim.local, G.settings.power); } },
  { id: 'volcano', cat: 'cataclysm', name: 'Superwulkan', desc: 'Erupcja lawy, popiół i zima wulkaniczna', col: new THREE.Color(1, 0.3, 0.05), fire: 'press', rate: 0.5, cursor: 0.06,
    press(G, aim) { G.actors.push(volcano(G, aim.planet, aim.local, G.settings.size, G.settings.power)); } },
  { id: 'wildfire', cat: 'cataclysm', name: 'Globalne pożary', desc: 'Front ognia ogarnia całą planetę', col: new THREE.Color(1, 0.45, 0.1), fire: 'press', rate: 0.2, cursor: 0.1,
    press(G, aim) { G.actors.push(wildfire(G, aim.planet, aim.local, G.settings.power)); } },
  { id: 'storm', cat: 'cataclysm', name: 'Gigantyczna burza', desc: 'Superhuragan z wyładowaniami', col: new THREE.Color(0.7, 0.8, 1), fire: 'press', rate: 0.5, cursor: 0.15,
    press(G, aim) { const pl = aim.planet; if (!pl.clouds) { G.toast('Ta planeta nie ma chmur – burza nie powstanie'); return; } pl.storms.push({ dir: aim.local.clone(), power: 0.4 * G.settings.size, start: G.time, end: G.time + 25 + 10 * G.settings.power }); if (pl.storms.length > 4) pl.storms.shift(); pl.addEvent(aim.local, G.time, 6, 0.25 * G.settings.size, 1, 0, 25); G.audio.rumble(3, 0.25); } },
  { id: 'shockwave', cat: 'cataclysm', name: 'Fala uderzeniowa', desc: 'Pierścień zniszczenia obiegający cały glob', col: new THREE.Color(1, 0.85, 0.6), fire: 'press', rate: 0.3, cursor: 0.05,
    press(G, aim) { G.actors.push(shockwave(G, aim.planet, aim.local, G.settings.power)); } },

  // ===== BROŃ FANTASTYCZNA =====
  { id: 'antimatter', cat: 'fantasy', name: 'Antymateria', desc: 'Anihilacja – czysta, głęboka wyrwa', col: new THREE.Color(0.85, 0.7, 1), fire: 'press', rate: 0.8, cursor: 0.12,
    press(G, aim) { const s = G.settings; fireMissile(G, aim, { mesh: sharedAssets().orb(0xc9a0ff, 1), mscale: 0.03, speed: 1.2, onImpact: (G, pl, d) => explode(G, pl, d, { ang: 0.12 * s.size, depth: Math.min(0.85, 0.3 * s.power * s.size), noRim: true, scorch: 0.3, rays: 0, heat: 5, hot: new THREE.Color(1, 1, 1), cool: new THREE.Color(0.6, 0.3, 1), ptype: P.PURPLE, flareCol: new THREE.Color(4, 3, 6), flashCol: new THREE.Color(0.9, 0.8, 1), screenFlash: 1.8, shell: true, shellCol: C.violet, debris: 60, integ: 0.05 * s.power, ringCol: new THREE.Color(0.8, 0.6, 1) }) }); G.audio.launch(); } },
  { id: 'gravity', cat: 'fantasy', name: 'Broń grawitacyjna', desc: 'Studnia grawitacyjna wyrywa skorupę w przestrzeń', col: C.violet, fire: 'press', rate: 0.4, cursor: 0.1,
    press(G, aim) { G.actors.push(new GravityWell(G, aim.planet, aim.local, G.settings.power * G.settings.size)); G.audio.rumble(4, 0.3); } },
  { id: 'disruptor', cat: 'fantasy', name: 'Rozrywacz materii', desc: 'Zielony promień dezintegrujący skały', col: C.green, fire: 'hold', cursor: 0.04,
    hold(G, aim, dt, st) { beamWeapon(G, aim, dt, st, { col: new THREE.Color(0.2, 1, 0.25), width: 0.025, ang: 0.04, depth: 0.07, heat: 0, spark: P.GREEN, disint: true, integ: 0.004 }); } },
  { id: 'freeze', cat: 'fantasy', name: 'Broń zamrażająca', desc: 'Zamraża oceany i skorupę – zamarznięty grunt pęka łatwiej', col: C.ice, fire: 'hold', cursor: 0.1,
    hold(G, aim, dt, st) { beamWeapon(G, aim, dt, st, { col: new THREE.Color(0.5, 0.85, 1), width: 0.02, ang: 0, depth: 0, freeze: 0.12, heat: 0, spark: P.ICE }); } },
  { id: 'tesla', cat: 'fantasy', name: 'Broń energetyczna', desc: 'Wyładowania przeskakujące po powierzchni', col: new THREE.Color(0.6, 0.8, 1), fire: 'press', rate: 1.5, cursor: 0.15,
    press(G, aim) { G.actors.push(tesla(G, aim.planet, aim.local, G.settings.power, G.settings.size)); } },
  { id: 'anomaly', cat: 'fantasy', name: 'Anomalia czasoprzestrzenna', desc: 'Spowalnia czas i cofa zniszczenia w obszarze', col: C.violet, fire: 'press', rate: 0.3, cursor: 0.15,
    press(G, aim) { G.actors.push(new Anomaly(G, aim.planet, aim.local, G.settings.size)); G.audio.rumble(2, 0.2); } },
];

// ---------- broń wiązkowa ----------
function beamWeapon(G, aim, dt, st, o) {
  const pl = aim.planet; if (!pl) return;
  const R = pl.R, s = G.settings;
  // emiter: platforma na orbicie, nad górną krawędzią kadru
  if (!st.emitter || st.planet !== pl) {
    const camUp = V().setFromMatrixColumn(G.camera.matrixWorld, 1), toCam = G.camera.position.clone().sub(pl.position).normalize();
    st.emitLocal = pl.worldToLocalDir(pl.position.clone().add(camUp.multiplyScalar(0.8).add(toCam.multiplyScalar(0.6)).normalize()));
    st.planet = pl; st.emitter = true; st.t = 0;
    if (o.station !== false) { st.mesh = sharedAssets().station(); st.mesh.scale.setScalar(R * 0.05); G.scene.add(st.mesh); st.cleanup = () => G.scene.remove(st.mesh); }
  }
  const ep = pl.position.clone().addScaledVector(pl.normalWorld(st.emitLocal), R * 2.2);
  if (st.mesh) { st.mesh.position.copy(ep); st.mesh.lookAt(pl.position); }
  if (!aim.hit) { G.fx.beam(ep, aim.spacePoint, R * o.width * s.size, o.col, 2); return; }
  const hp = pl.localToWorld(aim.local, 1.0), n = pl.normalWorld(aim.local);
  const w = R * o.width * s.size;
  G.fx.beam(ep, hp, w, o.col, 2.2);
  G.fx.beam(ep, hp, w * 0.3, new THREE.Color(1, 1, 1), 1.6);
  G.fx.glowNow(hp, R * (0.05 + o.width * 3) * s.size, o.col.clone().multiplyScalar(1.6));
  G.fx.glowNow(ep, R * 0.08, o.col.clone().multiplyScalar(1.5));
  st.t += dt;
  if (st.t > 1 / 30) {
    const k = st.t; st.t = 0;
    G.history.touch();
    if (o.depth) pl.damage.crater(aim.local, o.ang * s.size, o.depth * s.power * k * 2, { rim: o.depth * k * 0.3, scorch: 0.15, rays: 0, heat: o.heat * k * 4 });
    if (o.freeze) { pl.damage.freeze(aim.local, o.freeze * s.size, k * 1.5); pl.atmoHealth = Math.max(0.2, pl.atmoHealth - k * 0.002); }
    if (o.integ) pl.addDamage(o.integ * k * s.power);
    pl.lights = Math.max(0, pl.lights - k * 0.004);
    const spark = o.spark ?? P.SPARK;
    G.fx.burst(spark, hp, n, 10, R * 0.5, { life: 0.8, s0: R * 0.012, s1: 0.001, drag: 1, acc: n.clone().multiplyScalar(-R * 0.5), spread: 0.8 });
    if (o.heat) G.fx.burst(P.SMOKE, hp, n, 3, R * 0.06, { life: 4, s0: R * 0.02, s1: R * 0.08, drag: 0.6 });
    if (o.disint) G.fx.burst(P.GREEN, hp, n, 12, R * 0.25, { life: 2, s0: R * 0.02, s1: 0.002, drag: 0.4, acc: n.clone().multiplyScalar(R * 0.15) });
    if (o.freeze) G.fx.burst(P.ICE, hp, n, 8, R * 0.15, { life: 2.5, s0: R * 0.03, s1: R * 0.07, drag: 0.8 });
    if (o.debris && Math.random() < 0.6) G.fx.spawnDebris(hp.clone().addScaledVector(n, R * 0.01), n.clone().multiplyScalar(R * rnd(0.3, 0.8)).add(V().randomDirection().multiplyScalar(R * 0.2)), R * rnd(0.005, 0.015), 2.5);
    if (o.arcs) for (let i = 0; i < 2; i++) { const d2 = jitterDir(aim.local, 0.08 * s.size); const p2 = pl.localToWorld(d2, 1.0); lightning(G, hp, p2, R, new THREE.Color(0.5, 0.8, 1.6)); pl.damage.crackLine(aim.local, d2, 0.004, 0.4, 0.002); }
    if (o.shake) G.shake(o.shake);
  }
  G.input.rumble(0.15, 0.35, 60);
  G.audio.loop('beam', true, o.depth > 0.05 ? 'beam' : 'laser');
}

function lightning(G, a, b, R, col) {
  const n = 6; let prev = a.clone();
  for (let i = 1; i <= n; i++) {
    const t = i / n; const p = a.clone().lerp(b, t);
    if (i < n) p.add(V().randomDirection().multiplyScalar(a.distanceTo(b) * 0.12));
    G.fx.beam(prev, p, R * 0.003, col, 4); prev = p;
  }
}

function giantLaser(G, aim, dt, st) {
  const pl = aim.planet; if (!pl) return;
  const R = pl.R, s = G.settings;
  const camR = V().setFromMatrixColumn(G.camera.matrixWorld, 0);
  if (!aim.hit) { G.fx.beam(aim.spacePoint.clone().addScaledVector(camR, R * 40), aim.spacePoint.clone().addScaledVector(camR, -R * 40), R * 0.15 * s.size, new THREE.Color(1, 0.3, 0.9), 3); return; }
  const hp = aim.point.clone(), n = pl.normalWorld(aim.local);
  const bdir = camR.clone().negate().addScaledVector(n, -0.55).normalize();
  // drugie przecięcie ze sferą
  const oc = hp.clone().sub(pl.position); const b = oc.dot(bdir); const c = oc.lengthSq() - R * R; const h = Math.max(0, b * b - c);
  const tExit = -b + Math.sqrt(h);
  const exitP = hp.clone().addScaledVector(bdir, tExit);
  const src = hp.clone().addScaledVector(bdir, -R * 30), far = exitP.clone().addScaledVector(bdir, R * 30);
  const w = R * 0.07 * s.size;
  const col = new THREE.Color(1, 0.25, 0.85);
  G.fx.beam(src, hp, w, col, 1.8); G.fx.beam(src, hp, w * 0.3, new THREE.Color(1, 1, 1), 1.4);
  G.fx.beam(hp, exitP, w * 0.5, col, 0.6);
  G.fx.beam(exitP, far, w, col, 1.8); G.fx.beam(exitP, far, w * 0.3, new THREE.Color(1, 1, 1), 1.4);
  G.fx.glowNow(hp, R * 0.35, new THREE.Color(2, 0.8, 1.6)); G.fx.glowNow(exitP, R * 0.3, new THREE.Color(2, 0.8, 1.6));
  st.t = (st.t ?? 0) + dt; st.cut = (st.cut ?? 0);
  if (!st.lastHit) st.lastHit = aim.local.clone();
  st.cut += dt * s.power * (0.08 + aim.local.angleTo(st.lastHit) * 2.0);
  st.lastHit.copy(aim.local);
  if (st.t > 1 / 30) {
    const k = st.t; st.t = 0;
    G.history.touch();
    const exitL = pl.worldToLocalDir(exitP);
    pl.damage.crater(aim.local, 0.07 * s.size, 0.25 * s.power * k * 3, { rim: 0.01, scorch: 0.3, rays: 0, heat: 8 * k });
    pl.damage.crater(exitL, 0.06 * s.size, 0.2 * s.power * k * 3, { rim: 0.01, scorch: 0.3, rays: 0, heat: 8 * k });
    pl.damage.crackLine(aim.local, exitL, 0.012 * s.size, 0.5 * k * 4, 0.03 * k);
    pl.addDamage(0.01 * k * s.power);
    for (const P0 of [hp, exitP]) {
      const nn = P0.clone().sub(pl.position).normalize();
      G.fx.burst(P.FIRE, P0, nn, 8, R * 0.6, { life: 1.2, s0: R * 0.06, s1: R * 0.15, drag: 1.5 });
      G.fx.burst(P.SPARK, P0, nn, 10, R * 1.2, { life: 1.5, s0: R * 0.015, s1: 0.001, drag: 0.5 });
      if (Math.random() < 0.7) G.fx.spawnDebris(P0.clone().addScaledVector(nn, R * 0.02), nn.clone().multiplyScalar(R * rnd(0.4, 1)).add(V().randomDirection().multiplyScalar(R * 0.3)), R * rnd(0.01, 0.03), 2.5);
    }
    G.shake(0.12);
  }
  G.input.rumble(0.6, 0.8, 80);
  G.audio.loop('beam', true, 'beam');
  if (st.cut > 1.6 && !pl.shattered) {
    const plane = V().crossVectors(bdir, G.camera.getWorldDirection(V())).normalize();
    G.queueShatter(pl, 'split', { plane, power: 0.8 + s.power * 0.3 });
    st.cut = 0;
  }
}

function plasmaShot(G, aim) {
  const s = G.settings, R = aim.planet.R;
  const pr = fireMissile(G, aim, { mesh: sharedAssets().orb(0x40e0ff, 1.6), mscale: 0.04, speed: 2.4, straight: true, onImpact: (G, pl, d) => explode(G, pl, d, { ang: 0.045 * s.size, depth: 0.04 * s.power, heat: 4, melt: true, hot: new THREE.Color(0.8, 1, 1), cool: new THREE.Color(0.2, 0.5, 1), ptype: P.PLASMA, flareCol: new THREE.Color(1, 3, 4), smoke: false, debris: 10, ringCol: new THREE.Color(0.4, 0.9, 1), flashCol: new THREE.Color(0.6, 0.9, 1) }) });
  pr.onFly = (dt, self) => { G.fx.emit(P.PLASMA, self.pos, V().randomDirection().multiplyScalar(R * 0.05), { life: 0.4, s0: R * 0.05, s1: R * 0.01 }); G.fx.glowNow(self.pos, R * 0.2, new THREE.Color(0.8, 2.5, 3.5)); };
  G.audio.zap();
}

function railShot(G, aim) {
  const s = G.settings, pl = aim.planet, R = pl.R;
  const st = G.weaponState.railgun || (G.weaponState.railgun = {});
  if (!st.mesh || st.planet !== pl) {
    if (st.mesh) G.scene.remove(st.mesh);
    st.mesh = sharedAssets().station(); st.mesh.scale.setScalar(R * 0.04); G.scene.add(st.mesh); st.planet = pl;
    const camUp = V().setFromMatrixColumn(G.camera.matrixWorld, 1), camR = V().setFromMatrixColumn(G.camera.matrixWorld, 0), toCam = G.camera.position.clone().sub(pl.position).normalize();
    st.local = pl.worldToLocalDir(pl.position.clone().add(camUp.multiplyScalar(0.6).add(camR.multiplyScalar(-0.6)).add(toCam.multiplyScalar(0.6)).normalize()));
    st.until = 0;
  }
  const ep = pl.position.clone().addScaledVector(pl.normalWorld(st.local), R * 2.0);
  st.mesh.position.copy(ep); st.mesh.lookAt(pl.localToWorld(aim.local, 1)); st.mesh.visible = true; st.until = G.time + 3;
  G.fx.flare(ep, R * 0.15, new THREE.Color(4, 3, 1.5), 0.15);
  const d = jitterDir(aim.local, 0.012);
  const pr = new Projectile(G, { start: ep.clone(), planet: pl, local: d, speed: R * 8, mode: 'straight', onImpact: (G, pl, dd) => explode(G, pl, dd, { ang: 0.02 * s.size, depth: 0.03 * s.power, debris: 5, fireball: 0.9, sound: Math.random() < 0.5, screenFlash: 0.05 }) });
  pr.onFly = (dt, self) => { G.fx.beam(self.prev, self.pos, R * 0.004, new THREE.Color(1, 0.8, 0.4), 6); };
  G.projectiles.push(pr);
  G.audio.shot();
  G.shake(0.03);
}

function mirv(G, aim) {
  const s = G.settings, pl = aim.planet, R = pl.R;
  const mesh = sharedAssets().rocket(3);
  let stage = 0;
  const pr = fireMissile(G, aim, { mesh, mscale: 0.045, speed: 0.9, trailScale: 1.8, onImpact: () => {} });
  const base = pr.onFly;
  pr.onFly = (dt, self) => {
    base(dt, self);
    const t = self.t;
    if (stage < 2 && t > 0.25 + stage * 0.2) {
      // odrzucenie stopnia
      const st = mesh.children.find(c => c.userData.stage === stage);
      if (st) { st.visible = false; const wp = self.pos.clone(); const back = self.prev.clone().sub(self.pos).normalize();
        const chunk = new THREE.Mesh(st.geometry, st.material); chunk.scale.copy(mesh.scale); chunk.position.copy(wp); chunk.quaternion.copy(mesh.quaternion); chunk.rotateX(Math.PI / 2); G.scene.add(chunk);
        const v = back.multiplyScalar(R * 0.15).add(V().randomDirection().multiplyScalar(R * 0.08));
        G.actors.push({ alive: true, age: 0, update(dt) { this.age += dt; chunk.position.addScaledVector(v, dt); chunk.rotation.x += dt * 2; chunk.rotation.z += dt; if (this.age > 6) { this.alive = false; G.scene.remove(chunk); } } });
        G.fx.burst(P.SMOKE, wp, null, 25, R * 0.06, { life: 3, s0: R * 0.03, s1: R * 0.08, drag: 1 });
        G.fx.burst(P.FIRE, wp, null, 15, R * 0.1, { life: 0.5, s0: R * 0.03, s1: R * 0.01, drag: 2 });
        G.audio.impact(0.3);
      }
      stage++;
    }
    if (stage === 2 && t > 0.72) {
      stage = 3; self.destroy();
      const n = Math.round(4 + s.count * 0.6);
      for (let i = 0; i < n; i++) {
        const d = jitterDir(aim.local, 0.15 * s.size);
        fireMissile(G, { planet: pl, local: d }, { start: self.pos.clone(), mscale: 0.02, speed: 1.8, accel: 2, onImpact: (G, pl, dd) => nukeBlast(G, pl, dd, 0.045 * s.size, s.power * 0.6, false) });
      }
      G.fx.flare(self.pos, R * 0.3, new THREE.Color(3, 2, 1), 0.3);
    }
  };
  G.audio.launch();
}

export function nukeBlast(G, pl, d, ang, power, thermo) {
  explode(G, pl, d, { ang, depth: ang * 0.35 * power, rim: ang * 0.08, scorch: 1, scorchExt: thermo ? 5 : 4, rays: 0.3, heat: 5 * power, mushroom: true, shell: true,
    hot: new THREE.Color(1, 1, 0.95), cool: new THREE.Color(1, 0.45, 0.1), fbInt: 4, flareMul: thermo ? 3 : 2, flareCol: new THREE.Color(6, 5.5, 5), screenFlash: thermo ? 2.2 : 1.3,
    dust: thermo ? 0.35 : 0.12, atmo: thermo ? 0.12 : 0.04, civ: 3, debris: 30, shockInt: 2, shockSpeed: 0.5, ringMul: thermo ? 7 : 5, boom: 1.6, integ: thermo ? 0.03 * power : 0.008 * power });
  if (thermo) for (let i = 1; i <= 2; i++) G.schedule(i * 0.5, () => { if (!pl.shattered) pl.addEvent(d, G.time, 0, ang * 1.5, 1.5, 0.6, 6); });
}

function quake(G, pl, dir, size, power) {
  const segs = pl.damage.crackNetwork(dir, 0.35 * size, 0.006 * Math.sqrt(size), 1, 6 + Math.round(power * 3), 0.008 * power);
  let i = 0;
  const actor = { alive: true, age: 0, t: 0, update(dt) {
    this.age += dt; this.t += dt;
    const per = Math.max(1, Math.ceil(segs.length / 40));
    while (this.t > 0.04 && i < segs.length) {
      this.t -= 0.04;
      for (let k = 0; k < per && i < segs.length; k++, i++) {
        const [a, b, w] = segs[i]; G.history.touch(); pl.damage.crackLine(a, b, w, 1, 0.006 * power);
        if (Math.random() < 0.3) { const p = pl.localToWorld(b, 1), n = pl.normalWorld(b); G.fx.burst(P.DUST, p, n, 4, pl.R * 0.05, { life: 3, s0: pl.R * 0.02, s1: pl.R * 0.06, drag: 1 }); }
      }
    }
    G.shake(0.12 * power * (1 - Math.min(1, this.age / 4)));
    if (i >= segs.length && this.age > 2.5) this.alive = false;
  } };
  pl.addDamage(0.02 * power * size); pl.lights = Math.max(0, pl.lights - 0.05 * size);
  G.audio.rumble(3.5, 0.5); G.audio.crack(); G.input.rumble(1, 0.6, 1500);
  G.actors.push(actor);
}

function globalCracks(G, pl, dir, power) {
  const segs = [];
  const n = Math.round(8 + power * 6);
  for (let k = 0; k < n; k++) segs.push(...pl.damage.crackNetwork(V().randomDirection(), 1.4, 0.012, 1, 2, 0.02 * power));
  segs.sort(() => Math.random() - 0.5);
  pl.crackLevel = (pl.crackLevel || 0) + power;
  let i = 0;
  G.actors.push({ alive: true, age: 0, update(dt) {
    this.age += dt;
    const per = Math.ceil(segs.length / 90);
    for (let k = 0; k < per && i < segs.length; k++, i++) {
      const [a, b, w] = segs[i]; G.history.touch(); pl.damage.crackLine(a, b, w * (1 + pl.crackLevel * 0.3), 1, 0.012 * power * pl.crackLevel);
      pl.damage.addHeat(b, w * 3, 1.5);
      if (Math.random() < 0.15) { const p = pl.localToWorld(b, 1), nn = pl.normalWorld(b); G.fx.burst(P.LAVA, p, nn, 6, pl.R * 0.2, { life: 1.5, s0: pl.R * 0.02, s1: pl.R * 0.005, acc: nn.clone().multiplyScalar(-pl.R * 0.3) }); }
    }
    G.shake(0.15);
    if (i >= segs.length) { this.alive = false; if (pl.crackLevel >= 2.5 && !pl.shattered) G.queueShatter(pl, 'explode', { power: 0.5, slow: true }); }
  } });
  pl.addDamage(0.12 * power); pl.lights *= 0.6; pl.dust += 0.1;
  G.audio.rumble(6, 0.6); G.audio.crack(); G.input.rumble(1, 1, 2500);
  G.toast(pl.crackLevel >= 2.5 ? 'Skorupa się rozpada!' : 'Kontynenty pękają – kolejne użycie rozbije planetę');
}

function volcano(G, pl, dir, size, power) {
  const R = pl.R;
  G.history.touch();
  pl.damage.raise(dir, 0.08 * size, 0.035 * size);
  pl.damage.crater(dir, 0.015 * size, 0.06, { rim: 0, scorch: 0.6, heat: 6 });
  const segs = pl.damage.crackNetwork(dir, 0.15 * size, 0.005, 0.8, 5, 0.004);
  for (const s of segs) pl.damage.crackLine(s[0], s[1], s[2], 0.8);
  G.audio.explosion(1.5); G.audio.rumble(8, 0.4);
  return { alive: true, age: 0, t: 0, life: 14 + power * 6, update(dt) {
    this.age += dt; this.t += dt;
    if (pl.shattered) { this.alive = false; return; }
    const p = pl.localToWorld(dir, 1.0), n = pl.normalWorld(dir);
    const f = Math.min(1, this.age) * Math.min(1, (this.life - this.age) / 3);
    if (this.t > 0.03) {
      this.t = 0;
      for (let i = 0; i < 6 * f; i++) {
        const v = n.clone().multiplyScalar(R * rnd(0.3, 0.7) * size * power).add(V().randomDirection().multiplyScalar(R * 0.12 * size));
        G.fx.emit(P.LAVA, p, v, { life: rnd(1.5, 2.5), s0: R * 0.02 * size, s1: R * 0.008, acc: n.clone().multiplyScalar(-R * 0.45 * size * power) });
      }
      G.fx.emit(P.ASH, p.clone().addScaledVector(n, R * 0.02), n.clone().multiplyScalar(R * 0.12 * size).add(V().randomDirection().multiplyScalar(R * 0.02)), { life: rnd(6, 10), s0: R * 0.03 * size, s1: R * 0.16 * size, drag: 0.25 });
      if (Math.random() < 0.3) G.fx.spawnDebris(p.clone().addScaledVector(n, R * 0.02), n.clone().multiplyScalar(R * rnd(0.2, 0.5)).add(V().randomDirection().multiplyScalar(R * 0.15)), R * rnd(0.003, 0.008), 2.5);
      G.fx.glowNow(p, R * 0.12 * size, new THREE.Color(3, 1, 0.3));
      pl.damage.addHeat(dir, 0.03 * size, 0.3);
      // lawa spływa – rosnące jęzory
      if (Math.random() < 0.15) { const s = segs[(Math.random() * segs.length) | 0]; G.history.touch(); pl.damage.crackLine(s[0], s[1], s[2] * 1.5, 0.4, 0.001); pl.damage.addHeat(s[1], 0.02, 1); }
      pl.dust += 0.0015 * power * size;
    }
    if (Math.random() < 0.02) G.shake(0.06);
    if (this.age > this.life) this.alive = false;
  } };
}

function wildfire(G, pl, dir, power) {
  const R = pl.R; let r0 = 0;
  pl.addEvent(dir, G.time, 2, 0, power, 0.12, 30);
  G.audio.rumble(4, 0.2);
  return { alive: true, age: 0, t: 0, update(dt) {
    if (pl.shattered) { this.alive = false; return; }
    this.age += dt; this.t += dt;
    const r1 = Math.min(Math.PI, 0.12 * this.age);
    if (this.t > 0.25) {
      this.t = 0; G.history.touch();
      pl.damage.scorchRing(dir, r0, r1 + 0.02, 0.5 * power, 0);
      // ogień: ciepło na froncie
      for (let k = 0; k < 6; k++) {
        const ax = V().randomDirection(); ax.sub(dir.clone().multiplyScalar(ax.dot(dir))).normalize();
        const d = dir.clone().applyAxisAngle(ax, r1).normalize();
        pl.damage.addHeat(d, 0.05, 0.8);
        const p = pl.localToWorld(d, 1), n = pl.normalWorld(d);
        G.fx.burst(P.FIRE, p, n, 3, R * 0.02, { life: 1.5, s0: R * 0.025, s1: R * 0.01, drag: 1 });
        G.fx.burst(P.SMOKE, p, n, 2, R * 0.04, { life: 6, s0: R * 0.02, s1: R * 0.1, drag: 0.5 });
      }
      pl.lights = Math.max(0, pl.lights - 0.01); pl.dust += 0.002 * power; pl.atmoHealth = Math.max(0.3, pl.atmoHealth - 0.002);
      r0 = r1;
    }
    if (r1 >= Math.PI) this.alive = false;
  } };
}

function shockwave(G, pl, dir, power) {
  const R = pl.R; let r0 = 0;
  pl.addEvent(dir, G.time, 0, 0.05, 2 * power, 0.5, 8);
  G.history.touch();
  explode(G, pl, dir, { ang: 0.03, depth: 0.02, debris: 10 });
  G.audio.explosion(2.5); G.input.rumble(1, 1, 1200);
  return { alive: true, age: 0, t: 0, update(dt) {
    if (pl.shattered) { this.alive = false; return; }
    this.age += dt; this.t += dt;
    const r1 = Math.min(Math.PI, 0.5 * this.age);
    if (this.t > 0.08) {
      this.t = 0; G.history.touch();
      pl.damage.scorchRing(dir, r0, r1, 0.35 * power, 0.004 * power);
      for (let k = 0; k < 5; k++) {
        const ax = V().randomDirection(); ax.sub(dir.clone().multiplyScalar(ax.dot(dir))).normalize();
        const d = dir.clone().applyAxisAngle(ax, r1).normalize(); const p = pl.localToWorld(d, 1), n = pl.normalWorld(d);
        G.fx.burst(P.DUST, p, n, 3, R * 0.06, { life: 2.5, s0: R * 0.03, s1: R * 0.08, drag: 1.2 });
      }
      pl.lights = Math.max(0, pl.lights - 0.02 * power);
      r0 = r1;
    }
    G.shake(0.05 * power);
    if (r1 >= Math.PI) { this.alive = false; pl.addDamage(0.04 * power); }
  } };
}

function tesla(G, pl, dir, power, size) {
  const R = pl.R; let cur = dir.clone(); let hops = Math.round(10 + power * 8);
  const hd = V().randomDirection();
  return { alive: true, age: 0, t: 0, update(dt) {
    if (pl.shattered) { this.alive = false; return; }
    this.age += dt; this.t += dt;
    if (this.t > 0.07 && hops > 0) {
      this.t = 0; hops--;
      hd.add(V().randomDirection().multiplyScalar(1.2)); hd.sub(cur.clone().multiplyScalar(hd.dot(cur))).normalize();
      const next = cur.clone().addScaledVector(hd, 0.05 * size).normalize();
      const a = pl.localToWorld(cur, 1.003), b = pl.localToWorld(next, 1.003);
      for (let k = 0; k < 2; k++) lightning(G, a, b, R, new THREE.Color(0.7, 0.85, 2));
      G.history.touch();
      pl.damage.crackLine(cur, next, 0.004 * size, 0.6, 0.002);
      pl.damage.scorch(next, 0.02 * size, 0.6);
      pl.damage.addHeat(next, 0.02 * size, 1.5);
      pl.addEvent(next, G.time, 5, 0.03 * size, 1, 0, 0.4);
      G.fx.burst(P.ENERGY, b, pl.normalWorld(next), 12, R * 0.3, { life: 0.6, s0: R * 0.015, s1: 0.001, drag: 2 });
      G.fx.flare(b, R * 0.2, new THREE.Color(1.5, 2, 4), 0.25);
      pl.lights = Math.max(0, pl.lights - 0.006);
      G.audio.zap();
      cur = next;
    }
    if (hops <= 0) this.alive = false;
  } };
}

export function weaponById(id) { return WEAPONS.find(w => w.id === id); }

// eksport pomocników dla dodatkowych broni (weapons2.js)
export { fireMissile, impactor, launchPoint, ctrlPoint, trail, beamWeapon, lightning, quake, volcano, wildfire, shockwave, tesla, bodyImpact, globalCracks };
