extends Node3D
## Miasto z klocków: dzielnice, budynki z elementów, ulice, parki, latarnie, wiadukt, port.
## Zniszczenia: elementy znikają w miejscu uderzenia, odsłaniają wnętrze, budynki tracą
## podparcie i zawalają się (pionowo lub przewracają się na sąsiednie).

const BLOCK := 110.0
const ROAD := 22.0
const SECT := 4
const LH := 7.0  # wysokość warstwy (2 piętra)

enum { D_DOWNTOWN, D_RESID, D_INDUSTRY, D_PORT, D_COMMERCE, D_SUBURB }

class Bld:
	var pos: Vector3
	var ps: Vector3
	var nx: int
	var ny: int
	var nz: int
	var style: int
	var hue: float
	var seed: float
	var alive: PackedByteArray
	var inst: PackedInt32Array
	var dmg: PackedFloat32Array
	var sector: int
	var total: int
	var count: int
	var collapsed := false
	var kind := 0          # 0 budynek, 1 filar, 2 przęsło wiaduktu
	var supports: Array = []
	var district := 0
	var value := 10        # punkty za element

var nb := 14
var size := 0.0
var half := 0.0
var blds: Array = []
var grid := {}            # komórka -> [id budynków]
const GCELL := 55.0
var sect_mm: Array = []   # MultiMesh na sektor
var sect_count: PackedInt32Array
var facade_mat: ShaderMaterial
var ground_mat: ShaderMaterial
var water_mat: ShaderMaterial
var box_mesh: BoxMesh
var zone_img: Image
var dmg_img: Image
var dmg_tex: ImageTexture
var dmg_dirty := false
var dmg_t := 0.0
var falling: Array = []
var debris_pool: Array = []
var debris_next := 0
var debris_mat: StandardMaterial3D
var props := {}           # typ -> {mm, pos:PackedVector3Array, alive:PackedByteArray, grid}
var rng := RandomNumberGenerator.new()
var total_pieces := 0
var destroyed_pieces := 0
var buildings_down := 0
var zone: Array = []      # [i][j] -> dzielnica
var park: Array = []
var noise_tex: Texture2D

func _ready() -> void:
	pass

func build(quality: int, seed_v: int = 1234) -> void:
	rng.seed = seed_v
	nb = [16, 14, 11][clamp(quality, 0, 2)]
	size = nb * BLOCK
	half = size * 0.5
	noise_tex = load("res://assets/textures/noise.png")
	box_mesh = BoxMesh.new()
	box_mesh.size = Vector3.ONE
	facade_mat = ShaderMaterial.new()
	facade_mat.shader = load("res://shaders/facade.gdshader")
	facade_mat.set_shader_parameter("noise_tex", noise_tex)
	box_mesh.material = facade_mat
	_plan_zones()
	_make_ground()
	for s in SECT * SECT:
		sect_mm.append([])
	sect_count = PackedInt32Array()
	sect_count.resize(SECT * SECT)
	for j in nb:
		for i in nb:
			_fill_block(i, j)
	_make_viaduct()
	_finalize_multimesh()
	_make_props()
	_make_debris_pool([70, 45, 24][clamp(quality, 0, 2)])

# ---------------------------------------------------------------- strefy
func _plan_zones() -> void:
	zone_img = Image.create(nb, nb, false, Image.FORMAT_RGBA8)
	var c := (nb - 1) * 0.5
	for i in nb:
		zone.append([])
		park.append([])
		for j in nb:
			var d := Vector2(i - c, j - c).length()
			var z := D_RESID
			if j >= nb - 1: z = D_PORT
			elif d < nb * 0.2: z = D_DOWNTOWN
			elif i >= nb - 3 and j >= 2: z = D_INDUSTRY
			elif d < nb * 0.3: z = D_COMMERCE
			elif (i <= 1 or j <= 1) and d > nb * 0.38: z = D_SUBURB
			var pk := false
			if (z == D_RESID or z == D_COMMERCE) and rng.randf() < 0.09: pk = true
			# duży park miejski obok centrum
			if i == int(c) - 3 and (j == int(c) or j == int(c) + 1): pk = true
			zone[i].append(z)
			park[i].append(pk)
			zone_img.set_pixel(i, j, Color(z / 10.0, 1.0 if pk else 0.0, 0.0, 1.0))

func district_at(p: Vector3) -> int:
	var i := int(floor((p.x + half) / BLOCK)); var j := int(floor((p.z + half) / BLOCK))
	if i < 0 or j < 0 or i >= nb or j >= nb: return -1
	return zone[i][j]

func _make_ground() -> void:
	ground_mat = ShaderMaterial.new()
	ground_mat.shader = load("res://shaders/ground.gdshader")
	ground_mat.set_shader_parameter("noise_tex", noise_tex)
	ground_mat.set_shader_parameter("zone_tex", ImageTexture.create_from_image(zone_img))
	ground_mat.set_shader_parameter("block", BLOCK)
	ground_mat.set_shader_parameter("road", ROAD)
	ground_mat.set_shader_parameter("nb", float(nb))
	ground_mat.set_shader_parameter("half_size", half)
	dmg_img = Image.create(512, 512, false, Image.FORMAT_RGBA8)
	dmg_img.fill(Color(0, 0, 0, 1))
	dmg_tex = ImageTexture.create_from_image(dmg_img)
	ground_mat.set_shader_parameter("damage_tex", dmg_tex)
	var pm := PlaneMesh.new()
	pm.size = Vector2(size + 1600, size + 800)
	pm.center_offset = Vector3(0, 0, -400)
	pm.subdivide_width = 8
	pm.subdivide_depth = 8
	var g := MeshInstance3D.new()
	g.mesh = pm
	g.material_override = ground_mat
	g.position = Vector3(0, 0, 0)
	add_child(g)
	var body := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	var ws := WorldBoundaryShape3D.new()
	cs.shape = ws
	body.add_child(cs)
	add_child(body)
	# morze za portem
	water_mat = ShaderMaterial.new()
	water_mat.shader = load("res://shaders/water.gdshader")
	water_mat.set_shader_parameter("noise_tex", noise_tex)
	var wm := PlaneMesh.new()
	wm.size = Vector2(size + 3000, 1600)
	var w := MeshInstance3D.new()
	w.mesh = wm
	w.material_override = water_mat
	w.position = Vector3(0, 1.2, half + 800)
	add_child(w)
	# daleki brzeg i horyzont (żeby nie było krawędzi świata)
	var fm := PlaneMesh.new()
	fm.size = Vector2(9000, 9000)
	var far := MeshInstance3D.new()
	far.mesh = fm
	var fmat := StandardMaterial3D.new()
	fmat.albedo_color = Color(0.17, 0.21, 0.1)
	fmat.roughness = 1.0
	far.material_override = fmat
	far.position = Vector3(0, -0.6, -1500)
	add_child(far)

# ---------------------------------------------------------------- budynki
func _lot_origin(i: int, j: int) -> Vector3:
	return Vector3(-half + i * BLOCK + ROAD + 4.0, 0, -half + j * BLOCK + ROAD + 4.0)

func _fill_block(i: int, j: int) -> void:
	if park[i][j]:
		_park_block(i, j)
		return
	var o := _lot_origin(i, j)
	var inner := BLOCK - ROAD - 8.0   # ok. 80 m
	var z: int = zone[i][j]
	var c := (nb - 1) * 0.5
	var dc := Vector2(i - c, j - c).length() / (nb * 0.2)
	match z:
		D_DOWNTOWN:
			if rng.randf() < 0.3:
				var w := rng.randf_range(34, 48)
				var h := lerpf(240.0, 120.0, clampf(dc, 0, 1)) * rng.randf_range(0.8, 1.1)
				_add_bld(o + Vector3((inner - w) * 0.5, 0, (inner - w) * 0.5), Vector3(w, h, w), 0 if rng.randf() < 0.75 else 1, z)
				_plaza_trees(o, inner)
			else:
				for q in 4:
					var lo := o + Vector3((q % 2) * inner * 0.5, 0, (q / 2) * inner * 0.5)
					var w := rng.randf_range(24, 34); var d := rng.randf_range(24, 34)
					var h := lerpf(190.0, 70.0, clampf(dc, 0, 1)) * rng.randf_range(0.5, 1.15)
					var st := 0 if rng.randf() < 0.6 else 1
					_add_bld(lo + Vector3((inner * 0.5 - w) * 0.5, 0, (inner * 0.5 - d) * 0.5), Vector3(w, h, d), st, z)
		D_COMMERCE:
			for q in 4:
				var lo := o + Vector3((q % 2) * inner * 0.5, 0, (q / 2) * inner * 0.5)
				var w := rng.randf_range(28, 38); var d := rng.randf_range(26, 36)
				var h := rng.randf_range(14, 50)
				_add_bld(lo + Vector3((inner * 0.5 - w) * 0.5, 0, (inner * 0.5 - d) * 0.5), Vector3(w, h, d), 6 if rng.randf() < 0.65 else 1, z)
		D_RESID:
			if rng.randf() < 0.45:
				# bloki z wielkiej płyty
				var h := rng.randf_range(28, 46)
				if rng.randf() < 0.5:
					_add_bld(o + Vector3(4, 0, 6), Vector3(inner - 8, h, 13), 3, z)
					_add_bld(o + Vector3(4, 0, inner - 20), Vector3(inner - 8, h * rng.randf_range(0.6, 1.0), 13), 3, z)
				else:
					_add_bld(o + Vector3(6, 0, 4), Vector3(13, h, inner - 8), 3, z)
					_add_bld(o + Vector3(inner - 20, 0, 4), Vector3(13, h * rng.randf_range(0.6, 1.0), inner - 8), 3, z)
				_plaza_trees(o, inner)
			else:
				# kwartał kamienic wokół podwórza
				var h0 := rng.randf_range(14, 24)
				var n := 3
				var seg := inner / n
				for k in n:
					var hh := h0 * rng.randf_range(0.8, 1.2)
					_add_bld(o + Vector3(k * seg, 0, 0), Vector3(seg - 1, hh, 14), 2, z)
					_add_bld(o + Vector3(k * seg, 0, inner - 14), Vector3(seg - 1, h0 * rng.randf_range(0.8, 1.2), 14), 2, z)
				_add_bld(o + Vector3(0, 0, 15), Vector3(14, h0, inner - 30), 2, z)
				_add_bld(o + Vector3(inner - 14, 0, 15), Vector3(14, h0 * 1.1, inner - 30), 2, z)
		D_INDUSTRY:
			var w := rng.randf_range(45, 70); var d := rng.randf_range(30, 50)
			_add_bld(o + Vector3(2, 0, 2), Vector3(w, rng.randf_range(12, 20), d), 4, z)
			if rng.randf() < 0.6:
				_add_bld(o + Vector3(inner - 9, 0, inner - 9), Vector3(6, rng.randf_range(45, 70), 6), 1, z)  # komin
			_add_bld(o + Vector3(4, 0, inner - 24), Vector3(rng.randf_range(20, 34), rng.randf_range(8, 14), 20), 4, z)
		D_PORT:
			_add_bld(o + Vector3(2, 0, 2), Vector3(inner * 0.55, 16, 30), 4, z)
			# kontenery w stosach
			for r in 3:
				for k in 5:
					if rng.randf() < 0.25: continue
					var hgt := 2.6 * rng.randi_range(1, 4)
					_add_bld(o + Vector3(4 + k * 14.0, 0, 40 + r * 9.0), Vector3(12.2, hgt, 2.5 * 2.0), 5, z)
			if rng.randf() < 0.5:
				_crane(o + Vector3(inner - 14, 0, inner - 6))
		D_SUBURB:
			for a in 3:
				for b in 3:
					if rng.randf() < 0.15: continue
					var w := rng.randf_range(10, 15); var d := rng.randf_range(9, 13)
					_add_bld(o + Vector3(a * inner / 3.0 + 6, 0, b * inner / 3.0 + 6), Vector3(w, rng.randf_range(6, 10), d), 7, z)
			_plaza_trees(o, inner, 8)

func _crane(p: Vector3) -> void:
	_add_bld(p, Vector3(5, 50, 5), 9, D_PORT)
	_add_bld(p + Vector3(-34, 50, -1), Vector3(46, 4, 7), 9, D_PORT, 0.0)

func _add_bld(p: Vector3, s: Vector3, style: int, district: int, base_y: float = -1.0) -> Bld:
	var b := Bld.new()
	b.style = style
	b.district = district
	var target_w := 12.0 if style != 5 else 6.2
	b.nx = clampi(int(ceil(s.x / target_w)), 1, 6)
	b.nz = clampi(int(ceil(s.z / target_w)), 1, 6)
	var lh := LH if style != 5 else 2.6
	if style == 7: lh = s.y
	b.ny = maxi(1, int(round(s.y / lh)))
	b.ps = Vector3(s.x / b.nx, s.y / b.ny, s.z / b.nz)
	b.pos = Vector3(p.x, p.y, p.z)
	b.hue = rng.randf()
	b.seed = rng.randf()
	b.total = b.nx * b.ny * b.nz
	b.count = b.total
	b.alive = PackedByteArray(); b.alive.resize(b.total); b.alive.fill(1)
	b.inst = PackedInt32Array(); b.inst.resize(b.total)
	b.dmg = PackedFloat32Array(); b.dmg.resize(b.total)
	b.value = 12 if style == 0 else (8 if style in [1, 6] else (5 if style == 5 else 6))
	var cx := p.x + s.x * 0.5; var cz := p.z + s.z * 0.5
	var si := clampi(int((cx + half) / size * SECT), 0, SECT - 1)
	var sj := clampi(int((cz + half) / size * SECT), 0, SECT - 1)
	b.sector = sj * SECT + si
	var id := blds.size()
	blds.append(b)
	# rejestr w siatce przestrzennej
	var g0 := _gkey_range(p, p + s)
	for k in g0:
		if not grid.has(k): grid[k] = []
		grid[k].append(id)
	# indeksy instancji
	for idx in b.total:
		b.inst[idx] = sect_count[b.sector]
		sect_count[b.sector] += 1
	total_pieces += b.total
	return b

func _gkey_range(a: Vector3, b: Vector3) -> Array:
	var out := []
	var i0 := int(floor(a.x / GCELL)); var i1 := int(floor(b.x / GCELL))
	var j0 := int(floor(a.z / GCELL)); var j1 := int(floor(b.z / GCELL))
	for i in range(i0, i1 + 1):
		for j in range(j0, j1 + 1):
			out.append(i * 10007 + j)
	return out

func _piece_xform(b: Bld, ix: int, iy: int, iz: int) -> Transform3D:
	var c := b.pos + Vector3((ix + 0.5) * b.ps.x, (iy + 0.5) * b.ps.y, (iz + 0.5) * b.ps.z)
	return Transform3D(Basis.from_scale(b.ps), c)

func _piece_center(b: Bld, ix: int, iy: int, iz: int) -> Vector3:
	return b.pos + Vector3((ix + 0.5) * b.ps.x, (iy + 0.5) * b.ps.y, (iz + 0.5) * b.ps.z)

func _is_interior(b: Bld, ix: int, iy: int, iz: int) -> bool:
	return ix > 0 and iz > 0 and ix < b.nx - 1 and iz < b.nz - 1 and iy < b.ny - 1

var HIDDEN := Transform3D(Basis.from_scale(Vector3(0.0001, 0.0001, 0.0001)), Vector3(0, -500, 0))

func _finalize_multimesh() -> void:
	for s in SECT * SECT:
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_custom_data = true
		mm.mesh = box_mesh
		mm.instance_count = sect_count[s]
		sect_mm[s] = mm
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = mm
		add_child(mi)
	for b in blds:
		var mm: MultiMesh = sect_mm[b.sector]
		var cd := Color(b.style / 10.0, b.seed, b.hue, 0.0)
		var idx := 0
		for iy in b.ny:
			for iz in b.nz:
				for ix in b.nx:
					var ii: int = b.inst[idx]
					if _is_interior(b, ix, iy, iz):
						mm.set_instance_transform(ii, HIDDEN)
					else:
						mm.set_instance_transform(ii, _piece_xform(b, ix, iy, iz))
					mm.set_instance_custom_data(ii, cd)
					idx += 1

# ---------------------------------------------------------------- wiadukt
func _make_viaduct() -> void:
	# estakada wzdłuż jednej ulicy biegnącej z północy na południe
	var col := int(nb * 0.3)
	var x := -half + col * BLOCK + ROAD * 0.5
	var z := -half + 20.0
	var span := 30.0
	var deck_h := 15.0
	var prev_pillar := -1
	var decks := []
	while z < half - BLOCK:
		_add_bld(Vector3(x - 2.5, 0, z - 2.5), Vector3(5, deck_h, 5), 8, D_RESID).kind = 1
		var pid := blds.size() - 1
		if decks.size() > 0:
			blds[decks[-1]].supports.append(pid)
		var deck := _add_bld(Vector3(x - 8, deck_h, z), Vector3(16, 2.2, span), 8, D_RESID)
		deck.kind = 2
		deck.supports = [pid]
		decks.append(blds.size() - 1)
		z += span

# ---------------------------------------------------------------- rekwizyty
func _plaza_trees(o: Vector3, inner: float, n: int = 5) -> void:
	for k in n:
		var p := o + Vector3(rng.randf_range(2, inner - 2), 0, rng.randf_range(2, inner - 2))
		_queue_prop("tree", p)

func _park_block(i: int, j: int) -> void:
	var o := _lot_origin(i, j)
	var inner := BLOCK - ROAD - 8.0
	for k in 26:
		_queue_prop("tree", o + Vector3(rng.randf_range(0, inner), 0, rng.randf_range(0, inner)))

var prop_queue := {}
func _queue_prop(t: String, p: Vector3) -> void:
	if not prop_queue.has(t): prop_queue[t] = PackedVector3Array()
	prop_queue[t].append(p)

func _mesh_from_glb(path: String) -> Mesh:
	var sc: PackedScene = load(path)
	var n := sc.instantiate()
	var m: Mesh = null
	var stack := [n]
	while stack.size() > 0:
		var x = stack.pop_back()
		if x is MeshInstance3D:
			m = x.mesh
			break
		for c in x.get_children(): stack.append(c)
	n.free()
	return m

func _make_props() -> void:
	# latarnie wzdłuż ulic, sygnalizatory na skrzyżowaniach
	for i in nb + 1:
		for j in nb:
			var x := -half + i * BLOCK
			for k in 3:
				var zz := -half + j * BLOCK + ROAD + 12 + k * 28.0
				if i < nb: _queue_prop("lamp", Vector3(x + ROAD + 1.5, 0, zz))
	for i in nb:
		for j in nb:
			if (i + j) % 2 == 0:
				_queue_prop("tlight", Vector3(-half + i * BLOCK + ROAD + 1.5, 0, -half + j * BLOCK + ROAD + 1.5))
	var meshes := {
		"tree": ["res://assets/models/CommonTree_1.glb", 7.0],
		"lamp": ["res://assets/models/Streetlight_Single.glb", 2.6],
		"tlight": ["res://assets/models/TrafficLight.glb", 2.2],
	}
	for t in prop_queue.keys():
		var arr: PackedVector3Array = prop_queue[t]
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = _mesh_from_glb(meshes[t][0])
		mm.instance_count = arr.size()
		var sc: float = meshes[t][1]
		var alive := PackedByteArray(); alive.resize(arr.size()); alive.fill(1)
		var xf := []
		var pgrid := {}
		for k in arr.size():
			var s := sc * (rng.randf_range(0.8, 1.3) if t == "tree" else 1.0)
			var tr := Transform3D(Basis(Vector3.UP, rng.randf() * TAU if t == "tree" else PI * 0.5).scaled(Vector3(s, s, s)), arr[k])
			mm.set_instance_transform(k, tr)
			xf.append(tr)
			var key := int(floor(arr[k].x / GCELL)) * 10007 + int(floor(arr[k].z / GCELL))
			if not pgrid.has(key): pgrid[key] = []
			pgrid[key].append(k)
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = mm
		mi.visibility_range_end = 900.0 if t != "tree" else 1400.0
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF if t != "tree" else GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		add_child(mi)
		props[t] = {"mm": mm, "pos": arr, "alive": alive, "grid": pgrid, "xf": xf}

# ---------------------------------------------------------------- odłamki fizyczne
func _make_debris_pool(n: int) -> void:
	debris_mat = StandardMaterial3D.new()
	debris_mat.albedo_texture = load("res://assets/textures/concrete_a.png")
	debris_mat.normal_enabled = true
	debris_mat.normal_texture = load("res://assets/textures/concrete_n.png")
	debris_mat.uv1_triplanar = true
	debris_mat.uv1_scale = Vector3(0.2, 0.2, 0.2)
	debris_mat.roughness = 0.95
	var bm := BoxMesh.new()
	bm.size = Vector3.ONE
	bm.material = debris_mat
	for k in n:
		var rb := RigidBody3D.new()
		rb.mass = 50.0
		rb.gravity_scale = 2.2
		var cs := CollisionShape3D.new()
		var sh := BoxShape3D.new()
		sh.size = Vector3.ONE
		cs.shape = sh
		rb.add_child(cs)
		var mi := MeshInstance3D.new()
		mi.mesh = bm
		rb.add_child(mi)
		rb.process_mode = Node.PROCESS_MODE_DISABLED
		rb.visible = false
		rb.collision_layer = 4
		rb.collision_mask = 5
		rb.set_meta("life", 0.0)
		add_child(rb)
		debris_pool.append(rb)

func _spawn_debris(p: Vector3, s: Vector3, vel: Vector3, col: Color) -> void:
	if debris_pool.is_empty(): return
	var rb: RigidBody3D = debris_pool[debris_next]
	debris_next = (debris_next + 1) % debris_pool.size()
	var cs: CollisionShape3D = rb.get_child(0)
	(cs.shape as BoxShape3D).size = s
	var mi: MeshInstance3D = rb.get_child(1)
	mi.scale = s
	rb.process_mode = Node.PROCESS_MODE_INHERIT
	rb.visible = true
	rb.global_transform = Transform3D(Basis.from_euler(Vector3(rng.randf() * 3, rng.randf() * 3, rng.randf() * 3)), p)
	rb.linear_velocity = vel
	rb.angular_velocity = Vector3(rng.randf_range(-3, 3), rng.randf_range(-3, 3), rng.randf_range(-3, 3))
	rb.sleeping = false
	rb.set_meta("life", 9.0 + rng.randf() * 4.0)

# ---------------------------------------------------------------- zniszczenia
## Uderzenie w miasto. Zwraca liczbę zniszczonych elementów.
## kind: 0 cios/tupnięcie, 1 wybuch (osmala), 2 promień (osmala mocno)
func hit(center: Vector3, radius: float, force: float, dir: Vector3 = Vector3.ZERO, kind: int = 0, topple: bool = false) -> int:
	var destroyed := 0
	var ids := {}
	for k in _gkey_range(center - Vector3(radius, 0, radius), center + Vector3(radius, 0, radius)):
		if grid.has(k):
			for id in grid[k]: ids[id] = true
	var touched := []
	for id in ids.keys():
		var b: Bld = blds[id]
		if b.count <= 0: continue
		var bmin := b.pos
		var bmax := b.pos + Vector3(b.ps.x * b.nx, b.ps.y * b.ny, b.ps.z * b.nz)
		var cl := center.clamp(bmin, bmax)
		var r2 := radius + 6.0
		if cl.distance_squared_to(center) > r2 * r2: continue
		var n := _hit_bld(b, center, radius, force, dir, kind)
		if n > 0:
			destroyed += n
			touched.append(id)
		elif kind > 0:
			_scorch_bld(b, center, radius * 1.5, 0.5)
	for id in touched:
		_check_structure(id, center, dir, topple or force > 1.6)
	_hit_props(center, radius, dir, force)
	if kind > 0: stamp_ground(center, radius * 1.1, 0.9, 0.4)
	if destroyed > 0:
		destroyed_pieces += destroyed
	return destroyed

func _hit_bld(b: Bld, center: Vector3, radius: float, force: float, dir: Vector3, kind: int) -> int:
	var rel := center - b.pos
	var ix0 := clampi(int(floor((rel.x - radius) / b.ps.x)), 0, b.nx - 1)
	var ix1 := clampi(int(floor((rel.x + radius) / b.ps.x)), 0, b.nx - 1)
	var iy0 := clampi(int(floor((rel.y - radius) / b.ps.y)), 0, b.ny - 1)
	var iy1 := clampi(int(floor((rel.y + radius) / b.ps.y)), 0, b.ny - 1)
	var iz0 := clampi(int(floor((rel.z - radius) / b.ps.z)), 0, b.nz - 1)
	var iz1 := clampi(int(floor((rel.z + radius) / b.ps.z)), 0, b.nz - 1)
	var n := 0
	var mm: MultiMesh = sect_mm[b.sector]
	var pr := (b.ps.x + b.ps.y + b.ps.z) / 6.0
	var glass_done := false
	for iy in range(iy0, iy1 + 1):
		for iz in range(iz0, iz1 + 1):
			for ix in range(ix0, ix1 + 1):
				var idx := (iy * b.nz + iz) * b.nx + ix
				if b.alive[idx] == 0: continue
				var pc := _piece_center(b, ix, iy, iz)
				var d := pc.distance_to(center)
				if d > radius + pr: continue
				_destroy_piece(b, idx, ix, iy, iz, pc, dir, force, d / maxf(radius, 1.0))
				n += 1
				if not glass_done and b.style in [0, 1, 6]:
					glass_done = true
					G.fx.glass(pc, b.ps.x)
	if n > 0:
		G.audio.play3d("crumble", center, -2.0 + minf(n, 10) * 0.6)
		if kind > 0: _scorch_bld(b, center, radius * 1.6, 0.8)
		else: _scorch_bld(b, center, radius * 1.3, 0.25)
		G.add_destruction(n * b.value, center, b.style)
	return n

func _destroy_piece(b: Bld, idx: int, ix: int, iy: int, iz: int, pc: Vector3, dir: Vector3, force: float, dn: float) -> void:
	b.alive[idx] = 0
	b.count -= 1
	var mm: MultiMesh = sect_mm[b.sector]
	mm.set_instance_transform(b.inst[idx], HIDDEN)
	# odsłoń wnętrze
	for o in [Vector3i(1, 0, 0), Vector3i(-1, 0, 0), Vector3i(0, 1, 0), Vector3i(0, -1, 0), Vector3i(0, 0, 1), Vector3i(0, 0, -1)]:
		var jx: int = ix + o.x; var jy: int = iy + o.y; var jz: int = iz + o.z
		if jx < 0 or jy < 0 or jz < 0 or jx >= b.nx or jy >= b.ny or jz >= b.nz: continue
		var j := (jy * b.nz + jz) * b.nx + jx
		if b.alive[j] == 1 and _is_interior(b, jx, jy, jz):
			mm.set_instance_transform(b.inst[j], _piece_xform(b, jx, jy, jz))
	# efekty
	var away := (pc - Vector3(pc.x, 0, pc.z)).normalized()
	var push := dir * force * 22.0 * (1.2 - dn)
	G.fx.chunks(pc, b.ps, push + Vector3(0, 6 + force * 6, 0), b.style)
	if rng.randf() < 0.55:
		G.fx.dust(pc, maxf(b.ps.x, b.ps.y) * 1.3)
	if rng.randf() < 0.22 * force:
		var s := b.ps * rng.randf_range(0.28, 0.5)
		_spawn_debris(pc, s, push * 0.7 + Vector3(rng.randf_range(-6, 6), rng.randf_range(4, 14), rng.randf_range(-6, 6)), Color.GRAY)
	if b.style == 9 or b.style == 4 or b.style == 5:
		if rng.randf() < 0.3: G.fx.sparks(pc, 1.0)

func _scorch_bld(b: Bld, center: Vector3, r: float, amt: float) -> void:
	var mm: MultiMesh = sect_mm[b.sector]
	var cd := Color(b.style / 10.0, b.seed, b.hue, 0.0)
	var idx := 0
	for iy in b.ny:
		var py := b.pos.y + (iy + 0.5) * b.ps.y
		if absf(py - center.y) > r + b.ps.y:
			idx += b.nz * b.nx
			continue
		for iz in b.nz:
			for ix in b.nx:
				if b.alive[idx] == 1:
					var d := _piece_center(b, ix, iy, iz).distance_to(center)
					if d < r:
						var v := amt * (1.0 - d / r)
						if v > b.dmg[idx]:
							b.dmg[idx] = v
							cd.a = v
							mm.set_instance_custom_data(b.inst[idx], cd)
				idx += 1

## Sprawdza statykę budynku po uszkodzeniu: brak podparcia => zawalenie.
func _check_structure(id: int, center: Vector3, dir: Vector3, topple: bool) -> void:
	var b: Bld = blds[id]
	if b.count <= 0: return
	if b.kind == 1:
		# zniszczony filar => przęsła tracą podporę
		if b.count < b.total:
			for k in blds.size():
				var d: Bld = blds[k]
				if d.kind == 2 and d.count > 0 and d.supports.has(id):
					_collapse(k, 0, dir, false)
		return
	if b.kind == 2:
		if b.count < b.total * 0.5: _collapse(id, 0, dir, false)
		return
	var layer := b.nx * b.nz
	# niski budynek – rozpada się, gdy straci większość elementów
	if b.ny <= 2:
		if b.count < b.total * 0.45: _collapse(id, 0, dir, false)
		return
	for iy in b.ny - 1:
		var a := 0
		for k in layer:
			a += b.alive[iy * layer + k]
		if float(a) / layer < 0.42:
			# czy coś wisi wyżej?
			var above := 0
			for k in range((iy + 1) * layer, b.total): above += b.alive[k]
			if above > 0:
				_collapse(id, iy, dir, topple)
			return

func _collapse(id: int, from_y: int, dir: Vector3, topple: bool) -> void:
	var b: Bld = blds[id]
	var layer := b.nx * b.nz
	var mm: MultiMesh = sect_mm[b.sector]
	var pieces := []
	for idx in range(from_y * layer, b.total):
		if b.alive[idx] == 1:
			var iy := idx / layer; var r := idx % layer; var iz := r / b.nx; var ix := r % b.nx
			pieces.append([_piece_xform(b, ix, iy, iz), Color(b.style / 10.0, b.seed, b.hue, maxf(b.dmg[idx], 0.15))])
			b.alive[idx] = 0
			mm.set_instance_transform(b.inst[idx], HIDDEN)
	if pieces.is_empty(): return
	b.count -= pieces.size()
	var full := b.count <= 0
	if full:
		b.collapsed = true
		buildings_down += 1
	# punkt obrotu na wysokości zawalającej się warstwy, przy ścianie w stronę przewrócenia
	var tilt := Vector3(dir.x, 0, dir.z)
	if tilt.length() < 0.1: tilt = Vector3(rng.randf_range(-1, 1), 0, rng.randf_range(-1, 1))
	tilt = tilt.normalized()
	var bw := Vector3(b.ps.x * b.nx, 0, b.ps.z * b.nz)
	var base := b.pos + bw * 0.5 + Vector3(0, from_y * b.ps.y, 0)
	var pivot := base + Vector3(tilt.x * bw.x * 0.5, 0, tilt.z * bw.z * 0.5)
	var node := Node3D.new()
	add_child(node)
	node.global_position = pivot
	var fmm := MultiMesh.new()
	fmm.transform_format = MultiMesh.TRANSFORM_3D
	fmm.use_custom_data = true
	fmm.mesh = box_mesh
	fmm.instance_count = pieces.size()
	for k in pieces.size():
		var t: Transform3D = pieces[k][0]
		t.origin -= pivot
		fmm.set_instance_transform(k, t)
		fmm.set_instance_custom_data(k, pieces[k][1])
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = fmm
	node.add_child(mi)
	var h := b.ps.y * (b.ny - from_y)
	var tall := h > 40.0
	var f := {
		"node": node, "pivot": pivot, "axis": Vector3.UP.cross(tilt).normalized(), "tilt": tilt,
		"ang": 0.0, "angv": (0.25 if topple and tall else 0.05) + rng.randf() * 0.05, "vy": 0.0, "y": 0.0,
		"h": h, "t": 0.0, "fx": 0.0, "hitT": 0.0, "w": maxf(bw.x, bw.z), "style": b.style, "topple": topple and tall,
		"base": base, "count": pieces.size(), "kind": b.kind,
	}
	falling.append(f)
	var big := pieces.size() > 30
	G.audio.play3d("collapse" if big else "crumble", base + Vector3(0, h * 0.3, 0), 4.0 if big else 0.0)
	G.fx.dust_ring(base, maxf(bw.x, bw.z) * 0.8, h)
	G.add_collapse(pieces.size() * b.value, base + Vector3(0, h * 0.5, 0), full, h)
	if big: G.shake(0.6, base)

func _process(dt: float) -> void:
	_update_falling(dt)
	_update_debris(dt)
	dmg_t -= dt
	if dmg_dirty and dmg_t <= 0.0:
		dmg_dirty = false
		dmg_t = 0.25
		dmg_tex.update(dmg_img)

func _update_falling(dt: float) -> void:
	var i := falling.size() - 1
	while i >= 0:
		var f: Dictionary = falling[i]
		f.t += dt
		# opadanie: przyspieszenie mniejsze niż swobodne (masa, opór konstrukcji)
		f.vy -= 9.0 * dt * (1.0 if f.kind != 0 else 0.55)
		f.y += f.vy * dt
		f.angv += (0.35 if f.topple else 0.02) * dt * (1.0 + f.ang)
		f.ang = minf(f.ang + f.angv * dt, PI * 0.5)
		var node: Node3D = f.node
		node.global_transform = Transform3D(Basis(f.axis, f.ang), f.pivot + Vector3(0, f.y, 0))
		# kurz i gruz u podstawy
		f.fx -= dt
		if f.fx <= 0.0:
			f.fx = 0.12
			var gp: Vector3 = f.base
			gp.y = maxf(0.0, f.pivot.y + f.y)
			G.fx.dust(Vector3(gp.x + rng.randf_range(-1, 1) * f.w * 0.5, maxf(2.0, gp.y), gp.z + rng.randf_range(-1, 1) * f.w * 0.5), f.w * 0.9)
			if rng.randf() < 0.6:
				G.fx.chunks(Vector3(gp.x, maxf(2.0, gp.y + 4), gp.z), Vector3(6, 6, 6), Vector3(rng.randf_range(-12, 12), 10, rng.randf_range(-12, 12)), f.style)
		# przewracający się wieżowiec niszczy to, na co spada
		if f.topple and f.ang > 0.35:
			f.hitT -= dt
			if f.hitT <= 0.0:
				f.hitT = 0.12
				var top: Vector3 = (node.global_transform * Vector3(0, f.h * 0.85, 0))
				if top.y < f.h:
					hit(top, 14.0, 1.0, f.tilt, 0, false)
		var gone: bool = f.pivot.y + f.y < -f.h - 5.0 or f.t > 14.0
		if f.topple and f.ang >= PI * 0.5 - 0.01 and f.y < -6.0: gone = true
		if gone:
			if f.topple:
				var top2: Vector3 = (node.global_transform * Vector3(0, f.h * 0.6, 0))
				G.fx.dust_ring(Vector3(top2.x, 0, top2.z), f.w, 30.0)
				stamp_ground(Vector3(top2.x, 0, top2.z), f.w, 0.4, 0.6)
			stamp_ground(f.base, f.w * 0.9, 0.5, 0.5)
			node.queue_free()
			falling.remove_at(i)
		i -= 1

func _update_debris(dt: float) -> void:
	for rb in debris_pool:
		if not rb.visible: continue
		var l: float = rb.get_meta("life") - dt
		rb.set_meta("life", l)
		if l < 1.0:
			var mi: MeshInstance3D = rb.get_child(1)
			mi.scale *= 0.92
		if l <= 0.0:
			rb.visible = false
			rb.process_mode = Node.PROCESS_MODE_DISABLED

func _hit_props(center: Vector3, radius: float, dir: Vector3, force: float) -> void:
	for t in props.keys():
		var pr: Dictionary = props[t]
		var pg: Dictionary = pr.grid
		for k in _gkey_range(center - Vector3(radius, 0, radius), center + Vector3(radius, 0, radius)):
			if not pg.has(k): continue
			for idx in pg[k]:
				if pr.alive[idx] == 0: continue
				var p: Vector3 = pr.pos[idx]
				if Vector2(p.x - center.x, p.z - center.z).length() > radius + 2.0 or center.y - radius > 14.0: continue
				pr.alive[idx] = 0
				if t == "tree":
					# drzewo przewraca się (zostaje przechylone i spalone) albo znika
					var tr: Transform3D = pr.xf[idx]
					var ax := Vector3.UP.cross(Vector3(dir.x, 0, dir.z).normalized() if dir.length() > 0.1 else Vector3.RIGHT)
					if ax.length() < 0.1: ax = Vector3.RIGHT
					tr.basis = Basis(ax.normalized(), 1.4) * tr.basis
					pr.mm.set_instance_transform(idx, tr if rng.randf() < 0.6 else HIDDEN)
					G.fx.leaves(p + Vector3(0, 6, 0))
				else:
					pr.mm.set_instance_transform(idx, HIDDEN)
					G.fx.sparks(p + Vector3(0, 5, 0), 0.6)
				G.add_score(15, p, "")

## Ślad na ziemi: osmalenie (r) i pęknięcia (g)
func stamp_ground(p: Vector3, radius: float, scorch: float, crack: float) -> void:
	var W := dmg_img.get_width()
	var ext := size
	var cx := (p.x / ext + 0.5) * W; var cy := (p.z / ext + 0.5) * W
	var rr := radius / ext * W
	var r := int(ceil(rr)) + 1
	for y in range(int(cy) - r, int(cy) + r + 1):
		if y < 0 or y >= W: continue
		for x in range(int(cx) - r, int(cx) + r + 1):
			if x < 0 or x >= W: continue
			var d := Vector2(x - cx, y - cy).length() / maxf(rr, 0.5)
			if d > 1.0: continue
			var c := dmg_img.get_pixel(x, y)
			var k := (1.0 - d * d)
			c.r = maxf(c.r, scorch * k)
			c.g = maxf(c.g, crack * k * (0.6 + 0.4 * rng.randf()))
			dmg_img.set_pixel(x, y, c)
	dmg_dirty = true

func set_night(v: float, sky: Color) -> void:
	facade_mat.set_shader_parameter("night", v)
	facade_mat.set_shader_parameter("sky_col", sky)
	ground_mat.set_shader_parameter("night", v)
	water_mat.set_shader_parameter("sky_col", sky)

func set_wet(v: float) -> void:
	ground_mat.set_shader_parameter("wet", v)

## Czy punkt jest wewnątrz istniejącego elementu budynku
func solid_at(p: Vector3) -> bool:
	var k := int(floor(p.x / GCELL)) * 10007 + int(floor(p.z / GCELL))
	if not grid.has(k): return false
	for id in grid[k]:
		var b: Bld = blds[id]
		if b.count <= 0: continue
		var r := p - b.pos
		if r.x < 0 or r.y < 0 or r.z < 0: continue
		var ix := int(r.x / b.ps.x); var iy := int(r.y / b.ps.y); var iz := int(r.z / b.ps.z)
		if ix >= b.nx or iy >= b.ny or iz >= b.nz: continue
		if b.alive[(iy * b.nz + iz) * b.nx + ix] == 1: return true
	return false

## Najbliższy stojący budynek (dla celów misji / kamery)
func intact_fraction() -> float:
	return 1.0 - float(destroyed_pieces) / maxf(1.0, total_pieces)

func clamp_inside(p: Vector3) -> Vector3:
	var m := half + 60.0
	return Vector3(clampf(p.x, -m, m), p.y, clampf(p.z, -m, m + 300.0))

## Wyrywa fragment budynku (do rzucania) – zwraca rozmiar kawałka lub Vector3.ZERO
func rip_chunk(center: Vector3, radius: float) -> Vector3:
	var n := hit(center, radius, 0.3, Vector3.ZERO, 0)
	if n <= 0: return Vector3.ZERO
	var s := clampf(pow(n, 0.33) * 6.0, 6.0, 22.0)
	return Vector3(s, s * 0.8, s)
