// Obiekty świata: pociski, ciała uderzeniowe, czarne dziury, studnie grawitacyjne, anomalie, satelity.
import * as THREE from 'three';
import { NOISE } from './glsl.js?v=20261221f';
import { P } from './fx.js?v=20261221f';

const V = () => new THREE.Vector3();
export const C = {
  fire: new THREE.Color(1, 0.55, 0.2), white: new THREE.Color(1, 0.95, 0.9), red: new THREE.Color(1, 0.12, 0.08), blue: new THREE.Color(0.3, 0.65, 1),
  cyan: new THREE.Color(0.3, 1, 1), green: new THREE.Color(0.35, 1, 0.3), violet: new THREE.Color(0.75, 0.4, 1), ice: new THREE.Color(0.65, 0.9, 1),
  orange: new THREE.Color(1, 0.4, 0.05), gold: new THREE.Color(1, 0.8, 0.35),
};

// ---------- geometrie i materiały pocisków ----------
let shared = null;
function rockGeometry(detail, seed, rough = 0.35) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position, v = new THREE.Vector3();
  const f = (x, y, z) => Math.sin(x * 3.1 + seed) * Math.sin(y * 2.7 - seed) * Math.sin(z * 3.7 + seed * 2) + 0.5 * Math.sin(x * 7.3 + y * 5.1 + seed) * Math.sin(z * 6.2 - seed);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = f(v.x, v.y, v.z); v.multiplyScalar(1 + n * rough); v.x *= 1.15; p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}
const gcache = new Map();
const G_ = (key, make) => { let g = gcache.get(key); if (!g) { g = make(); gcache.set(key, g); } return g; };
export function sharedAssets() {
  if (shared) return shared;
  const metal = new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 0.7, roughness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.5, roughness: 0.5 });
  const red = new THREE.MeshStandardMaterial({ color: 0xa8261c, metalness: 0.3, roughness: 0.5 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xd8b21c, metalness: 0.3, roughness: 0.5 });
  const glow = (c) => G_('mat' + c, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(4) }));
  const white = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.6 });
  const black = new THREE.MeshStandardMaterial({ color: 0x111111 });
  const panel = new THREE.MeshStandardMaterial({ color: 0x1c2d6b, metalness: 0.4, roughness: 0.3, emissive: 0x050a20 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9a227, metalness: 0.8, roughness: 0.3 });
  const missile = () => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(G_('c1',()=>new THREE.CylinderGeometry(0.12, 0.12, 1.4, 12)), metal); body.rotation.x = Math.PI / 2; g.add(body);
    const nose = new THREE.Mesh(G_('c2',()=>new THREE.ConeGeometry(0.12, 0.45, 12)), red); nose.rotation.x = Math.PI / 2; nose.position.z = 0.92; g.add(nose);
    for (let i = 0; i < 4; i++) { const fin = new THREE.Mesh(G_('b1',()=>new THREE.BoxGeometry(0.02, 0.32, 0.3)), dark); fin.position.z = -0.55; fin.rotation.z = i * Math.PI / 2; fin.position.x = Math.cos(i * Math.PI / 2) * 0.16; fin.position.y = Math.sin(i * Math.PI / 2) * 0.16; fin.rotation.z = i * Math.PI / 2; g.add(fin); }
    const fl = new THREE.Mesh(G_('c3',()=>new THREE.ConeGeometry(0.1, 0.6, 8)), glow(0xffa040)); fl.rotation.x = -Math.PI / 2; fl.position.z = -1.0; g.add(fl);
    return g;
  };
  const rocket = (stages = 3) => {
    const g = new THREE.Group();
    let z = 0;
    for (let s = 0; s < stages; s++) {
      const r = 0.22 - s * 0.04, h = 1.2 - s * 0.25;
      const m = new THREE.Mesh(G_('rs'+s,()=>new THREE.CylinderGeometry(r, r, h, 16)), s % 2 ? metal : white);
      m.rotation.x = Math.PI / 2; m.position.z = z + h / 2; m.userData.stage = s; g.add(m); z += h;
    }
    const nose = new THREE.Mesh(G_('c4',()=>new THREE.ConeGeometry(0.1, 0.5, 16)), red); nose.rotation.x = Math.PI / 2; nose.position.z = z + 0.25; g.add(nose);
    const fl = new THREE.Mesh(G_('c5',()=>new THREE.ConeGeometry(0.2, 1.0, 8)), glow(0xffb050)); fl.rotation.x = -Math.PI / 2; fl.position.z = -0.5; g.add(fl);
    return g;
  };
  const nuke = () => {
    const g = missile(); g.children[1].material = yellow;
    const band = new THREE.Mesh(G_('c6',()=>new THREE.CylinderGeometry(0.125, 0.125, 0.12, 12)), black); band.rotation.x = Math.PI / 2; band.position.z = 0.4; g.add(band);
    return g;
  };
  const orb = (c, s = 1) => new THREE.Mesh(G_('o'+s,()=>new THREE.SphereGeometry(0.5 * s, 16, 12)), glow(c));
  const sat = () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(G_('sb',()=>new THREE.BoxGeometry(0.5, 0.5, 0.8)), gold));
    for (const s of [-1, 1]) { const p = new THREE.Mesh(G_('sp',()=>new THREE.BoxGeometry(1.4, 0.04, 0.6)), panel); p.position.x = s * 1.0; g.add(p); }
    const dish = new THREE.Mesh(G_('sd',()=>new THREE.ConeGeometry(0.22, 0.25, 16, 1, true)), metal); dish.rotation.x = Math.PI / 2; dish.position.z = 0.55; g.add(dish);
    const eye = orb(0xff4030, 0.25); eye.position.z = 0.7; g.add(eye);
    return g;
  };
  const station = () => {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(G_('st',()=>new THREE.TorusGeometry(1.2, 0.12, 8, 32)), metal); g.add(ring);
    const core = new THREE.Mesh(G_('sc',()=>new THREE.CylinderGeometry(0.35, 0.5, 1.4, 16)), dark); core.rotation.x = Math.PI / 2; g.add(core);
    const lens = orb(0xff3020, 0.7); lens.position.z = 0.75; g.add(lens);
    for (let i = 0; i < 4; i++) { const sp = new THREE.Mesh(G_('ss',()=>new THREE.BoxGeometry(0.06, 2.4, 0.06)), metal); sp.rotation.z = i * Math.PI / 4; g.add(sp); }
    return g;
  };
  const rocks = [rockGeometry(2, 1.3), rockGeometry(2, 4.1), rockGeometry(2, 7.7, 0.25)];
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6e6158, roughness: 0.95, metalness: 0.0, emissive: new THREE.Color(0, 0, 0) });
  const iceMat = new THREE.MeshStandardMaterial({ color: 0xbfd8e8, roughness: 0.4, metalness: 0.1, emissive: new THREE.Color(0.05, 0.12, 0.2) });
  shared = { missile, rocket, nuke, orb, sat, station, rocks, rockMat, iceMat, metal, glow };
  return shared;
}

// ---------- pocisk z lotem po krzywej ----------
export class Projectile {
  constructor(G, o) {
    this.G = G; Object.assign(this, o);
    this.alive = true; this.t = 0; this.age = 0;
    this.pos = o.start.clone(); this.prev = o.start.clone();
    this.speed = o.speed ?? 2; this.trailT = 0;
    this.mesh = o.mesh; if (this.mesh) { G.scene.add(this.mesh); this.mesh.position.copy(this.pos); }
    this.hp = o.hp ?? 1;
    this.homing = o.planet && o.local;
  }
  targetPos(out) {
    if (this.homing && !this.planet.shattered) return this.planet.localToWorld(this.local, 1.0, out);
    return out.copy(this.targetWorld ?? this.start.clone().addScaledVector(this.dir ?? V().set(0, 0, -1), 100));
  }
  update(dt) {
    const G = this.G; this.age += dt;
    const tp = this.targetPos(V());
    this.prev.copy(this.pos);
    if (this.mode === 'straight' || !this.ctrl) {
      const to = tp.clone().sub(this.pos); const d = to.length();
      const step = this.speed * dt * (this.accel ? Math.min(3, 0.4 + this.age * this.accel) : 1);
      if (d <= step || (this.homing && d < 0.003)) { this.pos.copy(tp); this.hit(); return; }
      this.pos.addScaledVector(to.normalize(), step);
      if (this.age > (this.maxAge ?? 30)) { this.alive = false; }
    } else {
      // krzywa Béziera do aktualnej pozycji celu
      const len = this.len || (this.len = this.start.distanceTo(tp) * 1.2);
      this.t += this.speed * dt / len * (this.accel ? Math.min(2.5, 0.5 + this.age * this.accel) : 1);
      if (this.t >= 1) { this.pos.copy(tp); this.hit(); return; }
      const t = this.t, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t;
      this.pos.set(this.start.x * a + this.ctrl.x * b + tp.x * c, this.start.y * a + this.ctrl.y * b + tp.y * c, this.start.z * a + this.ctrl.z * b + tp.z * c);
    }
    // planeta może zasłonić tor (zderzenie po drodze)
    if (this.planet && !this.planet.shattered && this.age > 0.2) {
      const pc = this.planet.position; const dd = this.pos.distanceTo(pc);
      if (dd < this.planet.R * 0.985) { this.local = this.planet.worldToLocalDir(this.pos); this.hit(); return; }
    }
    if (this.mesh) {
      this.mesh.position.copy(this.pos);
      const vel = this.pos.clone().sub(this.prev);
      if (vel.lengthSq() > 1e-10) this.mesh.quaternion.setFromUnitVectors(V().set(0, 0, 1), vel.normalize());
      if (this.spin) this.mesh.rotateZ(dt * this.spin);
    }
    this.onFly?.(dt, this);
  }
  _free() { if (this.mesh) { this.G.scene.remove(this.mesh); if (this.mesh.isMesh && this.mesh.material?.userData?.own) this.mesh.material.dispose(); } }
  hit() {
    this.alive = false;
    this._free();
    if (this.planet && !this.planet.shattered && this.local) this.onImpact?.(this.G, this.planet, this.local.clone().normalize(), this.pos.clone(), this);
    else this.onSpace?.(this.G, this.pos.clone(), this);
  }
  destroy() { this.alive = false; this._free(); }
}

// ---------- czarna dziura ----------
const DISK_VERT = `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const DISK_FRAG = /* glsl */`
uniform float uTime, uIn, uOut, uBright; uniform vec3 uVelAxis; varying vec2 vUv; varying vec3 vW;
uniform mat4 modelMatrix;
${NOISE}
void main(){
  vec2 p=vUv*2.0-1.0; float r=length(p); float rin=uIn/uOut; if(r>1.0||r<rin) discard;
  float x=(r-rin)/(1.0-rin);
  float ang=atan(p.y,p.x);
  float sp=uTime*(1.6/(x*3.0+0.4));
  float n=fbm(vec3(cos(ang+sp)*r*6.0,sin(ang+sp)*r*6.0,x*4.0),4)*0.5+0.5;
  float n2=snoise(vec3(r*40.0,ang*3.0+sp*2.0,0.0))*0.5+0.5;
  float temp=pow(1.0-x,1.6);
  vec3 c=mix(vec3(1.0,0.25,0.05),vec3(1.0,0.75,0.4),temp); c=mix(c,vec3(0.85,0.9,1.0),pow(temp,4.0));
  // doppler – jaśniejsza strona nadlatująca
  vec3 tang=normalize(vec3(-p.y,0.0,p.x));
  vec3 V=normalize(cameraPosition-vW);
  float dop=1.0+0.75*dot(normalize(mat3(modelMatrix)*vec3(-p.y,p.x,0.0)),V);
  float a=smoothstep(0.0,0.08,x)*smoothstep(1.0,0.6,x)*(0.35+0.65*n)*(0.7+0.3*n2);
  gl_FragColor=vec4(c*a*uBright*dop*(1.0+temp*6.0),a);
}`;
const HALO_FRAG = /* glsl */`
uniform float uTime, uBright; varying vec2 vUv;
void main(){ vec2 p=vUv*2.0-1.0; float r=length(p); float ring=exp(-pow((r-0.55)/0.12,2.0))+exp(-pow((r-0.42)/0.04,2.0))*0.8;
  float ang=atan(p.y,p.x); float top=0.55+0.45*sin(ang);
  vec3 c=mix(vec3(1.0,0.35,0.08),vec3(1.0,0.8,0.55),ring*0.5)*ring*top*uBright;
  gl_FragColor=vec4(c,ring); }`;

export class BlackHole {
  constructor(G, pos, mass, scale = 1) {
    this.G = G; this.pos = pos.clone(); this.mass = mass; this.k = scale; this.vel = V(); this.eaten = 0; this.alive = true; this.age = 0;
    this.group = new THREE.Group(); G.scene.add(this.group);
    this.diskU = { uTime: { value: 0 }, uIn: { value: 1 }, uOut: { value: 5 }, uBright: { value: 2.2 }, uVelAxis: { value: V() } };
    this.disk = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 1, 1), new THREE.ShaderMaterial({ vertexShader: DISK_VERT, fragmentShader: DISK_FRAG, uniforms: this.diskU, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide }));
    this.disk.rotation.x = -Math.PI / 2 + 0.35; this.disk.rotation.z = 0.2; this.disk.renderOrder = 4;
    this.haloU = { uTime: { value: 0 }, uBright: { value: 2.0 } };
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: DISK_VERT, fragmentShader: HALO_FRAG, uniforms: this.haloU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.halo.renderOrder = 4;
    this.core = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    this.group.add(this.disk, this.halo, this.core);
    this.attr = { pos: this.pos, gm: 0, soft: 0.1, horizon: 0.1, onEat: (o) => { this.eaten += 0.002 + (o.size || 0.01) * 0.02; } };
    G.fx.attractors.push(this.attr);
    this.sync();
  }
  get rs() { return 0.11 * this.k * Math.sqrt(this.mass) * (1 + Math.min(1.5, this.eaten)); }
  get gm() { return 1.6 * this.mass * this.k * this.k * this.k * (1 + this.eaten); }
  sync() {
    const rs = this.rs;
    this.group.position.copy(this.pos);
    this.core.scale.setScalar(rs);
    this.disk.scale.setScalar(rs * 7.5); this.diskU.uIn.value = rs * 2.2; this.diskU.uOut.value = rs * 7.5;
    this.attr.gm = this.gm * (this.G.settings.gravity ?? 1); this.attr.horizon = rs * 1.05; this.attr.soft = rs * 0.8;
  }
  update(dt) {
    this.age += dt;
    this.sync();
    this.diskU.uTime.value += dt; this.haloU.uTime.value += dt;
    this.halo.quaternion.copy(this.G.camera.quaternion); this.halo.scale.setScalar(this.rs * 5.0);
    // pole grawitacyjne odczuwają planety
    for (const p of this.G.planets) {
      if (p.shattered || p.fixed) continue;
      const d = this.pos.clone().sub(p.position); const dist = d.length();
      p.vel.addScaledVector(d.normalize(), this.attr.gm / Math.max(dist * dist, 0.25 * this.k * this.k) * dt * 0.35 / Math.max(0.3, p.mass / (this.k * this.k * this.k)));
    }
  }
  lensInfo(render) {
    const s = render.toScreen(this.pos); if (s.z > 1) return null;
    const cam = render.camera; const dist = cam.position.distanceTo(this.pos);
    const rsScr = this.rs / (dist * Math.tan(cam.fov * Math.PI / 360)) * 0.5;
    return { x: s.x, y: s.y, rs: rsScr, type: 0, strength: 1 };
  }
  dispose() { this.alive = false; this.G.scene.remove(this.group); this.group.traverse(x => { x.geometry?.dispose(); x.material?.dispose(); }); const i = this.G.fx.attractors.indexOf(this.attr); if (i >= 0) this.G.fx.attractors.splice(i, 1); }
}

// ---------- studnia grawitacyjna ----------
export class GravityWell {
  constructor(G, planet, local, power) {
    this.G = G; this.planet = planet; this.local = local.clone(); this.power = power; this.age = 0; this.life = 6 + power * 2; this.alive = true;
    this.pos = V(); this._place();
    this.attr = { pos: this.pos, gm: 0.6 * power, soft: planet.R * 0.15 };
    G.fx.attractors.push(this.attr);
    this.orb = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 0.5, 3.0), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.core = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshBasicMaterial({ color: 0x050008 }));
    G.scene.add(this.orb, this.core);
    this.tick = 0;
  }
  _place() { const n = this.planet.normalWorld(this.local); this.pos.copy(this.planet.position).addScaledVector(n, this.planet.R * 1.45); }
  update(dt) {
    const G = this.G; this.age += dt; this._place();
    const f = Math.min(1, this.age / 1.2) * Math.min(1, (this.life - this.age) / 0.5);
    const R = this.planet.R;
    this.orb.position.copy(this.pos); this.core.position.copy(this.pos);
    this.orb.scale.setScalar(R * 0.09 * (1 + 0.15 * Math.sin(this.age * 20)) * Math.max(0.05, f)); this.core.scale.setScalar(R * 0.06 * Math.max(0.05, f));
    this.attr.gm = 0.9 * this.power * f * R * R * (G.settings.gravity ?? 1);
    this.tick += dt;
    if (this.tick > 0.12 && f > 0.3 && !this.planet.shattered) {
      this.tick = 0;
      const pl = this.planet, dm = pl.damage;
      const d = this.local.clone().add(V().randomDirection().multiplyScalar(0.09 * this.power)).normalize();
      G.history.touch();
      dm.crater(d, 0.025 * Math.sqrt(this.power), 0.035 * this.power, { rim: 0, scorch: 0.2, rays: 0 });
      const p = pl.localToWorld(d, 1.0), n = pl.normalWorld(d);
      for (let i = 0; i < 3; i++) G.fx.spawnDebris(p.clone().addScaledVector(n, R * 0.02), n.clone().multiplyScalar(R * (0.4 + Math.random() * 0.4)).add(V().randomDirection().multiplyScalar(R * 0.15)), R * (0.006 + Math.random() * 0.012), 0.6);
      G.fx.burst(P.DUST, p, n, 10, R * 0.4, { life: 2, s0: R * 0.02, s1: R * 0.06, drag: 1.2 });
      pl.addDamage(0.004 * this.power);
    }
    // wirujące cząsteczki
    if (Math.random() < 0.8) {
      const r = R * 0.35, a = V().randomDirection();
      G.fx.spawnDust(this.pos.clone().addScaledVector(a, r), V().crossVectors(a, V(0, 1, 0)).normalize().multiplyScalar(R * 0.9), 2.5, new THREE.Color(0.5, 0.3, 1.4));
    }
    if (this.age >= this.life) this.collapse();
  }
  lensInfo(render) { const s = render.toScreen(this.pos); if (s.z > 1) return null; const d = render.camera.position.distanceTo(this.pos); return { x: s.x, y: s.y, rs: this.planet.R * 0.25 / (d * Math.tan(render.camera.fov * Math.PI / 360)) * 0.5, type: 1, strength: Math.min(1, this.age) * 0.5 }; }
  collapse() {
    const G = this.G; this.alive = false;
    G.fx.flare(this.pos, this.planet.R * 1.2, new THREE.Color(2, 1, 4), 0.8);
    G.fx.shell(this.pos, this.planet.R * 0.8, 1.0, C.violet, 1.5);
    G.fx.burst(P.PURPLE, this.pos, null, 200, this.planet.R * 1.2, { life: 1.2, s0: this.planet.R * 0.02, s1: this.planet.R * 0.005, drag: 1.5 });
    G.audio.explosion(1.2);
    this.dispose();
  }
  dispose() { this.alive = false; this.G.scene.remove(this.orb, this.core); for (const x of [this.orb, this.core]) { x.geometry.dispose(); x.material.dispose(); } const i = this.G.fx.attractors.indexOf(this.attr); if (i >= 0) this.G.fx.attractors.splice(i, 1); }
}

// ---------- anomalia czasoprzestrzenna: spowalnia czas i cofa zniszczenia w obszarze ----------
export class Anomaly {
  constructor(G, planet, local, power) {
    this.G = G; this.planet = planet; this.local = local.clone(); this.power = power; this.age = 0; this.life = 10; this.alive = true;
    this.ang = 0.12 * power; this.pos = V(); this.zone = { pos: this.pos, r: planet.R * (0.4 + this.ang * 2), factor: 0.1 };
    G.fx.slowZones = G.fx.slowZones || []; G.fx.slowZones.push(this.zone);
    planet.addEvent(local, G.time, 4, this.ang, 1, 0, this.life);
    this.t = 0;
  }
  update(dt) {
    const G = this.G; this.age += dt; this.t += dt;
    this.pos.copy(this.planet.localToWorld(this.local, 1.05));
    if (this.t > 0.1 && !this.planet.shattered) { this.t = 0; G.history.touch(); this.planet.damage.heal(this.local, this.ang * 1.6, 0.06 * this.power); this.planet.extraDamage = Math.max(0, this.planet.extraDamage - 0.002); }
    if (Math.random() < 0.5) G.fx.burst(P.PURPLE, this.pos, this.planet.normalWorld(this.local), 2, this.planet.R * 0.2, { life: 1.5, s0: this.planet.R * 0.03, s1: 0.001, drag: 0.5, spread: 1 });
    if (this.age > this.life) this.dispose();
  }
  lensInfo(render) { const s = render.toScreen(this.pos); if (s.z > 1) return null; const d = render.camera.position.distanceTo(this.pos); return { x: s.x, y: s.y, rs: this.planet.R * 0.35 / (d * Math.tan(render.camera.fov * Math.PI / 360)) * 0.5, type: 2, strength: Math.min(1, this.age) * Math.min(1, this.life - this.age) }; }
  dispose() { this.alive = false; const z = this.G.fx.slowZones; const i = z.indexOf(this.zone); if (i >= 0) z.splice(i, 1); }
}

// ---------- satelita bojowy ----------
export class Satellite {
  constructor(G, planet, local, idx, n) {
    this.G = G; this.planet = planet; this.alive = true; this.age = 0; this.life = 22;
    this.mesh = sharedAssets().sat(); this.mesh.scale.setScalar(planet.R * 0.035); G.scene.add(this.mesh);
    const axis = V().randomDirection(); const n0 = planet.normalWorld(local);
    axis.sub(n0.clone().multiplyScalar(axis.dot(n0))).normalize();
    this.axis = axis; this.base = n0.clone().applyAxisAngle(axis, (idx / n) * Math.PI * 2 * 0.3);
    this.alt = planet.R * (1.35 + Math.random() * 0.25); this.w = 0.25 + Math.random() * 0.15; this.fireT = Math.random();
    this.pos = V(); this.target = null; this.beamT = 0;
  }
  update(dt) {
    const G = this.G, pl = this.planet; this.age += dt;
    const dir = this.base.clone().applyAxisAngle(this.axis, this.age * this.w);
    this.pos.copy(pl.position).addScaledVector(dir, this.alt);
    this.mesh.position.copy(this.pos); this.mesh.lookAt(pl.position);
    if (pl.shattered) { this.age = this.life + 1; }
    this.fireT -= dt;
    if (this.fireT <= 0 && !pl.shattered) {
      this.fireT = 0.6 + Math.random() * 0.5; this.beamT = 0.35;
      const ld = pl.worldToLocalDir(pl.position.clone().addScaledVector(dir, pl.R)).add(V().randomDirection().multiplyScalar(0.15)).normalize();
      this.target = ld;
      G.audio.zap();
    }
    if (this.beamT > 0 && this.target && !pl.shattered) {
      this.beamT -= dt;
      const hp = pl.localToWorld(this.target, 1.0);
      G.fx.beam(this.pos, hp, pl.R * 0.006, C.red, 3.5);
      G.fx.glowNow(hp, pl.R * 0.12, new THREE.Color(3, 1, 0.5));
      if (Math.random() < 0.5) { G.history.touch(); pl.damage.crater(this.target, 0.012, 0.01, { rim: 0.002, scorch: 0.5, heat: 0.5 }); pl.addDamage(0.0004); }
      G.fx.burst(P.SPARK, hp, pl.normalWorld(this.target), 2, pl.R * 0.4, { life: 0.5, s0: pl.R * 0.012, s1: 0.001, acc: pl.normalWorld(this.target).multiplyScalar(-pl.R * 0.4) });
    }
    if (this.age > this.life) { this.alive = false; G.scene.remove(this.mesh); G.fx.flare(this.pos, pl.R * 0.2, new THREE.Color(3, 2, 1), 0.4); }
  }
}
