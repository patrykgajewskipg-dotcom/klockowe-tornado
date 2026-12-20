extends RigidBody3D



const MU: = preload ("res://scripts/mesh_util.gd")

var main
var patrons: Array = []
var flipped: = false
static var _mesh: ArrayMesh


func _ready() -> void:
	mass = 18.0
	collision_layer = 2
	collision_mask = 1 | 2 | 8 | 32
	freeze_mode = RigidBody3D.FREEZE_MODE_STATIC
	freeze = true
	var cs: = CollisionShape3D.new()
	var bs: = BoxShape3D.new()
	bs.size = Vector3(1.0, 0.8, 1.0)
	cs.shape = bs
	cs.position.y = 0.4
	add_child(cs)
	var cs2: = CollisionShape3D.new()
	var bs2: = BoxShape3D.new()
	bs2.size = Vector3(2.4, 0.3, 2.4)
	cs2.shape = bs2
	cs2.position.y = 2.35
	add_child(cs2)
	if _mesh == null:
		var cyl: = CylinderMesh.new()
		cyl.top_radius = 0.5
		cyl.bottom_radius = 0.5
		cyl.height = 1.0
		cyl.radial_segments = 10
		var cone: = CylinderMesh.new()
		cone.top_radius = 0.05
		cone.bottom_radius = 0.5
		cone.height = 1.0
		cone.radial_segments = 10
		var box: = BoxMesh.new()
		box.size = Vector3.ONE
		var cols: = [Color(0.85, 0.2, 0.2), Color(0.95, 0.95, 0.9)]
		_mesh = MU.merged_meshes([
			[cyl, Transform3D(Basis.from_scale(Vector3(1.0, 0.05, 1.0)), Vector3(0, 0.75, 0)), Color(0.95, 0.95, 0.93)],
			[cyl, Transform3D(Basis.from_scale(Vector3(0.08, 0.75, 0.08)), Vector3(0, 0.37, 0)), Color(0.2, 0.2, 0.2)],
			[cyl, Transform3D(Basis.from_scale(Vector3(0.5, 0.03, 0.5)), Vector3(0, 0.02, 0)), Color(0.2, 0.2, 0.2)],
			[cyl, Transform3D(Basis.from_scale(Vector3(0.05, 1.7, 0.05)), Vector3(0, 1.55, 0)), Color(0.9, 0.9, 0.9)],
			[cone, Transform3D(Basis.from_scale(Vector3(2.6, 0.55, 2.6)), Vector3(0, 2.4, 0)), cols[0]],
			[cyl, Transform3D(Basis.from_scale(Vector3(2.62, 0.12, 2.62)), Vector3(0, 2.12, 0)), cols[1]],
			[cyl, Transform3D(Basis.from_scale(Vector3(0.3, 0.02, 0.3)), Vector3(0.2, 0.79, 0.1)), Color(1, 1, 1)],
			[box, Transform3D(Basis.from_scale(Vector3(0.12, 0.05, 0.12)), Vector3(0.2, 0.82, 0.1)), Color(0.75, 0.45, 0.2)],
			[cyl, Transform3D(Basis.from_scale(Vector3(0.3, 0.02, 0.3)), Vector3(-0.2, 0.79, -0.12)), Color(1, 1, 1)],
			[cyl, Transform3D(Basis.from_scale(Vector3(0.08, 0.1, 0.08)), Vector3(-0.05, 0.83, 0.25)), Color(0.4, 0.2, 0.1)],
		])
	var mi: = MeshInstance3D.new()
	mi.mesh = _mesh
	mi.material_override = MU.vc_material(0.6)
	mi.visibility_range_end = 120.0
	add_child(mi)


func on_poop_hit(pos: Vector3, vel: Vector3, size: float, owner: Node3D, big: bool) -> void:
	if flipped:
		return
	var local: = to_local(pos)
	if local.y > 1.8:
		main.add_score(owner, 5, "parasol")
		main.popup(pos + Vector3(0, 0.8, 0), "PLASK!", Color(1, 1, 1))
		if not big:
			return
	main.add_score(owner, 30, "jedzenie")
	main.popup(global_position + Vector3(0, 2.8, 0), "W ZUPIE?!", Color(1, 0.7, 0.3))
	_flip(vel * size * 0.4, owner)


func on_blast(pos: Vector3, owner: Node3D) -> void:
	_flip((global_position - pos).normalized() * 6.0, owner)


func _flip(push: Vector3, owner: Node3D) -> void:
	if flipped:
		return
	flipped = true
	freeze = false
	apply_central_impulse((push + Vector3(randf_range(-2, 2), 4.0, randf_range(-2, 2))) * mass * 0.3)
	apply_torque_impulse(Vector3(randf_range(-30, 30), 0, randf_range(-30, 30)))
	main.chain_event("stolik")
	for p in patrons:
		if is_instance_valid(p):
			p.on_poop_hit(global_position, Vector3.ZERO, 0.5, owner, false)
