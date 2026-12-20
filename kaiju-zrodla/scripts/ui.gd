extends CanvasLayer
## Interfejs na telewizor: menu sterowane padem, wybór potwora z podglądem 3D, HUD, wyniki.

const Monster := preload("res://scripts/monster.gd")

var root: Control
var f_title: Font
var f_body: Font
var f_bold: Font
var stack: Array = []
var menu_box: Control
var menu_rows: Array = []
var menu_title: Label
var menu_sub: Label
var menu_desc: Label
var desc_panel: PanelContainer
var title_box: Control
var hud: Control
var hud_score: Label
var hud_combo: Label
var hud_combo_bar: ProgressBar
var hud_mode: Label
var hud_threat: Label
var hud_hp: ProgressBar
var hud_en: ProgressBar
var hud_name: Label
var hud_abil: Array = []
var toast_l: Label
var toast_t := 0.0
var ach_box: PanelContainer
var ach_t := 0.0
var vignette: ColorRect
var hurt_t := 0.0
var popups: Array = []
var pop_i := 0
var screen := ""
var sel_box: Control
var sel_vp: SubViewport
var sel_mon = null
var sel_idx := 0
var sel_skin := 0
var sel_info: Label
var sel_name: Label
var sel_lock: Label
var res_box: Control
var res_actions: Array = []
var res_sel := 0
var nav_t := 0.0
var combo_big: Label
var combo_big_t := 0.0
const MONS := ["titan", "colossus", "behemoth", "xeno"]

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	layer = 10
	var anton: FontFile = load("res://assets/fonts/Anton-Regular.ttf")
	var nun: FontFile = load("res://assets/fonts/Nunito.ttf")
	f_title = anton
	var fb := FontVariation.new()
	fb.base_font = nun
	fb.variation_opentype = {"wght": 650}
	f_body = fb
	var fb2 := FontVariation.new()
	fb2.base_font = nun
	fb2.variation_opentype = {"wght": 900}
	f_bold = fb2
	nun.fallbacks = [anton]
	root = Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(root)
	vignette = ColorRect.new()
	vignette.set_anchors_preset(Control.PRESET_FULL_RECT)
	vignette.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var vs := Shader.new()
	vs.code = "shader_type canvas_item; uniform float a = 0.0; void fragment(){ vec2 d = UV - 0.5; float v = smoothstep(0.35, 0.75, length(d * vec2(1.0, 0.8))); COLOR = vec4(0.7, 0.0, 0.0, v * a); }"
	var vm := ShaderMaterial.new()
	vm.shader = vs
	vignette.material = vm
	root.add_child(vignette)
	_build_hud()
	_build_menu()
	_build_select()
	_build_results()
	toast_l = _label("", f_bold, 40, Color(1, 0.92, 0.6))
	toast_l.set_anchors_preset(Control.PRESET_CENTER_TOP)
	toast_l.position = Vector2(-700, 150)
	toast_l.size = Vector2(1400, 60)
	toast_l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_outline(toast_l, 10)
	root.add_child(toast_l)
	ach_box = _panel(Color(0.08, 0.06, 0.02, 0.92), Color(1, 0.75, 0.2))
	ach_box.position = Vector2(1920 * 0.5 - 380, 40)
	ach_box.custom_minimum_size = Vector2(760, 110)
	ach_box.visible = false
	var av := VBoxContainer.new()
	ach_box.add_child(av)
	av.add_child(_label("OSIĄGNIĘCIE", f_title, 34, Color(1, 0.8, 0.3)))
	av.add_child(_label("", f_body, 30, Color.WHITE))
	root.add_child(ach_box)
	combo_big = _label("", f_title, 120, Color(1, 0.75, 0.2))
	combo_big.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	combo_big.position = Vector2(0, 330)
	combo_big.size = Vector2(1920, 160)
	_outline(combo_big, 18)
	combo_big.visible = false
	root.add_child(combo_big)
	# wyskakujące punkty w świecie 3D
	for k in 14:
		var l := Label3D.new()
		l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		l.font = f_title
		l.font_size = 96
		l.outline_size = 20
		l.pixel_size = 0.1
		l.no_depth_test = true
		l.fixed_size = false
		l.modulate = Color(1, 0.9, 0.4)
		l.outline_modulate = Color(0.1, 0.05, 0.0)
		l.visible = false
		popups.append({"l": l, "t": 0.0})

func _enter_tree() -> void:
	pass

func _ensure_popups() -> void:
	for p in popups:
		if p.l.get_parent() == null: G.main.add_child(p.l)

# ------------------------------------------------------------------ pomocnicze widżety
func _label(t: String, f: Font, s: int, c: Color) -> Label:
	var l := Label.new()
	l.text = t
	l.add_theme_font_override("font", f)
	l.add_theme_font_size_override("font_size", s)
	l.add_theme_color_override("font_color", c)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l

func _outline(l: Label, s: int) -> void:
	l.add_theme_constant_override("outline_size", s)
	l.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.85))

func _panel(bg: Color, border: Color = Color(0, 0, 0, 0), bw: int = 3) -> PanelContainer:
	var p := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.set_border_width_all(bw if border.a > 0 else 0)
	sb.set_corner_radius_all(14)
	sb.content_margin_left = 26; sb.content_margin_right = 26; sb.content_margin_top = 16; sb.content_margin_bottom = 16
	p.add_theme_stylebox_override("panel", sb)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return p

func _bar(c: Color, w: float, h: float) -> ProgressBar:
	var b := ProgressBar.new()
	b.custom_minimum_size = Vector2(w, h)
	b.show_percentage = false
	var bg := StyleBoxFlat.new(); bg.bg_color = Color(0, 0, 0, 0.55); bg.set_corner_radius_all(6)
	var fg := StyleBoxFlat.new(); fg.bg_color = c; fg.set_corner_radius_all(6)
	b.add_theme_stylebox_override("background", bg)
	b.add_theme_stylebox_override("fill", fg)
	b.max_value = 100.0
	return b

# ------------------------------------------------------------------ menu listowe
func _build_menu() -> void:
	title_box = VBoxContainer.new()
	title_box.position = Vector2(90, 60)
	var t1 := _label("KAIJU CITY", f_title, 150, Color(1, 0.82, 0.25))
	_outline(t1, 24)
	var t2 := _label("TITANS OF DESTRUCTION", f_title, 52, Color(1, 1, 1))
	_outline(t2, 14)
	title_box.add_child(t1)
	title_box.add_child(t2)
	root.add_child(title_box)
	menu_box = VBoxContainer.new()
	menu_box.position = Vector2(90, 380)
	menu_box.custom_minimum_size = Vector2(760, 0)
	menu_box.add_theme_constant_override("separation", 10)
	root.add_child(menu_box)
	menu_title = _label("", f_title, 60, Color(1, 0.85, 0.35))
	_outline(menu_title, 12)
	menu_sub = _label("", f_body, 28, Color(0.9, 0.9, 0.9))
	_outline(menu_sub, 8)
	menu_desc = _label("", f_body, 28, Color(0.95, 0.9, 0.8))
	menu_desc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	menu_desc.custom_minimum_size = Vector2(700, 0)
	desc_panel = _panel(Color(0, 0, 0, 0.7))
	desc_panel.add_child(menu_desc)

func push(m: Dictionary) -> void:
	m.sel = m.get("sel", 0)
	stack.append(m)
	_render()

func pop() -> void:
	if stack.size() > 0:
		var m: Dictionary = stack.pop_back()
		if m.has("on_close"): m.on_close.call()
	_render()

func clear_menus() -> void:
	stack.clear()
	_render()

func _render() -> void:
	for c in menu_box.get_children(): menu_box.remove_child(c)
	menu_rows.clear()
	if stack.is_empty():
		menu_box.visible = false
		return
	menu_box.visible = true
	var m: Dictionary = stack[-1]
	menu_box.position = Vector2(90, 380 if m.get("main", false) else 120)
	title_box.visible = m.get("main", false) and screen == ""
	if not m.get("main", false):
		menu_title.text = m.title
		menu_box.add_child(menu_title)
		if m.get("sub", "") != "":
			menu_sub.text = m.sub
			menu_box.add_child(menu_sub)
	for it in m.items:
		var p := _panel(Color(0, 0, 0, 0.55))
		p.custom_minimum_size = Vector2(760, 0)
		var hb := HBoxContainer.new()
		p.add_child(hb)
		var l := _label(it.label, f_bold, 38 if not it.get("info", false) else 30, Color.WHITE)
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		hb.add_child(l)
		var v := _label("", f_body, 34, Color(1, 0.85, 0.4))
		hb.add_child(v)
		menu_box.add_child(p)
		menu_rows.append({"p": p, "l": l, "v": v, "it": it})
	desc_panel.custom_minimum_size = Vector2(760, 0)
	menu_box.add_child(desc_panel)
	_refresh_rows()

func _refresh_rows() -> void:
	if stack.is_empty(): return
	var m: Dictionary = stack[-1]
	for k in menu_rows.size():
		var r: Dictionary = menu_rows[k]
		var on: bool = k == m.sel
		var sb: StyleBoxFlat = r.p.get_theme_stylebox("panel")
		sb.bg_color = Color(0.95, 0.55, 0.1, 0.92) if on else Color(0, 0, 0, 0.55)
		sb.border_color = Color(1, 0.9, 0.5)
		sb.set_border_width_all(3 if on else 0)
		var it: Dictionary = r.it
		var dis: bool = it.get("disabled", false)
		r.l.add_theme_color_override("font_color", Color(0.55, 0.55, 0.55) if dis else (Color(0.1, 0.05, 0) if on else Color.WHITE))
		if it.has("get"): r.v.text = ("◀ " if on else "") + str(it.get.call()) + (" ▶" if on else "")
		else: r.v.text = it.get("value", "")
		r.v.add_theme_color_override("font_color", Color(0.1, 0.05, 0) if on else Color(1, 0.85, 0.4))
	var it2: Dictionary = menu_rows[m.sel].it if menu_rows.size() > 0 else {}
	menu_desc.text = it2.get("desc", m.get("desc", ""))
	desc_panel.visible = menu_desc.text != ""

func _move_sel(d: int) -> void:
	var m: Dictionary = stack[-1]
	var n: int = m.items.size()
	if n == 0: return
	for k in n:
		m.sel = (m.sel + d + n) % n
		if not m.items[m.sel].get("info", false): break
	G.audio.play("ui_move", -6.0)
	_refresh_rows()

## Zwraca true, gdy interfejs przejął sterowanie
func handle_input(mn) -> bool:
	var dt := get_process_delta_time()
	nav_t -= dt / maxf(Engine.time_scale, 0.05)
	var mv: Vector2 = mn.cur.get("mv", Vector2.ZERO)
	var up: bool = mn.pressed("up") or (mv.y < -0.6 and nav_t <= 0.0)
	var down: bool = mn.pressed("down") or (mv.y > 0.6 and nav_t <= 0.0)
	var left: bool = mn.pressed("left") or (mv.x < -0.6 and nav_t <= 0.0)
	var right: bool = mn.pressed("right") or (mv.x > 0.6 and nav_t <= 0.0)
	if (up or down or left or right) and mv.length() > 0.6: nav_t = 0.22
	if mv.length() < 0.3: nav_t = 0.0
	if screen == "select":
		if left: _sel_change(-1)
		if right: _sel_change(1)
		if up: _skin_change(-1)
		if down: _skin_change(1)
		if mn.pressed("a"): _sel_confirm()
		if mn.pressed("b"): _close_select()
		return true
	if screen == "results":
		if left or up: res_sel = maxi(0, res_sel - 1); _res_refresh(); G.audio.play("ui_move", -6.0)
		if right or down: res_sel = mini(res_actions.size() - 1, res_sel + 1); _res_refresh(); G.audio.play("ui_move", -6.0)
		if mn.pressed("a"):
			G.audio.play("ui_select", -4.0)
			res_actions[res_sel][1].call()
		return true
	if stack.is_empty(): return false
	var m: Dictionary = stack[-1]
	if up: _move_sel(-1)
	if down: _move_sel(1)
	var it: Dictionary = m.items[m.sel] if m.items.size() > 0 else {}
	if left and it.has("left"):
		it.left.call(); G.audio.play("ui_move", -6.0); _refresh_rows()
	if right and it.has("right"):
		it.right.call(); G.audio.play("ui_move", -6.0); _refresh_rows()
	if mn.pressed("a") and it.has("select") and not it.get("disabled", false):
		G.audio.play("ui_select", -4.0)
		it.select.call()
	elif (mn.pressed("b") or (mn.pressed("start") and m.get("pause", false))) and m.get("closable", true):
		G.audio.play("ui_move", -6.0)
		pop()
		if stack.is_empty() and m.get("pause", false): resume()
	return true

# ------------------------------------------------------------------ ekrany
func show_main() -> void:
	screen = ""
	hud.visible = false
	res_box.visible = false
	title_box.visible = true
	stack.clear()
	var s: Dictionary = G.settings
	push({"main": true, "closable": false, "title": "", "items": [
		{"label": "GRAJ", "desc": "Piaskownica – swobodne niszczenie miasta wybranym potworem.", "select": func(): G.main.request_start("sandbox")},
		{"label": "WYBÓR POTWORA", "get": func(): return Monster.DEFS[G.settings.monster].name, "desc": "Cztery potwory, każdy niszczy miasto inaczej.", "select": func(): open_select()},
		{"label": "TRYBY GRY", "desc": "Piaskownica, Szał, Przetrwanie i Wyzwania.", "select": func(): _modes_menu()},
		{"label": "USTAWIENIA", "desc": "Jakość grafiki, pora dnia, dźwięk i wojsko.", "select": func(): _settings_menu()},
		{"label": "STATYSTYKI", "desc": "Rekordy, osiągnięcia i łączne zniszczenia.", "select": func(): _stats_menu()},
		{"label": "TWÓRCY", "desc": "Autorzy modeli, czcionek i muzyki.", "select": func(): _credits_menu()},
	]})

func _modes_menu() -> void:
	push({"title": "TRYBY GRY", "items": [
		{"label": "Piaskownica", "value": _best("sandbox"), "desc": "Bez limitu czasu. Wojsko i nieśmiertelność ustawisz w Ustawieniach.", "select": func(): G.main.request_start("sandbox")},
		{"label": "Szał", "value": _best("rampage"), "desc": "3 minuty. Zdobądź jak najwięcej punktów – combo mnoży wynik!", "select": func(): G.main.request_start("rampage")},
		{"label": "Przetrwanie", "value": _best("survival"), "desc": "Wojsko jest coraz silniejsze. Ile wytrzymasz?", "select": func(): G.main.request_start("survival")},
		{"label": "Wyzwania", "desc": "Konkretne cele zniszczeń na czas.", "select": func(): _challenges_menu()},
	]})

func _best(k: String) -> String:
	var b := int(G.save.best.get(k, 0))
	return "rekord %s" % _fmt(b) if b > 0 else ""

func _challenges_menu() -> void:
	var items := []
	for k in G.main.CHALLENGES.size():
		var c: Dictionary = G.main.CHALLENGES[k]
		var done: bool = G.save.challenges.has(c.id)
		var idx = k
		items.append({"label": ("■ " if done else "") + c.name, "desc": c.desc, "select": func(): G.main.request_start("challenge", idx)})
	push({"title": "WYZWANIA", "items": items})

func _settings_menu() -> void:
	var s: Dictionary = G.settings
	var qn := ["Wysoka", "Średnia", "Wydajnościowa"]
	push({"title": "USTAWIENIA", "on_close": func(): G.write_save(), "items": [
		{"label": "Jakość grafiki", "get": func(): return qn[int(s.quality)], "left": func(): s.quality = clampi(int(s.quality) - 1, 0, 2), "right": func(): s.quality = clampi(int(s.quality) + 1, 0, 2),
			"desc": "Zmiana działa po naciśnięciu A (gra przeładuje miasto). Na Xbox Series S zalecana: Średnia.", "select": func(): _apply_quality()},
		{"label": "Pora dnia", "get": func(): return G.main.TIME_NAMES[int(s.time)], "left": func(): _time(-1), "right": func(): _time(1), "desc": "Dzień, zachód słońca, noc z oświetlonym miastem, burza z piorunami albo cykl."},
		{"label": "Głośność efektów", "get": func(): return "%d%%" % int(s.sfx * 100), "left": func(): _vol("sfx", -0.1), "right": func(): _vol("sfx", 0.1)},
		{"label": "Głośność muzyki", "get": func(): return "%d%%" % int(s.music * 100), "left": func(): _vol("music", -0.1), "right": func(): _vol("music", 0.1)},
		_toggle_item("Wojsko w piaskownicy", "army", "Czołgi, helikoptery i myśliwce w trybie piaskownicy."),
		_toggle_item("Nieśmiertelność w piaskownicy", "god", "Potwór nie traci zdrowia w piaskownicy."),
		_toggle_item("Wstrząsy kamery", "shake", ""),
	]})

func _apply_quality() -> void:
	G.write_save()
	if OS.has_feature("web"): JavaScriptBridge.eval("try{sessionStorage.removeItem('kaiju_gfx');localStorage.setItem('kaiju_userq','1');localStorage.removeItem('kaiju_crash')}catch(e){}", true)
	G.main.started_fresh = false
	get_tree().reload_current_scene()

func _time(d: int) -> void:
	G.settings.time = (int(G.settings.time) + d + 5) % 5
	G.main.apply_time(int(G.settings.time))

func _vol(k: String, d: float) -> void:
	G.settings[k] = clampf(snappedf(float(G.settings[k]) + d, 0.1), 0.0, 1.0)
	G.audio.set_volumes(G.settings.sfx, G.settings.music)

func _stats_menu() -> void:
	var st: Dictionary = G.save.stats
	var items := [
		{"label": "Łącznie punktów", "value": _fmt(int(G.save.total)), "info": true},
		{"label": "Rekord – Szał", "value": _fmt(int(G.save.best.get("rampage", 0))), "info": true},
		{"label": "Rekord – Przetrwanie", "value": _fmt(int(G.save.best.get("survival", 0))), "info": true},
		{"label": "Zniszczone elementy budynków", "value": _fmt(int(st.pieces)), "info": true},
		{"label": "Zawalone wieżowce", "value": str(int(st.towers)), "info": true},
		{"label": "Czołgi / helikoptery / myśliwce", "value": "%d / %d / %d" % [int(st.tanks), int(st.helis), int(st.jets)], "info": true},
		{"label": "Osiągnięcia", "desc": "Osiągnięcia odblokowują nowe wyglądy potworów.", "select": func(): _ach_menu()},
	]
	push({"title": "STATYSTYKI", "items": items, "sel": 6})

func _ach_menu() -> void:
	var items := []
	for id in G.ACH.keys():
		var a: Array = G.ACH[id]
		var got: bool = G.save.ach.has(id)
		items.append({"label": a[0], "desc": a[1], "value": "zdobyte" if got else ""})
	push({"title": "OSIĄGNIĘCIA", "items": items})

func _credits_menu() -> void:
	push({"title": "TWÓRCY", "items": [
		{"label": "Gra, kod, shadery, tekstury, dźwięki", "value": "Claude", "desc": "Napisane od zera dla Patryka i Czarka. Tekstury i efekty dźwiękowe wygenerowane proceduralnie."},
		{"label": "Modele 3D potworów, czołgu, drzew, latarni", "value": "Quaternius", "desc": "Quaternius (quaternius.com) – licencja CC0 (domena publiczna): Animated Dinosaur Pack, Animated Mech Pack, Cyberpunk Game Kit, Easy Enemy Pack, Animated Tanks Pack, Modular Streets Pack, Ultimate Nature Pack."},
		{"label": "Czcionki Anton i Nunito", "value": "SIL OFL", "desc": "Google Fonts – licencja SIL Open Font License 1.1."},
		{"label": "Muzyka", "value": "CC0", "desc": "Epic Blockbuster 2, Dawn of the Apocalypse, Kings Trailer – kolekcja CC0 Music (domena publiczna)."},
		{"label": "Silnik", "value": "Godot 4", "desc": "Godot Engine – licencja MIT."},
	]})

# ------------------------------------------------------------------ wybór potwora
func _build_select() -> void:
	sel_box = Control.new()
	sel_box.set_anchors_preset(Control.PRESET_FULL_RECT)
	sel_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	sel_box.visible = false
	root.add_child(sel_box)
	var bg := ColorRect.new()
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.color = Color(0.02, 0.025, 0.04, 0.82)
	sel_box.add_child(bg)
	var svc := SubViewportContainer.new()
	svc.position = Vector2(820, 60)
	svc.size = Vector2(1060, 940)
	svc.stretch = true
	sel_box.add_child(svc)
	sel_vp = SubViewport.new()
	sel_vp.size = Vector2i(1060, 940)
	sel_vp.own_world_3d = true
	sel_vp.transparent_bg = true
	sel_vp.render_target_update_mode = SubViewport.UPDATE_DISABLED
	svc.add_child(sel_vp)
	var c := Camera3D.new()
	c.fov = 35.0
	sel_vp.add_child(c)
	c.position = Vector3(0, 55, 230)
	c.look_at(Vector3(0, 38, 0))
	var l := DirectionalLight3D.new()
	l.rotation_degrees = Vector3(-40, 30, 0)
	l.light_energy = 1.4
	sel_vp.add_child(l)
	var l2 := DirectionalLight3D.new()
	l2.rotation_degrees = Vector3(-10, 200, 0)
	l2.light_energy = 0.6
	l2.light_color = Color(0.5, 0.7, 1.0)
	sel_vp.add_child(l2)
	var we := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_CLEAR_COLOR
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color(0.45, 0.5, 0.6)
	e.ambient_light_energy = 0.7
	e.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	we.environment = e
	sel_vp.add_child(we)
	var plat := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = 60; cm.bottom_radius = 64; cm.height = 4
	var pm := StandardMaterial3D.new(); pm.albedo_color = Color(0.15, 0.15, 0.17); pm.metallic = 0.6; pm.roughness = 0.3
	cm.material = pm
	plat.mesh = cm
	plat.position.y = -2
	sel_vp.add_child(plat)
	var v := VBoxContainer.new()
	v.position = Vector2(90, 70)
	v.custom_minimum_size = Vector2(700, 0)
	v.add_theme_constant_override("separation", 12)
	sel_box.add_child(v)
	v.add_child(_label("WYBÓR POTWORA", f_title, 56, Color(1, 0.85, 0.35)))
	sel_name = _label("", f_title, 110, Color.WHITE)
	_outline(sel_name, 16)
	v.add_child(sel_name)
	sel_info = _label("", f_body, 32, Color(0.92, 0.92, 0.92))
	sel_info.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	sel_info.custom_minimum_size = Vector2(700, 0)
	v.add_child(sel_info)
	sel_lock = _label("", f_bold, 38, Color(1, 0.45, 0.3))
	sel_lock.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	sel_lock.custom_minimum_size = Vector2(700, 0)
	v.add_child(sel_lock)
	var hint := _label("◀ ▶ potwór    ▲ ▼ wygląd    A wybierz    B wróć", f_bold, 30, Color(1, 0.85, 0.4))
	hint.position = Vector2(90, 990)
	sel_box.add_child(hint)

func open_select() -> void:
	screen = "select"
	sel_idx = MONS.find(G.settings.monster)
	sel_skin = int(G.settings.skin.get(G.settings.monster, 0))
	sel_box.visible = true
	menu_box.visible = false
	title_box.visible = false
	sel_vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	_sel_show()

func _sel_show() -> void:
	if sel_mon: sel_mon.queue_free()
	var t: String = MONS[sel_idx]
	var D: Dictionary = Monster.DEFS[t]
	sel_mon = Monster.new()
	sel_mon.set_physics_process(false)
	sel_vp.add_child(sel_mon)
	var sk := sel_skin if G.skin_unlocked(t, sel_skin) else 0
	sel_mon.setup(t, sel_skin)
	var s := 1.0 if t != "xeno" else 1.3
	sel_mon.scale = Vector3(s, s, s) * (72.0 / D.height)
	sel_mon.position = Vector3.ZERO
	sel_mon.beam.visible = false
	sel_name.text = D.name
	var mv := ""
	var keys := ["X", "Y", "A", "RT"]
	for k in 4: mv += "%s  %s\n" % [keys[k], D.moves[k]]
	sel_info.text = "%s\n\nWytrzymałość %d   ·   Szybkość %d\n\n%sLT  chwyć i rzuć\nB  ryk\n\nWygląd: %s (%d/3)" % [D.sub, int(D.hp), int(D.run), mv, D.skins[sel_skin][0], sel_skin + 1]
	var lock := ""
	if not G.is_unlocked(t): lock = "ZABLOKOWANY – odblokujesz po zdobyciu łącznie %s pkt (masz %s)." % [_fmt(G.UNLOCK[t]), _fmt(int(G.save.total))]
	elif not G.skin_unlocked(t, sel_skin): lock = "Wygląd zablokowany – zdobądź osiągnięcie: osiągnięcie: %s" % G.skin_hint(t, sel_skin)
	sel_lock.text = lock

func _sel_change(d: int) -> void:
	sel_idx = (sel_idx + d + MONS.size()) % MONS.size()
	sel_skin = int(G.settings.skin.get(MONS[sel_idx], 0))
	G.audio.play("ui_move", -6.0)
	_sel_show()

func _skin_change(d: int) -> void:
	sel_skin = (sel_skin + d + 3) % 3
	G.audio.play("ui_move", -6.0)
	_sel_show()

func _sel_confirm() -> void:
	var t: String = MONS[sel_idx]
	if not G.is_unlocked(t) or not G.skin_unlocked(t, sel_skin):
		G.audio.play("ui_move", -2.0, 0.6)
		return
	G.settings.monster = t
	G.settings.skin[t] = sel_skin
	G.write_save()
	G.audio.play(Monster.DEFS[t].roar, -2.0)
	_close_select()
	if G.main.mon:
		G.main.mon.queue_free()
		G.main.mon = null
		G.monster = null

func _close_select() -> void:
	screen = ""
	sel_box.visible = false
	sel_vp.render_target_update_mode = SubViewport.UPDATE_DISABLED
	if sel_mon:
		sel_mon.queue_free()
		sel_mon = null
	title_box.visible = stack.size() > 0 and stack[0].get("main", false)
	_render()

func _process(dt: float) -> void:
	if sel_mon and screen == "select":
		sel_mon.rotation.y += dt * 0.5
	if toast_t > 0.0:
		toast_t -= dt
		toast_l.modulate.a = clampf(toast_t / 0.4, 0.0, 1.0)
	if ach_t > 0.0:
		ach_t -= dt
		ach_box.visible = ach_t > 0.0
	if combo_big_t > 0.0:
		combo_big_t -= dt
		combo_big.visible = combo_big_t > 0.0
		combo_big.scale = Vector2.ONE * (1.0 + maxf(0.0, combo_big_t - 0.9) * 1.5)
		combo_big.pivot_offset = combo_big.size * 0.5
		combo_big.modulate.a = clampf(combo_big_t / 0.3, 0.0, 1.0)
	hurt_t = maxf(0.0, hurt_t - dt)
	(vignette.material as ShaderMaterial).set_shader_parameter("a", hurt_t * 2.0)
	for p in popups:
		if p.t > 0.0:
			p.t -= dt
			var l: Label3D = p.l
			l.position.y += dt * 25.0
			l.modulate.a = clampf(p.t / 0.5, 0.0, 1.0)
			if p.t <= 0.0: l.visible = false

# ------------------------------------------------------------------ pauza i wyniki
func show_pause() -> void:
	G.main.state = "pause"
	get_tree().paused = true
	title_box.visible = false
	push({"title": "PAUZA", "pause": true, "items": [
		{"label": "Wznów", "select": _resume_btn},
		{"label": "Zacznij od nowa", "select": _restart},
		{"label": "Pora dnia", "get": func(): return G.main.TIME_NAMES[int(G.settings.time)], "left": func(): _time(-1), "right": func(): _time(1)},
		_toggle_item("Wstrząsy kamery", "shake", ""),
		{"label": "Sterowanie", "desc": "Lewa gałka – ruch · prawa – kamera · X cios · Y silny atak · A skok/fala · RT specjalny (trzymaj) · LT chwyć i rzuć · B ryk · LB kamera za potworem · krzyżak ▲▼ przybliżenie", "select": func(): pass},
		{"label": "Zakończ grę", "desc": "Pokaże wynik tej rozgrywki.", "select": _quit_game},
		{"label": "Menu główne", "select": _to_main},
	]})

func _toggle_item(label: String, key: String, desc: String) -> Dictionary:
	var flip := func(): G.settings[key] = not G.settings[key]
	var sel := func():
		flip.call()
		_refresh_rows()
	return {"label": label, "desc": desc, "get": func(): return "Tak" if G.settings[key] else "Nie", "left": flip, "right": flip, "select": sel}

func _restart() -> void:
	get_tree().paused = false
	clear_menus()
	G.main.request_start(G.main.mode, G.main.challenge.get("idx", -1))

func _quit_game() -> void:
	clear_menus()
	get_tree().paused = false
	G.main.end_game(false)

func _to_main() -> void:
	G.main.started_fresh = false
	if G.has_meta("pending"): G.remove_meta("pending")
	get_tree().paused = false
	Engine.time_scale = 1.0
	get_tree().reload_current_scene()

func _resume_btn() -> void:
	clear_menus()
	resume()

func resume() -> void:
	get_tree().paused = false
	G.main.state = "play"
	G.write_save()

func _build_results() -> void:
	res_box = _panel(Color(0.03, 0.03, 0.05, 0.9), Color(1, 0.75, 0.2), 4)
	res_box.position = Vector2(460, 110)
	res_box.custom_minimum_size = Vector2(1000, 820)
	res_box.visible = false
	root.add_child(res_box)

func show_results(r: Dictionary) -> void:
	screen = "results"
	hud.visible = false
	for c in res_box.get_children(): c.queue_free()
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 10)
	res_box.add_child(v)
	var title := "KONIEC GRY"
	if r.mode == "rampage": title = "KONIEC SZAŁU"
	elif r.mode == "challenge": title = ("WYZWANIE UKOŃCZONE!" if r.win else "CZAS MINĄŁ")
	elif r.mode == "survival": title = "POTWÓR POKONANY"
	var t := _label(title, f_title, 80, Color(1, 0.8, 0.25))
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(t)
	if r.challenge != "":
		var c := _label(r.challenge, f_bold, 36, Color.WHITE); c.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; v.add_child(c)
	var sc := _label(_fmt(r.score), f_title, 130, Color.WHITE)
	sc.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_outline(sc, 14)
	v.add_child(sc)
	if r.record:
		var rc := _label("NOWY REKORD!", f_title, 48, Color(1, 0.4, 0.3)); rc.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; v.add_child(rc)
	var gr := GridContainer.new()
	gr.columns = 2
	gr.add_theme_constant_override("h_separation", 60)
	for row in [["Zniszczone elementy", _fmt(r.pieces)], ["Zawalone budynki", str(r.towers)], ["Zniszczone miasto", "%d%%" % r.city], ["Czołgi", str(r.tanks)],
			["Helikoptery / myśliwce", "%d / %d" % [r.helis, r.jets]], ["Zmiażdżone auta", str(r.cars)], ["Najwyższe combo", "x%d" % r.combo], ["Czas", "%d:%02d" % [int(r.time) / 60, int(r.time) % 60]]]:
		gr.add_child(_label(row[0], f_body, 32, Color(0.85, 0.85, 0.85)))
		gr.add_child(_label(row[1], f_bold, 32, Color(1, 0.85, 0.4)))
	var cc := CenterContainer.new()
	cc.add_child(gr)
	v.add_child(cc)
	for m in r.unlocked:
		var u := _label("ODBLOKOWANO: " + Monster.DEFS[m].name + "!", f_title, 44, Color(0.4, 1, 0.5)); u.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; v.add_child(u)
	var hb := HBoxContainer.new()
	hb.alignment = BoxContainer.ALIGNMENT_CENTER
	hb.add_theme_constant_override("separation", 30)
	v.add_child(hb)
	res_actions = [["Zagraj ponownie", _restart], ["Menu główne", _to_main]]
	res_sel = 0
	for a in res_actions:
		var p := _panel(Color(0, 0, 0, 0.6))
		p.add_child(_label(a[0], f_bold, 38, Color.WHITE))
		hb.add_child(p)
		a.append(p)
	res_box.visible = true
	_res_refresh()

func _res_refresh() -> void:
	for k in res_actions.size():
		var p: PanelContainer = res_actions[k][2]
		var sb: StyleBoxFlat = p.get_theme_stylebox("panel")
		sb.bg_color = Color(0.95, 0.55, 0.1, 0.95) if k == res_sel else Color(0, 0, 0, 0.6)

# ------------------------------------------------------------------ HUD
func _build_hud() -> void:
	hud = Control.new()
	hud.set_anchors_preset(Control.PRESET_FULL_RECT)
	hud.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud.visible = false
	root.add_child(hud)
	hud_score = _label("0", f_title, 84, Color.WHITE)
	hud_score.position = Vector2(50, 24)
	_outline(hud_score, 16)
	hud.add_child(hud_score)
	hud_combo = _label("", f_title, 46, Color(1, 0.75, 0.2))
	hud_combo.position = Vector2(54, 132)
	_outline(hud_combo, 12)
	hud.add_child(hud_combo)
	hud_combo_bar = _bar(Color(1, 0.7, 0.15), 260, 10)
	hud_combo_bar.position = Vector2(56, 196)
	hud.add_child(hud_combo_bar)
	hud_mode = _label("", f_bold, 40, Color.WHITE)
	hud_mode.position = Vector2(560, 30)
	hud_mode.size = Vector2(800, 60)
	hud_mode.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_outline(hud_mode, 12)
	hud.add_child(hud_mode)
	hud_threat = _label("", f_bold, 34, Color(1, 0.5, 0.4))
	hud_threat.position = Vector2(1380, 36)
	hud_threat.size = Vector2(500, 50)
	hud_threat.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_outline(hud_threat, 10)
	hud.add_child(hud_threat)
	var bl := VBoxContainer.new()
	bl.position = Vector2(50, 880)
	bl.add_theme_constant_override("separation", 8)
	hud.add_child(bl)
	hud_name = _label("", f_title, 44, Color.WHITE)
	_outline(hud_name, 12)
	bl.add_child(hud_name)
	hud_hp = _bar(Color(0.9, 0.2, 0.15), 520, 26)
	bl.add_child(hud_hp)
	hud_en = _bar(Color(0.3, 0.7, 1.0), 520, 18)
	bl.add_child(hud_en)
	var ab := HBoxContainer.new()
	ab.position = Vector2(760, 950)
	ab.add_theme_constant_override("separation", 12)
	hud.add_child(ab)
	for k in [["X", "basic"], ["Y", "strong"], ["A", "area"], ["RT", "special"], ["LT", "grab"], ["B", "roar"]]:
		var p := _panel(Color(0, 0, 0, 0.6))
		p.custom_minimum_size = Vector2(170, 86)
		var vb := VBoxContainer.new()
		p.add_child(vb)
		var kl := _label(k[0], f_title, 30, Color(1, 0.85, 0.35))
		var nl := _label("", f_body, 22, Color.WHITE)
		vb.add_child(kl)
		vb.add_child(nl)
		ab.add_child(p)
		hud_abil.append({"p": p, "n": nl, "k": k[1]})

func show_hud(mode: String) -> void:
	_ensure_popups()
	screen = ""
	stack.clear()
	_render()
	title_box.visible = false
	sel_box.visible = false
	res_box.visible = false
	hud.visible = true
	var mon = G.monster
	hud_name.text = mon.D.name
	var names: Array = mon.D.moves
	var labels := [names[0], names[1], names[2], names[3], "Chwyć / rzuć", "Ryk"]
	for k in hud_abil.size(): hud_abil[k].n.text = labels[k]

func update_hud(mon, mode: String, t: float, mn) -> void:
	hud_score.text = _fmt(G.score)
	hud_combo.text = ("COMBO x%s" % str(G.mult).trim_suffix(".0")) if G.mult > 1.0 else ""
	hud_combo_bar.value = G.combo_t / 3.0 * 100.0
	hud_combo_bar.visible = G.combo_t > 0.0
	hud_hp.value = mon.hp / mon.hp_max * 100.0
	hud_en.value = mon.energy
	var lv := int(G.military.level)
	hud_threat.text = ("ZAGROŻENIE " + "■".repeat(lv)) if G.military.enabled else ""
	match mode:
		"sandbox": hud_mode.text = "PIASKOWNICA"
		"rampage":
			var left := maxf(0.0, 180.0 - t)
			hud_mode.text = "SZAŁ  %d:%02d" % [int(left) / 60, int(left) % 60]
		"survival": hud_mode.text = "PRZETRWANIE  %d:%02d" % [int(t) / 60, int(t) % 60]
		"challenge":
			var c: Dictionary = mn.challenge
			var left := maxf(0.0, c.time - t)
			hud_mode.text = "%s  %d/%d   %d:%02d" % [c.name, int(mn.challenge_progress()), int(c.goal), int(left) / 60, int(left) % 60]
	for a in hud_abil:
		var ready: bool = mon.cd.get(a.k, 0.0) <= 0.0
		if a.k == "special": ready = ready and mon.energy >= 12.0
		var sb: StyleBoxFlat = a.p.get_theme_stylebox("panel")
		sb.bg_color = Color(0, 0, 0, 0.6) if ready else Color(0.25, 0.05, 0.05, 0.6)
		a.p.modulate.a = 1.0 if ready else 0.55

func popup(pos: Vector3, text: String, big: bool = false) -> void:
	_ensure_popups()
	var p: Dictionary = popups[pop_i]
	pop_i = (pop_i + 1) % popups.size()
	var l: Label3D = p.l
	l.text = text
	l.global_position = pos
	l.font_size = 150 if big else 96
	l.modulate = Color(1, 0.6, 0.2) if big else Color(1, 0.92, 0.5)
	l.visible = true
	p.t = 1.6 if big else 1.0

func toast(t: String) -> void:
	toast_l.text = t
	toast_t = 3.0
	toast_l.modulate.a = 1.0

func achievement(name: String, desc: String) -> void:
	(ach_box.get_child(0).get_child(1) as Label).text = name + " – " + desc
	ach_t = 4.0
	ach_box.visible = true

func combo_pop(m: float) -> void:
	combo_big.text = "COMBO x" + str(m).trim_suffix(".0")
	combo_big_t = 1.2

func hurt() -> void:
	hurt_t = minf(0.4, hurt_t + 0.12)

func _fmt(n: int) -> String:
	var s := str(n)
	var out := ""
	var c := 0
	for i in range(s.length() - 1, -1, -1):
		out = s[i] + out
		c += 1
		if c % 3 == 0 and i > 0: out = " " + out
	return out
