extends Node3D
## Wojsko: czołgi, transportery, helikoptery, myśliwce, wyrzutnie rakiet, blokady.
## Reaguje na potwora: jedzie ulicami, ostrzeliwuje, krąży, robi naloty, ucieka przed rykiem.

var units: Array = []
var shots: Array = []
var enabled := true
var level := 1.0           # poziom zagrożenia 1..5
var spawn_t := 3.0
var jet_t := 25.0
var block_t := 40.0
var rng := RandomNumberGenerator.new()
var tank_scene: PackedScene
var mats := {}
var heli_mesh: Mesh
var rotor_mesh: Mesh
var jet_mesh: Mesh
var apc_mesh: Mesh
var launcher_mesh: Mesh
var shell_mesh: Mesh
var missile_mesh: Mesh
var barrier_mesh: Mesh
var max_ground := 10
var max_air := 4
var kills := {"tank": 0, "apc": 0, "heli": 0, "jet": 0, "launcher": 0}
var damage_mult := 1.0

func setup(quality: int) -> void:
	tank_scene = load("res://assets/models/Tank.glb")
	max_ground = [14, 10, 7][quality]
	max_air = [5, 4, 3][quality]
	var green := _mat(Color(0.2, 0.25, 0.17), 0.4, 0.6)
	var dark := _mat(Color(0.08, 0.09, 0.08), 0.5, 0.5)
	var glass := _mat(Color(0.1, 0.15, 0.2), 0.8, 0.1)
	var grey := _mat(Color(0.45, 0.48, 0.5), 0.6, 0.4)
	mats = {"green": green, "dark": dark, "glass": glass, "grey": grey}
	heli_mesh = _build([[Vector3(0, 0, 0), Vector3(4.5, 4, 11), green], [Vector3(0, 0.6, -10), Vector3(1.4, 1.4, 12), green], [Vector3(0, 2.6, -15.5), Vector3(0.4, 4, 2.4), green],
		[Vector3(0, 0.5, 5.2), Vector3(3.4, 2.6, 1.6), glass], [Vector3(2.8, -1.0, 1), Vector3(1.2, 0.8, 5), dark], [Vector3(-2.8, -1.0, 1), Vector3(1.2, 0.8, 5), dark],
		[Vector3(0, -2.6, 0), Vector3(3.6, 0.3, 8), dark]])
	rotor_mesh = _build([[Vector3.ZERO, Vector3(26, 0.25, 1.2), dark], [Vector3.ZERO, Vector3(1.2, 0.25, 26), dark]])
	jet_mesh = _build([[Vector3(0, 0, 0), Vector3(2.4, 2.2, 16), grey], [Vector3(0, 0, -1.5), Vector3(14, 0.4, 5), grey], [Vector3(0, 0, -7), Vector3(6, 0.3, 2.5), grey],
		[Vector3(0, 2.0, -6.5), Vector3(0.4, 3.5, 2.6), grey], [Vector3(0, 1.0, 4.5), Vector3(1.4, 1.0, 3), glass], [Vector3(0, 0, 8.5), Vector3(1.2, 1.2, 2), dark]])
	apc_mesh = _build([[Vector3(0, 1.8, 0), Vector3(3.8, 2.4, 8), green], [Vector3(0, 3.4, -0.5), Vector3(1.6, 0.9, 1.6), dark], [Vector3(0, 3.6, 1.4), Vector3(0.3, 0.3, 3.2), dark],
		[Vector3(2.0, 0.8, 0), Vector3(0.6, 1.6, 7), dark], [Vector3(-2.0, 0.8, 0), Vector3(0.6, 1.6, 7), dark]])
	launcher_mesh = _build([[Vector3(0, 1.6, 2.5), Vector3(3.2, 2.6, 3.2), green], [Vector3(0, 1.2, -1.5), Vector3(3.2, 1.2, 6), green], [Vector3(0, 3.3, -1.5), Vector3(2.8, 1.8, 5.2), dark],
		[Vector3(1.7, 0.6, 0), Vector3(0.5, 1.2, 8), dark], [Vector3(-1.7, 0.6, 0), Vector3(0.5, 1.2, 8), dark]])
	barrier_mesh = _build([[Vector3(0, 1.0, 0), Vector3(10, 2, 1.2), _mat(Color(0.75, 0.72, 0.65), 0.9, 0.0)], [Vector3(0, 2.1, 0), Vector3(10, 0.3, 1.25), _mat(Color(0.8, 0.15, 0.1), 0.7, 0.0)]])
	var sm := SphereMesh.new()
	sm.radius = 0.9
	sm.height = 1.8
	var em := StandardMaterial3D.new()
	em.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	em.albedo_color = Color(1.0, 0.85, 0.4)
	sm.material = em
	shell_mesh = sm
	var mm := CylinderMesh.new()
	mm.top_radius = 0.4
	mm.bottom_radius = 0.4
	mm.height = 4.0
	var mmat := _mat(Color(0.9, 0.9, 0.9), 0.5, 0.3)
	mm.material = mmat
	missile_mesh = mm

func _mat(c: Color, rough: float, metal: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.roughness = rough
	m.metallic = metal
	return m

## Prosty model z prostopadłościanów: [[środek, rozmiar, materiał], ...]
func _build(parts: Array) -> ArrayMesh:
	var am := ArrayMesh.new()
	for p in parts:
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		var bm := BoxMesh.new()
		bm.size = p[1]
		var arr := bm.get_mesh_arrays()
		var verts: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
		for k in verts.size(): verts[k] += p[0]
		arr[Mesh.ARRAY_VERTEX] = verts
		am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		am.surface_set_material(am.get_surface_count() - 1, p[2])
	return am

func reset() -> void:
	for u in units: if is_instance_valid(u.node): u.node.queue_free()
	units.clear()
	for s in shots: if is_instance_valid(s.m): s.m.queue_free()
	shots.clear()
	level = 1.0
	spawn_t = 6.0
	jet_t = 30.0
	block_t = 45.0
	for k in kills.keys(): kills[k] = 0

# ------------------------------------------------------------------ pojawianie się
func _road_x(i: int) -> float: return -G.city.half + i * G.city.BLOCK + G.city.ROAD * 0.5

func _edge_spawn() -> Vector3:
	var nb: int = G.city.nb
	var h: float = G.city.half
	var side := rng.randi() % 3
	var i := rng.randi_range(0, nb)
	match side:
		0: return Vector3(_road_x(i), 0, -h - 40)
		1: return Vector3(-h - 40, 0, _road_x(i))
		_: return Vector3(h + 40, 0, _road_x(i))

func _spawn(kind: String, p: Vector3) -> void:
	var n := Node3D.new()
	add_child(n)
	n.global_position = p
	var u := {"node": n, "kind": kind, "hp": 100.0, "fire_t": rng.randf_range(2.0, 4.0), "dead": false, "axis": 0, "flee": 0.0, "ang": rng.randf() * TAU, "anim": null, "wreck_t": 0.0, "rotor": null}
	match kind:
		"tank":
			var t := tank_scene.instantiate()
			t.scale = Vector3(0.62, 0.62, 0.62)
			t.rotation.y = PI * 0.5
			n.add_child(t)
			var ap := _find(t, "AnimationPlayer") as AnimationPlayer
			if ap:
				for a in ap.get_animation_list():
					if "forward" in a.to_lower():
						ap.get_animation(a).loop_mode = Animation.LOOP_LINEAR
						ap.play(a)
				u.anim = ap
			u.hp = 220.0
		"apc":
			var mi := MeshInstance3D.new(); mi.mesh = apc_mesh; n.add_child(mi); u.hp = 120.0
		"launcher":
			var mi := MeshInstance3D.new(); mi.mesh = launcher_mesh; n.add_child(mi); u.hp = 120.0
		"heli":
			var mi := MeshInstance3D.new(); mi.mesh = heli_mesh; n.add_child(mi)
			var r := MeshInstance3D.new(); r.mesh = rotor_mesh; r.position = Vector3(0, 2.6, 0); n.add_child(r)
			u.rotor = r
			n.global_position = p + Vector3(0, 120, 0)
			u.hp = 90.0
		"jet":
			var mi := MeshInstance3D.new(); mi.mesh = jet_mesh; mi.scale = Vector3(1.4, 1.4, 1.4); n.add_child(mi)
			u.hp = 60.0
		"barrier":
			var mi := MeshInstance3D.new(); mi.mesh = barrier_mesh; n.add_child(mi); u.hp = 30.0
	units.append(u)

func _find(n: Node, cls: String) -> Node:
	if n.get_class() == cls: return n
	for c in n.get_children():
		var r := _find(c, cls)
		if r: return r
	return null

func count(kinds: Array) -> int:
	var c := 0
	for u in units:
		if not u.dead and u.kind in kinds: c += 1
	return c

# ------------------------------------------------------------------ logika
func update(dt: float, mon) -> void:
	if not enabled or mon == null:
		_update_shots(dt, mon)
		return
	var mp: Vector3 = mon.global_position
	spawn_t -= dt
	if spawn_t <= 0.0 and not mon.dead:
		spawn_t = maxf(3.0, 12.0 - level * 1.8)
		var g := count(["tank", "apc", "launcher"])
		if g < int(max_ground * (0.4 + level * 0.15)):
			var r := rng.randf()
			_spawn("tank" if r < 0.5 else ("apc" if r < 0.8 or level < 2 else "launcher"), _edge_spawn())
		if count(["heli"]) < int(max_air * (0.3 + level * 0.18)) and level >= 1.5:
			_spawn("heli", _edge_spawn())
	jet_t -= dt
	if jet_t <= 0.0 and level >= 2.0 and not mon.dead:
		jet_t = maxf(10.0, 32.0 - level * 4.0)
		_jet_run(mp)
	block_t -= dt
	if block_t <= 0.0 and level >= 2.5:
		block_t = 50.0
		_roadblock(mp)
	var i := units.size() - 1
	while i >= 0:
		var u: Dictionary = units[i]
		var n: Node3D = u.node
		if u.dead:
			u.wreck_t -= dt
			if u.wreck_t <= 0.0:
				if is_instance_valid(n): n.queue_free()
				units.remove_at(i)
			i -= 1
			continue
		u.flee = maxf(0.0, u.flee - dt)
		match u.kind:
			"tank", "apc", "launcher": _ground(u, dt, mp, mon)
			"heli": _heli(u, dt, mp, mon)
			"jet": _jet(u, dt, mp, mon)
		i -= 1
	_update_shots(dt, mon)

func _ground(u: Dictionary, dt: float, mp: Vector3, mon) -> void:
	var n: Node3D = u.node
	var p := n.global_position
	var to := Vector3(mp.x - p.x, 0, mp.z - p.z)
	var d := to.length()
	var want := 0.0
	var keep := 260.0 if u.kind != "launcher" else 380.0
	if u.flee > 0.0 or d < mon.H * 0.9: want = -1.0
	elif d > keep: want = 1.0
	var spd := (11.0 if u.kind == "tank" else 15.0) * want
	if want != 0.0:
		# jazda po siatce ulic: wybierz oś, wzdłuż której jest droga
		var road = G.city.BLOCK
		var ox := fposmod(p.x + G.city.half - G.city.ROAD * 0.5, road)
		var oz := fposmod(p.z + G.city.half - G.city.ROAD * 0.5, road)
		var on_x := minf(ox, road - ox) < 3.0   # jesteśmy na drodze N-S (stałe x)
		var on_z := minf(oz, road - oz) < 3.0
		var dir := Vector3.ZERO
		var tgt := to * want
		if on_x and on_z:
			u.axis = 1 if absf(tgt.z) > absf(tgt.x) else 0
		elif on_x: u.axis = 1
		elif on_z: u.axis = 0
		dir = Vector3(signf(tgt.x), 0, 0) if u.axis == 0 else Vector3(0, 0, signf(tgt.z))
		if dir == Vector3.ZERO: dir = Vector3(0, 0, 1)
		n.global_position = G.city.clamp_inside(p + dir * absf(spd) * dt)
		var face := atan2(dir.x, dir.z)
		n.rotation.y = rotate_toward(n.rotation.y, face, dt * 3.0)
	else:
		n.rotation.y = rotate_toward(n.rotation.y, atan2(to.x, to.z), dt * 2.0)
	if u.anim: u.anim.speed_scale = 1.0 if want != 0.0 else 0.0
	# ogień
	u.fire_t -= dt
	if u.fire_t <= 0.0 and d < 650.0 and not mon.dead and u.flee <= 0.0:
		match u.kind:
			"tank":
				u.fire_t = rng.randf_range(2.8, 4.5) / (0.8 + level * 0.15)
				var muzzle := p + Vector3(0, 6, 0) + Vector3(sin(n.rotation.y), 0, cos(n.rotation.y)) * 10.0
				_shoot(muzzle, mon, "shell", 26.0)
				G.fx.sparks(muzzle, 0.6)
				G.audio.play3d("cannon", muzzle, 0.0)
			"apc":
				u.fire_t = rng.randf_range(1.5, 2.5)
				for k in 3: _shoot(p + Vector3(0, 4, 0), mon, "bullet", 4.0, k * 0.08)
				G.audio.play3d("mg", p, -4.0)
			"launcher":
				u.fire_t = rng.randf_range(6.0, 8.0) / (0.8 + level * 0.15)
				for k in 4: _shoot(p + Vector3(0, 5, 0), mon, "missile", 30.0, k * 0.25)
				G.audio.play3d("missile", p, 2.0)

func _heli(u: Dictionary, dt: float, mp: Vector3, mon) -> void:
	var n: Node3D = u.node
	u.ang += dt * (0.25 if u.flee <= 0.0 else -0.5)
	var rad := 200.0 + sin(u.ang * 0.7) * 40.0 + (300.0 if u.flee > 0.0 else 0.0)
	var tgt := mp + Vector3(cos(u.ang) * rad, mon.H * 1.3 + sin(u.ang * 1.3) * 15.0, sin(u.ang) * rad)
	var p := n.global_position
	var v := (tgt - p)
	var step := minf(v.length(), 45.0 * dt)
	if v.length() > 0.1: n.global_position = p + v.normalized() * step
	var look := mp + Vector3(0, mon.H * 0.6, 0) - n.global_position
	n.rotation.y = atan2(look.x, look.z)
	n.rotation.x = -0.15
	if u.rotor: u.rotor.rotation.y += dt * 25.0
	G.audio.loop("heli", true, n.global_position, 0.0)
	u.fire_t -= dt
	if u.fire_t <= 0.0 and not mon.dead and u.flee <= 0.0:
		u.fire_t = rng.randf_range(2.2, 3.5) / (0.8 + level * 0.15)
		for k in 2: _shoot(n.global_position + Vector3(0, -2, 0), mon, "missile", 22.0, k * 0.2)
		G.audio.play3d("missile", n.global_position, -2.0)

func _jet_run(mp: Vector3) -> void:
	var a := rng.randf() * TAU
	var start := mp + Vector3(cos(a), 0, sin(a)) * 1500.0 + Vector3(0, 170, 0)
	_spawn("jet", Vector3.ZERO)
	var u: Dictionary = units[-1]
	u.node.global_position = start
	u.dir = (Vector3(mp.x, 170, mp.z) - start).normalized()
	u.node.rotation.y = atan2(u.dir.x, u.dir.z)
	u.dropped = false
	G.audio.play3d("jet", mp + Vector3(0, 150, 0), 6.0)
	G.toast("Nalot myśliwców!")

func _jet(u: Dictionary, dt: float, mp: Vector3, mon) -> void:
	var n: Node3D = u.node
	n.global_position += u.dir * 230.0 * dt
	n.rotation.z = sin(Time.get_ticks_msec() * 0.002) * 0.1
	var to := Vector3(mp.x - n.global_position.x, 0, mp.z - n.global_position.z)
	if not u.dropped and to.length() < 260.0 and not mon.dead:
		u.dropped = true
		for k in 4: _shoot(n.global_position, mon, "missile", 40.0, k * 0.15)
	if n.global_position.length() > 4000.0:
		n.visible = false
		u.dead = true
		u.wreck_t = 0.0

func _roadblock(mp: Vector3) -> void:
	# blokada: zapory i czołgi w poprzek ulicy w pewnej odległości przed potworem
	var a := rng.randf() * TAU
	var p := mp + Vector3(cos(a), 0, sin(a)) * 320.0
	var i := int(round((p.x + G.city.half - G.city.ROAD * 0.5) / G.city.BLOCK))
	var x := _road_x(clampi(i, 0, G.city.nb))
	for k in 3:
		_spawn("barrier", Vector3(x - 8 + k * 0.1, 0, p.z + (k - 1) * 3.0))
		units[-1].node.rotation.y = PI * 0.5 if k != 1 else 0.0
	_spawn("tank", Vector3(x, 0, p.z - 12))
	_spawn("tank", Vector3(x, 0, p.z + 12))
	G.toast("Wojsko stawia blokadę!")

# ------------------------------------------------------------------ pociski
func _shoot(from: Vector3, mon, kind: String, dmg: float, delay: float = 0.0) -> void:
	var m := MeshInstance3D.new()
	m.mesh = shell_mesh if kind != "missile" else missile_mesh
	m.top_level = true
	add_child(m)
	m.global_position = from
	m.visible = delay <= 0.0
	var aim: Vector3 = mon.global_position + Vector3(rng.randf_range(-8, 8), mon.H * rng.randf_range(0.3, 0.8), rng.randf_range(-8, 8))
	var spd = {"shell": 320.0, "bullet": 420.0, "missile": 140.0}[kind]
	shots.append({"m": m, "v": (aim - from).normalized() * spd, "kind": kind, "dmg": dmg * damage_mult, "t": -delay, "aim": aim, "smoke": 0.0})

func _update_shots(dt: float, mon) -> void:
	var i := shots.size() - 1
	while i >= 0:
		var s: Dictionary = shots[i]
		s.t += dt
		var m: MeshInstance3D = s.m
		if s.t < 0.0:
			i -= 1
			continue
		m.visible = true
		if s.kind == "missile" and mon:
			var want: Vector3 = (mon.global_position + Vector3(0, mon.H * 0.55, 0) - m.global_position).normalized() * 160.0
			s.v = s.v.lerp(want, dt * 1.5)
			s.smoke -= dt
			if s.smoke <= 0.0:
				s.smoke = 0.07
				G.fx.dust(m.global_position, 3.0)
		m.global_position += s.v * dt
		if s.v.length() > 0.1: m.look_at(m.global_position + s.v, Vector3.UP if absf(s.v.normalized().y) < 0.99 else Vector3.RIGHT)
		if s.kind == "missile": m.rotate_object_local(Vector3.RIGHT, PI * 0.5)
		var hit := false
		if mon and not mon.dead:
			var mp: Vector3 = mon.global_position
			var rel: Vector3 = m.global_position - mp
			if rel.y > -2.0 and rel.y < mon.H * 1.05 and Vector2(rel.x, rel.z).length() < mon.H * 0.3:
				hit = true
				mon.take_damage(s.dmg, m.global_position)
				G.on_monster_hit(s.dmg)
				if s.kind != "bullet": G.fx.explosion(m.global_position, 7.0 if s.kind == "shell" else 9.0, true)
				else: G.fx.sparks(m.global_position, 0.5)
		if not hit and (m.global_position.y < 0.5 or s.t > 6.0):
			hit = true
			if s.kind != "bullet": G.fx.explosion(m.global_position, 6.0, s.kind == "missile")
		if hit:
			m.queue_free()
			shots.remove_at(i)
		i -= 1

# ------------------------------------------------------------------ obrażenia od potwora
func _kill(u: Dictionary, push: Vector3 = Vector3.ZERO) -> void:
	if u.dead: return
	u.dead = true
	u.wreck_t = 12.0
	var n: Node3D = u.node
	var p := n.global_position
	G.fx.explosion(p + Vector3(0, 4, 0), 12.0 if u.kind != "barrier" else 5.0)
	if u.kind in ["heli", "jet"]:
		# spada na ziemię
		var tw := create_tween()
		var land := Vector3(p.x + push.x * 3.0 + rng.randf_range(-30, 30), 0, p.z + push.z * 3.0 + rng.randf_range(-30, 30))
		tw.tween_property(n, "global_position", land, clampf(p.y / 60.0, 0.6, 3.0)).set_ease(Tween.EASE_IN)
		tw.parallel().tween_property(n, "rotation", n.rotation + Vector3(1.2, 6.0, 0.5), 2.0)
		tw.tween_callback(func():
			G.fx.explosion(land + Vector3(0, 4, 0), 14.0)
			G.city.hit(land + Vector3(0, 6, 0), 14.0, 1.0, Vector3.ZERO, 1))
		if u.rotor: u.rotor.visible = false
	else:
		n.rotation += Vector3(rng.randf_range(-0.3, 0.3), rng.randf_range(-1, 1), rng.randf_range(-0.5, 0.5))
		G.fx.fire(p + Vector3(0, 3, 0), 5.0, 10.0)
	# wrak: przyciemnienie
	_darken(n)
	if u.anim: u.anim.speed_scale = 0.0
	if kills.has(u.kind): kills[u.kind] += 1
	var pts := {"tank": 600, "apc": 350, "launcher": 450, "heli": 900, "jet": 1500, "barrier": 80}
	G.add_score(pts.get(u.kind, 100), p + Vector3(0, 10, 0), {"tank": "CZOŁG", "apc": "TRANSPORTER", "launcher": "WYRZUTNIA", "heli": "HELIKOPTER", "jet": "MYŚLIWIEC", "barrier": ""}.get(u.kind, ""))
	G.on_unit_killed(u.kind)

func _darken(n: Node) -> void:
	var stack := [n]
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.06, 0.055, 0.05)
	m.roughness = 1.0
	while stack.size() > 0:
		var x = stack.pop_back()
		if x is MeshInstance3D: x.material_override = m
		for c in x.get_children(): stack.append(c)

func crush(p: Vector3, r: float) -> void:
	for u in units:
		if u.dead or u.kind in ["heli", "jet"]: continue
		var q: Vector3 = u.node.global_position
		if Vector2(q.x - p.x, q.z - p.z).length() < r: _kill(u)

func damage_area(p: Vector3, r: float, dmg: float) -> void:
	for u in units:
		if u.dead: continue
		var q: Vector3 = u.node.global_position
		if q.distance_to(p) < r + (10.0 if u.kind in ["heli", "jet"] else 0.0):
			u.hp -= dmg
			if u.hp <= 0.0: _kill(u, (q - p).normalized() * 20.0)

func hit_air(p: Vector3, r: float) -> bool:
	for u in units:
		if u.dead or not u.kind in ["heli", "jet"]: continue
		if u.node.global_position.distance_to(p) < r + 8.0:
			_kill(u)
			return true
	return false

func beam_line(a: Vector3, b: Vector3, w: float) -> void:
	for u in units:
		if u.dead: continue
		var q: Vector3 = u.node.global_position
		var ab := b - a
		var t := clampf((q - a).dot(ab) / maxf(ab.length_squared(), 0.01), 0.0, 1.0)
		if (a + ab * t).distance_to(q) < w + 6.0: _kill(u)

func scare(p: Vector3, r: float) -> void:
	for u in units:
		if not u.dead and u.node.global_position.distance_to(p) < r: u.flee = 5.0

## Chwytanie pojazdu: usuwa najbliższy pojazd naziemny i zwraca jego typ
func take_nearest(p: Vector3, r: float):
	var best = null
	var bd := r
	for u in units:
		if u.dead or u.kind in ["heli", "jet", "barrier"]: continue
		var d := Vector2(u.node.global_position.x - p.x, u.node.global_position.z - p.z).length()
		if d < bd: bd = d; best = u
	if best == null: return null
	best.dead = true
	best.wreck_t = 0.0
	best.node.visible = false
	if kills.has(best.kind): kills[best.kind] += 1
	G.add_score(300, p, "")
	G.on_unit_killed(best.kind)
	return "tank" if best.kind == "tank" else "car"
