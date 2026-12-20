extends Node



const WARMUP: = 3.0
const MEASURE: = 15.0

var main
var running: = false
var results: Array = []
var current: = -1
var _t: = 0.0
var _frames: PackedFloat32Array = PackedFloat32Array()
var _draws: = 0.0
var _bodies: = 0.0
var _storm_t: = 0.0
var _saved: = { }

var scenarios: = [
	{ "name": "1 gracz, ruch SPOKOJNY", "split": 2, "stress": 0, "storm": false },
	{ "name": "1 gracz, ruch NORMALNY", "split": 2, "stress": 1, "storm": false },
	{ "name": "Split, SPOKOJNY", "split": 0, "stress": 0, "storm": false },
	{ "name": "Split, NORMALNY", "split": 0, "stress": 1, "storm": false },
	{ "name": "Split, TŁOCZNY + burza", "split": 0, "stress": 2, "storm": true },
	{ "name": "Split, EKSTREMALNY + burza", "split": 0, "stress": 3, "storm": true },
]


func start() -> void:
	if running:
		stop()
		return
	_saved = { "split": main.split_mode, "stress": main.stress }
	results.clear()
	running = true
	current = -1
	for p in main.pigeons:
		p.autopilot = true
	_next()


func stop() -> void:
	running = false
	current = -1
	for p in main.pigeons:
		p.autopilot = false
	if not _saved.is_empty():
		main.set_split(_saved.split)
		main.set_stress(_saved.stress)


func _next() -> void:
	current += 1
	if current >= scenarios.size():
		_print_results()
		stop()
		return
	var sc = scenarios[current]
	main.set_split(sc.split)
	main.set_stress(sc.stress)
	_t = 0.0
	_frames = PackedFloat32Array()
	_draws = 0.0
	_bodies = 0.0
	_storm_t = 0.0


func _process(delta: float) -> void:
	if not running:
		return
	_t += delta
	var sc = scenarios[current]
	if sc.storm:
		_storm_t -= delta
		if _storm_t <= 0.0:
			main.trigger_storm()
			_storm_t = 2.0
	if _t < WARMUP:
		return
	_frames.append(delta * 1000.0)
	_draws += Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)
	_bodies += main.awake_bodies()
	if _t >= WARMUP + MEASURE:
		_finish_scenario()
		_next()


func _finish_scenario() -> void:
	var n: = _frames.size()
	if n == 0:
		return
	var total: = 0.0
	for f in _frames:
		total += f
	var sorted: = _frames.duplicate()
	sorted.sort()
	var p99: float = sorted[clampi(int(n * 0.99), 0, n - 1)]
	var worst: float = sorted[n - 1]
	var avg_fps: = 1000.0 * n / total
	var low1: = 1000.0 / p99
	var verdict: = "ZA SŁABO"
	if avg_fps >= 57.0 and low1 >= 45.0:
		verdict = "60 FPS OK"
	elif avg_fps >= 50.0:
		verdict = "PRAWIE 60"
	elif avg_fps >= 30.0:
		verdict = "30+ (grywalne)"
	results.append({
		"name": scenarios[current].name,
		"fps": avg_fps, "low1": low1, "worst": worst,
		"draws": _draws / n, "bodies": _bodies / n, "verdict": verdict,
		"quality": main.QUALITY[main.quality].name,
	})


func _print_results() -> void:
	print("=== WYNIKI BENCHMARKU (jakość: %s) ===" % main.QUALITY[main.quality].name)
	for r in results:
		print("%s | %.1f FPS | 1%% low %.1f | max %.1f ms | draw %d | ciała %d | %s" % [r.name, r.fps, r.low1, r.worst, int(r.draws), int(r.bodies), r.verdict])


func status_text() -> String:
	if not running:
		return ""
	var sc = scenarios[current]
	var phase: = "rozgrzewka" if _t < WARMUP else "pomiar"
	return "BENCHMARK %d/%d: %s – %s %.0f s" % [current + 1, scenarios.size(), sc.name, phase, maxf(0.0, WARMUP + MEASURE - _t)]
