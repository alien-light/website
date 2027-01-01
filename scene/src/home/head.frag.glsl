// The head: 0 chrome, 1 the black line around each eye, 2 the eye, 3 the light that spills from it
uniform int part;
uniform float shut;     // how far this eye's lids are closed
uniform bool upright;   // lids from above and below, and otherwise from both corners
uniform sampler2D studio;
varying vec3 normal, spot;
varying float edge;

vec3 linear(vec3 c) { return pow(c, vec3(2.2)); }
vec3 screen(vec3 c) { return pow(min(c, 1.), vec3(1. / 2.2)); }

// What a mirror facing this way sees of the studio, in chrome or in dark glass
vec3 reflection(float glass) {
  vec2 at = clamp(vec2(normal.x, -normal.y) * .5 + .5, .002, .998);
  return texture2D(studio, vec2((at.x + glass) * .5, at.y)).rgb;
}

// Chrome lids behind a pale film. They meet off centre: on a lizard the lower lid does most of the work.
vec3 blink(vec3 eye, float along) {
  float across = along, meet = .4, folds = 70.;
  if (upright) {
    float width = max(0., 4. * along * (1. - along));
    across = (spot.y - abs(spot.x) + .93 - .08 * width) / (.03 + 1.03 * pow(width, .85)) + .5;
    meet = .62;
    folds = 34.;
  }
  float close = shut * 1.06, over = max(across - 1. + (1. - meet) * close, meet * close - across);
  vec3 film = mix(eye, vec3(.8, .85, .9), .5 * clamp(1. + over / .16, 0., 1.));
  vec3 lid = reflection(0.) * mix(.35, .98 + .08 * sin(over * folds), smoothstep(.02, .035, over));
  return mix(film, lid, smoothstep(0., .008, over));
}

void main() {
  vec2 p = here();
  // At rest and in the demo the ramp runs along each eye, as in the logo. Near a menu item it runs towards that item.
  float along = .7 - .37 * abs(spot.x) - .39 * spot.y;
  float toward = dot(p + vec2(0., .1), aim.xy) / (.87 * abs(aim.x) + .36 * abs(aim.y) + .001);
  vec3 light = linear(glow(mix(.2 + 1.6 * heat - along, 1.45 * heat - .5 + .4 * toward, aim.z)));
  vec3 c;
  float cover = 1.;
  if (part == 0) c = reflection(0.);
  else if (part == 1) c = vec3(.043, .055, .078);
  else if (part == 2) {
    c = screen(light * pow(.42 + .58 * edge * (1.6 - .6 * edge), 2.2) + linear(reflection(1.)));
    if (shut > 0.) c = blink(c, along);
  } else {
    c = screen(light * .82);
    cover = .78 * edge * edge * (1. - .55 * shut);
  }
  // Darkened so that its highlights carry it, then cut with glyphs: light ones on dark chrome, dark ones on a highlight
  vec3 back = c * max(c.r, max(c.g, c.b)) * .92;
  vec3 ink = mix(min(c * 1.25 + .23, 1.), c * .3, clamp((dot(c, vec3(.3, .59, .11)) - .83) * 20., 0., 1.));
  gl_FragColor = vec4(mix(back, ink, .42 * glyph(p)), cover);
}
