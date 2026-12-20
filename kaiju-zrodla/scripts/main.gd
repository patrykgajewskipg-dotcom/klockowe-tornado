extends Node3D
## Główna scena: świat, oświetlenie i pogoda, kamera, sterowanie padem, tryby gry.

const Monster := preload("res://scripts/monster.gd")
const City := preload("res://scripts/city.gd")
const FX := preload("res://scripts/fx.gd")
const Military := preload("res://scripts/military.gd")
const Traffic := preload("res://scripts/traffic.gd")
const UI := preload("res://scripts/ui.gd")
const AudioSys := preload("res://scripts/audio.gd")

var env: Environment
var sun: DirectionalLight3D
var sky_mat: ProceduralSkyMaterial
var cam: Camera3D
var cam_yaw := 0.0
var cam_pitch := -0.26
var cam_dist := 175.0
var cam_target := Vector3.ZERO
var shake := 0.0
var fov_kick := 0.0
var fov_cur := 0.0
var state := "boot"
var quality := 1
var gfx_forced := -1
var prev := {}
var cur := {}
var mon
var rain: CPUParticles3D
var storm := false
var lightning_t := 6.0
var flash := 0.0
var cycle_t := 0.0
var time_preset := 0
var menu_t := 0.0
var slow_t := 0.0
var mode := "sandbox"
var mode_t := 0.0
var challenge := {}
var revive_t := 0.0
var ended := false
var noise := FastNoiseLite.new()
var fps_t := 0.0
var fps_low := 0
var fps_log := 0
var started_fresh := true

const CHALLENGES := [
	{"id": "towers", "name": "Wieżowce w gruzach", "desc": "Zawal 3 wysokie budynki w 2 minuty", "time": 120.0, "goal": 3},
	{"id": "army", "name": "Rozbij armię", "desc": "Zniszcz 12 pojazdów wojskowych w 2 minuty", "time": 120.0, "goal": 12},
	{"id": "viaduct", "name": "Koniec estakady", "desc": "Zawal 8 przęseł wiaduktu w 90 sekund", "time": 90.0, "goal": 8},
	{"id": "port", "name": "Zamknięty port", "desc": "Zniszcz 1500 elementów w porcie w 2 minuty", "time": 120.0, "goal": 1500},
	{"id": "combo", "name": "Szał", "desc": "Osiągnij mnożnik combo x5", "time": 90.0, "goal": 5},
	{"id": "helis", "name": "Myśliwy", "desc": "Zestrzel 5 helikopterów w 3 minuty", "time": 180.0, "goal": 5},
]

func _ready() -> void:
	G.main = self
	process_mode = Node.PROCESS_MODE_ALWAYS
	_read_gfx()
	quality = gfx_forced if gfx_forced >= 0 else int(G.settings.quality)
	quality = clampi(quality, 0, 2)
	noise.frequency = 2.0
	_setup_quality()
	_make_env()
	var a := AudioSys.new()
	add_child(a)
	G.audio = a
	a.set_volumes(G.settings.sfx, G.settings.music)
	var c := City.new()
	add_child(c)
	G.city = c
	c.build(quality, 4242)
	var f := FX.new()
	add_child(f)
	G.fx = f
	f.setup(quality)
	var t := Traffic.new()
	add_child(t)
	G.traffic = t
	t.setup(quality)
	var m := Military.new()
	add_child(m)
	G.military = m
	m.setup(quality)
	cam = Camera3D.new()
	cam.fov = 62.0
	cam.near = 1.0
	cam.far = 6000.0
	add_child(cam)
	cam.current = true
	G.camera = cam
	_make_rain()
	var ui := UI.new()
	add_child(ui)
	G.ui = ui
	apply_time(int(G.settings.time))
	# parametry testowe w adresie: ?m=colossus&t=2&start=1
	if OS.has_feature("web"):
		var q = JavaScriptBridge.eval("location.search", true)
		if q is String and q.length() > 1:
			for part in q.substr(1).split("&"):
				var kv = part.split("=")
				if kv.size() < 2: continue
				if kv[0] == "m" and kv[1] in Monster.DEFS:
					G.settings.monster = kv[1]
					G.set_meta("force_monster", true)
				if kv[0] == "t": apply_time(int(kv[1])); G.settings.time = int(kv[1])
				if kv[0] == "start" and not G.has_meta("pending"): G.set_meta("pending", {"mode": ["sandbox", "rampage", "survival"][clampi(int(kv[1]) - 1, 0, 2)], "ch": -1})
	if "--autotest" in OS.get_cmdline_user_args():
		_autotest()
		return
	var pend = G.get_meta("pending") if G.has_meta("pending") else null
	if pend != null:
		G.remove_meta("pending")
		start_game(pend.mode, pend.get("ch", -1))
	else:
		to_menu()
		get_tree().create_timer(1.5).timeout.connect(func(): if state == "menu" and mon == null: warm_up(String(G.settings.monster), false))
	print("KAIJU: gotowe, jakość ", quality, ", elementów miasta ", c.total_pieces)

func _read_gfx() -> void:
	if OS.has_feature("web"):
		var v = JavaScriptBridge.eval("(function(){try{var q=new URLSearchParams(location.search).get('gfx');if(q!==null)return parseInt(q)||0;var s=sessionStorage.getItem('kaiju_gfx');return s===null?-1:parseInt(s);}catch(e){return -1;}})()", true)
		if v != null: gfx_forced = int(v)

func _setup_quality() -> void:
	var vp := get_viewport()
	vp.scaling_3d_scale = [1.0, 0.85, 0.7][quality]
	vp.msaa_3d = Viewport.MSAA_DISABLED
	vp.screen_space_aa = Viewport.SCREEN_SPACE_AA_FXAA if quality == 0 else Viewport.SCREEN_SPACE_AA_DISABLED

func _make_env() -> void:
	env = Environment.new()
	env.background_mode = Environment.BG_SKY
	var sky := Sky.new()
	sky_mat = ProceduralSkyMaterial.new()
	sky.sky_material = sky_mat
	sky.radiance_size = Sky.RADIANCE_SIZE_32
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_exposure = 0.92
	env.fog_enabled = true
	env.fog_mode = Environment.FOG_MODE_EXPONENTIAL
	env.fog_density = 0.00045
	env.fog_sky_affect = 0.0
	env.glow_enabled = quality == 0
	env.glow_intensity = 0.5
	env.glow_bloom = 0.05
	env.adjustment_enabled = true
	env.adjustment_saturation = 1.12
	env.adjustment_contrast = 1.05
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	sun = DirectionalLight3D.new()
	sun.shadow_enabled = quality < 2
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL if quality == 1 else DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun.directional_shadow_max_distance = [900.0, 650.0, 400.0][quality]
	sun.shadow_bias = 0.08
	sun.shadow_normal_bias = 2.0
	sun.shadow_blur = 0.0
	add_child(sun)
	RenderingServer.directional_shadow_atlas_set_size([4096, 2048, 1024][quality], false)

const TIMES := [
	# nazwa, wysokość słońca, kolor słońca, energia, niebo góra, horyzont, ambient, energia ambient, noc, mgła, burza
	["Dzień", 48.0, Color(1.0, 0.95, 0.86), 1.45, Color(0.2, 0.4, 0.8), Color(0.55, 0.68, 0.84), Color(0.5, 0.58, 0.72), 0.45, 0.0, 0.00022, false],
	["Zachód słońca", 8.0, Color(1.0, 0.58, 0.32), 1.15, Color(0.18, 0.22, 0.48), Color(1.0, 0.56, 0.32), Color(0.6, 0.45, 0.45), 0.45, 0.35, 0.0006, false],
	["Noc", 38.0, Color(0.55, 0.65, 1.0), 0.22, Color(0.008, 0.012, 0.035), Color(0.05, 0.06, 0.11), Color(0.25, 0.3, 0.45), 0.22, 1.0, 0.0005, false],
	["Burza", 35.0, Color(0.7, 0.75, 0.82), 0.35, Color(0.12, 0.13, 0.16), Color(0.3, 0.32, 0.35), Color(0.4, 0.43, 0.48), 0.4, 0.55, 0.0011, true],
]
const TIME_NAMES := ["Dzień", "Zachód słońca", "Noc", "Burza", "Zmienna pora dnia"]

func apply_time(i: int) -> void:
	time_preset = i
	if i < 4: _apply_preset(TIMES[i], TIMES[i], 0.0)

func _apply_preset(a: Array, b: Array, k: float) -> void:
	var el := lerpf(a[1], b[1], k)
	sun.rotation_degrees = Vector3(-el, -35.0, 0.0)
	sun.light_color = (a[2] as Color).lerp(b[2], k)
	sun.light_energy = lerpf(a[3], b[3], k)
	sky_mat.sky_top_color = (a[4] as Color).lerp(b[4], k)
	sky_mat.sky_horizon_color = (a[5] as Color).lerp(b[5], k)
	sky_mat.ground_horizon_color = sky_mat.sky_horizon_color
	sky_mat.ground_bottom_color = sky_mat.sky_horizon_color * 0.5
	sky_mat.sun_angle_max = 12.0
	env.ambient_light_color = (a[6] as Color).lerp(b[6], k)
	env.ambient_light_energy = lerpf(a[7], b[7], k)
	var night := lerpf(a[8], b[8], k)
	env.fog_light_color = sky_mat.sky_horizon_color
	env.fog_density = lerpf(a[9], b[9], k)
	G.city.set_night(night, sky_mat.sky_horizon_color)
	var t := Color(1, 1, 1).lerp(Color(0.3, 0.32, 0.4), night)
	G.fx.set_tint(t)
	storm = a[10] if k < 0.5 else b[10]
	G.city.set_wet(1.0 if storm else 0.0)
	rain.emitting = storm
	G.audio.loop("rain", storm, Vector3.ZERO, -6.0)

func _make_rain() -> void:
	rain = CPUParticles3D.new()
	rain.amount = [900, 600, 350][quality]
	rain.lifetime = 1.2
	rain.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
	rain.emission_box_extents = Vector3(160, 5, 160)
	rain.direction = Vector3(0.1, -1, 0)
	rain.spread = 3.0
	rain.initial_velocity_min = 140.0
	rain.initial_velocity_max = 170.0
	rain.gravity = Vector3.ZERO
	rain.local_coords = false
	var q := QuadMesh.new()
	q.size = Vector2(0.15, 6.0)
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.75, 0.8, 0.9, 0.35)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.billboard_mode = BaseMaterial3D.BILLBOARD_FIXED_Y
	q.material = m
	rain.mesh = q
	rain.emitting = false
	rain.visibility_aabb = AABB(Vector3(-200, -200, -200), Vector3(400, 400, 400))
	add_child(rain)

# ------------------------------------------------------------------ stany gry
func to_menu() -> void:
	state = "menu"
	G.game_on = false
	G.ui.show_main()
	G.audio.play_music("res://assets/audio/music_menu.mp3")
	if mon: mon.visible = false

func request_start(m: String, ch: int = -1) -> void:
	# świeże miasto przy każdej grze: przeładuj scenę z oczekującym startem
	if started_fresh and state == "menu":
		start_game(m, ch)
	else:
		G.set_meta("pending", {"mode": m, "ch": ch})
		get_tree().paused = false
		Engine.time_scale = 1.0
		get_tree().reload_current_scene()

func start_game(m: String, ch: int) -> void:
	if mon == null:
		var mt0: String = G.settings.monster
		if not G.is_unlocked(mt0) and not G.has_meta("force_monster"): mt0 = "titan"
		await warm_up(mt0, true)
	started_fresh = false
	mode = m
	ended = false
	mode_t = 0.0
	G.mode = m
	G.reset_score()
	G.game_on = true
	if mon == null:
		var mt: String = G.settings.monster
		if not G.is_unlocked(mt) and not G.has_meta("force_monster"): mt = "titan"
		mon = Monster.new()
		add_child(mon)
		mon.setup(mt, int(G.settings.skin.get(mt, 0)))
		G.monster = mon
	mon.visible = true
	# start na skraju centrum, twarzą do wieżowców
	var h: float = G.city.half
	var nb: int = G.city.nb
	var cb: float = G.city.BLOCK
	mon.global_position = Vector3(-h + (nb / 2 - 2) * cb + G.city.ROAD * 0.5, 0, -h + (nb / 2 + 3) * cb + G.city.ROAD * 0.5)
	mon.yaw = PI
	cam_yaw = 0.0
	cam_target = mon.global_position
	mon.invincible = mode == "sandbox" and G.settings.god
	G.military.reset()
	G.military.enabled = mode != "sandbox" or G.settings.army
	challenge = {}
	if mode == "challenge" and ch >= 0:
		challenge = CHALLENGES[ch].duplicate()
		challenge.idx = ch
		challenge.start = _challenge_value()
	state = "play"
	G.ui.show_hud(mode)
	G.audio.play_music("res://assets/audio/music_survival.mp3" if mode == "survival" else "res://assets/audio/music_rampage.mp3")
	G.audio.play3d(mon.D.roar, mon.global_position + Vector3(0, 60, 0), 6.0)
	G.save.stats.games = int(G.save.stats.games) + 1
	G.toast({"sandbox": "Piaskownica – niszcz do woli!", "rampage": "Szał: 3 minuty, jak najwięcej punktów!", "survival": "Przetrwanie: wojsko nie odpuści!", "challenge": challenge.get("desc", "")}[mode])

func monster_died() -> void:
	if mode == "sandbox":
		revive_t = 4.0
	elif not ended:
		get_tree().create_timer(3.0).timeout.connect(func(): end_game(false))

func end_game(win: bool) -> void:
	if ended: return
	ended = true
	state = "results"
	G.game_on = false
	G.audio.loop("beam", false)
	var best: Dictionary = G.save.best
	var key: String = mode if mode != "challenge" else "ch_" + str(challenge.get("id", ""))
	var rec := G.score > int(best.get(key, 0))
	if rec: best[key] = G.score
	var before: int = int(G.save.total)
	G.save.total = before + G.score
	if int(G.save.total) >= 1000000: G.unlock("million")
	G.save.stats.pieces = int(G.save.stats.pieces) + G.city.destroyed_pieces
	G.save.stats.cars = int(G.save.stats.cars) + G.traffic.crushed
	G.save.stats.time = float(G.save.stats.time) + G.game_time
	if mode == "challenge" and win: G.save.challenges[challenge.id] = true
	var unl := []
	for m in ["behemoth", "xeno"]:
		if before < G.UNLOCK[m] and int(G.save.total) >= G.UNLOCK[m]: unl.append(m)
	G.write_save()
	G.ui.show_results({"score": G.score, "record": rec, "win": win, "mode": mode, "pieces": G.city.destroyed_pieces, "towers": G.city.buildings_down,
		"tanks": G.military.kills.tank, "helis": G.military.kills.heli, "jets": G.military.kills.jet, "cars": G.traffic.crushed, "combo": G.best_combo,
		"time": G.game_time, "unlocked": unl, "city": int((1.0 - G.city.intact_fraction()) * 100.0), "challenge": challenge.get("name", "")})

func _challenge_value() -> float:
	match challenge.get("id", ""):
		"towers": return G.towers
		"army": return G.military.kills.tank + G.military.kills.apc + G.military.kills.launcher + G.military.kills.heli + G.military.kills.jet
		"viaduct":
			var n := 0
			for b in G.city.blds:
				if b.kind == 2 and b.count <= 0: n += 1
			return n
		"port":
			var n := 0
			for b in G.city.blds:
				if b.district == 3: n += b.total - b.count
			return n
		"combo": return G.mult
		"helis": return G.military.kills.heli
	return 0.0

func challenge_progress() -> float:
	if challenge.is_empty(): return 0.0
	if challenge.id == "combo": return G.best_combo
	return _challenge_value() - challenge.start

# ------------------------------------------------------------------ pad
func _read_pad() -> void:
	prev = cur.duplicate()
	var c := {}
	var mv := Vector2.ZERO; var rs := Vector2.ZERO; var lt := 0.0; var rt := 0.0
	var pads := Input.get_connected_joypads()
	var b := {}
	for dev in pads:
		var m2 := Vector2(Input.get_joy_axis(dev, JOY_AXIS_LEFT_X), Input.get_joy_axis(dev, JOY_AXIS_LEFT_Y))
		if m2.length() > mv.length(): mv = m2
		var r2 := Vector2(Input.get_joy_axis(dev, JOY_AXIS_RIGHT_X), Input.get_joy_axis(dev, JOY_AXIS_RIGHT_Y))
		if r2.length() > rs.length(): rs = r2
		lt = maxf(lt, Input.get_joy_axis(dev, JOY_AXIS_TRIGGER_LEFT))
		rt = maxf(rt, Input.get_joy_axis(dev, JOY_AXIS_TRIGGER_RIGHT))
		for pair in [["a", JOY_BUTTON_A], ["b", JOY_BUTTON_B], ["x", JOY_BUTTON_X], ["y", JOY_BUTTON_Y], ["lb", JOY_BUTTON_LEFT_SHOULDER], ["rb", JOY_BUTTON_RIGHT_SHOULDER],
				["start", JOY_BUTTON_START], ["back", JOY_BUTTON_BACK], ["up", JOY_BUTTON_DPAD_UP], ["down", JOY_BUTTON_DPAD_DOWN], ["left", JOY_BUTTON_DPAD_LEFT], ["right", JOY_BUTTON_DPAD_RIGHT], ["ls", JOY_BUTTON_LEFT_STICK], ["rs_b", JOY_BUTTON_RIGHT_STICK]]:
			if Input.is_joy_button_pressed(dev, pair[1]): b[pair[0]] = true
	# klawiatura
	var kb := func(k): return Input.is_physical_key_pressed(k)
	if kb.call(KEY_A): mv.x = -1
	if kb.call(KEY_D): mv.x = 1
	if kb.call(KEY_W): mv.y = -1
	if kb.call(KEY_S): mv.y = 1
	if kb.call(KEY_LEFT): rs.x = -1
	if kb.call(KEY_RIGHT): rs.x = 1
	if kb.call(KEY_UP): b.up = true
	if kb.call(KEY_DOWN): b.down = true
	for pair in [["a", KEY_SPACE], ["a", KEY_ENTER], ["b", KEY_ESCAPE], ["b", KEY_BACKSPACE], ["x", KEY_J], ["y", KEY_K], ["lb", KEY_Q], ["rb", KEY_R], ["start", KEY_P], ["left", KEY_LEFT], ["right", KEY_RIGHT], ["b_roar", KEY_R]]:
		if kb.call(pair[1]): b[pair[0]] = true
	if kb.call(KEY_L): rt = 1.0
	if kb.call(KEY_E): lt = 1.0
	if kb.call(KEY_I): b.a = true
	if mv.length() < 0.18: mv = Vector2.ZERO
	if rs.length() < 0.18: rs = Vector2.ZERO
	c.mv = mv; c.rs = rs; c.lt = lt > 0.4; c.rt = rt > 0.4
	for k in b.keys(): c[k] = true
	cur = c

func pressed(k: String) -> bool:
	return cur.get(k, false) and not prev.get(k, false)

func held(k: String) -> bool:
	return cur.get(k, false)

# ------------------------------------------------------------------ pętla
func _process(dt_real: float) -> void:
	_read_pad()
	if auto_f >= 0:
		var t0 := Time.get_ticks_usec()
		_auto_input()
		_play(1.0 / 60.0)
		_update_world(1.0 / 60.0, true)
		var d := Time.get_ticks_usec() - t0
		auto_stats[0] += d; auto_stats[1] = maxi(auto_stats[1], d); auto_stats[2] += 1
		auto_f += 1
		if auto_f % 300 == 0:
			print("AUTOTEST klatka ", auto_f, " śr. %.2f ms, max %.2f ms" % [auto_stats[0] / 1000.0 / auto_stats[2], auto_stats[1] / 1000.0], " punkty ", G.score, " zniszczone ", G.city.destroyed_pieces, " wojsko ", G.military.units.size(), " spada ", G.city.falling.size(), " poz ", mon.global_position.round(), " akcja ", mon.action, " fps ", Engine.get_frames_per_second())
			auto_stats = [0, 0, 0, 0]
		if "--shots" in OS.get_cmdline_user_args() and auto_f % 150 == 0:
			get_viewport().get_texture().get_image().save_jpg("/home/claude/gt/at_%04d.jpg" % auto_f, 0.8)
		var lim := 3600
		for a in OS.get_cmdline_user_args(): if a.begins_with("--frames="): lim = int(a.substr(9))
		if auto_f >= lim: get_tree().quit()
		return
	var dt := dt_real
	if slow_t > 0.0:
		slow_t -= dt_real / maxf(Engine.time_scale, 0.1)
		if slow_t <= 0.0: Engine.time_scale = 1.0
	if G.ui.handle_input(self):
		_update_world(dt, false)
		return
	match state:
		"menu":
			_update_world(dt, false)
		"play":
			_play(dt)
			_update_world(dt, true)
		"results", "pause":
			_update_world(dt, false)

func _play(dt: float) -> void:
	if mon == null: return
	if pressed("start"):
		G.ui.show_pause()
		return
	G.game_time += dt
	mode_t += dt
	# kamera
	var rs: Vector2 = cur.rs
	cam_yaw -= rs.x * dt * 2.2
	cam_pitch = clampf(cam_pitch - rs.y * dt * 1.4, -1.1, -0.05)
	if held("up"): cam_dist = maxf(110.0, cam_dist - dt * 160.0)
	if held("down"): cam_dist = minf(520.0, cam_dist + dt * 160.0)
	if pressed("lb") or pressed("rs_b"):
		cam_yaw = mon.yaw + PI
	# potwór
	mon.process_input(dt, cur.mv, cam_yaw, held("ls"))
	if pressed("x"): mon.want("basic")
	if pressed("y"): mon.want("strong")
	if pressed("a"): mon.want("area")
	if pressed("b") or pressed("rb"): mon.want("roar")
	if cur.rt and mon.action == "": mon.want("special_on")
	if not cur.rt and prev.get("rt", false): mon.want("special_off")
	if cur.lt and not prev.get("lt", false): mon.want("grab")
	if mon.in_water: G.unlock("swim")
	# zagrożenie
	var lvl := 1.0
	match mode:
		"survival": lvl = 1.0 + mode_t / 45.0
		"challenge": lvl = 2.5 if challenge.get("id", "") in ["army", "helis"] else 1.5
		_: lvl = 1.0 + log(1.0 + G.score / 6000.0) / log(10.0) * 1.6
	G.military.level = clampf(lvl, 1.0, 5.0)
	if G.military.level >= 5.0 and mode == "survival": G.unlock("wave5")
	G.military.damage_mult = 1.0 if mode != "survival" else 1.0 + mode_t / 120.0
	G.military.update(dt, mon)
	G.traffic.update(dt, mon)
	if (1.0 - G.city.intact_fraction()) > 0.3: G.unlock("ruin30")
	# nieśmiertelność w piaskownicy: regeneracja
	if mode == "sandbox":
		if mon.invincible: mon.hp = mon.hp_max
		else: mon.hp = minf(mon.hp_max, mon.hp + dt * 15.0)
		if mon.dead:
			revive_t -= dt
			if revive_t <= 0.0: mon.revive()
	# warunki końca
	match mode:
		"rampage":
			if mode_t >= 180.0: end_game(true)
		"challenge":
			if challenge_progress() >= challenge.goal: end_game(true)
			elif mode_t >= challenge.time: end_game(false)
	# zmienna pora dnia
	G.ui.update_hud(mon, mode, mode_t, self)

func _update_world(dt: float, playing: bool) -> void:
	# pora dnia (cykl)
	if time_preset == 4:
		cycle_t += dt / 90.0
		var order := [0, 1, 2, 1]
		var i := int(cycle_t) % order.size()
		var k := smoothstep(0.7, 1.0, fmod(cycle_t, 1.0))
		_apply_preset(TIMES[order[i]], TIMES[order[(i + 1) % order.size()]], k)
	# burza: pioruny
	if storm:
		rain.global_position = cam.global_position + Vector3(0, 70, 0) - cam.global_transform.basis.z * 60.0
		lightning_t -= dt
		if lightning_t <= 0.0:
			lightning_t = randf_range(5.0, 12.0)
			flash = 1.0
			get_tree().create_timer(randf_range(0.4, 1.6)).timeout.connect(func(): G.audio.play("thunder", 2.0))
	if flash > 0.0:
		flash = maxf(0.0, flash - dt * 5.0)
		env.ambient_light_energy = TIMES[3][7] + flash * 3.0
	# kamera
	if state == "play" and mon:
		var tgt: Vector3 = mon.global_position + Vector3(0, mon.H * 0.55, 0)
		cam_target = cam_target.lerp(tgt, 1.0 - exp(-dt * 5.0))
		var dist = cam_dist * (mon.H / 72.0)
		var off = Vector3(sin(cam_yaw) * cos(cam_pitch), -sin(cam_pitch), cos(cam_yaw) * cos(cam_pitch)) * dist
		# widok zza ramienia: potwór lekko z lewej, środek ekranu wolny (celowanie)
		var right := Vector3(cos(cam_yaw), 0, -sin(cam_yaw))
		var look = cam_target + right * mon.H * 0.38
		cam.global_position = look + off
		if cam.global_position.y < 6.0: cam.global_position.y = 6.0
		cam.look_at(look, Vector3.UP)
	elif state == "menu" or state == "boot":
		menu_t += dt
		var a := menu_t * 0.05
		var c := Vector3(0, 60, 0)
		cam.global_position = c + Vector3(sin(a) * 620.0, 260.0, cos(a) * 620.0)
		cam.look_at(c, Vector3.UP)
	# wstrząsy
	shake = maxf(0.0, shake - dt * 1.8)
	if shake > 0.0 and G.settings.shake:
		var t := Time.get_ticks_msec() * 0.001
		var s := shake * shake * 3.5
		cam.global_position += Vector3(noise.get_noise_2d(t * 20, 0), noise.get_noise_2d(0, t * 20), noise.get_noise_2d(t * 20, 50)) * s
		cam.rotate_object_local(Vector3.FORWARD, noise.get_noise_2d(t * 15, 99) * shake * 0.03)
	fov_cur = lerpf(fov_cur, fov_kick, 1.0 - exp(-dt * 4.0))
	cam.fov = 62.0 + fov_cur * 10.0
	sun.global_position = cam.global_position
	# automatyczne obniżenie jakości przy bardzo niskim FPS (tylko cząsteczki)
	fps_t += dt
	if fps_t > 2.0:
		fps_t = 0.0
		fps_log += 1
		if fps_log % 5 == 0: print("KAIJU fps ", Engine.get_frames_per_second(), " stan ", state, " punkty ", G.score)
		if Engine.get_frames_per_second() < 24 and playing: fps_low += 1
		else: fps_low = 0
		if fps_low >= 3 and G.fx.mult > 0.3:
			fps_low = 0
			G.fx.mult *= 0.75
			for p in G.fx.pools.values():
				for e in p: e.amount = maxi(2, int(e.amount * 0.75))

func add_shake(amount: float, at: Vector3) -> void:
	var d := cam.global_position.distance_to(at)
	shake = minf(1.2, shake + amount * clampf(400.0 / maxf(d, 1.0), 0.15, 1.0))

func slowmo(scale: float, dur: float) -> void:
	Engine.time_scale = scale
	slow_t = dur

# ------------------------------------------------------------------ test wydajności (bez grafiki)
var auto_f := -1
var auto_stats := [0, 0, 0, 0]
func _autotest() -> void:
	if "--menu" in OS.get_cmdline_user_args():
		to_menu()
		var tw := get_tree().create_timer(2.0)
		tw.timeout.connect(func():
			get_viewport().get_texture().get_image().save_jpg("/home/claude/gt/ui_menu.jpg", 0.8)
			G.ui.open_select()
			get_tree().create_timer(3.0).timeout.connect(func():
				get_viewport().get_texture().get_image().save_jpg("/home/claude/gt/ui_select.jpg", 0.8)
				G.ui._close_select()
				G.ui._settings_menu()
				get_tree().create_timer(1.0).timeout.connect(func():
					get_viewport().get_texture().get_image().save_jpg("/home/claude/gt/ui_settings.jpg", 0.8)
					get_tree().quit())))
		return
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--m="):
			G.settings.monster = a.substr(4); G.set_meta("force_monster", true)
		if a.begins_with("--t="): apply_time(int(a.substr(4)))
	start_game("rampage", -1)
	auto_f = 0
	if "--army" in OS.get_cmdline_user_args():
		G.military.level = 4.0
		var mp: Vector3 = mon.global_position
		for k in 4: G.military._spawn("tank", mp + Vector3(-60 + k * 40, 0, -170))
		for k in 2: G.military._spawn("heli", mp + Vector3(-80 + k * 160, 0, -120))
		G.military._spawn("launcher", mp + Vector3(90, 0, -220))
		G.military._spawn("apc", mp + Vector3(-110, 0, -200))
		G.military._jet_run(mp)

func _auto_input() -> void:
	var f := auto_f
	if "--collapse" in OS.get_cmdline_user_args():
		cur = {"mv": Vector2.ZERO, "rs": Vector2.ZERO, "lt": false, "rt": false}
		if f == 2:
			var best = null
			for b in G.city.blds:
				if b.style == 0 and (best == null or b.ny > best.ny): best = b
			var c: Vector3 = best.pos + Vector3(best.ps.x * best.nx * 0.5, 0, best.ps.z * best.nz * 0.5)
			mon.global_position = c + Vector3(0, 0, 110)
			mon.yaw = PI
			cam_yaw = PI * 0.62
			cam_pitch = -0.12
			cam_dist = 420.0
			cam_target = mon.global_position + Vector3(0, 30, 0)
		if f == 30:
			var best = null
			for b in G.city.blds:
				if b.style == 0 and (best == null or b.ny > best.ny): best = b
			var c: Vector3 = best.pos + Vector3(best.ps.x * best.nx * 0.5, 20, best.ps.z * best.nz * 0.5)
			G.city.hit(c + Vector3(0, 0, 10), 26.0, 2.0, Vector3(0, 0, -1), 0, true)
		if f % 30 == 0: get_viewport().get_texture().get_image().save_jpg("/home/claude/gt/col_%03d.jpg" % f, 0.8)
		return
	if "--army" in OS.get_cmdline_user_args():
		cur = {"mv": Vector2.ZERO, "rs": Vector2.ZERO, "lt": false, "rt": false}
		if f == 60 or f == 150: cam_yaw = PI; cam_pitch = -0.35
		return
	if "--beamtest" in OS.get_cmdline_user_args():
		cur = {"mv": Vector2.ZERO, "rs": Vector2.ZERO, "lt": false, "rt": true}
		pass
		if f == 70: get_viewport().get_texture().get_image().save_jpg("/home/claude/gt/beam.jpg", 0.8)
		return
	cur = {"mv": Vector2(0.35 * sin(f * 0.004), -1.0), "rs": Vector2(0.15, 0.0), "lt": (f % 600) < 3, "rt": (f % 500) > 380}
	if f % 50 == 10: cur["x"] = true
	if f % 170 == 20: cur["y"] = true
	if f % 230 == 40: cur["a"] = true
	if f % 300 == 150: cur["lt"] = true


# ---------------------------------------------------------------- przygotowanie shaderów
# Edge na Xboxie gubi kontekst WebGL, gdy w jednej klatce kompiluje się dużo shaderów
# (potwór ze skórą, promień, wojsko, wybuchy). Kompilujemy je po kolei, po jednym na kilka klatek,
# rysując malutkie kopie tuż przed kamerą.
var _warm_busy := false
var _warm_overlay: CanvasLayer

func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame

func _show_prep(on: bool, txt: String = "") -> void:
	if on and _warm_overlay == null:
		_warm_overlay = CanvasLayer.new()
		_warm_overlay.layer = 120
		var bg := ColorRect.new()
		bg.color = Color(0.04, 0.03, 0.03, 0.92)
		bg.set_anchors_preset(Control.PRESET_FULL_RECT)
		_warm_overlay.add_child(bg)
		var lb := Label.new()
		lb.name = "L"
		lb.set_anchors_preset(Control.PRESET_FULL_RECT)
		lb.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		lb.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		lb.add_theme_font_size_override("font_size", 46)
		lb.add_theme_color_override("font_color", Color(1.0, 0.85, 0.35))
		_warm_overlay.add_child(lb)
		add_child(_warm_overlay)
	if _warm_overlay:
		if on: (_warm_overlay.get_node("L") as Label).text = txt
		else:
			_warm_overlay.queue_free()
			_warm_overlay = null

func warm_up(mt: String, blocking: bool) -> void:
	var done: Dictionary = G.get_meta("warmed") if G.has_meta("warmed") else {}
	if done.get(mt, false) or cam == null:
		return
	while _warm_busy:
		await get_tree().process_frame
	if done.get(mt, false):
		return
	_warm_busy = true
	if blocking: _show_prep(true, "Przygotowanie potwora…")
	var holder := Node3D.new()
	cam.add_child(holder)
	holder.position = Vector3(0, 0, -4)
	var steps: Array = []
	steps.append(func():
		var D: Dictionary = Monster.DEFS[mt]
		var m: Node3D = (load(D.model) as PackedScene).instantiate()
		holder.add_child(m)
		m.scale = Vector3.ONE * (0.05 / float(D.mh)))
	if not done.get("_common", false):
		steps.append(func():
			var b := MeshInstance3D.new()
			b.mesh = BoxMesh.new()
			var bm := ShaderMaterial.new()
			bm.shader = load("res://shaders/beam.gdshader")
			b.material_override = bm
			b.scale = Vector3.ONE * 0.02
			holder.add_child(b))
		steps.append(func():
			if G.military and G.military.tank_scene:
				var t: Node3D = G.military.tank_scene.instantiate()
				holder.add_child(t)
				t.scale = Vector3.ONE * 0.005)
		steps.append(func():
			if G.military:
				for k in ["heli_mesh", "jet_mesh", "apc_mesh", "launcher_mesh", "shell_mesh"]:
					var mm = G.military.get(k)
					if mm is Mesh:
						var mi := MeshInstance3D.new()
						mi.mesh = mm
						mi.scale = Vector3.ONE * 0.002
						holder.add_child(mi))
		steps.append(func():
			if G.fx: G.fx.explosion(cam.global_position - cam.global_basis.z * 4.0 - Vector3(0, 0.5, 0), 0.01, false))
		steps.append(func():
			if G.fx:
				var p := cam.global_position - cam.global_basis.z * 4.0
				G.fx.dust(p, 0.01); G.fx.sparks(p, 0.01); G.fx.glass(p, 0.01))
	var i := 0
	for st in steps:
		i += 1
		if blocking: _show_prep(true, "Przygotowanie potwora…  %d%%" % int(100.0 * i / steps.size()))
		st.call()
		await _frames(6)
	holder.queue_free()
	done[mt] = true
	done["_common"] = true
	G.set_meta("warmed", done)
	if blocking: _show_prep(false)
	_warm_busy = false
