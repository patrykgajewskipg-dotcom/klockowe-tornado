extends Node


const RATE: = 22050

var _streams: = { }
var _players: Array[AudioStreamPlayer] = []
var _i: = 0


func _ready() -> void:
	_streams["splat"] = _noise(0.12, 0.25, 1.0)
	_streams["bomb"] = _noise(0.4, 0.08, 1.0)
	_streams["flap"] = _noise(0.08, 0.5, 0.6)
	_streams["honk"] = _square(0.35, 415.0, 0.35)
	_streams["skid"] = _noise(0.6, 0.6, 0.5)
	_streams["bonk"] = _sweep(0.22, 700.0, 140.0, 0.0)
	_streams["scream"] = _sweep(0.45, 700.0, 1100.0, 9.0)
	_streams["coo"] = _sweep(0.35, 320.0, 260.0, 6.0)
	_streams["score"] = _sweep(0.12, 900.0, 1400.0, 0.0)
	_streams["glass"] = _glass()
	_streams["smash"] = _noise(0.25, 0.7, 0.9)
	_streams["alarm"] = _alarm()
	for k in 14:
		var p: = AudioStreamPlayer.new()
		add_child(p)
		_players.append(p)


func play(name: String, pitch: = 1.0, vol: = -4.0) -> void:
	if not _streams.has(name):
		return
	var p: = _players[_i]
	_i = (_i + 1) % _players.size()
	p.stream = _streams[name]
	p.pitch_scale = pitch * randf_range(0.93, 1.07)
	p.volume_db = vol
	p.play()


func _wav(s: PackedFloat32Array) -> AudioStreamWAV:
	var data: = PackedByteArray()
	data.resize(s.size() * 2)
	for i in s.size():
		data.encode_s16(i * 2, int(clampf(s[i], -1.0, 1.0) * 30000.0))
	var w: = AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = RATE
	w.stereo = false
	w.data = data
	return w


func _noise(dur: float, smooth: float, amp: float) -> AudioStreamWAV:
	var n: = int(dur * RATE)
	var s: = PackedFloat32Array()
	s.resize(n)
	var v: = 0.0
	for i in n:
		v = lerpf(v, randf_range(-1.0, 1.0), smooth)
		var env: = pow(1.0 - float(i) / n, 2.0)
		s[i] = v * env * amp * 2.0
	return _wav(s)


func _square(dur: float, f: float, amp: float) -> AudioStreamWAV:
	var n: = int(dur * RATE)
	var s: = PackedFloat32Array()
	s.resize(n)
	for i in n:
		var t: = float(i) / RATE
		var a: = 1.0 if fmod(t * f, 1.0) < 0.5 else -1.0
		var b: = 1.0 if fmod(t * f * 1.26, 1.0) < 0.5 else -1.0
		var env: = minf(1.0, (1.0 - float(i) / n) * 6.0)
		s[i] = (a + b) * 0.5 * amp * env
	return _wav(s)


func _sweep(dur: float, f0: float, f1: float, vib: float) -> AudioStreamWAV:
	var n: = int(dur * RATE)
	var s: = PackedFloat32Array()
	s.resize(n)
	var ph: = 0.0
	for i in n:
		var k: = float(i) / n
		var f: = lerpf(f0, f1, k) * (1.0 + sin(k * vib * TAU) * 0.06)
		ph += f / RATE
		var env: = sin(k * PI)
		s[i] = sin(ph * TAU) * 0.5 * env + sin(ph * TAU * 2.0) * 0.15 * env
	return _wav(s)


func _glass() -> AudioStreamWAV:
	var n: = int(0.5 * RATE)
	var s: = PackedFloat32Array()
	s.resize(n)
	for i in n:
		var t: = float(i) / RATE
		var env: = exp(-t * 9.0)
		var tink: = sin(t * TAU * 3100.0) * 0.3 + sin(t * TAU * 4700.0 + 1.0) * 0.2 + sin(t * TAU * 2300.0) * 0.2
		s[i] = (tink + randf_range(-0.5, 0.5) * exp(-t * 25.0)) * env
	return _wav(s)


func _alarm() -> AudioStreamWAV:
	var n: = int(1.2 * RATE)
	var s: = PackedFloat32Array()
	s.resize(n)
	var ph: = 0.0
	for i in n:
		var t: = float(i) / RATE
		var f: = 700.0 if fmod(t, 0.3) < 0.15 else 1000.0
		ph += f / RATE
		s[i] = (1.0 if fmod(ph, 1.0) < 0.5 else -1.0) * 0.25
	return _wav(s)
