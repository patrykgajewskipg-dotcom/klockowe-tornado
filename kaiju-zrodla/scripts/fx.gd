extends Node3D
## Efekty: pył, gruz, szkło, iskry, eksplozje, ogień, dym, rozbryzgi, liście.
## Wszystko z puli emiterów CPUParticles3D (bez tworzenia węzłów w trakcie gry).

var pools := {}
var idx := {}
var lights: Array = []
var light_i := 0
var fires: Array = []
var fire_i := 0
var q := 0             # jakość 0..2
var mult := 1.0        # mnożnik liczby cząsteczek
var tint := Color(1, 1, 1)
var mats: Array = []

func setup(quality: int) -> void:
	q = quality
	mult = [1.0, 0.7, 0.45][q]
	var smoke := load("res://assets/textures/smoke.png")
	var glow := load("res://assets/textures/glow.png")
	var flame := load("res://assets/textures/flame.png")
	var dust_m := _sprite_mat(smoke, false)
	var fire_m := _sprite_mat(flame, true)
	var glow_m := _sprite_mat(glow, true)
	var chunk_mesh := BoxMesh.new()
	chunk_mesh.size = Vector3.ONE
	var cm := StandardMaterial3D.new()
	cm.albedo_texture = load("res://assets/textures/concrete_a.png")
	cm.uv1_triplanar = true
	cm.uv1_scale = Vector3(0.3, 0.3, 0.3)
	cm.roughness = 0.95
	chunk_mesh.material = cm
	var glass_mesh := QuadMesh.new()
	glass_mesh.size = Vector2(1, 1)
	var gm := StandardMaterial3D.new()
	gm.albedo_color = Color(0.75, 0.88, 1.0, 0.85)
	gm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	gm.metallic = 0.9
	gm.roughness = 0.05
	gm.cull_mode = BaseMaterial3D.CULL_DISABLED
	glass_mesh.material = gm
	var leaf_mesh := QuadMesh.new()
	leaf_mesh.size = Vector2(1, 1)
	var lm := StandardMaterial3D.new()
	lm.albedo_color = Color(0.22, 0.4, 0.1)
	lm.cull_mode = BaseMaterial3D.CULL_DISABLED
	leaf_mesh.material = lm
	var n = [1.0, 0.75, 0.5][q]
	_pool("dust", int(26 * n), dust_m, _quad(), 14, 3.5)
	_pool("chunk", int(22 * n), null, chunk_mesh, 10, 4.0)
	_pool("glass", int(8 * n), null, glass_mesh, 30, 2.5)
	_pool("spark", int(10 * n), glow_m, _quad(), 24, 1.2)
	_pool("fireball", int(10 * n), fire_m, _quad(), 22, 1.6)
	_pool("smoke", int(14 * n), dust_m, _quad(), 14, 7.0)
	_pool("leaf", int(8 * n), null, leaf_mesh, 20, 3.0)
	_pool("splash", 6, dust_m, _quad(), 24, 2.0)
	_pool("flash", 6, glow_m, _quad(), 1, 0.25)
	for k in [4, 3, 0][q]:
		var l := OmniLight3D.new()
		l.omni_range = 160.0
		l.light_energy = 0.0
		l.shadow_enabled = false
		add_child(l)
		lights.append(l)
	for k in int([14, 9, 5][q]):
		var f := _make_fire(fire_m, dust_m)
		fires.append(f)

func _sprite_mat(tex: Texture2D, add: bool) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_texture = tex
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	if add: m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.vertex_color_use_as_albedo = true
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	m.billboard_keep_scale = true
	m.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	mats.append(m)
	return m

func _quad() -> QuadMesh:
	var qm := QuadMesh.new()
	qm.size = Vector2(1, 1)
	return qm

func _pool(name: String, count: int, mat: Material, mesh: Mesh, amount: int, life: float) -> void:
	var arr := []
	for k in maxi(2, count):
		var p := CPUParticles3D.new()
		p.emitting = false
		p.one_shot = true
		p.explosiveness = 0.92
		p.amount = maxi(2, int(amount * mult))
		p.lifetime = life
		p.local_coords = false
		p.mesh = mesh
		if mat != null: p.material_override = mat
		p.visibility_aabb = AABB(Vector3(-200, -50, -200), Vector3(400, 400, 400))
		add_child(p)
		arr.append(p)
	pools[name] = arr
	idx[name] = 0

func _next(name: String) -> CPUParticles3D:
	var arr: Array = pools[name]
	var i: int = idx[name]
	idx[name] = (i + 1) % arr.size()
	return arr[i]

func _grad(cols: Array) -> Gradient:
	var g := Gradient.new()
	var o := PackedFloat32Array()
	var c := PackedColorArray()
	for k in cols.size():
		o.append(float(k) / maxf(1, cols.size() - 1))
		c.append(cols[k])
	g.offsets = o
	g.colors = c
	return g

func _curve(pts: Array) -> Curve:
	var c := Curve.new()
	for pt in pts: c.add_point(Vector2(pt[0], pt[1]))
	return c

var _dust_grad: Gradient
var _smoke_grad: Gradient
var _fire_grad: Gradient
var _spark_grad: Gradient
var _grow: Curve
var _shrink: Curve

func _ready() -> void:
	_dust_grad = _grad([Color(0.62, 0.58, 0.52, 0.0), Color(0.6, 0.56, 0.5, 0.75), Color(0.55, 0.52, 0.48, 0.5), Color(0.5, 0.48, 0.45, 0.0)])
	_smoke_grad = _grad([Color(0.12, 0.11, 0.1, 0.0), Color(0.1, 0.09, 0.09, 0.8), Color(0.18, 0.17, 0.16, 0.5), Color(0.25, 0.24, 0.23, 0.0)])
	_fire_grad = _grad([Color(1.0, 0.95, 0.7, 1.0), Color(1.0, 0.55, 0.12, 0.95), Color(0.6, 0.15, 0.03, 0.5), Color(0.1, 0.05, 0.04, 0.0)])
	_spark_grad = _grad([Color(1, 0.9, 0.6, 1), Color(1, 0.5, 0.1, 1), Color(0.6, 0.1, 0.0, 0)])
	_grow = _curve([[0.0, 0.35], [0.3, 0.85], [1.0, 1.0]])
	_shrink = _curve([[0.0, 1.0], [1.0, 0.2]])

func _fire(p: CPUParticles3D, pos: Vector3) -> void:
	p.global_position = pos
	p.restart()
	p.emitting = true

# ------------------------------------------------------------------ efekty
func dust(pos: Vector3, s: float) -> void:
	var p := _next("dust")
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	p.emission_sphere_radius = s * 0.4
	p.direction = Vector3.UP
	p.spread = 70.0
	p.initial_velocity_min = s * 0.15
	p.initial_velocity_max = s * 0.45
	p.gravity = Vector3(0, -1.0, 0)
	p.damping_min = s * 0.08
	p.damping_max = s * 0.15
	p.scale_amount_min = s * 0.9
	p.scale_amount_max = s * 1.8
	p.scale_amount_curve = _grow
	p.color_ramp = _dust_grad
	p.color = tint
	p.angle_min = 0
	p.angle_max = 360
	p.lifetime = 3.5
	_fire(p, pos)

func dust_ring(base: Vector3, radius: float, height: float) -> void:
	for k in 3:
		var p := _next("dust")
		p.emission_shape = CPUParticles3D.EMISSION_SHAPE_RING
		p.emission_ring_axis = Vector3.UP
		p.emission_ring_radius = radius * (0.6 + k * 0.35)
		p.emission_ring_inner_radius = radius * 0.3
		p.emission_ring_height = 2.0 + k * height * 0.15
		p.direction = Vector3.UP
		p.spread = 85.0
		p.initial_velocity_min = 8.0
		p.initial_velocity_max = 18.0 + height * 0.1
		p.gravity = Vector3(0, -0.5, 0)
		p.damping_min = 2.0
		p.damping_max = 4.0
		var s := clampf(radius * 0.6 + height * 0.05, 12.0, 60.0)
		p.scale_amount_min = s
		p.scale_amount_max = s * 2.0
		p.scale_amount_curve = _grow
		p.color_ramp = _dust_grad
		p.color = tint
		p.lifetime = 6.0
		_fire(p, base + Vector3(0, 4 + k * 6, 0))

func chunks(pos: Vector3, piece: Vector3, vel: Vector3, style: int) -> void:
	var p := _next("chunk")
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
	p.emission_box_extents = piece * 0.4
	p.direction = vel.normalized() if vel.length() > 0.1 else Vector3.UP
	p.spread = 55.0
	p.initial_velocity_min = vel.length() * 0.4
	p.initial_velocity_max = vel.length() * 1.1 + 6.0
	p.gravity = Vector3(0, -30, 0)
	p.angular_velocity_min = -300
	p.angular_velocity_max = 300
	p.particle_flag_rotate_y = true
	var s := clampf((piece.x + piece.y + piece.z) / 3.0, 2.0, 14.0)
	p.scale_amount_min = s * 0.08
	p.scale_amount_max = s * 0.3
	p.scale_amount_curve = null
	p.color = Color(1, 1, 1)
	p.lifetime = 3.2
	_fire(p, pos)

func glass(pos: Vector3, s: float) -> void:
	var p := _next("glass")
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	p.emission_sphere_radius = s * 0.6
	p.direction = Vector3.UP
	p.spread = 180.0
	p.initial_velocity_min = 6.0
	p.initial_velocity_max = 22.0
	p.gravity = Vector3(0, -25, 0)
	p.angular_velocity_min = -720
	p.angular_velocity_max = 720
	p.scale_amount_min = 0.5
	p.scale_amount_max = 1.6
	p.lifetime = 2.5
	_fire(p, pos)

func sparks(pos: Vector3, k: float) -> void:
	var p := _next("spark")
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	p.emission_sphere_radius = 1.5
	p.direction = Vector3.UP
	p.spread = 120.0
	p.initial_velocity_min = 10.0 * k
	p.initial_velocity_max = 35.0 * k
	p.gravity = Vector3(0, -30, 0)
	p.scale_amount_min = 0.8
	p.scale_amount_max = 2.0
	p.scale_amount_curve = _shrink
	p.color_ramp = _spark_grad
	p.lifetime = 1.2
	_fire(p, pos)

func leaves(pos: Vector3) -> void:
	var p := _next("leaf")
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	p.emission_sphere_radius = 4.0
	p.direction = Vector3.UP
	p.spread = 180.0
	p.initial_velocity_min = 3.0
	p.initial_velocity_max = 10.0
	p.gravity = Vector3(0, -4, 0)
	p.angular_velocity_min = -360
	p.angular_velocity_max = 360
	p.scale_amount_min = 0.6
	p.scale_amount_max = 1.4
	p.lifetime = 3.0
	_fire(p, pos)

func splash(pos: Vector3, s: float) -> void:
	var p := _next("splash")
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_RING
	p.emission_ring_axis = Vector3.UP
	p.emission_ring_radius = s
	p.emission_ring_inner_radius = s * 0.5
	p.emission_ring_height = 1.0
	p.direction = Vector3.UP
	p.spread = 25.0
	p.initial_velocity_min = 12.0
	p.initial_velocity_max = 30.0
	p.gravity = Vector3(0, -30, 0)
	p.scale_amount_min = s * 0.3
	p.scale_amount_max = s * 0.7
	p.scale_amount_curve = _grow
	p.color_ramp = _grad([Color(0.9, 0.95, 1, 0.0), Color(0.85, 0.92, 1, 0.8), Color(0.8, 0.9, 1, 0.0)])
	p.color = tint
	p.lifetime = 2.0
	_fire(p, pos)

## Eksplozja: kula ognia, dym, iskry, błysk światła, gruz
func explosion(pos: Vector3, s: float, sound: bool = true) -> void:
	var p := _next("fireball")
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	p.emission_sphere_radius = s * 0.3
	p.direction = Vector3.UP
	p.spread = 180.0
	p.initial_velocity_min = s * 0.3
	p.initial_velocity_max = s * 1.2
	p.gravity = Vector3(0, 6, 0)
	p.damping_min = s * 0.4
	p.damping_max = s * 0.8
	p.scale_amount_min = s * 0.8
	p.scale_amount_max = s * 1.6
	p.scale_amount_curve = _grow
	p.color_ramp = _fire_grad
	p.angle_min = 0
	p.angle_max = 360
	p.lifetime = 1.6
	_fire(p, pos)
	var sm := _next("smoke")
	sm.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	sm.emission_sphere_radius = s * 0.4
	sm.direction = Vector3.UP
	sm.spread = 40.0
	sm.initial_velocity_min = s * 0.2
	sm.initial_velocity_max = s * 0.6
	sm.gravity = Vector3(0, 3, 0)
	sm.damping_min = 1.0
	sm.damping_max = 2.0
	sm.scale_amount_min = s * 1.2
	sm.scale_amount_max = s * 2.4
	sm.scale_amount_curve = _grow
	sm.color_ramp = _smoke_grad
	sm.color = tint
	sm.lifetime = 7.0
	sm.explosiveness = 0.5
	_fire(sm, pos + Vector3(0, s * 0.3, 0))
	sparks(pos, clampf(s / 10.0, 0.6, 2.5))
	var fl := _next("flash")
	fl.emission_shape = CPUParticles3D.EMISSION_SHAPE_POINT
	fl.amount = 1
	fl.initial_velocity_min = 0
	fl.initial_velocity_max = 0
	fl.gravity = Vector3.ZERO
	fl.scale_amount_min = s * 5.0
	fl.scale_amount_max = s * 5.0
	fl.scale_amount_curve = _shrink
	fl.color = Color(1.0, 0.75, 0.4, 0.9)
	fl.color_ramp = null
	fl.lifetime = 0.25
	_fire(fl, pos)
	if lights.size() > 0:
		var l: OmniLight3D = lights[light_i]
		light_i = (light_i + 1) % lights.size()
		l.global_position = pos + Vector3(0, s * 0.5, 0)
		l.light_color = Color(1.0, 0.6, 0.25)
		l.omni_range = s * 9.0
		l.light_energy = 6.0
		l.set_meta("t", 0.6)
	if sound: G.audio.play3d("explosion" if s > 14 else "boom_small", pos, clampf(s * 0.3 - 3, -6, 6))

func _make_fire(fire_m: Material, dust_m: Material) -> Dictionary:
	var fl := CPUParticles3D.new()
	fl.amount = int(18 * mult) + 4
	fl.lifetime = 1.4
	fl.local_coords = false
	fl.mesh = _quad()
	fl.material_override = fire_m
	fl.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	fl.direction = Vector3.UP
	fl.spread = 15.0
	fl.gravity = Vector3(0, 10, 0)
	fl.scale_amount_curve = _shrink
	fl.color_ramp = _fire_grad
	fl.emitting = false
	fl.visibility_aabb = AABB(Vector3(-100, -20, -100), Vector3(200, 200, 200))
	add_child(fl)
	var sm := CPUParticles3D.new()
	sm.amount = int(14 * mult) + 4
	sm.lifetime = 8.0
	sm.local_coords = false
	sm.mesh = _quad()
	sm.material_override = dust_m
	sm.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	sm.direction = Vector3(0.3, 1, 0.1)
	sm.spread = 12.0
	sm.gravity = Vector3(1.5, 4, 0.5)
	sm.scale_amount_curve = _grow
	sm.color_ramp = _smoke_grad
	sm.emitting = false
	sm.visibility_aabb = AABB(Vector3(-200, -20, -200), Vector3(400, 500, 400))
	add_child(sm)
	return {"fl": fl, "sm": sm, "t": 0.0}

## Pożar trwający kilka–kilkanaście sekund (płonące budynki, wraki)
func fire(pos: Vector3, s: float, dur: float) -> void:
	if fires.is_empty(): return
	var f: Dictionary = fires[fire_i]
	fire_i = (fire_i + 1) % fires.size()
	var fl: CPUParticles3D = f.fl
	var sm: CPUParticles3D = f.sm
	fl.global_position = pos
	sm.global_position = pos + Vector3(0, s, 0)
	fl.emission_sphere_radius = s * 0.6
	fl.initial_velocity_min = s * 0.3
	fl.initial_velocity_max = s * 0.8
	fl.scale_amount_min = s * 0.6
	fl.scale_amount_max = s * 1.3
	sm.emission_sphere_radius = s * 0.5
	sm.initial_velocity_min = s * 0.4
	sm.initial_velocity_max = s * 0.9
	sm.scale_amount_min = s * 1.0
	sm.scale_amount_max = s * 2.5
	sm.color = tint
	fl.emitting = true
	sm.emitting = true
	f.t = dur

var _thr_t := 0.0
## Ogień dopalaczy mecha w locie
func thruster(pos: Vector3) -> void:
	_thr_t -= get_process_delta_time()
	if _thr_t > 0.0: return
	_thr_t = 0.08
	var p := _next("fireball")
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	p.emission_sphere_radius = 3.0
	p.direction = Vector3.DOWN
	p.spread = 15.0
	p.initial_velocity_min = 30.0
	p.initial_velocity_max = 60.0
	p.gravity = Vector3.ZERO
	p.damping_min = 0.0
	p.damping_max = 0.0
	p.scale_amount_min = 4.0
	p.scale_amount_max = 8.0
	p.scale_amount_curve = _shrink
	p.color_ramp = _fire_grad
	p.lifetime = 0.6
	_fire(p, pos)

var _chg_t := 0.0
## Ładowanie promienia przy głowie
func charge(pos: Vector3, col: Color) -> void:
	_chg_t -= get_process_delta_time()
	if _chg_t > 0.0: return
	_chg_t = 0.1
	var p := _next("spark")
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	p.emission_sphere_radius = 14.0
	p.direction = Vector3.UP
	p.spread = 180.0
	p.initial_velocity_min = -30.0
	p.initial_velocity_max = -15.0
	p.gravity = Vector3.ZERO
	p.scale_amount_min = 1.5
	p.scale_amount_max = 3.0
	p.scale_amount_curve = _shrink
	p.color_ramp = null
	p.color = col
	p.lifetime = 0.5
	_fire(p, pos)

func set_tint(c: Color) -> void:
	tint = c

func _process(dt: float) -> void:
	for l in lights:
		if l.light_energy > 0.0:
			var t: float = l.get_meta("t", 0.0) - dt
			l.set_meta("t", t)
			l.light_energy = maxf(0.0, t / 0.6 * 6.0)
	for f in fires:
		if f.t > 0.0:
			f.t -= dt
			if f.t <= 0.0:
				f.fl.emitting = false
				f.sm.emitting = false
