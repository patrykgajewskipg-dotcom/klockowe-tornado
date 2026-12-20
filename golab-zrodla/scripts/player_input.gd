extends RefCounted


var index: = 0
var device: = -1
var move: = Vector2.ZERO
var look: = Vector2.ZERO
var poop_held: = false
var aim_held: = false
var _prev: = { }
var _just: = { }

const BTN: = {
	"flap": JOY_BUTTON_A,
	"brake": JOY_BUTTON_B,
	"volley": JOY_BUTTON_X,
	"auto": JOY_BUTTON_Y,
	"dive": JOY_BUTTON_LEFT_SHOULDER,
	"bomb": JOY_BUTTON_RIGHT_SHOULDER,
	"split": JOY_BUTTON_BACK,
	"pause": JOY_BUTTON_START,
	"stress_up": JOY_BUTTON_DPAD_UP,
	"stress_down": JOY_BUTTON_DPAD_DOWN,
	"q_down": JOY_BUTTON_DPAD_LEFT,
	"q_up": JOY_BUTTON_DPAD_RIGHT,
	"help": JOY_BUTTON_LEFT_STICK,
}

const KEYS_P1: = {
	"flap": KEY_SPACE, "brake": KEY_SHIFT, "volley": KEY_Q, "auto": KEY_T, "dive": KEY_C,
	"bomb": KEY_E, "split": KEY_F1, "pause": KEY_ESCAPE, "stress_up": KEY_F3, "stress_down": KEY_F2,
	"q_down": KEY_F6, "q_up": KEY_F4, "help": KEY_H,
}
const KEYS_P2: = {
	"flap": KEY_KP_0, "brake": KEY_KP_ENTER, "volley": KEY_KP_1, "auto": KEY_KP_5,
	"dive": KEY_KP_PERIOD, "bomb": KEY_KP_3,
}


func _init(i: int) -> void:
	index = i


func update() -> void:
	var m: = Vector2.ZERO
	var l: = Vector2.ZERO
	var trig: = 0.0
	var ltrig: = 0.0
	if device >= 0:
		ltrig = Input.get_joy_axis(device, JOY_AXIS_TRIGGER_LEFT)
		m = Vector2(Input.get_joy_axis(device, JOY_AXIS_LEFT_X), Input.get_joy_axis(device, JOY_AXIS_LEFT_Y))
		l = Vector2(Input.get_joy_axis(device, JOY_AXIS_RIGHT_X), Input.get_joy_axis(device, JOY_AXIS_RIGHT_Y))
		trig = Input.get_joy_axis(device, JOY_AXIS_TRIGGER_RIGHT)
	m = _dead(m, 0.18)
	l = _dead(l, 0.18)
	if index == 0:
		m += Vector2(_k(KEY_D) - _k(KEY_A), _k(KEY_S) - _k(KEY_W))
		l += Vector2(_k(KEY_L) - _k(KEY_J), _k(KEY_K) - _k(KEY_I))
		if Input.is_key_pressed(KEY_F):
			trig = 1.0
		if Input.is_key_pressed(KEY_R):
			ltrig = 1.0
	else:
		m += Vector2(_k(KEY_RIGHT) - _k(KEY_LEFT), _k(KEY_DOWN) - _k(KEY_UP))
		if Input.is_key_pressed(KEY_KP_2):
			trig = 1.0
		if Input.is_key_pressed(KEY_KP_8):
			ltrig = 1.0
	move = m.limit_length(1.0)
	look = l.limit_length(1.0)
	poop_held = trig > 0.4
	aim_held = ltrig > 0.4
	var km: Dictionary = KEYS_P1 if index == 0 else KEYS_P2
	for a in BTN.keys():
		var down: = false
		if device >= 0 and Input.is_joy_button_pressed(device, BTN[a]):
			down = true
		if km.has(a) and Input.is_key_pressed(km[a]):
			down = true
		if down and not _prev.get(a, false):
			_just[a] = true
		_prev[a] = down


func take(a: String) -> bool:
	if _just.get(a, false):
		_just[a] = false
		return true
	return false


func held(a: String) -> bool:
	return _prev.get(a, false)


func any_button_down() -> bool:
	for a in _prev.keys():
		if _prev[a]:
			return true
	return poop_held


func _k(k: Key) -> float:
	return 1.0 if Input.is_key_pressed(k) else 0.0


func _dead(v: Vector2, dz: float) -> Vector2:
	var len: = v.length()
	if len < dz:
		return Vector2.ZERO
	return v.normalized() * minf((len - dz) / (1.0 - dz), 1.0)
