extends CanvasLayer




const VERSION: = "v0.4"
const SPLIT_NAMES: = ["dwa gołębie – obok siebie", "dwa gołębie – góra/dół", "jeden gołąb"]
const Q_NAMES: = ["NISKA", "ŚREDNIA", "WYSOKA"]
const RES: = [1.0, 0.85, 0.7, 0.55]
const DPR: = [1.0, 0.75, 0.5]
const DENS: = ["SPOKOJNY", "NORMALNY", "TŁOCZNY", "EKSTREMALNY"]

var main
var _root: Control
var _panels: = { }
var _current: = ""
var _warn: Label
var _info: Label
var _pause_split: Button
var _set_btns: = { }
var _back_target: = "main"
var _poops: Array = []
var _art: Control
var _t: = 0.0


func _ready() -> void:
	layer = 20
	_add_pad_ui()
	_root = Control.new()
	_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(_root)
	var bg: = ColorRect.new()
	bg.color = Color(0.1, 0.13, 0.19)
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.add_child(bg)
	_art = Control.new()
	_art.set_anchors_preset(Control.PRESET_FULL_RECT)
	_art.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_art.draw.connect(_draw_art)
	_root.add_child(_art)
	for k in 18:
		_poops.append(Vector3(randf() * 1920.0, randf() * 1080.0, randf_range(60, 160)))
	_build_main()
	_build_pause()
	_build_settings()
	_build_controls()
	_info = _label("", 18, Color(0.6, 0.65, 0.72))
	_info.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	_info.position.y -= 36
	_root.add_child(_info)
	_load_last()
	show_panel("main")


func _add_pad_ui() -> void:
	var a: = InputEventJoypadButton.new()
	a.button_index = JOY_BUTTON_A
	a.device = -1
	InputMap.action_add_event("ui_accept", a)
	var b: = InputEventJoypadButton.new()
	b.button_index = JOY_BUTTON_B
	b.device = -1
	InputMap.action_add_event("ui_cancel", b)
	var st: = InputEventJoypadButton.new()
	st.button_index = JOY_BUTTON_START
	st.device = -1
	InputMap.add_action("menu_resume")
	InputMap.action_add_event("menu_resume", st)
	var esc: = InputEventKey.new()
	esc.keycode = KEY_ESCAPE
	InputMap.action_add_event("menu_resume", esc)




func _label(t: String, size: int, c: Color) -> Label:
	var l: = Label.new()
	l.text = t
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size = Vector2(820, 0)
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", c)
	l.add_theme_constant_override("outline_size", 6)
	l.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.8))
	return l


func _panel(name_: String, title: String) -> VBoxContainer:
	var box: = VBoxContainer.new()
	box.anchor_left = 0.5
	box.anchor_right = 0.5
	box.anchor_top = 0.0
	box.anchor_bottom = 0.0
	box.offset_left = -410
	box.offset_right = 410
	box.offset_top = 50
	box.grow_vertical = Control.GROW_DIRECTION_END
	box.custom_minimum_size = Vector2(820, 0)
	box.add_theme_constant_override("separation", 14)
	box.visible = false
	_root.add_child(box)
	if title != "":
		box.add_child(_label(title, 52, Color(1, 0.85, 0.3)))
	_panels[name_] = box
	return box


func _button(parent: Control, text: String, cb: Callable) -> Button:
	var b: = Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(820, 70)
	b.add_theme_font_size_override("font_size", 30)
	var sb: = StyleBoxFlat.new()
	sb.bg_color = Color(0.16, 0.2, 0.28, 0.92)
	sb.corner_radius_top_left = 10
	sb.corner_radius_top_right = 10
	sb.corner_radius_bottom_left = 10
	sb.corner_radius_bottom_right = 10
	var sf: = sb.duplicate()
	sf.bg_color = Color(0.95, 0.75, 0.2)
	b.add_theme_stylebox_override("normal", sb)
	b.add_theme_stylebox_override("hover", sf)
	b.add_theme_stylebox_override("focus", sf)
	b.add_theme_stylebox_override("pressed", sf)
	b.add_theme_color_override("font_focus_color", Color(0.1, 0.1, 0.12))
	b.add_theme_color_override("font_hover_color", Color(0.1, 0.1, 0.12))
	b.pressed.connect(cb)
	b.mouse_entered.connect(b.grab_focus)
	parent.add_child(b)
	return b


func _build_main() -> void:
	var box: = _panel("main", "")
	box.offset_top = 90
	box.add_child(_label("PIGEON APOCALYPSE", 74, Color(1, 0.85, 0.3)))
	box.add_child(_label("THE GREAT POOP CHAOS", 30, Color(0.85, 0.9, 0.95)))
	_warn = _label("", 22, Color(1, 0.55, 0.45))
	box.add_child(_warn)
	_button(box, "JEDEN GOŁĄB", func (): _start(2))
	_button(box, "DWA GOŁĘBIE – ekran obok siebie", func (): _start(0))
	_button(box, "DWA GOŁĘBIE – ekran góra/dół", func (): _start(1))
	_button(box, "USTAWIENIA", func (): _back_target = "main" ; show_panel("settings"))
	_button(box, "STEROWANIE", func (): _back_target = "main" ; show_panel("controls"))
	_button(box, "TEST WYDAJNOŚCI (2 min)", _bench)


func _build_pause() -> void:
	var box: = _panel("pause", "PAUZA")
	_button(box, "WZNÓW", resume)
	_pause_split = _button(box, "", func ():
		main.set_split((main.split_mode + 1) % 3)
		_pause_split.text = "EKRAN: " + SPLIT_NAMES[main.split_mode])
	_button(box, "USTAWIENIA", func (): _back_target = "pause" ; show_panel("settings"))
	_button(box, "STEROWANIE", func (): _back_target = "pause" ; show_panel("controls"))
	_button(box, "MENU GŁÓWNE", func ():
		get_tree().paused = false
		main.stop_game()
		show_panel("main"))


func _build_settings() -> void:
	var box: = _panel("settings", "USTAWIENIA")
	var defs: = [
		["quality", "Jakość grafiki"], ["res", "Rozdzielczość 3D"], ["dpr", "Rozdzielczość ekranu"],
		["density", "Ruch uliczny"], ["aim", "Celownik kupy"], ["invert", "Lot: drążek do siebie = nurkowanie"],
		["fps", "Licznik FPS"], ["diag", "Diagnostyka wydajności"],
	]
	for d in defs:
		var key: String = d[0]
		var btn: = _button(box, "", func (): _cycle(key))
		btn.custom_minimum_size.y = 58
		btn.add_theme_font_size_override("font_size", 26)
		btn.set_meta("label", d[1])
		_set_btns[key] = btn
	_button(box, "ZAPISZ I WRÓĆ", _settings_back)
	_refresh_settings()


func _build_controls() -> void:
	var box: = _panel("controls", "STEROWANIE")
	var t: = "Lewa gałka – kierunek lotu / chodzenie\nA – start z ziemi, machnięcie skrzydłami\nRT – sranie (trzymaj = seria)\nRB – wielka bomba     X – potrójna salwa\nLT – TRYB SNAJPERA: zawis, kamera z góry, precyzyjny celownik\nLB – nurkowanie     B – hamowanie / lądowanie\nPrawa gałka – kamera\nMENU – pauza     VIEW – zmiana podziału ekranu\n\nKółko na ziemi pokazuje, gdzie spadnie kupa.\nCzerwone kółko = trafisz człowieka, auto albo stolik.\nUderz w okno z prędkością, żeby je zbić. Strąć klimatyzatory,\ndoniczki i anteny na głowy przechodniów!"
	box.add_child(_label(t, 25, Color(0.92, 0.94, 0.97)))
	_button(box, "WRÓĆ", func (): show_panel(_back_target))




func show_panel(name_: String) -> void:
	for k in _panels.keys():
		_panels[k].visible = k == name_
	_current = name_
	visible = true

	(_root.get_child(0) as ColorRect).color = Color(0.05, 0.07, 0.1, 0.72) if (main and main._started) else Color(0.1, 0.13, 0.19)
	_art.visible = not (main and main._started)
	if name_ == "pause":
		_pause_split.text = "EKRAN: " + SPLIT_NAMES[main.split_mode]
	await get_tree().process_frame
	for c in _panels[name_].get_children():
		if c is Button:
			c.grab_focus()
			break


func open_pause() -> void:
	get_tree().paused = true
	show_panel("pause")


func resume() -> void:
	get_tree().paused = false
	visible = false


func _start(split: int) -> void:
	_ls_set("%d,%d,start" % [split, int(main.settings.quality)])
	visible = false
	main.start_game(split, int(main.settings.quality))


func _bench() -> void:
	_start(0)
	main.bench.start()


func _settings_back() -> void:
	main.apply_settings()
	show_panel(_back_target)


func _cycle(key: String) -> void:
	var st: Dictionary = main.settings
	match key:
		"quality":
			st.quality = (int(st.quality) + 1) % 3
		"res":
			st.res = RES[(RES.find(float(st.res)) + 1) % RES.size()]
		"dpr":
			st.dpr = DPR[(DPR.find(float(st.dpr)) + 1) % DPR.size()]
		"density":
			st.density = (int(st.density) + 1) % DENS.size()
		_:
			st[key] = not bool(st[key])
	_refresh_settings()


func _refresh_settings() -> void:
	var st: Dictionary = main.settings
	var vals: = {
		"quality": Q_NAMES[int(st.quality)],
		"res": "%d%%" % int(float(st.res) * 100.0),
		"dpr": "%d%%" % int(float(st.dpr) * 100.0),
		"density": DENS[int(st.density)],
		"aim": "WŁ" if st.aim else "WYŁ",
		"invert": "TAK" if st.invert else "NIE",
		"fps": "WŁ" if st.fps else "WYŁ",
		"diag": "WŁ" if st.diag else "WYŁ",
	}
	for k in _set_btns.keys():
		_set_btns[k].text = "%s:  %s" % [_set_btns[k].get_meta("label"), vals[k]]


func _unhandled_input(event: InputEvent) -> void:
	if not visible:
		return
	if event.is_action_pressed("ui_cancel"):
		match _current:
			"settings":
				_settings_back()
			"controls":
				show_panel(_back_target)
			"pause":
				resume()
		get_viewport().set_input_as_handled()
	elif event.is_action_pressed("menu_resume") and _current == "pause":
		resume()
		get_viewport().set_input_as_handled()


func _process(delta: float) -> void:
	if not visible:
		return
	_t += delta
	var ws: = DisplayServer.window_get_size()
	var real: = ""
	if OS.has_feature("web"):
		var r = JavaScriptBridge.eval("window.__realDPR||window.devicePixelRatio", true)
		real = " | DPR przeglądarki %s" % str(r)
	_info.text = "FPS w menu: %d   |   płótno %d×%d%s   |   %s" % [Engine.get_frames_per_second(), ws.x, ws.y, real, VERSION]
	if _art.visible:
		_art.queue_redraw()


func _draw_art() -> void:

	var s: = _art.size
	for i in _poops.size():
		var p: Vector3 = _poops[i]
		p.y += p.z * get_process_delta_time()
		if p.y > s.y + 20:
			p.y = -20
			p.x = randf() * s.x
		_poops[i] = p
		_art.draw_circle(Vector2(p.x, p.y), 7, Color(0.95, 0.95, 0.88, 0.35))
		_art.draw_circle(Vector2(p.x, p.y + 4), 4, Color(0.95, 0.95, 0.88, 0.35))
	var c: = Vector2(s.x * 0.84, s.y * 0.3 + sin(_t * 2.0) * 14.0)
	var wing: = sin(_t * 9.0) * 40.0
	_art.draw_colored_polygon(PackedVector2Array([c + Vector2(-10, -5), c + Vector2(-110, -40 - wing), c + Vector2(-60, 10)]), Color(0.42, 0.45, 0.52))
	_art.draw_colored_polygon(PackedVector2Array([c + Vector2(10, -5), c + Vector2(110, -40 - wing), c + Vector2(60, 10)]), Color(0.42, 0.45, 0.52))
	_art.draw_circle(c, 46, Color(0.58, 0.61, 0.68))
	_art.draw_circle(c + Vector2(0, -52), 28, Color(0.58, 0.61, 0.68))
	_art.draw_circle(c + Vector2(0, -32), 22, Color(0.35, 0.55, 0.45))
	_art.draw_circle(c + Vector2(-9, -58), 6, Color(1, 0.5, 0.1))
	_art.draw_circle(c + Vector2(9, -58), 6, Color(1, 0.5, 0.1))
	_art.draw_colored_polygon(PackedVector2Array([c + Vector2(-6, -46), c + Vector2(6, -46), c + Vector2(0, -30)]), Color(0.95, 0.6, 0.2))
	_art.draw_circle(c + Vector2(0, 60 + fmod(_t * 160.0, 300.0)), 9, Color(0.95, 0.95, 0.88))




func _ls_get() -> String:
	if not OS.has_feature("web"):
		return ""
	var r = JavaScriptBridge.eval("(function(){try{return localStorage.getItem('pigeon_last')||''}catch(e){return ''}})()", true)
	return str(r) if r != null else ""


func _ls_set(v: String) -> void:
	if OS.has_feature("web"):
		JavaScriptBridge.eval("(function(){try{localStorage.setItem('pigeon_last','%s')}catch(e){}})()" % v, true)


func _load_last() -> void:
	var parts: = _ls_get().split(",")
	if parts.size() != 3 or parts[2] != "start":
		return
	var q: = clampi(int(parts[1]), 0, 2)
	_warn.text = "Poprzednio gra się wyłączyła po starcie (jakość %s). Obniżam jakość – zmienisz w USTAWIENIACH." % Q_NAMES[q]
	main.settings.quality = maxi(q - 1, 0)
	main.settings.dpr = minf(float(main.settings.dpr), 0.75)


func mark_ok() -> void:
	_ls_set("%d,%d,ok" % [main.split_mode, main.quality])
