// The shape of a menu item: an almond like the alien's eyes, 46 high and as wide as its words.
// `lean` is its slant: 1 runs from top left to bottom right, -1 from top right to bottom left, and 0 is level.
// Each list holds an outline of two curves, as x and y pairs. An x is a share of the width plus a few pixels.
const point = (share, x, y) => [share, x, y];
const LEVEL = [
  point(0, 1, 23),
  point(0.2, 0, -6),
  point(0.8, 0, -6),
  point(1, -1, 23),
  point(0.8, 0, 52),
  point(0.2, 0, 52),
];
const DOWN = [
  point(0, 1, 1.5),
  point(0.62, 0, -2),
  point(1, -3, 1),
  point(1, -1, 44.5),
  point(0.38, 0, 48),
  point(0, 3, 45),
];
const UP = [
  point(0, 1, 44.5),
  point(0, 3, 1),
  point(0.38, 0, -2),
  point(1, -1, 1.5),
  point(1, -3, 45),
  point(0.62, 0, 48),
];

export const almond = (width, lean) => {
  const end = lean > 0 ? DOWN : UP,
    near = LEVEL.map((from, i) => from.map((v, k) => v + (end[i][k] - v) * Math.abs(lean)));
  const [start, a, b, tip, c, d] = near.map(([share, x, y]) => `${+(share * width + x).toFixed(2)} ${+y.toFixed(2)}`);
  return `M${start}C${a} ${b} ${tip}C${c} ${d} ${start}Z`;
};
