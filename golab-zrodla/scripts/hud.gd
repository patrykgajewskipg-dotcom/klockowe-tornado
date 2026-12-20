extends CanvasLayer


var main
var _perf: Label
var _pads: Label
var _p1: Label
var _p2: Label
var _center: Label
var _help: Label
var _bench: Label
var _start: Label
var _frames: = PackedFloat32Array()
var _fi: = 0
var _acc: = 0.0
var _ua: = ""
var show_help: = false
var show_diag: = false
var _fps: Label


func _ready() -> void:
	layer = 10
	_frames.resize(300)
	_frames.fill(16.6)
	_perf = _label(Vector2(16, 12), 19, HORIZONTAL_ALIGNMENT_LEFT)
	_pads = _label(Vector2(16, 330), 17, HORIZONTAL_ALIGNMENT_LEFT)
	_p1 = _label(Vector2(16, 0), 24, HORIZONTAL_ALIGNMENT_LEFT)
	_p2 = _label(Vector2(0, 0), 24, HORIZONTAL_ALIGNMENT_RIGHT)
	_center = _label(Vector2(0, 12), 22, HORIZONTAL_ALIGNMENT_CENTER)
	_help = _label(Vector2(0, 0), 17, HORIZONTAL_ALIGNMENT_CENTER)
	_bench = _label(Vector2(0, 0), 21, HORIZONTAL_ALIGNMENT_LEFT)
	_start = _label(Vector2(0, 0), 34, HORIZONTAL_ALIGNMENT_CENTER)
	_fps = _label(Vector2(0, 8), 22, HORIZONTAL_ALIGNMENT_RIGHT)
	_start.text = ""
	if OS.has_feature("web"):
		var r = JavaScriptBridge.eval("navigator.userAgent", true)
		_ua = str(r)
	get_viewport().size_changed.connect(_layout)
	_layout()


func _label(pos: Vector2, size: int, align: HorizontalAlignment) -> Label:
	var l: = Label.new()
	var ls: = LabelSettings.new()
	ls.font_size = size
	ls.outline_size = 6
	ls.outline_color = Color(0, 0, 0, 0.9)
	l.label_settings = ls
	l.position = pos
	l.horizontal_alignment = align
	add_child(l)
	return l


func _layout() -> void:
	var s: = get_viewport().get_visible_rect().size
	_center.size = Vector2(s.x, 40)
	_fps.size = Vector2(s.x - 16, 30)
	_p1.position = Vector2(16, s.y - 80)
	_p2.size = Vector2(s.x * 0.5 - 16, 60)
	_p2.position = Vector2(s.x * 0.5, s.y - 80)
	_help.size = Vector2(s.x, 60)
	_help.position = Vector2(0, s.y - 150)
	_bench.position = Vector2(s.x - 1010, 60)
	_start.size = Vector2(s.x, 400)
	_start.position = Vector2(0, s.y * 0.5 - 200)


func hide_start() -> void:
	_start.visible = false


func _process(delta: float) -> void:
	_frames[_fi] = delta * 1000.0
	_fi = (_fi + 1) % _frames.size()
	_acc += delta
	if _acc >= 0.25:
		_acc = 0.0
		_update_perf()
	_update_players()
	_perf.visible = show_diag
	_pads.visible = show_diag or Input.get_connected_joypads().size() < (1 if main.split_mode == 2 else 2)
	_fps.visible = bool(main.settings.fps)
	_fps.text = "%d FPS" % Engine.get_frames_per_second()


func _update_perf() -> void:
	var sorted: = _frames.duplicate()
	sorted.sort()
	var total: = 0.0
	for f in _frames:
		total += f
	var avg: = total / _frames.size()
	var p99: float = sorted[int(sorted.size() * 0.99)]
	var st = main.STRESS_LEVELS[main.stress]
	var q = main.QUALITY[main.quality]
	var t: = ""
	t += "FPS %d   (śr. %.1f ms, 1%% low %.0f FPS, max %.1f ms)\n" % [Engine.get_frames_per_second(), avg, 1000.0 / p99, sorted[sorted.size() - 1]]
	t += "Draw calls: %d   Obiekty w kadrze: %d   Prymitywy: %dk\n" % [
		Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME),
		Performance.get_monitor(Performance.RENDER_TOTAL_OBJECTS_IN_FRAME),
		int(Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME) / 1000.0)]
	t += "Fizyka: aktywne ciała %d   (Jolt, 60 Hz, 1 wątek)\n" % main.awake_bodies()
	var mem: = Performance.get_monitor(Performance.MEMORY_STATIC) / 1048576.0
	t += "Pamięć statyczna: %s   VRAM tekstur: %.0f MB\n" % ["n/d (web)" if mem < 1.0 else "%.0f MB" % mem,
		Performance.get_monitor(Performance.RENDER_TEXTURE_MEM_USED) / 1048576.0]
	t += "Obciążenie: %s (%d NPC, %d aut, %d obiektów)  Ragdolle: %d/%d\n" % [st.name, main.npcs.size(), main.cars.size(), main.props.size(), main.active_ragdolls, main.ragdoll_budget()]
	t += "Jakość: %s (skala 3D %.2f, cienie %s)   Ekran: %s\n" % [q.name, q.scale, "tak" if q.shadows else "nie", ["pion", "poziom", "1 gracz"] [main.split_mode]]
	t += "Kupy w locie: %d  Trafienia: %d  Plamy na ziemi: %d  Łańcuchy: %d\n" % [main.poop.proj.size(), main.poop.hits, main.poop.ground_count(), main.chains]
	t += "Renderer: %s | %s\n" % [RenderingServer.get_current_rendering_method(), RenderingServer.get_video_adapter_name()]
	t += "Platforma: %s  Okno: %s\n" % [OS.get_name(), str(DisplayServer.window_get_size())]
	if _ua != "":
		var xbox: = "TAK" if _ua.findn("xbox") >= 0 else "nie"
		t += "Xbox w User-Agent: %s\n" % xbox
	_perf.text = t
	var pads: = "PADY:\n"
	var conn: = Input.get_connected_joypads()
	if conn.is_empty():
		pads += "  brak – naciśnij przycisk na padzie\n"
	for d in conn:
		var who: = "?"
		for i in 2:
			if main.inputs[i].device == d:
				who = "GRACZ %d" % (i + 1)
		pads += "  #%d %s → %s  LS(%.2f, %.2f) RT %.2f\n" % [d, Input.get_joy_name(d).left(28), who,
			Input.get_joy_axis(d, JOY_AXIS_LEFT_X), Input.get_joy_axis(d, JOY_AXIS_LEFT_Y), Input.get_joy_axis(d, JOY_AXIS_TRIGGER_RIGHT)]
	if conn.size() < 2:
		pads += "  Gracz 2: podłącz/obudź drugi pad (naciśnij przycisk)\n"
	_pads.text = pads
	_center.text = main.bench.status_text()
	_help.visible = show_help
	_help.text = "LS: lot/chód  A: start/machnięcie  RT: sranie  RB: bomba  X: salwa  LB: nurkowanie  B: hamuj/ląduj  RS: kamera\nVIEW: podział ekranu   D-pad góra/dół: obciążenie   lewo/prawo: jakość   MENU: pauza   LT: snajper   Y: autopilot"
	_bench.text = _bench_text()


func _update_players() -> void:
	var a = main.pigeons[0]
	var b = main.pigeons[1]
	_p1.text = "GRACZ 1  %d pkt  |  jelita %d%%  |  %s" % [a.score, int(a.gut), a.state_name()]
	_p2.text = "%s  |  jelita %d%%  |  %d pkt  GRACZ 2" % [b.state_name(), int(b.gut), b.score]
	_p2.visible = main.split_mode != 2


func _bench_text() -> String:
	var r: Array = main.bench.results
	if r.is_empty():
		return ""
	var t: = "WYNIKI BENCHMARKU (jakość %s) – zrób zdjęcie ekranu:\n" % r[0].quality
	for x in r:
		t += "• %s: %.1f FPS, 1%% low %.0f, max %.0f ms, draw %d → %s\n" % [x.name, x.fps, x.low1, x.worst, int(x.draws), x.verdict]
	return t
