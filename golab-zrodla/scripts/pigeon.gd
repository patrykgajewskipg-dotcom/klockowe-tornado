extends CharacterBody3D


enum State { WALK, FLY }

const MU: = preload ("res://scripts/mesh_util.gd")

const WALK_SPEED: = 3.6
const MIN_FLY: = 6.0
const MAX_FLY: = 40.0
const CRUISE: = 13.0

var player_index: = 0
var main
var input
var cam: Camera3D
var poop_system
var color: = Color(0.55, 0.58, 0.66)

var state: = State.WALK
var yaw: = 0.0
var pitch: = 0.0
var bank: = 0.0
var speed: = 0.0
var lift: = 0.0
var stun: = 0.0
var gut: = 100.0
var poop_cd: = 0.0
var score: = 0
var autopilot: = false
var auto_t: = 0.0
var auto_poop: = false

var _vis: Node3D
var _wing_l: Node3D
var _wing_r: Node3D
var _head: Node3D
var aiming: = false
var aim_target: Object = null
var aim_point: = Vector3.ZERO
var _reticle: MeshInstance3D
var _dots: MultiMeshInstance3D
var _pred_t: = 0
var _flap_anim: = 0.0
var _fold: = 1.0
var _t: = 0.0
var _prev_pos: = Vector3.ZERO


func _ready() -> void:
	collision_layer = 16
	collision_mask = 1 | 2 | 8
	var cs: = CollisionShape3D.new()
	var sh: = SphereShape3D.new()
	sh.radius = 0.26
	cs.shape = sh
	cs.position.y = 0.27
	add_child(cs)
	floor_max_angle = deg_to_rad(50.0)
	floor_snap_length = 0.2
	_build_model()
	_build_aim()
	auto_t = player_index * PI


func is_flying() -> bool:
	return state == State.FLY


func speed_ratio() -> float:
	return speed / MAX_FLY if state == State.FLY else 0.0


func state_name() -> String:
	if stun > 0.0:
		return "OGŁUSZONY"
	return "LOT" if state == State.FLY else "CHÓD"


func _physics_process(dt: float) -> void:
	if input == null:
		return
	_t += dt
	poop_cd -= dt
	gut = minf(100.0, gut + dt * 14.0)
	var mv: Vector2 = input.move
	if autopilot:
		mv = _autopilot(dt)
	if stun > 0.0:
		stun -= dt
		mv = Vector2.ZERO
	match state:
		State.WALK:
			_walk(dt, mv)
		State.FLY:
			_fly(dt, mv)
	_poop_input()
	_animate(dt)
	_update_aim()
	if global_position.y < -15.0:
		global_position = Vector3(0, 40, 0)
		state = State.FLY
		speed = CRUISE


func _walk(dt: float, mv: Vector2) -> void:
	var dir: = Vector3.ZERO
	if cam:
		var f: = -cam.global_basis.z
		f.y = 0.0
		f = f.normalized()
		var r: = cam.global_basis.x
		r.y = 0.0
		r = r.normalized()
		dir = f * -mv.y + r * mv.x
	if dir.length() > 0.05:
		yaw = lerp_angle(yaw, atan2(-dir.x, -dir.z), 1.0 - exp(-dt * 12.0))
	velocity.x = dir.x * WALK_SPEED
	velocity.z = dir.z * WALK_SPEED
	velocity.y -= 22.0 * dt
	pitch = 0.0
	bank = 0.0
	speed = dir.length() * WALK_SPEED
	if input.take("flap") or autopilot:
		_take_off()
		return
	move_and_slide()
	rotation = Vector3(0.0, yaw, 0.0)
	if not is_on_floor() and velocity.y < -7.0:

		state = State.FLY
		speed = 9.0
		pitch = -0.2


func _take_off() -> void:
	state = State.FLY
	speed = MIN_FLY + 3.0
	lift = 7.5
	pitch = 0.3
	_flap_anim = 1.0
	if main:
		main.sfx.play("flap", 1.0, -8.0)


func _fly(dt: float, mv: Vector2) -> void:
	var inv: bool = main != null and main.settings.get("invert", false)
	var pitch_target: = (-mv.y if inv else mv.y) * 0.95
	aiming = input.aim_held and not autopilot
	if input.held("dive"):
		pitch_target = -1.25
	if aiming:

		pitch_target = 0.0
		yaw -= mv.x * 0.9 * dt
	else:
		yaw -= mv.x * 1.9 * dt
	bank = lerpf(bank, -mv.x * 0.75, 1.0 - exp(-dt * 6.0))
	pitch = lerpf(pitch, pitch_target, 1.0 - exp(-dt * 3.2))
	var fwd: = Vector3(-sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch))
	speed += (-sin(pitch) * 17.0 - (speed - CRUISE) * 0.22) * dt
	if input.take("flap") or (autopilot and fmod(_t, 0.9) < dt):
		speed += 4.0
		lift = minf(lift + 5.5, 10.0)
		_flap_anim = 1.0
	if input.held("brake"):
		speed = move_toward(speed, MIN_FLY * 0.7, 16.0 * dt)
		lift = maxf(lift, 2.0)
	speed = clampf(speed, MIN_FLY * 0.6, MAX_FLY)
	lift = move_toward(lift, 0.0, 6.0 * dt)
	var sink: = 1.0 if speed > 9.0 else 3.2
	if aiming:
		speed = move_toward(speed, 3.0, 20.0 * dt)
		sink = 0.0
		lift = -mv.y * 3.0
	velocity = fwd * speed + Vector3(0.0, lift - sink, 0.0)
	var pre_speed: = speed
	move_and_slide()
	for i in get_slide_collision_count():
		var c: = get_slide_collision(i)
		var n: = c.get_normal()
		var col: = c.get_collider()
		if col is StaticBody3D and main:
			main.city.static_hit(col, c.get_collider_shape_index(), c.get_position(), n, pre_speed, self, true)
		if col is RigidBody3D:
			(col as RigidBody3D).apply_central_impulse(-n * pre_speed * 0.6)
		if n.y > 0.6:
			if pitch < 0.3 and pre_speed < 22.0 and not autopilot:
				_land()
				return
			pitch = maxf(pitch, 0.15)
		elif absf(n.y) < 0.6 and pre_speed > 17.0:
			_bonk(n)
			break
	rotation = Vector3(pitch, yaw, bank)


func _land() -> void:
	state = State.WALK
	pitch = 0.0
	bank = 0.0
	velocity = Vector3.ZERO
	rotation = Vector3(0.0, yaw, 0.0)


func _bonk(n: Vector3) -> void:

	var refl: = Vector3(-sin(yaw), 0.0, -cos(yaw)).bounce(n)
	yaw = atan2(-refl.x, -refl.z)
	speed = MIN_FLY
	pitch = 0.25
	lift = 4.0
	stun = 0.7
	if main:
		main.sfx.play("bonk")
		main.popup(global_position + Vector3(0, 1, 0), "BONK!", Color(1, 0.9, 0.3))


func _autopilot(_dt: float) -> Vector2:

	auto_t += _dt * 0.12
	var r: = 70.0 + 25.0 * sin(auto_t * 1.7 + player_index)
	var tgt: = Vector3(cos(auto_t) * r, 0.0, sin(auto_t) * r)
	var to: = tgt - global_position
	to.y = 0.0
	var want_yaw: = atan2(-to.x, -to.z)
	var diff: = wrapf(want_yaw - yaw, -PI, PI)
	var alt: = 32.0 + 10.0 * sin(auto_t * 3.0 + player_index * 2.0)
	var alt_err: = alt - global_position.y
	auto_poop = true
	return Vector2(clampf(-diff * 1.5, -1.0, 1.0), clampf(alt_err * 0.06, -0.8, 0.8))


func _build_aim() -> void:

	var layer: = 1 << (10 + player_index)
	_reticle = MeshInstance3D.new()
	var q: = QuadMesh.new()
	q.size = Vector2(1.6, 1.6)
	_reticle.mesh = q
	var m: = StandardMaterial3D.new()
	m.albedo_texture = _ring_texture()
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.no_depth_test = false
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.vertex_color_use_as_albedo = false
	_reticle.material_override = m
	_reticle.layers = layer
	_reticle.top_level = true
	_reticle.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_reticle.visible = false
	add_child(_reticle)
	_dots = MultiMeshInstance3D.new()
	var mm: = MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	var sm: = SphereMesh.new()
	sm.radius = 0.06
	sm.height = 0.12
	sm.radial_segments = 6
	sm.rings = 3
	var dm: = StandardMaterial3D.new()
	dm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	dm.albedo_color = Color(1, 1, 1, 0.8) if player_index == 0 else Color(1, 0.9, 0.5, 0.8)
	sm.material = dm
	mm.mesh = sm
	mm.instance_count = 16
	mm.visible_instance_count = 0
	_dots.multimesh = mm
	_dots.layers = layer
	_dots.top_level = true
	_dots.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_dots.custom_aabb = AABB(Vector3(-1000, -50, -1000), Vector3(2000, 600, 2000))
	add_child(_dots)


func _update_aim() -> void:
	if state != State.FLY or (main and not main.settings.get("aim", true)):
		_reticle.visible = false
		_dots.multimesh.visible_instance_count = 0
		aim_target = null
		return
	_pred_t += 1
	if _pred_t % 2 == 1 and _reticle.visible:
		return
	var space: = get_world_3d().direct_space_state
	var p: = global_transform * Vector3(0.0, 0.18, 0.32)
	var v: = velocity * 0.9 + Vector3(0.0, -1.5, 0.0)
	var dt: = 0.05
	var mm: = _dots.multimesh
	var nd: = 0
	var hit: = { }
	for step in 60:
		v.y -= 22.0 * dt
		v *= 1.0 - 0.12 * dt
		var np: = p + v * dt
		var q: = PhysicsRayQueryParameters3D.create(p, np, 1 | 2 | 4 | 8)
		q.exclude = [get_rid()]
		hit = space.intersect_ray(q)
		if hit:
			break
		if step % 2 == 1 and nd < mm.instance_count:
			mm.set_instance_transform(nd, Transform3D(Basis.IDENTITY, np))
			nd += 1
		p = np
	mm.visible_instance_count = nd
	if hit.is_empty():
		_reticle.visible = false
		aim_target = null
		return
	var n: Vector3 = hit.normal
	aim_point = hit.position
	aim_target = hit.collider
	var up: = Vector3.FORWARD if absf(n.y) > 0.9 else Vector3.UP
	var sc: = 1.6 if aiming else 1.0
	_reticle.global_transform = Transform3D(Basis.looking_at(-n, up) * Basis.from_scale(Vector3(sc, sc, 1)), aim_point + n * 0.06)
	var target_live: = aim_target != null and aim_target.has_method("on_poop_hit")
	(_reticle.material_override as StandardMaterial3D).albedo_color = Color(1, 0.25, 0.2) if target_live else (Color(1, 1, 1) if player_index == 0 else Color(1, 0.85, 0.4))
	_reticle.visible = true


func _ring_texture() -> ImageTexture:
	var sz: = 64
	var img: = Image.create(sz, sz, false, Image.FORMAT_RGBA8)
	for y in sz:
		for x in sz:
			var d: = Vector2(x - 31.5, y - 31.5).length()
			var a: = 0.0
			if d > 24.0 and d < 30.0:
				a = 1.0
			elif d < 4.0:
				a = 1.0
			elif (absi(x - 32) < 2 or absi(y - 32) < 2) and d > 10.0 and d < 20.0:
				a = 1.0
			img.set_pixel(x, y, Color(1, 1, 1, a))
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)


func _poop_input() -> void:
	var held: bool = input.poop_held or (autopilot and auto_poop)
	if held and poop_cd <= 0.0:
		if gut >= 3.0:
			_drop(1.0, 0, Vector3.ZERO)
			gut -= 3.0
			poop_cd = 0.1 if not autopilot else 0.25
		else:

			_drop(0.6, 0, Vector3.ZERO)
			poop_cd = 0.4
	if input.take("bomb") and gut >= 25.0:
		_drop(2.6, 1, Vector3.ZERO)
		gut -= 25.0
	if input.take("volley") and gut >= 12.0:
		var side: = global_basis.x
		for k in 3:
			_drop(1.1, 0, side * (k - 1) * 2.2)
		gut -= 12.0


func _drop(size: float, kind: int, spread: Vector3) -> void:
	if poop_system == null:
		return
	var pos: = global_transform * Vector3(0.0, 0.18, 0.32)
	var v: = velocity * 0.9 + Vector3(0.0, -1.5, 0.0) + spread
	poop_system.spawn(pos, v, size, self, kind)


func on_shoo(from: Vector3) -> void:

	if state == State.WALK:
		var away: = global_position - from
		away.y = 0.0
		yaw = atan2(-away.x, -away.z)
		_take_off()


func _animate(dt: float) -> void:
	_flap_anim = move_toward(_flap_anim, 0.0, dt * 2.5)
	var a: = 0.0
	if state == State.FLY:
		var amp: = 0.2 + _flap_anim * 1.0
		a = sin(_t * (9.0 + _flap_anim * 14.0)) * amp + 0.1
		_vis.position.y = 0.3
		_head.rotation.x = 0.0
	else:
		a = -0.15
		var moving: = Vector2(velocity.x, velocity.z).length() > 0.3
		_vis.position.y = 0.3 + (absf(sin(_t * 14.0)) * 0.05 if moving else 0.0)
		_head.position.z = -0.3 + (sin(_t * 14.0) * 0.06 if moving else 0.0)

	var fold: = 0.0 if state == State.FLY else 1.0
	_fold = lerpf(_fold, fold, 1.0 - exp(-dt * 10.0))
	_wing_l.rotation = Vector3(0.0, -1.4 * _fold, a * (1.0 - _fold) - 0.25 * _fold)
	_wing_r.rotation = Vector3(0.0, 1.4 * _fold, -a * (1.0 - _fold) + 0.25 * _fold)
	if stun > 0.0:
		_vis.rotation.y += dt * 25.0
	else:
		_vis.rotation.y = 0.0


func _build_model() -> void:

	_vis = Node3D.new()
	_vis.position.y = 0.3
	add_child(_vis)
	var dark: = color.darkened(0.35)
	var neck: = Color(0.35, 0.55, 0.45)
	var sph: = SphereMesh.new()
	sph.radius = 0.5
	sph.height = 1.0
	sph.radial_segments = 16
	sph.rings = 8
	var box: = BoxMesh.new()
	box.size = Vector3.ONE
	var beak: = PrismMesh.new()
	beak.size = Vector3(0.06, 0.12, 0.05)
	var cyl: = CylinderMesh.new()
	cyl.top_radius = 0.09
	cyl.bottom_radius = 0.11
	cyl.height = 0.08
	cyl.radial_segments = 10
	var legs: = Color(0.85, 0.35, 0.35)
	var body: = MU.merged_meshes([
		[sph, _xf(Vector3.ZERO, Vector3(0.4, 0.36, 0.62)), color],
		[sph, _xf(Vector3(0, 0.11, -0.2), Vector3(0.22, 0.22, 0.22)), neck],
		[box, _xf(Vector3(0, 0.0, 0.38), Vector3(0.2, 0.03, 0.26)), dark],
		[box, Transform3D(Basis(Vector3.UP, 0.25) * Basis.from_scale(Vector3(0.09, 0.025, 0.24)), Vector3(0.06, 0.005, 0.39)), dark],
		[box, Transform3D(Basis(Vector3.UP, -0.25) * Basis.from_scale(Vector3(0.09, 0.025, 0.24)), Vector3(-0.06, 0.005, 0.39)), dark],
		[box, _xf(Vector3(0, 0.01, 0.48), Vector3(0.26, 0.032, 0.05)), Color(0.12, 0.12, 0.14)],
		[sph, _xf(Vector3(0, -0.06, -0.12), Vector3(0.3, 0.26, 0.3)), color.lightened(0.08)],
		[box, _xf(Vector3(0.06, -0.2, 0.02), Vector3(0.025, 0.14, 0.025)), legs],
		[box, _xf(Vector3(-0.06, -0.2, 0.02), Vector3(0.025, 0.14, 0.025)), legs],
	])
	var eye: = Color(0.95, 0.4, 0.1)
	var head_parts: = [
		[sph, _xf(Vector3.ZERO, Vector3(0.24, 0.24, 0.26)), color],
		[beak, Transform3D(Basis(Vector3.RIGHT, -PI * 0.5), Vector3(0, -0.02, -0.16)), Color(0.95, 0.6, 0.2)],
		[sph, _xf(Vector3(0.09, 0.03, -0.07), Vector3(0.05, 0.05, 0.05)), eye],
		[sph, _xf(Vector3(-0.09, 0.03, -0.07), Vector3(0.05, 0.05, 0.05)), eye],
	]

	if player_index == 0:
		head_parts.append([cyl, _xf(Vector3(0, 0.12, 0.0), Vector3.ONE), Color(0.85, 0.1, 0.1)])
		head_parts.append([box, _xf(Vector3(0, 0.09, -0.1), Vector3(0.16, 0.015, 0.1)), Color(0.85, 0.1, 0.1)])
	else:
		var g: = Color(0.02, 0.02, 0.02)
		head_parts.append([box, _xf(Vector3(0.07, 0.04, -0.1), Vector3(0.09, 0.05, 0.02)), g])
		head_parts.append([box, _xf(Vector3(-0.07, 0.04, -0.1), Vector3(0.09, 0.05, 0.02)), g])
		head_parts.append([box, _xf(Vector3(0, 0.05, -0.1), Vector3(0.06, 0.012, 0.02)), g])
	var mat: = MU.vc_material(0.7)
	_put(_vis, body, mat)
	_head = Node3D.new()
	_head.position = Vector3(0, 0.2, -0.3)
	_vis.add_child(_head)
	_put(_head, MU.merged_meshes(head_parts), mat)

	var wing_parts: = func (sg: float) -> Array:
		var w: = []
		w.append([sph, _xf(Vector3(sg * 0.17, 0, 0.02), Vector3(0.36, 0.05, 0.28)), dark.lightened(0.1)])
		for f in 5:
			var fx: = sg * (0.26 + f * 0.045)
			w.append([box, Transform3D(Basis(Vector3.UP, sg * (0.15 + f * 0.1)) * Basis.from_scale(Vector3(0.07, 0.025, 0.26)), Vector3(fx, -0.005, 0.1 + f * 0.012)), dark.darkened(0.25 + f * 0.05)])
		w.append([box, _xf(Vector3(sg * 0.15, 0.02, 0.06), Vector3(0.22, 0.012, 0.035)), Color(0.12, 0.12, 0.14)])
		w.append([box, _xf(Vector3(sg * 0.15, 0.02, 0.12), Vector3(0.22, 0.012, 0.035)), Color(0.12, 0.12, 0.14)])
		return w
	var wing_l: = MU.merged_meshes(wing_parts.call(1.0))
	var wing_r: = MU.merged_meshes(wing_parts.call(-1.0))
	_wing_l = Node3D.new()
	_wing_l.position = Vector3(0.15, 0.06, 0.0)
	_vis.add_child(_wing_l)
	_put(_wing_l, wing_l, mat)
	_wing_r = Node3D.new()
	_wing_r.position = Vector3(-0.15, 0.06, 0.0)
	_vis.add_child(_wing_r)
	_put(_wing_r, wing_r, mat)


func _xf(pos: Vector3, scl: Vector3) -> Transform3D:
	return Transform3D(Basis.from_scale(scl), pos)


func _put(parent: Node3D, mesh: Mesh, mat: Material) -> void:
	var mi: = MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	parent.add_child(mi)
