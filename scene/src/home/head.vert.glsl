attribute vec3 place;
attribute vec2 facing;  // the surface's direction, folded onto a square
attribute float rim;    // 0 in the middle of an eye, 1 at its edge
uniform mat3 turn;
uniform vec4 frame;     // where the head sits on the canvas, and its size
uniform float nudge;    // lifts a layer off the one under it
varying vec3 normal, spot;
varying float edge;
const float CAMERA = 10.9;

// tools/pack.py stores whole numbers
void main() {
  vec3 local = place * 2. / 8191.;
  vec2 fold = facing / 2047.;
  vec3 n = vec3(fold, 1. - abs(fold.x) - abs(fold.y));
  if (n.z < 0.) n.xy = (1. - abs(n.yx)) * vec2(n.x < 0. ? -1. : 1., n.y < 0. ? -1. : 1.);
  vec3 p = turn * local;
  float away = 1. - p.z / CAMERA;
  spot = local;
  edge = rim / 255.;
  // The camera is close enough to see each side a little from the front
  normal = turn * normalize(n) + vec3(p.xy / away / CAMERA * .5, 0.);
  gl_Position = vec4(frame.xy * away + frame.zw * p.xy, -(p.z + nudge) * .25 * away, away);
}
