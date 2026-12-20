extends MultiMeshInstance3D



var main
const MAX: = 400


func _ready() -> void:
	var mm: = MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	var q: = QuadMesh.new()
	q.size = Vector2.ONE
	q.orientation = PlaneMesh.FACE_Y
	mm.mesh = q
	mm.instance_count = MAX
	mm.visible_instance_count = 0
	multimesh = mm
	var m: = StandardMaterial3D.new()
	m.albedo_texture = _tex()
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.albedo_color = Color(0, 0, 0, 0.55)
	m.render_priority = -1
	material_override = m
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	custom_aabb = AABB(Vector3(-1000, -10, -1000), Vector3(2000, 100, 2000))


func _process(_dt: float) -> void:
	if main == null or not main._started:
		return
	var mm: = multimesh
	var k: = 0
	var cams: Array = []
	for c in main.cams:
		if c.is_inside_tree():
			cams.append(c.global_position)
	for n in main.npcs:
		if k >= MAX:
			break
		if n.state == n.S.DOWN:
			continue
		var p: Vector3 = n.global_position
		if not _near(p, cams, 70.0):
			continue
		mm.set_instance_transform(k, Transform3D(Basis.from_scale(Vector3(0.9, 1, 0.9) * n._scale_f), Vector3(p.x, 0.03, p.z)))
		k += 1
	for c in main.cars:
		if k >= MAX:
			break
		var p: Vector3 = c.global_position
		if not _near(p, cams, 120.0) or (c.is_crashed() and absf(c.global_basis.y.y) < 0.7):
			continue
		var b: = Basis(Vector3.UP, c.global_rotation.y) * Basis.from_scale(Vector3(float(c.dims.W) + 0.6, 1, float(c.dims.L) + 0.6))
		mm.set_instance_transform(k, Transform3D(b, Vector3(p.x, 0.035, p.z)))
		k += 1
	var space: PhysicsDirectSpaceState3D = main.space
	for pg in main.pigeons:
		if k >= MAX or space == null:
			break
		var q: = PhysicsRayQueryParameters3D.create(pg.global_position + Vector3(0, 0.2, 0), pg.global_position + Vector3(0, -40, 0), 1)
		var hit: = space.intersect_ray(q)
		if hit:
			var h: float = pg.global_position.y - hit.position.y
			var s: = clampf(0.7 - h * 0.012, 0.25, 0.7)
			mm.set_instance_transform(k, Transform3D(Basis.from_scale(Vector3(s, 1, s)), hit.position + Vector3(0, 0.04, 0)))
			k += 1
	mm.visible_instance_count = k


func _near(p: Vector3, cams: Array, r: float) -> bool:
	for c in cams:
		if p.distance_squared_to(c) < r * r:
			return true
	return false


func _tex() -> ImageTexture:
	var sz: = 32
	var img: = Image.create(sz, sz, false, Image.FORMAT_RGBA8)
	for y in sz:
		for x in sz:
			var d: = Vector2(x - 15.5, y - 15.5).length() / 15.5
			img.set_pixel(x, y, Color(1, 1, 1, clampf(1.0 - d, 0.0, 1.0) ** 1.5))
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)
