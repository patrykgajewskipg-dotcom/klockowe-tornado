shader_type spatial;
// Jezdnie (asfalt z łatami i pęknięciami), chodniki z płyt, krawężniki, oznakowanie poziome.
uniform float pitch = 50.0;
uniform float block = 36.0;
uniform float sidewalk = 3.0;
uniform float offset = 125.0;
uniform sampler2D asphalt_a : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D asphalt_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D paving_a : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D paving_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D grass_a : source_color, filter_linear_mipmap, repeat_enable;
varying vec3 wpos;

void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec2 local = wpos.xz + vec2(offset + pitch * 0.5);
	vec2 m = mod(local, pitch);
	vec2 d = abs(m - vec2(pitch * 0.5));
	float hb = block * 0.5;
	vec4 as = texture(asphalt_a, wpos.xz / 11.0);
	vec3 col = as.rgb;
	float rough = as.a;
	vec3 nm = texture(asphalt_n, wpos.xz / 11.0).rgb * 2.0 - 1.0;
	bool in_block = d.x < hb && d.y < hb;
	bool city = abs(wpos.x) < offset + pitch * 0.5 && abs(wpos.z) < offset + pitch * 0.5;
	if (!city) {
		col = texture(grass_a, wpos.xz / 5.0).rgb;
		rough = 0.95;
		nm = vec3(0.0, 0.0, 1.0);
	} else if (in_block) {
		float edge = max(d.x, d.y);
		if (edge > hb - sidewalk) {
			vec4 pa = texture(paving_a, wpos.xz / 2.0);
			col = pa.rgb;
			rough = pa.a;
			nm = texture(paving_n, wpos.xz / 2.0).rgb * 2.0 - 1.0;
			if (edge > hb - 0.3) { col = vec3(0.55, 0.55, 0.53) * (0.9 + 0.2 * pa.r); nm = vec3(0.0, 0.0, 1.0); }
		} else {
			col = texture(paving_a, wpos.xz / 3.0).rgb * 0.6;
		}
	} else {
		bool road_x = d.y >= hb;
		bool road_z = d.x >= hb;
		vec2 rc = min(m, vec2(pitch) - m);
		float paint = 0.0;
		vec3 pc = vec3(0.88, 0.86, 0.8);
		if (!(road_x && road_z)) {
			if (road_x && rc.y < 0.12 && fract(wpos.x / 6.0) < 0.5) { paint = 1.0; pc = vec3(0.9, 0.78, 0.3); }
			if (road_z && rc.x < 0.12 && fract(wpos.z / 6.0) < 0.5) { paint = 1.0; pc = vec3(0.9, 0.78, 0.3); }
			if (road_x && d.x > hb - 4.0 && fract(wpos.z / 1.2) < 0.5) paint = 1.0;
			if (road_z && d.y > hb - 4.0 && fract(wpos.x / 1.2) < 0.5) paint = 1.0;
			// linia stopu przed przejściem
			if (road_x && d.x > hb - 4.6 && d.x < hb - 4.2) paint = 1.0;
			if (road_z && d.y > hb - 4.6 && d.y < hb - 4.2) paint = 1.0;
		}
		// farba wytarta przez asfalt (ziarno)
		paint *= smoothstep(0.08, 0.2, as.r);
		col = mix(col, pc * (0.8 + as.r), paint);
		rough = mix(rough, 0.6, paint);
		// ciemniejsze koleiny od opon
		float lane = abs(rc.y - 3.5) < 0.6 && road_x ? 1.0 : (abs(rc.x - 3.5) < 0.6 && road_z ? 1.0 : 0.0);
		col *= 1.0 - 0.12 * lane * (1.0 - paint);
	}
	vec3 wn = normalize(vec3(1.0, 0.0, 0.0) * nm.x + vec3(0.0, 0.0, 1.0) * nm.y + vec3(0.0, 1.0, 0.0) * nm.z);
	NORMAL = normalize((VIEW_MATRIX * vec4(wn, 0.0)).xyz);
	ALBEDO = col;
	ROUGHNESS = rough;
	SPECULAR = 0.2;
}
