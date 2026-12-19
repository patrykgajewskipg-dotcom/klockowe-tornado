// Woda w porcie i rzece: falujące normalne, odbicie nieba, piana przy brzegu.
shader_type spatial;
render_mode diffuse_lambert, specular_schlick_ggx;
uniform sampler2D noise_tex : filter_linear_mipmap, repeat_enable;
uniform vec3 deep : source_color = vec3(0.02, 0.09, 0.13);
uniform vec3 sky_col : source_color = vec3(0.55, 0.7, 0.9);
varying vec3 wpos;
void vertex() { wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
void fragment() {
	vec2 a = texture(noise_tex, wpos.xz * 0.006 + TIME * vec2(0.004, 0.002)).gb;
	vec2 b = texture(noise_tex, wpos.xz * 0.017 - TIME * vec2(0.003, 0.005)).gb;
	vec2 w = (a + b - 1.0) * 0.6;
	NORMAL = normalize((VIEW_MATRIX * vec4(w.x, 1.0, w.y, 0.0)).xyz);
	float fres = pow(1.0 - clamp(dot(normalize(CAMERA_POSITION_WORLD - wpos), vec3(0.0, 1.0, 0.0)), 0.0, 1.0), 4.0);
	ALBEDO = mix(deep, sky_col * 0.5, fres * 0.7);
	ROUGHNESS = 0.06;
	METALLIC = 0.1;
	SPECULAR = 0.8;
}
