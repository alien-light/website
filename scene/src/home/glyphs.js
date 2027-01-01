// The invented script. Each glyph is a body, a limb and a mark on a 10 by 14 cell.
// The same strokes are used for the field around the head, the menu's letters and the bands between sections.
const BODY = [
  "M2.2 2.4V11.6",
  "M5 2.2V11.8",
  "M7.8 2.6C1 3 1 11 7.8 11.4",
  "M2.2 2.6C9 3 9 11 2.2 11.4",
  "M2 3.2H8V8",
  "M2 10.8H8V6",
  "M5 2.4A3 3 0 1 1 4.9 2.4",
  "M2 11.4L5 2.6L8 11.4",
  "M2.2 5V9A2.8 2.8 0 0 0 7.8 9V5",
];
const LIMB = ["M5 7H8.4", "M1.6 7H5", "M2 11.6H8", "M2.2 2.4H7.6", "M5 7L8 10.6", "M5 7L8.2 3.4", "M3 9.2H7", ""];
const MARK = ["M8 3.2V3.3", "M2 3.2V3.3", "M8 11V11.1", "M5 7V7.1", "M2 11V11.1", "M4 13H6", "", ""];

// 9 and 8 share no factor, so the first 72 are all different
export const GLYPHS = Array.from({ length: 72 }, (_, i) => BODY[i % 9] + LIMB[i % 8] + MARK[(i * 3 + (i >> 3)) % 8]);
export const COLUMNS = 12,
  ROWS = 6;

export const glyphFor = (n) => GLYPHS[(n * 31 + 7) % GLYPHS.length];

// Every glyph on one sheet, for the graphics card. A tile is as wide as `width` pixels and 1.42 times as tall.
export const drawSheet = (width) => {
  const canvas = document.createElement("canvas"),
    height = Math.round(width * 1.42),
    scale = width * 0.078;
  canvas.width = COLUMNS * width;
  canvas.height = ROWS * height;
  const pen = canvas.getContext("2d");
  Object.assign(pen, { strokeStyle: "#fff", lineWidth: 1.5, lineCap: "round", lineJoin: "round" });
  GLYPHS.forEach((strokes, i) => {
    pen.setTransform(
      scale,
      0,
      0,
      scale,
      ((i % COLUMNS) + 0.5) * width - 5 * scale,
      (((i / COLUMNS) | 0) + 0.5) * height - 7 * scale,
    );
    pen.stroke(new Path2D(strokes));
  });
  return canvas;
};

// The bands of script between sections
export const fillBands = () =>
  document.querySelectorAll(".band").forEach((band, row) => {
    const marks = Array.from({ length: 34 }, (_, i) =>
      (i * 7 + row) % 9 ? `<path transform="translate(${i * 19}) scale(1.5)" d="${glyphFor(i * 5 + row * 17)}"/>` : "",
    );
    band.innerHTML = `<svg viewBox="0 0 646 22">${marks.join("")}</svg>`;
  });
