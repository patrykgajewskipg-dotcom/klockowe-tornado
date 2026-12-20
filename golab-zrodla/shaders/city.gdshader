shader_type spatial;
// Shader miasta v2: tekstury PBR (tynk, cegła, beton, dach) mapowane w przestrzeni świata, mapy nierówności,
// okna z „wnętrzami” (interior mapping: pokój za szybą z podłogą, sufitem, lampą) i odbiciem nieba.
// Styl materiału w alfie koloru wierzchołka: 0 zwykły, 1 kamienica, 2 blok, 3 biurowiec, 4 sklep, 5 szkło, 6 metal, 7 świecący.
uniform sampler2D plaster_a : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D plaster_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D brick_a : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D brick_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D concrete_a : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D concrete_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D roof_a : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D roof_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform bool interiors = true;

varying vec3 wpos;
varying vec3 wnorm;
varying vec4 vcol;

vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float box2(vec2 f, vec2 a, vec2 b) { return step(a.x, f.x) * step(f.x, b.x) * step(a.y, f.y) * step(f.y, b.y); }

void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wnorm = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
	vcol = COLOR;
}

vec3 room(vec2 f, vec2 cs, vec3 V, vec3 t, vec3 n, float h) {
	// promień kamery wchodzi do pokoju o wymiarach (cs.x, cs.y, 4 m) za szybą
	vec3 o = vec3(f.x * cs.x, f.y * cs.y, 0.0);
	vec3 d = vec3(dot(V, t), V.y, dot(V, -n));
	vec3 sz = vec3(cs.x, cs.y, 4.0);
	vec3 tt = vec3(
		d.x > 0.0 ? (sz.x - o.x) / d.x : -o.x / min(d.x, -1e-4),
		d.y > 0.0 ? (sz.y - o.y) / d.y : -o.y / min(d.y, -1e-4),
		(sz.z - o.z) / max(d.z, 1e-4));
	float tm = min(tt.x, min(tt.y, tt.z));
	vec3 p = o + d * tm;
	vec3 wall = mix(vec3(0.75, 0.7, 0.6), vec3(0.55, 0.62, 0.7), h);
	vec3 c;
	if (tm == tt.z) {
		c = wall * 0.8;
		float pic = box2(vec2(p.x / sz.x, p.y / sz.y), vec2(0.3, 0.45), vec2(0.6, 0.75));
		c = mix(c, vec3(0.3, 0.25, 0.4) * (0.5 + h), pic * step(0.5, h));
	} else if (tm == tt.y) {
		c = d.y > 0.0 ? vec3(0.85) : vec3(0.45, 0.3, 0.18) * (0.8 + 0.2 * step(0.5, fract(p.x * 2.0)));
		if (d.y > 0.0) c += vec3(1.0, 0.9, 0.7) * smoothstep(0.5, 0.0, length(p.xz - vec2(sz.x * 0.5, 2.0))) * 1.5;
	} else {
		c = wall * 0.6;
	}
	float depth = clamp(p.z / 4.0, 0.0, 1.0);
	return lin(c) * mix(0.55, 0.25, depth) * (0.6 + 0.8 * step(0.7, h));
}

void fragment() {
	int style = int(floor(vcol.a * 8.0 + 0.5));
	vec3 base = lin(vcol.rgb);
	vec3 n = normalize(wnorm);
	vec3 col = base;
	float rough = 0.85;
	float metal = 0.0;
	float spec = 0.3;
	vec3 emis = vec3(0.0);
	vec3 nm = vec3(0.0, 0.0, 1.0);
	bool vertical = abs(n.y) <= 0.5;
	vec3 t = abs(n.x) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
	vec3 bvec = vertical ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);
	float u = abs(n.x) > 0.5 ? wpos.z : wpos.x;
	vec2 uvv = vertical ? vec2(u, wpos.y) : wpos.xz;
	bool facade = style >= 1 && style <= 4;
	float lot = hash(floor(wpos.xz / 15.0 + 0.5));

	if (n.y > 0.5 && (facade || style == 0)) {
		vec4 r = texture(roof_a, uvv / 3.0);
		col = facade ? r.rgb : base * (0.6 + 0.6 * r.rgb);
		rough = r.a;
		nm = texture(roof_n, uvv / 3.0).rgb * 2.0 - 1.0;
	} else if (facade && vertical) {
		// materiał ściany
		bool brick = style == 1 && lot > 0.62;
		vec4 wa;
		if (style == 2) {
			wa = texture(concrete_a, uvv / 3.0);
			nm = texture(concrete_n, uvv / 3.0).rgb * 2.0 - 1.0;
			col = base * wa.rgb * 1.15;
		} else if (brick) {
			wa = texture(brick_a, uvv / 1.6);
			nm = texture(brick_n, uvv / 1.6).rgb * 2.0 - 1.0;
			col = wa.rgb;
		} else {
			wa = texture(plaster_a, uvv / 4.0);
			nm = texture(plaster_n, uvv / 4.0).rgb * 2.0 - 1.0;
			col = base * wa.rgb * 1.12;
		}
		rough = wa.a;
		float y = wpos.y;
		vec2 cs = vec2(2.6, 3.6);
		vec2 w0 = vec2(0.28, 0.2);
		vec2 w1 = vec2(0.72, 0.8);
		float gf = 4.2;
		if (style == 2) { cs = vec2(3.0, 2.8); w0 = vec2(0.14, 0.3); w1 = vec2(0.86, 0.76); gf = 2.8; }
		if (style == 3) { cs = vec2(1.6, 3.4); w0 = vec2(0.04, 0.08); w1 = vec2(0.97, 0.97); gf = 4.5; }
		if (style == 4) { cs = vec2(3.0, 3.3); w0 = vec2(0.2, 0.25); w1 = vec2(0.8, 0.8); gf = 4.0; }
		vec2 cell = vec2(u, y - gf) / cs;
		vec2 f = fract(cell);
		float h = hash(floor(cell) + floor(wpos.xz / 40.0));
		float win = box2(f, w0, w1) * step(gf, y);
		float frame = box2(f, w0 - vec2(0.035, 0.04), w1 + vec2(0.035, 0.04)) * step(gf, y) - win;
		vec3 V = normalize(wpos - CAMERA_POSITION_WORLD);
		if (win > 0.5) {
			vec3 inside = interiors ? room((f - w0) / (w1 - w0), cs * (w1 - w0), V, t, n, h) : lin(vec3(0.2, 0.22, 0.26));
			// zasłony / żaluzje w części okien
			if (h > 0.55 && h < 0.7) inside = mix(inside, lin(vec3(0.85, 0.82, 0.75)) * 0.7, step(0.5, fract(f.y * 18.0)) * 0.8);
			if (h < 0.1) inside = lin(vec3(0.6, 0.25, 0.2)) * 0.6;
			vec3 R = reflect(V, n);
			vec3 sky = mix(lin(vec3(0.72, 0.78, 0.85)), lin(vec3(0.32, 0.5, 0.78)), clamp(R.y * 2.0, 0.0, 1.0));
			float fres = 0.15 + 0.85 * pow(1.0 - clamp(dot(-V, n), 0.0, 1.0), 4.0);
			if (style == 3) fres = 0.45 + 0.55 * fres;
			col = mix(inside, sky, fres);
			spec = 0.5;
			emis = inside * 0.35;
			rough = 0.05;
			metal = 0.0;
			nm = vec3(0.0, 0.0, 1.0);
		} else if (frame > 0.5) {
			col = style == 3 ? lin(vec3(0.22, 0.24, 0.27)) : lin(vec3(0.93, 0.92, 0.9));
			rough = 0.4;
			metal = style == 3 ? 0.7 : 0.0;
			nm = vec3(0.0, 0.0, 1.0);
		}
		if (style == 3 && win < 0.5) { col = lin(vec3(0.22, 0.24, 0.27)); metal = 0.7; rough = 0.35; }
		// parapety i gzymsy
		if (style == 1 && win < 0.5 && frame < 0.5) {
			col *= 1.0 - 0.2 * step(0.95, f.y) * step(gf, y);
			if (f.y > 0.12 && f.y < 0.2 && f.x > w0.x - 0.06 && f.x < w1.x + 0.06 && y > gf) { col = lin(vec3(0.85, 0.83, 0.8)); }
		}
		if (style == 2 && win < 0.5) {
			// spoiny wielkiej płyty
			float jx = step(0.985, fract(u / 3.0)) + step(fract(u / 3.0), 0.015);
			float jy = step(0.98, fract((y - gf) / 2.8));
			col *= 1.0 - 0.35 * clamp(jx + jy, 0.0, 1.0);
		}
		// parter: witryny sklepowe z wnętrzem
		if (y < gf) {
			vec2 g = vec2(fract(u / 3.2), y);
			float shop = step(0.06, g.x) * step(g.x, 0.94) * step(0.3, y) * step(y, gf - 0.9);
			if (style == 2) shop = box2(vec2(g.x, y), vec2(0.35, 0.1), vec2(0.65, 2.3)) * step(0.75, h);
			if (shop > 0.5) {
				vec3 inside = interiors ? room(vec2(g.x, y / (gf - 0.9)), vec2(3.2, gf - 0.9), V, t, n, fract(h * 7.0)) : lin(vec3(0.2));
				inside *= 1.6;
				vec3 R = reflect(V, n);
				vec3 sky = mix(lin(vec3(0.72, 0.78, 0.85)), lin(vec3(0.32, 0.5, 0.78)), clamp(R.y * 2.0, 0.0, 1.0));
				col = mix(inside, sky, 0.2 + 0.6 * pow(1.0 - clamp(dot(-V, n), 0.0, 1.0), 4.0));
				emis = inside * 0.5;
				rough = 0.05;
				nm = vec3(0.0, 0.0, 1.0);
			} else {
				vec4 pa = texture(concrete_a, uvv / 2.0);
				col = (style == 1 && lot > 0.62) ? col * 0.8 : base * 0.55 * pa.rgb * 1.3;
				if (y > gf - 0.9) col = lin(vec3(0.3, 0.3, 0.32));
			}
		}
		col *= mix(0.65, 1.0, clamp(y / 1.5, 0.0, 1.0));
	} else if (style == 5) {
		vec3 V = normalize(wpos - CAMERA_POSITION_WORLD);
		vec3 R = reflect(V, n);
		vec3 sky = mix(lin(vec3(0.72, 0.78, 0.85)), lin(vec3(0.32, 0.5, 0.78)), clamp(R.y * 2.0, 0.0, 1.0));
		col = mix(base * 0.3, sky, 0.3 + 0.6 * pow(1.0 - clamp(abs(dot(V, n)), 0.0, 1.0), 3.0));
		rough = 0.05;
	} else if (style == 6) {
		rough = 0.3;
		metal = 0.8;
	} else if (style == 7) {
		emis = base * 1.2;
		rough = 0.4;
	} else {
		vec4 ca = texture(concrete_a, uvv / 2.5);
		col = base * mix(vec3(1.0), ca.rgb * 1.3, 0.5);
		nm = mix(vec3(0.0, 0.0, 1.0), texture(concrete_n, uvv / 2.5).rgb * 2.0 - 1.0, 0.5);
		col *= mix(0.75, 1.0, clamp(wpos.y / 0.8, 0.0, 1.0));
	}
	// mapa nierówności w przestrzeni świata -> normalna w przestrzeni widoku
	vec3 wn = normalize(t * nm.x + bvec * nm.y + n * nm.z);
	NORMAL = normalize((VIEW_MATRIX * vec4(wn, 0.0)).xyz);
	ALBEDO = col;
	ROUGHNESS = rough;
	METALLIC = metal;
	SPECULAR = spec;
	EMISSION = emis;
}
