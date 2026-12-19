// Wejście: kontroler Xbox (Gamepad API, układ standardowy) + awaryjnie klawiatura i mysz.
const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const KEYS = {
  Enter: 'A', KeyF: 'A', Backspace: 'B', KeyB: 'B', KeyR: 'X', KeyT: 'Y', KeyQ: 'LB', KeyE: 'RB', Space: 'RT', ShiftLeft: 'LT', ShiftRight: 'LT',
  Tab: 'VIEW', Escape: 'MENU', KeyC: 'LS', KeyV: 'RS', ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT',
};
export class Input {
  constructor(canvas) {
    try { navigator.gamepadInputEmulation = 'gamepad'; } catch (e) {}
    this.held = {}; this.prev = {}; this.down = {}; this.up = {};
    this.lx = 0; this.ly = 0; this.rx = 0; this.ry = 0; this.lt = 0; this.rt = 0;
    this.keys = new Set(); this.pad = null; this.padName = '';
    this.mouse = { x: 0.5, y: 0.5, moved: false, left: false, right: false, dx: 0, dy: 0, wheel: 0, active: false };
    this.repeat = {}; this.lastDevice = 'pad'; this.padAllowed = true;
    addEventListener('keydown', e => { if (KEYS[e.code] || /Key[WASDIJKL]/.test(e.code)) { e.preventDefault(); } this.keys.add(e.code); this.lastDevice = 'kb'; });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointermove', e => {
      const r = canvas.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      if (this.mouse.right) { this.mouse.dx += (x - this.mouse.x); this.mouse.dy += (y - this.mouse.y); }
      this.mouse.x = x; this.mouse.y = y; this.mouse.moved = true; this.mouse.active = true; this.lastDevice = 'mouse';
    });
    canvas.addEventListener('pointerdown', e => { if (e.button === 0) this.mouse.left = true; if (e.button === 2) this.mouse.right = true; this.mouse.active = true; });
    addEventListener('pointerup', e => { if (e.button === 0) this.mouse.left = false; if (e.button === 2) this.mouse.right = false; });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('wheel', e => { this.mouse.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    addEventListener('gamepadconnected', e => { this.padName = e.gamepad.id; this.lastDevice = 'pad'; });
  }
  static dz(x, y, d = 0.16) { const m = Math.hypot(x, y); if (m < d) return [0, 0]; const k = Math.min(1, (m - d) / (1 - d)) / m; return [x * k, y * k]; }

  poll(dt) {
    let pads = [];
    try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { pads = []; this.padAllowed = false; }
    this.pad = null;
    for (const p of pads) if (p && p.connected) { this.pad = p; break; }
    const now = {};
    let lx = 0, ly = 0, rx = 0, ry = 0, lt = 0, rt = 0;
    if (this.pad) {
      const p = this.pad; this.padName = p.id;
      [lx, ly] = Input.dz(p.axes[0] || 0, p.axes[1] || 0);
      [rx, ry] = Input.dz(p.axes[2] || 0, p.axes[3] || 0);
      for (const [k, i] of Object.entries(BTN)) { const b = p.buttons[i]; if (b && (b.pressed || b.value > 0.4)) now[k] = true; }
      lt = p.buttons[6] ? p.buttons[6].value : 0; rt = p.buttons[7] ? p.buttons[7].value : 0;
      if (Object.keys(now).length || Math.abs(lx) + Math.abs(ly) + Math.abs(rx) + Math.abs(ry) > 0) this.lastDevice = 'pad';
    }
    // klawiatura
    for (const code of this.keys) { const k = KEYS[code]; if (k) now[k] = true; }
    const K = c => this.keys.has(c) ? 1 : 0;
    lx += K('KeyD') - K('KeyA'); ly += K('KeyS') - K('KeyW');
    rx += K('KeyL') - K('KeyJ'); ry += K('KeyK') - K('KeyI');
    if (now.LT && !this.pad) lt = 1; if (now.RT && !this.pad) rt = Math.max(rt, 1);
    if (this.mouse.left) { rt = 1; now.RT = true; }
    this.lx = Math.max(-1, Math.min(1, lx)); this.ly = Math.max(-1, Math.min(1, ly));
    this.rx = Math.max(-1, Math.min(1, rx)); this.ry = Math.max(-1, Math.min(1, ry));
    this.lt = lt; this.rt = rt; if (lt > 0.3) now.LT = true; if (rt > 0.3) now.RT = true;
    // nawigacja lewą gałką jako D-pad (w menu)
    this.nav = { UP: now.UP || this.ly < -0.6, DOWN: now.DOWN || this.ly > 0.6, LEFT: now.LEFT || this.lx < -0.6, RIGHT: now.RIGHT || this.lx > 0.6 };
    this.down = {}; this.up = {};
    for (const k of Object.keys(BTN)) { if (now[k] && !this.prev[k]) this.down[k] = true; if (!now[k] && this.prev[k]) this.up[k] = true; }
    this.held = now; this.prev = now;
    // powtarzanie nawigacji
    this.navPulse = {};
    for (const k of ['UP', 'DOWN', 'LEFT', 'RIGHT']) {
      const r = this.repeat[k] || (this.repeat[k] = { t: 0, on: false });
      if (this.nav[k]) { if (!r.on) { this.navPulse[k] = true; r.on = true; r.t = 0.38; } else { r.t -= dt; if (r.t <= 0) { this.navPulse[k] = true; r.t = 0.09; } } }
      else r.on = false;
    }
  }
  pressed(k) { return !!this.down[k]; }
  isHeld(k) { return !!this.held[k]; }
  consumeMouse() { const m = this.mouse; const r = { dx: m.dx, dy: m.dy, wheel: m.wheel, moved: m.moved }; m.dx = m.dy = 0; m.wheel = 0; m.moved = false; return r; }
  rumble(strong, weak, ms) {
    const a = this.pad && this.pad.vibrationActuator; if (!a) return;
    try { a.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch(() => {}); } catch (e) {}
  }
}
