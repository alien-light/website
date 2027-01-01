// The logo's own ramp. Blue is calm, red is hot.
export const PAPER = [9, 10, 28];
export const RAMP = [
  [42, 92, 255],
  [160, 32, 255],
  [255, 31, 58],
];

export const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));

export const heatColour = (heat) => {
  const at = clamp(heat) * 2,
    i = Math.min(1, at | 0);
  return `rgb(${RAMP[i].map((v, k) => Math.round(v + (RAMP[i + 1][k] - v) * (at - i)))})`;
};
