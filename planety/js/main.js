// Planetary Destruction – główna pętla, stan gry, kamera, historia (cofanie), menu i tryby.
import * as THREE from 'three';
import { Renderer } from './render.js?v=20261221f';
import { Baker, loadEarthMask, loadRealEarth, realTex, cpuEarthTextures } from './bake.js?v=20261221f';
import { Planet, cubeSphere } from './planet.js?v=20261221f';
import { FX, P } from './fx.js?v=20261221f';
import { Audio, Music, Voice } from './audio.js?v=20261221f';
import { weaponIcon } from './icons.js?v=20261221f';
import { CityLayer } from './city.js?v=20261221f';
import { Input } from './input.js?v=20261221f';
import { UI, Menu } from './ui.js?v=20261221f';
import { WEAPONS, CATS, explode } from './weapons.js?v=20261221f';
import './weapons2.js';
import { PLANETS, planetById } from './planetdefs.js?v=20261221f';
import { BlackHole } from './objects.js?v=20261221f';
import { Survival, DEFENSE, Solar, Director, SCENARIO_PRESETS, creatorMenu } from './modes.js?v=20261221f';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const SEGS = [96, 128, 160, 192];
const QNAMES = ['Niska', 'Średnia', 'Wysoka', 'Ultra'];
const QS = new URLSearchParams(location.search);
const TEX_SCALE = QS.has('texscale') ? +QS.get('texscale') : 1;

// ---------------- historia (cofanie / ponawianie) ----------------
class History {
  constructor(G) { this.G = G; this.undo = []; this.redo = []; this.open = null; this.bytes = 0; }
  touch() {
    const G = this.G; const now = performance.now();
    if (!this.open) {
      this.open = { t: now, planets: new Map() };
      for (const p of G.planets) this.open.planets.set(p, { before: p.scalarState() });
    }
    this.open.t = now;
  }
  // wywoływane przez DamageMap przed pierwszą modyfikacją w akcji
  onDamageTouch(pl) {
    this.touch();
    const e = this.open.planets.get(pl) || { before: pl.scalarState() };
    this.open.planets.set(pl, e);
    pl.damage.openAction();
  }
  tick() { if (this.open && performance.now() - this.open.t > 1400) this.close(); }
  close() {
    const o = this.open; if (!o) return; this.open = null;
    const entries = [];
    for (const [pl, e] of o.planets) {
      if (!this.G.planets.includes(pl)) continue;
      const region = pl.damage.closeAction();
      const after = pl.scalarState();
      const changed = region || JSON.stringify(after) !== JSON.stringify(e.before);
      if (changed) entries.push({ pl, region, before: e.before, after });
    }
    if (!entries.length) return;
    const bytes = entries.reduce((s, e) => s + (e.region?.bytes || 0), 0);
    this.undo.push({ entries, bytes }); this.bytes += bytes;
    this.redo.forEach(r => this.bytes -= r.bytes); this.redo = [];
    while (this.undo.length > 40 || this.bytes > 48e6) { const r = this.undo.shift(); this.bytes -= r.bytes; }
  }
  doUndo() {
    this.close();
    const a = this.undo.pop(); if (!a) { this.G.toast('Nie ma czego cofnąć'); return; }
    for (const e of a.entries) { if (e.region) e.pl.damage.applyRegion(e.region, 'before'); e.pl.applyScalar(e.before); }
    this.redo.push(a); this.G.toast('Cofnięto', 1000); this.G.audio.ui('back');
  }
  doRedo() {
    this.close();
    const a = this.redo.pop(); if (!a) { this.G.toast('Nie ma czego ponowić'); return; }
    for (const e of a.entries) {
      if (e.region) e.pl.damage.applyRegion(e.region, 'after');
      e.pl.applyScalar(e.after);
      if (e.after.shattered && !e.pl.shattered) this.G.doShatter(e.pl, 'explode', { power: 1, noHistory: true });
    }
    this.undo.push(a); this.G.toast('Ponowiono', 1000); this.G.audio.ui('ok');
  }
  clear() { this.undo = []; this.redo = []; this.open = null; this.bytes = 0; for (const p of this.G.planets) p.damage.action = null; }
}

// ---------------- kamera orbitalna ----------------
// miejsca do szybkiego lotu (nazwa, szer., dł., wysokość kamery w km)
const PLACES = [
  ['Warszawa – Pałac Kultury', 52.2318, 21.0060, 2.2], ['Kraków – Wawel', 50.0540, 19.9354, 2.0], ['Gdańsk – Stocznia', 54.3610, 18.6550, 3],
  ['Paryż – wieża Eiffla', 48.8584, 2.2945, 2.0], ['Londyn – Tower Bridge', 51.5055, -0.0754, 2.0], ['Rzym – Koloseum', 41.8902, 12.4922, 1.8],
  ['Nowy Jork – Manhattan', 40.7580, -73.9855, 3.5], ['Las Vegas', 36.1147, -115.1728, 3], ['San Francisco – Golden Gate', 37.8199, -122.4783, 3],
  ['Dubaj – Palma i Burdż Chalifa', 25.1500, 55.2000, 9], ['Egipt – piramidy w Gizie', 29.9773, 31.1325, 2.0], ['Rio – Copacabana', -22.9711, -43.1822, 3.5],
  ['Sydney – Opera', -33.8568, 151.2153, 2.0], ['Tokio – Shibuya', 35.6595, 139.7005, 2.5], ['Pekin – Zakazane Miasto', 39.9163, 116.3972, 3],
  ['Kanał Panamski', 9.0800, -79.6800, 25], ['Wielki Kanion', 36.1000, -112.1000, 30], ['Mount Everest', 27.9881, 86.9250, 25],
];

const tiltMax = (pl) => pl?.def?.id === 'earth' ? 0.6 : 1.0;
const tiltAt = (pl, alt) => (1 - THREE.MathUtils.smoothstep(alt, 0.0012, 0.03)) * tiltMax(pl);
class CamCtl {
  constructor(G) { this.G = G; this.yaw = 0.4; this.pitch = 0.2; this.dist = 4; this.tdist = 4; this.target = V(); this.trauma = 0; this.cine = false; this.cineT = 0; this.look = null; this.offset = V(); }
  setDist(d, snap) { this.tdist = d; if (snap) this.dist = d; }
  lookAtPoint(p) { this.look = p.clone(); }
  update(dt) {
    const G = this.G, f = G.focus; if (!f) return;
    const R = f.R;
    const tp = f.position;
    this.target.lerp(tp, 1 - Math.exp(-dt * 6));
    if (this.cine) {
      this.cineT += dt;
      this.yaw += dt * 0.08; this.pitch = 0.25 * Math.sin(this.cineT * 0.11) + 0.1;
      const want = R * (3.2 + 1.4 * Math.sin(this.cineT * 0.07));
      this.tdist = want;
      if (this.look) {
        const d = this.look.clone().sub(tp).normalize();
        const yawT = Math.atan2(d.x, d.z), pitchT = Math.asin(THREE.MathUtils.clamp(d.y, -0.9, 0.9)) * 0.6;
        let dy = yawT - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        this.yaw += dy * (1 - Math.exp(-dt * 0.5)); this.pitch += (pitchT - this.pitch) * (1 - Math.exp(-dt * 0.5));
      }
    }
    this.dist += (this.tdist - this.dist) * (1 - Math.exp(-dt * 5));
    this.pitch = THREE.MathUtils.clamp(this.pitch, -1.45, 1.45);
    const cam = G.camera;
    const cp = Math.cos(this.pitch);
    cam.position.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp).multiplyScalar(this.dist).add(this.target);
    cam.lookAt(this.target);
    // przy samej ziemi kamera pochyla się, by widzieć budynki z ukosa
    const surfR = f.city?.nadirR ?? 1, alt = this.dist / R - surfR;
    const tilt = (1 - THREE.MathUtils.smoothstep(alt, 0.0012, 0.03)) * tiltMax(f); if (tilt > 0) cam.rotateX(tilt);
    // wstrząsy
    this.trauma = Math.max(0, this.trauma - dt * 1.2);
    const s = this.trauma * this.trauma * R * 0.04 * (G.settings.shake ? 1 : 0);
    if (s > 0) { const t = performance.now() * 0.001; cam.position.add(V(Math.sin(t * 37) * s, Math.sin(t * 41 + 1) * s, Math.sin(t * 29 + 2) * s)); cam.rotateZ(Math.sin(t * 23) * this.trauma * 0.01); }
    const nearAlt = Math.max(1e-6, (this.dist / R - surfR)) * R;
    cam.near = Math.max(R * 1e-5, Math.min(0.005 > R * 0.02 ? 0.005 : R * 0.02, nearAlt * 0.25)); cam.far = cam.near < R * 0.002 ? R * 400 : 30000; cam.updateProjectionMatrix();
  }
}

// =====================================================================
class Game {
  constructor() {
    this.canvas = document.getElementById('c');
    this.render = new Renderer(this.canvas);
    this.scene = this.render.scene; this.camera = this.render.camera;
    this.input = new Input(this.canvas);
    this.audio = new Audio();
    this.music = new Music(); this.voice = new Voice(this.music);
    this.baker = new Baker(this.render.renderer);
    this.ui = new UI(this);
    this.settings = { power: 1, size: 1, count: 6, gravity: 1, timeScale: 1, quality: -1, volume: 0.8, music: 0.45, voiceOn: true, vibration: true, autoRotate: true, showFps: false, cursorSpeed: 1, shake: true };
    try { Object.assign(this.settings, JSON.parse(localStorage.getItem('pd_settings') || '{}')); } catch (e) {}
    this.settings.power = 1; this.settings.size = 1; this.settings.timeScale = 1;
    this.quality = this.settings.quality >= 0 ? this.settings.quality : 2;
    this.fx = new FX(this.scene);
    this.sun = new THREE.DirectionalLight(0xffffff, 3.0); this.scene.add(this.sun, this.sun.target);
    this.scene.add(new THREE.AmbientLight(0x404858, 0.15));
    this.sunDir = V(0.95, 0.3, 0.1).normalize();
    this.planets = []; this.main = null; this.focus = null;
    this.projectiles = []; this.actors = []; this.blackholes = []; this.sched = []; this.pendingShatter = [];
    this.weaponState = {};
    this.history = new History(this);
    this.cam = new CamCtl(this);
    this.cursor = { x: 0, y: 0 };
    this.time = 0; this.paused = false; this.state = 'boot'; this.mode = 'sandbox'; this.modeObj = null;
    this.texCache = new Map();
    this.catIndex = 0; this.wIndex = {}; this.useDefense = false;
    this.perf = { ema: 16.7, slow: 0, fast: 0, frames: 0, fpsT: 0, fps: 60, worst: 0 };
    this.hudHidden = false;
    this.cooldown = 0;
    this.fx.onDebrisImpact = (c, d, sp) => this._debrisImpact(c, d, sp);
    this.debrisImpacts = 0;
    this.render.setQuality(this.quality); this.fx.setQuality(this.quality);
    this.audio.setVolume(this.settings.volume); this.music.setVolume(this.settings.music); this.voice.on = this.settings.voiceOn;
    addEventListener('resize', () => this.render.resize());
    document.addEventListener('visibilitychange', () => this.music.pause(document.hidden));
    this.lastT = performance.now();
    window.__game = this;
  }

  // ---------- zasoby planet ----------
  async getTex(def, W = 2048) {
    W = Math.max(256, Math.round(W * TEX_SCALE));
    const key = def.id === 'custom' ? 'custom:' + JSON.stringify(def.custom) + W : def.id + W;
    if (this.texCache.has(key)) { const t = this.texCache.get(key); this.texCache.delete(key); this.texCache.set(key, t); return t; }
    if (def.kind === 0) await loadEarthMask();
    if (def.id === 'earth') { await loadRealEarth(); if (realTex.failed) this.toast?.('Nie wczytały się mapy Ziemi – odśwież stronę', 6000); }
    let tex = null;
    if (def.id === 'earth' && !realTex.failed) { try { tex = cpuEarthTextures(Math.min(W, 2048), Math.min(W, 2048) / 2); } catch (e) { console.warn('Ziemia CPU', e); tex = null; } }
    if (!tex) tex = this.baker.bake(def, W, W / 2);
    tex.refs = 0;
    this.texCache.set(key, tex);
    // ogranicz pamięć GPU – usuń najdawniej użyte, nieużywane tekstury
    const inUse = new Set(this.planets.map(p => p.tex));
    while (this.texCache.size > 12) {
      const k = [...this.texCache.keys()].find(k2 => !inUse.has(this.texCache.get(k2)) && this.texCache.get(k2) !== tex);
      if (!k) break; this.texCache.get(k).dispose(); this.texCache.delete(k);
    }
    return tex;
  }
  makePlanet(def, tex, o = {}) {
    const pl = new Planet(def, tex, { segments: SEGS[this.quality], damageRes: 1024, ...o });
    pl.damage.onTouch = () => this.history.onDamageTouch(pl);
    this.scene.add(pl.root);
    this.planets.push(pl);
    pl.attr = { pos: pl.position, gm: 0, soft: pl.R, planet: pl };
    this.fx.attractors.push(pl.attr);
    return pl;
  }
  removePlanet(pl) {
    const i = this.planets.indexOf(pl); if (i >= 0) this.planets.splice(i, 1);
    const j = this.fx.attractors.indexOf(pl.attr); if (j >= 0) this.fx.attractors.splice(j, 1);
    const tex = pl.tex; pl.tex = { dispose() {} }; pl.dispose(); pl.tex = tex;
  }
  clearWorld() {
    this.history.clear();
    for (const p of [...this.planets]) this.removePlanet(p);
    for (const pr of this.projectiles) pr.destroy?.();
    for (const a of this.actors) { a.dispose?.(); if (a.mesh) this.scene.remove(a.mesh); }
    for (const b of this.blackholes) b.dispose();
    for (const k of Object.keys(this.weaponState)) { this.weaponState[k].cleanup?.(); if (this.weaponState[k].mesh) this.scene.remove(this.weaponState[k].mesh); }
    this.projectiles = []; this.actors = []; this.blackholes = []; this.sched = []; this.pendingShatter = []; this.weaponState = {};
    this.fx.clear(); this.fx.attractors.length = 0; this.fx.slowZones = [];
    this.audio.stopAll();
    this.render.skyU.uSunVis.value = 1;
    this.main = this.focus = null;
  }
  async loadMain(def, opts = {}) {
    this.showLoading(`Generowanie: ${def.name}…`, def.id === 'earth' ? 0.3 : 0.6);
    await new Promise(r => setTimeout(r, 40));
    const tex = await this.getTex(def, opts.res ?? 2048);
    this.showLoading(`Budowanie planety: ${def.name}…`, 0.9); await new Promise(r => setTimeout(r, 20));
    this.clearWorld();
    const pl = this.makePlanet(def, tex);
    this.main = this.focus = pl;
    this.cam.setDist(pl.R * (opts.dist ?? 3.6), true);
    this.cam.target.copy(pl.position);
    // shadery kompilowane w tle (bez blokowania karty graficznej jedną długą klatką – Xbox potrafi wtedy zresetować grafikę)
    try { this.showLoading('Przygotowanie grafiki…', 0.95); await Promise.race([this.render.renderer.compileAsync(this.render.scene, this.render.camera), new Promise(r => setTimeout(r, 15000))]); } catch (e) { console.warn('compileAsync', e); }
    this.hideLoading();
    return pl;
  }
  async previewCustom(def, res = 1024) {
    const tex = await this.getTex(def, res);
    this.clearWorld();
    const pl = this.makePlanet(def, tex, { segments: 128 });
    this.main = this.focus = pl; this.cam.setDist(pl.R * 3.2, false);
  }
  spawnBody(id, radius, cb) {
    const def = planetById(id);
    this.getTex(def, 1024).then(tex => {
      const b = this.makePlanet(def, tex, { scale: radius / def.radius, damageRes: 256, segments: 64 });
      b.transient = true; b.fixed = true;
      cb(b);
    });
  }
  removeBody(b) { this.removePlanet(b); }
  shatterBody(b, mode, opts) { this.doShatter(b, mode, opts); b.removeAt = this.time + 40; }

  // ---------- rozpad ----------
  queueShatter(pl, mode, opts = {}) { if (!pl.shattered && !this.pendingShatter.find(x => x.pl === pl)) this.pendingShatter.push({ pl, mode, opts }); }
  doShatter(pl, mode = 'explode', opts = {}) {
    if (pl.shattered) return;
    if (!opts.noHistory) this.history.touch();
    const R = pl.R, c = pl.position.clone();
    const big = !pl.transient;
    if (pl.type === 2) { this.supernova(pl); return; }
    const count = opts.count ?? [28, 40, 56, 72][this.quality];
    const bhTarget = this.blackholes[0]?.pos;
    pl.shatter(mode, { count, power: opts.power ?? 1, plane: opts.plane, target: opts.target ?? bhTarget });
    // efekty rozpadu
    this.fx.flare(c, R * 7, new THREE.Color(2.5, 2, 1.5), 1.2);
    this.fx.fireball(c, R * 0.75, 3.0, new THREE.Color(1, 0.95, 0.8), new THREE.Color(1, 0.35, 0.05), 1.6);
    if (pl === this.focus) this.cam.tdist = Math.max(this.cam.tdist, R * 6.5);
    this.fx.shell(c, R * 4, 2.5, new THREE.Color(1, 0.75, 0.5), 0.8);
    const ringN = mode === 'split' && opts.plane ? opts.plane : V().randomDirection().lerp(V(0, 1, 0), 0.6).normalize();
    this.fx.ringWave(c, ringN, R * 7, 4.5, new THREE.Color(1, 0.6, 0.35), 1.8);
    this.fx.burst(P.FIRE, c, null, 500, R * 1.4, { life: 2.5, s0: R * 0.12, s1: R * 0.35, drag: 1.2, minSpeed: 0.1 });
    this.fx.burst(P.SPARK, c, null, 400, R * 3, { life: 3, s0: R * 0.02, s1: 0.002, drag: 0.4 });
    this.fx.burst(P.EMBER, c, null, 300, R * 1.6, { life: 6, s0: R * 0.03, s1: R * 0.01, drag: 0.15 });
    this.fx.burst(P.DUST, c, null, 300, R * 0.9, { life: 12, s0: R * 0.1, s1: R * 0.4, drag: 0.4, alpha: 0.6 });
    for (let i = 0; i < 260 * this.fx.budget; i++) {
      const d = V().randomDirection();
      this.fx.spawnDebris(c.clone().addScaledVector(d, R * rnd(0.6, 1.0)), d.multiplyScalar(R * rnd(0.3, 1.6)).add(pl.vel), R * rnd(0.008, 0.04), rnd(1, 2.5));
    }
    for (let i = 0; i < 600 * this.fx.budget; i++) { const d = V().randomDirection(); this.fx.spawnDust(c.clone().addScaledVector(d, R * rnd(0.5, 1)), d.multiplyScalar(R * rnd(0.2, 1.2)), rnd(6, 14), new THREE.Color(1.6, 0.6, 0.15)); }
    this.render.addFlash(big ? 1.4 : 0.8, new THREE.Color(1, 0.9, 0.75));
    this.cam.trauma = Math.min(1.5, this.cam.trauma + (big ? 1.2 : 0.6));
    this.audio.explosion(4); this.audio.rumble(8, 0.7); this.input.rumble(1, 1, 1500);
    if (big) this.toast(`${pl.def.name} została zniszczona!  (Widok: cofnij · Menu → Reset)`, 4500);
    this.planets.forEach(p => { if (p !== pl && !p.shattered && p.position.distanceTo(c) < R * 6) p.addDamage(0.05); });
  }
  supernova(pl) {
    const R = pl.R, c = pl.position.clone();
    pl.shattered = true; pl.setVisible(false);
    this.fx.flare(c, R * 20, new THREE.Color(6, 5, 4), 3);
    this.fx.shell(c, R * 12, 6, new THREE.Color(1, 0.8, 0.5), 2);
    this.fx.shell(c, R * 7, 4, new THREE.Color(0.5, 0.7, 1), 1.5);
    this.fx.ringWave(c, V(0, 1, 0.2).normalize(), R * 16, 7, new THREE.Color(1, 0.7, 0.4), 2);
    this.fx.burst(P.FIRE, c, null, 900, R * 2.5, { life: 5, s0: R * 0.3, s1: R * 0.9, drag: 0.4 });
    this.fx.burst(P.PLASMA, c, null, 500, R * 3.5, { life: 6, s0: R * 0.1, s1: R * 0.3, drag: 0.3 });
    this.render.addFlash(3, new THREE.Color(1, 0.95, 0.9));
    this.cam.trauma = 1.5; this.audio.explosion(4); this.audio.rumble(10, 0.8); this.input.rumble(1, 1, 2500);
    this.schedule(2.5, () => { const bh = new BlackHole(this, c, 1.5, R * 0.5); this.blackholes.push(bh); this.toast('Supernowa! Pozostała czarna dziura'); });
  }

  // ---------- harmonogram i pomocnicze ----------
  schedule(delay, fn) { this.sched.push({ t: this.time + delay, fn }); }
  shake(v) { this.cam.trauma = Math.min(1.4, this.cam.trauma + v); }
  toast(m, ms) { this.ui.toast(m, ms); }
  showLoading(txt, f = 0.5) { window.setLoad?.(f, txt); }
  hideLoading() { document.getElementById('loading').classList.remove('on'); }
  saveSettings() { try { localStorage.setItem('pd_settings', JSON.stringify(this.settings)); } catch (e) {} }

  _debrisImpact(c, d, sp) {
    const pl = c.planet; if (!pl || pl.shattered || this.debrisImpacts > 12) return;
    this.debrisImpacts++;
    const local = pl.worldToLocalDir(d.pos);
    const ang = Math.min(0.03, d.size / pl.R * 1.2);
    pl.damage.crater(local, ang, ang * 0.6, { rim: ang * 0.15, scorch: 0.4, rays: 0.2, heat: d.heat * 0.5 });
    if (Math.random() < 0.4) this.fx.burst(P.DUST, d.pos, pl.normalWorld(local), 4, pl.R * 0.05, { life: 2, s0: d.size * 2, s1: d.size * 5, drag: 1 });
    if (d.heat > 0.8 && Math.random() < 0.5) this.fx.flare(d.pos, d.size * 8, new THREE.Color(2, 0.9, 0.3), 0.3);
  }

  // ---------- broń ----------
  get weaponCats() { return this.useDefense ? [{ id: 'defense', name: 'Obrona planetarna' }] : CATS; }
  get weaponList() { const c = this.weaponCats[this.catIndex].id; return (this.useDefense ? DEFENSE : WEAPONS).filter(w => w.cat === c); }
  get weapon() { const l = this.weaponList; const i = this.wIndex[this.catIndex] ?? 0; return l[Math.min(i, l.length - 1)]; }
  setCat(i) { this.releaseWeapon(); const n = this.weaponCats.length; this.catIndex = (i + n) % n; this.audio.ui('move'); this.voice.say(this.weaponCats[this.catIndex].name + '. ' + this.weapon.name); }
  setWeapon(d) { window.__pdLog?.('broń ±'); this.releaseWeapon(); const l = this.weaponList; this.wIndex[this.catIndex] = ((this.wIndex[this.catIndex] ?? 0) + d + l.length) % l.length; this.audio.ui('move'); this.voice.say(this.weapon.name); }
  selectWeaponById(id) { const w = WEAPONS.find(x => x.id === id); if (!w) return; this.releaseWeapon(); this.catIndex = CATS.findIndex(c => c.id === w.cat); this.wIndex[this.catIndex] = this.weaponList.indexOf(w); this.voice.say(w.name); }
  releaseWeapon() {
    for (const k of Object.keys(this.weaponState)) { if (k === 'railgun') continue; const st = this.weaponState[k]; st.cleanup?.(); delete this.weaponState[k]; }
    this.audio.loop('beam', false);
  }

  computeAim() {
    const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(this.cursor.x, this.cursor.y), this.camera);
    const ray = rc.ray; let best = null;
    for (const p of this.planets) { if (p.transient) continue; const h = p.raycast(ray); if (h && (!best || h.t < best.t)) best = h; }
    const f = this.focus || this.main;
    const tc = f ? f.position.clone().sub(ray.origin).dot(ray.direction) : 5;
    const spacePoint = ray.origin.clone().addScaledVector(ray.direction, Math.max(0.5, tc));
    if (best) return { hit: true, planet: best.planet, local: best.local, point: best.point, spacePoint, ray };
    return { hit: false, planet: f, local: null, point: null, spacePoint, ray };
  }

  handleWeapon(dt) {
    const inp = this.input, w = this.weapon, aim = this.aim;
    const held = inp.rt > 0.35, pressed = inp.pressed('RT');
    if (pressed) window.__pdLog?.('strzał: ' + w.name);
    if (this.useDefense && this.modeObj?.fire) { this.modeObj.fire(w, aim, dt, held, pressed); return; }
    if (!aim.planet || aim.planet.shattered && !w.space) { if (!held) this.releaseWeapon(); return; }
    if (w.fire === 'hold') {
      if (held) { const st = this.weaponState[w.id] || (this.weaponState[w.id] = {}); w.hold(this, aim, dt, st); }
      else if (this.weaponState[w.id]) this.releaseWeapon();
    } else {
      this.cooldown -= dt;
      if ((pressed || (held && this.cooldown <= 0 && w.rate > 1.5)) && (aim.hit || w.space)) {
        if (!aim.hit && !w.space) return;
        if (!aim.local && aim.planet) aim.local = aim.planet.worldToLocalDir(aim.spacePoint);
        w.press(this, aim); this.cooldown = 1 / (w.rate || 1);
        this.input.rumble(0.2, 0.3, 80);
      }
    }
  }

  // ---------- menu ----------
  toMainMenu() {
    this.endMode();
    this.state = 'menu'; this.ui.showGame(false); this.ui.setCinematic(false); this.cam.cine = true;
    if (!this.main || this.main.def.id !== 'earth' || this.main.shattered) this.loadMain(planetById('earth'));
    const m = new Menu({
      title: 'PLANETARY DESTRUCTION', subtitle: 'Piaskownica zagłady światów', cls: 'main',
      items: [
        { label: 'Piaskownica', desc: 'Pełna swoboda – wybierz planetę i niszcz bez ograniczeń', onSelect: () => this.planetSelect('sandbox') },
        { label: 'Układ Słoneczny', desc: 'Słońce, planety na orbitach, zderzenia i czarne dziury', onSelect: () => this.startMode('solar') },
        { label: 'Przetrwanie', desc: 'Obroń Ziemię przed kolejnymi falami zagrożeń', onSelect: () => this.startMode('survival') },
        { label: 'Własny scenariusz', desc: 'Ułóż sekwencję kataklizmów i obejrzyj ją z kinowych ujęć', onSelect: () => this.scenarioMenu() },
        { label: 'Kreator planet', desc: 'Zaprojektuj własny świat, a potem go zniszcz', onSelect: () => this.ui.replace(creatorMenu(this)) },
        { label: 'Tryb kinowy', desc: 'Automatyczny reżyser zagłady i efektowne ujęcia', onSelect: () => this.planetSelect('cinematic') },
        { label: 'Ustawienia', onSelect: () => this.ui.push(this.settingsMenu()) },
        { label: 'Sterowanie', onSelect: () => this.ui.push(this.helpMenu()) },
      ], onBack: () => {},
      footer: '<kbd>A</kbd> wybór &nbsp; <kbd>B</kbd> wstecz &nbsp; <kbd>D-pad</kbd> nawigacja',
    });
    this.ui.replace(m);
  }
  planetSelect(next) {
    let t = 0;
    const items = PLANETS.map(p => ({ label: p.name, desc: p.desc, swatch: `radial-gradient(circle at 35% 35%, ${p.ui[0]}, ${p.ui[1]})`, def: p, onSelect: () => { this.ui.clear(); this.startMode(next, p); } }));
    if (this.customDef) items.push({ label: this.customDef.name, desc: 'Twoja planeta z kreatora', swatch: 'conic-gradient(#4af,#6c4,#fa4,#4af)', def: this.customDef, onSelect: () => { this.ui.clear(); this.startMode(next, this.customDef); } });
    const m = new Menu({ title: 'Wybierz planetę', cls: 'grid', cols: 5, items, onBack: () => this.toMainMenu(),
      footer: '<kbd>A</kbd> start &nbsp; <kbd>B</kbd> wstecz' });
    m.onFocus = (it) => { clearTimeout(t); t = setTimeout(() => { if (this.ui.top === m) this.previewPlanet(it.def); }, 350); };
    this.ui.replace(m);
  }
  async previewPlanet(def) {
    if (this.main?.def === def && !this.main.shattered) return;
    const tex = await this.getTex(def, def.id === 'custom' ? 1024 : 2048);
    this.clearWorld();
    const pl = this.makePlanet(def, tex); this.main = this.focus = pl; this.cam.setDist(pl.R * 3.4, true); this.cam.target.copy(pl.position);
  }
  pauseMenu() {
    const m = new Menu({
      title: 'Pauza', cls: 'side', closable: true, menuCloses: true,
      items: [
        { label: 'Wznów', onSelect: () => this.ui.clear() },
        { label: 'Cofnij', note: 'Widok', onSelect: () => this.history.doUndo() },
        { label: 'Ponów', note: 'LT + Widok', onSelect: () => this.history.doRedo() },
        { label: 'Reset planety', onSelect: () => { this.resetWorld(); this.ui.clear(); } },
        { label: 'Usuń czarne dziury', onSelect: () => { this.clearBlackHoles(); this.ui.clear(); } },
        { label: 'Zmień planetę', disabled: this.mode !== 'sandbox', onSelect: () => this.planetSelect('sandbox') },
        { label: 'Leć do miasta', note: 'zdjęcia satelitarne', disabled: this.main?.def.id !== 'earth' || this.main?.shattered, onSelect: () => this.ui.push(this.placesMenu()) },
        { label: 'Tryb kinowy kamery', kind: 'toggle', get: () => this.cam.cine, set: v => { this.cam.cine = v; this.ui.setCinematic(v && this.mode === 'cinematic'); } },
        { label: 'Ustawienia broni', onSelect: () => this.ui.push(this.weaponSettings()) },
        { label: 'Ustawienia', onSelect: () => this.ui.push(this.settingsMenu()) },
        { label: 'Sterowanie', onSelect: () => this.ui.push(this.helpMenu()) },
        { label: 'Menu główne', onSelect: () => this.toMainMenu() },
      ],
    });
    this.ui.push(m);
  }
  placesMenu() {
    return new Menu({
      title: 'Leć do miasta', subtitle: 'Prawdziwe zdjęcia satelitarne (potrzebny internet)', cls: 'side', closable: true,
      items: PLACES.map(([name, lat, lon, km]) => ({ label: name, onSelect: () => { this.ui.clear(); this.flyToPlace(lat, lon, km, name); } })),
    });
  }
  flyToPlace(lat, lon, km, name) {
    const pl = this.main; if (!pl || pl.shattered) return;
    const la = lat * Math.PI / 180, lo = lon * Math.PI / 180;
    const local = V(Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo));
    this.cam.cine = false;
    this.flyTo = { local, alt: km / 6371, t: 0, name };
    this.voice.say(name);
    this.toast('Lecę: ' + name);
  }
  updateFly(dt) {
    const f = this.flyTo, pl = this.main; if (!f || !pl) return;
    if (pl.shattered || this.state !== 'play') { this.flyTo = null; return; }
    f.t += dt;
    // obróć planetę tak, by nad celem był dzień (zdjęcia w nocy byłyby czarne)
    if (pl.spin.parent && pl.uniforms?.uSunDir) {
      const qp = pl.spin.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      const Lp = pl.uniforms.uSunDir.value.clone().normalize().applyQuaternion(qp);
      const want = Math.atan2(Lp.x, Lp.z) - Math.atan2(f.local.x, f.local.z) - 0.25;
      let da = want - pl.spinAngle; da = Math.atan2(Math.sin(da), Math.cos(da));
      if (!f.close || Math.abs(da) > 0.002) pl.spinAngle += da * (1 - Math.exp(-dt * (f.close ? 6 : 1.5)));
    }
    const w = f.local.clone().applyQuaternion(pl.spin.getWorldQuaternion(new THREE.Quaternion()));
    // kamera pochyla się przy ziemi – cofnij ją na południe, by cel był na środku ekranu
    if (f.close) { const a = f.alt * Math.tan(tiltAt(pl, f.alt)); const nW = V(0, 1, 0).addScaledVector(w, -w.y).normalize(); w.multiplyScalar(Math.cos(a)).addScaledVector(nW, -Math.sin(a)).normalize(); }
    const yawT = Math.atan2(w.x, w.z), pitchT = Math.asin(THREE.MathUtils.clamp(w.y, -1, 1));
    const k = 1 - Math.exp(-dt * (f.close ? 4 : 2.2));
    let dy = yawT - this.cam.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.cam.yaw += dy * k; this.cam.pitch += (pitchT - this.cam.pitch) * k;
    const R = pl.R; if (Math.abs(dy) < 0.05 && Math.abs(pitchT - this.cam.pitch) < 0.05) f.close = true; const near = f.close;
    this.cam.tdist = near ? R * ((pl.city?.nadirR ?? 1.0005) + f.alt) : Math.max(this.cam.tdist, R * 2.2);
    const inp = this.input;
    if (f.t > 1.5 && (Math.abs(inp.lx) > 0.3 || Math.abs(inp.ly) > 0.3)) this.flyTo = null;
    const err = Math.abs(dy) + Math.abs(pitchT - this.cam.pitch);
    if (err < 0.00002 && Math.abs(this.cam.dist - this.cam.tdist) < R * 0.00005) this.flyTo = null;
    if (f.t > 25) this.flyTo = null;
  }
  weaponSettings() {
    const s = this.settings;
    return new Menu({
      title: 'Ustawienia broni', subtitle: this.weapon.name, cls: 'side', closable: true,
      items: [
        { label: 'Moc / masa', kind: 'slider', min: 0.2, max: 3, step: 0.1, get: () => s.power, set: v => { s.power = v; }, fmt: v => v.toFixed(1), desc: 'Siła rażenia, głębokość kraterów, masa czarnej dziury' },
        { label: 'Rozmiar eksplozji', kind: 'slider', min: 0.3, max: 3, step: 0.1, get: () => s.size, set: v => { s.size = v; }, fmt: v => v.toFixed(1), desc: 'Promień rażenia, wielkość obiektów' },
        { label: 'Liczba pocisków', kind: 'slider', min: 1, max: 30, step: 1, get: () => s.count, set: v => { s.count = v; }, fmt: v => v, desc: 'Ilość pocisków w salwach, deszczu, rojach satelitów' },
        { label: 'Siła grawitacji', kind: 'slider', min: 0, max: 3, step: 0.1, get: () => s.gravity, set: v => { s.gravity = v; }, fmt: v => v.toFixed(1), desc: 'Przyciąganie odłamków, czarnych dziur i studni' },
        { label: 'Prędkość czasu', kind: 'slider', min: 0.1, max: 2, step: 0.1, get: () => s.timeScale, set: v => { s.timeScale = v; }, fmt: v => v.toFixed(1) + '×', desc: 'Spowolnienie lub przyspieszenie efektów' },
        { label: 'Masa czarnych dziur', kind: 'slider', min: 0.1, max: 5, step: 0.1, disabled: !this.blackholes.length, get: () => this.blackholes[0]?.mass ?? 0.4, set: v => { for (const b of this.blackholes) { b.mass = v; b.eaten = 0; } }, fmt: v => v.toFixed(1), desc: 'Zmienia masę istniejących czarnych dziur – większa masa to silniejsze przyciąganie i szybszy rozpad' },
        { label: 'Usuń czarne dziury', onSelect: () => { this.clearBlackHoles(); } },
        { label: 'Zamknij', onSelect: () => this.ui.pop() },
      ],
    });
  }
  settingsMenu() {
    const s = this.settings;
    return new Menu({
      title: 'Ustawienia', cls: 'side', closable: true,
      items: [
        { label: 'Jakość grafiki', kind: 'select', options: ['Automatyczna', ...QNAMES], get: () => s.quality + 1, set: v => { s.quality = v - 1; this.applyQuality(s.quality >= 0 ? s.quality : 2, true); this.saveSettings(); }, desc: 'Automatyczna dobiera rozdzielczość i efekty, by utrzymać płynność' },
        { label: 'Głośność', kind: 'slider', min: 0, max: 1, step: 0.05, get: () => s.volume, set: v => { s.volume = v; this.audio.setVolume(v); this.saveSettings(); }, fmt: v => Math.round(v * 100) + '%' },
        { label: 'Muzyka', kind: 'slider', min: 0, max: 1, step: 0.05, get: () => s.music, set: v => { s.music = v; this.music.setVolume(v); this.saveSettings(); }, fmt: v => v > 0 ? Math.round(v * 100) + '%' : 'wyłączona' },
        { label: 'Lektor (czyta nazwy broni)', kind: 'toggle', get: () => s.voiceOn, set: v => { s.voiceOn = v; this.voice.on = v; this.saveSettings(); if (v) this.voice.say('Lektor włączony'); }, desc: 'Używa polskiego głosu przeglądarki.' },
        { label: 'Wibracje pada', kind: 'toggle', get: () => s.vibration, set: v => { s.vibration = v; this.saveSettings(); } },
        { label: 'Wstrząsy kamery', kind: 'toggle', get: () => s.shake, set: v => { s.shake = v; this.saveSettings(); } },
        { label: 'Obrót planety', kind: 'toggle', get: () => s.autoRotate, set: v => { s.autoRotate = v; this.saveSettings(); } },
        { label: 'Czułość kursora', kind: 'slider', min: 0.4, max: 2, step: 0.1, get: () => s.cursorSpeed, set: v => { s.cursorSpeed = v; this.saveSettings(); }, fmt: v => v.toFixed(1) },
        { label: 'Licznik FPS i statystyki', kind: 'toggle', get: () => s.showFps, set: v => { s.showFps = v; this.saveSettings(); } },
        { label: 'Pełny ekran', onSelect: () => { try { document.documentElement.requestFullscreen?.(); } catch (e) {} } },
        { label: 'Wróć', onSelect: () => this.ui.pop() },
      ],
    });
  }
  helpMenu() {
    const rows = [['Lewa gałka', 'obrót kamery wokół planety'], ['Prawa gałka', 'kursor celowania'], ['RT', 'strzał / wiązka (trzymaj)'], ['LT', 'precyzyjne celowanie; z lewą gałką – zoom'],
      ['LB / RB', 'kategoria broni'], ['D-pad ◀ ▶', 'wybór broni'], ['D-pad ▲ ▼', 'przybliżenie / oddalenie'], ['A', 'pełne menu broni'], ['X', 'ustawienia broni (moc, rozmiar, ilość…)'],
      ['Y', 'kamera kinowa (w Układzie Słonecznym: następne ciało)'], ['Widok', 'cofnij · LT+Widok: ponów'], ['Menu', 'pauza, reset, zmiana planety'], ['L3 / R3', 'reset kamery / wyśrodkuj kursor'], ['B', 'ukryj/pokaż interfejs, wstecz w menu']];
    const m = new Menu({ title: 'Sterowanie – kontroler Xbox', cls: 'side help', closable: true, items: rows.map(r => ({ label: r[0], note: r[1] })),
      footer: 'Klawiatura (awaryjnie): WASD kamera, IJKL/mysz kursor, Spacja/LPM strzał, Q/E kategoria, strzałki broń, Esc pauza' });
    return m;
  }
  weaponGrid() {
    const items = WEAPONS.map(w => ({ label: w.name, note: CATS.find(c => c.id === w.cat).name, desc: w.desc, swatch: '#' + w.col.getHexString(), icon: weaponIcon(w), onSelect: () => { this.selectWeaponById(w.id); this.ui.clear(); } }));
    const m = new Menu({ title: 'Arsenał', cls: 'grid wgrid', cols: 4, items, closable: true, footer: '<kbd>A</kbd> wybierz &nbsp; <kbd>B</kbd> zamknij' });
    m.index = Math.max(0, WEAPONS.indexOf(this.weapon));
    m.onFocus = (it) => { if (m._ready) this.voice.say(it.label); }; setTimeout(() => { m._ready = true; }, 50);
    m.render();
    return m;
  }
  scenarioMenu() {
    const sc = this.scenario || (this.scenario = { planet: 0, steps: JSON.parse(JSON.stringify(SCENARIO_PRESETS[0].steps)), preset: 0 });
    const wNames = WEAPONS.map(w => w.name);
    const TGT = ['Losowo blisko', 'Ten sam punkt', 'Rozproszony'];
    const build = () => {
      const items = [
        { label: 'Planeta', kind: 'select', options: PLANETS.map(p => p.name), get: () => sc.planet, set: v => { sc.planet = v; } },
        { label: 'Wczytaj gotowy', kind: 'select', options: SCENARIO_PRESETS.map(p => p.name), get: () => sc.preset, set: v => { sc.preset = v; sc.steps = JSON.parse(JSON.stringify(SCENARIO_PRESETS[v].steps)); this.ui.pop(); this.ui.push(build()); } },
      ];
      sc.steps.forEach((s, i) => items.push({ label: `${i + 1}. ${WEAPONS.find(w => w.id === s.weapon)?.name}`, note: `×${s.count} · co ${s.delay}s · ${TGT[s.target]}`, desc: 'A – edytuj krok', onSelect: () => this.ui.push(stepMenu(s, i)) }));
      items.push({ label: '+ Dodaj krok', disabled: sc.steps.length >= 12, onSelect: () => { sc.steps.push({ weapon: 'nuke', count: 2, delay: 3, target: 0 }); this.ui.pop(); this.ui.push(build()); } });
      items.push({ label: '▶  Uruchom scenariusz', onSelect: () => { this.ui.clear(); this.startMode('scenario', PLANETS[sc.planet]); } });
      items.push({ label: 'Wróć', onSelect: () => this.toMainMenu() });
      const m = new Menu({ title: 'Własny scenariusz zagłady', subtitle: 'Do 12 kroków; odtwarzane z kinowych ujęć', cls: 'side', items, onBack: () => this.toMainMenu() });
      return m;
    };
    const stepMenu = (s, i) => new Menu({ title: `Krok ${i + 1}`, cls: 'side', closable: true,
      items: [
        { label: 'Broń', kind: 'select', options: wNames, get: () => WEAPONS.findIndex(w => w.id === s.weapon), set: v => { s.weapon = WEAPONS[v].id; } },
        { label: 'Ilość', kind: 'slider', min: 1, max: 20, step: 1, get: () => s.count, set: v => { s.count = v; }, fmt: v => v },
        { label: 'Odstęp (s)', kind: 'slider', min: 0.5, max: 20, step: 0.5, get: () => s.delay, set: v => { s.delay = v; }, fmt: v => v.toFixed(1) },
        { label: 'Cel', kind: 'select', options: TGT, get: () => s.target, set: v => { s.target = v; } },
        { label: 'Usuń krok', onSelect: () => { sc.steps.splice(i, 1); this.ui.pop(); this.ui.pop(); this.ui.push(build()); } },
        { label: 'Gotowe', onSelect: () => { this.ui.pop(); this.ui.pop(); this.ui.push(build()); } },
      ], onBack: () => { this.ui.pop(); this.ui.pop(); this.ui.push(build()); } });
    this.ui.replace(build());
  }

  // ---------- tryby ----------
  endMode() { this.modeObj?.dispose?.(); this.modeObj = null; this.useDefense = false; this.catIndex = 0; this.releaseWeapon(); }
  async startMode(mode, def) {
    window.__pdLog?.('tryb: ' + mode);
    this.endMode();
    this.mode = mode; this.ui.clear();
    this.cam.cine = false; this.ui.setCinematic(false);
    if (mode === 'solar') {
      this.showLoading('Budowanie Układu Słonecznego…'); await new Promise(r => setTimeout(r, 40));
      const s = new Solar(this); await s.build(); this.modeObj = s; this.hideLoading();
    } else if (mode === 'survival') {
      await this.loadMain(planetById('earth'), { dist: 5.5 });
      this.modeObj = new Survival(this); this.useDefense = true; this.catIndex = 0;
    } else {
      def = def || this.main?.def || planetById('earth');
      if (!this.main || this.main.def !== def || this.main.shattered || this.planets.length > 1) await this.loadMain(def);
      else { this.resetWorld(); }
      if (mode === 'cinematic') { this.modeObj = new Director(this); this.cam.cine = true; this.ui.setCinematic(true); }
      if (mode === 'scenario') { this.modeObj = new Director(this, { steps: JSON.parse(JSON.stringify(this.scenario.steps)) }); this.cam.cine = true; this.ui.setCinematic(true); }
    }
    this.state = 'play'; this.ui.showGame(true); this.cursor.x = 0; this.cursor.y = 0;
    if (mode === 'sandbox') this.toast('RT – ognia · LB/RB – kategoria · A – arsenał · X – ustawienia broni', 4500);
  }
  async cineNextPlanet() {
    const list = PLANETS.filter(p => p.type !== 2);
    const d = list[(Math.random() * list.length) | 0];
    await this.loadMain(d); this.cam.cine = true;
  }
  resetWorld() {
    for (const pr of this.projectiles) pr.destroy?.();
    for (const a of this.actors) { a.dispose?.(); if (a.mesh) this.scene.remove(a.mesh); }
    this.clearBlackHoles();
    this.projectiles = []; this.actors = []; this.sched = []; this.pendingShatter = [];
    this.releaseWeapon();
    for (const p of [...this.planets]) { if (p.transient) this.removePlanet(p); }
    for (const p of this.planets) { p.reset(); if (!p.orbit) p.position.set(0, 0, 0); p.crackLevel = 0; }
    this.fx.clear(); this.history.clear();
    this.toast('Planeta przywrócona', 1200);
  }
  clearBlackHoles() { for (const b of this.blackholes) b.dispose(); this.blackholes = []; this.audio.loop('bh', false); }
  applyQuality(q, user) {
    this.quality = q; this.render.setQuality(q); this.fx.setQuality(q);
    for (const p of this.planets) p.lodSeg = 0;
    if (user) this.toast('Jakość: ' + QNAMES[q], 1200);
  }

  // ---------- pętla ----------
  start() {
    const loop = (t) => { requestAnimationFrame(loop); if (!this.noLoop) this.frame(t); };
    requestAnimationFrame(loop);
  }
  frame(tNow) {
    let rdt = (tNow - this.lastT) / 1000; this.lastT = tNow;
    if (!(rdt > 0)) rdt = 1 / 60;
    const dt = Math.min(rdt, 0.05);
    this.perfUpdate(rdt);
    this.input.poll(dt);
    if (this.input.pressed('A') || this.input.mouse.left) { this.audio.init(); this.music.start(); }
    if (this.state === 'boot') { if (this.input.pressed('A') || this.input.pressed('MENU') || this.input.mouse.left) this.begin(); }
    const menuOpen = this.ui.handle(this.input);
    if (!menuOpen && this.state === 'play') this.gameInput(dt);
    const paused = menuOpen && this.state === 'play';
    const sdt = paused ? 0 : dt * this.settings.timeScale;
    this.update(sdt, dt);
    this.debrisImpacts = 0;
    this.render.render(dt, this.time);
  }

  // narzędzia testowe: symulacja bez renderowania
  stepSim(seconds, dt = 1 / 30) { const n = Math.round(seconds / dt); for (let i = 0; i < n; i++) { this.update(dt * this.settings.timeScale, dt); this.debrisImpacts = 0; } }
  renderOnce() { this.render.render(0.016, this.time); }

  async begin() {
    this.state = 'menu';
    document.getElementById('splash').classList.remove('on');
    this.toMainMenu();
  }

  gameInput(dt) {
    const inp = this.input, s = this.settings;
    const lt = inp.lt > 0.35;
    // kamera
    const R = this.focus?.R ?? 1;
    const fpl = this.focus, close = fpl && fpl.type === 0 && !fpl.shattered && this.mode !== 'solar';
    const surf = close && fpl.city?.nadirR ? fpl.city.nadirR : 1;
    // zoom liczony od powierzchni – przy ziemi przybliża się płynnie aż do kilku kilometrów
    const zoom = f => { const base = R * surf, alt = Math.max(R * 1e-4, this.cam.tdist - base); this.cam.tdist = base + alt * f; };
    if (Math.abs(inp.lx) + Math.abs(inp.ly) > 0) {
      if (lt) { zoom(1 + inp.ly * dt * 1.8); this.cam.yaw -= inp.lx * dt * 1.2 * Math.min(1, (this.cam.dist / R - surf) / 0.6); }
      else { const k = Math.min(1.6, 0.6 + (this.cam.dist / R - 1) * 0.35) * Math.min(1, Math.max(0.0015, (this.cam.dist / R - surf) / 0.6)); this.cam.yaw -= inp.lx * dt * 1.5 * k; this.cam.pitch += inp.ly * dt * 1.2 * k; }
      if (this.cam.cine && this.mode === 'sandbox') this.cam.cine = false;
    }
    const mm = inp.consumeMouse();
    if (mm.dx || mm.dy) { this.cam.yaw -= mm.dx * 4; this.cam.pitch += mm.dy * 3; }
    if (mm.wheel) zoom(1 + mm.wheel * 0.1);
    // tryb myszy (np. Edge na Xboxie bez trybu gry): obrót kamery przy krawędziach ekranu
    if (inp.lastDevice === 'mouse' && inp.mouse.active && !inp.mouse.right) {
      const mx = inp.mouse.x, my = inp.mouse.y;
      const ex = mx < 0.035 ? -1 : mx > 0.965 ? 1 : 0, ey = my < 0.05 ? -1 : my > 0.95 ? 1 : 0;
      this.cam.yaw -= ex * dt * 1.2; this.cam.pitch -= ey * dt * 0.9;
    }
    if (inp.held.UP) zoom(1 - dt * 1.2);
    if (inp.held.DOWN) zoom(1 + dt * 1.2);
    this.cam.tdist = THREE.MathUtils.clamp(this.cam.tdist, close ? R * (surf + (this.main?.def.id === "earth" ? 0.00022 : 0.0005)) : R * 1.12, R * (this.mode === 'solar' ? 60 : 14));
    // kursor
    const cs = (lt ? 0.35 : 1.1) * s.cursorSpeed;
    this.cursor.x = THREE.MathUtils.clamp(this.cursor.x + inp.rx * dt * cs, -0.97, 0.97);
    this.cursor.y = THREE.MathUtils.clamp(this.cursor.y - inp.ry * dt * cs * this.camera.aspect, -0.95, 0.95);
    if (mm.moved && inp.lastDevice === 'mouse') { this.cursor.x = inp.mouse.x * 2 - 1; this.cursor.y = -(inp.mouse.y * 2 - 1); }
    if (inp.pressed('RS')) { this.cursor.x = 0; this.cursor.y = 0; }
    if (inp.pressed('LS')) { this.cam.yaw = 0.4; this.cam.pitch = 0.2; this.cam.tdist = R * 3.6; }
    // broń
    if (inp.pressed('LB')) this.setCat(this.catIndex - 1);
    if (inp.pressed('RB')) this.setCat(this.catIndex + 1);
    if (inp.navPulse.LEFT && inp.held.LEFT) this.setWeapon(-1);
    if (inp.navPulse.RIGHT && inp.held.RIGHT) this.setWeapon(1);
    if (inp.pressed('A') && !this.useDefense) this.ui.push(this.weaponGrid());
    if (inp.pressed('X')) this.ui.push(this.weaponSettings());
    if (inp.pressed('Y')) {
      if (this.mode === 'solar') this.modeObj.cycle();
      else { this.cam.cine = !this.cam.cine; this.toast(this.cam.cine ? 'Kamera kinowa' : 'Kamera swobodna', 1000); }
    }
    if (inp.pressed('B')) {
      if (this.mode === 'cinematic' || this.mode === 'scenario') { this.toMainMenu(); return; }
      this.hudHidden = !this.hudHidden; document.body.classList.toggle('nohud', this.hudHidden);
    }
    if (inp.pressed('VIEW')) { if (lt) this.history.doRedo(); else this.history.doUndo(); }
    if (inp.pressed('MENU')) { this.releaseWeapon(); this.pauseMenu(); return; }
    this.aim = this.computeAim();
    if (this.mode !== 'cinematic' && this.mode !== 'scenario') this.handleWeapon(dt);
    else if (inp.pressed('RT')) this.toast('Tryb kinowy – B: wyjście, Menu: pauza', 1500);
  }

  update(sdt, rdt) {
    this.time += sdt;
    const s = this.settings;
    this.fx.beginFrame();
    // harmonogram
    if (this.sched.length) { const due = this.sched.filter(e => e.t <= this.time); this.sched = this.sched.filter(e => e.t > this.time); due.forEach(e => e.fn()); }
    this.modeObj?.update?.(sdt);
    // obiekty
    for (const p of this.projectiles) if (p.alive) p.update(sdt);
    this.projectiles = this.projectiles.filter(p => p.alive);
    this.rockCollisions();
    for (const a of this.actors) if (a.alive) a.update(sdt);
    this.actors = this.actors.filter(a => a.alive);
    for (const b of this.blackholes) b.update(sdt);
    this.updateTidal(sdt);
    // zaplanowane rozpady
    if (this.pendingShatter.length) { const q = this.pendingShatter; this.pendingShatter = []; q.forEach(x => this.doShatter(x.pl, x.mode, x.opts)); }
    // planety
    const sunPos = this.modeObj instanceof Solar ? this.modeObj.sun.position : null;
    const colliders = [];
    for (const p of this.planets) {
      if (!p.fixed && !p.orbit) { p.position.addScaledVector(p.vel, sdt); }
      else if (p.orbit && !p.onRails && !p.isSun) p.position.addScaledVector(p.vel, sdt);
      if (sunPos && !p.isSun) p.sunDir.copy(sunPos).sub(p.position).normalize(); else if (!sunPos) p.sunDir.copy(this.sunDir);
      if (p.isSun) p.sunDir.copy(this.camera.position).sub(p.position).normalize();
      p.update(sdt, this.time, { autoRotate: s.autoRotate && !(p.city && p.city.alt < 0.08) && !this.flyTo, gravity: s.gravity, attractors: this.blackholes.map(b => b.attr) });
      p.damage.upload(this.render.renderer);
      p.attr.gm = p.shattered ? 0 : 0.55 * p.R * p.R * p.R * s.gravity * (p.isSun ? 0 : 1);
      if (!p.shattered) colliders.push({ pos: p.position, r: p.R * 0.995, planet: p });
      if (p.integrity <= 0 && !p.shattered && p.type !== 2) this.queueShatter(p, 'explode', { power: 1 });
      if (p.removeAt && this.time > p.removeAt) { p.removeAt = 0; this.removePlanet(p); }
    }
    this.fx.colliders = colliders;
    // kursor na powierzchni
    const w = this.weapon;
    for (const p of this.planets) p.cursor.w = 0;
    if (this.state === 'play' && this.aim?.hit && !this.cam.cine && w) {
      const p = this.aim.planet; p.cursor.set(this.aim.local.x, this.aim.local.y, this.aim.local.z, Math.max(0.012, (w.cursor || 0.03) * s.size)); p.cursorCol.copy(w.col).multiplyScalar(1.4);
    }
    this.sun.position.copy(this.focus ? this.focus.position : V()).addScaledVector(this.focus?.sunDir ?? this.sunDir, 50);
    this.sun.target.position.copy(this.focus ? this.focus.position : V());
    this.render.skyU.uSunDir.value.copy(this.sunDir);
    this.updateFly(rdt); this.cam.update(rdt);
    { const pl = this.focus; if (pl && pl === this.main && pl.type === 0 && !pl.shattered && this.mode !== 'solar') { if (!pl.city && pl.tex?.readCPU) pl.city = new CityLayer(this, pl); pl.city?.update(rdt); this.camera.updateMatrixWorld(); } }
    this.updateLOD();
    // FX
    const f = this.focus;
    this.fx.debU.uSunDir.value.copy(f?.sunDir ?? this.sunDir);
    this.planets.slice(0, 4).forEach((p, i) => this.fx.debU.uShadow.value[i].set(p.position.x, p.position.y, p.position.z, p.shattered ? 0 : p.R));
    for (let i = Math.min(4, this.planets.length); i < 4; i++) this.fx.debU.uShadow.value[i].w = 0;
    const scale = this.render.rtH / (2 * Math.tan(this.camera.fov * Math.PI / 360));
    this.fx.update(rdt, sdt, { pixelScale: scale });
    // soczewki (czarne dziury, studnie, anomalie)
    const lenses = [];
    for (const b of this.blackholes) { const l = b.lensInfo(this.render); if (l) lenses.push(l); }
    for (const a of this.actors) if (a.lensInfo) { const l = a.lensInfo(this.render); if (l) lenses.push(l); }
    this.render.setLenses(lenses);
    this.audio.loop('bh', this.blackholes.length > 0, 'bh', Math.min(1, this.blackholes.length * 0.6));
    this.history.tick();
    this.render.tick(rdt);
    this.hudTick();
  }

  // zderzenia asteroid / komet między sobą
  rockCollisions() {
    const rocks = this.projectiles.filter(p => p.rock && p.alive && p.age > 0.3);
    for (let i = 0; i < rocks.length; i++) for (let j = i + 1; j < rocks.length; j++) {
      const a = rocks[i], b = rocks[j]; if (!a.alive || !b.alive) continue;
      if (a.pos.distanceTo(b.pos) < (a.size + b.size) * 1.1) {
        const c = a.pos.clone().lerp(b.pos, 0.5), s = a.size + b.size;
        a.destroy(); b.destroy();
        this.fx.fireball(c, s * 2.2, 1.2, new THREE.Color(1, 0.95, 0.8), new THREE.Color(1, 0.4, 0.1), 2.2);
        this.fx.burst(P.SPARK, c, null, 60, s * 6, { life: 1.4, s0: s * 0.2, s1: 0.001, drag: 0.6 });
        this.fx.burst(P.DUST, c, null, 30, s * 2, { life: 4, s0: s * 0.5, s1: s * 1.5, drag: 0.8 });
        const v = a.pos.clone().sub(a.prev).add(b.pos.clone().sub(b.prev)).multiplyScalar(15);
        for (let k = 0; k < 14; k++) this.fx.spawnDebris(c, v.clone().add(V().randomDirection().multiplyScalar(s * 8)), s * rnd(0.15, 0.45), 1.4);
        this.audio.explosion(0.7); this.toast('Zderzenie asteroid!', 1200);
      }
    }
  }

  // LOD: gęstość siatki planety zależna od jej rozmiaru na ekranie
  updateLOD() {
    const H = this.render.rtH, t = Math.tan(this.camera.fov * Math.PI / 360);
    for (const p of this.planets) {
      if (p.shattered) continue;
      const d = Math.max(p.R * 1.01, this.camera.position.distanceTo(p.position));
      const px = p.R / (d * t) * H * 0.5;
      const max = SEGS[this.quality];
      const seg = px < 60 ? 32 : px < 160 ? 64 : px < 360 ? Math.min(max, 112) : max;
      if (p.lodSeg !== seg) { p.lodSeg = seg; p.surface.geometry = cubeSphere(seg); if (p.clouds) p.clouds.geometry = cubeSphere(Math.max(32, seg >> 1)); }
    }
  }

  // siły pływowe czarnych dziur
  updateTidal(dt) {
    for (const p of this.planets) {
      if (p.shattered) { p.tidal.w = 0; continue; }
      let best = 0, bh = null;
      for (const b of this.blackholes) {
        const d = b.pos.distanceTo(p.position);
        const roche = p.R * 2.0 * Math.cbrt(b.mass * 2.2 * b.k * b.k * b.k / Math.max(0.05, p.mass)) + b.rs;
        const s = THREE.MathUtils.clamp((roche * 1.5 - d) / roche, 0, 1);
        if (s > best) { best = s; bh = b; }
        if (d < p.R + b.rs * 2) { this.queueShatter(p, 'tidal', { power: 1.2, target: b.pos }); }
      }
      const local = bh ? p.worldToLocalDir(bh.pos) : null;
      p.tidal.w += ((bh ? best * 0.28 : 0) - p.tidal.w) * (1 - Math.exp(-dt * 2));
      if (local) p.tidal.set(local.x, local.y, local.z, p.tidal.w);
      if (!bh || best <= 0) continue;
      p.tidalT = (p.tidalT || 0) + dt;
      if (p.tidalT > 0.12) {
        p.tidalT = 0;
        const d = local.clone().add(V().randomDirection().multiplyScalar(0.25 * best)).normalize();
        p.damage.crater(d, 0.03 + best * 0.05, 0.02 + best * 0.06, { rim: 0, scorch: 0.25, rays: 0, heat: best * 2 });
        if (Math.random() < best) p.damage.crackLine(d, local.clone().add(V().randomDirection().multiplyScalar(0.4)).normalize(), 0.006, 0.8, 0.01);
        p.addDamage(best * 0.01);
        p.atmoHealth = Math.max(0, p.atmoHealth - best * 0.01);
        const sp = p.localToWorld(d, 1.0), n = p.normalWorld(d);
        const tang = V().crossVectors(n, V(0, 1, 0)).normalize().multiplyScalar(p.R * 0.6);
        for (let i = 0; i < 3; i++) this.fx.spawnDebris(sp, n.clone().multiplyScalar(p.R * rnd(0.3, 0.8)).add(tang).add(V().randomDirection().multiplyScalar(p.R * 0.1)), p.R * rnd(0.005, 0.02), 1.5);
        for (let i = 0; i < 30 * this.fx.budget; i++) this.fx.spawnDust(sp.clone().add(V().randomDirection().multiplyScalar(p.R * 0.05)), n.clone().multiplyScalar(p.R * rnd(0.3, 0.9)).add(tang), rnd(6, 12), new THREE.Color(1.4, 0.6, 0.2));
        this.shake(best * 0.05);
      }
      if (p.integrity <= 0) this.queueShatter(p, 'tidal', { power: 1, target: bh.pos });
    }
  }

  hudTick() {
    const m = this.main;
    if (this.state === 'play' && m) {
      const f = this.focus || m;
      this.ui.hudUpdate({ name: f.def.name, mode: this.modeObj?.name ?? 'Piaskownica', integ: f.shattered ? 0 : f.integrity, atmo: f.atmoHealth, civ: f.lights, hasAtmo: !!f.def.atmo, hasCiv: f.def.id === 'earth',
        extra: this.modeObj?.hud?.() ?? (this.blackholes.length ? `Czarne dziury: ${this.blackholes.length} · masa ${this.blackholes.map(b => (b.mass * (1 + b.eaten)).toFixed(1)).join(', ')}` : ''),
        time: this.settings.timeScale !== 1 ? `Czas ×${this.settings.timeScale.toFixed(1)}` : '' });
      if (!this.cam.cine || this.mode === 'sandbox' || this.mode === 'solar' || this.mode === 'survival') this.ui.barUpdate(this);
      const showC = !this.ui.open && !(this.mode === 'cinematic' || this.mode === 'scenario');
      this.ui.cursor((this.cursor.x + 1) / 2, (1 - this.cursor.y) / 2, '#' + (this.weapon?.col.getHexString() ?? 'fff'), showC);
      const dev = this.input.lastDevice;
      this.ui.setHints(dev === 'pad' || !dev ? '<kbd>RT</kbd> ognia <kbd>LB</kbd><kbd>RB</kbd> kategoria <kbd>A</kbd> arsenał <kbd>X</kbd> ustawienia <kbd>Y</kbd> kamera <kbd>⧉</kbd> cofnij <kbd>☰</kbd> menu'
        : '<kbd>LPM</kbd> ognia <kbd>PPM</kbd> obrót <kbd>Q</kbd><kbd>E</kbd> kategoria <kbd>←→</kbd> broń <kbd>R</kbd> ustawienia <kbd>Tab</kbd> cofnij <kbd>Esc</kbd> menu');
    } else this.ui.cursor(0, 0, '#fff', false);
    if (this.settings.showFps) {
      const r = this.render.renderer.info.render;
      const mem = performance.memory ? ` · JS ${(performance.memory.usedJSHeapSize / 1048576).toFixed(0)} MB` : '';
      this.ui.stats(`${this.perf.fps.toFixed(0)} FPS · ${this.perf.ema.toFixed(1)} ms · rozdz. ${Math.round(this.render.rtW)}×${Math.round(this.render.rtH)} · ${QNAMES[this.quality]} · wywołania ${r.calls} · trójkąty ${(r.triangles / 1000).toFixed(0)}k · odłamki ${this.fx.debris.length}${mem}`);
    } else this.ui.stats('');
  }

  // automatyczne skalowanie jakości
  perfUpdate(rdt) {
    const p = this.perf; const ms = rdt * 1000;
    if (ms < 250) p.ema += (ms - p.ema) * 0.05;
    p.frames++; p.fpsT += rdt;
    if (p.fpsT >= 0.5) { p.fps = p.frames / p.fpsT; p.frames = 0; p.fpsT = 0; }
    if (this.settings.quality >= 0 || this.state === 'boot') return;
    if (p.ema > 19) { p.slow += rdt; p.fast = 0; } else if (p.ema < 14.5) { p.fast += rdt; p.slow = 0; } else { p.slow = 0; p.fast = 0; }
    if (p.slow > 1.5) {
      p.slow = 0;
      if (this.render.resScale > 0.62) this.render.setResScale(this.render.resScale - 0.1);
      else if (this.quality > 0) { this.applyQuality(this.quality - 1); this.render.setResScale(0.85); }
    } else if (p.fast > 5) {
      p.fast = 0;
      if (this.render.resScale < 0.99) this.render.setResScale(this.render.resScale + 0.05);
      else if (this.quality < 2) this.applyQuality(this.quality + 1);
    }
  }
}

// ---------- start ----------
window.setLoad?.(0.2, 'Uruchamianie grafiki…');
const G = new Game(); window.__G = G;
G.start();
(async () => {
  window.setLoad?.(0.3, 'Wczytywanie map Ziemi (NASA)…');
  const pl = await G.loadMain(planetById('earth'));
  G.cam.cine = true;
  document.getElementById('splash').classList.add('on');
  // wstępne przygotowanie tekstur ciał używanych przez bronie (unika przycięć w trakcie gry)
  for (const id of ['moon', 'mars', 'kryos', 'pyros']) { await new Promise(r => setTimeout(r, 120)); await G.getTex(planetById(id), 1024); }
  document.getElementById('splash').addEventListener('click', () => { G.audio.init(); try { document.documentElement.requestFullscreen?.().catch(() => {}); } catch (e) {} G.begin(); });
})();
