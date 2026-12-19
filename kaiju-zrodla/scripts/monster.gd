extends CharacterBody3D
## Grywalny potwór: ruch, kroki, taranowanie budynków, 4 ataki + chwytanie i rzucanie + ryk.

const DEFS := {
	"titan": {
		"name": "TITAN", "sub": "Gigantyczny jaszczur",
		"model": "res://assets/models/Trex.glb", "height": 72.0, "mh": 14.31,
		"walk": 16.0, "run": 30.0, "turn": 2.2, "hp": 2400.0,
		"tex": "res://assets/textures/scales_n.png", "tri": 7.0, "rough": 0.55, "metal": 0.0,
		"roar": "roar_titan", "beam": Color(0.35, 0.75, 1.0),
		"anim": {"idle": "idle", "walk": "walk", "run": "run", "basic": "attack", "strong": "attack", "area": "jump", "special": "attack", "death": "death"},
		"skins": [["Klasyczny", Color(1, 1, 1), Color(0, 0, 0)], ["Lawowy", Color(0.35, 0.25, 0.22), Color(1.0, 0.35, 0.05)], ["Lodowy", Color(0.7, 0.85, 1.0), Color(0.2, 0.5, 1.0)]],
		"moves": ["Ugryzienie", "Obrót ogonem", "Tupnięcie z wyskoku", "Atomowy oddech"],
	},
	"colossus": {
		"name": "COLOSSUS", "sub": "Bojowy mech",
		"model": "res://assets/models/George.glb", "height": 80.0, "mh": 6.46,
		"walk": 15.0, "run": 28.0, "turn": 2.0, "hp": 2800.0,
		"tex": "res://assets/textures/metal_n.png", "tri": 5.0, "rough": 0.35, "metal": 0.75,
		"roar": "roar_mech", "beam": Color(1.0, 0.25, 0.1),
		"anim": {"idle": "idle", "walk": "walk", "run": "run", "basic": "punch", "strong": "kick", "area": "jump", "special": "shoot", "death": "death", "hold": "walk_holding"},
		"skins": [["Fabryczny", Color(1, 1, 1), Color(0, 0, 0)], ["Kamuflaż", Color(0.55, 0.65, 0.45), Color(0, 0, 0)], ["Złoty", Color(1.0, 0.8, 0.35), Color(0.3, 0.2, 0.0)]],
		"moves": ["Cios pięścią", "Kopnięcie", "Lądowanie z dopalaczy", "Laser fuzyjny"],
	},
	"behemoth": {
		"name": "BEHEMOTH", "sub": "Gigantyczna bestia",
		"model": "res://assets/models/Enemy_Large.glb", "height": 70.0, "mh": 0.887,
		"walk": 14.0, "run": 27.0, "turn": 2.0, "hp": 3400.0,
		"tex": "res://assets/textures/fur_n.png", "tri": 9.0, "rough": 0.9, "metal": 0.0,
		"roar": "roar_beast", "beam": Color(1.0, 0.6, 0.2),
		"anim": {"idle": "idle", "walk": "walk", "run": "run", "basic": "attack", "strong": "attack.001", "area": "jump", "special": "shoot", "death": "death"},
		"skins": [["Rdzawy", Color(1, 1, 1), Color(0, 0, 0)], ["Śnieżny", Color(0.95, 0.95, 1.0), Color(0, 0, 0)], ["Cienisty", Color(0.35, 0.3, 0.4), Color(0.4, 0.0, 0.6)]],
		"moves": ["Cios pięścią", "Uderzenie w ziemię", "Skok z falą uderzeniową", "Rzut budynkiem"],
	},
	"xeno": {
		"name": "XENOMORPH", "sub": "Gigantyczny obcy",
		"model": "res://assets/models/Spider.glb", "height": 30.0, "mh": 1.98,
		"walk": 22.0, "run": 42.0, "turn": 3.2, "hp": 2000.0,
		"tex": "res://assets/textures/chitin_n.png", "tri": 6.0, "rough": 0.3, "metal": 0.2,
		"roar": "roar_xeno", "beam": Color(0.4, 1.0, 0.3),
		"anim": {"idle": "idle", "walk": "walk", "run": "walk", "basic": "attack", "strong": "attack", "area": "jump", "special": "attack", "death": "death"},
		"skins": [["Nocny", Color(0.55, 0.4, 0.75), Color(0.25, 1.0, 0.2)], ["Krwawy", Color(1, 0.35, 0.3), Color(1.0, 0.2, 0.0)], ["Lodowy", Color(0.6, 0.9, 1.0), Color(0.3, 0.8, 1.0)]],
		"moves": ["Ukąszenie", "Cięcie odnóżami", "Skok drapieżnika", "Salwa kwasu"],
	},
}

var type := "titan"
var D: Dictionary
var model: Node3D
var anim: AnimationPlayer
var anames := {}
var H := 70.0
var hp := 1000.0
var hp_max := 1000.0
var energy := 100.0
var cd := {"basic": 0.0, "strong": 0.0, "area": 0.0, "special": 0.0, "grab": 0.0, "roar": 0.0}
const CDMAX := {"basic": 0.55, "strong": 2.2, "area": 4.5, "special": 1.0, "grab": 0.8, "roar": 7.0}
var action := ""
var action_t := 0.0
var action_hit := false
var yaw := 0.0
var spin := 0.0
var step_t := 0.0
var bull_t := 0.0
var head: Node3D
var beam: MeshInstance3D
var beam_on := false
var beam_t := 0.0
var held: MeshInstance3D = null
var held_size := Vector3.ZERO
var jump_from := Vector3.ZERO
var jump_to := Vector3.ZERO
var dead := false
var invincible := false
var hurt_t := 0.0
var in_water := false
var mats: Array = []
var projectiles: Array = []
var rng := RandomNumberGenerator.new()

func setup(t: String, skin: int) -> void:
	type = t
	D = DEFS[t]
	H = D.height
	hp_max = D.hp
	hp = hp_max
	var sc: PackedScene = load(D.model)
	model = sc.instantiate()
	add_child(model)
	# skala do wysokości docelowej (wysokość modelu zmierzona z wierzchołków po skinningu)
	var s: float = H / float(D.mh)
	model.scale = Vector3(s, s, s)
	var aabb := AABB(Vector3(-1, 0, -1) * D.mh, Vector3(2, 1, 2) * D.mh)
	_style_materials(skin)
	anim = _find(model, "AnimationPlayer") as AnimationPlayer
	if anim:
		for a in anim.get_animation_list():
			var key := a.to_lower()
			if "|" in key: key = key.split("|")[-1]
			for pre in ["trex_", "spider_"]: key = key.replace(pre, "")
			anames[key] = a
			if key in ["idle", "walk", "run", "walk_holding", "run_holding"]:
				anim.get_animation(a).loop_mode = Animation.LOOP_LINEAR
		_play("idle")
	# punkt głowy (dla promieni)
	var sk := _find(model, "Skeleton3D") as Skeleton3D
	if sk and sk.find_bone("Head") >= 0:
		var ba := BoneAttachment3D.new()
		ba.bone_name = "Head"
		sk.add_child(ba)
		head = ba
	else:
		head = Node3D.new()
		model.add_child(head)
		head.position = Vector3(0, aabb.size.y * 0.85, aabb.size.z * 0.4)
	# kolizja: kapsuła (z ziemią/wodą)
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = H * 0.18
	cap.height = H * 0.6
	cs.shape = cap
	cs.position.y = H * 0.3
	add_child(cs)
	collision_layer = 2
	collision_mask = 1
	# promień energii
	beam = MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = 1.0
	cm.bottom_radius = 1.0
	cm.height = 1.0
	cm.radial_segments = 12
	cm.rings = 1
	beam.mesh = cm
	var bmat := ShaderMaterial.new()
	bmat.shader = load("res://shaders/beam.gdshader")
	bmat.set_shader_parameter("color", D.beam)
	beam.material_override = bmat
	beam.visible = false
	beam.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	get_parent().add_child.call_deferred(beam)

func _model_aabb(n: Node) -> AABB:
	var out := AABB()
	var first := true
	var stack := [n]
	while stack.size() > 0:
		var x = stack.pop_back()
		if x is MeshInstance3D:
			var a: AABB = x.get_aabb()
			var t: Transform3D = _rel_xform(x, n)
			a = t * a
			if first: out = a; first = false
			else: out = out.merge(a)
		for c in x.get_children(): stack.append(c)
	return out

func _rel_xform(x: Node3D, root: Node) -> Transform3D:
	var t := Transform3D.IDENTITY
	var cur: Node = x
	while cur != root and cur is Node3D:
		t = (cur as Node3D).transform * t
		cur = cur.get_parent()
	return t

func _find(n: Node, cls: String) -> Node:
	if n.get_class() == cls: return n
	for c in n.get_children():
		var r := _find(c, cls)
		if r: return r
	return null

func _style_materials(skin: int) -> void:
	var sk: Array = D.skins[clampi(skin, 0, D.skins.size() - 1)]
	var tint: Color = sk[1]
	var emi: Color = sk[2]
	var ntex: Texture2D = load(D.tex)
	var stack := [model]
	while stack.size() > 0:
		var x = stack.pop_back()
		if x is MeshInstance3D:
			var mi: MeshInstance3D = x
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
			for si in mi.mesh.get_surface_count():
				var src = mi.get_active_material(si)
				var m: StandardMaterial3D
				if src is StandardMaterial3D: m = src.duplicate()
				else: m = StandardMaterial3D.new()
				var dark := m.albedo_color.v < 0.08 and m.albedo_texture == null
				var name_l := String(src.resource_name if src else "").to_lower()
				var is_eye := "eye" in name_l or "red" in name_l and type == "titan"
				m.albedo_color = m.albedo_color * tint
				if not dark:
					m.normal_enabled = true
					m.normal_texture = ntex
					m.normal_scale = 1.3
				m.uv1_triplanar = true
				m.uv1_triplanar_sharpness = 2.0
				m.uv1_scale = Vector3(D.tri, D.tri, D.tri)
				m.roughness = D.rough
				m.metallic = D.metal
				m.rim_enabled = true
				m.rim = 0.35
				m.rim_tint = 0.6
				if emi.v > 0.01 and (is_eye or dark or ("eye" in name_l)):
					m.emission_enabled = true
					m.emission = emi
					m.emission_energy_multiplier = 2.5
				if type == "xeno" and "001" in name_l:
					m.emission_enabled = true
					m.emission = emi
					m.emission_energy_multiplier = 1.6
				if type == "behemoth" and "eye" in name_l:
					m.emission_enabled = true
					m.emission = Color(1, 0.2, 0.05)
					m.emission_energy_multiplier = 3.0
				mi.set_surface_override_material(si, m)
				mats.append(m)
		for c in x.get_children(): stack.append(c)

func _play(key: String, speed: float = 1.0, blend: float = 0.25) -> void:
	if anim == null: return
	var a: String = anames.get(D.anim.get(key, key), anames.get(key, ""))
	if a == "": return
	if anim.current_animation == a and key in ["idle", "walk", "run", "hold"]:
		anim.speed_scale = speed
		return
	anim.play(a, blend)
	anim.speed_scale = speed

# ------------------------------------------------------------------ sterowanie
func forward() -> Vector3:
	return Vector3(sin(yaw), 0, cos(yaw))

func front_point(dist: float, height: float) -> Vector3:
	return global_position + forward() * dist + Vector3(0, height, 0)

func process_input(dt: float, move: Vector2, cam_yaw: float, run: bool) -> void:
	if dead: return
	for k in cd.keys(): cd[k] = maxf(0.0, cd[k] - dt)
	hurt_t = maxf(0.0, hurt_t - dt)
	var busy := action != "" and action not in ["special"]
	var dir := Vector3.ZERO
	if move.length() > 0.15:
		# kamera patrzy w -Z obróconym o cam_yaw
		var f := Vector3(sin(cam_yaw), 0, cos(cam_yaw)) * -1.0
		var r := Vector3(-f.z, 0, f.x)
		dir = (r * move.x + f * -move.y)
		if dir.length() > 1.0: dir = dir.normalized()
	var spd := 0.0
	if action == "area" and type != "colossus" or action == "jump":
		pass
	elif dir.length() > 0.05:
		var want := atan2(dir.x, dir.z)
		var turn: float = D.turn * (0.5 if busy else 1.0)
		yaw = rotate_toward(yaw, want, turn * dt)
		var running := run or dir.length() > 0.85
		spd = (D.run if running else D.walk) * dir.length() * (0.35 if busy else 1.0)
		if action == "special": spd *= 0.3
	var v := forward() * spd
	velocity.x = lerpf(velocity.x, v.x, 1.0 - exp(-dt * 4.0))
	velocity.z = lerpf(velocity.z, v.z, 1.0 - exp(-dt * 4.0))
	velocity.y = 0.0
	if action in ["area"] and jump_to != Vector3.ZERO:
		velocity = Vector3.ZERO
	move_and_slide()
	global_position = G.city.clamp_inside(global_position)
	global_position.y = 0.0 if action != "area" else global_position.y
	model.rotation.y = 0.0
	rotation.y = yaw + spin
	var hs := Vector2(velocity.x, velocity.z).length()
	in_water = global_position.z > G.city.half + 5.0
	# animacja ruchu
	if action == "":
		if hs > D.walk * 1.15: _play("run", hs / D.run * 1.1)
		elif hs > 2.0: _play("hold" if held and anames.has("walk_holding") else "walk", hs / D.walk * 0.9)
		else: _play("idle", 1.0)
	# kroki: miażdżenie pod stopami, wstrząs, dźwięk
	if hs > 2.0:
		step_t -= dt * hs / D.walk
		if step_t <= 0.0:
			step_t = 0.75 if type != "xeno" else 0.35
			var side := 1.0 if rng.randf() < 0.5 else -1.0
			var fp := global_position + forward() * H * 0.15 + Vector3(cos(yaw), 0, -sin(yaw)) * side * H * 0.12
			G.city.hit(fp + Vector3(0, 4, 0), H * 0.12, 0.6, forward(), 0)
			G.military.crush(fp, H * 0.16)
			G.traffic.crush(fp, H * 0.18)
			if in_water:
				G.fx.splash(fp, H * 0.12)
				G.audio.play3d("splash", fp, -4.0)
			else:
				G.city.stamp_ground(fp, H * 0.06, 0.0, 0.5)
				G.fx.dust(fp + Vector3(0, 3, 0), H * 0.15)
				G.audio.play3d("step", fp, 2.0 if type != "xeno" else -4.0, 1.0 if type != "xeno" else 1.5)
			G.shake(0.18 if type != "xeno" else 0.08, fp)
		# taranowanie: przejście przez budynki niszczy je
		bull_t -= dt
		if bull_t <= 0.0:
			bull_t = 0.18
			var p := front_point(H * 0.2, H * 0.35)
			var n: int = G.city.hit(p, H * 0.26, 0.9, forward(), 0)
			G.traffic.crush(p, H * 0.3)
			G.military.crush(p, H * 0.3)
			if n > 0 and hs > D.walk * 1.1: G.shake(0.12, p)
	_update_action(dt)
	_update_beam(dt)
	_update_projectiles(dt)
	if held:
		held.global_position = front_point(H * 0.25, H * 0.75)
		held.rotation.y += dt
	# regeneracja energii
	energy = minf(100.0, energy + dt * 2.5)

func want(act: String) -> void:
	if dead: return
	match act:
		"basic", "strong", "area":
			if action != "" or cd[act] > 0.0: return
			_start(act)
		"special_on":
			if action == "" and cd.special <= 0.0 and energy >= 12.0:
				_start("special")
		"special_off":
			if action == "special" and beam_on: _end_action()
		"grab":
			if cd.grab > 0.0 or (action != "" and action != "hold"): return
			cd.grab = CDMAX.grab
			if held: _throw()
			else: _grab()
		"roar":
			if cd.roar > 0.0: return
			cd.roar = CDMAX.roar
			G.audio.play3d(D.roar, global_position + Vector3(0, H, 0), 8.0)
			G.shake(0.5, global_position)
			energy = minf(100.0, energy + 12.0)
			G.military.scare(global_position, 400.0)
			G.traffic.scare(global_position, 500.0)
			G.city.hit(front_point(H * 0.6, H * 0.5), H * 0.2, 0.2, forward(), 0)  # pękające szyby
			G.fx.glass(front_point(H * 0.8, H * 0.5), 20.0)

func _start(act: String) -> void:
	action = act
	action_t = 0.0
	action_hit = false
	cd[act] = CDMAX[act]
	match type + ":" + act:
		"titan:strong":
			_play("walk", 2.0)
			G.audio.play3d("whoosh", global_position, 6.0, 0.6)
		"xeno:strong":
			_play("basic", 1.6)
		_:
			_play(act, 1.0 if act != "basic" else 1.3)
	if act == "area":
		var dist := 0.0 if type == "titan" else (H * 1.6 if type != "colossus" else H * 0.9)
		jump_from = global_position
		jump_to = G.city.clamp_inside(global_position + forward() * dist)
		G.audio.play3d("whoosh", global_position, 4.0, 0.7)
	if act == "special":
		if type == "behemoth" or type == "xeno":
			energy -= 30.0
		G.audio.play3d(D.roar, global_position + Vector3(0, H, 0), 4.0, 1.1)

func _end_action() -> void:
	if action == "special": cd.special = 2.5 if type in ["titan", "colossus"] else 3.5
	action = ""
	spin = 0.0
	beam_on = false
	beam.visible = false
	G.audio.loop("beam", false)
	G.cam_fov_kick(0.0)
	jump_to = Vector3.ZERO

func _update_action(dt: float) -> void:
	if action == "": return
	action_t += dt
	var t := action_t
	match action:
		"hold":
			if t > 0.5: action = ""
		"basic":
			if t > 0.32 and not action_hit:
				action_hit = true
				var p := front_point(H * 0.55, H * (0.45 if type != "xeno" else 0.3))
				var n: int = G.city.hit(p, H * 0.3, 1.2, forward(), 0, true)
				G.military.damage_area(p, H * 0.35, 400.0)
				G.traffic.crush(p, H * 0.35)
				G.audio.play3d("punch", p, 4.0)
				G.shake(0.35, p)
				if n > 0: G.fx.dust(p, H * 0.3)
			if t > 0.75: _end_action()
		"strong":
			match type:
				"titan":
					# obrót ogonem o 360°
					spin = TAU * smoothstep(0.0, 0.9, t)
					if t > 0.15 and t < 0.95:
						var back := Vector3(sin(yaw + spin + PI), 0, cos(yaw + spin + PI))
						for k in 2:
							var p := global_position + back * H * (0.6 + k * 0.35) + Vector3(0, H * 0.18, 0)
							G.city.hit(p, H * 0.22, 1.9, Vector3(cos(yaw + spin), 0, -sin(yaw + spin)), 0, true)
							G.military.damage_area(p, H * 0.3, 300.0 * dt * 8)
							G.traffic.crush(p, H * 0.3)
					if t > 1.0: _end_action()
				"colossus", "xeno":
					if t > 0.4 and not action_hit:
						action_hit = true
						for k in 3:
							var a := yaw + (k - 1) * 0.5
							var p := global_position + Vector3(sin(a), 0, cos(a)) * H * 0.7 + Vector3(0, H * 0.25, 0)
							G.city.hit(p, H * 0.3, 2.0, forward(), 0, true)
							G.military.damage_area(p, H * 0.35, 500.0)
							G.traffic.crush(p, H * 0.35)
						G.audio.play3d("punch", front_point(H * 0.6, H * 0.3), 6.0, 0.8)
						G.shake(0.5, global_position)
					if t > 0.95: _end_action()
				"behemoth":
					# uderzenie pięściami w ziemię – okrąg zniszczeń
					if t > 0.55 and not action_hit:
						action_hit = true
						var p := front_point(H * 0.4, 0.0)
						G.city.hit(p + Vector3(0, 10, 0), H * 0.55, 1.6, forward(), 0, true)
						G.military.damage_area(p, H * 0.8, 700.0)
						G.traffic.crush(p, H * 0.8)
						G.city.stamp_ground(p, H * 0.7, 0.2, 1.0)
						G.fx.dust_ring(p, H * 0.5, 30.0)
						G.audio.play3d("explosion", p, 4.0, 0.6)
						G.shake(0.9, p)
					if t > 1.2: _end_action()
		"area":
			# skok / wyskok z lądowaniem i falą uderzeniową
			var dur := 1.3 if type != "colossus" else 1.6
			var k := clampf(t / dur, 0.0, 1.0)
			var hgt := H * (0.5 if type != "colossus" else 0.8)
			var p := jump_from.lerp(jump_to, k)
			p.y = sin(k * PI) * hgt
			global_position = p
			if type == "colossus" and t < dur:
				G.fx.thruster(global_position + Vector3(0, H * 0.25, 0))
			if t >= dur and not action_hit:
				action_hit = true
				global_position.y = 0.0
				var c := global_position
				var r := H * (1.0 if type != "xeno" else 0.7)
				G.city.hit(c + Vector3(0, 8, 0), r * 0.55, 1.8, Vector3.ZERO, 0, true)
				_shockwave(c, r * 1.6)
				G.fx.dust_ring(c, r * 0.7, 40.0)
				G.city.stamp_ground(c, r * 0.8, 0.15, 1.0)
				G.audio.play3d("explosion", c, 6.0, 0.55)
				G.audio.play3d("step", c, 8.0, 0.7)
				G.shake(1.0, c)
				if in_water: G.fx.splash(c, r * 0.4)
			if t > dur + 0.4:
				jump_to = Vector3.ZERO
				_end_action()
		"special":
			_special(dt, t)

func _shockwave(c: Vector3, r: float) -> void:
	# fala uderzeniowa: kilka pierścieni zniszczeń
	for ring in 3:
		var rr := r * (0.35 + ring * 0.3)
		for k in 8:
			var a := k * TAU / 8.0 + ring * 0.3
			var p := c + Vector3(cos(a), 0, sin(a)) * rr + Vector3(0, 6, 0)
			G.city.hit(p, r * 0.14, 1.0 - ring * 0.25, (p - c).normalized(), 0, ring == 0)
	G.military.damage_area(c, r, 900.0)
	G.traffic.crush(c, r)

func _special(dt: float, t: float) -> void:
	match type:
		"titan", "colossus":
			# promień: ładowanie 0.6 s, potem trwa dopóki trzymany spust i jest energia
			if t < 0.6:
				G.fx.charge(head.global_position, D.beam)
				return
			if not beam_on:
				beam_on = true
				beam.visible = true
				G.cam_fov_kick(1.0)
			energy -= dt * 14.0
			if energy <= 0.0:
				energy = 0.0
				_end_action()
		"behemoth":
			# wyrwanie fragmentu budynku i potężny rzut
			if t > 0.35 and not action_hit:
				action_hit = true
				if held == null:
					var s: Vector3 = G.city.rip_chunk(front_point(H * 0.5, H * 0.3), H * 0.35)
					if s == Vector3.ZERO: s = Vector3(18, 14, 18)
					_make_held(s * 1.4)
				_throw(1.6)
			if t > 0.9: _end_action()
		"xeno":
			# salwa kwasu: 6 pocisków łukiem
			if t > 0.2 and not action_hit:
				action_hit = true
				G.audio.play3d("spit", head.global_position, 6.0)
				var aim: Vector3 = G.aim_dir()
				for k in 7:
					var d := (aim + Vector3(rng.randf_range(-0.18, 0.18), rng.randf_range(0.05, 0.25), rng.randf_range(-0.18, 0.18))).normalized()
					_spawn_proj(head.global_position, d * rng.randf_range(140, 190), "acid", 1.0)
			if t > 0.7: _end_action()

func _update_beam(dt: float) -> void:
	if not beam_on:
		return
	var from := head.global_position
	var aim: Vector3 = G.aim_dir()
	# nie strzelaj za siebie: ogranicz do przedniej półsfery potwora
	var f := forward()
	if aim.dot(f) < 0.2: aim = (aim + f * (0.2 - aim.dot(f)) * 2.0).normalized()
	yaw = rotate_toward(yaw, atan2(aim.x, aim.z), dt * 1.5)
	var end := from + aim * 520.0
	var step := 10.0
	var p := from
	var hit_any := false
	for k in 52:
		p = from + aim * (k * step + 8.0)
		if p.y <= 0.5 or G.city.solid_at(p):
			end = p
			hit_any = true
			break
	end.y = maxf(end.y, 0.0)
	var mid := (from + end) * 0.5
	var len := from.distance_to(end)
	var up := (end - from).normalized()
	var b := Basis()
	b.y = up
	b.x = up.cross(Vector3.UP if absf(up.y) < 0.95 else Vector3.RIGHT).normalized()
	b.z = b.x.cross(b.y).normalized()
	var w := 6.5 + sin(Time.get_ticks_msec() * 0.03) * 1.0
	beam.global_transform = Transform3D(Basis(b.x * w, b.y * len, b.z * w), mid)
	G.audio.loop("beam", true, mid, 2.0)
	beam_t -= dt
	if beam_t <= 0.0:
		beam_t = 0.08
		G.city.hit(end, 16.0, 1.3, up, 2, false)
		G.military.damage_area(end, 22.0, 120.0)
		G.military.beam_line(from, end, 10.0)
		G.traffic.crush(end, 20.0)
		G.fx.explosion(end, 14.0, rng.randf() < 0.3)
		G.fx.charge(from, D.beam)
		if rng.randf() < 0.25: G.fx.fire(end, 8.0, 8.0)
		G.city.stamp_ground(Vector3(end.x, 0, end.z), 12.0, 0.9, 0.3)
		G.shake(0.15, end)

# ------------------------------------------------------------------ chwytanie i rzut
func _make_held(s: Vector3) -> void:
	held = MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = s
	held.mesh = bm
	held.material_override = G.city.debris_mat
	held.top_level = true
	add_child(held)
	held_size = s

func _grab() -> void:
	# najpierw pojazd w zasięgu, potem kawał budynku
	var p := front_point(H * 0.45, 0.0)
	var veh = G.military.take_nearest(p, H * 0.6)
	if veh == null: veh = G.traffic.take_nearest(p, H * 0.6)
	if veh != null:
		_make_held(Vector3(9, 5, 14) if veh == "tank" else Vector3(5, 4, 9))
		var mat := StandardMaterial3D.new()
		mat.albedo_color = Color(0.2, 0.25, 0.18) if veh == "tank" else Color.from_hsv(rng.randf(), 0.6, 0.7)
		mat.metallic = 0.6
		held.material_override = mat
	else:
		var s: Vector3 = G.city.rip_chunk(front_point(H * 0.5, H * 0.25), H * 0.25)
		if s == Vector3.ZERO: return
		_make_held(s)
	G.audio.play3d("crumble", p, 4.0)
	_play("basic", 1.4)
	action = "hold"
	action_t = 0.0

func _throw(power: float = 1.0) -> void:
	if held == null: return
	var aim: Vector3 = G.aim_dir()
	var d := (aim + Vector3(0, 0.12, 0)).normalized()
	_spawn_proj(held.global_position, d * 170.0 * power, "rock", held_size.length() / 20.0 * power, held)
	held = null
	G.audio.play3d("whoosh", global_position + Vector3(0, H * 0.6, 0), 6.0, 0.7)
	_play("basic", 1.5)

func _spawn_proj(p: Vector3, v: Vector3, kind: String, power: float, mesh: MeshInstance3D = null) -> void:
	if mesh == null:
		mesh = MeshInstance3D.new()
		var sm := SphereMesh.new()
		sm.radius = 3.5
		sm.height = 7.0
		mesh.mesh = sm
		var m := StandardMaterial3D.new()
		m.albedo_color = Color(0.4, 1.0, 0.2)
		m.emission_enabled = true
		m.emission = Color(0.3, 1.0, 0.1)
		m.emission_energy_multiplier = 3.0
		mesh.material_override = m
		mesh.top_level = true
		add_child(mesh)
	mesh.global_position = p
	projectiles.append({"m": mesh, "v": v, "kind": kind, "pow": power, "t": 0.0})

func _update_projectiles(dt: float) -> void:
	var i := projectiles.size() - 1
	while i >= 0:
		var pr: Dictionary = projectiles[i]
		pr.t += dt
		pr.v += Vector3(0, -30.0 if pr.kind == "rock" else -45.0, 0) * dt
		var m: MeshInstance3D = pr.m
		var np: Vector3 = m.global_position + pr.v * dt
		m.global_position = np
		m.rotation += Vector3(1.3, 0.7, 0.4) * dt * 3.0
		if pr.kind == "acid" and rng.randf() < 0.5:
			G.fx.sparks(np, 0.3)
		if np.y <= 1.0 or G.city.solid_at(np) or pr.t > 8.0 or G.military.hit_air(np, 14.0):
			var r: float = 18.0 + 14.0 * pr.pow
			if pr.kind == "rock":
				G.city.hit(np, r, 1.8, pr.v.normalized(), 1, true)
				G.fx.explosion(np, r * 0.7)
				G.fx.dust_ring(Vector3(np.x, 0, np.z), r, 25.0)
			else:
				G.city.hit(np, r * 0.8, 1.0, pr.v.normalized(), 2, false)
				G.fx.explosion(np, r * 0.5, false)
				G.audio.play3d("spit", np, 2.0, 0.7)
				G.fx.fire(np, 7.0, 6.0)
			G.military.damage_area(np, r * 1.3, 600.0 * pr.pow)
			G.traffic.crush(np, r)
			G.shake(0.4, np)
			m.queue_free()
			projectiles.remove_at(i)
		i -= 1

# ------------------------------------------------------------------ obrażenia
func take_damage(amount: float, from: Vector3) -> void:
	if dead or invincible: return
	hp -= amount
	hurt_t = 0.25
	if hp <= 0.0:
		hp = 0.0
		die()

func _exit_tree() -> void:
	if is_instance_valid(beam) and beam.get_parent() != self: beam.queue_free()

func die() -> void:
	dead = true
	_end_action()
	_play("death", 0.7)
	G.audio.play3d(D.roar, global_position + Vector3(0, H, 0), 6.0, 0.7)
	G.on_monster_dead()

func revive() -> void:
	dead = false
	hp = hp_max
	energy = 60.0
	_play("idle")
