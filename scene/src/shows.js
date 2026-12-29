// What the voxels show. Each show takes a time in seconds and gives back a function that says what
// one voxel does: [red, green, blue, brightness], or null when it's dark. Colours go from 0 to 255
// and brightness from 0 to 1. A voxel is (i, j, k): column from the left, row from the bottom, and
// film from the front.

export const GRID = [19, 18, 10]; // columns, rows, films
const PITCH = 12; // millimetres between voxels

const LOAD_COLOURS = [
  [42, 92, 255], // idle
  [160, 32, 255], // busy
  [255, 31, 58], // full
];
const GREY = [120, 124, 132]; // the graphics card, whose real body has no lights
const GHOST_SECONDS = 10; // the ghost PC's colours go blue, back, red, back
const GHOST_SWING = 0.45; // how far they go, from 0 to 1

const clamp = (value) => Math.min(1, Math.max(0, value));
const ease = (value) => clamp(value) ** 2 * (3 - 2 * clamp(value));

/** The load colour at `place`, from 0 at idle to 1 at full. */
function loadColour(place, brightness = 1) {
  const at = Math.min(clamp(place), 0.9999) * 2;
  const low = Math.floor(at);
  const mix = (n) => LOAD_COLOURS[low][n] + (LOAD_COLOURS[low + 1][n] - LOAD_COLOURS[low][n]) * (at - low);
  return [mix(0), mix(1), mix(2), brightness];
}

// ------------------------------------------------------------------------------------- the wave

function wave(time) {
  return (i, j, k) => {
    const height = 8.5 + 5.2 * Math.sin(i * 0.44 - 0.9 - time * 0.9) + 1.7 * Math.cos((k - 1.5) * 0.55 - time * 0.5);
    const brightness = clamp((1.35 - Math.abs(j - height)) / 0.7); // soft edges, so it glides between rows
    return brightness > 0 ? loadColour((j - 2) / 13, brightness) : null;
  };
}

// ------------------------------------------------------------------------------------ the ghost PC
// One voxel is about 20 mm of the real PC. The fans are two voxels thick, the memory is two wide and two
// deep, and the graphics card is solid and three thick.

const between = (value, low, high) => value >= low && value <= high;

/** One fan is 6 voxels across: its rim without the corners, then its hub. */
function fan(u, v) {
  if (!between(u, 0, 5) || !between(v, 0, 5)) return false;
  const edges = (u === 0 || u === 5) + (v === 0 || v === 5);
  return edges === 1 || (between(u, 2, 3) && between(v, 2, 3));
}

function ghostPart(i, j, k) {
  for (const n of [0, 6, 12]) {
    if (between(j, 16, 17) && fan(i - n, k)) return "light"; // three fans at the top, up to the last row
    if (between(j, 0, 1) && fan(i - n - 1, k)) return "light"; // three at the bottom
  }
  if (between(i, 0, 1) && fan(k, j - 8)) return "light"; // one at the rear
  if (between(k, 8, 9) && (fan(i - 12, j - 8) || fan(i - 12, j - 1))) return "light"; // two on the side radiator
  if (k === 5 && between(i, 3, 6) && between(j, 9, 12) && (i === 3 || i === 6) !== (j === 9 || j === 12)) return "light"; // pump
  if (between(k, 6, 7) && (between(i, 7, 8) || between(i, 10, 11)) && between(j, 8, 13)) return "light"; // memory
  // The graphics card is solid. Its lit badge is a shield near the end, on the edge that faces the glass.
  if (k === 2 && (j === 4 ? i === 13 : between(j, 5, 6) && between(i, 12, 14))) return "light";
  if (between(j, 4, 6) && i <= 15 && between(k, 2, 7)) return "body";
  return null;
}

function ghost(time) {
  const slide = -GHOST_SWING * Math.sin((2 * Math.PI * time) / GHOST_SECONDS);
  return (i, j, k) => {
    const part = ghostPart(i, j, k);
    if (part === "body") return [...GREY, 0.62];
    return part ? loadColour(j / (GRID[1] - 1) + slide) : null;
  };
}

// ------------------------------------------------------------------------------------ the abduction
// A short skit: a saucer comes for a cow.

const LETTERS = { M: [5, 7, 7, 5, 5], O: [7, 5, 5, 5, 7], Q: [7, 1, 3, 0, 2] };

function letter(text, column, row) {
  const place = Math.floor(column / 4);
  if (column < 0 || column % 4 > 2 || row < 0 || row > 4 || place >= text.length) return false;
  return ((LETTERS[text[place]][row] >> (2 - (column % 4))) & 1) === 1;
}

/** The cow, 7 long, 5 high and 3 deep. `head` is 0 up, 1 halfway, 2 down in the grass. */
function cow(i, j, k, kicking, head) {
  if (!between(i, 0, 6) || !between(j, 0, 4) || !between(k, 0, 2)) return null;
  const white = [245, 245, 240, 1];
  const brown = [185, 105, 50, 1];
  const pink = [255, 140, 170, 1];
  const nose = [3, 2, 0][head];
  if (i >= 5) {
    if (k !== 1) return null;
    if (j === nose || j === nose + 1) return i === 6 && j === nose ? pink : white;
    return head === 2 && i === 5 && j === 2 ? white : null;
  }
  if (j <= 1) {
    if ((kicking ? [1, 3] : [0, 4]).includes(i) && k !== 1) return white;
    return i === 2 && j === 1 && k === 1 ? pink : null;
  }
  if (j <= 3) return i === 1 || (i === 3 && k === 0) ? brown : white;
  return i === 0 && k === 1 && kicking ? white : null;
}

function abduction(time) {
  let x0 = -400; // where the saucer is, in millimetres
  let z0 = 166;
  let tilt = 0;
  if (time >= 12.6) {
    const away = (time - 12.6) / 2.4;
    x0 = 160 + 300 * away * away;
    z0 = 166 + 90 * away * away;
    tilt = 0.4 * Math.min(1, away * 3);
  } else if (time >= 5) {
    x0 = 160;
    z0 = 166 + Math.sin(time * 2.2) * 1.5;
    tilt = Math.sin(time * 1.7) * 0.03;
  } else if (time >= 2) {
    const near = ease((time - 2) / 3);
    x0 = -90 + 250 * near;
    z0 = 166 + Math.sin(time * 3) * 3;
    tilt = -0.32 * (1 - near);
  }
  const beam = time >= 6 && time < 12;
  const beamEnd = time >= 11.5 ? ((time - 11.5) / 0.5) * z0 : -1;
  const flash = time >= 11.5 && time < 11.9;
  const lift = clamp((time - 6.5) / 5) ** 2;
  const cowRow = Math.round((lift * (z0 - 80)) / PITCH);
  const kicking = time >= 6.5 && Math.floor(time * 5) % 2 === 1;
  const head = between(time, 1, 2.4) ? 2 : between(time, 0.7, 2.8) ? 1 : 0;

  return (i, j, k) => {
    const x = i * PITCH - x0;
    const y = k * PITCH - 54;
    const z = j * PITCH;
    if (time >= 4 && time < 6 && k === 0 && letter("MOOQ", i - 1, 12 - j)) return [255, 225, 80, 1];

    const out = (x / 64) ** 2 + (y / 52) ** 2; // the saucer's rim is at 1
    const up = z - z0 - x * Math.tan(tilt);
    if (out <= 1 && Math.abs(up) <= Math.max(6, 17 * (1 - out))) {
      if (out > 0.7 && Math.abs(up) <= 6) {
        const lamp = Math.floor(((Math.atan2(y, x) + Math.PI) / (2 * Math.PI)) * 10 + time * 4) % 2;
        return lamp ? [255, 70, 200, 1] : [90, 255, 130, 1];
      }
      if (out < 0.1 && up < 0) return beam ? [225, 255, 190, 1] : [120, 200, 150, 0.6];
      return up >= 0 ? [190, 205, 230, 0.75] : [105, 120, 160, 0.6];
    }
    const dome = (x / 30) ** 2 + (y / 27) ** 2 + ((up - 8) / 30) ** 2;
    if (up > 6 && dome <= 1) {
      if (flash) return [255, 255, 255, 1];
      return dome > 0.45 ? [110, 255, 200, 0.9] : [220, 255, 240, 0.7];
    }
    const part = time < 11.5 ? cow(i - 10, j - cowRow, k - 4, kicking, head) : null;
    if (part) return part;
    if (beam && up < -6.6 && z > beamEnd) {
      const wide = 14 + (z0 - z) * 0.2;
      const off = Math.hypot(x, y);
      if (off <= wide && off > wide - 11.4) return [200, 255, 165, 0.3 * (0.75 + 0.25 * Math.sin(z * 0.15 - time * 10))];
    }
    if (j > 0 || (i + k) % 2) return null;
    return between(i, 16, 18) && between(k, 4, 6) ? [90, 230, 90, 0.75] : [60, 150, 70, 0.3]; // long grass, then the field
  };
}

function abductionWords(time) {
  if (time < 2) return "A cow in a field bends down to eat some grass.";
  if (time < 4) return "A saucer banks in from the left, rim lights chasing.";
  if (time < 6) return "The cow has a question.";
  if (time < 11.5) return "The beam comes on and the cow goes straight up, legs working.";
  if (time < 12.6) return "A flash from the dome, and the beam retracts.";
  return "The saucer leaves in a hurry.";
}

/** `lasts` is how long a show runs before it starts again, and `still` the moment to show when nothing moves. */
export const SHOWS = {
  wave: { frame: wave, lasts: Infinity, still: 0, words: () => "A wave rolls through the case, blue in its troughs and red on its crests." },
  ghost: {
    frame: ghost,
    lasts: GHOST_SECONDS,
    still: 0,
    words: () => "The PC's own lights: nine fans, pump, memory and graphics card.",
  },
  abduction: { frame: abduction, lasts: 16, still: 8.6, words: abductionWords },
};
