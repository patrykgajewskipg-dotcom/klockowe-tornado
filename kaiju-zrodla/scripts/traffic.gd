extends Node3D
## Ruch uliczny: samochody, autobusy i ciężarówki jadące ulicami. Uciekają przed potworem,
## zostają zmiażdżone (wrak + pożar), można je chwycić i rzucić.

var mm: MultiMesh
var cars: Array = []
var rng := RandomNumberGenerator.new()
var crushed := 0

func setup(quality: int) -> void:
	var n: int = [260, 180, 110][quality]
	var mesh := _car_mesh()
	mm = MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = mesh
	mm.instance_count = n
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	var nb: int = G.city.nb
	for k in n:
		var axis := rng.randi() % 2
		var line := rng.randi_range(0, nb - 1)
		var dirv := 1 if rng.randf() < 0.5 else -1
		var big := rng.randf() < 0.12
		var c := {
			"axis": axis, "line": line, "dir": dirv, "s": rng.randf_range(-G.city.half, G.city.half),
			"v": rng.randf_range(9, 16), "alive": true, "big": big, "flee": 0.0,
			"col": Color.from_hsv(rng.randf(), rng.randf_range(0.2, 0.8), rng.randf_range(0.35, 0.9)) if not big else Color(0.9, 0.75, 0.15),
			"wreck": Transform3D(),
		}
		cars.append(c)
		mm.set_instance_color(k, c.col)

func _car_mesh() -> ArrayMesh:
	var am := ArrayMesh.new()
	var mat := StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo = true
	mat.metallic = 0.5
	mat.roughness = 0.35
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	_box(st, Vector3(0, 0.95, 0), Vector3(2.0, 0.9, 4.6), Color(1, 1, 1))
	_box(st, Vector3(0, 1.75, -0.2), Vector3(1.8, 0.75, 2.4), Color(0.25, 0.3, 0.35))
	for x in [-0.95, 0.95]:
		for z in [-1.4, 1.4]:
			_box(st, Vector3(x, 0.4, z), Vector3(0.35, 0.8, 0.8), Color(0.05, 0.05, 0.05))
	_box(st, Vector3(0, 1.0, 2.31), Vector3(1.6, 0.25, 0.05), Color(1.6, 1.5, 1.2))
	_box(st, Vector3(0, 1.0, -2.31), Vector3(1.6, 0.25, 0.05), Color(1.2, 0.1, 0.05))
	st.generate_normals()
	st.set_material(mat)
	return st.commit(am)

func _box(st: SurfaceTool, c: Vector3, s: Vector3, col: Color) -> void:
	var bm := BoxMesh.new()
	bm.size = s
	var arr := bm.get_mesh_arrays()
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var idx: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
	for i in idx:
		st.set_color(col)
		st.add_vertex(v[i] + c)

func _line_coord(line: int, dirv: int) -> float:
	# środek jezdni + przesunięcie na prawy pas
	return -G.city.half + line * G.city.BLOCK + G.city.ROAD * 0.5 + 4.0 * dirv

func update(dt: float, mon) -> void:
	var mp: Vector3 = mon.global_position if mon else Vector3(9999, 0, 9999)
	var h: float = G.city.half
	for k in cars.size():
		var c: Dictionary = cars[k]
		if not c.alive:
			continue
		var lc := _line_coord(c.line, c.dir)
		var pos := Vector3(lc, 0, c.s) if c.axis == 0 else Vector3(c.s, 0, lc)
		var d := Vector2(pos.x - mp.x, pos.z - mp.z).length()
		var v: float = c.v
		if d < 320.0 or c.flee > 0.0:
			# uciekaj: jedź w stronę przeciwną do potwora
			var away := signf(c.s - (mp.z if c.axis == 0 else mp.x))
			if away != 0.0 and away != c.dir:
				c.dir = int(away)
			v = 28.0
			c.flee = maxf(0.0, c.flee - dt)
		c.s += c.dir * v * dt
		if c.s > h + 20.0: c.s = -h - 10.0
		elif c.s < -h - 20.0: c.s = h + 10.0
		lc = _line_coord(c.line, c.dir)
		pos = Vector3(lc, 0, c.s) if c.axis == 0 else Vector3(c.s, 0, lc)
		var yaw := (0.0 if c.dir > 0 else PI) if c.axis == 0 else (PI * 0.5 if c.dir > 0 else -PI * 0.5)
		var sc := Vector3(1.6, 1.8, 2.6) if c.big else Vector3.ONE
		mm.set_instance_transform(k, Transform3D(Basis(Vector3.UP, yaw).scaled(sc), pos))

func _car_pos(c: Dictionary) -> Vector3:
	var lc := _line_coord(c.line, c.dir)
	return Vector3(lc, 0, c.s) if c.axis == 0 else Vector3(c.s, 0, lc)

func crush(p: Vector3, r: float) -> void:
	for k in cars.size():
		var c: Dictionary = cars[k]
		if not c.alive: continue
		var q := _car_pos(c)
		if Vector2(q.x - p.x, q.z - p.z).length() < r and p.y < 40.0 + r:
			_wreck(k, q)

func _wreck(k: int, q: Vector3) -> void:
	var c: Dictionary = cars[k]
	c.alive = false
	crushed += 1
	var t := Transform3D(Basis.from_euler(Vector3(rng.randf_range(-0.4, 0.4), rng.randf() * TAU, PI if rng.randf() < 0.3 else rng.randf_range(-0.3, 0.3))).scaled(Vector3(1.1, 0.45, 1.0)), q + Vector3(0, 0.6, 0))
	mm.set_instance_transform(k, t)
	mm.set_instance_color(k, Color(0.07, 0.065, 0.06))
	if rng.randf() < 0.35:
		G.fx.explosion(q + Vector3(0, 2, 0), 6.0, rng.randf() < 0.4)
		G.fx.fire(q + Vector3(0, 1.5, 0), 3.0, 8.0)
	G.add_score(40, q, "")

func scare(p: Vector3, r: float) -> void:
	for c in cars:
		if c.alive and _car_pos(c).distance_to(p) < r: c.flee = 6.0

func take_nearest(p: Vector3, r: float):
	var best := -1
	var bd := r
	for k in cars.size():
		if not cars[k].alive: continue
		var d := Vector2(_car_pos(cars[k]).x - p.x, _car_pos(cars[k]).z - p.z).length()
		if d < bd: bd = d; best = k
	if best < 0: return null
	cars[best].alive = false
	mm.set_instance_transform(best, Transform3D(Basis.from_scale(Vector3(0.001, 0.001, 0.001)), Vector3(0, -100, 0)))
	return "car"
