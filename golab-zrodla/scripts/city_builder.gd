extends Node3D





const Geo: = preload ("res://scripts/geo.gd")
const MU: = preload ("res://scripts/mesh_util.gd")
const Car: = preload ("res://scripts/car.gd")
const PARK_COLS: = [Color(0.75, 0.1, 0.1), Color(0.1, 0.25, 0.6), Color(0.9, 0.9, 0.92), Color(0.12, 0.12, 0.13), Color(0.55, 0.57, 0.6), Color(0.3, 0.5, 0.35)]

const N: = 6
const B: = 36.0
const W: = 14.0
const P: = 50.0
const SIDEWALK: = 3.0
const LOT: = (B - 2.0 * SIDEWALK) * 0.5

var offset: = (N - 1) * P * 0.5
var park_blocks: = { Vector2i(1, 3): true, Vector2i(4, 1): true }
var rng: RandomNumberGenerator
var main
var building_count: = 0
var vertex_total: = 0
var cafe_spots: Array = []
var bench_spots: Array = []
var stop_spots: Array = []
var light_time: = 0.0
var _city_mat: ShaderMaterial
var _light_mm: MultiMeshInstance3D
var _light_axes: PackedInt32Array = PackedInt32Array()
var _last_phase: = -1


var _det_types: = { }
var _det_xfs: = { }
var _det_body: StaticBody3D
var _det_alive: = 0

var _broken_mm: MultiMeshInstance3D
var _broken_i: = 0
var broken_windows: = 0
var _shards: Array[RigidBody3D] = []
var _shard_i: = 0
var _debris: Array = []
var _parked: = { }


func block_center(i: int, j: int) -> Vector3:
	return Vector3(i * P - offset, 0.0, j * P - offset)


func corner_pos(i: int, j: int, c: int) -> Vector3:
	var h: = B * 0.5 - SIDEWALK * 0.5
	var sx: = -1.0 if (c == 0 or c == 3) else 1.0
	var sz: = -1.0 if (c == 0 or c == 1) else 1.0
	return block_center(i, j) + Vector3(sx * h, 0.0, sz * h)


func sidewalk_point(r: RandomNumberGenerator) -> Vector3:
	var i: = r.randi() % N
	var j: = r.randi() % N
	var h: = B * 0.5 - SIDEWALK * 0.5 + r.randf_range(-0.6, 0.6)
	var t: = r.randf_range(-h + 2.0, h - 2.0)
	var c: = block_center(i, j)
	match r.randi() % 4:
		0:
			return c + Vector3(t, 0, -h)
		1:
			return c + Vector3(h, 0, t)
		2:
			return c + Vector3(t, 0, h)
		_:
			return c + Vector3(-h, 0, t)


func is_green(axis: int) -> bool:

	var t: = fmod(light_time, 16.0)
	if axis == 0:
		return t < 7.0
	return t >= 8.0 and t < 15.0


func build(r: RandomNumberGenerator) -> void:
	rng = r
	_city_mat = ShaderMaterial.new()
	_city_mat.shader = load("res://shaders/city.gdshader")
	for t in ["plaster", "brick", "concrete", "roof"]:
		_city_mat.set_shader_parameter(t + "_a", load("res://textures/%s_a.png" % t))
		_city_mat.set_shader_parameter(t + "_n", load("res://textures/%s_n.png" % t))
	_build_ground()
	_det_body = StaticBody3D.new()
	_det_body.collision_layer = 1
	_det_body.collision_mask = 0
	add_child(_det_body)
	_init_detachables()
	_init_lights()
	for i in N:
		for j in N:
			if park_blocks.has(Vector2i(i, j)):
				_build_park(i, j)
			else:
				_build_block(i, j)
	_finish_detachables()
	_finish_lights()
	_finish_parked()
	_init_breakage()




func _static_body() -> StaticBody3D:
	var body: = StaticBody3D.new()
	body.collision_layer = 1
	body.collision_mask = 0
	add_child(body)
	return body


func _shape_box(body: StaticBody3D, center: Vector3, size: Vector3, yaw: = 0.0) -> CollisionShape3D:
	var cs: = CollisionShape3D.new()
	var bs: = BoxShape3D.new()
	bs.size = size
	cs.shape = bs
	cs.position = center
	cs.rotation.y = yaw
	body.add_child(cs)
	return cs


func _shape_cyl(body: StaticBody3D, center: Vector3, radius: float, height: float) -> void:
	var cs: = CollisionShape3D.new()
	var s: = CylinderShape3D.new()
	s.radius = radius
	s.height = height
	cs.shape = s
	cs.position = center
	body.add_child(cs)


func _shape_sphere(body: StaticBody3D, center: Vector3, radius: float) -> void:
	var cs: = CollisionShape3D.new()
	var s: = SphereShape3D.new()
	s.radius = radius
	cs.shape = s
	cs.position = center
	body.add_child(cs)


func _commit(g, name_: String) -> void:
	var mi: = MeshInstance3D.new()
	mi.name = name_
	mi.mesh = g.commit()
	mi.material_override = _city_mat
	add_child(mi)
	vertex_total += g.vertex_count()


func _build_ground() -> void:
	var size: = N * P + 240.0
	var mi: = MeshInstance3D.new()
	var pm: = PlaneMesh.new()
	pm.size = Vector2(size, size)
	var mat: = ShaderMaterial.new()
	mat.shader = load("res://shaders/ground.gdshader")
	mat.set_shader_parameter("pitch", P)
	mat.set_shader_parameter("block", B)
	mat.set_shader_parameter("sidewalk", SIDEWALK)
	mat.set_shader_parameter("offset", offset)
	for t in ["asphalt", "paving"]:
		mat.set_shader_parameter(t + "_a", load("res://textures/%s_a.png" % t))
		mat.set_shader_parameter(t + "_n", load("res://textures/%s_n.png" % t))
	mat.set_shader_parameter("grass_a", load("res://textures/grass_a.png"))
	pm.material = mat
	mi.mesh = pm
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	var body: = _static_body()
	_shape_box(body, Vector3(0, -1, 0), Vector3(size, 2, size))


func _pick(arr: Array) -> Variant:
	return arr[rng.randi() % arr.size()]




func _block_kind(i: int, j: int) -> String:
	var d: = absf(i - (N - 1) * 0.5) + absf(j - (N - 1) * 0.5)
	if d < 1.5:
		return "center"
	if d < 3.2:
		return "old"
	return "outer"


func _build_block(i: int, j: int) -> void:
	var c: = block_center(i, j)
	var g = Geo.new()
	var body: = _static_body()
	var kind: = _block_kind(i, j)
	for a in 2:
		for b in 2:
			var sx: = -1.0 if a == 0 else 1.0
			var sz: = -1.0 if b == 0 else 1.0
			var lc: = c + Vector3(sx * LOT * 0.5, 0, sz * LOT * 0.5)
			var roll: = rng.randf()
			match kind:
				"center":
					if roll < 0.75:
						_office(g, body, lc, sx, sz)
					else:
						_tenement(g, body, lc, sx, sz)
				"old":
					if roll < 0.7:
						_tenement(g, body, lc, sx, sz)
					elif roll < 0.85:
						_shop_building(g, body, lc, sx, sz)
					else:
						_flats(g, body, lc, sx, sz)
				_:
					if roll < 0.55:
						_flats(g, body, lc, sx, sz)
					elif roll < 0.8:
						_shop_building(g, body, lc, sx, sz)
					else:
						_tenement(g, body, lc, sx, sz)
	_street(g, body, i, j, kind)
	_commit(g, "Kwartal_%d_%d" % [i, j])


func _lot_size() -> Vector2:
	return Vector2(LOT - rng.randf_range(0.2, 0.9), LOT - rng.randf_range(0.2, 0.9))


func _base_center(lc: Vector3, sx: float, sz: float, s: Vector2) -> Vector3:

	return Vector3(lc.x + sx * (LOT - s.x) * 0.5, 0, lc.z + sz * (LOT - s.y) * 0.5)


func _street_faces(bc: Vector3, s: Vector2, sx: float, sz: float) -> Array:

	return [
		[bc + Vector3(sx * s.x * 0.5, 0, 0), Vector3(sx, 0, 0), Vector3(0, 0, 1), s.y],
		[bc + Vector3(0, 0, sz * s.y * 0.5), Vector3(0, 0, sz), Vector3(1, 0, 0), s.x],
	]


func _tenement(g, body: StaticBody3D, lc: Vector3, sx: float, sz: float) -> void:
	var s: = _lot_size()
	var bc: = _base_center(lc, sx, sz, s)
	var floors: = rng.randi_range(3, 5)
	var h: = 4.2 + floors * 3.6
	var pal: = [Color(0.86, 0.76, 0.6), Color(0.78, 0.62, 0.5), Color(0.72, 0.78, 0.72), Color(0.9, 0.84, 0.7),
		Color(0.7, 0.66, 0.74), Color(0.85, 0.7, 0.62), Color(0.62, 0.7, 0.78), Color(0.92, 0.88, 0.8)]
	var col: Color = _pick(pal)
	g.box(bc + Vector3(0, h * 0.5, 0), Vector3(s.x, h, s.y), col, Geo.STYLE_TENEMENT)
	_shape_box(body, bc + Vector3(0, h * 0.5, 0), Vector3(s.x, h, s.y)).set_meta("bldg", true)
	building_count += 1
	var light: = col.lightened(0.25)

	g.box(bc + Vector3(0, h + 0.25, 0), Vector3(s.x + 0.7, 0.5, s.y + 0.7), light)
	g.box(bc + Vector3(0, h + 0.7, 0), Vector3(s.x + 0.3, 0.4, s.y + 0.3), col.darkened(0.1))
	g.box(bc + Vector3(0, 4.15, 0), Vector3(s.x + 0.3, 0.25, s.y + 0.3), light)

	if rng.randf() < 0.45:
		g.box_rot(bc + Vector3(0, h + 1.9, 0), Vector3(s.x - 1.5, 2.2, s.y - 1.5), 0.0, Color(0.5, 0.42, 0.4))
		_shape_box(body, bc + Vector3(0, h + 1.9, 0), Vector3(s.x - 1.5, 2.2, s.y - 1.5))

	for k in rng.randi_range(2, 4):
		var p: = bc + Vector3(rng.randf_range(-s.x * 0.4, s.x * 0.4), h + 1.4, rng.randf_range(-s.y * 0.4, s.y * 0.4))
		g.box(p, Vector3(0.7, 2.0, 0.9), Color(0.55, 0.28, 0.22))
		g.box(p + Vector3(0, 1.05, 0), Vector3(0.85, 0.12, 1.05), Color(0.4, 0.38, 0.36))
		_shape_box(body, p, Vector3(0.7, 2.0, 0.9))
	for f in _street_faces(bc, s, sx, sz):
		var fp: Vector3 = f[0]
		var fn: Vector3 = f[1]
		var along: Vector3 = f[2]
		var length: float = f[3]
		var yaw: = atan2(fn.x, fn.z)

		if rng.randf() < 0.75:
			var aw: Color = _pick([Color(0.75, 0.15, 0.15), Color(0.15, 0.45, 0.3), Color(0.2, 0.3, 0.6), Color(0.85, 0.6, 0.15), Color(0.4, 0.2, 0.35)])
			var aw_len: = minf(length - 2.0, rng.randf_range(5.0, 9.0))
			var ap: = fp + fn * 0.75 + Vector3(0, 3.3, 0) + along * rng.randf_range(-1.5, 1.5)
			g.box_rot(ap, Vector3(aw_len, 0.08, 1.6), yaw, aw, Geo.STYLE_PLAIN, 0.28)
			g.box_rot(ap + fn * 0.75 + Vector3(0, -0.22, 0), Vector3(aw_len, 0.35, 0.05), yaw, aw)
			_shape_box(body, ap, Vector3(aw_len, 0.3, 1.6), yaw)
			var sign_c: Color = _pick([Color(1, 0.85, 0.3), Color(0.3, 0.9, 1.0), Color(1, 0.4, 0.5), Color(0.6, 1, 0.5)])
			g.box_rot(fp + fn * 0.12 + Vector3(0, 3.85, 0) + along * rng.randf_range(-2, 2), Vector3(rng.randf_range(2.5, 4.5), 0.55, 0.12), yaw, sign_c, Geo.STYLE_GLOW)

		g.box_rot(fp + fn * 0.05 + Vector3(0, 1.3, 0) + along * (length * 0.35), Vector3(1.4, 2.6, 0.1), yaw, Color(0.3, 0.2, 0.14))

		for fl in floors:
			var y: = 4.2 + fl * 3.6
			var n_cells: = int(length / 2.6)
			for cidx in n_cells:
				var u: = (cidx + 0.5) * 2.6 - length * 0.5
				var wp: = fp + along * u + Vector3(0, y, 0)
				var r: = rng.randf()
				if fl == 0 and r < 0.18:
					g.box_rot(wp + fn * 0.45 + Vector3(0, 0.05, 0), Vector3(2.0, 0.12, 0.9), yaw, light)
					g.box_rot(wp + fn * 0.88 + Vector3(0, 0.55, 0), Vector3(2.0, 0.9, 0.05), yaw, Color(0.12, 0.12, 0.12), Geo.STYLE_METAL)
				elif r < 0.16:
					_add_det("pot", Transform3D(Basis(Vector3.UP, yaw), wp + fn * 0.25 + Vector3(0, 0.95, 0)))
				elif r < 0.2 and fl > 0:
					_add_det("ac", Transform3D(Basis(Vector3.UP, yaw), wp + fn * 0.3 + Vector3(0.9, 0.6, 0)))


func _flats(g, body: StaticBody3D, lc: Vector3, sx: float, sz: float) -> void:
	var s: = _lot_size()
	var bc: = _base_center(lc, sx, sz, s)
	var floors: = rng.randi_range(7, 11)
	var h: = 2.8 + floors * 2.8
	var col: Color = _pick([Color(0.92, 0.92, 0.88), Color(0.88, 0.86, 0.8), Color(0.85, 0.88, 0.9), Color(0.95, 0.9, 0.82)])
	var accent: Color = _pick([Color(0.3, 0.55, 0.75), Color(0.85, 0.45, 0.25), Color(0.45, 0.65, 0.35), Color(0.9, 0.75, 0.2), Color(0.6, 0.35, 0.55)])
	g.box(bc + Vector3(0, h * 0.5, 0), Vector3(s.x, h, s.y), col, Geo.STYLE_FLATS)
	_shape_box(body, bc + Vector3(0, h * 0.5, 0), Vector3(s.x, h, s.y)).set_meta("bldg", true)
	building_count += 1

	for k in [-1.0, 1.0]:
		g.box(bc + Vector3(k * (s.x * 0.5 - 0.6), h * 0.5 + 1.4, sz * (s.y * 0.5 + 0.03)), Vector3(1.2, h - 2.8, 0.06), accent)

	g.box(bc + Vector3(0, h + 1.3, 0), Vector3(3.5, 2.6, 4.0), col.darkened(0.15))
	_shape_box(body, bc + Vector3(0, h + 1.3, 0), Vector3(3.5, 2.6, 4.0))
	g.box(bc + Vector3(0, h + 0.4, 0), Vector3(s.x + 0.2, 0.8, s.y + 0.2), col.darkened(0.08))
	for k in rng.randi_range(1, 3):
		_add_det("antenna", Transform3D(Basis(Vector3.UP, rng.randf() * TAU), bc + Vector3(rng.randf_range(-s.x * 0.35, s.x * 0.35), h + 0.8, rng.randf_range(-s.y * 0.35, s.y * 0.35))))
	for f in _street_faces(bc, s, sx, sz):
		var fp: Vector3 = f[0]
		var fn: Vector3 = f[1]
		var along: Vector3 = f[2]
		var length: float = f[3]
		var yaw: = atan2(fn.x, fn.z)
		g.box_rot(fp + fn * 0.6 + Vector3(0, 2.6, length * 0.0) + along * (-length * 0.3), Vector3(2.4, 0.15, 1.2), yaw, Color(0.5, 0.5, 0.52))
		var n_cells: = int(length / 3.0)
		for fl in range(1, floors + 1):
			var y: = 2.8 + (fl - 1) * 2.8
			for cidx in n_cells:
				if (cidx + fl) % 2 == 0:
					continue
				var u: = (cidx + 0.5) * 3.0 - length * 0.5
				var bp: = fp + along * u + Vector3(0, y, 0)
				g.box_rot(bp + fn * 0.6, Vector3(2.6, 0.15, 1.2), yaw, col.darkened(0.1))
				g.box_rot(bp + fn * 1.17 + Vector3(0, 0.5, 0), Vector3(2.6, 0.9, 0.06), yaw, accent if fl % 3 == 0 else col.darkened(0.2))
				var r: = rng.randf()
				if r < 0.12:
					_add_det("dish", Transform3D(Basis(Vector3.UP, yaw + 0.4), bp + fn * 0.95 + along * 0.9 + Vector3(0, 1.2, 0)))
				elif r < 0.2:
					_add_det("pot", Transform3D(Basis(Vector3.UP, yaw), bp + fn * 1.25 + Vector3(0, 1.0, 0)))

		g.box_rot(fp + fn * 0.8 + Vector3(0, 2.7, 0), Vector3(2.4, 0.15, 1.6), yaw, Color(0.4, 0.42, 0.45), Geo.STYLE_METAL)
		g.box_rot(fp + fn * 0.05 + Vector3(0, 1.15, 0), Vector3(1.6, 2.3, 0.1), yaw, Color(0.35, 0.3, 0.25), Geo.STYLE_GLASS)


func _office(g, body: StaticBody3D, lc: Vector3, sx: float, sz: float) -> void:
	var s: = _lot_size()
	var bc: = _base_center(lc, sx, sz, s)
	var h: = rng.randf_range(32.0, 78.0)
	var col: Color = _pick([Color(0.55, 0.62, 0.7), Color(0.45, 0.52, 0.55), Color(0.6, 0.58, 0.55), Color(0.4, 0.48, 0.6)])

	var pod_h: = 9.0
	g.box(bc + Vector3(0, pod_h * 0.5, 0), Vector3(s.x, pod_h, s.y), col.lightened(0.15), Geo.STYLE_OFFICE)
	_shape_box(body, bc + Vector3(0, pod_h * 0.5, 0), Vector3(s.x, pod_h, s.y)).set_meta("bldg", true)
	var ts: = Vector2(s.x - rng.randf_range(1.5, 3.5), s.y - rng.randf_range(1.5, 3.5))
	var tc: = bc - Vector3(sx * (s.x - ts.x) * 0.5, 0, sz * (s.y - ts.y) * 0.5)
	g.box(tc + Vector3(0, pod_h + (h - pod_h) * 0.5, 0), Vector3(ts.x, h - pod_h, ts.y), col, Geo.STYLE_OFFICE)
	_shape_box(body, tc + Vector3(0, pod_h + (h - pod_h) * 0.5, 0), Vector3(ts.x, h - pod_h, ts.y)).set_meta("bldg", true)
	building_count += 1

	g.box(tc + Vector3(0, h + 0.6, 0), Vector3(ts.x + 0.3, 1.2, ts.y + 0.3), Color(0.3, 0.32, 0.35), Geo.STYLE_METAL)
	g.box(tc + Vector3(0, h + 2.0, 0), Vector3(ts.x * 0.5, 2.8, ts.y * 0.5), Color(0.5, 0.52, 0.55))
	_shape_box(body, tc + Vector3(0, h + 1.4, 0), Vector3(ts.x * 0.5, 2.8, ts.y * 0.5))
	if rng.randf() < 0.6:
		g.cyl(tc + Vector3(0, h + 8.0, 0), 0.15, 10.0, Color(0.7, 0.7, 0.72), Geo.STYLE_METAL)
		g.sphere(tc + Vector3(0, h + 13.1, 0), Vector3(0.5, 0.5, 0.5), Color(1, 0.2, 0.15), Geo.STYLE_GLOW)
	for k in rng.randi_range(2, 4):
		_add_det("ac", Transform3D(Basis(Vector3.UP, rng.randf() * TAU), tc + Vector3(rng.randf_range(-ts.x * 0.4, ts.x * 0.4), h + 0.3, rng.randf_range(-ts.y * 0.4, ts.y * 0.4))))

	g.box(bc + Vector3(sx * (s.x * 0.5 - 1.2), pod_h + 0.4, 0), Vector3(1.5, 0.8, s.y - 2.0), Color(0.3, 0.5, 0.25))
	for f in _street_faces(bc, s, sx, sz):
		var fp: Vector3 = f[0]
		var fn: Vector3 = f[1]
		var yaw: = atan2(fn.x, fn.z)
		g.box_rot(fp + fn * 1.4 + Vector3(0, 4.6, 0), Vector3(6.0, 0.3, 2.8), yaw, Color(0.25, 0.27, 0.3), Geo.STYLE_METAL)
		g.box_rot(fp + fn * 0.15 + Vector3(0, 5.3, 0), Vector3(5.0, 0.7, 0.15), yaw, Color(0.9, 0.95, 1.0), Geo.STYLE_GLOW)


func _shop_building(g, body: StaticBody3D, lc: Vector3, sx: float, sz: float) -> void:
	var s: = _lot_size()
	var bc: = _base_center(lc, sx, sz, s)
	var floors: = rng.randi_range(1, 2)
	var h: = 4.0 + (floors - 1) * 3.3 + 0.8
	var col: Color = _pick([Color(0.8, 0.78, 0.72), Color(0.7, 0.72, 0.75), Color(0.85, 0.8, 0.7)])
	g.box(bc + Vector3(0, h * 0.5, 0), Vector3(s.x, h, s.y), col, Geo.STYLE_SHOP)
	_shape_box(body, bc + Vector3(0, h * 0.5, 0), Vector3(s.x, h, s.y)).set_meta("bldg", true)
	building_count += 1
	g.box(bc + Vector3(0, h + 0.3, 0), Vector3(s.x + 0.2, 0.6, s.y + 0.2), col.darkened(0.2))
	for k in rng.randi_range(2, 4):
		_add_det("ac", Transform3D(Basis(Vector3.UP, rng.randf() * TAU), bc + Vector3(rng.randf_range(-s.x * 0.35, s.x * 0.35), h + 0.3, rng.randf_range(-s.y * 0.35, s.y * 0.35))))

	var bb_c: Color = _pick([Color(1, 0.5, 0.2), Color(0.2, 0.7, 1), Color(1, 0.9, 0.3), Color(0.9, 0.3, 0.6)])
	var byaw: = atan2(sx, sz)
	var bp: = bc + Vector3(0, h + 5.0, 0)
	g.box_rot(bp, Vector3(9.0, 4.0, 0.3), byaw, bb_c, Geo.STYLE_GLOW)
	g.box_rot(bp + Vector3(0, 0.6, 0) + Vector3(sx, 0, sz).normalized() * 0.18, Vector3(6.0, 0.8, 0.05), byaw, Color(1, 1, 1), Geo.STYLE_GLOW)
	g.box_rot(bp + Vector3(0, -0.8, 0) + Vector3(sx, 0, sz).normalized() * 0.18, Vector3(4.0, 0.5, 0.05), byaw, bb_c.darkened(0.5), Geo.STYLE_GLOW)
	for k in [-3.0, 3.0]:
		g.cyl(bp + Vector3(cos(byaw) * k, -3.5, -sin(byaw) * k), 0.15, 3.0, Color(0.3, 0.3, 0.3), Geo.STYLE_METAL)
	_shape_box(body, bp, Vector3(9.0, 4.0, 0.4), byaw)
	for f in _street_faces(bc, s, sx, sz):
		var fp: Vector3 = f[0]
		var fn: Vector3 = f[1]
		var length: float = f[3]
		var yaw: = atan2(fn.x, fn.z)
		var sign_c: Color = _pick([Color(1, 0.3, 0.3), Color(0.3, 0.8, 1), Color(1, 0.85, 0.2), Color(0.5, 1, 0.5)])
		g.box_rot(fp + fn * 0.2 + Vector3(0, 3.6, 0), Vector3(length - 1.5, 0.9, 0.25), yaw, sign_c, Geo.STYLE_GLOW)
		var aw: Color = _pick([Color(0.8, 0.2, 0.2), Color(0.2, 0.5, 0.3), Color(0.9, 0.9, 0.9)])
		g.box_rot(fp + fn * 0.8 + Vector3(0, 3.0, 0), Vector3(length - 2.0, 0.08, 1.5), yaw, aw, Geo.STYLE_PLAIN, 0.25)




func _street(g, body: StaticBody3D, i: int, j: int, kind: String) -> void:
	var c: = block_center(i, j)
	var curb: = B * 0.5 - 0.7
	for side in 4:
		var dir: = Vector3.ZERO
		var nrm: = Vector3.ZERO
		match side:
			0:
				dir = Vector3(1, 0, 0) ; nrm = Vector3(0, 0, -1)
			1:
				dir = Vector3(0, 0, 1) ; nrm = Vector3(1, 0, 0)
			2:
				dir = Vector3(-1, 0, 0) ; nrm = Vector3(0, 0, 1)
			_:
				dir = Vector3(0, 0, -1) ; nrm = Vector3(-1, 0, 0)
		var yaw: = atan2(nrm.x, nrm.z)
		var edge: = c + nrm * curb

		for k in 3:
			var t: = -B * 0.5 + (k + 0.5) * B / 3.0
			var p: = edge + dir * t
			g.cyl(p + Vector3(0, 2.9, 0), 0.08, 5.8, Color(0.16, 0.18, 0.17), Geo.STYLE_METAL)
			g.box_rot(p + Vector3(0, 5.75, 0) + nrm * 0.6, Vector3(0.12, 0.12, 1.3), yaw, Color(0.16, 0.18, 0.17), Geo.STYLE_METAL)
			g.box_rot(p + Vector3(0, 5.6, 0) + nrm * 1.2, Vector3(0.45, 0.18, 0.7), yaw, Color(1, 0.95, 0.8), Geo.STYLE_GLOW)
			_shape_box(body, p + Vector3(0, 2.9, 0), Vector3(0.3, 5.8, 0.3))
			_shape_box(body, p + Vector3(0, 5.75, 0) + nrm * 0.7, Vector3(0.5, 0.3, 1.5), yaw)
			if k < 2 and rng.randf() < 0.85:
				var tp: = edge + dir * (t + B / 6.0) - nrm * 0.1
				_tree(g, body, tp, rng.randf_range(3.0, 4.5))

		var r: = rng.randf()
		var bp: = edge + dir * rng.randf_range(-8.0, 8.0) - nrm * 0.3
		if r < 0.22 and side % 2 == 0:
			_bus_stop(g, body, edge + dir * 4.0 - nrm * 0.4, yaw)
		else:
			_bench(g, body, bp, yaw + PI)
			bench_spots.append({ "pos": bp - nrm * 0.25, "yaw": yaw + PI })
		g.cyl(edge + dir * rng.randf_range(-12.0, 12.0) + Vector3(0, 0.45, 0), 0.25, 0.9, Color(0.2, 0.35, 0.25))
		if rng.randf() < 0.35:
			var hp: = edge + dir * rng.randf_range(-14.0, 14.0)
			g.cyl(hp + Vector3(0, 0.4, 0), 0.13, 0.8, Color(0.85, 0.12, 0.1))
			g.sphere(hp + Vector3(0, 0.82, 0), Vector3(0.26, 0.2, 0.26), Color(0.85, 0.12, 0.1))

		for k in [-1.0, 1.0]:
			var cp: Vector3 = edge + dir * (k * (B * 0.5 - 2.0))
			g.cyl(cp + Vector3(0, 0.45, 0), 0.1, 0.9, Color(0.25, 0.25, 0.27), Geo.STYLE_METAL)

		var lane: = c + nrm * (B * 0.5 + 1.3)
		var t0: = -B * 0.5 + 6.0
		while t0 < B * 0.5 - 6.0:
			if rng.randf() < 0.55:
				_parked_car(g, body, lane + dir * t0, atan2(-dir.x, -dir.z))
			t0 += rng.randf_range(5.0, 6.5)

		if kind != "outer" and rng.randf() < 0.3:
			for k in 3:
				var cp: = c + nrm * (B * 0.5 - SIDEWALK + 0.6) + dir * (-4.0 + k * 3.0)
				cafe_spots.append({ "pos": cp, "yaw": yaw })

	for cidx in 4:
		var sxx: = -1.0 if (cidx == 0 or cidx == 3) else 1.0
		var szz: = -1.0 if (cidx == 0 or cidx == 1) else 1.0
		var p: = c + Vector3(sxx * (B * 0.5 - 0.4), 0, szz * (B * 0.5 - 0.4))
		g.cyl(p + Vector3(0, 1.8, 0), 0.07, 3.6, Color(0.2, 0.2, 0.2), Geo.STYLE_METAL)
		_light_head(p + Vector3(sxx * 0.0, 3.3, szz * 0.25), 1, atan2(0.0, szz))
		_light_head(p + Vector3(sxx * 0.25, 3.3, 0.0), 0, atan2(sxx, 0.0))
		g.box(p + Vector3(0, 3.3, szz * 0.25), Vector3(0.3, 0.8, 0.22), Color(0.12, 0.12, 0.12))
		g.box(p + Vector3(sxx * 0.25, 3.3, 0), Vector3(0.22, 0.8, 0.3), Color(0.12, 0.12, 0.12))
		_shape_box(body, p + Vector3(0, 1.8, 0), Vector3(0.25, 3.6, 0.25))

	if rng.randf() < 0.4:
		var kp: = c + Vector3(-(B * 0.5 - 2.2), 0, -(B * 0.5 - 2.2))
		g.box(kp + Vector3(0, 1.3, 0), Vector3(2.2, 2.6, 2.2), Color(0.85, 0.82, 0.7))
		g.box(kp + Vector3(0, 2.75, 0), Vector3(2.6, 0.3, 2.6), Color(0.2, 0.4, 0.7))
		g.box(kp + Vector3(0, 2.2, 1.12), Vector3(1.8, 0.4, 0.05), Color(1, 0.85, 0.2), Geo.STYLE_GLOW)
		g.box(kp + Vector3(0, 1.4, 1.11), Vector3(1.6, 0.9, 0.05), Color(0.3, 0.35, 0.4), Geo.STYLE_GLASS)
		_shape_box(body, kp + Vector3(0, 1.4, 0), Vector3(2.6, 2.9, 2.6))


func _tree(g, body: StaticBody3D, p: Vector3, th: float) -> void:
	var crown: = Color(0.22, 0.42, 0.18).lerp(Color(0.35, 0.5, 0.2), rng.randf())
	g.cyl(p + Vector3(0, th * 0.5, 0), 0.16, th, Color(0.33, 0.24, 0.16))
	var cr: = rng.randf_range(2.2, 3.2)
	g.sphere(p + Vector3(0, th + cr * 0.25, 0), Vector3(cr, cr * 0.8, cr), crown)
	g.sphere(p + Vector3(cr * 0.25, th + cr * 0.55, -cr * 0.15), Vector3(cr * 0.7, cr * 0.6, cr * 0.7), crown.lightened(0.08))
	g.box(p + Vector3(0, 0.03, 0), Vector3(1.2, 0.06, 1.2), Color(0.3, 0.24, 0.18))
	_shape_cyl(body, p + Vector3(0, th * 0.5, 0), 0.2, th)
	_shape_sphere(body, p + Vector3(0, th + cr * 0.3, 0), cr * 0.42)


func _bench(g, body: StaticBody3D, p: Vector3, yaw: float) -> void:
	var wood: = Color(0.55, 0.36, 0.2)
	var fwd: = Vector3(sin(yaw), 0, cos(yaw))
	g.box_rot(p + Vector3(0, 0.45, 0), Vector3(1.8, 0.08, 0.5), yaw, wood)
	g.box_rot(p + Vector3(0, 0.8, 0) - fwd * 0.22, Vector3(1.8, 0.4, 0.06), yaw, wood, Geo.STYLE_PLAIN, -0.2)
	var side: = Vector3(cos(yaw), 0, -sin(yaw))
	for k in [-0.8, 0.8]:
		g.box_rot(p + side * k + Vector3(0, 0.22, 0), Vector3(0.08, 0.45, 0.5), yaw, Color(0.15, 0.15, 0.15), Geo.STYLE_METAL)
	_shape_box(body, p + Vector3(0, 0.5, 0), Vector3(1.8, 0.6, 0.6), yaw)


func _bus_stop(g, body: StaticBody3D, p: Vector3, yaw: float) -> void:
	var fwd: = Vector3(sin(yaw), 0, cos(yaw))
	var side: = Vector3(cos(yaw), 0, -sin(yaw))
	g.box_rot(p + Vector3(0, 2.6, 0), Vector3(4.0, 0.12, 1.6), yaw, Color(0.2, 0.22, 0.25), Geo.STYLE_METAL)
	g.box_rot(p - fwd * 0.75 + Vector3(0, 1.4, 0), Vector3(4.0, 2.2, 0.06), yaw, Color(0.6, 0.7, 0.8), Geo.STYLE_GLASS)
	g.box_rot(p + side * 1.95 + Vector3(0, 1.4, 0), Vector3(0.06, 2.2, 1.4), yaw, Color(0.6, 0.7, 0.8), Geo.STYLE_GLASS)
	g.box_rot(p - fwd * 0.4 + Vector3(0, 0.45, 0), Vector3(2.5, 0.08, 0.45), yaw, Color(0.3, 0.3, 0.32), Geo.STYLE_METAL)
	g.box_rot(p + side * -1.6 - fwd * 0.72 + Vector3(0, 1.5, 0), Vector3(0.9, 1.4, 0.04), yaw, Color(0.95, 0.9, 0.7), Geo.STYLE_GLOW)
	g.cyl(p + side * 2.4 + fwd * 0.6 + Vector3(0, 1.4, 0), 0.05, 2.8, Color(0.6, 0.6, 0.6), Geo.STYLE_METAL)
	g.box_rot(p + side * 2.4 + fwd * 0.6 + Vector3(0, 2.8, 0), Vector3(0.5, 0.5, 0.05), yaw, Color(1, 0.85, 0.1), Geo.STYLE_GLOW)
	_shape_box(body, p + Vector3(0, 2.6, 0), Vector3(4.0, 0.2, 1.6), yaw)
	_shape_box(body, p - fwd * 0.75 + Vector3(0, 1.4, 0), Vector3(4.0, 2.2, 0.1), yaw)
	stop_spots.append({ "pos": p, "yaw": yaw + PI })


func _parked_car(g, body: StaticBody3D, p: Vector3, yaw: float) -> void:

	var types: = ["sedan", "sedan", "hatch", "hatch", "suv", "van", "taxi"]
	var vt: String = _pick(types)
	var ci: = rng.randi() % PARK_COLS.size()
	var key: = "%s_%d" % [vt, ci]
	if not _parked.has(key):
		_parked[key] = []
	_parked[key].append(Transform3D(Basis(Vector3.UP, yaw), p))
	var d: Dictionary = Car.TYPES[vt]
	g.box_rot(p + Vector3(0, 0.015, 0), Vector3(float(d.W) + 0.5, 0.02, float(d.L) + 0.5), yaw, Color(0.06, 0.06, 0.06))
	var cs: = _shape_box(body, p + Vector3(0, 0.9, 0), Vector3(d.W, 1.5, d.L), yaw)
	cs.set_meta("parked", true)


func _finish_parked() -> void:
	for key in _parked.keys():
		var parts: PackedStringArray = key.split("_")
		var paint: Color = PARK_COLS[int(parts[1])] if parts[0] != "taxi" else Color(0.95, 0.78, 0.1)
		var mm: = MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = Car.make_mesh(parts[0], paint)
		var xfs: Array = _parked[key]
		mm.instance_count = xfs.size()
		for k in xfs.size():
			mm.set_instance_transform(k, xfs[k])
		var mi: = MultiMeshInstance3D.new()
		mi.multimesh = mm
		mi.material_override = MU.vc_material(0.3, 0.35)
		add_child(mi)




func _build_park(i: int, j: int) -> void:
	var c: = block_center(i, j)
	var g = Geo.new()
	var body: = _static_body()
	var inner: = B - 2.0 * SIDEWALK
	g.box(c + Vector3(0, 0.02, 0), Vector3(inner, 0.04, inner), Color(0.3, 0.5, 0.22))
	g.box(c + Vector3(0, 0.05, 0), Vector3(inner, 0.03, 2.2), Color(0.72, 0.66, 0.55))
	g.box(c + Vector3(0, 0.05, 0), Vector3(2.2, 0.03, inner), Color(0.72, 0.66, 0.55))

	g.cyl(c + Vector3(0, 0.35, 0), 4.2, 0.7, Color(0.72, 0.7, 0.66))
	g.cyl(c + Vector3(0, 0.64, 0), 3.8, 0.08, Color(0.25, 0.45, 0.6), Geo.STYLE_GLASS)
	g.box(c + Vector3(0, 1.6, 0), Vector3(1.4, 2.0, 1.4), Color(0.6, 0.58, 0.55))
	var bronze: = Color(0.35, 0.45, 0.38)
	g.box(c + Vector3(0, 3.3, 0), Vector3(0.5, 1.4, 0.35), bronze, Geo.STYLE_METAL)
	g.box(c + Vector3(0, 4.25, 0), Vector3(0.32, 0.4, 0.32), bronze, Geo.STYLE_METAL)
	g.box_rot(c + Vector3(0.4, 4.1, 0), Vector3(0.14, 0.9, 0.14), 0.0, bronze, Geo.STYLE_METAL, 0.0)
	g.box(c + Vector3(-0.35, 3.3, 0), Vector3(0.14, 0.8, 0.14), bronze, Geo.STYLE_METAL)
	_shape_cyl(body, c + Vector3(0, 0.35, 0), 4.2, 0.7)
	_shape_box(body, c + Vector3(0, 2.8, 0), Vector3(1.4, 4.2, 1.4))
	for t in 16:
		var a: = rng.randf() * TAU
		var r: = rng.randf_range(7.0, 13.5)
		var p: = c + Vector3(cos(a) * r, 0, sin(a) * r)
		if absf(p.x - c.x) < 2.0 or absf(p.z - c.z) < 2.0:
			continue
		_tree(g, body, p, rng.randf_range(3.5, 5.5))
	for k in 4:
		var yaw: = k * PI * 0.5
		var p: = c + Vector3(sin(yaw) * 6.0, 0, cos(yaw) * 6.0) + Vector3(cos(yaw), 0, -sin(yaw)) * 2.0
		_bench(g, body, p, yaw + PI)
		bench_spots.append({ "pos": p, "yaw": yaw + PI })

	var pg: = c + Vector3(9.0, 0, 9.0)
	g.box(pg + Vector3(0, 0.03, 0), Vector3(7.0, 0.06, 7.0), Color(0.85, 0.75, 0.5))
	g.box(pg + Vector3(-1.5, 1.0, 0), Vector3(1.2, 2.0, 1.2), Color(0.9, 0.3, 0.2))
	g.box_rot(pg + Vector3(0.2, 1.0, 0), Vector3(0.9, 0.08, 3.2), PI * 0.5, Color(0.95, 0.8, 0.1), Geo.STYLE_PLAIN, -0.55)
	for k in [-1.2, 1.2]:
		g.box(pg + Vector3(k, 1.2, 2.5), Vector3(0.1, 2.4, 0.1), Color(0.2, 0.4, 0.8), Geo.STYLE_METAL)
	g.box(pg + Vector3(0, 2.4, 2.5), Vector3(2.6, 0.1, 0.1), Color(0.2, 0.4, 0.8), Geo.STYLE_METAL)
	g.box(pg + Vector3(0, 0.6, 2.5), Vector3(0.6, 0.06, 0.3), Color(0.2, 0.2, 0.2))
	_shape_box(body, pg + Vector3(-1.5, 1.0, 0), Vector3(1.2, 2.0, 1.2))
	_street(g, body, i, j, "park")
	_commit(g, "Park_%d_%d" % [i, j])




func _init_lights() -> void:
	_light_mm = MultiMeshInstance3D.new()
	add_child(_light_mm)
	_light_mm.set_meta("xfs", [])


func _light_head(p: Vector3, axis: int, yaw: float) -> void:
	var xfs: Array = _light_mm.get_meta("xfs")
	xfs.append(Transform3D(Basis(Vector3.UP, yaw) * Basis.from_scale(Vector3(0.2, 0.2, 0.06)), p + Vector3(sin(yaw), 0, cos(yaw)) * 0.12))
	_light_axes.append(axis)


func _finish_lights() -> void:
	var xfs: Array = _light_mm.get_meta("xfs")
	var mm: = MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	var bm: = BoxMesh.new()
	bm.size = Vector3.ONE
	mm.mesh = bm
	mm.instance_count = xfs.size()
	for k in xfs.size():
		mm.set_instance_transform(k, xfs[k])
	_light_mm.multimesh = mm
	var mat: = StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.vertex_color_use_as_albedo = true
	_light_mm.material_override = mat
	_light_mm.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_update_lights(true)


func _update_lights(force: = false) -> void:
	var t: = fmod(light_time, 16.0)
	var phase: = int(t)
	if phase == _last_phase and not force:
		return
	_last_phase = phase
	var mm: = _light_mm.multimesh
	for k in mm.instance_count:
		var axis: = _light_axes[k]
		var c: = Color(0.95, 0.1, 0.08)
		if is_green(axis):
			c = Color(0.1, 1.0, 0.3)
		elif (axis == 0 and t >= 7.0 and t < 8.0) or (axis == 1 and t >= 15.0):
			c = Color(1.0, 0.75, 0.05)
		mm.set_instance_color(k, c)


func _process(delta: float) -> void:
	light_time += delta
	_update_lights()
	_update_debris(delta)




func _init_detachables() -> void:
	var defs: = {
		"ac": [[MU.box_xf(Vector3(0, 0, 0), Vector3(0.9, 0.6, 0.5)), Color(0.82, 0.83, 0.85)], [MU.box_xf(Vector3(0.2, 0, 0.26), Vector3(0.4, 0.4, 0.02)), Color(0.3, 0.3, 0.32)]],
		"pot": [[MU.box_xf(Vector3(0, 0, 0), Vector3(0.8, 0.28, 0.28)), Color(0.72, 0.36, 0.2)], [MU.box_xf(Vector3(0, 0.22, 0), Vector3(0.75, 0.2, 0.24)), Color(0.25, 0.55, 0.2)], [MU.box_xf(Vector3(0.2, 0.36, 0), Vector3(0.15, 0.12, 0.15)), Color(0.95, 0.3, 0.4)]],
		"dish": [[MU.box_xf(Vector3(0, 0, 0), Vector3(0.7, 0.7, 0.12)), Color(0.9, 0.9, 0.9)], [MU.box_xf(Vector3(0, 0, 0.3), Vector3(0.06, 0.06, 0.5)), Color(0.4, 0.4, 0.4)]],
		"antenna": [[MU.box_xf(Vector3(0, 1.2, 0), Vector3(0.06, 2.4, 0.06)), Color(0.5, 0.5, 0.52)], [MU.box_xf(Vector3(0, 2.0, 0), Vector3(1.2, 0.05, 0.05)), Color(0.5, 0.5, 0.52)], [MU.box_xf(Vector3(0, 1.6, 0), Vector3(0.9, 0.05, 0.05)), Color(0.5, 0.5, 0.52)]],
	}
	var sizes: = { "ac": Vector3(0.9, 0.6, 0.5), "pot": Vector3(0.8, 0.5, 0.3), "dish": Vector3(0.7, 0.7, 0.4), "antenna": Vector3(0.6, 2.4, 0.3) }
	var centers: = { "ac": Vector3.ZERO, "pot": Vector3(0, 0.1, 0), "dish": Vector3.ZERO, "antenna": Vector3(0, 1.2, 0) }
	for k in defs.keys():
		_det_types[k] = { "mesh": MU.merged_boxes(defs[k]), "size": sizes[k], "center": centers[k], "shapes": [] }
		_det_xfs[k] = []


func _add_det(kind: String, xf: Transform3D) -> void:
	var t: Dictionary = _det_types[kind]
	var arr: Array = _det_xfs[kind]
	var cs: = CollisionShape3D.new()
	var bs: = BoxShape3D.new()
	bs.size = t.size
	cs.shape = bs
	cs.transform = Transform3D(xf.basis, xf * (t.center as Vector3))
	cs.set_meta("det", [kind, arr.size()])
	_det_body.add_child(cs)
	t.shapes.append(cs)
	arr.append(xf)
	_det_alive += 1


func _finish_detachables() -> void:
	for k in _det_types.keys():
		var t: Dictionary = _det_types[k]
		var xfs: Array = _det_xfs[k]
		var mm: = MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = t.mesh
		mm.instance_count = xfs.size()
		for n in xfs.size():
			mm.set_instance_transform(n, xfs[n])
		var mi: = MultiMeshInstance3D.new()
		mi.multimesh = mm
		mi.material_override = MU.vc_material(0.6, 0.2)
		add_child(mi)
		t["mm"] = mi


func detachable_count() -> int:
	return _det_alive


func shape_meta(collider: Object, shape_idx: int) -> CollisionShape3D:
	if not (collider is CollisionObject3D):
		return null
	var co: = collider as CollisionObject3D
	var owner_id: = co.shape_find_owner(shape_idx)
	if owner_id < 0:
		return null
	var o = co.shape_owner_get_owner(owner_id)
	return o as CollisionShape3D


func detach(cs: CollisionShape3D, impulse: Vector3, owner: Node3D) -> bool:
	if cs == null or not cs.has_meta("det") or cs.disabled:
		return false
	var info: Array = cs.get_meta("det")
	var kind: String = info[0]
	var n: int = info[1]
	var t: Dictionary = _det_types[kind]
	var xf: Transform3D = _det_xfs[kind] [n]
	cs.set_deferred("disabled", true)
	(t.mm as MultiMeshInstance3D).multimesh.set_instance_transform(n, Transform3D(Basis.from_scale(Vector3.ONE * 0.0001), xf.origin))
	_det_alive -= 1
	var rb: = RigidBody3D.new()
	rb.mass = 6.0 if kind != "pot" else 4.0
	rb.collision_layer = 2
	rb.collision_mask = 1 | 2 | 4 | 8 | 32
	rb.contact_monitor = true
	rb.max_contacts_reported = 3
	var rcs: = CollisionShape3D.new()
	var bs: = BoxShape3D.new()
	bs.size = t.size
	rcs.shape = bs
	rcs.position = t.center
	rb.add_child(rcs)
	var mi: = MeshInstance3D.new()
	mi.mesh = t.mesh
	mi.material_override = MU.vc_material(0.6, 0.2)
	rb.add_child(mi)
	add_child(rb)
	rb.global_transform = xf
	rb.apply_central_impulse(impulse * rb.mass)
	rb.apply_torque_impulse(Vector3(randf_range(-2, 2), randf_range(-2, 2), randf_range(-2, 2)))
	rb.set_meta("owner", owner)
	rb.set_meta("kind", kind)
	rb.body_entered.connect(_on_debris_hit.bind(rb))
	_debris.append([rb, 12.0])
	if _debris.size() > 24:
		var old: Array = _debris.pop_front()
		if is_instance_valid(old[0]):
			old[0].queue_free()
	return true


func _on_debris_hit(body: Node, rb: RigidBody3D) -> void:
	if rb.linear_velocity.length() < 3.0:
		return
	var owner = rb.get_meta("owner")
	if body.has_method("on_hit_by_object"):
		body.on_hit_by_object(rb.linear_velocity, owner)
	elif body.has_method("_panic") and not body.is_crashed():
		body._panic(Vector3.ZERO, "spadający przedmiot")
		if main:
			main.add_score(owner, 40, "auto")
	if main and rb.get_meta("kind") == "pot" and not rb.has_meta("smashed"):
		rb.set_meta("smashed", true)
		main.sfx.play("smash", 1.0, -6.0)


func _update_debris(delta: float) -> void:
	var keep: Array = []
	for d in _debris:
		d[1] -= delta
		if not is_instance_valid(d[0]):
			continue
		if d[1] <= 0.0:
			d[0].queue_free()
		else:
			keep.append(d)
	_debris = keep
	for s in _shards:
		if s.visible:
			var t: float = s.get_meta("t") - delta
			s.set_meta("t", t)
			if t <= 0.0:
				s.visible = false
				s.freeze = true
				s.global_position = Vector3(0, -50, 0)




func _init_breakage() -> void:
	_broken_mm = MultiMeshInstance3D.new()
	var mm: = MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	var q: = QuadMesh.new()
	q.size = Vector2(1.3, 2.0)
	mm.mesh = q
	mm.instance_count = 200
	mm.visible_instance_count = 0
	_broken_mm.multimesh = mm
	var mat: = StandardMaterial3D.new()
	mat.albedo_texture = _broken_texture()
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
	mat.alpha_scissor_threshold = 0.5
	mat.roughness = 0.2
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	_broken_mm.material_override = mat
	_broken_mm.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_broken_mm.custom_aabb = AABB(Vector3(-1000, -50, -1000), Vector3(2000, 600, 2000))
	add_child(_broken_mm)
	var shard_mesh: = BoxMesh.new()
	shard_mesh.size = Vector3(0.18, 0.02, 0.12)
	var smat: = StandardMaterial3D.new()
	smat.albedo_color = Color(0.7, 0.85, 0.95)
	smat.metallic = 0.6
	smat.roughness = 0.05
	shard_mesh.material = smat
	var sshape: = BoxShape3D.new()
	sshape.size = shard_mesh.size
	for k in 36:
		var rb: = RigidBody3D.new()
		rb.mass = 0.2
		rb.collision_layer = 64
		rb.collision_mask = 1
		rb.freeze = true
		rb.visible = false
		var cs: = CollisionShape3D.new()
		cs.shape = sshape
		rb.add_child(cs)
		var mi: = MeshInstance3D.new()
		mi.mesh = shard_mesh
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		rb.add_child(mi)
		rb.set_meta("t", 0.0)
		add_child(rb)
		rb.global_position = Vector3(0, -50, 0)
		_shards.append(rb)


func break_window(pos: Vector3, n: Vector3, owner: Node3D) -> bool:

	if absf(n.y) > 0.4 or pos.y < 1.0:
		return false
	var mm: = _broken_mm.multimesh
	var nn: = Vector3(n.x, 0, n.z).normalized()
	var b: = Basis.looking_at(-nn, Vector3.UP)
	mm.set_instance_transform(_broken_i, Transform3D(b, pos + nn * 0.04))
	_broken_i = (_broken_i + 1) % mm.instance_count
	mm.visible_instance_count = mini(mm.instance_count, maxi(mm.visible_instance_count, _broken_i if _broken_i > 0 else mm.instance_count))
	broken_windows += 1
	for k in 6:
		var s: = _shards[_shard_i]
		_shard_i = (_shard_i + 1) % _shards.size()
		s.visible = true
		s.freeze = false
		s.global_position = pos + nn * 0.2 + Vector3(randf_range(-0.5, 0.5), randf_range(-0.6, 0.6), randf_range(-0.5, 0.5))
		s.linear_velocity = nn * randf_range(1.5, 4.0) + Vector3(randf_range(-1, 1), randf_range(0, 2), randf_range(-1, 1))
		s.angular_velocity = Vector3(randf_range(-8, 8), randf_range(-8, 8), randf_range(-8, 8))
		s.set_meta("t", 4.0)
	if main:
		main.sfx.play("glass", randf_range(0.9, 1.15), -4.0)
		main.add_score(owner, 15, "szyba")
		main.popup(pos + nn * 1.0, "SZYBA!", Color(0.7, 0.9, 1))
	return true


func static_hit(collider: Object, shape_idx: int, pos: Vector3, n: Vector3, power: float, owner: Node3D, by_pigeon: bool) -> void:

	var cs: = shape_meta(collider, shape_idx)
	if cs and cs.has_meta("det"):
		if power > 9.0 or not by_pigeon:
			if detach(cs, -n * 2.0 + Vector3(0, 1.5, 0) + (owner.velocity * 0.15 if by_pigeon else Vector3.ZERO), owner):
				if main:
					main.add_score(owner, 20, "odpadło")
					main.popup(pos + Vector3(0, 1, 0), "LECI!", Color(1, 0.8, 0.4))
					main.sfx.play("bonk", 0.7, -6.0)
		return
	if cs and cs.has_meta("parked"):
		if main:
			main.parked_alarm(pos, owner)
		return
	if cs and cs.has_meta("bldg") and (power > 17.0 or not by_pigeon):
		break_window(pos, n, owner)


func blast_detach(pos: Vector3, radius: float, owner: Node3D) -> void:

	var space: = get_world_3d().direct_space_state
	var q: = PhysicsShapeQueryParameters3D.new()
	var sh: = SphereShape3D.new()
	sh.radius = radius
	q.shape = sh
	q.transform = Transform3D(Basis.IDENTITY, pos)
	q.collision_mask = 1
	for r in space.intersect_shape(q, 16):
		if r.collider == _det_body:
			var cs: = shape_meta(_det_body, r.shape)
			if cs:
				detach(cs, (cs.global_position - pos).normalized() * 3.0 + Vector3(0, 2, 0), owner)


func _broken_texture() -> ImageTexture:
	var w: = 64
	var h: = 96
	var img: = Image.create(w, h, false, Image.FORMAT_RGBA8)
	var rng2: = RandomNumberGenerator.new()
	rng2.seed = 99
	var cx: = 32.0
	var cy: = 44.0
	for y in h:
		for x in w:
			var d: = Vector2(x - cx, (y - cy) * 0.75)
			var ang: = atan2(d.y, d.x)
			var jag: = 13.0 + 7.0 * sin(ang * 7.0) + 4.0 * sin(ang * 13.0 + 1.0)
			var r: = d.length()
			var edge: = x < 3 or x > w - 4 or y < 3 or y > h - 4
			if edge:
				img.set_pixel(x, y, Color(0.92, 0.9, 0.86, 1))
			elif r < jag:
				img.set_pixel(x, y, Color(0.03, 0.03, 0.04, 1))
			elif fmod(ang * 6.0 / PI + 10.0, 1.0) < 0.06 and r < 40.0:
				img.set_pixel(x, y, Color(0.95, 0.97, 1, 1))
			else:
				img.set_pixel(x, y, Color(0, 0, 0, 0))
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)


func set_interiors(on: bool) -> void:
	_city_mat.set_shader_parameter("interiors", on)
