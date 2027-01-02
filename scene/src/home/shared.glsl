// What the field and the head have in common: where this pixel is, how hot it runs, and the glyph that covers it
precision highp float;
uniform vec3 head;      // the middle of the head from the bottom left, and its radius, in CSS pixels
uniform float density;  // canvas pixels to a CSS pixel
uniform float time, heat, cell;
uniform vec3 aim;       // which way the heat comes from, and how much that counts
uniform vec3 ramp[3];
uniform sampler2D sheet;

// From the middle of the head, in head radiuses, with y up
vec2 here() { return (gl_FragCoord.xy / density - head.xy) / head.z; }

vec3 glow(float t) {
  t = clamp(t, 0., 1.) * 2.;
  return t < 1. ? mix(ramp[0], ramp[1], t) : mix(ramp[1], ramp[2], t - 1.);
}

float chance(vec2 p) {
  vec3 q = fract(p.xyx * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

// The glyphs sit on a grid that bulges around the head. Now and then one changes into another.
float glyph(vec2 p) {
  vec2 grid = p * head.z / vec2(cell, cell * 1.42) / (1. + .5 * exp(-.4 * dot(p, p))), id = floor(grid), at = grid - id;
  float which = floor(72. * chance(id + 17. * floor(time / 20. + chance(id))));
  return texture2D(sheet, (vec2(mod(which, 12.), floor(which / 12.)) + vec2(at.x, 1. - at.y)) / vec2(12., 6.)).a;
}
