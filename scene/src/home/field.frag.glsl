// The night around the head: slow waves of light, warmest close to it, seen through the glyphs
uniform vec3 paper;
void main() {
  vec2 p = here();
  float r = length(p * vec2(1., .86));
  float wave = .5 + .5 * sin(r * 6.2 - time * .85 + .9 * sin(p.x * 2.1 - p.y * 1.3));
  float night = .16 + .24 * wave * (.35 + exp(-.85 * max(0., r - .6)));
  float halo = exp(-2.3 * max(0., r - .55)) * (.26 + .3 * wave);
  float side = clamp(dot(p, aim.xy), -1., 1.) * aim.z;
  vec3 light = night * vec3(.463, .494, .91) + halo * glow(heat * (1. + .35 * side));
  gl_FragColor = vec4(mix(paper, light, max(.36, glyph(p))), 1.);
}
