export const filterVertexShader = `
attribute vec2 position;
varying vec2 uv;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
  uv = position * 0.5 + 0.5;
}
`

export const filterFragmentShader = `
precision highp float;
varying vec2 uv;
uniform sampler2D frame;
uniform vec4 colorGrade; // exposure, contrast, saturation, temperature
uniform vec4 tone; // black point, highlights, curve, vignette
uniform vec3 grain; // strength, backing scale x and y

const vec3 luminance = vec3(0.2126, 0.7152, 0.0722);

float noise(vec2 cell) {
  vec3 p = fract(vec3(cell.xyx) * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

void main() {
  vec3 rgb = texture2D(frame, vec2(uv.x, 1.0 - uv.y)).rgb * exp2(colorGrade.x / 2.2);
  rgb *= vec3(1.0 + 0.24 * colorGrade.w, 1.0 + 0.05 * colorGrade.w, 1.0 - 0.28 * colorGrade.w);
  rgb = (rgb - 0.5) * colorGrade.y + 0.5;
  rgb = clamp(rgb * (1.0 - tone.x) + tone.x, 0.0, 1.0);
  float light = dot(rgb, luminance);
  // A shared luminance adjustment maintains color separation in the bright film.
  float shape = 4.0 * light * (1.0 - light);
  rgb += shape * (tone.y * smoothstep(0.40, 0.95, light) + tone.z * (light - 0.5));
  light = dot(rgb, luminance);
  rgb = mix(vec3(light), rgb, colorGrade.z);
  rgb *= 1.0 - tone.w * smoothstep(0.35, 1.0, length((uv - 0.5) * 1.44));
  if (grain.x > 0.0) {
    // A fixed screen-space seed avoids frame-to-frame flashing.
    vec2 cell = floor(gl_FragCoord.xy / grain.yz);
    float noiseValue = noise(cell) + noise(cell + vec2(13.0, 71.0)) - 1.0;
    rgb += noiseValue * grain.x * mix(0.012, 0.048, 1.0 - light);
  }
  gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), 1.0);
}
`
