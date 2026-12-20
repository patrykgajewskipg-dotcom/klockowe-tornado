extends RefCounted




const STYLE_PLAIN: = 0.0
const STYLE_TENEMENT: = 1.0 / 8.0
const STYLE_FLATS: = 2.0 / 8.0
const STYLE_OFFICE: = 3.0 / 8.0
const STYLE_SHOP: = 4.0 / 8.0
const STYLE_GLASS: = 5.0 / 8.0
const STYLE_METAL: = 6.0 / 8.0
const STYLE_GLOW: = 7.0 / 8.0

static var _prims: = { }

var verts: = PackedVector3Array()
var norms: = PackedVector3Array()
var cols: = PackedColorArray()
var idx: = PackedInt32Array()


static func _prim(kind: String) -> Array:
	if _prims.has(kind):
		return _prims[kind]
	var m: PrimitiveMesh
	match kind:
		"box":
			var b: = BoxMesh.new()
			b.size = Vector3.ONE
			m = b
		"cyl":
			var c: = CylinderMesh.new()
			c.top_radius = 0.5
			c.bottom_radius = 0.5
			c.height = 1.0
			c.radial_segments = 8
			c.rings = 1
			m = c
		"cone":
			var c: = CylinderMesh.new()
			c.top_radius = 0.0
			c.bottom_radius = 0.5
			c.height = 1.0
			c.radial_segments = 8
			c.rings = 1
			m = c
		"sphere":
			var s: = SphereMesh.new()
			s.radius = 0.5
			s.height = 1.0
			s.radial_segments = 8
			s.rings = 5
			m = s
	var arr: = m.get_mesh_arrays()
	_prims[kind] = arr
	return arr


func add(kind: String, xf: Transform3D, c: Color, style: = STYLE_PLAIN) -> void:
	var src: = _prim(kind)
	var sv: PackedVector3Array = src[Mesh.ARRAY_VERTEX]
	var sn: PackedVector3Array = src[Mesh.ARRAY_NORMAL]
	var si: PackedInt32Array = src[Mesh.ARRAY_INDEX]
	var base: = verts.size()
	var nb: = xf.basis.inverse().transposed()
	var col: = Color(c.r, c.g, c.b, style)
	for k in sv.size():
		verts.append(xf * sv[k])
		norms.append((nb * sn[k]).normalized())
		cols.append(col)
	for k in si.size():
		idx.append(base + si[k])


func box(center: Vector3, size: Vector3, c: Color, style: = STYLE_PLAIN) -> void:
	add("box", Transform3D(Basis.from_scale(size), center), c, style)


func box_rot(center: Vector3, size: Vector3, yaw: float, c: Color, style: = STYLE_PLAIN, pitch: = 0.0) -> void:
	var b: = Basis(Vector3.UP, yaw) * Basis(Vector3.RIGHT, pitch) * Basis.from_scale(size)
	add("box", Transform3D(b, center), c, style)


func cyl(center: Vector3, radius: float, height: float, c: Color, style: = STYLE_PLAIN) -> void:
	add("cyl", Transform3D(Basis.from_scale(Vector3(radius * 2.0, height, radius * 2.0)), center), c, style)


func cone(center: Vector3, radius: float, height: float, c: Color, style: = STYLE_PLAIN) -> void:
	add("cone", Transform3D(Basis.from_scale(Vector3(radius * 2.0, height, radius * 2.0)), center), c, style)


func sphere(center: Vector3, size: Vector3, c: Color, style: = STYLE_PLAIN) -> void:
	add("sphere", Transform3D(Basis.from_scale(size), center), c, style)


func vertex_count() -> int:
	return verts.size()


func commit() -> ArrayMesh:
	var arr: = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = verts
	arr[Mesh.ARRAY_NORMAL] = norms
	arr[Mesh.ARRAY_COLOR] = cols
	arr[Mesh.ARRAY_INDEX] = idx
	var m: = ArrayMesh.new()
	if verts.size() > 0:
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m
