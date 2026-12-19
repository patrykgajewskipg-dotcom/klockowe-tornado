extends Node
## Globalny stan gry (autoload „G”): odniesienia do systemów, punkty, combo, zapis, osiągnięcia.

var city
var fx
var audio
var monster
var military
var traffic
var ui
var main
var camera: Camera3D

# ------------------------------------------------------------------ ustawienia i zapis
var settings := {"quality": 1, "time": 0, "sfx": 0.9, "music": 0.55, "army": true, "god": false, "shake": true, "monster": "titan", "skin": {"titan": 0, "colossus": 0, "behemoth": 0, "xeno": 0}}
var save := {"total": 0, "best": {}, "stats": {"pieces": 0, "towers": 0, "tanks": 0, "helis": 0, "jets": 0, "cars": 0, "games": 0, "time": 0.0}, "ach": {}, "challenges": {}}
const SAVE_PATH := "user://kaiju_save.json"

const UNLOCK := {"titan": 0, "colossus": 0, "behemoth": 300000, "xeno": 800000}
const ACH := {
	"tower": ["Pierwszy wieżowiec", "Zawal budynek wyższy niż 100 m"],
	"domino": ["Domino", "Przewróć wieżowiec na inny budynek"],
	"combo10": ["Szał zniszczenia", "Osiągnij mnożnik combo x6"],
	"tanks20": ["Pogromca czołgów", "Zniszcz łącznie 20 czołgów"],
	"helis10": ["Czyste niebo", "Zestrzel łącznie 10 helikopterów"],
	"ruin30": ["Ruina", "Zniszcz 30% miasta w jednej grze"],
	"swim": ["Pływak", "Wejdź do morza"],
	"wave5": ["Nie do zatrzymania", "Przetrwaj do 5. poziomu zagrożenia"],
	"million": ["Milioner zniszczeń", "Zdobądź łącznie 1 000 000 punktów"],
}
# skórki odblokowywane osiągnięciami: [potwór, nr skórki, osiągnięcie]
const SKIN_UNLOCK := [["titan", 1, "tower"], ["titan", 2, "combo10"], ["colossus", 1, "tanks20"], ["colossus", 2, "million"],
	["behemoth", 1, "ruin30"], ["behemoth", 2, "wave5"], ["xeno", 1, "helis10"], ["xeno", 2, "domino"]]

func _ready() -> void:
	load_save()

func load_save() -> void:
	if not FileAccess.file_exists(SAVE_PATH): return
	var f := FileAccess.open(SAVE_PATH, FileAccess.READ)
	if f == null: return
	var d = JSON.parse_string(f.get_as_text())
	if typeof(d) != TYPE_DICTIONARY: return
	if d.has("settings"):
		for k in d.settings.keys(): settings[k] = d.settings[k]
	if d.has("save"):
		for k in d.save.keys(): save[k] = d.save[k]
	settings.quality = int(settings.quality)
	settings.time = int(settings.time)

func write_save() -> void:
	var f := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if f == null: return
	f.store_string(JSON.stringify({"settings": settings, "save": save}))

func is_unlocked(m: String) -> bool:
	return int(save.total) >= UNLOCK[m]

func skin_unlocked(m: String, i: int) -> bool:
	if i == 0: return true
	for s in SKIN_UNLOCK:
		if s[0] == m and s[1] == i: return save.ach.has(s[2])
	return false

func skin_hint(m: String, i: int) -> String:
	for s in SKIN_UNLOCK:
		if s[0] == m and s[1] == i: return ACH[s[2]][0]
	return ""

# ------------------------------------------------------------------ punkty i combo
var score := 0
var combo := 0
var combo_t := 0.0
var mult := 1.0
var best_combo := 0
var game_on := false
var mode := "sandbox"
var tank_kills := 0
var heli_kills := 0
var towers := 0
var dmg_taken := 0.0
var game_time := 0.0
var hit_burst := 0
var hit_burst_t := 0.0

func reset_score() -> void:
	score = 0; combo = 0; combo_t = 0.0; mult = 1.0; best_combo = 0
	tank_kills = 0; heli_kills = 0; towers = 0; dmg_taken = 0.0; game_time = 0.0

func _mult() -> float:
	return minf(8.0, 1.0 + floorf(combo / 6.0) * 0.5)

func _bump_combo(n: int) -> void:
	combo += n
	combo_t = 3.0
	var m := _mult()
	if m > mult and ui: ui.combo_pop(m)
	mult = m
	best_combo = maxi(best_combo, int(mult))
	if mult >= 6.0: unlock("combo10")

func add_score(points: int, pos: Vector3, label: String) -> void:
	if not game_on: return
	var p := int(points * mult)
	score += p
	if ui and label != "": ui.popup(pos, "%s +%d" % [label, p])
	elif ui and p >= 500: ui.popup(pos, "+%d" % p)

func add_destruction(points: int, pos: Vector3, style: int) -> void:
	if not game_on: return
	_bump_combo(1)
	hit_burst += points
	hit_burst_t = 0.25
	score += int(points * mult)

func add_collapse(points: int, pos: Vector3, full: bool, h: float) -> void:
	if not game_on: return
	_bump_combo(4)
	var bonus := int(points * 2 * mult) + (int(h * 40) if full else 0)
	score += bonus
	if ui and (h > 45.0 or bonus > 1500): ui.popup(pos, ("ZAWALENIE! +%d" if h > 60 else "+%d") % bonus, h > 60)
	if full and h > 80.0:
		towers += 1
		save.stats.towers = int(save.stats.towers) + 1
	if full and h > 100.0: unlock("tower")
	if h > 120.0 and full:
		# filmowe ujęcie: chwilowe spowolnienie
		if main: main.slowmo(0.45, 1.1)

func on_unit_killed(kind: String) -> void:
	_bump_combo(3)
	match kind:
		"tank":
			tank_kills += 1
			save.stats.tanks = int(save.stats.tanks) + 1
			if int(save.stats.tanks) >= 20: unlock("tanks20")
		"heli":
			heli_kills += 1
			save.stats.helis = int(save.stats.helis) + 1
			if int(save.stats.helis) >= 10: unlock("helis10")
		"jet":
			save.stats.jets = int(save.stats.jets) + 1

func on_monster_hit(dmg: float) -> void:
	dmg_taken += dmg
	if ui: ui.hurt()

func on_monster_dead() -> void:
	if main: main.monster_died()

func unlock(id: String) -> void:
	if save.ach.has(id): return
	save.ach[id] = true
	if ui: ui.achievement(ACH[id][0], ACH[id][1])
	if audio: audio.play("achievement", -2.0)
	write_save()

func _process(dt: float) -> void:
	if combo_t > 0.0:
		combo_t -= dt
		if combo_t <= 0.0:
			combo = 0
			mult = 1.0
	if hit_burst_t > 0.0:
		hit_burst_t -= dt
		if hit_burst_t <= 0.0:
			if hit_burst >= 2500 and ui: ui.popup(monster.global_position + Vector3(0, monster.H * 1.2, 0) if monster else Vector3.ZERO, "MASAKRA! +%d" % int(hit_burst * 0.5 * mult), true)
			if hit_burst >= 2500: score += int(hit_burst * 0.5 * mult)
			hit_burst = 0

# ------------------------------------------------------------------ pomocnicze
func toast(t: String) -> void:
	if ui: ui.toast(t)

func shake(amount: float, at: Vector3) -> void:
	if main: main.add_shake(amount, at)

func cam_fov_kick(v: float) -> void:
	if main: main.fov_kick = v

## Kierunek celowania: z głowy potwora w punkt pod środkiem ekranu (celownik).
func aim_dir() -> Vector3:
	if camera == null or monster == null: return Vector3.FORWARD
	var o := camera.global_position
	var f := -camera.global_transform.basis.z
	var d0: float = o.distance_to(monster.global_position) + monster.H * 0.3
	var target := o + f * (d0 + 600.0)
	for k in 70:
		var p := o + f * (d0 + k * 12.0)
		if p.y <= 0.0 or city.solid_at(p):
			target = p
			break
	var from: Vector3 = monster.head.global_position
	var d := (target - from).normalized()
	# nie za siebie
	var fw: Vector3 = monster.forward()
	if d.dot(fw) < 0.0: d = (d - fw * d.dot(fw) * 1.2).normalized()
	return d
