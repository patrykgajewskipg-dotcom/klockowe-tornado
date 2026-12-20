shader_type spatial;
// Fasady z oknami i witrynami liczone proceduralnie; kolor ściany z koloru instancji MultiMeshy.
varying vec3 wpos;
varying vec3 wnorm;
varying vec3 tint;

void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wnorm = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
	tint = COLOR.rgb;
}

void fragment() {
	vec3 n = normalize(wnorm);
	vec3 col = tint;
	float rough = 0.85;
	float metal = 0.0;
	if (n.y > 0.5) {
		col = vec3(0.34, 0.34, 0.35);
		rough = 0.95;
	} else if (n.y > -0.5) {
		vec2 uv = abs(n.x) > 0.5 ? wpos.zy : wpos.xy;
		vec2 cell = uv / vec2(3.0, 3.6);
		vec2 f = fract(cell);
		float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.25, f.y) * step(f.y, 0.82);
		float h = fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5453);
		vec3 glass = mix(vec3(0.1, 0.13, 0.18), vec3(0.38, 0.45, 0.52), h * 0.7);
		col = mix(col, glass, win);
		rough = mix(0.85, 0.1, win);
		metal = mix(0.0, 0.45, win);
		col *= 1.0 - 0.18 * step(0.94, f.y);
		if (wpos.y < 3.6) {
			float shop = step(0.06, f.x) * step(f.x, 0.94) * step(0.2, wpos.y) * step(wpos.y, 3.0);
			col = mix(tint * 0.55, vec3(0.18, 0.22, 0.27), shop);
			rough = mix(0.8, 0.08, shop);
			metal = mix(0.0, 0.5, shop);
		}
	}
	ALBEDO = col;
	ROUGHNESS = rough;
	METALLIC = metal;
}
