extends SceneTree
func _rel(x, root):
	var t = Transform3D.IDENTITY
	var cur = x
	while cur != root and cur is Node3D:
		t = cur.transform * t
		cur = cur.get_parent()
	return t
func _init():
	for p in ["res://assets/models/Trex.glb","res://assets/models/George.glb","res://assets/models/Enemy_Large.glb","res://assets/models/Spider.glb","res://assets/models/Tank.glb"]:
		var n = load(p).instantiate()
		get_root().add_child(n)
		var mn = Vector3(1e9,1e9,1e9); var mx = -mn
		var stack = [n]
		while stack.size():
			var x = stack.pop_back()
			for c in x.get_children(): stack.append(c)
			if not (x is MeshInstance3D): continue
			var sk = x.get_node_or_null(x.skeleton) if x.skin else null
			var st = _rel(sk, n) if sk else _rel(x, n)
			for s in x.mesh.get_surface_count():
				var a = x.mesh.surface_get_arrays(s)
				var V = a[Mesh.ARRAY_VERTEX]; var B = a[Mesh.ARRAY_BONES]; var W = a[Mesh.ARRAY_WEIGHTS]
				var per = 4 if B != null and B.size() == V.size()*4 else (8 if B != null and B.size()==V.size()*8 else 0)
				for i in range(0, V.size(), 7):
					var v = V[i]; var q = Vector3.ZERO
					if sk and per > 0:
						for k in per:
							var w = W[i*per+k]
							if w <= 0.0: continue
							var bi = B[i*per+k]
							var bone = x.skin.get_bind_bone(bi)
							if bone < 0: bone = sk.find_bone(x.skin.get_bind_name(bi))
							q += w * (sk.get_bone_global_pose(bone) * x.skin.get_bind_pose(bi) * v)
						q = st * q
					else: q = st * v
					mn = mn.min(q); mx = mx.max(q)
		print(p.get_file(), " min ", mn, " max ", mx, " size ", mx - mn)
	quit()
