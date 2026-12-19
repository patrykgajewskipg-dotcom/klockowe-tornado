// Fasady budynków z klocków: okna, przeszklenia, cegła, panele, dachy, światła nocą.
// INSTANCE_CUSTOM: x = styl (0..9)/10, y = losowa wartość budynku, z = kolor bazowy (odcień), w = uszkodzenie 0..1
shader_type spatial;
render_mode cull_back, diffuse_lambert, specular_schlick_ggx;

uniform sampler2D noise_tex : filter_linear_mipmap, repeat_enable;
uniform float night = 0.0;
uniform vec3 sky_col : source_color = vec3(0.55, 0.7, 0.9);
uniform float edge_dark = 0.18;

varying vec3 wpos;
varying vec3 wnrm;
varying vec4 cust;
varying vec3 lpos;

void vertex() {
	cust = INSTANCE_CUSTOM;
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wnrm = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
	lpos = VERTEX;
}

float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

vec3 hue(float h, float s, float v) {
	vec3 k = clamp(abs(fract(h + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
	return v * mix(vec3(1.0), k, s);
}

void fragment() {
	int style = int(cust.x * 10.0 + 0.5);
	float seed = cust.y;
	vec3 n = normalize(wnrm);
	vec4 nz = texture(noise_tex, wpos.xz * 0.013 + wpos.y * 0.004);
	vec4 nz2 = texture(noise_tex, vec2(wpos.x + wpos.z, wpos.y) * 0.07);
	// krawędzie klocków – lekkie przyciemnienie (widać pojedyncze elementy konstrukcji)
	vec3 al = abs(lpos);
	float e1 = max(max(min(al.x, al.y), min(al.y, al.z)), min(al.x, al.z));
	float edge = smoothstep(0.47, 0.5, e1);
	vec3 alb; float rough = 0.8; float metal = 0.0; vec3 emi = vec3(0.0);
	if (abs(n.y) > 0.5) {
		// dach: papa / żwir, kominy wentylacyjne w odcieniu
		float g = nz2.b;
		alb = mix(vec3(0.22, 0.22, 0.23), vec3(0.34, 0.33, 0.31), g);
		if (style == 7) alb = mix(vec3(0.42, 0.16, 0.12), vec3(0.32, 0.13, 0.1), nz.g);
		if (style == 5) alb = hue(cust.z, 0.6, 0.45);
		if (style == 8) alb = vec3(0.16, 0.16, 0.17) * (0.8 + g * 0.4);
		rough = 0.95;
	} else {
		vec3 t = normalize(vec3(-n.z, 0.0, n.x));
		float u = dot(wpos, t);
		float v = wpos.y;
		float fl = floor(v / 3.5); float fy = fract(v / 3.5);
		if (style == 0) {
			// szklany wieżowiec – ściana kurtynowa
			float mul = fract(u / 1.6);
			float aa0 = clamp(1.6 - max(fwidth(u / 1.6), fwidth(v / 3.5)) * 3.0, 0.0, 1.0);
			float frame = (step(mul, 0.06) + step(0.94, fy) + step(fy, 0.05)) * aa0 + (1.0 - aa0) * 0.15;
			vec3 glass = hue(0.52 + cust.z * 0.12, 0.35, 0.22);
			float fres = pow(1.0 - abs(dot(normalize(CAMERA_POSITION_WORLD - wpos), n)), 3.0);
			glass = mix(glass, sky_col * 0.8, 0.25 + fres * 0.6);
			alb = mix(glass, vec3(0.62, 0.64, 0.66), clamp(frame, 0.0, 1.0));
			metal = mix(0.85, 0.3, clamp(frame, 0.0, 1.0)); rough = mix(0.08, 0.5, clamp(frame, 0.0, 1.0));
			float lit = step(0.72, h21(vec2(floor(u / 3.2), fl) + seed * 31.0)) * aa0 + (1.0 - aa0) * 0.25;
			emi = vec3(1.0, 0.86, 0.62) * lit * (1.0 - clamp(frame, 0.0, 1.0)) * night * 0.9;
		} else {
			vec3 wall; float ww = 1.3; float wsp = 3.0; float wy0 = 0.28; float wy1 = 0.78;
			if (style == 1) { wall = vec3(0.62, 0.6, 0.56) * (0.85 + nz.r * 0.3); ww = 2.6; wsp = 3.0; wy0 = 0.3; wy1 = 0.8; }
			else if (style == 2) { // cegła
				vec2 bp = vec2(u / 0.5 + floor(v / 0.25) * 0.5, v / 0.25);
				float mort = step(fract(bp.x), 0.06) + step(fract(bp.y), 0.1);
				wall = mix(hue(0.02 + cust.z * 0.05, 0.55, 0.45) * (0.8 + h21(floor(bp)) * 0.35), vec3(0.6, 0.58, 0.54), clamp(mort, 0.0, 1.0));
				ww = 1.2; wsp = 3.0;
			}
			else if (style == 3) { // blok z wielkiej płyty
				float pan = step(fract(u / 6.0), 0.02) + step(fy, 0.03);
				wall = mix(hue(cust.z, 0.25, 0.68), vec3(0.4), clamp(pan, 0.0, 1.0) * 0.5) * (0.88 + nz.r * 0.2);
				ww = 1.5; wsp = 3.0;
			}
			else if (style == 4) { // hala przemysłowa – blacha trapezowa
				float rib = abs(sin(u * 6.2831 / 0.8));
				wall = hue(cust.z, 0.3, 0.55) * (0.75 + rib * 0.3);
				metal = 0.5; rough = 0.5; ww = 2.0; wsp = 8.0; wy0 = 0.55; wy1 = 0.9;
				if (mod(fl, 3.0) < 2.0) { ww = 0.0; }
			}
			else if (style == 5) { // kontener
				float rib = abs(sin(u * 6.2831 / 0.45));
				wall = hue(cust.z, 0.75, 0.55) * (0.75 + rib * 0.3); metal = 0.6; rough = 0.45; ww = 0.0;
			}
			else if (style == 6) { // handlowy – witryny i szyldy
				wall = hue(cust.z, 0.2, 0.75) * (0.85 + nz.r * 0.2);
				ww = 2.2; wsp = 3.0;
			}
			else if (style == 7) { // dom jednorodzinny – tynk
				wall = hue(0.1 + cust.z * 0.1, 0.25, 0.82) * (0.85 + nz.r * 0.2); ww = 1.1; wsp = 4.0; wy0 = 0.3; wy1 = 0.75;
			}
			else if (style == 8) { // most / beton
				wall = vec3(0.55, 0.55, 0.53) * (0.8 + nz.r * 0.3); ww = 0.0;
			}
			else { // 9: dźwig / stal
				wall = vec3(0.85, 0.6, 0.1); metal = 0.6; rough = 0.4; ww = 0.0;
			}
			alb = wall;
			if (ww > 0.0) {
				float cu = fract(u / wsp); float hw = ww / wsp * 0.5;
				// w oddali okna uśredniają się (brak migotania i mory)
				float aa = clamp(1.6 - max(fwidth(u / wsp), fwidth(v / 3.5)) * 3.0, 0.0, 1.0);
				float win = step(abs(cu - 0.5), hw) * step(wy0, fy) * step(fy, wy1);
				if (style == 6 && v < 4.2) { win = step(abs(cu - 0.5), 0.46) * step(0.08, fy) * step(fy, 0.85); }
				vec3 gl = mix(vec3(0.08, 0.1, 0.13), sky_col * 0.45, 0.35 + 0.3 * h21(vec2(floor(u / wsp), fl) + seed));
				float frm = win * (step(abs(cu - 0.5), hw - 0.05) * step(wy0 + 0.04, fy) * step(fy, wy1 - 0.04));
				vec3 wincol = mix(alb, mix(vec3(0.85), gl, frm), win);
				vec3 avg = mix(alb, gl, (ww / wsp) * (wy1 - wy0) * 0.9);
				alb = mix(avg, wincol, aa);
				win *= aa; frm *= aa;
				rough = mix(rough, 0.15, frm); metal = mix(metal, 0.4, frm);
				// parapety / balkony w kamienicach
				if (style == 2 || style == 3) alb *= 1.0 - 0.35 * step(abs(cu - 0.5), hw + 0.06) * step(abs(fy - wy0 + 0.02), 0.025);
				float lit = step(0.62, h21(vec2(floor(u / wsp), fl) + seed * 17.0));
				emi = vec3(1.0, 0.78, 0.5) * (frm * lit + (1.0 - aa) * 0.12) * night * 1.1;
				if (style == 6 && v < 4.2) emi = vec3(1.0, 0.9, 0.75) * win * night * 1.6;
			}
			// szyld neonowy nad parterem
			if (style == 6 && v > 4.2 && v < 5.6) {
				vec3 nc = hue(fract(seed * 7.3 + floor(u / 9.0) * 0.37), 0.9, 1.0);
				alb = mix(alb, nc * 0.8, 0.9); emi += nc * (0.25 + night * 2.2);
			}
			// cokół
			if (v < 1.0 && style < 5) alb *= 0.7;
		}
	}
	// zabrudzenia, zacieki
	alb *= 0.82 + 0.3 * nz.a;
	alb *= 1.0 - edge * edge_dark;
	// zniszczenia: osmalenie i pył
	float dmg = cust.w;
	alb = mix(alb, vec3(0.08, 0.075, 0.07), dmg * (0.4 + 0.6 * nz2.g));
	emi *= 1.0 - dmg;
	ALBEDO = alb;
	ROUGHNESS = rough;
	METALLIC = metal;
	EMISSION = emi;
}
