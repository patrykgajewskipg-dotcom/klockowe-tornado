extends SceneTree
func _init():
	for p in ["res://assets/models/Trex.glb","res://assets/models/George.glb","res://assets/models/Enemy_Large.glb","res://assets/models/Spider.glb","res://assets/models/Tank.glb","res://assets/models/CommonTree_1.glb","res://assets/models/Streetlight_Single.glb"]:
		var n = load(p).instantiate()
		var stack = [[n, Transform3D.IDENTITY]]
		while stack.size() > 0:
			var e = stack.pop_back()
			var x = e[0]; var t = e[1]
			if x is Node3D: t = t * x.transform if x != n else t
			if x is MeshInstance3D: print(p.get_file(), " mesh ", x.name, " aabb ", x.get_aabb(), " xform_scale ", t.basis.get_scale(), " origin ", t.origin, " skin ", x.skin != null)
			for c in x.get_children(): stack.append([c, t])
		print(p.get_file(), " root children: ", n.get_children().map(func(c): return c.name + ":" + str(c.get("scale"))))
	quit()
