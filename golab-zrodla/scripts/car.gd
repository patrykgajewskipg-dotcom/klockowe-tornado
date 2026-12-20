extends RigidBody3D




enum St { DRIVE, CRASH }

var main
var block: = Vector2i.ZERO
var half: = 22.0
var dist: = 0.0
var cruise: = 11.0
var cur_speed: = 11.0
var state: = St.DRIVE
var crash_t: = 0.0
var wiper_t: = 0.0
var blocked_t: = 0.0
var ignore_t: = 0.0
var _wiper: Node3D
var _yaw: = 0.0
var _perim: = 1.0
var _honk_cd: = 0.0

static var _cache: = { }
const MU: = preload ("res://scripts/mesh_util.gd")


func setup(m, b: Vector2i, d: float) -> void:
	main = m
	block = b
	dist = d


func _ready() -> void:
	mass = 1100.0
	freeze_mode = RigidBody3D.FREEZE_MODE_KINEMATIC
	freeze = true
	collision_layer = 8
	collision_mask = 1 | 2 | 4 | 8 | 32
	contact_monitor = true
	max_contacts_reported = 4
	body_entered.connect(_on_body_entered)
	var r: = randf()
	vtype = "sedan"
	if r < 0.08:
		vtype = "bus"
	elif r < 0.15:
		vtype = "truck"
	elif r < 0.27:
		vtype = "van"
	elif r < 0.4:
		vtype = "taxi"
	elif r < 0.55:
		vtype = "suv"
	elif r < 0.75:
		vtype = "hatch"
	dims = TYPES[vtype]
	mass = 1100.0 * float(dims.L) / 4.3
	half = main.city.P * 0.5 - 3.2
	_perim = half * 8.0
	cruise = randf_range(9.0, 13.0)
	cur_speed = cruise
	var cs: = CollisionShape3D.new()
	var sh: = BoxShape3D.new()
	var hh: float = 0.4 + float(dims.H) + float(dims.ch) + (1.4 if vtype == "truck" else 0.0)
	sh.size = Vector3(dims.W, hh - 0.2, dims.L)
	cs.shape = sh
	cs.position.y = 0.2 + (hh - 0.2) * 0.5
	add_child(cs)
	_build_vis()
	var t: = _loop_xf(dist)
	_yaw = t.basis.get_euler().y
	global_transform = t


const TYPES: = {
	"sedan": { "L": 4.3, "W": 1.9, "H": 0.7, "cab": 2.2, "ch": 0.55, "cz": 0.25 },
	"hatch": { "L": 3.8, "W": 1.8, "H": 0.7, "cab": 2.2, "ch": 0.6, "cz": 0.45 },
	"suv": { "L": 4.7, "W": 2.0, "H": 0.95, "cab": 2.8, "ch": 0.65, "cz": 0.4 },
	"van": { "L": 5.0, "W": 2.0, "H": 1.0, "cab": 3.9, "ch": 1.0, "cz": 0.45 },
	"taxi": { "L": 4.4, "W": 1.9, "H": 0.7, "cab": 2.2, "ch": 0.55, "cz": 0.25 },
	"bus": { "L": 11.0, "W": 2.5, "H": 1.3, "cab": 10.6, "ch": 1.5, "cz": 0.1 },
	"truck": { "L": 7.0, "W": 2.3, "H": 1.0, "cab": 1.8, "ch": 1.1, "cz": -2.4 },
}

var vtype: = "sedan"
var dims: Dictionary


static func make_mesh(vtype: String, paint: Color) -> ArrayMesh:


	var d: Dictionary = TYPES[vtype]
	var L: float = d.L
	var Wd: float = d.W
	var H: float = d.H
	var glass: = Color(0.08, 0.1, 0.14)
	var tire: = Color(0.05, 0.05, 0.05)
	var parts: = []
	var body_y: = 0.4 + H * 0.5
	parts.append([MU.box_xf(Vector3(0, body_y, 0), Vector3(Wd, H, L)), paint])
	var top: = 0.4 + H
	var cab_y: = top + float(d.ch) * 0.5
	if vtype == "truck":
		parts.append([MU.box_xf(Vector3(0, cab_y, d.cz), Vector3(Wd - 0.1, d.ch, d.cab)), paint])
		parts.append([MU.box_xf(Vector3(0, cab_y, float(d.cz) - float(d.cab) * 0.5 - 0.02), Vector3(Wd - 0.3, float(d.ch) * 0.6, 0.04)), glass])
		parts.append([MU.box_xf(Vector3(0, top + 1.2, 1.0), Vector3(Wd + 0.05, 2.4, 4.8)), Color(0.9, 0.9, 0.88)])
		parts.append([MU.box_xf(Vector3(0, top + 1.6, 1.0), Vector3(Wd + 0.07, 0.6, 3.5)), paint.darkened(0.3)])
	else:
		parts.append([MU.box_xf(Vector3(0, cab_y, d.cz), Vector3(Wd - 0.2, d.ch, d.cab)), paint])
		var fz: = float(d.cz) - float(d.cab) * 0.5
		parts.append([MU.box_xf(Vector3(0, cab_y + 0.03, fz - 0.01), Vector3(Wd - 0.3, float(d.ch) * 0.85, 0.05)), glass])
		parts.append([MU.box_xf(Vector3(0, cab_y + 0.03, fz + float(d.cab) + 0.01), Vector3(Wd - 0.3, float(d.ch) * 0.8, 0.05)), glass])
		var wh: = float(d.ch) * 0.75 if vtype != "bus" else 1.0
		parts.append([MU.box_xf(Vector3(Wd * 0.5 - 0.09, cab_y + 0.03, d.cz), Vector3(0.02, wh, float(d.cab) - 0.4)), glass])
		parts.append([MU.box_xf(Vector3(-Wd * 0.5 + 0.09, cab_y + 0.03, d.cz), Vector3(0.02, wh, float(d.cab) - 0.4)), glass])
	if vtype == "taxi":
		parts.append([MU.box_xf(Vector3(0, cab_y + 0.4, 0.2), Vector3(0.7, 0.22, 0.3)), Color(1, 1, 0.9)])
		parts.append([MU.box_xf(Vector3(Wd * 0.5 + 0.01, body_y, 0), Vector3(0.02, 0.15, L * 0.8)), Color(0.1, 0.1, 0.1)])
	if vtype == "bus":
		parts.append([MU.box_xf(Vector3(0, top + float(d.ch) + 0.1, 0), Vector3(Wd - 0.4, 0.2, 3.0)), Color(0.6, 0.6, 0.62)])
		parts.append([MU.box_xf(Vector3(0, top + float(d.ch) - 0.2, -L * 0.5 + 0.02), Vector3(1.6, 0.3, 0.04)), Color(1, 0.7, 0.1)])

	parts.append([MU.box_xf(Vector3(Wd * 0.32, body_y + 0.1, -L * 0.5 - 0.01), Vector3(0.35, 0.15, 0.03)), Color(1, 1, 0.85)])
	parts.append([MU.box_xf(Vector3(-Wd * 0.32, body_y + 0.1, -L * 0.5 - 0.01), Vector3(0.35, 0.15, 0.03)), Color(1, 1, 0.85)])
	parts.append([MU.box_xf(Vector3(Wd * 0.35, body_y + 0.1, L * 0.5 + 0.01), Vector3(0.3, 0.15, 0.03)), Color(0.8, 0.05, 0.05)])
	parts.append([MU.box_xf(Vector3(-Wd * 0.35, body_y + 0.1, L * 0.5 + 0.01), Vector3(0.3, 0.15, 0.03)), Color(0.8, 0.05, 0.05)])
	parts.append([MU.box_xf(Vector3(0, 0.45, -L * 0.5 - 0.05), Vector3(Wd, 0.2, 0.1)), Color(0.15, 0.15, 0.15)])
	parts.append([MU.box_xf(Vector3(0, 0.45, L * 0.5 + 0.05), Vector3(Wd, 0.2, 0.1)), Color(0.15, 0.15, 0.15)])
	var axle: = L * 0.5 - 0.9
	var axles: = [-axle, axle] if vtype != "bus" else [-axle + 0.6, axle - 1.6, axle - 0.3]

	var box: = BoxMesh.new()
	box.size = Vector3.ONE
	var cyl: = CylinderMesh.new()
	cyl.top_radius = 0.5
	cyl.bottom_radius = 0.5
	cyl.height = 1.0
	cyl.radial_segments = 12
	cyl.rings = 1
	var full: = []
	for pp in parts:
		full.append([box, pp[0], pp[1]])

	full.append([box, MU.box_xf(Vector3(Wd * 0.5 + 0.08, top + 0.05, float(d.cz) - float(d.cab) * 0.5 + 0.2), Vector3(0.12, 0.1, 0.18)), paint])
	full.append([box, MU.box_xf(Vector3(-Wd * 0.5 - 0.08, top + 0.05, float(d.cz) - float(d.cab) * 0.5 + 0.2), Vector3(0.12, 0.1, 0.18)), paint])
	full.append([box, MU.box_xf(Vector3(0, body_y - 0.05, -L * 0.5 - 0.02), Vector3(Wd * 0.5, 0.2, 0.03)), Color(0.08, 0.08, 0.09)])
	full.append([box, MU.box_xf(Vector3(0, 0.6, -L * 0.5 - 0.11), Vector3(0.52, 0.12, 0.02)), Color(0.95, 0.95, 0.95)])
	full.append([box, MU.box_xf(Vector3(0, 0.6, L * 0.5 + 0.11), Vector3(0.52, 0.12, 0.02)), Color(0.95, 0.95, 0.95)])
	var wb: = Basis(Vector3(0, 0, 1), PI * 0.5)
	for z in axles:
		for x in [Wd * 0.5 - 0.1, -Wd * 0.5 + 0.1]:
			full.append([cyl, Transform3D(wb * Basis.from_scale(Vector3(0.76, 0.26, 0.76)), Vector3(x, 0.38, z)), tire])
			full.append([cyl, Transform3D(wb * Basis.from_scale(Vector3(0.42, 0.28, 0.42)), Vector3(x + signf(x) * 0.01, 0.38, z)), Color(0.72, 0.73, 0.76)])
	return MU.merged_meshes(full)


func _build_vis() -> void:
	var cols: = [Color(0.75, 0.1, 0.1), Color(0.1, 0.25, 0.6), Color(0.9, 0.9, 0.92), Color(0.12, 0.12, 0.13),
		Color(0.55, 0.57, 0.6), Color(0.3, 0.5, 0.35), Color(0.5, 0.15, 0.1), Color(0.85, 0.85, 0.8), Color(0.2, 0.35, 0.5)]
	var paint: Color = cols[randi() % cols.size()]
	if vtype == "taxi":
		paint = Color(0.95, 0.78, 0.1)
	elif vtype == "bus":
		paint = [Color(0.85, 0.15, 0.15), Color(0.95, 0.75, 0.1), Color(0.2, 0.5, 0.3)] [randi() % 3]
	var d: = dims
	var top: = 0.4 + float(d.H)
	var mi: = MeshInstance3D.new()
	mi.mesh = make_mesh(vtype, paint)
	mi.material_override = MU.vc_material(0.3, 0.35)
	mi.visibility_range_end = 170.0
	add_child(mi)
	_wiper = Node3D.new()
	_wiper.position = Vector3(0, top + 0.02, float(d.cz) - float(d.cab) * 0.5 - 0.05)
	add_child(_wiper)
	if not _cache.has("wiper"):
		_cache["wiper"] = MU.merged_boxes([[MU.box_xf(Vector3(0, 0.22, 0), Vector3(0.03, 0.45, 0.03)), Color(0.05, 0.05, 0.05)]])
	var wm: = MeshInstance3D.new()
	wm.mesh = _cache["wiper"]
	wm.material_override = MU.vc_material(0.8)
	wm.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_wiper.add_child(wm)


func _loop_xf(d: float) -> Transform3D:
	var c: Vector3 = main.city.block_center(block.x, block.y)
	var h: = half
	var side: = int(d / (2.0 * h)) % 4
	var t: = fmod(d, 2.0 * h) - h
	var pos: = Vector3.ZERO
	var dir: = Vector3.ZERO
	match side:
		0:
			pos = Vector3(t, 0, -h) ; dir = Vector3(1, 0, 0)
		1:
			pos = Vector3(h, 0, t) ; dir = Vector3(0, 0, 1)
		2:
			pos = Vector3(-t, 0, h) ; dir = Vector3(-1, 0, 0)
		_:
			pos = Vector3(-h, 0, -t) ; dir = Vector3(0, 0, -1)
	var yaw: = atan2(-dir.x, -dir.z)
	return Transform3D(Basis(Vector3.UP, yaw), c + pos)


func _physics_process(dt: float) -> void:
	_honk_cd -= dt
	if wiper_t > 0.0:
		wiper_t -= dt
		_wiper.rotation.z = sin(wiper_t * 14.0) * 1.1
	else:
		_wiper.rotation.z = 1.2
	match state:
		St.DRIVE:
			_drive(dt)
		St.CRASH:
			crash_t += dt
			if crash_t > 9.0 and (sleeping or crash_t > 14.0):
				_respawn()


func _drive(dt: float) -> void:
	var target_speed: = cruise
	if ignore_t > 0.0:
		ignore_t -= dt
	else:
		var fwd: = -global_basis.z
		var from: = global_position + Vector3(0, 0.9, 0) + fwd * (float(dims.L) * 0.5 + 0.2)
		var q: = PhysicsRayQueryParameters3D.create(from, from + fwd * 10.0, 2 | 4 | 8 | 32)
		q.exclude = [get_rid()]
		var hit: Dictionary = main.space.intersect_ray(q)
		if hit:
			var dd: float = (hit.position - from).length()
			var col: Object = hit.collider
			if col.has_method("on_hit_by_car") and dd < 1.2 and cur_speed > 5.0:
				col.on_hit_by_car(-global_basis.z * cur_speed)
			target_speed = clampf((dd - 1.5) * 1.6, 0.0, cruise)
			blocked_t += dt
			if blocked_t > 0.6 and _honk_cd <= 0.0:
				main.sfx.play("honk", randf_range(0.85, 1.15), -14.0)
				_honk_cd = 3.0
			if col is RigidBody3D and col.has_method("is_crashed") and col.is_crashed() and cur_speed > 8.0 and dd < 5.0 and randf() < 0.08:
				_panic(Vector3.ZERO, "karambol")
				return
			if blocked_t > 4.0:
				ignore_t = 2.5
				blocked_t = 0.0
		else:
			blocked_t = maxf(0.0, blocked_t - dt)
	if wiper_t > 0.0:
		target_speed *= 0.45

	var side: = int(dist / (2.0 * half)) % 4
	var to_corner: = half - (fmod(dist, 2.0 * half) - half) - float(dims.L) * 0.5
	if to_corner > 2.5 and to_corner < 9.0 and not main.city.is_green(side % 2):
		target_speed = minf(target_speed, maxf(0.0, (to_corner - 3.0) * 1.5))
	cur_speed = move_toward(cur_speed, target_speed, 9.0 * dt)
	dist = fposmod(dist + cur_speed * dt, _perim)
	var t: = _loop_xf(dist)
	var want_yaw: = t.basis.get_euler().y
	_yaw = lerp_angle(_yaw, want_yaw, 1.0 - exp(-dt * 7.0))
	global_transform = Transform3D(Basis(Vector3.UP, _yaw), t.origin)


func is_crashed() -> bool:
	return state == St.CRASH


func _panic(side_hint: Vector3, why: String) -> void:
	if state == St.CRASH:
		return
	state = St.CRASH
	crash_t = 0.0
	var fwd: = -global_basis.z
	var side: = global_basis.x * (1.0 if randf() < 0.5 else -1.0)
	if side_hint != Vector3.ZERO:
		side = side_hint
	freeze = false
	linear_velocity = fwd * maxf(cur_speed, 6.0) + side * randf_range(3.0, 6.0)
	angular_velocity = Vector3(0, randf_range(-2.5, 2.5), randf_range(-0.4, 0.4))
	main.sfx.play("skid", randf_range(0.9, 1.1), -6.0)
	main.chain_event(why)


func on_poop_hit(pos: Vector3, _vel: Vector3, _size: float, owner: Node3D, big: bool) -> void:
	var local: = to_local(pos)
	var fz: = float(dims.cz) - float(dims.cab) * 0.5
	var windshield: = local.y > 0.4 + float(dims.H) - 0.1 and local.z < fz + 0.8 and local.z > fz - 0.6
	if state == St.CRASH:
		return
	if windshield:
		wiper_t = 3.5
		main.add_score(owner, 30, "przednia szyba")
		main.popup(global_position + Vector3(0, 2.5, 0), "NIC NIE WIDZĘ!", Color(1, 0.8, 0.3))
		if big or randf() < 0.35:
			_panic(Vector3.ZERO, "szyba")
	else:
		main.add_score(owner, 8, "auto")
		if _honk_cd <= 0.0:
			main.sfx.play("honk", 1.0, -10.0)
			_honk_cd = 2.0
		if big:
			_panic(Vector3.ZERO, "bomba na dach")


func on_blast(_pos: Vector3, owner: Node3D) -> void:
	main.add_score(owner, 15, "auto")
	_panic(Vector3.ZERO, "bomba")


func _on_body_entered(body: Node) -> void:
	if state != St.CRASH:
		return
	if body.has_method("on_hit_by_car"):
		body.on_hit_by_car(linear_velocity)
	elif body is RigidBody3D and body.has_method("_panic") and not body.is_crashed():
		body._panic(linear_velocity.normalized(), "karambol")


func _respawn() -> void:
	state = St.DRIVE
	freeze = true
	linear_velocity = Vector3.ZERO
	angular_velocity = Vector3.ZERO
	cur_speed = 0.0
	var t: = _loop_xf(dist)
	_yaw = t.basis.get_euler().y
	global_transform = t
	ignore_t = 1.0
