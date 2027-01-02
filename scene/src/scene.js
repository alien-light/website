// The home page: the chrome alien head covered in glyphs, with the site's menu floating around it.
// This is the clock. Each frame it asks the menu how hot the alien should be, and hands the scene to the graphics card.
import { densityFor } from "./density.js";
import { createAlien } from "./home/alien.js";
import { createBlink } from "./home/blink.js";
import { createCase } from "./home/case.js";
import { clamp } from "./home/colour.js";
import { createDemo } from "./home/demo.js";
import { fillBands } from "./home/glyphs.js";
import { createMenu, MARGIN } from "./home/menu.js";
import { ease, motion } from "./home/motion.js";
import { createPanels } from "./home/panels.js";

const hero = document.querySelector(".hero"),
  main = hero.parentElement,
  canvas = hero.querySelector("canvas"),
  pause = hero.querySelector("#pause"),
  demoButton = hero.querySelector("#demo");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const fixedSecond = new URLSearchParams(location.search).get("t"); // ?t=2 holds one moment with no menu, for checking
const scene = {
  time: Number(fixedSecond ?? 2),
  heat: 0,
  aim: [0, 0, 0],
  yaw: 0,
  lift: 0,
  lids: [0, 0],
  upright: false,
};
const stage = {}; // where everything sits now, on the way from `alone` to `aside`
let alien = null,
  alone,
  aside,
  shift = 0, // how far along that way: 1 is beside an open panel
  finest = 2, // canvas pixels to a CSS pixel, at most
  density = 1,
  moving,
  visible = true,
  frame = 0,
  stale = true, // the alien has to be drawn again, even behind the voxel case
  last = 0,
  pace = 16;

const wake = () => {
  frame ||= requestAnimationFrame(tick);
};
fillBands();
const menu = createMenu(hero, wake),
  blink = createBlink(scene),
  demo = createDemo(demoButton, hero.querySelector("#status"), wake),
  showcase = createCase(
    document.querySelector("#voxel-case"),
    hero.querySelector("#status"),
    () => setMoving(!moving),
    wake,
  ),
  panels = createPanels((link) => {
    menu.attend(link);
    showcase.show(link?.hash === "#voxel-case");
  });
// The demo shows on the alien, which holds still behind the voxel case, so starting the demo closes the case
demoButton.addEventListener("click", () => {
  if (!demo.running || !showcase.open) return;
  panels.close();
  demoButton.focus({ preventScroll: true }); // closing a panel moves the focus to its own item
});
const redraw = () => {
  stale = true;
  wake();
};

// Where the head sits, and how much of the width is its own. On a phone it leaves room for the ring under its chin.
// Beside an open panel the head moves left, and on an upright phone it shrinks to the top with the panel below.
// Below WIDE the items don't fit at the sides of a good-sized head beside a panel, so they turn in the ring there too.
const WIDE = 1280; // index.html has it too
const place = (width, height, open) => {
  const phone = width < WIDE,
    small = width <= 900,
    upright = small && height >= width;
  if (open && upright) {
    const radius = clamp(height * 0.1, 50, 90),
      y = radius + 42;
    return {
      room: width,
      x: width / 2,
      y,
      radius,
      ring: width * 0.44,
      drop: 20,
      rise: 90,
      margin: 6,
      left: 10,
      top: y + radius + 50,
      zoom: 1,
    };
  }
  // A very large screen gets a larger panel and menu, and the head, its menu and the panel stay together in the middle
  const zoom = phone ? 1 : clamp(Math.min(width / 1920, height / 1080), 1, 1.6),
    panel = Math.min(600 * zoom, width * 0.42) + 34 * zoom,
    free = !open ? width : phone ? width * 0.42 : width - panel,
    edges = MARGIN * zoom * 2,
    radius = phone
      ? Math.min(free * 0.46, (height - 150) / 2)
      : Math.min(height * 0.42, free * 0.3, menu.fit(free - edges, zoom)),
    room = open && !phone ? Math.min(free, radius * 1.92 + 520 * zoom) : free,
    start = open && !phone ? (width - panel - room) / 2 : 0;
  return {
    room,
    // Beside a panel the head sits off centre, to leave the same margin outside the items on both sides
    x: start + (open && !phone ? room + menu.extent(-1, radius, zoom) - menu.extent(1, radius, zoom) : room) / 2,
    y: phone ? height / 2 - 28 : height * 0.49,
    radius,
    ring: Math.min(room * 0.44, Math.max(radius * 1.15, 170)),
    // In the narrow space beside a panel, the items at the sides sit below the jaw, and the front one below them
    drop: small ? 30 : radius * 0.05 + (open ? 64 : 30), // a large chin reaches a little past the radius
    rise: open && phone && !small ? 104 : 90,
    margin: small ? 6 : MARGIN,
    left: start + room,
    top: phone ? 66 : 76,
    zoom,
  };
};
const settle = () => {
  for (const key in alone) stage[key] = alone[key] + (aside[key] - alone[key]) * shift;
  // The picture sits where the head does, in case it's needed
  for (const [name, value] of Object.entries({
    centre: stage.x,
    middle: stage.y,
    radius: stage.radius,
    left: aside.left,
    top: aside.top,
  }))
    main.style.setProperty(`--${name}`, `${value.toFixed(1)}px`);
  main.style.setProperty("--zoom", aside.zoom);
  // The panel slides in against the edge of the alien's space, so the items never meet it. On an upright phone it rises.
  const away = (stage.left - aside.left) / aside.zoom;
  main.style.setProperty("--away", aside.left > 10 ? `${away.toFixed(1)}px` : `0 ${((1 - shift) * 40).toFixed(1)}px`);
};
const resize = () => {
  const { width, height } = hero.getBoundingClientRect(),
    phone = width < WIDE;
  menu.measure();
  Object.assign(stage, { width, height, phone, cell: phone ? 9 : 11 });
  alone = place(width, height, false);
  aside = place(width, height, true);
  density = densityFor(width, height, finest);
  settle();
  menu.resize(stage);
  alien?.resize(stage, stage, density);
  redraw();
};

const tick = (now) => {
  frame = 0;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  motion.awake = false;
  const goal = +panels.open;
  if (shift !== goal) {
    shift = moving ? ease(shift, goal, 5, dt) : goal;
    settle();
    stale = true;
  }
  // Once the alien has moved aside for the voxel case, it holds its last frame, so only one of them draws
  const held = showcase.open && shift === goal,
    lively = moving && !held;
  motion.awake ||= lively || demo.running;
  if (lively) scene.time += dt;

  const { pointer, swipe } = menu,
    felt = menu.step(dt, scene, moving),
    running = demo.running;
  const heat = running ? demo.step(dt) : felt.heat,
    [x, y] = felt.from ?? scene.aim;
  scene.heat = ease(scene.heat, heat, 7, dt);
  [x, y, running || !heat ? 0 : 1].forEach((v, i) => {
    scene.aim[i] = ease(scene.aim[i], v, 7, dt);
  });
  menu.tint(running ? scene.heat : null);

  // The head follows a swipe, or looks towards the cursor, or sways by itself
  if (swipe && !held) scene.yaw = ease(scene.yaw, swipe.spin, 9, dt);
  else if (lively) {
    const looking = pointer && !pointer.touch;
    scene.yaw = ease(
      scene.yaw,
      looking ? ((pointer.x - stage.x) / stage.width) * 1.4 : Math.sin(scene.time * 0.35) * 0.45,
      1.6,
      dt,
    );
    scene.lift = ease(scene.lift, looking ? (pointer.y / stage.height - 0.45) * 0.5 : 0, 1.6, dt);
    if (!running) blink.step(dt);
  }
  if (!held || stale) hero.classList.toggle("drawn", !!alien?.draw(scene));
  stale = false;

  // A slow device draws fewer pixels
  if (!held) pace += (dt * 1000 - pace) * 0.03;
  if (pace > 40 && density > 0.75) {
    finest = density * 0.8;
    pace = 16;
    resize();
  }
  if (motion.awake && visible) wake();
};

const setMoving = (value) => {
  moving = value;
  motion.instant = reduced.matches;
  if (!moving) demo.stop();
  pause.setAttribute("aria-label", moving ? "Pause movement" : "Play movement");
  hero.classList.toggle("paused", !moving);
  showcase.setMoving(moving);
  wake();
};
hero.classList.toggle("held", fixedSecond !== null);
setMoving(!reduced.matches && fixedSecond === null);
pause.addEventListener("click", () => {
  setMoving(!moving);
  if (moving && !alien) start(true);
});
reduced.addEventListener("change", () => setMoving(!reduced.matches && fixedSecond === null));
for (const type of ["pointermove", "pointerdown", "keydown", "wheel"])
  addEventListener(type, blink.disturb, { passive: true });

hero.addEventListener("click", (e) => {
  if (panels.open && menu.onAlien(e)) panels.close();
});

// Until here it's a plain page, and it stays one if this script doesn't load
document.documentElement.classList.add("single");
resize();
panels.show();
shift = +panels.open;
settle();
new ResizeObserver(resize).observe(hero);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  if (visible) wake();
}).observe(hero);
document.fonts?.ready.then(resize);
// The page shows a picture of the alien first, and the live one fades in over it. The picture returns if the graphics card is lost.
// Where there is no graphics card the picture stays and nothing moves, until someone presses Play.
const start = async (anyway) => {
  try {
    alien = await createAlien(canvas, redraw, anyway);
  } catch (error) {
    console.warn("The alien could not be drawn.", error);
  }
  if (!alien) return setMoving(false);
  pace = 16;
  resize();
};
requestAnimationFrame(() => setTimeout(start));
