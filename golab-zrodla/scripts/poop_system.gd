extends Node3D



class Proj:
	var p: Vector3
	var v: Vector3
	var s: float
	var owner: Node3D
	var kind: int
	var life: = 0.0

const MAX_PROJ: = 256
const MAX_SPLATS: = 64
const MAX_STATIC_SPLATS: = 600
const CELL: = 2.0

var main
var proj: Array[Proj] = []
var hits: = 0
var _mm: MultiMeshInstance3D
var _splats: Array[MeshInstance3D] = []
var _splat_i: = 0
var _splat_mesh: QuadMesh
var _splat_mat: StandardMaterial3D
var _static_mm: MultiMeshInstance3D
var _static_i: = 0
var _ground: = { }
var _ground_count: = 0
var _fx: Array[CPUParticles3D] = []
var _fx_i: = 0


func _ready() -> void:
	_mm = MultiMeshInstance3D.new()
	var m: = MultiMesh.new()
	m.transform_format = MultiMesh.TRANSFORM_3D
	var sm: = SphereMesh.new()
	sm.radius = 0.07
	sm.height = 0.14
	sm.radial_segments = 8
	sm.rings = 4
	var pm: = StandardMaterial3D.new()
	pm.albedo_color = Color(0.93, 0.93, 0.86)
	pm.roughness = 0.3
	sm.material = pm
	m.mesh = sm
	m.instance_count = MAX_PROJ
	m.visible_instance_count = 0
	_mm.multimesh = m
	_mm.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_mm.custom_aabb = AABB(Vector3(-1000, -50, -1000), Vector3(2000, 600, 2000))
	add_child(_mm)

	_splat_mesh = QuadMesh.new()
	_splat_mesh.size = Vector2.ONE
	_splat_mat = StandardMaterial3D.new()
	_splat_mat.albedo_texture = _make_splat_texture()
	_splat_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
	_splat_mat.alpha_scissor_threshold = 0.5
	_splat_mat.roughness = 0.25
	_splat_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	for i in MAX_SPLATS:
		_splats.append(_new_splat())
	_static_mm = MultiMeshInstance3D.new()
	var smm: = MultiMesh.new()
	smm.transform_format = MultiMesh.TRANSFORM_3D
	smm.mesh = _splat_mesh
	smm.instance_count = MAX_STATIC_SPLATS
	smm.visible_instance_count = 0
	_static_mm.multimesh = smm
	_static_mm.material_override = _splat_mat
	_static_mm.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_static_mm.custom_aabb = AABB(Vector3(-1000, -50, -1000), Vector3(2000, 600, 2000))
	add_child(_static_mm)
	for i in 10:
		var p: = CPUParticles3D.new()
		p.emitting = false
		p.one_shot = true
		p.amount = 12
		p.lifetime = 0.5
		p.explosiveness = 1.0
		p.direction = Vector3.UP
		p.spread = 70.0
		p.initial_velocity_min = 2.0
		p.initial_velocity_max = 5.0
		p.gravity = Vector3(0, -15, 0)
		p.scale_amount_min = 0.5
		p.scale_amount_max = 1.2
		var dm: = SphereMesh.new()
		dm.radius = 0.04
		dm.height = 0.08
		dm.radial_segments = 6
		dm.rings = 3
		dm.material = pm
		p.mesh = dm
		add_child(p)
		_fx.append(p)


func spawn(pos: Vector3, vel: Vector3, size: float, owner: Node3D, kind: int) -> void:
	if proj.size() >= MAX_PROJ:
		proj.pop_front()
	var pr: = Proj.new()
	pr.p = pos
	pr.v = vel
	pr.s = size
	pr.owner = owner
	pr.kind = kind
	proj.append(pr)


func _physics_process(dt: float) -> void:
	var space: = get_world_3d().direct_space_state
	var alive: Array[Proj] = []
	for pr in proj:
		pr.v.y -= 22.0 * dt
		pr.v *= 1.0 - 0.12 * dt
		var np: = pr.p + pr.v * dt
		var q: = PhysicsRayQueryParameters3D.create(pr.p, np, 1 | 2 | 4 | 8 | 32)
		if is_instance_valid(pr.owner):
			q.exclude = [pr.owner.get_rid()]
		var hit: = space.intersect_ray(q)
		if hit:
			_impact(pr, hit)
			continue
		pr.p = np
		pr.life += dt
		if pr.life < 8.0:
			alive.append(pr)
	proj = alive
	var m: = _mm.multimesh
	m.visible_instance_count = proj.size()
	for k in proj.size():
		var pr: = proj[k]
		var sc: = pr.s
		m.set_instance_transform(k, Transform3D(Basis.from_scale(Vector3(sc, sc * 1.4, sc)), pr.p))
	_age_ground(dt)


func _impact(pr: Proj, hit: Dictionary) -> void:
	hits += 1
	var col: Object = hit.collider
	var pos: Vector3 = hit.position
	var n: Vector3 = hit.normal
	var big: = pr.kind == 1
	_place_splat(pos, n, col, pr.s * (1.9 if big else 0.75))
	_burst(pos, big)
	if col is StaticBody3D and n.y > 0.7:
		_add_ground(pos, pr.owner)
	if col is StaticBody3D and main:
		var cs: CollisionShape3D = main.city.shape_meta(col, hit.shape)
		if cs and cs.has_meta("parked"):
			main.parked_alarm(pos, pr.owner)
		elif big:
			main.city.static_hit(col, hit.shape, pos, n, 0.0, pr.owner, false)
	if col and col.has_method("on_poop_hit"):
		col.on_poop_hit(pos, pr.v, pr.s, pr.owner, big)
	elif col is RigidBody3D:
		var rb: = col as RigidBody3D
		rb.apply_impulse(pr.v * 0.08 * pr.s * (8.0 if big else 1.0), pos - rb.global_position)
	if big:
		_area_blast(pos, 4.0, pr.owner)
		if main:
			main.city.blast_detach(pos, 3.0, pr.owner)
	if main:
		main.on_poop_impact(pr.owner, col, pos, big)


func _area_blast(pos: Vector3, radius: float, owner: Node3D) -> void:
	var space: = get_world_3d().direct_space_state
	var q: = PhysicsShapeQueryParameters3D.new()
	var sh: = SphereShape3D.new()
	sh.radius = radius
	q.shape = sh
	q.transform = Transform3D(Basis.IDENTITY, pos)
	q.collision_mask = 2 | 4 | 8 | 32
	for r in space.intersect_shape(q, 32):
		var c: Object = r.collider
		if c.has_method("on_blast"):
			c.on_blast(pos, owner)
		elif c is RigidBody3D:
			var rb: = c as RigidBody3D
			var away: = (rb.global_position - pos)
			away.y = maxf(away.y, 0.5)
			rb.apply_central_impulse(away.normalized() * rb.mass * 6.0)


func _new_splat() -> MeshInstance3D:
	var s: = MeshInstance3D.new()
	s.mesh = _splat_mesh
	s.material_override = _splat_mat
	s.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	s.visible = false
	add_child(s)
	return s


func _splat_basis(n: Vector3, size: float) -> Basis:
	var up: = Vector3.FORWARD if absf(n.y) > 0.9 else Vector3.UP
	var b: = Basis.looking_at(-n, up)
	b = b.rotated(n, randf() * TAU)
	return b * Basis.from_scale(Vector3(size, size, 1.0))


func _place_splat(pos: Vector3, n: Vector3, col: Object, size: float) -> void:
	var b: = _splat_basis(n, size)
	if col == null or col is StaticBody3D:
		var mm: = _static_mm.multimesh
		mm.set_instance_transform(_static_i, Transform3D(b, pos + n * 0.025))
		_static_i = (_static_i + 1) % MAX_STATIC_SPLATS
		mm.visible_instance_count = maxi(mm.visible_instance_count, _static_i if _static_i > 0 else MAX_STATIC_SPLATS)
		return
	var s: = _splats[_splat_i]
	if not is_instance_valid(s):
		s = _new_splat()
		_splats[_splat_i] = s
	_splat_i = (_splat_i + 1) % MAX_SPLATS
	var parent: = col as Node
	if s.get_parent() != parent:
		s.get_parent().remove_child(s)
		parent.add_child(s)
	s.global_transform = Transform3D(b, pos + n * 0.025)
	s.visible = true


func _burst(pos: Vector3, big: bool) -> void:
	var p: = _fx[_fx_i]
	_fx_i = (_fx_i + 1) % _fx.size()
	p.global_position = pos
	p.amount = 24 if big else 10
	p.restart()
	p.emitting = true


func _cell(p: Vector3) -> Vector2i:
	return Vector2i(floori(p.x / CELL), floori(p.z / CELL))


func _add_ground(pos: Vector3, owner: Node3D) -> void:
	var c: = _cell(pos)
	if not _ground.has(c):
		_ground[c] = []
	_ground[c].append([pos, owner, 0.0])
	_ground_count += 1


func _age_ground(dt: float) -> void:

	if Engine.get_physics_frames() % 30 != 0:
		return
	var dead: = []
	for c in _ground.keys():
		var arr: Array = _ground[c]
		for e in arr:
			e[2] += dt * 30.0
		var before: = arr.size()
		arr = arr.filter(func (e): return e[2] < 40.0)
		_ground_count -= before - arr.size()
		_ground[c] = arr
		if arr.is_empty():
			dead.append(c)
	for c in dead:
		_ground.erase(c)


func ground_splat_near(pos: Vector3, r: float):

	var c: = _cell(pos)
	for dx in range(-1, 2):
		for dz in range(-1, 2):
			var k: = Vector2i(c.x + dx, c.y + dz)
			if not _ground.has(k):
				continue
			for e in _ground[k]:
				var p: Vector3 = e[0]
				if Vector2(p.x - pos.x, p.z - pos.z).length() < r:
					return e[1] if is_instance_valid(e[1]) else self
	return null


func ground_count() -> int:
	return _ground_count


func _make_splat_texture() -> ImageTexture:
	var sz: = 64
	var img: = Image.create(sz, sz, false, Image.FORMAT_RGBA8)
	var rng: = RandomNumberGenerator.new()
	rng.seed = 7
	var blobs: = []
	for i in 7:
		blobs.append([Vector2(rng.randf_range(18, 46), rng.randf_range(18, 46)), rng.randf_range(5, 13)])
	for y in sz:
		for x in sz:
			var p: = Vector2(x, y)
			var inside: = p.distance_to(Vector2(32, 32)) < 15.0
			for bl in blobs:
				if p.distance_to(bl[0]) < bl[1]:
					inside = true
			if not inside:
				img.set_pixel(x, y, Color(1, 1, 1, 0))
				continue
			var d: = p.distance_to(Vector2(32, 32)) / 22.0
			var c: = Color(0.95, 0.95, 0.9).lerp(Color(0.35, 0.38, 0.28), clampf(1.0 - d * 1.6, 0.0, 1.0) * 0.8)
			img.set_pixel(x, y, Color(c.r, c.g, c.b, 1.0))
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)
