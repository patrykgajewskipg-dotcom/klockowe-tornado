extends Node3D



signal finished(rest_position: Vector3)

const LIFETIME: = 6.0

var parts: Array[RigidBody3D] = []
var _t: = 0.0
var _pelvis: RigidBody3D


func setup(xf: Transform3D, scale_f: float, body_mat: Material, skin_mat: Material, impulse: Vector3) -> void:
	global_transform = Transform3D(Basis.IDENTITY, xf.origin)
	var b: = xf.basis.orthonormalized()
	var s: = scale_f
	_pelvis = _part(b, Vector3(0, 0.95, 0) * s, Vector3(0.36, 0.25, 0.22) * s, body_mat, 12.0)
	var torso: = _part(b, Vector3(0, 1.35, 0) * s, Vector3(0.42, 0.5, 0.24) * s, body_mat, 16.0)
	var head: = _part(b, Vector3(0, 1.75, 0) * s, Vector3(0.24, 0.26, 0.24) * s, skin_mat, 5.0)
	var arm_l: = _part(b, Vector3(0.32, 1.32, 0) * s, Vector3(0.12, 0.55, 0.12) * s, body_mat, 3.0)
	var arm_r: = _part(b, Vector3(-0.32, 1.32, 0) * s, Vector3(0.12, 0.55, 0.12) * s, body_mat, 3.0)
	var leg_l: = _part(b, Vector3(0.11, 0.45, 0) * s, Vector3(0.15, 0.8, 0.15) * s, body_mat, 7.0)
	var leg_r: = _part(b, Vector3(-0.11, 0.45, 0) * s, Vector3(0.15, 0.8, 0.15) * s, body_mat, 7.0)
	_pin(_pelvis, torso, b * (Vector3(0, 1.12, 0) * s))
	_pin(torso, head, b * (Vector3(0, 1.6, 0) * s))
	_pin(torso, arm_l, b * (Vector3(0.28, 1.58, 0) * s))
	_pin(torso, arm_r, b * (Vector3(-0.28, 1.58, 0) * s))
	_pin(_pelvis, leg_l, b * (Vector3(0.11, 0.85, 0) * s))
	_pin(_pelvis, leg_r, b * (Vector3(-0.11, 0.85, 0) * s))
	for p in parts:
		p.apply_central_impulse(impulse * p.mass * 0.12 + Vector3(randf_range(-1, 1), randf_range(0, 1), randf_range(-1, 1)) * p.mass * 0.6)
	torso.apply_torque_impulse(Vector3(randf_range(-6, 6), randf_range(-3, 3), randf_range(-6, 6)))


func _part(b: Basis, local: Vector3, size: Vector3, mat: Material, mass: float) -> RigidBody3D:
	var rb: = RigidBody3D.new()
	rb.mass = mass
	rb.collision_layer = 32
	rb.collision_mask = 1 | 2 | 8 | 32
	rb.linear_damp = 0.1
	rb.angular_damp = 0.8
	var cs: = CollisionShape3D.new()
	var sh: = BoxShape3D.new()
	sh.size = size
	cs.shape = sh
	rb.add_child(cs)
	var mi: = MeshInstance3D.new()
	var bm: = BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	mi.material_override = mat
	rb.add_child(mi)
	add_child(rb)
	rb.global_transform = Transform3D(b, global_position + b * local)
	parts.append(rb)
	return rb


func _pin(a: RigidBody3D, b: RigidBody3D, world_offset: Vector3) -> void:
	var j: = PinJoint3D.new()
	add_child(j)
	j.global_position = global_position + world_offset
	j.node_a = j.get_path_to(a)
	j.node_b = j.get_path_to(b)


func on_poop_hit(_pos: Vector3, vel: Vector3, size: float, _owner: Node3D, _big: bool) -> void:
	_pelvis.apply_central_impulse(vel * size * 0.5)


func _physics_process(dt: float) -> void:
	_t += dt
	if _t > LIFETIME or (_t > 2.5 and _pelvis.sleeping):
		var rest: = _pelvis.global_position
		rest.y = 0.0
		finished.emit(rest)
		queue_free()
