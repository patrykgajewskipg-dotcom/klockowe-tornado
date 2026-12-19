// Ziemia miasta: ulice z oznakowaniem, chodniki, place, parki, strefy przemysłowe + ślady zniszczeń.
shader_type spatial;
render_mode diffuse_lambert, specular_schlick_ggx;

uniform sampler2D noise_tex : filter_linear_mipmap, repeat_enable;
uniform sampler2D zone_tex : filter_nearest;     // R: dzielnica/10, G: park, B: woda
uniform sampler2D damage_tex : filter_linear;    // R: osmalenie, G: krater/pęknięcia
uniform float block = 110.0;
uniform float road = 22.0;
uniform float nb = 14.0;
uniform float half_size = 770.0;
uniform float night = 0.0;
uniform float wet = 0.0;

varying vec3 wpos;
void vertex() { wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }

void fragment() {
	vec2 p = wpos.xz + half_size;
	vec2 cell = floor(p / block);
	vec2 f = p - cell * block;              // pozycja w kwartale (0..block)
	vec4 nz = texture(noise_tex, wpos.xz * 0.02);
	vec4 nzf = texture(noise_tex, wpos.xz * 0.15);
	vec4 zone = texture(zone_tex, (clamp(cell, vec2(0.0), vec2(nb - 1.0)) + 0.5) / nb);
	int district = int(zone.r * 10.0 + 0.5);
	bool inside = all(greaterThanEqual(cell, vec2(0.0))) && all(lessThan(cell, vec2(nb)));
	// droga: pasy na początku każdego kwartału (szerokość road)
	vec2 rd = f;                             // 0..road = jezdnia
	bool rx = rd.x < road, rz = rd.y < road;
	vec3 col; float rough = 0.9; float spec_v = 0.5;
	float sw = 3.5;
	if (rx || rz) {
		// asfalt
		col = vec3(0.075, 0.078, 0.085) * (0.8 + nz.b * 0.35 + nzf.r * 0.15);
		rough = mix(0.85, 0.25, wet);
		// oznakowanie: linia środkowa przerywana, pasy
		float along = rx ? p.y : p.x;
		float across = rx ? rd.x : rd.y;
		bool inter = rx && rz;
		float mid = step(abs(across - road * 0.5), 0.18) * step(0.5, fract(along / 9.0));
		float edge = step(abs(across - 1.2), 0.12) + step(abs(across - (road - 1.2)), 0.12);
		// przejścia dla pieszych przy skrzyżowaniach
		float alongIn = rx ? f.y : f.x;
		float zebra = (!inter && (alongIn < road + 5.0 && alongIn > road + 1.0 || alongIn > block - 5.0 && alongIn < block - 1.0)) ? step(0.5, fract(across / 1.2)) * step(2.0, across) * step(across, road - 2.0) : 0.0;
		float m = inter ? 0.0 : clamp(mid + edge + zebra, 0.0, 1.0);
		col = mix(col, vec3(0.75, 0.74, 0.7), m * 0.85);
	} else {
		// chodnik wokół kwartału
		vec2 q = f - road;
		float inner = block - road;
		float dEdge = min(min(q.x, q.y), min(inner - q.x, inner - q.y));
		if (dEdge < sw) {
			vec2 tile = fract(wpos.xz / 1.0);
			col = vec3(0.48, 0.47, 0.45) * (0.88 + 0.12 * step(0.06, min(tile.x, tile.y))) * (0.85 + nz.g * 0.25);
			if (dEdge < 0.35) col = vec3(0.62, 0.61, 0.58);
		} else {
			if (zone.g > 0.5) {
				// park: trawa i ścieżki
				col = mix(vec3(0.12, 0.2, 0.06), vec3(0.2, 0.27, 0.08), nz.r) * (0.8 + nzf.g * 0.4);
				float path = abs(q.x - q.y) < 2.0 || abs(q.x + q.y - inner) < 2.0 ? 1.0 : 0.0;
				col = mix(col, vec3(0.55, 0.5, 0.4), path);
			} else if (district == 2) {
				col = mix(vec3(0.3, 0.29, 0.26), vec3(0.24, 0.23, 0.2), nz.r) * (0.8 + nzf.b * 0.3); // przemysł – beton/żwir
			} else if (district == 3) {
				col = vec3(0.34, 0.33, 0.31) * (0.8 + nzf.b * 0.3);   // port – nabrzeże
				float l = step(fract((q.x) / 13.0), 0.02); col = mix(col, vec3(0.7, 0.6, 0.1), l * 0.6);
			} else if (district == 5) {
				col = mix(vec3(0.14, 0.22, 0.07), vec3(0.2, 0.25, 0.1), nz.r) * (0.8 + nzf.g * 0.4); // przedmieścia – trawniki
			} else {
				col = vec3(0.4, 0.39, 0.37) * (0.85 + nzf.b * 0.25); // plac / dziedziniec
			}
		}
	}
	if (!inside) col = mix(vec3(0.16, 0.2, 0.08), vec3(0.22, 0.24, 0.12), nz.r);
	// zniszczenia
	vec2 duv = wpos.xz / (half_size * 2.0) + 0.5;
	vec4 dm = texture(damage_tex, duv);
	float crack = dm.g * (0.6 + 0.4 * step(0.55, nzf.a));
	col = mix(col, vec3(0.05, 0.045, 0.04), clamp(dm.r * (0.7 + 0.3 * nz.g), 0.0, 0.95));
	col = mix(col, vec3(0.13, 0.11, 0.09), clamp(crack, 0.0, 1.0) * 0.8);
	ALBEDO = col;
	ROUGHNESS = rough;
	SPECULAR = spec_v;
	// latarnie nocą – ciepłe plamy światła wzdłuż ulic
	if (night > 0.01 && (rx || rz)) {
		float along = rx ? p.y : p.x;
		float l = pow(max(0.0, 1.0 - abs(fract(along / 30.0) - 0.5) * 3.0), 2.0);
		EMISSION = vec3(1.0, 0.7, 0.35) * l * 0.10 * night * (1.0 - dm.r);
	}
}
