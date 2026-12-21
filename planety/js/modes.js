// Tryby gry: Przetrwanie, Układ Słoneczny, Własny scenariusz, Tryb kinowy (reżyser), Kreator planet.
import * as THREE from 'three';
import { WEAPONS, explode, jitterDir } from './weapons.js?v=20261221c';
import { Projectile, sharedAssets, C } from './objects.js?v=20261221c';
import { P } from './fx.js?v=20261221c';
import { Menu } from './ui.js?v=20261221c';
import { PLANETS, customDef } from './planetdefs.js?v=20261221c';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const own = m => { m.userData.own = true; return m; };
const rnd = (a, b) => a + Math.random() * (b - a);

// =====================================================================
// PRZETRWANIE – obroń planetę przed falami zagrożeń
// =====================================================================
export const DEFENSE = [
  { id: 'dlaser', cat: 'defense', name: 'Laser obronny', desc: 'Trzymaj RT i prowadź wiązkę po celach', col: C.cyan, fire: 'hold', space: true, cursor: 0 },
  { id: 'flak', cat: 'defense', name: 'Działo przeciwlotnicze', desc: 'Pocisk wybuchający przy celu najbliżej kursora', col: C.gold, fire: 'press', rate: 3, space: true, cursor: 0 },
  { id: 'shield', cat: 'defense', name: 'Impuls tarczy', desc: 'Niszczy wszystko blisko planety (odnowienie 20 s)', col: C.blue, fire: 'press', rate: 5, space: true, cursor: 0 },
];

export class Survival {
  constructor(G) {
    this.G = G; this.wave = 0; this.score = 0; this.threats = []; this.spawnQ = 0; this.gap = 3; this.shieldCd = 0; this.over = false;
    try { this.best = +localStorage.getItem('pd_best') || 0; } catch (e) { this.best = 0; }
    G.toast('Przetrwanie: broń planety! RT – strzał, celuj prawą gałką');
  }
  get name() { return 'Przetrwanie'; }
  nextWave() {
    this.wave++; this.spawnQ = 3 + this.wave * 3; this.spawnT = 0;
    this.G.toast(`Fala ${this.wave}`);
    this.G.audio.ui('ok');
  }
  spawn() {
    const G = this.G, pl = G.main; const R = pl.R;
    const toCam = G.camera.position.clone().sub(pl.position).normalize();
    const n = toCam.clone().add(V().randomDirection().multiplyScalar(0.9)).normalize();
    const local = pl.worldToLocalDir(pl.position.clone().addScaledVector(n, R));
    const r = Math.random();
    const kind = this.wave >= 3 && r < 0.15 ? 'big' : (this.wave >= 2 && r < 0.4 ? 'missile' : (r < 0.55 && this.wave >= 4 ? 'comet' : 'rock'));
    const a = sharedAssets();
    let mesh, hp, speed, size, blast;
    if (kind === 'missile') { mesh = a.missile(); mesh.scale.setScalar(R * 0.035); hp = 0.6; speed = 0.5 + this.wave * 0.04; size = R * 0.03; blast = { ang: 0.05, depth: 0.03 }; }
    else if (kind === 'big') { mesh = new THREE.Mesh(a.rocks[0], own(a.rockMat.clone())); size = R * 0.09; mesh.scale.setScalar(size); hp = 5; speed = 0.25 + this.wave * 0.02; blast = { ang: 0.22, depth: 0.25, crack: true, integ: 0.08 }; }
    else if (kind === 'comet') { mesh = new THREE.Mesh(a.rocks[2], own(a.iceMat.clone())); size = R * 0.04; mesh.scale.setScalar(size); hp = 1.5; speed = 0.75 + this.wave * 0.04; blast = { ang: 0.1, depth: 0.08 }; }
    else { mesh = new THREE.Mesh(a.rocks[(Math.random() * 3) | 0], own(a.rockMat.clone())); size = R * rnd(0.025, 0.045); mesh.scale.setScalar(size); hp = 1; speed = 0.35 + this.wave * 0.03; blast = { ang: size / R * 2.6, depth: size / R * 2 }; }
    const from = n.clone().add(V().randomDirection().multiplyScalar(0.8)).normalize();
    const start = pl.position.clone().addScaledVector(from, R * rnd(5, 7));
    const pr = new Projectile(G, { start, planet: pl, local, speed: R * speed, mesh, mode: 'straight', hp, hostile: true, size, kind, spin: 1,
      onImpact: (G, pl2, d) => { explode(G, pl2, d, { ...blast, debris: 20, integ: (blast.integ ?? 0.025) }); this.hitPlanet(); } });
    pr.onFly = (dt, self) => {
      if (kind === 'comet') G.fx.emit(P.ICE, self.pos, pl.sunDir.clone().negate().multiplyScalar(R * 0.5), { life: 1.5, s0: size, s1: size * 3, drag: 0.2 });
      if (kind === 'missile') G.fx.emit(P.SMOKE, self.pos, V(), { life: 2, s0: size * 0.5, s1: size * 2, drag: 1 });
      if (kind === 'big' || kind === 'rock') self.mesh.rotation.x += dt;
      G.fx.glowNow(self.pos, size * 5, new THREE.Color(1.6, 0.4, 0.2));
    };
    G.projectiles.push(pr); this.threats.push(pr);
  }
  hitPlanet() { this.G.input.rumble(1, 1, 400); }
  kill(t) {
    const G = this.G; if (!t.alive) return;
    t.destroy();
    const R = G.main.R;
    G.fx.fireball(t.pos, t.size * 3, 0.9, new THREE.Color(1, 0.95, 0.8), new THREE.Color(1, 0.4, 0.1), 3);
    G.fx.burst(P.SPARK, t.pos, null, 40, R * 0.5, { life: 1, s0: R * 0.01, s1: 0.001, drag: 1 });
    G.fx.burst(P.FIRE, t.pos, null, 20, R * 0.2, { life: 0.8, s0: t.size, s1: t.size * 2, drag: 2 });
    for (let i = 0; i < 5; i++) G.fx.spawnDebris(t.pos, V().randomDirection().multiplyScalar(R * 0.3), t.size * rnd(0.15, 0.35), 1.5);
    G.audio.explosion(0.5);
    this.score += Math.round(10 * this.wave * (t.kind === 'big' ? 5 : 1));
  }
  // obrona
  fire(w, aim, dt, held, pressed) {
    const G = this.G, pl = G.main, R = pl.R;
    const alive = this.threats.filter(t => t.alive);
    if (w.id === 'dlaser') {
      if (!held) { G.audio.loop('beam', false); return; }
      const st = pl.position.clone().add(G.camera.position.clone().sub(pl.position).normalize().multiplyScalar(R * 1.05)).add(V().setFromMatrixColumn(G.camera.matrixWorld, 1).multiplyScalar(-R * 0.4));
      const ray = aim.ray; let end = ray.origin.clone().addScaledVector(ray.direction, G.camera.position.distanceTo(pl.position) * 2);
      let hitT = null, best = 1e9;
      for (const t of alive) { const v = t.pos.clone().sub(ray.origin); const proj = v.dot(ray.direction); if (proj < 0) continue; const d = v.addScaledVector(ray.direction, -proj).length(); if (d < t.size * 2.5 && proj < best) { best = proj; hitT = t; } }
      if (hitT) { end = hitT.pos.clone(); hitT.hp -= dt * 2.2; G.fx.burst(P.SPARK, end, null, 4, R * 0.3, { life: 0.5, s0: R * 0.01, s1: 0.001 }); if (hitT.hp <= 0) this.kill(hitT); }
      G.fx.beam(st, end, R * 0.006, new THREE.Color(0.3, 1, 1), 4); G.fx.beam(st, end, R * 0.002, new THREE.Color(1, 1, 1), 3);
      G.fx.glowNow(end, R * 0.08, new THREE.Color(1, 3, 3));
      G.audio.loop('beam', true, 'laser', 2);
    } else if (w.id === 'flak' && pressed) {
      let tgt = null, bestA = 0.08;
      for (const t of alive) { const a = t.pos.clone().sub(aim.ray.origin).normalize().angleTo(aim.ray.direction); if (a < bestA) { bestA = a; tgt = t; } }
      const p = tgt ? tgt.pos.clone() : aim.ray.origin.clone().addScaledVector(aim.ray.direction, G.camera.position.distanceTo(pl.position) * 0.8);
      G.schedule(0.15, () => {
        G.fx.fireball(p, R * 0.12, 0.6, new THREE.Color(1, 0.9, 0.6), new THREE.Color(1, 0.5, 0.1), 2.5);
        G.fx.burst(P.SPARK, p, null, 50, R * 0.6, { life: 0.7, s0: R * 0.008, s1: 0.001 });
        for (const t of this.threats) if (t.alive && t.pos.distanceTo(p) < R * 0.2) { t.hp -= 1.2; if (t.hp <= 0) this.kill(t); }
        G.audio.explosion(0.3);
      });
      G.audio.shot();
    } else if (w.id === 'shield' && pressed) {
      if (this.shieldCd > 0) { G.toast(`Tarcza ładuje się: ${Math.ceil(this.shieldCd)} s`, 1200); return; }
      this.shieldCd = 20;
      G.fx.shell(pl.position, R * 1.8, 1.2, new THREE.Color(0.4, 0.7, 1), 2.5);
      G.render.addFlash(0.4, new THREE.Color(0.5, 0.7, 1));
      for (const t of alive) if (t.pos.distanceTo(pl.position) < R * 1.9) this.kill(t);
      G.audio.explosion(1); G.input.rumble(0.6, 1, 500);
    }
  }
  update(dt) {
    const G = this.G; if (this.over) return;
    this.shieldCd = Math.max(0, this.shieldCd - dt);
    this.threats = this.threats.filter(t => t.alive);
    if (this.spawnQ > 0) { this.spawnT -= dt; if (this.spawnT <= 0) { this.spawn(); this.spawnQ--; this.spawnT = Math.max(0.35, 2.2 - this.wave * 0.15) * rnd(0.6, 1.3); } }
    else if (!this.threats.length) { this.gap -= dt; if (this.gap <= 0) { this.gap = 4; this.nextWave(); } }
    if (G.main.shattered || G.main.integrity < 0.04) this.gameOver();
  }
  hud() { return `Fala <b>${this.wave}</b> · Zagrożenia <b>${this.threats.length + this.spawnQ}</b> · Wynik <b>${this.score}</b><br>Tarcza: ${this.shieldCd > 0 ? Math.ceil(this.shieldCd) + ' s' : '<b>gotowa</b>'} · Rekord ${this.best}`; }
  gameOver() {
    if (this.over) return; this.over = true;
    const G = this.G;
    if (this.score > this.best) { this.best = this.score; try { localStorage.setItem('pd_best', String(this.best)); } catch (e) {} }
    G.schedule(2.5, () => {
      G.ui.push(new Menu({ title: 'Planeta upadła', subtitle: `Przetrwane fale: ${Math.max(0, this.wave - 1)} · Wynik: ${this.score} · Rekord: ${this.best}`, cls: 'center',
        items: [{ label: 'Zagraj ponownie', onSelect: () => { G.ui.clear(); G.startMode('survival'); } }, { label: 'Menu główne', onSelect: () => G.toMainMenu() }],
        onBack: () => G.toMainMenu() }));
    });
  }
  dispose() { for (const t of this.threats) t.destroy(); }
}

// =====================================================================
// UKŁAD SŁONECZNY – wiele ciał, orbity, kolizje, wspólna fizyka
// =====================================================================
const SOLAR = [
  { id: 'sun', r: 5.0, dist: 0, speed: 0 },
  { id: 'venus', r: 0.95, dist: 15, speed: 0.06 },
  { id: 'earth', r: 1.0, dist: 22, speed: 0.045 },
  { id: 'moon', r: 0.3, dist: 2.6, speed: 0.35, parent: 'earth' },
  { id: 'mars', r: 0.62, dist: 30, speed: 0.035 },
  { id: 'jupiter', r: 2.6, dist: 44, speed: 0.02 },
  { id: 'saturn', r: 2.2, dist: 60, speed: 0.015 },
];
export class Solar {
  constructor(G) { this.G = G; this.focusIdx = 2; }
  get name() { return 'Układ Słoneczny'; }
  async build() {
    const G = this.G;
    G.clearWorld();
    for (const s of SOLAR) {
      const def = PLANETS.find(p => p.id === s.id);
      const tex = await G.getTex(def, s.id === 'sun' ? 1024 : 1024);
      const pl = G.makePlanet(def, tex, { scale: s.r / def.radius, damageRes: 512, segments: s.id === 'moon' ? 64 : 112 });
      pl.orbit = { ...s, a: Math.random() * 6.28 };
      pl.fixed = true; pl.onRails = true;
      if (s.id === 'sun') { pl.isSun = true; }
    }
    G.main = G.planets.find(p => p.def.id === 'earth');
    this.sun = G.planets.find(p => p.isSun);
    this.sunAttr = { pos: this.sun.position, gm: 6, soft: 5, horizon: 5 };
    G.fx.attractors.push(this.sunAttr);
    G.render.skyU.uSunVis.value = 0;
    this.focus(2, true);
  }
  focus(i, snap) {
    const G = this.G; const bodies = G.planets.filter(p => p.orbit);
    this.focusIdx = (i + bodies.length) % bodies.length;
    G.focus = bodies[this.focusIdx];
    G.cam.setDist(G.focus.R * (G.focus.isSun ? 3.2 : 4), snap);
    G.toast(`Kamera: ${G.focus.def.name}`, 1400);
  }
  cycle() { this.focus(this.focusIdx + 1); }
  update(dt) {
    const G = this.G; const sunPos = this.sun.position;
    for (const p of G.planets) {
      const o = p.orbit; if (!o || p.isSun) continue;
      if (p.onRails) {
        o.a += o.speed * dt;
        const parent = o.parent ? G.planets.find(q => q.def.id === o.parent) : this.sun;
        const c = parent ? parent.position : sunPos;
        const prev = p.position.clone();
        p.position.set(c.x + Math.cos(o.a) * o.dist, c.y + Math.sin(o.a * 0.5) * o.dist * 0.02, c.z + Math.sin(o.a) * o.dist);
        p.vel.copy(p.position).sub(prev).divideScalar(Math.max(dt, 1e-4));
        // wytrącenie z orbity przez czarną dziurę
        for (const bh of G.blackholes) if (bh.pos.distanceTo(p.position) < 12 * Math.sqrt(bh.mass)) { p.onRails = false; p.fixed = false; }
      } else {
        // swobodny lot w polu Słońca
        const d = sunPos.clone().sub(p.position); const r = d.length();
        p.vel.addScaledVector(d.normalize(), this.sunAttr.gm * 2 / Math.max(r * r, 25) * dt);
      }
    }
    // kolizje ciał
    const bodies = G.planets.filter(p => !p.shattered && p.orbit);
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j];
      const d = a.position.distanceTo(b.position);
      if (d < (a.R + b.R) * 0.95) this.collide(a, b);
    }
    for (const p of G.planets) if (!p.shattered && !p.isSun && p.position.distanceTo(sunPos) < this.sun.R + p.R * 0.5) { G.history.touch(); G.queueShatter(p, 'explode', { power: 0.6 }); this.sun.damage.crater(this.sun.worldToLocalDir(p.position), p.R / this.sun.R * 1.5, 0.15, { heat: 6 }); }
  }
  collide(a, b) {
    const G = this.G;
    const small = a.R < b.R ? a : b, big = small === a ? b : a;
    if (big.isSun) { G.queueShatter(small, 'explode', { power: 0.6 }); return; }
    const dirBig = big.worldToLocalDir(small.position), dirSmall = small.worldToLocalDir(big.position);
    explode(G, big, dirBig, { ang: Math.min(1.2, small.R / big.R * 1.2), depth: Math.min(0.8, small.R / big.R), crack: true, debris: 120, shell: true, integ: small.R / big.R, screenFlash: 1.5, boom: 2 });
    explode(G, small, dirSmall, { ang: 0.8, depth: 0.6, debris: 60, sound: false });
    G.queueShatter(small, 'explode', { power: 1 });
    if (small.R / big.R > 0.5) G.queueShatter(big, 'explode', { power: 1 });
    big.onRails = false; big.fixed = false; big.vel.addScaledVector(small.vel, small.mass / (big.mass + small.mass));
  }
  dispose() { const i = this.G.fx.attractors.indexOf(this.sunAttr); if (i >= 0) this.G.fx.attractors.splice(i, 1); this.G.render.skyU.uSunVis.value = 1; }
}

// =====================================================================
// REŻYSER – tryb kinowy oraz wykonywanie scenariuszy
// =====================================================================
const CINE_WEAPONS = ['nuke', 'tsar', 'meteor', 'asteroid', 'comet', 'mirv', 'rain', 'salvo', 'olaser', 'deathray', 'ebeam', 'giantlaser', 'antimatter', 'plasma', 'quake', 'volcano', 'chain', 'tesla', 'gravity', 'sats', 'shockwave', 'moonfall', 'blackhole', 'globalcrack', 'disruptor', 'railgun'];
export class Director {
  constructor(G, opts = {}) {
    this.G = G; this.t = 1.5; this.hold = null; this.steps = opts.steps || null; this.si = 0; this.done = false; this.resetT = 0; this.loop = opts.loop ?? !opts.steps;
    this.point = null;
  }
  get name() { return this.steps ? 'Scenariusz' : 'Tryb kinowy'; }
  pickPoint(spread = 1.0) {
    const G = this.G, pl = G.main;
    const toCam = G.camera.position.clone().sub(pl.position).normalize();
    const n = toCam.add(V().randomDirection().multiplyScalar(0.6 * spread)).normalize();
    return pl.worldToLocalDir(pl.position.clone().addScaledVector(n, pl.R));
  }
  fireWeapon(id, local, dur = 2.5) {
    const G = this.G, pl = G.main; const w = WEAPONS.find(x => x.id === id); if (!w || pl.shattered) return;
    const aim = { hit: true, planet: pl, local: local.clone(), point: pl.localToWorld(local, 1), spacePoint: pl.position.clone().addScaledVector(pl.normalWorld(local), pl.R * 2), ray: null };
    G.cam.lookAtPoint(aim.point);
    if (w.fire === 'hold') {
      const st = {}; let age = 0; const drift = V().randomDirection().multiplyScalar(0.05);
      G.actors.push({ alive: true, update: (dt) => { age += dt; if (pl.shattered) { this._end(st); return; } aim.local.add(drift.clone().multiplyScalar(dt)).normalize(); aim.point = pl.localToWorld(aim.local, 1); w.hold(G, aim, dt, st); if (age > dur) this._end(st); }, _st: st, get alive2() { return true; } });
      this.hold = G.actors[G.actors.length - 1];
    } else w.press(G, aim);
  }
  _end(st) { const a = this.hold; if (a) a.alive = false; st.cleanup?.(); this.G.audio.loop('beam', false); this.hold = null; }
  update(dt) {
    const G = this.G;
    if (this.hold) { if (!this.hold.alive) this.hold = null; else return; }
    if (G.main.shattered) {
      this.resetT += dt;
      if (this.resetT > 12) { this.resetT = 0; if (this.loop) G.cineNextPlanet(); else { this.done = true; } }
      return;
    }
    this.t -= dt; if (this.t > 0) return;
    if (this.steps) {
      if (this.si >= this.steps.length) { if (!this.done) { this.done = true; G.toast('Scenariusz zakończony – Menu: opcje, B: wyjście', 4000); } return; }
      const s = this.steps[this.si++];
      const base = this.pickPoint(s.target === 2 ? 1.6 : 0.6);
      const keep = s.target === 1 ? (this.point || (this.point = base)) : null;
      for (let k = 0; k < s.count; k++) G.schedule(k * Math.min(0.6, s.delay * 0.5), () => this.fireWeapon(s.weapon, keep ? jitterDir(keep, 0.03) : (s.target === 2 ? this.pickPoint(1.6) : jitterDir(base, 0.15))));
      this.t = s.delay + s.count * Math.min(0.6, s.delay * 0.5);
      G.toast(`${WEAPONS.find(w => w.id === s.weapon)?.name ?? ''} ×${s.count}`, 1500);
    } else {
      const id = CINE_WEAPONS[(Math.random() * CINE_WEAPONS.length) | 0];
      if (id === 'blackhole' && (G.blackholes.length || Math.random() < 0.6)) { this.t = 0.2; return; }
      if (id === 'globalcrack' && Math.random() < 0.5) { this.t = 0.2; return; }
      this.fireWeapon(id, this.pickPoint(1), rnd(2, 4));
      this.t = rnd(2.5, 4.5);
    }
  }
  dispose() { if (this.hold) this._end(this.hold._st || {}); }
}

export const SCENARIO_PRESETS = [
  { name: 'Armagedon', steps: [{ weapon: 'asteroid', count: 6, delay: 3, target: 2 }, { weapon: 'meteor', count: 1, delay: 4, target: 0 }, { weapon: 'globalcrack', count: 1, delay: 4, target: 0 }, { weapon: 'moonfall', count: 1, delay: 6, target: 0 }] },
  { name: 'Wojna nuklearna', steps: [{ weapon: 'mirv', count: 3, delay: 4, target: 2 }, { weapon: 'nuke', count: 8, delay: 3, target: 2 }, { weapon: 'tsar', count: 2, delay: 5, target: 2 }] },
  { name: 'Gniew z orbity', steps: [{ weapon: 'sats', count: 2, delay: 6, target: 0 }, { weapon: 'olaser', count: 2, delay: 3, target: 0 }, { weapon: 'deathray', count: 1, delay: 4, target: 1 }, { weapon: 'giantlaser', count: 1, delay: 6, target: 1 }] },
  { name: 'Koniec żywiołów', steps: [{ weapon: 'quake', count: 3, delay: 3, target: 2 }, { weapon: 'volcano', count: 4, delay: 2, target: 2 }, { weapon: 'wildfire', count: 1, delay: 6, target: 0 }, { weapon: 'shockwave', count: 1, delay: 6, target: 0 }] },
  { name: 'Horyzont zdarzeń', steps: [{ weapon: 'gravity', count: 2, delay: 6, target: 0 }, { weapon: 'blackhole', count: 1, delay: 20, target: 0 }] },
];

// =====================================================================
// KREATOR PLANET
// =====================================================================
const STYLES = ['Skalista', 'Oceaniczna', 'Lodowa', 'Wulkaniczna', 'Gazowa'];
const NAMES = ['Nova Terra', 'Kepler-X', 'Erebus', 'Aquilon', 'Helios IV', 'Vesper', 'Orkus', 'Lumen', 'Tytania', 'Morrigan'];
export function creatorMenu(G) {
  const c = G.creator || (G.creator = { name: NAMES[0], nameIdx: 0, style: 0, seed: 7, ocean: 0.5, mount: 0.5, landHue: 0.28, seaHue: 0.6, ice: 0.3, lava: 0, clouds: 0.5, atmo: 0.8, atmoHue: 0.58, rings: false, size: 1 });
  let timer = 0;
  const preview = () => { clearTimeout(timer); timer = setTimeout(() => G.previewCustom(customDef(c), 1024), 220); };
  const applyStyle = () => {
    const s = c.style;
    if (s === 1) Object.assign(c, { ocean: 0.68, ice: 0.25, lava: 0, clouds: 0.7 });
    if (s === 2) Object.assign(c, { ocean: 0.3, ice: 1, lava: 0, landHue: 0.58, seaHue: 0.55, clouds: 0.2 });
    if (s === 3) Object.assign(c, { ocean: 0.0, ice: 0, lava: 0.9, landHue: 0.05, clouds: 0, atmoHue: 0.05 });
    if (s === 0) Object.assign(c, { ocean: 0.48, ice: 0.3, lava: 0 });
  };
  const sl = (label, key, min, max, step, fmt, desc) => ({ label, kind: 'slider', min, max, step, get: () => c[key], set: v => { c[key] = v; }, onChange: preview, fmt, desc });
  const pct = v => Math.round(v * 100) + '%';
  const hue = v => Math.round(v * 360) + '°';
  const m = new Menu({
    title: 'Kreator planet', subtitle: 'Zmiany widać na żywo w tle', cls: 'side',
    items: [
      { label: 'Nazwa', kind: 'select', options: NAMES, get: () => c.nameIdx, set: v => { c.nameIdx = v; c.name = NAMES[v]; } },
      { label: 'Typ', kind: 'select', options: STYLES, get: () => c.style, set: v => { c.style = v; applyStyle(); m.refresh(); }, onChange: preview },
      sl('Ziarno losowości', 'seed', 1, 99, 1, v => v, 'Każda liczba to inny układ kontynentów'),
      sl('Poziom oceanów', 'ocean', 0, 0.9, 0.05, pct),
      sl('Góry', 'mount', 0, 1, 0.05, pct),
      sl('Barwa lądu', 'landHue', 0, 1, 0.02, hue),
      sl('Barwa oceanu', 'seaHue', 0, 1, 0.02, hue),
      sl('Lód polarny', 'ice', 0, 1, 0.05, pct),
      sl('Rzeki lawy', 'lava', 0, 1, 0.05, pct),
      sl('Chmury', 'clouds', 0, 1, 0.05, pct),
      sl('Atmosfera', 'atmo', 0, 1.5, 0.05, pct),
      sl('Barwa atmosfery', 'atmoHue', 0, 1, 0.02, hue),
      { label: 'Pierścienie', kind: 'toggle', get: () => c.rings, set: v => { c.rings = v; }, onChange: preview },
      sl('Rozmiar', 'size', 0.5, 2.5, 0.1, v => v.toFixed(1)),
      { label: '▶  Graj tą planetą', onSelect: () => { G.ui.clear(); G.customDef = customDef(c); G.startMode('sandbox', G.customDef); } },
      { label: 'Wróć', onSelect: () => G.toMainMenu() },
    ],
    onBack: () => G.toMainMenu(),
  });
  m.onOpen = () => G.previewCustom(customDef(c), 1024);
  c.seed = c.seed ?? 7;
  return m;
}
