extends Camera3D


var target: Node3D
var input
var yaw_off: = 0.0
var pitch_off: = -0.32
var base_dist: = 3.4
var _snapped: = false
var _aim_blend: = 0.0


func _ready() -> void:
	fov = 72.0
	near = 0.08
	far = 700.0


func _process(delta: float) -> void:
	if target == null:
		return
	if input:
		yaw_off -= input.look.x * 2.6 * delta
		pitch_off = clampf(pitch_off - input.look.y * 1.8 * delta, -1.25, 0.45)
		if input.look.length() < 0.05:
			yaw_off = lerpf(yaw_off, 0.0, 1.0 - exp(-delta * 0.9))
	var flying: bool = target.is_flying()
	var d: float = base_dist * (1.25 if flying else 1.0) + target.speed_ratio() * 2.5
	var yaw: float = target.yaw + yaw_off
	var p: = pitch_off - (0.08 if flying else 0.0)

	_aim_blend = lerpf(_aim_blend, 1.0 if target.aiming else 0.0, 1.0 - exp(-delta * 5.0))
	p = lerpf(p, -1.15, _aim_blend)
	d = lerpf(d, 7.5, _aim_blend)
	var offset: = Vector3(sin(yaw) * cos(p), -sin(p), cos(yaw) * cos(p)) * d
	var focus: = target.global_position + Vector3(0, 0.55, 0)
	var want: = focus + offset
	var space: = get_world_3d().direct_space_state
	var q: = PhysicsRayQueryParameters3D.create(focus, want, 1)
	var hit: = space.intersect_ray(q)
	if hit:
		want = hit.position + hit.normal * 0.35
	if not _snapped:
		global_position = want
		_snapped = true
	else:
		global_position = global_position.lerp(want, 1.0 - exp(-delta * 9.0))
	if _aim_blend > 0.05 and target.aim_point != Vector3.ZERO and target._reticle.visible:
		focus = focus.lerp(target.aim_point, _aim_blend * 0.6)
	if global_position.distance_squared_to(focus) > 0.01:
		look_at(focus, Vector3.UP)
