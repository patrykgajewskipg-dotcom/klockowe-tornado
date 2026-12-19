// Promień energii: jasny rdzeń, pulsująca otoczka (cylinder wzdłuż osi Y, UV.y wzdłuż).
shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never;
uniform vec3 color : source_color = vec3(0.3, 0.7, 1.0);
uniform float power = 1.0;
varying vec3 lp;
void vertex() { lp = VERTEX; }
void fragment() {
	float r = length(lp.xz) * 2.0;
	float core = smoothstep(1.0, 0.0, r);
	float flick = 0.75 + 0.25 * sin(TIME * 60.0 + lp.y * 0.3);
	vec3 c = mix(color * 1.6, vec3(1.6), pow(core, 2.0));
	float rim = pow(1.0 - abs(dot(NORMAL, VIEW)), 1.0);
	ALBEDO = c * flick * 1.4;
	EMISSION = c * (core * 2.5 + 0.6) * flick * power;
	ALPHA = 1.0;
}
