import { weaponIcon, catIcon } from './icons.js?v=20261220c';
// Interfejs: menu sterowane padem (D-pad/gałka, A/B), HUD, pasek broni, komunikaty.
import { CATS } from './weapons.js?v=20261220c';

const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class Menu {
  // items: {label, kind:'button'|'slider'|'toggle'|'select', min,max,step,get,set,options,onSelect,desc,fmt, swatch}
  constructor(o) {
    Object.assign(this, { title: '', subtitle: '', items: [], cols: 1, index: 0, onBack: null, cls: '', footer: '' }, o);
    this.el = h('div', 'menu ' + this.cls);
    if (this.title) this.el.appendChild(h('h1', 'mtitle', esc(this.title)));
    if (this.subtitle) this.el.appendChild(h('div', 'msub', esc(this.subtitle)));
    this.list = h('div', this.cols > 1 ? 'mgrid' : 'mlist');
    if (this.cols > 1) this.list.style.gridTemplateColumns = `repeat(${this.cols}, minmax(0,1fr))`;
    this.el.appendChild(this.list);
    this.descEl = h('div', 'mdesc'); this.el.appendChild(this.descEl);
    if (this.footer) this.el.appendChild(h('div', 'mfoot', this.footer));
    this.render();
  }
  render() {
    this.list.innerHTML = '';
    this.items.forEach((it, i) => {
      const e = h('div', 'mi' + (it.kind ? ' k-' + it.kind : '') + (it.disabled ? ' dis' : ''));
      it.el = e; this._fill(it);
      e.addEventListener('pointerenter', () => this.focus(i, false));
      e.addEventListener('click', ev => {
        this.focus(i, false);
        if (it.kind === 'slider' || it.kind === 'select') { const r = e.getBoundingClientRect(); this.adjust(ev.clientX < r.left + r.width / 2 ? -1 : 1); }
        else this.activate();
      });
      this.list.appendChild(e);
    });
    this.focus(Math.min(this.index, this.items.length - 1), false);
  }
  _fill(it) {
    const e = it.el;
    if (it.kind === 'slider') {
      const v = it.get(); const t = (v - it.min) / (it.max - it.min);
      e.innerHTML = `<span class="ml">${esc(it.label)}</span><span class="mbar"><i style="width:${Math.round(t * 100)}%"></i></span><span class="mv">${esc(it.fmt ? it.fmt(v) : (Math.round(v * 100) / 100))}</span>`;
    } else if (it.kind === 'toggle') {
      e.innerHTML = `<span class="ml">${esc(it.label)}</span><span class="mv tog ${it.get() ? 'on' : ''}">${it.get() ? 'WŁ.' : 'WYŁ.'}</span>`;
    } else if (it.kind === 'select') {
      const o = it.options[it.get()] ?? it.options[0];
      e.innerHTML = `<span class="ml">${esc(it.label)}</span><span class="mv sel">‹ ${esc(o)} ›</span>`;
    } else {
      e.innerHTML = (it.icon ? `<span class="mic" style="color:${it.swatch || '#fff'}">${it.icon}</span>` : it.swatch ? `<span class="sw" style="background:${it.swatch}"></span>` : '') + `<span class="ml">${esc(it.label)}</span>` + (it.note ? `<span class="mn">${esc(it.note)}</span>` : '');
    }
  }
  refresh() { this.items.forEach(it => this._fill(it)); }
  focus(i, sound = true) {
    if (i < 0 || i >= this.items.length) return;
    if (this.items[this.index]?.el) this.items[this.index].el.classList.remove('foc');
    this.index = i; const it = this.items[i]; it.el.classList.add('foc');
    it.el.scrollIntoView?.({ block: 'nearest' });
    this.descEl.textContent = it.desc || '';
    this.onFocus?.(it, i);
    if (sound) this.ui?.G.audio.ui('move');
  }
  move(dx, dy) {
    let i = this.index;
    if (this.cols > 1) { i += dx + dy * this.cols; if (i < 0 || i >= this.items.length) return; }
    else { if (dy) i = (i + dy + this.items.length) % this.items.length; else return this.adjust(dx); }
    let guard = 0; while (this.items[i]?.disabled && guard++ < 50) i = (i + (dy || dx) + this.items.length) % this.items.length;
    this.focus(i);
  }
  adjust(d) {
    const it = this.items[this.index]; if (!it || it.disabled) return;
    if (it.kind === 'slider') { const v = Math.max(it.min, Math.min(it.max, Math.round((it.get() + d * it.step) / it.step) * it.step)); it.set(v); }
    else if (it.kind === 'select') { const n = it.options.length; it.set((it.get() + d + n) % n); }
    else if (it.kind === 'toggle') it.set(!it.get());
    else return;
    this._fill(it); this.ui?.G.audio.ui('move'); it.onChange?.();
  }
  activate() {
    const it = this.items[this.index]; if (!it || it.disabled) return;
    if (it.kind === 'toggle') { it.set(!it.get()); this._fill(it); it.onChange?.(); this.ui?.G.audio.ui('ok'); return; }
    if (it.kind === 'slider' || it.kind === 'select') { this.adjust(1); return; }
    this.ui?.G.audio.ui('ok');
    it.onSelect?.();
  }
}

export class UI {
  constructor(G) {
    this.G = G; this.stack = [];
    this.root = document.getElementById('ui');
    this.layer = h('div', 'mlayer'); this.root.appendChild(this.layer);
    this.hud = document.getElementById('hud');
    this.bar = document.getElementById('wbar');
    this.cross = document.getElementById('cross');
    this.toastEl = document.getElementById('toast');
    this.statsEl = document.getElementById('stats');
    this.hints = document.getElementById('hints');
    this._hudCache = {};
  }
  get top() { return this.stack[this.stack.length - 1]; }
  get open() { return this.stack.length > 0; }
  push(m) { m.ui = this; if (this.top) this.top.el.classList.add('hidden'); this.stack.push(m); this.layer.appendChild(m.el); this.layer.classList.add('on'); m.onOpen?.(); }
  pop() {
    const m = this.stack.pop(); if (m) { m.el.remove(); m.onClose?.(); }
    if (this.top) { this.top.el.classList.remove('hidden'); this.top.refresh(); } else this.layer.classList.remove('on');
  }
  clear() { while (this.stack.length) this.pop(); }
  replace(m) { this.clear(); this.push(m); }

  // zwraca true, gdy menu przechwyciło sterowanie
  handle(inp) {
    const m = this.top; if (!m) return false;
    if (inp.navPulse.UP) m.move(0, -1);
    if (inp.navPulse.DOWN) m.move(0, 1);
    if (inp.navPulse.LEFT) m.move(-1, 0);
    if (inp.navPulse.RIGHT) m.move(1, 0);
    if (inp.pressed('A')) m.activate();
    if (inp.pressed('LB') && m.onLB) m.onLB(); if (inp.pressed('RB') && m.onRB) m.onRB();
    if (inp.pressed('X') && m.onX) m.onX();
    if (inp.pressed('B') || (inp.pressed('MENU') && m.menuCloses)) { this.G.audio.ui('back'); if (m.onBack) m.onBack(); else if (this.stack.length > 1 || m.closable) this.pop(); }
    return true;
  }

  toast(msg, ms = 2600) {
    const t = this.toastEl; t.textContent = msg; t.classList.add('on');
    clearTimeout(this._tt); this._tt = setTimeout(() => t.classList.remove('on'), ms);
  }

  showGame(on) { document.body.classList.toggle('ingame', on); }
  setCinematic(on) { document.body.classList.toggle('cine', on); }

  // ---------- HUD ----------
  hudUpdate(st) {
    const c = this._hudCache;
    const key = [st.name, st.mode, Math.round(st.integ * 100), Math.round(st.atmo * 100), Math.round(st.civ * 100), st.extra || '', st.time].join('|');
    if (c.key === key) return; c.key = key;
    const bar = (lbl, v, cls) => `<div class="hb"><span>${lbl}</span><b class="${cls}"><i style="width:${Math.max(0, Math.min(100, v * 100)).toFixed(0)}%"></i></b><em>${Math.round(v * 100)}%</em></div>`;
    this.hud.innerHTML = `<div class="hname">${esc(st.name)}</div><div class="hmode">${esc(st.mode)}</div>` +
      bar('Integralność', st.integ, 'bi') + (st.hasAtmo ? bar('Atmosfera', st.atmo, 'ba') : '') + (st.hasCiv ? bar('Cywilizacja', st.civ, 'bc') : '') +
      (st.extra ? `<div class="hextra">${st.extra}</div>` : '') + (st.time ? `<div class="htime">${esc(st.time)}</div>` : '');
  }
  barUpdate(G) {
    const w = G.weapon, cats = G.weaponCats, list = G.weaponList;
    const key = [w.id, G.catIndex, G.settings.power, G.settings.size, G.settings.count, G.mode].join('|');
    if (this._barKey === key) return; this._barKey = key;
    const tabs = cats.map((c, i) => `<span class="tab ${i === G.catIndex ? 'on' : ''}">${catIcon(c)}<span class="tn">${esc(c.name)}</span></span>`).join('');
    const items = list.map(x => `<span class="wi ${x.id === w.id ? 'on' : ''}" style="--wc:${'#' + x.col.getHexString()}">${weaponIcon(x)}<span>${esc(x.name)}</span></span>`).join('');
    const s = G.settings;
    this.bar.innerHTML = `<div class="tabs"><kbd>LB</kbd>${tabs}<kbd>RB</kbd></div><div class="wrow"><kbd>◀</kbd><div class="wis">${items}</div><kbd>▶</kbd></div>` +
      `<div class="wdesc"><i class="wic" style="--wc:${'#' + w.col.getHexString()}">${weaponIcon(w)}</i><b>${esc(w.name)}</b> — ${esc(w.desc)}<span class="wset">Moc ${s.power.toFixed(1)} · Rozmiar ${s.size.toFixed(1)} · Ilość ${s.count}</span></div>`;
    const on = this.bar.querySelector('.wi.on'); on?.scrollIntoView?.({ inline: 'center', block: 'nearest' });
  }
  setHints(html) { if (this._hints !== html) { this._hints = html; this.hints.innerHTML = html; } }
  cursor(x, y, col, show) {
    const c = this.cross; c.style.display = show ? 'block' : 'none';
    if (!show) return;
    c.style.transform = `translate(${(x * 100).toFixed(2)}vw, ${(y * 100).toFixed(2)}vh)`;
    c.style.color = col;
  }
  stats(txt) { this.statsEl.textContent = txt; this.statsEl.style.display = txt ? 'block' : 'none'; }
}

export { h, esc, CATS };
