extends AnimatableBody3D




enum S { WALK, PANIC, WATCH, CHASE, DOWN, FAKE_DOWN, SIT, WAIT }
enum Kind { NORMAL, BUSINESS, GRANNY, KID, JOGGER, TOURIST }

const KIND_NAMES: = ["PRZECHODZIEŃ", "BIZNESMEN", "BABCIA", "DZIECKO", "BIEGACZ", "TURYSTA"]
const Ragdoll: = preload ("res://scripts/ragdoll.gd")
const MU: = preload ("res://scripts/mesh_util.gd")

const SKINS: = [Color(0.96, 0.8, 0.67), Color(0.9, 0.72, 0.58), Color(0.78, 0.58, 0.42), Color(0.6, 0.42, 0.3), Color(0.42, 0.29, 0.2)]
const HAIRS: = [Color(0.1, 0.08, 0.06), Color(0.3, 0.2, 0.12), Color(0.55, 0.38, 0.2), Color(0.85, 0.7, 0.4), Color(0.6, 0.25, 0.12), Color(0.5, 0.5, 0.5)]
const SHIRTS: = [Color(0.2, 0.3, 0.6), Color(0.65, 0.15, 0.15), Color(0.25, 0.5, 0.3), Color(0.85, 0.65, 0.2), Color(0.9, 0.9, 0.9),
	Color(0.15, 0.15, 0.17), Color(0.55, 0.3, 0.6), Color(0.95, 0.5, 0.6), Color(0.3, 0.6, 0.75), Color(0.6, 0.5, 0.35), Color(0.9, 0.4, 0.15)]
const PANTS: = [Color(0.15, 0.2, 0.35), Color(0.12, 0.12, 0.14), Color(0.45, 0.4, 0.3), Color(0.35, 0.35, 0.38), Color(0.25, 0.3, 0.2), Color(0.55, 0.15, 0.2)]

static var _cache: = { }

var main
var kind: = Kind.NORMAL
var state: = S.WALK
var block: = Vector2i.ZERO
var corner: = 0
var target: = Vector3.ZERO
var spd: = 1.4
var timer: = 0.0
var hits: = 0
var memory_pigeon: Node3D = null
var threat: = Vector3.ZERO
var seated: = false
var _static_mode: = -1
var _static_pos: = Vector3.ZERO
var _static_yaw: = 0.0
var _phase: = 0.0
var _slip_t: = 0.0
var _vis: Node3D
var _arm_l: Node3D
var _arm_r: Node3D
var _body_mat: Material
var _skin_mat: Material
var _scale_f: = 1.0
var _fake_t: = 0.0


func setup(m, k: int, b: Vector2i, c: int) -> void:
	main = m
	kind = k
	block = b
	corner = c


func setup_static(m, k: int, pos: Vector3, yaw: float, sit: bool) -> void:

	main = m
	kind = k
	_static_mode = S.SIT if sit else S.WAIT
	seated = sit
	_static_pos = pos
	_static_yaw = yaw


func _ready() -> void:
	collision_layer = 4
	collision_mask = 0
	sync_to_physics = false
	_slip_t = randf() * 0.3
	_scale_f = randf_range(0.92, 1.08)
	match kind:
		Kind.BUSINESS:
			spd = 1.9
		Kind.GRANNY:
			spd = 0.9
			_scale_f = 0.9
		Kind.KID:
			spd = 1.6
			_scale_f = randf_range(0.55, 0.7)
		Kind.JOGGER:
			spd = randf_range(3.0, 3.8)
		Kind.TOURIST:
			spd = 1.0
		_:
			spd = randf_range(1.2, 1.6)
	var cs: = CollisionShape3D.new()
	var cap: = CapsuleShape3D.new()
	cap.radius = 0.3 * _scale_f
	cap.height = 1.8 * _scale_f
	cs.shape = cap
	cs.position.y = 0.9 * _scale_f
	add_child(cs)
	_build_vis()
	if _static_mode >= 0:
		state = _static_mode
		global_position = _static_pos
		rotation.y = _static_yaw
		_nearest_block()
	else:
		global_position = main.city.corner_pos(block.x, block.y, corner)
		_next_target()


func _nearest_block() -> void:
	var city = main.city
	var bi: = clampi(int(round((global_position.x + city.offset) / city.P)), 0, city.N - 1)
	var bj: = clampi(int(round((global_position.z + city.offset) / city.P)), 0, city.N - 1)
	block = Vector2i(bi, bj)
	var best: = 0
	var bd: = 1000000000.0
	for c in 4:
		var d: float = city.corner_pos(bi, bj, c).distance_squared_to(global_position)
		if d < bd:
			bd = d
			best = c
	corner = best


func _mat(key: String, c: Color) -> StandardMaterial3D:
	if not _cache.has(key):
		var m: = StandardMaterial3D.new()
		m.albedo_color = c
		m.roughness = 0.85
		_cache[key] = m
	return _cache[key]


func _pick(a: Array) -> Color:
	return a[randi() % a.size()]


static func _prim(kind: String) -> Mesh:
	var key: = "prim_" + kind
	if _cache.has(key):
		return _cache[key]
	var m: Mesh
	match kind:
		"cap":
			var c: = CapsuleMesh.new()
			c.radius = 0.5
			c.height = 2.0
			c.radial_segments = 10
			c.rings = 2
			m = c
		"sph":
			var sp: = SphereMesh.new()
			sp.radius = 0.5
			sp.height = 1.0
			sp.radial_segments = 12
			sp.rings = 6
			m = sp
		"cyl":
			var cy: = CylinderMesh.new()
			cy.top_radius = 0.5
			cy.bottom_radius = 0.5
			cy.height = 1.0
			cy.radial_segments = 10
			cy.rings = 1
			m = cy
		_:
			var b: = BoxMesh.new()
			b.size = Vector3.ONE
			m = b
	_cache[key] = m
	return m


func _p(kind: String, pos: Vector3, size: Vector3, c: Color, rot: = Vector3.ZERO) -> Array:

	var scl: = size
	if kind == "cap":
		scl = Vector3(size.x, size.y * 0.5, size.z)
	var b: = Basis.from_euler(rot) * Basis.from_scale(scl)
	return [_prim(kind), Transform3D(b, pos), c]


func _build_vis() -> void:


	_vis = Node3D.new()
	_vis.scale = Vector3.ONE * _scale_f
	add_child(_vis)
	var skin: = _pick(SKINS)
	var hair: = _pick(HAIRS)
	var shirt: = _pick(SHIRTS)
	var pants: = _pick(PANTS)
	var shoes: = Color(0.1, 0.08, 0.07) if randf() < 0.6 else Color(0.92, 0.92, 0.92)
	var wide: = randf_range(0.95, 1.15)
	var skirt: = randf() < 0.25 and kind != Kind.BUSINESS and kind != Kind.JOGGER
	match kind:
		Kind.BUSINESS:
			shirt = Color(0.12, 0.13, 0.17) if randf() < 0.6 else Color(0.3, 0.32, 0.38)
			pants = shirt
			shoes = Color(0.08, 0.05, 0.03)
		Kind.GRANNY:
			shirt = _pick([Color(0.55, 0.3, 0.6), Color(0.4, 0.3, 0.25), Color(0.3, 0.4, 0.55)])
			hair = Color(0.88, 0.88, 0.9)
			skirt = true
		Kind.JOGGER:
			shirt = _pick([Color(1, 0.3, 0.5), Color(0.2, 0.9, 0.4), Color(1, 0.85, 0.1), Color(0.2, 0.6, 1)])
			pants = Color(0.1, 0.1, 0.12)
			shoes = Color(0.95, 0.95, 0.95)
		Kind.TOURIST:
			shirt = _pick([Color(0.95, 0.55, 0.2), Color(0.2, 0.75, 0.8), Color(0.95, 0.35, 0.45)])
			pants = Color(0.75, 0.68, 0.5)
	_body_mat = _mat("b%s" % shirt.to_html(), shirt)
	_skin_mat = _mat("s%s" % skin.to_html(), skin)
	var parts: = []
	var hy: = 1.62
	if seated:
		hy = 1.2
		for sx in [-0.1, 0.1]:
			parts.append(_p("cap", Vector3(sx, 0.5, 0.2), Vector3(0.16, 0.5, 0.17), pants, Vector3(PI * 0.5, 0, 0)))
			parts.append(_p("cap", Vector3(sx, 0.26, 0.42), Vector3(0.14, 0.5, 0.15), pants))
			parts.append(_p("sph", Vector3(sx, 0.04, 0.5), Vector3(0.13, 0.08, 0.26), shoes))
		parts.append(_p("cap", Vector3(0, 0.88, 0), Vector3(0.42 * wide, 0.68, 0.26), shirt))
	else:
		for sx in [-0.095, 0.095]:
			var leg: = skin if kind == Kind.JOGGER else (skin.darkened(0.1) if skirt else pants)
			parts.append(_p("cap", Vector3(sx, 0.47, 0), Vector3(0.15, 0.92, 0.16), leg))
			parts.append(_p("sph", Vector3(sx, 0.05, 0.05), Vector3(0.13, 0.1, 0.28), shoes))
		if kind == Kind.JOGGER:
			parts.append(_p("cap", Vector3(0, 0.84, 0), Vector3(0.36 * wide, 0.36, 0.24), pants))
		elif skirt:
			parts.append(_p("cyl", Vector3(0, 0.76, 0), Vector3(0.46 * wide, 0.42, 0.32), pants))
		parts.append(_p("cap", Vector3(0, 1.22, 0), Vector3(0.42 * wide, 0.72, 0.26 * wide), shirt))
	var ty: = hy - 0.4
	parts.append(_p("cyl", Vector3(0, hy - 0.16, 0), Vector3(0.1, 0.12, 0.1), skin))
	parts.append(_p("sph", Vector3(0, hy, 0), Vector3(0.22, 0.27, 0.24), skin))
	parts.append(_p("sph", Vector3(0, hy - 0.01, 0.12), Vector3(0.05, 0.06, 0.05), skin.darkened(0.05)))
	for ex in [-0.05, 0.05]:
		parts.append(_p("sph", Vector3(ex, hy + 0.03, 0.105), Vector3(0.035, 0.035, 0.02), Color(0.08, 0.08, 0.1)))

	var hs: = randi() % 5
	if kind == Kind.GRANNY:
		parts.append(_p("sph", Vector3(0, hy + 0.06, -0.02), Vector3(0.25, 0.2, 0.26), hair))
		parts.append(_p("sph", Vector3(0, hy + 0.12, -0.13), Vector3(0.13, 0.13, 0.12), hair))
	elif kind == Kind.JOGGER:
		parts.append(_p("sph", Vector3(0, hy + 0.06, -0.01), Vector3(0.245, 0.2, 0.255), hair))
		parts.append(_p("cyl", Vector3(0, hy + 0.06, 0), Vector3(0.25, 0.05, 0.26), Color(1, 1, 1)))
	elif kind == Kind.TOURIST:
		parts.append(_p("cyl", Vector3(0, hy + 0.13, 0), Vector3(0.42, 0.025, 0.42), Color(0.9, 0.85, 0.65)))
		parts.append(_p("cyl", Vector3(0, hy + 0.2, 0), Vector3(0.25, 0.14, 0.25), Color(0.9, 0.85, 0.65)))
		parts.append(_p("box", Vector3(0, ty + 0.05, 0.16), Vector3(0.16, 0.11, 0.08), Color(0.1, 0.1, 0.1)))
		parts.append(_p("box", Vector3(0, ty - 0.05, -0.2), Vector3(0.34, 0.45, 0.16), Color(0.3, 0.45, 0.3)))
	else:
		match hs:
			0:
				parts.append(_p("sph", Vector3(0, hy + 0.06, -0.02), Vector3(0.245, 0.2, 0.26), hair))
			1:
				parts.append(_p("sph", Vector3(0, hy + 0.06, -0.02), Vector3(0.25, 0.2, 0.26), hair))
				parts.append(_p("cap", Vector3(0, hy - 0.12, -0.09), Vector3(0.24, 0.42, 0.1), hair))
			2:
				var capc: = _pick(SHIRTS)
				parts.append(_p("sph", Vector3(0, hy + 0.08, 0), Vector3(0.255, 0.18, 0.26), capc))
				parts.append(_p("box", Vector3(0, hy + 0.06, 0.16), Vector3(0.2, 0.025, 0.13), capc))
			3:
				parts.append(_p("sph", Vector3(0, hy + 0.1, 0), Vector3(0.26, 0.24, 0.27), _pick(SHIRTS)))
			_:
				pass
		if randf() < 0.2:
			parts.append(_p("box", Vector3(0, hy + 0.03, 0.12), Vector3(0.2, 0.045, 0.01), Color(0.05, 0.05, 0.05)))
		if randf() < 0.25 and not seated:
			parts.append(_p("box", Vector3(0, ty, -0.19), Vector3(0.32, 0.4, 0.13), _pick(SHIRTS).darkened(0.3)))
	if kind == Kind.BUSINESS:
		parts.append(_p("box", Vector3(0, ty - 0.02, 0.135), Vector3(0.07, 0.36, 0.01), Color(0.7, 0.1, 0.1)))
		parts.append(_p("box", Vector3(0, ty + 0.14, 0.132), Vector3(0.15, 0.12, 0.01), Color(0.95, 0.95, 0.95)))
	var sleeve: = _p("cap", Vector3(0, -0.24, 0), Vector3(0.11, 0.5, 0.11), shirt if kind != Kind.JOGGER else skin)
	var hand: = _p("sph", Vector3(0, -0.52, 0), Vector3(0.09, 0.11, 0.09), skin)
	var arm_l: = [sleeve, hand]
	var arm_r: = [sleeve, hand]
	if kind == Kind.BUSINESS:
		arm_r.append(_p("box", Vector3(0, -0.68, 0), Vector3(0.08, 0.3, 0.4), Color(0.3, 0.18, 0.1)))
	elif kind == Kind.GRANNY:
		arm_l.append(_p("box", Vector3(0, -0.62, 0), Vector3(0.1, 0.22, 0.28), Color(0.5, 0.15, 0.15)))
	elif randf() < 0.2 and not seated:
		arm_r.append(_p("box", Vector3(0, -0.66, 0), Vector3(0.22, 0.3, 0.1), Color(0.95, 0.95, 0.9)))
	var vm: = MU.vc_material(0.8)
	_inst(_vis, MU.merged_meshes(parts), vm, Vector3.ZERO)
	var sy: = hy - 0.24
	_arm_l = _inst(_vis, MU.merged_meshes(arm_l), vm, Vector3(0.25 * wide, sy, 0))
	_arm_r = _inst(_vis, MU.merged_meshes(arm_r), vm, Vector3(-0.25 * wide, sy, 0))


func _inst(parent: Node3D, mesh: Mesh, mat: Material, pos: Vector3) -> MeshInstance3D:
	var mi: = MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	mi.position = pos
	mi.visibility_range_end = 90.0
	mi.visibility_range_end_margin = 5.0
	if parent != _vis:
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	return mi


func _next_target() -> void:
	var city = main.city
	if randf() < 0.15:

		var sx: = -1 if (corner == 0 or corner == 3) else 1
		var sz: = -1 if (corner == 0 or corner == 1) else 1
		var across_x: = randf() < 0.5
		var nb: = block + (Vector2i(sx, 0) if across_x else Vector2i(0, sz))
		if nb.x >= 0 and nb.y >= 0 and nb.x < city.N and nb.y < city.N:
			var nsx: = -sx if across_x else sx
			var nsz: = sz if across_x else -sz
			block = nb
			corner = _corner_from(nsx, nsz)
			target = city.corner_pos(block.x, block.y, corner)
			return
	corner = (corner + (1 if randf() < 0.5 else 3)) % 4
	target = city.corner_pos(block.x, block.y, corner)


func _corner_from(sx: int, sz: int) -> int:
	if sx < 0 and sz < 0:
		return 0
	if sx > 0 and sz < 0:
		return 1
	if sx > 0 and sz > 0:
		return 2
	return 3


func _physics_process(dt: float) -> void:
	match state:
		S.WALK:
			var to: = target - global_position
			to.y = 0.0
			if to.length() < 0.6:
				_next_target()
			else:
				_move(to.normalized(), spd, dt)
			_slip_check(dt)
		S.PANIC:
			var away: = global_position - threat
			away.y = 0.0
			if away.length() < 0.1:
				away = Vector3(randf() - 0.5, 0, randf() - 0.5)
			_move(away.normalized(), spd * 2.6, dt)
			timer -= dt
			_slip_check(dt)
			if timer <= 0.0:
				state = S.WALK
				_next_target()
		S.WATCH:
			var to: = threat - global_position
			to.y = 0.0
			if to.length() > 0.1:
				_face(to.normalized(), dt)
			timer -= dt
			if timer <= 0.0:
				state = S.WALK
		S.CHASE:
			if not is_instance_valid(memory_pigeon):
				state = S.WALK
			else:
				var to: = memory_pigeon.global_position - global_position
				to.y = 0.0
				if to.length() < 1.0:
					memory_pigeon.on_shoo(global_position)
					main.popup(global_position + Vector3(0, 2.2, 0), "A KYSZ!", Color(1, 0.5, 0.5))
					state = S.WALK
				elif memory_pigeon.global_position.y > 2.5:
					state = S.WATCH
					threat = memory_pigeon.global_position
					timer = 1.5
				else:
					_move(to.normalized(), spd * 1.8, dt)
			timer -= dt
			if timer <= 0.0 and state == S.CHASE:
				state = S.WALK
		S.FAKE_DOWN:
			_fake_t += dt
			_vis.rotation.x = lerpf(_vis.rotation.x, -PI * 0.5, 1.0 - exp(-dt * 10.0))
			if _fake_t > 3.0:
				_vis.rotation.x = 0.0
				state = S.WALK
		S.SIT, S.WAIT:
			timer -= dt
			if state == S.WAIT and timer <= 0.0:
				timer = randf_range(2.0, 6.0)
				rotation.y = _static_yaw + randf_range(-0.6, 0.6)
		S.DOWN:
			pass
	_animate(dt)


func _move(dir: Vector3, s: float, dt: float) -> void:
	global_position += dir * s * dt
	_face(dir, dt)
	_phase += dt * s * 3.5


func _face(dir: Vector3, dt: float) -> void:
	var want: = atan2(dir.x, dir.z)
	rotation.y = lerp_angle(rotation.y, want, 1.0 - exp(-dt * 8.0))


func _animate(_dt: float) -> void:
	if state == S.DOWN:
		return
	var sw: = sin(_phase) * (1.1 if kind == Kind.JOGGER else 0.6)
	match state:
		S.SIT:
			_arm_l.rotation.x = -0.9
			_arm_r.rotation.x = -0.9 + sin(Time.get_ticks_msec() * 0.003 + _slip_t * 10.0) * 0.15
			return
		S.WAIT:
			_arm_l.rotation.x = 0.0
			_arm_r.rotation.x = -1.3 if kind == Kind.TOURIST or randi() % 400 == 0 else 0.0
			return
		S.PANIC:
			_arm_l.rotation.x = PI * 0.9 + sin(_phase * 2.0) * 0.4
			_arm_r.rotation.x = PI * 0.9 - sin(_phase * 2.0) * 0.4
		S.WATCH:

			_arm_r.rotation.x = -1.4
			_arm_l.rotation.x = 0.0
		S.CHASE:
			_arm_l.rotation.x = -1.8 + sin(_phase * 3.0) * 0.8
			_arm_r.rotation.x = -sw
		_:
			_arm_l.rotation.x = sw
			_arm_r.rotation.x = -sw
	if state != S.FAKE_DOWN:
		_vis.position.y = absf(sin(_phase)) * 0.04


func _slip_check(dt: float) -> void:
	_slip_t -= dt
	if _slip_t > 0.0:
		return
	_slip_t = 0.25
	var who = main.poop.ground_splat_near(global_position, 0.45)
	if who != null:
		var fwd: = Vector3(sin(rotation.y), 0, cos(rotation.y))
		main.popup(global_position + Vector3(0, 2.0, 0), "POŚLIZG!", Color(0.6, 1, 0.6))
		main.add_score(who if who is CharacterBody3D else null, 25, "poślizg")
		go_ragdoll(fwd * 6.0 + Vector3(0, 7, 0))


func on_poop_hit(pos: Vector3, vel: Vector3, _size: float, owner: Node3D, big: bool) -> void:
	if state == S.DOWN or state == S.FAKE_DOWN:
		return
	hits += 1
	memory_pigeon = owner
	_stand_up()
	threat = pos
	var pts: = 10 + (15 if kind == Kind.BUSINESS else 0)
	main.add_score(owner, pts, KIND_NAMES[kind])
	main.sfx.play("scream", 1.6 if kind == Kind.KID else (0.8 if kind == Kind.BUSINESS else 1.1), -10.0)
	if big or hits >= 3:
		go_ragdoll(vel * 0.4 + Vector3(0, 4, 0))
	else:
		state = S.PANIC
		timer = 3.0
		main.popup(global_position + Vector3(0, 2.2, 0), "%s! FUJ!" % KIND_NAMES[kind], Color(1, 1, 1))
	main.social_reaction(global_position, self)


func on_blast(pos: Vector3, owner: Node3D) -> void:
	if state == S.DOWN:
		return
	memory_pigeon = owner
	main.add_score(owner, 20, "bomba")
	var away: = global_position - pos
	away.y = 0.0
	go_ragdoll(away.normalized() * 8.0 + Vector3(0, 6, 0))


func on_hit_by_car(v: Vector3) -> void:
	if state == S.DOWN:
		return
	main.chain_event("potrącenie")
	go_ragdoll(v * 0.9 + Vector3(0, 6, 0))


func _stand_up() -> void:
	if seated:

		seated = false
		for c in _vis.get_children():
			c.queue_free()
		_vis.queue_free()
		_build_vis()
	if _static_mode >= 0:
		_nearest_block()
		target = main.city.corner_pos(block.x, block.y, corner)
	_static_mode = -1


func on_hit_by_object(v: Vector3, owner) -> void:
	if state == S.DOWN:
		return
	_stand_up()
	if main:
		main.add_score(owner, 40, "spadający przedmiot")
		main.popup(global_position + Vector3(0, 2.2, 0), "AŁA! Z NIEBA!", Color(1, 0.6, 0.3))
		main.chain_event("spadający przedmiot")
	go_ragdoll(v * 0.5 + Vector3(0, 3, 0))


func react_social(event_pos: Vector3) -> void:
	if state == S.SIT or state == S.WAIT:
		if randf() < 0.4:
			_stand_up()
			threat = event_pos
			state = S.WATCH
			timer = 2.5
		return
	if state != S.WALK:
		return
	threat = event_pos
	if kind == Kind.KID or kind == Kind.TOURIST or randf() < 0.5:
		state = S.WATCH
		timer = randf_range(1.5, 3.0)
	else:
		state = S.PANIC
		timer = 1.5


func notice_pigeon(p: Node3D) -> void:

	if state == S.WALK and p == memory_pigeon:
		state = S.CHASE
		timer = 5.0
		main.popup(global_position + Vector3(0, 2.2, 0), "TO TEN!", Color(1, 0.4, 0.3))


func go_ragdoll(impulse: Vector3) -> void:
	if state == S.DOWN or state == S.FAKE_DOWN:
		return
	_stand_up()
	if not main.can_spawn_ragdoll():

		state = S.FAKE_DOWN
		_fake_t = 0.0
		return
	state = S.DOWN
	_vis.visible = false
	collision_layer = 0
	var rd: = Ragdoll.new()
	main.world_root.add_child(rd)
	rd.setup(global_transform, _scale_f, _body_mat, _skin_mat, impulse)
	rd.finished.connect(_on_ragdoll_done)
	main.ragdoll_started(rd)


func _on_ragdoll_done(rest: Vector3) -> void:
	main.ragdoll_ended()
	global_position = rest
	_vis.visible = true
	collision_layer = 4
	state = S.WATCH
	timer = 1.0
	threat = rest + Vector3(1, 0, 0)

	_next_target()
