extends RefCounted



static var _mats: = { }


static func merged_boxes(parts: Array) -> ArrayMesh:

	var box: = BoxMesh.new()
	box.size = Vector3.ONE
	var src: = box.get_mesh_arrays()
	var sv: PackedVector3Array = src[Mesh.ARRAY_VERTEX]
	var sn: PackedVector3Array = src[Mesh.ARRAY_NORMAL]
	var si: PackedInt32Array = src[Mesh.ARRAY_INDEX]
	var verts: = PackedVector3Array()
	var norms: = PackedVector3Array()
	var cols: = PackedColorArray()
	var idx: = PackedInt32Array()
	for part in parts:
		var xf: Transform3D = part[0]
		var c: Color = part[1]
		var base: = verts.size()
		var nb: = xf.basis.inverse().transposed()
		for k in sv.size():
			verts.append(xf * sv[k])
			norms.append((nb * sn[k]).normalized())
			cols.append(c)
		for k in si.size():
			idx.append(base + si[k])
	var arr: = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = verts
	arr[Mesh.ARRAY_NORMAL] = norms
	arr[Mesh.ARRAY_COLOR] = cols
	arr[Mesh.ARRAY_INDEX] = idx
	var m: = ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m


static func merged_meshes(parts: Array) -> ArrayMesh:

	var verts: = PackedVector3Array()
	var norms: = PackedVector3Array()
	var cols: = PackedColorArray()
	var idx: = PackedInt32Array()
	for part in parts:
		var src: Array = (part[0] as Mesh).surface_get_arrays(0)
		var xf: Transform3D = part[1]
		var c: Color = part[2]
		var nb: = xf.basis.inverse().transposed()
		var sv: PackedVector3Array = src[Mesh.ARRAY_VERTEX]
		var sn: PackedVector3Array = src[Mesh.ARRAY_NORMAL]
		var si: PackedInt32Array = src[Mesh.ARRAY_INDEX]
		var base: = verts.size()
		for k in sv.size():
			verts.append(xf * sv[k])
			norms.append((nb * sn[k]).normalized())
			cols.append(c)
		for k in si.size():
			idx.append(base + si[k])
	var arr: = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = verts
	arr[Mesh.ARRAY_NORMAL] = norms
	arr[Mesh.ARRAY_COLOR] = cols
	arr[Mesh.ARRAY_INDEX] = idx
	var m: = ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m


static func vc_material(rough: = 0.8, metal: = 0.0) -> StandardMaterial3D:
	var key: = "%.2f_%.2f" % [rough, metal]
	if not _mats.has(key):
		var m: = StandardMaterial3D.new()
		m.vertex_color_use_as_albedo = true
		m.vertex_color_is_srgb = true
		m.roughness = rough
		m.metallic = metal
		_mats[key] = m
	return _mats[key]


static func box_xf(pos: Vector3, size: Vector3) -> Transform3D:
	return Transform3D(Basis.from_scale(size), pos)
