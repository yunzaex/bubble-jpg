export const bubbleVertexShader = `#version 300 es
precision highp float;
layout(location = 0) in vec3 geometry;
layout(location = 1) in vec4 appearance;
uniform vec2 viewport;
out vec2 local;
flat out float variant;
flat out float radiusCss;
void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  local = corner * 1.10;
  vec2 p = local * vec2(appearance.z, 1.0 / appearance.z) * geometry.z;
  vec2 offset = mat2(appearance.x, appearance.y, -appearance.y, appearance.x) * p;
  vec2 clip = (geometry.xy + offset) / viewport * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  variant = appearance.w;
  radiusCss = geometry.z;
}
`

export const bubbleFragmentShader = `#version 300 es
precision highp float;
in vec2 local;
flat in float variant;
flat in float radiusCss;
out vec4 color;
const float TAU = 6.28318530718;

float gaussian(float offset, float width) {
  // Approximate integrating across the pixel footprint. Preserve the energy of thin lines.
  float footprint = fwidth(offset) * 0.408248;
  float filtered = sqrt(width * width + footprint * footprint);
  float x = offset / filtered;
  return exp(-x * x) * width / filtered;
}

float reflection(float angle, float center, float offset, float width, float length) {
  float distance = abs(atan(sin(angle - center), cos(angle - center)));
  return (1.0 - smoothstep(length * 0.35, length, distance)) * gaussian(offset, width);
}

void main() {
  float angle = local == vec2(0.0) ? 0.0 : atan(local.y, local.x);
  float phase = variant * 1.63;
  float r = length(local) / (1.0 + 0.007 * sin(3.0 * angle + phase));
  float contour = r - 0.996;
  float detail = mix(1.0, 0.82, smoothstep(40.0, 80.0, radiusCss));
  float aa = max(0.009 * detail, 0.5 * fwidth(contour));
  float coverage = 1.0 - smoothstep(-aa, aa, contour);

  float edge = smoothstep(0.68, 1.0, r);
  float surface = sqrt(max(0.0, 1.0 - r * r));
  float thickness = 104.0 + variant * 12.0 + (1.0 - local.y) * 76.0
    + 69.0 * sin(2.0 * angle + r * 6.0 + phase)
    + 30.0 * sin(4.0 * angle - r * 8.0 + phase);
  float path = 2.67 * thickness * sqrt(max(0.0, 1.0 - pow(r / 1.34, 2.0)));
  // Fresnel-like rim weighting and the same spectral film model as the 2D material.
  float film = edge * (0.13 + 0.33 * smoothstep(-0.75, 0.85, cos(2.0 * angle + phase)))
    + 0.034 * max(0.0, sin(thickness / 39.0)) * surface;
  float arc = reflection(angle, -2.12, r - 0.968, 0.017 * detail, 0.62) * 0.72;
  float windowReflection = reflection(angle, -2.18, r - 0.80 - 0.028 * sin(angle * 6.0 + phase),
    (0.055 + 0.014 * cos(angle * 13.0)) * detail, 0.45)
    * (0.32 + 0.28 * smoothstep(-0.6, 0.1, cos(angle * 18.0 + phase)));
  float secondary = reflection(angle, 0.94, r - 0.91, 0.045, 0.56) * 0.26;
  float glint = reflection(angle, -2.77, r - 0.89, 0.023 * detail, 0.11) * 0.42;
  float white = min(0.92, arc + windowReflection + secondary + glint);
  float rim = gaussian(r - 0.982, 0.009 * detail) * (0.12 + 0.19 * max(0.0, cos(angle * 2.0)));
  float alpha = film + white * (1.0 - film) + rim * (1.0 - film) * (1.0 - white);

  vec3 wave = 0.5 - 0.5 * cos(TAU * path / vec3(650.0, 530.0, 455.0));
  vec3 rgb = (film * (1.0 - white) * (96.0 + 157.0 * wave) + white * 251.0) / 255.0;
  color = vec4(rgb, alpha) * coverage;
}
`
