extends Node



const CityBuilder: = preload ("res://scripts/city_builder.gd")
const Pigeon: = preload ("res://scripts/pigeon.gd")
const PoopSystem: = preload ("res://scripts/poop_system.gd")
const Npc: = preload ("res://scripts/npc.gd")
const Car: = preload ("res://scripts/car.gd")
const Hud: = preload ("res://scripts/hud.gd")
const Benchmark: = preload ("res://scripts/benchmark.gd")
const PlayerInput: = preload ("res://scripts/player_input.gd")
const FollowCam: = preload ("res://scripts/follow_cam.gd")
const Sfx: = preload ("res://scripts/sfx.gd")
const Menu: = preload ("res://scripts/menu.gd")
const CafeTable: = preload ("res://scripts/cafe_table.gd")
const BlobShadows: = preload ("res://scripts/blob_shadows.gd")

enum Split { VERTICAL, HORIZONTAL, SINGLE }

const STRESS_LEVELS: = [
	{ "name": "SPOKOJNY", "props": 40, "npcs": 45, "cars": 10, "ragdolls": 6 },
	{ "name": "NORMALNY", "props": 80, "npcs": 80, "cars": 18, "ragdolls": 8 },
	{ "name": "TŁOCZNY", "props": 140, "npcs": 120, "cars": 26, "ragdolls": 10 },
	{ "name": "EKSTREMALNY", "props": 220, "npcs": 170, "cars": 36, "ragdolls": 14 },
]
const QUALITY: = [
	{ "name": "NISKA", "scale": 0.7, "shadows": false, "msaa": Viewport.MSAA_DISABLED },
	{ "name": "ŚREDNIA", "scale": 0.85, "shadows": true, "msaa": Viewport.MSAA_DISABLED },
	{ "name": "WYSOKA", "scale": 1.0, "shadows": true, "msaa": Viewport.MSAA_2X },
]

var split_mode: = Split.SINGLE
var quality: = 0
var stress: = 1

var containers: Array[SubViewportContainer] = []
var viewports: Array[SubViewport] = []
var cams: Array = []
var pigeons: Array = []
var inputs: Array = []
var npcs: Array = []
var cars: Array = []
var props: Array = []
var world_root: Node3D
var city
var poop
var hud
var bench
var sfx
var sun: DirectionalLight3D
var space: PhysicsDirectSpaceState3D
var active_ragdolls: = 0
var chains: = 0
var rng: = RandomNumberGenerator.new()
var _started: = false
var _run_t: = 0.0
var menu
var env: Environment
var sky_ref: Sky
var _notice_t: = 0.0
var _popups: Array[Label3D] = []
var _popup_i: = 0
var _prop_meshes: = []
var _prop_shapes: = []
var _prop_mats: = []
var walkers: Array = []
var static_npcs: Array = []
var tables: Array = []
var _alarm_cd: = 0.0
var settings: = { "quality": 0, "res": 1.0, "dpr": 1.0, "density": 1, "invert": false, "aim": true, "fps": true, "diag": false }


func _ready() -> void:
	rng.seed = 12345
	seed(12345)
	_load_settings()
	stress = int(settings.density)
	sfx = Sfx.new()
	add_child(sfx)
	_build_screens()
	world_root = Node3D.new()
	world_root.name = "World"
	viewports[0].add_child(world_root)
	_build_environment()
	city = CityBuilder.new()
	world_root.add_child(city)
	city.build(rng)
	space = world_root.get_world_3d().direct_space_state
	poop = PoopSystem.new()
	poop.main = self
	world_root.add_child(poop)
	_build_popups()
	_prepare_props()
	for i in 2:
		var inp = PlayerInput.new(i)
		inputs.append(inp)
		var p = Pigeon.new()
		p.player_index = i
		p.main = self
		p.input = inp
		p.poop_system = poop
		p.color = Color(0.55, 0.58, 0.66) if i == 0 else Color(0.78, 0.72, 0.62)
		world_root.add_child(p)
		p.global_position = city.block_center(2, 3) + Vector3(-4.0 + i * 2.0, 0.1, -(city.B * 0.5 - 1.2))
		p.yaw = PI * 0.5
		pigeons.append(p)
		var cam = FollowCam.new()
		cam.target = p
		cam.input = inp
		viewports[i].add_child(cam)
		cam.current = true
		cam.cull_mask = 1048575 & ~(1 << (11 - i))
		p.cam = cam
		cams.append(cam)
	_spawn_static_life()
	var blobs = BlobShadows.new()
	blobs.main = self
	world_root.add_child(blobs)
	hud = Hud.new()
	hud.main = self
	add_child(hud)
	hud.show_diag = bool(settings.diag)
	bench = Benchmark.new()
	bench.main = self
	add_child(bench)
	set_stress(stress)
	set_quality(quality)
	set_split(split_mode)
	get_viewport().size_changed.connect(_layout)
	hud.visible = false
	if OS.has_environment("POC_SELFTEST") or OS.has_environment("POC_BENCH"):
		start_game(int(OS.get_environment("POC_SPLIT")) if OS.has_environment("POC_SPLIT") else 0, 1)
	else:
		menu = Menu.new()
		menu.main = self
		menu.process_mode = Node.PROCESS_MODE_ALWAYS
		add_child(menu)
	if OS.has_environment("POC_SELFTEST"):
		_selftest()
	if OS.has_environment("POC_BENCH"):
		bench.start()


var _st_ragdolls: = 0
var _st_crashes: = 0


func _selftest() -> void:

	for p in pigeons:
		p.autopilot = true
	set_stress(int(OS.get_environment("POC_SELFTEST")))
	print("[ST] miasto: budynki=%d wierzcholki=%d odpadajace=%d kawiarnie=%d lawki=%d przystanki=%d npc=%d (statyczni %d) auta=%d" % [
		city.building_count, city.vertex_total, city.detachable_count(), city.cafe_spots.size(), city.bench_spots.size(),
		city.stop_spots.size(), npcs.size(), static_npcs.size(), cars.size()])
	get_tree().create_timer(3.0).timeout.connect(func ():
		var n: = 0
		for c in city._det_body.get_children():
			if n < 4 and city.detach(c, Vector3(0, 2, 1), pigeons[0]):
				n += 1
		city.break_window(Vector3(0, 10, 0), Vector3(1, 0, 0), pigeons[0])
		tables[0].on_poop_hit(tables[0].global_position + Vector3(0, 0.8, 0), Vector3(0, -5, 0), 1.0, pigeons[1], false)
		parked_alarm(Vector3.ZERO, pigeons[0])
		print("[ST] zniszczenia: oderwane=%d szyby=%d stolik_przewrocony=%s" % [n, city.broken_windows, tables[0].flipped]))
	var t: = Timer.new()
	t.wait_time = 2.0
	t.autostart = true
	add_child(t)
	t.timeout.connect(func ():
		trigger_storm()
		var crashed: = 0
		for c in cars:
			if c.is_crashed():
				crashed += 1
		var downs: = 0
		for n in npcs:
			if n.state == Npc.S.DOWN or n.state == Npc.S.FAKE_DOWN:
				downs += 1
		print("[ST] cpu_proc=%.2fms cpu_phys=%.2fms | t=%.0f fps=%d hits=%d proj=%d ground=%d ragdolls=%d npc_down=%d cars_crashed=%d chains=%d score=%d/%d p0=%s y=%.1f p1=%s y=%.1f bodies=%d" % [
			Performance.get_monitor(Performance.TIME_PROCESS) * 1000.0, Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS) * 1000.0,
			Time.get_ticks_msec() / 1000.0, Engine.get_frames_per_second(), poop.hits, poop.proj.size(), poop.ground_count(),
			active_ragdolls, downs, crashed, chains, pigeons[0].score, pigeons[1].score,
			pigeons[0].state_name(), pigeons[0].global_position.y, pigeons[1].state_name(), pigeons[1].global_position.y,
			awake_bodies()]))


func _build_screens() -> void:
	for i in 2:
		var c: = SubViewportContainer.new()
		c.stretch = true
		var v: = SubViewport.new()
		v.handle_input_locally = false
		v.positional_shadow_atlas_size = 0
		v.audio_listener_enable_3d = false
		c.add_child(v)
		add_child(c)
		containers.append(c)
		viewports.append(v)


func _layout() -> void:
	var s: = get_viewport().get_visible_rect().size
	match split_mode:
		Split.VERTICAL:
			containers[0].position = Vector2.ZERO
			containers[0].size = Vector2(floorf(s.x * 0.5) - 2, s.y)
			containers[1].position = Vector2(floorf(s.x * 0.5) + 2, 0)
			containers[1].size = Vector2(s.x - floorf(s.x * 0.5) - 2, s.y)
		Split.HORIZONTAL:
			containers[0].position = Vector2.ZERO
			containers[0].size = Vector2(s.x, floorf(s.y * 0.5) - 2)
			containers[1].position = Vector2(0, floorf(s.y * 0.5) + 2)
			containers[1].size = Vector2(s.x, s.y - floorf(s.y * 0.5) - 2)
		Split.SINGLE:
			containers[0].position = Vector2.ZERO
			containers[0].size = s
	containers[0].visible = _started
	containers[1].visible = _started and split_mode != Split.SINGLE
	viewports[0].render_target_update_mode = SubViewport.UPDATE_ALWAYS if _started else SubViewport.UPDATE_DISABLED
	viewports[1].render_target_update_mode = SubViewport.UPDATE_ALWAYS if containers[1].visible else SubViewport.UPDATE_DISABLED
	if cams.size() == 2:

		for c in cams:
			c.fov = 80.0 if split_mode == Split.VERTICAL else 72.0


func _build_environment() -> void:
	var we: = WorldEnvironment.new()
	var env: = Environment.new()
	var sky: = Sky.new()
	var sm: = ProceduralSkyMaterial.new()
	sm.sky_top_color = Color(0.36, 0.53, 0.78)
	sm.sky_horizon_color = Color(0.78, 0.82, 0.86)
	sm.ground_horizon_color = Color(0.55, 0.56, 0.58)
	sm.sun_angle_max = 20.0
	sm.sky_curve = 0.12
	sky.sky_material = sm
	sky.radiance_size = Sky.RADIANCE_SIZE_32
	sky_ref = sky
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	self.env = env
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_energy = 1.05
	env.ambient_light_color = Color(0.62, 0.62, 0.64)
	env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY

	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 1.05
	env.tonemap_white = 6.0
	env.glow_enabled = true
	env.glow_intensity = 0.35
	env.glow_bloom = 0.04
	env.glow_hdr_threshold = 0.95
	env.adjustment_enabled = true
	env.adjustment_contrast = 1.06
	env.adjustment_saturation = 1.04
	env.fog_enabled = true
	env.fog_light_color = Color(0.76, 0.79, 0.84)
	env.fog_density = 0.0032
	env.fog_aerial_perspective = 0.5
	env.fog_sky_affect = 0.3
	we.environment = env
	world_root.add_child(we)
	sun = DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-52, -38, 0)
	sun.light_energy = 1.7
	sun.light_color = Color(1.0, 0.93, 0.82)
	sun.shadow_bias = 0.05
	sun.shadow_blur = 1.5
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun.directional_shadow_max_distance = 110.0
	world_root.add_child(sun)


func _build_popups() -> void:
	for i in 16:
		var l: = Label3D.new()
		l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		l.font_size = 64
		l.outline_size = 12
		l.pixel_size = 0.01
		l.no_depth_test = true
		l.visible = false
		world_root.add_child(l)
		_popups.append(l)


func popup(pos: Vector3, text: String, col: Color) -> void:
	var l: = _popups[_popup_i]
	_popup_i = (_popup_i + 1) % _popups.size()
	l.text = text
	l.modulate = col
	l.global_position = pos
	l.visible = true
	l.set_meta("t", 1.4)


func _process(delta: float) -> void:
	space = world_root.get_world_3d().direct_space_state
	var pads: = Input.get_connected_joypads()
	inputs[0].device = pads[0] if pads.size() > 0 else -1
	inputs[1].device = pads[1] if pads.size() > 1 else -1
	for i in 2:
		inputs[i].update()
		if inputs[i].take("auto"):
			pigeons[i].autopilot = not pigeons[i].autopilot
	for inp in inputs:
		if not _started:
			break
		if inp.take("split"):
			set_split((split_mode + 1) % 3)
		if inp.take("stress_up"):
			set_stress(mini(stress + 1, STRESS_LEVELS.size() - 1))
		if inp.take("stress_down"):
			set_stress(maxi(stress - 1, 0))
		if inp.take("q_up"):
			set_quality(mini(quality + 1, QUALITY.size() - 1))
		if inp.take("q_down"):
			set_quality(maxi(quality - 1, 0))
		if inp.take("pause") and menu:
			if bench.running:
				bench.stop()
			else:
				menu.open_pause()
		if inp.take("help"):
			hud.show_diag = not hud.show_diag
	if _started and menu and _run_t < 20.0:
		_run_t += delta
		if _run_t >= 20.0:
			menu.mark_ok()
	for l in _popups:
		if l.visible:
			var t: float = l.get_meta("t") - delta
			l.set_meta("t", t)
			l.global_position.y += delta * 1.2
			if t <= 0.0:
				l.visible = false
	if OS.has_environment("POC_CAM"):
		var v: = OS.get_environment("POC_CAM").split_floats(",")
		cams[0].target = null
		cams[0].global_position = Vector3(v[0], v[1], v[2])
		cams[0].look_at(Vector3(v[3], v[4], v[5]), Vector3.UP)
	if OS.has_environment("POC_SHOT") and Engine.get_process_frames() == int(OS.get_environment("POC_SHOT_FRAME")):
		get_viewport().get_texture().get_image().save_png(OS.get_environment("POC_SHOT"))
		print("[ST] screenshot saved")
	_alarm_cd -= delta
	_notice_t -= delta
	if _notice_t <= 0.0:
		_notice_t = 0.5
		_npc_notice()


func _input(event: InputEvent) -> void:

	if (event is InputEventMouseButton or event is InputEventKey) and event.is_pressed():
		if OS.has_feature("web") and DisplayServer.window_get_mode() != DisplayServer.WINDOW_MODE_FULLSCREEN:
			DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_FULLSCREEN)


func stop_game() -> void:

	if bench.running:
		bench.stop()
	_started = false
	hud.visible = false
	_layout()


func start_game(split: int, q: int) -> void:
	if _started:
		return
	_started = true
	hud.hide_start()
	hud.visible = true
	set_quality(q)
	set_split(split)
	sfx.play("coo", 1.0, -4.0)


func set_split(m: int) -> void:
	split_mode = m
	_layout()


func set_quality(q: int) -> void:
	quality = q
	var d = QUALITY[q]
	for v in viewports:
		v.scaling_3d_mode = Viewport.SCALING_3D_MODE_BILINEAR
		v.scaling_3d_scale = d.scale * float(settings.res)
		v.msaa_3d = d.msaa
	sun.shadow_enabled = d.shadows
	env.glow_enabled = q > 0
	env.adjustment_enabled = true
	city.set_interiors(q > 0 or float(settings.res) >= 1.0)

	env.background_mode = Environment.BG_SKY if q > 0 else Environment.BG_COLOR
	env.background_color = Color(0.55, 0.68, 0.85)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY if q > 0 else Environment.REFLECTION_SOURCE_DISABLED

	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS if q == 2 else DirectionalLight3D.SHADOW_ORTHOGONAL
	sun.directional_shadow_max_distance = 110.0 if q == 2 else 70.0


func set_stress(s: int) -> void:
	stress = s
	var d = STRESS_LEVELS[s]
	while walkers.size() < d.npcs:
		var n = Npc.new()
		n.setup(self, _npc_kind(), Vector2i(rng.randi() % city.N, rng.randi() % city.N), rng.randi() % 4)
		world_root.add_child(n)
		walkers.append(n)
		npcs.append(n)
	while walkers.size() > d.npcs:
		var n = walkers.pop_back()
		npcs.erase(n)
		if n.state == Npc.S.DOWN:
			active_ragdolls = maxi(0, active_ragdolls - 1)
		n.queue_free()
	while cars.size() < d.cars:
		var c = Car.new()
		var k: = cars.size()
		c.setup(self, Vector2i(k % city.N, (k / city.N * 2 + k) % city.N), fmod(k * 37.0, 160.0))
		world_root.add_child(c)
		cars.append(c)
	while cars.size() > d.cars:
		cars.pop_back().queue_free()
	while props.size() < d.props:
		_spawn_prop()
	while props.size() > d.props:
		props.pop_back().queue_free()


func _spawn_static_life() -> void:

	var n_cafe: = 0
	for spot in city.cafe_spots:
		if n_cafe >= 18:
			break
		n_cafe += 1
		var t = CafeTable.new()
		t.main = self
		world_root.add_child(t)
		t.global_position = spot.pos
		tables.append(t)
		var fwd: = Vector3(sin(spot.yaw), 0, cos(spot.yaw))
		var side: = Vector3(cos(spot.yaw), 0, -sin(spot.yaw))
		for k in rng.randi_range(1, 2):
			var sgn: = -1.0 if k == 0 else 1.0
			var pos: Vector3 = spot.pos + side * sgn * 0.85
			var n = Npc.new()
			n.setup_static(self, _npc_kind(), pos, atan2(-side.x * sgn, -side.z * sgn) + PI, true)
			world_root.add_child(n)
			static_npcs.append(n)
			npcs.append(n)
			t.patrons.append(n)
	for spot in city.bench_spots:
		if rng.randf() < 0.35:
			var n = Npc.new()
			n.setup_static(self, Npc.Kind.GRANNY if rng.randf() < 0.4 else _npc_kind(), spot.pos, spot.yaw, true)
			world_root.add_child(n)
			static_npcs.append(n)
			npcs.append(n)
	for spot in city.stop_spots:
		for k in rng.randi_range(1, 3):
			var n = Npc.new()
			var side: = Vector3(cos(spot.yaw), 0, -sin(spot.yaw))
			n.setup_static(self, _npc_kind(), spot.pos + side * rng.randf_range(-1.5, 1.5), spot.yaw, false)
			world_root.add_child(n)
			static_npcs.append(n)
			npcs.append(n)


func parked_alarm(pos: Vector3, owner) -> void:
	if _alarm_cd > 0.0:
		return
	_alarm_cd = 1.5
	sfx.play("alarm", 1.0, -8.0)
	popup(pos + Vector3(0, 1.8, 0), "ALARM! UIUIUI!", Color(1, 0.3, 0.3))
	add_score(owner, 10, "alarm")
	social_reaction(pos, null)




func _load_settings() -> void:
	if not OS.has_feature("web"):
		return
	var r = JavaScriptBridge.eval("(function(){try{return localStorage.getItem('pigeon_settings')||''}catch(e){return ''}})()", true)
	var txt: = str(r) if r != null else ""
	if txt == "":
		return
	var d = JSON.parse_string(txt)
	if d is Dictionary:
		for k in d.keys():
			if settings.has(k):
				settings[k] = d[k]
	_apply_dpr()


func save_settings() -> void:
	if OS.has_feature("web"):
		var b64: = Marshalls.utf8_to_base64(JSON.stringify(settings))
		JavaScriptBridge.eval("(function(){try{localStorage.setItem('pigeon_settings',atob('%s'))}catch(e){}})()" % b64, true)


func apply_settings() -> void:
	save_settings()
	_apply_dpr()
	set_quality(int(settings.quality))
	set_stress(int(settings.density))
	hud.show_diag = bool(settings.diag)


func _apply_dpr() -> void:

	if OS.has_feature("web"):
		JavaScriptBridge.eval("window.__dprCap=%s;window.dispatchEvent(new Event('resize'));" % str(settings.dpr), true)


func _npc_kind() -> int:
	var r: = rng.randf()
	if r < 0.14:
		return Npc.Kind.BUSINESS
	if r < 0.26:
		return Npc.Kind.GRANNY
	if r < 0.38:
		return Npc.Kind.KID
	if r < 0.46:
		return Npc.Kind.JOGGER
	if r < 0.55:
		return Npc.Kind.TOURIST
	return Npc.Kind.NORMAL


func _prepare_props() -> void:
	var crate: = BoxMesh.new()
	crate.size = Vector3(0.8, 0.8, 0.8)
	var crate_s: = BoxShape3D.new()
	crate_s.size = crate.size
	var bin: = CylinderMesh.new()
	bin.top_radius = 0.32
	bin.bottom_radius = 0.28
	bin.height = 0.9
	bin.radial_segments = 10
	var bin_s: = CylinderShape3D.new()
	bin_s.radius = 0.32
	bin_s.height = 0.9
	var cone: = CylinderMesh.new()
	cone.top_radius = 0.03
	cone.bottom_radius = 0.22
	cone.height = 0.6
	cone.radial_segments = 8
	var cone_s: = CylinderShape3D.new()
	cone_s.radius = 0.18
	cone_s.height = 0.6
	_prop_meshes = [crate, bin, cone]
	_prop_shapes = [crate_s, bin_s, cone_s]
	var c1: = StandardMaterial3D.new()
	c1.albedo_color = Color(0.6, 0.42, 0.22)
	var c2: = StandardMaterial3D.new()
	c2.albedo_color = Color(0.2, 0.45, 0.25)
	c2.metallic = 0.3
	c2.roughness = 0.5
	var c3: = StandardMaterial3D.new()
	c3.albedo_color = Color(1.0, 0.45, 0.05)
	_prop_mats = [c1, c2, c3]


func _spawn_prop() -> void:
	var k: = rng.randi() % 3
	var rb: = RigidBody3D.new()
	rb.mass = [15.0, 10.0, 2.0] [k]
	rb.collision_layer = 2
	rb.collision_mask = 1 | 2 | 8 | 32
	var cs: = CollisionShape3D.new()
	cs.shape = _prop_shapes[k]
	rb.add_child(cs)
	var mi: = MeshInstance3D.new()
	mi.mesh = _prop_meshes[k]
	mi.material_override = _prop_mats[k]
	mi.visibility_range_end = 60.0
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	rb.add_child(mi)
	world_root.add_child(rb)
	var p: Vector3 = city.sidewalk_point(rng)
	rb.global_position = p + Vector3(0, 0.5, 0)
	rb.rotation.y = rng.randf() * TAU
	rb.sleeping = true
	props.append(rb)




func awake_bodies() -> int:

	var n: = 0
	for p in props:
		if not p.sleeping:
			n += 1
	for c in cars:
		if c.is_crashed():
			n += 1
	for t in tables:
		if not t.freeze and not t.sleeping:
			n += 1
	return n + active_ragdolls * 7


func ragdoll_budget() -> int:
	return STRESS_LEVELS[stress].ragdolls


func can_spawn_ragdoll() -> bool:
	return active_ragdolls < ragdoll_budget()


func ragdoll_started(_rd) -> void:
	active_ragdolls += 1


func ragdoll_ended() -> void:
	active_ragdolls = maxi(0, active_ragdolls - 1)


func add_score(owner, pts: int, _what: String) -> void:
	if owner != null and owner.has_method("state_name"):
		owner.score += pts


func chain_event(why: String) -> void:
	chains += 1
	sfx.play("score", 1.2, -10.0)
	if why == "karambol":
		for p in pigeons:
			p.score += 50


func on_poop_impact(_owner, _col, pos: Vector3, big: bool) -> void:
	sfx.play("bomb" if big else "splat", 1.0, -6.0 if big else -12.0)
	if big:
		popup(pos + Vector3(0, 1.5, 0), "BOMBA!", Color(1, 0.6, 0.2))


func social_reaction(pos: Vector3, src) -> void:

	for n in npcs:
		if n != src and n.global_position.distance_squared_to(pos) < 100.0:
			n.react_social(pos)


func _npc_notice() -> void:

	for p in pigeons:
		if p.is_flying():
			continue
		for n in npcs:
			if n.memory_pigeon == p and n.global_position.distance_squared_to(p.global_position) < 81.0:
				n.notice_pigeon(p)


func trigger_storm() -> void:

	if npcs.is_empty():
		return
	var n = npcs[rng.randi() % npcs.size()]
	poop.spawn(n.global_position + Vector3(0, 12, 0), Vector3(0, -5, 0), 2.6, pigeons[rng.randi() % 2], 1)
	if not cars.is_empty() and rng.randf() < 0.5:
		var c = cars[rng.randi() % cars.size()]
		var lead: Vector3 = -c.global_basis.z * (c.cur_speed * 0.95 + 0.9)
		poop.spawn(c.global_position + Vector3(0, 11, 0) + lead, Vector3.ZERO, 2.0, pigeons[0], 1)
