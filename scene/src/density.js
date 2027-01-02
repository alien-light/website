const PIXELS = 5.2e6; // the most a scene draws, which is 1440 by 900 at double density. A larger one gets a coarser canvas, to save memory.

/** Canvas pixels to a CSS pixel, for a scene of this size. `finest` is the most to give it. */
export const densityFor = (width, height, finest = 2) =>
  Math.min(finest, devicePixelRatio || 1, Math.sqrt(PIXELS / (width * height)));
