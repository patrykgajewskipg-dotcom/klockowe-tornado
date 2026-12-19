extends SceneTree
func _rel(x, root):
	var t = Transform3D.IDENTITY
	var cur = x
	while cur != root and cur is Node3D:
		t = cur.transform * t
		cur = cur.get_parent()
	return t
func _find(n, cls):
	if n.get_class() == cls: return n
	for c in n.get_children():
		var r = _find(c, cls)
		if r: return r
	return null
func _init():
	for p in ["res://assets/models/Trex.glb","res://assets/models/George.glb","res://assets/models/Enemy_Large.glb","res://assets/models/Spider.glb","res://assets/models/Tank.glb"]:
		var n = load(p).instantiate()
		get_root().add_child(n)
		var sk = _find(n, "Skeleton3D")
		var t = _rel(sk, n)
		var mn = Vector3(1e9,1e9,1e9); var mx = -mn
		for i in sk.get_bone_count():
			var q = t * sk.get_bone_global_pose(i).origin
			mn = mn.min(q); mx = mx.max(q)
		print(p.get_file(), " bones ", sk.get_bone_count(), " min ", mn, " max ", mx, " skel_scale ", t.basis.get_scale())
	quit()
