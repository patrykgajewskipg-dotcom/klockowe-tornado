extends Node
## Dźwięk: pula odtwarzaczy 3D i 2D, pętle (syreny, helikoptery, promień, deszcz), muzyka.

var streams := {}
var p3: Array = []
var p3_i := 0
var p2: Array = []
var p2_i := 0
var loops := {}
var music: AudioStreamPlayer
var sfx_db := 0.0
var music_db := -8.0
var last_play := {}

const NAMES := ["step", "explosion", "boom_small", "collapse", "crumble", "glass", "roar_titan", "roar_mech", "roar_beast", "roar_xeno",
	"punch", "whoosh", "beam", "laser", "spit", "cannon", "mg", "heli", "jet", "missile", "siren", "ui_move", "ui_select", "achievement", "splash", "thunder", "rain"]

func _ready() -> void:
	for n in NAMES:
		streams[n] = load("res://assets/audio/%s.ogg" % n)
	for k in 14:
		var a := AudioStreamPlayer3D.new()
		a.unit_size = 90.0
		a.max_distance = 3000.0
		a.attenuation_model = AudioStreamPlayer3D.ATTENUATION_INVERSE_DISTANCE
		a.panning_strength = 0.7
		a.doppler_tracking = AudioStreamPlayer3D.DOPPLER_TRACKING_DISABLED
		add_child(a)
		p3.append(a)
	for k in 6:
		var a := AudioStreamPlayer.new()
		add_child(a)
		p2.append(a)
	music = AudioStreamPlayer.new()
	music.volume_db = music_db
	add_child(music)
	for n in ["siren", "heli", "beam", "rain"]:
		var s: AudioStream = streams[n]
		if s is AudioStreamOggVorbis: s.loop = true
		var a := AudioStreamPlayer3D.new() if n != "rain" else null
		if a == null:
			var b := AudioStreamPlayer.new()
			b.stream = s
			b.volume_db = -80
			add_child(b)
			loops[n] = b
		else:
			a.stream = s
			a.unit_size = 120.0
			a.max_distance = 3000.0
			a.volume_db = -80
			add_child(a)
			loops[n] = a

func play3d(name: String, pos: Vector3, vol: float = 0.0, pitch: float = 1.0) -> void:
	if not streams.has(name): return
	# ogranicz spam tego samego dźwięku
	var now := Time.get_ticks_msec()
	if last_play.get(name, 0) + 45 > now: return
	last_play[name] = now
	var a: AudioStreamPlayer3D = p3[p3_i]
	p3_i = (p3_i + 1) % p3.size()
	a.stream = streams[name]
	a.volume_db = vol + sfx_db
	a.pitch_scale = pitch * randf_range(0.93, 1.07)
	a.global_position = pos
	a.play()

func play(name: String, vol: float = 0.0, pitch: float = 1.0) -> void:
	if not streams.has(name): return
	var a: AudioStreamPlayer = p2[p2_i]
	p2_i = (p2_i + 1) % p2.size()
	a.stream = streams[name]
	a.volume_db = vol + sfx_db
	a.pitch_scale = pitch
	a.play()

## Pętla: on/off, pozycja, głośność
func loop(name: String, on: bool, pos: Vector3 = Vector3.ZERO, vol: float = 0.0) -> void:
	var a = loops.get(name)
	if a == null: return
	if on:
		if a is AudioStreamPlayer3D: a.global_position = pos
		a.volume_db = vol + sfx_db
		if not a.playing: a.play()
	elif a.playing:
		a.stop()

func play_music(path: String) -> void:
	var s = load(path)
	if s is AudioStreamMP3: s.loop = true
	if music.stream == s and music.playing: return
	music.stream = s
	music.volume_db = music_db
	music.play()

func set_volumes(sfx: float, mus: float) -> void:
	sfx_db = linear_to_db(maxf(sfx, 0.001))
	music_db = linear_to_db(maxf(mus, 0.001)) - 6.0
	music.volume_db = music_db
